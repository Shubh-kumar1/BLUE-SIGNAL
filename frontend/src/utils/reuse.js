export function distance(a,b){
  if(![a,b].every(p=>p && Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180))return null
  const rad=Math.PI/180
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}

export function signature(gray){
  if(Math.max(...gray)-Math.min(...gray)<35)return null
  const bits=[]
  for(let i=0;i<72;i++)if(i%9!==8)bits.push(gray[i]>gray[i+1])
  const ones=bits.filter(Boolean).length
  return ones<9||ones>55?null:bits
}
export function compare(a,b){
  if(a.digest && a.digest===b.digest)return 'Identical upload'
  const video=a.kind==='video'
  if(video!==(b.kind==='video'))return null
  let count=0
  a.hashes.forEach((h,i)=>{
    const other=b.hashes[i]
    if(h&&other&&h.filter((x,j)=>x!==other[j]).length<=6)count++
  })
  return count>=(video?2:1)?'Similar '+a.kind:null
}
export async function fingerprint(blob){
  const img=await createImageBitmap(blob)
  try{
    const canvas=document.createElement('canvas')
    canvas.width=9
    canvas.height=8
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(img,0,0,9,8)
    const data=ctx.getImageData(0,0,9,8).data
    return signature(Array.from({length:72},(_,i)=>data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114))
  }finally{img.close()}
}
