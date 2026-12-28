// Converts low-level reserve/viem errors into concise user-facing messages.
// Unmatched errors return a generic fallback (and are logged) so raw viem
// output — which can leak RPC URLs, contract addresses, or revert hex — is
// never surfaced directly in the UI.
//
// Coverage mirrors citizen-claim-widget's humanReadableError (network/timeout/
// rejection/revert-reason handling) so both widgets behave consistently. A
// future consolidation to a shared @goodwidget/core util is a maintainer
// decision; for now the duplication is intentional, small, and aligned.

type ErrorMatcher = {
  /** Substrings (lowercased) that, if any match the error message, trigger this rule. */
  match: readonly string[]
  /** User-facing message returned when this rule matches. */
  message: string
}

// Substrings (lowercased) that identify an ERC20 allowance failure, whether thrown by the
// token ("transfer amount exceeds allowance") or by the SDK ("approved allowance not visible").
const ALLOWANCE_ERROR_NEEDLES = ['allowance'] as const

// Ordered most-specific first; the first match wins. The list is read-only so
// callers can't mutate it at runtime.
const RESERVE_ERROR_RULES: readonly ErrorMatcher[] = [
  // User rejected / canceled in wallet (EIP-1193 4001 / ethers ACTION_REJECTED).
  {
    match: ['user rejected', 'user denied', '4001', 'action_rejected'],
    message: 'Transaction canceled in wallet.',
  },
  // Network-level failures (fetch/connection issues).
  {
    match: [
      'failed to fetch',
      'http request failed',
      'fetch failed',
      'networkerror',
      'net::err_',
      'econnrefused',
      'econnreset',
      'etimedout',
    ],
    message: 'Unable to reach the network. Check your connection and try again.',
  },
  // Timeout.
  {
    match: ['timeout', 'timed out'],
    message: 'The request timed out. Please try again.',
  },
  // SDK-thrown mined-but-reverted transaction (ReserveTransactionError). Must
  // precede the generic 'revert' rule, which would hide that a refresh is needed.
  {
    match: ['transaction reverted on-chain'],
    message: 'The transaction reverted on-chain. Refresh the quote and try again.',
  },
  // SDK-thrown wallet/read-client chain mismatch (e.g. the wallet switched
  // networks while the confirm dialog was open).
  {
    match: ['does not match reserve read-client chain'],
    message: 'Your wallet is on a different network. Switch back and try again.',
  },
  // Missing/insufficient token approval (e.g. SuperToken "transfer amount exceeds
  // allowance", or the SDK's "approved allowance not visible"). Must precede the
  // generic 'revert' rule, which would surface the raw contract message. The next
  // attempt re-reads the allowance and always asks the wallet to approve again; it
  // never resubmits the old swap silently.
  {
    match: ALLOWANCE_ERROR_NEEDLES,
    message:
      'The token approval was not enough for this swap. The approved amount is shown below. Press Try again, review the swap and approve again in your wallet.',
  },
  // On-chain revert — extract a clean, sanitized reason before falling back to
  // a generic message (never surface raw revert hex / addresses).
  {
    match: ['revert'],
    message: 'Quote or swap reverted on-chain. Try a smaller amount.',
  },
  // Reserve-specific: wallet gas, ERC20 allowance, slippage, missing SDK.
  { match: ['insufficient funds'], message: 'Insufficient funds for token amount or gas.' },
  { match: ['slippage'], message: 'Slippage too high. Increase tolerance or reduce trade size.' },
  { match: ['unsupported chain'], message: 'Switch to Celo or XDC to continue.' },
  {
    match: ['cannot find package', 'module not found'],
    message: 'GoodReserve SDK package is unavailable in this environment.',
  },
]

// Extracts a sanitized revert reason (e.g. "execution reverted: amount too low")
// from a viem-style error message, capped at 80 chars with non-printables
// stripped. Returns null if no clean reason is found.
function extractRevertReason(message: string): string | null {
  const reasonMatch = message.match(/reason:\s*(.+?)(?:\n|$)/i)
  if (!reasonMatch) return null
  const reason = reasonMatch[1]
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 80)
  return reason || null
}

// viem error class names for failures of the node or its connection (not of the contract call).
// Their message embeds the called function ("allowance(address owner, ...)"), which would
// otherwise look like an allowance failure.
const TRANSPORT_ERROR_NAMES = [
  'HttpRequestError',
  'TimeoutError',
  'WebSocketRequestError',
  'UrlRequiredError',
  // The node refused the request because of a rate/range limit (JSON-RPC -32005) or because it
  // is temporarily unavailable. Contract reverts are deliberately not listed here.
  'LimitExceededRpcError',
  'ResourceUnavailableRpcError',
] as const

// True when the error, or any error in its cause chain, is a node connection failure.
function isTransportError(err: unknown): boolean {
  let current: unknown = err
  // The depth cap guards against circular cause chains.
  for (let depth = 0; depth < 10 && current instanceof Error; depth++) {
    if ((TRANSPORT_ERROR_NAMES as readonly string[]).includes(current.name)) return true
    current = current.cause
  }
  return false
}

// True when the error is an allowance failure, so the next attempt must request approval again.
export function isAllowanceError(err: unknown): boolean {
  if (isTransportError(err)) return false
  const message = err instanceof Error ? err.message : String(err ?? '')
  const lower = message.toLowerCase()
  return ALLOWANCE_ERROR_NEEDLES.some((needle) => lower.includes(needle))
}

export function mapReserveError(err: unknown, fallback: string): string {
  // Always log the raw error for diagnostics, regardless of how it maps.
  console.error('[GoodReserveWidget]', err)

  const message = err instanceof Error ? err.message : String(err ?? fallback)
  const lower = message.toLowerCase()

  for (const rule of RESERVE_ERROR_RULES) {
    // A node connection failure that merely mentions "allowance" is not an allowance failure.
    if (rule.match === ALLOWANCE_ERROR_NEEDLES && isTransportError(err)) continue
    if (rule.match.some((needle) => lower.includes(needle))) {
      // Special-case revert: try to extract a clean reason, otherwise use the
      // generic revert message.
      if (rule.match[0] === 'revert') {
        const reason = extractRevertReason(message)
        if (reason) return `Swap reverted: ${reason}`
      }
      return rule.message
    }
  }

  return fallback
}
