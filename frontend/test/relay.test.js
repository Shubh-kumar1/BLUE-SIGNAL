import test from 'node:test'
import assert from 'node:assert/strict'
import {receiver, seal} from '../src/utils/relay.js'

function report(){
  return {id:crypto.randomUUID(),time:Date.now(),photo:'private',fields:{
    title:'Flood', location_name:'Gate', latitude:'25',longitude:'80',
    description:'जलभराव',token:'secret'}}
}
test('only text and coordinates cross the one-time relay',async()=>{
  const r=await receiver(false)
  const code=await seal(report(),r.code,false)
  const copy=await r.open(code)
  assert.deepEqual(Object.keys(copy).sort(),['description','latitude','location_name','longitude','title'])
  assert.match(copy.description,/जलभराव/)
  assert.doesNotMatch(JSON.stringify(copy),/private|secret/)
  await assert.rejects(r.open(code))
})
test('wrong recipient and practice pairing are rejected',async()=>{
  const r=await receiver(false)
  await assert.rejects(seal(report(),r.code,true))
  const other=await receiver(false)
  await assert.rejects(other.open(await seal(report(),r.code,false)))
})
test('expired, oversized and invalid reports stay on device',async()=>{
  const r=await receiver(false)
  for(const modify of [x=>x.time-=90000000,x=>x.fields.description='प'.repeat(400),x=>x.fields.latitude='91']){
    const item=report()
    modify(item)
    await assert.rejects(seal(item,r.code,false))
  }
})
