import { erc20ABI } from '@goodsdks/good-reserve'
import { formatUnits, type createPublicClient, type createWalletClient } from 'viem'
import type { ReserveAllowanceView } from './widgetRuntimeContract'

type ReservePublicClient = ReturnType<typeof createPublicClient>
type ReserveWalletClient = ReturnType<typeof createWalletClient>

// Back-off schedule for catching an allowance that was just granted: the approval receipt
// can be visible on one RPC node while the node serving the next read is still a block behind.
const ALLOWANCE_BACKOFF_INITIAL_DELAY_MS = 500
const ALLOWANCE_BACKOFF_MULTIPLIER = 1.6
const ALLOWANCE_BACKOFF_MAX_DELAY_MS = 8_000
// Long enough to cover a slow approval confirmation on Celo or XDC.
const ALLOWANCE_BACKOFF_TOTAL_BUDGET_MS = 120_000

// Allowances at or above this are treated as "unlimited" for display; infinite approvals
// are stored as 2^256 - 1 and would otherwise render as a 60-digit number.
const UNLIMITED_ALLOWANCE_THRESHOLD = 2n ** 255n

export interface AllowanceQuery {
  token: `0x${string}`
  owner: `0x${string}`
  spender: `0x${string}`
}

export async function readAllowance(
  publicClient: ReservePublicClient,
  query: AllowanceQuery,
): Promise<bigint> {
  return (await publicClient.readContract({
    address: query.token,
    abi: erc20ABI,
    functionName: 'allowance',
    args: [query.owner, query.spender],
  })) as bigint
}

// Returns null when the read fails so callers can treat "unknown allowance" as a state of its
// own (and ask for a fresh approval) instead of failing the whole swap on a flaky RPC.
export async function readAllowanceOrNull(
  publicClient: ReservePublicClient,
  query: AllowanceQuery,
): Promise<bigint | null> {
  try {
    return await readAllowance(publicClient, query)
  } catch (err) {
    console.error('[GoodReserveWidget] allowance read failed', err)
    return null
  }
}

// Builds the allowance summary shown in the confirm drawer and error block.
export function describeAllowance(
  current: bigint | null,
  required: bigint,
  decimals: number,
  symbol: string,
): ReserveAllowanceView {
  const requiredLabel = formatUnits(required, decimals)
  if (current === null) {
    return { current: null, required: requiredLabel, symbol, status: 'unknown' }
  }
  const currentLabel =
    current >= UNLIMITED_ALLOWANCE_THRESHOLD ? 'Unlimited' : formatUnits(current, decimals)
  return {
    current: currentLabel,
    required: requiredLabel,
    symbol,
    status: current >= required ? 'sufficient' : 'insufficient',
  }
}

// Delay before the given (zero-based) retry attempt: 0.5s, 0.8s, 1.3s ... capped at 8s.
export function allowanceBackoffDelayMs(attempt: number): number {
  return Math.min(
    ALLOWANCE_BACKOFF_MAX_DELAY_MS,
    Math.round(ALLOWANCE_BACKOFF_INITIAL_DELAY_MS * ALLOWANCE_BACKOFF_MULTIPLIER ** attempt),
  )
}

// Asks the wallet for an exact-amount approval of the broker and returns its hash. The SDK
// would do this inside buy()/sell(), but then verifies and swaps in one uninterruptible
// call; approving here lets the widget wait for the allowance with back-off in between.
export async function requestExactApproval(
  walletClient: ReserveWalletClient,
  query: AllowanceQuery,
  amount: bigint,
): Promise<`0x${string}`> {
  if (!walletClient.account) throw new Error('Wallet is not ready to sign.')
  return walletClient.writeContract({
    account: walletClient.account,
    chain: walletClient.chain,
    address: query.token,
    abi: erc20ABI,
    functionName: 'approve',
    args: [query.spender, amount],
  })
}

// Re-reads the allowance with exponential back-off until it covers `requiredAmount`, so the
// swap is only submitted once the node serving the swap simulation can see the approval.
// Resolves with the visible allowance, or null if polling was stopped or the time budget ran out.
export async function waitForAllowance(
  publicClient: ReservePublicClient,
  query: AllowanceQuery,
  requiredAmount: bigint,
  shouldStop: () => boolean,
): Promise<bigint | null> {
  const deadline = Date.now() + ALLOWANCE_BACKOFF_TOTAL_BUDGET_MS
  for (let attempt = 0; Date.now() < deadline; attempt++) {
    if (shouldStop()) return null
    // A slow read must not run past the budget, so it races against the remaining time.
    const allowance = await withTimeoutOrNull(
      readAllowanceOrNull(publicClient, query),
      deadline - Date.now(),
    )
    if (allowance !== null && allowance >= requiredAmount) return allowance
    // The last pause is cut to the remaining budget so the total never exceeds it.
    const pauseMs = Math.min(allowanceBackoffDelayMs(attempt), deadline - Date.now())
    if (pauseMs <= 0) return null
    await new Promise<void>((resolve) => setTimeout(resolve, pauseMs))
  }
  return null
}

// Resolves with the promise's value, or null if it does not settle within `timeoutMs`.
function withTimeoutOrNull<Value>(
  promise: Promise<Value>,
  timeoutMs: number,
): Promise<Value | null> {
  return new Promise((resolve) => {
    const timerId = setTimeout(() => resolve(null), Math.max(0, timeoutMs))
    promise.then(
      (value) => {
        clearTimeout(timerId)
        resolve(value)
      },
      () => {
        clearTimeout(timerId)
        resolve(null)
      },
    )
  })
}
