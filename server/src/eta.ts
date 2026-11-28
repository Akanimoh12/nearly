// Drive time from the user's position to the meeting address.
// With GOOGLE_MAPS_KEY: Routes API, traffic-aware. Without: OSM geocode + OSRM, multiplied by TRAFFIC_FACTOR (shown as "est.").
import { cfg } from './config.ts'

export interface Eta { minutes: number; km: number; traffic: boolean; dest?: { lat: number; lng: number } }

const cache = new Map<string, { at: number; eta: Eta }>()
const geoCache = new Map<string, { lat: number; lng: number } | null>()
export let demoExtraMin = 0
export const setDemoExtra = (m: number) => { demoExtraMin = m; cache.clear() }

export async function eta(from: { lat: number; lng: number }, address: string): Promise<Eta | null> {
  const key = `${from.lat.toFixed(3)},${from.lng.toFixed(3)}|${address}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < cfg.checkEveryMs) return withDemo(hit.eta)
  const e = cfg.google.mapsKey ? await googleRoute(from, address) : await osrmRoute(from, address)
  if (e) cache.set(key, { at: Date.now(), eta: e })
  return e ? withDemo(e) : null
}

const withDemo = (e: Eta): Eta => ({ ...e, minutes: e.minutes + demoExtraMin })

async function googleRoute(from: { lat: number; lng: number }, address: string): Promise<Eta | null> {
  const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': cfg.google.mapsKey,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.legs.endLocation',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
      destination: { address },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
    }),
  })
  if (!r.ok) { console.warn('routes', r.status, await r.text()); return null }
  const j: any = await r.json()
  const route = j.routes?.[0]
  if (!route) return null
  const end = route.legs?.[0]?.endLocation?.latLng
  return {
    minutes: Math.ceil(parseInt(route.duration) / 60),
    km: Math.round(route.distanceMeters / 100) / 10,
    traffic: true,
    dest: end ? { lat: end.latitude, lng: end.longitude } : undefined,
  }
}

async function geocode(address: string) {
  if (geoCache.has(address)) return geoCache.get(address)!
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`, {
    headers: { 'user-agent': 'Nearly/0.1 (Heads Up hackathon)' },
  })
  const j: any[] = r.ok ? await r.json() : []
  const g = j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon) } : null
  geoCache.set(address, g)
  return g
}

async function osrmRoute(from: { lat: number; lng: number }, address: string): Promise<Eta | null> {
  const to = await geocode(address)
  if (!to) return null
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`)
  if (!r.ok) return null
  const j: any = await r.json()
  const route = j.routes?.[0]
  if (!route) return null
  return { minutes: Math.ceil((route.duration / 60) * cfg.trafficFactor), km: Math.round(route.distance / 100) / 10, traffic: false, dest: to }
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
