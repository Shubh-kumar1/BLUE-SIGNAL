import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API_BASE_URL } from '../api/api'
import HotspotDigest from '../components/HotspotDigest'
import '../styles/AuthorityDashboard.css'
import FloodMap from '../components/FloodMap'

function AuthorityDashboard() {
  const navigate = useNavigate()
  const [connection, setConnection] = useState('Connecting to the report service…')
  const [reports, setReports] = useState([])
  const [selectedReport, setSelectedReport] = useState(null)
  const eventSourceRef = useRef(null)

  useEffect(() => {
    const token = localStorage.getItem('token')
    const userData = JSON.parse(localStorage.getItem('user') || '{}')
    if (!token || userData.role !== 'authority') {
      navigate('/auth')
      return
    }


    ;(async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/api/auth/authority/hotspots`, {
          headers: { Authorization: `Bearer ${token}` }
        })
        setConnection('')
        setReports(res.data.hotspots || [])
      } catch (e) {
        setConnection('Reports unavailable. Check your connection and refresh.')
        console.error(e)
      }
    })()

    try {
      const es = new EventSource(`${API_BASE_URL}/api/auth/authority/hotspots/stream?token=${encodeURIComponent(token)}`)
      eventSourceRef.current = es
      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data)
          setConnection('')
          if (msg.type === 'snapshot' && Array.isArray(msg.data)) {
            setReports(msg.data)
          } else if (msg.type === 'hotspot' && msg.data) {
            setReports(prev => {
              const exists = prev.some(r => r.id === msg.data.id)
              if (exists) return prev.map(r => (r.id === msg.data.id ? msg.data : r))
              return [msg.data, ...prev]
            })
          }
        } catch (err) {
          console.error('SSE parse error', err)
        }
      }
      es.onerror = (e) => {
        setConnection('Live updates disconnected. Reports may be incomplete.')
        console.warn('SSE error', e)
      }
    } catch (e) {
      console.error('SSE init error', e)
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }
    }
  }, [navigate])



  return (<div className="authority-page">
      <div className="header">
        <h1>AUTHORITY DASHBOARD</h1>
        <div>
          <button onClick={() => {
            const token = localStorage.getItem('token')
            if (!token) return
            window.open(`${API_BASE_URL}/api/auth/authority/reports/export?format=json&token=${encodeURIComponent(token)}`,'_blank')
          }} className="btn" style={{ marginRight: 16 }}>DOWNLOAD JSON</button>
          <button onClick={() => {
            const token = localStorage.getItem('token')
            if (!token) return
            window.open(`${API_BASE_URL}/api/auth/authority/reports/export?format=csv&token=${encodeURIComponent(token)}`,'_blank')
          }} className="btn" style={{ marginRight: 16 }}>DOWNLOAD CSV</button>
          <button onClick={() => { localStorage.clear(); navigate('/auth') }} className="btn">LOGOUT</button>
        </div>
      </div>

      {connection && <p role="status">{connection}</p>}<div className="main">
        <FloodMap reports={reports} onSelect={setSelectedReport} selection={selectedReport} />

        <div className="side-panel">
          {selectedReport ? (
            <div className="report-details">
              <h2>{selectedReport.title}</h2>
              <div className="section">
                <h3>LOCATION</h3>
                <p>{selectedReport.location_name || 'Unknown'}</p>
              </div>
              <div className="section">
                <h3>URGENCY</h3>
                <p>{selectedReport.urgency_level}</p>
              </div>
              <div className="section">
                <h3>TYPE</h3>
                <p>{selectedReport.flood_type}</p>
              </div>
              <div className="section">
                <h3>SUMMARY</h3>
                <p>{selectedReport.ai_summary || 'No summary'}</p>
              </div>
              <div className="section">
                <h3>DESCRIPTION</h3>
                <p>{selectedReport.description}</p>
              </div>
              <HotspotDigest key={selectedReport.id} report={selectedReport} reports={reports} onSelectReport={setSelectedReport} />
              <button onClick={() => setSelectedReport(null)} className="btn">CLOSE</button>
            </div>
          ) : (
            <div className="no-selection">
              <p>Click a location on the map to view details</p>
            </div>
          )}
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat-value">{reports.length}</div>
          <div className="stat-label">TOTAL</div>
        </div>
        <div className="stat">
          <div className="stat-value">{reports.filter(r => r.status === 'verified').length}</div>
          <div className="stat-label">VERIFIED</div>
        </div>
      </div>
    </div>
  )
}

export default AuthorityDashboard
