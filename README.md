# webchat

WebRTC chat example: a Vue 3 + TypeScript client for [webchatserver](../webchatserver).

Chat messages go through the server over a WebSocket. Attachments never touch the server:
when someone clicks download, the two browsers open an `RTCDataChannel` and the file is sent
peer to peer (see `src/webrtc.ts`).

It's a demo for one local network: no STUN/TURN servers, so both browsers must be able to reach
each other directly (same machine or same LAN).

## Layout

- `src/chat.ts` – chat state and actions (log in, send, download)
- `src/webrtc.ts` – file transfer over a data channel
- `src/socket.ts` – WebSocket connection and request/reply helper
- `src/api.ts` – REST login/logout
- `src/protocol.ts` – re-exports the message types from `../webchatserver/shared/protocol.ts`
- `src/components/` – UI (Bulma CSS + Font Awesome icons)

## Setup

Expects `webchatserver` checked out next to this folder.

```sh
npm install

# dev server with hot reload; proxies /chat and /ws to the chat server on localhost:3000
npm run dev

# type-check and build into ../webchatserver/public
npm run build
```

To try it, open the app in two different browsers (or one normal and one private window, so
they get separate sessions) and log in with different nicknames.

## Demo limitations

This shows basic WebRTC usage; it isn't production ready. Server-side gaps are listed in the
[server README](../webchatserver/README.md#demo-limitations). On the client side:

- **Same network only.** There are no STUN/TURN servers and no trickle ICE: each side sends its
  local candidates once, inside its offer or answer. Peers behind different NATs won't connect.
- **Files live only in the sender's tab.** An attachment can be downloaded only while the person
  who sent it is online in the same session. After they close the tab or log out, it shows
  "not available".
- **Whole files in memory.** The receiver collects the file in memory before showing or saving
  it, so very large files can exhaust the tab's memory.
- **No reconnect.** If the WebSocket drops, the chat stops updating; log in again.
- **One tab per user.** Each browser session holds one login; use separate browsers or private
  windows to try several users on one machine.
