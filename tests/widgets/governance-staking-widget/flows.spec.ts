import { expect, test, type Page } from '@playwright/test'
import {
  FIXTURE_WALLET_ACCOUNT,
  OTHER_ACCOUNT,
  control,
  historyReads,
  mockCalls,
  openHistory,
  openPrompts,
  lagPosition,
  openReceipts,
  openStory,
  positionReads,
  replaceTransaction,
  setHistoryMode,
  setPosition,
  setPositionMode,
  setTabVisible,
  shot,
  startWithdraw,
  switchWalletAccount,
  switchWalletChain,
} from './helpers'

const GOOD = 10n ** 18n

type MockTimestamps = {
  __govMock: { failFirstTimestamp(on: boolean): void; timestampRequests(): string[][] }
}

const drawer = (page: Page) => page.getByTestId('gov-drawer')
const openDrawer = (page: Page) => page.locator('[data-testid="gov-drawer"][data-open="true"]')
const closeButton = (page: Page) => page.getByRole('button', { name: 'Close', exact: true })

test.describe('GovernanceStakingWidget withdraw and claim flows', () => {
  test('withdraw: review, confirm, mined, stake card updates', async ({ page }) => {
    await openStory(page, 'stake-present')
    await startWithdraw(page, '100')
    await expect(page.getByTestId('gov-drawer-title')).toHaveText('Withdraw G$')
    await expect(page.getByTestId('gov-drawer-amount')).toContainText('100.00 G$')
    await expect(page.getByTestId('gov-drawer-payout')).toContainText('12.40 GOOD')
    await expect(page.getByTestId('gov-drawer-after')).toContainText('700.00 G$')
    await shot(page, 'gsw-16-withdraw-review')

    await page.getByTestId('gov-drawer-confirm').click()
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Confirm in your wallet')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-notice')).toBeVisible()
    await expect(page.getByTestId('gov-staked')).toContainText('700.00')
    expect(await mockCalls(page)).toEqual([
      { kind: 'withdraw', amount: '10000', hash: expect.any(String) },
    ])
  })

  test('withdraw uses the exact amount and never sends zero', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '0.01')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    const calls = await mockCalls(page)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ kind: 'withdraw', amount: '1' })
  })

  test('claim: review shows the GOOD amount and the claim settles', async ({ page }) => {
    await openStory(page, 'stake-present')
    await page.getByTestId('gov-claim-open').click()
    await expect(page.getByTestId('gov-drawer-title')).toHaveText('Claim GOOD')
    await expect(page.getByTestId('gov-drawer-amount')).toContainText('12.40 GOOD')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-notice')).toBeVisible()
    await expect(page.getByTestId('gov-no-claim-note')).toBeVisible()
    await expect(page.getByTestId('gov-claim-open')).toHaveCount(0)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['claim'])
  })

  test('rejected in the wallet: inline message and Confirm stays available', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'reject')
    await expect(page.getByTestId('gov-drawer-rejected')).toContainText('Nothing was sent')
    await expect(page.getByTestId('gov-drawer-confirm')).toBeEnabled()
    await expect(page.getByTestId('gov-drawer-confirm')).toHaveText('Confirm')
    await expect(page.getByTestId('gov-drawer-cancel')).toBeVisible()
    await shot(page, 'gsw-17-drawer-rejected')
  })

  test('reverted on chain: inline error with explorer link and Try again', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
    await control(page, 'revert')
    const failed = page.getByTestId('gov-drawer-failed')
    await expect(failed).toContainText('did not complete')
    await expect(failed.getByRole('link')).toHaveAttribute('href', /explorer\.fuse\.io\/tx\/0x/)
    await expect(page.getByTestId('gov-drawer-confirm')).toHaveText('Try again')
    await shot(page, 'gsw-18-drawer-failed')
  })

  test('busy drawer shows progress inside Confirm', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Confirm in your wallet')
    await expect(page.getByTestId('gov-drawer-confirm')).toHaveAttribute('aria-busy', 'true')
    await control(page, 'confirm')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Withdrawing')
    await expect(page.getByTestId('gov-drawer-subtitle')).toHaveText(
      'Submitted. Waiting for confirmation on Fuse.',
    )
    await expect(page.getByTestId('gov-drawer-subtitle')).not.toContainText('Nothing is sent')
    await shot(page, 'gsw-19-drawer-busy')
  })
})

