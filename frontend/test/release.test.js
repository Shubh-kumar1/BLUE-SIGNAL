import test from 'node:test'
import assert from 'node:assert/strict'
import {requireGreen} from '../release.mjs'

const sha = 'a'.repeat(40)
const run = {head_sha:sha,head_branch:'main',event:'push',status:'completed',conclusion:'success'}
const response = (...runs) => ({ok:true,json:async()=>({workflow_runs:runs})})
const wait = async()=>{}

test('production waits for the exact main push after a transient failure', async()=>{
  const results = [{ok:false,status:503},response({...run,status:'in_progress'}),response(run)]
  await requireGreen(sha, async()=>results.shift(), wait)
  assert.equal(results.length,0)
})
test('reject failed, cancelled or missing revisions',async()=>{
  for (const conclusion of ['failure','cancelled']) {
    await assert.rejects(requireGreen(sha,async()=>response({...run,conclusion}),wait),/ended/)
  }
  await assert.rejects(requireGreen('',undefined,wait),/Missing/)
})
test('ignore other branches, PRs and stale successful commits',async()=>{
  await assert.rejects(requireGreen(sha,async()=>response(
    {...run,head_sha:'b'.repeat(40)}, {...run,event:'pull_request'}, {...run,head_branch:'ci/test'}
  ),wait),/window/)
})
