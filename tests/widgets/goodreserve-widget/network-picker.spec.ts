import { expect, test, type Page } from '@playwright/test'
import { installReserveRpcMock } from './mockReserveRpc'

const STORY = '/iframe.html?id=widgets-goodreservewidget-showcase--injected-wallet&viewMode=story'

interface MockWallet {
  chainId: string
  switchError: number | null
  waitForSwitch: Promise<void> | null
  releaseSwitch: (() => void) | null
  ignoreSwitch: boolean
  switchRequests: string[]
  signingRequests: string[]
  changeChain: (chainId: string, emit?: boolean) => void
}

declare global {
  interface Window {
    reserveMockWallet: MockWallet
  }
}

async function openInjectedWallet(page: Page, chainId = '0xa4ec') {
  await installReserveRpcMock(page)
  await page.addInitScript((initialChainId) => {
    const listeners = new Map<string, Set<(value: unknown) => void>>()
    const wallet: MockWallet = {
      chainId: initialChainId,
      switchError: null,
      waitForSwitch: null,
      releaseSwitch: null,
      ignoreSwitch: false,
      switchRequests: [],
      signingRequests: [],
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
            if (!wallet.ignoreSwitch) wallet.changeChain(requestedChainId, false)
            return null
          }
          if (method.includes('sendTransaction') || method.includes('sign'))
            wallet.signingRequests.push(method)
          throw new Error(`Unexpected wallet request: ${method}`)
        },
      },
    })
  }, chainId)

  await page.goto(STORY)
  await expect(page.getByTestId('GoodReserveWidget-injected-wallet')).toBeVisible({
    timeout: 30_000,
  })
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
