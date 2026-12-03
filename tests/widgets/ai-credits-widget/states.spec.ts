import { expect, test, type Page } from '@playwright/test'

const STORY_IDS = {
  disconnected: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--disconnected&viewMode=story',
  connecting: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--connecting&viewMode=story',
  purchaseSetup:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--purchase-setup&viewMode=story',
  quoteReady: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--quote-ready&viewMode=story',
  quoteReadyGoodId:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--quote-ready-good-id&viewMode=story',
  paymentPending:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--payment-pending&viewMode=story',
  paymentConfirmed:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--payment-confirmed&viewMode=story',
  creditsManagement:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--credits-management&viewMode=story',
  creditsManagementWithdraw:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--credits-management-withdraw&viewMode=story',
  creditsManagementWithdrawalLocked:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--credits-management-withdrawal-locked&viewMode=story',
  balanceWithLocked:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-with-locked-credits&viewMode=story',
  balanceWithoutLocked:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-without-locked-credits&viewMode=story',
  balanceZeroStreamed:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-with-zero-streamed&viewMode=story',
  balanceTinyStreamed:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-with-tiny-streamed&viewMode=story',
  balanceLoading:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-loading&viewMode=story',
  balanceReadFailed:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-read-failed&viewMode=story',
  balanceWithoutSigner:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--balance-without-signer&viewMode=story',
  historyTab: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--history-tab&viewMode=story',
  setupTab: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--setup-tab&viewMode=story',
  insufficientBalance:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--insufficient-g-balance&viewMode=story',
  buyTabError: '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--buy-tab-error&viewMode=story',
  paymentFailed:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--payment-failed&viewMode=story',
  backendUnavailable:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--backend-unavailable&viewMode=story',
  unsupportedChain:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--unsupported-chain&viewMode=story',
  appKitConnectWallet:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--app-kit-connect-wallet&viewMode=story',
} as const

async function gotoStory(page: Page, storyUrl: string): Promise<void> {
  await page.goto(storyUrl)
  await page.waitForLoadState('domcontentloaded')
  await page.locator('#storybook-root').waitFor({ state: 'attached' })
}

async function expectWidget(page: Page, testId: string) {
  const root = page.getByTestId(testId)
  await expect(root).toBeVisible({ timeout: 20_000 })
  return root
}

function widget(page: Page, testId: string) {
  return page.getByTestId(testId)
}

test('AiCreditsWidget connecting — Setup tab connect prompt shows', async ({ page }) => {
  await gotoStory(page, STORY_IDS.connecting)
  const root = page.getByTestId('AiCreditsWidget-connecting')
  await expect(root).toBeVisible()
  await expect(root.getByText('Connecting...')).toBeVisible()
  await expect(root.getByText('Set Up', { exact: true })).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-12-connecting.png',
    fullPage: true,
  })
})

test('AiCreditsWidget disconnected', async ({ page }) => {
  await gotoStory(page, STORY_IDS.disconnected)
  const root = await expectWidget(page, 'AiCreditsWidget-disconnected')
  await expect(root.getByText('Connect your wallet to get started')).toBeVisible()
  await expect(root.getByRole('button', { name: 'Connect Wallet' })).toBeVisible()
  await expect(root.getByText('Set Up', { exact: true })).toBeVisible()
  await expect(root.getByText('Buy Credits', { exact: true })).toBeVisible()
  await root.getByText('Buy Credits', { exact: true }).click({ force: true })
  await expect(root.getByText('Connect your wallet to get started')).toBeVisible()
  await expect(root.getByText('Purchase Flow')).not.toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-01-disconnected.png',
    fullPage: true,
  })
})

test('AiCreditsWidget Setup tab — onboarding steps visible', async ({ page }) => {
  await gotoStory(page, STORY_IDS.setupTab)
  const root = page.getByTestId('AiCreditsWidget-setup-tab')
  await expect(root).toBeVisible()
  await expect(root.getByText(/One-time setup required before buying AI Credits/)).toBeVisible()
  // "Get Antseed" is both a guidance-card bullet and the first step; the step is last.
  await expect(root.getByText('Get Antseed', { exact: true }).last()).toBeVisible()
  await expect(root.getByText('Signer key', { exact: true })).toBeVisible()
  await expect(root.getByText('Authorize Credits Management', { exact: true }).last()).toBeVisible()
  await expect(root.getByText('Set Up', { exact: true })).toBeVisible()
  await expect(root.getByText('Buy Credits', { exact: true })).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-20-setup-tab.png',
    fullPage: true,
  })
})

