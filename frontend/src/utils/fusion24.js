const positive=['flooding or rising water','a flooded street or submerged buildings']
const negative=['an unrelated topic','a dry street or unrelated scene']
const names=['text','photo','video','audio']
// Direct denials prompt review, never a fabricated model confidence.
export function denial(text=''){
  return /(?:^|[.!?।]\s*)\s*(?:(?:there(?: is|'s) |i see )?no flooding(?: here| at all| right now)?|(?:this |the )?(?:street|road|area) is (?:completely )?(?:dry|not flooded)|(?:yahan |yahaan )?(?:baadh|badh|flood|paani|pani) (?:nahi|nahin|nhi)(?: hai)?|(?:यहाँ |यहां )?(?:बाढ़|बाढ|पानी) नहीं(?: है)?)\s*(?:[.!?।]|$)/iu.test(text)
}
export function fuse(values,words={}){
  const rows=names.map(kind=>{
    const result=values[kind]
    const samples=(Array.isArray(result)?result:[result]).filter(r=>r?.label &&
      Number.isFinite(r.score) && r.score>=0 && r.score<=1)
    const votes=samples.map(r=>r.score<0.55?0:positive.includes(r.label)?1:negative.includes(r.label)?-1:0)
    const pos=votes.includes(1),neg=votes.includes(-1)
    const denied=(kind==='text'||kind==='audio') && denial(words[kind])
    const mixed=pos&&(neg||denied)
    const sign=mixed?0:pos?1:neg?-1:0
    const matched=samples.filter((_,i)=>votes[i]===sign)
    const score=matched.length && !mixed ? matched.reduce((n,r)=>n+r.score,0)/matched.length : null
    return {kind,samples,sign,mixed,denied,score,weight:sign?score*matched.length/samples.length:0}
  })
  const conflict=rows.some(r=>r.mixed) || (rows.some(r=>r.sign>0)&&rows.some(r=>r.sign<0||r.denied))
  const active=rows.filter(r=>r.sign)
  // One vote per modality. Missing and ambiguous evidence abstains.
  const support=active.length<2 || rows.some(r=>r.denied||r.mixed)?null:active.reduce((n,r)=>n+(r.sign>0?r.weight:0),0)/
    active.reduce((n,r)=>n+r.weight,0)
  return {rows,conflict,support,count:active.length,headline:conflict?'Conflicting signals · review required':
    support===null?'Insufficient directional evidence':support>0?'Signals support flooding':'Flooding not established'}
}
