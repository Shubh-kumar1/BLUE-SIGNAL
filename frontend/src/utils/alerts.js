import { API_BASE_URL } from '../api/api'

const base = API_BASE_URL + '/api/push'
const binding = 'blue-push-device'
const headers = () => ({ Authorization: 'Bearer ' + localStorage.getItem('token') })

export function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export async function enabled() {
  if (!supported() || Notification.permission !== 'granted' || !localStorage.getItem(binding)) return false
  const registration = await navigator.serviceWorker.getRegistration()
  return !!(await registration?.pushManager.getSubscription())
}

export async function disableAlerts({leaving=false}={}) {
  const id = localStorage.getItem(binding)
  if (!id) return
  await caches.delete(binding)
  localStorage.removeItem(binding)
  const tokenHeaders = headers()
  // Remove the local binding first, even if sign-out happens offline.
  const registration = await navigator.serviceWorker.getRegistration()
  const sub = await registration?.pushManager.getSubscription()
  if (navigator.onLine) {
    fetch(base + '/subscriptions/' + id, {
      method: 'DELETE', headers: tokenHeaders, keepalive: true
    }).catch(() => {})
  }
  for (const alert of await registration?.getNotifications() || []) {
    if (alert.tag.startsWith('blue-')) alert.close()
  }
  // The worker binding is gone and visible alerts are closed. Only the
  // provider's confirmation can lag behind a change of session.
  if (sub) {
    const removal = sub.unsubscribe()
    if (leaving) removal.catch(()=>{})
    else await removal
  }
}

export async function enableAlerts() {
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error('Allow notifications in your browser’s site settings to receive alerts.')
  }
  const response = await fetch(base + '/key', { headers: headers() })
  if (!response.ok) throw new Error('Could not start alerts. Check your connection and sign in again.')
  const { key } = await response.json()
  const registration = await navigator.serviceWorker.ready
  const old = await registration.pushManager.getSubscription()
  if (old) await old.unsubscribe()
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: key
  })
  try {
    const result = await fetch(base + '/subscriptions', {
      method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription)
    })
    if (!result.ok) throw new Error('Could not register this device. Try again later.')
    const { id } = await result.json()
    const cache = await caches.open(binding)
    await cache.put('/push-device', new Response(id))
    localStorage.setItem(binding, id)
  } catch (error) {
    await subscription.unsubscribe()
    throw error
  }
}
