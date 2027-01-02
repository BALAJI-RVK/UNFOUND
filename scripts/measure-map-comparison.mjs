/* global process, console, setTimeout, document, performance */
// Compare the pre-refinement revision with the working tree on the same machine.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, rmdir, symlink, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const temporary = await mkdtemp(join(tmpdir(), 'unfound-map-baseline-'))
if (!temporary.startsWith(join(tmpdir(), 'unfound-map-baseline-'))) throw new Error('Unexpected temporary path')
const root = resolve('.'), baseline = join(temporary, 'baseline')
let browser, server, linked = false
const results = []
async function measure(directory, label) {
  const assetBytes = (await readFile(join(directory, 'public/maps/klu-osm.geojson'))).length
  server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1',
    '--port', '4188', '--strictPort'], { cwd: directory, env: { ...process.env, VITE_APP_MODE: 'demo' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let ready = false
  server.stdout.on('data', c => { if (c.toString().includes('Local:')) ready = true })
  server.stderr.resume()
  try {
    for (let i = 0; i < 60 && !ready; i++) {
      if (server.exitCode !== null) throw new Error('Comparison server failed')
      await new Promise(r => setTimeout(r, 500))
    }
    if (!ready) throw new Error('Comparison server timed out')
    for (const [width, cpuRate, repetitions] of [[390, 1, 3], [1440, 1, 3], [390, 4, 1]]) {
      for (let repeat = 1; repeat <= repetitions; repeat++) {
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 },
          isMobile: width === 390, hasTouch: width === 390, reducedMotion: 'reduce' })
        const page = await context.newPage()
        if (cpuRate !== 1) {
          const cdp = await context.newCDPSession(page)
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
        }
        await page.goto('http://127.0.0.1:4188/explore', { waitUntil: 'domcontentloaded', timeout: 120000 })
        await page.locator('[data-map-ready="true"]').waitFor({ timeout: 90000 })
        const timing = await page.evaluate(() => ({
          readyMs: Math.round(performance.now()),
          mainThreadDecodedBytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.decodedBodySize, 0),
          horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        }))
        results.push({ revision: label, width, cpuRate, repeat, assetBytes, ...timing })
        await context.close()
      }
    }
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
    server = undefined
  }
}
try {
  await mkdir(baseline)
  const archive = join(temporary, 'baseline.zip')
  execFileSync('git', ['archive', '--format=zip', '-o', archive, '94f1c94'])
  execFileSync('tar', ['-xf', archive, '-C', baseline])
  await symlink(join(root, 'node_modules'), join(baseline, 'node_modules'), 'junction')
  linked = true
  browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  await measure(baseline, '94f1c94')
  await measure(root, 'phase-5a4')
  await writeFile('docs/screenshots/map-refinement/performance-comparison.json', JSON.stringify({
    environment: 'Local Vite, Chromium SwiftShader, cold contexts; 4x CPU is emulation. Map idle measured from navigation.',
    results,
  }, null, 2) + '\n')
  console.log('Map comparison captured.')
} finally {
  await browser?.close()
  server?.kill()
  if (linked) await rmdir(join(baseline, 'node_modules'))
  await rm(temporary, { recursive: true, force: true })
}
