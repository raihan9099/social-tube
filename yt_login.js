const fs = require('fs');
const path = require('path');

const ENV_FILE = path.join(process.cwd(), '.env');
const DATA_ENV = path.join(process.cwd(), 'data', '.env');
const TOKEN_FILE = path.join(process.cwd(), 'data', 'token.json');

const PLACEHOLDERS = new Set(['', 'apnar-client-id', 'apnar-client-secret', 'YOUR_CLIENT_ID', 'YOUR_CLIENT_SECRET']);

function getCreds() {
  const procId = String(process.env.YT_CLIENT_ID || '').trim();
  const procSec = String(process.env.YT_CLIENT_SECRET || '').trim();
  if (procId && !PLACEHOLDERS.has(procId) && procSec && !PLACEHOLDERS.has(procSec)) {
    return { clientId: procId, clientSecret: procSec };
  }
  for (const p of [ENV_FILE, DATA_ENV]) {
    try {
      if (!fs.existsSync(p)) continue;
      const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
      let id = '', sec = '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq < 1) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if (v.length >= 2 && ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'"))) {
          v = v.slice(1, -1);
        }
        if (k === 'YT_CLIENT_ID') id = v;
        if (k === 'YT_CLIENT_SECRET') sec = v;
      }
      if (id && !PLACEHOLDERS.has(id) && sec && !PLACEHOLDERS.has(sec)) {
        return { clientId: id, clientSecret: sec };
      }
    } catch (e) {}
  }
  return null;
}

async function runDeviceLogin() {
  const creds = getCreds();
  if (!creds) {
    console.error('[yt-login] Error: YT_CLIENT_ID and YT_CLIENT_SECRET not found in root .env or data/.env');
    process.exit(1);
  }

  console.log('[yt-login] Requesting device authorization code from Google...');
  const res = await fetch('https://oauth2.googleapis.com/device/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: creds.clientId,
      scope: 'https://www.googleapis.com/auth/youtube.readonly',
    }).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.device_code) {
    console.error('[yt-login] Device code request failed:', data);
    process.exit(1);
  }

  console.log('\n==================================================');
  console.log('1. Open this link in your browser:');
  console.log('   ->', data.verification_url || data.verification_uri);
  console.log('2. Enter this code when prompted:');
  console.log('   ->', data.user_code);
  console.log('==================================================\n');

  let interval = (Number(data.interval) || 5) * 1000;
  const expiresAt = Date.now() + (Number(data.expires_in) || 1800) * 1000;

  while (Date.now() < expiresAt) {
    await new Promise((r) => setTimeout(r, interval));
    const tRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        device_code: data.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }).toString(),
    });
    const tData = await tRes.json().catch(() => ({}));
    if (tRes.ok && tData.access_token) {
      tData.obtained_at = Math.floor(Date.now() / 1000);
      fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
      fs.writeFileSync(TOKEN_FILE, JSON.stringify(tData, null, 2), { mode: 0o600 });
      console.log('[yt-login] Success! token.json saved to data/token.json');
      process.exit(0);
    }
    const err = tData.error;
    if (err === 'slow_down') {
      interval += 5000;
    } else if (err && err !== 'authorization_pending') {
      console.error('[yt-login] Authentication failed:', tData);
      process.exit(1);
    }
  }
  console.error('[yt-login] Device code expired.');
  process.exit(1);
}

runDeviceLogin();
