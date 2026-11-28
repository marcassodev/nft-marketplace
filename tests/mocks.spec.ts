import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function network(page: Page, mode: string | null, path = '/api/nfts') {
  const status = await page.evaluate(async ({ mode, path }) => (await fetch('/api/mock/network', {
    method: mode ? 'PUT' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: mode ? JSON.stringify({ mode, path }) : undefined,
  })).status, { mode, path })
  expect(status).toBe(204)
}

test('slow catalog displays skeletons, then recovers from an HTTP failure', async ({ page }) => {
  await page.goto('/')
  const nft = page.getByRole('link', { name: /Emerald Ape #042/ }).first()
  await expect(nft).toBeVisible()
  await network(page, 'slow')
  await page.reload()
  await expect(page.locator('.skeleton-grid .skeleton').first()).toBeVisible()
  await expect(nft).toBeVisible()
  await network(page, 'unavailable')
  await page.reload()
  const alert = page.getByRole('alert').filter({ hasText: 'carregar o catálogo' })
  await expect(alert).toBeVisible()
  await network(page, null)
  await alert.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(nft).toBeVisible()
})

test('reset clears persisted scenario data and restores catalog fixtures', async ({ page }) => {
  await page.goto('/nfts/orbit-1')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.evaluate(() => fetch('/api/mock/realtime/nfts/orbit-1/standard', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ price: '9', available: 2 }),
  }))
  await expect(page.locator('.detail-price .price')).toHaveText('9 ETH')
  await network(page, 'offline', '/api/nfts/orbit-1')
  const status = await page.evaluate(async () => {
    localStorage.setItem('unrelated-data', 'keep')
    return (await fetch('/api/mock/reset', { method: 'POST' })).status
  })
  expect(status).toBe(204)
  await page.reload()
  await expect(page.locator('.detail-price .price')).toHaveText('1.19 ETH')
  expect(await page.evaluate(() => localStorage.getItem('unrelated-data'))).toBe('keep')
  await page.goto('/cart')
  await expect(page.getByText('Seu carrinho está vazio.')).toBeVisible()
})

test('catalog discards a slow search after the query changes', async ({ page, viewport }) => {
  await page.goto('/')
  await expect(page.locator('.nft-grid a').first()).toBeVisible()
  if ((viewport?.width ?? 0) > 700) await page.getByRole('button', { name: 'Buscar NFTs' }).click()
  const search = page.locator('input[aria-label="Buscar NFTs"]:visible').first()
  const oldRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/nfts' && url.searchParams.get('q') === 'E'
  })
  await search.fill('E')
  const obsolete = await oldRequest
  const stopped = page.waitForEvent('requestfailed', { predicate: (request) => request === obsolete })
  await search.fill('Golden Beat')
  await stopped
  await expect(page.locator('.nft-grid').getByRole('link', { name: /Golden Beat #207/ })).toBeVisible()
  await expect(page.locator('.nft-grid').getByRole('link', { name: /Emerald Ape #042/ })).toHaveCount(0)
})

test('network control simulates 400, lost connection and Axios timeout', async ({ page }) => {
  await page.goto('/nfts/orbit-1')
  const detail = page.getByRole('heading', { name: 'Emerald Ape #042', exact: true })
  await expect(detail).toBeVisible()
  const endpoint = '/api/nfts/orbit-1'
  const alert = page.getByRole('alert').filter({ hasText: 'carregar o NFT' })

  await network(page, 'bad-request', endpoint)
  const badRequest = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint)
  await page.reload()
  expect((await badRequest).status()).toBe(400)
  await expect(alert).toBeVisible()

  for (const mode of ['offline', 'timeout']) {
    await network(page, mode, endpoint)
    const failure = page.waitForEvent('requestfailed', { predicate: (request) => new URL(request.url()).pathname === endpoint })
    await alert.getByRole('button', { name: 'Tentar novamente' }).click()
    await failure
    await expect(alert).toBeVisible({ timeout: 7000 })
  }
  await network(page, null)
  await alert.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(detail).toBeVisible()
})
