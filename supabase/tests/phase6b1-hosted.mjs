// Authenticated upload regression against the approved project, with isolated fictional fixtures.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import { jpeg } from './image-fixture.mjs'

const ref = 'zlscqmpfmkfrfjwqifsb', url = 'https://' + ref + '.supabase.co'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Use the approved test wrapper.')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, secret, options), run = randomUUID(), campus = randomUUID(), university = randomUUID()
const email = 'unfound-upload-' + run + '@example.invalid', password = randomBytes(24).toString('base64url') + 'aA1!'
const folder = await mkdtemp(join(tmpdir(), 'unfound-upload-')), file = join(folder, 'fixture.sql'), execute = promisify(execFile)
let user, browser, server, stage = 'setup'
function good(result) { if (result.error) throw new Error('Operation failed'); return result.data }
async function sql(statement, read = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'),
    'db', 'query', '--remote=' + ref, '--file', file, '--output-format', 'json', read ? '--read-only' : '--yes'])
  return JSON.parse(stdout).rows
}
try {
  user = good(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id
  await sql(`begin;
    insert into public.universities(id,name) values('${university}','Fictional upload verification');
    insert into public.campuses(id,university_id,name,is_test_fixture,boundary_status,placement_policy_approved)
      values('${campus}','${university}','Fictional upload fixture',true,'provisional',false);
    insert into public.memberships(user_id,campus_id,status,verified_at) values('${user}','${campus}','verified',now()); commit;`)
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
    { windowsHide: true, env: { ...process.env, VITE_APP_MODE: 'live', VITE_SUPABASE_URL: url,
      VITE_SUPABASE_PUBLISHABLE_KEY: key }, stdio: 'pipe' })
  let ready = false
  server.stdout.on('data', d => { if (d.toString().includes('Local:')) ready = true })
  server.stderr.resume()
  for (let i = 0; i < 120 && !ready; i++) {
    if (server.exitCode !== null) throw new Error('Local server failed')
    await new Promise(r => setTimeout(r, 500))
  }
  if (!ready) throw new Error('Local server timed out')
  stage = 'browser upload'
  browser = await chromium.launch()
  const page = await browser.newPage()
  await page.route('http://127.0.0.1:5173/**', async route => {
    if (route.request().resourceType() !== 'document') { await route.continue(); return }
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(),
      'content-security-policy': `connect-src 'self' ${url} ws://127.0.0.1:5173; img-src 'self' data: blob: ${url}` } })
  })
  await page.goto('http://127.0.0.1:5173/auth', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/explore', { timeout: 30000 })
  await page.goto('http://127.0.0.1:5173/profile', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Change profile photograph').setInputFiles({ name: 'synthetic.jpg', mimeType: 'image/jpeg', buffer: jpeg })
  await page.getByRole('button', { name: 'Save profile' }).click()
  await page.getByText('Profile saved.').waitFor({ timeout: 90000 })
  const rows = await sql(`select avatar_asset_id is not null as saved from public.profiles where user_id='${user}';`, true)
  assert.equal(rows[0].saved, true)
  console.log('Authenticated browser avatar upload passed under a CSP without data: connections.')
} catch {
  console.error('Phase 6B upload verification failed at ' + stage + '.')
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  if (server && server.exitCode === null) { server.kill(); await once(server, 'exit').catch(() => {}) }
  try {
    if (user) {
      const images = await sql(`select bucket,object_key from unfound_private.image_uploads where owner_id='${user}';`, true)
      for (const image of images) good(await admin.storage.from(image.bucket).remove([image.object_key]))
      await sql(`begin;
        update public.profiles set avatar_asset_id=null where user_id='${user}';
        delete from unfound_private.assets where owner_id='${user}';
        delete from unfound_private.image_uploads where owner_id='${user}';
        delete from public.memberships where user_id='${user}' and campus_id='${campus}';
        delete from public.campuses where id='${campus}' and is_test_fixture;
        delete from public.universities where id='${university}'; commit;`)
      good(await admin.auth.admin.deleteUser(user))
    }
  } catch { console.error('Isolated upload fixture cleanup requires reconciliation.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
