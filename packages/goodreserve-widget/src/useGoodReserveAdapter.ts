import { useCallback, useMemo, useState } from 'react'
import type {
  ReserveSwapDirection,
  ReserveSwapWidgetAdapterResult,
  ReserveSwapWidgetAdapterState,
  ReserveWidgetEnvironment,
  ReserveWidgetTab,
} from './widgetRuntimeContract'
import { DEFAULT_SLIPPAGE_PERCENT, IDLE_HISTORY_VIEW, QUOTE_REFRESHED_NOTICE } from './constants'

import {
  balancesForDirection,
  getStableSymbol,
  useReserveBootstrap,
  useReserveRefSync,
  useReserveRefs,
} from './useReserveBootstrap'
import { useReserveAllowance } from './useReserveAllowance'
import { useReserveHistory } from './useReserveHistory'
import { useReserveQuote } from './useReserveQuote'
import { useReserveSwap } from './useReserveSwap'

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------
const initialState: ReserveSwapWidgetAdapterState = {
  status: 'no_provider',
  chainId: null,
  address: null,
  hasProvider: false,
  direction: 'buy',
  inputAmount: '',
  slippagePercent: DEFAULT_SLIPPAGE_PERCENT,
  tokenInSymbol: 'USDm',
  tokenOutSymbol: 'G$',
  tokenInBalance: '0.00',
  tokenOutBalance: '0.00',
  quote: null,
  warning: null,
  error: null,
  txHash: null,
  approvalTxHash: null,
  lastSwapOutput: null,
  quoteExpiresAt: null,
  allowance: null,
  activeTab: 'swap',
  history: IDLE_HISTORY_VIEW,
}

