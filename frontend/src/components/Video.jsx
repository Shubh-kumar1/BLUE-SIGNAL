import React,{useEffect,useState} from 'react'
import {API_BASE_URL} from '../api/api'
import {owner, clips, list, updateClip, dropClip} from '../utils/outbox'
import {voiceClip} from '../utils/media24'
import {supported, compress, transfer} from '../utils/video'

const base=API_BASE_URL+'/api/videos/'
const headers=()=>({Authorization:'Bearer '+localStorage.getItem('token')})

export function AudioPicker({file,choose}){
  const [error,warn]=useState('')
  return <div className="rf-photo">
    <strong>Voice note · optional</strong>
    <small>Upload up to 8 MiB. Authorities can hear the first 15 seconds and transcribe speech locally. Share only with consent. Keep this page open after sending.</small>
    {file?<button type="button" onClick={()=>choose(null)}>Remove voice note</button>:
      <div className="rf-choices"><label>Choose audio<input type="file" accept="audio/*" onChange={e=>{
        const f=e.target.files[0]
        e.target.value=''
        if(!f)return
        if(!f.type.startsWith('audio/') || !f.size || f.size>8388608)return warn('Select audio up to 8 MiB.')
        warn('')
        choose(f)
      }}/></label></div>}
    {error && <small role="alert">{error}</small>}
  </div>
}

export function VideoPicker({file,choose}){
  const [warning,warn]=useState('')
  if(!supported() || !AbortSignal.any || !AbortSignal.timeout) return <small>This browser cannot compress video. You can still report with a photo.</small>
  return <div className="rf-photo">
    <strong>Video evidence · optional</strong>
    <small>Add a video, up to 100 MiB. Only the first 30 seconds, without sound, go to authorities. Text and GPS send first. Keep this page open for video.</small>
    {file?<button type="button" onClick={()=>choose(null)}>Remove video · {(file.size/1048576).toFixed(1)} MiB</button>:
      <div className="rf-choices"><label>Choose video<input type="file" accept="video/*" onChange={e=>{
        const f=e.target.files[0]
        e.target.value=''
        if(!f)return
        if(!f.type.startsWith('video/') || !f.size || f.size>100*1048576)return warn('Choose a video up to 100 MiB.')
        warn('')
        choose(f)
      }}/></label></div>}
    {warning && <small role="alert">{warning}</small>}
  </div>
}

export function VideoQueue({account,paused}){
  const [rows,set]=useState([])
  const [message,show]=useState('')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    let busy=false
    const refresh=async()=>{
      const saved=await clips(account)
      if(!signal.aborted)set(saved)
    }
    async function drain(){
      for(const item of await clips(account)){
        const available=async()=>{
          signal.throwIfAborted()
          if(owner()!==account || !navigator.onLine || document.hidden ||
             (await list(account)).some(x=>x.state==='pending'))throw Error('pause')
        }
        try{
          if(document.hidden || !navigator.onLine)return
          if(item.stopped && item.retry===attempt)continue
          await available()
          const kind=item.kind || 'video'
          if(!item.blob){
            show('Compressing '+item.label)
            item.blob=kind==='video'?await compress(item.source,signal):
              kind==='audio'?await voiceClip(item.source):item.source
            if(item.blob.size>4194304)throw Error('413')
            delete item.source
            signal.throwIfAborted()
            item.status='Ready to upload'
            await updateClip(item)
          }
          async function call(path,body){
            await available()
            const response=await fetch(base+path,{headers:headers(),method:body?'PUT':'GET',body,
              signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])})
            if(!response.ok)throw Error(String(response.status))
            return response.json()
          }
          if(!item.reportId)item.reportId=(await call('post/'+item.postId+'/report')).id
          show('Checking saved chunks…')
          await transfer(item.blob,(suffix,body)=>call(item.reportId+'/'+item.id+suffix+(kind==='video'?'':(suffix?'&':'?')+'kind='+kind),body),
            (offset,total)=>show('Uploading '+kind+' · '+Math.floor(100*offset/total)+'%'))
          await dropClip(item.id,account)
          show('Attachment delivered · '+item.label)
        }catch(e){
          if(signal.aborted || e?.message==='pause')return
          show('')
          item.stopped=!item.blob || ['507','413','415','422','409'].includes(e?.message)
          item.retry=attempt
          item.status=e?.message==='507'?'Media storage full. Report delivered.':
            e?.message==='413'?'Attachment exceeds its limit. Report delivered.':
            !item.blob?'Cannot compress. Retry with this page visible or remove the local attachment.':
            'Upload paused. Reconnect or sign in again to resume.'
          await updateClip(item)
        }
      }
    }
    async function run(){
      if(paused || busy || signal.aborted || document.hidden)return
      busy=true
      try{
        if(navigator.locks)await navigator.locks.request('bs-video',{signal},drain)
        else await drain()
      }catch{if(!signal.aborted)show('Check local storage and retry.')}
      finally{busy=false}
    }
    const update=()=>refresh().catch(()=>{})
    update()
    run()
    const timer=setInterval(run,45000)
    window.addEventListener('outbox',update)
    window.addEventListener('report-delivered',run)
    document.addEventListener('visibilitychange',run)
    return ()=>{
      controller.abort()
      clearInterval(timer)
      window.removeEventListener('outbox',update)
      window.removeEventListener('report-delivered',run)
      document.removeEventListener('visibilitychange',run)
    }
  },[account,paused,attempt])
  if(!rows.length && !message)return null
  return <section className="rf-panel" aria-label="Media transfers">
    <h2>Media transfers</h2>
    <p role="status">{paused && rows.length?'Media paused · reconnect and turn off battery saver.':message}</p>
    {rows.map(row=><div key={row.id}>
      <strong>{row.label}</strong>
      <p>Report delivered · {row.status}</p>
      <button disabled={paused} onClick={()=>retry(x=>x+1)}>Retry attachment</button>
      <button onClick={async()=>{
        if(!confirm('Remove this local attachment? Your report and chunks already received will remain.'))return
        const remove=()=>dropClip(row.id,account)
        retry(x=>x+1)
        if(navigator.locks)await navigator.locks.request('bs-video',remove)
        else await remove()
        show('')
      }}>Remove local attachment</button>
    </div>)}
  </section>
}
