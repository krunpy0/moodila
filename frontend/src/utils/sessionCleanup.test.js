import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { QueryClient } from '@tanstack/react-query'
import { queryKeys } from '../api/queryKeys.js'
import {
  clearEntryDrafts,
  clearRuntimeEntryCaches,
  clearSessionArtifacts,
  clearUserQueryCache,
} from './sessionCleanup.js'

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
    snapshot() {
      return Object.fromEntries(map.entries())
    },
  }
}

function createMockWorkboxIDB(initialEntries = [], { exists = true } = {}) {
  const records = new Map(initialEntries.map((item) => [item.id, item]))
  let openCalls = 0
  let abortedCreate = false

  const idb = {
    get stats() {
      return { openCalls, abortedCreate, remaining: Array.from(records.values()) }
    },
    async databases() {
      return exists ? [{ name: 'workbox-expiration', version: 1 }] : []
    },
    open(name) {
      openCalls += 1
      assert.equal(name, 'workbox-expiration')
      const req = {}
      queueMicrotask(() => {
        if (!exists) {
          const tx = {
            abort() {
              abortedCreate = true
            },
          }
          req.onupgradeneeded?.({ oldVersion: 0, target: { transaction: tx } })
          req.onerror?.({ target: req })
          return
        }
        const db = {
          objectStoreNames: { contains: (storeName) => storeName === 'cache-entries' },
          close() {},
          transaction() {
            const tx = {
              objectStore() {
                return {
                  openCursor() {
                    const cursorReq = {}
                    const items = Array.from(records.values())
                    let idx = 0
                    const emitNext = () => {
                      queueMicrotask(() => {
                        if (idx >= items.length) {
                          cursorReq.onsuccess?.({ target: { result: null } })
                          tx.oncomplete?.()
                          return
                        }
                        const current = items[idx]
                        idx += 1
                        cursorReq.onsuccess?.({
                          target: {
                            result: {
                              value: current,
                              delete() {
                                records.delete(current.id)
                              },
                              continue: emitNext,
                            },
                          },
                        })
                      })
                    }
                    emitNext()
                    return cursorReq
                  },
                }
              },
            }
            return tx
          },
        }
        req.onsuccess?.({ target: { result: db } })
      })
      return req
    },
  }

  return idb
}

test('clearUserQueryCache removes user-scoped queries while preserving auth/app unless clearAll', () => {
  const client = new QueryClient()
  try {
    client.setQueryData(queryKeys.session, { user_id: 'user-a' })
    client.setQueryData(queryKeys.features, { active_seasonal_themes: [] })
    client.setQueryData(queryKeys.entry('2026-11-30'), { id: 'e1', text: 'secret diary' })
    client.setQueryData(queryKeys.entries('2026-11'), [{ id: 'e1' }])
    client.setQueryData(queryKeys.friendEntries('friend-1', '2026-11'), [{ id: 'f1' }])
    client.setQueryData(queryKeys.profile, { user: { id: 'user-a' } })
    client.setQueryData(queryKeys.feed(false), { pages: [{ items: [] }], pageParams: [undefined] })
    client.setQueryData(queryKeys.stats('month'), { total_entries: 1 })

    clearUserQueryCache(client)

    assert.deepEqual(client.getQueryData(queryKeys.session), { user_id: 'user-a' })
    assert.deepEqual(client.getQueryData(queryKeys.features), { active_seasonal_themes: [] })
    assert.equal(client.getQueryData(queryKeys.entry('2026-11-30')), undefined)
    assert.equal(client.getQueryData(queryKeys.entries('2026-11')), undefined)
    assert.equal(client.getQueryData(queryKeys.friendEntries('friend-1', '2026-11')), undefined)
    assert.equal(client.getQueryData(queryKeys.profile), undefined)
    assert.equal(client.getQueryData(queryKeys.feed(false)), undefined)
    assert.equal(client.getQueryData(queryKeys.stats('month')), undefined)

    client.setQueryData(queryKeys.entry('2026-11-30'), { id: 'e2' })
    clearUserQueryCache(client, { clearAll: true })
    assert.equal(client.getQueryData(queryKeys.session), undefined)
    assert.equal(client.getQueryData(queryKeys.features), undefined)
    assert.equal(client.getQueryData(queryKeys.entry('2026-11-30')), undefined)
  } finally {
    client.clear()
  }
})

test('clearEntryDrafts removes only diary drafts and preserves non-sensitive UI preferences', () => {
  const storage = createMockStorage({
    'moodila:entry-draft:user-a:2026-11-30': 'Private note A',
    'moodila:entry-draft:user-b:2026-11-29': 'Private note B',
    moodshare_theme: 'ocean-dark',
    moodshare_lang: 'ru',
    ms_visited: '1',
  })

  clearEntryDrafts(storage)

  assert.deepEqual(storage.snapshot(), {
    moodshare_theme: 'ocean-dark',
    moodshare_lang: 'ru',
    ms_visited: '1',
  })
})

