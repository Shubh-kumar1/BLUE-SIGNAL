import {score} from '../frontend/src/utils/river.js'
import {readFileSync} from 'node:fs'
const [x,y]=JSON.parse(readFileSync(process.argv[2]))
const maxError=Math.max(...x.map((a,i)=>Math.abs(score(a)-y[i])))
console.log({rows:x.length,maxError})
if(!(maxError<1e-5))throw Error('Browser and native scores differ')
