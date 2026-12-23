/**
 * allowance-logic.spec.ts — pure coverage for the allowance helpers: the displayed summary,
 * the back-off schedule and the wait-for-allowance loop. The public client is a fake.
 *
 * Running:
 *   pnpm test:demo tests/widgets/goodreserve-widget/allowance-logic.spec.ts
 */
import { expect, test } from '@playwright/test'
import {
  allowanceBackoffDelayMs,
  describeAllowance,
  waitForAllowance,
  type AllowanceQuery,
} from '../../../packages/goodreserve-widget/src/allowance'
import { isAllowanceError, mapReserveError } from '../../../packages/goodreserve-widget/src/errors'

const QUERY: AllowanceQuery = {
  token: '0x0000000000000000000000000000000000000001',
  owner: '0x0000000000000000000000000000000000000002',
  spender: '0x0000000000000000000000000000000000000003',
}
const ONE_TOKEN = 10n ** 18n

// Minimal public client: each readContract call returns the next scripted allowance (or throws).
function createFakePublicClient(scriptedReads: (bigint | Error)[]) {
  let readCount = 0
  return {
    get readCount() {
      return readCount
    },
    readContract: async () => {
      const next = scriptedReads[Math.min(readCount, scriptedReads.length - 1)]
      readCount += 1
      if (next instanceof Error) throw next
      return next
    },
  } as unknown as Parameters<typeof waitForAllowance>[0] & { readCount: number }
}

test.describe('allowance summary', () => {
  test('reports insufficient, sufficient, unlimited and unknown allowances', () => {
    expect(describeAllowance(ONE_TOKEN, 5n * ONE_TOKEN, 18, 'USDm')).toEqual({
      current: '1',
      required: '5',
      symbol: 'USDm',
      status: 'insufficient',
    })
    expect(describeAllowance(5n * ONE_TOKEN, 5n * ONE_TOKEN, 18, 'USDm').status).toBe('sufficient')
    expect(describeAllowance(2n ** 256n - 1n, 5n * ONE_TOKEN, 18, 'G$')).toMatchObject({
      current: 'Unlimited',
      status: 'sufficient',
    })
    expect(describeAllowance(null, 5n * ONE_TOKEN, 18, 'USDm')).toMatchObject({
      current: null,
      status: 'unknown',
    })
  })

  test('respects token decimals', () => {
    expect(describeAllowance(2_500_000n, 5_000_000n, 6, 'USDC')).toMatchObject({
      current: '2.5',
      required: '5',
    })
  })
})

test.describe('allowance back-off', () => {
  test('delays grow and are capped', () => {
    const delays = [0, 1, 2, 3, 10, 50].map(allowanceBackoffDelayMs)
    expect(delays[0]).toBe(500)
    expect(delays[1]).toBeGreaterThan(delays[0])
    expect(delays[2]).toBeGreaterThan(delays[1])
    expect(delays[4]).toBe(8_000)
    expect(delays[5]).toBe(8_000)
  })

  test('keeps reading until the new allowance is visible', async () => {
    const client = createFakePublicClient([0n, new Error('rpc hiccup'), 0n, 5n * ONE_TOKEN])
    const visibleAllowance = await waitForAllowance(client, QUERY, 5n * ONE_TOKEN, () => false)
    expect(visibleAllowance).toBe(5n * ONE_TOKEN)
    expect(client.readCount).toBe(4)
  })

  test('returns immediately when the allowance is already sufficient', async () => {
    const client = createFakePublicClient([10n * ONE_TOKEN])
    expect(await waitForAllowance(client, QUERY, 5n * ONE_TOKEN, () => false)).toBe(10n * ONE_TOKEN)
    expect(client.readCount).toBe(1)
  })

  test('stops polling when asked to', async () => {
    const client = createFakePublicClient([0n])
    expect(await waitForAllowance(client, QUERY, 5n * ONE_TOKEN, () => true)).toBeNull()
    expect(client.readCount).toBe(0)
  })
})

test('allowance-class errors are recognised', () => {
  expect(isAllowanceError(new Error('ERC20: transfer amount exceeds allowance'))).toBe(true)
  expect(isAllowanceError(new Error('user rejected the request'))).toBe(false)
})

test('node connection failures that mention allowance() are not allowance errors', () => {
  const transportError = new Error('HTTP request failed. Details: allowance(address,address)')
  transportError.name = 'HttpRequestError'
  const wrappedError = new Error('The contract function "allowance" reverted', {
    cause: transportError,
  })
  expect(isAllowanceError(transportError)).toBe(false)
  expect(isAllowanceError(wrappedError)).toBe(false)
  expect(mapReserveError(transportError, 'Swap failed.')).toBe(
    'Unable to reach the network. Check your connection and try again.',
  )
})

test('node limit failures wrapped in a contract call error are not allowance errors', () => {
  const limitError = new Error('Request exceeds defined limit.')
  limitError.name = 'LimitExceededRpcError'
  const wrappedError = new Error(
    'The contract function "allowance(address owner, address spender)" failed',
    { cause: limitError },
  )
  expect(isAllowanceError(wrappedError)).toBe(false)
  // A genuine on-chain allowance revert is still an allowance error.
  expect(isAllowanceError(new Error('ERC20: transfer amount exceeds allowance'))).toBe(true)
})
