import { expect, test, type Locator, type Page } from '@playwright/test'
import { control, openHistory, openPrompts, openStory, startWithdraw } from './helpers'

const WHITE = 'rgb(255, 255, 255)'

// The label of a transparent button is white only while the button is filled, never the colour
// of its own fill.
async function colours(button: Locator, label: 'text' | 'icon') {
  return button.evaluate((el, kind) => {
    let target: Element = el
    if (kind === 'icon') target = el.querySelector('svg') ?? el
    else while (target.firstElementChild) target = target.firstElementChild
    const style = getComputedStyle(target)
    const ink = kind === 'icon' && style.stroke !== 'none' ? style.stroke : style.color
    return { ink, background: getComputedStyle(el).backgroundColor }
  }, label)
}

async function expectReadable(button: Locator, kind: 'text' | 'icon', state: string) {
  const { ink, background } = await colours(button, kind)
  expect(ink, `${state}: label differs from fill`).not.toBe(background)
  expect(ink, `${state}: label is white on the filled button`).toBe(WHITE)
  expect(background, `${state}: button is filled`).not.toBe('rgba(0, 0, 0, 0)')
}

async function checkStates(page: Page, button: Locator, kind: 'text' | 'icon' = 'text') {
  await expect(button).toBeVisible()
  await page.mouse.move(0, 0)

  await button.hover()
  await expectReadable(button, kind, 'hover')

  await page.mouse.down()
  await expectReadable(button, kind, 'press')
  await page.mouse.move(0, 0)
  await page.mouse.up()
  // Pressing also focuses the button, which keeps it filled until it loses focus.
  await button.blur()

  await expect.poll(async () => (await colours(button, kind)).background).toBe('rgba(0, 0, 0, 0)')
  await button.focus()
  await expectReadable(button, kind, 'focus')
  await button.blur()
}

for (const theme of ['dark', 'light'] as const) {
  const suffix = theme === 'light' ? '-light' : ''

  test.describe(`GovernanceStakingWidget secondary buttons stay readable when filled (${theme})`, () => {
    test('Withdraw, Back, Max and Cancel', async ({ page }) => {
      await openStory(page, `stake-present${suffix}`)
      await checkStates(page, page.getByTestId('gov-withdraw-open'))

      await page.getByTestId('gov-withdraw-open').click()
      await page.getByTestId('gov-amount-input').fill('100')
      await checkStates(page, page.getByTestId('gov-amount-max'))
      await checkStates(page, page.getByTestId('gov-amount-back'))

      await page.getByTestId('gov-amount-review').click()
      await expect(page.getByTestId('gov-drawer')).toBeVisible()
      await checkStates(page, page.getByTestId('gov-drawer-cancel'))
    })

    test('History refresh and the dismiss icon', async ({ page }) => {
      await openStory(page, `stake-present${suffix}`)
      await openHistory(page)
      await checkStates(page, page.getByTestId('gov-history-refresh'), 'icon')

      await openStory(page, `manual-transactions${suffix}`)
      await startWithdraw(page, '100')
      await page.getByTestId('gov-drawer-confirm').click()
      await expect.poll(() => openPrompts(page)).toBe(1)
      await page.getByRole('button', { name: 'Close', exact: true }).click()
      await control(page, 'reject')
      await expect(page.getByTestId('gov-card-error')).toBeVisible()
      await checkStates(page, page.getByRole('button', { name: 'Dismiss message' }), 'icon')
    })
  })
}

test('Try again stays readable when filled', async ({ page }) => {
  await openStory(page, 'read-error')
  await checkStates(page, page.getByTestId('gov-read-retry'))
})
