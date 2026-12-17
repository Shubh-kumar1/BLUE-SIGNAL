import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../api/api'
import AuthorityMap from '../components/AuthorityMap'
import HotspotDigest from '../components/HotspotDigest'
import useAuthorityFeed from '../components/useAuthorityFeed'
import { authorityDemo, breakdown, colors, located, urgency, verified } from '../utils/authority'
import '../styles/AuthorityDashboard.css'

function Chart({ title, rows, group, palette }) {
  const groups = breakdown(rows, group)
  const bars = groups.slice(0, 5)
  if (groups.length > 5) bars.push(['Other', groups.slice(5).reduce((sum,[,n]) => sum+n,0)])
  return <section className="ops-card ops-chart">
    <h2>{title}</h2>
    {bars.length === 0 && <div>No matching reports</div>}
    {bars.map(([label,count],i) => <div key={i}>
      <div><span>{label}</span><b>{count} · {Math.round(count/rows.length*100)}%</b></div>
      <div className="ops-track"><div style={{width:count/rows.length*100+'%',background:palette?.[label] || '#116acd'}}/></div>
    </div>)}
  </section>
}

function Reports({ active, rows, select, demo, ready }) {
  const [limit, setLimit] = useState(60)
  return <section className="ops-card ops-feed">
    <header><h2>{active ? 'Report details' : demo ? 'Simulated feed' : 'Live reports'}</h2>
      {active ? <button onClick={() => select(null)}>Back to list</button> : <b>{ready ? rows.length : '—'}</b>}
    </header>
    {active ? <div className="ops-details" key={active.id}>
      <small>#{active.id} · {verified(active) ? 'Verified' : active.status || 'Unverified'}</small>
      <h3>{active.title}</h3>
      <strong>{active.location_name || 'Unnamed location'}</strong>
      <p>{located(active) ? active.latitude.toFixed(5) + ', ' + active.longitude.toFixed(5) : 'No coordinates supplied'}</p>
      <b style={{color:colors[urgency(active)]}}>{urgency(active)} urgency</b> · {active.flood_type || 'Unclassified'}
      <p>{active.description}</p>
      {active.ai_summary && <><strong>AI summary</strong><p>{active.ai_summary}</p></>}
      {!demo && located(active) && <HotspotDigest report={active} reports={rows} onSelectReport={select}/>}
    </div> : <div className="ops-list">
      {!ready ? <div>Waiting for report data…</div> : !rows.length && <div>No reports match this view.</div>}
      {rows.slice(0,limit).map(row => <button key={row.id} onClick={() => select(row)}>
        <span><strong>{row.title || 'Flood report'}</strong>
          <b style={{color:colors[urgency(row)]}}>{urgency(row)}</b></span>
        <span>{row.location_name || 'Unnamed location'} · #{row.id}
          <small>{verified(row) ? '✓ Verified' : row.status || 'Unverified'}</small></span>
      </button>)}
      {rows.length > limit && <button onClick={() => setLimit(limit+60)}>Show more reports</button>}
    </div>}
  </section>
}

export default function AuthorityDashboard() {
  const navigate = useNavigate()
  const demo = localStorage.getItem('token') === authorityDemo
  const { rows, status, updated } = useAuthorityFeed(demo)
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('')
  const [review, setReview] = useState('')
  const [selected, setSelected] = useState(null)
  const select = row => setSelected(row?.id ?? null)
  const filtered = useMemo(() => (rows || []).filter(row =>
    (!level || urgency(row) === level) &&
    (!review || verified(row) === (review === 'verified')) &&
    [row.title,row.location_name,row.flood_type,row.id].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  ), [rows,query,level,review])
  const active = filtered.find(row => row.id === selected)
  const filterKey = JSON.stringify([query,level,review])
  const metrics = [
    ['Reports',filtered.length,'#125fc8'],
    ['High urgency',filtered.filter(r => urgency(r) === 'High').length,'#c43346'],
    ['Verified',filtered.filter(verified).length,'#067762'],
    ['Missing location',filtered.filter(r => !located(r)).length,'#874d12']
  ]

  function exportAll(format) {
    if (!demo) {
      const params = new URLSearchParams({ format, token:localStorage.getItem('token') })
      window.open(API_BASE_URL + '/api/auth/authority/reports/export?' + params, '_blank', 'noopener')
      return
    }
    const fields = Object.keys(rows[0])
    const data = format === 'json' ? JSON.stringify(rows,null,2) :
      [fields.join(','), ...rows.map(r => fields.map(k => JSON.stringify(r[k])).join(','))].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], {type:'text/plain'}))
    link.download = 'simulated-reports.' + format
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return <main className="ops">
    <nav><Link to="/">≋ BlueSignal</Link><span>Authority</span>
      <a href="#monitor">Overview</a><a href="#analytics">Analytics</a>
      <button onClick={() => {
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth?portal=authority')
      }}>Sign out</button>
    </nav>
    <div className="ops-body" id="monitor">
      <div className="ops-title">
        <div><h1>Flood monitoring</h1>
          <div role="status">
            <strong className={'ops-status ' + status.toLowerCase()}>{status === 'Sign in again' ? <Link to="/auth?portal=authority">{status}</Link> : '● ' + status}</strong>
            {demo ? ' Fictional Mumbai reports · New sample every 20 seconds' :
              status === 'Polling' ? ' Stream unavailable · Refreshing every 30 seconds' :
              status === 'Disconnected' || status === 'Reconnecting' ? ' Data may be outdated' : ''}
            {updated && ' · Updated ' + updated.toLocaleTimeString()}
          </div>
        </div>
        <div>Export all {['csv','json'].map(format => <button disabled={!rows?.length} key={format}
          onClick={() => exportAll(format)}>↓ {format.toUpperCase()}</button>)}</div>
      </div>
      <div className="ops-controls" onChange={() => select(null)}>
        <input type="search" aria-label="Search reports" placeholder="Search by location, title, flood type or ID" value={query} onChange={e => setQuery(e.target.value)}/>
        <select aria-label="Urgency" value={level} onChange={e => setLevel(e.target.value)}>
          <option value="">All urgency levels</option>
          {Object.keys(colors).map(name => <option key={name}>{name}</option>)}
        </select>
        <select aria-label="Verification" value={review} onChange={e => setReview(e.target.value)}>
          <option value="">All verification states</option>
          <option value="verified">Verified</option><option value="other">Unverified</option>
        </select>
        <button onClick={() => { setLevel(''); setQuery(''); setReview(''); select(null) }}>Reset</button>
      </div>
      <div className="ops-metrics">
        {metrics.map(([name,n,color]) => <section className="ops-card" key={name} style={{'--accent':color}}>
          <span>{name}</span><b>{rows ? n : '—'}</b>
        </section>)}
      </div>
      <div className="ops-grid">
        <AuthorityMap rows={filtered} {...{active,select,filterKey}}/>
        <Reports rows={filtered} {...{active,select,demo}} ready={!!rows}/>
      </div>
      <h2 id="analytics">Report analytics</h2>
      {rows ? <div className="ops-charts">
        <Chart title="Urgency" rows={filtered} group={urgency} palette={colors}/>
        <Chart title="Flood types" rows={filtered} group={r => r.flood_type}/>
        <Chart title="Reported locations" rows={filtered} group={r => r.location_name || 'Unnamed'}/>
      </div> : <div>Waiting for reports</div>}
    </div>
  </main>
}
