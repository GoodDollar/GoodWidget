import { G_DOLLAR_DECIMALS, GOOD_DECIMALS } from './constants.ts'

const GROUPING = /\B(?=(\d{3})+(?!\d))/g
const GROUPED_NUMBER = /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/
const NUMERIC_LOOKING = /^[\d.,]+$/

/**
 * Formats a base-unit amount with exactly two decimals, truncating rather than
 * rounding so the screen never shows more than the wallet holds. A positive
 * amount below 0.01 reads "<0.01" instead of a misleading "0.00".
 */
export function formatTokenAmount(amount: bigint, decimals: number): string {
  if (amount < 0n) return `-${formatTokenAmount(-amount, decimals)}`
  const unit = 10n ** BigInt(decimals)
  const whole = amount / unit
  const fraction = amount % unit
  const hundredths =
    decimals >= 2 ? fraction / 10n ** BigInt(decimals - 2) : fraction * 10n ** BigInt(2 - decimals)
  if (amount > 0n && whole === 0n && hundredths === 0n) return '<0.01'
  return `${whole.toString().replace(GROUPING, ',')}.${hundredths.toString().padStart(2, '0')}`
}

export function formatG(amount: bigint): string {
  return formatTokenAmount(amount, G_DOLLAR_DECIMALS)
}

export function formatGood(amount: bigint): string {
  return formatTokenAmount(amount, GOOD_DECIMALS)
}

/** Plain decimal string for the amount input (no grouping), used by "Max". */
export function toInputString(amount: bigint): string {
  const unit = 10n ** BigInt(G_DOLLAR_DECIMALS)
  const whole = amount / unit
  const fraction = (amount % unit).toString().padStart(G_DOLLAR_DECIMALS, '0')
  return `${whole.toString()}.${fraction}`
}

export type AmountErrorCode =
  | 'empty'
  | 'invalid'
  | 'decimal_comma'
  | 'zero'
  | 'too_small'
  | 'too_many_decimals'
  | 'above_balance'

export type ParsedAmount = { ok: true; amount: bigint } | { ok: false; code: AmountErrorCode }

/**
 * Parses a G$ amount typed by the user into exact base units. Never sends zero:
 * the staking contract treats a zero withdrawal as "withdraw everything".
 * Commas are accepted only as proper thousands separators (1,000 / 1,234,567.50);
 * anything else with a comma (1,5 / 10,00) is rejected so a decimal comma is never
 * silently read as a thousand.
 */
export function parseGAmount(input: string, max: bigint | null): ParsedAmount {
  const typed = input.trim()
  if (typed === '') return { ok: false, code: 'empty' }
  let text = typed
  if (typed.includes(',')) {
    if (GROUPED_NUMBER.test(typed)) text = typed.replace(/,/g, '')
    else return { ok: false, code: NUMERIC_LOOKING.test(typed) ? 'decimal_comma' : 'invalid' }
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return { ok: false, code: 'invalid' }

  const [wholePart = '', fractionPart = ''] = text.split('.')
  const trimmedFraction = fractionPart.replace(/0+$/, '')
  const whole = BigInt(wholePart === '' ? '0' : wholePart)

  if (trimmedFraction.length > G_DOLLAR_DECIMALS) {
    const truncatedIsZero = whole === 0n && /^0*$/.test(trimmedFraction.slice(0, G_DOLLAR_DECIMALS))
    return { ok: false, code: truncatedIsZero ? 'too_small' : 'too_many_decimals' }
  }

  const fraction = BigInt(trimmedFraction.padEnd(G_DOLLAR_DECIMALS, '0') || '0')
  const amount = whole * 10n ** BigInt(G_DOLLAR_DECIMALS) + fraction
  if (amount === 0n) return { ok: false, code: 'zero' }
  if (max !== null && amount > max) return { ok: false, code: 'above_balance' }
  return { ok: true, amount }
}

export function amountErrorMessage(code: AmountErrorCode): string {
  switch (code) {
    case 'empty':
    case 'zero':
      return 'Enter an amount greater than 0'
    case 'invalid':
      return 'Enter a valid number'
    case 'decimal_comma':
      return 'Use a dot for decimals, for example 1.5'
    case 'too_small':
      return 'The smallest amount is 0.01 G$'
    case 'too_many_decimals':
      return 'G$ supports up to 2 decimal places'
    case 'above_balance':
      return 'This is more than you have available'
  }
}

export function formatDate(timestampSeconds: number): string {
  return new Date(timestampSeconds * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
