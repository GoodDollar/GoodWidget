import React, { useMemo } from 'react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import type { EIP1193Provider } from '@goodwidget/core'
import {
  DefaultAppKitProvider,
  DEFAULT_APPKIT_NETWORKS,
  useAppKit,
  useAppKitAccount,
  useAppKitNetwork,
  useAppKitProvider,
  useDisconnect,
} from '@goodwidget/embed/appkit-provider'

const FUSE_CHAIN_ID = 122
const FUSE_APPKIT_NETWORK = DEFAULT_APPKIT_NETWORKS.find(
  (network) => Number(network.id) === FUSE_CHAIN_ID,
)

const SWITCH_CHAIN_MANUAL_SELECTION_ERROR =
  'Select the network in the wallet dialog, then try again.'

function ReownGovernanceStakingWidget() {
  const { open } = useAppKit()
  const { disconnect } = useDisconnect()
  const { address: appKitAddress, status: accountStatus } = useAppKitAccount()
  const { walletProvider } = useAppKitProvider<EIP1193Provider | undefined>('eip155')
  const { chainId, switchNetwork, approvedCaipNetworkIds } = useAppKitNetwork()

  // AppKit reports no address both while restoring a session and once it has settled on "no
  // wallet". Only the second is a real override; a restored "connected" also needs its provider.
  const isAccountResolved =
    (accountStatus === 'connected' && Boolean(walletProvider)) || accountStatus === 'disconnected'

  const appKitNetworksByChainId = useMemo(
    () => new Map(DEFAULT_APPKIT_NETWORKS.map((network) => [Number(network.id), network])),
    [],
  )

  const availableChainIds = useMemo(
    () =>
      approvedCaipNetworkIds
        ? approvedCaipNetworkIds
            .map((caipId) => Number(caipId.split(':')[1]))
            .filter((id) => Number.isFinite(id))
        : null,
    [approvedCaipNetworkIds],
  )

  return (
    <GovernanceStakingWidget
      provider={walletProvider}
      connectOverride={async () => {
        // open() resolves as soon as the window opens, not when it closes. The connected
        // address flows back through addressOverride, so a closed window needs no error.
        await open({ view: 'Connect' })
      }}
      disconnectOverride={async () => {
        await disconnect()
      }}
      addressOverride={isAccountResolved ? (appKitAddress ?? null) : undefined}
      chainIdOverride={isAccountResolved ? (chainId == null ? null : Number(chainId)) : undefined}
      availableChainIdsOverride={availableChainIds}
      switchChainOverride={async (targetChainId) => {
        const targetNetwork = appKitNetworksByChainId.get(targetChainId)
        // The modal only lets the user attempt the switch and never confirms one, so this throws
        // rather than resolves: resolving would report success for a network the wallet may not be on.
        if (!targetNetwork) {
          await open({ view: 'Networks' })
          throw new Error(SWITCH_CHAIN_MANUAL_SELECTION_ERROR)
        }
        try {
          await switchNetwork(targetNetwork)
        } catch {
          await open({ view: 'Networks' })
          throw new Error(SWITCH_CHAIN_MANUAL_SELECTION_ERROR)
        }
      }}
      depositsEnabled={import.meta.env.VITE_GOV_STAKING_DEPOSITS_ENABLED === 'true'}
      rpcUrl={import.meta.env.VITE_GOV_STAKING_RPC_URL || undefined}
      testId="GovernanceStakingWidget-web"
    />
  )
}

export function App() {
  const projectId = import.meta.env.VITE_REOWN_PROJECT_ID

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: '32px 16px',
      }}
    >
      <div style={{ width: '100%', maxWidth: 440 }} data-testid="staking-frame">
        {projectId ? (
          <DefaultAppKitProvider
            defaultNetwork={FUSE_APPKIT_NETWORK}
            enableWallets
            enableInjected
            metadata={{
              name: 'GoodDollar Governance Staking',
              description: 'See your G$ governance stake on Fuse, withdraw it and claim GOOD.',
            }}
          >
            <ReownGovernanceStakingWidget />
          </DefaultAppKitProvider>
        ) : (
          <p
            style={{ color: '#fff', fontFamily: 'sans-serif', textAlign: 'center' }}
            data-testid="wallet-fallback"
          >
            Wallet connection is not configured. This deployment needs a Reown project ID before it
            can connect a wallet.
          </p>
        )}
      </div>
    </main>
  )
}
