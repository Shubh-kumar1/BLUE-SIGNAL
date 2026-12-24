import {fastAnswer} from '../frontend/src/utils/fastAnswer.js'
import assert from 'node:assert/strict'
import fifth from './live50-v5.json' with {type:'json'}
import sixth from './live50-v6.json' with {type:'json'}
for(const set of [fifth,sixth]){
const rows=set.incidents.map(([location_name,urgency_level,verified,description],i)=>({id:i+1,location_name,urgency_level,verified,description,title:'Flood report'}))
const questions=set.incidents.flatMap((r,i)=>r.slice(5).map(q=>[q,[i+1],false]))
for(const [,q,ids] of set.counts)questions.push([q,ids,true])
for(const [,q] of set.refusals)questions.push([q,[],false])
const failures=[]
let lookups=0
for(const [question,ids,count] of questions){
  const response=await fastAnswer({question,rows,lookup:async()=>{lookups++;return []}},new AbortController().signal)
  const actual=response.sources.map(s=>s.id).sort((a,b)=>a-b)
  if(ids.join()!==actual.join() || (ids.length && !!response.countOnly!==count))failures.push({question,actual})
}
console.log({questions:questions.length,lookups,failures})
assert.equal(questions.length,50)
assert.deepEqual(failures,[])
assert.equal(lookups,0,'These local concepts should resolve without a worker')
}
