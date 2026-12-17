import React, { useEffect, useState } from 'react'
import { enableAlerts, disableAlerts, enabled, supported } from '../utils/alerts'
import '../styles/PushAlerts.css'

export default function PushAlerts({ authority = false }) {
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    enabled().then(setActive).catch(() => setActive(false)).finally(() => setBusy(false))
  }, [])
  if (!supported()) return <small>Push alerts are unavailable in this browser.</small>
  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (active) await disableAlerts()
      else await enableAlerts()
      setActive(!active)
    } catch (e) {
      setActive(await enabled().catch(() => false))
      setError(e.name === 'Error' ? e.message : 'Browser push unavailable. Check site permissions and retry.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="push-alerts">
    <button type="button" disabled={busy} aria-pressed={active} onClick={toggle}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M18 9a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8ZM10 20a2.3 2.3 0 0 0 4 0"/>
      </svg>
      {busy ? 'Checking alerts…' : active ? 'Turn off alerts' : 'Enable alerts'}
    </button>
    <small role="status">{error || (active ? 'Alerts on for this device' : authority ? 'New flood reports' : 'When your report is verified')}</small>
  </div>
}
