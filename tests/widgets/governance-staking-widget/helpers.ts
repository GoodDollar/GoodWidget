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
  setPositionMode(mode: 'ok' | 'error' | 'loading'): void
  setPosition(position: Record<string, bigint>): void
  lagPosition(lag: boolean): void
  releasePosition(): void
  positionReads(): number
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

export async function positionReads(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as MockWindow).__govMock.positionReads())
}

export async function setPositionMode(page: Page, mode: 'ok' | 'error' | 'loading'): Promise<void> {
  await page.evaluate(
    (next) => (window as unknown as MockWindow).__govMock.setPositionMode(next),
    mode,
  )
}

/** Changes the on-chain position; amounts are base-unit decimal strings. */
export async function setPosition(page: Page, position: Record<string, string>): Promise<void> {
  await page.evaluate((next) => {
    const parsed = Object.fromEntries(
      Object.entries(next).map(([key, value]) => [key, BigInt(value)]),
    )
    ;(window as unknown as MockWindow).__govMock.setPosition(parsed)
  }, position)
}

/** A lagging RPC keeps serving the position as of now, from an older block. */
export async function lagPosition(page: Page, lag: boolean): Promise<void> {
  await page.evaluate((next) => {
    const mock = (window as unknown as MockWindow).__govMock
    if (next) mock.lagPosition(true)
    else mock.releasePosition()
  }, lag)
}

export async function setTabVisible(page: Page, visible: boolean): Promise<void> {
  await page.evaluate((next) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (next ? 'visible' : 'hidden'),
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }, visible)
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

export const OTHER_ACCOUNT = '0x9aC7f1d3B2a4E6c8D0f2A4b6C8e0D2f4A6b8C0e2'
export const FIXTURE_WALLET_ACCOUNT = '0x4Ec1B2e5b1B7C8c0E5E3d7a0C2f1c5d7a9B8e6F3'

type FixtureWindow = { __govFixture: { setAccount(a: string): void; setChain(id: number): void } }

/** Moves the fixture wallet to another account, as the extension would. */
export async function switchWalletAccount(page: Page, account: string): Promise<void> {
  await page.evaluate(
    (next) => (window as unknown as FixtureWindow).__govFixture.setAccount(next),
    account,
  )
}

export async function switchWalletChain(page: Page, chainId: number): Promise<void> {
  await page.evaluate(
    (next) => (window as unknown as FixtureWindow).__govFixture.setChain(next),
    chainId,
  )
}
