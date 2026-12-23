const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

async function main() {
  process.chdir(path.join(__dirname,'../frontend'))
  const { build, preview } = await import('../frontend/node_modules/vite/dist/node/index.js')
  const api = process.env.VITE_API_BASE_URL = 'http://127.0.0.1:18421'
  const base = 'http://127.0.0.1:14191'
  const options = {logLevel:'error',build:{outDir:process.env.LOCAL_DIST,emptyOutDir:false}}
  await build(options)
  const server = await preview({...options,preview:{port:14191,host:'127.0.0.1',strictPort:true}})
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const ctx = await browser.newContext({permissions:['geolocation'],geolocation:{latitude:19.01,longitude:72.82,accuracy:5}})
    const receiver = await browser.newPage()
    let writes = 0
    const localOnly = route => {
      const u = new URL(route.request().url())
      if (![base,api].includes(u.origin)) return route.abort()
      if (u.pathname.endsWith('/citizen/posts') && route.request().method()==='POST') writes++
      return route.continue()
    }
    await ctx.route('**/*',localOnly)
    await receiver.route('**/*',localOnly)
    await receiver.goto(base+'/auth',{waitUntil:'domcontentloaded'})
    await receiver.evaluate(({api,token})=>{
      window.received = {}
      window.polled = {}
      window.pollRequests = 0
      const poll = async () => {
        window.pollRequests++
        const response = await fetch(api+'/api/auth/authority/hotspots', {
          headers:{ Authorization:'Bearer '+token }
        })
        for(const row of (await response.json()).hotspots) window.polled[row.location_name] ??= Date.now()
      }
      poll()
      setInterval(poll,2000)
      const stream=window.stream={}
      fetch(api+'/api/auth/authority/hotspots/stream',{headers:{Authorization:'Bearer '+token}}).then(async response=>{
        const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
        let pending=''
        for(;;){
          const {done,value}=await reader.read()
          if(done)return
          const lines=(pending+value).split('\n')
          pending=lines.pop()
          for(const line of lines)if(line.startsWith('data: '))stream.onmessage({data:line.slice(6)})
        }
      })
      stream.onmessage = e=>{
        const {type,data}=JSON.parse(e.data)
        for(const row of type==='snapshot'? data : [data]) window.received[row.location_name] ??= Date.now()
        window.connected = true
      }
    },{api,token:process.env.REVIEW_TOKEN})
    await receiver.waitForFunction(()=>window.connected)
    const p = await ctx.newPage()
    p.setDefaultTimeout(15000)
    await p.goto(base+'/auth',{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await p.fill('[name=username]','citizentest')
    await p.fill('[name=password]',process.env.LOCAL_PASSWORD)
    await p.locator('button.primary').click()
    await p.locator('.rf-map').waitFor()
    const file = await p.locator('h1').screenshot()
    const click = label=>p.getByText(label,{exact:true}).first().click()
    const samples = []
    for(let i=1;i<=50;i++){
      const key='test-'+i
      await ctx.setOffline(true)
      await click('Use my location')
      await p.getByText('19.010000, 72.820000').waitFor()
      await p.fill('[name=landmark]',key)
      await click('Road blocked')
      await p.locator('input[type=file]').last().setInputFiles({name:'sample.png',mimeType:'image/png',buffer:file})
      await p.locator('.rf-photo img').waitFor()
      await click('Save offline')
      await p.getByText('Saved offline',{exact:true}).waitFor()
      await p.reload({waitUntil:'domcontentloaded'})
      await p.locator('.queue article img').evaluate(img=>img.decode())
      assert((await p.locator('.queue article').innerText()).includes(key))
      assert.equal(writes,i-1)
      const start=Date.now()
      await ctx.setOffline(false)
      await p.locator('.queue article').waitFor({state:'detached'})
      const cleared=Date.now()-start
      await receiver.waitForFunction(key=>!!window.received[key],key,{timeout:10000})
      const eventMs=await receiver.evaluate(key=>window.received[key],key)-start
      await ctx.setOffline(true)
      await p.getByText('Save offline',{exact:true}).waitFor()
      await ctx.setOffline(false)
      await p.getByText('Send flood report →',{exact:true}).waitFor()
      assert.equal(writes,i)
      samples.push({id:i,cleared,eventMs,writes,start})
      if(i%10===0) console.log('Reconnects',i)
    }
    await p.waitForTimeout(1000)
    assert.equal(writes,50)
    await receiver.waitForFunction(()=>Object.keys(window.polled).length===50,null,{timeout:8000})
    const {polled, pollRequests} = await receiver.evaluate(()=>({polled:window.polled,pollRequests:window.pollRequests}))
    for(const sample of samples){
      sample.pollMs=polled['test-'+sample.id]-sample.start
      delete sample.start
    }
    fs.writeFileSync(path.join(__dirname,'offline.json'),JSON.stringify({chrome:browser.version(),pollRequests,samples},null,2)+'\n')
  } finally {
    await browser.close()
    server.httpServer.close()
  }
}
main().catch(error=>{console.error(error.message.split('\n')[0]);process.exit(1)})
