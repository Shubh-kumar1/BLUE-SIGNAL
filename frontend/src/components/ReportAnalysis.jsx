import Feedback from './Feedback'
import Evidence,{useWeather} from './Evidence'
import React, { useEffect, useRef, useState } from 'react'
import { kindsFor, nextAnalysis, serverPending } from '../utils/analysisQueue'
import { API_BASE_URL } from '../api/api'
import '../styles/ReportAnalysis.css'

const names = {text:'DistilBERT + language rules', photo:'CLIP ViT-B/32'}


export async function photo(row, signal) {
  if (row.image instanceof Blob) return row.image
  if (!/^\/(api\/posts\/\d+\/photo|uploads\/[\w.-]+)$/.test(row.media_url)) throw Error()
  const res = await fetch(API_BASE_URL + row.media_url, {
    headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(60000)])
  })
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw Error()
  return res.blob()
}

function release(pool) {
  clearTimeout(pool.idle)
  pool.worker?.terminate()
  pool.worker = null
}

export function analyze(pool, kind, input, signal, show) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(Error())
    clearTimeout(pool.idle)
    const worker = pool.worker ??= new Worker(new URL('../analysis.worker.js', import.meta.url), {type:'module'})
    const stop = () => {
      worker.onmessage = worker.onerror = null
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => { stop(); release(pool); reject(Error()) }
    const timer = setTimeout(cancel, 240000)
    signal.addEventListener('abort', cancel)
    worker.onerror = cancel
    worker.onmessage = ({data}) => {
      if (data.running) return show('Analyzing…')
      if ('progress' in data) return show('Loading ' + data.progress + '%')
      if (kind==='speech' ? typeof data.transcript!=='string' : (!data.label || !Number.isFinite(data.score))) return cancel()
      stop()
      // Reuse the initialized ONNX sessions across a burst of incoming reports.
      pool.idle = setTimeout(() => release(pool), 300000)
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

// One worker at a time across the entire feed, independent of the selected report.
export function useReportAnalysis(rows, demo) {
  const weather=useWeather(rows)
  const pool = useRef({})
  useEffect(() => {
    const current = pool.current
    return () => release(current)
  }, [])
  const [jobs, setJobs] = useState({})
  const task = nextAnalysis(rows, demo, jobs)
  const id = task?.row.id
  const kind = task?.kind

  useEffect(() => {
    if (id == null) return
    const controller = new AbortController()
    const {signal} = controller
    const token = localStorage.getItem('token')
    const update = value => {
      if (!signal.aborted) setJobs(old => ({...old, [id]: {...old[id], [kind]:value}}))
    }
    async function run() {
      const {row} = task
      update('Loading model…')
      try {
        const input = kind === 'text' ? [row.title, row.description].filter(Boolean).join('. ').slice(0,1500) : await photo(row, signal)
        const result = await analyze(pool.current, kind, input, signal, update)
        if (demo) return update(result)
        update('Saving…')
        for (let n = 0; n < 3; n++) {
          if (signal.aborted || token !== localStorage.getItem('token')) return
          try {
            const response = await fetch(API_BASE_URL + '/api/auth/authority/hotspots/' + id + '/scores/' + kind, {
              method:'PUT', signal:AbortSignal.any([signal, AbortSignal.timeout(60000)]),
              headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
              body:JSON.stringify({label:result.label, score:result.score})
            })
            if (response.ok) return update(await response.json())
            if (response.status < 500 && response.status !== 429) break
          } catch {
            if (signal.aborted) return
          }
          if (n < 2) await new Promise(resolve => setTimeout(resolve, 2000 * (n+1)))
        }
        update('Unavailable')
      } catch {
        update('Unavailable')
      }
    }
    run()
    return () => controller.abort()
    // A stream refresh can replace the row object while its immutable input is being processed.
  }, [id, kind, demo])

  useEffect(() => {
    function retryFailed() {
      setJobs(old => Object.fromEntries(Object.entries(old).map(([key, values]) =>
        [key, Object.fromEntries(Object.entries(values).filter(([,v]) => v !== 'Unavailable'))])))
    }
    window.addEventListener('online', retryFailed)
    const timer = setInterval(retryFailed, 300000)
    return () => {
      window.removeEventListener('online', retryFailed)
      clearInterval(timer)
    }
  }, [])
  return {
    weather,
    results: row => ({ ...jobs[row.id], ...row.browser_analysis }),
    request(row) {
      setJobs(old => ({...old, [row.id]: {requested:true, ...Object.fromEntries(
        Object.entries(old[row.id] || {}).filter(([, value]) => value?.label)
      )}}))
    }
  }
}

export function ScoreLine({row, demo, analysis}) {
  const values = analysis.results(row)
  if (demo && !row.local && !values.requested) return null
  const evidence=kindsFor(row).length>1 && analysis.weather(row,values)
  const early = serverPending(row) && !values.text?.label && values.triage?.preliminary
  return <small className="score-line">{early && <>{early}<br/></>}{kindsFor(row).map(kind => {
    const value = values[kind]
    return (kind === 'text' ? 'Text ' : 'Photo ') + (value?.label ? Math.round(value.score * 100) + '%' : value || (serverPending(row) ? 'processing' : 'queued'))
  }).join(' · ')}{evidence && <><br/>{evidence.headline}{evidence.rain!=null && <> · {evidence.rain} mm / 24 h</>}</>}</small>
}

export default function ReportAnalysis({ row, demo, analysis, reviewed }) {
  const results = analysis.results(row)
  const kinds = kindsFor(row)
  const hasPhoto = kinds.length > 1
  const manual = demo && !row.local && !results.requested
  const busy = !manual && kinds.some(kind => !results[kind]?.label && results[kind] !== 'Unavailable')
  const retry = kinds.some(kind => results[kind] === 'Unavailable')
  return <section id="ai-review" tabIndex={-1} className="report-ai" aria-label="AI review">
    <div className="ai-heading"><strong>AI review</strong><small>{demo ? 'On this device' : kinds.every(k => results[k]?.label) ? 'Saved' : serverPending(row) ? 'Server processing' : 'Automatic'}</small></div>
    {!demo && reviewed && <small>Label the evidence independently for model monitoring. Leave uncertain cases blank. Saving a label does not verify the incident.</small>}
    {hasPhoto && <Evidence value={analysis.weather(row,results)}/>}
    {kinds.map(kind => {
      const result = results[kind]
      const percent = result?.label && Math.round(result.score * 100)
      return <div key={kind} className="ai-result">
        <div><b>{kind === 'text' ? 'Report text' : 'Photo'}</b> · {result?.model === 'distilbert-mnli-v1' ? 'DistilBERT v1' : names[kind]}</div>

        {result?.label ? <>
          <div className="ai-score"><span>{result.label}</span><b>{percent}%</b></div>
          <meter min="0" max="1" value={result.score} aria-label={kind + ' model confidence'}/>
          {!demo && <Feedback kind={kind} row={row} onSave={reviewed}/>}
        </> : <small role="status">{result || (manual ? 'Ready to analyze' : serverPending(row) ? 'Processing on server…' : 'Queued')}</small>}
      </div>
    })}
    {!demo && !busy && results.text === 'Unavailable' && <TextFallback id={row.id}/>}
    {!hasPhoto && !row.title?.startsWith("Media P") && <small>No photo attached</small>}
    {!busy && (retry || manual) && <button type="button" onClick={() => analysis.request(row)}>{retry ? 'Retry analysis' : 'Analyze report'}</button>}
    <small>{serverPending(row) ? 'Analysis continues if you close this dashboard.' : !results.text ? 'First use downloads model files (about 90 MB for text, 160 MB more for photos). Use Wi-Fi if data is limited.' :
      'Text scores combine model and language cues. Scores are relative matches, not flood probabilities. Check the evidence before verifying.'}</small>
  </section>
}
