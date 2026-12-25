/**
 * solid-ad-panel.spec.ts — deterministic checks for the SolidAdPanel design-system component.
 *
 * Runs against the story fixtures in
 * examples/storybook/src/stories/design-system/SolidAdPanel.stories.tsx.
 * Hands-on checks (visual comparison with the approved design) are done by QA, not here.
 */
import { test, expect, Page } from '@playwright/test'

const CTA_URL = 'https://app.solid.xyz/invite/GOODDOLLAR'
const SHOTS = 'tests/design-system/test-results'

async function gotoStory(page: Page, storyId: string): Promise<void> {
  await page.setViewportSize({ width: 480, height: 960 })
  await page.goto(`/iframe.html?id=${storyId}&viewMode=story`)
  await expect(page.getByTestId('SolidAdPanel-panel')).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

async function backgroundOf(page: Page, testId: string): Promise<string> {
  return page.getByTestId(testId).evaluate((el) => getComputedStyle(el).backgroundColor)
}

for (const [theme, storyId] of [
  ['dark', 'design-system-primitives-solidadpanel--dark'],
  ['light', 'design-system-primitives-solidadpanel--light'],
] as const) {
  test(`SolidAdPanel lays out at 480 wide (${theme})`, async ({ page }) => {
    await gotoStory(page, storyId)

    const panel = page.getByTestId('SolidAdPanel-panel')
    const box = await panel.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.width).toBeLessThanOrEqual(480)
    expect(box!.width).toBeGreaterThan(360)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)

    await expect(panel.getByText('Ad', { exact: true })).toBeVisible()
    await expect(panel.getByText('NEW YEAR SPECIAL · FOR G$ USERS')).toBeVisible()
    await expect(panel.getByText('50% off')).toBeVisible()
    await expect(panel.getByText('your first year')).toBeVisible()
    await expect(panel.getByText('of Prime or Ultra')).toBeVisible()
    await expect(panel.getByText('Free SEPA deposits for a month')).toBeVisible()
    await expect(panel.getByText('$10 card bonus')).toBeVisible()
    await expect(panel.getByText('Until Jan 16')).toBeVisible()
    await expect(page.getByTestId('SolidAdPanel-lockup')).toBeVisible()
    await expect(page.getByRole('img', { name: 'GoodDollar × solid' })).toBeVisible()
    await expect(page.getByTestId('SolidCardArt')).toBeVisible()
    await expect(page.getByTestId('SolidCardStats')).toContainText('3%')
    await expect(page.getByTestId('SolidCardStats')).toContainText('Cashback')
    await expect(page.getByTestId('SolidCardStats')).toContainText('$0')
    await expect(page.getByTestId('SolidCardStats')).toContainText('Card cost*')
    await expect(page.getByTestId('SolidAdPanel-cta')).toContainText('Get your free card')
    await expect(page.getByTestId('SolidAdPanel-fine-print')).toHaveText(
      'Offer for G$ users. Valid until Jan 16. Terms apply.',
    )

    // The panel keeps its brand background in both themes.
    expect(await backgroundOf(page, 'SolidAdPanel-panel')).toBe('rgb(5, 5, 5)')

    // Images are loaded, not broken.
    const images = page.getByTestId('SolidCardArt').locator('img')
    await expect(images).toHaveCount(2)
    for (const img of await images.all()) {
      expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(
        true,
      )
    }

    await page.screenshot({ path: `${SHOTS}/story-solidadpanel-${theme}.png` })
  })
}

