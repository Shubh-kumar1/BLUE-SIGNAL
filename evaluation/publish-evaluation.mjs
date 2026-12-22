import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)))
const tuning=read('heldout-release'),held=read('unseen-v4-results')
const seen=new Set([...tuning.cases,...read('unseen-v3-results').cases,...read('unseen-v2-results').cases,...read('copilot50-retest').cases].map(c=>c.question))
assert.ok(held.cases.every(c=>!seen.has(c.question)))
function summarize({cases,summary}){
  assert.equal(cases.length,50)
  assert.equal(cases.filter(c=>c.correct).length,summary.all.correct)
  const answerable=cases.filter(c=>c.expected.length)
  return {
    ...Object.fromEntries(['all','en','hi','mixed','fact','count','abstain'].map(k=>[k,[summary[k].correct,summary[k].n]])),
    sources:[answerable.filter(c=>c.exact).length,answerable.length],
    p95:Math.round(summary.inference.p95)
  }
}
const failures=held.cases.filter(c=>!c.correct).map(c=>({
  lang:c.lang,question:c.question,expected:c.expected,actual:c.ids,
  reason:!c.expected.length?'Should decline':!c.exact?'Source mismatch':c.type==='count'?'Count mismatch':!c.text?'No generated answer':'Missing detail'
}))
writeFileSync(new URL('../frontend/src/utils/quality.json',import.meta.url),
  JSON.stringify({replay:summarize(read('unseen-v4-retest')),held:summarize(held),tuning:summarize(tuning),failures},null,2)+'\n')
