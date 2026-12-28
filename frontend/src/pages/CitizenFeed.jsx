import Brand from '../components/Brand'
import PushAlerts from '../components/PushAlerts'
import { disableAlerts } from '../utils/alerts'
import { clearBackground } from '../utils/outbox'
import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { prepareReports } from '../api/login'
import { reportRead } from '../api/reports'
import { endpoint, owner, save } from '../utils/outbox'
import Outbox, { useReports } from '../components/Outbox'
import LocationPicker from '../components/LocationPicker'
import {AudioPicker, VideoQueue, VideoPicker} from '../components/Video'
import PhotoPicker from '../components/PhotoPicker'
import '../styles/CitizenFeed.css'
import '../styles/Resilience.css'
const Relay=React.lazy(()=>import('../components/Relay'))

const types = ['Water on road', 'Road blocked', 'Building flooded', 'River overflow']

const headers = () => ({ Authorization: 'Bearer ' + localStorage.getItem('token') })

function History({ delivered }) {
  const [open, setOpen] = useState(false)
  const panel = useRef(null)
  useEffect(() => {
    function reveal() {
      panel.current.open = true
      panel.current.scrollIntoView()
    }
    if (location.hash === '#history') reveal()
    const message = event => { if (event.data?.type === 'show-history') reveal() }
    navigator.serviceWorker?.addEventListener('message', message)
    return () => navigator.serviceWorker?.removeEventListener('message', message)
  }, [])
  const [posts, setPosts] = useState([])
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    let timer, busy = false
    async function load() {
      if (busy || document.hidden || !navigator.onLine) return
      clearTimeout(timer)
      busy = true
      try {
        const { data } = await reportRead(endpoint, { headers: headers(), timeout: 30000, signal })
        if (signal.aborted) return
        setPosts(data.posts)
        setStatus(data.posts.length ? '' : 'No reports yet.')
        if (data.posts.some(post => post.status !== 'verified')) {
          timer = setTimeout(load, 10000)
        }
      } catch (error) {
        if (signal.aborted) return
        if ([401, 403].includes(error.response?.status)) {
          setPosts([])
          setStatus('Sign in again to see your reports.')
        } else {
          setStatus('Could not refresh reports. Retrying shortly.')
          timer = setTimeout(load, 30000)
        }
      } finally {
        busy = false
      }
    }
    setStatus(navigator.onLine ? 'Loading…' : 'Reconnect to refresh your reports.')
    load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
    }
  }, [open, delivered])
  return <details id="history" ref={panel} className="rf-panel" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>My reports</summary>
    {status && <div role="status">{status}</div>}
    {posts.map(post => <article key={post.id}>
      <strong>{post.title} · <span aria-live="polite">{post.status === 'verified' ? 'Verified by authority' : post.status === 'pending_review' ? 'Awaiting verification' : post.status.replaceAll('_', ' ')}</span></strong>
      <div>{post.description}</div>
      <small>{post.location_name} · {new Date(post.created_at).toLocaleString()}</small>
    </article>)}
  </details>
}

