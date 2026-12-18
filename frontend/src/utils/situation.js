import {urgency,verified} from './authority.js'

export const modelName='Xenova/flan-t5-small'
export const options={dtype:'q8',revision:'311454e83bc784267fd7eef5940ee854144abbec'}
export const timestamp=r=>new Date(r.createdAt ?? r.created_at).getTime() || 0
export const reportText=r=>(r.description?.trim() || r.title?.trim() || '')

export function highlights(rows){
  const ordered=rows.filter(reportText).sort((a,b)=>timestamp(b)-timestamp(a))
  const priority=ordered.find(r=>urgency(r)==='High' && !verified(r))
  const seen=new Set()
  const result=[]
  for(const row of [ordered[0],priority,...ordered]){
    if(!row)continue
    const key=JSON.stringify([row.location_name,reportText(row)])
    if(seen.has(key))continue
    result.push(row)
    seen.add(key)
    if(result.length===3)break
  }
  return result
}

// Allow complete source sentences only. Keep corrections and uncertainty in context.
export function grounded(source,draft){
  const normalize=s=>s.trim().replace(/[.!]$/,'').replace(/\s+/g,' ').toLowerCase()
  if(!draft || draft.length>260 || draft.includes('?'))return ''
  const full=normalize(source)
  const candidate=normalize(draft)
  if(!candidate)return ''
  if(full===candidate)return source
  if(/\b(no|not|never|false|without|but|was|were|earlier|now|cleared|receded|unconfirmed|possibly|correction|rumou?r|may|might|update|resolved|stopped|dry)\b|n't|\?/i.test(source))return ''
  return source.split(/(?<=[.!])\s+/).find(s=>normalize(s)===candidate) || ''
}

export async function generate(model,text){
  if(!text || text.length>800 || !/^[\x00-\x7F]+$/.test(text))return ''
  const context=/[.!?]$/.test(text)?text:text+'.'
  const prompt='Answer the question using the context. Context: '+context+' Question: What is happening?'
  const [out]=await model(prompt,{max_new_tokens:40,do_sample:false})
  return grounded(text,out.generated_text)
}
