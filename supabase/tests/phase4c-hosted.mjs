// Local browser verification using disposable fictional identities and a campus.
// Run through verify_phase4c.ps1. No email is sent and no credentials are written.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { demoCenters } from '../../src/geo/campus.ts'
import { destination } from '../../src/geo/geometry.ts'
import { jpeg } from './image-fixture.mjs'

const ref = 'zlscqmpfmkfrfjwqifsb', url = 'https://' + ref + '.supabase.co'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret) throw new Error('Run through the approved development test wrapper')
delete process.env.UNFOUND_TEST_SECRET
delete process.env.UNFOUND_TEST_PUBLISHABLE
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const operator = createClient(url, secret, options)
const userClient = () => createClient(url, key, options)
const run = randomUUID(), university = randomUUID(), campus = randomUUID(), otherCampus = randomUUID()
const building = randomUUID(), floor = randomUUID()
const users = [], execute = promisify(execFile)
const folder = await mkdtemp(join(tmpdir(), 'unfound-phase4c-')), sqlFile = join(folder, 'fixture.sql')
let stage = 'initialization', count = 0, server, browser, diagnosticPage
const imageResponses = []
function check(value, label) { assert.ok(value, label); count++ }
function good(result) { if (result.error) throw new Error('Backend operation failed'); return result.data }
async function sql(statement) {
  await writeFile(sqlFile, statement)
  const env = { ...process.env }
  await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', sqlFile, '--output-format', 'json', '--yes'], { env, maxBuffer: 2_000_000 })
}
async function invite() {
  const email = 'unfound-' + randomUUID() + '@example.invalid'
  const link = good(await operator.auth.admin.generateLink({ type: 'invite', email }))
  users.push(link.user.id)
  return { id: link.user.id, email, token: link.properties.hashed_token, password: randomBytes(32).toString('base64url') + 'aA1!' }
}
async function activate(user) {
  const client = userClient()
  good(await client.auth.verifyOtp({ type: 'invite', token_hash: user.token }))
  good(await client.auth.updateUser({ password: user.password }))
  good(await client.auth.signOut({ scope: 'local' }))
}
async function login(page, user) {
  await page.goto('/auth')
  await page.getByLabel('Email', { exact: true }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/explore')
}
async function expectVisible(locator) { await locator.waitFor({ state: 'visible', timeout: 30000 }); count++ }
const image = { name: 'fictional.jpg', mimeType: 'image/jpeg', buffer: jpeg }
const artwork = { name: 'artwork.jpg', mimeType: 'image/jpeg', buffer: await readFile('public/artworks/terracotta.jpg') }
try {
  stage = 'isolated fixture'
  const a = await invite(), b = await invite(), pending = await invite(), admin = await invite(), outsider = await invite()
  for (const user of [b, pending, admin, outsider]) await activate(user)
  const [lon, lat] = demoCenters[0]
  const envelope = 'extensions.st_multi(extensions.st_makeenvelope(' + (lon - .002) + ',' + (lat - .002) + ',' +
    (lon + .002) + ',' + (lat + .002) + ',4326))'
  const area = 'extensions.st_multi(extensions.st_makeenvelope(' + (lon - .001) + ',' + (lat - .001) + ',' +
    (lon + .001) + ',' + (lat + .001) + ',4326))'
  await sql("begin; insert into public.universities(id,name) values ('" + university + "','Fictional " + run + "'); " +
    "insert into public.campuses(id,university_id,name,boundary,boundary_status,placement_policy_approved) values " +
    "('" + campus + "','" + university + "','Fictional Test Campus'," + envelope + ",'approved',true)," +
    "('" + otherCampus + "','" + university + "','Fictional Other Campus',null,'provisional',false); " +
    "insert into unfound_private.approved_areas(campus_id,boundary,approved_at) values ('" + campus + "'," + area + ",now()); " +
    "insert into public.buildings(id,campus_id,name,approved) values ('" + building + "','" + campus + "','Fictional Hall',true); " +
    "insert into public.building_floors(id,building_id,label,approved) values ('" + floor + "','" + building + "','Ground',true); " +
    "insert into public.memberships(user_id,campus_id,status,verified_at) values " +
    [a, b, admin].map(u => "('" + u.id + "','" + campus + "','verified',now())").join(',') + ',' +
    "('" + pending.id + "','" + campus + "','pending',null),('" + outsider.id + "','" + otherCampus + "','verified',now()); " +
    "insert into unfound_private.campus_roles(user_id,campus_id,role) values ('" + admin.id + "','" + campus + "','admin'); commit;")
  process.env.VITE_APP_MODE = 'live'
  process.env.VITE_SUPABASE_URL = url
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = key
  server = await createServer({ server: { host: '127.0.0.1', port: 5173, strictPort: true }, logLevel: 'error' })
  await server.listen()
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = async () => {
    const result = await browser.newContext({ baseURL: 'http://127.0.0.1:5173', viewport: { width: 390, height: 900 } })
    result.on('response', response => {
      if (new URL(response.url()).pathname.endsWith('/image-service/access')) imageResponses.push(response.status())
    })
    result.on('requestfailed', request => {
      if (new URL(request.url()).pathname.endsWith('/image-service/access')) imageResponses.push('failed')
    })
    return result
  }
  const ca = await context(), pa = await ca.newPage()
  diagnosticPage = pa
  stage = 'invitation acceptance'
  await pa.goto('/auth/callback?type=invite&token_hash=' + encodeURIComponent(a.token))
  stage = 'invitation password form'
  await pa.getByLabel('New password').fill(a.password)
  await pa.getByLabel('Confirm password').fill(a.password)
  await pa.getByRole('button', { name: 'Save password' }).click()
  stage = 'invitation session navigation'
  await pa.waitForURL('**/explore')
  check(!pa.url().includes('token_hash'), 'Callback URL cleared')
  stage = 'session restoration'
  await pa.reload()
  await expectVisible(pa.locator('.campus-label').getByText('Fictional Test Campus'))
  check(!pa.url().includes('/auth'), 'Session restored')

  stage = 'unverified and cross-campus access'
  const cp = await context(), pp = await cp.newPage()
  await pp.goto('/explore')
  await pp.waitForURL('**/auth')
  await pp.getByLabel('Email', { exact: true }).fill(pending.email)
  await pp.getByLabel('Password', { exact: true }).fill(pending.password)
  await pp.getByRole('button', { name: 'Sign in', exact: true }).click()
  await pp.waitForURL('**/membership')
  await expectVisible(pp.getByText('Your request is awaiting administrator approval.'))
  const co = await context(), po = await co.newPage()
  await login(po, outsider)
  const outsiderApi = userClient()
  good(await outsiderApi.auth.signInWithPassword({ email: outsider.email, password: outsider.password }))
  check(good(await outsiderApi.rpc('explore_treasures', { p_campus: campus })).length === 0, 'Cross-campus listing denied')
  check(!!(await outsiderApi.rpc('admin_set_membership', { p_campus: campus, p_user: outsider.id, p_status: 'verified' })).error, 'Privilege escalation denied')

  stage = 'publication and trusted photo'
  await pa.goto('/hide')
  await pa.locator('input[type=file]').setInputFiles(artwork)
  await expectVisible(pa.getByAltText('Selected photograph preview'))
  await pa.getByLabel('Title', { exact: true }).fill('Fictional Field Letter')
  await pa.getByLabel('Story').fill('A fictional letter for an isolated integration test.')
  await pa.getByLabel('Field clue 1').fill('Look near the public path.')
  await pa.getByRole('button', { name: 'Continue to location' }).click()
  await expectVisible(pa.locator('[data-map-ready=true]'))
  const canvas = pa.locator('.maplibregl-canvas'), box = await canvas.boundingBox()
  check(!!box, 'Map canvas available')
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
  await pa.getByRole('button', { name: 'Private hiding point' }).click()
  await canvas.click({ position: { x: box.width / 2 + 12, y: box.height / 2 } })
  await pa.getByRole('button', { name: 'Review & publish' }).click()
  await pa.getByRole('checkbox').check()
  await pa.getByRole('button', { name: 'Publish treasure' }).click()
  await expectVisible(pa.locator('.code-note'))
  const code = (await pa.locator('.code-note').innerText()).trim()
  check(/^[A-F0-9]{32}$/.test(code), 'Creator receives code')
  await pa.getByRole('link', { name: 'Return to explore' }).click()
  await expectVisible(pa.getByRole('button', { name: 'Select Fictional Field Letter search zone' }))
  await expect.poll(() => pa.locator('.hero-art').getAttribute('src'), { timeout: 30000 }).toMatch(/^https:/)
  await pa.locator('.hero-art').evaluate(image => image.decode())
  await pa.screenshot({ path: 'docs/screenshots/phase4c-mobile.png' })
  await pa.setViewportSize({ width: 1440, height: 900 })
  await expectVisible(pa.locator('[data-map-ready=true]'))
  await pa.screenshot({ path: 'docs/screenshots/phase4c-desktop.png' })
  const cb = await context(), pb = await cb.newPage()
  diagnosticPage = pb
  stage = 'second student login'
  await login(pb, b)
  stage = 'live listing selection'
  await pb.getByRole('link', { name: 'List', exact: true }).click()
  await pb.locator('.list-card').filter({ hasText: 'Fictional Field Letter' }).click()
  stage = 'authorized photograph'
  await expectVisible(pb.getByRole('heading', { name: 'Fictional Field Letter' }))
  await expectVisible(pb.getByAltText('Fictional Field Letter'))
  await expect.poll(() => pb.getByAltText('Fictional Field Letter').getAttribute('src'), { timeout: 30000 }).toMatch(/^https:/)
  const photo = await pb.getByAltText('Fictional Field Letter').getAttribute('src')
  check(!!photo && photo.includes('/storage/v1/'), 'Authorized signed photo')
  const response = await fetch(photo)
  check(response.ok, 'Signed image delivery')
  const bytes = Buffer.from(await response.arrayBuffer())
  check(!bytes.includes(Buffer.from('Exif\0\0')), 'Metadata removed')
  stage = 'report and moderation'
  await pb.getByRole('button', { name: 'Report', exact: true }).click()
  await pb.getByLabel('Details (optional)').fill('Fictional safety review')
  await pb.getByRole('button', { name: 'Submit report' }).click()
  await expectVisible(pb.getByText('Report submitted for review.'))
  const cm = await context(), pm = await cm.newPage()
  await login(pm, admin)
  await pm.goto('/moderation')
  await expectVisible(pm.getByText('Fictional safety review'))
  await pm.getByRole('button', { name: 'Dismiss' }).click()
  await expectVisible(pm.getByText('No pending items.'))
  stage = 'claim and archive'
  await pb.getByRole('button', { name: 'Close' }).click()
  await pb.getByRole('link', { name: 'I found it' }).click()
  await pb.getByLabel('Discovery code').fill('0'.repeat(32))
  await pb.getByRole('button', { name: 'Verify & claim' }).click()
  await expectVisible(pb.getByText('Unable to claim. Check the code and availability.'))
  await pb.getByLabel('Discovery code').fill(code)
  await pb.locator('input[type=file]').setInputFiles(image)
  await expectVisible(pb.getByAltText('Selected photograph preview'))
  await pb.getByRole('button', { name: 'Verify & claim' }).click()
  await expectVisible(pb.getByText('Discovered and archived.'))
  await pb.getByRole('link', { name: 'View in Archive' }).click()
  await expectVisible(pb.getByRole('heading', { name: 'Fictional Field Letter' }))
  const bApi = userClient()
  good(await bApi.auth.signInWithPassword({ email: b.email, password: b.password }))
  const cards = good(await bApi.rpc('campus_collection', { p_campus: campus }))
  const claimed = cards.find(c => c.title === 'Fictional Field Letter')
  check(claimed?.state === 'claimed', 'Claim updates listing')
  check(good(await bApi.rpc('claim_treasure', { p_treasure: claimed.id, p_code: code })).ok === false, 'Duplicate claim denied')
  const outsideCards = good(await outsiderApi.rpc('campus_collection', { p_campus: campus }))
  check(outsideCards.length === 0, 'Cross-campus archive denied')
  stage = 'publication retry and listing removal'
  const aApi = userClient()
  good(await aApi.auth.signInWithPassword({ email: a.email, password: a.password }))
  const request = randomUUID(), point = destination(demoCenters[0], 5, 90)
  const data = { title: 'Fictional Retry Study', description: 'A fictional test study for moderation.', category: 'Print',
    difficulty: 'Easy', anonymous: true, expires_at: new Date(Date.now() + 86400000).toISOString(),
    safe_placement_confirmed: true, clues: ['Look near a public path.'], placement_type: 'outdoor',
    zone_lon: lon, zone_lat: lat, point_lon: point[0], point_lat: point[1], radius: 30 }
  const first = good(await aApi.rpc('publish_treasure_once', { p_campus: campus, p_request: request, p_data: data }))
  const retry = good(await aApi.rpc('publish_treasure_once', { p_campus: campus, p_request: request, p_data: data }))
  check(first.id === retry.id && first.discovery_code !== retry.discovery_code, 'Retry returns one listing and rotates code')
  check(good(await bApi.rpc('claim_treasure', { p_treasure: first.id, p_code: first.discovery_code })).ok === false, 'Old code rejected')
  await pb.goto('/treasures/' + first.id)
  await expectVisible(pb.getByRole('heading', { name: 'Fictional Retry Study' }))
  await pb.getByRole('button', { name: 'Report', exact: true }).click()
  await pb.getByRole('button', { name: 'Submit report' }).click()
  await expectVisible(pb.getByText('Report submitted for review.'))
  await pm.goto('/moderation')
  await expectVisible(pm.getByRole('button', { name: 'Remove listing' }))
  await pm.getByRole('button', { name: 'Remove listing' }).click()
  await expectVisible(pm.getByText('No pending items.'))
  check(!good(await bApi.rpc('explore_treasures', { p_campus: campus })).some(c => c.id === first.id), 'Removed listing excluded')
  stage = 'indoor publication and creator confirmation'
  diagnosticPage = pa
  await pa.goto('/hide')
  await pa.getByLabel('Title', { exact: true }).fill('Fictional Confirmation Study')
  await pa.getByLabel('Story').fill('A fictional indoor study for a confirmation test.')
  await pa.getByLabel('Field clue 1').fill('Look near the public entrance.')
  await pa.getByLabel('Require creator confirmation of claims').check()
  await pa.getByRole('button', { name: 'Continue to location' }).click()
  stage = 'indoor location selection'
  await pa.getByRole('button', { name: 'Indoor', exact: true }).click()
  await pa.getByLabel(/Building/).selectOption({ label: 'Fictional Hall' })
  await pa.getByRole('button', { name: 'Review & publish' }).click()
  stage = 'indoor publication'
  await pa.getByRole('checkbox').check()
  await pa.getByRole('button', { name: 'Publish treasure' }).click()
  await expectVisible(pa.locator('.code-note'))
  const indoorCode = (await pa.locator('.code-note').innerText()).trim()
  const indoor = good(await bApi.rpc('explore_treasures', { p_campus: campus })).find(c => c.title === 'Fictional Confirmation Study')
  check(!!indoor, 'Indoor listing visible to campus')
  stage = 'pending claim'
  diagnosticPage = pb
  await pb.goto('/claim/' + indoor.id)
  await pb.getByLabel('Discovery code').fill(indoorCode)
  await pb.getByRole('button', { name: 'Verify & claim' }).click()
  await expectVisible(pb.getByText('Awaiting confirmation'))
  await pb.getByRole('link', { name: 'View in Archive' }).click()
  stage = 'pending archive'
  await expectVisible(pb.getByText('Awaiting creator confirmation'))
  stage = 'creator confirmation'
  diagnosticPage = pa
  await pa.goto('/my-treasures')
  const ownCard = pa.locator('.management-card').filter({ hasText: 'Fictional Confirmation Study' })
  await ownCard.getByRole('button', { name: 'Review pending claims' }).click()
  await ownCard.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect.poll(async () => good(await bApi.rpc('explore_treasures', { p_campus: campus })).some(c => c.id === indoor.id),
    { timeout: 30000 }).toBe(false)
  count++
  stage = 'profile update'
  await pb.goto('/profile')
  await pb.getByLabel('Display name').fill('Fictional Finder')
  await pb.locator('input[type=file]').setInputFiles(image)
  await expectVisible(pb.getByAltText('Selected photograph preview'))
  await pb.getByRole('button', { name: 'Save profile' }).click()
  await expectVisible(pb.getByText('Profile saved.'))
  stage = 'network failure'
  let blocked = 0
  await cb.route('**/*', route => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/explore_treasures')) {
      blocked++; return route.abort()
    }
    return route.continue()
  })
  await pb.goto('/explore')
  await expectVisible(pb.getByText('Campus data unavailable'))
  check(blocked > 0, 'Explore request interrupted')
  await cb.unroute('**/*')
  stage = 'network recovery'
  await pb.getByRole('button', { name: 'Retry' }).click()
  await expectVisible(pb.locator('.campus-label').getByText('Fictional Test Campus'))
  for (const width of [360, 390, 768, 1440]) {
    await pb.setViewportSize({ width, height: 900 })
    await expectVisible(pb.locator(width >= 900 ? '.header-campus' : '.campus-label').filter({ hasText: 'Fictional Test Campus' }))
    check(await pb.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), 'No horizontal overflow')
  }
  stage = 'password recovery callback'
  diagnosticPage = pp
  const recovery = good(await operator.auth.admin.generateLink({ type: 'recovery', email: pending.email }))
  await pp.goto('/auth/callback?type=recovery&token_hash=' + encodeURIComponent(recovery.properties.hashed_token))
  await expectVisible(pp.getByText('Set your password'))
  stage = 'password recovery completion'
  const recoveredPassword = randomBytes(32).toString('base64url') + 'aA1!'
  await pp.getByLabel('New password').fill(recoveredPassword)
  await pp.getByLabel('Confirm password').fill(recoveredPassword)
  await pp.getByRole('button', { name: 'Save password' }).click()
  await pp.waitForURL('**/membership')
  check(!pp.url().includes('token_hash'), 'Recovery URL cleared')
  console.log('Phase 4C hosted browser checks passed: ' + count + ' assertions.')
} catch (error) {
  const category = /strict mode violation/i.test(error?.message) ? 'strict locator' :
    /poll|expect\(/i.test(error?.message) ? 'assertion' : error?.name ?? 'error'
  console.error('Phase 4C hosted browser check failed at ' + stage + ' (' + category + ').')
  console.error('Image access response statuses: ' + JSON.stringify(imageResponses.slice(-12)))
  if (diagnosticPage && !diagnosticPage.isClosed()) {
    const path = new URL(diagnosticPage.url()).pathname
    const alerts = await diagnosticPage.getByRole('alert').allTextContents().catch(() => [])
    const statuses = await diagnosticPage.getByRole('status').allTextContents().catch(() => [])
    const headings = await diagnosticPage.getByRole('heading', { level: 1 }).allTextContents().catch(() => [])
    console.error('Browser path: ' + path + '; alerts: ' + alerts.join(' | ').slice(0, 300) +
      '; status: ' + statuses.join(' | ').slice(0, 200) + '; headings: ' + headings.join(' | ').slice(0, 200))
  }
  process.exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  if (server) await server.close().catch(() => {})
  try {
    const ids = users.map(id => "'" + id + "'").join(',')
    if (ids) {
      // Only the random fixture IDs are eligible for cleanup.
      // Query only this run's object keys through the operator connection.
      const queryFile = join(folder, 'objects.sql')
      await writeFile(queryFile, "select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket,'key',object_key)), '[]'::jsonb) as objects from unfound_private.image_uploads where owner_id in (" + ids + ');')
      const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
        '--remote=' + ref, '--file', queryFile, '--output-format', 'json', '--read-only'], { env: { ...process.env }, maxBuffer: 2_000_000 })
      for (const item of JSON.parse(stdout).rows[0].objects) {
        assert.ok(['treasure-photos', 'discovery-proofs', 'avatars'].includes(item.bucket), 'Unexpected bucket')
        good(await operator.storage.from(item.bucket).remove([item.key]))
      }
      await unlink(queryFile)
      await sql("begin; delete from unfound_private.moderation_actions where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        "delete from public.reports where treasure_id in (select id from public.treasures where campus_id in ('" + campus + "','" + otherCampus + "')); " +
        "delete from public.claims where treasure_id in (select id from public.treasures where campus_id in ('" + campus + "','" + otherCampus + "')); " +
        "delete from public.treasures where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        'update public.profiles set avatar_asset_id=null where user_id in (' + ids + '); ' +
        'delete from unfound_private.assets where owner_id in (' + ids + '); delete from unfound_private.image_uploads where owner_id in (' + ids + '); ' +
        'delete from unfound_private.rate_windows where user_id in (' + ids + '); ' +
        "delete from unfound_private.campus_roles where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        "delete from unfound_private.approved_areas where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        "delete from public.building_floors where building_id in (select id from public.buildings where campus_id in ('" + campus + "','" + otherCampus + "')); " +
        "delete from public.buildings where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        "delete from public.memberships where campus_id in ('" + campus + "','" + otherCampus + "'); " +
        "delete from public.campuses where id in ('" + campus + "','" + otherCampus + "') and university_id='" + university + "'; " +
        "delete from public.universities where id='" + university + "' and name='Fictional " + run + "'; commit;")
      for (const id of users) good(await operator.auth.admin.deleteUser(id))
    }
    await unlink(sqlFile).catch(() => {})
    await rmdir(folder)
  } catch {
    console.error('Fictional fixture cleanup failed. An operator must reconcile this test run.')
    process.exitCode = 1
  }
}
