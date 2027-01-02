/* global process, console, Buffer, URL, setTimeout, localStorage */
// Local, fictional browser screenshots. Supply a checked-out source directory as argv[2].
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { once } from 'node:events'

const root = resolve(process.argv[2] || '.'), mode = process.argv[3]
if (!['before', 'after'].includes(mode)) throw new Error('Specify before or after.')
const ref = 'zlscqmpfmkfrfjwqifsb', home = '10000000-0000-4000-8000-000000000002', lab = '10000000-0000-4000-8000-000000000003'
const uid = '91000000-0000-4000-8000-000000000001'
const server = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '4198', '--strictPort', '--config', 'tests/browser/owner-lab.vite.config.mjs'],
  { cwd: root, windowsHide: true, stdio: 'pipe', env: { ...process.env, VITE_APP_MODE: 'live',
    VITE_SUPABASE_URL: `https://${ref}.supabase.co`, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test_only' } })
let ready = false, browser
server.stdout.on('data', c => { if (c.toString().includes('Local:')) ready = true }); server.stderr.resume()
try {
  for (let i = 0; i < 120 && !ready; i++) { if (server.exitCode !== null) throw new Error('Server failed'); await new Promise(r => setTimeout(r, 500)) }
  if (!ready) throw new Error('Server timed out')
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 390, height: 850 }, hasTouch: true, reducedMotion: 'reduce' })
  const user = { id: uid, email: 'fictional@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = ['e30', Buffer.from(JSON.stringify({ sub: uid, exp, role: 'authenticated' })).toString('base64url'), 'local'].join('.')
  await context.addInitScript(({ ref, user, token, exp }) => localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({
    access_token: token, refresh_token: 'local', token_type: 'bearer', expires_at: exp, expires_in: 3600, user })), { ref, user, token, exp })
  await context.route(`https://${ref}.supabase.co/**`, async route => {
    const req = route.request(), path = new URL(req.url()).pathname, action = path.split('/').at(-1)
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let json = []
    if (path.endsWith('/profiles')) json = [{ user_id: uid, display_name: 'Fictional tester', avatar_asset_id: null }]
    else if (path.endsWith('/memberships')) json = [home, lab].map(campus_id => ({ user_id: uid, campus_id, status: 'verified', expires_at: null }))
    else if (action === 'available_campuses') json = [home, lab].map(id => ({ id, name: id === lab ? 'Owner test lab' : 'Campus', university_name: 'Fictional' }))
    else if (action === 'campus_access') json = { member: true, admin: true, can_publish: req.postDataJSON().p_campus === lab, status: 'verified' }
    else if (action === 'enter_owner_lab') json = lab
    else if (action === 'campus_stats') json = { created: 0, discovered: 0 }
    else if (action === 'preview_treasure_zone') { const b = req.postDataJSON(); json = { id: '94000000-0000-4000-8000-000000000001', lon: b.p_lon + .0001, lat: b.p_lat, radius: b.p_radius } }
    await route.fulfill({ status: 200, headers, json })
  })
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:4198/profile', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByRole('button', { name: 'Open test lab' }).click()
  await page.getByRole('link', { name: 'Hide', exact: true }).first().click()
  await page.getByLabel('Title', { exact: true }).fill('Fictional field letter')
  await page.getByLabel('Story').fill('A handwritten letter for a fictional campus hunt.')
  await page.getByLabel('Field clue 1').fill('Look near the public path.')
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.locator('[data-map-ready=true]').waitFor({ timeout: 30000 })
  if (mode === 'after') {
    await page.getByRole('button', { name: 'Use Test Location' }).click()
    await page.getByText('Search area ready for review.').waitFor()
  } else {
    const canvas = page.locator('.maplibregl-canvas'), box = await canvas.boundingBox()
    await canvas.tap({ position: { x: box.width / 2, y: box.height / 2 } })
    await page.getByRole('button', { name: 'Private hiding point' }).click()
    await canvas.tap({ position: { x: box.width / 2 + 8, y: box.height / 2 } })
  }
  const dir = resolve('docs/screenshots/phase6c'); await mkdir(dir, { recursive: true })
  await page.screenshot({ path: resolve(dir, `outdoor-${mode}.png`), fullPage: true })
  await context.close(); console.log('Captured fictional mobile ' + mode + ' screenshot.')
} finally {
  await browser?.close(); if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
}
