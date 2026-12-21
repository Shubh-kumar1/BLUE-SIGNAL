// Explicitly opt in only for an approved two-report QA run. Default is read-only.
const {chromium}=require('playwright-core')
const path=require('node:path')
const assert=require('node:assert/strict')
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const origin=process.env.QA_ORIGIN
    const fast=process.env.QA_FAST==='1'
    const sleep=process.env.QA_SLEEP==='1'
    const model=process.env.QA_MODEL==='1'
    const cold=fast || sleep || model || process.env.QA_COLD==='1'
    const marker=fast?'FAST QA':sleep?'SLEEP QA':model?'MODEL QA':cold?'COLD QA':'LANGGRAPH QA'
    const render='https://bluesignal-postgres-api.onrender.com/**'
    const pages={}
    for(const role of ['authority','citizen']){
      const page=pages[role]=await browser.newPage({serviceWorkers:'block',permissions:['geolocation'],viewport:{width:1440,height:960}})
      if(cold)await page.route(render,r=>r.abort())
      page.on('response',r=>{
        if(r.url().includes('.neon.tech/') && r.request().method()!=='OPTIONS')
          console.log(role,new URL(r.url()).pathname,r.status())
      })
      page.setDefaultTimeout(90000)
      await page.goto(origin+'/auth?portal='+role,{waitUntil:'domcontentloaded'})
      await page.fill('[name=username]',(fast?'bsfast06':sleep?'bssleep05':model?'bsmodel04':cold?'bscold03':'bslgqa01')+role[0])
      await page.fill('[name=password]',process.env.QAKEY+role[0].toUpperCase()+'!')
      const started=Date.now()
      const login=page.waitForResponse(r=>r.url().endsWith('/api/auth/login') && r.request().method()==='POST')
      await page.click('button.primary')
      const response=await login
      console.log(role,'login',response.status(),Date.now()-started)
      assert.equal(response.status(),200)
      await page.waitForURL('**/'+(role==='authority'?'dashboard':'report'))
      await page.locator(role==='authority'?'.ops-list':'.rf-send').waitFor()
      console.log(role,'page ms',Date.now()-started)
    }
    const {authority:a,citizen:c}=pages
    await a.locator('.ops-status').filter({hasText:/Live|Polling/}).waitFor()
    const entries=a.locator('.ops-list button').filter({hasText:marker})
    if(process.env.QA_SUBMIT==='two'){
      assert.equal(await entries.count(),0)
      for(const [i,file] of ['4819212386.jpg','5911665149.jpg'].entries()){
        if(i)await c.getByText('Report another flood').click()
        const latitude=i?19.012745:19.012345
        await c.context().setGeolocation({latitude,longitude:72.821234,accuracy:5})
        await c.getByText('Use my location').click()
        await c.getByText(latitude+', 72.821234').waitFor()
        await c.fill('[name=landmark]',marker+' '+(i+1))
        await c.fill('[name=notes]',marker+' TEST ONLY. Flood water is rising across the road under the railway bridge.'+(i?' Test scenario: people trapped.':''))
        await c.locator('input[type=file]').last().setInputFiles(path.join(process.env.QA_PHOTOS,file))
        await c.locator('.rf-photo img').waitFor()
        const t=Date.now()
        if(sleep && !i){
          c.waitForResponse(r=>r.url().endsWith('/api/auth/citizen/posts') && r.status()===202)
            .then(async()=>{
              const start=Date.now()
              console.log('accepted UTC',new Date(start).toISOString())
              const res=await fetch('https://bluesignal-postgres-api.onrender.com/healthz',{signal:AbortSignal.timeout(120000)})
              console.log('initial probe ms',Date.now()-start,res.status,res.headers.get('content-type'))
            }).catch(e=>console.log('probe failed',e.name))
        }
        await c.click('.rf-send')
        await entries.nth(i).waitFor()
        if(cold && !fast && !i)assert.match(await entries.first().innerText(),/early text match/i)
        console.log('live row',i+1,Date.now()-t,await a.locator('.ops-status').innerText())
      }
    }
    await entries.nth(1).waitFor()
    if(cold){
      await entries.filter({hasText:marker+' 2'}).filter({hasText:'Review · First'}).waitFor()
      console.log('First priority with Render blocked')
      if(!fast)for(const page of Object.values(pages))await page.unroute(render)
    }
    await entries.first().filter({hasText:marker+' 2'}).filter({hasText:'Review · First'}).filter({hasText:'Possible duplicate'}).waitFor({timeout:360000})
    for(const i of [2,1]){
      const entry=entries.filter({hasText:marker+' '+i})
      console.log('rank',i,await entry.locator('.triage-label').innerText())
      await entry.click()
      await a.locator('.report-picture').evaluate(img=>img.decode())
      await a.locator('.ops-details').getByText((i===2?'19.012745':'19.012345')+', 72.821234',{exact:true}).waitFor()
      await a.locator('.ai-score').nth(1).waitFor()
      console.log('scores',i,await a.locator('.ai-score').allTextContents())
      const match=a.locator('.duplicates button').filter({hasText:marker+' '+(3-i)})
      await match.waitFor()
      console.log('match',await match.locator('small').innerText())
      await a.getByText('Back to list').click()
    }
    for(const [role,page] of Object.entries(pages)){
      const start=Date.now()
      await page.getByRole('button',{name:'Sign out'}).click()
      await page.locator('[name=username]').waitFor()
      console.log(role,'logout ms',Date.now()-start)
    }
    console.log('PASS')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
