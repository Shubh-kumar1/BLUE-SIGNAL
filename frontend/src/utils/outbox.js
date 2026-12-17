import axios from 'axios'
import { API_BASE_URL } from '../api/api'

export const endpoint = API_BASE_URL + '/api/auth/citizen/posts'
export const demoToken = 'bluesignal-local-demo'
export const isDemo = () => localStorage.getItem('token') === demoToken
export function owner() {
  if (/^\/demo\/(citizen|authority)\/?$/.test(location.pathname)) return 'demo'
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  if (!localStorage.getItem('token') || user?.role !== 'citizen') return null
  if (isDemo()) return 'demo'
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
function notify() {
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
export async function save(account, fields, image) {
  if (!account || account !== owner()) throw new Error('Session changed')
  const item = { id: crypto.randomUUID(), owner: account, fields, image, time: Date.now(), state: 'pending' }
  await put(item)
  sync()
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
    if (item && item.owner === owner()) await remove(id)
  })
}

async function confirmDelivery(id) {
  await remove(id)
  window.dispatchEvent(new CustomEvent('report-delivered', { detail: id }))
}

async function send(item, token) {
  if (item.owner === 'demo') {
    await put({ ...item, state: 'practice' })
    return
  }
  const options = { headers: { Authorization: 'Bearer ' + token }, timeout: 90000 }
  // The API has no idempotency key. Reconcile interrupted uploads before retrying.
  if (item.attempted) {
    const { data } = await axios.get(endpoint, options)
    const f = item.fields
    const exists = data.posts.some(p => p.title === f.title && p.description === f.description &&
      p.location_name === f.location_name && Math.abs(p.latitude - f.latitude) < 0.00001 &&
      Math.abs(p.longitude - f.longitude) < 0.00001 && Date.parse(p.created_at) >= item.time - 60000)
    if (exists) return confirmDelivery(item.id)
  }
  if (owner() !== item.owner || !navigator.onLine) return
  await put({ ...item, attempted: true, state: 'pending' })
  const body = new FormData()
  for (const [key, value] of Object.entries(item.fields)) body.append(key, value)
  if (item.image) body.append('image', item.image, 'flood.jpg')
  const response = await axios.post(endpoint, body, options)
  if (!response.data?.post_id && !response.data?.message) throw new Error('Unconfirmed')
  await confirmDelivery(item.id)
}

export function sync(manual = false) {
  return exclusive(async () => {
    const account = owner()
    if (!account || !navigator.onLine) return
    const token = localStorage.getItem('token')
    const items = await list(account)
    for (const item of items.sort((a,b) => a.time - b.time)) {
      if (!navigator.onLine || account !== owner()) return
      if (item.state === 'practice' || (item.state === 'blocked' && !manual)) continue
      try {
        await send(item, token)
      } catch (error) {
        const status = error.response?.status
        if (status === 401 || status === 403) {
          await put({ ...item, state: 'login' })
          return
        }
        if (status >= 400 && status < 500 && ![408,429].includes(status)) {
          await put({ ...item, state: 'blocked' })
          continue
        }
        return
      }
    }
  }).catch(() => window.dispatchEvent(new Event('outbox-error')))
}

export function watchOutbox() {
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
