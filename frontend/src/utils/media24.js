export async function voiceClip(file){
  const context=new OfflineAudioContext(1,240000,16000)
  const source=await context.decodeAudioData(await file.arrayBuffer())
  const samples=source.getChannelData(0).subarray(0,240000)
  const bytes=new ArrayBuffer(44+samples.length*2)
  const view=new DataView(bytes)
  const str=(at,s)=>new Uint8Array(bytes,at,s.length).set(new TextEncoder().encode(s))
  const u32=(at,n)=>view.setUint32(at,n,true)
  const u16=(at,n)=>view.setUint16(at,n,true)
  str(0,'RIFF')
  u32(4,bytes.byteLength-8)
  str(8,'WAVEfmt ')
  u32(16,16)
  u16(20,1)
  u16(22,1)
  u32(24,16000)
  u32(28,32000)
  u16(32,2)
  u16(34,16)
  str(36,'data')
  u32(40,bytes.byteLength-44)
  samples.forEach((s,i)=>view.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,s))),true))
  return new Blob([bytes],{type:'audio/wav'})
}

export async function speechSamples(blob){
  const samples=Float32Array.from(new Int16Array(await blob.arrayBuffer(),44),x=>x/32768)
  if(samples.length<8000 || samples.reduce((a,b)=>a+b*b,0)/samples.length<0.00001)throw Error('Quiet or short clip')
  return samples
}

// Live MediaRecorder WebM often has no seek index. Sample sequential playback.
export async function frames(url,signal){
  const v=document.createElement('video')
  v.muted=true
  v.playsInline=true
  v.playbackRate=2
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const captures=[]
  let timer,interval
  try{
    await new Promise((resolve,reject)=>{
      signal.throwIfAborted()
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
      v.src=url
      v.onerror=reject
      v.onended=resolve
      timer=setTimeout(()=>reject(Error('Video timeout')),25000)
      function capture(){
        if(v.readyState<2 || v.videoWidth>1920 || v.videoHeight>1920 || captures.length>=90)return
        canvas.width=v.videoWidth
        canvas.height=v.videoHeight
        ctx.drawImage(v,0,0)
        captures.push(new Promise(done=>canvas.toBlob(done,'image/jpeg',0.75)))
      }
      v.onloadeddata=capture
      interval=setInterval(capture,250)
      v.play().catch(reject)
    })
    const chosen=[...new Set([0,Math.floor(captures.length/2),captures.length-1])]
    return (await Promise.all(chosen.map(i=>captures[i]))).filter(Boolean)
  }finally{
    clearTimeout(timer)
    clearInterval(interval)
    v.pause()
    v.removeAttribute('src')
    v.load()
  }
}
