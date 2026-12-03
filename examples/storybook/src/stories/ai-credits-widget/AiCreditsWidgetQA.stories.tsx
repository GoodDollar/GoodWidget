import type { Meta, StoryObj } from '@storybook/react'
import { expect, userEvent, waitFor, within } from '@storybook/test'
import { AiCreditsWidget } from '@goodwidget/ai-credits-widget'
import {
  DisconnectedStory,
  ConnectingStory,
  PurchaseSetupStory,
  QuoteReadyStory,
  QuoteReadyGoodIdStory,
  PaymentPendingStory,
  PaymentConfirmedStory,
  CreditsManagementStory,
  CreditsManagementWithdrawStory,
  CreditsManagementWithdrawalLockedStory,
  ManageBalanceLockedStory,
  ManageBalanceNoLockedStory,
  ManageBalanceLoadingStory,
  ManageBalanceNoSignerStory,
  ManageBalanceReadFailedStory,
  ManageBalanceTinyStreamedStory,
  ManageBalanceZeroStreamedStory,
  HistoryTabStory,
  SetupTabStory,
  InsufficientGBalanceStory,
  BuyTabErrorStory,
  PaymentFailedStory,
  BackendUnavailableStory,
  UnsupportedChainStory,
  MockBackendStory,
  AppKitConnectWalletStory,
  MultiSignerManageStory,
  WalletControlsStory,
  WalletControlsHiddenStory,
  DeepLinkSignerStory,
  DeepLinkConsentPendingStory,
  MultiSignerHistoryStory,
  GuidanceCardDefaultStory,
  GuidanceCardHowToUseStory,
  GuidanceCardFaqStory,
  DownloadAntSeedStepStory,
  SignerKeyGeneratedStory,
  SetupAuthorizeWalletStory,
  SignerKeyIncompatibleOperatorStory,
} from '../helpers/aiCreditsWidgetStories'

const meta: Meta<typeof AiCreditsWidget> = {
  title: 'QA/AiCreditsWidget/Runtime Fixtures',
  component: AiCreditsWidget,
  tags: ['autodocs', 'qa'],
  parameters: {
    layout: 'padded',
    goodWidgetProvider: {
      disableProvider: true,
      useShell: false,
    },
  },
}

export default meta
type Story = StoryObj<typeof meta>

export const Disconnected: Story = {
  render: () => <DisconnectedStory />,
}

export const Connecting: Story = {
  render: () => <ConnectingStory />,
}

export const PurchaseSetup: Story = {
  render: () => <PurchaseSetupStory />,
}

export const QuoteReady: Story = {
  render: () => <QuoteReadyStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('button', { name: 'Buy AI Credits' })).toBeVisible()
    // The withdrawal-lock explanation lives in the FAQ now, not on the Buy screen.
    await expect(canvas.queryByText(/14 days after this deposit/i)).not.toBeInTheDocument()
  },
}

export const QuoteReadyGoodId: Story = {
  render: () => <QuoteReadyGoodIdStory />,
}

export const PaymentPending: Story = {
  render: () => <PaymentPendingStory />,
}

export const PaymentConfirmed: Story = {
  render: () => <PaymentConfirmedStory />,
}

export const CreditsManagement: Story = {
  render: () => <CreditsManagementStory />,
}

export const CreditsManagementWithdraw: Story = {
  render: () => <CreditsManagementWithdrawStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = await canvas.findByPlaceholderText(/Max .* US\$/)
    await userEvent.type(input, '50')
    // 6 locked bonus * 50 / 100 principal (4 earned bonus is not forfeited)
    await waitFor(() =>
      expect(canvas.getByText(/forfeits .*3\.00 of your unused bonus/)).toBeInTheDocument(),
    )
  },
}

export const CreditsManagementWithdrawalLocked: Story = {
  render: () => <CreditsManagementWithdrawalLockedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('withdrawal-lock-notice')).toHaveTextContent(
        /locked for 14 days after your latest deposit/i,
      ),
    )
    await expect(canvas.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
  },
}

/**
 * Headline is the on-chain available + locked sum (110.00), not the backend total
 * (999.00), with both sub-lines and the streamed share of the deposit.
 */
