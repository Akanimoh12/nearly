// Google OAuth (web flow on the pair page), Calendar read, Gmail send. Plain fetch, no SDK.
import { cfg, GOOGLE_SCOPES } from './config.ts'
import { save, type User } from './store.ts'

const redirectUri = () => `${cfg.publicUrl}/oauth/google/callback`

export function authUrl(code: string) {
  const p = new URLSearchParams({
    client_id: cfg.google.clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state: code,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`
}

async function tokenCall(body: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.google.clientId, client_secret: cfg.google.clientSecret, ...body }),
  })
  if (!r.ok) throw new Error(`google token ${r.status}: ${await r.text()}`)
  return r.json() as Promise<{ access_token: string; refresh_token?: string; expires_in: number; id_token?: string }>
}

export async function finishAuth(u: User, authCode: string) {
  const t = await tokenCall({ code: authCode, grant_type: 'authorization_code', redirect_uri: redirectUri() })
  const email = t.id_token ? JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString()).email : undefined
  u.google = { access: t.access_token, refresh: t.refresh_token ?? u.google?.refresh ?? '', expiresAt: Date.now() + t.expires_in * 1000, email }
  save()
}

async function access(u: User) {
  if (!u.google) throw new Error('google not connected')
  if (Date.now() > u.google.expiresAt - 60_000) {
    const t = await tokenCall({ refresh_token: u.google.refresh, grant_type: 'refresh_token' })
    u.google.access = t.access_token
    u.google.expiresAt = Date.now() + t.expires_in * 1000
    save()
  }
  return u.google.access
}

export interface Meeting { id: string; title: string; start: number; location?: string; online: boolean; attendees: { email: string; name?: string }[] }

export async function upcoming(u: User, hours = 12): Promise<Meeting[]> {
  const now = new Date()
  const p = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + hours * 3600_000).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '10',
  })
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`, { headers: { authorization: `Bearer ${await access(u)}` } })
  if (!r.ok) throw new Error(`calendar ${r.status}: ${await r.text()}`)
  const j: any = await r.json()
  const me = u.google?.email?.toLowerCase()
  return (j.items ?? [])
    .filter((e: any) => e.start?.dateTime && e.status !== 'cancelled')
    .map((e: any) => ({
      id: e.id,
      title: e.summary ?? 'Meeting',
      start: Date.parse(e.start.dateTime),
      location: e.location,
      online: Boolean(e.hangoutLink || e.conferenceData || /^https?:\/\//.test(e.location ?? '')),
      attendees: (e.attendees ?? [])
        .filter((a: any) => !a.self && a.email?.toLowerCase() !== me && !a.resource)
        .map((a: any) => ({ email: a.email.toLowerCase(), name: a.displayName })),
    }))
}

export async function sendEmail(u: User, to: string, subject: string, text: string) {
  const raw = Buffer.from(
    [`To: ${to}`, `Subject: ${subject}`, 'Content-Type: text/plain; charset="UTF-8"', '', text].join('\r\n'),
  ).toString('base64url')
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { authorization: `Bearer ${await access(u)}`, 'content-type': 'application/json' },
    body: JSON.stringify({ raw }),
  })
  if (!r.ok) throw new Error(`gmail ${r.status}: ${await r.text()}`)
}
