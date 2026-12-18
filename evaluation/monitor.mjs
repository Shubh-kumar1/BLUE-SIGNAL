import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {metrics,monitor,labels,versions,size} from '../frontend/src/utils/evaluation.js'
const read=n=>JSON.parse(readFileSync(new URL(n+'.json',import.meta.url)))
function counts(pairs,reference){
  const c={tp:0,fp:0,fn:0,tn:0}
  for(const [actual,predicted] of pairs)c[(actual===predicted?'t':'f')+(predicted?'p':'n')]++
  for(const key in c)assert.equal(c[key],reference[key])
  return {...c,n:pairs.length}
}
const text=counts(read('text-after').filter(r=>r.group==='holdout').map(r=>[r.expected===0,r.predicted===0]),read('comparison').holdout.predicted)
const photo=counts(read('predictions').map(r=>[r.label===1,r.photo[0]===0]),read('summary').photo)
const vec=read('vector-results')
const duplicate=counts(vec.pairs.map(r=>[r.case==='same',r.predicted]),vec.summary.duplicates.combined)
const {tp,fp,fn,n}=read('risk-results').test
const river={tp,fp,fn,tn:n-tp-fp-fn,n}
const benchmarks={text,photo,duplicate,river}
for(const [k,c] of Object.entries(benchmarks))console.log(k,metrics(c))
let seed=20261218
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const trials=500,alerts={}
for(const kind of ['text','photo']){
  for(const scenario of ['stable','labels','scores']){
    let flags=0
    for(let t=0;t<trials;t++){
      const rows=Array.from({length:size*2},(_,i)=>{
        const recent=i>=size
        const index=random()<(recent && scenario==='labels'?.8:.4)?0:1+Math.floor(random()*(labels[kind].length-1))
        const score=.55+.24*random()+(recent && scenario==='scores'?.18:0)
        return {id:i,browser_analysis:{[kind]:{model:versions[kind],label:labels[kind][index],score,analyzed_at:new Date(1000*i).toISOString()}}}
      })
      flags+=Number(monitor(rows,kind).changes[0].flag)
    }
    alerts[kind+'_'+scenario]=flags
  }
}
console.log({trials,alerts})
writeFileSync(new URL('monitor-results.json',import.meta.url),JSON.stringify({benchmarks,trials,alerts},null,2)+'\n')
