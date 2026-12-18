export const versions={text:'distilbert-hybrid-v2',photo:'clip-vit-b32-v1'}
export const labels={
  text:['flooding or rising water','drainage or rain concerns','an unrelated topic'],
  photo:['a flooded street or submerged buildings','a river, lake or sea','a dry street or unrelated scene','a screenshot, text or document']
}
export const size=100
export function metrics({tp,fp,fn}){
  const ratio=(a,b)=>b?a/b:null
  return {precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)}
}

function block(items,kind){
  return {
    from:items.at(-1).time,to:items[0].time,
    mean:items.reduce((s,r)=>s+r.score,0)/size,
    counts:labels[kind].map(label=>items.filter(r=>r.label===label).length)
  }
}
export function monitor(rows,kind){
  const scores=[]
  for(const r of rows){
    const s=r.browser_analysis?.[kind]
    if(s?.model!==versions[kind] || !labels[kind].includes(s.label) ||
      !Number.isFinite(s.score) || s.score<0 || s.score>1)continue
    const time=Date.parse(s.analyzed_at)
    if(Number.isFinite(time))scores.push({time,id:r.id,label:s.label,score:s.score})
  }
  scores.sort((a,b)=>b.time-a.time || String(a.id).localeCompare(String(b.id)))
  const blocks=[]
  for(let i=0;i+size<=scores.length && blocks.length<6;i+=size)
    blocks.push(block(scores.slice(i,i+size),kind))
  const changes=blocks.slice(1).map((before,i)=>{
    const recent=blocks[i]
    const distance=recent.counts.reduce((n,c,j)=>n+Math.abs(c-before.counts[j]),0)/(2*size)
    const delta=recent.mean-before.mean
    return {distance,delta,flag:distance>=.2 || Math.abs(delta)>=.1-1e-10}
  })
  return {count:scores.length,blocks,changes}
}

// Explicitly selected practice-only fixture. Never merged with the feed.
export function example(){
  return Array.from({length:300},(_,i)=>{
    const browser_analysis={}
    for(const kind of Object.keys(labels)){
      const shifted=kind==='text' && i>=200
      browser_analysis[kind]={model:versions[kind],analyzed_at:new Date(Date.UTC(2025,0,1,0,i)).toISOString(),
        label:labels[kind][i%100<(shifted?80:40)?0:1],score:shifted?.9:.72}
    }
    return {id:i,browser_analysis}
  })
}
