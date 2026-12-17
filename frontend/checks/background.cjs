// Run against vite preview on port 4191 or set CHECK_ORIGIN to a deployed build.
// All API uploads are intercepted. Pass logout to check cancellation.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launchPersistentContext('',{channel:'chrome',permissions:['geolocation','background-sync'],geolocation:{latitude:19.01,longitude:72.82,accuracy:5}})
 try{
 const base=process.env.CHECK_ORIGIN || 'http://localhost:4191'
 const ctx=b
 const p=await ctx.newPage()
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>console.log(e.message))
 let calls=0, body=''
 let closed = false
 let fromWorker = false
 await ctx.route('**/api/**', async route => {
   const req = route.request()
   if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'POST,GET'}})
   if (req.method() === 'GET') return route.fulfill({json:{posts:[]}})
   fromWorker = !!req.serviceWorker()
   calls++
   body = req.postDataBuffer()?.toString('latin1') || ''
   console.log('upload', {closed, fromWorker, calls})
   return route.fulfill({status:202,headers:{"Access-Control-Allow-Origin":"*"},json:{post_id:9}})
 })
 const control = await ctx.newPage()
 const cdp = await ctx.newCDPSession(control)
 let registrationId
 cdp.on('ServiceWorker.workerRegistrationUpdated', ({registrations})=>{
   for (const reg of registrations) if(reg.scopeURL===base+'/') registrationId=reg.registrationId
 })
 await cdp.send('ServiceWorker.enable')
 await p.goto(base+'/auth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
 await p.evaluate(()=>{
   localStorage.setItem('user','{"role":"citizen","id":111,"username":"test"}')
   localStorage.setItem('token','local-only')
 })
 await p.goto(base+'/report',{waitUntil:'domcontentloaded'})
 await p.locator('.rf-map').waitFor()
 const file=await p.locator('h1').screenshot()
 const click=s=>p.getByText(s,{exact:true}).first().click()
 await ctx.setOffline(true)
 await click('Use my location')
 await p.getByText('19.010000, 72.820000').waitFor()
 await click('Road blocked')
 await p.locator('input[type=file]').last().setInputFiles({name:'test.png',mimeType:'image/png',buffer:file})
 await p.locator('.rf-photo img').waitFor()
 await click('Save offline')
 await p.getByText('Saved offline',{exact:true}).waitFor()
 await p.getByText(/Background sync scheduled/).waitFor()
 console.log('tags',await p.evaluate(async()=> (await navigator.serviceWorker.ready).sync.getTags()))
 if (process.argv.includes('logout')) {
   await click('Sign out')
   await p.waitForURL('**/auth')
 }
 await p.close()
 closed=true
 assert.equal(calls,0)
 await ctx.setOffline(false)
 for (let attempt=0; !calls && attempt<25; attempt++) await control.waitForTimeout(200)
 if(process.argv.includes('logout')){
   console.log('Checking a late sync event after logout')
   await cdp.send('ServiceWorker.dispatchSyncEvent',{origin:base,registrationId,tag:'blue-signal-reports',lastChance:false})
   await control.waitForTimeout(1500)
 }
 if(process.argv.includes('logout')) assert.equal(calls,0)
 else {
   assert.equal(calls,1)
   assert(fromWorker)
   await control.waitForTimeout(500)
   assert.equal(calls,1)
   for(const v of ['19.010000','72.820000','Road blocked','image/jpeg'])assert(body.includes(v),v)
 }
 console.log('PASS closed tab',process.argv.slice(2))
 }finally{await b.close()}
})()
