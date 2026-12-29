// Measure local texture and colour residuals after a fixed-size resample.
export async function features(blob){
  const image=await createImageBitmap(blob)
  try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,256,256)
    const data=ctx.getImageData(0,0,256,256).data
    const values=[]
    for(let channel=0;channel<3;channel++){
      const tiles=[[],[],[],[],[]]
      const plane=new Float32Array(65536)
      for(let j=0;j<plane.length;j++){
        const [r,g,b]=[data[4*j],data[4*j+1],data[4*j+2]]
        plane[j]=channel===0?(r+2*g+b)/4:channel===1?r-g:b-g
      }
      for(let y=1;y<240;y+=16)for(let x=1;x<240;x+=16){
        let grad=0,lap=0,mix=0,flat=0,wide=0
        for(let j=y;j<y+16;j++)for(let i=x;i<x+16;i++){
          const k=j*256+i,p=plane[k],a=plane[k+1],b=plane[k+256]
          grad+=Math.abs(p-a)+Math.abs(p-b)
          lap+=Math.abs(4*p-a-b-plane[k-1]-plane[k-256])
          mix+=Math.abs(p-a-b+plane[k+257])
          flat+=Number(p===a)
          wide+=Math.abs(p-plane[k+4])+Math.abs(p-plane[k+1024])
        }
        const stats=[Math.log1p(grad),lap/(grad+32),mix/(grad+32),flat/256,wide/(grad+32)]
        stats.forEach((v,i)=>tiles[i].push(v))
      }
      for(const t of tiles){
        t.sort((a,b)=>a-b)
        for(const i of [22,56,112,168,202])values.push(t[i])
      }
    }
    return values
  }finally{image.close()}
}
export function margin(values,model){
  return values.reduce((s,v,i)=>s+(v-model.mean[i])*model.weights[i],model.bias)
}

export function screen(score,clip){
  const document=clip?.label==='a screenshot or document' && clip.score>=.8
  const synthetic=Number.isFinite(score) && score>=0
  const message=synthetic?'Texture resembles generated examples. Request independent evidence.':
    Number.isFinite(score)?'Texture screen inconclusive. Origin remains unverified.':'Texture screen unavailable.'
  return {document,synthetic,message:message+(document?' Possible screenshot or document.':'')}
}
