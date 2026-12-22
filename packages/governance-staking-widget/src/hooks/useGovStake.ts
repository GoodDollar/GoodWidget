import { useCallback, useEffect, useRef, useState } from 'react'
import type { GovPosition, GovStakingService } from '../widgetRuntimeContract'

export type GovStakeStatus = 'idle' | 'loading' | 'ready' | 'error'

interface StakeState {
  account: string | null
  status: GovStakeStatus
  position: GovPosition | null
}

const IDLE: StakeState = { account: null, status: 'idle', position: null }

/**
 * Reads the connected account's position from Fuse.
 *
 * Numbers never outlive their account: switching account, network or losing the
 * wallet clears them at once, and a failed read leaves no stale figures behind.
 * Only the newest request may write its result.
 */
export function useGovStake(service: GovStakingService, account: string | null, enabled: boolean) {
  const target = enabled ? account : null
  const [state, setState] = useState<StakeState>(IDLE)
  const requestRef = useRef(0)

  const load = useCallback(
    async (showLoading: boolean) => {
      if (!target) return
      const request = ++requestRef.current
      if (showLoading) setState({ account: target, status: 'loading', position: null })
      try {
        const position = await service.readPosition(target)
        if (request === requestRef.current) setState({ account: target, status: 'ready', position })
      } catch {
        if (request === requestRef.current)
          setState({ account: target, status: 'error', position: null })
      }
    },
    [service, target],
  )

  useEffect(() => {
    if (!target) {
      requestRef.current += 1
      setState(IDLE)
      return undefined
    }
    void load(true)
    return () => {
      requestRef.current += 1
    }
  }, [target, load])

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
    refresh: useCallback(() => load(false), [load]),
  }
}
