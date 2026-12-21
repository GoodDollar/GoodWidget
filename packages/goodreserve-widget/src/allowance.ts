import { erc20ABI } from '@goodsdks/good-reserve'
import type { createPublicClient } from 'viem'

type ReservePublicClient = ReturnType<typeof createPublicClient>

const ALLOWANCE_POLL_INTERVAL_MS = 1_000
// Long enough to cover a slow approval confirmation on Celo or XDC.
const ALLOWANCE_POLL_MAX_ATTEMPTS = 90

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

// Polls until the spender's allowance covers `requiredAmount`, so the UI can move from
// "approve" to "confirm the swap" exactly when the SDK is about to ask for the second
// signature. Returns false if polling was stopped or timed out.
export async function waitForAllowance(
  publicClient: ReservePublicClient,
  query: AllowanceQuery,
  requiredAmount: bigint,
  shouldStop: () => boolean,
): Promise<boolean> {
  for (let attempt = 0; attempt < ALLOWANCE_POLL_MAX_ATTEMPTS; attempt++) {
    if (shouldStop()) return false
    try {
      if ((await readAllowance(publicClient, query)) >= requiredAmount) return true
    } catch {
      // A failed poll is retried on the next tick; the SDK surfaces real failures itself.
    }
    await new Promise<void>((resolve) => setTimeout(resolve, ALLOWANCE_POLL_INTERVAL_MS))
  }
  return false
}
