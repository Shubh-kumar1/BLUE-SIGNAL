// From frontend with playwright-core on NODE_PATH and a dedicated test output path.
const qualityData=require('../src/utils/quality.json')
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
async function main(){
  const {build,preview}=await import('vite')
  const dir=fs.mkdtempSync(path.join(process.env.TEMP,'copilot-'))
  const outDir=path.join(dir,'dist')
  await build({logLevel:'error',build:{outDir,rollupOptions:{input:path.resolve('checks/fast-chat.html')}}})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:5297,strictPort:true}})
  const browser=await chromium.launch({channel:'chrome',downloadsPath:dir})
  try{
    const measurements=[]
    for(let i=0;i<6;i++){
      const page=await browser.newPage({serviceWorkers:'block'})
      let remote=0
      await page.route('**/api/**',route=>{remote++;return route.abort()})
      await page.goto('http://127.0.0.1:5297/checks/fast-chat.html')
      await page.locator('.report-chat summary').first().click()
      if(i===0){
        const panel=page.locator('.cp-eval')
        await panel.locator('summary').first().click()
        const quality=panel.locator('.cp-quality')
        if(qualityData.failures.length){
        await quality.getByText('Review '+qualityData.failures.length+' failed checks').click()
        assert.equal(await quality.locator('li').count(),qualityData.failures.length)
        await quality.getByLabel('Question language').selectOption('mixed')
        assert.equal(await quality.locator('li').count(),qualityData.failures.filter(f=>f.lang==='mixed').length)
        }else assert.ok((await quality.innerText()).includes('All checks passed'))
        assert.ok((await quality.innerText()).includes(qualityData.held.all.join(' / ')))
        console.log('PASS held-out scores and language filter')
        if(process.env.QA_QUALITY_ONLY)return
        await panel.locator('summary').first().click()
      }
      const ai=i===5
      if(ai)await page.getByRole('checkbox').check()
      const input=page.getByLabel('Ask BlueSignal',{exact:true})
      for(const [n,q] of ['Hospital rooms are flooded','Clogged drains at the bazaar'].entries()){
        await input.fill(q)
        const start=Date.now()
        await input.press('Enter')
        const turn=page.locator('article').nth(n)
        await turn.locator('.citations button').filter({hasText:'COPILOT QA '+(n+1)}).waitFor()
        const text=await turn.locator('.cp-direct').innerText()
        assert.ok(text.includes(n?'vegetable market':'emergency ward'))
        const ms=Date.now()-start
        assert.ok(ms<3000)
        const result={run:i+1,question:n+1,ms}
        if(ai){
          await turn.locator('.copilot-answer button').waitFor({timeout:310000})
          result.aiMs=Date.now()-start
        }
        measurements.push(result)
        console.log(result)
      }
      assert.equal(remote,0)
      await page.locator('article').last().locator('.citations button').first().click()
      assert.equal(await page.title(),'Opened 2')
      await page.context().close()
    }
    fs.writeFileSync(path.join(process.env.TEMP,'fast-browser.json'),JSON.stringify(measurements,null,2)+'\n')
  }finally{await browser.close();server.httpServer.close()}
}
main().catch(e=>{console.error(e.message.slice(0,450));process.exit(1)})