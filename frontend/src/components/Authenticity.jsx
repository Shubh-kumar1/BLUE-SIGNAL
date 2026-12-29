import React,{useEffect,useRef,useState} from 'react'
import {API_BASE_URL} from '../api/api'
import {analyze,photo} from './ReportAnalysis'
import {inspect} from '../utils/source26'
import {features,margin,screen} from '../utils/texture28'
import textureModel from '../utils/texture28.json'
import {frames} from '../utils/media24'
import {compare,distance,fingerprint} from '../utils/reuse'

function kinds(row){
  const tag=/^Media ([PVA]+) · /.exec(row.title)?.[1]||''
  return [row.media_url||tag.includes('P')?'photo':null,tag.includes('V')||row.title?.startsWith('Video · ')?'video':null].filter(Boolean)
}

async function read(row,kind,signal,reference){
  let blob
  if(kind==='photo'&&row.media_url)blob=await photo(row,signal)
  else{
    const response=await fetch(API_BASE_URL+'/api/videos/'+row.id+'?kind='+kind,{
      headers:{Authorization:'Bearer '+localStorage.getItem('token')},signal,redirect:'error'})
    if(!response.ok)throw Error()
    blob=await response.blob()
  }
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join('-')
  if(reference?.digest===digest)return {kind,digest,hashes:reference.hashes}
  const url=URL.createObjectURL(blob)
  try{
    const images=kind==='video'?await frames(url,signal):[blob]
    return {kind,digest,hashes:await Promise.all(images.map(fingerprint)),image:images[0]}
  }catch{return {kind,digest,hashes:[]}}
  finally{URL.revokeObjectURL(url)}
}

export default function Authenticity({row,rows,open}){
  const [message,say]=useState('')
  const [hits,set]=useState([])
  const [pattern,flag]=useState('')
  const [ai,label]=useState('')
  const [busy,lock]=useState(false)
  const ref=useRef()
  useEffect(()=>()=>ref.current?.abort(),[])
  if(!kinds(row).length)return null
  const candidates=rows.filter(r=>r.id!==row.id&&kinds(r).length)
  async function scan(){
    const control=ref.current=new AbortController()
    const signal=control.signal
    const pool={}
    flag('')
    lock(true)
    set([])
    label('')
    let checked=0,missed=0,limited=0
    async function load(r,k,reference){
      try{
        const result=await read(r,k,AbortSignal.any([signal,AbortSignal.timeout(60000)]),reference)
        if(result.hashes.filter(Boolean).length<(k==='video'?2:1))limited++
        return result
      }catch{missed++;return null}
    }
    try{
      for(const k of kinds(row)){
        say('Reading '+k+'…')
        const current=await load(row,k)
        if(signal.aborted)return
        if(!current)continue
        if(k==='photo'&&current.image){
          const score=await features(current.image).then(v=>margin(v,textureModel)).catch(()=>null)
          if(signal.aborted)return
          label(screen(score).message)
          const repeated=await inspect(current.image,true).catch(()=>null)
          if(signal.aborted)return
          try{
            say('Checking for document images…')
            const result=await analyze(pool,'origin',current.image,signal,say)
            if(signal.aborted)return
            label(screen(score,result).message)
          }catch{if(signal.aborted)return;label(screen(score).message+' Document screen unavailable.')}
          flag(repeated===null?'Patch inspection unavailable.':repeated==='limited'?'Limited pattern repetition. Check context before attributing edits.':repeated?'Widespread repeated image regions. Check for copied objects or naturally repeating patterns.':'')
        }
        const targets=candidates.filter(r=>kinds(r).includes(k))
        for(const [index,r] of targets.entries()){
          if(signal.aborted)return
          say('Comparing '+k+' '+(index+1)+' of '+targets.length+' · #'+r.id)
          const prior=await load(r,k,current)
          if(signal.aborted)return
          if(!prior)continue
          checked++
          const match=compare(current,prior)
          if(match)set(old=>[...old,{r,match,k,km:distance(row,r)}])
        }

      }
      if(!signal.aborted)say(checked+' comparisons · '+missed+' unavailable · '+limited+' exact-only files. All matching media types in the loaded feed considered.')
    }finally{
      clearTimeout(pool.idle)
      pool.worker?.terminate()
      if(!signal.aborted)lock(false)
    }
  }
  return <section className="report-ai" aria-label="Source checks">
    <strong>Evidence source checks</strong>
    <small>Downloads matching media across all loaded reports. Use Wi-Fi. Experimental texture screen. Compression and unfamiliar generators can mislead it. Repeated patterns can occur naturally. Ask for the original and compare independent evidence. A match can be legitimate. This cannot certify authenticity or detect every edit.</small>
    {busy?<button onClick={()=>{ref.current.abort();lock(false);say('Stopped · partial results')}}>Stop comparison</button>:<button onClick={scan}>Check for reuse</button>}
    <small role="status">{message}</small>
    {pattern && <strong>{pattern}</strong>}
    {ai && <strong>{ai}</strong>}
    {hits.map(({r,match,k,km})=><button key={k+r.id} onClick={()=>open(r)}>
      {match} · {k} · #{r.id} · {km===null?'Location unknown':(km>2?'Check GPS · ':'')+km.toFixed(1)+' km apart'}
    </button>)}
  </section>
}
