import { expect, type Page } from '@playwright/test'

const PREFIX = 'qa-governancestakingwidget-runtime-fixtures'
const SHOTS = 'tests/widgets/governance-staking-widget/test-results'

export const story = (id: string) => `/iframe.html?id=${PREFIX}--${id}&viewMode=story`

export async function openStory(page: Page, id: string): Promise<void> {
  await page.setViewportSize({ width: 430, height: 900 })
  await page.goto(story(id))
  await expect(page.getByTestId('gov-root')).toBeVisible({ timeout: 20_000 })
}

export async function shot(page: Page, name: string): Promise<void> {
  // Evidence only: let the drawer slide-in animation settle before capturing.
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

interface Controls {
  confirm(): void
  reject(): void
  failSend(): void
  mine(): void
  revert(): void
  failReceipt(): void
  timeoutReceipt(): void
  replace(reason: 'repriced' | 'cancelled' | 'replaced'): void
  calls(): Array<{ kind: string; amount: string | null; hash: string | null }>
  openPrompts(): number
  openReceipts(): number
  historyReads(): number
  setHistoryMode(mode: 'ok' | 'error' | 'loading'): void
}

type MockWindow = { __govMock: Controls }
type ControlCall =
  | 'confirm'
  | 'reject'
  | 'failSend'
  | 'mine'
  | 'revert'
  | 'failReceipt'
  | 'timeoutReceipt'

export async function control(page: Page, call: ControlCall): Promise<void> {
  await page.evaluate((name) => {
    ;(window as unknown as MockWindow).__govMock[name]()
  }, call)
}

export async function replaceTransaction(
  page: Page,
  reason: 'repriced' | 'cancelled' | 'replaced',
): Promise<void> {
  await page.evaluate((next) => (window as unknown as MockWindow).__govMock.replace(next), reason)
}

export async function mockCalls(
  page: Page,
): Promise<Array<{ kind: string; amount: string | null; hash: string | null }>> {
  return page.evaluate(() => (window as unknown as MockWindow).__govMock.calls())
}

export async function openPrompts(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as MockWindow).__govMock.openPrompts())
}

export async function openReceipts(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as MockWindow).__govMock.openReceipts())
}

export async function historyReads(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as MockWindow).__govMock.historyReads())
}

export async function setHistoryMode(page: Page, mode: 'ok' | 'error' | 'loading'): Promise<void> {
  await page.evaluate(
    (next) => (window as unknown as MockWindow).__govMock.setHistoryMode(next),
    mode,
  )
}

export async function openHistory(page: Page): Promise<void> {
  await page.getByText('History', { exact: true }).click()
  await expect(page.getByTestId('gov-history')).toBeVisible()
}

export async function startWithdraw(page: Page, amount: string): Promise<void> {
  await page.getByTestId('gov-withdraw-open').click()
  await page.getByTestId('gov-amount-input').fill(amount)
  await page.getByTestId('gov-amount-review').click()
  await expect(page.getByTestId('gov-drawer')).toBeVisible()
}
