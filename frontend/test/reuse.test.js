import test from 'node:test'
import assert from 'node:assert/strict'
import {signature,distance,compare} from '../src/utils/reuse.js'
test('location gaps require two valid pins',()=>{
  const point={latitude:25,longitude:80}
  assert.equal(distance(point,point),0)
  assert.equal(distance(point,{}),null)
  assert.equal(distance(point,{latitude:91,longitude:80}),null)
  assert.ok(distance(point,{...point,latitude:26})>110)
  assert.ok(distance(point,{...point,latitude:25.001})<2)
})
test('flat scenes abstain except on byte identity',()=>{
  const photo={kind:'photo',digest:'a',hashes:[signature(Array(72).fill(0))]}
  assert.equal(compare(photo,photo),'Identical upload')
  assert.equal(compare(photo,{...photo,digest:'b'}),null)
})
test('videos require two corresponding matches',()=>{
  const h=signature(Array.from({length:72},(_,i)=>i%2*255))
  const a={kind:'video',hashes:[h,h,h]}
  assert.equal(compare(a,{...a,hashes:[h,null,null]}),null)
  assert.equal(compare(a,{...a,hashes:[h,h,null]}),'Similar video')
})
