import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fuse} from '../src/utils/fusion24.js'
const wet={label:'flooding or rising water',score:0.92}
const dry={label:'a dry street or unrelated scene',score:0.78}
test('explicit denial versus positive audio flags conflict without assigning a score',()=>{
  for(const text of ['There is no flooding here.', 'यहाँ बाढ़ नहीं है।','Yahan paani nahi hai']){
    const r=fuse({text:{label:'drainage or rain concerns',score:0.91},audio:wet},{text})
    assert.equal(r.conflict,true)
    assert.equal(r.support,null)
  }
  assert.equal(fuse({audio:wet},{text:'No flooding yesterday, but rising today.'}).conflict,false)
})
test('single report with conflicting media cannot hide minority evidence',()=>{
  const r=fuse({text:wet,audio:wet,photo:dry,video:[dry,dry,dry]})
  assert.equal(r.conflict,true)
  assert.equal(r.count,4)
  assert.ok(Math.abs(r.support-0.92/1.7)<0.0001)
})
test('split video flags internal conflict, no directional vote',()=>{
  const r=fuse({video:[dry,{label:'a flooded street or submerged buildings',score:0.71}]})
  assert.equal(r.conflict,true)
  assert.equal(r.support,null)
})
test('invalid, low, unavailable and neutral scores abstain',()=>{
  for(const x of [undefined,'Unavailable',{...wet,score:NaN},{...wet,score:1.2},{...wet,score:0.54},
    {label:'a river, lake or sea',score:0.98}]){
    assert.equal(fuse({text:wet,photo:x}).support,null)
  }
})
test('silent track cannot supply a text vote',async()=>{
  const {speechSamples}=await import('../src/utils/media24.js')
  await assert.rejects(speechSamples(new Blob([new Uint8Array(64044)])))
})
