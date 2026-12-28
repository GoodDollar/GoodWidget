import { Text, YStack } from '@goodwidget/ui'
import type { ReserveAllowanceView } from './widgetRuntimeContract'
import { formatTokenAmount } from './amount'

// Note under the allowance rows, per allowance status.
const ALLOWANCE_STATUS_NOTES: Record<ReserveAllowanceView['status'], string> = {
  sufficient: 'The approved amount covers this swap.',
  insufficient: 'The approved amount is too low. An approval will be requested before the swap.',
  unknown: 'The approved amount could not be read. An approval will be requested before the swap.',
}

// Shows what the broker is currently allowed to spend versus what the swap needs.
// `allowance` is null while the read is still running.
export function AllowanceSummary({
  allowance,
  testID,
}: {
  allowance: ReserveAllowanceView | null
  testID: string
}) {
  if (!allowance) {
    return (
      <Text testID={testID} fontSize={12} color="$secondaryColor">
        Checking approved allowance…
      </Text>
    )
  }

  const currentLabel =
    allowance.current === null || allowance.current === 'Unlimited'
      ? (allowance.current ?? 'Unavailable')
      : `${formatTokenAmount(allowance.current)} ${allowance.symbol}`

  return (
    <YStack testID={testID} gap="$1">
      <Text fontSize={12} color="$secondaryColor">
        Approved allowance:{' '}
        <Text fontWeight="600" color="$textColor">
          {currentLabel}
        </Text>
      </Text>
      <Text fontSize={12} color="$secondaryColor">
        Needed for this swap:{' '}
        <Text fontWeight="600" color="$textColor">
          {formatTokenAmount(allowance.required)} {allowance.symbol}
        </Text>
      </Text>
      <Text
        fontSize={12}
        color={allowance.status === 'sufficient' ? '$secondaryColor' : '$warning'}
      >
        {ALLOWANCE_STATUS_NOTES[allowance.status]}
      </Text>
    </YStack>
  )
}
