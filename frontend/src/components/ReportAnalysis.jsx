import React, { useEffect, useRef, useState } from 'react'
import { API_BASE_URL } from '../api/api'
import '../styles/ReportAnalysis.css'

const names = {text:'DistilBERT', photo:'CLIP ViT-B/32'}
const completed = new WeakMap()

async function photo(row, signal) {
  if (row.image instanceof Blob) return row.image
  if (!/^\/(api\/posts\/\d+\/photo|uploads\/[\w.-]+)$/.test(row.media_url)) throw Error()
  const res = await fetch(API_BASE_URL + row.media_url, {
    headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
    redirect: 'error', signal
  })
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw Error()
  return res.blob()
}

function analyze(kind, input, signal, show) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(Error())
    const worker = new Worker(new URL('../analysis.worker.js', import.meta.url), {type:'module'})
    const stop = () => {
      worker.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => { stop(); reject(Error()) }
    const timer = setTimeout(cancel, 240000)
    signal.addEventListener('abort', cancel)
    worker.onerror = cancel
    worker.onmessage = ({data}) => {
      if (data.running) return show('Analyzing…')
      if ('progress' in data) return show('Loading ' + data.progress + '%')
      if (!data.label || !Number.isFinite(data.score)) return cancel()
      stop()
      resolve(data)
    }
    worker.postMessage({kind, input})
  })
}

function TextFallback({ id }) {
  const [providers, setProviders] = useState(null)
  const [result, setResult] = useState('')
  const [pending, setPending] = useState(false)
  const base = API_BASE_URL + '/api/auth/authority'
  const headers = () => ({ Authorization: 'Bearer ' + localStorage.getItem('token') })
  useEffect(() => {
    const controller = new AbortController()
    fetch(base + '/analysis/providers', { headers: headers(), signal: controller.signal })
      .then(res => res.json()).then(data => setProviders(data.providers || []))
      .catch(() => setProviders([]))
    return () => controller.abort()
  }, [base])
  async function review() {
    setPending(true)
    try {
      const response = await fetch(base + '/hotspots/' + id + '/analyze', {
        method: 'POST', headers: headers(), signal: AbortSignal.timeout(30000)
      })
      if (!response.ok) throw Error()
      const data = await response.json()
      setResult(data.provider + ' · ' + data.label)
    } catch {
      setResult('Cloud unavailable. Review the report manually.')
    } finally {
      setPending(false)
    }
  }
  if (!providers) return null
  if (!providers.length) return <small>Cloud fallback off · No confirmed free provider</small>
  if (result) return <div role="status">{result}</div>
  return <>
    <small>Only share non-sensitive report text. Providers may retain it. Photos and GPS fields stay private.</small>
    <button type="button" disabled={pending} onClick={review}>
      {pending ? 'Checking…' : 'Send text to ' + providers.join(' then ')}
    </button>
  </>
}

export default function ReportAnalysis({ row, demo }) {
  const [results, setResults] = useState(() => completed.get(row) || {})
  const [busy, setBusy] = useState(false)
  const job = useRef()
  useEffect(() => () => job.current?.abort(), [])
  const hasPhoto = Boolean(row.media_url || row.image)
  const kinds = hasPhoto ? ['text','photo'] : ['text']
  async function run() {
    const controller = new AbortController()
    job.current = controller
    const { signal } = controller
    setBusy(true)
    const next = {...results}
    for (const kind of kinds) {
      if (signal.aborted) return
      if (results[kind]?.label) continue
      const update = value => {
        if (signal.aborted) return
        next[kind] = value
        setResults({...next})
      }
      update('Preparing…')
      try {
        const input = kind === 'text' ? [row.title, row.description].filter(Boolean).join('. ').slice(0,1500) : await photo(row, signal)
        if (signal.aborted) return
        update(await analyze(kind, input, signal, update))
      } catch {
        update('Unavailable')
      }
    }
    if (!signal.aborted) {
      completed.set(row, next)
      setBusy(false)
    }
  }
  const retry = kinds.some(kind => results[kind] === 'Unavailable')
  return <section id="ai-review" tabIndex={-1} className="report-ai" aria-label="AI review">
    <div className="ai-heading"><strong>AI review</strong><small>On this device</small></div>
    {kinds.map(kind => {
      const result = results[kind]
      const percent = result?.label && Math.round(result.score * 100)
      return <div key={kind} className="ai-result">
        <div><b>{kind === 'text' ? 'Report text' : 'Photo'}</b> · {names[kind]}</div>
        {result?.label ? <>
          <div className="ai-score"><span>{result.label}</span><b>{percent}%</b></div>
          <meter min="0" max="1" value={result.score} aria-label={kind + ' model confidence'}/>
        </> : <small role="status">{result || 'Ready to analyze'}</small>}
      </div>
    })}
    {!demo && !busy && results.text === 'Unavailable' && <TextFallback id={row.id}/>}
    {!hasPhoto && <small>No photo attached</small>}
    {!busy && (retry || !results.text) && <button type="button" onClick={run}>{retry ? 'Retry analysis' : 'Analyze report'}</button>}
    <small>{!results.text ? 'First use downloads model files (about 90 MB for text, 160 MB more for photos). Use Wi-Fi if data is limited.' :
      'Confidence shows relative matches among possible labels. Check the evidence before verifying.'}</small>
  </section>
}
