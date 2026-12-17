import React,{useState,useRef,useEffect} from 'react'
import {practiceSearch,api} from './Intelligence'

export default function ReportChat({rows,demo,open,updated,status}){
  const [draft,setDraft]=useState('')
  const [history,setHistory]=useState([])
  const [busy,setBusy]=useState(false)
  const request=useRef()
  useEffect(()=>()=>request.current?.abort(),[])
  async function ask(question){
    if(!question.trim() || busy || !rows)return
    setBusy(true)
    setDraft('')
    const controller=request.current=new AbortController()
    const timer=setTimeout(()=>controller.abort(),225000)
    const last=history.at(-1)
    const turn={question,stamp:updated?.toLocaleTimeString(),status}
    try{
      const {answer}=await import('../utils/reportChat')
      const result=await answer({question,rows,previous:last?.sources.map(s=>s.id),
        lookup:async q=>demo?practiceSearch(q,rows):(await api('/semantic',controller.signal,q)).matches})
      setHistory(h=>[...h.slice(-4),{...turn,...result}])
    }catch{
      setHistory(h=>[...h.slice(-4),{...turn,message:'Search unavailable. Try a status count or a location in the feed.',sources:[]}])
    }finally{clearTimeout(timer);setBusy(false)}
  }
  return <details className="intel report-chat">
    <summary>Ask BlueSignal <small>Flood intelligence · {demo?'Practice data':'All loaded reports'}</small></summary>
    <p>Answers use the full feed at the time you ask. Check report details before acting.</p>
    <div aria-live="polite" className="turns">
      {history.map((turn,i)=><article key={i}>
        <b>{turn.question}</b>
        <small>{turn.status} · Feed updated {turn.stamp}</small>
        <p>{turn.message}</p>
        {turn.sources.length>0 && <details open={i===history.length-1}>
          <summary>Sources ({turn.sources.length})</summary>
          <div className="citations">{turn.sources.map(s=>{
            const row=rows?.find(r=>r.id===s.id)
            return <button key={s.id} disabled={!row} onClick={()=>{
              open(row)
              requestAnimationFrame(()=>document.querySelector('.ops-feed')?.scrollIntoView({block:'center'}))
            }}>
              <strong>#{String(s.id).slice(0,8)} · {s.place || 'Unnamed location'}</strong>
              <small>{s.verified?'Verified':'Unverified'} · {s.level} urgency {row?'':'· No longer in feed'}</small>
              <span>{s.excerpt}</span>
            </button>
          })}</div>
        </details>}
      </article>)}
      {busy && <p>Checking reports… The first topic search may take a minute.</p>}
    </div>
    <div className="prompts">
      {['How many reports are verified?','Show high urgency reports','Where is water entering homes?'].map(q=>
        <button key={q} disabled={busy || !rows} onClick={()=>ask(q)}>{q}</button>)}
      {!!history.length && <button disabled={busy} onClick={()=>setHistory([])}>Clear chat</button>}
    </div>
    <form onSubmit={e=>{e.preventDefault();ask(draft)}}>
      <input aria-label="Ask BlueSignal" placeholder="Ask about a place, incident or report status" maxLength={240}
        value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button disabled={busy || !rows || !draft.trim()}>Ask</button>
    </form>
  </details>
}
