import test from 'node:test'
import assert from 'node:assert/strict'
import {predict,sites,day} from '../src/utils/river.js'

const now=Date.UTC(2025,0,1)
function inputs(field,value){
  return sites.map(site=>({...site,utc_offset_seconds:0,daily_units:{[field]:field==='river_discharge'?'m³/s':'mm'},
    daily:{time:Array.from({length:8},(_,i)=>day(now,i-7)),[field]:Array(8).fill(value)}}))
}
const rain=()=>inputs('precipitation_sum',2)
const river=()=>inputs('river_discharge',100)
test('UTC rollover and no use of incomplete day',()=>{
  const q=river()
  q[0].daily.river_discharge[7]=999999
  const r=predict(q,rain(),now)[0]
  assert.equal(r.flow,100)
  assert.equal(r.rain,14)
  assert.equal(r.label,'Below trigger')
  assert.equal(day(now,-1),'2024-12-31')
})
test('Missing, stale and misplaced inputs never imply low risk',()=>{
  const p=rain()
  p[0].daily.precipitation_sum[2]=null
  p[1].daily.time.shift()
  p[2].latitude=0
  assert.ok(predict(river(),p,now).every(r=>r.label==='Unavailable'))
})
test('Elevated discharge triggers outlook',()=>{
  assert.equal(predict(inputs('river_discharge',27000),rain(),now)[0].label,'Elevated')
})
test('three independent horizons use only completed UTC days across year rollover',()=>{
  const q=river(),p=rain()
  const rows=predict(q,p,now)
  for(const row of rows){
    assert.deepEqual(row.outlook.map(d=>d.date),['2025-01-02','2025-01-03','2025-01-04'])
    for(const d of row.outlook){
      assert.ok(d.low>=0 && d.low<=d.flow && d.flow<=d.high && Number.isFinite(d.high))
      assert.equal(d.above,d.flow>=row.threshold)
    }
  }
  q[0].daily.river_discharge[7]=99999
  p[0].daily.precipitation_sum[7]=999
  assert.deepEqual(predict(q,p,now),rows)
  p[0].daily.precipitation_sum[6]=null
  assert.equal(predict(q,p,now)[0].outlook,undefined)
})
