// HTTP API. Zero framework: node:http + fetch.
//   Glasses (token in x-nearly-token):  POST /api/pair/new · GET /api/screen · POST /api/action · POST /api/location · POST /api/voice · POST /api/pair/reopen
//   Pair page (6-digit code, 30 min):   GET /pair · GET /pair/api/status · POST /pair/api/tg/phone · POST /pair/api/tg/login · POST /pair/api/save · POST /pair/api/unpair
//   Google OAuth:                       GET /oauth/google/start · GET /oauth/google/callback
//   Demo (DEMO=1 only):                 POST /demo/traffic · POST /demo/reset
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomInt } from 'node:crypto'
import { cfg } from './config.ts'
import { newUser, byToken, byCode, allUsers, deleteUser, save, type User } from './store.ts'
import { authUrl, finishAuth } from './google.ts'
import { startLogin, finishLogin, reconnectAll, logout } from './telegram.ts'
import { refresh, view, act, setVoice, voiceContext, forceLate, resetSession, upcomingFor, type Action } from './engine.ts'
import { transcribe, draft } from './stt.ts'
import { setDemoExtra, demoExtraMin } from './eta.ts'
import { pairPage } from './pages.ts'

const PAIR_WINDOW_MS = 30 * 60_000
const pairOpen = new Map<string, number>() // token -> until
const lastRefresh = new Map<string, number>()

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json') {
  res.writeHead(status, {
    'content-type': type,
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, x-nearly-token',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}
async function json(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const raw = Buffer.concat(chunks).toString()
  return raw ? JSON.parse(raw) : {}
}
function pairUser(code: string | null | undefined): User {
  const u = byCode(code)
  if (!u) throw Object.assign(new Error('Unknown code'), { status: 404 })
  const until = pairOpen.get(u.token) ?? u.createdAt + PAIR_WINDOW_MS
  if (Date.now() > until) throw Object.assign(new Error('Code expired: reopen pairing from the glasses app'), { status: 403 })
  return u
}
async function screen(u: User) {
  if (Date.now() - (lastRefresh.get(u.token) ?? 0) > 15_000) { lastRefresh.set(u.token, Date.now()); await refresh(u) }
  return view(u)
}

export async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', cfg.publicUrl)
  const p = url.pathname
  try {
    if (req.method === 'OPTIONS') return send(res, 204, '')
    if (p === '/' || p === '/pair') return send(res, 200, pairPage(cfg.publicUrl, cfg.demo), 'text/html; charset=utf-8')
    if (p === '/health') return send(res, 200, { ok: true, demo: cfg.demo })

    // ---- glasses ----
    if (p === '/api/pair/new' && req.method === 'POST') { const u = newUser(); return send(res, 200, { token: u.token, code: u.code }) }
    if (p.startsWith('/api/')) {
      const u = byToken(req.headers['x-nearly-token'] as string)
      if (!u) return send(res, 401, { error: 'not paired' })
      if (p === '/api/screen') return send(res, 200, await screen(u))
      if (p === '/api/action') {
        const b = await json(req)
        act(u, b.action as Action, b.index)
        return send(res, 200, view(u))
      }
      if (p === '/api/location') {
        const b = await json(req)
        if (typeof b.lat === 'number' && typeof b.lng === 'number') { u.location = { lat: b.lat, lng: b.lng, at: Date.now() }; save() }
        return send(res, 200, { ok: true })
      }
      if (p === '/api/voice') {
        const b = await json(req)
        const heard = await transcribe(Buffer.from(b.wav, 'base64'))
        setVoice(u, heard, heard ? await draft(heard, voiceContext(u)) : '')
        return send(res, 200, view(u))
      }
      if (p === '/api/pair/reopen') {
        u.code = String(randomInt(100000, 999999)); pairOpen.set(u.token, Date.now() + PAIR_WINDOW_MS); save()
        return send(res, 200, { code: u.code })
      }
    }

    // ---- pair page ----
    if (p === '/pair/api/status') {
      const u = pairUser(url.searchParams.get('code'))
      const seen = new Map<string, { email: string; name?: string }>()
      try { if (u.google) { await refresh(u); upcomingFor(u).forEach((m) => m.attendees.forEach((a) => seen.set(a.email, a))) } } catch {}
      Object.keys(u.people).forEach((e) => seen.has(e) || seen.set(e, { email: e, name: u.people[e].name }))
      const people = [...seen.values()].map((a) => ({ email: a.email, name: u.people[a.email]?.name || a.name || '', via: u.people[a.email]?.via ?? (u.telegram ? 'telegram' : 'email'), telegram: u.people[a.email]?.telegram ?? '' }))
      return send(res, 200, { google: Boolean(u.google), telegram: u.telegram?.me ?? false, settings: u.settings, people })
    }
    if (p === '/pair/api/tg/phone') { const b = await json(req); await startLogin(pairUser(b.code), String(b.phone).replace(/\s/g, '')); return send(res, 200, { ok: true }) }
    if (p === '/pair/api/tg/login') { const b = await json(req); const r = await finishLogin(pairUser(b.code), String(b.otp ?? ''), b.password || undefined); return send(res, 200, r === 'password' ? { need: 'password' } : { ok: true }) }
    if (p === '/pair/api/save') {
      const b = await json(req); const u = pairUser(b.code)
      for (const x of b.people ?? []) u.people[String(x.email).toLowerCase()] = { name: x.name, via: x.via, telegram: x.telegram || undefined }
      if ([5, 10, 15].includes(b.thresholdMin)) u.settings.thresholdMin = b.thresholdMin
      if (b.lang === 'en' || b.lang === 'pg') u.settings.lang = b.lang
      save(); resetSession(u); lastRefresh.delete(u.token)
      return send(res, 200, { ok: true })
    }
    if (p === '/pair/api/unpair') { const b = await json(req); const u = pairUser(b.code); await logout(u); resetSession(u); deleteUser(u); return send(res, 200, { ok: true }) }

    // ---- google oauth ----
    if (p === '/oauth/google/start') { const u = pairUser(url.searchParams.get('code')); res.writeHead(302, { location: authUrl(u.code) }); return res.end() }
    if (p === '/oauth/google/callback') {
      const u = pairUser(url.searchParams.get('state'))
      await finishAuth(u, url.searchParams.get('code') ?? '')
      lastRefresh.delete(u.token)
      res.writeHead(302, { location: `/pair?code=${u.code}` }); return res.end()
    }

    // ---- demo ----
    if (cfg.demo && p === '/demo/traffic') { setDemoExtra(demoExtraMin + 15); allUsers().forEach((u) => { forceLate(u); lastRefresh.delete(u.token) }); return send(res, 200, { extra: demoExtraMin }) }
    if (cfg.demo && p === '/demo/reset') { setDemoExtra(0); allUsers().forEach((u) => { resetSession(u); lastRefresh.delete(u.token) }); return send(res, 200, { extra: 0 }) }

    send(res, 404, { error: 'not found' })
  } catch (e: any) {
    console.error(p, e)
    send(res, e.status ?? 500, { error: String(e?.message ?? e) })
  }
}

// On Vercel the platform calls handler() per request (see server/src/vercel.ts); no port, no background loop.
if (!process.env.VERCEL) {
  createServer(handler).listen(cfg.port, '0.0.0.0', () => {
    console.log(`Nearly server on :${cfg.port} · pair page ${cfg.publicUrl}/pair${cfg.demo ? ' · DEMO on' : ''}`)
    reconnectAll(allUsers())
  })
  // Background re-plan so the "late" screen is ready the moment the glasses poll.
  setInterval(() => allUsers().forEach((u) => refresh(u).catch(() => {})), cfg.checkEveryMs)
}
