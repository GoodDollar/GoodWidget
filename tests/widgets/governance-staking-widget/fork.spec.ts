import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const FORK_RPC_URL = 'http://127.0.0.1:8546'
const EVIDENCE_DIR = 'tests/widgets/governance-staking-widget/test-results'
const STAKING_V2 = '0xB7C3e738224625289C573c54d402E9Be46205546'
const STAKING_V1 = '0xFAF457Fb4A978Be059506F6CD41f9B30fCa753b0'
const CURRENT_STAKER = '0x6458941ddd4eab65716296935090ae62b9796c30'
const RETIRED_STAKER = '0x105CD8B5595dE4A8AB875ce170dbc9059148F3af'
const USERS_SELECTOR = '0xa87430ba'
const TRANSACTION_TIMEOUT_MS = 60_000

test.skip(!process.env.GSW_FORK, 'needs a local Fuse fork: set GSW_FORK=1')
test.describe.configure({ mode: 'serial' })

async function rpc(request: APIRequestContext, method: string, params: unknown[]) {
  const response = await request.post(FORK_RPC_URL, {
    data: { jsonrpc: '2.0', id: 1, method, params },
  })
  const { result } = await response.json()
  return result as string
}

let untouched = ''

test.beforeAll(async ({ request }) => {
  untouched = await rpc(request, 'evm_snapshot', [])
})

test.afterAll(async ({ request }) => {
  await rpc(request, 'evm_revert', [untouched])
})

async function stakedRaw(
  request: APIRequestContext,
  staking: string,
  account: string,
): Promise<bigint> {
  const result = await rpc(request, 'eth_call', [
    { to: staking, data: `${USERS_SELECTOR}${account.slice(2).padStart(64, '0')}` },
    'latest',
  ])
  return BigInt(`0x${result.slice(2, 66)}`)
}

function toDisplay(raw: bigint): string {
  const digits = raw.toString().padStart(3, '0')
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`
}

function grouped(amount: string): string {
  const [whole, fraction] = amount.split('.')
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`
}

async function openFork(page: Page, args: string): Promise<void> {
  await page.goto(
    `/iframe.html?id=qa-governancestakingwidget-fuse-fork--simulated-staker&viewMode=story&args=${args}`,
  )
  await expect(page.getByTestId('gsw-ready')).toBeVisible({ timeout: TRANSACTION_TIMEOUT_MS })
}

async function capture(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${EVIDENCE_DIR}/${name}.png`, fullPage: true })
}

test('current contract: rejected request, claim, partial and full withdraw', async ({
  page,
  request,
}) => {
  const startStake = await stakedRaw(request, STAKING_V2, CURRENT_STAKER)
  expect(startStake).toBeGreaterThan(0n)

  await openFork(page, 'staker:current;rejectTransactions:!true')
  const position = page.getByTestId('gsw-position-v2')
  await expect(position).toContainText(grouped(toDisplay(startStake)))
  await position.getByRole('button', { name: 'Claim GOOD' }).click()
  await expect(page.getByText('You rejected the request in your wallet.')).toBeVisible()
  await expect(position.getByRole('button', { name: 'Claim GOOD' })).toBeEnabled()
  expect(await stakedRaw(request, STAKING_V2, CURRENT_STAKER)).toBe(startStake)
  await capture(page, 'gsw-fork-01-rejected')

  await openFork(page, 'staker:current')
  await capture(page, 'gsw-fork-02-live-position')
  await position.getByRole('button', { name: 'Claim GOOD' }).click()
  await expect(page.getByText('Your GOOD rewards are in your wallet.')).toBeVisible({
    timeout: TRANSACTION_TIMEOUT_MS,
  })
  await expect(page.getByRole('link', { name: 'View transaction on Fuse Explorer' })).toBeVisible()
  await capture(page, 'gsw-fork-03-claimed')
  await page.getByRole('button', { name: 'Dismiss' }).click()

  const partial = startStake / 4n
  await position.getByRole('button', { name: 'Withdraw G$' }).click()
  await position.getByPlaceholder('0.00').fill(toDisplay(partial))
  await position.getByRole('button', { name: 'Review' }).click()
  await position.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await expect(page.getByText('is back in your wallet.')).toBeVisible({
    timeout: TRANSACTION_TIMEOUT_MS,
  })
  expect(await stakedRaw(request, STAKING_V2, CURRENT_STAKER)).toBe(startStake - partial)
  await expect(position).toContainText(grouped(toDisplay(startStake - partial)))
  await capture(page, 'gsw-fork-04-partial-withdraw')
  await page.getByRole('button', { name: 'Dismiss' }).click()

  await position.getByRole('button', { name: 'Withdraw G$' }).click()
  await position.getByRole('button', { name: 'Use max' }).click()
  await position.getByRole('button', { name: 'Review' }).click()
  await position.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await expect(page.getByText('is back in your wallet.')).toBeVisible({
    timeout: TRANSACTION_TIMEOUT_MS,
  })
  expect(await stakedRaw(request, STAKING_V2, CURRENT_STAKER)).toBe(0n)
  await capture(page, 'gsw-fork-05-full-withdraw')
})

test('current contract: deposit with deposits enabled', async ({ page, request }) => {
  const before = await stakedRaw(request, STAKING_V2, CURRENT_STAKER)
  await page.goto(
    '/iframe.html?id=qa-governancestakingwidget-fuse-fork--simulated-staker&viewMode=story&args=staker:current;depositsEnabled:!true',
  )
  const deposit = page.getByTestId('gsw-deposit')
  await expect(deposit).toBeVisible({ timeout: TRANSACTION_TIMEOUT_MS })
  await deposit.getByRole('button', { name: 'Stake G$' }).click()
  await deposit.getByPlaceholder('0.00').fill('100')
  await deposit.getByRole('button', { name: 'Review' }).click()
  await deposit.getByRole('button', { name: 'Stake', exact: true }).click()
  await expect(page.getByText('100 G$ is now staked.')).toBeVisible({
    timeout: TRANSACTION_TIMEOUT_MS,
  })
  expect(await stakedRaw(request, STAKING_V2, CURRENT_STAKER)).toBe(before + 10000n)
  await capture(page, 'gsw-fork-06-deposit')
})

test('retired contract: withdraw, claim unavailable', async ({ page, request }) => {
  const startStake = await stakedRaw(request, STAKING_V1, RETIRED_STAKER)
  expect(startStake).toBeGreaterThan(0n)

  await openFork(page, 'staker:retired')
  const position = page.getByTestId('gsw-position-v1')
  await expect(position).toContainText(grouped(toDisplay(startStake)))
  await expect(position.getByRole('button', { name: 'Claim unavailable' })).toBeDisabled()
  await capture(page, 'gsw-fork-07-retired-position')

  await position.getByRole('button', { name: 'Withdraw G$' }).click()
  await position.getByRole('button', { name: 'Use max' }).click()
  await position.getByRole('button', { name: 'Review' }).click()
  await position.getByRole('button', { name: 'Withdraw', exact: true }).click()
  await expect(page.getByText('is back in your wallet.')).toBeVisible({
    timeout: TRANSACTION_TIMEOUT_MS,
  })
  expect(await stakedRaw(request, STAKING_V1, RETIRED_STAKER)).toBe(0n)
  await capture(page, 'gsw-fork-08-retired-withdrawn')
})
