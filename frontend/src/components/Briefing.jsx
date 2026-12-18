import React from 'react'
import LiveBrief from './LiveBrief'
import {breakdown, urgency, verified} from '../utils/authority'
import {summary} from '../../../evaluation/vector-results.json'

const pct = (a,b) => (100*a/b).toFixed(1)+'%'
const {tp,fp,fn,tn} = summary.duplicates.combined
const {semantic,words} = summary.retrieval.All

export default function Briefing({rows,open,status,updated}) {
  const pending = rows.filter(row=>!verified(row) && urgency(row)==='High')
  const areas = breakdown(rows.filter(r=>r.location_name && r.location_name!=='Pinned location'),r=>r.location_name)
  return <section className="intel">
    <h2>Situation brief</h2>
    {!rows.length ? <p>No reports in this view.</p> : <>
      <p>{rows.filter(verified).length} of {rows.length} reports verified · {pending.length} high-urgency reports awaiting review</p>
      <LiveBrief {...{rows,open,status,updated}}/>
      {areas.length>0 && <p>Most reported locations · {areas.slice(0,3).map(([place,count])=>place+' ('+count+')').join(' · ')}</p>}
      {pending.slice(0,3).map(r=><button key={r.id} onClick={()=>{open(r);document.querySelector('.ops-feed')?.scrollIntoView()}}>
        Review #{String(r.id).slice(0,8)} · {r.location_name || r.title}
      </button>)}
      <small>Based on current filters. Multiple reports may describe one incident.</small>
    </>}
    <details style={{marginTop:16}}>
      <summary style={{cursor:'pointer'}}>AI evaluation · Development benchmark</summary>
      <p>First result correct on {semantic[0]} of 45 queries ({pct(semantic[0],45)}), compared with {words[0]} for word overlap.</p>
      <p>{['English','Hindi','Hinglish'].map(lang=>lang+' '+summary.retrieval[lang].semantic[0]+'/15').join(' · ')}</p>
      <p>Duplicate suggestions across {tp+fp+fn+tn} pairs · {pct(tp,tp+fp)} precision · {pct(tp,tp+fn)} recall</p>
      <small>Threshold tuned on synthetic examples. Live accuracy is unknown. Review each match manually.</small>
    </details>
  </section>
}
