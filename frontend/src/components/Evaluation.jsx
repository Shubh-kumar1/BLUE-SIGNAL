import {validation} from '../../../evaluation/recall-results.json'
import React,{useMemo,useState} from 'react'
import {benchmarks} from '../../../evaluation/monitor-results.json'
import {example,labels,metrics,monitor,size,versions} from '../utils/evaluation'
import '../styles/Evaluation.css'

import {summary} from '../../../evaluation/vector-results.json'

const rate = (a,b) => (100*a/b).toFixed(1)+'%'
const {tp,fp,fn,tn} = summary.duplicates.combined
const {semantic,words} = summary.retrieval.All

const models={
  text:['DistilBERT + rules','Held-out titles vs image labels · proxy'],
  photo:['CLIP ViT-B/32','Labeled flood photos · balanced sample'],
  multimodal:['Multimodal flood flag','Photo + title · balanced validation set'],
  duplicate:['Duplicate detection','Synthetic report pairs · tuning set'],
  river:['XGBoost','2021–24 modeled high-flow days · three sites']
}
const pct=v=>v==null?'—':(100*v).toFixed(2)+'%'
const date=t=>new Date(t).toLocaleString()
function Drift({rows,kind}){
  const {count,blocks,changes}=useMemo(()=>monitor(rows,kind),[rows,kind])
  const change=changes[0]
  const [recent,prior]=blocks
  return <article className="drift-card">
    <div className="eval-line"><h3>{models[kind][0]}</h3>
      <b className={'drift-state '+(!change?'waiting':change.flag?'warning':'steady')}>
        {!change?'Collecting data':change.flag?'Review shift':'Within thresholds'}</b></div>
    <small>{versions[kind]} · {count.toLocaleString()} eligible predictions</small>
    {!change?<><progress value={count} max={2*size}/><p>{2*size-count} more saved predictions needed for comparison.</p></>:<>
      <div className="drift-stats">
        <div>Label shift<b>{pct(change.distance)}</b></div>
        <div>Mean score change<b>{change.delta>0?'+':''}{change.delta.toFixed(3)}</b></div>
      </div>
      <div className="drift-row"><b>Predicted label</b><b>Prior</b><b>Latest</b></div>
      {labels[kind].map((label,i)=><div className="drift-row" key={label}>
        <span>{label}</span><span>{prior.counts[i]}</span><span>{recent.counts[i]}</span>
      </div>)}
      <details><summary>Recent comparisons ({changes.length})</summary>
        {changes.map((c,i)=><p key={i}>Window ending {date(blocks[i].to)} vs previous {size} · Shift {pct(c.distance)} · Score change {c.delta.toFixed(3)} · {c.flag?'Review':'Within thresholds'}</p>)}
      </details>
    </>}
  </article>
}

export default function Evaluation({rows,status,updated,demo}){
  const [sample,setSample]=useState(false)
  const data=useMemo(()=>sample?example():rows||[],[rows,sample])
  return <section id="evaluation" className="ops-card evaluation">
    <div className="eval-line"><h2>AI evaluation</h2>
      <a href="https://github.com/Shubh-kumar1/BLUE-SIGNAL/blob/main/evaluation/MONITOR.md" target="_blank" rel="noreferrer">Benchmark methods ↗</a>
    </div>
    <p>Offline benchmarks · Each row uses a different task and dataset. Live accuracy requires independently labeled outcomes.</p>
    <div className="eval-scroll">
      <table aria-label="AI benchmark scores"><thead><tr><th>Model and dataset</th><th>Cases</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead>
      <tbody>{Object.entries(models).map(([key,[name,description]])=>{
        const c=key==='multimodal'?validation.after:benchmarks[key]
        const {precision,recall,f1}=metrics(c)
        return <tr key={key}><td><details><summary>{name}</summary>
          <small>True positives {c.tp} · False alarms {c.fp} · Misses {c.fn} · True negatives {c.tn}</small>
          {key==='multimodal' && <small>Previous rule on these pairs · Recall {pct(validation.before.recall)} · Precision {pct(validation.before.precision)} · False alarms {validation.before.fp}</small>}</details>
          <small>{description}</small></td>
          <td>{(c.tp+c.tn+c.fp+c.fn).toLocaleString()}</td><td>{pct(precision)}</td><td>{pct(recall)}</td>
          <td><strong>{pct(f1)}</strong><div className="eval-bar"><span style={{width:pct(f1)}}/></div></td></tr>
      })}</tbody></table>
    </div>
    <details style={{marginBottom:18}}>
      <summary style={{cursor:'pointer'}}>AI evaluation · Development benchmark</summary>
      <p>First result correct on {semantic[0]} of 45 queries ({rate(semantic[0],45)}), compared with {words[0]} for word overlap.</p>
      <p>{['English','Hindi','Hinglish'].map(lang=>lang+' '+summary.retrieval[lang].semantic[0]+'/15').join(' · ')}</p>
      <p>Duplicate suggestions across {tp+fp+fn+tn} pairs · {rate(tp,tp+fp)} precision · {rate(tp,tp+fn)} recall</p>
      <small>Threshold tuned on synthetic examples. Live accuracy is unknown. Review each match manually.</small>
    </details>
    <div className="eval-line"><h2>Prediction drift</h2>
      {demo && <button aria-pressed={sample} onClick={()=>setSample(!sample)}>{sample?'Exit example':'Try drift example'}</button>}
    </div>
    <p role="status">{sample?'Synthetic example · No live data':demo?'Practice mode · No production scores':status+' · '+(updated?'Feed updated '+updated.toLocaleTimeString():'Waiting for feed')}</p>
    <p>Latest 100 saved predictions vs previous 100 per model across the full feed. Map filters do not affect these windows.</p>
    <div className="drift-grid">{['text','photo'].map(kind=><Drift key={kind} rows={data} kind={kind}/>)}</div>
    <details><summary>How to investigate a shift</summary>
      <p>Review when label distributions differ by at least 20% total variation, or mean winning score moves by 0.10 on a 0–1 scale. These are screening thresholds. Compare recent source reports for language, storm patterns and image quality before attributing a shift to model performance.</p>
      <p>Only timestamped scores for the displayed model versions count. The dashboard recalculates up to five comparisons as the feed changes. Verification alone cannot establish the correctness of a model label.</p>
    </details>
  </section>
}
