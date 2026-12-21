// Package pinned weights at build time. Never download during a request.
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {MODEL,REVISION} from './src/utils/copilot.js'
const dir=new URL('./api/weights/',import.meta.url)
mkdirSync(dir,{recursive:true})
for(const [source,file,hash] of [
  ['onnx/model_quantized.onnx','model.onnx','ecc1a19eece6494e2963cf74f78ace35916e8d0b803168ddd41db00979f18e39'],
  ['tokenizer.json','tokenizer.json','9ca9acddb6525a194ec8ac7a87f24fbba7232a9a15ffa1af0c1224fcd888e47c']
]){
  for(let i=0;i<3;i++){
    try{
      const response=await fetch('https://huggingface.co/'+MODEL+'/resolve/'+REVISION+'/'+source,{signal:AbortSignal.timeout(120000)})
      if(!response.ok)throw Error('Model HTTP '+response.status)
      const bytes=Buffer.from(await response.arrayBuffer())
      if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Unexpected weight digest')
      writeFileSync(new URL(file,dir),bytes)
      break
    }catch(error){if(i===2)throw error}
  }
}