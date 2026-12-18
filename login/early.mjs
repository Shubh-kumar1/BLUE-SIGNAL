import {review} from '../frontend/src/utils/textReview.js'

// Compact nearest-neighbour classifier over synthetic examples. No user data
// or production API calls. Abstain unless a similar example supports a flag.
const examples=[
  ['Water is rising in the street','Flood water entered our apartment','The crossing is under water',
   'The road has flooded','Vehicles stuck in deep water','River overflowed its banks',
   'Waterlogging at junction','Lane submerged in floodwater','Underpass flooded after rain',
   'पानी बढ़ रहा है','बाढ़ का पानी अंदर घुसा','गली में पानी भर गया','दुकान डूब गई','रास्ता जलमग्न',
   'sadak pe pani bhar gaya','ghar me paani aa gaya','baadh aa gayi','road doob gayi'],
  ['Drain blocked by litter','It is raining hard','Will there be a flood','Rain expected tomorrow',
   'Weather warning only','पानी भर सकता है','नाली जाम','baarish ho rahi hai','naala band hai'],
  ['No flooding here','Flood water has receded','Road is dry','Drinking water supply',
   'Fake flood news','No waterlogging','पानी नहीं है','कोई बाढ़ नहीं','pani nahi hai','road dry hai']
]
function grams(s){
  const t=' '+s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}]+/gu,' ').trim()+' '
  return new Set(Array.from({length:t.length-2},(_,i)=>t.slice(i,i+3)))
}
const index=examples.flatMap((group,label)=>group.map(s=>({label,features:grams(s)})))
export function earlyFlood(description){
  const text=description.slice(0,1500)
  const query=grams(text)
  if(!query.size)return false
  const scores=[0,0,0]
  for(const {features,label} of index){
    let overlap=0
    for(const gram of features)if(query.has(gram))overlap++
    scores[label]=Math.max(scores[label],overlap/Math.sqrt(query.size*features.size))
  }
  const cues=review(text,[0,0,0])
  return scores[0]>=0.30 && scores[0]>Math.max(scores[1],scores[2])+0.04 &&
    !cues[1] && cues[2]!==0.60
}
