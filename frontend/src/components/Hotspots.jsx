import React,{useEffect,useState} from 'react'
import {CircleMarker,Marker,Tooltip,useMap} from 'react-leaflet'
import {divIcon} from 'leaflet'
import api from '../api/api'
import {coords,verified} from '../utils/authority'
import {candidates,localGroups} from '../utils/spatial'

export default function Hotspots({points,demo,select}) {
  const map=useMap()
  const [,tick]=useState(Date.now)
  const [data,setData]=useState(null)
  const [focus,setFocus]=useState(null)
  const recent=candidates(points,Date.now())
  const rows=recent.slice(0,500)
  const key=JSON.stringify(rows.map(r=>r.id))
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),30000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    const controller=new AbortController()
    const save=(groups,source)=>{
      if(!controller.signal.aborted)setData({key,groups,source})
    }
    setFocus(null)
    if(rows.length<3)save([],'')
    else if(demo)save(localGroups(rows),'Practice')
    else {
      const timer=setTimeout(()=>save(localGroups(rows),'Approximate · syncing'),1500)
      api.post('/auth/authority/clusters',{ids:JSON.parse(key)},{
        signal:controller.signal,headers:{Authorization:'Bearer '+localStorage.getItem('token')}
      }).then(r=>save(r.groups,'PostGIS')).catch(()=> {
        if(!controller.signal.aborted)save(localGroups(rows),'Approximate · local')
      }).finally(()=>clearTimeout(timer))
      return ()=>{clearTimeout(timer);controller.abort()}
    }
    return ()=>controller.abort()
  },[key,demo])
  const ready=data?.key===key
  const byId=new Map(rows.map(row=>[row.id,row]))
  const groups=ready?data.groups.map(ids=>ids.map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>rows.indexOf(a)-rows.indexOf(b))):[]
  const chosen=groups.find(group=>group[0]?.id===focus)
  function inspect(group){
    setFocus(group[0].id)
    map.fitBounds(group.map(coords),{maxZoom:16,padding:[45,45]})
  }
  return <>
    {!chosen && groups.map(group=>{
      const latest=group[0]
      const icon=divIcon({className:'geo-badge',html:String(group.length),iconSize:[42,42]})
      return <Marker key={latest.id} position={coords(latest)} icon={icon}
        title={group.length+' reports · inspect hotspot'} eventHandlers={{click:()=>inspect(group)}}>
        <Tooltip>{group.length} reports · {group.filter(verified).length} verified</Tooltip>
      </Marker>
    })}
    {chosen?.map(r=><CircleMarker key={r.id} center={coords(r)} radius={7}
      pathOptions={{fillColor:'#ee7821',color:'white',fillOpacity:1,weight:2}}
      eventHandlers={{click:()=>select(r)}}><Tooltip>{r.title}</Tooltip></CircleMarker>)}
    <div className="geo-panel" onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      <strong aria-live="polite">{ready?groups.length+(groups.length===1?' hotspot':' hotspots'):'Checking reports…'} {ready&&data.source&&' · '+data.source}</strong>
      <small>3+ reports linked within 500 m · 24 h{recent.length>500?' · newest 500 only':''}</small>
      {chosen?<><button onClick={()=>{setFocus(null);map.fitBounds(rows.map(coords),{maxZoom:15,padding:[40,40]})}}>← All hotspots</button>
        {chosen.map(r=><button key={r.id} onClick={()=>select(r)}>{r.title || 'Pinned report'} · {verified(r)?'Verified':'Pending'}</button>)}</>:
        groups.map((g,i)=><button key={g[0].id} onClick={()=>inspect(g)}>{g[0].location_name||'Area '+(i+1)} · {g.length} reports</button>)}
    </div>
  </>
}
