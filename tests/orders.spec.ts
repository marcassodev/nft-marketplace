import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function openCheckout(page: Page, width: number, scenario: string) {
  await page.goto('/nfts/orbit-1')
  await page.getByRole('button', { name: /^Comprar( NFT)?$/i }).click()
  await page.getByRole('link', { name: 'Crie uma conta', exact: true }).click()
  await page.getByLabel('Nome de usuário').fill('Pedidos')
  await page.getByLabel('E-mail').fill('pedidos@example.test')
  await page.getByLabel('Senha', { exact: true }).fill('demo-test-123')
  await page.getByLabel('Confirmar senha').fill('demo-test-123')
  await page.getByRole('button', { name: /Criar conta|Criar perfil/ }).click()
  await page.getByRole('link', { name: 'Conectar e finalizar' }).click()
  await expect(page).toHaveURL(/checkout/)
  if (scenario) await page.goto('/checkout?orderScenario=' + scenario)
  if (width > 700) {
    await page.getByLabel('Nome de exibição').fill('Pedidos')
    await page.getByLabel('Nome de usuário').fill('pedidos')
    await page.getByLabel('Rede', { exact: false }).first().selectOption('Ethereum')
    await page.getByLabel('Nome do perfil').fill('Pedidos')
    await page.getByLabel('Endereço da carteira').fill('0xA91F123')
    await page.getByLabel('Tipo de carteira').selectOption('MetaMask')
  }
}

test('a lost order response recovers the same order after refresh', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, 'lost-response')
  const submission = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/orders'))
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  const request = await submission
  const key = request.headers()['idempotency-key']
  expect(key).toBeTruthy()
  await expect(page.getByText('Pagamento pendente.')).toBeVisible()
  await expect(page.getByText('A resposta da compra não chegou. Consultando a mesma tentativa.')).toBeVisible()
  await page.reload()
  await expect(page).toHaveURL(/confirmacao/)
  await expect(page.getByRole('heading', { name: 'Seus NFTs agora estão na sua carteira' })).toBeVisible()
  const result = await page.evaluate(async (attempt) => {
    const response = await fetch('/api/orders/' + attempt)
    return response.json()
  }, key)
  expect(result.status).toBe('confirmed')
  await expect(page.getByText(result.id, { exact: true }).first()).toBeVisible()
  const replay = await page.evaluate(async ({ key, payload }) => {
    const submit = (body: object) => fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    })
    const same = await submit(payload)
    const changed = await submit({ ...payload, provider: 'MetaMask' })
    const nft = await fetch('/api/nfts/orbit-1').then((response) => response.json())
    return { status: same.status, order: await same.json(), conflict: changed.status, available: nft.editions[0].available }
  }, { key, payload: request.postDataJSON() })
  expect(replay.status).toBe(200)
  expect(replay.order).toEqual(result)
  expect(replay.conflict).toBe(409)
  expect(replay.available).toBe(7)
})

test('declined payment preserves the cart and has no receipt', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, 'declined')
  const submissions: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) submissions.push(request.url())
  })
  const confirm = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  await confirm.evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })
  await expect(page.getByText('Pagamento recusado.')).toBeVisible()
  expect(submissions).toHaveLength(1)
  await page.getByRole('link', { name: 'Voltar ao carrinho' }).click()
  await expect(page.getByLabel('quantidade de Emerald Ape #042', { exact: true })).toHaveText('1')
  await page.goto('/confirmacao')
  await expect(page.getByText('Nenhuma compra para exibir.')).toBeVisible()
})

test('an inventory change requires a fresh confirmation', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, '')
  const confirm = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  const status = await page.evaluate(async () => {
    const headers = { 'Content-Type': 'application/json' }
    const quote = await fetch('/api/quotes', {
      method: 'POST', headers,
      body: JSON.stringify({ items: [{ nftId: 'orbit-1', editionId: 'standard', quantity: 1 }] }),
    }).then((response) => response.json())
    const response = await fetch('/api/orders', {
      method: 'POST', headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ reviewedQuote: quote, provider: 'MetaMask' }),
    })
    return response.status
  })
  expect(status).toBe(201)
  await confirm.click()
  await expect(page.getByRole('alert')).toHaveText('A cotação mudou. Revise os valores antes de confirmar novamente.')
  await expect(page).toHaveURL(/checkout/)
  await confirm.click()
  await expect(page).toHaveURL(/confirmacao/)
})
