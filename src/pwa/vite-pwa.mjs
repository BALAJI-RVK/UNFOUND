import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { env } from 'node:process'

export const buildId = () => /^[0-9a-f]{40}$/i.test(env.CF_PAGES_COMMIT_SHA ?? '') ? env.CF_PAGES_COMMIT_SHA : 'local'

export function publicShell() {
  return {
    name: 'unfound-public-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Publish only the public commit ID supplied by Pages for release checks.
      if (/^[0-9a-f]{40}$/i.test(env.CF_PAGES_COMMIT_SHA ?? '')) {
        this.emitFile({ type: 'asset', fileName: 'release.json',
          source: JSON.stringify({ commit: env.CF_PAGES_COMMIT_SHA }) + '\n' })
      }
      const publicFiles = ['/manifest.webmanifest', '/install-capture.js', '/maps/klu-osm.geojson', '/maps/klu-verified-overlay.geojson',
        ...readdirSync(resolve('public/icons')).map(n => '/icons/' + n),
        ...readdirSync(resolve('public/artworks')).map(n => '/artworks/' + n)]
      const assets = Object.keys(bundle).filter(n => n.startsWith('assets/') && !n.endsWith('.map')).map(n => '/' + n)
      // Pages redirects /index.html to /. Cache the canonical response so an
      // offline navigation does not receive a redirected service-worker response.
      const allowed = ['/', ...publicFiles, ...assets]
      const precache = allowed.filter(n => !n.includes('relief-layer-'))
      const hash = createHash('sha256').update(JSON.stringify(allowed))
      hash.update(readFileSync(resolve('index.html')))
      for (const file of publicFiles) hash.update(readFileSync(resolve('public' + file)))
      const template = readFileSync(resolve('src/pwa/service-worker-template.js'), 'utf8')
      hash.update(template)
      const build = buildId()
      const source = template.replace('= __CACHE_NAME__', '= ' + JSON.stringify('unfound-shell-' + hash.digest('hex').slice(0, 16)))
        .replace('= __BUILD_ID__', '= ' + JSON.stringify(build))
        .replace('= __PRECACHE__', '= ' + JSON.stringify(precache)).replace('Set(__PUBLIC__)', 'Set(' + JSON.stringify(allowed) + ')')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}
