import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'

const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n').trim()
const master=read('BLUESIGNAL_MASTER_CONTEXT.md')
const phases=master.split(/^## /m).filter(s=>s.startsWith('Phase '))
assert.equal(phases.length,13)
for(const [i,chapter] of phases.entries()){
  const id=String(i+1).padStart(2,'0')
  assert.ok(chapter.startsWith('Phase '+(i+1)+' · '))
  const guide=read('docs/phases/phase-'+id+'.md')
  assert.equal(guide.split('\n\n[Return')[0],'# '+chapter.trim())
  assert.ok(read('DEVELOPMENT_HISTORY.md').includes(chapter.trim()))
}
assert.ok(master.includes(read('INTERVIEW_PREPARATION.md').split('### 1. ')[1]))
assert.ok(read('docs/AI_HANDOVER.md').includes(master.split('## New chat prompt')[1].trim()))
for(const file of ['README.md','AGENTS.md','BENCHMARKS.md','AI_ML_DOCUMENTATION.md',
    'DATABASE_SCHEMA.md','BLUESIGNAL_MASTER_CONTEXT.md','docs/AI_HANDOVER.md','docs/KNOWLEDGE.md',
    ...readdirSync('docs/phases').map(f=>'docs/phases/'+f)]){
  for(const [,href] of read(file).matchAll(/\]\(([^)]+)\)/g)){
    if(href.startsWith('https:'))continue
    assert.ok(existsSync(resolve(dirname(file),href.split('#')[0])),file+' -> '+href)
  }
}
assert.ok(readFileSync('docs/BlueSignal-Handbook.pdf').subarray(0,5).equals(Buffer.from('%PDF-')))
console.log('13 phase guides, master excerpts and local handover links verified')