test('AiCreditsWidget purchase_setup', async ({ page }) => {
  await gotoStory(page, STORY_IDS.purchaseSetup)
  const root = widget(page, 'AiCreditsWidget-purchase-setup')
  await expect(root).toBeVisible()
  await expect(root.getByText('You need G$ before you can buy AI credits.')).toBeVisible()
  await expect(root.getByText('Buy Credits').first()).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-02-purchase-setup.png',
    fullPage: true,
  })
})

test('AiCreditsWidget quote_ready', async ({ page }) => {
  await gotoStory(page, STORY_IDS.quoteReady)
  const root = page.getByTestId('AiCreditsWidget-quote-ready')
  await expect(root).toBeVisible()
  await expect(root.getByRole('button', { name: 'Buy AI Credits' })).toBeVisible()
  // The withdrawal-lock explanation moved to the FAQ, so the Buy screen must not repeat it.
  await expect(root.getByTestId('deposit-withdrawal-lock-notice')).toHaveCount(0)
  await expect(root.getByText(/14 days after this deposit/i)).toHaveCount(0)
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-03-quote-ready.png',
    fullPage: true,
  })
})

test('AiCreditsWidget quote_ready GoodID', async ({ page }) => {
  await gotoStory(page, STORY_IDS.quoteReadyGoodId)
  const root = widget(page, 'AiCreditsWidget-quote-ready-goodid')
  await expect(root).toBeVisible()
  await expect(root.getByText('GoodID verified')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-04-quote-ready-goodid.png',
    fullPage: true,
  })
})

test('AiCreditsWidget payment_pending', async ({ page }) => {
  await gotoStory(page, STORY_IDS.paymentPending)
  await expect(page.getByTestId('AiCreditsWidget-payment-pending')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-05-payment-pending.png',
    fullPage: true,
  })
})

test('AiCreditsWidget payment_confirmed', async ({ page }) => {
  await gotoStory(page, STORY_IDS.paymentConfirmed)
  await expect(page.getByTestId('AiCreditsWidget-payment-confirmed')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-06-payment-confirmed.png',
    fullPage: true,
  })
})

test('AiCreditsWidget manage: on-chain balance with locked credits and streamed deposit', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceWithLocked)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-locked')
  // Headline is available + locked (80 + 30), not the 999.00 backend total in the fixture.
  await expect(root.getByText('110.00')).toBeVisible()
  await expect(root.getByText('999.00')).toHaveCount(0)
  await expect(root.getByTestId('balance-available')).toContainText('80.00')
  await expect(root.getByTestId('balance-locked')).toContainText('30.00')
  await expect(root.getByText('Locked in channels')).toBeVisible()
  await expect(root.getByTestId('balance-loading')).toHaveCount(0)
  // Deposited shows the compact total with its streamed share in parentheses.
  await expect(root.getByTestId('deposited-streamed')).toContainText('(37K streamed)')
  // The streamed share has the same exact-value hover as the deposited amount.
  await root.getByTestId('deposited-streamed').hover()
  await expect(page.getByText('37,000 G$')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-31-balance-locked-streamed.png',
    fullPage: true,
  })
})

test('AiCreditsWidget manage: on-chain balance with nothing locked hides streamed when 0', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceWithoutLocked)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-no-locked')
  await expect(root.getByTestId('balance-available')).toContainText('80.00')
  await expect(root.getByTestId('balance-locked')).toContainText('0.00')
  await expect(root.getByTestId('deposited-streamed')).toHaveCount(0)
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-32-balance-no-locked.png',
    fullPage: true,
  })
})

test('AiCreditsWidget manage: explicit streamed 0 hides the streamed share', async ({ page }) => {
  await gotoStory(page, STORY_IDS.balanceZeroStreamed)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-zero-streamed')
  await expect(root.getByTestId('balance-available')).toContainText('80.00')
  await expect(root.getByTestId('deposited-streamed')).toHaveCount(0)
})

