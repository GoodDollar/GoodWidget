import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { GoodWidgetProvider, useWallet, WalletControls } from '@goodwidget/core'
import type { GoodWidgetProviderProps } from '@goodwidget/core'
import type { CitizenClaimWidgetProps } from '@goodwidget/citizen-claim-widget'
import type { ReserveSwapWidgetProps } from '@goodwidget/goodreserve-widget'
import type { StreamingWidgetProps } from '@goodwidget/streaming-widget'
import type { AiCreditsWidgetProps } from '@goodwidget/ai-credits-widget'
import {
  BottomAppBar, BottomBarItem, Coins, ConnectPrompt, EcosystemHeader, HandCoins, MoreHorizontal,
  SkeletonBlock, Sparkles, Text, Waves, WidgetDrawer, WidgetListRow, WidgetUnavailable, WidgetVersion, YStack,
} from '@goodwidget/ui'
import { version } from '../package.json'

const Claim = lazy(() => import('@goodwidget/citizen-claim-widget').then((m) => ({ default: m.CitizenClaimWidget })))
const Reserve = lazy(() => import('@goodwidget/goodreserve-widget').then((m) => ({ default: m.GoodReserveWidget })))
const Streaming = lazy(() => import('@goodwidget/streaming-widget').then((m) => ({ default: m.StreamingWidget })))
const AiCredits = lazy(() => import('@goodwidget/ai-credits-widget').then((m) => ({ default: m.AiCreditsWidget })))

export type EcosystemWidgetId = 'citizen-claim' | 'goodreserve' | 'streaming' | 'ai-credits'

const definitions: Record<EcosystemWidgetId, {
  label: string
  description: string
  icon: React.ComponentType<{ size?: number; color?: string }>
  chains: number[]
}> = {
  'citizen-claim': { label: 'Claim', description: 'Claim your daily G$ UBI', icon: HandCoins, chains: [42220, 122, 50] },
  goodreserve: { label: 'Reserve', description: 'Swap through the GoodReserve', icon: Coins, chains: [42220, 50] },
  streaming: { label: 'Streaming', description: 'Streams, pools and balances', icon: Waves, chains: [42220, 8453] },
  'ai-credits': { label: 'AI Credits', description: 'Buy AI coding credits with G$', icon: Sparkles, chains: [42220] },
}

type SharedKeys = 'provider' | 'config' | 'themeOverrides' | 'defaultTheme' | 'addressOverride'
  | 'chainIdOverride' | 'connectOverride' | 'switchChainOverride' | 'availableChainIdsOverride'
  | 'hideHeader' | 'showWalletControls'

export interface EcosystemWidgetProps extends Omit<GoodWidgetProviderProps, 'children'> {
  widgets?: EcosystemWidgetId[]
  nativeMode?: boolean
  supportedChains?: Partial<Record<EcosystemWidgetId, number[]>>
  widgetProps?: {
    'citizen-claim'?: Omit<CitizenClaimWidgetProps, SharedKeys>
    goodreserve?: Omit<ReserveSwapWidgetProps, SharedKeys>
    streaming?: Omit<StreamingWidgetProps, SharedKeys>
    'ai-credits'?: Omit<AiCreditsWidgetProps, SharedKeys>
  }
}

class WidgetLoadBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <Text>Unable to load this widget. Please try again later.</Text> : this.props.children
  }
}

function WidgetLoading({ label }: { label: string }) {
  return (
    <YStack role="status" aria-busy aria-label={`Loading ${label}`} gap="$3" width="100%">
      <SkeletonBlock height={120} />
      <SkeletonBlock height={48} />
      <SkeletonBlock height={48} />
    </YStack>
  )
}

const CHAIN_READ_TIMEOUT_MS = 3000

