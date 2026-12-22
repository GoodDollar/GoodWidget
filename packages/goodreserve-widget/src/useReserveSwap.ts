import { useCallback } from 'react'
import { parseUnits, toFunctionSelector } from 'viem'
import type { ReserveSwapWidgetAdapterState } from './widgetRuntimeContract'
import { describeAllowance, requestExactApproval, waitForAllowance } from './allowance'
import { isAllowanceError, mapReserveError } from './errors'
import type { ReserveRefs } from './useReserveBootstrap'
import type { SwapAllowanceReading } from './useReserveAllowance'

// ---------------------------------------------------------------------------
// Swap execution sub-hook.
//
// Responsibilities:
//   - Stale-quote guard (QUOTE_TTL_MS) + automatic re-quote.
//   - Live chain re-validation before signing.
//   - Approval pre-flight: reads the allowance, tells the UI whether the wallet will show
//     one prompt (swap) or two (approve, then swap) and keeps the two hashes apart.
//   - Explicit exact-amount approval, then back-off polling until it is visible.
//   - buy() / sell() SDK call with onHash immediate feedback.
//   - Success / error state transitions.
// ---------------------------------------------------------------------------

// Statuses in which the reviewed swap (confirm drawer through signing) is still the current draft.
const ATTEMPT_STATUSES: ReserveSwapWidgetAdapterState['status'][] = [
  'confirm_dialog',
  'approval_pending',
  'swap_pending',
]

