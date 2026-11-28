/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { QueryFilters } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import { isResourceEvent, realtimePath } from './contracts'
import type { ClientEvents, ResourceEvent, ServerEvents } from './contracts'
import { sessionTokens } from '../kurio/session'
import { usePreview } from '../kurio/preview'
import type { QuoteRequest } from '../cart/quote-contract'

interface RealtimeState {
  connected: boolean
  nftEvents: ReadonlyMap<string, ResourceEvent>
}
const RealtimeContext = createContext<RealtimeState>({ connected: false, nftEvents: new Map() })

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, sessionLoading } = usePreview()
  if (sessionLoading) return children
  const token = user ? sessionTokens.get() : null
  return <RealtimeConnection key={token ?? 'visitor'} owner={user?.email} token={token}>{children}</RealtimeConnection>
}

function RealtimeConnection({ owner, token, children }: { owner?: string; token: string | null; children: ReactNode }) {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)
  const [nftEvents, setNftEvents] = useState<ReadonlyMap<string, ResourceEvent>>(() => new Map())

  useEffect(() => {
    const socket: Socket<ServerEvents, ClientEvents> = io({
      path: realtimePath,
      transports: ['websocket'],
      autoConnect: false,
      forceNew: true,
      reconnectionDelay: 300,
      reconnectionDelayMax: 1500,
      randomizationFactor: 0,
    })
    const versions = new Map<string, number>()
    const recentIds = new Set<string>()
    let active = true
    let ready = false
    let connectedBefore = false
    const isCurrent = () => active && (!owner || token === sessionTokens.get())

    function accept(name: string, event: ResourceEvent) {
      if (!isCurrent() || !ready || !isResourceEvent(event)) return false
      const key = name + ':' + event.resourceId
      const eventId = name + ':' + event.id
      if (recentIds.has(eventId) || event.version <= (versions.get(key) ?? 0)) return false
      versions.set(key, event.version)
      recentIds.add(eventId)
      if (recentIds.size > 512) recentIds.delete(recentIds.values().next().value!)
      return true
    }

    function refresh(filters: QueryFilters, cancel = true) {
      const pending = cancel ? queryClient.cancelQueries({ ...filters, type: 'active' }) : Promise.resolve()
      void pending.then(() => {
        if (isCurrent()) void queryClient.invalidateQueries(filters)
      })
    }

    socket.on('connect', () => socket.emit('stream.subscribe', token))
    socket.on('disconnect', () => {
      ready = false
      if (isCurrent()) setConnected(false)
    })
    socket.on('stream.ready', () => {
      if (!isCurrent()) return
      ready = true
      setConnected(true)
      refresh({ predicate: ({ queryKey }) => {
        const [type, account] = queryKey
        return type === 'catalog' || type === 'nft' || (type === 'cart-quote' && account === (owner ?? null)) ||
          (type === 'order' && Boolean(owner) && account === owner)
      } }, connectedBefore)
      connectedBefore = true
    })
    socket.on('nft.updated', (event) => {
      if (!accept('nft', event)) return
      setNftEvents((current) => new Map(current).set(event.resourceId, event))
      refresh({ predicate: ({ queryKey }) => {
        const [type, id, request] = queryKey
        return type === 'catalog' || (type === 'nft' && id === event.resourceId) ||
          (type === 'cart-quote' && id === (owner ?? null) &&
            (request as QuoteRequest).items.some(({ nftId }) => nftId === event.resourceId))
      } })
    })
    socket.on('order.updated', (event) => {
      if (!owner || !accept('order', event)) return
      refresh({ queryKey: ['order', owner, event.resourceId], exact: true })
    })
    socket.connect()
    return () => {
      active = false
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [owner, queryClient, token])

  return <RealtimeContext.Provider value={{ connected, nftEvents }}>{children}</RealtimeContext.Provider>
}

export function useRealtime() {
  return useContext(RealtimeContext)
}
