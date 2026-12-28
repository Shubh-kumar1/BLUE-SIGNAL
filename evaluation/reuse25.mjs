import {signature,compare} from '../frontend/src/utils/reuse.js'
let seed=25
const rand=()=>((seed=1664525*seed+1013904223>>>0)>>>24)
const pixels=()=>Array.from({length:72},rand)
for(const kind of ['photo','video']){
  const start=performance.now()
  let hits=0,falseAlarms=0
  for(let i=0;i<500;i++){
    const data=Array.from({length:kind==='video'?3:1},pixels)
    const item={kind,hashes:data.map(signature)}
    const noisy=data.map(frame=>signature(frame.map(n=>Math.max(0,Math.min(255,n+(rand()%31)-15)))))
    if(compare(item,{kind,hashes:noisy}))hits++
    if(compare(item,{kind,hashes:data.map(()=>signature(pixels()))}))falseAlarms++
  }
  console.log({kind,hits,falseAlarms,ms:Math.round(performance.now()-start)})
}
