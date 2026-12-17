import { expect as baseExpect, test, type Page } from '@playwright/test'

const qa = '/iframe.html?id=qa-ecosystemwidget-runtime-fixtures--'
const showcase = '/iframe.html?id=widgets-ecosystemwidget-showcase--'
const evidence = 'tests/widgets/ecosystem-widget/test-results'
const expect = baseExpect.configure({ timeout: 20_000 })
test.setTimeout(90_000)

async function gotoFixture(page: Page, id: string) {
  // The wallet is mocked; prevent child widget RPC/backend requests from being
  // mistaken for live integration evidence or affecting deterministic tests.
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort()
  })
  await page.goto(`${qa}${id}&viewMode=story`)
}

async function screenshot(page: Page, name: string) {
  await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: true })
}

for (const viewport of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 900 },
]) {
  test(`connect once, switch all widgets and remount on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await gotoFixture(page, 'connect-and-switch')
    const connect = page.getByRole('button', { name: 'Connect Wallet', exact: true })
    await expect(connect).toBeVisible()
    await expect(page.getByText('Connect your wallet to continue.')).toBeVisible()
    await expect(page.getByText(/Citizen Claim v/)).toHaveCount(0)
    await screenshot(page, `connect-disconnected-${viewport.name}`)
    await connect.click()
    const claimVersion = page.getByTestId('widget-version').filter({ hasText: 'Citizen Claim v' })
    await expect(claimVersion).toBeVisible()
    const firstMount = await claimVersion.elementHandle()
    expect(firstMount).not.toBeNull()
    let previousMount = firstMount!
    await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true })).toHaveCount(0)
    await screenshot(page, `connect-claim-${viewport.name}`)

    for (const [label, name] of [
      ['Reserve', 'GoodReserve'],
      ['Streaming', 'Streaming'],
      ['AI Credits', 'AI Credits'],
    ]) {
      await page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click()
      const version = page.getByTestId('widget-version').filter({ hasText: `${name} v` })
      await expect(version).toBeVisible()
      expect(await previousMount.evaluate((element) => element.isConnected)).toBe(false)
      previousMount = (await version.elementHandle())!
      await expect(page.getByLabel('Fixture wallet connections')).toHaveText('1')
      await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true })).toHaveCount(0)
      if (label === 'Reserve') await screenshot(page, `switch-reserve-${viewport.name}`)
    }

    expect(await firstMount!.evaluate((element) => element.isConnected)).toBe(false)
    await page.getByRole('navigation').getByRole('button', { name: 'Claim', exact: true }).click()
    await expect(claimVersion).toBeVisible()
    expect(await firstMount!.evaluate((element) => element.isConnected)).toBe(false)
    expect(await previousMount.evaluate((element) => element.isConnected)).toBe(false)
    await expect(page.getByLabel('Fixture wallet connections')).toHaveText('1')
    await expect(page.getByLabel('Blocked signing or transaction requests')).toHaveText('0')
    await screenshot(page, `switch-remounted-${viewport.name}`)
  })
}

test('native wallet renders without connection or disconnect controls', async ({ page }) => {
  await gotoFixture(page, 'native-wallet')
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
  await expect(page.getByRole('button', { name: /connect wallet|disconnect/i })).toHaveCount(0)
  await expect(page.getByLabel('Fixture wallet connections')).toHaveText('0')
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await screenshot(page, 'native-connected-desktop')
})

test('non-native wallet explains unsupported disconnect', async ({ page }) => {
  await gotoFixture(page, 'disconnect-unavailable')
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
  await page.getByLabel('Wallet options').click()
  await expect(page.getByText('To disconnect, use your wallet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Disconnect', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Fixture wallet connections')).toHaveText('0')
})

test('network settings action delegates to the host without disconnecting', async ({ page }) => {
  await gotoFixture(page, 'network-settings-action')
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
  await page.getByLabel('Wallet options').click()
  await expect(page.getByRole('button', { name: 'Disconnect', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Network settings', exact: true }).click()
  await expect(page.getByLabel('Simulated network settings openings')).toHaveText('1')
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true })).toHaveCount(0)
})

test('unsupported network prevents the selected widget from mounting', async ({ page }) => {
  await gotoFixture(page, 'unsupported-network')
  await expect(page.getByText('Not available on this network')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Switch network' })).toBeVisible()
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toHaveCount(0)
  await expect(page.getByLabel('Blocked signing or transaction requests')).toHaveText('0')
  await screenshot(page, 'unsupported-network-desktop')
})

test('shell follows a wallet chain change that emitted no chainChanged event', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
  await page.getByRole('button', { name: 'Move wallet to XDC silently' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Streaming', exact: true }).click()
  await expect(page.getByText('Not available on this network')).toBeVisible()
  await expect(page.getByTestId('widget-version').filter({ hasText: 'Streaming v' })).toHaveCount(0)
  await screenshot(page, 'silent-chain-unsupported-desktop')
  await page.getByRole('button', { name: 'Switch network' }).click()
  await expect(page.getByTestId('widget-version').filter({ hasText: 'Streaming v' })).toBeVisible()
  await expect(page.getByText('Not available on this network')).toHaveCount(0)
})

for (const [name, events] of [
  ['the wallet returns to the tracked chain', ['Celo']],
  ['the wallet reports XDC and then Celo', ['XDC', 'Celo']],
] as const) {
  test(`a chainChanged after a live chain read supersedes it: ${name}`, async ({ page }) => {
    await gotoFixture(page, 'silent-chain-switch')
    await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
    await page.getByRole('button', { name: 'Move wallet to XDC silently' }).click()
    await page.getByRole('navigation').getByRole('button', { name: 'Streaming', exact: true }).click()
    await expect(page.getByText('Not available on this network')).toBeVisible()
    for (const chain of events) await page.getByRole('button', { name: `Wallet chainChanged to ${chain}` }).click()
    await expect(page.getByTestId('widget-version').filter({ hasText: 'Streaming v' })).toBeVisible()
    await expect(page.getByText('Not available on this network')).toHaveCount(0)
  })
}

const navButton = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true })
const unavailable = (page: Page) => page.getByText('Not available on this network')
const reserveVersion = (page: Page) => page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })
const streamingVersion = (page: Page) => page.getByTestId('widget-version').filter({ hasText: 'Streaming v' })

test('a live chain read does not outlive a tracked chain that moved away and back without chainChanged', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Move wallet to XDC silently' }).click()
  await navButton(page, 'Streaming').click()
  await expect(unavailable(page)).toBeVisible()
  await page.getByRole('button', { name: 'Host chain XDC' }).click()
  await page.getByRole('button', { name: 'Host chain Celo' }).click()
  await expect(streamingVersion(page)).toBeVisible()
  await expect(unavailable(page)).toHaveCount(0)
})

test('replacing the wallet provider drops the live chain read of the old provider', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Move wallet to XDC silently' }).click()
  await navButton(page, 'Streaming').click()
  await expect(unavailable(page)).toBeVisible()
  await page.getByRole('button', { name: 'Replace wallet provider' }).click()
  await expect(streamingVersion(page)).toBeVisible()
  await expect(unavailable(page)).toHaveCount(0)
})

test('replacing the wallet provider discards a pending read of the old provider and releases the gate', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  await expect(page.getByRole('status', { name: 'Loading Streaming' })).toBeVisible()
  await page.getByRole('button', { name: 'Replace wallet provider' }).click()
  await page.getByRole('button', { name: 'Answer held read 1 with XDC' }).click()
  await expect(streamingVersion(page)).toBeVisible()
  await expect(unavailable(page)).toHaveCount(0)
})

test('replacing the wallet account drops the live chain read', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Move wallet to XDC silently' }).click()
  await navButton(page, 'Streaming').click()
  await expect(unavailable(page)).toBeVisible()
  await page.getByRole('button', { name: 'Replace wallet account' }).click()
  await expect(streamingVersion(page)).toBeVisible()
  await expect(unavailable(page)).toHaveCount(0)
})

test('replacing the wallet account discards a pending read and releases the gate', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  await expect(page.getByRole('status', { name: 'Loading Streaming' })).toBeVisible()
  await page.getByRole('button', { name: 'Replace wallet account' }).click()
  await page.getByRole('button', { name: 'Answer held read 1 with XDC' }).click()
  await expect(streamingVersion(page)).toBeVisible()
  await expect(unavailable(page)).toHaveCount(0)
})

test('the loading gate releases when the latest read goes unanswered, not before', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  const loading = page.getByRole('status', { name: 'Loading Streaming' })
  await expect(loading).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(loading).toBeVisible()
  await expect(streamingVersion(page)).toBeVisible({ timeout: 8_000 })
  await expect(loading).toHaveCount(0)
})

test('re-selecting the active widget while a read is pending lets the latest read release the gate', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  await navButton(page, 'Streaming').click()
  await page.getByRole('button', { name: 'Answer held read 2 with Celo' }).click()
  await expect(streamingVersion(page)).toBeVisible({ timeout: 2_000 })
})

test('an older chain read cannot release the loading gate of a newer selection', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  await navButton(page, 'Reserve').click()
  await expect(page.getByRole('status', { name: 'Loading Reserve' })).toBeVisible()
  await page.getByRole('button', { name: 'Answer held read 1 with XDC' }).click()
  await page.waitForTimeout(300)
  await expect(page.getByRole('status', { name: 'Loading Reserve' })).toBeVisible()
  await expect(reserveVersion(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Answer held read 2 with Celo' }).click()
  await expect(reserveVersion(page)).toBeVisible()
})

test('an older chain read cannot overwrite the answer of a newer selection', async ({ page }) => {
  await gotoFixture(page, 'silent-chain-switch')
  await expect(reserveVersion(page)).toBeVisible()
  await page.getByRole('button', { name: 'Hold chain reads' }).click()
  await navButton(page, 'Streaming').click()
  await navButton(page, 'Reserve').click()
  await page.getByRole('button', { name: 'Answer held read 2 with Celo' }).click()
  await expect(reserveVersion(page)).toBeVisible()
  const xdcLabels = page.getByText('XDC', { exact: true })
  const before = await xdcLabels.count()
  await page.getByRole('button', { name: 'Answer held read 1 with XDC' }).click()
  await page.waitForTimeout(300)
  await expect(xdcLabels).toHaveCount(before)
  await expect(reserveVersion(page)).toBeVisible()
})

test('empty configuration explains that no widgets are enabled', async ({ page }) => {
  await gotoFixture(page, 'no-enabled-widgets')
  await expect(page.getByText('No widgets are enabled.')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByLabel('Blocked signing or transaction requests')).toHaveText('0')
  await screenshot(page, 'no-enabled-widgets-desktop')
})

test('injected showcase explains how to add a missing browser wallet', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'ethereum', { configurable: true, value: undefined })
  })
  await page.goto(`${showcase}injected-wallet&viewMode=story`)
  await expect(page.getByRole('status')).toContainText('No injected wallet found')
  await expect(page.getByRole('status')).toContainText('Install or enable')
})

test('injected showcase connects through an EIP-1193 browser wallet', async ({ page }) => {
  await page.addInitScript(() => {
    let connected = false
    Object.defineProperty(window, 'ethereum', {
      configurable: true,
      value: {
        on() {},
        removeListener() {},
        async request({ method }: { method: string }) {
          if (method === 'eth_requestAccounts') connected = true
          if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
            return connected ? ['0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'] : []
          }
          if (method === 'eth_chainId') return '0xa4ec'
          throw new Error(`Test wallet rejected ${method}`)
        },
      },
    })
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort()
  })
  await page.goto(`${showcase}injected-wallet&viewMode=story`)
  await page.getByRole('button', { name: 'Connect Wallet', exact: true }).click({ timeout: 20_000 })
  await expect(page.getByTestId('widget-version').filter({ hasText: 'Citizen Claim v' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true })).toHaveCount(0)
})

test('WalletConnect showcase shows setup guidance or a real connect control', async ({ page }) => {
  await page.goto(`${showcase}wallet-connect&viewMode=story`)
  const guidance = page.getByRole('status')
  const connect = page.getByRole('button', { name: 'Connect Wallet', exact: true })
  await expect(guidance.or(connect)).toBeVisible()
  if (await guidance.isVisible()) {
    await expect(guidance).toContainText('VITE_REOWN_PROJECT_ID')
  } else {
    await expect(connect).toBeVisible()
    await connect.click()
    await expect.poll(() => page.locator('w3m-modal.open').count()).toBeGreaterThan(0)
  }
})

for (const theme of ['light', 'dark'] as const) {
  for (const viewport of [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'desktop', width: 1280, height: 900 },
  ]) {
    test(`wrapper connect screen gates every widget: ${theme} ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await gotoFixture(page, `connect-and-switch-${theme}`)
      const prompt = page.getByRole('button', { name: 'Connect to continue', exact: true })
      await expect(prompt).toBeVisible()
      await expect(page.getByText('Connect your wallet to continue.')).toBeVisible()
      await expect(page.getByTestId('widget-version')).toHaveCount(1)
      await expect(page.getByTestId('widget-version').filter({ hasText: 'Ecosystem v' })).toBeVisible()
      await expect(page.getByLabel('Loading Claim')).toHaveCount(0)
      await screenshot(page, `connect-screen-${theme}-${viewport.name}`)
      await prompt.click()
      await expect(page.getByLabel('Fixture wallet connections')).toHaveText('1')
      await expect(page.getByTestId('widget-version').filter({ hasText: 'Citizen Claim v' })).toBeVisible()
      await expect(page.getByRole('button', { name: /connect (wallet|to continue)/i })).toHaveCount(0)
      await expect(page.getByLabel('Blocked signing or transaction requests')).toHaveText('0')
    })
  }

  test(`each widget renders in the wrapper: ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoFixture(page, `connect-and-switch-${theme}`)
    await page.getByRole('button', { name: 'Connect to continue', exact: true }).click()
    for (const [label, name, file] of [
      ['Claim', 'Citizen Claim', 'claim'],
      ['Reserve', 'GoodReserve', 'reserve'],
      ['Streaming', 'Streaming', 'streaming'],
      ['AI Credits', 'AI Credits', 'ai-credits'],
    ]) {
      await page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click()
      await expect(page.getByTestId('widget-version').filter({ hasText: `${name} v` })).toBeVisible()
      await expect(page.getByLabel(`Loading ${label}`)).toHaveCount(0)
      await screenshot(page, `widget-${file}-${theme}-mobile`)
    }
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`single enabled widget hides the bottom bar: ${theme}`, async ({ page }) => {
    await gotoFixture(page, `native-wallet-${theme}`)
    await expect(page.getByTestId('widget-version').filter({ hasText: 'GoodReserve v' })).toBeVisible()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await screenshot(page, `native-connected-${theme}-desktop`)
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`drawer scrolls to reach every entry and keeps row descriptions legible: ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 })
    await page.goto(`/iframe.html?id=design-system-primitives-ecosystem-shell-preview--drawer-scroll&viewMode=story&args=theme:${theme}`)
    const first = page.getByRole('button', { name: 'Mock widget 1', exact: true })
    const last = page.getByRole('button', { name: 'Mock widget 12', exact: true })
    await expect(first).toBeInViewport({ timeout: 25_000 })
    await page.waitForTimeout(700)
    await expect(last).not.toBeInViewport()
    await screenshot(page, `drawer-scroll-top-${theme}`)
    await first.hover()
    await page.mouse.wheel(0, 3000)
    await expect(last).toBeInViewport()
    await expect(first).not.toBeInViewport()
    await page.waitForTimeout(300)
    await screenshot(page, `drawer-scroll-end-${theme}`)

    const ratio = await page.getByText('Mock entry used only to exercise drawer scrolling').last().evaluate((element) => {
      const parse = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number)
      const luminance = ([r, g, b]: number[]) => {
        const [lr, lg, lb] = [r, g, b].map((channel) => {
          const c = channel / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
      }
      let node: Element | null = element
      let background = [255, 255, 255]
      while (node) {
        const [r, g, b, a = 1] = parse(getComputedStyle(node).backgroundColor)
        if (a > 0.5) { background = [r, g, b]; break }
        node = node.parentElement
      }
      const text = parse(getComputedStyle(element).color).slice(0, 3)
      const [hi, lo] = [luminance(text), luminance(background)].sort((a, b) => b - a)
      return (hi + 0.05) / (lo + 0.05)
    })
    expect(ratio).toBeGreaterThanOrEqual(theme === 'dark' ? 4.5 : 3)
  })
}
