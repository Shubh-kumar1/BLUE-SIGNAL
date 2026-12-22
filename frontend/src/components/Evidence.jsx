import React,{useEffect,useState} from 'react'
import {assess,contextKey,loadRain} from '../utils/multimodal'

// Serialize requests, prioritize recent reports and reuse a region across the feed.
export function useWeather(rows){
  const [cache,set]=useState(new Map())
  const [clock,tick]=useState(Date.now)
  const now=Math.max(clock,Date.now())
  useEffect(()=>{
    const refresh=()=>tick(Date.now())
    const timer=setInterval(refresh,60000)
    window.addEventListener('online',refresh)
    return ()=>{clearInterval(timer);window.removeEventListener('online',refresh)}
  },[])
  const grid=rows?.filter(r=>r.image||r.media_url).map(r=>contextKey(r,now)?.grid)
    .find(g=>g&&(!cache.has(g)||cache.get(g).until<=now))
  useEffect(()=>{
    if(!grid)return
    const controller=new AbortController()
    const delay=setTimeout(async()=>{
      let series=null
      try{series=await loadRain(grid,AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]))}catch{}
      if(controller.signal.aborted)return
      set(old=>new Map(old).set(grid,{series,until:Date.now()+(series?3600000:600000)}))
    },1200)
    return ()=>{clearTimeout(delay);controller.abort()}
  },[grid])
  return (row,results)=>{
    const key=contextKey(row,now)
    const record=cache.get(key?.grid)
    return {...assess(row,results,record?.series,now),pending:key&&!record}
  }
}

export default function Evidence({value}){
  const {state,detail,location,key,rain,pending}=value
  return <section className="fusion" aria-label="Multimodal evidence">
    <small>PHOTO + DESCRIPTION</small>
    <strong>{state}</strong>
    <p>{detail}</p>
    <div><span>GPS grid</span><b>{key?.grid || (location?'Pin available':'Missing pin')}</b></div>
    <div><span>Precipitation · 24 h</span><b>{rain!=null?rain+' mm':pending?'Checking…':'Unavailable'}</b></div>
    <small>{rain!=null?'Modeled through '+new Date(key.end).toISOString().slice(0,13).replace('T',' ')+':00 UTC. '+(rain>0?'Precipitation in the area does not confirm flooding.':'Dry conditions do not rule out flooding.'):!key?'Requires a valid pin and report time within seven days.':'Weather is optional. Review the original report.'}</small>
    <small>Approximate 0.1° grid · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>
  </section>
}