export const BalanceWithLockedCredits: Story = {
  render: () => <ManageBalanceLockedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('balance-available')).toHaveTextContent('80.00'))
    await expect(canvas.getByTestId('balance-locked')).toHaveTextContent('30.00')
    await expect(canvas.getByText('110.00')).toBeInTheDocument()
    await expect(canvas.queryByText('999.00')).not.toBeInTheDocument()
    await expect(canvas.getByTestId('deposited-streamed')).toHaveTextContent('(37K streamed)')
  },
}

/** Nothing locked: total equals available and the streamed share is hidden when it is missing. */
export const BalanceWithoutLockedCredits: Story = {
  render: () => <ManageBalanceNoLockedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('balance-locked')).toHaveTextContent('0.00'))
    await expect(canvas.getByTestId('balance-available')).toHaveTextContent('80.00')
    await expect(canvas.queryByTestId('deposited-streamed')).not.toBeInTheDocument()
  },
}

/** An explicit streamed '0' (not missing) hides the streamed share just like null. */
export const BalanceWithZeroStreamed: Story = {
  render: () => <ManageBalanceZeroStreamedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('balance-available')).toHaveTextContent('80.00'))
    await expect(canvas.queryByTestId('deposited-streamed')).not.toBeInTheDocument()
  },
}

/** A streamed amount below one cent still shows, as "<0.01 streamed". */
export const BalanceWithTinyStreamed: Story = {
  render: () => <ManageBalanceTinyStreamedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('deposited-streamed')).toHaveTextContent('(<0.01 streamed)'),
    )
  },
}

/** On-chain balance still loading: spinner, and the backend total must not leak into the card. */
export const BalanceLoading: Story = {
  render: () => <ManageBalanceLoadingStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('balance-loading')).toBeInTheDocument())
    await expect(canvas.queryByText('999.00')).not.toBeInTheDocument()
    await expect(canvas.queryByTestId('balance-available')).not.toBeInTheDocument()
  },
}

/** The mock chain client's on-chain read fails: same spinner, no backend number. */
export const BalanceReadFailed: Story = {
  render: () => <ManageBalanceReadFailedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('balance-loading')).toBeInTheDocument())
    await expect(canvas.queryByTestId('balance-available')).not.toBeInTheDocument()
    await expect(canvas.queryByTestId('balance-locked')).not.toBeInTheDocument()
  },
}

/** No signer selected: the backend total shows, with no on-chain breakdown or spinner. */
export const BalanceWithoutSigner: Story = {
  render: () => <ManageBalanceNoSignerStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByText('999.00')).toBeInTheDocument())
    await expect(canvas.queryByTestId('balance-available')).not.toBeInTheDocument()
    await expect(canvas.queryByTestId('balance-loading')).not.toBeInTheDocument()
  },
}

export const HistoryTab: Story = {
  render: () => <HistoryTabStory />,
}

export const InsufficientGBalance: Story = {
  render: () => <InsufficientGBalanceStory />,
}

export const BuyTabError: Story = {
  render: () => <BuyTabErrorStory />,
}

export const PaymentFailed: Story = {
  render: () => <PaymentFailedStory />,
}

export const BackendUnavailable: Story = {
  render: () => <BackendUnavailableStory />,
}

export const UnsupportedChain: Story = {
  render: () => <UnsupportedChainStory />,
}

/** Backend mocked, wallet is whatever EIP-1193 extension is injected in the browser. */
export const MockBackend: Story = {
  name: 'Mock Backend (browser wallet)',
  render: () => <MockBackendStory />,
}

/** Multi-signer manage tab: signer selector and private-key reveal. */
export const MultiSignerManage: Story = {
  render: () => <MultiSignerManageStory />,
}

/** Header wallet chip opted in, with a host-supplied disconnect. */
export const WalletControls: Story = {
  render: () => <WalletControlsStory />,
}

/** Wallet host default: no address and no disconnect in the header. */
export const WalletControlsHidden: Story = {
  render: () => <WalletControlsHiddenStory />,
}

