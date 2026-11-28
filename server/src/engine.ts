// The brain. Server owns every screen; the glasses only draw what view() returns and report gestures.
// Screens and copy match the "Every glasses screen" board on the design canvas.
import { cfg } from './config.ts'
import { upcoming, sendEmail, type Meeting } from './google.ts'
import { eta, metersBetween, type Eta } from './eta.ts'
import { sendAs, setReplyHandler } from './telegram.ts'
import type { User } from './store.ts'

export type Screen = 'pair' | 'idle' | 'calm' | 'late' | 'pick' | 'voice' | 'sending' | 'sent' | 'reply' | 'there' | 'error'
export interface View { screen: Screen; kind: 'text' | 'list'; lines: string[]; items?: string[]; hint: string; listening?: boolean }
export type Action = 'tap' | 'double' | 'swipe' | 'hold' | 'release'

interface Recipient { name: string; email: string; via: 'telegram' | 'email'; telegram?: string }
interface Session {
  screen: Screen
  meeting?: Meeting
  eta?: Eta
  lateBy?: number
  minsToStart?: number
  asked?: { id: string; lateBy: number }
  snoozed?: string
  recipient?: Recipient
  heard?: string
  draft?: string
  pending?: { timer: NodeJS.Timeout; text: string }
  sent?: { text: string; at: number; peerId?: string }
  reply?: string
  error?: string
  meetingsAt?: number
  meetings?: Meeting[]
}
const sessions = new Map<string, Session>()
const S = (u: User) => { let s = sessions.get(u.token); if (!s) sessions.set(u.token, (s = { screen: 'pair' })); return s }
const BUSY: Screen[] = ['pick', 'voice', 'sending', 'sent', 'reply', 'there']

const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: process.env.TZ || 'Africa/Lagos' })
const first = (name: string) => name.split(' ')[0]
const roundUp5 = (m: number) => Math.max(5, Math.ceil(m / 5) * 5)

function messages(u: User, s: Session): string[] {
  const m = roundUp5(s.lateBy ?? 5)
  const push = s.meeting ? clock(Math.ceil((s.meeting.start + m * 60_000) / (15 * 60_000)) * 15 * 60_000) : 'later'
  return u.settings.lang === 'pg'
    ? [`I dey come, I go late ~${m} min. Sorry!`, 'Traffic hold me. Una fit start?', `Make we shift am to ${push}?`]
    : [`On my way, ~${m} min late. Sorry!`, 'Traffic. Start without me?', `Can we push to ${push}?`]
}

function recipientFor(u: User, m: Meeting): Recipient | undefined {
  for (const a of m.attendees) {
    const p = u.people[a.email]
    const name = p?.name || a.name || a.email.split('@')[0]
    if (p?.via === 'none') continue
    if (p?.via === 'telegram' && p.telegram && u.telegram) return { name, email: a.email, via: 'telegram', telegram: p.telegram }
    if (u.google) return { name, email: a.email, via: 'email' }
  }
}

/** Re-plan from calendar + location. Cheap to call: calendar and ETA are cached for 2 minutes. */
export async function refresh(u: User) {
  const s = S(u)
  if (!u.google) { s.screen = 'pair'; return }
  if (s.screen === 'pair' || s.screen === 'error') s.screen = 'calm'
  try {
    if (!s.meetings || Date.now() - (s.meetingsAt ?? 0) > cfg.checkEveryMs) { s.meetings = await upcoming(u); s.meetingsAt = Date.now() }
    const next = s.meetings.find((m) => m.start > Date.now() - 5 * 60_000 && !m.online && m.location)
    if (!next) { if (!BUSY.includes(s.screen)) s.screen = 'idle'; s.meeting = undefined; return }
    if (s.meeting?.id !== next.id) { s.asked = undefined; s.snoozed = undefined; s.sent = undefined; s.reply = undefined }
    s.meeting = next
    s.recipient = recipientFor(u, next)
    const fresh = u.location && Date.now() - u.location.at < 10 * 60_000
    const origin = fresh ? u.location! : cfg.demo ? { lat: cfg.demoOrigin[0], lng: cfg.demoOrigin[1] } : undefined
    s.minsToStart = Math.ceil((next.start - Date.now()) / 60_000)
    s.eta = origin ? (await eta(origin, next.location!)) ?? undefined : undefined
    s.lateBy = s.eta ? s.eta.minutes - s.minsToStart : undefined

    const arrived = origin && s.eta?.dest && metersBetween(origin, s.eta.dest) < 250
    if (arrived) { s.screen = s.sent ? 'there' : 'calm'; return }
    if (BUSY.includes(s.screen)) return

    const late = s.lateBy !== undefined && s.lateBy >= u.settings.thresholdMin && s.minsToStart <= cfg.lookAheadMin
    const worse = !s.asked || (s.lateBy ?? 0) >= s.asked.lateBy + cfg.reaskIfWorseBy
    if (late && s.snoozed !== next.id && worse && !s.sent) { s.screen = 'late'; s.asked = { id: next.id, lateBy: s.lateBy! } }
    else if (!late || s.sent) s.screen = 'calm'
  } catch (e: any) {
    console.error('refresh', e)
    s.screen = 'error'; s.error = String(e?.message ?? e).slice(0, 60)
  }
}

