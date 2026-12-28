import test from 'node:test'
import assert from 'node:assert/strict'
import {copies,marker,metadata,sourceMessage} from '../src/utils/source26.js'
test('generator and editing tags are separate clues',async()=>{
  assert.match(marker('Stable Diffusion'),/Generator/)
  assert.match(marker('Adobe Photoshop'),/Editing/)
  assert.equal(marker('camera'),'')
  assert.equal(await metadata(new Blob([new Uint8Array(524288),'Adobe Firefly'])),'')
})
test('uniform pixels give no clone signal',()=>{
  assert.equal(copies(new Uint8Array(256*256),256,256),false)
})
test('translated detailed region is flagged',()=>{
  const image=Uint8Array.from({length:256*256},(_,i)=>127+120*Math.sin(i*1.71+i*i*.0001))
  for(let y=0;y<80;y++)image.copyWithin(y*256+131,y*256,y*256+80)
  assert.ok(copies(image,256,256))
})

test('a high camera match never authenticates a photo',()=>{
  assert.match(sourceMessage({label:'a natural camera photograph',score:.99}),/unverified/)
  assert.match(sourceMessage({label:'illustration',score:.92}),/Weak visual cue/)
  assert.match(sourceMessage({label:'illustration',score:.72}),/Inconclusive/)
})
