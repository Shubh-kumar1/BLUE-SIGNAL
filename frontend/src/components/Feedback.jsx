import React,{useState} from 'react'
import {labels,versions} from '../utils/evaluation'
import {API_BASE_URL} from '../api/api'

const reasons={
  context:'Context missed',
  translation:'Language or translation',
  visibility:'Poor visibility',
  misleading:'Misleading evidence',
  other:'Other'
}

export default function Feedback({row,kind,onSave}){
  const prediction=row.browser_analysis?.[kind]
  const saved=row.browser_analysis?.reviews?.[kind]
  if(!onSave || prediction?.model!==versions[kind] || !prediction.analyzed_at)return null
  // Discard drafts on report switch, another review or a new prediction.
  const identity=[row.id,kind,prediction.analyzed_at,prediction.label,saved?.revision].join(':')
  return <Editor key={identity} {...{row,kind,onSave,prediction,saved}}/>
}

function Editor({row,kind,onSave,prediction:p,saved}){
  const [choice,setChoice]=useState('')
  const [reason,setReason]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [history,setHistory]=useState(null)
  const current=saved?.model===p.model && saved?.analyzed_at===p.analyzed_at && saved?.prediction===p.label
  const changed=choice && choice!==p.label
  const path=API_BASE_URL+'/api/auth/authority/hotspots/'+row.id+'/reviews/'+kind
  async function request(label){
    if(busy)return
    setBusy(true)
    setError('')
    try{
      const response=await fetch(path,{
        method:label?'PUT':'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000),
        headers:{Authorization:'Bearer '+localStorage.getItem('token'),'Content-Type':'application/json'},
        body:label?JSON.stringify({label,model:p.model,analyzed_at:p.analyzed_at,prediction:p.label,
          revision:saved?.revision??0,reason:label===p.label?null:reason||null}):undefined
      })
      if(!response.ok)return setError(response.status===409?'The prediction or review changed. Refresh before editing.':'Request failed. Check your session and try again.')
      const data=await response.json()
      if(label)onSave(row.id,kind,data)
      else setHistory(data.items)
    }catch{setError('Could not confirm the result. Refresh before retrying.')}
    finally{setBusy(false)}
  }
  return <div className="outcome feedback-panel">
    {current && <div role="status" className="feedback-saved">
      <b>{saved.label===p.label?'Agreed with AI':'Corrected by authority'}</b>
      <div>{saved.label}</div>
      <small>Saved · Revision {saved.revision}{saved.reason?' · '+reasons[saved.reason]:''}</small>
    </div>}
    {saved && !current && <small>Earlier feedback applies to a previous prediction.</small>}
    <label>Authority assessment · {kind}
      <select value={choice} disabled={busy} onChange={e=>{setChoice(e.target.value);setReason('');setError('')}}>
        <option value="">Choose a correction</option>
        {labels[kind].filter(l=>l!==p.label).map(l=><option key={l}>{l}</option>)}
      </select>
    </label>
    {changed && <label>Reason (optional)
      <select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}>
        <option value="">No reason selected</option>
        {Object.entries(reasons).map(([value,name])=><option key={value} value={value}>{name}</option>)}
      </select>
    </label>}
    <div className="feedback-actions">
      <button type="button" disabled={busy||current&&saved.label===p.label} onClick={()=>request(p.label)}>Agree with AI</button>
      <button type="button" disabled={busy||!changed||current&&saved.label===choice&&(saved.reason||'')===reason}
        onClick={()=>request(choice)}>Save correction</button>
    </div>
    {busy && <small role="status">Contacting review service…</small>}
    {error && <small role="alert">{error}</small>}
    {saved && <button type="button" className="feedback-history" disabled={busy} aria-expanded={!!history}
      onClick={()=>history?setHistory(null):request()}>{history?'Hide history':'Review history'}</button>}
    {history && <ol aria-label="Latest 20 feedback revisions">{history.map(r=>
      <li key={r.revision}><b>Revision {r.revision}</b> · {new Date(r.reviewed_at).toLocaleString()}
        <div>{r.prediction} → {r.label}</div>
        <small>Reviewer #{r.reviewer}{r.reason?' · '+reasons[r.reason]:''}</small>
      </li>)}</ol>}
  </div>
}
