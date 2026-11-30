import { isCancelledRequest } from '../utils/errorFeedback'

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080'

export async function fetchResponse(url, options) {
  try {
    return await fetch(url, options)
  } catch (cause) {
    if (options?.signal?.aborted || isCancelledRequest(cause) || cause?.name === 'TimeoutError') throw cause
    throw Object.assign(new Error('Network request failed', { cause }), { code: 'network' })
  }
}

export async function responseError(response) {
  const body = await response.json().catch(() => null)
  extractCSRF(response, body)
  return Object.assign(new Error(typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`), {
    status: response.status,
    code: typeof body?.code === 'string' ? body.code : undefined,
  })
}

let inMemoryCSRF = ''

function saveCSRFToIDB(token) {
  try {
    if (typeof indexedDB === 'undefined') return
    const req = indexedDB.open('moodila_push_db', 1)
    req.onupgradeneeded = (e) => {
      if (!e.target.result.objectStoreNames.contains('config')) {
        e.target.result.createObjectStore('config')
      }
    }
    req.onsuccess = (e) => {
      const db = e.target.result
      if (!db.objectStoreNames.contains('config')) {
        db.close()
        return
      }
      const tx = db.transaction('config', 'readwrite')
      tx.objectStore('config').put(token, 'csrf_token')
      tx.oncomplete = () => db.close()
      tx.onerror = () => db.close()
      tx.onabort = () => db.close()
    }
  } catch {}
}

function clearCSRFFromIDB() {
  try {
    if (typeof indexedDB === 'undefined') return
    const req = indexedDB.open('moodila_push_db', 1)
    req.onupgradeneeded = (e) => {
      if (!e.target.result.objectStoreNames.contains('config')) {
        e.target.result.createObjectStore('config')
      }
    }
    req.onsuccess = (e) => {
      const db = e.target.result
      if (!db.objectStoreNames.contains('config')) {
        db.close()
        return
      }
      const tx = db.transaction('config', 'readwrite')
      tx.objectStore('config').delete('csrf_token')
      tx.oncomplete = () => db.close()
      tx.onerror = () => db.close()
      tx.onabort = () => db.close()
    }
  } catch {}
}

export const setCSRFToken = (token) => {
  if (typeof token === 'string' && token.trim() !== '') {
    inMemoryCSRF = token.trim()
    saveCSRFToIDB(inMemoryCSRF)
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('csrf_token', inMemoryCSRF)
      } catch {}
    }
  } else if (!token || (typeof token === 'string' && token.trim() === '')) {
    inMemoryCSRF = ''
    clearCSRFFromIDB()
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem('csrf_token')
      } catch {}
    }
  }
}

export const getCookie = (name) => {
  if (typeof document === 'undefined') return ''
  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) return parts.pop().split(';').shift()
  return ''
}

export const getCSRFToken = () => {
  if (inMemoryCSRF) return inMemoryCSRF
  const cookieCsrf = getCookie('csrf_token')
  if (cookieCsrf) {
    setCSRFToken(cookieCsrf)
    return cookieCsrf
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = localStorage.getItem('csrf_token')
      if (stored) {
        inMemoryCSRF = stored
        return stored
      }
    } catch {}
  }
  return ''
}

export const getLocalDate = () => {
  const now = new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

export const apiURL = (path) => {
  if (!path) return ''
  return /^https?:\/\//.test(path) ? path : BASE + path
}

let refreshPromise = null

const extractCSRF = (res, bodyData) => {
  const headerCSRF = res && res.headers ? res.headers.get('X-CSRF-Token') : null
  if (headerCSRF) {
    setCSRFToken(headerCSRF)
  } else if (bodyData && (bodyData.csrf_token || bodyData.csrf)) {
    setCSRFToken(bodyData.csrf_token || bodyData.csrf)
  }
}

async function refreshToken() {
  if (!refreshPromise) {
    const csrf = getCSRFToken()
    refreshPromise = fetchResponse(apiURL('/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw await responseError(res)
        }
        const data = await res.json()
        extractCSRF(res, data)
        return data
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

export async function api(path, options = {}) {
  const csrfToken = getCSRFToken()
  let mockDate = null
  if (typeof localStorage !== 'undefined') {
    try {
      mockDate = localStorage.getItem('moodshare_mock_date')
    } catch {}
  }
  const headers = {
    'Content-Type': 'application/json',
    'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...(mockDate ? { 'X-Mock-Date': mockDate } : {}),
    ...options.headers,
  }

  let res = await fetchResponse(apiURL(path), {
    credentials: 'include',
    ...options,
    headers,
  })

  if (res && res.headers && res.headers.get('X-CSRF-Token')) {
    setCSRFToken(res.headers.get('X-CSRF-Token'))
  }

  if (
    res.status === 401 &&
    !options._isRetry &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    try {
      await refreshToken()
      const newCsrf = getCSRFToken()
      const newHeaders = {
        ...headers,
        ...(newCsrf ? { 'X-CSRF-Token': newCsrf } : {}),
      }
      res = await fetchResponse(apiURL(path), {
        credentials: 'include',
        ...options,
        _isRetry: true,
        headers: newHeaders,
      })
      if (res && res.headers && res.headers.get('X-CSRF-Token')) {
        setCSRFToken(res.headers.get('X-CSRF-Token'))
      }
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) throw error
    }
  }

  if (!res.ok) {
    throw await responseError(res)
  }

  if (res.status === 204) return null
  const data = await res.json()
  extractCSRF(res, data)
  return data
}

export const fetchClient = api
export const request = api

