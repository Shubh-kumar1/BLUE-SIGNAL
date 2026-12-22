import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {assess} from '../frontend/src/utils/multimodal.js'
import {metrics,labels} from '../frontend/src/utils/evaluation.js'

const rows=JSON.parse(readFileSync(process.argv[2]))
assert.equal(rows.length,100)
const states={},photo={tp:0,fp:0,fn:0,tn:0},agreement={...photo}
for(const r of rows){
  assert.ok(labels.photo.includes(r.photo.label)&&labels.text.includes(r.text.label))
  const {state}=assess({},r)
  states[state]=(states[state]||0)+1
  for(const [matrix,flag] of [[photo,r.photo.label===labels.photo[0]],[agreement,state==='Flood signals agree']]){
    matrix[(flag===Boolean(r.truth)?'t':'f')+(flag?'p':'n')]++
  }
}
const times=rows.map(r=>r.ms).sort((a,b)=>a-b)
const output={pairs:rows.length,states,photo:{...photo,...metrics(photo)},agreement:{...agreement,...metrics(agreement)},pairedInferenceMs:{median:(times[49]+times[50])/2,p95:times[94],max:times[99]}}
console.log(output)
writeFileSync(new URL('./multimodal-results.json',import.meta.url),JSON.stringify(output,null,2)+'\n')
