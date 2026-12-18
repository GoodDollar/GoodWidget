import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GoodWidgetProvider, useWallet } from '@goodwidget/core'
import type { EIP1193Provider } from '@goodwidget/core'
import type { NextTaskContent, NextTaskDismissReason } from '@goodwidget/ui'
import {
  createComponent,
  Card,
  Heading,
  Text,
  Anchor,
  Button,
  ButtonFrame,
  ButtonText,
  TokenAmount,
  Spinner,
  Separator,
  NextTaskModal,
  NEXT_TASK_STATUS_LABEL,
  ToastContainer,
  createToast,
  updateToast,
  XStack,
  YStack,
  WidgetTabs,
  NewsStateUnavailable,
} from '@goodwidget/ui'
import { Newsfeed, isNewsfeedConfigValid } from '@goodwidget/newsfeed'
import type { NewsItemClickPayload } from '@goodwidget/newsfeed'
import { version } from '../package.json'
import { WidgetVersion } from '@goodwidget/ui'
import { SupportedChains } from '@goodsdks/citizen-sdk'
import { getChainDisplayName, useCitizenClaimAdapter } from './adapter'
import type {
  CitizenClaimWidgetProps,
  CitizenClaimWidgetSuccessDetail,
  CitizenClaimWidgetErrorDetail,
  CitizenClaimWidgetEnvironment,
  CitizenClaimTab,
  CitizenClaimWidgetClientFactory,
  CitizenClaimWidgetCustodialExecution,
} from './widgetRuntimeContract'
import type { NewsfeedAdapter, NewsfeedConfig } from '@goodwidget/newsfeed'

// ---------------------------------------------------------------------------
// Named styled components — these participate in the component sub-theme system.
// Integrators can override light_ClaimCard, dark_ClaimCard etc. in themeOverrides.
// ---------------------------------------------------------------------------

/** Primary card wrapping the claim amount and action button. */
const ClaimCard = createComponent(Card, {
  name: 'ClaimCard',
  extends: 'Card',
  borderRadius: '$4',
  padding: '$4',
})

/** Circular action button that mirrors the GoodWalletV2 claim button design. */
const ClaimActionButton = createComponent(ButtonFrame, {
  name: 'ClaimActionButton',
  extends: 'Button',
  width: 160,
  height: 160,
  borderRadius: 9999,
  backgroundColor: '$backgroundTransparent',
  borderWidth: 0,
  shadowOpacity: 0,
  overflow: 'visible' as const,
  position: 'relative' as const,
  paddingHorizontal: 0,
  hoverStyle: { backgroundColor: '$backgroundTransparent' },
  pressStyle: { backgroundColor: '$backgroundTransparent', opacity: 0.95 },
  focusStyle: { backgroundColor: '$backgroundTransparent', outlineStyle: 'none' },
})

/** Blurred halo glow layer behind the action ring. */
const ClaimActionGlow = createComponent(YStack, {
  name: 'ClaimActionGlow',
  position: 'absolute' as const,
  top: -16,
  right: -16,
  bottom: -16,
  left: -16,
  borderRadius: 9999,
  backgroundColor: '$primary',
  opacity: 0.45,
})

/** Solid ring forming the outer rim of the action button. */
const ClaimActionRing = createComponent(YStack, {
  name: 'ClaimActionRing',
  position: 'absolute' as const,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  borderRadius: 9999,
  backgroundColor: '$primary',
})

/** Dark inner circle inside the action ring. */
const ClaimActionInner = createComponent(YStack, {
  name: 'ClaimActionInner',
  position: 'absolute' as const,
  top: 2,
  right: 2,
  bottom: 2,
  left: 2,
  borderRadius: 9999,
  backgroundColor: '$backgroundDark',
})

/** Vertical container for the per-chain claim breakdown area. */
const ClaimChainBreakdown = createComponent(YStack, {
  name: 'ClaimChainBreakdown',
  alignItems: 'center' as const,
  gap: '$2',
})

