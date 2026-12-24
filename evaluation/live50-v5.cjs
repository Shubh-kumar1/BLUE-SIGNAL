// Run against an authenticated private practice feed in a fresh Chrome context.
const {chromium}=require('playwright-core')
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {incidents,counts,refusals}=require(process.argv.includes('--v6')?'./live50-v6.json':'./live50-v5.json')
const langs=['en','hi','mixed']
const cases=incidents.flatMap(([, , , ,facts,...qs],i)=>qs.map((q,j)=>({q,lang:langs[j],facts,expected:[i+1],type:'fact'})))
for(const [lang,q,expected] of counts)cases.push({q,lang,expected,type:'count'})
for(const [lang,q] of refusals)cases.push({q,lang,expected:[],type:'refuse'})
assert.equal(new Set(cases.map(x=>x.q)).size,50)
const site='https://blue-signal.vercel.app'
const id=n=>'v5qa'+String(n).padStart(4,'0')
async function run(){
 const dest=process.argv[2]
 assert(dest && !fs.existsSync(dest))
 const browser=await chromium.launch({channel:'chrome',downloadsPath:process.env.TEMP})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(25000)
 const sha=(await (await p.request.get(site+'/revision.json')).json()).sha
 console.log('revision',sha)
 await p.goto(site+'/auth',{waitUntil:'domcontentloaded'})
 await p.getByRole('button',{name:'Authority',exact:true}).click()
 assert.equal(new URL(p.url()).origin,site)
 const [user,password]=fs.readFileSync(process.env.PRACTICE_FILE,'utf8').split(/\r?\n/).find(x=>x.startsWith('Authority123 ')).trim().split(/\s+/)
 await p.locator('[name=username]').fill(user)
 await p.locator('[name=password]').fill(password)
 await p.locator('form .primary').click()
 await p.waitForURL(site+'/demo/authority')
 const panel=p.locator('.report-chat')
 await panel.locator(':scope > summary').click()
 await panel.locator('input[type=checkbox]').first().check()
 assert.equal(await panel.locator('input[type=checkbox]').last().isChecked(),false)
 await p.evaluate(async rows=>{
  await new Promise((resolve,reject)=>{
   const open=indexedDB.open('blue-signal-outbox',1)
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>{
    const tx=open.result.transaction('reports','readwrite')
    for(const row of rows)tx.objectStore('reports').put(row)
    tx.oncomplete=()=>{open.result.close();window.dispatchEvent(new Event('outbox'));resolve()}
    tx.onabort=()=>reject(tx.error)
   }
  })
 },incidents.map(([location_name,urgency_level,verified,description],i)=>({
    id:id(i+1),owner:'demo',state:'practice',time:Date.now()-i*60000,verifiedAt:verified?Date.now():null,
    fields:{title:'Flood report',description,location_name,urgency_level,latitude:20+i*.01,longitude:74}
 })))
 await p.waitForFunction(()=>document.body.innerText.includes('v5qa0001'))
 console.log('practice ready')
 const results=[]
 let status=[]
 p.on('response',r=>{if(r.url()===site+'/api/copilot')status.push(r.status())})
 for(const c of cases){
  status=[]
  await panel.locator('form input').fill(c.q)
  await panel.evaluate(el=>{
   el.querySelector('form').addEventListener('submit',()=>{
    window.start=performance.now()
    window.direct=null
    const observer=new MutationObserver(()=>{
     if(!el.querySelector('.cp-direct'))return
     window.direct??=performance.now()-window.start
     if(!el.querySelector('[role=status]')){
      window.end=performance.now()-window.start
      observer.disconnect()
     }
    })
    window.end=null
    observer.observe(el,{childList:true,subtree:true,characterData:true})
   },{once:true})
  })
  await panel.locator('form button').click()
  await p.waitForFunction(()=>window.end!=null)
  const result=await panel.locator('article').last().evaluate(el=>({
   search:Math.round(window.direct),ms:Math.round(window.end),
   message:el.querySelector('.cp-direct p').textContent,
   text:el.querySelector('.copilot-answer p')?.firstChild.textContent.trim()||null,
   link:el.querySelector('.copilot-answer button')?.textContent||null,
   sources:[...el.querySelectorAll('.citations button')].map(b=>[b.querySelector('strong').textContent,b.querySelector('span').textContent,b.disabled,b.querySelector('small').textContent])
  }))
  const ids=result.sources.map(([label])=>Number(label.match(/^#v5qa(\d+)/)?.[1]||0))
  const exact=ids.slice().sort((a,b)=>a-b).join()===c.expected.join() && result.sources.every(([label,excerpt,disabled,meta],i)=>{
    const row=incidents[ids[i]-1]
    return row && !disabled && label.includes(row[0]) && excerpt===row[3] && meta.startsWith(row[2]?'Verified':'Unverified')
  })
  const cited=ids[Number(result.link?.match(/\[(\d+)\]/)?.[1])-1]
  const norm=x=>x.toLowerCase().replace(/^(a|an|the) /,'').replace(/[.!]$/,'').trim()
  const grounded=result.text?norm(result.text)===norm(incidents[cited-1]?.[3]||''):null
  const ok=exact && (c.type==='fact'?cited===c.expected[0] && grounded && c.facts.split(' ').every(w=>norm(result.text).split(' ').includes(w)):
   c.type==='count'? !status.length && result.message.startsWith(c.expected.length+' matching report'):!result.text && !status.length)
  results.push({...c,...result,status,ids,exact,grounded,ok:!!ok})
  fs.writeFileSync(dest,JSON.stringify({sha,results},null,2)+'\n')
  console.log(results.length,ok?'pass':'check',result.ms,status.join(','),ids.join(','))
  await panel.getByText('Clear chat',{exact:true}).click()
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.message.split('\n').slice(0,3).join(' '));process.exitCode=1})
