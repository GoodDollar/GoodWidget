import { expect, test } from '@playwright/test'
import { ProductionAiCreditsBackendClient } from '../../../packages/ai-credits-widget/src/backendClient'

test('ProductionAiCreditsBackendClient.getDiscountConfig parses REGULAR_BONUS_BPS and STREAMING_BONUS_BPS from /config/values', async () => {
  const originalFetch = globalThis.fetch
  const requests: Array<{ url: string; method: string }> = []
  let callIndex = 0
  const responses = [
    { REGULAR_BONUS_BPS: '1500', STREAMING_BONUS_BPS: '2500' },
    { REGULAR_BONUS_BPS: '0', STREAMING_BONUS_BPS: '0' },
  ]
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      method: (init?.method ?? 'GET').toUpperCase(),
    })
    const config = responses[callIndex++] ?? responses[0]
    return new Response(
      JSON.stringify({
        ok: true,
        config,
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    const client = new ProductionAiCreditsBackendClient('https://worker.example.com/')
    const nonzeroConfig = await client.getDiscountConfig()
    const zeroConfig = await client.getDiscountConfig()
    expect(requests).toEqual([
      { url: 'https://worker.example.com/config/values', method: 'GET' },
      { url: 'https://worker.example.com/config/values', method: 'GET' },
    ])
    expect(nonzeroConfig).toEqual({
      depositBonusPercent: 15,
      streamBonusPercent: 25,
    })
    expect(zeroConfig).toEqual({
      depositBonusPercent: 0,
      streamBonusPercent: 0,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})
