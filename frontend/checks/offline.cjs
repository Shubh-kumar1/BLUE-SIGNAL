const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const ctx=await b.newContext({viewport:{width:1440,height:960},permissions:['geolocation'],geolocation:{latitude:19.01,longitude:72.82,accuracy:5}})
 const p=await ctx.newPage()
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>console.log(e.message))
 let calls=0, body=''
 await ctx.route('**/*',r=>{
   const req=r.request()
   if(req.url().startsWith('http://localhost:4191/'))return r.continue()
   if(req.url().includes('/api/')){
     calls++
     body=req.postDataBuffer()?.toString('latin1')||''
     return r.fulfill({headers:{'access-control-allow-origin':'*'},status:202,json:{post_id:9}})
   }
   return r.abort()
 })
 const click=s=>p.getByText(s,{exact:true}).first().click()
 await p.goto('http://localhost:4191/auth',{waitUntil:'domcontentloaded'})
 await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
 await click('Try demo account →')
 await p.locator('.rf-map').waitFor()
 await p.waitForTimeout(1000)

 const file=await p.locator('h1').screenshot()
 for(const demo of [true,false]){
   if(!demo){
     await p.evaluate(()=>{
       localStorage.setItem('user','{"role":"citizen","id":111,"username":"test"}')
       localStorage.setItem('token','local-only')
     })
     await p.goto('http://localhost:4191/report',{waitUntil:'domcontentloaded'})
     await p.locator('.rf-map').waitFor()
     assert.equal(await p.locator('.queue article').count(),0)
   }
   await ctx.setOffline(true)
   await click('Use my location')
   await p.getByText('19.010000, 72.820000').waitFor()
   await click('Road blocked')
   await p.locator('input[type=file]').last().setInputFiles({name:'test.png',mimeType:'image/png',buffer:file})
   await p.locator('.rf-photo img').waitFor()
   await click('Save offline')
   await p.getByText('Saved offline',{exact:true}).waitFor()
   await p.reload({waitUntil:'domcontentloaded'})
   await p.locator('.queue article img').waitFor()
   assert((await p.locator('.queue article').innerText()).includes('19.010000'))
   assert.equal(calls,0)
   await ctx.setOffline(false)
   if(demo)await p.getByText('Awaiting verification').waitFor()
   else {
     await p.locator('.queue article').waitFor({state:'detached'})
     await p.getByText(/Saved report sent/).waitFor()
     await click('Dismiss')
     await p.getByText(/Saved report sent/).waitFor({state:'detached'})
     await ctx.setOffline(true)
     await p.getByText('Save offline',{exact:true}).waitFor()
     await ctx.setOffline(false)
     await p.getByText('Send flood report →',{exact:true}).waitFor()
     await p.reload({waitUntil:'domcontentloaded'})
     await p.locator('.rf-map').waitFor()
     assert.equal(await p.locator('.queue article').count(),0)
   }
   assert.equal(calls,demo?0:1)
   console.log('PASS offline reload and reconnect',demo?'demo':'citizen')
 }
 for(const v of ['19.010000','72.820000','Road blocked','image/jpeg'])assert(body.includes(v),v)
 for(const width of [1024,1280,1440,1920]){
   await p.setViewportSize({width,height:900})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 console.log('PASS photo, GPS, account isolation and 4 desktop widths')
 }finally{await b.close()}
})()
