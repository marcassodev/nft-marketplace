import { expect, test } from '@playwright/test'

test('the quote API uses catalog prices and validates coupon and stock', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Emerald Ape #042/ })).toBeVisible()

  const quote = (coupon: string, quantity: number) => page.evaluate(async (input) => {
    const response = await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coupon: input.coupon,
        items: [{ nftId: 'orbit-1', editionId: 'standard', quantity: input.quantity }],
      }),
    })
    return { status: response.status, body: await response.json() }
  }, { coupon, quantity })

  const valid = await quote(' kurio10 ', 3)
  expect(valid.status).toBe(200)
  expect(valid.body).toMatchObject({ subtotal: '3.57', discount: '0.357', networkFee: '0.001', total: '3.214' })
  await expect(quote('EXPIRED', 3)).resolves.toEqual({ status: 422, body: { code: 'EXPIRED_COUPON' } })
  await expect(quote('UNKNOWN', 3)).resolves.toEqual({ status: 422, body: { code: 'INVALID_COUPON' } })
  await expect(quote('KURIO10', 9)).resolves.toEqual({ status: 409, body: { code: 'AVAILABILITY_CONFLICT' } })
})
