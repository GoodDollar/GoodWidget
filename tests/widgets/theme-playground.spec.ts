import { expect, test } from '@playwright/test'

const stories = [
  ['Bridge', 'widgets-bridgingwidget-theme-overrides--playground', 'Review'],
  ['Connect a Wallet', 'widgets-connectawalletwidget-theme-overrides--playground', 'Connect Wallet'],
] as const

for (const [widget, storyId, buttonName] of stories) {
  test(`${widget} button colors follow the active theme and its controls`, async ({ page }, testInfo) => {
    await page.goto(`/iframe.html?id=${storyId}&viewMode=story`)
    const button = page.getByRole('button', { name: buttonName, exact: true })
    await expect(button).toHaveCSS('background-color', 'rgb(91, 33, 182)')

    await page.evaluate((id) => {
      const channel = (window as Window & {
        __STORYBOOK_ADDONS_CHANNEL__?: { emit: (event: string, data: unknown) => void }
      }).__STORYBOOK_ADDONS_CHANNEL__
      channel?.emit('updateStoryArgs', {
        storyId: id,
        updatedArgs: { defaultTheme: 'light', lightButtonBackground: '#0369A1' },
      })
    }, storyId)

    await expect(button).toHaveCSS('background-color', 'rgb(3, 105, 161)')
    await page.screenshot({ path: testInfo.outputPath('light-button-override.png') })
  })
}

const dualThemeStories = [
  {
    widget: 'Citizen Claim',
    id: 'widgets-citizenclaimwidget-theme-overrides--playground',
    target: (page: import('@playwright/test').Page, theme: 'dark' | 'light') =>
      page
        .getByTestId(`CitizenClaimWidget-theme-card-${theme}`)
        .locator('.is_Card')
        .filter({ hasText: 'Widget coming soon' }),
    args: { darkCardBackground: '#14532D', lightCardBackground: '#FEF3C7' },
    colors: ['rgb(20, 83, 45)', 'rgb(254, 243, 199)'],
  },
  {
    widget: 'GoodData',
    id: 'widgets-gooddatawidget-theme-overrides--playground',
    target: (page: import('@playwright/test').Page, theme: 'dark' | 'light') =>
      page.getByTestId(`GoodDataWidget-theme-overrides-${theme}`).getByTestId('toggle-demo'),
    args: { darkButtonBackground: '#14532D', lightButtonBackground: '#B45309' },
    colors: ['rgb(20, 83, 45)', 'rgb(180, 83, 9)'],
  },
] as const

for (const { widget, id, target, args, colors } of dualThemeStories) {
  test(`${widget} theme overrides update both rendered surfaces`, async ({ page }, testInfo) => {
    await page.goto(`/iframe.html?id=${id}&viewMode=story`)
    const dark = target(page, 'dark')
    const light = target(page, 'light')
    await expect(dark).toBeVisible()
    await expect(light).toBeVisible()

    await page.evaluate(({ storyId, updatedArgs }) => {
      const channel = (window as Window & {
        __STORYBOOK_ADDONS_CHANNEL__?: { emit: (event: string, data: unknown) => void }
      }).__STORYBOOK_ADDONS_CHANNEL__
      if (!channel) throw new Error('Storybook controls channel is not available')
      channel.emit('updateStoryArgs', { storyId, updatedArgs })
    }, { storyId: id, updatedArgs: args })

    await expect(dark).toHaveCSS('background-color', colors[0])
    await expect(light).toHaveCSS('background-color', colors[1])
    await page.screenshot({ path: testInfo.outputPath('dark-and-light-overrides.png'), fullPage: true })
  })
}
