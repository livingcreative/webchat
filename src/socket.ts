// WebSocket connection to the chat server.
import type { ClientMessage, ServerMessage } from './protocol.ts'

type WithUid = Extract<ServerMessage, { uid: string }>
type Waiter = { resolve: (message: ServerMessage) => void; reject: (error: Error) => void; timer?: number }

let socket: WebSocket | null = null
const waiters = new Map<string, Waiter>()

/** Opens the connection and logs in as `userId`. Messages nobody waits for go to `onMessage`. */
export function connect(userId: string, onMessage: (message: ServerMessage) => void) {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
  const ws = new WebSocket(`${protocol}://${location.host}/ws`)
  socket = ws

  ws.onopen = () => send({ type: 'login', id: userId })

  ws.onmessage = event => {
    const message = JSON.parse(event.data) as ServerMessage

    if ('uid' in message) {
      const key = `${message.type}:${message.uid}`
      const waiter = waiters.get(key)
      if (waiter) {
        waiters.delete(key)
        clearTimeout(waiter.timer)
        waiter.resolve(message)
        return
      }
    }

    onMessage(message)
  }

  ws.onclose = () => {
    if (socket === ws) socket = null
    for (const waiter of waiters.values()) {
      clearTimeout(waiter.timer)
      waiter.reject(new Error('Connection closed'))
    }
    waiters.clear()
  }
}

export function disconnect() {
  socket?.close()
  socket = null
}

export function send(message: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  } else {
    console.warn('WebSocket is not open, dropped', message.type)
  }
}

/**
 * Resolves with the next `type` message for `uid`.
 * Call it before sending whatever triggers the reply, so the reply can't arrive first.
 * Pass `timeoutMs = null` to wait until the reply arrives or `cancelWait` is called.
 */
export function waitFor<T extends WithUid['type']>(type: T, uid: string, timeoutMs: number | null = 15_000) {
  const key = `${type}:${uid}`
  return new Promise<Extract<ServerMessage, { type: T }>>((resolve, reject) => {
    const timer = timeoutMs === null ? undefined : window.setTimeout(() => {
      waiters.delete(key)
      reject(new Error(`Timed out waiting for ${type}`))
    }, timeoutMs)
    waiters.set(key, { resolve: resolve as Waiter['resolve'], reject, timer })
  })
}

/** Stops waiting for a reply that is no longer needed. */
export function cancelWait(type: WithUid['type'], uid: string) {
  const key = `${type}:${uid}`
  const waiter = waiters.get(key)
  if (waiter) {
    clearTimeout(waiter.timer)
    waiters.delete(key)
  }
}
