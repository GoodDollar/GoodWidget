/**
 * pricing-logic.spec.ts — pure-function coverage for the follow-up pricing helpers:
 * custom slippage validation (legacy parity), exit contribution labels and
 * price impact. No browser is needed, so these run instantly.
 *
 * Running:
 *   pnpm test:demo tests/widgets/goodreserve-widget/pricing-logic.spec.ts
 */
import { expect, test } from '@playwright/test'
import {
  formatExitContribution,
  formatPriceImpact,
} from '../../../packages/goodreserve-widget/src/priceImpact'
import {
  HIGH_SLIPPAGE_WARNING,
  LOW_SLIPPAGE_WARNING,
  ZERO_SLIPPAGE_ERROR,
  sanitizeSlippageInput,
  validateCustomSlippage,
} from '../../../packages/goodreserve-widget/src/slippage'

// Live-shaped Celo pool: ratio 0.2, supply 1M G$, reserve sized for a 0.0001 USD spot price.
const POOL_STATS = {
  poolReserveBalance: 20n * 10n ** 18n,
  poolTokenSupply: 1_000_000n * 10n ** 18n,
  reserveRatio: 20_000_000,
  exitContribution: 10_000_000,
}

test.describe('custom slippage validation', () => {
  test('accepts the legacy presets and ordinary values without a warning', () => {
    for (const accepted of ['0.1', '0.5', '1', '0.75', '5.00']) {
      const validation = validateCustomSlippage(accepted)
      expect(validation.value).toBe(Number(accepted))
      expect(validation.error).toBeNull()
    }
    expect(validateCustomSlippage('0.75').warning).toBeNull()
  })

  test('warns below 0.05% and above 1% like the legacy swap', () => {
    expect(validateCustomSlippage('0.04').warning).toBe(LOW_SLIPPAGE_WARNING)
    expect(validateCustomSlippage('2').warning).toBe(HIGH_SLIPPAGE_WARNING)
  })

  test('rejects zero and never returns a value for it', () => {
    for (const rejected of ['0', '0.0', '0.00']) {
      const validation = validateCustomSlippage(rejected)
      expect(validation.value).toBeNull()
      expect(validation.error).toBe(ZERO_SLIPPAGE_ERROR)
    }
  })

  test('allows large values like the legacy swap but warns about frontrunning', () => {
    for (const large of ['10', '50', '99.99']) {
      const validation = validateCustomSlippage(large)
      expect(validation.value).toBe(Number(large))
      expect(validation.error).toBeNull()
      expect(validation.warning).toBe(HIGH_SLIPPAGE_WARNING)
    }
  })

  test('treats empty input as neutral', () => {
    expect(validateCustomSlippage('')).toEqual({ value: null, error: null, warning: null })
    expect(validateCustomSlippage('.')).toEqual({ value: null, error: null, warning: null })
  })

  test('sanitizes to digits, one dot, 2 integer digits and 2 decimals', () => {
    expect(sanitizeSlippageInput('1.2.3x')).toBe('1.23')
    expect(sanitizeSlippageInput('abc')).toBe('')
    expect(sanitizeSlippageInput('12345')).toBe('12')
    expect(sanitizeSlippageInput('0.12345')).toBe('0.12')
    expect(sanitizeSlippageInput('-5')).toBe('5')
  })
})

test.describe('exit contribution label', () => {
  test('is not applicable on buys regardless of the pool value', () => {
    expect(formatExitContribution('buy', POOL_STATS)).toBe('Not applicable')
    expect(formatExitContribution('buy', null)).toBe('Not applicable')
  })

  test('shows the pool value on sells and never invents a value when stats are missing', () => {
    expect(formatExitContribution('sell', POOL_STATS)).toBe('10.00%')
    expect(formatExitContribution('sell', { ...POOL_STATS, exitContribution: 0 })).toBe('0%')
    expect(formatExitContribution('sell', null)).toBe('N/A')
    expect(formatExitContribution('sell', { ...POOL_STATS, exitContribution: null })).toBe('N/A')
  })
})

test.describe('price impact', () => {
  // Spot = 20 / (1,000,000 × 0.2) = 0.0001 stable per G$.
  test('buy: compares the executed price with the spot price', () => {
    // 10 stable for 90,000 G$ → 0.000111… per G$ → +11.11% over spot.
    expect(
      formatPriceImpact({
        direction: 'buy',
        stats: POOL_STATS,
        inputAmount: 10,
        outputAmount: 90_000,
      }),
    ).toBe('11.11%')
  })

  test('sell: measures against the spot price net of the exit contribution (no double count)', () => {
    // Net spot = 0.0001 × 0.9 = 0.00009; selling 100,000 G$ for 8 stable = 0.00008 → 11.11% below.
    expect(
      formatPriceImpact({
        direction: 'sell',
        stats: POOL_STATS,
        inputAmount: 100_000,
        outputAmount: 8,
      }),
    ).toBe('11.11%')
  })

  test('a buy 80% below spot is inconsistent, not negligible', () => {
    expect(
      formatPriceImpact({
        direction: 'buy',
        stats: POOL_STATS,
        inputAmount: 2,
        outputAmount: 100_000,
      }),
    ).toBe('N/A')
  })

  test('is reported as negligible when the executed price matches the spot price', () => {
    expect(
      formatPriceImpact({
        direction: 'buy',
        stats: POOL_STATS,
        inputAmount: 10,
        outputAmount: 100_000,
      }),
    ).toBe('<0.01%')
  })

  test('is N/A, never 0%, whenever an input is unknown', () => {
    const base = { direction: 'buy' as const, inputAmount: 10, outputAmount: 90_000 }
    expect(formatPriceImpact({ ...base, stats: null })).toBe('N/A')
    expect(formatPriceImpact({ ...base, stats: { ...POOL_STATS, reserveRatio: null } })).toBe('N/A')
    expect(formatPriceImpact({ ...base, stats: { ...POOL_STATS, poolReserveBalance: null } })).toBe(
      'N/A',
    )
    expect(formatPriceImpact({ ...base, stats: POOL_STATS, outputAmount: 0 })).toBe('N/A')
    expect(
      formatPriceImpact({
        direction: 'sell',
        stats: { ...POOL_STATS, exitContribution: null },
        inputAmount: 100_000,
        outputAmount: 8,
      }),
    ).toBe('N/A')
  })
})
