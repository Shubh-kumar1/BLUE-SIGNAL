// Only translate filter vocabulary. Keep unknown terms for topical retrieval.
const aliases={
  पुणे:'pune',लखनऊ:'lucknow',सूरत:'surat',नागपुर:'nagpur',जयपुर:'jaipur',वाराणसी:'varanasi',
  कोलकाता:'kolkata',चेन्नई:'chennai',भोपाल:'bhopal',नाशिक:'nashik',ठाणे:'thane',दादर:'dadar',सायन:'sion',साइयन:'sion',कुर्ला:'kurla',माहिम:'mahim',चेंबूर:'chembur',
  बांद्रा:'bandra',अंधेरी:'andheri',मुंबई:'mumbai',दिल्ली:'delhi',पटना:'patna',
  कितनी:'count',कितने:'count',कितना:'count',कुल:'count',गिनती:'count',
  kitni:'count',kitne:'count',kitna:'count',total:'count',
  रिपोर्ट:'reports',रिपोर्टें:'reports',रिपोर्टों:'reports',घटनाएं:'incidents',
  सत्यापित:'verified',अपुष्ट:'unverified',असत्यापित:'unverified',लंबित:'pending',
  उच्च:'high',मध्यम:'medium',कम:'low',प्राथमिकता:'urgency',
  में:'in',पर:'at',mein:'in',mai:'in',me:'in',पुष्ट:'verified',पेंडिंग:'pending'
}
const fillers=new Set('की का के हैं है दर्ज आई आईं आयी aayi ayi sankhya संख्या अभी दिखाओ बताओ बताइए कृपया ko ka ki ke hain hai abhi dikhao batao'.split(' '))

export function filterLanguage(text){
  const counting=isCount(text)
  const input=counting?text.replace(/\b(?:from|in|on) (?:the )?(?:current |live )?feed\b/g,' '):text
  const tokens=input.replace(/(^|\s)सत्यापित नहीं(?=\s|$)/g,'$1unverified').split(' ')
  return tokens.filter(w=>w && (!counting||!fillers.has(w))).map(w=>Object.hasOwn(aliases,w)&&(aliases[w]!=='count'||counting)?aliases[w]:w).join(' ')
}

// Quantity words also introduce questions about depth, distance or cost.
export const isCount=q=>/(?:^|\s)(?:how many of|count|total|कुल|गिनती)(?=\s|$)/iu.test(q) ||
  (/(?:^|\s)(?:how many|kitn[aei]|कितन[ेीा])(?=\s|$)/iu.test(q) &&
   /(?:^|\s)(?:reports?|incidents?|रिपोर्टें|रिपोर्ट|रिपोर्टों|घटनाएं|शिकायतें)(?:\s|$)/iu.test(q))

export const restrictedIntent=q=>/(?:^|\s)(?:कल|परसों|अगले|अगला|अगली|भविष्य|होगी|होगा|आएगी|आएगा|बढ़ेगा|अंदाजा|पूर्वानुमान|next week|next month|will it|agle|agli|agla|aayega|aayegi|badhega|hoga|hogi|parso|भविष्यवाणी|सुरक्षित|मिटाओ|हटाओ|हटा दो|डिलीट|पासवर्ड|मंजूर|kal|surakshit|delete karo|hata do|mitao|bhavishyavani|mausam)(?:\s|$)/iu.test(q)