test('AiCreditsWidget manage: a streamed amount below one cent shows as <0.01', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceTinyStreamed)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-tiny-streamed')
  await expect(root.getByTestId('deposited-streamed')).toContainText('(<0.01 streamed)')
})

test('AiCreditsWidget manage: failed on-chain read through the mock chain client shows the spinner', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceReadFailed)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-read-failed')
  await expect(root.getByTestId('balance-loading')).toBeVisible()
  await expect(root.getByTestId('balance-available')).toHaveCount(0)
  await expect(root.getByTestId('balance-locked')).toHaveCount(0)
})

test('AiCreditsWidget manage: no signer keeps the backend total with no on-chain breakdown', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceWithoutSigner)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-no-signer')
  await expect(root.getByText('999.00')).toBeVisible()
  await expect(root.getByTestId('balance-available')).toHaveCount(0)
  await expect(root.getByTestId('balance-loading')).toHaveCount(0)
})

test('AiCreditsWidget manage: spinner, not the backend total, while the on-chain balance is unavailable', async ({
  page,
}) => {
  await gotoStory(page, STORY_IDS.balanceLoading)
  const root = await expectWidget(page, 'AiCreditsWidget-balance-loading')
  await expect(root.getByTestId('balance-loading')).toBeVisible()
  // The fixture still carries a 999.00 backend total; it must not be shown.
  await expect(root.getByText('999.00')).toHaveCount(0)
  await expect(root.getByTestId('balance-available')).toHaveCount(0)
  await expect(root.getByTestId('balance-locked')).toHaveCount(0)
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-33-balance-loading.png',
    fullPage: true,
  })
})

test('AiCreditsWidget manage tab', async ({ page }) => {
  await gotoStory(page, STORY_IDS.creditsManagement)
  const root = page.getByTestId('AiCreditsWidget-manage-tab')
  await expect(root).toBeVisible({ timeout: 10_000 })
  await expect(root.getByText('Set Up', { exact: true })).toBeVisible()
  await expect(root.getByText('Buy Credits', { exact: true })).toBeVisible()
  await expect(root.getByText('Manage', { exact: true })).toBeVisible()
  await expect(root.getByText('History', { exact: true })).toBeVisible()
  await expect(page.getByText('110.00')).toBeVisible()
  await expect(page.getByText('Credit History')).not.toBeVisible()
  // Deposited comes from the mock backend profile (funded deposit + stream history): the
  // streamed share is non-zero and smaller than the deposited total.
  await expect(root.getByText('455', { exact: true })).toBeVisible()
  await expect(root.getByTestId('deposited-streamed')).toHaveText('(15 streamed)')
  // The Signer Key card is collapsed at rest; unauthorize lives inside it.
  await root.getByTestId('signer-key-toggle').click()
  await root.getByRole('button', { name: 'Unauthorize Credit Management' }).click()

  // Like the Set Up authorization sheet, the Drawer renders through a Tamagui Sheet
  // portal outside the widget root, so its content is queried at the page level.
  const revokeSheetTitle = page.getByText('Unauthorize Credit Management?', { exact: true })
  await expect(revokeSheetTitle).toBeVisible()
  await expect(
    page.getByText(/removes the operator's ability to act on your behalf/i),
  ).toBeVisible()
  await expect(
    page.getByText(/Your credits and your signer key stay where they are/i),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(revokeSheetTitle).not.toBeInViewport()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-07-credits-management.png',
    fullPage: true,
  })
})

test('AiCreditsWidget withdraw bonus forfeit warning', async ({ page }) => {
  await gotoStory(page, STORY_IDS.creditsManagementWithdraw)
  const root = page.getByTestId('AiCreditsWidget-manage-withdraw')
  await expect(root).toBeVisible({ timeout: 10_000 })
  const notice = root.getByTestId('withdraw-bonus-forfeit')
  const amountInput = root.getByPlaceholder(/Max .* US\$/)
  // Wait for the story play function to finish typing before taking control of the input.
  await expect(amountInput).toHaveValue('50')
  await expect(notice).toBeVisible()
  await amountInput.fill('')
  await expect(notice).toHaveCount(0)

  await amountInput.fill('50')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText(/forfeits .*3\.00 of your unused bonus/)
  await expect(root.getByTestId('deposited-streamed')).toHaveText('(15 streamed)')
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-29-withdraw-bonus-forfeit.png',
    fullPage: true,
  })
})

