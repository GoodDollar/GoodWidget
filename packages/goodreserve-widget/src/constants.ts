import type { ReserveHistoryView } from './widgetRuntimeContract'
// Chain ids and SDK support derivation come from @goodsdks/good-reserve (re-
// exported here so callers don't need to depend on the SDK directly for type-
// only references). Re-exporting keeps the widget's public surface stable while
// making the SDK the single source of truth for these values.
import { CELO_CHAIN_ID, XDC_CHAIN_ID, getReserveChainFromId } from '@goodsdks/good-reserve'
export { CELO_CHAIN_ID, XDC_CHAIN_ID, getReserveChainFromId }

/** `null` means the host set no allowlist; an array (even empty) restricts Reserve to those chains. */
export const isChainAllowed = (allowed: readonly number[] | null | undefined, chainId: number): boolean =>
  allowed == null || allowed.includes(chainId)

// G$ decimals fallback used before the SDK's getReserveStats() returns.
// G$: 18 decimal places on all supported Reserve chains (Celo, XDC).
// (G$ uses 2 decimals on Fuse only, but the GoodReserve is not deployed on Fuse).
export const DEFAULT_GD_DECIMALS = 18

// Chain-aware stable token decimals fallback.
// Celo  → USDm  → 18 decimals
// XDC   → USDC  →  6 decimals (verified on-chain: xdcscan.com)
// The canonical value is always read from SDK stats at runtime via getReserveStats().
export const getStableDecimals = (chainId: number | null): number =>
  chainId === XDC_CHAIN_ID ? 6 : 18

// Debounce used for quote requests while user edits amount.
export const QUOTE_DEBOUNCE_MS = 400

// How long a fetched quote is considered fresh enough to submit on-chain.
// Reserve prices move; a stale quote's minReturn could no longer be safe.
export const QUOTE_TTL_MS = 60_000

// How long a returned quote waits for the optional pool statistics (price impact and exit
// contribution) before it is shown without them.
export const RESERVE_STATS_GRACE_MS = 1_500

// Default slippage persisted in widget-local state.
export const DEFAULT_SLIPPAGE_PERCENT = 0.1

// Shown when a quote expires between opening the confirm drawer and pressing
// Confirm. The widget re-quotes automatically; this explains the bounce back.
export const QUOTE_REFRESHED_NOTICE = 'Quote refreshed — review the new amount before confirming.'

// How many days back the Activity tab scans for swaps.
export const HISTORY_LOOKBACK_DAYS = 30

// Activity-tab state before anything was requested (no wallet, tab never opened).
export const IDLE_HISTORY_VIEW: ReserveHistoryView = {
  status: 'idle',
  items: [],
  lookbackDays: HISTORY_LOOKBACK_DAYS,
  scannedBackToMs: null,
  incomplete: false,
  error: null,
}
