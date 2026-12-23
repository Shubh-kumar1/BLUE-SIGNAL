import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {estimate} from '../frontend/src/utils/outlook.js'
import {sites} from '../frontend/src/utils/river.js'
const cases=JSON.parse(readFileSync(process.argv[2]))
assert.equal(cases.length,432)
for(const [day,name,x,expected] of cases){
  const site=sites.find(s=>s.name===name)
  const {flow}=estimate(site,x,day-1)
  assert.ok(Math.abs(flow/site.threshold-expected)<1e-6)
}
console.log(cases.length,'forecasts matched')
