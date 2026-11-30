import { clearOfflineEntries } from './offlineStore.js'

export const LEGACY_PRIVATE_CACHE_NAMES = ['entries-api-cache']

const ENTRY_DRAFT_PREFIX = 'moodila:entry-draft:'
const NON_USER_QUERY_ROOTS = new Set(['auth', 'app'])

export function isUserScopedQueryKey(queryKey) {
  return Array.isArray(queryKey) && !NON_USER_QUERY_ROOTS.has(queryKey[0])
}

export function clearUserQueryCache(queryClient, { clearAll = false } = {}) {
  if (!queryClient) return
  if (clearAll) {
    void queryClient.cancelQueries?.()
    queryClient.setQueryData?.(['auth', 'session'], null)
    queryClient.removeQueries?.({ queryKey: ['auth', 'session'] })
    queryClient.clear?.()
    return
  }
  const predicate = (query) => isUserScopedQueryKey(query?.queryKey)
  void queryClient.cancelQueries?.({ predicate })
  queryClient.removeQueries?.({ predicate })
}

export function clearEntryDrafts(storage = globalThis.localStorage) {
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') return
  try {
    const keysToRemove = []
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (typeof key === 'string' && key.startsWith(ENTRY_DRAFT_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key)
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function clearWorkboxExpirationMetadata(
  cacheNames = LEGACY_PRIVATE_CACHE_NAMES,
  idb = globalThis.indexedDB,
) {
  if (!idb || typeof idb.open !== 'function') return
  try {
    if (typeof idb.databases === 'function') {
      const dbs = await idb.databases()
      if (!Array.isArray(dbs) || !dbs.some((db) => db && db.name === 'workbox-expiration')) {
        return
      }
    }

    await new Promise((resolve) => {
      const req = idb.open('workbox-expiration')
      let createdNew = false

      req.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          createdNew = true
          try {
            event.target.transaction.abort()
          } catch {
            // Ignore abort errors on non-existent DB
          }
        }
      }

      req.onsuccess = (event) => {
        const db = event.target.result
        if (createdNew || !db?.objectStoreNames?.contains?.('cache-entries')) {
          db?.close?.()
          resolve()
          return
        }
        try {
          const tx = db.transaction('cache-entries', 'readwrite')
          const store = tx.objectStore('cache-entries')
          const cursorReq = store.openCursor()
          cursorReq.onsuccess = (cursorEvent) => {
            const cursor = cursorEvent.target.result
            if (!cursor) return
            if (cursor.value && cacheNames.includes(cursor.value.cacheName)) {
              cursor.delete()
            }
            cursor.continue()
          }
          tx.oncomplete = () => {
            db.close?.()
            resolve()
          }
          tx.onerror = () => {
            db.close?.()
            resolve()
          }
          tx.onabort = () => {
            db.close?.()
            resolve()
          }
        } catch {
          db.close?.()
          resolve()
        }
      }

      req.onerror = () => resolve()
      req.onblocked = () => resolve()
    })
  } catch {
    // Ignore IndexedDB cleanup errors
  }
}

export async function clearRuntimeEntryCaches({
  cachesStorage = globalThis.caches,
  idb = globalThis.indexedDB,
} = {}) {
  try {
    if (cachesStorage && typeof cachesStorage.delete === 'function') {
      const existingNames =
        typeof cachesStorage.keys === 'function' ? await cachesStorage.keys() : []
      const targets = existingNames.filter((name) =>
        LEGACY_PRIVATE_CACHE_NAMES.some(
          (prefix) => name === prefix || name.startsWith(prefix),
        ),
      )
      await Promise.all(
        [...new Set([...LEGACY_PRIVATE_CACHE_NAMES, ...targets])].map((name) =>
          cachesStorage.delete(name).catch(() => false),
        ),
      )
    }
  } catch {
    // Ignore Cache Storage errors
  }

  await clearWorkboxExpirationMetadata(LEGACY_PRIVATE_CACHE_NAMES, idb)
}

export async function clearSessionArtifacts({
  queryClient,
  clearAllQueries = false,
  clearDrafts = true,
  clearOffline = true,
} = {}) {
  clearUserQueryCache(queryClient, { clearAll: clearAllQueries })
  if (clearDrafts) {
    clearEntryDrafts()
  }
  if (clearOffline) {
    await clearOfflineEntries()
  }
  await clearRuntimeEntryCaches()
}
