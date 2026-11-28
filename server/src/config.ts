// All settings come from ../.env (loaded with node --env-file). Nothing secret ships in the glasses app.
const env = (k: string, d = '') => process.env[k]?.trim() || d

export const cfg = {
  port: Number(env('PORT', '8787')),
  publicUrl: env('PUBLIC_URL', 'http://localhost:8787').replace(/\/$/, ''),
  google: {
    clientId: env('GOOGLE_CLIENT_ID'),
    clientSecret: env('GOOGLE_CLIENT_SECRET'),
    mapsKey: env('GOOGLE_MAPS_KEY'),
  },
  trafficFactor: Number(env('TRAFFIC_FACTOR', '1.4')),
  telegram: { apiId: Number(env('TELEGRAM_API_ID', '0')), apiHash: env('TELEGRAM_API_HASH') },
  stt: { url: env('STT_URL', 'https://api.groq.com/openai/v1/audio/transcriptions'), model: env('STT_MODEL', 'whisper-large-v3-turbo'), key: env('STT_API_KEY') },
  openrouter: { key: env('OPENROUTER_API_KEY'), model: env('OPENROUTER_MODEL', 'anthropic/claude-haiku-4.5') },
  demo: env('DEMO') === '1',
  demoOrigin: env('DEMO_ORIGIN', '4.8396,7.0081').split(',').map(Number) as [number, number],
  // Product rules (match the "When Nearly speaks up" board)
  checkEveryMs: 2 * 60_000,
  lookAheadMin: 60,
  reaskIfWorseBy: 10,
  undoMs: 5_000,
}

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/gmail.send',
]
