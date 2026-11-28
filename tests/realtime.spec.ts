import { expect, test } from '@playwright/test'

test('a catalog event updates an open cart and ignores replayed versions', async ({ page }) => {
  await page.goto('/nfts/orbit-1')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.goto('/cart')
  const total = page.locator('.grand-total')
  await expect(total).toContainText('1.191 ETH')
  const quoteRequests: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/quotes')) quoteRequests.push(request.url())
  })
  const status = await page.evaluate(async () => {
    const response = await fetch('/api/mock/realtime/nfts/orbit-1/standard', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ price: '2.25', available: 4, replay: true }),
    })
    return response.status
  })
  expect(status).toBe(204)
  await expect(page.getByRole('status').filter({ hasText: 'Preço ou disponibilidade mudou' })).toBeVisible()
  await expect(total).toContainText('2.251 ETH')
  expect(quoteRequests).toHaveLength(1)
  await page.goto('/nfts/orbit-1')
  await expect(page.locator('.detail-price .price')).toHaveText('2.25 ETH')
})
