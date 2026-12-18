import React,{useEffect,useRef,useState} from 'react'
import {highlights,reportText,timestamp} from '../utils/situation'
import {verified,urgency} from '../utils/authority'

export default function LiveBrief({rows,open,status,updated}){
  const items=highlights(rows)
  const key=JSON.stringify(items.map(reportText))
  const [result,setResult]=useState(null)
  const [retry,setRetry]=useState(0)
  const worker=useRef(null)
  const failed=result?.error
  useEffect(()=>{
    if(failed)return
    let timer
    function fail(){
      clearTimeout(timer)
      worker.current?.terminate()
      worker.current=null
      setResult({error:true})
    }
    try{
      const w=new Worker(new URL('../situation.worker.js',import.meta.url),{type:'module'})
      worker.current=w
      w.onerror=fail
      w.onmessage=({data})=>{
        if(data.error)return fail()
        clearTimeout(timer)
        setResult(data)
      }
      timer=setTimeout(fail,240000)
      return ()=>{clearTimeout(timer);w.terminate();worker.current=null}
    }catch{fail()}
  },[retry,failed])
  useEffect(()=>{
    const id=setTimeout(()=>worker.current?.postMessage({id:key,texts:JSON.parse(key)}),400)
    return ()=>clearTimeout(id)
  },[key,retry])
  const lines=result?.id===key?result.lines:null
  return <div className="live-brief">
    <small role="status">{status} · Feed updated {updated?.toLocaleTimeString()} · {failed?'Local AI unavailable. Showing report text.':lines?
      'FLAN-T5 · '+lines.filter(Boolean).length+' of '+items.length+' highlights matched source text':
      'Preparing local AI highlights (first download about 98 MB)…'}</small>
    {failed && <button onClick={()=>{setResult(null);setRetry(n=>n+1)}}>Retry local model</button>}
    <div className="brief-grid">{items.map((r,i)=><article key={r.id}>
      <strong>{r.location_name || 'Unnamed location'}</strong>
      <small>{verified(r)?'Verified':'Unverified'} · {urgency(r)} urgency</small>
      <p>{lines?.[i] || reportText(r)}</p>
      <small>{lines?.[i]?'AI-selected text':'Report text'}{timestamp(r)?' · '+new Date(timestamp(r)).toLocaleString():''}</small>
      <button onClick={()=>{open(r);requestAnimationFrame(()=>document.querySelector('.ops-feed')?.scrollIntoView({block:'center'}))}}>
        Source #{String(r.id).slice(0,8)}
      </button>
    </article>)}</div>
  </div>
}
