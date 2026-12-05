// Chat state and actions. Components read `state` and call the functions below.
import { reactive } from 'vue'
import * as api from './api.ts'
import * as socket from './socket.ts'
import { receiveFile, sendFile } from './webrtc.ts'
import type { Attachment, AttachmentType, ChatMessage, ServerMessage, UserInfo } from './protocol.ts'

export interface Me {
  id: string
  firstName: string
  lastName: string
}

/** remote: on someone else's machine; done: available here (url set); failed: download failed. */
export type AttachmentStatus = 'remote' | 'downloading' | 'done' | 'failed'

export interface UiAttachment extends Attachment {
  status: AttachmentStatus
  url?: string
  /** Why the last download failed. */
  error?: string
}

export interface UiMessage {
  userId: string
  firstName: string
  lastName: string
  time: Date
  text: string
  attachments: UiAttachment[]
}

export interface PendingFile {
  type: AttachmentType
  file: File
}

export const state = reactive({
  me: null as Me | null,
  title: '',
  contacts: {} as Record<string, UserInfo>,
  messages: [] as UiMessage[]
})

/** Files I shared, by attachment id, so I can send them when someone asks. */
const published = new Map<string, File>()
const objectUrls: string[] = []

function objectUrl(blob: Blob) {
  const url = URL.createObjectURL(blob)
  objectUrls.push(url)
  return url
}

function randomId() {
  // crypto.randomUUID() needs a secure context, which a plain http://<lan-ip> page is not.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

function fromServer(message: ChatMessage): UiMessage {
  return {
    userId: message.user.id,
    firstName: message.user.firstName,
    lastName: message.user.lastName,
    time: new Date(message.time),
    text: message.message,
    attachments: message.attachments.map(att => ({ ...att, status: 'remote' }))
  }
}

function onServerMessage(message: ServerMessage) {
  switch (message.type) {
    case 'message': {
      if (message.id === state.me?.id) return // my own message, already shown

      const contact = state.contacts[message.id]
      if (contact) contact.lastMessage = message.message

      state.messages.push(fromServer({
        user: { id: message.id, firstName: contact?.firstName ?? message.id, lastName: contact?.lastName ?? '' },
        time: message.time,
        message: message.message,
        attachments: message.attachments
      }))
      break
    }

    case 'joined':
      state.contacts[message.id] = { firstName: message.firstName, lastName: message.lastName, lastMessage: '' }
      break

    case 'left':
      delete state.contacts[message.id]
      break

    case 'webrtc-request': {
      const file = published.get(message.attachment)
      if (file) {
        sendFile(message.uid, file).catch(error => console.warn('File send failed:', error))
      } else {
        // e.g. an attachment from an earlier session under the same nickname
        socket.send({ type: 'webrtc-failed', uid: message.uid, reason: 'The file is no longer available' })
      }
      break
    }
  }
}

export async function logIn(me: Me) {
  const chat = await api.login(me)

  state.me = me
  state.title = chat.title
  state.contacts = chat.users
  state.messages = chat.messages.map(fromServer)

  socket.connect(me.id, onServerMessage)
}

export async function logOut() {
  socket.disconnect()
  await api.logout().catch(() => {})

  objectUrls.splice(0).forEach(url => URL.revokeObjectURL(url))
  published.clear()

  state.me = null
  state.title = ''
  state.contacts = {}
  state.messages = []
}

export function sendMessage(text: string, files: PendingFile[]) {
  const me = state.me
  text = text.trim()
  if (!me || (!text && files.length === 0)) return

  const attachments: Attachment[] = files.map(({ type, file }) => ({
    id: randomId(), type, name: file.name, size: file.size
  }))
  files.forEach(({ file }, i) => published.set(attachments[i].id, file))

  socket.send({ type: 'message', message: text, time: new Date().toISOString(), attachments })

  state.messages.push({
    userId: me.id,
    firstName: me.firstName,
    lastName: me.lastName,
    time: new Date(),
    text,
    attachments: attachments.map((att, i) => ({ ...att, status: 'done', url: objectUrl(files[i].file) }))
  })
}

/** Fetches `att` from its owner over WebRTC. */
export async function download(att: UiAttachment, ownerId: string) {
  const me = state.me
  if (!me || att.status === 'downloading' || att.status === 'done') return

  att.status = 'downloading'
  att.error = undefined
  try {
    att.url = objectUrl(await receiveFile(att, ownerId, me.id))
    att.status = 'done'
  } catch (error) {
    console.warn('Download failed:', error)
    att.error = error instanceof Error ? error.message : 'Download failed'
    att.status = 'failed'
  }
}

export function formatTime(time: Date) {
  return time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function formatSize(size: number) {
  const units = ['B', 'KB', 'MB', 'GB']
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit++
  }
  return `${size.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${units[unit]}`
}
