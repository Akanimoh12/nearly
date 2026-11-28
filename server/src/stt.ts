// Voice: glasses send 16 kHz mono PCM as WAV; Whisper transcribes; OpenRouter (optional) turns it into a short message.
import { cfg } from './config.ts'

export async function transcribe(wav: Buffer): Promise<string> {
  if (!cfg.stt.key) throw new Error('STT_API_KEY not set')
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'voice.wav')
  form.append('model', cfg.stt.model)
  form.append('response_format', 'json')
  const r = await fetch(cfg.stt.url, { method: 'POST', headers: { authorization: `Bearer ${cfg.stt.key}` }, body: form })
  if (!r.ok) throw new Error(`stt ${r.status}: ${await r.text()}`)
  return ((await r.json()) as { text: string }).text.trim()
}

export async function draft(spoken: string, ctx: { name: string; lateMin: number; arriveBy: string; lang: 'en' | 'pg' }): Promise<string> {
  const fallback = spoken.charAt(0).toUpperCase() + spoken.slice(1)
  if (!cfg.openrouter.key) return fallback
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${cfg.openrouter.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: cfg.openrouter.model,
      max_tokens: 60,
      messages: [
        { role: 'system', content: `Rewrite what the user said into one short text message to ${ctx.name}, who they are late to meet. Under 60 characters. Keep their facts. ${ctx.lang === 'pg' ? 'Write in Nigerian Pidgin.' : 'Plain English.'} If they gave no time, they arrive around ${ctx.arriveBy}. Output only the message.` },
        { role: 'user', content: spoken },
      ],
    }),
  }).catch(() => null)
  if (!r?.ok) return fallback
  const j: any = await r.json()
  return (j.choices?.[0]?.message?.content ?? fallback).trim().replace(/^"|"$/g, '')
}