/** Row wrapping all chain entries (allows wrapping on smaller widths). */
const ClaimChainList = createComponent(XStack, {
  name: 'ClaimChainList',
  flexWrap: 'wrap' as const,
  justifyContent: 'center' as const,
  alignItems: 'center' as const,
  columnGap: '$2',
  rowGap: '$1',
  paddingHorizontal: '$4',
})

/** Single chain entry: amount + chain label (+ separator rendered externally). */
const ClaimChainItem = createComponent(XStack, {
  name: 'ClaimChainItem',
  alignItems: 'center' as const,
  gap: '$1',
})

/** Footer wrapper for daily claim stats block. */
const ClaimDailyStats = createComponent(YStack, {
  name: 'ClaimDailyStats',
  alignItems: 'center' as const,
  gap: '$1',
  paddingTop: '$3',
})

/** Single centered stats row (matches GoodWalletV2 footer row behavior). */
const ClaimDailyStatsRow = createComponent(Text, {
  name: 'ClaimDailyStatsRow',
  width: '100%' as const,
  justifyContent: 'center' as const,
  alignItems: 'center' as const,
  gap: '$2',
  display: 'flex' as const,
})

function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    useGrouping: true,
    notation: 'compact',
  }).format(value)
}

// ---------------------------------------------------------------------------
// Countdown — shows HH:MM:SS until the next claimable period.
// ---------------------------------------------------------------------------
function Countdown({ nextClaim }: { nextClaim: Date }) {
  const getTimeLeft = () => Math.max(0, Math.floor((nextClaim.getTime() - Date.now()) / 1000))
  const [timeLeft, setTimeLeft] = useState(getTimeLeft)

  useEffect(() => {
    const id = setInterval(() => setTimeLeft(getTimeLeft()), 1000)
    return () => clearInterval(id)
    // getTimeLeft reads `nextClaim` only; intentionally excluded from deps.
  }, [nextClaim])

  const h = Math.floor(timeLeft / 3600)
    .toString()
    .padStart(2, '0')
  const m = Math.floor((timeLeft % 3600) / 60)
    .toString()
    .padStart(2, '0')
  const s = (timeLeft % 60).toString().padStart(2, '0')

  return <>{`${h}:${m}:${s}`}</>
}

// ---------------------------------------------------------------------------
// Inner component — must live inside GoodWidgetProvider so it can use useWallet.
// ---------------------------------------------------------------------------
interface CitizenClaimInnerProps {
  environment?: CitizenClaimWidgetEnvironment
  clientFactory?: CitizenClaimWidgetClientFactory
  claimExecution?: CitizenClaimWidgetCustodialExecution
  onClaimSuccess?: (detail: CitizenClaimWidgetSuccessDetail) => void
  onClaimError?: (detail: CitizenClaimWidgetErrorDetail) => void
  nextTaskContent?: NextTaskContent | null
  nextTaskResolveNavigation?: (ctaTarget: string) => void | Promise<void>
  onNextTaskShown?: (payload: { contentId?: string }) => void
  onNextTaskClicked?: (payload: { ctaTarget: string }) => void
  onNextTaskDismissed?: (payload: { reason: NextTaskDismissReason }) => void
}

