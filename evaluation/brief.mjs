import {pipeline} from '../frontend/node_modules/@huggingface/transformers/src/transformers.js'
import {generate,modelName,options} from '../frontend/src/utils/situation.js'
import {readFileSync,writeFileSync} from 'node:fs'
const data=JSON.parse(readFileSync(new URL('retrieval.json',import.meta.url)))
const start=performance.now()
const model=await pipeline('text2text-generation',modelName,{...options,local_files_only:true})
const results={modelName,loadMs:Math.round(performance.now()-start),groups:[]}
for(const group of ['short','context','hindi']){
  let accepted=0,shortened=0,expected=0
  const durations=[]
  for(const [text,,hindi] of data){
    const source=group==='context'?text+'. This message comes from a local resident.':group==='short'?text:hindi
    const t=performance.now()
    const line=await generate(model,source)
    durations.push(performance.now()-t)
    if(line && !source.includes(line))throw Error('Unsupported text')
    if(line)accepted++
    if(line && line.length<source.length)shortened++
    if(line && line.includes(text))expected++
  }
  durations.sort((a,b)=>a-b)
  results.groups.push({group,n:data.length,accepted,shortened,expected,fallback:data.length-accepted,medianMs:Math.round(durations[7])})
}
console.log(results)
writeFileSync(new URL('brief-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n')
await model.dispose()
