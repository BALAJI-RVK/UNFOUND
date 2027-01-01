// Run through verify_phase4b.ps1. Only randomly named fictional users and
// unapproved campuses are created. No email is sent or credentials logged.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, readFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { jpeg, withGps } from './image-fixture.mjs'
import { createBackendServices } from '../../src/services/backend/index.ts'

const ref = 'zlscqmpfmkfrfjwqifsb'
const url = 'https://' + ref + '.supabase.co'
const key = process.env.UNFOUND_TEST_PUBLISHABLE
const secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Run through the approved development test wrapper')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, secret, options)
const client = () => createClient(url, key, options)
const run = randomUUID()
const campusA = randomUUID(), campusB = randomUUID(), university = randomUUID()
const users = []
const execute = promisify(execFile)
const folder = await mkdtemp(join(tmpdir(), 'unfound-phase4b-'))
const sqlFile = join(folder, 'test.sql')
let stage = 'initialization'

async function sql(statement, readOnly = false) {
  await writeFile(sqlFile, statement)
  const args = [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query', '--remote=' + ref,
    '--file', sqlFile, '--output-format', 'json', readOnly ? '--read-only' : '--yes']
  const env = { ...process.env }
  delete env.UNFOUND_TEST_SECRET
  delete env.UNFOUND_TEST_PUBLISHABLE
  const { stdout } = await execute(process.execPath, args, { env, maxBuffer: 2_000_000 })
  return readOnly ? JSON.parse(stdout).rows : null
}
function good(result) {
  if (result.error) throw new Error('Operation failed at ' + stage + ' (' + (result.error.code ?? result.error.status ?? 'unknown') + ')')
  return result.data
}
const password = () => randomBytes(32).toString('base64url') + 'aA1!'
async function invite() {
  const email = 'unfound-' + randomUUID() + '@example.invalid'
  const link = good(await admin.auth.admin.generateLink({ type: 'invite', email }))
  users.push(link.user.id)
  const c = client()
  good(await c.auth.verifyOtp({ type: 'invite', token_hash: link.properties.hashed_token }))
  const pass = password()
  good(await c.auth.updateUser({ password: pass }))
  good(await c.auth.signOut({ scope: 'local' }))
  assert.ok(good(await c.auth.signInWithPassword({ email, password: pass })).session)
  return { id: link.user.id, email, pass, client: c }
}
async function imageRequest(c, action, body, kind) {
  const { data } = await c.auth.getSession()
  const headers = { apikey: key, Authorization: 'Bearer ' + data.session.access_token }
  if (kind) headers['x-image-kind'] = kind
  if (action === 'access') headers['Content-Type'] = 'application/json'
  return fetch(url + '/functions/v1/image-service/' + action, {
    method: 'POST', headers, body: action === 'access' ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(25000),
  })
}
function status(response, expected) {
  if (response.status !== expected) throw new Error('HTTP status ' + response.status + ', expected ' + expected)
}

