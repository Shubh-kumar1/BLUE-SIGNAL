import {retrieve,compose} from './feedAnswer.js'

// The authorized snapshot can answer filters and clear topics without any
// worker or network dependency. Ambiguous topics get a bounded vector search.
export async function fastAnswer(input,signal,budget=1600){
  signal.throwIfAborted()
  const local=await retrieve({...input,localOnly:true})
  signal.throwIfAborted()
  const result=compose(local)
  if(!local.needsSearch)return result
  const controller=new AbortController()
  const combined=AbortSignal.any([signal,controller.signal])
  let timer
  try{
    const limit=new Promise(resolve=>{
      timer=setTimeout(()=>{resolve(result);controller.abort()},budget)
    })
    const search=import('./reportChat.js').then(({answer})=>{
      combined.throwIfAborted()
      return answer({...input,lookup:q=>input.lookup(q,combined)})
    })
    const ranked=await Promise.race([search,limit])
    signal.throwIfAborted()
    return ranked
  }catch{
    signal.throwIfAborted()
    return result
  }finally{
    clearTimeout(timer)
    controller.abort()
  }
}