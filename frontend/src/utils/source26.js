export function sourceMessage(result){
  if(!Number.isFinite(result?.score)||result.score<0.8||result.score>1)return 'Inconclusive. Authenticity remains unknown.'
  if(result.label==='a screenshot or document')return 'Possible screenshot or document. Check the original.'
  if(result.label==='a natural camera photograph')return 'Camera-like appearance. Origin remains unverified.'
  return 'Weak visual cue · photo resembles synthetic or edited imagery. Check the original before drawing conclusions.'
}

// Inspect only marker strings locally. Never send original metadata to the feed.
export function marker(raw){
  if(/trainedAlgorithmicMedia|DALL[· -]?E|stable diffusion|Midjourney|ComfyUI|Adobe Firefly|urn:air:sd/i.test(raw))return 'Generator metadata cue'
  if(/Adobe Photoshop|GIMP [0-9]|compositeSynthetic|compositeWithTrainedAlgorithmicMedia/i.test(raw))return 'Editing software metadata cue'
  return ''
}

export async function metadata(file){
  const bytes=await file.slice(0,524288).arrayBuffer()
  return marker(new TextDecoder('latin1').decode(bytes))
}

// Look for several detailed tiles with the same translation. Architecture,
// repeated signs and reflections can trigger this rule on genuine photographs.
export function copies(data,width,height,detailMode=false){
  let weak=false
  const seen=new Map(),votes=new Map()
  const stride=width+1
  const sums=new Int32Array(stride*(height+1))
  for(let y=0;y<height;y++){
    let sum=0
    for(let x=0;x<width;x++){
      sum+=data[y*width+x]
      sums[(y+1)*stride+x+1]=sum+sums[y*stride+x+1]
    }
  }
  // Index sparse anchors, then probe every possible translation.
  const tile=new Float32Array(16)
  for(const step of [8,1])for(let y=0;y+16<=height;y+=step){
    for(let x=0;x+16<=width;x+=step){
      let total=0,index=0,key=0,detail=0
      for(let j=0;j<16;j+=4)for(let i=0;i<16;i+=4){
        const u=(y+j)*stride+x+i,v=u+4*stride
        const value=(sums[v+4]-sums[v]-sums[u+4]+sums[u])/16
        tile[index++]=value
        total+=value
      }
      for(let i=0;i<16;i++){
        key=key*2+Number(tile[i]>total/16)
        if(Math.abs(tile[i]-total/16)>12)detail++
      }
      if(detail<7)continue
      const prev=seen.get(key)
      if(step===8){
        const bucket=prev||[]
        if(bucket.length<12)bucket.push({x,y,tile:tile.slice()})
        seen.set(key,bucket)
        continue
      }
      if(!prev)continue
      for(const p of prev){
        const dx=x-p.x,dy=y-p.y
        if(Math.hypot(dx,dy)<48 || tile.some((v,i)=>Math.abs(v-p.tile[i])>6))continue
        const shift=dx+dy*2048
        const points=votes.get(shift)||[]
        if(points.some(q=>Math.abs(q.x-x)<16 && Math.abs(q.y-y)<16))continue
        points.push({x,y})
        if(points.length>=5)weak=true
        if(points.length>=8){
          const xs=points.map(q=>q.x),ys=points.map(q=>q.y)
          if(Math.max(...xs)-Math.min(...xs)>=32 && Math.max(...ys)-Math.min(...ys)>=32)return true
        }
        votes.set(shift,points)
      }
    }
  }
  return detailMode&&weak?'limited':weak
}

export async function inspect(blob,detailMode=false){
  const img=await createImageBitmap(blob)
  try{
    const c=document.createElement('canvas')
    const scale=Math.min(1,512/Math.max(img.width,img.height))
    c.width=Math.max(1,Math.round(img.width*scale))
    c.height=Math.max(1,Math.round(img.height*scale))
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0,c.width,c.height)
    const pixels=ctx.getImageData(0,0,c.width,c.height).data
    const gray=new Uint8Array(c.width*c.height)
    for(let i=0;i<gray.length;i++)gray[i]=(pixels[i*4]+2*pixels[i*4+1]+pixels[i*4+2])/4
    return copies(gray,c.width,c.height,detailMode)
  }finally{img.close()}
}
