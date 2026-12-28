import {fuse} from '../frontend/src/utils/fusion24.js'
import assert from 'node:assert/strict'
const start=performance.now()
let conflicts=0,correct=0,abstain=0
for(let i=0;i<256;i++){
  const state=[0,2,4,6].map(n=>(i>>n)&3)
  const row={}
  for(const [k,name] of ['text','photo','video','audio'].entries()){
    const visual=k===1 || k===2
    const labels=visual?['','a flooded street or submerged buildings','a dry street or unrelated scene','a river, lake or sea']:
      ['','flooding or rising water','an unrelated topic','drainage or rain concerns']
    const sample={label:labels[state[k]],score:0.6+0.09*k}
    if(state[k])row[name]=k===2?[sample,sample,sample]:sample
  }
  const expected=state.includes(1)&&state.includes(2)
  const result=fuse(row)
  if(expected)conflicts++
  if(expected===result.conflict)correct++
  if(result.support===null)abstain++
  assert.equal(result.support===null,state.filter(x=>x===1||x===2).length<2)
  assert.equal(expected,result.conflict)
}
console.log({cases:256,correct,conflicts,abstain,ms:performance.now()-start})
