// Run through verify_phase5a3.ps1. Never print tokens, passwords or Auth responses.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID, webcrypto, createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import { withGps, jpeg } from './image-fixture.mjs'

const ref = 'zlscqmpfmkfrfjwqifsb', url = 'https://' + ref + '.supabase.co'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Use the approved test wrapper.')
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, options), client = () => createClient(url, key, options)
const run = randomUUID(), campus = randomUUID(), other = randomUUID(), university = randomUUID()
const emails = ['admin', 'creator', 'other', 'new'].map(n => 'unfound-test-' + run + '-' + n + '@example.invalid')
const password = () => randomBytes(24).toString('base64url') + 'aA1!'
const folder = await mkdtemp(join(tmpdir(), 'unfound-access-test-')), file = join(folder, 'test.sql')
const execute = promisify(execFile), encoder = new TextEncoder()
const hash = s => createHash('sha256').update(s).digest('hex')
let stage = 'setup', browser, server, fixturesStarted = false
const uploaded = []
const fixtureUsers = []
function good(r) { if (r.error) throw new Error('Operation failed at ' + stage); return r.data }
function denied(r) { assert.ok(r.error, 'Expected denial at ' + stage) }
async function sql(statement, readOnly = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', file, '--output-format', 'json', readOnly ? '--read-only' : '--yes'], { maxBuffer: 2_000_000 })
  return JSON.parse(stdout).rows
}
async function api(action, body, headers = {}) {
  const r = await fetch(url + '/functions/v1/access-gateway/' + action, { method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
  return { status: r.status, data: await r.json() }
}
async function createUser(email) {
  const pass = password(), user = good(await service.auth.admin.createUser({ email, password: pass, email_confirm: true })).user
  fixtureUsers.push(user.id)
  const c = client(), session = good(await c.auth.signInWithPassword({ email, password: pass })).session
  return { id: user.id, c, session, pass }
}
async function guest(campusId, lon, lat) {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign','verify'])
  const pub = await webcrypto.subtle.exportKey('jwk', pair.publicKey)
  const r = await api('open', { campus: campusId, lon, lat, accuracy: 3, observed: new Date().toISOString(), public_key: pub })
  assert.equal(r.status, 200); assert.equal(r.data.eligibility, 'inside')
  return { token: r.data.token, key: pair.privateKey, pub }
}
async function headers(g, action, body) {
  const nonce = randomUUID(), time = String(Date.now()), message = [action,time,nonce,hash(JSON.stringify(body))].join('\n')
  const sig = await webcrypto.subtle.sign({ name:'ECDSA', hash:'SHA-256' }, g.key, encoder.encode(message))
  return { 'x-unfound-guest':g.token, 'x-guest-nonce':nonce, 'x-guest-time':time, 'x-guest-signature':Buffer.from(sig).toString('hex') }
}
async function request(g, action, body = {}) { return api(action, body, await headers(g, action, body)) }
async function imageUpload(user, bucket, bytes, requestId = randomUUID()) {
  for (let attempt=0; ; attempt++) {
    const response = await fetch(url + '/functions/v1/image-service/upload', { method:'POST',
      headers:{ apikey:key, authorization:'Bearer ' + user.session.access_token,
          'content-type':'application/octet-stream', 'x-image-kind':bucket, 'x-image-request':requestId }, body:bytes, signal:AbortSignal.timeout(45000) })
    if (![502,503,504,546].includes(response.status) || attempt === 2) return response
    await response.body?.cancel()
    await new Promise(resolve => setTimeout(resolve, 2000 * (attempt+1)))
  }
}
async function uploadImage(user, bucket) {
  const response = await imageUpload(user, bucket, withGps(jpeg))
  assert.equal(response.status,201, 'Image upload HTTP ' + response.status)
  const { id } = await response.json()
  uploaded.push({ id, bucket, key:user.id + '/' + id })
  return id
}
async function lookup() {
  return sql('select id,email from auth.users where email in (' + emails.map(e => "'" + e + "'").join(',') + ');', true)
}
async function browserJourney(treasure) {
  const env = { ...process.env, VITE_APP_MODE:'live', VITE_SUPABASE_URL:url,
    VITE_SUPABASE_PUBLISHABLE_KEY:key, VITE_UNFOUND_CAMPUS_ID:campus }
  delete env.UNFOUND_TEST_SECRET; delete env.UNFOUND_TEST_PUBLISHABLE
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host','127.0.0.1','--port','5174','--strictPort'],
    { env, stdio:['ignore','pipe','pipe'], windowsHide:true })
  let ready = false
  server.stdout.on('data', chunk => { if (chunk.toString().includes('Local:')) ready = true })
  server.stderr.resume()
  for (let n=0;n<60;n++) {
    if (server.exitCode !== null) throw new Error('Local test server unavailable')
    if (ready) break
    await new Promise(r => setTimeout(r,500))
  }
  if (!ready) throw new Error('Local test server timed out')
  browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ geolocation:{ longitude:0,latitude:0,accuracy:3 },
    permissions:['geolocation'], viewport:{ width:390,height:844 }, reducedMotion:'reduce' })
  const page = await context.newPage()
  stage = 'browser gate'
  await page.goto('http://127.0.0.1:5174/explore')
  await page.getByRole('link',{ name:'List',exact:true }).click()
  stage = 'browser list'
  await page.locator('.list-card').filter({ hasText:'Fictional third letter' }).waitFor({ timeout:30000 })
  stage = 'browser detail'
  await page.locator('.list-card').filter({ hasText:'Fictional third letter' }).click()
  await page.getByText('Field clues').waitFor()
  stage = 'browser claim'
  await page.getByRole('link',{ name:'I found it' }).click()
  await page.getByLabel('Discovery code').fill(treasure.discovery_code)
  await page.getByRole('button',{ name:'Verify & claim' }).click()
  stage = 'browser success'
  await page.getByRole('heading',{ name:'Discovery recorded.' }).waitFor({ timeout:30000 })
  await page.getByRole('link',{ name:'View guest history' }).click()
  await page.getByText('Fictional third letter',{ exact:true }).waitFor()
  await context.close()
}
try {
  // The legacy suite approves synthetic geography. Never run it against the
  // beta project after fixture isolation was installed.
  const isolation = await sql(`select exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='campuses' and column_name='is_test_fixture') as installed;`, true)
  if (isolation[0].installed) {
    stage = 'legacy suite disabled on beta; use verify_phase6a.ps1'
    throw new Error('Approved fictional geography is prohibited on the beta project.')
  }
  fixturesStarted = true
  const admin = await createUser(emails[0]), creator = await createUser(emails[1]), outsider = await createUser(emails[2])
  await sql(`begin;
    insert into public.universities(id,name) values('${university}','Fictional access test');
    insert into public.campuses(id,university_id,name,boundary,boundary_status,placement_policy_approved)
      values('${campus}','${university}','Fictional A',extensions.st_multi(extensions.st_geomfromtext('POLYGON((-0.01 -0.01,0.01 -0.01,0.01 0.01,-0.01 0.01,-0.01 -0.01))',4326)),'approved',true),
      ('${other}','${university}','Fictional B',extensions.st_multi(extensions.st_geomfromtext('POLYGON((9.99 9.99,10.01 9.99,10.01 10.01,9.99 10.01,9.99 9.99))',4326)),'approved',true);
    insert into unfound_private.approved_areas(campus_id,boundary,approved_at)
      select id,boundary,now() from public.campuses where id in ('${campus}','${other}');
    insert into public.memberships(user_id,campus_id,status,verified_at) values
      ('${admin.id}','${campus}','verified',now()),('${creator.id}','${campus}','verified',now()),
      ('${outsider.id}','${other}','verified',now());
    insert into unfound_private.campus_roles(user_id,campus_id,role) values('${admin.id}','${campus}','admin'); commit;`)
  stage = 'eligibility and authorization'
  const fix = { campus, lon:0, lat:0, accuracy:3, observed:new Date().toISOString(),
    public_key:(await webcrypto.subtle.exportKey('jwk',(await webcrypto.subtle.generateKey({ name:'ECDSA',namedCurve:'P-256' },false,['sign','verify'])).publicKey)) }
  assert.equal((await api('open', { ...fix, lon:1 })).data.eligibility, 'outside')
  assert.equal((await api('open', { ...fix, accuracy:500 })).data.eligibility, 'uncertain')
  assert.equal((await api('open', { ...fix, observed:'2000-01-01T00:00:00Z' })).data.eligibility, 'uncertain')
  assert.equal((await api('open', { ...fix, campus:'10000000-0000-4000-8000-000000000002' })).data.eligibility, 'uncertain')
  assert.equal((await api('list', {})).status, 403)
  denied(await client().rpc('guest_operation', { p_action:'list', p_hash:'0'.repeat(64), p_network:'0'.repeat(64), p_data:{} }))
  const signupEmail = 'unfound-test-' + run + '-signup@example.invalid'
  emails.push(signupEmail)
  denied(await client().auth.signUp({ email:signupEmail, password:password() }))
  const anonymous = await client().auth.signInAnonymously()
  if (anonymous.data.user) {
    good(await service.auth.admin.deleteUser(anonymous.data.user.id))
    throw new Error('Anonymous signup unexpectedly enabled')
  }
  denied(anonymous)
  const a = await guest(campus,0,0), b = await guest(campus,0,0), cross = await guest(other,10,10)
  stage = 'proof of possession and replay'
  const signed = await headers(a,'list',{})
  assert.equal((await api('list',{},signed)).status, 200)
  assert.equal((await api('list',{},signed)).status, 403)
  assert.equal((await request({ ...b, token:a.token },'list')).status, 403)
  assert.equal((await api('list',{}, { 'x-unfound-guest':a.token })).status, 403)
  assert.equal((await api('issue',{ campus, request:randomUUID() },{ authorization:'Bearer ' + a.token })).status, 401)
  const rotating = await guest(campus,0,0)
  const renewal = { campus,lon:0,lat:0,accuracy:3,observed:new Date().toISOString(),public_key:rotating.pub }
  const renewalHeaders = await headers(rotating,'open',renewal)
  const rotations = await Promise.all([api('open',renewal,renewalHeaders),api('open',renewal,renewalHeaders)])
  assert.equal(rotations.filter(r => r.status === 200 && r.data.token).length,1)
  assert.equal((await request(rotating,'list')).status,403)
  const draft = { title:'Fictional letter', description:'A fictional test letter for discovery.', category:'Letters',
    difficulty:'Easy', placement_type:'outdoor', zone_lon:0, zone_lat:0, point_lon:0.00005, point_lat:0, radius:30,
    clues:['Look near the public path.'], expires_at:new Date(Date.now()+86400000).toISOString(), safe_placement_confirmed:true }
  stage = 'claims and private projections'
  stage = 'publish fixtures'
  for (const bytes of [Buffer.from('not an image'), Buffer.alloc(200001)]) {
    const invalid = await imageUpload(creator, 'treasure-photos', bytes)
    assert.ok(invalid.status >= 400 && invalid.status < 500, 'Invalid image returned HTTP ' + invalid.status)
  }
    const imageRequest = randomUUID(), imageBytes = withGps(jpeg)
    const firstUpload = await imageUpload(creator,'treasure-photos',imageBytes,imageRequest)
    assert.equal(firstUpload.status,201)
    const { id:photo } = await firstUpload.json()
    uploaded.push({ id:photo, bucket:'treasure-photos', key:creator.id + '/' + photo })
    const replay = await imageUpload(creator,'treasure-photos',imageBytes,imageRequest)
    assert.equal(replay.status,200)
    assert.equal((await replay.json()).id,photo)
    assert.equal((await imageUpload(creator,'treasure-photos',Buffer.concat([imageBytes,Buffer.from([0])]),imageRequest)).status,409)
  const proof = await uploadImage(creator,'discovery-proofs')
  const first = good(await creator.c.rpc('publish_treasure', { p_campus:campus,p_data:{ ...draft,photo_id:photo } }))
  const second = good(await creator.c.rpc('publish_treasure', { p_campus:campus,p_data:{ ...draft, requires_confirmation:true } }))
  stage = 'guest projections'
  const listing = await request(a,'list')
  assert.equal(listing.status,200); assert.ok(listing.data.cards.some(c => c.id === first.id))
  assert.ok(!JSON.stringify(listing.data).includes('exact_point'))
  assert.ok(!JSON.stringify(listing.data).includes('verifier'))
  stage = 'private image access'
  const image = await request(a,'image',{ id:first.id })
  assert.equal(image.status,200)
  const delivered = await fetch(image.data.url)
  assert.equal(delivered.status,200)
  assert.ok(!Buffer.from(await delivered.arrayBuffer()).includes(Buffer.from('Exif\0\0')))
  assert.equal((await request(cross,'image',{ id:first.id })).status,403)
  assert.equal((await request(a,'image',{ id:proof })).status,403)
  denied(await client().storage.from('treasure-photos').download(uploaded[0].key))
  denied(await client().storage.from('discovery-proofs').download(uploaded[1].key))
  stage = 'cross-campus access'
  assert.equal((await request(cross,'detail',{ id:first.id })).status,403)
  assert.equal((await request(cross,'image',{ id:first.id })).status,403)
  assert.equal((await request(a,'publish',{ ...draft })).status,404)
  denied(await outsider.c.rpc('publish_treasure',{ p_campus:campus,p_data:draft }))
  stage = 'concurrent claims'
  const race = await Promise.all([request(a,'claim',{ id:first.id,code:first.discovery_code }),request(b,'claim',{ id:first.id,code:first.discovery_code })])
  assert.equal(race.filter(r => r.status === 200 && r.data.ok).length,1)
  assert.notEqual((await request(a,'claim',{ id:first.id,code:first.discovery_code })).status,200)
  stage = 'creator confirmation'
  const pending = await request(a,'claim',{ id:second.id,code:second.discovery_code })
  assert.equal(pending.data.status,'pending')
  good(await creator.c.rpc('confirm_claim',{ p_claim:pending.data.claim_id,p_accept:true }))
  stage = 'report and limits'
  assert.equal((await request(a,'report',{ id:first.id,reason:'safety',details:'Fictional test' })).status,403)
  const third = good(await creator.c.rpc('publish_treasure',{ p_campus:campus,p_data:{ ...draft, title:'Fictional third letter' } }))
  assert.equal((await request(a,'report',{ id:third.id,reason:'safety',details:'Fictional test' })).status,200)
  // Seed only this fictional identity near its limit to avoid consuming a shared network quota.
  await sql(`insert into unfound_private.guest_windows(scope,digest,window_start,attempts)
    select 'claim:guest',guest_id::text,to_timestamp(floor(extract(epoch from now())/3600)*3600),19
    from unfound_private.guest_sessions where token_hash='${hash(a.token)}'
    on conflict(scope,digest,window_start) do update set attempts=19;`)
  assert.equal((await request(a,'claim',{ id:third.id,code:'0'.repeat(32) })).status,403)
  assert.equal((await request(a,'claim',{ id:third.id,code:'0'.repeat(32) })).status,429)
  stage = 'registration-free browser journey'
  await browserJourney(third)
  stage = 'manual invitation'
  const rejected = good(await admin.c.rpc('admin_create_invitation',{ p_campus:campus,p_name:'Fictional Rejected',
    p_email:'unfound-test-' + run + '-rejected@example.invalid',p_student:'REJECT-' + run.slice(0,8) }))
  good(await admin.c.rpc('admin_reject_access',{ p_campus:campus,p_id:rejected }))
  denied(await admin.c.rpc('admin_issue_manual_invitation',{ p_campus:campus,p_request:rejected,p_user:null,p_hash:'0'.repeat(64) }))
  // The public endpoint targets the provisional campus. Move only this random,
  // fictional request to the isolated test campus before approving it.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(url + '/functions/v1/onboarding/request', { method:'POST',
      headers:{ apikey:key, 'content-type':'application/json' },
      body:JSON.stringify({ name:'Fictional New', email:emails[3], student:'TEST-' + run.slice(0,8) }) })
    assert.equal(response.status,202)
  }
  const moved = await sql(`with moved as (
    update unfound_private.access_requests set campus_id='${campus}' where email='${emails[3]}' returning id
  ), audit as (update unfound_private.onboarding_audit set campus_id='${campus}'
    where request_id in (select id from moved) returning id) select id from moved;`)
  assert.equal(moved.length,1)
  const rid = moved[0].id
  const pendingRequest = good(await admin.c.rpc('admin_access_requests', { p_campus:campus })).find(r => r.id === rid)
  assert.equal(pendingRequest.status,'pending')
  denied(await admin.c.rpc('admin_create_invitation',{ p_campus:campus,p_name:'Fictional New',
    p_email:emails[3],p_student:'TEST-' + run.slice(0,8) }))
  const legacy = await fetch(url + '/functions/v1/onboarding/invite',{ method:'POST', headers:{ apikey:key,
    authorization:'Bearer ' + admin.session.access_token,'content-type':'application/json' }, body:JSON.stringify({ campus,id:rid }) })
  assert.equal(legacy.status,404)
  const auth = { authorization:'Bearer ' + admin.session.access_token }
  let issue = await api('issue',{ campus,request:rid },auth)
  assert.equal(issue.status,200)
  const approvedRequest = good(await admin.c.rpc('admin_access_requests', { p_campus:campus })).find(r => r.id === rid)
  assert.equal(approvedRequest.status,'approved')
  stage = 'issuer revocation'
  await sql(`delete from unfound_private.campus_roles where user_id='${admin.id}' and campus_id='${campus}';`)
  try { assert.equal((await api('redeem',{ token:issue.data.token,password:password() })).status,403) }
  finally { await sql(`insert into unfound_private.campus_roles(user_id,campus_id,role) values('${admin.id}','${campus}','admin');`) }
  stage = 'revoke invitation'
  good(await admin.c.rpc('admin_revoke_manual_invitation',{ p_campus:campus,p_id:issue.data.id }))
  assert.equal((await api('redeem',{ token:issue.data.token,password:password() })).status,403)
  issue = await api('issue',{ campus,request:rid },auth); assert.equal(issue.status,200)
  stage = 'expire invitation'
  await sql(`update unfound_private.manual_invitations set expires_at=now()-interval '1 minute' where id='${issue.data.id}';`)
  assert.equal((await api('redeem',{ token:issue.data.token,password:password() })).status,403)
  issue = await api('issue',{ campus,request:rid },auth); assert.equal(issue.status,200)
  const pass = password()
  stage = 'redeem invitation'
  const activation = await browser.newPage()
  await activation.goto('http://127.0.0.1:5174/auth/activate#token=' + issue.data.token)
  await activation.getByLabel('New password').fill(pass)
  await activation.getByLabel('Confirm password').fill(pass)
  await activation.getByRole('button',{ name:'Activate account' }).click()
  await activation.getByRole('heading',{ name:'Account ready.' }).waitFor({ timeout:30000 })
  assert.equal(new URL(activation.url()).hash,'')
  await activation.close()
  assert.equal((await api('redeem',{ token:issue.data.token,password:pass })).status,403)
  stage = 'creator sign in'
  const fresh = client(), login = good(await fresh.auth.signInWithPassword({ email:emails[3],password:pass }))
  assert.equal(good(await fresh.rpc('campus_access',{ p_campus:campus })).member,true)
  assert.equal(good(await fresh.rpc('campus_access',{ p_campus:other })).member,false)
  denied(await fresh.rpc('admin_manual_invitations',{ p_campus:campus }))
  stage = 'recovery'
  const recovery = await api('issue',{ campus,user:login.user.id },auth); assert.equal(recovery.status,200)
  const next = password()
  assert.equal((await api('redeem',{ token:recovery.data.token,password:next })).status,200)
  denied(await fresh.auth.refreshSession({ refresh_token:login.session.refresh_token }))
  denied(await client().auth.signInWithPassword({ email:emails[3],password:pass }))
  const recovered = client()
  good(await recovered.auth.signInWithPassword({ email:emails[3],password:next }))
  stage = 'suspended existing session'
    denied(await admin.c.rpc('admin_suspend_student', { p_campus: campus, p_user: admin.id }))
    assert.equal(good(await admin.c.rpc('campus_access', { p_campus: campus })).admin, true)
  good(await admin.c.rpc('admin_suspend_student',{ p_campus:campus,p_user:login.user.id }))
  assert.equal(good(await recovered.rpc('campus_access',{ p_campus:campus })).member,false)
  denied(await recovered.rpc('publish_treasure',{ p_campus:campus,p_data:draft }))
  stage = 'legacy invitation isolation'
  const legacyEmail = 'unfound-test-' + run + '-legacy@example.invalid'
  emails.push(legacyEmail)
  const link = good(await service.auth.admin.generateLink({ type:'invite',email:legacyEmail }))
  const legacyClient = client()
  good(await legacyClient.auth.verifyOtp({ type:'invite',token_hash:link.properties.hashed_token }))
  assert.equal(good(await legacyClient.rpc('campus_access',{ p_campus:campus })).member,false)
  stage = 'expiration and cleanup'
  await sql(`update unfound_private.guest_sessions set expires_at=now()-interval '2 hours' where token_hash='${hash(a.token)}';`)
  assert.equal((await request(a,'list')).status,403)
  // Roll back the global cleanup function after verifying it against the fixture claims.
  await sql(`begin;
    update unfound_private.guest_identities set valid_until=now()-interval '2 days'
      where id=(select guest_id from unfound_private.guest_sessions where token_hash='${hash(a.token)}');
    select public.prune_guest_access();
    do $$ begin
      if (select count(*) from public.claims where treasure_id in ('${first.id}','${second.id}') and guest_id is not null) <> 2
        then raise exception 'Fixture claims were not preserved'; end if;
    end $$; rollback;`)
  const preserved = await sql(`select count(*)::integer as n from public.claims where treasure_id in ('${first.id}','${second.id}') and guest_id is not null;`,true)
  assert.equal(preserved[0].n,2)
  const audited = await sql(`select count(distinct event)::integer as n from unfound_private.onboarding_audit
    where campus_id='${campus}' and event in ('manual_issued','manual_revoked','manual_started','manual_redeemed');`,true)
  assert.equal(audited[0].n,4)
  console.log('Hosted Phase 5A.3 security checks passed.')
} catch (error) {
  const detail = String(error?.message ?? '').split('\n')[0].replace(/[0-9a-f]{64}/gi, '[redacted]').slice(0, 240)
  const line = String(error?.stack ?? '').match(/phase5a3-hosted\.mjs:(\d+):\d+/)?.[1] ?? '?'
  console.error('Hosted check failed at ' + stage + ' line ' + line + ' (' + (error?.name ?? 'error') + '): ' + detail)
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {}); server?.kill()
  if (fixturesStarted) try {
    // Include reservations from interrupted uploads for these exact fictional users.
    if (fixtureUsers.length) {
      const reservations = await sql(`select id,bucket,object_key as key from unfound_private.image_uploads
        where owner_id in (${fixtureUsers.map(id => "'" + id + "'").join(',')});`,true)
      for (const r of reservations) if (!uploaded.some(a => a.id === r.id)) uploaded.push(r)
    }
    for (const bucket of ['treasure-photos','discovery-proofs']) {
      const keys = uploaded.filter(a => a.bucket === bucket).map(a => a.key)
      if (keys.length) good(await service.storage.from(bucket).remove(keys))
    }
    await sql(`begin;
      delete from unfound_private.creator_attestations where campus_id='${campus}';
      delete from unfound_private.manual_invitations where campus_id='${campus}';
      delete from unfound_private.onboarding_audit where campus_id in ('${campus}','${other}')
        or request_id in (select id from unfound_private.access_requests where email in (${emails.map(e => "'" + e + "'").join(',')}));
      delete from unfound_private.access_requests where campus_id in ('${campus}','${other}') or email in (${emails.map(e => "'" + e + "'").join(',')});
      delete from unfound_private.guest_windows where
        (scope in ('claim:guest','report:guest') and digest in (select id::text from unfound_private.guest_identities where campus_id in ('${campus}','${other}')))
        or (scope in ('claim:treasure','report:treasure') and digest in (select id::text from public.treasures where campus_id in ('${campus}','${other}')));
      delete from public.reports where treasure_id in (select id from public.treasures where campus_id in ('${campus}','${other}'));
      delete from public.claims where treasure_id in (select id from public.treasures where campus_id in ('${campus}','${other}'));
      delete from unfound_private.publication_requests where treasure_id in (select id from public.treasures where campus_id in ('${campus}','${other}'));
      delete from public.treasures where campus_id in ('${campus}','${other}');
      delete from unfound_private.assets where id in (${uploaded.map(a => "'" + a.id + "'").join(',') || "'00000000-0000-0000-0000-000000000000'"});
      delete from unfound_private.image_uploads where id in (${uploaded.map(a => "'" + a.id + "'").join(',') || "'00000000-0000-0000-0000-000000000000'"});
      delete from unfound_private.guest_sessions where guest_id in (select id from unfound_private.guest_identities where campus_id in ('${campus}','${other}'));
      delete from unfound_private.guest_identities where campus_id in ('${campus}','${other}');
      delete from unfound_private.student_registry where campus_id in ('${campus}','${other}');
      delete from unfound_private.campus_roles where campus_id in ('${campus}','${other}');
      delete from public.memberships where campus_id in ('${campus}','${other}');
      delete from unfound_private.approved_areas where campus_id in ('${campus}','${other}');
      delete from public.campuses where id in ('${campus}','${other}');
      delete from public.universities where id='${university}'; commit;`)
    for (const u of await lookup()) {
      assert.ok(emails.includes(u.email), 'Unexpected fixture')
      good(await service.auth.admin.deleteUser(u.id))
    }
    console.log('Fictional access fixtures removed.')
  } catch { console.error('Fixture cleanup failed. Reconcile the isolated test run.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
