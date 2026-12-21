import { useCallback } from 'react'
import { parseUnits } from 'viem'
import type { ReserveSwapWidgetAdapterState } from './widgetRuntimeContract'
import { readAllowance, waitForAllowance, type AllowanceQuery } from './allowance'
import { mapReserveError } from './errors'
import type { ReserveRefs } from './useReserveBootstrap'

// ---------------------------------------------------------------------------
// Swap execution sub-hook.
//
// Responsibilities:
//   - Stale-quote guard (QUOTE_TTL_MS) + automatic re-quote.
//   - Live chain re-validation before signing.
//   - Approval pre-flight: tells the UI whether the wallet will show one prompt
//     (swap) or two (approve, then swap) and keeps the two hashes apart.
//   - buy() / sell() SDK call with onHash immediate feedback.
//   - Success / error state transitions.
// ---------------------------------------------------------------------------

export function useReserveSwap(
  refs: ReserveRefs,
  state: ReserveSwapWidgetAdapterState,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
  readActiveChainId: () => Promise<number | null>,
  refreshBalances: () => Promise<void>,
  refreshExpiredQuote: () => void,
) {
  return useCallback(async () => {
    const sdk = refs.sdkRef.current
    if (
      !sdk ||
      !state.quote ||
      !state.inputAmount ||
      state.status !== 'confirm_dialog' ||
      refs.networkSwitchRef.current ||
      refs.swapRequestRef.current
    )
      return

    if (state.quoteExpiresAt !== null && Date.now() >= state.quoteExpiresAt) {
      refreshExpiredQuote()
      return
    }

    refs.swapRequestRef.current = true
    // Stops the post-approval allowance polling once the swap succeeds or fails.
    let swapFlowSettled = false
    try {
      // Reject a stale quote even when the other network also supports Reserve.
      // This read is against the signing wallet, not the independent quote RPC.
      const activeChainId = await readActiveChainId()
      if (refs.sdkRef.current !== sdk || refs.statusRef.current !== 'confirm_dialog') return
      if (activeChainId === null) {
        applyStatePatch({
          status: 'quote_ready',
          warning:
            'Could not verify your wallet network. Check your wallet and review the swap again.',
        })
        return
      }
      if (activeChainId !== state.chainId) {
        // The wallet read reconciles network state even without chainChanged.
        applyStatePatch({ status: 'idle', inputAmount: '', quote: null, quoteExpiresAt: null })
        return
      }

      // The network check itself is asynchronous; do not sign if the quote
      // expired while the wallet was answering.
      if (state.quoteExpiresAt !== null && Date.now() >= state.quoteExpiresAt) {
        refreshExpiredQuote()
        return
      }
      const stableToken = sdk.getStableTokenAddress()
      const amountIn = parseUnits(
        state.inputAmount,
        state.direction === 'buy' ? refs.decimalsRef.current.stable : refs.decimalsRef.current.gd,
      )

      // The SDK approves the exact amount on the Mento broker whenever the current
      // allowance is lower. Reading the same allowance here lets the UI show the
      // approval step before the wallet prompt instead of one generic "Swapping".
      const routeInfo = sdk.getRouteInfo()
      const signerAddress = refs.walletClientRef.current?.account?.address
      const publicClient = refs.publicClientRef.current
      if (!signerAddress || !publicClient) throw new Error('Wallet is not ready to sign.')
      // The approval spender is the Mento broker; without it no allowance can be checked.
      if (!routeInfo.broker) throw new Error('Reserve route is missing the broker address.')
      const allowanceQuery: AllowanceQuery = {
        token: state.direction === 'buy' ? routeInfo.stableToken : routeInfo.goodDollar,
        owner: signerAddress,
        spender: routeInfo.broker,
      }
      const approvalNeeded = (await readAllowance(publicClient, allowanceQuery)) < amountIn
      if (refs.sdkRef.current !== sdk || refs.statusRef.current !== 'confirm_dialog') return
      applyStatePatch({
        status: approvalNeeded ? 'approval_pending' : 'swap_pending',
        error: null,
        txHash: null,
        approvalTxHash: null,
      })

      // Reuse the exact minReturn that produced the displayed minimumReceived
      // so the on-chain floor matches what the user reviewed.
      const minReturn = state.quote.minReturnRaw
        ? BigInt(state.quote.minReturnRaw)
        : (() => {
            const quoteOut = parseUnits(
              state.quote!.outputAmount,
              state.direction === 'buy'
                ? refs.decimalsRef.current.gd
                : refs.decimalsRef.current.stable,
            )
            const slippageBps = BigInt(Math.round(state.slippagePercent * 100))
            return (quoteOut * (10_000n - slippageBps)) / 10_000n
          })()

      // The SDK reports every broadcast hash through one callback. When an approval
      // was needed the first hash is the approval; the second is the swap.
      let approvalHashReported = false
      const onHash = (hash: `0x${string}`) => {
        if (refs.sdkRef.current !== sdk) return
        if (approvalNeeded && !approvalHashReported) {
          approvalHashReported = true
          applyStatePatch({ approvalTxHash: hash })
          // Once the approval is visible the SDK moves on to the swap prompt.
          void waitForAllowance(publicClient, allowanceQuery, amountIn, () => swapFlowSettled).then(
            (allowanceVisible) => {
              if (
                allowanceVisible &&
                refs.sdkRef.current === sdk &&
                refs.statusRef.current === 'approval_pending'
              ) {
                applyStatePatch({ status: 'swap_pending' })
              }
            },
          )
          return
        }
        applyStatePatch({ status: 'swap_pending', txHash: hash })
      }

      const result =
        state.direction === 'buy'
          ? await sdk.buy(stableToken, amountIn, minReturn, onHash)
          : await sdk.sell(stableToken, amountIn, minReturn, onHash)

      if (refs.sdkRef.current !== sdk) return
      refs.quoteRefreshNoticeRef.current = null
      applyStatePatch({
        status: 'swap_success',
        txHash: result.hash,
        lastSwapOutput: state.quote.outputAmount,
        inputAmount: '',
        quote: null,
        warning: null,
      })

      // Refresh balances post-swap (non-blocking — success screen is already shown).
      refreshBalances().catch((err) => {
        console.error('post-swap balance refresh failed', err)
      })
    } catch (err: unknown) {
      if (refs.sdkRef.current === sdk) {
        applyStatePatch({
          status: 'swap_error',
          error: mapReserveError(err, 'Swap failed.'),
        })
      }
    } finally {
      swapFlowSettled = true
      refs.swapRequestRef.current = false
    }
  }, [
    applyStatePatch,
    readActiveChainId,
    refreshBalances,
    refs,
    refreshExpiredQuote,
    state.chainId,
    state.direction,
    state.inputAmount,
    state.quote,
    state.quoteExpiresAt,
    state.slippagePercent,
    state.status,
  ])
}
