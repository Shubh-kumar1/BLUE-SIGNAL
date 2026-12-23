import {subscribe} from '../api/subscribe'
import { list, sync } from '../utils/outbox'
import { useEffect, useState } from 'react'
import { reportRead } from '../api/reports'
import { API_BASE_URL } from '../api/api'
import { sample, updateReports } from '../utils/authority'

export default function useAuthorityFeed(demo) {
  const [rows, setRows] = useState(null)
  const [status, setStatus] = useState(demo ? 'Simulation' : 'Connecting')
  const [updated, setUpdated] = useState(null)
  useEffect(() => {
    const stamp = () => setUpdated(new Date())
    if (demo) {
      let id = 33
      let samples = Array.from({length: id}, (_,i) => sample(id - i))
      let practice = []
      let generation = 0
      function display() {
        setRows([...practice, ...samples])
        stamp()
      }
      async function refreshPractice() {
        const version = ++generation
        try {
          const items = await list('demo')
          if (version !== generation) return
          practice = items.filter(item => item.state === 'practice')
            .sort((a,b) => b.time - a.time)
            .map(item => ({
              ...item.fields, id: item.id, local: true, image: item.image,
              latitude: Number(item.fields.latitude), longitude: Number(item.fields.longitude),
              status: item.verifiedAt ? 'verified' : 'pending', createdAt: item.time
            }))
          setStatus('Simulation')
          display()
        } catch {
          if (version === generation) setStatus('Practice storage unavailable')
        }
      }
      const changed = e => {
        if (e.type !== 'storage' || e.key === 'outbox-change') refreshPractice()
      }
      const events = ['storage', 'outbox', 'focus', 'pageshow']
      events.forEach(name => window.addEventListener(name, changed))
      display()
      refreshPractice()
      if (location.pathname.startsWith('/demo/')) sync()
      const timer = setInterval(() => {
        samples = [sample(++id), ...samples].slice(0, 120)
        display()
      }, 20000)
      return () => {
        generation++
        clearInterval(timer)
        events.forEach(name => window.removeEventListener(name, changed))
      }
    }

    const token = localStorage.getItem('token')
    const url = API_BASE_URL + '/api/auth/authority/hotspots'
    const controller = new AbortController()
    let stream, revision = 0, pending = false, live = false
    let scoring = false
    const hasJobs = data => data.some(row => ['queued','processing'].includes(row.analysis_status))
    async function refresh() {
      if (pending || (live && !scoring)) return
      pending = true
      const version = revision
      try {
        const { data } = await reportRead(url, {
          headers: { Authorization: 'Bearer ' + token },
          timeout: 25000, signal: controller.signal
        })
        if (!Array.isArray(data.hotspots)) throw new Error('Missing reports')
        if (version === revision && !controller.signal.aborted) {
          scoring = hasJobs(data.hotspots)
          setRows(data.hotspots)
          setStatus(live ? 'Live' : 'Polling')
          stamp()
        }
      } catch (err) {
        if (version === revision && !controller.signal.aborted) {
          setStatus([401,403].includes(err.response?.status) ? 'Sign in again' : 'Disconnected')
        }
      } finally { pending = false }
    }
    refresh()
    const timer = setInterval(() => { if (!document.hidden) refresh() }, 4000)
    if (window.TextDecoderStream) {
      stream = subscribe(url + '/stream',token)
      stream.onmessage = event => {
        try {
          const {type, data} = JSON.parse(event.data)
          if (type === 'snapshot' && Array.isArray(data)) {
            scoring = hasJobs(data)
            setRows(data)
          }
          else if (type === 'hotspot' && data?.id != null) {
            scoring ||= hasJobs([data])
            setRows(old => updateReports(old || [], data))
          }
          else return
          revision++
          live = true
          setStatus('Live')
          stamp()
        } catch {
          live = false
          setStatus('Reconnecting')
          refresh()
        }
      }
      stream.onerror = () => {
        if (!live) return
        live = false
        setStatus('Reconnecting')
        refresh()
      }
    }
    return () => {
      controller.abort()
      clearInterval(timer)
      stream?.close()
    }
  }, [demo])
  function confirmed(report) {
    setRows(old => updateReports(old || [], { ...report, can_verify: false }))
    setUpdated(new Date())
  }
  function reviewed(id,kind,item){
    setRows(old=>old?.map(row=>{
      if(row.id!==id)return row
      const data=row.browser_analysis||{}
      if(data.reviews?.[kind]?.revision>=item.revision)return row
      return {...row,browser_analysis:{...data,reviews:{...data.reviews,[kind]:item}}}
    }))
  }
  return { rows, status, updated, confirmed, reviewed }
}
