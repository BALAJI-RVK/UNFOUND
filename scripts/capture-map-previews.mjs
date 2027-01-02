/* global console, process, setTimeout, document, performance, innerWidth */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const output = 'docs/screenshots/map-refinement'
await mkdir(output, { recursive: true })
const mapSourceFileBytes = (await readFile('public/maps/klu-osm.geojson')).length
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1',
  '--port', '4187', '--strictPort'], { env: { ...process.env, VITE_APP_MODE: 'demo' }, stdio: ['ignore','pipe','pipe'], windowsHide: true })
let ready = false, browser
server.stdout.on('data', chunk => { if (chunk.toString().includes('Local:')) ready = true })
server.stderr.resume()
try {
  for (let n = 0; n < 60 && !ready; n++) {
    if (server.exitCode !== null) throw new Error('Preview server failed to start')
    await new Promise(r => setTimeout(r, 500))
  }
  if (!ready) throw new Error('Preview server timed out')
  browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  const metrics = []
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    for (const style of ['architectural','editorial','relief']) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
      const page = await context.newPage(), errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto('http://127.0.0.1:4187/explore?mapStyle=' + style)
      await page.locator('[data-map-ready="true"]').waitFor({ timeout: 60000 })
      await page.evaluate(() => document.fonts.ready)
      const measurement = await page.evaluate(() => ({
        readyMs: Math.round(performance.now()),
        decodedResourceBytes: performance.getEntriesByType('resource').reduce((sum, r) => sum + r.decodedBodySize, 0),
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      }))
      measurement.mapSourceFileBytes = mapSourceFileBytes
      if (errors.length || measurement.horizontalOverflow) throw new Error('Preview has browser errors or overflow')
      await page.screenshot({ path: output + '/' + style + '-' + viewport.width + '.png' })
      metrics.push({ style, viewport, ...measurement })
      await context.close()
    }
  }
  await writeFile(output + '/measurements.json', JSON.stringify({
    environment: 'Local Vite development server, Chromium SwiftShader, cold browser contexts; single samples',
    metrics,
  }, null, 2) + '\n')
  console.log('Captured six map previews.')
} finally {
  await browser?.close()
  server.kill()
}
