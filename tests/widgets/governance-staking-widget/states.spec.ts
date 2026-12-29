import { expect, test, type Page } from '@playwright/test'

const EVIDENCE_DIR = 'tests/widgets/governance-staking-widget/test-results'

async function openStory(page: Page, story: string): Promise<void> {
  await page.goto(
    `/iframe.html?id=qa-governancestakingwidget-runtime-fixtures--${story}&viewMode=story`,
  )
  await page.waitForLoadState('domcontentloaded')
}

async function capture(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${EVIDENCE_DIR}/${name}.png`, fullPage: true })
}

test('disconnected wallet is asked to connect', async ({ page }) => {
  await openStory(page, 'disconnected')
  await expect(page.getByRole('button', { name: 'Connect wallet' })).toBeEnabled()
  await capture(page, 'gsw-01-disconnected')
})

test('loading state', async ({ page }) => {
  await openStory(page, 'loading')
  await expect(page.getByText('Loading your staking positions')).toBeVisible()
  await capture(page, 'gsw-02-loading')
})

test('wallet without a stake sees the empty state', async ({ page }) => {
  await openStory(page, 'empty')
  await expect(page.getByText('No governance stake in this wallet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stake G$' })).toHaveCount(0)
  await capture(page, 'gsw-03-empty')
})

test('position shows stake, rewards and both actions', async ({ page }) => {
  await openStory(page, 'ready')
  const position = page.getByTestId('gsw-position-v2')
  await expect(position.getByText('Staked for GOOD')).toBeVisible()
  await expect(position.getByText('Ready to claim')).toBeVisible()
  await expect(position.getByRole('button', { name: 'Withdraw G$' })).toBeEnabled()
  await expect(position.getByRole('button', { name: 'Claim GOOD' })).toBeEnabled()
  await expect(page.getByTestId('gsw-deposit')).toHaveCount(0)
  await expect(page.getByTestId('gsw-wallet-balance')).toContainText('500.00')
  await capture(page, 'gsw-04-ready-dark')
})

test('position in the light theme', async ({ page }) => {
  await openStory(page, 'ready-light')
  await expect(page.getByTestId('gsw-position-v2')).toBeVisible()
  await capture(page, 'gsw-05-ready-light')
})

test('withdraw form validates the amount', async ({ page }) => {
  await openStory(page, 'ready')
  const position = page.getByTestId('gsw-position-v2')
  await position.getByRole('button', { name: 'Withdraw G$' }).click()
  const submit = position.getByRole('button', { name: 'Review' })
  const input = position.getByPlaceholder('0.00')
  await expect(submit).toBeDisabled()

  await input.fill('2500.01')
  await expect(position.getByText('This is more than the available amount.')).toBeVisible()
  await expect(submit).toBeDisabled()
  await capture(page, 'gsw-06-withdraw-exceeds-stake')

  await input.fill('1.234')
  await expect(position.getByText('Enter a G$ amount with up to 2 decimal places.')).toBeVisible()
  await expect(submit).toBeDisabled()

  await input.fill('625')
  await expect(submit).toBeEnabled()
  await capture(page, 'gsw-07-withdraw-valid')

  await position.getByRole('button', { name: 'Use max' }).click()
  await expect(input).toHaveValue('2500')
  await expect(submit).toBeEnabled()

  await input.fill('625')
  await submit.click()
  const review = position.getByTestId('gsw-review')
  await expect(review).toContainText('625.00 G$')
  await expect(review).toContainText('Current staking contract 0xB7C3…5546')
  await expect(review).toContainText('1,875.00 G$')
  await expect(review).toContainText('408.94 GOOD')
  await expect(position.getByRole('button', { name: 'Withdraw', exact: true })).toBeEnabled()
  await capture(page, 'gsw-23-withdraw-review')

  await position.getByRole('button', { name: 'Back' }).click()
  await expect(input).toHaveValue('625')
  await position.getByRole('button', { name: 'Cancel' }).click()
  await expect(position.getByRole('button', { name: 'Withdraw G$' })).toBeVisible()
})

test('retired contract keeps its rewards visible and marks claim unavailable', async ({ page }) => {
  await openStory(page, 'current-and-retired')
  const retired = page.getByTestId('gsw-position-v1')
  await expect(retired.getByText('Staked in the previous contract')).toBeVisible()
  await expect(retired.getByRole('button', { name: 'Withdraw G$' })).toBeEnabled()
  await expect(retired.getByRole('button', { name: 'Claim GOOD' })).toHaveCount(0)
  await expect(retired.getByRole('button', { name: 'Claim unavailable' })).toBeDisabled()
  await expect(retired.getByText('Unclaimed')).toBeVisible()
  await expect(retired).toContainText('36.2')
  await capture(page, 'gsw-08-current-and-retired')
})

test('wrong network disables actions and offers a switch', async ({ page }) => {
  await openStory(page, 'wrong-network')
  await expect(page.getByRole('button', { name: 'Switch to Fuse' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Withdraw G$' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Claim GOOD' })).toBeDisabled()
  await capture(page, 'gsw-09-wrong-network')
})

test('a failed network switch is explained under the warning', async ({ page }) => {
  await openStory(page, 'wrong-network-switch-failed')
  await expect(page.getByText('Your wallet could not switch to Fuse.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Switch to Fuse' })).toBeEnabled()
  await capture(page, 'gsw-20-network-switch-failed')
})

test('actions are locked while a transaction is in flight', async ({ page }) => {
  await openStory(page, 'awaiting-signature')
  await expect(page.getByText('Confirm the request in your wallet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw G$' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Dismiss' })).toHaveCount(0)
  await capture(page, 'gsw-10-awaiting-signature')

  await openStory(page, 'confirming')
  await expect(page.getByText('Waiting for Fuse to confirm the transaction.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claim GOOD' })).toBeDisabled()
  await capture(page, 'gsw-11-confirming')

  await openStory(page, 'confirming-delayed')
  await expect(page.getByText('Fuse is taking longer than usual.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw G$' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Dismiss' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'View transaction on Fuse Explorer' })).toBeVisible()
  await capture(page, 'gsw-19-confirming-delayed')
})

test('successful withdrawal links to the explorer', async ({ page }) => {
  await openStory(page, 'withdraw-success')
  await expect(page.getByText('625 G$ is back in your wallet.')).toBeVisible()
  const link = page.getByRole('link', { name: 'View transaction on Fuse Explorer' })
  await expect(link).toHaveAttribute('href', /^https:\/\/explorer\.fuse\.io\/tx\/0x[0-9a-f]{64}$/)
  await expect(link).toHaveAttribute('rel', /noopener/)
  await expect(page.getByRole('button', { name: 'Dismiss' })).toBeVisible()
  await capture(page, 'gsw-12-withdraw-success')
})

test('successful claim', async ({ page }) => {
  await openStory(page, 'claim-success')
  await expect(page.getByText('Your GOOD rewards are in your wallet.')).toBeVisible()
  await capture(page, 'gsw-13-claim-success')
})

test('rejected transaction explains what happened and unlocks actions', async ({ page }) => {
  await openStory(page, 'transaction-rejected')
  await expect(page.getByText('You rejected the request in your wallet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw G$' })).toBeEnabled()
  await capture(page, 'gsw-14-transaction-rejected')
})

test('load failure offers a retry', async ({ page }) => {
  await openStory(page, 'load-error')
  await expect(
    page.getByText('Your staking positions could not be loaded from Fuse.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled()
  await capture(page, 'gsw-15-load-error')
})

test('deposit form appears only when deposits are enabled', async ({ page }) => {
  await openStory(page, 'deposits-enabled')
  const deposit = page.getByTestId('gsw-deposit')
  await deposit.getByRole('button', { name: 'Stake G$' }).click()
  await deposit.getByPlaceholder('0.00').fill('500.01')
  await expect(deposit.getByText('This is more than the available amount.')).toBeVisible()
  await deposit.getByPlaceholder('0.00').fill('100')
  await deposit.getByRole('button', { name: 'Review' }).click()
  const review = deposit.getByTestId('gsw-review')
  await expect(review).toContainText('100.00 G$')
  await expect(review).toContainText('Approve, then stake')
  await expect(deposit.getByRole('button', { name: 'Stake', exact: true })).toBeEnabled()
  await capture(page, 'gsw-16-deposits-enabled')
})

test('outlined buttons keep a readable label on hover', async ({ page }) => {
  await openStory(page, 'deposits-enabled')
  const button = page.getByTestId('gsw-deposit').getByRole('button', { name: 'Stake G$' })
  await button.hover()
  const colors = await button.evaluate((element) => {
    const label = element.querySelector('span') ?? element
    return {
      fill: getComputedStyle(element).backgroundColor,
      text: getComputedStyle(label).color,
    }
  })
  expect(colors.fill).not.toBe(colors.text)
  expect(colors.fill).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
  await capture(page, 'gsw-22-outlined-button-hover')
})

test('mobile layout fits a 390px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openStory(page, 'current-and-retired')
  await expect(page.getByTestId('gsw-position-v2')).toBeVisible()
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
  await capture(page, 'gsw-17-mobile')
})

test('docs page renders the guide and its live examples', async ({ page }) => {
  await page.goto(
    '/iframe.html?viewMode=docs&id=widgets-governancestakingwidget-showcase--governancestakingwidget',
  )
  await expect(page.getByRole('heading', { name: 'GovernanceStakingWidget' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How to mount it' })).toBeVisible()
  await expect(page.getByText('Retired contract: claim unavailable')).toBeVisible()
  await expect(
    page.frameLocator('iframe').first().getByText('No injected wallet found'),
  ).toBeVisible()
  await expect(page.frameLocator('iframe').last().getByTestId('gsw-position-v1')).toBeVisible()
  await capture(page, 'gsw-18-docs-page')
})
