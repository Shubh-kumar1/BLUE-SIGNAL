import {earlyFlood} from '../login/early.mjs'
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
const times=[]
let tp=0,fp=0,fn=0,tn=0
for(const file of ['cases.txt','challenge.txt']){
  for(const line of readFileSync(new URL(file,import.meta.url),'utf8').trim().split(/\r?\n/)){
    const [label,text]=line.split('|').slice(-2)
    const t=performance.now()
    const flag=earlyFlood(text)
    times.push(performance.now()-t)
    if(label==='0')flag?tp++:fn++
    else flag?fp++:tn++
  }
}
times.sort((a,b)=>a-b)
console.log({n:times.length,tp,fp,fn,tn,precision:tp/(tp+fp),recall:tp/(tp+fn),p95_ms:times[Math.ceil(times.length*.95)-1]})
