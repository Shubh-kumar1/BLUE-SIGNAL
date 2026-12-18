import React, {useLayoutEffect, useState} from 'react'
import {Navigate} from 'react-router-dom'
import {API_BASE_URL} from '../api/api'
import {consumePractice} from '../utils/practiceSession'

export default function PracticeGate({role, children}) {
  const [allowed, setAllowed] = useState(null)
  const token = sessionStorage.getItem('practice-' + role)
  useLayoutEffect(() => {
    if (!token) return
    const fresh=consumePractice(role,token)
    if(fresh){
      setAllowed(true)
      const timer=setTimeout(()=>setAllowed(false),Math.max(0,fresh*1000-Date.now()))
      return ()=>clearTimeout(timer)
    }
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
  return allowed ? children : <div className="session-loading" role="status">Checking private session…</div>
}
