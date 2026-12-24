// Match incident concepts across scripts, preserving the original report text.
const groups = [
  'playground playgrounds खेलमैदान',
  'fence fences fencing बाड़ बाड़ें',
  'family families परिवार परिवारों parivar parivaar',
  'volunteer volunteers स्वयंसेवक स्वयंसेवकों',
  'lift lifts elevator elevators लिफ्ट',
  'nurse nurses नर्स नर्सें नर्सों',
  'motorcycle motorcycles motorbike motorbikes bike bikes मोटरसाइकिल मोटरसाइकिलें बाइक',
  'fort fortress किला किले kila kile',
  'courthouse court अदालत न्यायालय adalat',
  'floor floors मंजिल मंज़िल manzil',
  'passenger passengers यात्री यात्रियों yatri yatriyon',

  'shed sheds शेड शेडों shedon',
  'tanker tankers टैंकर',
  'truck trucks lorry ट्रक',
  'carpark garage parking basement बेसमेंट पार्किंग तहखाने तहखाना',
  'blackout outage बिजलीघर',
  'drinking potable पेयजल',
  'wheelchair wheelchairs व्हीलचेयर',
  'mosque masjid मस्जिद',
  'temple mandir मंदिर',
  'church गिरजाघर चर्च',
  'mall मॉल',
  'college university कॉलेज विश्वविद्यालय',
  'kitchen रसोई rasoi',
  'fish मछली machhli',
  'port harbour harbor बंदरगाह',
  'wall दीवार deewar diwar',
  'stairs staircase सीढ़ी सीढ़ियां सीढ़ियों सीढियां',
  'path footpath pavement फुटपाथ',
  'vehicle vehicles car cars गाड़ी गाड़ियां gaadi gadi',
  'mud muddy कीचड़ kichad keechad',
  'maternity प्रसूति मातृत्व prasuti',
  'stadium स्टेडियम',
  'metro मेट्रो',
  'platform प्लेटफार्म प्लेटफॉर्म',
  'garden orchard gardens बाग बागीचा बगीचा बगीचे बागीचे bagicha bagiche bageecha',
  'bakery बेकरी',
  'gate gateway गेट फाटक',
  'tent tents तंबू तम्बू तंबूओं tambu',
  'relief राहत rahat',
  'supply supplies आपूर्ति ration राशन',
  'medicine medicines medication दवाई दवाइयां dawa dava',
  'marketplace मंडई',
  'warehouse godown गोदाम godam',
  'building buildings इमारत इमारतों',
  'bridgeway flyover फ्लाईओवर',
  'tree trees पेड़ ped',
  'firefighters firefighter दमकल',
  'station stations स्टेशन steshan',
  'pier jetty wharf घाट ghat ghaat',
  'canal canals नहर nahar',
  'outlet निकास outflow',
  'library पुस्तकालय pustakalaya',
  'pharmacy chemist dispensary दवा dawai',
  'ambulance ambulances एम्बुलेंसें एम्बुलेंस एंबुलेंस',
  'factory कारखाना कारखाने karkhana',
  'community सामुदायिक',
  'hall भवन हॉल',
  'blankets blanket कंबल kambal',
  'depot डिपो',
  'hospital clinic क्लिनिक ward अस्पताल चिकित्सालय aspatal',
  'school classroom classrooms विद्यालय स्कूल vidyalaya',
  'children child pupils बच्चे बच्चों bacche bachche',
  'electric electricity electrical power बिजली bijli विद्युत',
  'wire wires cable तार taar tar',
  'river नदी nadi दरिया',
  'home homes houses house घर घरों ghar मकान',
  'drain drains drainage sewer नाला नाली नालियां नालियाँ नाले naali nala nali',
  'market bazaar बाजार बाज़ार bazar mandi मंडी',
  'underpass subway tunnel सुरंग अंडरपास',
  'railway rail रेलवे',
  'trains train ट्रेन ट्रेनें railservice',
  'track tracks पटरी पटरियां patri',
  'bridge crossing पुल pul',
  'reopened open खुला खुल khul',
  'highway road street सड़क sadak मार्ग',
  'landslide landslip भूस्खलन',
  'seawater sea ocean समुद्र samundar samandar',
  'hotel hotels होटल', 'entrance entrances gate प्रवेश', 'cinema सिनेमाघर',
  'beach shore waterfront तट किनारा',
  'camp shelter शिविर shivir',
  'food meals खाना खाने khana भोजन',
  'crop crops field fields farmland harvest खेत फसल fasal khet',
  'tap pipes pipe नल nal पाइप',
  'sewage waste contamination contaminating गंदा ganda',
  'boat boats ferry ferries फेरी नाव naav nauka',
  'roofs rooftops roof rooftop छत chhat',
  'stranded trapped phansa phanse फंसा फंसे फँसे fase fanse',
  'rescue rescued rescuing बचाव bachav',
  'dam बांध bandh', 'lake झील jheel', 'airport हवाईअड्डा',
  'traffic jam जाम', 'pump pumps पंप', 'bus buses बस'
]
const dictionary=new Map(groups.flatMap((group,i)=>group.split(' ').map(word=>[word,i])))
const concepts=text=>new Set((text.toLowerCase().normalize().replace(/\s+/g,' ')
  .replace(/खेल\s+मैदान|\b(?:play|sports)\s+grounds?\b|\b(?:khel ka|khel) maidaa?n\b/gu,'playground')
  .replace(/(?:under|beneath|below) (?:the )?(?:railway|rail|train) bridge|रेलवे पुल के नीचे|rail(?:way)? (?:(?:pul|bridge) )?ke (?:neeche|niche)/g,'railway underpass')
  .replace(/\brail(?:way)? services?\b/g,'railservice').match(/[\p{L}\p{M}]+/gu)||[])
  .map(word=>dictionary.get(word)).filter(id=>id!==undefined))

