import React,{useState} from 'react'
import data from '../utils/quality.json'

const languages={en:'English',hi:'Hindi',mixed:'Hinglish'}
const ratio=([passed,total])=>passed+' / '+total
const ids=values=>values.map(id=>'#'+id).join(', ')||'None'

export default function CopilotQuality(){
  const [language,setLanguage]=useState('all')
  const {held,tuning,failures}=data
  const filtered=failures.filter(f=>language==='all'||f.lang===language)
  return <section className="cp-quality" aria-label="Copilot quality">
    <h3>Unseen questions</h3>
    <small>Local test on synthetic reports · Copilot build af4de2b</small>
    <div className="cp-stats">
      <span>Passed<b>{ratio(held.all)}</b></span>
      <span>Exact sources<b>{ratio(held.sources)}</b></span>
      <span>Model p95<b>{held.p95} ms</b></span>
    </div>
    {Object.entries(languages).map(([k,label])=><div className="cp-lang" key={k}>
      {label}<progress aria-label={label+' questions passed'} value={held[k][0]} max={held[k][1]}/>{ratio(held[k])}
    </div>)}
    <p>After fixes · Same questions replayed · {ratio(data.replay.all)} passed · {ratio(data.replay.sources)} exact sources</p>
    <table>
      <caption>Checks passed by task</caption>
      <thead><tr><th>Task</th><th>Retest</th><th>Unseen</th></tr></thead>
      <tbody>{[['Incident answers','fact'],['Counts','count'],['Correct refusals','abstain'],['Overall','all']].map(([label,key])=>
        <tr key={key}><th scope="row">{label}</th><td>{ratio(tuning[key])}</td><td>{ratio(held[key])}</td></tr>)}</tbody>
    </table>
    <small>Retest uses the earlier 50 questions after fixes. Unseen uses 50 new questions. Incident answers require the expected facts and sources. Model p95 covers local generation runs, excluding network and vector preparation.</small>
    {failures.length===0?<p>All checks passed on this set.</p>:<details>
      <summary>Review {failures.length} failed checks</summary>
      <label>Question language <select value={language} onChange={e=>setLanguage(e.target.value)}>
        <option value="all">All languages</option>
        {Object.entries(languages).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <small role="note">Showing {filtered.length} checks · IDs refer to synthetic reports</small>
      <ol>{filtered.map(f=><li key={f.question}>
        <strong>{f.reason}</strong>
        <p lang={f.lang==='mixed'?'hi-Latn':f.lang}>{f.question}</p>
        <small>Expected {ids(f.expected)} · Returned {ids(f.actual)}</small>
      </li>)}</ol>
    </details>}
    <a href="https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/main/evaluation/COPILOT-MULTILINGUAL.md" target="_blank" rel="noreferrer">Method and test data ↗</a>
  </section>
}