// Telegram as the user (MTProto via GramJS), so "running late" comes from you, not a bot,
// and works with people who have never started a bot. Login happens on the pair page.
import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { NewMessage, type NewMessageEvent } from 'telegram/events/index.js'
import { cfg } from './config.ts'
import { save, type User } from './store.ts'

const clients = new Map<string, TelegramClient>()
const pendingLogin = new Map<string, { client: TelegramClient; phone: string; hash: string }>()
type ReplyFn = (u: User, fromId: string, text: string) => void
let onReply: ReplyFn = () => {}
export const setReplyHandler = (fn: ReplyFn) => { onReply = fn }

function make(session = '') {
  return new TelegramClient(new StringSession(session), cfg.telegram.apiId, cfg.telegram.apiHash, { connectionRetries: 5 })
}

export async function startLogin(u: User, phone: string) {
  const client = make()
  await client.connect()
  const { phoneCodeHash } = await client.sendCode({ apiId: cfg.telegram.apiId, apiHash: cfg.telegram.apiHash }, phone)
  pendingLogin.set(u.token, { client, phone, hash: phoneCodeHash })
}

/** Returns 'ok' or 'password' when the account has two-step verification. */
export async function finishLogin(u: User, code: string, password?: string): Promise<'ok' | 'password'> {
  const p = pendingLogin.get(u.token)
  if (!p) throw new Error('start again: no login in progress')
  try {
    if (password) {
      await p.client.signInWithPassword({ apiId: cfg.telegram.apiId, apiHash: cfg.telegram.apiHash }, { password: async () => password, onError: async (e) => { throw e } })
    } else {
      await p.client.invoke(new Api.auth.SignIn({ phoneNumber: p.phone, phoneCodeHash: p.hash, phoneCode: code }))
    }
  } catch (e: any) {
    if (String(e?.errorMessage ?? e?.message).includes('SESSION_PASSWORD_NEEDED')) return 'password'
    throw e
  }
  const me: any = await p.client.getMe()
  u.telegram = { session: String(p.client.session.save()), me: me.username ? '@' + me.username : me.firstName }
  save()
  pendingLogin.delete(u.token)
  attach(u, p.client)
  return 'ok'
}

function attach(u: User, client: TelegramClient) {
  clients.set(u.token, client)
  client.addEventHandler((ev: NewMessageEvent) => {
    const m = ev.message
    if (m.out || !m.senderId) return
    onReply(u, m.senderId.toString(), m.message ?? '')
  }, new NewMessage({ incoming: true }))
}

async function client(u: User) {
  let c = clients.get(u.token)
  if (c) return c
  if (!u.telegram) throw new Error('telegram not connected')
  c = make(u.telegram.session)
  await c.connect()
  attach(u, c)
  return c
}

/** to: @username or +phone. Returns the peer id so we can match the reply. */
export async function sendAs(u: User, to: string, text: string): Promise<{ peerId: string }> {
  const c = await client(u)
  const entity: any = await c.getEntity(to)
  await c.sendMessage(entity, { message: text })
  return { peerId: entity.id.toString() }
}

export async function reconnectAll(users: User[]) {
  for (const u of users) if (u.telegram) client(u).catch((e) => console.warn('telegram reconnect', e.message))
}

export async function logout(u: User) {
  const c = clients.get(u.token)
  if (c) { await c.invoke(new Api.auth.LogOut()).catch(() => {}); await c.disconnect().catch(() => {}) }
  clients.delete(u.token)
}
