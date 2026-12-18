import React, {useLayoutEffect, useRef, useState} from 'react'
import {Navigate} from 'react-router-dom'
import {API_BASE_URL} from '../api/api'
import {consumePractice,pendingPractice} from '../utils/practiceSession'

export default function PracticeGate({role, children}) {
  const token = sessionStorage.getItem('practice-' + role)
  const [allowed, setAllowed] = useState(()=>pendingPractice(role,token)?true:null)
  const accepted = useRef(null)
  useLayoutEffect(() => {
    if (!token) return
    // Suspense can detach and reattach layout effects as the route loads.
    // Keep the one-use grant only for this mounted gate and its exact session.
    if(accepted.current?.token!==token || accepted.current.role!==role){
      accepted.current={role,token,expires:consumePractice(role,token)}
    }
    const fresh=accepted.current.expires
    if(fresh && fresh*1000>Date.now()){
      setAllowed(true)
      const timer=setTimeout(()=>setAllowed(false),Math.max(0,fresh*1000-Date.now()))
      return ()=>clearTimeout(timer)
    }
    setAllowed(null)
    let expiry
    const controller = new AbortController()
    fetch(API_BASE_URL + '/api/auth/practice', {
      headers:{Authorization:'Bearer ' + token},
      signal:controller.signal, cache:'no-store'
    }).then(async response => {
      const data = response.ok ? await response.json() : {}
      if (controller.signal.aborted) return
      if(data.role===role && Number.isSafeInteger(data.expires))accepted.current.expires=data.expires
      setAllowed(data.role === role)
      if (data.expires) expiry = setTimeout(() => setAllowed(false), Math.max(0, data.expires * 1000 - Date.now()))
    }).catch(() => { if (!controller.signal.aborted) setAllowed(false) })
    return () => { clearTimeout(expiry); controller.abort() }
  }, [role, token])
  if (!token || allowed === false) return <Navigate to={'/auth?portal=' + role} replace/>
  return allowed ? children : <div className="session-loading" role="status">Checking private session…</div>
}
