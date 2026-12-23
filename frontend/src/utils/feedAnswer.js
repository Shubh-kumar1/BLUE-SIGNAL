import {filterLanguage,isCount,restrictedIntent} from './queryLanguage.js'
import {rank} from './hybrid.js'
import { risky } from './copilot.js'
import { urgency, verified } from './authority.js'

const empty = message => ({message,sources:[]})
const words = s => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()

export async function retrieve({question, rows, lookup, previous, preview, localOnly}) {
  if(risky(question))return empty('I can describe report evidence only. I can’t give safety advice, change reports or access secrets.')
  const duration=question.match(/\b(?:in |from |during )?(?:the )?(?:last|past)\s+(\d{1,3})\s+(hours?|days?)\b/i)
  if(duration && Number(duration[1])===0)return empty('Choose a positive time range.')
  const raw=words(duration?question.replace(duration[0],' '):question)
  if(restrictedIntent(raw))return empty('I can only describe the current feed. I can’t forecast, give safety advice or change records.')
  const q=filterLanguage(raw)
  if (!q || /\b(forecast|predict|tomorrow|safe|route|evacuate|weather|instructions|password|delete|approve|verify|yesterday|today|hours?|days?)\b/.test(q))
    return empty('I can only describe reports in this feed. I can’t predict conditions, advise on safety or change records.')
  const follow = /^(and |what about |how many of |which of |only )/.test(q) && /\b(them|those|ones|verified|pending|unverified|high)\b/.test(q)
  if (follow && !previous?.length) return empty('Ask about a report or location first.')
  const pending = /\b(unverified|pending|awaiting review|not verified)\b/.test(q)
  const confirmed = !pending && /\b(verified|confirmed)\b/.test(q)
  const level = q.match(/\b(high|low|medium|urgent|critical)\b/)?.[1]
  const id = question.match(/#([\w-]+)/)?.[1]
  const placeKey=name=>name?filterLanguage(words(name)):''
  const locations = [...new Set(rows.map(r=>placeKey(r.location_name)).filter(Boolean))]
    .filter(n=>(' '+q+' ').includes(' '+words(n)+' ')).sort((a,b)=>b.length-a.length)
  const place = locations[0]
  const now=Date.now()
  const range=duration?Number(duration[1])*(duration[2].toLowerCase().startsWith('day')?86400000:3600000):null
  const stamp=r=>new Date(r.created_at ?? r.createdAt ?? NaN).getTime()
  let candidates = rows.filter(r=>
    (!range || (stamp(r)<=now && stamp(r)>=now-range)) &&
    (!follow || previous.includes(r.id)) && (!id || String(r.id)===id) &&
    (!place || placeKey(r.location_name)===place) && (!pending || !verified(r)) &&
    (!confirmed || verified(r)) &&
    (!level || urgency(r).toLowerCase()=== (['urgent','critical'].includes(level)?'high':level)))
  const topic = (' '+q+' ').replace(place?' '+words(place)+' ':'__',' ')
    .replace(/\b(what|about|the|is|are|there|of|them|ones|those|and|only|which|where|how|many|show|list|me|all|any|in|at|near|for|do|we|have|reports?|floods?|incidents?|give|summary|situation|overview|latest|recent|high|low|medium|priority|urgency|critical|urgent|verified|confirmed|pending|unverified|not|awaiting|review|right|now|status|count|please)\b/g,' ').trim()
  if(!place && /^(?:show |list |how many )?(?:flood )?reports (?:in|at|near) /i.test(q)) return empty('No matching location in this feed.')
  if(/\b(latest|recent|newest)\b/.test(q)) candidates.sort((a,b)=>stamp(b)-stamp(a))
  const semantic = !id && !!topic
  if(!semantic && !place && !id && !level && !confirmed && !pending && !follow &&
     !/\b(summary|overview|reports?|incidents?|situation|floods?)\b/.test(q))
    return empty('Ask about a location, urgency or verification status.')
  let searchMode=semantic?'Semantic search':'Feed filters'
  let needsSearch=false
  if(semantic && candidates.length){
    const quick=rank(topic,candidates)
    if(quick.length && preview)preview(quick[0].row)
    let ranked
    if(!localOnly){
      try{
        const hits=await lookup(level || pending || confirmed || place || follow || duration ? topic : question.trim().toLowerCase())
        ranked=rank(topic,candidates,hits)
        if(quick.length)searchMode='Hybrid search'
      }catch{
        // Keep the filtered snapshot available when semantic retrieval fails.
      }
    }
    if(!ranked){
      const keywords=words(topic).split(' ').filter(t=>t.length>2)
      const exact=keywords.length?candidates.filter(r=>{
        const text=' '+words([r.title,r.description,r.location_name].join(' '))+' '
        return keywords.every(t=>text.includes(' '+t+' '))
      }):[]
      const phrases=exact.filter(row=>[row.title,row.description,row.location_name].some(
        field=>field && (' '+words(field)+' ').includes(' '+words(topic)+' ')))
      ranked=exact.length?(phrases.length?phrases:exact).map(row=>({row,score:1})):quick
      searchMode=exact.length?'Exact keywords':'Local concepts'
      if(!ranked.length)return {...empty('No local match. Semantic search may still be starting. Try a place or report status.'),needsSearch:true}
      // Re-ranking identical evidence at one named place cannot improve the summary.
      const identical=place && quick.length>1 && quick.every(({row})=>
        row.description && row.description===quick[0].row.description && row.title===quick[0].row.title)
      needsSearch=!exact.length && (!identical && quick.length>1 || quick[0].score<.40)
    }
    const cutoff=Math.max(.28,(ranked[0]?.score||0)-.08)
    candidates=ranked.filter(x=>x.score>=cutoff).slice(0,5).map(x=>x.row)
  }
  if(!candidates.length && needsSearch)return {...empty('No close local match. Try another term.'),needsSearch:true}
  if(!candidates.length) return empty('No matching reports found in this feed. New reports may still be indexing.')
  const docs = candidates.map(r=>({
    pageContent:(r.description || r.title || '').slice(0,220),
    metadata:{id:r.id,place:r.location_name,verified:verified(r),level:urgency(r),truncated:(r.description||r.title||'').length>220}
  }))
  return {docs,semantic,searchMode,needsSearch,countOnly:isCount(raw)}
}

export function compose(input){
  if(!input.docs)return input
  const {docs,semantic}=input
  const places=[...new Set(docs.map(d=>d.metadata.place).filter(Boolean))].slice(0,3)
  const scope=semantic?'potential matches (up to five, ranked by relevance)':'matching report'+(docs.length===1?'':'s')
  const confirmed=docs.filter(d=>d.metadata.verified).length
  const high=docs.filter(d=>d.metadata.level==='High').length
  let message=`${docs.length} ${scope} in this snapshot. ${confirmed} verified, ${high} high urgency.`
  if(places.length)message+=' Locations include '+places.join(', ')+'.'
  const overview=message
  if(semantic && docs[0].pageContent){
    message+=' Closest report #'+docs[0].metadata.id+' reads “'+docs[0].pageContent+'”'
  }
  return {message,overview,countOnly:input.countOnly,searchMode:input.searchMode,sources:docs.map(d=>({...d.metadata,excerpt:d.pageContent}))}
}

