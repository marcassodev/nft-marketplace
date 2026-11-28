import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'
import type { CatalogResponse, CatalogSearch, Nft } from './contracts'

const api = axios.create({ baseURL: '/api', timeout: 5000 })

export const catalogQuery = (search: CatalogSearch) => queryOptions({
  queryKey: ['catalog', search],
  queryFn: async ({ signal }) => (await api.get<CatalogResponse>('/nfts', { params: search, signal })).data,
})

export const nftQuery = (id: string) => queryOptions({
  queryKey: ['nft', id],
  queryFn: async ({ signal }) => (await api.get<Nft>('/nfts/' + encodeURIComponent(id), { signal })).data,
})
