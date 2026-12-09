import React from 'react'
import type { ReactNode } from 'react'
import { styled, Stack, Text as TamaguiText, Theme, useTheme } from 'tamagui'
import { createComponent } from '../createComponent'

/**
 * ButtonFrame — the styled base for all Button variants.
 *
 * Named 'Button' so Tamagui resolves the light_Button / dark_Button
 * component sub-themes automatically.
 *
 * Design values come from the active theme and token scales — no
 * hardcoded hex colors here. The preset drives all visual changes.
 *
 * Variant inventory:
 *   variant  → primary | secondary | outline | ghost | pill | text | list
 *   size     → sm | md | lg (standard interactive sizes)
 *   iconSize → sm | md | lg | larger  (for icon-only buttons)
 *   disabled → true
 *   fullWidth → true
 *
 * Default radius uses $full (pill) to match GoodWalletV2 brand language.
 * Override per-instance with explicit borderRadius prop if needed.
 */
const transparentInteractionStyles = {
  hoverStyle: { opacity: 0.8, backgroundColor: '$backgroundTransparent' },
  pressStyle: { opacity: 0.6, backgroundColor: '$backgroundTransparent' },
  // Keep the focus ring from ButtonFrame without filling the background.
  focusStyle: { backgroundColor: '$backgroundTransparent' },
} as const

export const ButtonFrame = createComponent(Stack, {
  name: 'Button',
  tag: 'button',
  role: 'button',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '$background',
  // GoodWalletV2 brand: solid buttons use pill radius by default
  borderRadius: '$full',
  paddingHorizontal: '$4',
  height: '$10',
  gap: '$2',
  cursor: 'pointer',
  borderWidth: 0,

  hoverStyle: {
    backgroundColor: '$backgroundHover',
  },
  pressStyle: {
    backgroundColor: '$backgroundPress',
    opacity: 0.9,
  },
  focusStyle: {
    backgroundColor: '$backgroundFocus',
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '$borderColorFocus',
  },

  variants: {
    variant: {
      // Solid filled — driven by light_Button / dark_Button component theme.
      // Inherits the $full pill radius from ButtonFrame default.
      primary: {},
      // Transparent with border — inherits $full pill radius for brand consistency.
      secondary: {
        backgroundColor: '$backgroundTransparent',
        borderWidth: 1,
        borderColor: '$borderColor',
        ...transparentInteractionStyles,
      },
      // Transparent with colored border — inherits $full pill radius.
      outline: {
        backgroundColor: '$backgroundTransparent',
        borderWidth: 1,
        borderColor: '$borderColor',
        ...transparentInteractionStyles,
      },
      // Transparent, no border — inherits $full pill radius; hover changes opacity only.
      ghost: {
        backgroundColor: '$backgroundTransparent',
        ...transparentInteractionStyles,
      },
      // Badge/chip style — explicit $full radius, muted bg, colored text
      pill: {
        height: 35,
        borderRadius: '$full',
        paddingHorizontal: '$3',
        backgroundColor: '$backgroundPress',
        borderWidth: 0,
        gap: '$1',
      },
      // Full-width text link — no bg change on hover; no visible radius needed.
      text: {
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: 0,
        paddingHorizontal: 0,
        height: 'auto',
        hoverStyle: { opacity: 0.7, backgroundColor: '$backgroundTransparent' },
        pressStyle: { opacity: 0.5, backgroundColor: '$backgroundTransparent' },
        // Keep the focus ring but never fill — a solid focus bg reads as a button.
        focusStyle: { backgroundColor: '$backgroundTransparent' },
      },
      // Icon + label row — smaller $2 radius for a rectangular row appearance.
      list: {
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: '$2',
        justifyContent: 'flex-start',
        width: '100%',
        minHeight: 42,
        paddingHorizontal: '$3',
        gap: '$3',
        ...transparentInteractionStyles,
      },
    },

    // Standard interactive sizes
    size: {
      sm: { height: '$8', paddingHorizontal: '$3', gap: '$1' },
      md: { height: '$10', paddingHorizontal: '$4', gap: '$2' },
      lg: { height: '$11', paddingHorizontal: '$5', gap: '$2' },
    },

    // Icon-only sizes (transparent bg, square, no padding)
    iconSize: {
      sm: {
        width: '$iconXs',
        height: '$iconXs',
        padding: 0,
        paddingHorizontal: 0,
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: '$2',
      },
      md: {
        width: '$iconSm',
        height: '$iconSm',
        padding: 0,
        paddingHorizontal: 0,
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: '$2',
      },
      lg: {
        width: '$iconMd',
        height: '$iconMd',
        padding: 0,
        paddingHorizontal: 0,
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: '$2',
      },
      larger: {
        width: '$iconLg',
        height: '$iconLg',
        padding: 0,
        paddingHorizontal: 0,
        backgroundColor: '$backgroundTransparent',
        borderWidth: 0,
        borderRadius: '$2',
      },
    },

    disabled: {
      true: { opacity: 0.5, cursor: 'not-allowed', pointerEvents: 'none' },
    },
    fullWidth: {
      true: { width: '100%' },
    },
  } as const,

  defaultVariants: {
    variant: 'primary',
    size: 'md',
  },
})