test.describe('GovernanceStakingWidget drawer closing and one transaction at a time', () => {
  test('Cancel is hidden while in flight; X closes the drawer and the transaction continues', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await expect(page.getByTestId('gov-drawer-cancel')).toBeVisible()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await expect(page.getByTestId('gov-drawer-cancel')).toHaveCount(0)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
    await expect(page.getByTestId('gov-drawer-cancel')).toHaveCount(0)

    await closeButton(page).click()
    await expect(openDrawer(page)).toHaveCount(0)
    expect(await openReceipts(page)).toBe(1)

    await openHistory(page)
    const pending = page.getByTestId('gov-history-row').first()
    await expect(pending).toHaveAttribute('data-status', 'pending')
    await expect(pending.getByTestId('gov-history-row-text')).toContainText('Withdrawing 100.00 G$')
    await expect(pending).toContainText('Pending')
    await shot(page, 'gsw-20-pending-history-row')
  })

  test('the backdrop also closes the drawer while in flight', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await expect(async () => {
      await page.mouse.click(215, 20)
      await expect(openDrawer(page)).toHaveCount(0, { timeout: 1_000 })
    }).toPass({ timeout: 10_000 })
    expect(await openPrompts(page)).toBe(1)
  })

  test('Cancel closes a review that was never confirmed and sends nothing', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-cancel').click()
    await expect(openDrawer(page)).toHaveCount(0)
    expect(await mockCalls(page)).toEqual([])
  })

  test('a second action reopens the in-flight transaction instead of starting another', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await closeButton(page).click()
    await expect(openDrawer(page)).toHaveCount(0)

    await page.getByTestId('gov-claim-open').click()
    await expect(page.getByTestId('gov-drawer-title')).toHaveText('Withdraw G$')
    await expect(page.getByTestId('gov-drawer-confirm')).toHaveAttribute('aria-busy', 'true')
    await closeButton(page).click()

    await page.getByTestId('gov-withdraw-open').click()
    await expect(page.getByTestId('gov-drawer-title')).toHaveText('Withdraw G$')
    await expect(page.getByTestId('gov-amount-step')).toHaveCount(0)
    expect(await mockCalls(page)).toHaveLength(1)
  })

  test('a failure after the drawer closed shows an inline card error with an explorer link', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
    await closeButton(page).click()
    await expect(openDrawer(page)).toHaveCount(0)

    await control(page, 'revert')
    const error = page.getByTestId('gov-card-error')
    await expect(error).toContainText('did not complete')
    await expect(error.getByRole('link')).toHaveAttribute('href', /explorer\.fuse\.io\/tx\/0x/)
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await expect(openDrawer(page)).toHaveCount(0)
    await shot(page, 'gsw-21-card-error-after-close')
  })

  test('a rejection after the drawer closed is reported on the card', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await closeButton(page).click()
    await control(page, 'reject')
    await expect(page.getByTestId('gov-card-error')).toContainText('Nothing was sent')
  })
})

