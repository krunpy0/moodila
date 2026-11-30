import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clearOfflineEntries,
  getOfflineEntries,
  saveOfflineEntry,
  syncOfflineEntries,
} from './offlineStore.js'

function installMockLocalStorage() {
  const map = new Map()
  const prev = globalThis.localStorage
  globalThis.localStorage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  }
  return () => {
    if (prev === undefined) delete globalThis.localStorage
    else globalThis.localStorage = prev
  }
}

test('offlineStore rejects saving without a userId and isolates sync to the active user', async () => {
  const restore = installMockLocalStorage()
  try {
    await assert.rejects(
      () => saveOfflineEntry({ date: '2026-11-30', mood: 4, text: 'orphan' }),
      /active user session/,
    )

    await saveOfflineEntry({ date: '2026-11-29', mood: 2, text: 'User A note' }, 'user-a')
    await saveOfflineEntry({ date: '2026-11-30', mood: 5, text: 'User B note' }, 'user-b')

    const syncedPayloads = []
    const noUserResult = await syncOfflineEntries(async (entry) => syncedPayloads.push(entry), null)
    assert.deepEqual(noUserResult, { synced: 0, failed: 0 })
    assert.equal(syncedPayloads.length, 0)

    const userBResult = await syncOfflineEntries(async (entry) => syncedPayloads.push(entry), 'user-b')
    assert.deepEqual(userBResult, { synced: 1, failed: 0 })
    assert.equal(syncedPayloads.length, 1)
    assert.equal(syncedPayloads[0].date, '2026-11-30')
    assert.equal(syncedPayloads[0].mood, 5)
    assert.equal(syncedPayloads[0].text, 'User B note')
    assert.equal(syncedPayloads[0].user_id, undefined)
    assert.equal(syncedPayloads[0].offline_id, undefined)
    assert.equal(syncedPayloads[0].is_offline, undefined)
    assert.equal(typeof syncedPayloads[0].created_at, 'string')

    const remaining = await getOfflineEntries()
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].user_id, 'user-a')

    await clearOfflineEntries()
    assert.deepEqual(await getOfflineEntries(), [])
  } finally {
    restore()
  }
})