// ---------------------------------------------------------------------------
// Public adapter — composes focused sub-hooks:
//   useReserveBootstrap → SDK init, wallet, chain handling
//   useReserveQuote     → debounced quote pipeline
//   useReserveAllowance → broker allowance reads for the confirm drawer and errors
//   useReserveSwap      → swap execution flow
//   useReserveHistory   → Activity tab: cached, newest-week-first swap history
//   useMemo actions     → UI event adapters (setDirection, openConfirm, etc.)
// ---------------------------------------------------------------------------
export function useGoodReserveAdapter(
  mockState?: Partial<ReserveSwapWidgetAdapterState>,
  environment: ReserveWidgetEnvironment = 'production',
  xdcRpcUrl?: string,
): ReserveSwapWidgetAdapterResult {
  const [state, setState] = useState<ReserveSwapWidgetAdapterState>({
    ...initialState,
    ...mockState,
  })

  const refs = useReserveRefs(
    initialState.status,
    initialState.tokenInBalance,
    initialState.direction,
  )

  // Guarded setState — ignores updates after unmount.
  const applyStatePatch = useCallback(
    (patch: Partial<ReserveSwapWidgetAdapterState>) => {
      if (!refs.mountedRef.current) return
      setState((current) => {
        let hasChanges = false
        for (const key in patch) {
          if (
            current[key as keyof ReserveSwapWidgetAdapterState] !==
            patch[key as keyof ReserveSwapWidgetAdapterState]
          ) {
            hasChanges = true
            break
          }
        }
        return hasChanges ? { ...current, ...patch } : current
      })
    },
    [refs.mountedRef],
  )

  // Sync critical state slices into refs for cross-effect reads.
  useReserveRefSync(refs, state)

  // Forces the quote effect to re-run when nothing it keys on has changed.
  // Needed by the stale-quote recovery path, which clears the quote but leaves
  // inputAmount/direction/slippage untouched.
  const [quoteRefreshNonce, setQuoteRefreshNonce] = useState(0)
  const requestQuoteRefresh = useCallback(
    (notice: string | null) => {
      refs.quoteRefreshNoticeRef.current = notice
      setQuoteRefreshNonce((n) => n + 1)
    },
    [refs],
  )

  const refreshExpiredQuote = useCallback(() => {
    // Keep the amount and force the quote effect to run for the same inputs.
    applyStatePatch({
      status: 'amount_editing',
      quote: null,
      quoteExpiresAt: null,
      warning: QUOTE_REFRESHED_NOTICE,
    })
    requestQuoteRefresh(QUOTE_REFRESHED_NOTICE)
  }, [applyStatePatch, requestQuoteRefresh])

  // 1. Bootstrap: wallet connection, SDK construction, chain handling.
  const {
    allowedChainIds,
    chainId,
    connect,
    switchChain,
    readActiveChainId,
    refreshBalances,
    bootstrapSdk,
    targetChainId,
    networkError,
  } = useReserveBootstrap(
    refs,
    applyStatePatch,
    mockState,
    environment,
    requestQuoteRefresh,
    xdcRpcUrl,
  )

  // 2. Quote pipeline: debounced input → SDK quote → display derivation.
  useReserveQuote(refs, state, applyStatePatch, mockState, quoteRefreshNonce)

  // 3. Allowance reads: what the broker may currently spend of the input token.
  const { readSwapAllowance, refreshAllowance, invalidateAllowanceRefresh } = useReserveAllowance(
    refs,
    applyStatePatch,
  )

  // 4. Swap execution: stale-quote guard → approval → buy/sell → success/error.
  const executeSwap = useReserveSwap(
    refs,
    state,
    applyStatePatch,
    readActiveChainId,
    refreshBalances,
    refreshExpiredQuote,
    readSwapAllowance,
    allowedChainIds,
  )

  // 5. Activity tab: cached swap history, newest week first.
  const { refreshHistory } = useReserveHistory(
    refs,
    state,
    applyStatePatch,
    mockState,
    environment,
    xdcRpcUrl,
    bootstrapSdk,
  )

  // 6. UI action adapters — direction, amount, overlay, slippage, refresh.
  const actions = useMemo(
    () => ({
      connect: async () => {
        await connect()
      },
      switchChain: async (target: number) => {
        if (refs.swapRequestRef.current) return
        await switchChain(target)
      },
      setDirection: (direction: ReserveSwapDirection) => {
        if (refs.swapRequestRef.current) return
        // Any pending stale-quote notice is about the previous leg — drop it.
        refs.quoteRefreshNoticeRef.current = null
        // An allowance failure on the previous leg's token says nothing about this one.
        refs.forceApprovalRef.current = false
        invalidateAllowanceRefresh()
        const stableSymbol = getStableSymbol(chainId)
        applyStatePatch({
          direction,
          tokenInSymbol: direction === 'buy' ? stableSymbol : 'G$',
          tokenOutSymbol: direction === 'buy' ? 'G$' : stableSymbol,
          // Remap cached on-chain balances to the new in/out slots.
          ...balancesForDirection(
            direction,
            refs.balancesRef.current.stable,
            refs.balancesRef.current.gd,
          ),
          inputAmount: '',
          quote: null,
          status: 'idle',
          error: null,
          warning: null,
          txHash: null,
          approvalTxHash: null,
          lastSwapOutput: null,
          // The allowance belongs to the previous leg's token.
          allowance: null,
        })
      },
      setInputAmount: (value: string) => {
        if (refs.swapRequestRef.current) return
        if (value === state.inputAmount) return
        // The user re-entered an amount, so the stale-quote notice no longer applies.
        refs.quoteRefreshNoticeRef.current = null
        // An allowance read for the previous amount must not land on the new one.
        invalidateAllowanceRefresh()
        // Drop the previous quote immediately: it was computed for the old
        // amount and must not be reviewable while the new quote is pending.
        applyStatePatch({
          inputAmount: value,
          quote: null,
          quoteExpiresAt: null,
          status: value ? 'amount_editing' : 'idle',
        })
      },
      setMaxAmount: () => {
        if (refs.swapRequestRef.current) return
        if (state.inputAmount === state.tokenInBalance) return
        refs.quoteRefreshNoticeRef.current = null
        invalidateAllowanceRefresh()
        // Full precision on purpose: rounding here would leave dust behind and
        // stop MAX from actually spending the whole balance. The view formats
        // the display separately.
        applyStatePatch({
          inputAmount: state.tokenInBalance,
          quote: null,
          quoteExpiresAt: null,
          status: 'amount_editing',
        })
      },
      setSlippagePercent: (value: number) => {
        if (refs.swapRequestRef.current) return
        if (value === state.slippagePercent) return
        // The quote's minimum received depends on slippage, so it is dropped and
        // re-fetched. The overlay returns to a quote-less editing status rather
        // than the pre-overlay quote_ready, which would re-enable Review early.
        const statusAfterSlippageChange = state.inputAmount ? 'amount_editing' : 'idle'
        refs.previousStatusRef.current = statusAfterSlippageChange
        applyStatePatch({
          slippagePercent: value,
          quote: null,
          quoteExpiresAt: null,
          status: statusAfterSlippageChange,
        })
      },
      openSlippage: () => {
        if (refs.swapRequestRef.current) return
        if (state.status !== 'slippage_selection' && state.status !== 'confirm_dialog') {
          refs.previousStatusRef.current = state.status
        }
        applyStatePatch({ status: 'slippage_selection' })
      },
      closeSlippage: () => {
        if (refs.swapRequestRef.current) return
        applyStatePatch({ status: refs.previousStatusRef.current })
      },
      openConfirm: () => {
        if (
          refs.networkSwitchRef.current ||
          refs.swapRequestRef.current ||
          state.status !== 'quote_ready' ||
          !state.quote
        )
          return
        refs.previousStatusRef.current = state.status
        applyStatePatch({ status: 'confirm_dialog', allowance: null })
        // Show the currently approved amount while the user reviews the swap.
        void refreshAllowance(state.direction, state.inputAmount, state.tokenInSymbol)
      },
      closeConfirm: () => {
        if (refs.swapRequestRef.current) return
        invalidateAllowanceRefresh()
        applyStatePatch({ status: refs.previousStatusRef.current })
      },
      executeSwap: async () => {
        invalidateAllowanceRefresh()
        await executeSwap()
      },
      refreshExpiredQuote,
      refreshBalances,
      setActiveTab: (tab: ReserveWidgetTab) => applyStatePatch({ activeTab: tab }),
      refreshHistory,
      refresh: async () => {
        if (refs.swapRequestRef.current) return
        if (mockState) return
        // Rebuilding the SDK clears the quote and re-quotes the entered amount.
        await bootstrapSdk()
      },
    }),
    [
      applyStatePatch,
      bootstrapSdk,
      chainId,
      connect,
      executeSwap,
      invalidateAllowanceRefresh,
      mockState,
      switchChain,
      refs,
      refreshAllowance,
      refreshBalances,
      refreshHistory,
      refreshExpiredQuote,
      state.direction,
      state.inputAmount,
      state.quote,
      state.status,
      state.slippagePercent,
      state.tokenInBalance,
      state.tokenInSymbol,
    ],
  )

  return {
    // activeTab stays user-controlled under mocks (mocks only seed its initial value), so stories
    // can switch tabs while every other field is pinned to the fixture.
    state: { ...state, ...(mockState ?? {}), activeTab: state.activeTab },
    actions,
    targetChainId,
    networkError,
    environment,
    allowedChainIds,
  }
}
