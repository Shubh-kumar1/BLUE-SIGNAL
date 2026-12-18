import React,{useEffect,useState} from 'react'
import {CircleMarker,Tooltip,Popup} from 'react-leaflet'
import {day,forecast,sites} from '../utils/river'
import {coords} from '../utils/authority'

export function useRiverRisk(active){
  const [data,set]=useState(null)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(!active)return
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),30000)
    let live=true
    set(null)
    forecast(controller.signal).then(value=>{if(live)set(value)}).catch(()=>{if(live)set({error:true})})
    const now=Date.now()
    const refresh=setTimeout(()=>retry(n=>n+1),Math.min(3600000,86400000-now%86400000+100))
    return ()=>{live=false;controller.abort();clearTimeout(timer);clearTimeout(refresh)}
  },[active,attempt])
  return {data:data?.date && data.date!==day(Date.now())?null:data,retry:()=>retry(n=>n+1)}
}
const color={'Elevated':'#c2410c','Below trigger':'#335eaa','Unavailable':'#64748b'}
export function RiverMarkers({data}){
  return (data?.rows || sites).map(r=><CircleMarker key={r.name} center={coords(r)} radius={9}
    pathOptions={{color:'white',weight:2,fillColor:color[r.label] || '#64748b',fillOpacity:1}}>
    <Tooltip permanent direction={r.name==='Varanasi'?'left':'right'}>{r.name} · {r.label || (data?.error?'Unavailable':'Loading')}</Tooltip>
    <Popup><b>{r.name} · {r.label || 'No estimate'}</b>
      {r.flow!=null && <p>7-day precipitation {r.rain.toFixed(1)} mm<br/>Last daily flow {r.flow.toFixed(1)} m³/s<br/>
      High-flow threshold {r.threshold.toFixed(1)} m³/s<br/>Inputs through {day(data.time,-1)} UTC</p>}</Popup>
  </CircleMarker>)
}
export function RiverLegend({data,retry}){
  return <footer className="river-legend">
    {data?.error?<><b>Current data unavailable</b><button onClick={retry}>Retry</button></>:
      <b>{data?'High-flow outlook · '+data.target+' UTC':'Loading rainfall and river flow…'}</b>}
    <span>Experimental XGBoost · Three river sites · Independent of report filters</span>
    <span>Estimates flow above the local 98th percentile. Street flooding and safety cannot be inferred.</span>
    <details><summary>Sources and limitations</summary>
      <p>Uses seven completed UTC days of precipitation and modeled discharge. Select a marker for inputs.
      The 2021–24 backtest missed 25 of 110 high-flow days. Below trigger does not rule out flooding.</p>
      <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo weather</a> · <a href="https://open-meteo.com/en/docs/flood-api" target="_blank" rel="noreferrer">GloFAS via Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
    </details>
  </footer>
}
