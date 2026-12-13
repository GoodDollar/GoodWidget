import React from 'react'
import { Button, ButtonText } from '@goodwidget/ui'

const QUIET_FILL = { backgroundColor: '$backgroundTransparent', borderColor: '$primary' }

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
      hoverStyle={QUIET_FILL}
      pressStyle={{ ...QUIET_FILL, opacity: 0.7 }}
      focusStyle={QUIET_FILL}
      {...props}
    >
      <ButtonText color="$primary">{label}</ButtonText>
    </Button>
  )
}
