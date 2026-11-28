// Thin client for the Nearly server. The token lives in Even App local storage; no secrets in the app.
export interface View { screen: string; kind: 'text' | 'list'; lines: string[]; items?: string[]; hint: string; listening?: boolean }

export const SERVER = (import.meta.env.VITE_SERVER_URL || 'http://localhost:8787').replace(/\/$/, '')
let token = ''
export const setToken = (t: string) => { token = t }

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(SERVER + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'x-nearly-token': token },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${path} ${r.status}`)
  return r.json() as Promise<T>
}

export const pairNew = () => call<{ token: string; code: string }>('/api/pair/new', {})
export const reopen = () => call<{ code: string }>('/api/pair/reopen', {})
export const getScreen = () => call<View>('/api/screen')
export const action = (a: 'tap' | 'double' | 'swipe' | 'hold' | 'release', index?: number) => call<View>('/api/action', { action: a, index })
export const location = (lat: number, lng: number) => call<{ ok: true }>('/api/location', { lat, lng })
export const voice = (wav: string) => call<View>('/api/voice', { wav })
