/* global process, Buffer, setTimeout, localStorage, URL, document */
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'

const project = 'zlscqmpfmkfrfjwqifsb'
const home = '10000000-0000-4000-8000-000000000002'
const lab = '10000000-0000-4000-8000-000000000003'
const admin = '91000000-0000-4000-8000-000000000001'
const student = '91000000-0000-4000-8000-000000000002'
const treasure = '92000000-0000-4000-8000-000000000001'
const image = '93000000-0000-4000-8000-000000000001'
const labHall = '30000000-0000-4000-8000-000000000003'
const newBuilding = '30000000-0000-4000-8000-000000000009'
const code = '0123456789abcdef0123456789abcdef'
let server

test.beforeAll(async () => {
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1',
    '--port', '4194', '--strictPort', '--config', 'tests/browser/owner-lab.vite.config.mjs'],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, VITE_APP_MODE: 'live', VITE_SUPABASE_URL: `https://${project}.supabase.co`,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test_only' } })
  let ready = false
  server.stdout.on('data', c => { if (c.toString().includes('Local:')) ready = true })
  server.stderr.resume()
  for (let n = 0; n < 60 && !ready; n++) {
    if (server.exitCode !== null) throw new Error('Owner lab test server failed')
    await new Promise(r => setTimeout(r, 500))
  }
  if (!ready) throw new Error('Owner lab test server timed out')
})
test.afterAll(async () => {
  if (server && server.exitCode === null) { server.kill(); await once(server, 'exit') }
})

