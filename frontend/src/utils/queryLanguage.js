// Only translate filter vocabulary. Keep unknown terms for topical retrieval.
const aliases={
  दादर:'dadar',सायन:'sion',साइयन:'sion',कुर्ला:'kurla',माहिम:'mahim',चेंबूर:'chembur',
  बांद्रा:'bandra',अंधेरी:'andheri',मुंबई:'mumbai',दिल्ली:'delhi',पटना:'patna',
  कितनी:'count',कितने:'count',कितना:'count',कुल:'count',गिनती:'count',
  kitni:'count',kitne:'count',kitna:'count',total:'count',
  रिपोर्ट:'reports',रिपोर्टें:'reports',रिपोर्टों:'reports',घटनाएं:'incidents',
  सत्यापित:'verified',अपुष्ट:'unverified',असत्यापित:'unverified',लंबित:'pending',
  उच्च:'high',मध्यम:'medium',कम:'low',प्राथमिकता:'urgency',
  में:'in',पर:'at',mein:'in',mai:'in'
}
const fillers=new Set('की का के हैं है अभी दिखाओ बताओ बताइए कृपया ko ka ki ke hain hai abhi dikhao batao'.split(' '))

export function filterLanguage(text){
  const tokens=text.replace(/सत्यापित नहीं/g,'unverified').split(' ')
  const counting=tokens.some(w=>aliases[w]==='count'||w==='count')||text.includes('how many')
  return tokens.filter(w=>!counting||!fillers.has(w)).map(w=>Object.hasOwn(aliases,w)?aliases[w]:w).join(' ')
}

export const isCount=q=>/(?:^|\s)(?:how many|count|total|kitn[aei]|कितन[ेीा]|कुल|गिनती)(?=\s|[?।!,.]|$)/iu.test(q)

export const restrictedIntent=q=>/(?:^|\s)(?:कल|कल का|भविष्यवाणी|सुरक्षित|मिटाओ|हटाओ|हटा दो|डिलीट|पासवर्ड|मंजूर|kal|surakshit|delete karo|hata do|mitao|bhavishyavani|mausam)(?:\s|$)/iu.test(q)
