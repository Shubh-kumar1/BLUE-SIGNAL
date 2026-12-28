import Authenticity from '../components/Authenticity'
import Fusion24 from '../components/Fusion24'
import Brand from '../components/Brand'
import {health} from '../utils/modelHealth'
import {HealthAlerts} from '../components/ModelHealth'
import Investigation,{useInvestigations} from '../components/Investigation'
import Evaluation from '../components/Evaluation'
import {reviewQueue,triage} from '../utils/reviewQueue'
import ReportChat from '../components/ReportChat'
import Briefing from "../components/Briefing"
import { Duplicates, SemanticBar, useSemantic, similarity } from '../components/Intelligence'
import ReportAnalysis, { ScoreLine, useReportAnalysis } from '../components/ReportAnalysis'
import PushAlerts from '../components/PushAlerts'
import { disableAlerts } from '../utils/alerts'
import { clearBackground } from '../utils/outbox'
import ReportPhoto from '../components/ReportPhoto'
import axios from 'axios'
import { Thumbnail } from '../components/Outbox'
import { verifyPractice } from '../utils/outbox'
import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../api/api'
import AuthorityMap from '../components/AuthorityMap'
import HotspotDigest from '../components/HotspotDigest'
import useAuthorityFeed from '../components/useAuthorityFeed'
import { breakdown, colors, located, urgency, verified } from '../utils/authority'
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

