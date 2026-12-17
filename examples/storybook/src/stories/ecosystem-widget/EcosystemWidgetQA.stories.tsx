import React, { useMemo, useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { expect, userEvent, within } from '@storybook/test'
import type { EIP1193Provider } from '@goodwidget/core'
import { EcosystemWidget, type EcosystemWidgetProps } from '@goodwidget/ecosystem-widget'
import { createMockEip1193Provider, MOCK_ADDRESS, MOCK_CHAIN_ID } from '../../fixtures/mockEip1193'
import { reserveWidgetMockStates } from '../../fixtures/goodReserveWidgetMock'

const allWidgets: EcosystemWidgetProps['widgets'] = [
  'citizen-claim', 'goodreserve', 'streaming', 'ai-credits',
]
const fixtureWidgetProps: EcosystemWidgetProps['widgetProps'] = {
  goodreserve: { mockState: reserveWidgetMockStates.idleBuy },
}

const meta: Meta<typeof EcosystemWidget> = {
  title: 'QA/EcosystemWidget/Runtime Fixtures',
  component: EcosystemWidget,
  tags: ['qa', 'ecosystem-qa'],
  parameters: {
    layout: 'padded',
    goodWidgetProvider: { disableProvider: true, useShell: false },
  },
}

export default meta
type Story = StoryObj<typeof meta>

function Fixture({
  widgets = allWidgets,
  nativeMode = false,
  connectedInitially = false,
  chainId = MOCK_CHAIN_ID,
  supportedChains,
  walletAction = 'disconnect',
  defaultTheme,
}: {
  widgets?: EcosystemWidgetProps['widgets']
  nativeMode?: boolean
  connectedInitially?: boolean
  chainId?: number
  supportedChains?: EcosystemWidgetProps['supportedChains']
  walletAction?: 'disconnect' | 'unavailable' | 'network-settings'
  defaultTheme?: EcosystemWidgetProps['defaultTheme']
}) {
  const [connected, setConnected] = useState(connectedInitially)
  const [connectCount, setConnectCount] = useState(0)
  const [transactionCount, setTransactionCount] = useState(0)
  const [networkSettingsCount, setNetworkSettingsCount] = useState(0)
  const provider = useMemo<EIP1193Provider>(() => {
    const mock = createMockEip1193Provider()
    return {
      on: mock.on,
      removeListener: mock.removeListener,
      request: async (args) => {
        if (/^(eth_sendTransaction|eth_sendRawTransaction|wallet_sendCalls|personal_sign|eth_sign)/.test(args.method)) {
          setTransactionCount((count) => count + 1)
          throw new Error('Transactions and signing are disabled in this fixture')
        }
        if (args.method === 'eth_chainId') return `0x${chainId.toString(16)}`
        return mock.request(args)
      },
    }
  }, [chainId])

  return (
    <div>
      <p>Mock wallet and reserve state; this is not evidence of live service or transaction behavior.</p>
      <output aria-label="Fixture wallet connections">{connectCount}</output>
      <output aria-label="Blocked signing or transaction requests">{transactionCount}</output>
      <output aria-label="Simulated network settings openings">{networkSettingsCount}</output>
      <EcosystemWidget
        widgets={widgets}
        provider={provider}
        nativeMode={nativeMode}
        defaultTheme={defaultTheme}
        addressOverride={connected ? MOCK_ADDRESS : null}
        chainIdOverride={connected ? chainId : null}
        connectOverride={async () => {
          setConnectCount((count) => count + 1)
          setConnected(true)
        }}
        disconnectOverride={
          walletAction === 'unavailable' ? undefined : async () => {
            if (walletAction === 'network-settings') {
              setNetworkSettingsCount((count) => count + 1)
            } else {
              setConnected(false)
            }
          }
        }
        disconnectLabel={walletAction === 'network-settings' ? 'Network settings' : undefined}
        disconnectIcon={walletAction === 'network-settings' ? 'settings' : undefined}
        supportedChains={supportedChains}
        widgetProps={fixtureWidgetProps}
      />
    </div>
  )
}

export const ConnectAndSwitch: Story = { render: () => <Fixture /> }

export const ConnectAndSwitchLight: Story = { render: () => <Fixture defaultTheme="light" /> }

export const ConnectAndSwitchDark: Story = { render: () => <Fixture defaultTheme="dark" /> }

export const ConnectAndSwitchInteraction: Story = {
  render: () => <Fixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: /connect wallet/i }))
    await expect(await canvas.findByText(/Citizen Claim v/, {}, { timeout: 20_000 })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: /^Reserve$/ }))
    await expect(await canvas.findByText(/GoodReserve v/, {}, { timeout: 20_000 })).toBeVisible()
    await expect(canvas.getByLabelText('Fixture wallet connections')).toHaveTextContent('1')
    await expect(canvas.getByLabelText('Blocked signing or transaction requests')).toHaveTextContent('0')
  },
}

export const NativeWallet: Story = {
  render: () => <Fixture nativeMode connectedInitially widgets={['goodreserve']} />,
}

