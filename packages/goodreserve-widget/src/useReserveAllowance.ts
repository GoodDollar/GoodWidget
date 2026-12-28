import { useCallback, useRef } from 'react'
import { parseUnits } from 'viem'
import type {
  ReserveAllowanceView,
  ReserveSwapDirection,
  ReserveSwapWidgetAdapterState,
} from './widgetRuntimeContract'
import { describeAllowance, readAllowanceOrNull, type AllowanceQuery } from './allowance'
import type { ReserveRefs } from './useReserveBootstrap'

export interface SwapAllowanceReading {
  query: AllowanceQuery
  /** Amount (base units) the swap spends and therefore needs approved. */
  required: bigint
  /** Current broker allowance (base units); null when the read failed. */
  current: bigint | null
  view: ReserveAllowanceView
}

// ---------------------------------------------------------------------------
// Allowance sub-hook: reads the broker's current allowance for the token being
// spent so it can be displayed (confirm drawer, error block) and so the swap
// flow knows whether to request an approval.
// ---------------------------------------------------------------------------
export function useReserveAllowance(
  refs: ReserveRefs,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
) {
  // Identifies the newest confirm-drawer refresh; older reads are discarded when they finish.
  const latestRefreshIdRef = useRef(0)

  // Reads the allowance for spending `inputAmount` of the direction's input token.
  // Returns null when the SDK/wallet is not ready or the amount is not a valid number.
  const readSwapAllowance = useCallback(
    async (
      direction: ReserveSwapDirection,
      inputAmount: string,
      tokenInSymbol: string,
    ): Promise<SwapAllowanceReading | null> => {
      const sdk = refs.sdkRef.current
      const publicClient = refs.publicClientRef.current
      const signerAddress = refs.walletClientRef.current?.account?.address
      if (!sdk || !publicClient || !signerAddress) return null

      const tokenInDecimals =
        direction === 'buy' ? refs.decimalsRef.current.stable : refs.decimalsRef.current.gd
      let required: bigint
      try {
        required = parseUnits(inputAmount, tokenInDecimals)
      } catch {
        return null
      }

      // The approval spender is the Mento broker; without it no allowance can be checked.
      const routeInfo = sdk.getRouteInfo()
      if (!routeInfo.broker) throw new Error('Reserve route is missing the broker address.')
      const query: AllowanceQuery = {
        token: direction === 'buy' ? routeInfo.stableToken : routeInfo.goodDollar,
        owner: signerAddress,
        spender: routeInfo.broker,
      }
      const current = await readAllowanceOrNull(publicClient, query)
      return {
        query,
        required,
        current,
        view: describeAllowance(current, required, tokenInDecimals, tokenInSymbol),
      }
    },
    [refs],
  )

  // Makes any refresh that is still reading stale, e.g. when the review closes or the swap inputs change.
  const invalidateAllowanceRefresh = useCallback(() => {
    latestRefreshIdRef.current++
  }, [])

  // Reads and publishes the allowance to widget state (best effort; failures leave the view as-is).
  const refreshAllowance = useCallback(
    async (direction: ReserveSwapDirection, inputAmount: string, tokenInSymbol: string) => {
      const sdk = refs.sdkRef.current
      const refreshId = ++latestRefreshIdRef.current
      try {
        const reading = await readSwapAllowance(direction, inputAmount, tokenInSymbol)
        const isLatestRefresh = refreshId === latestRefreshIdRef.current
        if (reading && isLatestRefresh && refs.sdkRef.current === sdk) {
          applyStatePatch({ allowance: reading.view })
        }
      } catch (err) {
        console.error('[GoodReserveWidget] allowance refresh failed', err)
      }
    },
    [applyStatePatch, readSwapAllowance, refs],
  )

  return { readSwapAllowance, refreshAllowance, invalidateAllowanceRefresh }
}
