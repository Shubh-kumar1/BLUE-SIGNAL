import React from 'react'
import CopilotQuality from './CopilotQuality'
import scores from '../utils/copilotMetrics.json'

export default function CopilotEvaluation({history}){
  const rated=history.filter(t=>t.rating)
  const generated=history.filter(t=>t.lines)
  const timed=history.filter(t=>t.ms!=null)
  const mean=timed.length?Math.round(timed.reduce((a,t)=>a+t.ms,0)/timed.length)+' ms':'—'
  const [base,current]=scores
  return <details className="cp-eval">
    <summary>Copilot evaluation <small>Last {history.length} questions · 50 unseen questions</small></summary>
    <div className="cp-stats">
      <span>Mean search time<b>{mean}</b></span>
      <span>AI answers<b>{generated.length}</b></span>
      <span>Helpful ratings<b>{rated.length?rated.filter(t=>t.rating==='Yes').length+' / '+rated.length:'—'}</b></span>
    </div>
    <small>Up to five recent turns on this device. Clear chat resets these metrics.</small>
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
