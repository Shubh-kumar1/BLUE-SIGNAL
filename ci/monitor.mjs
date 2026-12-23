import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

const page = readFileSync(new URL('../backend/app/monitor.html',import.meta.url),'utf8')
const parser = page.match(/function jobData\(metrics\) \{[\s\S]*?\n\}/)[0]
const read = runInNewContext('('+parser+')')
for (const value of ['1', '1.0', '1e0']) {
  assert.equal(read('bluesignal_jobs_available '+value).online,true)
}
assert.equal(read('bluesignal_jobs_available 0.0').online,false)
assert.equal(read('').online,false)
assert.equal(read('bluesignal_jobs_available 1.0').p95,'—')
assert.equal(read('bluesignal_job_p95_seconds 0.0').p95,'0.00 s')
assert.equal(read('bluesignal_job_p95_seconds 2.156').p95,'2.16 s')
