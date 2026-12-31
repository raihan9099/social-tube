/* SocialTube & Messenger — IndexedDB Offline Cache & Background Sync Queue */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ATOffline = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const DB_NAME = 'at_offline_v1';
  const DB_VER = 1;
  const STORES = {
    THREADS: 'threads',
    MESSAGES: 'messages',
    PLAYLISTS: 'playlists',
    OUTBOX: 'outbox',
  };

  let dbPromise = null;
  let flushRunning = false;
  let bannerEl = null;

  function hasIdb() {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  function openDb() {
    if (!hasIdb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORES.THREADS)) db.createObjectStore(STORES.THREADS, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORES.MESSAGES)) db.createObjectStore(STORES.MESSAGES, { keyPath: 'threadId' });
          if (!db.objectStoreNames.contains(STORES.PLAYLISTS)) db.createObjectStore(STORES.PLAYLISTS, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORES.OUTBOX)) db.createObjectStore(STORES.OUTBOX, { keyPath: 'clientMsgId' });
        };
        req.onsuccess = () => {
          const db = req.result;
          if (db) {
            db.onversionchange = () => {
              try { db.close(); } catch (_) {}
              dbPromise = null;
            };
            db.onclose = () => {
              dbPromise = null;
            };
          }
          resolve(db);
        };
        req.onerror = () => {
          dbPromise = null;
          resolve(null);
        };
      } catch (_) {
        dbPromise = null;
        resolve(null);
      }
    });
    return dbPromise;
  }

  function put(storeName, value) {
    return openDb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(value);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    });
  }

  function get(storeName, key) {
    return openDb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    });
  }

  function getAll(storeName) {
    return openDb().then((db) => {
      if (!db) return [];
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (_) {
          resolve([]);
        }
      });
    });
  }

  function del(storeName, key) {
    return openDb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    });
  }

  function makeClientId(prefix) {
    return (prefix || 'cm') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  async function saveThreads(threads) {
    if (!Array.isArray(threads)) return false;
    return put(STORES.THREADS, { id: 'home', threads, updatedAt: Date.now() });
  }

  async function getThreads() {
    const rec = await get(STORES.THREADS, 'home');
    return rec && Array.isArray(rec.threads) ? rec.threads : [];
  }

  async function saveMessages(threadId, payload) {
    const id = String(threadId || '').trim().toLowerCase();
    if (!id || !payload) return false;
    const msgs = Array.isArray(payload.messages) ? payload.messages.slice(-500) : [];
    return put(STORES.MESSAGES, {
      threadId: id,
      rev: payload.rev || '',
      messages: msgs,
      pinned: Array.isArray(payload.pinned) ? payload.pinned : [],
      disappearMs: Number(payload.disappearMs) || 0,
      other: payload.other || null,
      theme: payload.theme || null,
      updatedAt: Date.now(),
    });
  }

  async function getMessages(threadId) {
    const id = String(threadId || '').trim().toLowerCase();
    if (!id) return null;
    return get(STORES.MESSAGES, id);
  }

  async function savePlaylists(key, items) {
    const id = String(key || 'pls');
    return put(STORES.PLAYLISTS, { id, items: Array.isArray(items) ? items : [], updatedAt: Date.now() });
  }

  async function getPlaylists(key) {
    const rec = await get(STORES.PLAYLISTS, String(key || 'pls'));
    return rec && Array.isArray(rec.items) ? rec.items : null;
  }

  async function queueOutbox(entry) {
    const clientMsgId = String((entry && entry.clientMsgId) || makeClientId('out'));
    const rec = {
      clientMsgId,
      threadId: String((entry && entry.threadId) || '').toLowerCase(),
      endpoint: String((entry && entry.endpoint) || '/api/chat/send'),
      payload: Object.assign({}, (entry && entry.payload) || {}, { clientMsgId }),
      createdAt: (entry && entry.createdAt) || Date.now(),
      attempts: 0,
    };
    await put(STORES.OUTBOX, rec);
    registerBgSync();
    return rec;
  }

  async function listOutbox() {
    const all = await getAll(STORES.OUTBOX);
    return all.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  async function removeOutbox(clientMsgId) {
    return del(STORES.OUTBOX, clientMsgId);
  }

  function registerBgSync() {
    try {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then((reg) => {
          if (reg && reg.sync && typeof reg.sync.register === 'function') {
            reg.sync.register('at-outbox-sync').catch(() => {});
          }
        }).catch(() => {});
      }
    } catch (_) {}
  }

  async function flushOutbox(sendFn, onItemDone) {
    if (flushRunning) return { flushed: 0, remaining: (await listOutbox()).length };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { flushed: 0, remaining: (await listOutbox()).length };
    }
    flushRunning = true;
    let flushed = 0;
    try {
      const items = await listOutbox();
      for (const item of items) {
        try {
          let ok = false;
          let drop = false;
          if (typeof sendFn === 'function') {
            const out = await sendFn(item);
            ok = !!out && out.ok !== false;
            drop = ok || !!(out && out.drop);
          } else if (typeof fetch === 'function') {
            const res = await fetch(item.endpoint || '/api/chat/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify(item.payload || {}),
            });
            ok = res.ok;
            drop = res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429);
          }
          if (drop) {
            await removeOutbox(item.clientMsgId);
            flushed++;
            if (typeof onItemDone === 'function') onItemDone(item, ok);
          } else {
            item.attempts = (item.attempts || 0) + 1;
            await put(STORES.OUTBOX, item);
            break;
          }
        } catch (_) {
          break;
        }
      }
    } finally {
      flushRunning = false;
    }
    const rem = (await listOutbox()).length;
    updateBanner(rem);
    return { flushed, remaining: rem };
  }

  function updateBanner(queuedCount) {
    if (typeof document === 'undefined' || !document.body) return;
    if (queuedCount == null) {
      listOutbox().then((items) => updateBanner(items.length)).catch(() => {});
      return;
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const show = offline || (queuedCount && queuedCount > 0);
    if (!show) {
      if (bannerEl && bannerEl.parentNode) bannerEl.remove();
      bannerEl = null;
      return;
    }
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.id = 'at-offline-bar';
      bannerEl.setAttribute('role', 'status');
      bannerEl.setAttribute('aria-live', 'polite');
      bannerEl.style.cssText =
        'position:fixed;top:calc(env(safe-area-inset-top,0px) + ' + (isDesktop ? '12px' : '8px') + ');left:50%;transform:translateX(-50%);z-index:2147483600;' +
        'display:inline-flex;align-items:center;gap:8px;padding:' + (isDesktop ? '7px 16px' : '6px 14px') + ';border-radius:999px;font:600 ' + (isDesktop ? '13px' : '12px') + '/1.2 system-ui,-apple-system,sans-serif;' +
        'background:rgba(15,23,42,.92);color:#fff;border:1px solid rgba(251,191,36,.5);box-shadow:0 6px 20px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap;';
      document.body.appendChild(bannerEl);
    }
    if (offline) {
      bannerEl.textContent = queuedCount > 0
        ? 'Offline · ' + queuedCount + ' queued (will auto-send)'
        : 'Offline mode · showing cached data';
    } else {
      bannerEl.textContent = 'Syncing ' + queuedCount + ' queued message' + (queuedCount > 1 ? 's' : '') + '…';
    }
  }

  function mountIndicator(onReconnect) {
    if (typeof window === 'undefined') return () => {};
    const handleOnline = async () => {
      updateBanner((await listOutbox()).length);
      if (typeof onReconnect === 'function') onReconnect();
      else flushOutbox();
    };
    const handleOffline = async () => {
      updateBanner((await listOutbox()).length);
    };
    const handleSwMsg = (e) => {
      if (e && e.data && e.data.type === 'at-outbox-flushed') {
        listOutbox().then((l) => updateBanner(l.length));
        if (typeof onReconnect === 'function') onReconnect(e.data);
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', handleSwMsg);
    listOutbox().then((l) => updateBanner(l.length));
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (navigator.serviceWorker) navigator.serviceWorker.removeEventListener('message', handleSwMsg);
    };
  }

  return {
    DB_NAME,
    STORES,
    makeClientId,
    saveThreads,
    getThreads,
    saveMessages,
    getMessages,
    savePlaylists,
    getPlaylists,
    queueOutbox,
    listOutbox,
    removeOutbox,
    registerBgSync,
    flushOutbox,
    mountIndicator,
    updateBanner,
  };
});