import { expect, test } from '@playwright/test'

test('cart controls stay inside their containers at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto('/nfts/orbit-1')
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.goto('/cart')

  const line = page.locator('li.cart-line').first()
  const remove = line.getByRole('button', { name: /Remover/ })
  await expect(remove).toBeVisible()
  const lineBox = (await line.boundingBox())!
  const removeBox = (await remove.boundingBox())!
  expect(removeBox.x + removeBox.width).toBeLessThanOrEqual(lineBox.x + lineBox.width)
  const coupon = page.getByRole('textbox', { name: 'Código promocional' })
  expect((await coupon.boundingBox())?.width).toBeGreaterThan(160)
})

test('visitor cart keeps editions, quantities and totals across a refresh', async ({ page }) => {
  await page.goto('/nfts/orbit-2')
  const increase = page.getByRole('button', { name: 'Aumentar quantidade', exact: true })
  await increase.click()
  await increase.click()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.getByRole('button', { name: '1/10', exact: true }).click()
  await increase.click()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.goto('/cart')
  await page.reload()
  await expect(page.getByText('9.73 ETH', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remover Violet Nomad #314 1/10' }).click()
  await expect(page.getByText('9.73 ETH', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remover Violet Nomad #314 1/50' }).click()
  await expect(page.getByText('Seu carrinho está vazio.')).toBeVisible()
})

test('adding an edition again cannot exceed available stock', async ({ page }) => {
  await page.goto('/nfts/orbit-2')
  await page.getByRole('button', { name: '1/10', exact: true }).click()
  await page.getByRole('button', { name: 'Aumentar quantidade', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByRole('alert')).toHaveText('Apenas 2 disponíveis nesta edição.')
})

test('account merge preserves the visitor cart on failure and consumes it once on retry', async ({ page }) => {
  await page.goto('/nfts/orbit-2')
  const increase = page.getByRole('button', { name: 'Aumentar quantidade', exact: true })
  for (let i = 0; i < 4; i++) await increase.click()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  await expect(page.getByText('NFT adicionado ao carrinho.')).toBeVisible()

  await page.evaluate(() => fetch('/api/mock/cart/fail-merge', { method: 'POST' }))
  await page.goto('/login?next=/cart')
  await page.getByLabel('E-mail').fill('lia@example.test')
  await page.getByLabel('Senha', { exact: true }).fill('Kurio-demo-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Não foi possível mesclar o carrinho de visitante.')
  const beforeRetry = await page.evaluate(async () => {
    const visitor = await fetch('/api/cart').then((response) => response.json())
    const account = await fetch('/api/cart', {
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
    }).then((response) => response.json())
    await fetch('/api/mock/cart/fail-merge', { method: 'DELETE' })
    return { visitor, account }
  })
  expect(beforeRetry.visitor.items).toMatchObject([{ quantity: 5 }])
  expect(beforeRetry.account.items).toEqual([])
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  const quantity = page.getByLabel('quantidade de Violet Nomad #314', { exact: true })
  await expect(quantity).toHaveText('5')
  await page.reload()
  await expect(quantity).toHaveText('5')
  const visitor = await page.evaluate(() => fetch('/api/cart').then((response) => response.json()))
  expect(visitor.items).toEqual([])
})
