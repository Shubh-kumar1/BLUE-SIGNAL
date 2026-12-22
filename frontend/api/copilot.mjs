import {createPublicKey,verify} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {Tokenizer} from '@huggingface/tokenizers'
import {messages,checkedGeneration,risky,evidence} from '../src/utils/copilot.js'

const root=fileURLToPath(new URL('.',import.meta.url))
const key=createPublicKey(readFileSync(join(root,'login-public.pem')))
export function authority(token,publicKey=key){
  const parts=token.split('.')
  if(parts.length!==3)return false
  const [header,body,signature]=parts
  const decode=v=>JSON.parse(Buffer.from(v,'base64url').toString())
  if(decode(header).alg!=='EdDSA' || !verify(null,Buffer.from(header+'.'+body),publicKey,Buffer.from(signature,'base64url')))return false
  const c=decode(body),now=Date.now()/1000
  if(c.iss!=='bluesignal-login-v1'||!Number.isSafeInteger(c.exp)||c.exp<=now||!Number.isSafeInteger(c.iat)||c.iat>now+30)return false
  return c.aud==='practice'?c.practice==='authority':c.aud==='bluesignal-api'&&c.role==='authority'
}

let loading,busy=false
async function load(dir){
  const ort=await import('onnxruntime-node')
  const tokenizer=new Tokenizer(JSON.parse(readFileSync(join(dir,'tokenizer.json'),'utf8')),{})
  const session=await ort.InferenceSession.create(join(dir,'model.onnx'),{intraOpNumThreads:2,interOpNumThreads:1,executionProviders:['cpu']})
  return {ort,tokenizer,session}
}

export async function generate(question,item,dir=join(root,'weights')){
  const start=performance.now(),first=!loading
  loading??=load(dir).catch(e=>{loading=null;throw e})
  const {ort,tokenizer,session}=await loading
  const prompt=messages(question,item).map(m=>'<|im_start|>'+m.role+'\n'+m.content+'<|im_end|>\n').join('')+'<|im_start|>assistant\n'
  let {ids}=tokenizer.encode(prompt,{add_special_tokens:false})
  if(ids.length>512)throw Error('Input too long')
  // On the second pass limit the model to tokens present in this excerpt.
  // It still chooses each next token from its logits and may stop early.
  const allowed=question===null?new Set([2,...tokenizer.encode(item.text+' .',{add_special_tokens:false}).ids]):null
  const cache={}
  const keys=session.inputNames.slice(3)
  for(const name of keys)cache[name]=new ort.Tensor('float32',new Float32Array(0),[1,3,0,64])
  const tokens=[]
  const ints=arr=>new ort.Tensor('int64',BigInt64Array.from(arr,BigInt),[1,arr.length])
  let offset=0
  for(let step=0;step<26;step++){
    const length=offset+ids.length
    const out=await session.run({...cache,input_ids:ints(ids),position_ids:ints(ids.map((_,i)=>i+offset)),attention_mask:ints(Array(length).fill(1))})
    for(const name of keys)cache[name]=out[name.replace('past_key_values','present')]
    const scores=out.logits.data.subarray(-out.logits.dims.at(-1))
    let token=allowed?2:0
    if(allowed){
      for(const i of allowed)if(scores[i]>scores[token])token=i
    }else{
      for(let i=1;i<scores.length;i++)if(scores[i]>scores[token])token=i
    }
    if(token===2)break
    tokens.push(token)
    if(/[.!?\n]$/.test(tokenizer.decode([token])))break
    ids=[token]
    offset=length
  }
  return {text:tokenizer.decode(tokens).trim(),tokens:tokens.length,first,ms:Math.round(performance.now()-start)}
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  if(req.method==='HEAD'){
    try{
      const ok=statSync(join(root,'weights','model.onnx')).size===137147981 &&
        statSync(join(root,'weights','tokenizer.json')).size===2104556
      return res.status(ok?204:503).end()
    }catch{return res.status(503).end()}
  }
  if(req.method!=='POST')return res.status(405).end()
  let allowed=false
  try{
    const auth=req.headers.authorization||''
    allowed=auth.startsWith('Bearer ')&&authority(auth.slice(7))
  }catch{}
  if(!allowed)return res.status(403).end()
  const {question,excerpt}=req.body||{}
  if(typeof question!=='string'||!question.trim()||question.length>240||risky(question)||typeof excerpt!=='string'||excerpt.length>220)return res.status(400).end()
  const [item]=evidence([{excerpt}])
  if(!item)return res.status(400).end()
  if(busy)return res.status(429).end()
  busy=true
  try{
    const result={ms:0,tokens:0,first:false}
    result.text=await checkedGeneration(question.replace(/\s+/g,' '),item,async q=>{
      const attempt=await generate(q,item)
      result.ms+=attempt.ms
      result.tokens+=attempt.tokens
      result.first ||= attempt.first
      return attempt.text
    })
    res.status(200).json(result)
  }catch(error){
    console.error('Generation unavailable',error.code||error.name)
    res.status(503).end()
  }finally{busy=false}
}