export function view(u: User): View {
  const s = S(u)
  const m = s.meeting, r = s.recipient
  const who = r ? first(r.name) : 'them'
  const via = r?.via === 'telegram' ? 'Telegram' : 'Email'
  const host = cfg.publicUrl.replace(/^https?:\/\//, '')
  switch (s.screen) {
    case 'pair':
      return { screen: 'pair', kind: 'text', lines: ['PAIR NEARLY', `Open ${host}/pair`, `Code ${u.code.slice(0, 3)} ${u.code.slice(3)}`, `Calendar ${u.google ? '✓' : '…'} · Telegram ${u.telegram ? '✓' : '…'}`], hint: 'Waiting for setup' }
    case 'idle':
      return { screen: 'idle', kind: 'text', lines: ['NEARLY', 'No drives in the next 12 hours.', 'Meetings with an address show here.'], hint: '2× hide' }
    case 'error':
      return { screen: 'error', kind: 'text', lines: ['NEARLY · problem', s.error ?? 'Something failed', 'Retrying in 2 min'], hint: 'TAP retry' }
    case 'calm': {
      if (!m) return { screen: 'idle', kind: 'text', lines: ['NEARLY', 'No drives in the next 12 hours.'], hint: '2× hide' }
      const leaveBy = s.eta ? clock(m.start - s.eta.minutes * 60_000) : '—'
      return {
        screen: 'calm', kind: 'text', hint: 'TAP details · 2× hide',
        lines: [`NEARLY · next ${clock(m.start)}`, `${m.title}${r ? ' · ' + r.name : ''}`, `${shortPlace(m.location)}${s.eta ? ' · ' + s.eta.km + ' km' : ''}`,
          s.eta ? `Leave by ${leaveBy} · ${s.eta.minutes} min drive${s.eta.traffic ? '' : ' (est.)'}` : 'Open Nearly on your phone for location'],
      }
    }
    case 'late':
      return {
        screen: 'late', kind: 'text', hint: r ? 'TAP send · SWIPE change · 2× not now' : '2× dismiss',
        lines: [`RUNNING ~${s.lateBy} MIN LATE`, `${r?.name ?? m?.title} · ${m ? clock(m.start) : ''} (in ${s.minsToStart} min)`, `You: ${s.eta?.minutes} min away`, r ? `Tell ${who}?` : 'No attendee to tell'],
      }
    case 'pick':
      return { screen: 'pick', kind: 'list', lines: [`Message to ${who} · ${via}`], items: [...messages(u, s), 'Say your own…'], hint: 'TAP send · 2× back' }
    case 'voice':
      return s.draft
        ? { screen: 'voice', kind: 'text', lines: ['DRAFT', `“${s.heard ?? ''}”`, '→', s.draft], hint: 'TAP send · 2× cancel' }
        : { screen: 'voice', kind: 'text', lines: ['LISTENING', 'Say it, then tap or release.'], hint: 'TAP stop · 2× cancel', listening: true }
    case 'sending':
      return { screen: 'sending', kind: 'text', lines: [`SENDING to ${who} · ${via}`, `“${s.pending?.text}”`], hint: '2× undo · 5 s' }
    case 'sent':
      return { screen: 'sent', kind: 'text', lines: [`SENT · ${via} · ${clock(s.sent!.at)}`, `“${s.sent!.text}”`, `to ${r?.name}`], hint: r?.via === 'telegram' ? 'Waiting for reply · 2× close' : '2× close' }
    case 'reply':
      return { screen: 'reply', kind: 'text', lines: [`${who.toUpperCase()} REPLIED`, `“${s.reply}”`, s.eta && m ? `ETA now ${clock(Date.now() + s.eta.minutes * 60_000)} · ${s.eta.minutes} min away` : ''], hint: 'TAP “Thanks!” · 2× close' }
    case 'there':
      return { screen: 'there', kind: 'text', lines: ['NEARLY THERE', shortPlace(m?.location), s.sent ? `${who} knows you're coming` : ''], hint: 'TAP done' }
  }
}

const shortPlace = (loc?: string) => (loc ?? '').split(',').slice(0, 2).join(',').trim()

function startSend(u: User, text: string) {
  const s = S(u)
  clearTimeout(s.pending?.timer)
  s.screen = 'sending'
  s.pending = {
    text,
    timer: setTimeout(async () => {
      const r = s.recipient!
      try {
        const res = r.via === 'telegram' ? await sendAs(u, r.telegram!, text) : (await sendEmail(u, r.email, `Running late: ${s.meeting?.title}`, text), { peerId: undefined })
        s.sent = { text, at: Date.now(), peerId: res.peerId }
        s.screen = 'sent'
      } catch (e: any) { s.screen = 'error'; s.error = 'Send failed: ' + String(e?.message ?? e).slice(0, 40) }
      s.pending = undefined
    }, cfg.undoMs),
  }
}

/** index = selected list item for list screens. */
export function act(u: User, a: Action, index?: number) {
  const s = S(u)
  const msgs = messages(u, s)
  switch (s.screen) {
    case 'late':
      if (!s.recipient) { if (a === 'double') s.screen = 'calm'; break }
      if (a === 'tap') startSend(u, msgs[0])
      else if (a === 'swipe') s.screen = 'pick'
      else if (a === 'hold') { s.screen = 'voice'; s.draft = undefined }
      else if (a === 'double') { s.snoozed = s.meeting?.id; s.screen = 'calm' }
      break
    case 'pick':
      if (a === 'tap') { if ((index ?? 0) >= msgs.length) { s.screen = 'voice'; s.draft = undefined } else startSend(u, msgs[index ?? 0]) }
      else if (a === 'hold') { s.screen = 'voice'; s.draft = undefined }
      else if (a === 'double') s.screen = 'late'
      break
    case 'voice':
      if (a === 'tap' && s.draft) startSend(u, s.draft)
      else if (a === 'double') { s.screen = 'pick'; s.draft = undefined }
      break
    case 'sending':
      if (a === 'double') { clearTimeout(s.pending?.timer); s.pending = undefined; s.screen = 'late' }
      break
    case 'sent':
      if (a === 'double') s.screen = 'calm'
      break
    case 'reply':
      if (a === 'tap' && s.recipient?.via === 'telegram') sendAs(u, s.recipient.telegram!, u.settings.lang === 'pg' ? 'Thank you!' : 'Thanks!').catch(() => {})
      if (a === 'tap' || a === 'double') s.screen = 'calm'
      break
    case 'there':
      if (a === 'tap') s.screen = 'calm'
      break
    case 'error':
      if (a === 'tap') { s.meetingsAt = 0; s.screen = 'calm' }
      break
    default:
      if (a === 'double') s.screen = s.screen === 'calm' || s.screen === 'idle' ? s.screen : 'calm'
  }
}

export function setVoice(u: User, heard: string, draftText: string) {
  const s = S(u)
  s.screen = 'voice'; s.heard = heard; s.draft = draftText
}
export const voiceContext = (u: User) => { const s = S(u); return { name: s.recipient ? first(s.recipient.name) : 'them', lateMin: roundUp5(s.lateBy ?? 5), arriveBy: s.eta ? clock(Date.now() + s.eta.minutes * 60_000) : 'soon', lang: u.settings.lang } }
export const forceLate = (u: User) => { const s = S(u); s.asked = undefined; s.snoozed = undefined; s.sent = undefined; s.screen = 'calm'; s.meetingsAt = 0 }
export const resetSession = (u: User) => sessions.delete(u.token)
export const upcomingFor = (u: User) => S(u).meetings ?? []

setReplyHandler((u, fromId, text) => {
  const s = S(u)
  if (s.sent?.peerId && s.sent.peerId === fromId && Date.now() - s.sent.at < 60 * 60_000) { s.reply = text.slice(0, 60); s.screen = 'reply' }
})
