import {test} from 'node:test'
import assert from 'node:assert/strict'
import {health,exampleReviews} from '../src/utils/modelHealth.js'
import {example,labels} from '../src/utils/evaluation.js'

test('Unreviewed scores and report verification cannot produce accuracy',()=>{
 const r=health(example().map(row=>({...row,verified:true})),'text')
 assert.equal(r.current,null)
 assert.deepEqual(r.alerts,['Prediction drift'])
})
test('Example distinguishes drift, accuracy loss and stable photo model',()=>{
 const rows=exampleReviews().reverse()
 const m=health(rows,'text')
 assert.equal(m.current.accuracy,.74)
 assert.equal(m.prior.accuracy,.94)
 assert.equal(m.current.errors.length,26)
 assert.equal(m.alerts.length,3)
 assert.equal(health(rows,'photo').alerts.length,0)
})
test('Review snapshots cannot transfer to another model, prediction or timestamp',()=>{
 const rows=exampleReviews().slice(0,4)
 const r=rows.map(row=>row.browser_analysis.reviews.photo)
 r[0].model='obsolete'
 r[1].prediction='unknown'
 r[2].analyzed_at='bad'
 assert.equal(health([...rows,rows[3]],'photo').count,1)
})
test('Exactly ten points triggers only with both complete windows',()=>{
 const rows=exampleReviews().slice(0,200)
 for(let i=106;i<116;i++)rows[i].browser_analysis.reviews.photo.label=labels.photo[1]
 assert.equal(health(rows.slice(1),'photo').alerts.length,0)
 assert.deepEqual(health(rows,'photo').alerts,['Accuracy down 10 percentage points'])
})
test('Non-flood class confusion counts in exact accuracy, not flood false alarms',()=>{
 const row=exampleReviews()[99]
 row.browser_analysis.reviews.photo.label=labels.photo[2]
 const m=health([row],'photo')
 assert.equal(m.current.accuracy,0)
 assert.equal(m.current.tn,1)
 assert.equal(m.current.f1,null)
 assert.equal(m.alerts.length,0)
})

test('Recurring corrections count distinct current reviews and disappear after agreement',()=>{
  const rows=exampleReviews().filter(r=>r.browser_analysis.text.label===labels.text[0]).slice(0,2)
  for(const row of rows)row.browser_analysis.reviews.text.label=labels.text[1]
  assert.deepEqual(health([...rows,rows[0]],'text').current.recurring,[[labels.text[0]+' → '+labels.text[1],2]])
  rows[0].browser_analysis.reviews.text.label=labels.text[0]
  assert.deepEqual(health(rows,'text').current.recurring,[])
})
