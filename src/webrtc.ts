// Peer-to-peer file transfer over an RTCDataChannel.
//
// Signaling goes through the chat server's WebSocket:
//   receiver -> webrtc-start          server -> owner: webrtc-request
//   owner    -> webrtc-description (offer)   relayed to the receiver
//   receiver -> webrtc-description (answer)  relayed to the owner
//
// This demo is meant for one local network, so there are no STUN/TURN servers and no
// trickle ICE: each side waits until its (local) ICE candidates are gathered and sends
// them inside its one description.
import type { Attachment } from './protocol.ts'
import * as socket from './socket.ts'

const CHUNK_SIZE = 16 * 1024 // safe message size across browsers
const MAX_BUFFERED = 1024 * 1024 // pause sending above this many queued bytes
const TIMEOUT = 15_000

function withTimeout<T>(promise: Promise<T>, what: string, timeoutMs = TIMEOUT) {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out waiting for ${what}`)), timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Resolves on the next `name` event from `target`. */
function nextEvent(target: EventTarget, name: string, timeoutMs = TIMEOUT) {
  const event = new Promise<void>(resolve => target.addEventListener(name, () => resolve(), { once: true }))
  return withTimeout(event, name, timeoutMs)
}

/** Sets the local description and sends it once ICE gathering is complete. */
async function sendLocalDescription(pc: RTCPeerConnection, uid: string) {
  await pc.setLocalDescription()

  if (pc.iceGatheringState !== 'complete') {
    await new Promise<void>(resolve => {
      const check = () => {
        if (pc.iceGatheringState === 'complete') {
          pc.removeEventListener('icegatheringstatechange', check)
          resolve()
        }
      }
      pc.addEventListener('icegatheringstatechange', check)
      setTimeout(resolve, 3000) // send what we have if gathering stalls
    })
  }

  socket.send({ type: 'webrtc-description', uid, desc: pc.localDescription!.toJSON() })
}

/** Owner side: sends `file` to whoever requested transfer `uid`. */
export async function sendFile(uid: string, file: File) {
  const pc = new RTCPeerConnection()
  const channel = pc.createDataChannel('file')
  channel.binaryType = 'arraybuffer'
  channel.bufferedAmountLowThreshold = MAX_BUFFERED / 2

  try {
    const answer = socket.waitFor('webrtc-description', uid)
    await sendLocalDescription(pc, uid)
    await pc.setRemoteDescription((await answer).desc)

    if (channel.readyState !== 'open') await nextEvent(channel, 'open')

    for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
      if (channel.bufferedAmount > MAX_BUFFERED) {
        await nextEvent(channel, 'bufferedamountlow')
      }
      channel.send(await file.slice(offset, offset + CHUNK_SIZE).arrayBuffer())
    }

    // The receiver closes the connection once it has every byte.
    if (channel.readyState !== 'closed') await nextEvent(channel, 'close', 60_000)
  } finally {
    pc.close()
  }
}

/** Receiver side: asks `ownerId` for `attachment` and resolves with its contents. */
export async function receiveFile(attachment: Attachment, ownerId: string): Promise<Blob> {
  if (attachment.size === 0) return new Blob([])

  const uid = attachment.id
  const offer = socket.waitFor('webrtc-description', uid)
  offer.catch(() => {}) // handled below; avoids an unhandled rejection if we never get there

  const accept = socket.waitFor('webrtc-accept', uid)
  socket.send({ type: 'webrtc-start', user: ownerId, uid })

  if ((await accept).result !== 'accepted') {
    socket.cancelWait('webrtc-description', uid)
    throw new Error('The owner of this file is not online')
  }

  const pc = new RTCPeerConnection()
  try {
    const incoming = new Promise<RTCDataChannel>(resolve => {
      pc.ondatachannel = event => resolve(event.channel)
    })

    await pc.setRemoteDescription((await offer).desc)
    await sendLocalDescription(pc, uid)

    const channel = await withTimeout(incoming, 'data channel')
    channel.binaryType = 'arraybuffer'

    return await new Promise<Blob>((resolve, reject) => {
      const chunks: ArrayBuffer[] = []
      let received = 0

      channel.onmessage = event => {
        chunks.push(event.data)
        received += event.data.byteLength
        if (received >= attachment.size) resolve(new Blob(chunks))
      }
      channel.onclose = () => reject(new Error('Connection closed before the file arrived'))
    })
  } finally {
    pc.close()
  }
}
