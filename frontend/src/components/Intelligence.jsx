import React, {useEffect, useState} from 'react'
import {reportRead} from '../api/reports'
import {API_BASE_URL} from '../api/api'
import '../styles/Intelligence.css'

const base = API_BASE_URL + '/api/auth/authority'
const headers = () => ({Authorization:'Bearer '+localStorage.getItem('token'),'Content-Type':'application/json'})
export const similarity = n => Math.round(100*Math.min(1,n))+'% match'
const body = r => [r.location_name,r.title!==r.description && r.title,r.description].filter(
  s=>s && !['Pinned location','Flood report'].includes(s)).join('. ') || 'Flood report'

let worker, release
export function practiceSearch(query,rows,signal) {
  signal?.throwIfAborted()
  if (!rows.length) return Promise.resolve([])
  worker ??= new Worker(new URL('../search.worker.js',import.meta.url),{type:'module'})
  const current = worker
  clearTimeout(release)
  release = setTimeout(()=>{ current.terminate(); worker=null },300000)
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID()
    const finish = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort',fail)
      current.removeEventListener('message',receive)
      current.removeEventListener('error',fail)
    }
    const fail = () => { finish(); reject(Error()) }
    const receive = ({data}) => {
      if(data.id!==id) return
      finish()
      if (data.error) reject(Error())
      else resolve(data.matches)
    }
    const timer = setTimeout(fail,220000)
    signal?.addEventListener('abort',fail,{once:true})
    current.addEventListener('message',receive)
    current.addEventListener('error',fail)
    current.postMessage({id,query,documents:rows.map(r=>[r.id,body(r)])})
  })
}

export async function api(path,signal,query) {
  const response=await fetch(base+path,{signal,headers:headers(),method:query?'POST':'GET',
    body:query?JSON.stringify({query}):undefined})
  if (!response.ok) throw Error()
  return response.json()
}

function useIndexRefresh(active){
  const [tick,set]=useState(0)
  useEffect(()=>{
    if(!active)return
    const timer=setInterval(()=>{if(!document.hidden)set(n=>n+1)},30000)
    return ()=>clearInterval(timer)
  },[active])
  return tick
}

export function useSemantic(rows,demo){
  const [retry,bump]=useState(0)
  const [phrase,update]=useState('')
  const [state,set]=useState({matches:null})
  const tick=useIndexRefresh(!demo && !!phrase)
  const revision=rows?.map(r=>[r.id,r.analysis_status].join(':')).join(',')
  useEffect(()=>{
    if(!phrase){set({matches:null});return}
    const controller=new AbortController()
    const {signal}=controller
    set(old=>old.forPhrase===phrase?old:{loading:true,matches:null})
    const pending=demo?practiceSearch(phrase,rows||[]):api('/semantic',signal,phrase).then(v=>v.matches)
    pending.then(matches=>{
      if(!signal.aborted)set({forPhrase:phrase,matches:new Map(matches.slice(0,50).map(r=>[r.id,r.similarity]))})
    }).catch(()=>{if(!signal.aborted)set({error:true,matches:null})})
    return ()=>controller.abort()
  },[phrase,demo,revision,retry,tick])
  return {...state,phrase,setPhrase(value){update(value);bump(n=>n+1)}}
}

export function SemanticBar({search,demo,reset}) {
  const [value,set]=useState('')
  const {matches,loading,error,phrase,setPhrase}=search
  useEffect(()=>{if(!phrase)set('')},[phrase])
  return <section className="intel">
    <form onSubmit={e=>{e.preventDefault();if(value.trim()){reset();setPhrase(value.trim())}}}>
      <label htmlFor="meaning">Semantic search</label>
      <input id="meaning" value={value} maxLength={240} placeholder="Describe an incident, e.g. स्कूल में पानी" onChange={e=>set(e.target.value)}/>
      <button disabled={loading || !value.trim()}>Find related reports</button>
      {phrase && <button type="button" onClick={()=>{setPhrase('');reset()}}>Clear</button>}
    </form>
    <small role="status">{loading ? (demo?'Loading the local model and comparing practice reports…':'Comparing reports…') :
      error?'Semantic search unavailable. Use keyword search below.' :
      matches ? matches.size+' matches for “'+phrase+'” · Sorted by similarity, up to 50 reports' :
      'Search by meaning across languages. Keyword and status filters apply below.'}</small>
  </section>
}

function nearby(a,b){
  const rad=Math.PI/180
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2
  return 12742000*Math.asin(Math.sqrt(h))
}

export function Duplicates({row,rows,demo,open}){
  const [state,set]=useState(null)
  const tick=useIndexRefresh(!demo)
  const revision=rows.map(r=>r.id+':'+r.analysis_status).join(',')
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    set(old=>old?.source===row.id?old:null)
    async function check(){
      if(!demo)return (await reportRead(base+'/hotspots/'+row.id+'/duplicates',{headers:headers(),signal})).data
      const candidates=rows.filter(r=>r.id!==row.id && !!r.local===!!row.local &&
        nearby(row,r)<=300 && Math.abs(row.createdAt-r.createdAt)<=7200000)
      const scores=await practiceSearch(body(row),candidates)
      return {state:'ready',matches:scores.filter(x=>x.similarity>=.45).slice(0,5).map(x=>{
        const target=candidates.find(r=>r.id===x.id)
        return {...x,metres:Math.round(nearby(row,target)),minutes:Math.round(Math.abs(row.createdAt-target.createdAt)/60000)}
      })}
    }
    check().then(s=>{if(!signal.aborted)set({...s,source:row.id})}).catch(()=>{if(!signal.aborted)set({state:'unavailable'})})
    return ()=>controller.abort()
  },[row.id,revision,demo,tick])
  return <section className="duplicates" id="duplicate-evidence" tabIndex={-1}>
    <b>Possible duplicates</b>
    <small>{!state?'Checking nearby reports…':state.state==='not indexed'?'Waiting for indexing':
      state.state!=='ready'?'Comparison unavailable':state.matches.length?'Review before acting. Reports remain separate.':'No similar reports within 300 m and 2 hours.'}</small>
    {state?.matches?.map(item=>{
      const target=rows.find(r=>r.id===item.id)
      return target && <button key={item.id} onClick={()=>open(target)}>
        <b>#{String(item.id).slice(0,8)} · {target.location_name || target.title}</b>
        <small>{similarity(item.similarity)} · {item.metres} m · {item.minutes} min apart</small>
        <span>{target.description?.slice(0,120)}</span>
      </button>
    })}
  </section>
}