test.describe('GovernanceStakingWidget stake flow (depositsEnabled)', () => {
  test('a rejected stake after a confirmed approve says the approval went through', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await control(page, 'mine')
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'reject')
    const rejected = page.getByTestId('gov-drawer-rejected')
    await expect(rejected).toContainText('Approval confirmed. The stake was not sent.')
    await expect(rejected).not.toContainText('Nothing was sent')
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve', 'stake'])
  })

  test('a failed stake send after a confirmed approve is reported on the card with the approval noted', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await control(page, 'mine')
    await expect.poll(() => openPrompts(page)).toBe(1)
    await closeButton(page).click()
    await control(page, 'failSend')
    await expect(page.getByTestId('gov-card-error')).toContainText(
      'Approval confirmed. The stake was not sent.',
    )
  })

  test('an injected browser wallet cannot block the fixture transaction', async ({ page }) => {
    await page.addInitScript(() => {
      ;(window as unknown as { ethereum: unknown }).ethereum = {
        request: async () => [],
        on() {},
        removeListener() {},
      }
    })
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['withdraw'])
  })

  test('approve then stake runs through the Stepper and updates the position', async ({ page }) => {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await expect(page.getByTestId('gov-amount-helper')).toContainText(
      '1,150.00 G$ stays in your wallet',
    )
    await page.getByTestId('gov-amount-review').click()

    await expect(page.getByTestId('gov-drawer-title')).toHaveText('Stake G$')
    await expect(drawer(page).getByText('Approve G$')).toBeVisible()
    await expect(drawer(page).getByText('Ready')).toBeVisible()
    await expect(drawer(page).getByText('Stake G$', { exact: true }).last()).toBeVisible()
    await shot(page, 'gsw-22-stake-review-stepper')

    await page.getByTestId('gov-drawer-confirm').click()
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Confirm in your wallet')
    await expect.poll(() => openPrompts(page)).toBe(1)
    expect(await mockCalls(page)).toMatchObject([{ kind: 'approve', amount: '10000' }])
    await shot(page, 'gsw-23-stake-approve-wallet')

    await control(page, 'confirm')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Approving')
    await control(page, 'mine')
    await expect.poll(() => openPrompts(page)).toBe(1)
    expect(await mockCalls(page)).toMatchObject([
      { kind: 'approve', amount: '10000' },
      { kind: 'stake', amount: '10000' },
    ])

    await control(page, 'confirm')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Staking')
    await control(page, 'mine')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-notice')).toBeVisible()
    await expect(page.getByTestId('gov-staked')).toContainText('900.00')
    await expect(page.getByTestId('gov-available')).toContainText('1,150.00')
    await shot(page, 'gsw-24-stake-confirmed')
  })

  test('an allowance that already covers the amount shows Approve as done and sends only the stake', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions-deposits-enabled-approved')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await expect(drawer(page).getByText('Approve G$')).toBeVisible()
    await expect(drawer(page).getByText('Completed')).toBeVisible()
    await expect(drawer(page).getByText('Ready')).toBeVisible()
    await expect(drawer(page).getByText('In progress')).toHaveCount(0)
    await shot(page, 'gsw-26-stake-review-already-approved')

    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await expect(drawer(page).getByText('In progress')).toBeVisible()
    expect(await mockCalls(page)).toMatchObject([{ kind: 'stake', amount: '10000' }])
    await control(page, 'confirm')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Staking')
    await control(page, 'mine')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-staked')).toContainText('900.00')
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['stake'])
  })

  test('a rejected approve sends no stake', async ({ page }) => {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'reject')
    await expect(page.getByTestId('gov-drawer-rejected')).toBeVisible()
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve'])
  })
})

