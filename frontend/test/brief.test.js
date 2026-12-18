import {test} from 'node:test'
import assert from 'node:assert/strict'
import {highlights,generate,grounded} from '../src/utils/situation.js'
import {sample} from '../src/utils/authority.js'

test('Newest first, urgent review next, repeated wording collapsed per location',()=>{
  const a=sample(33), b={...sample(32),urgency_level:'High'}
  assert.deepEqual(highlights([sample(11),b,a]).map(r=>r.id),[33,32])
  assert.equal(highlights([]).length,0)
  assert.equal(highlights(Array.from({length:20},(_,i)=>sample(i))).length,3)
})
test('New reports replace old highlights even if sorted by similarity',()=>{
  const rows=[sample(33),sample(30)]
  assert.equal(highlights([...rows,{...sample(34),createdAt:Date.now()+1}])[0].id,34)
})
test('Reject invented locations, changed quantities and omitted corrections',()=>{
  const source='Two lanes flooded. Water now cleared.'
  for(const draft of ['Two lanes flooded.', 'Three lanes flooded.', 'London flooded.', ''])assert.equal(grounded(source,draft),'')
  assert.equal(grounded('Road not flooded.','Road flooded.'),'')
  assert.equal(grounded('Water rose 2.5 metres.','Water rose 2.'),'')
})
test('Generated highlight must resolve back to source wording',async()=>{
  let calls=0
  const model=async()=>{calls++;return [{generated_text:'road flooded'}]}
  assert.equal(await generate(model,'Road flooded. Sent by a resident.'),'Road flooded.')
  assert.equal(calls,1)
  assert.equal(await generate(model,'पानी भरा है'),'')
  assert.equal(calls,1)
})
