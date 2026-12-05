// Peer-to-peer file transfer over an RTCDataChannel.
//
// Each download is its own transfer, id `transferId(receiver, attachment)`, so several people
// can fetch the same attachment at once. Signaling goes through the chat server's WebSocket:
//   receiver -> webrtc-start          server -> owner: webrtc-request
//   owner    -> webrtc-description (offer)   relayed to the receiver
//   receiver -> webrtc-description (answer)  relayed to the owner
//   receiver -> webrtc-done          (or either side -> webrtc-failed, relayed to the other)
//
// This demo is meant for one local network, so there are no STUN/TURN servers and no
// trickle ICE: each side waits until its (local) ICE candidates are gathered and sends
// them inside its one description.
import { transferId, type Attachment } from './protocol.ts'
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

/** Owner side: sends `file` to whoever requested transfer `uid` (one call per receiver). */
export async function sendFile(uid: string, file: File) {
  const pc = new RTCPeerConnection()
  const channel = pc.createDataChannel('file')
  channel.binaryType = 'arraybuffer'
  channel.bufferedAmountLowThreshold = MAX_BUFFERED / 2

  const failure = watchFailure(uid)
  const answer = socket.waitFor('webrtc-description', uid)
  answer.catch(() => {}) // awaited below, unless the transfer fails first

  try {
    await failure.race(sendLocalDescription(pc, uid))
    await pc.setRemoteDescription((await failure.race(answer)).desc)

    if (channel.readyState !== 'open') await failure.race(nextEvent(channel, 'open'))

    for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
      if (channel.bufferedAmount > MAX_BUFFERED) {
        await failure.race(nextEvent(channel, 'bufferedamountlow'))
      }
      channel.send(await file.slice(offset, offset + CHUNK_SIZE).arrayBuffer())
    }

    // The receiver closes the connection once it has every byte.
    if (channel.readyState !== 'closed') await failure.race(nextEvent(channel, 'close', 60_000))
  } catch (error) {
    reportFailure(uid, error)
    throw error
  } finally {
    failure.stop()
    socket.cancelWait('webrtc-description', uid)
    pc.close()
  }
}

/** Receiver side (user `myId`): asks `ownerId` for `attachment` and resolves with its contents. */
export async function receiveFile(attachment: Attachment, ownerId: string, myId: string): Promise<Blob> {
  if (attachment.size === 0) return new Blob([])

  const uid = transferId(myId, attachment.id)
  const failure = watchFailure(uid)
  const offer = socket.waitFor('webrtc-description', uid)
  offer.catch(() => {}) // awaited below, unless the transfer fails first
  const accept = socket.waitFor('webrtc-accept', uid)

  const pc = new RTCPeerConnection()
  try {
    socket.send({ type: 'webrtc-start', uid, user: ownerId, attachment: attachment.id })
    if ((await accept).result !== 'accepted') {
      throw new RemoteFailure('The owner of this file is not online')
    }

    const incoming = new Promise<RTCDataChannel>(resolve => {
      pc.ondatachannel = event => resolve(event.channel)
    })

    await pc.setRemoteDescription((await failure.race(offer)).desc)
    await failure.race(sendLocalDescription(pc, uid))

    const channel = await failure.race(withTimeout(incoming, 'data channel'))
    channel.binaryType = 'arraybuffer'

    const blob = await failure.race(new Promise<Blob>((resolve, reject) => {
      const chunks: ArrayBuffer[] = []
      let received = 0

      channel.onmessage = event => {
        chunks.push(event.data)
        received += event.data.byteLength
        if (received >= attachment.size) resolve(new Blob(chunks))
      }
      channel.onclose = () => reject(new Error('Connection closed before the file arrived'))
    }))

    socket.send({ type: 'webrtc-done', uid })
    return blob
  } catch (error) {
    reportFailure(uid, error)
    throw error
  } finally {
    failure.stop()
    socket.cancelWait('webrtc-description', uid)
    pc.close()
  }
}

/** The other side (or the server) ended the transfer; no need to tell them. */
class RemoteFailure extends Error {
  override name = 'RemoteFailure'
}

/** Rejects `race`d steps as soon as the other side reports `webrtc-failed` for `uid`. */
function watchFailure(uid: string) {
  const failed = socket.waitFor('webrtc-failed', uid, null).then(message => {
    throw new RemoteFailure(message.reason)
  })
  failed.catch(() => {}) // only matters while something races against it

  return {
    race: <T>(step: Promise<T>) => Promise.race([step, failed]),
    stop: () => socket.cancelWait('webrtc-failed', uid)
  }
}

/** Tells the other side we gave up, so it doesn't wait for a timeout. */
function reportFailure(uid: string, error: unknown) {
  if (error instanceof RemoteFailure) return
  const reason = error instanceof Error ? error.message : 'Transfer failed'
  socket.send({ type: 'webrtc-failed', uid, reason })
}
