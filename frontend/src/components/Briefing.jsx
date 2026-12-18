import React from 'react'
import LiveBrief from './LiveBrief'
import {breakdown, urgency, verified} from '../utils/authority'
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
  </section>
}
