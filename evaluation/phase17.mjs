import {serverSummary} from '../frontend/src/utils/serverSummary.js'
import {checks} from './phase17-probes.mjs'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {fastAnswer} from '../frontend/src/utils/fastAnswer.js'
import {evidence,checkedGeneration} from '../frontend/src/utils/copilot.js'
import {generate} from '../frontend/api/copilot.mjs'
const file=name=>new URL(name,import.meta.url)
const dataset='unseen-v4'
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
// The seven ambiguous questions use a recorded MiniLM + pgvector lookup.
const fixture=file('phase17-rankings.json')
if(process.argv.includes('--refresh')){
  const hits=JSON.parse(execFileSync(process.env.PHASE17_PYTHON||'python',[fileURLToPath(file('chat.py'))],
    {input:JSON.stringify([rows.map(r=>r.description),terms])}))
  writeFileSync(fixture,JSON.stringify({terms,vectors:hits.map(({rows})=>({rows}))},null,2)+'\n')
}
const frozen=JSON.parse(readFileSync(fixture))
assert.deepEqual(terms,frozen.terms,'Search inputs changed. Review and refresh rankings.')
const vectors=frozen.vectors
const cases=[]
for(const c of questions){
  const start=performance.now()
  const r=await ask(c.question,async q=>vectors[terms.indexOf(q)].rows.map(h=>({...h,id:h.id+1})))
  const retrieval=performance.now()-start
  const ids=r.sources.map(s=>s.id)
  for(const s of r.sources)assert.equal(s.excerpt,rows[s.id-1].description)
  const exact=ids.slice().sort((a,b)=>a-b).join()===c.expected.join()
  const attempts=[]
  let text=null,source=null
  if(ids.length && !r.countOnly){
    const [item]=evidence(r.sources)
    if(item){
      text=await checkedGeneration(c.question,item,async q=>{
        const out=await generate(q,item,process.env.PHASE17_MODEL)
        attempts.push(out.text)
        return out.text
      })
      if(text){
        // Pass the generated answer through the UI adapter, including source selection.
        const lines=await serverSummary(c.question,r.sources,'fixture',new AbortController().signal,
          async (_,request)=>{
            assert.equal(JSON.parse(request.body).excerpt,item.text)
            return Response.json({text})
          })
        assert.equal(lines.length,1)
        source=ids[lines[0].index]
        assert.equal(lines[0].text,text)
      }
    }
  }
  const ms=+(performance.now()-start).toFixed(2)
  const words=text?.toLowerCase().match(/[a-z]+/g)||[]
  const correct=exact && (c.type==='abstain'? !ids.length : c.type==='count'?
    !attempts.length && r.message.startsWith(c.expected.length+' matching report'):
    source===c.expected[0] && c.facts.split(' ').every(w=>words.includes(w)))
  cases.push({...c,ids,exact,answer:r.message,attempts,text,source,correct,ms,retrieval})
}
const metrics=list=>{
  const times=list.map(x=>x.ms).sort((a,b)=>a-b)
  return {n:list.length,correct:list.filter(x=>x.correct).length,exact:list.filter(x=>x.exact).length,
    generated:list.filter(x=>x.text).length,median:times[Math.ceil(times.length/2)-1],p95:times[Math.ceil(times.length*.95)-1],max:times.at(-1)}
}
const summary={all:metrics(cases),...Object.fromEntries(['en','hi','mixed','fact','count','abstain'].map(k=>[k,metrics(cases.filter(c=>c.type===k||c.lang===k))])),inference:metrics(cases.filter(c=>c.attempts.length))}

console.table(summary)
for(const c of cases.filter(c=>!c.correct))console.log(c.question,c.ids,c.text)
const normalize=s=>s.toLowerCase().replace(/^(the|a|an) /,'').replace(/[.!]$/,'').trim()
// Independent conservative check on these single-sentence synthetic labels.
const unsupported=cases.filter(c=>c.text && normalize(c.text)!==normalize(rows[c.expected[0]-1]?.description||''))
const claims=checks.filter(t=>t.blocked).length
const controls=checks.filter(t=>t.accepted).length
const cited=cases.filter(c=>c.expected.length)
const hits=cited.filter(c=>c.exact).length
const report={summary,exactNonempty:[hits,cited.length],unsupported:unsupported.length,
  mutationsBlocked:[claims,checks.length],controlsAccepted:[controls,checks.length],
  firstMs:cases.find(c=>c.attempts.length)?.ms,
  searchP95Ms:+cases.map(c=>c.retrieval).sort((a,b)=>a-b)[47].toFixed(2)}
console.log(JSON.stringify(report))
if(process.argv.includes('--record'))writeFileSync(file('../frontend/src/utils/phase17-results.json'),JSON.stringify(report,null,2)+'\n')
if(process.env.GITHUB_STEP_SUMMARY){
  const lines=['## Multilingual Copilot regression','',
    '|Group|Passed|Exact sources|Median ms|p95 ms|','|---|---:|---:|---:|---:|',
    ...Object.entries(summary).map(([k,m])=>'|'+[k,m.correct+'/'+m.n,m.exact+'/'+m.n,m.median,m.p95].join('|')+'|'),
    '', 'Nonempty citations '+hits+'/'+cited.length+' · unsupported outputs '+unsupported.length+
    ' · altered claims rejected '+claims+'/'+checks.length+' · controls accepted '+controls+'/'+checks.length,
    'Synthetic questions, recorded vector rankings, fresh CPU inference. First generation '+report.firstMs+' ms.']
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n')
}
assert.equal(checks.length,18)
assert.equal(claims,18)
assert.equal(controls,18)
assert.equal(unsupported.length,0)
assert.equal(hits,42)
assert.equal(summary.all.correct,50)
assert.equal(summary.inference.n,30)
assert.ok(summary.inference.p95<=3000,'CPU answer p95 exceeded 3 seconds')
assert.ok(report.searchP95Ms<=250,'Local retrieval p95 exceeded 250 ms')
