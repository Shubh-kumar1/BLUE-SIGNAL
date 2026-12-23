import React, { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import { divIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'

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

export default function LocationPicker({ point, onChange }) {
  const map = useRef(null)
  const request = useRef(0)
  const [finding, setFinding] = useState(false)
  const [message, setMessage] = useState('')
  const [offline, setOffline] = useState(false)
  useEffect(() => () => { request.current++ }, [])

  useEffect(() => {
    const observer = new ResizeObserver(() => map.current?.invalidateSize())
    if (map.current) observer.observe(map.current.getContainer())
    return () => observer.disconnect()
  }, [])

  function place({ lat, lng }) {
    request.current++
    setFinding(false)
    setMessage('Pin placed. Drag it to adjust.')
    onChange([lat, lng])
  }

  function locate() {
    const id = ++request.current
    const fallback = () => {
      if (id !== request.current) return
      setFinding(false)
      setMessage('GPS unavailable. Click the map to set a location.')
    }
    if (!navigator.geolocation) return fallback()
    setFinding(true)
    setMessage('')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id !== request.current) return
      const next = [coords.latitude, coords.longitude]
      onChange(next)
      map.current?.setView(next, 17)
      setFinding(false)
      setMessage('GPS accuracy ±' + Math.ceil(coords.accuracy) + ' m. Drag the pin to adjust.')
    }, fallback, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 })
  }

  return <section className="rf-panel">
    <small className="bs-kicker">01 · Location</small><div className="rf-row map-heading"><h2>Where is the flooding?</h2>
    <button className="rf-gps" type="button" onClick={locate} disabled={finding}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
      </svg>{finding ? 'Finding your location…' : 'Use my location'}
    </button></div>
    <div role="status">{message || 'Click the map to drop a pin or use your location.'}</div>
    <MapContainer ref={map} className="rf-map" center={[21,79]} zoom={4} minZoom={2}
      scrollWheelZoom={false} maxBounds={[[-85,-180],[85,180]]}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        eventHandlers={{ tileerror: () => setOffline(true), tileload: () => setOffline(false) }}/>
      <MapEvents place={place}/>
      {point && <Marker position={point} icon={icon} draggable title="Flood location"
        eventHandlers={{ dragend: e => place(e.target.getLatLng().wrap()) }}/>}
    </MapContainer>
    {offline && <div role="status">Map unavailable. You can still use GPS.</div>}
    <div className="rf-row">
      <output>{point ? point.map(n => n.toFixed(6)).join(', ') : 'No pin yet'}</output>
      <button type="button" onClick={() => place(map.current.getCenter().wrap())}>Pin centre</button>
    </div>
    <label>Nearby landmark <small>(optional)</small>
      <input name="landmark" maxLength="160" placeholder="Street, bridge or locality"/>
    </label>
  </section>
}
