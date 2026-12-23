import {estimate} from './outlook.js'
import model from './flowModel.json' with {type:'json'}
export const sites=model.sites
export const day=(now,offset=0)=>new Date(now+offset*86400000).toISOString().slice(0,10)
export function score(features){
  const x=features.map(Math.fround)
  let margin=Math.log(model.base/(1-model.base))
  for(let node of model.trees){
    while(Array.isArray(node))node=node[x[node[0]]<Math.fround(node[1])?2:3]
    margin+=node
  }
  return 1/(1+Math.exp(-margin))
}
function windowFor(response,field,now,site){
  if(!response?.daily || response.utc_offset_seconds!==0 ||
    !(Math.abs(response.latitude-site.latitude)<.2 && Math.abs(response.longitude-site.longitude)<.2) ||
    response.daily_units?.[field] !== (field==='river_discharge'?'m³/s':'mm'))return null
  const {daily}=response
  const values=Array.from({length:7},(_,i)=>daily[field]?.[daily.time?.indexOf(day(now,i-7))])
  return values.every(n=>Number.isFinite(n)&&n>=0)?values:null
}
export function predict(rivers,rainfall,now){
  return sites.map((site,i)=>{
    const q=windowFor(rivers[i],'river_discharge',now,site)
    const p=windowFor(rainfall[i],'precipitation_sum',now,site)
    if(!q || !p)return {...site,label:'Unavailable'}
    const sum=a=>a.reduce((s,n)=>s+n,0)
    const t=site.threshold
    const features=[q[6]/t,(q[6]-q[4])/t,p[6],sum(p.slice(4)),sum(p),t]
    const sequence=[...features,(q[6]-q[5])/t,(q[6]-q[0])/t,sum(q)/7/t,Number(day(now,-1).slice(5,7))]
    const outlook=[1,2,3].map(offset=>({
      date:day(now,offset),...estimate(site,sequence,offset-1)
    }))
    const result=score(features)
    return {...site,features,outlook,flow:q[6],rain:sum(p),label:result>=model.threshold?'Elevated':'Below trigger'}
  })
}
let cache
export async function forecast(signal){
  const now=Date.now()
  if(cache && cache.date===day(now) && now-cache.time<3600000)return cache
  const params=new URLSearchParams({latitude:sites.map(s=>s.latitude).join(','),longitude:sites.map(s=>s.longitude).join(','),
    past_days:7,forecast_days:1,timezone:'GMT'})
  async function get(url){
    const res=await fetch(url+'&'+params,{signal,referrerPolicy:'no-referrer',credentials:'omit'})
    if(!res.ok)throw Error('Data unavailable')
    return res.json()
  }
  const [flow,rain]=await Promise.all([get('https://flood-api.open-meteo.com/v1/flood?daily=river_discharge'),
    get('https://api.open-meteo.com/v1/forecast?daily=precipitation_sum')])
  const rows=predict(flow,rain,now)
  if(!rows.some(r=>r.flow!=null) || day(now)!==day(Date.now()))throw Error('Missing current inputs')
  return cache={date:day(now),time:now,target:day(now,1),rows}
}
