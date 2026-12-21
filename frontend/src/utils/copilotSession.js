import {evidence,risky} from './copilot.js'

export function createSession(){
  let worker, idle
  function release(){
    clearTimeout(idle)
    worker?.terminate()
    worker=null
  }
  function generate(question,sources,signal,progress){
    const items=evidence(sources)
    if(!items.length || risky(question))return Promise.resolve([])
    return new Promise((resolve,reject)=>{
      if(signal.aborted)return reject(signal.reason)
      clearTimeout(idle)
      progress(worker?'Reading reports…':'Loading SmolLM2 on this device…')
      worker ??= new Worker(new URL('../copilot.worker.js',import.meta.url),{type:'module'})
      const stop=()=>{
        clearTimeout(timer)
        signal.removeEventListener('abort',cancel)
      }
      function cancel(){
        stop()
        release()
        reject(Error('Generation unavailable'))
      }
      const timer=setTimeout(cancel,300000)
      signal.addEventListener('abort',cancel,{once:true})
      worker.onerror=cancel
      worker.onmessage=({data})=>{
        if(data.progress)return progress(data.progress)
        if(data.error)return cancel()
        stop()
        worker.onmessage=worker.onerror=null
        idle=setTimeout(release,120000)
        resolve(data.lines.filter(line=>line.text))
      }
      worker.postMessage({question,items})
    })
  }
  return {generate,release}
}
