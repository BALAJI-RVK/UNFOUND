/* global process, console, setTimeout, document, performance, URL */
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rmdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve('.'), temp = await mkdtemp(join(tmpdir(), 'unfound-5b-bench-'))
if (!temp.startsWith(join(tmpdir(), 'unfound-5b-bench-'))) throw new Error('Unexpected temporary directory')
const baseline = join(temp, 'baseline')
let browser, server, linked = false
const results = [], profiles = []
const scenarios = [
  { name: 'mobile', width: 390, height: 844, cpu: 1, slow: false },
  { name: 'desktop', width: 1440, height: 900, cpu: 1, slow: false },
  { name: 'mobile-slow', width: 390, height: 844, cpu: 4, slow: true },
  { name: 'desktop-slow', width: 1440, height: 900, cpu: 4, slow: true },
]
async function stopServer() {
  if (server?.exitCode === null) { server.kill(); await once(server, 'exit') }
  server = undefined
}
async function startServer(directory) {
  server = spawn(process.execPath, [join(root, 'scripts/serve-benchmark.mjs'), directory, '4191'],
    { stdio: ['ignore','pipe','pipe'], windowsHide: true })
  let ready = false
  server.stdout.on('data', chunk => { if (chunk.toString().includes('ready')) ready = true })
  server.stderr.resume()
  for (let i = 0; i < 60 && !ready; i++) {
    if (server.exitCode !== null) throw new Error('Benchmark server failed')
    await new Promise(r => setTimeout(r, 250))
  }
  if (!ready) throw new Error('Benchmark server timed out')
}
async function configure(context, scenario) {
  const page = await context.newPage(), cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  if (scenario.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: scenario.cpu })
  if (scenario.slow) await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750,
  })
  return { page, cdp }
}
async function measure(page) {
  await page.locator('.topbar').waitFor({ timeout: 120000 })
  const shellMs = await page.evaluate(() => Math.round(performance.now()))
  await page.locator('[data-map-ready="true"]').waitFor({ timeout: 120000 })
  const timing = await page.evaluate(() => {
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
    return { mapIdleMs: Math.round(performance.now()),
      transferBytes: entries.reduce((n, e) => n + (e.transferSize ?? 0), 0),
      encodedBytes: entries.reduce((n, e) => n + (e.encodedBodySize ?? 0), 0),
      decodedBytes: entries.reduce((n, e) => n + (e.decodedBodySize ?? 0), 0),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }
  })
  return { shellMs, ...timing }
}
async function benchmark(directory, revision) {
  await startServer(directory)
  try {
    for (const scenario of scenarios) {
      for (let sample = 1; sample <= 5; sample++) {
        const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height },
          isMobile: scenario.width === 390, hasTouch: scenario.width === 390, serviceWorkers: 'block', reducedMotion: 'reduce' })
        const { page } = await configure(context, scenario)
        await page.goto('http://127.0.0.1:4191/explore', { waitUntil: 'domcontentloaded', timeout: 120000 })
        results.push({ revision, scenario: scenario.name, sample, cache: 'cold', ...await measure(page) })
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 })
        results.push({ revision, scenario: scenario.name, sample, cache: 'warm', ...await measure(page) })
        await context.close()
      }
      console.log(revision + ' ' + scenario.name + ' complete')
    }
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
    const { page, cdp } = await configure(context, scenarios[1])
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.start')
    await page.goto('http://127.0.0.1:4191/explore', { waitUntil: 'domcontentloaded' }); await measure(page)
    const { profile } = await cdp.send('Profiler.stop')
    const nodes = new Map(profile.nodes.map(n => [n.id, n.callFrame]))
    const totals = new Map()
    for (let i = 0; i < (profile.samples ?? []).length; i++) {
      const frame = nodes.get(profile.samples[i]); if (!frame) continue
      const key = (frame.functionName || '(anonymous)') + ' · ' + (frame.url ? new URL(frame.url).pathname.split('/').at(-1) : '(runtime)')
      totals.set(key, (totals.get(key) ?? 0) + (profile.timeDeltas?.[i] ?? 0) / 1000)
    }
    profiles.push({ revision, selfMs: [...totals].sort((a,b) => b[1]-a[1]).slice(0,20)
      .map(([frame, ms]) => ({ frame, ms: Math.round(ms) })) })
    await context.close()
    if (revision === 'phase-5b') {
      for (const width of [390,1440]) {
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce' })
        const page = await context.newPage()
        await page.goto('http://127.0.0.1:4191/explore'); await page.locator('[data-map-ready="true"]').waitFor({ timeout: 120000 })
        await page.locator('.geo-marker img').evaluateAll(images => Promise.all(images.map(i => i.decode().catch(() => {}))))
        await page.screenshot({ path: 'docs/screenshots/phase-5b/map-2d-' + width + '.png' })
        await page.getByRole('button', { name: '2.5D', exact: true }).click()
        await page.locator('[data-map-ready="true"]').waitFor({ timeout: 120000 })
        await page.locator('.geo-marker img').evaluateAll(images => Promise.all(images.map(i => i.decode().catch(() => {}))))
        await page.screenshot({ path: 'docs/screenshots/phase-5b/map-25d-' + width + '.png' })
        await context.close()
      }
    }
  } finally { await stopServer() }
}
try {
  await mkdir(baseline); await mkdir('docs/screenshots/phase-5b', { recursive: true })
  const archive = join(temp, 'baseline.zip')
  execFileSync('git', ['archive','--format=zip','-o',archive,'9169eaf'])
  execFileSync('tar', ['-xf',archive,'-C',baseline])
  await symlink(join(root,'node_modules'), join(baseline,'node_modules'), 'junction'); linked = true
  for (const [cwd, output] of [[baseline,join(temp,'baseline-dist')],[root,join(temp,'current-dist')]]) {
    execFileSync(process.execPath, [join(root,'node_modules/vite/bin/vite.js'),'build','--outDir',output,'--emptyOutDir'],
      { cwd, env: { ...process.env, VITE_APP_MODE: 'demo' }, stdio: 'pipe', maxBuffer: 10000000 })
  }
  browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  await benchmark(join(temp,'baseline-dist'), '9169eaf')
  await benchmark(join(temp,'current-dist'), 'phase-5b')
  await writeFile('docs/screenshots/phase-5b/benchmark.json', JSON.stringify({
    environment: 'Production Vite builds, demo mode, local gzip server, Chromium SwiftShader. Cold/warm HTTP cache, SW blocked. Slow: 4x CPU, 1.6 Mbps down, 750 Kbps up, 150ms latency. Resource timing excludes worker-only requests.',
    results, profiles,
  }, null, 2) + '\n')
} finally {
  await browser?.close(); await stopServer()
  if (linked) await rmdir(join(baseline,'node_modules'))
  await rm(temp, { recursive: true, force: true })
}
