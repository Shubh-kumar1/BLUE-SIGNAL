const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    for(const role of ['citizen','authority']){
      const context=await browser.newContext({serviceWorkers:'block'})
      let renderLogin=0,neonLogin=0
      await context.route('https://bluesignal-postgres-api.onrender.com/**',route=>{
        if(route.request().url().endsWith('/api/auth/login'))renderLogin++
        return route.abort()
      })
      const page=await context.newPage()
      page.setDefaultTimeout(30000)
      page.on('response',response=>{
        const url=new URL(response.url())
        if(url.hostname.endsWith('.neon.tech') && url.pathname==='/api/auth/login' && response.request().method()==='POST'){
          console.log(role,'Neon status',response.status())
          if(response.status()===200)neonLogin++
        }
      })
      await page.goto('https://blue-signal.vercel.app/auth?portal='+role,{waitUntil:'domcontentloaded'})
      const key='PRACTICE_'+role.toUpperCase()
      await page.fill('[name=username]',process.env[key+'_NAME'])
      await page.fill('[name=password]',process.env[key+'_PASSWORD'])
      const start=Date.now()
      await page.click('button.primary')
      await page.waitForURL('**/demo/'+role,{timeout:15000})
      const target=page.locator(role==='authority'?'.ops-list':'.rf-send')
      await target.waitFor()
      console.log(role,'click to interactive ms',Date.now()-start)
      await page.reload({waitUntil:'domcontentloaded'})
      await target.waitFor()
      assert.equal(neonLogin,1)
      assert.equal(renderLogin,0)
      await context.close()
    }
    console.log('PASS both practice roles and reloads with Render blocked')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').filter(l=>l.includes('at run')));process.exitCode=1})
