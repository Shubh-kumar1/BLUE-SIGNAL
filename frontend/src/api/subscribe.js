import {createParser} from 'eventsource-parser'

// Native EventSource cannot set an Authorization header. Reconnect to a
// complete snapshot after disconnects, and stop retrying expired sessions.
export function subscribe(url,token,send=fetch){
  const controller=new AbortController()
  let timer,delay=1500
  const stream={close(){controller.abort();clearTimeout(timer)}}
  async function connect(){
    const parser=createParser({onEvent:event=>{
      if(!controller.signal.aborted&&(!event.event||event.event==='message')){
        delay=1500
        stream.onmessage?.(event)
      }
    }})
    try{
      const response=await send(url,{signal:controller.signal,redirect:'error',cache:'no-store',
        headers:{Authorization:'Bearer '+token,Accept:'text/event-stream'}})
      if([401,403].includes(response.status)){stream.onerror?.();return}
      if(!response.ok||!response.headers.get('content-type')?.startsWith('text/event-stream')){
        await response.body?.cancel()
        throw Error('Stream unavailable')
      }
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
      try{
        while(!controller.signal.aborted){
          const {done,value}=await reader.read()
          if(done)break
          parser.feed(value)
        }
      }finally{reader.releaseLock()}
    }catch{/* The next connection starts with a fresh snapshot. */}
    if(controller.signal.aborted)return
    stream.onerror?.()
    timer=setTimeout(connect,delay+Math.random()*500)
    delay=Math.min(delay*2,30000)
  }
  connect()
  return stream
}
