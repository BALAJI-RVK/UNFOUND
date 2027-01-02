/* global console, process, URL, navigator */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = 'https://unfound-beta.pages.dev'
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []
try {
  if (process.argv[2]) {
    assert.match(process.argv[2], /^[0-9a-f]{40}$/i)
    const context = await browser.newContext()
    const response = await context.request.get(origin + '/release.json')
    assert.equal(response.status(), 200)
    assert.equal((await response.json()).commit, process.argv[2])
    await context.close()
    console.log('Canonical hostname serves the expected commit.')
  }
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 },
      geolocation: { latitude: 0, longitude: 0, accuracy: 10 }, permissions: ['geolocation'] })
    let offline = false
    const page = await context.newPage()
    page.on('pageerror', error => errors.push('pageerror: ' + error.name))
    page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.type()) })
    page.on('requestfailed', request => {
      const reason = request.failure()?.errorText ?? 'unknown'
      // Navigation and deliberate offline transitions cancel in-flight public assets.
      if (reason === 'net::ERR_ABORTED' || (offline && reason === 'net::ERR_INTERNET_DISCONNECTED')) return
      errors.push('request failed: ' + new URL(request.url()).pathname + ' ' + reason)
    })
    const response = await page.goto(origin + '/explore')
    assert.equal(response.status(), 200)
    const headers = response.headers()
    assert.match(headers['content-security-policy'], /frame-ancestors 'none'/)
    assert.match(headers['x-content-type-options'], /nosniff/)
    assert.match(headers['x-robots-tag'], /noindex/)
    await page.getByRole('complementary', { name: 'Campus access' }).waitFor()
    await page.locator('[data-map-ready="true"]').waitFor({ timeout: 60000 })
    await page.getByRole('button', { name: '2.5D' }).click()
    assert.equal(await page.getByRole('button', { name: '2.5D' }).getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: '2D', exact: true }).click()
    assert.equal(await page.getByRole('button', { name: '2D', exact: true }).getAttribute('aria-pressed'), 'true')
    const enable = page.getByRole('button', { name: 'Enable location' }).first()
    if (await enable.isVisible()) await enable.click()
    await page.getByText(/proximity is uncertain|outside the approved campus area/i).waitFor({ timeout: 30000 })
    await page.goto(origin + '/auth')
    await page.getByRole('heading', { name: 'Sign in to UNFOUND' }).waitFor()
    await page.reload()
    await page.getByRole('button', { name: 'Request creator access' }).waitFor()
    await page.goto(origin + '/treasures/00000000-0000-4000-8000-000000000001')
    const manifest = await page.request.get(origin + '/manifest.webmanifest')
    assert.equal(manifest.status(), 200)
    assert.equal((await manifest.json()).display, 'standalone')
    await page.goto(origin + '/explore')
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
    assert.equal(scope, origin + '/')
    offline = true
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('complementary', { name: 'Campus access' }).waitFor()
    await context.setOffline(false)
    console.log(`${width}px: live gate, map views, synthetic proximity denial, deep links, manifest and offline shell passed`)
    await context.close()
  }
  const context = await browser.newContext()
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Browser.setPermission', { permission: { name: 'geolocation' }, setting: 'denied', origin })
  await page.goto(origin + '/explore')
  await page.getByText(/location permission denied|permission was denied/i).waitFor({ timeout: 15000 })
  console.log('Denied geolocation: handled')
  await context.close()
  console.log('Observed browser errors:', JSON.stringify(errors))
  if (errors.length) process.exitCode = 1
} finally { await browser.close() }
