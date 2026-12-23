// Slippage presets and custom-input validation.
//
// Aligned with the legacy swap (GoodProtocolUI SwapSettings): presets 0.1 / 0.5 / 1 %,
// a custom value that may be typed freely, a "may fail" warning below 0.05 % and a
// frontrun warning above 1 %. The input mask is the only limit: 2 integer digits and
// 2 decimals, so a custom value is always a number from 0 up to 99.99 and the minimum
// received can never go negative (the legacy mask allowed 999.99 %).

export const SLIPPAGE_PRESETS: readonly number[] = [0.1, 0.5, 1]

const LOW_SLIPPAGE_WARNING_BELOW_PERCENT = 0.05
const HIGH_SLIPPAGE_WARNING_ABOVE_PERCENT = 1

const MAX_INTEGER_DIGITS = 2
const MAX_DECIMAL_DIGITS = 2

export const LOW_SLIPPAGE_WARNING = 'Slippage this low may make your swap fail.'
export const HIGH_SLIPPAGE_WARNING = 'High slippage: your swap may be frontrun.'
export const ZERO_SLIPPAGE_ERROR = 'Enter a slippage greater than 0%.'

export interface CustomSlippageValidation {
  /** Parsed percent, or null when the input is empty or not a usable number. */
  value: number | null
  error: string | null
  warning: string | null
}

// Keeps digits and a single decimal point, capped to the input mask
// (2 integer digits, 2 decimals) so the field can never hold an unparseable value.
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

// Accepts any positive finite percent the mask allows; warns (never blocks) when the
// value is risky, like the legacy swap settings.
export function validateCustomSlippage(raw: string): CustomSlippageValidation {
  const parsedPercent = Number(raw)
  if (raw === '' || raw === '.' || !Number.isFinite(parsedPercent)) {
    return { value: null, error: null, warning: null }
  }
  if (parsedPercent <= 0) {
    return { value: null, error: ZERO_SLIPPAGE_ERROR, warning: null }
  }
  if (parsedPercent < LOW_SLIPPAGE_WARNING_BELOW_PERCENT) {
    return { value: parsedPercent, error: null, warning: LOW_SLIPPAGE_WARNING }
  }
  if (parsedPercent > HIGH_SLIPPAGE_WARNING_ABOVE_PERCENT) {
    return { value: parsedPercent, error: null, warning: HIGH_SLIPPAGE_WARNING }
  }
  return { value: parsedPercent, error: null, warning: null }
}
