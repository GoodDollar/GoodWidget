import React, { useState } from 'react'
import { Text, XStack } from '@goodwidget/ui'
import goodDollarIcon from './assets/tokens/gd.png'
import usdcIcon from './assets/tokens/usdc.png'
import usdmIcon from './assets/tokens/usdm.png'

// Official GoodDollar token artwork (from GoodProtocolUI), embedded in the bundle.
const TOKEN_ICONS: Record<string, string> = {
  G$: goodDollarIcon,
  USDm: usdmIcon,
  USDC: usdcIcon,
}

// Reserve symbols run from two characters ("G$") to four ("USDm", "USDC"); the
// longer ones step down a size to stay inside the 40px circle when the icon is missing.
function fallbackSymbolFontSize(symbol: string): number {
  return symbol.length <= 2 ? 16 : 12
}

const TOKEN_AVATAR_SIZE = 40

// Circular token icon. Falls back to the symbol text for unknown tokens or when the
// image fails to load, so the badge is never blank.
export function TokenAvatar({ symbol, testID }: { symbol: string; testID?: string }) {
  const [failedSymbol, setFailedSymbol] = useState<string | null>(null)
  const iconSource = TOKEN_ICONS[symbol]
  const showIcon = Boolean(iconSource) && failedSymbol !== symbol

  return (
    <XStack
      testID={testID}
      width={TOKEN_AVATAR_SIZE}
      height={TOKEN_AVATAR_SIZE}
      borderRadius="$full"
      backgroundColor="$backgroundSurfaceAlt"
      alignItems="center"
      justifyContent="center"
      overflow="hidden"
      flexShrink={0}
    >
      {showIcon ? (
        <img
          src={iconSource}
          alt={symbol}
          width={TOKEN_AVATAR_SIZE}
          height={TOKEN_AVATAR_SIZE}
          style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
          onError={() => setFailedSymbol(symbol)}
        />
      ) : (
        <Text fontSize={fallbackSymbolFontSize(symbol)} fontWeight="700" color="$textColor">
          {symbol}
        </Text>
      )}
    </XStack>
  )
}
