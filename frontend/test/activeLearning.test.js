import {test} from 'node:test'
import assert from 'node:assert/strict'
import {learning,examples,compare,batch,prioritize} from '../src/utils/activeLearning.js'
import {labels,versions} from '../src/utils/evaluation.js'

function row(id,{kind='photo',score=.85,flag=true,truth}={}){
  const t=new Date(Date.UTC(2026,0,1,0,id)).toISOString()
  const p={model:versions[kind],label:labels[kind][flag?0:1],score,analyzed_at:t}
  const data={[kind]:p}
  if(truth!=null)data.reviews={[kind]:{model:p.model,prediction:p.label,analyzed_at:t,
    label:labels[kind][truth?0:1],reviewed_at:t,revision:1}}
  return {id,browser_analysis:data}
}

test('invalid or superseded scores cannot enter training',()=>{
  const old=row(1,{truth:false})
  old.browser_analysis.reviews.photo.analyzed_at='obsolete'
  const bad=row(2,{truth:true})
  bad.browser_analysis.photo.model='old'
  const m=learning([old,bad,row(3,{score:NaN}),row(4,{score:2})],'photo')
  assert.equal(m.n,0)
  assert.deepEqual(m.queue.map(r=>r.id),[1])
})
test('latest label wins and modalities are isolated',()=>{
  const edit=row(7,{truth:false})
  edit.browser_analysis.reviews.photo.revision=2
  const data=[edit,row(7,{truth:true})]
  assert.equal(examples(data,'photo')[0].truth,false)
  assert.equal(learning(data,'photo').n,1)
  assert.equal(learning(data,'text').n,0)
})
test('an authority decision removes the task and raises similar errors in the queue',()=>{
  const rows=[row(1,{score:.76}),row(2,{score:.76,flag:false})]
  const feedback=Array.from({length:6},(_,i)=>row(i+3,{score:.76,flag:false,truth:true}))
  assert.equal(learning(rows,'photo').queue[0].id,1)
  const q=learning([...rows,...feedback],'photo').queue
  assert.equal(q.length,2)
  assert.equal(q[0].id,2)
  assert.match(q[0].reason,/Repeated/)
})
test('reserve an older report and avoid duplicate incident slots',()=>{
  const pool=[1,2,3,4,5,6].map(i=>row(i,{score:i===1?.99:.3}))
  const m=learning(pool,'photo')
  const tasks=batch([m,m],5)
  assert.equal(new Set(tasks.map(x=>x.id)).size,5)
  assert.equal(tasks.at(-1).id,1)
  assert.equal(batch([]).length,0)
})
test('a candidate requires adequate labels in both windows',()=>{
  const same=Array.from({length:120},(_,i)=>row(i,{truth:true}))
  assert.equal(learning(same,'photo').before,undefined)
  assert.equal(learning(same.slice(0,99),'photo').before,undefined)
})
test('only older labels determine threshold and new missed floods veto a trial',()=>{
  const data=Array.from({length:100},(_,i)=>row(i,{kind:'text',truth:i%2===0,score:i%2===0?.89:.4}))
  const first=learning(data,'text')
  assert.equal(first.train,80)
  assert.equal(first.test,20)
  assert.equal(first.before.accuracy,.5)
  assert.equal(first.after.accuracy,1)
  assert.equal(first.eligible,true)
  data[81]=row(81,{kind:'text',truth:true,score:.4})
  const second=learning(data,'text')
  assert.equal(first.threshold,second.threshold)
  assert.equal(second.after.fn,1)
  assert.ok(second.after.accuracy>second.before.accuracy)
  assert.equal(second.eligible,false)
})
test('an unresolved conflict gets review preference, never an automatic verification',()=>{
  const a=row(1)
  const b=row(2)
  b.browser_analysis.text=row(2,{kind:'text',flag:false}).browser_analysis.text
  const result=prioritize(examples([a,b],'photo'),[])
  assert.equal(result[0].id,2)
  assert.equal(b.verified,undefined)
  assert.throws(()=>compare(result,result),/Missing review/)
})
test('photo filtering needs unrelated text and vetoes even pre-existing misses',()=>{
  const data=Array.from({length:100},(_,i)=>{
    const item=row(i,{truth:i%2===0,score:i%2===0?.89:.4})
    item.browser_analysis.text={...row(i,{kind:'text'}).browser_analysis.text,label:labels.text[2]}
    return item
  })
  assert.equal(learning(data,'photo').eligible,true)
  delete data[81].browser_analysis.text
  data[83].browser_analysis.text.label=labels.text[0]
  assert.equal(learning(data,'photo').after.fp,2)
  data[80]=row(80,{flag:false,truth:true})
  assert.equal(learning(data,'photo').eligible,false)
  data[80]=row(80,{truth:true})
  data[0]=row(0,{flag:false,truth:true})
  assert.equal(learning(data,'photo').eligible,false)
})
