// Fictional, isolated verification. Run with verify_phase6b2.ps1.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
const ref = 'zlscqmpfmkfrfjwqifsb', url = 'https://' + ref + '.supabase.co'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Use the approved test wrapper.')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, secret, options), client = () => createClient(url, key, options)
const campus = randomUUID(), university = randomUUID(), run = randomUUID(), users = []
const folder = await mkdtemp(join(tmpdir(), 'unfound-verify-')), file = join(folder, 'fixture.sql')
let stage = 'setup'
function good(r) { if (r.error) throw new Error('Operation failed'); return r.data }
async function sql(statement, read = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await promisify(execFile)(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'),
    'db', 'query', '--remote=' + ref, '--file', file, '--output-format', 'json', read ? '--read-only' : '--yes'])
  return JSON.parse(stdout).rows
}
async function user(label) {
  const email = 'unfound-' + run + '-' + label + '@example.invalid', password = randomBytes(24).toString('base64url') + 'aA1!'
  const id = good(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id
  users.push(id)
  const c = client(); good(await c.auth.signInWithPassword({ email, password }))
  return { id, email, c }
}
try {
  const operator = await user('admin'), student = await user('student'), outsider = await user('outsider')
  await sql(`begin;
    insert into public.universities(id,name) values('${university}','Fictional verification');
    insert into public.campuses(id,university_id,name,is_test_fixture,boundary_status,placement_policy_approved)
      values('${campus}','${university}','Private verification',true,'provisional',false);
    insert into public.memberships(user_id,campus_id,status,verified_at) values('${operator.id}','${campus}','verified',now());
    insert into unfound_private.campus_roles(user_id,campus_id,role) values('${operator.id}','${campus}','admin'); commit;`)
  stage = 'authorization'
  assert.ok((await outsider.c.rpc('admin_review_student', { p_campus: campus, p_request: randomUUID(),
    p_status: 'verified', p_source: 'manual', p_attested: true })).error)
  assert.ok((await outsider.c.rpc('admin_student_list', { p_campus: campus })).error)
  assert.ok((await outsider.c.schema('unfound_private').from('student_directory_entries').select('*')).error)
  assert.ok(!good(await outsider.c.rpc('available_campuses')).some(c => c.id === campus))
  const make = async (email, id) => operator.c.rpc('admin_create_invitation', { p_campus: campus,
    p_name: 'Fictional Student', p_email: email, p_student: id })
  const request = good(await make(student.email, 'TEST-' + run.slice(0, 8).toUpperCase()))
  assert.ok((await make(student.email, 'TEST-' + run.slice(0, 8).toUpperCase())).error)
  stage = 'review gate'
  const issue = () => operator.c.rpc('admin_issue_manual_invitation', { p_campus: campus, p_request: request,
    p_hash: randomBytes(32).toString('hex') })
  assert.ok((await issue()).error)
  assert.ok((await operator.c.rpc('admin_review_student', { p_campus: campus, p_request: request,
    p_status: 'verified', p_source: 'directory', p_attested: true })).error)
  good(await operator.c.rpc('admin_review_student', { p_campus: campus, p_request: request,
    p_status: 'verified', p_source: 'manual', p_attested: true }))
  stage = 'existing account approval'
  good(await operator.c.rpc('admin_approve_existing_creator', { p_campus: campus, p_request: request }))
  const access = () => student.c.rpc('campus_access', { p_campus: campus })
  assert.equal(good(await access()).member, true)
  assert.equal(good(await access()).admin, false)
  assert.ok((await student.c.rpc('admin_student_list', { p_campus: campus })).error)
  stage = 'suspension'
  good(await operator.c.rpc('admin_suspend_student', { p_campus: campus, p_user: student.id }))
  assert.equal(good(await access()).member, false)
  stage = 'rejection'
  const rejected = good(await make('unfound-' + run + '-reject@example.invalid', 'REJECT-' + run.slice(0, 8).toUpperCase()))
  good(await operator.c.rpc('admin_reject_access', { p_campus: campus, p_id: rejected }))
  assert.ok((await operator.c.rpc('admin_review_student', { p_campus: campus, p_request: rejected,
    p_status: 'verified', p_source: 'manual', p_attested: true })).error)
  console.log('Hosted review, duplicate, privilege, directory, approval, rejection and suspension checks passed.')
} catch { console.error('Hosted student verification failed at ' + stage + '.'); process.exitCode = 1 }
finally {
  try {
    await sql(`begin;
      delete from unfound_private.creator_attestations where campus_id='${campus}';
      delete from unfound_private.manual_invitations where campus_id='${campus}';
      delete from unfound_private.onboarding_audit where campus_id='${campus}';
      delete from unfound_private.access_requests where campus_id='${campus}';
      delete from unfound_private.student_registry where campus_id='${campus}';
      delete from unfound_private.campus_roles where campus_id='${campus}';
      delete from public.memberships where campus_id='${campus}';
      delete from public.campuses where id='${campus}' and is_test_fixture;
      delete from public.universities where id='${university}'; commit;`)
    for (const id of users) good(await admin.auth.admin.deleteUser(id))
    console.log('Fictional student verification fixtures removed.')
  } catch { console.error('Fixture cleanup requires reconciliation.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
