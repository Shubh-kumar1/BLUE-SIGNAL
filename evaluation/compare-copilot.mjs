import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)))
const runs=[read('copilot-results.json'),read('phase2-results.json')]
assert.deepEqual(...runs.map(r=>r.cases.map(c=>[c.question,c.target])))
function score({cases,summary}){
  const n=cases.length
  const hits=cases.filter(c=>c.sources.includes(c.target)).length
  const total=cases.reduce((sum,c)=>sum+c.sources.length,0)
  const pct=x=>Math.round(1000*x)/10
  return {n,first:cases.filter(c=>c.sources[0]===c.target).length,hits,total,
    precision:pct(hits/total),recall:pct(hits/n),f1:pct(2*hits/(n+total)),
    accepted:summary.displayed,median:summary.medianMs,p95:summary.p95Ms,
    topByLanguage:[0,1,2].map(k=>cases.filter((c,i)=>i%3===k&&c.sources[0]===c.target).length)}
}
const scores=runs.map(score)
console.table(scores)
writeFileSync(new URL('../frontend/src/utils/copilotMetrics.json',import.meta.url),JSON.stringify(scores,null,2)+'\n')
