import type { ResourceEvent } from '../realtime/contracts'

type StreamEvent =
  | { name: 'nft.updated'; data: ResourceEvent }
  | { name: 'order.updated'; owner: string; data: ResourceEvent }

type Listener = (event: StreamEvent) => void
const listeners = new Set<Listener>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('kurio.mock.realtime')

function deliver(event: StreamEvent) {
  for (const listener of listeners) listener(event)
}

channel?.addEventListener('message', ({ data }: MessageEvent<StreamEvent>) => deliver(data))

export function publish(event: StreamEvent) {
  deliver(event)
  channel?.postMessage(event)
}

export function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
