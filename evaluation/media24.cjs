// Use only synthetic fixtures. Same loopback build as video23.cjs.
// Arguments: speech WAV with a flood description, synthetic WebM, isolated Chrome profile.
const {server,posts,device,btn,chromium,host}=require('./outage22.cjs')
const assert=require('node:assert/strict')
const path=require('node:path')
async function run(){
  server.listen(47222,'127.0.0.1')
  const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  let reviewer
  try{
    const p=await device(browser,24)
    const data={photo:Buffer.alloc(0),video:Buffer.alloc(0),audio:Buffer.alloc(0)}
    await p.locator('input[accept="audio/*"]').setInputFiles(process.argv[2])
    await p.locator('input[accept="video/*"]').setInputFiles(process.argv[3])
    await p.locator('input[accept="image/*"]').last().setInputFiles({
      name:'blank.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(()=>{
        const c=document.createElement('canvas')
        c.getContext('2d').fillText('Synthetic document',30,50)
        return c.toDataURL().split(',')[1]
      }),'base64')})
    await p.getByAltText('Selected flood photo').waitFor()
    await p.locator('[name=notes]').fill('There is no flooding here.')
    await btn(p,'Save offline').click()
    await btn(p,'Share by QR').waitFor()
    assert.equal(posts.length,0)
    await p.route(host+'/api/videos/**',async r=>{
      assert.equal(posts.length,1)
      const url=new URL(r.request().url())
      assert.ok(url.pathname.startsWith('/api/videos/1/'))
      const kind=url.searchParams.get('kind')||'video'
      if(r.request().method()==='PUT'){
        assert.equal(+url.searchParams.get('offset'),data[kind].length)
        data[kind]=Buffer.concat([data[kind],r.request().postDataBuffer()])
      }
      await r.fulfill({json:{offset:data[kind].length}})
    })
    await p.context().setOffline(false)
    await p.getByText(/Attachment delivered/).waitFor({timeout:30000})
    await p.getByRole('button',{name:'Remove local attachment'}).first().waitFor({state:'detached',timeout:40000})
    assert.equal(posts.length,1)
    assert.doesNotMatch(posts[0],/filename=/)
    assert.match(posts[0],/25\.000000/)
    const title=posts[0].match(/Media PVA · [^\r\n]+/)[0]
    for(const [k,b] of Object.entries(data)){assert.ok(b.length);console.log(k,b.length)}
    reviewer=await chromium.launchPersistentContext(path.resolve(process.argv[4]),{channel:'chrome',headless:true,serviceWorkers:'block'})
    const a=await reviewer.newPage()
    await a.addInitScript(host=>{
      localStorage.setItem('user',JSON.stringify({id:33,role:'authority',username:'synthetic'}))
      localStorage.setItem('session-api',host)
      localStorage.setItem('token','synthetic')
    },host)
    await a.route(host+'/empty',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await a.goto(host+'/empty')
    const text=await a.evaluate(script=>new Promise((resolve,reject)=>{
      const model=new Worker('/assets/'+script,{type:'module'})
      model.onmessage=({data})=>{
        if(data.error)reject(Error(data.error))
        if(data.label){model.terminate();resolve(data)}
      }
      model.onerror=()=>reject(Error('text worker'))
      model.postMessage({kind:'text',input:'There is no flooding here.'})
    }),require('node:fs').readdirSync('frontend/dist/assets').find(f=>f.startsWith('analysis.worker')))
    console.log('Written text',text)
    await a.route('**/*',r=>{
      const url=new URL(r.request().url())
      if(url.origin!==host)return /(^|\.)huggingface\.co$|\.hf\.co$/.test(url.hostname)?r.continue():r.abort()
      if(url.pathname==='/dashboard')return r.fulfill({path:'frontend/dist/index.html',contentType:'text/html'})
      if(url.pathname==='/api/auth/authority/hotspots')return r.fulfill({json:{hotspots:[{
        id:1,title,description:'There is no flooding here.',latitude:25,longitude:80,can_verify:true,
        created_at:new Date().toISOString(),browser_analysis:{text}},...Array.from({length:11},(_,i)=>({
        id:10+i,title:'Media PV · Nearby '+i,latitude:25,longitude:80,description:'Near',
        created_at:new Date().toISOString(),browser_analysis:{text}})),{
        id:2,title:'Media PV · Earlier',description:'Earlier report',latitude:26,longitude:80,
        created_at:new Date().toISOString(),browser_analysis:{text}}]}})
      if(url.pathname.startsWith('/api/videos/')){
        const k=url.searchParams.get('kind')
        return r.fulfill({body:data[k],contentType:{photo:'image/jpeg',video:'video/webm',audio:'audio/wav'}[k]})
      }
      return r.continue()
    })
    a.on('pageerror',e=>console.log(e.message))
    await a.goto(host+'/dashboard',{waitUntil:'domcontentloaded'})
    await a.locator('.ops-list').getByText(title,{exact:true}).first().click({timeout:15000})
    const audit=a.locator('[aria-label="Source checks"]')
    await btn(a,'Check for reuse').click()
    await audit.getByText(/24 comparisons/).waitFor({timeout:420000})
    console.log(await audit.innerText())
    assert.equal(await audit.getByText(/Identical upload.*Check GPS/).count(),2)
    const panel=a.locator('[aria-label="Evidence comparison"]')
    await btn(a,'Check evidence').click()
    await panel.locator('audio').waitFor({timeout:480000})
    await btn(a,'Recheck evidence').waitFor({timeout:480000})
    console.log(await panel.innerText())
    await panel.getByText(/Conflicting signals/).waitFor({timeout:3000})
    assert.equal(await panel.locator('video,audio,img').count(),3)
    assert.equal(await panel.getByText(/Frame [123] ·/).count(),3)
    assert.equal(await panel.getByText(/No reliable result/).count(),0)
  }finally{await browser.close();await reviewer?.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