test('SolidAdPanel lockup is the bundled image, 244x33, centred, 12px below the chips', async ({
  page,
}) => {
  await gotoStory(page, 'design-system-primitives-solidadpanel--dark')

  const lockup = page.getByTestId('SolidAdPanel-lockup')
  const image = lockup.locator('img')
  expect(await image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(730)
  expect(await image.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBe(99)
  expect(
    await image.evaluate((el: HTMLImageElement) => el.currentSrc.startsWith('data:image/png')),
  ).toBe(true)

  const box = (await lockup.boundingBox())!
  expect(Math.round(box.width)).toBe(244)
  expect(Math.round(box.height)).toBe(33)

  const panel = (await page.getByTestId('SolidAdPanel-panel').boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - (panel.x + panel.width / 2))).toBeLessThanOrEqual(1)

  // 8px of the 41px wrap is empty above the image, so the chips end 12 + 8 = 20px above it.
  const lastChip = (await page
    .getByText('Until Jan 16', { exact: true })
    .locator('xpath=..')
    .boundingBox())!
  expect(Math.round(box.y - (lastChip.y + lastChip.height))).toBe(20)

  const card = (await page.getByTestId('SolidCardArt').boundingBox())!
  expect(Math.round(card.y - (box.y + box.height))).toBe(24)
})

test('SolidAdPanel pill labels are vertically centred in their pills', async ({ page }) => {
  await gotoStory(page, 'design-system-primitives-solidadpanel--dark')

  // With the cap-height text trim the label's own box is the cap-height box, so its centre is the optical centre.
  for (const label of [
    'Ad',
    'NEW YEAR SPECIAL · FOR G$ USERS',
    'Free SEPA deposits for a month',
    '$10 card bonus',
    'Until Jan 16',
  ]) {
    const text = page.getByText(label, { exact: true })
    const [t, pill] = await Promise.all([
      text.boundingBox(),
      text.locator('xpath=..').boundingBox(),
    ])
    const offset = t!.y + t!.height / 2 - (pill!.y + pill!.height / 2)
    expect(Math.abs(offset), label).toBeLessThanOrEqual(0.5)
  }
})

for (const [theme, storyId] of [
  ['dark', 'design-system-primitives-solidadpanel--dark'],
  ['light', 'design-system-primitives-solidadpanel--light'],
] as const) {
  test(`SolidAdPanel confetti stays beside the copy, never under text, lockup or card (${theme})`, async ({
    page,
  }) => {
    await gotoStory(page, storyId)

    const rects = await page.evaluate(() => {
      const box = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { x: r.x, y: r.y, w: r.width, h: r.height }
      }
      const byText = (text: string) =>
        [...document.querySelectorAll('[data-testid="SolidAdPanel-panel"] *')].find(
          (el) => el.children.length === 0 && el.textContent === text,
        )!
      const pill = (text: string) => box(byText(text).parentElement!)
      const testId = (id: string) => box(document.querySelector(`[data-testid="${id}"]`)!)
      return {
        confetti: [...document.querySelectorAll('[data-testid="SolidAdPanel-confetti"] > *')].map(
          box,
        ),
        panel: testId('SolidAdPanel-panel'),
        // Rectangles the confetti must not touch: tags, headline lines, chips, lockup, card art.
        avoid: {
          adTag: pill('Ad'),
          close: testId('SolidAdPanel-close'),
          eyebrow: pill('NEW YEAR SPECIAL · FOR G$ USERS'),
          headline: box(byText('50% off')),
          line1: box(byText('your first year')),
          line2: box(byText('of Prime or Ultra')),
          chipSepa: pill('Free SEPA deposits for a month'),
          chipBonus: pill('$10 card bonus'),
          chipDate: pill('Until Jan 16'),
          lockup: testId('SolidAdPanel-lockup'),
          card: testId('SolidCardArt'),
          stats: testId('SolidCardStats'),
        },
      }
    })

    expect(rects.confetti).toHaveLength(20)
    const panel = rects.panel
    const chipsBottom = Math.max(
      ...[rects.avoid.chipSepa, rects.avoid.chipBonus, rects.avoid.chipDate].map((r) => r.y + r.h),
    )
    const GAP = 4

    const problems: string[] = []
    for (const [index, piece] of rects.confetti.entries()) {
      const at = `piece ${index} (${Math.round(piece.x)},${Math.round(piece.y)})`
      // Inside the panel, in the margin area above the lockup.
      if (piece.x < panel.x || piece.x + piece.w > panel.x + panel.w)
        problems.push(`${at} outside the panel`)
      if (piece.y + piece.h > chipsBottom) problems.push(`${at} below the chips`)

      for (const [name, r] of Object.entries(rects.avoid)) {
        const intersects =
          piece.x < r.x + r.w + GAP &&
          piece.x + piece.w > r.x - GAP &&
          piece.y < r.y + r.h + GAP &&
          piece.y + piece.h > r.y - GAP
        if (intersects) problems.push(`${at} too close to ${name}`)
      }
    }
    expect(problems).toEqual([])
  })
}

