import axios from 'axios'
import { API_BASE_URL } from './api'
import { AUTH_REQUEST_TIMEOUT_MS } from '../utils/auth'

// Limit credentials to the production host pair. Local and preview builds
// retain their configured backend rather than using a production function.
const fast = import.meta.env.PROD && location.origin==='https://blue-signal.vercel.app' &&
  API_BASE_URL==='https://bluesignal-postgres-api.onrender.com'
export const loginHost=fast?'https://br-mute-rice-bi5z1hxx-bslogin.compute.c-5.ap-southeast-1.aws.neon.tech':API_BASE_URL

export function prepareLogin(){
  fetch(loginHost+'/healthz',{cache:'no-store',credentials:'omit'}).catch(()=>{})
}

let lastWake = -Infinity
export function prepareReports(){
  if (!fast || !navigator.onLine || performance.now()-lastWake < 14*60*1000) return
  lastWake = performance.now()
  fetch(API_BASE_URL+'/healthz',{cache:'no-store',credentials:'omit'}).catch(()=>{})
}

export async function signIn({username,password}){
  const path='/api/auth/login'
  if(fast){
    try{
      const response=await axios.post(loginHost+path,{username,password},{timeout:8000})
      if(!response.data.user?.practice){
        // Start waking report services; a sleeping API cannot block navigation.
        prepareReports()
      }
      return response
    }catch(error){
      // Never route rejected credentials or throttled attempts around a denial.
      if(error.response && error.response.status<500)throw error
    }
  }
  return axios.post(API_BASE_URL+path,{username,password},{timeout:AUTH_REQUEST_TIMEOUT_MS})
}

export async function validatePractice(token,signal){
  const path='/api/auth/practice'
  const options={headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'}
  if(fast){
    try{
      const response=await fetch(loginHost+path,{...options,signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])})
      // Pre-migration sessions can still be checked by their original issuer.
      if(response.status!==401 && response.status<500)return response
    }catch(error){if(signal.aborted)throw error}
  }
  return fetch(API_BASE_URL+path,{...options,signal})
}
