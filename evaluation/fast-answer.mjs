import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {fastAnswer} from '../frontend/src/utils/fastAnswer.js'
import assert from 'node:assert/strict'

const data=JSON.parse(readFileSync(new URL('retrieval.json',import.meta.url)))
const rows=data.map(([description],id)=>({id,description}))
const queries=data.flatMap(r=>r.slice(1))
const terms=[]
for(const question of queries){
  await fastAnswer({question,rows,lookup:async q=>{terms.push(q);return []}},new AbortController().signal)
}
const vectors=JSON.parse(execFileSync(process.argv[2]||'python',[fileURLToPath(new URL('chat.py',import.meta.url))],
  {input:JSON.stringify([rows.map(r=>r.description),terms])}))
const results={}
for(const mode of ['available','stalled']){
  const cases=[]
  for(const [i,question] of queries.entries()){
    let semantic=false
    const start=performance.now()
    const answer=await fastAnswer({question,rows,lookup:async q=>{
      semantic=true
      if(mode==='stalled')return new Promise(()=>{})
      return vectors[terms.indexOf(q)].rows
    }},new AbortController().signal)
    const ms=+(performance.now()-start).toFixed(2)
    for(const s of answer.sources)assert.equal(s.excerpt,rows[s.id].description)
    cases.push({question,target:Math.floor(i/3),sources:answer.sources.map(s=>s.id),semantic,ms})
  }
  const times=cases.map(c=>c.ms).sort((a,b)=>a-b)
  const summary={first:cases.filter(c=>c.sources[0]===c.target).length,cited:cases.filter(c=>c.sources.length).length,
    semantic:cases.filter(c=>c.semantic).length,medianMs:times[22],p95Ms:times[42],maxMs:times.at(-1)}
  results[mode]={summary,cases}
  console.log(mode,summary)
}
writeFileSync(new URL('fast-answer-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n')
