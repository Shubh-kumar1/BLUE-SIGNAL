// Run from frontend after npm run build with playwright-core and Chrome installed.
const {chromium}=require('playwright-core')
;(async()=>{
const b=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
try{
const p=await b.newPage({serviceWorkers:'block'})
p.setDefaultTimeout(5500)
let role
p.on('pageerror',e=>console.log(e.message))
await p.route('**/*',r=>{
const u=new URL(r.request().url())
if(u.hostname==='localhost')return r.fulfill({path:'dist'+(u.pathname.startsWith('/assets/')?u.pathname:'/index.html')})
if(u.pathname.includes('login'))return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{user:{role,practice:true},token:'fixture',expires:Math.floor(Date.now()/1000)+3600}})
return r.abort()})
async function check(name,selector){
 await p.waitForSelector(selector)
 for(const width of [1440,1024,768,390,320]){
 await p.setViewportSize({width,height:890});await p.waitForTimeout(120)
 const info=await p.evaluate(()=>[document.documentElement.scrollWidth,...Array.from(document.querySelectorAll('button,input,select,h1,.rf-panel,.ops-card')).filter(e=>e.getBoundingClientRect().right>innerWidth+2&&!e.closest('.leaflet-container')).map(e=>e.className||e.innerText?.slice(0,18)).slice(0,5)])
 console.log(name,width,...info)
 if(info[0]>width || info.length>1)throw Error("Overflow on "+name)
 }}
await p.goto('http://localhost:4173/')
await check('landing','.sample')
for(role of ['citizen','authority']){
 await p.goto('http://localhost:4173/auth?portal='+role)
 await check('login','.access')
 await p.getByText('New here?',{exact:false}).click()
 await check('signup','.access')
 await p.getByText('Already registered?',{exact:false}).click()
 await p.fill('[name=username]','fixture')
 await p.fill('[name=password]','fixture')
 await p.click('.password-toggle')
 if(await p.locator('[name=password]').getAttribute('type')!=='text')throw Error('password')
 await p.click('.primary')
 await check(role,role==='citizen'?'.rf-send':'.ops-grid')
}
}finally{await b.close()}})()
