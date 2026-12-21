import {dispatch,duplicates} from './inference.mjs'
import {earlyFlood} from './early.mjs'
import {waitUntil} from '@neon/functions'
import {SignJWT,jwtVerify} from 'jose'
import {createPublicKey} from 'node:crypto'
import {review} from '../frontend/src/utils/textReview.js'

const mine='/api/auth/citizen/posts'
const map='/api/auth/authority/hotspots'
const snapshot='SELECT p.id,p.user_id,p.title,p.description,p.media_url,p.latitude,p.longitude,p.location_name,p.status,p.created_at,u.username'
const hotspots='SELECT r.id,r.post_id,p.title,p.media_url,r.verified,r.verified_at,r.browser_analysis,j.status analysis_status,r.verified_by IS NULL can_verify,r.created_at,p.description,r.urgency_level,r.flood_type,r.ai_summary,r.image_classification,r.latitude,r.longitude,r.location_name,p.status FROM reports r JOIN posts p ON p.id=r.post_id LEFT JOIN ai_jobs j ON j.report_id=r.id ORDER BY r.created_at DESC'

export function preview(raw,description=raw){
  const rescue=/\b(trapped|stranded|drowning|rescue|sos|marooned|bachao|phanse|fase|fas[ae] hue)\b|फंस|फँस|बचाओ|डूब रहे|बचाव/i.test(raw)
  const flood=review(raw.slice(0,1500),[0,0,0])[0]>0
  const match=earlyFlood(description)
  if(!rescue && !flood && !match)return null
  return {version:1,priority:rescue?'First':'Soon',check:'pending',duplicates:[],
    preliminary:match?'Possible flooding · early text match':'',
    reasons:[rescue?'Possible rescue request':'Possible flooding',match?'Early text match · full analysis pending':'Preliminary text rules · full analysis pending']}
}

async function signal(report_id,key,issuer){
  const token=await new SignJWT({report_id}).setProtectedHeader({alg:'EdDSA'}).setIssuer(issuer)
    .setAudience('bluesignal-ingest').setIssuedAt().setExpirationTime('5m').sign(key)
  await deliver(token)
}

// Render can return HTML during spin-up. A signed event is idempotent, so
// retry only this pending delivery, bounded by the original token lifetime.
export async function deliver(token, send=fetch, sleep=ms=>new Promise(r=>setTimeout(r,ms))){
  const end=Date.now()+250000
  for(const delay of [0,2000,4000,8000,16000,30000,45000,60000,60000]){
    if(Date.now()+delay>=end)break
    if(delay)await sleep(delay)
    try{
      const r=await send('https://bluesignal-postgres-api.onrender.com/api/ingest/ready',{
        method:'POST',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(Math.max(1,Math.min(45000,end-Date.now())))})
      if(r.ok && (await r.json()).accepted===true)return true
      if([401,403,404].includes(r.status))break
    }catch{}
  }
  console.error('Worker wake failed; job remains in PostgreSQL')
}

// Serialize retries of the same outbox entry. All writes share a transaction.
const insert=`WITH prior AS (
  SELECT post_id,id report_id FROM reports WHERE user_id=$1 AND browser_analysis->>'submission_id'=$9 LIMIT 1
), ids AS (
  SELECT nextval(pg_get_serial_sequence('posts','id')) id WHERE NOT EXISTS (SELECT FROM prior)
), p AS (
  INSERT INTO posts(id,user_id,title,description,latitude,longitude,location_name,status,media_url)
  SELECT id,$1,$2,$3,$4,$5,$6,'pending_review',CASE WHEN $7::text IS NOT NULL THEN '/api/posts/'||id||'/photo' END
  FROM ids RETURNING *
), r AS (
  INSERT INTO reports(post_id,user_id,latitude,longitude,location_name,browser_analysis,verified)
  SELECT id,user_id,latitude,longitude,location_name,$8::json,false FROM p RETURNING id,post_id
), photo AS (
  INSERT INTO report_photos(post_id,content,content_type)
  SELECT id,decode($7,'base64'),'image/jpeg' FROM p WHERE $7 IS NOT NULL
), job AS (INSERT INTO ai_jobs(report_id,status,locked_at,attempts) SELECT id,'processing',now(),0 FROM r)
SELECT post_id,id report_id,true fresh FROM r UNION ALL SELECT post_id,report_id,false FROM prior`

