import fs from 'node:fs'
import assert from 'node:assert/strict'
import {trial,evaluate} from '../frontend/src/utils/activeLearning.js'

const rows=JSON.parse(fs.readFileSync('ci/phase21.json'))
assert.equal(rows.length,300)
const train=rows.slice(0,100)
function benchmark(test){
  const result=trial(train,test,'photo')
  const probe=evaluate(test.map(x=>({...x,flood:x.probe})))
  assert.ok(result.after.fp<result.before.fp)
  assert.equal(result.after.fn,result.before.fn)
  assert.equal(result.eligible,false)
  return {...result,probe}
}
const validation=benchmark(rows.slice(100,200))
const stress=benchmark(rows.slice(200))
assert.equal(validation.after.recall,1)
const results={validation,stress}
const path='evaluation/phase21-results.json'
if(process.argv.includes('--record'))fs.writeFileSync(path,JSON.stringify(results,null,2)+'\n')
else assert.deepEqual(results,JSON.parse(fs.readFileSync(path)))
console.log(results)
