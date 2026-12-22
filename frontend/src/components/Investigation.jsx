import React,{useEffect,useRef,useState} from 'react'
import {verified} from '../utils/authority'
import '../styles/Investigation.css'

export function useInvestigations(rows,analysis,demo,active){
  const cache=useRef(new Map())
  const dirty=useRef(false)
  const [results,show]=useState(new Map())
  useEffect(()=>{
    let stopped=false
    async function run(){
      if(!rows.length){
        if(cache.current.size){cache.current.clear();show(new Map())}
        return
      }
      const {incidentIndex,inputs,investigate}=await import('../utils/investigate')
      if(stopped)return
      const index=incidentIndex(rows)
      const work=active?[active,...rows.filter(r=>r.id!==active.id)]:rows

      const publish=()=>{if(dirty.current&&!stopped){show(new Map(cache.current));dirty.current=false}}
      for(const id of cache.current.keys())if(!index.ids.has(id)){cache.current.delete(id);dirty.current=true}
      let count=0
      for(const row of work){
        if(stopped)return
        const input=inputs(row,index,analysis,demo)
        const key=JSON.stringify(input)
        if(cache.current.get(row.id)?.key===key && !cache.current.get(row.id).error)continue
        let result
        try{result=await investigate(input)}catch{result={error:true}}
        if(stopped)return
        cache.current.set(row.id,{...result,key})
        dirty.current=true
        if(row===active||++count%8===0){
          publish()
          await new Promise(resolve=>setTimeout(resolve,0))
        }
      }
      publish()
    }
    run().catch(()=>{if(!stopped){cache.current.clear();show(null)}})
    return ()=>{stopped=true}
  },[rows,analysis,demo,active])
  return row=>results===null?{error:true}:results.get(row.id)
}

export default function Investigation({result,row,rows,open}){
  const [expanded,setExpanded]=useState(false)
  const jump=(id,source)=>{
    if(id!==row.id){
      const other=rows.find(r=>r.id===id)
      if(other)open(other)
    }else{
      const target=source==='Similarity check'?'duplicate-evidence':
        source==='AI review'||source==='Open-Meteo'?'ai-review':'incident-source'
      document.getElementById(target)?.focus()
    }
  }
  return <section className="investigation" aria-label="Incident investigation">
    <header><strong>Incident investigation</strong><small>LangGraph</small></header>
    {!result?<p role="status">Checking available evidence…</p>:result.error?
      <p>Investigation unavailable. Review the original evidence manually.</p>:<>
      <small>{verified(row)?'Verified report · Supporting checks':'Suggested checks · No actions taken'}</small>
      <ol>{result.actions.slice(0,expanded?undefined:2).map(a=><li key={a.code}>
        <b>{a.title}</b><p>{a.reason}</p>
        <div>{a.ids.map(id=><button type="button" key={id} disabled={!rows.some(r=>r.id===id)}
          onClick={()=>jump(id,a.source)}>{id===row.id?a.source:'Report'} #{String(id).slice(0,8)}</button>)}
          {a.source==='Open-Meteo'&&<a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Weather method ↗</a>}
        </div>
      </li>)}</ol>
      {result.actions.length>2&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded?'Show fewer checks':'Show '+(result.actions.length-2)+' more checks'}</button>}
      <small>Checks run · {result.steps.join(' → ')}</small>
    </>}
  </section>
}
