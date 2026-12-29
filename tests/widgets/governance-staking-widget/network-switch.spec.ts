import { expect, test, type Page } from '@playwright/test'

const EVIDENCE_DIR = 'tests/widgets/governance-staking-widget/test-results'
const STAKER = '0x6458941ddd4eab65716296935090ae62b9796c30'

interface WalletOptions {
  rejectAddChain: boolean
  switchesOnAdd?: boolean
}

async function installWalletWithoutFuse(page: Page, options: WalletOptions): Promise<void> {
  await page.addInitScript(
    ({ account, rejectAddChain, switchesOnAdd }) => {
      const listeners: Record<string, Array<(value: unknown) => void>> = {}
      let chainId = '0x1'
      let knowsFuse = false
      const calls: Array<{ method: string; params: unknown }> = []
      const emit = (event: string, value: unknown) =>
        (listeners[event] ?? []).forEach((listener) => listener(value))

      Object.assign(window, {
        walletCalls: calls,
        ethereum: {
          on: (event: string, listener: (value: unknown) => void) => {
            listeners[event] = [...(listeners[event] ?? []), listener]
          },
          removeListener: (event: string, listener: (value: unknown) => void) => {
            listeners[event] = (listeners[event] ?? []).filter((entry) => entry !== listener)
          },
          request: async ({ method, params }: { method: string; params?: unknown }) => {
            calls.push({ method, params })
            if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
            if (method === 'eth_chainId') return chainId
            if (method === 'wallet_switchEthereumChain') {
              if (!knowsFuse) throw { code: 4902, message: 'Unrecognized chain ID "0x7a".' }
              chainId = '0x7a'
              emit('chainChanged', chainId)
              return null
            }
            if (method === 'wallet_addEthereumChain') {
              if (rejectAddChain) throw { code: 4001, message: 'User rejected the request.' }
              knowsFuse = true
              if (!switchesOnAdd) return null
              chainId = '0x7a'
              emit('chainChanged', chainId)
              return null
            }
            throw { code: 4200, message: `Unsupported method ${method}` }
          },
        },
      })
    },
    {
      account: STAKER,
      rejectAddChain: options.rejectAddChain,
      switchesOnAdd: options.switchesOnAdd ?? true,
    },
  )
  await page.goto('/iframe.html?id=widgets-governancestakingwidget-showcase--injected-wallet')
}

function walletCalls(page: Page): Promise<Array<{ method: string; params: unknown }>> {
  return page.evaluate(
    () =>
      (window as unknown as { walletCalls: Array<{ method: string; params: unknown }> })
        .walletCalls,
  )
}

test('adds Fuse to a wallet that does not know it, then switches', async ({ page }) => {
  await installWalletWithoutFuse(page, { rejectAddChain: false })
  await page.getByRole('button', { name: 'Switch to Fuse' }).click()
  await expect(page.getByText('Your wallet is on another network')).toHaveCount(0)

  const added = (await walletCalls(page)).find((call) => call.method === 'wallet_addEthereumChain')
  expect(added?.params).toEqual([
    {
      chainId: '0x7a',
      chainName: 'Fuse',
      nativeCurrency: { name: 'Fuse', symbol: 'FUSE', decimals: 18 },
      rpcUrls: ['https://rpc.fuse.io', 'https://fuse.drpc.org'],
      blockExplorerUrls: ['https://explorer.fuse.io'],
    },
  ])
})

test('switches to Fuse when the wallet adds it without switching', async ({ page }) => {
  await installWalletWithoutFuse(page, { rejectAddChain: false, switchesOnAdd: false })
  await page.getByRole('button', { name: 'Switch to Fuse' }).click()
  await expect(page.getByText('Your wallet is on another network')).toHaveCount(0)
})

test('explains a declined request to add Fuse', async ({ page }) => {
  await installWalletWithoutFuse(page, { rejectAddChain: true })
  await page.getByRole('button', { name: 'Switch to Fuse' }).click()
  await expect(page.getByText('You declined the switch to Fuse in your wallet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Switch to Fuse' })).toBeEnabled()
  await page.screenshot({ path: `${EVIDENCE_DIR}/gsw-21-add-fuse-declined.png`, fullPage: true })
})
