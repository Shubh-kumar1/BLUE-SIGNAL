import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {explain} from '../frontend/src/utils/riverShap.js'
const read=name=>JSON.parse(readFileSync(join(process.argv[2],name)))
const [X,y]=read('risk-parity.json')
const native=read('risk-shap.json')
let maxError=0,maxScoreError=0,maxAdditivityError=0,decisions=0
const times=[]
for(const [i,x] of X.entries()){
  const start=performance.now()
  const {baseline,contributions,margin,trigger}=explain(x)
  times.push(performance.now()-start)
  const sum=contributions.reduce((a,b)=>a+b,baseline)
  maxError=Math.max(maxError,...[...contributions,baseline].map((v,j)=>Math.abs(v-native[i][j])))
  maxScoreError=Math.max(maxScoreError,Math.abs(1/(1+Math.exp(-sum))-y[i]))
  maxAdditivityError=Math.max(maxAdditivityError,Math.abs(sum-margin))
  decisions+=Number((sum>=trigger)===(y[i]>=.43))
}
times.sort((a,b)=>a-b)
const results={rows:X.length,decisions,values:X.length*7,maxError,maxScoreError,maxAdditivityError,
  medianMs:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)]}
console.log(results)
if(!(X.length===4383 && decisions===X.length && maxError<1e-4 && maxScoreError<1e-5 && maxAdditivityError<1e-10))throw Error('Parity failed')
writeFileSync(new URL('shap-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n')
