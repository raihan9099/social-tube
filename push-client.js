/* SocialTube & Messenger — Web Push (VAPID) Client Helper */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ATPush = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function isSupported() {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      typeof Notification !== 'undefined'
    );
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function findRegistration() {
    if (!isSupported()) return null;
    try {
      return (
        (await navigator.serviceWorker.getRegistration('/')) ||
        (await navigator.serviceWorker.getRegistration('/sw.js')) ||
        (await navigator.serviceWorker.getRegistration()) ||
        null
      );
    } catch (_) {
      return null;
    }
  }

  async function ensureRegistration() {
    if (!isSupported()) throw new Error('Push notifications are not supported on this browser');
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  }

  async function getStatus() {
    if (!isSupported()) return { supported: false, enabled: false, permission: 'unsupported', configured: false };
    let configured = false;
    try {
      const r = await fetch('/api/push/public-key', { credentials: 'same-origin' });
      const j = await r.json().catch(() => ({}));
      configured = !!(r.ok && j.publicKey);
    } catch (_) {}
    let sub = null;
    try {
      const reg = await findRegistration();
      if (reg && reg.pushManager) sub = await reg.pushManager.getSubscription();
    } catch (_) {}
    return {
      supported: true,
      enabled: !!sub,
      permission: Notification.permission,
      configured,
    };
  }

  async function subscribe() {
    if (!isSupported()) throw new Error('Push notifications are not supported here');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notification permission denied');
    const keyRes = await fetch('/api/push/public-key', { credentials: 'same-origin' });
    const keyJson = await keyRes.json().catch(() => ({}));
    if (!keyRes.ok || !keyJson.publicKey) {
      throw new Error('Server VAPID keys are not configured yet (set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY)');
    }
    const reg = await ensureRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });
    }
    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    if (!saveRes.ok) throw new Error('Failed to save push subscription');
    return { ok: true, subscription: sub.toJSON() };
  }

  async function unsubscribe() {
    if (!isSupported()) return { ok: true };
    const reg = await findRegistration();
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    return { ok: true };
  }

  async function sendTest() {
    const r = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Could not send test notification');
    return j;
  }

  return {
    isSupported,
    urlBase64ToUint8Array,
    getStatus,
    subscribe,
    unsubscribe,
    sendTest,
  };
});