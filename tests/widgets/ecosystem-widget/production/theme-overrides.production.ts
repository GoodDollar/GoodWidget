import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Chunk = { file: string; owners: string[]; dynamic: boolean }
type Fixture = HTMLElement & Record<string, unknown>

const ORIGIN = 'http://127.0.0.1:4178'
const VAR = '--gw-ReserveSwapShell-borderColor'

test('--gw-* overrides apply to a lazily loaded Reserve widget on first load and on later runtime changes, without loading disabled widgets', async ({ page }) => {
  const chunks: Chunk[] = JSON.parse(readFileSync(resolve(__dirname, 'dist/widget-chunks.json'), 'utf8'))
  const widgetCode = (id: string) => chunks.filter((chunk) => chunk.owners.includes(id)).map((chunk) => chunk.file)
  for (const id of ['citizen-claim', 'goodreserve', 'streaming', 'ai-credits']) {
    expect(widgetCode(id), `no widget-owned chunk for ${id}`).not.toEqual([])
  }

  const requested = new Set<string>()
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin === ORIGIN) requested.add(url.pathname.replace(/^\//, ''))
  })
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === ORIGIN ? route.continue() : route.abort(),
  )

  await page.goto('/element.html')
  await page.evaluate((cssVar) => {
    const widget = document.querySelector('gw-ecosystem-widget') as Fixture
    // The host sets the variable before Reserve code has been requested.
    widget.style.setProperty(cssVar, 'rgb(255, 0, 0)')
    widget.widgets = ['citizen-claim', 'goodreserve']
    widget.addressOverride = '0x1111111111111111111111111111111111111111'
    widget.chainIdOverride = 42220
    widget.provider = (window as unknown as { productionProvider: unknown }).productionProvider
  }, VAR)

  const element = page.locator('gw-ecosystem-widget')
  await expect(element.getByText(/^Citizen Claim v/)).toBeVisible()
  expect(widgetCode('goodreserve').filter((file) => requested.has(file)), 'Reserve requested before selection').toEqual([])

  await element.getByRole('navigation').getByRole('button', { name: 'Reserve', exact: true }).click()
  const shell = element.getByTestId('GoodReserveWidget-shell')
  await expect(shell).toBeVisible()
  await expect(shell).toHaveCSS('border-top-color', 'rgb(255, 0, 0)')

  await page.evaluate((cssVar) => {
    (document.querySelector('gw-ecosystem-widget') as Fixture).style.setProperty(cssVar, 'rgb(0, 0, 255)')
  }, VAR)
  await expect(shell).toHaveCSS('border-top-color', 'rgb(0, 0, 255)')

  await page.waitForLoadState('networkidle')
  for (const id of ['streaming', 'ai-credits']) {
    expect(widgetCode(id).filter((file) => requested.has(file)), `disabled ${id} was requested`).toEqual([])
  }
})
