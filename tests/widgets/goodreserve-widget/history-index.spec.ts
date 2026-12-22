import { expect, test } from '@playwright/test'
import {
  queryRecentCeloSwap,
  type SwapLogFetcherConfig,
} from '../../../packages/goodreserve-widget/src/historyClient'

const route = {
  broker: '0x88de45906d4f5a57315c133620cfa484cb297541',
  goodDollar: '0x62b8b11039fcfe5ab0c56e502b1c372a3d2a9c7a',
  stableToken: '0x765de816845861e75a25fca122bb6898b8b1282a',
  trader: '0x1111111111111111111111111111111111111111',
} as const
const hash = `0x${'c1'.repeat(32)}`
const timestamp = Math.floor(Date.now() / 1000)
const word = (s: string) => s.replace(/^0x/, '').padStart(64, '0')

function mockReceipt(emitter: string) {
  return {
    status: 'success',
    blockNumber: 123n,
    logs: [
      {
        address: emitter,
        logIndex: 8,
        data: `0x${'0'.repeat(64)}${word(route.stableToken)}${word('100')}${word('200')}`,
        topics: [
          '0xe7b046415cac9de47940c3087e06db13a0e058ccf53ac5f0edd49ebb4c2c3a6f',
          `0x${'ab'.repeat(32)}`,
          `0x${word(route.trader)}`,
          `0x${word(route.goodDollar)}`,
        ],
      },
    ],
  }
}

test('uses Goldsky only as a candidate and decodes exact swap amounts from the matching broker receipt', async () => {
  let emitter: string = route.broker
  const publicClient = {
    getTransactionReceipt: async (parameters: { hash: string }) => {
      expect(parameters.hash).toBe(hash)
      return mockReceipt(emitter)
    },
  } as unknown as SwapLogFetcherConfig['publicClient']
  const realFetch = globalThis.fetch
  globalThis.fetch = async (_url, options) => {
    expect(JSON.parse(String(options?.body)).variables).toMatchObject({
      trader: route.trader,
      gd: route.goodDollar,
      stable: route.stableToken,
    })
    return Response.json({
      data: {
        buys: [],
        sells: [{ id: `${hash}-8`, timestamp: String(timestamp) }],
        _meta: { hasIndexingErrors: false },
      },
    })
  }
  try {
    await expect(
      queryRecentCeloSwap({ ...route, publicClient }, new AbortController().signal),
    ).resolves.toMatchObject({
      hash,
      logIndex: 8,
      blockNumber: 123,
      timestamp,
      direction: 'sell',
      amountInRaw: '256',
      amountOutRaw: '512',
    })
    emitter = route.stableToken
    await expect(
      queryRecentCeloSwap({ ...route, publicClient }, new AbortController().signal),
    ).resolves.toBeNull()
  } finally {
    globalThis.fetch = realFetch
  }
})
