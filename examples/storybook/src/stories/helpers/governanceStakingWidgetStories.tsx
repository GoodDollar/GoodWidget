import React, { useMemo } from 'react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import {
  FIXTURE_ACCOUNT,
  createMockGovStakingService,
  fixtureHistoryLogs,
  type MockServiceOptions,
} from '@goodwidget/governance-staking-widget/mocked'

export const FUSE_CHAIN_ID = 122

const FUSE_CHAIN_HEX = `0x${FUSE_CHAIN_ID.toString(16)}`

// A wallet that always reports the fixture account on Fuse, so an extension the reviewer
// has installed can never answer the pre-signature account and chain checks.
const mockWalletProvider = {
  on() {},
  removeListener() {},
  async request({ method }: { method: string }): Promise<unknown> {
    if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [FIXTURE_ACCOUNT]
    if (method === 'eth_chainId') return FUSE_CHAIN_HEX
    if (method === 'net_version') return String(FUSE_CHAIN_ID)
    throw new Error(`Mock provider: unsupported method "${method}"`)
  },
}

export interface GovernanceStakingFixtureProps {
  service?: MockServiceOptions
  connected?: boolean
  chainId?: number
  embedded?: boolean
  depositsEnabled?: boolean
  defaultTheme?: 'light' | 'dark'
  testId?: string
}

/**
 * Renders the widget over the in-memory service. The service exposes its controls on
 * `window.__govMock` so Playwright and BountyQA can release wallet prompts and receipts.
 */
export function GovernanceStakingFixture({
  service: serviceOptions,
  connected = true,
  chainId = FUSE_CHAIN_ID,
  embedded = false,
  depositsEnabled = false,
  defaultTheme = 'dark',
  testId = 'GovernanceStakingWidget',
}: GovernanceStakingFixtureProps) {
  const service = useMemo(() => createMockGovStakingService(serviceOptions), [])
  return (
    <div style={{ width: 380 }}>
      <GovernanceStakingWidget
        service={service}
        provider={mockWalletProvider}
        addressOverride={connected ? FIXTURE_ACCOUNT : null}
        chainIdOverride={connected ? chainId : null}
        connectOverride={async () => undefined}
        switchChainOverride={async () => undefined}
        embedded={embedded}
        depositsEnabled={depositsEnabled}
        defaultTheme={defaultTheme}
        testId={testId}
      />
    </div>
  )
}

export { FIXTURE_ACCOUNT, fixtureHistoryLogs }
