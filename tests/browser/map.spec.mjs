/* global navigator, setTimeout, window */
import { test, expect } from '@playwright/test'

// Software WebGL can take several seconds to settle after a camera transition.
test.setTimeout(120000)

for (const width of [360, 390, 768, 1440]) {
  test(`map renders and selects a zone at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/explore')
    const marker = page.getByRole('button', { name: 'Select Terracotta Relief No. 4 search zone' })
    await expect(marker).toBeVisible({ timeout: 30000 })
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await expect(page.getByText('Provisional campus map')).toBeVisible()
    await expect(page.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible()
    if ([390, 1440].includes(width)) {
      await page.screenshot({ path: `docs/screenshots/map-${width}.png` })
    }
    await marker.click()
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: 'Select South Terrace Zine search zone' }).click()
    await expect(page.getByRole('heading', { name: 'South Terrace Zine' })).toBeVisible()
  })
}

test('map pans and zooms', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/explore')
  const marker = page.getByRole('button', { name: 'Select Terracotta Relief No. 4 search zone' })
  await expect(marker).toBeVisible({ timeout: 30000 })
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
  const scale = page.locator('.maplibregl-ctrl-scale')
  const before = await scale.textContent()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(() => scale.textContent()).not.toBe(before)
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
  const afterZoom = await marker.boundingBox()
  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  await page.mouse.move(canvas.x + canvas.width * .25, canvas.y + canvas.height * .45)
  await page.mouse.down()
  await page.mouse.move(canvas.x + canvas.width * .4, canvas.y + canvas.height * .5, { steps: 10 })
  await page.mouse.up()
  await expect.poll(async () => (await marker.boundingBox())?.x).not.toBe(afterZoom.x)
})

test('denied and inaccurate device fixes have a manual fallback and stop on navigation', async ({ page }) => {
  await page.addInitScript(() => {
    let attempt = 0
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(success, error) {
        attempt++
        if (attempt === 1) setTimeout(() => error({ code: 1 }), 0)
        else if (attempt === 2) setTimeout(() => error({ code: 2 }), 0)
        else if (attempt === 3) setTimeout(() => error({ code: 3 }), 0)
        else setTimeout(() => success({ coords: { longitude: 80.624, latitude: 16.442, accuracy: 150 } }), 0)
        return attempt
      },
      clearWatch() { window.__cleared = true },
    } })
  })
  await page.goto('/explore')
  await page.getByRole('button', { name: 'Location options' }).click()
  await page.getByRole('button', { name: 'Use device location' }).click()
  await expect(page.getByText('Location permission denied. Select an area manually.')).toBeVisible()
  await page.getByRole('button', { name: 'Use device location' }).click()
  await expect(page.getByText('Location unavailable. Select an area manually.')).toBeVisible()
  await page.getByRole('button', { name: 'Use device location' }).click()
  await expect(page.getByText('Location timed out. Try again or select an area manually.')).toBeVisible()
  await page.getByRole('button', { name: 'Use device location' }).click()
  await expect(page.getByText('Location uncertainty exceeds the search radius.')).toBeVisible()
  await page.evaluate(() => { window.__cleared = false })
  await page.getByRole('link', { name: 'Profile' }).click()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__cleared)).toBe(true)
})

test('hide selects a geographic search area and publishes', async ({ page }) => {
  await page.goto('/hide')
  await page.getByLabel('Title', { exact: true }).fill('Geographic test letter')
  await page.getByLabel('Story').fill('A handwritten letter for another student to discover.')
  await page.getByLabel('Field clue 1').fill('Look near a public path.')
  await page.getByRole('button', { name: 'Continue to location' }).click()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 30000 })
  const canvas = page.locator('.maplibregl-canvas')
  const box = await canvas.boundingBox()
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
  await page.getByRole('button', { name: 'North', exact: true }).click()
  await page.getByRole('button', { name: 'South', exact: true }).click()
  await page.getByRole('button', { name: 'Review & publish' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Publish treasure' }).click()
  await expect(page.getByText('Treasure published.')).toBeVisible()
  await page.getByRole('link', { name: 'Return to explore' }).click()
  // Nearby zones may share a map marker at the current zoom level.
  const published = page.getByRole('button', { name: /Geographic test letter/ })
  await expect(published).toBeVisible()
  await published.click()
  await expect(page.getByRole('heading', { name: 'Geographic test letter' })).toBeVisible()
})
