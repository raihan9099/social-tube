/* SocialTube & Messenger Service Worker — Offline Cache, Background Sync & Web Push */
const SW_VERSION = 'at-sw-v7';
const SHELL_CACHE = SW_VERSION + '-shell';
const RUNTIME_CACHE = SW_VERSION + '-runtime';
const SHELL_ASSETS = [
  '/',
  '/messenger',
  '/app-offline.js',
  '/smart-inbox.js',
  '/push-client.js',
  '/effect.js',
];

const IDB_NAME = 'at_offline_v1';
const IDB_OUTBOX = 'outbox';

function openOutboxDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('threads')) db.createObjectStore('threads', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('messages')) db.createObjectStore('messages', { keyPath: 'threadId' });
      if (!db.objectStoreNames.contains('playlists')) db.createObjectStore('playlists', { keyPath: 'id' });
      if (!db.objectStoreNames.contains(IDB_OUTBOX)) db.createObjectStore(IDB_OUTBOX, { keyPath: 'clientMsgId' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB failed'));
  });
}

async function flushOutboxFromSw() {
  let db;
  try {
    db = await openOutboxDb();
  } catch (_) {
    return;
  }
  const items = await new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_OUTBOX, 'readonly');
      const req = tx.objectStore(IDB_OUTBOX).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch (_) {
      resolve([]);
    }
  });
  items.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  for (const item of items) {
    try {
      const res = await fetch(item.endpoint || '/api/chat/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(item.payload || {}),
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
        await new Promise((resolve) => {
          try {
            const tx = db.transaction(IDB_OUTBOX, 'readwrite');
            tx.objectStore(IDB_OUTBOX).delete(item.clientMsgId);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch (_) {
            resolve();
          }
        });
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of clients) {
          c.postMessage({ type: 'at-outbox-flushed', clientMsgId: item.clientMsgId, ok: res.ok });
        }
      }
    } catch (_) {
      // Keep item queued for next sync retry
      break;
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (req.headers && req.headers.has('range')) return;
  if (
    url.pathname.startsWith('/api/stream') ||
    url.pathname.startsWith('/api/vstream') ||
    url.pathname.startsWith('/api/download') ||
    url.pathname.startsWith('/api/mp4') ||
    url.pathname.startsWith('/api/shorts/') ||
    url.pathname.startsWith('/api/media/') ||
    url.pathname.startsWith('/api/chat/file') ||
    url.pathname.startsWith('/api/push/') ||
    url.pathname.startsWith('/api/auth/')
  ) {
    return;
  }

  // Network-first for HTML navigations and API reads
  if (req.mode === 'navigate' || url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || (req.mode === 'navigate' ? caches.match('/') : Response.error())))
    );
    return;
  }

  // Stale-while-revalidate for JS/CSS/images/fonts
  if (/\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?|ttf|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'at-outbox-sync') {
    event.waitUntil(flushOutboxFromSw());
  }
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'at-flush-outbox') {
    event.waitUntil(flushOutboxFromSw());
  }
  if (event.data.type === 'skip-waiting') {
    self.skipWaiting();
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: 'SocialTube', body: event.data ? event.data.text() : 'New notification' };
  }
  const kind = data.kind || 'message';
  const title = String(data.title || 'New message');
  const options = {
    body: String(data.body || ''),
    tag: String(data.tag || ('at-' + kind + '-' + (data.from || 'general'))),
    renotify: true,
    data: {
      url: String(data.url || (data.from ? '/messenger?u=' + encodeURIComponent(data.from) : '/messenger')),
      kind,
      from: data.from || '',
    },
    actions: [{ action: 'open', title: 'Open' }],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = String(data.url || '/messenger');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        try {
          if (new URL(client.url).origin === self.location.origin) {
            if (data.from) {
              client.postMessage({ type: 'at-open-chat', u: data.from });
            }
            return client.focus();
          }
        } catch (_) {}
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});