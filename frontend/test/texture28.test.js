import test from 'node:test'
import assert from 'node:assert/strict'
import {screen,margin} from '../src/utils/texture28.js'
import model from '../src/utils/texture28.json' with {type:'json'}

test('missing texture does not authenticate or flag an image',()=>{
  for(const score of [null,undefined,NaN,Infinity])assert.equal(screen(score).synthetic,false)
  assert.equal(screen(-1,{label:'a screenshot or document',score:.91}).document,true)
})
test('local classifier has 75 finite coefficients and a fixed zero boundary',()=>{
  assert.equal(model.weights.length,75)
  assert.ok(model.weights.every(Number.isFinite))
  assert.equal(margin(model.mean,model),0)
  assert.equal(screen(.01).synthetic,true)
  assert.equal(screen(-.01).synthetic,false)
})
