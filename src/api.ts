// REST calls to the chat server. The session cookie is sent automatically (same origin).
import type { ApiResult, ChatSnapshot, LoginRequest } from './protocol.ts'

async function post(url: string, body?: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return { ok: response.ok, data: (await response.json()) as ApiResult }
}

export async function isNickAvailable(id: string) {
  return (await post('/chat/login/attempt', { id })).ok
}

export async function login(request: LoginRequest): Promise<ChatSnapshot> {
  const { data } = await post('/chat/login', request)
  if (data.result !== 'Authenticated') throw new Error(data.result)
  return data.chat
}

export async function logout() {
  await post('/chat/logout')
}
