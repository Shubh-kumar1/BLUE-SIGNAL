const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const ctx=await browser.newContext({viewport:{width:1440,height:980}})
 const p=await ctx.newPage()
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>console.error(e.message))
 let api=0
 await ctx.route('**/api/**',r=>{api++;return r.fulfill({json:{hotspots:[]},headers:{'access-control-allow-origin':'*'}})})
 const base='http://localhost:4195'
 const click=s=>p.getByRole('button',{name:s,exact:true}).click()
 await p.goto(base+'/auth?portal=authority',{waitUntil:'domcontentloaded'})
 await click('Try authority demo →')
 await p.locator('.ops-list button').first().waitFor()
 await p.locator('.ops-canvas canvas').waitFor()

 const heat=await p.locator('.ops-canvas canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(n=>n>0))
 assert(heat)
 await click('Pins')
 await p.selectOption('select[aria-label=Urgency]','High')
 assert.equal(await p.locator('.ops-list button').count(),Number(await p.locator('.ops-metrics b').first().innerText()))
 await p.locator('.ops-list button').first().click()
 await p.locator('.ops-details').waitFor()
 await click('Back to list')
 await click('Reset')
 await click('Heatmap')
 const download=p.waitForEvent('download')
 await click('↓ CSV')
 assert.equal((await download).suggestedFilename(),'simulated-reports.csv')
 for(const width of [1024,1280,1440,1920]){
   await p.setViewportSize({width,height:900})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 assert.equal(api,0)
 console.log('PASS demo, heatmap, filters, details, export, desktop widths')
 await p.evaluate(()=>{
   localStorage.setItem('token','local-test')
   localStorage.setItem('user',JSON.stringify({username:'test',role:'authority'}))
 })
 await p.addInitScript(()=>{
   window.EventSource=class{constructor(){window.stream=this}close(){}}
 })
 await p.goto(base+'/dashboard',{waitUntil:'domcontentloaded'})
 await p.getByText(/Polling/).waitFor()
 await p.evaluate(()=>{
   const send=(type,data)=>window.stream.onmessage({data:JSON.stringify({type,data})})
   send('snapshot',[{id:1,title:'One',latitude:19,longitude:72}])
   send('hotspot',{id:1,urgency_level:'Urgent Panic'})
   send('hotspot',{id:2,title:'Two',latitude:null,longitude:72})
 })
 await p.getByText('1 of 2 mapped').waitFor()
 assert.deepEqual(await p.locator('.ops-metrics b').allInnerTexts(),['2','1','0','1'])
 console.log('PASS fallback polling, snapshot, incremental stream, metrics, missing coordinate')
 }finally{await browser.close()}
})()
