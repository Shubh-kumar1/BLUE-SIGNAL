import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess,loadRain,contextKey,rainfall} from '../src/utils/multimodal.js'
import {labels} from '../src/utils/evaluation.js'
const hour=3600000,now=Date.UTC(2026,1,1,2,15)
const row={latitude:19.112345,longitude:72.85678,createdAt:now}
const results=(t,p)=>({text:{label:labels.text[t]},photo:{label:labels.photo[p]}})
test('Only positive text and positive scene give agreement',()=>{
 for(let i=0;i<3;i++)for(let j=0;j<4;j++){
   const {state}=assess(row,results(i,j),null,now)
   assert.equal(state==='Flood signals agree',!i&&!j)
   assert.equal(state==='Document image',j===3)
 }
 assert.equal(assess(row,results(0,2)).state,'Signals differ')
 assert.equal(assess(row,{photo:'Unavailable'}).state,'Manual review')
 assert.equal(assess(row,{}).state,'Analysis pending')
})
test('No weather for stale, future or invalid pins',()=>{
 for(const change of [{latitude:null},{longitude:190},{createdAt:now+hour},{createdAt:now-169*hour},{createdAt:'bad'}])
  assert.equal(contextKey({...row,...change},now),null)
})
test('Only completed hours through report time count, including dry hours',()=>{
 const {end}=contextKey(row,now)
 const data=new Map(Array.from({length:24},(_,i)=>[end-i*hour,0]))
 data.set(end+hour,100)
 assert.equal(rainfall(data,end),0)
 data.set(end,2.3)
 assert.equal(assess(row,results(0,0),data,now).rain,2.3)
 for(const invalid of [null,undefined,-1,NaN]){
   data.set(end,invalid)
   assert.equal(rainfall(data,end),null)
 }
})
test('Provider receives coarse grid without user data or credentials',async()=>{
 const {grid}=contextKey(row,now)
 assert.equal(grid,'19.1,72.9')
 const data=await loadRain(grid,null,async(url,opts)=>{
   assert.equal(new URL(url).searchParams.get('longitude'),'72.9')
   assert.ok(!url.includes('19.112345'))
   assert.equal(opts.credentials,'omit')
   assert.equal(opts.referrerPolicy,'no-referrer')
   return Response.json({hourly_units:{precipitation:'mm'},hourly:{time:[42],precipitation:[2]}})
 })
 assert.equal(data.get(42000),2)
 await assert.rejects(loadRain(grid,null,async()=>new Response('',{status:429})))
})

test('Visual rescue flags strong scenes without claiming text agreement',()=>{
 for(const t of [1,2]){
   for(const score of [0.7199,0.72,0.98,1,1.1,NaN,null,'0.99']){
     const r=results(t,0)
     r.photo.score=score
     const value=assess(row,r,null,now)
     const expected=[0.72,0.98,1].includes(score)
     assert.equal(value.floodFlag,expected)
     if(expected)assert.match(value.headline,/Possible flood/)
     if(t===2)assert.equal(value.state,'Signals differ')
   }
 }
 assert.equal(assess(row,results(0,0)).floodFlag,true)
 for(const p of [1,2,3]){
   const r=results(0,p)
   r.photo.score=1
   assert.equal(assess(row,r).floodFlag,false)
 }
 const r=results(1,0)
 r.photo.score=.99
 assert.equal(assess(row,{photo:r.photo}).floodFlag,false)
})
