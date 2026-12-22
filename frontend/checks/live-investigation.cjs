// Only for disposable QA accounts on the public deployment. Default is read-only.
const {chromium}=require('playwright-core')
const path=require('node:path')
const assert=require('node:assert/strict')
const origin='https://blue-signal.vercel.app'
const marker='INVESTIGATION QA'
const {QA_PREFIX,QA_PHOTOS,QA_SUBMIT}=process.env
const coords=['19.012345','19.012745']
const files=['4819212386.jpg','5911665149.jpg']
async function run(){
  assert.match(QA_PREFIX,/^bsinv\d+$/)
  const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  try{
    const pages={}
    for(const role of ['authority','citizen']){
      const password=process.env['QA_'+role.toUpperCase()]
      assert.ok(password)
      const p=pages[role]=await browser.newPage({permissions:['geolocation'],viewport:{width:1440,height:960}})
      p.setDefaultTimeout(45000)
      await p.goto(origin+'/auth?portal='+role,{waitUntil:'domcontentloaded'})
      assert.equal(new URL(p.url()).origin,origin)
      await p.fill('[name=username]',QA_PREFIX+role[0])
      await p.fill('[name=password]',password)
      await p.click('button.primary')
      await p.waitForURL(origin+(role==='authority'?'/dashboard':'/report'),{timeout:105000})
      console.log(role,'signed in')
    }
    const {authority:a,citizen:c}=pages
    await a.locator('.ops-status').filter({hasText:/Live|Polling/}).waitFor()
    const entries=a.locator('.ops-list button').filter({hasText:marker})
    const entry=i=>entries.filter({hasText:marker+' '+(i+1)})
    if(QA_SUBMIT==='two'){
      assert.equal(await entries.count(),0)
      for(const [i,file] of files.entries()){
        if(i)await c.getByText('Report another flood').click()
        await c.context().setGeolocation({latitude:+coords[i],longitude:72.821234,accuracy:5})
        await c.getByText('Use my location').click()
        await c.getByText(coords[i]+', 72.821234').waitFor()
        await c.fill('[name=landmark]',marker+' '+(i+1))
        await c.fill('[name=notes]',marker+' TEST ONLY. Simulated flood water is rising on the road under the railway bridge.'+(i?' Drill scenario: people stranded.':'')+' No real incident.')
        await c.locator('input[type=file]').last().setInputFiles(path.join(QA_PHOTOS,file))
        await c.locator('.rf-photo img').waitFor()
        const start=Date.now()
        await c.click('.rf-send')
        await entry(i).waitFor({timeout:110000})
        console.log('automatic arrival',i+1,Date.now()-start,await a.locator('.ops-status').innerText())
      }
    }
    await entry(1).filter({hasText:'Prioritize immediate human review'}).waitFor()
    await entry(1).filter({hasText:'Possible duplicate'}).waitFor({timeout:240000})
    const ids=[]
    for(const i of [0,1]){
      const text=await entry(i).innerText()
      ids.push(text.match(/#(\d+)/)[1])
    }
    assert.notEqual(ids[0],ids[1])
    await entry(1).click()
    const agent=a.getByLabel('Incident investigation')
    for(const i of [1,0]){
      const detail=a.locator('.ops-details')
      await detail.getByText(marker+' '+(i+1),{exact:true}).first().waitFor()
      await detail.getByText(coords[i]+', 72.821234',{exact:true}).waitFor()
      await a.locator('.report-picture').evaluate(img=>img.decode())
      await a.locator('.ai-score').nth(1).waitFor()
      console.log('photo decoded, pin confirmed',ids[i],await a.locator('.ai-score').allTextContents())
      const match=a.locator('.duplicates button').filter({hasText:marker+' '+(2-i)})
      await match.waitFor()
      console.log('current match',await match.locator('small').innerText())
      await agent.locator('li').first().waitFor()
      if(i)assert.match(await agent.locator('li').first().innerText(),/immediate human review/)
      await a.locator('.fusion div').last().getByText(/^(?:[0-9.]+ mm|Unavailable)$/).waitFor({timeout:18000})
      if(await a.locator('.fusion div').last().getByText(/^[0-9.]+ mm$/).isVisible())
        await agent.getByText(/Checks run .*evidence/).waitFor()
      const more=agent.getByRole('button',{name:/Show .* more checks/})
      if(await more.isVisible())await more.click()
      await agent.getByRole('button',{name:'AI review #'+ids[i],exact:true}).click()
      assert.equal(await a.locator('#ai-review:focus').count(),1)
      console.log('recommendations',await agent.locator('li b').allTextContents())
      console.log('weather',await a.locator('.fusion div').last().innerText())
      if(i){
        await agent.getByRole('button',{name:'Report #'+ids[i],exact:true}).click()
        assert.equal(await a.locator('#incident-source:focus').count(),1)
      }
      const weather=agent.getByRole('button',{name:'Open-Meteo #'+ids[i],exact:true})
      if(await a.locator('.fusion div').last().getByText(/^[0-9.]+ mm$/).isVisible()){
        await weather.waitFor({timeout:5000})
        await weather.click()
        assert.equal(await a.locator('#ai-review:focus').count(),1)
        const mm=await a.locator('.fusion div').last().locator('b').innerText()
        assert.match(mm,/^[0-9.]+ mm$/)
        assert.ok((await agent.innerText()).includes(mm+' modeled'))
        console.log('weather source verified',ids[i])
      }
      if(i || await agent.getByText('Compare possible duplicates before counting').isVisible()){
        const related=agent.locator('li').filter({hasText:'Compare possible duplicates'})
        await related.getByRole('button',{name:'Similarity check #'+ids[i],exact:true}).click()
        assert.equal(await a.locator('#duplicate-evidence:focus').count(),1)
        await related.getByRole('button',{name:'Report #'+ids[1-i],exact:true}).click()
        await detail.getByText(marker+' '+(2-i),{exact:true}).first().waitFor()
        console.log('related source verified',ids[i],ids[1-i])
      }
    }
    console.log('PASS cited report navigation',ids[1],ids[0])
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
