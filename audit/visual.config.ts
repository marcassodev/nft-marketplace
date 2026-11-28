import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './visual',
  outputDir: './reports/visual/results',
  snapshotPathTemplate: '{testDir}/baselines/{platform}/{projectName}/{arg}{ext}',
  updateSnapshots: 'none',
  reporter: [['list'], ['html', { open: 'never', outputFolder: './reports/visual/html' }]],
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4196',
    channel: 'chromium',
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixels: 16 },
  },
  webServer: {
    command: 'node audit/serve.mjs serve',
    cwd: '..',
    url: 'http://127.0.0.1:4196',
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
