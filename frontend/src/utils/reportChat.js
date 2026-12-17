import { RunnableSequence } from '@langchain/core/runnables'
import { Document } from '@langchain/core/documents'
import { PromptTemplate } from '@langchain/core/prompts'
import { urgency, verified } from './authority.js'

const summary = PromptTemplate.fromTemplate(
  '{count} {scope} in this snapshot. {confirmed} verified, {high} high urgency. {places}'
)
const empty = message => ({message,sources:[]})
const words = s => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()

async function retrieve({question, rows, lookup, previous}) {
  const q = words(question)
  if (!q || /\b(forecast|predict|tomorrow|safe|route|evacuate|weather|instructions|password|delete|approve|verify|yesterday|today|hours?|days?)\b/.test(q))
    return empty('I can only describe reports in this feed. I can’t predict conditions, advise on safety or change records.')
  const follow = /^(and |what about |how many of |which of |only )/.test(q) && /\b(them|those|ones|verified|pending|unverified|high)\b/.test(q)
  if (follow && !previous?.length) return empty('Ask about a report or location first.')
  const pending = /\b(unverified|pending|awaiting review|not verified)\b/.test(q)
  const confirmed = !pending && /\b(verified|confirmed)\b/.test(q)
  const level = q.match(/\b(high|low|medium|urgent|critical)\b/)?.[1]
  const id = question.match(/#([\w-]+)/)?.[1]
  const locations = [...new Set(rows.map(r=>r.location_name).filter(Boolean))]
    .filter(n=>(' '+q+' ').includes(' '+words(n)+' ')).sort((a,b)=>b.length-a.length)
  const place = locations[0]
  let candidates = rows.filter(r=>
    (!follow || previous.includes(r.id)) && (!id || String(r.id)===id) &&
    (!place || r.location_name===place) && (!pending || !verified(r)) &&
    (!confirmed || verified(r)) &&
    (!level || urgency(r).toLowerCase()=== (['urgent','critical'].includes(level)?'high':level)))
  const topic = (' '+q+' ').replace(place?' '+words(place)+' ':'__',' ')
    .replace(/\b(what|about|the|is|are|there|of|them|ones|those|and|only|which|where|how|many|show|list|me|all|any|in|at|near|for|do|we|have|reports?|floods?|incidents?|give|summary|situation|overview|latest|recent|high|low|medium|urgency|critical|urgent|verified|confirmed|pending|unverified|not|awaiting|review|right|now|status|count|please)\b/g,' ').trim()
  if(!place && /^(?:show |list |how many )?(?:flood )?reports (?:in|at|near) /i.test(q)) return empty('No matching location in this feed.')
  const semantic = !id && !!topic
  if(!semantic && !place && !id && !level && !confirmed && !pending && !follow &&
     !/\b(summary|overview|reports?|incidents?|situation|floods?)\b/.test(q))
    return empty('Ask about a location, urgency or verification status.')
  if(semantic && candidates.length){
    const hits = await lookup(level || pending || confirmed || place || follow ? topic : question.trim().toLowerCase())
    const byId = new Map(candidates.map(r=>[r.id,r]))
    const eligible = hits.filter(h=>byId.has(h.id))
    const cutoff = Math.max(.28,(eligible[0]?.similarity || 0)-.08)
    candidates = eligible.filter(h=>h.similarity>=cutoff).map(h=>byId.get(h.id)).slice(0,5)
  }
  if(!candidates.length) return empty('No matching reports found in this feed. New reports may still be indexing.')
  const docs = candidates.map(r=>new Document({
    pageContent:(r.description || r.title || '').slice(0,220),
    metadata:{id:r.id,place:r.location_name,verified:verified(r),level:urgency(r)}
  }))
  return {docs,semantic}
}

async function compose(input){
  if(!input.docs)return input
  const {docs,semantic}=input
  const places=[...new Set(docs.map(d=>d.metadata.place).filter(Boolean))].slice(0,3)
  let message=await summary.format({
    count:docs.length,scope:semantic?'potential matches (up to five, ranked by relevance)':'matching report'+(docs.length===1?'':'s'),
    confirmed:docs.filter(d=>d.metadata.verified).length,
    high:docs.filter(d=>d.metadata.level==='High').length,
    places:places.length?'Locations include '+places.join(', ')+'.':''
  })
  if(semantic && docs[0].pageContent){
    message+=' Closest report #'+docs[0].metadata.id+' reads “'+docs[0].pageContent+'”'
  }
  return {message,sources:docs.map(d=>({...d.metadata,excerpt:d.pageContent}))}
}

const chain=RunnableSequence.from([retrieve,compose])
export const answer = input=>chain.invoke(input)
