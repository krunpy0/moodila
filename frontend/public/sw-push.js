/* Service Worker Push Notification Handler & Cache Cleanup */

const LEGACY_PRIVATE_CACHE_NAMES = ['entries-api-cache'];

async function cleanupWorkboxExpirationMetadata(cacheNames) {
  try {
    if (typeof indexedDB === 'undefined') return;
    if (typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      if (!dbs.some((db) => db && db.name === 'workbox-expiration')) {
        return;
      }
    }

    await new Promise((resolve) => {
      const req = indexedDB.open('workbox-expiration');
      let createdNew = false;

      req.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          createdNew = true;
          try {
            event.target.transaction.abort();
          } catch (_) {}
        }
      };

      req.onsuccess = (event) => {
        const db = event.target.result;
        if (createdNew || !db.objectStoreNames.contains('cache-entries')) {
          db.close();
          resolve();
          return;
        }
        try {
          const tx = db.transaction('cache-entries', 'readwrite');
          const store = tx.objectStore('cache-entries');
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = (cursorEvent) => {
            const cursor = cursorEvent.target.result;
            if (!cursor) return;
            if (cursor.value && cacheNames.includes(cursor.value.cacheName)) {
              cursor.delete();
            }
            cursor.continue();
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            resolve();
          };
        } catch (_) {
          db.close();
          resolve();
        }
      };

      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  } catch (_) {}
}

async function cleanupLegacyPrivateCaches() {
  try {
    if ('caches' in self) {
      const existingNames = await self.caches.keys();
      const targets = existingNames.filter((name) =>
        LEGACY_PRIVATE_CACHE_NAMES.some(
          (prefix) => name === prefix || name.startsWith(prefix)
        )
      );
      await Promise.all(
        [...new Set([...LEGACY_PRIVATE_CACHE_NAMES, ...targets])].map((name) =>
          self.caches.delete(name).catch(() => false)
        )
      );
    }
    await cleanupWorkboxExpirationMetadata(LEGACY_PRIVATE_CACHE_NAMES);
  } catch (_) {}
}

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanupLegacyPrivateCaches());
});

function getCSRFFromIDB() {
  return new Promise((resolve) => {
    try {
      if (!('indexedDB' in self)) return resolve('');
      const req = indexedDB.open('moodila_push_db', 1);
      req.onupgradeneeded = (e) => {
        e.target.result.createObjectStore('config');
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('config')) return resolve('');
        const tx = db.transaction('config', 'readonly');
        const getReq = tx.objectStore('config').get('csrf_token');
        getReq.onsuccess = () => resolve(getReq.result || '');
        getReq.onerror = () => resolve('');
      };
      req.onerror = () => resolve('');
    } catch (_) {
      resolve('');
    }
  });
}

async function handleMarkAsReadPush(notifData) {
  let body = {};
  if (notifData.notification_id) {
    body = { ids: [notifData.notification_id] };
  } else if (notifData.entry_id) {
    body = { entry_ids: [notifData.entry_id] };
  } else {
    body = { ids: [] };
  }

  let csrf = '';
  if ('cookieStore' in self) {
    try {
      const c = await self.cookieStore.get('csrf_token');
      if (c && c.value) csrf = c.value;
    } catch (_) {}
  }
  if (!csrf) {
    csrf = await getCSRFFromIDB();
  }

  try {
    await fetch('/notifications/mark-read', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      },
      body: JSON.stringify(body),
    });

    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach((client) => {
      client.postMessage({
        type: 'PUSH_NOTIFICATION_READ',
        payload: notifData,
      });
    });
  } catch (err) {
    console.error('[sw] failed to mark push as read', err);
  }
}

function getLanguageFromIDB() {
  return new Promise((resolve) => {
    try {
      if (!('indexedDB' in self)) return resolve('');
      const req = indexedDB.open('moodila_push_db', 1);
      req.onupgradeneeded = (e) => {
        e.target.result.createObjectStore('config');
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('config')) return resolve('');
        const tx = db.transaction('config', 'readonly');
        const getReq = tx.objectStore('config').get('language');
        getReq.onsuccess = () => resolve(getReq.result || '');
        getReq.onerror = () => resolve('');
      };
      req.onerror = () => resolve('');
    } catch (_) {
      resolve('');
    }
  });
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch (err) {
    data = { body: event.data.text() };
  }

  event.waitUntil(
    (async () => {
      const isMoodReminder = data.tag === 'mood-reminder';
      let lang = data.locale;
      if (!lang) {
        lang = await getLanguageFromIDB();
      }
      const isEn = lang === 'en';
      const defaultTitle = 'Moodila';
      const defaultBody = isEn ? 'New notification' : 'Новое уведомление';
      const markReadText = data.mark_read_title || (isEn ? 'Mark read' : 'Прочитать');

      const title = data.title || defaultTitle;
      const options = {
        body: data.body || defaultBody,
        icon: data.icon || '/pwa-192x192.png',
        badge: data.badge || '/pwa-192x192.png',
        tag: data.tag || 'moodila-notification',
        data: {
          url: data.url || '/feed',
          entry_id: data.entry_id || null,
          notification_id: data.notification_id || null,
        },
        actions: isMoodReminder ? [] : [
          { action: 'mark-read', title: markReadText },
        ],
        vibrate: [100, 50, 100],
      };

      await self.registration.showNotification(title, options);
      if (isMoodReminder) return;
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((client) => {
        client.postMessage({
          type: 'PUSH_NOTIFICATION_RECEIVED',
          payload: data,
        });
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  // If user clicked the "Прочитать" action on the push banner
  if (event.action === 'mark-read') {
    const notifData = (event.notification && event.notification.data) || {};
    event.waitUntil(handleMarkAsReadPush(notifData));
    return;
  }

  // Default notification body click: open / navigate to target URL
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          if (client.navigate) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
