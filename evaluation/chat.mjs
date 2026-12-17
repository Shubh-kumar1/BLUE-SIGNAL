import {answer} from '../frontend/src/utils/reportChat.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const data=JSON.parse(readFileSync(new URL('retrieval.json',import.meta.url)))
const rows=data.map(([description],id)=>({id,description}))
const queries=data.flatMap(r=>r.slice(1))
const terms=[]
for(const question of queries)await answer({question,rows,lookup:q=>{terms.push(q);return []}})
const output=JSON.parse(execFileSync(process.argv[2]||'python',[fileURLToPath(new URL('chat.py',import.meta.url))],
  {input:JSON.stringify([rows.map(r=>r.description),terms])}))
const result={queries:queries.length,first:0,any:0,noAnswer:0,citations:0,perLanguage:{}}
for(const [i,question] of queries.entries()){
  const {sources}=await answer({question,rows,lookup:q=>output[terms.indexOf(q)].rows})
  const target=Math.floor(i/3)
  const lang=['English','Hindi','Hinglish'][i%3]
  result.perLanguage[lang]??=0
  if(sources[0]?.id===target){result.first++;result.perLanguage[lang]++}
  if(sources.some(s=>s.id===target))result.any++
  if(!sources.length)result.noAnswer++
  for(const s of sources){
    assert.equal(s.excerpt,rows[s.id].description)
    result.citations++
  }
}
console.log(result)
writeFileSync(new URL('chat-results.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