test('clearRuntimeEntryCaches purges entries-api-cache and its workbox-expiration metadata without touching font/precache caches', async () => {
  const deletedCaches = []
  const cacheNames = new Set([
    'entries-api-cache',
    'google-fonts-cache',
    'gstatic-fonts-cache',
    'workbox-precache-v2-https://moodila.test/',
  ])
  const cachesStorage = {
    async keys() {
      return Array.from(cacheNames)
    },
    async delete(name) {
      deletedCaches.push(name)
      return cacheNames.delete(name)
    },
  }
  const idb = createMockWorkboxIDB([
    { id: 'https://moodila.test/entries/me?month=2026-11', cacheName: 'entries-api-cache', timestamp: 1 },
    { id: 'https://moodila.test/entries/friend/123?month=2026-11', cacheName: 'entries-api-cache', timestamp: 2 },
    { id: 'https://fonts.googleapis.com/css2', cacheName: 'google-fonts-cache', timestamp: 3 },
  ])

  await clearRuntimeEntryCaches({ cachesStorage, idb })

  assert.deepEqual(deletedCaches, ['entries-api-cache'])
  assert.deepEqual(
    Array.from(cacheNames).sort(),
    ['google-fonts-cache', 'gstatic-fonts-cache', 'workbox-precache-v2-https://moodila.test/'],
  )
  assert.deepEqual(idb.stats.remaining, [
    { id: 'https://fonts.googleapis.com/css2', cacheName: 'google-fonts-cache', timestamp: 3 },
  ])
})

test('clearRuntimeEntryCaches avoids opening workbox-expiration DB when it does not exist', async () => {
  const idb = createMockWorkboxIDB([], { exists: false })
  await clearRuntimeEntryCaches({ cachesStorage: null, idb })
  assert.equal(idb.stats.openCalls, 0)
})

test('clearSessionArtifacts clears query cache, drafts, offline entries, and runtime entry caches', async () => {
  const client = new QueryClient()
  const prevStorage = globalThis.localStorage
  const storage = createMockStorage({
    'moodila:entry-draft:user-a:2026-11-30': 'Secret draft',
    offline_entries: JSON.stringify([{ offline_id: 'off-1', user_id: 'user-a', date: '2026-11-30', mood: 3 }]),
    moodshare_theme: 'light',
  })
  globalThis.localStorage = storage
  try {
    client.setQueryData(queryKeys.entries('2026-11'), [{ id: 'e1' }])
    await clearSessionArtifacts({ queryClient: client, clearAllQueries: true })
    assert.equal(client.getQueryData(queryKeys.entries('2026-11')), undefined)
    assert.deepEqual(storage.snapshot(), { moodshare_theme: 'light' })
  } finally {
    client.clear()
    if (prevStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = prevStorage
  }
})

test('sw-push activate listener deletes legacy entries-api-cache and workbox-expiration entries', async () => {
  const swSource = readFileSync(new URL('../../public/sw-push.js', import.meta.url), 'utf8')
  const listeners = new Map()
  const cacheNames = new Set(['entries-api-cache', 'google-fonts-cache', 'workbox-precache-v2'])
  const idb = createMockWorkboxIDB([
    { id: 'https://moodila.test/entries/me?date=2026-11-30', cacheName: 'entries-api-cache', timestamp: 10 },
    { id: 'https://fonts.gstatic.com/s/manrope/v1.woff2', cacheName: 'gstatic-fonts-cache', timestamp: 11 },
  ])
  const selfMock = {
    addEventListener(type, fn) {
      listeners.set(type, fn)
    },
    caches: {
      async keys() {
        return Array.from(cacheNames)
      },
      async delete(name) {
        return cacheNames.delete(name)
      },
    },
    clients: {
      matchAll: async () => [],
    },
    registration: {
      showNotification: async () => {},
    },
  }

  vm.runInNewContext(swSource, {
    self: selfMock,
    indexedDB: idb,
    console,
    fetch: async () => ({ ok: true }),
    Promise,
    Set,
  })

  const activateHandler = listeners.get('activate')
  assert.equal(typeof activateHandler, 'function')

  let pending = null
  activateHandler({
    waitUntil(promise) {
      pending = promise
    },
  })
  assert.ok(pending)
  await pending

  assert.equal(cacheNames.has('entries-api-cache'), false)
  assert.equal(cacheNames.has('google-fonts-cache'), true)
  assert.equal(cacheNames.has('workbox-precache-v2'), true)
  assert.deepEqual(idb.stats.remaining, [
    { id: 'https://fonts.gstatic.com/s/manrope/v1.woff2', cacheName: 'gstatic-fonts-cache', timestamp: 11 },
  ])
})
