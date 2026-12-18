/**
 * states.spec.ts — Playwright tests for the standalone @goodwidget/newsfeed component.
 *
 * Stories: QA/Newsfeed/Fixtures. Each story reads from the in-page fixture feed in
 * examples/storybook/src/fixtures/newsFeedFixtures.ts, which logs every request on
 * `window.__newsFeedRequests`. No network, no wallet, and no Citizen Claim.
 *
 * Artifact output:
 *   tests/widgets/newsfeed/test-results/   (curated screenshot evidence)
 */
import { test, expect, type Page } from '@playwright/test'

const SHOTS = 'tests/widgets/newsfeed/test-results'

test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 600, height: 1100 } })

type FeedRequest = {
  path: string
  page: string | null
  pageSize: string | null
  tag: string | null
  context: string | null
  credentials?: string
  hasHeaders: boolean
}

async function gotoStory(page: Page, id: string): Promise<void> {
  await page.goto(`/iframe.html?id=qa-newsfeed-fixtures--${id}&viewMode=story`)
  await page.waitForLoadState('domcontentloaded')
}

async function requests(page: Page): Promise<FeedRequest[]> {
  return page.evaluate(
    () => (window as unknown as { __newsFeedRequests?: FeedRequest[] }).__newsFeedRequests ?? [],
  )
}

async function shot(page: Page, name: string): Promise<void> {
  await page.locator('#storybook-root').screenshot({ path: `${SHOTS}/${name}.png` })
}

test('Newsfeed shows two skeleton cards, 12px apart, while loading', async ({ page }) => {
  await gotoStory(page, 'loading')
  await expect(page.getByTestId('Newsfeed-loading')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('Newsfeed-loading')).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('[data-testid^="NewsCardSkeleton-"]')).toHaveCount(2)
  await expect(page.getByTestId('Newsfeed-loading')).toHaveCSS('row-gap', '12px')
  await expect(page.getByTestId('Newsfeed-list')).toHaveCount(0)
  await shot(page, 'newsfeed-01-loading')
})

test('Newsfeed renders the configured source with cards, badge, date and link', async ({
  page,
}) => {
  await gotoStory(page, 'populated')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('Newsfeed-list')).toHaveCSS('row-gap', '12px')
  await expect(page.locator('[data-testid^="NewsCard-"][data-testid$="-title"]')).toHaveCount(3)
  await expect(page.getByTestId('NewsCard-0-title')).toHaveText(
    'Example headline 1 for a news item',
  )
  await expect(page.getByTestId('NewsCard-0-badge')).toHaveText('Publication')
  await expect(page.getByTestId('NewsCard-0-date')).toHaveText('December 10, 2026')
  await expect(page.getByTestId('NewsCard-0-image').locator('img')).toBeVisible()

  const link = page.locator('a[href="https://example.com/articles/1"]')
  await expect(link).toHaveCount(1)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)

  const log = await requests(page)
  expect(log).toHaveLength(1)
  expect(log[0]).toMatchObject({
    path: '/feeds/populated',
    page: '0',
    pageSize: '20',
    tag: 'fixture-tag',
    context: 'fixture-context',
    credentials: 'omit',
    hasHeaders: false,
  })
  await shot(page, 'newsfeed-02-populated')
})

test('Newsfeed renders in the Light theme with a visible, readable article link icon', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=qa-newsfeed-fixtures--populated&viewMode=story&args=theme:light')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  const card = page.getByTestId('NewsCard-0')
  await expect(card).toBeVisible()
  const colors = await page.evaluate(() => {
    const parse = (value: string): number[] =>
      (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const link = document.querySelector('[data-testid="NewsCard-0-link"]') as HTMLElement
    const svg = link.querySelector('svg') as SVGElement
    const rect = svg.getBoundingClientRect()
    const stroke = parse(getComputedStyle(svg.querySelector('path') as SVGPathElement).stroke)
    let node: HTMLElement | null = link
    let bg = [0, 0, 0]
    while (node) {
      const value = getComputedStyle(node).backgroundColor
      if (value && !/rgba\(.*,\s*0\)$/.test(value) && value !== 'transparent') {
        bg = parse(value)
        break
      }
      node = node.parentElement
    }
    const [l1, l2] = [lum(stroke), lum(bg)].sort((a, b) => b - a)
    return {
      width: rect.width,
      height: rect.height,
      bgLum: lum(bg),
      contrast: (l1 + 0.05) / (l2 + 0.05),
    }
  })
  expect(colors.bgLum).toBeGreaterThan(0.5)
  expect(colors.width).toBeGreaterThan(0)
  expect(colors.height).toBeGreaterThan(0)
  expect(colors.contrast).toBeGreaterThanOrEqual(4.5)
  await expect(page.getByTestId('NewsCard-0-link')).toBeVisible()
  await expect(page.getByText('Read full article').first()).toBeVisible()
  await shot(page, 'newsfeed-10-populated-light')
})

