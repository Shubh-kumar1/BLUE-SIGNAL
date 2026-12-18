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
    const first=page.locator('.ops-list button').first()
    await first.getByText('Practice · First').waitFor()
    await first.click()
    await page.locator('.triage-note').getByText(/Practice preview based/).waitFor()
    await page.getByRole('button',{name:'Back to list'}).click()
    await page.getByLabel('Report order').selectOption('recent')
    await page.getByLabel('Report order').selectOption('queue')
    await first.getByText('Practice · First').waitFor()
    console.log('PASS practice priority order, reasons and sort switch')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
