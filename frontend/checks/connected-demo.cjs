const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      permissions: ['geolocation'],
      geolocation: { latitude: 19.012345, longitude: 72.821234, accuracy: 5 }
    })
    context.setDefaultTimeout(12000)
    let calls = 0
    await context.route('**/api/**', route => { calls++; return route.abort() })
    const citizen = await context.newPage()
    const base = process.env.DEMO_ORIGIN || 'http://localhost:4195'
    await citizen.goto(base + '/auth', { waitUntil: 'domcontentloaded' })
    await citizen.getByText('Try demo account →').click()
    const opened = context.waitForEvent('page')
    await citizen.getByText('Open authority demo ↗').click()
    const authority = await opened
    await authority.getByText('Citizen submissions (0)').click()
    await citizen.getByText('Use my location').click()
    await citizen.getByText('19.012345, 72.821234').waitFor()
    await citizen.locator('[name=landmark]').fill('Practice bridge')
    await citizen.getByText('Road blocked').click()
    const file = await citizen.locator('h1').screenshot()
    await citizen.locator('input[type=file]').last().setInputFiles({
      name: 'practice.png', mimeType: 'image/png', buffer: file
    })
    await citizen.locator('.rf-photo img').waitFor()
    await citizen.getByText('Send to authority demo →').click()
    await citizen.getByText('Awaiting verification').waitFor()
    await authority.locator('.ops-list button').filter({ hasText: 'Practice bridge' }).click()
    await authority.getByText('19.012345, 72.821234').waitFor()
    await authority.locator('.ops-review img').evaluate(img => img.decode())
    assert.equal(await authority.locator('.ops-canvas .leaflet-interactive').count(),1)
    await authority.getByText('Verify report', {exact:true}).click()
    await authority.getByText('✓ Verified in demo').waitFor()
    await citizen.getByText('Verified by authority').waitFor()
    assert.equal(await authority.locator('.ops-metrics b').nth(2).innerText(),'1')
    await authority.reload({waitUntil:'domcontentloaded'})
    await authority.locator('.ops-list button').filter({hasText:'Practice bridge'}).getByText('✓ Verified').waitFor()
    await citizen.reload({waitUntil:'domcontentloaded'})
    await citizen.getByText('Verified by authority').waitFor()
    citizen.once('dialog', dialog => dialog.accept())
    await citizen.getByText('Delete',{exact:true}).click()
    await authority.getByText('Citizen submissions (0)').waitFor()
    assert.equal(calls,0)
    console.log('PASS two-tab photo, GPS, live delivery, verification, reload, deletion and API isolation')
  } finally {
    await browser.close()
  }
}
run()
