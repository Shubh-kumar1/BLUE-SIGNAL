import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,scryptSync,createPublicKey} from 'node:crypto'
import {jwtVerify} from 'jose'
import {handle} from './index.mjs'

const {privateKey}=generateKeyPairSync('ed25519')
process.env.LOGIN_KEY=privateKey.export({type:'pkcs8',format:'pem'})
const password='test-only'
const hash='scrypt:32768:8:1$salt$'+scryptSync(password,'salt',64,{N:32768,r:8,p:1,maxmem:67108864}).toString('hex')
process.env.PRACTICE_CITIZEN_NAME='local-test'
process.env.PRACTICE_CITIZEN_HASH=hash
const post=(username,secret=password)=>handle(new Request('https://example.org/api/auth/login',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password:secret})
}),async name=>name==='real'?{id:1,username:name,role:'citizen',password:hash}:null)
const check=token=>handle(new Request('https://example.org/api/auth/practice',{headers:{authorization:'Bearer '+token}}))
test('Real accounts receive signed, scoped sessions without password data',async()=>{
  const {token,user}=await (await post('real')).json()
  assert.equal(user.password,undefined)
  const {payload}=await jwtVerify(token,createPublicKey(privateKey),{audience:'bluesignal-api',issuer:'bluesignal-login-v1'})
  assert.equal(payload.sub,'1')
  assert.equal((await check(token)).status,401)
})
test('Private practice logins do not need SQL and remain isolated',async()=>{
  const {user,token}=await (await post('local-test')).json()
  assert.equal(user.practice,true)
  assert.equal((await check(token)).status,200)
})
test('Invalid credentials rejected',async()=>{
  assert.equal((await post('real','wrong')).status,401)
  assert.equal((await post('absent')).status,401)
})
