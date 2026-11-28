import { http, HttpResponse, ws } from 'msw'
import { toSocketIo } from '@mswjs/socket.io-binding'
import { realtimePath } from '../realtime/contracts'
import { fixtures } from './catalog'
import { updateCatalogRevision } from './catalog-overrides'
import { getSessionUserForToken } from './session'
import { publish, subscribe } from './stream-bus'

const socketUrl = new URL(realtimePath + '/', location.href)
socketUrl.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
const stream = ws.link(socketUrl.href)
const connections = new Set<{ close: () => void; acknowledge: () => void }>()
let paused = false

export function resetMockRealtime() {
  paused = false
  for (const connection of connections) connection.close()
}

export const realtimeHandlers = [
  stream.addEventListener('connection', (connection) => {
    const { client, rawClient } = toSocketIo(connection)
    let token: string | null = null
    let subscribed = false
    client.on('stream.subscribe', (_event, credential: unknown) => {
      token = typeof credential === 'string' ? credential : null
      subscribed = true
      if (!paused) client.emit('stream.ready')
    })
    const stop = subscribe((event) => {
      if (!paused && subscribed && (event.name === 'nft.updated' || getSessionUserForToken(token)?.email === event.owner)) {
        client.emit(event.name, event.data)
      }
    })
    const controls = {
      close: () => rawClient.close(1012, 'Mock stream paused'),
      acknowledge: () => { if (subscribed) client.emit('stream.ready') },
    }
    connections.add(controls)
    const heartbeat = setInterval(() => rawClient.send('2'), 20_000)
    rawClient.addEventListener('close', () => {
      stop()
      connections.delete(controls)
      clearInterval(heartbeat)
    }, { once: true })
  }),
  http.patch('/api/mock/realtime/nfts/:id/:edition', async ({ params, request }) => {
    const nft = fixtures.find(({ id }) => id === params.id)
    const edition = nft?.editions.find(({ id }) => id === params.edition)
    if (!nft || !edition) return HttpResponse.json({ code: 'NFT_NOT_FOUND' }, { status: 404 })
    const body = await request.json().catch(() => null) as { price?: string; available?: number; replay?: boolean } | null
    if (typeof body?.price !== 'string' || !/^\d{1,18}(\.\d{1,18})?$/.test(body.price) ||
        typeof body.available !== 'number' || !Number.isSafeInteger(body.available) || body.available < 0) {
      return HttpResponse.json({ code: 'INVALID_NFT_UPDATE' }, { status: 400 })
    }
    const { price, available, replay } = body
    await navigator.locks.request('kurio.mock.orders', () => {
      if (replay) updateCatalogRevision(nft.id)
      const version = updateCatalogRevision(nft.id, { editionId: edition.id, fields: { price, available } })
      const data = { id: nft.id + ':' + version, resourceId: nft.id, version }
      publish({ name: 'nft.updated', data })
      if (replay) {
        publish({ name: 'nft.updated', data })
        publish({ name: 'nft.updated', data: { ...data, id: nft.id + ':' + (version - 1), version: version - 1 } })
      }
    })
    return new HttpResponse(null, { status: 204 })
  }),
  http.post('/api/mock/realtime/:state', ({ params }) => {
    if (params.state !== 'pause' && params.state !== 'resume') return new HttpResponse(null, { status: 404 })
    const next = params.state === 'pause'
    if (paused === next) return new HttpResponse(null, { status: 204 })
    paused = next
    for (const connection of connections) {
      if (paused) connection.close()
      else connection.acknowledge()
    }
    return new HttpResponse(null, { status: 204 })
  }),
]
