import fs from 'node:fs'
const samples=JSON.parse(fs.readFileSync(new URL('./scores27.json',import.meta.url)))
for(const method of ['baseline','candidate','widespreadOnly','allCues']){
  const flagged=s=>method==='baseline'?s.copy || (s.label!=='a natural camera photograph'&&s.score>=.8):
    method==='candidate'?s.synthetic>=.95: s.repeated || (method==='allCues'&&s.copy) || (s.label!=='a natural camera photograph'&&s.score>=.8)
  const counts=['real','edited','ai'].map(kind=>samples.filter(s=>s.kind===kind&&flagged(s)).length)
  const [fp,edited,ai]=counts,tp=edited+ai
  console.log(method,{fp,edited,ai,accuracy:(tp+20-fp)/60,precision:tp/(tp+fp),recall:tp/40,falseAlarmRate:fp/20})
}
