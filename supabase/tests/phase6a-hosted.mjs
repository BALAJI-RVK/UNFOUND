// Run through verify_phase6a.ps1. All identities and the provisional campus are fictional.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import { jpeg, withGps } from './image-fixture.mjs'

const ref = 'zlscqmpfmkfrfjwqifsb', url = `https://${ref}.supabase.co`, origin = 'https://unfound-beta.pages.dev'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Use the approved test wrapper.')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, options), client = () => createClient(url, key, options)
const run = randomUUID(), campus = randomUUID(), university = randomUUID()
const emails = ['admin', 'outsider', 'creator', 'signup'].map(n => `unfound-test-${run}-${n}@example.invalid`)
const password = () => randomBytes(24).toString('base64url') + 'aA1!'
const folder = await mkdtemp(join(tmpdir(), 'unfound-beta-test-')), file = join(folder, 'test.sql')
const execute = promisify(execFile), users = [], uploads = []
let browser, stage = 'setup'
function good(result) { if (result.error) throw new Error('Operation failed at ' + stage); return result.data }
async function sql(statement, readOnly = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', file, '--output-format', 'json', readOnly ? '--read-only' : '--yes'], { maxBuffer: 2_000_000 })
  return JSON.parse(stdout).rows
}
async function createUser(email) {
  const pass = password(), user = good(await service.auth.admin.createUser({ email, password: pass, email_confirm: true })).user
  users.push(user.id)
  const c = client(); good(await c.auth.signInWithPassword({ email, password: pass }))
  return { id: user.id, pass, c }
}
async function login(page, email, pass) {
  await page.goto(origin + '/auth')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(pass)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/explore', { timeout: 30000 })
}
async function activate(page, link, pass) {
  await page.goto(link)
  await page.getByLabel('New password').fill(pass)
  await page.getByLabel('Confirm password').fill(pass)
  await page.getByRole('button', { name: 'Activate account' }).click()
  await page.getByRole('heading', { name: 'Account ready.' }).waitFor({ timeout: 30000 })
  assert.equal(new URL(page.url()).hash, '')
}
try {
  stage = 'signup restrictions'
  const signup = await client().auth.signUp({ email: emails[3], password: password() })
  assert.ok(signup.error && !signup.data.user)
  const anonymous = await client().auth.signInAnonymously()
  if (anonymous.data.user) await service.auth.admin.deleteUser(anonymous.data.user.id)
  assert.ok(anonymous.error)
  stage = 'setup'
  const admin = await createUser(emails[0]), outsider = await createUser(emails[1])
  await sql(`begin;
    insert into public.universities(id,name) values('${university}','Fictional verification ${run}');
    insert into public.campuses(id,university_id,name,is_test_fixture,boundary_status,placement_policy_approved)
      values('${campus}','${university}','Private verification campus',true,'provisional',false);
    insert into public.memberships(user_id,campus_id,status,verified_at) values('${admin.id}','${campus}','verified',now());
    insert into unfound_private.campus_roles(user_id,campus_id,role) values('${admin.id}','${campus}','admin'); commit;`)
  console.log('Private provisional fixtures prepared.')
  stage = 'fixture isolation'
  assert.ok(!good(await outsider.c.rpc('available_campuses')).some(c => c.id === campus))
  assert.ok((await outsider.c.rpc('request_membership', { p_campus: campus })).error)
  assert.ok((await outsider.c.rpc('admin_student_list', { p_campus: campus, p_offset: 0 })).error)
  assert.ok((await admin.c.rpc('admin_suspend_student', { p_campus: campus, p_user: admin.id })).error)
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const visitor = await browser.newPage(), operator = await browser.newPage(), creator = await browser.newPage()
  stage = 'hosted access request'
  await visitor.goto(origin + '/auth')
  await visitor.getByRole('button', { name: 'Request creator access' }).click()
  await visitor.getByLabel('Full name').fill('Fictional Beta Creator')
  await visitor.getByLabel('University student ID').fill('TEST-' + run.slice(0, 8))
  await visitor.getByLabel('My university email follows a different format').check()
  await visitor.getByLabel('University email', { exact: true }).fill(emails[2])
  await visitor.getByRole('button', { name: 'Submit request' }).click()
  await visitor.getByText('If eligible, your request will be reviewed.', { exact: false }).waitFor()
  const moved = await sql(`with moved as (
    update unfound_private.access_requests set campus_id='${campus}' where email='${emails[2]}' returning id
  ), audit as (update unfound_private.onboarding_audit set campus_id='${campus}' where request_id in (select id from moved) returning id)
  select id from moved;`)
  assert.equal(moved.length, 1)
  stage = 'hosted administrator approval'
  await login(operator, emails[0], admin.pass)
  await operator.goto(origin + '/moderation')
  await operator.getByText('No pending items.').waitFor()
  await operator.getByRole('button', { name: 'Student access' }).click()
  const row = operator.locator('article').filter({ hasText: emails[2] })
  await row.getByRole('button', { name: 'Verify manually' }).click()
  await operator.getByRole('button', { name: 'Confirm', exact: true }).click()
  await row.getByRole('button', { name: 'Approve & create link' }).click()
  const link = await operator.getByLabel('Private activation link').inputValue()
  assert.equal(new URL(link).origin, origin); assert.equal(new URL(link).pathname, '/auth/activate')
  stage = 'hosted activation and restoration'
  const pass = password()
  await activate(creator, link, pass)
  await login(creator, emails[2], pass)
  await creator.reload(); await creator.waitForURL('**/explore')
  await creator.goto(origin + '/profile')
  await creator.getByRole('heading', { name: 'Profile', exact: true }).waitFor()
  await creator.getByRole('button', { name: 'Sign out' }).click()
  await creator.waitForURL('**/auth')
  console.log('Hosted request, approval, activation and session restoration passed.')
  const c = client(), session = good(await c.auth.signInWithPassword({ email: emails[2], password: pass })).session
  assert.equal(good(await c.rpc('campus_access', { p_campus: campus })).member, true)
  assert.ok((await c.rpc('admin_student_list', { p_campus: campus, p_offset: 0 })).error)
  assert.ok((await c.rpc('publish_treasure', { p_campus: campus, p_data: {} })).error)
  stage = 'image service'
  const headers = { apikey: key, authorization: 'Bearer ' + session.access_token, 'content-type': 'application/octet-stream',
    'x-image-kind': 'avatars', 'x-image-request': randomUUID() }
  const imageUrl = url + '/functions/v1/image-service/'
  const invalid = await fetch(imageUrl + 'upload', { method: 'POST', headers, body: Buffer.from('invalid') })
  assert.equal(invalid.status, 400)
  const imageHeaders = { ...headers, 'x-image-request': randomUUID() }, bytes = withGps(jpeg)
  let upload
  for (let attempt = 0; attempt < 3; attempt++) {
    upload = await fetch(imageUrl + 'upload', { method: 'POST', headers: imageHeaders, body: bytes })
    if (![502, 503, 504, 546].includes(upload.status)) break
    await upload.body?.cancel(); await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)))
  }
  assert.equal(upload.status, 201)
  const asset = await upload.json(); uploads.push(asset.id)
  const access = await fetch(imageUrl + 'access', { method: 'POST', headers: { apikey: key, authorization: headers.authorization,
    'content-type': 'application/json' }, body: JSON.stringify({ id: asset.id }) })
  assert.equal(access.status, 200)
  const image = await fetch((await access.json()).url)
  assert.ok(!(Buffer.from(await image.arrayBuffer()).includes(Buffer.from('Exif\0\0'))))
  const denied = await fetch(imageUrl + 'access', { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ id: asset.id }) })
  assert.ok([401, 403].includes(denied.status))
  stage = 'hosted recovery and suspension'
  await operator.getByRole('button', { name: 'Students', exact: true }).click()
  const student = operator.locator('article').filter({ hasText: emails[2] })
  await student.getByRole('button', { name: 'Issue recovery link' }).click()
  await operator.getByRole('button', { name: 'Confirm', exact: true }).click()
  const recovery = await operator.getByLabel('Private activation link').inputValue()
  const next = password(); await activate(creator, recovery, next)
  assert.ok((await c.auth.refreshSession({ refresh_token: session.refresh_token })).error)
  await login(creator, emails[2], next)
  const fresh = client(); good(await fresh.auth.signInWithPassword({ email: emails[2], password: next }))
  await student.getByRole('button', { name: 'Suspend access' }).click()
  await operator.getByRole('button', { name: 'Confirm', exact: true }).click()
  await operator.getByText('suspended', { exact: true }).waitFor()
  assert.equal(good(await fresh.rpc('campus_access', { p_campus: campus })).member, false)
  await operator.goto(origin + '/profile')
  await operator.getByRole('button', { name: 'Sign out' }).click()
  await operator.waitForURL('**/auth')
  const audit = await sql(`select count(distinct event)::integer as n from unfound_private.onboarding_audit
    where campus_id='${campus}' and event in ('manual_issued','manual_started','manual_redeemed','suspended');`, true)
  assert.equal(audit[0].n, 4)
  console.log('Hosted beta account, invitation, recovery, image, suspension and fixture isolation checks passed.')
} catch (error) {
  const line = String(error?.stack ?? '').match(/phase6a-hosted\.mjs:(\d+):\d+/)?.[1] ?? '?'
  console.error('Hosted beta verification failed at ' + stage + ' line ' + line + ' (' + (error?.name ?? 'error') + ').')
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  try {
    const found = await sql(`select id from auth.users where email in (${emails.map(e => `'${e}'`).join(',')});`, true)
    const ids = found.map(u => u.id)
    const idList = ids.map(id => `'${id}'`).join(',') || "'00000000-0000-0000-0000-000000000000'"
    const images = await sql(`select id,bucket,object_key from unfound_private.image_uploads where owner_id in (${idList});`, true)
    for (const image of images) good(await service.storage.from(image.bucket).remove([image.object_key]))
    await sql(`begin;
      delete from unfound_private.creator_attestations where campus_id='${campus}';
      delete from unfound_private.manual_invitations where campus_id='${campus}';
      delete from unfound_private.onboarding_audit where campus_id='${campus}' or request_id in
        (select id from unfound_private.access_requests where email='${emails[2]}');
      delete from unfound_private.access_requests where email='${emails[2]}';
      delete from unfound_private.student_registry where campus_id='${campus}';
      delete from unfound_private.campus_roles where campus_id='${campus}';
      delete from public.memberships where campus_id='${campus}';
      update public.profiles set avatar_asset_id=null where user_id in (${idList});
      delete from unfound_private.assets where owner_id in (${idList});
      delete from unfound_private.image_uploads where owner_id in (${idList});
      delete from public.campuses where id='${campus}' and is_test_fixture;
      delete from public.universities where id='${university}'; commit;`)
    for (const user of found) good(await service.auth.admin.deleteUser(user.id))
    console.log('Fictional beta verification records removed.')
  } catch { console.error('Fixture cleanup failed; reconcile this isolated run.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
