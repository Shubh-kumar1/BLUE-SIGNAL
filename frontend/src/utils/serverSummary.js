import {evidence,grounded,risky} from './copilot.js'

// Keep generation bound to one eligible source. Neither account metadata nor
// the report's coordinates, photo or other sources enter the prompt.
export async function serverSummary(question,sources,token,signal,request=fetch){
  const [item]=evidence(sources)
  if(!item || risky(question))return []
  if(!token)throw Error('No authority session')
  const response=await request('/api/copilot',{
    method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({question,excerpt:item.text}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])
  })
  if(!response.ok)throw Error('Server generation unavailable')
  const {text,first,tokens}=await response.json()
  const metrics=Number.isInteger(tokens)?{first:first===true,tokens}:{}
  return typeof text==='string' && grounded(text,item)?[{index:item.index,text,...metrics}]:[]
}