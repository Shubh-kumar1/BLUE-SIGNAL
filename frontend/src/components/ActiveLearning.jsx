import React,{useMemo,useState} from 'react'
import {learning,batch,minimum} from '../utils/activeLearning'
import {names} from '../utils/modelHealth'
import results from '../../../evaluation/phase21-results.json'
import benchmark from '../../../evaluation/phase20-results.json'

const pct=value=>value==null?'—':(value*100).toFixed(1)+'%'

function Comparison({model}){
  const {before,after,eligible,threshold}=model
  return <>
    <p><b>{eligible?'Ready for human evaluation':'Keep current model'}</b> · {threshold?('Candidate cutoff '+threshold.toFixed(2)):'No better training cutoff'}</p>
    <div className="eval-scroll">
      <table aria-label="Current and candidate flood detection">
        <thead><tr><th>Held-out cases</th><th>Accuracy</th><th>Recall</th><th>F1</th><th>Misses</th><th>False alarms</th></tr></thead>
        <tbody>{[before,after].map((m,i)=><tr key={i}><th scope="row">{i?'Candidate':'Current'}</th>
          <td>{pct(m.accuracy)}</td><td>{pct(m.recall)}</td><td>{pct(m.f1)}</td><td>{m.fn}</td><td>{m.fp}</td></tr>)}</tbody>
      </table>
    </div>
    {model.trainingMisses>0 && <p className="learning-warning">Blocked · {model.trainingMisses} missed floods in training.</p>}
    {after.fn>before.fn && <p className="learning-warning">Rejected · {after.fn-before.fn} additional missed flood cases.</p>}
  </>
}

export default function ActiveLearning({rows,inspect,demo}){
  const [example,show]=useState(false)
  const models=useMemo(()=>['text','photo'].map(kind=>learning(demo?[]:rows||[],kind)),[rows,demo])
  const tasks=batch(models,5)
  return <section className="learning" aria-label="Active learning">
    <div className="eval-line"><h3>Active learning</h3>
      <button type="button" aria-expanded={example} onClick={()=>show(!example)}>{example?'Close benchmark':'View offline benchmark'}</button>
    </div>
    {example && <div className="learning-demo">
      <strong>Offline CLIP benchmark · 100 held-out photos</strong>
      <p>Reviewing {benchmark.review.budget} photos surfaced {benchmark.review.found} of {benchmark.review.available} mistakes. Random sampling would find {benchmark.review.expectedRandom} on average.</p>
      <p>The previous cutoff missed {benchmark.candidate.after.fn} floods. The revised trial filters weak photo alerts only when the text model labels the description unrelated.</p>
      <Comparison model={results.validation}/>
      <strong>Additional stress test · 100 different photos</strong>
      <Comparison model={results.stress}/>
      <p>A separate experimental CLIP classifier missed {results.validation.probe.fn} floods in validation and {results.stress.probe.fn} in the stress test. Neither candidate changes live alerts.</p>
      <small>Frozen photo labels stand in for reviewer feedback. These are offline results.</small>
    </div>}
    {demo?<p>Practice mode · No live feedback. Open the benchmark to see a candidate comparison.</p>:<>
      <p>Review suggestions use model uncertainty, past corrections and conflicting signals. One slot is reserved for an older report. Emergency priority stays separate.</p>
      {tasks.length?<div className="learning-list">{tasks.map(t=>
        <button type="button" key={t.id} onClick={()=>inspect(t.id)}>
          <b>#{t.id} · {t.kind==='text'?'Text':'Photo'}</b><span>{t.reason}</span><span>Review →</span>
        </button>)}</div>:<small>{rows?'No unreviewed predictions in this feed.':'Loading predictions…'}</small>}
      <div className="drift-grid">{models.map(m=><article className="drift-card" key={m.kind}>
        <h3>{names[m.kind]}</h3>
        <small>{m.n} reviewed · {m.queue.length} awaiting feedback</small>
        {!m.before && <><progress aria-label={m.kind+' reviewed examples'} value={Math.min(minimum,m.n)} max={minimum}/>
          <small>{m.n<minimum?(minimum-m.n)+' more reviews needed for a trial.':'Need at least five flood and five other labels in each time window.'}</small></>}
        {m.before && <><small>{m.train} training · {m.test} later reviews for evaluation</small><Comparison model={m}/></>}
      </article>)}</div>
      <small>Each trial learns a flood score cutoff from earlier reviews. The photo cutoff applies only with an unrelated text prediction. Trials need fewer false alarms and zero misses in both training and later reviews. Selected reviews may be biased. Trials never overwrite predictions or verify incidents.</small>
    </>}
  </section>
}
