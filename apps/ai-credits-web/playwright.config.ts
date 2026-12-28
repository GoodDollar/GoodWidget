import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3001',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['iPhone 13'],
        viewport: { width: 360, height: 800 },
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @goodwidget/ai-credits-web dev --host 127.0.0.1',
      url: 'http://127.0.0.1:3001',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      // Second instance on a dedicated port (3002 is used by apps/superfluid-campaign-web) with
      // the Tag Manager container configured, so analytics-enabled tests run against the expected env.
      command:
        'pnpm --filter @goodwidget/ai-credits-web exec vite --host 127.0.0.1 --port 3004 --strictPort',
      url: 'http://127.0.0.1:3004',
      env: { VITE_AI_CREDITS_GTM_CONTAINER_ID: 'GTM-58L2BHTC' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  outputDir: '../../test-results/ai-credits-web',
})
