import { createMiniAppElement } from '@goodwidget/embed'
import type React from 'react'
import { GovernanceStakingWidget } from './GovernanceStakingWidget.tsx'

export const GovernanceStakingWidgetElement = createMiniAppElement(
  GovernanceStakingWidget as React.ComponentType<Record<string, unknown>>,
  {
    shadow: true,
    defaultTheme: 'dark',
    events: ['transaction-success', 'transaction-error'],
  },
)
