import React,{useEffect,useState} from 'react'
import {API_BASE_URL} from '../api/api'
import {analyze} from './ReportAnalysis'
import {fuse} from '../utils/fusion24'
import {frames,speechSamples} from '../utils/media24'

const types={photo:'P',video:'V',audio:'A'}
const percent=n=>Math.round(n*100)+'%'
export default function Fusion24({row,results}){
  const tag=/^Media ([PVA]+) · /.exec(row.title)?.[1] || 'V'
  const [media,set]=useState({})
  const [job,start]=useState(0)
  const [message,status]=useState('')
  const [working,busy]=useState(false)
  const [transcript,say]=useState('')
  useEffect(()=>{
    if(!job)return
    const controller=new AbortController()
    const {signal}=controller
    const pool={},urls=[]
    const run=(kind,input)=>analyze(pool,kind,input,signal,status)
    async function check(){
      busy(true)
      set({})
      say('')
      for(const [kind,letter] of Object.entries(types)){
        if(!tag.includes(letter))continue
        let url
        try{
          status('Opening '+kind+'…')
          const r=await fetch(API_BASE_URL+'/api/videos/'+row.id+'?kind='+kind,{
            signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
            redirect:'error',headers:{Authorization:'Bearer '+localStorage.getItem('token')}})
          if(!r.ok)throw Error(r.status===404?'Awaiting complete upload':'Unavailable')
          const blob=await r.blob()
          signal.throwIfAborted()
          url=URL.createObjectURL(blob)
          urls.push(url)
          set(old=>({...old,[kind]:{url,note:'Processing'}}))
          let value
          if(kind==='audio'){
            const speech=await run('speech',await speechSamples(blob))
            if(!speech.transcript)throw Error('No speech')
            say(speech.transcript)
            value=await run('text',speech.transcript)
          }else if(kind==='photo')value=await run('photo',blob)
          else{
            status('Sampling video…')
            value=[]
            for(const frame of await frames(url,signal))value.push(await run('photo',frame))
            if(!value.length)throw Error('No frames')
          }
          if(!signal.aborted)set(old=>({...old,[kind]:{url,value}}))
        }catch(e){
          if(signal.aborted)return
          const note=url?'No reliable result · inspect manually':e.message==='Awaiting complete upload'?e.message:'Unavailable · retry'
          set(old=>({...old,[kind]:{url,note}}))
        }
      }
      if(!signal.aborted){status('');busy(false)}
    }
    check()
    return ()=>{
      controller.abort()
      clearTimeout(pool.idle)
      pool.worker?.terminate()
      urls.forEach(u=>URL.revokeObjectURL(u))
    }
  },[row.id,job,tag])
  const {headline,rows,support,conflict,count}=fuse({text:results.text,photo:media.photo?.value||results.photo,
    audio:media.audio?.value,video:media.video?.value},{text:row.description,audio:transcript})
  return <section className="report-ai" aria-label="Evidence comparison">
    <div className="ai-heading"><strong>Evidence comparison</strong><small>{count} voting</small></div>
    <strong role="status" style={{color:conflict?'#982c16':'#164671'}}>{headline}</strong>
    {support!==null && <div className="ai-score"><span>Weighted share supporting flood</span><b>{percent(support)}</b></div>}
    {rows.map(({kind,samples,mixed,sign,denied})=>{
      const item=media[kind]
      if(kind!=='text' && !tag.includes(types[kind]) && !samples.length)return null
      return <div key={kind} className="ai-result">
        <div className="ai-score"><strong>{kind==='audio'?'Voice transcript':kind}</strong>
          <b>{denied?'Explicit denial · check wording':mixed?'Frames disagree':sign===1?'Supports flood':sign===-1?'Other scene or topic':'No vote'}</b></div>
        {samples.some(r=>r.label==='a screenshot, text or document') && <small>Possible document or screenshot. Check the original source. Authenticity is unverified.</small>}
        {item?.url && (kind==='photo'?<img src={item.url} alt="Submitted scene" style={{maxWidth:'100%'}}/>:
          kind==='video'?<video controls playsInline src={item.url} style={{width:'100%',maxHeight:270}}/>:
          <audio controls src={item.url} style={{width:'100%'}}/>)}
        {kind==='audio' && transcript && <p>Machine transcript · {transcript}</p>}
        {samples.map((r,i)=><div key={i} className="ai-score"><span>{kind==='video'?'Frame '+(i+1)+' · ':''}{r.label}</span><b>{percent(r.score)}</b></div>)}
        {!samples.length && <small>{item?.note || (kind==='text'?'Awaiting text score':'Not checked')}</small>}
      </div>
    })}
    <button disabled={working} onClick={()=>{busy(true);status("Opening evidence…");start(n=>n+1)}}>{working?message:job?'Recheck evidence':'Check evidence'}</button>
    <small>First check downloads local models and opens private media. Use Wi-Fi. Speech recognition may mishear words. Scores measure label matches. Missing or unclear inputs abstain. The share is not a flood probability. Always verify sources and urgency separately.</small>
  </section>
}