export function useReserveSwap(
  refs: ReserveRefs,
  state: ReserveSwapWidgetAdapterState,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
  readActiveChainId: () => Promise<number | null>,
  refreshBalances: () => Promise<void>,
  refreshExpiredQuote: () => void,
  readSwapAllowance: (
    direction: ReserveSwapWidgetAdapterState['direction'],
    inputAmount: string,
    tokenInSymbol: string,
  ) => Promise<SwapAllowanceReading | null>,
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
      const tokenInDecimals =
        state.direction === 'buy' ? refs.decimalsRef.current.stable : refs.decimalsRef.current.gd
      const amountIn = parseUnits(state.inputAmount, tokenInDecimals)

      // Read the broker allowance first: it decides whether the wallet will show one prompt
      // (swap) or two (approve, then swap), and it is displayed to the user either way.
      const allowanceReading = await readSwapAllowance(
        state.direction,
        state.inputAmount,
        state.tokenInSymbol,
      )
      const publicClient = refs.publicClientRef.current
      const walletClient = refs.walletClientRef.current
      if (!allowanceReading || !publicClient || !walletClient) {
        throw new Error('Wallet is not ready to sign.')
      }
      // An unreadable allowance or a previous allowance failure always asks for a new approval.
      const approvalNeeded =
        refs.forceApprovalRef.current ||
        allowanceReading.current === null ||
        allowanceReading.current < allowanceReading.required
      if (refs.sdkRef.current !== sdk || refs.statusRef.current !== 'confirm_dialog') return
      // The allowance read can be slow; do not ask the wallet to sign for an expired quote.
      if (state.quoteExpiresAt !== null && Date.now() >= state.quoteExpiresAt) {
        refreshExpiredQuote()
        return
      }
      applyStatePatch({
        status: approvalNeeded ? 'approval_pending' : 'swap_pending',
        error: null,
        txHash: null,
        approvalTxHash: null,
        allowance: allowanceReading.view,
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

      if (approvalNeeded) {
        // Approve the exact amount ourselves (instead of inside buy()/sell()) so we can wait for
        // the allowance to become visible, with back-off, before the swap simulation reads it.
        const approvalHash = await requestExactApproval(
          walletClient,
          allowanceReading.query,
          amountIn,
        )
        if (refs.sdkRef.current !== sdk) return
        applyStatePatch({ approvalTxHash: approvalHash })
        const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash: approvalHash })
        if (approvalReceipt.status !== 'success') {
          throw new Error('Transaction reverted on-chain: the approval failed.')
        }
        const visibleAllowance = await waitForAllowance(
          publicClient,
          allowanceReading.query,
          amountIn,
          () => refs.sdkRef.current !== sdk,
        )
        if (refs.sdkRef.current !== sdk) return
        if (visibleAllowance === null) {
          throw new Error('Approved allowance not visible yet.')
        }
        refs.forceApprovalRef.current = false
        // Approval and its confirmation can take a while; do not sign a swap on an expired quote.
        // The approval stays valid, so the next review will not ask for it again.
        if (state.quoteExpiresAt !== null && Date.now() >= state.quoteExpiresAt) {
          refreshExpiredQuote()
          return
        }
        applyStatePatch({
          status: 'swap_pending',
          allowance: describeAllowance(
            visibleAllowance,
            amountIn,
            tokenInDecimals,
            state.tokenInSymbol,
          ),
        })
      }

      const broker = sdk.getSwapSpender().toLowerCase()
      const swapSelector = toFunctionSelector(
        'swapIn(address,bytes32,address,address,uint256,uint256)',
      )
      // The SDK uses one callback for both swap and fallback approval broadcasts.
      // Show a pending swap only after identifying the actual broker call.
      const onHash = (hash: `0x${string}`) => {
        void publicClient
          .getTransaction({ hash })
          .then((tx) => {
            if (
              refs.sdkRef.current === sdk &&
              refs.statusRef.current === 'swap_pending' &&
              tx.to?.toLowerCase() === broker &&
              tx.input.startsWith(swapSelector)
            ) {
              applyStatePatch({ txHash: hash })
            }
          })
          // The RPC may not see the transaction until its receipt. Do not delay the swap.
          .catch(() => undefined)
      }

      const result =
        state.direction === 'buy'
          ? await sdk.buy(stableToken, amountIn, minReturn, onHash)
          : await sdk.sell(stableToken, amountIn, minReturn, onHash)

      if (refs.sdkRef.current !== sdk) return
      refs.quoteRefreshNoticeRef.current = null
      refs.forceApprovalRef.current = false
      applyStatePatch({
        status: 'swap_success',
        allowance: null,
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
      // Only publish the failure while this attempt's draft is still on screen; if the user
      // changed direction or amount meanwhile, a late failure must not overwrite the new draft.
      const attemptStillOnScreen = ATTEMPT_STATUSES.includes(refs.statusRef.current)
      if (refs.sdkRef.current === sdk && !attemptStillOnScreen) {
        console.error('[GoodReserveWidget] swap attempt failed after its draft was replaced', err)
      }
      if (refs.sdkRef.current === sdk && attemptStillOnScreen) {
        // An allowance failure makes the next attempt approve again; the pre-flight read of the
        // next attempt also forces approval when the allowance is missing or unreadable.
        refs.forceApprovalRef.current = isAllowanceError(err)
        applyStatePatch({
          status: 'swap_error',
          error: mapReserveError(err, 'Swap failed.'),
          allowance: state.allowance,
        })
        // Re-read the allowance without blocking the error screen, so it shows what is approved
        // now. The result is dropped if the user already moved on from this error.
        const errorStatusToken = refs.sdkRef.current
        readSwapAllowance(state.direction, state.inputAmount, state.tokenInSymbol)
          .then((allowanceAfterError) => {
            if (
              allowanceAfterError &&
              refs.sdkRef.current === errorStatusToken &&
              refs.statusRef.current === 'swap_error'
            ) {
              applyStatePatch({ allowance: allowanceAfterError.view })
            }
          })
          .catch((readError) => {
            console.error('[GoodReserveWidget] post-error allowance read failed', readError)
          })
      }
    } finally {
      refs.swapRequestRef.current = false
    }
  }, [
    applyStatePatch,
    readActiveChainId,
    refreshBalances,
    readSwapAllowance,
    refs,
    refreshExpiredQuote,
    state.allowance,
    state.chainId,
    state.direction,
    state.inputAmount,
    state.quote,
    state.quoteExpiresAt,
    state.slippagePercent,
    state.status,
    state.tokenInSymbol,
  ])
}
