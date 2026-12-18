import test from 'node:test'
import assert from 'node:assert/strict'
import {explain} from '../src/utils/riverShap.js'
import {score,sites} from '../src/utils/river.js'

for(const site of sites)test('SHAP reconstructs both sides of the trigger at '+site.name,()=>{
  for(const elevated of [false,true]){
    const x=[elevated?1.6:.01,elevated?.2:0,1,3,7,site.threshold]
    const {baseline,contributions,trigger,margin}=explain(x)
    assert.equal(contributions.length,6)
    assert.ok(Math.abs(contributions.reduce((sum,v)=>sum+v,baseline)-margin)<1e-10)
    assert.ok(Math.abs(1/(1+Math.exp(-margin))-score(x))<1e-10)
    assert.equal(margin>=trigger,elevated)
  }
})
test('Missing and invalid features reject explanation',()=>{
  assert.throws(()=>explain([]))
  assert.throws(()=>explain([1,0,0,0,null,2]))
})
