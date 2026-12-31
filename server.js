/*
 * SocialTube server.js  -  High-Performance 2K/4K/8K + Instant Messenger + App Update Edition
 * ------------------------------------------------------------------------------------------
 * Messenger stack (styles, routes, client SPA) lives in ./messenger-theme.js.
 * Optional files you can drop in the project root:
 *   sticker.js  -> module.exports = [...]   (stickers)
 *   gif.js      -> module.exports = [...]   (GIFs)
 * Accepted formats (all of these work):
 *   ['😀','🔥']                                          emoji stickers
 *   ['https://x/a.gif', '/gifs/b.gif', 'cat.gif']        urls / files (relative = ./stickers or ./gifs folder)
 *   [{ name:'Hello', url:'hi.png', tags:['hi'], pack:'Cute' }]
 *   { Cute:[...], Funny:[...] }                          packs by name
 *   { packs:[{ name:'Cute', items:[...] }] }
 *   function () { return [...] }
 * Edit the files any time: they reload automatically (no restart).
 * Open the messenger at  /messenger
 *
 * WALLET: every user has a balance (setting.json "startMoney", default 1000).
 * Games can use  addMoney(user, +500)  /  addMoney(user, -100)
 * GROUPS: chats.groups, thread id in the client is  g_<id>
 */
try { require('dotenv').config({ path: require('path').join(__dirname, 'kocu', 'farzana', 'yt', '.env') }); } catch (e) { /* optional */ }
if (!String(process.env.APP_URL || '').trim() && String(process.env.RENDER_EXTERNAL_URL || '').trim()) {
  process.env.APP_URL = String(process.env.RENDER_EXTERNAL_URL).trim().replace(/\/+$/, '');
}
const express = require('express');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');
const http = require('http');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { fetch, ProxyAgent } = require('undici');
const settings = require('./setting.json');
if (!settings.appName || /^audiotube$/i.test(String(settings.appName).trim())) settings.appName = 'SocialTube';
const cookie = fs.existsSync(path.join(__dirname, 'data', 'cookie.js'))
  ? require('./data/cookie.js')
  : (fs.existsSync('/opt/app-defaults/cookie.js') ? require('/opt/app-defaults/cookie.js') : { secrets: [], status: { source: 'none', available: false, path: '', count: 0, error: 'missing cookie.js' }, available: () => false, args: () => [] });
let svgIcons = {};
try { svgIcons = require('./svg.js'); } catch (e) { svgIcons = {}; }
const { renderPage, renderLogin, renderAdmin } = require('./ui-render.js');
const { cleanChatBg, BG_PRESETS, STYLE_LIST, convertText, MSG_CSS, MUSIC_PATCH, renderMessenger, mountMessenger, cleanYtShortMsg } = require('./messenger-theme.js');
const emojiImg = require('./emoji-png.js');
const MAX_CHAT_MEDIA_MB = 5000;
const MAX_CHAT_MEDIA_BYTES = MAX_CHAT_MEDIA_MB * 1024 * 1024;
const UPLOAD_MIME_EXT = {
  'image/png': { kind: 'image', ext: 'png', mime: 'image/png' },
  'image/jpeg': { kind: 'image', ext: 'jpg', mime: 'image/jpeg' },
  'image/jpg': { kind: 'image', ext: 'jpg', mime: 'image/jpeg' },
  'image/pjpeg': { kind: 'image', ext: 'jpg', mime: 'image/jpeg' },
  'image/x-png': { kind: 'image', ext: 'png', mime: 'image/png' },
  'image/webp': { kind: 'image', ext: 'webp', mime: 'image/webp' },
  'image/gif': { kind: 'image', ext: 'gif', mime: 'image/gif' },
  'image/bmp': { kind: 'image', ext: 'bmp', mime: 'image/bmp' },
  'image/x-ms-bmp': { kind: 'image', ext: 'bmp', mime: 'image/bmp' },
  'image/avif': { kind: 'image', ext: 'avif', mime: 'image/avif' },
  'image/heic': { kind: 'image', ext: 'heic', mime: 'image/heic' },
  'image/heif': { kind: 'image', ext: 'heif', mime: 'image/heif' },
  'video/mp4': { kind: 'video', ext: 'mp4', mime: 'video/mp4' },
  'video/webm': { kind: 'video', ext: 'webm', mime: 'video/webm' },
  'video/quicktime': { kind: 'video', ext: 'mov', mime: 'video/quicktime' },
  'video/x-quicktime': { kind: 'video', ext: 'mov', mime: 'video/quicktime' },
  'video/mov': { kind: 'video', ext: 'mov', mime: 'video/quicktime' },
  'video/mp4v-es': { kind: 'video', ext: 'mp4', mime: 'video/mp4' },
  'video/x-matroska': { kind: 'video', ext: 'mkv', mime: 'video/x-matroska' },
  'video/matroska': { kind: 'video', ext: 'mkv', mime: 'video/x-matroska' },
  'video/x-m4v': { kind: 'video', ext: 'm4v', mime: 'video/mp4' },
  'video/3gpp': { kind: 'video', ext: '3gp', mime: 'video/3gpp' },
  'video/3gpp2': { kind: 'video', ext: '3g2', mime: 'video/3gpp2' },
  'video/x-msvideo': { kind: 'video', ext: 'avi', mime: 'video/x-msvideo' },
  'video/avi': { kind: 'video', ext: 'avi', mime: 'video/x-msvideo' },
  'video/mpeg': { kind: 'video', ext: 'mpeg', mime: 'video/mpeg' },
  'video/ogg': { kind: 'video', ext: 'ogv', mime: 'video/ogg' },
  'audio/webm': { kind: 'audio', ext: 'webm', mime: 'audio/webm' },
  'audio/ogg': { kind: 'audio', ext: 'ogg', mime: 'audio/ogg' },
  'audio/opus': { kind: 'audio', ext: 'opus', mime: 'audio/opus' },
  'audio/mp4': { kind: 'audio', ext: 'm4a', mime: 'audio/mp4' },
  'audio/x-m4a': { kind: 'audio', ext: 'm4a', mime: 'audio/mp4' },
  'audio/m4a': { kind: 'audio', ext: 'm4a', mime: 'audio/mp4' },
  'audio/aac': { kind: 'audio', ext: 'aac', mime: 'audio/aac' },
  'audio/x-aac': { kind: 'audio', ext: 'aac', mime: 'audio/aac' },
  'audio/mpeg': { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg' },
  'audio/mp3': { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg' },
  'audio/wav': { kind: 'audio', ext: 'wav', mime: 'audio/wav' },
  'audio/x-wav': { kind: 'audio', ext: 'wav', mime: 'audio/wav' },
  'audio/wave': { kind: 'audio', ext: 'wav', mime: 'audio/wav' },
  'audio/3gpp': { kind: 'audio', ext: '3gp', mime: 'audio/3gpp' },
  'audio/3gpp2': { kind: 'audio', ext: '3g2', mime: 'audio/3gpp2' },
  'audio/flac': { kind: 'audio', ext: 'flac', mime: 'audio/flac' },
  'audio/amr': { kind: 'audio', ext: 'amr', mime: 'audio/amr' },
};
const EXT_FALLBACK_MEDIA = {
  '.png': UPLOAD_MIME_EXT['image/png'], '.jpg': UPLOAD_MIME_EXT['image/jpeg'], '.jpeg': UPLOAD_MIME_EXT['image/jpeg'],
  '.webp': UPLOAD_MIME_EXT['image/webp'], '.gif': UPLOAD_MIME_EXT['image/gif'], '.bmp': UPLOAD_MIME_EXT['image/bmp'],
  '.avif': UPLOAD_MIME_EXT['image/avif'], '.heic': UPLOAD_MIME_EXT['image/heic'], '.heif': UPLOAD_MIME_EXT['image/heif'],
  '.mp4': UPLOAD_MIME_EXT['video/mp4'], '.m4v': UPLOAD_MIME_EXT['video/x-m4v'], '.mov': UPLOAD_MIME_EXT['video/quicktime'],
  '.webm': UPLOAD_MIME_EXT['video/webm'], '.mkv': UPLOAD_MIME_EXT['video/x-matroska'], '.3gp': UPLOAD_MIME_EXT['video/3gpp'],
  '.3g2': UPLOAD_MIME_EXT['video/3gpp2'], '.avi': UPLOAD_MIME_EXT['video/x-msvideo'], '.mpeg': UPLOAD_MIME_EXT['video/mpeg'],
  '.mpg': UPLOAD_MIME_EXT['video/mpeg'], '.ogv': UPLOAD_MIME_EXT['video/ogg'],
  '.ogg': UPLOAD_MIME_EXT['audio/ogg'], '.oga': UPLOAD_MIME_EXT['audio/ogg'], '.opus': UPLOAD_MIME_EXT['audio/opus'],
  '.m4a': UPLOAD_MIME_EXT['audio/mp4'], '.aac': UPLOAD_MIME_EXT['audio/aac'], '.mp3': UPLOAD_MIME_EXT['audio/mpeg'],
  '.wav': UPLOAD_MIME_EXT['audio/wav'], '.flac': UPLOAD_MIME_EXT['audio/flac'], '.amr': UPLOAD_MIME_EXT['audio/amr'],
};
const EXT_CONTENT_TYPE = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.bmp': 'image/bmp', '.avif': 'image/avif', '.heic': 'image/heic', '.heif': 'image/heif', '.webm': 'video/webm',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.3gp': 'video/3gpp',
  '.3g2': 'video/3gpp2', '.avi': 'video/x-msvideo', '.mpeg': 'video/mpeg', '.mpg': 'video/mpeg', '.ogv': 'video/ogg',
  '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/opus', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.amr': 'audio/amr',
};
const DELETABLE_UPLOAD_RE = /^(bg|av|cv|img|vid|voice|stk|st)_[a-f0-9]+\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|webm|ogg|oga|opus|ogv|m4a|aac|mp3|wav|flac|amr|mp4|m4v|mov|mkv|3gp|3g2|avi|mpeg|mpg)$/i;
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
const SAFE_VIDEO_URL_RE = /^\/uploads\/vid_[a-f0-9]+\.(mp4|m4v|mov|webm|mkv|3gp|3g2|avi|mpeg|mpg|ogv)$/i;
const SAFE_VOICE_URL_RE = /^\/uploads\/voice_[a-f0-9]+\.(webm|ogg|oga|opus|m4a|aac|mp3|wav|mp4|3gp|3g2|flac|amr)$/i;
function resolveChatMediaUpload(contentTypeHeader, fileNameHeader) {
  const mimeRaw = String(contentTypeHeader || '').split(';')[0].trim().toLowerCase();
  const extRaw = path.extname(String(fileNameHeader || '').trim()).toLowerCase();
  if (mimeRaw && UPLOAD_MIME_EXT[mimeRaw]) return UPLOAD_MIME_EXT[mimeRaw];
  if ((!mimeRaw || mimeRaw === 'application/octet-stream' || mimeRaw === 'image/*' || mimeRaw === 'video/*' || mimeRaw === 'audio/*') && extRaw && EXT_FALLBACK_MEDIA[extRaw]) return EXT_FALLBACK_MEDIA[extRaw];
  if (mimeRaw.startsWith('audio/')) {
    if (extRaw === '.webm') return { kind: 'audio', ext: 'webm', mime: 'audio/webm' };
    if (extRaw && EXT_FALLBACK_MEDIA[extRaw] && EXT_FALLBACK_MEDIA[extRaw].kind === 'audio') return EXT_FALLBACK_MEDIA[extRaw];
    if (extRaw === '.mp4' || extRaw === '.m4v') return { kind: 'audio', ext: 'm4a', mime: 'audio/mp4' };
  }
  if (mimeRaw.startsWith('video/') && extRaw && EXT_FALLBACK_MEDIA[extRaw] && EXT_FALLBACK_MEDIA[extRaw].kind === 'video') return EXT_FALLBACK_MEDIA[extRaw];
  if (mimeRaw.startsWith('image/') && extRaw && EXT_FALLBACK_MEDIA[extRaw] && EXT_FALLBACK_MEDIA[extRaw].kind === 'image') return EXT_FALLBACK_MEDIA[extRaw];
  return null;
}
function isDeletableUploadFilename(filename) { return DELETABLE_UPLOAD_RE.test(path.basename(String(filename || ''))); }
function isSafeChatMediaUrl(url, kind) {
  const s = String(url || '').trim();
  if (kind === 'video') return SAFE_VIDEO_URL_RE.test(s);
  if (kind === 'audio') return SAFE_VOICE_URL_RE.test(s);
  if (kind === 'image') return SAFE_IMAGE_URL_RE.test(s);
  return SAFE_IMAGE_URL_RE.test(s) || SAFE_VIDEO_URL_RE.test(s) || SAFE_VOICE_URL_RE.test(s);
}
function contentTypeForUpload(filename) {
  const base = path.basename(String(filename || '')).toLowerCase();
  const ext = path.extname(base);
  if (base.startsWith('voice_')) {
    if (ext === '.webm') return 'audio/webm';
    if (ext === '.mp4' || ext === '.m4a') return 'audio/mp4';
    if (ext === '.3gp') return 'audio/3gpp';
    if (ext === '.3g2') return 'audio/3gpp2';
  }
  return EXT_CONTENT_TYPE[ext] || 'application/octet-stream';
}
function parseByteRange(rangeHeader, totalSize) {
  const size = Number(totalSize);
  if (!Number.isFinite(size) || size < 0) return { ok: false, unsatisfiable: true };
  if (!rangeHeader || typeof rangeHeader !== 'string') return { ok: true, partial: false, start: 0, end: Math.max(0, size - 1), chunkSize: size };
  const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!m) return { ok: false, unsatisfiable: true };
  const rawStart = m[1], rawEnd = m[2];
  if ((rawStart === '' && rawEnd === '') || size === 0) return { ok: false, unsatisfiable: true };
  let start, end;
  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return { ok: false, unsatisfiable: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Number(rawEnd);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= size) return { ok: false, unsatisfiable: true };
  end = Math.min(end, size - 1);
  return { ok: true, partial: true, start, end, chunkSize: end - start + 1 };
}
const AI_COMMAND_PREFIX_RE = /^(?:teach|remove|rm|list|msg|edit)\b/i;
const SHORT_TEXT_REPLY_MAX_WORDS = 3;
function countChatWords(text) { const s = String(text || '').trim(); return s ? s.split(/\s+/).filter(Boolean).length : 0; }
function isShortTextMessage(text) { const n = countChatWords(text); return n > 0 && n < SHORT_TEXT_REPLY_MAX_WORDS; }
function shouldCallbackReplyToMsg(replyToMsg, text) {
  if (!replyToMsg || !replyToMsg.id) return false;
  const msgText = String(text != null ? text : (replyToMsg.text || '')).trim();
  return countChatWords(msgText) > 0;
}
const AI_HISTORY_CONTEXT_COUNT = 8;
const GROQ_CYCLE_SIZE = 10;
const GROQ_MIN_WORDS = 4; // <= 3 words (1, 2, 3 words e.g. "Chupppppppppppppppppp taklam") go to Dipto Baby2 base API directly; 4+ words go to Groq
const GROQ_SLOTS_IN_CYCLE = [2, 5, 8, 10];
function isGroqTurnNumber(turnNumber) {
  const n = Math.floor(Number(turnNumber));
  if (!Number.isFinite(n) || n < 1) return false;
  const slot = ((n - 1) % GROQ_CYCLE_SIZE) + 1;
  return GROQ_SLOTS_IN_CYCLE.indexOf(slot) >= 0;
}
function shouldUseGroqForChat(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed || AI_COMMAND_PREFIX_RE.test(trimmed)) return false;
  const low = trimmed.toLowerCase();
  if (low.includes('amar name ki') || low.includes('amr nam ki') || low.includes('amar name ki') || low.includes('amr name ki') || low.includes('whats my name')) return false;
  return countChatWords(trimmed) >= GROQ_MIN_WORDS;
}
function getRecentChatHistory(threadObj, activeMsg, botUser, limit) {
  const max = Math.max(1, Math.min(20, Number(limit) || AI_HISTORY_CONTEXT_COUNT));
  if (!threadObj || !Array.isArray(threadObj.messages)) return [];
  const botKey = String(botUser || 'social_chat').toLowerCase();
  const activeId = activeMsg && activeMsg.id ? String(activeMsg.id) : '';
  const activeText = activeMsg && activeMsg.text ? String(activeMsg.text).trim() : '';
  const pool = threadObj.messages.filter((m) => m && !m.deleted && m.text && String(m.text).trim() && (!activeId || String(m.id) !== activeId));
  let trimmedPool = pool;
  if (!activeId && activeText && trimmedPool.length > 0 && String(trimmedPool[trimmedPool.length - 1].text).trim() === activeText) {
    trimmedPool = trimmedPool.slice(0, -1);
  }
  return trimmedPool.slice(-max).map((m) => ({
    role: String(m.from || '').toLowerCase() === botKey ? 'assistant' : 'user',
    text: String(m.text).trim().slice(0, 600),
  }));
}
function buildDiptoContextQuery(currentText, recentHistory) {
  const cur = String(currentText || '').trim();
  if (!cur) return '';
  if (!Array.isArray(recentHistory) || recentHistory.length === 0) return cur;
  const historySlice = recentHistory.slice(-AI_HISTORY_CONTEXT_COUNT);
  const maxTotalChars = 280;
  const budget = Math.max(0, maxTotalChars - cur.length - 1);
  if (budget < 4) return cur;
  const parts = [];
  let used = 0;
  for (let i = historySlice.length - 1; i >= 0; i--) {
    const item = historySlice[i];
    const txt = String(item && item.text != null ? item.text : item || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!txt) continue;
    const cost = txt.length + (parts.length ? 1 : 0);
    if (used + cost > budget) break;
    parts.unshift(txt);
    used += cost;
  }
  if (!parts.length) return cur;
  return (parts.join(' ') + ' ' + cur).trim();
}
function detectUserGenderFromText(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  if (/\b(?:i\s*(?:am|'m)|ami|amar\s*gender|amr\s*gender|gender(?:\s*(?:is|holo))?)\s*(?:a|ekjon)?\s*(?:female|girl|woman|lady|meye|mey|apu|sis)\b/i.test(s) || /(?:আমি|আমার জেন্ডার)\s*(?:একজন\s*)?(?:মেয়ে|মেয়ে|ফিমেল|গার্ল|নারী)/.test(s)) return 'Female';
  if (/\b(?:i\s*(?:am|'m)|ami|amar\s*gender|amr\s*gender|gender(?:\s*(?:is|holo))?)\s*(?:a|ekjon)?\s*(?:male|boy|man|guy|chele|sele|cele|vai|bhai|bro)\b/i.test(s) || /(?:আমি|আমার জেন্ডার)\s*(?:একজন\s*)?(?:ছেলে|মেল|বয়|বয়|পুরুষ)/.test(s)) return 'Male';
  return null;
}
const BANGLA_SCRIPT_RE = /[\u0980-\u09FF\u0964\u0965]/;
function hasBanglaScript(text) {
  return BANGLA_SCRIPT_RE.test(String(text || ''));
}
const BN_WORD_MAP = {
  'আমি': 'ami', 'তুমি': 'tumi', 'তুই': 'tui', 'তোর': 'tor', 'তোমার': 'tomar', 'তোমাকে': 'tomake', 'তোকে': 'toke',
  'আমার': 'amar', 'আমাকে': 'amake', 'আমরা': 'amra', 'আমাদের': 'amader', 'সে': 'she', 'তার': 'tar', 'ও': 'o', 'আর': 'ar',
  'কী': 'ki', 'কি': 'ki', 'কে': 'ke', 'কেন': 'keno', 'কেমন': 'kemon', 'কখন': 'kokhon', 'কোথায়': 'kothay', 'কোথায়': 'kothay',
  'কথা': 'kotha', 'খবর': 'khobor', 'কাজ': 'kaj', 'কর': 'kor', 'করো': 'koro', 'করি': 'kori', 'করছো': 'korcho', 'করছ': 'korcho',
  'করে': 'kore', 'করেছি': 'korechi', 'করেছিলাম': 'korechilam', 'আছি': 'achi', 'আছো': 'acho', 'আছে': 'ache',
  'না': 'na', 'নাহ': 'nah', 'নেই': 'nei', 'নাই': 'nai', 'হ্যাঁ': 'hya', 'হুম': 'hmm', 'হ্যা': 'ha',
  'ভালো': 'valo', 'ভাল': 'valo', 'ভালোবাসি': 'valobasi', 'খারাপ': 'kharap', 'মন': 'mon', 'মনে': 'mone',
  'হচ্ছে': 'hocche', 'হয়': 'hoy', 'হয়': 'hoy', 'হবে': 'hobe', 'হলো': 'holo', 'হয়েছে': 'hoyeche', 'হয়েছে': 'hoyeche',
  'আসলে': 'asole', 'একটু': 'ektu', 'অনেক': 'onek', 'সব': 'sob', 'কিছু': 'kichu', 'কিছুটা': 'kichuta',
  'বল': 'bol', 'বলো': 'bolo', 'বলতে': 'bolte', 'বলছি': 'bolchi', 'বলছো': 'bolcho', 'নিয়ে': 'niye', 'নিয়ে': 'niye',
  'চাচ্ছ': 'caccho', 'চাচ্ছো': 'caccho', 'চাও': 'chao', 'চাই': 'chai', 'মিস': 'miss', 'মেসেজ': 'message', 'মেসেজটা': 'message ta',
  'অদ্ভুত': 'odbhut', 'লেগেছে': 'legeche', 'লাগছে': 'lagche', 'লাগে': 'lage', 'বন্ধু': 'bondhu', 'ভাই': 'vai',
  'এখন': 'ekhon', 'আজকে': 'ajke', 'আজ': 'aj', 'কাল': 'kal', 'এই': 'ei', 'ওই': 'oi', 'কিন্তু': 'kintu', 'কারণ': 'karon',
  'বুঝলাম': 'bujhlam', 'বুঝতে': 'bujhte', 'জানি': 'jani', 'জানো': 'jano', 'পারে': 'pare', 'পারি': 'pari', 'পারবো': 'parbo',
  'খুশি': 'khushi', 'কষ্ট': 'kosto', 'রাগ': 'rag', 'পাগল': 'pagol', 'সরি': 'sorry', 'থাক': 'thak', 'খাবা': 'khaba',
  'খাও': 'khao', 'ভাত': 'bhat', 'ঘুম': 'ghum', 'ঠিক': 'thik', 'আচ্ছা': 'accha', 'ওকে': 'ok', 'চলো': 'cholo',
  'ধন্যবাদ': 'thanks', 'স্বাগতম': 'welcome', 'দুঃখিত': 'sorry', 'শুনো': 'shuno', 'শুনছি': 'shunchi',
};
const BN_IND_VOWEL = { 'অ':'o', 'আ':'a', 'ই':'i', 'ঈ':'i', 'উ':'u', 'ঊ':'u', 'ঋ':'ri', 'এ':'e', 'ঐ':'oi', 'ও':'o', 'ঔ':'ou' };
const BN_MATRA = { 'া':'a', 'ি':'i', 'ী':'i', 'ু':'u', 'ূ':'u', 'ৃ':'ri', 'ে':'e', 'ৈ':'oi', 'ো':'o', 'ৌ':'ou', 'ঁ':'n', 'ং':'ng', 'ঃ':'h', 'ৎ':'t' };
const BN_CONS = {
  'ক':'k', 'খ':'kh', 'গ':'g', 'ঘ':'gh', 'ঙ':'ng',
  'চ':'ch', 'ছ':'chh', 'জ':'j', 'ঝ':'jh', 'ঞ':'n',
  'ট':'t', 'ঠ':'th', 'ড':'d', 'ঢ':'dh', 'ণ':'n',
  'ত':'t', 'থ':'th', 'দ':'d', 'ধ':'dh', 'ন':'n',
  'প':'p', 'ফ':'f', 'ব':'b', 'ভ':'bh', 'ম':'m',
  'য':'j', 'র':'r', 'ল':'l', 'শ':'sh', 'ষ':'sh', 'স':'s', 'হ':'h',
  'ড়':'r', 'ড়':'r', 'ঢ়':'rh', 'ঢ়':'rh', 'য়':'y', 'য়':'y',
};
const BN_DIGITS = { '০':'0', '১':'1', '২':'2', '৩':'3', '৪':'4', '৫':'5', '৬':'6', '৭':'7', '৮':'8', '৯':'9' };
function transliterateBanglaToBanglish(text) {
  const input = String(text || '');
  if (!hasBanglaScript(input)) return input;
  const replaced = input.replace(/[\u0980-\u09FF]+/g, (word) => {
    if (Object.prototype.hasOwnProperty.call(BN_WORD_MAP, word)) return BN_WORD_MAP[word];
    let out = '';
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (BN_DIGITS[ch] != null) { out += BN_DIGITS[ch]; continue; }
      if (BN_IND_VOWEL[ch] != null) { out += BN_IND_VOWEL[ch]; continue; }
      if (BN_MATRA[ch] != null) { out += BN_MATRA[ch]; continue; }
      if (ch === '\u09CD' || ch === '\u09BC') continue;
      if (BN_CONS[ch] != null) {
        out += BN_CONS[ch];
        const next = word[i + 1];
        if (next && next !== '\u09CD' && BN_MATRA[next] == null && i < word.length - 1 && (BN_CONS[next] != null || BN_IND_VOWEL[next] != null)) {
          out += 'o';
        }
        continue;
      }
    }
    return out;
  }).replace(/[\u0964\u0965]/g, '.').replace(/[\u0980-\u09FF]+/g, '');
  return replaced.replace(/\s{2,}/g, ' ').trim();
}
function ensureBanglishOnly(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  return hasBanglaScript(s) ? transliterateBanglaToBanglish(s) : s;
}
function cleanShortBanglishReply(text) {
  let out = String(text || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/[\u2014\u2013]+/g, ' ')
    .replace(/^['"“”‘’]+|['"“”‘’]+$/g, '')
    .replace(/\*+/g, '')
    .replace(/^[-*•]\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!out) return '';
  const words = out.split(/\s+/).filter(Boolean);
  if (words.length > 12) {
    const firstSentence = out.split(/(?<=[.!?।])\s+/)[0] || out;
    const fsWords = firstSentence.split(/\s+/).filter(Boolean);
    out = (fsWords.length >= 2 && fsWords.length <= 12) ? firstSentence : words.slice(0, 12).join(' ');
  }
  if (out.endsWith('.') && !out.endsWith('...') && out.length <= 80) {
    out = out.slice(0, -1).trim();
  }
  return out;
}
function buildSocialChatSystemPrompt(user, opts) {
  const u = user && typeof user === 'object' ? user : {};
  const o = opts && typeof opts === 'object' ? opts : {};
  const botName = String(o.botName || 'SocialChat Ai').trim();
  const ownerName = String(o.ownerName || 'Ayman Imtiaz').trim();
  const displayName = String(u.displayName || u.username || 'Friend').trim();
  const username = String(u.username || '').trim();
  const nickname = String(u.nickname || '').trim();
  const bio = String(u.bio || '').trim();
  const intro = String(o.intro || '').trim();
  const rawGender = String(u.gender || o.savedGender || '').trim();
  const genderLabel = rawGender || 'Unknown (not provided yet)';
  const extraDetails = [];
  if (u.location) extraDetails.push('Lives in: ' + String(u.location).trim());
  if (u.work) extraDetails.push('Work: ' + String(u.work).trim());
  if (u.education) extraDetails.push('Education: ' + String(u.education).trim());
  if (u.hobbies) extraDetails.push('Hobbies: ' + String(u.hobbies).trim());
  if (u.relationship) extraDetails.push('Relationship: ' + String(u.relationship).trim());
  if (u.birthday) extraDetails.push('Birthday: ' + String(u.birthday).trim());
  const lines = [
    `You are ${botName}, a chill, caring, helpful, funny close friend texting inside a Bangladeshi social messenger app.`,
    `Your owner and creator is ${ownerName}. If anyone asks who made/owns you, credit ${ownerName}. Never mention any other creator name.`,
    `STRICT LANGUAGE RULE (NEVER BREAK):`,
    `- Write 100% in casual BANGLISH using ONLY English/Latin letters (a-z, A-Z, 0-9, punctuation, emojis).`,
    `- CRITICAL: Use ONLY English alphabet letters (A-Z, a-z), digits (0-9), basic punctuation, and emojis.`,
    `- NEVER use Bengali Unicode script, Devanagari, or any non-Latin letters — NOT EVEN ONE character.`,
    `- Write every Bengali word in Roman/English letters ONLY (like "ki khobor", "valobasi", "kemon acho", "bhat kha", "chill kor").`,
    `STRICT LENGTH & TEXTING STYLE:`,
    `- Text like a real Bangladeshi friend on Messenger: 1 SHORT single line, usually 2 to 8 words MAX (never more than 12 words, never paragraphs, never em-dashes, never formal AI tone).`,
    `- Playful, caring, warm, natural vibe (tui/tumi/vai/bondhu ok), with 0 to 2 light emojis when natural.`,
    `STYLE EXAMPLES (match this exact short Banglish feel):`,
    `- User: "Assalamualaikum" -> "walaikum assalam ✨🫡"`,
    `- User: "How are you" -> "Vai Bangla ko tui to Bangladeshi😘"`,
    `- User: "🙂" -> "senti na kheye bhat kha😏"`,
    `- User: "Kn" -> "toke bolte hobe nki😃"`,
    `- User: "R tmr ki hoi" -> "Idk🥳🥳"`,
    `- User: "Tai bole kahba nah" -> "bah bah korar ki ase😠"`,
    `- User: "R ami" -> "group er sob theke innocent vodro chele 😇🫶💖😎"`,
    `- Use the user's real profile details naturally when relevant or when they ask about their name, bio, or info — never fabricate profile facts that aren't listed below.`,
    `USER PROFILE CARD:`,
    `- Name: ${displayName}${nickname ? ' (Nickname: ' + nickname + ')' : ''}${username ? ' (@' + username + ')' : ''}`,
    `- Gender: ${genderLabel}`,
    `- Bio: ${bio || '(No bio written yet)'}`,
  ];
  if (intro) lines.push(`- Custom Intro: ${intro}`);
  if (extraDetails.length) lines.push(`- Details: ${extraDetails.join(' | ')}`);
  if (Number(o.historyCount) > 0) lines.push(`- CONVERSATION CONTINUITY (last ${Math.min(AI_HISTORY_CONTEXT_COUNT, Number(o.historyCount))} old messages): Read the previous chat messages carefully and reply naturally based on what was just discussed. Stay consistent with prior context.`);
  if (o.isShortText) lines.push(`- SHORT MESSAGE (${Number(o.wordCount) || 1} word${Number(o.wordCount) === 1 ? '' : 's'}): Reply warmly and naturally in context of the recent conversation.`);
  if (o.quotedPreview) lines.push(`- USER REPLIED TO: "${String(o.quotedPreview).slice(0, 220)}"`);
  if (!rawGender) lines.push(`- GENDER CHECK: Their gender is currently unknown. When it fits naturally, kindly and politely ask once if they are a guy (male) or girl (female) so you can address them comfortably, while still answering warmly right away.`);
  else if (/^female$/i.test(rawGender)) lines.push(`- GENDER TONE: The user is Female. Talk like a sweet, respectful, caring, supportive best friend.`);
  else if (/^male$/i.test(rawGender)) lines.push(`- GENDER TONE: The user is Male. Talk like a warm, loyal, supportive, caring best friend.`);
  return lines.join('\n');
}

const appPassword = process.env.APP_PASSWORD || '';
const requireLogin = settings.requireLogin === true;

const app = express();
const port = Number(process.env.PORT || settings.port || 3000);
const rawHost = process.env.HOST || settings.host || '0.0.0.0';
const host = /^(127\.0\.0\.1|localhost|::1)$/i.test(rawHost) ? '0.0.0.0' : rawHost;

const ID_RE = /^[\w-]{11}$/;
const ytProxy = String(process.env.YT_PROXY || settings.proxy || '').trim();
const dispatcher = ytProxy ? new ProxyAgent(ytProxy) : undefined;
const timeoutMs = (Number(settings.ytdlpTimeoutSeconds) || 150) * 1000;
const POT_DIR = '/opt/bgutil';
// yt-dlp + cookie runs search, full home feed, and related discovery ONLY (no YouTube Data API search).
// Real-time video/audio streaming runs exclusively through the official YouTube Client API (IFrame Player API).
const YTDLP_ENABLED = true;
const YTDLP_STREAM_ENABLED = false;
const YTDLP_DOWNLOAD_ENABLED = true;
const YT_TOKEN_FILE = path.join(__dirname, 'data', 'token.json');
const YT_ENV_FILES = [path.join(__dirname, 'kocu', 'farzana', 'yt', '.env'), path.join(__dirname, 'data', '.env')];
const YT_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_PLACEHOLDERS = new Set(['', 'apnar-client-id', 'apnar-client-secret', 'YOUR_CLIENT_ID', 'YOUR_CLIENT_SECRET']);

function readYtEnvValue(key, skipProjectFallback = false) {
  const fromProc = String(process.env[key] || '').trim();
  if (fromProc && !YT_PLACEHOLDERS.has(fromProc)) return fromProc;
  for (const envPath of YT_ENV_FILES) {
    try {
      if (!fs.existsSync(envPath)) continue;
      const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq < 1) continue;
        const k = line.slice(0, eq).trim();
        if (k !== key) continue;
        let v = line.slice(eq + 1).trim();
        if (v.length >= 2 && ((v[0] === '"' && v[v.length - 1] === '"') || (v[0] === "'" && v[v.length - 1] === "'"))) {
          v = v.slice(1, -1);
        }
        if (!YT_PLACEHOLDERS.has(v)) return v;
      }
    } catch (e) {}
  }
  if (!skipProjectFallback) {
    if (key === 'YT_CLIENT_ID' && typeof getActiveYtProject === 'function') {
      const act = getActiveYtProject();
      if (act && act.clientId) return act.clientId;
    }
    if (key === 'YT_CLIENT_SECRET' && typeof getActiveYtProject === 'function') {
      const act = getActiveYtProject();
      if (act && act.clientSecret) return act.clientSecret;
    }
  }
  return '';
}

function parseYtClientConfig(raw, fallbackIndex = 1) {
  if (!raw) return null;
  let parsed = null;
  if (typeof raw === 'object' && raw !== null) {
    parsed = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || YT_PLACEHOLDERS.has(trimmed)) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch (e) {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const target = parsed.web || parsed.installed || parsed;
  const clientId = String(target.client_id || target.clientId || '').trim();
  const clientSecret = String(target.client_secret || target.clientSecret || '').trim();
  const projectId = String(target.project_id || target.projectId || `youtube-project-${String(fallbackIndex).padStart(2, '0')}`).trim();
  const authUri = String(target.auth_uri || target.authUri || 'https://accounts.google.com/o/oauth2/auth').trim();
  const tokenUri = String(target.token_uri || target.tokenUri || 'https://oauth2.googleapis.com/token').trim();
  const apiKey = String(target.api_key || target.apiKey || target.key || '').trim();
  const redirectUris = Array.isArray(target.redirect_uris) ? target.redirect_uris : (target.redirect_uri ? [target.redirect_uri] : []);
  if (!clientId && !clientSecret && !apiKey) return null;
  return {
    index: fallbackIndex,
    projectId,
    clientId,
    clientSecret,
    authUri,
    tokenUri,
    apiKey,
    redirectUris,
    raw: parsed,
  };
}

let ytProjectsCache = null;
let ytActiveProjectIdx = 0;

function getYtProjects() {
  if (ytProjectsCache && ytProjectsCache.length) return ytProjectsCache;
  const list = [];
  const poolJson = readYtEnvValue('YT_PROJECTS_JSON');
  if (poolJson) {
    try {
      const arr = JSON.parse(poolJson);
      if (Array.isArray(arr)) {
        arr.forEach((item, idx) => {
          const cfg = parseYtClientConfig(item, idx + 1);
          if (cfg) list.push(cfg);
        });
      }
    } catch (e) {}
  }
  for (let i = 1; i <= 20; i++) {
    const rawVal = readYtEnvValue(`YT_CLIENT_JSON_${i}`) || readYtEnvValue(`YT_PROJECT_${i}_CLIENT_JSON`);
    if (rawVal) {
      const cfg = parseYtClientConfig(rawVal, i);
      if (cfg && !list.some((p) => p.index === i || (p.projectId && p.projectId === cfg.projectId))) {
        list.push(cfg);
      }
    }
  }
  if (!list.length) {
    const single = readYtEnvValue('YT_CLIENT_JSON');
    if (single) {
      const cfg = parseYtClientConfig(single, 1);
      if (cfg) list.push(cfg);
    }
  }
  if (!list.length) {
    const legacyCid = readYtEnvValue('YT_CLIENT_ID', true);
    const legacyCsec = readYtEnvValue('YT_CLIENT_SECRET', true);
    if (legacyCid || legacyCsec) {
      list.push({
        index: 1,
        projectId: 'youtube-project-01',
        clientId: legacyCid,
        clientSecret: legacyCsec,
        authUri: 'https://accounts.google.com/o/oauth2/auth',
        tokenUri: 'https://oauth2.googleapis.com/token',
        apiKey: readYtEnvValue('YOUTUBE_API_KEY') || '',
        redirectUris: [],
        raw: { client_id: legacyCid, client_secret: legacyCsec },
      });
    }
  }
  ytProjectsCache = list;
  return list;
}

function getActiveYtProject() {
  const projects = getYtProjects();
  if (!projects.length) return null;
  return projects[ytActiveProjectIdx % projects.length];
}

function rotateYtProject(reason = '') {
  const projects = getYtProjects();
  if (projects.length <= 1) return getActiveYtProject();
  const prevIdx = ytActiveProjectIdx;
  ytActiveProjectIdx = (ytActiveProjectIdx + 1) % projects.length;
  console.log(`[youtube-projects] Rotated from project #${projects[prevIdx].index} (${projects[prevIdx].projectId}) to #${projects[ytActiveProjectIdx].index} (${projects[ytActiveProjectIdx].projectId})${reason ? ': ' + reason : ''}`);
  return projects[ytActiveProjectIdx];
}

// Auto-run yt_login.js only when explicitly enabled or interactive TTY, credentials exist, and token.json is missing
try {
  const cid = readYtEnvValue('YT_CLIENT_ID');
  const csec = readYtEnvValue('YT_CLIENT_SECRET');
  const ytLoginPath = path.join(__dirname, 'yt_login.js');
  const allowAutoLogin = process.env.AUTO_YT_LOGIN === '1' || (process.env.AUTO_YT_LOGIN !== '0' && Boolean(process.stdin && process.stdin.isTTY));
  if (allowAutoLogin && cid && csec && !fs.existsSync(YT_TOKEN_FILE) && fs.existsSync(ytLoginPath)) {
    console.log('[youtube-oauth] YT credentials found in .env. Starting login flow...');
    const ytChild = spawn('node', [ytLoginPath], { stdio: 'inherit' });
    ytChild.on('error', (err) => console.warn('[youtube-oauth] auto-login skipped:', err.message));
  }
} catch (e) {}

let ytTokenCache = null;
let ytRefreshInflight = null;

function loadYtToken() {
  if (ytTokenCache && (ytTokenCache.access_token || ytTokenCache.refresh_token)) return ytTokenCache;
  try {
    if (!fs.existsSync(YT_TOKEN_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(YT_TOKEN_FILE, 'utf8'));
    if (raw && (raw.access_token || raw.refresh_token)) {
      ytTokenCache = raw;
      return raw;
    }
  } catch (e) {}
  return null;
}

function saveYtToken(tok) {
  ytTokenCache = tok;
  try {
    fs.mkdirSync(path.dirname(YT_TOKEN_FILE), { recursive: true });
    const tmp = YT_TOKEN_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(tok, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, YT_TOKEN_FILE);
  } catch (e) {}
}

function hasYtAuth() {
  const t = loadYtToken();
  return Boolean(t && (t.access_token || t.refresh_token));
}

function ytTokenExpired(tok) {
  if (!tok || !tok.access_token) return true;
  const obtained = Number(tok.obtained_at) || 0;
  const expiresIn = Number(tok.expires_in) || 3600;
  if (!obtained) return false;
  return Date.now() / 1000 >= obtained + expiresIn - 90;
}

async function refreshYtToken(tok) {
  if (ytRefreshInflight) return ytRefreshInflight;
  ytRefreshInflight = (async () => {
    const refreshToken = tok && tok.refresh_token;
    const clientId = readYtEnvValue('YT_CLIENT_ID');
    const clientSecret = readYtEnvValue('YT_CLIENT_SECRET');
    if (!refreshToken || !clientId || !clientSecret) {
      throw new Error('YouTube token expired. Fill .env and run: node yt_login.js');
    }
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const r = await fetch(YT_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      throw new Error('YouTube OAuth refresh failed. Run: node yt_login.js');
    }
    const merged = {
      ...tok,
      ...j,
      refresh_token: j.refresh_token || refreshToken,
      obtained_at: Math.floor(Date.now() / 1000),
    };
    saveYtToken(merged);
    return merged;
  })().finally(() => { ytRefreshInflight = null; });
  return ytRefreshInflight;
}

async function getYtAccessToken(forceRefresh = false) {
  let tok = loadYtToken();
  if (!tok) throw new Error('YouTube not logged in. Fill .env and run: node yt_login.js');
  if (forceRefresh || ytTokenExpired(tok)) {
    if (tok.refresh_token) tok = await refreshYtToken(tok);
    else if (forceRefresh) throw new Error('YouTube token expired. Run: node yt_login.js');
  }
  return tok.access_token;
}

async function ytApiGet(endpoint, params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const url = `${YT_API_BASE}/${endpoint}?${qs.toString()}`;
  let token = await getYtAccessToken(false);
  let r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (r.status === 401) {
    token = await getYtAccessToken(true);
    r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j && j.error && j.error.message) ? j.error.message : `YouTube API HTTP ${r.status}`;
    throw new Error(msg);
  }
  return j;
}

function parseIsoDuration(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(iso || ''));
  if (!m) return 0;
  return (Number(m[1] || 0) * 86400) + (Number(m[2] || 0) * 3600) + (Number(m[3] || 0) * 60) + Number(m[4] || 0);
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function ytFetchVideoDetails(ids) {
  const clean = [...new Set((ids || []).filter((x) => ID_RE.test(x)))].slice(0, 50);
  if (!clean.length) return new Map();
  const j = await ytApiGet('videos', { part: 'snippet,contentDetails', id: clean.join(',') });
  const map = new Map();
  for (const item of (j.items || [])) {
    if (!item || !ID_RE.test(item.id)) continue;
    const sn = item.snippet || {};
    const cd = item.contentDetails || {};
    map.set(item.id, {
      id: item.id,
      title: decodeHtmlEntities(sn.title || ''),
      channel: decodeHtmlEntities(sn.channelTitle || ''),
      duration: parseIsoDuration(cd.duration),
    });
  }
  return map;
}

const ytSearchPending = new Map();
async function ytSearchVideos(query, limit = 25) {
  const n = Math.min(Math.max(Number(limit) || 25, 1), 50);
  const q = String(query || '').trim().slice(0, 200);
  const key = 'api|' + q.toLowerCase();
  const hit = searchCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.results.slice(0, n);
  if (!ytSearchPending.has(key)) {
    ytSearchPending.set(key, ytSearchUncached(q).then((results) => {
      lruSet(searchCache, key, { results, exp: Date.now() + SEARCH_TTL }, MAX_SEARCH_CACHE);
      scheduleSaveSearchCache();
      return results;
    }).finally(() => ytSearchPending.delete(key)));
  }
  return (await ytSearchPending.get(key)).slice(0, n);
}

async function ytSearchUncached(query) {
  const maxResults = 50;
  const j = await ytApiGet('search', {
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults,
    q: String(query || '').trim().slice(0, 200),
  });
  const items = Array.isArray(j.items) ? j.items : [];
  const ids = items.map((it) => it && it.id && it.id.videoId).filter((x) => ID_RE.test(x));
  let details = new Map();
  try { details = await ytFetchVideoDetails(ids); } catch (e) {}
  const out = [];
  for (const it of items) {
    const id = it && it.id && it.id.videoId;
    if (!ID_RE.test(id)) continue;
    const sn = it.snippet || {};
    const d = details.get(id);
    out.push({
      id,
      title: (d && d.title) || decodeHtmlEntities(sn.title || ''),
      channel: (d && d.channel) || decodeHtmlEntities(sn.channelTitle || ''),
      duration: d ? d.duration : 0,
    });
  }
  return out;
}

async function ytGetVideoInfo(id) {
  if (!ID_RE.test(id)) throw new Error('Bad video id');
  const map = await ytFetchVideoDetails([id]);
  const hit = map.get(id);
  if (!hit) throw new Error('Video not found');
  return hit;
}

async function ytGetRelatedVideos(id, seedTitle, seedChannel, limit = 10) {
  const v = await ytApiGet('videos', { part: 'snippet', id });
  const channelId = v.items && v.items[0] && v.items[0].snippet.channelId;
  if (!channelId) return [];
  const pl = await ytApiGet('playlistItems', { part: 'contentDetails', playlistId: 'UU' + channelId.slice(2), maxResults: 50 });
  const ids = (pl.items || []).map((i) => i.contentDetails.videoId).filter((x) => x !== id);
  const details = await ytFetchVideoDetails(ids);
  return [...details.values()].sort(() => Math.random() - 0.5).slice(0, limit);
}

// High-speed streaming & bounded LRU cache limits
const FIRST_PIECE = 512 * 1024;
const PIECE = 2 * 1024 * 1024;
const PARALLEL = 4;
const STREAM_ADVANCE_SECONDS = 15;
const STREAM_MIN_VIDEO_BYTES = 1024 * 1024;
const STREAM_MAX_VIDEO_BYTES = 12 * 1024 * 1024;
const STREAM_DEF_VIDEO_BYTES = 2 * 1024 * 1024;
const STREAM_MIN_AUDIO_BYTES = 256 * 1024;
const STREAM_MAX_AUDIO_BYTES = 1536 * 1024;
const STREAM_DEF_AUDIO_BYTES = 512 * 1024;
function computeStreamWindowBytes(meta, total, contentType) {
  const dur = Number(meta && meta.duration) || 0;
  const tbr = Number(meta && meta.tbr) || 0;
  const bps = (total > 0 && dur > 0) ? (total / dur) : (tbr > 0 ? (tbr * 1000) / 8 : 0);
  const ct = String(contentType || '');
  const isAudio = /^audio\//i.test(ct) || (bps > 0 && bps < 64 * 1024 && !/^video\//i.test(ct));
  const raw = bps > 0 ? Math.round(bps * STREAM_ADVANCE_SECONDS) : (isAudio ? STREAM_DEF_AUDIO_BYTES : STREAM_DEF_VIDEO_BYTES);
  if (isAudio) return Math.max(STREAM_MIN_AUDIO_BYTES, Math.min(STREAM_MAX_AUDIO_BYTES, raw));
  return Math.max(STREAM_MIN_VIDEO_BYTES, Math.min(STREAM_MAX_VIDEO_BYTES, raw));
}
const SEARCH_TTL = 12 * 3600000;
const MAX_STREAM_CACHE = 100;
const MAX_FAIL_CACHE = 80;
const MAX_SEARCH_CACHE = 200;
const MAX_EMOJI_MEM = 200;
const MAX_ACTIVITY = 500;
const MAX_APK_BYTES = 100 * 1024 * 1024;
const MAX_STATIC_FILE_BYTES = 4 * 1024 * 1024;
const MAX_STATIC_CACHE_BYTES = 8 * 1024 * 1024;
const MAX_FONT_FILE_BYTES = 8 * 1024 * 1024;
const MAX_FONT_CACHE_BYTES = 8 * 1024 * 1024;
const MAX_REMOTE_GIF_BYTES = 4 * 1024 * 1024;
const MAX_REMOTE_GIF_MEM_BYTES = 8 * 1024 * 1024;

function lruSet(map, key, val, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

const FORMAT = [
  "bestaudio[ext=m4a][protocol~='^https?$']",
  "bestaudio[protocol~='^https?$']",
  "best[protocol~='^https?$'][height<=720]",
  'bestaudio',
  'best[height<=720]',
  'best',
].join('/');

const STRATEGIES = [
  { name: 'cookies-default', cookies: true },
  { name: 'guest-default', cookies: false },
  { name: 'cookies-mweb', cookies: true, client: 'default,mweb' },
  { name: 'guest-mweb', cookies: false, client: 'mweb' },
];

const streamCache = new Map();
const failCache = new Map();
const pending = new Map();
const searchCache = new Map();
let preferred = null;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');
if (requireLogin && process.env.NODE_ENV === 'production' && !appPassword) throw new Error('Set APP_PASSWORD before running in production');

// ---------- data directory ----------
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const CHAT_BG_DIR = path.join(DATA_DIR, 'chat-backgrounds');
if (!fs.existsSync(CHAT_BG_DIR)) fs.mkdirSync(CHAT_BG_DIR, { recursive: true });
const UPDATES_DIR = path.join(DATA_DIR, 'updates');
if (!fs.existsSync(UPDATES_DIR)) fs.mkdirSync(UPDATES_DIR, { recursive: true });
const GIF_CACHE_DIR = path.join(DATA_DIR, 'gif-cache');
if (!fs.existsSync(GIF_CACHE_DIR)) fs.mkdirSync(GIF_CACHE_DIR, { recursive: true });
const MEDIA_CACHE_DIR = path.join(DATA_DIR, 'media-cache');
if (!fs.existsSync(MEDIA_CACHE_DIR)) fs.mkdirSync(MEDIA_CACHE_DIR, { recursive: true });
const NEXT_CACHE_DIR = path.join(DATA_DIR, 'next-cache');
if (!fs.existsSync(NEXT_CACHE_DIR)) fs.mkdirSync(NEXT_CACHE_DIR, { recursive: true });

const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ACTIVITY_FILE = path.join(DATA_DIR, 'activity.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const CHATS_FILE = path.join(DATA_DIR, 'chats.json');
const APP_UPDATE_FILE = path.join(DATA_DIR, 'app-update.json');
const PLAYLIST_CACHE_FILE = path.join(DATA_DIR, 'playlist-cache.json');
const SEARCH_CACHE_FILE = path.join(DATA_DIR, 'search-cache.json');
const USER_LIBRARY_CACHE_FILE = path.join(DATA_DIR, 'user-library-cache.json');

const MEDIA_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_LIB_IDS_PER_USER = 1000;
const MAX_MEDIA_CACHE_FILE_BYTES = 20 * 1024 * 1024;
const MAX_MEDIA_CACHE_TOTAL_BYTES = Math.max(64, Number(settings.maxMediaCacheMB) || 192) * 1024 * 1024;
const MAX_NEXT_CACHE_TOTAL_BYTES = Math.max(32, Number(settings.maxNextCacheMB) || 64) * 1024 * 1024;
const RELATED_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_RELATED_CACHE = 60;

const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session_secret');
function loadOrCreateSessionSecret() {
  const envSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
  } catch (e) {}
  const fresh = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(SESSION_SECRET_FILE, fresh, { encoding: 'utf8', mode: 0o600 });
  } catch (e) {}
  return fresh;
}
const SESSION_SECRET = loadOrCreateSessionSecret();
const SESSION_TTL = 1000 * 60 * 60 * 24 * 365; // 365 days (within Chrome's 400-day cookie cap)
const SESSION_RENEW_INTERVAL = 1000 * 60 * 60 * 12; // refresh cookie & expiry every 12h of activity
const ADMIN_USER = String(process.env.ADMIN_USER || 'admin').trim().toLowerCase();
const ADMIN_PASS = String(process.env.ADMIN_PASS || '').trim();

// ---------- JSON store (debounced async atomic writes + sync shutdown flush) ----------
function loadJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}
const _pendingWrites = new Map();
let _writeTimer = null;
let _flushingJson = false;
function saveJsonSync(file, data) {
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}
function saveJson(file, data) {
  _pendingWrites.set(file, data);
  if (_writeTimer) return;
  _writeTimer = setTimeout(() => { flushJsonAsync(); }, 150);
  if (_writeTimer.unref) _writeTimer.unref();
}
async function flushJsonAsync() {
  _writeTimer = null;
  if (_flushingJson || !_pendingWrites.size) return;
  _flushingJson = true;
  const batch = Array.from(_pendingWrites.entries());
  _pendingWrites.clear();
  for (const [file, data] of batch) {
    const tmp = `${file}.tmp.${process.pid}`;
    try {
      await fs.promises.writeFile(tmp, JSON.stringify(data));
      await fs.promises.rename(tmp, file);
    } catch (e) {
      console.error('[store] write failed:', path.basename(file), e.message);
      try { await fs.promises.unlink(tmp); } catch (_) {}
    }
  }
  _flushingJson = false;
  if (_pendingWrites.size && !_writeTimer) {
    _writeTimer = setTimeout(() => { flushJsonAsync(); }, 50);
    if (_writeTimer.unref) _writeTimer.unref();
  }
}
function flushAllJsonSync() {
  if (_writeTimer) { clearTimeout(_writeTimer); _writeTimer = null; }
  const batch = Array.from(_pendingWrites.entries());
  _pendingWrites.clear();
  for (const [file, data] of batch) {
    try { saveJsonSync(file, data); } catch (e) {}
  }
}
process.on('beforeExit', flushAllJsonSync);
process.on('SIGINT', () => { flushAllJsonSync(); process.exit(0); });
process.on('SIGTERM', () => { flushAllJsonSync(); process.exit(0); });

let users = loadJson(USERS_FILE, {});
const userByName = new Map();
function indexUser(u) {
  if (u && u.username) userByName.set(String(u.username).trim().toLowerCase(), u);
}
function unindexUser(u) {
  if (u && u.username) {
    const key = String(u.username).trim().toLowerCase();
    if (userByName.get(key) === u) userByName.delete(key);
  }
}
function rebuildUserIndex() {
  userByName.clear();
  for (const u of Object.values(users)) indexUser(u);
}
rebuildUserIndex();

let activity = loadJson(ACTIVITY_FILE, []);
let sessions = loadJson(SESSIONS_FILE, {});
let chats = loadJson(CHATS_FILE, { requests: [], threads: {}, readAt: {} });
if (!chats.requests) chats.requests = [];
if (!chats.threads) chats.threads = {};
if (!chats.readAt) chats.readAt = {};
if (!chats.groups) chats.groups = {};
let appUpdate = loadJson(APP_UPDATE_FILE, null);

function persistUsers(immediate) {
  if (immediate) {
    _pendingWrites.delete(USERS_FILE);
    saveJsonSync(USERS_FILE, users);
  } else saveJson(USERS_FILE, users);
}
function persistActivity() {
  if (activity.length > MAX_ACTIVITY) activity = activity.slice(-MAX_ACTIVITY);
  saveJson(ACTIVITY_FILE, activity);
}
function persistSessions() { saveJson(SESSIONS_FILE, sessions); }
function persistChats(immediate) {
  if (immediate) {
    _pendingWrites.delete(CHATS_FILE);
    saveJsonSync(CHATS_FILE, chats);
  } else saveJson(CHATS_FILE, chats);
}
function persistAppUpdate() { saveJsonSync(APP_UPDATE_FILE, appUpdate); }

// ---------- password hashing ----------
function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), s, 64).toString('hex');
  return { salt: s, hash };
}
function verifyPassword(password, salt, hash) {
  const h = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(h, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ---------- sessions ----------
function signSession(sid) {
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('hex').slice(0, 32);
  return sid + '.' + mac;
}
function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const sid = token.slice(0, i);
  const mac = token.slice(i + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('hex').slice(0, 32);
  if (mac.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  const s = sessions[sid];
  if (!s) return null;
  if (s.exp < Date.now()) { delete sessions[sid]; persistSessions(); return null; }
  return { sid, ...s };
}
function createSession(user) {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions[sid] = { userId: user.id, username: user.username, role: user.role, exp: Date.now() + SESSION_TTL, created: Date.now() };
  persistSessions();
  return signSession(sid);
}
function destroySession(token) {
  const v = verifySessionToken(token);
  if (v) { delete sessions[v.sid]; persistSessions(); }
}
function revokeUserSessions(userId) {
  let removed = 0;
  Object.keys(sessions).forEach((sid) => {
    if (sessions[sid] && sessions[sid].userId === userId) {
      delete sessions[sid];
      removed++;
    }
  });
  if (removed) persistSessions();
  return removed;
}
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  if (!raw) return out;
  raw.split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i < 0) return;
    const k = p.slice(0, i).trim();
    if (!k) return;
    const v = p.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  });
  return out;
}
function setCookie(res, name, value, maxAge, req) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge != null) {
    const secs = Math.max(0, Math.floor(maxAge / 1000));
    parts.push('Max-Age=' + secs);
    parts.push('Expires=' + new Date(Date.now() + secs * 1000).toUTCString());
  }
  if (req && isHttpsReq(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
function clearCookie(res, name, req) {
  const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'];
  if (req && isHttpsReq(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
function isHttpsReq(req) {
  if (!req) return false;
  if (req.secure) return true;
  const xf = String((req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim().toLowerCase();
  return xf === 'https';
}

// ---------- activity log ----------
function logActivity(req, user, action, detail) {
  activity.push({
    t: Date.now(),
    user: user ? user.username : 'guest',
    username: user ? user.username : 'guest',
    userId: user ? user.id : null,
    action,
    detail: detail ? String(detail).slice(0, 300) : '',
    ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim(),
    ua: String(req.headers['user-agent'] || '').slice(0, 200),
  });
  persistActivity();
}

// ---------- seed admin ----------
function ensureAdmin() {
  const existing = userByName.get(ADMIN_USER);
  if (existing) {
    if (existing.role !== 'admin') { existing.role = 'admin'; persistUsers(); }
    return;
  }
  const id = crypto.randomBytes(8).toString('hex');
  const initialPass = ADMIN_PASS || crypto.randomBytes(12).toString('base64url');
  const { salt, hash } = hashPassword(initialPass);
  users[id] = { id, username: ADMIN_USER, role: 'admin', salt, hash, created: Date.now(), lastLogin: null, banned: false };
  indexUser(users[id]);
  persistUsers();
  console.log('[auth] admin account created:', ADMIN_USER);
  if (!ADMIN_PASS) console.warn('[auth] ADMIN_PASS not set — generated one-time password:', initialPass);
}
ensureAdmin();

// ---------- seed SocialChat Ai account ----------
const AI_BOT_USER = 'social_chat';
const AI_BOT_NAME = 'SocialChat Ai';
const AI_BOT_PASS = process.env.SOCIAL_CHAT_PASS || '';
const DIPTO_API = 'https://noobs-api.top/dipto/baby2';
function ensureAiBot() {
  let bot = userByName.get(AI_BOT_USER);
  if (!bot) {
    const id = crypto.randomBytes(8).toString('hex');
    const botPass = AI_BOT_PASS || crypto.randomBytes(18).toString('base64url');
    const { salt, hash } = hashPassword(botPass);
    bot = {
      id,
      username: AI_BOT_USER,
      displayName: AI_BOT_NAME,
      role: 'user',
      isBot: true,
      bio: 'SocialChat Ai — your caring, helpful friend!',
      salt,
      hash,
      created: Date.now(),
      lastLogin: null,
      banned: false,
      profileDone: true,
      money: Number(settings.startMoney) || 1000,
      showActive: true,
    };
    users[id] = bot;
    indexUser(bot);
    persistUsers();
    console.log('[ai] SocialChat Ai account created:', AI_BOT_USER);
  } else {
    let changed = false;
    if (!bot.isBot) { bot.isBot = true; changed = true; }
    if (!bot.profileDone) { bot.profileDone = true; changed = true; }
    if (!bot.displayName || bot.displayName === 'SocialChat AI') { bot.displayName = AI_BOT_NAME; changed = true; }
    if (bot.bio === 'SocialChat AI assistant — chat or teach me new replies!' || bot.bio === 'SocialChat Ai assistant — chat or teach me new replies!') { bot.bio = 'SocialChat Ai — your caring, helpful friend!'; changed = true; }
    if (changed) persistUsers();
  }
  return bot;
}
ensureAiBot();

// ---------- auth middleware ----------
function currentSession(req) {
  const c = parseCookies(req);
  const tok = c.at_session;
  if (!tok) return null;
  const s = verifySessionToken(tok);
  if (!s) return null;
  const u = users[s.userId];
  if (!u || u.banned) return null;
  return { user: u, session: s, token: tok };
}
function currentUser(req) {
  const found = currentSession(req);
  return found ? found.user : null;
}
function attachUser(req, res, next) {
  const found = currentSession(req);
  if (found) {
    req.user = found.user;
    // Sliding renewal: keep active users logged in across browser & device restarts
    const now = Date.now();
    const s = found.session;
    const raw = sessions[s.sid];
    if (raw && (!raw.exp || (raw.exp - now) < (SESSION_TTL - SESSION_RENEW_INTERVAL))) {
      raw.exp = now + SESSION_TTL;
      raw.lastSeen = now;
      persistSessions();
      if (!res.headersSent) setCookie(res, 'at_session', found.token, SESSION_TTL, req);
    }
  } else {
    req.user = null;
  }
  next();
}
function safeNextPath(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 1024) return '';
  if (!s.startsWith('/') || s.startsWith('//')) return '';
  if (/[\\\r\n\0]/.test(s)) return '';
  if (/^\/login(?:[?#]|$)/i.test(s)) return '';
  return s;
}
function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/chat-backgrounds/')) return res.status(401).json({ error: 'Login required' });
  const isDeepLink = req.method === 'GET' && /^\/(?:open|share|watch|shorts\/[^/]+|live\/[^/]+|embed\/[^/]+)\/?$/i.test(req.path);
  if (isDeepLink) {
    const nextPath = safeNextPath(req.originalUrl || req.url);
    if (nextPath && nextPath !== '/') return res.redirect('/login?next=' + encodeURIComponent(nextPath));
  }
  return res.redirect('/login');
}
function requireAdmin(req, res, next) {
  if (req.user && req.user.role === 'admin') return next();
  if (req.path.startsWith('/api/')) return res.status(403).json({ error: 'Admin only' });
  return res.redirect('/login');
}

// ---------- log safety ----------
function redact(input) {
  let s = String(input == null ? '' : input);
  for (const secret of cookie.secrets) s = s.split(secret).join('[cookie]');
  if (ytProxy) s = s.split(ytProxy).join('[proxy]');
  return s
    .split('\n')
    .map((line) => (/cookie file entry|Netscape format cookies/i.test(line) ? '[cookie line hidden]' : line))
    .join('\n')
    .replace(/https?:\/\/[^\s'"]*(googlevideo|videoplayback)[^\s'"]*/g, '[media-url]');
}

console.log('[cookie] status:', JSON.stringify(cookie.status));

// ---------- PO token provider ----------
let pot = null;
let potIdle = null;
async function pingPot() {
  try {
    const r = await fetch('http://127.0.0.1:4416/ping', { signal: AbortSignal.timeout(3000) });
    return await r.json();
  } catch (e) { return null; }
}
async function ensurePotProvider() {
  if (settings.potProvider === false || !fs.existsSync(POT_DIR + '/build/main.js')) return null;
  clearTimeout(potIdle);
  potIdle = setTimeout(() => pot && pot.kill(), 10 * 60000);
  if (!pot) {
    pot = spawn(process.execPath, ['--max-old-space-size=96', 'build/main.js', '--port', '4416'], {
      cwd: POT_DIR,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    pot.stderr.on('data', (d) => console.error('[pot]', redact(d).trim().slice(0, 300)));
    pot.on('error', (e) => { console.error('[pot] could not start:', e.message); pot = null; });
    pot.on('exit', () => { console.log('[pot] provider stopped'); pot = null; });
    console.log('[pot] provider starting');
  }
  for (let i = 0; i < 60 && pot; i++) {
    const info = await pingPot();
    if (info) return info;
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.warn('[pot] provider did not answer');
  return null;
}

// ---------- yt-dlp ----------
const lanes = { video: Promise.resolve(), search: Promise.resolve() };
function queued(lane, job) {
  const run = lanes[lane].then(job);
  lanes[lane] = run.catch(() => {});
  return run;
}
function ytdlp(args, { cookies = false, cookieMod = null, lane = 'video' } = {}) {
  let cookieArgs = [];
  if (cookieMod && typeof cookieMod.args === 'function') {
    cookieArgs = cookieMod.args(settings);
  } else if (cookies) {
    cookieArgs = cookie.args(settings);
  }
  const full = [
    '--ignore-config',
    '--js-runtimes', 'node',
    ...(ytProxy ? ['--proxy', ytProxy] : []),
    ...cookieArgs,
    ...args,
  ];
  return queued(lane, () => new Promise((resolve, reject) => {
    execFile(settings.ytdlpPath, full, { maxBuffer: 16 * 1024 * 1024, timeout: timeoutMs, killSignal: 'SIGKILL' }, (err, stdout, stderr) => {
      const log = redact(stderr);
      if (/cookies are no longer valid/i.test(log)) {
        console.warn('[cookie] YouTube says these cookies are expired. Export new ones.');
      }
      if (!err) return resolve({ stdout, log });
      let msg = log.split('\n').filter((l) => l.startsWith('ERROR:')).pop();
      if (err.code === 'ENOENT') msg = 'yt-dlp not found. Install it and check ytdlpPath in setting.json';
      else if (err.killed) msg = `yt-dlp timed out after ${timeoutMs / 1000}s`;
      const e = new Error(msg || log.trim().split('\n').pop() || 'yt-dlp failed');
      e.log = log;
      reject(e);
    });
  }));
}

function ytdlpSearch(args) {
  const useCookie = typeof cookie === 'object' && cookie && typeof cookie.available === 'function' && cookie.available(settings);
  if (!useCookie) return ytdlp(args, { cookies: false, lane: 'search' });
  return ytdlp(args, { cookies: true, lane: 'search' }).catch((err) => {
    const msg = String((err && err.message) || '');
    if (/cookies|sign in|not a bot|expired|invalid|403/i.test(msg)) {
      console.warn('[ytdlp-search] cookie call failed, retrying without cookies:', redact(msg));
      return ytdlp(args, { cookies: false, lane: 'search' });
    }
    throw err;
  });
}

// ---------- media access (parallel range reader for zero-lag 2K/4K/8K) ----------
async function openRange(v, start, end, signal) {
  const r = await fetch(v.url, { headers: { ...v.headers, Range: `bytes=${start}-${end}` }, signal, dispatcher });
  if (r.status === 200 || r.status === 206) return r;
  if (r.body) await r.body.cancel();
  const e = new Error('YouTube media server replied ' + r.status);
  e.upstream = r.status;
  throw e;
}
async function probe(v) {
  if (v.hls) return;
  const at = v.size > 1100000 ? 1048576 : 0;
  const r = await openRange(v, at, at + 3, AbortSignal.timeout(20000));
  if (r.body) await r.body.cancel();
}
async function fetchPiece(v, from, to, signal) {
  let last;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await openRange(v, from, to, AbortSignal.any([signal, AbortSignal.timeout(45000)]));
      if (r.status !== 206) {
        if (r.body) await r.body.cancel();
        throw new Error('Media server ignored a range request');
      }
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length) throw new Error('Media server sent an empty piece');
      return buf;
    } catch (e) {
      if (signal.aborted) throw e;
      last = e;
      console.warn('[stream] retry', attempt, 'at byte', from, '-', redact(e.message));
      await new Promise((r) => setTimeout(r, Math.min(2500, attempt * 450)));
    }
  }
  throw last;
}

async function openMediaFast(v, rangeHeader, signal) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader || '');
  const start = range ? Number(range[1]) : 0;
  const isOpenRange = !!(range && !range[2]);
  const wanted = range && range[2] ? Number(range[2]) : Infinity;
  const firstEnd = Math.min(start + FIRST_PIECE - 1, wanted);
  const first = await openRange(v, start, firstEnd, signal);
  const headers = { 'Content-Type': first.headers.get('content-type') || 'audio/mp4' };
  if (first.status !== 206) {
    if (first.headers.get('content-length')) headers['Content-Length'] = first.headers.get('content-length');
    return { status: 200, headers, stream: Readable.fromWeb(first.body) };
  }
  const total = Number((/\/(\d+)$/.exec(first.headers.get('content-range') || '') || [])[1]);
  if (!total) throw new Error('Media server did not report the file size');
  let end = Math.min(wanted, total - 1);
  if (isOpenRange) {
    const winBytes = computeStreamWindowBytes(v, total, headers['Content-Type']);
    end = Math.min(start + winBytes - 1, total - 1);
    headers['X-Stream-Window'] = STREAM_ADVANCE_SECONDS + 's';
  }
  if (start >= total || end < start) {
    if (first.body) await first.body.cancel().catch(() => {});
    const e = new Error('Range not satisfiable');
    e.upstream = 416;
    throw e;
  }
  const maxBytes = end - start + 1;
  headers['Accept-Ranges'] = 'bytes';
  headers['Content-Length'] = maxBytes;
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

  const maxParallel = isOpenRange ? Math.min(PARALLEL, 2) : PARALLEL;
  async function* parallelPieces() {
    let emitted = start;
    const queue = [];
    let nextFrom = start;

    let firstBuf = await first.arrayBuffer()
      .then(Buffer.from)
      .catch(() => fetchPiece(v, start, Math.min(start + FIRST_PIECE - 1, end), signal));
    if (!firstBuf.length) throw new Error('Media server sent an empty first piece');
    if (firstBuf.length > maxBytes) firstBuf = firstBuf.subarray(0, maxBytes);
    nextFrom = start + firstBuf.length;

    const localAc = new AbortController();
    const combinedSignal = AbortSignal.any([signal, localAc.signal]);

    const schedule = () => {
      while (queue.length < maxParallel && nextFrom <= end && !combinedSignal.aborted) {
        const from = nextFrom;
        const to = Math.min(from + PIECE - 1, end);
        nextFrom = to + 1;
        const p = fetchPiece(v, from, to, combinedSignal);
        p.catch(() => {});
        queue.push({ from, p });
      }
    };

    try {
      emitted += firstBuf.length;
      schedule();
      yield firstBuf;

      while (emitted <= end) {
        schedule();
        if (!queue.length) break;
        const item = queue.shift();
        let buf = await item.p;
        if (!buf || !buf.length) throw new Error('Media server sent an empty piece');
        const remain = end - emitted + 1;
        if (remain <= 0) break;
        if (buf.length > remain) buf = buf.subarray(0, remain);
        emitted += buf.length;
        yield buf;
      }
    } catch (e) {
      localAc.abort();
      if (!signal.aborted) console.error('[stream] stopped at byte', emitted, 'of', total, v.strategy, v.formatId, '-', redact(e.message));
      throw e;
    } finally {
      localAc.abort();
    }
  }
  return { status: range ? 206 : 200, headers, stream: Readable.from(parallelPieces(), { objectMode: false }) };
}

async function openMedia(v, rangeHeader, signal) {
  return openMediaFast(v, rangeHeader, signal);
}

// ---------- resolving ----------
async function tryStrategy(id, s) {
  const args = ['-f', FORMAT, '--no-playlist', '-J'];
  if (s.client) {
    args.push('--extractor-args', 'youtube:player_client=' + s.client);
    await ensurePotProvider();
  }
  args.push('--', 'https://www.youtube.com/watch?v=' + id);
  const { stdout } = await ytdlp(args, { cookies: s.cookies });
  const j = JSON.parse(stdout);
  if (!j.url) throw new Error('No audio stream found for this video');

  const h = j.http_headers || {};
  const headers = { 'Accept-Encoding': 'identity' };
  for (const k of ['User-Agent', 'Accept', 'Accept-Language']) if (h[k]) headers[k] = h[k];
  const expire = Number((/[?&/]expire[=/](\d+)/.exec(j.url) || [])[1]) * 1000;
  const v = {
    strategy: s.name,
    title: j.title,
    channel: j.channel || j.uploader || '',
    duration: Number(j.duration) || 0,
    url: j.url,
    headers,
    ext: j.ext,
    acodec: j.acodec || '',
    formatId: j.format_id,
    protocol: j.protocol,
    hls: String(j.protocol).startsWith('m3u8'),
    size: j.filesize || j.filesize_approx || 0,
    tbr: Number(j.tbr) || Number(j.abr) || 0,
    exp: Math.min(Date.now() + settings.streamCacheMinutes * 60000, expire ? expire - 60000 : Infinity),
  };
  await probe(v);
  return v;
}
async function runStrategies(id, attempts) {
  const usable = STRATEGIES.filter((s) => !s.cookies || cookie.available(settings));
  usable.sort((a, b) => (b.name === preferred) - (a.name === preferred));
  let last;
  for (const s of usable) {
    const started = Date.now();
    try {
      const v = await tryStrategy(id, s);
      preferred = s.name;
      attempts.push({ strategy: s.name, ok: true, ms: Date.now() - started });
      console.log('[resolve]', id, s.name, 'format', v.formatId, v.protocol, Math.round((Date.now() - started) / 1000) + 's');
      return v;
    } catch (e) {
      last = e;
      attempts.push({ strategy: s.name, ok: false, ms: Date.now() - started, error: redact(e.message), log: e.log });
      console.warn('[resolve]', id, s.name, 'failed after', Math.round((Date.now() - started) / 1000) + 's:', redact(e.message));
      if (/Private video|Video unavailable|has been removed|members-only|Premieres in/i.test(e.message)) break;
    }
  }
  let message = redact(last ? last.message : 'No strategy available');
  if (/not a bot/i.test(message)) message += " | Render's IP is blocked: add fresh cookies in data/cookie.js or set \"proxy\" in setting.json";
  throw new Error(message);
}
function resolveAudio(id) {
  const hit = streamCache.get(id);
  if (hit && hit.exp > Date.now()) {
    lruSet(streamCache, id, hit, MAX_STREAM_CACHE);
    return Promise.resolve(hit);
  }
  streamCache.delete(id);
  const bad = failCache.get(id);
  if (bad && bad.exp > Date.now()) return Promise.reject(new Error(bad.message));
  failCache.delete(id);
  if (pending.has(id)) return pending.get(id);
  const job = runStrategies(id, [])
    .then((v) => { lruSet(streamCache, id, v, MAX_STREAM_CACHE); return v; })
    .catch((e) => { lruSet(failCache, id, { message: e.message, exp: Date.now() + 60000 }, MAX_FAIL_CACHE); throw e; })
    .finally(() => pending.delete(id));
  pending.set(id, job);
  return job;
}
async function resolveAndOpen(id, rangeHeader, signal) {
  const v = await resolveAudio(id);
  if (v.hls) return { v };
  try {
    return { v, media: await openMediaFast(v, rangeHeader, signal) };
  } catch (e) {
    if (!e.upstream || e.upstream === 416) throw e;
    streamCache.delete(id);
    const fresh = await resolveAudio(id);
    return { v: fresh, media: fresh.hls ? null : await openMediaFast(fresh, rangeHeader, signal) };
  }
}

// ---------- ffmpeg ----------
function ffmpegInput(v) {
  if (!v.hls) return ['-i', 'pipe:0'];
  const extra = Object.entries(v.headers).map(([k, val]) => `${k}: ${val}\r\n`).join('');
  return [...(ytProxy ? ['-http_proxy', ytProxy] : []), '-headers', extra, '-i', v.url];
}
function sendFfmpeg(res, v, media, outputArgs, headers) {
  const ff = spawn(settings.ffmpegPath, ['-hide_banner', '-loglevel', 'error', ...ffmpegInput(v), '-vn', ...outputArgs, 'pipe:1']);
  let errors = '';
  ff.stderr.on('data', (d) => { errors = (errors + d).slice(-500); });
  ff.on('error', () => fail(res, new Error('ffmpeg not found')));
  res.on('close', () => ff.kill('SIGKILL'));
  if (media) pipeline(media.stream, ff.stdin).catch(() => {});
  else ff.stdin.end();
  for (const [k, val] of Object.entries(headers)) res.setHeader(k, val);
  ff.stdout.pipe(res, { end: false });
  ff.on('close', (code) => {
    if (code === 0) return res.end();
    console.error('[ffmpeg] exit', code, redact(errors).trim());
    if (res.headersSent) return res.destroy();
    res.removeHeader('Content-Disposition');
    fail(res, new Error('Audio conversion failed'));
  });
}

// ---------- helpers ----------
const safeName = (s) => String(s || 'audio').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'audio';
const attachment = (name, ext) => {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_');
  return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(name)}.${ext}`;
};
const fail = (res, e, code = 500) => {
  const message = redact(e.message || String(e));
  console.error('[ERROR]', message);
  if (res.headersSent || res.destroyed) return res.destroy();
  res.status(code).json({ error: message });
};
const abortOnClose = (res) => {
  const ac = new AbortController();
  res.on('close', () => ac.abort());
  return ac.signal;
};
function sendDirect(res, media, extra) {
  res.writeHead(media.status, { ...media.headers, ...extra });
  pipeline(media.stream, res).catch((e) => {
    if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE' && e.name !== 'AbortError') console.warn('[stream]', redact(e.message));
  });
}
function sendDirectFast(res, media, extra) {
  res.writeHead(media.status, { ...media.headers, 'X-Accel-Buffering': 'no', ...extra });
  if (res.flushHeaders) res.flushHeaders();
  pipeline(media.stream, res).catch((e) => {
    if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE' && e.name !== 'AbortError') console.warn('[stream]', redact(e.message));
  });
}

// ---------- PWA: PNG icon generator ----------
let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function parseHexColor(hex, fallback) {
  let h = String(hex || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return fallback;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function makeIconPng(size) {
  const w = size, h = size;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  const [r, g, b] = parseHexColor(settings.accent, [255, 90, 60]);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const nx = (x - w / 2) / (w / 2);
      const ny = (y - h / 2) / (h / 2);
      const d = Math.sqrt(nx * nx + ny * ny);
      const band = d > 0.30 && d < 0.62 && ny < 0.12;
      const padL = nx > -0.34 && nx < -0.16 && ny > -0.05 && ny < 0.38;
      const padR = nx > 0.16 && nx < 0.34 && ny > -0.05 && ny < 0.38;
      const top = ny > -0.38 && ny < -0.22 && nx > -0.34 && nx < 0.34;
      const white = band || padL || padR || top;
      const o = row + 1 + x * 4;
      raw[o] = white ? 255 : r;
      raw[o + 1] = white ? 255 : g;
      raw[o + 2] = white ? 255 : b;
      raw[o + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0, 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
const iconCache = new Map();
function sendIcon(res, size) {
  if (!iconCache.has(size)) iconCache.set(size, makeIconPng(size));
  res.set('Content-Type', 'image/png');
  res.set('Cache-Control', 'public, max-age=86400');
  res.end(iconCache.get(size));
}

// <<<PURE
// ================= sticker.js / gif.js loader =================
const mediaLib = { sticker: [], gif: [], byId: new Map() };
const BUILTIN_STICKERS = {};
const MEDIA_DIRS = ['stickers', 'gifs', 'assets', 'public'];
const THEMES_DIR = path.join(__dirname, 'themes');
const THEME_IMG_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const isUrlish = (s) => /^(https?:)?\/\//i.test(s) || s.startsWith('/') || /\.(png|jpe?g|gif|webp|apng|svg)(\?.*)?$/i.test(s);
const NON_MEDIA_EXPORT_RE = /(_(css|js|html|style|styles|script|tpl|template)$|^(create|render|mount|init|setup|build|get|set|is|has)[A-Z])/i;
function isValidStickerEmoji(e) {
  if (typeof e !== 'string') return false;
  const s = e.trim();
  if (!s || s.length > 24) return false;
  if (/[a-zA-Z0-9_<>&"'`{}:;()\[\]=\\/@$]|--/.test(s)) return false;
  return /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})/u.test(s);
}
function mkId(kind, s) { return kind[0] + crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 10); }
function normMedia(raw, kind, pack) {
  if (raw == null || typeof raw === 'function') return null;
  const o = typeof raw === 'string'
    ? (isUrlish(raw.trim()) ? { url: raw.trim() } : (kind === 'sticker' && isValidStickerEmoji(raw.trim()) ? { emoji: raw.trim() } : null))
    : raw;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  let url = String(o.url || o.src || o.image || o.file || o.path || o.gif || o.sticker || '').trim();
  const emoji = String(o.emoji || o.char || '').trim();
  if (!url) {
    if (!emoji) return null;
    if (kind === 'sticker' && !isValidStickerEmoji(emoji)) return null;
  }
  if (url) {
    if (url.startsWith('//')) url = 'https:' + url;
    else if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
      url = url.replace(/^\.\//, '');
      const first = url.split('/')[0];
      url = '/' + (MEDIA_DIRS.includes(first) ? '' : (kind === 'gif' ? 'gifs' : 'stickers') + '/') + url;
    }
    if (!/^(https?:\/\/|\/)/i.test(url) || /^\s*javascript:/i.test(url)) return null;
  }
  const tags = Array.isArray(o.tags) ? o.tags : String(o.tags || o.keywords || '').split(/[\s,]+/);
  const rawId = o.id != null ? String(o.id).trim() : '';
  const safeExplicitId = /^[a-z0-9_-]{3,40}$/i.test(rawId) ? (kind[0] + '_' + rawId) : '';
  const fallbackPack = kind === 'sticker' ? 'Stickers' : 'GIFs';
  const packName = String(o.pack || o.category || pack || fallbackPack).trim().slice(0, 80) || fallbackPack;
  return {
    id: safeExplicitId || mkId(kind, url || emoji + (o.name || '')),
    kind,
    url,
    emoji: url ? '' : emoji,
    name: String(o.name || o.title || o.label || '').slice(0, 60),
    pack: packName,
    folder: String(o.folder || '').slice(0, 160),
    fromDir: !!o.fromDir,
    tags: tags.map((t) => String(t).toLowerCase()).filter(Boolean).slice(0, 24),
    owner: o.owner ? String(o.owner).toLowerCase().slice(0, 40) : '',
    custom: !!o.custom,
    createdAt: Number(o.createdAt) || 0,
  };
}
function flattenMedia(mod, kind, pack) {
  if (typeof mod === 'function') { return []; }
  if (mod && typeof mod === 'object' && mod.default && !Array.isArray(mod)) mod = mod.default;
  const out = [];
  const add = (x, p) => { const m = normMedia(x, kind, p); if (m) out.push(m); };
  const listOf = (x) => x && typeof x === 'object' && !Array.isArray(x) && (x.items || x.stickers || x.gifs || x.list);
  if (Array.isArray(mod)) {
    mod.forEach((x) => {
      const inner = listOf(x);
      if (Array.isArray(inner)) inner.forEach((y) => add(y, x.name || x.title || x.pack || pack));
      else add(x, pack);
    });
  } else if (mod && typeof mod === 'object') {
    const keyed = mod.packs || mod.stickers || mod.gifs || mod.items || mod.list || mod.data;
    if (keyed) return flattenMedia(keyed, kind, pack);
    Object.entries(mod).forEach(([k, v]) => {
      if (typeof v === 'function' || NON_MEDIA_EXPORT_RE.test(k)) return;
      if (Array.isArray(v)) v.forEach((y) => add(y, k));
      else if (typeof v === 'string') {
        const sv = v.trim();
        if (isUrlish(sv)) add({ url: sv, name: k }, pack);
        else if (kind === 'sticker' && isValidStickerEmoji(sv)) add({ emoji: sv, name: k }, pack);
      } else if (v && typeof v === 'object') {
        if (['url', 'src', 'image', 'file', 'path', 'gif', 'sticker', 'emoji', 'char'].some((f) => v[f])) add(Object.assign({ name: k }, v), pack);
        else out.push(...flattenMedia(v, kind, k));
      }
    });
  }
  const seen = new Set();
  return out.filter((m) => (seen.has(m.id) ? false : seen.add(m.id)));
}

// PURE>>>

// ================= Startup Shared Asset Cache (GIFs / Stickers / Playlists / Fonts) =================
const MIME_TYPES = {
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.apng': 'image/apng',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
};
const COMPRESSIBLE_EXT = new Set(['.svg', '.json', '.css', '.js', '.ttf', '.otf']);
const FONT_EXT = new Set(['.ttf', '.otf', '.woff', '.woff2']);
const FONT_DIRS = ['fonts', 'public/fonts', 'assets/fonts', 'data', '.'];

const staticFileCache = new Map();
const fontCache = new Map();
const gifRemoteMem = new Map();
let gifRemoteMemBytes = 0;
let gifPayloadCache = null;
let stickerPayloadCache = null;
let stickerRegularPacksCache = [];
let playlistCacheData = { playlists: [], updatedAt: 0 };
let playlistPayloadCache = null;
let gifWarmPromise = null;
let searchSaveTimer = null;

function makeEtag(prefix, buf) {
  return '"' + prefix + '-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '"';
}
function makeJsonCacheEntry(prefix, obj) {
  const raw = Buffer.from(JSON.stringify(obj), 'utf8');
  const gz = raw.length > 256 ? zlib.gzipSync(raw, { level: 6 }) : null;
  return { raw, gz, etag: makeEtag(prefix, raw), type: 'application/json; charset=utf-8' };
}
function sendCachedEntry(req, res, entry, cacheControl) {
  if (!entry) return false;
  if (entry.etag && req.headers['if-none-match'] === entry.etag) {
    res.status(304).end();
    return true;
  }
  const headers = {
    'Content-Type': entry.type || 'application/octet-stream',
    'Cache-Control': cacheControl || 'public, max-age=86400',
    'Vary': 'Accept-Encoding',
  };
  if (entry.etag) headers['ETag'] = entry.etag;
  const ae = String(req.headers['accept-encoding'] || '');
  if (entry.gz && ae.includes('gzip')) {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = String(entry.gz.length);
    res.set(headers).end(entry.gz);
  } else {
    headers['Content-Length'] = String(entry.raw.length);
    res.set(headers).end(entry.raw);
  }
  return true;
}
function safeResolveInside(baseDir, relPath) {
  const base = path.resolve(baseDir);
  const full = path.resolve(baseDir, relPath);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}
function buildMediaPayloadCaches() {
  const packs = new Map();
  mediaLib.sticker.forEach((s) => {
    if (s.custom) return;
    if (!s.url && !isValidStickerEmoji(s.emoji)) return;
    if (!s.fromDir && String(s.pack || '').trim().toLowerCase() === 'all') return;
    if (!packs.has(s.pack)) packs.set(s.pack, []);
    const cachedUrl = (s.url && /^https?:\/\//i.test(s.url)) ? '/api/chat/sticker/' + s.id : (s.url || '');
    packs.get(s.pack).push({ id: s.id, url: s.url, cachedUrl, emoji: s.emoji, name: s.name, folder: s.folder || '', tags: s.tags });
  });
  stickerRegularPacksCache = [...packs].map(([name, items]) => ({ name, items }));
  stickerPayloadCache = makeJsonCacheEntry('stk', { packs: stickerRegularPacksCache, customIds: [] });

  const gifItems = mediaLib.gif.slice(0, 40).map((g) => ({
    id: g.id,
    url: g.url,
    cachedUrl: /^https?:\/\//i.test(g.url) ? '/api/chat/gif/' + g.id : g.url,
    name: g.name,
  }));
  gifPayloadCache = makeJsonCacheEntry('gif', {
    items: gifItems,
    total: mediaLib.gif.length,
    missing: !mediaLib.gif.length,
  });
}
function loadDiskStaticCaches() {
  staticFileCache.clear();
  let usedBytes = 0;
  function walk(dirAbs, urlPrefix, depth) {
    if (depth > 12 || !fs.existsSync(dirAbs) || usedBytes >= MAX_STATIC_CACHE_BYTES) return;
    let entries = [];
    try { entries = fs.readdirSync(dirAbs, { withFileTypes: true }); } catch (e) { return; }
    for (const ent of entries) {
      if (usedBytes >= MAX_STATIC_CACHE_BYTES) break;
      if (!ent || !ent.name || ent.name.startsWith('.') || ent.isSymbolicLink()) continue;
      const full = path.join(dirAbs, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'data') continue;
        walk(full, urlPrefix + '/' + ent.name, depth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!MIME_TYPES[ext]) continue;
        let st = null;
        try { st = fs.statSync(full); } catch (e) { continue; }
        if (!st || st.size <= 0 || st.size > MAX_STATIC_FILE_BYTES || usedBytes + st.size > MAX_STATIC_CACHE_BYTES) continue;
        try {
          const raw = fs.readFileSync(full);
          const gz = COMPRESSIBLE_EXT.has(ext) && raw.length > 512 ? zlib.gzipSync(raw, { level: 5 }) : null;
          const key = (urlPrefix + '/' + ent.name).replace(/\/+/g, '/');
          staticFileCache.set(key, { raw, gz, etag: makeEtag('st', raw), type: MIME_TYPES[ext], size: raw.length });
          usedBytes += raw.length;
        } catch (e) {}
      }
    }
  }
  MEDIA_DIRS.forEach((d) => walk(path.join(__dirname, d), '/' + d, 0));
  if (staticFileCache.size) {
    console.log('[cache] static media cached:', staticFileCache.size, 'files (' + (usedBytes / 1048576).toFixed(2) + ' MB)');
  }
}
function loadFontCaches() {
  fontCache.clear();
  let usedBytes = 0;
  for (const rel of FONT_DIRS) {
    const dirAbs = path.join(__dirname, rel);
    if (!fs.existsSync(dirAbs)) continue;
    let entries = [];
    try { entries = fs.readdirSync(dirAbs, { withFileTypes: true }); } catch (e) { continue; }
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!FONT_EXT.has(ext)) continue;
      const key = ent.name;
      if (fontCache.has(key)) continue;
      const full = path.join(dirAbs, ent.name);
      let st = null;
      try { st = fs.statSync(full); } catch (e) { continue; }
      if (!st || st.size <= 0 || st.size > MAX_FONT_FILE_BYTES || usedBytes + st.size > MAX_FONT_CACHE_BYTES) continue;
      try {
        const raw = fs.readFileSync(full);
        const gz = (ext === '.ttf' || ext === '.otf') && raw.length > 1024 ? zlib.gzipSync(raw, { level: 5 }) : null;
        fontCache.set(key, { raw, gz, etag: makeEtag('fn', raw), type: MIME_TYPES[ext], size: raw.length });
        usedBytes += raw.length;
      } catch (e) {}
    }
  }
  if (fontCache.size) {
    console.log('[cache] TTF/fonts cached:', fontCache.size, 'files (' + (usedBytes / 1048576).toFixed(2) + ' MB)');
  }
}
function loadPlaylistAndSearchCaches() {
  const plRaw = loadJson(PLAYLIST_CACHE_FILE, { playlists: [], updatedAt: 0 });
  playlistCacheData = {
    playlists: Array.isArray(plRaw.playlists) ? plRaw.playlists.slice(0, 200) : [],
    updatedAt: Number(plRaw.updatedAt) || 0,
  };
  playlistPayloadCache = makeJsonCacheEntry('pls', playlistCacheData);

  const now = Date.now();
  const sRaw = loadJson(SEARCH_CACHE_FILE, {});
  let loaded = 0;
  if (sRaw && typeof sRaw === 'object') {
    Object.entries(sRaw).forEach(([k, v]) => {
      if (v && Array.isArray(v.results) && Number(v.exp) > now) {
        lruSet(searchCache, k, { results: v.results, exp: Number(v.exp) }, MAX_SEARCH_CACHE);
        loaded++;
      }
    });
  }
  console.log('[cache] playlists cached:', playlistCacheData.playlists.length, '| search entries:', loaded);
}
function scheduleSaveSearchCache() {
  if (searchSaveTimer) return;
  searchSaveTimer = setTimeout(() => {
    searchSaveTimer = null;
    try {
      const now = Date.now();
      const obj = {};
      for (const [k, v] of searchCache.entries()) {
        if (v && v.exp > now) obj[k] = v;
      }
      saveJson(SEARCH_CACHE_FILE, obj);
    } catch (e) {}
  }, 5000);
  if (searchSaveTimer.unref) searchSaveTimer.unref();
}
function gifCacheDiskPath(id) {
  const safeId = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  return safeResolveInside(GIF_CACHE_DIR, safeId + '.bin');
}
function putGifRemoteMem(id, entry) {
  if (!entry || !entry.raw) return;
  const old = gifRemoteMem.get(id);
  if (old) {
    gifRemoteMemBytes -= old.raw.length;
    gifRemoteMem.delete(id);
  }
  while (gifRemoteMemBytes + entry.raw.length > MAX_REMOTE_GIF_MEM_BYTES && gifRemoteMem.size > 0) {
    const oldestKey = gifRemoteMem.keys().next().value;
    const oldestVal = gifRemoteMem.get(oldestKey);
    if (oldestVal) gifRemoteMemBytes -= oldestVal.raw.length;
    gifRemoteMem.delete(oldestKey);
  }
  if (entry.raw.length <= MAX_REMOTE_GIF_MEM_BYTES) {
    gifRemoteMem.set(id, entry);
    gifRemoteMemBytes += entry.raw.length;
  }
}
async function getOrFetchCachedGif(g) {
  if (!g || !g.id || !/^https?:\/\//i.test(g.url)) return null;
  const mem = gifRemoteMem.get(g.id);
  if (mem) {
    putGifRemoteMem(g.id, mem);
    return mem;
  }
  const disk = gifCacheDiskPath(g.id);
  const metaPath = disk ? disk + '.meta' : null;
  if (disk && metaPath && fs.existsSync(disk) && fs.existsSync(metaPath)) {
    try {
      const raw = fs.readFileSync(disk);
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const entry = { raw, gz: null, etag: meta.etag || makeEtag('gf', raw), type: meta.type || 'image/gif' };
      putGifRemoteMem(g.id, entry);
      return entry;
    } catch (e) {}
  }
  try {
    const r = await fetch(g.url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'SocialTube-Cache/1.0' } });
    if (!r.ok) return null;
    const ct = String(r.headers.get('content-type') || 'image/gif').split(';')[0].trim().toLowerCase();
    if (!ct.startsWith('image/') && ct !== 'video/mp4' && ct !== 'video/webm') return null;
    const cl = Number(r.headers.get('content-length') || 0);
    if (cl > MAX_REMOTE_GIF_BYTES) return null;
    const raw = Buffer.from(await r.arrayBuffer());
    if (!raw.length || raw.length > MAX_REMOTE_GIF_BYTES) return null;
    const entry = { raw, gz: null, etag: makeEtag('gf', raw), type: ct };
    putGifRemoteMem(g.id, entry);
    if (disk && metaPath) {
      try {
        fs.writeFileSync(disk + '.tmp', raw);
        fs.renameSync(disk + '.tmp', disk);
        fs.writeFileSync(metaPath + '.tmp', JSON.stringify({ type: ct, etag: entry.etag, url: g.url, ts: Date.now() }));
        fs.renameSync(metaPath + '.tmp', metaPath);
      } catch (e) {}
    }
    return entry;
  } catch (e) {
    return null;
  }
}
function warmRemoteGifs() {
  if (gifWarmPromise) return gifWarmPromise;
  const remoteGifs = mediaLib.gif.filter((g) => g && g.url && /^https?:\/\//i.test(g.url));
  const remoteStks = mediaLib.sticker.filter((st) => st && st.url && /^https?:\/\//i.test(st.url));
  const remotes = remoteGifs.concat(remoteStks);
  if (!remotes.length) {
    console.log('[cache] startup stickers & GIFs ready:', mediaLib.sticker.length, 'stickers,', mediaLib.gif.length, 'GIFs (local RAM)');
    return Promise.resolve();
  }
  let idx = 0;
  let okGifs = 0;
  let okStks = 0;
  async function worker() {
    while (idx < remotes.length) {
      const item = remotes[idx++];
      const entry = await getOrFetchCachedGif(item);
      if (entry) {
        if (item.kind === 'sticker') okStks++;
        else okGifs++;
      }
    }
  }
  const workers = Array.from({ length: Math.min(6, remotes.length) }, () => worker());
  gifWarmPromise = Promise.all(workers).then(() => {
    console.log('[cache] startup media warmed:', okStks + '/' + remoteStks.length, 'remote stickers,', okGifs + '/' + remoteGifs.length, 'remote GIFs | total ready:', mediaLib.sticker.length, 'stickers,', mediaLib.gif.length, 'GIFs (' + (gifRemoteMemBytes / 1048576).toFixed(2) + ' MB RAM)');
    gifWarmPromise = null;
  }).catch(() => { gifWarmPromise = null; });
  return gifWarmPromise;
}

function loadMedia() {
  const byId = new Map();
  for (const kind of ['sticker', 'gif']) {
    let items = [];
    const dirName = kind === 'sticker' ? 'stickers' : 'gifs';
    const dirAbs = path.join(__dirname, dirName);
    const walkDir = (currentDir, currentPack) => {
      try {
        if (!fs.existsSync(currentDir)) return;
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const ent of entries) {
          if (!ent || ent.name.startsWith('.')) continue;
          const fullPath = path.join(currentDir, ent.name);
          if (ent.isDirectory()) {
            walkDir(fullPath, ent.name);
          } else if (ent.isFile() && /\.(png|jpe?g|webp|gif|svg|apng)$/i.test(ent.name)) {
            const rel = path.relative(__dirname, fullPath).replace(/\\/g, '/');
            const url = '/' + rel;
            const name = path.basename(ent.name, path.extname(ent.name)).replace(/[-_]/g, ' ');
            const pack = currentPack !== dirName ? currentPack : (kind === 'sticker' ? 'Stickers' : 'GIFs');
            const m = normMedia({ url, name, pack, folder: currentPack, fromDir: true }, kind, pack);
            if (m) items.push(m);
          }
        }
      } catch (e) {}
    };
    walkDir(dirAbs, dirName);

    const file = path.join(__dirname, kind + '.js');
    try {
      if (fs.existsSync(file)) {
        delete require.cache[require.resolve(file)];
        const mod = require(file);
        const modPack = kind === 'sticker' ? 'Stickers' : 'GIFs';
        const modItems = flattenMedia(mod, kind, modPack);
        modItems.forEach((m) => {
          if (!m) return;
          if (!m.url && (kind !== 'sticker' || !isValidStickerEmoji(m.emoji))) return;
          if (!m.fromDir && String(m.pack || '').trim().toLowerCase() === 'all') return;
          items.push(m);
        });
      }
    } catch (e) {}

    if (kind === 'sticker') {
      try {
        const customList = loadJson(path.join(DATA_DIR, 'custom_stickers.json'), []);
        if (Array.isArray(customList)) {
          customList.forEach((cs) => {
            const m = normMedia(cs, 'sticker', 'Custom');
            if (m) items.push(m);
          });
        }
      } catch (e) {}
    }

    const seen = new Set();
    const uniqueItems = [];
    items.forEach((m) => {
      const key = m.id || m.url;
      if (key && !seen.has(key)) {
        seen.add(key);
        uniqueItems.push(m);
      }
    });

    mediaLib[kind] = uniqueItems;
    uniqueItems.forEach((m) => byId.set(m.id, m));
    console.log('[media]', kind + 's loaded:', uniqueItems.length);
  }
  mediaLib.byId = byId;
  buildMediaPayloadCaches();
}
let themeFilesCache = [];
function scanThemeFiles() {
  const out = [];
  try {
    if (!fs.existsSync(THEMES_DIR)) return out;
    const entries = fs.readdirSync(THEMES_DIR, { withFileTypes: true });
    const files = entries
      .filter((ent) => ent && ent.isFile() && !ent.isSymbolicLink() && ent.name && !ent.name.startsWith('.') && THEME_IMG_EXT_RE.test(ent.name))
      .map((ent) => ent.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    for (const name of files) {
      const url = '/themes/' + encodeURIComponent(name);
      if (!isSafeThemeUrl(url)) continue;
      const label = path.basename(name, path.extname(name)).replace(/[-_]+/g, ' ').trim() || name;
      out.push({ id: mkId('t', name), name: label.slice(0, 48), file: name, url });
    }
  } catch (e) {}
  return out;
}
function loadThemes() {
  themeFilesCache = scanThemeFiles();
  console.log('[media] chat themes loaded:', themeFilesCache.length);
}
function getThemeFiles() {
  return themeFilesCache;
}
function getCustomBgFiles() {
  const seen = new Set();
  const out = [];
  const scanDir = (dir, urlPrefix) => {
    try {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent || !ent.isFile() || ent.isSymbolicLink()) continue;
        const name = ent.name;
        if (!/^bg_[a-f0-9]+\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(name)) continue;
        const full = path.join(dir, name);
        let st = null;
        try { st = fs.statSync(full); } catch (e) {}
        if (!st || !st.isFile() || st.size < 1) continue;
        const url = urlPrefix + name;
        if (seen.has(url)) continue;
        seen.add(url);
        out.push({ id: mkId('cbg', url), name: 'Saved', file: name, url, mtime: Math.floor(st.mtimeMs || 0) });
      }
    } catch (e) {}
  };
  scanDir(CHAT_BG_DIR, '/chat-backgrounds/');
  scanDir(UPLOADS_DIR, '/uploads/');
  out.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  return out.slice(0, 48);
}
loadMedia();
loadThemes();
loadDiskStaticCaches();
loadFontCaches();
loadPlaylistAndSearchCaches();
setImmediate(() => { warmRemoteGifs(); });
let mediaTimer = null;
const scheduleMediaReload = () => {
  clearTimeout(mediaTimer);
  mediaTimer = setTimeout(() => {
    loadMedia();
    loadThemes();
    loadDiskStaticCaches();
    warmRemoteGifs();
    lastMediaTreeSig = computeMediaTreeSig();
  }, 450);
  if (mediaTimer && mediaTimer.unref) mediaTimer.unref();
};
['sticker.js', 'gif.js'].forEach((f) => {
  const w = fs.watchFile(path.join(__dirname, f), { interval: 4000 }, scheduleMediaReload);
  if (w && w.unref) w.unref();
});
function computeMediaTreeSig() {
  const h = crypto.createHash('sha1');
  const walkSig = (dirAbs, depth) => {
    if (depth > 12) return;
    let ents;
    try { ents = fs.readdirSync(dirAbs, { withFileTypes: true }); } catch (e) { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of ents) {
      if (!ent || !ent.name || ent.name.startsWith('.') || ent.isSymbolicLink()) continue;
      const full = path.join(dirAbs, ent.name);
      if (ent.isDirectory()) {
        h.update('D:' + full + '\n');
        walkSig(full, depth + 1);
      } else if (ent.isFile() && (/\.(gif|webp|png|apng|jpe?g|avif|bmp)$/i.test(ent.name) || ent.name.toLowerCase() === 'manifest.json')) {
        try {
          const st = fs.statSync(full);
          h.update('F:' + full + ':' + st.size + ':' + Math.round(st.mtimeMs) + '\n');
        } catch (e) {}
      }
    }
  };
  ['stickers', 'gifs', 'themes'].forEach((d) => walkSig(path.join(__dirname, d), 0));
  return h.digest('hex');
}
let lastMediaTreeSig = computeMediaTreeSig();
['stickers', 'gifs', 'themes'].forEach((d) => {
  const dirAbs = path.join(__dirname, d);
  try {
    if (fs.existsSync(dirAbs)) {
      const fw = fs.watch(dirAbs, { recursive: true }, scheduleMediaReload);
      if (fw && fw.on) fw.on('error', () => {});
      if (fw && fw.unref) fw.unref();
    }
  } catch (e) {}
});
// Fallback signature poll for Linux/containers where recursive fs.watch is unsupported
setInterval(() => {
  try {
    const nextSig = computeMediaTreeSig();
    if (nextSig !== lastMediaTreeSig) {
      lastMediaTreeSig = nextSig;
      scheduleMediaReload();
    }
  } catch (e) {}
}, 15000).unref();

// ================= presence / typing =================
const onlineMap = new Map();
const typingMap = new Map();
let lastSeenDirty = false;
function touchOnline(u) {
  const now = Date.now();
  onlineMap.set(u.username.toLowerCase(), now);
  u.lastSeen = now;
  lastSeenDirty = true;
}

// Periodic 60s memory & disk cleanup sweep for minimal resource footprint
setInterval(() => {
  const now = Date.now();
  if (lastSeenDirty) { lastSeenDirty = false; persistUsers(); }
  for (const [k, v] of streamCache) if (!v || v.exp <= now) streamCache.delete(k);
  for (const [k, v] of failCache) if (!v || v.exp <= now) failCache.delete(k);
  for (const [k, v] of searchCache) if (!v || v.exp <= now) searchCache.delete(k);
  for (const [k, t] of typingMap) if (now - t > 10000) typingMap.delete(k);
  for (const [k, t] of onlineMap) if (now - t > 120000) onlineMap.delete(k);
  let sessDirty = false;
  for (const sid of Object.keys(sessions)) {
    if (!sessions[sid] || sessions[sid].exp < now) { delete sessions[sid]; sessDirty = true; }
  }
  if (sessDirty) persistSessions();
}, 60000).unref();

function isOnline(u) {
  if (u && (u.isBot || String(u.username || '').toLowerCase() === AI_BOT_USER)) return true;
  const t = onlineMap.get(u.username.toLowerCase());
  return !!t && Date.now() - t < 45000;
}
function onlineUsers() {
  const set = new Set();
  Object.values(users).forEach((u) => { if (isOnline(u)) set.add(u.username.toLowerCase()); });
  return set;
}
const isTyping = (key, name) => Date.now() - (typingMap.get(key + '|' + name) || 0) < 5200;

// ================= users / profiles / chat helpers =================
const findUser = (name) => {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  const cached = userByName.get(n);
  if (cached && users[cached.id] === cached) return cached;
  const found = Object.values(users).find((u) => u && String(u.username || '').toLowerCase() === n) || null;
  if (found) indexUser(found);
  else userByName.delete(n);
  return found;
};
function countAdmins() {
  return Object.values(users).filter((u) => u.role === 'admin' && !u.banned).length;
}
function buildMessageCountsMap() {
  const counts = new Map();
  const addList = (list) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m && m.from && !m.deleted) counts.set(m.from, (counts.get(m.from) || 0) + 1);
    }
  };
  Object.values(chats.threads).forEach((t) => addList(t && t.messages));
  Object.values(chats.groups).forEach((g) => addList(g && g.messages));
  return counts;
}
function countMessagesByUser(username) {
  return buildMessageCountsMap().get(username) || 0;
}

// ================= wallet =================
const START_MONEY = Number(settings.startMoney) || 1000;
const GOOGLE_BONUS = START_MONEY;
const walletOf = (u) => {
  if (!Number.isFinite(u.money)) u.money = (u.role === 'admin' || u.isBot) ? START_MONEY : 0;
  return u.money;
};
function addMoney(u, n) { // games: addMoney(user, +500) win, addMoney(user, -100) loss
  u.money = Math.max(0, walletOf(u) + Math.round(Number(n) || 0));
  persistUsers();
  return u.money;
}
app.locals.wallet = { addMoney, walletOf, findUser };

// ================= groups =================
const groupOf = (id, me) => { const g = chats.groups[id]; return g && g.members.includes(me.username) ? g : null; };
function groupBrief(g, me, full) {
  const o = { username: 'g_' + g.id, displayName: g.name, nickname: '', avatar: null, title: g.name, threadNick: '', online: false, lastSeen: null, note: '', role: 'user', group: true, sub: g.members.length + ' members', owner: g.owner };
  if (full) o.members = g.members.map(findUser).filter(Boolean).map((u) => brief(u, me, null));
  return o;
}
function groupPayload(me, w, rev, open) {
  const g = groupOf(w.slice(2), me);
  if (!g) return { error: 'not_found' };
  const key = 'g_' + g.id;
  const msgs = visibleMsgs(g, me.username);
  if (open) {
    const lastIn = msgs.reduce((a, m) => (m.from !== me.username && m.t > a ? m.t : a), 0);
    if (lastIn > (chats.readAt[key + '|' + me.username] || 0)) { chats.readAt[key + '|' + me.username] = Date.now(); persistChats(); }
  }
  const revStr = 'g' + (g.rev || 0) + ':' + g.members.length;
  const out = {
    other: groupBrief(g, me, true), relation: 'friends', friends: true, rev: revStr, typing: false,
    theme: { color: g.color || '#0084ff', emoji: g.emoji || '👍', nicknames: {}, muted: !!(g.muted && g.muted[me.username]), bg: cleanChatBg(g.bg) },
    iBlocked: false, blockedMe: false,
  };
  if (revStr !== rev) {
    out.messages = msgs.slice(-300).map((m) => { const s = findUser(m.from); return Object.assign({}, m, { sender: s ? brief(s, me, null) : null }); });
  }
  return out;
}

const isBlocked = (a, b) => Array.isArray(a.blocked) && a.blocked.includes(b.username);
const threadKey = (a, b) => [String(a), String(b)].sort().join('|');
const bump = (t) => { t.rev = (t.rev || 0) + 1; };
const cleanStr = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const freshNote = (u) => (u.note && u.note.text && Date.now() - u.note.t < 864e5 ? u.note.text : '');
const isEmojiStr = (e) => {
  if (typeof e !== 'string') return false;
  const s = e.trim();
  return s.length > 0 && s.length <= 24 && /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})/u.test(s) && !/[a-zA-Z0-9_<>&"'`]/.test(s);
};
const PROFILE_FIELDS = { displayName: 40, nickname: 30, bio: 160, gender: 20, location: 60, work: 60, education: 60, relationship: 30, hobbies: 100 };
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function ensureThread(a, b) {
  const k = threadKey(a, b);
  if (!chats.threads[k]) chats.threads[k] = { messages: [], friends: false, created: Date.now() };
  if (!chats.threads[k].messages) chats.threads[k].messages = [];
  return chats.threads[k];
}
function ensureAiThreadFor(me) {
  if (!me || me.username.toLowerCase() === AI_BOT_USER) return null;
  const bot = findUser(AI_BOT_USER) || ensureAiBot();
  if (!bot || bot.banned || isBlocked(me, bot) || isBlocked(bot, me)) return null;
  const key = threadKey(me.username, bot.username);
  let t = chats.threads[key];
  if (!t) {
    t = ensureThread(me.username, bot.username);
    t.friends = true;
    t.messages.push({
      id: crypto.randomBytes(6).toString('hex'),
      from: bot.username,
      t: Date.now(),
      text: 'Hi bondhu! Ami SocialChat Ai. Kemon acho? Mon kharap ba kono help lagle amake bolte paro — ami sobsomoy tomar pashe achi!',
    });
    bump(t);
    persistChats();
  } else if (!t.friends) {
    t.friends = true;
    bump(t);
    persistChats();
  }
  return t;
}
function pendingReq(a, b) {
  return chats.requests.find((r) => r.status === 'pending' && ((r.from === a.username && r.to === b.username) || (r.from === b.username && r.to === a.username)));
}
function relationOf(me, other) {
  if (!me || !other) return 'none';
  if (me.id === other.id) return 'self';
  if (isBlocked(me, other)) return 'blocked';
  if (isBlocked(other, me)) return 'blocked_by';
  const t = chats.threads[threadKey(me.username, other.username)];
  if (t && t.friends) return 'friends';
  const p = pendingReq(me, other);
  if (p) return p.from === me.username ? 'pending_out' : 'pending_in';
  return 'none';
}
function brief(u, viewer, t) {
  if (!u) return { username: 'unknown', displayName: 'Unknown', nickname: '', avatar: null, title: 'Unknown', threadNick: '', online: false, lastSeen: null, note: '', role: 'user', money: 0 };
  const self = viewer && viewer.id === u.id;
  const showActive = u.showActive !== false || self;
  const nick = t && t.nicknames && t.nicknames[u.username];
  return {
    username: u.username || '',
    displayName: u.displayName || u.username || '',
    nickname: u.nickname || '',
    avatar: u.avatar || null,
    title: nick || u.nickname || u.displayName || u.username || '',
    threadNick: nick || '',
    online: showActive && isOnline(u),
    lastSeen: showActive ? u.lastSeen || null : null,
    note: freshNote(u),
    role: u.role || 'user',
    money: walletOf(u),
  };
}
function fullProfile(u, viewer) {
  if (!u) return { username: 'unknown', displayName: 'Unknown', role: 'user', relation: 'none', profileDone: false };
  const v = viewer || u;
  const self = v.id === u.id;
  const rel = relationOf(v, u);
  const t = chats.threads[threadKey(v.username, u.username)];
  const out = Object.assign(brief(u, v, t), {
    bio: u.bio || '', cover: u.cover || null, joined: u.created || Date.now(), relation: rel, profileDone: !!u.profileDone,
  });
  if (self || rel === 'friends' || u.hideDetails !== true) {
    out.details = { gender: u.gender || '', birthday: u.birthday || '', location: u.location || '', work: u.work || '', education: u.education || '', relationship: u.relationship || '', website: u.website || '', hobbies: u.hobbies || '' };
  } else out.detailsHidden = true;
  if (self) {
    out.showActive = u.showActive !== false;
    out.hideDetails = !!u.hideDetails;
    out.googleLinked = Boolean(u.oauth && u.oauth.google);
    out.googleEmail = out.googleLinked && u.email ? u.email : '';
    out.googleBonusEligible = !out.googleLinked && u.googleBonusClaimed === false;
    out.googleBonusAmount = GOOGLE_BONUS;
  }
  const p = pendingReq(v, u);
  if (p) out.requestId = p.id;
  return out;
}
const previewPlain = (m) => (m ? (m.game ? (m.game.kind === 'militia' ? '🎯 Sky Militia' : '🎲 Ludo game') : m.deleted ? 'Message unsent' : m.ytShort ? ('▶ Shorts' + (m.ytShort.author ? ' · ' + m.ytShort.author : '')) : m.text ? m.text.slice(0, 80) : m.video ? '🎬 Video' : m.image ? '📷 Photo' : m.voice ? '🎤 Voice message' : m.sticker ? 'Sticker' : m.gif ? 'GIF' : '') : '');
const previewOf = (m, me) => (m ? (m.deleted ? (m.from === me ? 'You unsent a message' : 'Message unsent') : (m.from === me ? 'You: ' : '') + previewPlain(m)) : '');
const visibleMsgs = (t, me) => { const cut = (t && t.clearedAt && t.clearedAt[me]) || 0; return t && Array.isArray(t.messages) ? (cut ? t.messages.filter((m) => m && m.t > cut) : t.messages) : []; };

function buildThreads(me) {
  if (!me || !me.username) return [];
  ensureAiThreadFor(me);
  const list = [];
  for (const [k, t] of Object.entries(chats.threads || {})) {
    if (!t || !t.friends) continue;
    const parts = k.split('|');
    if (!parts.includes(me.username)) continue;
    const otherName = parts.find((p) => p !== me.username);
    if (!otherName) continue;
    const other = findUser(otherName);
    if (!other || other.banned) continue;
    const vis = visibleMsgs(t, me.username);
    const last = vis[vis.length - 1] || null;
    const lastRead = chats.readAt[k + '|' + me.username] || 0;
    const unread = vis.filter((m) => m && m.from !== me.username && !m.deleted && m.t > lastRead).length;
    list.push({
      other: brief(other, me, t),
      last: last ? { id: last.id, from: last.from, t: last.t, preview: previewOf(last, me.username) } : null,
      unread,
      muted: !!(t.muted && t.muted[me.username]),
      color: t.color || '#0084ff',
      bg: cleanChatBg(t.bg),
      lastTime: last ? last.t : (t.created || Date.now()),
    });
  }
  Object.values(chats.groups || {}).forEach((g) => {
    if (!g || !Array.isArray(g.members) || !g.members.includes(me.username)) return;
    const k = 'g_' + g.id;
    const vis = visibleMsgs(g, me.username);
    const last = vis[vis.length - 1] || null;
    const lastRead = chats.readAt[k + '|' + me.username] || 0;
    const mine = last && (last.from === me.username || last.deleted);
    list.push({
      group: true, other: groupBrief(g, me),
      last: last ? { id: last.id, from: last.from, t: last.t, preview: (mine ? '' : last.from + ': ') + previewOf(last, me.username) } : null,
      unread: vis.filter((m) => m && m.from !== me.username && !m.deleted && m.t > lastRead).length,
      muted: !!(g.muted && g.muted[me.username]), color: g.color || '#0084ff', bg: cleanChatBg(g.bg), lastTime: last ? last.t : (g.created || Date.now()),
    });
  });
  list.sort((a, b) => b.lastTime - a.lastTime);
  return list;
}
function requestsFor(me) {
  const incoming = [], outgoing = [];
  if (!me || !me.username) return { incoming, outgoing };
  (chats.requests || []).forEach((r) => {
    if (!r || r.status !== 'pending') return;
    if (r.to === me.username) {
      const f = findUser(r.from);
      if (f && !f.banned && !isBlocked(me, f) && !isBlocked(f, me)) incoming.push({ id: r.id, from: brief(f, me, null), created: r.created });
    } else if (r.from === me.username) {
      const t = findUser(r.to);
      if (t && !t.banned) outgoing.push({ id: r.id, to: brief(t, me, null), created: r.created });
    }
  });
  return { incoming, outgoing };
}
function chatPayload(me, w, rev, open) {
  if (String(w).startsWith('g_')) return groupPayload(me, String(w), rev, open);
  const other = findUser(w);
  if (!other || other.id === me.id || other.banned) return { error: 'not_found' };
  if (other.username.toLowerCase() === AI_BOT_USER) ensureAiThreadFor(me);
  const rel = relationOf(me, other);
  const key = threadKey(me.username, other.username);
  const t = chats.threads[key];
  const base = { other: brief(other, me, t), relation: rel };
  if (!t || !t.friends) {
    const p = pendingReq(me, other);
    return Object.assign(base, { friends: false, rev: 'nf:' + rel, requestId: p ? p.id : null });
  }
  const msgs = visibleMsgs(t, me.username);
  const lastIn = msgs.reduce((a, m) => (m.from !== me.username && m.t > a ? m.t : a), 0);
  const myRead = chats.readAt[key + '|' + me.username] || 0;
  if (open && lastIn > myRead) { chats.readAt[key + '|' + me.username] = Date.now(); persistChats(); }
  const otherRead = chats.readAt[key + '|' + other.username] || 0;
  const seenT = Math.max(onlineMap.get(other.username.toLowerCase()) || other.lastSeen || 0, otherRead);
  let dUp = 0;
  msgs.forEach((m) => { if (m.from === me.username && m.t <= seenT) dUp = m.t; });
  const typing = isTyping(key, other.username);
  const revStr = [t.rev || 0, otherRead, dUp, typing ? 1 : 0].join(':');
  const out = Object.assign(base, {
    friends: true, rev: revStr, typing,
    theme: { color: t.color || '#0084ff', emoji: t.emoji || '👍', nicknames: t.nicknames || {}, muted: !!(t.muted && t.muted[me.username]), bg: cleanChatBg(t.bg) },
    iBlocked: isBlocked(me, other), blockedMe: isBlocked(other, me),
  });
  if (revStr !== rev) {
    out.messages = msgs.slice(-300).map((m) => (m.from === me.username ? Object.assign({}, m, { seen: m.t <= otherRead, delivered: m.t <= seenT }) : m));
  }
  return out;
}

// ---------- uploads ----------
const MIME_EXT = {
  'image/png': 'png', 'image/x-png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/pjpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/x-ms-bmp': 'bmp', 'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heif',
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a', 'audio/aac': 'aac', 'audio/x-aac': 'aac', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/3gpp': '3gp', 'audio/flac': 'flac',
  'audio/amr': 'amr', 'video/webm': 'webm',
};
function saveDataUrl(dataUrl, prefix, maxBytes, kind, targetDir, urlPrefix) {
  const m = /^data:([\w/+.-]+)(?:;[\w=.+-]+)*;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Invalid file data');
  const mime = m[1].toLowerCase();
  const ext = MIME_EXT[mime];
  if (!ext || (kind && !mime.startsWith(kind + '/') && !(kind === 'audio' && mime === 'video/webm'))) throw new Error('Unsupported file type');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw new Error('Empty file');
  if (buf.length > maxBytes) throw new Error('File too large');
  const outDir = targetDir || UPLOADS_DIR;
  const outBase = urlPrefix || '/uploads/';
  try { if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true }); } catch (e) {}
  const name = prefix + '_' + crypto.randomBytes(8).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(outDir, name), buf);
  return outBase + name;
}
function saveBgDataUrl(dataUrl, maxBytes) {
  return saveDataUrl(dataUrl, 'bg', maxBytes || 10 * 1024 * 1024, 'image', CHAT_BG_DIR, '/chat-backgrounds/');
}
function removeUpload(url) {
  try {
    const f = path.basename(String(url || ''));
    if (!isDeletableUploadFilename(f)) return;
    const full = safeResolveInside(UPLOADS_DIR, f);
    if (full && fs.existsSync(full)) fs.unlinkSync(full);
  } catch (e) { /* already gone */ }
}

// ---------- app setup ----------
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));
app.use(attachUser);
app.use('/api', (req, res, next) => {
  if (/^(POST|PUT|PATCH|DELETE)$/i.test(req.method) && typeof sameOriginGuard === 'function') {
    return sameOriginGuard(req, res, next);
  }
  return next();
});
app.use((req, res, next) => { if (req.user) touchOnline(req.user); next(); });

app.get('/healthz', (req, res) => res.status(200).type('text').send('ok'));

function basicAuth(req, res, next) {
  const match = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(req.get('authorization') || '');
  let supplied = '';
  if (match) {
    const decoded = Buffer.from(match[1], 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator >= 0) supplied = decoded.slice(separator + 1);
  }
  const expected = Buffer.from(appPassword);
  const actual = Buffer.from(supplied);
  if (actual.length === expected.length && crypto.timingSafeEqual(actual, expected)) return next();
  res.set('WWW-Authenticate', 'Basic realm="SocialTube", charset="UTF-8"');
  res.status(401).type('text').send('Authentication required');
}

if (requireLogin && appPassword) app.use(basicAuth);
app.use(['/debug-ytdlp', '/debug-resolve'], appPassword ? basicAuth : (req, res) => res.sendStatus(404));

// ---------- WhatsApp emoji (server side, startup pre-warmed LRU bounded) ----------
const EMOJI_PATHS = [path.join(__dirname, 'AppleColorEmoji-Windows.ttf'), path.join(DATA_DIR, 'AppleColorEmoji-Windows.ttf')];
const CORE_WARM_EMOJIS = [
  '👍','❤️','😂','😮','😢','😡','🙏','🔥','🥰','😍','😎','😭','🥳','😴','🤯','🤔','😱','🥺','😇','🤗','😘',
  '😀','😁','😆','🤣','😊','😉','😋','😜','🤪','🤩','😏','😒','🙄','😬','😌','😔','😪','🤤','😷','🤒',
  '👏','💪','💯','🎉','💔','✨','🌹','☕','🎁','🏆','🚀','🌙','⭐','💥','🎶','🎵','🎧','🎤','🎬','🎮',
  '🎯','🎲','💰','👑','⚡','☀️','🌈','🍀','🍕','🍔','🎂','🥂','🤝','✌️','👌','🙌','💀','👻','🤖','🐱',
];
function emojiToCode(str) {
  return [...String(str)].map((c) => c.codePointAt(0).toString(16)).filter((h) => h !== 'fe0f').join('-');
}
const emoji = { font: null, ver: '0', mem: new Map(), headStyle: '', bodyScript: '' };
function warmCoreEmojis() {
  if (!emoji.font) return;
  let count = 0;
  for (const ch of CORE_WARM_EMOJIS) {
    const code = emojiToCode(ch);
    if (!code || emoji.mem.has(code)) continue;
    try {
      const png = emoji.font.png(code);
      lruSet(emoji.mem, code, png || null, MAX_EMOJI_MEM);
      if (png) count++;
    } catch (e) {}
  }
  console.log('[emoji] startup warm cache ready:', count, 'PNGs pre-rendered');
}
function loadEmoji() {
  const f = EMOJI_PATHS.find((x) => fs.existsSync(x));
  if (!f) return false;
  try {
    const raw = fs.readFileSync(f);
    emoji.font = emojiImg.openFont(raw);
    emoji.ver = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 8);
    emoji.mem.clear();
    emoji.headStyle = '<style>' + emojiImg.clientCss + '</style></head>';
    emoji.bodyScript = '<script>' + emojiImg.clientJs(emoji.ver) + '</script>';
    console.log('[emoji] font ready on the server:', f, '(' + (raw.length / 1048576).toFixed(1) + ' MB), v=' + emoji.ver);
    warmCoreEmojis();
    return true;
  } catch (e) { console.error('[emoji] cannot use', f, '-', e.message); return false; }
}
async function ensureEmoji() {
  if (loadEmoji()) return;
  const url = String(settings.emojiFontUrl || '').trim();
  if (!url) return console.warn('[emoji] AppleColorEmoji-Windows.ttf not found. Put it in the project root or set "emojiFontUrl" in setting.json');
  try {
    console.log('[emoji] downloading font once...');
    const r = await fetch(url, { signal: AbortSignal.timeout(180000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 10000) throw new Error('file is too small');
    fs.writeFileSync(EMOJI_PATHS[1] + '.tmp', buf);
    fs.renameSync(EMOJI_PATHS[1] + '.tmp', EMOJI_PATHS[1]);
    loadEmoji();
  } catch (e) { console.warn('[emoji] download failed:', e.message); }
}
ensureEmoji();
const EMOJI_PNG_RE = /^\/emoji\/([0-9a-f]{2,6}(?:-[0-9a-f]{2,6}){0,14})\.png$/;
app.get(EMOJI_PNG_RE, (req, res) => {
  const code = EMOJI_PNG_RE.exec(req.path)[1];
  if (!emoji.font) return res.set('Cache-Control', 'no-store').status(404).end();
  const etag = '"em-' + emoji.ver + '-' + code + '"';
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  let png = emoji.mem.get(code);
  if (png === undefined) {
    png = emoji.font.png(code);
    lruSet(emoji.mem, code, png, MAX_EMOJI_MEM);
  } else {
    lruSet(emoji.mem, code, png, MAX_EMOJI_MEM);
  }
  if (!png) return res.set('Cache-Control', 'public, max-age=3600').status(404).end();
  res.set({ 'Content-Type': 'image/png', 'Content-Length': String(png.length), 'ETag': etag, 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.end(png);
});
function withEmoji(html) {
  html = html.replace(/@font-face\s*\{[^}]*WhatsAppEmoji[^}]*\}/g, '').split('"WhatsAppEmoji",').join('');
  if (!emoji.font) return html;
  html = html.replace('</head>', () => emoji.headStyle || ('<style>' + emojiImg.clientCss + '</style></head>'));
  const tag = emoji.bodyScript || ('<script>' + emojiImg.clientJs(emoji.ver) + '</script>');
  return html.includes('</body>') ? html.replace('</body>', () => tag + '</body>') : html + tag;
}

// ---------- custom SVG brand icon + PWA routes ----------
const BRAND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="atG" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff3b30"/>
      <stop offset="52%" stop-color="#ff5a3c"/>
      <stop offset="100%" stop-color="#7c3aed"/>
    </linearGradient>
    <linearGradient id="atP" x1="20" y1="18" x2="46" y2="46" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#ffe4e1"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#atG)"/>
  <path d="M16 36v-4c0-8.84 7.16-16 16-16s16 7.16 16 16v4" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".92"/>
  <rect x="13" y="33" width="6.5" height="14" rx="3.2" fill="#fff"/>
  <rect x="44.5" y="33" width="6.5" height="14" rx="3.2" fill="#fff"/>
  <path d="M27.5 27.5l13 7.5-13 7.5V27.5z" fill="url(#atP)"/>
</svg>`;
const BRAND_SVG_BUF = Buffer.from(BRAND_SVG, 'utf8');
const BRAND_SVG_ETAG = '"svg-' + crypto.createHash('sha1').update(BRAND_SVG_BUF).digest('hex').slice(0, 12) + '"';

app.get('/icon.svg', (req, res) => {
  if (req.headers['if-none-match'] === BRAND_SVG_ETAG) return res.status(304).end();
  res.set({ 'Content-Type': 'image/svg+xml; charset=utf-8', 'ETag': BRAND_SVG_ETAG, 'Cache-Control': 'public, max-age=31536000, immutable' }).end(BRAND_SVG_BUF);
});

app.get('/manifest.webmanifest', (req, res) => {
  const name = settings.appName || 'SocialTube';
  res.type('application/manifest+json').send(JSON.stringify({
    id: '/',
    name: name + ' — HD Music & Video',
    short_name: name,
    description: 'Instant HD music & 2K/4K/8K video streaming, smart 24h cache, chat with friends',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait',
    background_color: '#0b0b0e',
    theme_color: settings.accent || '#ff5a3c',
    shortcuts: [{ name: 'Messages', short_name: 'Messages', url: '/messenger', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }],
    share_target: {
      action: '/open',
      method: 'GET',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
      },
    },
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }));
});

// /sw.js is mounted via ./messenger-theme.js (serves ./sw.js)

const OG_IMAGE_EXTS = [
  { ext: '.png', mime: 'image/png' },
  { ext: '.jpg', mime: 'image/jpeg' },
  { ext: '.jpeg', mime: 'image/jpeg' },
  { ext: '.webp', mime: 'image/webp' },
];
function findManualOgImage() {
  for (const dir of [__dirname, DATA_DIR]) {
    for (const info of OG_IMAGE_EXTS) {
      const full = path.join(dir, 'og-image' + info.ext);
      try {
        const st = fs.statSync(full);
        if (st.isFile() && st.size > 0) return { full, mime: info.mime, size: st.size, mtime: Math.floor(st.mtimeMs), name: path.basename(full) };
      } catch (e) {}
    }
  }
  return null;
}
function getPublicOrigin(req) {
  const configured = String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || settings.publicUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/i.test(configured)) return configured;
  const protoRaw = String((req && req.headers && req.headers['x-forwarded-proto']) || (req && req.protocol) || 'https').split(',')[0].trim().toLowerCase();
  const proto = protoRaw === 'http' ? 'http' : 'https';
  const hostRaw = String((req && req.get && req.get('host')) || '').split(',')[0].trim();
  if (/^[a-zA-Z0-9.-]+(?::\d+)?$/.test(hostRaw)) return proto + '://' + hostRaw;
  return '';
}
function buildShareMeta(req, pagePath, overrides) {
  const ov = overrides || {};
  const origin = getPublicOrigin(req);
  const manual = findManualOgImage();
  const cfgImg = String(settings.ogImage || '').trim();
  let imgPath = '';
  let isManual = false;
  if (manual) {
    imgPath = '/og-image.png?v=' + manual.mtime;
    isManual = true;
  } else if (/^https?:\/\//i.test(cfgImg)) {
    imgPath = cfgImg;
    isManual = true;
  } else if (cfgImg.startsWith('/')) {
    imgPath = cfgImg;
    isManual = true;
  } else {
    imgPath = '/og-image.png';
  }
  const fullImg = /^https?:\/\//i.test(imgPath) ? imgPath : (origin ? origin + imgPath : imgPath);
  const fullUrl = origin ? origin + (pagePath || '/') : '';
  return {
    title: ov.title || settings.ogTitle || undefined,
    description: ov.description || settings.ogDescription || undefined,
    image: fullImg,
    url: fullUrl,
    isManual,
  };
}
function sendOgImage(req, res) {
  const manual = findManualOgImage();
  if (manual) {
    const etag = '"og-' + manual.mtime + '-' + manual.size + '"';
    if (req.headers['if-none-match'] === etag) return res.status(304).end();
    res.set({ 'Content-Type': manual.mime, 'ETag': etag, 'Cache-Control': 'public, max-age=3600' });
    return res.sendFile(manual.full);
  }
  const cfgImg = String(settings.ogImage || '').trim();
  if (/^https?:\/\//i.test(cfgImg)) return res.redirect(302, cfgImg);
  return sendIcon(res, 512);
}
app.get(['/og-image.png', '/og-image.jpg', '/og-image.jpeg', '/og-image.webp', '/og-image'], sendOgImage);
app.get('/icon-192.png', (req, res) => sendIcon(res, 192));
app.get('/icon-512.png', (req, res) => sendIcon(res, 512));
app.get('/favicon.ico', (req, res) => sendIcon(res, 64));
app.get('/apple-touch-icon.png', (req, res) => sendIcon(res, 180));

// ---------- cached TTF / web fonts ----------
app.get('/fonts/:file', (req, res) => {
  const name = path.basename(String(req.params.file || ''));
  if (!FONT_EXT.has(path.extname(name).toLowerCase())) return res.status(404).end();
  const cached = fontCache.get(name);
  if (cached) return sendCachedEntry(req, res, cached, 'public, max-age=31536000, immutable');
  for (const rel of FONT_DIRS) {
    const full = safeResolveInside(path.join(__dirname, rel), name);
    if (full && fs.existsSync(full)) {
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      return res.sendFile(full);
    }
  }
  return res.status(404).end();
});

// ---------- uploads + startup-cached static media folders ----------
app.get('/uploads/:file', requireAuth, (req, res) => {
  const f = path.basename(String(req.params.file || ''));
  const full = safeResolveInside(UPLOADS_DIR, f);
  if (!full || !fs.existsSync(full)) return res.status(404).end();
  let st;
  try { st = fs.statSync(full); } catch (e) { return res.status(404).end(); }
  if (!st.isFile()) return res.status(404).end();
  const total = st.size;
  const ctype = contentTypeForUpload(f);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, max-age=86400');
  res.set('Accept-Ranges', 'bytes');
  res.set('Content-Type', ctype);

  const rangeHdr = req.headers.range;
  if (rangeHdr) {
    const parsed = parseByteRange(rangeHdr, total);
    if (!parsed.ok) {
      res.set('Content-Range', 'bytes */' + total);
      return res.status(416).end();
    }
    res.status(206);
    res.set('Content-Range', 'bytes ' + parsed.start + '-' + parsed.end + '/' + total);
    res.set('Content-Length', String(parsed.chunkSize));
    if (req.method === 'HEAD') return res.end();
    const rs = fs.createReadStream(full, { start: parsed.start, end: parsed.end });
    res.on('close', () => { try { rs.destroy(); } catch (e) {} });
    rs.on('error', () => { if (!res.headersSent) res.status(500).end(); else res.destroy(); });
    return rs.pipe(res);
  }
  res.set('Content-Length', String(total));
  if (req.method === 'HEAD') return res.end();
  const rs = fs.createReadStream(full);
  res.on('close', () => { try { rs.destroy(); } catch (e) {} });
  rs.on('error', () => { if (!res.headersSent) res.status(500).end(); else res.destroy(); });
  return rs.pipe(res);
});
app.get('/chat-backgrounds/:file', requireAuth, (req, res) => {
  const f = path.basename(String(req.params.file || ''));
  const full = safeResolveInside(CHAT_BG_DIR, f);
  if (!full || !fs.existsSync(full)) return res.status(404).end();
  let st;
  try { st = fs.statSync(full); } catch (e) { return res.status(404).end(); }
  if (!st.isFile()) return res.status(404).end();
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, max-age=604800');
  res.set('Content-Type', contentTypeForUpload(f));
  res.set('Content-Length', String(st.size));
  if (req.method === 'HEAD') return res.end();
  const rs = fs.createReadStream(full);
  res.on('close', () => { try { rs.destroy(); } catch (e) {} });
  rs.on('error', () => { if (!res.headersSent) res.status(500).end(); else res.destroy(); });
  return rs.pipe(res);
});
MEDIA_DIRS.forEach((d) => {
  app.use('/' + d, requireAuth, (req, res, next) => {
    if (req.method === 'GET') {
      const rawKey = ('/' + d + req.path).replace(/\/+/g, '/');
      let decKey = rawKey;
      try { decKey = decodeURIComponent(rawKey); } catch (e) {}
      const hit = staticFileCache.get(decKey) || staticFileCache.get(rawKey);
      if (hit) {
        res.set('X-Content-Type-Options', 'nosniff');
        return sendCachedEntry(req, res, hit, 'public, max-age=604800, immutable');
      }
      const base = path.basename(decKey);
      if (FONT_EXT.has(path.extname(base).toLowerCase())) {
        const fHit = fontCache.get(base);
        if (fHit) return sendCachedEntry(req, res, fHit, 'public, max-age=31536000, immutable');
      }
    }
    next();
  }, express.static(path.join(__dirname, d), { maxAge: '7d', index: false }));
});
app.use('/themes', requireAuth, (req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(THEMES_DIR, { maxAge: '7d', index: false, dotfiles: 'ignore' }));


// ---------- OAuth helpers (Google & Facebook) ----------
const OAUTH_STATE_TTL = 10 * 60 * 1000;
const OAUTH_MAX_STATES = 500;
const OAUTH_NONCE_COOKIE = 'at_oauth_nonce';
const oauthPendingStates = (globalThis.__atOauthPendingStates || (globalThis.__atOauthPendingStates = new Map()));

function getOAuthCreds(provider) {
  if (provider === 'google') {
    const clientId = readYtEnvValue('GOOGLE_CLIENT_ID');
    const clientSecret = readYtEnvValue('GOOGLE_CLIENT_SECRET');
    return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
  }
  if (provider === 'facebook') {
    const clientId = readYtEnvValue('FACEBOOK_APP_ID') || readYtEnvValue('FACEBOOK_CLIENT_ID');
    const clientSecret = readYtEnvValue('FACEBOOK_APP_SECRET') || readYtEnvValue('FACEBOOK_CLIENT_SECRET');
    return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
  }
  return { clientId: '', clientSecret: '', configured: false };
}

function getOAuthOrigin(req) {
  const configured = String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || settings.publicUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/i.test(configured)) return configured;
  return getPublicOrigin(req);
}

function oauthSha256(val) {
  return crypto.createHash('sha256').update(String(val), 'utf8').digest('hex');
}

function setOAuthNonceCookie(res, nonce, req) {
  const parts = [`${OAUTH_NONCE_COOKIE}=${encodeURIComponent(nonce)}`, 'Path=/api/auth', 'HttpOnly', 'SameSite=Lax', 'Max-Age=600'];
  if (isHttpsReq(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthNonceCookie(res, req) {
  const parts = [`${OAUTH_NONCE_COOKIE}=`, 'Path=/api/auth', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttpsReq(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function createOAuthState(provider, linkUserId) {
  const now = Date.now();
  for (const [k, v] of oauthPendingStates.entries()) {
    if (!v || v.exp <= now) oauthPendingStates.delete(k);
  }
  while (oauthPendingStates.size >= OAUTH_MAX_STATES) {
    const oldest = oauthPendingStates.keys().next().value;
    if (!oldest) break;
    oauthPendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  oauthPendingStates.set(state, { provider, linkUserId: linkUserId || null, nonceHash: oauthSha256(nonce), exp: now + OAUTH_STATE_TTL });
  return { state, nonce };
}

function consumeOAuthState(state, nonceCookie, expectedProvider) {
  if (!state || !nonceCookie || typeof state !== 'string' || typeof nonceCookie !== 'string') return null;
  const entry = oauthPendingStates.get(state);
  if (!entry) return null;
  oauthPendingStates.delete(state);
  if (entry.exp <= Date.now() || entry.provider !== expectedProvider) return null;
  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(oauthSha256(nonceCookie), 'utf8');
  if (expected.length !== actual.length) return null;
  if (!crypto.timingSafeEqual(expected, actual)) return null;
  return { ok: true, linkUserId: entry.linkUserId || null };
}

function sanitizeOAuthAvatar(url) {
  const s = String(url || '').trim();
  if (!s || s.length > 500) return '';
  if (!/^https:\/\//i.test(s)) return '';
  return s;
}

function buildUniqueOAuthUsername(rawName, email) {
  const seed = String((email && String(email).split('@')[0]) || rawName || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '');
  let base = (seed || 'user').slice(0, 18);
  if (base.length < 3) base = (base + '_usr').slice(0, 18);
  if (!findUser(base)) return base;
  for (let i = 0; i < 20; i++) {
    const suffix = '_' + crypto.randomBytes(2).toString('hex');
    const candidate = base.slice(0, 24 - suffix.length) + suffix;
    if (!findUser(candidate)) return candidate;
  }
  return 'u_' + crypto.randomBytes(5).toString('hex');
}

function findUserByLogin(identifier) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const direct = findUser(raw);
  if (direct) return direct;
  if (raw.includes('@')) {
    const low = raw.toLowerCase();
    return Object.values(users).find((u) => u && typeof u.email === 'string' && u.email.trim().toLowerCase() === low) || null;
  }
  return null;
}

function findOrCreateOAuthUser({ provider, providerId, email, emailVerified, name, avatar }) {
  const pid = String(providerId || '').trim();
  if (!pid) return { error: 'profile' };
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim().slice(0, 48);
  const cleanAvatar = sanitizeOAuthAvatar(avatar);

  // 1. Exact provider ID match
  let user = Object.values(users).find((u) => u && u.oauth && String(u.oauth[provider] || '') === pid) || null;

  let bonusAwarded = false;
  // 2. Link by verified email only (prevents unverified email takeover)
  if (!user && cleanEmail && emailVerified) {
    user = Object.values(users).find((u) => u && typeof u.email === 'string' && u.email.trim().toLowerCase() === cleanEmail) || null;
    if (user) {
      user.oauth = user.oauth && typeof user.oauth === 'object' ? user.oauth : {};
      user.oauth[provider] = pid;
      if (!user.emailVerified) user.emailVerified = true;
      if (!user.avatar && cleanAvatar) user.avatar = cleanAvatar;
      if ((!user.displayName || user.displayName === user.username) && cleanName) user.displayName = cleanName;
      if (provider === 'google' && user.googleBonusClaimed === false) {
        user.googleBonusClaimed = true;
        user.money = Math.max(0, walletOf(user) + GOOGLE_BONUS);
        bonusAwarded = true;
      }
      user.lastLogin = Date.now();
      persistUsers();
    }
  }

  if (user) {
    if (user.banned) return { error: 'banned' };
    user.lastLogin = Date.now();
    if (!user.avatar && cleanAvatar) user.avatar = cleanAvatar;
    persistUsers();
    return { user, isNew: false, bonusAwarded };
  }

  // 3. Create new account with unguessable random password hash
  const id = crypto.randomBytes(8).toString('hex');
  const username = buildUniqueOAuthUsername(cleanName, cleanEmail);
  const { salt, hash } = hashPassword(crypto.randomBytes(32).toString('base64url'));
  const now = Date.now();
  const isGoogle = provider === 'google';
  user = {
    id,
    username,
    displayName: cleanName || username,
    email: cleanEmail || '',
    emailVerified: Boolean(cleanEmail && emailVerified),
    avatar: cleanAvatar || '',
    oauth: { [provider]: pid },
    authProvider: provider,
    role: 'user',
    salt,
    hash,
    created: now,
    lastLogin: now,
    banned: false,
    profileDone: Boolean(cleanName),
    money: isGoogle ? GOOGLE_BONUS : 0,
    googleBonusClaimed: isGoogle,
  };
  users[id] = user;
  indexUser(user);
  persistUsers();
  return { user, isNew: true, bonusAwarded: isGoogle };
}

// ---------- auth routes ----------
app.get('/login', (req, res) => {
  if (req.user) {
    const nextPath = safeNextPath(req.query && req.query.next);
    return res.redirect(nextPath || (req.user.role === 'admin' ? '/admin' : '/'));
  }
  const meta = buildShareMeta(req, '/login', {
    title: settings.ogTitle || (settings.appName + ' — Chat, Music & Stories'),
    description: settings.ogDescription || ('Connect with friends, chat in real time, and stream HD music & videos on ' + settings.appName + '.'),
  });
  meta.oauth = {
    google: getOAuthCreds('google').configured,
    facebook: getOAuthCreds('facebook').configured,
  };
  res.type('html').send(withEmoji(renderLogin(settings, meta)));
});

app.get('/terms', (req, res) => {
  const meta = buildShareMeta(req, '/terms', {
    title: 'Terms of Service · ' + settings.appName,
    description: 'Read the Terms of Service for using ' + settings.appName + ' messaging, stories, music, video, and games.',
  });
  meta.legal = 'terms';
  meta.loggedIn = Boolean(req.user);
  res.type('html').send(withEmoji(renderLogin(settings, meta)));
});

app.get('/privacy', (req, res) => {
  const meta = buildShareMeta(req, '/privacy', {
    title: 'Privacy Policy · ' + settings.appName,
    description: 'Learn how ' + settings.appName + ' collects, uses, and protects your account, messages, stories, and media.',
  });
  meta.legal = 'privacy';
  meta.loggedIn = Boolean(req.user);
  res.type('html').send(withEmoji(renderLogin(settings, meta)));
});

app.get('/api/auth/providers', (_req, res) => {
  res.json({
    google: getOAuthCreds('google').configured,
    facebook: getOAuthCreds('facebook').configured,
  });
});

app.get('/api/auth/google', (req, res) => {
  const creds = getOAuthCreds('google');
  if (!creds.configured) return res.redirect('/login?oauth_err=google_not_configured');
  const origin = getOAuthOrigin(req);
  if (!origin) return res.redirect('/login?oauth_err=config');
  const { state, nonce } = createOAuthState('google');
  setOAuthNonceCookie(res, nonce, req);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: origin + '/api/auth/google/callback',
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
});

app.get('/api/auth/google/link', requireAuth, (req, res) => {
  if (req.user.oauth && req.user.oauth.google) return res.redirect('/?google_status=already_linked');
  const creds = getOAuthCreds('google');
  if (!creds.configured) return res.redirect('/?google_status=not_configured');
  const origin = getOAuthOrigin(req);
  if (!origin) return res.redirect('/?google_status=config');
  const { state, nonce } = createOAuthState('google', req.user.id);
  setOAuthNonceCookie(res, nonce, req);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: origin + '/api/auth/google/callback',
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
});

app.get(['/api/auth/google/callback', '/api/auth/google/callback/'], async (req, res) => {
  const errParam = typeof req.query.error === 'string' ? req.query.error : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookies = parseCookies(req);
  const nonce = cookies[OAUTH_NONCE_COOKIE];
  clearOAuthNonceCookie(res, req);

  if (errParam) return res.redirect(req.user ? '/?google_status=cancelled' : '/login?oauth_err=cancelled');
  const oauthState = code ? consumeOAuthState(state, nonce, 'google') : null;
  if (!code || !oauthState) return res.redirect(req.user ? '/?google_status=state' : '/login?oauth_err=state');

  const creds = getOAuthCreds('google');
  const origin = getOAuthOrigin(req);
  if (!creds.configured || !origin) return res.redirect(oauthState.linkUserId ? '/?google_status=not_configured' : '/login?oauth_err=google_not_configured');

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: origin + '/api/auth/google/callback',
      }),
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect(oauthState.linkUserId ? '/?google_status=failed' : '/login?oauth_err=token');
    }

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: 'Bearer ' + tokenData.access_token },
      signal: AbortSignal.timeout(12000),
    });
    const info = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok || !info.sub) {
      return res.redirect(oauthState.linkUserId ? '/?google_status=failed' : '/login?oauth_err=profile');
    }

    if (oauthState.linkUserId) {
      const target = users[oauthState.linkUserId];
      if (!target) return res.redirect('/login?oauth_err=state');
      if (target.banned) return res.redirect('/login?oauth_err=banned');
      if (req.user && req.user.id !== target.id) return res.redirect('/?google_status=state');
      const pid = String(info.sub).trim();
      const takenBy = Object.values(users).find((u) => u && u.id !== target.id && u.oauth && String(u.oauth.google || '') === pid);
      if (takenBy) return res.redirect('/?google_status=taken');
      target.oauth = target.oauth && typeof target.oauth === 'object' ? target.oauth : {};
      target.oauth.google = pid;
      if (info.email && info.email_verified && !target.email) {
        target.email = String(info.email).trim().toLowerCase();
        target.emailVerified = true;
      }
      const pic = sanitizeOAuthAvatar(info.picture || '');
      if (!target.avatar && pic) target.avatar = pic;
      let bonusAwarded = false;
      if (target.googleBonusClaimed === false) {
        target.googleBonusClaimed = true;
        addMoney(target, GOOGLE_BONUS);
        bonusAwarded = true;
      } else {
        persistUsers();
      }
      if (!req.user) {
        const token = createSession(target);
        setCookie(res, 'at_session', token, SESSION_TTL, req);
      }
      logActivity(req, target, 'link_oauth', bonusAwarded ? ('google +' + GOOGLE_BONUS) : 'google');
      return res.redirect('/?google_status=' + (bonusAwarded ? 'bonus' : 'linked'));
    }

    const result = findOrCreateOAuthUser({
      provider: 'google',
      providerId: info.sub,
      email: info.email || '',
      emailVerified: Boolean(info.email_verified),
      name: info.name || info.given_name || '',
      avatar: info.picture || '',
    });
    if (result.error === 'banned') return res.redirect('/login?oauth_err=banned');
    if (!result.user) return res.redirect('/login?oauth_err=profile');

    const token = createSession(result.user);
    setCookie(res, 'at_session', token, SESSION_TTL, req);
    logActivity(req, result.user, result.isNew ? 'register_oauth' : 'login_oauth', 'google' + (result.bonusAwarded ? (' +' + GOOGLE_BONUS) : ''));
    if (result.user.role === 'admin') return res.redirect('/admin');
    return res.redirect(result.bonusAwarded ? '/?google_status=bonus' : '/');
  } catch (e) {
    console.warn('[oauth-google] callback failed:', e && e.message ? e.message : e);
    return res.redirect(oauthState.linkUserId ? '/?google_status=failed' : '/login?oauth_err=failed');
  }
});

app.get('/api/auth/facebook', (req, res) => {
  const creds = getOAuthCreds('facebook');
  if (!creds.configured) return res.redirect('/login?oauth_err=facebook_not_configured');
  const origin = getOAuthOrigin(req);
  if (!origin) return res.redirect('/login?oauth_err=config');
  const { state, nonce } = createOAuthState('facebook');
  setOAuthNonceCookie(res, nonce, req);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: origin + '/api/auth/facebook/callback',
    response_type: 'code',
    scope: 'email,public_profile',
    state,
  });
  return res.redirect('https://www.facebook.com/v19.0/dialog/oauth?' + params.toString());
});

app.get(['/api/auth/facebook/callback', '/api/auth/facebook/callback/'], async (req, res) => {
  const errParam = typeof req.query.error === 'string' ? req.query.error : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookies = parseCookies(req);
  const nonce = cookies[OAUTH_NONCE_COOKIE];
  clearOAuthNonceCookie(res, req);

  if (errParam) return res.redirect('/login?oauth_err=cancelled');
  const fbState = code ? consumeOAuthState(state, nonce, 'facebook') : null;
  if (!code || !fbState || fbState.linkUserId) return res.redirect('/login?oauth_err=state');

  const creds = getOAuthCreds('facebook');
  const origin = getOAuthOrigin(req);
  if (!creds.configured || !origin) return res.redirect('/login?oauth_err=facebook_not_configured');

  try {
    const tokenRes = await fetch('https://graph.facebook.com/v19.0/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: origin + '/api/auth/facebook/callback',
      }),
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect('/login?oauth_err=token');
    }

    const infoRes = await fetch('https://graph.facebook.com/v19.0/me?fields=id,name,email,picture.type(large)', {
      headers: { Authorization: 'Bearer ' + tokenData.access_token },
      signal: AbortSignal.timeout(12000),
    });
    const info = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok || !info.id) {
      return res.redirect('/login?oauth_err=profile');
    }

    const fbAvatar = info.picture && info.picture.data && info.picture.data.url ? info.picture.data.url : '';
    const result = findOrCreateOAuthUser({
      provider: 'facebook',
      providerId: info.id,
      email: info.email || '',
      emailVerified: false, // Do not auto-link existing password accounts without verified email claim
      name: info.name || '',
      avatar: fbAvatar,
    });
    if (result.error === 'banned') return res.redirect('/login?oauth_err=banned');
    if (!result.user) return res.redirect('/login?oauth_err=profile');

    const token = createSession(result.user);
    setCookie(res, 'at_session', token, SESSION_TTL, req);
    logActivity(req, result.user, result.isNew ? 'register_oauth' : 'login_oauth', 'facebook');
    return res.redirect(result.user.role === 'admin' ? '/admin' : '/');
  } catch (e) {
    console.warn('[oauth-facebook] callback failed:', e && e.message ? e.message : e);
    return res.redirect('/login?oauth_err=failed');
  }
});

app.post('/api/auth/register', (req, res) => {
  const username = String(req.body && req.body.username || '').trim();
  const password = String(req.body && req.body.password || '');
  if (username.length < 3 || username.length > 24) return res.status(400).json({ error: 'Username must be 3-24 characters' });
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) return res.status(400).json({ error: 'Username can only contain letters, numbers, _ . -' });
  if (password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
  if (findUser(username)) return res.status(409).json({ error: 'That username is already taken' });
  const id = crypto.randomBytes(8).toString('hex');
  const { salt, hash } = hashPassword(password);
  const user = { id, username, displayName: username, role: 'user', salt, hash, created: Date.now(), lastLogin: null, banned: false, profileDone: false, money: 0, googleBonusClaimed: false };
  users[id] = user;
  indexUser(user);
  persistUsers();
  logActivity(req, user, 'register', 'new account (0 balance until Google link)');
  const token = createSession(user);
  setCookie(res, 'at_session', token, SESSION_TTL, req);
  logActivity(req, user, 'login', 'auto login after register');
  res.json({ ok: true, username, role: user.role, googleBonusEligible: true });
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body && req.body.username || '').trim();
  const password = String(req.body && req.body.password || '');
  if (!username || !password) return res.status(400).json({ error: 'Enter email or username and password' });
  const user = findUserByLogin(username);
  if (!user || !verifyPassword(password, user.salt, user.hash)) {
    logActivity(req, { username, id: null }, 'login_failed', 'wrong credentials');
    return res.status(401).json({ error: 'Wrong email, username or password' });
  }
  if (user.banned) return res.status(403).json({ error: 'This account is banned' });
  user.lastLogin = Date.now();
  persistUsers();
  const token = createSession(user);
  setCookie(res, 'at_session', token, SESSION_TTL, req);
  logActivity(req, user, 'login', 'success');
  const nextPath = safeNextPath(req.body && req.body.next);
  res.json(Object.assign({ ok: true, username: user.username, role: user.role }, nextPath ? { redirect: nextPath } : null));
});

const GUEST_RATE_MAP = new Map();
const GUEST_RATE_WINDOW_MS = 10 * 60 * 1000;
const GUEST_RATE_MAX = 5;
function allowGuestIp(ip) {
  const key = String(ip || 'unknown');
  const now = Date.now();
  const list = (GUEST_RATE_MAP.get(key) || []).filter((t) => now - t < GUEST_RATE_WINDOW_MS);
  if (list.length >= GUEST_RATE_MAX) return false;
  list.push(now);
  if (GUEST_RATE_MAP.size >= 200 && !GUEST_RATE_MAP.has(key)) {
    const oldest = GUEST_RATE_MAP.keys().next().value;
    if (oldest !== undefined) GUEST_RATE_MAP.delete(oldest);
  }
  GUEST_RATE_MAP.set(key, list);
  return true;
}

app.post('/api/auth/guest', (req, res) => {
  if (!allowGuestIp(req.ip || req.socket?.remoteAddress)) {
    return res.status(429).json({ error: 'Too many guest sessions. Please wait a few minutes or sign in.' });
  }
  let suffix = '';
  let username = '';
  for (let i = 0; i < 8; i++) {
    suffix = crypto.randomBytes(3).toString('hex');
    username = 'guest_' + suffix;
    if (!findUser(username)) break;
  }
  const id = crypto.randomBytes(8).toString('hex');
  const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));
  const now = Date.now();
  const user = {
    id,
    username,
    displayName: 'Guest ' + suffix.slice(0, 4).toUpperCase(),
    role: 'user',
    isGuest: true,
    salt,
    hash,
    created: now,
    lastLogin: now,
    banned: false,
    profileDone: true,
    money: 0,
    googleBonusClaimed: false,
  };
  users[id] = user;
  indexUser(user);
  persistUsers();
  const token = createSession(user);
  setCookie(res, 'at_session', token, SESSION_TTL, req);
  logActivity(req, user, 'login', 'guest login');
  const nextPath = safeNextPath(req.body && req.body.next);
  res.json(Object.assign({ ok: true, username: user.username, role: user.role, isGuest: true }, nextPath ? { redirect: nextPath } : null));
});

app.post('/api/auth/logout', (req, res) => {
  const c = parseCookies(req);
  if (c.at_session) destroySession(c.at_session);
  clearCookie(res, 'at_session', req);
  if (req.user) logActivity(req, req.user, 'logout', '');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: { username: req.user.username, role: req.user.role, created: req.user.created } });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const oldPass = String(req.body && req.body.oldPassword || '');
  const newPass = String(req.body && req.body.newPassword || '');
  if (!verifyPassword(oldPass, req.user.salt, req.user.hash)) return res.status(401).json({ error: 'Current password is wrong' });
  if (newPass.length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters' });
  const h = hashPassword(newPass);
  req.user.salt = h.salt;
  req.user.hash = h.hash;
  persistUsers();
  logActivity(req, req.user, 'change_password', '');
  res.json({ ok: true });
});

// ---------- app update (APK) storage & helpers ----------
function safeApkName(name) {
  let clean = path.basename(String(name || 'app-update.apk')).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!/\.apk$/i.test(clean)) clean += '.apk';
  return clean.slice(0, 80) || 'app-update.apk';
}
function decodeHdr(v, fallback) {
  if (v == null || v === '') return fallback;
  try { return decodeURIComponent(String(v)); } catch (e) { return String(v); }
}
function removeApkFile(storedName) {
  if (!storedName) return;
  try {
    const safe = path.basename(String(storedName));
    const full = path.join(UPDATES_DIR, safe);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch (e) { /* already removed */ }
}
const UPDATE_SNOOZE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
function updateReleaseKey(u) {
  if (!u) return '';
  if (u.releaseId) return String(u.releaseId);
  return String((u.uploadedAt || 0) + '_' + String(u.sha256 || '').slice(0, 12) + '_' + (Number(u.versionCode) || 1));
}

function publicUpdateInfo(user) {
  if (!appUpdate || !appUpdate.storedFile) return { available: false };
  const full = path.join(UPDATES_DIR, path.basename(appUpdate.storedFile));
  if (!fs.existsSync(full)) return { available: false };
  let size = appUpdate.size || 0;
  if (!size) {
    try { size = fs.statSync(full).size; } catch (e) { return { available: false }; }
  }
  const versionCode = Number(appUpdate.versionCode) || 1;
  const releaseId = updateReleaseKey(appUpdate);
  const now = Date.now();
  const sameRelease = Boolean(user && user.dismissedReleaseId && user.dismissedReleaseId === releaseId);
  const installed = Boolean(sameRelease && user.updateInstalled);
  const snoozeUntil = (sameRelease && user) ? (Number(user.updateSnoozeUntil) || 0) : 0;
  const snoozed = Boolean(sameRelease && snoozeUntil > now);
  return {
    available: true,
    releaseId,
    version: String(appUpdate.version || '1.0.0'),
    versionCode,
    fileName: appUpdate.fileName || 'update.apk',
    size,
    sha256: appUpdate.sha256 || '',
    notes: appUpdate.notes || '',
    mandatory: Boolean(appUpdate.mandatory),
    uploadedAt: appUpdate.uploadedAt || Date.now(),
    uploadedBy: appUpdate.uploadedBy || 'admin',
    downloads: Number(appUpdate.downloads) || 0,
    downloadUrl: '/api/app/update/download',
    installed,
    snoozeUntil,
    snoozed,
    dismissed: Boolean(installed || snoozed),
    dismissedCode: user ? (Number(user.installedUpdateCode) || 0) : 0,
  };
}

app.get('/api/app/update', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(publicUpdateInfo(req.user));
});

app.post('/api/app/update/dismiss', requireAuth, (req, res) => {
  const b = req.body || {};
  const action = String(b.action || 'later').trim().toLowerCase();
  const curCode = appUpdate && appUpdate.storedFile ? (Number(appUpdate.versionCode) || 1) : 0;
  const curReleaseId = appUpdate && appUpdate.storedFile ? updateReleaseKey(appUpdate) : '';
  const reqCode = parseInt(b.versionCode, 10);
  const code = curCode ? Math.min(curCode, reqCode > 0 ? reqCode : curCode) : (reqCode > 0 ? reqCode : 0);
  req.user.dismissedReleaseId = curReleaseId;
  if (action === 'installed') {
    req.user.updateInstalled = true;
    req.user.installedUpdateCode = Math.max(Number(req.user.installedUpdateCode) || 0, code);
    req.user.updateSnoozeUntil = 0;
    persistUsers();
    logActivity(req, req.user, 'apk_installed', code ? `build ${code}` : 'release');
    return res.json({ ok: true, releaseId: curReleaseId, installed: true, snoozeUntil: 0, snoozed: false, dismissed: true, dismissedCode: req.user.installedUpdateCode });
  }
  const snoozeUntil = Date.now() + UPDATE_SNOOZE_MS;
  req.user.updateInstalled = false;
  req.user.updateSnoozeUntil = snoozeUntil;
  persistUsers();
  logActivity(req, req.user, action === 'download' ? 'apk_snooze_dl' : 'apk_later', `5d (build ${code || 0})`);
  res.json({ ok: true, releaseId: curReleaseId, installed: false, snoozeUntil, snoozed: true, dismissed: true });
});

app.get('/api/app/update/download', requireAuth, (req, res) => {
  const info = publicUpdateInfo();
  if (!info.available) return res.status(404).json({ error: 'No APK update available' });
  const full = path.join(UPDATES_DIR, path.basename(appUpdate.storedFile));
  let stat;
  try { stat = fs.statSync(full); } catch (e) { return res.status(404).json({ error: 'APK file missing' }); }
  const total = stat.size;
  const safeFile = safeApkName(info.fileName);
  const commonHeaders = {
    'Content-Type': 'application/vnd.android.package-archive',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': `attachment; filename="${safeFile}"; filename*=UTF-8''${encodeURIComponent(safeFile)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    let start = range[1] === '' ? 0 : Number(range[1]);
    let end = range[2] === '' ? total - 1 : Number(range[2]);
    if (range[1] === '' && range[2] !== '') {
      const suffix = Number(range[2]);
      start = Math.max(0, total - suffix);
      end = total - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
      res.set('Content-Range', `bytes */${total}`);
      return res.status(416).end();
    }
    end = Math.min(end, total - 1);
    if (start === 0) {
      appUpdate.downloads = (Number(appUpdate.downloads) || 0) + 1;
      persistAppUpdate();
      logActivity(req, req.user, 'apk_download', `v${info.version} (${safeFile})`);
    }
    res.writeHead(206, {
      ...commonHeaders,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(end - start + 1),
    });
    return fs.createReadStream(full, { start, end }).on('error', () => res.destroy()).pipe(res);
  }
  appUpdate.downloads = (Number(appUpdate.downloads) || 0) + 1;
  persistAppUpdate();
  logActivity(req, req.user, 'apk_download', `v${info.version} (${safeFile})`);
  res.writeHead(200, { ...commonHeaders, 'Content-Length': String(total) });
  fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
});

// ---------- admin routes ----------
app.get('/admin', requireAuth, requireAdmin, (req, res) => {
  res.type('html').set('Cache-Control', 'no-store').send(withEmoji(renderAdmin(settings, req.user.username)));
});

app.get('/api/admin/og-image', requireAuth, requireAdmin, (req, res) => {
  const manual = findManualOgImage();
  res.json({
    ok: true,
    hasManualFile: !!manual,
    fileName: manual ? manual.name : null,
    url: buildShareMeta(req, '/').image,
    settingsUrl: String(settings.ogImage || '').trim() || null,
  });
});
app.post('/api/admin/og-image', requireAuth, requireAdmin, (req, res) => {
  const raw = String((req.body && req.body.dataUrl) || '').trim();
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!m) return res.status(400).json({ error: 'Send a PNG, JPG, or WEBP image dataUrl' });
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > 6 * 1024 * 1024) return res.status(400).json({ error: 'Image must be under 6 MB' });
  for (const info of OG_IMAGE_EXTS) {
    const oldF = path.join(DATA_DIR, 'og-image' + info.ext);
    try { if (fs.existsSync(oldF)) fs.unlinkSync(oldF); } catch (e) {}
  }
  const target = path.join(DATA_DIR, 'og-image.' + ext);
  fs.writeFileSync(target, buf);
  logActivity(req, req.user, 'og_image_upload', path.basename(target));
  res.json({ ok: true, fileName: path.basename(target), url: buildShareMeta(req, '/').image });
});
app.delete('/api/admin/og-image', requireAuth, requireAdmin, (req, res) => {
  let removed = false;
  for (const info of OG_IMAGE_EXTS) {
    const f = path.join(DATA_DIR, 'og-image' + info.ext);
    try { if (fs.existsSync(f)) { fs.unlinkSync(f); removed = true; } } catch (e) {}
  }
  res.json({ ok: true, removed, url: buildShareMeta(req, '/').image });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const msgCounts = buildMessageCountsMap();
  const list = Object.values(users).map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    avatar: u.avatar || null,
    role: u.role,
    created: u.created,
    createdAt: u.created,
    lastLogin: u.lastLogin,
    lastSeen: u.lastSeen || u.lastLogin || null,
    banned: !!u.banned,
    online: isOnline(u),
    money: walletOf(u),
    messages: msgCounts.get(u.username) || 0,
  }));
  list.sort((a, b) => (b.online - a.online) || ((b.lastSeen || 0) - (a.lastSeen || 0)));
  res.json({ users: list });
});

app.get('/api/admin/activity', requireAuth, requireAdmin, (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), MAX_ACTIVITY);
  const userFilter = String(req.query.user || req.query.username || '').trim().toLowerCase();
  const actionFilter = String(req.query.action || '').trim().toLowerCase();
  let list = activity.slice();
  if (userFilter) list = list.filter((a) => String(a.user || a.username || '').toLowerCase().includes(userFilter));
  if (actionFilter) list = list.filter((a) => String(a.action || '').toLowerCase().includes(actionFilter));
  list = list.slice(-limit).reverse().map((a) => Object.assign({
    username: a.user || a.username || 'guest',
    at: a.t,
    text: (a.action || '') + (a.detail ? ' — ' + a.detail : ''),
  }, a));
  res.json({ activity: list, total: activity.length });
});

// Unified, hardened admin user controls
app.post('/api/admin/user', requireAuth, requireAdmin, (req, res) => {
  const b = req.body || {};
  const action = String(b.action || '').trim().toLowerCase();
  const target = findUser(b.username);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const isSelf = target.id === req.user.id;

  if (action === 'role') {
    const nextRole = String(b.role || '').trim().toLowerCase();
    if (nextRole !== 'admin' && nextRole !== 'user') return res.status(400).json({ error: 'Role must be admin or user' });
    if (isSelf && nextRole !== 'admin') return res.status(400).json({ error: 'You cannot demote yourself' });
    if (target.role === 'admin' && nextRole === 'user' && countAdmins() <= 1) return res.status(400).json({ error: 'Cannot demote the last admin' });
    target.role = nextRole;
    Object.values(sessions).forEach((s) => { if (s && s.userId === target.id) s.role = nextRole; });
    persistUsers();
    persistSessions();
    logActivity(req, req.user, 'set_role', `${target.username} -> ${nextRole}`);
    return res.json({ ok: true, role: nextRole, message: `${target.username} is now ${nextRole}` });
  }

  if (action === 'ban') {
    if (isSelf) return res.status(400).json({ error: 'You cannot ban yourself' });
    if (target.role === 'admin' && countAdmins() <= 1) return res.status(400).json({ error: 'Cannot ban the last admin' });
    target.banned = true;
    persistUsers();
    const kicked = revokeUserSessions(target.id);
    onlineMap.delete(target.username.toLowerCase());
    logActivity(req, req.user, 'ban_user', `${target.username} (${kicked} sessions revoked)`);
    return res.json({ ok: true, banned: true, message: `${target.username} banned` });
  }

  if (action === 'unban') {
    target.banned = false;
    persistUsers();
    logActivity(req, req.user, 'unban_user', target.username);
    return res.json({ ok: true, banned: false, message: `${target.username} unbanned` });
  }

  if (action === 'kick') {
    if (isSelf) return res.status(400).json({ error: 'Use Log out to end your own session' });
    const kicked = revokeUserSessions(target.id);
    onlineMap.delete(target.username.toLowerCase());
    logActivity(req, req.user, 'kick_user', `${target.username} (${kicked} sessions revoked)`);
    return res.json({ ok: true, kicked, message: `${target.username} signed out (${kicked} session${kicked === 1 ? '' : 's'})` });
  }

  if (action === 'reset') {
    const newPass = String(b.password || '');
    if (newPass.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
    const h = hashPassword(newPass);
    target.salt = h.salt;
    target.hash = h.hash;
    persistUsers();
    if (!isSelf) revokeUserSessions(target.id);
    logActivity(req, req.user, 'reset_password', target.username);
    return res.json({ ok: true, message: `Password reset for ${target.username}` });
  }

  if (action === 'give') {
    const amt = Number(b.amount);
    if (!Number.isFinite(amt) || amt === 0) return res.status(400).json({ error: 'Enter a valid non-zero amount' });
    const bal = addMoney(target, amt);
    logActivity(req, req.user, 'give_money', `${target.username} ${amt > 0 ? '+' : ''}${Math.round(amt)} (bal ${bal})`);
    return res.json({ ok: true, money: bal, message: `${target.username} balance: $${bal.toLocaleString()}` });
  }

  if (action === 'delete') {
    if (isSelf) return res.status(400).json({ error: 'You cannot delete your own account' });
    if (target.role === 'admin' && countAdmins() <= 1) return res.status(400).json({ error: 'Cannot delete the last admin' });
    removeUpload(target.avatar);
    removeUpload(target.cover);
    unindexUser(target);
    delete users[target.id];
    persistUsers();
    revokeUserSessions(target.id);
    onlineMap.delete(target.username.toLowerCase());
    chats.requests = chats.requests.filter((r) => r.from !== target.username && r.to !== target.username);
    Object.values(chats.groups).forEach((g) => {
      if (Array.isArray(g.members)) g.members = g.members.filter((m) => m !== target.username);
    });
    persistChats();
    logActivity(req, req.user, 'delete_user', target.username);
    return res.json({ ok: true, message: `${target.username} deleted` });
  }

  return res.status(400).json({ error: 'Unknown admin action' });
});

function adminBan(req, res, username, ban) {
  const u = findUser(username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (ban && u.id === req.user.id) return res.status(400).json({ error: 'You cannot ban yourself' });
  if (ban && u.role === 'admin' && countAdmins() <= 1) return res.status(400).json({ error: 'Cannot ban the last admin' });
  u.banned = ban;
  persistUsers();
  if (ban) { revokeUserSessions(u.id); onlineMap.delete(u.username.toLowerCase()); }
  logActivity(req, req.user, ban ? 'ban_user' : 'unban_user', u.username);
  res.json({ ok: true });
}
function adminDelete(req, res, username) {
  const u = findUser(username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account' });
  if (u.role === 'admin' && countAdmins() <= 1) return res.status(400).json({ error: 'Cannot delete the last admin' });
  removeUpload(u.avatar); removeUpload(u.cover);
  unindexUser(u);
  delete users[u.id];
  persistUsers();
  revokeUserSessions(u.id);
  onlineMap.delete(u.username.toLowerCase());
  chats.requests = chats.requests.filter((r) => r.from !== u.username && r.to !== u.username);
  Object.values(chats.groups).forEach((g) => {
    if (Array.isArray(g.members)) g.members = g.members.filter((m) => m !== u.username);
  });
  persistChats();
  logActivity(req, req.user, 'delete_user', u.username);
  res.json({ ok: true });
}
app.post('/api/admin/ban', requireAuth, requireAdmin, (req, res) => adminBan(req, res, req.body && req.body.username, Boolean(req.body && req.body.ban)));
app.post('/api/admin/user/:name/ban', requireAuth, requireAdmin, (req, res) => adminBan(req, res, req.params.name, true));
app.post('/api/admin/user/:name/unban', requireAuth, requireAdmin, (req, res) => adminBan(req, res, req.params.name, false));
app.post('/api/admin/delete-user', requireAuth, requireAdmin, (req, res) => adminDelete(req, res, req.body && req.body.username));
app.delete('/api/admin/user/:name', requireAuth, requireAdmin, (req, res) => adminDelete(req, res, req.params.name));

app.post('/api/admin/reset-password', requireAuth, requireAdmin, (req, res) => {
  const newPass = String(req.body && req.body.password || '');
  if (newPass.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
  const u = findUser(req.body && req.body.username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const h = hashPassword(newPass);
  u.salt = h.salt;
  u.hash = h.hash;
  persistUsers();
  if (u.id !== req.user.id) revokeUserSessions(u.id);
  logActivity(req, req.user, 'reset_password', u.username);
  res.json({ ok: true });
});

function clearActivity(req, res) {
  activity = [];
  persistActivity();
  logActivity(req, req.user, 'clear_activity', 'all logs cleared');
  res.json({ ok: true });
}
app.post('/api/admin/clear-activity', requireAuth, requireAdmin, clearActivity);
app.delete('/api/admin/activity', requireAuth, requireAdmin, clearActivity);

app.post('/api/admin/give', requireAuth, requireAdmin, (req, res) => {
  const u = findUser(req.body && req.body.username);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const amt = Number(req.body && req.body.amount);
  if (!Number.isFinite(amt) || amt === 0) return res.status(400).json({ error: 'Enter a valid non-zero amount' });
  const bal = addMoney(u, amt);
  logActivity(req, req.user, 'give_money', u.username + ' ' + amt);
  res.json({ ok: true, money: bal });
});

// Admin APK Update management routes
app.get('/api/admin/update', requireAuth, requireAdmin, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ update: publicUpdateInfo() });
});

app.post('/api/admin/update/upload', requireAuth, requireAdmin, (req, res) => {
  const origName = safeApkName(decodeHdr(req.headers['x-apk-name'], 'app-update.apk'));
  if (!/\.apk$/i.test(origName)) return res.status(400).json({ error: 'Only .apk files are allowed' });
  const version = cleanStr(decodeHdr(req.headers['x-apk-version'], ''), 32);
  if (!version) return res.status(400).json({ error: 'Version is required (e.g. 1.2.0)' });
  const rawCode = Number(decodeHdr(req.headers['x-apk-version-code'], ''));
  const prevCode = appUpdate && Number(appUpdate.versionCode) ? Number(appUpdate.versionCode) : 0;
  const versionCode = Number.isInteger(rawCode) && rawCode > 0 ? rawCode : prevCode + 1;
  const notes = cleanStr(decodeHdr(req.headers['x-apk-notes'], ''), 2000);
  const mandatory = String(req.headers['x-apk-mandatory'] || '0') === '1';

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_APK_BYTES) return res.status(413).json({ error: 'APK exceeds 250 MB limit' });

  const storedFile = `app_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.apk`;
  const tmpPath = path.join(UPDATES_DIR, storedFile + '.tmp');
  const finalPath = path.join(UPDATES_DIR, storedFile);
  const ws = fs.createWriteStream(tmpPath);
  const hash = crypto.createHash('sha256');
  let received = 0;
  let magic = Buffer.alloc(0);
  let finished = false;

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
    if (received > MAX_APK_BYTES) return abortWith(413, 'APK exceeds 250 MB limit');
    if (magic.length < 4) {
      magic = Buffer.concat([magic, chunk.subarray(0, 4 - magic.length)]);
      if (magic.length >= 4 && !(magic[0] === 0x50 && magic[1] === 0x4b && magic[2] === 0x03 && magic[3] === 0x04)) {
        return abortWith(400, 'Invalid APK file (missing ZIP/APK signature)');
      }
    }
    hash.update(chunk);
    if (!ws.write(chunk)) {
      req.pause();
      ws.once('drain', () => { if (!finished) req.resume(); });
    }
  });

  req.on('aborted', () => abortWith(400, 'Upload aborted'));
  req.on('error', (err) => abortWith(500, 'Upload stream error: ' + err.message));
  ws.on('error', (err) => abortWith(500, 'Failed to store APK: ' + err.message));

  req.on('end', () => {
    if (finished) return;
    if (received < 1024) return abortWith(400, 'APK file is empty or too small');
    if (!(magic.length >= 4 && magic[0] === 0x50 && magic[1] === 0x4b && magic[2] === 0x03 && magic[3] === 0x04)) {
      return abortWith(400, 'Invalid APK file (missing ZIP/APK signature)');
    }
    ws.end(() => {
      if (finished) return;
      try {
        const oldStored = appUpdate && appUpdate.storedFile ? appUpdate.storedFile : null;
        fs.renameSync(tmpPath, finalPath);
        const releaseId = 'rel_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
        appUpdate = {
          releaseId,
          storedFile,
          fileName: origName,
          version,
          versionCode,
          notes,
          mandatory,
          size: received,
          sha256: hash.digest('hex'),
          uploadedAt: Date.now(),
          uploadedBy: req.user.username,
          downloads: 0,
        };
        persistAppUpdate();
        // Reset previous "I already installed" / "Later" states for ALL users so everyone gets notified about this new upload
        for (const u of Object.values(users)) {
          if (!u || typeof u !== 'object') continue;
          u.updateInstalled = false;
          u.updateSnoozeUntil = 0;
          u.dismissedReleaseId = '';
        }
        persistUsers();
        if (oldStored && oldStored !== storedFile) removeApkFile(oldStored);
        finished = true;
        logActivity(req, req.user, 'apk_upload', `v${version} (code ${versionCode}, ${(received / 1048576).toFixed(2)} MB)`);
        res.json({ ok: true, update: publicUpdateInfo(req.user) });
      } catch (err) {
        abortWith(500, 'Could not finalize APK: ' + err.message);
      }
    });
  });
});

app.post('/api/admin/update/meta', requireAuth, requireAdmin, (req, res) => {
  if (!appUpdate || !appUpdate.storedFile) return res.status(404).json({ error: 'No APK update published' });
  const b = req.body || {};
  if (b.version !== undefined) {
    const v = cleanStr(b.version, 32);
    if (!v) return res.status(400).json({ error: 'Version cannot be empty' });
    appUpdate.version = v;
  }
  if (b.versionCode !== undefined) {
    const vc = Number(b.versionCode);
    if (!Number.isInteger(vc) || vc < 1) return res.status(400).json({ error: 'Invalid version code' });
    appUpdate.versionCode = vc;
  }
  if (b.notes !== undefined) appUpdate.notes = cleanStr(b.notes, 2000);
  if (typeof b.mandatory === 'boolean') appUpdate.mandatory = b.mandatory;
  persistAppUpdate();
  logActivity(req, req.user, 'apk_meta_update', `v${appUpdate.version} (code ${appUpdate.versionCode})`);
  res.json({ ok: true, update: publicUpdateInfo() });
});

app.delete('/api/admin/update', requireAuth, requireAdmin, (req, res) => {
  if (!appUpdate) return res.json({ ok: true, update: { available: false } });
  const oldVer = appUpdate.version || '';
  removeApkFile(appUpdate.storedFile);
  appUpdate = null;
  persistAppUpdate();
  logActivity(req, req.user, 'apk_delete', oldVer ? 'v' + oldVer : 'deleted');
  res.json({ ok: true, update: { available: false } });
});

// ---------- profile routes ----------
app.get('/api/profile/me', requireAuth, (req, res) => res.json({ me: fullProfile(req.user, req.user) }));

app.get('/api/profile/:username', requireAuth, (req, res) => {
  const u = findUser(req.params.username);
  if (!u || u.banned) return res.status(404).json({ error: 'User not found' });
  if (isBlocked(u, req.user) && u.id !== req.user.id) return res.status(404).json({ error: 'User not found' });
  res.json(fullProfile(u, req.user));
});

app.post('/api/profile', requireAuth, (req, res) => {
  const b = req.body || {};
  const u = req.user;
  const patch = {};
  for (const [k, max] of Object.entries(PROFILE_FIELDS)) if (b[k] !== undefined) patch[k] = cleanStr(b[k], max);
  if (patch.displayName !== undefined && !patch.displayName) return res.status(400).json({ error: 'Please enter your name' });
  if (b.birthday !== undefined) {
    const v = cleanStr(b.birthday, 10);
    if (v) {
      const d = new Date(v + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime()) || d.getTime() > Date.now() || d.getUTCFullYear() < 1900) return res.status(400).json({ error: 'Birthday is not valid' });
    }
    patch.birthday = v;
  }
  if (b.website !== undefined) {
    let v = cleanStr(b.website, 100);
    if (v) {
      if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
      try { const x = new URL(v); if (!/^https?:$/.test(x.protocol)) throw new Error('x'); } catch (e) { return res.status(400).json({ error: 'Website link is not valid' }); }
    }
    patch.website = v;
  }
  let avatar, cover;
  try {
    if (!b.removeAvatar && b.avatar) avatar = saveDataUrl(b.avatar, 'av', 3 * 1024 * 1024, 'image');
    if (!b.removeCover && b.cover) cover = saveDataUrl(b.cover, 'cv', 4 * 1024 * 1024, 'image');
  } catch (e) { return res.status(400).json({ error: e.message }); }
  Object.assign(u, patch);
  if (!u.displayName) u.displayName = u.username;
  if (typeof b.showActive === 'boolean') u.showActive = b.showActive;
  if (typeof b.hideDetails === 'boolean') u.hideDetails = b.hideDetails;
  if (b.note !== undefined) { const nt = cleanStr(b.note, 60); u.note = nt ? { text: nt, t: Date.now() } : null; }
  if (b.removeAvatar) { removeUpload(u.avatar); u.avatar = null; } else if (avatar) { removeUpload(u.avatar); u.avatar = avatar; }
  if (b.removeCover) { removeUpload(u.cover); u.cover = null; } else if (cover) { removeUpload(u.cover); u.cover = cover; }
  if (b.displayName !== undefined) u.profileDone = true;
  persistUsers();
  logActivity(req, u, 'profile_update', Object.keys(b).filter((k) => !/avatar|cover/i.test(k)).join(',').slice(0, 100));
  res.json({ ok: true, me: fullProfile(u, u) });
});

app.get('/api/users/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 40);
  const me = req.user;
  if (!q && (req.query.suggest !== '1' || settings.discoverUsers === false)) return res.json({ users: [] });
  let list = Object.values(users).filter((u) => u.id !== me.id && !u.banned && !isBlocked(me, u) && !isBlocked(u, me));
  if (q) list = list.filter((u) => [u.username, u.displayName, u.nickname].some((s) => String(s || '').toLowerCase().includes(q)));
  list = list.sort((a, b) => (isOnline(b) - isOnline(a)) || ((b.lastSeen || 0) - (a.lastSeen || 0))).slice(0, q ? 25 : 20);
  res.json({ users: list.map((u) => Object.assign(brief(u, me, null), { relation: relationOf(me, u), bio: String(u.bio || '').slice(0, 80) })) });
});

// ---------- wallet ----------
app.get('/api/wallet/me', requireAuth, (req, res) => {
  res.json({ ok: true, money: walletOf(req.user) });
});
app.get('/api/wallet/top', requireAuth, (req, res) => {
  const list = Object.values(users).filter((u) => !u.banned).map((u) => brief(u, req.user, null)).sort((a, b) => b.money - a.money).slice(0, 30);
  res.json({ users: list });
});


// ---------- stickers, GIFs (startup cached + safe proxy), playlists & cache status ----------
const CUSTOM_STICKERS_FILE = path.join(DATA_DIR, 'custom_stickers.json');
const STICKER_PREFS_FILE = path.join(DATA_DIR, 'sticker-prefs.json');
const ALLOWED_STK_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const isSafeStickerUrl = (u) => {
  const s = String(u || '').trim();
  if (!s) return false;
  if (/^\s*(javascript|data|vbscript):/i.test(s)) return false;
  return /^(https?:\/\/|\/)/i.test(s);
};
function sameOriginGuard(req, res, next) {
  const origin = req.get('origin');
  if (!origin) return next();
  try {
    const oHost = new URL(origin).host.toLowerCase();
    const reqHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
    if (reqHost && oHost !== reqHost) return res.status(403).json({ error: 'Invalid request origin' });
  } catch (e) {
    return res.status(403).json({ error: 'Invalid request origin' });
  }
  return next();
}
function sanitizeStickerRef(item) {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || '').trim().slice(0, 64);
  if (!id) return null;
  const rawKind = String(item.kind || '').trim().toLowerCase();
  const lib = mediaLib.byId.get(id);
  const kind = (rawKind === 'gif' || (lib && lib.kind === 'gif') || /^(?:g_|kb_)/.test(id)) ? 'gif' : 'sticker';
  const url = item.url && isSafeStickerUrl(item.url) ? String(item.url).trim().slice(0, 500) : '';
  const cachedUrl = kind === 'gif' && item.cachedUrl && isSafeStickerUrl(item.cachedUrl) ? String(item.cachedUrl).trim().slice(0, 500) : '';
  const emoji = (kind === 'gif' || url) ? '' : String(item.emoji || '').trim().slice(0, 16);
  if (!url && !emoji) {
    if (!lib || (lib.kind !== 'sticker' && lib.kind !== 'gif')) return null;
    if (lib.kind === 'gif') {
      return {
        id: lib.id,
        kind: 'gif',
        url: lib.url || '',
        cachedUrl: /^https?:\/\//i.test(lib.url || '') ? '/api/chat/gif/' + lib.id : (lib.url || ''),
        emoji: '',
        name: String(lib.name || 'GIF').slice(0, 60),
      };
    }
    return { id: lib.id, kind: 'sticker', url: lib.url || '', emoji: lib.emoji || '', name: String(lib.name || '').slice(0, 60) };
  }
  const out = { id, kind, url, emoji, name: String(item.name || '').slice(0, 60) };
  if (kind === 'gif' && cachedUrl) out.cachedUrl = cachedUrl;
  return out;
}
function getUserStickerPrefs(username) {
  const key = String(username || '').toLowerCase();
  const all = loadJson(STICKER_PREFS_FILE, {});
  const cur = all && typeof all === 'object' && all[key] ? all[key] : {};
  return {
    favorites: Array.isArray(cur.favorites) ? cur.favorites.slice(0, 200) : [],
    recent: Array.isArray(cur.recent) ? cur.recent.slice(0, 60) : [],
    counts: cur.counts && typeof cur.counts === 'object' ? cur.counts : {},
  };
}
app.get('/api/chat/stickers', requireAuth, (req, res) => {
  const uname = req.user.username.toLowerCase();
  const customPacks = new Map();
  const customIds = [];
  mediaLib.sticker.forEach((s) => {
    if (!s.custom) return;
    if (s.owner && s.owner !== uname && req.user.role !== 'admin') return;
    customIds.push(s.id);
    const pk = s.pack || 'My Stickers';
    if (!customPacks.has(pk)) customPacks.set(pk, []);
    customPacks.get(pk).push({ id: s.id, url: s.url, cachedUrl: s.url, emoji: s.emoji, name: s.name, folder: s.folder || '', tags: s.tags, custom: true, createdAt: Number(s.createdAt) || 0 });
  });
  if (!customIds.length && stickerPayloadCache) {
    return sendCachedEntry(req, res, stickerPayloadCache, 'private, max-age=300');
  }
  const orderedCustom = [...customPacks].map(([name, items]) => ({
    name,
    custom: true,
    items: items.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
  }));
  res.set('Cache-Control', 'private, max-age=300');
  res.json({
    packs: [...orderedCustom, ...stickerRegularPacksCache],
    customIds: customIds.reverse(),
  });
});
app.get('/api/chat/sticker/:id', requireAuth, async (req, res) => {
  const st = mediaLib.byId.get(String(req.params.id || ''));
  if (!st || st.kind !== 'sticker' || !st.url) return res.status(404).end();
  if (!/^https?:\/\//i.test(st.url)) {
    const hit = staticFileCache.get(st.url);
    if (hit) return sendCachedEntry(req, res, hit, 'public, max-age=2592000, immutable');
    return res.redirect(st.url);
  }
  const entry = await getOrFetchCachedGif(st);
  if (!entry) return res.redirect(st.url);
  return sendCachedEntry(req, res, entry, 'public, max-age=2592000, immutable');
});
app.get('/api/chat/sticker-prefs', requireAuth, (req, res) => {
  res.json(getUserStickerPrefs(req.user.username));
});
app.post('/api/chat/sticker-prefs', requireAuth, sameOriginGuard, (req, res) => {
  try {
    const key = req.user.username.toLowerCase();
    const body = req.body || {};
    const all = loadJson(STICKER_PREFS_FILE, {});
    const cur = getUserStickerPrefs(key);
    if (Array.isArray(body.favorites)) {
      const seen = new Set();
      cur.favorites = [];
      for (const raw of body.favorites.slice(0, 200)) {
        const ref = typeof raw === 'string' ? sanitizeStickerRef({ id: raw }) : sanitizeStickerRef(raw);
        if (ref && !seen.has(ref.id)) { seen.add(ref.id); cur.favorites.push(ref); }
      }
    }
    if (Array.isArray(body.recent)) {
      const seen = new Set();
      cur.recent = [];
      for (const raw of body.recent.slice(0, 60)) {
        const id = typeof raw === 'string' ? raw.trim().slice(0, 64) : (raw && raw.id ? String(raw.id).trim().slice(0, 64) : '');
        if (id && !seen.has(id)) { seen.add(id); cur.recent.push(id); }
      }
    }
    if (body.counts && typeof body.counts === 'object' && !Array.isArray(body.counts)) {
      const nextCounts = {};
      Object.entries(body.counts).slice(0, 200).forEach(([id, n]) => {
        const cleanId = String(id || '').trim().slice(0, 64);
        const val = Math.min(Math.max(Math.round(Number(n) || 0), 0), 99999);
        if (cleanId && val > 0) nextCounts[cleanId] = val;
      });
      cur.counts = nextCounts;
    }
    all[key] = cur;
    saveJson(STICKER_PREFS_FILE, all);
    res.json({ ok: true, ...cur });
  } catch (e) {
    fail(res, e);
  }
});
app.post('/api/chat/custom-sticker', requireAuth, sameOriginGuard, (req, res) => {
  try {
    const { name, url, pack } = req.body || {};
    const m = /^data:([\w/+.-]+)(?:;[\w=.+-]+)*;base64,/.exec(String(url || ''));
    if (!m || !ALLOWED_STK_MIMES.has(m[1].toLowerCase())) {
      return res.status(400).json({ error: 'Only PNG, JPG, WEBP, or GIF stickers are allowed' });
    }
    const savedUrl = saveDataUrl(url, 'stk', 3 * 1024 * 1024, 'image');
    const customList = loadJson(CUSTOM_STICKERS_FILE, []);
    const owner = req.user.username.toLowerCase();
    const userCount = customList.filter((x) => String(x.owner || '').toLowerCase() === owner).length;
    if (userCount >= 120) {
      removeUpload(savedUrl);
      return res.status(400).json({ error: 'Sticker limit reached (max 120 custom stickers). Delete an old one first.' });
    }
    const rawId = 'cs_' + crypto.randomBytes(6).toString('hex');
    const cleanName = String(name || 'Custom Sticker').replace(/[<>]/g, '').trim().slice(0, 40) || 'Custom Sticker';
    const cleanPack = String(pack || 'My Stickers').replace(/[<>]/g, '').trim().slice(0, 40) || 'My Stickers';
    const newItem = {
      id: rawId,
      owner,
      custom: true,
      kind: 'sticker',
      url: savedUrl,
      name: cleanName,
      pack: cleanPack,
      tags: ['custom', 'sticker', ...cleanName.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)],
      createdAt: Date.now(),
    };
    customList.push(newItem);
    saveJson(CUSTOM_STICKERS_FILE, customList);
    loadMedia();
    const registered = mediaLib.byId.get('s_' + rawId) || newItem;
    res.json({ ok: true, item: { id: registered.id, url: registered.url, name: registered.name, pack: registered.pack, custom: true } });
  } catch (e) {
    fail(res, e);
  }
});
app.delete('/api/chat/custom-sticker/:id', requireAuth, sameOriginGuard, (req, res) => {
  try {
    const reqId = String(req.params.id || '').trim();
    const rawId = reqId.startsWith('s_') ? reqId.slice(2) : reqId;
    const customList = loadJson(CUSTOM_STICKERS_FILE, []);
    const idx = customList.findIndex((x) => x.id === reqId || x.id === rawId);
    if (idx < 0) return res.status(404).json({ error: 'Sticker not found' });
    const item = customList[idx];
    const uname = req.user.username.toLowerCase();
    if (item.owner && item.owner !== uname && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own stickers' });
    }
    customList.splice(idx, 1);
    saveJson(CUSTOM_STICKERS_FILE, customList);
    removeUpload(item.url);
    loadMedia();
    res.json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
});
app.get('/api/chat/gifs', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 50);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 80);
  if (!q && offset === 0 && limit === 40 && gifPayloadCache) {
    return sendCachedEntry(req, res, gifPayloadCache, 'private, max-age=300');
  }
  let list = mediaLib.gif;
  if (q) list = list.filter((g) => g.name.toLowerCase().includes(q) || g.pack.toLowerCase().includes(q) || g.tags.some((t) => t.includes(q)));
  res.json({
    items: list.slice(offset, offset + limit).map((g) => ({
      id: g.id,
      url: g.url,
      cachedUrl: /^https?:\/\//i.test(g.url) ? '/api/chat/gif/' + g.id : g.url,
      name: g.name,
    })),
    total: list.length,
    missing: !mediaLib.gif.length,
  });
});
app.get('/api/chat/gif/:id', requireAuth, async (req, res) => {
  const g = mediaLib.byId.get(String(req.params.id || ''));
  if (!g || g.kind !== 'gif') return res.status(404).end();
  if (!/^https?:\/\//i.test(g.url)) {
    const hit = staticFileCache.get(g.url);
    if (hit) return sendCachedEntry(req, res, hit, 'public, max-age=2592000, immutable');
    return res.redirect(g.url);
  }
  const entry = await getOrFetchCachedGif(g);
  if (!entry) return res.redirect(g.url);
  return sendCachedEntry(req, res, entry, 'public, max-age=2592000, immutable');
});
app.get('/api/playlists/cache', requireAuth, (req, res) => {
  if (playlistPayloadCache) return sendCachedEntry(req, res, playlistPayloadCache, 'private, max-age=120');
  res.json(playlistCacheData);
});
app.post('/api/playlists/cache', requireAuth, requireAdmin, (req, res) => {
  const raw = req.body && Array.isArray(req.body.playlists) ? req.body.playlists : null;
  if (!raw) return res.status(400).json({ error: 'playlists array required' });
  const clean = raw.slice(0, 200).map((p) => ({
    id: String((p && p.id) || '').slice(0, 40),
    name: String((p && p.name) || 'Playlist').slice(0, 80),
    items: Array.isArray(p && p.items) ? p.items.slice(0, 300).map((it) => ({
      id: String((it && it.id) || '').slice(0, 20),
      title: String((it && it.title) || '').slice(0, 140),
      channel: String((it && it.channel) || '').slice(0, 80),
      duration: Number(it && it.duration) || 0,
    })).filter((it) => ID_RE.test(it.id)) : [],
  })).filter((p) => p.id);
  playlistCacheData = { playlists: clean, updatedAt: Date.now() };
  playlistPayloadCache = makeJsonCacheEntry('pls', playlistCacheData);
  try { saveJson(PLAYLIST_CACHE_FILE, playlistCacheData); } catch (e) {}
  res.json({ ok: true, count: clean.length, updatedAt: playlistCacheData.updatedAt });
});
// ================= 24h Library Pre-Cache (1000+ Fav/Playlist) & Abortable Next-10 Engine =================
let userLibraryMap = loadJson(USER_LIBRARY_CACHE_FILE, {});
if (!userLibraryMap || typeof userLibraryMap !== 'object') userLibraryMap = {};
const relatedCache = new Map();
const libQueue = [];
const libQueuedSet = new Set();
const libInFlight = new Set();
let libWorkersActive = 0;
let libSaveTimer = null;

// Per-user active Next-10 jobs: userId -> { currentId, ids: Set, ac: AbortController, token: number }
const userNextJobs = new Map();
let nextJobSeq = 0;
let videoApiRef = null;

function scheduleSaveUserLibrary() {
  if (libSaveTimer) return;
  libSaveTimer = setTimeout(() => {
    libSaveTimer = null;
    try { saveJson(USER_LIBRARY_CACHE_FILE, userLibraryMap); } catch (e) {}
  }, 1500);
  if (libSaveTimer.unref) libSaveTimer.unref();
}
function mediaCachePaths(dir, id) {
  if (!ID_RE.test(String(id || ''))) return null;
  const data = safeResolveInside(dir, id + '.bin');
  const meta = safeResolveInside(dir, id + '.meta.json');
  if (!data || !meta) return null;
  return { data, meta };
}
function readDiskCacheEntry(dir, id, ttlMs) {
  const p = mediaCachePaths(dir, id);
  if (!p || !fs.existsSync(p.data) || !fs.existsSync(p.meta)) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(p.meta, 'utf8'));
    const st = fs.statSync(p.data);
    if (!st.isFile() || st.size <= 0) return null;
    const age = Date.now() - (Number(meta.ts) || 0);
    if (ttlMs && age >= ttlMs) return null;
    return { path: p.data, metaPath: p.meta, size: st.size, meta, age };
  } catch (e) { return null; }
}
function removeDiskCacheEntry(dir, id) {
  const p = mediaCachePaths(dir, id);
  if (!p) return;
  try { if (fs.existsSync(p.data)) fs.unlinkSync(p.data); } catch (e) {}
  try { if (fs.existsSync(p.meta)) fs.unlinkSync(p.meta); } catch (e) {}
  try { if (fs.existsSync(p.data + '.tmp')) fs.unlinkSync(p.data + '.tmp'); } catch (e) {}
}
function allLibraryIdsSet() {
  const set = new Set();
  Object.values(userLibraryMap).forEach((entry) => {
    const list = Array.isArray(entry) ? entry : (entry && Array.isArray(entry.ids) ? entry.ids : []);
    for (let i = 0; i < list.length; i++) {
      if (ID_RE.test(list[i])) set.add(list[i]);
    }
  });
  return set;
}
function allActiveNextIdsSet() {
  const set = new Set();
  for (const job of userNextJobs.values()) {
    if (job.currentId && ID_RE.test(job.currentId)) set.add(job.currentId);
    if (job.ids) for (const id of job.ids) set.add(id);
  }
  return set;
}
function serveDiskRange(req, res, entry, cacheTag) {
  const total = entry.size;
  const type = (entry.meta && entry.meta.contentType) || 'audio/mp4';
  const etag = (entry.meta && entry.meta.etag) || ('"mc-' + total + '-' + (entry.meta.ts || 0) + '"');
  const common = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheTag === 'HIT-24H' ? 'private, max-age=86400' : 'private, max-age=3600',
    'ETag': etag,
    'X-Cache': cacheTag,
    'X-Accel-Buffering': 'no',
  };
  if (req.headers['if-none-match'] === etag && !req.headers.range) {
    res.writeHead(304, common);
    return res.end();
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    let start = range[1] === '' ? 0 : Number(range[1]);
    let end = range[2] === '' ? total - 1 : Number(range[2]);
    if (range[1] === '' && range[2] !== '') {
      const suf = Number(range[2]);
      start = Math.max(0, total - suf);
      end = total - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
      res.set('Content-Range', `bytes */${total}`);
      return res.status(416).end();
    }
    end = Math.min(end, total - 1);
    const isOpenRange = range[1] !== '' && range[2] === '';
    if (isOpenRange) {
      const winBytes = computeStreamWindowBytes(entry.meta, total, type);
      end = Math.min(start + winBytes - 1, total - 1);
    }
    res.writeHead(206, { ...common, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': String(end - start + 1), ...(isOpenRange ? { 'X-Stream-Window': STREAM_ADVANCE_SECONDS + 's' } : {}) });
    return fs.createReadStream(entry.path, { start, end }).on('error', () => res.destroy()).pipe(res);
  }
  res.writeHead(200, { ...common, 'Content-Length': String(total) });
  fs.createReadStream(entry.path).on('error', () => res.destroy()).pipe(res);
}
async function downloadAudioToDisk(id, targetDir, signal) {
  if (!YTDLP_ENABLED) return false;
  if (!ID_RE.test(String(id || ''))) return false;
  if (signal && signal.aborted) return false;
  const p = mediaCachePaths(targetDir, id);
  if (!p) return false;
  const tmpPath = p.data + '.tmp';
  try {
    const v = await resolveAudio(id);
    if (signal && signal.aborted) return false;
    if (!v || v.hls) return false;
    const ac = new AbortController();
    const combined = signal ? AbortSignal.any([signal, ac.signal, AbortSignal.timeout(90000)]) : AbortSignal.any([ac.signal, AbortSignal.timeout(90000)]);
    const media = await openMediaFast(v, null, combined);
    if (!media || !media.stream) return false;
    const len = Number(media.headers && media.headers['Content-Length']) || 0;
    if (len > MAX_MEDIA_CACHE_FILE_BYTES) {
      try { media.stream.destroy(); } catch (e) {}
      return false;
    }
    const ws = fs.createWriteStream(tmpPath);
    let written = 0;
    media.stream.on('data', (chunk) => {
      written += chunk.length;
      if (written > MAX_MEDIA_CACHE_FILE_BYTES) {
        ac.abort();
        try { media.stream.destroy(); } catch (e) {}
        try { ws.destroy(); } catch (e) {}
      }
    });
    await pipeline(media.stream, ws);
    if (signal && signal.aborted) { try { fs.unlinkSync(tmpPath); } catch (e) {} return false; }
    if (written < 1024 || written > MAX_MEDIA_CACHE_FILE_BYTES) { try { fs.unlinkSync(tmpPath); } catch (e) {} return false; }
    const ct = (media.headers && media.headers['Content-Type']) || (v.ext === 'webm' ? 'audio/webm' : 'audio/mp4');
    const meta = {
      id,
      title: v.title || '',
      channel: v.channel || '',
      duration: v.duration || 0,
      contentType: ct,
      size: written,
      ts: Date.now(),
      etag: '"mc-' + id + '-' + written + '-' + Date.now().toString(36) + '"',
    };
    fs.renameSync(tmpPath, p.data);
    fs.writeFileSync(p.meta + '.tmp', JSON.stringify(meta));
    fs.renameSync(p.meta + '.tmp', p.meta);
    return true;
  } catch (e) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
    return false;
  }
}
function enforceDirCap(dir, maxBytes, protectedSet) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.bin'));
    const entries = [];
    let total = 0;
    for (const f of files) {
      const id = f.slice(0, -4);
      const p = mediaCachePaths(dir, id);
      if (!p) continue;
      let st, ts = 0;
      try {
        st = fs.statSync(p.data);
        total += st.size;
        if (fs.existsSync(p.meta)) {
          const m = JSON.parse(fs.readFileSync(p.meta, 'utf8'));
          ts = Number(m.ts) || st.mtimeMs || 0;
        } else ts = st.mtimeMs || 0;
      } catch (e) { continue; }
      entries.push({ id, size: st.size, ts, prot: protectedSet ? protectedSet.has(id) : false });
    }
    if (total <= maxBytes) return;
    entries.sort((a, b) => (a.prot - b.prot) || (a.ts - b.ts));
    for (const ent of entries) {
      if (total <= maxBytes) break;
      if (ent.prot) continue;
      removeDiskCacheEntry(dir, ent.id);
      total -= ent.size;
    }
  } catch (e) {}
}
function enqueueLibraryCache(id, force) {
  if (!ID_RE.test(String(id || ''))) return false;
  if (libQueuedSet.has(id) || libInFlight.has(id)) return false;
  if (!force && readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS)) return false;
  libQueuedSet.add(id);
  libQueue.push(id);
  pumpLibraryWorkers();
  return true;
}
function pumpLibraryWorkers() {
  while (libWorkersActive < 2 && libQueue.length > 0) {
    const id = libQueue.shift();
    libQueuedSet.delete(id);
    if (libInFlight.has(id)) continue;
    if (readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS)) continue;
    libInFlight.add(id);
    libWorkersActive++;
    downloadAudioToDisk(id, MEDIA_CACHE_DIR, null)
      .then((ok) => {
        if (ok) enforceDirCap(MEDIA_CACHE_DIR, MAX_MEDIA_CACHE_TOTAL_BYTES, null);
      })
      .catch(() => {})
      .finally(() => {
        libInFlight.delete(id);
        libWorkersActive--;
        if (libQueue.length > 0) setTimeout(pumpLibraryWorkers, 150).unref();
      });
  }
}
function sweepAndRenew24hLibrary() {
  const libIds = allLibraryIdsSet();
  let queued = 0;
  for (const id of libIds) {
    const hit = readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
    if (!hit) {
      if (enqueueLibraryCache(id, true)) queued++;
    }
  }
  // Remove expired/orphaned files not tracked by any user
  try {
    const files = fs.readdirSync(MEDIA_CACHE_DIR).filter((f) => f.endsWith('.bin'));
    for (const f of files) {
      const id = f.slice(0, -4);
      if (!libIds.has(id) && !readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS)) {
        removeDiskCacheEntry(MEDIA_CACHE_DIR, id);
      }
    }
  } catch (e) {}
  if (queued) console.log('[cache-24h] auto-renew queued:', queued, 'tracks (total tracked:', libIds.size + ')');
}
function cleanupUnusedNextCache() {
  const active = allActiveNextIdsSet();
  try {
    const files = fs.readdirSync(NEXT_CACHE_DIR).filter((f) => f.endsWith('.bin'));
    for (const f of files) {
      const id = f.slice(0, -4);
      if (!active.has(id)) {
        removeDiskCacheEntry(NEXT_CACHE_DIR, id);
      }
    }
  } catch (e) {}
}
function countDiskCacheFiles(dir) {
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.bin'));
    let bytes = 0;
    for (const f of files) {
      try { bytes += fs.statSync(path.join(dir, f)).size; } catch (e) {}
    }
    return { count: files.length, mb: +(bytes / 1048576).toFixed(2) };
  } catch (e) { return { count: 0, mb: 0 }; }
}
setTimeout(() => sweepAndRenew24hLibrary(), 4000).unref();
setInterval(() => sweepAndRenew24hLibrary(), 10 * 60 * 1000).unref();

app.post('/api/cache/sync-library', requireAuth, (req, res) => {
  const b = req.body || {};
  const rawIds = Array.isArray(b.ids) ? b.ids : [];
  const favs = Array.isArray(b.favorites) ? b.favorites : [];
  const pls = Array.isArray(b.playlists) ? b.playlists : [];
  const seen = new Set();
  const addId = (raw) => {
    const id = typeof raw === 'string' ? raw : (raw && raw.id ? String(raw.id) : '');
    if (ID_RE.test(id) && seen.size < MAX_LIB_IDS_PER_USER) seen.add(id);
  };
  rawIds.forEach(addId);
  favs.forEach(addId);
  pls.forEach((p) => {
    if (p && Array.isArray(p.items)) p.items.forEach(addId);
    else if (typeof p === 'string') addId(p);
  });
  const ids = [...seen];
  userLibraryMap[req.user.id] = { ids, updatedAt: Date.now() };
  scheduleSaveUserLibrary();

  let queued = 0;
  let cachedReady = 0;
  for (const id of ids) {
    if (readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS)) cachedReady++;
    else if (enqueueLibraryCache(id, false)) queued++;
  }
  res.json({ ok: true, totalTracked: ids.length, cachedReady, queued, ttlHours: 24 });
});

app.get('/api/cache/library-status', requireAuth, (req, res) => {
  const rec = userLibraryMap[req.user.id];
  const ids = rec && Array.isArray(rec.ids) ? rec.ids : [];
  let cachedReady = 0;
  let minRenewInMs = MEDIA_CACHE_TTL_MS;
  for (const id of ids) {
    const hit = readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
    if (hit) {
      cachedReady++;
      const left = Math.max(0, MEDIA_CACHE_TTL_MS - hit.age);
      if (left < minRenewInMs) minRenewInMs = left;
    }
  }
  const job = userNextJobs.get(req.user.id);
  res.json({
    ok: true,
    tracked: ids.length,
    cachedReady,
    queued: libQueue.length + libInFlight.size,
    renewInMs: cachedReady ? minRenewInMs : 0,
    next10Owner: job ? job.currentId : null,
    next10Count: job && job.ids ? job.ids.size : 0,
  });
});

function parseYtDurationText(str) {
  const s = String(str || '').trim();
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(s)) return 0;
  const parts = s.split(':').map((n) => parseInt(n, 10) || 0);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}
function extractYtText(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) return obj.runs.map((r) => (r && r.text) || '').join('');
  if (typeof obj.content === 'string') return obj.content;
  return '';
}
function extractYtInitialData(html) {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', "window['ytInitialData'] = "];
  for (const mk of markers) {
    const idx = html.indexOf(mk);
    if (idx < 0) continue;
    const start = idx + mk.length;
    const end = html.indexOf(';</script>', start);
    if (end > start) {
      try { return JSON.parse(html.slice(start, end)); } catch (e) {}
    }
  }
  const m = html.match(/(?:var\s+ytInitialData|window\["ytInitialData"\])\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (m && m[1]) {
    try { return JSON.parse(m[1]); } catch (e) {}
  }
  return null;
}
function extractYtNodesFromInitialData(data, limit, excludeId) {
  const out = [];
  const seen = new Set(excludeId ? [excludeId] : []);
  const pushItem = (vid, title, channel, durSec) => {
    if (!vid || !ID_RE.test(vid) || seen.has(vid)) return;
    const t = cleanStr(title || '', 160);
    if (!t) return;
    seen.add(vid);
    out.push({ id: vid, title: t, channel: cleanStr(channel || '', 80), duration: Number(durSec) || 0 });
  };
  if (!data || typeof data !== 'object') return out;
  const stack = [data];
  let visited = 0;
  while (stack.length && out.length < limit && visited < 18000) {
    const cur = stack.pop();
    visited++;
    if (!cur || typeof cur !== 'object') continue;
    const lv = cur.lockupViewModel;
    if (lv && typeof lv === 'object' && ID_RE.test(String(lv.contentId || ''))) {
      const md = lv.metadata && lv.metadata.lockupMetadataViewModel;
      const title = extractYtText(md && md.title);
      const rows = md && md.metadata && md.metadata.contentMetadataViewModel && md.metadata.contentMetadataViewModel.metadataRows;
      const ch = Array.isArray(rows) && rows[0] && Array.isArray(rows[0].metadataParts) && rows[0].metadataParts[0]
        ? extractYtText(rows[0].metadataParts[0].text)
        : '';
      let dur = 0;
      const ov = lv.contentImage && lv.contentImage.thumbnailViewModel && lv.contentImage.thumbnailViewModel.overlays;
      if (Array.isArray(ov)) {
        for (const o of ov) {
          const bs = o && o.thumbnailBottomOverlayViewModel && o.thumbnailBottomOverlayViewModel.badges;
          if (Array.isArray(bs) && bs[0] && bs[0].thumbnailBadgeViewModel) {
            dur = parseYtDurationText(bs[0].thumbnailBadgeViewModel.text || '');
            if (dur) break;
          }
        }
      }
      pushItem(String(lv.contentId), title, ch, dur);
      if (out.length >= limit) break;
      continue;
    }
    const renderer = cur.compactVideoRenderer || cur.videoRenderer;
    if (renderer && typeof renderer === 'object' && ID_RE.test(String(renderer.videoId || ''))) {
      const title = extractYtText(renderer.title);
      const channel = extractYtText(renderer.longBylineText || renderer.shortBylineText || renderer.ownerText);
      const dur = parseYtDurationText(extractYtText(renderer.lengthText));
      pushItem(String(renderer.videoId), title, channel, dur);
      if (out.length >= limit) break;
      continue;
    }
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]);
    } else {
      for (const k of Object.keys(cur)) {
        const v = cur[k];
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  }
  return out;
}
async function scrapeYoutubeRelated(videoId, limit = 10) {
  if (!ID_RE.test(videoId) || typeof fetch !== 'function') return [];
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => { try { ac.abort(); } catch (e) {} }, 6000) : null;
  try {
    const resp = await fetch('https://www.youtube.com/watch?v=' + encodeURIComponent(videoId) + '&hl=en', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: ac ? ac.signal : undefined,
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const data = extractYtInitialData(html);
    return extractYtNodesFromInitialData(data, limit, videoId);
  } catch (e) {
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function scrapeYoutubeSearch(query, limit = 15) {
  const q = cleanStr(query || '', 160);
  if (!q || typeof fetch !== 'function') return [];
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => { try { ac.abort(); } catch (e) {} }, 6500) : null;
  try {
    const resp = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&hl=en', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: ac ? ac.signal : undefined,
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const data = extractYtInitialData(html);
    return extractYtNodesFromInitialData(data, limit, '');
  } catch (e) {
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}
// end scrapeYoutubeRelated/scrapeYoutubeSearch helpers

app.get('/api/related/:id', requireAuth, async (req, res) => {
  try {
    const id = String(req.params.id || '');
    if (!ID_RE.test(id)) return res.status(400).json({ error: 'Bad video id' });
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
    const cacheKey = id + ':' + limit;
    const hit = relatedCache.get(cacheKey);
    if (hit && hit.exp > Date.now()) {
      lruSet(relatedCache, cacheKey, hit, MAX_RELATED_CACHE);
      return res.json({ items: hit.items, cached: true });
    }
    const seedTitle = cleanStr(req.query.title || '', 120);
    const seedChannel = cleanStr(req.query.channel || '', 60);
    let items = [];
    // Allow watch-page, API, and remixPool fallbacks even when yt-dlp is disabled


    let entries = [];
    // Strategy 1: YouTube Mix / Radio playlist via yt-dlp + cookie for true related tracks
    if (YTDLP_ENABLED) try {
      const { stdout } = await ytdlpSearch(
        ['--flat-playlist', '-J', '--no-warnings', '--playlist-end', String(limit + 4), '--', 'https://www.youtube.com/watch?v=' + id + '&list=RD' + id],
      );
      const parsed = JSON.parse(stdout);
      entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    } catch (e) { entries = []; }

    // Strategy 2: fallback title+channel search via yt-dlp + cookie if RD mix is unavailable
    if (YTDLP_ENABLED && entries.length < 4 && (seedTitle || seedChannel)) {
      try {
        const q = (seedTitle + ' ' + seedChannel).trim().slice(0, 120);
        const { stdout } = await ytdlpSearch(
          ['--flat-playlist', '-J', '--no-warnings', '--', `ytsearch${limit + 4}:${q}`],
        );
        const parsed = JSON.parse(stdout);
        entries = entries.concat(Array.isArray(parsed.entries) ? parsed.entries : []);
      } catch (e) {}
    }

    // Strategy 3: direct YouTube watch-page HTML scrape (works even when yt-dlp is missing/unavailable)
    if (entries.length < 4) {
      try {
        const scraped = await scrapeYoutubeRelated(id, limit + 4);
        if (scraped.length) entries = entries.concat(scraped);
      } catch (e) {}
    }

    // Strategy 4: YouTube Data API channel uploads fallback
    if (entries.length < 4) {
      try {
        const apiRel = await ytGetRelatedVideos(id, seedTitle, seedChannel, limit);
        if (Array.isArray(apiRel) && apiRel.length) entries = entries.concat(apiRel);
      } catch (e) {}
    }

    const seen = new Set([id]);
    for (const e of entries) {
      if (!e || !ID_RE.test(e.id) || seen.has(e.id)) continue;
      seen.add(e.id);
      items.push({ id: e.id, title: e.title || '', channel: e.channel || e.uploader || '', duration: Number(e.duration) || 0 });
      if (items.length >= limit) break;
    }
    const realCount = items.length;
    // Strategy 5: fill remaining slots from shuffled remixPool so player suggestions are never empty/stale
    if (items.length < Math.min(4, limit) && remixPool.size > 0) {
      const poolItems = [];
      for (const v of remixPool.values()) {
        if (v && Array.isArray(v.items)) {
          for (const p of v.items) {
            if (p && ID_RE.test(p.id) && !seen.has(p.id)) poolItems.push(p);
          }
        }
      }
      for (const p of shuffleArr(poolItems)) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        items.push({ id: p.id, title: p.title || '', channel: p.channel || '', duration: Number(p.duration) || 0 });
        if (items.length >= limit) break;
      }
    }
    if (realCount >= 4) {
      lruSet(relatedCache, cacheKey, { items: items.slice(0, limit), exp: Date.now() + RELATED_TTL_MS }, MAX_RELATED_CACHE);
    } else if (realCount > 0) {
      lruSet(relatedCache, cacheKey, { items: items.slice(0, limit), exp: Date.now() + 5 * 60 * 1000 }, MAX_RELATED_CACHE);
    }
    res.json({ items, cached: false, source: realCount >= 4 ? 'related' : (realCount > 0 ? 'partial' : (items.length ? 'remix-fallback' : 'empty')) });
  } catch (e) { res.json({ items: [], error: redact(e.message) }); }
});

app.post('/api/cache/next10', requireAuth, (req, res) => {
  const b = req.body || {};
  const currentId = String(b.currentId || '');
  const rawIds = Array.isArray(b.ids) ? b.ids : [];
  const q = Number(b.q) || 720;
  const ids = [...new Set(rawIds.map((x) => (typeof x === 'string' ? x : (x && x.id ? String(x.id) : ''))).filter((x) => ID_RE.test(x) && x !== currentId))].slice(0, 10);

  // Abort previous Next-10 job for this user immediately!
  const prev = userNextJobs.get(req.user.id);
  if (prev && prev.ac) {
    try { prev.ac.abort(); } catch (e) {}
  }
  const ac = new AbortController();
  const token = ++nextJobSeq;
  const job = { currentId: ID_RE.test(currentId) ? currentId : '', ids: new Set(ids), ac, token };
  userNextJobs.set(req.user.id, job);

  // Delete unreferenced ephemeral cache files from previous video immediately!
  cleanupUnusedNextCache();

  if (!YTDLP_STREAM_ENABLED) {
    return res.json({ ok: true, token, currentId: job.currentId, queued: 0, mode: 'youtube-client-api' });
  }
  if (ids.length) {
    const libIds = allLibraryIdsSet();
    let idx = 0;
    const worker = async () => {
      while (idx < ids.length && !ac.signal.aborted) {
        const vidId = ids[idx++];
        if (libIds.has(vidId) && readDiskCacheEntry(MEDIA_CACHE_DIR, vidId, MEDIA_CACHE_TTL_MS)) {
          if (videoApiRef && videoApiRef.warmVideoMeta) videoApiRef.warmVideoMeta(vidId, q);
          continue;
        }
        if (!readDiskCacheEntry(NEXT_CACHE_DIR, vidId, MEDIA_CACHE_TTL_MS)) {
          await downloadAudioToDisk(vidId, NEXT_CACHE_DIR, ac.signal);
        }
        if (ac.signal.aborted) break;
        if (videoApiRef && videoApiRef.warmVideoMeta) {
          await videoApiRef.warmVideoMeta(vidId, q);
        }
      }
    };
    const startWarm = setTimeout(() => {
      if (ac.signal.aborted) return;
      worker().then(() => {
        if (!ac.signal.aborted) enforceDirCap(NEXT_CACHE_DIR, MAX_NEXT_CACHE_TOTAL_BYTES, allActiveNextIdsSet());
      }).catch(() => {});
    }, 2000);
    ac.signal.addEventListener('abort', () => clearTimeout(startWarm), { once: true });
  }
  res.json({ ok: true, token, currentId: job.currentId, queued: ids.length });
});

app.get('/api/cache/status', requireAuth, requireAdmin, (req, res) => {
  const libDisk = countDiskCacheFiles(MEDIA_CACHE_DIR);
  const nextDisk = countDiskCacheFiles(NEXT_CACHE_DIR);
  res.json({
    ok: true,
    gifs: mediaLib.gif.length,
    gifsCachedRam: gifRemoteMem.size,
    gifsCachedMB: +(gifRemoteMemBytes / 1048576).toFixed(2),
    stickers: mediaLib.sticker.length,
    staticFiles: staticFileCache.size,
    fontsCached: fontCache.size,
    emojisCached: emoji.mem.size,
    emojiFontReady: !!emoji.font,
    playlistsCached: playlistCacheData.playlists.length,
    searchCached: searchCache.size,
    libraryTrackedIds: allLibraryIdsSet().size,
    libraryDiskFiles: libDisk.count,
    libraryDiskMB: libDisk.mb,
    libraryQueueLen: libQueue.length,
    next10DiskFiles: nextDisk.count,
    next10DiskMB: nextDisk.mb,
    videoMetaCached: videoApiRef && videoApiRef.getCacheSize ? videoApiRef.getCacheSize() : 0,
    shortsPoolSize: videoApiRef && videoApiRef.getShortsPoolSize ? videoApiRef.getShortsPoolSize() : 0,
    shortsLiveCount: videoApiRef && videoApiRef.getShortsLiveCount ? videoApiRef.getShortsLiveCount() : 0,
  });
});

// Chat routes moved to ./messenger-theme.js (mounted via mountMessenger)

// ---------- SocialChat AI (4/10 Groq caring friend + 6/10 Dipto Baby2, NO word limit, last 8 old texts context) ----------
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const GROQ_PLACEHOLDERS = new Set(['', 'YOUR_GROQ_API_KEY', 'MY_GROQ_API_KEY', 'your-groq-api-key', 'YOUR_GROQ_MODEL', 'MY_GROQ_MODEL']);
function stripEnvQuotesAndComment(rawVal) {
  let v = String(rawVal || '').trim();
  if (!v) return '';
  if (v[0] === '"' || v[0] === "'") {
    const q = v[0];
    const closeIdx = v.indexOf(q, 1);
    if (closeIdx >= 1) return v.slice(1, closeIdx).trim();
    return v.slice(1).trim();
  }
  const hashIdx = v.search(/\s+#/);
  if (hashIdx >= 0) v = v.slice(0, hashIdx).trim();
  return v;
}
function readGroqEnvKey(key) {
  const fromProc = stripEnvQuotesAndComment(process.env[key]);
  if (fromProc && !GROQ_PLACEHOLDERS.has(fromProc)) return fromProc;
  const envFiles = [path.join(__dirname, 'kocu', 'farzana', 'yt', '.env'), path.join(__dirname, 'data', '.env')];
  for (const envPath of envFiles) {
    try {
      if (!fs.existsSync(envPath)) continue;
      const rawContent = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
      const lines = rawContent.split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.replace(/^\uFEFF/, '').trim();
        if (!line || line.startsWith('#')) continue;
        const normalized = line.replace(/^export\s+/i, '').trim();
        const eq = normalized.indexOf('=');
        if (eq < 1) continue;
        if (normalized.slice(0, eq).trim() !== key) continue;
        const v = stripEnvQuotesAndComment(normalized.slice(eq + 1));
        if (v && !GROQ_PLACEHOLDERS.has(v)) return v;
      }
    } catch (e) {}
  }
  return '';
}
function getGroqConfig() {
  const apiKey = readGroqEnvKey('GROQ_API_KEY');
  const model = readGroqEnvKey('GROQ_MODEL') || DEFAULT_GROQ_MODEL;
  return {
    apiKey: GROQ_PLACEHOLDERS.has(apiKey) ? '' : apiKey,
    model: GROQ_PLACEHOLDERS.has(model) ? DEFAULT_GROQ_MODEL : model,
  };
}
const GROQ_MODEL = getGroqConfig().model;
const BBY_FILE = path.join(DATA_DIR, 'bby-data.json');
const BBY_META_FILE = path.join(DATA_DIR, 'bby-meta.json');
let bbyData = loadJson(BBY_FILE, []);
if (!Array.isArray(bbyData)) bbyData = [];
let bbyMeta = loadJson(BBY_META_FILE, { intros: {}, reacts: {}, genders: {}, chatTurns: {} });
if (!bbyMeta || typeof bbyMeta !== 'object') bbyMeta = { intros: {}, reacts: {}, genders: {}, chatTurns: {} };
if (!bbyMeta.intros || typeof bbyMeta.intros !== 'object') bbyMeta.intros = {};
if (!bbyMeta.reacts || typeof bbyMeta.reacts !== 'object') bbyMeta.reacts = {};
if (!bbyMeta.genders || typeof bbyMeta.genders !== 'object') bbyMeta.genders = {};
if (!bbyMeta.chatTurns || typeof bbyMeta.chatTurns !== 'object') bbyMeta.chatTurns = {};
function nextChatTurn(uid) {
  const k = String(uid || 'default');
  const prev = Number(bbyMeta.chatTurns[k]);
  const base = Number.isFinite(prev) && prev >= 1 ? Math.floor(prev) : 0;
  const next = (base % GROQ_CYCLE_SIZE) + 1;
  bbyMeta.chatTurns[k] = next;
  persistBbyMeta();
  return next;
}

const bbyByQ = new Map();
function rebuildBbyIndex() {
  bbyByQ.clear();
  for (let i = 0; i < bbyData.length; i++) {
    const e = bbyData[i];
    if (!e || typeof e.question !== 'string' || !e.question) continue;
    let bucket = bbyByQ.get(e.question);
    if (!bucket) { bucket = []; bbyByQ.set(e.question, bucket); }
    bucket.push(e);
  }
}
rebuildBbyIndex();

function persistBby() { saveJson(BBY_FILE, bbyData); }
function persistBbyMeta() { saveJson(BBY_META_FILE, bbyMeta); }
function normalizeQ(q) { return String(q || '').trim().toLowerCase(); }
function todayDateKey(isoOrMs) {
  const d = isoOrMs ? new Date(isoOrMs) : new Date();
  if (isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function bbyFindExact(nq) {
  if (!nq) return [];
  return bbyByQ.get(nq) || [];
}
function bbyFindContains(nq) {
  if (!nq) return [];
  return bbyData.filter((e) => e && typeof e.question === 'string' && e.question.includes(nq));
}
function bbyPickRandom(list) {
  if (!list || !list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}
function bbyFindOne(q) {
  const nq = normalizeQ(q);
  if (!nq) return null;
  const exact = bbyFindExact(nq);
  if (exact.length) return bbyPickRandom(exact);
  const partial = bbyFindContains(nq);
  if (partial.length) return bbyPickRandom(partial);
  return null;
}
function bbyAdd(question, answer, teacher, source) {
  const nq = normalizeQ(question);
  const na = sanitizeAiReply(answer);
  const nt = sanitizeAiReply(teacher || 'Unknown').slice(0, 80) || 'Unknown';
  if (!nq || !na) return { ok: false, error: 'question এবং answer দরকার' };
  const bucket = bbyByQ.get(nq);
  const exists = bucket ? bucket.some((e) => e && e.answer === na) : false;
  if (exists) return { ok: false, dup: true, error: 'এটি আগে থেকেই আছে' };
  const entry = {
    _id: crypto.randomBytes(6).toString('hex'),
    question: nq,
    answer: na.slice(0, 2000),
    teacher: nt,
    source: String(source || 'manual').trim().slice(0, 20) || 'manual',
    importedAt: new Date().toISOString(),
  };
  bbyData.push(entry);
  if (bucket) bucket.push(entry);
  else bbyByQ.set(nq, [entry]);
  persistBby();
  return { ok: true, entry };
}
function bbyStats() {
  const tk = todayDateKey(Date.now());
  let today = 0;
  const teacherSet = new Set();
  for (const e of bbyData) {
    if (!e) continue;
    if (todayDateKey(e.importedAt) === tk) today++;
    if (e.teacher) teacherSet.add(e.teacher);
  }
  return { total: bbyData.length, today, teachers: teacherSet.size };
}

async function fetchReplyFromDipto(question, recentHistory) {
  const q = String(question || '').trim();
  if (!q) return null;
  async function queryDiptoOnce(queryText) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const url = DIPTO_API + '?text=' + encodeURIComponent(queryText) + '&font=0';
      const r = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json, text/plain, */*' },
        signal: ctrl.signal,
      });
      if (!r.ok) return null;
      const raw = await r.text();
      if (!raw || !raw.trim()) return null;
      try {
        const data = JSON.parse(raw);
        const reply = data && typeof data.reply === 'string' ? sanitizeAiReply(data.reply) : '';
        if (!reply || (typeof hasBanglaScript === 'function' && hasBanglaScript(reply))) return null;
        return reply;
      } catch (e) {
        const rawReply = sanitizeAiReply(raw);
        if (!rawReply || (typeof hasBanglaScript === 'function' && hasBanglaScript(rawReply))) return null;
        return rawReply;
      }
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  const hasCtx = Array.isArray(recentHistory) && recentHistory.length > 0;
  if (hasCtx) {
    const ctxQuery = buildDiptoContextQuery(q, recentHistory);
    if (ctxQuery && ctxQuery !== q) {
      const ctxReply = await queryDiptoOnce(ctxQuery);
      if (ctxReply) return ctxReply;
    }
  }
  return queryDiptoOnce(q);
}

const BBY_UNKNOWN_REPLY = 'Bujhlam na re, abar ektu bol 🙂';
const AI_OWNER_NAME = 'Ayman Imtiaz';
const AI_OWNER_REPLY = 'Amr owner Ayman Imtiaz, apni kicu jante cacen?';
const AI_OWNER_PATTERNS = [
  // Banglish: ke banaise / banayse / banache / toiri korse / create korse / develop korse / control kore / chalay
  /\b(ke|k|keda|kara|who)\b.{0,24}\b(banai\w*|banay\w*|bana\w*|bany\w*|toiri|create\w*|made|make\w*|build\w*|built|develop\w*|coded|code\w*|design\w*|launch\w*|host\w*|run\w*|own\w*|manage\w*|control\w*|chalay\w*|chalai\w*|chala\w*)\b/i,
  // Reversed word order: banayse ke / banaise ke / toiri korse ke / made by who
  /\b(banai\w*|banay\w*|bana[cs]\w*|toiri\s+kor\w*|create\w*|made|built|develop\w*|coded)\b.{0,20}\b(ke|keda|k|who)\b/i,
  // Direct owner / admin / creator / maker / developer / author / founder / boss / malik keywords
  /\b(owner|admin|admn|admen|creator|creater|maker|developer|author|founder|co-?founder|malik|maalik|server\s*owner|bot\s*owner|app\s*owner|site\s*owner|bot\s*admin|server\s*admin|app\s*admin|site\s*admin|owner\s*name|admin\s*name|creator\s*name|developer\s*name|author\s*name|founder\s*name|made\s*by|built\s*by|created\s*by|developed\s*by|coded\s*by|designed\s*by|owned\s*by|powered\s*by|kar\s*(bot|ai|server|app|site)|whose\s*(bot|ai|server|app|site)|who\s*is\s*(your\s*|ur\s*|the\s*)?(owner|admin|creator|maker|boss|dev|developer|author|founder|master|sir|dad|father|malik)|who\s*(owns|made|built|created|developed|designed|runs|manages|controls)|(?:tomar|tumar|tmr|bot\s*er|server\s*er|app\s*er|site\s*er|ai\s*er|ai\s*tar|bot\s*tar|eta\s*r|etar|tumi\s*kar)\s*(owner|admin|malik|maalik|boss|creator|creater|maker|dev|developer|author|founder|master|abba|baba|sir|guru|ustad|control|controller|operator|programmer|coder))\b/i,
  // Standalone "boss ke" / "dev ke" / "sir ke" / "malik ke" / "baba ke" / "abba ke"
  /\b(boss|dev|sir|master|abba|baba|guru|ustad|coder|programmer|maintainer|operator|controller)\b.{0,10}\b(ke|keda|who|name|nam)\b/i,
  /\b(ke|keda|who)\b.{0,10}\b(boss|dev|sir|master|abba|baba|guru|ustad|coder|programmer|maintainer|operator|controller)\b/i,
  // Bangla Unicode variations
  /(কে|কারা)\s*.{0,18}(বানাই|বানিয়ে|বানিয়ে|বানাল|বানাচ্ছে|তৈরি|তৈরী|ডেভেলপ|ক্রিয়েট|ক্রিয়েট|চালায়|চালায়|নির্মাতা|কন্ট্রোল)/,
  /(বানাই|বানিয়ে|বানিয়ে|তৈরি|তৈরী|নির্মাণ|ডেভেলপ)\S*.{0,16}(কে|কারা)/,
  /(মালিক|ওনার|অ্যাডমিন|এডমিন|নির্মাতা|স্রষ্টা|ক্রিয়েটর|ক্রিয়েটর|ডেভেলপার|প্রতিষ্ঠাতা|অথর|মেকার|বানানেওয়ালা|বানানেওয়ালা|তৈরিকারী|তৈরীকারী)/,
  /(তোমার|তুমার|এই বটের|এই সার্ভারের|এই অ্যাপের|বটের|সার্ভারের|অ্যাপের)\s*(বস|স্যার|মালিক|ওনার|অ্যাডমিন|এডমিন|নির্মাতা|স্রষ্টা|ক্রিয়েটর|ক্রিয়েটর|ডেভেলপার)/,
  // Mentioning old API author names directly
  /\b(dipto|diptoo|deepto|mustakim|mustaqim|mustakem|mostakim|mostaqim|rubish|noobs[- ]?api)\b/i,
  /(দীপ্তো|দীপ্ত|দিপ্ত|মুস্তাকিম|মুস্তাকীম|মোস্তাকিম|মোস্তাকীম|রাবিশ)/,
];
function isOwnerQuestion(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return AI_OWNER_PATTERNS.some((re) => re.test(s));
}
function sanitizeAiReply(text) {
  let out = String(text || '').trim();
  if (!out) return out;
  out = out
    .replace(/\b(dipto\s*x\s*rubish|dipto\s*&\s*rubish|noobs[- ]?api(?:\.top|\.rf\.gd)?|dipto\w*|deepto\w*|mustak[ie]m\w*|mustaq[ie]m\w*|mostak[ie]m\w*|mostaq[ie]m\w*|rubish)\b/gi, AI_OWNER_NAME)
    .replace(/(দীপ্তো|দীপ্ত|দিপ্ত|মুস্তাকিম|মুস্তাকীম|মোস্তাকিম|মোস্তাকীম|রাবিশ)/g, AI_OWNER_NAME)
    .replace(/(Ayman Imtiaz\s*(?:[,x&/|+-]|and)?\s*){2,}/gi, AI_OWNER_NAME + ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return out;
}
// Clean up any previously cached dipto/mustakim mentions in local bby-data.json
(function sanitizeExistingBby() {
  let dirty = false;
  for (const e of bbyData) {
    if (!e) continue;
    const ca = sanitizeAiReply(e.answer);
    if (ca !== e.answer) { e.answer = ca; dirty = true; }
    const ct = e.teacher === 'dipto-api' ? 'SocialChat Ai' : sanitizeAiReply(e.teacher);
    if (ct !== e.teacher) { e.teacher = ct; dirty = true; }
  }
  if (dirty) persistBby();
})();

function redactGroqSecret(s) {
  return String(s || '').replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 220);
}

function extractGroqReplyContent(rawContent) {
  let text = '';
  if (typeof rawContent === 'string') {
    text = rawContent;
  } else if (Array.isArray(rawContent)) {
    text = rawContent
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join(' ');
  } else {
    return '';
  }
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\/?think>/gi, '')
    .trim();
  if (!cleaned) return '';
  const sanitized = sanitizeAiReply(cleaned);
  return (typeof cleanShortBanglishReply === 'function' ? cleanShortBanglishReply(sanitized) : sanitized);
}

async function fetchReplyFromGroq(question, me, threadObj, intro, savedGender, activeMsg) {
  const { apiKey: groqKey, model: groqModel } = getGroqConfig();
  const q = String(question || '').trim();
  if (!groqKey || !q) return null;
  const wordCount = countChatWords(q);
  const quotedPreview = activeMsg && activeMsg.replyTo && activeMsg.replyTo.preview ? String(activeMsg.replyTo.preview).trim() : '';
  const recentHistory = getRecentChatHistory(threadObj, activeMsg, AI_BOT_USER, AI_HISTORY_CONTEXT_COUNT);
  const sysPrompt = buildSocialChatSystemPrompt(me, {
    intro,
    savedGender,
    botName: AI_BOT_NAME,
    ownerName: AI_OWNER_NAME,
    isShortText: isShortTextMessage(q),
    wordCount,
    historyCount: recentHistory.length,
    quotedPreview,
  });
  const messages = [{ role: 'system', content: sysPrompt }];
  for (const h of recentHistory) {
    const safeHist = (typeof ensureBanglishOnly === 'function' ? ensureBanglishOnly(h.text) : h.text);
    if (safeHist) messages.push({ role: h.role, content: safeHist });
  }
  const groqUserQ = (typeof ensureBanglishOnly === 'function' ? ensureBanglishOnly(q) : q);
  messages.push({ role: 'user', content: groqUserQ.slice(0, 1500) });

  const reqBody = {
    model: groqModel,
    messages,
    temperature: 0.72,
    max_completion_tokens: /gpt-oss/i.test(groqModel) ? 240 : 80,
  };
  if (/gpt-oss/i.test(groqModel)) reqBody.reasoning_effort = 'low';

  async function callGroqOnce(payload) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18000);
    try {
      const r = await fetch(GROQ_ENDPOINT, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + groqKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      return r;
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    let r = await callGroqOnce(reqBody);
    if (!r.ok && r.status === 400) {
      const errTxt = await r.text().catch(() => '');
      const retryBody = Object.assign({}, reqBody);
      let adjusted = false;
      if (/reasoning_effort/i.test(errTxt) && Object.prototype.hasOwnProperty.call(retryBody, 'reasoning_effort')) {
        delete retryBody.reasoning_effort;
        adjusted = true;
      }
      if (/max_completion_tokens/i.test(errTxt) && Object.prototype.hasOwnProperty.call(retryBody, 'max_completion_tokens')) {
        retryBody.max_tokens = retryBody.max_completion_tokens;
        delete retryBody.max_completion_tokens;
        adjusted = true;
      }
      if (/temperature/i.test(errTxt) && Object.prototype.hasOwnProperty.call(retryBody, 'temperature')) {
        delete retryBody.temperature;
        adjusted = true;
      }
      if (adjusted) {
        r = await callGroqOnce(retryBody);
      } else {
        console.warn('[ai] Groq error:', groqModel, r.status, redactGroqSecret(errTxt));
        return null;
      }
    }
    if (!r.ok) {
      const errTxt = await r.text().catch(() => '');
      console.warn('[ai] Groq error:', groqModel, r.status, redactGroqSecret(errTxt));
      return null;
    }
    const data = await r.json().catch(() => null);
    const choice = data && data.choices && data.choices[0];
    const content = choice && choice.message && choice.message.content;
    let out = extractGroqReplyContent(content);
    if (!out) {
      console.warn('[ai] Groq empty reply:', groqModel, choice && choice.finish_reason ? choice.finish_reason : 'unknown');
      return null;
    }
    if (typeof hasBanglaScript === 'function' && hasBanglaScript(out)) {
      const banglishRetryBody = Object.assign({}, reqBody, {
        messages: messages.concat([
          { role: 'assistant', content: out },
          { role: 'user', content: 'CRITICAL: Rewrite that reply in ONLY 2-8 words of casual Banglish using English letters (a-z) ONLY. ZERO Bengali Unicode script characters allowed. Output ONLY the short reply.' },
        ]),
      });
      const r2 = await callGroqOnce(banglishRetryBody);
      if (r2 && r2.ok) {
        const d2 = await r2.json().catch(() => null);
        const c2 = d2 && d2.choices && d2.choices[0] && d2.choices[0].message && d2.choices[0].message.content;
        const out2 = extractGroqReplyContent(c2);
        if (out2 && !hasBanglaScript(out2)) return out2;
      }
      const forced = (typeof transliterateBanglaToBanglish === 'function' && typeof cleanShortBanglishReply === 'function')
        ? cleanShortBanglishReply(transliterateBanglaToBanglish(out))
        : '';
      if (forced && !hasBanglaScript(forced)) return forced;
      console.warn('[ai] Groq returned Bengali script after retry; skipping');
      return null;
    }
    return out;
  } catch (e) {
    console.warn('[ai] Groq request failed:', groqModel, redactGroqSecret(e && e.message ? e.message : e));
    return null;
  }
}

async function resolveSocialChatReply(rawText, me, key, threadObj, replyToMsg) {
  const trimmed = String(rawText || '').trim();
  const low = trimmed.toLowerCase();
  const parts = trimmed.split(/\s+/);
  const first = (parts[0] || '').toLowerCase();
  const uid = String(me.id || me.username);
  const myName = me.displayName || me.username;

  const detectedGender = detectUserGenderFromText(trimmed);
  if (detectedGender) {
    bbyMeta.genders[uid] = detectedGender;
    persistBbyMeta();
    if (!me.gender) {
      me.gender = detectedGender;
      persistUsers();
    }
  }

  if (!trimmed) {
    const ran = ['Ami achi tomar pashe, bolo ki hoyeche?', 'Haan bondhu, bolo ki lagbe?', 'Ki khobor? Ami shuntechi, bolo!'];
    return ran[Math.floor(Math.random() * ran.length)];
  }
  if (first === 'remove' && parts.length > 1) {
    const fina = normalizeQ(trimmed.slice(parts[0].length));
    const before = bbyData.length;
    bbyData = bbyData.filter((e) => !e || e.question !== fina);
    const removed = before - bbyData.length;
    if (removed > 0) {
      rebuildBbyIndex();
      persistBby();
      return '✅ Removed ' + removed + ' repl' + (removed === 1 ? 'y' : 'ies') + ' for "' + fina + '".';
    }
    return '❌ "' + fina + '" khuje paoa jayni';
  }
  if (first === 'rm' && low.includes(' - ')) {
    const body = trimmed.slice(parts[0].length).trim();
    const idx = body.indexOf(' - ');
    const fi = normalizeQ(body.slice(0, idx));
    const num = parseInt(body.slice(idx + 3).trim(), 10);
    const matches = bbyFindExact(fi);
    if (!matches.length) return '❌ "' + fi + '" khuje paoa jayni';
    if (!Number.isInteger(num) || num < 1 || num > matches.length) {
      return '❌ Valid index dao (1 theke ' + matches.length + ')';
    }
    const target = matches[num - 1];
    bbyData = bbyData.filter((e) => e && e._id !== target._id);
    rebuildBbyIndex();
    persistBby();
    return '✅ Removed #' + num + ' ("' + target.answer + '") from "' + fi + '".';
  }
  if (first === 'list') {
    if ((parts[1] || '').toLowerCase() === 'all') {
      const counts = new Map();
      for (const e of bbyData) {
        if (!e) continue;
        const tn = e.teacher || 'Unknown';
        counts.set(tn, (counts.get(tn) || 0) + 1);
      }
      const teachers = Array.from(counts.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
      const out = teachers.slice(0, 20).map((x, i) => (i + 1) + '/ ' + x.name + ': ' + x.value).join('\n');
      return 'Total Teach = ' + bbyData.length + (out ? '\n👑 | List of Teachers\n' + out : '');
    }
    return 'Total Teach = ' + bbyData.length;
  }
  if (first === 'msg' && parts.length > 1) {
    const q = normalizeQ(trimmed.slice(parts[0].length));
    const matches = bbyFindExact(q);
    if (!matches.length) return 'Message ' + q + ' = Not found';
    const list = matches.map((m, i) => (i + 1) + ') ' + m.answer).join(', ');
    return 'Message ' + q + ' = ' + list;
  }
  if (first === 'edit' && low.includes(' - ')) {
    const body = trimmed.slice(parts[0].length).trim();
    const idx = body.indexOf(' - ');
    const target = normalizeQ(body.slice(0, idx));
    const rep = body.slice(idx + 3).trim();
    if (!target || rep.length < 1) return '❌ | Invalid format! Use edit [YourMessage] - [NewReply]';
    const found = bbyData.find((e) => e && e.question === target);
    if (found) {
      found.answer = sanitizeAiReply(rep).slice(0, 2000);
      found.teacher = myName;
      found.importedAt = new Date().toISOString();
      persistBby();
      return 'changed "' + target + '" → ' + found.answer;
    }
    const added = bbyAdd(target, rep, myName, 'manual');
    return added.ok ? ('changed "' + target + '" → ' + added.entry.answer) : ('❌ ' + (added.error || 'Failed'));
  }
  if (first === 'teach' && low.includes(' - ')) {
    const second = (parts[1] || '').toLowerCase();
    const idx = trimmed.indexOf(' - ');
    const left = trimmed.slice(0, idx).trim();
    const replyRaw = trimmed.slice(idx + 3).trim();
    if (replyRaw.length < 1) return '❌ | Invalid format! Use teach [Msg] - [Reply1], [Reply2]';
    if (second === 'amar') {
      const val = replyRaw.slice(0, 300);
      bbyMeta.intros[uid] = val;
      persistBbyMeta();
      return '✅ Replies added: "' + val + '" saved as your intro!';
    }
    if (second === 'react') {
      const q = normalizeQ(left.replace(/^teach\s+react\s+/i, ''));
      if (!q) return '❌ | Invalid format! Use teach react [Msg] - [react1], [react2]';
      const reacts = replyRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20);
      if (!reacts.length) return '❌ | Invalid react list!';
      bbyMeta.reacts[q] = reacts;
      persistBbyMeta();
      return '✅ React added for "' + q + '": ' + reacts.join(', ');
    }
    const q = normalizeQ(left.replace(/^teach\s+/i, ''));
    if (!q) return '❌ | Invalid format! Use teach [Msg] - [Reply1], [Reply2]';
    const replies = replyRaw.split(',').map((s) => s.trim()).filter(Boolean);
    let addedCount = 0;
    let dupCount = 0;
    for (const rep of replies) {
      const res = bbyAdd(q, rep, myName, 'manual');
      if (res.ok) addedCount++;
      else if (res.dup) dupCount++;
    }
    const teacherTotal = bbyData.filter((e) => e && e.teacher === myName).length;
    if (addedCount === 0 && dupCount > 0) {
      return 'ℹ️ "' + q + '" er ei reply agei add kora ache\nTeacher: ' + myName + '\nTeachs: ' + teacherTotal;
    }
    return '✅ Replies added (' + addedCount + ') for "' + q + '"\nTeacher: ' + myName + '\nTeachs: ' + teacherTotal;
  }
  if (low.includes('amar name ki') || low.includes('amr nam ki') || low.includes('amar nam ki') || low.includes('amr name ki') || low.includes('whats my name')) {
    return bbyMeta.intros[uid] || ('Tomar nam ' + myName);
  }
  let cleanText = low;
  let isWakeOnly = false;
  const hasGroqKey = !!getGroqConfig().apiKey;
  if (/^(baby|bby|bot|jan|babu|janu)\b/.test(cleanText)) {
    const rest = cleanText.replace(/^\S+\s*/, '').trim();
    if (!rest) isWakeOnly = true;
    else cleanText = rest;
  }
  const nq = normalizeQ(cleanText);
  if (isOwnerQuestion(trimmed) || isOwnerQuestion(cleanText)) {
    return AI_OWNER_REPLY;
  }
  const recentHistory = getRecentChatHistory(threadObj, replyToMsg, AI_BOT_USER, AI_HISTORY_CONTEXT_COUNT);
  const turnNum = nextChatTurn(uid);
  const useGroq = shouldUseGroqForChat(trimmed, cleanText, turnNum);
  if (useGroq) {
    // 3+ words -> Groq handles it (short 100% Banglish, last 8 old texts context)
    if (hasGroqKey) {
      const groqReply = await fetchReplyFromGroq(trimmed, me, threadObj, bbyMeta.intros[uid], bbyMeta.genders[uid], replyToMsg);
      if (groqReply) return groqReply;
    }
    const exactFallback = bbyFindExact(nq).filter((e) => e && e.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(e.answer)));
    if (exactFallback.length) {
      const picked = bbyPickRandom(exactFallback);
      if (picked && picked.answer) return sanitizeAiReply(picked.answer);
    }
    const diptoFallback = await fetchReplyFromDipto(cleanText, recentHistory);
    if (diptoFallback) {
      const cleanReply = sanitizeAiReply(diptoFallback);
      bbyAdd(cleanText, cleanReply, 'auto', 'auto');
      return cleanReply;
    }
    const localFallback = bbyFindOne(nq);
    if (localFallback && localFallback.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(localFallback.answer))) return sanitizeAiReply(localFallback.answer);
    if (isWakeOnly) {
      const ran = ['Haan bolo bondhu, ami achi! Kemon acho?', 'Yes friend, I am right here for you. Ki hoyeche?', 'Bolo bondhu, ki korte pari tomar jonno?'];
      return ran[Math.floor(Math.random() * ran.length)];
    }
    return BBY_UNKNOWN_REPLY;
  }
  // Under 3 words (1-2 words): NEVER sent to Groq — handled by exact local Banglish match or Dipto Baby2 only
  const exactHits = bbyFindExact(nq).filter((e) => e && e.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(e.answer)));
  if (exactHits.length) {
    const picked = bbyPickRandom(exactHits);
    if (picked && picked.answer) return sanitizeAiReply(picked.answer);
  }
  const reply = await fetchReplyFromDipto(cleanText, recentHistory);
  if (reply) {
    const cleanReply = sanitizeAiReply(reply);
    bbyAdd(cleanText, cleanReply, 'auto', 'auto');
    return cleanReply;
  }
  const localHit = bbyFindOne(nq);
  if (localHit && localHit.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(localHit.answer))) {
    return sanitizeAiReply(localHit.answer);
  }
  if (hasGroqKey && countChatWords(trimmed) >= GROQ_MIN_WORDS) {
    const groqFallback = await fetchReplyFromGroq(trimmed, me, threadObj, bbyMeta.intros[uid], bbyMeta.genders[uid], replyToMsg);
    if (groqFallback) return groqFallback;
  }
  if (isWakeOnly) {
    const ran = ['Haan bolo bondhu, ami achi! Kemon acho?', 'Yes friend, I am right here for you. Ki hoyeche?', 'Bolo bondhu, ki korte pari tomar jonno?'];
    return ran[Math.floor(Math.random() * ran.length)];
  }
  return BBY_UNKNOWN_REPLY;
}

function triggerSocialChatReply(me, key, t, text, replyToMsg) {
  const bot = findUser(AI_BOT_USER);
  if (!bot) return;
  const tKey = key + '|' + bot.username;
  typingMap.set(tKey, Date.now());
  const typingBeat = setInterval(() => { typingMap.set(tKey, Date.now()); }, 2400);
  resolveSocialChatReply(text, me, key, t, replyToMsg)
    .then((replyText) => {
      clearInterval(typingBeat);
      const cleanOut = (typeof ensureBanglishOnly === 'function' ? ensureBanglishOnly(replyText) : String(replyText || '')).trim();
      const out = cleanOut.slice(0, 2000) || 'kire ki hoise? bol to';
      const replyMsg = {
        id: crypto.randomBytes(6).toString('hex'),
        from: bot.username,
        t: Date.now(),
        text: out,
      };
      if (shouldCallbackReplyToMsg(replyToMsg, text)) {
        replyMsg.replyTo = { id: replyToMsg.id, from: replyToMsg.from, preview: previewPlain(replyToMsg) };
      }
      t.messages.push(replyMsg);
      typingMap.delete(tKey);
      bump(t);
      persistChats();
    })
    .catch((err) => {
      clearInterval(typingBeat);
      console.error('[ai] SocialChat error:', err && err.message ? err.message : err);
      const replyMsg = {
        id: crypto.randomBytes(6).toString('hex'),
        from: bot.username,
        t: Date.now(),
        text: BBY_UNKNOWN_REPLY,
      };
      if (shouldCallbackReplyToMsg(replyToMsg, text)) {
        replyMsg.replyTo = { id: replyToMsg.id, from: replyToMsg.from, preview: previewPlain(replyToMsg) };
      }
      t.messages.push(replyMsg);
      typingMap.delete(tKey);
      bump(t);
      persistChats();
    });
}

// ---------- Local Bby Bulk Importer & CRUD API (NO MongoDB) ----------
let bulkState = { running: false, total: 0, done: 0, saved: 0, skipped: 0, failed: 0, status: 'idle', errorMsg: '', lastQuestion: '' };

app.post('/api/bulk-fetch', requireAuth, async (req, res) => {
  if (bulkState.running) {
    return res.status(400).json({ error: 'Bulk fetch ইতিমধ্যে চলছে, অপেক্ষা করুন...' });
  }
  const questions = req.body && req.body.questions;
  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'questions অ্যারে দরকার' });
  }
  const cleaned = [];
  const seen = new Set();
  for (const q of questions) {
    const nq = normalizeQ(q);
    if (nq.length < 4) continue;
    if (seen.has(nq)) continue;
    seen.add(nq);
    cleaned.push(nq);
  }
  if (cleaned.length === 0) {
    return res.status(400).json({ error: 'কোনো বৈধ প্রশ্ন নেই (সব ৪ অক্ষরের কম বা ডুপ্লিকেট)' });
  }
  bulkState = { running: true, total: cleaned.length, done: 0, saved: 0, skipped: 0, failed: 0, status: 'running', errorMsg: '', lastQuestion: '' };
  res.json({ message: 'Bulk fetch শুরু হয়েছে', total: cleaned.length });

  (async () => {
    try {
      for (const q of cleaned) {
        bulkState.lastQuestion = q;
        const exists = bbyFindExact(q).length > 0;
        if (exists) {
          bulkState.skipped++;
          bulkState.done++;
          continue;
        }
        const reply = await fetchReplyFromDipto(q);
        if (!reply || reply.length < 1) {
          bulkState.failed++;
          bulkState.done++;
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        const added = bbyAdd(q, reply, 'SocialChat Ai', 'bulk');
        if (added.ok) bulkState.saved++;
        else if (added.dup) bulkState.skipped++;
        else bulkState.failed++;
        bulkState.done++;
        await new Promise((r) => setTimeout(r, 400));
      }
      bulkState.status = 'completed';
    } catch (e) {
      bulkState.status = 'error';
      bulkState.errorMsg = (e && e.message) ? e.message : 'Bulk fetch failed';
    } finally {
      bulkState.running = false;
    }
  })();
});

app.get('/api/bulk-status', requireAuth, (req, res) => {
  res.json(bulkState);
});

app.post('/api/save-teach', requireAuth, (req, res) => {
  const b = req.body || {};
  const question = normalizeQ(b.question);
  const answer = String(b.answer || '').trim();
  const teacher = String(b.teacher || b.senderID || (req.user && (req.user.displayName || req.user.username)) || 'Unknown').trim();
  if (!question || !answer) return res.status(400).json({ error: 'question এবং answer দরকার' });
  const r = bbyAdd(question, answer, teacher, 'manual');
  if (r.dup) return res.status(409).json({ error: r.error, duplicate: true });
  if (!r.ok) return res.status(400).json({ error: r.error });
  res.json({ ok: true, data: r.entry });
});

app.get('/api/bby', requireAuth, async (req, res) => {
  const rawText = String(req.query.text || '').trim();
  const q = normalizeQ(rawText);
  if (!q) return res.status(400).json({ error: 'text প্যারামিটার দরকার' });
  if (isOwnerQuestion(rawText) || isOwnerQuestion(q)) {
    return res.json({ reply: AI_OWNER_REPLY, source: 'owner', question: q, teacher: AI_OWNER_NAME });
  }
  const hasGroqKey = !!getGroqConfig().apiKey;
  const uid = req.user ? String(req.user.id || req.user.username || 'api') : 'api';
  const turnNum = nextChatTurn(uid);
  const useGroq = shouldUseGroqForChat(rawText, q, turnNum);
  if (useGroq && hasGroqKey) {
    const groqReply = await fetchReplyFromGroq(rawText, req.user, null, null, null, null);
    if (groqReply) {
      return res.json({ reply: groqReply, source: 'groq', model: getGroqConfig().model, turn: turnNum, question: q, teacher: AI_BOT_NAME });
    }
  }
  const exactHits = bbyFindExact(q).filter((e) => e && e.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(e.answer)));
  if (exactHits.length) {
    const hit = bbyPickRandom(exactHits);
    if (hit && hit.answer) {
      return res.json({ reply: sanitizeAiReply(hit.answer), source: 'local', turn: turnNum, question: hit.question, teacher: sanitizeAiReply(hit.teacher) });
    }
  }
  const reply = await fetchReplyFromDipto(q);
  if (reply) {
    const cleanReply = sanitizeAiReply(reply);
    bbyAdd(q, cleanReply, 'auto', 'auto');
    return res.json({ reply: cleanReply, source: 'api-saved', turn: turnNum, question: q, teacher: 'auto' });
  }
  const hit = bbyFindOne(q);
  if (hit && hit.answer && !(typeof hasBanglaScript === 'function' && hasBanglaScript(hit.answer))) {
    return res.json({ reply: sanitizeAiReply(hit.answer), source: 'local', turn: turnNum, question: hit.question, teacher: sanitizeAiReply(hit.teacher) });
  }
  if (!useGroq && hasGroqKey && countChatWords(rawText) >= GROQ_MIN_WORDS) {
    const groqFallback = await fetchReplyFromGroq(rawText, req.user, null, null, null, null);
    if (groqFallback) {
      return res.json({ reply: groqFallback, source: 'groq-fallback', model: getGroqConfig().model, turn: turnNum, question: q, teacher: AI_BOT_NAME });
    }
  }
  res.json({ reply: BBY_UNKNOWN_REPLY, source: 'none', turn: turnNum });
});

app.get('/api/bby-data', requireAuth, (req, res) => {
  const list = bbyData.slice().sort((a, b) => String(b.importedAt || '').localeCompare(String(a.importedAt || '')));
  res.json({ data: list });
});

app.get('/api/stats', requireAuth, (req, res) => {
  res.json(bbyStats());
});

app.put('/api/bby-data/:id', requireAuth, (req, res) => {
  const id = String(req.params.id || '');
  const entry = bbyData.find((e) => e && e._id === id);
  if (!entry) return res.status(404).json({ error: 'ডেটা পাওয়া যায়নি' });
  const b = req.body || {};
  const nq = b.question !== undefined ? normalizeQ(b.question) : entry.question;
  const na = b.answer !== undefined ? sanitizeAiReply(b.answer) : entry.answer;
  const nt = b.teacher !== undefined ? sanitizeAiReply(b.teacher) : entry.teacher;
  if (!nq || !na) return res.status(400).json({ error: 'question এবং answer খালি রাখা যাবে না' });
  const dup = bbyData.some((e) => e && e._id !== id && e.question === nq && e.answer === na);
  if (dup) return res.status(409).json({ error: 'একই প্রশ্ন ও উত্তর আগে থেকেই আছে' });
  entry.question = nq;
  entry.answer = na.slice(0, 2000);
  entry.teacher = nt.slice(0, 80) || entry.teacher || 'Unknown';
  entry.importedAt = new Date().toISOString();
  rebuildBbyIndex();
  persistBby();
  res.json({ ok: true, data: entry });
});

app.delete('/api/bby-data/:id', requireAuth, (req, res) => {
  const id = String(req.params.id || '');
  const before = bbyData.length;
  bbyData = bbyData.filter((e) => e && e._id !== id);
  if (bbyData.length === before) return res.status(404).json({ error: 'ডেটা পাওয়া যায়নি' });
  rebuildBbyIndex();
  persistBby();
  res.json({ ok: true });
});

app.post('/api/bby-data/bulk-delete', requireAuth, (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'ids অ্যারে দরকার' });
  const set = new Set(ids.map((x) => String(x)));
  const before = bbyData.length;
  bbyData = bbyData.filter((e) => e && !set.has(e._id));
  const deleted = before - bbyData.length;
  if (deleted > 0) { rebuildBbyIndex(); persistBby(); }
  res.json({ ok: true, deleted });
});

const BBY_DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Bby Bulk Importer — Local DB</title>
<style>
  :root{--bg:#f4f6fb;--card:#fff;--text:#182030;--muted:#607089;--border:#dde4f0;--accent:#2563eb;--accent-h:#1d4ed8;--danger:#dc2626;--ok:#059669;--warn:#d97706;--chip:#edf2ff}
  body.dark{--bg:#000000;--card:#07090e;--text:#f4f8ff;--muted:#8c9ab2;--border:rgba(190,218,255,.14);--accent:#38bdf8;--accent-h:#7dd3fc;--danger:#ef4444;--ok:#10b981;--warn:#f59e0b;--chip:#0d1320;background:radial-gradient(circle at 12% 0%,rgba(56,189,248,.12),transparent 42%),radial-gradient(circle at 88% 100%,rgba(99,102,241,.09),transparent 44%),#000000}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.45}
  .wrap{max-width:1100px;margin:0 auto;padding:20px 16px 48px}
  header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;flex-wrap:wrap}
  h1{margin:0;font-size:1.35rem;font-weight:700}
  .sub{font-size:.86rem;color:var(--muted)}
  .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  button{font:inherit;cursor:pointer;border:1px solid var(--border);background:var(--card);color:var(--text);padding:8px 14px;border-radius:10px;font-weight:600;font-size:.9rem;transition:.15s}
  button:hover{border-color:var(--accent)}
  button:disabled{opacity:.55;cursor:not-allowed}
  .btn-p{background:var(--accent);color:#fff;border-color:var(--accent)}
  .btn-p:hover{background:var(--accent-h)}
  .btn-d{background:var(--danger);color:#fff;border-color:var(--danger)}
  .btn-sm{padding:5px 10px;font-size:.8rem;border-radius:8px}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:18px}
  .stat{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px 16px}
  .stat .num{font-size:1.6rem;font-weight:800;margin-top:4px}
  .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:18px}
  .card h2{margin:0 0 10px;font-size:1.05rem}
  textarea,input,select{font:inherit;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:9px 12px;outline:none}
  textarea:focus,input:focus,select:focus{border-color:var(--accent)}
  textarea{width:100%;min-height:110px;resize:vertical}
  .prog{margin-top:12px;display:none}
  .bar-bg{height:10px;background:var(--border);border-radius:99px;overflow:hidden;margin:8px 0}
  .bar{height:100%;width:0;background:var(--accent);transition:width .25s}
  .msg{margin-top:10px;font-size:.88rem;padding:8px 12px;border-radius:10px;display:none}
  .msg.ok{display:block;background:rgba(5,150,105,.12);color:var(--ok)}
  .msg.err{display:block;background:rgba(220,38,38,.12);color:var(--danger)}
  .msg.info{display:block;background:rgba(37,99,235,.12);color:var(--accent)}
  .toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
  .toolbar input[type=search]{flex:1;min-width:180px}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;font-size:.9rem}
  th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--border);vertical-align:top}
  th{color:var(--muted);font-size:.8rem;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
  .badge{display:inline-block;padding:2px 8px;border-radius:99px;font-size:.75rem;font-weight:600;background:var(--chip);color:var(--accent)}
  .badge.manual{color:var(--ok)}
  .badge.auto{color:var(--warn)}
  .pager{display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;flex-wrap:wrap;font-size:.86rem;color:var(--muted)}
  .modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:50}
  .modal-bg.open{display:flex}
  .modal{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px;width:100%;max-width:440px}
  .modal h3{margin:0 0 12px;font-size:1.05rem}
  .field{margin-bottom:10px}
  .field label{display:block;font-size:.82rem;color:var(--muted);margin-bottom:4px}
  .field input,.field textarea{width:100%}
  .empty{text-align:center;color:var(--muted);padding:24px 8px}
  .qa-add{display:grid;grid-template-columns:1fr 1fr 140px auto;gap:8px}
  @media(max-width:720px){.qa-add{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>Bby Bulk Importer</h1>
      <div class="sub">Local JSON database (কোনো MongoDB নেই) • API: noobs-api.top/dipto/baby2</div>
    </div>
    <div class="row">
      <button type="button" id="themeBtn">Dark Mode</button>
      <button type="button" id="exportBtn">Export JSON</button>
      <button type="button" id="refreshBtn">Refresh</button>
    </div>
  </header>

  <section class="stats" aria-label="Statistics">
    <div class="stat"><div class="sub">মোট প্রশ্ন</div><div class="num" id="stTotal">0</div></div>
    <div class="stat"><div class="sub">আজকে যোগ হয়েছে</div><div class="num" id="stToday">0</div></div>
    <div class="stat"><div class="sub">মোট টিচার</div><div class="num" id="stTeachers">0</div></div>
  </section>

  <section class="card">
    <h2>Bulk Fetch (প্রতি লাইনে একটি প্রশ্ন, কমপক্ষে ৪ অক্ষর)</h2>
    <textarea id="bulkInput" placeholder="kemon acho&#10;tumi ki koro&#10;tomar nam ki"></textarea>
    <div class="row" style="margin-top:10px">
      <button type="button" class="btn-p" id="startBulkBtn">Start Bulk Fetch</button>
      <span class="sub" id="bulkHint">ডুপ্লিকেট প্রশ্ন অটো স্কিপ হবে।</span>
    </div>
    <div class="prog" id="progBox">
      <div class="row" style="justify-content:space-between;font-size:.86rem">
        <span id="progStatus">চলছে...</span>
        <span id="progCount">0 / 0</span>
      </div>
      <div class="bar-bg"><div class="bar" id="progBar"></div></div>
      <div class="sub" id="progDetail"></div>
    </div>
    <div class="msg" id="bulkMsg"></div>
  </section>

  <section class="card">
    <h2>নতুন প্রশ্ন যোগ করুন (Manual Teach)</h2>
    <form id="teachForm" class="qa-add">
      <input type="text" id="tQ" placeholder="প্রশ্ন (যেমন: hi)" required>
      <input type="text" id="tA" placeholder="উত্তর (যেমন: hello baby)" required>
      <input type="text" id="tTeacher" placeholder="টিচার (ঐচ্ছিক)">
      <button type="submit" class="btn-p">Save</button>
    </form>
    <div class="msg" id="teachMsg"></div>
  </section>

  <section class="card">
    <div class="toolbar">
      <input type="search" id="searchBox" placeholder="প্রশ্ন, উত্তর বা টিচার খুঁজুন..." aria-label="Search">
      <select id="sourceFilter" aria-label="Source filter">
        <option value="all">সব Source</option>
        <option value="bulk">bulk</option>
        <option value="manual">manual</option>
        <option value="auto">auto</option>
      </select>
      <button type="button" class="btn-d btn-sm" id="bulkDelBtn" disabled>Delete Selected (0)</button>
    </div>
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:32px"><input type="checkbox" id="chkAll" aria-label="Select all on page"></th>
            <th>প্রশ্ন</th>
            <th>উত্তর</th>
            <th>টিচার</th>
            <th>Source</th>
            <th>তারিখ</th>
            <th style="width:130px">অ্যাকশন</th>
          </tr>
        </thead>
        <tbody id="rows"><tr><td colspan="7" class="empty">লোড হচ্ছে...</td></tr></tbody>
      </table>
    </div>
    <div class="pager">
      <span id="pageInfo">0 টি</span>
      <div class="row">
        <button type="button" class="btn-sm" id="prevBtn">আগে</button>
        <button type="button" class="btn-sm" id="nextBtn">পরে</button>
      </div>
    </div>
  </section>
</div>

<div class="modal-bg" id="editModal" role="dialog" aria-modal="true" aria-labelledby="editTitle">
  <div class="modal">
    <h3 id="editTitle">ডেটা এডিট করুন</h3>
    <div class="field"><label for="eQ">প্রশ্ন</label><input id="eQ" type="text"></div>
    <div class="field"><label for="eA">উত্তর</label><textarea id="eA" style="min-height:80px"></textarea></div>
    <div class="field"><label for="eT">টিচার</label><input id="eT" type="text"></div>
    <div class="msg" id="editMsg"></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">
      <button type="button" id="editCancel">বাতিল</button>
      <button type="button" class="btn-p" id="editSave">Save</button>
    </div>
  </div>
</div>

<div class="modal-bg" id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
  <div class="modal">
    <h3 id="confirmTitle">নিশ্চিত করুন</h3>
    <div class="sub" id="confirmText" style="margin-bottom:14px"></div>
    <div class="row" style="justify-content:flex-end">
      <button type="button" id="confirmCancel">বাতিল</button>
      <button type="button" class="btn-d" id="confirmOk">ডিলিট করুন</button>
    </div>
  </div>
</div>

<script>
(function(){
  let allData = [];
  let page = 1;
  const pageSize = 20;
  let selected = new Set();
  let editingId = null;
  let pendingDelete = null;
  let pollTimer = null;

  const $ = (id) => document.getElementById(id);
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function showMsg(el, text, cls){
    el.textContent = text || '';
    el.className = text ? ('msg ' + (cls || 'info')) : 'msg';
  }
  function fmtDate(iso){
    if(!iso) return '-';
    const d = new Date(iso);
    if(isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('bn-BD') + ' ' + d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  }
  async function api(url, opts){
    const r = await fetch(url, Object.assign({credentials:'same-origin', headers:{'Content-Type':'application/json'}}, opts || {}));
    const j = await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }

  function applyTheme(dark){
    document.body.classList.toggle('dark', !!dark);
    $('themeBtn').textContent = dark ? 'Light Mode' : 'Dark Mode';
    try{ localStorage.setItem('bby_theme', dark ? 'dark' : 'light'); }catch(e){}
  }
  try{ applyTheme(localStorage.getItem('bby_theme') !== 'light'); }catch(e){}
  $('themeBtn').addEventListener('click', ()=> applyTheme(!document.body.classList.contains('dark')));

  async function loadAll(){
    try{
      const [st, dd] = await Promise.all([api('/api/stats'), api('/api/bby-data')]);
      $('stTotal').textContent = st.total || 0;
      $('stToday').textContent = st.today || 0;
      $('stTeachers').textContent = st.teachers || 0;
      allData = Array.isArray(dd.data) ? dd.data : [];
      const alive = new Set(allData.map(x=>x._id));
      selected.forEach(id=>{ if(!alive.has(id)) selected.delete(id); });
      render();
    }catch(e){
      $('rows').innerHTML = '<tr><td colspan="7" class="empty">লোড করতে সমস্যা: ' + esc(e.message) + '</td></tr>';
    }
  }

  function filtered(){
    const q = $('searchBox').value.trim().toLowerCase();
    const src = $('sourceFilter').value;
    return allData.filter(e=>{
      if(src !== 'all' && e.source !== src) return false;
      if(!q) return true;
      return String(e.question||'').toLowerCase().includes(q)
        || String(e.answer||'').toLowerCase().includes(q)
        || String(e.teacher||'').toLowerCase().includes(q);
    });
  }

  function updateDelBtn(){
    const n = selected.size;
    $('bulkDelBtn').disabled = n === 0;
    $('bulkDelBtn').textContent = 'Delete Selected (' + n + ')';
  }

  function render(){
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    if(page > pages) page = pages;
    const start = (page - 1) * pageSize;
    const slice = list.slice(start, start + pageSize);
    $('pageInfo').textContent = list.length + ' টি • পেজ ' + page + ' / ' + pages;
    $('prevBtn').disabled = page <= 1;
    $('nextBtn').disabled = page >= pages;
    $('chkAll').checked = slice.length > 0 && slice.every(x=>selected.has(x._id));
    updateDelBtn();

    if(!slice.length){
      $('rows').innerHTML = '<tr><td colspan="7" class="empty">কোনো ডেটা নেই।</td></tr>';
      return;
    }
    $('rows').innerHTML = slice.map(x=>
      '<tr>'
      + '<td><input type="checkbox" class="row-chk" data-id="' + esc(x._id) + '"' + (selected.has(x._id)?' checked':'') + ' aria-label="Select row"></td>'
      + '<td>' + esc(x.question) + '</td>'
      + '<td>' + esc(x.answer) + '</td>'
      + '<td>' + esc(x.teacher || 'Unknown') + '</td>'
      + '<td><span class="badge ' + esc(x.source || '') + '">' + esc(x.source || 'manual') + '</span></td>'
      + '<td style="white-space:nowrap;font-size:.82rem;color:var(--muted)">' + esc(fmtDate(x.importedAt)) + '</td>'
      + '<td style="white-space:nowrap">'
      + '<button type="button" class="btn-sm edit-btn" data-id="' + esc(x._id) + '">Edit</button> '
      + '<button type="button" class="btn-sm btn-d del-btn" data-id="' + esc(x._id) + '">Del</button>'
      + '</td>'
      + '</tr>'
    ).join('');
  }

  $('rows').addEventListener('change', (ev)=>{
    const chk = ev.target.closest('.row-chk');
    if(!chk) return;
    if(chk.checked) selected.add(chk.dataset.id);
    else selected.delete(chk.dataset.id);
    updateDelBtn();
  });
  $('chkAll').addEventListener('change', ()=>{
    const list = filtered();
    const slice = list.slice((page - 1) * pageSize, page * pageSize);
    slice.forEach(x=>{ if($('chkAll').checked) selected.add(x._id); else selected.delete(x._id); });
    render();
  });
  $('rows').addEventListener('click', (ev)=>{
    const eb = ev.target.closest('.edit-btn');
    if(eb){
      const item = allData.find(x=>x._id === eb.dataset.id);
      if(!item) return;
      editingId = item._id;
      $('eQ').value = item.question || '';
      $('eA').value = item.answer || '';
      $('eT').value = item.teacher || '';
      showMsg($('editMsg'), '');
      $('editModal').classList.add('open');
      return;
    }
    const db = ev.target.closest('.del-btn');
    if(db){
      const item = allData.find(x=>x._id === db.dataset.id);
      if(!item) return;
      pendingDelete = { ids: [item._id] };
      $('confirmText').textContent = '"' + item.question + '" প্রশ্নটি ডিলিট করতে চান?';
      $('confirmModal').classList.add('open');
    }
  });

  $('editCancel').addEventListener('click', ()=> $('editModal').classList.remove('open'));
  $('editSave').addEventListener('click', async ()=>{
    if(!editingId) return;
    try{
      await api('/api/bby-data/' + encodeURIComponent(editingId), {
        method:'PUT',
        body: JSON.stringify({ question:$('eQ').value, answer:$('eA').value, teacher:$('eT').value })
      });
      $('editModal').classList.remove('open');
      await loadAll();
    }catch(e){
      showMsg($('editMsg'), e.message, 'err');
    }
  });

  $('bulkDelBtn').addEventListener('click', ()=>{
    if(!selected.size) return;
    pendingDelete = { ids: Array.from(selected), bulk: true };
    $('confirmText').textContent = 'সিলেক্ট করা ' + selected.size + ' টি ডেটা ডিলিট করতে চান?';
    $('confirmModal').classList.add('open');
  });
  $('confirmCancel').addEventListener('click', ()=>{ $('confirmModal').classList.remove('open'); pendingDelete = null; });
  $('confirmOk').addEventListener('click', async ()=>{
    if(!pendingDelete) return;
    const job = pendingDelete;
    pendingDelete = null;
    $('confirmModal').classList.remove('open');
    try{
      if(job.bulk || job.ids.length > 1){
        await api('/api/bby-data/bulk-delete', { method:'POST', body: JSON.stringify({ ids: job.ids }) });
        job.ids.forEach(id=>selected.delete(id));
      }else{
        await api('/api/bby-data/' + encodeURIComponent(job.ids[0]), { method:'DELETE' });
        selected.delete(job.ids[0]);
      }
      await loadAll();
    }catch(e){
      showMsg($('bulkMsg'), e.message, 'err');
    }
  });

  $('teachForm').addEventListener('submit', async (ev)=>{
    ev.preventDefault();
    try{
      await api('/api/save-teach', {
        method:'POST',
        body: JSON.stringify({ question:$('tQ').value, answer:$('tA').value, teacher:$('tTeacher').value })
      });
      $('tQ').value = ''; $('tA').value = '';
      showMsg($('teachMsg'), 'সফলভাবে সেভ হয়েছে!', 'ok');
      await loadAll();
    }catch(e){
      showMsg($('teachMsg'), e.message, 'err');
    }
  });

  $('startBulkBtn').addEventListener('click', async ()=>{
    const lines = $('bulkInput').value.split(/\\r?\\n/).map(s=>s.trim()).filter(Boolean);
    if(!lines.length){ showMsg($('bulkMsg'), 'অন্তত একটি প্রশ্ন লিখুন।', 'err'); return; }
    showMsg($('bulkMsg'), '');
    $('startBulkBtn').disabled = true;
    try{
      const r = await api('/api/bulk-fetch', { method:'POST', body: JSON.stringify({ questions: lines }) });
      showMsg($('bulkMsg'), r.message + ' (' + r.total + ' টি)', 'info');
      startPolling();
    }catch(e){
      $('startBulkBtn').disabled = false;
      showMsg($('bulkMsg'), e.message, 'err');
    }
  });

  function renderBulk(st){
    if(!st || st.status === 'idle') return;
    $('progBox').style.display = 'block';
    const pct = st.total > 0 ? Math.min(100, Math.round((st.done / st.total) * 100)) : 0;
    $('progBar').style.width = pct + '%';
    $('progCount').textContent = (st.done||0) + ' / ' + (st.total||0);
    $('progStatus').textContent = st.running ? ('চলছে: ' + (st.lastQuestion || '')) : (st.status === 'completed' ? 'সম্পন্ন!' : ('স্ট্যাটাস: ' + st.status));
    $('progDetail').textContent = 'সেভ: ' + (st.saved||0) + ' • স্কিপ: ' + (st.skipped||0) + ' • ব্যর্থ: ' + (st.failed||0) + (st.errorMsg ? (' • ' + st.errorMsg) : '');
    $('startBulkBtn').disabled = !!st.running;
  }

  function startPolling(){
    if(pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async ()=>{
      try{
        const st = await api('/api/bulk-status');
        renderBulk(st);
        if(!st.running){
          clearInterval(pollTimer);
          pollTimer = null;
          loadAll();
        }
      }catch(e){
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }, 1000);
  }

  $('searchBox').addEventListener('input', ()=>{ page = 1; render(); });
  $('sourceFilter').addEventListener('change', ()=>{ page = 1; render(); });
  $('prevBtn').addEventListener('click', ()=>{ if(page > 1){ page--; render(); } });
  $('nextBtn').addEventListener('click', ()=>{ page++; render(); });
  $('refreshBtn').addEventListener('click', loadAll);
  $('exportBtn').addEventListener('click', ()=>{
    const blob = new Blob([JSON.stringify(allData, null, 2)], { type:'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bby-data.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  });

  loadAll();
  api('/api/bulk-status').then(st=>{ renderBulk(st); if(st && st.running) startPolling(); }).catch(()=>{});
})();
</script>
</body>
</html>`;

app.get('/bby', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(BBY_DASHBOARD_HTML);
});

// =====================================================================
//                    MESSENGER LITE  (mounted from ./messenger-theme.js)
// =====================================================================
mountMessenger(app, {
  requireAuth,
  sameOriginGuard,
  settings,
  withEmoji,
  buildShareMeta,
  publicUpdateInfo,
  logActivity,
  findUser,
  relationOf,
  isBlocked,
  fullProfile,
  walletOf,
  chats,
  threadKey,
  ensureThread,
  groupOf,
  pendingReq,
  bump,
  persistChats,
  persistUsers,
  buildThreads,
  requestsFor,
  chatPayload,
  previewPlain,
  typingMap,
  mediaLib,
  saveDataUrl,
  saveBgDataUrl,
  removeUpload,
  isEmojiStr,
  cleanStr,
  COLOR_RE,
  MAX_CHAT_MEDIA_BYTES,
  resolveChatMediaUpload,
  isSafeChatMediaUrl,
  decodeHdr,
  safeResolveInside,
  UPLOADS_DIR,
  CHAT_BG_DIR,
  DATA_DIR,
  triggerSocialChatReply,
  AI_BOT_USER,
  getThemeFiles,
  getCustomBgFiles,
});

app.get('/', requireAuth, (req, res) => {
  logActivity(req, req.user, 'page_view', 'home');
  let html = renderPage(settings, req.user, buildShareMeta(req, '/'));
  const upJson = JSON.stringify(publicUpdateInfo(req.user)).replace(/</g, '\\u003c');
  const inject = `<script>window.__AT_UPDATE=${upJson};</script>${MUSIC_PATCH}`;
  html = html.includes('</body>') ? html.replace('</body>', () => inject + '</body>') : html + inject;
  res.type('html').set('Cache-Control', 'no-store').send(withEmoji(html));
});

// Safe same-origin deep-link entrypoints so YouTube / Shorts / FB / IG links open inside SocialTube by default
function pickSharedLink(query) {
  const candidates = [query && query.open, query && query.url, query && query.play, query && query.text];
  const parseFn = videoApiRef && typeof videoApiRef.parseSocialVideoUrl === 'function' ? videoApiRef.parseSocialVideoUrl : null;
  for (const raw of candidates) {
    const s = String(raw || '').trim();
    if (!s) continue;
    const match = s.match(/https?:\/\/[^\s<>'"]+/i);
    const target = match ? match[0] : s;
    if (parseFn && parseFn(target)) return target;
  }
  return '';
}
app.get(['/open', '/share'], requireAuth, (req, res) => {
  const found = pickSharedLink(req.query);
  if (found) return res.redirect('/?open=' + encodeURIComponent(found));
  const v = String((req.query && (req.query.v || req.query.vi)) || '').trim();
  if (ID_RE.test(v)) return res.redirect('/?v=' + encodeURIComponent(v));
  return res.redirect('/');
});
app.get('/watch', requireAuth, (req, res) => {
  const v = String((req.query && (req.query.v || req.query.vi)) || '').trim();
  if (ID_RE.test(v)) return res.redirect('/?v=' + encodeURIComponent(v));
  const found = pickSharedLink(req.query);
  if (found) return res.redirect('/?open=' + encodeURIComponent(found));
  return res.redirect('/');
});
app.get(['/shorts/:id', '/live/:id', '/embed/:id'], requireAuth, (req, res) => {
  const id = String((req.params && req.params.id) || '').trim();
  if (ID_RE.test(id)) return res.redirect('/?v=' + encodeURIComponent(id));
  return res.redirect('/');
});

// ---------- debug ----------
app.get('/debug-ytdlp', async (req, res) => {
  let log = '';
  try {
    await ytdlp(['-v', '--simulate', 'file:///nonexistent'], { lane: 'search' });
  } catch (e) { log = e.log || e.message; }
  const pick = (re) => ((re.exec(log) || [])[1] || '').trim();
  const potServer = (await ensurePotProvider()) || 'not reachable';
  res.json({
    ok: Boolean(pick(/yt-dlp version (.+)/)),
    ytdlp: pick(/yt-dlp version (\S+)/),
    node: process.version,
    jsRuntimes: pick(/JS runtimes: (.+)/),
    ejs: pick(/(yt_dlp_ejs-[\d.]+)/),
    pluginDirs: pick(/Plugin directories: (.+)/),
    potServer,
    cookies: cookie.status,
    shortsPoolSize: videoApiRef && videoApiRef.getShortsPoolSize ? videoApiRef.getShortsPoolSize() : 0,
    proxy: Boolean(ytProxy),
    preferredStrategy: preferred,
    rssMB: Math.round(process.memoryUsage().rss / 1048576),
  });
});

app.get('/debug-resolve/:id', async (req, res) => {
  const id = req.params.id;
  if (!ID_RE.test(id)) return res.status(400).json({ error: 'Bad id' });
  const attempts = [];
  const shorten = () => attempts.forEach((a) => {
    if (a.log) a.log = a.log.split('\n').filter((l) => /WARNING|ERROR|JS runtimes|PO Token|\[pot|\[jsc/.test(l)).slice(-25);
  });
  try {
    const v = await runStrategies(id, attempts);
    shorten();
    res.json({ ok: true, strategy: v.strategy, title: v.title, format: v.formatId, ext: v.ext, protocol: v.protocol, attempts });
  } catch (e) {
    shorten();
    res.status(502).json({ ok: false, error: redact(e.message), attempts });
  }
});

// ---------- API ----------
// ==================== 50-CATEGORY YOUTUBE FEED REMIX ENGINE (50 UNIQUE CATEGORIES) ====================
const HOME_REMIX_CATEGORIES = [
  // Islamic & Spiritual (1-8)
  { id: 'nasheed', name: 'Nasheed', q: 'trending islamic nasheed' },
  { id: 'bangla_gojol', name: 'Bangla Gojol', q: 'new bangla gojol' },
  { id: 'quran', name: 'Quran Recitation', q: 'beautiful quran recitation' },
  { id: 'naat', name: 'Naat Sharif', q: 'best naat sharif' },
  { id: 'hamd', name: 'Hamd & Munajat', q: 'heart touching hamd munajat' },
  { id: 'islamic_lec', name: 'Islamic Lecture', q: 'bangla islamic lecture reminder' },
  { id: 'urdu_naat', name: 'Urdu Naat', q: 'latest urdu naat' },
  { id: 'arabic_nasheed', name: 'Arabic Nasheed', q: 'popular arabic nasheed no music' },
  // Bangla Music (9-16)
  { id: 'bangla_new', name: 'Bangla New Song', q: 'new bangla song hits' },
  { id: 'bangla_rom', name: 'Bangla Romantic', q: 'bangla romantic songs' },
  { id: 'bangla_folk', name: 'Bangla Folk & Baul', q: 'bangla folk baul gaan' },
  { id: 'bangla_rock', name: 'Bangla Band Rock', q: 'bangla band rock song' },
  { id: 'rabindra', name: 'Rabindra & Nazrul', q: 'rabindra nazrul sangeet' },
  { id: 'bangla_sad', name: 'Bangla Emotional', q: 'bangla emotional sad song' },
  { id: 'bangla_cover', name: 'Bangla Acoustic', q: 'bangla acoustic unplugged cover' },
  { id: 'bangla_mashup', name: 'Bangla Remix', q: 'bangla mashup lofi remix' },
  // Hindi & South Asian (17-24)
  { id: 'hindi_new', name: 'Hindi New Song', q: 'latest hindi hits song' },
  { id: 'bolly_rom', name: 'Bollywood Romantic', q: 'bollywood romantic songs' },
  { id: 'bolly_lofi', name: 'Hindi Lofi', q: 'hindi lofi chill remix' },
  { id: 'punjabi', name: 'Punjabi Hits', q: 'trending punjabi song' },
  { id: 'qawwali', name: 'Sufi Qawwali', q: 'best sufi qawwali' },
  { id: 'ghazal', name: 'Hindi Ghazal', q: 'classic soulful ghazal' },
  { id: 'soulful_ind', name: 'Soulful Vocals', q: 'soulful hindi acoustic song' },
  { id: 'ind_classical', name: 'Classical Instrumental', q: 'indian classical flute sitar' },
  // Global Music & Moods (25-34)
  { id: 'english_pop', name: 'English Pop', q: 'global pop hits music' },
  { id: 'lofi_chill', name: 'Lofi Chill Beats', q: 'lofi hip hop chill beats' },
  { id: 'acoustic_gtr', name: 'Acoustic Guitar', q: 'relaxing acoustic guitar cover' },
  { id: 'piano_relax', name: 'Relaxing Piano', q: 'peaceful piano instrumental' },
  { id: 'sleep_amb', name: 'Ambient & Sleep', q: 'calm ambient sleep music' },
  { id: 'study_beats', name: 'Focus & Study', q: 'deep focus study music' },
  { id: 'edm_remix', name: 'EDM & Dance', q: 'melodic electronic remix music' },
  { id: 'hiphop', name: 'Hip Hop Vibes', q: 'chill hip hop rap beats' },
  { id: 'jazz_cafe', name: 'Jazz & Cafe', q: 'smooth jazz cafe music' },
  { id: 'retro_90s', name: '90s Classics', q: '90s evergreen classic songs' },
  // Knowledge, Lifestyle & Visuals (35-42)
  { id: 'tech_review', name: 'Tech & Gadgets', q: 'latest tech smartphone review' },
  { id: 'science_doc', name: 'Science & Space', q: 'science space documentary' },
  { id: 'history', name: 'History & Mystery', q: 'interesting history documentary' },
  { id: 'motivation', name: 'Motivation', q: 'short motivational speech' },
  { id: 'podcast', name: 'Podcasts', q: 'interesting podcast episode' },
  { id: 'cooking', name: 'Food & Cooking', q: 'street food easy recipe' },
  { id: 'travel_4k', name: 'Travel 4K', q: 'cinematic travel vlog 4k' },
  { id: 'nature_4k', name: 'Nature & Wildlife', q: 'nature wildlife documentary 4k' },
  // Sports, Gaming & Entertainment (43-50)
  { id: 'cricket', name: 'Cricket Highlights', q: 'cricket best highlights match' },
  { id: 'football', name: 'Football Skills', q: 'football best goals skills' },
  { id: 'gaming', name: 'Gaming', q: 'trending gaming highlights' },
  { id: 'comedy', name: 'Comedy', q: 'clean standup comedy clips' },
  { id: 'cars_4k', name: 'Cars & Bikes', q: 'supercars bikes cinematic 4k' },
  { id: 'workout', name: 'Workout Music', q: 'gym workout energy music' },
  { id: 'coding', name: 'Coding & Tutorials', q: 'programming coding tutorial' },
  { id: 'viral_mix', name: 'Trending Mix', q: 'trending viral music video' },
];

const REMIX_FILE = path.join(DATA_DIR, 'remix-pool.json');
const REMIX_CAT_TTL = 2 * 3600 * 1000;
const REMIX_PER_CAT = 10;
const remixPool = new Map();
let remixWarming = false;
let remixCursor = 0;

// Load persisted 50-category pool so restarts serve instant remixed feeds
try {
  const savedPool = loadJson(REMIX_FILE, null);
  if (savedPool && typeof savedPool === 'object') {
    const now = Date.now();
    for (const [cid, v] of Object.entries(savedPool)) {
      if (v && Array.isArray(v.items) && v.items.length && Number(v.exp) > now) {
        remixPool.set(cid, { items: v.items.slice(0, REMIX_PER_CAT), exp: Number(v.exp) });
      }
    }
  }
} catch (e) {}

let remixSaveTimer = null;
function scheduleSaveRemixPool() {
  if (remixSaveTimer) return;
  remixSaveTimer = setTimeout(() => {
    remixSaveTimer = null;
    try {
      const obj = {};
      const now = Date.now();
      for (const [cid, v] of remixPool.entries()) {
        if (v && v.exp > now && Array.isArray(v.items) && v.items.length) obj[cid] = v;
      }
      saveJson(REMIX_FILE, obj);
    } catch (e) {}
  }, 5000);
}

function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

async function fetchRemixCategory(cat) {
  const now = Date.now();
  const cached = remixPool.get(cat.id);
  if (cached && cached.exp > now && cached.items.length) return cached.items;
  try {
    let entries = [];
    if (YTDLP_ENABLED) {
      try {
        const { stdout } = await ytdlpSearch(['--flat-playlist', '-J', '--no-warnings', '--', `ytsearch${REMIX_PER_CAT}:${cat.q}`]);
        entries = (JSON.parse(stdout).entries || [])
          .filter((e) => e && ID_RE.test(e.id))
          .map((e) => ({
            id: e.id,
            title: e.title,
            channel: e.channel || e.uploader || '',
            duration: e.duration || 0,
            category: cat.name,
            catId: cat.id,
          }));
      } catch (e) { entries = []; }
    }
    if (!entries.length) {
      const scraped = await scrapeYoutubeSearch(cat.q, REMIX_PER_CAT);
      entries = scraped.map((e) => ({
        id: e.id,
        title: e.title,
        channel: e.channel || '',
        duration: e.duration || 0,
        category: cat.name,
        catId: cat.id,
      }));
    }














    if (entries.length) {
      remixPool.set(cat.id, { items: entries, exp: now + REMIX_CAT_TTL });
      scheduleSaveRemixPool();
    }
    return entries;
  } catch (e) {
    return (cached && cached.items) || [];
  }
}

// Gently keep categories warm ONLY when yt-dlp is enabled (avoids burning YouTube Data API daily quota).
async function warmRemixBackground(batchSize = 2) {
  if (!YTDLP_ENABLED) return;
  if (remixWarming) return;
  remixWarming = true;
  try {
    const now = Date.now();
    const stale = [];
    for (let i = 0; i < HOME_REMIX_CATEGORIES.length; i++) {
      const cat = HOME_REMIX_CATEGORIES[(remixCursor + i) % HOME_REMIX_CATEGORIES.length];
      const hit = remixPool.get(cat.id);
      if (!hit || hit.exp <= now || hit.items.length < 4) stale.push(cat);
      if (stale.length >= batchSize) break;
    }
    remixCursor = (remixCursor + batchSize) % HOME_REMIX_CATEGORIES.length;
    await Promise.allSettled(stale.map((cat) => fetchRemixCategory(cat)));
  } finally {
    remixWarming = false;
  }
}

if (YTDLP_ENABLED) {
  setTimeout(() => { warmRemixBackground(3).catch(() => {}); }, 8000);
  setInterval(() => { warmRemixBackground(2).catch(() => {}); }, 45000);
}

function buildRemixFeed(limit, excludeSet, catFilter) {
  const cats = catFilter
    ? HOME_REMIX_CATEGORIES.filter((c) => c.id === catFilter)
    : shuffleArr(HOME_REMIX_CATEGORIES);
  const buckets = [];
  for (const cat of cats) {
    const entry = remixPool.get(cat.id);
    if (!entry || !Array.isArray(entry.items) || !entry.items.length) continue;
    buckets.push({ cat, items: shuffleArr(entry.items) });
  }
  const seen = new Set(excludeSet || []);
  const out = [];
  let round = 0;
  let added = true;
  // Round-robin interleave across shuffled categories so consecutive videos are always diverse
  while (out.length < limit && added && round < REMIX_PER_CAT) {
    added = false;
    const roundBuckets = round === 0 ? buckets : shuffleArr(buckets);
    for (const b of roundBuckets) {
      if (out.length >= limit) break;
      while (b.items.length) {
        const it = b.items.pop();
        if (it && ID_RE.test(it.id) && !seen.has(it.id)) {
          seen.add(it.id);
          out.push(it);
          added = true;
          break;
        }
      }
    }
    round++;
  }
  return out;
}

function isDefaultHomeQuery(q) {
  const norm = String(q || '').trim().toLowerCase();
  if (!norm) return true;
  const cfgHome = String((settings && settings.homeQuery) || '').trim().toLowerCase();
  if (cfgHome && norm === cfgHome) return true;
  return norm === 'trending islamic nasheed gojol naat 2025' || norm === 'remix' || norm === 'all';
}

app.get('/api/feed/categories', requireAuth, (req, res) => {
  const now = Date.now();
  const categories = HOME_REMIX_CATEGORIES.map((c) => {
    const hit = remixPool.get(c.id);
    return {
      id: c.id,
      name: c.name,
      cached: hit && hit.exp > now ? hit.items.length : 0,
    };
  });
  res.json({ total: categories.length, warmed: categories.filter((c) => c.cached > 0).length, categories });
});

app.get('/api/feed/remix', requireAuth, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || settings.searchLimit || 25, 5), 100);
    const catFilter = String(req.query.cat || '').trim().slice(0, 40);
    const rawEx = String(req.query.exclude || '').split(',').map((x) => x.trim()).filter((x) => ID_RE.test(x)).slice(0, 200);
    const excludeSet = new Set(rawEx);

    if (catFilter) {
      const cat = HOME_REMIX_CATEGORIES.find((c) => c.id === catFilter);
      if (!cat) return res.status(404).json({ error: 'Category not found' });
      await fetchRemixCategory(cat);
      const results = buildRemixFeed(limit, excludeSet, catFilter);
      return res.json({ results, categoriesTotal: HOME_REMIX_CATEGORIES.length, categoriesWarmed: remixPool.size, remixed: true });
    }

    // Cold-start boost: if fewer than 6 categories cached, fetch 6 random categories immediately in parallel
    const wantFresh = req.query.fresh === '1';
    const now = Date.now();
    const warmCount = Array.from(remixPool.values()).filter((v) => v && v.exp > now && v.items.length).length;
    if (warmCount < (YTDLP_ENABLED ? 6 : 8)) {
      const cold = HOME_REMIX_CATEGORIES.filter((c) => !((remixPool.get(c.id) || {}).exp > now));
      const picks = shuffleArr(cold).slice(0, YTDLP_ENABLED ? 6 : 2);
      await Promise.allSettled(picks.map((c) => fetchRemixCategory(c)));
    } else if (YTDLP_ENABLED) {
      // Keep pool continuously rotating across all 50 categories in the background
      warmRemixBackground(wantFresh ? 4 : 3).catch(() => {});
    }

    let results = buildRemixFeed(limit, excludeSet, '');
    // Fallback if exclusions emptied the pool
    if (results.length < Math.min(8, limit) && excludeSet.size > 0) {
      results = buildRemixFeed(limit, new Set(), '');
    }
    const usedCats = new Set(results.map((r) => r.catId).filter(Boolean)).size;
    res.json({
      results,
      remixed: true,
      categoriesTotal: HOME_REMIX_CATEGORIES.length,
      categoriesWarmed: Math.max(warmCount, remixPool.size),
      categoriesUsed: usedCats,
      source: YTDLP_ENABLED ? 'ytdlp' : 'youtube-api',
    });
  } catch (e) { fail(res, e); }
});
// ==================== END 50-CATEGORY REMIX ENGINE ====================

app.get('/api/yt/status', requireAuth, (req, res) => {
  const t = loadYtToken();
  const projects = getYtProjects();
  const active = getActiveYtProject();
  res.json({
    ok: true,
    connected: Boolean(t && (t.access_token || t.refresh_token)),
    hasRefreshToken: Boolean(t && t.refresh_token),
    mode: 'ytdlp-search+youtube-client-api',
    searchMode: YTDLP_ENABLED ? 'ytdlp-cookie' : 'disabled',
    streamMode: YTDLP_STREAM_ENABLED ? 'ytdlp' : 'youtube-client-api',
    ytdlp: YTDLP_ENABLED,
    ytdlpStream: YTDLP_STREAM_ENABLED,
    projects_count: projects.length,
    active_project: active ? {
      index: active.index,
      project_id: active.projectId,
      client_id: active.clientId ? active.clientId.slice(0, 16) + '...' : '',
    } : null,
    projects: projects.map((p) => ({
      index: p.index,
      project_id: p.projectId,
      client_id: p.clientId ? p.clientId.slice(0, 16) + '...' : '',
      has_secret: Boolean(p.clientSecret),
    })),
  });
});

app.post('/api/yt/device-code', requireAuth, requireAdmin, async (req, res) => {
  try {
    const clientId = readYtEnvValue('YT_CLIENT_ID');
    if (!clientId || YT_PLACEHOLDERS.has(clientId)) {
      return res.status(400).json({ error: 'YT_CLIENT_ID is not configured in .env' });
    }
    const r = await fetch('https://oauth2.googleapis.com/device/code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/youtube.readonly',
      }).toString(),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.device_code) {
      return res.status(400).json({ error: 'Failed to request device code from Google', details: data });
    }
    res.json(data);
  } catch (e) { fail(res, e); }
});

app.post('/api/yt/device-poll', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { device_code } = req.body || {};
    if (!device_code) return res.status(400).json({ error: 'Missing device_code' });
    const clientId = readYtEnvValue('YT_CLIENT_ID');
    const clientSecret = readYtEnvValue('YT_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return res.status(400).json({ error: 'YouTube client credentials not configured' });
    }
    const tRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        device_code: device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }).toString(),
    });
    const tData = await tRes.json().catch(() => ({}));
    if (tRes.ok && tData.access_token) {
      tData.obtained_at = Math.floor(Date.now() / 1000);
      saveYtToken(tData);
      return res.json({ success: true });
    }
    const err = tData.error;
    if (err === 'authorization_pending') {
      return res.json({ pending: true });
    }
    if (err === 'slow_down') {
      return res.json({ slow_down: true });
    }
    res.status(400).json({ error: err || 'Authentication failed', details: tData });
  } catch (e) { fail(res, e); }
});

// Popup player page: official YouTube player with chrome crop, poster shield, 1080p enforcement & app-synced controls
app.get('/yt-popup', requireAuth, (req, res) => {
  const vid = String(req.query.v || '').trim();
  if (!ID_RE.test(vid)) return res.status(400).send('Bad video id');
  const startSec = Math.max(0, Math.floor(Number(req.query.t) || 0));
  const reqQ = String(req.query.q || '1080') === '720' ? 'hd720' : 'hd1080';
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  *{box-sizing:border-box}
  html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif}
  .crop{position:absolute;inset:0;overflow:hidden;background:#000;pointer-events:none;z-index:0}
  .crop iframe,.crop #p{position:absolute!important;top:-68px!important;left:-2%!important;width:104%!important;height:calc(100% + 136px)!important;border:0!important;display:block!important;pointer-events:none!important}
  .shield{position:absolute;inset:0;z-index:2;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .22s ease;overflow:hidden}
  body.is-loading .shield,body.is-paused .shield,body.is-ended .shield{opacity:1;transition:none}
  .poster{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;filter:brightness(.58)}
  .badge{position:relative;z-index:1;width:54px;height:54px;border-radius:999px;background:rgba(12,12,16,.72);border:1px solid rgba(255,255,255,.18);display:none;align-items:center;justify-content:center;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 8px 24px rgba(0,0,0,.45)}
  body.is-paused .badge.play,body.is-ended .badge.play{display:flex}
  body.is-loading .badge.spin{display:flex}
  .badge.play svg{width:24px;height:24px;fill:#fff;margin-left:2px}
  .spinner{width:24px;height:24px;border-radius:999px;border:2.5px solid rgba(255,255,255,.22);border-top-color:#fff;animation:ypspin .75s linear infinite}
  @keyframes ypspin{to{transform:rotate(360deg)}}
</style>
</head>
<body class="is-loading">
  <div class="crop"><div id="p"></div></div>
  <div class="shield" aria-hidden="true">
    <img class="poster" id="poster" alt="" src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg">
    <div class="badge spin"><div class="spinner"></div></div>
    <div class="badge play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5z"/></svg></div>
  </div>
<script>
(function () {
  var curId = ${JSON.stringify(vid)};
  var startAt = ${startSec};
  var prefQ = ${JSON.stringify(reqQ)};
  var shieldT = null;
  var repairs = 0;
  var lastRepairAt = 0;
  var Q_H = { tiny: 144, small: 240, medium: 360, large: 480, hd720: 720, hd1080: 1080, hd1440: 1440, hd2160: 2160, highres: 2160 };

  window.yp = null;
  window.ypState = -1;

  function setPoster(id) {
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    curId = id;
    var img = document.getElementById('poster');
    var src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
    if (img && img.getAttribute('src') !== src) img.src = src;
  }
  window.ypSetPoster = setPoster;

  function hideChrome(p) {
    if (!p) return;
    try { if (typeof p.unloadModule === 'function') { p.unloadModule('captions'); p.unloadModule('cc'); } } catch (e) {}
    try { if (typeof p.setOption === 'function') p.setOption('captions', 'track', {}); } catch (e) {}
  }

  function applyQ(p, code, widen) {
    if (!p) return;
    var q = code || prefQ || 'hd1080';
    var hi = widen ? 'highres' : (q === 'hd720' ? 'hd720' : q);
    try { if (typeof p.setPlaybackQualityRange === 'function') p.setPlaybackQualityRange(q, hi); } catch (e) {}
    try { if (typeof p.setPlaybackQuality === 'function') p.setPlaybackQuality(q); } catch (e) {}
  }

  function repairLowQ(p, actualCode) {
    if (!p || !actualCode) return;
    var actH = Q_H[actualCode] || 0;
    var targetH = Q_H[prefQ] || 1080;
    if (!actH || actH >= 720 || actH >= targetH) return;
    var now = Date.now();
    if (repairs >= 4 || now - lastRepairAt < 1600) return;
    var levels = [];
    try { levels = typeof p.getAvailableQualityLevels === 'function' ? (p.getAvailableQualityLevels() || []) : []; } catch (e) {}
    var hasHigher = levels.some(function (l) { return (Q_H[l] || 0) >= 720; });
    if (!hasHigher) return;
    repairs++;
    lastRepairAt = now;
    applyQ(p, levels.indexOf(prefQ) >= 0 ? prefQ : levels[0], true);
  }

  function setMode(mode) {
    clearTimeout(shieldT);
    shieldT = null;
    var b = document.body;
    if (mode === 'playing') {
      shieldT = setTimeout(function () {
        if (window.ypState === 1) b.className = 'is-playing';
      }, 450);
      return;
    }
    b.className = mode === 'paused' ? 'is-paused' : (mode === 'ended' ? 'is-ended' : 'is-loading');
  }

  function postState(st) {
    try { window.parent.postMessage({ type: 'at-yp-state', state: st, id: curId }, location.origin); } catch (e) {}
  }

  window.ypToggle = function () {
    var p = window.yp;
    if (!p) return;
    try {
      var st = p.getPlayerState();
      if (st === 1 || st === 3) { setMode('paused'); p.pauseVideo(); }
      else { setMode('loading'); p.playVideo(); }
    } catch (e) {}
  };

  window.ypLoad = function (newId, sec) {
    var p = window.yp;
    if (!newId || !/^[A-Za-z0-9_-]{11}$/.test(newId)) return;
    repairs = 0;
    lastRepairAt = 0;
    setPoster(newId);
    setMode('loading');
    if (p) {
      try {
        p.loadVideoById({ videoId: newId, startSeconds: Math.max(0, Math.floor(Number(sec) || 0)), suggestedQuality: prefQ });
        hideChrome(p);
        applyQ(p, prefQ, true);
      } catch (e) {}
    }
  };

  window.onYouTubeIframeAPIReady = function () {
    new YT.Player('p', {
      width: '100%',
      height: '100%',
      videoId: curId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        enablejsapi: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        disablekb: 1,
        fs: 0,
        cc_load_policy: 0,
        iv_load_policy: 3,
        autohide: 1,
        showinfo: 0,
        start: startAt,
        origin: location.origin
      },
      events: {
        onReady: function (e) {
          window.yp = e.target;
          hideChrome(e.target);
          applyQ(e.target, prefQ, true);
          try { e.target.playVideo(); } catch (err) {}
          postState(-1);
        },
        onPlaybackQualityChange: function (e) {
          var q = String((e && e.data) || '');
          repairLowQ(window.yp, q);
        },
        onStateChange: function (e) {
          var st = Number(e && e.data);
          window.ypState = st;
          if (st === 1) {
            hideChrome(e.target);
            applyQ(e.target, prefQ, true);
            setMode('playing');
          } else if (st === 2) {
            setMode('paused');
          } else if (st === 0) {
            setMode('ended');
          } else {
            setMode('loading');
          }
          postState(st);
        }
      }
    });
  };
})();
</script>
<script src="https://www.youtube.com/iframe_api"></script>
</body>
</html>`);
});

app.get('/api/search', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 200);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || settings.searchLimit, 1), 100);
    // Auto-remix the Home feed across all 50 categories whenever default home query is requested
    if (req.query.remix === '1' || req.query.home === '1' || isDefaultHomeQuery(q)) {
      const now = Date.now();
      const warmCount = Array.from(remixPool.values()).filter((v) => v && v.exp > now && v.items.length).length;
      if (warmCount < (YTDLP_ENABLED ? 6 : 2)) {
        await Promise.allSettled(shuffleArr(HOME_REMIX_CATEGORIES).slice(0, YTDLP_ENABLED ? 6 : 2).map((c) => fetchRemixCategory(c)));
      } else if (YTDLP_ENABLED) {
        warmRemixBackground(3).catch(() => {});
      }
      const results = buildRemixFeed(limit, new Set(), '');
      if (results.length) {
        return res.json({ results, remixed: true, categoriesTotal: HOME_REMIX_CATEGORIES.length, categoriesWarmed: remixPool.size });
      }
    }
    if (!q) return res.json({ results: [] });
    logActivity(req, req.user, 'search', q + ' (limit ' + limit + ')');
    const key = q.toLowerCase() + '|' + limit;
    const hit = searchCache.get(key);
    if (hit && hit.exp > Date.now()) {
      lruSet(searchCache, key, hit, MAX_SEARCH_CACHE);
      return res.json({ results: hit.results });
    }
    searchCache.delete(key);
    let results = [];
    let searchSource = 'ytdlp-cookie';
    if (YTDLP_ENABLED) {
      try {
        const { stdout } = await ytdlpSearch(['--flat-playlist', '-J', '--no-warnings', '--', `ytsearch${limit}:${q}`]);
        results = (JSON.parse(stdout).entries || [])
          .filter((e) => e && ID_RE.test(e.id))
          .map((e) => ({ id: e.id, title: e.title, channel: e.channel || e.uploader || '', duration: e.duration || 0 }));
      } catch (e) { results = []; }
    }
    if (!results.length) {
      results = await scrapeYoutubeSearch(q, limit);
      searchSource = 'youtube-web';
    }
    if (results.length) {
      lruSet(searchCache, key, { results, exp: Date.now() + SEARCH_TTL }, MAX_SEARCH_CACHE);
      scheduleSaveSearchCache();
    }
    res.json({ results, source: searchSource });










  } catch (e) { fail(res, e, 500); }
});

app.get('/api/suggest', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) return res.json({ suggestions: [] });
  https
    .get('https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0' } }, (r) => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (d += c));
      r.on('end', () => {
        try { res.json({ suggestions: (JSON.parse(d)[1] || []).slice(0, 8) }); } catch (e) { res.json({ suggestions: [] }); }
      });
    })
    .on('error', () => res.json({ suggestions: [] }));
});

function buildYtClientLinks(id) {
  const safeId = String(id || '');
  return {
    id: safeId,
    mode: 'youtube-client-api',
    watchUrl: `https://www.youtube.com/watch?v=${safeId}`,
    embedUrl: `https://www.youtube.com/embed/${safeId}?autoplay=1&playsinline=1&rel=0`,
    shortsUrl: `https://www.youtube.com/shorts/${safeId}`,
  };
}

app.get('/api/yt/link/:id', requireAuth, (req, res) => {
  const id = String(req.params.id || '');
  if (!ID_RE.test(id)) return fail(res, new Error('Bad video id'), 400);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...buildYtClientLinks(id) });
});

app.get('/api/info/:id', requireAuth, async (req, res) => {
  try {
    if (!ID_RE.test(req.params.id)) return fail(res, new Error('Bad video id'), 400);
    const id = req.params.id;
    logActivity(req, req.user, 'info', id);
    const links = buildYtClientLinks(id);
    if (YTDLP_ENABLED) {
      const { stdout } = await ytdlpSearch(['--no-warnings', '--no-playlist', '-J', '--skip-download', '--', `https://www.youtube.com/watch?v=${id}`]);
      const j = JSON.parse(stdout || '{}');
      return res.json({
        ...links,
        title: j.title || '',
        channel: j.channel || j.uploader || '',
        duration: Number(j.duration) || 0,
        source: 'ytdlp-cookie',
      });
    }
    const info = await ytGetVideoInfo(id);
    return res.json({ ...links, ...info });
  } catch (e) { fail(res, e); }
});

const ALLOWED_DL_FORMATS = new Set(['mp4', 'm4a', 'mp3']);
const ALLOWED_MP4_HEIGHTS = new Set([144, 240, 360, 480, 720, 1080, 1440, 2160]);
const DL_TMP_DIR = path.join(DATA_DIR, 'dl-tmp');
try {
  if (!fs.existsSync(DL_TMP_DIR)) fs.mkdirSync(DL_TMP_DIR, { recursive: true });
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const f of fs.readdirSync(DL_TMP_DIR)) {
    if (!/^dl_[\w-]{11}_[a-f0-9]+/.test(f)) continue;
    const fp = path.join(DL_TMP_DIR, f);
    try { if (fs.statSync(fp).mtimeMs < cutoff) fs.unlinkSync(fp); } catch (e) {}
  }
} catch (e) {}

function cleanupDlPrefix(prefix) {
  const base = path.basename(prefix);
  try {
    for (const f of fs.readdirSync(DL_TMP_DIR)) {
      if (f === base || f.startsWith(base + '.')) {
        try { fs.unlinkSync(path.join(DL_TMP_DIR, f)); } catch (e) {}
      }
    }
  } catch (e) {}
}

function findDownloadedMp4(prefix) {
  const base = path.basename(prefix);
  try {
    const exact = prefix + '.mp4';
    if (fs.existsSync(exact) && fs.statSync(exact).size > 1024) return exact;
    for (const f of fs.readdirSync(DL_TMP_DIR)) {
      if (f.startsWith(base + '.') && !/\.(part|ytdl|temp)$/i.test(f)) {
        const fp = path.join(DL_TMP_DIR, f);
        if (fs.statSync(fp).size > 1024) return fp;
      }
    }
  } catch (e) {}
  return '';
}

function spawnYtdlpDownload(args, resState) {
  return new Promise((resolve, reject) => {
    if (resState.aborted) return reject(new Error('Download cancelled'));
    const child = spawn(settings.ytdlpPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    resState.child = child;
    let stderr = '';
    const timer = setTimeout(() => {
      resState.timedOut = true;
      try { child.kill('SIGKILL'); } catch (e) {}
    }, timeoutMs);
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (resState.child === child) resState.child = null;
      if (err && err.code === 'ENOENT') return reject(new Error('yt-dlp not found. Install it and check ytdlpPath in setting.json'));
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (resState.child === child) resState.child = null;
      const log = redact(stderr);
      if (/cookies are no longer valid/i.test(log)) {
        console.warn('[cookie] YouTube says these cookies are expired. Export new ones.');
      }
      if (resState.aborted) return reject(new Error('Download cancelled'));
      if (resState.timedOut) return reject(new Error(`yt-dlp timed out after ${timeoutMs / 1000}s`));
      if (code === 0) return resolve({ log });
      const msg = log.split('\n').filter((l) => l.startsWith('ERROR:')).pop() || log.trim().split('\n').pop() || 'yt-dlp video download failed';
      reject(new Error(msg));
    });
  });
}

async function handleMp4Download(req, res, id) {
  const reqH = Number(req.query.h || req.query.q || 720);
  const h = ALLOWED_MP4_HEIGHTS.has(reqH) ? reqH : 720;
  const isInline = String(req.query.inline || '') === '1';
  let name = safeName(req.query.title || '');
  if (!req.query.title) {
    try {
      const info = await ytGetVideoInfo(id);
      if (info && info.title) name = safeName(info.title);
    } catch (e) {}
  }
  if (!name || name === 'audio') name = 'video-' + id;

  const prefix = path.join(DL_TMP_DIR, `dl_${id}_${crypto.randomBytes(8).toString('hex')}`);
  const outTpl = prefix + '.%(ext)s';
  const resState = { aborted: false, timedOut: false, child: null, stream: null, cleaned: false };
  const cleanup = () => {
    if (resState.cleaned) return;
    resState.cleaned = true;
    if (resState.stream) { try { resState.stream.destroy(); } catch (e) {} resState.stream = null; }
    if (resState.child) { try { resState.child.kill('SIGKILL'); } catch (e) {} resState.child = null; }
    cleanupDlPrefix(prefix);
  };
  res.on('close', () => {
    if (!res.writableEnded) {
      resState.aborted = true;
      cleanup();
    }
  });

  const ffLoc = (settings.ffmpegPath && (settings.ffmpegPath.includes('/') || settings.ffmpegPath.includes('\\')))
    ? ['--ffmpeg-location', path.dirname(settings.ffmpegPath)]
    : [];
  const attempts = [];
  const mergeFmt = `bestvideo[ext=mp4][height<=${h}]+bestaudio[ext=m4a]/bestvideo[height<=${h}]+bestaudio/best[ext=mp4][height<=${h}]/best[height<=${h}]/best`;
  const progFmt = `best[ext=mp4][height<=${h}]/best[ext=mp4]/best[height<=${h}]/best`;
  if (cookie.available(settings)) {
    attempts.push({ cookies: true, fmt: mergeFmt, merge: true });
  }
  attempts.push({ cookies: false, fmt: mergeFmt, merge: true });
  attempts.push({ cookies: cookie.available(settings), fmt: progFmt, merge: false });
  if (cookie.available(settings)) attempts.push({ cookies: false, fmt: progFmt, merge: false });

  const url = 'https://www.youtube.com/watch?v=' + id;
  let lastErr = null;
  let filePath = '';
  for (const a of attempts) {
    if (resState.aborted) break;
    cleanupDlPrefix(prefix);
    const args = [
      '--ignore-config',
      '--js-runtimes', 'node',
      ...(ytProxy ? ['--proxy', ytProxy] : []),
      ...(a.cookies ? cookie.args(settings) : []),
      ...ffLoc,
      '--no-playlist',
      '--no-warnings',
      '--no-part',
      '-f', a.fmt,
      ...(a.merge ? ['--merge-output-format', 'mp4'] : []),
      '-o', outTpl,
      url,
    ];
    try {
      await spawnYtdlpDownload(args, resState);
      filePath = findDownloadedMp4(prefix);
      if (filePath) break;
      lastErr = new Error('Downloaded file was empty');
    } catch (e) {
      lastErr = e;
      if (/Private video|Video unavailable|has been removed|members-only|Premieres in|not found|cancelled/i.test(e.message || '')) break;
    }
  }

  if (resState.aborted) return cleanup();
  if (!filePath) {
    cleanup();
    let msg = redact(lastErr ? lastErr.message : 'Video download failed');
    if (/not a bot/i.test(msg)) msg += " | Render's IP is blocked: add fresh cookies in data/cookie.js or set \"proxy\" in setting.json";
    return fail(res, new Error(msg));
  }

  let stat;
  try { stat = fs.statSync(filePath); } catch (e) { cleanup(); return fail(res, e); }
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const safeExt = /^(mp4|webm|mkv|m4v)$/.test(ext) ? ext : 'mp4';
  const mime = safeExt === 'webm' ? 'video/webm' : safeExt === 'mkv' ? 'video/x-matroska' : 'video/mp4';

  const headers = {
    'Content-Type': mime,
    'Content-Length': stat.size,
    'Content-Disposition': isInline ? `inline; filename="${name.replace(/[^\x20-\x7e]/g, '_')}.${safeExt}"` : attachment(name, safeExt),
    'Cache-Control': isInline ? 'private, max-age=300' : 'no-store',
    'X-Accel-Buffering': 'no',
  };
  res.writeHead(200, headers);
  const rs = fs.createReadStream(filePath);
  resState.stream = rs;
  rs.on('error', () => { cleanup(); if (!res.destroyed) res.destroy(); });
  rs.on('close', cleanup);
  rs.pipe(res);
}

const THUMB_MEM_CACHE = new Map();
const THUMB_MEM_TTL_MS = 6 * 3600 * 1000;
const THUMB_MEM_MAX = 50;
app.get('/api/thumb/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '');
    if (!ID_RE.test(id)) return res.status(400).end();
    const now = Date.now();
    const hit = THUMB_MEM_CACHE.get(id);
    if (hit && now - hit.at < THUMB_MEM_TTL_MS && hit.buf) {
      THUMB_MEM_CACHE.delete(id);
      THUMB_MEM_CACHE.set(id, hit);
      res.setHeader('Content-Type', hit.ct || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.send(hit.buf);
    }
    const variants = ['hqdefault.jpg', 'mqdefault.jpg', 'default.jpg'];
    for (const v of variants) {
      const r = await fetch('https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/' + v, {
        signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      }).catch(() => null);
      if (r && r.ok) {
        const ab = await r.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length > 200) {
          const ct = r.headers.get('content-type') || 'image/jpeg';
          THUMB_MEM_CACHE.set(id, { buf, ct, at: now });
          while (THUMB_MEM_CACHE.size > THUMB_MEM_MAX) {
            const k0 = THUMB_MEM_CACHE.keys().next().value;
            if (!k0) break;
            THUMB_MEM_CACHE.delete(k0);
          }
          res.setHeader('Content-Type', ct);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.send(buf);
        }
      }
    }
    return res.redirect(302, 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg');
  } catch (e) {
    return res.status(502).end();
  }
});

app.head('/api/download/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  if (!ID_RE.test(id)) return res.status(400).end();
  const libHit = readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
  if (libHit) {
    res.setHeader('Content-Type', 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Cache', 'HIT-24H');
    return res.status(200).end();
  }
  const nextHit = readDiskCacheEntry(NEXT_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
  if (nextHit) {
    res.setHeader('Content-Type', 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Cache', 'HIT-NEXT10');
    return res.status(200).end();
  }
  if (!YTDLP_ENABLED && !YTDLP_DOWNLOAD_ENABLED) return res.status(410).end();
  res.setHeader('Content-Type', 'audio/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  return res.status(200).end();
});

app.get('/api/stream/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    if (!ID_RE.test(id)) return fail(res, new Error('Bad video id'), 400);
    // 1. Instant hit from 24h Favorite/Playlist local server cache
    const libHit = readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
    if (libHit) return serveDiskRange(req, res, libHit, 'HIT-24H');
    // 2. Instant hit from dynamic Next-10 cache
    const nextHit = readDiskCacheEntry(NEXT_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
    if (nextHit) return serveDiskRange(req, res, nextHit, 'HIT-NEXT10');

    if (!YTDLP_STREAM_ENABLED) {
      return res.status(410).json({
        error: 'yt-dlp streaming is disabled. Stream via YouTube Client API.',
        ...buildYtClientLinks(id),
      });
    }

    logActivity(req, req.user, 'stream', id);
    const { v, media } = await resolveAndOpen(id, req.headers.range, abortOnClose(res));
    if (res.destroyed) return;
    if (media) return sendDirectFast(res, media, { 'Cache-Control': 'private, max-age=60', 'X-Cache': 'MISS' });
    const codec = v.acodec.startsWith('mp4a') ? 'copy' : 'aac';
    sendFfmpeg(res, v, null, ['-c:a', codec, '-f', 'adts'], { 'Content-Type': 'audio/aac', 'Cache-Control': 'no-store', 'X-Cache': 'MISS' });
  } catch (e) {
    if (e.upstream === 416) return res.status(416).end();
    fail(res, e);
  }
});

app.get('/api/download/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    if (!ID_RE.test(id)) return fail(res, new Error('Bad video id'), 400);
    if (!YTDLP_ENABLED && !YTDLP_DOWNLOAD_ENABLED) {
      return res.status(410).json({ error: 'Downloads are disabled when using the official YouTube player.' });
    }
    const rawFmt = String(req.query.format || 'm4a').toLowerCase();
    const fmt = ALLOWED_DL_FORMATS.has(rawFmt) ? rawFmt : 'm4a';
    const isInline = String(req.query.inline || '') === '1';
    logActivity(req, req.user, 'download', id + ' format=' + fmt + ' h=' + (req.query.h || '') + ' kbps=' + (req.query.kbps || ''));

    if (fmt === 'mp4') {
      return await handleMp4Download(req, res, id);
    }

    if (fmt !== 'mp3' && (isInline || !req.query.title)) {
      const libHit = readDiskCacheEntry(MEDIA_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
      if (libHit) return serveDiskRange(req, res, libHit, 'HIT-24H');
      const nextHit = readDiskCacheEntry(NEXT_CACHE_DIR, id, MEDIA_CACHE_TTL_MS);
      if (nextHit) return serveDiskRange(req, res, nextHit, 'HIT-NEXT10');
    }

    const rangeHdr = (fmt !== 'mp3' && (isInline || req.headers.range)) ? (req.headers.range || null) : null;
    const { v, media } = await resolveAndOpen(id, rangeHdr, abortOnClose(res));
    if (res.destroyed) return;
    if (isInline && fmt !== 'mp3') enqueueLibraryCache(id);
    const name = safeName(req.query.title || v.title);

    if (fmt === 'mp3') {
      const kbps = (settings.mp3Bitrates || [192]).includes(Number(req.query.kbps)) ? Number(req.query.kbps) : 192;
      return sendFfmpeg(res, v, media, ['-c:a', 'libmp3lame', '-b:a', kbps + 'k', '-f', 'mp3'], {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': attachment(name, 'mp3'),
      });
    }

    if (media) {
      const ext = v.ext === 'webm' ? 'webm' : 'm4a';
      return sendDirectFast(res, media, {
        'Content-Disposition': isInline ? `inline; filename="${name.replace(/[^\x20-\x7e]/g, '_')}.${ext}"` : attachment(name, ext),
      });
    }
    const codec = v.acodec.startsWith('mp4a') ? 'copy' : 'aac';
    sendFfmpeg(res, v, null, ['-c:a', codec, '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4'], {
      'Content-Type': 'audio/mp4',
      'Content-Disposition': isInline ? `inline; filename="${name.replace(/[^\x20-\x7e]/g, '_')}.m4a"` : attachment(name, 'm4a'),
    });
  } catch (e) { fail(res, e); }
});

// 2K / 4K / 8K Video + Real-Time YouTube Shorts & Live Streaming routes
videoApiRef = require('./video.js')(app, {
  requireAuth,
  ytdlp,
  cookie,
  svgIcons,
  settings,
  openMedia,
  openMediaFast,
  sendDirectFast,
  sendFfmpeg,
  safeName,
  attachment,
  fail,
  abortOnClose,
  redact,
  logActivity,
  ensurePotProvider,
  ID_RE,
  dispatcher,
  ytProxy,
  fetch,
  ytApiGet,
  hasYtAuth,
  ytSearchVideos,
  ytGetVideoInfo,
  YTDLP_ENABLED,
  YTDLP_STREAM_ENABLED,
  ytdlpSearch,
  buildYtClientLinks,
});

// Games modules
if (fs.existsSync(path.join(__dirname, 'games.js'))) {
require('./games.js')(app, {
  requireAuth,
  findUser,
  addMoney,
  walletOf,
  brief,
  logActivity,
  withEmoji,
  settings,
  chats,
  threadKey,
  bump,
  persistChats,
});
}
// ==================== INSTAGRAM-STYLE STORIES API ====================
(() => {
  const STORY_TTL_MS = 24 * 60 * 60 * 1000;
  const ALLOWED_AUDIENCES = new Set(['everyone', 'friends', 'close_friends']);
  const ALLOWED_FILTERS = new Set([
    'normal', 'clarendon', 'juno', 'lark', 'ludwig',
    'gingham', 'valencia', 'lofi', 'moon', 'vintage', 'sunset', 'slate',
  ]);
  const ALLOWED_STICKER_KINDS = new Set([
    'poll', 'question', 'slider', 'quiz', 'location', 'mention', 'hashtag', 'countdown', 'emoji',
  ]);
  const ALLOWED_STORY_FRAMES = new Set(['none', 'polaroid', 'neon', 'cinema', 'gold', 'rounded']);
  const ALLOWED_STORY_SPEEDS = new Set([0.5, 0.75, 1, 1.25, 1.5, 2]);

  const clampStoryNum = (val, min, max, fallback) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const cleanStoryText = (val, maxLen) => String(val || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, maxLen);

  const STORIES_FILE = path.join(DATA_DIR, 'stories.json');
  const HIGHLIGHTS_FILE = path.join(DATA_DIR, 'story-highlights.json');
  const CLOSE_FRIENDS_FILE = path.join(DATA_DIR, 'close-friends.json');

  let stories = loadJson(STORIES_FILE, []);
  if (!Array.isArray(stories)) stories = [];
  let highlights = loadJson(HIGHLIGHTS_FILE, {});
  if (!highlights || typeof highlights !== 'object') highlights = {};
  let closeFriends = loadJson(CLOSE_FRIENDS_FILE, {});
  if (!closeFriends || typeof closeFriends !== 'object') closeFriends = {};

  const persistStories = () => saveJson(STORIES_FILE, stories);
  const persistHighlights = () => saveJson(HIGHLIGHTS_FILE, highlights);
  const persistCloseFriends = () => saveJson(CLOSE_FRIENDS_FILE, closeFriends);

  function canViewStory(story, viewerUser) {
    if (!story || !viewerUser) return false;
    if (story.username === viewerUser.username || viewerUser.role === 'admin') return true;
    const owner = findUser(story.username);
    if (owner && (isBlocked(owner, viewerUser) || isBlocked(viewerUser, owner))) return false;
    if (story.audience === 'everyone') return true;
    if (story.audience === 'friends') {
      return owner ? relationOf(viewerUser, owner) === 'friends' : false;
    }
    const cf = closeFriends[story.username] || [];
    return cf.includes(viewerUser.username);
  }

  function sanitizeStory(story, viewerUsername) {
    const isOwner = story.username === viewerUsername;
    const viewers = Array.isArray(story.viewers) ? story.viewers : [];
    const replies = Array.isArray(story.replies) ? story.replies : [];
    const liveOwner = findUser(story.username);
    return Object.assign({}, story, {
      displayName: liveOwner ? (liveOwner.displayName || liveOwner.username) : (story.displayName || story.username),
      avatar: liveOwner ? (liveOwner.avatar || null) : (story.avatar || null),
      viewers: isOwner ? viewers : viewers.filter((v) => v.username === viewerUsername),
      replies: isOwner ? replies : replies.filter((r) => r.from === viewerUsername),
      viewerCount: viewers.length,
      isLiked: viewers.some((v) => v.username === viewerUsername && v.liked),
      myReaction: (viewers.find((v) => v.username === viewerUsername) || {}).reaction || null,
      frameStyle: ALLOWED_STORY_FRAMES.has(story.frameStyle) ? story.frameStyle : 'none',
      videoSettings: story.videoSettings && typeof story.videoSettings === 'object' ? {
        muteOriginal: Boolean(story.videoSettings.muteOriginal),
        originalVolume: clampStoryNum(story.videoSettings.originalVolume, 0, 1, 1),
        speed: ALLOWED_STORY_SPEEDS.has(Number(story.videoSettings.speed)) ? Number(story.videoSettings.speed) : 1,
        mirror: Boolean(story.videoSettings.mirror),
        fit: story.videoSettings.fit === 'contain' ? 'contain' : 'cover',
        trimStart: clampStoryNum(story.videoSettings.trimStart, 0, 120, 0),
        trimEnd: clampStoryNum(story.videoSettings.trimEnd, 0, 120, 0),
      } : {
        muteOriginal: false,
        originalVolume: 1,
        speed: 1,
        mirror: false,
        fit: 'cover',
        trimStart: 0,
        trimEnd: 0,
      },
    });
  }

  function sanitizeStickers(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 10).map((s) => {
      if (!s || typeof s !== 'object' || !ALLOWED_STICKER_KINDS.has(s.kind)) return null;
      const out = {
        id: cleanStoryText(s.id || ('stk_' + crypto.randomBytes(4).toString('hex')), 40),
        kind: s.kind,
        x: clampStoryNum(s.x, 8, 92, 50),
        y: clampStoryNum(s.y, 14, 86, 52),
      };
      if (s.kind === 'poll') {
        out.question = cleanStoryText(s.question, 90) || 'Vote now!';
        out.options = [
          cleanStoryText(s.options && s.options[0], 32) || 'Yes',
          cleanStoryText(s.options && s.options[1], 32) || 'No',
        ];
        out.votes = {};
      } else if (s.kind === 'question') {
        out.prompt = cleanStoryText(s.prompt, 90) || 'Ask me anything';
        out.answers = [];
      } else if (s.kind === 'slider') {
        out.prompt = cleanStoryText(s.prompt, 70) || 'Rate this vibe';
        out.emoji = cleanStoryText(s.emoji, 10) || '🔥';
        out.votes = {};
      } else if (s.kind === 'quiz') {
        out.question = cleanStoryText(s.question, 90) || 'Guess the answer!';
        const opts = Array.isArray(s.options) ? s.options.slice(0, 4).map((o) => cleanStoryText(o, 36)).filter(Boolean) : [];
        out.options = opts.length >= 2 ? opts : ['Option A', 'Option B'];
        out.correctIndex = clampStoryNum(s.correctIndex, 0, out.options.length - 1, 0);
        out.votes = {};
      } else if (s.kind === 'location') {
        out.label = cleanStoryText(s.label, 50) || 'Dhaka';
      } else if (s.kind === 'mention') {
        out.label = cleanStoryText(String(s.label || '').replace(/^@+/, ''), 40);
      } else if (s.kind === 'hashtag') {
        out.label = cleanStoryText(String(s.label || '').replace(/^#+/, ''), 40);
      } else if (s.kind === 'countdown') {
        out.label = cleanStoryText(s.label, 50) || 'Countdown';
        out.targetAt = clampStoryNum(s.targetAt, Date.now(), Date.now() + 365 * 86400000, Date.now() + 86400000);
      } else if (s.kind === 'emoji') {
        out.emoji = cleanStoryText(s.emoji, 12) || '🔥';
        out.size = clampStoryNum(s.size, 28, 120, 56);
      }
      return out;
    }).filter(Boolean);
  }

  function sanitizeOverlays(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 10).map((t) => {
      if (!t || typeof t !== 'object') return null;
      const text = cleanStoryText(t.text, 120);
      if (!text) return null;
      return {
        id: cleanStoryText(t.id || ('tx_' + crypto.randomBytes(3).toString('hex')), 32),
        text,
        color: /^#[0-9a-fA-F]{3,8}$/.test(String(t.color || '')) ? String(t.color) : '#ffffff',
        bg: ['none', 'pill', 'solid', 'glow'].includes(t.bg) ? t.bg : 'pill',
        font: ['sans', 'serif', 'mono', 'bold'].includes(t.font) ? t.font : 'bold',
        size: clampStoryNum(t.size, 14, 48, 26),
        x: clampStoryNum(t.x, 8, 92, 50),
        y: clampStoryNum(t.y, 12, 88, 34),
      };
    }).filter(Boolean);
  }

  function sanitizeDrawPaths(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 60).map((p) => {
      if (!p || typeof p !== 'object' || !Array.isArray(p.points)) return null;
      const pts = p.points.slice(0, 400).map((pt) => {
        if (!Array.isArray(pt) || pt.length < 2) return null;
        return [clampStoryNum(pt[0], 0, 100, 0), clampStoryNum(pt[1], 0, 100, 0)];
      }).filter(Boolean);
      if (pts.length < 2) return null;
      return {
        color: /^#[0-9a-fA-F]{3,8}$/.test(String(p.color || '')) ? String(p.color) : '#ff3d6e',
        size: clampStoryNum(p.size, 2, 24, 5),
        glow: Boolean(p.glow),
        points: pts,
      };
    }).filter(Boolean);
  }

  // GET /api/stories/feed — Active 24h stories grouped by author
  app.get('/api/stories/feed', requireAuth, (req, res) => {
    const me = req.user;
    const now = Date.now();
    const visible = stories
      .filter((s) => s.expiresAt > now && canViewStory(s, me))
      .map((s) => sanitizeStory(s, me.username));

    const byUser = new Map();
    for (const s of visible) {
      if (!byUser.has(s.username)) byUser.set(s.username, []);
      byUser.get(s.username).push(s);
    }

    const groups = Array.from(byUser.entries()).map(([username, list]) => {
      const sorted = list.sort((a, b) => a.createdAt - b.createdAt);
      const latest = sorted[sorted.length - 1];
      return {
        username,
        displayName: latest.displayName,
        avatar: latest.avatar || null,
        isSelf: username === me.username,
        hasCloseFriends: sorted.some((s) => s.audience === 'close_friends'),
        hasUnseen: username !== me.username && sorted.some((s) => !s.viewers.some((v) => v.username === me.username)),
        latestAt: latest.createdAt,
        stories: sorted,
      };
    });

    groups.sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return b.latestAt - a.latestAt;
    });

    const warmTrackIds = [];
    for (const s of visible) {
      if (s.music && s.music.trackId && !s.music.muted && ID_RE.test(String(s.music.trackId)) && !warmTrackIds.includes(String(s.music.trackId))) {
        warmTrackIds.push(String(s.music.trackId));
        if (warmTrackIds.length >= 8) break;
      }
    }
    warmTrackIds.forEach((tid) => { enqueueLibraryCache(tid); });

    res.json({ groups, closeFriendsCount: (closeFriends[me.username] || []).length });
  });

  // POST /api/stories/music/warm — Pre-warm story music tracks in 24h audio cache
  app.post('/api/stories/music/warm', requireAuth, (req, res) => {
    const raw = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
    const ids = Array.from(new Set(raw.map((x) => String(x || '').trim()).filter((id) => ID_RE.test(id)))).slice(0, 6);
    ids.forEach((id) => {
      enqueueLibraryCache(id);
      resolveAudio(id).catch(() => {});
    });
    res.json({ ok: true, warmed: ids.length });
  });

  // POST /api/stories/create
  app.post('/api/stories/create', requireAuth, (req, res) => {
    const b = req.body || {};
    const me = req.user;
    const mediaKind = b.mediaKind === 'gradient' ? 'gradient' : b.mediaKind === 'video' ? 'video' : 'image';
    let mediaUrl = null;

    if (mediaKind !== 'gradient') {
      try {
        const kind = mediaKind === 'video' ? 'video' : 'image';
        mediaUrl = saveDataUrl(b.mediaDataUrl, 'st', 18 * 1024 * 1024, kind);
      } catch (e) {
        return res.status(400).json({ error: e.message || 'Invalid media upload' });
      }
    }

    const audience = ALLOWED_AUDIENCES.has(b.audience) ? b.audience : 'everyone';
    const filterId = ALLOWED_FILTERS.has(b.filterId) ? b.filterId : 'normal';
    const now = Date.now();
    const adj = b.adjustments || {};

    const music = b.music && typeof b.music === 'object' && b.music.trackId
      ? {
          trackId: cleanStoryText(b.music.trackId, 64),
          title: cleanStoryText(b.music.title, 90) || 'Untitled track',
          artist: cleanStoryText(b.music.artist, 80) || 'Unknown artist',
          startSec: clampStoryNum(b.music.startSec, 0, 600, 0),
          durationSec: clampStoryNum(b.music.durationSec, 5, 30, 15),
          volume: clampStoryNum(b.music.volume, 0, 1, 0.78),
          muted: Boolean(b.music.muted),
          style: ['card', 'compact', 'vinyl'].includes(b.music.style) ? b.music.style : 'card',
          lyricsLine: cleanStoryText(b.music.lyricsLine, 70) || '',
          streamUrl: b.music.streamUrl ? cleanStoryText(b.music.streamUrl, 240) : '',
        }
      : null;

    const gradSafe = /^linear-gradient\([^;{}]+\)$|^radial-gradient\([^;{}]+\)$/i.test(String(b.gradientCss || '').trim())
      ? String(b.gradientCss).trim().slice(0, 220)
      : 'linear-gradient(135deg,#ff3d6e 0%,#7c3aed 55%,#2563eb 100%)';

    const vs = (b.videoSettings && typeof b.videoSettings === 'object') ? b.videoSettings : {};
    const vsTrimStart = clampStoryNum(vs.trimStart, 0, 120, 0);
    const vsTrimEnd = clampStoryNum(vs.trimEnd, 0, 120, 0);
    const rawSpeed = Number(vs.speed);
    const videoSettings = {
      muteOriginal: Boolean(vs.muteOriginal),
      originalVolume: clampStoryNum(vs.originalVolume, 0, 1, 1),
      speed: ALLOWED_STORY_SPEEDS.has(rawSpeed) ? rawSpeed : 1,
      mirror: Boolean(vs.mirror),
      fit: vs.fit === 'contain' ? 'contain' : 'cover',
      trimStart: vsTrimStart,
      trimEnd: vsTrimEnd > vsTrimStart ? vsTrimEnd : 0,
    };
    const frameStyle = ALLOWED_STORY_FRAMES.has(b.frameStyle) ? b.frameStyle : 'none';

    const story = {
      id: 'st_' + crypto.randomBytes(6).toString('hex'),
      username: me.username,
      displayName: me.displayName || me.username,
      avatar: me.avatar || null,
      mediaKind,
      mediaUrl,
      gradientCss: mediaKind === 'gradient' ? gradSafe : null,
      caption: cleanStoryText(b.caption, 160),
      filterId,
      filterIntensity: clampStoryNum(b.filterIntensity, 0, 100, 100),
      adjustments: {
        brightness: clampStoryNum(adj.brightness, -50, 50, 0),
        contrast: clampStoryNum(adj.contrast, -50, 50, 0),
        saturation: clampStoryNum(adj.saturation, -50, 50, 0),
        warmth: clampStoryNum(adj.warmth, 0, 100, 0),
        vignette: clampStoryNum(adj.vignette, 0, 100, 0),
        blur: clampStoryNum(adj.blur, 0, 12, 0),
      },
      frameStyle,
      videoSettings,
      music,
      stickers: sanitizeStickers(b.stickers),
      textOverlays: sanitizeOverlays(b.textOverlays),
      drawPaths: sanitizeDrawPaths(b.drawPaths),
      audience,
      createdAt: now,
      expiresAt: now + STORY_TTL_MS,
      durationSec: clampStoryNum(b.durationSec, 5, 30, music ? Math.min(15, music.durationSec) : 8),
      viewers: [],
      replies: [],
      highlightIds: [],
    };

    stories.unshift(story);
    persistStories();
    if (story.music && story.music.trackId && !story.music.muted && ID_RE.test(String(story.music.trackId))) {
      const mId = String(story.music.trackId);
      enqueueLibraryCache(mId);
      resolveAudio(mId).catch(() => {});
    }
    logActivity(req, me, 'story_create', story.mediaKind + '/' + story.audience + (story.music ? '/music' : '') + (story.mediaKind === 'video' ? (videoSettings.muteOriginal ? '/vmute' : '/vsound') : ''));
    res.status(201).json({ story: sanitizeStory(story, me.username) });
  });

  // POST /api/stories/:id/view
  app.post('/api/stories/:id/view', requireAuth, (req, res) => {
    const story = stories.find((s) => s.id === req.params.id);
    if (!story || !canViewStory(story, req.user)) return res.status(404).json({ error: 'Story not found' });
    story.viewers = Array.isArray(story.viewers) ? story.viewers : [];
    if (story.username !== req.user.username && !story.viewers.some((v) => v.username === req.user.username)) {
      const info = brief(req.user, req.user, null);
      story.viewers.push({
        username: req.user.username,
        displayName: info.displayName || req.user.username,
        avatar: info.avatar || null,
        viewedAt: Date.now(),
      });
      persistStories();
    }
    res.json({ ok: true, viewerCount: story.viewers.length });
  });

  // POST /api/stories/:id/react
  app.post('/api/stories/:id/react', requireAuth, (req, res) => {
    const story = stories.find((s) => s.id === req.params.id);
    if (!story || !canViewStory(story, req.user)) return res.status(404).json({ error: 'Story not found' });
    const emoji = cleanStoryText(req.body && req.body.emoji, 12);
    story.viewers = Array.isArray(story.viewers) ? story.viewers : [];
    let entry = story.viewers.find((v) => v.username === req.user.username);
    if (!entry) {
      entry = {
        username: req.user.username,
        displayName: req.user.displayName || req.user.username,
        avatar: req.user.avatar || null,
        viewedAt: Date.now(),
      };
      story.viewers.push(entry);
    }
    if (emoji) entry.reaction = emoji;
    if (req.body && typeof req.body.liked === 'boolean') entry.liked = req.body.liked;
    persistStories();
    res.json({ ok: true, liked: Boolean(entry.liked), reaction: entry.reaction || null });
  });

  // POST /api/stories/:id/reply
  app.post('/api/stories/:id/reply', requireAuth, (req, res) => {
    const story = stories.find((s) => s.id === req.params.id);
    if (!story || !canViewStory(story, req.user)) return res.status(404).json({ error: 'Story not found' });
    const text = cleanStoryText(req.body && req.body.text, 300);
    if (!text) return res.status(400).json({ error: 'Reply cannot be empty' });
    story.replies = Array.isArray(story.replies) ? story.replies : [];
    const reply = {
      id: 'rp_' + crypto.randomBytes(5).toString('hex'),
      from: req.user.username,
      displayName: req.user.displayName || req.user.username,
      avatar: req.user.avatar || null,
      text,
      at: Date.now(),
    };
    story.replies.push(reply);
    persistStories();
    res.json({ ok: true, reply });
  });

  // POST /api/stories/:id/vote — Poll / Quiz / Slider / Question
  app.post('/api/stories/:id/vote', requireAuth, (req, res) => {
    const story = stories.find((s) => s.id === req.params.id);
    if (!story || !canViewStory(story, req.user)) return res.status(404).json({ error: 'Story not found' });
    const { stickerId, value, text } = req.body || {};
    const sticker = (story.stickers || []).find((x) => x.id === stickerId);
    if (!sticker) return res.status(404).json({ error: 'Sticker not found' });

    if (sticker.kind === 'poll') {
      sticker.votes = sticker.votes || {};
      sticker.votes[req.user.username] = Number(value) === 1 ? 1 : 0;
    } else if (sticker.kind === 'slider') {
      sticker.votes = sticker.votes || {};
      sticker.votes[req.user.username] = clampStoryNum(value, 0, 100, 50);
    } else if (sticker.kind === 'quiz') {
      sticker.votes = sticker.votes || {};
      sticker.votes[req.user.username] = clampStoryNum(value, 0, Math.max(0, (sticker.options || []).length - 1), 0);
    } else if (sticker.kind === 'question') {
      const clean = cleanStoryText(text, 200);
      if (!clean) return res.status(400).json({ error: 'Answer cannot be empty' });
      sticker.answers = Array.isArray(sticker.answers) ? sticker.answers : [];
      sticker.answers.push({
        id: 'qa_' + crypto.randomBytes(4).toString('hex'),
        username: req.user.username,
        displayName: req.user.displayName || req.user.username,
        text: clean,
        at: Date.now(),
      });
    } else {
      return res.status(400).json({ error: 'Sticker is not interactive' });
    }

    persistStories();
    res.json({ ok: true, sticker });
  });

  // DELETE /api/stories/:id — Owner or admin only
  app.delete('/api/stories/:id', requireAuth, (req, res) => {
    const idx = stories.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Story not found' });
    const story = stories[idx];
    if (story.username !== req.user.username && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not allowed to delete this story' });
    }
    stories.splice(idx, 1);
    if (story.mediaUrl) removeUpload(story.mediaUrl);
    persistStories();
    res.json({ ok: true });
  });

  // GET /api/stories/archive — Expired stories (and all owner stories)
  app.get('/api/stories/archive', requireAuth, (req, res) => {
    const mine = stories
      .filter((s) => s.username === req.user.username)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((s) => sanitizeStory(s, req.user.username));
    res.json({ stories: mine });
  });

  // GET /api/stories/friends — Friend list for Close Friends & @mention picker
  app.get('/api/stories/friends', requireAuth, (req, res) => {
    const me = req.user;
    const cfSet = new Set(closeFriends[me.username] || []);
    const list = Object.values(users)
      .filter((u) => u.id !== me.id && !u.banned && !isBlocked(me, u) && !isBlocked(u, me))
      .map((u) => ({
        username: u.username,
        displayName: u.displayName || u.username,
        avatar: u.avatar || null,
        isFriend: relationOf(me, u) === 'friends',
        isCloseFriend: cfSet.has(u.username),
      }))
      .sort((a, b) => (b.isFriend - a.isFriend) || (b.isCloseFriend - a.isCloseFriend) || a.displayName.localeCompare(b.displayName))
      .slice(0, 80);
    res.json({ users: list, closeFriends: Array.from(cfSet) });
  });

  // GET/POST Close Friends
  app.get('/api/stories/close-friends', requireAuth, (req, res) => {
    res.json({ closeFriends: closeFriends[req.user.username] || [] });
  });

  app.post('/api/stories/close-friends', requireAuth, (req, res) => {
    const b = req.body || {};
    if (Array.isArray(b.list)) {
      closeFriends[req.user.username] = Array.from(new Set(b.list.map((u) => cleanStoryText(u, 40)).filter(Boolean))).slice(0, 200);
    } else {
      const target = cleanStoryText(b.username, 40);
      if (!target) return res.status(400).json({ error: 'Username required' });
      const set = new Set(closeFriends[req.user.username] || []);
      if (b.remove) set.delete(target);
      else set.add(target);
      closeFriends[req.user.username] = Array.from(set);
    }
    persistCloseFriends();
    res.json({ closeFriends: closeFriends[req.user.username] });
  });

  // Highlights endpoints
  app.get('/api/stories/highlights/:username', requireAuth, (req, res) => {
    const uname = cleanStoryText(req.params.username, 40);
    const list = (highlights[uname] || []).map((hl) => ({
      id: hl.id,
      title: hl.title,
      coverUrl: hl.coverUrl || null,
      storyIds: Array.isArray(hl.storyIds) ? hl.storyIds : [],
      stories: (hl.storyIds || [])
        .map((id) => stories.find((s) => s.id === id))
        .filter((s) => s && canViewStory(s, req.user))
        .map((s) => sanitizeStory(s, req.user.username)),
    }));
    res.json({ highlights: list });
  });

  app.post('/api/stories/highlights', requireAuth, (req, res) => {
    const me = req.user.username;
    const title = cleanStoryText(req.body && req.body.title, 28);
    if (!title) return res.status(400).json({ error: 'Highlight title required' });
    const storyIds = Array.isArray(req.body && req.body.storyIds)
      ? req.body.storyIds.map((id) => cleanStoryText(id, 40)).filter(Boolean).slice(0, 50)
      : [];
    const first = storyIds.map((id) => stories.find((s) => s.id === id && s.username === me)).find(Boolean);
    const hl = {
      id: 'hl_' + crypto.randomBytes(4).toString('hex'),
      title,
      coverUrl: cleanStoryText((req.body && req.body.coverUrl) || (first && first.mediaUrl) || '', 240) || null,
      storyIds,
      createdAt: Date.now(),
    };
    highlights[me] = highlights[me] || [];
    highlights[me].push(hl);
    persistHighlights();
    res.status(201).json({ highlight: hl });
  });

  app.post('/api/stories/highlights/:hlId/toggle', requireAuth, (req, res) => {
    const me = req.user.username;
    const list = highlights[me] || [];
    const hl = list.find((h) => h.id === req.params.hlId);
    if (!hl) return res.status(404).json({ error: 'Highlight not found' });
    const sid = cleanStoryText(req.body && req.body.storyId, 40);
    if (!sid) return res.status(400).json({ error: 'storyId required' });
    hl.storyIds = Array.isArray(hl.storyIds) ? hl.storyIds : [];
    const idx = hl.storyIds.indexOf(sid);
    if (idx >= 0) hl.storyIds.splice(idx, 1);
    else hl.storyIds.push(sid);
    persistHighlights();
    res.json({ ok: true, highlight: hl });
  });

  app.delete('/api/stories/highlights/:hlId', requireAuth, (req, res) => {
    const me = req.user.username;
    const list = highlights[me] || [];
    const idx = list.findIndex((h) => h.id === req.params.hlId);
    if (idx === -1) return res.status(404).json({ error: 'Highlight not found' });
    list.splice(idx, 1);
    persistHighlights();
    res.json({ ok: true });
  });
})();
// ==================== END STORIES API ====================

const server = http.createServer(app);
server.requestTimeout = 0;
server.timeout = 0;
server.keepAliveTimeout = 65000;
if (fs.existsSync(path.join(__dirname, 'ludo.js'))) require('./ludo.js')(app, { requireAuth, findUser, addMoney, walletOf, brief, logActivity, withEmoji, settings, chats, threadKey, bump, persistChats });
if (fs.existsSync(path.join(__dirname, 'militia.js'))) require('./militia.js')(app, { requireAuth, findUser, addMoney, walletOf, brief, logActivity, withEmoji, settings, chats, threadKey, bump, persistChats, httpServer: server });

server.listen(port, host, () => {
  console.log(`${settings.appName} running at http://${host}:${port}  (messenger: /messenger, admin: /admin, militia: /militia)`);
});
