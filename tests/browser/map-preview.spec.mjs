/* global document */
import { test, expect } from '@playwright/test'

for (const [style, width] of [['architectural', 360], ['editorial', 768], ['relief', 1440]]) {
  test(`${style} preview renders local labels at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('/explore?mapStyle=' + style)
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await expect(page.locator('.geo-failure')).toHaveCount(0)
    await expect(page.getByLabel('Map preview')).toHaveValue(style)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    expect(errors).toEqual([])
    await page.getByLabel('Map preview').selectOption('standard')
    await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 60000 })
    await expect(page.locator('.geo-failure')).toHaveCount(0)
  })
}
