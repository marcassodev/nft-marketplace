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
    const response = await fetch('/api/orders/' + attempt, {
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
    })
    return response.json()
  }, key)
  expect(result.status).toBe('confirmed')
  await expect(page.getByText(result.id, { exact: true }).first()).toBeVisible()
  const replay = await page.evaluate(async ({ key, payload }) => {
    const submit = (body: object) => fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key,
        Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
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

test('an expired session returns to the same pending order after login', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, 'lost-response')
  const orders: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) orders.push(request.headers()['idempotency-key'])
  })
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByText('Pagamento pendente.')).toBeVisible()
  const response = await page.evaluate(async () => {
    const result = await fetch('/api/session/expire', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
    })
    return result.status
  })
  expect(response).toBe(204)
  await expect(page).toHaveURL(/\/login\?next=/)
  await page.getByLabel('E-mail').fill('pedidos@example.test')
  await page.getByLabel('Senha', { exact: true }).fill('demo-test-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/confirmacao/)
  expect(orders).toHaveLength(1)
  await expect(page.getByText('kurio-demo-' + orders[0], { exact: true }).first()).toBeVisible()
  await page.goto('/perfil')
  await page.getByRole('button', { name: /Sair/ }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('rui@example.test')
  await page.getByLabel('Senha', { exact: true }).fill('Kurio-demo-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/perfil$/)
  await expect(page.getByLabel('E-mail')).toHaveValue('rui@example.test')
  const otherAccountStatus = await page.evaluate(async (key) => {
    const result = await fetch('/api/orders/' + key, {
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
    })
    return result.status
  }, orders[0])
  expect(otherAccountStatus).toBe(404)
})

test('an inventory change requires a fresh confirmation', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, '')
  const confirm = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  const status = await page.evaluate(async () => {
    await fetch('/api/mock/realtime/pause', { method: 'POST' })
    const headers = { 'Content-Type': 'application/json' }
    const quote = await fetch('/api/quotes', {
      method: 'POST', headers,
      body: JSON.stringify({ items: [{ nftId: 'orbit-1', editionId: 'standard', quantity: 1 }] }),
    }).then((response) => response.json())
    const response = await fetch('/api/orders', {
      method: 'POST', headers: { ...headers, 'Idempotency-Key': crypto.randomUUID(),
        Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
      body: JSON.stringify({ reviewedQuote: quote, provider: 'MetaMask' }),
    })
    return response.status
  })
  expect(status).toBe(201)
  await confirm.click()
  await expect(page.getByRole('alert')).toHaveText('A cotação mudou. Revise os valores antes de confirmar novamente.')
  await expect(page).toHaveURL(/checkout/)
  await confirm.click()
  await page.evaluate(() => fetch('/api/mock/realtime/resume', { method: 'POST' }).then(({ status }) => status))
  await expect(page).toHaveURL(/confirmacao/)
})

test('a pending order reconciles over REST when Socket.IO reconnects', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, 'lost-response')
  const attempts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/orders')) attempts.push(request.headers()['idempotency-key'])
  })
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByText('Pagamento pendente.')).toBeVisible()
  await page.evaluate(() => fetch('/api/mock/realtime/pause', { method: 'POST' }).then(({ status }) => status))
  await expect(page.getByText('Reconectando atualizações do pedido…')).toBeVisible()
  await expect.poll(() => page.evaluate(async (key) => {
    const response = await fetch('/api/orders/' + key, {
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
    })
    return (await response.json()).status
  }, attempts[0]), { timeout: 8000 }).toBe('confirmed')
  await expect(page.getByText('Pagamento pendente.')).toBeVisible()
  await page.evaluate(() => fetch('/api/mock/realtime/resume', { method: 'POST' }).then(({ status }) => status))
  await expect(page).toHaveURL(/\/confirmacao/)
  expect(attempts).toHaveLength(1)
  await expect(page.getByText('kurio-demo-' + attempts[0], { exact: true }).first()).toBeVisible()
})

test('live catalog changes update checkout totals and block a sold-out edition', async ({ page, viewport }) => {
  await openCheckout(page, viewport?.width ?? 0, '')
  const button = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(button).toBeEnabled()
  for (const available of [4, 0]) {
    const status = await page.evaluate((available) => fetch('/api/mock/realtime/nfts/orbit-1/standard', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ price: '2.25', available }),
    }).then(({ status }) => status), available)
    expect(status).toBe(204)
    if (available) await expect(page.locator('.grand-total')).toContainText('2.251 ETH')
  }
  await expect(page.getByRole('status').filter({ hasText: 'Preço ou disponibilidade mudou' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('A quantidade disponível mudou')
  await expect(button).toBeDisabled()
})
