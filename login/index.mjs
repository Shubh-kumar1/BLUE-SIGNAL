import {reports} from './reports.mjs'
import {neon} from '@neondatabase/serverless'
import {SignJWT,jwtVerify} from 'jose'
import {createPrivateKey,createPublicKey,scrypt,pbkdf2,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const origin='https://blue-signal.vercel.app'
const issuer='bluesignal-login-v1'
let db,signing
function sql(){
  if(!db){
    const url=new URL(process.env.DATABASE_URL)
    url.pathname='/bluesignal'
    db=neon(url.href)
  }
  return db
}
async function lookup(name){
  const rows=await sql().query('SELECT id,username,full_name,role,password FROM public.users WHERE username=$1 LIMIT 1',[name])
  return rows[0]
}
function key(){
  return signing??=createPrivateKey(process.env.LOGIN_KEY)
}
async function valid(password,hash){
  const [method,salt,digest]=hash.split('$')
  if(!salt || !digest)return false
  let derived
  if(method==='scrypt:32768:8:1'){
    derived=await promisify(scrypt)(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})
  }else if(/^pbkdf2:sha256:\d{5,7}$/.test(method)){
    derived=await promisify(pbkdf2)(password,salt,Number(method.split(':')[2]),32,'sha256')
  }else return false
  const expected=Buffer.from(digest,'hex')
  return derived.length===expected.length && timingSafeEqual(derived,expected)
}
function practice(name){
  for(const role of ['authority','citizen']){
    const prefix='PRACTICE_'+role.toUpperCase()
    if(process.env[prefix+'_NAME']===name)return {role,username:name,practice:true,password:process.env[prefix+'_HASH']}
  }
}
const attempts=new Map()
let busy=0
function limited(username){
  const now=Date.now()
  if(attempts.size>=500)for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k)
  if(!attempts.has(username) && attempts.size>=500)return true
  const recent=attempts.get(username)
  if(!recent || recent.until<=now)attempts.set(username,{count:0,until:now+60000})
  return ++attempts.get(username).count>12
}
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type',
  'Access-Control-Allow-Methods':'POST,GET,OPTIONS','Access-Control-Max-Age':'600','Cache-Control':'no-store'}
const reply=(body,status=200)=>Response.json(body,{status,headers})
const invalid=()=>reply({error:'Invalid credentials'},401)

export async function handle(req,find=lookup){
  const path=new URL(req.url).pathname
  const client=req.headers.get('origin')
  if(client && client!==origin)return reply({},403)
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
  if(path==='/healthz' && req.method==='GET'){
    try{await sql().query('SELECT id FROM public.users LIMIT 0',[]);return reply({ready:true})}
    catch{return reply({ready:false},503)}
  }
  if(path==='/api/auth/practice' && req.method==='GET'){
    try{
      const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
      const {payload}=await jwtVerify(token,createPublicKey(key()),{issuer,audience:'practice',algorithms:['EdDSA'],requiredClaims:['exp','practice']})
      if(!['citizen','authority'].includes(payload.practice))return invalid()
      return reply({role:payload.practice,expires:payload.exp})
    }catch{return invalid()}
  }
  if(['/api/auth/citizen/posts','/api/auth/authority/hotspots','/api/posts'].includes(path)||path.startsWith('/api/auth/authority/hotspots/')||path.startsWith('/api/posts/')){
    try{return await reports(req,path,{sql,key,issuer,reply,headers})}
    catch(error){console.error('Report request failed',error.code||error.name);return reply({},503)}
  }
  if(path!=='/api/auth/login' || req.method!=='POST')return reply({},404)
  if(!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length'))>8192)return reply({},400)
  let body
  try{body=await req.json()}catch{return reply({},400)}
  if(typeof body?.username!=='string'||typeof body?.password!=='string')return reply({},400)
  const name=body.username.trim()
  if(!name || name.length>64 || !body.password || body.password.length>1024)return invalid()
  if(busy>=4 || limited(name))return reply({error:'Please wait a minute before trying again.'},429)
  busy++
  try{
    const account=practice(name) || await find(name)
    // Older credentials must use the existing backend's upgrade path.
    if(account && !/^(scrypt:32768:8:1|pbkdf2:sha256:\d{5,7})\$/.test(account.password))return reply({},503)
    const ok=await valid(body.password,account?.password || process.env.PRACTICE_CITIZEN_HASH)
    if(!account || !ok)return invalid()
    attempts.delete(name)
    const {password,...user}=account
    const expires=Math.floor(Date.now()/1000)+(user.practice?8:24)*3600
    const claims=user.practice?{practice:user.role}:{username:name,role:user.role,sub:String(user.id)}
    const token=await new SignJWT(claims).setProtectedHeader({alg:'EdDSA',typ:'JWT'}).setIssuer(issuer)
      .setAudience(user.practice?'practice':'bluesignal-api').setIssuedAt().setExpirationTime(expires).sign(key())
    return reply({token,user,expires})
  }catch{return reply({error:'Login temporarily unavailable'},503)}
  finally{busy--}
}
export default {fetch:request=>handle(request)}
