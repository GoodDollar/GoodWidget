import { expect, test, type Page } from '@playwright/test'
import { installReserveRpcMock } from './mockReserveRpc'

const storyUrl = (id: string) =>
  `/iframe.html?id=widgets-goodreservewidget-showcase--${id}&viewMode=story`
const STORY = storyUrl('injected-wallet')
const CELO_ONLY_STORY = storyUrl('injected-wallet-celo-only')
const BOTH_CHAINS_STORY = storyUrl('injected-wallet-both-chains')

interface MockWallet {
  chainId: string
  switchError: number | null
  waitForSwitch: Promise<void> | null
  releaseSwitch: (() => void) | null
  ignoreSwitch: boolean
  /** When set, a switch request silently lands here instead of on the requested chain. */
  landOnChainId: string | null
  switchRequests: string[]
  signingRequests: string[]
  signingChainIds: string[]
  changeChain: (chainId: string, emit?: boolean) => void
}

declare global {
  interface Window {
    reserveMockWallet: MockWallet
  }
}

async function openInjectedWallet(page: Page, chainId = '0xa4ec', story = STORY) {
  const rpc = await installReserveRpcMock(page)
  await page.addInitScript((initialChainId) => {
    const listeners = new Map<string, Set<(value: unknown) => void>>()
    const wallet: MockWallet = {
      chainId: initialChainId,
      switchError: null,
      waitForSwitch: null,
      releaseSwitch: null,
      ignoreSwitch: false,
      landOnChainId: null,
      switchRequests: [],
      signingRequests: [],
      signingChainIds: [],
      changeChain(nextChainId, emit = true) {
        wallet.chainId = nextChainId
        if (emit) listeners.get('chainChanged')?.forEach((listener) => listener(nextChainId))
      },
    }
    window.reserveMockWallet = wallet
    Object.defineProperty(window, 'ethereum', {
      value: {
        on(event: string, listener: (value: unknown) => void) {
          const set = listeners.get(event) ?? new Set()
          set.add(listener)
          listeners.set(event, set)
        },
        removeListener(event: string, listener: (value: unknown) => void) {
          listeners.get(event)?.delete(listener)
        },
        async request({ method, params }: { method: string; params?: [{ chainId: string }] }) {
          if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
            return ['0x0000000000000000000000000000000000000001']
          }
          if (method === 'eth_chainId') return wallet.chainId
          if (method === 'wallet_switchEthereumChain') {
            const requestedChainId = params?.[0].chainId
            if (!requestedChainId) throw new Error('Missing requested chain')
            wallet.switchRequests.push(requestedChainId)
            await wallet.waitForSwitch
            if (wallet.switchError !== null) {
              throw Object.assign(new Error('Mock wallet rejected request'), {
                code: wallet.switchError,
              })
            }
            // Some connectors report the new chain only via a live read.
            if (!wallet.ignoreSwitch)
              wallet.changeChain(wallet.landOnChainId ?? requestedChainId, false)
            return null
          }
          if (method.includes('sendTransaction') || method.includes('sign')) {
            // Record the request and the chain it would be signed on, then decline it.
            wallet.signingRequests.push(method)
            wallet.signingChainIds.push(wallet.chainId)
            throw Object.assign(new Error('Mock wallet rejected request'), { code: 4001 })
          }
          throw new Error(`Unexpected wallet request: ${method}`)
        },
      },
    })
  }, chainId)

  await page.goto(story)
  await expect(page.getByTestId('GoodReserveWidget-injected-wallet')).toBeVisible({
    timeout: 30_000,
  })
  return rpc
}

const celo = (page: Page) => page.getByTestId('GoodReserveWidget-network-42220')
const xdc = (page: Page) => page.getByTestId('GoodReserveWidget-network-50')
const primary = (page: Page) => page.getByTestId('GoodReserveWidget-primary-cta')
const errorMessage = (page: Page) => page.getByTestId('GoodReserveWidget-network-error')
const input = (page: Page) => page.locator('input').first()

