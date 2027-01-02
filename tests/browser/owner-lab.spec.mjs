/* global process, Buffer, setTimeout, localStorage, URL, document */
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { once } from 'node:events'

const project = 'zlscqmpfmkfrfjwqifsb'
const home = '10000000-0000-4000-8000-000000000002'
const lab = '10000000-0000-4000-8000-000000000003'
const admin = '91000000-0000-4000-8000-000000000001'
const student = '91000000-0000-4000-8000-000000000002'
const treasure = '92000000-0000-4000-8000-000000000001'
const image = '93000000-0000-4000-8000-000000000001'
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
    else if (path.endsWith('/memberships')) json = [home, ...(state.allowed[user] ? [lab] : [])]
      .map(campus_id => ({ user_id: user, campus_id, status: 'verified', expires_at: null }))
    else if (action === 'available_campuses') json = [home, ...(state.allowed[user] ? [lab] : [])]
      .map(id => ({ id, name: id === lab ? 'Owner test lab' : 'Campus', university_name: 'Fictional' }))
    else if (action === 'campus_access') json = { member: true, admin: user === admin,
      can_publish: body.p_campus === lab, status: 'verified' }
    else if (action === 'enter_owner_lab') { state.allowed[admin] = true; json = lab }
    else if (action === 'set_owner_lab_participant') { state.allowed[student] = body.p_enabled; json = null }
    else if (action === 'owner_lab_inventory') json = card ? [{ id: treasure, title: card.title, state: card.state }] : []
    else if (action === 'campus_stats') json = { created: state.card && user === admin ? 1 : 0, discovered: state.claimed && user === student ? 1 : 0 }
    else if (action === 'explore_treasures') json = card && card.state === 'active' ? [card] : []
    else if (action === 'campus_treasure_detail') json = card || null
    else if (action === 'campus_collection_page') json = card && (body.p_scope === 'mine' ? state.claimed && user === student : true) ? [card] : []
    else if (action === 'publish_treasure_once') {
      state.card = { id: treasure, title: body.p_data.title, description: body.p_data.description,
        category: body.p_data.category, difficulty: body.p_data.difficulty, state: 'active',
        expires_at: body.p_data.expires_at, placement_type: 'outdoor', zone_lon: body.p_data.zone_lon,
        zone_lat: body.p_data.zone_lat, radius: body.p_data.radius, building_id: null, floor_id: null,
        photo_id: image, creator_name: 'Test Admin', clues: body.p_data.clues }
      json = { id: treasure, discovery_code: code }
    } else if (action === 'claim_treasure') {
      state.claimed = true; state.card.state = 'claimed'
      json = { ok: true, claim_id: treasure, status: 'confirmed' }
    } else if (path.endsWith('/image-service/upload')) json = { id: image, width: 400, height: 300, bytes: 1000 }
    else if (path.endsWith('/image-service/access')) json = { url: '/artworks/placeholder.svg', expiresIn: 60 }
    await route.fulfill({ status: 200, headers, json })
  })
}

for (const width of [390, 1440]) {
  test(`owner lab publication and second-account claim at ${width}px`, async ({ browser }) => {
    test.setTimeout(120000)
    const state = { allowed: {}, card: null, claimed: false }
    const creator = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
    const finder = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
    try {
      await mockAccount(creator, admin, state); await mockAccount(finder, student, state)
      const page = await creator.newPage(), other = await finder.newPage()
      page.setDefaultTimeout(20000); other.setDefaultTimeout(20000)
      await page.goto('http://127.0.0.1:4194/profile')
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
      await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
      await page.getByRole('button', { name: 'Private hiding point' }).click()
      await canvas.click({ position: { x: box.width / 2 + 8, y: box.height / 2 } })
      await page.getByRole('button', { name: 'Review & publish' }).click()
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Publish treasure' }).click()
      await expect(page.getByText('Treasure published.')).toBeVisible()
      await expect(page.getByText(code)).toBeVisible()
      await creator.close()
      await other.goto('http://127.0.0.1:4194/profile')
      await other.getByRole('button', { name: 'Open test lab' }).click()
      await other.getByRole('link', { name: 'List', exact: true }).click()
      await other.getByRole('heading', { name: 'Fictional lab letter' }).click()
      await expect(other).toHaveURL(/\/treasures\//, { timeout: 20000 })
      await expect(other.getByRole('link', { name: 'I found it' })).toBeVisible({ timeout: 20000 })
      await other.getByRole('link', { name: 'I found it' }).click()
      await other.getByLabel('Discovery code').fill(code)
      await other.getByRole('button', { name: 'Verify & claim' }).click()
      await expect(other.getByText('Discovered and archived.')).toBeVisible()
      await other.getByRole('link', { name: 'View in Archive' }).click()
      await expect(other.getByText('Fictional lab letter')).toBeVisible()
      expect(state.claimed).toBe(true)
    } finally { await creator.close(); await finder.close() }
  })
}
