import React from 'react'
import { Button, ButtonText } from '@goodwidget/ui'

const TINTED_FILL = { backgroundColor: '$infoMuted', borderColor: '$primary' }
const RESTING_FILL = { backgroundColor: '$backgroundTransparent', borderColor: '$primary' }

interface SecondaryButtonProps {
  label: string
  onPress: () => void
  disabled?: boolean
  fullWidth?: boolean
  flex?: number
}

export function SecondaryButton({ label, ...props }: SecondaryButtonProps) {
  return (
    <Button
      variant="secondary"
      hoverStyle={TINTED_FILL}
      pressStyle={{ ...TINTED_FILL, opacity: 0.8 }}
      focusStyle={RESTING_FILL}
      {...props}
    >
      <ButtonText color="$primary">{label}</ButtonText>
    </Button>
  )
}
