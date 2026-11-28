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

  const result = await page.evaluate(async () => {
    const mergePath = '/src/cart/merge.ts'
    const storagePath = '/src/cart/storage.ts'
    const { mergeVisitorCart } = await import(mergePath) as typeof import('../src/cart/merge')
    const { readCart, writeCart, accountKey } = await import(storagePath) as typeof import('../src/cart/storage')
    const first = accountKey('first')
    const second = accountKey('second')
    const initial = readCart()
    const item = initial.visitor[0]
    initial.accounts[first] = [{ ...item, quantity: 5 }]
    initial.accounts[second] = [{ ...item, quantity: 1 }]
    writeCart(initial)

    const getNft = async () => {
      const response = await fetch('/api/nfts/orbit-2')
      return { ...await response.json(), editions: [{ id: 'standard', label: '1/50', price: '1.45', available: 8 }] }
    }
    let failed = false
    try {
      await mergeVisitorCart(first, async () => { throw new Error('API unavailable') }, () => true)
    } catch {
      failed = true
    }
    const afterFailure = readCart()
    await Promise.all([
      mergeVisitorCart(first, getNft, () => true),
      mergeVisitorCart(first, getNft, () => true),
    ])
    return { failed, afterFailure, final: readCart(), first, second }
  })

  expect(result.failed).toBe(true)
  expect(result.afterFailure.visitor).toHaveLength(1)
  expect(result.afterFailure.accounts[result.first][0].quantity).toBe(5)
  expect(result.final.visitor).toEqual([])
  expect(result.final.accounts[result.first]).toMatchObject([{ quantity: 8, price: '1.45' }])
  expect(result.final.accounts[result.second]).toEqual(result.afterFailure.accounts[result.second])
})
