import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { allowedOrigins } from '../_shared/cors.ts'

function envKey(single: string, multiple: string, legacy: string) {
  const value = Deno.env.get(single) ?? Deno.env.get(legacy)
  if (value) return value
  const key = JSON.parse(Deno.env.get(multiple) ?? '{}').default as string | undefined
  if (!key) throw new Error('Missing server configuration')
  return key
}
const url = Deno.env.get('SUPABASE_URL') ?? ''
const secret = envKey('SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
const publishable = envKey('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, options)
const origins = allowedOrigins(Deno.env.get('UNFOUND_ALLOWED_ORIGINS'), ['http://localhost:5173', 'http://127.0.0.1:5173',
  'http://localhost:5174', 'http://127.0.0.1:5174'])
const encoder = new TextEncoder()
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
const hash = async (s: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(s)))
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
const validToken = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
async function network(request: Request) {
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 128) || 'unknown'
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode('access-network:' + address)))
}
async function read(request: Request) {
  const length = request.headers.get('content-length')
  if (length && (!/^\d+$/.test(length) || Number(length) > 4096)) throw new Error('Invalid body')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Invalid body')
  let size = 0
  const parts: Uint8Array[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 4096) { await reader.cancel(); throw new Error('Invalid body') }
    parts.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) { bytes.set(part, offset); offset += part.length }
  const raw = new TextDecoder().decode(bytes)
  const data: unknown = JSON.parse(raw)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid body')
  return { raw, data: data as Record<string, unknown> }
}
async function publicKey(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('Invalid key')
  const key = value as JsonWebKey
  if (key.kty !== 'EC' || key.crv !== 'P-256' || !key.x || !key.y || key.d) throw new Error('Invalid key')
  await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: key.x, y: key.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  return { kty: 'EC', crv: 'P-256', x: key.x, y: key.y }
}
async function verifyGuest(request: Request, action: string, raw: string, guest: string) {
  const nonce = request.headers.get('x-guest-nonce') ?? ''
  const time = request.headers.get('x-guest-time') ?? ''
  const signature = request.headers.get('x-guest-signature') ?? ''
  if (!uuid.test(nonce) || !/^\d{13}$/.test(time) || Math.abs(Date.now() - Number(time)) > 30000
    || !/^[0-9a-f]{128}$/.test(signature)) throw new Error('Denied')
  const { data, error } = await service.rpc('guest_public_key', { p_hash: await hash(guest) })
  if (error || !data) throw new Error('Denied')
  const key = await crypto.subtle.importKey('jwk', data, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  const sig = Uint8Array.from(signature.match(/../g)!, x => parseInt(x, 16))
  const message = [action, time, nonce, await hash(raw)].join('\n')
  if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, encoder.encode(message))) throw new Error('Denied')
  return { nonce, key: data }
}
Deno.serve(async request => {
  const origin = request.headers.get('origin')
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store', Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-client-info,x-unfound-guest,x-guest-nonce,x-guest-time,x-guest-signature',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  if (origin && origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  const reply = (body: unknown, status: number) => Response.json(body, { status, headers })
  if (origin && !origins.has(origin)) return reply({ error: 'denied' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply({ error: 'denied' }, 405)
  try {
    const action = new URL(request.url).pathname.split('/').at(-1) ?? ''
    const { raw, data } = await read(request)
    const net = await network(request)
    const quota = await service.rpc('access_gateway_rate', { p_network: net })
    if (quota.error || !quota.data) return reply({ error: 'limited' }, 429)
    if (action === 'issue' || action === 'issue-lab') {
      const jwt = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
      if (!jwt) return reply({ error: 'denied' }, 401)
      const identity = await service.auth.getUser(jwt)
      if (identity.error || !identity.data.user || identity.data.user.is_anonymous) return reply({ error: 'denied' }, 401)
      const caller = createClient(url, publishable, { ...options, global: { headers: { Authorization: 'Bearer ' + jwt } } })
      const invitation = token()
      const digest = await hash(invitation)
      const { data: issued, error } = action === 'issue-lab'
        ? await caller.rpc('admin_issue_lab_invitation', { p_email: data.email, p_hash: digest })
        : await caller.rpc('admin_issue_manual_invitation', {
          p_campus: data.campus, p_request: data.request ?? null, p_user: data.user ?? null, p_hash: digest,
        })
      if (error || !issued) return reply({ error: 'denied' }, 403)
      return reply({ ...issued, token: invitation }, 200)
    }
    if (action === 'redeem') {
      if (!validToken(data.token) || typeof data.password !== 'string' || data.password.length < 12 || data.password.length > 128)
        return reply({ error: 'invalid' }, 400)
      const begun = await service.rpc('begin_manual_redemption', { p_hash: await hash(data.token), p_network: net })
      if (begun.error || !begun.data?.id) return reply({ error: begun.data?.error ?? 'denied' }, begun.data?.error === 'limited' ? 429 : 403)
      const job = begun.data as { id: string; kind: string; email: string | null; user: string | null }
      let user: string | undefined
      try {
        if ((job.kind === 'creator' || job.kind === 'lab') && job.email) {
          const created = await service.auth.admin.createUser({
            email: job.email, password: data.password, email_confirm: true,
            app_metadata: { unfound_invitation_id: job.id },
          })
          if (!created.error) user = created.data.user?.id
        } else if (job.kind === 'recovery' && job.user) {
          const updated = await service.auth.admin.updateUserById(job.user, { password: data.password })
          if (!updated.error) user = updated.data.user?.id
        }
      } catch { /* A failed operation never grants membership. */ }
      const finished = await service.rpc('finish_manual_redemption', { p_id: job.id, p_user: user ?? null, p_success: !!user })
      if (!user || finished.error || !finished.data) return reply({ error: 'redemption_failed' }, 409)
      return reply({ ok: true }, 200)
    }
    if (!['open', 'list', 'detail', 'image', 'claim', 'report', 'close', 'history'].includes(action)) return reply({ error: 'denied' }, 404)
    const guest = request.headers.get('x-unfound-guest')
    let nonce: string | null = null
    let key: unknown
    if (guest) {
      if (!validToken(guest)) return reply({ error: 'denied' }, 403)
      const proof = await verifyGuest(request, action, raw, guest)
      nonce = proof.nonce; key = proof.key
    } else if (action !== 'open') return reply({ error: 'denied' }, 403)
    const fresh = action === 'open' ? token() : guest!
    const payload = action === 'open' ? {
      campus: data.campus, lon: data.lon, lat: data.lat, accuracy: data.accuracy, observed: data.observed,
      previous: guest ? await hash(guest) : null, public_key: guest ? key : await publicKey(data.public_key),
    } : { id: data.id, code: data.code, reason: data.reason, details: data.details }
    const { data: result, error } = await service.rpc('guest_operation', {
      p_action: action, p_hash: await hash(fresh), p_network: net, p_data: payload, p_nonce: nonce,
    })
    if (error || !result) return reply({ error: 'unavailable' }, 503)
    if (result.error) return reply({ error: result.error }, result.error === 'limited' ? 429 : 403)
    if (action === 'open' && result.eligibility === 'inside') return reply({ ...result, token: fresh }, 200)
    if (action === 'image') {
      if (result.bucket !== 'treasure-photos' || typeof result.key !== 'string') return reply({ error: 'denied' }, 403)
      const signed = await service.storage.from('treasure-photos').createSignedUrl(result.key, 60)
      if (signed.error || !signed.data) return reply({ error: 'unavailable' }, 503)
      return reply({ url: signed.data.signedUrl, expiresIn: 60 }, 200)
    }
    return reply(result, 200)
  } catch { return reply({ error: 'denied' }, 403) }
})
