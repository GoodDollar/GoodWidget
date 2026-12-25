import { expect, test } from '@playwright/test'
import { openHistory, openStory, shot } from './helpers'

test.describe('GovernanceStakingWidget states', () => {
  test('disconnected shows the connect card and no stake actions', async ({ page }) => {
    await openStory(page, 'disconnected')
    await expect(page.getByTestId('gov-connect')).toBeVisible()
    await expect(page.getByText('Connect your wallet')).toBeVisible()
    await expect(page.getByTestId('gov-connect-button')).toBeEnabled()
    await expect(page.getByTestId('gov-withdraw-open')).toHaveCount(0)
    await shot(page, 'gsw-01-disconnected')
  })

  test('wrong network offers only the switch action', async ({ page }) => {
    await openStory(page, 'wrong-network')
    await expect(page.getByTestId('gov-wrong-network')).toBeVisible()
    await expect(page.getByTestId('gov-switch-network')).toBeVisible()
    await expect(page.getByTestId('gov-withdraw-open')).toHaveCount(0)
    await expect(page.getByTestId('gov-claim-open')).toHaveCount(0)
    await shot(page, 'gsw-02-wrong-network')
  })

  test('loading shows skeletons and no numbers', async ({ page }) => {
    await openStory(page, 'loading')
    await expect(page.getByTestId('gov-loading-summary')).toBeVisible()
    await expect(page.getByTestId('gov-loading-stake')).toBeVisible()
    await expect(page.getByTestId('gov-withdraw-open')).toHaveCount(0)
    await shot(page, 'gsw-03-loading')
  })

  test('read error shows a retry and no stale numbers', async ({ page }) => {
    await openStory(page, 'read-error')
    await expect(page.getByTestId('gov-read-error')).toBeVisible()
    await expect(page.getByText("Couldn't load your stake")).toBeVisible()
    await expect(page.getByTestId('gov-read-retry')).toBeVisible()
    await expect(page.getByTestId('gov-summary')).toHaveCount(0)
    await shot(page, 'gsw-04-read-error')
  })

  test('connected without a stake shows the empty card and no stake button', async ({ page }) => {
    await openStory(page, 'no-stake')
    await expect(page.getByTestId('gov-empty')).toBeVisible()
    await expect(page.getByText('No staking position')).toBeVisible()
    await expect(page.getByTestId('gov-stake-open')).toHaveCount(0)
    await expect(page.getByTestId('gov-withdraw-open')).toHaveCount(0)
    await shot(page, 'gsw-05-no-stake')
  })

  test('stake present shows balances, Withdraw and Claim GOOD', async ({ page }) => {
    await openStory(page, 'stake-present')
    await expect(page.getByTestId('gov-stake-card')).toBeVisible()
    await expect(page.getByTestId('gov-available')).toContainText('1,250.00')
    await expect(page.getByTestId('gov-total-staked')).toContainText('800.00')
    await expect(page.getByTestId('gov-staked')).toContainText('800.00')
    await expect(page.getByTestId('gov-claimable')).toContainText('12.40')
    await expect(page.getByTestId('gov-withdraw-open')).toBeEnabled()
    await expect(page.getByTestId('gov-claim-open')).toBeEnabled()
    await expect(page.getByTestId('gov-stake-open')).toHaveCount(0)
    await expect(page.getByTestId('widget-version')).toContainText('Governance Staking v')
    await shot(page, 'gsw-06-stake-present')
  })

  test('stake present in light theme keeps the action labels readable', async ({ page }) => {
    await openStory(page, 'stake-present-light')
    const withdraw = page.getByTestId('gov-withdraw-open')
    await expect(withdraw).toBeVisible()
    const labelColor = await withdraw
      .getByText('Withdraw')
      .evaluate((el) => getComputedStyle(el).color)
    expect(labelColor).not.toBe('rgb(255, 255, 255)')
    await shot(page, 'gsw-07-stake-present-light')
  })

  test('no claimable GOOD shows a note instead of a Claim button', async ({ page }) => {
    await openStory(page, 'no-claimable')
    await expect(page.getByTestId('gov-no-claim-note')).toBeVisible()
    await expect(page.getByTestId('gov-claim-open')).toHaveCount(0)
    await expect(page.getByTestId('gov-withdraw-open')).toBeEnabled()
    await shot(page, 'gsw-08-no-claimable')
  })

  test('embedded mode hides wallet controls', async ({ page }) => {
    await openStory(page, 'embedded')
    await expect(page.getByTestId('gov-stake-card')).toBeVisible()
    await expect(page.getByTestId('gov-wallet-state')).toHaveCount(0)
    await shot(page, 'gsw-09-embedded')
  })

  test('embedded without a wallet waits for the host and shows no connect controls', async ({
    page,
  }) => {
    await openStory(page, 'embedded-no-wallet')
    await expect(page.getByTestId('gov-host-waiting')).toBeVisible()
    await expect(page.getByText('Waiting for your wallet')).toBeVisible()
    await expect(page.getByTestId('gov-connect')).toHaveCount(0)
    await expect(page.getByTestId('gov-connect-button')).toHaveCount(0)
    await expect(page.getByTestId('gov-wallet-state')).toHaveCount(0)
    await expect(page.getByTestId('gov-withdraw-open')).toHaveCount(0)
    await shot(page, 'gsw-embedded-waiting')
  })

  test('Stake is hidden unless depositsEnabled', async ({ page }) => {
    await openStory(page, 'stake-present')
    await expect(page.getByTestId('gov-stake-open')).toHaveCount(0)
    await openStory(page, 'deposits-enabled')
    await expect(page.getByTestId('gov-stake-open')).toBeVisible()
    await shot(page, 'gsw-10-deposits-enabled')
  })
})

