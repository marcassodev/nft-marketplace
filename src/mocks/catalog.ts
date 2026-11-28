import Decimal from 'decimal.js'
import { delay, http, HttpResponse } from 'msw'
import { collections, parseCatalogSearch } from '../catalog/contracts'
import type { CatalogResponse, Nft } from '../catalog/contracts'
import { itemKey } from '../cart/storage'
import { reservedQuantities } from './order-store'
import { catalogOverride } from './catalog-overrides'

const names = [
  ['Emerald Ape', '042', '1.19'], ['Violet Nomad', '314', '1.39'], ['Ivory Baron', '088', '1.79'],
  ['Golden Beat', '207', '0.99'], ['Neon Vessel', '552', '1.99'], ['Cosmic Bloom', '118', '1.29'],
  ['Sage Nomad', '009', '1.69'], ['Golden Signal', '160', '0.39'],
]

export const fixtures: Nft[] = Array.from({ length: 45 }, (_, index) => {
  const [name, token, price] = names[index % names.length]
  const serial = index < names.length ? token : String(600 + index)
  const value = new Decimal(price)
  return {
    id: (index < 23 ? 'orbit-' : 'prism-') + (index < 23 ? index + 1 : index - 22),
    name: name + ' #' + serial,
    token: '#' + serial.padStart(4, '0'),
    collection: collections[index < 8 ? 0 : (index - 7) % collections.length],
    rare: index % 5 === 2,
    description: 'Um colecionável digital finalizado à mão da coleção Kurio Editions, verificado na Ethereum, com arte desbloqueável e acesso para colecionadores.',
    editions: [
      { id: 'standard', label: '1/50', price, available: 8 },
      { id: 'limited', label: '1/10', price: value.times(2).toFixed(2), available: index === 0 ? 0 : 2 },
      { id: 'unique', label: '1/1', price: value.times(3).toFixed(2), available: 1 },
      { id: 'open', label: 'Aberta', price: value.times('0.8').toFixed(2), available: 25 },
    ],
  }
})
const counts = Object.fromEntries(collections.map((collection) => [collection, fixtures.filter((nft) => nft.collection === collection).length]))

export function currentCatalog() {
  const reserved = reservedQuantities()
  return fixtures.map((nft) => {
    const { editions } = catalogOverride(nft.id)
    return {
      ...nft,
      editions: nft.editions.map((edition) => {
        const key = itemKey({ nftId: nft.id, editionId: edition.id })
        const current = { ...edition, ...editions[key] }
        return { ...current, available: Math.max(0, current.available - (reserved.get(key) ?? 0)) }
      }),
    }
  })
}

export const handlers = [
  http.get('/api/nfts', async ({ request }) => {
    const search = parseCatalogSearch(Object.fromEntries(new URL(request.url).searchParams))
    await delay(search.q.length === 1 ? 350 : 90)
    const items = currentCatalog().filter((nft) =>
      (!search.collection || nft.collection === search.collection) &&
      nft.name.toLowerCase().includes(search.q.trim().toLowerCase()),
    )
    if (search.sort === 'launches') items.reverse()
    if (search.sort === 'popular') items.sort((a, b) => Number(b.rare) - Number(a.rare))
    if (search.sort === 'price-asc' || search.sort === 'price-desc') {
      const direction = search.sort === 'price-asc' ? 1 : -1
      items.sort((a, b) => direction * new Decimal(a.editions[0].price).cmp(b.editions[0].price))
    }
    const pageSize = 9
    const start = (search.page - 1) * pageSize
    return HttpResponse.json<CatalogResponse>({ items: items.slice(start, start + pageSize), pages: Math.ceil(items.length / pageSize), counts })
  }),
  http.get('/api/nfts/:id', async ({ params }) => {
    await delay(100)
    const nft = currentCatalog().find((item) => item.id === params.id)
    return nft ? HttpResponse.json(nft) : HttpResponse.json({ code: 'NFT_NOT_FOUND' }, { status: 404 })
  }),
]
