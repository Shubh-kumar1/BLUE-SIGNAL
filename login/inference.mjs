import { SignJWT } from 'jose'

const worker='https://br-mute-rice-bi5z1hxx-bsinfer.compute.c-5.ap-southeast-1.aws.neon.tech/run'

// Only the holder of the initial lease may complete the fast path. If it
// expires, PostgreSQL makes the report available to the existing worker.
export async function dispatch(id,key,issuer,db,wake,send=fetch){
  async function invoke(url,audience){
    const token=await new SignJWT({report_id:id}).setProtectedHeader({alg:'EdDSA'})
      .setAudience(audience).setIssuer(issuer).setIssuedAt()
      .setExpirationTime('2m').sign(key)
    const response=await send(url,{method:'POST',headers:{Authorization:'Bearer '+token},
      redirect:'error',signal:AbortSignal.timeout(45000)})
    if(!response.ok || (await response.json()).completed!==true)throw Error('Worker failed')
  }
  try {
    await Promise.all([invoke(worker,'bluesignal-inference'),
      invoke(worker.replace('-bsinfer.', '-bsindex.'),'bluesignal-index')])
    return
  } catch {}
  const result=await db.query("UPDATE ai_jobs SET status='queued',locked_at=NULL,updated_at=now() WHERE report_id=$1 AND status='processing' AND attempts=0 RETURNING id",[id])
  if(result.length)await wake(id,key,issuer)
}

export async function duplicates(db,id){
  const [row]=await db.query(`SELECT r.latitude,r.longitude,v.report_id
    FROM reports r LEFT JOIN report_vectors v ON v.report_id=r.id WHERE r.id=$1`,[id])
  if(!row?.report_id)return {state:'not indexed',matches:[]}
  if(row.latitude==null || row.longitude==null)return {state:'missing location',matches:[]}
  const matches=await db.query(`WITH candidates AS (
    SELECT b.id,1-(src.embedding <=> dst.embedding) similarity,
      abs(extract(epoch FROM b.created_at-a.created_at))/60 elapsed,
      12742000*asin(sqrt(least(1,power(sin(radians(b.latitude-a.latitude)/2),2)
       +cos(radians(a.latitude))*cos(radians(b.latitude))*power(sin(radians(b.longitude-a.longitude)/2),2)))) distance
    FROM reports a JOIN report_vectors src ON src.report_id=a.id
    JOIN reports b ON b.id<>a.id AND b.latitude BETWEEN a.latitude-.003 AND a.latitude+.003
      AND b.longitude IS NOT NULL AND b.created_at BETWEEN a.created_at-interval '2 hours' AND a.created_at+interval '2 hours'
    JOIN report_vectors dst ON dst.report_id=b.id AND src.model=dst.model WHERE a.id=$1)
    SELECT id,similarity,round(distance)::int metres,round(elapsed)::int minutes
    FROM candidates WHERE similarity>=.45 AND distance<=300 ORDER BY similarity DESC LIMIT 5`,[id])
  return {state:'ready',matches}
}
