import { expect, test } from '@playwright/test'
import { ProductionAiCreditsBackendClient } from '../../../packages/ai-credits-widget/src/backendClient'

test('ProductionAiCreditsBackendClient.getDiscountConfig parses REGULAR_BONUS_BPS and STREAMING_BONUS_BPS from /config/values', async () => {
  const originalFetch = globalThis.fetch
  const requestedUrls: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input))
    return new Response(
      JSON.stringify({
        ok: true,
        config: {
          REGULAR_BONUS_BPS: '1500',
          STREAMING_BONUS_BPS: '0',
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    const client = new ProductionAiCreditsBackendClient('https://worker.example.com/')
    const config = await client.getDiscountConfig()
    expect(requestedUrls).toEqual(['https://worker.example.com/config/values'])
    expect(config).toEqual({
      depositBonusPercent: 15,
      streamBonusPercent: 0,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})
