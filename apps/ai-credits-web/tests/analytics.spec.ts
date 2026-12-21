import { expect, test, type Page } from '@playwright/test'

const ANALYTICS_ENABLED_BASE_URL = 'http://127.0.0.1:3004'
const REGULAR_PAGE_URL = 'https://aicredits.gooddollar.org/'
const ANTSEED_PAGE_URL = 'https://aicredits.gooddollar.org/?source=antseed'
const TAG_MANAGER_REQUEST_PATTERN = '**/www.googletagmanager.com/**'

// Wallet-related deep-link values that must never reach the dataLayer or the Tag Manager request.
const walletDeepLinkQuery =
  '&signerAddress=0x1111111111111111111111111111111111111111' +
  `&operatorSignature=0x${'ab'.repeat(64)}`

interface TagManagerCapture {
  requestUrls: string[]
  refererHeaders: (string | undefined)[]
}

// Stands in for the real Tag Manager container: records the request and, when the stub script
// runs, snapshots the dataLayer so tests can see exactly what was queued before the script loaded.
async function stubTagManager(page: Page): Promise<TagManagerCapture> {
  const capture: TagManagerCapture = { requestUrls: [], refererHeaders: [] }

  await page.route(TAG_MANAGER_REQUEST_PATTERN, async (route) => {
    capture.requestUrls.push(route.request().url())
    capture.refererHeaders.push(route.request().headers()['referer'])
    await route.fulfill({
      contentType: 'application/javascript',
      body: 'window.__dataLayerAtTagManagerLoad = JSON.parse(JSON.stringify(window.dataLayer));',
    })
  })

  return capture
}

async function readDataLayerAtTagManagerLoad(page: Page): Promise<unknown[]> {
  await page.waitForFunction(() => '__dataLayerAtTagManagerLoad' in window)
  return page.evaluate(
    () =>
      (window as unknown as { __dataLayerAtTagManagerLoad: unknown[] }).__dataLayerAtTagManagerLoad,
  )
}

function findAnalyticsReadyEvents(dataLayer: unknown[]) {
  return dataLayer.filter(
    (entry) => (entry as { event?: string }).event === 'ai_credits_analytics_ready',
  )
}

