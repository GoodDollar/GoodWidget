import { expect, test } from '@playwright/test'

test('custom element updates properties after connection and switches widgets in shadow DOM', async ({ page }) => {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === 'http://127.0.0.1:4178' ? route.continue() : route.abort(),
  )
  await page.goto('/element.html')
  const element = page.locator('gw-ecosystem-widget')
  expect(await element.evaluate((widget) => widget.shadowRoot !== null)).toBe(true)
  await expect(element.getByText('No widgets are enabled.')).toBeVisible()
  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.widgets = ['citizen-claim', 'goodreserve']
    widget.addressOverride = null
    widget.chainIdOverride = 42220
    widget.provider = (window as unknown as { productionProvider: unknown }).productionProvider
    widget.nativeMode = false
  })
  await expect(element.getByText('Connect your wallet to continue.')).toBeVisible()
  await expect(element.getByRole('button', { name: 'Connect Wallet' })).toBeVisible()

  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.nativeMode = true
  })
  await expect(element.getByText('Waiting for the host wallet.')).toBeVisible()
  await expect(element.getByRole('button', { name: 'Connect Wallet' })).toHaveCount(0)

  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.addressOverride = undefined
  })
  await expect(element.locator('[aria-label="Connected wallet 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"]')).toBeVisible()

  const address = '0x1111111111111111111111111111111111111111'
  await page.evaluate((value) => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.addressOverride = value
  }, address)
  await expect(element.locator(`[aria-label="Connected wallet ${address}"]`)).toBeVisible()
  await expect(element.getByText(/^Citizen Claim v/)).toBeVisible()

  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.chainIdOverride = 8453
  })
  await expect(element.getByText('Claim is not supported on chain 8453.', { exact: false })).toBeVisible()
  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.chainIdOverride = 42220
  })
  await expect(element.getByText(/^Citizen Claim v/)).toBeVisible()

  const navigation = element.getByRole('navigation')
  await navigation.getByRole('button', { name: 'Reserve', exact: true }).click()
  await expect(navigation.getByRole('button', { name: 'Reserve', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(element.getByText(/^GoodReserve v/)).toBeVisible()
  await expect(element.getByText(/^Citizen Claim v/)).toHaveCount(0)

  await page.evaluate(() => {
    const widget = document.querySelector('gw-ecosystem-widget') as HTMLElement & Record<string, unknown>
    widget.widgets = ['streaming']
  })
  await expect(element.getByRole('navigation')).toHaveCount(0)
  await expect(element.getByText(/^Streaming v/)).toBeVisible()
  await expect(element.getByText(/^GoodReserve v/)).toHaveCount(0)
})

type Fixture = HTMLElement & Record<string, unknown>

async function connectedElement(page: import('@playwright/test').Page, tag = 'gw-ecosystem-widget') {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === 'http://127.0.0.1:4178' ? route.continue() : route.abort(),
  )
  await page.goto('/element.html')
  await page.evaluate((name) => {
    const widget = document.querySelector(name) as Fixture
    widget.widgets = ['citizen-claim', 'goodreserve', 'streaming', 'ai-credits']
    widget.addressOverride = '0x1111111111111111111111111111111111111111'
    widget.chainIdOverride = 42220
    widget.provider = (window as unknown as { productionProvider: unknown }).productionProvider
  }, tag)
  const element = page.locator(tag)
  await expect(element.getByRole('navigation')).toBeVisible()
  return element
}

test('contentMaxWidth on the element widens the outer shell past the 480px default', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const element = await connectedElement(page)
  const slotWidth = () => element.evaluate((widget) =>
    widget.shadowRoot!.querySelector('[data-testid="ecosystem-widget-slot"]')!.getBoundingClientRect().width)
  await expect.poll(slotWidth).toBe(480)
  await page.evaluate(() => {
    (document.querySelector('gw-ecosystem-widget') as Fixture).contentMaxWidth = 960
  })
  await expect.poll(slotWidth).toBe(960)
})

test('a custom tag registered after the default tag renders its own shell', async ({ page }) => {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === 'http://127.0.0.1:4178' ? route.continue() : route.abort(),
  )
  await page.goto('/element.html')
  const result = await page.evaluate(() => {
    const register = (window as unknown as { registerEcosystemWidget: (tag?: string) => string }).registerEcosystemWidget
    const tag = register('gw-ecosystem-custom')
    register('gw-ecosystem-custom')
    const custom = document.createElement(tag) as Fixture
    document.body.append(custom)
    return {
      tag,
      defaultStillDefined: customElements.get('gw-ecosystem-widget') !== undefined,
      distinctConstructors: customElements.get(tag) !== customElements.get('gw-ecosystem-widget'),
      shadow: custom.shadowRoot !== null,
    }
  })
  expect(result).toEqual({ tag: 'gw-ecosystem-custom', defaultStillDefined: true, distinctConstructors: true, shadow: true })
  await expect(page.locator('gw-ecosystem-custom').getByText('No widgets are enabled.')).toBeVisible()
})

for (const viewport of [{ width: 390, height: 700 }, { width: 1280, height: 640 }]) {
  test(`header and navigation stay visible while long widget content scrolls (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const element = await connectedElement(page)
    const slot = element.locator('[data-testid="ecosystem-widget-slot"]')
    await slot.evaluate((node) => {
      const filler = document.createElement('div')
      filler.style.height = '3000px'
      filler.style.flexShrink = '0'
      filler.textContent = 'Injected tall widget content'
      node.append(filler)
    })
    const navigation = element.getByRole('navigation')
    const bounds = async () => ({
      nav: await navigation.boundingBox(),
      host: await element.boundingBox(),
      scroll: await slot.evaluate((node) => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight, top: node.scrollTop })),
    })
    const before = await bounds()
    expect(before.scroll.scrollHeight).toBeGreaterThan(before.scroll.clientHeight)
    expect(before.nav!.y + before.nav!.height).toBeLessThanOrEqual(viewport.height + 1)
    expect(before.host!.height).toBeLessThanOrEqual(viewport.height + 1)
    await slot.evaluate((node) => { node.scrollTop = node.scrollHeight })
    const after = await bounds()
    expect(after.scroll.top).toBeGreaterThan(0)
    expect(after.nav!.y).toBeCloseTo(before.nav!.y, 0)
    await expect(navigation).toBeInViewport()
    await expect(element.getByText('GoodDollar Ecosystem')).toBeInViewport()
  })
}
