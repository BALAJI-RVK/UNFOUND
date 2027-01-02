/* global navigator, caches, fetch, Event, EventTarget */
import { test, expect } from '@playwright/test'

test('installable shell works offline without caching private requests or accepting mutations', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/explore')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json())
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.some(i => i.purpose === 'maskable')).toBe(true)
  await page.evaluate(async () => {
    await fetch('/assets/not-public.js?token=fictional')
    await fetch('/private-api', { headers: { Authorization: 'Bearer fictional' } })
  })
  const keys = await page.evaluate(async () => {
    const names = await caches.keys()
    return (await Promise.all(names.map(async n => (await (await caches.open(n)).keys()).map(r => r.url)))).flat()
  })
  expect(keys.length).toBeGreaterThan(0)
  expect(keys.every(k => !k.includes('?') && !k.includes('private-api') && !k.includes('not-public'))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Offline · Browsing the saved shell.')).toBeVisible()
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
  await page.goto('/hide')
  await page.getByLabel('Title', { exact: true }).fill('Offline test letter')
  await page.getByLabel('Story').fill('A fictional letter for an offline test.')
  await page.getByLabel('Field clue 1').fill('Look near a public path.')
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await page.getByRole('button', { name: 'Review & publish' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Publish treasure' }).click()
  await expect(page.getByText('Connect to the network to continue.')).toBeVisible()
  await page.goto('/treasures/terracotta')
  await page.getByRole('link', { name: 'I found it' }).click()
  await page.getByLabel('Discovery code').fill('UNF-482-K9')
  await page.getByRole('button', { name: 'Verify & claim' }).click()
  await expect(page.getByText('Connect to the network to continue.')).toBeVisible()
})

test('reports slow connections without treating them as offline', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { effectiveType: '2g' }) })
  })
  await page.goto('/profile')
  await expect(page.getByText('Slow connection · Uploads and map loading may take longer.')).toBeVisible()
  await page.evaluate(() => {
    navigator.connection.effectiveType = '4g'
    navigator.connection.dispatchEvent(new Event('change'))
  })
  await expect(page.getByText('Slow connection · Uploads and map loading may take longer.')).toHaveCount(0)
})

test('reports the running worker and checks updates only in diagnostic mode', async ({ page }) => {
  await page.goto('/explore')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await expect(page.getByLabel('PWA diagnostics')).toHaveCount(0)
  await page.goto('/explore?pwa-debug=1')
  const diagnostics = page.getByLabel('PWA diagnostics')
  await expect(diagnostics).toContainText('unfound-shell-')
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).updateViaCache)).toBe('none')
  await diagnostics.getByRole('button', { name: 'Check for updates' }).click()
  await expect(diagnostics).toContainText('Update check completed')
})

test('diagnostics update when the first worker takes control', async ({ page }) => {
  await page.goto('/explore?pwa-debug=1')
  const diagnostics = page.getByLabel('PWA diagnostics')
  await expect(diagnostics).toContainText('unfound-shell-', { timeout: 15000 })
})
