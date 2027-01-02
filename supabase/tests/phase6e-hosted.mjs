/* global document */
// Run through verify_phase6e.ps1. All mutations use unique, expiring lab-only identities.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const ref = 'zlscqmpfmkfrfjwqifsb', url = `https://${ref}.supabase.co`, origin = 'https://unfound-beta.pages.dev'
const lab = '10000000-0000-4000-8000-000000000003', home = '10000000-0000-4000-8000-000000000002'
const key = process.env.UNFOUND_TEST_PUBLISHABLE, secret = process.env.UNFOUND_TEST_SECRET
if (!key || !secret?.startsWith('sb_secret_')) throw new Error('Use the approved test wrapper.')
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(url, secret, opts), run = randomUUID(), execute = promisify(execFile)
delete process.env.UNFOUND_TEST_SECRET
delete process.env.UNFOUND_TEST_PUBLISHABLE
const emails = ['creator', 'finder', 'racer'].map(n => `unfound-location-${run}-${n}@example.invalid`)
const folder = await mkdtemp(join(tmpdir(), 'unfound-6e-')), file = join(folder, 'test.sql')
let browser, stage = 'setup'
function good(r) { if (r.error) throw new Error('Operation failed'); return r.data }
async function sql(statement, readOnly = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'), 'db', 'query',
    '--remote=' + ref, '--file', file, '--output-format', 'json', readOnly ? '--read-only' : '--yes'], { maxBuffer: 2_000_000 })
  return JSON.parse(stdout).rows
}
async function login(page, email, password) {
  await page.goto(origin + '/auth')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/explore', { timeout: 45000 })
}
async function fillDraft(page, title) {
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Story').fill('A fictional location workflow verification treasure.')
  await page.getByLabel('Field clue 1').fill('Look in the public test area.')
}
async function reviewPublish(page) {
  await page.getByRole('button', { name: 'Confirm Location' }).click()
  await page.getByRole('button', { name: 'Review Treasure' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Publish Treasure' }).click()
  await page.getByText('Treasure published.').waitFor({ timeout: 90000 })
  await page.getByRole('heading', { name: 'Attach this code to your treasure' }).waitFor()
  await page.getByRole('button', { name: 'Copy Code' }).click()
  await page.getByText('Code copied.').waitFor()
  return (await page.locator('.code-note').innerText()).replace(/[\s-]/g, '').toUpperCase()
}
try {
  const accounts = []
  for (const email of emails) {
    const password = randomBytes(30).toString('base64url') + 'aA1!'
    const user = good(await service.auth.admin.createUser({ email, password, email_confirm: true })).user
    const client = createClient(url, key, opts)
    good(await client.auth.signInWithPassword({ email, password }))
    accounts.push({ id: user.id, password, client })
  }
  const ids = accounts.map(a => `'${a.id}'`).join(',')
  await sql(`begin;
    insert into unfound_private.lab_test_identities(user_id,expires_at,explorer_only)
      select id,now()+interval '4 hours',id<>'${accounts[0].id}' from auth.users where id in (${ids});
    insert into unfound_private.owner_lab_access(user_id) select id from auth.users where id in (${ids});
    insert into public.memberships(user_id,campus_id,status,verified_at) select id,'${lab}','verified',now() from auth.users where id in (${ids}); commit;`)
  stage = 'lab isolation'
  for (const a of accounts) {
    assert.equal(good(await a.client.rpc('campus_access', { p_campus: lab })).member, true)
    assert.equal(good(await a.client.rpc('campus_access', { p_campus: home })).member, false)
    assert.equal(good(await a.client.rpc('campus_access', { p_campus: lab })).admin, false)
  }
  assert.equal(good(await accounts[0].client.rpc('campus_access', { p_campus: lab })).can_publish, true)
  assert.equal(good(await accounts[1].client.rpc('campus_access', { p_campus: lab })).can_publish, false)
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 390, height: 850 }, hasTouch: true,
    geolocation: { longitude: 0, latitude: 0, accuracy: 12 }, permissions: ['geolocation'], reducedMotion: 'reduce' })
  await context.grantPermissions(['geolocation', 'clipboard-write'], { origin })
  const finderContext = await browser.newContext({ viewport: { width: 390, height: 850 }, hasTouch: true, reducedMotion: 'reduce' })
  const page = await context.newPage(), finder = await finderContext.newPage()
  page.setDefaultTimeout(45000); finder.setDefaultTimeout(45000)
  await login(page, emails[0], accounts[0].password)
  stage = 'real campus access restriction'
  await page.goto(origin + '/profile')
  await page.getByText('Owner test lab · Isolated test environment').waitFor()
  await page.getByRole('button', { name: 'Return to campus' }).click()
  await page.getByRole('heading', { name: 'Verify campus membership' }).waitFor()
  const blocked = await accounts[0].client.rpc('publish_treasure_once', {
    p_campus: home, p_request: randomUUID(), p_data: { placement_type: 'indoor' },
  })
  assert.ok(blocked.error)
  await page.locator('select').selectOption(lab)
  await page.getByRole('button', { name: 'Select campus' }).click()
  await page.goto(origin + '/hide')
  await page.getByText('Publishing in the owner test lab').waitFor()
  stage = 'outdoor touch and preview'
  const outdoorTitle = 'Fictional outdoor ' + run.slice(0, 8), indoorTitle = 'Fictional indoor ' + run.slice(0, 8)
  await fillDraft(page, outdoorTitle)
  await page.getByLabel('Require creator confirmation of claims').check()
  const photo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300
    const x = c.getContext('2d'); x.fillStyle = '#bd4029'; x.fillRect(0, 0, 400, 300); return c.toDataURL('image/png').split(',')[1] })
  await page.locator('input[type=file]').setInputFiles({ name: 'fictional.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
  await page.getByAltText('Selected photograph preview').waitFor()
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.locator('[data-map-ready=true]').waitFor({ timeout: 60000 })
  const canvas = page.locator('.maplibregl-canvas'), box = await canvas.boundingBox()
  await canvas.tap({ position: { x: box.width / 2 + 30, y: box.height / 2 } })
  await page.getByText('Validated public search area ready for review.').waitFor()
  const devicePreview = page.waitForResponse(r => r.url().includes('/rpc/preview_treasure_zone') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Use My Location' }).click()
  const deviceResponse = await devicePreview
  assert.equal(deviceResponse.status(), 200)
  assert.equal(deviceResponse.request().postDataJSON().p_lon, 0)
  await page.getByText('Validated public search area ready for review.').waitFor()
  const testPreview = page.waitForResponse(r => r.url().includes('/rpc/preview_treasure_zone') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Use Test Location' }).click()
  const testResponse = await testPreview
  assert.equal(testResponse.request().postDataJSON().p_lon, .0002)
  await page.getByText('Validated public search area ready for review.').waitFor()
  await page.getByRole('slider').fill('45')
  await page.getByText('Validated public search area ready for review.').waitFor()
  stage = 'outdoor publication and image upload'
  const outdoorCode = await reviewPublish(page)
  assert.match(outdoorCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/)
  stage = 'unmapped indoor publication'
  await page.goto(origin + '/hide')
  await fillDraft(page, indoorTitle)
  await page.locator('input[type=file]').setInputFiles({ name: 'indoor.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
  await page.getByAltText('Selected photograph preview').waitFor()
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.getByRole('button', { name: 'Indoor', exact: true }).click()
  await page.getByLabel('Building name').fill('Fictional annex ' + run)
  await page.getByLabel('Floor', { exact: true }).selectOption('other')
  await page.getByLabel('Floor or level name').fill('Mezzanine')
  await page.getByLabel('Room or nearby landmark (optional)').fill('Public reading area')
  await page.getByLabel('Additional location description (optional)').fill('Beside the fictional noticeboard')
  const indoorCode = await reviewPublish(page)
  assert.match(indoorCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/)
  stage = 'known building publication'
  const knownTitle = 'Fictional mapped ' + run.slice(0, 8)
  await page.goto(origin + '/hide'); await fillDraft(page, knownTitle)
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.getByRole('button', { name: 'Indoor', exact: true }).click()
  await page.getByLabel('Building name').fill('Fictional Studio')
  await page.getByLabel('Floor', { exact: true }).selectOption('Floor 12')
  const knownCode = await reviewPublish(page)
  assert.match(knownCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/)
  stage = 'map and list visibility'
  const cards = good(await accounts[0].client.rpc('explore_treasures', { p_campus: lab }))
  const outdoor = cards.find(c => c.title === outdoorTitle), indoor = cards.find(c => c.title === indoorTitle)
  const known = cards.find(c => c.title === knownTitle)
  assert.ok(outdoor && indoor && known && known.building_lon != null && known.building_lat != null && outdoor.photo_id && indoor.photo_id)
  assert.equal(indoor.building_lon, null); assert.equal(indoor.floor_label, 'Mezzanine')
  for (const card of [outdoor, indoor]) for (const field of ['exact_point','point_lon','point_lat','discovery_code','room_hint']) assert.ok(!(field in card))
  // The public centre is offset from the known fictional test point.
  assert.ok(Math.hypot(outdoor.zone_lon - .0002, outdoor.zone_lat + .0002) * 111000 > 1)
  await page.getByRole('link', { name: 'Return to explore' }).click()
  await page.locator('[data-map-ready=true]').waitFor({ timeout: 60000 })
  await page.getByRole('button', { name: `Select ${knownTitle} building` }).waitFor()
  await page.getByRole('button', { name: `Select ${knownTitle} building` }).click()
  await page.getByText('Fictional Studio · Floor 12').waitFor()
  await page.locator('.indoor-link').waitFor()
  assert.equal(await page.locator('.mobile-count').innerText(), `${cards.length} active treasures`)
  await page.getByRole('link', { name: 'List', exact: true }).click()
  await page.getByRole('heading', { name: outdoorTitle }).waitFor(); await page.getByRole('heading', { name: indoorTitle }).waitFor()
  stage = 'second-account claims and archive'
  await login(finder, emails[1], accounts[1].password)
  stage = 'concurrent claims'
  const racing = await Promise.all(accounts.slice(1).map(a => a.client.rpc('claim_treasure', { p_treasure: known.id, p_code: knownCode })))
  assert.equal(racing.map(good).filter(r => r.ok).length, 1)
  stage = 'second-account claims and archive'
  for (const [title, code, card] of [[outdoorTitle, outdoorCode, outdoor], [indoorTitle, indoorCode, indoor]]) {
    await finder.goto(origin + '/explore/list')
    await finder.getByRole('heading', { name: title }).click()
    await finder.getByText('Look in the public test area.', { exact: false }).waitFor()
    if (card.id === indoor.id) await finder.getByText('Map position unavailable.', { exact: false }).waitFor()
    await finder.getByRole('link', { name: 'I found it' }).click()
    await finder.getByLabel('Discovery code').fill(code === 'ZZZZZZZZ' ? 'YYYYYYYY' : 'ZZZZZZZZ')
    await finder.getByRole('button', { name: 'Verify & claim' }).click()
    await finder.getByRole('alert').filter({ hasText: 'could not be verified' }).waitFor()
    await finder.getByLabel('Discovery code').fill(code.match(/.{1,8}/g).join(' - ').toLowerCase())
    await finder.getByRole('button', { name: 'Verify & claim' }).click()
    const pending = card.id === outdoor.id
    await finder.getByText(pending ? 'Awaiting confirmation' : 'Discovered and archived.').waitFor()
    const duplicate = good(await accounts[1].client.rpc('claim_treasure', { p_treasure: card.id, p_code: code }))
    assert.equal(duplicate.ok, false)
    await finder.getByRole('link', { name: 'View in Archive' }).click()
    await finder.getByText(title, { exact: true }).first().waitFor()
    if (pending) {
      await finder.getByText('Discovery awaiting confirmation', { exact: true }).waitFor()
      const claims = good(await accounts[0].client.rpc('pending_claims', { p_treasure: card.id }))
      assert.equal(claims.length, 1)
      const denied = await accounts[1].client.rpc('confirm_claim', { p_claim: claims[0].id, p_accept: true })
      assert.ok(denied.error)
      await page.goto(origin + '/my-treasures')
      const listing = page.locator('article').filter({ hasText: title })
      await listing.getByRole('button', { name: 'Review pending claims' }).click()
      await listing.getByRole('button', { name: 'Confirm', exact: true }).click()
      await listing.getByRole('button', { name: 'Confirm', exact: true }).waitFor({ state: 'detached' })
      await finder.goto(origin + '/archive?mine=1')
      await finder.getByText(title, { exact: true }).first().waitFor()
      const detail = good(await accounts[1].client.rpc('campus_treasure_detail', { p_campus: lab, p_id: card.id }))
      assert.equal(detail.state, 'claimed')
      assert.equal(detail.my_claim_status, 'confirmed')
    }
  }
  console.log('Hosted mobile lab publication, map/list, image, claim and archive checks passed.')
} catch (error) {
  const line = String(error?.stack ?? '').match(/phase6e-hosted\.mjs:(\d+):\d+/)?.[1] ?? '?'
  console.error(`Hosted verification failed at ${stage}, line ${line} (${error?.name ?? 'error'}).`)
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  try {
    const found = await sql(`select id from auth.users where email in (${emails.map(e => `'${e}'`).join(',')});`, true)
    if (found.length) {
      const ids = found.map(u => `'${u.id}'`).join(',')
      await sql(`begin;
        do $$ begin
          if exists(select 1 from public.treasures where creator_id in (${ids}) and campus_id<>'${lab}')
            or exists(select 1 from public.claims c join public.treasures t on t.id=c.treasure_id where t.creator_id in (${ids}) and c.finder_id not in (${ids}))
            or exists(select 1 from public.reports r join public.treasures t on t.id=r.treasure_id where t.creator_id in (${ids}) and r.reporter_id not in (${ids}))
            then raise exception 'Unexpected fixture references'; end if;
        end $$;
        delete from unfound_private.moderation_actions where report_id in (select r.id from public.reports r join public.treasures t on t.id=r.treasure_id where t.creator_id in (${ids}) and t.campus_id='${lab}');
        delete from public.reports where treasure_id in (select id from public.treasures where creator_id in (${ids}) and campus_id='${lab}');
        delete from public.claims where treasure_id in (select id from public.treasures where creator_id in (${ids}) and campus_id='${lab}');
        delete from public.treasures where creator_id in (${ids}) and campus_id='${lab}';
        delete from public.building_floors where building_id in (select id from public.buildings where campus_id='${lab}' and name='Fictional annex ${run}');
        delete from public.buildings where campus_id='${lab}' and name='Fictional annex ${run}'; commit;`)
      const images = await sql(`select id,bucket,object_key from unfound_private.image_uploads where owner_id in (${ids});`, true)
      for (const image of images) good(await service.storage.from(image.bucket).remove([image.object_key]))
      await sql(`begin; update public.profiles set avatar_asset_id=null where user_id in (${ids});
        delete from unfound_private.assets where owner_id in (${ids});
        delete from unfound_private.image_uploads where owner_id in (${ids}); commit;`)
      for (const user of found) good(await service.auth.admin.deleteUser(user.id))
    }
    console.log('Run-specific lab fixtures and images removed.')
  } catch { console.error('Fixture cleanup failed; operator reconciliation is required for this run.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