async function mockAccount(context, user, state) {
  const email = user === admin ? 'admin@example.invalid' : 'student@example.invalid'
  const account = { id: user, email, aud: 'authenticated', role: 'authenticated',
    app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' }
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = [Buffer.from('{"alg":"HS256"}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: user, exp: expires, role: 'authenticated' })).toString('base64url'),
    'local-test-signature'].join('.')
  await context.addInitScript(({ key, session }) => localStorage.setItem(key, JSON.stringify(session)), {
    key: `sb-${project}-auth-token`, session: { access_token: token, refresh_token: 'local-test-refresh',
      token_type: 'bearer', expires_at: expires, expires_in: 3600, user: account },
  })
  await context.route(`https://${project}.supabase.co/**`, async route => {
    const request = route.request(), path = new URL(request.url()).pathname, action = path.split('/').at(-1)
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*' }
    if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return }
    const body = path.includes('/rpc/') ? request.postDataJSON() : null
    const card = state.card && { ...state.card, is_owner: user === admin,
      claimed_by_me: user === student && state.claimed }
    let json = []
    if (path.endsWith('/profiles')) json = [{ user_id: user, display_name: user === admin ? 'Test Admin' : 'Test Student', avatar_asset_id: null }]
    else if (path.endsWith('/memberships')) json = (state.explorerOnly && user === student ? [lab] : [home, ...(state.allowed[user] ? [lab] : [])])
      .map(campus_id => ({ user_id: user, campus_id, status: 'verified', expires_at: null }))
    else if (action === 'available_campuses') json = (state.explorerOnly && user === student ? [lab] : [home, ...(state.allowed[user] ? [lab] : [])])
      .map(id => ({ id, name: id === lab ? 'Owner test lab' : 'KL University', university_name: 'Fictional' }))
    else if (action === 'campus_access') json = { member: true, admin: user === admin,
      can_publish: (body.p_campus === lab || !!state.homePublish) && !(state.explorerOnly && user === student), status: 'verified',
      publish_reason: body.p_campus === home && !state.homePublish ? 'campus_pending' : 'allowed' }
    else if (action === 'enter_owner_lab') { state.enterCalls = (state.enterCalls ?? 0) + 1; state.allowed[admin] = true; json = lab }
    else if (action === 'set_owner_lab_participant') { state.allowed[student] = body.p_enabled; json = null }
    else if (action === 'owner_lab_inventory') json = card ? [{ id: treasure, title: card.title, state: card.state }] : []
    else if (path.endsWith('/buildings')) json = new URL(request.url()).searchParams.get('campus_id') === 'eq.' + home
      ? (state.approvedBuilding ? [{ id: newBuilding, name: state.approvedBuilding }] : [])
      : [{ id: labHall, name: 'Fictional Lab Hall' }]
    else if (path.endsWith('/building_floors')) json = [{ id: '40000000-0000-4000-8000-000000000003', building_id: labHall, label: 'Ground' },
      ...(state.approvedBuilding ? [{ id: '40000000-0000-4000-8000-000000000009', building_id: newBuilding, label: 'Mezzanine' }] : [])]
    else if (action === 'create_owner_lab_building') {
      expect(body.p_lon).toBeDefined(); expect(body.p_lat).toBeDefined()
      state.createdBuilding = body.p_name; json = newBuilding
    }
    else if (action === 'preview_treasure_zone') {
      state.previewCount = (state.previewCount ?? 0) + 1
      json = { id: '94000000-0000-4000-8000-000000000001', lon: body.p_lon + .0001, lat: body.p_lat, radius: body.p_radius }
    }
    else if (action === 'request_indoor_place') json = 'pending'
    else if (action === 'campus_stats') json = { created: state.card && user === admin ? 1 : 0, discovered: state.claimed && user === student ? 1 : 0 }
    else if (action === 'explore_treasures') json = card && card.state === 'active' ? [card] : []
    else if (action === 'campus_treasure_detail') json = card || null
    else if (action === 'campus_collection_page') json = card && (body.p_scope === 'mine' ? state.claimed && user === student : true) ? [card] : []
    else if (action === 'publish_treasure_once') {
      state.card = { id: treasure, title: body.p_data.title, description: body.p_data.description,
        category: body.p_data.category, difficulty: body.p_data.difficulty, state: 'active',
        expires_at: body.p_data.expires_at, placement_type: body.p_data.placement_type, zone_lon: .0001,
        zone_lat: 0, radius: 30, building_id: body.p_data.building_id ?? null, floor_id: body.p_data.floor_id ?? null,
        building_name: body.p_data.building_name ?? null, floor_label: body.p_data.floor_label ?? null,
        indoor_area: body.p_data.indoor_area ?? null, indoor_description: body.p_data.indoor_description ?? null,
        building_lon: body.p_data.building_name === 'Fictional Lab Hall' ? 0 : null,
        building_lat: body.p_data.building_name === 'Fictional Lab Hall' ? .0005 : null,
        photo_id: image, creator_name: 'Test Admin', clues: body.p_data.clues }
      json = { id: treasure, discovery_code: code }
    } else if (action === 'claim_treasure') {
      state.lastCode = body.p_code
      if (body.p_code !== code.toUpperCase() || state.claimed) json = { ok: false, error: 'claim_unavailable' }
      else {
        state.claimed = true; state.card.state = 'claimed'
        json = { ok: true, claim_id: treasure, status: 'confirmed' }
      }
    } else if (path.endsWith('/image-service/upload')) json = { id: image, width: 400, height: 300, bytes: 1000 }
    else if (path.endsWith('/access-gateway/issue-lab')) {
      state.invitedEmail = request.postDataJSON().email
      json = { id: treasure, token: 'a'.repeat(64), expires_at: '2099-01-01T00:00:00Z' }
    }
    else if (path.endsWith('/image-service/access')) json = { url: '/artworks/placeholder.svg', expiresIn: 60 }
    await route.fulfill({ status: 200, headers, json })
  })
}

test('administrator creates a private lab invitation and explorer cannot publish', async ({ browser }) => {
  const state = { allowed: { [student]: true }, card: null, claimed: false, explorerOnly: true }
  const creator = await browser.newContext(), explorer = await browser.newContext()
  try {
    await mockAccount(creator, admin, state); await mockAccount(explorer, student, state)
    const a = await creator.newPage(), b = await explorer.newPage()
    await a.goto('http://127.0.0.1:4194/profile', { waitUntil: 'domcontentloaded' })
    await a.getByLabel('New test account email').fill('explorer@example.invalid')
    await a.getByRole('button', { name: 'Create test invitation' }).click()
    await expect(a.getByLabel('Private activation link')).toHaveValue(/\/auth\/activate#token=a{64}$/)
    expect(state.invitedEmail).toBe('explorer@example.invalid')
    await b.goto('http://127.0.0.1:4194/explore', { waitUntil: 'domcontentloaded' })
    await expect(b.getByText('Owner test lab · Isolated test environment')).toBeVisible()
    await expect(b.getByRole('link', { name: 'Hide', exact: true })).toHaveCount(0)
    await b.goto('http://127.0.0.1:4194/hide', { waitUntil: 'domcontentloaded' })
    await expect(b.getByText('This test account has explorer access only.')).toBeVisible()
  } finally { await creator.close(); await explorer.close() }
})

for (const width of [390, 1440]) {
  test(`owner lab publication and second-account claim at ${width}px`, async ({ browser }) => {
    test.setTimeout(120000)
    const state = { allowed: {}, card: null, claimed: false }
    const creator = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce', hasTouch: width < 600 })
    const finder = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
    try {
      await mockAccount(creator, admin, state); await mockAccount(finder, student, state)
      const page = await creator.newPage(), other = await finder.newPage()
      page.setDefaultTimeout(45000); other.setDefaultTimeout(45000)
      await page.goto('http://127.0.0.1:4194/profile', { waitUntil: 'domcontentloaded' })
      await page.getByLabel('Verified participant email').fill('student@example.invalid')
      await page.getByRole('button', { name: 'Authorize participant' }).click()
      await page.getByRole('button', { name: 'Confirm', exact: true }).click()
      await expect(page.getByText('Test participant authorized.')).toBeVisible()
      await page.getByRole('button', { name: 'Open test lab' }).click()
      await expect(page.getByText('Owner test lab').first()).toBeVisible()
      await page.getByRole('link', { name: 'Hide', exact: true }).first().click()
      await expect(page.getByRole('status').filter({ hasText: 'Isolated test environment' })).toBeVisible()
      const photo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300
        c.getContext('2d').fillRect(0, 0, 400, 300); return c.toDataURL('image/png').split(',')[1] })
      await page.locator('input[type=file]').setInputFiles({ name: 'fictional.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
      await expect(page.getByAltText('Selected photograph preview')).toBeVisible()
      await page.getByLabel('Title', { exact: true }).fill('Fictional lab letter')
      await page.getByLabel('Story').fill('A fictional letter for an authorized test participant.')
      await page.getByLabel('Field clue 1').fill('Look near the fictional path.')
      await page.getByRole('button', { name: 'Continue to location' }).click()
      const canvas = page.locator('.maplibregl-canvas')
      await expect(canvas).toBeVisible({ timeout: 30000 })
      await expect(page.locator('[data-map-ready=true]')).toBeVisible({ timeout: 30000 })
      const box = await canvas.boundingBox()
      const position = { x: box.width / 2, y: box.height / 2 }
      if (width < 600) await canvas.tap({ position }); else await canvas.click({ position })
      await expect(page.getByText('Validated public search area ready for review.')).toBeVisible()
      await page.getByRole('slider').fill('45')
      await expect(page.getByText('Validated public search area ready for review.')).toBeVisible()
      if (process.env.UNFOUND_CAPTURE_7A && width === 390) await capture(page, 'outdoor')
      await page.getByRole('button', { name: 'Confirm Location' }).click()
      await page.getByRole('button', { name: 'Review Treasure' }).click()
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Publish Treasure' }).click()
      await expect(page.getByText('Treasure published.')).toBeVisible()
      await expect(page.locator('.code-note')).toHaveText(code.match(/.{1,8}/g).join(' '))
      await expect(page.getByRole('button', { name: 'Copy Code' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'View Treasure' })).toBeVisible()
      if (process.env.UNFOUND_CAPTURE_6E && width === 390) {
        await mkdir('docs/screenshots/phase6e', { recursive: true })
        await page.screenshot({ path: 'docs/screenshots/phase6e/publication.png', fullPage: true })
      }
      await creator.close()
      await other.goto('http://127.0.0.1:4194/profile', { waitUntil: 'domcontentloaded' })
      await other.getByRole('button', { name: 'Open test lab' }).click()
      await other.getByRole('link', { name: 'List', exact: true }).click()
      await other.getByRole('heading', { name: 'Fictional lab letter' }).click()
      await expect(other).toHaveURL(/\/treasures\//, { timeout: 20000 })
      await expect(other.getByRole('link', { name: 'I found it' })).toBeVisible({ timeout: 20000 })
      await other.getByRole('link', { name: 'I found it' }).click()
      if (process.env.UNFOUND_CAPTURE_6E && width === 390) {
        await other.screenshot({ path: 'docs/screenshots/phase6e/claim.png', fullPage: true })
      }
      await other.getByLabel('Discovery code').fill('0'.repeat(32))
      await other.getByRole('button', { name: 'Verify & claim' }).click()
      await expect(other.getByRole('alert')).toBeVisible()
      await other.getByLabel('Discovery code').fill(code.match(/.{1,8}/g).join(' - ').toLowerCase())
      await other.getByRole('button', { name: 'Verify & claim' }).click()
      await expect(other.getByText('Discovered and archived.')).toBeVisible()
      expect(state.lastCode).toBe(code.toUpperCase())
      await other.getByRole('link', { name: 'View in Archive' }).click()
      await expect(other.getByText('Fictional lab letter')).toBeVisible()
      expect(state.claimed).toBe(true)
    } finally { await creator.close(); await finder.close() }
  })
}

test('lab accepts unmapped indoor text and lists it without inventing a marker', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 850 }, hasTouch: true })
  const state = { allowed: { [admin]: true }, card: null, claimed: false }
  try {
    await mockAccount(context, admin, state)
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4194/profile')
    await page.getByRole('button', { name: 'Open test lab' }).click()
    await page.getByRole('link', { name: 'Hide', exact: true }).first().click()
    await page.getByLabel('Title', { exact: true }).fill('Fictional indoor study')
    await page.getByLabel('Story').fill('A fictional study in the test building.')
    await page.getByLabel('Field clue 1').fill('Look in the public hall.')
    await page.getByRole('button', { name: 'Continue to location' }).click()
    await page.getByRole('button', { name: 'Indoor', exact: true }).click()
    await page.getByLabel('Building name').fill('Fictional Annex')
    await page.getByLabel('Floor', { exact: true }).selectOption('other')
    await page.getByLabel('Floor or level name').fill('Mezzanine')
    await page.getByLabel('Room or nearby landmark (optional)').fill('Public reading area')
    await page.getByLabel('Additional location description (optional)').fill('Beside the noticeboard')
    await page.getByLabel('Additional location description (optional)').blur()
    if (process.env.UNFOUND_CAPTURE_7A) await capture(page, 'indoor')
    await page.getByRole('button', { name: 'Confirm Location' }).click()
    await page.getByRole('button', { name: 'Review Treasure' }).click()
    await expect(page.getByText('Fictional Annex · Mezzanine')).toBeVisible()
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Publish Treasure' }).click()
    await expect(page.getByText('Treasure published.')).toBeVisible()
    await page.getByRole('link', { name: 'Return to explore' }).click()
    await expect(page.getByText('1 indoor treasure lacks a verified map position')).toBeVisible()
    await page.getByRole('link', { name: 'List', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Fictional indoor study' })).toBeVisible()
  } finally { await context.close() }
})

test('authorized creators can switch modes and retain the lab after refresh', async ({ browser }) => {
  const context = await browser.newContext()
  const state = { allowed: { [student]: true }, card: null, claimed: false }
  try {
    await mockAccount(context, student, state)
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4194/hide')
    await page.getByRole('button', { name: 'Open owner test lab' }).click()
    await expect(page.getByText('Owner test lab · Isolated test environment')).toBeVisible()
    expect(state.enterCalls ?? 0).toBe(0)
    await page.reload()
    await expect(page.getByText('Owner test lab · Isolated test environment')).toBeVisible()
    await page.getByRole('button', { name: 'Return to real campus' }).click()
    await expect(page.getByText('KL University · Real campus mode')).toBeVisible()
  } finally { await context.close() }
})

test('real campus lock explains preview and restores a manual draft', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 850 } })
  const state = { allowed: {}, card: null, claimed: false }
  try {
    await mockAccount(context, student, state)
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4194/hide')
    await expect(page.getByText('KL University · Real campus mode')).toBeVisible()
    await expect(page.getByText('Campus geography and placement policy are awaiting approval.', { exact: false })).toBeVisible()
    await page.getByLabel('Title', { exact: true }).fill('Fictional pending draft')
    await page.getByLabel('Story').fill('A fictional story to preserve during review.')
    await page.getByLabel('Field clue 1').fill('Look in the public hall.')
    await page.getByRole('button', { name: 'Continue to location' }).click()
    await expect(page.getByRole('button', { name: 'Confirm Location' })).toBeDisabled()
    await page.getByRole('button', { name: 'Indoor', exact: true }).click()
    await page.getByLabel('Building name').fill('Fictional pending annex')
    await page.getByLabel('Floor', { exact: true }).selectOption('other')
    await page.getByLabel('Floor or level name').fill('Mezzanine')
    await expect(page.getByText('Preview only.', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Request placement approval' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Save indoor draft on this device' }).click()
    await expect(page.getByText('Draft saved on this device for 7 days.')).toBeVisible()
    state.homePublish = true
    await page.goto('http://127.0.0.1:4194/hide')
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Fictional pending draft')
    await page.getByRole('button', { name: 'Continue to location' }).click()
    await expect(page.getByLabel('Building name')).toHaveValue('Fictional pending annex')
    await expect(page.getByLabel('Floor or level name')).toHaveValue('Mezzanine')
    await expect(page.getByRole('button', { name: 'Confirm Location' })).toBeEnabled()
  } finally { await context.close() }
})

