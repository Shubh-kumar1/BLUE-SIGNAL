import { test } from 'node:test'
import assert from 'node:assert/strict'
import { breakdown, located, sample, updateReports, urgency, verified } from '../src/utils/authority.js'

test('maps classifier labels and leaves unknown reports unclassified', () => {
  assert.deepEqual(['Urgent Panic','Alert Caution','Safe Normal',null].map(urgency_level => urgency({urgency_level})),
    ['High','Medium','Low','Unclassified'])
  assert.equal(verified({status:'pending'}),false)
})
test('invalid coordinates do not become heatmap points', () => {
  for(const latitude of [null,'',91,NaN]) assert.equal(located({latitude,longitude:0}),false)
  assert.equal(located({latitude:0,longitude:0}),true)
})
test('stream updates replace matching IDs and analytics count each report once', () => {
  const rows = updateReports([sample(1),sample(2)],{id:1,status:'verified'})
  assert.equal(rows.length,2)
  assert.equal(verified(rows[0]),true)
  assert.equal(rows[0].title,sample(1).title)
  const next = updateReports(rows,sample(3))
  assert.equal(next[0].id,3)
  assert.equal(breakdown(next,urgency).reduce((sum,[,n])=>sum+n,0),3)
})
