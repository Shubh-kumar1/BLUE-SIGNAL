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
    const chat=page.locator('.report-chat')
    await chat.locator('summary').first().click()
    async function ask(q,n){
      await chat.locator('input:not([type=checkbox])').fill(q)
      await chat.locator('input:not([type=checkbox])').press('Enter')
      const turn=chat.locator('article').nth(n)
      await turn.locator('.citations button').first().waitFor({timeout:230000})
      return turn
    }
    const first=await ask('Reports in Sion',0)
    await first.getByText(/9 matching reports/).waitFor()
    const next=await ask('How many of them are verified?',1)
    if(await next.locator('.citations button').count()!==3)throw Error('follow-up')
    const topic=await ask('railway underpass flooded',2)
    const source=topic.locator('.citations button').first()
    const label=await source.locator('strong').innerText()
    if(!label.includes('Sion'))throw Error('topic')
    await source.click()
    await page.locator('.ops-details small').first().filter({hasText:label.split(' ')[0]+' '}).waitFor()
    console.log('PASS counts, follow-up, semantic question and citation navigation')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
