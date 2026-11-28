import type { Edition } from '../catalog/contracts'
import { itemKey } from '../cart/storage'

const prefix = 'kurio.mock.catalog.'
type Override = Pick<Edition, 'price' | 'available'>
interface CatalogOverride { version: number; editions: Record<string, Override> }

export function catalogOverride(nftId: string): CatalogOverride {
  return JSON.parse(localStorage.getItem(prefix + nftId) || '{"version":0,"editions":{}}') as CatalogOverride
}

export function updateCatalogRevision(nftId: string, override?: { editionId: string; fields: Override }) {
  const previous = catalogOverride(nftId)
  const version = previous.version + 1
  const editions = override ? {
    ...previous.editions, [itemKey({ nftId, editionId: override.editionId })]: override.fields,
  } : previous.editions
  localStorage.setItem(prefix + nftId, JSON.stringify({
    version, editions,
  }))
  return version
}