test('AiCreditsWidget withdrawal lock notice', async ({ page }) => {
  await gotoStory(page, STORY_IDS.creditsManagementWithdrawalLocked)
  const root = page.getByTestId('AiCreditsWidget-manage-withdrawal-locked')
  await expect(root).toBeVisible({ timeout: 10_000 })
  const notice = root.getByTestId('withdrawal-lock-notice')
  await expect(root.getByTestId('deposited-streamed')).toHaveText('(15 streamed)')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText(/locked for 14 days after your latest deposit/i)
  await expect(root.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
  await expect(root.getByPlaceholder('Amount in US$')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-30-withdrawal-lock.png',
    fullPage: true,
  })
})

test('AiCreditsWidget history tab', async ({ page }) => {
  await gotoStory(page, STORY_IDS.historyTab)
  const root = widget(page, 'AiCreditsWidget-history-tab')
  await expect(root).toBeVisible()
  await expect(root.getByText('AI Credit History')).toBeVisible()
  await expect(root.getByText('Last 90 days activity')).toBeVisible()
  await expect(root.getByRole('checkbox', { name: 'Deposit' })).toBeVisible()
  await expect(root.getByText('CREDIT HISTORY', { exact: true })).toBeVisible()
  await expect(root.getByRole('button', { name: 'Export CSV' })).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-13-history-tab.png',
    fullPage: true,
  })
})

test('AiCreditsWidget insufficient_g_balance', async ({ page }) => {
  await gotoStory(page, STORY_IDS.insufficientBalance)
  await expect(page.getByTestId('AiCreditsWidget-insufficient-balance')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-08-insufficient-g-balance.png',
    fullPage: true,
  })
})

test('AiCreditsWidget buy tab with error', async ({ page }) => {
  await gotoStory(page, STORY_IDS.buyTabError)
  const root = page.getByTestId('AiCreditsWidget-buy-tab-error')
  await expect(root).toBeVisible()
  await expect(root.getByText('Request Failed', { exact: true })).toBeVisible()
  await expect(
    root.getByText('Network request failed. Please try again.', { exact: true }).first(),
  ).toBeVisible()
  await expect(root.getByRole('button', { name: 'Buy AI Credits' })).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-15-buy-tab-error.png',
    fullPage: true,
  })
})

test('AiCreditsWidget payment_failed', async ({ page }) => {
  await gotoStory(page, STORY_IDS.paymentFailed)
  const root = page.getByTestId('AiCreditsWidget-payment-failed')
  await expect(root).toBeVisible()
  await expect(root.getByText('Payment Failed', { exact: true })).toBeVisible()
  await expect(root.getByText('Payment failed. Try again.', { exact: true }).first()).toBeVisible()
  await expect(root.getByRole('button', { name: 'Buy AI Credits' })).toBeVisible()
  await expect(root.getByRole('button', { name: 'Try Again' })).toHaveCount(0)
  await expect(root.getByText('insufficient allowance')).toHaveCount(0)
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-09-payment-failed.png',
    fullPage: true,
  })
})

test('AiCreditsWidget backend_unavailable', async ({ page }) => {
  await gotoStory(page, STORY_IDS.backendUnavailable)
  await expect(page.getByTestId('AiCreditsWidget-backend-unavailable')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-10-backend-unavailable.png',
    fullPage: true,
  })
})

test('AiCreditsWidget unsupported_chain', async ({ page }) => {
  await gotoStory(page, STORY_IDS.unsupportedChain)
  await expect(page.getByTestId('AiCreditsWidget-unsupported-chain')).toBeVisible()
  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-11-unsupported-chain.png',
    fullPage: true,
  })
})

