import React, { useCallback, useState } from 'react'
import Svg, { Path } from 'react-native-svg'
import { Image, isWeb, Stack, Text as TamaguiText, XStack, YStack } from 'tamagui'
import lockupSource from '../assets/solid/gooddollar-x-solid-lockup.png'
import { Anchor } from './Anchor'
import { Button, ButtonFrame, ButtonText } from './Button'
import { SolidCardArt } from './SolidCardArt'
import { SolidCardStats } from './SolidCardStats'
import { Text } from './Text'

export const SOLID_AD_CTA_URL = 'https://app.solid.xyz/invite/GOODDOLLAR'
export const SOLID_AD_CTA_LABEL = 'Get your free card'

const LOCKUP_WIDTH = 244
const LOCKUP_HEIGHT = 33
const PANEL_BACKGROUND = '#050505'
const SOLID_GREEN = '#95F27F'
const SOLID_GOLD = '#E8C468'
const WHITE_SOFT = 'rgba(255, 255, 255, 0.85)'
const CLOSE_BACKGROUND = 'rgba(255, 255, 255, 0.14)'

// Decorative confetti. The pieces sit in the side margins beside the offer copy and chips (offsets are px from the
// panel edge, y is px from the panel top), never under the text, the lockup or the card art. Positions are approximated:
// the design export has no offsets.
const CONFETTI = [
  { side: 'left', offset: 12, y: 52, size: 8, shape: 'square', color: SOLID_GREEN, rotate: 20 },
  { side: 'right', offset: 14, y: 58, size: 6, shape: 'dot', color: SOLID_GOLD, rotate: 0 },
  { side: 'left', offset: 38, y: 78, size: 12, shape: 'bar', color: SOLID_GREEN, rotate: -35 },
  { side: 'right', offset: 38, y: 86, size: 7, shape: 'square', color: '#FFFFFF', rotate: 45 },
  { side: 'left', offset: 14, y: 104, size: 6, shape: 'dot', color: SOLID_GREEN, rotate: 0 },
  { side: 'right', offset: 12, y: 112, size: 12, shape: 'bar', color: SOLID_GOLD, rotate: 30 },
  { side: 'left', offset: 40, y: 128, size: 8, shape: 'square', color: SOLID_GOLD, rotate: -15 },
  { side: 'right', offset: 36, y: 138, size: 6, shape: 'dot', color: '#FFFFFF', rotate: 0 },
  { side: 'left', offset: 16, y: 152, size: 12, shape: 'bar', color: SOLID_GREEN, rotate: 60 },
  { side: 'right', offset: 16, y: 164, size: 8, shape: 'square', color: SOLID_GREEN, rotate: 10 },
  { side: 'left', offset: 30, y: 172, size: 6, shape: 'dot', color: SOLID_GOLD, rotate: 0 },
  { side: 'right', offset: 24, y: 186, size: 12, shape: 'bar', color: SOLID_GOLD, rotate: -50 },
  { side: 'left', offset: 12, y: 200, size: 7, shape: 'square', color: '#FFFFFF', rotate: 30 },
  { side: 'right', offset: 12, y: 214, size: 6, shape: 'dot', color: SOLID_GREEN, rotate: 0 },
  { side: 'left', offset: 22, y: 224, size: 8, shape: 'square', color: SOLID_GOLD, rotate: -25 },
  { side: 'right', offset: 20, y: 232, size: 12, shape: 'bar', color: SOLID_GREEN, rotate: 40 },
  { side: 'left', offset: 14, y: 240, size: 6, shape: 'dot', color: '#FFFFFF', rotate: 0 },
  { side: 'right', offset: 16, y: 248, size: 6, shape: 'dot', color: SOLID_GOLD, rotate: 0 },
  { side: 'left', offset: 24, y: 254, size: 7, shape: 'square', color: SOLID_GREEN, rotate: 55 },
  { side: 'right', offset: 22, y: 258, size: 12, shape: 'bar', color: '#FFFFFF', rotate: -20 },
] as const

async function openNativeLink(url: string) {
  const { Linking } = await import('react-native')
  await Linking.openURL(url)
}

function invokeHostCallback(callback: (() => void) | undefined) {
  if (!callback) return
  try {
    callback()
  } catch (error) {
    console.warn('[SolidAdPanel] A host callback threw; the error was contained.', error)
  }
}

function Confetti() {
  return (
    <Stack
      position="absolute"
      top={0}
      left={0}
      right={0}
      height={368}
      pointerEvents="none"
      aria-hidden
      data-testid="SolidAdPanel-confetti"
    >
      {CONFETTI.map((piece, index) => (
        <Stack
          key={index}
          position="absolute"
          {...(piece.side === 'left' ? { left: piece.offset } : { right: piece.offset })}
          top={piece.y}
          width={piece.shape === 'bar' ? piece.size : piece.size}
          height={piece.shape === 'bar' ? 3 : piece.size}
          borderRadius={piece.shape === 'dot' ? 9999 : 1}
          backgroundColor={piece.color}
          opacity={0.9}
          rotate={`${piece.rotate}deg`}
        />
      ))}
    </Stack>
  )
}