export const DisconnectUnavailable: Story = {
  render: () => <Fixture connectedInitially widgets={['goodreserve']} walletAction="unavailable" />,
}

export const NetworkSettingsAction: Story = {
  render: () => <Fixture connectedInitially widgets={['goodreserve']} walletAction="network-settings" />,
}

export const UnsupportedNetwork: Story = {
  render: () => (
    <Fixture connectedInitially widgets={['goodreserve']} supportedChains={{ goodreserve: [50] }} />
  ),
}

export const NativeWalletLight: Story = {
  render: () => <Fixture nativeMode connectedInitially widgets={['goodreserve']} defaultTheme="light" />,
}

export const NativeWalletDark: Story = {
  render: () => <Fixture nativeMode connectedInitially widgets={['goodreserve']} defaultTheme="dark" />,
}

export const NoEnabledWidgets: Story = {
  render: () => <Fixture connectedInitially widgets={[]} />,
}

// The wallet changes chain (as Reserve does) without emitting chainChanged; the extra
// buttons emit chainChanged, move the host's chainIdOverride, replace the provider and
// hold eth_chainId reads, replace the account, change the widgets prop (answered by hand: read 1 with XDC, read 2 with Celo).
function SilentChainFixture() {
  const walletChain = useRef(MOCK_CHAIN_ID)
  const holding = useRef(false)
  const heldReads = useRef<Array<(chainId: number) => void>>([])
  const [replaced, setReplaced] = useState(false)
  const [account, setAccount] = useState(MOCK_ADDRESS)
  const [enabledWidgets, setEnabledWidgets] = useState<EcosystemWidgetProps['widgets']>(['goodreserve', 'streaming'])
  const [hostChain, setHostChain] = useState<number | undefined>(undefined)
  const chainListeners = useRef(new Set<(chainId: string) => void>())
  const emitChain = (chainId: number) => {
    walletChain.current = chainId
    chainListeners.current.forEach((listener) => listener(`0x${chainId.toString(16)}`))
  }
  const provider = useMemo<EIP1193Provider>(() => {
    const mock = createMockEip1193Provider()
    return {
      on: (event, listener) => {
        if (event === 'chainChanged') chainListeners.current.add(listener as (chainId: string) => void)
        else mock.on(event, listener)
      },
      removeListener: (event, listener) => {
        if (event === 'chainChanged') chainListeners.current.delete(listener as (chainId: string) => void)
        else mock.removeListener(event, listener)
      },
      request: async (args) => {
        if (args.method === 'eth_chainId' && holding.current) {
          return new Promise((resolve) => { heldReads.current.push((id) => resolve(`0x${id.toString(16)}`)) })
        }
        if (args.method === 'eth_chainId') return `0x${walletChain.current.toString(16)}`
        if (args.method === 'wallet_switchEthereumChain') {
          const [{ chainId }] = args.params as [{ chainId: string }]
          walletChain.current = parseInt(chainId, 16)
          return null
        }
        return mock.request(args)
      },
    }
  }, [])
  const replacementProvider = useMemo<EIP1193Provider>(() => {
    const mock = createMockEip1193Provider()
    return {
      on: mock.on,
      removeListener: mock.removeListener,
      request: async (args) => (args.method === 'eth_chainId' ? `0x${MOCK_CHAIN_ID.toString(16)}` : mock.request(args)),
    }
  }, [])

  return (
    <div>
      <button type="button" onClick={() => { walletChain.current = 50 }}>Move wallet to XDC silently</button>
      <button type="button" onClick={() => { walletChain.current = MOCK_CHAIN_ID }}>Move wallet to Celo silently</button>
      <button type="button" onClick={() => setEnabledWidgets(['streaming'])}>Enable Streaming only</button>
      <button type="button" onClick={() => setEnabledWidgets(['goodreserve', 'streaming'])}>Enable Reserve and Streaming</button>
      <button type="button" onClick={() => setHostChain(42220)}>Host chain Celo</button>
      <button type="button" onClick={() => setHostChain(50)}>Host chain XDC</button>
      <button type="button" onClick={() => setReplaced(true)}>Replace wallet provider</button>
      <button type="button" onClick={() => setAccount('0x000000000000000000000000000000000000dEaD')}>Replace wallet account</button>
      <button type="button" onClick={() => { holding.current = true; heldReads.current = [] }}>Hold chain reads</button>
      <button type="button" onClick={() => heldReads.current[0]?.(50)}>Answer held read 1 with XDC</button>
      <button type="button" onClick={() => heldReads.current[1]?.(42220)}>Answer held read 2 with Celo</button>
      <button type="button" onClick={() => emitChain(42220)}>Wallet chainChanged to Celo</button>
      <button type="button" onClick={() => emitChain(50)}>Wallet chainChanged to XDC</button>
      <EcosystemWidget
        widgets={enabledWidgets}
        provider={replaced ? replacementProvider : provider}
        addressOverride={account}
        chainIdOverride={hostChain}
        widgetProps={fixtureWidgetProps}
      />
    </div>
  )
}

export const SilentChainSwitch: Story = { render: () => <SilentChainFixture /> }