test('Newsfeed shows no badge when there is no publication label', async ({ page }) => {
  await gotoStory(page, 'no-publication-label')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('NewsCard-0-title')).toBeVisible()
  await expect(page.locator('[data-testid$="-badge"]')).toHaveCount(0)
  await expect(page.getByTestId('NewsCard-0-date')).toBeVisible()
})

test('Newsfeed shows "No news yet" for an empty response', async ({ page }) => {
  await gotoStory(page, 'empty')
  await expect(page.getByText('No news yet')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-testid^="NewsCard-"]')).toHaveCount(0)
  await shot(page, 'newsfeed-03-empty')
})

test('Newsfeed shows "News is unavailable" with Retry when the request fails', async ({ page }) => {
  await gotoStory(page, 'unavailable')
  await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await shot(page, 'newsfeed-04-unavailable')
})

test('Newsfeed treats a malformed response as unavailable', async ({ page }) => {
  await gotoStory(page, 'malformed-response')
  await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
})

test('Newsfeed Retry recovers after a failed request', async ({ page }) => {
  await gotoStory(page, 'unavailable-then-retry')
  await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
  expect(await requests(page)).toHaveLength(1)

  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('News is unavailable')).toHaveCount(0)
  expect(await requests(page)).toHaveLength(2)
  await shot(page, 'newsfeed-05-retry-recovered')
})

test('Newsfeed clamps long headline and summary to three lines', async ({ page }) => {
  await gotoStory(page, 'long-text')
  await expect(page.getByTestId('NewsCard-0-title')).toBeVisible({ timeout: 20_000 })

  for (const id of ['NewsCard-0-title', 'NewsCard-0-summary']) {
    const { height, lineHeight, scrollHeight } = await page.getByTestId(id).evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        height: el.getBoundingClientRect().height,
        lineHeight: parseFloat(style.lineHeight),
        scrollHeight: el.scrollHeight,
      }
    })
    expect(height).toBeLessThanOrEqual(lineHeight * 3 + 1)
    expect(scrollHeight).toBeGreaterThan(height)
  }
  await shot(page, 'newsfeed-06-long-text')
})

test('Newsfeed falls back for missing, broken and unsafe images and keeps the text', async ({
  page,
}) => {
  await gotoStory(page, 'missing-and-broken-images')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })

  for (const index of [0, 1, 2]) {
    await expect(page.getByTestId(`NewsCard-${index}-title`)).toBeVisible()
    await expect(page.getByTestId(`NewsCard-${index}-image-fallback`)).toBeVisible({
      timeout: 10_000,
    })
  }
  await expect(page.getByTestId('NewsCard-1-title')).toHaveText(
    'Entry with an image that fails to load',
  )
  await expect(page.locator('[data-testid^="NewsCard-"] img')).toHaveCount(0)
  await shot(page, 'newsfeed-07-missing-broken-images')
})

test('Newsfeed skips unusable entries and renders the rest', async ({ page }) => {
  await gotoStory(page, 'partial-data')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })

  await expect(page.locator('[data-testid^="NewsCard-"][data-testid$="-title"]')).toHaveText([
    'Complete entry',
    'Entry without a link',
    'Entry with an unsafe link',
    'Entry without a summary or date',
  ])
  await expect(page.getByText('Skipped because it has no title')).toHaveCount(0)
  await expect(page.getByText('Duplicate id is dropped')).toHaveCount(0)

  // Only the complete entry and the no-summary entry carry a safe link.
  await expect(page.locator('a[href^="https://example.com/"]')).toHaveCount(2)
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
  await expect(page.getByTestId('NewsCard-1-link')).toHaveCount(0)
  await expect(page.getByTestId('NewsCard-2-link')).toHaveCount(0)

  await expect(page.getByTestId('NewsCard-3-summary')).toHaveCount(0)
  await expect(page.getByTestId('NewsCard-3-date')).toHaveCount(0)
  await shot(page, 'newsfeed-08-partial-data')
})

test('Newsfeed calls the host callback once per link activation and opens the article safely', async ({
  page,
}) => {
  await page.context().route('https://example.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<html><body>article</body></html>',
    }),
  )
  await gotoStory(page, 'click-callback')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('news-click-log')).toHaveText('[]')

  const popupPromise = page.waitForEvent('popup')
  await page.getByTestId('NewsCard-0-link').click()
  const popup = await popupPromise
  await expect(popup).toHaveURL('https://example.com/articles/1')
  expect(await popup.evaluate(() => window.opener)).toBeNull()

  await expect(page.getByTestId('news-click-log')).toHaveText(
    JSON.stringify([{ id: 'fixture-1', url: 'https://example.com/articles/1' }]),
  )
})

