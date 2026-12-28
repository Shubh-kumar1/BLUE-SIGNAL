// Same loopback build and Playwright prerequisites as outage22.cjs.
const {server,posts,device,btn,chromium,host}=require('./outage22.cjs')
const assert=require('node:assert/strict')
async function run(){
  server.listen(47222,'127.0.0.1')
  const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  try {
    const p=await device(browser,23)
    p.setDefaultTimeout(20000)
    const input=await p.locator('input[accept="video/*"]').evaluate(async el=>{
      const canvas=document.createElement('canvas')
      canvas.width=960
      canvas.height=540
      const ctx=canvas.getContext('2d')
      const stream=canvas.captureStream(25)
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3600000})
      const chunks=[]
      recorder.ondataavailable=e=>chunks.push(e.data)
      const stopped=new Promise(resolve=>recorder.onstop=resolve)
      recorder.start()
      const pixels=ctx.createImageData(960,540)
      for(let i=0;i<125;i++){
        for(let j=0;j<pixels.data.length;j+=65536)crypto.getRandomValues(pixels.data.subarray(j,j+65536))
        ctx.putImageData(pixels,0,0)
        await new Promise(r=>setTimeout(r,40))
      }
      recorder.stop()
      await stopped
      stream.getTracks().forEach(t=>t.stop())
      const file=new File(chunks,'synthetic.webm',{type:'video/webm'})
      const data=new DataTransfer()
      data.items.add(file)
      el.files=data.files
      el.dispatchEvent(new Event('change',{bubbles:true}))
      return file.size
    })
    await p.locator('[name=notes]').fill('Video flood test')
    await btn(p,'Save offline').click()
    await btn(p,'Share by QR').waitFor()
    assert.equal(posts.length,0)
    let bytes=Buffer.alloc(0),total,first,ack
    const offsets=[]
    await p.route(host+'/api/videos/**',async r=>{
      assert.equal(posts.length,1)
      if(r.request().method()==='PUT'){
        const params=new URL(r.request().url()).searchParams
        total=Number(params.get('total'))
        const offset=Number(params.get('offset'))
        assert.equal(offset,bytes.length)
        offsets.push(offset)
        bytes=Buffer.concat([bytes,r.request().postDataBuffer()])
        if(!offset){
          first=performance.now()
          return r.abort('connectionreset')
        }
      }
      await r.fulfill({json:{offset:bytes.length}})
    })
    p.on('response',r=>{if(r.url().endsWith('/citizen/posts')&&r.request().method()==='POST')ack=performance.now()})
    const start=performance.now()
    await p.context().setOffline(false)
    await p.getByText(/Upload paused/).waitFor()
    assert.match(posts[0],/25\.000000/)
    assert.match(posts[0],/Video flood test/)
    assert.doesNotMatch(posts[0],/filename=/)
    assert.ok(ack<first && total>262144)
    await p.context().setOffline(true)
    await p.reload({waitUntil:'domcontentloaded'})
    await p.getByText(/Media paused/).waitFor()
    await p.context().setOffline(false)
    await p.getByText(/Attachment delivered/).waitFor()
    assert.equal(bytes.length,total)
    assert.equal(posts.length,1)
    assert.equal(offsets[1],262144)
    const width=await p.evaluate(async b64=>{
      const v=document.createElement('video')
      v.src='data:video/webm;base64,'+b64
      return new Promise((resolve,reject)=>{v.onloadeddata=()=>resolve(v.videoWidth);v.onerror=reject})
    },bytes.toString('base64'))
    assert.equal(width,640)
    console.log(JSON.stringify({input,total,width,offsets,reportMs:Math.round(ack-start),firstChunkMs:Math.round(first-start)}))
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
