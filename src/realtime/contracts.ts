export const realtimePath = '/kurio-stream'

export interface ResourceEvent {
  id: string
  resourceId: string
  version: number
}

export interface ServerEvents {
  'stream.ready': () => void
  'nft.updated': (event: ResourceEvent) => void
  'order.updated': (event: ResourceEvent) => void
}

export interface ClientEvents {
  'stream.subscribe': (token: string | null) => void
}

export function isResourceEvent(event: unknown): event is ResourceEvent {
  if (!event || typeof event !== 'object') return false
  const value = event as Partial<ResourceEvent>
  return typeof value.id === 'string' && typeof value.resourceId === 'string' &&
    typeof value.version === 'number' && Number.isSafeInteger(value.version) && value.version > 0
}
