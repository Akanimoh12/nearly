import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { randomBytes, randomInt } from 'node:crypto'

export type Via = 'telegram' | 'email' | 'none'
export interface Person { name: string; via: Via; telegram?: string }
export interface User {
  token: string
  code: string
  createdAt: number
  google?: { access: string; refresh: string; expiresAt: number; email?: string }
  telegram?: { session: string; me?: string }
  settings: { thresholdMin: number; lang: 'en' | 'pg' }
  people: Record<string, Person> // key: attendee email (lower case)
  location?: { lat: number; lng: number; at: number }
}

// Vercel's filesystem is read-only except /tmp, and /tmp is per instance (not durable).
const DIR = process.env.VERCEL ? new URL('file:///tmp/nearly/') : new URL('../../data/', import.meta.url)
const FILE = new URL('store.json', DIR)
let users: Record<string, User> = {}
if (existsSync(FILE)) users = JSON.parse(readFileSync(FILE, 'utf8'))

let saveTimer: NodeJS.Timeout | undefined
export function save() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    mkdirSync(DIR, { recursive: true })
    writeFileSync(FILE, JSON.stringify(users, null, 2))
  }, 200)
}

export function newUser(): User {
  const token = randomBytes(24).toString('base64url')
  let code = ''
  do code = String(randomInt(100000, 999999)); while (byCode(code))
  const u: User = { token, code, createdAt: Date.now(), settings: { thresholdMin: 5, lang: 'en' }, people: {} }
  users[token] = u
  save()
  return u
}
export const byToken = (t?: string | null) => (t ? users[t] : undefined)
export const byCode = (c?: string | null) => Object.values(users).find((u) => u.code === String(c ?? '').replace(/\s/g, ''))
export const allUsers = () => Object.values(users)
export function deleteUser(u: User) { delete users[u.token]; save() }
