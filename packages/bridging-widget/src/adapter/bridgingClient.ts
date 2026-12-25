import { useEffect, useMemo, useState } from 'react'
import { createWalletClient, custom, type PublicClient, type WalletClient } from 'viem'
import type { BridgingSDK } from '@goodsdks/bridging-sdk'
import type { EIP1193Provider } from '@goodwidget/core'
import { createBridgingPublicClient, VIEM_CHAINS } from './chains'
import type { BridgingRpcUrls } from '../widgetRuntimeContract'
import { CheckedBridgingSDK } from './submissionSafety'
import { getBridgingRpcUrlsKey } from './rpcUrls'

// One read-only public client per supported chain, built once, so the SDK can
// read source + destination balances/limits/fees without requiring the
// connected wallet to switch chains just to answer a read.
async function buildPublicClients(rpcUrls?: BridgingRpcUrls): Promise<Record<number, PublicClient>> {
  const clients: Record<number, PublicClient> = {}
  const chainIds = Object.keys(VIEM_CHAINS).map(Number)
  const resolved = await Promise.all(
    chainIds.map(async (chainId) => ({
      chainId,
      client: await createBridgingPublicClient(chainId, rpcUrls),
    })),
  )
  for (const { chainId, client } of resolved) {
    if (client) clients[chainId] = client
  }
  return clients
}

interface UseBridgingSdkArgs {
  provider: EIP1193Provider | null
  chainId: number | null
  publicClients: Record<number, PublicClient>
}

// Exposed separately from useBridgingSdk so callers that need the raw
// per-chain clients (e.g. useBridgeHistory's getCombinedHistory, which takes
// a clients map directly rather than reading the SDK's private copy of it)
// share the exact same memoized map instead of building a second one.
const EMPTY_PUBLIC_CLIENTS: Record<number, PublicClient> = {}

export function useBridgingPublicClients(rpcUrls?: BridgingRpcUrls): Record<number, PublicClient> {
  const rpcUrlsKey = getBridgingRpcUrlsKey(rpcUrls)
  const [state, setState] = useState<{
    key: string
    clients: Record<number, PublicClient>
  }>({ key: '', clients: EMPTY_PUBLIC_CLIENTS })

  useEffect(() => {
    let active = true
    buildPublicClients(JSON.parse(rpcUrlsKey) as BridgingRpcUrls)
      .then((nextClients) => {
        if (active) setState({ key: rpcUrlsKey, clients: nextClients })
      })
      .catch((error) => {
        console.error('[BridgingWidget] failed to initialize public clients', error)
      })
    return () => {
      active = false
    }
  }, [rpcUrlsKey])

  return state.key === rpcUrlsKey ? state.clients : EMPTY_PUBLIC_CLIENTS
}

// Builds the BridgingSDK instance used by the Bridge tab. Returns null until
// the wallet is on a supported chain, mirroring streaming-widget's
// useStreamingClients pattern (memoized clients, memoized SDK on top).
export function useBridgingSdk({ provider, chainId, publicClients }: UseBridgingSdkArgs): BridgingSDK | null {
  const walletClient = useMemo<WalletClient | undefined>(() => {
    if (!provider || chainId === null) return undefined
    const chain = VIEM_CHAINS[chainId]
    if (!chain) return undefined
    return createWalletClient({ chain, transport: custom(provider as Parameters<typeof custom>[0]) })
  }, [provider, chainId])

  return useMemo(() => {
    if (chainId === null || !publicClients[chainId]) return null
    return new CheckedBridgingSDK(publicClients[chainId], walletClient, chainId, publicClients)
  }, [publicClients, walletClient, chainId])
}
