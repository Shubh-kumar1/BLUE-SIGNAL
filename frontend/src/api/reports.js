import axios from 'axios'
import { API_BASE_URL } from './api'
import { loginHost } from './login'

export async function reportRead(url, options) {
  if (loginHost !== API_BASE_URL && url.startsWith(API_BASE_URL + '/api/')) {
    try {
      return await axios.get(loginHost + url.slice(API_BASE_URL.length), {...options, timeout: 9000})
    } catch (err) {
      if (options.signal?.aborted || err.response?.status === 403) throw err
    }
  }
  return axios.get(url, options)
}

export async function submit(url, body, options) {
  const image = body.get('image')
  if (loginHost !== API_BASE_URL && url === API_BASE_URL + '/api/auth/citizen/posts' &&
      (!image || (image.type === 'image/jpeg' && image.size <= 4000000))) {
    try {
      return await axios.post(loginHost + '/api/auth/citizen/posts', body, options)
    } catch (err) {
      // Only retry definitive pre-write rejections here. Ambiguous outcomes
      // must go through outbox reconciliation with the original UUID.
      if (![401, 413].includes(err.response?.status)) throw err
    }
  }
  return axios.post(url, body, options)
}