test('SolidAdPanel CTA is a link that opens the Solid invite in a new tab and reports onCtaClick', async ({
  page,
  context,
}) => {
  await context.route('https://app.solid.xyz/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }),
  )
  await gotoStory(page, 'design-system-primitives-solidadpanel--callback-counter')

  const cta = page.locator('a[data-testid="SolidAdPanel-cta"]')
  await expect(cta).toHaveCount(1)
  await expect(cta).toHaveAttribute('href', CTA_URL)
  await expect(cta).toHaveAttribute('target', '_blank')
  await expect(cta).toHaveAttribute('rel', /noopener/)
  await expect(cta).toHaveAttribute('rel', /noreferrer/)
  await expect(page.getByTestId('SolidAdPanel-cta-count')).toHaveText('onCtaClick calls: 0')

  const popupPromise = page.context().waitForEvent('page')
  await cta.click()
  const popup = await popupPromise
  expect(popup.url()).toBe(CTA_URL)
  await popup.close()

  await expect(page.getByTestId('SolidAdPanel-cta-count')).toHaveText('onCtaClick calls: 1')
  await expect(page.getByTestId('SolidAdPanel-close-count')).toHaveText('onClose calls: 0')
})

test('SolidAdPanel close calls onClose only and leaves the panel mounted', async ({ page }) => {
  await gotoStory(page, 'design-system-primitives-solidadpanel--callback-counter')

  const close = page.getByTestId('SolidAdPanel-close')
  await expect(close).toHaveAttribute('aria-label', 'Close ad')
  const box = await close.boundingBox()
  expect(Math.round(box!.width)).toBe(32)
  expect(Math.round(box!.height)).toBe(32)

  await close.click()
  await expect(page.getByTestId('SolidAdPanel-close-count')).toHaveText('onClose calls: 1')
  await expect(page.getByTestId('SolidAdPanel-cta-count')).toHaveText('onCtaClick calls: 0')
  await expect(page.getByTestId('SolidAdPanel-panel')).toBeVisible()

  await close.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('SolidAdPanel-close-count')).toHaveText('onClose calls: 2')
})

test('SolidAdPanel close shows hover, press and focus states', async ({ page }) => {
  await gotoStory(page, 'design-system-primitives-solidadpanel--dark')
  const close = page.getByTestId('SolidAdPanel-close')

  const rest = await backgroundOf(page, 'SolidAdPanel-close')

  await close.hover()
  await expect.poll(() => backgroundOf(page, 'SolidAdPanel-close')).not.toBe(rest)
  const hover = await backgroundOf(page, 'SolidAdPanel-close')

  await page.mouse.down()
  await expect.poll(() => backgroundOf(page, 'SolidAdPanel-close')).not.toBe(hover)
  await page.mouse.up()

  await page.mouse.move(0, 0)
  await expect.poll(() => backgroundOf(page, 'SolidAdPanel-close')).toBe(rest)

  await close.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  await expect.poll(() => close.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
})

test('SolidAdPanel CTA shows hover, press and keyboard focus states', async ({ page }) => {
  await gotoStory(page, 'design-system-primitives-solidadpanel--dark')
  const cta = page.getByTestId('SolidAdPanel-cta')
  const ctaButton = page.locator('a[data-testid="SolidAdPanel-cta"] [role="presentation"]')
  const ctaOpacity = () => cta.evaluate((el) => getComputedStyle(el).opacity)

  expect(await ctaOpacity()).toBe('1')
  await cta.hover()
  await expect.poll(ctaOpacity).toBe('0.85')

  await page.mouse.down()
  await expect.poll(ctaOpacity).toBe('0.7')
  await page.mouse.move(0, 0)
  await page.mouse.up()

  await page.getByTestId('SolidAdPanel-close').focus()
  await page.keyboard.press('Tab')
  await expect(cta).toBeFocused()
  await expect
    .poll(() => ctaButton.evaluate((el) => getComputedStyle(el).outlineStyle))
    .toBe('solid')
})
