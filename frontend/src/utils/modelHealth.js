import {labels,versions,monitor,metrics,size,example} from './evaluation.js'

export const names={text:'DistilBERT + rules',photo:'CLIP ViT-B/32'}

function summarize(pairs,kind){
  const matrix={tp:0,fp:0,fn:0,tn:0}
  const errors=[]
  const flood=labels[kind][0]
  for(const p of pairs){
    if(p.label!==p.prediction)errors.push(p)
    const actual=p.label===flood,predicted=p.prediction===flood
    matrix[(actual===predicted?'t':'f')+(predicted?'p':'n')]++
  }
  const patterns=new Map()
  for(const {prediction,label} of errors){
    const key=prediction+' → '+label
    patterns.set(key,(patterns.get(key)||0)+1)
  }
  const recurring=[...patterns].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,3)
  return {recurring,n:pairs.length,accuracy:1-errors.length/pairs.length,errors,...matrix,...metrics(matrix),
    from:pairs.at(-1).time,to:pairs[0].time}
}

export function health(rows,kind){
  const pairs=[]
  const seen=new Set()
  for(const row of rows){
    const data=row.browser_analysis
    const p=data?.[kind],r=data?.reviews?.[kind]
    if(!r||row.id==null||seen.has(row.id)||r.model!==versions[kind]||p?.model!==r.model||
       p.label!==r.prediction||r.analyzed_at!==p.analyzed_at||!labels[kind].includes(r.label)||
       !labels[kind].includes(p.label)||!Number.isFinite(p.score)||p.score<0||p.score>1)continue
    const time=Date.parse(p.analyzed_at)
    if(!Number.isFinite(time)||!Number.isFinite(Date.parse(r.reviewed_at)))continue
    seen.add(row.id)
    pairs.push({id:row.id,time,label:r.label,prediction:p.label})
  }
  pairs.sort((a,b)=>b.time-a.time||String(a.id).localeCompare(String(b.id)))
  const history=[]
  for(let i=0;i+size<=pairs.length&&history.length<6;i+=size)
    history.push(summarize(pairs.slice(i,i+size),kind))
  const [latest,prior]=history
  const current=latest||(pairs.length?summarize(pairs,kind):null)
  const drop=prior?prior.accuracy-latest.accuracy:null
  const alerts=[]
  if(drop!=null&&drop>=.10-1e-10)alerts.push('Accuracy down '+Math.round(drop*100)+' percentage points')
  if(latest&&latest.accuracy<.80)alerts.push('Accuracy below 80%')
  const drift=monitor(rows,kind)
  if(drift.changes[0]?.flag)alerts.push('Prediction drift')
  return {kind,count:pairs.length,current,prior,drop,history,alerts,drift}
}

export function exampleReviews(){
  return example().map((row,i)=>{
    const data=row.browser_analysis
    data.reviews={}
    for(const kind of Object.keys(names)){
      const p=data[kind]
      const wrong=i%100<(kind==='text'&&i>=200?26:6)
      const label=wrong?labels[kind][p.label===labels[kind][0]?1:0]:p.label
      data.reviews[kind]={model:p.model,label,prediction:p.label,analyzed_at:p.analyzed_at,reviewed_at:p.analyzed_at}
    }
    return row
  })
}
