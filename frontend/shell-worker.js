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

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const data = event.data?.json()
    if (!data || !['new', 'verified'].includes(data.kind)) return
    const cache = await caches.open('blue-push-device')
    const device = await cache.match('/push-device')
    if (!device || await device.text() !== data.device) return
    const incoming = data.kind === 'new'
    await self.registration.showNotification(incoming ? 'New flood report' : 'Your report was verified', {
      body: incoming ? 'Open BlueSignal to review the citizen report.' : 'An authority verified your flood report.',
      tag: 'blue-' + data.kind + '-' + data.report,
      data: { incoming }
    })
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const path = event.notification.data?.incoming ? '/dashboard' : '/report#history'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' })
    const target = windows.find(client => new URL(client.url).pathname === path.split('#')[0])
    if (!target) return self.clients.openWindow(path)
    await target.focus()
    if (path.includes('#')) target.postMessage({ type: 'show-history' })
  })())
})
