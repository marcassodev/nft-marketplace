import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import lighthouse, { desktopConfig } from 'lighthouse'
import puppeteer from 'puppeteer-core'
import { prepareScenario, scenarios } from './scenarios.mjs'
import { startAuditServer } from './serve.mjs'

const routes = ['inicio', 'detalhe']
const repetitions = 3
const metricAudits = {
  lcpMs: 'largest-contentful-paint',
  cls: 'cumulative-layout-shift',
  tbtMs: 'total-blocking-time',
}
const categories = ['performance', 'accessibility', 'best-practices', 'seo']

const [profile = 'mobile', ...selected] = process.argv.slice(2)
const names = selected.length ? [...new Set(selected)] : routes
if (!['mobile', 'desktop'].includes(profile) || names.some((name) => !routes.includes(name))) {
  throw new Error('Uso: node audit/lighthouse.mjs [mobile|desktop] [inicio detalhe]')
}

const port = 4197
const origin = 'http://127.0.0.1:' + port
const runId = new Date().toISOString().replace(/[:.]/g, '-')
const output = new URL('./reports/lighthouse/' + runId + '-' + profile + '/', import.meta.url)
await mkdir(output, { recursive: true })
const server = await startAuditServer(port)
const results = []

function medianGroup(samples, key) {
  if (samples.length !== repetitions || samples.some((sample) => sample.error)) return null
  return Object.fromEntries(Object.keys(samples[0][key]).map((metric) => {
    const values = samples.map((sample) => sample[key][metric])
    return [metric, values.every(Number.isFinite) ? values.sort((a, b) => a - b)[1] : null]
  }))
}

async function measure(name, sample) {
  const browser = await puppeteer.launch({
    executablePath: chromium.executablePath(),
    headless: true,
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
      onlyCategories: categories,
    }, profile === 'desktop' ? desktopConfig : undefined, auditPage)

    const prefix = name + '-' + sample
    const reports = { html: prefix + '.html', json: prefix + '.json' }
    const [html, json] = result.report
    await Promise.all([
      writeFile(new URL(reports.html, output), html),
      writeFile(new URL(reports.json, output), json),
    ])

    const { lhr } = result
    if (lhr.runtimeError) throw new Error(lhr.runtimeError.message)
    if (new URL(lhr.finalDisplayedUrl).pathname !== scenarios[name].path) {
      throw new Error('Rota auditada inesperada: ' + lhr.finalDisplayedUrl)
    }
    await scenarios[name].ready(page).waitFor({ timeout: 10_000 })

    const metrics = Object.fromEntries(Object.entries(metricAudits).map(([metric, id]) => {
      const value = lhr.audits[id]?.numericValue
      if (!Number.isFinite(value)) throw new Error('Métrica indisponível: ' + id)
      return [metric, value]
    }))
    const scores = Object.fromEntries(Object.entries(lhr.categories).map(([category, { score }]) => [
      category, score === null ? null : Math.round(score * 100),
    ]))
    return { sample, url: lhr.finalDisplayedUrl, lighthouse: lhr.lighthouseVersion, metrics, scores, reports }
  } finally {
    await browser.close()
  }
}

try {
  for (const scenario of names) {
    const samples = []
    for (let sample = 1; sample <= repetitions; sample++) {
      try {
        const measurement = await measure(scenario, sample)
        samples.push(measurement)
        console.log(scenario, sample + '/' + repetitions, measurement.metrics)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        samples.push({ sample, error: message })
        console.error(scenario, sample + '/' + repetitions, message)
        process.exitCode = 1
      }
    }
    const medians = medianGroup(samples, 'metrics')
    results.push({ scenario, samples, medians, medianScores: medianGroup(samples, 'scores') })
    if (medians) console.log(scenario, 'medianas', medians)
  }
} finally {
  await writeFile(new URL('summary.json', output), JSON.stringify({ profile, repetitions, results }, null, 2) + '\n')
  console.log(fileURLToPath(output))
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()))
}
