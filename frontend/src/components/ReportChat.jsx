import React,{useState,useRef,useEffect} from 'react'
import {practiceSearch,api} from './Intelligence'
import {createSession} from '../utils/copilotSession'

export default function ReportChat({rows,demo,open,updated,status}){
  const [draft,setDraft]=useState('')
  const [history,setHistory]=useState([])
  const [progress,setProgress]=useState('')
  const [enabled,setEnabled]=useState(false)
  const [session]=useState(createSession)
  const request=useRef()
  const busy=!!progress
  useEffect(()=>()=>{request.current?.abort();session.release()},[session])
  function visit(s){
    const row=rows?.find(r=>r.id===s.id)
    if(!row)return
    open(row)
    requestAnimationFrame(()=>document.querySelector('.ops-feed')?.scrollIntoView({block:'center'}))
  }
  async function ask(value){
    const question=value.trim()
    if(!question || request.current || !rows)return
    const controller=request.current=new AbortController()
    const {signal}=controller
    setProgress('Searching this report snapshot…')
    setDraft('')
    const last=history.at(-1)
    const turn={question,stamp:updated?.toLocaleTimeString(),status}
    try{
      const {answer}=await import('../utils/reportChat')
      const result=await answer({question,rows,previous:last?.sources.map(s=>s.id),
        lookup:async q=>demo?practiceSearch(q,rows):(await api('/semantic',
          AbortSignal.any([signal,AbortSignal.timeout(12000)]),q)).matches})
      if(signal.aborted)return
      const run=enabled && result.sources.length>0 && !/\b(how many|count|total)\b/i.test(question)
      setHistory(h=>[...h.slice(-4),{...turn,...result}])
      if(!run)return
      const patch=changes=>setHistory(h=>h.map((entry,i)=>i===h.length-1?{...entry,...changes}:entry))
      try{
        const lines=await session.generate(question,result.sources,signal,setProgress)
        if(!signal.aborted)patch(lines.length?{lines}:{notice:'No generated answer passed the source checks. Review the original reports below.'})
      }catch{
        if(!signal.aborted)patch({notice:'Local AI unavailable. Showing the report evidence instead.'})
      }
    }catch{
      if(!signal.aborted)setHistory(h=>[...h.slice(-4),{...turn,message:'Search unavailable. Try a status count or a location in the feed.',sources:[]}])
    }finally{
      if(request.current===controller){request.current=null;setProgress('')}
    }
  }
  return <details className="intel report-chat">
    <summary>Ask BlueSignal <small>AI Copilot · {demo?'Practice data':'Live report feed'}</small></summary>
    <p>Ask about a location, an incident or the last few hours. Check the cited reports before acting.</p>
    <label className="copilot-mode">
      <input type="checkbox" checked={enabled} disabled={busy} onChange={e=>{
        setEnabled(e.target.checked)
        if(!e.target.checked)session.release()
      }}/>
      <span>Generate answers with Qwen 2.5
        <small>On this device · About 520 MB on first use. May download again if uncached. Counts come directly from the feed. AI summaries may be wrong.</small>
      </span>
    </label>
    <div aria-live="polite" className="turns">
      {history.map((turn,i)=><article key={i}>
        <b>{turn.question}</b>
        <small>{turn.status} · Feed updated {turn.stamp}{turn.searchMode && ' · '+turn.searchMode}</small>
        <p>{turn.lines?turn.overview:turn.message}</p>
        {turn.lines && <div className="copilot-answer">
          <strong>AI answer · Qwen 2.5</strong>
          {turn.lines.map(({index,text})=>{
            const s=turn.sources[index]
            return <p key={index}>{text}{' '}
              <button type="button" disabled={!rows?.some(r=>r.id===s.id)} onClick={()=>visit(s)}>
                [{index+1}] {s.place || 'Report'} · {s.verified?'Verified':'Unverified'}
              </button></p>
          })}
        </div>}
        {turn.notice && <small>{turn.notice}</small>}
        {turn.sources.length>0 && <details open={i===history.length-1}>
          <summary>Sources ({turn.sources.length})</summary>
          <div className="citations">{turn.sources.map((s,j)=>{
            const row=rows?.find(r=>r.id===s.id)
            return <button key={s.id} disabled={!row} onClick={()=>visit(s)}>
              <strong>#{String(s.id).slice(0,8)} · {s.place || 'Unnamed location'} [{j+1}]</strong>
              <small>{s.verified?'Verified':'Unverified'} · {s.level} urgency {row?'':'· No longer in feed'}</small>
              <span>{s.excerpt}{s.truncated?'…':''}</span>
            </button>
          })}</div>
        </details>}
      </article>)}
      {busy && <p role="status">{progress} <button type="button" onClick={()=>{
        request.current?.abort()
        request.current=null
        setProgress('')
      }}>Stop</button></p>}
    </div>
    <div className="prompts">
      {['How many reports are verified?','Show high urgency reports','Where is water entering homes?','Reports in the last 6 hours'].map(q=>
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
