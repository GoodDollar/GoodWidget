import { createMiniAppElement } from '@goodwidget/embed'
import type React from 'react'
import { GoodReserveWidget } from './GoodReserveWidget'

// Custom element wrapper for HTML hosts embedding the reserve widget.
export const GoodReserveWidgetElement = createMiniAppElement(
  GoodReserveWidget as React.ComponentType<Record<string, unknown>>,
  {
    shadow: true,
    defaultTheme: 'dark',
    // Exposes environment="development" | "production" as an HTML attribute.
    // hideIntro is a property (element.hideIntro = true) so hosts pass a real boolean.
    props: { environment: 'attribute', xdcRpcUrl: 'property', hideIntro: 'property' },
    events: ['swap-success', 'swap-error'],
  },
)
