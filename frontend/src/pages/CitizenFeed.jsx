import React, { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { endpoint, owner, save } from '../utils/outbox'
import Outbox, { useReports } from '../components/Outbox'
import LocationPicker from '../components/LocationPicker'
import PhotoPicker from '../components/PhotoPicker'
import '../styles/CitizenFeed.css'

const types = ['Water on road', 'Road blocked', 'Building flooded', 'River overflow']

const headers = () => ({ Authorization: 'Bearer ' + localStorage.getItem('token') })

function History() {
  const [posts, setPosts] = useState([])
  const [status, setStatus] = useState('')
  async function load(e) {
    if (!e.currentTarget.open) return
    setStatus('Loading…')
    try {
      const { data } = await axios.get(endpoint, { headers: headers(), timeout: 30000 })
      setPosts(data.posts)
      setStatus(data.posts.length ? '' : 'No reports yet.')
    } catch {
      setStatus('Could not load your reports. Close and reopen to retry.')
    }
  }
  return <details className="rf-panel" onToggle={load}>
    <summary>My reports</summary>
    {status || posts.map(post => <article key={post.id}>
      <strong>{post.title} · {post.status}</strong>
      <div>{post.description}</div>
      <small>{post.location_name} · {new Date(post.created_at).toLocaleString()}</small>
    </article>)}
  </details>
}

export default function CitizenFeed() {
  const navigate = useNavigate()
  const [account] = useState(owner)
  const demo = account === 'demo'
  const { items, online, failed, delivered } = useReports(account)
  const waiting = items.filter(item => item.state !== 'practice')
  const lock = useRef(false)
  const [point, setPoint] = useState(null)
  const [type, setType] = useState('')
  const [photo, setPhoto] = useState(null)
  const [preparing, setPreparing] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (lock.current || preparing) return
    const { landmark, notes } = event.currentTarget.elements
    const description = notes.value.trim()
    if (!point) return setError('Use GPS or pin the flood location on the map.')
    if (!type && !description) return setError('Choose a flood type or describe what you see.')
    lock.current = true
    setSending(true)
    setError('')
    try {
      const id = await save(account, {
        title: type || 'Flood report',
        description: description || type,
        latitude: point[0].toFixed(6),
        longitude: point[1].toFixed(6),
        location_name: landmark.value.trim() || 'Pinned location'
      }, photo)
      setSent(id)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not save. Check browser storage and your signed-in account. Your form is still here.')
    } finally {
      lock.current = false
      setSending(false)
    }
  }

  const queued = waiting.some(item => item.id === sent)
  return <main className="report-flow">
    <nav><Link to="/">≋ BlueSignal</Link>
      {demo ? <a href="/demo/authority" target="_blank" rel="noopener">Open authority demo ↗</a> : <Link to="/feed">Community feed</Link>}
      <a href="#queue">{demo ? 'Practice reports' : 'Outbox'} ({waiting.length})</a>
      <button onClick={() => {
        if (demo && location.pathname.startsWith('/demo/')) return navigate('/auth')
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth')
      }}>{demo ? 'Exit demo' : 'Sign out'}</button>
    </nav>
    <div className="rf-row rf-intro">
      <div><small>{demo ? 'DEMO WORKSPACE' : 'CITIZEN WORKSPACE'}</small>
        <h1>{sent ? (queued ? 'Report saved on this device' : demo ? 'Practice report saved' : delivered === sent ? 'Report sent' : 'Check report status') : 'Report flooding'}</h1>
      </div>
      <span className={online ? 'connected' : 'disconnected'}>{online ? '● Online' : '● Offline'}</span>
    </div>
    <div className="rf-notice" role="status">
      {demo ? 'Demo mode · Nothing is published. The authority demo in this browser can review your photo and location.' :
        !online || waiting.length ? 'Saved reports send automatically when you’re online with BlueSignal open and signed in.' :
        'Share local conditions with the community. This form does not dispatch emergency help.'}
    </div>
    {failed && <div role="alert">Browser storage unavailable. Check site permissions before reporting.</div>}
    {sent ? <section className="rf-panel rf-success" role="status">
      {queued && <div>Awaiting confirmation. Check the queue below before leaving.</div>}
      {!demo && <Link to="/feed">View community feed →</Link>}
      <button onClick={() => {
        setType('')
        setPhoto(null)
        setPoint(null)
        setSent(false)
      }}>Report another flood</button>
    </section> : <form onSubmit={submit}>
      <fieldset disabled={sending}>
        <LocationPicker point={point} onChange={next => { setPoint(next); setError('') }}/>
        <section className="rf-panel">
          <h2>What do you see?</h2>
          <div>Choose one or describe the flooding below.</div>
          <div className="rf-choices">
            {types.map(item => <button key={item} type="button" aria-pressed={type === item}
              onClick={() => { setType(item === type ? '' : item); setError('') }}>{item}</button>)}
          </div>
          <label>Details
            <textarea name="notes" rows="3" maxLength="2000" placeholder="Water is rising near the bus stop…" onChange={() => setError('')}/>
          </label>
          <PhotoPicker {...{photo, setPhoto, preparing, setPreparing}}/>
          <div>{demo ? 'Use sample details when trying the demo.' : 'The community may see your pin, details and photo.'}</div>
          {error && <div role="alert">{error}</div>}
          <button className="rf-send" disabled={sending || preparing} type="submit">
            {sending ? 'Saving…' : !online ? 'Save offline' : demo ? 'Send to authority demo →' : 'Send flood report →'}
          </button>
        </section>
      </fieldset>
    </form>}
    <Outbox {...{items, online, demo}}/>
    {!demo && <History/>}
  </main>
}
