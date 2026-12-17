import { useCallback } from 'react'
import { parseUnits } from 'viem'
import type {
  ReserveSwapWidgetAdapterState,
} from './widgetRuntimeContract'
import { isChainAllowed } from './constants'
import { mapReserveError } from './errors'
import type { ReserveRefs } from './useReserveBootstrap'

// ---------------------------------------------------------------------------
// Swap execution sub-hook.
//
// Responsibilities:
//   - Stale-quote guard (QUOTE_TTL_MS) + automatic re-quote.
//   - Live chain re-validation before signing.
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
  allowedChainIds: readonly number[] | null,
) {
  return useCallback(async () => {
    const sdk = refs.sdkRef.current
    if (!sdk || !state.quote || !state.inputAmount || state.status !== 'confirm_dialog' ||
      refs.networkSwitchRef.current || refs.swapRequestRef.current) return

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
        applyStatePatch({ status: 'quote_ready', warning: 'Could not verify your wallet network. Check your wallet and review the swap again.' })
        return
      }
      if (activeChainId !== state.chainId) {
        // The wallet read reconciles network state even without chainChanged.
        applyStatePatch({ status: 'idle', inputAmount: '', quote: null, quoteExpiresAt: null })
        return
      }
      if (!isChainAllowed(allowedChainIds, activeChainId)) {
        applyStatePatch({ status: 'unsupported_chain', inputAmount: '', quote: null, quoteExpiresAt: null })
        return
      }

      // The network check itself is asynchronous; do not sign if the quote
      // expired while the wallet was answering.
      if (state.quoteExpiresAt !== null && Date.now() >= state.quoteExpiresAt) {
        refreshExpiredQuote()
        return
      }
      applyStatePatch({ status: 'swap_pending', error: null, txHash: null })
      const stableToken = sdk.getStableTokenAddress()
      const amountIn = parseUnits(
        state.inputAmount,
        state.direction === 'buy' ? refs.decimalsRef.current.stable : refs.decimalsRef.current.gd,
      )

      // Reuse the exact minReturn that produced the displayed minimumReceived
      // so the on-chain floor matches what the user reviewed.
      const minReturn = state.quote.minReturnRaw
        ? BigInt(state.quote.minReturnRaw)
        : (() => {
            const quoteOut = parseUnits(
              state.quote!.outputAmount,
              state.direction === 'buy' ? refs.decimalsRef.current.gd : refs.decimalsRef.current.stable,
            )
            const slippageBps = BigInt(Math.round(state.slippagePercent * 100))
            return (quoteOut * (10_000n - slippageBps)) / 10_000n
          })()

      const onHash = (hash: `0x${string}`) => {
        if (refs.sdkRef.current === sdk) applyStatePatch({ txHash: hash })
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
      refs.swapRequestRef.current = false
    }
  }, [
    allowedChainIds,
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