function CitizenClaimInner({
  environment,
  clientFactory,
  claimExecution,
  onClaimSuccess,
  onClaimError,
  nextTaskContent,
  nextTaskResolveNavigation,
  onNextTaskShown,
  onNextTaskClicked,
  onNextTaskDismissed,
}: CitizenClaimInnerProps) {
  const { state, actions } = useCitizenClaimAdapter({
    environment,
    clientFactory,
    claimExecution,
  })
  // Opt-in follow-up recommendation, offered only after a successful claim.
  const [isNextTaskOpen, setIsNextTaskOpen] = useState(false)
  const {
    status,
    address,
    chainId,
    amount,
    primaryAction,
    primaryLabel,
    error,
    nextClaimTime,
    claimablesByChain,
    dailyStats,
  } = state

  const isPending = status === 'claiming' || status === 'loading' || status === 'connecting'
  const totalClaimableAmount = claimablesByChain.reduce(
    (sum, item) => sum + (Number.parseFloat(item.amount) || 0),
    0,
  )
  const displayAmount = claimablesByChain.length > 0 ? totalClaimableAmount.toFixed(2) : amount
  const chainNameById = useMemo(() => {
    const map = new Map<number, string>()
    for (const entry of claimablesByChain) {
      map.set(entry.chainId, getChainDisplayName(entry.chainId))
    }
    return map
  }, [claimablesByChain])

  /** Dispatch the primary action and surface callbacks for claim outcomes. */
  const handlePrimaryAction = useCallback(async () => {
    // Tracks which chain a 'switch_chain' attempt targeted, so a failure can
    // name that chain in the catch block below (the switch/case scope it's
    // set in doesn't otherwise survive into the shared catch).
    let switchChainTargetId: number | null = null
    try {
      switch (primaryAction) {
        case 'connect':
          await actions.connect()
          break
        case 'verify':
          await actions.startVerification()
          break
        case 'claim': {
          const claimPlan = [...claimablesByChain]
          if (claimPlan.length === 0) {
            const singleChainName = chainId ? getChainDisplayName(chainId) : 'active chain'
            const toastId = createToast({
              message: `Claiming on ${singleChainName} — sign transaction in your wallet`,
              status: 'pending',
              duration: 0,
            })

            // Tracked outside the try/catch so a Next Task failure can never be reported as a failed claim.
            let singleClaimSucceeded = false
            try {
              const receipt = await actions.claim(() =>
                updateToast(toastId, {
                  message: `Claiming on ${singleChainName} — waiting for blockchain confirmation`,
                  status: 'confirming',
                  duration: 0,
                }),
              )
              singleClaimSucceeded = true
              updateToast(toastId, {
                message: `Claim succeeded on ${singleChainName}`,
                status: 'success',
                duration: 3200,
              })
              onClaimSuccess?.({
                address: address!,
                chainId: chainId!,
                transactionHash: (receipt as { transactionHash?: string } | undefined)
                  ?.transactionHash,
              })
            } catch (singleClaimError: unknown) {
              updateToast(toastId, {
                message: `Claim failed on ${singleChainName}`,
                status: 'error',
                duration: 0,
              })
              onClaimError?.({
                address: address ?? null,
                chainId: chainId ?? null,
                message:
                  singleClaimError instanceof Error ? singleClaimError.message : 'Claim failed',
              })
            }
            if (singleClaimSucceeded && nextTaskContent) {
              setIsNextTaskOpen(true)
            }
            break
          }

          const toastByChain = new Map<number, string>()
          for (const claimEntry of claimPlan) {
            const entryChainName =
              chainNameById.get(claimEntry.chainId) ?? getChainDisplayName(claimEntry.chainId)
            toastByChain.set(
              claimEntry.chainId,
              createToast({
                message: `Claiming on ${entryChainName} — sign transaction in your wallet`,
                status: 'pending',
                duration: 0,
              }),
            )
          }

          const claimResults = await actions.claimAll(
            claimPlan.map((entry) => entry.chainId),
            (submittedChainId) => {
              const toastId = toastByChain.get(submittedChainId)
              if (!toastId) return
              const entryChainName =
                chainNameById.get(submittedChainId) ?? getChainDisplayName(submittedChainId)
              updateToast(toastId, {
                message: `Claiming on ${entryChainName} — waiting for blockchain confirmation`,
                status: 'confirming',
                duration: 0,
              })
            },
          )
          // The Next Task opens once for the whole batch below, not per claim — a claimAll
          // run spanning several chains is one task-completion event, not one per chain.
          let batchHadSuccessfulClaim = false

          for (const claimResult of claimResults) {
            const entryChainName =
              chainNameById.get(claimResult.chainId) ?? getChainDisplayName(claimResult.chainId)
            const toastId = toastByChain.get(claimResult.chainId)
            if (!toastId) continue

            try {
              if (claimResult.status === 'rejected') {
                throw claimResult.error
              }
              updateToast(toastId, {
                message: `Claim succeeded on ${entryChainName}`,
                status: 'success',
                duration: 3200,
              })
              onClaimSuccess?.({
                address: address!,
                chainId: claimResult.chainId,
                transactionHash: (claimResult.receipt as { transactionHash?: string } | undefined)
                  ?.transactionHash,
              })
              batchHadSuccessfulClaim = true
            } catch (multiClaimError: unknown) {
              updateToast(toastId, {
                message: `Claim failed on ${entryChainName}`,
                status: 'error',
                duration: 0,
              })
              onClaimError?.({
                address: address ?? null,
                chainId: claimResult.chainId,
                message:
                  multiClaimError instanceof Error ? multiClaimError.message : 'Claim failed',
              })
            }
          }

          try {
            await actions.refresh()
          } finally {
            // Opens even if refresh throws: the claims already succeeded. The throw
            // still propagates to the outer catch, which keeps its existing handling.
            if (batchHadSuccessfulClaim && nextTaskContent) {
              setIsNextTaskOpen(true)
            }
          }
          break
        }
        case 'refresh':
          await actions.refresh()
          break
        case 'switch_chain':
          // Prefer switching to a chain the wallet already has a claimable
          // balance on; when none is known yet, fall back to XDC, the
          // default supported chain.
          switchChainTargetId = claimablesByChain[0]?.chainId ?? SupportedChains.XDC
          await actions.switchChain?.(switchChainTargetId)
          break
      }
    } catch (err: unknown) {
      if (primaryAction === 'claim') {
        onClaimError?.({
          address: address ?? null,
          chainId: chainId ?? null,
          message: err instanceof Error ? err.message : 'Claim failed',
        })
      } else if (primaryAction === 'switch_chain') {
        // Previously swallowed entirely: a failed switch (unsupported chain
        // not yet added to the wallet, a raw provider error with no
        // integrator override to fall back to, etc.) produced no toast and
        // no onClaimError call, leaving the user with zero feedback that
        // nothing happened. Log the underlying error for debugging, but
        // surface a message naming the specific chain rather than the raw
        // wallet/provider error text.
        console.error('[CitizenClaimWidget] switchChain failed', err)
        const targetChainName = switchChainTargetId
          ? getChainDisplayName(switchChainTargetId)
          : 'the requested chain'
        const message = `Couldn't switch to ${targetChainName}. Please try again from your wallet.`
        createToast({ message, status: 'error', duration: 0 })
        onClaimError?.({
          address: address ?? null,
          chainId: switchChainTargetId,
          message,
        })
      }
    }
  }, [
    primaryAction,
    actions,
    clientFactory,
    claimExecution,
    address,
    chainId,
    chainNameById,
    claimablesByChain,
    nextTaskContent,
    onClaimSuccess,
    onClaimError,
  ])

  return (
    <YStack gap="$5" padding="$4">
      {status === 'not_whitelisted' && (
        <ClaimCard>
          <YStack gap="$4" padding="$6" alignItems="center" width="100%">
            <Heading level={3} textAlign="center">
              Whitelisting Required
            </Heading>
            <Text center secondary>
              Face verification is required before you can claim.
            </Text>
            <Button fullWidth onPress={actions.startVerification}>
              <ButtonText>Verify</ButtonText>
            </Button>
            <Text center flexDirection="row">
              We take your privacy seriously. We only store some particularities/relief data in our
              database, not the photo of your face itself.{' '}
            </Text>
            <Anchor href="https://www.facetec.com/#page-blk-security">Learn more</Anchor>
          </YStack>
        </ClaimCard>
      )}
      {/* ------------------------------------------------------------------ */}
      {/* Main claim card                                                      */}
      {/* ------------------------------------------------------------------ */}
      {status !== 'not_whitelisted' && (
        <ClaimCard>
          <YStack gap="$5" paddingVertical="$6">
            {/* Status content */}
            <YStack alignItems="center" gap="$4">
              {status === 'loading' && <Spinner size="lg" />}

              {status === 'not_connected' && (
                <>
                  <Text secondary>Connect your wallet to claim daily G$</Text>
                </>
              )}

              {status === 'unsupported_chain' && (
                <>
                  <Text secondary>
                    {chainId
                      ? `Claiming isn't available on ${getChainDisplayName(chainId)}. Switch network to continue.`
                      : 'Switch to a supported network to claim daily G$'}
                  </Text>
                </>
              )}

              {status !== 'unsupported_chain' &&
                (status === 'eligible' || status === 'claiming' || claimablesByChain.length > 0) && (
                <>
                  {/*
                    Declarative to claim status: an already_claimed wallet with
                    other chains still available must not read as "no claims
                    left" (the "Just a little longer" copy below is reserved for
                    when every chain has actually been claimed for the day).
                  */}
                  <Text secondary>
                    {status === 'already_claimed' && claimablesByChain.length === 1
                      ? `G$ Claim is still available on ${getChainDisplayName(claimablesByChain[0].chainId)}`
                      : status === 'already_claimed' && claimablesByChain.length > 1
                        ? 'G$ Claim is still available on other chains'
                        : 'Ready to claim'}
                  </Text>
                  {displayAmount && <TokenAmount token="G$" amount={displayAmount} size="xl" />}
                </>
              )}

              {status === 'success' && (
                <Text color="$success" fontWeight="700">
                  Claimed successfully! 🎉
                </Text>
              )}

              {status === 'already_claimed' && claimablesByChain.length === 0 && (
                <>
                  <Text secondary>Just a little longer…</Text>
                  <Text secondary>More G$ coming soon</Text>
                </>
              )}

              {status === 'error' && error && (
                <Text color="$error" center>
                  {error}
                </Text>
              )}
            </YStack>

            {status !== 'loading' && claimablesByChain.length > 0 && (
              <ClaimChainBreakdown>
                <ClaimChainList>
                  {claimablesByChain.map((entry, index) => (
                    <ClaimChainItem key={entry.chainId}>
                      <TokenAmount token="G$" amount={entry.amount} size="sm" variant="secondary" />
                      <Text secondary>{getChainDisplayName(entry.chainId)}</Text>
                      {index < claimablesByChain.length - 1 && (
                        <Text variant="caption" secondary>
                          ·
                        </Text>
                      )}
                    </ClaimChainItem>
                  ))}
                </ClaimChainList>
              </ClaimChainBreakdown>
            )}

            {/* Action button — shown whenever there is a meaningful primary action */}
            {primaryAction !== 'none' && (
              <YStack alignItems="center" gap="$4">
                <ClaimActionButton onPress={handlePrimaryAction} disabled={isPending}>
                  {/* Blurred glow halo matching GoodWalletV2 claim button */}
                  <ClaimActionGlow style={{ filter: 'blur(20px)' } as React.CSSProperties} />
                  <ClaimActionRing>
                    <ClaimActionInner />
                  </ClaimActionRing>
                  <YStack
                    position="absolute"
                    top={0}
                    right={0}
                    bottom={0}
                    left={0}
                    alignItems="center"
                    justifyContent="center"
                    zIndex={1}
                    pointerEvents="none"
                  >
                    {isPending ? (
                      <XStack gap="$2" alignItems="center">
                        <ButtonText color="$grey600">{primaryLabel}</ButtonText>
                        <Spinner size="sm" color="$grey600" />
                      </XStack>
                    ) : (
                      <ButtonText color="$primary">{primaryLabel}</ButtonText>
                    )}
                  </YStack>
                </ClaimActionButton>
              </YStack>
            )}
          </YStack>
        </ClaimCard>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Next-claim footer (already_claimed state)                            */}
      {/* ------------------------------------------------------------------ */}
      {status === 'already_claimed' && nextClaimTime && (
        <ClaimCard>
          <YStack gap="$2">
            <XStack justifyContent="space-between" alignItems="center">
              <Text variant="label">Next claim in</Text>
              <Text fontWeight="600">
                <Countdown nextClaim={nextClaimTime} />
              </Text>
            </XStack>
            <Separator marginVertical="$1" />
            <Text variant="caption" center secondary>
              Your UBI resets each day. Come back when the timer ends.
            </Text>
          </YStack>
        </ClaimCard>
      )}

      <ClaimDailyStats>
        <Text variant="caption" secondary>
          Today
        </Text>
        <ClaimDailyStatsRow variant="caption" center secondary>
          <Text color="$colorSoft">{formatCompactNumber(dailyStats.dailyNumberOfClaimers)}</Text>{' '}
          claimers received
          <TokenAmount
            amount={dailyStats.dailyClaimedAmount}
            token="G$"
            size="sm"
            variant="secondary"
            useAbbreviations
          />
        </ClaimDailyStatsRow>
      </ClaimDailyStats>
      <NextTaskModal
        open={isNextTaskOpen}
        content={nextTaskContent}
        onClose={() => setIsNextTaskOpen(false)}
        resolveNavigation={nextTaskResolveNavigation}
        onShown={onNextTaskShown}
        onClicked={onNextTaskClicked}
        onDismissed={onNextTaskDismissed}
        statusLabel={NEXT_TASK_STATUS_LABEL}
      />
    </YStack>
  )
}

// ---------------------------------------------------------------------------
// Shell — rendered inside GoodWidgetProvider so the network pill reflects the
// live wallet chain id from useWallet() (itself driven by chainIdOverride when
// the integrator supplies one) rather than a static prop fixed at mount.
// ---------------------------------------------------------------------------
/** Contains a failure inside the News tab so it can never take down the claim flow. */
class NewsTabBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <NewsStateUnavailable onRetry={() => this.setState({ failed: false })} />
    }
    return this.props.children
  }
}

