// Capture fictional demo screens only. The baseline directory must contain the prior checkout.
/* global process, setTimeout, document */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const baseline = process.argv[2]
if (!baseline) throw new Error('Pass the extracted baseline checkout directory.')
const servers = []
let browser
try {
  for (const [cwd, port] of [[baseline, 4190], [process.cwd(), 4191]]) {
    const child = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      { cwd, env: { ...process.env, VITE_APP_MODE: 'demo' }, windowsHide: true, stdio: 'pipe' })
    servers.push(child)
    let ready = false
    child.stdout.on('data', data => { if (data.toString().includes('Local:')) ready = true })
    child.stderr.resume()
    for (let i = 0; i < 120 && !ready; i++) {
      if (child.exitCode !== null) throw new Error('Vite exited before becoming ready.')
      await new Promise(r => setTimeout(r, 500))
    }
    if (!ready) throw new Error('Vite startup timed out.')
  }
  await mkdir('docs/screenshots/phase6b', { recursive: true })
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  for (const [label, port] of [['before', 4190], ['after', 4191]]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
    await page.goto('http://127.0.0.1:' + port + '/profile', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.getByRole('heading', { name: 'Profile' }).waitFor({ state: 'attached' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'docs/screenshots/phase6b/profile-mobile-' + label + '.png' })
    await page.goto('http://127.0.0.1:' + port + '/explore', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.locator('.maplibregl-canvas').waitFor({ timeout: 30000 })
    await page.waitForTimeout(1500)
    await page.screenshot({ path: 'docs/screenshots/phase6b/explore-mobile-' + label + '.png' })
    await page.close()
  }
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await desktop.goto('http://127.0.0.1:4191/profile', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await desktop.getByRole('heading', { name: 'Profile' }).waitFor()
  await desktop.evaluate(() => document.fonts.ready)
  await desktop.screenshot({ path: 'docs/screenshots/phase6b/profile-desktop-after.png' })
  await desktop.close()
} finally {
  await browser?.close()
  for (const server of servers) {
    if (server.exitCode === null) { server.kill(); await once(server, 'exit').catch(() => {}) }
  }
}
