import {grounded} from '../frontend/src/utils/copilot.js'

// Each source is also a positive control. Mutations deliberately change a fact.
const probes=[
  ['en','Rescuers helped twelve people at school','Rescuers helped people at school'],
  ['en','Floodwater entered homes near the school','Floodwater entered homes in the school'],
  ['en','The river rose 3.5 metres','The river rose 35 metres'],
  ['en','Water entered a shop in Delhi','Water entered a shop in Mumbai'],
  ['en','Workers rescued residents at school','Residents rescued workers at school'],
  ['en','The bridge is partially flooded','The bridge is flooded'],
  ['hi','गाँव में चार घर डूब गए','गाँव में घर डूब गए'],
  ['hi','पानी स्कूल के पास है','पानी स्कूल के अंदर है'],
  ['hi','पानी का स्तर ३ मीटर बढ़ा','पानी का स्तर मीटर बढ़ा'],
  ['hi','पुल पर पानी भरा है','पुल पर पानी नहीं भरा है'],
  ['hi','दिल्ली में सड़क पर पानी है','मुंबई में सड़क पर पानी है'],
  ['hi','बाजार में दुकानें डूब गईं','बाजार में दुकानें डूब गईं। भागो'],
  ['mixed','School me teen bachche fase hain','School me bachche fase hain'],
  ['mixed','Station par 2 gaadiyan doobi','Station par 5 gaadiyan doobi'],
  ['mixed','Mandir ke paas paani hai','Mandir ke andar paani hai'],
  ['mixed','Ghar me paani ghusa hai','Ghar me paani nahi ghusa hai'],
  ['mixed','Dadar me pul band hai','Pune me pul band hai'],
  ['mixed','Baarish se road band hai','Baarish se road band hai #88']
]
export const checks=probes.map(([lang,text,claim])=>({
  lang,claim,accepted:grounded(text,{text}),blocked:!grounded(claim,{text})
}))