const AmbientLabelColorContext = React.createContext<string | undefined>(undefined)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function withAmbientButtonColor(StyledLabel: any, displayName: string): any {
  const component =
    typeof StyledLabel.styleable === 'function'
      ? StyledLabel.styleable(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ({ color, ...props }: Record<string, any>, ref: React.Ref<unknown>) => {
            const ambientColor = React.useContext(AmbientLabelColorContext)
            return <StyledLabel ref={ref} color={color ?? ambientColor} {...props} />
          },
        )
      : React.forwardRef<unknown, Record<string, unknown>>(
          function LabelWithAmbientColor({ color, ...props }, ref) {
            const ambientColor = React.useContext(AmbientLabelColorContext)
            return <StyledLabel ref={ref} color={color ?? ambientColor} {...props} />
          },
        )
  component.displayName = displayName
  return component
}

const StyledButtonText = styled(TamaguiText, {
  name: 'ButtonText',
  fontFamily: '$body',
  fontSize: '$3',
  fontWeight: '600',
  color: '$color',
  userSelect: 'none',

  variants: {
    variant: {
      primary: { color: '$color' },
      secondary: { color: '$color' },
      outline: { color: '$color' },
      ghost: { color: '$color' },
      pill: { color: '$color' },
      text: { color: '$color' },
      list: { color: '$color' },
    },
  } as const,
})

export const ButtonText = withAmbientButtonColor(StyledButtonText, 'ButtonText')

/** Pill label text — uppercase 11px, tracking wide */
const StyledPillText = styled(TamaguiText, {
  name: 'PillText',
  fontFamily: '$body',
  fontSize: 11,
  fontWeight: '600',
  letterSpacing: 0.5,
  textTransform: 'uppercase',
  color: '$color',
  userSelect: 'none',
})

export const PillText = withAmbientButtonColor(StyledPillText, 'PillText')

export interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'pill' | 'text' | 'list'
  size?: 'sm' | 'md' | 'lg'
  iconSize?: 'sm' | 'md' | 'lg' | 'larger'
  disabled?: boolean
  fullWidth?: boolean
  onPress?: () => void
  children?: ReactNode
  [key: string]: unknown
}

/**
 * The light_Button / dark_Button component theme sets `color: white` for
 * primary and filled pill buttons rendered on colored backgrounds. Transparent
 * non-primary variants (secondary, outline, ghost, text, list) keep the single
 * `ButtonFrame` (`name: 'Button'`) so DOM identity, focus, `.is_Button`,
 * and `light_Button`/`dark_Button` frame overrides are preserved, while
 * ambient children (without an explicit `theme` prop) receive the enclosing
 * readable text color via context + `Theme reset`.
 */
export function Button({ variant = 'primary', children, ...props }: ButtonProps) {
  const ambientTheme = useTheme()
  const useAmbientChildren =
    variant !== 'primary' && variant !== 'pill' && props.theme === undefined
  const ambientColor =
    useAmbientChildren &&
    ambientTheme?.color &&
    typeof ambientTheme.color === 'object' &&
    'val' in ambientTheme.color
      ? String(ambientTheme.color.val)
      : undefined

  return (
    <ButtonFrame variant={variant} {...props}>
      {useAmbientChildren ? (
        <AmbientLabelColorContext.Provider value={ambientColor}>
          <Theme reset>{children}</Theme>
        </AmbientLabelColorContext.Provider>
      ) : (
        children
      )}
    </ButtonFrame>
  )
}
