import { createMiniAppElement } from '@goodwidget/embed'
import { GovernanceStakingWidget } from './GovernanceStakingWidget'
import type React from 'react'

/**
 * Custom Element wrapping the GovernanceStakingWidget React component.
 *
 *   <governance-staking-widget></governance-staking-widget>
 *
 * Set the wallet provider and options via JS properties:
 *   el.provider = window.ethereum
 *   el.embedded = true          // inside GoodWallet: no wallet controls
 *   el.depositsEnabled = true   // shows the Stake flow (off by default)
 */
const GovernanceStakingWidgetElementBase = createMiniAppElement(
  GovernanceStakingWidget as React.ComponentType<Record<string, unknown>>,
  {
    shadow: true,
    defaultTheme: 'dark',
    props: {
      embedded: 'property',
      depositsEnabled: 'property',
      rpcUrl: 'property',
    },
    events: [],
  },
)

export class GovernanceStakingWidgetElement extends GovernanceStakingWidgetElementBase {
  declare embedded: boolean | undefined
  declare depositsEnabled: boolean | undefined
  declare rpcUrl: string | undefined
}
