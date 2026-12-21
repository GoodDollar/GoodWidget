// Slippage presets, bounds and custom-input validation.
//
// Legacy parity (GoodProtocolUI / GoodWeb3-Mono swap): presets 0.1 / 0.5 / 1 %,
// custom value with at most 2 decimals and 3 integer digits, a "may fail" warning
// below 0.05 % and a frontrun warning above 1 %. Legacy had no hard bounds; this
// widget adds MIN/MAX so a typo can never produce a meaningless minimum-received.

export const SLIPPAGE_PRESETS: readonly number[] = [0.1, 0.5, 1]

export const MIN_SLIPPAGE_PERCENT = 0.01
export const MAX_SLIPPAGE_PERCENT = 50

const LOW_SLIPPAGE_WARNING_BELOW_PERCENT = 0.05
const HIGH_SLIPPAGE_WARNING_ABOVE_PERCENT = 1

const MAX_INTEGER_DIGITS = 3
const MAX_DECIMAL_DIGITS = 2

export const LOW_SLIPPAGE_WARNING = 'Slippage this low may make your swap fail.'
export const HIGH_SLIPPAGE_WARNING = 'High slippage: your swap may be frontrun.'
export const SLIPPAGE_OUT_OF_BOUNDS_ERROR = `Enter a value between ${MIN_SLIPPAGE_PERCENT}% and ${MAX_SLIPPAGE_PERCENT}%.`

export interface CustomSlippageValidation {
  /** Parsed percent, or null when the input is empty or outside the allowed bounds. */
  value: number | null
  error: string | null
  warning: string | null
}

// Keeps digits and a single decimal point, capped to the legacy precision
// (3 integer digits, 2 decimals) so the field can never hold an unparseable value.
export function sanitizeSlippageInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '')
  const firstDotIndex = cleaned.indexOf('.')
  if (firstDotIndex === -1) return cleaned.slice(0, MAX_INTEGER_DIGITS)

  const integerPart = cleaned.slice(0, firstDotIndex).slice(0, MAX_INTEGER_DIGITS)
  const decimalPart = cleaned
    .slice(firstDotIndex + 1)
    .replace(/\./g, '')
    .slice(0, MAX_DECIMAL_DIGITS)
  return `${integerPart}.${decimalPart}`
}

export function validateCustomSlippage(raw: string): CustomSlippageValidation {
  const parsedPercent = Number(raw)
  if (raw === '' || raw === '.' || !Number.isFinite(parsedPercent)) {
    return { value: null, error: null, warning: null }
  }
  if (parsedPercent < MIN_SLIPPAGE_PERCENT || parsedPercent > MAX_SLIPPAGE_PERCENT) {
    return { value: null, error: SLIPPAGE_OUT_OF_BOUNDS_ERROR, warning: null }
  }
  if (parsedPercent < LOW_SLIPPAGE_WARNING_BELOW_PERCENT) {
    return { value: parsedPercent, error: null, warning: LOW_SLIPPAGE_WARNING }
  }
  if (parsedPercent > HIGH_SLIPPAGE_WARNING_ABOVE_PERCENT) {
    return { value: parsedPercent, error: null, warning: HIGH_SLIPPAGE_WARNING }
  }
  return { value: parsedPercent, error: null, warning: null }
}
