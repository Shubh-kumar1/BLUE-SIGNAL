import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {labels} from '../frontend/src/utils/evaluation.js'
import {compare,prioritize,batch} from '../frontend/src/utils/activeLearning.js'
const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)))
const train=read('predictions.json').map(({id,label,photo})=>({
  id,truth:label===1,label:labels.photo[photo[0]],flood:photo[0]===0,score:photo[1],kind:'photo'
}))
const holdout=read('../ci/validation.json').map(({truth,photo,text},id)=>({
  id,truth:truth===1,label:photo.label,flood:photo.label===labels.photo[0],score:photo.score,
  conflict:(photo.label===labels.photo[0])!==(text.label===labels.text[0]),kind:'photo',time:id
}))
assert.equal(train.length,100)
assert.equal(holdout.length,100)
const candidate=compare(train,holdout)
const errors=rows=>rows.filter(x=>x.flood!==x.truth).length
const reviewed=train.slice()
let pool=holdout.map(({truth,...features})=>features)
const picked=[]
for(let i=0;i<4;i++){
  const ranked=prioritize(pool,reviewed)
  const ids=new Set(batch([{queue:ranked}],5).map(x=>x.id))
  for(const id of ids){
    picked.push(holdout[id])
    reviewed.push(holdout[id])
  }
  pool=pool.filter(x=>!ids.has(x.id))
}
assert.equal(new Set(picked.map(x=>x.id)).size,20)
const available=errors(holdout)
const found=errors(picked)
const result={development:train.length,validation:holdout.length,candidate,review:{
  budget:picked.length,available,expectedRandom:available*picked.length/holdout.length,
  found,firstTwenty:errors(holdout.slice(0,20)),remaining:available-found
}}
console.log(JSON.stringify(result,null,2))
const file=new URL('phase20-results.json',import.meta.url)
if(process.argv.includes('--record'))writeFileSync(file,JSON.stringify(result,null,2)+'\n')
else assert.deepEqual(result,read('phase20-results.json'))