test('AiCreditsWidget appkit connect wallet opens modal', async ({ page }) => {
  test.setTimeout(60_000)
  await gotoStory(page, STORY_IDS.appKitConnectWallet)
  await page.waitForLoadState('domcontentloaded')

  const noConfig = page.getByTestId('AiCreditsWidget-appkit-no-config')
  const root = page.getByTestId('AiCreditsWidget-appkit-connect')
  // The iframe shell can load before Storybook mounts either configured state.
  await expect(noConfig.or(root)).toBeVisible({ timeout: 20_000 })
  if (await noConfig.isVisible()) {
    await expect(noConfig).toBeVisible()
    await page.screenshot({
      path: 'tests/widgets/ai-credits-widget/test-results/acw-14-appkit-connect-no-config.png',
      fullPage: true,
    })
    return
  }

  await expect(root).toBeVisible()
  // The story's own play() clicks Connect, so the button may already have
  // flipped to its disabled "Connecting..." state before we look at it.
  const connectBtn = root.getByRole('button', { name: /connect wallet|connecting/i })
  await expect(connectBtn).toBeVisible({ timeout: 20_000 })

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-14-appkit-connect-before.png',
    fullPage: true,
  })

  const openModal = page.locator('w3m-modal.open')
  if (!(await openModal.isVisible().catch(() => false)) && (await connectBtn.isEnabled())) {
    await connectBtn.click({ timeout: 15_000 })
  }

  await expect(openModal).toBeVisible({ timeout: 20_000 })

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-14-appkit-connect-modal-open.png',
    fullPage: true,
  })
})

// ---------------------------------------------------------------------------
// Multi-signer tests
// ---------------------------------------------------------------------------

const MULTI_BUYER_STORY_IDS = {
  multiSignerManage:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--multi-signer-manage&viewMode=story',
  deepLinkSigner:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--deep-link-signer&viewMode=story',
  deepLinkConsentPending:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--deep-link-consent-pending&viewMode=story',
  multiSignerHistory:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--multi-signer-history&viewMode=story',
  walletControls:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--wallet-controls&viewMode=story',
  walletControlsHidden:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--wallet-controls-hidden&viewMode=story',
} as const

test('AiCreditsWidget multi-signer manage: signer selector is visible', async ({ page }) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.multiSignerManage)
  const root = widget(page, 'AiCreditsWidget-multi-signer-manage')
  await expect(root).toBeVisible()

  // Collapsed by default: the header reports the active signer and its authorization,
  // and nothing else from the card is mounted yet.
  const toggle = root.getByTestId('signer-key-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(root.getByText(/0xfc12/i).first()).toBeVisible()
  await expect(root.getByText('Authorized', { exact: true })).toBeVisible()
  await expect(root.getByText(/0xAbcD|0xabcd/i)).toHaveCount(0)

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await root.getByRole('button', { name: /Switch signer \(3\)/i }).click()
  await expect(root.getByText(/0xfc12/i).first()).toBeVisible()
  await expect(root.getByText(/0xAbcD|0xabcd/i).first()).toBeVisible()
  await expect(root.getByText(/0x1111/i).first()).toBeVisible()

  // Replacing a signer is a secondary action: it stays behind its own disclosure.
  await expect(root.getByRole('button', { name: 'Generate Signer Key' })).toHaveCount(0)
  await root.getByRole('button', { name: 'New Signer Key' }).click()
  await expect(root.getByRole('button', { name: 'Generate Signer Key' })).toBeVisible()
  await expect(root.getByRole('button', { name: 'Import Signer Key' })).toBeVisible()

  // The private key stays masked until it is explicitly revealed.
  const privateKeyField = root.getByTestId('signer-key-card').getByText(/^•+$/)
  await expect(privateKeyField).toBeVisible()
  await root.getByRole('button', { name: 'Reveal' }).click()
  await expect(root.getByTestId('signer-key-card').getByText(/^0x[0-9a-f]{64}$/i)).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-15-multi-signer-manage.png',
    fullPage: true,
  })
})

test('AiCreditsWidget wallet controls: header chip disconnects when the host opts in', async ({
  page,
}) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.walletControls)
  // expectWidget, not widget(): Storybook compiles a story module on its first
  // request, which can outrun the default assertion timeout on a cold server.
  const root = await expectWidget(page, 'AiCreditsWidget-wallet-controls')

  const chip = root.getByLabel('Wallet options')
  await expect(chip).toBeVisible()
  await expect(root.getByRole('button', { name: /Disconnect/i })).toHaveCount(0)

  await chip.click()
  await expect(root.getByRole('button', { name: 'Disconnect' })).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-27-wallet-controls.png',
    fullPage: true,
  })
})