export default function CitizenFeed() {
  const navigate = useNavigate()
  const [account] = useState(owner)
  const demo = account === 'demo'
  const { items, online, failed, delivered, background } = useReports(account)
  const waiting = items.filter(item => item.state !== 'practice')
  const [saver,setSaver]=useState(()=>localStorage.getItem('bs-power')==='low')
  const [lite,setLite]=useState(false)
  const [relay,setRelay]=useState(null)
  const lock = useRef(false)
  const [point, setPoint] = useState(null)
  const [type, setType] = useState('')
  const [audio,setAudio]=useState(null)
  const [video,setVideo]=useState(null)
  const [photo, setPhoto] = useState(null)
  const [preparing, setPreparing] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [dismissed, setDismissed] = useState(null)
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
        title: lite ? 'Emergency · '+(type || 'Flood report') : type || 'Flood report',
        description: lite ? '[Observed '+new Date().toISOString()+'] '+(description || type) : description || type,
        latitude: point[0].toFixed(6),
        longitude: point[1].toFixed(6),
        location_name: landmark.value.trim() || 'Pinned location'
      }, lite?null:photo, lite?null:video, lite?null:audio)
      setSent(id)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not save. Check storage and sign-in. If space is low, remove attachments and send text only. Your form is still here.')
    } finally {
      lock.current = false
      setSending(false)
    }
  }

  const queued = waiting.some(item => item.id === sent)
  return <main className={saver?"report-flow saving22":"report-flow"}>
    <nav><Link to="/"><Brand/></Link>
      {demo ? <a href="/auth?portal=authority" target="_blank" rel="noopener">Authority sign in ↗</a> : <Link to="/feed">Community feed</Link>}
      <a href="#queue">{demo ? 'Practice reports' : 'Outbox'} ({waiting.length})</a>
      <button onClick={async () => {
        if (demo) {
          sessionStorage.removeItem('practice-citizen')
          return navigate('/auth', { replace:true })
        }
        await Promise.all([disableAlerts({leaving:true}).catch(() => {}),clearBackground()])
        localStorage.removeItem('user')
        localStorage.removeItem('token')
        navigate('/auth')
      }}>{demo ? 'Exit demo' : 'Sign out'}</button>
    </nav>
    <div className="rf-row rf-intro">
      <div><small className="bs-kicker">{demo ? 'DEMO WORKSPACE' : 'CITIZEN WORKSPACE'}</small>
        <h1>{sent ? (queued ? 'Report saved on this device' : demo ? 'Practice report saved' : delivered === sent ? 'Report sent' : 'Check report status') : 'Report flooding'}</h1>
      </div>
      <span className={online ? 'connected' : 'disconnected'}>{online ? '● Online' : '● Offline'}</span>
    </div>
    <section className="tools22" aria-label="Outage tools">
      <div className="controls22">
        {!sent && <button type="button" disabled={sending || preparing} aria-pressed={lite} onClick={()=>setLite(v=>!v)}>Emergency text</button>}
        <button type="button" aria-pressed={saver} onClick={()=>{
          setSaver(!saver)
          try{localStorage.setItem('bs-power',saver?'normal':'low')}catch{}
        }}>Battery saver</button>
        <button type="button" onClick={()=>setRelay({})}>Receive by QR</button>
      </div>
      <small>{lite && !sent?'Text and pin only. Any selected media will be omitted. ':''}
        {saver?'Saver on · street tiles, high-accuracy GPS requests and history polling paused. ':''}
        {!online?'Offline · No one receives your report until a device reconnects. ':'Save familiar landmarks before losing signal. '}
        This does not call emergency services.</small>
    </section>
    {relay && <React.Suspense fallback={<p>Opening relay…</p>}><Relay item={relay.item} account={account} close={()=>setRelay(null)}/></React.Suspense>}
    {!demo && !saver && !lite && <PushAlerts/>}
    <div className="rf-notice" role="status">
      {demo ? 'Demo mode · Nothing is published. The authority demo in this browser can review your photo and location.' :
        background && waiting.some(item => item.state === 'pending') ? 'Background report sync scheduled. Stay signed in and reopen this page to finish media transfers.' :
        !online || waiting.length ? 'Saved reports send automatically when you’re online with BlueSignal open and signed in.' :
        'Share local conditions with the community. This form does not dispatch emergency help.'}
    </div>
    {!demo && !sent && delivered && delivered !== dismissed && <div className="rf-panel rf-row">
      <span role="status">✓ Saved report sent. Check My reports for verification.</span>
      <button type="button" onClick={() => setDismissed(delivered)}>Dismiss</button>
    </div>}
    {failed && <div role="alert">Browser storage unavailable. Check site permissions before reporting.</div>}
    {sent ? <section className="rf-panel rf-success" role="status">
      {queued && <div>Awaiting confirmation. Check the queue below before leaving.</div>}
      {!demo && <Link to="/feed">View community feed →</Link>}
      <button onClick={() => {
        setDismissed(delivered)
        setType('')
        setAudio(null)
        setVideo(null)
        setPhoto(null)
        setPoint(null)
        setSent(false)
      }}>Report another flood</button>
    </section> : <form onSubmit={submit}
      onPointerDownCapture={demo || saver || lite ? undefined : prepareReports}
      onKeyDownCapture={demo || saver || lite ? undefined : prepareReports}>
      <fieldset disabled={sending}>
        <LocationPicker {...{account,online,lite,saver}} point={point} onChange={next => { setPoint(next); setError('') }}/>
        <section className="rf-panel">
          <small className="bs-kicker">02 · Details</small><h2>What do you see?</h2>
          <div>Choose one or describe the flooding below.</div>
          <div className="rf-choices">
            {types.map(item => <button key={item} type="button" aria-pressed={type === item}
              onClick={() => { setType(item === type ? '' : item); setError('') }}>{item}</button>)}
          </div>
          <label>Details
            <textarea name="notes" rows="3" maxLength="2000" placeholder="Water is rising near the bus stop…" onChange={() => setError('')}/>
          </label>
          {!lite && !demo && <VideoPicker file={video} choose={setVideo}/>}
          {!lite && !demo && <AudioPicker file={audio} choose={setAudio}/>}
          {!lite && <PhotoPicker point={point} {...{photo, setPhoto, preparing, setPreparing}}/>}
          {photo && !lite && <small>For weather context, the dashboard sends your pin rounded to 0.1° to Open-Meteo. Your photo and description stay out of that request.</small>}
          <div>{demo ? 'Use sample details when trying the demo.' : 'The community may see your pin and details. Standalone photos appear in the feed. With video or voice, attachments are for authorities only.'}</div>
          {error && <div role="alert">{error}</div>}
          <button className="rf-send" disabled={sending || preparing} type="submit">
            {sending ? 'Saving…' : !online ? 'Save offline' : demo ? 'Send to authority demo →' : lite ? 'Send emergency text →' : 'Send flood report →'}
          </button>
        </section>
      </fieldset>
    </form>}
    {!demo && <VideoQueue account={account} paused={saver || !online}/>}
    <Outbox {...{items, online, demo}} share={item=>setRelay({item})}/>
    {!demo && !saver && !lite && <History delivered={delivered}/>}
  </main>
}