try {
  stage = 'public signup denial'
  const signup = await client().auth.signUp({ email: 'unfound-' + randomUUID() + '@example.invalid', password: password() })
  if (signup.data.user?.id) users.push(signup.data.user.id)
  assert.equal(signup.error?.code, 'signup_disabled')
  stage = 'invitation and login'
  const a = await invite(), b = await invite(), pending = await invite(), moderator = await invite()
  stage = 'session restoration'
  const memory = new Map()
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) }
  const sessionOptions = { auth: { storage, storageKey: 'unfound-test-' + run, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } }
  const first = createClient(url, key, sessionOptions)
  good(await first.auth.signInWithPassword({ email: a.email, password: a.pass }))
  const restored = createClient(url, key, sessionOptions)
  assert.equal(good(await restored.auth.getSession()).session.user.id, a.id)
  assert.equal(good(await restored.auth.getUser()).user.id, a.id)
  good(await restored.auth.signOut({ scope: 'local' }))
  stage = 'password recovery'
  const recovery = good(await admin.auth.admin.generateLink({ type: 'recovery', email: a.email }))
  const recoverClient = client()
  good(await recoverClient.auth.verifyOtp({ type: 'recovery', token_hash: recovery.properties.hashed_token }))
  const newPass = password()
  good(await recoverClient.auth.updateUser({ password: newPass }))
  good(await recoverClient.auth.signOut({ scope: 'local' }))
  good(await a.client.auth.signInWithPassword({ email: a.email, password: newPass }))

  stage = 'isolated campus setup'
  await sql('begin; ' +
    "insert into public.universities(id,name) values ('" + university + "','UNFOUND fictional " + run + "'); " +
    "insert into public.campuses(id,university_id,name) values ('" + campusA + "','" + university + "','Fictional A'),('" + campusB + "','" + university + "','Fictional B'); " +
    "insert into public.memberships(user_id,campus_id,status,verified_at) values " +
    "('" + a.id + "','" + campusA + "','verified',now()),('" + b.id + "','" + campusB + "','verified',now())," +
    "('" + pending.id + "','" + campusA + "','pending',null),('" + moderator.id + "','" + campusA + "','verified',now()); " +
    "insert into unfound_private.campus_roles(user_id,campus_id,role) values ('" + moderator.id + "','" + campusA + "','admin'); commit;")
  stage = 'membership authorization'
  assert.deepEqual(good(await pending.client.rpc('explore_treasures', { p_campus: campusA })), [])
  assert.deepEqual(good(await b.client.rpc('explore_treasures', { p_campus: campusA })), [])
  assert.ok((await a.client.rpc('admin_set_membership', { p_campus: campusA, p_user: a.id, p_status: 'verified' })).error)
  good(await moderator.client.rpc('admin_set_membership', { p_campus: campusA, p_user: pending.id, p_status: 'verified' }))
  good(await moderator.client.rpc('admin_set_membership', { p_campus: campusA, p_user: pending.id, p_status: 'suspended' }))
  assert.ok((await b.client.rpc('admin_set_membership', { p_campus: campusA, p_user: b.id, p_status: 'verified' })).error)
  assert.ok((await a.client.rpc('publish_treasure', { p_campus: campusA, p_data: {} })).error)

  stage = 'invalid and oversized images'
  stage = 'invalid image'
  status(await imageRequest(a.client, 'upload', Buffer.from('not an image'), 'treasure-photos'), 400)
  stage = 'oversized image dimensions'
  const oversized = Buffer.from(jpeg)
  const frame = oversized.findIndex((byte, i) => byte === 0xff && oversized[i + 1] === 0xc0)
  assert.ok(frame > 0)
  oversized[frame + 7] = 0x05
  oversized[frame + 8] = 0x01
  status(await imageRequest(a.client, 'upload', oversized, 'treasure-photos'), 400)
  stage = 'suspended image access'
  status(await imageRequest(pending.client, 'upload', jpeg, 'treasure-photos'), 429)
  stage = 'trusted image processing'
  const upload = await imageRequest(a.client, 'upload', withGps(jpeg), 'treasure-photos')
  status(upload, 201)
  const asset = await upload.json()
  assert.ok(asset.bytes <= 150000 && asset.width === 32 && asset.height === 32)
  stage = 'image authorization and metadata removal'
  const access = await imageRequest(a.client, 'access', { id: asset.id })
  status(access, 200)
  const signed = await access.json()
  const output = Buffer.from(await (await fetch(signed.url)).arrayBuffer())
  assert.ok(!output.includes(Buffer.from('Exif\0\0')) && !output.includes(Buffer.from('EXIF')) && !output.includes(Buffer.from('XMP ')))
  status(await imageRequest(b.client, 'access', { id: asset.id }), 404)
  assert.ok((await b.client.rpc('authorize_image_read', { p_id: asset.id, p_user: a.id })).error)
  assert.ok((await b.client.storage.from('treasure-photos').download(a.id + '/' + asset.id)).error)
  stage = 'proof and avatar access'
  const services = createBackendServices(pending.client)
  assert.ok((await services.memberships.mine()).length > 0)
  const proof = await imageRequest(b.client, 'upload', jpeg, 'discovery-proofs')
  status(proof, 201)
  const proofId = (await proof.json()).id
  status(await imageRequest(b.client, 'access', { id: proofId }), 200)
  status(await imageRequest(a.client, 'access', { id: proofId }), 404)
  const avatar = await services.images.upload('avatars', new Blob([jpeg], { type: 'image/jpeg' }))
  const avatarId = avatar.id
  await services.profile.setAvatar(avatarId)
  assert.ok((await services.images.access(avatarId)).url)
  assert.ok((await a.client.rpc('set_profile_avatar', { p_id: avatarId })).error)
  status(await imageRequest(a.client, 'access', { id: avatarId }), 404)
  if (process.env.UNFOUND_TEST_LARGE_IMAGE) {
    stage = 'large image runtime'
    const large = await readFile(process.env.UNFOUND_TEST_LARGE_IMAGE)
    const result = await imageRequest(b.client, 'upload', large, 'treasure-photos')
    status(result, 201)
    const processed = await result.json()
    assert.ok(processed.width === 1024 && processed.height === 1024 && processed.bytes <= 150000)
  }
  stage = 'upload rate limit'
  let limited = false
  for (let i = 0; i < 10; i++) {
    const response = await imageRequest(a.client, 'upload', Buffer.from('invalid image'), 'treasure-photos')
    if (response.status === 429) { limited = true; break }
    status(response, 400)
  }
  assert.ok(limited)
  console.log('Hosted Phase 4B checks passed: signup, invites, sessions, recovery, membership, images, authorization and rate limits.')
} catch (error) {
  const detail = /^HTTP status \d+, expected \d+$/.test(error?.message ?? '') ? error.message : (error?.code ?? error?.name ?? 'error')
  console.error('Hosted Phase 4B check failed at ' + stage + ' (' + detail + ').')
  process.exitCode = 1
} finally {
  await cleanup()
}

async function cleanup() {
  try {
    if (users.length) {
      const ids = users.map(id => "'" + id + "'").join(',')
      const rows = await sql("select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket,'key',object_key)), '[]'::jsonb) as objects from unfound_private.image_uploads where owner_id in (" + ids + ');', true)
      for (const item of rows[0].objects) {
        const removed = await admin.storage.from(item.bucket).remove([item.key])
        if (removed.error) throw new Error('Storage cleanup failed')
      }
      await sql('begin; ' +
        'update public.profiles set avatar_asset_id=null where user_id in (' + ids + '); ' +
        'delete from unfound_private.assets where owner_id in (' + ids + '); ' +
        'delete from unfound_private.image_uploads where owner_id in (' + ids + '); ' +
        'delete from unfound_private.campus_roles where user_id in (' + ids + ") and campus_id in ('" + campusA + "','" + campusB + "'); " +
        'delete from public.memberships where user_id in (' + ids + ") and campus_id in ('" + campusA + "','" + campusB + "'); " +
        "delete from public.campuses where id in ('" + campusA + "','" + campusB + "') and university_id='" + university + "'; " +
        "delete from public.universities where id='" + university + "' and name='UNFOUND fictional " + run + "'; commit;")
      for (const id of users) good(await admin.auth.admin.deleteUser(id))
    }
    await unlink(sqlFile).catch(() => {})
    await rmdir(folder)
  } catch {
    console.error('Fictional test cleanup failed. An operator must reconcile the test run before retrying.')
    process.exitCode = 1
  }
}
