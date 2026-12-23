import React, { useEffect, useMemo } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GoodReserveWidget, type ReserveWidgetEnvironment } from '@goodwidget/goodreserve-widget'
import { createCustodialEip1193Provider } from '../../fixtures/custodialEip1193'
import {
  getInjectedEip1193Provider,
  isInjectedProviderUsable,
} from '../../fixtures/injectedEip1193'

const meta: Meta<typeof GoodReserveWidget> = {
  title: 'Widgets/GoodReserveWidget/Showcase',
  component: GoodReserveWidget,
  tags: ['integrator', 'manual', 'showcase'],
  parameters: { layout: 'padded' },
}

export default meta
type Story = StoryObj<typeof meta>

interface InteractiveStoryArgs {
  environment: ReserveWidgetEnvironment
  /** Chain the custodial test wallet is connected to (Celo 42220 or XDC 50). */
  walletChainId: 42220 | 50
}

// Hosts the live widget with a custodial wallet whose chain follows the
// `walletChainId` control, so Celo/XDC and development/production can be
// compared in one story without reloading.
function InteractiveStory({ environment, walletChainId }: InteractiveStoryArgs) {
  const interactiveProvider = useMemo(() => createCustodialEip1193Provider(walletChainId), [])

  useEffect(() => {
    // Only switch when the control differs from the wallet's current chain, so
    // the initial mount does not emit a redundant chainChanged event.
    void (async () => {
      const currentChainHex = (await interactiveProvider.request({ method: 'eth_chainId' })) as string
      if (Number.parseInt(currentChainHex, 16) === walletChainId) return
      await interactiveProvider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${walletChainId.toString(16)}` }],
      })
    })()
  }, [interactiveProvider, walletChainId])

  return (
    <div data-testid="GoodReserveWidget-interactive" style={{ width: 390 }}>
      <GoodReserveWidget provider={interactiveProvider} environment={environment} />
    </div>
  )
}

// Live adapter (no mockState) so the real amount-input wiring is exercised.
// Used by the Playwright "types into the input" coverage and the mocked-RPC
// quote tests. The controls pick the network and the contract environment.
export const Interactive: StoryObj<InteractiveStoryArgs> = {
  args: { environment: 'production', walletChainId: 42220 },
  argTypes: {
    environment: { control: 'radio', options: ['production', 'development'] },
    walletChainId: { control: 'radio', options: [42220, 50] },
  },
  render: (args) => <InteractiveStory {...args} />,
}

// Injected wallet story — uses the browser's EIP-1193 provider (MetaMask, Rabby, etc).
// Matches the citizen-claim-widget InjectedWallet pattern. NOT for CI.
function InjectedWalletStory({
  availableChainIds,
  preferredChainId,
}: { availableChainIds?: number[]; preferredChainId?: number } = {}) {
  const injectedProvider = getInjectedEip1193Provider()
  const usableProvider = isInjectedProviderUsable(injectedProvider)

  if (!usableProvider) {
    return (
      <div data-testid="GoodReserveWidget-no-wallet" style={{ padding: '20px', maxWidth: '400px' }}>
        <strong>No injected wallet found</strong>
        <p>
          Install/enable MetaMask (or another EIP-1193 wallet) in this browser, then refresh
          Storybook.
        </p>
      </div>
    )
  }

  return (
    <div data-testid="GoodReserveWidget-injected-wallet" style={{ width: 390 }}>
      <GoodReserveWidget
        provider={injectedProvider}
        availableChainIdsOverride={availableChainIds}
        preferredChainId={preferredChainId}
      />
    </div>
  )
}

export const InjectedWallet: Story = {
  render: () => <InjectedWalletStory />,
}

// Host allowlist as the ecosystem wrapper forwards it. The preferred chain is
// deliberately the excluded one: Reserve must never propose or execute it.
export const InjectedWalletCeloOnly: Story = {
  render: () => <InjectedWalletStory availableChainIds={[42220]} preferredChainId={50} />,
}

export const InjectedWalletBothChains: Story = {
  render: () => <InjectedWalletStory availableChainIds={[42220, 50]} />,
}

// Live wallet test — uses real MetaMask/wallet extension for end-to-end testing.
// This story requires a browser wallet extension (MetaMask, etc.) to be installed.
// NOT for CI — requires manual testing with real wallet connection.
export const LiveWallet: Story = {
  render: () => {
    if (typeof window === 'undefined' || !(window as any).ethereum) {
      return (
        <div style={{ padding: '20px', maxWidth: '400px' }}>
          <h2>Wallet Required</h2>
          <p>
            This story requires a browser wallet extension (MetaMask, etc.) to test the live SDK
            path.
          </p>
          <p>
            <strong>To test:</strong>
          </p>
          <ol>
            <li>Install MetaMask or another EIP-1193 compatible wallet</li>
            <li>Connect to Celo mainnet or XDC network</li>
            <li>Refresh this page</li>
            <li>The widget will use your real wallet for testing</li>
          </ol>
        </div>
      )
    }

    const walletProvider = (window as any).ethereum

    return (
      <div
        data-testid="GoodReserveWidget-live-wallet"
        style={{
          marginLeft: 'auto',
          marginRight: 'auto',
          width: 420,
          minHeight: 600,
          paddingBottom: 40,
        }}
      >
        <div
          style={{
            marginBottom: '10px',
            padding: '10px',
            backgroundColor: '#fff3cd',
            border: '1px solid #ffc107',
            borderRadius: '4px',
          }}
        >
          <strong>Live Wallet Test</strong>
          <br />
          Using real wallet: {walletProvider.isMetaMask ? 'MetaMask' : 'Wallet Extension'}
          <br />
          <small>Test the full swap flow: quote - confirm - execute - success</small>
        </div>
        <GoodReserveWidget provider={walletProvider} />
      </div>
    )
  },
}
