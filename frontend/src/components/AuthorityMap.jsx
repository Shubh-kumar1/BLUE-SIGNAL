import React, { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Tooltip, useMap } from 'react-leaflet'
import { DomUtil } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { colors, coords, located, urgency } from '../utils/authority'
import {sites} from '../utils/river'
import {RiverLegend,RiverMarkers,useRiverRisk} from './RiverRisk'
import Hotspots from './Hotspots'
import RiverExplanation from './RiverExplanation'

function Density({ points }) {
  const map = useMap()
  useEffect(() => {
    const canvas = DomUtil.create('canvas', 'leaflet-zoom-hide', map.getPane('overlayPane'))
    canvas.style.pointerEvents = 'none'
    const ctx = canvas.getContext('2d')
    // Accumulate equal-weight radial kernels, then color by overlapping intensity.
    const palette = [[28,125,240],[13,193,197],[250,201,55],[246,96,32],[196,24,66]]
    function draw() {
      const {x:w,y:h} = map.getSize()
      if (!w || !h) return
      canvas.width = w
      canvas.height = h
      DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0,0]))
      const radius = Math.min(48, Math.max(28, w / 18))
      for (const row of points) {
        const {x,y} = map.latLngToContainerPoint(coords(row))
        if (x < -radius || y < -radius || x > w + radius || y > h + radius) continue
        const gradient = ctx.createRadialGradient(x,y,0,x,y,radius)
        gradient.addColorStop(0,'rgba(0,0,0,.42)')
        gradient.addColorStop(1,'rgba(0,0,0,0)')
        ctx.fillStyle = gradient
        ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
      }
      const image = ctx.getImageData(0,0,w,h)
      const data = image.data
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i+3]) continue
        const t = data[i+3] / 255 * 4
        const n = Math.min(3, Math.floor(t))
        for (let j=0; j<3; j++) data[i+j] = palette[n][j] + (palette[n+1][j]-palette[n][j])*(t-n)
        data[i+3] = Math.min(218, data[i+3]*1.9)
      }
      ctx.putImageData(image,0,0)
    }
    draw()
    map.on('moveend resize', draw)
    return () => { map.off('moveend resize', draw); canvas.remove() }
  }, [map,points])
  return null
}

function View({ points, active, reset }) {
  const map = useMap()
  const last = useRef(null)
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  useEffect(() => {
    if (active && located(active)) {
      if (last.current !== active.id) map.setView(coords(active), 15)
      last.current = active.id
    } else if (points.length && last.current !== reset) {
      map.fitBounds(points.map(coords), { padding: points===sites?[85,48]:[42,42], maxZoom: 15, animate:false })
      last.current = reset
    }
  }, [points,active,reset,map])
  return null
}

export default function AuthorityMap({ rows, active, select, filterKey, demo }) {
  const [mode,setMode]=useState('Heatmap')
  const risk=mode==='River risk' && !active
  const hotspots=mode==='Hotspots' && !active
  const heat=mode==='Heatmap'
  const outlook=useRiverRisk(risk)
  const [site,setSite]=useState(null)
  const selected=risk && outlook.data?.rows?.find(r=>r.name===site && r.features)
  useEffect(()=>{if(!selected)setSite(null)},[selected])
  useEffect(()=>{if(active && ['Hotspots','River risk'].includes(mode))setMode('Pins')},[active,mode])
  const [reset, setReset] = useState(0)
  const [failed, setFailed] = useState(false)
  const points = useMemo(() => rows.filter(located), [rows])
  return <section className="ops-card ops-map">
    <header><h2>Flood map</h2>
      <div className="ops-tabs">{['Heatmap','Pins','Hotspots','River risk'].map(name =>
        <button key={name} aria-pressed={mode===name} onClick={() => {if(name==='River risk'||name==='Hotspots')select(null);setMode(name)}}>{name}</button>)}</div>
      <button onClick={() => { select(null); setReset(v => v+1) }}>Fit map</button>
    </header>
    <MapContainer center={[21,79]} zoom={4} scrollWheelZoom={false} className="ops-canvas">
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        eventHandlers={{tileerror:()=>setFailed(true),tileload:()=>setFailed(false)}}/>
      <View points={risk?sites:points} active={active} reset={(risk?'river':filterKey) + ':' + reset}/>
      {risk && <RiverMarkers data={outlook.data} choose={setSite}/>}
      {heat && <Density points={points}/>}
      {hotspots && <Hotspots points={points} demo={demo} select={select}/> }
      {!risk && !hotspots && points.map(row => <CircleMarker key={row.id} center={coords(row)}
        radius={active === row ? 10 : heat ? 5 : 8}
        pathOptions={{ color:'white', weight:2, fillOpacity:1, fillColor:heat ? '#163856' : colors[urgency(row)] }}
        eventHandlers={{click: () => select(row)}}>
        <Tooltip>{row.location_name} · {row.title}</Tooltip>
      </CircleMarker>)}
    </MapContainer>
    {selected && <RiverExplanation row={selected} data={outlook.data} close={()=>setSite(null)}/>}
    {risk?<RiverLegend {...outlook} choose={setSite}/>:<footer>{hotspots ? <span>Report groups · unverified reports included</span> : heat ? <span>Report density　Low <i/> High</span> : <span>Pin colour shows urgency</span>}
      <span>{failed ? 'Street tiles unavailable' : points.length + ' of ' + rows.length + ' mapped'}</span>
    </footer>}
  </section>
}