test('Newsfeed keeps two different sources separate on one page', async ({ page }) => {
  await gotoStory(page, 'two-sources')
  const feedA = page.getByTestId('feed-a')
  const feedB = page.getByTestId('feed-b')
  await expect(feedA.getByText('Example headline 1 for a news item')).toBeVisible({
    timeout: 20_000,
  })
  await expect(feedB.getByText('Second source: community update')).toBeVisible({ timeout: 20_000 })
  await expect(feedA.getByText('Second source: community update')).toHaveCount(0)
  await expect(feedB.getByText('Example headline 1 for a news item')).toHaveCount(0)
  await expect(feedA.getByTestId('NewsCard-0-badge')).toHaveText('Source A')
  await expect(feedB.getByTestId('NewsCard-0-badge')).toHaveText('Source B')

  const paths = (await requests(page)).map((r) => r.path).sort()
  expect(paths).toEqual(['/feeds/populated', '/feeds/second'])
  await shot(page, 'newsfeed-09-two-sources')
})

test('Newsfeed shares one request between two mounts of the same source', async ({ page }) => {
  await gotoStory(page, 'same-source-twice')
  await expect(
    page.getByTestId('feed-a').getByText('Example headline 1 for a news item'),
  ).toBeVisible({
    timeout: 20_000,
  })
  await expect(
    page.getByTestId('feed-b').getByText('Example headline 1 for a news item'),
  ).toBeVisible()
  expect(await requests(page)).toHaveLength(1)
})

test('Newsfeed reloads when the source changes', async ({ page }) => {
  await gotoStory(page, 'switching-source')
  await expect(page.getByText('Example headline 1 for a news item')).toBeVisible({
    timeout: 20_000,
  })

  await page.getByRole('button', { name: 'Use second source' }).click()
  await expect(page.getByText('Second source: community update')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Example headline 1 for a news item')).toHaveCount(0)
  expect((await requests(page)).map((r) => r.path)).toEqual(['/feeds/populated', '/feeds/second'])
})

test('Newsfeed shows the adapter publicationLabel badge on every card', async ({ page }) => {
  await gotoStory(page, 'adapter-with-label')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  const badges = page.locator('[data-testid$="-badge"]')
  await expect(badges).toHaveCount(3)
  await expect(page.getByTestId('NewsCard-0-badge')).toHaveText('Adapter label')
  await expect(page.getByTestId('NewsCard-2-badge')).toHaveText('Adapter label')
  await shot(page, 'newsfeed-11-adapter-with-label')
})

test('Newsfeed shows no badge for an adapter without a publicationLabel', async ({ page }) => {
  await gotoStory(page, 'adapter-without-label')
  await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('NewsCard-0-title')).toBeVisible()
  await expect(page.locator('[data-testid$="-badge"]')).toHaveCount(0)
})

test('Newsfeed shows "News is unavailable" when an adapter rejects with an AbortError the widget did not cause', async ({
  page,
}) => {
  await gotoStory(page, 'adapter-rejects-abort-error')
  await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByTestId('Newsfeed-loading')).toHaveCount(0)
})

test('Newsfeed gives up on an adapter that never settles after 15 seconds', async ({ page }) => {
  await page.clock.install()
  await gotoStory(page, 'adapter-never-settles')
  await expect(page.getByTestId('Newsfeed-loading')).toBeVisible({ timeout: 20_000 })

  await page.clock.fastForward(14_000)
  await expect(page.getByTestId('Newsfeed-loading')).toBeVisible()
  await expect(page.getByText('News is unavailable')).toHaveCount(0)

  await page.clock.fastForward(2_000)
  await expect(page.getByText('News is unavailable')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByTestId('Newsfeed-loading')).toHaveCount(0)
  await shot(page, 'newsfeed-12-adapter-timeout')
})

test('Newsfeed aborts the adapter signal on unmount and shows no error', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.clock.install()
  await gotoStory(page, 'adapter-unmounted-while-loading')
  await expect(page.getByTestId('Newsfeed-loading')).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Unmount' }).click()
  await expect(page.getByTestId('Newsfeed-loading')).toHaveCount(0)
  expect(
    await page.evaluate(
      () => (window as unknown as { __newsAdapterAborted?: boolean }).__newsAdapterAborted,
    ),
  ).toBe(true)

  await page.clock.fastForward(16_000)
  await expect(page.getByText('News is unavailable')).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
