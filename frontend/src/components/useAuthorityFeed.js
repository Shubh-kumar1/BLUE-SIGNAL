import { useEffect, useState } from 'react'
import axios from 'axios'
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
      setRows(Array.from({length: id}, (_,i) => sample(id - i)))
      stamp()
      const timer = setInterval(() => {
        const entry = sample(++id)
        setRows(old => [entry, ...old].slice(0, 120))
        stamp()
      }, 20000)
      return () => clearInterval(timer)
    }

    const token = localStorage.getItem('token')
    const url = API_BASE_URL + '/api/auth/authority/hotspots'
    const controller = new AbortController()
    let stream, revision = 0, pending = false, live = false
    async function refresh() {
      if (pending || live) return
      pending = true
      const version = revision
      try {
        const { data } = await axios.get(url, {
          headers: { Authorization: 'Bearer ' + token },
          timeout: 25000, signal: controller.signal
        })
        if (!Array.isArray(data.hotspots)) throw new Error('Missing reports')
        if (version === revision && !controller.signal.aborted) {
          setRows(data.hotspots)
          setStatus('Polling')
          stamp()
        }
      } catch (err) {
        if (version === revision && !controller.signal.aborted) {
          setStatus([401,403].includes(err.response?.status) ? 'Sign in again' : 'Disconnected')
        }
      } finally { pending = false }
    }
    refresh()
    const timer = setInterval(refresh, 30000)
    if (window.EventSource) {
      stream = new EventSource(url + '/stream?token=' + encodeURIComponent(token))
      stream.onmessage = event => {
        try {
          const {type, data} = JSON.parse(event.data)
          if (type === 'snapshot' && Array.isArray(data)) setRows(data)
          else if (type === 'hotspot' && data?.id != null) setRows(old => updateReports(old || [], data))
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
  return { rows, status, updated }
}
