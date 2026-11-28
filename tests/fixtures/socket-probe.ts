import { io } from 'socket.io-client'
import { realtimePath } from '../../src/realtime/contracts'

export function connectProbe(token: string | null) {
  const socket = io({ path: realtimePath, transports: ['websocket'], forceNew: true })
  socket.on('connect', () => socket.emit('stream.subscribe', token))
  return socket
}
