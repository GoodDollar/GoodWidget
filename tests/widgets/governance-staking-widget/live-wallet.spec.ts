import { expect, test, type Page } from '@playwright/test'

const STORY = '/iframe.html?id=widgets-governancestakingwidget-showcase--injected-wallet'
const STAKER = '0x6458941ddd4eab65716296935090ae62b9796c30'
const OTHER_ACCOUNT = '0x105cd8b5595de4a8ab875ce170dbc9059148f3af'
const STAKING_V2 = '0xb7c3e738224625289c573c54d402e9be46205546'
const TRANSACTION_HASH = `0x${'ab'.repeat(32)}`
const BLOCK_HASH = `0x${'cd'.repeat(32)}`
const USERS_SELECTOR = '0xa87430ba'
const PENDING_REWARD_SELECTOR = '0xc6710629'
const BALANCE_SELECTOR = '0x70a08231'
const GOOD = 10n ** 18n
const SETTLE_TIMEOUT_MS = 45_000
const READS_PER_REFRESH = 5

test.setTimeout(90_000)

interface FuseState {
  staked: Record<string, bigint>
  pendingRewards: bigint
  walletBalance: bigint
  receipt: 'pending' | 'success'
  receiptUnavailable: boolean
  readsUnavailable: boolean
  blockNumber: number
  reads: number
}

interface RpcCall {
  id: number
  method: string
  params: [{ to: string; data: string }]
}

interface WalletOptions {
  account: string | null
  connectionDeclined?: boolean
}

function word(value: bigint): string {
  return value.toString(16).padStart(64, '0')
}

function readContract(fuse: FuseState, { to, data }: RpcCall['params'][0]): string {
  const selector = data.slice(0, 10)
  const account = `0x${data.slice(34, 74)}`
  const isCurrentStaking = to.toLowerCase() === STAKING_V2
  if (selector === USERS_SELECTOR) {
    const staked = isCurrentStaking ? (fuse.staked[account] ?? 0n) : 0n
    return `0x${word(staked)}${word(0n)}${word(0n)}${word(0n)}`
  }
  if (selector === PENDING_REWARD_SELECTOR) {
    const hasStake = isCurrentStaking && (fuse.staked[account] ?? 0n) > 0n
    return `0x${word(hasStake ? fuse.pendingRewards : 0n)}`
  }
  if (selector === BALANCE_SELECTOR) return `0x${word(fuse.walletBalance)}`
  return `0x${word(0n)}`
}

function answer(fuse: FuseState, call: RpcCall): { result: unknown } | { error: unknown } {
  switch (call.method) {
    case 'eth_chainId':
      return { result: '0x7a' }
    case 'eth_blockNumber':
      fuse.blockNumber += 1
      return { result: `0x${fuse.blockNumber.toString(16)}` }
    case 'eth_call':
      fuse.reads += 1
      return { result: readContract(fuse, call.params[0]) }
    case 'eth_getTransactionByHash':
      return {
        result: {
          hash: TRANSACTION_HASH,
          from: STAKER,
          to: STAKING_V2,
          nonce: '0x1',
          input: '0x',
          value: '0x0',
          gas: '0x5208',
          gasPrice: '0x1',
          type: '0x0',
          blockHash: null,
          blockNumber: null,
          transactionIndex: null,
        },
      }
    case 'eth_getTransactionReceipt':
      if (fuse.receipt === 'pending') return { result: null }
      return {
        result: {
          transactionHash: TRANSACTION_HASH,
          blockHash: BLOCK_HASH,
          blockNumber: '0x1',
          transactionIndex: '0x0',
          status: '0x1',
          from: STAKER,
          to: STAKING_V2,
          contractAddress: null,
          gasUsed: '0x1',
          cumulativeGasUsed: '0x1',
          effectiveGasPrice: '0x1',
          logs: [],
          logsBloom: '0x',
          type: '0x0',
        },
      }
    case 'eth_getBlockByNumber':
      return {
        result: { number: '0x1', hash: BLOCK_HASH, timestamp: '0x1', transactions: [] },
      }
    default:
      return { error: { code: -32601, message: `Unsupported method ${call.method}` } }
  }
}

function isUnavailable(fuse: FuseState, { method }: RpcCall): boolean {
  return (
    (fuse.readsUnavailable && method === 'eth_call') ||
    (fuse.receiptUnavailable && method === 'eth_getTransactionReceipt')
  )
}

async function mockFuse(page: Page, overrides: Partial<FuseState> = {}): Promise<FuseState> {
  const fuse: FuseState = {
    staked: { [STAKER]: 10_000n },
    pendingRewards: GOOD / 2n,
    walletBalance: 50_000n,
    receipt: 'pending',
    receiptUnavailable: false,
    readsUnavailable: false,
    blockNumber: 1,
    reads: 0,
    ...overrides,
  }
  await page.route(/rpc\.fuse\.io|fuse\.drpc\.org/, async (route) => {
    const body = route.request().postDataJSON() as RpcCall | RpcCall[]
    if ([body].flat().some((call) => isUnavailable(fuse, call))) {
      await route.fulfill({ status: 503 })
      return
    }
    const reply = (call: RpcCall) => ({ jsonrpc: '2.0', id: call.id, ...answer(fuse, call) })
    await route.fulfill({ json: Array.isArray(body) ? body.map(reply) : reply(body) })
  })
  return fuse
}

