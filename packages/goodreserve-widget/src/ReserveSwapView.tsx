import React, { useEffect, useState } from 'react'
import { GoodReserveSDK } from '@goodsdks/good-reserve'
import {
  Anchor,
  Button,
  ButtonText,
  Card,
  Drawer,
  Heading,
  Icon,
  Input,
  Separator,
  Spinner,
  Text,
  WidgetTabs,
  XStack,
  YStack,
  createComponent,
} from '@goodwidget/ui'
import type {
  ReserveSwapWidgetAdapterActions,
  ReserveSwapWidgetAdapterResult,
  ReserveSwapWidgetAdapterState,
  ReserveWidgetTab,
} from './widgetRuntimeContract'
import { CELO_CHAIN_ID, getReserveChainFromId, isChainAllowed, XDC_CHAIN_ID } from './constants'
import { amountFontSize, formatInputAmount, formatTokenAmount, sanitizeAmount } from './amount'
import { ActivityTab } from './ActivityTab'
import { AllowanceSummary } from './AllowanceSummary'
import { explorerTxUrl } from './explorer'
import { SlippageDrawer } from './SlippageDrawer'
import { TokenAvatar } from './TokenAvatar'
import { UNKNOWN_PERCENT_LABEL } from './priceImpact'

/** Outer swap card. */
const SwapShell = createComponent(Card, {
  name: 'ReserveSwapShell',
  extends: 'Card',
  backgroundColor: '$backgroundSurface',
  color: '$textColor',
  borderColor: '$borderColor',
  padding: '$4',
  gap: '$3',
  borderRadius: '$6',
})

/** Swap-from / swap-to amount panels. */
const AmountCard = createComponent(Card, {
  name: 'ReserveAmountCard',
  extends: 'Card',
  backgroundColor: '$backgroundInput',
  color: '$textColor',
  borderWidth: 0,
  shadowOpacity: 0,
  padding: '$4',
  gap: '$1',
  borderRadius: '$4',
})

/** Generic raised surface (success summary card, FAQ card). */
const ReserveSurface = createComponent(Card, {
  name: 'ReserveSurface',
  extends: 'Card',
  backgroundColor: '$backgroundSurface',
  color: '$textColor',
  borderWidth: 0,
  borderRadius: '$3',
})

/** Inner highlight surface (confirm "minimum received"). */
const ReserveSurfaceInner = createComponent(YStack, {
  name: 'ReserveSurfaceInner',
  backgroundColor: '$backgroundSurfaceAlt',
  borderRadius: '$3',
})

/** Confirm details table surface. */
const ReserveDetailsTable = createComponent(YStack, {
  name: 'ReserveDetailsTable',
  backgroundColor: '$backgroundInput',
  borderRadius: '$2',
})

/** Circular swap-direction (flip) button between the amount cards. */
const SwapDirectionButton = createComponent(XStack, {
  name: 'ReserveSwapDirectionButton',
  width: 40,
  height: 40,
  borderRadius: '$full',
  backgroundColor: '$backgroundInput',
  color: '$color',
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  cursor: 'pointer',
  alignSelf: 'center' as const,
})

/** Circular settings/slippage button at the bottom of the swap card. */
const SettingsButton = createComponent(XStack, {
  name: 'ReserveSettingsButton',
  width: 40,
  height: 40,
  borderRadius: '$full',
  backgroundColor: '$backgroundInput',
  color: '$color',
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  cursor: 'pointer',
  alignSelf: 'center' as const,
})

/** Glowing circular success badge (Figma success hero icon). */
const SuccessIcon = createComponent(XStack, {
  name: 'ReserveSuccessIcon',
  width: 96,
  height: 96,
  borderRadius: '$full',
  backgroundColor: '$primary',
  color: '$white',
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  shadowColor: '$shadowColor',
  shadowRadius: 24,
  shadowOpacity: 1,
  shadowOffset: { width: 0, height: 0 },
})

const NETWORK_LABELS: Record<number, string> = {
  [CELO_CHAIN_ID]: 'CELO',
  [XDC_CHAIN_ID]: 'XDC',
}

const AMOUNT_VALUE_FONT_SIZE = 32
const AMOUNT_VALUE_LINE_HEIGHT = 36

