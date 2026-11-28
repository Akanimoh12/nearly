# DoraHacks submission

**Name:** Nearly
**Tagline:** Late? Say so. One tap.
**Tracks:** 04 AI Assistants & Work (main) · 01 Messaging & News · Best Telegram integration

## Short description

**Problem.** When you're driving to a meeting and running late, telling the other person means using your phone at the wheel. Most people don't, so meetings start with someone waiting and guessing.

**Who it's for.** People who drive to in-person meetings: founders, sales, partnerships, consultants, agents. It's a daily moment in traffic-heavy cities like Port Harcourt and Lagos.

**How it works.** Nearly reads your next meeting from Google Calendar and compares a traffic-aware drive time with the time left. When you'll be 5+ minutes late, the G2 asks once: "RUNNING ~14 MIN LATE · Tell Ada?" A tap sends a ready message with the real minutes in it, over Telegram from your own account or by Gmail, with a 5-second undo. Swipe opens the native list for other messages (English or Nigerian Pidgin). Hold to dictate: Whisper transcribes and OpenRouter cuts it to one line. Ada's reply appears on the glasses.

**Why G2.** It's a glance-and-tap moment you can't safely do on a phone while driving. It's one question, once per meeting, never a dashboard.

**Safety and data.** Read-only calendar, send-only Gmail, location used only for the ETA, nothing sent without a tap, 5-second undo, and one-tap unpair that deletes the tokens.

## Feature requests

1. **Even Hub SDK: a user-approved alert while another app is in the foreground.** Nearly's whole value is speaking up at the right moment, but today it can only show the alert while it's the open app.
2. **Even Hub SDK: built-in speech-to-text.** Every app runs its own Whisper server for a one-line reply.
3. **Even Hub simulator: a fake GPS position and route playback,** so location apps can be tested without a phone.
4. **Telegram: a sanctioned "send as user" scope for small companion apps** (send to chosen chats only), instead of a full MTProto session.
5. **Google Calendar API: an event's travel time,** or a "running late" signal that guests see in the invite.
