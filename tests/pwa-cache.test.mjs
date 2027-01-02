/* global Request, URL */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { env } from 'node:process'
import { publicShell } from '../src/pwa/vite-pwa.mjs'

test('service worker intercepts only public static paths and never caches credentials', async () => {
  const template = await readFile('src/pwa/service-worker-template.js', 'utf8')
  const handlers = {}, saved = [], fetched = []
  const cache = { match: async () => null, put: async key => saved.push(key), addAll: async requests => saved.push(...requests) }
  const self = { location: { origin: 'https://example.test' }, addEventListener: (name, fn) => { handlers[name] = fn } }
  class WorkerRequest extends Request {
    constructor(input, options) { super(typeof input === 'string' ? new URL(input, self.location.origin) : input, options) }
  }
  const fetch = async request => { fetched.push(request.url); return { ok: true, type: 'basic', clone() { return this } } }
  const code = template.replace('= __CACHE_NAME__', '= "unfound-shell-test"')
    .replace('= __BUILD_ID__', '= "test-build"')
    .replace('= __PRECACHE__', '= ["/","/assets/app.js"]')
    .replace('Set(__PUBLIC__)', 'Set(["/","/assets/app.js"])')
  runInNewContext(code, { self, caches: { open: async () => cache }, fetch, URL, Request: WorkerRequest, Set })
  let version
  handlers.message({ data: 'GET_VERSION', ports: [{ postMessage: v => { version = v } }] })
  assert.equal(version.build, 'test-build')
  assert.equal(version.cache, 'unfound-shell-test')
  let install
  handlers.install({ waitUntil: p => { install = p } }); await install
  assert.ok(saved.every(r => r.credentials === 'omit'))
  assert.equal(saved[0].url, 'https://example.test/')
  function dispatch(url, method = 'GET', headers = {}) {
    let result
    handlers.fetch({ request: new Request(url, { method, headers }), respondWith: p => { result = p } })
    return result
  }
  for (const url of ['https://example.test/api/private', 'https://example.test/assets/app.js?token=secret',
    'https://storage.example.test/private.jpg']) assert.equal(dispatch(url), undefined)
  assert.equal(dispatch('https://example.test/assets/app.js', 'POST'), undefined)
  assert.equal(dispatch('https://example.test/assets/app.js', 'GET', { Authorization: 'Bearer private' }), undefined)
  await dispatch('https://example.test/assets/app.js')
  assert.equal(saved.at(-1), '/assets/app.js')
  assert.equal(fetched.length, 1)
})

test('Pages release metadata contains only a valid public commit ID', () => {
  const previous = env.CF_PAGES_COMMIT_SHA
  function emitted() {
    const files = []
    publicShell().generateBundle.call({ emitFile: file => files.push(file) }, {}, {})
    return files.find(file => file.fileName === 'release.json')
  }
  try {
    env.CF_PAGES_COMMIT_SHA = 'a'.repeat(40)
    assert.equal(JSON.parse(emitted().source).commit, 'a'.repeat(40))
    env.CF_PAGES_COMMIT_SHA = 'invalid'
    assert.equal(emitted(), undefined)
  } finally {
    if (previous === undefined) delete env.CF_PAGES_COMMIT_SHA
    else env.CF_PAGES_COMMIT_SHA = previous
  }
})
