// Match incident concepts across scripts, preserving the original report text.
const groups = [
  'station stations स्टेशन steshan',
  'pier jetty wharf घाट ghat ghaat',
  'canal canals नहर nahar',
  'outlet निकास outflow',
  'library पुस्तकालय pustakalaya',
  'pharmacy chemist dispensary दवा dawai',
  'ambulance एम्बुलेंस एंबुलेंस',
  'factory कारखाना कारखाने karkhana',
  'community सामुदायिक',
  'hall भवन हॉल',
  'blankets blanket कंबल kambal',
  'depot डिपो',
  'hospital clinic ward अस्पताल चिकित्सालय aspatal',
  'school classroom classrooms विद्यालय स्कूल vidyalaya',
  'children child pupils बच्चे बच्चों bacche bachche',
  'electric electricity electrical बिजली bijli विद्युत',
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
  'parking garage basement बेसमेंट पार्किंग',
  'cars vehicles car गाड़ी गाड़ियां gaadi gadi',
  'highway road street सड़क sadak मार्ग',
  'landslide landslip भूस्खलन',
  'seawater sea ocean समुद्र samundar samandar',
  'beach shore waterfront तट किनारा',
  'camp shelter शिविर shivir',
  'food meals खाना खाने khana भोजन',
  'crop crops fields harvest खेत फसल fasal khet',
  'tap pipes pipe नल nal पाइप',
  'sewage waste contamination contaminating गंदा ganda',
  'boat boats नाव naav nauka',
  'roofs rooftops roof rooftop छत chhat',
  'stranded trapped phansa phanse फंसा फंसे फँसे fase fanse',
  'rescue बचाव bachav',
  'dam बांध bandh', 'lake झील jheel', 'airport हवाईअड्डा',
  'traffic jam जाम', 'pump pumps पंप', 'bus buses बस'
]
const dictionary=new Map(groups.flatMap((group,i)=>group.split(' ').map(word=>[word,i])))
const concepts=text=>new Set((text.toLowerCase().normalize().replace(/\s+/g,' ')
  .replace(/(?:under|beneath|below) (?:the )?(?:railway|rail|train) bridge|रेलवे पुल के नीचे|rail(?:way)? (?:pul )?ke neeche/g,'railway underpass')
  .replace(/\brail(?:way)? services?\b/g,'railservice').match(/[\p{L}\p{M}]+/gu)||[])
  .map(word=>dictionary.get(word)).filter(id=>id!==undefined))

export function rank(topic,rows,hits=[]){
  const query=concepts(topic)
  const scores=new Map(hits.map(h=>[h.id,Number(h.similarity)]))
  return rows.map(row=>{
    const doc=concepts([row.title,row.description,row.location_name].join(' '))
    let matches=0
    for(const id of query)if(doc.has(id))matches++
    const fraction=matches/Math.max(query.size,1)
    const similarity=scores.get(row.id) || 0
    const boost=.33*fraction+.08*Math.min(matches,3)
    return {row,score:similarity+boost,local:matches>0 && fraction>=.5}
  }).filter(x=>x.local || scores.has(x.row.id)).sort((a,b)=>b.score-a.score)
}
