import React, { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import OfflineAtlas from './OfflineAtlas'

const icon = divIcon({
  className: 'incident-pin',
  iconSize: [40, 46],
  iconAnchor: [20, 46],
  html: '<svg viewBox="0 0 40 46"><path fill="#075bd8" stroke="white" stroke-width="3" d="M20 44Q3 27 3 19a17 17 0 1 1 34 0Q37 27 20 44Z"/><circle cx="20" cy="19" r="7" fill="white"/></svg>'
})

function MapEvents({ place }) {
  useMapEvents({ click: event => place(event.latlng.wrap()) })
  return null
}

export default function LocationPicker({ point, onChange, account, online, lite, saver }) {
  const map = useRef(null)
  const request = useRef(0)
  const [finding, setFinding] = useState(false)
  const [message, setMessage] = useState('')
  const [offline, setOffline] = useState(false)
  const local = offline || !online || saver
  const storageKey='bs-landmarks:'+account
  const [places,setPlaces]=useState(()=>{
    try{return JSON.parse(localStorage.getItem(storageKey)||'[]')}catch{return []}
  })
  const landmark=useRef(null)
  function update(next){
    try{
      localStorage.setItem(storageKey,JSON.stringify(next))
      setPlaces(next)
      setMessage(next.length?'Saved locally on this browser.':'Saved landmarks removed.')
    }catch{setMessage('Browser storage unavailable.')}
  }
  function choose(p){
    landmark.current.value=p.name
    place({lat:p.point[0],lng:p.point[1]})
    map.current?.setView(p.point,16,{animate:false})
  }
  function remember(){
    const name=landmark.current.value.trim()
    if(!point || !name)return setMessage('Choose a pin and enter a nearby landmark first.')
    update([{point,name},...places.filter(p=>p.name!==name)].slice(0,25))
  }
  useEffect(() => () => { request.current++ }, [])

  useEffect(() => {
    const observer = new ResizeObserver(() => map.current?.invalidateSize())
    if (map.current) observer.observe(map.current.getContainer())
    return () => observer.disconnect()
  }, [lite])

  function place({ lat, lng }) {
    request.current++
    setFinding(false)
    setMessage(lite?'Location selected.':'Pin placed. Drag it to adjust.')
    onChange([lat, lng])
  }

  function locate() {
    const id = ++request.current
    const fallback = () => {
      if (id !== request.current) return
      setFinding(false)
      setMessage('GPS unavailable. Select a saved landmark or use the map.')
    }
    if (!navigator.geolocation) return fallback()
    setFinding(true)
    setMessage('')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id !== request.current) return
      const next = [coords.latitude, coords.longitude]
      onChange(next)
      map.current?.setView(next, 17,{animate:false})
      setFinding(false)
      setMessage('GPS accuracy ±' + Math.ceil(coords.accuracy) + (lite?' m. Check the coordinates.':' m. Drag the pin to adjust.'))
    }, fallback, { enableHighAccuracy: !saver, timeout: 12000, maximumAge: saver ? 30000 : 0 })
  }

  return <section className="rf-panel">
    <small className="bs-kicker">01 · Location</small><div className="rf-row map-heading"><h2>Where is the flooding?</h2>
    <button className="rf-gps" type="button" onClick={locate} disabled={finding}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
      </svg>{finding ? 'Finding your location…' : 'Use my location'}
    </button></div>
    <div role="status">{message || (lite?'Use GPS or a saved landmark.':'Click the map to drop a pin or use your location.')}</div>
    {!lite && <MapContainer ref={map} className="rf-map" center={point || (local && places[0]?.point) || [21,79]} zoom={point || (local && places.length)?15:4} minZoom={2} maxZoom={19}
      zoomAnimation={!saver} fadeAnimation={!saver}
      scrollWheelZoom={false} maxBounds={[[-85,-180],[85,180]]}>
      {local?<OfflineAtlas places={places} choose={choose}/>:<TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        eventHandlers={{ tileerror: () => setOffline(true), tileload: () => setOffline(false) }}/> }
      <MapEvents place={place}/>
      {point && <Marker position={point} icon={icon} draggable title="Flood location"
        eventHandlers={{ dragend: e => place(e.target.getLatLng().wrap()) }}/>}
    </MapContainer>}
    {!lite && local && <div role="status">Offline overview · Coastlines and saved landmarks only. Use GPS for a precise pin. No road or safety data.
      {online && !saver && <button type="button" onClick={()=>setOffline(false)}>Retry streets</button>}</div>}
    <div className="rf-row">
      <output>{point ? point.map(n => n.toFixed(6)).join(', ') : 'No pin yet'}</output>
      {!lite && <button type="button" onClick={() => place(map.current.getCenter().wrap())}>Pin centre</button>}
    </div>
    <label>Nearby landmark <small>(optional)</small>
      <input ref={landmark} name="landmark" maxLength="160" placeholder="Street, bridge or locality"/>
    </label>
    <div className="places22">
      {places.map(p=><button key={p.name} type="button" onClick={()=>choose(p)}>{p.name}</button>)}
    </div>
    <details>
      <summary>Prepare offline landmarks</summary>
      <p>Pin a familiar place and name it above. Up to 25 points stay on this browser, visible to anyone using this account here. Reusing a name replaces its pin.</p>
      <button type="button" onClick={remember}>Save landmark</button>
      {places.length>0 && <button type="button" onClick={()=>{if(confirm('Remove these local landmarks?'))update([])}}>Clear saved places</button>}
    </details>
  </section>
}
