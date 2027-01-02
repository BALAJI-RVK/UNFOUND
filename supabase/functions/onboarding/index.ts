import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

function keyFromEnv(single: string, multiple: string, legacy: string) {
  const direct = Deno.env.get(single) ?? Deno.env.get(legacy)
  if (direct) return direct
  const keys = JSON.parse(Deno.env.get(multiple) ?? '{}') as Record<string, string>
  if (!keys.default) throw new Error('Missing server configuration')
  return keys.default
}
const url = Deno.env.get('SUPABASE_URL') ?? ''
const publicKey = keyFromEnv('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
const secret = keyFromEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, options)
const origins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])
const callback = 'http://localhost:5173/auth/callback'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function body(request: Request): Promise<Record<string, unknown>> {
  const declared = request.headers.get('content-length')
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > 2048)) throw new Error('Invalid body')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Invalid body')
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 2048) { await reader.cancel(); throw new Error('Invalid body') }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid body')
  return parsed as Record<string, unknown>
}
async function ipDigest(request: Request) {
  // Gateway forwarding headers are a best-effort signal. The database also
  // enforces a global cap independent of this value.
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 128) || 'unknown'
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('onboarding-ip:' + address))
  return [...new Uint8Array(signature)].map(x => x.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  if (origin && origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  const reply = (value: unknown, status: number) => Response.json(value, { status, headers })
  if (origin && !origins.has(origin)) return reply({ error: 'Origin not allowed' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  let input: Record<string, unknown>
  try { input = await body(request) } catch { return reply({ error: 'Invalid request' }, 400) }
  const action = new URL(request.url).pathname.split('/').at(-1)
  if (action === 'request') {
    if (typeof input.name !== 'string' || typeof input.email !== 'string' || typeof input.student !== 'string') {
      return reply({ error: 'Invalid request' }, 400)
    }
    const { data, error } = await service.rpc('submit_access_request', {
      p_name: input.name, p_email: input.email, p_student: input.student, p_ip_digest: await ipDigest(request),
    })
    if (error) return reply({ error: 'Request unavailable' }, 503)
    if (data?.result === 'limited') return reply({ error: 'Too many attempts. Try again later.' }, 429)
    if (data?.result !== 'received') return reply({ error: 'Invalid request' }, 400)
    return reply({ received: true }, 202)
  }
  if (action !== 'invite') return reply({ error: 'Not found' }, 404)
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token || typeof input.campus !== 'string' || !uuid.test(input.campus) || typeof input.id !== 'string' || !uuid.test(input.id)) {
    return reply({ error: 'Authorization required' }, 401)
  }
  const identity = await service.auth.getUser(token)
  if (identity.error || !identity.data.user) return reply({ error: 'Authorization required' }, 401)
  const caller = createClient(url, publicKey, { ...options, global: { headers: { Authorization: `Bearer ${token}` } } })
  const prepared = await caller.rpc('admin_prepare_invitation', { p_campus: input.campus, p_id: input.id })
  if (prepared.error || !prepared.data) return reply({ error: 'Invitation unavailable. Check access or wait before retrying.' }, 409)
  const job = prepared.data as { existing: boolean; email?: string; lease?: string }
  if (job.existing) return reply({ delivery: 'existing_account' }, 200)
  if (!job.email || !job.lease) return reply({ error: 'Invitation unavailable' }, 503)
  let accepted = false
  try {
    const result = await service.auth.admin.inviteUserByEmail(job.email, { redirectTo: callback })
    accepted = !result.error
  } catch { /* The lease can be retried after the cooldown. */ }
  const finished = await service.rpc('finish_invitation', { p_id: input.id, p_lease: job.lease, p_accepted: accepted })
  if (finished.error) return reply({ error: 'Delivery status is unknown. Retry after the cooldown.' }, 503)
  return reply({ delivery: accepted ? 'accepted' : 'failed' }, accepted ? 200 : 502)
})