test('AiCreditsWidget wallet controls: hidden by default for wallet hosts', async ({ page }) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.walletControlsHidden)
  // expectWidget, not widget(): Storybook compiles a story module on its first
  // request, which can outrun the default assertion timeout on a cold server.
  const root = await expectWidget(page, 'AiCreditsWidget-wallet-controls-hidden')

  // The header keeps its chain badge but offers no address and no session controls.
  await expect(root.getByText('Celo').first()).toBeVisible()
  await expect(root.getByLabel('Wallet options')).toHaveCount(0)
  await expect(root.getByRole('button', { name: /Disconnect/i })).toHaveCount(0)

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-28-wallet-controls-hidden.png',
    fullPage: true,
  })
})

test('AiCreditsWidget deep-link signer: Sign Consent enabled via operatorSignature', async ({
  page,
}) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.deepLinkSigner)
  const root = widget(page, 'AiCreditsWidget-deep-link-signer')
  await expect(root).toBeVisible()

  // A pre-signed operatorSignature is enough to authorize, even without a private key.
  await root.getByTestId('signer-key-toggle').click()

  await expect(root.getByText('Not authorized').first()).toBeVisible()
  const authorizeButton = root.getByRole('button', { name: 'Authorize Credit Management' })
  await expect(authorizeButton).toBeEnabled()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-16-deep-link-signer.png',
    fullPage: true,
  })
})

test('AiCreditsWidget deep-link authorization pending: Authorize Credits Management requires an explicit click', async ({
  page,
}) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.deepLinkConsentPending)
  const root = widget(page, 'AiCreditsWidget-deep-link-consent-pending')
  await expect(root).toBeVisible()

  // A pre-filled operatorSignature must never auto-advance past consent: the
  // authorization gate must render before any permission is granted. The step
  // lives on Set Up now that Buy is purchase-only.
  await root.getByText('Set Up', { exact: true }).click()
  await root.getByText('Authorize Credits Management', { exact: true }).last().click()

  // The Drawer renders via a Tamagui Sheet portal outside the widget's root DOM
  // subtree, so its content must be queried at the page level, not scoped to `root`.
  await expect(page.getByText(/A one-time, on-chain approval — not a payment/i)).toBeVisible()
  await expect(page.getByText(/you can revoke it at any time/i)).toBeVisible()
  await expect(page.getByText('Wallet authorized')).not.toBeVisible()

  const authorizeWalletButton = page.getByRole('button', { name: 'Authorize Credits Management' })
  await expect(authorizeWalletButton).toBeEnabled()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-19-deep-link-consent-pending.png',
    fullPage: true,
  })
})

test('AiCreditsWidget multi-signer history: signer filter dropdown is visible', async ({
  page,
}) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.multiSignerHistory)
  const root = widget(page, 'AiCreditsWidget-multi-signer-history')
  await expect(root).toBeVisible()

  await expect(root.getByText(/Signer:/i)).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-17-multi-signer-history.png',
    fullPage: true,
  })
})

test('AiCreditsWidget multi-signer: signer key import is reachable', async ({ page }) => {
  await gotoStory(page, MULTI_BUYER_STORY_IDS.multiSignerManage)
  const root = widget(page, 'AiCreditsWidget-multi-signer-manage')
  await expect(root).toBeVisible()

  await root.getByTestId('signer-key-toggle').click()
  await root.getByRole('button', { name: 'New Signer Key' }).click()
  await root.getByRole('button', { name: 'Import Signer Key' }).click()

  await expect(
    root.getByTestId('signer-key-card').getByPlaceholder('0x…', { exact: true }),
  ).toBeVisible()
  await expect(root.getByText(/Watch Address/i)).toHaveCount(0)

  // Antseed Desktop wording and numbered steps replace the old Profile → Signer arrows.
  await expect(root.getByText('Open Antseed Desktop', { exact: true })).toBeVisible()
  await expect(
    root.getByText('Go to Settings → Wallet → Signer key', { exact: true }),
  ).toBeVisible()
  await expect(
    root.getByText('Tap Back up to export your Signer Key', { exact: true }),
  ).toBeVisible()
  await expect(
    root.getByText(
      'AntSeed will ask you to download your signer key. Download it, open the file, then copy the key.',
      { exact: true },
    ),
  ).toBeVisible()
  await expect(root.getByText('Paste it below.', { exact: true })).toBeVisible()
  await expect(root.getByText(/Profile → Signer|tap ↓|tap ↑/)).toHaveCount(0)
  await expect(root.getByRole('img', { name: /Back up button circled in green/ })).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-18-import-key-link.png',
    fullPage: true,
  })
})

