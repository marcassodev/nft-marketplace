import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

test('mobile checkout validates fields, retries a refused wallet and requires reconnection', async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) > 700, 'Mobile checkout regression')
  await openCheckout(page, '', false)
  await page.goto('/checkout?walletScenario=declined')
  await page.getByLabel('Nome de exibição').fill(' ')
  await page.getByLabel('E-mail').fill('email-invalido')
  await page.getByLabel('Endereço da carteira').fill('0x123')
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByLabel('Nome de exibição')).toBeFocused()
  await expect(page.getByLabel('Nome de exibição')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('E-mail')).toHaveAccessibleDescription('Informe um e-mail válido.')
  await expect(page.getByLabel('Endereço da carteira')).toHaveAccessibleDescription('Informe um endereço 0x com 40 dígitos hexadecimais.')
  await page.getByLabel('E-mail').fill('pedidos@example.test')
  await fillCheckout(page)
  const connect = page.getByRole('button', { name: 'Conectar carteira' })
  await connect.click()
  await expect(page.getByText('Conexão com a carteira recusada.')).toBeVisible()
  await connect.click()
  await expect(page.getByText('Carteira conectada.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Desconectar carteira' }).click()
  await expect(page.getByText('Carteira desconectada.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page.getByText('Conecte a carteira antes de confirmar a compra.')).toBeVisible()
  await connect.click()
  await expect(page.getByText('Carteira conectada.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  await expect(page).toHaveURL(/confirmacao/)
})

async function fillCheckout(page: Page) {
  await page.getByLabel('Nome de exibição').fill('Pedidos')
  await page.getByLabel('Nome de usuário').fill('pedidos')
  await page.getByRole('combobox', { name: 'Rede', exact: true }).selectOption('Ethereum')
  await page.getByLabel('Nome do perfil').fill('Pedidos')
  await page.getByLabel('Endereço da carteira').fill('0x' + '1'.repeat(40))
}

async function openCheckout(page: Page, scenario: string, connect = true) {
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
  if (!connect) return ''
  await fillCheckout(page)
  const response = page.waitForResponse((result) => result.request().method() === 'POST' && result.url().endsWith('/api/checkout/wallet'))
  await page.getByRole('button', { name: 'Conectar carteira' }).click()
  await expect(page.getByText('Carteira conectada.', { exact: true })).toBeVisible()
  return (await (await response).json()).id as string
}

test('a lost order response recovers the same order after refresh', async ({ page }) => {
  await openCheckout(page, 'lost-response')
  const submission = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/orders'))
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  const request = await submission
  const key = request.headers()['idempotency-key']
  expect(key).toBeTruthy()
  await expect(page.getByText('Pagamento pendente.')).toBeVisible()
  const additionalItem = await page.evaluate(async () => {
    const response = await fetch('/api/cart/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
      body: JSON.stringify({ nftId: 'orbit-2', editionId: 'standard', quantity: 1 }),
    })
    return response.status
  })
  expect(additionalItem).toBe(200)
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
  const cart = await page.evaluate(async (orderId) => {
    const response = await fetch('/api/cart/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
      body: JSON.stringify({ orderId }),
    })
    return response.json()
  }, result.id)
  expect(cart.items).toHaveLength(1)
  expect(cart.items[0]).toMatchObject({ nftId: 'orbit-2', quantity: 1 })
})

test('declined payment preserves the cart and has no receipt', async ({ page }) => {
  await openCheckout(page, 'declined')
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

test('an expired session returns to the same pending order after login', async ({ page }) => {
  await openCheckout(page, 'lost-response')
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

test('an inventory change requires a fresh confirmation', async ({ page }) => {
  const walletConnectionId = await openCheckout(page, '')
  const confirm = page.getByRole('button', { name: 'Confirmar compra' })
  await expect(confirm).toBeEnabled()
  const status = await page.evaluate(async (walletConnectionId) => {
    await fetch('/api/mock/realtime/pause', { method: 'POST' })
    const headers = { 'Content-Type': 'application/json' }
    const quote = await fetch('/api/quotes', {
      method: 'POST', headers,
      body: JSON.stringify({ items: [{ nftId: 'orbit-1', editionId: 'standard', quantity: 1 }] }),
    }).then((response) => response.json())
    const response = await fetch('/api/orders', {
      method: 'POST', headers: { ...headers, 'Idempotency-Key': crypto.randomUUID(),
        Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
      body: JSON.stringify({ reviewedQuote: quote, provider: 'Coinbase Wallet', walletConnectionId,
        collector: { display: 'Pedidos', alias: 'pedidos', profile: 'Pedidos', email: 'pedidos@example.test', notes: '' } }),
    })
    return response.status
  }, walletConnectionId)
  expect(status).toBe(201)
  await confirm.click()
  await expect(page.getByRole('alert')).toHaveText('A cotação mudou. Revise os valores antes de confirmar novamente.')
  await expect(page).toHaveURL(/checkout/)
  await confirm.click()
  await page.evaluate(() => fetch('/api/mock/realtime/resume', { method: 'POST' }).then(({ status }) => status))
  await expect(page).toHaveURL(/confirmacao/)
})

test('a pending order reconciles over REST when Socket.IO reconnects', async ({ page }) => {
  await openCheckout(page, 'lost-response')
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

test('live catalog changes update checkout totals and block a sold-out edition', async ({ page }) => {
  await openCheckout(page, '')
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

test('private order events only reach their owner in a second tab', async ({ page, context }) => {
  await openCheckout(page, '')
  const other = await context.newPage()
  await other.goto('/login')
  await other.getByLabel('E-mail').fill('rui@example.test')
  await other.getByLabel('Senha', { exact: true }).fill('Kurio-demo-2026')
  await other.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(other).toHaveURL(/perfil/)

  async function observe(tab: Page) {
    const events: { name: string; resourceId: string; version: number }[] = []
    await tab.exposeFunction('recordSocketEvent', (event: typeof events[number]) => events.push(event))
    await tab.evaluate(async () => {
      const path = '/tests/fixtures/socket-probe.ts'
      const { connectProbe } = await import(path) as typeof import('./fixtures/socket-probe')
      const socket = connectProbe(sessionStorage.getItem('kurio.session.token'))
      const record = (window as unknown as { recordSocketEvent: (event: object) => void }).recordSocketEvent
      socket.onAny((name, data) => {
        if (name === 'order.updated' || name === 'nft.updated') record({ name, ...data })
      })
      await new Promise<void>((resolve) => socket.once('stream.ready', resolve))
    })
    return events
  }

  const [ownerEvents, otherEvents] = await Promise.all([observe(page), observe(other)])
  const posted = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/orders'))
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  const key = (await posted).headers()['idempotency-key']
  await expect(page).toHaveURL(/confirmacao/)
  await expect.poll(() => ownerEvents.some((event) =>
    event.name === 'order.updated' && event.resourceId === key && event.version === 2)).toBe(true)
  // A later public event acts as a barrier on both live streams.
  await other.evaluate(() => fetch('/api/mock/realtime/nfts/orbit-2/standard', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ price: '2.25', available: 4 }),
  }))
  await expect.poll(() => otherEvents.some((event) => event.name === 'nft.updated' && event.resourceId === 'orbit-2')).toBe(true)
  expect(otherEvents.filter((event) => event.name === 'order.updated')).toEqual([])
  const status = await other.evaluate(async (key) => (await fetch('/api/orders/' + key, {
    headers: { Authorization: 'Bearer ' + sessionStorage.getItem('kurio.session.token') },
  })).status, key)
  expect(status).toBe(404)
})
