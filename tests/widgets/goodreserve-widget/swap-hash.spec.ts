import { expect, test } from '@playwright/test'
import { trackSwapHash } from '../../../packages/goodreserve-widget/src/useReserveSwap'

const broker = '0x88de45906d4f5a57315c133620cfa484cb297541'
const swap = { to: broker, input: '0xddbbe850' } // Mento swapIn

test('a broadcast missing from the first RPC lookup appears on retry', async () => {
  let reads = 0
  let published = 0
  await trackSwapHash(
    async () => {
      if (++reads === 1) throw new Error('transaction not found')
      return swap
    },
    broker,
    () => true,
    () => {
      published++
    },
  )
  expect(reads).toBe(2)
  expect(published).toBe(1)
})

test('approval, unrelated target and late lookup from a replaced attempt stay hidden', async () => {
  const unexpected = () => {
    throw new Error('published an unrelated hash')
  }
  await trackSwapHash(
    async () => ({ ...swap, input: '0x095ea7b3' }),
    broker,
    () => true,
    unexpected,
  )
  await trackSwapHash(
    async () => ({ ...swap, to: '0x1234' }),
    broker,
    () => true,
    unexpected,
  )
  let current = true
  await trackSwapHash(
    async () => {
      current = false
      return swap
    },
    broker,
    () => current,
    unexpected,
  )
})
