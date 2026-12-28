import React,{useEffect,useRef,useState} from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import {receiver,seal} from '../utils/relay'
import {save} from '../utils/outbox'

function scan(source,width,height){
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1400/Math.max(width,height))
  canvas.width=width*scale
  canvas.height=height*scale
  const ctx=canvas.getContext('2d')
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  return jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,
    canvas.width,canvas.height,{inversionAttempts:'dontInvert'})?.data
}

function Scanner({onCode}){
  const video=useRef(null)
  const [camera,start]=useState(false)
  const [error,warn]=useState('')
  useEffect(()=>{
    if(!camera)return
    let stream,timer,active=true
    async function open(){
      try{
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
        if(!active){stream.getTracks().forEach(t=>t.stop());return}
        const el=video.current
        el.srcObject=stream
        await el.play()
        if(!active)return
        timer=setInterval(()=>{
          if(el.readyState<2)return
          const code=scan(el,el.videoWidth,el.videoHeight)
          if(code){clearInterval(timer);start(false);onCode(code)}
        },350)
      }catch{
        if(active){start(false);warn('Camera unavailable. Choose a QR image instead.')}
      }
    }
    open()
    return ()=>{active=false;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())}
  },[camera])
  async function read(e){
    const file=e.target.files?.[0]
    if(!file)return
    e.target.value=''
    start(false)
    try{
      if(file.size>12000000)throw Error()
      const bitmap=await createImageBitmap(file)
      const code=scan(bitmap,bitmap.width,bitmap.height)
      bitmap.close()
      if(!code)throw Error()
      warn('')
      onCode(code)
    }catch{warn('Choose a clear photo of a single QR under 12 MB.')}
  }
  return <>
    <button type="button" onClick={()=>{warn('');start(!camera)}}>{camera?'Stop camera':'Scan with camera'}</button>
    {camera && <video muted playsInline ref={video}/>}
    <label>Or choose QR image<input type="file" accept="image/*" onChange={read}/></label>
    {error && <p role="alert">{error}</p>}
  </>
}

const render=code=>QRCode.toDataURL(code,{errorCorrectionLevel:'M',width:650,margin:4})

export default function Relay({item,account,close}){
  const demo=account==='demo'
  const dialog=useRef(null)
  const [session,setSession]=useState(null)
  const [image,setImage]=useState('')
  const [review,setReview]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [done,finish]=useState(false)
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    let active=true
    if(!item)receiver(demo).then(async s=>{
      const url=await render(s.code)
      if(active){setSession(s);setImage(url)}
    }).catch(()=>warn('Secure pairing unavailable. Use a supported browser over HTTPS.'))
    return ()=>{active=false;el.close()}
  },[])
  async function accept(code){
    if(busy)return
    setBusy(true)
    warn('')
    try{
      if(item)setImage(await render(await seal(item,code,demo)))
      else setReview(await session.open(code))
    }catch(e){
      warn(e.message==='Too long'?'Report too long for one QR. Use a shorter emergency text.':
        'Cannot open this QR. Check pairing, practice mode and device clocks. Reports expire for relay after 24 hours.')
    }finally{setBusy(false)}
  }
  async function queue(){
    setBusy(true)
    try{
      await save(account,review,null)
      finish(true)
    }catch{warn('Unable to save. Check storage and sign-in.')}
    finally{setBusy(false)}
  }
  return <dialog ref={dialog} onCancel={close} className="relay22" aria-label="Encrypted QR relay">
    <div className="rf-row"><h2>{item?'Share by QR':'Receive by QR'}</h2><button type="button" onClick={close}>Close</button></div>
    {done?<p role="status">Copy saved on this device. Check the outbox for delivery. Keep the original until confirmed.</p>:review?<section>
      <h3>Check before forwarding</h3>
      <strong>{review.title}</strong><p>{review.description}</p>
      <p>{review.location_name} · {review.latitude}, {review.longitude}</p>
      <p>Sender identity is unverified. {demo?'Practice only.':'Your account will publish this copy when connected. The original may also arrive.'}</p>
      <button type="button" disabled={busy} onClick={queue}>Save relay copy</button>
    </section>:<>
      <p>{item?image?'2. Let the same person scan this encrypted report. Keep your original.':
        '1. Ask a trusted citizen to open Receive by QR. Scan their pairing code directly.':
        '1. Show this one-time pairing code to the sender. Keep this window open.'}</p>
      {image && <img src={image} alt={item?'Encrypted report QR':'Pairing QR'}/>}
      {!item && session && <p>2. Scan their encrypted report below. Closing this window discards the key.</p>}
      <p>Only text, pin, time and a short reference travel. No photo or login. The recipient can read and forward the details.</p>
      {!busy && (item?!image:session) && <Scanner onCode={accept}/>}
    </>}
    {error && <p role="alert">{error}</p>}
  </dialog>
}