test.describe('analytics enabled', () => {
  test.use({ baseURL: ANALYTICS_ENABLED_BASE_URL })

  test('regular link reports the clean regular URL, ignoring every query value', async ({
    page,
  }) => {
    const capture = await stubTagManager(page)

    await page.goto(`/?utm_campaign=launch&other=value${walletDeepLinkQuery}`)
    const dataLayer = await readDataLayerAtTagManagerLoad(page)

    expect(findAnalyticsReadyEvents(dataLayer)).toEqual([
      {
        event: 'ai_credits_analytics_ready',
        ai_credits_page_url: REGULAR_PAGE_URL,
        ai_credits_referrer: '',
      },
    ])
    const serializedTraffic = JSON.stringify([dataLayer, capture.requestUrls])
    expect(serializedTraffic).not.toMatch(/utm_campaign|other=|signerAddress|operatorSignature|0x/)
  })

  test('antseed link reports the clean antseed URL with no other query values', async ({
    page,
  }) => {
    const capture = await stubTagManager(page)

    await page.goto(`/?source=antseed${walletDeepLinkQuery}&utm_campaign=launch`)
    const dataLayer = await readDataLayerAtTagManagerLoad(page)

    expect(findAnalyticsReadyEvents(dataLayer)).toEqual([
      {
        event: 'ai_credits_analytics_ready',
        ai_credits_page_url: ANTSEED_PAGE_URL,
        ai_credits_referrer: '',
      },
    ])
    const serializedTraffic = JSON.stringify([dataLayer, capture.requestUrls])
    expect(serializedTraffic).not.toMatch(/utm_campaign|signerAddress|operatorSignature|0x/)
  })

  test('a source other than antseed counts as the regular link', async ({ page }) => {
    await stubTagManager(page)

    await page.goto('/?source=newsletter')
    const dataLayer = await readDataLayerAtTagManagerLoad(page)

    expect(findAnalyticsReadyEvents(dataLayer)[0]).toMatchObject({
      ai_credits_page_url: REGULAR_PAGE_URL,
    })
  })

  test('the referrer is reduced to its origin', async ({ page }) => {
    await stubTagManager(page)

    await page.goto('/', { referer: 'https://example.com/private/path?token=secret#fragment' })
    const dataLayer = await readDataLayerAtTagManagerLoad(page)

    expect(findAnalyticsReadyEvents(dataLayer)[0]).toMatchObject({
      ai_credits_referrer: 'https://example.com',
    })
  })

  test('an opaque referrer normalizes to an empty string', async ({ page }) => {
    await stubTagManager(page)

    await page.goto('/', { referer: 'android-app://com.google.android.gm/' })
    const dataLayer = await readDataLayerAtTagManagerLoad(page)

    expect(findAnalyticsReadyEvents(dataLayer)[0]).toMatchObject({
      ai_credits_referrer: '',
    })
  })

  test('the event is queued before the Tag Manager script is requested, once per page load', async ({
    page,
  }) => {
    const capture = await stubTagManager(page)

    await page.goto('/?source=antseed')
    const dataLayer = await readDataLayerAtTagManagerLoad(page)
    // Let React StrictMode and any late renders settle before counting.
    await page.waitForTimeout(1000)

    // The snapshot is taken by the stub script, so the event was already queued when it ran.
    expect(findAnalyticsReadyEvents(dataLayer)).toHaveLength(1)
    expect(capture.requestUrls).toEqual(['https://www.googletagmanager.com/gtm.js?id=GTM-58L2BHTC'])
    expect(await page.locator('script[src*="googletagmanager.com"]').count()).toBe(1)
    expect(
      await page.evaluate(
        () =>
          (window.dataLayer as { event?: string }[]).filter(
            (entry) => entry.event === 'ai_credits_analytics_ready',
          ).length,
      ),
    ).toBe(1)
  })

  test('the Tag Manager script is loaded without a referrer', async ({ page }) => {
    const capture = await stubTagManager(page)

    await page.goto('/?source=antseed')
    await readDataLayerAtTagManagerLoad(page)

    await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveAttribute(
      'referrerpolicy',
      'no-referrer',
    )
    expect(capture.refererHeaders).toEqual([undefined])
  })

  test('a fresh page load initializes again, once', async ({ page }) => {
    const capture = await stubTagManager(page)

    await page.goto('/')
    await readDataLayerAtTagManagerLoad(page)
    await page.reload()
    await page.waitForFunction(() => '__dataLayerAtTagManagerLoad' in window)

    expect(capture.requestUrls).toHaveLength(2)
    expect(
      await page.evaluate(
        () =>
          (window.dataLayer as { event?: string }[]).filter(
            (entry) => entry.event === 'ai_credits_analytics_ready',
          ).length,
      ),
    ).toBe(1)
  })
})

test.describe('analytics not configured', () => {
  test('no Tag Manager script or dataLayer is created without a container id', async ({ page }) => {
    const capture = await stubTagManager(page)

    await page.goto('/?source=antseed')
    await expect(page.getByTestId('ai-credits-purchase-only')).toBeVisible()
    await page.waitForTimeout(500)

    expect(capture.requestUrls).toEqual([])
    expect(await page.locator('script[src*="googletagmanager.com"]').count()).toBe(0)
    expect(await page.evaluate(() => 'dataLayer' in window)).toBe(false)
  })
})

// The footer must carry the legal links on both the regular page and the Antseed widget-only view.
for (const pagePath of ['/', '/?source=antseed']) {
  test(`footer links to the GoodDollar privacy policy and terms on ${pagePath}`, async ({
    page,
  }) => {
    await page.goto(pagePath)

    const footer = page.locator('footer')
    await expect(footer.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://www.gooddollar.org/privacy-policy',
    )
    await expect(footer.getByRole('link', { name: 'Terms and Conditions' })).toHaveAttribute(
      'href',
      'https://www.gooddollar.org/terms-of-use',
    )
  })
}
