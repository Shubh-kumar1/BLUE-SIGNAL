import { env, pipeline } from '@huggingface/transformers'
import { MODEL, REVISION, generateOne, grounded } from './utils/copilot.js'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
env.backends.onnx.wasm.wasmPaths = new URL(import.meta.env.DEV ? '/node_modules/@huggingface/transformers/dist/' : '/inference/', self.location.origin).href
let generator
self.onmessage=async ({data:{question,items}})=>{
  try{
    generator ??= await pipeline('text-generation',MODEL,{
      revision:REVISION,dtype:'q8',device:'wasm',
      progress_callback:p=>{
        if(p.status==='progress' && p.file?.endsWith('.onnx') && p.loaded){
          self.postMessage({progress:'Loading SmolLM2 · '+Math.min(100,Math.floor(100*p.loaded/137147981))+'%'})
        }
      }
    })
    const lines=[]
    for(const item of items){
      self.postMessage({progress:'Reading source '+(lines.length+1)+' of '+items.length})
      const text=await generateOne(generator,question,item)
      lines.push({index:item.index,text:grounded(text,item)?text:null})
    }
    self.postMessage({lines})
  }catch{
    generator=null
    self.postMessage({error:true})
  }
}