test.describe('GovernanceStakingWidget withdraw amount step', () => {
  test('validates zero, rounds-to-zero, too many decimals and above staked', async ({ page }) => {
    await openStory(page, 'stake-present')
    await page.getByTestId('gov-withdraw-open').click()
    await expect(page.getByTestId('gov-amount-step')).toBeVisible()
    await expect(page.getByTestId('gov-amount-review')).toBeDisabled()
    await shot(page, 'gsw-11-withdraw-amount-empty')

    const input = page.getByTestId('gov-amount-input')
    const helper = page.getByTestId('gov-amount-helper')
    const review = page.getByTestId('gov-amount-review')

    await input.fill('0')
    await expect(helper).toHaveText('Enter an amount greater than 0')
    await expect(review).toBeDisabled()

    await input.fill('0.004')
    await expect(helper).toHaveText('The smallest amount is 0.01 G$')
    await expect(review).toBeDisabled()

    await input.fill('12.345')
    await expect(helper).toHaveText('G$ supports up to 2 decimal places')
    await expect(review).toBeDisabled()

    await input.fill('abc')
    await expect(helper).toHaveText('Enter a valid number')
    await expect(review).toBeDisabled()

    for (const typed of ['1,5', '1,50', '10,00']) {
      await input.fill(typed)
      await expect(helper).toHaveText('Use a dot for decimals, for example 1.5')
      await expect(review).toBeDisabled()
    }

    await input.fill('1,000')
    await expect(helper).toHaveText('This is more than you have available')
    await expect(review).toBeDisabled()

    await input.fill('800.01')
    await expect(helper).toHaveText('This is more than you have available')
    await expect(review).toBeDisabled()
    await shot(page, 'gsw-12-withdraw-amount-error')

    await input.fill('100')
    await expect(helper).toHaveText('Partial withdrawal: 700.00 G$ stays staked')
    await expect(review).toBeEnabled()
  })

  test('Max fills the whole stake and says it is a full withdrawal', async ({ page }) => {
    await openStory(page, 'stake-present')
    await page.getByTestId('gov-withdraw-open').click()
    await page.getByTestId('gov-amount-max').click()
    await expect(page.getByTestId('gov-amount-input')).toHaveValue('800.00')
    await expect(page.getByTestId('gov-amount-helper')).toContainText('Full withdrawal')
    await expect(page.getByTestId('gov-amount-review')).toBeEnabled()
    await shot(page, 'gsw-13-withdraw-amount-max')
  })

  test('Back returns to the stake card without opening a drawer', async ({ page }) => {
    await openStory(page, 'stake-present')
    await page.getByTestId('gov-withdraw-open').click()
    await page.getByTestId('gov-amount-back').click()
    await expect(page.getByTestId('gov-stake-card')).toBeVisible()
    await expect(page.getByTestId('gov-drawer')).toHaveCount(0)
  })
})

test.describe('GovernanceStakingWidget History tab', () => {
  test('lists rows with dates, pages by 10 and shows the staking history title', async ({
    page,
  }) => {
    await openStory(page, 'history-long')
    await openHistory(page)
    await expect(page.getByText('Staking history')).toBeVisible()
    await expect(page.getByTestId('gov-history-row')).toHaveCount(10)
    await expect(page.getByTestId('gov-history-row-date').first()).not.toBeEmpty()
    await expect(page.getByTestId('gov-history-row').first()).not.toContainText('Current')
    await expect(page.getByTestId('gov-history-row').first()).not.toContainText('Pending')
    await shot(page, 'gsw-14-history')
    await page.getByTestId('gov-history-show-more').click()
    await expect(page.getByTestId('gov-history-row')).toHaveCount(20)
    await page.getByTestId('gov-history-show-more').click()
    await expect(page.getByTestId('gov-history-row')).toHaveCount(25)
    await expect(page.getByTestId('gov-history-show-more')).toHaveCount(0)
  })

  test('empty history says so', async ({ page }) => {
    await openStory(page, 'history-empty')
    await openHistory(page)
    await expect(page.getByTestId('gov-history-empty')).toBeVisible()
    await expect(page.getByText('No staking activity yet')).toBeVisible()
    await shot(page, 'gsw-15-history-empty')
  })

  test('History is not reachable while disconnected', async ({ page }) => {
    await openStory(page, 'disconnected')
    await page.getByText('History', { exact: true }).click({ force: true })
    await expect(page.getByTestId('gov-history')).toHaveCount(0)
    await expect(page.getByTestId('gov-connect')).toBeVisible()
  })
})
