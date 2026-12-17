import React, { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API_BASE_URL } from '../api/api'
import LocationPicker from '../components/LocationPicker'
import PhotoPicker from '../components/PhotoPicker'
import '../styles/CitizenFeed.css'

const types = ['Water on road', 'Road blocked', 'Building flooded', 'River overflow']
const endpoint = API_BASE_URL + '/api/auth/citizen/posts'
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
    const body = new FormData()
    body.append('title', type || 'Flood report')
    body.append('description', description || type)
    body.append('latitude', point[0].toFixed(6))
    body.append('longitude', point[1].toFixed(6))
    body.append('location_name', landmark.value.trim() || 'Pinned location')
    if (photo) body.append('image', photo)
    try {
      await axios.post(endpoint, body, { headers: headers(), timeout: 90000 })
      setSent(true)
      window.scrollTo(0, 0)
    } catch (err) {
      const message = err.response?.data?.error
      setError(!err.response ? 'Delivery uncertain. Check My reports before trying again.' :
        err.response.status === 401 ? 'Session expired. Sign in again to report.' :
        typeof message === 'string' ? message : 'Could not send your report. Please retry.')
    } finally {
      lock.current = false
      setSending(false)
    }
  }

  return <main className="report-flow">
    <nav><Link to="/">≋ BlueSignal</Link><Link to="/feed">Community feed</Link>
      <button onClick={() => {
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth')
      }}>Sign out</button>
    </nav>
    {sent ? <section className="rf-panel rf-success" role="status">
      <h1>Report sent</h1>
      <div>Thanks for sharing what you saw. Check My reports for its status.</div>
      <Link to="/feed">View community feed →</Link>
      <button onClick={() => {
        setType('')
        setPhoto(null)
        setPoint(null)
        setSent(false)
      }}>Report another flood</button>
    </section> : <>
      <h1>Report flooding</h1>
      <div>This is a community report. It won’t dispatch emergency help.</div>
      <form onSubmit={submit}>
        <fieldset disabled={sending}>
          <LocationPicker point={point} onChange={next => { setPoint(next); setError('') }}/>
          <section className="rf-panel">
            <h2>What do you see?</h2>
            <div>Choose one or add a description.</div>
            <div className="rf-choices">
              {types.map(item => <button key={item} type="button" aria-pressed={type === item}
                onClick={() => { setType(item === type ? '' : item); setError('') }}>{item}</button>)}
            </div>
            <label>Details
              <textarea name="notes" rows="2" maxLength="2000" placeholder="Water is rising near the bus stop…" onChange={() => setError('')}/>
            </label>
            <PhotoPicker {...{photo, setPhoto, preparing, setPreparing}}/>
            <div>Your location pin, details and photo may be visible to the community.</div>
            {error && <div role="alert">{error}</div>}
            <button className="rf-send" disabled={sending || preparing} type="submit">{sending ? 'Sending…' : 'Send flood report →'}</button>
          </section>
        </fieldset>
      </form>
    </>}
    <History/>
  </main>
}