export interface SolidAdPanelProps {
  /** Called when the close (x) is activated. The panel never hides itself; the host decides. */
  onClose: () => void
  /** Called when the CTA is activated, before the invite link opens. The link opens whether or not it is given. */
  onCtaClick?: () => void
}

/**
 * The "Solid New Year" ad: a panel with offer copy, card art and stats, plus the CTA and fine print below it.
 * The panel keeps literal brand colours (#050505, #95F27F, #E8C468) in both themes; the CTA and fine print
 * follow the active theme. It does not decide where it is shown, when it is dismissed or what is tracked.
 */
export function SolidAdPanel({ onClose, onCtaClick }: SolidAdPanelProps) {
  const [ctaFocused, setCtaFocused] = useState(false)
  const handleClose = useCallback(() => invokeHostCallback(onClose), [onClose])

  // On web the Anchor opens the link itself (new tab, noopener); this only reports the press.
  const handleAnchorPress = useCallback(() => invokeHostCallback(onCtaClick), [onCtaClick])

  const handleNativePress = useCallback(async () => {
    invokeHostCallback(onCtaClick)
    try {
      await openNativeLink(SOLID_AD_CTA_URL)
    } catch (error) {
      console.warn('[SolidAdPanel] Could not open the Solid invite link.', error)
    }
  }, [onCtaClick])

  return (
    <YStack alignSelf="stretch" gap="$3" data-testid="SolidAdPanel">
      <YStack
        position="relative"
        alignSelf="stretch"
        alignItems="center"
        overflow="hidden"
        borderRadius="$4"
        borderWidth={1}
        borderColor="$borderColor"
        backgroundColor={PANEL_BACKGROUND}
        style={{
          // Placeholder background art: official GoodDollar x Solid artwork is still to be supplied.
          backgroundImage:
            'radial-gradient(ellipse 80% 40% at 50% 0%, rgba(149, 242, 127, 0.16) 0%, rgba(149, 242, 127, 0) 100%)',
        }}
        data-testid="SolidAdPanel-panel"
      >
        <Confetti />

        <XStack
          position="absolute"
          top="$3"
          left="$3"
          zIndex={2}
          alignItems="center"
          justifyContent="center"
          height={18}
          paddingHorizontal="$2"
          borderRadius="$full"
          backgroundColor={CLOSE_BACKGROUND}
        >
          <PillLabel
            fontSize="$1"
            lineHeight={14}
            fontWeight="600"
            color="rgba(255, 255, 255, 0.7)"
          >
            Ad
          </PillLabel>
        </XStack>

        <ButtonFrame
          variant="primary"
          position="absolute"
          top="$3"
          right="$3"
          zIndex={2}
          width={32}
          height={32}
          padding={0}
          paddingHorizontal={0}
          borderRadius="$full"
          backgroundColor={CLOSE_BACKGROUND}
          hoverStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.24)' }}
          pressStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.32)', opacity: 1 }}
          focusStyle={{ backgroundColor: CLOSE_BACKGROUND, outlineWidth: 0 }}
          focusVisibleStyle={{
            backgroundColor: 'rgba(255, 255, 255, 0.24)',
            outlineStyle: 'solid',
            outlineWidth: 2,
            outlineColor: '#FFFFFF',
          }}
          aria-label="Close ad"
          onPress={handleClose}
          data-testid="SolidAdPanel-close"
        >
          <Svg width={32} height={32} viewBox="0 0 32 32" fill="none" aria-hidden>
            <Path
              d="M10 10L22 22M22 10L10 22"
              stroke="#FFFFFF"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </Svg>
        </ButtonFrame>

        <YStack
          alignSelf="stretch"
          alignItems="center"
          gap="$3"
          paddingHorizontal="$4"
          paddingTop="$9"
          paddingBottom="$6"
        >
          <XStack
            alignItems="center"
            justifyContent="center"
            height={28}
            paddingHorizontal="$3"
            borderRadius="$full"
            borderWidth={1}
            borderColor={SOLID_GOLD}
            backgroundColor="rgba(232, 196, 104, 0.1)"
          >
            <PillLabel
              fontSize="$1"
              lineHeight={14}
              fontWeight="700"
              letterSpacing={0.6}
              color={SOLID_GOLD}
              textAlign="center"
            >
              NEW YEAR SPECIAL · FOR G$ USERS
            </PillLabel>
          </XStack>

          <YStack alignItems="center">
            <TamaguiText
              fontFamily="$body"
              fontSize={40}
              lineHeight={48}
              fontWeight="800"
              color={SOLID_GREEN}
            >
              50% off
            </TamaguiText>
            <TamaguiText
              fontFamily="$body"
              fontSize="$5"
              lineHeight={28}
              fontWeight="600"
              color="#FFFFFF"
            >
              your first year
            </TamaguiText>
            <TamaguiText
              fontFamily="$body"
              fontSize="$5"
              lineHeight={28}
              fontWeight="600"
              color="#FFFFFF"
            >
              of Prime or Ultra
            </TamaguiText>
          </YStack>

          <YStack alignItems="center" gap="$2">
            <XStack gap="$2" flexWrap="wrap" justifyContent="center">
              <OfferChip label="Free SEPA deposits for a month" />
            </XStack>
            <XStack gap="$2" flexWrap="wrap" justifyContent="center">
              <OfferChip label="$10 card bonus" />
              <OfferChip label="Until Jan 16" />
            </XStack>
          </YStack>

          <YStack alignItems="center" paddingTop="$2">
            <Lockup />
          </YStack>
        </YStack>

        <YStack
          alignSelf="stretch"
          alignItems="center"
          gap="$2"
          paddingHorizontal="$4"
          paddingBottom="$6"
        >
          <SolidCardArt />
          <SolidCardStats />
        </YStack>
      </YStack>

      <YStack alignSelf="stretch" gap="$3">
        {isWeb ? (
          <YStack onFocus={() => setCtaFocused(true)} onBlur={() => setCtaFocused(false)}>
            <Anchor
              href={SOLID_AD_CTA_URL}
              target="_blank"
              rel="noopener noreferrer"
              onPress={handleAnchorPress}
              style={{
                display: 'block',
                width: '100%',
                borderRadius: 9999,
                textDecoration: 'none',
                outline: 'none',
              }}
              data-testid="SolidAdPanel-cta"
            >
              <Button
                variant="primary"
                size="sm"
                height="$8"
                borderRadius="$full"
                fullWidth
                tag="span"
                role="presentation"
                focusable={false}
                {...(ctaFocused
                  ? {
                      outlineStyle: 'solid',
                      outlineWidth: 2,
                      outlineOffset: 2,
                      outlineColor: '$borderColorFocus',
                    }
                  : {})}
              >
                <ButtonText>{SOLID_AD_CTA_LABEL}</ButtonText>
              </Button>
            </Anchor>
          </YStack>
        ) : (
          <Button
            variant="primary"
            size="sm"
            height="$8"
            borderRadius="$full"
            fullWidth
            onPress={handleNativePress}
            data-testid="SolidAdPanel-cta"
          >
            <ButtonText>{SOLID_AD_CTA_LABEL}</ButtonText>
          </Button>
        )}
        {/* Fine print and terms are a placeholder pending the final terms text. */}
        <Text variant="caption" center data-testid="SolidAdPanel-fine-print">
          Offer for G$ users. Valid until Jan 16. Terms apply.
        </Text>
      </YStack>
    </YStack>
  )
}

