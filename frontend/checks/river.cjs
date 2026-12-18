const {chromium}=require('playwright-core')
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage()
    await page.goto(process.env.DEMO_ORIGIN+'/auth?portal=authority',{waitUntil:'domcontentloaded'})
    await page.fill('[name=username]',process.env.PRACTICE_AUTHORITY_NAME)
    await page.fill('[name=password]',process.env.PRACTICE_AUTHORITY_PASSWORD)
    await page.locator('button.primary').click()
    await page.waitForURL('**/demo/authority',{timeout:100000})
    const map=page.locator('.ops-map')
    await map.getByRole('button',{name:'River risk'}).click()
    await map.getByText(/High-flow outlook/).waitFor({timeout:40000})
    const labels=await map.locator('.leaflet-tooltip').allTextContents()
    console.log(labels)
    if(labels.length!==3 || labels.some(l=>!/Elevated|Below trigger/.test(l)))throw Error('Missing forecasts')
    await map.locator('path.leaflet-interactive').first().click()
    await map.getByText(/7-day precipitation/).waitFor()
    await map.getByRole('button',{name:'Heatmap'}).click()
    await map.getByText(/Report density/).waitFor()
    console.log('PASS live river layer, inputs and heatmap switch')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
