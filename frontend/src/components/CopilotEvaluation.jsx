import bench from '../utils/phase17-results.json'
import React from 'react'
import CopilotQuality from './CopilotQuality'
import scores from '../utils/copilotMetrics.json'

export default function CopilotEvaluation({history}){
  const attempts=history.filter(t=>Number.isFinite(t.elapsed))
  const rated=history.filter(t=>t.rating)
  const generated=history.filter(t=>t.lines)
  const timed=history.filter(t=>t.ms!=null)
  const mean=timed.length?Math.round(timed.reduce((a,t)=>a+t.ms,0)/timed.length)+' ms':'—'
  const [base,current]=scores
  return <details className="cp-eval">
    <summary>Copilot evaluation <small>Last {history.length} questions · Regression results</small></summary>
    <div className="cp-stats">
      <span>Mean search time<b>{mean}</b></span>
      <span>AI answers<b>{generated.length}</b></span>
      <span>Helpful ratings<b>{rated.length?rated.filter(t=>t.rating==='Yes').length+' / '+rated.length:'—'}</b></span>
    </div>
    <small>Up to five recent turns on this device. Clear chat resets these metrics.</small>
    {attempts.length>0 && <section className="cp-quality" aria-label="Recent answers">
      <h3>Recent AI requests</h3>
      <div className="cp-stats">
        <span>Last request<b>{(attempts.at(-1).elapsed/1000).toFixed(2)} s</b></span>
        <span>Over 3 seconds<b>{attempts.filter(t=>t.elapsed>3000).length}</b></span>
        <span>Withheld / failed<b>{attempts.filter(t=>t.blocked).length} / {attempts.filter(t=>t.failed).length}</b></span>
      </div>
      <small>Time includes search and generation. Withheld answers did not pass source checks. Failures include timeouts.</small>
    </section>}
    <section className="cp-quality" aria-label="Multilingual regression results">
      <h3>Multilingual regression test</h3>
      <small>Saved local run · 50 synthetic questions · SmolLM2</small>
      <div className="cp-stats">
        <span>Exact source sets<b>{bench.exactNonempty.join(' / ')}</b></span>
        <span>Altered claims blocked<b>{bench.mutationsBlocked.join(' / ')}</b></span>
        <span>AI answer p95<b>{Math.round(bench.summary.inference.p95)} ms</b></span>
      </div>
      {Object.entries({en:'English',hi:'Hindi',mixed:'Hinglish'}).map(([key,label])=>{
        const {correct,n}=bench.summary[key]
        return <div className="cp-lang" key={key}>{label}<progress aria-label={label+' regression checks'} value={correct} max={n}/>{correct} / {n}</div>
      })}
      <small>{bench.unsupported} of {bench.summary.inference.n} generated answers differed from the source after normalization. Timings exclude network and embedding computation. These examples cannot establish accuracy on live reports.</small>
      <a href="https://github.com/Shubh-kumar1/BLUE-SIGNAL/actions/workflows/quality.yml" target="_blank" rel="noreferrer">Open automated test runs ↗</a>
    </section>
    <CopilotQuality/>
    <table>
      <caption>Earlier retrieval benchmark · 45 tuning queries</caption>
      <thead><tr><th>Metric</th><th>Phase 1</th><th>Phase 2</th></tr></thead>
      <tbody>{[['Precision','precision','%'],['Recall','recall','%'],['F1','f1','%'],
        ['Correct first source','first',' / 45'],['AI checks passed¹','accepted',' / 45'],
        ['Median generation','median',' ms'],['95th percentile','p95',' ms']].map(([label,key,suffix])=>
        <tr key={key}><th scope="row">{label}</th><td>{base[key]}{suffix}</td><td>{current[key]}{suffix}</td></tr>)}
      </tbody>
    </table>
    {['English','Hindi','Hinglish'].map((lang,i)=><div className="cp-lang" key={lang}>
      {lang}<progress aria-label={lang+' first source hits'} value={current.topByLanguage[i]} max="15"/>{current.topByLanguage[i]} / 15
    </div>)}
    <small>First source hits on tuned examples. Precision and recall compare citations with one target per query. ¹At least one generated line passed text checks. This does not establish factual accuracy. CPU timings exclude downloads and retrieval.</small>
  </details>
}
