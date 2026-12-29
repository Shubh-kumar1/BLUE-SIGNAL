const {server,chromium,host}=require('./outage22.cjs')
const fs=require('fs'), crypto=require('crypto')
async function run(){
  server.listen(47222,'127.0.0.1')
  const b=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
  try{
    const p=await b.newPage()
    await p.route(host+'/blank',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await p.route(host+'/texture.js',r=>r.fulfill({contentType:'text/javascript',path:'frontend/src/utils/texture28.js'}))
    await p.goto(host+'/blank')
    const seen=new Set()
    for(let i=-20;i<60;i++)for(const kind of ['real','ai']){
      const raw=fs.readFileSync(process.argv[i<0?2:3]+'/'+kind+(i<0?i+20:i)+'.jpg')
      const sha=crypto.createHash('sha256').update(raw).digest('hex')
      if(seen.has(sha))throw Error('Duplicate '+i+kind)
      seen.add(sha)
      const scores=await p.evaluate(async encoded=>{
        const {features}=await import('/texture.js')
        const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]))
        const c=document.createElement('canvas'),ctx=c.getContext('2d')
        const out=[]
        for(const [limit,q] of [[1920,.84],[512,.75]]){
          const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height))
          c.width=Math.round(bitmap.width*scale)
          c.height=Math.round(bitmap.height*scale)
          ctx.drawImage(bitmap,0,0,c.width,c.height)
          out.push(await features(await new Promise(r=>c.toBlob(r,'image/jpeg',q))))
        }
        bitmap.close()
        return out
      },raw.toString('base64'))
      console.log(JSON.stringify({i,kind,sha,scores}))
    }
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