function Shell({ widgets = [], nativeMode = false, supportedChains, widgetProps, ...host }: EcosystemWidgetProps) {
  const wallet = useWallet()
  const [selected, setSelected] = useState<EcosystemWidgetId | undefined>(widgets[0])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [liveChain, setLiveChain] = useState<{ chainId: number; provider: unknown; basis: number | null; address: string | null } | null>(null)
  const [checkingChain, setCheckingChain] = useState(false)
  const latestRead = useRef(0)
  // A widget (Reserve) can switch the wallet without chainChanged, so a live read
  // outranks the tracked chain. Only the latest read may publish or release the gate,
  // and any chainChanged or provider/chain/address transition drops the snapshot and
  // every read still in flight.
  const invalidateReads = () => {
    latestRead.current += 1
    setLiveChain(null)
    setCheckingChain(false)
  }
  useEffect(() => {
    const provider = wallet.provider
    if (!provider) return
    provider.on('chainChanged', invalidateReads)
    return () => provider.removeListener('chainChanged', invalidateReads)
  }, [wallet.provider])
  useEffect(invalidateReads, [wallet.provider, wallet.chainId, wallet.address])
  const liveValid = liveChain != null && liveChain.provider === wallet.provider && liveChain.basis === wallet.chainId && liveChain.address === wallet.address
  const chainId = liveValid ? liveChain.chainId : wallet.chainId
  const enabled = Array.from(new Set(widgets.filter((id) => Object.hasOwn(definitions, id))))
  const current = selected && enabled.includes(selected) ? selected : enabled[0]
  const definition = current ? definitions[current] : null
  // `current` also changes without select() (the widgets prop, or a fallback), so the
  // gate closes in render, before the new widget can mount on a stale chain.
  const [seenCurrent, setSeenCurrent] = useState(current)
  if (current !== seenCurrent) {
    setSeenCurrent(current)
    if (current) setCheckingChain(true)
  }
  const readFor = useRef(current)
  const chainChoices = current
    ? definitions[current].chains.filter((id) => !supportedChains?.[current] || supportedChains[current]!.includes(id))
    : []
  const executableChains = chainChoices.filter((id) => !wallet.availableChainIds || wallet.availableChainIds.includes(id))
  const canUseChain = chainId != null && executableChains.includes(chainId)
  const switchTarget = executableChains[0]
  const claimProps = widgetProps?.['citizen-claim']
  const custodialExecution = claimProps?.claimExecution
  const isCustodialClaim = current === 'citizen-claim' && custodialExecution?.mode === 'custodial'
  const claimChainKey = chainChoices.join(',')
  const scopedClaimExecution = useMemo(() => {
    if (!custodialExecution) return undefined
    const allowed = new Set(claimChainKey.split(',').filter(Boolean).map(Number))
    return {
      ...custodialExecution,
      clientsByChain: Object.fromEntries(
        Object.entries(custodialExecution.clientsByChain).filter(([id]) => allowed.has(Number(id))),
      ),
    }
  }, [custodialExecution, claimChainKey])
  const scopedClientFactory = useMemo(() => {
    const factory = claimProps?.clientFactory
    if (!factory || !isCustodialClaim) return factory
    const allowed = new Set(claimChainKey.split(',').filter(Boolean).map(Number))
    return (input: Parameters<typeof factory>[0]) => {
      if (!allowed.has(input.chainId)) {
        throw new Error(`CitizenClaimWidget: chain ${input.chainId} is not supported by this wrapper`)
      }
      return factory(input)
    }
  }, [claimProps?.clientFactory, isCustodialClaim, claimChainKey])
  const shared = {
    provider: host.provider,
    addressOverride: wallet.address,
    chainIdOverride: chainId,
    connectOverride: wallet.connect,
    switchChainOverride: host.switchChainOverride,
    availableChainIdsOverride: executableChains,
    config: host.config,
    themeOverrides: host.themeOverrides,
    defaultTheme: host.defaultTheme,
    hideHeader: true,
  }
  const refreshChain = async () => {
    const provider = wallet.provider
    const read = ++latestRead.current
    if (!provider) { setCheckingChain(false); return }
    const basis = wallet.chainId
    const address = wallet.address
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const id = await Promise.race([
        provider.request({ method: 'eth_chainId' }),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), CHAIN_READ_TIMEOUT_MS) }),
      ])
      const parsed = typeof id === 'string' ? parseInt(id, 16) : NaN
      if (read !== latestRead.current) return
      if (Number.isFinite(parsed)) setLiveChain({ chainId: parsed, provider, basis, address })
    } catch {
      // An unanswered read keeps the tracked chain.
    } finally {
      clearTimeout(timer)
      if (read === latestRead.current) setCheckingChain(false)
    }
  }
  const select = (id: EcosystemWidgetId) => {
    setError(null)
    setSelected(id)
    setDrawerOpen(false)
    if (id === current) void refreshChain()
  }
  useEffect(() => {
    if (readFor.current === current) return
    readFor.current = current
    if (current) void refreshChain()
  }, [current])
  const connect = async () => {
    setConnecting(true)
    setError(null)
    try { await wallet.connect() } catch (e) { setError(e instanceof Error ? e.message : 'Unable to connect wallet.') }
    finally { setConnecting(false) }
  }
  const switchNetwork = async () => {
    if (switchTarget == null) return
    setError(null)
    try { await wallet.switchChain(switchTarget); await refreshChain() } catch (e) { setError(e instanceof Error ? e.message : 'Unable to switch network.') }
  }

  return (
    // Header and bar stay pinned; only the widget slot scrolls. The height cap keeps the
    // shell bounded when the host gives it no explicit height.
    <YStack width="100%" flex={1} minHeight={500} backgroundColor="$background" overflow="hidden" style={{ maxHeight: '100dvh' }}>
      <YStack width="100%" flexShrink={0}>
        <EcosystemHeader
          address={wallet.address}
          chainId={chainId ?? undefined}
          hideConnect={nativeMode}
          onConnect={nativeMode ? undefined : () => { void connect() }}
          connecting={connecting}
          walletControls={wallet.address && !nativeMode ? <WalletControls size="sm" /> : undefined}
        />
      </YStack>
      <YStack flex={1} minHeight={0} width="100%" data-testid="ecosystem-widget-slot" style={{ overflowY: 'auto', overflowX: 'hidden' }}>
        <YStack flexGrow={1} flexShrink={0} width="100%" padding="$4" gap="$3">
          {error && <Text color="$error">{error}</Text>}
          {!current ? <Text>No widgets are enabled.</Text> : !wallet.isConnected ? (
            nativeMode
              ? <Text>Waiting for the host wallet.</Text>
              : <ConnectPrompt onConnect={() => { void connect() }} connecting={connecting} />
          ) : checkingChain ? (
            <WidgetLoading label={definition?.label ?? 'widget'} />
          ) : !isCustodialClaim && chainId == null ? (
            <Text>Waiting for the wallet network.</Text>
          ) : !isCustodialClaim && !canUseChain && definition ? (
            <WidgetUnavailable widgetName={definition.label} networkName={`chain ${chainId}`} onSwitchNetwork={switchTarget == null ? undefined : () => { void switchNetwork() }} />
          ) : (
            <WidgetLoadBoundary key={current}>
              <Suspense fallback={<WidgetLoading label={definition?.label ?? 'widget'} />}>
                {current === 'citizen-claim' && (
                  <Claim
                    // Claim's adapter loads its chain-bound reads on mount.
                    key={isCustodialClaim ? claimChainKey : undefined}
                    {...claimProps}
                    {...shared}
                    claimExecution={isCustodialClaim ? scopedClaimExecution : claimProps?.claimExecution}
                    clientFactory={isCustodialClaim ? scopedClientFactory : claimProps?.clientFactory}
                  />
                )}
                {current === 'goodreserve' && <Reserve {...widgetProps?.goodreserve} {...shared} />}
                {current === 'streaming' && <Streaming {...widgetProps?.streaming} {...shared} />}
                {current === 'ai-credits' && <AiCredits {...widgetProps?.['ai-credits']} {...shared} showWalletControls={false} />}
              </Suspense>
            </WidgetLoadBoundary>
          )}
        </YStack>
        <WidgetVersion name="Ecosystem" version={version} />
      </YStack>
      {enabled.length > 1 && (
        <YStack width="100%" flexShrink={0}>
          <BottomAppBar>
            {enabled.slice(0, 4).map((id) => {
              const { label, icon: Glyph } = definitions[id]
              return <BottomBarItem key={id} label={label} icon={<Glyph size={24} color={current === id ? '$color' : '$placeholderColor'} />} active={current === id} onPress={() => select(id)} />
            })}
            <BottomBarItem label="More" icon={<MoreHorizontal size={24} color="$placeholderColor" />} disabled={enabled.length <= 4} onPress={() => setDrawerOpen(true)} />
          </BottomAppBar>
        </YStack>
      )}
      <WidgetDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        {enabled.map((id) => {
          const { label, description, icon: Glyph } = definitions[id]
          return <WidgetListRow key={id} label={label} description={description} icon={<Glyph size={24} color="$color" />} active={id === current} onPress={() => select(id)} />
        })}
      </WidgetDrawer>
    </YStack>
  )
}

export function EcosystemWidget(props: EcosystemWidgetProps) {
  return (
    <GoodWidgetProvider {...props}>
      <Shell {...props} />
    </GoodWidgetProvider>
  )
}
