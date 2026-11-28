# Nearly

**Late? Say so. One tap.** Nearly watches your next meeting and your drive. When you won't make it, your Even G2 asks once, and the person you're meeting hears from you on Telegram (as you, not a bot) or by email, with your real ETA.

Built for **Heads Up: Even Realities Hackathon** (Even Realities × TVM Ventures × Daos Hub, 23–29 Nov 2026).

- **Main track:** 04 · AI Assistants & Work (Google Calendar, Gmail, OpenRouter)
- **Second track:** 01 · Messaging & News (Telegram), in the same flow
- **Special prize:** Best Telegram integration

## The problem

You're in traffic, the meeting starts in 12 minutes and you're 26 minutes away. Telling them means picking up your phone at the wheel, finding the chat and typing. Most people don't, so the other person waits and wonders.

## Who it's for

Anyone who drives to in-person meetings: founders, sales and partnerships people, consultants, real-estate agents. In cities like Port Harcourt and Lagos, traffic makes this a daily moment.

## How it works

1. **Pair.** The glasses show a six-digit code. On a laptop, `/pair` connects Google (Calendar read-only, Gmail send) and signs in to Telegram with your own account. Google sign-in can't run inside the Even WebView, so it happens there.
2. **It does the maths.** Every 2 minutes, from 60 minutes before start: late = drive time − time to start. Drive time comes from the Google Routes API (traffic-aware), or OSM + OSRM × a traffic factor, labelled "est.".
3. **Asks once.** At 5+ minutes late (you set 5/10/15), the glasses show `RUNNING ~14 MIN LATE · Tell Ada?`. It asks again only if things get 10+ minutes worse.
4. **Tap. Told.** Tap sends a ready message with the real minutes in it. Swipe opens the native list (three messages, English or Pidgin, plus "Say your own…"). Hold, or pick "Say your own…", to dictate. Whisper transcribes and OpenRouter tightens it to one line.
5. **5-second undo.** Messages go out after 5 seconds. Double-tap cancels.
6. **Reply on your face.** When Ada answers on Telegram, her reply shows on the glasses. Tap sends "Thanks!".

### Gestures

| Screen | Tap | Swipe | Hold | Double-tap |
|---|---|---|---|---|
| Late | send message 1 | pick a message | say your own | not now (snooze this meeting) |
| Pick (list) | send selected | (moves selection) | say your own | back |
| Say it | stop / send draft | | release = stop | cancel |
| Sending | | | | undo |
| Reply | send "Thanks!" | | | close |

## Architecture

```
G2 glasses ◄─BLE─► Even Realities app (WebView: glasses/)  ── HTTPS ──►  server/ (Node 22, no framework)
                       • draws /api/screen                                 • engine.ts   screens + rules
                       • reports tap/swipe/hold/double                     • google.ts   Calendar, Gmail (OAuth)
                       • sends GPS every 60 s                              • eta.ts      Routes API or OSRM
                       • records mic PCM → WAV                             • telegram.ts GramJS user session
                                                                           • stt.ts      Whisper + OpenRouter
                                                                           • pages.ts    /pair setup page
```

The server owns all state. The glasses app is a thin renderer with two layouts: text (body + dim hint) and list (header + native list + hint). No keys or tokens ship in the app.

## Run it

Requirements: Node 22+, a Google Cloud OAuth client, a Telegram `api_id`/`api_hash`, and a Groq (or OpenAI) key for voice.

```bash
npm install
cp .env.example .env               # fill it in (see comments)
cp glasses/.env.example glasses/.env
npm run dev:server                 # :8787, pair page at /pair
npm run dev:glasses                # :5173
npm run sim                        # Even Hub simulator
```

**Google:** create an OAuth client (Web), add `${PUBLIC_URL}/oauth/google/callback` as a redirect URI, enable the Calendar and Gmail APIs, and add yourself as a test user. **Telegram:** get an API ID and hash at my.telegram.org. **Phone on real glasses:** `PUBLIC_URL` must be reachable from the phone (LAN IP, or `cloudflared tunnel --url http://localhost:8787`) and listed in `glasses/app.json` → network whitelist.

**Demo mode** (`DEMO=1`): the pair page shows "Hit traffic +15", which adds 15 minutes to the real drive time so the late flow can be shown on demand. A fixed origin (`DEMO_ORIGIN`) is used when the simulator gives no GPS fix. Calendar, routing, Telegram and Gmail stay real.

## Privacy and safety

- Location is used for one ETA and not stored beyond the latest fix. It's only sent while Nearly is open.
- Nothing is sent without a tap, and every send has a 5-second undo.
- Calendar scope is read-only. Gmail scope is send-only.
- Unpair deletes the Google tokens and logs out the Telegram session.
- No funds and no financial data are involved.

## What existed before 23 Nov 2026

- Even Realities' official `evenhub-templates/minimal` (tsconfig and Vite config copied).
- `@evenrealities/even_hub_sdk` 0.0.16, `evenhub-cli` 0.2.0, `evenhub-simulator` 0.9.5.
- GramJS (`telegram` on npm), Google REST APIs, OSRM, Nominatim, Groq Whisper, OpenRouter, used as documented.

Everything in `server/src` and `glasses/src`, plus the design, was written during the hackathon.

## Feature requests (for the teams behind the APIs)

See [docs/SUBMISSION.md](docs/SUBMISSION.md#feature-requests).
