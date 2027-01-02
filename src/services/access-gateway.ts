import { z } from '../lib/validation.ts'

const endpoint = (action: string) => {
  const url = import.meta.env.VITE_SUPABASE_URL
  if (!url || !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) throw new Error('Live configuration unavailable.')
  return url.replace(/\/$/, '') + '/functions/v1/access-gateway/' + action
}
const encoder = new TextEncoder()
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
async function post(action: string, body: object, extra: Record<string, string> = {}) {
  const response = await fetch(endpoint(action), {
    method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json', ...extra },
    body: JSON.stringify(body),
  })
  const result: unknown = await response.json()
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(result)
    throw new Error(response.status === 429 ? 'Too many attempts. Try again later.' :
      error.success && error.data.error === 'claim_unavailable' ? 'Check the code. This treasure may already be discovered, expired or unavailable.' :
      action === 'claim' ? 'The code could not be verified or the treasure is unavailable. Check campus access and try again.' :
        'Access could not be verified. Check the details and try again.')
  }
  return result
}
export type GuestSession = { token: string; key: CryptoKey; publicKey: JsonWebKey; expires: string; cacheId: string }
export type PositionFix = { coords: { longitude: number; latitude: number; accuracy: number }; timestamp: number }
export function currentPosition(): Promise<PositionFix> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) { reject(new Error('Location requires a secure browser context.')); return }
    navigator.geolocation.getCurrentPosition(resolve, error => reject(new Error(error.code === 1
      ? 'Location permission was denied.' : error.code === 3 ? 'Location timed out. Try again.' : 'Location is unavailable.')),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
  })
}
async function proof(session: GuestSession, action: string, body: object) {
  const nonce = crypto.randomUUID(), time = String(Date.now())
  const message = [action, time, nonce, await digest(JSON.stringify(body))].join('\n')
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, session.key, encoder.encode(message))
  return { 'x-unfound-guest': session.token, 'x-guest-nonce': nonce, 'x-guest-time': time, 'x-guest-signature': hex(signature) }
}
export async function openGuest(campus: string, fix: PositionFix, previous?: GuestSession) {
  const pair = previous ? null : await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const key = previous?.key ?? pair!.privateKey
  const publicKey = previous?.publicKey ?? await crypto.subtle.exportKey('jwk', pair!.publicKey)
  const body = { campus, lon: fix.coords.longitude, lat: fix.coords.latitude, accuracy: fix.coords.accuracy,
    observed: new Date(fix.timestamp).toISOString(), public_key: publicKey }
  const headers = previous ? await proof(previous, 'open', body) : {}
  const result = z.object({ eligibility: z.enum(['inside', 'outside', 'uncertain']), token: z.string().optional(),
    expires_at: z.string().optional() }).parse(await post('open', body, headers))
  if (result.eligibility !== 'inside' || !result.token || !result.expires_at) return { eligibility: result.eligibility }
  return { eligibility: result.eligibility, session: { token: result.token, key, publicKey, expires: result.expires_at, cacheId: crypto.randomUUID() } satisfies GuestSession }
}
export async function guestRequest(session: GuestSession, action: 'list' | 'detail' | 'image' | 'claim' | 'report' | 'close' | 'history', body: object = {}) {
  if (Date.parse(session.expires) <= Date.now()) throw new Error('Guest session expired. Check your location again.')
  return post(action, body, await proof(session, action, body))
}
export async function issueInvitation(jwt: string, campus: string, target: { request?: string; user?: string }) {
  return z.object({ id: z.string().uuid(), token: z.string().regex(/^[0-9a-f]{64}$/), expires_at: z.string() })
    .parse(await post('issue', { campus, ...target }, { Authorization: 'Bearer ' + jwt }))
}
export async function issueLabInvitation(jwt: string, email: string) {
  return z.object({ id: z.string().uuid(), token: z.string().regex(/^[0-9a-f]{64}$/), expires_at: z.string() })
    .parse(await post('issue-lab', { email }, { Authorization: 'Bearer ' + jwt }))
}
export async function redeemInvitation(token: string, password: string) {
  await post('redeem', { token, password })
}