function networkLabel(chainId: number | null): string {
  return chainId !== null && NETWORK_LABELS[chainId] ? NETWORK_LABELS[chainId] : 'Unsupported'
}

interface ReserveSwapViewProps {
  adapter: ReserveSwapWidgetAdapterResult
  /** Chain proposed by the unsupported-chain CTA. Defaults to Celo. */
  preferredChainId?: number
  hideHeader?: boolean
  /** Hides the intro sentence when the host page already explains the widget. */
  hideIntro?: boolean
}

// A single right-aligned key/value row inside the transaction details block.
// label: 12/600 muted, value: 16/500 default text.
function DetailRow({
  label,
  value,
  valueColor,
}: {
  label: string
  value: string
  valueColor?: string
}) {
  return (
    <XStack justifyContent="space-between" alignItems="center">
      <Text fontSize={12} fontWeight="600" color="$secondaryColor">
        {label}
      </Text>
      <Text fontSize={16} fontWeight="500" color={valueColor ?? '$textColor'}>
        {value}
      </Text>
    </XStack>
  )
}

// Collapsible disclosure with a chevron toggle.
function CollapsibleSection({
  title,
  testID,
  defaultOpen = false,
  children,
}: {
  title: string
  testID?: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <YStack testID={testID} gap="$2">
      <XStack
        justifyContent="space-between"
        alignItems="center"
        cursor="pointer"
        onPress={() => setOpen((v) => !v)}
      >
        <Text fontSize={12} fontWeight="600" color="$secondaryColor">
          {title}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size="xs" color="muted" />
      </XStack>
      {open && children}
    </YStack>
  )
}

// ReserveSwapView is a thin dispatcher routing to per-state subcomponents.
export function ReserveSwapView({
  adapter,
  preferredChainId,
  hideHeader = false,
  hideIntro = false,
}: ReserveSwapViewProps) {
  const { state } = adapter
  const network = networkLabel(state.chainId)

  // Clamp the unsupported-chain switch target to a reserve chain the host allows.
  const selectableChains = ([CELO_CHAIN_ID, XDC_CHAIN_ID] as const).filter(
    (id) =>
      GoodReserveSDK.isChainEnvSupported(id, adapter.environment) &&
      isChainAllowed(adapter.allowedChainIds, id),
  )
  const switchTarget =
    preferredChainId != null &&
    getReserveChainFromId(preferredChainId) !== null &&
    selectableChains.includes(preferredChainId as (typeof selectableChains)[number])
      ? preferredChainId
      : (selectableChains[0] ?? null)

  if (state.status === 'sdk_initializing') {
    return <SdkInitializingView />
  }

  if (state.status === 'swap_success') {
    return (
      <SwapSuccessView
        state={state}
        actions={adapter.actions}
        lastSwapOutput={state.lastSwapOutput ?? state.quote?.outputAmount ?? '—'}
      />
    )
  }

  return (
    <MainSwapView
      adapter={adapter}
      network={network}
      switchTarget={switchTarget}
      hideHeader={hideHeader}
      hideIntro={hideIntro}
    />
  )
}

// SDK loading spinner — shown while the SDK/runtime mounts.
function SdkInitializingView() {
  return (
    <YStack testID="GoodReserveWidget-root" width="100%" maxWidth={390} alignSelf="center">
      <SwapShell alignItems="center" justifyContent="center" gap="$3" paddingVertical="$8">
        <Spinner size="lg" />
        <Text tone="soft">
          <Text>Connecting to the reserve…</Text>
        </Text>
      </SwapShell>
    </YStack>
  )
}

