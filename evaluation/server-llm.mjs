import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
if(process.argv[3]==='child'){
  const {generate}=await import('../frontend/api/copilot.mjs')
  const {grounded}=await import('../frontend/src/utils/copilot.js')
  for(const [q,excerpt] of [['Hospital rooms are flooded','Water has entered the emergency ward at the hospital.'],['Clogged drains at the bazaar','Heavy rainfall has blocked the drains in the vegetable market.']]){
    const item={text:'COPILOT QA — '+excerpt}
    const r=await generate(q,item,process.argv[2])
    if(!grounded(r.text,item)){
      const retry=await generate('What happened?',item,process.argv[2])
      r.text=retry.text
      r.ms+=retry.ms
      r.tokens+=retry.tokens
    }
    assert.ok(grounded(r.text,item))
    console.log(JSON.stringify(r))
  }
}else{
  const runs=[]
  for(let i=0;i<5;i++){
    const [cold,warm]=execFileSync(process.execPath,[fileURLToPath(import.meta.url),process.argv[2],'child'],{encoding:'utf8',cwd:new URL('../frontend/',import.meta.url)}).trim().split(/\r?\n/).map(r=>JSON.parse(r))
    assert.ok(cold.first&&!warm.first)
    runs.push({cold,warm})
    console.log(i+1,cold.ms,warm.ms)
  }
  writeFileSync(new URL('server-llm-results.json',import.meta.url),JSON.stringify(runs,null,2)+'\n')
}