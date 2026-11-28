// Nearly on G2: draws the server's current screen and reports gestures. Two layouts:
//   text: body (5 lines, brightness 4, captures events) + hint (brightness 2)
//   list: header + native list (captures events; the firmware moves the selection on swipe) + hint
import {
  waitForEvenAppBridge,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  ListContainerProperty,
  ListItemContainerProperty,
  OsEventTypeList,
  AudioInputSource,
  AppLocationAccuracy,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import * as api from './api'
import { pcmToWavBase64 } from './audio'

const $ = (id: string) => document.getElementById(id)!
const status = (t: string) => { $('status').textContent = t }

const bridge = await waitForEvenAppBridge()

// ---- pairing token ----
let token = await bridge.getLocalStorage('nearly_token')
let code = await bridge.getLocalStorage('nearly_code')
if (!token) {
  const p = await api.pairNew()
  token = p.token; code = p.code
  await bridge.setLocalStorage('nearly_token', token)
  await bridge.setLocalStorage('nearly_code', code)
}
api.setToken(token)
const showCode = (c: string) => { $('code').textContent = c.slice(0, 3) + ' ' + c.slice(3); $('where').textContent = `Open ${api.SERVER}/pair` }
showCode(code)
$('reopen').onclick = async () => { const r = await api.reopen(); code = r.code; await bridge.setLocalStorage('nearly_code', code); showCode(code) }

// ---- drawing ----
const W = 576
const text = (id: number, name: string, y: number, h: number, content: string, capture: 0 | 1, textColor?: number) =>
  new TextContainerProperty({ xPosition: 0, yPosition: y, width: W, height: h, borderWidth: 0, paddingLength: 6, containerID: id, containerName: name, content, isEventCapture: capture, ...(textColor === undefined ? {} : { textColor }) })

let created = false
let shown: { kind?: string; body?: string; hint?: string; items?: string } = {}

async function draw(v: api.View) {
  $('mirror').textContent = [...v.lines, ...(v.items ?? []).map((i) => '  ' + i), '', v.hint].join('\n')
  const body = v.lines.join('\n')
  const items = (v.items ?? []).join('|')
  const layoutChanged = shown.kind !== v.kind || (v.kind === 'list' && shown.items !== items)
  if (!created || layoutChanged) {
    const page = v.kind === 'list'
      ? {
          containerTotalNum: 3,
          textObject: [text(3, 'header', 0, 40, body, 0), text(5, 'hint', 248, 40, v.hint, 0, 2)],
          listObject: [new ListContainerProperty({
            xPosition: 0, yPosition: 42, width: W, height: 204, containerID: 4, containerName: 'msgs', isEventCapture: 1,
            itemContainer: new ListItemContainerProperty({ itemCount: v.items!.length, itemName: v.items! }),
          })],
        }
      : { containerTotalNum: 2, textObject: [text(1, 'body', 0, 240, body, 1), text(2, 'hint', 248, 40, v.hint, 0, 2)] }
    if (!created) {
      const r = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page))
      created = r === 0
      if (!created) status('createStartUpPageContainer failed: ' + r)
    } else {
      await bridge.rebuildPageContainer(new RebuildPageContainer(page))
    }
    shown = { kind: v.kind, body, hint: v.hint, items }
    return
  }
  if (v.kind === 'text' && shown.body !== body) await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'body', content: body }))
  if (v.kind === 'list' && shown.body !== body) await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 3, containerName: 'header', content: body }))
  if (shown.hint !== v.hint) await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: v.kind === 'list' ? 5 : 2, containerName: 'hint', content: v.hint }))
  shown = { ...shown, body, hint: v.hint }
}

// ---- voice ----
let current: api.View | undefined
let recording = false
let pcm: Uint8Array[] = []
let stopTimer: number | undefined
async function startRec() {
  if (recording) return
  recording = true; pcm = []
  await bridge.audioControl(true, AudioInputSource.Glasses)
  stopTimer = window.setTimeout(stopRec, 15_000)
}
async function stopRec() {
  if (!recording) return
  recording = false; clearTimeout(stopTimer)
  await bridge.audioControl(false)
  if (pcm.length === 0) return
  await draw({ screen: 'voice', kind: 'text', lines: ['THINKING…'], hint: '' })
  await show(await api.voice(pcmToWavBase64(pcm)))
}

async function show(v: api.View) {
  current = v
  await draw(v)
  if (v.listening && !recording) startRec()
}

// ---- input ----
let last = 0
bridge.onEvenHubEvent(async (e: EvenHubEvent) => {
  if (e.audioEvent) { if (recording) pcm.push(e.audioEvent.audioPcm); return }
  const ev = e.listEvent ?? e.textEvent ?? e.sysEvent
  if (!ev) return
  // CLICK_EVENT is 0 and can arrive with eventType omitted.
  const t = ev.eventType ?? OsEventTypeList.CLICK_EVENT
  if (t === OsEventTypeList.FOREGROUND_ENTER_EVENT) { void tick(); void sendLocation(); return }
  if (t === OsEventTypeList.IMU_DATA_REPORT || t > OsEventTypeList.LONG_PRESS_RELEASE_EVENT) return
  if (t >= OsEventTypeList.FOREGROUND_EXIT_EVENT && t <= OsEventTypeList.SYSTEM_EXIT_EVENT) return
  const now = Date.now()
  if (now - last < 250 && t !== OsEventTypeList.LONG_PRESS_RELEASE_EVENT) return // same gesture reported twice
  last = now
  try {
    if (recording && (t === OsEventTypeList.CLICK_EVENT || t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT)) return void stopRec()
    if (t === OsEventTypeList.CLICK_EVENT) return void show(await api.action('tap', e.listEvent?.currentSelectItemIndex))
    if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
      if (recording) { recording = false; await bridge.audioControl(false) }
      return void show(await api.action('double'))
    }
    if ((t === OsEventTypeList.SCROLL_BOTTOM_EVENT || t === OsEventTypeList.SCROLL_TOP_EVENT) && current?.kind === 'text') return void show(await api.action('swipe'))
    if (t === OsEventTypeList.LONG_PRESS_EVENT) return void show(await api.action('hold'))
  } catch (err) { status(String(err)) }
})

// ---- loops ----
async function tick() {
  if (recording) return
  try { await show(await api.getScreen()); status('') } catch (err) { status('Server unreachable: ' + api.SERVER) }
}
async function sendLocation() {
  const loc = await bridge.getAppLocation({ accuracy: AppLocationAccuracy.High, timeoutMs: 5000 }).catch(() => null)
  if (loc) await api.location(loc.latitude, loc.longitude).catch(() => {})
}
await sendLocation()
await tick()
setInterval(tick, 3000)
setInterval(sendLocation, 60_000)
