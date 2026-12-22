import {Annotation,StateGraph,START,END} from '@langchain/langgraph/web'
import {located,verified,urgency} from './authority.js'

const stamp=r=>new Date(r.created_at??r.createdAt??NaN).getTime()
const rad=Math.PI/180
function distance(a,b){
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))
}

// The index stays outside graph state. Never copy photos, credentials or raw
// instructions from reports into the action planner.
export function incidentIndex(rows){
  const ids=new Map(),bands=new Map()
  for(const r of rows){
    ids.set(r.id,r)
    if(!located(r)||!Number.isFinite(stamp(r)))continue
    const band=Math.floor(r.latitude*100)
    if(!bands.has(band))bands.set(band,[])
    bands.get(band).push(r)
  }
  return {ids,bands}
}
const rescue=/\b(?:trapped|stranded|drowning|marooned|rescue|sos|bachao|phanse|fase|phasa|phasi)\b|फंस|फँस|बचाओ|डूब रहे|बचाव/iu

export function inputs(row,index,analysis,demo=false){
  const {ids,bands}=index
  const scores=analysis.results(row)
  const task=scores.triage
  const photo=!!(row.media_url||row.image)
  const evidence=photo?analysis.weather(row,scores):null
  const peers=[]
  const sameFeed=r=>r.id!==row.id&&(!demo||!!r.local===!!row.local)
  const time=stamp(row)
  const pin=located(row)
  if(pin&&Number.isFinite(time)){
    const band=Math.floor(row.latitude*100)
    for(let k=band-1;k<=band+1;k++)for(const other of bands.get(k)||[]){
      if(!sameFeed(other))continue
      const elapsed=Math.abs(stamp(other)-time)
      if(elapsed>7200000)continue
      const metres=distance(row,other)
      if(metres<=500)peers.push({id:other.id,metres:Math.round(metres),minutes:Math.round(elapsed/60000),verified:verified(other)})
    }
  }
  const duplicates=[...new Set(task?.duplicates||[])].filter(id=>ids.has(id)&&sameFeed(ids.get(id))).slice(0,5)
  const nearby=peers.filter(p=>!duplicates.includes(p.id))
    .sort((a,b)=>Number(b.verified)-Number(a.verified)||a.metres-b.metres).slice(0,3)
  return {id:row.id,reviewed:verified(row),pin,high:urgency(row)==='High',
    rescue:task?.priority==='First'||rescue.test([row.title,row.description].join(' ')),
    photo,signal:evidence?.headline||null,rain:evidence?.rain??null,end:evidence?.key?.end,
    text:scores.text?.label||null,visual:scores.photo?.label||null,
    duplicates,nearby,check:task?.check==='ready',timed:Number.isFinite(time)}
}

const State=Annotation.Root({input:Annotation(),steps:Annotation(),actions:Annotation()})
const action=(code,title,reason,ids,source='Report')=>({code,title,reason,ids,source})
const tool=(name,run)=>s=>({steps:[...s.steps,name],actions:[...s.actions,...run(s.input)]})
const tools={
  screen:tool('screen',x=>x.rescue?[action('rescue','Prioritize immediate human review',
    'Possible distress language or a first-priority alert. Check the original wording and current needs.',[x.id])]:
    x.high?[action('urgency','Review the high urgency rating','Check the reported impact and timing.',[x.id])]:[]),
  location:tool('location',x=>!x.pin?[action('pin','Request a location or landmark','The report has no usable map pin.',[x.id])]:
    !x.timed?[action('time','Confirm when this happened','No usable timestamp for nearby comparisons.',[x.id])]:[]),
  evidence:tool('evidence',x=>{
    const out=[]
    if(x.photo){
      const title=x.signal.includes('Signals differ')?'Resolve the photo and text mismatch':
        x.signal==='Document image'?'Request an original scene photo':
        !x.visual||!x.text?'Review the original while scores are incomplete':'Compare the scene with the description'
      out.push(action('evidence',title,x.signal+'. Text: '+(x.text||'not scored')+'. Photo: '+(x.visual||'not scored')+'.',[x.id],'AI review'))
    }else if(x.text)out.push(action('text','Check the text against a local update','Text model: '+x.text+'. No photo attached.',[x.id],'AI review'))
    if(x.rain!=null&&Number.isFinite(x.end))out.push(action('rain','Cross-check local conditions',
      x.rain+' mm modeled over 24 h ending '+new Date(x.end).toISOString().slice(0,13).replace('T',' ')+':00 UTC. Rainfall alone cannot confirm or rule out flooding.',[x.id],'Open-Meteo'))
    return out
  }),
  compare:tool('compare',x=>{
    const out=[]
    if(x.duplicates.length)out.push(action('duplicate','Compare possible duplicates before counting',
      'The saved similarity check linked these reports. Keep them separate until reviewed.',[x.id,...x.duplicates],'Similarity check'))
    if(x.nearby.length)out.push(action('nearby','Compare nearby reports',
      x.nearby.map(p=>'#'+String(p.id).slice(0,8)+' · '+p.metres+' m · '+p.minutes+' min apart · '+(p.verified?'verified':'unverified')).join(' / ')+'. Proximity alone is not corroboration.',
      [x.id,...x.nearby.map(p=>p.id)],'Pins and times'))
    if(!x.check&&!x.duplicates.length)out.push(action('gap','Check for overlapping reports manually','No completed similarity check is available.',[x.id]))
    return out
  })
}
function route({input:x,steps}){
  if(!steps.includes('location'))return 'location'
  if((x.photo||x.text)&&!steps.includes('evidence'))return 'evidence'
  if((x.duplicates.length||x.pin&&x.timed)&&!steps.includes('compare'))return 'compare'
  return 'finish'
}
const graph=new StateGraph(State).addNode('plan',s=>({steps:s.steps}))
  .addNode('finish',s=>({actions:s.actions.length?s.actions:[action('review','Confirm the reported impact','Check the description and time before deciding.',[s.input.id])]}))
for(const [name,fn] of Object.entries(tools))graph.addNode(name,fn).addEdge(name,'plan')
graph.addEdge(START,'screen').addConditionalEdges('plan',route,['location','evidence','compare','finish']).addEdge('finish',END)
const compiled=graph.compile()
export async function investigate(input){
  const {actions,steps}=await compiled.invoke({input,steps:[],actions:[]})
  return {actions,steps}
}