test('renders the confirmed wallet chain and reconciles injected switches without events', async ({
  page,
}) => {
  await openInjectedWallet(page)
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  await input(page).fill('10')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
  ).toBeVisible()
  await page.evaluate(() => {
    const wallet = window.reserveMockWallet
    wallet.waitForSwitch = new Promise((resolve) => {
      wallet.releaseSwitch = resolve
    })
  })
  await xdc(page).click()
  await expect(page.getByRole('status')).toContainText('Switching to XDC')
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(primary(page)).toBeDisabled()
  await page.evaluate(() => {
    window.reserveMockWallet.releaseSwitch?.()
  })

  await expect(xdc(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(input(page)).toHaveValue('')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-from').getByText('USDC', { exact: true }),
  ).toBeVisible()
  await input(page).fill('10')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('200.00', { exact: true }),
  ).toBeVisible()

  await celo(page).click()
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(input(page)).toHaveValue('')
  expect(await page.evaluate(() => window.reserveMockWallet.switchRequests)).toEqual([
    '0x32',
    '0xa4ec',
  ])
})

test('keeps the wallet chain and gives a manual recovery for refused or unconfirmed switches', async ({
  page,
}) => {
  await openInjectedWallet(page)
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  for (const [code, copy] of [
    [4001, 'Network switch cancelled'],
    [4902, 'XDC is not added'],
    [4200, 'Switch to XDC in your wallet'],
    [-32002, 'A network request is already open'],
  ] as const) {
    await page.evaluate((value) => {
      window.reserveMockWallet.switchError = value
    }, code)
    await xdc(page).click()
    await expect(errorMessage(page)).toContainText(copy)
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  }

  await page.evaluate(() => {
    window.reserveMockWallet.switchError = null
    window.reserveMockWallet.ignoreSwitch = true
  })
  await xdc(page).click()
  await expect(errorMessage(page)).toContainText('Your wallet did not confirm XDC')
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')

  // The wallet can still be switched manually from outside the widget.
  await page.evaluate(() => {
    window.reserveMockWallet.changeChain('0x32')
  })
  await expect(xdc(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(errorMessage(page)).toHaveCount(0)
})

test('can recover from an unsupported starting network with the existing switch CTA', async ({
  page,
}) => {
  await openInjectedWallet(page, '0x7a')
  await expect(primary(page)).toHaveText('Switch Network')
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(xdc(page)).toHaveAttribute('aria-pressed', 'false')
  await primary(page).click()
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => window.reserveMockWallet.switchRequests)).toEqual(['0xa4ec'])
})

test('does not sign a Celo quote when the injected wallet changed silently to XDC', async ({
  page,
}) => {
  await openInjectedWallet(page)
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  await input(page).fill('10')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
  ).toBeVisible()
  await primary(page).click()
  await expect(page.getByTestId('GoodReserveWidget-confirm-dialog')).toBeVisible()
  await page.evaluate(() => {
    window.reserveMockWallet.changeChain('0x32', false)
  })
  await page.getByTestId('GoodReserveWidget-confirm-cta').click()
  await expect(xdc(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(input(page)).toHaveValue('')
  expect(await page.evaluate(() => window.reserveMockWallet.signingRequests)).toEqual([])
})

// Celo-only host config ({ goodreserve: [42220] }). Chain 50 (XDC) is excluded, and the
// story's preferred chain is XDC, so any leak shows up as an XDC selector, request or swap.
const signingState = (page: Page) =>
  page.evaluate(() => ({
    requests: window.reserveMockWallet.signingRequests,
    chains: window.reserveMockWallet.signingChainIds,
    switches: window.reserveMockWallet.switchRequests,
  }))

async function reviewCeloSwap(page: Page) {
  await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
  await input(page).fill('10')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
  ).toBeVisible()
  await primary(page).click()
  await expect(page.getByTestId('GoodReserveWidget-confirm-dialog')).toBeVisible()
}