async function installWallet(page: Page, options: WalletOptions): Promise<void> {
  await page.addInitScript(
    ({ account, connectionDeclined, transactionHash }) => {
      const listeners: Record<string, Array<(value: unknown) => void>> = {}
      let accounts = account ? [account] : []
      const emit = (event: string, value: unknown) =>
        (listeners[event] ?? []).forEach((listener) => listener(value))

      Object.assign(window, {
        switchWalletAccount: (next: string) => {
          accounts = [next]
          emit('accountsChanged', accounts)
        },
        ethereum: {
          on: (event: string, listener: (value: unknown) => void) => {
            listeners[event] = [...(listeners[event] ?? []), listener]
          },
          removeListener: (event: string, listener: (value: unknown) => void) => {
            listeners[event] = (listeners[event] ?? []).filter((entry) => entry !== listener)
          },
          request: async ({ method }: { method: string }) => {
            if (method === 'eth_accounts') return accounts
            if (method === 'eth_requestAccounts') {
              if (connectionDeclined) throw { code: 4001, message: 'User rejected the request.' }
              return accounts
            }
            if (method === 'eth_chainId') return '0x7a'
            if (method === 'eth_sendTransaction') return transactionHash
            throw { code: 4200, message: `Unsupported method ${method}` }
          },
        },
      })
    },
    { ...options, transactionHash: TRANSACTION_HASH },
  )
}

async function submitWithdrawal(page: Page, amount: string): Promise<void> {
  await page.getByRole('button', { name: 'Withdraw G$' }).click()
  await page.getByLabel('Amount in G$').fill(amount)
  await page.getByRole('button', { name: 'Review' }).click()
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click()
}

test('keeps a submitted withdrawal locked while its receipt cannot be read', async ({ page }) => {
  const fuse = await mockFuse(page)
  await installWallet(page, { account: STAKER })
  await page.goto(STORY)
  await expect(page.getByTestId('gsw-ready')).toBeVisible()

  fuse.receiptUnavailable = true
  await submitWithdrawal(page, '20')

  await expect(page.getByText('Fuse is taking longer than usual.')).toBeVisible({
    timeout: SETTLE_TIMEOUT_MS,
  })
  await expect(page.getByTestId('gsw-transaction-error')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Claim GOOD' })).toBeDisabled()

  fuse.staked[STAKER] = 8_000n
  fuse.receipt = 'success'
  fuse.receiptUnavailable = false

  await expect(page.getByTestId('gsw-transaction-success')).toBeVisible({
    timeout: SETTLE_TIMEOUT_MS,
  })
  await expect(page.getByTestId('gsw-position-v2')).toContainText('80.00')
})

test('shows the new account after the wallet changes during a transaction', async ({ page }) => {
  const fuse = await mockFuse(page)
  await installWallet(page, { account: STAKER })
  await page.goto(STORY)
  await expect(page.getByTestId('gsw-ready')).toBeVisible()

  await submitWithdrawal(page, '20')
  await expect(page.getByTestId('gsw-transaction-confirming')).toBeVisible()

  await page.evaluate(
    (next) =>
      (window as unknown as { switchWalletAccount: (account: string) => void }).switchWalletAccount(
        next,
      ),
    OTHER_ACCOUNT,
  )
  await expect(page.getByTestId('gsw-empty')).toBeVisible()

  const readsBeforeReceipt = fuse.reads
  fuse.receipt = 'success'
  await expect(page.getByTestId('gsw-transaction-success')).toBeVisible({
    timeout: SETTLE_TIMEOUT_MS,
  })
  await expect.poll(() => fuse.reads).toBeGreaterThanOrEqual(readsBeforeReceipt + READS_PER_REFRESH)

  await expect(page.getByTestId('gsw-empty')).toBeVisible()
  await expect(page.getByTestId('gsw-position-v2')).toHaveCount(0)
})

test('reports a stake whose balance check fails', async ({ page }) => {
  const fuse = await mockFuse(page)
  await installWallet(page, { account: STAKER })
  await page.goto(`${STORY}&args=depositsEnabled:true`)
  await expect(page.getByTestId('gsw-ready')).toBeVisible()

  await page.getByRole('button', { name: 'Stake G$' }).click()
  await page.getByLabel('Amount in G$').fill('10')
  await page.getByRole('button', { name: 'Review' }).click()
  fuse.readsUnavailable = true
  await page.getByRole('button', { name: 'Stake', exact: true }).click()

  await expect(page.getByText('Stake 10 G$: not completed')).toBeVisible({
    timeout: SETTLE_TIMEOUT_MS,
  })
})

test('refreshes rewards while the widget stays open', async ({ page }) => {
  await page.clock.install()
  const fuse = await mockFuse(page)
  await installWallet(page, { account: STAKER })
  await page.goto(STORY)
  await expect(page.getByTestId('gsw-position-v2')).toContainText('0.5')

  fuse.pendingRewards = (GOOD * 3n) / 2n
  await page.clock.fastForward(31_000)

  await expect(page.getByTestId('gsw-position-v2')).toContainText('1.5')
})

test('explains a declined wallet connection', async ({ page }) => {
  await mockFuse(page)
  await installWallet(page, { account: null, connectionDeclined: true })
  await page.goto(STORY)

  await page.getByRole('button', { name: 'Connect wallet' }).click()

  await expect(page.getByText('You declined the connection in your wallet.')).toBeVisible()
})
