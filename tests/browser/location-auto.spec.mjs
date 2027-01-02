/* global process, window, navigator, setTimeout, URL */
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { once } from 'node:events'

let server
test.beforeAll(async () => {
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1',
    '--port', '4189', '--strictPort'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, VITE_APP_MODE: 'live',
      VITE_SUPABASE_URL: 'https://zlscqmpfmkfrfjwqifsb.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test_only' } })
  let ready = false
  server.stdout.on('data', c => { if (c.toString().includes('Local:')) ready = true })
  server.stderr.resume()
  for (let n = 0; n < 60 && !ready; n++) {
    if (server.exitCode !== null) throw new Error('Location test server failed')
    await new Promise(r => setTimeout(r, 500))
  }
  if (!ready) throw new Error('Location test server timed out')
})
test.afterAll(async () => {
  if (server && server.exitCode === null) { server.kill(); await once(server, 'exit') }
})

async function mockLocation(page, state) {
  await page.addInitScript(({ state }) => {
    window.__watches = 0; window.__clears = 0; window.__precision = []
    Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({
      state: state === 'denied' || state === 'prompt' ? state : 'granted',
    }) } })
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(success, error, options) {
        window.__watches++
        window.__precision.push(options.enableHighAccuracy)
        window.__position = (lon, accuracy = 3, timestamp = Date.now()) =>
          success({ coords: { longitude: lon, latitude: 0, accuracy }, timestamp })
        if (state === 'denied') setTimeout(() => error({ code: 1 }), 0)
        else if (state === 'unavailable') setTimeout(() => error({ code: 2 }), 0)
        else if (state === 'timeout') setTimeout(() => error({ code: 3 }), 0)
        else setTimeout(() => window.__position(0), 0)
        return window.__watches
      },
      clearWatch() { window.__clears++ },
    } })
  }, { state })
  await page.context().route('https://zlscqmpfmkfrfjwqifsb.supabase.co/**', async route => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1)
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': '*' }
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return }
    const body = route.request().postDataJSON()
    const json = action === 'open' ? body.lon === 0
      ? { eligibility: 'inside', token: 'fictional-test-token', expires_at: new Date(Date.now() + 900000).toISOString() }
      : { eligibility: 'outside' } : action === 'list' ? { cards: [] } : {}
    await route.fulfill({ status: 200, headers, json })
  })
}

test('live location starts automatically and revokes access after a new outside fix', async ({ page }) => {
  await mockLocation(page, 'granted')
  await page.goto('http://127.0.0.1:4189/explore')
  await page.getByRole('link', { name: 'List', exact: true }).click()
  await expect(page.getByText('No matching treasures.')).toBeVisible({ timeout: 30000 })
  await page.evaluate(() => window.__position(1, 3, Date.now() + 61000))
  await expect(page.getByText('You appear to be outside the approved campus area.')).toBeVisible()
  await page.evaluate(() => window.__position(0, 3, Date.now() + 122000))
  await expect(page.getByText('No matching treasures.')).toBeVisible({ timeout: 30000 })
  expect(await page.evaluate(() => window.__watches)).toBeGreaterThan(0)
})

test('high accuracy is bounded and the previous watch is cleared before switching', async ({ page }) => {
  await page.clock.install()
  await mockLocation(page, 'granted')
  await page.goto('http://127.0.0.1:4189/explore/list')
  await expect(page.getByText('No matching treasures.')).toBeVisible({ timeout: 30000 })
  await page.clock.fastForward(31000)
  await expect.poll(() => page.evaluate(() => window.__precision)).toEqual([true, false])
  expect(await page.evaluate(() => window.__clears)).toBeGreaterThan(0)
})

test('live prompt requests location once', async ({ page }) => {
  await mockLocation(page, 'prompt')
  await page.goto('http://127.0.0.1:4189/explore')
  await page.getByRole('link', { name: 'List', exact: true }).click()
  await expect(page.getByText('No matching treasures.')).toBeVisible({ timeout: 30000 })
  expect(await page.evaluate(() => window.__watches)).toBe(1)
})

for (const [state, message] of [
  ['denied', 'Location permission denied.'], ['unavailable', 'Location unavailable.'], ['timeout', 'Location timed out.'],
]) {
  test(`live ${state} location leaves map browsing available`, async ({ page }) => {
    await mockLocation(page, state)
    await page.goto('http://127.0.0.1:4189/explore')
    await expect(page.getByText(message).first()).toBeVisible({ timeout: 30000 })
    await expect(page.getByRole('link', { name: 'List', exact: true })).toBeVisible()
    await expect(page.locator('.list-card')).toHaveCount(0)
  })
}