export async function reports(req,path,{sql,key,issuer,reply,headers}){
  let user
  try{
    const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    const {payload}=await jwtVerify(token,createPublicKey(key()),{issuer,audience:'bluesignal-api',
      algorithms:['EdDSA'],requiredClaims:['exp','iat','sub','username','role']})
    user=payload
  }catch{return reply({},401)}
  const db=sql()
  const [account]=await db.query('SELECT id FROM users WHERE id=$1 AND username=$2 AND role=$3',[user.sub,user.username,user.role])
  if(!account || (path===mine && user.role!=='citizen') || (path.startsWith(map) && user.role!=='authority'))return reply({},403)
  if(req.method==='GET'){
    const match=path.match(/^\/api\/auth\/authority\/hotspots\/(\d+)\/duplicates$/)
    if(match)return reply(await duplicates(db,match[1]))
    if(path===map)return reply({hotspots:await db.query(hotspots,[])})
    if(path===mine)return reply({posts:await db.query(snapshot+' FROM posts p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 ORDER BY p.created_at DESC',[account.id])})
    if(path==='/api/posts')return reply({posts:await db.query(snapshot+",u.authenticity_score,count(*) filter(where v.vote_type='up')::int upvotes,count(*) filter(where v.vote_type='down')::int downvotes FROM posts p JOIN users u ON u.id=p.user_id LEFT JOIN votes v ON v.post_id=p.id GROUP BY p.id,u.id ORDER BY p.created_at DESC",[])})
    const photo=path.match(/^\/api\/posts\/(\d+)\/photo$/)
    if(photo){
      const [row]=await db.query("SELECT content_type,encode(content,'base64') bytes FROM report_photos WHERE post_id=$1",[photo[1]])
      if(row)return new Response(Buffer.from(row.bytes,'base64'),{headers:{...headers,'Content-Type':row.content_type,'X-Content-Type-Options':'nosniff'}})
    }
  }
  if(path!==mine || req.method!=='POST')return reply({},404)
  if(Number(req.headers.get('content-length'))>4500000)return reply({},413)
  const form=await req.formData()
  const field=k=>typeof form.get(k)==='string'?form.get(k).trim():''
  const title=field('title')||'Flood Report',desc=field('description'),place=field('location_name')
  const lat=Number(field('latitude')),lon=Number(field('longitude')),id=field('submission_id')
  if(!/^[a-f0-9-]{36}$/.test(id)||title.length>256||desc.length>10000||place.length>256||
    !field('latitude')||!field('longitude')||!(Math.abs(lat)<=90 && Math.abs(lon)<=180))return reply({},422)
  const image=form.get('image')
  if(image && (image.type!=='image/jpeg'||image.size>4000000))return reply({},413)
  const bytes=image?Buffer.from(await image.arrayBuffer()):null
  if(bytes && bytes.toString('hex',0,3)!=='ffd8ff')return reply({},400)
  const analysis={submission_id:id,triage:preview(title+'. '+desc,desc)}
  const [,rows]=await db.transaction([
    db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[account.id+':'+id]),
    db.query(insert,[account.id,title,desc,lat,lon,place,bytes?.toString('base64')??null,JSON.stringify(analysis),id])
  ])
  const result=rows[0]
  if(result.fresh){
    // Notification and SSE delivery can wake Render independently of AI.
    waitUntil(Promise.allSettled([signal(result.report_id,key(),issuer),
      dispatch(result.report_id,key(),issuer,db,signal)]))
  }
  return reply(result,202)
}
