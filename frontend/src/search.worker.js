import { env, pipeline } from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
env.backends.onnx.wasm.wasmPaths = new URL(import.meta.env.DEV ? '/node_modules/@huggingface/transformers/dist/' : '/inference/', self.location.origin).href
let encoder
const cache = new Map()

async function embed(s) {
  if (!cache.has(s)) {
    const model = await (encoder ??= pipeline('feature-extraction','Xenova/paraphrase-multilingual-MiniLM-L12-v2',{
      revision:'2c4055b12046f11709e9df2c122e59ffbdc2f900',dtype:'q8',device:'wasm'
    }))
    const output = await model(s,{pooling:'mean',normalize:true})
    if (cache.size >= 250) cache.delete(cache.keys().next().value)
    cache.set(s,output.data)
  }
  return cache.get(s)
}

self.onmessage = async ({data:{id,query,documents}}) => {
  try {
    const q = await embed(query)
    const matches = []
    for(const [key,body] of documents){
      const v = await embed(body)
      const similarity = v.reduce((sum,x,i)=>sum+x*q[i],0)
      if (similarity >= .28) matches.push({id:key,similarity})
    }
    self.postMessage({id,matches:matches.sort((a,b)=>b.similarity-a.similarity)})
  } catch {
    encoder = null
    self.postMessage({id,error:true})
  }
}
