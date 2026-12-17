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
    await context.route('**/api/auth/**', route => {
      const path = new URL(route.request().url()).pathname
      if (['/api/auth/login','/api/auth/practice'].includes(path)) return route.continue()
      calls++
      return route.abort()
    })
    const citizen = await context.newPage()
    const base = process.env.DEMO_ORIGIN || 'http://localhost:4195'
    const authority = await context.newPage()
    for (const [page, role] of [[citizen,'citizen'], [authority,'authority']]) {
      await page.goto(base + '/demo/' + role, { waitUntil: 'domcontentloaded' })
      await page.waitForURL('**/auth?portal=' + role)
      assert.equal(await page.locator('form .try').count(), 0)
      const prefix = 'PRACTICE_' + role.toUpperCase()
      await page.fill('[name=username]', process.env[prefix + '_NAME'])
      await page.fill('[name=password]', process.env[prefix + '_PASSWORD'])
      await page.locator('button.primary').click()
      await page.waitForURL('**/demo/' + role, {timeout:100000})
    }
    await authority.getByText('Citizen submissions (0)').click()
    await citizen.getByText('Use my location').click()
    await citizen.getByText('19.012345, 72.821234').waitFor()
    await citizen.locator('[name=landmark]').fill('Practice bridge')
    await citizen.getByText('Road blocked').click()
    await citizen.locator('[name=notes]').fill('Flood water is rising across the bridge and covering the road.')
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
    if (process.env.TEST_MODELS) {
      context.on('response', r=>{if(/onnx|inference|huggingface/.test(r.url())) console.log(r.status(),new URL(r.url()).pathname.split('/').pop())})
      context.on('requestfailed',r=>{if(/onnx|inference|huggingface/.test(r.url())) console.log(new URL(r.url()).hostname,r.failure().errorText)})
      assert.equal(await authority.getByText('Analyze report', {exact:true}).count(), 0)
      await authority.waitForFunction(()=>document.querySelectorAll('.ai-score').length===2 ||
        document.querySelector('.report-ai button')?.innerText==='Retry analysis',null,{timeout:490000})
      console.log(await authority.locator('.report-ai').innerText())
      assert.equal(await authority.locator('.ai-score').count(),2)
      await authority.getByText('flooding or rising water', {exact:true}).waitFor()
      await authority.getByText('a screenshot, text or document', {exact:true}).waitFor()
    }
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
    await authority.getByText('Exit demo').click()
    await authority.goto(base + '/demo/authority', {waitUntil:'domcontentloaded'})
    await authority.waitForURL('**/auth?portal=authority')
    assert.equal(calls,0)
    console.log('PASS two-tab photo, GPS, live delivery, verification, reload, deletion and API isolation')
  } finally {
    await browser.close()
  }
}
run()
