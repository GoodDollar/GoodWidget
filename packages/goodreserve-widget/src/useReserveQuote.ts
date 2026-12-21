import { useEffect } from 'react'
import { formatUnits, parseUnits } from 'viem'
import type { ReserveSwapWidgetAdapterState } from './widgetRuntimeContract'
import { QUOTE_DEBOUNCE_MS, QUOTE_TTL_MS, RESERVE_STATS_GRACE_MS } from './constants'
import { mapReserveError } from './errors'
import { formatExitContribution, formatPriceImpact } from './priceImpact'
import type { ReserveRefs } from './useReserveBootstrap'

// ---------------------------------------------------------------------------
// Quote pipeline sub-hook.
//
// Responsibilities:
//   - Debounce the user's input amount.
//   - Validate parseability and BigInt balance gate.
//   - Call the SDK quote methods (getBuyQuote / getSellQuote).
//   - Derive display values: outputAmount, price, minimumReceived, minReturnRaw.
//   - Advance status: amount_editing → quote_loading → quote_ready / quote_error.
// ---------------------------------------------------------------------------
export function useReserveQuote(
  refs: ReserveRefs,
  state: ReserveSwapWidgetAdapterState,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
  mockState: Partial<ReserveSwapWidgetAdapterState> | undefined,
  /**
   * Bumped by the adapter to force a re-quote when no user-facing input changed
   * — currently only the stale-quote recovery path in useReserveSwap.
   */
  quoteRefreshNonce: number,
): void {
  useEffect(() => {
    // Every run of this effect means the inputs changed, so any request still
    // in flight belongs to an older input and its result must be discarded.
    const requestId = ++refs.quoteRequestIdRef.current
    if (mockState || !refs.sdkRef.current) return
    const sdk = refs.sdkRef.current

    if (!state.inputAmount) {
      // A successful swap clears inputAmount as part of its success patch,
      // which re-triggers this effect. Don't clobber terminal swap states
      // (success/error/pending) back to idle.
      const current = refs.statusRef.current
      if (
        current === 'swap_success' ||
        current === 'swap_error' ||
        current === 'swap_pending' ||
        current === 'approval_pending'
      ) {
        return
      }
      applyStatePatch({ quote: null, warning: null, error: null, status: 'idle' })
      return
    }

    const inDecimals =
      state.direction === 'buy' ? refs.decimalsRef.current.stable : refs.decimalsRef.current.gd
    const outDecimals =
      state.direction === 'buy' ? refs.decimalsRef.current.gd : refs.decimalsRef.current.stable

    // Parse the amount in BigInt base units once; reject anything parseUnits
    // can't handle (avoids float precision in the gate and balance comparison).
    let input: bigint
    try {
      input = parseUnits(state.inputAmount, inDecimals)
    } catch {
      applyStatePatch({ quote: null, status: 'amount_editing' })
      return
    }
    if (input <= 0n) {
      applyStatePatch({ quote: null, status: 'amount_editing' })
      return
    }

    const isQuoteRequestSuperseded = () =>
      requestId !== refs.quoteRequestIdRef.current || refs.sdkRef.current !== sdk

    const timeoutId = setTimeout(async () => {
      if (isQuoteRequestSuperseded()) return
      try {
        // BigInt balance comparison — no float rounding at the last decimal.
        let balanceBigInt: bigint
        try {
          balanceBigInt = parseUnits(refs.tokenInBalanceRef.current, inDecimals)
        } catch {
          balanceBigInt = 0n
        }
        if (input > balanceBigInt) {
          refs.quoteRefreshNoticeRef.current = null
          applyStatePatch({
            status: 'insufficient_balance',
            warning: 'Input exceeds your available token balance.',
            quote: null,
            error: null,
          })
          return
        }

        // Carry any pending stale-quote notice through the refetch instead of
        // blanking it, so the user still sees why they were bounced back.
        applyStatePatch({
          status: 'quote_loading',
          warning: refs.quoteRefreshNoticeRef.current,
          error: null,
        })
        const stableToken = sdk.getStableTokenAddress()
        // Pool stats are read alongside the quote so price impact and exit
        // contribution describe the same pool state as the quoted output. A stats
        // failure or a stats read slower than RESERVE_STATS_GRACE_MS only degrades those
        // two rows to "N/A"; it never blocks the quote.
        const reserveStatsPromise = sdk.getReserveStats().catch(() => null)
        const output =
          state.direction === 'buy'
            ? await sdk.getBuyQuote(stableToken, input)
            : await sdk.getSellQuote(input, stableToken)
        // The quote's validity window starts when the quote itself returns.
        const quoteReceivedAt = Date.now()
        let statsGraceTimerId: ReturnType<typeof setTimeout> | undefined
        const reserveStats = await Promise.race([
          reserveStatsPromise,
          new Promise<null>((resolve) => {
            statsGraceTimerId = setTimeout(() => resolve(null), RESERVE_STATS_GRACE_MS)
          }),
        ])
        // Do not leave the grace timer scheduled when the statistics arrived first.
        clearTimeout(statsGraceTimerId)

        // Drop the response if the input changed, or the SDK was rebuilt for
        // another network, while the request was in flight.
        if (isQuoteRequestSuperseded()) return

        // Slippage and minimum-received are derived in BigInt so the value shown
        // to the user is exactly the minReturn submitted on-chain (no float drift).
        const slippageBps = BigInt(Math.round(state.slippagePercent * 100))
        const minReturn = (output * (10_000n - slippageBps)) / 10_000n

        const outputFormatted = formatUnits(output, outDecimals)
        const minReceivedFormatted = formatUnits(minReturn, outDecimals)
        // Display-only unit price: OUTPUT per INPUT (rate shown to user).
        const inputNum = Number(formatUnits(input, inDecimals))
        const outputNum = Number(outputFormatted)
        const price = inputNum === 0 ? '0.00000' : (outputNum / inputNum).toFixed(5)

        applyStatePatch({
          status: 'quote_ready',
          quote: {
            outputAmount: outputFormatted,
            price,
            minimumReceived: minReceivedFormatted,
            minReturnRaw: minReturn.toString(),
            priceImpactPercent: formatPriceImpact({
              direction: state.direction,
              stats: reserveStats,
              inputAmount: inputNum,
              outputAmount: outputNum,
            }),
            exitContributionPercent: formatExitContribution(state.direction, reserveStats),
          },
          quoteExpiresAt: quoteReceivedAt + QUOTE_TTL_MS,
          warning: refs.quoteRefreshNoticeRef.current,
          error: null,
        })
      } catch (err: unknown) {
        // A superseded request must not surface its error over newer state.
        if (isQuoteRequestSuperseded()) return
        refs.quoteRefreshNoticeRef.current = null
        applyStatePatch({
          status: 'quote_error',
          quote: null,
          warning: null,
          error: mapReserveError(err, 'Failed to fetch reserve quote.'),
        })
      }
    }, QUOTE_DEBOUNCE_MS)

    return () => clearTimeout(timeoutId)
    // Note: tokenInBalance is intentionally read via ref (not a dep) so a
    // post-swap/direction-toggle balance update does not restart the debounce.
  }, [
    applyStatePatch,
    mockState,
    quoteRefreshNonce,
    refs,
    state.direction,
    state.inputAmount,
    state.slippagePercent,
  ])
}
