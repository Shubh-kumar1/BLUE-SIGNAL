import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {assess} from '../frontend/src/utils/multimodal.js'
import {metrics,labels} from '../frontend/src/utils/evaluation.js'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const seen=new Set()
function evaluate(file,folder){
  const pairs=read(file)
  const manifest=read(process.env.AI_CACHE_DIR+'/'+folder+'/manifest.json')
  assert.equal(pairs.length,100)
  assert.equal(manifest.length,100)
  assert.equal(pairs.filter(r=>r.truth===1).length,50)
  const before={tp:0,fp:0,fn:0,tn:0},after={...before},clip={...before}
  for(const [i,r] of pairs.entries()){
    const m=manifest[i]
    assert.equal(m.label,r.truth)
    assert.ok(!seen.has(m.sha256)&&!seen.has(m.id))
    seen.add(m.sha256)
    seen.add(m.id)
    assert.ok(labels.text.includes(r.text.label)&&labels.photo.includes(r.photo.label))
    const old=r.text.label===labels.text[0]&&r.photo.label===labels.photo[0]
    for(const [c,flag] of [[clip,r.photo.label===labels.photo[0]],[before,old],[after,assess({},r).floodFlag]]){
      c[(flag===Boolean(r.truth)?'t':'f')+(flag?'p':'n')]++
    }
  }
  return {clip:{...clip,...metrics(clip)},before:{...before,...metrics(before)},after:{...after,...metrics(after)}}
}
const results={development:evaluate(process.argv[2],'flood100'),validation:evaluate(process.argv[3],'flood-next')}
console.log(results)
writeFileSync(new URL('./recall-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n')
