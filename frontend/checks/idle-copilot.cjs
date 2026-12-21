// Only for authorized disposable QA accounts. No production writes unless QA_SUBMIT=two.
// Do not ping the model before this test. Report measured quiet time, not assumed server state.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
const {setTimeout:delay}=require('node:timers/promises')
const {QAKEY,QA_PREFIX,QA_PHOTOS,QA_ORIGIN,QA_SUBMIT,QA_IDLE_START}=process.env
const origin='https://blue-signal.vercel.app'
const cases=[
  ['Hospital rooms are flooded','Water has entered the emergency ward at the hospital.',19.012345,/hospital|emergency ward/i],
  ['Clogged drains at the bazaar','Heavy rainfall has blocked the drains in the vegetable market.',19.012745,/drains/i]
]
async function run(){
  assert.equal(QA_ORIGIN,origin)
  assert.ok(QAKEY && /^bsidle\d+$/.test(QA_PREFIX))
  const idleStart=Date.parse(QA_IDLE_START)
  assert.ok(Number.isFinite(idleStart) && idleStart<=Date.now())
  const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  const requests=[]
  async function login(role){
    const page=await browser.newPage({permissions:['geolocation'],serviceWorkers:'block'})
    page.setDefaultTimeout(90000)
    page.on('request',req=>{
      if(req.url()===origin+'/api/copilot')requests.push(req.method())
    })
    await page.goto(origin+'/auth?portal='+role,{waitUntil:'domcontentloaded'})
    await page.fill('[name=username]',QA_PREFIX+role[0])
    await page.fill('[name=password]',QAKEY+role[0].toUpperCase()+'!')
    await page.click('button.primary')
    await page.waitForURL('**/'+(role==='authority'?'dashboard':'report'))
    return page
  }
  try{
    const a=await login('authority')
    await a.locator('.ops-status').filter({hasText:/Live|Polling/}).waitFor()
    const c=await login('citizen')
    for(const [i,[,notes,latitude]] of cases.entries()){
      const place='IDLE QA '+(i+1)
      const report=a.locator('.ops-list button').filter({hasText:place})
      if(QA_SUBMIT==='two'){
        assert.equal(await report.count(),0)
        if(i)await c.getByText('Report another flood').click()
        await c.context().setGeolocation({latitude,longitude:72.821234,accuracy:5})
        await c.getByText('Use my location').click()
        await c.getByText(latitude+', 72.821234').waitFor()
        await c.fill('[name=landmark]',place)
        await c.fill('[name=notes]','IDLE QA — '+notes)
        await c.locator('input[type=file]').last().setInputFiles(path.join(QA_PHOTOS,'4819212386.jpg'))
        await c.locator('.rf-photo img').waitFor()
        await c.click('.rf-send')
      }
      await report.waitFor()
      console.log('Received',place)
    }
    const chat=a.locator('.report-chat')
    await chat.locator('summary').first().click()
    await chat.getByRole('checkbox',{name:/Add an AI summary/}).check()
    assert.equal(await chat.getByRole('checkbox',{name:/Use on-device/}).isChecked(),false)
    const input=chat.getByLabel('Ask BlueSignal',{exact:true})
    await delay(Math.max(0,idleStart+1800000-Date.now()))
    assert.equal(requests.length,0)
    for(const [i,[q,notes,latitude,expected]] of cases.entries()){
      const place='IDLE QA '+(i+1)
      await input.fill(q)
      const response=a.waitForResponse(r=>r.url()===origin+'/api/copilot',{timeout:20000})
      const start=Date.now()
      await input.press('Enter')
      const res=await response
      assert.equal(res.status(),200)
      const data=await res.json()
      const turn=chat.locator('article').nth(i)
      const answer=turn.locator('.copilot-answer')
      await answer.waitFor({timeout:15000})
      const elapsed=Date.now()-start
      console.log(JSON.stringify({place,start:new Date(start).toISOString(),elapsed,first:data.first,
        tokens:data.tokens,inferenceMs:data.ms,underThreeSeconds:elapsed<=3000}))
      assert.ok(data.tokens>0)
      assert.match(data.text,expected)
      assert.ok((await answer.innerText()).includes(data.text))
      assert.ok((await answer.innerText()).includes('Server'))
      const source=turn.locator('.citations button').filter({hasText:place})
      assert.ok((await source.innerText()).includes('IDLE QA — '+notes))
      const id=(await source.locator('strong').innerText()).split(' ')[0]
      await answer.getByRole('button',{name:new RegExp(place)}).click()
      const details=a.locator('.ops-details').filter({hasText:place})
      await details.waitFor()
      const text=await details.innerText()
      assert.ok(text.startsWith(id+' ') && text.includes(notes) && text.includes(latitude+', 72.821234'))
      console.log('Verified source',id,place,data.text)
      assert.equal(requests.length,i+1)
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('idle-copilot.cjs')));process.exitCode=1})