function SwapSuccessView({
  state,
  actions,
  lastSwapOutput,
}: {
  state: ReserveSwapWidgetAdapterState
  actions: ReserveSwapWidgetAdapterActions
  lastSwapOutput: string
}) {
  const formattedOutput = formatTokenAmount(lastSwapOutput)

  return (
    <YStack
      testID="GoodReserveWidget-root"
      width="100%"
      maxWidth={390}
      alignSelf="center"
      gap="$6"
      alignItems="center"
      flex={1}
      padding="$4"
    >
      <SwapShell width="100%" alignItems="center" gap="$5" paddingVertical="$8" flex={1}>
        <SuccessIcon marginTop="$4">
          <Icon name="check" size="xl" color="inherit" />
        </SuccessIcon>

        <Heading level={3} fontSize={26} fontWeight="700" color="$textColor" textAlign="center">
          Swap Successful
        </Heading>

        <ReserveSurface
          testID="GoodReserveWidget-success"
          width="100%"
          padding="$5"
          gap="$2"
          alignItems="center"
        >
          <Text fontSize={14} fontWeight="500" color="$colorSoft">
            Final amount received
          </Text>
          <Text fontSize={24} fontWeight="800" color="$textColor">
            {formattedOutput} {state.tokenOutSymbol}
          </Text>
        </ReserveSurface>

        {state.txHash && (
          <Anchor
            href={explorerTxUrl(state.chainId, state.txHash)}
            target="_blank"
            rel="noopener noreferrer"
            textDecorationLine="none"
          >
            <XStack gap="$2" alignItems="center">
              <Text fontSize={12} fontWeight="600" color="$colorSoft">
                View on Explorer ↗
              </Text>
            </XStack>
          </Anchor>
        )}

        <YStack flex={1} minHeight={40} />

        <Button
          fullWidth
          height={54}
          borderRadius="$full"
          onPress={async () => {
            await actions.refreshBalances()
            actions.setDirection('buy')
          }}
        >
          <ButtonText>Do another swap</ButtonText>
        </Button>
      </SwapShell>
    </YStack>
  )
}

