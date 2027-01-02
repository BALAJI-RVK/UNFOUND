/* global navigator, window, document, URL, HTMLCanvasElement */
import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'

const id = '20000000-0000-4000-8000-000000000001'
const card = { id, title: 'Fictional field letter', description: 'A fictional letter for release testing.',
  category: 'Letters', difficulty: 'Easy', state: 'active', expires_at: '2099-01-01T00:00:00Z',
  placement_type: 'outdoor', zone_lon: 0, zone_lat: 0, radius: 30, building_id: null, floor_id: null,
  photo_id: null, creator_name: null, is_owner: false, clues: ['Look near the public path.'] }

test('production guest journey, responsive map and failed transactions under CSP', async ({ page, context }) => {
  const violations = [], calls = []
  let claimed = false
  await page.exposeFunction('recordViolation', value => violations.push(value))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e =>
    window.recordViolation({ directive: e.violatedDirective, blocked: e.blockedURI, source: e.sourceFile })))
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ longitude: 0, latitude: 0, accuracy: 3 })
  await context.route('https://zlscqmpfmkfrfjwqifsb.supabase.co/**', async route => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1)
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': '*' }
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return }
    calls.push(action)
    if (action === 'open') await route.fulfill({ headers, json: { eligibility: 'inside', token: 'fictional', expires_at: new Date(Date.now()+900000).toISOString() } })
    else if (action === 'list') await route.fulfill({ headers, json: { cards: [card] } })
    else if (action === 'report') await route.fulfill({ headers, json: { ok: true } })
    else if (action === 'history') await route.fulfill({ headers, json: {
      history: claimed ? [{ id, title: card.title, status: 'confirmed' }] : [],
    } })
    else if (action === 'claim') {
      const code = route.request().postDataJSON().code
      if (code === '2'.repeat(32)) claimed = true
      await route.fulfill({ headers, status: code === '2'.repeat(32) ? 200 : code === '1'.repeat(32) ? 503 : 403,
        json: code === '2'.repeat(32) ? { ok: true, status: 'confirmed' } : { error: 'claim_unavailable' } })
    } else await route.fulfill({ headers, status: 503, json: { error: 'unavailable' } })
  })
  const response = await page.goto('/explore')
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  await expect.poll(() => calls.includes('list')).toBe(true)
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.getByRole('button', { name: '2.5D', exact: true }).click()
    await expect(page.getByRole('button', { name: '2.5D', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '2D', exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  }
  await page.getByRole('link', { name: 'List', exact: true }).click()
  await expect(page).toHaveURL(/\/explore\/list/)
  await page.getByRole('heading', { name: 'Fictional field letter', exact: true }).click()
  await expect(page.getByText('Look near the public path.')).toBeVisible()
  await page.getByRole('button', { name: 'Report' }).click()
  await page.getByRole('button', { name: 'Submit report' }).click()
  await expect(page.getByText('Report submitted for review.')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('link', { name: 'I found it' }).click()
  for (const code of ['0'.repeat(32), '1'.repeat(32)]) {
    await page.getByLabel('Discovery code').fill(code)
    await page.getByRole('button', { name: 'Verify & claim' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByText('Discovery recorded.')).toHaveCount(0)
  }
  await page.getByLabel('Discovery code').fill('2'.repeat(32))
  await page.getByRole('button', { name: 'Verify & claim' }).click()
  await expect(page.getByRole('heading', { name: 'Discovery recorded.' })).toBeVisible()
  await page.getByRole('link', { name: 'View guest history' }).click()
  await expect(page.getByText('Fictional field letter')).toBeVisible()
  expect(violations).toEqual([])
})

test('service worker update waits for explicit acceptance', async ({ page }) => {
  const file = '.cache/release-check/sw.js', original = await readFile(file, 'utf8')
  await page.goto('/explore')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  try {
    await writeFile(file, original + '\n// release update test\n')
    await page.evaluate(async () => { const registration = await navigator.serviceWorker.getRegistration(); await registration.update() })
    await expect(page.getByRole('button', { name: 'Update now' })).toBeVisible()
    await page.getByRole('button', { name: 'Update now' }).click()
    await expect(page.getByRole('button', { name: 'Update now' })).toHaveCount(0)
  } finally { await writeFile(file, original) }
})

test.describe('module failure without a service worker', () => {
  test.use({ serviceWorkers: 'block' })
  test('perspective load failure restores the default map', async ({ page }) => {
    await page.route('**/assets/relief-layer-*.js', route => route.abort())
    await page.goto('/explore')
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: '2.5D', exact: true }).click()
    await expect(page.getByText('Perspective unavailable. Showing 2D.')).toBeVisible()
    await expect(page.getByRole('button', { name: '2D', exact: true })).toHaveAttribute('aria-pressed', 'true')
  })
})

test('WebGL failure leaves an accessible list alternative', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /webgl/i.test(type) ? null : original.call(this, type, ...args)
    }
  })
  await page.goto('/explore')
  await expect(page.getByText('Map rendering is unavailable on this device.')).toBeVisible({ timeout: 60000 })
  await page.getByRole('link', { name: 'List', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Map', exact: true })).toBeVisible()
})
