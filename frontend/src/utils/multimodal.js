import {located} from './authority.js'

const hour=3600000
// Only the approximate grid travels to the weather provider.
export function contextKey(row,now=Date.now()){
  if(!located(row))return null
  const raw=row.created_at ?? row.createdAt
  if(!raw)return null
  const stamp=new Date(raw).getTime()
  if(!Number.isFinite(stamp)||stamp>now||now-stamp>7*24*hour)return null
  const grid=[row.latitude,row.longitude].map(v=>v.toFixed(1)).join(',')
  return {grid,end:Math.floor(stamp/hour)*hour}
}

export async function loadRain(grid,signal,send=fetch){
  const [latitude,longitude]=grid.split(',')
  const query=new URLSearchParams({latitude,longitude,hourly:'precipitation',past_days:9,forecast_days:1,timezone:'UTC',timeformat:'unixtime'})
  const response=await send('https://api.open-meteo.com/v1/forecast?'+query,{
    signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
  if(!response.ok)throw Error('Weather unavailable')
  const {hourly,hourly_units}=await response.json()
  if(hourly_units?.precipitation!=='mm'||!Array.isArray(hourly?.time)||!Array.isArray(hourly.precipitation))throw Error('Invalid weather')
  return new Map(hourly.time.map((t,i)=>[t*1000,hourly.precipitation[i]]))
}

export function rainfall(series,end){
  let mm=0
  for(let i=0;i<24;i++){
    const value=series?.get(end-i*hour)
    if(!Number.isFinite(value)||value<0)return null
    mm+=value
  }
  return Math.round(mm*10)/10
}

export function assess(row,results,series,now=Date.now()){
  const key=contextKey(row,now)
  const rain=key&&rainfall(series,key.end)
  const {text,photo}=results
  const positive=text?.label==='flooding or rising water'
  const visible=photo?.label==='a flooded street or submerged buildings'
  const document=photo?.label==='a screenshot, text or document'
  const conflict=(positive&&photo?.label==='a dry street or unrelated scene')||
    (visible&&text?.label==='an unrelated topic')
  // A score is a relative CLIP match, not a calibrated probability.
  const visual=visible && Number.isFinite(photo.score) && photo.score>=0.72 && photo.score<=1
  const state=document?'Document image':conflict?'Signals differ':
    [photo,text].includes('Unavailable')?'Manual review':
    !photo?.label||!text?.label?'Analysis pending':
    visible&&positive?'Flood signals agree':visual?'Strong visual signal':'Inconclusive'
  const detail={
    'Strong visual signal':'The photo suggests flooding. The description does not confirm it. Check both before verification.',
    'Document image':'Check for an original scene photo.',
    'Signals differ':'Compare the description with the scene before verification.',
    'Manual review':'A model is unavailable. Check the original evidence.',
    'Analysis pending':'Waiting for photo and text scores.',
    'Flood signals agree':'Both models suggest flooding. Confirm the location and timing.',
    Inconclusive:visible?'The photo suggests flooding. Check the report for context.':positive?'The text suggests flooding. Check the photo and surroundings.':'The models do not establish flooding. Review the original report.'
  }[state]
  const floodFlag=state==='Flood signals agree'||(visual&&!!text?.label)
  const headline=floodFlag && !positive?'Possible flood · '+state:state
  return {state,headline,detail,key,rain,location:located(row),floodFlag}
}