test.describe('GovernanceStakingWidget slow and replaced transactions', () => {
  async function submitWithdraw(page: Page) {
    await openStory(page, 'manual-transactions')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
  }

  test('a receipt timeout keeps the transaction pending until it is mined', async ({ page }) => {
    await submitWithdraw(page)
    await control(page, 'timeoutReceipt')
    await expect(page.getByTestId('gov-drawer-subtitle')).toContainText('taking longer than usual')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Withdrawing')
    await expect(drawer(page).getByRole('link')).toHaveAttribute(
      'href',
      /explorer\.fuse\.io\/tx\/0x/,
    )
    await shot(page, 'gsw-28-drawer-taking-longer')

    await closeButton(page).click()
    await expect(openDrawer(page)).toHaveCount(0)
    await openHistory(page)
    await expect(page.getByTestId('gov-history-row').first()).toHaveAttribute(
      'data-status',
      'pending',
    )
    await page.getByText('Staking', { exact: true }).click()
    await expect(page.getByTestId('gov-card-error')).toHaveCount(0)
    await page.getByTestId('gov-withdraw-open').click()
    await expect(openDrawer(page)).toHaveCount(1)
    expect(await mockCalls(page)).toHaveLength(1)

    await control(page, 'mine')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-notice')).toBeVisible()
    await expect(page.getByTestId('gov-staked')).toContainText('700.00')
    await expect(page.getByTestId('gov-card-error')).toHaveCount(0)
  })

  test('one failed receipt check does not report an error and the mined result still lands', async ({
    page,
  }) => {
    await submitWithdraw(page)
    await control(page, 'failReceipt')
    await expect(page.getByTestId('gov-drawer-subtitle')).toContainText('taking longer than usual')
    await expect(page.getByTestId('gov-drawer-failed')).toHaveCount(0)
    await expect(page.getByTestId('gov-card-error')).toHaveCount(0)
    expect(await openReceipts(page)).toBe(1)

    await control(page, 'mine')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-notice')).toBeVisible()
    await expect(page.getByTestId('gov-staked')).toContainText('700.00')
    await expect(page.getByTestId('gov-card-error')).toHaveCount(0)
  })

  test('a slow approve keeps waiting and the stake is only requested after it is mined', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
    await control(page, 'timeoutReceipt')
    await expect(page.getByTestId('gov-drawer-subtitle')).toContainText('taking longer than usual')
    await expect(page.getByTestId('gov-drawer-confirm')).toContainText('Approving')
    await expect(page.getByTestId('gov-drawer-failed')).toHaveCount(0)
    expect(await openPrompts(page)).toBe(0)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve'])

    await control(page, 'mine')
    await expect.poll(() => openPrompts(page), { timeout: 10_000 }).toBe(1)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve', 'stake'])
    await control(page, 'confirm')
    await control(page, 'mine')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('gov-staked')).toContainText('900.00')
  })

  async function submitApprove(page: Page) {
    await openStory(page, 'manual-transactions-deposits-enabled')
    await page.getByTestId('gov-stake-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    await page.getByTestId('gov-amount-review').click()
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
  }

  test('switching account while the approve is pending sends no stake', async ({ page }) => {
    await submitApprove(page)
    await switchWalletAccount(page, OTHER_ACCOUNT)
    await control(page, 'mine')
    await expect.poll(() => openReceipts(page)).toBe(0)
    await page.waitForTimeout(1000)
    expect(await openPrompts(page)).toBe(0)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve'])
    await switchWalletAccount(page, FIXTURE_WALLET_ACCOUNT)
    await expect(page.getByTestId('gov-card-error')).toContainText('account changed', {
      timeout: 10_000,
    })
    expect(await openPrompts(page)).toBe(0)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve'])
  })

  test('the wrong-network message is gone once the wallet is back on Fuse', async ({ page }) => {
    await submitApprove(page)
    await switchWalletChain(page, 1)
    await expect(page.getByTestId('gov-wrong-network')).toBeVisible()
    await control(page, 'mine')
    await expect.poll(() => openReceipts(page)).toBe(0)
    await page.waitForTimeout(1000)
    await switchWalletChain(page, 122)
    await expect(page.getByTestId('gov-staked')).toBeVisible()
    await expect(page.getByTestId('gov-card-error')).toHaveCount(0)
    expect(await openPrompts(page)).toBe(0)
    expect((await mockCalls(page)).map((call) => call.kind)).toEqual(['approve'])
  })

  test('a transaction cancelled in the wallet is never reported as a success', async ({ page }) => {
    await submitWithdraw(page)
    await replaceTransaction(page, 'cancelled')
    const failed = page.getByTestId('gov-drawer-failed')
    await expect(failed).toContainText('cancelled in your wallet')
    await expect(failed.getByRole('link')).toHaveAttribute('href', /explorer\.fuse\.io\/tx\/0x/)
    await expect(page.getByTestId('gov-notice')).toHaveCount(0)
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await shot(page, 'gsw-29-drawer-cancelled-in-wallet')
  })

  test('a sped-up transaction follows the replacement hash and lands as a success', async ({
    page,
  }) => {
    await submitWithdraw(page)
    const [original] = await mockCalls(page)
    await replaceTransaction(page, 'repriced')
    await expect(openDrawer(page)).toHaveCount(0, { timeout: 10_000 })
    const notice = page.getByTestId('gov-notice')
    await expect(notice).toBeVisible()
    await expect(page.getByTestId('gov-staked')).toContainText('700.00')
    const href = await notice.getByRole('link').getAttribute('href')
    expect(href).toMatch(/explorer\.fuse\.io\/tx\/0x/)
    expect(href).not.toContain(original.hash as string)
  })

  test('a transaction swapped for a different one is reported as replaced', async ({ page }) => {
    await submitWithdraw(page)
    await replaceTransaction(page, 'replaced')
    await expect(page.getByTestId('gov-drawer-failed')).toContainText('replaced by a different one')
    await expect(page.getByTestId('gov-notice')).toHaveCount(0)
  })
})

