/* global process, console, document, performance, URL */
// Interleave fresh desktop browser runs to investigate software-rendering variability.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, rmdir, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const baselineRef = process.env.UNFOUND_BENCH_BASELINE || '9169eaf'
const outputFile = process.env.UNFOUND_BENCH_OUTPUT || 'docs/screenshots/phase-5b/desktop-diagnostic.json'
if (!/^[0-9a-f]{7,40}$/i.test(baselineRef)) throw new Error('Use a commit hash for the baseline')
const root = resolve('.'), temp = await mkdtemp(join(tmpdir(), 'unfound-5b-diag-'))
if (!temp.startsWith(join(tmpdir(), 'unfound-5b-diag-'))) throw new Error('Unexpected temporary directory')
const baseline = join(temp, 'baseline'), servers = [], results = []
let linked = false
try {
  await mkdir(baseline)
  const archive = join(temp, 'baseline.zip')
  execFileSync('git', ['archive', '--format=zip', '-o', archive, baselineRef])
  execFileSync('tar', ['-xf', archive, '-C', baseline])
  await symlink(join(root, 'node_modules'), join(baseline, 'node_modules'), 'junction'); linked = true
  for (const [cwd, name, port] of [[baseline, 'baseline', 4192], [root, 'current', 4193]]) {
    const output = join(temp, name + '-dist')
    execFileSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', output, '--emptyOutDir'],
      { cwd, env: { ...process.env, VITE_APP_MODE: 'demo' }, stdio: 'pipe', maxBuffer: 10000000 })
    const server = spawn(process.execPath, [join(root, 'scripts/serve-benchmark.mjs'), output, String(port)],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    servers.push(server)
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Server failed') })])
    server.stderr.resume()
  }
  for (let sample = 1; sample <= 5; sample++) {
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
    try {
      for (const [revision, port] of sample % 2 ? [['baseline',4192],['current',4193]] : [['current',4193],['baseline',4192]]) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
        const page = await context.newPage()
        await page.goto('http://127.0.0.1:' + port + '/explore', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-map-ready="true"]').waitFor({ timeout: 120000 })
        const metrics = await page.evaluate(async () => {
          const idleMs = Math.round(performance.now())
          const entries = performance.getEntriesByType('resource')
          const counts = new Map()
          for (const entry of entries) { const path = new URL(entry.name).pathname; counts.set(path, (counts.get(path) ?? 0) + 1) }
          const start = performance.now()
          await Promise.all([...document.querySelectorAll('.geo-marker img')].map(image => image.decode().catch(() => {})))
          return { idleMs, remainingMarkerDecodeMs: Math.round(performance.now() - start),
            resources: entries.length, duplicates: [...counts].filter(([, n]) => n > 1),
            mapDataMs: entries.some(e => e.name.includes('klu-osm.geojson'))
              ? Math.round(entries.find(e => e.name.includes('klu-osm.geojson')).duration) : null,
            decodedBytes: entries.reduce((n, e) => n + (e.decodedBodySize ?? 0), 0) }
        })
        results.push({ sample, revision, ...metrics })
        await context.close()
      }
    } finally { await browser.close() }
    console.log('Desktop pair ' + sample + ' complete')
  }
  await writeFile(outputFile, JSON.stringify(results, null, 2) + '\n')
} finally {
  for (const server of servers) if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
  if (linked) await rmdir(join(baseline, 'node_modules'))
  await rm(temp, { recursive: true, force: true })
}
