import React from 'react'
import { SkeletonBlock, Text, XStack, YStack } from '@goodwidget/ui'
import { ActionButton, StateCard } from './shared'

export function GovConnect({ onConnect, busy }: { onConnect: () => void; busy: boolean }) {
  return (
    <StateCard
      testId="gov-connect"
      icon="wallet"
      title="Connect your wallet"
      description="Connect a wallet to see your G$ stake and GOOD rewards on Fuse."
      action={
        <ActionButton
          label={busy ? 'Connecting…' : 'Connect wallet'}
          onPress={onConnect}
          disabled={busy}
          testId="gov-connect-button"
        />
      }
    />
  )
}

export function GovHostWaiting() {
  return (
    <StateCard
      testId="gov-host-waiting"
      icon="wallet"
      title="Waiting for your wallet"
      description="Your wallet has not shared an account yet. Your stake will show here as soon as it does."
    />
  )
}

export function GovWrongNetwork({
  onSwitch,
  busy,
  error,
}: {
  onSwitch: () => void
  busy: boolean
  error: string | null
}) {
  return (
    <StateCard
      testId="gov-wrong-network"
      icon="alert-triangle"
      tone="warning"
      title="Wrong network"
      description="Switch to Fuse to see and manage your stake. No actions are available on this network."
      action={
        <YStack alignItems="center" gap="$2">
          <ActionButton
            label={busy ? 'Switching…' : 'Switch to Fuse'}
            onPress={onSwitch}
            disabled={busy}
            testId="gov-switch-network"
          />
          {error ? (
            <Text
              fontSize="$1"
              color="$error"
              textAlign="center"
              role="alert"
              data-testid="gov-switch-error"
            >
              {error}
            </Text>
          ) : null}
        </YStack>
      }
    />
  )
}

export function GovReadError({ onRetry }: { onRetry: () => void }) {
  return (
    <StateCard
      testId="gov-read-error"
      icon="alert-circle"
      tone="error"
      title="Couldn't load your stake"
      description="We couldn't read your position from Fuse, so no numbers are shown. Try again."
      action={
        <ActionButton
          label="Try again"
          variant="secondary"
          onPress={onRetry}
          testId="gov-read-retry"
        />
      }
    />
  )
}

export function GovEmpty({ onStake }: { onStake?: () => void }) {
  return (
    <StateCard
      testId="gov-empty"
      icon="info"
      title="No staking position"
      description="This wallet has no stake on Fuse."
      action={
        onStake ? (
          <ActionButton label="Stake G$" onPress={onStake} testId="gov-stake-open" />
        ) : undefined
      }
    />
  )
}

const cardProps = {
  backgroundColor: '$background',
  borderColor: '$borderColor',
  borderWidth: 1,
  borderRadius: '$3',
  padding: '$4',
  gap: '$3',
  alignSelf: 'stretch',
} as const

export function GovLoadingSummary() {
  return (
    <YStack {...cardProps} data-testid="gov-loading-summary" aria-busy={true}>
      <XStack justifyContent="space-between" alignItems="center">
        <SkeletonBlock width={110} height={14} />
        <SkeletonBlock width={80} height={18} />
      </XStack>
      <YStack height={1} backgroundColor="$borderColor" alignSelf="stretch" />
      <XStack justifyContent="space-between" alignItems="center">
        <SkeletonBlock width={120} height={14} />
        <SkeletonBlock width={80} height={18} />
      </XStack>
    </YStack>
  )
}

export function GovLoadingStake() {
  return (
    <YStack {...cardProps} data-testid="gov-loading-stake" aria-busy={true}>
      <YStack gap="$1">
        <SkeletonBlock width={160} height={20} />
        <SkeletonBlock width={120} height={14} />
      </YStack>
      <XStack justifyContent="space-between" alignItems="center">
        <SkeletonBlock width={110} height={14} />
        <SkeletonBlock width={80} height={18} />
      </XStack>
      <XStack justifyContent="space-between" alignItems="center">
        <SkeletonBlock width={130} height={14} />
        <SkeletonBlock width={80} height={18} />
      </XStack>
      <XStack gap="$2" alignSelf="stretch">
        <SkeletonBlock width={100} height={48} borderRadius={9999} />
        <SkeletonBlock width={120} height={48} borderRadius={9999} />
      </XStack>
      <Text fontSize="$1" tone="secondary">
        Loading your stake from Fuse…
      </Text>
    </YStack>
  )
}
