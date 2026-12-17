import React, {useEffect, useState} from 'react'
import {Navigate} from 'react-router-dom'
import {API_BASE_URL} from '../api/api'

export default function PracticeGate({role, children}) {
  const [allowed, setAllowed] = useState(null)
  const token = sessionStorage.getItem('practice-' + role)
  useEffect(() => {
    if (!token) return
    let expiry
    const controller = new AbortController()
    fetch(API_BASE_URL + '/api/auth/practice', {
      headers:{Authorization:'Bearer ' + token},
      signal:controller.signal, cache:'no-store'
    }).then(async response => {
      const data = response.ok ? await response.json() : {}
      if (controller.signal.aborted) return
      setAllowed(data.role === role)
      if (data.expires) expiry = setTimeout(() => setAllowed(false), Math.max(0, data.expires * 1000 - Date.now()))
    }).catch(() => { if (!controller.signal.aborted) setAllowed(false) })
    return () => { clearTimeout(expiry); controller.abort() }
  }, [role, token])
  if (!token || allowed === false) return <Navigate to={'/auth?portal=' + role} replace/>
  return allowed ? children : <p role="status">Checking private session…</p>
}
