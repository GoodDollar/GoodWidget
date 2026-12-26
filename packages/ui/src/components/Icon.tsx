import React from 'react'
import { Stack, useTheme } from 'tamagui'
import { createComponent } from '../createComponent'

/**
 * IconFrame — styled container for Icon content.
 * Named 'Icon' so a light_Icon / dark_Icon component sub-theme can target it.
 */
const IconFrame = createComponent(Stack, {
  name: 'Icon',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
})

// ---------------------------------------------------------------------------
// Inline SVG path registry
// Add new entries here as needed. Paths are drawn on a 24×24 viewBox.
// ---------------------------------------------------------------------------
const SVG_PATHS: Record<string, string | string[]> = {
  check: 'M20 6L9 17L4 12',
  x: 'M18 6L6 18M6 6l12 12',
  close: 'M18 6L6 18M6 6l12 12',
  'alert-circle': 'M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10zm-.997-6.5h2v2h-2v-2zm0-8h2v6h-2v-6z',
  'alert-triangle': 'M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01',
  info: 'M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10zm-.997-4h2v-6h-2v6zm0-8h2V8h-2v2z',
  // Spinning loader — 8 spokes radiating from center
  loader: [
    'M12 2v4',
    'M12 18v4',
    'M4.93 4.93l2.83 2.83',
    'M16.24 16.24l2.83 2.83',
    'M2 12h4',
    'M18 12h4',
    'M4.93 19.07l2.83-2.83',
    'M16.24 7.76l2.83-2.83',
  ],
  spinner: [
    'M12 2v4',
    'M12 18v4',
    'M4.93 4.93l2.83 2.83',
    'M16.24 16.24l2.83 2.83',
    'M2 12h4',
    'M18 12h4',
    'M4.93 19.07l2.83-2.83',
    'M16.24 7.76l2.83-2.83',
  ],
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-up': 'M18 15l-6-6-6 6',
  'chevron-left': 'M15 18l-6-6 6-6',
  'chevron-right': 'M9 18l6-6-6-6',
  'arrow-left': 'M19 12H5M12 19l-7-7 7-7',
  'arrow-right': 'M5 12h14M12 5l7 7-7 7',
  'arrow-down': 'M12 5v14M19 12l-7 7-7-7',
  'arrow-up': 'M12 19V5M5 12l7-7 7 7',
  plus: 'M12 5v14M5 12h14',
  'arrows-left-right': ['M8 7l-5 5 5 5', 'M3 12h18', 'M16 17l5-5-5-5'],
  // Opposing vertical arrows (up on the left, down on the right) for swap-direction toggles.
  'arrows-up-down': ['M7 20V4', 'M3 8l4-4 4 4', 'M17 4v16', 'M13 16l4 4 4-4'],
  'more-horizontal': 'M5 12h.01M12 12h.01M19 12h.01',
  copy: 'M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z',
  wallet: 'M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 14a1 1 0 110-2 1 1 0 010 2zM4 7V5a2 2 0 012-2h12a2 2 0 012 2v2',
  'external-link': 'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3',
  link: [
    'M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71',
  ],
  unlink: [
    'm18.84 12.25 1.72-1.71a5.006 5.006 0 00-7.07-7.07l-1.72 1.71',
    'm5.17 11.75-1.72 1.71a5.006 5.006 0 007.07 7.07l1.71-1.71',
    'M8 2v3',
    'M2 8h3',
    'M16 19v3',
    'M19 16h3',
  ],
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  refresh: ['M23 4v6h-6', 'M20.49 15a9 9 0 1 1-2.12-9.36L23 10'],
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z',
  globe: 'M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z',
  'shield-check':
    'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  'party-popper':
    'M5.8 11.3L2 22l10.7-3.79M4 3h.01M22 8h.01M15 2h.01M22 20h.01M22 2l-7.61 19.29A2 2 0 0112.55 22H12a2 2 0 01-1.75-1.04L7.5 15.5l-5.46-2.75A2 2 0 011 10.93v-.57a2 2 0 011.29-1.86L22 2',
  compass:
    'M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  'log-out': ['M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  news: [
    'M4 22h16a2 2 0 002-2V4a2 2 0 00-2-2H8a2 2 0 00-2 2v16a2 2 0 01-2 2zm0 0a2 2 0 01-2-2v-9c0-1.1.9-2 2-2h2',
    'M18 14h-8',
    'M15 18h-5',
    'M10 6h8v4h-8z',
  ],
  image: [
    'M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2z',
    'M8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
    'M21 15l-5-5L5 21',
  ],
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type IconName = keyof typeof SVG_PATHS

/**
 * Icon size — maps to the icon size token scale defined in the preset.
 *   2xs=12  xs=16  sm=20  md=24  lg=32  xl=48  2xl=64
 */
export type IconSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'

/**
 * Semantic color roles for icons — resolved via the active theme.
 * 'inherit' falls back to CSS currentColor (inherits from parent element).
 */
export type IconColor = 'primary' | 'text' | 'muted' | 'error' | 'success' | 'warning' | 'white' | 'inherit'

/** Raw px values for each named size — mirrors the preset icon token scale. */
const SIZE_PX: Record<IconSize, number> = {
  '2xs': 12,
  xs: 16,
  sm: 20,
  md: 24,
  lg: 32,
  xl: 48,
  '2xl': 64,
}

/**
 * Maps semantic color role to the Tamagui theme token that should drive it.
 * 'inherit' uses 'currentColor' and relies on CSS cascade; other roles are
 * resolved via the active theme.
 */
const COLOR_THEME_KEY: Record<IconColor, string> = {
  primary: '$primary',
  text: '$color',
  muted: '$placeholderColor',
  error: '$error',
  success: '$success',
  warning: '$warning',
  white: '$white',
  inherit: 'currentColor',
}

/**
 * Resolves a semantic icon color role to a concrete CSS color string by
 * looking up the corresponding key in the active Tamagui theme.
 * Falls back to 'currentColor' if the theme value cannot be determined.
 */
function resolveIconStrokeColor(
  theme: ReturnType<typeof useTheme>,
  color: IconColor,
): string {
  if (color === 'inherit') return 'currentColor'
  const themeKey = COLOR_THEME_KEY[color].replace('$', '')
  const themeVal = theme[themeKey as keyof typeof theme]
  if (themeVal && typeof themeVal === 'object' && 'val' in themeVal) {
    return String(themeVal.val)
  }
  return 'currentColor'
}

// Inject the spin keyframe once at module load (web only)
let _spinStyleInjected = false
function _ensureSpinStyle() {
  if (_spinStyleInjected || typeof document === 'undefined') return
  _spinStyleInjected = true
  const style = document.createElement('style')
  style.id = 'gw-icon-spin'
  style.textContent = '@keyframes gw-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }'
  document.head.appendChild(style)
}

export interface IconProps {
  /** Icon name from the built-in SVG registry */
  name: IconName
  /** Size key from the preset icon token scale (default: md = 24px) */
  size?: IconSize
  /** Semantic color role; resolved against the active theme (default: text) */
  color?: IconColor
  /** Spin the icon continuously — useful for loader/spinner icons */
  spin?: boolean
  /** Render a round background behind the icon (uses borderRadius $full) */
  round?: boolean
  [key: string]: unknown
}

/**
 * Icon — renders a named SVG icon from the built-in registry.
 *
 * Size maps to the preset `icon*` token scale so spacing stays consistent
 * with the rest of the design system. Color resolves through the active
 * Tamagui theme so icons adapt automatically to theme and preset changes.
 *
 * Spin: uses a CSS keyframe animation injected once at module load time (web only).
 * Round: adds a $full borderRadius and light background pad for icon-in-badge use.
 */
export function Icon({
  name,
  size = 'md',
  color = 'text',
  spin = false,
  round = false,
  ...rest
}: IconProps) {
  const theme = useTheme()
  const px = SIZE_PX[size]
  const paths = SVG_PATHS[name]

  const strokeColor = resolveIconStrokeColor(theme, color)

  // Inject the spin keyframe once (module-level flag avoids repeated DOM lookups)
  if (spin) _ensureSpinStyle()

  const pathArray = Array.isArray(paths) ? paths : paths ? [paths] : []

  return (
    <IconFrame
      width={px}
      height={px}
      borderRadius={round ? '$full' : undefined}
      backgroundColor={round ? '$backgroundPress' : undefined}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      style={spin ? ({ animation: 'gw-spin 1s linear infinite' } as any) : undefined}
      {...rest}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        stroke={strokeColor}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {pathArray.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    </IconFrame>
  )
}
