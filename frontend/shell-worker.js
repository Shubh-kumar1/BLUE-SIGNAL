import { runBackground, syncTag } from './src/utils/outbox.js'

self.addEventListener('sync', event => {
  if (event.tag === syncTag) event.waitUntil(runBackground())
})
const cacheName = 'blue-shell-__SHELL_VERSION__'
const assets = "__SHELL_ASSETS__"
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('blue-shell-') && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin) return
  if (event.request.mode === 'navigate' && /^\/(report|feed|auth|demo\/(citizen|authority))?\/?$/.test(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('/index.html')))
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then(hit => hit || fetch(event.request)))
  }
})
