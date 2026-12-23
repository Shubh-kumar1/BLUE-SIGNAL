import React,{useEffect,useMemo,useRef} from 'react'
import {day} from '../utils/river'
import {explain} from '../utils/riverShap'
import '../styles/RiverExplanation.css'

const labels=['Flow relative to threshold','Two-day change in flow','One-day precipitation','Three-day precipitation','7-day precipitation','Local high-flow threshold']
const signed=v=>Math.abs(v)<.0005?'≈0':(v>0?'+':'−')+Math.abs(v).toFixed(3)

export default function RiverExplanation({row,data,close}){
  const dialog=useRef(null)
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  const {baseline,contributions,margin,trigger}=useMemo(()=>explain(row.features),[row])
  const [ratio,change,p1,p3,p7,t]=row.features
  const readings=[(ratio*100).toFixed(1)+'% of threshold', (change*t).toFixed(1)+' m³/s',
    ...[p1,p3,p7].map(p=>p.toFixed(1)+' mm'),t.toFixed(1)+' m³/s']
  const factors=contributions.map((v,i)=>({v,label:labels[i],reading:readings[i]}))
    .sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))
  const top=factors[0]
  return <dialog className="river-explain" ref={dialog} aria-labelledby="why-river" onCancel={close}>
    <button className="river-close" onClick={close}>Close</button>
    <small>RIVER OUTLOOK · {data.target} UTC</small>
    <h2 id="why-river">{row.name} · {row.label}</h2>
    {row.outlook && <section className="flow-days">
      <h3>Three-day river forecast</h3>
      <p>Daily discharge in m³/s · High-flow threshold {row.threshold.toFixed(1)}</p>
      <table><thead><tr><th>UTC date</th><th>Estimate</th><th>Range</th></tr></thead>
        <tbody>{row.outlook.map(d=><tr key={d.date}>
          <td>{d.date}</td><td><b>{d.flow.toFixed(1)}</b>{d.above && ' · High'}</td>
          <td>{d.low.toFixed(1)} – {d.high.toFixed(1)}</td>
        </tr>)}</tbody>
      </table>
      <small>Experimental estimates using data through {day(data.time,-1)} UTC. Ranges use historical errors and may miss extremes. Street flooding cannot be inferred.</small>
      <h3>Separate high-flow classifier · {data.target}</h3>
    </section>}
    <p><b>{top.label}</b> had the strongest influence, pushing the model score {top.v>0?'up':'down'} from its baseline.</p>
    <div className="shap-key"><b>SHAP contributions</b><span>← Lower　 Higher →</span></div>
    {factors.map(({label,reading,v})=><div key={label} className="shap-factor">
      <div>{label}<small>{reading}</small></div>
      <div className="shap-scale" aria-hidden="true"><span style={{
        [v<0?'right':'left']:'50%',width:50*Math.abs(v)/(Math.abs(top.v)||1)+'%',
        background:v<0?'#1867ac':'#bc4b12'}}/></div>
      <strong>{signed(v)}</strong>
    </div>)}
    <div className="shap-totals">Baseline {signed(baseline)} · Final {signed(margin)} · Trigger {signed(trigger)}</div>
    <small>Values are in log-odds. Contributions add to the baseline to give the final score before rounding. They describe model behavior and cannot establish causes.</small>
    <p>Last daily flow {row.flow.toFixed(1)} m³/s · Inputs through {day(data.time,-1)} UTC</p>
    <small>Experimental estimate of unusually high river flow. Street flooding and safety cannot be inferred.</small>
  </dialog>
}