/** Deep-link partner signer: consent via pre-signed operatorSignature. */
export const DeepLinkSigner: Story = {
  render: () => <DeepLinkSignerStory />,
}

/** Deep-link signer reaching the buy-flow consent gate: signature prefilled, not yet consented. */
export const DeepLinkConsentPending: Story = {
  render: () => <DeepLinkConsentPendingStory />,
}

/** History tab with signer filter dropdown. */
export const MultiSignerHistory: Story = {
  render: () => <MultiSignerHistoryStory />,
}

export const SetupTab: Story = {
  render: () => <SetupTabStory />,
}

export const AppKitConnectWallet: Story = {
  render: () => <AppKitConnectWalletStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const noConfigFallback = canvas.queryByTestId('AiCreditsWidget-appkit-no-config')
    if (noConfigFallback) {
      await expect(noConfigFallback).toBeVisible()
      return
    }

    const connectRoot = await canvas.findByTestId('AiCreditsWidget-appkit-connect')
    const openModal = document.body.querySelector('w3m-modal.open')
    if (!openModal) {
      const connectButton = within(connectRoot).getByRole('button', { name: /connect wallet/i })
      await userEvent.click(connectButton)
    }

    await waitFor(() => {
      expect(document.body.querySelector('w3m-modal.open')).toBeTruthy()
    })
  },
}

/** Guidance card default state above the buy tab. */
export const GuidanceCardDefault: Story = {
  render: () => <GuidanceCardDefaultStory />,
}

/** Guidance card with How to use view open in buy tab content area. */
export const GuidanceCardHowToUse: Story = {
  render: () => <GuidanceCardHowToUseStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('AiCreditsWidget-guidance-how-to-use')
    const howToUseButton = within(root).getByRole('button', { name: /how to use/i })
    await userEvent.click(howToUseButton)
    await expect(within(root).getByText(/Back to setup/i)).toBeVisible()
  },
}

/** Guidance card with FAQ view open in buy tab content area. */
export const GuidanceCardFaq: Story = {
  render: () => <GuidanceCardFaqStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('AiCreditsWidget-guidance-faq')
    const faqButton = within(root).getByRole('button', { name: /faqs/i })
    await userEvent.click(faqButton)
    await expect(within(root).getByText(/Back to setup/i)).toBeVisible()
    await userEvent.click(within(root).getByText('Why can’t I withdraw my balance?'))
    await expect(
      within(root).getByText(/Principal withdrawals and unauthorizing credit management/i),
    ).toBeVisible()
  },
}

/** Setup tab — Download AntSeed step with active "Start ›" link and locked subsequent steps. */
export const DownloadAntSeedStep: Story = {
  render: () => <DownloadAntSeedStepStory />,
}

export const SignerKeyGenerated: Story = {
  render: () => <SignerKeyGeneratedStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText('Signer key', { exact: true }))
    await userEvent.click(canvas.getByRole('button', { name: /generate signer key/i }))
    await expect(canvas.getByText('Private Key — save this securely')).toBeVisible()
  },
}

export const SetupAuthorizeWallet: Story = {
  render: () => <SetupAuthorizeWalletStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText('Authorize Credits Management', { exact: true }))
    await expect(
      within(document.body).getByText(
        /GoodDollar needs this one-time authorization to fund and manage your AI credits/i,
      ),
    ).toBeVisible()
    await expect(
      within(document.body).getByRole('button', { name: 'Authorize Credits Management' }),
    ).toBeEnabled()
  },
}

export const SignerKeyIncompatibleOperator: Story = {
  render: () => <SignerKeyIncompatibleOperatorStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText('Signer key', { exact: true }))
    await userEvent.click(canvas.getByRole('button', { name: /import signer key/i }))
    // The operator warning is a status of the import itself, so it only appears
    // once a key has actually been imported.
    await expect(canvas.queryByText('Signer key cannot be used')).toBeNull()
    await userEvent.type(canvas.getByPlaceholderText('0x…'), `0x${'1'.repeat(64)}`)
    await userEvent.click(canvas.getByRole('button', { name: /import signer key/i }))
    await expect(canvas.getByText('Signer key cannot be used')).toBeVisible()
  },
}
