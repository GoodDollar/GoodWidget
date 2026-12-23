import type { ReserveSwapDirection } from './widgetRuntimeContract'

// Reserve stats report the ratio and exit contribution as fixed-point numbers
// scaled by 1e8 (e.g. 39794763 = 39.79 %, 10000000 = 10 %).
const RESERVE_FIXED_POINT_SCALE = 1e8

// Shown when a value cannot be derived reliably; never rendered as 0 %.
export const UNKNOWN_PERCENT_LABEL = 'N/A'
// Shown for the exit contribution on buys, where the reserve charges none.
export const NOT_APPLICABLE_LABEL = 'Not applicable'

// Below this the impact is real but too small to display as a number.
const NEGLIGIBLE_PERCENT = 0.01

export interface ReserveStatsForPricing {
  /** Stable-token reserve balance, 18-decimal fixed point as reported by the pool. */
  poolReserveBalance: bigint | null
  /** G$ supply of the pool, 18-decimal fixed point. */
  poolTokenSupply: bigint | null
  /** Reserve ratio scaled by 1e8. */
  reserveRatio: number | null
  /** Exit contribution scaled by 1e8. */
  exitContribution: number | null
}

const ONE_TOKEN_18 = 1e18

// Exit contribution as a fraction (0.1 = 10 %), read from the same stats snapshot as the quote.
export function exitContributionFraction(stats: ReserveStatsForPricing | null): number | null {
  if (!stats || stats.exitContribution === null || !Number.isFinite(stats.exitContribution))
    return null
  return stats.exitContribution / RESERVE_FIXED_POINT_SCALE
}

// Exit contribution label for the review screen: only selling G$ is charged, and the
// contribution is already part of the quoted output, so it is shown, never deducted again.
export function formatExitContribution(
  direction: ReserveSwapDirection,
  stats: ReserveStatsForPricing | null,
): string {
  if (direction === 'buy') return NOT_APPLICABLE_LABEL
  const fraction = exitContributionFraction(stats)
  if (fraction === null) return UNKNOWN_PERCENT_LABEL
  return fraction === 0 ? '0%' : `${(fraction * 100).toFixed(2)}%`
}

interface PriceImpactInput {
  direction: ReserveSwapDirection
  stats: ReserveStatsForPricing | null
  /** Amount paid, in whole tokens (stable on buy, G$ on sell). */
  inputAmount: number
  /** Quoted amount received, in whole tokens, exit contribution already included. */
  outputAmount: number
}

// Price impact = how far the executed price is from the pool's pre-trade spot price,
// measured separately from slippage and from the exit contribution:
//   spot (stable per G$) = reserveBalance / (tokenSupply * reserveRatio)
// Selling compares against the spot price net of the exit contribution so the fee is
// not counted twice. Returns N/A whenever any input is missing or non-positive.
export function formatPriceImpact({
  direction,
  stats,
  inputAmount,
  outputAmount,
}: PriceImpactInput): string {
  if (!stats || !(inputAmount > 0) || !(outputAmount > 0)) return UNKNOWN_PERCENT_LABEL
  if (
    stats.poolReserveBalance === null ||
    stats.poolTokenSupply === null ||
    stats.reserveRatio === null
  )
    return UNKNOWN_PERCENT_LABEL

  const reserveBalance = Number(stats.poolReserveBalance) / ONE_TOKEN_18
  const tokenSupply = Number(stats.poolTokenSupply) / ONE_TOKEN_18
  const reserveRatio = stats.reserveRatio / RESERVE_FIXED_POINT_SCALE
  const spotStablePerGoodDollar = reserveBalance / (tokenSupply * reserveRatio)
  if (!Number.isFinite(spotStablePerGoodDollar) || spotStablePerGoodDollar <= 0)
    return UNKNOWN_PERCENT_LABEL

  let impactFraction: number
  if (direction === 'buy') {
    const executedStablePerGoodDollar = inputAmount / outputAmount
    impactFraction = executedStablePerGoodDollar / spotStablePerGoodDollar - 1
  } else {
    const exitFraction = exitContributionFraction(stats)
    if (exitFraction === null) return UNKNOWN_PERCENT_LABEL
    const executedStablePerGoodDollar = outputAmount / inputAmount
    impactFraction =
      1 - executedStablePerGoodDollar / (spotStablePerGoodDollar * (1 - exitFraction))
  }
  if (!Number.isFinite(impactFraction)) return UNKNOWN_PERCENT_LABEL

  // A materially better price than spot indicates inconsistent pool and quote snapshots.
  const impactPercent = impactFraction * 100
  if (impactPercent <= -NEGLIGIBLE_PERCENT) return UNKNOWN_PERCENT_LABEL
  return impactPercent < NEGLIGIBLE_PERCENT
    ? `<${NEGLIGIBLE_PERCENT}%`
    : `${impactPercent.toFixed(2)}%`
}
