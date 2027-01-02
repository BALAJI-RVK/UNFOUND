/* global self, caches, fetch, URL, Request, __CACHE_NAME__, __BUILD_ID__, __PRECACHE__, __PUBLIC__ */
const CACHE = __CACHE_NAME__
const BUILD = __BUILD_ID__
const PRECACHE = __PRECACHE__
const PUBLIC = new Set(__PUBLIC__)
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    PRECACHE.map(path => new Request(path, { credentials: 'omit', cache: 'reload' })))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('unfound-shell-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') void self.skipWaiting()
  if (event.data === 'GET_VERSION') event.ports[0]?.postMessage({ cache: CACHE, build: BUILD })
})
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url)
  if (request.method !== 'GET' || request.headers.has('authorization') || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match('/')))
    return
  }
  // Only exact, build-time public paths can enter the cache. Query strings may contain tokens.
  if (url.search || !PUBLIC.has(url.pathname)) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(url.pathname)
    if (saved) return saved
    const response = await fetch(new Request(request, { credentials: 'omit' }))
    if (response.ok && response.type === 'basic') await cache.put(url.pathname, response.clone())
    return response
  })())
})
