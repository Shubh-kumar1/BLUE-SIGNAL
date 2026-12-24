import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const suite=process.argv.includes('--v6')?'live50-v6':'live50-v5'
const fixture=read(suite+'.json')
const allQuestions=[...fixture.incidents.flatMap(i=>i.slice(5)),...fixture.counts.map(i=>i[1]),...fixture.refusals.map(i=>i[1])]
const count=(rows,test)=>rows.filter(test).length
const pct=(rows,p)=>rows.map(r=>r.ms).sort((a,b)=>a-b)[Math.ceil(rows.length*p)-1]
function report(name){
  const {sha,results}=read(name)
  assert.deepEqual(results.map(c=>c.q),allQuestions)
  assert.equal(new Set(allQuestions).size,50)
  const facts=results.filter(r=>r.type==='fact')
  const gen=results.filter(r=>r.text)
  const expected=results.filter(r=>r.expected.length)
  assert.ok(gen.every(r=>r.status.length===1 && r.status[0]===200))
  const groups={all:results,generated:gen,factual:facts}
  for(const k of ['en','hi','mixed','count','refuse'])groups[k]=results.filter(r=>r.lang===k||r.type===k)
  console.log(sha)
  console.table(Object.fromEntries(Object.entries(groups).map(([key,a])=>[key,{
    n:a.length,pass:count(a,r=>r.ok),median:pct(a,.5),p95:pct(a,.95),max:pct(a,1),over3s:count(a,r=>r.ms>3000)
  }])))
  console.log({expectedSources:expected.length,exact:count(expected,r=>r.exact),
    generated:gen.length,exactGenerated:count(gen,r=>r.exact&&r.link?.startsWith('[1]')),
    normalizedMatch:count(gen,r=>r.grounded),firstMs:results[0].ms})
  for(const r of gen.filter(r=>!r.grounded))console.log('Review',r.q,r.text)
}
report(suite+'-first.json')
if(!process.argv.includes('--first'))report(suite+'-retest.json')