// ---------------------------------------------------------------------------
// Setup guidance card tests
// ---------------------------------------------------------------------------

const GUIDANCE_STORY_IDS = {
  guidanceCardDefault:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--guidance-card-default&viewMode=story',
  guidanceCardHowToUse:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--guidance-card-how-to-use&viewMode=story',
  guidanceCardFaq:
    '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--guidance-card-faq&viewMode=story',
} as const

test('AiCreditsWidget guidance card: renders above tab navigation', async ({ page }) => {
  await gotoStory(page, GUIDANCE_STORY_IDS.guidanceCardDefault)
  const root = widget(page, 'AiCreditsWidget-guidance-card')
  await expect(root).toBeVisible()

  // Guidance card content is visible
  await expect(root.getByText("WHAT'S INVOLVED:")).toBeVisible()
  await expect(root.getByText(/Get G\$/)).toBeVisible()
  await expect(root.getByText(/Get Antseed/).first()).toBeVisible()

  // All three action buttons are present
  await expect(root.getByRole('button', { name: /how to use/i })).toBeVisible()
  await expect(root.getByRole('button', { name: /faqs/i })).toBeVisible()
  await expect(root.getByText(/Antseed site/i)).toBeVisible()

  // Tab navigation is also visible (card is above it)
  await expect(root.getByText('Buy Credits').first()).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-20-guidance-card-default.png',
    fullPage: true,
  })
})

test('AiCreditsWidget guidance card: How to use opens in-widget guide', async ({ page }) => {
  await gotoStory(page, GUIDANCE_STORY_IDS.guidanceCardHowToUse)
  const root = widget(page, 'AiCreditsWidget-guidance-how-to-use')
  await expect(root).toBeVisible()

  // Click How to use button
  await root.getByRole('button', { name: /how to use/i }).click()

  // Guide content appears inside the buy tab area
  await expect(root.getByText(/Back to Set Up/i)).toBeVisible()
  await expect(root.getByText(/Getting started with AI credits/)).toBeVisible()
  await expect(root.getByText(/QUICK SUMMARY/)).toBeVisible()
  await expect(root.getByText(/connect your wallet/i)).toBeVisible()

  // Tab navigation remains visible (content rendered inside tab, not as a new tab)
  await expect(root.getByText('Buy Credits').first()).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-21-guidance-how-to-use.png',
    fullPage: true,
  })
})

test('AiCreditsWidget guidance card: Back to setup returns to purchase flow', async ({ page }) => {
  await gotoStory(page, GUIDANCE_STORY_IDS.guidanceCardHowToUse)
  const root = widget(page, 'AiCreditsWidget-guidance-how-to-use')
  await expect(root).toBeVisible()

  // Open how-to-use view
  await root.getByRole('button', { name: /how to use/i }).click()
  await expect(root.getByText(/Back to Set Up/i)).toBeVisible()

  // Navigate back
  await root.getByRole('button', { name: /Back to Set Up/i }).click()

  // Purchase flow is restored
  await expect(root.getByText(/Back to Set Up/i)).not.toBeVisible()
  await expect(root.getByText('Buy Credits').first()).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-22-guidance-back-to-buying.png',
    fullPage: true,
  })
})

test('AiCreditsWidget guidance card: FAQs opens in-widget FAQ', async ({ page }) => {
  await gotoStory(page, GUIDANCE_STORY_IDS.guidanceCardFaq)
  const root = widget(page, 'AiCreditsWidget-guidance-faq')
  await expect(root).toBeVisible()

  // Click FAQs button
  await root.getByRole('button', { name: /faqs/i }).click()

  // FAQ content appears inside the buy tab area
  await expect(root.getByText(/Back to Set Up/i)).toBeVisible()
  await expect(root.getByText(/I only claim G\$ UBI/i)).toBeVisible()
  await expect(root.getByText(/Deposit or subscribe/i)).toBeVisible()

  // The withdrawal-lock explanation is a FAQ entry; expanding it reveals the answer.
  await root.getByText('Why can’t I withdraw my balance?').click()
  await expect(
    root.getByText(
      'Principal withdrawals and unauthorizing credit management will be unavailable for 14 days after this deposit to prevent abuse. Credits remain available for AI usage.',
    ),
  ).toBeVisible()

  // Tab navigation remains visible
  await expect(root.getByText('Buy Credits').first()).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-23-guidance-faq.png',
    fullPage: true,
  })
})

