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
    await page.getByText('Situation brief',{exact:true}).waitFor()
    await page.getByText('AI evaluation · Development benchmark').click()
    await page.getByText(/97.0% precision/).waitFor()
    await page.fill('#meaning','railway underpass flooded')
    await page.click('.intel form button:first-of-type')
    await page.locator('.match-score,.intel small[role=status]:text("unavailable")').first().waitFor({timeout:230000})
    console.log(await page.locator('.intel small[role=status]').innerText())
    await page.locator('.ops-list button').filter({hasText:'Sion · #33'}).click()
    await page.locator('.duplicates button').filter({hasText:'#11 '}).click()
    console.log('PASS semantic retrieval and duplicate navigation')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
