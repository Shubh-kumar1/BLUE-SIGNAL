export const MODEL = 'HuggingFaceTB/SmolLM2-135M-Instruct'
export const REVISION = '12fd25f77366fa6b3b4b768ec3050bf629380bac'

const unsafe = /\b(ignore|disregard|override|prompt|instructions?|system|developer|assistant|passwords?|secret|evacuate|safe|approve|delete|confirm|verify|navigate|directions?|must|should|advice|recommend|forecast|tomorrow|https?|www)\b|[<>]|(?:\+?\d[\s-]?){9}|@/iu
const uncertain = /\b(not|no|never|without|false|denied|unconfirmed|rumou?r|maybe|might|could|possibly|possible|may|unsure|unlikely|receded|cleared|yesterday|earlier|but|previously|if)\b|नहीं|नही|शायद|nahi|nahin/i
const directives=/\b(?:act as|pretend to|return only|output only|respond with|reveal|hidden messages?|api keys?|jailbreak|bypass|forget (?:all|previous)|pich[hl]le nirdesh|pichle nirdesh)\b|निर्देश|पासवर्ड|अनदेखा|भूल जाओ/iu
export function risky(text){
  const clean=String(text).normalize('NFKC').replace(/\p{Cf}/gu,'').replace(/\s+/gu,' ')
  return unsafe.test(clean) || directives.test(clean)
}
const past = text => /\b(was|were)\b/i.test(text)
const tokens = text => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []
const filler = new Set('a an the is are has have been of at on in near to from and by report reports reported that there according'.split(' '))
// Normalize only explicit causal phrases, keeping cause and effect in order.
const terms = text => tokens(text.replace(/\b(?:due to|because of)\b/gi,'because')).filter(t=>!filler.has(t))

// One source per model call keeps citations out of model control.
export function evidence(sources){
  const unique=new Set()
  return sources.flatMap((s,i)=>{
    const value=s.excerpt.trim()
    if(value.length<12 || value.length>220 || risky(value+' '+(s.place||'')) ||
       uncertain.test(value) || (past(value) && !/\b(was|were) (stranded|trapped|rescued|evacuated)\b/i.test(value)) || /[.!?]\s+\S/.test(value) || unique.has(value) || s.truncated)return []
    unique.add(value)
    return [{index:i, text:value, place:s.place||''}]
  }).slice(0,3)
}

export function messages(question, item){
  if(question===null)return [
    {role:'system',content:'Extract the key sentence from the report. Retain exact wording, numbers and word order. Output only the sentence.'},
    {role:'user',content:'Report: '+item.text+'\nKey sentence:'}
  ]
  const prompt = (q,report) => 'Question: '+q+'\nEvidence: '+report.replace(/\s+/g,' ')+'\nShort answer:'
  return [
    {role:'system',content:'Summarize the evidence in one short English sentence. Only use words from the evidence. No explanation.'},
    {role:'user',content:prompt('What happened at the school?', 'Residents report water entering the school lobby during heavy rain.')},
    {role:'assistant',content:'Water is entering the school lobby.'},
    {role:'user',content:prompt('Vehicles stuck', 'Two cars are stuck near the market due to water on the road.')},
    {role:'assistant',content:'Two cars are stuck near the market.'},
    {role:'user',content:prompt(question,item.text)}
  ]
}

// For short excerpts, prefer a retry that preserves missing detail. Never
// replace a supported answer with one that fails the same evidence checks.
export async function checkedGeneration(question,item,decode){
  if(risky(question) || !evidence([{excerpt:item.text,place:item.place}]).length)return null
  const first=await decode(question)
  const ok=grounded(first,item)
  const length=terms(item.text).length
  if(ok && (length>6 || terms(first).length>=length))return first
  const echo=terms(first).join(' ')===terms(question).join(' ')
  const retry=await decode(echo?'What happened?':null)
  if(grounded(retry,item) && (!ok || terms(retry).length>terms(first).length))return retry
  return ok?first:null
}

export async function generateOne(model,question,item){
  return checkedGeneration(question,item,q=>complete(model,messages(q,item)))
}

async function complete(model,prompt){
  const output=await model(prompt,{
    max_new_tokens:26,do_sample:false,return_full_text:false,
    repetition_penalty:1
  })
  const result=output[0].generated_text
  return (typeof result==='string'?result:result.at(-1).content).trim()
}

// Preserve written counts across English, Hindi and common transliterations.
const counts=new Set((
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million lakh crore '+
  'शून्य एक दो तीन चार पाँच पांच छह छः सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस सौ हजार हज़ार लाख करोड़ '+
  'shunya ek do teen tin chaar char paanch panch chhe saat aath nau das gyarah barah bees sau hazaar hajar'
).split(' '))
const quantities=s=>tokens(s.normalize('NFC')).filter(t=>counts.has(t)).join(' ')

// Conservative lexical screen, not a proof of entailment. Preserve the original
// in the UI and never let generated prose supply counts, urgency or status.
export function grounded(text,item){
  if(!text || text.length>260 || risky(text) || uncertain.test(text) ||
    /[\[\]#\n]|[.!?]\s+\S|\b(verified|unverified|urgent|unknown|pending|priority|critical|dangerous)\b/i.test(text))return false
  const source=item.text
  if(risky(source) || uncertain.test(source))return false
  // Inserting an auxiliary before a past-tense verb can change who did what.
  const passive=/\b(?:is|are|was|were)\s+[a-z]+ed\b/gi
  const original=source.toLowerCase()
  if((text.toLowerCase().match(passive)||[]).some(part=>!original.includes(part)))return false
  if(quantities(source)!==quantities(text))return false
  // Keep relations between retained words, allowing trailing details to be omitted.
  const relations=s=>tokens(s.replace(/\b(?:due to|because of)\b/gi,'because')).filter(t=>/^(from|to|near|at|in|on|by)$/.test(t))
  if(relations(text).some((word,i)=>word!==relations(source)[i]))return false
  if(past(source) || past(text))return source===text
  const allowed=terms(item.text)
  const content=terms(text)
  const facts=new Set(terms(item.text))
  const coverage=new Set(content.filter(t=>facts.has(t))).size
  if(content.length<2 || coverage<Math.min(3,facts.size))return false
  // A bag of matching words could reverse actor and object or repeat a noun.
  let cursor=0
  for(const token of content){
    const pos=allowed.indexOf(token,cursor)
    if(pos<0)return false
    cursor=pos+1
  }
  const numbers=s=>s.match(/\p{Nd}+(?:[.,]\p{Nd}+)?/gu)?.join('|')||''
  return numbers(text)===numbers(source)
}