test.describe('GovernanceStakingWidget History errors', () => {
  test('one failing block read keeps the other dates and Refresh retries only the missing one', async ({
    page,
  }) => {
    await openStory(page, 'history-long')
    await page.evaluate(() => {
      ;(window as unknown as MockTimestamps).__govMock.failFirstTimestamp(true)
    })
    await openHistory(page)
    const dates = page.getByTestId('gov-history-row-date')
    await expect(dates).toHaveCount(10)
    await expect(dates.filter({ hasText: 'Date unavailable' })).toHaveCount(1)
    await expect(dates.filter({ hasText: 'Loading date' })).toHaveCount(0)
    await expect(dates.filter({ hasNotText: /unavailable|Loading date/ })).toHaveCount(9)
    const first = await page.evaluate(() =>
      (window as unknown as MockTimestamps).__govMock.timestampRequests(),
    )
    expect(first).toHaveLength(1)
    expect(first[0]).toHaveLength(10)
    await shot(page, 'gsw-27-history-date-unavailable')

    await page.evaluate(() => {
      ;(window as unknown as MockTimestamps).__govMock.failFirstTimestamp(false)
    })
    await page.getByTestId('gov-history-refresh').click()
    await expect(dates.filter({ hasText: 'Date unavailable' })).toHaveCount(0)
    await expect(dates.filter({ hasNotText: /unavailable|Loading date/ })).toHaveCount(10)
    const all = await page.evaluate(() =>
      (window as unknown as MockTimestamps).__govMock.timestampRequests(),
    )
    expect(all).toHaveLength(2)
    expect(all[1]).toEqual([first[0][0]])
  })

  test('RPC error shows an error state and Try again recovers', async ({ page }) => {
    await openStory(page, 'history-load-error')
    await openHistory(page)
    await expect(page.getByTestId('gov-history-error')).toBeVisible()
    await expect(
      page.getByText('Your staking history could not be loaded from Fuse.'),
    ).toBeVisible()
    await expect(page.getByTestId('gov-history-row')).toHaveCount(0)
    await shot(page, 'gsw-25-history-error')

    const readsBefore = await historyReads(page)
    await setHistoryMode(page, 'ok')
    await page.getByTestId('gov-history-retry').click()
    await expect(page.getByTestId('gov-history-error')).toHaveCount(0)
    await expect(page.getByTestId('gov-history-row').first()).toBeVisible()
    expect(await historyReads(page)).toBe(readsBefore + 1)
  })

  test('a pending row does not hide a failed history load', async ({ page }) => {
    await openStory(page, 'manual-transactions')
    await setHistoryMode(page, 'error')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)
    await closeButton(page).click()
    await openHistory(page)
    await expect(page.getByTestId('gov-history-load-error')).toBeVisible()
    await expect(page.getByTestId('gov-history-row')).toHaveCount(1)
    await expect(page.getByText('Pending')).toBeVisible()

    await setHistoryMode(page, 'ok')
    await page.getByTestId('gov-history-refresh').click()
    await expect(page.getByTestId('gov-history-load-error')).toHaveCount(0)
    await expect(page.getByTestId('gov-history-row').nth(1)).toBeVisible()
  })

  test('a failed refresh keeps the rows already shown', async ({ page }) => {
    await openStory(page, 'stake-present')
    await openHistory(page)
    const rows = page.getByTestId('gov-history-row')
    await expect(rows.first()).toBeVisible()
    const count = await rows.count()
    await setHistoryMode(page, 'error')
    await page.getByTestId('gov-history-refresh').click()
    await expect(page.getByTestId('gov-history-refresh-error')).toBeVisible()
    await expect(rows).toHaveCount(count)
  })
})

