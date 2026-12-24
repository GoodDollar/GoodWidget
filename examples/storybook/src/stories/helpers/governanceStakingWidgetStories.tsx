import React, { useEffect, useMemo, useRef, useState } from 'react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import {
  FIXTURE_ACCOUNT,
  createMockGovStakingService,
  fixtureHistoryLogs,
  type MockServiceOptions,
} from '@goodwidget/governance-staking-widget/mocked'

export const FUSE_CHAIN_ID = 122

/** Playwright and BountyQA move the wallet to another account or chain through these. */
interface FixtureWalletControls {
  setAccount(account: string): void
  setChain(chainId: number): void
}

// A wallet that reports the fixture's current account and chain, so an extension the reviewer
// has installed can never answer the pre-signature account and chain checks.
function createMockWalletProvider(live: { account: string; chainId: number }) {
  return {
    on() {},
    removeListener() {},
    async request({ method }: { method: string }): Promise<unknown> {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [live.account]
      if (method === 'eth_chainId') return `0x${live.chainId.toString(16)}`
      if (method === 'net_version') return String(live.chainId)
      throw new Error(`Mock provider: unsupported method "${method}"`)
    },
  }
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
  const [account, setAccount] = useState(FIXTURE_ACCOUNT)
  const [liveChainId, setLiveChainId] = useState(chainId)
  const live = useRef({ account: FIXTURE_ACCOUNT, chainId })
  const provider = useMemo(() => createMockWalletProvider(live.current), [])

  useEffect(() => {
    const controls: FixtureWalletControls = {
      setAccount(next) {
        live.current.account = next
        setAccount(next)
      },
      setChain(next) {
        live.current.chainId = next
        setLiveChainId(next)
      },
    }
    ;(window as unknown as { __govFixture?: FixtureWalletControls }).__govFixture = controls
    return () => {
      delete (window as unknown as { __govFixture?: FixtureWalletControls }).__govFixture
    }
  }, [])

  return (
    <div style={{ width: 380 }}>
      <GovernanceStakingWidget
        service={service}
        provider={provider}
        addressOverride={connected ? account : null}
        chainIdOverride={connected ? liveChainId : null}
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
