import {env,pipeline} from '@huggingface/transformers'
import {generate,modelName,options} from './utils/situation.js'
env.allowLocalModels=false
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.wasmPaths=new URL(import.meta.env.DEV?'/node_modules/@huggingface/transformers/dist/':'/inference/',self.location.origin).href

let model,latest,running=false
const cache=new Map()
self.onmessage=async ({data})=>{
  latest=data
  if(running)return
  running=true
  try{
    model??=await pipeline('text2text-generation',modelName,{...options,device:'wasm'})
    while(latest){
      const {id,texts}=latest
      latest=null
      const lines=[]
      for(const text of texts){
        if(latest)break
        if(!cache.has(text)){
          if(cache.size>=32)cache.delete(cache.keys().next().value)
          cache.set(text,await generate(model,text))
        }
        lines.push(cache.get(text))
      }
      if(!latest)self.postMessage({id,lines})
    }
  }catch{self.postMessage({error:true})}
  finally{running=false}
}