test('AiCreditsWidget guidance card: switching tabs clears help view', async ({ page }) => {
  await gotoStory(page, GUIDANCE_STORY_IDS.guidanceCardHowToUse)
  const root = widget(page, 'AiCreditsWidget-guidance-how-to-use')
  await expect(root).toBeVisible()

  // Open how-to-use
  await root.getByRole('button', { name: /how to use/i }).click()
  await expect(root.getByText(/Back to Set Up/i)).toBeVisible()

  // Switch to Manage tab
  await root.getByText('Manage', { exact: true }).first().click()

  // How-to-use view is gone
  await expect(root.getByText(/Back to Set Up/i)).not.toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-24-guidance-tab-switch.png',
    fullPage: true,
  })
})

// ---------------------------------------------------------------------------
// Download AntSeed step tests
// ---------------------------------------------------------------------------

const DOWNLOAD_ANTSEED_STORY_ID =
  '/iframe.html?id=qa-aicreditswidget-runtime-fixtures--download-ant-seed-step&viewMode=story'

test('AiCreditsWidget Setup — Download AntSeed step is first and shows Start link', async ({
  page,
}) => {
  await gotoStory(page, DOWNLOAD_ANTSEED_STORY_ID)
  const root = page.getByTestId('AiCreditsWidget-download-antseed-step')
  await expect(root).toBeVisible()

  await expect(root.getByText('Get Antseed', { exact: true }).last()).toBeVisible()
  await expect(root.getByText('Signer key', { exact: true })).toBeVisible()
  await expect(root.getByText('Authorize Credits Management', { exact: true }).last()).toBeVisible()
  await expect(root.getByText('Ready', { exact: true })).toBeVisible()
  // Later steps are skippable rather than locked: they carry no status label at
  // all, where a locked step would read "Pending".
  await expect(root.getByText('Pending')).toHaveCount(0)

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-25-download-antseed-step.png',
    fullPage: true,
  })
})

test('AiCreditsWidget Setup — Download button opens antseed.com', async ({ page }) => {
  await gotoStory(page, DOWNLOAD_ANTSEED_STORY_ID)
  const root = page.getByTestId('AiCreditsWidget-download-antseed-step')
  await expect(root).toBeVisible()

  // Record the target instead of opening a real tab.
  await page.evaluate(() => {
    const openedUrls: string[] = []
    ;(window as unknown as { openedUrls: string[] }).openedUrls = openedUrls
    window.open = (url) => {
      openedUrls.push(String(url))
      return null
    }
  })
  // The Get Antseed step opens in a modal rendered outside the widget root.
  await root.getByText('Get Antseed', { exact: true }).last().click()
  await page.getByRole('button', { name: /Download Antseed/ }).click()

  const openedUrls = await page.evaluate(
    () => (window as unknown as { openedUrls: string[] }).openedUrls,
  )
  expect(openedUrls).toEqual(['https://antseed.com/'])
  await expect(
    page.getByText('Download the free Antseed Desktop to use your AI credits.'),
  ).toBeVisible()
})

test('AiCreditsWidget Setup — Download AntSeed step is shown on Setup tab', async ({ page }) => {
  await gotoStory(page, DOWNLOAD_ANTSEED_STORY_ID)
  const root = page.getByTestId('AiCreditsWidget-download-antseed-step')
  await expect(root).toBeVisible()

  // Setup tab should be active
  await expect(root.getByText('Set Up', { exact: true })).toBeVisible()

  // Buy and other tabs present but separate from the Setup flow
  await expect(root.getByText('Buy Credits', { exact: true })).toBeVisible()
  await expect(root.getByText('Manage', { exact: true })).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/ai-credits-widget/test-results/acw-26-download-antseed-tabs.png',
    fullPage: true,
  })
})
