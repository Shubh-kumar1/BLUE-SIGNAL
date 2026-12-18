import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rememberPractice,consumePractice} from '../src/utils/practiceSession.js'
const session={user:{practice:true,role:'authority'},token:'fixture',expires:Math.floor(Date.now()/1000)+1800}
test('Fresh private login skips exactly one matching practice check',()=>{
  rememberPractice(session)
  assert.equal(consumePractice('authority','fixture'),session.expires)
  assert.equal(consumePractice('authority','fixture'),null)
})
test('Expired, wrong role, changed token and normal login cannot grant practice',()=>{
  for(const [data,role,key] of [[session,'citizen','fixture'],[session,'authority','other'],
      [{...session,expires:1},'authority','fixture'],[{...session,user:{role:'authority'}},'authority','fixture']]){
    rememberPractice(data)
    assert.equal(consumePractice(role,key),null)
  }
})
