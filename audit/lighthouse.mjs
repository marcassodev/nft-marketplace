import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import lighthouse, { desktopConfig } from 'lighthouse'
import puppeteer from 'puppeteer-core'
import { prepareScenario, scenarios } from './scenarios.mjs'
import { startAuditServer } from './serve.mjs'

const [profile = 'mobile', ...selected] = process.argv.slice(2)
const names = selected.length ? [...new Set(selected)] : Object.keys(scenarios)
if (!['mobile', 'desktop'].includes(profile) || names.some((name) => !Object.hasOwn(scenarios, name))) {
  throw new Error('Uso: node audit/lighthouse.mjs [mobile|desktop] [inicio detalhe carrinho checkout]')
}

const port = 4197
const origin = 'http://127.0.0.1:' + port
const runId = new Date().toISOString().replace(/[:.]/g, '-')
const output = new URL('./reports/lighthouse/' + runId + '-' + profile + '/', import.meta.url)
await mkdir(output, { recursive: true })
const server = await startAuditServer(port)
const summary = []

try {
  for (const name of names) {
    const browser = await puppeteer.launch({
      executablePath: chromium.executablePath(),
      headless: true,
      pipe: false,
      defaultViewport: null,
    })
    try {
      const connected = await chromium.connectOverCDP(browser.wsEndpoint())
      const page = connected.contexts()[0].pages()[0]
      const [auditPage] = await browser.pages()
      await page.setViewportSize(profile === 'desktop' ? { width: 1440, height: 900 } : { width: 390, height: 844 })
      await prepareScenario(page, origin, name)

      const result = await lighthouse(page.url(), {
        output: ['html', 'json'],
        logLevel: 'error',
        locale: 'pt-BR',
        disableStorageReset: true,
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      }, profile === 'desktop' ? desktopConfig : undefined, auditPage)

      const [html, json] = result.report
      await Promise.all([
        writeFile(new URL(name + '.html', output), html),
        writeFile(new URL(name + '.json', output), json),
      ])
      const { lhr } = result
      if (lhr.runtimeError) throw new Error(lhr.runtimeError.message)
      if (new URL(lhr.finalDisplayedUrl).pathname !== scenarios[name].path) {
        throw new Error('Rota auditada inesperada: ' + lhr.finalDisplayedUrl)
      }
      await scenarios[name].ready(page).waitFor({ timeout: 10_000 })
      summary.push({
        scenario: name,
        url: lhr.finalDisplayedUrl,
        lighthouse: lhr.lighthouseVersion,
        scores: Object.fromEntries(Object.entries(lhr.categories).map(([category, { score }]) => [
          category, score === null ? null : Math.round(score * 100),
        ])),
      })
      console.log(name, summary.at(-1).scores)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      summary.push({ scenario: name, error: message })
      console.error(name, message)
      process.exitCode = 1
    } finally {
      await browser.close()
    }
  }
} finally {
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()))
  await writeFile(new URL('summary.json', output), JSON.stringify({ profile, results: summary }, null, 2) + '\n')
  console.log(fileURLToPath(output))
}
