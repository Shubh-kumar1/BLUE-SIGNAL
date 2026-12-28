// Run with a production frontend build, local dataset folder and dedicated Chrome profile.
const {server,chromium,host}=require('./outage22.cjs')
const fs=require('fs'),path=require('path')
async function main(){
  server.listen(47222,'127.0.0.1')
  const browser=await chromium.launchPersistentContext(path.resolve(process.argv[3]),{channel:'chrome',headless:true,serviceWorkers:'block'})
  try{
    const p=await browser.newPage()
    p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,100))})
    await p.route(host+'/blank',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await p.route(host+'/source.js',r=>r.fulfill({contentType:'text/javascript',path:'frontend/src/utils/source26.js'}))
    await p.goto(host+'/blank')
    await p.evaluate(async file=>{
      window.inspect=(await import('/source.js')).inspect
      window.model=new Worker('/assets/'+file,{type:'module'})
    },fs.readdirSync('frontend/dist/assets').find(f=>f.startsWith('analysis.worker')))
    for(let i=0;i<20;i++)for(const kind of ['real','edited','ai']){
      const file=path.join(process.argv[2],(kind==='ai'?'ai':'real')+i+'.jpg')
      const result=await p.evaluate(async ({kind,raw,task})=>{
        const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))]))
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
        const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height))
        const w=canvas.width=Math.round(bitmap.width*scale),h=canvas.height=Math.round(bitmap.height*scale)
        ctx.drawImage(bitmap,0,0,w,h)
        bitmap.close()
        if(kind==='edited'){
          const sw=Math.floor(w*.34),sh=Math.floor(h*.4),y=Math.floor(h*.35)
          ctx.putImageData(ctx.getImageData(Math.floor(.1*w),y,sw,sh),Math.floor(w*.57),y)
        }
        const input=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.84))
        const copy=await window.inspect(input,true)
        const ai=await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('model timeout')),240000)
          window.model.onerror=()=>reject(Error('worker failed'))
          window.model.onmessage=({data})=>{
            if(data.running||'progress' in data)return
            clearTimeout(timeout)
            if(!data.label)reject(Error('model unavailable'))
            else resolve(data)
          }
          window.model.postMessage({kind:task,input})
        })
        return {copy,label:ai.label,score:ai.score}
      },{kind,task:process.argv[4]||'origin',raw:fs.readFileSync(file,'base64')})
      console.log(JSON.stringify({i,kind,...result}))
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
