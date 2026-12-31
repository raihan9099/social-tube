'use strict';

/**
 * SocialTube Messenger Module (/messenger-theme.js)
 * ---------------------------------------------------------------------------
 * Replaces legacy messenger styling and consolidates:
 *   - Chat backgrounds, theme helpers & text style converter
 *   - Messenger base theme CSS (MSG_CSS), editor/typing/media CSS (EDITOR_CSS)
 *   - Sticker Studio & Sticker CSS imported from ./sticker.js
 *   - Smart SVG Text Effects & dedicated /api/effects/* routes imported from ./effect.js
 *   - All UI & composer icons imported from ./svg.js (zero inline SVG markup literals)
 *   - Full SPA renderer (renderMessenger + mClient) & Express routes (mountMessenger)
 */

const crypto = require('crypto');
const dns = require('dns');
const fs = require('fs');
const net = require('net');
const path = require('path');

let svgIcons = {};
try { svgIcons = require('./svg.js'); } catch (e) { svgIcons = {}; }
const UI_SVGS = (svgIcons && svgIcons.UI_SVGS) ? svgIcons.UI_SVGS : {};
const IG_SVGS = (svgIcons && svgIcons.IG_SVGS) ? svgIcons.IG_SVGS : {};

const { STICKER_CSS, createStickerMaker } = require('./sticker.js');
const _effectMod = require('./effect.js') || {};
const EFFECT_CSS = _effectMod.EFFECT_CSS || '';
const EFFECT_ALLOWED_SET = _effectMod.ALLOWED_TEXT_FX || new Set();
const mountEffects = _effectMod.mountEffects;
const _effectFactory = typeof _effectMod.createEffectsModule === 'function' ? _effectMod.createEffectsModule : null;
const normalizeFxServer = typeof _effectMod.normalizeFxId === 'function'
  ? _effectMod.normalizeFxId
  : (v) => String(v || '').trim().toLowerCase();

const SAFE_IMAGE_URL_RE = /^(?:\/uploads\/(?:img|bg)|\/chat-backgrounds\/bg)_[a-f0-9]+\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i;
const SAFE_THEME_URL_RE = /^\/themes\/[^/\\?#]+\.(png|jpe?g|webp|gif|bmp|avif)$/i;
function isSafeThemeUrl(url) {
  const raw = String(url || '').trim();
  if (!SAFE_THEME_URL_RE.test(raw)) return false;
  let dec = raw;
  try { dec = decodeURIComponent(raw); } catch (e) { return false; }
  if (dec.includes('..') || dec.includes('\0')) return false;
  const rest = dec.slice('/themes/'.length);
  return rest.length > 0 && !rest.includes('/') && !rest.includes('\\') && !rest.startsWith('.');
}

function isPrivateOrLocalIp(ipRaw) {
  let ip = String(ipRaw || '').trim().toLowerCase();
  if (!ip) return true;
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx >= 0) ip = ip.slice(0, zoneIdx);
  const ver = net.isIP(ip);
  if (ver === 4) {
    const parts = ip.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (/^fe[89ab][0-9a-f]:/i.test(ip) || /^f[cd][0-9a-f]{2}:/i.test(ip) || /^ff[0-9a-f]{2}:/i.test(ip)) return true;
    if (ip.startsWith('64:ff9b::') || ip.startsWith('2001:db8:')) return true;
    return false;
  }
  return true;
}

function validatePublicHttpsMediaUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || s.length > 2048 || /[\s\0<>]/.test(s)) return null;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '443') return null;
  const host = String(u.hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (net.isIP(host) && isPrivateOrLocalIp(host)) return null;
  return u;
}

async function resolvePublicHttpsMediaHost(hostname) {
  const cleanHost = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleanHost) throw new Error('Invalid media host');
  if (net.isIP(cleanHost)) {
    if (isPrivateOrLocalIp(cleanHost)) throw new Error('Blocked private media host');
    return true;
  }
  const addrs = await dns.promises.lookup(cleanHost, { all: true });
  if (!Array.isArray(addrs) || !addrs.length) throw new Error('Could not resolve media host');
  for (const rec of addrs) {
    if (!rec || !rec.address || isPrivateOrLocalIp(rec.address)) {
      throw new Error('Blocked private media IP address');
    }
  }
  return true;
}

function detectImageExtFromBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return { ext: 'gif', mime: 'image/gif' };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  const ftyp = buf.subarray(4, 12).toString('ascii');
  if (ftyp === 'ftypavif' || ftyp === 'ftypavis') return { ext: 'avif', mime: 'image/avif' };
  return null;
}

async function importRemoteKeyboardMedia(rawUrl, opts) {
  const uploadsDir = opts && opts.uploadsDir ? opts.uploadsDir : path.join(__dirname, 'data', 'uploads');
  const resolveMedia = opts && typeof opts.resolveMedia === 'function' ? opts.resolveMedia : null;
  const maxBytes = (opts && Number(opts.maxBytes)) || (12 * 1024 * 1024);
  let curUrl = rawUrl;
  let resp = null;
  let finalUrlObj = null;
  for (let hop = 0; hop < 4; hop++) {
    const parsed = validatePublicHttpsMediaUrl(curUrl);
    if (!parsed) throw new Error('Invalid external GIF or sticker URL');
    await resolvePublicHttpsMediaHost(parsed.hostname);
    const r = await fetch(parsed.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent': 'SocialTube-Messenger/1.0',
        'Accept': 'image/gif,image/webp,image/png,image/jpeg,image/avif,image/*;q=0.9,*/*;q=0.1',
      },
    });
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location');
      if (!loc) throw new Error('Invalid media redirect');
      try { curUrl = new URL(loc, parsed.href).href; } catch (e) { throw new Error('Invalid media redirect URL'); }
      continue;
    }
    resp = r;
    finalUrlObj = parsed;
    break;
  }
  if (!resp || !resp.ok || !finalUrlObj) {
    throw new Error('Could not fetch external GIF or sticker (' + (resp ? resp.status : 'timeout') + ')');
  }
  const cl = Number(resp.headers.get('content-length') || 0);
  if (Number.isFinite(cl) && cl > maxBytes) {
    throw new Error('External GIF or sticker exceeds 12 MB limit');
  }
  const ctHeader = String(resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const urlName = path.basename(finalUrlObj.pathname || '') || 'media';
  const ab = await resp.arrayBuffer();
  const buf = Buffer.from(ab);
  if (!buf.length) throw new Error('Empty image response');
  if (buf.length > maxBytes) throw new Error('External GIF or sticker exceeds 12 MB limit');

  const sniffed = detectImageExtFromBytes(buf);
  let resolved = sniffed ? { kind: 'image', ext: sniffed.ext, mime: sniffed.mime } : null;
  if (!resolved && resolveMedia) {
    const m = resolveMedia(ctHeader, urlName);
    if (m && m.kind === 'image') resolved = m;
  }
  if (!resolved) {
    const fallbackMimeMap = {
      'image/gif': { kind: 'image', ext: 'gif', mime: 'image/gif' },
      'image/webp': { kind: 'image', ext: 'webp', mime: 'image/webp' },
      'image/png': { kind: 'image', ext: 'png', mime: 'image/png' },
      'image/jpeg': { kind: 'image', ext: 'jpg', mime: 'image/jpeg' },
      'image/jpg': { kind: 'image', ext: 'jpg', mime: 'image/jpeg' },
      'image/avif': { kind: 'image', ext: 'avif', mime: 'image/avif' },
    };
    resolved = fallbackMimeMap[ctHeader] || null;
  }
  if (!resolved) throw new Error('Unsupported external image type');

  try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (e) {}
  const finalName = 'img_' + crypto.randomBytes(8).toString('hex') + '.' + resolved.ext;
  const tmpPath = path.join(uploadsDir, 'tmp_' + crypto.randomBytes(8).toString('hex'));
  const finalPath = path.join(uploadsDir, finalName);
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, finalPath);
  return { url: '/uploads/' + finalName, ext: resolved.ext, mime: resolved.mime, size: buf.length };
}
const DEFAULT_BG_URL = 'https://raw.githubusercontent.com/raihan9099/files-/main/theme_defoult.jpeg';

const BG_PRESETS = [
  { id: 'default', name: 'Calm Mist', lightCss: 'radial-gradient(circle at 14% 8%,rgba(147,197,253,.28),transparent 46%),radial-gradient(circle at 86% 92%,rgba(165,243,252,.26),transparent 48%),linear-gradient(160deg,#eaf1f8 0%,#e2ebf5 54%,#edf3f9 100%)', darkCss: 'radial-gradient(circle at 12% 8%,rgba(56,189,248,.11),transparent 46%),radial-gradient(circle at 88% 92%,rgba(99,102,241,.09),transparent 48%),#000000', swatch: 'linear-gradient(135deg,#bae6fd,#0369a1)' },
  { id: 'ocean-mist', name: 'Ocean Breeze', lightCss: 'linear-gradient(155deg,#e1f2fc 0%,#dbf1f4 52%,#e6effe 100%)', darkCss: 'linear-gradient(155deg,#071825 0%,#0b2537 52%,#0c1c30 100%)', swatch: 'linear-gradient(135deg,#38bdf8,#0284c7)' },
  { id: 'arctic-slate', name: 'Arctic Slate', lightCss: 'linear-gradient(160deg,#e4ebf4 0%,#d7e2ef 55%,#e2ecf6 100%)', darkCss: 'linear-gradient(160deg,#0d1420 0%,#141f30 55%,#0f1826 100%)', swatch: 'linear-gradient(135deg,#64748b,#1e293b)' },
  { id: 'sage-breeze', name: 'Eucalyptus', lightCss: 'linear-gradient(160deg,#e3f3ee 0%,#e6f4e9 55%,#ebf5f2 100%)', darkCss: 'linear-gradient(160deg,#071b17 0%,#0d2823 55%,#0a1d1b 100%)', swatch: 'linear-gradient(135deg,#34d399,#0f766e)' },
  { id: 'lavender-haze', name: 'Twilight Calm', lightCss: 'linear-gradient(160deg,#eceefa 0%,#e5e8f8 52%,#efedf9 100%)', darkCss: 'linear-gradient(160deg,#100f24 0%,#1a1836 52%,#121228 100%)', swatch: 'linear-gradient(135deg,#818cf8,#4f46e5)' },
  { id: 'glacier-frost', name: 'Glacier Frost', lightCss: 'radial-gradient(circle at 18% 15%,#d4f1f8,transparent 48%),radial-gradient(circle at 85% 80%,#dce5fc,transparent 48%),linear-gradient(160deg,#e9f3f9,#e3ecf7)', darkCss: 'radial-gradient(circle at 18% 15%,rgba(14,116,144,.32),transparent 48%),radial-gradient(circle at 85% 80%,rgba(59,130,246,.22),transparent 48%),linear-gradient(160deg,#08141e,#0e1b2c)', swatch: 'linear-gradient(135deg,#22d3ee,#3b82f6)' },
  { id: 'aurora-calm', name: 'Aurora Dusk', lightCss: 'radial-gradient(circle at 20% 20%,#d4f4ea,transparent 50%),radial-gradient(circle at 82% 78%,#e0e6fb,transparent 50%),linear-gradient(160deg,#e8f6f3,#ebeffb)', darkCss: 'radial-gradient(circle at 20% 20%,rgba(16,185,129,.25),transparent 50%),radial-gradient(circle at 82% 78%,rgba(99,102,241,.24),transparent 50%),linear-gradient(160deg,#071619,#0c1424)', swatch: 'linear-gradient(135deg,#10b981,#6366f1)' },
  { id: 'moonlit-sea', name: 'Moonlit Tide', lightCss: 'linear-gradient(160deg,#dce8f5 0%,#d0e0f2 55%,#e3ecf7 100%)', darkCss: 'linear-gradient(160deg,#050a14 0%,#0a182d 55%,#071224 100%)', swatch: 'linear-gradient(135deg,#0f172a,#1d4ed8)' },
  { id: 'cloud-stone', name: 'Cloud Stone', lightCss: 'linear-gradient(160deg,#eff3f7 0%,#e3e8ee 55%,#ecf0f5 100%)', darkCss: 'linear-gradient(160deg,#10151c 0%,#181e29 55%,#121721 100%)', swatch: 'linear-gradient(135deg,#94a3b8,#334155)' },
  { id: 'sunset-mist', name: 'Soft Horizon', lightCss: 'linear-gradient(160deg,#f5edf7 0%,#e8ecf8 52%,#e2f0f7 100%)', darkCss: 'linear-gradient(160deg,#1a1022 0%,#15172a 52%,#0e1b28 100%)', swatch: 'linear-gradient(135deg,#f472b6,#38bdf8)' },
  { id: 'pine-shadow', name: 'Nordic Pine', lightCss: 'linear-gradient(160deg,#e2f0ed 0%,#d8e7e2 55%,#e4eeeb 100%)', darkCss: 'linear-gradient(160deg,#081512 0%,#0f231e 55%,#0a1916 100%)', swatch: 'linear-gradient(135deg,#14b8a6,#064e3b)' },
  { id: 'deep-obsidian', name: 'Obsidian Quiet', lightCss: 'linear-gradient(160deg,#e6ebf0 0%,#dce3eb 100%)', darkCss: 'radial-gradient(circle at 20% 10%,rgba(56,189,248,.08),transparent 50%),#000000', swatch: 'linear-gradient(135deg,#1e293b,#000000)' },
];
const BG_PRESET_MAP = new Map(BG_PRESETS.map((p) => [p.id, p]));

function clampNum(v, lo, hi, fallback) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
}

function cleanChatBg(raw) {
  if (!raw || typeof raw !== 'object') return { kind: 'preset', id: 'default', image: null, blur: 0, dim: 18 };
  const blur = clampNum(raw.blur, 0, 24, 0);
  const dim = clampNum(raw.dim, 0, 85, 22);
  const imgStr = typeof raw.image === 'string' ? raw.image.trim() : '';
  if ((raw.kind === 'theme' || raw.kind === 'image') && isSafeThemeUrl(imgStr)) {
    return { kind: 'theme', id: 'theme', image: imgStr, blur, dim };
  }
  const safeImg = SAFE_IMAGE_URL_RE.test(imgStr) ? imgStr : null;
  if (raw.kind === 'image' && safeImg) return { kind: 'image', id: 'custom', image: safeImg, blur, dim };
  const rawId = typeof raw.id === 'string' ? raw.id.trim().slice(0, 32) : 'default';
  const preset = BG_PRESET_MAP.get(rawId) || BG_PRESET_MAP.get('default');
  return { kind: 'preset', id: preset.id, image: null, blur, dim };
}

function cleanTheme(t) {
  const obj = t && typeof t === 'object' ? t : null;
  const img = obj && typeof obj.image === 'string' && /^(?:\/uploads\/bg|\/chat-backgrounds\/bg)_[a-f0-9]+\.(jpg|jpeg|png|webp|gif)$/i.test(obj.image) ? obj.image : null;
  return { image: img, dim: clampNum(obj ? obj.dim : undefined, 0, 85, 35), blur: clampNum(obj ? obj.blur : undefined, 0, 20, 0) };
}

function cleanYtShortMsg(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawUrl = String(raw.url || '').trim();
  const rawId = String(raw.id || '').trim();
  let id = /^[A-Za-z0-9_-]{11}$/.test(rawId) ? rawId : '';
  let isLive = !!(raw.isLive || raw.live);
  let u = null;
  if (rawUrl) {
    try { u = new URL(rawUrl); } catch (e) { return null; }
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    const okHost = h === 'youtu.be' || h === 'www.youtu.be' || h === 'youtube.com' || h === 'www.youtube.com' || h === 'm.youtube.com' || h === 'music.youtube.com';
    if (!okHost) return null;
    const p = u.pathname || '/';
    if (/^\/live\//i.test(p)) isLive = true;
    if (!id) {
      let m = null;
      if (h === 'youtu.be' || h === 'www.youtu.be') {
        m = /^\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(p);
      } else {
        m = /^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/i.exec(p);
      }
      if (m) id = m[1];
      else {
        const vq = u.searchParams.get('v') || '';
        if (/^[A-Za-z0-9_-]{11}$/.test(vq)) id = vq;
      }
    }
  }
  if (!id) return null;
  let thumb = '';
  if (raw.thumb) {
    try {
      const tu = new URL(String(raw.thumb).trim());
      if (tu.protocol === 'https:' && !tu.username && !tu.password) {
        const th = tu.hostname.toLowerCase();
        if (/^(?:i\d*\.ytimg\.com|img\.youtube\.com|yt3\.ggpht\.com|yt3\.googleusercontent\.com)$/i.test(th)) {
          thumb = tu.toString().slice(0, 600);
        }
      }
    } catch (e) { /* ignore bad thumb */ }
  }
  if (!thumb) thumb = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
  const author = String(raw.author || raw.channel || '').replace(/^@+/, '').trim().slice(0, 64);
  const canonUrl = isLive ? ('https://www.youtube.com/live/' + id) : ('https://www.youtube.com/shorts/' + id);
  return {
    id,
    url: canonUrl,
    title: String(raw.title || raw.caption || (isLive ? 'YouTube Live Short' : 'YouTube Short')).trim().slice(0, 180),
    author,
    thumb,
    duration: isLive ? 0 : Math.max(0, Math.min(Math.round(Number(raw.duration) || 0), 3600)),
    views: Math.max(0, Math.round(Number(raw.views) || 0)),
    likes: Math.max(0, Math.round(Number(raw.likes) || 0)),
    isLive,
  };
}

// ================= text style converter =================
const MATH = {
  bold: [0x1D400, 0x1D41A, 0x1D7CE], italic: [0x1D434, 0x1D44E, null], boldItalic: [0x1D468, 0x1D482, 0x1D7CE],
  script: [0x1D49C, 0x1D4B6, null], boldScript: [0x1D4D0, 0x1D4EA, null], fraktur: [0x1D504, 0x1D51E, null],
  double: [0x1D538, 0x1D552, 0x1D7D8], sans: [0x1D5A0, 0x1D5BA, 0x1D7E2], sansBold: [0x1D5D4, 0x1D5EE, 0x1D7EC],
  mono: [0x1D670, 0x1D68A, 0x1D7F6], wide: [0xFF21, 0xFF41, 0xFF10],
};
const MATH_EXC = {
  italic: { h: 0x210E },
  script: { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B, e: 0x212F, g: 0x210A, o: 0x2134 },
  fraktur: { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 },
  double: { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 },
};
const LOW = 'abcdefghijklmnopqrstuvwxyz';
const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SMALLCAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
const FLIP_LOW = 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz';
const FLIP_UP = '∀qƆpƎℲפHIſʞ˥WNOԀQɹS┴∩ΛMX⅄Z';
const FLIP_DIG = '0ƖᄅƐㄣϛ9ㄥ86';
const FLIP_PUNCT = { '?': '¿', '!': '¡', '.': '˙', ',': "'", '(': ')', ')': '(' };

function mapMath(text, style) {
  const r = MATH[style];
  const ex = MATH_EXC[style] || {};
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (ex[ch]) out += String.fromCodePoint(ex[ch]);
    else if (cp >= 65 && cp <= 90) out += String.fromCodePoint(r[0] + cp - 65);
    else if (cp >= 97 && cp <= 122) out += String.fromCodePoint(r[1] + cp - 97);
    else if (r[2] && cp >= 48 && cp <= 57) out += String.fromCodePoint(r[2] + cp - 48);
    else out += ch;
  }
  return out;
}

const STYLE_LIST = [
  ['normal', 'Normal'], ['bold', 'Bold'], ['italic', 'Italic'], ['boldItalic', 'Bold italic'], ['script', 'Script'],
  ['boldScript', 'Bold script'], ['fraktur', 'Fraktur'], ['double', 'Double struck'], ['sans', 'Sans'], ['sansBold', 'Sans bold'],
  ['mono', 'Monospace'], ['circled', 'Bubble'], ['wide', 'Wide'], ['smallcaps', 'Small caps'], ['upside', 'Upside down'],
  ['strike', 'Strikethrough'], ['underline', 'Underline'],
];
const COMB = /[\u0332\u0333\u0335\u0336\u0337\u0338\u0305]/g;
const REVMAP = new Map();
for (let i = 0; i < 26; i++) {
  [[SMALLCAPS[i], LOW[i]], [FLIP_LOW[i], LOW[i]], [FLIP_UP[i], UP[i]]].forEach(([from, to]) => {
    if (from.charCodeAt(0) > 127) REVMAP.set(from, to);
  });
}

function toNormal(text) {
  let out = '';
  for (const ch of String(text).replace(COMB, '')) {
    const cp = ch.codePointAt(0);
    if ((cp >= 0x1D400 && cp <= 0x1D7FF) || (cp >= 0xFF01 && cp <= 0xFF5E) || (cp >= 0x2460 && cp <= 0x24FF) || (cp >= 0x2100 && cp <= 0x214F) || (cp >= 0x1F130 && cp <= 0x1F189)) out += ch.normalize('NFKC');
    else if (REVMAP.has(ch)) out += REVMAP.get(ch);
    else out += ch;
  }
  return out;
}

function convertText(text, style) {
  text = String(text == null ? '' : text).slice(0, 2000);
  if (style === 'normal') return toNormal(text);
  if (MATH[style]) return mapMath(toNormal(text), style);
  const t = toNormal(text);
  let out = '';
  if (style === 'circled') {
    for (const ch of t) {
      const cp = ch.codePointAt(0);
      if (cp >= 65 && cp <= 90) out += String.fromCodePoint(0x24B6 + cp - 65);
      else if (cp >= 97 && cp <= 122) out += String.fromCodePoint(0x24D0 + cp - 97);
      else if (cp === 48) out += String.fromCodePoint(0x24EA);
      else if (cp >= 49 && cp <= 57) out += String.fromCodePoint(0x2460 + cp - 49);
      else out += ch;
    }
    return out;
  }
  if (style === 'smallcaps') {
    for (const ch of t) { const i = LOW.indexOf(ch); out += i >= 0 ? SMALLCAPS[i] : ch; }
    return out;
  }
  if (style === 'upside') {
    const chars = Array.from(t).map((ch) => {
      let i = LOW.indexOf(ch); if (i >= 0) return FLIP_LOW[i];
      i = UP.indexOf(ch); if (i >= 0) return FLIP_UP[i];
      i = '0123456789'.indexOf(ch); if (i >= 0) return FLIP_DIG[i];
      return FLIP_PUNCT[ch] || ch;
    });
    return chars.reverse().join('');
  }
  if (style === 'strike' || style === 'underline') {
    const mark = style === 'strike' ? '\u0336' : '\u0332';
    for (const ch of t) out += /\s/.test(ch) ? ch : ch + mark;
    return out;
  }
  return t;
}

const MSG_CSS = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:root{--bg:#ffffff;--sf:#f8fafc;--s2:#edf2f7;--tx:#0f1d2e;--mu:#64748b;--ln:#dbe4ef;--c:#0084ff;--shd:0 4px 18px rgba(15,29,46,.08)}
html[data-theme=dark]{--bg:#000000;--sf:#06080d;--s2:#0b0e15;--tx:#f4f8ff;--mu:#8c9ab2;--ln:rgba(190,218,255,.13);--c:#0a84ff;--shd:0 8px 28px rgba(0,0,0,.85),0 0 22px rgba(56,189,248,.06),inset 0 1px 0 rgba(255,255,255,.08)}
html[data-font=siliguri] body,html[data-font=siliguri] button,html[data-font=siliguri] input,html[data-font=siliguri] textarea,html[data-font=siliguri] select{font-family:"Hind Siliguri","Noto Sans Bengali","Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
html[data-font=bengali] body,html[data-font=bengali] button,html[data-font=bengali] input,html[data-font=bengali] textarea,html[data-font=bengali] select{font-family:"Noto Sans Bengali","Hind Siliguri","Inter",-apple-system,sans-serif}
html[data-font=devanagari] body,html[data-font=devanagari] button,html[data-font=devanagari] input,html[data-font=devanagari] textarea,html[data-font=devanagari] select{font-family:"Noto Sans Devanagari","Inter",-apple-system,sans-serif}
html[data-font=inter] body,html[data-font=inter] button,html[data-font=inter] input,html[data-font=inter] textarea,html[data-font=inter] select{font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
html[data-font=system] body,html[data-font=system] button,html[data-font=system] input,html[data-font=system] textarea,html[data-font=system] select{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
body{margin:0;color:var(--tx);background:var(--bg);font-size:15px;line-height:1.4;overscroll-behavior:none}
a{color:var(--c)}
button,input,textarea,select{font:inherit;color:inherit}
.hide{display:none!important}
#app{position:fixed;inset:0;top:0!important;bottom:0!important;left:0!important;right:0!important;width:100%!important;height:100%!important;overflow:hidden;background:var(--bg);transform:none!important;transition:none!important}
.page{position:absolute;inset:0;top:0!important;bottom:0!important;left:0!important;right:0!important;width:100%!important;height:100%!important;display:flex;flex-direction:column;background:var(--bg);transform:translateX(100%);transition:transform .24s cubic-bezier(.22,1,.36,1);pointer-events:none;overflow:hidden}
#home.page{transform:none;pointer-events:auto}
.page.on{transform:translateX(0);pointer-events:auto}
.bar{flex:0 0 auto;min-height:56px;padding:calc(env(safe-area-inset-top,0px) + 6px) 10px 6px;display:flex;align-items:center;gap:8px;background:var(--sf);border-bottom:1px solid var(--ln);z-index:10}
.bar h1{margin:0;font-size:21px;font-weight:800;letter-spacing:-.4px}
.bar .grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib{width:38px;height:38px;border:0;border-radius:50%;background:var(--s2);color:var(--tx);display:grid;place-items:center;cursor:pointer;padding:0;flex:none;text-decoration:none}
.ib.t{background:transparent;color:var(--c,#0084ff)}
.ib:active{transform:scale(.92)}
.srch{flex:0 0 auto;padding:8px 14px 4px}
.srch>div{display:flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:20px;background:var(--s2)}
.srch input{flex:1;min-width:0;border:0;background:transparent;outline:0;font-size:15px}
.srch span{display:inline-flex;color:var(--mu)}
#tabc{flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
#tabc h4{margin:16px 16px 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--mu)}
.ar{display:flex;align-items:flex-end;gap:12px;overflow-x:auto;padding:12px 14px;scrollbar-width:none}
.ar::-webkit-scrollbar{display:none}
.ai{position:relative;flex:none;width:66px;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;text-align:center}
.ai small{font-size:12px;color:var(--mu);max-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ai .nt{position:relative;max-width:74px;padding:4px 8px;border-radius:12px;font-size:11px;line-height:1.2;background:var(--sf);color:var(--tx);border:1px solid var(--ln);box-shadow:0 3px 10px rgba(0,0,0,.08);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:-4px;z-index:2}
.ai .nt.ghost{color:var(--mu);font-style:normal}
.av{position:relative;display:inline-grid;place-items:center;width:var(--s,40px);height:var(--s,40px);border-radius:50%;color:#fff;font-weight:700;font-size:calc(var(--s,40px) * .4);flex:none;overflow:visible;user-select:none}
.av img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
.av.av-bot{border-radius:50%!important;background:transparent!important}
.av.av-bot img{width:100%;height:100%;aspect-ratio:1/1;border-radius:50%!important;object-fit:contain!important;background:transparent!important}
.av .dot{position:absolute;right:0;bottom:0;width:calc(var(--s,40px) * .28);height:calc(var(--s,40px) * .28);min-width:9px;min-height:9px;border-radius:50%;background:#31a24c;border:2px solid var(--bg)}
.avs{width:28px;flex:none;display:inline-block}
.th{display:flex;align-items:center;gap:12px;padding:9px 14px;cursor:pointer}
.th .mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.th .mid b{font-size:15.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.th .mid span{font-size:13.5px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
.th .mid em{font-style:normal;opacity:.75;flex:none;font-size:12px}
.th .ud{width:10px;height:10px;border-radius:50%;background:var(--c);flex:none}
.tabs{flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);height:calc(58px + env(safe-area-inset-bottom,0px));padding-bottom:env(safe-area-inset-bottom,0px);background:var(--sf);border-top:1px solid var(--ln)}
.tabs button{position:relative;border:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;color:var(--mu);cursor:pointer}
.tabs button .i{display:inline-flex;line-height:1}
.tabs button.on{color:var(--c)}
.tabs button .bdg{position:absolute;top:5px;left:50%;margin-left:6px;min-width:17px;height:17px;padding:0 5px;border-radius:999px;background:#fa383e;color:#fff;font-size:10px;font-weight:700;font-style:normal;display:grid;place-items:center}
.empty{padding:40px 24px;text-align:center;color:var(--mu)}
.empty p{margin:0 0 6px;font-size:17px;font-weight:700;color:var(--tx)}
.center{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px 16px;gap:6px}
.center h2,.center p{margin:0}
.center p{color:var(--mu)}
.pacts{display:flex;justify-content:center;gap:10px;padding:12px 16px}
.pill{height:38px;padding:0 16px;border:0;border-radius:999px;background:var(--s2);color:var(--tx);font-size:13.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
.pill.pri{background:var(--c);color:#fff}
.pill.dng{background:#f02849;color:#fff}
.btn{border:1px solid var(--ln);background:var(--s2);color:var(--tx);border-radius:10px;cursor:pointer}
.tagp{display:block;font-size:12px;color:var(--mu);margin:8px 4px 4px}
.mecard{display:flex;align-items:center;gap:14px;padding:16px;margin:10px 14px;border-radius:18px;background:var(--sf);border:1px solid var(--ln);cursor:pointer}
.mecard .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.mecard small{color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr{display:flex;align-items:center;gap:12px;padding:12px 16px;cursor:pointer;color:var(--tx)}
.sr .ico{width:36px;height:36px;border-radius:50%;background:var(--s2);display:grid;place-items:center;flex:none;font-size:18px}
.sr .grow{flex:1;min-width:0;font-weight:600}
.sr .grow small{display:block;font-size:12px;font-weight:400;color:var(--mu)}
.sr select{height:34px;border-radius:10px;border:1px solid var(--ln);background:var(--s2);padding:0 10px;font-size:13px}
.seg{display:inline-flex;padding:3px;border-radius:10px;background:var(--s2);gap:2px}
.seg button{border:0;background:transparent;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:600;color:var(--mu);cursor:pointer}
.seg button.on{background:var(--sf);color:var(--tx);box-shadow:0 1px 3px rgba(0,0,0,.15)}
.sw{appearance:none;width:44px;height:26px;border-radius:999px;background:var(--s2);border:1px solid var(--ln);position:relative;cursor:pointer;flex:none;transition:background .15s}
.sw::after{content:"";position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s}
.sw:checked{background:var(--c);border-color:var(--c)}
.sw:checked::after{transform:translateX(18px)}
.scroll{flex:1 1 0%;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
.cover{position:relative;height:150px;background-size:cover;background-position:center;cursor:pointer}
.cover .chg{position:absolute;right:12px;bottom:12px;padding:6px 12px;border-radius:999px;background:rgba(0,0,0,.62);color:#fff;font-size:12px;font-weight:600}
.phead{display:flex;flex-direction:column;align-items:center;text-align:center;margin-top:-52px;padding:0 16px 8px;gap:4px}
.phead h2{margin:6px 0 0;font-size:21px}
.phead p{margin:0;color:var(--mu);font-size:13.5px}
.phead .bio{color:var(--tx);margin-top:4px;max-width:420px}
.plist{padding:6px 0 24px}
.dr{display:flex;align-items:center;gap:12px;padding:10px 16px}
.dr i{width:34px;height:34px;border-radius:10px;background:var(--s2);font-style:normal}
.dr small{display:block;font-size:11.5px;color:var(--mu)}
.form{padding:12px 16px 32px;display:flex;flex-direction:column;gap:12px}
.form label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:600;color:var(--mu)}
.form input,.form textarea,.form select,.f{width:100%;border:1px solid var(--ln);border-radius:12px;background:var(--s2);padding:10px 12px;font-size:15px;color:var(--tx);outline:0}
.who{display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer}
.who .grow{flex:1;min-width:0}
.who b,.who small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cmsgs{flex:1 1 0%;min-height:0;overflow-y:auto;padding:10px 10px 8px;display:flex;flex-direction:column;gap:4px}
.sep{align-self:center;font-size:11.5px;color:var(--mu);margin:10px 0 4px;font-weight:600}
.rw{display:flex;align-items:flex-end;gap:6px;max-width:100%;transition:transform .12s ease}
.rw.me{justify-content:flex-end}
.rw.ot{justify-content:flex-start}
.rw.pnd{opacity:.68}
.rw.flash .bub{box-shadow:0 0 0 3px rgba(0,132,255,.45)!important}
.stack{display:flex;flex-direction:column;gap:4px;max-width:78vw;min-width:0}
.rw.me .stack{align-items:flex-end}
.rw.ot .stack{align-items:flex-start}
.bub{position:relative;padding:9px 13px;border-radius:18px;font-size:15px;line-height:1.36;word-break:break-word;background:var(--s2);color:var(--tx)}
.bub.nb{background:transparent!important;padding:0!important;border:0!important;box-shadow:none!important}
.bub.big{background:transparent!important;padding:2px 4px!important;border:0!important;box-shadow:none!important;font-size:38px;line-height:1.15}
.bub .ed{display:inline-block;margin-left:6px;font-size:10.5px;opacity:.7}
.bub .pic{display:block;width:auto;max-width:200px;max-height:220px;border-radius:18px;object-fit:cover;cursor:pointer}
.bub .stk{display:block;width:140px;height:140px;border-radius:18px;object-fit:contain;aspect-ratio:1/1}
.bub .se{font-size:60px;line-height:1;width:84px;height:84px;display:flex;align-items:center;justify-content:center}
.bub .gifm{display:block;width:140px;height:140px;max-width:140px;max-height:140px;border-radius:18px;object-fit:cover;aspect-ratio:1/1}
.rq{padding:6px 10px;border-radius:12px;background:var(--s2);font-size:12.5px;cursor:pointer;max-width:72vw}
.rx{align-self:flex-end;margin-top:-6px;padding:2px 7px;border-radius:999px;background:var(--sf);border:1px solid var(--ln);font-size:12.5px;box-shadow:0 2px 6px rgba(0,0,0,.12);cursor:pointer}
.rw.ot .rx{align-self:flex-start}
.sts{align-self:flex-end;font-size:11px;color:var(--mu);padding:1px 4px 2px;display:flex;align-items:center;justify-content:flex-end;gap:4px}
.nofr{padding:14px 16px;text-align:center;border-top:1px solid var(--ln);background:var(--sf)}
.nofr p{margin:0 0 6px;font-size:13.5px;color:var(--mu)}
.ctx{display:flex;align-items:center;gap:10px;padding:8px 14px;border-top:1px solid var(--ln);background:var(--sf)}
.ctx>div{flex:1;min-width:0}
.ctx b,.ctx span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ctx b{font-size:12px;color:var(--c)}
.ctx span{font-size:13px;color:var(--mu)}
.comp{display:flex;align-items:center;gap:6px;padding:8px 10px;border-top:1px solid var(--ln);background:var(--sf)}
.inw{flex:1;min-width:0;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:22px;background:var(--s2)}
.cb{width:34px;height:34px;border:0;border-radius:50%;background:transparent;color:var(--c);display:grid;place-items:center;cursor:pointer;padding:0;flex:none}
.panel{border-top:1px solid var(--ln);background:var(--sf);display:flex;flex-direction:column}
.pbody{flex:1;min-height:0;overflow-y:auto}
.ptabs{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--ln)}
.ptabs button{border:0;background:transparent;height:42px;color:var(--mu);font-weight:600;cursor:pointer}
.ptabs button.on{color:var(--c)}
.gs{display:flex;align-items:center;gap:6px;padding:8px 10px 0}
.gs .stk-fav-btn{flex:0 0 auto;width:34px;height:34px;border-radius:10px;border:1px solid var(--ln);background:var(--s2);color:var(--tx);display:grid;place-items:center;cursor:pointer;padding:0}
.gs .stk-fav-btn.on{color:#f59e0b;border-color:#f59e0b;background:rgba(245,158,11,.12)}
.gq{flex:1;min-width:0;width:100%;height:34px;border-radius:10px;border:1px solid var(--ln);background:var(--s2);padding:0 12px;outline:0;font-size:13.5px}
.gres{padding:8px}
.gg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.gg img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:14px;cursor:pointer;background:var(--s2)}
.gif-cell{position:relative;aspect-ratio:1/1;border-radius:14px;overflow:hidden;background:var(--s2)}
.gif-go{display:block;width:100%;height:100%;padding:0;margin:0;border:0;background:transparent;cursor:pointer}
.gif-go img{width:100%;height:100%;aspect-ratio:1/1;object-fit:cover;display:block;border-radius:14px}
.gif-fav{position:absolute;top:4px;right:4px;z-index:2;width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,.26);background:rgba(15,23,42,.68);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;backdrop-filter:blur(4px)}
.gif-fav.on{background:rgba(245,158,11,.94);color:#fff;border-color:rgba(255,255,255,.65)}
.stk-sec{padding:10px 12px 6px;font-size:13px;font-weight:700;color:var(--tx);letter-spacing:-.1px}
.stk-add-tile{display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;border-radius:14px;border:0;background:var(--s2);color:var(--tx);cursor:pointer;padding:0}
.stk-add-tile:active{transform:scale(.94)}
.stk-gif-tag{position:absolute;left:4px;bottom:4px;z-index:2;padding:1px 5px;border-radius:5px;background:rgba(15,23,42,.78);color:#fff;font-size:9px;font-weight:800;letter-spacing:.35px;pointer-events:none;border:1px solid rgba(255,255,255,.2)}
.stk-gif-cell .stk-go{padding:0!important;overflow:hidden;border-radius:14px}
.stk-gif-cell .stk-go img{width:100%!important;height:100%!important;object-fit:cover!important;border-radius:14px}
.sheetw{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.48);display:flex;align-items:flex-end;justify-content:center;opacity:0;pointer-events:none;transition:opacity .18s ease}
.sheetw.on{opacity:1;pointer-events:auto}
.sheet{width:100%;max-width:520px;background:var(--sf);color:var(--tx);border-radius:22px 22px 0 0;padding:16px 14px calc(env(safe-area-inset-bottom,0px) + 16px);transform:translateY(24px);transition:transform .2s ease;max-height:88vh;overflow-y:auto}
.sheetw.on .sheet{transform:translateY(0)}
.sheet h3{margin:0 4px 12px;font-size:17px}
.sheet.viewer{max-width:none;width:100%;height:100%;max-height:none;border-radius:0;background:rgba(0,0,0,.96);display:grid;place-items:center;padding:16px}
.sheet.viewer .ib[data-x="close"]{position:fixed;top:calc(env(safe-area-inset-top,0px) + 12px);right:14px;z-index:12;background:rgba(255,255,255,.16);color:#fff}
.sheet.viewer img{max-width:96vw;max-height:84vh;border-radius:12px;object-fit:contain}
.menu{display:flex;flex-direction:column;gap:4px}
.menu button{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border:0;border-radius:12px;background:transparent;font-size:15px;font-weight:600;cursor:pointer;text-align:left}
.menu button:hover{background:var(--s2)}
.menu button.dng{color:#f02849}
.rxbar{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:6px 4px 10px;border-bottom:1px solid var(--ln);margin-bottom:6px}
.rxbar button.sel{background:var(--s2)!important;box-shadow:inset 0 0 0 1.5px var(--c)}
.cols{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;padding:8px 6px}
.cols button{width:42px;height:42px;border-radius:50%;border:3px solid transparent;cursor:pointer;margin:auto}
.cols button.sel{border-color:var(--tx);transform:scale(1.1)}
.stl{display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow-y:auto}
.stl button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;padding:10px 12px;border:1px solid var(--ln);border-radius:12px;background:var(--s2);text-align:left;cursor:pointer}
.stl small{font-size:11px;color:var(--mu)}
.photos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:0 14px 12px}
.photos img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;cursor:pointer}
#offline{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translateX(-50%);z-index:400;padding:5px 14px;border-radius:999px;background:#ef4444;color:#fff;font-size:12px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.3)}
#banner{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:50%;transform:translate(-50%,-140%);width:calc(100% - 24px);max-width:440px;z-index:420;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:16px;background:var(--sf);border:1px solid var(--ln);box-shadow:var(--shd);cursor:pointer;transition:transform .22s ease;pointer-events:none}
#banner.on{transform:translate(-50%,0);pointer-events:auto}
#banner .grow{flex:1;min-width:0}
#banner b,#banner span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 74px);transform:translate(-50%,16px);opacity:0;pointer-events:none;z-index:450;padding:9px 16px;border-radius:999px;background:rgba(15,23,42,.92);color:#fff;font-size:13px;font-weight:600;transition:opacity .18s,transform .18s;max-width:88vw;text-align:center}
#toast.on{opacity:1;transform:translate(-50%,0)}
`;
// =====================================================================
//                    EDITOR, MEDIA, TYPING & COMPOSER CSS
// =====================================================================
const EDITOR_CSS = `
.inw .ta{flex:1;min-width:0;outline:0;height:auto!important;max-height:120px;min-height:40px;padding:9px 0;line-height:22px;font-size:16px;overflow-y:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text;cursor:text;touch-action:manipulation;overscroll-behavior:contain}
.inw .ta:empty::before{content:attr(data-ph);color:var(--mu);pointer-events:none}
.inw .ta .em{vertical-align:-.3em}
.gcard{min-width:220px;max-width:270px;padding:14px;border-radius:18px;background:linear-gradient(135deg,rgba(79,107,255,.16),rgba(124,77,255,.16));border:1px solid rgba(124,77,255,.4)}
.gcard .gh{font-weight:800;font-size:16px}
.gcard .gb{margin-top:4px;font-weight:600}
.gcard .gs{margin-top:2px;color:var(--mu);font-size:13px}
.gcard .pill{margin-top:10px;width:100%;justify-content:center;height:38px}
.page.ludo{overflow:hidden;background:var(--bg,#fff)}
.page.ludo .lf{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--bg,#fff)}
.page.militia{overflow:hidden;background:#0e1217}
.page.militia .lf{position:absolute;inset:0;width:100%;height:100%;border:0;background:#0e1217}
.ai-fab{position:absolute;right:20px;bottom:calc(132px + env(safe-area-inset-bottom,0px));z-index:25;width:58px;height:58px;padding:0;border-radius:50%;border:2.5px solid #fff;background:linear-gradient(135deg,#0084ff,#8b5cf6,#ec4899);box-shadow:0 6px 22px rgba(0,132,255,.42),0 2px 8px rgba(0,0,0,.22);display:grid;place-items:center;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .12s ease,box-shadow .18s ease}
.ai-fab:active{transform:scale(.92)}
.ai-fab .av{width:100%!important;height:100%!important;--s:53px!important;border-radius:50%;pointer-events:none}
.ai-fab .av img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.ai-fab-ring{position:absolute;inset:-3px;border-radius:50%;border:2px solid rgba(139,92,246,.55);pointer-events:none}
.ai-fab.has-av{width:64px;height:64px;border-radius:50%;border:0;background:transparent;box-shadow:none;overflow:visible}
.ai-fab.has-av .ai-fab-ring{display:none}
.ai-fab.has-av .av{width:100%!important;height:100%!important;--s:64px!important;border-radius:50%!important;background:transparent!important;overflow:hidden;pointer-events:none}
.ai-fab.has-av .av img{width:100%;height:100%;aspect-ratio:1/1;border-radius:50%!important;object-fit:contain!important;background:transparent!important;filter:drop-shadow(0 4px 10px rgba(0,0,0,.26))}
.ai-fab.has-av .ai-fab-dot{right:2px;bottom:2px}
.ai-fab-dot{position:absolute;right:1px;bottom:1px;width:14px;height:14px;border-radius:50%;background:#31a24c;border:2.5px solid #fff;pointer-events:none}
.ai-fab-bdg{position:absolute;top:-3px;right:-3px;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:#fa383e;color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;border:2px solid #fff;pointer-events:none}
.ai-fab-bdg.hide{display:none}
.ai-fab-tag{position:absolute;left:50%;bottom:-19px;transform:translateX(-50%);padding:2px 7px;border-radius:999px;background:rgba(15,23,42,.88);color:#fff;font-size:9px;font-weight:700;letter-spacing:.1px;white-space:nowrap;pointer-events:none;box-shadow:0 2px 6px rgba(0,0,0,.22)}
.up-badge{background:#0084ff;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;margin-left:8px}
.up-meta{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(128,128,128,.2);font-size:13px}
.up-notes{white-space:pre-wrap;font-size:13px;line-height:1.5;color:var(--mu);background:rgba(128,128,128,.12);padding:10px 12px;border-radius:12px;margin:12px 0;max-height:180px;overflow:auto}
.shcard{width:220px;max-width:74vw;border-radius:16px;overflow:hidden;background:#0e0e12;border:1px solid rgba(255,255,255,.14);color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.28)}
.shcard-med{position:relative;width:100%;aspect-ratio:9/12;background:linear-gradient(135deg,#18181f,#2a1016);overflow:hidden;display:grid;place-items:center}
.shcard-med img{width:100%;height:100%;object-fit:cover;display:block}
.shcard-badge{position:absolute;left:8px;top:8px;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:rgba(0,0,0,.74);font-size:11px;font-weight:700;color:#fff}
.shcard-badge.live{background:#ff0033;color:#fff}
.shcard-badge.live i{width:6px;height:6px;border-radius:50%;background:#fff;animation:shLivePulse 1.2s ease-in-out infinite}
@keyframes shLivePulse{0%,100%{opacity:1}50%{opacity:.35}}
.shcard-dur{position:absolute;right:8px;bottom:8px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.7);font-size:11px;font-weight:600;color:#fff}
.shcard-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:48px;height:48px;border-radius:50%;background:rgba(0,0,0,.58);border:1.5px solid rgba(255,255,255,.55);color:#fff;display:grid;place-items:center;padding-left:2px}
.shcard-play svg,.shcard-badge svg{display:block;flex:none}
.shcard-meta{padding:9px 10px 10px}
.shcard-au{font-weight:700;font-size:12.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.shcard-ttl{font-size:12px;color:rgba(255,255,255,.78);margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35}
.shcard-acts{display:flex;gap:6px;margin-top:8px}
.shcard-acts button{flex:1;height:30px;border:0;border-radius:9px;font-size:11.5px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}
.shcard-acts button.pri{background:#ff0033;color:#fff}
.shv{position:fixed;inset:0;z-index:999;background:#000;color:#fff;display:flex;flex-direction:column}
.shv-top{position:absolute;left:0;right:0;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 12px;background:linear-gradient(180deg,rgba(0,0,0,.82),transparent)}
.shv-top b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14.5px;display:inline-flex;align-items:center;gap:6px}
.shv-top button{width:38px;height:38px;border:0;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none}
.shv-stage{flex:1;position:relative;display:grid;place-items:center;background:#000;overflow:hidden}
.shv-stage iframe{width:100%;height:100%;border:0;background:#000}
.shv-bot{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(0deg,rgba(0,0,0,.88),transparent);display:flex;flex-direction:column;gap:8px}
.shv-bot p{margin:0;font-size:13px;color:rgba(255,255,255,.92);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.shv-bot .shv-row{display:flex;gap:8px}
.shv-bot .shv-row button,.shv-bot .shv-row a{flex:1;height:38px;border:0;border-radius:11px;display:grid;place-items:center;text-decoration:none;font-size:13px;font-weight:700;background:rgba(255,255,255,.16);color:#fff;cursor:pointer}
.shv-bot .shv-row button.pri{background:#ff0033;color:#fff}
.gcard .gh,.gcard .gb,.gcard .gs{display:flex;align-items:center;gap:5px}
.bal-ico{display:inline-flex;align-items:center;gap:3px;color:var(--mu);font-weight:400;vertical-align:middle}
.dr i{display:inline-flex;align-items:center;justify-content:center;color:var(--c,#0084ff)}.dr i svg{display:block;flex:none}
html[data-theme=light]{color-scheme:light}
html[data-theme=dark]{color-scheme:dark}
select{color-scheme:inherit}
select option,select optgroup,.sm-row select option,.sm-row select optgroup{background:#ffffff;color:#111827}
html[data-theme=dark] select option,html[data-theme=dark] select optgroup,html[data-theme=dark] .sm-row select option,html[data-theme=dark] .sm-row select optgroup{background:#1c212b;color:#f3f4f6}
html[data-theme=light] .rw .bub.del,html[data-theme=light] .rw.me .bub.del,html[data-theme=light] .rw.ot .bub.del{background:#f1f3f6!important;color:#475569!important;border:1px dashed rgba(15,23,42,.28)!important;box-shadow:0 1px 4px rgba(15,23,42,.1)!important;font-style:italic}
html[data-theme=dark] .rw .bub.del,html[data-theme=dark] .rw.me .bub.del,html[data-theme=dark] .rw.ot .bub.del{background:rgba(255,255,255,.07)!important;color:#cbd5e1!important;border:1px dashed rgba(255,255,255,.24)!important;box-shadow:0 1px 4px rgba(0,0,0,.35)!important;font-style:italic}
html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;max-width:100vw!important;max-height:100%!important;overflow:hidden!important;overscroll-behavior:none!important;overscroll-behavior-x:none!important;overscroll-behavior-y:none!important;touch-action:manipulation!important;-webkit-user-select:none!important;user-select:none!important;-webkit-text-size-adjust:100%!important;-webkit-touch-callout:none!important;background:var(--bg,#ffffff)!important}
input,textarea,[contenteditable="true"],[contenteditable=""],.inw .ta,.page.chat .comp.ig-comp .ta,.bub:not(.nb):not(.del):not(.ty-bub) .tx,.bub:not(.nb):not(.del):not(.ty-bub) .tx *,.rq span,.up-notes{-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}
html[data-theme=dark],html[data-theme=dark] body{background:#000000!important}
#app{position:fixed;top:0;left:0;right:0;width:100%!important;max-width:100vw!important;height:100dvh;overflow:hidden!important;overscroll-behavior:none!important;touch-action:none!important;background:var(--bg,#ffffff)!important;transition:none!important}
html.in-iframe #app{height:100%!important;transform:none!important;transition:none!important}
html[data-theme=dark] #app{background:#000000!important}
#app>.page{position:absolute!important;inset:0!important;width:100%!important;max-width:100vw!important;height:100%!important;overflow:hidden!important;overscroll-behavior:none!important;touch-action:none!important;background:var(--bg,#ffffff)!important;backface-visibility:hidden;-webkit-backface-visibility:hidden}
html[data-theme=dark] #app>.page{background:#000000!important}
#app>.page.on.settled{transform:none!important;transition:none!important;will-change:auto!important}
#app.has-sub>#home,#app>.page.under{visibility:hidden!important;pointer-events:none!important}
#app.has-sub #aiFab,#app.kb-open #aiFab{display:none!important}
.page.chat{display:flex!important;flex-direction:column!important;isolation:isolate;width:100%!important;max-width:100vw!important;overflow:hidden!important;touch-action:none!important}
html[data-theme=dark] .page.chat{background:radial-gradient(circle at 12% 8%,rgba(56,189,248,.09),transparent 44%),radial-gradient(circle at 88% 92%,rgba(99,102,241,.07),transparent 46%),#000000!important}
.page.chat .bar.chb,.page.chat .nofr,.page.chat .ctx,.page.chat .recbar,.page.chat .comp,.page.chat .panel{flex:0 0 auto!important;position:relative;z-index:2;width:100%!important;max-width:100vw!important;box-sizing:border-box!important;touch-action:none!important}
.page.chat .cmsgs{flex:1 1 0%!important;min-height:0!important;width:100%!important;max-width:100vw!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;touch-action:pan-y!important;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;overscroll-behavior-x:none;overflow-anchor:none;padding-bottom:8px}
.page.chat .rw{width:100%!important;max-width:100%!important;box-sizing:border-box!important;contain:layout style}
#home #tabc{flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;touch-action:pan-y;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;overscroll-behavior-x:none}
#app.kb-open .page.chat .comp{padding-bottom:6px!important}

/* Messenger Clone Cool Relaxed Theme + Solid Readable Header + Exact Typing Indicator + 5000MB Media + Wallpaper Studio */
html[data-theme=light]{--bg:#eaf1f8;--sf:#ffffff;--s2:#dfe8f3;--tx:#0f1d2e;--mu:#566a82;--ln:#cfdbe9;--c:#0084ff;--shd:0 2px 14px rgba(15,29,46,.06)}
html[data-theme=dark]{--bg:#000000;--sf:#06080d;--s2:#0b0e15;--tx:#f1f6ff;--mu:#8a9cb5;--ln:rgba(190,218,255,.13);--c:#0a84ff;--shd:0 10px 30px rgba(0,0,0,.8),0 0 24px rgba(56,189,248,.07)}
html[data-theme=light] body,html[data-theme=light] #app,html[data-theme=light] #app>.page{background:var(--bg)!important;color:var(--tx)}
html[data-theme=dark] body,html[data-theme=dark] #app,html[data-theme=dark] #app>.page{background:radial-gradient(circle at 14% 0%,rgba(56,189,248,.08),transparent 42%),radial-gradient(circle at 86% 100%,rgba(99,102,241,.07),transparent 46%),#000000!important;color:var(--tx)}
html[data-theme=light] #home{background:radial-gradient(circle at 12% 0%,rgba(147,197,253,.22),transparent 42%),linear-gradient(180deg,#eef4fb 0%,#e7eff8 100%)!important;color:var(--tx)}
html[data-theme=dark] #home{background:radial-gradient(circle at 14% 0%,rgba(56,189,248,.11),transparent 44%),radial-gradient(circle at 86% 96%,rgba(99,102,241,.09),transparent 46%),#000000!important;color:var(--tx)}
html[data-theme=light] .bar,html[data-theme=light] .tabs{background:#f5f9fe!important;color:#0f1d2e!important;border-color:var(--ln)!important}
html[data-theme=dark] .bar,html[data-theme=dark] .tabs{background:#000000!important;color:#f3f8ff!important;border-color:rgba(190,218,255,.13)!important;box-shadow:0 4px 20px rgba(0,0,0,.85),0 0 18px rgba(56,189,248,.07)!important}
.bar{box-shadow:0 1px 0 var(--ln),0 3px 12px rgba(15,29,46,.05);padding-left:8px!important;padding-right:8px!important;overflow:hidden!important}
.bar h1,.bar .grow,.bar b{color:inherit!important;text-shadow:none!important}
.bar h1{font-weight:800!important;letter-spacing:-.5px}
.bar .ib{color:var(--c,#0084ff)!important;transition:background .15s,transform .12s;touch-action:manipulation;flex:0 0 auto!important}
.bar .ib:hover{background:rgba(0,132,255,.09)!important}
.bar .ib:active{transform:scale(.93)}
html[data-theme=light] #app .page.chat .bar.chb,html[data-theme=light][data-ct] #app .page.chat .bar.chb{background:#f4f8fd!important;color:#0f1d2e!important;border-bottom:1px solid #d4dfec!important;box-shadow:0 1px 0 rgba(15,29,46,.06),0 4px 16px rgba(15,29,46,.05)!important;z-index:20!important;min-height:58px!important;height:auto!important;padding:calc(env(safe-area-inset-top,0px) + 6px) 6px 6px!important;gap:2px!important;display:flex!important;align-items:center!important;overflow:hidden!important;isolation:isolate!important}
html[data-theme=dark] #app .page.chat .bar.chb,html[data-theme=dark][data-ct] #app .page.chat .bar.chb{background:#000000!important;color:#f4f8ff!important;border-bottom:1px solid rgba(190,218,255,.12)!important;box-shadow:0 4px 20px rgba(0,0,0,.85),0 1px 14px rgba(56,189,248,.08)!important;z-index:20!important;min-height:54px!important;height:auto!important;padding:calc(env(safe-area-inset-top,0px) + 6px) 6px 6px!important;gap:2px!important;display:flex!important;align-items:center!important;overflow:hidden!important;isolation:isolate!important}
#app .page.chat .bar.chb .ib{width:35px!important;height:35px!important;min-width:35px!important;padding:0!important;margin:0!important}
#app .page.chat .bar.chb .who{flex:1 1 0%!important;min-width:0!important;max-width:100%!important;display:flex!important;align-items:center!important;gap:9px!important;overflow:hidden!important;margin:0 2px!important}
#app .page.chat .bar.chb .who .av{flex:0 0 36px!important;width:36px!important;height:36px!important;--s:36px!important}
#app .page.chat .bar.chb .who .grow{flex:1 1 0%!important;min-width:0!important;display:flex!important;flex-direction:column!important;justify-content:center!important;gap:1px!important;overflow:hidden!important}
html[data-theme=light] #app .page.chat .bar.chb .who b,html[data-theme=light][data-ct] #app .page.chat .bar.chb .who b{display:block!important;font-weight:700!important;font-size:16px!important;line-height:1.22!important;color:#0f1d2e!important;text-shadow:none!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0!important}
html[data-theme=dark] #app .page.chat .bar.chb .who b,html[data-theme=dark][data-ct] #app .page.chat .bar.chb .who b{display:block!important;font-weight:700!important;font-size:16px!important;line-height:1.22!important;color:#eef4fc!important;text-shadow:none!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0!important}
html[data-theme=light] #app .page.chat .bar.chb .who small,html[data-theme=light][data-ct] #app .page.chat .bar.chb .who small{display:flex!important;align-items:center!important;gap:4px!important;font-size:12px!important;line-height:1.22!important;color:#526780!important;text-shadow:none!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0!important}
html[data-theme=dark] #app .page.chat .bar.chb .who small,html[data-theme=dark][data-ct] #app .page.chat .bar.chb .who small{display:flex!important;align-items:center!important;gap:4px!important;font-size:12px!important;line-height:1.22!important;color:#8ba3be!important;text-shadow:none!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0!important}
#app .page.chat .bar.chb .who small .st-txt{min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
#app .page.chat .bar.chb .who small .bal-ico{flex:0 0 auto!important;display:inline-flex!important;align-items:center!important;gap:2px!important;font-size:11px!important;font-weight:600!important;color:#15803d!important;white-space:nowrap!important}
html[data-theme=dark] #app .page.chat .bar.chb .who small .bal-ico{color:#4ade80!important}
#app .page.chat .bar.chb .who small.ty,html[data-theme=light][data-ct] #app .page.chat .bar.chb .who small.ty,html[data-theme=dark][data-ct] #app .page.chat .bar.chb .who small.ty{color:var(--c,#0084ff)!important;font-weight:700!important}
html[data-theme=light] .srch,html[data-theme=dark] .srch{background:transparent!important;padding:8px 14px 4px!important}
html[data-theme=light] .srch>div,html[data-theme=light] .inw{background:var(--s2)!important;border:1px solid rgba(15,29,46,.07)!important;border-radius:22px!important}
html[data-theme=dark] .srch>div,html[data-theme=dark] .inw{background:#080b11!important;border:1px solid rgba(190,218,255,.15)!important;border-radius:22px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 0 16px rgba(56,189,248,.05)!important}
.th{margin:2px 8px;padding:9px 10px!important;border-radius:15px!important;transition:background .14s}
.th.un .mid b{font-weight:800!important;color:var(--tx)}
.th.un .mid span{font-weight:600!important;color:var(--tx)!important}
.th .ud{background:var(--c,#0084ff)!important;box-shadow:0 0 0 3px rgba(0,132,255,.22),0 0 10px rgba(56,189,248,.55)}
.ar{padding:10px 12px 12px!important;gap:12px!important}
.ai .nt{background:var(--sf)!important;color:var(--tx)!important;border:1px solid var(--ln);box-shadow:0 4px 12px rgba(15,29,46,.09);font-weight:500}
.tabs{box-shadow:0 -1px 0 var(--ln)}
.tabs button{font-weight:600;color:var(--mu)!important;transition:color .15s}
.tabs button.on{color:var(--c,#0084ff)!important}
html[data-theme=light] .comp,html[data-theme=light] .panel,html[data-theme=light] .ctx,html[data-theme=light] .recbar,html[data-theme=light] .nofr{background:#f5f9fe!important;border-color:var(--ln)!important}
html[data-theme=dark] .comp,html[data-theme=dark] .panel,html[data-theme=dark] .ctx,html[data-theme=dark] .recbar,html[data-theme=dark] .nofr{background:#000000!important;border-color:rgba(190,218,255,.14)!important;box-shadow:0 -4px 20px rgba(0,0,0,.8),0 0 16px rgba(56,189,248,.05)!important}
.comp{padding:8px 8px calc(8px + env(safe-area-inset-bottom,0px))!important;gap:6px!important}
.comp .cb{color:var(--c,#0084ff)!important;border-radius:50%;transition:background .12s,transform .1s;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.comp .cb:active{transform:scale(.92);background:rgba(0,132,255,.12)}
.inw{padding:2px 6px 2px 14px!important}
#app .page.chat .cmsgs{padding:10px 12px 10px 10px!important;gap:4px}
html[data-theme=light] #app .page.chat .rw.ot .bub:not(.nb):not(.del):not(.ty-bub):not(.big):not(.eo){background:#ffffff!important;color:#0f1d2e!important;border:1px solid rgba(15,29,46,.07)!important;box-shadow:0 1px 4px rgba(15,29,46,.06)!important;user-select:text!important;-webkit-user-select:text!important}
html[data-theme=dark] #app .page.chat .rw.ot .bub:not(.nb):not(.del):not(.ty-bub):not(.big):not(.eo){background:#090c12!important;color:#f1f6ff!important;border:1px solid rgba(190,218,255,.15)!important;box-shadow:0 4px 14px rgba(0,0,0,.65),inset 0 1px rgba(255,255,255,.06)!important;user-select:text!important;-webkit-user-select:text!important}
#app .page.chat .rw.me .bub:not(.nb):not(.del):not(.big):not(.eo){background:linear-gradient(135deg,var(--c,#0084ff),color-mix(in srgb,var(--c,#0084ff) 78%,#0284c7))!important;color:#fff!important;box-shadow:0 2px 14px rgba(0,132,255,.32)!important;user-select:text!important;-webkit-user-select:text!important}
#app .page.chat .rw.me .bub a,#app .page.chat .rw.me .bub a:visited,#app .page.chat .rw.me .bub a:hover,#app .page.chat .rw.me .bub a:active{color:#ffffff!important;text-decoration:underline!important;text-underline-offset:2px;font-weight:600;word-break:break-all;user-select:text!important;-webkit-user-select:text!important}
html[data-theme=light] #app .page.chat .rw.ot .bub a,html[data-theme=light] #app .page.chat .rw.ot .bub a:visited{color:#0b57d0!important;text-decoration:underline!important;text-underline-offset:2px;font-weight:500;word-break:break-all}
html[data-theme=dark] #app .page.chat .rw.ot .bub a,html[data-theme=dark] #app .page.chat .rw.ot .bub a:visited{color:#7cc4ff!important;text-decoration:underline!important;text-underline-offset:2px;font-weight:500;word-break:break-all}
.rw.me.solo .bub:not(.big):not(.eo),.rw.me.first .bub:not(.big):not(.eo){border-radius:20px 20px 6px 20px!important}
.rw.me.mid .bub:not(.big):not(.eo){border-radius:20px 6px 6px 20px!important}
.rw.me.last .bub:not(.big):not(.eo){border-radius:20px 6px 20px 20px!important}
.rw.ot.solo .bub:not(.ty-bub):not(.big):not(.eo),.rw.ot.first .bub:not(.ty-bub):not(.big):not(.eo){border-radius:20px 20px 20px 6px!important}
.rw.ot.mid .bub:not(.ty-bub):not(.big):not(.eo){border-radius:6px 20px 20px 6px!important}
.rw.ot.last .bub:not(.ty-bub):not(.big):not(.eo){border-radius:6px 20px 20px 20px!important}
#app .page.chat .rw .bub.big,#app .page.chat .rw.me .bub.big,#app .page.chat .rw.ot .bub.big{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;padding:2px 4px!important;font-size:38px;line-height:1.15}
#app .page.chat .rw .bub.eo,#app .page.chat .rw.me .bub.eo,#app .page.chat .rw.ot .bub.eo{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;padding:2px 4px!important;font-size:26px;line-height:1.25}
#app .page.chat .rw.flash .bub.big,#app .page.chat .rw.flash .bub.eo{background:rgba(0,132,255,.14)!important;border-radius:10px!important;box-shadow:none!important}
html[data-theme=light] #app .page.chat .rq{background:rgba(15,29,46,.065)!important;border:0!important;border-left:0!important;border-radius:14px 14px 14px 6px!important;padding:6px 11px!important;margin:0 0 -4px 0!important;color:#3d5168!important;max-width:74vw;box-shadow:none!important}
html[data-theme=dark] #app .page.chat .rq{background:rgba(255,255,255,.09)!important;border:0!important;border-left:0!important;border-radius:14px 14px 14px 6px!important;padding:6px 11px!important;margin:0 0 -4px 0!important;color:#b4c6dc!important;max-width:74vw;box-shadow:none!important}
#app .page.chat .rw.me .rq{border-radius:14px 14px 6px 14px!important;align-self:flex-end}
#app .page.chat .rq b{display:block;font-size:11px!important;font-weight:700!important;line-height:1.25;opacity:.85;margin-bottom:1px}
#app .page.chat .rq span{display:block;font-size:12.5px!important;line-height:1.28;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.92}
html[data-theme=light] #app .page.chat .sts{color:#5a6f88!important;font-size:11px!important;font-weight:600!important;padding-right:10px!important}
html[data-theme=dark] #app .page.chat .sts{color:#8da5c2!important;font-size:11px!important;font-weight:600!important;padding-right:10px!important}
html[data-theme=light] .sheet{background:#ffffff!important;color:#0f1d2e!important;border:1px solid var(--ln);box-shadow:0 18px 52px rgba(15,29,46,.16)}
html[data-theme=dark] .sheet{background:#06080d!important;color:#f1f6ff!important;border:1px solid rgba(190,218,255,.15);box-shadow:0 24px 70px rgba(0,0,0,.92),0 0 36px rgba(56,189,248,.1),inset 0 1px rgba(255,255,255,.06)}
html[data-theme=light] .th:hover,html[data-theme=light] .sr:hover{background:rgba(0,132,255,.06)!important}
html[data-theme=dark] .th:hover,html[data-theme=dark] .sr:hover{background:rgba(190,218,255,.06)!important}

/* SocialTube 30 Unique Animated Text Effects (Love, Star, Pets, Nature, Fun & Magic) */
.fxb{position:relative;flex:0 0 auto;width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--mu);background:transparent;border:0;cursor:pointer;transition:transform .16s ease,color .16s ease,background .16s ease;order:2}
.fxb:active{transform:scale(.9)}
.fxb.armed{color:#fff!important;background:linear-gradient(135deg,#0284c7,#2563eb)!important;box-shadow:0 2px 8px rgba(37,99,235,.28)}
.fxb.armed::after{content:"";position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:50%;background:#e0f2fe;box-shadow:0 0 0 1.5px rgba(15,23,42,.35)}
.page.chat .comp.ig-comp .sendb{order:3!important}
.page.chat .comp.ig-comp .fxb.hide{display:none!important}

/* Exact Facebook Messenger Clone Typing Indicator (Maximum Specificity) */
#app .page.chat .cmsgs .rw.ty-row,html[data-ct] #app .page.chat .cmsgs .rw.ty-row{display:flex!important;flex-direction:row!important;align-items:flex-end!important;justify-content:flex-start!important;gap:8px!important;padding:4px 12px 8px!important;margin:0!important;width:100%!important;box-sizing:border-box!important;background:none!important;animation:mxTypIn .2s cubic-bezier(.22,1,.36,1) both}
#app .page.chat .cmsgs .rw.ty-row .av{flex:0 0 28px!important;width:28px!important;height:28px!important;--s:28px!important;margin:0 0 1px 0!important}
#app .page.chat .cmsgs .rw.ty-row .stack{display:flex!important;flex-direction:column!important;align-items:flex-start!important;flex:0 0 auto!important;width:auto!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important;background:none!important;box-shadow:none!important;border:0!important}
#app .page.chat .cmsgs .rw.ty-row .ty-bub,#app .page.chat .cmsgs .rw.ty-row .ty-bub::before,#app .page.chat .cmsgs .rw.ty-row .ty-bub::after,#app .page.chat .cmsgs .rw.ty-row .ty-dots::before,#app .page.chat .cmsgs .rw.ty-row .ty-dots::after{box-sizing:border-box!important}
#app .page.chat .cmsgs .rw.ty-row .ty-bub::before,#app .page.chat .cmsgs .rw.ty-row .ty-bub::after,#app .page.chat .cmsgs .rw.ty-row .ty-dots::before,#app .page.chat .cmsgs .rw.ty-row .ty-dots::after{content:none!important;display:none!important}
html[data-theme=light] #app .page.chat .cmsgs .rw.ty-row .ty-bub,html[data-theme=light][data-ct] #app .page.chat .cmsgs .rw.ty-row .ty-bub{position:relative!important;display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;width:58px!important;min-width:58px!important;max-width:58px!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0 12px!important;margin:0!important;font-size:0!important;line-height:0!important;word-break:normal!important;border-radius:18px 18px 18px 6px!important;background:#ffffff!important;background-image:none!important;border:1px solid rgba(15,29,46,.08)!important;box-shadow:0 2px 8px rgba(15,29,46,.08)!important}
html[data-theme=dark] #app .page.chat .cmsgs .rw.ty-row .ty-bub,html[data-theme=dark][data-ct] #app .page.chat .cmsgs .rw.ty-row .ty-bub{position:relative!important;display:inline-flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;width:58px!important;min-width:58px!important;max-width:58px!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0 12px!important;margin:0!important;font-size:0!important;line-height:0!important;word-break:normal!important;border-radius:18px 18px 18px 6px!important;background:#090c12!important;background-image:none!important;border:1px solid rgba(190,218,255,.16)!important;box-shadow:0 4px 14px rgba(0,0,0,.7),inset 0 1px rgba(255,255,255,.06)!important}
#app .page.chat .cmsgs .rw.ty-row .ty-dots{display:inline-flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:center!important;gap:4.5px!important;height:16px!important;width:auto!important;padding:0!important;margin:0!important;font-size:0!important;line-height:0!important}
html[data-theme=light] #app .page.chat .cmsgs .rw.ty-row .ty-dots i{display:block!important;flex:0 0 7px!important;width:7px!important;height:7px!important;min-width:7px!important;min-height:7px!important;margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;background:#5c718c!important;opacity:.45;will-change:transform,opacity;animation:mxTypWave 1.28s infinite ease-in-out!important}
html[data-theme=dark] #app .page.chat .cmsgs .rw.ty-row .ty-dots i{display:block!important;flex:0 0 7px!important;width:7px!important;height:7px!important;min-width:7px!important;min-height:7px!important;margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;background:#b9d4f2!important;opacity:.55;will-change:transform,opacity;animation:mxTypWave 1.28s infinite ease-in-out!important}
#app .page.chat .cmsgs .rw.ty-row .ty-dots i:nth-child(1){animation-delay:0s!important}
#app .page.chat .cmsgs .rw.ty-row .ty-dots i:nth-child(2){animation-delay:.18s!important}
#app .page.chat .cmsgs .rw.ty-row .ty-dots i:nth-child(3){animation-delay:.36s!important}
@keyframes mxTypWave{0%,60%,100%{transform:translateY(0) scale(.86);opacity:.42}28%{transform:translateY(-4.5px) scale(1.06);opacity:1}}
@keyframes mxTypIn{from{opacity:0;transform:translateY(6px) scale(.92)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#app .page.chat .cmsgs .rw.ty-row{animation:none!important}#app .page.chat .cmsgs .rw.ty-row .ty-dots i,.bg-prev-ty i{animation:none!important;opacity:.85}}

/* Per-Thread Chat Background Layer */
.chat-bg-wrap{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden;background:var(--bg)}
.chat-bg-layer{position:absolute;inset:-24px;background-position:center;background-size:cover;background-repeat:no-repeat;transition:filter .2s ease,opacity .2s ease,transform .2s ease}
.chat-bg-dim{position:absolute;inset:0;transition:background .2s ease}
.page.chat .cmsgs{position:relative;z-index:1;background:transparent!important}
html[data-theme=light] #app .page.chat.has-bg .bar.chb,html[data-theme=light] #app .page.chat.has-bg .comp{background:rgba(244,248,253,.96)!important}
html[data-theme=dark] #app .page.chat.has-bg .bar.chb,html[data-theme=dark] #app .page.chat.has-bg .comp{background:rgba(0,0,0,.92)!important}
.page.chat.has-bg .sep,.page.chat.has-bg .sts{text-shadow:0 1px 3px rgba(0,0,0,.18)}
.page.chat.has-bg .sep{display:inline-flex;align-self:center;padding:3px 11px;border-radius:999px;background:rgba(15,29,46,.1);color:var(--tx)}
html[data-theme=dark] .page.chat.has-bg .sep{background:rgba(255,255,255,.12);color:#e6eef8}

/* FB Messenger-style Voice Recorder + Waveform Voice Bubble + Video Card */
@keyframes mxRecPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.28);opacity:.55}}
.recbar{display:flex;align-items:center;gap:8px;padding:8px 12px calc(env(safe-area-inset-bottom,0px) + 8px)!important;border-top:1px solid var(--ln)}
.recbar.hide{display:none!important}
.recbar .rec-del{width:38px;height:38px;border:0;border-radius:50%;background:rgba(244,63,94,.14);color:#f43f5e;display:grid;place-items:center;cursor:pointer;flex:none}
.recbar .rec-pill{flex:1;min-width:0;height:40px;padding:0 12px;border-radius:999px;background:var(--c,#0084ff);color:#fff;display:flex;align-items:center;gap:8px;box-shadow:0 3px 12px rgba(0,132,255,.28)}
.recbar.paused .rec-pill{background:var(--s2);color:var(--tx);box-shadow:inset 0 0 0 1px var(--ln)}
.recbar .rd{width:9px;height:9px;border-radius:50%;background:#ff4d6d;flex:none;animation:mxRecPulse 1s ease-in-out infinite}
.recbar.paused .rd{animation:none;background:#94a3b8}
.recbar .rec-prev{width:28px;height:28px;border:0;border-radius:50%;background:var(--c,#0084ff);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none;padding:0}
.recbar .rec-prev.hide{display:none!important}
.recbar .rec-wave{flex:1;min-width:0;height:26px;display:flex;align-items:center;gap:2.5px;overflow:hidden}
.recbar .rec-wave i{flex:1 1 0;min-width:2px;max-width:4px;height:18%;border-radius:99px;background:rgba(255,255,255,.92);transform-origin:bottom;transition:transform .09s ease}
.recbar.paused .rec-wave i{background:var(--c,#0084ff);opacity:.7}
.recbar .rt{font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;min-width:34px;text-align:right;flex:none}
.recbar .rec-pause{width:38px;height:38px;border:0;border-radius:50%;background:var(--s2);color:var(--tx);display:grid;place-items:center;cursor:pointer;flex:none}
.recbar .rec-send{width:38px;height:38px;border:0;border-radius:50%;background:var(--c,#0084ff);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none;box-shadow:0 3px 10px rgba(0,132,255,.32)}
.recbar button:active{transform:scale(.92)}

.vc{display:flex;align-items:center;gap:9px;min-width:210px;max-width:72vw;padding:2px 2px 2px 0}
.vc .vc-play{width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.22);color:inherit;display:grid;place-items:center;cursor:pointer;flex:none;padding:0}
.rw.ot .vc .vc-play{background:var(--c,#0084ff);color:#fff}
.vc .vc-play:active{transform:scale(.92)}
.vc .vp{position:relative;flex:1;min-width:96px;height:30px;display:flex;align-items:center;gap:2.5px;cursor:pointer;touch-action:none;user-select:none}
.vc .vp b{flex:1 1 0;min-width:2px;max-width:4px;border-radius:99px;background:currentColor;opacity:.32;transition:opacity .12s ease}
.vc .vp b.on{opacity:1}
.vc .vp i{display:none}
.vc .vc-meta{display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none}
.vc .vc-dur{font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;opacity:.92;line-height:1}
.vc .vc-spd{border:0;border-radius:999px;padding:2px 6px;font-size:9.5px;font-weight:800;line-height:1.1;cursor:pointer;background:rgba(255,255,255,.22);color:inherit}
.rw.ot .vc .vc-spd{background:var(--s2);color:var(--tx)}

/* Video Message Card + Pre-send Sheet + Fullscreen Viewer */
.fil-inp{position:fixed!important;left:-9999px!important;top:0!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important}
.picwrap{position:relative;display:inline-block;border-radius:16px;overflow:hidden;max-width:240px;background:#0a121f}
.picwrap .pic{display:block;max-width:240px;max-height:320px;border-radius:16px;object-fit:cover}
.vidcard{position:relative;width:248px;max-width:74vw;border-radius:16px;overflow:hidden;background:#0a121f;border:0;box-shadow:0 4px 16px rgba(0,0,0,.22);transition:width .18s ease,max-width .18s ease,box-shadow .18s ease}
.rw:has(.vidcard.playing) .stack{max-width:88vw}
.vidcard.playing{width:min(340px,84vw);max-width:86vw;background:#000;box-shadow:0 8px 28px rgba(0,0,0,.48);z-index:3}
.vidcard-stage{position:relative;width:100%;min-height:156px;max-height:320px;background:linear-gradient(145deg,#0f172a,#1e293b);overflow:hidden;cursor:pointer;display:flex;align-items:center;justify-content:center}
.vidcard.playing .vidcard-stage{min-height:180px;max-height:min(62vh,460px);background:#000;cursor:default}
.vidcard video,.vidcard img.vidcard-poster{display:block;width:100%;height:auto;max-height:320px;min-height:140px;background:#000;object-fit:cover;pointer-events:none}
.vidcard.playing video.vidcard-live{display:block;width:100%;height:auto;max-height:min(62vh,460px);min-height:160px;background:#000;object-fit:contain;pointer-events:auto;outline:0;border-radius:16px}
.vidcard-x{position:absolute;top:8px;right:8px;z-index:5;width:34px;height:34px;border:0;border-radius:50%;background:rgba(10,18,31,.92);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.45)}
.vidcard-x:active{transform:scale(.9)}
.vidcard-ph{width:100%;height:176px;background:linear-gradient(145deg,#0f172a,#1e293b)}
.vidcard-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px;border:2px solid rgba(255,255,255,.7);border-radius:50%;background:rgba(10,18,31,.88);color:#fff;display:grid;place-items:center;cursor:pointer;padding-left:3px;box-shadow:0 3px 12px rgba(0,0,0,.35);transition:transform .14s ease}
.vidcard-stage:active .vidcard-play{transform:translate(-50%,-50%) scale(.92)}
.vidcard-up{position:absolute;inset:0;background:rgba(7,12,22,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fff;padding:12px;text-align:center}
.vidcard-ring{width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c,#0084ff) calc(var(--p,0)*1%),rgba(255,255,255,.22) 0);position:relative}
.vidcard-ring-in{width:44px;height:44px;border-radius:50%;background:rgba(10,18,31,.9);display:grid;place-items:center;color:#fff;border:0;cursor:pointer;font-size:11px;font-weight:800;padding:0}
.vidcard-up-lbl{font-size:11.5px;font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.5)}
.vidcard-fail-acts{display:flex;gap:6px;margin-top:2px}
.vidcard-fail-acts button{border:0;border-radius:999px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer}
.vidcard-fail-acts .rty{background:var(--c,#0084ff);color:#fff}
.vidcard-fail-acts .dsc{background:rgba(255,255,255,.18);color:#fff}
.vidprev-sheet{padding:14px 14px calc(env(safe-area-inset-bottom,0px) + 14px)!important;background:#0a121f!important;color:#eef4fc!important;border-top:1px solid rgba(255,255,255,.12)!important}
.vidprev-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.vidprev-head b{font-size:15px}
.vidprev-meta{font-size:12px;color:#9cb4d0;font-weight:600}
.vidprev-box{width:100%;max-height:52vh;border-radius:16px;overflow:hidden;background:#000;display:flex;align-items:center;justify-content:center;margin-bottom:12px}
.vidprev-box video{width:100%;max-height:52vh;object-fit:contain;display:block;background:#000}
.vidprev-row{display:flex;align-items:center;justify-content:flex-end;gap:8px}
.vidprev-send{width:100%;height:44px;padding:0 20px;border:0;border-radius:999px;background:var(--c,#0084ff);color:#fff;font-size:14px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;flex:1}
.cam-opt-list{display:flex;flex-direction:column;gap:6px;margin-top:4px}
.cam-opt{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border:1px solid var(--ln);border-radius:14px;background:var(--s2);color:var(--tx);font-size:14px;font-weight:600;cursor:pointer;text-align:left}
.cam-opt:active{transform:scale(.98)}
.cam-opt small{display:block;font-size:11.5px;color:var(--mu);font-weight:500}
.sheet.viewer video{max-width:96vw;max-height:84vh;border-radius:14px;background:#000;outline:0}
.viewer-dl{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);transform:translateX(-50%);display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border-radius:999px;background:rgba(15,29,46,.95);border:1px solid rgba(255,255,255,.22);color:#fff;text-decoration:none;font-size:13px;font-weight:700;z-index:10}
.vids-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:12px}
.vids-tile{position:relative;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background:#0c1524;border:1px solid var(--ln);cursor:pointer;padding:0}
.vids-tile video,.vids-tile img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}
.vids-tile span{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.35);color:#fff}

/* Upload Progress Bar (up to 5000 MB) */
.upprog{flex:0 0 auto;position:relative;z-index:2;padding:9px 14px;background:var(--sf);border-top:1px solid var(--ln);display:flex;flex-direction:column;gap:6px;box-shadow:0 -4px 16px rgba(15,29,46,.08)}
.upprog.hide{display:none!important}
.upprog-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;color:var(--tx)}
.upprog-lbl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.upprog-x{width:32px;height:32px;border:0;border-radius:50%;background:var(--s2);color:var(--tx);display:grid;place-items:center;cursor:pointer;flex:none}
.upprog-track{height:6px;border-radius:999px;background:var(--s2);overflow:hidden}
.upprog-bar{height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,var(--c,#0084ff));transition:width .14s ease}

/* Chat Background Studio Sheet */
.bg-sheet{max-height:92vh;overflow-y:auto;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 16px)!important}
.bg-prev{position:relative;height:152px;border-radius:18px;overflow:hidden;border:1px solid var(--ln);margin-bottom:12px;display:flex;flex-direction:column;justify-content:space-between;padding:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.bg-prev-img{position:absolute;inset:-18px;background-position:center;background-size:cover;transition:filter .18s ease,transform .18s ease}
.bg-prev-dim{position:absolute;inset:0;transition:background .18s ease}
.bg-prev-m{position:relative;z-index:2;display:flex;flex-direction:column;gap:7px}
.bg-prev-b{max-width:76%;padding:8px 13px;border-radius:17px;font-size:12.5px;font-weight:500;line-height:1.32}
.bg-prev-b.ot{align-self:flex-start;background:#ffffff;color:#0f1d2e;border-radius:17px 17px 17px 5px;box-shadow:0 2px 8px rgba(15,29,46,.12)}
html[data-theme=dark] .bg-prev-b.ot{background:#090c12;color:#f1f6ff;border:1px solid rgba(190,218,255,.15)}
.bg-prev-b.me{align-self:flex-end;color:#fff;border-radius:17px 17px 5px 17px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.bg-prev-ty{align-self:flex-start;display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 11px;border-radius:14px 14px 14px 5px;background:#e4eaf3;box-shadow:0 2px 6px rgba(15,29,46,.1)}
html[data-theme=dark] .bg-prev-ty{background:#090c12;border:1px solid rgba(190,218,255,.15)}
.bg-prev-ty i{display:block;width:6px;height:6px;border-radius:50%;background:#5b6f89;animation:mxTypWave 1.28s infinite ease-in-out}
html[data-theme=dark] .bg-prev-ty i{background:#b9d4f2}
.bg-prev-ty i:nth-child(2){animation-delay:.18s}
.bg-prev-ty i:nth-child(3){animation-delay:.36s}
.bg-tabs{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:10px;padding:4px;border-radius:12px;background:var(--s2);border:1px solid var(--ln)}
.bg-tab{height:32px;border:0;border-radius:9px;background:transparent;color:var(--mu);font-size:12px;font-weight:700;cursor:pointer;transition:background .15s,color .15s}
.bg-tab.on{background:var(--sf);color:var(--c,#0084ff);box-shadow:0 1px 4px rgba(0,0,0,.12)}
.bg-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px;max-height:216px;overflow-y:auto;padding:2px 2px 4px}
.bg-grid.bg-themes{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.bg-tile{display:flex;flex-direction:column;align-items:center;gap:4px;padding:5px;border-radius:13px;border:1.5px solid var(--ln);background:var(--s2);color:var(--tx);cursor:pointer;font-size:10.5px;font-weight:600;transition:transform .12s,border-color .15s,box-shadow .15s;min-width:0}
.bg-tile:active{transform:scale(.96)}
.bg-tile.on{border-color:var(--c,#0084ff);box-shadow:0 0 0 2.5px rgba(0,132,255,.24)}
.bg-tile .bg-lbl{display:block;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
.bg-sw{width:100%;height:38px;border-radius:9px;border:1px solid rgba(128,128,128,.2);background-position:center;background-size:cover;background-repeat:no-repeat}
.bg-sw.bg-sw-img{height:68px;background-color:#152030}
.bg-empty{grid-column:1/-1;text-align:center;padding:18px 10px;font-size:12px;color:var(--mu);line-height:1.4}
.bg-sl{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:12px;font-weight:600;color:var(--mu)}
.bg-sl span{width:54px;flex:none}
.bg-sl input[type=range]{flex:1;accent-color:var(--c,#0084ff)}
.bg-sl b{width:40px;text-align:right;color:var(--tx);font-variant-numeric:tabular-nums}
.bg-acts{display:flex;gap:8px;margin-top:10px}
.bg-acts button,.bg-acts label{flex:1;height:41px;border-radius:12px;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer}

/* Emoji Picker & Reaction Bar Hardening: Zero Double Emojis, Opaque Containment, No Bleed */
#app .page.chat .comp{position:relative!important;z-index:25!important}
#app .page.chat .panel{flex:0 0 auto!important;position:relative!important;z-index:24!important;display:flex!important;flex-direction:column!important;height:328px!important;max-height:52vh!important;min-height:220px!important;overflow:hidden!important;isolation:isolate!important;border-top:1px solid var(--ln)!important;margin:0!important;padding:0!important;box-sizing:border-box!important}
#app .page.chat .panel.hide{display:none!important}
html[data-theme=light] #app .page.chat .panel{background:#f5f9fe!important;color:#0f1d2e!important}
html[data-theme=dark] #app .page.chat .panel{background:#000000!important;color:#f4f8ff!important;border-top:1px solid rgba(190,218,255,.14)!important}
#app .page.chat .panel .pbody{flex:1 1 0%!important;min-height:0!important;height:auto!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;position:relative!important;z-index:1!important;margin:0!important;padding:0!important;background:inherit!important;clip-path:inset(0)}
#app .page.chat .panel .ptabs{flex:0 0 calc(46px + env(safe-area-inset-bottom,0px))!important;height:calc(46px + env(safe-area-inset-bottom,0px))!important;min-height:46px!important;display:grid!important;grid-template-columns:repeat(3,1fr)!important;align-items:stretch!important;border-top:1px solid var(--ln)!important;position:relative!important;z-index:3!important;margin:0!important;padding:0 0 env(safe-area-inset-bottom,0px)!important;background:inherit!important;overflow:hidden!important;box-sizing:border-box!important}
#app .page.chat .panel .ptabs button{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;height:100%!important;font-size:12.5px!important;font-weight:650!important;color:var(--mu)!important;background:transparent!important;border:0!important;margin:0!important;padding:0 6px!important}
#app .page.chat .panel .ptabs button.on{color:var(--c,#0084ff)!important;box-shadow:inset 0 -2px 0 var(--c,#0084ff)}
#app .page.chat .panel .pbody:has(.emo-wrap){overflow:hidden!important}
.emo-wrap{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden}
.emo-sbar{flex:0 0 auto;padding:8px 10px 6px;background:inherit}
.emo-sbox{display:flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:999px;background:var(--s2);border:1px solid transparent;transition:border-color .15s}
.emo-sbox:focus-within{border-color:var(--c,#0084ff)}
.emo-sbox svg{flex:none;color:var(--mu)}
.emo-search{flex:1;min-width:0;border:0;background:transparent;color:var(--tx);font-size:14px;outline:0;padding:0;margin:0}
.emo-search::placeholder{color:var(--mu)}
.emo-clr{width:26px;height:26px;border:0;border-radius:50%;background:rgba(128,128,128,.22);color:var(--tx);display:grid;place-items:center;cursor:pointer;padding:0;flex:none}
.emo-clr.hide{display:none!important}
.emo-scroll{flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;padding:2px 6px 8px}
.emo-sec{padding:6px 6px 4px;font-size:12.5px;font-weight:650;color:var(--mu);letter-spacing:.01em}
.emo-empty{padding:24px 12px;text-align:center;font-size:13px;color:var(--mu)}
.emo-cats{flex:0 0 38px;height:38px;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));align-items:stretch;border-top:1px solid var(--ln);background:inherit;padding:0 4px}
.emo-cats button{display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--mu);cursor:pointer;padding:0;margin:0;position:relative;transition:color .14s,transform .12s}
.emo-cats button:active{transform:scale(.88)}
.emo-cats button.on{color:var(--c,#0084ff)}
.emo-cats button.on::after{content:"";position:absolute;bottom:2px;left:22%;right:22%;height:2.5px;border-radius:99px;background:var(--c,#0084ff)}
#app .page.chat .panel .eg,.sheet .eg{display:grid!important;grid-template-columns:repeat(8,minmax(0,1fr))!important;gap:2px!important;padding:2px 2px 6px!important;margin:0!important;height:auto!important;max-height:none!important;overflow:visible!important;position:static!important;background:transparent!important}
.sheet .eg{grid-template-columns:repeat(6,minmax(0,1fr))!important;padding:6px 2px 4px!important}
#app .page.chat .panel .eg button,.sheet .eg button,.rxbar button{position:relative!important;display:flex!important;align-items:center!important;justify-content:center!important;height:38px!important;min-height:38px!important;max-height:38px!important;padding:0!important;margin:0!important;border:0!important;border-radius:10px!important;background:transparent!important;font-size:24px!important;line-height:1!important;overflow:hidden!important;white-space:nowrap!important;text-align:center!important;box-shadow:none!important;vertical-align:middle!important}
#app .page.chat .panel .eg button,.sheet .eg button{width:100%!important}
.rxbar button{flex:1 1 0%!important;min-width:0!important;width:auto!important}
#app .page.chat .panel .eg button:active,.sheet .eg button:active,.rxbar button:active{background:rgba(128,128,128,.18)!important;transform:scale(.92)}
#app .page.chat .panel .eg button::before,#app .page.chat .panel .eg button::after,.sheet .eg button::before,.sheet .eg button::after,.rxbar button::before,.rxbar button::after{content:none!important;display:none!important}
#app .page.chat .panel .eg button img,.sheet .eg button img,.rxbar button img{display:block!important;width:28px!important;height:28px!important;max-width:28px!important;max-height:28px!important;object-fit:contain!important;margin:0!important;padding:0!important;pointer-events:none!important;vertical-align:middle!important}
#app .page.chat .panel .eg button .emo-t,.sheet .eg button .emo-t,.rxbar button .emo-t{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:28px!important;height:28px!important;font-size:24px!important;line-height:1!important;pointer-events:none!important}
#app .page.chat .panel .eg button>:nth-child(n+2),.sheet .eg button>:nth-child(n+2),.rxbar button>:nth-child(n+2),#app .page.chat .stk-cell .se>:nth-child(n+2){display:none!important}
#app .page.chat .panel .stk-top,#app .page.chat .panel .stk-tabs,#app .page.chat .panel .gs{position:sticky;z-index:2;background:inherit!important}
#app .page.chat .panel .stk-top,#app .page.chat .panel .gs{top:0}
#app .page.chat .panel .stk-tabs{top:42px}
#app .page.chat .panel .stk-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:10px!important;padding:4px 12px 12px!important;max-height:none!important;overflow:visible!important}
#app .page.chat .panel .stk-cell{border-radius:14px!important;overflow:hidden!important;aspect-ratio:1/1!important}
#app .page.chat .panel .stk-go{border-radius:14px!important}
#app .page.chat .panel .gs{padding:8px 12px 0!important}
#app .page.chat .panel .gres{padding:10px 12px!important}

/* Instagram DM-style keyboard-aware layout (stable GPU layers, zero full-screen flicker) */
#home #tabc,.page .body,.page.chat .cmsgs,.panel .pbody{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.page.chat .bar.chb{position:relative!important;top:0!important;z-index:30!important;flex:0 0 auto!important}
.page.chat .cmsgs>:first-child{margin-top:auto}
.page.chat .comp{padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px))!important}
#app.kb-open .page.chat .comp{padding-bottom:8px!important}
.page.chat .inw{transition:box-shadow .16s ease}
.page.chat .inw:focus-within{box-shadow:0 0 0 1.5px var(--c,#0084ff)}
.page.chat .comp .cb{transition:background .12s,transform .12s ease}
.page.chat .comp .cb:active{transform:scale(.86)}
.page.chat .comp .sendb:not(.hide){background:var(--c,#0084ff)!important;color:#fff!important}
.page.chat .rw{animation:none!important}
.qr-cur{display:flex;align-items:center;gap:8px;margin:0 4px 8px;font-size:13px;color:var(--mu);font-weight:600}
.qr-cur span{font-size:24px;line-height:1;display:inline-flex;align-items:center;justify-content:center}
.qr-cur img{width:26px;height:26px;object-fit:contain;display:block}
.qr-row{display:flex;align-items:center;gap:8px;margin:4px 0 6px}
.qr-row .f{flex:1 1 auto;min-width:0;margin:0!important;font-size:16px!important}
.qr-row .pill{flex:0 0 auto;height:42px;padding:0 18px}

/* Instagram DM single-pill composer (matches reference) */
html[data-theme=dark] .page.chat .comp.ig-comp,html[data-theme=dark] #app .page.chat.has-bg .comp.ig-comp{background:#000000!important;border-top:0!important;padding:6px 10px calc(8px + env(safe-area-inset-bottom,0px))!important;width:100%!important;max-width:100vw!important;box-sizing:border-box!important}
html[data-theme=light] .page.chat .comp.ig-comp,html[data-theme=light] #app .page.chat.has-bg .comp.ig-comp{background:#ffffff!important;border-top:0!important;padding:6px 10px calc(8px + env(safe-area-inset-bottom,0px))!important;width:100%!important;max-width:100vw!important;box-sizing:border-box!important}
#app.kb-open .page.chat .comp.ig-comp{padding-bottom:6px!important}
html[data-theme=dark] .page.chat .comp.ig-comp .inw.ig-pill{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start!important;direction:ltr!important;gap:3px!important;width:100%!important;min-height:44px!important;padding:3px 6px!important;background:#080a0f!important;border:1px solid rgba(190,218,255,.16)!important;border-radius:9999px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 0 18px rgba(56,189,248,.06)!important;box-sizing:border-box!important}
html[data-theme=light] .page.chat .comp.ig-comp .inw.ig-pill{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:flex-start!important;direction:ltr!important;gap:3px!important;width:100%!important;min-height:44px!important;padding:3px 6px!important;background:#efefef!important;border:0!important;border-radius:9999px!important;box-shadow:none!important;box-sizing:border-box!important}
.page.chat.has-text .comp.ig-comp .inw.ig-pill{padding-left:15px!important}
html[data-theme=dark] .page.chat .comp.ig-comp .inw.ig-pill:focus-within{border-color:rgba(56,189,248,.42)!important;box-shadow:0 0 0 1px rgba(56,189,248,.24),0 0 22px rgba(56,189,248,.12)!important}
html[data-theme=light] .page.chat .comp.ig-comp .inw.ig-pill:focus-within{box-shadow:none!important}
.page.chat .comp.ig-comp .ig-tools{display:inline-flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;gap:2px!important;flex:0 0 auto!important}
.page.chat .comp.ig-comp .ig-left{order:0!important;margin:0 4px 0 0!important}
.page.chat .comp.ig-comp .ig-left [data-x="pic"]{order:0!important}
.page.chat .comp.ig-comp .ig-left [data-x="rec"]{order:1!important}
.page.chat .comp.ig-comp .ta{order:1!important;flex:1 1 0%!important;width:0!important;min-width:0!important;text-align:left!important;padding:6px 4px!important;font-size:16px!important;line-height:22px!important;min-height:22px!important;background:transparent!important;border:0!important;outline:0!important;max-height:100px;overflow-y:auto;touch-action:manipulation!important;user-select:text!important;-webkit-user-select:text!important}
html[data-theme=dark] .page.chat .comp.ig-comp .ta{color:#f5f5f5!important}
html[data-theme=dark] .page.chat .comp.ig-comp .ta:empty::before{color:#8e8e93!important}
html[data-theme=light] .page.chat .comp.ig-comp .ta{color:#111827!important}
html[data-theme=light] .page.chat .comp.ig-comp .ta:empty::before{color:#71717a!important}
.page.chat .comp.ig-comp .ig-right{order:2!important;margin:0 0 0 auto!important}
.page.chat .comp.ig-comp .ig-right [data-x="panel"]{order:0!important}
.page.chat .comp.ig-comp .ig-right [data-x="like"]{order:1!important}
.page.chat .comp.ig-comp .ig-tools.hide{display:none!important}
.page.chat .comp.ig-comp .ig-ico{flex:0 0 32px!important;width:32px!important;height:32px!important;padding:0!important;border-radius:50%!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;background:transparent!important;border:0!important;cursor:pointer;touch-action:manipulation}
.page.chat .comp.ig-comp .ig-ico svg{display:block!important;width:20px!important;height:20px!important;flex:none!important}
html[data-theme=dark] .page.chat .comp.ig-comp .ig-ico{color:#ffffff!important}
html[data-theme=light] .page.chat .comp.ig-comp .ig-ico{color:#18181b!important}
.page.chat .comp.ig-comp .ig-ico:active{background:rgba(128,128,128,.18)!important;transform:scale(.88)}
.page.chat .comp.ig-comp .likeb{flex:0 0 32px!important;width:32px!important;height:32px!important;border-radius:50%!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;padding:0!important;margin:0!important;background:transparent!important;border:0!important;font-size:20px!important;line-height:1!important;cursor:pointer;touch-action:manipulation}
.page.chat .comp.ig-comp .likeb.hide{display:none!important}
.page.chat .comp.ig-comp .likeb:active{background:rgba(128,128,128,.18)!important;transform:scale(.86)}
.page.chat .comp.ig-comp .likeb img{width:22px!important;height:22px!important;object-fit:contain!important;display:block!important;pointer-events:none!important}
.page.chat .comp.ig-comp .likeb .emo-t{display:inline-flex!important;align-items:center!important;justify-content:center!important;font-size:20px!important;line-height:1!important;pointer-events:none!important}
.page.chat .comp.ig-comp .sendb{order:3!important;flex:0 0 32px!important;width:32px!important;height:32px!important;border-radius:50%!important;display:grid!important;place-items:center!important;padding:0!important;margin:0 2px 0 auto!important;cursor:pointer;touch-action:manipulation}
.page.chat .comp.ig-comp .sendb.hide{display:none!important}
.page.chat .comp.ig-comp .sendb:not(.hide){background:var(--c,#0084ff)!important;color:#fff!important}
.page.chat .comp.ig-comp .sendb:active{transform:scale(.9)}
.page.chat .chat-bg-wrap{bottom:auto!important;height:222vw!important}
@media (max-width:360px){.gcard{min-width:190px;max-width:80vw}.vc{min-width:185px}}
@media (min-width:768px){
  #home .bar,#home .srch,#home #tabc,#home .tabs{padding-left:max(20px,calc((100% - 900px) / 2))!important;padding-right:max(20px,calc((100% - 900px) / 2))!important}
  #home .bar{min-height:64px}
  #home .bar h1{font-size:23px}
  #home .srch>div{height:44px}
  #home .srch input{font-size:15.5px}
  .th{padding:11px 14px!important}
  .th .mid b{font-size:16.5px}
  .th .mid span{font-size:14px}
  .tabs button{font-size:12px}
  .page.chat .bar.chb,.page.chat .at-pin-slot,.page.chat .pin-slot,.page.chat .cmsgs,.page.chat .ctx,.page.chat .nofr,.page.chat .recbar,.page.chat .upprog,.page.chat .comp.ig-comp,.page.chat .panel .pbody,.page.chat .panel .ptabs{padding-left:max(24px,calc((100% - 900px) / 2))!important;padding-right:max(24px,calc((100% - 900px) / 2))!important}
  html[data-theme=light] #app .page.chat .bar.chb,html[data-theme=dark] #app .page.chat .bar.chb,html[data-theme=light][data-ct] #app .page.chat .bar.chb,html[data-theme=dark][data-ct] #app .page.chat .bar.chb{min-height:66px!important;gap:4px!important}
  #app .page.chat .bar.chb .ib{width:40px!important;height:40px!important;min-width:40px!important;font-size:18px}
  #app .page.chat .bar.chb .who .av{flex:0 0 42px!important;width:42px!important;height:42px!important;--s:42px!important}
  #app .page.chat .bar.chb .who b{font-size:17.5px!important}
  #app .page.chat .bar.chb .who small{font-size:13px!important}
  #app .page.chat .cmsgs{padding-top:16px!important;padding-bottom:14px!important;gap:5px}
  .rw{gap:8px}
  .stack{max-width:min(64%,560px)}
  .bub{font-size:16px;line-height:1.45;padding:10px 15px;border-radius:20px}
  #app .page.chat .rw .bub.big,#app .page.chat .rw.me .bub.big,#app .page.chat .rw.ot .bub.big{font-size:48px;line-height:1.15}
  #app .page.chat .rw .bub.eo,#app .page.chat .rw.me .bub.eo,#app .page.chat .rw.ot .bub.eo{font-size:32px;line-height:1.22}
  .sep{font-size:12.5px;margin:14px 0 6px}
  #app .page.chat .rq{max-width:min(60%,520px);padding:8px 13px!important}
  #app .page.chat .rq b{font-size:12.5px!important}
  #app .page.chat .rq span{font-size:13.5px!important}
  .rx{font-size:14.5px;padding:3px 9px;margin-top:-7px}
  #app .page.chat .sts{font-size:12px!important}
  .bub .stk{width:164px;height:164px}
  .bub .se{width:104px;height:104px;font-size:78px}
  .bub .gifm{width:auto!important;height:auto!important;max-width:300px;max-height:280px;border-radius:16px}
  .bub .pic,.picwrap,.picwrap .pic{width:auto!important;height:auto!important;max-width:340px;max-height:380px;border-radius:16px}
  .vidcard{width:320px;max-width:min(64%,440px);border-radius:18px}
  .vidcard.playing{width:min(460px,74%);max-width:min(76%,520px)}
  .vidcard-stage,.vidcard video,.vidcard img.vidcard-poster{max-height:380px}
  .vidcard.playing .vidcard-stage,.vidcard.playing video.vidcard-live{max-height:min(68vh,520px)}
  .shcard{width:280px;max-width:min(62%,340px)}
  .vc{min-width:260px;max-width:380px;gap:11px}
  .vc .vc-play{width:40px;height:40px}
  .vc .vc-dur{font-size:12.5px}
  .gcard{min-width:260px;max-width:340px;padding:16px}
  .page.chat .comp.ig-comp .inw.ig-pill{min-height:48px!important;padding:4px 8px!important}
  .page.chat .comp.ig-comp .ta{font-size:16px!important;line-height:24px!important;padding:7px 6px!important}
  .page.chat .comp.ig-comp .ig-ico,.page.chat .comp.ig-comp .likeb,.page.chat .comp.ig-comp .sendb{flex:0 0 36px!important;width:36px!important;height:36px!important}
  .page.chat .comp.ig-comp .ig-ico svg{width:22px!important;height:22px!important}
  #app .page.chat .panel{height:clamp(330px,44vh,420px)!important;max-height:46vh!important}
  #app .page.chat .panel .gg{grid-template-columns:repeat(auto-fill,minmax(118px,1fr))!important;gap:8px!important}
  #app .page.chat .panel .stk-grid{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))!important;gap:8px!important}
  #app .page.chat .panel .stk-go img{width:76%!important;height:76%!important}
  #app .page.chat .panel .stk-gif-cell .stk-go img{width:100%!important;height:100%!important}
  #app .page.chat .panel .eg{grid-template-columns:repeat(auto-fill,minmax(46px,1fr))!important;gap:4px!important}
  #app .page.chat .panel .eg button{height:44px!important;min-height:44px!important;max-height:44px!important}
  #app .page.chat .panel .eg button img,#app .page.chat .panel .eg button .emo-t{width:32px!important;height:32px!important;max-width:32px!important;max-height:32px!important;font-size:28px!important}
  .sheetw{align-items:center;padding:24px}
  .sheet{max-width:540px;border-radius:24px;padding:20px;max-height:86vh}
  .sheet.viewer img,.sheet.viewer video{max-width:90vw;max-height:86vh}
  .page.chat .chat-bg-wrap{bottom:0!important;height:100%!important}
}
@media (min-width:1100px){
  .bub{font-size:16.5px;line-height:1.46;padding:11px 16px}
  #app .page.chat .bar.chb .who b{font-size:18px!important}
  .bub .stk{width:176px;height:176px}
  .bub .se{width:112px;height:112px;font-size:84px}
  .bub .gifm{max-width:330px;max-height:300px}
  .bub .pic,.picwrap,.picwrap .pic{max-width:380px;max-height:420px}
}
@media (prefers-reduced-motion:reduce){#app,#app *{transition:none!important;animation:none!important}}
@keyframes mxSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.load-more-wrap{display:flex;justify-content:center;padding:10px 0 12px}
.load-more-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:8px 18px;border-radius:999px;border:1px solid var(--ln);background:var(--sf);color:var(--tx);font-family:inherit;font-size:13.5px;font-weight:600;line-height:1;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.1);transition:transform .12s ease,background-color .15s ease,border-color .15s ease,opacity .15s ease}
.load-more-btn:hover:not(:disabled){background:var(--s2);border-color:color-mix(in srgb,var(--a) 45%,var(--ln))}
.load-more-btn:active:not(:disabled){transform:scale(.97)}
.load-more-btn:disabled{opacity:.72;cursor:wait}
.load-more-btn svg{flex:0 0 auto;width:16px;height:16px;display:block}
.load-more-btn svg.spin{animation:mxSpin .85s linear infinite}
@media (min-width:768px){.load-more-btn{min-height:40px;padding:9px 22px;font-size:14.5px}.load-more-btn svg{width:17px;height:17px}}`;

// Visibility-aware badge polling (minimal background requests)
const MUSIC_PATCH = `<style>.nav .badge{display:none!important}</style><script>
(function(){
  var go=function(u){ location.href='/messenger'+(u?'?u='+encodeURIComponent(u):''); };
  document.addEventListener('click',function(e){
    var n=e.target.closest&&e.target.closest('.nav[data-tab="chat"]');
    if(n){ e.preventDefault(); e.stopImmediatePropagation(); go(); return; }
    var m=e.target.closest&&e.target.closest('[data-a="msg-user"]');
    if(m){ e.preventDefault(); e.stopImmediatePropagation(); go(m.dataset.user); }
  },true);
  function badge(){
    if(document.hidden) return;
    fetch('/api/m/badge').then(function(r){return r.json();}).then(function(j){
      var b=document.querySelector('.nav[data-tab="chat"]'); if(!b) return;
      var el=b.querySelector('.mbadge'); var n=(j.unread||0)+(j.requests||0);
      if(n>0){ if(!el){ el=document.createElement('span'); el.className='mbadge'; el.style.cssText='margin-left:auto;background:#0084ff;color:#fff;font-size:11px;font-weight:700;padding:1px 6px;border-radius:10px'; b.appendChild(el); } el.textContent=n>99?'99+':n; }
      else if(el) el.remove();
    }).catch(function(){});
  }
  badge();
  setInterval(badge,15000);
  document.addEventListener('visibilitychange',function(){ if(!document.hidden) badge(); });
})();
</script>`;

let _renderDeps = {
  fullProfile: (u) => ({
    username: (u && u.username) || '',
    displayName: (u && (u.displayName || u.username)) || '',
    title: (u && (u.displayName || u.title || u.username)) || '',
    role: (u && u.role) || 'user',
    avatar: (u && u.avatar) || null,
    money: (u && u.money) != null ? u.money : 0,
  }),
  publicUpdateInfo: () => ({ available: false }),
  buildThreads: () => [],
  requestsFor: () => ({ incoming: [], outgoing: [] }),
};

function renderMessenger(cfg, user, initialUser, meta, deps) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const h = (deps && typeof deps === 'object') ? Object.assign({}, _renderDeps, deps) : _renderDeps;
  const safeCfg = cfg && typeof cfg === 'object' ? cfg : {};
  const safeUser = user && typeof user === 'object' ? user : { username: '', role: 'user' };
  const mApp = String(safeCfg.appName || 'SocialTube').trim();
  const mTitle = (meta && meta.title) || ('Messages · ' + mApp);
  const mDesc = (meta && meta.description) || ('Chat in real time with friends on ' + mApp + '.');
  const mImg = (meta && meta.image) || '/og-image.png';
  const mUrl = (meta && meta.url) || '';
  const mW = meta && meta.isManual ? 1200 : 512;
  const mH = meta && meta.isManual ? 630 : 512;
  const boot = JSON.stringify({
    me: { username: safeUser.username, role: safeUser.role },
    meFull: h.fullProfile(safeUser, safeUser),
    app: mApp,
    appUpdate: h.publicUpdateInfo(safeUser),
    initialThreads: h.buildThreads(safeUser),
    initialRequests: h.requestsFor(safeUser),
    initialUser: initialUser ? String(initialUser).slice(0, 60) : '',
    bgPresets: BG_PRESETS,
    themeFiles: Array.isArray(h.themeFiles) ? h.themeFiles : [],
    customBgs: Array.isArray(h.customBgs) ? h.customBgs : [],
    maxUploadMB: 5000,
    icons: svgIcons,
    uiSvgs: UI_SVGS,
    igSvgs: IG_SVGS,
  }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="dark" data-font="siliguri">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#000000">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Messages · ${esc(mApp)}</title>
<meta name="description" content="${esc(mDesc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(mApp)}">
<meta property="og:title" content="${esc(mTitle)}">
<meta property="og:description" content="${esc(mDesc)}">
<meta property="og:image" content="${esc(mImg)}">
${/^https:\/\//i.test(mImg) ? `<meta property="og:image:secure_url" content="${esc(mImg)}">` : ''}
<meta property="og:image:width" content="${mW}">
<meta property="og:image:height" content="${mH}">
${mUrl ? `<meta property="og:url" content="${esc(mUrl)}">` : ''}
<meta name="twitter:card" content="${meta && meta.isManual ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${esc(mTitle)}">
<meta name="twitter:description" content="${esc(mDesc)}">
<meta name="twitter:image" content="${esc(mImg)}">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap">
<script>try{var g=function(k,d){var v=localStorage.getItem('mx_'+k);return v==null?d:JSON.parse(v)};var t=g('theme','dark');var dk=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);var h=document.documentElement;h.dataset.theme=dk?'dark':'light';h.dataset.font=g('font','siliguri')}catch(e){}</script>
<style>${MSG_CSS}${EDITOR_CSS}${STICKER_CSS}${EFFECT_CSS}</style>
</head>
<body>
<div id="app">
  <section class="page on" id="home">
    <div class="bar">
      <button class="ib" id="hMe" data-x="hme" aria-label="My profile" style="background:none"></button>
      <h1 id="hTitle">Chats</h1><span class="grow"></span>
      <a class="ib" href="/" id="hMusic" aria-label="Music"></a>
      <button class="ib" id="hNew" data-x="hnew" aria-label="New message"></button>
    </div>
    <div class="srch" id="srch"><div><span id="hsIc"></span><input id="hs" placeholder="Search" autocomplete="off" enterkeyhint="search"></div></div>
    <div id="tabc"></div>
    <button id="aiFab" class="ai-fab" type="button" aria-label="SocialChat Ai"><span class="ai-fab-ring"></span><span id="aiFabAv"></span><i class="ai-fab-dot"></i><i class="ai-fab-bdg hide" id="aiFabBdg"></i><span class="ai-fab-tag">SocialChat Ai</span></button>
    <nav class="tabs" id="nav">
      <button data-tab="chats"><span class="i"></span>Chats<i class="bdg hide"></i></button>
      <button data-tab="people"><span class="i"></span>People</button>
      <button data-tab="reqs"><span class="i"></span>Requests<i class="bdg hide"></i></button>
      <button data-tab="me"><span class="i"></span>Menu</button>
    </nav>
  </section>
  <div id="offline" class="hide">Connecting…</div>
  <div id="banner"></div>
  <div id="toast"></div>
</div>
<script defer src="/app-offline.js"></script>
<script defer src="/smart-inbox.js"></script>
<script defer src="/push-client.js"></script>
<script src="/effect.js"></script>
${_effectFactory ? `<script>if(!window.ATEffects||!window.ATEffects.renderPickerHtml){try{window.ATEffects=(${_effectFactory.toString().replace(/<\/script/gi, '<\\/script')})();}catch(_){}}</script>` : ''}
<script>(${mClient.toString()})(${boot}, ${createStickerMaker.toString()});</script>
</body>
</html>`;
}
renderMessenger.setHelpers = (deps) => {
  if (deps && typeof deps === 'object') Object.assign(_renderDeps, deps);
};

// =====================================================================
//                    MESSENGER CLIENT SPA (mClient)
// =====================================================================
function mClient(BOOT, createStickerMaker) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('mx_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mx_' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem('mx_' + k); } catch (e) { /* ignore */ } },
  };
  const CACHE_KEY = 'cache_v1';
  const MAX_CACHED_CHATS = 16;
  const MAX_CACHED_MSGS = 80;
  function readChatCache(u) { return LS.get('mc_' + String(u).toLowerCase(), null); }
  let homeCacheT = null, homeCacheSig = '';
  const chatCacheTimers = new Map(), chatCachePending = new Map();
  function flushChatCache(u) {
    const key = String(u || '').toLowerCase();
    const tm = chatCacheTimers.get(key);
    if (tm) { clearTimeout(tm); chatCacheTimers.delete(key); }
    const slim = chatCachePending.get(key);
    if (!slim) return;
    chatCachePending.delete(key);
    LS.set('mc_' + key, slim);
    const idx = LS.get('mc_idx', []).filter((x) => x !== key);
    idx.push(key);
    while (idx.length > MAX_CACHED_CHATS) { LS.del('mc_' + idx.shift()); }
    LS.set('mc_idx', idx);
  }
  function writeChatCache(u, payload, immediate) {
    if (!payload || !payload.friends) return;
    const key = String(u).toLowerCase();
    const slim = {
      other: payload.other, relation: payload.relation, friends: true,
      rev: payload.rev || '', theme: payload.theme,
      textFx: payload.textFx || (payload.theme && payload.theme.textFx) || '',
      iBlocked: !!payload.iBlocked, blockedMe: !!payload.blockedMe,
      messages: Array.isArray(payload.messages) ? payload.messages.slice(-MAX_CACHED_MSGS) : [],
      hasOlder: !!payload.hasOlder || (Array.isArray(payload.messages) && payload.messages.length > MAX_CACHED_MSGS),
      olderCount: (Number(payload.olderCount) || 0) + Math.max(0, (Array.isArray(payload.messages) ? payload.messages.length : 0) - MAX_CACHED_MSGS),
      t: Date.now(),
    };
    chatCachePending.set(key, slim);
    try { if (window.ATOffline && window.ATOffline.saveMessages) window.ATOffline.saveMessages(key, Object.assign({}, slim, { pinned: payload.pinned || [], disappearMs: payload.disappearMs || 0, textFx: slim.textFx })); } catch (_) {}
    if (immediate) { flushChatCache(key); return; }
    if (!chatCacheTimers.has(key)) {
      chatCacheTimers.set(key, setTimeout(() => flushChatCache(key), 900));
    }
  }
  function saveHomeCache(force) {
    const sig = S.me.username + '|' + S.reqIn.length + '|' + S.reqOut.length + '|' + S.threads.map((t) => (t.other ? t.other.username : '') + ':' + (t.last ? t.last.id : '') + ':' + (t.unread || 0) + ':' + (t.muted ? 1 : 0)).join(',');
    if (!force && sig === homeCacheSig) return;
    homeCacheSig = sig;
    clearTimeout(homeCacheT);
    const run = () => {
      LS.set(CACHE_KEY, {
        u: S.me.username,
        threads: S.threads.slice(0, 60),
        reqIn: S.reqIn.slice(0, 40),
        reqOut: S.reqOut.slice(0, 40),
        t: Date.now(),
      });
    };
    if (force) run();
    else homeCacheT = setTimeout(run, 1800);
  }
  const UIC = (BOOT && BOOT.uiSvgs && typeof BOOT.uiSvgs === 'object') ? BOOT.uiSvgs : {};
  const IGC = (BOOT && BOOT.igSvgs && typeof BOOT.igSvgs === 'object') ? BOOT.igSvgs : {};
  const BIC = (BOOT && BOOT.icons && typeof BOOT.icons === 'object') ? BOOT.icons : {};
  const _scaleSvg = (raw, sz) => String(raw || '').replace(/width="[^"]*"/, 'width="' + sz + '"').replace(/height="[^"]*"/, 'height="' + sz + '"');
  const bic = (n, s) => _scaleSvg(BIC[n] || UIC[n] || '', s || 24);
  const ic = (n, s) => _scaleSvg(UIC[n] || BIC[n] || UIC.music || '', s || 24);
  const IG_FALLBACK = {
    img: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" stroke="none"/><path d="m21 16-4.8-4.8a1.5 1.5 0 0 0-2.1 0L7 18.3"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0M12 17.5V21M9 21h6"/></svg>',
    stk: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M8.5 14.3a4.3 4.3 0 0 0 7 0"/></svg>',
  };
  const igIc = (n) => IGC[n] || IG_FALLBACK[n] || '';
  const BIG = /^(?=.*(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u20e3))(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\u200d\ufe0f\s]|[#*0-9]\ufe0f?\u20e3)+$/u;
  const COLORS = ['#0084ff', '#7646ff', '#ff5ca1', '#fa3c4c', '#ff7e29', '#ffc300', '#13cf13', '#20cef5', '#44bec7', '#6699cc', '#a695c7', '#d696bb'];
  const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '💯', '🙏', '😍', '😎', '🥳'];
  const seg = (s) => (window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(s), (x) => x.segment) : Array.from(s));
  const isEmojiClient = (e) => {
    if (typeof e !== 'string') return false;
    const s = e.trim();
    return s.length > 0 && s.length <= 24 && /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})/u.test(s) && !/[a-zA-Z0-9_<>&"'`]/.test(s);
  };
  const EMO_REC_KEY = 'emo_recent';
  const EMO_CATS = [
    {
      id: 'smileys',
      name: 'Smileys & People',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/></svg>',
      list: '😀😃😄😁😆🥹😅😂🤣🥲☺️😊😇🙂🙃😉😌😍🥰😘😗😙😚😋😛😝😜🤪🤨🧐🤓😎🥸🤩🥳😏😒😞😔😟😕🙁☹️😣😖😫😩🥺😢😭😤😠😡🤬🤯😳🥵🥶😶‍🌫️😱😨😰😥😓🤗🤔🫣🤭🫢🫡🤫🫠🤥😶🫥😐😑🫨😬🙄😯😦😧😮😲🥱😴🤤😪😮‍💨😵😵‍💫🤐🥴🤢🤮🤧😷🤒🤕🤑🤠😈👿👹👺🤡💩👻💀☠️👽👾🤖🎃😺😸😹😻😼😽🙀😿😾👋🤚🖐️✋🖖🫱🫲🫳🫴🫷🫸👌🤌🤏✌️🤞🫰🤟🤘🤙👈👉👆🖕👇☝️🫵👍👎✊👊🤛🤜👏🙌🫶👐🤲🤝🙏✍️💅🤳💪🦾🦵🦶👂🦻👃🧠🫀🫁🦷🦴👀👁️👅👄🫦👶🧒👦👧🧑👱👨🧔👩🧓👴👵🙍🙎🙅🙆💁🙋🧏🙇🤦🤷👮🕵️💂🥷👷🫅🤴👸👳👲🧕🤵👰🤰🫃🫄🤱👼🎅🤶🦸🦹🧙🧚🧛🧜🧝🧞🧟🧌💆💇🚶🧍🧎🏃💃🕺👯🧖🧗🤺🏇⛷️🏂🏌️🏄🚣🏊⛹️🏋️🚴🚵🤸🤼🤽🤾🤹🧘',
    },
    {
      id: 'animals',
      name: 'Animals & Nature',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="8.5" r="2"/><circle cx="12" cy="6.2" r="2"/><circle cx="16.5" cy="8.5" r="2"/><circle cx="5.2" cy="13" r="1.8"/><circle cx="18.8" cy="13" r="1.8"/><path d="M12 11.2c-2.8 0-5 2.4-5 4.8 0 1.6 1.2 2.8 2.7 2.8.9 0 1.6-.4 2.3-.4s1.4.4 2.3.4c1.5 0 2.7-1.2 2.7-2.8 0-2.4-2.2-4.8-5-4.8Z"/></svg>',
      list: '🐶🐱🐭🐹🐰🦊🐻🐼🐻‍❄️🐨🐯🦁🐮🐷🐽🐸🐵🙈🙉🙊🐒🐔🐧🐦🐤🐣🐥🦆🦅🦉🦇🐺🐗🐴🦄🐝🪱🐛🦋🐌🐞🐜🪰🪲🪳🦟🦗🕷️🕸️🦂🐢🐍🦎🦖🦕🐙🦑🦐🦞🦀🪼🐡🐠🐟🐬🐳🐋🦈🦭🐊🐅🐆🦓🦍🦧🦣🐘🦛🦏🐪🐫🦒🦘🦬🐃🐂🐄🐎🐖🐏🐑🦙🐐🦌🐕🐩🦮🐕‍🦺🐈🐈‍⬛🪶🐓🦃🦤🦚🦜🦢🦩🕊️🐇🦝🦨🦡🦫🦦🦥🐁🐀🐿️🦔🐾🐉🐲🌵🎄🌲🌳🌴🪵🌱🌿☘️🍀🎍🪴🎋🍃🍂🍁🪺🪹🍄🐚🪨🌾💐🌷🌹🥀🪷🌺🌸🌼🌻🌞🌝🌛🌜🌚🌕🌖🌗🌘🌑🌒🌓🌔🌙🌎🌍🌏🪐💫⭐🌟✨⚡☄️💥🔥🌪️🌈☀️🌤️⛅🌥️☁️🌦️🌧️⛈️🌩️🌨️❄️☃️⛄🌬️💨💧💦🫧☔☂️🌊🌫️',
    },
    {
      id: 'food',
      name: 'Food & Drink',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.8C10.5 5 7 5.2 5.8 8.3c-1.4 3.5.3 9.7 3.6 10.6 1 .3 1.8-.3 2.6-.3s1.6.6 2.6.3c3.3-.9 5-7.1 3.6-10.6-1.2-3.1-4.7-3.3-6.2-1.5Z"/><path d="M12 6.8c0-2 1.2-3.5 3-3.8"/></svg>',
      list: '🍏🍎🍐🍊🍋🍌🍉🍇🍓🫐🍈🍒🍑🥭🍍🥥🥝🍅🍆🥑🥦🥬🥒🌶️🫑🌽🥕🫒🧄🧅🥔🍠🫚🥐🥯🍞🥖🥨🧀🥚🍳🧈🥞🧇🥓🥩🍗🍖🦴🌭🍔🍟🍕🫓🥪🥙🧆🌮🌯🫔🥗🥘🫕🥫🍝🍜🍲🍛🍣🍱🥟🦪🍤🍙🍚🍘🍥🥠MOONCAKE🍢🍡🍧🍨🍦🥧🧁🍰🎂🍮🍭🍬🍫🍿🍩🍪🌰🥜🫘🍯🥛BABY_BOTTLE🫖☕🍵🧃🥤🧋🫙🍶🍺🍻🥂🍷🫗🥃🍸🍹🧉🍾🧊🥄🍴🍽️🥣🥡🥢🧂'.replace('MOONCAKE','🥮').replace('BABY_BOTTLE','🍼'),
    },
    {
      id: 'activity',
      name: 'Activities',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m12 7.5 3.6 2.6-1.4 4.2H9.8l-1.4-4.2L12 7.5Z"/><path d="M12 3v4.5M15.6 10.1l4.9-1.1M14.2 14.3l2.6 5.2M9.8 14.3l-2.6 5.2M8.4 10.1 3.5 9"/></svg>',
      list: '⚽🏀🏈⚾🥎🎾🏐🏉🥏🎱🪀🏓🏸🏒🏑🥍🏏🪃🥅⛳🪁🏹🎣🤿🥊🥋🎽🛹🛼🛷⛸️🥌🎿⛷️🏂🪂🏋️🤼🤸⛹️🤺🤾🏌️🏇🧘🏄🏊🤽🚣🧗🚵🚴🏆🥇🥈🥉🏅🎖️🏵️🎗️🎫🎟️🎪🤹🎭🩰🎨🎬🎤🎧🎼🎹🥁🪘🎷🎺ACCORDION🎸🪕🎻🪈🎲♟️🎯🎳🎮🕹️🎰🧩'.replace('ACCORDION','🪗'),
    },
    {
      id: 'travel',
      name: 'Travel & Places',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 0 1 16 0Z"/><path d="M12 5v8"/><path d="M12 13v6"/><path d="M5 19h14"/></svg>',
      list: '🚗🚕🚙🚌🚎🏎️🚓🚑🚒🚐🛻🚚🚛🚜🦯🦽🦼🛴🚲🛵🏍️🛺🚨🚔🚍🚘🚖🛞🚡🚠🚟🚃🚋🚞🚝🚄🚅🚈🚂🚆🚇🚊🚉✈️🛫🛬🛩️💺🛰️🚀🛸🚁🛶⛵🚤🛥️PASSENGER⛴️🚢⚓🛟⛽🚧🚦🚥🗺️🗿🗽🗼🏰🏯🏟️🎡🎢🎠⛲⛱️🏖️🏝️🏜️🌋⛰️🏔️🗻🏕️⛺🛖🏠🏡🏘️🏚️🏗️🏭🏢🏬🏣🏤🏥🏦🏨🏪🏫🏩💒🏛️⛪🕌🕍🛕🕋⛩️🛤️🛣️🗾🎑🏞️🌅🌄🌠🎇🎆🌇🌆🏙️🌃🌌🌉🌁'.replace('PASSENGER','🛳️'),
    },
    {
      id: 'objects',
      name: 'Objects',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.5 1.3 2.4h5c.1-.9.6-1.8 1.3-2.4A6 6 0 0 0 12 3Z"/></svg>',
      list: '⌚📱📲💻⌨️🖥️🖨️🖱️TRACKBALL🕹️🗜️💽💾💿📀📼📷📸📹🎥📽️🎞️📞☎️📟📠📺📻🎙️🎚️🎛️🧭⏱️TIMER⏰🕰️⌛⏳📡🔋🪫🔌💡🔦🕯️🪔🧯🛢️💸💵💴💶💷🪙💰💳💎⚖️🪜🧰🪛🔧🔨⚒️🛠️PICKAXE🪚🔩⚙️🪤🧱⛓️🧲🔫💣🧨🪓🔪🗡️⚔️🛡️🚬⚰️🪦URN🏺🔮📿🧿🪬💈⚗️🔭🔬🕳️🩹🩺💊💉🩸🧬🦠🧫🧪🌡️🧹🪠🧺🧻🚽🚰🚿🛁🛀🧼🪥RAZOR🧽🪣🧴🛎️🔑🗝️🚪🪑🛋️🛏️SLEEPING🧸🪆🖼️MIRRORWINDOW🛍️🛒🎁🎈🎏🎀🪄🎊🎉🎎🏮🎐🧧✉️📩📨📧💌📥📤📦🏷️🪧📪📫📬📭📮📯📜📃📄📑🧾📊📈📉🗒️🗓️📆📅🗑️📇🗃️🗳️🗄️📋📁📂🗂️🗞️📰📓📔📒📕📗📘📙📚📖🔖🧷🔗📎🖇️📐📏🧮📌📍✂️🖊️🖋️✒️🖌️🖍️📝✏️🔍🔎🔏🔐🔒🔓'.replace('TRACKBALL','🖲️').replace('TIMER','⏲️').replace('PICKAXE','⛏️').replace('URN','⚱️').replace('RAZOR','🪒').replace('SLEEPING','🛌').replace('MIRROR','🪞').replace('WINDOW','🪟'),
    },
    {
      id: 'symbols',
      name: 'Symbols',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.3a2.3 2.3 0 0 0 4.6 0V12a8.2 8.2 0 1 0-3.2 6.5"/></svg>',
      list: '❤️🧡💛💚💙💜🖤🤍🤎💔❤️‍🔥❤️‍🩹❣️💕💞💓💗💖💘💝💟🩷🩵🩶☮️✝️☪️🕉️☸️✡️🔯MENORAH☯️ORTHODOX🛐⛎♈♉♊♋♌♍♎♏♐♑♒♓🆔⚛️🉑☢️☣️📴📳🈶🈚🈸🈺🈷️✴️🆚💮🉐㊙️祝㊗️合🈵🈹🈲🅰️🅱️🆎🆑🅾️🆘❌⭕🛑⛔📛🚫💯💢♨️PEDESTRIANLITTERBIKE🚱UNDERAGE📵NOSMOKING❗❕❓❔‼️⁉️DIMBRIGHT🔱FLEURLISBEGINNER♻️CHECK✅💹SPARKLES✳️❎🌐💠Ⓜ️CYCLONESLEEPATMWATER♿PARKINGℹ️🔤🔡🔠🆖🆗UP🆒NEW🆓0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣9️⃣🔟🔢#️⃣*️⃣⏏️▶️⏸️⏯️⏹️⏺️⏭️⏮️⏩⏪⏫⏬◀️🔼🔽➡️⬅️⬆️⬇️↗️↘️↙️↖️↕️↔️↪️↩️⤴️⤵️🔀🔁🔂🔄🔃🎵🎶➕➖➗✖️🟰♾️💲💱™️©️®️〰️➰➿🔚BACKONTOPSOON✔️☑️🔘🔴🟠🟡🟢🔵🟣⚫⚪🟤🔺🔻🔸🔹🔶🔷🔳🔲▪️▫️◾◽◼️◻️🟥🟧🟨🟩🟦🟪⬛⬜🟫🔈🔇🔉🔊🔔🔕📣📢💬💭🗯️♠️♣️♥️♦️🃏🎴🀄🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛'.replace('MENORAH','🕎').replace('ORTHODOX','☦️').replace('祝','').replace('合','').replace('PEDESTRIAN','🚷').replace('LITTER','🚯').replace('BIKE','🚳').replace('UNDERAGE','🔞').replace('NOSMOKING','🚭').replace('DIM','🔅').replace('BRIGHT','🔆').replace('FLEURLIS','⚜️').replace('BEGINNER','🔰').replace('CHECK','✅').replace('SPARKLES','❇️').replace('CYCLONE','🌀').replace('SLEEP','💤').replace('ATM','🏧').replace('WATER','🚾').replace('PARKING','🅿️').replace('UP','🆙').replace('NEW','🆕').replace('BACK','🔙').replace('ON','🔛').replace('TOP','🔝').replace('SOON','🔜'),
    },
    {
      id: 'flags',
      name: 'Flags',
      icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 5h11l-2 4 2 4H5"/></svg>',
      list: '🏁🚩🎌🏴🏳️🏳️‍🌈🏳️‍⚧️🏴‍☠️🇧🇩🇮🇳🇵🇰🇺🇸🇬🇧🇨🇦🇦🇺🇸🇦🇦🇪🇶🇦🇰🇼🇴🇲🇧🇭🇪🇬🇹🇷🇲🇾🇮🇩🇸🇬🇹🇭🇻🇳🇵🇭🇯🇵🇰🇷🇨🇳🇭🇰🇹🇼🇳🇵🇱🇰🇦🇫🇮🇷🇮🇶🇸🇾🇯🇴🇱🇧🇵🇸🇾🇪🇩🇿🇲🇦🇹🇳🇱🇾🇸🇩🇳🇬🇿🇦🇰🇪🇪🇹🇬🇭🇧🇷🇦🇷🇲🇽🇨🇴🇨🇱🇵🇪🇨🇺🇯🇲🇩🇪🇫🇷🇮🇹🇪🇸🇵🇹🇳🇱🇧🇪🇨🇭🇦🇹🇸🇪🇳🇴🇩🇰🇫🇮🇮🇪🇵🇱🇨🇿🇭🇺🇷🇴🇺🇦🇷🇺🇬🇷🇳🇿',
    },
  ].map((cat) => Object.assign({}, cat, { items: Array.from(new Set(seg(cat.list))).filter((ch) => isEmojiClient(ch)) }));
  const EMOJI = Array.from(new Set(EMO_CATS.flatMap((c) => c.items)));
  const EMO_KW = {
    '😀':'smile happy grin','😃':'smile happy joy','😄':'smile laugh happy','😁':'grin smile teeth','😆':'laugh haha lol','😅':'sweat laugh relief','😂':'laugh cry lol funny','🤣':'rofl laugh crying funny','😊':'blush smile happy warm','😇':'angel innocent halo','🙂':'smile slight','😉':'wink flirt','😌':'relief calm peaceful','😍':'love heart eyes crush','🥰':'love hearts adore cute','😘':'kiss love heart','😗':'kiss','😋':'yum delicious tongue','😛':'tongue playful','😜':'wink tongue crazy','🤪':'crazy silly goofy','😎':'cool sunglasses swag','🤩':'star struck amazed','🥳':'party celebrate birthday','😏':'smirk','😒':'unamused annoyed','😞':'sad disappointed','😔':'sad pensive','😟':'worried','😕':'confused','🙁':'frown sad','😣':'struggle','😖':'confound','😫':'tired','😩':'weary','🥺':'pleading puppy eyes cute','😢':'cry tear sad','😭':'sob cry loud sad','😤':'angry huff','😠':'angry mad','😡':'rage angry mad red','🤬':'curse swear angry','🤯':'mind blown shocked','😳':'blushed shocked','🥵':'hot heat','🥶':'cold freeze ice','😱':'scream fear scared','😨':'fear scared','😰':'anxious sweat','🤗':'hug warm','🤔':'think hmm','🤫':'shush quiet secret','😐':'neutral meh','😑':'expressionless','😬':'awkward grimace','🙄':'eye roll','😮':'wow surprised','😲':'shocked amazed','🥱':'yawn sleepy','😴':'sleep zzz tired','🤢':'sick nauseous','🤮':'vomit sick','🤧':'sneeze cold','😷':'mask sick','🤒':'fever sick','🤕':'hurt bandage','🤑':'money rich dollar','🤠':'cowboy hat','😈':'devil evil purple','💩':'poop funny','👻':'ghost boo','💀':'skull dead','👽':'alien ufo','🤖':'robot bot','🎃':'pumpkin halloween',
    '👍':'like ok thumbs up yes good','👎':'dislike thumbs down no bad','👊':'punch fist','✊':'fist power','👏':'clap applause bravo','🙌':'hooray praise hands','🤝':'handshake deal friend','🙏':'pray please thanks namaste','✌️':'peace victory two','🤞':'fingers crossed luck','🤟':'love you','🤘':'rock','👌':'ok fine perfect','💪':'muscle strong gym','👀':'eyes look watch','❤️':'heart love red','🧡':'heart orange','💛':'heart yellow','💚':'heart green','💙':'heart blue','💜':'heart purple','🖤':'heart black','🤍':'heart white','💔':'broken heart sad','💕':'hearts love','💖':'sparkle heart','💘':'cupid heart','💋':'kiss lips','💯':'100 perfect hundred','🔥':'fire lit hot flame','✨':'sparkle shine magic','⭐':'star','🌟':'glowing star','⚡':'lightning bolt fast','🌈':'rainbow','☀️':'sun sunny bright','🌙':'moon night','❄️':'snow cold winter','🎉':'party celebrate confetti','🎊':'confetti celebrate','🎁':'gift present birthday','🎂':'cake birthday','🎈':'balloon party','🏆':'trophy win champion','🥇':'gold medal win','⚽':'football soccer ball','🏀':'basketball','🎮':'game gaming controller','🎵':'music note song','🎶':'music notes song','🎤':'mic sing karaoke','🎧':'headphones music','🎸':'guitar music','📱':'phone mobile','💻':'laptop computer','📷':'camera photo','💡':'idea light bulb','📚':'books study','💰':'money bag cash','💸':'money fly cash','🚗':'car drive','✈️':'plane flight travel','🚀':'rocket launch space','🏠':'house home','🕌':'mosque islam eid','🕋':'kaaba mecca','🌍':'earth world globe',
    '🐶':'dog puppy pet','🐱':'cat kitty pet','🐭':'mouse','🐹':'hamster','🐰':'rabbit bunny','🦊':'fox','🐻':'bear','🐼':'panda','🐨':'koala','🐯':'tiger','🦁':'lion','🐮':'cow','🐷':'pig','🐸':'frog','🐵':'monkey','🐔':'chicken','🐧':'penguin','🐦':'bird','🦄':'unicorn','🐝':'bee','🦋':'butterfly','🐢':'turtle','🐍':'snake','🐙':'octopus','🐬':'dolphin','🐳':'whale','🦈':'shark','🌸':'flower sakura','🌹':'rose flower love','🌻':'sunflower','🌴':'palm tree beach','🍀':'clover luck',
    '🍎':'apple fruit','🍌':'banana fruit','🍉':'watermelon fruit','🍇':'grapes fruit','🍓':'strawberry fruit','🥭':'mango fruit','🍍':'pineapple fruit','🍔':'burger fast food','🍕':'pizza','🍟':'fries','🍗':'chicken meat','🍜':'noodles ramen','🍚':'rice','🍩':'donut','🍪':'cookie','🍰':'cake sweet','🍫':'chocolate','☕':'coffee tea','🍵':'tea','🥤':'drink soda juice','🧋':'boba bubble tea','🍦':'ice cream',
    '🇧🇩':'bangladesh bd flag','🇮🇳':'india in flag','🇵🇰':'pakistan pk flag','🇺🇸':'usa america us flag','🇬🇧':'uk britain flag','🇨🇦':'canada flag','🇦🇺':'australia flag','🇸🇦':'saudi arabia flag','🇦🇪':'uae dubai flag','🇹🇷':'turkey flag','🇲🇾':'malaysia flag','🇯🇵':'japan flag','🇰🇷':'south korea flag','🇨🇳':'china flag','🇩🇪':'germany flag','🇫🇷':'france flag','🇮🇹':'italy flag','🇪🇸':'spain flag','🇧🇷':'brazil flag','🇵🇸':'palestine flag'
  };
  function readEmoRecent() {
    const raw = LS.get(EMO_REC_KEY, []);
    if (!Array.isArray(raw)) return [];
    return Array.from(new Set(raw.filter((x) => typeof x === 'string' && isEmojiClient(x)))).slice(0, 24);
  }
  function trackEmoUse(em) {
    if (!isEmojiClient(em)) return;
    const rec = readEmoRecent().filter((x) => x !== em);
    rec.unshift(em);
    LS.set(EMO_REC_KEY, rec.slice(0, 24));
  }
  const emoUrl = (em) => {
    const E = window.__emj;
    if (E && typeof E.url === 'function') { try { const u = E.url(em); if (u) return u; } catch (e) {} }
    if (E && typeof E.img === 'function') { try { const el = E.img(em); const src = el && (el.getAttribute('src') || el.src); if (src) return src; } catch (e) {} }
    return '';
  };
  const emoBtnHtml = (em, act, extraCls) => {
    const u = emoUrl(em);
    const cls = 'emo-b' + (extraCls ? ' ' + extraCls : '');
    return '<button type="button" class="' + cls + '" data-x="' + act + '" data-e="' + esc(em) + '">' +
      (u ? '<img class="emo-i" loading="lazy" decoding="async" draggable="false" src="' + esc(u) + '" alt="">' : '<span class="emo-t">' + esc(em) + '</span>') +
    '</button>';
  };
  const renderEmoInto = (el, em) => {
    if (!el) return;
    const v = String(em || '👍');
    const u = emoUrl(v);
    el.dataset.e = v;
    if (u) {
      el.innerHTML = '<img class="emo-i" decoding="async" draggable="false" src="' + esc(u) + '" alt="">';
      bindEmoImgs(el);
    } else {
      el.innerHTML = '';
      const sp = document.createElement('span');
      sp.className = 'emo-t';
      sp.textContent = v;
      el.appendChild(sp);
    }
  };
  const bindEmoImgs = (root) => {
    if (!root) return;
    root.querySelectorAll('img.emo-i').forEach((img) => {
      img.addEventListener('error', () => {
        if (img.dataset.fb) return;
        img.dataset.fb = '1';
        const btn = img.closest('[data-e]');
        const sp = document.createElement('span');
        sp.className = 'emo-t';
        sp.textContent = btn ? (btn.dataset.e || '') : '';
        img.replaceWith(sp);
      }, { once: true });
    });
  };
  const SEE_MORE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16V8"/><path d="M8.5 11.5L12 8l3.5 3.5"/></svg>';
  const SEE_MORE_SPIN_SVG = '<svg class="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
  const toTsClient = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
    if (typeof v === 'string' && v.trim()) {
      const p = Date.parse(v);
      if (Number.isFinite(p)) return p;
    }
    return 0;
  };

  // ---------- state (server-hydrated + instant cache) ----------
  const cachedHome = LS.get(CACHE_KEY, null);
  const initMe = BOOT.meFull || Object.assign({ displayName: BOOT.me.username, title: BOOT.me.username }, BOOT.me);
  const initThreads = Array.isArray(BOOT.initialThreads) ? BOOT.initialThreads
    : (cachedHome && cachedHome.u === BOOT.me.username && Array.isArray(cachedHome.threads) ? cachedHome.threads : []);
  const initReqIn = BOOT.initialRequests && Array.isArray(BOOT.initialRequests.incoming) ? BOOT.initialRequests.incoming
    : (cachedHome && cachedHome.u === BOOT.me.username && Array.isArray(cachedHome.reqIn) ? cachedHome.reqIn : []);
  const initReqOut = BOOT.initialRequests && Array.isArray(BOOT.initialRequests.outgoing) ? BOOT.initialRequests.outgoing
    : (cachedHome && cachedHome.u === BOOT.me.username && Array.isArray(cachedHome.reqOut) ? cachedHome.reqOut : []);

  const S = {
    me: initMe, tab: 'chats', threads: initThreads, reqIn: initReqIn, reqOut: initReqOut,
    appUpdate: BOOT.appUpdate || { available: false },
    stack: [], sheet: null, sheetActs: null, sheetLock: false, q: '', found: [], sug: [], sig: '', seen: {}, boot: true, failed: 0, lib: null, sup: 0,
    sound: LS.get('sound', true), pref: { theme: LS.get('theme', 'dark'), font: LS.get('font', 'siliguri') },
  };
  let sheetHist = false, skip = 0, polling = false, timer = null, again = false, lastBackAt = 0;
  const back = () => {
    const now = Date.now();
    if (now - lastBackAt < 180) return;
    lastBackAt = now;
    history.back();
  };

  // Seed seen map from hydrated threads so initial paint doesn't ding for old messages
  S.threads.forEach((t) => { if (t.last) S.seen[t.other.username] = t.last.id; });
  if (BOOT.initialThreads) saveHomeCache();

  // ---------- utils ----------
  const T = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  const dayLabel = (t) => { const d = new Date(t), n = new Date(); if (sameDay(d, n)) return 'Today'; if (sameDay(d, new Date(n - 864e5))) return 'Yesterday'; return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== n.getFullYear() ? 'numeric' : undefined }); };
  const short = (t) => { const d = new Date(t), n = new Date(); if (sameDay(d, n)) return T(t); if ((n - d) / 864e5 < 6) return d.toLocaleDateString([], { weekday: 'short' }); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; };
  const mfmt = (n) => { n = Number(n) || 0; for (const [v, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= v) return (n / v).toFixed(1).replace(/\.0$/, '') + s; return String(Math.floor(n)); };
  const fmtMB = (b) => { b = Number(b) || 0; return b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'; };
  const bal = (o) => (o && !o.group && o.money != null ? ' <small class="bal-ico">' + ic('wallet', 12) + mfmt(o.money) + '</small>' : '');
  const statusText = (o) => (o.sub ? o.sub : o.online ? 'Active now' : o.lastSeen ? 'Active ' + ago(o.lastSeen) : '');
  const fmtD = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const SM_SAFE_DEC = (v) => { try { return decodeURIComponent(String(v || '').replace(/\+/g, ' ')); } catch (e) { return String(v || ''); } };
  function parseSocialVideoLink(raw) {
    let s = String(raw || '').trim();
    if (!s || s.length > 2048 || /^(?:javascript|data|vbscript|file|blob):/i.test(s)) return null;
    const isYt = (h) => h === 'youtu.be' || h === 'www.youtu.be' || h === 'youtube.com' || h.endsWith('.youtube.com') || h === 'youtube-nocookie.com' || h === 'www.youtube-nocookie.com';
    const isFb = (h) => /^(?:www\.|m\.|mbasic\.|web\.|touch\.|mobile\.|business\.|d\.|x\.|free\.|mtouch\.|upload\.|l\.|lm\.|[a-z]{2}(?:-[a-z]{2})?\.)?facebook\.com$/.test(h) || h === 'fb.watch' || h === 'www.fb.watch' || h === 'fb.gg' || h === 'www.fb.gg' || h === 'fb.me' || h === 'www.fb.me';
    const isIg = (h) => /^(?:www\.|m\.)?(?:instagram\.com|instagr\.am|ddinstagram\.com|kkinstagram\.com|vxinstagram\.com)$/.test(h);
    const split = (str) => {
      const m = /^(https?):\/\/([^/?#@\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?(#.*)?$/i.exec(str);
      if (!m) return null;
      const host = m[2].toLowerCase().replace(/:\d+$/, '');
      if (!host || host === 'localhost' || /\.local$|\.internal$/i.test(host) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.indexOf(':') >= 0) return null;
      const params = {};
      if (m[4] && m[4].length > 1) {
        m[4].slice(1).split('&').forEach((kv) => {
          if (!kv) return;
          const eq = kv.indexOf('=');
          const k = SM_SAFE_DEC(eq >= 0 ? kv.slice(0, eq) : kv).toLowerCase();
          if (k && !(k in params)) params[k] = SM_SAFE_DEC(eq >= 0 ? kv.slice(eq + 1) : '');
        });
      }
      return { host, p: m[3] || '/', qp: params };
    };
    let u = null;
    for (let hop = 0; hop < 3; hop++) {
      u = split(s);
      if (!u) return null;
      if ((u.host === 'l.facebook.com' || u.host === 'lm.facebook.com') && /^\/l\.php$/i.test(u.p) && u.qp.u) { s = u.qp.u; continue; }
      if (isFb(u.host) && /^\/plugins\/video\.php$/i.test(u.p) && u.qp.href) { s = u.qp.href; continue; }
      if (isYt(u.host) && /^\/attribution_link$/i.test(u.p) && u.qp.u) { s = u.qp.u.charAt(0) === '/' ? 'https://www.youtube.com' + u.qp.u : u.qp.u; continue; }
      if (isYt(u.host) && /^\/redirect$/i.test(u.p) && u.qp.q) { s = u.qp.q; continue; }
      if (isYt(u.host) && /^\/oembed$/i.test(u.p) && u.qp.url) { s = u.qp.url; continue; }
      break;
    }
    if (!u) return null;
    const h = u.host, p = u.p, qp = u.qp;
    if (isYt(h)) {
      if ((h === 'youtu.be' || h === 'www.youtu.be') && /^[A-Za-z0-9_-]{11}$/.test(p.split('/').filter(Boolean)[0] || '')) return { platform: 'youtube', url: s };
      if (/^[A-Za-z0-9_-]{11}$/.test(qp.v || qp.vi || '')) return { platform: 'youtube', url: s };
      if (/^\/(?:shorts|live|embed|v|e|vi|reel|watch)\/[A-Za-z0-9_-]{11}(?:\/|$)/i.test(p)) return { platform: 'youtube', url: s };
      if (/^\/playlist\/?$/i.test(p) && qp.list) return { platform: 'youtube', url: s };
      if (/^\/clip\/[A-Za-z0-9_-]{8,64}/i.test(p)) return { platform: 'youtube', url: s };
      if (/^\/(?:@[A-Za-z0-9._-]+|channel\/[A-Za-z0-9_-]+|c\/[^/]+|user\/[^/]+)\/?/i.test(p)) return { platform: 'youtube', url: s };
      if (/^\/results\/?$/i.test(p) && qp.search_query) return { platform: 'youtube', url: s };
      return null;
    }
    if (isFb(h)) {
      if ((h === 'fb.watch' || h === 'www.fb.watch') && /^\/[A-Za-z0-9_-]{3,40}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if ((h === 'fb.gg' || h === 'www.fb.gg') && /^\/v\/[A-Za-z0-9_-]{3,60}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if ((h === 'fb.me' || h === 'www.fb.me') && /^\/[A-Za-z0-9._-]{3,60}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/watch(?:\/live)?\/?$/i.test(p) && (qp.v || qp.video_id)) return { platform: 'facebook', url: s };
      if (/^\/(?:reel|reels)\/\d{5,30}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/share\/(?:[vrp]\/)?[A-Za-z0-9_-]{4,64}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/(?:[^/]+)\/videos\/(?:vb\.[^/]+\/)?(?:[^/]+\/)?\d{5,30}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/(?:[^/]+)\/reels\/\d{5,30}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/groups\/[^/]+\/(?:videos|posts|permalink)\/[A-Za-z0-9_-]{5,64}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/[^/]+\/posts\/[A-Za-z0-9_-]{5,80}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/video\.php$/i.test(p) && (qp.v || qp.id)) return { platform: 'facebook', url: s };
      if (/^\/video\/embed\/?$/i.test(p) && qp.video_id) return { platform: 'facebook', url: s };
      if (/^\/(?:story|permalink)\.php$/i.test(p) && qp.story_fbid) return { platform: 'facebook', url: s };
      if (/^\/photo(?:\.php)?\/?$/i.test(p) && qp.fbid) return { platform: 'facebook', url: s };
      if (/^\/live\/\d{5,30}\/?$/i.test(p)) return { platform: 'facebook', url: s };
      if (/^\/profile\.php$/i.test(p) && qp.v) return { platform: 'facebook', url: s };
      return null;
    }
    if (isIg(h)) {
      if (/^\/(?:reel|reels|p|tv)\/[A-Za-z0-9_-]{5,40}(?:\/embed)?\/?$/i.test(p)) return { platform: 'instagram', url: s };
      if (/^\/share\/(?:(?:reel|p)\/)?[A-Za-z0-9_-]{5,64}\/?$/i.test(p)) return { platform: 'instagram', url: s };
      if (/^\/[A-Za-z0-9._]{1,35}\/(?:reel|p)\/[A-Za-z0-9_-]{5,40}(?:\/embed)?\/?$/i.test(p)) return { platform: 'instagram', url: s };
      if (/^\/stories\/[A-Za-z0-9._]{1,35}\/\d{5,30}\/?$/i.test(p)) return { platform: 'instagram', url: s };
      if (/^\/reels\/audio\/\d{5,30}\/?$/i.test(p)) return { platform: 'instagram', url: s };
      return null;
    }
    return null;
  }
  const rich = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, (u) => {
    const raw = u.replace(/&amp;/g, '&');
    const sm = parseSocialVideoLink(raw);
    if (sm) return '<a href="' + u + '" data-st-video="1" data-st-plat="' + sm.platform + '">' + u + '</a>';
    return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
  }).replace(/\n/g, '<br>');
  const plain = (m) => (m.game ? (m.game.kind === 'militia' ? '🎯 Sky Militia' : '🎲 Ludo game') : m.deleted ? 'Message unsent' : m.ytShort ? ((m.ytShort.isLive ? '🔴 LIVE Short' : '▶ Shorts') + (m.ytShort.author ? ' · ' + m.ytShort.author : '')) : m.text ? m.text.slice(0, 80) : m.video ? '🎬 Video' : m.image ? '📷 Photo' : m.voice ? '🎤 Voice message' : m.sticker ? 'Sticker' : m.gif ? 'GIF' : '');
  const isAiBotUser = (u) => !!(u && (u.isBot || String(u.username || '').trim().toLowerCase() === 'social_chat'));
  function av(u, size, dot) {
    const name = u.displayName || u.username || '?';
    const h = hue(u.username || name);
    const isBotAv = !!(u && u.avatar && isAiBotUser(u));
    const inner = u.avatar ? '<img src="' + esc(u.avatar) + '" alt="" loading="lazy" decoding="async">' : esc(Array.from(name)[0] ? Array.from(name)[0].toUpperCase() : '?');
    const bg = u.avatar ? '' : 'background:linear-gradient(135deg,hsl(' + h + ',70%,55%),hsl(' + ((h + 40) % 360) + ',70%,45%));';
    return '<span class="av' + (isBotAv ? ' av-bot' : '') + '" style="--s:' + (size || 40) + 'px;' + bg + '">' + inner + (dot ? '<i class="dot"></i>' : '') + '</span>';
  }
  let toastT;
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); };
  let banT;
  function banner(o, text, fn) {
    const b = $('#banner');
    b.innerHTML = av(o, 40) + '<div class="grow"><b>' + esc(o.title) + '</b><span>' + esc(text) + '</span></div>';
    b.onclick = () => { b.classList.remove('on'); fn(); };
    b.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('on'), 4000);
  }
  async function api(p, body, method) {
    const opt = { method: method || (body ? 'POST' : 'GET'), headers: {} };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(p, opt);
    if (r.status === 401) { location.href = '/login'; throw new Error('Login required'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }
  function ding() {
    try {
      const tc = topChat();
      if (tc && tc.rec && !tc.rec.paused) return;
      if (typeof CAF === 'object' && CAF) {
        const st = CAF.getState();
        if (st && st.kind === 'record' && (st.state === 'acquiring' || st.state === 'playing')) return;
      }
      const ac = S.ac || (S.ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended' && typeof ac.resume === 'function') { try { ac.resume().catch(() => {}); } catch (e) {} }
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(t + 0.26);
    } catch (e) { /* ignore */ }
  }
  function fitCanvas(file, o) {
    return new Promise((ok, no) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        let sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height, sx = 0, sy = 0, w, h;
        if (!sw || !sh) { URL.revokeObjectURL(url); return no(new Error('Could not read that image')); }
        const mayAlpha = !!(o && o.preserveAlpha && (!file || !file.type || !/^image\/jpe?g$/i.test(file.type)));
        let hasAlpha = false;
        if (mayAlpha) {
          try {
            const pr = Math.min(1, 96 / Math.max(sw, sh));
            const pw = Math.max(1, Math.round(sw * pr)), ph = Math.max(1, Math.round(sh * pr));
            const pcv = document.createElement('canvas'); pcv.width = pw; pcv.height = ph;
            const pcx = pcv.getContext('2d');
            pcx.drawImage(img, 0, 0, pw, ph);
            const d = pcx.getImageData(0, 0, pw, ph).data;
            for (let i = 3; i < d.length; i += 4) { if (d[i] < 250) { hasAlpha = true; break; } }
          } catch (_) { hasAlpha = true; }
        }
        if (hasAlpha) {
          const lim = (o && (o.max || Math.max(o.w || 0, o.h || 0))) || 320;
          const r = Math.min(1, lim / Math.max(sw, sh));
          w = Math.max(1, Math.round(sw * r)); h = Math.max(1, Math.round(sh * r));
        } else if (o.w && o.h) {
          const r = Math.max(o.w / sw, o.h / sh); const cw = o.w / r, ch = o.h / r; sx = (sw - cw) / 2; sy = (sh - ch) / 2; sw = cw; sh = ch; w = o.w; h = o.h;
        } else {
          const r = Math.min(1, (o.max || 1600) / Math.max(sw, sh)); w = Math.max(1, Math.round(sw * r)); h = Math.max(1, Math.round(sh * r));
        }
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d');
        if (!hasAlpha) { cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); }
        cx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        cv._hasAlpha = hasAlpha;
        URL.revokeObjectURL(url); ok(cv);
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Could not read that image')); };
      img.src = url;
    });
  }
  function fit(file, o) {
    return fitCanvas(file, o || {}).then((cv) => (cv._hasAlpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', (o && o.q) || 0.85)));
  }
  function fitBlob(file, o) {
    return fitCanvas(file, o || {}).then((cv) => new Promise((ok, no) => {
      if (typeof cv.toBlob !== 'function') return no(new Error('toBlob unavailable'));
      cv.toBlob((blob) => (blob && blob.size > 0 ? ok(blob) : no(new Error('Could not compress image'))), 'image/jpeg', (o && o.q) || 0.86);
    }));
  }

  // ---------- prefs ----------
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  function applyPrefs() {
    const dark = S.pref.theme === 'dark' || (S.pref.theme === 'auto' && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.font = S.pref.font;
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#000000' : '#eaf1f8';
    const tc = topChat();
    if (tc && tc.applyBg) tc.applyBg();
  }
  if (mq.addEventListener) mq.addEventListener('change', applyPrefs);

  // ---------- page + sheet manager ----------
  let settleT = null;
  function syncPageLayers(waitSettle) {
    clearTimeout(settleT);
    const app = $('#app');
    const len = S.stack.length;
    S.stack.forEach((p, i) => { p.el.style.zIndex = String(10 + i * 2); });
    if (!len) {
      app.classList.remove('has-sub');
      if (S.homeDirty) { S.homeDirty = false; drawTab(true); }
      return;
    }
    const top = S.stack[len - 1];
    top.el.classList.remove('under');
    const applySettled = () => {
      if (S.stack[S.stack.length - 1] !== top) return;
      app.classList.add('has-sub');
      S.stack.forEach((p, i) => {
        const isTop = i === S.stack.length - 1;
        p.el.classList.toggle('settled', isTop);
        p.el.classList.toggle('under', !isTop);
      });
    };
    if (waitSettle) settleT = setTimeout(applySettled, 290);
    else applySettled();
  }
  function pushPage(kind, html, init, extra) {
    const el = document.createElement('section'); el.className = 'page ' + kind; el.innerHTML = html;
    el.style.zIndex = String(10 + S.stack.length * 2);
    $('#app').appendChild(el);
    const ent = Object.assign({
      kind, el, acts: {}, _closed: false,
      close() {
        if (ent._closed) return;
        ent._closed = true;
        clearTimeout(settleT);
        const sIdx = S.stack.indexOf(ent);
        if (sIdx >= 0) S.stack.splice(sIdx, 1);
        const active = document.activeElement;
        if (active && el.contains(active) && active.blur) { try { active.blur(); } catch (_) {} }
        el.classList.remove('settled', 'under');
        const nextTop = S.stack[S.stack.length - 1];
        if (nextTop) nextTop.el.classList.remove('under');
        else { $('#app').classList.remove('has-sub'); if (S.homeDirty) { S.homeDirty = false; drawTab(true); } }
        void el.offsetWidth;
        el.classList.remove('on');
        setTimeout(() => { try { el.remove(); } catch (_) {} }, 270);
        if (ent.onClose) ent.onClose();
        syncPageLayers(false);
      },
    }, extra || {});
    S.stack.push(ent);
    if (sheetHist) { sheetHist = false; history.replaceState({ p: S.stack.length }, ''); } else history.pushState({ p: S.stack.length }, '');
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!ent._closed) { el.classList.add('on'); syncPageLayers(true); } }));
    if (init) init(ent, el);
    return ent;
  }
  function sheet(html, cls, acts, locked) {
    closeSheet(true);
    const w = document.createElement('div'); w.className = 'sheetw';
    w.innerHTML = '<div class="sheet ' + (cls || '') + '">' + html + '</div>';
    $('#app').appendChild(w); S.sheet = w; S.sheetActs = acts || {}; S.sheetLock = !!locked;
    w.addEventListener('click', (e) => { if (e.target === w && !S.sheetLock) closeSheet(); });
    requestAnimationFrame(() => w.classList.add('on'));
    if (!sheetHist) { history.pushState({ sh: 1 }, ''); sheetHist = true; }
    return w.firstChild;
  }
  function closeSheet(keep) {
    const w = S.sheet; S.sheet = null; S.sheetLock = false;
    if (w) {
      if (typeof w._onClose === 'function') { try { w._onClose(); } catch (e) {} }
      w.classList.remove('on'); setTimeout(() => w.remove(), 200);
    }
    if (sheetHist && !keep) { sheetHist = false; skip++; history.back(); }
  }
  function resetToHome() {
    lastBackAt = 0;
    if (S.sheet || sheetHist) closeSheet(true);
    sheetHist = false;
    while (S.stack.length) {
      const p = S.stack.pop();
      if (p && typeof p.close === 'function') p.close();
    }
    const app = $('#app');
    if (app) app.classList.remove('has-sub');
    if (S.homeDirty) { S.homeDirty = false; drawTab(true); }
    try { history.replaceState({ p: 0 }, ''); } catch (e) {}
  }
  window.addEventListener('popstate', () => {
    lastBackAt = 0;
    if (skip > 0) { skip--; return; }
    if (S.sheet || sheetHist) {
      if (S.sheetLock) { history.pushState({ sh: 1 }, ''); toast('Please download the required update'); return; }
      sheetHist = false; const w = S.sheet; S.sheet = null;
      if (w) {
        if (typeof w._onClose === 'function') { try { w._onClose(); } catch (e) {} }
        w.classList.remove('on'); setTimeout(() => w.remove(), 200);
      }
      return;
    }
    const top = S.stack[S.stack.length - 1];
    if (top && top.lock) { history.pushState({ p: S.stack.length }, ''); toast('Finish setting up your profile first'); return; }
    const p = S.stack.pop(); if (p) p.close();
    // Returning from Inbox (p=chat) now reveals the Messenger conversation list (#home) instead of jumping straight to SocialTube Home.
    // SocialTube closes Messenger on the NEXT (3rd) Back press via parent popstate, or when Escape/backToHome is pressed on #home.
    if (!p && inIframe && S.stack.length === 0) {
      const app = $('#app');
      if (app) app.classList.remove('has-sub');
    }
  });
  const topChat = () => { for (let i = S.stack.length - 1; i >= 0; i--) if (S.stack[i].kind === 'chat') return S.stack[i]; return null; };
  function isChatOverlayParent() {
    try {
      return Boolean(window.parent && window.parent !== window && window.parent.location.origin === location.origin && window.parent.document && window.parent.document.getElementById('cov'));
    } catch (e) { return false; }
  }
  function confirmBox(title, text, ok, fn, danger) {
    sheet('<h3>' + esc(title) + '</h3><p style="color:var(--mu);margin:0 4px 14px">' + esc(text) + '</p><div class="pacts"><button class="pill" data-x="no">Cancel</button><button class="pill ' + (danger ? 'dng' : 'pri') + '" data-x="yes">' + esc(ok) + '</button></div>', '', { no: () => closeSheet(), yes: () => { closeSheet(); fn(); } });
  }
  // ---------- centralized Messenger Audio Focus Manager ----------
  function createChatAudioFocus(env) {
    env = env || {};
    let seq = 0;
    let current = null;
    const owners = Object.create(null);
    const instanceId = String(env.instanceId || ('chat_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36)));
    let bc = null;

    function callSafe(fn, a, b) {
      if (typeof fn !== 'function') return;
      try { fn(a, b); } catch (e) {}
    }

    function isIframeMode() {
      return typeof env.isIframe === 'function' ? !!env.isIframe() : !!env.isIframe;
    }

    function ensureBc() {
      if (bc || env.broadcastChannel === false || isIframeMode()) return bc;
      try {
        if (typeof env.createBroadcastChannel === 'function') bc = env.createBroadcastChannel('at_audio_focus_v1');
        else if (typeof BroadcastChannel === 'function') bc = new BroadcastChannel('at_audio_focus_v1');
        if (bc) {
          bc.onmessage = (ev) => {
            const d = ev && ev.data;
            if (!d || d.type !== 'claim' || d.instanceId === instanceId) return;
            yieldAll('remote-focus');
          };
        }
      } catch (e) { bc = null; }
      return bc;
    }

    function broadcastClaim(owner, sourceId, streamKey, kind) {
      if (isIframeMode()) return;
      const ch = ensureBc();
      if (!ch) return;
      try {
        ch.postMessage({ type: 'claim', instanceId, owner, sourceId, streamKey, kind, ts: Date.now() });
      } catch (e) {}
    }

    function setOsAudioSession(kind) {
      if (isIframeMode() || kind === 'record') return;
      try {
        const nav = env.navigator || (typeof navigator !== 'undefined' ? navigator : null);
        if (nav && nav.audioSession) {
          nav.audioSession.type = 'playback';
        }
      } catch (e) {}
    }

    function syncMediaSessionState(state, meta) {
      if (isIframeMode()) return;
      if (typeof env.syncMediaSession === 'function') {
        try { env.syncMediaSession(state, meta, current); } catch (e) {}
      }
    }

    function notifyParent(payload) {
      if (!isIframeMode() || typeof env.postToParent !== 'function') return;
      try { env.postToParent(payload); } catch (e) {}
    }

    function registerOwner(name, handlers) {
      if (!name) return;
      owners[name] = Object.assign({}, owners[name] || {}, handlers || {});
    }

    function stopOtherOwners(exceptOwner, reason) {
      const keys = Object.keys(owners);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === exceptOwner) continue;
        const h = owners[k];
        if (h && typeof h.onLoseFocus === 'function') callSafe(h.onLoseFocus, reason || 'focus-taken', exceptOwner);
        else if (h && typeof h.onPause === 'function') callSafe(h.onPause, reason || 'focus-taken', exceptOwner);
      }
    }

    function requestFocus(req) {
      req = req || {};
      const owner = String(req.owner || '');
      if (!owner) return { granted: false, duplicate: false, token: 0 };
      const sourceId = req.sourceId != null ? String(req.sourceId) : '';
      const streamKey = req.streamKey != null ? String(req.streamKey) : sourceId;
      const kind = req.kind === 'video' ? 'video' : (req.kind === 'record' ? 'record' : 'audio');

      if (
        !req.force &&
        current &&
        current.owner === owner &&
        current.sourceId === sourceId &&
        current.streamKey === streamKey &&
        current.kind === kind &&
        (current.state === 'acquiring' || current.state === 'playing')
      ) {
        return { granted: true, duplicate: true, token: current.token };
      }

      const prev = current;
      if (prev) {
        if (prev.owner !== owner) {
          const ph = owners[prev.owner];
          if (ph && typeof ph.onLoseFocus === 'function') callSafe(ph.onLoseFocus, 'focus-taken', owner);
          else if (ph && typeof ph.onPause === 'function') callSafe(ph.onPause, 'focus-taken', owner);
          callSafe(env.suspendAudioContext, prev.owner, owner);
        } else if (req.stopSameOwner && (prev.sourceId !== sourceId || prev.streamKey !== streamKey)) {
          const ph = owners[owner];
          if (ph && typeof ph.onStop === 'function') callSafe(ph.onStop, 'replaced', owner);
        }
      }

      stopOtherOwners(owner, 'focus-taken');

      const token = ++seq;
      current = {
        owner,
        sourceId,
        streamKey,
        kind,
        token,
        state: 'acquiring',
        backgroundAllowed: !!req.backgroundAllowed,
        meta: req.meta || null,
      };

      setOsAudioSession(kind);
      syncMediaSessionState(kind === 'record' ? 'none' : 'paused', req.meta || null);
      broadcastClaim(owner, sourceId, streamKey, kind);
      notifyParent({
        atAudio: 'voice-play',
        atFocus: {
          type: 'request',
          sourceId,
          streamKey,
          kind: kind === 'video' ? 'video' : 'audio',
          backgroundAllowed: !!req.backgroundAllowed && kind === 'audio',
          meta: req.meta || null,
        },
      });
      return { granted: true, duplicate: false, token };
    }

    function markPlaying(owner, token, opts) {
      opts = opts || {};
      if (!current || current.owner !== owner || (token != null && current.token !== token)) {
        callSafe(opts.onStalePause);
        return false;
      }
      current.state = 'playing';
      if (opts.meta) current.meta = opts.meta;
      setOsAudioSession(current.kind);
      syncMediaSessionState(current.kind === 'record' ? 'none' : 'playing', current.meta);
      notifyParent({
        atFocus: {
          type: 'playing',
          sourceId: current.sourceId,
          streamKey: current.streamKey,
          kind: current.kind === 'video' ? 'video' : 'audio',
          backgroundAllowed: !!current.backgroundAllowed && current.kind === 'audio',
          meta: current.meta || null,
        },
      });
      return true;
    }

    function markPaused(owner, token, opts) {
      opts = opts || {};
      if (!current || current.owner !== owner) return false;
      if (token != null && current.token !== token) return false;
      current.state = 'paused';
      syncMediaSessionState('paused', current.meta);
      if (!opts.silentParent) {
        notifyParent({ atFocus: { type: 'paused', reason: opts.reason || 'paused', sourceId: current.sourceId } });
      }
      return true;
    }

    function pause(owner, opts) {
      opts = opts || {};
      const targetOwner = owner || (current && current.owner);
      if (!targetOwner) return false;
      const h = owners[targetOwner];
      if (h && typeof h.onPause === 'function') callSafe(h.onPause, opts.reason || 'pause');
      if (current && current.owner === targetOwner) {
        current.state = 'paused';
        syncMediaSessionState('paused', current.meta);
        if (!opts.silentParent) {
          notifyParent({ atFocus: { type: 'paused', reason: opts.reason || 'pause', sourceId: current.sourceId } });
        }
      }
      return true;
    }

    function yieldAll(reason) {
      const prev = current;
      current = null;
      const keys = Object.keys(owners);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'recording' && reason === 'overlay-hidden') continue;
        const h = owners[k];
        if (h && typeof h.onLoseFocus === 'function') callSafe(h.onLoseFocus, reason || 'yield');
        else if (h && typeof h.onPause === 'function') callSafe(h.onPause, reason || 'yield');
      }
      if (prev && prev.kind === 'record' && reason === 'overlay-hidden') {
        current = prev;
      } else {
        callSafe(env.suspendAudioContext, prev ? prev.owner : '', reason || 'yield');
        syncMediaSessionState('none', null);
      }
    }

    function release(owner, token, opts) {
      opts = opts || {};
      if (!owner) return false;
      const h = owners[owner];
      if (current && current.owner === owner && (token == null || current.token === token)) {
        const prevMeta = current.meta;
        if (opts.cleanup !== false && h && typeof h.onCleanup === 'function') {
          callSafe(h.onCleanup, opts.reason || 'release');
        }
        current = null;
        callSafe(env.suspendAudioContext, owner, opts.reason || 'release');
        syncMediaSessionState('none', opts.clearMeta ? null : prevMeta);
        if (!opts.silentParent) {
          notifyParent({ atFocus: { type: 'release', reason: opts.reason || 'release' } });
        }
        return true;
      }
      return false;
    }

    function fail(owner, token, opts) {
      opts = opts || {};
      if (!owner) return false;
      const h = owners[owner];
      if (h && typeof h.onCleanup === 'function') callSafe(h.onCleanup, opts.reason || 'error');
      else if (h && typeof h.onStop === 'function') callSafe(h.onStop, opts.reason || 'error');
      const rel = release(owner, token, {
        clearMeta: true,
        reason: opts.reason || 'error',
        cleanup: false,
        silentParent: true,
      });
      if (!opts.silentParent) {
        notifyParent({ atFocus: { type: 'fail', reason: opts.reason || 'error' } });
      }
      return rel;
    }

    function handleVisibilityChange(hidden) {
      if (!hidden || !current) return { action: 'none' };
      if (current.state !== 'playing' && current.state !== 'acquiring') return { action: 'none' };
      if (current.kind === 'audio' && current.backgroundAllowed && !isIframeMode()) {
        return { action: 'continue-background', owner: current.owner };
      }
      if (current.kind === 'video' || current.owner === 'rec-preview') {
        pause(current.owner, { reason: 'background' });
        return { action: 'paused-background', owner: current.owner };
      }
      return { action: 'continue-background', owner: current.owner };
    }

    function getState() {
      return current ? Object.assign({}, current) : null;
    }

    function getToken() {
      return current ? current.token : 0;
    }

    ensureBc();

    return {
      registerOwner,
      requestFocus,
      markPlaying,
      markPaused,
      pause,
      yieldAll,
      release,
      fail,
      handleVisibilityChange,
      getState,
      getToken,
    };
  }

  let activeModalVid = null;
  let activePrevVid = null;

  const CAF = createChatAudioFocus({
    navigator: typeof navigator !== 'undefined' ? navigator : null,
    isIframe: () => { try { return window.self !== window.top; } catch (e) { return true; } },
    postToParent: (payload) => {
      try {
        if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
          window.parent.postMessage(payload, location.origin);
        }
      } catch (e) {}
    },
    suspendAudioContext: () => {
      if (typeof S === 'object' && S && S.ac && S.ac.state === 'running') {
        try { S.ac.suspend().catch(() => {}); } catch (e) {}
      }
    },
    syncMediaSession: (state, meta) => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.playbackState = state || 'none';
        if (state === 'none' && !meta) {
          navigator.mediaSession.metadata = null;
        } else if (meta && typeof MediaMetadata === 'function') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: meta.title || 'Voice message',
            artist: meta.artist || (BOOT && BOOT.app) || 'Messenger',
            album: (BOOT && BOOT.app) || 'Messenger',
          });
        }
      } catch (e) {}
    },
  });

  function viewer(src, kind, name) {
    const safeSrc = esc(src);
    const dlName = esc(String(name || (kind === 'video' ? 'video' : 'photo')).replace(/[^\w.\- ()]/g, '_'));
    if (kind === 'video') {
      const req = CAF.requestFocus({
        owner: 'modal-video',
        sourceId: src,
        streamKey: src,
        kind: 'video',
        backgroundAllowed: false,
        force: true,
        meta: { title: name || 'Video', artist: (BOOT && BOOT.app) || 'Messenger' },
      });
      let closed = false;
      const closeVid = (fromFocus) => {
        if (closed) return;
        closed = true;
        const v = activeModalVid && activeModalVid.v;
        if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
        if (activeModalVid && activeModalVid.tok === req.token) activeModalVid = null;
        CAF.release('modal-video', req.token, { reason: 'close', cleanup: false, silentParent: !!fromFocus });
        if (!fromFocus && S.sheet) closeSheet();
      };
      sheet('<button class="ib" data-x="close" aria-label="Close">' + ic('close') + '</button><video controls autoplay playsinline webkit-playsinline preload="auto" src="' + safeSrc + '" title="' + esc(name || 'Video') + '"></video><a class="viewer-dl" href="' + safeSrc + '" download="' + dlName + '">' + ic('download', 15) + ' Save video</a>', 'viewer', { close: () => closeVid(false) });
      const v = S.sheet && S.sheet.querySelector('video');
      if (S.sheet) S.sheet._onClose = () => closeVid(true);
      activeModalVid = { v, tok: req.token, close: closeVid };
      if (v) {
        v.addEventListener('play', () => {
          const cur = CAF.getState();
          if (!cur || cur.owner !== 'modal-video' || cur.token !== req.token) {
            const r2 = CAF.requestFocus({ owner: 'modal-video', sourceId: src, streamKey: src, kind: 'video', backgroundAllowed: false, force: true });
            req.token = r2.token;
            if (activeModalVid) activeModalVid.tok = r2.token;
          }
        });
        v.addEventListener('playing', () => {
          CAF.markPlaying('modal-video', req.token, { onStalePause: () => { try { v.pause(); } catch (e) {} } });
        });
        v.addEventListener('pause', () => {
          if (!closed && !v.ended) CAF.markPaused('modal-video', req.token, { reason: 'pause' });
        });
        v.addEventListener('ended', () => {
          CAF.release('modal-video', req.token, { reason: 'ended', cleanup: false });
        });
        v.addEventListener('error', () => {
          CAF.fail('modal-video', req.token, { reason: 'media-error' });
          toast('Cannot play this video');
        });
      }
      return;
    }
    sheet('<button class="ib" data-x="close" aria-label="Close">' + ic('close') + '</button><img src="' + safeSrc + '" data-x="close" alt=""><a class="viewer-dl" href="' + safeSrc + '" download="' + dlName + '">' + ic('download', 15) + ' Save photo</a>', 'viewer', { close: () => closeSheet() });
  }

  // ---------- voice player (FB Messenger waveform + scrub + speed) ----------
  const VA = new Audio(); VA.preload = 'metadata';
  let vEl = null, vSpeed = 1, vFocusTok = 0;
  const V_SPEEDS = [1, 1.5, 2];
  const vBtn = (box, playing) => { const b = box.querySelector('.vc-play') || box.querySelector('button'); if (b) b.innerHTML = ic(playing ? 'pause' : 'play', 18); };
  const vPaint = (box, ratio, curSec) => {
    if (!box) return;
    const bars = box.querySelectorAll('.vp b');
    const fillCnt = Math.round(Math.max(0, Math.min(1, ratio || 0)) * bars.length);
    for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('on', i < fillCnt);
    const dEl = box.querySelector('.vc-dur') || box.querySelector('small');
    if (dEl) {
      const total = Number(box.dataset.dur) || 0;
      dEl.textContent = fmtD(curSec != null ? curSec : total);
    }
  };
  function stopVoice(skipFocus) {
    if (!VA.paused) { try { VA.pause(); } catch (e) {} }
    if (vEl) { vBtn(vEl, false); vPaint(vEl, 0, null); vEl = null; }
    const tok = vFocusTok;
    vFocusTok = 0;
    if (!skipFocus && tok) CAF.release('voice', tok, { reason: 'stop', cleanup: false });
  }
  CAF.registerOwner('voice', {
    onLoseFocus: () => stopVoice(true),
    onPause: () => {
      if (!VA.paused) { try { VA.pause(); } catch (e) {} }
      if (vEl) vBtn(vEl, false);
    },
    onStop: () => stopVoice(true),
    onCleanup: () => stopVoice(true),
  });
  CAF.registerOwner('modal-video', {
    onLoseFocus: () => { if (activeModalVid && activeModalVid.v) { try { activeModalVid.v.pause(); } catch (e) {} } },
    onPause: () => { if (activeModalVid && activeModalVid.v) { try { activeModalVid.v.pause(); } catch (e) {} } },
    onStop: () => { if (activeModalVid && activeModalVid.close) activeModalVid.close(true); },
    onCleanup: () => { if (activeModalVid && activeModalVid.close) activeModalVid.close(true); },
  });
  CAF.registerOwner('upload-preview', {
    onLoseFocus: () => { if (activePrevVid) { try { activePrevVid.pause(); } catch (e) {} } },
    onPause: () => { if (activePrevVid) { try { activePrevVid.pause(); } catch (e) {} } },
    onStop: () => { if (activePrevVid) { try { activePrevVid.pause(); } catch (e) {} } },
    onCleanup: () => { if (activePrevVid) { try { activePrevVid.pause(); } catch (e) {} } },
  });
  CAF.registerOwner('inline-video', {
    onLoseFocus: () => { const tc = topChat(); if (tc && tc.pauseInlineVid) tc.pauseInlineVid(); else if (tc && tc.stopInlineVid) tc.stopInlineVid(true); },
    onPause: () => { const tc = topChat(); if (tc && tc.pauseInlineVid) tc.pauseInlineVid(); else if (tc && tc.stopInlineVid) tc.stopInlineVid(true); },
    onStop: () => { const tc = topChat(); if (tc && tc.stopInlineVid) tc.stopInlineVid(true); },
    onCleanup: () => { const tc = topChat(); if (tc && tc.stopInlineVid) tc.stopInlineVid(true); },
  });
  CAF.registerOwner('shorts-chat', {
    onLoseFocus: () => { if (shViewerEl) shSendYtCmd(shViewerEl, 'pauseVideo'); },
    onPause: () => { if (shViewerEl) shSendYtCmd(shViewerEl, 'pauseVideo'); },
    onStop: () => closeShortChat(true),
    onCleanup: () => closeShortChat(true),
  });
  CAF.registerOwner('rec-preview', {
    onLoseFocus: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.stopPreview) tc.rec.stopPreview(true); },
    onPause: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.stopPreview) tc.rec.stopPreview(true); },
    onStop: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.stopPreview) tc.rec.stopPreview(true); },
    onCleanup: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.stopPreview) tc.rec.stopPreview(true); },
  });
  CAF.registerOwner('recording', {
    onLoseFocus: () => { const tc = topChat(); if (tc && tc.rec && !tc.rec.paused && tc.rec.togglePause) tc.rec.togglePause(); },
    onPause: () => { const tc = topChat(); if (tc && tc.rec && !tc.rec.paused && tc.rec.togglePause) tc.rec.togglePause(); },
    onStop: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.cleanup) tc.rec.cleanup(true); },
    onCleanup: () => { const tc = topChat(); if (tc && tc.rec && tc.rec.cleanup) tc.rec.cleanup(true); },
  });

  VA.addEventListener('timeupdate', () => {
    if (!vEl) return;
    const dur = (Number.isFinite(VA.duration) && VA.duration > 0) ? VA.duration : (Number(vEl.dataset.dur) || 0);
    if (dur > 0) vPaint(vEl, VA.currentTime / dur, VA.currentTime);
  });
  VA.addEventListener('ended', () => {
    const tok = vFocusTok;
    vFocusTok = 0;
    if (vEl) { vBtn(vEl, false); vPaint(vEl, 0, null); }
    vEl = null;
    if (tok) CAF.release('voice', tok, { reason: 'ended', cleanup: false });
  });
  VA.addEventListener('pause', () => {
    if (vEl) vBtn(vEl, false);
    if (vFocusTok && !VA.ended) CAF.markPaused('voice', vFocusTok, { reason: 'pause' });
  });
  VA.addEventListener('error', () => {
    const tok = vFocusTok;
    vFocusTok = 0;
    if (vEl) { vBtn(vEl, false); vPaint(vEl, 0, null); vEl = null; }
    CAF.fail('voice', tok || null, { reason: 'media-error' });
    toast('Cannot play this voice message');
  });
  VA.addEventListener('playing', () => {
    if (vEl) vBtn(vEl, true);
    try { VA.playbackRate = vSpeed; } catch (e) {}
    if (!vFocusTok && vEl && vEl.dataset && vEl.dataset.v) {
      const req = CAF.requestFocus({ owner: 'voice', sourceId: vEl.dataset.v, streamKey: vEl.dataset.v, kind: 'audio', backgroundAllowed: true, force: true });
      vFocusTok = req.token;
    }
    CAF.markPlaying('voice', vFocusTok || null, { onStalePause: () => stopVoice(true) });
  });
  VA.addEventListener('play', () => {
    if (vEl) vBtn(vEl, true);
    try { VA.playbackRate = vSpeed; } catch (e) {}
    if (!vFocusTok && vEl && vEl.dataset && vEl.dataset.v) {
      const req = CAF.requestFocus({ owner: 'voice', sourceId: vEl.dataset.v, streamKey: vEl.dataset.v, kind: 'audio', backgroundAllowed: true, force: true });
      vFocusTok = req.token;
    }
  });
  let shViewerEl = null, shFocusTok = 0, shMuted = false;
  function shSendYtCmd(el, fn) {
    try {
      const f = el && el.querySelector('iframe');
      if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: fn, args: [] }), 'https://www.youtube.com');
    } catch (e) {}
  }
  function closeShortChat(skipFocus) {
    const tok = shFocusTok;
    shFocusTok = 0;
    if (shViewerEl) {
      try {
        shSendYtCmd(shViewerEl, 'stopVideo');
        const f = shViewerEl.querySelector('iframe');
        if (f) f.src = 'about:blank';
      } catch (e) {}
      shViewerEl.remove();
      shViewerEl = null;
    }
    if (!skipFocus && tok) CAF.release('shorts-chat', tok, { reason: 'close', cleanup: false });
  }
  function openShortChat(sh) {
    if (!sh) return;
    let id = /^[A-Za-z0-9_-]{11}$/.test(String(sh.id || '')) ? String(sh.id) : '';
    if (!id && sh.url) {
      const m = /(?:youtu\.be\/|youtube\.com\/(?:shorts|live|embed|v)\/|[?&]v=)([A-Za-z0-9_-]{11})/i.exec(String(sh.url));
      if (m) id = m[1];
    }
    if (!id) return toast('Invalid YouTube Short link');
    const isLive = !!(sh.isLive || sh.live || /\/live\//i.test(String(sh.url || '')));
    const canonUrl = sh.url || (isLive ? 'https://www.youtube.com/live/' + id : 'https://www.youtube.com/shorts/' + id);
    const title = sh.title || (isLive ? 'YouTube Live Short' : 'YouTube Short');
    const author = sh.author || 'YouTube Shorts';
    closeShortChat(true);
    shMuted = false;
    const req = CAF.requestFocus({
      owner: 'shorts-chat',
      sourceId: id,
      streamKey: canonUrl,
      kind: 'video',
      backgroundAllowed: false,
      force: true,
      meta: { title, artist: author },
    });
    shFocusTok = req.token;
    const embedSrc = 'https://www.youtube.com/embed/' + encodeURIComponent(id) +
      '?autoplay=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1' +
      (isLive ? '' : '&loop=1&playlist=' + encodeURIComponent(id)) +
      '&origin=' + encodeURIComponent(location.origin);
    const el = document.createElement('div');
    el.className = 'shv';
    el.innerHTML =
      '<div class="shv-top">' +
        '<button type="button" data-shv="close" aria-label="Close">' + ic('close', 18) + '</button>' +
        '<b>' + (isLive ? '<span class="shcard-badge live" style="position:static"><i></i> LIVE</span>' : '') + '<span>' + esc(author) + '</span></b>' +
        '<button type="button" data-shv="mute" aria-label="Mute">' + ic('vol', 18) + '</button>' +
      '</div>' +
      '<div class="shv-stage"><iframe allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen src="' + esc(embedSrc) + '" title="' + esc(title) + '"></iframe></div>' +
      '<div class="shv-bot">' +
        (title ? '<p>' + esc(title) + '</p>' : '') +
        '<div class="shv-row">' +
          '<button type="button" class="pri" data-shv="open">Open in Shorts</button>' +
          '<a href="/api/shorts/download?id=' + encodeURIComponent(id) + '&type=mp4&title=' + encodeURIComponent(title) + '" rel="noopener">Save MP4</a>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);
    shViewerEl = el;
    CAF.markPlaying('shorts-chat', req.token, { onStalePause: () => shSendYtCmd(el, 'pauseVideo') });
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-shv]');
      if (!b) return;
      const a = b.dataset.shv;
      if (a === 'close') closeShortChat();
      else if (a === 'mute') {
        shMuted = !shMuted;
        shSendYtCmd(el, shMuted ? 'mute' : 'unMute');
        b.innerHTML = ic(shMuted ? 'mute' : 'vol', 18);
      } else if (a === 'open') {
        const item = Object.assign({}, sh, { id, url: canonUrl, title, author, isLive });
        closeShortChat();
        if (isChatOverlayParent()) {
          window.parent.postMessage({ atShorts: 'open', atSocialMedia: 'open', url: canonUrl, item }, location.origin);
        } else {
          location.href = '/?open=' + encodeURIComponent(canonUrl);
        }
      }
    });
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.atFocus && (e.data.atFocus.type === 'yield' || e.data.atFocus.type === 'overlay-hidden' || e.data.atFocus.type === 'parent-paused')) {
      CAF.yieldAll(e.data.atFocus.type);
      return;
    }
    if (e.data.atAudio === 'pause' || e.data.atAudio === 'media-play') {
      CAF.yieldAll(e.data.atAudio);
    }
  });
  function vplay(btn) {
    const box = btn.closest('.vc'); if (!box) return;
    const url = box.dataset.v; if (!url) return;
    if (vEl && vEl.dataset.v === url && !VA.paused) { VA.pause(); return; }
    const tc = topChat();
    const artist = (tc && tc.other && (tc.other.title || tc.other.username)) || (BOOT && BOOT.app) || 'Messenger';
    const req = CAF.requestFocus({
      owner: 'voice',
      sourceId: url,
      streamKey: url,
      kind: 'audio',
      backgroundAllowed: true,
      stopSameOwner: true,
      meta: { title: 'Voice message', artist },
    });
    if (req.duplicate) return;
    if (vEl && vEl.dataset.v !== url) { vBtn(vEl, false); vPaint(vEl, 0, null); }
    vFocusTok = req.token;
    vEl = box;
    if (VA.getAttribute('data-u') !== url) { VA.src = url; VA.setAttribute('data-u', url); VA.load(); }
    try { VA.playbackRate = vSpeed; } catch (e) {}
    VA.play().catch((err) => {
      if (err && err.name === 'AbortError') return;
      vBtn(box, false);
      if (vEl === box) vEl = null;
      if (vFocusTok === req.token) vFocusTok = 0;
      CAF.fail('voice', req.token, { reason: 'play-rejected' });
      toast('Cannot play this audio');
    });
  }
  function vcycleSpeed(btn) {
    const idx = V_SPEEDS.indexOf(vSpeed);
    vSpeed = V_SPEEDS[(idx + 1) % V_SPEEDS.length];
    try { VA.playbackRate = vSpeed; } catch (e) {}
    document.querySelectorAll('.vc-spd').forEach((el) => { el.textContent = vSpeed + 'x'; });
    if (btn) btn.textContent = vSpeed + 'x';
  }
  function vseek(vp, clientX) {
    const box = vp.closest('.vc'); if (!box) return;
    const r = vp.getBoundingClientRect();
    if (!r.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const url = box.dataset.v;
    if (vEl !== box) {
      if (vEl) { vBtn(vEl, false); vPaint(vEl, 0, null); }
      vEl = box;
      if (VA.getAttribute('data-u') !== url) { VA.src = url; VA.setAttribute('data-u', url); }
    }
    const dur = (Number.isFinite(VA.duration) && VA.duration > 0) ? VA.duration : (Number(box.dataset.dur) || 0);
    if (dur > 0) {
      try { if (Number.isFinite(VA.duration) && VA.duration > 0) VA.currentTime = ratio * VA.duration; } catch (e) {}
      vPaint(box, ratio, ratio * dur);
    }
  }

  // ---------- app update (APK) ----------
  const UPD_SNOOZE_MS = 5 * 24 * 60 * 60 * 1000;
  function updStateKey() {
    return 'upd_state_' + String((S.me && S.me.username) || (BOOT && BOOT.me && BOOT.me.username) || '').toLowerCase();
  }
  function readUpdState() {
    const v = LS.get(updStateKey(), null);
    return v && typeof v === 'object' ? v : { installed: false, snoozeUntil: 0 };
  }
  function isUpdateDismissed(u) {
    if (!u || !u.available) return true;
    if (u.installed === true) return true;
    const st = readUpdState();
    if (st.installed === true) return true;
    const now = Date.now();
    if ((Number(u.snoozeUntil) || 0) > now) return true;
    if ((Number(st.snoozeUntil) || 0) > now) return true;
    return false;
  }
  function dismissUpdate(action, code) {
    const isInst = action === 'installed';
    const prev = readUpdState();
    const snoozeUntil = isInst ? 0 : (Date.now() + UPD_SNOOZE_MS);
    const next = { installed: Boolean(isInst || prev.installed), snoozeUntil: isInst ? 0 : Math.max(Number(prev.snoozeUntil) || 0, snoozeUntil) };
    LS.set(updStateKey(), next);
    if (S.appUpdate && S.appUpdate.available) {
      S.appUpdate.installed = next.installed;
      S.appUpdate.snoozeUntil = next.snoozeUntil;
      S.appUpdate.snoozed = !next.installed && next.snoozeUntil > Date.now();
      S.appUpdate.dismissed = true;
    }
    drawTab(true);
    fetch('/api/app/update/dismiss', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: isInst ? 'installed' : (action === 'download' ? 'download' : 'later'), versionCode: Number(code) || 1 }),
    }).catch(() => {});
  }
  function openAppUpdate(u, manual) {
    u = u || S.appUpdate;
    if (!u || !u.available) {
      if (manual) sheet('<h3>App Update</h3><p style="color:var(--mu);margin:0 4px 16px">You are up to date. No APK update is currently available.</p><div class="pacts"><button class="pill pri" data-x="ok">OK</button></div>', '', { ok: () => closeSheet() });
      return;
    }
    const ver = u.version || '1.0', code = Number(u.versionCode) || 1;
    const mand = !!u.mandatory;
    const dlUrl = u.downloadUrl || '/api/app/update/download';
    const html = '<h3>New update available <span class="up-badge">v' + esc(ver) + '</span></h3>' +
      '<div class="up-meta"><span>Version</span><b>v' + esc(ver) + ' (build ' + esc(code) + ')</b></div>' +
      '<div class="up-meta"><span>File</span><b>' + esc(u.fileName || 'update.apk') + '</b></div>' +
      '<div class="up-meta"><span>Size</span><b>' + esc(fmtMB(u.size)) + '</b></div>' +
      (u.notes ? '<div class="up-notes">' + esc(u.notes) + '</div>' : '') +
      '<div class="pacts" style="flex-wrap:wrap">' +
      (mand ? '' : '<button class="pill" data-x="later">Later</button>') +
      '<button class="pill" data-x="installed">I already installed</button>' +
      '<a class="pill pri" href="' + esc(dlUrl) + '" download data-x="dl" style="text-decoration:none">' + ic('download', 18) + ' Download APK</a></div>';
    sheet(html, '', {
      later: () => { dismissUpdate('later', code); toast('Reminder paused for 5 days'); closeSheet(); },
      installed: () => { dismissUpdate('installed', code); toast('Update hidden permanently'); closeSheet(); },
      dl: () => { dismissUpdate('download', code); toast('Starting APK download…'); closeSheet(); },
    }, mand && !manual);
  }
  async function checkAppUpdate(manual) {
    try {
      const j = await api('/api/app/update');
      S.appUpdate = j || { available: false };
      drawTab(true);
      if (manual) return openAppUpdate(S.appUpdate, true);
      if (S.appUpdate.available && !isUpdateDismissed(S.appUpdate)) openAppUpdate(S.appUpdate, false);
    } catch (e) { if (manual) toast(e.message); }
  }

  // ---------- home ----------
  const HOME = {
    hme: () => openProfile(S.me.username),
    ludo: () => openLudo(),
    militia: () => openMilitia(),
    appupd: () => checkAppUpdate(true),
    hnew: () => sheet('<h3>New</h3><div class="menu"><button data-x="nm">' + ic('chat') + 'New message</button><button data-x="ng">' + ic('people') + 'New group</button></div>', '', {
      nm: () => { closeSheet(); setTab('people'); $('#hs').focus(); },
      ng: () => newGroup(),
    }),
    board: async () => {
      try {
        const j = await api('/api/wallet/top');
        sheet('<h3>Leaderboard</h3>' + j.users.map((u, i) => '<div class="sr"><b style="width:24px">' + (i + 1) + '</b>' + av(u, 40) + '<span class="grow">' + esc(u.title) + '</span><b>💰 ' + mfmt(u.money) + '</b></div>').join(''));
      } catch (e) { toast(e.message); }
    },
    mynote: () => {
      sheet('<h3>Your note</h3><input class="f" id="noteIn" maxlength="60" placeholder="Share what\'s on your mind" value="' + esc(S.me.note || '') + '"><div class="pacts"><button class="pill" data-x="nclr">Delete</button><button class="pill pri" data-x="nsave">Share</button></div><p class="tagp" style="text-align:center">Visible to friends for 24 hours</p>', '', {
        nsave: async () => { try { const j = await api('/api/profile', { note: $('#noteIn').value }); S.me = j.me; closeSheet(); drawTab(true); } catch (e) { toast(e.message); } },
        nclr: async () => { try { const j = await api('/api/profile', { note: '' }); S.me = j.me; closeSheet(); drawTab(true); } catch (e) { toast(e.message); } },
      });
    },
    viewme: () => openProfile(S.me.username),
    edit: () => openEdit(false),
    theme: (t) => { S.pref.theme = t.dataset.v; LS.set('theme', t.dataset.v); applyPrefs(); drawTab(true); },
    pw: () => {
      sheet('<h3>Change password</h3><input class="f" id="pw1" type="password" placeholder="Current password" autocomplete="current-password"><input class="f" id="pw2" type="password" placeholder="New password (min 4)" autocomplete="new-password" style="margin-top:8px"><div class="pacts"><button class="pill pri" data-x="go">Update</button></div>', '', {
        go: async () => { try { await api('/api/auth/change-password', { oldPassword: $('#pw1').value, newPassword: $('#pw2').value }); closeSheet(); toast('Password updated'); } catch (e) { toast(e.message); } },
      });
    },
    logout: async () => { try { await api('/api/auth/logout', {}); } catch (e) { /* ignore */ } location.href = '/login'; },
  };
  function newGroup() {
    const fr = S.threads.filter((t) => !t.group).map((t) => t.other);
    if (!fr.length) return toast('Add a friend first');
    sheet('<h3>New group</h3><input class="f" id="gname" maxlength="40" placeholder="Group name"><h4>Add friends</h4><div style="max-height:40vh;overflow:auto">' +
      fr.map((o) => '<label class="sr">' + av(o, 40) + '<span class="grow">' + esc(o.title) + '</span><input type="checkbox" class="sw" data-gm="' + esc(o.username) + '"></label>').join('') +
      '</div><div class="pacts"><button class="pill pri" data-x="gmk">Create</button></div>', '', {
      gmk: async () => {
        const members = $$('[data-gm]:checked').map((i) => i.dataset.gm);
        try {
          const j = await api('/api/group/create', { name: $('#gname').value, members });
          closeSheet(); kick(); setTimeout(() => openChat(j.username), 250);
        } catch (e) { toast(e.message); }
      },
    });
  }
  function hdrAv() { $('#hMe').innerHTML = av(S.me, 38); }
  function setTab(t) {
    S.tab = t; S.q = ''; $('#hs').value = ''; S.found = [];
    $('#hTitle').textContent = { chats: 'Chats', people: 'People', reqs: 'Requests', me: 'Menu' }[t];
    $('#srch').classList.toggle('hide', t !== 'chats' && t !== 'people');
    $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'people') loadSug();
    drawTab(true);
  }
  async function loadSug() { try { S.sug = (await api('/api/users/search?suggest=1')).users; drawTab(); } catch (e) { /* ignore */ } }
  function setBadge(tab, n) { const b = $('#nav [data-tab="' + tab + '"] .bdg'); if (!b) return; b.textContent = n > 99 ? '99+' : n; b.classList.toggle('hide', !n); }
  const threadItem = (t) => {
    const o = t.other, l = t.last, un = t.unread > 0;
    return '<div class="th' + (un ? ' un' : '') + '" data-open="' + esc(o.username) + '">' + av(o, 56, o.online) + '<div class="mid"><b>' + esc(o.title) + bal(o) + '</b><span>' + (l ? esc(l.preview) + '<em>' + short(l.t) + '</em>' : 'Say hi') + '</span></div>' + (t.muted ? '<span class="tagp">' + ic('bellOff', 16) + '</span>' : '') + (un ? '<i class="ud"></i>' : '') + '</div>';
  };
  function personItem(u) {
    const r = u.relation; let btn = '';
    if (r === 'friends') btn = '<button class="pill" data-open="' + esc(u.username) + '">Message</button>';
    else if (r === 'pending_out') btn = '<span class="tagp">Requested</span>';
    else if (r === 'pending_in') btn = '<span class="tagp">Wants to connect</span>';
    else if (r === 'none') btn = '<button class="pill pri" data-addf="' + esc(u.username) + '">Add</button>';
    return '<div class="th" data-prof="' + esc(u.username) + '">' + av(u, 52, u.online) + '<div class="mid"><b>' + esc(u.title) + bal(u) + '</b><span>' + (u.online ? 'Active now · ' : '') + '@' + esc(u.username) + '</span></div>' + btn + '</div>';
  }
  function activeRow() {
    const me = S.me;
    let h = '<div class="ar"><div class="ai" data-x="mynote">' + (me.note ? '<div class="nt">' + esc(me.note) + '</div>' : '<div class="nt ghost">Add note</div>') + av(me, 56) + '<small>Your note</small></div>';
    S.threads.filter((t) => t.other.online || t.other.note).forEach((t) => {
      const o = t.other;
      h += '<div class="ai" data-open="' + esc(o.username) + '">' + (o.note ? '<div class="nt">' + esc(o.note) + '</div>' : '') + av(o, 56, o.online) + '<small>' + esc(o.title.split(' ')[0]) + '</small></div>';
    });
    return h + '</div>';
  }
  function homeSig() {
    const thSig = S.threads.map((t) => {
      const o = t.other || {};
      return (o.username || '') + ':' + (o.title || '') + ':' + (o.avatar || '') + ':' + (o.online ? 1 : 0) + ':' + (o.note || '') + ':' + (o.money != null ? o.money : '') + ':' + (t.last ? t.last.id : '') + ':' + (t.unread || 0) + ':' + (t.muted ? 1 : 0);
    }).join(',');
    const reqSig = S.reqIn.map((r) => r.id).join(',') + ';' + S.reqOut.map((r) => r.id).join(',');
    const srchSig = S.q ? (S.found.map((u) => u.username + ':' + u.relation).join(',')) : (S.tab === 'people' ? S.sug.map((u) => u.username + ':' + u.relation).join(',') : '');
    const m = S.me || {};
    const meSig = S.tab === 'me' ? [m.displayName, m.avatar, m.bio, m.money, m.showActive, m.hideDetails, m.role].join(':') : (m.note || '') + ':' + (m.avatar || '');
    const up = S.appUpdate;
    return [S.tab, S.q, S.pref.theme, S.pref.font, S.sound ? 1 : 0, up && up.available ? 1 : 0, up && up.versionCode || 0, isUpdateDismissed(up) ? 1 : 0, meSig, reqSig, srchSig, thSig].join('|');
  }
  function drawTab(force) {
    if (S.stack.length > 0 && !force) { S.homeDirty = true; return; }
    const box = $('#tabc');
    const sig = homeSig();
    if (!force && S.sig === sig) return;
    S.sig = sig;
    S.homeDirty = false;
    const q = S.q.toLowerCase(); let h = '';
    if (S.tab === 'chats') {
      if (!q) h += activeRow();
      const th = S.threads.filter((t) => !q || t.other.title.toLowerCase().includes(q) || t.other.username.toLowerCase().includes(q));
      if (th.length) h += th.map(threadItem).join('');
      else if (!q) h += '<div class="empty"><p>No chats yet</p>Find people to start a conversation.<div class="pacts"><button class="pill pri" data-tab="people">Find people</button></div></div>';
      if (q) { const f = S.found.filter((u) => u.relation !== 'friends'); if (f.length) h += '<h4>People</h4>' + f.map(personItem).join(''); else if (!th.length) h += '<div class="empty">No results</div>'; }
    } else if (S.tab === 'people') {
      const fr = S.threads.filter((t) => !t.group).map((t) => t.other).sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0)).filter((o) => !q || o.title.toLowerCase().includes(q) || o.username.toLowerCase().includes(q));
      if (fr.length) h += '<h4>Friends</h4>' + fr.map((o) => '<div class="th" data-open="' + esc(o.username) + '">' + av(o, 52, o.online) + '<div class="mid"><b>' + esc(o.title) + bal(o) + '</b><span>' + esc(statusText(o) || '@' + o.username) + '</span></div></div>').join('');
      const others = (q ? S.found : S.sug).filter((u) => u.relation !== 'friends');
      if (others.length) h += '<h4>' + (q ? 'Search results' : 'Suggested') + '</h4>' + others.map(personItem).join('');
      if (!fr.length && !others.length) h += '<div class="empty"><p>' + (q ? 'No results' : 'Search for people') + '</p>Type a username above.</div>';
    } else if (S.tab === 'reqs') {
      if (S.reqIn.length) h += '<h4>Message requests</h4>' + S.reqIn.map((r) => '<div class="th" data-prof="' + esc(r.from.username) + '">' + av(r.from, 52) + '<div class="mid"><b>' + esc(r.from.title) + '</b><span>@' + esc(r.from.username) + '</span></div><button class="pill pri" data-accept="' + esc(r.id) + '">Accept</button><button class="pill" data-decline="' + esc(r.id) + '">Decline</button></div>').join('');
      if (S.reqOut.length) h += '<h4>Sent</h4>' + S.reqOut.map((r) => '<div class="th" data-prof="' + esc(r.to.username) + '">' + av(r.to, 52) + '<div class="mid"><b>' + esc(r.to.title) + '</b><span>Waiting for reply</span></div><button class="pill" data-cancel="' + esc(r.id) + '">Cancel</button></div>').join('');
      if (!S.reqIn.length && !S.reqOut.length) h += '<div class="empty"><p>No requests</p>New message requests show up here.</div>';
    } else {
      const m = S.me, nOk = window.Notification && Notification.permission === 'granted';
      const up = S.appUpdate && S.appUpdate.available && !isUpdateDismissed(S.appUpdate) ? S.appUpdate : null;
      h += '<div class="mecard" data-x="viewme">' + av(m, 72) + '<div class="grow"><b style="font-size:18px">' + esc(m.displayName) + '</b><small>@' + esc(m.username) + '</small><small>' + esc(m.bio || 'Add a short bio') + '</small></div></div>';
      h += '<div class="pacts" style="padding-top:0"><button class="pill pri" data-x="edit">Edit profile</button><button class="pill" data-x="viewme">View profile</button></div>';
      h += '<div style="margin:0 14px 10px;border-radius:16px;background:#111115;border:1px solid #2a2a33;border-left:10px solid #dc2626;padding:14px 16px;color:#fff"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-family:Impact,Arial Black,sans-serif">GOAT BANK</b><i style="font:italic 700 22px Impact,Arial Black,sans-serif">VISA</i></div><small style="display:block;color:#94a3b8;margin-top:12px;font-size:11px">BALANCE</small><div style="font:700 30px Impact,Arial Black,sans-serif">$' + mfmt(m.money) + '</div><div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:12px;margin-top:6px"><span>' + esc(String(m.displayName).toUpperCase()) + '</span><span>@' + esc(m.username) + '</span></div></div>';
      h += '<div class="sr" data-x="militia"><span class="ico">' + ic('target', 20) + '</span><span class="grow">Sky Militia<small>1v1 jetpack shooter & chat duels</small></span></div>';
      h += '<div class="sr" data-x="ludo"><span class="ico">' + ic('dice', 20) + '</span><span class="grow">Games<small>Ludo, Neon Strike, Sky Militia, Snake</small></span></div>';
      h += '<div class="sr" data-x="ludo"><span class="ico">🎲</span><span class="grow">Ludo<small>Play 1v1 and bet your coins</small></span></div>';
      h += '<div class="sr" data-x="board"><span class="ico">' + ic('trophy', 20) + '</span><span class="grow">Leaderboard<small>Everyone\'s balance</small></span></div>';
      h += '<h4>Appearance</h4><div class="sr"><span class="grow">Theme</span><div class="seg">' + ['auto', 'light', 'dark'].map((v) => '<button data-x="theme" data-v="' + v + '" class="' + (S.pref.theme === v ? 'on' : '') + '">' + v[0].toUpperCase() + v.slice(1) + '</button>').join('') + '</div></div>';
      h += '<div class="sr"><span class="grow">Font<small>Bangla, Hindi and English supported</small></span><select data-font>' + [['siliguri', 'Hind Siliguri'], ['bengali', 'Noto Bengali'], ['devanagari', 'Noto Devanagari'], ['inter', 'Inter'], ['system', 'System']].map((f) => '<option value="' + f[0] + '"' + (S.pref.font === f[0] ? ' selected' : '') + '>' + f[1] + '</option>').join('') + '</select></div>';
      h += '<h4>Privacy and alerts</h4>';
      h += '<label class="sr"><span class="grow">Active status<small>Show when you are online</small></span><input type="checkbox" class="sw" data-set="showActive"' + (m.showActive !== false ? ' checked' : '') + '></label>';
      h += '<label class="sr"><span class="grow">Hide details from strangers<small>Birthday, work and more stay private</small></span><input type="checkbox" class="sw" data-set="hideDetails"' + (m.hideDetails ? ' checked' : '') + '></label>';
      h += '<label class="sr"><span class="grow">Message sounds</span><input type="checkbox" class="sw" data-set="sound"' + (S.sound ? ' checked' : '') + '></label>';
      if (window.Notification) h += '<label class="sr"><span class="grow">Browser notifications</span><input type="checkbox" class="sw" data-set="notif"' + (nOk ? ' checked' : '') + '></label>';
      if (window.ATPush && window.ATPush.isSupported()) h += '<label class="sr"><span class="grow">Background push alerts<small>Get message &amp; request alerts when closed</small></span><input type="checkbox" class="sw" data-set="pushNotif"' + (S.pushOn ? ' checked' : '') + '></label>';
      h += '<h4>App & Account</h4>';
      h += '<div class="sr" data-x="appupd"><span class="ico">' + ic('download', 20) + '</span><span class="grow">App Update<small>' + (up ? 'New APK v' + esc(up.version) + ' ready (' + esc(fmtMB(up.size)) + ')' : 'Check for latest APK download') + '</small></span>' + (up ? '<span class="up-badge">NEW</span>' : '') + '</div>';
      if (m.role === 'admin') h += '<a class="sr" href="/admin" style="text-decoration:none"><span class="ico">' + ic('shield', 20) + '</span><span class="grow">Admin Dashboard<small>Manage users & upload APK updates</small></span></a>';
      h += '<div class="sr" data-x="pw"><span class="ico">' + ic('lock', 20) + '</span><span class="grow">Change password</span></div>';
      h += '<a class="sr" href="/" style="text-decoration:none"><span class="ico">' + ic('music', 20) + '</span><span class="grow">Back to music</span></a>';
      h += '<div class="sr" data-x="logout" style="color:#f02849"><span class="ico">' + ic('logout', 20) + '</span><span class="grow">Log out</span></div><div style="height:20px"></div>';
    }
    box.innerHTML = h;
  }
  function renderAiFab() {
    const btn = $('#aiFab');
    if (!btn) return;
    const hide = S.tab !== 'chats' || S.me.username.toLowerCase() === 'social_chat';
    btn.style.display = hide ? 'none' : '';
    if (hide) return;
    const th = S.threads.find((t) => t.other && t.other.username.toLowerCase() === 'social_chat');
    const u = th ? th.other : { username: 'social_chat', displayName: 'SocialChat Ai', avatar: null };
    btn.classList.toggle('has-av', !!u.avatar);
    const avBox = $('#aiFabAv');
    const avSig = (u.avatar || '') + '|' + (u.displayName || '');
    if (avBox && avBox.dataset.sig !== avSig) {
      avBox.dataset.sig = avSig;
      if (u.avatar) avBox.innerHTML = '<span class="av av-bot" style="--s:64px;background:transparent"><img src="' + esc(u.avatar) + '" alt="SocialChat Ai"></span>';
      else avBox.innerHTML = '<span style="color:#fff;font:800 17px system-ui,Arial,sans-serif;letter-spacing:.5px">SC</span>';
    }
    const bdg = $('#aiFabBdg');
    const cnt = th ? (th.unread || 0) : 0;
    if (bdg) {
      bdg.classList.toggle('hide', cnt <= 0);
      bdg.textContent = cnt > 99 ? '99+' : String(cnt);
    }
  }
  function bindAiFab() {
    const btn = $('#aiFab');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    const saved = LS.get('ai_pos_v2', null);
    if (saved && isFinite(saved.left) && isFinite(saved.top)) {
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
      btn.style.left = Math.max(14, Math.min(innerWidth - 76, saved.left)) + 'px';
      btn.style.top = Math.max(58, Math.min(innerHeight - 160, saved.top)) + 'px';
    }
    let sx = 0, sy = 0, ol = 0, ot = 0, moved = false, dragging = false;
    btn.addEventListener('pointerdown', (e) => {
      dragging = true; moved = false;
      sx = e.clientX; sy = e.clientY;
      const r = btn.getBoundingClientRect();
      ol = r.left; ot = r.top;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) > 6) moved = true;
      if (!moved) return;
      const l = Math.max(14, Math.min(innerWidth - 76, ol + dx));
      const t = Math.max(58, Math.min(innerHeight - 160, ot + dy));
      btn.style.right = 'auto'; btn.style.bottom = 'auto';
      btn.style.left = l + 'px'; btn.style.top = t + 'px';
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        const r = btn.getBoundingClientRect();
        LS.set('ai_pos_v2', { left: Math.round(r.left), top: Math.round(r.top) });
      } else {
        openChat('social_chat');
      }
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
  }
  function renderNav() {
    setBadge('chats', S.threads.filter((t) => t.unread && !t.muted).length);
    setBadge('reqs', S.reqIn.length);
    renderAiFab();
  }

  // ---------- friend actions ----------
  async function addFriend(u) {
    try {
      const r = await api('/api/chat/request', { to: u });
      toast(r.alreadyFriends ? 'You are connected now' : 'Request sent');
      [S.found, S.sug].forEach((l) => l.forEach((x) => { if (x.username === u) x.relation = r.alreadyFriends ? 'friends' : 'pending_out'; }));
      kick();
    } catch (e) { toast(e.message); }
  }
  async function respond(id, ok) {
    try { await api('/api/chat/' + (ok ? 'accept' : 'decline'), { id }); toast(ok ? 'Request accepted' : 'Request declined'); kick(); } catch (e) { toast(e.message); }
  }
  async function cancelReq(id) { try { await api('/api/chat/cancel', { id }); kick(); } catch (e) { toast(e.message); } }

  // ---------- profile view ----------
  function profHtml(p) {
    const self = p.relation === 'self', hu = hue(p.username);
    const cover = p.cover ? 'background-image:url(' + esc(p.cover) + ')' : 'background:linear-gradient(135deg,hsl(' + hu + ',70%,55%),hsl(' + ((hu + 60) % 360) + ',70%,40%))';
    const D = p.details || {}, rows = [];
    const add = (i, l, v) => { if (v) rows.push('<div class="dr"><i>' + bic(i, 24) + '</i><div><small>' + l + '</small>' + v + '</div></div>'); };
    add('cake', 'Birthday', D.birthday ? esc(new Date(D.birthday + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })) : '');
    add('user', 'Gender', esc(D.gender)); add('pin', 'Lives in', esc(D.location)); add('briefcase', 'Works at', esc(D.work)); add('grad', 'Studied at', esc(D.education));
    add('heart', 'Relationship', esc(D.relationship)); add('target', 'Interests', esc(D.hobbies));
    add('globe', 'Website', D.website ? '<a href="' + esc(D.website) + '" target="_blank" rel="noopener noreferrer">' + esc(D.website) + '</a>' : '');
    add('wallet', 'Balance', '$' + mfmt(p.money));
    add('calendar', 'Joined', esc(new Date(p.joined).toLocaleDateString([], { month: 'long', year: 'numeric' })));
    let acts = '';
    const r = p.relation;
    if (self) acts = '<button class="pill pri" data-x="edit">Edit profile</button>';
    else if (r === 'friends') acts = '<button class="pill pri" data-x="msg">Message</button>';
    else if (r === 'none') acts = '<button class="pill pri" data-x="add">Add friend</button>';
    else if (r === 'pending_out') acts = '<button class="pill" data-x="cancel">Cancel request</button>';
    else if (r === 'pending_in') acts = '<button class="pill pri" data-x="acc">Accept</button><button class="pill" data-x="dec">Decline</button>';
    else if (r === 'blocked') acts = '<button class="pill" data-x="unblock">Unblock</button>';
    return '<div class="bar"><button class="ib t" data-x="back" aria-label="Back">' + ic('back') + '</button><b class="grow">Profile</b></div><div class="scroll"><div class="cover" style="' + cover + '"></div><div class="phead"><div data-x="avview">' + av(p, 104, p.online) + '</div><h2>' + esc(p.displayName) + '</h2><p>@' + esc(p.username) + (p.role === 'admin' ? ' · Admin' : '') + '</p>' + (p.nickname ? '<p>Nickname: ' + esc(p.nickname) + '</p>' : '') + (p.note ? '<p>“' + esc(p.note) + '”</p>' : '') + (p.bio ? '<p class="bio">' + esc(p.bio) + '</p>' : '') + (statusText(p) ? '<p>' + esc(statusText(p)) + '</p>' : '') + '</div><div class="pacts">' + acts + '</div><div class="plist">' + rows.join('') + (p.detailsHidden ? '<p class="tagp" style="text-align:center">Details are visible to friends only</p>' : '') + '</div></div>';
  }
  let profBusy = false;
  async function openProfile(u) {
    const uname = String(u || '').trim();
    if (!uname || profBusy) return;
    const top = S.stack[S.stack.length - 1];
    if (top && top.kind === 'prof' && String(top.u || '').toLowerCase() === uname.toLowerCase()) return;
    profBusy = true;
    let p;
    try {
      p = await api('/api/profile/' + encodeURIComponent(uname));
    } catch (e) {
      return toast(e.message);
    } finally {
      profBusy = false;
    }
    const curTop = S.stack[S.stack.length - 1];
    if (curTop && curTop.kind === 'prof' && String(curTop.u || '').toLowerCase() === String(p.username || '').toLowerCase()) return;
    const ent = pushPage('prof', profHtml(p), null, { u: p.username });
    const reload = async () => { try { p = await api('/api/profile/' + encodeURIComponent(p.username)); ent.el.innerHTML = profHtml(p); kick(); } catch (e) { toast(e.message); } };
    ent.acts = {
      back,
      avview: () => { if (p.avatar) viewer(p.avatar); },
      edit: () => openEdit(false),
      msg: () => {
        const prev = S.stack.length >= 2 ? S.stack[S.stack.length - 2] : null;
        if (prev && prev.kind === 'chat' && String(prev.u || '').toLowerCase() === String(p.username || '').toLowerCase()) {
          back();
          return;
        }
        openChat(p.username);
      },
      add: async () => { await addFriend(p.username); reload(); }, cancel: async () => { await cancelReq(p.requestId); reload(); },
      acc: async () => { await respond(p.requestId, true); reload(); }, dec: async () => { await respond(p.requestId, false); reload(); },
      unblock: async () => { try { await api('/api/chat/block', { user: p.username, block: false }); reload(); } catch (e) { toast(e.message); } },
    };
  }

  // ---------- profile edit / setup ----------
  function openEdit(setup) {
    const m = S.me, d = m.details || {}, pend = {};
    const G = ['', 'Male', 'Female', 'Other'], R = ['', 'Single', 'In a relationship', 'Engaged', 'Married', "It's complicated"];
    const opt = (list, v) => (list.includes(v) || !v ? list : list.concat([v])).map((x) => '<option value="' + esc(x) + '"' + (x === v ? ' selected' : '') + '>' + esc(x || 'Prefer not to say') + '</option>').join('');
    const fld = (k, l, v, max, type) => '<label>' + l + '<input data-f="' + k + '" maxlength="' + max + '" value="' + esc(v || '') + '"' + (type ? ' type="' + type + '"' : '') + '></label>';
    const hu = hue(m.username);
    const html = '<div class="bar">' + (setup ? '' : '<button class="ib t" data-x="back" aria-label="Back">' + ic('back') + '</button>') + '<b class="grow" style="font-size:18px">' + (setup ? 'Create your profile' : 'Edit profile') + '</b><button class="pill pri" data-x="save">' + (setup ? 'Continue' : 'Save') + '</button></div>' +
      '<div class="scroll"><div class="cover" data-x="cvpick" style="' + (m.cover ? 'background-image:url(' + esc(m.cover) + ')' : 'background:linear-gradient(135deg,hsl(' + hu + ',70%,55%),hsl(' + ((hu + 60) % 360) + ',70%,40%))') + '"><span class="chg">Change cover</span></div>' +
      '<div class="phead"><div data-x="avpick" class="avw">' + av(m, 104) + '</div><div class="pacts" style="padding:8px 0 0"><button class="pill" data-x="avpick">Change photo</button><button class="pill" data-x="avdel">Remove</button></div></div>' +
      '<div class="form">' + fld('displayName', 'Name', m.displayName, 40) + fld('nickname', 'Nickname', m.nickname, 30) +
      '<label>Bio<textarea data-f="bio" rows="3" maxlength="160">' + esc(m.bio || '') + '</textarea></label>' + fld('note', 'Note (shown for 24 hours)', m.note, 60) +
      '<label>Gender<select data-f="gender">' + opt(G, d.gender || '') + '</select></label>' + fld('birthday', 'Birthday', d.birthday, 10, 'date') + fld('location', 'Lives in', d.location, 60) +
      fld('work', 'Works at', d.work, 60) + fld('education', 'Studied at', d.education, 60) + '<label>Relationship<select data-f="relationship">' + opt(R, d.relationship || '') + '</select></label>' +
      fld('website', 'Website', d.website, 100) + fld('hobbies', 'Interests', d.hobbies, 100) + '</div></div><input type="file" accept="image/*" class="fa hide"><input type="file" accept="image/*" class="fc hide">';
    const ent = pushPage('edit', html, null, { lock: !!setup });
    const el = ent.el;
    el.querySelector('.fa').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { pend.avatar = await fit(f, { w: 320, h: 320, q: 0.86, preserveAlpha: true }); el.querySelector('.avw').innerHTML = av({ username: m.username, displayName: m.displayName, avatar: pend.avatar }, 104); } catch (er) { toast(er.message); } e.target.value = ''; });
    el.querySelector('.fc').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { pend.cover = await fit(f, { w: 960, h: 360, q: 0.84 }); el.querySelector('.cover').style.cssText = 'background-image:url(' + pend.cover + ')'; } catch (er) { toast(er.message); } e.target.value = ''; });
    ent.acts = {
      back, avpick: () => el.querySelector('.fa').click(), cvpick: () => el.querySelector('.fc').click(),
      avdel: () => { pend.avatar = null; el.querySelector('.avw').innerHTML = av({ username: m.username, displayName: m.displayName }, 104); },
      save: async () => {
        const body = {}; $$('[data-f]', el).forEach((i) => { body[i.dataset.f] = i.value; });
        if (!body.displayName.trim()) return toast('Please enter your name');
        if (body.note === (m.note || '')) delete body.note;
        if (pend.avatar === null) body.removeAvatar = true; else if (pend.avatar) body.avatar = pend.avatar;
        if (pend.cover) body.cover = pend.cover;
        try { const j = await api('/api/profile', body); S.me = j.me; hdrAv(); drawTab(true); ent.lock = false; toast(setup ? 'Welcome, ' + j.me.displayName + '!' : 'Profile saved'); back(); } catch (e) { toast(e.message); }
      },
    };
  }

  // ---------- message box: contenteditable with OS keyboard GIF/Sticker insertion + emoji images ----------
  function isComposerEmojiImg(img) {
    if (!img || img.nodeName !== 'IMG') return false;
    const cls = String((img.getAttribute && img.getAttribute('class')) || img.className || '');
    if (/(?:^|\s)(?:em|emo-i)(?:\s|$)/.test(cls)) return true;
    const src = String((img.getAttribute && img.getAttribute('src')) || img.src || '').trim();
    if (/^\/emoji\/[0-9a-f-]+\.png(?:$|\?)/i.test(src)) return true;
    return false;
  }
  function isDirectKeyboardMediaUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    if (/^data:image\/(?:gif|webp|png|jpe?g|avif|bmp)(?:;[\w=.+-]+)*;base64,[A-Za-z0-9+/=\s]+$/i.test(s)) {
      return s.length <= 16 * 1024 * 1024;
    }
    if (/^blob:(?:https?:|null|file:)/i.test(s) && s.length <= 2048) return true;
    if (s.length > 2048 || /[\s\0<>]/.test(s)) return false;
    const m = /^(https?):\/\/([^/?#@\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?(?:#.*)?$/i.exec(s);
    if (!m) return false;
    const host = m[2].toLowerCase().replace(/:\d+$/, '');
    if (!host || host === 'localhost' || /\.localhost$|\.local$|\.internal$/i.test(host) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.indexOf(':') >= 0) return false;
    const p = m[3] || '/';
    const q = m[4] || '';
    if (/\.(?:gif|webp|png|jpe?g|avif|bmp)$/i.test(p)) return true;
    if (/[?&](?:format|fm|f)=(?:gif|webp|png|jpe?g)\b/i.test(q)) return true;
    if ((host === 'i.giphy.com' || /(?:^|\.)giphy\.com$/i.test(host)) && (/\/media\//i.test(p) || /giphy\./i.test(p))) return true;
    if (/(?:^|\.)tenor\.com$/i.test(host) && (host.startsWith('media') || host.startsWith('c.')) && p.length > 3) return true;
    if (/(?:^|\.)gstatic\.com$/i.test(host) && /\/(?:notoemoji|emojikitchen|sticker)/i.test(p)) return true;
    return false;
  }
  function extractImgUrlsFromHtml(html) {
    const out = [];
    const seen = new Set();
    const pushUrl = (rawSrc, rawAlt, wAttr, hAttr) => {
      const src = String(rawSrc || '').trim();
      if (!src || seen.has(src)) return;
      if (/^\/emoji\/[0-9a-f-]+\.png(?:$|\?)/i.test(src)) return;
      if (String(wAttr) === '1' && String(hAttr) === '1') return;
      const ok = isDirectKeyboardMediaUrl(src) || (/^https:\/\//i.test(src) && src.length <= 2048 && !/[\s\0<>]/.test(src));
      if (!ok) return;
      seen.add(src);
      out.push({ url: src, name: String(rawAlt || '').trim().slice(0, 60) });
    };
    const rawHtml = String(html || '');
    if (!rawHtml || rawHtml.indexOf('<') < 0) return out;
    if (typeof DOMParser === 'function') {
      try {
        const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
        const imgs = doc && doc.querySelectorAll ? doc.querySelectorAll('img') : [];
        for (let i = 0; i < imgs.length; i++) {
          const im = imgs[i];
          if (isComposerEmojiImg(im)) continue;
          pushUrl(im.getAttribute('src') || im.src, im.getAttribute('alt') || im.getAttribute('title') || '', im.getAttribute('width'), im.getAttribute('height'));
        }
      } catch (e) {}
    }
    if (!out.length) {
      const re = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>]+))/gi;
      let m;
      while ((m = re.exec(rawHtml)) !== null) {
        const rawSrc = (m[1] || m[2] || m[3] || '').replace(/&amp;/g, '&');
        pushUrl(rawSrc, '', '', '');
      }
    }
    return out;
  }
  function extractKeyboardMediaFromDataTransfer(dt) {
    const files = [];
    const urls = [];
    const fileKeys = new Set();
    const urlKeys = new Set();
    let fallbackText = '';
    const addFile = (f) => {
      if (!f) return;
      const t = String(f.type || '').split(';')[0].trim().toLowerCase();
      const nm = String(f.name || '').trim();
      const isImgMime = t.startsWith('image/');
      const isImgExt = /\.(?:gif|webp|png|jpe?g|avif|bmp|heic|heif)$/i.test(nm);
      if (!isImgMime && !(isImgExt && (!t || t === 'application/octet-stream'))) return;
      const k = [nm, f.size || 0, t].join('|');
      if (fileKeys.has(k)) return;
      fileKeys.add(k);
      files.push(f);
    };
    const addUrl = (url, name) => {
      const u = String(url || '').trim();
      if (!u || urlKeys.has(u)) return;
      urlKeys.add(u);
      urls.push({ url: u, name: String(name || '').trim().slice(0, 60) });
    };
    if (!dt) return { files, urls, fallbackText };
    try {
      if (dt.files && dt.files.length) {
        for (let i = 0; i < dt.files.length; i++) addFile(dt.files[i]);
      }
    } catch (e) {}
    try {
      if (dt.items && dt.items.length) {
        for (let i = 0; i < dt.items.length; i++) {
          const it = dt.items[i];
          if (it && it.kind === 'file' && typeof it.getAsFile === 'function') {
            addFile(it.getAsFile());
          }
        }
      }
    } catch (e) {}
    let htmlStr = '';
    let plainStr = '';
    let uriStr = '';
    if (typeof dt.getData === 'function') {
      try { htmlStr = String(dt.getData('text/html') || ''); } catch (e) {}
      try { uriStr = String(dt.getData('text/uri-list') || ''); } catch (e) {}
      try { plainStr = String(dt.getData('text/plain') || ''); } catch (e) {}
      if (!plainStr) {
        try { plainStr = String(dt.getData('Text') || ''); } catch (e) {}
      }
    }
    if (htmlStr) {
      extractImgUrlsFromHtml(htmlStr).forEach((entry) => addUrl(entry.url, entry.name));
    }
    if (uriStr) {
      uriStr.split(/\r?\n/).forEach((line) => {
        const clean = line.trim();
        if (!clean || clean.startsWith('#')) return;
        if (isDirectKeyboardMediaUrl(clean)) addUrl(clean, '');
      });
    }
    const trimmedPlain = plainStr.trim();
    if (!files.length && !urls.length && trimmedPlain && !/[\r\n\s]/.test(trimmedPlain) && isDirectKeyboardMediaUrl(trimmedPlain)) {
      addUrl(trimmedPlain, '');
    }
    if (!files.length && !urls.length) {
      if (plainStr) fallbackText = plainStr;
      else if (htmlStr && typeof DOMParser === 'function') {
        try {
          const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
          fallbackText = String((doc.body && (doc.body.innerText || doc.body.textContent)) || '');
        } catch (e) {}
      }
    }
    return { files, urls, fallbackText };
  }
  function extractNonEmojiImgsFromContainer(container) {
    const items = [];
    if (!container || !container.querySelectorAll) return items;
    const imgs = Array.from(container.querySelectorAll('img'));
    imgs.forEach((im) => {
      if (isComposerEmojiImg(im)) return;
      const src = String((im.getAttribute && im.getAttribute('src')) || im.src || '').trim();
      const alt = String((im.getAttribute && im.getAttribute('alt')) || im.alt || '').trim();
      try { im.remove(); } catch (e) { if (im.parentNode) im.parentNode.removeChild(im); }
      if (src && (isDirectKeyboardMediaUrl(src) || /^https?:\/\//i.test(src) || /^content:\/\//i.test(src))) {
        items.push({ url: src, name: alt.slice(0, 60) });
      }
    });
    return items;
  }

  function mkInput(div, opts) {
    const onMediaPaste = opts && typeof opts.onMediaPaste === 'function' ? opts.onMediaPaste : null;
    const EM = () => window.__emj;
    const ser = (nodes) => { let t = ''; nodes.forEach((n) => { if (n.nodeType === 3) t += n.nodeValue; else if (n.nodeName === 'IMG') { if (isComposerEmojiImg(n) || n.alt) t += n.alt || ''; } else if (n.nodeName === 'BR') t += '\n'; else if (n.childNodes) t += ser(n.childNodes); }); return t; };
    const val = () => { const t = ser(div.childNodes); return t.endsWith('\n') ? t.slice(0, -1) : t; };
    const len = (n) => (n.nodeType === 3 ? n.nodeValue.length : n.nodeName === 'IMG' ? (n.alt || '').length : n.nodeName === 'BR' ? 1 : ser(n.childNodes).length);
    function write(v) {
      div.textContent = '';
      const E = EM();
      (E ? E.split(v) : [{ t: v }]).forEach((p) => {
        if (p.e) { div.appendChild(E.img(p.t)); return; }
        if (p.t) div.appendChild(document.createTextNode(p.t));
      });
      if (v.endsWith('\n')) div.appendChild(document.createTextNode('\n'));
    }
    let last = null, composing = false;
    let lastMediaSig = '', lastMediaTs = 0;
    const dispatchMediaPaste = (files, urls, source) => {
      if (!onMediaPaste) return false;
      const fList = Array.isArray(files) ? files.filter(Boolean) : [];
      const uList = Array.isArray(urls) ? urls.filter((x) => x && x.url) : [];
      if (!fList.length && !uList.length) return false;
      const sig = [
        fList.map((f) => [f.name || '', f.size || 0, f.type || ''].join(':')).join(','),
        uList.map((u) => u.url).join(','),
      ].join('|');
      const now = Date.now();
      if (sig && sig === lastMediaSig && (now - lastMediaTs) < 250) return true;
      lastMediaSig = sig;
      lastMediaTs = now;
      onMediaPaste({ files: fList, urls: uList, source: source || 'keyboard' });
      return true;
    };
    const flushInjectedKeyboardImgs = (source) => {
      if (!onMediaPaste) return false;
      const found = extractNonEmojiImgsFromContainer(div);
      if (!found.length) return false;
      if (!div.textContent && !div.querySelector('img')) {
        if (div.firstChild) div.textContent = '';
      }
      dispatchMediaPaste([], found, source || 'dom');
      return true;
    };
    const isFinePtr = window.matchMedia && matchMedia('(pointer:fine)').matches;
    div.setAttribute('enterkeyhint', isFinePtr ? 'send' : 'enter');
    div.setAttribute('autocapitalize', 'sentences');
    div.setAttribute('autocorrect', 'on');
    div.setAttribute('spellcheck', 'true');
    function getCaret() {
      try {
        const sel = getSelection();
        if (!sel || !sel.rangeCount || !div.contains(sel.anchorNode)) return null;
        const r = sel.getRangeAt(0);
        const at = (node, off) => { const g = document.createRange(); g.selectNodeContents(div); g.setEnd(node, off); return ser(g.cloneContents().childNodes).length; };
        return [at(r.startContainer, r.startOffset), at(r.endContainer, r.endOffset)];
      } catch (e) { return null; }
    }
    function place(o) {
      try {
        const find = (off) => {
          let acc = 0; const kids = div.childNodes;
          for (let i = 0; i < kids.length; i++) {
            const n = kids[i], L = len(n);
            if (n.nodeType === 3) { if (off <= acc + L) return [n, off - acc]; } else if (off <= acc) return [div, i];
            acc += L;
          }
          return [div, kids.length];
        };
        const sel = getSelection();
        if (!sel) return;
        const a = find(o[0]), b = find(o[1]);
        if (o[0] === o[1]) {
          sel.collapse(a[0], a[1]);
        } else {
          const r = document.createRange();
          r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
          sel.removeAllRanges(); sel.addRange(r);
        }
      } catch (e) { /* ignore detached selection */ }
    }
    const focused = () => document.activeElement === div;
    function norm(inputEv) {
      flushInjectedKeyboardImgs('dom');
      if (composing) return;
      const it = inputEv && inputEv.inputType ? inputEv.inputType : '';
      if (it.startsWith('delete')) {
        if (!div.textContent && !div.querySelector('img')) {
          if (div.firstChild) div.textContent = '';
        }
        return;
      }
      const E = EM(); let need = false;
      const kids = div.childNodes;
      for (let i = 0; i < kids.length; i++) {
        const n = kids[i];
        if (n.nodeType === 3) { if (E && E.has(n.nodeValue)) { need = true; break; } }
        else if (n.nodeName !== 'IMG' && n.nodeName !== 'BR') { need = true; break; }
      }
      const l = div.lastChild;
      if (l && l.nodeName === 'BR' && l.previousSibling && l.previousSibling.nodeName !== 'BR') div.appendChild(document.createElement('br'));
      if (!need) {
        if (div.textContent.length > 2000) need = true;
        else return;
      }
      let v = val();
      if (v === '') { if (div.firstChild) div.textContent = ''; return; }
      if (v.length > 2000) v = v.slice(0, 2000);
      const c = getCaret();
      write(v);
      if (c && focused()) place(c.map((x) => Math.min(x, v.length)));
    }
    const api = {
      el: div, style: div.style,
      get scrollHeight() { return div.scrollHeight; },
      get value() { return val(); },
      set value(v) {
        v = String(v == null ? '' : v);
        const wasF = focused();
        if (v === '' && !div.firstChild) { last = [0, 0]; return; }
        write(v);
        last = [v.length, v.length];
        if (wasF) {
          if (document.activeElement !== div) { try { div.focus({ preventScroll: true }); } catch (e) { div.focus(); } }
          place(last);
        }
      },
      get selectionStart() { const c = getCaret(); if (c) last = c; return last ? last[0] : val().length; },
      set selectionStart(x) { last = [x, Math.max(x, last ? last[1] : x)]; if (focused()) place(last); },
      get selectionEnd() { const c = getCaret(); if (c) last = c; return last ? last[1] : val().length; },
      set selectionEnd(x) { last = [Math.min(last ? last[0] : x, x), x]; if (focused()) place(last); },
      focus(restoreCaret) {
        try { div.focus({ preventScroll: true }); } catch (e) { div.focus(); }
        if (restoreCaret) {
          const n = val().length;
          if (last) place([Math.min(last[0], n), Math.min(last[1], n)]);
          else place([n, n]);
        } else if (!val()) {
          place([0, 0]);
        }
      },
      blur() { div.blur(); },
      addEventListener(...a) { div.addEventListener(...a); },
    };
    const lineBreak = () => document.execCommand('insertLineBreak');
    div.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !composing && (e.shiftKey || !isFinePtr)) { e.preventDefault(); lineBreak(); }
    });
    div.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'insertParagraph') { e.preventDefault(); lineBreak(); return; }
      if (onMediaPaste && e.dataTransfer) {
        const res = extractKeyboardMediaFromDataTransfer(e.dataTransfer);
        if (res.files.length || res.urls.length) {
          e.preventDefault();
          dispatchMediaPaste(res.files, res.urls, 'beforeinput');
        }
      }
    });
    const insertPlainAtCaret = (txt) => {
      const clean = String(txt || '').replace(/\r\n?/g, '\n');
      if (!clean) return false;
      const curLen = val().length;
      const c0 = getCaret();
      const selLen = c0 ? Math.max(0, c0[1] - c0[0]) : 0;
      const room = Math.max(0, 2000 - curLen + selLen);
      const clipped = clean.slice(0, room);
      if (!clipped) return false;
      const parts = clipped.split('\n');
      let failedIdx = -1;
      let failedNeedBr = false;
      for (let i = 0; i < parts.length; i++) {
        if (i) {
          let brOk = false;
          try { brOk = !!(document.execCommand && document.execCommand('insertLineBreak')); } catch (er) {}
          if (!brOk) { failedIdx = i; failedNeedBr = true; break; }
        }
        if (parts[i]) {
          let txOk = false;
          try { txOk = !!(document.execCommand && document.execCommand('insertText', false, parts[i])); } catch (er) {}
          if (!txOk) { failedIdx = i; failedNeedBr = false; break; }
        }
      }
      if (failedIdx >= 0) {
        const rem = parts.slice(failedIdx);
        try {
          const sel = getSelection();
          if (sel && sel.rangeCount && div.contains(sel.anchorNode)) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            const frag = document.createDocumentFragment();
            let lastNode = null;
            rem.forEach((line, idx) => {
              if (idx || failedNeedBr) { const br = document.createElement('br'); frag.appendChild(br); lastNode = br; }
              if (line) { const tn = document.createTextNode(line); frag.appendChild(tn); lastNode = tn; }
            });
            range.insertNode(frag);
            if (lastNode) {
              const nr = document.createRange();
              nr.setStartAfter(lastNode);
              nr.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nr);
            }
          } else {
            const next = (val() + rem.join('\n')).slice(0, 2000);
            write(next);
            place([next.length, next.length]);
          }
        } catch (er) {
          const next = (val() + rem.join('\n')).slice(0, 2000);
          write(next);
          place([next.length, next.length]);
        }
      }
      const c1 = getCaret();
      if (c1) last = c1;
      try { div.dispatchEvent(new Event('input', { bubbles: true })); } catch (er) { norm(); }
      return true;
    };
    div.addEventListener('paste', (e) => {
      const cd = e.clipboardData || window.clipboardData;
      if (!cd) return;
      const res = extractKeyboardMediaFromDataTransfer(cd);
      if (onMediaPaste && (res.files.length || res.urls.length)) {
        e.preventDefault();
        dispatchMediaPaste(res.files, res.urls, 'paste');
        return;
      }
      if (!res.fallbackText) return;
      e.preventDefault();
      insertPlainAtCaret(res.fallbackText);
    });
    div.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!onMediaPaste || !e.dataTransfer) return;
      const res = extractKeyboardMediaFromDataTransfer(e.dataTransfer);
      if (res.files.length || res.urls.length) {
        dispatchMediaPaste(res.files, res.urls, 'drop');
      }
    });
    div.addEventListener('compositionstart', () => { composing = true; });
    div.addEventListener('compositionend', () => { composing = false; norm(); });
    div.addEventListener('input', (e) => { norm(e); const c = getCaret(); if (c) last = c; });
    ['blur', 'keyup', 'mouseup', 'touchend'].forEach((ev) => div.addEventListener(ev, () => { const c = getCaret(); if (c) last = c; }, { passive: true }));
    return api;
  }

  // ---------- chat (instant zero-spinner open + localStorage cache) ----------
  function chatShell(o) {
    return '<div class="chat-bg-wrap"><div class="chat-bg-layer"></div><div class="chat-bg-dim"></div></div>' +
      '<div class="bar chb"><button class="ib t" data-x="back" aria-label="Back">' + ic('back') + '</button><div class="who" data-x="prof"></div><button class="ib t" data-x="csearch" aria-label="Search messages" title="Search">' + ic('search', 18) + '</button><button class="ib t" data-x="pollnew" aria-label="Create poll" title="Poll">📊</button><button class="ib t" data-x="info" aria-label="Details">' + ic('info') + '</button></div>' +
      '<div class="pin-slot"></div>' +
      '<div class="cmsgs"></div><div class="nofr hide"></div>' +
      '<div class="ctx hide"><div><b></b><span></span></div><button class="ib" data-x="cancelctx" aria-label="Cancel">' + ic('close', 18) + '</button></div>' +
      '<div class="recbar hide">' +
        '<button type="button" class="rec-del" data-x="reccancel" aria-label="Discard voice">' + ic('trash', 18) + '</button>' +
        '<div class="rec-pill">' +
          '<i class="rd"></i>' +
          '<button type="button" class="rec-prev hide" data-x="recprev" aria-label="Preview voice">' + ic('play', 14) + '</button>' +
          '<div class="rec-wave" aria-hidden="true">' + '<i></i>'.repeat(24) + '</div>' +
          '<span class="rt">0:00</span>' +
        '</div>' +
        '<button type="button" class="rec-pause" data-x="recpause" aria-label="Pause or resume">' + ic('pause', 18) + '</button>' +
        '<button type="button" class="rec-send" data-x="recsend" aria-label="Send voice">' + ic('send', 19) + '</button>' +
      '</div>' +
      '<div class="upprog hide"><div class="upprog-top"><span class="upprog-lbl">Uploading…</span><button type="button" class="upprog-x" data-x="upcancel" aria-label="Cancel upload">' + ic('close', 14) + '</button></div><div class="upprog-track"><div class="upprog-bar"></div></div></div>' +
      '<div class="comp ig-comp"><div class="inw ig-pill">' +
        '<div class="ig-tools ig-left xt">' +
          '<button class="cb ig-ico" type="button" data-x="pic" aria-label="Photo or video">' + igIc('img') + '</button>' +
          '<button class="cb ig-ico" type="button" data-x="rec" aria-label="Voice message">' + igIc('mic') + '</button>' +
        '</div>' +
        '<div class="ta" contenteditable="true" role="textbox" aria-label="Message" data-ph="Message..."></div>' +
        '<div class="ig-tools ig-right xt">' +
          '<button class="cb ig-ico" type="button" data-x="panel" aria-label="Stickers and emoji">' + igIc('stk') + '</button>' +
          '<button class="cb likeb" type="button" data-x="like" aria-label="Quick reaction"></button>' +
        '</div>' +
        '<button class="cb fxb hide" type="button" data-x="fxpick" aria-label="Text effect" title="Text effect">' + ic('sparkles', 17) + '</button>' +
        '<button class="cb sendb hide" type="button" data-x="sendm" aria-label="Send">' + ic('send', 19) + '</button>' +
      '</div></div>' +
      '<div class="panel hide"></div>' +
      '<input type="file" accept="image/*,video/*" class="fil fil-inp" tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="video/*" class="fil-vid fil-inp" tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" capture="environment" class="fil-cam-pic fil-inp" tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="video/*" capture="environment" class="fil-cam-vid fil-inp" tabindex="-1" aria-hidden="true">';
  }
  const BG_LIST = Array.isArray(BOOT.bgPresets) && BOOT.bgPresets.length ? BOOT.bgPresets : [
    { id: 'default', name: 'Calm Mist', lightCss: 'linear-gradient(160deg,#eaf1f8 0%,#e2ebf5 52%,#edf3f9 100%)', darkCss: 'radial-gradient(circle at 12% 8%,rgba(56,189,248,.11),transparent 46%),radial-gradient(circle at 88% 92%,rgba(99,102,241,.09),transparent 48%),#000000', swatch: 'linear-gradient(135deg,#bae6fd,#0369a1)' },
  ];
  let THEME_FILES = Array.isArray(BOOT.themeFiles) ? BOOT.themeFiles : [];
  let CUSTOM_BG_FILES = Array.isArray(BOOT.customBgs) ? BOOT.customBgs : [];
  const SAFE_THEME_RE = /^\/themes\/[^/\\?#]+\.(png|jpe?g|webp|gif|bmp|avif)$/i;
  const isSafeBgUrl = (u) => {
    const s = String(u || '').trim();
    if (!s) return false;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s)) return true;
    if (/^(?:\/uploads\/(?:img|bg)|\/chat-backgrounds\/bg)_[a-f0-9]+\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(s)) return true;
    if (SAFE_THEME_RE.test(s)) {
      try {
        const dec = decodeURIComponent(s);
        const rest = dec.slice('/themes/'.length);
        return !dec.includes('..') && !dec.includes('\0') && rest.length > 0 && !rest.includes('/') && !rest.includes('\\') && !rest.startsWith('.');
      } catch (e) { return false; }
    }
    return false;
  };
  const MAX_MEDIA_BYTES = (Number(BOOT.maxUploadMB) || 5000) * 1024 * 1024;
  const cleanBgObj = (raw) => {
    if (!raw || typeof raw !== 'object') return { kind: 'preset', id: 'default', image: null, blur: 0, dim: 18 };
    const blur = Math.min(24, Math.max(0, Math.round(Number(raw.blur) || 0)));
    const dim = Math.min(85, Math.max(0, Math.round(raw.dim != null ? Number(raw.dim) : 20)));
    const img = typeof raw.image === 'string' ? raw.image.trim() : '';
    if (raw.kind === 'theme' && img && isSafeBgUrl(img) && img.startsWith('/themes/')) {
      return { kind: 'theme', id: 'theme', image: img, blur, dim };
    }
    if (raw.kind === 'image' && img && isSafeBgUrl(img)) {
      return { kind: img.startsWith('/themes/') ? 'theme' : 'image', id: img.startsWith('/themes/') ? 'theme' : 'custom', image: img, blur, dim };
    }
    const found = BG_LIST.find((p) => p.id === raw.id) || BG_LIST[0];
    return { kind: 'preset', id: found.id, image: null, blur, dim };
  };
  const bgLayerStyle = (bgObj) => {
    const dark = document.documentElement.dataset.theme === 'dark';
    const b = cleanBgObj(bgObj);
    if ((b.kind === 'image' || b.kind === 'theme') && b.image) {
      return {
        bgCss: 'url("' + b.image.replace(/"/g, '\\"') + '")',
        blur: b.blur,
        dimCss: dark ? 'rgba(6,11,19,' + (b.dim / 100).toFixed(2) + ')' : 'rgba(234,241,248,' + (b.dim / 100).toFixed(2) + ')',
        hasBg: true,
      };
    }
    const preset = BG_LIST.find((p) => p.id === b.id) || BG_LIST[0];
    return {
      bgCss: dark ? preset.darkCss : preset.lightCss,
      blur: b.blur,
      dimCss: b.id === 'default' && b.blur === 0 ? 'transparent' : (dark ? 'rgba(6,11,19,' + ((b.dim * 0.45) / 100).toFixed(2) + ')' : 'rgba(239,245,252,' + ((b.dim * 0.35) / 100).toFixed(2) + ')'),
      hasBg: b.id !== 'default',
    };
  };
  function openChat(u, initPayload) {
    const top = S.stack[S.stack.length - 1];
    if (top && top.kind === 'chat' && top.u.toLowerCase() === String(u).toLowerCase()) return;
    const prev = S.stack.length >= 2 ? S.stack[S.stack.length - 2] : null;
    if (top && top.kind === 'prof' && prev && prev.kind === 'chat' && String(prev.u || '').toLowerCase() === String(u).toLowerCase()) { back(); return; }
    const th = S.threads.find((t) => t.other.username.toLowerCase() === String(u).toLowerCase());
    const cached = initPayload || readChatCache(u);
    const other = (cached && cached.other) || (th ? th.other : { username: u, displayName: u, title: u });
    const startTheme = (cached && cached.theme) || { color: th ? th.color : '#0084ff', emoji: '👍', nicknames: {}, muted: false, bg: cleanBgObj(th ? th.bg : null) };
    if (!startTheme.bg) startTheme.bg = cleanBgObj(th ? th.bg : null);
    const startMsgs = (cached && Array.isArray(cached.messages)) ? cached.messages : [];
    const c = pushPage('chat', chatShell(other), null, {
      u: other.username, other, rev: initPayload ? ((cached && cached.rev) || '') : '', msgs: startMsgs, pend: [], theme: startTheme,
      fx: '',
      friends: cached ? !!cached.friends : (th ? true : null), relation: (cached && cached.relation) || (th ? 'friends' : 'none'),
      typing: false, replyTo: null, editing: null, stick: true, panel: false, pt: 'emo', pk: 0, favOnly: true, rec: null, tTyping: 0,
      visibleLimit: 300, hasOlder: !!(cached && cached.hasOlder), serverOlderCount: Number((cached && cached.olderCount) || 0),
      iBlocked: !!(cached && cached.iBlocked), blockedMe: !!(cached && cached.blockedMe),
      hydrated: startMsgs.length > 0,
    });
    let keyboardMediaHandler = () => {};
    setTimeout(() => { try { preloadMediaFast(); } catch (e) {} }, 60);
    const el = c.el, q = (s) => el.querySelector(s), inp = mkInput(q('.ta'), { onMediaPaste: (p) => keyboardMediaHandler(p) }), box = q('.cmsgs');
    const me = () => S.me.username;
    let draftT = null, draftDirty = false, latestDraft = LS.get('d_' + c.u, ''), lastHas = null, scrollRaf = null, panelT = null, activeUploadXhr = null;
    let kbPinned = false, kbGuardUntil = 0, userDismissedKb = false, lastKbKeepTs = 0, lastKeepBtnTs = 0;
    const armKbGuard = (ms) => {
      kbGuardUntil = Math.max(kbGuardUntil, Date.now() + (ms || 250));
      lastKbKeepTs = Date.now();
    };
    c.isKbPinned = () => kbPinned && !userDismissedKb && !c._closed && !c.panel && !S.sheet && !!c.friends && !c.iBlocked && !c.blockedMe;
    c.isGuardActive = () => Date.now() < kbGuardUntil;
    c.clearKbPin = (doBlur) => {
      kbPinned = false;
      userDismissedKb = true;
      kbGuardUntil = 0;
      if (doBlur && document.activeElement === inp.el) inp.blur();
    };
    const keepFocusSync = (forceKeep) => {
      if (!forceKeep && (!kbPinned || userDismissedKb)) return;
      if (c._closed || c.panel || S.sheet || !c.friends || c.iBlocked || c.blockedMe) return;
      kbPinned = true;
      userDismissedKb = false;
      armKbGuard(250);
      if (document.activeElement !== inp.el) inp.focus(false);
    };
    const flushDraft = () => { if (draftDirty) { draftDirty = false; clearTimeout(draftT); LS.set('d_' + c.u, latestDraft); } };
    c.applyBg = () => {
      const layer = q('.chat-bg-layer'), dimEl = q('.chat-bg-dim');
      if (!layer || !dimEl) return;
      const st = bgLayerStyle(c.theme && c.theme.bg);
      const dk = document.documentElement.dataset.theme === 'dark' ? '1' : '0';
      const sig = [st.bgCss, st.blur, st.dimCss, st.hasBg ? 1 : 0, dk].join('|');
      if (c._bgSig === sig) return;
      c._bgSig = sig;
      layer.style.backgroundImage = st.bgCss;
      layer.style.filter = st.blur > 0 ? 'blur(' + st.blur + 'px)' : 'none';
      layer.style.transform = st.blur > 0 ? 'scale(' + (1 + st.blur * 0.015).toFixed(3) + ')' : 'none';
      dimEl.style.background = st.dimCss;
      el.classList.toggle('has-bg', st.hasBg);
    };
    c._userScrolled = false;
    c._pinLockUntil = Date.now() + 900;
    c._hydratedOnce = startMsgs.length > 0;
    let pinTimers = [];
    const clearPinTimers = () => { while (pinTimers.length) clearTimeout(pinTimers.pop()); };
    const snapBottom = () => {
      if (!box) return;
      const maxTop = Math.max(0, box.scrollHeight - box.clientHeight);
      if (maxTop > 0 && box.scrollTop < maxTop - 1) box.scrollTop = box.scrollHeight;
    };
    const pinBottomBurst = (ms) => {
      if (c._closed || c._userScrolled) return;
      c.stick = true;
      c._pinLockUntil = Math.max(c._pinLockUntil || 0, Date.now() + (ms || 750));
      clearPinTimers();
      snapBottom();
      requestAnimationFrame(() => {
        if (c._closed || c._userScrolled) return;
        snapBottom();
        requestAnimationFrame(() => { if (!c._closed && !c._userScrolled) snapBottom(); });
      });
      [80, 220, 420].forEach((d) => {
        pinTimers.push(setTimeout(() => {
          if (!c._closed && !c._userScrolled && c.stick) snapBottom();
        }, d));
      });
    };
    c.scrollBottom = () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => { scrollRaf = null; if (c.stick && !c._closed) snapBottom(); });
    };
    let prevBoxH = box.clientHeight || 0;
    const msgRO = (typeof ResizeObserver === 'function')
      ? new ResizeObserver(() => {
          if (c._closed) return;
          const newH = box.clientHeight || 0;
          if (!newH) return;
          if (!prevBoxH) {
            prevBoxH = newH;
            if (c.stick) snapBottom();
            return;
          }
          const delta = prevBoxH - newH;
          if (Math.abs(delta) < 1) return;
          prevBoxH = newH;
          if (c.stick) {
            snapBottom();
          } else if (box.scrollHeight > newH) {
            box.scrollTop = Math.max(0, Math.min(box.scrollHeight - newH, box.scrollTop + delta));
          }
        })
      : null;
    if (msgRO) msgRO.observe(box);
    c.onClose = () => {
      kbPinned = false;
      clearPinTimers();
      if (msgRO) { try { msgRO.disconnect(); } catch (e) {} }
      flushDraft();
      flushChatCache(c.u);
      clearTimeout(panelT);
      if (activeUploadXhr) { try { activeUploadXhr.abort(); } catch (e) {} activeUploadXhr = null; }
      if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = null; }
      if (c.rec) { try { c.rec.cleanup(true); } catch (e) { /* ignore */ } }
      if (vEl && el.contains(vEl)) { stopVoice(); }
      stopInlineVid();
    };
    let activeVid = null;
    function pauseInlineVid() {
      if (activeVid && activeVid.video && !activeVid.video.paused) {
        try { activeVid.video.pause(); } catch (e) {}
      }
    }
    function stopInlineVid(skipFocus) {
      const av0 = activeVid;
      if (!av0) return;
      activeVid = null;
      try {
        if (av0.video) {
          av0.video.pause();
          av0.video.removeAttribute('src');
          av0.video.load();
        }
      } catch (e) {}
      if (av0.card) av0.card.classList.remove('playing');
      if (av0.stage) {
        av0.stage.innerHTML = av0.prevHtml;
        if (av0.prevSrc) {
          av0.stage.setAttribute('data-x', 'playvid');
          av0.stage.setAttribute('data-src', av0.prevSrc);
          av0.stage.setAttribute('data-nm', av0.prevNm || 'Video');
        }
      }
      if (!skipFocus && av0.focusToken) {
        CAF.release('inline-video', av0.focusToken, { reason: 'stop', cleanup: false });
      }
    }
    function startInlineVid(stageEl) {
      if (!stageEl) return;
      const src = stageEl.dataset && stageEl.dataset.src;
      if (!src || !/^(\/uploads\/|\/|https?:\/\/)/i.test(src)) return;
      const card = stageEl.closest('.vidcard');
      if (!card) return;
      const mid = card.dataset && card.dataset.mid ? String(card.dataset.mid) : '';
      const prevNm = stageEl.dataset.nm || 'Video';
      const req = CAF.requestFocus({
        owner: 'inline-video',
        sourceId: mid || src,
        streamKey: src,
        kind: 'video',
        backgroundAllowed: false,
        stopSameOwner: !(activeVid && activeVid.stage === stageEl),
        meta: { title: prevNm, artist: (c.other && (c.other.title || c.other.username)) || (BOOT && BOOT.app) || 'Messenger' },
      });
      if (req.duplicate) {
        if (activeVid && activeVid.stage === stageEl && activeVid.video && activeVid.video.paused) {
          const pp = activeVid.video.play();
          if (pp && pp.catch) pp.catch((err) => { if (!err || err.name !== 'AbortError') CAF.fail('inline-video', activeVid.focusToken, { reason: 'play-rejected' }); });
        }
        return;
      }
      stopInlineVid(true);
      const prevHtml = stageEl.innerHTML;
      stageEl.removeAttribute('data-x');
      stageEl.innerHTML =
        '<video class="vidcard-live" controls autoplay playsinline webkit-playsinline preload="auto" src="' + esc(src) + '" title="' + esc(prevNm) + '"></video>' +
        '<button type="button" class="vidcard-x" data-x="closevid" aria-label="Close video">' + ic('close', 16) + '</button>';
      card.classList.add('playing');
      const vid = stageEl.querySelector('video.vidcard-live');
      const av = { id: mid, card, stage: stageEl, video: vid, prevHtml, prevSrc: src, prevNm, focusToken: req.token };
      activeVid = av;
      if (vid) {
        vid.addEventListener('play', () => {
          if (activeVid !== av) return;
          const cur = CAF.getState();
          if (!cur || cur.owner !== 'inline-video' || cur.token !== av.focusToken) {
            const r2 = CAF.requestFocus({ owner: 'inline-video', sourceId: mid || src, streamKey: src, kind: 'video', backgroundAllowed: false, force: true });
            av.focusToken = r2.token;
          }
        });
        vid.addEventListener('playing', () => {
          if (activeVid !== av) { try { vid.pause(); } catch (e) {} return; }
          CAF.markPlaying('inline-video', av.focusToken, { onStalePause: () => { try { vid.pause(); } catch (e) {} } });
        });
        vid.addEventListener('pause', () => {
          if (activeVid === av && !vid.ended) CAF.markPaused('inline-video', av.focusToken, { reason: 'pause' });
        });
        vid.addEventListener('ended', () => {
          if (activeVid === av) CAF.release('inline-video', av.focusToken, { reason: 'ended', cleanup: false });
        });
        vid.addEventListener('error', () => {
          if (activeVid !== av) return;
          const tok = av.focusToken;
          stopInlineVid(true);
          CAF.fail('inline-video', tok, { reason: 'media-error' });
          toast('Cannot play this video');
        });
        const pp = vid.play();
        if (pp && pp.catch) pp.catch((err) => {
          if (!err || err.name === 'AbortError') return;
          if (activeVid === av) CAF.fail('inline-video', av.focusToken, { reason: 'play-rejected' });
        });
      }
      try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
    c.stopInlineVid = stopInlineVid;
    c.pauseInlineVid = pauseInlineVid;

    function upHeader() {
      const o = c.other;
      const stTxt = c.typing ? 'typing…' : (statusText(o) + (o.group || o.money == null ? '' : '|' + mfmt(o.money)));
      const hdrSig = [o.username, o.title, o.avatar || '', o.online ? 1 : 0, c.typing ? 1 : 0, stTxt].join('|');
      if (c._hdrSig !== hdrSig) {
        c._hdrSig = hdrSig;
        const rawSt = statusText(o);
        const subHtml = c.typing
          ? '<span class="st-txt">typing…</span>'
          : (rawSt ? '<span class="st-txt">' + esc(rawSt) + '</span>' : '') +
            (o.group || o.money == null ? '' : (rawSt ? ' · ' : '') + '<span class="bal-ico">' + ic('wallet', 11) + mfmt(o.money) + '</span>');
        q('.who').innerHTML = av(o, 36, o.online) + '<div class="grow"><b>' + esc(o.title || o.username) + '</b><small class="' + (c.typing ? 'ty' : '') + '">' + subHtml + '</small></div>';
      }
      if (c._thColor !== c.theme.color) { c._thColor = c.theme.color; el.style.setProperty('--c', c.theme.color); }
      const qEmoji = c.theme.emoji || '👍';
      if (c._thEmoji !== qEmoji) {
        c._thEmoji = qEmoji;
        const lb = q('.likeb');
        if (lb) { renderEmoInto(lb, qEmoji); lb.setAttribute('aria-label', 'Quick reaction ' + qEmoji); }
      }
      c.applyBg();
    }
    c._syncLike = () => { c._thEmoji = ''; upHeader(); };
    function upState() {
      const nf = q('.nofr'), r = c.relation, nRaw = c.other.title || c.other.username;
      const stSig = [c.friends, r, c.iBlocked ? 1 : 0, c.blockedMe ? 1 : 0, nRaw].join('|');
      if (c._stSig === stSig) return;
      c._stSig = stSig;
      const n = esc(nRaw); let b = '';
      if (c.friends === false) {
        b = r === 'pending_in' ? '<p>' + n + ' sent you a message request.</p><div class="pacts"><button class="pill pri" data-x="acc">Accept</button><button class="pill" data-x="dec">Decline</button></div>'
          : r === 'pending_out' ? '<p>Your request is waiting for ' + n + ' to accept.</p>'
            : r === 'none' ? '<p>You and ' + n + ' are not connected yet.</p><div class="pacts"><button class="pill pri" data-x="req">Send message request</button></div>'
              : '<p>You can\'t message this person.</p>';
      } else if (c.iBlocked) b = '<p>You blocked ' + n + '.</p><div class="pacts"><button class="pill" data-x="unblock">Unblock</button></div>';
      else if (c.blockedMe) b = '<p>You can\'t reply to this conversation.</p>';
      nf.innerHTML = b; nf.classList.toggle('hide', !b);
      const hideComp = !!b || c.friends === null;
      if (c._hideComp !== hideComp) {
        c._hideComp = hideComp;
        q('.comp').classList.toggle('hide', hideComp);
      }
      if (b) { kbPinned = false; c.panel = false; drawPanel(); }
    }
    const DEFAULT_PEAKS = [22,38,54,32,68,84,48,72,92,62,40,78,56,30,66,88,52,74,44,60,34,76,58,42,64,36,48,26];
    const seedPeaks = (id) => {
      const s = String(id || 'v'); let h = 0;
      for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
      return DEFAULT_PEAKS.map((base) => {
        h = (h * 1664525 + 1013904223) >>> 0;
        return Math.max(16, Math.min(98, Math.round(base * 0.65 + (h % 36))));
      });
    };
    const voiceHtml = (m) => {
      const peaks = Array.isArray(m.voicePeaks) && m.voicePeaks.length >= 12 ? m.voicePeaks.slice(0, 28) : seedPeaks(m.id);
      const bars = peaks.map((p) => '<b style="height:' + Math.max(16, Math.min(98, Math.round(Number(p) || 28))) + '%"></b>').join('');
      const dur = Number(m.voiceDur) || 0;
      return '<div class="bub" data-mid="' + esc(m.id) + '"><div class="vc" data-v="' + esc(m.voice || '') + '" data-dur="' + dur + '">' +
        '<button type="button" class="vc-play" data-x="vplay" aria-label="Play voice">' + ic('play', 18) + '</button>' +
        '<div class="vp" role="slider" aria-label="Seek voice">' + bars + '</div>' +
        '<div class="vc-meta"><span class="vc-dur">' + fmtD(dur) + '</span>' + (m.pending ? '' : '<button type="button" class="vc-spd" data-x="vspd" aria-label="Playback speed">' + vSpeed + 'x</button><button type="button" class="at-tx-btn" data-x="vtx" data-id="' + esc(m.id) + '" aria-label="Transcript">Aa</button>') + '</div>' +
      '</div>' + (m.transcript ? '<div class="at-tx-box">' + esc(m.transcript) + '</div>' : '') + '</div>';
    };
    function gameCard(m) {
      const G = m.game, mine = m.from === me(), st = G.status || 'waiting';
      let sub = '', btn = '';
      if (G.kind === 'militia') {
        const maps = ['Outpost Canyon', 'Underground Bunker', 'Sunset Skyline', 'Alpine Ridge', 'Harbor Docks'];
        const mn = maps[Number(G.map) || 0] || maps[0];
        if (st === 'waiting') { sub = mine ? 'Waiting for ' + esc(c.other.title) + '…' : esc(c.other.title) + ' challenged you to a duel!'; btn = mine ? 'Open duel' : 'Join duel'; }
        else if (st === 'playing') { sub = 'Duel in progress'; btn = 'Open duel'; }
        else if (st === 'done') { sub = G.winnerName ? ic('trophy', 13) + ' ' + esc(G.winnerName) + ' won' : 'Duel finished'; btn = 'Play again'; }
        else sub = 'Challenge cancelled';
        return '<div class="gcard" data-mid="' + esc(m.id) + '"><div class="gh">' + ic('target', 16) + ' Sky Militia · 1v1</div><div class="gb">' + esc(mn) + ' · ' + (Number(G.kills) || 15) + ' Kills' + (G.bet ? ' · ' + ic('wallet', 13) + ' Bet ' + mfmt(G.bet) + ' · Pot ' + mfmt(G.bet * 2) : '') + '</div><div class="gs">' + sub + '</div>' + (btn ? '<button class="pill pri" data-x="militiacard" data-g="' + esc(G.id) + '" data-st="' + st + '" data-map="' + (Number(G.map) || 0) + '" data-kills="' + (Number(G.kills) || 15) + '" data-bet="' + (Number(G.bet) || 0) + '">' + btn + '</button>' : '') + '</div>';
      }
      if (st === 'waiting') { sub = mine ? 'Waiting for ' + esc(c.other.title) + '…' : esc(c.other.title) + ' challenged you!'; btn = mine ? 'Open game' : 'Join game'; }
      else if (st === 'playing') { sub = 'Game in progress'; btn = 'Open game'; }
      else if (st === 'done') { sub = G.winnerName ? ic('trophy', 13) + ' ' + esc(G.winnerName) + ' won' : 'Game finished'; btn = 'Play again'; }
      else sub = 'Challenge cancelled';
      return '<div class="gcard" data-mid="' + esc(m.id) + '"><div class="gh">' + ic('dice', 16) + ' Ludo · 1v1</div><div class="gb">' + (G.bet ? ic('wallet', 14) + ' Bet ' + mfmt(G.bet) + ' · Pot ' + mfmt(G.bet * 2) : 'Free game') + '</div><div class="gs">' + sub + '</div>' + (btn ? '<button class="pill pri" data-x="ludocard" data-g="' + esc(G.id) + '" data-st="' + st + '" data-bet="' + (G.bet || 0) + '">' + btn + '</button>' : '') + '</div>';
    }
    const getFx = () => (typeof window !== 'undefined' && window.ATEffects && window.ATEffects.renderPickerHtml) ? window.ATEffects : null;
    const getFxMap = () => { const f = getFx(); return (f && f.FX_MAP) ? f.FX_MAP : Object.create(null); };
    let fxLoadPromise = null;
    function ensureFxLoaded() {
      const existing = getFx();
      if (existing) return Promise.resolve(existing);
      if (fxLoadPromise) return fxLoadPromise;
      if (typeof document === 'undefined' || !document.createElement) return Promise.resolve(null);
      fxLoadPromise = new Promise((resolve) => {
        try {
          const s = document.createElement('script');
          s.src = '/effect.js?v=' + Date.now();
          s.async = true;
          const finish = () => { fxLoadPromise = null; resolve(getFx()); };
          s.onload = finish;
          s.onerror = finish;
          (document.head || document.body || document.documentElement).appendChild(s);
          setTimeout(finish, 4000);
        } catch (_) {
          fxLoadPromise = null;
          resolve(null);
        }
      });
      return fxLoadPromise;
    }
    const revealedFx = new Set();
    const playedFx = new Set();
    const isQuickReactionText = (txt) => {
      const s = String(txt || '').trim();
      if (!s) return false;
      const qe = String((c.theme && c.theme.emoji) || '👍').trim();
      return !!qe && s === qe;
    };
    const isQuickReactionMsg = (m) => !!(m && (m.quickReaction || isQuickReactionText(m.text)));
    const effectiveFx = (m) => {
      const FX = getFx();
      if (!FX || !m || m.deleted || !m.text || m.video || m.localVideo || isQuickReactionMsg(m)) return '';
      const own = FX.normalizeFxId ? FX.normalizeFxId(m.fx) : '';
      return own || '';
    };
    const fxFloatHtml = (fxId, seed, textLen) => {
      const FX = getFx();
      return (FX && FX.fxFloatHtml ? FX.fxFloatHtml(fxId, seed, textLen) : '');
    };
    const updFxBtn = () => {
      const b = q('.fxb');
      if (!b) return;
      const fxMap = getFxMap();
      const armed = !!(c.fx && fxMap[c.fx]);
      b.classList.toggle('armed', armed);
      b.classList.toggle('hide', !lastHas && !armed);
      b.title = armed ? ('Next message effect: ' + fxMap[c.fx].name) : 'Send with text effect';
    };
    function rowHtml(m, pos) {
      const mine = m.from === me(), id = esc(m.id); let inner = '';
      if (m.deleted) inner = '<div class="bub del">' + (mine ? 'You unsent a message' : esc(c.other.group && m.sender ? m.sender.title : c.other.title) + ' unsent a message') + '</div>';
      else {
        if (m.replyTo) inner += '<div class="rq" data-x="jump" data-id="' + esc(m.replyTo.id) + '"><b>' + (m.replyTo.from === me() ? 'You' : c.other.group ? esc(m.replyTo.from) : esc(c.other.title)) + '</b><span>' + esc(m.replyTo.preview) + '</span></div>';
        if (m.sticker) inner += '<div class="bub nb" data-mid="' + id + '">' + (m.sticker.url ? '<img class="stk" src="' + esc(m.sticker.url) + '" alt="" width="140" height="140" loading="lazy" decoding="async">' : (isEmojiClient(m.sticker.emoji) ? '<div class="se">' + esc(m.sticker.emoji) + '</div>' : '<div class="bub del">Invalid sticker</div>')) + '</div>';
        if (m.gif) inner += '<div class="bub nb" data-mid="' + id + '"><img class="gifm" src="' + esc(m.gif.url) + '" alt="GIF" width="140" height="140" loading="lazy" decoding="async"></div>';
        if (m.image || m.localImage) {
          const iSrc = m.image || m.localImage || '';
          const iUp = m.uploadState || '';
          const iPct = Math.max(0, Math.min(100, Math.round(Number(m.uploadPct) || 0)));
          if (iUp === 'uploading' || iUp === 'failed') {
            const iOv = iUp === 'uploading'
              ? '<div class="vidcard-up" data-upwrap="' + id + '"><div class="vidcard-ring" style="--p:' + iPct + '"><button type="button" class="vidcard-ring-in" data-x="upcancel" data-tid="' + id + '" aria-label="Cancel upload">' + (iPct > 0 ? iPct + '%' : '×') + '</button></div><div class="vidcard-up-lbl">' + esc(m.uploadLbl || 'Sending photo…') + '</div></div>'
              : '<div class="vidcard-up"><div class="vidcard-up-lbl">Upload failed</div><div class="vidcard-fail-acts"><button type="button" class="rty" data-x="upretry" data-tid="' + id + '">Retry</button><button type="button" class="dsc" data-x="updiscard" data-tid="' + id + '">Remove</button></div></div>';
            inner += '<div class="bub nb" data-mid="' + id + '"><div class="picwrap"><img class="pic" src="' + esc(iSrc) + '" alt="Photo" width="200" height="200" loading="lazy" decoding="async">' + iOv + '</div></div>';
          } else {
            inner += '<div class="bub nb" data-mid="' + id + '"><img class="pic" src="' + esc(iSrc) + '" data-x="view" data-src="' + esc(iSrc) + '" alt="Photo" width="200" height="200" loading="lazy" decoding="async"></div>';
          }
        }
        if (m.video || m.localVideo) {
          const vn = m.videoName || 'Video';
          const vSrc = m.video || '';
          const vPoster = m.videoPoster || m.localPoster || '';
          const upState = m.uploadState || '';
          const pct = Math.max(0, Math.min(100, Math.round(Number(m.uploadPct) || 0)));
          const stageInner = vPoster
            ? '<img class="vidcard-poster" src="' + esc(vPoster) + '" alt="Video" width="220" height="165" loading="lazy" decoding="async">'
            : (vSrc ? '<video preload="metadata" playsinline webkit-playsinline muted src="' + esc(vSrc) + '#t=0.001"></video>' : '<div class="vidcard-ph"></div>');
          const overlay = (upState === 'uploading')
            ? '<div class="vidcard-up" data-upwrap="' + id + '"><div class="vidcard-ring" style="--p:' + pct + '"><button type="button" class="vidcard-ring-in" data-x="upcancel" data-tid="' + id + '" aria-label="Cancel upload">' + (pct > 0 ? pct + '%' : '×') + '</button></div><div class="vidcard-up-lbl">' + esc(m.uploadLbl || 'Sending video…') + '</div></div>'
            : (upState === 'failed'
              ? '<div class="vidcard-up"><div class="vidcard-up-lbl">Upload failed</div><div class="vidcard-fail-acts"><button type="button" class="rty" data-x="upretry" data-tid="' + id + '">Retry</button><button type="button" class="dsc" data-x="updiscard" data-tid="' + id + '">Remove</button></div></div>'
              : '<span class="vidcard-play" aria-label="Play video">' + ic('play', 26) + '</span>');
          inner += '<div class="vidcard" data-mid="' + id + '">' +
            '<div class="vidcard-stage"' + (!upState && vSrc ? ' data-x="playvid" data-src="' + esc(vSrc) + '" data-nm="' + esc(vn) + '"' : '') + '>' +
              stageInner +
              overlay +
            '</div>' +
          '</div>';
        }
        if (m.voice) inner += voiceHtml(m);
        if (m.game) inner += gameCard(m);
        if (m.ytShort) {
          const sh = m.ytShort;
          const shEnc = encodeURIComponent(JSON.stringify(sh));
          const durTxt = sh.isLive ? 'LIVE' : (sh.duration ? fmtD(sh.duration) : '');
          inner += '<div class="shcard" data-mid="' + id + '" data-x="shwatch" data-sh="' + esc(shEnc) + '">' +
            '<div class="shcard-med">' +
              (sh.thumb ? '<img src="' + esc(sh.thumb) + '" alt="" loading="lazy" decoding="async">' : '') +
              '<span class="shcard-badge' + (sh.isLive ? ' live' : '') + '">' + (sh.isLive ? '<i></i> LIVE' : (ic('shorts', 12) + ' Shorts')) + '</span>' +
              '<span class="shcard-play">' + ic('play', 22) + '</span>' +
              (durTxt ? '<span class="shcard-dur">' + esc(durTxt) + '</span>' : '') +
            '</div>' +
            '<div class="shcard-meta">' +
              '<div class="shcard-au">' + esc(sh.author || 'YouTube Shorts') + '</div>' +
              (sh.title ? '<div class="shcard-ttl">' + esc(sh.title) + '</div>' : '') +
              '<div class="shcard-acts">' +
                '<button type="button" class="pri" data-x="shwatch" data-sh="' + esc(shEnc) + '">Watch</button>' +
                '<button type="button" data-x="shopen" data-sh="' + esc(shEnc) + '">Shorts</button>' +
              '</div>' +
            '</div>' +
          '</div>';
        }
        if (m.poll && window.ATSmartInbox && window.ATSmartInbox.renderPollCard) inner += window.ATSmartInbox.renderPollCard(m, me());
        if (m.text && !m.video && !m.localVideo) {
          const FX = getFx();
          const fxMap = getFxMap();
          const fx = effectiveFx(m);
          const fxDef = fx ? fxMap[fx] : null;
          const isSealed = fx === 'vault' && !revealedFx.has(m.id);
          const fxCls = fxDef ? (' fx-bub fx-m-' + fxDef.motion + (isSealed ? ' fx-sealed' : ' fx-open')) : '';
          const fxAttr = fxDef ? (' data-fx="' + esc(fx) + '" style="--fx-bg:' + fxDef.bg + ';--fx-glow:' + fxDef.glow + '"') : '';
          const fxCur = fx === 'vault' ? '<span class="fx-curtain">' + (FX && FX.fxSvg ? FX.fxSvg('vault', 13, '#bae6fd') : '') + '<span>Tap to reveal</span></span>' : '';
          const fxFlt = fxDef && !isSealed ? fxFloatHtml(fx, m.id, m.text.length) : '';
          inner += '<div class="bub' + (BIG.test(m.text) && !fx ? (m.text.length <= 14 ? ' big' : ' eo') : '') + fxCls + '" data-mid="' + id + '"' + fxAttr + '>' + fxFlt + fxCur + '<span class="tx">' + rich(m.text) + '</span>' + (m.edited ? '<span class="ed">edited</span>' : '') + (m.expiresAt && window.ATSmartInbox ? '<span class="at-exp-tag" title="Disappearing message">⏳ ' + esc(window.ATSmartInbox.formatRemaining(m.expiresAt)) + '</span>' : '') + '</div>';
        }
        const rx = m.reactions ? Object.values(m.reactions) : [];
        if (rx.length) inner += '<div class="rx" data-x="rxs" data-id="' + id + '">' + Array.from(new Set(rx)).join('') + (rx.length > 1 ? ' ' + rx.length : '') + '</div>';
      }
      const sn = c.other.group && !mine && (pos === 'first' || pos === 'solo') && m.sender ? '<div style="font-size:12px;color:var(--mu);margin:0 0 2px 4px">' + esc(m.sender.title) + '</div>' : '';
      const a0 = !mine ? ((pos === 'last' || pos === 'solo') ? av(m.sender || c.other, 28) : '<span class="avs"></span>') : '';
      return '<div class="rw ' + (mine ? 'me' : 'ot') + ' ' + pos + (m.pending ? ' pnd' : '') + '" data-row="' + id + '">' + a0 + '<div class="stack">' + sn + inner + '</div></div>';
    }
    function msgContentSig(m) {
      const rx = m.reactions ? Object.entries(m.reactions).map(([k, v]) => k + v).join(',') : '';
      const g = m.game ? (m.game.status || '') + ':' + (m.game.winnerName || '') + ':' + (m.game.bet || 0) : '';
      const sn = m.sender ? (m.sender.title || '') + ':' + (m.sender.avatar || '') : '';
      const pl = m.poll ? JSON.stringify(m.poll) : '';
      return [m.deleted ? 1 : 0, m.pending ? 1 : 0, m.uploadState || '', m.uploadPct || 0, m.uploadLbl || '', m.edited || 0, m.text || '', effectiveFx(m), isQuickReactionMsg(m) ? 1 : 0, m.image || '', m.localImage || '', m.video || '', m.videoPoster || '', m.localPoster || '', m.voice || '', m.voiceDur || 0, m.transcript || '', m.expiresAt || 0, pl, m.sticker ? m.sticker.id : '', m.gif ? m.gif.id : '', m.ytShort ? m.ytShort.url : '', rx, g, sn].join('\u0001');
    }
    const rowNodes = new Map();
    const mkNode = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
    const tyRowHtml = () => '<div class="rw ot solo ty-row" data-k="ty">' + av(c.other, 28, c.other.online) + '<div class="stack"><div class="bub ty-bub"><div class="ty-dots" aria-label="typing"><i></i><i></i><i></i></div></div></div></div>';
    function patchRowPos(node, m, pos) {
      const mine = m.from === me();
      const cls = 'rw ' + (mine ? 'me' : 'ot') + ' ' + pos + (m.pending ? ' pnd' : '');
      if (node.className !== cls) node.className = cls;
      if (!mine) {
        const wantAv = (pos === 'last' || pos === 'solo');
        const first = node.firstElementChild;
        if (first && first.classList.contains('av') !== wantAv) {
          const tmp = mkNode(wantAv ? av(m.sender || c.other, 28) : '<span class="avs"></span>');
          if (tmp) node.replaceChild(tmp, first);
        }
      }
      if (c.other.group && !mine) {
        const st = node.querySelector('.stack');
        if (st) {
          const wantSn = (pos === 'first' || pos === 'solo') && !!m.sender;
          const oldSn = st.firstElementChild && st.firstElementChild.dataset && st.firstElementChild.dataset.sn === '1' ? st.firstElementChild : null;
          if (wantSn && !oldSn) {
            const snEl = document.createElement('div');
            snEl.dataset.sn = '1';
            snEl.style.cssText = 'font-size:12px;color:var(--mu);margin:0 0 2px 4px';
            snEl.textContent = m.sender.title;
            st.insertBefore(snEl, st.firstChild);
          } else if (!wantSn && oldSn) {
            oldSn.remove();
          }
        }
      }
    }
    function renderMsgs() {
      const list = c.msgs.concat(c.pend);
      const was = c.stick;
      if (!list.length) {
        const emptySig = 'empty|' + (c.other.title || '') + '|' + (c.other.avatar || '') + '|' + (c.typing ? 1 : 0);
        if (c._emptySig !== emptySig) {
          c._emptySig = emptySig;
          rowNodes.clear();
          box.innerHTML = '<div class="center" style="margin:auto">' + av(c.other, 88) + '<h2>' + esc(c.other.title) + '</h2><p>Say hi to start the conversation</p></div>'
            + (c.typing ? tyRowHtml() : '');
        }
        if (was) snapBottom();
        return;
      }
      if (c._emptySig) { c._emptySig = ''; box.innerHTML = ''; rowNodes.clear(); }

       let lastMine = null;
       let lastSeenMine = null;
       for (let i = list.length - 1; i >= 0; i--) {
         const m = list[i];
         if (m.from === me() && !m.deleted) {
           if (!lastMine) lastMine = m;
           if (m.seen && !lastSeenMine) { lastSeenMine = m; }
         }
       }
       if (!c.visibleLimit) c.visibleLimit = 300;
       const startIdx = Math.max(0, list.length - c.visibleLimit);
       const visibleList = list.slice(startIdx);
       const serverOlder = c.hasOlder ? Math.max(0, Number(c.serverOlderCount || 0)) : 0;
       const totalOlder = startIdx + serverOlder;
       const items = [];
       if (totalOlder > 0) {
         items.push({
           k: 'load_more_hdr',
           cs: 'lm_' + (c._loadingOlder ? 1 : 0),
           html: () => '<div class="load-more-wrap"><button type="button" class="load-more-btn" data-x="loadmoreolder"' + (c._loadingOlder ? ' disabled aria-busy="true"' : '') + ' aria-label="See more">' + (c._loadingOlder ? SEE_MORE_SPIN_SVG + '<span>Loading…</span>' : SEE_MORE_SVG + '<span>See more</span>') + '</button></div>'
         });
       }
       for (let i = 0; i < visibleList.length; i++) {
         const m = visibleList[i];
         const p = i > 0 ? visibleList[i - 1] : null;
         const n = i < visibleList.length - 1 ? visibleList[i + 1] : null;
         const sepB = !p || m.t - p.t > 900000 || dayLabel(m.t) !== dayLabel(p.t);
         const sepN = n && (n.t - m.t > 900000 || dayLabel(n.t) !== dayLabel(m.t));
         if (sepB) {
           const lbl = dayLabel(m.t) + ' ' + T(m.t);
           items.push({ k: 's_' + m.id, cs: lbl, html: () => '<div class="sep" data-k="s_' + esc(m.id) + '">' + lbl + '</div>' });
         }
         const gp = p && !sepB && p.from === m.from && m.t - p.t < 180000;
         const gn = n && !sepN && n.from === m.from && n.t - m.t < 180000;
         const pos = gp && gn ? 'mid' : gp ? 'last' : gn ? 'first' : 'solo';
         const key = 'r_' + m.id;
         items.push({ k: key, cs: msgContentSig(m), pos, m, html: () => rowHtml(m, pos) });
         if (!c.other.group) {
           if (m === lastSeenMine && m.seen) {
             const stS = 'seen:' + (c.other.avatar || '');
             items.push({ k: 'sts_' + m.id, cs: stS, isSts: true, html: () => '<div class="sts" data-k="sts">' + av(c.other, 14) + '</div>' });
           } else if (m === lastMine && !lastMine.seen) {
             const stS = (lastMine.delivered ? 'del' : 'sent');
             items.push({ k: 'sts_' + m.id, cs: stS, isSts: true, html: () => '<div class="sts" data-k="sts">' + (lastMine.delivered ? 'Delivered' : 'Sent') + '</div>' });
           }
         }
       }
      if (c.typing) {
        const tyS = (c.other.avatar || '') + ':' + (c.other.title || '') + ':' + (c.other.online ? 1 : 0);
        items.push({ k: 'ty', cs: tyS, html: tyRowHtml });
      }

      const activeKeys = new Set();
      let changed = false;
      let cursor = box.firstElementChild;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        activeKeys.add(it.k);
        let rec = rowNodes.get(it.k);
        if (!rec) {
          const node = mkNode(it.html());
          node.dataset.k = it.k;
          box.insertBefore(node, cursor || null);
          rec = { cs: it.cs, pos: it.pos, el: node };
          if (it.m && it.m.fx && it.m.fx !== 'vault' && !playedFx.has(it.m.id) && (it.m.pending || (Date.now() - (it.m.t || 0) < 12000))) {
            playedFx.add(it.m.id);
            const fxb = node.querySelector('.fx-bub');
            if (fxb) setTimeout(() => triggerTextFx(fxb, it.m.fx), 40);
          }
          rowNodes.set(it.k, rec);
          changed = true;
          cursor = node.nextElementSibling;
        } else if (rec.cs !== it.cs) {
          if (it.isSts) {
            rec.el.innerHTML = it.cs.startsWith('seen:') ? av(c.other, 14) : it.cs === 'del' ? 'Delivered' : 'Sent';
            rec.cs = it.cs;
            if (rec.el !== cursor) box.insertBefore(rec.el, cursor || null);
            changed = true;
            cursor = rec.el.nextElementSibling;
          } else if (it.m && rec.el.classList.contains('pnd') && !it.m.pending) {
            rec.el.classList.remove('pnd');
            rec.cs = it.cs;
            if (rec.pos !== it.pos) { patchRowPos(rec.el, it.m, it.pos); rec.pos = it.pos; }
            if (rec.el !== cursor) box.insertBefore(rec.el, cursor || null);
            changed = true;
            cursor = rec.el.nextElementSibling;
          } else if (activeVid && activeVid.id && it.m && String(it.m.id) === activeVid.id && rec.el.querySelector('.vidcard.playing')) {
            rec.cs = it.cs;
            if (rec.pos !== it.pos) { patchRowPos(rec.el, it.m, it.pos); rec.pos = it.pos; }
            if (rec.el !== cursor) box.insertBefore(rec.el, cursor || null);
            cursor = rec.el.nextElementSibling;
          } else {
            const node = mkNode(it.html());
            node.dataset.k = it.k;
            if (rec.el && rec.el.parentNode === box) {
              box.replaceChild(node, rec.el);
              if (cursor === rec.el) cursor = node;
            } else {
              box.insertBefore(node, cursor || null);
            }
            rec = { cs: it.cs, pos: it.pos, el: node };
            rowNodes.set(it.k, rec);
            changed = true;
            cursor = node.nextElementSibling;
          }
        } else {
          if (it.m && rec.pos !== it.pos) {
            patchRowPos(rec.el, it.m, it.pos);
            rec.pos = it.pos;
            changed = true;
          }
          if (rec.el !== cursor) {
            box.insertBefore(rec.el, cursor || null);
            changed = true;
          }
          cursor = rec.el.nextElementSibling;
        }
      }
      for (const [k, rec] of rowNodes.entries()) {
        if (!activeKeys.has(k)) {
          if (rec.el && rec.el.parentNode === box) box.removeChild(rec.el);
          rowNodes.delete(k);
          changed = true;
        }
      }
      if (was && changed) snapBottom();
      if (vEl && !box.contains(vEl)) {
        const nb = $$('.vc', box).find((x) => x.dataset.v === vEl.dataset.v);
        if (nb) {
          const oldBars = vEl.querySelectorAll('.vp b.on').length;
          const totalBars = Math.max(1, nb.querySelectorAll('.vp b').length);
          vEl = nb;
          vBtn(nb, !VA.paused);
          vPaint(nb, oldBars / totalBars, VA.paused ? null : VA.currentTime);
        } else vEl = null;
      }
    }
    c.apply = (p) => {
      if (p.error) { if (!c.gone) { c.gone = true; toast('User not found'); back(); } return; }
      const prevTyping = !!c.typing;
      const prevFx = c.fx || '';
      const prevEmoji = (c.theme && c.theme.emoji) || '';
      c.other = p.other; c.relation = p.relation; c.friends = p.friends; c.rev = p.rev;
      if (p.friends) {
        c.theme = p.theme; c.iBlocked = p.iBlocked; c.blockedMe = p.blockedMe; c.typing = !!p.typing;
        if (Array.isArray(p.pinned)) c.pinned = p.pinned;
        if (p.disappearMs !== undefined) c.disappearMs = Number(p.disappearMs) || 0;
      }
      const fxOrEmojiChanged = prevFx !== (c.fx || '') || prevEmoji !== ((c.theme && c.theme.emoji) || '');
      const pinSlot = q('.pin-slot');
      if (pinSlot && window.ATSmartInbox && window.ATSmartInbox.renderPinnedBanner) {
        pinSlot.innerHTML = window.ATSmartInbox.renderPinnedBanner(c.pinned || [], p.messages || c.msgs || []);
      }
      upHeader(); upState();
      if (p.messages) {
        const filterFn = window.ATSmartInbox && window.ATSmartInbox.filterActiveMessages;
        let incoming = filterFn ? filterFn(p.messages) : p.messages.slice();
        const clearedAt = Number(p.clearedAt || 0);
        const incomingIds = new Set(incoming.map((m) => m && m.id).filter(Boolean));
        const firstInT = incoming.length ? toTsClient(incoming[0].t) : Infinity;
        const keptOlder = (c.msgs || []).filter((m) => {
          if (!m) return false;
          if (m.id && incomingIds.has(m.id)) return false;
          const mt = toTsClient(m.t);
          return mt <= firstInT && (!clearedAt || mt > clearedAt);
        });
        if (keptOlder.length) {
          incoming = keptOlder.concat(incoming);
          incoming.sort((a, b) => toTsClient(a && a.t) - toTsClient(b && b.t));
        }
        c.msgs = incoming;
        if (p.olderCount !== undefined || p.hasOlder !== undefined) {
          const srvOlder = Math.max(0, Number(p.olderCount || 0) - keptOlder.length);
          c.serverOlderCount = srvOlder;
          c.hasOlder = srvOlder > 0 || (!!p.hasOlder && keptOlder.length === 0);
        }
        const wasFirstHydrate = !c._hydratedOnce;
        c.hydrated = true;
        c._hydratedOnce = true;
        // Upgrade matching pending row node in place so sending never blinks/recreates the bubble
        c.pend = c.pend.filter((x) => {
          if (!x.done || x.localVideo || x.localImage) return !x.done;
          const real = p.messages.find((m) => m.from === me() && !m.deleted && !m.replyTo && !m.image && !m.video && !m.voice && !m.sticker && !m.gif && m.text === x.text && m.t >= x.t - 10000 && !rowNodes.has('r_' + m.id));
          if (!real) return !p.messages.some((m) => m.from === me() && m.text === x.text && m.t >= x.t - 10000);
          const pRec = rowNodes.get('r_' + x.id);
          if (pRec && pRec.el) {
            rowNodes.delete('r_' + x.id);
            pRec.el.dataset.k = 'r_' + real.id;
            pRec.el.dataset.row = real.id;
            pRec.el.classList.remove('pnd');
            pRec.el.querySelectorAll('[data-mid]').forEach((dm) => { dm.dataset.mid = real.id; });
            pRec.cs = msgContentSig(real);
            rowNodes.set('r_' + real.id, pRec);
          }
          const sRec = rowNodes.get('s_' + x.id);
          if (sRec && sRec.el) {
            rowNodes.delete('s_' + x.id);
            sRec.el.dataset.k = 's_' + real.id;
            rowNodes.set('s_' + real.id, sRec);
          }
          return false;
        });
        if (wasFirstHydrate && incoming.length) { c.stick = true; c._userScrolled = false; }
        renderMsgs();
        if (wasFirstHydrate && incoming.length) pinBottomBurst(900);
        writeChatCache(c.u, p);
      } else if (prevTyping !== !!c.typing || fxOrEmojiChanged) {
        renderMsgs();
      } else if (c.friends === false && !c.shown) {
        c.shown = true; renderMsgs();
      }
    };

    // Paint cached messages immediately — zero wipe, zero spinner!
    upHeader();
    upState();
    renderMsgs();
    pinBottomBurst(900);

    // ----- composer -----
    const onInput = () => {
      const v = inp.value;
      const has = v.trim().length > 0;
      if (has !== lastHas) {
        lastHas = has;
        el.classList.toggle('has-text', has);
        q('.sendb').classList.toggle('hide', !has);
        const fxbBtn = q('.fxb'); if (fxbBtn) fxbBtn.classList.toggle('hide', !has && !c.fx);
        q('.likeb').classList.toggle('hide', has);
        $$('.xt', el).forEach((b) => b.classList.toggle('hide', has));
      }
      latestDraft = v;
      draftDirty = true;
      clearTimeout(draftT);
      draftT = setTimeout(flushDraft, 400);
      const now = Date.now();
      if (has && c.friends && !c.other.group && now - c.tTyping > 2200) { c.tTyping = now; api('/api/chat/typing', { to: c.u }).catch(() => {}); }
    };
    inp.addEventListener('input', onInput);
    inp.el.addEventListener('pointerdown', () => { kbPinned = true; userDismissedKb = false; if (c.panel) { c.panel = false; drawPanel(); } }, { passive: true });
    inp.addEventListener('focus', () => { kbPinned = true; userDismissedKb = false; if (c.panel) { c.panel = false; drawPanel(); } if (c.stick) snapBottom(); });
    inp.addEventListener('blur', () => {
      if (kbPinned && !userDismissedKb && !c._closed && !c.panel && !S.sheet && !document.hidden && (Date.now() - lastKeepBtnTs) < 180) {
        requestAnimationFrame(() => { if (kbPinned && !userDismissedKb && !c._closed && !c.panel && !S.sheet && document.activeElement !== inp.el) inp.focus(false); });
      } else if ((Date.now() - lastKeepBtnTs) >= 180) {
        kbPinned = false;
      }
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && kbPinned) { c.clearKbPin(true); return; }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); doSend(true); }
    });
    // User lowers keyboard on their own via header tap, back, panel, sheet, Escape, swipe-down, or OS hide button — never on send/receive or scrolling
    let bgTap = null, kbSwipeY = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.comp,.ctx,.panel')) { bgTap = null; return; }
      if (e.target.closest('.bar.chb')) { bgTap = null; if (!e.target.closest('button')) c.clearKbPin(true); return; }
      bgTap = { x: e.clientX, y: e.clientY, t: Date.now(), inMsg: !!e.target.closest('[data-mid],.vidcard,.shcard,.gcard,.rq,.rx,.vc,button,a,video,img') };
    }, { passive: true });
    el.addEventListener('pointerup', (e) => {
      if (!bgTap) return;
      const tap = bgTap; bgTap = null;
      if (tap.inMsg || (Date.now() - lastKeepBtnTs) < 240) return;
      const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
      if (moved < 8 && (Date.now() - tap.t) < 280 && kbPinned) {
        c.clearKbPin(true);
      }
    }, { passive: true });
    box.addEventListener('touchstart', (e) => {
      kbSwipeY = (e.touches && e.touches[0]) ? e.touches[0].clientY : 0;
    }, { passive: true });
    box.addEventListener('touchmove', (e) => {
      if (!kbSwipeY || !e.touches || !e.touches[0] || !kbPinned) return;
      if (e.touches[0].clientY - kbSwipeY > 60) { kbSwipeY = 0; c.clearKbPin(true); }
    }, { passive: true });
    inp.value = latestDraft;
    draftDirty = false;
    onInput();
    draftDirty = false;
    clearTimeout(draftT);
    async function loadOlder() {
      if (c._loadingOlder) return;
      const total = (c.msgs ? c.msgs.length : 0) + (c.pend ? c.pend.length : 0);
      const startIdx = Math.max(0, total - (c.visibleLimit || 300));
      if (startIdx >= 200) {
        c._loadingOlder = true;
        const prevH = box.scrollHeight;
        const prevTop = box.scrollTop;
        c.visibleLimit = Math.min(total, (c.visibleLimit || 300) + 200);
        renderMsgs();
        box.scrollTop = prevTop + (box.scrollHeight - prevH);
        requestAnimationFrame(() => { c._loadingOlder = false; });
        return;
      }
      if (!c.hasOlder) {
        if (startIdx > 0) {
          c._loadingOlder = true;
          const prevH = box.scrollHeight;
          const prevTop = box.scrollTop;
          c.visibleLimit = total;
          renderMsgs();
          box.scrollTop = prevTop + (box.scrollHeight - prevH);
          requestAnimationFrame(() => { c._loadingOlder = false; });
        }
        return;
      }
      c._loadingOlder = true;
      renderMsgs();
      try {
        const need = Math.max(200, 200 - startIdx);
        const existingIds = new Set((c.msgs || []).map((m) => m && m.id).filter(Boolean));
        let cursorMsg = c.msgs && c.msgs.length ? c.msgs[0] : null;
        let fetchedAll = [];
        let j = null;
        for (let hop = 0; hop < 3; hop++) {
          const qs = '?with=' + encodeURIComponent(c.u) +
            (cursorMsg ? '&before=' + encodeURIComponent(toTsClient(cursorMsg.t)) + '&beforeId=' + encodeURIComponent(cursorMsg.id || '') : '') +
            '&limit=' + encodeURIComponent(need);
          j = await api('/api/chat/older' + qs);
          const filterFn = window.ATSmartInbox && window.ATSmartInbox.filterActiveMessages;
          const batch = Array.isArray(j && j.messages) ? (filterFn ? filterFn(j.messages) : j.messages) : [];
          const fresh = batch.filter((m) => m && (!m.id || !existingIds.has(m.id)));
          if (fresh.length) {
            fetchedAll = fresh.concat(fetchedAll);
            break;
          }
          if (!j || !j.hasOlder || !batch.length) break;
          cursorMsg = batch[0];
        }
        const prevH = box.scrollHeight;
        const prevTop = box.scrollTop;
        if (fetchedAll.length) {
          c.msgs = fetchedAll.concat(c.msgs || []);
        }
        c.hasOlder = !!(j && j.hasOlder);
        c.serverOlderCount = Number((j && j.olderCount) || 0);
        const newTotal = (c.msgs ? c.msgs.length : 0) + (c.pend ? c.pend.length : 0);
        c.visibleLimit = Math.min(newTotal, (c.visibleLimit || 300) + 200);
        c._loadingOlder = false;
        renderMsgs();
        box.scrollTop = prevTop + (box.scrollHeight - prevH);
        return;
      } catch (err) {
        toast((err && err.message) || 'Could not load older messages');
      } finally {
        if (c._loadingOlder) {
          c._loadingOlder = false;
          renderMsgs();
        }
      }
    }
    const onUserScrollStart = () => {
      c._userScrolled = true;
      c._pinLockUntil = 0;
      clearPinTimers();
    };
    box.addEventListener('wheel', onUserScrollStart, { passive: true });
    box.addEventListener('touchstart', onUserScrollStart, { passive: true });
    box.addEventListener('pointerdown', onUserScrollStart, { passive: true });
    box.addEventListener('scroll', () => {
      const dist = box.scrollHeight - box.scrollTop - box.clientHeight;
      if (Date.now() < (c._pinLockUntil || 0) && !c._userScrolled) {
        c.stick = true;
        return;
      }
      c.stick = dist < 80;
    }, { passive: true });
    box.addEventListener('load', () => { if (c.stick) c.scrollBottom(); }, true);

    const showCtx = () => {
      const x = q('.ctx');
      if (c.editing) { x.querySelector('b').textContent = 'Editing message'; x.querySelector('span').textContent = c.editing.text; }
      else if (c.replyTo) { x.querySelector('b').textContent = 'Replying to ' + (c.replyTo.from === me() ? 'yourself' : c.other.group ? c.replyTo.from : c.other.title); x.querySelector('span').textContent = c.replyTo.preview; }
      x.classList.toggle('hide', !(c.editing || c.replyTo));
    };
    const stopReply = () => { c.replyTo = null; showCtx(); };
    const stopEdit = () => { if (c.editing) { const keepKb = kbPinned || document.activeElement === inp.el; c.editing = null; inp.value = ''; onInput(); keepFocusSync(keepKb); } showCtx(); };
    const startReply = (id) => { const m = c.msgs.find((x) => x.id === id); if (!m || m.deleted) return; c.editing = null; c.replyTo = { id: m.id, from: m.from, preview: plain(m) }; showCtx(); kbPinned = true; lastKbKeepTs = Date.now(); inp.focus(true); };
    const startEdit = (m) => { c.replyTo = null; c.editing = m; inp.value = m.text; onInput(); showCtx(); kbPinned = true; lastKbKeepTs = Date.now(); inp.focus(true); };

    async function sendText(text, forceKeepKb, isQuickReaction, oneShotFx) {
      const wasFocused = !!(forceKeepKb || (kbPinned && !userDismissedKb) || document.activeElement === inp.el);
      if (wasFocused) { kbPinned = true; userDismissedKb = false; lastKeepBtnTs = Date.now(); armKbGuard(1200); }
      const cid = (window.ATOffline && window.ATOffline.makeClientId) ? window.ATOffline.makeClientId('msg') : ('tmp' + Date.now());
      const isQR = !!(isQuickReaction || isQuickReactionText(text));
      const FX = getFx();
      const fxMap = getFxMap();
      const pickedFx = oneShotFx !== undefined ? oneShotFx : c.fx;
      const normFx = (!isQR && pickedFx && FX && FX.normalizeFxId) ? FX.normalizeFxId(pickedFx) : String(pickedFx || '').trim().toLowerCase();
      const fx = (!isQR && normFx && fxMap[normFx]) ? fxMap[normFx].id : '';
      if (c.fx) { c.fx = ''; updFxBtn(); }
      const tmp = { id: cid, from: me(), t: Date.now(), text, pending: true };
      const body = { to: c.u, text, clientMsgId: cid };
      if (isQR) { tmp.quickReaction = true; body.quickReaction = true; }
      else if (fx) { tmp.fx = fx; body.textEffect = fx; }
      if (c.replyTo) body.replyTo = c.replyTo.id;
      c.pend.push(tmp); stopReply(); c.stick = true; renderMsgs();
      keepFocusSync(wasFocused);
      if (typeof navigator !== 'undefined' && navigator.onLine === false && window.ATOffline && window.ATOffline.queueOutbox) {
        await window.ATOffline.queueOutbox({ clientMsgId: cid, threadId: c.u, endpoint: '/api/chat/send', payload: body });
        window.ATOffline.updateBanner();
        toast('Queued offline — will send automatically when online');
        return true;
      }
      try {
        await api('/api/chat/send', body); tmp.done = true; c.rev = ''; kick();
        if (wasFocused) keepFocusSync();
        setTimeout(() => { const prevL = c.pend.length; c.pend = c.pend.filter((y) => y !== tmp); if (c.pend.length !== prevL && S.stack.includes(c)) renderMsgs(); }, 8000);
      } catch (e) {
        if (window.ATOffline && window.ATOffline.queueOutbox && (!navigator.onLine || /fetch|network|failed/i.test(String(e && e.message)))) {
          await window.ATOffline.queueOutbox({ clientMsgId: cid, threadId: c.u, endpoint: '/api/chat/send', payload: body });
          window.ATOffline.updateBanner();
          toast('Saved offline — will auto-send when back online');
          return true;
        }
        c.pend = c.pend.filter((y) => y !== tmp); renderMsgs(); toast(e.message); return false;
      }
      return true;
    }
    async function doSend(forceKeepKb) {
      const wasFocused = !!(forceKeepKb || (kbPinned && !userDismissedKb) || document.activeElement === inp.el);
      const text = inp.value.trim(); if (!text) { keepFocusSync(wasFocused); return; }
      if (wasFocused) { kbPinned = true; userDismissedKb = false; lastKeepBtnTs = Date.now(); armKbGuard(1200); }
      if (c.editing) {
        const id = c.editing.id; stopEdit(); keepFocusSync(wasFocused);
        try { await api('/api/chat/edit', { with: c.u, id, text }); c.rev = ''; kick(); } catch (e) { toast(e.message); }
        return;
      }
      inp.value = ''; onInput(); keepFocusSync(wasFocused);
      if (!(await sendText(text, wasFocused))) { inp.value = text; onInput(); keepFocusSync(wasFocused); }
    }
    // Keep keyboard open when tapping send/like/Aa/cancel, WITHOUT blocking native file/camera/mic clicks on mobile!
    const compEl = q('.comp'), ctxEl = q('.ctx');
    const isKeepAct = (target) => target && target.closest && target.closest('[data-x="sendm"],[data-x="fxb"],[data-x="fxpick"],[data-x="like"],[data-x="aa"],[data-x="cancelctx"]');
    [compEl, ctxEl].forEach((bar) => {
      if (!bar) return;
      const keepEvt = (e) => {
        const inBox = e.target && e.target.closest && e.target.closest('.inw') && e.target !== inp.el && !e.target.closest('[data-x]');
        if ((kbPinned || document.activeElement === inp.el) && (isKeepAct(e.target) || inBox)) {
          e.preventDefault();
          lastKbKeepTs = Date.now();
          lastKeepBtnTs = Date.now();
        }
      };
      bar.addEventListener('pointerdown', keepEvt);
      bar.addEventListener('mousedown', keepEvt);
      let tHold = null;
      bar.addEventListener('touchstart', (e) => {
        const btn = isKeepAct(e.target);
        if (btn && (kbPinned || document.activeElement === inp.el) && e.touches && e.touches[0]) {
          e.preventDefault();
          lastKbKeepTs = Date.now();
          lastKeepBtnTs = Date.now();
          tHold = { btn, act: btn.dataset.x, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
        } else { tHold = null; }
      }, { passive: false });
      bar.addEventListener('touchmove', (e) => {
        if (!tHold || !e.touches || !e.touches[0]) return;
        if (Math.abs(e.touches[0].clientX - tHold.x) > 12 || Math.abs(e.touches[0].clientY - tHold.y) > 12) tHold.moved = true;
      }, { passive: true });
      bar.addEventListener('touchend', () => {
        if (!tHold) return;
        const hold = tHold; tHold = null;
        if (hold.moved) return;
        S.sup = Date.now();
        if (hold.act === 'sendm') doSend(true);
        else if (hold.act === 'like') sendText(c.theme.emoji, true, true);
        else if (hold.act === 'cancelctx') { stopReply(); stopEdit(); keepFocusSync(true); }
        else if (hold.act === 'aa') openStyles();
      });
    });

    async function sendMedia(extra, silentErr) {
      const body = Object.assign({ to: c.u }, extra); if (c.replyTo) body.replyTo = c.replyTo.id;
      try { const r = await api('/api/chat/send', body); stopReply(); c.stick = true; c.rev = ''; kick(); return r || true; }
      catch (e) { if (silentErr) throw e; toast(e.message); return false; }
    }
    function setUploadProgress(show, label, pct) {
      const wrap = q('.upprog'), lbl = q('.upprog-lbl'), bar = q('.upprog-bar');
      if (!wrap) return;
      wrap.classList.toggle('hide', !show);
      if (lbl && label != null) lbl.textContent = label;
      if (bar && pct != null) bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    }
    function uploadChatFile(file, kind, purpose, onProg) {
      return new Promise((resolve, reject) => {
        if (!file) return reject(new Error('No file selected'));
        if (file.size > MAX_MEDIA_BYTES) return reject(new Error('Max file size is 5000 MB'));
        if (activeUploadXhr && !onProg && purpose === 'bg') { try { activeUploadXhr.abort(); } catch (e) {} }
        const xhr = new XMLHttpRequest();
        xhr.timeout = 0;
        xhr.withCredentials = true;
        if (!onProg) activeUploadXhr = xhr;
        const tStart = Date.now();
        const defName = kind === 'audio' ? 'voice.webm' : (kind === 'video' ? 'video.mp4' : 'photo.jpg');
        const fname = (file.name && String(file.name).trim()) || defName;
        const labelBase = (purpose === 'bg' ? 'Wallpaper: ' : (kind === 'video' ? 'Video: ' : (kind === 'audio' ? 'Voice message' : 'Photo: '))) + (kind === 'audio' ? '' : fname);
        if (!onProg) setUploadProgress(true, labelBase + ' · 0%', 2);
        else onProg(2, 'Sending 0%…', xhr);
        xhr.open('POST', '/api/chat/upload', true);
        let sendMime = String(file.type || '').split(';')[0].trim().toLowerCase();
        if (kind === 'audio' && (!sendMime || sendMime === 'video/webm')) sendMime = 'audio/webm';
        if (!sendMime || sendMime === 'application/octet-stream' || sendMime === 'image/*' || sendMime === 'video/*') {
          const ext = (fname.match(/\.([a-z0-9]{2,5})$/i) || [])[1];
          const elc = ext ? ext.toLowerCase() : '';
          const mMap = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', bmp:'image/bmp', avif:'image/avif', heic:'image/heic', heif:'image/heif', mp4:'video/mp4', m4v:'video/mp4', mov:'video/quicktime', webm: kind === 'audio' ? 'audio/webm' : 'video/webm', mkv:'video/x-matroska', '3gp':'video/3gpp', '3g2':'video/3gpp2', avi:'video/x-msvideo', mpeg:'video/mpeg', mpg:'video/mpeg', ogv:'video/ogg', ogg:'audio/ogg', m4a:'audio/mp4', aac:'audio/aac', mp3:'audio/mpeg', wav:'audio/wav' };
          sendMime = mMap[elc] || (kind === 'video' ? 'video/mp4' : (kind === 'audio' ? 'audio/webm' : 'image/jpeg'));
        }
        xhr.setRequestHeader('Content-Type', sendMime);
        xhr.setRequestHeader('x-chat-to', encodeURIComponent(c.u));
        xhr.setRequestHeader('x-file-name', encodeURIComponent(fname));
        if (purpose) xhr.setRequestHeader('x-chat-purpose', purpose);
        xhr.upload.onprogress = (ev) => {
          const secs = Math.max(0.2, (Date.now() - tStart) / 1000);
          const spd = ev.loaded > 0 ? fmtMB(ev.loaded / secs) + '/s' : '';
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.round((ev.loaded / ev.total) * 100);
            const txt = pct + '%' + (spd ? ' · ' + spd : '');
            if (onProg) onProg(pct, txt, xhr);
            else setUploadProgress(true, labelBase + ' · ' + pct + '% (' + fmtMB(ev.loaded) + ' / ' + fmtMB(ev.total) + (spd ? ' · ' + spd : '') + ')', pct);
          } else {
            const txt = fmtMB(ev.loaded) + (spd ? ' · ' + spd : '');
            if (onProg) onProg(35, txt, xhr);
            else setUploadProgress(true, labelBase + ' · ' + txt, 35);
          }
        };
        xhr.onload = () => {
          if (activeUploadXhr === xhr) activeUploadXhr = null;
          if (!onProg) setUploadProgress(false, '', 0);
          let j = {};
          try { j = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
          if (xhr.status >= 200 && xhr.status < 300 && j.url) resolve(j);
          else reject(new Error(j.error || 'Upload failed (' + xhr.status + ')'));
        };
        xhr.onerror = () => { if (activeUploadXhr === xhr) activeUploadXhr = null; if (!onProg) setUploadProgress(false, '', 0); reject(new Error('Network error during upload')); };
        xhr.onabort = () => { if (activeUploadXhr === xhr) activeUploadXhr = null; if (!onProg) setUploadProgress(false, '', 0); reject(new Error('Upload cancelled')); };
        xhr.send(file);
      });
    }

    // Extract video metadata & crisp poster thumbnail frame
    function captureVideoInfo(file) {
      return new Promise((resolve) => {
        const info = { dur: 0, width: 0, height: 0, poster: '' };
        if (!file) return resolve(info);
        const url = URL.createObjectURL(file);
        const v = document.createElement('video');
        let done = false, triedSeek = false;
        const grabFrame = () => {
          if (info.poster) return true;
          try {
            const vw = v.videoWidth || 0, vh = v.videoHeight || 0;
            if (!vw || !vh) return false;
            const maxW = 540;
            const scale = Math.min(1, maxW / Math.max(vw, vh));
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(vw * scale));
            cv.height = Math.max(1, Math.round(vh * scale));
            const ctx = cv.getContext('2d');
            ctx.drawImage(v, 0, 0, cv.width, cv.height);
            const data = cv.toDataURL('image/jpeg', 0.78);
            if (data && data.length < 900 * 1024) { info.poster = data; return true; }
          } catch (e) {}
          return false;
        };
        const fin = () => {
          if (done) return;
          if (!info.poster) grabFrame();
          done = true;
          clearTimeout(timer);
          try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
          try { URL.revokeObjectURL(url); } catch (e) {}
          resolve(info);
        };
        const timer = setTimeout(fin, 5500);
        v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto';
        v.onerror = fin;
        v.onloadedmetadata = () => {
          info.dur = Number.isFinite(v.duration) ? Math.round(v.duration) : 0;
          info.width = v.videoWidth || 0;
          info.height = v.videoHeight || 0;
          if (!triedSeek) {
            triedSeek = true;
            try {
              const target = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(0.4, Math.max(0.05, v.duration * 0.1)) : 0.05;
              v.currentTime = target;
            } catch (e) {}
          }
        };
        v.onloadeddata = () => {
          if (!info.width && v.videoWidth) { info.width = v.videoWidth; info.height = v.videoHeight; }
          if (!info.poster && (!triedSeek || v.currentTime < 0.02)) {
            grabFrame();
            if (!triedSeek) fin();
          }
        };
        v.onseeked = () => { grabFrame(); fin(); };
        v.src = url;
        try { v.load(); } catch (e) {}
      });
    }

    const pendingUploads = new Map();
    function patchUpDom(tid, tmp, pct, lbl) {
      tmp.uploadPct = pct; tmp.uploadLbl = lbl;
      const wrap = box.querySelector('[data-upwrap="' + tid + '"]');
      if (wrap) {
        const ring = wrap.querySelector('.vidcard-ring');
        const rbtn = wrap.querySelector('.vidcard-ring-in');
        const lEl = wrap.querySelector('.vidcard-up-lbl');
        if (ring) ring.style.setProperty('--p', pct);
        if (rbtn) rbtn.textContent = pct > 0 ? pct + '%' : '×';
        if (lEl) lEl.textContent = lbl;
      }
    }
    function classifyKeyboardMedia(mimeOrUrl, nameHint) {
      const m = String(mimeOrUrl || '').toLowerCase();
      const nm = String(nameHint || '').toLowerCase();
      if (m === 'image/gif' || /\.gif(?:$|[?#])/i.test(m) || /\.gif$/i.test(nm)) return 'gif';
      if (/(?:^|\.)(?:media\d*\.giphy\.com|i\.giphy\.com|media\.tenor\.com|media\d*\.tenor\.com|c\.tenor\.com)/i.test(m)) {
        if (/sticker|emojikitchen/i.test(m) || /sticker/i.test(nm)) return 'sticker';
        return 'gif';
      }
      if (m === 'image/webp' || /\.webp(?:$|[?#])/i.test(m) || /\.webp$/i.test(nm) || /emojikitchen|stickers\.giphy\.com|sticker/i.test(m) || /sticker/i.test(nm)) {
        return 'sticker';
      }
      return 'photo';
    }
    function fileToDataUrl(blob) {
      return new Promise((resolve, reject) => {
        try {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.onerror = () => reject(new Error('Could not read image'));
          r.readAsDataURL(blob);
        } catch (e) { reject(e); }
      });
    }
    function dataUrlToFile(dataUrl, fallbackName) {
      const m = /^data:(image\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || '').trim());
      if (!m) return null;
      const mime = m[1].toLowerCase();
      const bin = atob(m[2].replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const extMap = { 'image/gif': 'gif', 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/avif': 'avif', 'image/bmp': 'bmp' };
      const ext = extMap[mime] || 'png';
      return new File([bytes], (fallbackName || 'keyboard_media') + '.' + ext, { type: mime });
    }
    async function sendPhotoNow(file, opts) {
      const opt = opts && typeof opts === 'object' ? opts : {};
      const mediaKind = opt.mediaKind || (opt.fromKeyboard ? classifyKeyboardMedia(file.type || file.name, file.name) : 'photo');
      const tid = 'tmpi' + Date.now() + Math.random().toString(36).slice(2, 5);
      let prevUrl = '';
      try { prevUrl = URL.createObjectURL(file); } catch (e) {}
      const tmp = {
        id: tid, from: me(), t: Date.now(), pending: true, localImage: prevUrl,
        uploadState: 'uploading', uploadPct: 2, uploadLbl: mediaKind === 'gif' ? 'Sending GIF…' : (mediaKind === 'sticker' ? 'Sending sticker…' : 'Preparing…'),
      };
      pendingUploads.set(tid, { kind: 'photo', file, opts: opt, prevUrl, tmp, xhr: null });
      c.pend.push(tmp); c.stick = true; renderMsgs();
      const rawImg = /^image\/(gif|webp|heic|heif|avif|bmp)$/i.test(file.type || '') ||
        /\.(gif|webp|heic|heif|avif|bmp)$/i.test(file.name || '') ||
        mediaKind === 'gif' ||
        mediaKind === 'sticker' ||
        (!!opt.fromKeyboard && /^image\/png$/i.test(file.type || '') && file.size <= 4 * 1024 * 1024);
      const cleanLocal = () => {
        pendingUploads.delete(tid);
        c.pend = c.pend.filter((y) => y !== tmp);
        if (prevUrl) { try { URL.revokeObjectURL(prevUrl); } catch (e) {} prevUrl = ''; }
        renderMsgs();
      };
      try {
        let upFile = file;
        if (!rawImg && file.size > 350 * 1024) {
          try {
            const blob = await fitBlob(file, { max: 1600, q: 0.86 });
            upFile = new File([blob], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
          } catch (_) { upFile = file; }
        }
        const buildPayload = (u) => {
          if (mediaKind === 'gif') return { gifUrl: u, gifName: opt.displayName || file.name || 'GIF' };
          if (mediaKind === 'sticker') return { stickerUrl: u, stickerName: opt.displayName || file.name || 'Sticker' };
          return { image: u };
        };
        let sent = false;
        try {
          const up = await uploadChatFile(upFile, 'image', null, (pct, lbl, xhr) => {
            const ent = pendingUploads.get(tid); if (ent) ent.xhr = xhr;
            patchUpDom(tid, tmp, pct, lbl);
          });
          patchUpDom(tid, tmp, 100, 'Sending…');
          await sendMedia(buildPayload(up.url), true);
          sent = true;
        } catch (upErr) {
          if (upErr && upErr.message === 'Upload cancelled') throw upErr;
          if (file.size <= 10 * 1024 * 1024) {
            try {
              const dataUrl = rawImg ? await fileToDataUrl(upFile) : await fit(file, { max: 1440, q: 0.82 });
              patchUpDom(tid, tmp, 90, 'Sending…');
              await sendMedia(buildPayload(dataUrl), true);
              sent = true;
            } catch (_) { throw upErr; }
          } else {
            throw upErr;
          }
        }
        if (!sent) throw new Error('Failed to send image');
        cleanLocal();
      } catch (er) {
        if (er && er.message === 'Upload cancelled') { cleanLocal(); return; }
        tmp.uploadState = 'failed';
        tmp.uploadLbl = (er && er.message) || 'Upload failed';
        renderMsgs();
        toast(tmp.uploadLbl);
      }
    }
    async function sendKeyboardMediaUrl(entry) {
      const url = entry && entry.url ? String(entry.url).trim() : '';
      const name = entry && entry.name ? String(entry.name).trim() : '';
      if (!url) return;
      if (/^data:image\//i.test(url)) {
        const f = dataUrlToFile(url, name || 'keyboard');
        if (f) {
          const mk = classifyKeyboardMedia(f.type, name);
          return sendPhotoNow(f, { fromKeyboard: true, mediaKind: mk, displayName: name || (mk === 'gif' ? 'GIF' : 'Sticker') });
        }
      }
      if (/^(?:blob:|content:\/\/)/i.test(url)) {
        try {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error('Could not read inserted media');
          const blob = await resp.blob();
          const mime = String(blob.type || 'image/webp').split(';')[0].trim().toLowerCase();
          const mk = classifyKeyboardMedia(mime, name);
          const ext = mime === 'image/gif' ? 'gif' : mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp';
          const f = new File([blob], (name || 'keyboard_media') + '.' + ext, { type: mime.startsWith('image/') ? mime : 'image/webp' });
          return sendPhotoNow(f, { fromKeyboard: true, mediaKind: mk, displayName: name || (mk === 'gif' ? 'GIF' : 'Sticker') });
        } catch (e) {
          toast('Could not read inserted sticker or GIF');
          return;
        }
      }
      if (!/^https:\/\//i.test(url)) {
        if (/^http:\/\//i.test(url)) toast('Only secure HTTPS GIF or sticker links can be sent');
        return;
      }
      const mediaKind = classifyKeyboardMedia(url, name);
      const tid = 'tmpu' + Date.now() + Math.random().toString(36).slice(2, 5);
      const tmp = {
        id: tid, from: me(), t: Date.now(), pending: true, localImage: url,
        uploadState: 'uploading', uploadPct: 35, uploadLbl: mediaKind === 'sticker' ? 'Sending sticker…' : 'Sending GIF…',
      };
      pendingUploads.set(tid, { kind: 'url', url, tmp, xhr: null });
      c.pend.push(tmp); c.stick = true; renderMsgs();
      const removePending = () => {
        pendingUploads.delete(tid);
        c.pend = c.pend.filter((y) => y !== tmp);
        renderMsgs();
      };
      try {
        const body = mediaKind === 'sticker'
          ? { stickerUrl: url, stickerName: name || 'Sticker' }
          : (mediaKind === 'gif' ? { gifUrl: url, gifName: name || 'GIF' } : { keyboardImageUrl: url });
        await sendMedia(body, true);
        removePending();
      } catch (srvErr) {
        try {
          const r = await fetch(url, { mode: 'cors' });
          if (!r.ok) throw srvErr;
          const blob = await r.blob();
          const mime = String(blob.type || '').split(';')[0].trim().toLowerCase();
          if (!mime.startsWith('image/')) throw srvErr;
          const ext = mime === 'image/gif' ? 'gif' : mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
          const f = new File([blob], (name || 'keyboard_gif') + '.' + ext, { type: mime });
          removePending();
          await sendPhotoNow(f, { fromKeyboard: true, mediaKind, displayName: name || (mediaKind === 'gif' ? 'GIF' : 'Sticker') });
        } catch (_) {
          removePending();
          toast((srvErr && srvErr.message) || 'Could not send GIF or sticker');
        }
      }
    }
    keyboardMediaHandler = (payload) => {
      if (!c.friends) return toast('Connect first to send GIFs or stickers');
      if (c.iBlocked || c.blockedMe) return toast("You can't message this person");
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return toast('You are offline — connect to send GIFs or stickers');
      }
      const wasFocused = kbPinned || document.activeElement === inp.el;
      const files = (payload && Array.isArray(payload.files)) ? payload.files : [];
      const urls = (payload && Array.isArray(payload.urls)) ? payload.urls : [];
      files.slice(0, 4).forEach((f) => {
        const isVid = /^video\//i.test(f.type || '') || /\.(mp4|m4v|mov|webm|mkv|3gp|3g2|avi|mpeg|mpg|ogv)$/i.test(f.name || '');
        if (isVid) openVideoPreviewSheet(f);
        else {
          const mk = classifyKeyboardMedia(f.type || f.name, f.name);
          sendPhotoNow(f, { fromKeyboard: true, mediaKind: mk, displayName: f.name || (mk === 'gif' ? 'GIF' : 'Sticker') });
        }
      });
      if (!files.length) {
        urls.slice(0, 3).forEach((u) => sendKeyboardMediaUrl(u));
      }
      if (wasFocused) keepFocusSync(true);
    };

    async function sendVideoNow(file, meta, metaPromise) {
      const tid = 'tmpv' + Date.now() + Math.random().toString(36).slice(2, 5);
      const curMeta = Object.assign({ dur: 0, width: 0, height: 0, poster: '' }, meta || {});
      const tmp = {
        id: tid, from: me(), t: Date.now(), pending: true, localVideo: true,
        videoName: file.name || 'Video', videoSize: file.size || 0,
        videoDur: curMeta.dur || 0,
        localPoster: curMeta.poster || '',
        uploadState: 'uploading', uploadPct: 2, uploadLbl: 'Preparing…',
      };
      pendingUploads.set(tid, { kind: 'video', file, meta: curMeta, tmp, xhr: null });
      c.pend.push(tmp); c.stick = true; renderMsgs();
      if (metaPromise && typeof metaPromise.then === 'function') {
        metaPromise.then((m) => {
          if (!m) return;
          if (m.dur && !curMeta.dur) { curMeta.dur = m.dur; tmp.videoDur = m.dur; }
          if (m.width && m.height && !curMeta.width) { curMeta.width = m.width; curMeta.height = m.height; }
          if (m.poster && !curMeta.poster) { curMeta.poster = m.poster; tmp.localPoster = m.poster; if (pendingUploads.has(tid)) renderMsgs(); }
        }).catch(() => {});
      }
      try {
        const up = await uploadChatFile(file, 'video', null, (pct, lbl, xhr) => {
          const ent = pendingUploads.get(tid); if (ent) ent.xhr = xhr;
          patchUpDom(tid, tmp, pct, lbl);
        });
        if (metaPromise && !curMeta.poster) {
          try { await Promise.race([metaPromise, new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
        }
        patchUpDom(tid, tmp, 100, 'Sending…');
        const payload = {
          video: up.url, videoName: up.name || file.name, videoSize: up.size || file.size,
          videoMime: up.mime || file.type,
        };
        if (curMeta.dur) payload.videoDur = curMeta.dur;
        if (curMeta.width && curMeta.height) { payload.videoWidth = curMeta.width; payload.videoHeight = curMeta.height; }
        if (curMeta.poster) payload.videoPoster = curMeta.poster;
        await sendMedia(payload, true);
        pendingUploads.delete(tid);
        c.pend = c.pend.filter((y) => y !== tmp);
        renderMsgs();
      } catch (er) {
        if (er && er.message === 'Upload cancelled') {
          pendingUploads.delete(tid);
          c.pend = c.pend.filter((y) => y !== tmp);
          renderMsgs();
          return;
        }
        tmp.uploadState = 'failed';
        tmp.uploadLbl = (er && er.message) || 'Upload failed';
        renderMsgs();
        toast(tmp.uploadLbl);
      }
    }

    function openVideoPreviewSheet(file) {
      const url = URL.createObjectURL(file);
      let meta = { dur: 0, width: 0, height: 0, poster: '' };
      let closed = false;
      let prevTok = 0;
      const cleanupPrev = () => {
        if (closed) return; closed = true;
        const v = activePrevVid || (S.sheet && S.sheet.querySelector('video'));
        if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
        if (activePrevVid === v) activePrevVid = null;
        if (prevTok) { CAF.release('upload-preview', prevTok, { reason: 'close', cleanup: false }); prevTok = 0; }
        try { URL.revokeObjectURL(url); } catch (e) {}
      };
      const metaP = captureVideoInfo(file).then((m) => {
        meta = m || meta;
        const mEl = S.sheet && S.sheet.querySelector('.vidprev-meta');
        if (mEl) mEl.textContent = (meta.dur ? fmtD(meta.dur) + ' · ' : '') + fmtMB(file.size || 0);
        return meta;
      });
      sheet(
        '<div class="vidprev-head">' +
          '<div><b>Send video</b><div class="vidprev-meta">' + esc(fmtMB(file.size || 0)) + '</div></div>' +
          '<button type="button" class="ib" data-x="vcancel" aria-label="Cancel" style="color:#fff">' + ic('close', 18) + '</button>' +
        '</div>' +
        '<div class="vidprev-box"><video playsinline webkit-playsinline controls preload="metadata" src="' + esc(url) + '"></video></div>' +
        '<div class="vidprev-row">' +
          '<button type="button" class="vidprev-send" data-x="vsend">' + ic('send', 16) + ' Send video</button>' +
        '</div>',
        'vidprev-sheet',
        {
          vcancel: () => { cleanupPrev(); closeSheet(); },
          vsend: async () => {
            cleanupPrev(); closeSheet();
            sendVideoNow(file, meta, metaP);
          },
        }
      );
      if (S.sheet) S.sheet._onClose = cleanupPrev;
      const pv = S.sheet && S.sheet.querySelector('video');
      activePrevVid = pv || null;
      if (pv) {
        pv.addEventListener('play', () => {
          const req = CAF.requestFocus({ owner: 'upload-preview', sourceId: url, streamKey: url, kind: 'video', backgroundAllowed: false, force: true });
          prevTok = req.token;
        });
        pv.addEventListener('playing', () => {
          if (prevTok) CAF.markPlaying('upload-preview', prevTok, { onStalePause: () => { try { pv.pause(); } catch (e) {} } });
        });
        pv.addEventListener('pause', () => {
          if (prevTok && !closed && !pv.ended) CAF.markPaused('upload-preview', prevTok, { reason: 'pause' });
        });
        pv.addEventListener('ended', () => {
          if (prevTok) { CAF.release('upload-preview', prevTok, { reason: 'ended', cleanup: false }); prevTok = 0; }
        });
        pv.addEventListener('error', () => {
          if (prevTok) { CAF.fail('upload-preview', prevTok, { reason: 'media-error' }); prevTok = 0; }
        });
      }
    }

    async function handleChatFile(f) {
      if (!f) return;
      if (f.size > MAX_MEDIA_BYTES) return toast('File exceeds 5000 MB max limit');
      const isVid = /^video\//i.test(f.type || '') || /\.(mp4|m4v|mov|webm|mkv|3gp|3g2|avi|mpeg|mpg|ogv)$/i.test(f.name || '');
      try {
        if (isVid) {
          openVideoPreviewSheet(f);
        } else {
          sendPhotoNow(f);
        }
      } catch (er) {
        if (er && er.message !== 'Upload cancelled') toast(er.message);
      }
    }
    ['.fil', '.fil-vid', '.fil-cam-pic', '.fil-cam-vid'].forEach((sel) => {
      const inpF = q(sel);
      if (inpF) inpF.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) handleChatFile(f); });
    });

    function openCameraPicker() {
      sheet(
        '<h3 style="margin:0 4px 10px">Camera & Video</h3>' +
        '<div class="cam-opt-list">' +
          '<button type="button" class="cam-opt" data-x="cvid">' + ic('video', 22) + '<div>Record video<small>Shoot a video directly with camera</small></div></button>' +
          '<button type="button" class="cam-opt" data-x="cpic">' + ic('camera', 22) + '<div>Take photo<small>Capture a photo directly</small></div></button>' +
          '<button type="button" class="cam-opt" data-x="gvid">' + ic('film', 22) + '<div>Choose video from gallery<small>Preview & send up to 5000 MB</small></div></button>' +
        '</div>',
        '',
        {
          cvid: () => { closeSheet(); c.clearKbPin(false); const x = q('.fil-cam-vid'); if (x) { try { x.value = ''; } catch (_) {} x.click(); } },
          cpic: () => { closeSheet(); c.clearKbPin(false); const x = q('.fil-cam-pic'); if (x) { try { x.value = ''; } catch (_) {} x.click(); } },
          gvid: () => { closeSheet(); c.clearKbPin(false); const x = q('.fil-vid'); if (x) { try { x.value = ''; } catch (_) {} x.click(); } },
        }
      );
    }

    // ----- FB Messenger voice recording (live waveform + pause/resume + preview + streaming upload) -----
    function pickVoiceMime() {
      if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
      const isApple = /iPad|iPhone|iPod|Safari/i.test(navigator.userAgent || '') && !/Chrome|CriOS|Android/i.test(navigator.userAgent || '');
      const list = isApple
        ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg']
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac'];
      return list.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
    }
    function samplePeaks(raw, count) {
      if (!raw.length) return DEFAULT_PEAKS.slice(0, count);
      const out = [];
      for (let i = 0; i < count; i++) {
        const s = Math.floor((i / count) * raw.length);
        const e = Math.max(s + 1, Math.floor(((i + 1) / count) * raw.length));
        let sum = 0;
        for (let j = s; j < e && j < raw.length; j++) sum += raw[j];
        out.push(Math.max(14, Math.min(98, Math.round(sum / (e - s)))));
      }
      return out;
    }
    async function sendVoiceBlob(blob, dur, peaks) {
      const ext = /mp4|m4a/i.test(blob.type) ? 'm4a' : (/ogg|opus/i.test(blob.type) ? 'ogg' : (/aac/i.test(blob.type) ? 'aac' : 'webm'));
      const mimeClean = (blob.type || 'audio/webm').split(';')[0];
      const file = new File([blob], 'voice.' + ext, { type: mimeClean });
      const tid = 'tmpa' + Date.now();
      const tmp = { id: tid, from: me(), t: Date.now(), pending: true, voice: '', voiceDur: dur, voicePeaks: peaks };
      c.pend.push(tmp); c.stick = true; renderMsgs();
      try {
        let voiceUrl = '';
        try {
          const up = await uploadChatFile(file, 'audio', null, () => {});
          voiceUrl = up.url;
        } catch (upErr) {
          // Fallback to base64 DataURL only for smaller clips
          if (blob.size > 9 * 1024 * 1024) throw upErr;
          voiceUrl = await new Promise((res, rej) => {
            const fr = new FileReader();
            fr.onload = () => res(fr.result);
            fr.onerror = () => rej(new Error('Failed to encode voice message'));
            fr.readAsDataURL(blob);
          });
        }
        const ok = await sendMedia({ voice: voiceUrl, voiceDur: dur, voiceMime: mimeClean, voicePeaks: peaks });
        if (!ok) throw new Error('Could not send voice message');
        c.pend = c.pend.filter((y) => y !== tmp); renderMsgs();
      } catch (e) {
        c.pend = c.pend.filter((y) => y !== tmp); renderMsgs();
        toast((e && e.message) || 'Voice upload failed');
      }
    }
    async function startRec() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('Microphone requires HTTPS or a supported browser');
      if (!window.MediaRecorder) return toast('Voice recording is not supported on this browser');
      if (c.rec) return;
      const recReq = CAF.requestFocus({ owner: 'recording', sourceId: 'mic-' + c.u, streamKey: 'mic', kind: 'record', backgroundAllowed: false, force: true });
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const mt = pickVoiceMime();
        const rec = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 64000 } : undefined);
        const chunks = [];
        const rawPeaks = [];
        let audioCtx = null, analyser = null, freqData = null, prevAudio = null, prevUrl = '', prevTok = 0;
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            audioCtx = new AC();
            const src = audioCtx.createMediaStreamSource(stream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64;
            src.connect(analyser);
            freqData = new Uint8Array(analyser.frequencyBinCount);
          }
        } catch (e) { audioCtx = null; analyser = null; }

        const recBar = q('.recbar'), compBar = q('.comp'), waveEl = q('.rec-wave'), rtEl = q('.recbar .rt'), prevBtn = q('.rec-prev'), pauseBtn = q('.rec-pause');
        const waveBars = waveEl ? Array.from(waveEl.querySelectorAll('i')) : [];
        const r = {
          rec, stream, chunks, paused: false, cancel: false, sendOnStop: false,
          elapsedMs: 0, segStart: Date.now(), iv: null, raf: null,
          stopPreview: (skipFocus) => {
            if (prevAudio) { try { prevAudio.pause(); } catch (e) {} prevAudio = null; }
            if (prevBtn) prevBtn.innerHTML = ic('play', 14);
            const pt = prevTok;
            prevTok = 0;
            if (!skipFocus && pt) CAF.release('rec-preview', pt, { reason: 'stop', cleanup: false });
          },
          cleanup: (discard) => {
            r.cancel = !!discard;
            clearInterval(r.iv);
            if (r.raf) cancelAnimationFrame(r.raf);
            r.stopPreview();
            if (prevUrl) { try { URL.revokeObjectURL(prevUrl); } catch (e) {} prevUrl = ''; }
            try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
            try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
            if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
            if (recBar) { recBar.classList.add('hide'); recBar.classList.remove('paused'); }
            if (compBar) compBar.classList.remove('hide');
            if (prevBtn) prevBtn.classList.add('hide');
            if (pauseBtn) pauseBtn.innerHTML = ic('pause', 18);
            if (c.rec === r) c.rec = null;
            CAF.release('recording', recReq.token, { reason: 'cleanup', cleanup: false });
          },
          togglePause: () => {
            if (rec.state === 'recording' && typeof rec.pause === 'function') {
              r.elapsedMs += Date.now() - r.segStart;
              r.paused = true;
              try { rec.pause(); } catch (e) {}
              if (recBar) recBar.classList.add('paused');
              if (pauseBtn) pauseBtn.innerHTML = ic('mic', 18);
              if (prevBtn) prevBtn.classList.remove('hide');
              try { if (typeof rec.requestData === 'function') rec.requestData(); } catch (e) {}
              setTimeout(() => {
                if (!r.paused || !chunks.length) return;
                if (prevUrl) { try { URL.revokeObjectURL(prevUrl); } catch (e) {} }
                const mimeOut = (rec.mimeType || mt || 'audio/webm').split(';')[0];
                prevUrl = URL.createObjectURL(new Blob(chunks, { type: mimeOut }));
              }, 80);
            } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
              r.stopPreview();
              r.paused = false;
              r.segStart = Date.now();
              CAF.requestFocus({ owner: 'recording', sourceId: 'mic-' + c.u, streamKey: 'mic', kind: 'record', backgroundAllowed: false, force: true });
              try { rec.resume(); } catch (e) {}
              if (recBar) recBar.classList.remove('paused');
              if (pauseBtn) pauseBtn.innerHTML = ic('pause', 18);
              if (prevBtn) prevBtn.classList.add('hide');
            }
          },
          togglePreview: () => {
            if (!r.paused) return;
            if (prevAudio && !prevAudio.paused) { r.stopPreview(); return; }
            if (!prevUrl && chunks.length) {
              const mimeOut = (rec.mimeType || mt || 'audio/webm').split(';')[0];
              prevUrl = URL.createObjectURL(new Blob(chunks, { type: mimeOut }));
            }
            if (!prevUrl) return toast('Record a bit more to preview');
            const preq = CAF.requestFocus({ owner: 'rec-preview', sourceId: 'rec-prev-' + c.u, streamKey: prevUrl, kind: 'audio', backgroundAllowed: false, force: true });
            prevTok = preq.token;
            const pa = new Audio(prevUrl);
            prevAudio = pa;
            pa.onplaying = () => {
              if (prevAudio !== pa) { try { pa.pause(); } catch (e) {} return; }
              CAF.markPlaying('rec-preview', preq.token, { onStalePause: () => r.stopPreview(true) });
            };
            pa.onpause = () => {
              if (prevAudio === pa && !pa.ended) CAF.markPaused('rec-preview', preq.token, { reason: 'pause' });
            };
            pa.onended = () => {
              r.stopPreview(true);
              CAF.release('rec-preview', preq.token, { reason: 'ended', cleanup: false });
            };
            pa.onerror = () => {
              r.stopPreview(true);
              CAF.fail('rec-preview', preq.token, { reason: 'preview-error' });
              toast('Preview unavailable');
            };
            if (prevBtn) prevBtn.innerHTML = ic('pause', 14);
            pa.play().catch((err) => {
              r.stopPreview(true);
              if (!err || err.name !== 'AbortError') CAF.fail('rec-preview', preq.token, { reason: 'play-rejected' });
              toast('Preview unavailable');
            });
          },
        };

        const tickWave = () => {
          if (c.rec !== r) return;
          if (!r.paused && waveBars.length) {
            let level = 22;
            if (analyser && freqData) {
              analyser.getByteFrequencyData(freqData);
              let sum = 0;
              const n = Math.min(20, freqData.length);
              for (let i = 0; i < n; i++) sum += freqData[i];
              level = Math.max(14, Math.min(98, Math.round((sum / Math.max(1, n)) * 0.68)));
            } else {
              level = 20 + Math.round(Math.abs(Math.sin(Date.now() / 180)) * 55);
            }
            rawPeaks.push(level);
            for (let i = 0; i < waveBars.length - 1; i++) waveBars[i].style.height = waveBars[i + 1].style.height || '18%';
            waveBars[waveBars.length - 1].style.height = level + '%';
          }
          r.raf = requestAnimationFrame(tickWave);
        };

        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        rec.onerror = () => { r.cleanup(true); toast('Voice recording failed'); };
        rec.onstop = () => {
          clearInterval(r.iv);
          if (r.raf) cancelAnimationFrame(r.raf);
          r.stopPreview();
          if (prevUrl) { try { URL.revokeObjectURL(prevUrl); } catch (e) {} prevUrl = ''; }
          try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
          if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
          if (recBar) { recBar.classList.add('hide'); recBar.classList.remove('paused'); }
          if (compBar) compBar.classList.remove('hide');
          if (prevBtn) prevBtn.classList.add('hide');
          if (pauseBtn) pauseBtn.innerHTML = ic('pause', 18);
          const totalMs = r.paused ? r.elapsedMs : (r.elapsedMs + (Date.now() - r.segStart));
          c.rec = null;
          CAF.release('recording', recReq.token, { reason: 'stopped', cleanup: false });
          if (r.cancel) return;
          const dur = Math.round(totalMs / 1000);
          if (dur < 1 || !chunks.length) return toast('Voice message too short');
          const mimeOut = (rec.mimeType || mt || 'audio/webm').split(';')[0];
          const blob = new Blob(chunks, { type: mimeOut });
          if (!blob.size) return toast('Empty recording — try again');
          sendVoiceBlob(blob, dur, samplePeaks(rawPeaks, 28));
        };

        c.rec = r;
        CAF.markPlaying('recording', recReq.token, {});
        waveBars.forEach((b) => { b.style.height = '18%'; });
        if (rtEl) rtEl.textContent = '0:00';
        if (compBar) compBar.classList.add('hide');
        if (recBar) { recBar.classList.remove('hide'); recBar.classList.remove('paused'); }
        if (pauseBtn) pauseBtn.classList.toggle('hide', typeof rec.pause !== 'function');
        try { rec.start(250); } catch (e) { rec.start(); }
        r.iv = setInterval(() => {
          const curMs = r.paused ? r.elapsedMs : (r.elapsedMs + (Date.now() - r.segStart));
          const s = Math.floor(curMs / 1000);
          if (rtEl) rtEl.textContent = fmtD(s);
          if (s >= 300 && rec.state !== 'inactive') rec.stop();
        }, 250);
        r.raf = requestAnimationFrame(tickWave);
      } catch (e) {
        CAF.fail('recording', recReq.token, { reason: 'mic-error' });
        const nm = e && e.name;
        if (nm === 'NotAllowedError' || nm === 'PermissionDeniedError') toast('Microphone permission denied');
        else if (nm === 'NotFoundError') toast('No microphone found');
        else if (nm === 'NotReadableError') toast('Microphone is in use by another app');
        else toast('Could not start microphone');
      }
    }
    const stopRec = (cancel) => {
      if (!c.rec) return;
      c.rec.cancel = !!cancel;
      if (c.rec.rec.state !== 'inactive') {
        try { if (typeof c.rec.rec.requestData === 'function') c.rec.rec.requestData(); } catch (e) {}
        try { c.rec.rec.stop(); } catch (e) { c.rec.cleanup(true); }
      } else {
        c.rec.cleanup(true);
      }
    };
    // Waveform tap/drag scrubbing inside voice bubbles
    let scrubVp = null;
    box.addEventListener('pointerdown', (e) => {
      const vp = e.target && e.target.closest && e.target.closest('.vc .vp');
      if (!vp) return;
      scrubVp = vp;
      e.stopPropagation();
      try { vp.setPointerCapture(e.pointerId); } catch (err) {}
      vseek(vp, e.clientX);
    });
    box.addEventListener('pointermove', (e) => {
      if (!scrubVp) return;
      e.stopPropagation();
      vseek(scrubVp, e.clientX);
    });
    const endScrub = () => { scrubVp = null; };
    box.addEventListener('pointerup', endScrub);
    box.addEventListener('pointercancel', endScrub);

    // ----- panel: emoji / stickers / gifs -----
    let gt;
    function favKindOf(item) {
      if (!item) return 'sticker';
      const k = String(item.kind || '').trim().toLowerCase();
      if (k === 'gif') return 'gif';
      const id = String(item.id || '');
      return /^(?:g_|kb_)/.test(id) ? 'gif' : 'sticker';
    }
    function renderGifItems(res, j) {
      const items = Array.isArray(j.items) ? j.items : [];
      if (!S.gifMap) S.gifMap = new Map();
      items.forEach((g) => { if (g && g.id) S.gifMap.set(g.id, g); });
      const favSet = new Set(readStkPrefs().favorites.map((x) => x.id));
      res.innerHTML = items.length ? items.map((g) => {
        const isFav = favSet.has(g.id);
        const showUrl = g.cachedUrl || g.url;
        return '<div class="gif-cell">' +
          '<button type="button" class="gif-go" data-x="gif" data-id="' + esc(g.id) + '" data-url="' + esc(g.url) + '" data-nm="' + esc(g.name || 'GIF') + '" aria-label="' + esc(g.name || 'GIF') + '">' +
            '<img loading="eager" decoding="async" src="' + esc(showUrl) + '" data-fb="' + esc(g.url) + '" alt="' + esc(g.name || 'GIF') + '">' +
          '</button>' +
          '<button type="button" class="stk-fav gif-fav' + (isFav ? ' on' : '') + '" data-x="favgif" data-id="' + esc(g.id) + '" data-url="' + esc(g.url) + '" data-curl="' + esc(showUrl) + '" data-nm="' + esc(g.name || 'GIF') + '" aria-label="Favorite GIF">' + ic(isFav ? 'star' : 'starO', 13) + '</button>' +
        '</div>';
      }).join('') : '<div class="empty">' + (j.missing ? 'No GIFs yet. Add a gif.js file in the project root.' : 'No GIFs found') + '</div>';
      res.querySelectorAll('img[data-fb]').forEach((img) => { img.onerror = function () { if (this.dataset.fb && this.src !== this.dataset.fb) { const u = this.dataset.fb; this.dataset.fb = ''; this.src = u; } }; });
      res.className = items.length ? 'gres gg' : 'gres';
    }
    function warmClientMediaUrls(urls) {
      try {
        if (!S._warmedUrls) S._warmedUrls = new Set();
        urls.slice(0, 48).forEach((u) => {
          if (!u || S._warmedUrls.has(u)) return;
          S._warmedUrls.add(u);
          const im = new Image();
          im.decoding = 'async';
          im.src = u;
        });
      } catch (e) {}
    }
    function preloadMediaFast() {
      if (S._mediaPreloadStarted) return;
      S._mediaPreloadStarted = true;
      ensureStkPrefsLoaded();
      const urls = [];
      const tasks = [];
      if (!S.lib) {
        tasks.push(api('/api/chat/stickers').then((j) => {
          S.lib = j;
          const packs = Array.isArray(j && j.packs) ? j.packs : [];
          for (const pk of packs) {
            for (const it of (pk.items || [])) {
              if (urls.length >= 24) break;
              if (it && (it.cachedUrl || it.url)) urls.push(it.cachedUrl || it.url);
            }
            if (urls.length >= 24) break;
          }
        }).catch(() => {}));
      }
      if (!S.gifInit) {
        tasks.push(api('/api/chat/gifs?limit=40&q=').then((j) => {
          S.gifInit = j;
          const items = Array.isArray(j && j.items) ? j.items : [];
          if (!S.gifMap) S.gifMap = new Map();
          items.forEach((g) => {
            if (!g) return;
            if (g.id) S.gifMap.set(g.id, g);
            if (urls.length < 48 && (g.cachedUrl || g.url)) urls.push(g.cachedUrl || g.url);
          });
        }).catch(() => {}));
      }
      Promise.all(tasks).then(() => { if (urls.length) warmClientMediaUrls(urls); });
    }
    async function loadGifs(text) {
      ensureStkPrefsLoaded();
      const res = q('.gres'); if (!res) return;
      if (!text && S.gifInit) { renderGifItems(res, S.gifInit); return; }
      try {
        const j = await api('/api/chat/gifs?limit=40&q=' + encodeURIComponent(text || ''));
        if (!text) S.gifInit = j;
        if (!q('.gres')) return;
        renderGifItems(res, j);
      } catch (e) { res.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
    }
    function readStkPrefs() {
      const favRaw = LS.get('stk_favs', []);
      const favorites = Array.isArray(favRaw) ? favRaw.map((x) => (typeof x === 'string' ? { id: x, kind: favKindOf({ id: x }), url: '', emoji: '', name: '' } : Object.assign({}, x, { kind: favKindOf(x) }))).filter((x) => x && x.id) : [];
      const recRaw = LS.get('stk_recent', []);
      const recent = Array.isArray(recRaw) ? recRaw.filter((x) => typeof x === 'string' && x) : [];
      const counts = LS.get('stk_counts', {});
      return { favorites, recent, counts: counts && typeof counts === 'object' ? counts : {} };
    }
    let stkSyncT = null;
    function writeStkPrefs(prefs, syncServer) {
      LS.set('stk_favs', prefs.favorites.slice(0, 200));
      LS.set('stk_recent', prefs.recent.slice(0, 60));
      LS.set('stk_counts', prefs.counts);
      if (syncServer !== false) {
        clearTimeout(stkSyncT);
        stkSyncT = setTimeout(() => {
          api('/api/chat/sticker-prefs', {
            favorites: prefs.favorites.slice(0, 200),
            recent: prefs.recent.slice(0, 60),
            counts: prefs.counts,
          }).catch(() => {});
        }, 350);
      }
    }
    function ensureStkPrefsLoaded() {
      if (S.stkPrefsLoaded) return;
      S.stkPrefsLoaded = true;
      api('/api/chat/sticker-prefs').then((j) => {
        if (!j || typeof j !== 'object') return;
        const local = readStkPrefs();
        const favMap = new Map();
        (Array.isArray(j.favorites) ? j.favorites : []).forEach((f) => { if (f && f.id) favMap.set(f.id, Object.assign({}, f, { kind: favKindOf(f) })); });
        local.favorites.forEach((f) => { if (f && f.id && !favMap.has(f.id)) favMap.set(f.id, Object.assign({}, f, { kind: favKindOf(f) })); });
        const recent = [...new Set([...(Array.isArray(j.recent) ? j.recent : []), ...local.recent])].slice(0, 60);
        const counts = Object.assign({}, j.counts || {});
        Object.entries(local.counts).forEach(([k, v]) => { counts[k] = Math.max(Number(counts[k]) || 0, Number(v) || 0); });
        writeStkPrefs({ favorites: [...favMap.values()].slice(0, 200), recent, counts }, false);
        if (c.panel && c.pt === 'stk') drawPanel();
        else if (c.panel && c.pt === 'gif') {
          const curFavs = new Set(readStkPrefs().favorites.map((x) => x.id));
          q('.panel').querySelectorAll('.gif-fav').forEach((btn) => {
            const on = curFavs.has(btn.dataset.id);
            btn.classList.toggle('on', on);
            btn.innerHTML = ic(on ? 'star' : 'starO', 13);
          });
        }
      }).catch(() => {});
    }
    function trackStkUse(id) {
      if (!id) return;
      const p = readStkPrefs();
      p.recent = [id, ...p.recent.filter((x) => x !== id)].slice(0, 60);
      p.counts[id] = (Number(p.counts[id]) || 0) + 1;
      writeStkPrefs(p, true);
    }
    function toggleStkFav(ref) {
      if (!ref || !ref.id) return false;
      const kind = favKindOf(ref);
      const p = readStkPrefs();
      const idx = p.favorites.findIndex((x) => x.id === ref.id);
      let added = false;
      if (idx >= 0) p.favorites.splice(idx, 1);
      else {
        const entry = {
          id: ref.id,
          kind,
          url: ref.url || '',
          emoji: kind === 'gif' ? '' : (ref.emoji || ''),
          name: ref.name || (kind === 'gif' ? 'GIF' : ''),
        };
        if (kind === 'gif' && ref.cachedUrl) entry.cachedUrl = ref.cachedUrl;
        p.favorites.unshift(entry);
        added = true;
      }
      writeStkPrefs(p, true);
      return added;
    }
    function getStickerById(id) {
      if (S.lib && Array.isArray(S.lib.packs)) {
        for (const pk of S.lib.packs) {
          const hit = pk.items.find((x) => x.id === id);
          if (hit) return hit;
        }
      }
      if (S.gifMap && S.gifMap.has(id)) return Object.assign({ kind: 'gif' }, S.gifMap.get(id));
      const p = readStkPrefs();
      return p.favorites.find((x) => x.id === id) || null;
    }

    function emoBodyHtml() {
      const eq = String(c.emoQ || '').trim().toLowerCase();
      const recent = readEmoRecent();
      const activeCat = c.emoCat || EMO_CATS[0].id;
      let inner = '';
      if (eq) {
        const hits = [];
        const seen = new Set();
        EMO_CATS.forEach((cat) => {
          const catMatch = cat.name.toLowerCase().includes(eq) || cat.id.toLowerCase().includes(eq);
          cat.items.forEach((em) => {
            if (seen.has(em)) return;
            const kw = EMO_KW[em] || '';
            if (catMatch || em.includes(eq) || (kw && kw.includes(eq))) {
              seen.add(em);
              hits.push(em);
            }
          });
        });
        inner = hits.length
          ? '<div class="emo-sec">Search Results</div><div class="eg">' + hits.map((e) => emoBtnHtml(e, 'emo')).join('') + '</div>'
          : '<div class="emo-empty">No emojis found for "' + esc(c.emoQ) + '"</div>';
      } else {
        if (recent.length) {
          inner += '<div class="emo-sec" data-ecat="recent">Recently Used</div><div class="eg" id="emoRecGrid">' + recent.map((e) => emoBtnHtml(e, 'emo')).join('') + '</div>';
        }
        EMO_CATS.forEach((cat) => {
          inner += '<div class="emo-sec" data-ecat="' + esc(cat.id) + '">' + esc(cat.name) + '</div>' +
            '<div class="eg">' + cat.items.map((e) => emoBtnHtml(e, 'emo')).join('') + '</div>';
        });
      }
      return '<div class="emo-wrap">' +
        '<div class="emo-sbar"><div class="emo-sbox">' +
          '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
          '<input type="search" class="emo-search" placeholder="Search emoji" value="' + esc(c.emoQ || '') + '" autocomplete="off">' +
          '<button type="button" class="emo-clr' + (eq ? '' : ' hide') + '" data-x="emoclr" aria-label="Clear">' + ic('close', 12) + '</button>' +
        '</div></div>' +
        '<div class="emo-scroll">' + inner + '</div>' +
        '<div class="emo-cats">' +
          EMO_CATS.map((cat) => '<button type="button" data-x="ecat" data-cat="' + esc(cat.id) + '" class="' + (activeCat === cat.id && !eq ? 'on' : '') + '" aria-label="' + esc(cat.name) + '" title="' + esc(cat.name) + '">' + cat.icon + '</button>').join('') +
        '</div>' +
      '</div>';
    }
    function refreshEmoRecentDom() {
      if (!c.panel || c.pt !== 'emo' || String(c.emoQ || '').trim()) return;
      const sc = q('.emo-scroll');
      if (!sc) return;
      const recent = readEmoRecent();
      if (!recent.length) return;
      let grid = sc.querySelector('#emoRecGrid');
      if (!grid) {
        const hdr = document.createElement('div');
        hdr.className = 'emo-sec';
        hdr.dataset.ecat = 'recent';
        hdr.textContent = 'Recently Used';
        grid = document.createElement('div');
        grid.className = 'eg';
        grid.id = 'emoRecGrid';
        sc.prepend(grid);
        sc.prepend(hdr);
      }
      grid.innerHTML = recent.map((e) => emoBtnHtml(e, 'emo')).join('');
      bindEmoImgs(grid);
    }
    function drawPanel() {
      const p = q('.panel');
      if (!c.panel) { p.classList.add('hide'); return; }
      p.classList.remove('hide'); let body = '';
      if (c.pt === 'emo') body = emoBodyHtml();
      else if (c.pt === 'stk') {
        ensureStkPrefsLoaded();
        if (!S.lib) {
          body = '<div class="empty">Loading stickers…</div>';
          api('/api/chat/stickers').then((j) => { S.lib = j; drawPanel(); }).catch((e) => toast(e.message));
        } else {
          const prefs = readStkPrefs();
          const favSet = new Set(prefs.favorites.map((x) => x.id));
          const customSet = new Set(Array.isArray(S.lib.customIds) ? S.lib.customIds : []);
          const cleanPacks = (Array.isArray(S.lib.packs) ? S.lib.packs : []).map((pk) => {
            const validItems = (Array.isArray(pk.items) ? pk.items : []).filter((it) => it && (it.url || isEmojiClient(it.emoji)));
            return Object.assign({}, pk, { items: validItems });
          }).filter((pk) => pk.items.length > 0 && (pk.custom || String(pk.name || '').trim().toLowerCase() !== 'all'));
          const allStk = [];
          cleanPacks.forEach((pk) => pk.items.forEach((it) => allStk.push(Object.assign({ pack: pk.name }, it))));
          const byIdMap = new Map(allStk.map((s) => [s.id, s]));
          const favItems = prefs.favorites.map((f) => {
            const k = favKindOf(f);
            if (k === 'gif') {
              const gHit = S.gifMap && S.gifMap.get(f.id);
              const base = gHit ? Object.assign({}, gHit, { kind: 'gif' }) : f;
              return (base.url || base.cachedUrl) ? Object.assign({ kind: 'gif' }, base) : null;
            }
            return byIdMap.get(f.id) || (f.url || f.emoji ? Object.assign({ kind: 'sticker' }, f) : null);
          }).filter(Boolean);
          const favByIdMap = new Map(favItems.map((it) => [it.id, it]));
          const resolveAny = (id) => byIdMap.get(id) || favByIdMap.get(id) || (S.gifMap && S.gifMap.has(id) ? Object.assign({ kind: 'gif' }, S.gifMap.get(id)) : null);
          const recentItems = prefs.recent.map(resolveAny).filter(Boolean);
          const topUsedItems = Object.entries(prefs.counts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([id]) => resolveAny(id)).filter(Boolean);

          const customPackList = [];
          const normalPackList = [];
          cleanPacks.forEach((x) => {
            const hasCustom = !!x.custom || (Array.isArray(x.items) && x.items.some((it) => it && (it.custom || customSet.has(it.id))));
            if (hasCustom) customPackList.push(x);
            else normalPackList.push(x);
          });
          const virtualPacks = [
            ...customPackList.map((x) => Object.assign({ icon: 'sparkles', kind: 'custom' }, x, { name: String(x.name || 'My Stickers').replace(/^✨\s*/, '') })),
            { name: 'Recent', icon: 'clock', items: recentItems, kind: 'recent' },
            { name: 'Most Used', icon: 'fire', items: topUsedItems, kind: 'top' },
            ...normalPackList.map((x) => {
              const nm = String(x.name || '');
              const isGifPack = /^gifs?\b/i.test(nm);
              return Object.assign({ icon: isGifPack ? 'gif' : 'folder' }, x, { name: nm.replace(/^✨\s*/, '') });
            }),
          ];
          const sq = String(c.stkQ || '').trim().toLowerCase();
          const showFavs = !sq && !!c.favOnly;
          const safeIdx = Math.min(Math.max(Number(c.pk) || 0, 0), Math.max(0, virtualPacks.length - 1));
          const pk = showFavs ? { name: 'Favorites', icon: 'star', items: favItems, kind: 'fav' } : (virtualPacks[safeIdx] || virtualPacks[0]);
          const searchPool = sq ? [...allStk, ...favItems.filter((f) => favKindOf(f) === 'gif' && !byIdMap.has(f.id))] : [];
          const displayItems = sq
            ? searchPool.filter((s) => (s.name || '').toLowerCase().includes(sq) || (s.pack || '').toLowerCase().includes(sq) || (s.folder || '').toLowerCase().includes(sq) || (Array.isArray(s.tags) && s.tags.some((t) => String(t).includes(sq))))
            : pk.items;

          const renderCell = (s) => {
            const isGifItem = favKindOf(s) === 'gif';
            const cnt = Number(prefs.counts[s.id]) || 0;
            const isFav = favSet.has(s.id);
            const isCustom = !isGifItem && (!!s.custom || customSet.has(s.id));
            if (isGifItem) {
              const showUrl = s.cachedUrl || s.url || '';
              return '<div class="stk-cell stk-gif-cell">' +
                '<button type="button" class="stk-go" data-x="gif" data-id="' + esc(s.id) + '" data-url="' + esc(s.url || showUrl) + '" data-nm="' + esc(s.name || 'GIF') + '" aria-label="' + esc(s.name || 'GIF') + '">' +
                  '<img loading="eager" decoding="async" src="' + esc(showUrl) + '" data-fb="' + esc(s.url || '') + '" alt="' + esc(s.name || 'GIF') + '">' +
                '</button>' +
                '<span class="stk-gif-tag">GIF</span>' +
                '<button type="button" class="stk-fav' + (isFav ? ' on' : '') + '" data-x="fav" data-kind="gif" data-id="' + esc(s.id) + '" data-url="' + esc(s.url || showUrl) + '" data-curl="' + esc(showUrl) + '" data-nm="' + esc(s.name || 'GIF') + '" aria-label="Favorite">' + ic(isFav ? 'star' : 'starO', 13) + '</button>' +
              '</div>';
            }
            const stkShowUrl = s.cachedUrl || s.url || '';
            return '<div class="stk-cell">' +
              '<button type="button" class="stk-go" data-x="stk" data-id="' + esc(s.id) + '" data-url="' + esc(s.url || '') + '" data-em="' + esc(s.emoji || '') + '" data-nm="' + esc(s.name || '') + '" aria-label="' + esc(s.name || 'Sticker') + '">' +
                (stkShowUrl ? '<img loading="eager" decoding="async" src="' + esc(stkShowUrl) + '" data-fb="' + esc(s.url || '') + '" alt="' + esc(s.name || '') + '">' : '<span class="se">' + esc(s.emoji) + '</span>') +
              '</button>' +
              '<button type="button" class="stk-fav' + (isFav ? ' on' : '') + '" data-x="fav" data-kind="sticker" data-id="' + esc(s.id) + '" data-url="' + esc(s.url || '') + '" data-em="' + esc(s.emoji || '') + '" data-nm="' + esc(s.name || '') + '" aria-label="Favorite">' + ic(isFav ? 'star' : 'starO', 13) + '</button>' +
              (isCustom ? '<button type="button" class="stk-del" data-x="delstk" data-id="' + esc(s.id) + '" aria-label="Delete sticker">' + ic('close', 13) + '</button>' : '') +
              (pk.kind === 'top' && cnt > 0 && !sq ? '<span class="stk-cnt">×' + cnt + '</span>' : '') +
            '</div>';
          };

          const favGridHtml = (showFavs)
            ? ((recentItems.length ? '<div class="stk-sec">Recently used</div><div class="stk-grid">' + recentItems.slice(0, 8).map(renderCell).join('') + '</div>' : '') +
               '<div class="stk-sec">Saved</div>' +
               '<div class="stk-grid">' +
                 '<button type="button" class="stk-add-tile" data-x="makestk" aria-label="Create sticker" title="Create sticker">' + ic('plus', 24) + '</button>' +
                 (favItems.length ? favItems.slice(0, 400).map(renderCell).join('') : '<div class="stk-empty" style="grid-column:span 3;text-align:left;padding:10px 6px">Tap ' + ic('starO', 14) + ' on any sticker or GIF to save Favorites together here.</div>') +
               '</div>')
            : ('<div class="stk-grid">' +
                 (displayItems.length ? displayItems.slice(0, 400).map(renderCell).join('') : '<div class="stk-empty">' + (sq ? 'No matching stickers or GIFs found.' : 'No stickers in this tab yet.') + '</div>') +
               '</div>');

          body = '<div class="stk-top">' +
              '<button type="button" class="stk-make" data-x="makestk">' + ic('plus', 14) + '<span>Make</span></button>' +
              '<button type="button" class="stk-fav-btn' + (showFavs ? ' on' : '') + '" data-x="favtab" aria-label="Favorites (Stickers & GIFs)" title="Favorites (Stickers & GIFs)">' + ic(showFavs ? 'star' : 'starO', 16) + '</button>' +
              '<div class="stk-swrap">' + ic('search', 14) + '<input type="search" class="stk-search" placeholder="Search stickers, tags…" value="' + esc(c.stkQ || '') + '" autocomplete="off"></div>' +
            '</div>' +
            (sq ? '' : '<div class="stk-tabs"><button type="button" data-x="favtab" class="' + (showFavs ? 'on' : '') + '">' + ic(showFavs ? 'star' : 'starO', 13) + '<span>Favorites</span></button>' + virtualPacks.map((x, i) => '<button type="button" data-x="pk" data-i="' + i + '" class="' + (!showFavs && i === safeIdx ? 'on' : '') + '">' + (x.icon ? ic(x.icon, 13) : '') + '<span>' + esc(x.name) + '</span></button>').join('') + '</div>') +
            favGridHtml;
        }
      } else body = '<div class="gs"><button type="button" class="stk-fav-btn" data-x="favtab" aria-label="Favorites (Stickers & GIFs)" title="Favorites (Stickers & GIFs)">' + ic('starO', 16) + '</button><input class="gq" placeholder="Search GIFs" autocomplete="off"></div><div class="gres"><div class="empty">Loading…</div></div>';
      p.innerHTML = '<div class="pbody">' + body + '</div><div class="ptabs">' + [['emo', 'smile', 'Emoji'], ['stk', 'sticker', 'Stickers'], ['gif', 'gif', 'GIF']].map((t) => '<button data-x="pt" data-t="' + t[0] + '" class="' + (c.pt === t[0] ? 'on' : '') + '">' + ic(t[1], 16) + '<span>' + t[2] + '</span></button>').join('') + '</div>';
      if (c.pt === 'emo') {
        bindEmoImgs(p);
        const es = q('.emo-search');
        if (es) {
          es.addEventListener('input', (e) => {
            c.emoQ = e.target.value;
            const pos = e.target.selectionStart || c.emoQ.length;
            const sc = q('.emo-scroll');
            if (sc) {
              const eq = String(c.emoQ || '').trim().toLowerCase();
              const clr = q('.emo-clr');
              if (clr) clr.classList.toggle('hide', !eq);
              if (eq) {
                const hits = [];
                const seen = new Set();
                EMO_CATS.forEach((cat) => {
                  const catMatch = cat.name.toLowerCase().includes(eq) || cat.id.toLowerCase().includes(eq);
                  cat.items.forEach((em) => {
                    if (seen.has(em)) return;
                    const kw = EMO_KW[em] || '';
                    if (catMatch || em.includes(eq) || (kw && kw.includes(eq))) { seen.add(em); hits.push(em); }
                  });
                });
                sc.innerHTML = hits.length
                  ? '<div class="emo-sec">Search Results</div><div class="eg">' + hits.map((em) => emoBtnHtml(em, 'emo')).join('') + '</div>'
                  : '<div class="emo-empty">No emojis found for "' + esc(c.emoQ) + '"</div>';
              } else {
                const recent = readEmoRecent();
                let html = recent.length ? '<div class="emo-sec" data-ecat="recent">Recently Used</div><div class="eg" id="emoRecGrid">' + recent.map((em) => emoBtnHtml(em, 'emo')).join('') + '</div>' : '';
                EMO_CATS.forEach((cat) => {
                  html += '<div class="emo-sec" data-ecat="' + esc(cat.id) + '">' + esc(cat.name) + '</div><div class="eg">' + cat.items.map((em) => emoBtnHtml(em, 'emo')).join('') + '</div>';
                });
                sc.innerHTML = html;
              }
              sc.scrollTop = 0;
              bindEmoImgs(sc);
              p.querySelectorAll('.emo-cats button').forEach((b) => b.classList.toggle('on', !eq && b.dataset.cat === (c.emoCat || EMO_CATS[0].id)));
            } else {
              drawPanel();
              const again = q('.emo-search');
              if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (er) {} }
            }
          });
        }
        const sc = q('.emo-scroll');
        if (sc) {
          let spyT = null;
          sc.addEventListener('scroll', () => {
            if (String(c.emoQ || '').trim() || spyT) return;
            spyT = setTimeout(() => {
              spyT = null;
              const secs = sc.querySelectorAll('.emo-sec[data-ecat]');
              const top = sc.scrollTop + 26;
              let cur = EMO_CATS[0].id;
              secs.forEach((elSec) => {
                if (elSec.offsetTop <= top && elSec.dataset.ecat !== 'recent') cur = elSec.dataset.ecat;
              });
              c.emoCat = cur;
              p.querySelectorAll('.emo-cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === cur));
            }, 60);
          }, { passive: true });
        }
      }
      if (c.pt === 'gif') { loadGifs(''); q('.gq').addEventListener('input', (e) => { clearTimeout(gt); gt = setTimeout(() => loadGifs(e.target.value.trim()), 300); }); }
      if (c.pt === 'stk') {
        p.querySelectorAll('.stk-gif-cell img[data-fb]').forEach((img) => { img.onerror = function () { if (this.dataset.fb && this.src !== this.dataset.fb) { const u = this.dataset.fb; this.dataset.fb = ''; this.src = u; } }; });
        const sIn = q('.stk-search');
        if (sIn) {
          sIn.addEventListener('input', (e) => {
            c.stkQ = e.target.value;
            const pos = e.target.selectionStart || c.stkQ.length;
            drawPanel();
            const again = q('.stk-search');
            if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (er) {} }
          });
        }
      }
    }

    const openStickerMakerStudio = typeof createStickerMaker === 'function'
      ? createStickerMaker({ sheet, closeSheet, ic, toast, api, S, c, trackStkUse, sendMedia, drawPanel })
      : () => toast('Sticker Studio unavailable');
    function triggerTextFx(bub, fxId) {
      const FX = getFx();
      if (FX && FX.triggerTextFx) FX.triggerTextFx(bub, fxId);
    }
    async function saveThreadFx(nextFx) {
      try {
        const r = await api('/api/effects/thread', { with: c.u, textFx: nextFx });
        c.rev = ''; kick();
        return r;
      } catch (e) {
        if (typeof setThread === 'function') return setThread({ textFx: nextFx });
        toast(e.message || 'Could not save effect');
        return null;
      }
    }
    async function openFxPicker(onPick) {
      let FX = getFx();
      if (!FX || !FX.renderPickerHtml) FX = await ensureFxLoaded();
      if (!FX || !FX.renderPickerHtml) { toast('Effects unavailable'); return; }
      const fxMap = getFxMap();
      const fromInfo = typeof onPick === 'function';
      const typedNow = inp.value.trim();
      const sample = (typedNow || 'Hello').slice(0, 16);
      const html = FX.renderPickerHtml(c.fx, sample);
      const sh = sheet(html, '', {
        fxcat: (t) => {
          const cat = String(t.dataset.cat || 'all');
          sh.querySelectorAll('.fx-tab').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
          sh.querySelectorAll('.fx-opt[data-cat]').forEach((b) => b.classList.toggle('hide', cat !== 'all' && b.dataset.cat !== cat));
        },
        fxsel: (t) => {
          const pickedRaw = String(t.dataset.id || '');
          const chosenFx = FX.normalizeFxId ? FX.normalizeFxId(pickedRaw) : '';
          const msgToSend = inp.value.trim();
          if (!fromInfo && chosenFx && msgToSend && !c.editing) {
            c.fx = '';
            updFxBtn();
            if (t) triggerTextFx(t, chosenFx);
            sh.querySelectorAll('.fx-opt').forEach((b) => b.classList.toggle('on', b.dataset.id === chosenFx));
            setTimeout(() => {
              closeSheet();
              const latestText = inp.value.trim() || msgToSend;
              inp.value = '';
              onInput();
              sendText(latestText, true, false, chosenFx).then((ok) => {
                if (!ok) { inp.value = latestText; onInput(); keepFocusSync(true); }
              });
            }, 150);
            return;
          }
          c.fx = chosenFx;
          updFxBtn();
          if (c.fx && t) {
            triggerTextFx(t, c.fx);
            sh.querySelectorAll('.fx-opt').forEach((b) => b.classList.toggle('on', b.dataset.id === c.fx));
            setTimeout(() => {
              closeSheet();
              toast((fxMap[c.fx] ? fxMap[c.fx].name : 'Effect') + ' ready for next message');
              if (fromInfo) onPick(c.fx);
              else keepFocusSync(true);
            }, 200);
          } else {
            closeSheet();
            toast('Text effect cleared');
            if (fromInfo) onPick('');
            else keepFocusSync(true);
          }
        },
      });
    }

    async function openStyles() {
      const text = inp.value.trim();
      const sh = sheet('<h3>Text style</h3><div class="stl"><div class="empty">Loading…</div></div>');
      try {
        const j = await api('/api/text/convert', { text: text || 'Hello 123 আমি', styles: 'all' });
        sh.querySelector('.stl').innerHTML = j.styles.map((s) => '<button data-x="sty" data-id="' + s.id + '"><small>' + esc(s.label) + '</small><span>' + esc(s.text) + '</span></button>').join('');
        S.sheetActs = { sty: (t) => { if (!text) return toast('Type your message first'); inp.value = j.styles.find((x) => x.id === t.dataset.id).text; closeSheet(); onInput(); inp.focus(); } };
      } catch (e) { toast(e.message); closeSheet(); }
    }

    // ----- message menu -----
    const nameOf = (u) => (u === me() ? 'You' : c.other.group ? u : c.other.title);
    function menu(id) {
      const m = c.msgs.find((x) => x.id === id); if (!m || m.deleted || !c.friends || c.iBlocked || c.blockedMe) return;
      const mine = m.from === me(), mr = (m.reactions || {})[me()];
      const em = [c.theme.emoji, '❤️', '😂', '😮', '😢', '😡', '🙏'].filter((x, i, a) => a.indexOf(x) === i).slice(0, 7);
      const isFavStk = m.sticker ? readStkPrefs().favorites.some((f) => f.id === m.sticker.id) : false;
      const isFavGif = m.gif ? readStkPrefs().favorites.some((f) => f.id === m.gif.id) : false;
      const isPinned = Array.isArray(c.pinned) && c.pinned.includes(id);
      const sh = sheet('<div class="rxbar">' + em.map((e) => emoBtnHtml(e, 'react', mr === e ? 'sel' : '')).join('') + '</div><div class="menu"><button data-x="mrep">' + ic('reply') + 'Reply</button>' +
        '<button data-x="mpin">📌 ' + (isPinned ? 'Unpin message' : 'Pin message') + '</button>' +
        (m.sticker ? '<button data-x="mfavstk">' + ic(isFavStk ? 'star' : 'starO', 20) + (isFavStk ? 'Remove Favorite' : 'Add to Favorites') + '</button>' : '') +
        (m.gif ? '<button data-x="mfavgif">' + ic(isFavGif ? 'star' : 'starO', 20) + (isFavGif ? 'Remove Favorite' : 'Add to Favorites') + '</button>' : '') +
        (m.sticker && m.sticker.url ? '<button data-x="mremixstk">' + ic('sparkles', 20) + 'Remix in Studio</button><button data-x="mdlstk">' + ic('download', 20) + 'Download Sticker</button>' : '') +
        (m.gif && m.gif.url ? '<button data-x="mdlgif">' + ic('download', 20) + 'Download GIF</button>' : '') +
        (m.text ? '<button data-x="mcopy">' + ic('copy') + 'Copy</button>' : '') + (mine && m.text && Date.now() - m.t < 900000 ? '<button data-x="medit">' + ic('edit') + 'Edit</button>' : '') +
        (mine ? '<button data-x="muns" class="dng">' + ic('trash') + 'Unsend</button>' : '') + '</div>', '', {
        react: async (t) => { closeSheet(); try { await api('/api/chat/react', { with: c.u, id, emoji: mr === t.dataset.e ? '' : t.dataset.e }); c.rev = ''; kick(); } catch (e) { toast(e.message); } },
        mrep: () => { closeSheet(); startReply(id); },
        mpin: async () => { closeSheet(); try { const r = await api('/api/chat/pin', { with: c.u, id }); c.pinned = r.pinned || []; c.rev = ''; kick(); toast(isPinned ? 'Unpinned' : 'Message pinned'); } catch (e) { toast(e.message); } },
        mfavstk: () => {
          const added = toggleStkFav({ id: m.sticker.id, kind: 'sticker', url: m.sticker.url || '', emoji: m.sticker.emoji || '', name: m.sticker.name || '' });
          closeSheet();
          toast(added ? 'Added to Favorites' : 'Removed from Favorites');
          if (c.panel && c.pt === 'stk') drawPanel();
        },
        mfavgif: () => {
          const added = toggleStkFav({ id: m.gif.id, kind: 'gif', url: m.gif.url || '', cachedUrl: m.gif.url || '', name: m.gif.name || 'GIF' });
          closeSheet();
          toast(added ? 'Added to Favorites' : 'Removed from Favorites');
          if (c.panel && c.pt === 'stk') drawPanel();
          else if (c.panel && c.pt === 'gif') {
            q('.panel').querySelectorAll('.gif-fav').forEach((btn) => {
              if (btn.dataset.id === m.gif.id) {
                btn.classList.toggle('on', added);
                btn.innerHTML = ic(added ? 'star' : 'starO', 13);
              }
            });
          }
        },
        mremixstk: () => { closeSheet(); openStickerMakerStudio(m.sticker.url); },
        mdlstk: () => {
          closeSheet();
          const a = document.createElement('a');
          a.href = m.sticker.url;
          a.download = (m.sticker.name || 'sticker').replace(/[^a-z0-9_-]+/gi, '_') + '.png';
          a.click();
        },
        mdlgif: () => {
          closeSheet();
          const a = document.createElement('a');
          a.href = m.gif.url;
          a.download = (m.gif.name || 'gif').replace(/[^a-z0-9_-]+/gi, '_') + '.gif';
          a.click();
        },
        mcopy: () => {
          const txt = String(m.text == null ? '' : m.text);
          const fallbackCopy = () => {
            let ta = null;
            try {
              ta = document.createElement('textarea');
              ta.value = txt;
              ta.setAttribute('readonly', '');
              ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px;pointer-events:none';
              document.body.appendChild(ta);
              try { ta.focus({ preventScroll: true }); } catch (er) { ta.focus(); }
              ta.select();
              try { ta.setSelectionRange(0, txt.length); } catch (er) {}
              return !!(document.execCommand && document.execCommand('copy'));
            } catch (er) {
              return false;
            } finally {
              if (ta && ta.parentNode) try { ta.parentNode.removeChild(ta); } catch (er) {}
            }
          };
          const done = (ok) => { closeSheet(); toast(ok ? 'Copied' : 'Could not copy'); };
          if (fallbackCopy()) return done(true);
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(txt).then(() => done(true), () => done(false));
          } else {
            done(false);
          }
        },
        medit: () => { closeSheet(); startEdit(m); },
        muns: () => confirmBox('Unsend message?', 'This removes it for everyone in the chat.', 'Unsend', async () => { try { await api('/api/chat/unsend', { with: c.u, id }); c.rev = ''; kick(); } catch (e) { toast(e.message); } }, true),
      });
      bindEmoImgs(sh);
    }
    function showRx(id) {
      const m = c.msgs.find((x) => x.id === id); if (!m || !m.reactions) return;
      sheet('<h3>Reactions</h3>' + Object.entries(m.reactions).map(([u, e]) => '<div class="sr" ' + (u === me() ? 'data-x="unrx"' : '') + '><span style="font-size:26px">' + e + '</span><span class="grow">' + esc(nameOf(u)) + (u === me() ? '<small>Tap to remove</small>' : '') + '</span></div>').join(''), '', {
        unrx: async () => { closeSheet(); try { await api('/api/chat/react', { with: c.u, id, emoji: '' }); c.rev = ''; kick(); } catch (e) { toast(e.message); } },
      });
    }
    function jump(id) {
      const r = box.querySelector('[data-row="' + id + '"]');
      if (!r) return toast('Message not loaded');
      const targetTop = Math.max(0, r.offsetTop - Math.max(0, (box.clientHeight - r.offsetHeight) / 2));
      box.scrollTo({ top: targetTop, behavior: 'smooth' });
      r.classList.add('flash');
      setTimeout(() => r.classList.remove('flash'), 1300);
    }

    let lp = null;
    box.addEventListener('touchstart', (e) => {
      if (e.target.closest('.vidcard.playing,video.vidcard-live,.vidcard-x')) return;
      const b = e.target.closest('[data-mid]'); if (!b) return;
      const t0 = e.touches[0];
      lp = { id: b.dataset.mid, x: t0.clientX, y: t0.clientY, row: b.closest('.rw'), dx: 0, fired: false };
      lp.timer = setTimeout(() => { lp.fired = true; S.sup = Date.now(); if (navigator.vibrate) navigator.vibrate(15); menu(lp.id); }, 420);
    }, { passive: true });
    box.addEventListener('touchmove', (e) => {
      if (!lp) return;
      const t0 = e.touches[0], dx = t0.clientX - lp.x, dy = t0.clientY - lp.y;
      if (Math.abs(dy) > 10 || Math.abs(dx) > 10) clearTimeout(lp.timer);
      if (!lp.fired && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (e.cancelable) e.preventDefault();
        lp.dx = Math.max(-60, Math.min(60, dx));
        if (lp.row) lp.row.style.transform = 'translateX(' + lp.dx + 'px)';
      }
    }, { passive: false });
    const endLp = () => { if (!lp) return; clearTimeout(lp.timer); if (lp.row) lp.row.style.transform = ''; if (Math.abs(lp.dx) >= 50 && !lp.fired) { S.sup = Date.now(); startReply(lp.id); } lp = null; };
    box.addEventListener('touchend', endLp); box.addEventListener('touchcancel', endLp);
    box.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.vidcard.playing,video.vidcard-live,.vidcard-x')) return;
      const b = e.target.closest('[data-mid]');
      if (!b) return;
      const sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim() && b.contains(sel.anchorNode)) return;
      e.preventDefault();
      menu(b.dataset.mid);
    });
    box.addEventListener('click', (e) => {
      if (e.target.closest('a,button,.vidcard,.shcard,.gcard,.rq,.rx,.vc')) return;
      const fxBub = e.target.closest('.bub.fx-bub[data-fx]');
      if (!fxBub) return;
      const sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim()) return;
      const fxId = fxBub.dataset.fx;
      const mid = fxBub.dataset.mid || '';
      if (fxId === 'vault' && fxBub.classList.contains('fx-sealed')) {
        if (mid) revealedFx.add(mid);
        fxBub.classList.remove('fx-sealed');
        fxBub.classList.add('fx-open');
        if (!fxBub.querySelector('.fx-float-layer')) {
          const txEl = fxBub.querySelector('.tx');
          const txLen = txEl && txEl.textContent ? txEl.textContent.length : 0;
          fxBub.insertAdjacentHTML('afterbegin', fxFloatHtml(fxId, mid, txLen));
        }
      }
      triggerTextFx(fxBub, fxId);
    });

    function openBgStudio() {
      let draft = cleanBgObj(c.theme && c.theme.bg);
      let pendingDataUrl = null;
      const totalThemesCount = () => THEME_FILES.length + CUSTOM_BG_FILES.length;
      let bgTab = (draft.kind === 'preset' && draft.id !== 'default' && !totalThemesCount()) ? 'presets' : 'themes';
      const renderGridHtml = () => {
        if (bgTab === 'themes') {
          const savedTiles = CUSTOM_BG_FILES.map((cf, idx) => {
            const on = draft.kind === 'image' && !pendingDataUrl && draft.image === cf.url;
            return '<button type="button" class="bg-tile' + (on ? ' on' : '') + '" data-x="bgcustom" data-url="' + esc(cf.url) + '">' +
              '<span class="bg-sw bg-sw-img" style="background-image:url(\'' + esc(cf.url).replace(/'/g, '%27') + '\')"></span>' +
              '<span class="bg-lbl">Photo ' + (idx + 1) + '</span>' +
            '</button>';
          }).join('');
          const themeTiles = THEME_FILES.map((tf) => {
            const on = draft.kind === 'theme' && !pendingDataUrl && draft.image === tf.url;
            return '<button type="button" class="bg-tile' + (on ? ' on' : '') + '" data-x="bgtheme" data-url="' + esc(tf.url) + '">' +
              '<span class="bg-sw bg-sw-img" style="background-image:url(\'' + esc(tf.url).replace(/'/g, '%27') + '\')"></span>' +
              '<span class="bg-lbl">' + esc(tf.name || tf.file || 'Theme') + '</span>' +
            '</button>';
          }).join('');
          const combined = savedTiles + themeTiles;
          if (!combined) {
            return '<div class="bg-empty">No images found yet.<br>Tap <b>Custom Photo</b> below to save one permanently in <b>data/</b>.</div>';
          }
          return combined;
        }
        return BG_LIST.map((p) => '<button type="button" class="bg-tile' + (draft.kind === 'preset' && !pendingDataUrl && draft.id === p.id ? ' on' : '') + '" data-x="bgpick" data-id="' + esc(p.id) + '"><span class="bg-sw" style="background:' + esc(p.swatch) + '"></span><span class="bg-lbl">' + esc(p.name) + '</span></button>').join('');
      };
      const sh = sheet(
        '<div class="sm-head"><h3>' + ic('wallpaper', 18) + ' Chat Background</h3><div class="sm-head-acts">' +
          '<button type="button" class="sm-mini" data-x="bgreset">' + ic('restore', 13) + ' Reset</button>' +
          '<button type="button" class="sm-mini" data-x="bgclose" aria-label="Close">' + ic('close', 15) + '</button>' +
        '</div></div>' +
        '<div class="bg-prev" id="bgPrev">' +
          '<div class="bg-prev-img" id="bgPrevImg"></div>' +
          '<div class="bg-prev-dim" id="bgPrevDim"></div>' +
          '<div class="bg-prev-m">' +
            '<div class="bg-prev-b ot">Kemon acho? Notun backdrop kemon lagche?</div>' +
            '<div class="bg-prev-b me" id="bgPrevMe">Ekdom cool &amp; relaxed lagche!</div>' +
            '<div class="bg-prev-ty"><i></i><i></i><i></i></div>' +
          '</div>' +
        '</div>' +
        '<div class="bg-tabs">' +
          '<button type="button" class="bg-tab' + (bgTab === 'themes' ? ' on' : '') + '" data-x="bgtab" data-tab="themes">Themes (' + totalThemesCount() + ')</button>' +
          '<button type="button" class="bg-tab' + (bgTab === 'presets' ? ' on' : '') + '" data-x="bgtab" data-tab="presets">Gradients</button>' +
        '</div>' +
        '<div class="bg-grid' + (bgTab === 'themes' ? ' bg-themes' : '') + '" id="bgGrid">' + renderGridHtml() + '</div>' +
        '<div class="bg-sl"><span>Blur</span><input type="range" id="bgBlur" min="0" max="24" step="1" value="' + draft.blur + '"><b id="bgBlurV">' + draft.blur + 'px</b></div>' +
        '<div class="bg-sl"><span>Dim</span><input type="range" id="bgDim" min="0" max="85" step="1" value="' + draft.dim + '"><b id="bgDimV">' + draft.dim + '%</b></div>' +
        '<div class="bg-acts">' +
          '<label class="pill" style="background:var(--s2);color:var(--tx);border:1px solid var(--ln)">' + ic('upload', 15) + ' Custom Photo<input type="file" id="bgFile" accept="image/*" class="hide"></label>' +
          '<button type="button" class="pill pri" data-x="bgsave">' + ic('check', 15) + ' Apply Theme</button>' +
        '</div>',
        'bg-sheet',
        {
          bgclose: () => closeSheet(),
          bgtab: (t) => {
            bgTab = t.dataset.tab === 'presets' ? 'presets' : 'themes';
            syncGrid();
          },
          bgtheme: (t) => {
            const url = t.dataset.url || '';
            if (!isSafeBgUrl(url)) return;
            pendingDataUrl = null;
            draft = Object.assign({}, draft, { kind: 'theme', id: 'theme', image: url });
            syncPrev();
          },
          bgcustom: (t) => {
            const url = t.dataset.url || '';
            if (!isSafeBgUrl(url)) return;
            pendingDataUrl = null;
            draft = Object.assign({}, draft, { kind: 'image', id: 'custom', image: url });
            syncPrev();
          },
          bgpick: (t) => {
            pendingDataUrl = null;
            draft = Object.assign({}, draft, { kind: 'preset', id: t.dataset.id, image: null });
            syncPrev();
          },
          bgreset: async () => {
            closeSheet();
            c.theme.bg = cleanBgObj(null);
            c._bgSig = '';
            c.applyBg();
            await setThread({ bgReset: true });
            toast('Background reset');
          },
          bgsave: async () => {
            const payload = pendingDataUrl
              ? { bg: { kind: 'image', imageData: pendingDataUrl, blur: draft.blur, dim: draft.dim } }
              : { bg: draft };
            closeSheet();
            c.theme.bg = pendingDataUrl ? Object.assign({}, draft, { kind: 'image', image: pendingDataUrl }) : draft;
            c._bgSig = '';
            c.applyBg();
            const resp = await setThread(payload);
            if (resp && resp.bg) {
              c.theme.bg = cleanBgObj(resp.bg);
              c._bgSig = '';
              c.applyBg();
              if (c.theme.bg.kind === 'image' && c.theme.bg.image && !CUSTOM_BG_FILES.some((x) => x.url === c.theme.bg.image)) {
                CUSTOM_BG_FILES.unshift({ id: 'cbg_' + Date.now(), name: 'Saved', file: c.theme.bg.image.split('/').pop(), url: c.theme.bg.image });
              }
            }
            toast('Chat background updated');
          },
        }
      );
      const syncGrid = () => {
        const g = sh.querySelector('#bgGrid');
        if (g) {
          g.className = 'bg-grid' + (bgTab === 'themes' ? ' bg-themes' : '');
          g.innerHTML = renderGridHtml();
        }
        sh.querySelectorAll('.bg-tab').forEach((b) => {
          b.classList.toggle('on', b.dataset.tab === bgTab);
          if (b.dataset.tab === 'themes') b.textContent = 'Themes (' + totalThemesCount() + ')';
        });
      };
      const syncPrev = () => {
        const st = bgLayerStyle(pendingDataUrl ? Object.assign({}, draft, { kind: 'image', image: pendingDataUrl }) : draft);
        const im = sh.querySelector('#bgPrevImg'), dm = sh.querySelector('#bgPrevDim'), meB = sh.querySelector('#bgPrevMe');
        if (im) {
          im.style.backgroundImage = st.bgCss;
          im.style.filter = st.blur > 0 ? 'blur(' + st.blur + 'px)' : 'none';
          im.style.transform = st.blur > 0 ? 'scale(' + (1 + st.blur * 0.015).toFixed(3) + ')' : 'none';
        }
        if (dm) dm.style.background = st.dimCss;
        if (meB) meB.style.background = c.theme.color || '#0084ff';
        sh.querySelectorAll('#bgGrid .bg-tile').forEach((b) => {
          const isOn = !pendingDataUrl && (
            b.dataset.x === 'bgtheme'
              ? (draft.kind === 'theme' && b.dataset.url === draft.image)
              : b.dataset.x === 'bgcustom'
                ? (draft.kind === 'image' && b.dataset.url === draft.image)
                : (draft.kind === 'preset' && b.dataset.id === draft.id)
          );
          b.classList.toggle('on', isOn);
        });
        sh.querySelector('#bgBlurV').textContent = draft.blur + 'px';
        sh.querySelector('#bgDimV').textContent = draft.dim + '%';
      };
      api('/api/chat/themes').then((j) => {
        if (j) {
          if (Array.isArray(j.themes)) THEME_FILES = j.themes;
          if (Array.isArray(j.customBgs)) CUSTOM_BG_FILES = j.customBgs;
          if (sh.isConnected) syncGrid();
        }
      }).catch(() => {});
      sh.querySelector('#bgBlur').addEventListener('input', (e) => { draft.blur = Number(e.target.value) || 0; syncPrev(); });
      sh.querySelector('#bgDim').addEventListener('input', (e) => { draft.dim = Number(e.target.value) || 0; syncPrev(); });
      sh.querySelector('#bgFile').addEventListener('change', async (e) => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        const rawBg = /^image\/(gif|heic|heif|avif|bmp)$/i.test(f.type) || /\.(gif|heic|heif|avif|bmp)$/i.test(f.name || '') || f.size > 1500 * 1024;
        try {
          if (rawBg) {
            const up = await uploadChatFile(f, 'image', 'bg');
            pendingDataUrl = null;
            draft = Object.assign({}, draft, { kind: 'image', id: 'custom', image: up.url });
          } else {
            try {
              pendingDataUrl = await fit(f, { max: 1600, q: 0.86 });
              draft = Object.assign({}, draft, { kind: 'image', id: 'custom' });
            } catch (_) {
              const up = await uploadChatFile(f, 'image', 'bg');
              pendingDataUrl = null;
              draft = Object.assign({}, draft, { kind: 'image', id: 'custom', image: up.url });
            }
          }
          syncPrev();
        } catch (er) { if (er && er.message !== 'Upload cancelled') toast(er.message); }
      });
      syncPrev();
    }
    c.openBgStudio = openBgStudio;
    c.openFxPicker = openFxPicker;
    c.renderMsgs = renderMsgs;
    c.getFxName = () => {
      const fxMap = getFxMap();
      return (c.fx && fxMap[c.fx] ? (fxMap[c.fx].name + ' (Next message)') : 'Per message');
    };

    async function setThread(patch) { try { const r = await api('/api/chat/thread-settings', Object.assign({ with: c.u }, patch)); c.rev = ''; kick(); return r; } catch (e) { toast(e.message); return null; } }
    c.setThread = setThread;
    c.acts = {
      back, loadmoreolder: () => loadOlder(), prof: () => (c.other.group ? openInfo(c) : openProfile(c.u)), info: () => openInfo(c), bg: () => openBgStudio(),
      upcancel: (t) => {
        const tid = t && t.dataset && t.dataset.tid;
        if (tid && pendingUploads.has(tid)) {
          const ent = pendingUploads.get(tid);
          if (ent.xhr) { try { ent.xhr.abort(); } catch (e) {} }
          if (ent.prevUrl) { try { URL.revokeObjectURL(ent.prevUrl); } catch (e) {} }
          pendingUploads.delete(tid);
          c.pend = c.pend.filter((y) => y.id !== tid);
          renderMsgs();
          return;
        }
        if (activeUploadXhr) { try { activeUploadXhr.abort(); } catch (e) {} activeUploadXhr = null; }
        setUploadProgress(false, '', 0);
      },
      upretry: (t) => {
        const tid = t && t.dataset && t.dataset.tid;
        if (!tid || !pendingUploads.has(tid)) return;
        const ent = pendingUploads.get(tid);
        if (ent.prevUrl) { try { URL.revokeObjectURL(ent.prevUrl); } catch (e) {} }
        pendingUploads.delete(tid);
        c.pend = c.pend.filter((y) => y.id !== tid);
        renderMsgs();
        if (ent.kind === 'photo') sendPhotoNow(ent.file, ent.opts);
        else if (ent.kind === 'url') sendKeyboardMediaUrl({ url: ent.url });
        else sendVideoNow(ent.file, ent.meta, null);
      },
      updiscard: (t) => {
        const tid = t && t.dataset && t.dataset.tid;
        if (!tid) return;
        const ent = pendingUploads.get(tid);
        if (ent && ent.prevUrl) { try { URL.revokeObjectURL(ent.prevUrl); } catch (e) {} }
        pendingUploads.delete(tid);
        c.pend = c.pend.filter((y) => y.id !== tid);
        renderMsgs();
      },
      ludo: () => { if (c.other.group) return toast('Ludo is 1v1 only'); if (!c.friends) return toast('Connect first to play'); openLudo({ to: c.u }); },
      ludocard: (t) => { if (t.dataset.st === 'done') openLudo({ to: c.u, bet: t.dataset.bet }); else openLudo({ game: t.dataset.g }); },
      militia: () => { if (c.other.group) return toast('Sky Militia is 1v1 only'); if (!c.friends) return toast('Connect first to play'); openMilitia({ to: c.u }); },
      militiacard: (t) => { if (t.dataset.st === 'done') openMilitia({ to: c.u, map: t.dataset.map, kills: t.dataset.kills, bet: t.dataset.bet }); else openMilitia({ game: t.dataset.g }); },
      shwatch: (t) => { try { openShortChat(JSON.parse(decodeURIComponent(t.dataset.sh || ''))); } catch (e) { toast('Invalid Short card'); } },
      shopen: (t, ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        try {
          const sh = JSON.parse(decodeURIComponent(t.dataset.sh || ''));
          if (isChatOverlayParent()) window.parent.postMessage({ atShorts: 'open', atSocialMedia: 'open', url: sh.url, item: sh }, location.origin);
          else openShortChat(sh);
        } catch (e) { toast('Invalid Short card'); }
      },
      pic: () => { c.clearKbPin(false); if (document.activeElement === inp.el) inp.blur(); const x = q('.fil'); if (x) { try { x.value = ''; } catch (_) {} x.click(); } },
      cam: () => openCameraPicker(),
      rec: () => { if (!c.rec) startRec(); }, recsend: () => stopRec(false), reccancel: () => stopRec(true),
      recpause: () => { if (c.rec) c.rec.togglePause(); }, recprev: () => { if (c.rec) c.rec.togglePreview(); },
      vspd: (t) => vcycleSpeed(t),
      aa: openStyles, fxpick: openFxPicker, like: () => { sendText(c.theme.emoji, true, true); }, sendm: () => doSend(true), cancelctx: () => { const k = kbPinned && !userDismissedKb; stopReply(); stopEdit(); if (k) keepFocusSync(true); },
      playvid: (t) => startInlineVid(t),
      closevid: (t, e) => { if (e && e.stopPropagation) e.stopPropagation(); stopInlineVid(); },
      viewvid: (t) => viewer(t.dataset.src, 'video', t.dataset.nm || ''),
      panel: () => {
        clearTimeout(panelT);
        c.panel = !c.panel;
        if (!c.panel) {
          drawPanel();
          requestAnimationFrame(() => inp.focus(true));
          return;
        }
        c.clearKbPin(false);
        const kbUp = window.innerHeight < screen.height - 200;
        inp.blur();
        const show = () => {
          window.removeEventListener('resize', onRs);
          clearTimeout(panelT);
          if (c.panel && !c._closed) { drawPanel(); if (c.stick) c.scrollBottom(); }
        };
        const onRs = () => { if (window.innerHeight >= screen.height - 200) show(); };
        if (!kbUp) return show();
        window.addEventListener('resize', onRs);
        panelT = setTimeout(show, 450);
      },
      pt: (t) => { c.pt = t.dataset.t; drawPanel(); }, pk: (t) => { c.favOnly = false; c.pk = Number(t.dataset.i); drawPanel(); }, favtab: () => { if (c.pt === 'gif') { c.pt = 'stk'; c.favOnly = true; c.stkQ = ''; } else { c.favOnly = !c.favOnly; c.stkQ = ''; } drawPanel(); },
      emo: (t) => { const s = inp.selectionStart || inp.value.length, e = inp.selectionEnd || s, em = t.dataset.e; inp.value = inp.value.slice(0, s) + em + inp.value.slice(e); inp.selectionStart = inp.selectionEnd = s + em.length; trackEmoUse(em); refreshEmoRecentDom(); onInput(); },
      emoclr: () => { c.emoQ = ''; drawPanel(); const es = q('.emo-search'); if (es) es.focus(); },
      ecat: (t) => {
        const catId = t.dataset.cat;
        c.emoCat = catId;
        if (String(c.emoQ || '').trim()) { c.emoQ = ''; drawPanel(); }
        const sc = q('.emo-scroll');
        if (sc) {
          const target = sc.querySelector('.emo-sec[data-ecat="' + catId + '"]');
          if (target) sc.scrollTop = Math.max(0, target.offsetTop - 4);
        }
        q('.panel').querySelectorAll('.emo-cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === catId));
      },
      makestk: () => {
        c.panel = false; drawPanel();
        openStickerMakerStudio();
      },
      gif: (t) => {
        const id = t.dataset.id || '';
        const url = t.dataset.url || '';
        const name = t.dataset.nm || 'GIF';
        if (id) trackStkUse(id);
        if (id && !/^kb_/.test(id)) sendMedia({ gifId: id, gifUrl: url, gifName: name });
        else if (url) sendMedia({ gifUrl: url, gifName: name });
      },
      favgif: (t, ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const added = toggleStkFav({
          id: t.dataset.id,
          kind: 'gif',
          url: t.dataset.url || '',
          cachedUrl: t.dataset.curl || t.dataset.url || '',
          name: t.dataset.nm || 'GIF',
        });
        t.classList.toggle('on', added);
        t.innerHTML = ic(added ? 'star' : 'starO', 13);
        toast(added ? 'Added to Favorites' : 'Removed from Favorites');
      },
      fav: (t, ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const found = getStickerById(t.dataset.id);
        const kind = (t.dataset.kind || favKindOf(found) || favKindOf({ id: t.dataset.id }));
        const ref = found ? Object.assign({}, found, { kind }) : {
          id: t.dataset.id,
          kind,
          url: t.dataset.url || '',
          cachedUrl: t.dataset.curl || '',
          emoji: t.dataset.em || '',
          name: t.dataset.nm || '',
        };
        const added = toggleStkFav(ref);
        toast(added ? 'Added to Favorites' : 'Removed from Favorites');
        drawPanel();
      },
      delstk: (t, ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const id = t.dataset.id;
        confirmBox('Delete sticker?', 'This removes it from your custom stickers.', 'Delete', async () => {
          try {
            await api('/api/chat/custom-sticker/' + encodeURIComponent(id), null, 'DELETE');
            const j = await api('/api/chat/stickers');
            S.lib = j;
            const p = readStkPrefs();
            p.favorites = p.favorites.filter((f) => f.id !== id);
            p.recent = p.recent.filter((x) => x !== id);
            delete p.counts[id];
            writeStkPrefs(p, true);
            toast('Sticker deleted');
            drawPanel();
          } catch (e) { toast(e.message); }
        }, true);
      },
      stk: (t) => {
        const id = t.dataset.id;
        trackStkUse(id);
        const url = t.dataset.url || '';
        const nm = t.dataset.nm || 'Sticker';
        if (id && !/^kbs_/.test(id)) sendMedia({ stickerId: id, stickerUrl: url, stickerName: nm });
        else if (url) sendMedia({ stickerUrl: url, stickerName: nm });
      },
      view: (t) => viewer(t.dataset.src), vplay: (t) => vplay(t), jump: (t) => jump(t.dataset.id), rxs: (t) => showRx(t.dataset.id),
      csearch: () => { if (window.ATSmartInbox) window.ATSmartInbox.openSearchBar(el, () => c.msgs, jump); },
      pollnew: () => {
        if (!window.ATSmartInbox) return;
        window.ATSmartInbox.openPollSheet(sheet, closeSheet, async (pl) => {
          const targetU = c.u || (c.other && c.other.username) || '';
          try {
            const r = await api('/api/chat/poll/create', Object.assign({ with: targetU, to: targetU }, pl));
            if (r && r.message) {
              if (!Array.isArray(c.msgs)) c.msgs = [];
              if (!c.msgs.some((x) => x && x.id === r.message.id)) c.msgs.push(r.message);
              c.stick = true;
              renderMsgs();
              snapBottom();
            }
            c.rev = ''; kick();
          } catch (e) { toast(e.message); }
        });
      },
      vtx: (t) => {
        const id = t.dataset.id;
        const m = c.msgs.find((x) => x.id === id);
        if (!m) return;
        if (m.transcript) return toast('Already transcribed');
        if (!window.ATSmartInbox) return;
        toast('Listening for transcript…');
        window.ATSmartInbox.transcribeVoiceLive((txt) => { m.transcript = txt; }, async (err, txt) => {
          if (err && !txt) return toast(err.message);
          if (!txt) return toast('No speech detected');
          try { await api('/api/chat/transcript', { with: c.u, id, transcript: txt }); m.transcript = txt; c.rev = ''; renderMsgs(); toast('Transcript saved'); } catch (e) { toast(e.message); }
        });
      },
      acc: () => respond(c.requestId || '', true), dec: () => respond(c.requestId || '', false),
      req: async () => { await addFriend(c.u); c.rev = ''; kick(); },
      unblock: async () => { try { await api('/api/chat/block', { user: c.u, block: false }); c.rev = ''; kick(); } catch (e) { toast(e.message); } },
    };
    el.addEventListener('click', async (ev) => {
      const po = ev.target && ev.target.closest && ev.target.closest('[data-poll-msg][data-poll-opt]');
      if (po) {
        const targetU = c.u || (c.other && c.other.username) || '';
        const msgId = po.dataset.pollMsg;
        const optId = po.dataset.pollOpt;
        try {
          const r = await api('/api/chat/poll/vote', { with: targetU, to: targetU, id: msgId, optionId: optId });
          if (r && r.poll && Array.isArray(c.msgs)) {
            const targetMsg = c.msgs.find((x) => x && x.id === msgId);
            if (targetMsg) { targetMsg.poll = r.poll; renderMsgs(); }
          }
          c.rev = ''; kick();
        } catch (e) { toast(e.message); }
        return;
      }
      const unp = ev.target && ev.target.closest && ev.target.closest('[data-pin-toggle]');
      if (unp) {
        ev.stopPropagation();
        try { const r = await api('/api/chat/pin', { with: c.u, id: unp.dataset.pinToggle }); c.pinned = r.pinned || []; c.rev = ''; kick(); } catch (e) { toast(e.message); }
        return;
      }
      const jp = ev.target && ev.target.closest && ev.target.closest('[data-pin-jump]');
      if (jp) jump(jp.dataset.pinJump);
    });
    if (window.ATSmartInbox) window.ATSmartInbox.ensureStyles();
    if (!c.hydrated && window.ATOffline && window.ATOffline.getMessages) {
      window.ATOffline.getMessages(c.u).then((rec) => {
        if (rec && !c.hydrated && Array.isArray(rec.messages) && rec.messages.length) {
          c.msgs = rec.messages;
          c.pinned = rec.pinned || [];
          c.disappearMs = rec.disappearMs || 0;
          c.hydrated = true;
          renderMsgs();
        }
      }).catch(() => {});
    }
    const origApply = c.apply;
    c.apply = (p) => { if (p.requestId !== undefined) c.requestId = p.requestId; origApply(p); };
    if (th && th.unread) c.stick = true;
    // Immediately kick background sync (using rev so server sends delta only when changed)
    kick();
    return c;
  }

  // ---------- chat info ----------
  function openInfo(c) {
    const draw = () => {
      const o = c.other, t = c.theme, imgs = c.msgs.filter((m) => m.image && !m.deleted).slice(-9).reverse(), vids = c.msgs.filter((m) => m.video && !m.deleted).slice(-6).reverse();
      if (o.group) return '<div class="bar"><button class="ib t" data-x="back" aria-label="Back">' + ic('back') + '</button><b class="grow">Group</b></div><div class="scroll"><div class="center">' + av(o, 96) + '<h2>' + esc(o.title) + '</h2><p>' + esc(o.sub) + '</p></div><div class="pacts"><button class="pill" data-x="mute">' + (t.muted ? 'Unmute' : 'Mute') + '</button></div><h4>Members</h4>' +
        (o.members || []).map((x) => '<div class="th" data-prof="' + esc(x.username) + '">' + av(x, 48, x.online) + '<div class="mid"><b>' + esc(x.title) + '</b><span>💰 ' + mfmt(x.money) + (x.username === o.owner ? ' · Admin' : '') + '</span></div></div>').join('') +
        '<div class="sr" data-x="color"><span class="ico" style="background:' + esc(t.color) + '"></span><span class="grow">Theme color</span></div><div class="sr" data-x="bg"><span class="ico">' + ic('wallpaper', 20) + '</span><span class="grow">Chat background</span></div><div class="sr" data-x="fxinfo"><span class="ico">' + ic('sparkles', 20) + '</span><span class="grow">Text effects<small>' + esc((c.getFxName ? c.getFxName() : 'Off') + ' · 30 SVG effects') + '</small></span></div><div class="sr" data-x="disappear"><span class="ico">⏳</span><span class="grow">Disappearing messages<small>' + (c.disappearMs === 86400000 ? '24 hours' : c.disappearMs === 604800000 ? '7 days' : 'Off') + '</small></span></div><div class="sr" data-x="ludo"><span class="ico">' + ic('dice', 20) + '</span><span class="grow">Play Ludo</span></div><div class="sr" data-x="militia"><span class="ico">' + ic('target', 20) + '</span><span class="grow">Play Sky Militia</span></div><div class="sr" data-x="emoji"><span class="ico">' + esc(t.emoji || '👍') + '</span><span class="grow">Quick reaction<small>No text effect · Tap to pick emoji</small></span></div>' +
        (imgs.length ? '<h4>Shared photos</h4><div class="photos">' + imgs.map((m) => '<img src="' + esc(m.image) + '" data-x="view" data-src="' + esc(m.image) + '" alt="">').join('') + '</div>' : '') +
        (vids.length ? '<h4>Shared videos</h4><div class="vids-grid">' + vids.map((m) => '<button type="button" class="vids-tile" data-x="viewvid" data-src="' + esc(m.video) + '" data-nm="' + esc(m.videoName || 'Video') + '">' + (m.videoPoster ? '<img src="' + esc(m.videoPoster) + '" alt="">' : '<video preload="metadata" muted src="' + esc(m.video) + '#t=0.001"></video>') + '<span>' + ic('play', 20) + '</span></button>').join('') + '</div>' : '') +
        '<div class="sr" data-x="clear"><span class="ico">' + ic('trash', 20) + '</span><span class="grow">Clear chat for me</span></div></div>';
      return '<div class="bar"><button class="ib t" data-x="back" aria-label="Back">' + ic('back') + '</button><b class="grow">Details</b></div><div class="scroll"><div class="center"><div data-x="prof" style="cursor:pointer">' + av(o, 96, o.online) + '</div><h2>' + esc(o.title) + '</h2><p>' + esc(statusText(o) || '@' + o.username) + '</p></div>' +
        '<div class="pacts"><button class="pill" data-x="prof">Profile</button><button class="pill" data-x="mute">' + (t.muted ? 'Unmute' : 'Mute') + '</button></div>' +
        '<div class="sr" data-x="nick"><span class="ico">' + ic('edit', 20) + '</span><span class="grow">Nicknames</span></div>' +
        '<div class="sr" data-x="color"><span class="ico" style="background:' + esc(t.color) + '"></span><span class="grow">Theme color</span></div>' +
        '<div class="sr" data-x="bg"><span class="ico">' + ic('wallpaper', 20) + '</span><span class="grow">Chat background</span></div>' +
        '<div class="sr" data-x="fxinfo"><span class="ico">' + ic('sparkles', 20) + '</span><span class="grow">Text effects<small>' + esc((c.getFxName ? c.getFxName() : 'Per message') + ' · 30 SVG effects') + '</small></span></div>' +
        '<div class="sr" data-x="disappear"><span class="ico">⏳</span><span class="grow">Disappearing messages<small>' + (c.disappearMs === 86400000 ? '24 hours' : c.disappearMs === 604800000 ? '7 days' : 'Off') + '</small></span></div>' +
        '<div class="sr" data-x="ludo"><span class="ico">' + ic('dice', 20) + '</span><span class="grow">Play Ludo</span></div>' +
        '<div class="sr" data-x="militia"><span class="ico">' + ic('target', 20) + '</span><span class="grow">Play Sky Militia</span></div>' +
        '<div class="sr" data-x="emoji"><span class="ico">' + esc(t.emoji || '👍') + '</span><span class="grow">Quick reaction<small>No text effect · Tap to pick emoji</small></span></div>' +
        (imgs.length ? '<h4>Shared photos</h4><div class="photos">' + imgs.map((m) => '<img src="' + esc(m.image) + '" data-x="view" data-src="' + esc(m.image) + '" alt="">').join('') + '</div>' : '') +
        (vids.length ? '<h4>Shared videos</h4><div class="vids-grid">' + vids.map((m) => '<button type="button" class="vids-tile" data-x="viewvid" data-src="' + esc(m.video) + '" data-nm="' + esc(m.videoName || 'Video') + '">' + (m.videoPoster ? '<img src="' + esc(m.videoPoster) + '" alt="">' : '<video preload="metadata" muted src="' + esc(m.video) + '#t=0.001"></video>') + '<span>' + ic('play', 20) + '</span></button>').join('') + '</div>' : '') +
        '<div class="sr" data-x="clear"><span class="ico">' + ic('trash', 20) + '</span><span class="grow">Clear chat for me</span></div>' +
        '<div class="sr" data-x="block" style="color:#f02849"><span class="ico">' + ic('block', 20) + '</span><span class="grow">' + (c.iBlocked ? 'Unblock' : 'Block') + '</span></div></div>';
    };
    const ent = pushPage('info', draw(), null, {});
    ent.el.style.setProperty('--c', c.theme.color);
    const redraw = () => { ent.el.innerHTML = draw(); ent.el.style.setProperty('--c', c.theme.color); };
    ent.onTick = redraw;
    ent.acts = {
      back, prof: () => openProfile(c.u), view: (t) => viewer(t.dataset.src), viewvid: (t) => viewer(t.dataset.src, 'video', t.dataset.nm || ''),
      bg: () => { if (c.openBgStudio) c.openBgStudio(); },
      fxinfo: () => { if (c.openFxPicker) c.openFxPicker(() => redraw()); },
      ludo: () => { if (c.acts && c.acts.ludo) c.acts.ludo(); },
      militia: () => { if (c.acts && c.acts.militia) c.acts.militia(); },
      disappear: () => {
        if (!window.ATSmartInbox) return;
        window.ATSmartInbox.openDisappearSheet(sheet, closeSheet, c.disappearMs || 0, async (ms) => {
          try { await c.setThread({ disappearMs: ms }); c.disappearMs = ms; redraw(); toast(ms ? 'Disappearing messages updated' : 'Disappearing messages off'); } catch (e) { toast(e.message); }
        });
      },
      mute: async () => { c.theme.muted = !c.theme.muted; await c.setThread({ muted: c.theme.muted }); redraw(); },
      nick: () => {
        const me = S.me.username, n = c.theme.nicknames || {};
        sheet('<h3>Nicknames</h3><label class="tagp">Yours</label><input class="f" id="n1" maxlength="30" value="' + esc(n[me] || '') + '" placeholder="' + esc(S.me.displayName) + '"><label class="tagp">' + esc(c.other.displayName) + '</label><input class="f" id="n2" maxlength="30" value="' + esc(n[c.u] || '') + '" placeholder="' + esc(c.other.displayName) + '"><div class="pacts"><button class="pill pri" data-x="go">Save</button></div>', '', {
          go: async () => { const body = {}; body[me] = $('#n1').value; body[c.u] = $('#n2').value; closeSheet(); await c.setThread({ nicknames: body }); setTimeout(redraw, 400); },
        });
      },
      color: () => sheet('<h3>Theme color</h3><div class="cols">' + COLORS.map((x) => '<button data-x="pick" data-c="' + x + '" style="background:' + x + '" class="' + (x === c.theme.color ? 'sel' : '') + '" aria-label="' + x + '"></button>').join('') + '</div>', '', {
        pick: async (t) => { closeSheet(); c.theme.color = t.dataset.c; c.el.style.setProperty('--c', t.dataset.c); redraw(); await c.setThread({ color: t.dataset.c }); },
      }),
      emoji: () => {
        const cur = c.theme.emoji || '👍';
        const saveEmoji = async (raw) => {
          const em = String(raw || '').trim();
          if (!isEmojiClient(em)) return toast('Please enter a valid emoji');
          closeSheet();
          c.theme.emoji = em;
          if (c._syncLike) c._syncLike();
          if (c.renderMsgs) c.renderMsgs();
          redraw();
          await c.setThread({ emoji: em });
        };
        const sh = sheet(
          '<h3>Quick reaction</h3>' +
          '<div class="qr-cur">Current: <span id="qrCur"></span></div>' +
          '<div class="eg">' + QUICK.map((e) => emoBtnHtml(e, 'pick')).join('') + '</div>' +
          '<label class="tagp">Or use any emoji</label>' +
          '<div class="qr-row"><input class="f" id="qrInp" maxlength="24" autocomplete="off" placeholder="Type or paste any emoji" value="' + esc(cur) + '"><button type="button" class="pill pri" data-x="qrsave">Save</button></div>',
          '',
          {
            pick: (t) => saveEmoji(t.dataset.e),
            qrsave: () => { const el = sh.querySelector('#qrInp'); saveEmoji(el ? el.value : ''); },
          }
        );
        renderEmoInto(sh.querySelector('#qrCur'), cur);
        const qrInp = sh.querySelector('#qrInp');
        if (qrInp) qrInp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveEmoji(qrInp.value); } });
        bindEmoImgs(sh);
      },
      clear: () => confirmBox('Clear chat?', 'Messages are removed for you only.', 'Clear', async () => { try { await api('/api/chat/clear', { with: c.u }); c.rev = ''; kick(); toast('Chat cleared'); } catch (e) { toast(e.message); } }, true),
      block: () => {
        const nowBlocked = c.iBlocked;
        confirmBox(nowBlocked ? 'Unblock?' : 'Block ' + c.other.title + '?', nowBlocked ? 'You can message each other again.' : 'Neither of you can message the other.', nowBlocked ? 'Unblock' : 'Block', async () => { try { await api('/api/chat/block', { user: c.u, block: !nowBlocked }); c.rev = ''; kick(); setTimeout(redraw, 500); } catch (e) { toast(e.message); } }, !nowBlocked);
      },
    };
    return ent;
  }

  // ---------- ludo & sky militia ----------
  function openLudo(o) {
    o = o || {};
    const q = ['embed=1'];
    if (o.game) q.push('game=' + encodeURIComponent(o.game));
    if (o.to) q.push('to=' + encodeURIComponent(o.to));
    if (o.bet) q.push('bet=' + encodeURIComponent(o.bet));
    pushPage('ludo', '<iframe class="lf" title="Ludo" allow="autoplay" src="' + (o.game || o.to ? '/ludo' : '/games') + '?' + q.join('&') + '"></iframe>', null, { onClose: () => kick() });
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.ludo === 'money' || e.data.militia === 'money' || e.data.games === 'money') { kick(); return; }
    if (e.data.ludo !== 'close') return;
    const top = S.stack[S.stack.length - 1];
    if (top && top.kind === 'ludo') back();
  });

  function openMilitia(o) {
    o = o || {};
    const q = ['embed=1'];
    if (o.game) q.push('game=' + encodeURIComponent(o.game));
    if (o.to) q.push('to=' + encodeURIComponent(o.to));
    if (o.map != null) q.push('map=' + encodeURIComponent(o.map));
    if (o.kills != null) q.push('kills=' + encodeURIComponent(o.kills));
    if (o.bet) q.push('bet=' + encodeURIComponent(o.bet));
    pushPage('militia', '<iframe class="lf" title="Sky Militia" allow="autoplay; fullscreen" src="/militia?' + q.join('&') + '"></iframe>', null, { onClose: () => kick() });
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.militia !== 'close') return;
    const top = S.stack[S.stack.length - 1];
    if (top && top.kind === 'militia') back();
  });

  // ---------- sync (visibility-aware for minimal CPU/battery/network) ----------
  function detect(list) {
    const me = S.me.username;
    list.forEach((t) => {
      const l = t.last, k = t.other.username;
      if (!l || S.seen[k] === l.id) return;
      S.seen[k] = l.id;
      if (S.boot || l.from === me || t.muted) return;
      const c = topChat(), viewing = c && c.u === k && !document.hidden;
      if (viewing) return;
      if (S.sound) ding();
      if (navigator.vibrate) navigator.vibrate(40);
      banner(t.other, l.preview, () => openChat(k));
      if (document.hidden && window.Notification && Notification.permission === 'granted') { try { new Notification(t.other.title, { body: l.preview, icon: '/icon-192.png', tag: k }); } catch (e) { /* ignore */ } }
    });
  }
  function kick() { clearTimeout(timer); tick(); }
  async function tick() {
    if (polling) { again = true; return; }
    polling = true;
    try {
      const c = topChat();
      const reqLimit = c ? Math.max(300, (c.msgs && c.msgs.length) || 300, c.visibleLimit || 300) : 300;
      const qs = c ? '?with=' + encodeURIComponent(c.u) + '&rev=' + encodeURIComponent(c.rev || '') + '&open=' + (document.hidden ? 0 : 1) + '&limit=' + reqLimit : '';
      const j = await api('/api/m/sync' + qs);
      S.failed = 0; $('#offline').classList.add('hide');
      const nIn = S.reqIn.length;
      if (Array.isArray(j.threads)) S.threads = j.threads;
      if (j.requests) { if (Array.isArray(j.requests.incoming)) S.reqIn = j.requests.incoming; if (Array.isArray(j.requests.outgoing)) S.reqOut = j.requests.outgoing; }
      if (j.money != null) S.me.money = j.money;
      if (!S.boot && S.reqIn.length > nIn) { toast('New message request'); if (S.sound) ding(); }
      detect(j.threads); S.boot = false;
      saveHomeCache();
      renderNav();
      if (S.stack.length) S.homeDirty = true; else drawTab();
      if (c && j.chat && S.stack.includes(c)) {
        const hadMsgs = !!j.chat.messages;
        c.apply(j.chat);
        if (hadMsgs) S.stack.forEach((p) => { if (p.kind === 'info' && p.onTick) p.onTick(); });
      }
    } catch (e) { if (++S.failed >= 2) $('#offline').classList.remove('hide'); }
    polling = false;
    const activeTc = topChat();
    const d = document.hidden ? 18000 : activeTc ? ((activeTc.typing || (activeTc.pend && activeTc.pend.length)) ? 1000 : 1800) : 5000;
    clearTimeout(timer); timer = setTimeout(tick, again ? 80 : d); again = false;
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const homeLink = e.target && e.target.closest ? e.target.closest('a#hMusic, a[href="/"]') : null;
    if (homeLink && isChatOverlayParent() && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof CAF === 'object' && CAF) CAF.yieldAll('back-to-home');
      try { window.parent.postMessage({ type: 'at-close-chat' }, location.origin); } catch (_) {}
      return;
    }
    const vidLink = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (vidLink && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)) {
      const href = vidLink.getAttribute('href') || '';
      const sm = parseSocialVideoLink(href);
      if (sm) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof CAF === 'object' && CAF) CAF.yieldAll('open-video');
        if (isChatOverlayParent()) {
          try { window.parent.postMessage({ atSocialMedia: 'open', url: sm.url, platform: sm.platform }, location.origin); } catch (_) {}
        } else {
          location.href = '/?open=' + encodeURIComponent(sm.url);
        }
        return;
      }
    }
    if (Date.now() - S.sup < 350) return;
    const t = e.target.closest('[data-x],[data-open],[data-prof],[data-addf],[data-accept],[data-decline],[data-cancel],[data-tab]');
    if (!t) return;
    const d = t.dataset;
    if (d.addf) { e.stopPropagation(); return addFriend(d.addf); }
    if (d.accept) { e.stopPropagation(); return respond(d.accept, true); }
    if (d.decline) { e.stopPropagation(); return respond(d.decline, false); }
    if (d.cancel) { e.stopPropagation(); return cancelReq(d.cancel); }
    if (d.x) {
      let acts;
      if (S.sheet && S.sheet.contains(t)) acts = S.sheetActs;
      else { const ent = S.stack.find((p) => p.el.contains(t)); acts = ent ? ent.acts : HOME; }
      const fn = acts && acts[d.x]; if (fn) fn(t, e);
      return;
    }
    if (d.open) return openChat(d.open);
    if (d.prof) return openProfile(d.prof);
    if (d.tab) return setTab(d.tab);
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.set) {
      const k = t.dataset.set;
      if (k === 'sound') { S.sound = t.checked; LS.set('sound', S.sound); }
      else if (k === 'notif') { if (t.checked && window.Notification) { const r = await Notification.requestPermission(); t.checked = r === 'granted'; if (r !== 'granted') toast('Notifications are blocked in browser settings'); } }
      else if (k === 'pushNotif') {
        if (!window.ATPush) { t.checked = false; return; }
        try {
          if (t.checked) { await window.ATPush.subscribe(); S.pushOn = true; toast('Background push alerts enabled'); }
          else { await window.ATPush.unsubscribe(); S.pushOn = false; toast('Background push alerts turned off'); }
        } catch (er) { t.checked = !t.checked; toast(er.message); }
      }
      else { try { const body = {}; body[k] = t.checked; S.me = (await api('/api/profile', body)).me; } catch (er) { toast(er.message); t.checked = !t.checked; } }
    } else if (t.hasAttribute && t.hasAttribute('data-font')) { S.pref.font = t.value; LS.set('font', t.value); applyPrefs(); }
  });
  let st;
  $('#hs').addEventListener('input', (e) => {
    S.q = e.target.value.trim(); clearTimeout(st);
    if (!S.q) { S.found = []; drawTab(true); return; }
    drawTab(true);
    st = setTimeout(async () => { try { const j = await api('/api/users/search?q=' + encodeURIComponent(S.q)); if (S.q === e.target.value.trim()) { S.found = j.users; drawTab(true); } } catch (er) { /* ignore */ } }, 250);
  });
  document.addEventListener('contextmenu', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('input,textarea,[contenteditable="true"],[contenteditable=""],.ta,.bub .tx,.rq,.up-notes,[data-mid]')) return;
    const sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    e.preventDefault();
  });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // Rock-solid screen lock: block any unintended background wobble or page drag on mobile
  document.addEventListener('touchmove', (e) => {
    if (!e.target.closest('.cmsgs, #tabc, .scroll, .pbody, .sheet, .ta, textarea, input, [data-scroll], .ar')) {
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.isTrusted !== false) {
      if (S.sheet && !S.sheetLock) closeSheet();
      else if (S.stack.length) back();
      else if (isChatOverlayParent()) {
        try { window.parent.postMessage({ type: 'at-close-chat' }, location.origin); } catch (_) {}
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (typeof CAF === 'object' && CAF) CAF.handleVisibilityChange(true);
    } else {
      kick();
    }
  });
  window.addEventListener('pagehide', () => {
    if (typeof CAF === 'object' && CAF) CAF.yieldAll('pagehide');
  });
  document.addEventListener('touchstart', () => { if (S.ac && S.ac.state === 'suspended') S.ac.resume(); }, { passive: true });
  const appEl = $('#app');
  const inIframe = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (inIframe) document.documentElement.classList.add('in-iframe');
  else if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (vEl && VA.paused) {
          const u = vEl.dataset && vEl.dataset.v;
          if (u) {
            const req = CAF.requestFocus({ owner: 'voice', sourceId: u, streamKey: u, kind: 'audio', backgroundAllowed: true, force: true });
            vFocusTok = req.token;
          }
          VA.play().catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => { CAF.pause(null, { reason: 'media-session' }); });
      navigator.mediaSession.setActionHandler('stop', () => { CAF.yieldAll('media-session-stop'); });
    } catch (e) {}
  }
  function fitApp() {
    if (appEl) {
      appEl.style.top = '0px';
      appEl.style.bottom = '0px';
      appEl.style.height = '100%';
      appEl.style.transform = 'none';
    }
    const focusedInp = !!(document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.isContentEditable));
    if (focusedInp) {
      const c = topChat();
      if (c && c.stick && c.scrollBottom) c.scrollBottom();
    }
  }
  window.addEventListener('resize', fitApp);
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'at-open-chat') {
      if (e.data.u) openByName(e.data.u);
      else resetToHome();
    }
  });
  fitApp();

  // ---------- boot (instant, zero spinner) ----------
  async function openByName(u) {
    const th = S.threads.find((t) => t.other.username.toLowerCase() === String(u).toLowerCase());
    if (th) { openChat(th.other.username); return; }
    try { const p = await api('/api/profile/' + encodeURIComponent(u)); if (p.relation === 'friends') openChat(p.username); else openProfile(p.username); } catch (e) { toast('No user named ' + u); }
  }
  function init() {
    applyPrefs(); fitApp();
    history.replaceState({ p: 0 }, '');
    $('#hMusic').innerHTML = ic('music', 22); $('#hNew').innerHTML = ic('edit', 20); $('#hsIc').innerHTML = ic('search', 20);
    const icons = ['chat', 'people', 'padd', 'person']; $$('#nav .i').forEach((s, i) => { s.innerHTML = ic(icons[i], 24); });
    $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
    hdrAv(); renderNav(); bindAiFab(); drawTab(true);
    S.boot = false;
    if (!S.me.profileDone) openEdit(true);
    const u = BOOT.initialUser || new URLSearchParams(location.search).get('u');
    if (u) {
      history.replaceState({ p: 0 }, '', '/messenger');
      if (S.me.profileDone) openByName(u);
    } else if (S.appUpdate && S.appUpdate.available && S.me.profileDone && !isUpdateDismissed(S.appUpdate)) {
      openAppUpdate(S.appUpdate, false);
    }
    // Start lightweight background sync right away without blocking UI paint
    kick();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (window.ATOffline && window.ATOffline.mountIndicator) {
      window.ATOffline.mountIndicator(() => { kick(); });
    }
    if (window.ATPush && window.ATPush.getStatus) {
      window.ATPush.getStatus().then((st) => { S.pushOn = !!(st && st.enabled); }).catch(() => {});
    }
    if (navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (!ev.data) return;
        if (ev.data.type === 'at-open-chat' && ev.data.u) openByName(ev.data.u);
      });
    }
  }
  init();
}

// ---------- routes & helpers mount ----------
function mountMessenger(app, ctx) {
  if (!app || typeof app.get !== 'function' || typeof app.post !== 'function') {
    throw new Error('mountMessenger(app, ctx) requires an Express app instance');
  }
  const {
    requireAuth,
    sameOriginGuard = (req, res, next) => next(),
    settings = {},
    withEmoji = (s) => s,
    buildShareMeta = () => ({}),
    publicUpdateInfo = () => ({ available: false }),
    logActivity = () => {},
    findUser,
    relationOf = () => 'none',
    isBlocked = () => false,
    fullProfile,
    walletOf = () => 0,
    chats,
    threadKey,
    ensureThread,
    groupOf = () => null,
    pendingReq = () => null,
    bump = () => {},
    persistChats = () => {},
    persistUsers = () => {},
    buildThreads = () => [],
    requestsFor = () => ({ incoming: [], outgoing: [] }),
    chatPayload = () => ({ error: 'Not found' }),
    previewPlain = () => '',
    typingMap = new Map(),
    mediaLib = { byId: new Map() },
    saveDataUrl,
    saveBgDataUrl,
    removeUpload = () => {},
    isEmojiStr = () => false,
    cleanStr = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 120),
    COLOR_RE = /^#[0-9a-fA-F]{6}$/,
    MAX_CHAT_MEDIA_BYTES = 5000 * 1024 * 1024,
    resolveChatMediaUpload,
    isSafeChatMediaUrl = () => false,
    decodeHdr = (v, fb) => (v == null ? fb : String(v)),
    safeResolveInside,
    UPLOADS_DIR = path.join(__dirname, 'data', 'uploads'),
    DATA_DIR = path.join(__dirname, 'data'),
    CHAT_BG_DIR = path.join(DATA_DIR, 'chat-backgrounds'),
    triggerSocialChatReply = () => {},
    AI_BOT_USER = 'social_chat',
    getThemeFiles = () => [],
    getCustomBgFiles = () => [],
  } = ctx || {};

  renderMessenger.setHelpers({
    fullProfile,
    publicUpdateInfo,
    buildThreads,
    requestsFor,
  });

  // ---------- modular client scripts & service worker (strict allowlist) ----------
  const STATIC_MODULES = {
    '/sw.js': { file: 'sw.js', sw: true },
    '/app-offline.js': { file: 'app-offline.js' },
    '/smart-inbox.js': { file: 'smart-inbox.js' },
    '/push-client.js': { file: 'push-client.js' },
  };
  Object.keys(STATIC_MODULES).forEach((routePath) => {
    const spec = STATIC_MODULES[routePath];
    app.get(routePath, (req, res) => {
      const candidates = [
        path.join(__dirname, spec.file),
        path.join(__dirname, 'public', spec.file),
      ];
      const hit = candidates.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
      if (!hit) return res.status(404).type('text/plain').send('Not found');
      res.set('Content-Type', 'application/javascript; charset=utf-8');
      res.set('Cache-Control', spec.sw ? 'no-cache, no-store, must-revalidate' : 'public, max-age=300');
      if (spec.sw) res.set('Service-Worker-Allowed', '/');
      return res.sendFile(hit);
    });
  });

  // ---------- helpers: disappearing messages & push (VAPID env) ----------
  const ALLOWED_DISAPPEAR_MS = new Set([0, 86400000, 604800000]);
  const ALLOWED_TEXT_FX = EFFECT_ALLOWED_SET;
  const filterExpiredMsgs = (list) => {
    const now = Date.now();
    return Array.isArray(list) ? list.filter((m) => !(m && m.expiresAt && m.expiresAt <= now)) : [];
  };
  const getThreadByTarget = (me, targetStr) => {
    const w = String(targetStr || '');
    if (w.startsWith('g_')) {
      const g = groupOf(w.slice(2), me);
      return g ? { thread: g, key: w, isGroup: true, other: { username: w, id: 'g' } } : null;
    }
    const other = findUser(w);
    if (!other || other.id === me.id) return null;
    const key = threadKey(me.username, other.username);
    const t = chats && chats.threads ? chats.threads[key] : null;
    return t && t.friends ? { thread: t, key, isGroup: false, other } : null;
  };
  if (typeof mountEffects === 'function') {
    mountEffects(app, {
      requireAuth,
      withThread,
      getThreadByTarget,
      bump,
      persistChats,
      fs,
      path,
      baseDir: __dirname,
    });
  }
  const toTs = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
    if (typeof v === 'string' && v.trim()) {
      const p = Date.parse(v);
      if (Number.isFinite(p)) return p;
    }
    return 0;
  };
  const visibleThreadMessages = (info, me, baseMsgs) => {
    const t = info.thread || {};
    const baseById = new Map();
    if (Array.isArray(baseMsgs)) {
      baseMsgs.forEach((m) => { if (m && m.id) baseById.set(m.id, m); });
    }
    const tList = Array.isArray(t.messages) ? t.messages : [];
    const bList = Array.isArray(baseMsgs) ? baseMsgs : [];
    let raw = tList.length ? tList : bList;
    if (tList.length && bList.length) {
      const seenIds = new Set();
      for (let i = 0; i < tList.length; i++) {
        if (tList[i] && tList[i].id) seenIds.add(String(tList[i].id));
      }
      const extra = [];
      for (let i = 0; i < bList.length; i++) {
        const bm = bList[i];
        if (bm && (!bm.id || !seenIds.has(String(bm.id)))) extra.push(bm);
      }
      if (extra.length) {
        raw = extra.concat(tList).sort((a, b) => toTs(a && a.t) - toTs(b && b.t));
      }
    }
    const alive = filterExpiredMsgs(raw);
    if (Array.isArray(t.messages) && alive.length < t.messages.length) {
      t.messages = alive;
    }
    const clearedAt = (t.clearedAt && me && Number(t.clearedAt[me.username])) || 0;
    const readKey = !info.isGroup && info.other ? (info.key + '|' + info.other.username) : '';
    const peerReadAt = (readKey && chats && chats.readAt) ? (Number(chats.readAt[readKey]) || 0) : 0;
    const senderCache = new Map();
    const resolveSender = (uname) => {
      if (!uname) return null;
      if (senderCache.has(uname)) return senderCache.get(uname);
      let s = null;
      try {
        const uObj = typeof findUser === 'function' ? findUser(uname) : null;
        if (uObj && typeof fullProfile === 'function') s = fullProfile(uObj);
        else if (uObj) s = { username: uObj.username, displayName: uObj.displayName || uObj.username, title: uObj.displayName || uObj.username, avatar: uObj.avatar || '' };
      } catch (e) {}
      senderCache.set(uname, s);
      return s;
    };
    const out = [];
    for (let i = 0; i < alive.length; i++) {
      const m = alive[i];
      if (!m) continue;
      if (clearedAt && toTs(m.t) <= clearedAt) continue;
      const base = m.id ? baseById.get(m.id) : null;
      if (base) {
        out.push(base);
        continue;
      }
      const copy = Object.assign({}, m);
      if (typeof copy.t !== 'number' || !Number.isFinite(copy.t)) copy.t = toTs(copy.t);
      if (info.isGroup && !copy.sender && copy.from) {
        const s = resolveSender(copy.from);
        if (s) copy.sender = s;
      }
      if (!info.isGroup && me && copy.from === me.username && copy.seen === undefined && peerReadAt) {
        copy.seen = toTs(copy.t) <= peerReadAt;
        copy.delivered = true;
      }
      out.push(copy);
    }
    return out;
  };
  const attachThreadMeta = (payload, me, targetStr, requestedLimit) => {
    if (!payload || payload.error) return payload;
    const info = getThreadByTarget(me, targetStr);
    if (!info) return payload;
    const t = info.thread;
    const clearedAt = (t.clearedAt && me && Number(t.clearedAt[me.username])) || 0;
    const limit = Math.max(Number(requestedLimit) || 300, 50);
    if (Array.isArray(payload.messages)) {
      const allVisible = visibleThreadMessages(info, me, payload.messages);
      const sliced = allVisible.slice(-limit);
      payload.messages = sliced;
      payload.totalMessages = allVisible.length;
      payload.olderCount = Math.max(0, allVisible.length - sliced.length);
      payload.hasOlder = payload.olderCount > 0;
      payload.clearedAt = clearedAt;
    } else if (Array.isArray(t.messages)) {
      const alive = filterExpiredMsgs(t.messages).filter((m) => m && (!clearedAt || toTs(m.t) > clearedAt));
      payload.totalMessages = alive.length;
      payload.clearedAt = clearedAt;
    }
    payload.pinned = Array.isArray(t.pinned) ? t.pinned.slice(0, 10) : [];
    payload.disappearMs = ALLOWED_DISAPPEAR_MS.has(Number(t.disappearMs)) ? Number(t.disappearMs) : 0;
    payload.textFx = '';
    if (payload.theme && typeof payload.theme === 'object') payload.theme.textFx = '';
    return payload;
  };

  let _webPush = null;
  let _webPushReady = false;
  const getWebPush = () => {
    if (_webPushReady) return _webPush;
    _webPushReady = true;
    try {
      const wp = require('web-push');
      const pub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
      const priv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
      const subj = String(process.env.VAPID_SUBJECT || 'mailto:admin@example.com').trim();
      if (wp && pub && priv) {
        wp.setVapidDetails(subj, pub, priv);
        _webPush = wp;
      }
    } catch (e) {
      _webPush = null;
    }
    return _webPush;
  };
  const ensurePushStore = () => {
    if (chats && (!chats.pushSubs || typeof chats.pushSubs !== 'object')) chats.pushSubs = {};
    return (chats && chats.pushSubs) || {};
  };
  const pushStoreKey = (store, username) => {
    const raw = String(username || '').trim();
    if (!raw) return '';
    if (Array.isArray(store[raw])) return raw;
    const lower = raw.toLowerCase();
    const hit = Object.keys(store).find((k) => k.toLowerCase() === lower);
    return hit || raw;
  };
  const isValidPushSub = (sub) => {
    if (!sub || typeof sub !== 'object') return false;
    try {
      const u = new URL(String(sub.endpoint || ''));
      if (u.protocol !== 'https:') return false;
    } catch (e) { return false; }
    return !!(sub.keys && typeof sub.keys.p256dh === 'string' && sub.keys.p256dh.length >= 20 && typeof sub.keys.auth === 'string' && sub.keys.auth.length >= 10);
  };
  const sendPushToUser = (username, payload) => {
    const wp = getWebPush();
    if (!wp || !username) return;
    const store = ensurePushStore();
    const sk = pushStoreKey(store, username);
    const list = Array.isArray(store[sk]) ? store[sk] : [];
    if (!list.length) return;
    const body = JSON.stringify(payload || {});
    let dirty = false;
    Promise.all(list.map(async (sub) => {
      try {
        await wp.sendNotification(sub, body, { TTL: 60 });
      } catch (err) {
        const code = err && (err.statusCode || err.status);
        if (code === 404 || code === 410) {
          store[sk] = (store[sk] || []).filter((x) => x.endpoint !== sub.endpoint);
          dirty = true;
        }
      }
    })).then(() => { if (dirty) persistChats(); }).catch(() => {});
  };
  const sendPushToThread = (sender, thread, isGroup, targetName, payload) => {
    if (isGroup && thread && Array.isArray(thread.members)) {
      thread.members.forEach((m) => { if (m && m !== sender.username) sendPushToUser(m, payload); });
    } else if (targetName && targetName !== sender.username) {
      sendPushToUser(targetName, payload);
    }
  };

  // ---------- text converter ----------
  app.post('/api/text/convert', requireAuth, (req, res) => {
    const text = String((req.body && req.body.text) || '').slice(0, 2000);
    const style = String((req.body && req.body.style) || 'normal');
    if (req.body && req.body.styles === 'all') {
      return res.json({ styles: STYLE_LIST.map(([id, label]) => ({ id, label, text: convertText(text, id) })) });
    }
    if (!STYLE_LIST.some(([id]) => id === style)) return res.status(400).json({ error: 'Unknown style' });
    res.json({ text: convertText(text, style) });
  });

  // ---------- chat routes ----------
  app.get('/api/chat/requests', requireAuth, (req, res) => res.json(requestsFor(req.user)));

  app.post('/api/chat/request', requireAuth, (req, res) => {
    const me = req.user;
    const target = findUser(req.body && req.body.to);
    if (!target || target.banned) return res.status(404).json({ error: 'User not found' });
    if (target.id === me.id) return res.status(400).json({ error: 'Cannot message yourself' });
    if (isBlocked(me, target) || isBlocked(target, me)) return res.status(403).json({ error: "You can't message this person" });
    const key = threadKey(me.username, target.username);
    if (chats.threads[key] && chats.threads[key].friends) return res.json({ ok: true, alreadyFriends: true });
    const exists = pendingReq(me, target);
    if (exists) {
      if (exists.from === target.username) {
        exists.status = 'accepted';
        const t = ensureThread(me.username, target.username);
        t.friends = true; bump(t);
        persistChats();
        return res.json({ ok: true, alreadyFriends: true });
      }
      return res.json({ ok: true, pending: true });
    }
    chats.requests.push({ id: crypto.randomBytes(6).toString('hex'), from: me.username, to: target.username, status: 'pending', created: Date.now() });
    persistChats();
    logActivity(req, me, 'chat_request', 'to ' + target.username);
    res.json({ ok: true, pending: true });
  });

  app.post('/api/chat/accept', requireAuth, (req, res) => {
    const me = req.user.username;
    const r = chats.requests.find((x) => x.id === String((req.body && req.body.id) || '') && x.to === me && x.status === 'pending');
    if (!r) return res.status(404).json({ error: 'Request not found' });
    r.status = 'accepted';
    const t = ensureThread(r.from, r.to);
    t.friends = true; bump(t);
    persistChats();
    logActivity(req, req.user, 'chat_accept', 'from ' + r.from);
    res.json({ ok: true });
  });

  app.post('/api/chat/decline', requireAuth, (req, res) => {
    const me = req.user.username;
    const r = chats.requests.find((x) => x.id === String((req.body && req.body.id) || '') && x.to === me && x.status === 'pending');
    if (!r) return res.status(404).json({ error: 'Request not found' });
    r.status = 'declined';
    persistChats();
    logActivity(req, req.user, 'chat_decline', 'from ' + r.from);
    res.json({ ok: true });
  });

  app.post('/api/chat/cancel', requireAuth, (req, res) => {
    const me = req.user.username;
    const r = chats.requests.find((x) => x.id === String((req.body && req.body.id) || '') && x.from === me && x.status === 'pending');
    if (!r) return res.status(404).json({ error: 'Request not found' });
    r.status = 'cancelled';
    persistChats();
    res.json({ ok: true });
  });

  app.get('/api/chat/threads', requireAuth, (req, res) => res.json({ threads: buildThreads(req.user) }));

  app.get('/api/m/sync', requireAuth, (req, res) => {
    const me = req.user;
    const out = { now: Date.now(), money: walletOf(me), threads: buildThreads(me), requests: requestsFor(me) };
    const w = String(req.query.with || '').trim();
    const limit = Math.max(Number(req.query.limit) || 300, 300);
    if (w) out.chat = attachThreadMeta(chatPayload(me, w, String(req.query.rev || ''), req.query.open === '1'), me, w, limit);
    res.json(out);
  });

  app.get('/api/m/badge', requireAuth, (req, res) => {
    const me = req.user;
    const unread = buildThreads(me).filter((t) => t.unread && !t.muted).length;
    res.json({ unread, requests: requestsFor(me).incoming.length });
  });

  app.get('/api/chat/messages/:with', requireAuth, (req, res) => {
    const limit = Math.max(Number(req.query && req.query.limit) || 300, 50);
    const p = attachThreadMeta(chatPayload(req.user, req.params.with, '', true), req.user, req.params.with, limit);
    if (p.error || !p.friends) return res.json({ messages: [], friends: false, hasOlder: false, olderCount: 0, totalMessages: 0 });
    res.json({
      messages: p.messages || [],
      friends: true,
      online: p.other.online,
      pinned: p.pinned || [],
      disappearMs: p.disappearMs || 0,
      hasOlder: !!p.hasOlder,
      olderCount: Number(p.olderCount || 0),
      totalMessages: Number(p.totalMessages || 0),
    });
  });

  app.get('/api/chat/older', requireAuth, (req, res) => {
    const info = getThreadByTarget(req.user, req.query && req.query.with);
    if (!info) return res.status(403).json({ error: 'Not authorized' });
    const limit = Math.min(Math.max(Number(req.query && req.query.limit) || 200, 1), 5000);
    const beforeTs = toTs(req.query && req.query.before);
    const beforeId = String((req.query && req.query.beforeId) || '').trim();
    const allMsgs = visibleThreadMessages(info, req.user, []);
    let cutIdx = allMsgs.length;
    if (beforeId) {
      const idx = allMsgs.findIndex((m) => m && String(m.id) === beforeId);
      if (idx >= 0) cutIdx = idx;
    }
    if (cutIdx === allMsgs.length && Number.isFinite(beforeTs) && beforeTs > 0) {
      let idx = allMsgs.length;
      while (idx > 0 && toTs(allMsgs[idx - 1].t) >= beforeTs) idx--;
      cutIdx = idx;
    }
    const start = Math.max(0, cutIdx - limit);
    const slice = allMsgs.slice(start, cutIdx);
    res.json({
      ok: true,
      messages: slice,
      hasOlder: start > 0,
      olderCount: start,
      totalMessages: allMsgs.length,
    });
  });

  app.post('/api/chat/read', requireAuth, (req, res) => {
    const other = findUser(req.body && req.body.with);
    if (other) { chats.readAt[threadKey(req.user.username, other.username) + '|' + req.user.username] = Date.now(); persistChats(); }
    res.json({ ok: true });
  });

  function withThread(req, res, fn) {
    const me = req.user;
    const rawTarget = (req.body && (req.body.with || req.body.to || req.body.user || req.body.target))
      || (req.query && (req.query.with || req.query.to))
      || (req.params && (req.params.with || req.params.to))
      || '';
    const w = String(rawTarget).trim();
    if (w.startsWith('g_')) {
      const g = groupOf(w.slice(2), me);
      if (!g) return res.status(403).json({ error: 'You are not in this group' });
      return fn(g, w, me, { username: w, id: 'g' });
    }
    const other = findUser(w);
    if (!other || other.id === me.id) return res.status(404).json({ error: 'User not found' });
    const key = threadKey(me.username, other.username);
    const t = chats.threads[key];
    if (!t || !t.friends) return res.status(403).json({ error: 'You are not connected yet' });
    return fn(t, key, me, other);
  }

  app.post('/api/chat/upload', requireAuth, sameOriginGuard, (req, res) => {
    try { req.setTimeout(0); res.setTimeout(0); } catch (e) {}
    const me = req.user;
    const purpose = String(req.headers['x-chat-purpose'] || '').trim().toLowerCase();
    const toTarget = decodeHdr(req.headers['x-chat-to'], '');
    if (!toTarget) return res.status(400).json({ error: 'Missing recipient' });
    const isG = toTarget.startsWith('g_');
    if (isG) {
      const g = groupOf(toTarget.slice(2), me);
      if (!g) return res.status(403).json({ error: 'You are not in this group' });
    } else {
      const other = findUser(toTarget);
      if (!other || other.id === me.id) return res.status(404).json({ error: 'User not found' });
      const t = chats.threads[threadKey(me.username, other.username)];
      if (!t || !t.friends) return res.status(403).json({ error: 'Send a message request first' });
      if (isBlocked(me, other) || isBlocked(other, me)) return res.status(403).json({ error: "You can't message this person" });
    }

    const origName = cleanStr(decodeHdr(req.headers['x-file-name'], ''), 120) || 'media';
    const media = resolveChatMediaUpload(req.headers['content-type'], origName);
    if (!media) return res.status(400).json({ error: 'Unsupported image, video, or audio format' });
    if (purpose === 'bg' && media.kind !== 'image') {
      return res.status(400).json({ error: 'Chat background must be an image file' });
    }

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > MAX_CHAT_MEDIA_BYTES) {
      return res.status(413).json({ error: 'File exceeds 5000 MB max limit' });
    }

    const destDir = purpose === 'bg' ? CHAT_BG_DIR : UPLOADS_DIR;
    const destUrlPrefix = purpose === 'bg' ? '/chat-backgrounds/' : '/uploads/';
    try { fs.mkdirSync(destDir, { recursive: true }); } catch (e) {}
    const prefix = purpose === 'bg' ? 'bg' : (media.kind === 'video' ? 'vid' : (media.kind === 'audio' ? 'voice' : 'img'));
    const finalName = prefix + '_' + crypto.randomBytes(8).toString('hex') + '.' + media.ext;
    const tmpPath = path.join(destDir, 'tmp_' + crypto.randomBytes(8).toString('hex'));
    const finalPath = path.join(destDir, finalName);
    const ws = fs.createWriteStream(tmpPath);
    let received = 0;
    let finished = false;
    let ended = false;

    const cleanup = () => {
      try { ws.destroy(); } catch (e) { /* ignore */ }
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (e) { /* ignore */ }
    };
    const abortWith = (code, msg) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (!res.headersSent) res.status(code).json({ error: msg });
      else res.destroy();
    };

    req.on('data', (chunk) => {
      if (finished) return;
      received += chunk.length;
      if (received > MAX_CHAT_MEDIA_BYTES) return abortWith(413, 'File exceeds 5000 MB max limit');
      if (!ws.write(chunk)) {
        req.pause();
        ws.once('drain', () => { if (!finished) req.resume(); });
      }
    });
    req.on('aborted', () => abortWith(400, 'Upload cancelled'));
    req.on('close', () => { if (!finished && !ended && !req.complete) abortWith(400, 'Upload cancelled'); });
    res.on('close', () => { if (!finished && !res.writableEnded) abortWith(400, 'Upload cancelled'); });
    req.on('error', (err) => abortWith(500, 'Upload stream error: ' + err.message));
    ws.on('error', (err) => abortWith(500, 'Failed to store file: ' + err.message));

    req.on('end', () => {
      ended = true;
      if (finished) return;
      if (received < 1) return abortWith(400, 'Uploaded file is empty');
      ws.end(() => {
        if (finished) return;
        try {
          fs.renameSync(tmpPath, finalPath);
          finished = true;
          res.json({
            ok: true,
            url: destUrlPrefix + finalName,
            kind: media.kind,
            size: received,
            mime: media.mime,
            name: origName,
          });
        } catch (err) {
          abortWith(500, 'Failed to finalize upload: ' + err.message);
        }
      });
    });
  });

  app.post('/api/chat/send', requireAuth, async (req, res) => {
    const me = req.user;
    const b = req.body || {};
    const isG = String(b.to || '').startsWith('g_');
    let other, key, t;
    if (isG) {
      t = groupOf(String(b.to).slice(2), me);
      if (!t) return res.status(403).json({ error: 'You are not in this group' });
      other = { username: String(b.to) }; key = String(b.to);
    } else {
      other = findUser(b.to);
      if (!other || other.id === me.id) return res.status(404).json({ error: 'User not found' });
      key = threadKey(me.username, other.username);
      t = chats.threads[key];
      if (!t || !t.friends) return res.status(403).json({ error: 'Send a message request first' });
      if (isBlocked(me, other) || isBlocked(other, me)) return res.status(403).json({ error: "You can't message this person" });
    }
    const cid = b.clientMsgId ? cleanStr(b.clientMsgId, 64) : '';
    if (cid && Array.isArray(t.messages)) {
      const existing = t.messages.find((m) => m && m.clientMsgId === cid && m.from === me.username);
      if (existing) return res.json({ ok: true, message: existing, deduped: true });
    }
    const text = b.video ? '' : String(b.text || '').trim().slice(0, 2000);
    const msg = { id: crypto.randomBytes(6).toString('hex'), from: me.username, t: Date.now() };
    if (cid) msg.clientMsgId = cid;
    if (ALLOWED_DISAPPEAR_MS.has(Number(t.disappearMs)) && Number(t.disappearMs) > 0) {
      msg.expiresAt = Date.now() + Number(t.disappearMs);
    }
    if (text) {
      msg.text = text;
      const isQR = !!b.quickReaction || (!!t.emoji && text === String(t.emoji).trim());
      if (isQR) {
        msg.quickReaction = true;
      } else {
        const reqFx = normalizeFxServer(b.textEffect || b.fx || '');
        if (reqFx && ALLOWED_TEXT_FX.has(reqFx)) msg.fx = reqFx;
      }
    }
    const resolveImageInput = async (rawInput) => {
      const raw = String(rawInput || '').trim();
      if (!raw) return null;
      if (isSafeChatMediaUrl(raw, 'image')) {
        const iFull = safeResolveInside(UPLOADS_DIR, path.basename(raw));
        if (!iFull || !fs.existsSync(iFull)) throw new Error('Uploaded image not found');
        return raw;
      }
      if (/^data:image\//i.test(raw)) {
        return saveDataUrl(raw, 'img', 12 * 1024 * 1024, 'image');
      }
      if (/^https:\/\//i.test(raw)) {
        const saved = await importRemoteKeyboardMedia(raw, {
          uploadsDir: UPLOADS_DIR,
          resolveMedia: resolveChatMediaUpload,
          maxBytes: 12 * 1024 * 1024,
        });
        return saved.url;
      }
      throw new Error('Invalid image or GIF URL');
    };
    try {
      if (b.image) {
        msg.image = await resolveImageInput(b.image);
      } else if (b.keyboardImageUrl) {
        msg.image = await resolveImageInput(b.keyboardImageUrl);
      }
      if (b.video) {
        if (!isSafeChatMediaUrl(b.video, 'video')) return res.status(400).json({ error: 'Invalid uploaded video' });
        const vFull = safeResolveInside(UPLOADS_DIR, path.basename(String(b.video).trim()));
        if (!vFull || !fs.existsSync(vFull)) return res.status(400).json({ error: 'Uploaded video not found' });
        msg.video = String(b.video).trim();
        if (b.videoName) msg.videoName = cleanStr(b.videoName, 120);
        if (b.videoMime) msg.videoMime = cleanStr(b.videoMime, 64);
        const vs = Number(b.videoSize);
        msg.videoSize = Number.isFinite(vs) && vs > 0 ? Math.min(Math.round(vs), MAX_CHAT_MEDIA_BYTES) : fs.statSync(vFull).size;
        const vd = Number(b.videoDur);
        if (Number.isFinite(vd) && vd > 0) msg.videoDur = Math.min(Math.round(vd), 86400);
        const vw = Number(b.videoWidth), vh = Number(b.videoHeight);
        if (Number.isFinite(vw) && vw > 0 && vw <= 10000 && Number.isFinite(vh) && vh > 0 && vh <= 10000) {
          msg.videoWidth = Math.round(vw);
          msg.videoHeight = Math.round(vh);
        }
        if (b.videoPoster) {
          if (isSafeChatMediaUrl(b.videoPoster, 'image')) {
            const pFull = safeResolveInside(UPLOADS_DIR, path.basename(String(b.videoPoster).trim()));
            if (pFull && fs.existsSync(pFull)) msg.videoPoster = String(b.videoPoster).trim();
          } else if (typeof b.videoPoster === 'string' && b.videoPoster.startsWith('data:image/')) {
            try { msg.videoPoster = saveDataUrl(b.videoPoster, 'img', 1024 * 1024, 'image'); } catch (e) {}
          }
        }
      }
      if (b.voice) {
        if (isSafeChatMediaUrl(b.voice, 'audio')) {
          const aFull = safeResolveInside(UPLOADS_DIR, path.basename(String(b.voice).trim()));
          if (!aFull || !fs.existsSync(aFull)) return res.status(400).json({ error: 'Uploaded voice message not found' });
          msg.voice = String(b.voice).trim();
        } else {
          msg.voice = saveDataUrl(b.voice, 'voice', 12 * 1024 * 1024, 'audio');
        }
        msg.voiceDur = Math.min(Math.max(Math.round(Number(b.voiceDur) || 0), 0), 3600);
        if (b.voiceMime) msg.voiceMime = cleanStr(b.voiceMime, 64);
        if (Array.isArray(b.voicePeaks) && b.voicePeaks.length) {
          msg.voicePeaks = b.voicePeaks.slice(0, 40).map((n) => Math.max(8, Math.min(100, Math.round(Number(n) || 12))));
        }
      }
      if (b.stickerId) {
        const s = mediaLib.byId.get(String(b.stickerId));
        if (s && s.kind === 'sticker') {
          msg.sticker = { id: s.id, url: s.url, emoji: s.emoji, name: s.name };
        } else if (b.stickerUrl) {
          const sUrl = await resolveImageInput(b.stickerUrl);
          msg.sticker = { id: cleanStr(b.stickerId, 64) || ('kbs_' + msg.id), url: sUrl, emoji: '', name: cleanStr(b.stickerName || 'Sticker', 60) || 'Sticker' };
        } else {
          return res.status(400).json({ error: 'Sticker not found' });
        }
      } else if (b.stickerUrl) {
        const sUrl = await resolveImageInput(b.stickerUrl);
        msg.sticker = { id: 'kbs_' + msg.id, url: sUrl, emoji: '', name: cleanStr(b.stickerName || 'Sticker', 60) || 'Sticker' };
      }
      if (b.gifId) {
        const g = mediaLib.byId.get(String(b.gifId));
        if (g && g.kind === 'gif') {
          msg.gif = { id: g.id, url: g.url, name: g.name };
        } else if (b.gifUrl) {
          const gUrl = await resolveImageInput(b.gifUrl);
          msg.gif = { id: cleanStr(b.gifId, 64) || ('kb_' + msg.id), url: gUrl, name: cleanStr(b.gifName || 'GIF', 60) || 'GIF' };
        } else {
          return res.status(400).json({ error: 'GIF not found' });
        }
      } else if (b.gifUrl) {
        const gUrl = await resolveImageInput(b.gifUrl);
        msg.gif = { id: 'kb_' + msg.id, url: gUrl, name: cleanStr(b.gifName || 'GIF', 60) || 'GIF' };
      }
    } catch (e) { return res.status(400).json({ error: e.message }); }
    if (b.ytShort) {
      const sh = cleanYtShortMsg(b.ytShort);
      if (!sh) return res.status(400).json({ error: 'Invalid YouTube Short link' });
      msg.ytShort = sh;
    } else if (text) {
      const shMatch = text.match(/https:\/\/(?:www\.|m\.)?youtube\.com\/(?:shorts|live)\/[A-Za-z0-9_-]{11}[^\s]*/i);
      if (shMatch) {
        const sh = cleanYtShortMsg({ url: shMatch[0], isLive: /\/live\//i.test(shMatch[0]) });
        if (sh) msg.ytShort = sh;
      }
    }
    if (!msg.text && !msg.image && !msg.video && !msg.voice && !msg.sticker && !msg.gif && !msg.ytShort) return res.status(400).json({ error: 'Empty message' });
    if (b.replyTo) {
      const r = t.messages.find((x) => x.id === String(b.replyTo));
      if (r) msg.replyTo = { id: r.id, from: r.from, preview: previewPlain(r) };
    }
    t.messages.push(msg);
    bump(t);
    typingMap.delete(key + '|' + me.username);
    persistChats();
    logActivity(req, me, 'chat_send', 'to ' + other.username + ' [' + (msg.ytShort ? 'short' : text ? 'text' : msg.video ? 'video' : msg.image ? 'image' : msg.voice ? 'voice' : msg.sticker ? 'sticker' : 'gif') + ']');
    res.json({ ok: true, message: msg });
    sendPushToThread(me, t, isG, other.username, {
      kind: 'message',
      title: me.name || me.username,
      body: previewPlain(msg) || 'Sent a message',
      from: me.username,
      thread: isG ? key : me.username,
      url: '/messenger?u=' + encodeURIComponent(isG ? key : me.username),
    });
    if (!isG && other.username.toLowerCase() === AI_BOT_USER && msg.text && me.username.toLowerCase() !== AI_BOT_USER) {
      triggerSocialChatReply(me, key, t, msg.text, msg);
    }
  });

  app.post('/api/chat/react', requireAuth, (req, res) => withThread(req, res, (t, key, me) => {
    const m = t.messages.find((x) => x.id === String((req.body && req.body.id) || ''));
    if (!m || m.deleted) return res.status(404).json({ error: 'Message not found' });
    const e = req.body.emoji;
    if (!m.reactions) m.reactions = {};
    if (!e) delete m.reactions[me.username];
    else if (isEmojiStr(e)) m.reactions[me.username] = e;
    else return res.status(400).json({ error: 'Pick an emoji' });
    if (!Object.keys(m.reactions).length) delete m.reactions;
    bump(t); persistChats();
    res.json({ ok: true });
  }));

  app.post('/api/chat/unsend', requireAuth, (req, res) => withThread(req, res, (t, key, me) => {
    const m = t.messages.find((x) => x.id === String((req.body && req.body.id) || ''));
    if (!m || m.from !== me.username) return res.status(404).json({ error: 'Message not found' });
    removeUpload(m.image); removeUpload(m.video); removeUpload(m.videoPoster); removeUpload(m.voice);
    ['text', 'image', 'video', 'videoName', 'videoSize', 'videoMime', 'videoDur', 'videoWidth', 'videoHeight', 'videoPoster', 'voice', 'voiceDur', 'voiceMime', 'voicePeaks', 'sticker', 'gif', 'ytShort', 'replyTo', 'reactions', 'edited', 'game'].forEach((k) => delete m[k]);
    m.deleted = true;
    bump(t); persistChats();
    res.json({ ok: true });
  }));

  app.post('/api/chat/edit', requireAuth, (req, res) => withThread(req, res, (t, key, me) => {
    const m = t.messages.find((x) => x.id === String((req.body && req.body.id) || ''));
    if (!m || m.from !== me.username || m.deleted || !m.text) return res.status(404).json({ error: 'Message not found' });
    if (Date.now() - m.t > 15 * 60000) return res.status(400).json({ error: 'You can only edit within 15 minutes' });
    const text = String((req.body && req.body.text) || '').trim().slice(0, 2000);
    if (!text) return res.status(400).json({ error: 'Message is empty' });
    m.text = text; m.edited = Date.now();
    bump(t); persistChats();
    res.json({ ok: true });
  }));

  app.post('/api/chat/typing', requireAuth, (req, res) => {
    const other = findUser(req.body && req.body.to);
    if (other) typingMap.set(threadKey(req.user.username, other.username) + '|' + req.user.username, Date.now());
    res.json({ ok: true });
  });

  app.post('/api/chat/thread-settings', requireAuth, (req, res) => withThread(req, res, (t, key, me, other) => {
    const b = req.body || {};
    if (b.nicknames && typeof b.nicknames === 'object') {
      if (!t.nicknames) t.nicknames = {};
      for (const [name, nick] of Object.entries(b.nicknames)) {
        if (name !== me.username && name !== other.username) continue;
        const v = cleanStr(nick, 30);
        if (v) t.nicknames[name] = v; else delete t.nicknames[name];
      }
    }
    if (b.color !== undefined) { if (!COLOR_RE.test(String(b.color))) return res.status(400).json({ error: 'Bad color' }); t.color = String(b.color); }
    if (b.emoji !== undefined) { const em = String(b.emoji || '').trim(); if (!isEmojiStr(em)) return res.status(400).json({ error: 'Pick a valid emoji' }); t.emoji = em; }
    if (typeof b.muted === 'boolean') { if (!t.muted) t.muted = {}; t.muted[me.username] = b.muted; }
    if (b.disappearMs !== undefined) {
      const dms = Number(b.disappearMs);
      if (!ALLOWED_DISAPPEAR_MS.has(dms)) return res.status(400).json({ error: 'Invalid disappearing timer' });
      t.disappearMs = dms;
    }
    if (b.textFx !== undefined) {
      const fxVal = String(b.textFx || '').trim().toLowerCase();
      if (fxVal && !ALLOWED_TEXT_FX.has(fxVal)) return res.status(400).json({ error: 'Invalid text effect' });
      t.textFx = fxVal;
    }
    const bgTouched = !!(b.bgReset || (b.bg && typeof b.bg === 'object'));
    if (b.bgReset) {
      t.bg = cleanChatBg(null);
    } else if (b.bg && typeof b.bg === 'object') {
      let nextRaw = b.bg;
      if (typeof b.bg.imageData === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(b.bg.imageData)) {
        try {
          const savedBg = typeof saveBgDataUrl === 'function'
            ? saveBgDataUrl(b.bg.imageData, 10 * 1024 * 1024)
            : saveDataUrl(b.bg.imageData, 'bg', 10 * 1024 * 1024, 'image', CHAT_BG_DIR, '/chat-backgrounds/');
          nextRaw = Object.assign({}, b.bg, { kind: 'image', image: savedBg });
        } catch (e) { return res.status(400).json({ error: e.message }); }
      }
      t.bg = cleanChatBg(nextRaw);
    }
    bump(t); persistChats(bgTouched);
    res.json({ ok: true, bg: cleanChatBg(t.bg), disappearMs: Number(t.disappearMs) || 0, textFx: String(t.textFx || '') });
  }));

  app.post('/api/chat/clear', requireAuth, (req, res) => withThread(req, res, (t, key, me) => {
    if (!t.clearedAt) t.clearedAt = {};
    t.clearedAt[me.username] = Date.now();
    bump(t); persistChats();
    res.json({ ok: true });
  }));

  app.post('/api/chat/block', requireAuth, (req, res) => {
    const me = req.user;
    const other = findUser(req.body && req.body.user);
    if (!other || other.id === me.id) return res.status(404).json({ error: 'User not found' });
    if (!Array.isArray(me.blocked)) me.blocked = [];
    const has = me.blocked.includes(other.username);
    if (req.body && req.body.block && !has) me.blocked.push(other.username);
    if (req.body && !req.body.block && has) me.blocked = me.blocked.filter((x) => x !== other.username);
    persistUsers();
    const t = chats.threads[threadKey(me.username, other.username)];
    if (t) { bump(t); persistChats(); }
    logActivity(req, me, (req.body && req.body.block) ? 'chat_block' : 'chat_unblock', other.username);
    res.json({ ok: true });
  });

  // ---------- groups ----------
  app.post('/api/group/create', requireAuth, (req, res) => {
    const me = req.user;
    const name = cleanStr(req.body && req.body.name, 40);
    if (!name) return res.status(400).json({ error: 'Give the group a name' });
    const members = [me.username];
    (Array.isArray(req.body && req.body.members) ? req.body.members : []).slice(0, 49).forEach((n) => {
      const u = findUser(n);
      if (u && !u.banned && u.id !== me.id && !members.includes(u.username) && relationOf(me, u) === 'friends') members.push(u.username);
    });
    if (members.length < 2) return res.status(400).json({ error: 'Pick at least one friend' });
    const g = { id: crypto.randomBytes(5).toString('hex'), name, owner: me.username, members, messages: [], created: Date.now(), rev: 1, color: '#0084ff', emoji: '👍', group: true };
    chats.groups[g.id] = g;
    persistChats();
    logActivity(req, me, 'group_create', name + ' (' + members.length + ')');
    res.json({ ok: true, username: 'g_' + g.id });
  });

  // ---------- chat theme (legacy per-user background) ----------
  app.get('/chat-default-bg', (req, res) => {
    const local = path.join(DATA_DIR, 'theme_default.jpeg');
    res.set('Cache-Control', 'public, max-age=3600');
    if (fs.existsSync(local)) return res.sendFile(local);
    res.redirect(302, settings.chatDefaultBg || DEFAULT_BG_URL);
  });
  app.get('/api/chat/themes', requireAuth, (req, res) => {
    const list = typeof getThemeFiles === 'function' ? getThemeFiles() : [];
    const customBgs = typeof getCustomBgFiles === 'function' ? getCustomBgFiles() : [];
    res.set('Cache-Control', 'no-store');
    res.json({ themes: Array.isArray(list) ? list : [], customBgs: Array.isArray(customBgs) ? customBgs : [] });
  });
  app.get('/api/chat/theme', requireAuth, (req, res) => res.json({ theme: cleanTheme(req.user.chatTheme) }));
  app.post('/api/chat/theme', requireAuth, (req, res) => {
    const body = req.body || {};
    const cur = cleanTheme(req.user.chatTheme);
    const next = {
      image: cur.image,
      dim: body.dim !== undefined ? cleanTheme({ dim: body.dim }).dim : cur.dim,
      blur: body.blur !== undefined ? cleanTheme({ blur: body.blur }).blur : cur.blur,
    };
    if (body.reset) {
      next.image = null;
    } else if (body.image) {
      if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(String(body.image))) return res.status(400).json({ error: 'Please choose a PNG, JPG or WEBP image' });
      try {
        next.image = typeof saveBgDataUrl === 'function'
          ? saveBgDataUrl(body.image, 6 * 1024 * 1024)
          : saveDataUrl(body.image, 'bg', 6 * 1024 * 1024, 'image', CHAT_BG_DIR, '/chat-backgrounds/');
      } catch (e) { return res.status(400).json({ error: e.message }); }
    }
    req.user.chatTheme = next;
    persistUsers(true);
    logActivity(req, req.user, 'chat_theme', body.reset ? 'reset' : body.image ? 'custom background' : 'adjust');
    res.json({ theme: cleanTheme(next) });
  });

  // ---------- smart inbox (pin, search, transcript, polls) ----------
  app.post('/api/chat/pin', requireAuth, (req, res) => withThread(req, res, (t) => {
    const id = cleanStr(req.body && req.body.id, 64);
    const m = Array.isArray(t.messages) ? t.messages.find((x) => x && x.id === id && !x.deleted) : null;
    if (!m) return res.status(404).json({ error: 'Message not found' });
    if (!Array.isArray(t.pinned)) t.pinned = [];
    const idx = t.pinned.indexOf(id);
    const pinned = idx < 0;
    if (pinned) {
      t.pinned.unshift(id);
      if (t.pinned.length > 10) t.pinned = t.pinned.slice(0, 10);
    } else {
      t.pinned.splice(idx, 1);
    }
    bump(t); persistChats();
    res.json({ ok: true, pinned, ids: t.pinned });
  }));

  app.get('/api/chat/search/:with', requireAuth, (req, res) => {
    const info = getThreadByTarget(req.user, req.params.with);
    if (!info) return res.status(403).json({ error: 'Not authorized' });
    const q = cleanStr(req.query && req.query.q, 80).toLowerCase();
    if (!q) return res.json({ matches: [] });
    const alive = filterExpiredMsgs(info.thread.messages);
    const matches = alive.filter((m) => {
      if (!m || m.deleted) return false;
      const hay = [
        m.text || '',
        m.transcript || '',
        m.poll && m.poll.question ? m.poll.question : '',
        m.poll && Array.isArray(m.poll.options) ? m.poll.options.map((o) => o.text || '').join(' ') : '',
      ].join(' ').toLowerCase();
      return hay.includes(q);
    }).slice(-100);
    res.json({ matches });
  });

  app.post('/api/chat/transcript', requireAuth, (req, res) => withThread(req, res, (t) => {
    const id = cleanStr(req.body && req.body.id, 64);
    const m = Array.isArray(t.messages) ? t.messages.find((x) => x && x.id === id && !x.deleted && x.voice) : null;
    if (!m) return res.status(404).json({ error: 'Voice message not found' });
    const transcript = String((req.body && req.body.transcript) || '').trim().slice(0, 2000);
    if (!transcript) return res.status(400).json({ error: 'Transcript is empty' });
    m.transcript = transcript;
    bump(t); persistChats();
    res.json({ ok: true, transcript });
  }));

  app.post('/api/chat/poll/create', requireAuth, (req, res) => withThread(req, res, (t, key, me, other) => {
    const b = req.body || {};
    const isG = !!(other && other.id === 'g') || String(b.with || b.to || '').trim().startsWith('g_');
    if (!isG && (isBlocked(me, other) || isBlocked(other, me))) {
      return res.status(403).json({ error: "You can't message this person" });
    }
    const question = cleanStr(b.question, 160);
    const rawOpts = Array.isArray(b.options) ? b.options : [];
    const options = rawOpts.map((x) => cleanStr(x, 80)).filter(Boolean).slice(0, 6);
    if (!question) return res.status(400).json({ error: 'Enter a poll question' });
    if (options.length < 2) return res.status(400).json({ error: 'Add at least 2 poll options' });
    const msg = {
      id: crypto.randomBytes(6).toString('hex'),
      from: me.username,
      t: Date.now(),
      poll: {
        question,
        multi: !!b.multi,
        options: options.map((text, i) => ({ id: 'o' + i + '_' + crypto.randomBytes(2).toString('hex'), text, votes: [] })),
      },
    };
    if (ALLOWED_DISAPPEAR_MS.has(Number(t.disappearMs)) && Number(t.disappearMs) > 0) {
      msg.expiresAt = Date.now() + Number(t.disappearMs);
    }
    if (!Array.isArray(t.messages)) t.messages = [];
    t.messages.push(msg);
    bump(t); persistChats();
    sendPushToThread(me, t, isG, other.username, {
      kind: 'message',
      title: me.name || me.username,
      body: 'Poll: ' + question,
      from: me.username,
      thread: isG ? key : me.username,
      url: '/messenger?u=' + encodeURIComponent(isG ? key : me.username),
    });
    res.json({ ok: true, message: msg });
  }));

  app.post('/api/chat/poll/vote', requireAuth, (req, res) => withThread(req, res, (t, key, me, other) => {
    const isG = !!(other && other.id === 'g') || String((req.body && (req.body.with || req.body.to)) || '').trim().startsWith('g_');
    if (!isG && (isBlocked(me, other) || isBlocked(other, me))) {
      return res.status(403).json({ error: "You can't message this person" });
    }
    const id = cleanStr(req.body && req.body.id, 64);
    const optId = cleanStr(req.body && req.body.optionId, 32);
    const m = Array.isArray(t.messages) ? t.messages.find((x) => x && x.id === id && !x.deleted && x.poll) : null;
    if (!m || !Array.isArray(m.poll.options)) return res.status(404).json({ error: 'Poll not found' });
    const targetOpt = m.poll.options.find((o) => o && o.id === optId);
    if (!targetOpt) return res.status(404).json({ error: 'Option not found' });
    const u = me.username;
    if (!m.poll.multi) {
      const had = Array.isArray(targetOpt.votes) && targetOpt.votes.includes(u);
      m.poll.options.forEach((o) => { o.votes = (Array.isArray(o.votes) ? o.votes : []).filter((v) => v !== u); });
      if (!had) targetOpt.votes.push(u);
    } else {
      targetOpt.votes = Array.isArray(targetOpt.votes) ? targetOpt.votes : [];
      const idx = targetOpt.votes.indexOf(u);
      if (idx >= 0) targetOpt.votes.splice(idx, 1);
      else targetOpt.votes.push(u);
    }
    bump(t); persistChats();
    res.json({ ok: true, poll: m.poll });
  }));

  // ---------- web push (VAPID env vars; optional web-push package) ----------
  app.get('/api/push/public-key', requireAuth, (req, res) => {
    const pub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
    const priv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
    res.json({ publicKey: pub || null, configured: !!(pub && priv && getWebPush()) });
  });

  app.post('/api/push/subscribe', requireAuth, (req, res) => {
    const sub = req.body && req.body.subscription;
    if (!isValidPushSub(sub)) return res.status(400).json({ error: 'Invalid push subscription' });
    const store = ensurePushStore();
    const u = req.user.username;
    const list = (Array.isArray(store[u]) ? store[u] : []).filter((x) => x && x.endpoint !== sub.endpoint);
    list.unshift({
      endpoint: String(sub.endpoint),
      expirationTime: sub.expirationTime || null,
      keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) },
      savedAt: Date.now(),
    });
    store[u] = list.slice(0, 5);
    persistChats();
    res.json({ ok: true, count: store[u].length });
  });

  app.post('/api/push/unsubscribe', requireAuth, (req, res) => {
    const endpoint = String((req.body && req.body.endpoint) || '').trim();
    const store = ensurePushStore();
    const u = req.user.username;
    if (Array.isArray(store[u])) {
      store[u] = endpoint ? store[u].filter((x) => x && x.endpoint !== endpoint) : [];
      persistChats();
    }
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireAuth, (req, res) => {
    if (!getWebPush()) return res.status(503).json({ error: 'Push server not configured (set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY and install web-push)' });
    sendPushToUser(req.user.username, {
      kind: 'message',
      title: settings.appName || 'SocialTube',
      body: 'Background push alerts are working!',
      url: '/messenger',
    });
    res.json({ ok: true });
  });

  // ---------- messenger pages ----------
  app.get('/messenger', requireAuth, (req, res) => {
    logActivity(req, req.user, 'page_view', 'messenger');
    const initialUser = String(req.query.u || '').trim().slice(0, 60);
    const meta = buildShareMeta(req, '/messenger', { title: 'Messages · ' + (settings.appName || 'SocialTube') });
    res.type('html').set('Cache-Control', 'no-store').send(
      withEmoji(renderMessenger(settings, req.user, initialUser, meta, {
        fullProfile,
        publicUpdateInfo,
        buildThreads,
        requestsFor,
        themeFiles: typeof getThemeFiles === 'function' ? getThemeFiles() : [],
        customBgs: typeof getCustomBgFiles === 'function' ? getCustomBgFiles() : [],
      }))
    );
  });
  app.get('/m', (req, res) => res.redirect('/messenger'));
}

module.exports = {
  BG_PRESETS,
  BG_PRESET_MAP,
  clampNum,
  SAFE_THEME_URL_RE,
  isSafeThemeUrl,
  cleanChatBg,
  cleanTheme,
  DEFAULT_BG_URL,
  STYLE_LIST,
  convertText,
  toNormal,
  MSG_CSS,
  EDITOR_CSS,
  STICKER_CSS,
  EFFECT_CSS,
  MUSIC_PATCH,
  renderMessenger,
  mClient,
  mountMessenger,
  cleanYtShortMsg,
  isPrivateOrLocalIp,
  validatePublicHttpsMediaUrl,
  detectImageExtFromBytes,
};