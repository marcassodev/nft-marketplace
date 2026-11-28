export const collections = ['Arte digital', 'Fotografia', 'Música', 'Arte 3D', 'Colecionáveis', 'Generativa', 'Jogos', 'Assinaturas', 'Utilidade'] as const
export const sortOptions = ['recent', 'price-asc', 'price-desc', 'launches', 'popular'] as const

export interface CatalogSearch {
  q: string
  collection: string
  sort: typeof sortOptions[number]
  page: number
}

export function parseCatalogSearch(raw: { q?: unknown; collection?: unknown; sort?: unknown; page?: unknown }): CatalogSearch {
  const page = Number(raw.page)
  return {
    q: typeof raw.q === 'string' ? raw.q.slice(0, 100) : '',
    collection: collections.find((name) => name === raw.collection) ?? '',
    sort: sortOptions.find((sort) => sort === raw.sort) ?? 'recent',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  }
}

export interface Edition {
  id: string
  label: string
  price: string
  available: number
}

export interface Nft {
  id: string
  name: string
  collection: typeof collections[number]
  description: string
  editions: Edition[]
  token?: string
  rare?: boolean
}

export interface CatalogResponse {
  items: Nft[]
  pages: number
  counts: Record<string, number>
}
