// Use the built worker and initialize the browser model cache once before timing.
const {chromium} = require('playwright-core')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const http = require('node:http')
const dist = path.join(__dirname,'../frontend/dist')
const workerName = fs.readdirSync(path.join(dist,'assets')).find(f=>/^analysis\.worker-.+\.js$/.test(f))
const cases = require('./predictions.json').slice(0,50)
const texts = fs.readFileSync(path.join(__dirname,'cases.txt'),'utf8').trim().split(/\r?\n/)
const server = http.createServer((req,res)=>{
  if(req.url==='/') return res.end('<html></html>')
  const image = cases.find(c=>req.url==='/'+c.id+'.jpg')
  const match = req.url.match(/^\/inference\/(ort-wasm-simd-threaded\.jsep\.(mjs|wasm))$/)
  let target
  if (image) target=path.join(process.env.AI_CACHE_DIR,'flood100',image.id+'.jpg')
  else if (req.url==='/worker.js') target=path.join(dist,'assets',workerName)
  else if(match) target=path.join(dist,'inference',match[1])
  else return res.writeHead(404).end()
  res.setHeader('Content-Type',image?'image/jpeg':match?.[2]==='wasm'?'application/wasm':'text/javascript')
  fs.createReadStream(target).pipe(res)
})

async function run(){
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const p=await browser.newPage()
    await p.goto('http://127.0.0.1:'+server.address().port)
    await p.evaluate(()=>{
      window.predict = async (worker, input, kind)=>new Promise((resolve,reject)=>{
        worker.onmessage = ({data})=>{
          if(data.error) reject(Error(data.error))
          if(data.label) resolve(data.label)
        }
        worker.onerror=()=>reject(Error('Worker failed'))
        worker.postMessage({kind,input})
      })
      window.measure = async (item, text, reuse)=>{
        const input = await (await fetch('/'+item.id+'.jpg')).blob()
        const start=performance.now()
        const worker = reuse ? window.warm : new Worker('/worker.js',{type:'module'})
        const t=await predict(worker,text,'text')
        const v=await predict(worker,input,'photo')
        const ms=performance.now()-start
        if (!reuse) worker.terminate()
        return {t,v,ms:Math.round(ms*10)/10}
      }
      window.warm=new Worker('/worker.js',{type:'module'})
    })
    const measure = (i, reuse)=>p.evaluate(({item,text,reuse})=>window.measure(item,text,reuse),
      {item:cases[i],text:texts[i%2 ? (i-1)/2 : 50+i/2].split('|')[1],reuse})
    // Use a throwaway session to prepare the download cache.
    await measure(0,false)
    await p.context().route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort())
    await measure(0,true)
    const pairs=[]
    for(let i=0;i<cases.length;i++){
      const first=await measure(i,i%2===1)
      const second=await measure(i,i%2===0)
      assert.equal(first.t,second.t)
      assert.equal(first.v,second.v)
      pairs.push({id:cases[i].id,cold:i%2?second.ms:first.ms,warm:i%2?first.ms:second.ms})
      if(i%10===9) console.log('Browser pairs',i+1)
    }
    fs.writeFileSync(path.join(__dirname,'browser.json'),JSON.stringify(pairs,null,2)+'\n')
  } finally {await browser.close()}
}
run().finally(()=>server.close())
