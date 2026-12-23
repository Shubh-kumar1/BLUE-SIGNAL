import assert from 'node:assert/strict'
import {test} from 'node:test'
import {subscribe} from '../src/api/subscribe.js'

test('stream uses a private header and parses split UTF8 frames',async()=>{
  const messages=[]
  let args
  const done=Promise.withResolvers()
  const stream=subscribe('/stream','local-test',async(url,options)=>{
    args={url,options}
    const bytes=new TextEncoder().encode(': ping\n\ndata: पानी\n\ndata: next\n\n')
    return new Response(new ReadableStream({start(c){
      for(const byte of bytes)c.enqueue(Uint8Array.of(byte))
      c.close()
    }}),{headers:{'Content-Type':'text/event-stream'}})
  })
  stream.onmessage=e=>messages.push(e.data)
  stream.onerror=done.resolve
  await done.promise
  stream.close()
  assert.equal(args.url,'/stream')
  assert.equal(args.options.headers.Authorization,'Bearer local-test')
  assert.equal(args.options.redirect,'error')
  assert.deepEqual(messages,['पानी','next'])
})
