import React from 'react'
import {versions,size} from '../utils/evaluation'
import {names} from '../utils/modelHealth'


const percent=n=>n==null?'—':Math.round(n*100)+'%'
const date=t=>new Date(t).toLocaleDateString()

export function HealthAlerts({models,sample=false}){
  const flagged=models.filter(m=>m.alerts.length)
  return flagged.length?<section className="health-alert" role="alert">
    <strong>{sample?'Example · ':''}Model review needed</strong>
    {flagged.map(m=><div key={m.kind}>{names[m.kind]} · {m.alerts.join(' · ')}</div>)}
    {!sample&&<a href="#model-health">Inspect metrics and disagreements ↓</a>}
  </section>:null
}

export function Accuracy({model,open}){
  const {kind,count,current,prior,history,drift}=model
  return <article className="drift-card accuracy">
    <div className="eval-line"><h3>{names[kind]}</h3>
      <b className={'drift-state '+(count<size?'waiting':model.alerts.length?'warning':'steady')}>
        {count<size?'Building baseline':model.alerts.length?'Check alerts':'Within limits'}</b></div>
    <small>{versions[kind]} · {count} reviewed of {drift.count} scored</small>
    <div className="drift-stats">
      <div>{count<size?'Preliminary':'Latest 100'}<b>{percent(current?.accuracy)}</b></div>
      <div>Prior 100<b>{percent(prior?.accuracy)}</b></div>
    </div>
    {count<2*size&&<small>{count<size?size-count+' more labels for the accuracy floor. ':''}{2*size-count} more for drop detection.</small>}
    {current&&<>
      <p>Flood class · Precision {percent(current.precision)} · Recall {percent(current.recall)} · F1 {percent(current.f1)}</p>
      <small>{current.fn} missed flood labels · {current.fp} false alarms · {current.errors.length} total label disagreements in {current.n} reviews</small>
      {current.recurring.length>0 && <details>
        <summary>Recurring corrections</summary>
        {current.recurring.map(([label,n])=><p key={label}>{n} × {label}</p>)}
        <small>Check these examples before changing the model. Only the latest review per report counts.</small>
      </details>}
      {history.length>0&&<details><summary>Accuracy history</summary>{history.map((h,i)=>
        <div key={i}><small>{date(h.from)} – {date(h.to)} · {percent(h.accuracy)}</small>
          <progress max="100" value={Math.round(100*h.accuracy)} aria-label={'Accuracy window '+(i+1)}/></div>)}</details>}
      {open&&current.errors.length>0&&<details><summary>Inspect recent disagreements</summary>
        {current.errors.slice(0,5).map(p=><button key={p.id} onClick={()=>open(p.id)}>#{p.id} · {p.prediction} → {p.label}</button>)}
      </details>}
    </>}
  </article>
}
