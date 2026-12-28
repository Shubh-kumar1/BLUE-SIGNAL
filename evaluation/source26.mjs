import {copies,marker} from '../frontend/src/utils/source26.js'
let seed=26
const random=()=>((seed=1664525*seed+1013904223>>>0)>>>24)
const start=performance.now()
let matched=0,falseFlags=0,shifted=0
for(let n=0;n<100;n++){
  const original=Uint8Array.from({length:256*256},random)
  falseFlags+=Number(copies(original,256,256))
  for(const shift of [0,3]){
    const edited=original.slice()
    for(let y=0;y<80;y++)for(let x=0;x<80;x++){
      const i=256*y+x
      edited[i+128+shift]=Math.max(0,Math.min(255,original[i]+random()%9-4))
    }
    if(copies(edited,256,256))shift?shifted++:matched++
  }
}
const tags=['Adobe Firefly','Midjourney','GIMP 2','Adobe Photoshop','Stable Diffusion','ComfyUI']
console.log({matched,shifted,falseFlags,tagHits:tags.filter(marker).length,ms:Math.round(performance.now()-start)})
