import {serverSummary} from '../utils/serverSummary'
import {fastAnswer} from '../utils/fastAnswer'
import React,{useState,useRef,useEffect} from 'react'
import {practiceSearch,api} from './Intelligence'
import CopilotEvaluation from './CopilotEvaluation'
import {createSession} from '../utils/copilotSession'

export default function ReportChat({rows,demo,open,updated,status}){
  const [draft,setDraft]=useState('')
  const [history,setHistory]=useState([])
  const [progress,setProgress]=useState('')
  const [refining,setRefining]=useState(false)
  const [enabled,setEnabled]=useState(false)
  const [local,setLocal]=useState(!import.meta.env.PROD || location.origin!=='https://blue-signal.vercel.app')
  const [session]=useState(createSession)
  const request=useRef()
  const busy=!!progress && !refining
  useEffect(()=>()=>{request.current?.abort();session.release()},[session])
  function visit(s){
    const row=rows?.find(r=>r.id===s.id)
    if(!row)return
    open(row)
    requestAnimationFrame(()=>document.querySelector('.ops-feed')?.scrollIntoView({block:'center'}))
  }
  async function ask(value){
    const question=value.trim()
    if(!question || !rows)return
    request.current?.abort()
    setRefining(false)
    const start=performance.now()
    const controller=request.current=new AbortController()
    const {signal}=controller
    setProgress('Searching this report snapshot…')
    setDraft('')
    const last=history.at(-1)
    const turn={question,stamp:updated?.toLocaleTimeString(),status}
    try{
      const result=await fastAnswer({question,rows,previous:last?.sources.map(s=>s.id),
        lookup:async (q,timeout)=>demo?practiceSearch(q,rows,timeout):(await api('/semantic',timeout,q)).matches
      },signal)
      if(signal.aborted)return
      setRefining(false)
      turn.ms=Math.round(performance.now()-start)
      const run=enabled && result.sources.length>0 && !result.countOnly
      setHistory(h=>[...h.slice(-4),{...turn,...result}])
      if(!run)return
      setRefining(true)
      const patch=changes=>setHistory(h=>h.map((entry,i)=>i===h.length-1?{...entry,...changes}:entry))
      try{
        setProgress('Generating with SmolLM2…')
        const lines=local?await session.generate(question,result.sources,signal,setProgress)
          :await serverSummary(question,result.sources,demo?sessionStorage.getItem('practice-authority'):localStorage.getItem('token'),signal)
        if(!signal.aborted)patch({local,elapsed:Math.round(performance.now()-start),...(lines.length?{lines}:{blocked:true,notice:'No generated answer passed the source checks. Review the original reports below.'})})
      }catch{
        if(!signal.aborted)patch({local,elapsed:Math.round(performance.now()-start),failed:true,notice:local?'Local AI unavailable.':'Server AI unavailable. You can select on-device mode and retry.'})
      }
    }catch{
      if(!signal.aborted)setHistory(h=>[...h.slice(-4),{...turn,message:'Search unavailable. Try a status count or a location in the feed.',sources:[]}])
    }finally{
      if(request.current===controller){request.current=null;setRefining(false);setProgress('')}
    }
  }
  return <details className="intel report-chat">
    <summary>Ask BlueSignal <small>AI Copilot · {demo?'Practice data':'Live report feed'}</small></summary>
    <p>Ask about a location, an incident or the last few hours. Check the cited reports before acting.</p>
    <label className="copilot-mode">
      <input type="checkbox" checked={enabled} disabled={busy} onChange={e=>{
        setEnabled(e.target.checked)
        if(!e.target.checked){
          request.current?.abort()
          session.release()
        }
      }}/>
      <span>Add an AI summary in the background
        <small>{local?'On-device SmolLM2 downloads about 140 MB on first use.':'BlueSignal processes your question and one report excerpt on its server. No model download.'} Check the summary against its source.</small>
      </span>
    </label>
    {enabled && <label className="copilot-mode">
      <input type="checkbox" checked={local} disabled={!!progress} onChange={e=>{
        session.release()
        setLocal(e.target.checked)
      }}/>
      <span>Use on-device generation only <small>Keeps generation in this browser. First use can take longer.</small></span>
    </label>}
    <CopilotEvaluation history={history}/>
    <div aria-live="polite" className="turns">
      {history.map((turn,i)=><article key={i}>
        <b>{turn.question}</b>
        <small>{turn.status} · Feed updated {turn.stamp}{turn.searchMode && ' · '+turn.searchMode}</small>
        <div className="cp-direct">
          {turn.sources.length>0 && <strong>Report answer · {turn.ms} ms</strong>}
          <p>{turn.message}</p>
        </div>
        {turn.lines && <div className="copilot-answer">
          <strong>AI answer · SmolLM2 · {turn.local?'Device':'Server'} · {(turn.elapsed/1000).toFixed(1)} s</strong>
          {!turn.local && turn.lines[0]?.tokens>0 && <small>
            {turn.lines[0].first?'First generation on this server':'Model already loaded'} · {turn.lines[0].tokens} tokens generated including retries
          </small>}
          {turn.lines.map(({index,text})=>{
            const s=turn.sources[index]
            return <p key={index}>{text}{' '}
              <button type="button" disabled={!rows?.some(r=>r.id===s.id)} onClick={()=>visit(s)}>
                [{index+1}] {s.place || 'Report'} · {s.verified?'Verified':'Unverified'}
              </button></p>
          })}
        </div>}
        {!!turn.sources.length && <div className="cp-rate">Helpful?
          {['Yes','No'].map(value=><button type="button" key={value} aria-pressed={turn.rating===value}
            onClick={()=>setHistory(h=>h.map(t=>t===turn?{...t,rating:t.rating===value?null:value}:t))}>{value}</button>)}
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
      {progress && <p role="status">{refining?'Optional AI summary · ':''}{progress} <button type="button" onClick={()=>{
        request.current?.abort()
        request.current=null
        setRefining(false)
        setProgress('')
      }}>Stop</button></p>}
    </div>
    <div className="prompts">
      {['How many reports are verified?','Show high urgency reports','Where is water entering homes?','Reports in the last 6 hours'].map(q=>
        <button key={q} disabled={busy || !rows} onClick={()=>ask(q)}>{q}</button>)}
      {!!history.length && <button disabled={busy} onClick={()=>{request.current?.abort();setHistory([])}}>Clear chat</button>}
    </div>
    <form onSubmit={e=>{e.preventDefault();ask(draft)}}>
      <input aria-label="Ask BlueSignal" placeholder="Ask about a place, incident or report status" maxLength={240}
        value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button disabled={!rows || !draft.trim()}>Ask</button>
    </form>
  </details>
}
