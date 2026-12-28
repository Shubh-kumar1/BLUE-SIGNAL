export const chunk = 256 * 1024
export const format = 'video/webm;codecs=vp8'
export const supported = () => window.MediaRecorder?.isTypeSupported(format) &&
  !!HTMLCanvasElement.prototype.captureStream

// Decode locally. The canvas has no audio track and excludes file metadata.
export async function compress(file, signal) {
  const player = document.createElement('video')
  player.muted = true
  player.playsInline = true
  const url = URL.createObjectURL(file)
  let stream, recorder, frame, timer
  try {
    player.src = url
    await new Promise((ok,fail)=>{
      player.onloadeddata=ok
      player.onerror=fail
      timer=setTimeout(fail,15000)
    })
    clearTimeout(timer)
    signal.throwIfAborted()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,640/Math.max(player.videoWidth,player.videoHeight))
    canvas.width=Math.max(2,Math.round(player.videoWidth*scale/2)*2)
    canvas.height=Math.max(2,Math.round(player.videoHeight*scale/2)*2)
    const context=canvas.getContext('2d')
    stream=canvas.captureStream(15)
    recorder=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:600000})
    const parts=[]
    const blob=await new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>parts.push(e.data)
      recorder.onerror=player.onerror=reject
      recorder.onstop=()=>resolve(new Blob(parts,{type:'video/webm'}))
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
      const finish=()=>{if(recorder.state==='recording') recorder.stop()}
      player.onended=finish
      const paint=()=>{
        context.drawImage(player,0,0,canvas.width,canvas.height)
        if(player.currentTime>=30) finish()
        else frame=requestAnimationFrame(paint)
      }
      recorder.start()
      paint()
      player.play().catch(reject)
      timer=setTimeout(reject,45000)
    })
    if(!blob.size || blob.size>chunk*16) throw Error('size')
    return blob
  } finally {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    if(recorder?.state==='recording') recorder.stop()
    stream?.getTracks().forEach(t=>t.stop())
    player.pause()
    player.removeAttribute('src')
    player.load()
    URL.revokeObjectURL(url)
  }
}

export async function transfer(blob, request, progress) {
  let {offset}=await request('')
  if(!Number.isInteger(offset) || offset<0 || offset>blob.size ||
     (offset!==blob.size && offset%chunk)) throw Error('offset')
  while(offset<blob.size){
    progress(offset,blob.size)
    const part=blob.slice(offset,offset+chunk,'application/octet-stream')
    const next=await request('?offset='+offset+'&total='+blob.size,part)
    if(next.offset!==offset+part.size) throw Error('offset')
    offset=next.offset
  }
}