async function capture(page, kind) {
  await mkdir("docs/screenshots/phase7a", { recursive: true })
  await page.screenshot({ path: "docs/screenshots/phase7a/" + kind + ".png", fullPage: true })
}

test('late outdoor validation cannot confirm a changed radius', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 850 } })
  try {
    await mockAccount(context, admin, { allowed: { [admin]: true } })
    let release
    const slow = new Promise(resolve => { release = resolve })
    await context.route('**/rpc/preview_treasure_zone', async route => {
      if (route.request().method() !== 'POST') return route.fallback()
      const { p_radius: radius } = route.request().postDataJSON()
      if (radius !== 85) await slow
      await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: radius === 85
        ? { error: 'outside_approved_area' } : { id: treasure, lon: 0, lat: 0, radius } })
    })
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4194/hide')
    await page.getByRole('button', { name: 'Open owner test lab' }).click()
    await page.getByLabel('Title', { exact: true }).fill('Fictional slow preview')
    await page.getByLabel('Story').fill('A delayed response in the fictional lab.')
    await page.getByLabel('Field clue 1').fill('Public path')
    await page.getByRole('button', { name: 'Continue to location' }).click()
    const started = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/preview_treasure_zone'))
    await page.getByRole('button', { name: 'Use Test Location' }).click()
    await started
    const confirm = page.getByRole('button', { name: 'Confirm Location' })
    await expect(confirm).toBeDisabled()
    await page.getByRole('slider').fill('85')
    await expect(page.locator('.action-reason')).toContainText('outside an approved placement area')
    const finished = page.waitForResponse(r => r.url().endsWith('/preview_treasure_zone'))
    release()
    await finished
    await expect(confirm).toBeDisabled()
    await expect(page.locator('.action-reason')).toContainText('outside an approved placement area')
  } finally { await context.close() }
})
