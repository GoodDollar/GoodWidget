import React from 'react'
import type { ReactNode } from 'react'
import { Anchor, Button, ButtonText, Icon, Text, TokenAmount, XStack, YStack } from '@goodwidget/ui'
import type { IconName } from '@goodwidget/ui'
import { explorerTxUrl } from '../constants.ts'

export function AmountRow({
  label,
  amount,
  token,
  testId,
}: {
  label: string
  amount: string
  token: string
  testId?: string
}) {
  return (
    <XStack
      alignSelf="stretch"
      alignItems="center"
      justifyContent="space-between"
      gap="$2"
      data-testid={testId}
    >
      <Text fontSize="$2" tone="secondary">
        {label}
      </Text>
      <TokenAmount amount={0} formattedAmount={amount} token={token} size="sm" />
    </XStack>
  )
}

export function TextRow({
  label,
  value,
  testId,
}: {
  label: string
  value: string
  testId?: string
}) {
  return (
    <XStack
      alignSelf="stretch"
      alignItems="center"
      justifyContent="space-between"
      gap="$2"
      data-testid={testId}
    >
      <Text fontSize="$2" tone="secondary">
        {label}
      </Text>
      <Text fontSize="$2" fontWeight="500" textAlign="right">
        {value}
      </Text>
    </XStack>
  )
}

export function ExplorerLink({ hash, fontSize = '$1' }: { hash: string; fontSize?: '$1' | '$2' }) {
  return (
    <Anchor href={explorerTxUrl(hash)} style={{ fontSize: fontSize === '$1' ? 12 : 14 }}>
      View on explorer
    </Anchor>
  )
}

export function IconBubble({ icon, tone }: { icon: IconName; tone: 'info' | 'warning' | 'error' }) {
  const background =
    tone === 'warning' ? '$warningMuted' : tone === 'error' ? '$errorMuted' : '$infoMuted'
  return (
    <XStack
      backgroundColor={background}
      borderRadius="$full"
      width={56}
      height={56}
      alignItems="center"
      justifyContent="center"
    >
      <Icon name={icon} size="md" color="text" />
    </XStack>
  )
}

export function StateCard({
  icon,
  tone = 'info',
  title,
  description,
  action,
  testId,
}: {
  icon: IconName
  tone?: 'info' | 'warning' | 'error'
  title: string
  description: string
  action?: ReactNode
  testId?: string
}) {
  return (
    <YStack
      alignItems="center"
      gap="$3"
      padding="$6"
      backgroundColor="$background"
      borderColor="$borderColor"
      borderWidth={1}
      borderRadius="$3"
      alignSelf="stretch"
      data-testid={testId}
    >
      <IconBubble icon={icon} tone={tone} />
      <Text fontSize="$4" fontWeight="600" textAlign="center">
        {title}
      </Text>
      <Text fontSize="$2" tone="secondary" textAlign="center">
        {description}
      </Text>
      {action}
    </YStack>
  )
}

/** Label for transparent buttons: the Button sub-theme makes ButtonText/Text white, unreadable on a light surface. */
export function SecondaryLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text bold fontSize="$3" color="$primary">
      {children}
    </Text>
  )
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  testId,
  disabled,
  alignSelf,
  flex,
}: {
  label: string
  onPress: () => void
  variant?: 'primary' | 'secondary'
  testId?: string
  disabled?: boolean
  alignSelf?: 'stretch'
  flex?: number
}) {
  return (
    <Button
      variant={variant}
      size="sm"
      onPress={onPress}
      disabled={disabled}
      data-testid={testId}
      alignSelf={alignSelf}
      flex={flex}
    >
      {variant === 'primary' ? (
        <ButtonText>{label}</ButtonText>
      ) : (
        <SecondaryLabel>{label}</SecondaryLabel>
      )}
    </Button>
  )
}

export function InlineMessage({
  tone,
  message,
  hash,
  testId,
  onDismiss,
}: {
  tone: 'success' | 'error' | 'warning'
  message: string
  hash?: string | null
  testId?: string
  onDismiss?: () => void
}) {
  const background =
    tone === 'success' ? '$successMuted' : tone === 'error' ? '$errorMuted' : '$warningMuted'
  const icon: IconName =
    tone === 'success' ? 'check' : tone === 'error' ? 'alert-circle' : 'alert-triangle'
  return (
    <XStack
      alignSelf="stretch"
      alignItems="flex-start"
      gap="$2"
      padding="$3"
      borderRadius="$3"
      backgroundColor={background}
      data-testid={testId}
      role="status"
    >
      <Icon
        name={icon}
        size="sm"
        color={tone === 'success' ? 'success' : tone === 'error' ? 'error' : 'warning'}
      />
      <YStack flex={1} gap="$1" minWidth={0}>
        <Text fontSize="$2" fontWeight="600">
          {message}
        </Text>
        {hash ? <ExplorerLink hash={hash} fontSize="$2" /> : null}
      </YStack>
      {onDismiss ? (
        <Button variant="ghost" iconSize="sm" onPress={onDismiss} aria-label="Dismiss message">
          <Icon name="x" size="xs" />
        </Button>
      ) : null}
    </XStack>
  )
}