interface CitizenClaimShellProps {
  /** Used only until the live wallet chain id resolves, or while disconnected. */
  fallbackChainId?: number
  environment: CitizenClaimWidgetEnvironment
  clientFactory?: CitizenClaimWidgetClientFactory
  claimExecution?: CitizenClaimWidgetCustodialExecution
  onClaimSuccess?: (detail: CitizenClaimWidgetSuccessDetail) => void
  onClaimError?: (detail: CitizenClaimWidgetErrorDetail) => void
  initialTab?: CitizenClaimTab
  nextTaskContent?: NextTaskContent | null
  nextTaskResolveNavigation?: (ctaTarget: string) => void | Promise<void>
  onNextTaskShown?: (payload: { contentId?: string }) => void
  onNextTaskClicked?: (payload: { ctaTarget: string }) => void
  onNextTaskDismissed?: (payload: { reason: NextTaskDismissReason }) => void
  newsFeed?: NewsfeedConfig | NewsfeedAdapter
  onNewsItemClicked?: (payload: NewsItemClickPayload) => void
}

function CitizenClaimShell({
  fallbackChainId,
  environment,
  clientFactory,
  claimExecution,
  onClaimSuccess,
  onClaimError,
  initialTab,
  nextTaskContent,
  nextTaskResolveNavigation,
  onNextTaskShown,
  onNextTaskClicked,
  onNextTaskDismissed,
  newsFeed,
  onNewsItemClicked,
}: CitizenClaimShellProps) {
  const { chainId } = useWallet()
  const newsEnabled = isNewsfeedConfigValid(newsFeed)
  const warnedInvalidNewsFeed = useRef(false)
  useEffect(() => {
    const isEmpty = newsFeed === undefined || newsFeed === null || (newsFeed as unknown) === ''
    if (!newsEnabled && !isEmpty && !warnedInvalidNewsFeed.current) {
      warnedInvalidNewsFeed.current = true
      console.warn(
        '[CitizenClaimWidget] newsFeed is invalid, so the News tab is hidden. Pass { feedUrl: "https://..." } or an adapter with a sourceId and load().',
      )
    }
  }, [newsEnabled, newsFeed])
  // Initial tab only — not synced after mount, matching existing internal-state pattern.
  const [selectedTab, setActiveTab] = useState<CitizenClaimTab>(initialTab ?? 'claim')
  const activeTab: CitizenClaimTab =
    selectedTab === 'news-feed' && !newsEnabled ? 'claim' : selectedTab
  const tabs = [
    { id: 'claim', label: 'Claim' },
    { id: 'invite-rewards', label: 'Invite Rewards' },
    ...(newsEnabled ? [{ id: 'news-feed', label: 'News' }] : []),
  ]

  return (
    <>
      <WidgetTabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(tabId: string) => setActiveTab(tabId as CitizenClaimTab)}
        chainId={chainId ?? fallbackChainId ?? SupportedChains.XDC}
      />
      {activeTab === 'claim' ? (
        <>
          <CitizenClaimInner
            environment={environment}
            clientFactory={clientFactory}
            claimExecution={claimExecution}
            onClaimSuccess={onClaimSuccess}
            onClaimError={onClaimError}
            nextTaskContent={nextTaskContent}
            nextTaskResolveNavigation={nextTaskResolveNavigation}
            onNextTaskShown={onNextTaskShown}
            onNextTaskClicked={onNextTaskClicked}
            onNextTaskDismissed={onNextTaskDismissed}
          />
          <ToastContainer />
        </>
      ) : activeTab === 'news-feed' && newsFeed ? (
        <YStack width="100%" paddingHorizontal="$4">
          <NewsTabBoundary>
            <Newsfeed source={newsFeed} onItemClick={onNewsItemClicked} />
          </NewsTabBoundary>
        </YStack>
      ) : (
        <Card width="100%">
          <YStack alignItems="center" justifyContent="center" minHeight={320}>
            <Text variant="body">Widget coming soon</Text>
          </YStack>
        </Card>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------
/**
 * CitizenClaimWidget — real SDK-backed GoodDollar UBI claim flow.
 *
 * Aligned to GoodWalletV2 claim behavior and the claim-widget-theme-demo visual baseline.
 *
 * Usage as a React component:
 *   <CitizenClaimWidget provider={eip1193Provider} />
 *
 * Also available as a Web Component via the `element` or `register` entry points.
 *
 * Provider-first runtime path:
 *   host provider → GoodWidgetProvider → citizen-claim adapter → citizen-sdk
 */
export function CitizenClaimWidget({
  provider,
  environment = 'production',
  chainId,
  clientFactory,
  claimExecution,
  themeOverrides,
  config,
  defaultTheme = 'dark',
  onClaimSuccess,
  onClaimError,
  initialTab,
  nextTaskContent,
  nextTaskResolveNavigation,
  onNextTaskShown,
  onNextTaskClicked,
  onNextTaskDismissed,
  newsFeed,
  onNewsItemClicked,
  addressOverride,
  chainIdOverride,
  connectOverride,
  switchChainOverride,
  availableChainIdsOverride,
}: CitizenClaimWidgetProps) {
  return (
    <GoodWidgetProvider
      provider={provider as EIP1193Provider | undefined}
      config={config}
      themeOverrides={themeOverrides}
      defaultTheme={defaultTheme}
      addressOverride={addressOverride}
      chainIdOverride={chainIdOverride}
      connectOverride={connectOverride}
      switchChainOverride={switchChainOverride}
      availableChainIdsOverride={availableChainIdsOverride}
    >
      <CitizenClaimShell
        fallbackChainId={chainId}
        environment={environment}
        clientFactory={clientFactory}
        claimExecution={claimExecution}
        onClaimSuccess={onClaimSuccess}
        onClaimError={onClaimError}
        initialTab={initialTab}
        nextTaskContent={nextTaskContent}
        nextTaskResolveNavigation={nextTaskResolveNavigation}
        onNextTaskShown={onNextTaskShown}
        onNextTaskClicked={onNextTaskClicked}
        onNextTaskDismissed={onNextTaskDismissed}
        newsFeed={newsFeed}
        onNewsItemClicked={onNewsItemClicked}
      />
      <WidgetVersion name="Citizen Claim" version={version} />
    </GoodWidgetProvider>
  )
}
