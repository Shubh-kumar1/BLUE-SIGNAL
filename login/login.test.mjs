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

import {preview,reports} from './reports.mjs'
test('Preliminary cues never claim model scores',()=>{
  assert.equal(preview('Help, people trapped').priority,'First')
  assert.equal(preview('बचाओ').priority,'First')
  assert.equal(preview('Flood water is rising across the road').check,'pending')
  assert.equal(preview('Test'),null)
  assert.match(preview('Water is rising in the street').preliminary,/early text match/)
  assert.equal(preview('No flooding here'),null)
  assert.doesNotThrow(()=>preview('बारिश रुकी लेकिन गली में पानी भर गया'))
})
test('Practice and citizen tokens cannot read authority reports',async()=>{
  for(const name of ['local-test','real']){
    const {token}=await (await post(name)).json()
    const path='/api/auth/authority/hotspots'
    const res=await reports(new Request('https://example.org'+path,{headers:{authorization:'Bearer '+token}}),path,{
      key:()=>privateKey,issuer:'bluesignal-login-v1',reply:(_,status)=>status,
      sql:()=>({query:async()=>[{id:1}]})
    })
    assert.equal(res,name==='real'?403:401)
  }
})

import {deliver} from './reports.mjs'
test('Wake delivery retries an upstream error and HTML until receipt',async()=>{
  const responses=[new Response('',{status:502}),new Response('<html>'),Response.json({accepted:true})]
  const pauses=[]
  assert.equal(await deliver('test',async()=>responses.shift(),async n=>pauses.push(n)),true)
  assert.deepEqual(pauses,[2000,4000])
})

import {dispatch} from './inference.mjs'
test('Worker receives a separate signed audience and no photo or password',async()=>{
  let wakes=0
  const targets=new Set()
  await dispatch(31,privateKey,'bluesignal-login-v1',{},()=>wakes++,async(url,options)=>{
    const {payload}=await jwtVerify(options.headers.Authorization.slice(7),createPublicKey(privateKey),
      {issuer:'bluesignal-login-v1',audience:url.includes('-bsindex.')?'bluesignal-index':'bluesignal-inference',algorithms:['EdDSA']})
    targets.add(payload.aud)
    assert.equal(payload.report_id,31)
    assert.equal(options.body,undefined)
    return Response.json({completed:true})
  })
  assert.equal(wakes,0)
  assert.equal(targets.size,2)
})
test('A failed response only requeues an unclaimed initial lease',async()=>{
  for(const released of [true,false]){
    let wakes=0
    const db={query:async(sql,args)=>{
      assert.match(sql,/attempts=0/)
      assert.deepEqual(args,[32])
      return released?[{id:1}]:[]
    }}
    await dispatch(32,privateKey,'bluesignal-login-v1',db,()=>wakes++,async()=>new Response('',{status:503}))
    assert.equal(wakes,released?1:0)
  }
})
