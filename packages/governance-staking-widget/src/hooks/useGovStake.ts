import { useCallback, useEffect, useRef, useState } from 'react'
import {
  POSITION_CONFIRM_RETRY_MS,
  POSITION_CONFIRM_TIMEOUT_MS,
  POSITION_POLL_MS,
} from '../constants.ts'
import type { GovPosition, GovStakingService } from '../widgetRuntimeContract'

export type GovStakeStatus = 'idle' | 'loading' | 'ready' | 'error'

interface StakeState {
  account: string | null
  status: GovStakeStatus
  position: GovPosition | null
}

const IDLE: StakeState = { account: null, status: 'idle', position: null }

const samePosition = (a: GovPosition, b: GovPosition) =>
  a.staked === b.staked &&
  a.claimable === b.claimable &&
  a.available === b.available &&
  a.allowance === b.allowance

const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

/**
 * Reads the connected account's position from Fuse and keeps it current.
 *
 * Numbers never outlive their account: switching account, network or losing the
 * wallet clears them at once, and a failed first read leaves no stale figures behind.
 *
 * After the first read the position refreshes quietly: every `POSITION_POLL_MS` while the
 * page is visible (and straight away on return to the tab), and after a confirmed
 * transaction until the data reaches the receipt's block. A quiet read never shows a
 * skeleton, and when it fails the last numbers stay and the next refresh tries again.
 * A read from a block older than one already shown or required is discarded, so a node
 * that lags cannot bring old balances back.
 */
export function useGovStake(service: GovStakingService, account: string | null, enabled: boolean) {
  const target = enabled ? account : null
  const [state, setState] = useState<StakeState>(IDLE)
  const epochRef = useRef(0)
  const floorRef = useRef(0n)
  const confirmRef = useRef(0)
  const pollBusyRef = useRef(false)
  const shownRef = useRef(false)

  const load = useCallback(
    async (showLoading: boolean) => {
      if (!target) return
      const epoch = ++epochRef.current
      if (showLoading) {
        shownRef.current = false
        setState({ account: target, status: 'loading', position: null })
      }
      const deadline = Date.now() + POSITION_CONFIRM_TIMEOUT_MS
      for (;;) {
        try {
          const { blockNumber, ...position } = await service.readPosition(target)
          if (epoch !== epochRef.current) return
          if (blockNumber >= floorRef.current) {
            floorRef.current = blockNumber
            shownRef.current = true
            setState({ account: target, status: 'ready', position })
            return
          }
          // Older than a block already required: a lagging node. Never show it over newer numbers.
          if (shownRef.current) return
        } catch {
          if (epoch === epochRef.current)
            setState({ account: target, status: 'error', position: null })
          return
        }
        if (Date.now() >= deadline) {
          setState({ account: target, status: 'error', position: null })
          return
        }
        await new Promise((resolve) => setTimeout(resolve, POSITION_CONFIRM_RETRY_MS))
        if (epoch !== epochRef.current) return
      }
    },
    [service, target],
  )

  // Resolves true when the read was accepted as new enough to show.
  const readQuietly = useCallback(async (): Promise<boolean> => {
    if (!target) return false
    const epoch = epochRef.current
    try {
      const { blockNumber, ...position } = await service.readPosition(target)
      if (epoch !== epochRef.current || blockNumber < floorRef.current) return false
      floorRef.current = blockNumber
      shownRef.current = true
      setState((prev) =>
        prev.account === target &&
        prev.status === 'ready' &&
        prev.position !== null &&
        samePosition(prev.position, position)
          ? prev
          : { account: target, status: 'ready', position },
      )
      return true
    } catch {
      return false
    }
  }, [service, target])

  useEffect(() => {
    floorRef.current = 0n
    shownRef.current = false
    confirmRef.current += 1
    if (!target) {
      epochRef.current += 1
      setState(IDLE)
      return undefined
    }
    void load(true)
    return () => {
      epochRef.current += 1
    }
  }, [target, load])

  const refreshAfter = useCallback(
    (blockNumber: bigint) => {
      if (!target) return
      if (blockNumber > floorRef.current) floorRef.current = blockNumber
      const run = ++confirmRef.current
      const epoch = epochRef.current
      const deadline = Date.now() + POSITION_CONFIRM_TIMEOUT_MS
      const superseded = () => run !== confirmRef.current || epoch !== epochRef.current
      void (async () => {
        while (!superseded()) {
          if (await readQuietly()) return
          if (superseded() || Date.now() >= deadline) return
          await new Promise((resolve) => setTimeout(resolve, POSITION_CONFIRM_RETRY_MS))
        }
      })()
    },
    [target, readQuietly],
  )

  const ready = target !== null && state.account === target && state.status === 'ready'
  useEffect(() => {
    if (!ready || typeof document === 'undefined') return undefined
    let timer: ReturnType<typeof setInterval> | null = null
    const poll = async () => {
      if (pollBusyRef.current || !isVisible()) return
      pollBusyRef.current = true
      try {
        await readQuietly()
      } finally {
        pollBusyRef.current = false
      }
    }
    const stop = () => {
      if (timer !== null) clearInterval(timer)
      timer = null
    }
    const start = () => {
      stop()
      timer = setInterval(() => void poll(), POSITION_POLL_MS)
    }
    const onVisibility = () => {
      if (isVisible()) {
        void poll()
        start()
      } else {
        stop()
      }
    }
    if (isVisible()) start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ready, readQuietly])

  const current: StakeState =
    target === null
      ? IDLE
      : state.account === target
        ? state
        : { account: target, status: 'loading', position: null }

  return {
    status: current.status,
    position: current.position,
    retry: useCallback(() => load(true), [load]),
    refreshAfter,
  }
}