// Confirmation as an anchored bottom-sheet Drawer. Uses full height so the
// hero + highlight + details table are not clipped.
function ConfirmDrawer({
  state,
  actions,
}: {
  state: ReserveSwapWidgetAdapterState
  actions: ReserveSwapWidgetAdapterActions
}) {
  const open = state.status === 'confirm_dialog'
  const expiresAt = state.quoteExpiresAt
  const [expiredAt, setExpiredAt] = useState<number | null>(null)
  const expired = expiresAt !== null && (expiresAt === expiredAt || Date.now() >= expiresAt)
  const estimatedReceive = expired ? '—' : formatTokenAmount(state.quote?.outputAmount)
  const minimumReceived = expired ? '—' : formatTokenAmount(state.quote?.minimumReceived)

  useEffect(() => {
    if (!open || expiresAt === null) return
    const timer = setTimeout(() => setExpiredAt(expiresAt), Math.max(0, expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [open, expiresAt])

  return (
    <Drawer open={open} onClose={actions.closeConfirm} height="full" hideCloseButton>
      <YStack
        testID="GoodReserveWidget-confirm-dialog"
        minHeight={0}
        flex={1}
        gap="$4"
        width="100%"
      >
        <XStack justifyContent="space-between" alignItems="center">
          <Heading level={4} color="$textColor">
            Confirm Swap
          </Heading>
          <XStack cursor="pointer" onPress={actions.closeConfirm}>
            <Icon name="x" size="sm" color="muted" />
          </XStack>
        </XStack>

        <YStack
          testID="GoodReserveWidget-confirm-details"
          flex={1}
          minHeight={0}
          style={{ overflowY: 'auto' }}
        >
          <YStack gap="$4" flexShrink={0}>
            {/* Token hero: from badge → arrow → to badge. Each side names its own
            token and follows `direction`, so a G$ → USDm sell reads as one. */}
            <XStack alignItems="center" justifyContent="center" gap="$3">
              <TokenAvatar
                symbol={state.tokenInSymbol}
                testID="GoodReserveWidget-confirm-token-in"
              />
              <Icon name="arrow-right" size="sm" color="primary" />
              <TokenAvatar
                confirmTo
                symbol={state.tokenOutSymbol}
                testID="GoodReserveWidget-confirm-token-out"
              />
            </XStack>

            {/* Estimated receive highlight: the current quote, which already has any
            exit contribution deducted. The guaranteed floor is the separate
            "Minimum received" row below. */}
            <ReserveSurfaceInner padding="$4" alignItems="center" gap="$1">
              <Text
                testID="GoodReserveWidget-confirm-estimated-label"
                fontSize={14}
                fontWeight="400"
                color="$colorSoft"
              >
                Estimated receive
              </Text>
              {/* No adjustsFontSizeToFit here: it is a React Native-only prop that
              Tamagui passes through to the DOM, where it does no fitting and
              renders the digits smeared. amountFontSize already sizes the text. */}
              <Text
                fontSize={amountFontSize(estimatedReceive, AMOUNT_VALUE_FONT_SIZE)}
                lineHeight={AMOUNT_VALUE_LINE_HEIGHT}
                fontWeight="800"
                color="$textColor"
                numberOfLines={1}
              >
                {estimatedReceive}
              </Text>
              <Text fontSize={17} fontWeight="600" color="$textColor">
                {state.tokenOutSymbol}
              </Text>
            </ReserveSurfaceInner>

            {/* Details table */}
            <ReserveDetailsTable padding="$4" gap="$2">
              <DetailRow
                label="Exchange Rate"
                value={
                  expired
                    ? '—'
                    : `1 ${state.tokenInSymbol} = ${state.quote?.price ?? '0'} ${state.tokenOutSymbol}`
                }
              />
              <DetailRow label="Max Slippage" value={`${state.slippagePercent}%`} />
              <DetailRow
                label="Minimum received"
                value={expired ? '—' : `${minimumReceived} ${state.tokenOutSymbol}`}
              />
              <DetailRow
                label="Exit contribution"
                value={
                  expired ? '—' : (state.quote?.exitContributionPercent ?? UNKNOWN_PERCENT_LABEL)
                }
              />
              <DetailRow
                label="Price impact"
                value={expired ? '—' : (state.quote?.priceImpactPercent ?? UNKNOWN_PERCENT_LABEL)}
              />
              {state.direction === 'sell' && (
                <Text testID="GoodReserveWidget-confirm-exit-note" fontSize={12} color="$colorSoft">
                  The exit contribution is already reflected in the estimated receive amount.
                </Text>
              )}
              <DetailRow
                label="You Pay"
                value={`${formatTokenAmount(state.inputAmount)} ${state.tokenInSymbol}`}
              />
            </ReserveDetailsTable>

            {/* Currently approved allowance vs. what this swap needs. Hidden while the quote is
            expired: the amounts are stale and the Refresh Quote button must stay in view. */}
            {!expired && (
              <AllowanceSummary
                testID="GoodReserveWidget-confirm-allowance"
                allowance={state.allowance}
              />
            )}

            {expired && (
              <Text testID="GoodReserveWidget-quote-expired" color="$warning" aria-live="polite">
                Quote expired. Refresh to review the new amount.
              </Text>
            )}
          </YStack>
        </YStack>
        <Separator />

        <XStack gap="$2" flexShrink={0}>
          <Button flex={1} variant="secondary" onPress={actions.closeConfirm}>
            <ButtonText>Cancel</ButtonText>
          </Button>
          <Button
            flex={2}
            height={54}
            borderRadius="$full"
            testID="GoodReserveWidget-confirm-cta"
            onPress={expired ? actions.refreshExpiredQuote : actions.executeSwap}
          >
            <ButtonText>{expired ? 'Refresh Quote' : 'Confirm Swap'}</ButtonText>
          </Button>
        </XStack>
      </YStack>
    </Drawer>
  )
}

interface MainSwapStatusCta {
  label: string
  disabled: boolean
  loading: boolean
  action?: 'connect' | 'switchChain' | 'confirm'
}

const MAIN_SWAP_STATUS_CTA: Partial<
  Record<ReserveSwapWidgetAdapterState['status'], MainSwapStatusCta>
> = {
  no_provider: {
    label: 'Connect Wallet',
    disabled: false,
    loading: false,
    action: 'connect',
  },
  unsupported_chain: {
    label: 'Switch Network',
    disabled: false,
    loading: false,
    action: 'switchChain',
  },
  approval_pending: {
    label: 'Approving…',
    disabled: false,
    loading: true,
  },
  swap_pending: {
    label: 'Swapping…',
    disabled: false,
    loading: true,
  },
  quote_loading: {
    label: 'Fetching Quote…',
    disabled: true,
    loading: false,
  },
  insufficient_balance: {
    label: 'Insufficient Balance',
    disabled: true,
    loading: false,
  },
}

function getMainSwapPrimaryCta(
  state: ReserveSwapWidgetAdapterState,
  hasAmount: boolean,
): MainSwapStatusCta {
  const statusCta = MAIN_SWAP_STATUS_CTA[state.status]
  if (statusCta) {
    return statusCta
  }
  if (!hasAmount) {
    return {
      label: 'Enter Amount',
      disabled: true,
      loading: false,
    }
  }
  // Review is only reachable once the quote for the current input and network
  // has landed; every input, slippage or network change clears it first.
  if (state.status !== 'quote_ready' || !state.quote) {
    return {
      label: 'Review Swap',
      disabled: true,
      loading: false,
    }
  }
  return {
    label: 'Review Swap',
    disabled: false,
    loading: false,
    action: 'confirm',
  }
}

// Main swap view: header → from/to cards → details → CTA → settings → FAQ.
// Confirmation and slippage states overlay through nested Drawer components.
function MainSwapView({
  adapter,
  network,
  switchTarget,
  hideHeader,
  hideIntro,
}: {
  adapter: ReserveSwapWidgetAdapterResult
  network: string
  switchTarget: number | null
  hideHeader: boolean
  hideIntro: boolean
}) {
  const { state, actions, targetChainId, networkError, environment, allowedChainIds } = adapter
  const switching = targetChainId != null
  const flipDirection = () => actions.setDirection(state.direction === 'buy' ? 'sell' : 'buy')
  const swapBusy = state.status === 'approval_pending' || state.status === 'swap_pending'
  const selectorLocked =
    switching ||
    state.status === 'confirm_dialog' ||
    state.status === 'slippage_selection' ||
    swapBusy
  useEffect(() => {
    void actions.refreshBalances()
  }, [actions.refreshBalances])

  const hasAmount = Boolean(state.inputAmount) && Number(state.inputAmount) > 0
  const primaryCta = getMainSwapPrimaryCta(state, hasAmount)
  const stableSymbol = state.tokenInSymbol === 'G$' ? state.tokenOutSymbol : state.tokenInSymbol

  // While the field has focus the user sees their own keystrokes untouched;
  // otherwise it shows the shortened value. `state.inputAmount` stays exact
  // either way, so MAX still spends the full balance.
  const [amountFocused, setAmountFocused] = useState(false)
  const amountFieldValue = amountFocused ? state.inputAmount : formatInputAmount(state.inputAmount)

  return (
    <YStack testID="GoodReserveWidget-root" width="100%" alignSelf="center" gap="$3">
      {/* Header sits ABOVE the dark card (Figma): network pill, heading, subtitle. */}
      <YStack alignItems="center" gap="$2">
        {state.hasProvider && state.address && (
          <XStack aria-label="Reserve network" role="group" gap="$1" alignItems="center">
            {([CELO_CHAIN_ID, XDC_CHAIN_ID] as const)
              .filter(
                (chainId) =>
                  GoodReserveSDK.isChainEnvSupported(chainId, environment) &&
                  isChainAllowed(allowedChainIds, chainId),
              )
              .map((chainId) => {
                const selected = state.chainId === chainId
                return (
                  <Button
                    key={chainId}
                    testID={`GoodReserveWidget-network-${chainId}`}
                    aria-pressed={selected}
                    variant={selected ? 'primary' : 'secondary'}
                    size="sm"
                    minHeight={36}
                    borderRadius="$full"
                    disabled={selectorLocked}
                    onPress={() => {
                      if (!selected) void actions.switchChain(chainId)
                    }}
                  >
                    <ButtonText>{chainId === CELO_CHAIN_ID ? 'Celo' : 'XDC'}</ButtonText>
                  </Button>
                )
              })}
          </XStack>
        )}
        {switching && (
          <Text role="status" fontSize={13} center color="$secondaryColor">
            Switching to {targetChainId === XDC_CHAIN_ID ? 'XDC' : 'Celo'}… Check your wallet.
          </Text>
        )}
        {networkError && (
          <Text
            testID="GoodReserveWidget-network-error"
            role="alert"
            fontSize={13}
            center
            color="$warning"
          >
            {networkError}
          </Text>
        )}
        {!hideHeader && (
          <>
            <Text
              testID="GoodReserveWidget-section-name"
              fontSize={14}
              fontWeight="600"
              color="$secondaryColor"
            >
              GoodDollar Reserve
            </Text>
            {!hideIntro && (
              <Text
                testID="GoodReserveWidget-intro"
                center
                fontSize={14}
                fontWeight="500"
                color="$secondaryColor"
              >
                Buy and sell G$ through the GoodDollar Reserve
              </Text>
            )}
            <Heading level={3} fontSize={28} fontWeight="700" color="$primary">
              Swap G$ on {network}
            </Heading>
          </>
        )}
      </YStack>

      <WidgetTabs
        tabs={[
          { id: 'swap', label: 'Swap' },
          { id: 'activity', label: 'Activity' },
        ]}
        activeTab={state.activeTab}
        onTabChange={(tabId) => actions.setActiveTab(tabId as ReserveWidgetTab)}
        withConnectionStatus={false}
      />

      {state.activeTab === 'activity' ? (
        <ActivityTab
          history={state.history}
          hasWallet={state.hasProvider && state.address !== null}
          pendingSwap={
            state.status === 'swap_pending' && state.txHash && state.chainId !== null
              ? { hash: state.txHash, chainId: state.chainId }
              : undefined
          }
          onRefresh={actions.refreshHistory}
        />
      ) : (
        <>
          <SwapShell testID="GoodReserveWidget-shell">
            {/* Swap from */}
            <AmountCard testID="GoodReserveWidget-amount-card-from">
              <XStack justifyContent="space-between" alignItems="center">
                <Text fontSize={12} fontWeight="600" color="$secondaryColor">
                  Swap from
                </Text>
                <XStack gap="$2" alignItems="center">
                  <Text fontSize={12} fontWeight="600" color="$secondaryColor">
                    Balance: {formatTokenAmount(state.tokenInBalance)}
                  </Text>
                  <Text
                    testID="GoodReserveWidget-max"
                    fontSize={12}
                    fontWeight="600"
                    color="$primary"
                    cursor={swapBusy ? 'default' : 'pointer'}
                    aria-disabled={swapBusy}
                    onPress={swapBusy ? undefined : actions.setMaxAmount}
                  >
                    MAX
                  </Text>
                </XStack>
              </XStack>
              <XStack justifyContent="space-between" alignItems="center" gap="$3">
                <XStack gap="$2" alignItems="center" flexShrink={0}>
                  <TokenAvatar
                    symbol={state.tokenInSymbol}
                    testID="GoodReserveWidget-token-icon-in"
                  />
                  <Text fontSize={21} fontWeight="700" color="$textColor">
                    {state.tokenInSymbol}
                  </Text>
                </XStack>
                <Input
                  flex={1}
                  borderWidth={0}
                  backgroundColor="$backgroundTransparent"
                  fontWeight="700"
                  color="$textColor"
                  maxWidth={200}
                  // Web: the @goodwidget/ui Input is a Tamagui `tag:'input'` Stack which
                  // does not translate RN's onChangeText to the DOM, so wire the native
                  // onChange and sanitize to a single decimal number at the boundary.
                  // textAlign is applied via style (DOM-valid) rather than the RN prop,
                  // which Tamagui would otherwise emit as an invalid `textalign` attr.
                  inputMode="decimal"
                  disabled={swapBusy}
                  // Sized from the value actually on screen, which is the shortened
                  // one unless the user is mid-edit.
                  style={{
                    textAlign: 'right',
                    lineHeight: `${AMOUNT_VALUE_LINE_HEIGHT}px`,
                    fontSize: `${amountFontSize(amountFieldValue, AMOUNT_VALUE_FONT_SIZE)}px`,
                  }}
                  value={amountFieldValue}
                  placeholder="0.00"
                  // Focus swaps the field to the exact value so editing never starts
                  // from a truncated number; blur returns it to the short form.
                  onFocus={() => setAmountFocused(true)}
                  onBlur={() => setAmountFocused(false)}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                    actions.setInputAmount(sanitizeAmount(event.target.value))
                  }
                />
              </XStack>
            </AmountCard>

            {/* Single circular swap-direction (flip) button between the cards. */}
            <SwapDirectionButton
              testID="GoodReserveWidget-swap-direction"
              role="button"
              aria-label="Switch buy and sell"
              aria-disabled={swapBusy}
              tabIndex={swapBusy ? -1 : 0}
              onPress={swapBusy ? undefined : flipDirection}
              onKeyDown={
                swapBusy
                  ? undefined
                  : (event: React.KeyboardEvent) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        flipDirection()
                      }
                    }
              }
            >
              <Icon name="arrows-up-down" size="sm" color="primary" />
            </SwapDirectionButton>

            {/* Swap to */}
            <AmountCard testID="GoodReserveWidget-amount-card-to">
              <XStack justifyContent="space-between" alignItems="center">
                <Text fontSize={12} fontWeight="600" color="$secondaryColor">
                  Swap to
                </Text>
                <Text fontSize={12} fontWeight="600" color="$secondaryColor">
                  Balance: {formatTokenAmount(state.tokenOutBalance)}
                </Text>
              </XStack>
              <XStack justifyContent="space-between" alignItems="center" gap="$3">
                <XStack gap="$2" alignItems="center" flexShrink={0}>
                  <TokenAvatar
                    symbol={state.tokenOutSymbol}
                    testID="GoodReserveWidget-token-icon-out"
                  />
                  <Text fontSize={21} fontWeight="700" color="$textColor">
                    {state.tokenOutSymbol}
                  </Text>
                </XStack>
                {state.status === 'quote_loading' ? (
                  <Spinner size="sm" />
                ) : (
                  <Text
                    flex={1}
                    fontSize={AMOUNT_VALUE_FONT_SIZE}
                    lineHeight={AMOUNT_VALUE_LINE_HEIGHT}
                    fontWeight="700"
                    color={state.quote ? '$textColor' : '$secondaryColor'}
                    textAlign="right"
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {state.quote ? formatTokenAmount(state.quote.outputAmount) : '0.00'}
                  </Text>
                )}
              </XStack>
            </AmountCard>

            {/* Transaction details — collapsible */}
            <CollapsibleSection title="Transaction Details">
              <YStack gap="$2">
                <DetailRow label="SLIPPAGE TOLERANCE" value={`${state.slippagePercent}%`} />
                <DetailRow
                  label="PRICE"
                  value={`1 ${state.tokenInSymbol} = ${state.quote?.price ?? '0.00000'} ${state.tokenOutSymbol}`}
                />
                <DetailRow
                  label="EXIT CONTRIBUTION"
                  value={state.quote?.exitContributionPercent ?? UNKNOWN_PERCENT_LABEL}
                />
                <DetailRow
                  label="PRICE IMPACT"
                  value={state.quote?.priceImpactPercent ?? UNKNOWN_PERCENT_LABEL}
                />
                <DetailRow
                  label="ESTIMATED RECEIVE"
                  value={`${formatTokenAmount(state.quote?.outputAmount)} ${state.tokenOutSymbol}`}
                />
                <DetailRow
                  label="MINIMUM RECEIVED"
                  value={`${formatTokenAmount(state.quote?.minimumReceived)} ${state.tokenOutSymbol}`}
                />
              </YStack>
            </CollapsibleSection>

            {state.warning && (
              <Text testID="GoodReserveWidget-warning" color="$warning">
                {state.warning}
              </Text>
            )}

            {(state.status === 'swap_error' || state.status === 'quote_error') && state.error && (
              <YStack gap="$2">
                <Text testID="GoodReserveWidget-error" color="$error">
                  {state.error}
                </Text>
                {state.allowance && (
                  <AllowanceSummary
                    testID="GoodReserveWidget-error-allowance"
                    allowance={state.allowance}
                  />
                )}
                <Button
                  testID="GoodReserveWidget-retry"
                  variant="secondary"
                  fullWidth
                  height={54}
                  borderRadius="$3"
                  onPress={actions.refresh}
                >
                  <ButtonText>Try again</ButtonText>
                </Button>
              </YStack>
            )}

            {/* Primary CTA — connect / switch / review / pending */}
            <Button
              testID="GoodReserveWidget-primary-cta"
              fullWidth
              height={54}
              borderRadius="$3"
              disabled={
                primaryCta.disabled ||
                switching ||
                (primaryCta.action === 'switchChain' && switchTarget === null)
              }
              onPress={async () => {
                if (primaryCta.action === 'connect') {
                  await actions.connect()
                  return
                }
                if (primaryCta.action === 'switchChain') {
                  if (switchTarget !== null) await actions.switchChain(switchTarget)
                  return
                }
                if (primaryCta.action === 'confirm') {
                  actions.openConfirm()
                }
              }}
            >
              {primaryCta.loading ? (
                <XStack gap="$2" alignItems="center">
                  <Spinner size="sm" color="$white" />
                  <ButtonText>{primaryCta.label}</ButtonText>
                </XStack>
              ) : (
                <ButtonText>{primaryCta.label}</ButtonText>
              )}
            </Button>

            {/* Before a hash exists the user is waiting on their wallet, which can
            look like a hang — say so explicitly. A swap needs two signatures
            when an approval is required, so name which one is pending. */}
            {state.status === 'approval_pending' && !state.approvalTxHash ? (
              <Text
                testID="GoodReserveWidget-sign-hint"
                fontSize={13}
                center
                color="$secondaryColor"
              >
                {`Approve ${state.tokenInSymbol} spending in your wallet`}
              </Text>
            ) : null}
            {state.status === 'approval_pending' && state.approvalTxHash ? (
              <YStack gap="$1" alignItems="center">
                <Text
                  testID="GoodReserveWidget-sign-hint"
                  fontSize={13}
                  center
                  color="$secondaryColor"
                >
                  Waiting for the approval to confirm and the new allowance to show up…
                </Text>
                <Anchor
                  href={explorerTxUrl(state.chainId, state.approvalTxHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Text
                    testID="GoodReserveWidget-approval-explorer-link"
                    fontSize={13}
                    color="$primary"
                  >
                    Approval submitted — view on explorer ↗
                  </Text>
                </Anchor>
              </YStack>
            ) : null}
            {state.status === 'swap_pending' && !state.txHash ? (
              <Text
                testID="GoodReserveWidget-sign-hint"
                fontSize={13}
                center
                color="$secondaryColor"
              >
                Confirm the swap in your wallet.
              </Text>
            ) : null}

            {/* Surface the submitted hash immediately during swap_pending so the
            user gets confirmation the tx was broadcast without waiting for receipt.
            Text must be wrapped in <Text> — bare strings break on React Native. */}
            {state.status === 'swap_pending' && state.txHash ? (
              <Anchor
                href={explorerTxUrl(state.chainId, state.txHash)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Text fontSize={13} color="$primary">
                  Transaction submitted — view on explorer ↗
                </Text>
              </Anchor>
            ) : null}

            {/* Settings / slippage icon button at the bottom of the card (Figma). */}
            <SettingsButton
              testID="GoodReserveWidget-settings"
              aria-disabled={swapBusy}
              onPress={swapBusy ? undefined : actions.openSlippage}
            >
              <Icon name="settings" size="sm" color="primary" />
            </SettingsButton>
          </SwapShell>

          {/* FAQ block — collapsible, two items (Figma). */}
          <ReserveSurface testID="GoodReserveWidget-faq" padding="$4">
            <CollapsibleSection title="FAQ">
              <YStack gap="$3">
                <YStack gap="$1">
                  <Text fontSize={14} fontWeight="500" color="$secondaryColor">
                    What is {stableSymbol}?
                  </Text>
                  <Text fontSize={16} fontWeight="400" color="$textColor">
                    A stablecoin used as reserve collateral on {network}.
                  </Text>
                </YStack>
                <YStack gap="$1">
                  <Text fontSize={14} fontWeight="500" color="$secondaryColor">
                    How does the reserve work?
                  </Text>
                  <Text fontSize={16} fontWeight="400" color="$textColor">
                    The GoodDollar Reserve is an automated market maker that prices G$ against the
                    reserve token, so you can buy or sell at any time.
                  </Text>
                </YStack>
              </YStack>
            </CollapsibleSection>
          </ReserveSurface>
        </>
      )}

      {/* Slippage selection as a bottom-sheet Drawer. */}
      <SlippageDrawer state={state} actions={actions} />

      {/* Confirmation as an anchored bottom-sheet Drawer (Figma). */}
      <ConfirmDrawer state={state} actions={actions} />
    </YStack>
  )
}
