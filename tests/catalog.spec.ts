import { expect, test } from '@playwright/test'

test('catalog composes collection filters with pagination, back, search and refresh', async ({ page, isMobile, viewport }) => {
  const mobile = isMobile || (viewport?.width ?? 0) <= 700
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Seja dono/i })).toBeVisible()
  if (mobile) await page.getByRole('button', { name: 'Filtros' }).click()
  await page.getByRole('button', { name: /^Arte digital/ }).click()
  await expect(page.getByRole('link', { name: /Emerald Ape #042/ })).toBeVisible()
  await page.getByRole('button', { name: 'Próxima página' }).click()
  await expect(page).toHaveURL(/page=2/)
  await page.reload()
  await expect(page.getByText('Página 2', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: /Emerald Ape #042/ })).toBeVisible()
  if (!mobile) await page.getByRole('button', { name: 'Buscar NFTs' }).click()
  await page.getByRole('searchbox', { name: 'Buscar NFTs' }).fill('nft inexistente')
  await expect(page.getByText('Nenhum NFT encontrado.')).toBeVisible()
})

test('detail supports direct navigation, edition availability and missing NFTs', async ({ page }) => {
  await page.goto('/nfts/orbit-1')
  await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible()
  await page.getByRole('button', { name: '1/10', exact: true }).click()
  await expect(page.getByText('Esta edição está esgotada.')).toBeVisible()
  await page.goto('/nfts/unknown')
  await expect(page.getByText('NFT não encontrado.')).toBeVisible()
})
