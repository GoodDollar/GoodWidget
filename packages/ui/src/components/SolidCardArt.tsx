import React from 'react'
import { Image, Stack } from 'tamagui'
import cardCoreSource from '../assets/solid/card-core.png'
import starFirstFrameSource from '../assets/solid/star-first-frame.webp'

const CARD_WIDTH = 360
const CARD_HEIGHT = 261
const STAR_SIZE = 96
// Centre of the concentric pattern on the card image, as a fraction of its width and height.
const STAR_CENTER_X = 0.485
const STAR_CENTER_Y = 0.485

export interface SolidCardArtProps {
  testId?: string
}

/**
 * Solid card on a green glow, with the Solid star (a still of the first frame of Solid's animation,
 * not the 8 MB animated file) on the card pattern centre. Keeps literal brand colours in both themes.
 */
export function SolidCardArt({ testId = 'SolidCardArt' }: SolidCardArtProps) {
  return (
    <Stack
      data-testid={testId}
      width="100%"
      maxWidth={416}
      height={276}
      borderRadius="$4"
      overflow="hidden"
      alignItems="center"
      justifyContent="center"
      backgroundColor="rgba(149, 242, 127, 0.06)"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 60% 55% at 50% 50%, rgba(149, 242, 127, 0.38) 0%, rgba(149, 242, 127, 0.12) 55%, rgba(149, 242, 127, 0) 100%)',
      }}
    >
      <Stack width={CARD_WIDTH} height={CARD_HEIGHT} flexShrink={0}>
        <Image
          source={{ uri: cardCoreSource, width: CARD_WIDTH, height: CARD_HEIGHT }}
          alt="Solid card"
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          objectFit="contain"
          data-testid={`${testId}-card`}
        />
        <Stack
          position="absolute"
          width={STAR_SIZE}
          height={STAR_SIZE}
          left={CARD_WIDTH * STAR_CENTER_X - STAR_SIZE / 2}
          top={CARD_HEIGHT * STAR_CENTER_Y - STAR_SIZE / 2}
          pointerEvents="none"
        >
          <Image
            source={{ uri: starFirstFrameSource, width: STAR_SIZE, height: STAR_SIZE }}
            alt=""
            width={STAR_SIZE}
            height={STAR_SIZE}
            objectFit="contain"
            data-testid={`${testId}-star`}
          />
        </Stack>
      </Stack>
    </Stack>
  )
}
