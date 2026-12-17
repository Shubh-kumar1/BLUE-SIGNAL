// Chrome service worker regression test. No real subscriptions or API requests.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const ctx = await browser.newContext({ permissions: ['notifications'] })
    const origin = process.env.CHECK_ORIGIN || 'http://localhost:4191'
    const page = await ctx.newPage()
    const control = await ctx.newPage()
    const cdp = await ctx.newCDPSession(control)
    let registrationId
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      registrationId = registrations.find(r => r.scopeURL === origin + '/')?.registrationId || registrationId
    })
    await cdp.send('ServiceWorker.enable')
    await page.goto(origin + '/auth')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      const cache = await caches.open('blue-push-device')
      await cache.put('/push-device', new Response('test-device'))
    })
    await page.close()
    for (const [kind, device] of [['new', 'test-device'], ['verified', 'test-device'], ['new', 'wrong']]) {
      await cdp.send('ServiceWorker.deliverPushMessage', {
        origin, registrationId, data: JSON.stringify({kind, device, report:device})
      })
    }
    await control.waitForTimeout(1200)
    const worker = ctx.serviceWorkers()[0]
    const titles = await worker.evaluate(async () => {
      const alerts = await self.registration.getNotifications()
      alerts.forEach(n => n.close())
      return alerts.map(n => n.title).sort()
    })
    assert.deepEqual(titles, ['New flood report', 'Your report was verified'])
    console.log('PASS closed-tab notification display and device isolation')
  } finally {
    await browser.close()
  }
})()
