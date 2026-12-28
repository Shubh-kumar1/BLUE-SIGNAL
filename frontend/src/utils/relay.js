// One receiver key per in-person exchange. Never export either private key.
const curve = { name: 'ECDH', namedCurve: 'P-256' }
const encoder = new TextEncoder()
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const pair = () => crypto.subtle.generateKey(curve, false, ['deriveKey'])
const raw = key => crypto.subtle.exportKey('raw', key.publicKey)
async function keyFor(local, bytes, usage) {
  if (bytes.length !== 65 || bytes[0] !== 4) throw Error('Invalid public key')
  const peer = await crypto.subtle.importKey('raw', bytes, curve, false, [])
  return crypto.subtle.deriveKey({name:'ECDH', public:peer}, local.privateKey,
    {name:'AES-GCM',length:256}, false, [usage])
}
const prefix = demo => demo ? 'BS22-D' : 'BS22-R'
const aad = demo => encoder.encode(prefix(demo))
export async function receiver(demo) {
  const local = await pair()
  const code = prefix(demo) + ':' + b64(await raw(local))
  let consumed = false
  return {code, async open(text) {
    if (consumed || text.length > 2000 || !text.startsWith(prefix(demo)+'!')) throw Error('Wrong session')
    const data = decode(text.slice(7))
    const key = await keyFor(local, data.slice(0,65), 'decrypt')
    const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:data.slice(65,77),
      additionalData:aad(demo)}, key, data.slice(77))
    const item = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain))
    if (consumed) throw Error('Already opened')
    const result = relayFields(item)
    consumed = true
    return result
  }}
}
export function relayFields({id,time,lat,lon,title,body,place}) {
  if (!Number.isSafeInteger(time) || time<Date.now()-86400000 || time>Date.now()+300000 ||
      !Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lon) || Math.abs(lon)>180 ||
      typeof id!=='string' || !/^[a-f0-9]{12}$/.test(id) ||
      [title,body,place].some(x=>typeof x!=='string' || !x.trim() || /[\u0000\u202a-\u202e\u2066-\u2069]/u.test(x)) ||
      title.length>100 || place.length>160 || body.length>2000) throw Error('Invalid or expired')
  return { title:'QR relay · '+title, latitude:lat.toFixed(6), longitude:lon.toFixed(6),
    location_name:place, description:'[Relayed copy '+id+' · saved '+new Date(time).toISOString()+'] '+body }
}
export async function seal(item, code, demo) {
  if (!code.startsWith(prefix(demo)+':') || code.length!==95) throw Error('Wrong pairing')
  const f=item.fields
  const payload = {id:item.id.replaceAll('-','').slice(0,12),time:item.time,lat:Number(f.latitude),
    lon:Number(f.longitude),title:f.title,body:f.description,place:f.location_name}
  relayFields(payload)
  const bytes=encoder.encode(JSON.stringify(payload))
  if (bytes.length>1000) throw Error('Too long')
  const local=await pair()
  const key=await keyFor(local,decode(code.slice(7)),'encrypt')
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(demo)},key,bytes)
  return prefix(demo)+'!'+b64([...new Uint8Array(await raw(local)),...iv,...new Uint8Array(ciphertext)])
}
