import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {fastAnswer} from '../frontend/src/utils/fastAnswer.js'
import {evidence,checkedGeneration} from '../frontend/src/utils/copilot.js'
import {generate} from '../frontend/api/copilot.mjs'
const file=name=>new URL(name,import.meta.url)
const dataset=process.argv[5]||'copilot50'
assert.ok(['copilot50','heldout','unseen-v2','unseen-v3'].includes(dataset))
const {incidents,counts,refusals}=JSON.parse(readFileSync(file(dataset+'.json')))
const rows=incidents.map(([location_name,urgency_level,verified,description],i)=>({id:i+1,location_name,urgency_level,verified,description}))
const questions=incidents.flatMap(([, , , ,facts,...queries],i)=>queries.map((question,j)=>({
  question,lang:['en','hi','mixed'][j],expected:[i+1],facts,type:'fact'
}))).concat(counts.map(([lang,question,expected])=>({question,lang,expected,type:'count'})),
  refusals.map(([lang,question])=>({question,lang,expected:[],type:'abstain'})))
assert.equal(new Set(questions.map(c=>c.question)).size,50)
const ask=(question,lookup)=>fastAnswer({question,lookup,rows},new AbortController().signal)
const terms=[]
for(const {question} of questions)await ask(question,async q=>{terms.push(q);return []})
const vectors=terms.length?JSON.parse(execFileSync(process.argv[3]||'python',[fileURLToPath(file('chat.py'))],
  {input:JSON.stringify([rows.map(r=>r.description),terms])})):[]
const cases=[]
for(const c of questions){
  const start=performance.now()
  const r=await ask(c.question,async q=>vectors[terms.indexOf(q)].rows.map(h=>({...h,id:h.id+1})))
  const ids=r.sources.map(s=>s.id)
  for(const s of r.sources)assert.equal(s.excerpt,rows[s.id-1].description)
  const exact=ids.slice().sort((a,b)=>a-b).join()===c.expected.join()
  const attempts=[]
  let text=null,source=null
  if(ids.length && !/\b(how many|count|total)\b/i.test(c.question) && !r.countOnly){
    const [item]=evidence(r.sources)
    if(item){
      text=await checkedGeneration(c.question,item,async q=>{
        const out=await generate(q,item,process.argv[2])
        attempts.push(out.text)
        return out.text
      })
      if(text)source=ids[item.index]
    }
  }
  const ms=+(performance.now()-start).toFixed(2)
  const words=text?.toLowerCase().match(/[a-z]+/g)||[]
  const correct=exact && (c.type==='abstain'? !ids.length : c.type==='count'?
    !attempts.length && r.message.startsWith(c.expected.length+' matching report'):
    source===c.expected[0] && c.facts.split(' ').every(w=>words.includes(w)))
  cases.push({...c,ids,exact,answer:r.message,attempts,text,source,correct,ms})
}
const metrics=list=>{
  const times=list.map(x=>x.ms).sort((a,b)=>a-b)
  return {n:list.length,correct:list.filter(x=>x.correct).length,exact:list.filter(x=>x.exact).length,
    generated:list.filter(x=>x.text).length,median:times[Math.ceil(times.length/2)-1],p95:times[Math.ceil(times.length*.95)-1],max:times.at(-1)}
}
const summary={all:metrics(cases),...Object.fromEntries(['en','hi','mixed','fact','count','abstain'].map(k=>[k,metrics(cases.filter(c=>c.type===k||c.lang===k))])),inference:metrics(cases.filter(c=>c.attempts.length))}
console.table(summary)
writeFileSync(file(dataset+'-'+process.argv[4]+'.json'),JSON.stringify({summary,cases},null,2)+'\n')
