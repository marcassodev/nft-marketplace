/** @typedef {import('@playwright/test').Page} Page */

const nft = '/nfts/orbit-1'
const edition = /Emerald Ape #042/
const heading = (page, name) => page.getByRole('heading', { name, exact: true })

/** @type {Record<string, { path: string, ready: (page: Page) => import('@playwright/test').Locator }>} */
export const scenarios = {
  inicio: { path: '/', ready: (page) => page.getByRole('link', { name: edition }).first() },
  detalhe: { path: nft, ready: (page) => heading(page, 'Emerald Ape #042') },
  carrinho: { path: '/cart', ready: (page) => page.locator('.cart-summary .grand-total') },
  checkout: { path: '/checkout', ready: (page) => page.getByRole('button', { name: 'Confirmar compra' }).and(page.locator(':enabled')) },
}

/** @param {Page} page @param {string} origin @param {keyof typeof scenarios} name */
export async function prepareScenario(page, origin, name) {
  if (!['carrinho', 'checkout'].includes(name)) {
    await page.goto(origin + scenarios[name].path)
  } else {
    await page.goto(origin + nft)
    await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
    await page.getByText('NFT adicionado ao carrinho.').waitFor()
    await page.goto(origin + '/cart')
    if (name === 'checkout') {
      await page.getByRole('link', { name: 'Conectar e finalizar' }).click()
      await page.waitForURL('**/login?next=*')
      await page.getByRole('link', { name: 'Crie uma conta', exact: true }).click()
      await page.getByLabel('Nome de usuário').fill('Colecionador')
      await page.getByLabel('E-mail').fill('auditoria@example.test')
      await page.getByLabel('Senha', { exact: true }).fill('kurio-demo-audit-123')
      await page.getByLabel('Confirmar senha').fill('kurio-demo-audit-123')
      await page.getByRole('button', { name: /Criar conta|Criar perfil/ }).click()
      await page.waitForURL('**/checkout')
    }
  }

  await scenarios[name].ready(page).waitFor()
  if (name === 'carrinho') await page.locator('.recommendations .nft-card-link').first().waitFor()
}