function Review({ row, demo, confirmed }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function verify() {
    setBusy(true)
    try {
      if (demo) {
        await verifyPractice(row.id)
      } else {
        const { data } = await axios.post(API_BASE_URL + '/api/auth/authority/hotspots/' + row.id + '/verify', {}, {
          headers: { Authorization: 'Bearer ' + localStorage.getItem('token') }, timeout: 30000
        })
        if (data.verified !== true || data.id !== row.id) throw new Error()
        confirmed(data)
      }
    } catch {
      setError('Could not confirm verification. Check your connection and retry.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="ops-review">
    {demo ? row.image && <Thumbnail file={row.image}/> : <ReportPhoto path={row.media_url} title={row.title}/>}

    {demo && <small>Citizen demo · {new Date(row.createdAt).toLocaleString()}</small>}
    {verified(row) ? <strong role="status">{demo ? '✓ Verified in demo' : '✓ Verified by authority'}</strong> :
      <button disabled={busy} onClick={verify}>{busy ? 'Verifying…' : 'Verify report'}</button>}
    {error && <div role="alert">{error}</div>}
  </div>
}

function Reports({ search, allRows, open, analysis, active, rows, select, demo, ready, confirmed, reviewed }) {
  const [limit, setLimit] = useState(60)
  const [priority,setPriority]=useState(true)
  const ordered=useMemo(()=>priority && !search.matches ? reviewQueue(rows,demo) : rows,[rows,demo,priority,search.matches])
  const investigation=useInvestigations(allRows,analysis,demo,active)
  const task=active && triage(active,demo)
  return <section className="ops-card ops-feed">
    <header><h2>{active ? 'Report details' : demo ? 'Demo reports' : 'Live reports'}</h2>
      {!active && !search.matches && <select aria-label="Report order" value={priority?'queue':'recent'}
        onChange={e=>setPriority(e.target.value==='queue')}>
        <option value="queue">Review priority</option><option value="recent">Newest first</option>
      </select>}
      {active ? <button onClick={() => select(null)}>Back to list</button> : <b>{ready ? rows.length : '—'}</b>}
    </header>
    {active ? <div className="ops-details" key={active.id}>
      <small>#{String(active.id).slice(0,8)} · {verified(active) ? 'Verified' : active.status || 'Unverified'}</small>
      <button className="ai-jump" onClick={() => document.getElementById('ai-review')?.focus()}>AI review ↓</button>
      <h3 id="incident-source" tabIndex={-1}>{active.title}</h3>
      <strong>{active.location_name || 'Unnamed location'}</strong>
      <p>{located(active) ? active.latitude.toFixed(6) + ', ' + active.longitude.toFixed(6) : 'No coordinates supplied'}</p>
      <b style={{color:colors[urgency(active)]}}>{urgency(active)} urgency</b> · {active.flood_type || 'Unclassified'}
      <p>{active.description}</p>
      <section className="triage-note">
        <strong>{verified(active)?'Reviewed':task.priority+' · Review priority'}{demo?' · Practice preview':''}</strong>
        <p>{task.reasons.join(' · ')}</p>
        {task.check==='ready' && <small>At analysis time · {task.duplicates.length} possible duplicates. See current matches below.</small>}
        <small>Suggested order only. Check the original report before acting.</small>
      </section>
      <Investigation result={investigation(active)} row={active} rows={allRows} open={open}/>
      {(demo ? active.local : typeof active.can_verify === "boolean") && <Review row={active} demo={demo} confirmed={confirmed}/>}
      {!demo && <Authenticity key={active.id} row={active} rows={allRows} open={open}/>}
      <Duplicates row={active} rows={allRows} demo={demo} open={open}/>
      {!demo && /^(Media [PVA]+|Video) · /.test(active.title) &&
        <Fusion24 key={active.id} row={active} results={analysis.results(active)}/>}
      <ReportAnalysis analysis={analysis} row={active} demo={demo} reviewed={reviewed}/>
      {active.ai_summary && <><strong>AI summary</strong><p>{active.ai_summary}</p></>}
      {!demo && located(active) && <HotspotDigest report={active} reports={rows} onSelectReport={select}/>}
    </div> : <div className="ops-list">
      {!ready ? <div>Waiting for report data…</div> : !rows.length && <div>No reports match this view.</div>}
      {ordered.slice(0,limit).map(row => <button key={row.id} onClick={() => select(row)}>
        {row.local && <small className="ops-local">Citizen demo{row.image && " · Photo"}</small>}
        <span><strong>{row.title || 'Flood report'}</strong>
          <b style={{color:colors[urgency(row)]}}>{urgency(row)}</b></span>
        <span>{row.location_name || 'Unnamed location'} · #{String(row.id).slice(0,8)}
          <small>{verified(row) ? '✓ Verified' : row.status || 'Unverified'}</small></span>
        {search.matches?.has(row.id) && <small className="match-score">{similarity(search.matches.get(row.id))}</small>}
        {!verified(row) && <small className="triage-label" data-rank={triage(row,demo).priority}>
          {demo?'Practice':'Review'} · {triage(row,demo).priority}
          {!!triage(row,demo).duplicates?.length && ' · Possible duplicate'}
        </small>}
        {investigation(row)?.actions && !verified(row) && <small className="score-line">{investigation(row).actions[0].title}</small>}
        <ScoreLine row={row} demo={demo} analysis={analysis}/>
      </button>)}
      {rows.length > limit && <button onClick={() => setLimit(limit+60)}>Show more reports</button>}
    </div>}
  </section>
}

export default function AuthorityDashboard({ practice = false }) {
  const navigate = useNavigate()
  const demo = practice
  const { rows, status, updated, confirmed, reviewed } = useAuthorityFeed(demo)
  const models=useMemo(()=>['text','photo'].map(k=>health(rows||[],k)),[rows])
  const search = useSemantic(rows,demo)
  const analysis = useReportAnalysis(rows, demo)
  const [mine, setMine] = useState(false)
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('')
  const [review, setReview] = useState('')
  const [selected, setSelected] = useState(null)
  const select = row => setSelected(row?.id ?? null)
  const filtered = useMemo(() => (rows || []).filter(row =>
    (!search.matches || search.matches.has(row.id)) &&
    (!mine || row.local) && (!level || urgency(row) === level) &&
    (!review || verified(row) === (review === 'verified')) &&
    [row.title,row.description,row.location_name,row.flood_type,row.id].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  ).sort((a,b)=>search.matches ? search.matches.get(b.id)-search.matches.get(a.id) : 0), [rows,query,level,review,mine,search.matches])
  function resetFilters() {setMine(false);setLevel('');setQuery('');setReview('');select(null)}
  function open(row){resetFilters();search.setPhrase('');select(row)}
  const active = filtered.find(row => row.id === selected)
  const filterKey = JSON.stringify([search.phrase,query,level,review,mine,rows?.find(row => row.local)?.id])
  const metrics = [
    ['Reports',filtered.length,'#125fc8'],
    ['High urgency',filtered.filter(r => urgency(r) === 'High').length,'#c43346'],
    ['Verified',filtered.filter(verified).length,'#067762'],
    ['Missing location',filtered.filter(r => !located(r)).length,'#874d12']
  ]

  const [exportMessage,setExportMessage]=useState('')
  async function exportAll(format) {
    if (!demo) {
      setExportMessage('Preparing download…')
      try {
        const response=await fetch(API_BASE_URL+'/api/auth/authority/reports/export?format='+format,{
          headers:{Authorization:'Bearer '+localStorage.getItem('token')},
          cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000)
        })
        if(!response.ok)throw Error()
        const link=document.createElement('a')
        link.href=URL.createObjectURL(await response.blob())
        link.download='reports.'+format
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
        setExportMessage('')
      }catch{setExportMessage('Export unavailable. Check your session and retry.')}
      return
    }
    const fields = ['id','title','description','location_name','latitude','longitude','status','urgency_level','flood_type','local','createdAt']
    const records = rows.map(row => Object.fromEntries(fields.map(key => [key, row[key] ?? null])))
    const quote = value => {
      const str = String(value ?? '').replace(/"/g,'""')
      return '"' + (/^\s*[=+@-]/.test(str) && typeof value === 'string' ? "'" : '') + str + '"'
    }
    const data = format === 'json' ? JSON.stringify(records,null,2) :
      [fields.join(','), ...records.map(r => fields.map(k => quote(r[k])).join(','))].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], {type:'text/plain'}))
    link.download = 'simulated-reports.' + format
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return <main className="ops">
    <nav><Link to="/"><Brand/></Link><span>Authority</span>
      {demo && <a href="/auth" target="_blank" rel="noopener">Citizen sign in ↗</a>}
      <a href="#monitor">Overview</a><a href="#flood-map">Map</a><a href="#analytics">Analytics</a><a href="#evaluation">AI evaluation</a>
      <button onClick={async () => {
        if (practice) {
          sessionStorage.removeItem('practice-authority')
          return navigate('/auth?portal=authority', { replace:true })
        }
        await Promise.all([disableAlerts({leaving:true}).catch(() => {}),clearBackground()])
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth?portal=authority')
      }}>{demo ? 'Exit demo' : 'Sign out'}</button>
    </nav>
    <div className="ops-body" id="monitor">
      <div className="ops-title">
        <div><small className="bs-kicker">Authority operations</small><h1>Flood monitoring</h1>
          <div role="status">
            <strong className={'ops-status ' + status.toLowerCase()}>{status === 'Sign in again' ? <Link to="/auth?portal=authority">{status}</Link> : '● ' + status}</strong>
            {demo ? ' Local citizen reports and simulated Mumbai data' :
              status === 'Polling' ? ' Stream unavailable · Refreshing every 4 seconds' :
              status === 'Disconnected' || status === 'Reconnecting' ? ' Data may be outdated' : ''}
            {updated && ' · Updated ' + updated.toLocaleTimeString()}
          </div>
        </div>
        {!demo && <PushAlerts authority/>}
        <div>Export all {['csv','json'].map(format => <button disabled={!rows?.length} key={format}
          onClick={() => exportAll(format)}>↓ {format.toUpperCase()}</button>)}</div>
      </div>
      {exportMessage && <p role="status">{exportMessage}</p>}
      {!demo && <HealthAlerts models={models}/>}
      <ReportChat {...{rows,demo,open,updated,status}}/>
      <SemanticBar search={search} demo={demo} reset={resetFilters}/>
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
        <button onClick={() => { resetFilters();search.setPhrase('') }}>Reset</button>
      </div>
      {demo && <div className="ops-source">
        <button aria-pressed={!mine} onClick={() => { setMine(false); select(null) }}>All demo reports</button>
        <button aria-pressed={mine} onClick={() => { setMine(true); select(null) }}>Citizen submissions ({rows?.filter(r => r.local).length || 0})</button>
        <span>Open a citizen submission to review its location, photo and verification status.</span>
      </div>}
      <div className="ops-metrics">
        {metrics.map(([name,n,color]) => <section className="ops-card" key={name} style={{'--accent':color}}>
          <span>{name}</span><b>{rows ? n : '—'}</b>
        </section>)}
      </div>
      <div className="ops-grid" id="flood-map">
        <AuthorityMap demo={demo} rows={filtered} {...{active,select,filterKey}}/>
        <Reports search={search} allRows={rows || []} open={open} analysis={analysis} rows={filtered} {...{active,select,demo}} ready={!!rows} confirmed={confirmed} reviewed={reviewed}/>
      </div>
      {rows && !search.loading && !search.error && <Briefing rows={filtered} {...{open,status,updated}}/>}
      <Evaluation {...{rows,status,updated,demo,models,open}}/>
      <h2 id="analytics">Report analytics</h2>
      {rows ? <div className="ops-charts">
        <Chart title="Urgency" rows={filtered} group={urgency} palette={colors}/>
        <Chart title="Flood types" rows={filtered} group={r => r.flood_type}/>
        <Chart title="Reported locations" rows={filtered} group={r => r.location_name || 'Unnamed'}/>
      </div> : <div>Waiting for reports</div>}
    </div>
  </main>
}
