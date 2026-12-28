import { review } from './utils/textReview'
import { env, pipeline, RawImage } from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
env.backends.onnx.wasm.wasmPaths = new URL(import.meta.env.DEV ? '/node_modules/@huggingface/transformers/dist/' : '/inference/', self.location.origin).href

const models = {
  speech: ['automatic-speech-recognition','Xenova/whisper-tiny','5332fcc35e32a33b86612b9a57a89be7906102b1'],
  text: ['zero-shot-classification', 'Xenova/distilbert-base-uncased-mnli', 'fddd480db7392a87114a6813c6acb5ede13ff4ee'],
  photo: ['zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', '6b7c523703ae26e39be4b03774966f8571c7f523']
}
const labels = {
  text: ['flooding or rising water', 'drainage or rain concerns', 'an unrelated topic'],
  photo: ['a flooded street or submerged buildings', 'a river, lake or sea', 'a dry street or unrelated scene', 'a screenshot, text or document']
}

const loaded = {}

self.onmessage = async ({data: {kind, input}}) => {
  const [task, name, revision] = models[kind==='origin'?'photo':kind]
  try {
    let last = -1
    const model = loaded[kind==='origin'?'photo':kind] ??= await pipeline(task, name, {
      revision, dtype: 'q8', device: 'wasm',
      progress_callback(event) {
        if (event.status === 'progress' && event.file.endsWith('.onnx')) {
          const progress = Math.floor(event.progress)
          if (Number.isFinite(progress) && progress !== last) {
            last = progress
            self.postMessage({progress})
          }
        }
      }
    })
    self.postMessage({running:true})
    if (kind === 'speech') {
      const result=await model(input,{task:'transcribe',max_new_tokens:96})
      self.postMessage({transcript:result.text.trim()})
    } else if (kind === 'text') {
      const result = await model(input, labels.text, { hypothesis_template: 'This report describes {}.' })
      const probs = labels.text.map(label => result.scores[result.labels.indexOf(label)])
      const adjusted = review(input, probs)
      const score = Math.max(...adjusted)
      self.postMessage({label:labels.text[adjusted.indexOf(score)], score})
    } else {
      const results = await model(await RawImage.fromBlob(input), kind==='origin'?['a natural camera photograph','an AI generated synthetic flood scene with impossible reflections or distorted objects','a digitally edited photo collage with pasted objects','a digital illustration or painting','a screenshot or document']:labels.photo)
      self.postMessage(results[0])
    }
  } catch (e) {
    self.postMessage({error: e.name || 'Error'})
  }
}
