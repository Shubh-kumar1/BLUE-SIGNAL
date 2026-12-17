import test from 'node:test'
import assert from 'node:assert/strict'
import { nextAnalysis } from '../src/utils/analysisQueue.js'

test('Automatic analysis handles the oldest missing result and resumes after a partial save', () => {
  const older = {id:1, media_url:'/api/posts/1/photo'}
  const rows = [{id:2}, older]
  assert.deepEqual(nextAnalysis(rows,false,{}), {row:older,kind:'text'})
  older.browser_analysis = {text:{label:'flooding or rising water', score:0.91}}
  assert.deepEqual(nextAnalysis(rows,false,{}), {row:older,kind:'photo'})
  assert.equal(nextAnalysis(rows,false,{1:{photo:'Unavailable'}}).row.id,2)
  older.browser_analysis.photo = {label:'a river, lake or sea', score:0.68}
  rows[0].browser_analysis = {text:older.browser_analysis.text}
  assert.equal(nextAnalysis(rows,false,{}),null)
})

test('Synthetic demo events do not trigger model downloads, but citizen practice submissions do', () => {
  assert.equal(nextAnalysis([{id:1}],true,{}),null)
  const row = {id:'practice', local:true, image:{}}
  assert.equal(nextAnalysis([row],true,{}).kind,'text')
  assert.equal(nextAnalysis([row],true,{practice:{text:{label:'test'}}}).kind,'photo')
})

test('Server jobs take priority and failed jobs resume in the browser', () => {
  const row = {id:1, media_url:'/api/posts/1/photo', analysis_status:'queued'}
  assert.equal(nextAnalysis([row],false,{}), null)
  row.analysis_status = 'processing'
  row.browser_analysis = {text:{label:'flooding or rising water'}}
  assert.equal(nextAnalysis([row],false,{}), null)
  row.analysis_status = 'failed'
  assert.equal(nextAnalysis([row],false,{}).kind, 'photo')
})
