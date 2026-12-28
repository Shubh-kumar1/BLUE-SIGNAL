import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { discard, list, sync } from '../utils/outbox'

export function useReports(account) {
  const [items, setItems] = useState([])
  const [online, setOnline] = useState(navigator.onLine)
  const [delivered, setDelivered] = useState(null)
  const [background, setBackground] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    const queued = () => setBackground(true)
    window.addEventListener('background-queued', queued)
    const confirm = e => setDelivered(e.detail)
    window.addEventListener('report-delivered', confirm)
    const fail = () => setFailed(true)
    const refresh = () => {
      setOnline(navigator.onLine)
      list(account).then(rows => {
        if (alive) setItems(rows.sort((a,b) => b.time - a.time))
      }).catch(fail)
    }
    const events = ['outbox','online','offline','storage']
    events.forEach(name => window.addEventListener(name, refresh))
    window.addEventListener('outbox-error', fail)
    refresh()
    sync()
    return () => {
      alive = false
      window.removeEventListener('background-queued', queued)
      events.forEach(name => window.removeEventListener(name, refresh))
      window.removeEventListener('report-delivered', confirm)
      window.removeEventListener('outbox-error', fail)
    }
  }, [account])
  return { items, online, failed, delivered, background }
}

export function Thumbnail({ file }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return url && <img width="72" height="64" src={url} alt="Attached flood scene"/>
}

export default function Outbox({ items, online, demo, share }) {
  const [busy, setBusy] = useState(false)
  return <section className="rf-panel queue" id="queue">
    <div className="rf-row"><h2>{demo ? 'Practice reports' : 'Outbox'}</h2>
      <button disabled={busy || !online} onClick={async () => {
        setBusy(true)
        await sync(true)
        setBusy(false)
      }}>{busy ? 'Checking…' : 'Retry now'}</button>
    </div>
    {!items.length && <div>No reports saved on this device.</div>}
    {items.map(item => <article key={item.id}>
      {item.image && <Thumbnail file={item.image}/>}
      <div><strong>{item.fields.title} · {item.fields.location_name}</strong>
        <div>{item.fields.description}</div>
        <small>{new Date(item.time).toLocaleString()} · {item.fields.latitude}, {item.fields.longitude}</small>
      </div>
      <b aria-live="polite">{item.state === 'practice' ? (item.verifiedAt ? 'Verified by authority' : 'Awaiting verification') :
        item.state === 'login' ? <Link to="/auth">Sign in again</Link> :
        item.state === 'blocked' ? 'Upload rejected' : online ? 'Waiting for confirmation' : 'Saved offline'}</b>
      {share && !item.fields.title.startsWith('QR relay · ') && <button type="button" onClick={()=>share(item)}>Share by QR</button>}
      <button onClick={() => {
        if (window.confirm('Delete this local report and its attachments? This cannot cancel an upload already in progress.')) discard(item.id)
      }}>Delete</button>
    </article>)}
  </section>
}
