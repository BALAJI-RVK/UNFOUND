/* global document */
import { test, expect } from '@playwright/test'

for (const width of [360, 390, 768, 1440]) {
  test(`map views preserve selection and preference at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/explore')
    const canvas = page.locator('.maplibregl-canvas')
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await canvas.evaluate(el => { el.dataset.original = 'true' })
    await page.getByRole('button', { name: 'Select South Terrace Zine search zone' }).click()
    await expect(page.getByRole('heading', { name: 'South Terrace Zine' })).toBeVisible()
    await page.getByRole('button', { name: '2.5D', exact: true }).click()
    await expect(page.getByRole('button', { name: '2.5D', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await expect(canvas).toHaveAttribute('data-original', 'true')
    await expect(page.getByRole('heading', { name: 'South Terrace Zine' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: '2.5D', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '2D', exact: true }).click()
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: 'Collapse treasure preview' }).click()
    await expect(page.getByRole('button', { name: 'Expand treasure preview' })).toHaveAttribute('aria-expanded', 'false')
    await page.getByRole('button', { name: 'Expand treasure preview' }).click()
    await expect(page.getByRole('link', { name: 'Open treasure details' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
}

test('failed perspective module falls back to 2D', async ({ page }) => {
  await page.route('**/src/geo/relief-layer.ts*', route => route.abort())
  await page.goto('/explore')
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
  await page.getByRole('button', { name: '2.5D', exact: true }).click()
  await expect(page.getByText('Perspective unavailable. Showing 2D.')).toBeVisible()
  await expect(page.getByRole('button', { name: '2D', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
