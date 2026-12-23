import {writeFileSync} from 'node:fs'
import {health} from '../frontend/src/utils/modelHealth.js'
import {labels,versions} from '../frontend/src/utils/evaluation.js'

let seed=233501
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const trials=500
const results={}
const times=[]
for(const [scenario,accuracy,share] of [['stable',.94,.5],['accuracyDrop',.74,.5],['distributionShift',.94,.88],['both',.74,.88]]){
  let accuracyAlerts=0,driftAlerts=0
  for(let j=0;j<trials;j++){
    const rows=Array.from({length:200},(_,i)=>{
      const index=random()<(i<100?.5:share)?0:1
      const correct=random()<(i<100?.94:accuracy)
      const analyzed_at=new Date(Date.UTC(2026,1,1,0,i)).toISOString()
      const model=versions.text,prediction=labels.text[index]
      const review={model,analyzed_at,prediction,reviewed_at:analyzed_at,label:labels.text[correct?index:1-index]}
      return {id:i,browser_analysis:{text:{model,analyzed_at,label:prediction,score:.82},reviews:{text:review}}}
    })
    const start=performance.now()
    const {alerts}=health(rows,'text')
    times.push(performance.now()-start)
    if(alerts.some(s=>s.startsWith('Accuracy')))accuracyAlerts++
    if(alerts.includes('Prediction drift'))driftAlerts++
  }
  results[scenario]={trials,accuracyAlerts,driftAlerts}
}
times.sort((a,b)=>a-b)
results.localMs={median:+times[999].toFixed(3),p95:+times[1899].toFixed(3)}
console.log(results)
writeFileSync(new URL('./model-health-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n')
