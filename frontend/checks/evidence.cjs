const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const path=require('node:path')
const fs=require('node:fs')
async function check(){
 const {build,preview}=await import('vite')
 const outDir=fs.mkdtempSync(path.join(process.env.TEMP,'evidence-'))
 await build({logLevel:'error',build:{outDir,rollupOptions:{input:path.resolve('checks/evidence.html')}}})
 const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:5298,strictPort:true}})
 const browser=await chromium.launch({channel:'chrome',downloadsPath:outDir})
 try{
  for(const offline of [false,true]){
   const page=await browser.newPage({serviceWorkers:'block'})
   let requests=0
   await page.route('https://api.open-meteo.com/**',route=>{
     requests++
     if(offline)return route.abort()
     const time=Array.from({length:25},(_,i)=>(Math.floor(Date.now()/3600000)-i)*3600)
     return route.fulfill({json:{hourly_units:{precipitation:'mm'},hourly:{time,precipitation:time.map(()=>1)}}})
   })
   await page.goto('http://127.0.0.1:5298/checks/evidence.html')
   const panel=page.getByLabel('Multimodal evidence')
   await panel.getByText(offline?'Unavailable':'24 mm',{exact:true}).waitFor({timeout:7000})
   assert.match(await panel.innerText(),/Flood signals agree/)
   assert.match(await page.locator('.score-line').first().innerText(),/Signals differ/)
   assert.match(await page.locator('.score-line').last().innerText(),/Possible flood · Signals differ/)
   const score=await page.getByRole('row').filter({hasText:'Multimodal flood flag'}).innerText()
   for(const pct of ['92.31%','96.00%','94.12%'])assert.ok(score.includes(pct))
   const agent=page.getByLabel('Incident investigation')
   await agent.getByText('Compare the scene with the description').waitFor({timeout:5000})
   await agent.getByRole('button',{name:/Show .* more checks/}).click({timeout:3000})
   await agent.getByRole('button',{name:'Similarity check #0'}).click({timeout:3000})
   assert.equal(await page.locator('#duplicate-evidence:focus').count(),1)
   await agent.getByRole('button',{name:'Report #1',exact:true}).click({timeout:3000})
   await agent.getByText('Resolve the photo and text mismatch').waitFor({timeout:3000})
   assert.equal(requests,1)
   await page.close()
  }
  console.log('PASS automatic evidence, shared grid, unavailable weather')
 }finally{await browser.close();server.httpServer.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