// Trims the line box to cap height and baseline so the label sits at the optical centre of a fixed-height pill whatever
// the font's ascent and descent are (web, Chromium 133+ and Safari 18.2+; elsewhere the explicit line height centres it).
const PILL_LABEL_STYLE = { textBox: 'trim-both cap alphabetic' } as React.CSSProperties

function PillLabel({ children, ...textProps }: React.ComponentProps<typeof TamaguiText>) {
  return (
    <TamaguiText fontFamily="$body" {...textProps} style={PILL_LABEL_STYLE}>
      {children}
    </TamaguiText>
  )
}

function OfferChip({ label }: { label: string }) {
  return (
    <XStack
      alignItems="center"
      justifyContent="center"
      height={34}
      paddingHorizontal={14}
      borderRadius="$full"
      borderWidth={1}
      borderColor="rgba(149, 242, 127, 0.4)"
      backgroundColor="rgba(149, 242, 127, 0.08)"
    >
      <PillLabel fontSize="$2" lineHeight={16} fontWeight="500" color={WHITE_SOFT}>
        {label}
      </PillLabel>
    </XStack>
  )
}

/** GoodDollar x solid lockup (244 x 33). A placeholder crop of the reference ad: official art and logo permission are still to be supplied. */
function Lockup() {
  return (
    <Stack
      width={LOCKUP_WIDTH}
      height={LOCKUP_HEIGHT}
      role="img"
      aria-label="GoodDollar × solid"
      data-testid="SolidAdPanel-lockup"
    >
      <Image
        source={{ uri: lockupSource, width: LOCKUP_WIDTH, height: LOCKUP_HEIGHT }}
        alt=""
        width={LOCKUP_WIDTH}
        height={LOCKUP_HEIGHT}
        objectFit="contain"
      />
    </Stack>
  )
}
