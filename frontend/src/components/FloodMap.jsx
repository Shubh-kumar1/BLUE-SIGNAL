import React, { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet'
import { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '../styles/FloodMap.css'

const colors = { critical: '#ad1641', high: '#db4035', medium: '#b46500', moderate: '#b46500', low: '#087c79' }
const color = r => colors[r.urgency_level?.toLowerCase()] || '#526780'
const located = r => Number.isFinite(r.latitude) && Math.abs(r.latitude) <= 90 &&
  Number.isFinite(r.longitude) && Math.abs(r.longitude) <= 180
const point = r => [r.latitude, r.longitude]

function Viewport({ reports, active, reset }) {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  useEffect(() => {
    if (active && located(active)) map.setView(point(active), 14)
    else if (reports.some(located)) map.fitBounds(reports.filter(located).map(point), { padding: [44,44], maxZoom: 13 })
  }, [map, reports, active, reset])
  return null
}

export default function FloodMap({ reports, onSelect, selection }) {
  const [level, setLevel] = useState('')
  const [selected, select] = useState(null)
  const [failed, setFailed] = useState(false)
  const [reset, setReset] = useState(0)
  const visible = React.useMemo(() => reports.filter(r => !level || r.urgency_level === level), [reports, level])
  const active = visible.find(r => r.id === (onSelect ? selection?.id : selected))
  function focus(report) {
    select(report?.id ?? null)
    onSelect?.(report)
  }
  return <section className="atlas" aria-label="Flood reports">
    <div className="atlas-tools">
      <strong>{visible.length} reports</strong>
      <select aria-label="Filter by urgency" value={level} onChange={e => { setLevel(e.target.value); focus(null) }}>
        <option value="">All urgency levels</option>
        {[...new Set(reports.map(r => r.urgency_level).filter(Boolean))].map(l => <option key={l}>{l}</option>)}
      </select>
      <button onClick={() => { focus(null); setReset(reset + 1) }}>Fit map</button>
    </div>
    <MapContainer center={[21,79]} zoom={4} scrollWheelZoom={false} className="atlas-map">
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        eventHandlers={{ tileerror: () => setFailed(true), tileload: () => setFailed(false) }} />
      <Viewport reports={visible} active={active} reset={reset}/>
      {visible.map((r,i) => located(r) && <Marker key={r.id} position={point(r)}
        title={r.title} alt={r.title} zIndexOffset={active === r ? 1000 : 0}
        icon={divIcon({className:'atlas-pin', iconSize:[36,36], html:'<span style="background:'+color(r)+'">'+(i+1)+'</span>'})}
        eventHandlers={{click: () => focus(r)}} />)}
    </MapContainer>
    {failed && <small role="status">Some streets could not load. Use the report list below.</small>}
    {active && <div className="atlas-detail" role="status"><strong>{active.title}</strong> · {active.location_name} · {active.urgency_level || 'Unclassified'}<br/>{active.description}</div>}
    <div className="atlas-list">
      {visible.map((r,i) => <button key={r.id} aria-pressed={active === r} onClick={() => focus(r)}>
        <b style={{color:color(r)}}>{i+1} · {r.urgency_level || 'Unclassified'}</b>
        <strong>{r.location_name || r.title}</strong>{!located(r) && 'No coordinates'}
      </button>)}
    </div>
  </section>
}
