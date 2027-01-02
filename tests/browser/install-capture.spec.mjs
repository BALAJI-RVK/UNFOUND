/* global window, Event */
import { test, expect } from '@playwright/test'

test('retains an early native install event and hides controls after installation', async ({ page }) => {
  await page.route('**/install-capture.js', async route => {
    const response = await route.fetch(), source = await response.text()
    await route.fulfill({ response, body: source + `\nwindow.__promptCalls = 0;
      const installEvent = new Event('beforeinstallprompt', { cancelable: true });
      installEvent.prompt = () => { window.__promptCalls++; return Promise.resolve(); };
      installEvent.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(installEvent);` })
  })
  await page.goto('/explore')
  await page.getByRole('button', { name: 'Install UNFOUND' }).click()
  expect(await page.evaluate(() => window.__promptCalls)).toBe(1)
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(page.getByRole('button', { name: 'Install UNFOUND' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Install UNFOUND' })).toHaveCount(0)
})

test('shows platform-specific fallback when no native event is offered', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36' })
  try {
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4173/explore')
    await page.getByRole('button', { name: 'Install UNFOUND' }).click()
    await expect(page.getByText('In Chrome, open the three-dot menu', { exact: false })).toBeVisible()
  } finally { await context.close() }
})
