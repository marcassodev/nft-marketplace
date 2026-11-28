import { expect, test } from '@playwright/test'
import { prepareScenario, scenarios } from '../scenarios.mjs'

for (const name of Object.keys(scenarios)) {
  test(name, async ({ page, baseURL }) => {
    await prepareScenario(page, baseURL!, name)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, (image) => {
        image.loading = 'eager'
        return image.decode()
      }))
    })
    await expect(page).toHaveScreenshot(name + '.png', { fullPage: true })
  })
}
