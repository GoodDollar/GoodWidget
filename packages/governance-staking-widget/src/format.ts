const DECIMAL_INPUT_PATTERN = /^\d*(?:\.\d*)?$/

export function parseTokenAmount(input: string, decimals: number): bigint | null {
  const trimmed = input.trim()
  if (trimmed === '' || trimmed === '.') return null
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) return null

  const [whole = '', fraction = ''] = trimmed.split('.')
  if (fraction.length > decimals) return null

  return BigInt(`${whole || '0'}${fraction.padEnd(decimals, '0')}`)
}

export function formatTokenAmount(raw: bigint, decimals: number): string {
  const negative = raw < 0n
  const digits = (negative ? -raw : raw).toString().padStart(decimals + 1, '0')
  const whole = digits.slice(0, digits.length - decimals)
  const fraction = decimals > 0 ? digits.slice(-decimals).replace(/0+$/, '') : ''
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
}

export function groupThousands(amount: string, minFractionDigits = 0): string {
  const [whole = '', fraction = ''] = amount.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const padded = fraction.padEnd(minFractionDigits, '0')
  return padded ? `${grouped}.${padded}` : grouped
}

export function amountFromPercent(raw: bigint, percent: number): bigint {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError('percent must be an integer between 0 and 100')
  }
  return (raw * BigInt(percent)) / 100n
}

export function isAmountWithin(amountRaw: bigint, availableRaw: bigint): boolean {
  return amountRaw > 0n && amountRaw <= availableRaw
}

export type AmountValidationError = 'empty' | 'invalid' | 'zero' | 'exceeds-available'

export function validateAmountInput(
  input: string,
  decimals: number,
  availableRaw: bigint,
): AmountValidationError | null {
  if (input.trim() === '') return 'empty'
  const parsed = parseTokenAmount(input, decimals)
  if (parsed === null) return 'invalid'
  if (parsed === 0n) return 'zero'
  if (parsed > availableRaw) return 'exceeds-available'
  return null
}

export function shortenAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}
