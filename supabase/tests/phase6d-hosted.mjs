// Run only through verify_phase6d.ps1. Fixtures are unique, lab-only and removed afterward.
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
const email = `unfound-6d-${run}@example.invalid`, name = `Fictional 6D ${run}`
const folder = await mkdtemp(join(tmpdir(), 'unfound-6d-')), file = join(folder, 'test.sql')
let browser, stage = 'setup'
function good(r) { if (r.error) throw new Error('Operation failed'); return r.data }
async function sql(statement, readOnly = false) {
  await writeFile(file, statement, { mode: 0o600 })
  const { stdout } = await execute(process.execPath, [resolve('node_modules/supabase/dist/supabase.js'),
    'db', 'query', '--remote=' + ref, '--file', file, '--output-format', 'json', readOnly ? '--read-only' : '--yes'],
  { maxBuffer: 2_000_000 })
  return JSON.parse(stdout).rows
}
try {
  const password = randomBytes(30).toString('base64url') + 'aA1!'
  const user = good(await service.auth.admin.createUser({ email, password, email_confirm: true })).user
  await sql(`begin;
    insert into unfound_private.lab_test_identities values('${user.id}',now()+interval '1 hour');
    insert into unfound_private.owner_lab_access(user_id) values('${user.id}');
    insert into public.memberships(user_id,campus_id,status,verified_at) values('${user.id}','${lab}','verified',now());
    insert into unfound_private.campus_roles(user_id,campus_id,role) values('${user.id}','${lab}','admin');
    commit;`)
  const client = createClient(url, key, opts)
  good(await client.auth.signInWithPassword({ email, password }))
  assert.equal(good(await client.rpc('campus_access', { p_campus: home })).member, false)
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 390, height: 850 }, hasTouch: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  stage = 'login'
  await page.goto(origin + '/auth')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/explore')
  stage = 'building creation'
  await page.getByRole('link', { name: 'Hide', exact: true }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Fictional 6D indoor ' + run.slice(0, 8))
  await page.getByLabel('Story').fill('A fictional story for an isolated location test.')
  await page.getByLabel('Field clue 1').fill('Look in the public test hall.')
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.getByRole('button', { name: 'Indoor', exact: true }).click()
  const selector = page.getByRole('combobox', { name: 'Building' })
  await selector.fill('No matching 6D building')
  await page.getByRole('option', { name: 'Other Building' }).click()
  await page.getByLabel('Building name').fill(name)
  await page.getByRole('button', { name: 'Place a new fictional building' }).click()
  await page.locator('[data-map-ready=true]').waitFor({ timeout: 60000 })
  const canvas = page.locator('.maplibregl-canvas'), box = await canvas.boundingBox()
  await canvas.tap({ position: { x: box.width / 2, y: box.height / 2 } })
  await page.getByRole('button', { name: 'Create test building' }).click()
  await expectValue(selector, name)
  const building = good(await client.from('buildings').select('id,name').eq('campus_id', lab)).find(b => b.name === name)
  assert.ok(building)
  const floors = good(await client.from('building_floors').select('id,label').eq('building_id', building.id))
  assert.equal(floors.length, 13)
  stage = 'indoor publication and map'
  await page.getByLabel('Floor', { exact: true }).selectOption(floors.find(f => f.label === 'Floor 12').id)
  await page.getByLabel('Permitted room (optional)').fill('Public reading area')
  await page.getByRole('button', { name: 'Confirm Location' }).click()
  await page.getByRole('button', { name: 'Review Treasure' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Publish Treasure' }).click()
  await page.getByText('Treasure published.').waitFor()
  await page.getByRole('link', { name: 'Return to explore' }).click()
  const title = 'Fictional 6D indoor ' + run.slice(0, 8)
  await page.getByRole('button', { name: `Select ${title} building` }).click()
  await page.getByText(name + ' · Floor 12').waitFor()
  const cards = good(await client.rpc('explore_treasures', { p_campus: lab }))
  const card = cards.find(c => c.title === title)
  assert.ok(card && card.building_lon != null && card.building_lat != null)
  assert.ok(!('exact_point' in card) && !('discovery_code' in card))
  console.log('Hosted lab-only building creation, floor, publication and marker checks passed.')
} catch (error) {
  console.error(`Hosted 6D verification failed at ${stage} (${error?.name ?? 'error'}).`)
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  try {
    const users = await sql(`select id from auth.users where email='${email}';`, true)
    if (users.length) {
      const id = users[0].id
      await sql(`begin;
        do $$ begin
          if exists(select 1 from public.treasures where creator_id='${id}' and campus_id<>'${lab}')
            or exists(select 1 from public.treasures t join public.buildings b on b.id=t.building_id
              where b.campus_id='${lab}' and b.name='${name}' and t.creator_id<>'${id}')
            or exists(select 1 from public.claims c join public.treasures t on t.id=c.treasure_id
              where t.creator_id='${id}' and c.finder_id<>'${id}')
            then raise exception 'Unexpected fixture references'; end if;
        end $$;
        delete from public.treasures where creator_id='${id}' and campus_id='${lab}';
        delete from public.building_floors where building_id in
          (select id from public.buildings where campus_id='${lab}' and name='${name}');
        delete from public.buildings where campus_id='${lab}' and name='${name}';
        commit;`)
      good(await service.auth.admin.deleteUser(id))
    }
    console.log('Run-specific 6D fixtures removed.')
  } catch { console.error('6D fixture cleanup failed; operator reconciliation required.'); process.exitCode = 1 }
  await unlink(file).catch(() => {}); await rmdir(folder).catch(() => {})
}
async function expectValue(locator, value) {
  await locator.waitFor()
  for (let i = 0; i < 100; i++) {
    if (await locator.inputValue() === value) return
    await new Promise(r => setTimeout(r, 200))
  }
  assert.fail('New building was not selected')
}
