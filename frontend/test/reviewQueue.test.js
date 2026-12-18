import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewQueue,triage} from '../src/utils/reviewQueue.js'

test('Review queue keeps duplicates and incomplete reports visible and verified reports last',()=>{
  const row=(id,priority)=>({id,browser_analysis:{triage:{priority,duplicates:[9]}}})
  const rows=[row(1,'Standard'),{...row(2,'First'),verified:true},row(3,'Soon'),{id:4},row(5,'First'),row(6,'First')]
  assert.deepEqual(reviewQueue(rows,false).map(r=>r.id),[5,6,4,3,1,2])
  assert.equal(rows[0].id,1)
})
test('Practice ordering is isolated from production',()=>{
  const row={urgency_level:'High',analysis_status:'failed'}
  assert.equal(triage(row,true).priority,'First')
  assert.equal(triage(row,false).priority,'Manual review')
})
