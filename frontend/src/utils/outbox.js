import { reportRead, submit } from '../api/reports'
import { API_BASE_URL } from '../api/api'

export const endpoint = API_BASE_URL + '/api/auth/citizen/posts'
export function owner() {
  if (location.pathname.startsWith('/demo/')) return 'demo'
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  if (!localStorage.getItem('token') || user?.role !== 'citizen') return null
  return user.username ? JSON.stringify([API_BASE_URL, user.id, user.username]) : null
}

let database
async function store(mode, action) {
  database ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('blue-signal-outbox', 1)
    request.onupgradeneeded = () => {
      const reports = request.result.createObjectStore('reports', { keyPath: 'id' })
      reports.createIndex('owner', 'owner')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const db = await database
  return new Promise((resolve, reject) => {
    const tx = db.transaction('reports', mode)
    const request = action(tx.objectStore('reports'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

export const list = account => store('readonly', s => s.index('owner').getAll(account))
const worker = typeof window === 'undefined'
export const syncTag = 'blue-signal-reports'
// This record has no owner index key, so it never appears in any report list.
const sessionId = 'sync-session'
const readSession = () => store('readonly', s => s.get(sessionId))
let generation = 0
export async function clearBackground() {
  generation++
  // Browsers without offline storage must still be able to sign in and out.
  if (!worker && !localStorage.getItem(sessionId)) return
  await store('readwrite', s => s.delete(sessionId))
  if (!worker) localStorage.removeItem(sessionId)
}

async function schedule(account) {
  if (!account || account === 'demo' || !navigator.locks || !('SyncManager' in window)) return
  const current = generation
  try {
    const registration = await Promise.race([
      navigator.serviceWorker.ready, new Promise(resolve => setTimeout(resolve, 2000))
    ])
    if (!registration?.sync || current !== generation || account !== owner()) return
    localStorage.setItem(sessionId, 'pending')
    const token = localStorage.getItem('token')
    await store('readwrite', s => s.put({ id: sessionId, account, token, endpoint }))
    await registration.sync.register(syncTag)
    if (current === generation) window.dispatchEvent(new Event('background-queued'))
  } catch {
    // Browser policy may disable sync. The foreground outbox remains available.
    await clearBackground().catch(() => {})
  }
}

async function broadcast(delivered) {
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    client.postMessage({ type: syncTag, delivered })
  }
}

function notify() {
  if (worker) return broadcast()
  window.dispatchEvent(new Event('outbox'))
  try { localStorage.setItem('outbox-change', crypto.randomUUID()) } catch {}
}
async function put(item) {
  await store('readwrite', s => s.put(item))
  notify()
}
async function remove(id) {
  await store('readwrite', s => s.delete(id))
  notify()
}
export const clips = account => list('clip:'+account)
export const updateClip = put
export async function dropClip(id, account) {
  const item = await store('readonly', s=>s.get(id))
  if (owner()===account && item?.owner==='clip:'+account) await remove(id)
}
export async function save(account, fields, image, video=null, audio=null) {
  if (!account || account !== owner()) throw new Error('Session changed')
  const item = { id: crypto.randomUUID(), owner: account, fields, image, time: Date.now(), state: 'pending' }
  if ((video || audio) && account!=='demo') {
    item.video=video
    item.audio=audio
    item.deferredPhoto=image
    item.image=null
    const tag=[image&&'P',video&&'V',audio&&'A'].filter(Boolean).join('')
    item.fields={...fields,title:'Media '+tag+' · '+fields.title+' · '+item.id.slice(0,8)}
  }
  await put(item)
  if (!navigator.onLine) await exclusive(() => schedule(account))
  if (navigator.onLine) sync()
  return item.id
}

// Hold a single lock across tabs, including while deciding whether a retry is safe.
let chain = Promise.resolve()
function exclusive(action) {
  if (navigator.locks) return navigator.locks.request('blue-signal-upload', action)
  chain = chain.catch(() => {}).then(action)
  return chain
}
export function discard(id) {
  return exclusive(async () => {
    const item = await store('readonly', s => s.get(id))
    if (item && item.owner === owner()) {
      await remove(id)
      if (item.owner !== 'demo' && !(await list(item.owner)).length) await clearBackground()
    }
  })
}

async function confirmDelivery(item, reportId, postId) {
  const {id}=item
  if(item.video || item.audio) {
    await store('readwrite', reports=>{
      const request=reports.delete(id)
      for(const [kind,source] of Object.entries({photo:item.deferredPhoto,audio:item.audio,video:item.video})){
        if(source)reports.put({id:crypto.randomUUID(),kind,owner:'clip:'+item.owner,time:item.time,
          source,reportId,postId,label:kind+' · '+item.fields.title,status:'Waiting for transfer'})
      }
      return request
    })
    notify()
  } else await remove(id)
  if (worker) return broadcast(id)
  window.dispatchEvent(new CustomEvent('report-delivered', { detail: id }))
}

async function send(item, token) {
  if (item.owner === 'demo') {
    await put({ ...item, state: 'practice' })
    return
  }
  const options = { headers: { Authorization: 'Bearer ' + token }, timeout: 90000 }
  // Legacy uploads may have no idempotency key. Reconcile interrupted uploads before retrying.
  if (item.attempted) {
    const { data } = await reportRead(endpoint, options)
    const f = item.fields
    const exists = data.posts.find(p => p.title === f.title && p.description === f.description &&
      p.location_name === f.location_name && Math.abs(p.latitude - f.latitude) < 0.00001 &&
      Math.abs(p.longitude - f.longitude) < 0.00001 && Date.parse(p.created_at) >= item.time - 60000)
    if (exists) return confirmDelivery(item,null,exists.id)
  }
  if (worker) {
    if ((await readSession())?.token !== token) return
  } else if (owner() !== item.owner || !navigator.onLine) return
  await put({ ...item, attempted: true, state: 'pending' })
  const body = new FormData()
  for (const [key, value] of Object.entries(item.fields)) body.append(key, value)
  if (item.image) body.append('image', item.image, 'flood.jpg')
  body.append("submission_id", item.id)
  const response = await submit(endpoint, body, options)
  if (!response.data?.post_id && !response.data?.message) throw new Error('Unconfirmed')
  await confirmDelivery(item,response.data.report_id,response.data.post_id)
}

async function drain(account, token, manual) {
  const items = await list(account)
  for (const item of items.sort((a,b) => a.time - b.time)) {
    if (!worker && (!navigator.onLine || account !== owner())) return
    if (item.state === 'practice' || (item.state === 'blocked' && !manual)) continue
    try {
      await send(item, token)
    } catch (error) {
      const status = error.response?.status
      if (status === 401 || status === 403) {
        await put({ ...item, state: 'login' })
        await clearBackground()
        return
      }
      if (status >= 400 && status < 500 && ![408,429].includes(status)) {
        await put({ ...item, state: 'blocked' })
        continue
      }
      if (worker) throw error
      await schedule(account)
      return
    }
  }
  if (account !== 'demo' && (await readSession())?.account === account) await clearBackground()
}

export function runBackground() {
  return exclusive(async () => {
    const session = await readSession()
    if (!session || session.endpoint !== endpoint || session.account === 'demo') return
    await drain(session.account, session.token, false)
  })
}

export function sync(manual = false) {
  return exclusive(async () => {
    const account = owner()
    if (!account) return
    if (!navigator.onLine) {
      if ((await list(account)).some(item => item.state === 'pending')) await schedule(account)
      return
    }
    await drain(account, localStorage.getItem('token'), manual)
  }).catch(() => window.dispatchEvent(new Event('outbox-error')))
}

export function watchOutbox() {
  navigator.serviceWorker?.addEventListener('message', ({ data }) => {
    if (data?.type !== syncTag) return
    window.dispatchEvent(new Event('outbox'))
    if (data.delivered) window.dispatchEvent(new CustomEvent('report-delivered', { detail: data.delivered }))
  })
  const retry = () => sync()
  window.addEventListener('storage', event => {
    if (location.pathname.startsWith('/demo/')) return
    if (event.key === 'user' || event.key === 'token' || event.key === null) location.reload()
  })
  window.addEventListener('online', retry)
  window.addEventListener('focus', retry)
  window.addEventListener('pageshow', retry)
  setInterval(retry, 45000)
  retry()
}

// Verification changes the same practice record the citizen sees. A deleted
// record must never be recreated by a stale dashboard tab.
export function verifyPractice(id) {
  return exclusive(async () => {
    await store('readwrite', reports => {
      const request = reports.get(id)
      request.onsuccess = () => {
        const item = request.result
        if (!item || item.owner !== 'demo' || item.state !== 'practice') {
          reports.transaction.abort()
          return
        }
        if (!item.verifiedAt) reports.put({ ...item, verifiedAt: Date.now() })
      }
      return request
    })
    notify()
  })
}