const words = s => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []

// Compute BM25 over the authorized, filtered snapshot only.
export function rank(topic,rows,hits=[]){
  if(!rows.length)return []
  const query=concepts(topic)
  const phrase=words(topic).join(' ')
  const keys=[...new Set(words(topic))]
  const scores=new Map(hits.filter(h=>Number.isFinite(Number(h.similarity)) && Math.abs(h.similarity)<=1)
    .map(h=>[h.id,Number(h.similarity)]))
  const df=new Map()
  const docs=rows.map(row=>{
    const fields=[row.title,row.description,row.location_name].filter(Boolean)
    const tokens=words(fields.join(' '))
    const tf=new Map()
    for(const t of tokens)tf.set(t,(tf.get(t)||0)+1)
    for(const key of keys)if(tf.has(key))df.set(key,(df.get(key)||0)+1)
    return {row,fields,tf,length:tokens.length}
  })
  const avg=docs.reduce((n,d)=>n+d.length,0)/docs.length || 1
  return docs.map(({row,fields,tf,length})=>{
    const doc=concepts(fields.join(' '))
    let matches=0, bm25=0
    for(const id of query)if(doc.has(id))matches++
    for(const key of keys){
      const n=tf.get(key)
      if(n)bm25+=Math.log((rows.length+1)/(df.get(key)+.5))*n*2.2/(n+1.2*(.25+.75*length/avg))
    }
    const fraction=matches/Math.max(query.size,1)
    const exact=keys.length>=2 && fields.some(f=>(' '+words(f).join(' ')+' ').includes(' '+phrase+' '))
    const local=exact || (matches>0 && fraction>=.5)
    const score=(scores.get(row.id)||0)+.33*fraction+.08*Math.min(matches,3)
      +(scores.size ? .16*bm25/(1+bm25) : 0)+(exact ? .42 : 0)
    return {row,score,local}
  }).filter(x=>x.local || scores.has(x.row.id)).sort((a,b)=>b.score-a.score)
}
