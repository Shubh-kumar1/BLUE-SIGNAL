import React,{useState} from 'react'
import {labels,versions,size} from '../utils/evaluation'
import {names} from '../utils/modelHealth'
import {API_BASE_URL} from '../api/api'

const percent=n=>n==null?'—':Math.round(n*100)+'%'
const date=t=>new Date(t).toLocaleDateString()

export function ReviewLabel({row,kind,onSave}){
  const p=row.browser_analysis?.[kind]
  const saved=row.browser_analysis?.reviews?.[kind]
  const [choice,set]=useState('')
  const [status,show]=useState('')
  if(!onSave||p?.model!==versions[kind]||!p.analyzed_at)return null
  async function submit(){
    show('Saving…')
    try{
      const response=await fetch(API_BASE_URL+'/api/auth/authority/hotspots/'+row.id+'/reviews/'+kind,{
        method:'PUT',headers:{Authorization:'Bearer '+localStorage.getItem('token'),'Content-Type':'application/json'},
        body:JSON.stringify({label:choice,model:p.model,revision:saved?.revision??0}),
        redirect:'error',signal:AbortSignal.timeout(90000)
      })
      if(!response.ok)return show(response.status===409?'Review changed. Refresh before editing.':'Could not save. Check your session.')
      onSave(row.id,kind,await response.json())
      set('')
      show('Saved')
    }catch{show('Could not confirm save. Refresh before retrying.')}
  }
  return <div className="outcome">
    <label>Authority label · {kind}
      <select value={choice} disabled={status==='Saving…'} onChange={e=>{set(e.target.value);show('')}}>
        <option value="">{saved?'Recorded · '+saved.label:'Choose after reviewing evidence'}</option>
        {labels[kind].map(label=><option key={label}>{label}</option>)}
      </select>
    </label>
    <button type="button" disabled={!choice||choice===saved?.label||status==='Saving…'} onClick={submit}>{saved?'Correct label':'Save label'}</button>
    <small role="status">{status}</small>
  </div>
}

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
      {history.length>0&&<details><summary>Accuracy history</summary>{history.map((h,i)=>
        <div key={i}><small>{date(h.from)} – {date(h.to)} · {percent(h.accuracy)}</small>
          <progress max="100" value={Math.round(100*h.accuracy)} aria-label={'Accuracy window '+(i+1)}/></div>)}</details>}
      {open&&current.errors.length>0&&<details><summary>Inspect recent disagreements</summary>
        {current.errors.slice(0,5).map(p=><button key={p.id} onClick={()=>open(p.id)}>#{p.id} · {p.prediction} → {p.label}</button>)}
      </details>}
    </>}
  </article>
}
