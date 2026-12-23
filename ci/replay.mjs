import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {assess} from '../frontend/src/utils/multimodal.js'
import {labels} from '../frontend/src/utils/evaluation.js'

const rows = JSON.parse(readFileSync(new URL('validation.json', import.meta.url)))
assert.equal(rows.length, 100)
let hits = 0, falseAlarms = 0, positives = 0
for (const row of rows) {
  assert.ok([0,1].includes(row.truth))
  for (const key of ['text','photo']) {
    assert.ok(labels[key].includes(row[key].label))
    assert.ok(Number.isFinite(row[key].score) && row[key].score >= 0 && row[key].score <= 1)
  }
  positives += row.truth
  if (assess({},row).floodFlag) {
    if (row.truth) hits++
    else falseAlarms++
  }
}
assert.equal(positives, 50)
console.log({hits,falseAlarms,recall:hits/positives,precision:hits/(hits+falseAlarms)})
assert.ok(hits >= 48 && falseAlarms <= 4, 'Review rule regressed against the frozen validation set')

