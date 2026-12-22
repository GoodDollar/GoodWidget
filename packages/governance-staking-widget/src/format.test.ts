import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatG, formatGood, formatTokenAmount, parseGAmount, toInputString } from './format.ts'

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
