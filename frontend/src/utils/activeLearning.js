import {labels,versions} from './evaluation.js'

export const minimum=100
const kinds=Object.keys(labels)
function valid(p,k){
  return p?.model===versions[k] && labels[k].includes(p.label) &&
    Number.isFinite(p.score) && p.score>=0 && p.score<=1 && Number.isFinite(Date.parse(p.analyzed_at))
}

// Keep only the latest matching label per incident and modality.
export function examples(rows,kind){
  const result=new Map()
  for(const row of rows){
    const data=row.browser_analysis,p=data?.[kind]
    if(row.id==null || !valid(p,kind))continue
    const r=data.reviews?.[kind]
    const reviewed=r?.model===p.model && r.analyzed_at===p.analyzed_at &&
      r.prediction===p.label && labels[kind].includes(r.label) && Number.isFinite(Date.parse(r.reviewed_at))
    const other=kind==='text'?'photo':'text'
    const flood=p.label===labels[kind][0]
    const x={id:row.id,kind,score:p.score,flood,label:p.label,
      unrelated:kind==='photo' && valid(data.text,'text') && data.text.label===labels.text[2],
      conflict:valid(data[other],other) && flood!==(data[other].label===labels[other][0]),
      time:Date.parse(p.analyzed_at),revision:reviewed?r.revision||1:0}
    if(reviewed)Object.assign(x,{truth:r.label===labels[kind][0],reviewTime:Date.parse(r.reviewed_at)})
    const prev=result.get(row.id)
    if(!prev || x.time>prev.time || (x.time===prev.time && x.revision>prev.revision))result.set(row.id,x)
  }
  return [...result.values()]
}

export function evaluate(samples,threshold=0){
  let tp=0,fp=0,tn=0,fn=0
  for(const x of samples){
    if(typeof x.truth!=='boolean')throw Error('Missing review')
    if(x.flood && x.score>=threshold)x.truth?tp++:fp++
    else x.truth?fn++:tn++
  }
  return {tp,fp,tn,fn,n:samples.length,accuracy:(tp+tn)/samples.length,
    recall:tp+fn?tp/(tp+fn):null,precision:tp+fp?tp/(tp+fp):null,
    f1:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null}
}

// One-dimensional decision stump. Never infer a new positive from missing evidence.
export function fit(training,strict=false){
  const base=evaluate(training)
  let best=base,threshold=0
  for(let i=5;i<=95;i+=5){
    const m=evaluate(training,i/100)
    if(m.recall==null || m.recall<base.recall-(strict?0:.05))continue
    if(m.accuracy>best.accuracy){
      best=m
      threshold=i/100
    }
  }
  return threshold
}

export function compare(train,test){
  const threshold=fit(train)
  const before=evaluate(test),after=evaluate(test,threshold)
  const eligible=after.accuracy>before.accuracy && after.fn<=before.fn && after.f1>=before.f1
  return {threshold,before,after,eligible}
}

// Learn only from photo alerts with unrelated text. Missing or uncertain context
// cannot remove an alert. The resulting decisions are evaluated in shadow only.
export function fitPhoto(training){
  const group=training.filter(x=>x.flood && x.unrelated===true)
  const positives=group.filter(x=>x.truth)
  if(positives.length<5)return 0
  const floor=Math.min(...positives.map(x=>x.score))
  const falseAlerts=group.filter(x=>!x.truth && x.score<floor)
  if(falseAlerts.length<3)return 0
  const last=Math.max(...falseAlerts.map(x=>x.score))
  // Round the midpoint down to a conservative 0.05 grid.
  return Math.floor((last+floor)*10)/20
}

export function photoCandidate(x,threshold){
  return x.flood && !(x.unrelated===true && x.score<threshold)
}

export function trial(train,test,kind){
  const photo=kind==='photo'
  const threshold=photo?fitPhoto(train):fit(train,true)
  const predict=x=>photo?photoCandidate(x,threshold):x.flood && x.score>=threshold
  const score=rows=>evaluate(rows.map(x=>({...x,flood:predict(x)})))
  const before=evaluate(test),after=score(test)
  const trainingMisses=score(train).fn
  const eligible=trainingMisses===0 && after.fn===0 && after.recall===1 && after.fp<before.fp
  return {threshold,before,after,eligible,trainingMisses}
}

const bucket=x=>x.label+'|'+Math.floor(x.score*4)
export function prioritize(pool,reviews){
  const stats=new Map()
  for(const r of reviews){
    const b=bucket(r)
    const s=stats.get(b)||{n:0,errors:0}
    s.n++
    if(r.truth!==r.flood)s.errors++
    stats.set(b,s)
  }
  return pool.map(x=>{
    const s=stats.get(bucket(x))
    const errorRate=((s?.errors||0)+1)/((s?.n||0)+4)
    const uncertainty=(1-x.score)/(1-1/labels[x.kind].length)
    const priority=.55*Math.min(1,uncertainty)+.3*errorRate+.15*Number(x.conflict)
    const reason=x.conflict?'Text and photo differ':s?.errors>=2?'Repeated flood-label corrections':'Lower model score'
    return {...x,priority,reason}
  }).sort((a,b)=>b.priority-a.priority||a.time-b.time||String(a.id).localeCompare(String(b.id)))
}

export function learning(rows,kind){
  const data=examples(rows,kind)
  const reviewed=data.filter(x=>x.revision).sort((a,b)=>a.reviewTime-b.reviewTime||String(a.id).localeCompare(String(b.id)))
  const queue=prioritize(data.filter(x=>!x.revision),reviewed)
  const result={kind,queue,n:reviewed.length}
  if(reviewed.length<minimum)return result
  const split=reviewed[Math.floor(reviewed.length*.8)].reviewTime
  const train=reviewed.filter(x=>x.reviewTime<split)
  const test=reviewed.filter(x=>x.reviewTime>=split)
  result.train=train.length
  result.test=test.length
  if([train,test].some(part=>[true,false].some(y=>part.filter(x=>x.truth===y).length<5)))return result
  return {...result,...trial(train,test,kind)}
}

export function batch(models,limit=6){
  // Deduplicate reports that need both labels. Reserve one slot for an older case.
  const pool=models.flatMap(m=>m.queue).sort((a,b)=>b.priority-a.priority||a.time-b.time)
  const selected=new Map()
  for(const x of pool){
    if(selected.size>=limit-1)break
    if(!selected.has(x.id))selected.set(x.id,x)
  }
  const oldest=pool.filter(x=>!selected.has(x.id)).sort((a,b)=>a.time-b.time)[0]
  if(oldest)selected.set(oldest.id,{...oldest,reason:'Age-based sample'})
  return [...selected.values()]
}
