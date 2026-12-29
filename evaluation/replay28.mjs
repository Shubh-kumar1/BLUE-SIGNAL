import fs from 'node:fs'
import {screen,margin} from '../frontend/src/utils/texture28.js'
const read=p=>fs.readFileSync(p,'utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s))
if(process.argv[2]){
  const base=read(process.argv[3])
  const model=JSON.parse(fs.readFileSync('frontend/src/utils/texture28.json'))
  const rows=read(process.argv[2]).filter(r=>r.i>=40).map(({i,sha,kind,scores})=>{
    const old=base.find(b=>b.kind===kind&&b.i===i)
    if(!old)throw Error('missing baseline')
    return {...old,sha,margins:scores.map(v=>margin(v,model))}
  })
  fs.writeFileSync('evaluation/scores28.json',JSON.stringify(rows,null,2)+'\n')
}
const rows=JSON.parse(fs.readFileSync('evaluation/scores28.json'))
if(rows.length!==40||new Set(rows.map(r=>r.sha)).size!==40)throw Error('Invalid holdout')
for(const mode of ['previous','release','compressed texture only']){
  const hits=rows.filter(r=>{
    if(mode==='compressed texture only')return screen(r.margins[1]).synthetic
    if(mode==='previous')return r.copy||(r.score>=.8&&r.label!=='a natural camera photograph')
    const result=screen(r.margins[0],r)
    return r.copy||result.synthetic||result.document
  })
  const tp=hits.filter(r=>r.kind==='ai').length,fp=hits.length-tp
  console.log(mode,{tp,fp,accuracy:(tp+20-fp)/40,precision:tp/(tp+fp),recall:tp/20,falseAlarms:fp/20})
}
