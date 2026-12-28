// From repo root, build frontend with VITE_API_BASE_URL=http://127.0.0.1:47222.
// Requires playwright-core and installed Chrome. Synthetic sessions, loopback API only.
const {chromium}=require('playwright-core')
const http=require('node:http'), fs=require('node:fs'), path=require('node:path')
const assert=require('node:assert/strict')
const host='http://127.0.0.1:47222',root=path.resolve('frontend/dist')
const posts=[]
const server=http.createServer(async(req,res)=>{
  if(req.url==='/api/auth/citizen/posts' && req.method==='POST'){
    const body=[]
    for await(const chunk of req)body.push(chunk)
    posts.push(Buffer.concat(body).toString())
    res.writeHead(202,{'Content-Type':'application/json'})
    return res.end(JSON.stringify({post_id:posts.length,report_id:posts.length}))
  }
  const file=path.resolve(root,'.'+(req.url==='/report'?'/index.html':req.url.split('?')[0]))
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    res.writeHead(404);return res.end()
  }
  res.setHeader('Content-Type',({'.mjs':'text/javascript','.wasm':'application/wasm','.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream')
  fs.createReadStream(file).pipe(res)
})
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
async function device(browser,id){
  const ctx=await browser.newContext({viewport:{width:390,height:844},
    geolocation:{latitude:25,longitude:80,accuracy:10},permissions:['geolocation']})
  await ctx.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():r.abort())
  const p=await ctx.newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror',err=>console.error(err.message))
  await p.addInitScript(({id,host})=>{
    localStorage.setItem('user',JSON.stringify({id,username:'synthetic'+id,role:'citizen'}))
    localStorage.setItem('session-api',host)
    localStorage.setItem('token','synthetic')
  },{id,host})
  await p.goto(host+'/report')
  await btn(p,'Emergency text').waitFor()
  await p.evaluate(async()=>{await navigator.serviceWorker.ready})
  await p.waitForFunction(()=>navigator.serviceWorker.controller)
  await btn(p,'Use my location').click()
  await p.locator('output').filter({hasText:'25.000000'}).waitFor()
  await p.locator('[name=landmark]').fill('Test gate')
  await p.getByText('Prepare offline landmarks').click()
  await btn(p,'Save landmark').click()
  await ctx.setOffline(true)
  await p.reload({waitUntil:'domcontentloaded'})
  assert.equal(await p.evaluate(()=>navigator.onLine),false)
  await p.getByText(/Offline overview/).waitFor()
  await btn(p,'Test gate').click()
  await p.locator('output').filter({hasText:'25.000000'}).waitFor()
  assert.equal(await p.locator('.leaflet-tile').count(),0)
  assert.ok(await p.locator('.leaflet-overlay-pane path').count())
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  return p
}
async function transfer(from,to){
  const img=from.locator('dialog img')
  await img.waitFor()
  const bytes=Buffer.from((await img.getAttribute('src')).split(',')[1],'base64')
  await to.locator('dialog input').setInputFiles({name:'qr.png',mimeType:'image/png',buffer:bytes})
  return bytes.length
}
async function run(){
  server.listen(47222,'127.0.0.1')
  const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  try{
    const a=await device(browser,1),b=await device(browser,2)
    await btn(a,'Battery saver').click()
    await btn(a,'Emergency text').click()
    assert.equal(await a.locator('.rf-map,form input[type=file]').count(),0)
    await a.locator('[name=notes]').fill('पानी rising at the gate')
    const t=performance.now()
    await btn(a,'Save offline').click()
    await btn(a,'Share by QR').waitFor()
    const save=performance.now()-t
    await a.reload({waitUntil:'domcontentloaded'})
    await btn(a,'Share by QR').click()
    await btn(b,'Receive by QR').click()
    const q=performance.now()
    await transfer(b,a)
    await transfer(a,b)
    await btn(b,'Save relay copy').waitFor()
    const relay=performance.now()-q
    await b.locator('dialog').getByText(/पानी rising/).waitFor()
    assert.equal(posts.length,0)
    await btn(b,'Save relay copy').click()
    await b.getByText(/Copy saved on this device/).waitFor()
    await b.reload({waitUntil:'domcontentloaded'})
    await b.locator('#queue article').getByText(/पानी rising/).waitFor()
    assert.equal(posts.length,0)
    const start=performance.now()
    await b.context().setOffline(false)
    await b.locator('#queue article').waitFor({state:'detached'})
    const reconnect=performance.now()-start
    assert.equal(posts.length,1)
    assert.match(posts[0],/Relayed copy/)
    assert.match(posts[0],/पानी rising/)
    assert.match(posts[0],/25\.000000/)
    assert.doesNotMatch(posts[0],/filename=|synthetic/)
    assert.equal(await a.locator('#queue article').count(),1)
    console.log(JSON.stringify({saveMs:Math.round(save),relayMs:Math.round(relay),reconnectMs:Math.round(reconnect),posts:posts.length}))
  }finally{await browser.close()}
}
module.exports={server,posts,device,btn,chromium,host}
if(require.main===module)run().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close())