test.describe('host chain allowlist', () => {
  test('Celo-only config shows only Celo in the network selector', async ({ page }) => {
    await openInjectedWallet(page, '0xa4ec', CELO_ONLY_STORY)
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(xdc(page)).toHaveCount(0)
  })

  test('Celo-only config never asks the wallet to switch to the excluded preferred chain', async ({
    page,
  }) => {
    await openInjectedWallet(page, '0x7a', CELO_ONLY_STORY)
    await expect(primary(page)).toHaveText('Switch Network')
    await primary(page).click()
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
    expect((await signingState(page)).switches).toEqual(['0xa4ec'])
  })

  test('Celo-only config does not offer or quote an XDC swap when the wallet is already on XDC', async ({
    page,
  }) => {
    const rpc = await openInjectedWallet(page, '0x32', CELO_ONLY_STORY)
    await expect(primary(page)).toHaveText('Switch Network')
    await expect(xdc(page)).toHaveCount(0)
    // No XDC SDK bootstrap and no quote, even when an amount is typed.
    await input(page).fill('10')
    await page.waitForTimeout(1_500)
    await expect(primary(page)).toBeDisabled()
    expect(rpc.calls.filter((call) => call.chain === 'xdc')).toEqual([])
    expect((await signingState(page)).requests).toEqual([])
  })

  test('Celo-only config recovers from XDC by switching to Celo, not the preferred XDC', async ({
    page,
  }) => {
    await openInjectedWallet(page, '0x32', CELO_ONLY_STORY)
    await expect(primary(page)).toHaveText('Switch Network')
    await primary(page).click()
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
    expect((await signingState(page)).switches).toEqual(['0xa4ec'])
  })

  test('Celo-only config refuses an XDC chain that the wallet reports without chainChanged', async ({
    page,
  }) => {
    const rpc = await openInjectedWallet(page, '0x7a', CELO_ONLY_STORY)
    await expect(primary(page)).toHaveText('Switch Network')
    // The wallet says yes to Celo but lands on XDC and never emits chainChanged.
    await page.evaluate(() => {
      window.reserveMockWallet.landOnChainId = '0x32'
    })
    await primary(page).click()
    await expect(page.getByTestId('GoodReserveWidget-network-error')).toContainText(
      'did not confirm Celo',
    )
    await expect(primary(page)).toHaveText('Switch Network')
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(xdc(page)).toHaveCount(0)
    await page.waitForTimeout(1_500)
    expect(rpc.calls.filter((call) => call.chain === 'xdc')).toEqual([])
    expect((await signingState(page)).requests).toEqual([])
  })

  test('Celo-only config refuses to execute a swap after a silent change to XDC', async ({
    page,
  }) => {
    const rpc = await openInjectedWallet(page, '0xa4ec', CELO_ONLY_STORY)
    await reviewCeloSwap(page)
    await page.evaluate(() => {
      window.reserveMockWallet.changeChain('0x32', false)
    })
    await page.getByTestId('GoodReserveWidget-confirm-cta').click()
    await expect(primary(page)).toHaveText('Switch Network')
    await expect(xdc(page)).toHaveCount(0)
    await page.waitForTimeout(1_500)
    expect(rpc.calls.filter((call) => call.chain === 'xdc')).toEqual([])
    expect((await signingState(page)).requests).toEqual([])
  })

  test('Celo-only config still executes a Celo swap normally', async ({ page }) => {
    await openInjectedWallet(page, '0xa4ec', CELO_ONLY_STORY)
    await reviewCeloSwap(page)
    await page.getByTestId('GoodReserveWidget-confirm-cta').click()
    // The wallet receives the Celo approval/swap request, so only the excluded chain is blocked.
    await expect
      .poll(async () => (await signingState(page)).requests)
      .toEqual(['eth_sendTransaction'])
    expect((await signingState(page)).chains).toEqual(['0xa4ec'])
    await expect(xdc(page)).toHaveCount(0)
  })

  test('both-chain config keeps both networks, switching and XDC swaps', async ({ page }) => {
    await openInjectedWallet(page, '0xa4ec', BOTH_CHAINS_STORY)
    await expect(celo(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(xdc(page)).toBeVisible()
    await xdc(page).click()
    await expect(xdc(page)).toHaveAttribute('aria-pressed', 'true')
    await input(page).fill('10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('200.00', { exact: true }),
    ).toBeVisible()
    await primary(page).click()
    await page.getByTestId('GoodReserveWidget-confirm-cta').click()
    await expect
      .poll(async () => (await signingState(page)).requests)
      .toEqual(['eth_sendTransaction'])
    expect((await signingState(page)).chains).toEqual(['0x32'])
    expect((await signingState(page)).switches).toEqual(['0x32'])
  })

  test('no config keeps both networks and an XDC swap', async ({ page }) => {
    await openInjectedWallet(page, '0x32')
    await expect(xdc(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(celo(page)).toBeVisible()
    await input(page).fill('10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('200.00', { exact: true }),
    ).toBeVisible()
    await primary(page).click()
    await page.getByTestId('GoodReserveWidget-confirm-cta').click()
    await expect
      .poll(async () => (await signingState(page)).requests)
      .toEqual(['eth_sendTransaction'])
    expect((await signingState(page)).chains).toEqual(['0x32'])
  })
})
