import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useWallet } from '@goodwidget/core'
import { GoodReserveSDK } from '@goodsdks/good-reserve'
import { XDC_CHAIN_ID, isChainAllowed } from './constants'
import type { ReserveRefs } from './useReserveBootstrap'
import type { ReserveWidgetEnvironment } from './widgetRuntimeContract'

function switchErrorMessage(error: unknown, target: string): string {
  const { code, message } = (error ?? {}) as { code?: number | string; message?: string }
  switch (String(code)) {
    case '4001':
    case 'ACTION_REJECTED':
      return 'Network switch cancelled. Your wallet network was not changed by Reserve.'
    case '4902':
      return `${target} is not added to your wallet. Add it in your wallet, then try again.`
    case '4200':
    case '-32601':
      return `This wallet cannot switch networks here. Switch to ${target} in your wallet.`
    case '-32002':
      return 'A network request is already open. Check your wallet.'
    case '4900':
    case '4901':
    case '4100':
      return 'Reconnect your wallet before switching networks.'
    default:
      return message?.includes('Timed out')
        ? 'Your wallet did not respond. Check your wallet before trying again.'
        : `Could not switch to ${target}. Check your wallet or switch there directly.`
  }
}

function parseChainId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^0x[0-9a-f]+$/i.test(value)) return null
  const result = Number(value)
  return Number.isSafeInteger(result) && result > 0 ? result : null
}

const CHAIN_READ_TIMEOUT_MS = 3_000

/** Uses the host-provided or injected wallet; only the wallet confirms the active chain. */
export function useReserveNetwork(refs: ReserveRefs, environment: ReserveWidgetEnvironment) {
  const { chainId: eventChainId, switchChain: requestSwitch, ...wallet } = useWallet()
  const { provider, address } = wallet
  const allowedKey = wallet.availableChainIds?.join(',') ?? null
  const allowedChainIds = useMemo(
    () => (allowedKey === null ? null : allowedKey.split(',').filter(Boolean).map(Number)),
    [allowedKey],
  )
  const walletSnapshot = useRef({ provider, address, eventChainId })
  // Certain connectors resolve a switch without emitting chainChanged. Use the
  // verified eth_chainId only until the provider gives us a newer event.
  const [verifiedChain, setVerifiedChain] = useState<{
    provider: typeof provider; eventChainId: typeof eventChainId; chainId: number
  } | null>(null)
  const [targetChainId, setTargetChainId] = useState<number | null>(null)
  const [networkError, setNetworkError] = useState<string | null>(null)
  const chainId = verifiedChain?.provider === provider && verifiedChain?.eventChainId === eventChainId
    ? verifiedChain.chainId
    : eventChainId

  useLayoutEffect(() => {
    walletSnapshot.current = { provider, address, eventChainId }
    setVerifiedChain(null)
    setNetworkError(null)
  }, [provider, address, eventChainId])

  useLayoutEffect(() => {
    setTargetChainId(null)
    return () => { refs.networkSwitchRef.current = null }
  }, [provider, address, refs])

  const readActiveChainId = useCallback(async (): Promise<number | null> => {
    if (!provider || walletSnapshot.current.provider !== provider || walletSnapshot.current.address !== address) {
      return null
    }
    const observedChainId = walletSnapshot.current.eventChainId
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const id = parseChainId(await Promise.race([
        provider.request({ method: 'eth_chainId' }),
        new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), CHAIN_READ_TIMEOUT_MS) }),
      ]))
      const latest = walletSnapshot.current
      if (latest.provider !== provider || latest.address !== address) return null
      // Do not apply a read made before an intervening chainChanged event.
      if (latest.eventChainId !== observedChainId && latest.eventChainId !== id) return null
      if (id !== null && id !== chainId && latest.eventChainId === observedChainId) {
        setVerifiedChain({ provider, eventChainId: observedChainId, chainId: id })
      }
      return id
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }, [address, chainId, provider])

  const switchChain = useCallback(async (targetId: number) => {
    if (!provider || !address || targetId === chainId || refs.networkSwitchRef.current ||
      refs.swapRequestRef.current || refs.statusRef.current === 'confirm_dialog' ||
      refs.statusRef.current === 'approval_pending' || refs.statusRef.current === 'swap_pending' ||
      !GoodReserveSDK.isChainEnvSupported(targetId, environment) || !isChainAllowed(allowedChainIds, targetId)) return

    const request = Symbol('Reserve chain switch')
    const target = targetId === XDC_CHAIN_ID ? 'XDC' : 'Celo'
    refs.networkSwitchRef.current = request
    setTargetChainId(targetId)
    setNetworkError(null)
    try {
      await requestSwitch(targetId)
      if (refs.networkSwitchRef.current !== request) return
      // Wallets that omit chainChanged are reconciled by the read; a successful
      // RPC response by itself does not prove the requested chain is active.
      if (await readActiveChainId() !== targetId && walletSnapshot.current.eventChainId !== targetId &&
        refs.networkSwitchRef.current === request) {
        setNetworkError(`Your wallet did not confirm ${target}. Check its active network and try again.`)
      }
    } catch (error) {
      if (refs.networkSwitchRef.current === request && walletSnapshot.current.eventChainId !== targetId) {
        setNetworkError(switchErrorMessage(error, target))
      }
    } finally {
      if (refs.networkSwitchRef.current === request) {
        refs.networkSwitchRef.current = null
        setTargetChainId(null)
      }
    }
  }, [address, allowedChainIds, chainId, environment, provider, readActiveChainId, refs, requestSwitch])

  return { ...wallet, allowedChainIds, chainId, switchChain, readActiveChainId, targetChainId, networkError }
}
