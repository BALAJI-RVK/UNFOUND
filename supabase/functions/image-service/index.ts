import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { MAX_INPUT_BYTES, processImage } from '../_shared/image.ts'
import { allowedOrigins } from '../_shared/cors.ts'

type Reservation = { id: string; bucket: string; key: string }
const buckets = ['treasure-photos', 'discovery-proofs', 'avatars']
const origins = allowedOrigins(Deno.env.get('UNFOUND_ALLOWED_ORIGINS'), ['http://localhost:5173', 'http://127.0.0.1:5173'])

function keyFromEnv(single: string, multiple: string, legacy: string) {
  const direct = Deno.env.get(single) ?? Deno.env.get(legacy)
  if (direct) return direct
  const keys = JSON.parse(Deno.env.get(multiple) ?? '{}') as Record<string, string>
  if (!keys.default) throw new Error('Missing server configuration')
  return keys.default
}

const url = Deno.env.get('SUPABASE_URL') ?? ''
const publicKey = keyFromEnv('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
const secretKey = keyFromEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, secretKey, options)

async function boundedBody(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = request.headers.get('content-length')
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Error('Body too large')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Missing body')
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) { await reader.cancel(); throw new Error('Body too large') }
    parts.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) { bytes.set(part, offset); offset += part.length }
  return bytes
}

async function removeReservation(r: Reservation, user: string) {
  const abandoned = await admin.rpc('abandon_image_upload', { p_id: r.id, p_user: user })
  if (abandoned.error || !abandoned.data) return
  const removed = await admin.storage.from(r.bucket).remove([r.key])
  if (!removed.error) await admin.rpc('finish_image_cleanup', { p_id: r.id })
}

async function cleanupUser(user: string) {
  const { data, error } = await admin.rpc('image_cleanup_candidates', { p_user: user })
  if (error) return
  for (const r of (data ?? []) as Reservation[]) {
    if (!buckets.includes(r.bucket)) continue
    const removed = await admin.storage.from(r.bucket).remove([r.key])
    if (!removed.error) await admin.rpc('finish_image_cleanup', { p_id: r.id })
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-image-kind, x-image-request, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  if (origin && origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  const reply = (body: unknown, status: number) => Response.json(body, { status, headers })
  if (origin && !origins.has(origin)) return reply({ error: 'Origin not allowed' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  const declared = request.headers.get('content-length')
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_INPUT_BYTES)) {
    void request.body?.cancel().catch(() => {})
    return reply({ error: 'Body too large' }, 413)
  }
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply({ error: 'Authentication required' }, 401)
  const userClient = createClient(url, publicKey, {
    ...options, global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: identity, error: authError } = await userClient.auth.getUser(token)
  if (authError || !identity.user) return reply({ error: 'Authentication required' }, 401)
  const user = identity.user.id
  const action = new URL(request.url).pathname.split('/').at(-1)
  if (action === 'cleanup-lab') {
    try {
      const body = JSON.parse(new TextDecoder().decode(await boundedBody(request, 1024))) as { id?: string }
      if (!body.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) {
        return reply({ error: 'Invalid treasure identifier' }, 400)
      }
      const prepared = await userClient.rpc('prepare_owner_lab_cleanup', { p_treasure: body.id })
      if (prepared.error || !Array.isArray(prepared.data)) return reply({ error: 'Cleanup unavailable' }, 403)
      const objects = await admin.rpc('owner_lab_cleanup_objects', { p_ids: prepared.data })
      if (objects.error) return reply({ removed: true, cleanupPending: true }, 200)
      let pending = false
      for (const asset of (objects.data ?? []) as Reservation[]) {
        if (!buckets.includes(asset.bucket) || asset.bucket === 'avatars') { pending = true; continue }
        const removed = await admin.storage.from(asset.bucket).remove([asset.key])
        if (removed.error || (await admin.rpc('finish_image_cleanup', { p_id: asset.id })).error) pending = true
      }
      return reply({ removed: true, cleanupPending: pending }, 200)
    } catch { return reply({ error: 'Cleanup unavailable' }, 503) }
  }
  if (action === 'access') {
    try {
      const body = JSON.parse(new TextDecoder().decode(await boundedBody(request, 1024))) as { id?: string }
      if (!body.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) {
        return reply({ error: 'Invalid image identifier' }, 400)
      }
      const { data, error } = await admin.rpc('authorize_image_read', { p_id: body.id, p_user: user })
      const asset = data as { bucket: string; key: string } | null
      if (error || !asset || !buckets.includes(asset.bucket)) return reply({ error: 'Image unavailable' }, 404)
      const signed = await admin.storage.from(asset.bucket).createSignedUrl(asset.key, 60)
      if (signed.error || !signed.data) return reply({ error: 'Image unavailable' }, 404)
      return reply({ url: signed.data.signedUrl, expiresIn: 60 }, 200)
    } catch { return reply({ error: 'Invalid request' }, 400) }
  }
  if (action !== 'upload') return reply({ error: 'Not found' }, 404)
  const bucket = request.headers.get('x-image-kind') ?? ''
  if (!buckets.includes(bucket)) return reply({ error: 'Invalid image kind' }, 400)
  const requestId = request.headers.get('x-image-request') ?? crypto.randomUUID()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
    return reply({ error: 'Invalid upload request' }, 400)
  }
  let input: Uint8Array<ArrayBuffer>
  try { input = await boundedBody(request, MAX_INPUT_BYTES) }
  catch { return reply({ error: 'Invalid image input' }, 400) }
  const hash = await crypto.subtle.digest('SHA-256', input)
  const digest = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
  const reserved = await userClient.rpc('reserve_image_upload_once', {
    p_bucket: bucket, p_request: requestId, p_digest: digest,
  })
  const reservation = reserved.data as (Reservation & { state: string }) | null
  if (reserved.error) return reply({ error: 'Upload temporarily unavailable' }, 503)
  if (!reservation) return reply({ error: 'Upload not permitted or quota exceeded' }, 429)
  if (reservation.state === 'ready') return reply({ id: reservation.id }, 200)
  if (reservation.state === 'conflict') return reply({ error: 'Upload request conflict' }, 409)
  if (reservation.state !== 'new') return reply({ error: 'Upload processing' }, 503)
  let stage = 'input'
  try {
    await cleanupUser(user)
    stage = 'processing'
    const image = await processImage(input, bucket === 'avatars' ? 30_000 : 150_000)
    stage = 'storage'
    const uploaded = await admin.storage.from(bucket).upload(reservation.key, image.bytes, {
      contentType: image.format, upsert: false, cacheControl: '0',
    })
    if (uploaded.error) throw new Error('Storage unavailable')
    stage = 'registration'
    const finished = await admin.rpc('finish_image_upload', {
      p_id: reservation.id, p_user: user, p_bytes: image.bytes.length,
      p_width: image.width, p_height: image.height, p_format: image.format,
    })
    if (finished.error || !finished.data) throw new Error('Registration failed')
    return reply({ id: reservation.id, width: image.width, height: image.height, bytes: image.bytes.length }, 201)
  } catch (error) {
    // Only fixed stage names and error classes are logged.
    if (stage !== 'input') console.error('image-service failure', stage, error instanceof Error ? error.name : 'unknown')
    // If deletion fails the durable cleanup record remains for a later retry.
    try { await removeReservation(reservation, user) } catch { /* retry through cleanup */ }
    return reply({ error: 'Image rejected or processing unavailable' }, stage === 'processing' ? 400 : 503)
  }
})
