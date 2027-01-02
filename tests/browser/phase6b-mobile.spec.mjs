import { test, expect } from '@playwright/test'

test('install suggestion can be dismissed and remains dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/explore')
  await expect(page.getByRole('complementary', { name: 'Install UNFOUND' })).toBeVisible()
  await page.getByRole('button', { name: 'Install UNFOUND' }).click()
  await expect(page.getByRole('dialog', { name: 'Install UNFOUND' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Dismiss install suggestion' }).click()
  await page.reload()
  await expect(page.getByRole('complementary', { name: 'Install UNFOUND' })).toHaveCount(0)
  await page.goto('/profile')
  await expect(page.getByRole('button', { name: 'Install UNFOUND' })).toBeVisible()
})

test('anonymous attribution combines with a physical category', async ({ page }) => {
  await page.goto('/explore/list')
  await page.getByRole('button', { name: 'Art', exact: true }).click()
  await expect(page.locator('.list-card')).toHaveCount(2)
  await page.getByRole('button', { name: 'Anonymous creators' }).click()
  await expect(page.locator('.list-card')).toHaveCount(1)
  await expect(page.getByText('East Lawn Monolith')).toBeVisible()
  await page.getByRole('button', { name: 'Anonymous creators' }).click()
  await expect(page.locator('.list-card')).toHaveCount(2)
})

test('smartphone-sized images are compressed to each limit', async ({ page }) => {
  await page.goto('/profile')
  const results = await page.evaluate(async () => {
    const { compressImage, dataUrlBlob, imageDimensions } = await import('/src/demo/images.ts')
    const results = []
    for (const [width, height, type, limit] of [
      [4000, 3000, 'image/jpeg', 30000], [3000, 4000, 'image/png', 150000],
      [1920, 1080, 'image/webp', 150000],
    ]) {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
      const context = canvas.getContext('2d'), image = context.createImageData(width, height)
      for (let i = 0; i < image.data.length; i += 4) {
        const n = (i * 1103515245 + (i >>> 7)) >>> 16
        image.data[i] = n & 255; image.data[i+1] = (n * 7) & 255
        image.data[i+2] = (n * 13) & 255; image.data[i+3] = 255
      }
      context.putImageData(image, 0, 0)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, type, .9))
      const output = dataUrlBlob(await compressImage(new File([blob], 'sample', { type }), limit))
      const dimensions = imageDimensions(new Uint8Array(await output.arrayBuffer()))
      results.push({ size: output.size, type: output.type, ...dimensions, limit })
      canvas.width = canvas.height = 1
    }
    return results
  })
  for (const result of results) {
    expect(result.size).toBeLessThanOrEqual(result.limit)
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1280)
    expect(['image/webp', 'image/jpeg']).toContain(result.type)
  }
})
/* global document, File */