test.describe('GovernanceStakingWidget live balances', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install()
  })

  const noSkeleton = (page: Page) => expect(page.getByTestId('gov-loading-stake')).toHaveCount(0)

  test('a late balance after a withdrawal is not accepted from an older block and lands when the node catches up', async ({
    page,
  }) => {
    await openStory(page, 'manual-transactions')
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await startWithdraw(page, '100')
    await page.getByTestId('gov-drawer-confirm').click()
    await expect.poll(() => openPrompts(page)).toBe(1)
    await control(page, 'confirm')
    await expect.poll(() => openReceipts(page)).toBe(1)

    await lagPosition(page, true)
    const readsBefore = await positionReads(page)
    await control(page, 'mine')
    await expect(page.getByTestId('gov-notice')).toBeVisible({ timeout: 10_000 })

    // The node still returns the pre-withdrawal balances: the card keeps asking, every 2 s.
    await page.clock.runFor(2000)
    await page.clock.runFor(2000)
    await page.clock.runFor(2000)
    await expect.poll(() => positionReads(page)).toBeGreaterThanOrEqual(readsBefore + 3)
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await noSkeleton(page)

    await lagPosition(page, false)
    await page.clock.runFor(2000)
    await expect(page.getByTestId('gov-staked')).toContainText('700.00')
    await expect(page.getByTestId('gov-no-claim-note')).toBeVisible()
    await noSkeleton(page)

    // Once the data has caught up the quick re-reads stop (the next regular refresh is 60 s away).
    const settled = await positionReads(page)
    await page.clock.runFor(10_000)
    expect(await positionReads(page)).toBe(settled)
  })

  test('claimable GOOD grows without a reload, quietly', async ({ page }) => {
    await openStory(page, 'stake-present')
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')
    const readsBefore = await positionReads(page)

    await setPosition(page, { claimable: ((1300n * GOOD) / 100n).toString() })
    await page.clock.fastForward(60_000)
    await expect(page.getByTestId('gov-claimable')).toContainText('13.00')
    expect(await positionReads(page)).toBeGreaterThan(readsBefore)
    await noSkeleton(page)

    await setPosition(page, { claimable: ((1350n * GOOD) / 100n).toString() })
    await page.clock.fastForward(60_000)
    await expect(page.getByTestId('gov-claimable')).toContainText('13.50')
  })

  test('refreshing does not disturb an open amount step', async ({ page }) => {
    await openStory(page, 'stake-present')
    await page.getByTestId('gov-withdraw-open').click()
    await page.getByTestId('gov-amount-input').fill('100')
    const readsBefore = await positionReads(page)

    await setPosition(page, { claimable: ((1500n * GOOD) / 100n).toString() })
    await page.clock.fastForward(60_000)
    await expect.poll(() => positionReads(page)).toBeGreaterThan(readsBefore)
    await expect(page.getByTestId('gov-amount-input')).toHaveValue('100')
    await expect(page.getByTestId('gov-amount-review')).toBeEnabled()
    await noSkeleton(page)

    await page.getByTestId('gov-amount-review').click()
    await expect(page.getByTestId('gov-drawer-payout')).toContainText('15.00 GOOD')
  })

  test('a failed background refresh keeps the last numbers and the next one recovers', async ({
    page,
  }) => {
    await openStory(page, 'stake-present')
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')
    const readsBefore = await positionReads(page)

    await setPositionMode(page, 'error')
    await page.clock.fastForward(60_000)
    await expect.poll(() => positionReads(page)).toBeGreaterThan(readsBefore)
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')
    await expect(page.getByTestId('gov-read-error')).toHaveCount(0)
    await noSkeleton(page)

    await setPositionMode(page, 'ok')
    await setPosition(page, { claimable: ((1400n * GOOD) / 100n).toString() })
    await page.clock.fastForward(60_000)
    await expect(page.getByTestId('gov-claimable')).toContainText('14.00')
  })

  test('the position is not refreshed while the tab is hidden and refreshes on return', async ({
    page,
  }) => {
    await openStory(page, 'stake-present')
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')
    await setTabVisible(page, false)
    const hiddenReads = await positionReads(page)
    await setPosition(page, { claimable: ((1600n * GOOD) / 100n).toString() })
    await page.clock.fastForward(150_000)
    expect(await positionReads(page)).toBe(hiddenReads)
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')

    await setTabVisible(page, true)
    await expect(page.getByTestId('gov-claimable')).toContainText('16.00')
    expect(await positionReads(page)).toBe(hiddenReads + 1)
  })
})
