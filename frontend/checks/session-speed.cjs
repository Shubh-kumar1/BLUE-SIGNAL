const {chromium}=require('playwright-core')
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(105000)
    let checks=0
    page.on('request',req=>{if(new URL(req.url()).pathname==='/api/auth/practice' && req.method()==='GET')checks++})
    await page.goto(process.env.DEMO_ORIGIN+'/auth?portal=authority',{waitUntil:'domcontentloaded'})
    await page.fill('[name=username]',process.env.PRACTICE_AUTHORITY_NAME)
    await page.fill('[name=password]',process.env.PRACTICE_AUTHORITY_PASSWORD)
    await page.evaluate(()=>{
      window.sequence=[]
      function watch(){
        const state=document.querySelector('.ops')?'dashboard':document.querySelector('.access')?
          document.querySelector('.primary').innerText:document.querySelector('[role=status]')?.innerText.slice(0,40)||'blank'
        if(window.sequence.at(-1)?.state!==state)window.sequence.push({state,ms:Math.round(performance.now())})
        requestAnimationFrame(watch)
      }
      watch()
    })
    const t=Date.now()
    await page.click('button.primary')
    await page.locator('.ops-list button').first().waitFor()
    console.log('login ms',Date.now()-t,'practice checks',checks)
    if(checks!==0)throw Error('Redundant practice request')
    const t2=Date.now()
    await page.getByText('Exit demo').click()
    await page.locator('[name=username]').waitFor()
    console.log('logout ms',Date.now()-t2)
    const sequence=await page.evaluate(()=>window.sequence)
    console.log(sequence)
    if(sequence.some(s=>/Checking private|Loading page|blank/.test(s.state)))throw Error('Unexpected transition')
    await page.fill('[name=username]',process.env.PRACTICE_AUTHORITY_NAME)
    await page.fill('[name=password]',process.env.PRACTICE_AUTHORITY_PASSWORD)
    await page.click('button.primary')
    await page.locator('.ops-list').waitFor()
    await page.reload({waitUntil:'domcontentloaded'})
    await page.locator('.ops-list').waitFor()
    if(checks!==1)throw Error('Reload validation missing')
    console.log('PASS fresh login, sign out and revalidation on reload')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
