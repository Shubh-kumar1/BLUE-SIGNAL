import {answer} from '../frontend/src/utils/reportChat.js'
import {evidence,generateOne,grounded} from '../frontend/src/utils/copilot.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const require=createRequire(new URL('../frontend/package.json',import.meta.url))
const {env,pipeline}=require('@huggingface/transformers')
env.allowRemoteModels=false
const data=JSON.parse(readFileSync(new URL('retrieval.json',import.meta.url)))
const rows=data.map(([description],id)=>({id,description}))
const queries=data.flatMap(r=>r.slice(1))
const terms=[]
for(const question of queries)await answer({question,rows,lookup:q=>{terms.push(q);return []}})
const output=JSON.parse(execFileSync(process.argv[3]||'python',[fileURLToPath(new URL('chat.py',import.meta.url))],
  {input:JSON.stringify([rows.map(r=>r.description),terms])}))
const begin=performance.now()
const model=await pipeline('text-generation',resolve(process.argv[2]).replaceAll('\\','/'),{dtype:'q8',device:'cpu',session_options:{intraOpNumThreads:3,interOpNumThreads:1}})
const loadMs=Math.round(performance.now()-begin)
const cases=[]
for(const [i,question] of queries.entries()){
  const {sources}=await answer({question,rows,lookup:q=>output[terms.indexOf(q)].rows})
  const start=performance.now(),lines=[]
  for(const item of evidence(sources)){
    const text=await generateOne(model,question,item)
    const id=sources[item.index].id
    assert.equal(rows[id].description,item.text)
    lines.push({id,text,accepted:grounded(text,item)})
  }
  const result={question,target:Math.floor(i/3),sources:sources.map(s=>s.id),lines,ms:Math.round(performance.now()-start)}
  cases.push(result)
  console.log(JSON.stringify(result))
}
const timed=cases.filter(c=>c.lines.length).map(c=>c.ms).sort((a,b)=>a-b)
const summary={loadMs,total:cases.length,retrievedTarget:cases.filter(c=>c.sources.includes(c.target)).length,
  attempted:timed.length,displayed:cases.filter(c=>c.lines.some(l=>l.accepted)).length,
  displayedFromTarget:cases.filter(c=>c.lines.some(l=>l.accepted&&l.id===c.target)).length,
  medianMs:timed[Math.ceil(timed.length*.5)-1],p95Ms:timed[Math.ceil(timed.length*.95)-1]}
console.log(summary)
writeFileSync(new URL('copilot-results.json',import.meta.url),JSON.stringify({summary,cases},null,2)+'\n')
await model.dispose()
