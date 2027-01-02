/* global process, console, URL */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = resolve(process.argv[2]), port = Number(process.argv[3])
// Optional local approximation of the static Pages header rules used in release checks.
const headerRules = []
if (process.argv.includes('--headers')) {
  let rule
  for (const line of (await readFile(resolve(root, '_headers'), 'utf8')).split(/\r?\n/)) {
    if (!line.trim()) continue
    if (!/^\s/.test(line)) { rule = { path: line.trim(), headers: {} }; headerRules.push(rule); continue }
    const match = /^\s*([^:]+):\s*(.+)$/.exec(line)
    if (rule && match) rule.headers[match[1].trim()] = match[2].trim()
  }
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.geojson': 'application/geo+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
const files = new Map()
createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (process.argv.includes('--pages') && pathname === '/index.html') {
      res.writeHead(308, { Location: '/' }).end(); return
    }
    let path = resolve(root, '.' + pathname)
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return }
    if (pathname === '/') path = resolve(root, 'index.html')
    try { if (!(await stat(path)).isFile()) throw new Error() }
    catch {
      if (!req.headers.accept?.includes('text/html')) { res.writeHead(404).end(); return }
      path = resolve(root, 'index.html')
    }
    if (process.argv.includes('--headers') && pathname === '/sw.js') files.delete(path)
    if (!files.has(path)) {
      const body = await readFile(path), type = types[extname(path)] ?? 'application/octet-stream'
      const compressed = /^(text\/|application\/(json|geo\+json|manifest\+json)|image\/svg)/.test(type) ? gzipSync(body) : body
      files.set(path, { body, compressed, type })
    }
    const { body, compressed, type } = files.get(path)
    const gzip = req.headers['accept-encoding']?.includes('gzip') && compressed !== body
    const content = gzip ? compressed : body
    const securityHeaders = Object.assign({}, ...headerRules.filter(r => r.path === '/*' || r.path === pathname).map(r => r.headers))
    res.writeHead(200, { ...securityHeaders, 'Content-Type': type, 'Content-Length': content.length, Vary: 'Accept-Encoding',
      ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
      'Cache-Control': path.endsWith('index.html') || path.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600' })
    res.end(req.method === 'HEAD' ? undefined : content)
  } catch { res.writeHead(500).end() }
}).listen(port, '127.0.0.1', () => console.log('Benchmark server ready'))
