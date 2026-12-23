import assert from 'node:assert/strict'
import test from 'node:test'

import {
  groupThousands,
  isAmountWithin,
  amountFromPercent,
  formatTokenAmount,
  parseTokenAmount,
  validateAmountInput,
  shortenAddress,
} from './format.ts'

test('parses G$ amounts at 2 decimals into raw units', () => {
  assert.equal(parseTokenAmount('2500', 2), 250000n)
  assert.equal(parseTokenAmount('0.5', 2), 50n)
  assert.equal(parseTokenAmount('.05', 2), 5n)
  assert.equal(parseTokenAmount('12.', 2), 1200n)
  assert.equal(parseTokenAmount(' 1.25 ', 2), 125n)
})

test('rejects malformed input and excess precision instead of rounding', () => {
  for (const input of ['', '.', '-1', '1e3', '1,5', 'abc', '1.2.3', '0x10', '1.005']) {
    assert.equal(parseTokenAmount(input, 2), null, input)
  }
})

test('parses 18-decimal amounts without float loss', () => {
  assert.equal(parseTokenAmount('0.000000000000000001', 18), 1n)
  assert.equal(parseTokenAmount('123456789.123456789123456789', 18), 123456789123456789123456789n)
})

test('formats raw units exactly and trims trailing zeros', () => {
  assert.equal(formatTokenAmount(250000n, 2), '2500')
  assert.equal(formatTokenAmount(5n, 2), '0.05')
  assert.equal(formatTokenAmount(150n, 2), '1.5')
  assert.equal(formatTokenAmount(0n, 18), '0')
  assert.equal(formatTokenAmount(1n, 18), '0.000000000000000001')
  assert.equal(formatTokenAmount(7n, 0), '7')
})

test('format and parse round-trip', () => {
  for (const raw of [0n, 1n, 99n, 100n, 73712404146n]) {
    assert.equal(parseTokenAmount(formatTokenAmount(raw, 2), 2), raw)
  }
})

test('percent of a stake rounds down and 100% is exact', () => {
  assert.equal(amountFromPercent(250000n, 25), 62500n)
  assert.equal(amountFromPercent(3n, 50), 1n)
  assert.equal(amountFromPercent(73712404146n, 100), 73712404146n)
  assert.throws(() => amountFromPercent(100n, 101), RangeError)
  assert.throws(() => amountFromPercent(100n, 12.5), RangeError)
})

test('validates a typed amount against the available balance', () => {
  assert.equal(validateAmountInput('', 2, 100n), 'empty')
  assert.equal(validateAmountInput('abc', 2, 100n), 'invalid')
  assert.equal(validateAmountInput('0.001', 2, 100n), 'invalid')
  assert.equal(validateAmountInput('0', 2, 100n), 'zero')
  assert.equal(validateAmountInput('1.01', 2, 100n), 'exceeds-available')
  assert.equal(validateAmountInput('1', 2, 100n), null)
})

test('accepts only amounts above zero and within what is available', () => {
  assert.equal(isAmountWithin(1n, 250000n), true)
  assert.equal(isAmountWithin(250000n, 250000n), true)
  assert.equal(isAmountWithin(0n, 250000n), false)
  assert.equal(isAmountWithin(-1n, 250000n), false)
  assert.equal(isAmountWithin(250001n, 250000n), false)
  assert.equal(isAmountWithin(1n, 0n), false)
})

test('groups the whole part of a display amount in thousands', () => {
  assert.equal(groupThousands('1168898.48'), '1,168,898.48')
  assert.equal(groupThousands('2500'), '2,500')
  assert.equal(groupThousands('999.5'), '999.5')
  assert.equal(groupThousands('0.01'), '0.01')
  assert.equal(groupThousands('-1234567'), '-1,234,567')
  assert.equal(groupThousands('1000.123456'), '1,000.123456')
  assert.equal(groupThousands('19670056', 2), '19,670,056.00')
  assert.equal(groupThousands('2500.5', 2), '2,500.50')
  assert.equal(groupThousands('2500.55', 2), '2,500.55')
})

test('shortens a contract address to its first and last characters', () => {
  assert.equal(shortenAddress('0xB7C3e738224625289C573c54d402E9Be46205546'), '0xB7C3…5546')
})
