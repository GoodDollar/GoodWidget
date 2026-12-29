import { useCallback, useEffect, useRef, useState } from 'react'
import { HISTORY_PAGE_SIZE } from '../constants.ts'
import { deriveHistoryRows, type HistoryRow } from '../history.ts'
import type { GovStakingService } from '../widgetRuntimeContract'

export type GovHistoryStatus = 'idle' | 'loading' | 'ready' | 'error'

interface HistoryState {
  account: string | null
  status: GovHistoryStatus
  rows: HistoryRow[]
  /** A refresh failed while rows from an earlier read are still shown. */
  refreshFailed: boolean
  refreshing: boolean
}

const IDLE: HistoryState = {
  account: null,
  status: 'idle',
  rows: [],
  refreshFailed: false,
  refreshing: false,
}

/**
 * Loads the staking history once the History tab is opened, then keeps it until
 * refreshed. One raw log read feeds every row; block timestamps are fetched only
 * for the rows currently on screen.
 */
export function useGovHistory(service: GovStakingService, account: string | null, active: boolean) {
  const [state, setState] = useState<HistoryState>(IDLE)
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE)
  const [timestamps, setTimestamps] = useState<Record<string, number>>({})
  const [staleToken, setStaleToken] = useState(0)
  const [dateRetry, setDateRetry] = useState(0)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const requestRef = useRef(0)
  const loadedRef = useRef<{ account: string; token: number } | null>(null)

  const load = useCallback(
    async (target: string, mode: 'first' | 'refresh') => {
      const request = ++requestRef.current
      if (mode === 'first') {
        setState({
          account: target,
          status: 'loading',
          rows: [],
          refreshFailed: false,
          refreshing: false,
        })
      } else {
        setState((prev) => ({ ...prev, refreshing: true, refreshFailed: false }))
      }
      try {
        const rows = deriveHistoryRows(await service.readHistory(target))
        if (request !== requestRef.current) return
        setState({
          account: target,
          status: 'ready',
          rows,
          refreshFailed: false,
          refreshing: false,
        })
      } catch {
        if (request !== requestRef.current) return
        setState((prev) =>
          prev.status === 'ready' && prev.account === target
            ? { ...prev, refreshFailed: true, refreshing: false }
            : {
                account: target,
                status: 'error',
                rows: [],
                refreshFailed: false,
                refreshing: false,
              },
        )
      }
    },
    [service],
  )

  // Rows and block dates belong to one account on one service; drop them when either changes.
  const serviceRef = useRef(service)
  useEffect(() => {
    const serviceChanged = serviceRef.current !== service
    serviceRef.current = service
    const accountChanged = loadedRef.current !== null && loadedRef.current.account !== account
    if (account && !serviceChanged && !accountChanged) return
    requestRef.current += 1
    loadedRef.current = null
    setState(IDLE)
    setVisibleCount(HISTORY_PAGE_SIZE)
    setTimestamps({})
    setSettledKey(null)
  }, [account, service])

  useEffect(() => {
    if (!active || !account) return
    const loaded = loadedRef.current
    if (!loaded || loaded.account !== account) {
      loadedRef.current = { account, token: staleToken }
      void load(account, 'first')
    } else if (loaded.token !== staleToken) {
      loadedRef.current = { account, token: staleToken }
      void load(account, 'refresh')
    }
  }, [active, account, staleToken, load])

  const current: HistoryState = state.account === account ? state : IDLE

  const visibleRows = current.rows.slice(0, visibleCount)
  const visibleKey = visibleRows
    .map((row) => row.blockNumber)
    .filter((block): block is bigint => block !== null)
    .map((block) => block.toString())
    .join(',')
  const timestampsRef = useRef(timestamps)
  timestampsRef.current = timestamps
  const attemptKey = `${visibleKey}|${dateRetry}`
  const hasMissing =
    visibleKey !== '' && visibleKey.split(',').some((block) => timestamps[block] === undefined)
  const datesLoading = hasMissing && settledKey !== attemptKey

  useEffect(() => {
    const missing =
      visibleKey === ''
        ? []
        : visibleKey.split(',').filter((block) => timestampsRef.current[block] === undefined)
    if (missing.length === 0) return
    let cancelled = false
    service
      .readBlockTimestamps(missing.map((block) => BigInt(block)))
      .then((next) => {
        if (!cancelled) setTimestamps((prev) => ({ ...prev, ...next }))
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSettledKey(attemptKey)
      })
    return () => {
      cancelled = true
    }
  }, [service, visibleKey, attemptKey])

  const refresh = useCallback(() => {
    if (!account) return
    loadedRef.current = { account, token: staleToken }
    setDateRetry((count) => count + 1)
    void load(account, current.status === 'ready' ? 'refresh' : 'first')
  }, [account, staleToken, load, current.status])

  const invalidate = useCallback(() => setStaleToken((token) => token + 1), [])
  const showMore = useCallback(() => setVisibleCount((count) => count + HISTORY_PAGE_SIZE), [])

  return {
    status: current.status,
    rows: current.rows,
    visibleCount,
    timestamps,
    datesLoading,
    refreshing: current.refreshing,
    refreshFailed: current.refreshFailed,
    refresh,
    invalidate,
    showMore,
  }
}
