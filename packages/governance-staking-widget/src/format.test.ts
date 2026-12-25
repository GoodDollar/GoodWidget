import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  amountErrorMessage,
  formatG,
  formatGood,
  formatTokenAmount,
  parseGAmount,
  toInputString,
} from './format.ts'

test('formats G$ with two decimals and grouping', () => {
  assert.equal(formatG(80000n), '800.00')
  assert.equal(formatG(123456789n), '1,234,567.89')
  assert.equal(formatG(5n), '0.05')
  assert.equal(formatG(0n), '0.00')
})

test('formats GOOD truncating to two decimals', () => {
  assert.equal(formatGood(12_400_000_000_000_000_000n), '12.40')
  assert.equal(formatGood(12_409_999_999_999_999_999n), '12.40')
})

test('shows a tiny positive amount as <0.01', () => {
  assert.equal(formatGood(1n), '<0.01')
  assert.equal(formatTokenAmount(9_999_999_999_999_999n, 18), '<0.01')
})

test('Max string round-trips to the exact balance', () => {
  for (const balance of [1n, 99n, 100n, 80000n, 123456789n]) {
    const parsed = parseGAmount(toInputString(balance), balance)
    assert.deepEqual(parsed, { ok: true, amount: balance })
  }
})

test('parses valid amounts exactly', () => {
  assert.deepEqual(parseGAmount('250', null), { ok: true, amount: 25000n })
  assert.deepEqual(parseGAmount('250.5', null), { ok: true, amount: 25050n })
  assert.deepEqual(parseGAmount('0.01', null), { ok: true, amount: 1n })
  assert.deepEqual(parseGAmount('1,000.10', null), { ok: true, amount: 100010n })
  assert.deepEqual(parseGAmount('1,000', null), { ok: true, amount: 100000n })
  assert.deepEqual(parseGAmount('1,234,567', null), { ok: true, amount: 123456700n })
  assert.deepEqual(parseGAmount('12,345.5', null), { ok: true, amount: 1234550n })
  assert.deepEqual(parseGAmount(' 1,000 ', null), { ok: true, amount: 100000n })
  assert.deepEqual(parseGAmount('.5', null), { ok: true, amount: 50n })
  assert.deepEqual(parseGAmount('1.500', null), { ok: true, amount: 150n })
})

test('rejects empty, zero, invalid, too small and too precise amounts', () => {
  assert.deepEqual(parseGAmount('', 100n), { ok: false, code: 'empty' })
  assert.deepEqual(parseGAmount('0', 100n), { ok: false, code: 'zero' })
  assert.deepEqual(parseGAmount('0.00', 100n), { ok: false, code: 'zero' })
  assert.deepEqual(parseGAmount('abc', 100n), { ok: false, code: 'invalid' })
  assert.deepEqual(parseGAmount('-1', 100n), { ok: false, code: 'invalid' })
  assert.deepEqual(parseGAmount('1e3', 100n), { ok: false, code: 'invalid' })
  assert.deepEqual(parseGAmount('0.001', 100n), { ok: false, code: 'too_small' })
  assert.deepEqual(parseGAmount('1.234', 10000n), { ok: false, code: 'too_many_decimals' })
})

test('rejects amounts above the staked balance', () => {
  assert.deepEqual(parseGAmount('8.01', 800n), { ok: false, code: 'above_balance' })
  assert.deepEqual(parseGAmount('8.00', 800n), { ok: true, amount: 800n })
})

test('rejects commas that are not proper thousands separators', () => {
  for (const input of [
    '1,5',
    '1,50',
    '10,00',
    '0,5',
    '0,500',
    '1,0000',
    '1000,000',
    '1,00,000',
    ',5',
    '1,',
    '1,000,',
    '1,000.5,0',
    '1,,000',
    '1,000,50',
  ]) {
    assert.deepEqual(parseGAmount(input, null), { ok: false, code: 'decimal_comma' }, input)
  }
  assert.deepEqual(parseGAmount('1,5abc', null), { ok: false, code: 'invalid' })
})

test('explains a rejected decimal comma', () => {
  assert.equal(amountErrorMessage('decimal_comma'), 'Use a dot for decimals, for example 1.5')
})
