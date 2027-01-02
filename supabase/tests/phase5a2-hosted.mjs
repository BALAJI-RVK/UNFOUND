// Hosted integration test. Run only via verify_phase5a2.ps1.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const ref = 'zlscqmpfmkfrfjwqifsb', url = `https://${ref}.supabase.co`
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Use the approved test wrapper.')
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, opts), client = () => createClient(url, key, opts)
const run = randomUUID(), campus = randomUUID(), other = randomUUID(), university = randomUUID()
const prefix = `unfound-test-${run}`
const emails = ['admin','student','other','rejected','direct','signup'].map(x => `${prefix}-${x}@example.invalid`)
const passwords = () => randomBytes(32).toString('base64url') + 'aA1!'
const folder = await mkdtemp(join(tmpdir(), 'unfound-onboarding-test-')), file = join(folder, 'fixture.sql')
const execute = promisify(execFile)
let stage = 'setup', sent = 'not attempted', server, browser
function good(r) { if (r.error) throw new Error('Operation failed at ' + stage); return r.data }
function denied(r) { assert.ok(r.error, 'Expected denial at ' + stage) }
async function sql(statement, readOnly = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', file, '--output-format', 'json', readOnly ? '--read-only' : '--yes'], { maxBuffer: 2_000_000 })
  return JSON.parse(stdout).rows
}
async function createConfirmed(email) {
  const password = passwords(), u = good(await service.auth.admin.createUser({ email, password, email_confirm: true })).user
  const c = client(); good(await c.auth.signInWithPassword({ email, password })); return { id: u.id, c, password }
}
async function invoke(c, path, body) { return await c.functions.invoke('onboarding/' + path, { body }) }
async function lookup() {
  const rows = await sql(`select id,email from auth.users where email in (${emails.map(e => `'${e}'`).join(',')});`, true)
  return rows
}
async function startBrowser() {
  const env = { ...process.env, VITE_APP_MODE:'live', VITE_SUPABASE_URL:url, VITE_SUPABASE_PUBLISHABLE_KEY:key }
  delete env.UNFOUND_TEST_SECRET; delete env.UNFOUND_TEST_PUBLISHABLE
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host','127.0.0.1','--port','5173','--strictPort'],
    { env, stdio:'ignore', windowsHide:true })
  for (let n=0; n<60; n++) {
    if (server.exitCode !== null) throw new Error('Local test server unavailable')
    try { if ((await fetch('http://127.0.0.1:5173')).ok) break } catch { /* Starting. */ }
    await new Promise(r => setTimeout(r, 500))
  }
  browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  return await browser.newPage({ viewport:{width:390,height:844}, reducedMotion:'reduce' })
}
try {
  const admin = await createConfirmed(emails[0]), outsider = await createConfirmed(emails[2])
  await sql(`begin;
    insert into public.universities(id,name) values('${university}','Fictional onboarding test');
    insert into public.campuses(id,university_id,name) values('${campus}','${university}','Fictional test A'),('${other}','${university}','Fictional test B');
    insert into public.memberships(user_id,campus_id,status,verified_at) values('${admin.id}','${campus}','verified',now()),('${outsider.id}','${other}','verified',now());
    insert into unfound_private.campus_roles(user_id,campus_id,role) values('${admin.id}','${campus}','admin'); commit;`)
  stage = 'unauthorized access'
  const anon = client()
  denied(await anon.rpc('admin_access_requests', { p_campus: campus }))
  denied(await anon.rpc('submit_access_request', { p_name:'Test Student',p_email:emails[1],p_student:'TEST123',p_ip_digest:'0'.repeat(64) }))
  denied(await outsider.c.rpc('admin_access_requests', { p_campus: campus }))
  denied(await outsider.c.rpc('admin_suspend_student', { p_campus: campus, p_user: admin.id }))
  assert.equal(good(await outsider.c.rpc('campus_access', { p_campus: campus })).member, false)
  assert.equal(good(await outsider.c.rpc('campus_access', { p_campus: other })).member, true)
  stage = 'public requests and rate limit'
  const fields = { name:'Fictional Student', email:emails[1], student:'TEST-' + run.slice(0, 8).toUpperCase() }
  denied(await invoke(anon, 'request', { ...fields, email:'invalid' }))
  const page = await startBrowser()
  await page.goto('http://127.0.0.1:5173/auth'); await page.getByRole('button',{name:'Request access'}).click()
  await page.getByLabel('Full name').fill(fields.name); await page.getByLabel('Email address').fill(fields.email)
  await page.getByLabel('University student ID').fill(fields.student); await page.getByRole('button',{name:'Submit request'}).click()
  await page.getByRole('status').getByText(/your request will be reviewed/).waitFor()
  for (let i = 0; i < 2; i++) assert.equal(good(await invoke(anon, 'request', fields)).received, true)
  const limited = await invoke(anon, 'request', fields)
  assert.equal(limited.error?.context?.status, 429)
  const rows = await sql(`update unfound_private.access_requests set campus_id='${campus}' where email='${emails[1]}'
    and campus_id='10000000-0000-4000-8000-000000000002' returning id;`)
  assert.equal(rows.length, 1)
  const id = rows[0].id
  const queue = good(await admin.c.rpc('admin_access_requests', { p_campus:campus }))
  assert.equal(queue.filter(r => r.id === id).length, 1)
  stage = 'approval and invitation'
  denied(await invoke(outsider.c, 'invite', { campus, id }))
  await page.goto('http://127.0.0.1:5173/auth'); await page.getByLabel('Email').fill(emails[0]); await page.getByLabel('Password').fill(admin.password)
  await page.getByRole('button',{name:'Sign in',exact:true}).click(); await page.waitForURL('**/explore', {timeout:45000})
  await page.goto('http://127.0.0.1:5173/profile'); await page.getByRole('link',{name:'Moderation queue'}).click()
  await page.getByRole('button',{name:'Student access'}).click(); await page.getByText(fields.name).waitFor()
  await page.getByRole('button',{name:'Approve & invite'}).click()
  await page.getByRole('button',{name:'Retry invitation'}).waitFor({timeout:45000})
  const approved = good(await admin.c.rpc('admin_access_requests', { p_campus: campus })).find(r => r.id === id)
  sent = approved.delivery
  assert.equal(approved.status, 'approved')
  assert.ok(['accepted','failed','sending'].includes(approved.delivery))
  denied(await admin.c.rpc('admin_prepare_invitation', { p_campus:campus, p_id:id }))
  stage = 'activation without email delivery'
  // Generate a link for the fictional identity without sending another email.
  let link = await service.auth.admin.generateLink({ type:'invite', email:emails[1] })
  let type = 'invite'
  if (link.error) { type = 'recovery'; link = await service.auth.admin.generateLink({ type:'recovery', email:emails[1] }) }
  const generated = good(link), student = client()
  good(await student.auth.verifyOtp({ type, token_hash: generated.properties.hashed_token }))
  const password = passwords(); good(await student.auth.updateUser({ password }))
  good(await student.auth.signOut({ scope:'local' }))
  good(await student.auth.signInWithPassword({ email:emails[1], password }))
  const studentId = generated.user.id
  assert.equal(good(await student.rpc('campus_access', { p_campus:campus })).member, true)
  assert.equal(good(await student.rpc('campus_access', { p_campus:other })).member, false)
  denied(await student.rpc('admin_access_requests', { p_campus:campus }))
  denied(await student.rpc('admin_set_membership', { p_campus:campus,p_user:studentId,p_status:'verified' }))
  denied(await student.rpc('admin_suspend_student', { p_campus:campus,p_user:admin.id }))
  stage = 'reject and direct invite'
  const direct = good(await admin.c.rpc('admin_create_invitation', { p_campus:campus,p_name:'Fictional Direct',p_email:emails[4],p_student:'DIRECT-' + run.slice(0, 8) }))
  good(await admin.c.rpc('admin_reject_access', { p_campus:campus,p_id:direct }))
  denied(await admin.c.rpc('admin_create_invitation', { p_campus:campus,p_name:'Fictional Direct',p_email:emails[4],p_student:'DIRECT-' + run.slice(0, 8) }))
  const existing = good(await admin.c.rpc('admin_create_invitation', { p_campus:campus,p_name:'Fictional Existing',p_email:emails[2],p_student:'EXISTING-' + run.slice(0, 8) }))
  assert.equal(good(await invoke(admin.c, 'invite', { campus, id:existing })).delivery, 'existing_account')
  assert.equal(good(await outsider.c.rpc('campus_access', { p_campus:campus })).member, true)
  stage = 'suspension with existing session'
  denied(await admin.c.rpc('admin_suspend_student', { p_campus:campus,p_user:admin.id }))
  good(await admin.c.rpc('admin_suspend_student', { p_campus:campus,p_user:studentId }))
  assert.equal(good(await student.rpc('campus_access', { p_campus:campus })).member, false)
  assert.deepEqual(good(await student.rpc('explore_treasures', { p_campus:campus })), [])
  stage = 'public signup disabled'
  denied(await anon.auth.signUp({ email:emails[5], password:passwords() }))
  console.log('Onboarding checks passed. Invitation provider outcome: ' + sent + '. Email receipt unverified.')
} catch (error) {
  console.error('Onboarding check failed at ' + stage + ' (' + (error?.name ?? 'error') + ').')
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  server?.kill()
  try {
    await sql(`begin;
      delete from unfound_private.onboarding_audit where campus_id in ('${campus}','${other}') or request_id in
        (select id from unfound_private.access_requests where email in (${emails.map(e => `'${e}'`).join(',')}));
      delete from unfound_private.access_requests where email in (${emails.map(e => `'${e}'`).join(',')});
      delete from unfound_private.onboarding_windows where scope='email' and digest in
        (select encode(extensions.digest(e,'sha256'),'hex') from unnest(array[${emails.map(e => `'${e}'`).join(',')}]) as e);
      delete from unfound_private.student_registry where campus_id in ('${campus}','${other}');
      delete from unfound_private.campus_roles where campus_id in ('${campus}','${other}');
      delete from public.memberships where campus_id in ('${campus}','${other}');
      delete from public.campuses where id in ('${campus}','${other}');
      delete from public.universities where id='${university}'; commit;`)
    for (const u of await lookup()) {
      assert.ok(emails.includes(u.email), 'Unexpected fixture')
      good(await service.auth.admin.deleteUser(u.id))
    }
    console.log('Fictional onboarding fixtures removed.')
  } catch { console.error('Fixture cleanup failed. Reconcile the isolated test run before proceeding.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
