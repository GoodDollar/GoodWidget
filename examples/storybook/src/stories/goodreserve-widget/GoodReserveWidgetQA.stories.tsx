import type { ComponentProps } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GoodReserveWidget } from '@goodwidget/goodreserve-widget'
import { createCustodialEip1193Provider } from '../../fixtures/custodialEip1193'
import { reserveWidgetMockStates } from '../../fixtures/goodReserveWidgetMock'

const provider = createCustodialEip1193Provider()

const meta: Meta<typeof GoodReserveWidget> = {
  title: 'QA/GoodReserveWidget/Runtime Fixtures',
  component: GoodReserveWidget,
  tags: ['autodocs', 'qa'],
  parameters: { layout: 'padded' },
}

export default meta
type Story = StoryObj<typeof meta>

// Renders one deterministic reserve state per story for CI-safe widget coverage.
const renderStory = (
  mockState: ComponentProps<typeof GoodReserveWidget>['mockState'],
  dataTestId: string,
  defaultTheme?: 'light' | 'dark',
  hideIntro?: boolean,
) => (
  <GoodReserveWidget
    provider={provider}
    mockState={mockState}
    defaultTheme={defaultTheme}
    hideIntro={hideIntro}
  />
)

export const NoProvider: Story = {
  render: () => renderStory(reserveWidgetMockStates.noProvider, 'GoodReserveWidget-no-provider'),
}

export const SdkInitializing: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.sdkInitializing, 'GoodReserveWidget-sdk-initializing'),
}

export const UnsupportedChain: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.unsupportedChain, 'GoodReserveWidget-unsupported-chain'),
}

export const IdleBuy: Story = {
  render: () => renderStory(reserveWidgetMockStates.idleBuy, 'GoodReserveWidget-idle-buy'),
}

// Host page already explains the widget, so the intro sentence is hidden.
export const IdleBuyHostIntro: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.idleBuy,
      'GoodReserveWidget-idle-buy-host-intro',
      undefined,
      true,
    ),
}

export const AmountEditing: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.amountEditing, 'GoodReserveWidget-amount-editing'),
}

export const QuoteLoading: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.quoteLoading, 'GoodReserveWidget-quote-loading'),
}

export const QuoteReadyBuy: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.quoteReady, 'GoodReserveWidget-quote-ready-buy'),
}

export const QuoteReadyBuyLightTheme: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.quoteReady,
      'GoodReserveWidget-quote-ready-buy-light',
      'light',
    ),
}

export const QuoteReadySell: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.sellQuoteReady, 'GoodReserveWidget-quote-ready-sell'),
}

export const QuoteReadyXdc: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.xdcQuoteReady, 'GoodReserveWidget-quote-ready-xdc'),
}

export const QuoteError: Story = {
  render: () => renderStory(reserveWidgetMockStates.quoteError, 'GoodReserveWidget-quote-error'),
}

// Stale-quote recovery: re-quoting automatically with the notice still visible.
export const QuoteRefreshing: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.quoteRefreshing, 'GoodReserveWidget-quote-refreshing'),
}

export const InsufficientBalance: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.insufficientBalance,
      'GoodReserveWidget-insufficient-balance',
    ),
}

export const SlippageSelection: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.slippageSelection, 'GoodReserveWidget-slippage-selection'),
}

export const ConfirmDialog: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.confirmDialog, 'GoodReserveWidget-confirm-dialog'),
}

export const ApprovalPending: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.approvalPending, 'GoodReserveWidget-approval-pending'),
}

// Approval broadcast: the wallet step is done, waiting for it to confirm.
export const ApprovalBroadcast: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.approvalBroadcast, 'GoodReserveWidget-approval-broadcast'),
}

export const SwapPending: Story = {
  render: () => renderStory(reserveWidgetMockStates.swapPending, 'GoodReserveWidget-swap-pending'),
}

export const SwapBroadcast: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.swapBroadcast, 'GoodReserveWidget-swap-broadcast'),
}

export const ActivityPending: Story = {
  render: () =>
    renderStory(
      {
        ...reserveWidgetMockStates.swapBroadcast,
        address: '0x1111111111111111111111111111111111111111',
        activeTab: 'activity',
        approvalTxHash: '0xdef4560000000000000000000000000000000000000000000000000000000000',
      },
      'GoodReserveWidget-activity-pending',
    ),
}

export const SwapSuccess: Story = {
  render: () => renderStory(reserveWidgetMockStates.swapSuccess, 'GoodReserveWidget-swap-success'),
}

export const SwapError: Story = {
  render: () => renderStory(reserveWidgetMockStates.swapError, 'GoodReserveWidget-swap-error'),
}

// Celo sell that failed on allowance: guides the user to approve again.
export const AllowanceError: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.allowanceError, 'GoodReserveWidget-allowance-error'),
}

// Confirm drawer: the approved allowance covers the swap.
export const ConfirmAllowanceSufficient: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.confirmDialogAllowanceSufficient,
      'GoodReserveWidget-confirm-allowance-sufficient',
    ),
}

// Confirm drawer: the approved allowance is too low, approval comes first.
export const ConfirmAllowanceInsufficient: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.confirmDialogAllowanceInsufficient,
      'GoodReserveWidget-confirm-allowance-insufficient',
    ),
}

// Confirm drawer: the allowance could not be read.
export const ConfirmAllowanceUnknown: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.confirmDialogAllowanceUnknown,
      'GoodReserveWidget-confirm-allowance-unknown',
    ),
}

// Activity tab: scanning the newest week.
export const ActivityLoading: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.activityLoading, 'GoodReserveWidget-activity-loading'),
}

// Activity tab: newest week shown, older weeks loading.
export const ActivityBackfilling: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.activityBackfilling,
      'GoodReserveWidget-activity-backfilling',
    ),
}

// Activity tab: 30 days scanned, plus a cached older swap.
export const ActivityReady: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.activityReady, 'GoodReserveWidget-activity-ready'),
}

// Activity tab: no swaps in the last 30 days.
export const ActivityEmpty: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.activityEmpty, 'GoodReserveWidget-activity-empty'),
}

// Activity tab: some ranges failed on every RPC.
export const ActivityIncomplete: Story = {
  render: () =>
    renderStory(
      reserveWidgetMockStates.activityIncomplete,
      'GoodReserveWidget-activity-incomplete',
    ),
}

// Activity tab: no wallet connected.
export const ActivityNoWallet: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.activityNoWallet, 'GoodReserveWidget-activity-no-wallet'),
}

export const SellConfirmDialog: Story = {
  render: () =>
    renderStory(reserveWidgetMockStates.sellConfirmDialog, 'GoodReserveWidget-sell-confirm-dialog'),
}
