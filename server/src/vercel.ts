// Vercel entry: one function serves every route. State lives in memory and /tmp,
// so it survives only while Vercel keeps this instance warm. Use `npm start` for the full app.
import { handler } from './index.ts'
import { allUsers } from './store.ts'
import { reconnectAll } from './telegram.ts'

let reconnected = false
export default async function (req: any, res: any) {
  if (!reconnected) { reconnected = true; reconnectAll(allUsers()) }
  return handler(req, res)
}
