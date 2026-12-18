import test from 'node:test'
import assert from 'node:assert/strict'
import {example,metrics,monitor} from '../src/utils/evaluation.js'

test('Binary metrics and undefined denominators',()=>{
  assert.deepEqual(metrics({tp:3,fp:1,fn:2}),{precision:.75,recall:.6,f1:6/9})
  assert.deepEqual(metrics({tp:0,fp:0,fn:0}),{precision:null,recall:null,f1:null})
})
test('Incomplete window never reports stability',()=>{
  assert.equal(monitor(example().slice(0,199),'text').changes.length,0)
  assert.equal(monitor(example().slice(0,200),'text').changes[0].flag,false)
})
test('Timestamp order, historical windows and model separation',()=>{
  const rows=example().reverse()
  const {changes}=monitor(rows,'text')
  assert.equal(changes[0].flag,true)
  assert.equal(changes[0].distance,.4)
  assert.equal(changes[1].flag,false)
  assert.equal(monitor(rows,'photo').changes[0].flag,false)
})
test('Verification, malformed data, old versions and pending jobs do not count',()=>{
  const rows=example().slice(0,5)
  const [a,b,c,d,e]=rows.map(r=>r.browser_analysis.text)
  a.score=null;b.analyzed_at='invalid';c.model='old';d.label='other';e.score=1.01
  assert.equal(monitor([...rows,{verified:true},{analysis_status:'queued'}],'text').count,0)
})
test('An exact score threshold triggers even without label drift',()=>{
  const rows=example().slice(0,200)
  for(const row of rows.slice(100))row.browser_analysis.photo.score=.82
  const c=monitor(rows,'photo').changes[0]
  assert.equal(c.distance,0)
  assert.equal(c.flag,true)
})
