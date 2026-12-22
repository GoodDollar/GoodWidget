import { readFileSync } from 'node:fs'
import { test } from '@playwright/test'
import { captureVersionScreenshot } from '../version-screenshot'

const { version } = JSON.parse(
  readFileSync('packages/governance-staking-widget/package.json', 'utf-8'),
) as { version: string }

test('GovernanceStakingWidget displays its package version', async ({ page }) => {
  for (const viewport of [
    { name: 'desktop', width: 1280, height: 900 },
    { name: 'mobile', width: 430, height: 932 },
  ]) {
    await captureVersionScreenshot(page, [`Governance Staking v${version}`], {
      url: '/iframe.html?id=qa-governancestakingwidget-runtime-fixtures--stake-present&viewMode=story',
      path: `tests/widgets/governance-staking-widget/test-results/version-stake-present-${viewport.name}-dark.png`,
      width: viewport.width,
      height: viewport.height,
    })
  }
})
