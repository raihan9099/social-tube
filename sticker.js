'use strict';

/**
 * SocialTube Sticker Studio & Sticker Routes (/sticker.js)
 * ---------------------------------------------------------------------------
 * Exports:
 *   - STICKER_CSS (.stk-* & .sm-* styles)
 *   - STICKER_STAMPS, STICKER_GRADS, BUILTIN_STICKERS
 *   - MEDIA_DIRS, mkId, normMedia, flattenMedia
 *   - ALLOWED_STK_MIMES, isSafeStickerUrl, sanitizeStickerRef, getUserStickerPrefs
 *   - createStickerMaker(dep)  (self-contained browser function serialized into messenger)
 *   - mountStickerRoutes(app, ctx)
 */

const crypto = require('crypto');
const path = require('path');

const BUILTIN_STICKERS = {};

const STICKER_STAMPS = ['🔥', '❤️', '😂', '😎', '💯', '👑', '✨', '⭐', '💥', '🎉', '😍', '🥰', '👍', '🚀', '😈', '💎'];

const STICKER_GRADS = [
  ['#ff5f6d', '#ffc371'], ['#667eea', '#764ba2'], ['#00c6ff', '#0072ff'], ['#f953c6', '#b91d73'],
  ['#11998e', '#38ef7d'], ['#fc4a1a', '#f7b733'], ['#232526', '#414345'], ['#a18cd1', '#fbc2eb'],
];

const MEDIA_DIRS = ['stickers', 'gifs', 'assets', 'public'];
const ALLOWED_STK_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

const isUrlish = (s) => /^(https?:)?\/\//i.test(s) || s.startsWith('/') || /\.(png|jpe?g|gif|webp|apng|svg)(\?.*)?$/i.test(s);

function mkId(kind, s) {
  return kind[0] + crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 10);
}

function normMedia(raw, kind, pack) {
  if (raw == null) return null;
  const o = typeof raw === 'string' ? (isUrlish(raw.trim()) ? { url: raw.trim() } : { emoji: raw.trim() }) : raw;
  if (!o || typeof o !== 'object') return null;
  let url = String(o.url || o.src || o.image || o.file || o.path || o.gif || o.sticker || '').trim();
  const emoji = String(o.emoji || o.char || '').trim();
  if (!url && !emoji) return null;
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
  return {
    id: safeExplicitId || mkId(kind, url || emoji + (o.name || '')),
    kind,
    url,
    emoji: url ? '' : emoji,
    name: String(o.name || o.title || o.label || '').slice(0, 60),
    pack: String(o.pack || o.category || pack || 'All').slice(0, 80),
    folder: String(o.folder || '').slice(0, 160),
    tags: tags.map((t) => String(t).toLowerCase()).filter(Boolean).slice(0, 24),
    owner: o.owner ? String(o.owner).toLowerCase().slice(0, 40) : '',
    custom: !!o.custom,
    createdAt: Number(o.createdAt) || 0,
  };
}

function flattenMedia(mod, kind, pack) {
  if (typeof mod === 'function') { try { mod = mod(); } catch (e) { return []; } }
  if (mod && typeof mod === 'object' && mod.default && !Array.isArray(mod)) mod = mod.default;
  if (mod && typeof mod === 'object' && mod.BUILTIN_STICKERS && !Array.isArray(mod)) {
    return flattenMedia(mod.BUILTIN_STICKERS, kind, pack);
  }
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
      if (Array.isArray(v)) v.forEach((y) => add(y, k));
      else if (typeof v === 'string') add(isUrlish(v) ? { url: v, name: k } : { emoji: v, name: k }, pack);
      else if (v && typeof v === 'object') {
        if (['url', 'src', 'image', 'file', 'path', 'gif', 'sticker', 'emoji', 'char'].some((f) => v[f])) add(Object.assign({ name: k }, v), pack);
        else out.push(...flattenMedia(v, kind, k));
      }
    });
  }
  const seen = new Set();
  return out.filter((m) => (seen.has(m.id) ? false : seen.add(m.id)));
}

function isSafeStickerUrl(u) {
  const s = String(u || '').trim();
  if (!s) return false;
  if (/^\s*(javascript|data|vbscript):/i.test(s)) return false;
  return /^(https?:\/\/|\/)/i.test(s);
}

function sanitizeStickerRef(item, mediaLib) {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || '').trim().slice(0, 64);
  if (!id) return null;
  const url = item.url && isSafeStickerUrl(item.url) ? String(item.url).trim().slice(0, 500) : '';
  const emoji = url ? '' : String(item.emoji || '').trim().slice(0, 16);
  if (!url && !emoji) {
    const lib = mediaLib && mediaLib.byId ? mediaLib.byId.get(id) : null;
    if (!lib || lib.kind !== 'sticker') return null;
    return { id: lib.id, url: lib.url || '', emoji: lib.emoji || '', name: String(lib.name || '').slice(0, 60) };
  }
  return { id, url, emoji, name: String(item.name || '').slice(0, 60) };
}

function getUserStickerPrefs(username, loadJson, prefsFile) {
  const key = String(username || '').toLowerCase();
  const all = loadJson(prefsFile, {});
  const cur = all && typeof all === 'object' && all[key] ? all[key] : {};
  return {
    favorites: Array.isArray(cur.favorites) ? cur.favorites.slice(0, 150) : [],
    recent: Array.isArray(cur.recent) ? cur.recent.slice(0, 60) : [],
    counts: cur.counts && typeof cur.counts === 'object' ? cur.counts : {},
  };
}

const STICKER_CSS = `
.stk-top{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid var(--ln)}
.stk-make{flex:none;height:30px;padding:0 10px;border:0;border-radius:9px;background:var(--c,#0084ff);color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px}
.stk-fav-btn{flex:none;width:30px;height:30px;border:1px solid var(--ln);border-radius:9px;background:var(--s2);color:var(--tx);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.stk-fav-btn svg{display:block}
.stk-fav-btn.on{background:rgba(245,158,11,.16);border-color:#f59e0b;color:#f59e0b}
.stk-swrap{flex:1;min-width:0;position:relative;display:flex;align-items:center}
.stk-swrap svg{position:absolute;left:9px;color:var(--mu);pointer-events:none}
.stk-search{width:100%;height:30px;border-radius:9px;border:1px solid var(--ln);background:var(--s2);color:var(--tx);padding:0 10px 0 30px;font-size:12.5px;outline:0}
.stk-tabs{display:flex;gap:5px;overflow-x:auto;padding:6px 8px;scrollbar-width:none;border-bottom:1px solid var(--ln)}
.stk-tabs::-webkit-scrollbar{display:none}
.stk-tabs button{flex:none;height:28px;padding:0 10px;border:0;border-radius:999px;background:var(--s2);color:var(--tx);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px}
.stk-tabs button svg{flex:none}
.stk-tabs button.on{background:var(--c,#0084ff);color:#fff}
.stk-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:8px;max-height:190px;overflow-y:auto}
.stk-cell{position:relative;aspect-ratio:1/1;border-radius:12px;background:var(--s2);overflow:hidden;display:grid;place-items:center}
.stk-cell .stk-go{width:100%;height:100%;border:0;background:transparent;padding:4px;display:grid;place-items:center;cursor:pointer}
.stk-cell img{width:100%;height:100%;object-fit:contain;border-radius:8px;pointer-events:none}
.stk-cell .se{font-size:36px;line-height:1}
.stk-fav,.stk-del{position:absolute;top:2px;width:22px;height:22px;border:0;border-radius:50%;background:rgba(0,0,0,.64);color:#fff;display:grid;place-items:center;cursor:pointer;z-index:2;padding:0}
.stk-fav svg,.stk-del svg{display:block}
.stk-fav{right:2px}
.stk-fav.on{color:#ffd54f}
.stk-del{left:2px;background:rgba(220,38,38,.86)}
.stk-cnt{position:absolute;left:3px;bottom:3px;padding:1px 5px;border-radius:999px;background:rgba(0,0,0,.68);color:#fff;font-size:9.5px;font-weight:700;pointer-events:none}
.stk-empty{grid-column:1/-1;text-align:center;color:var(--mu);font-size:12.5px;padding:18px 10px;display:flex;align-items:center;justify-content:center;gap:4px;flex-wrap:wrap}
.stk-empty svg{vertical-align:middle;color:#f59e0b}
.ptabs button{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.sm-sheet{max-height:92vh;overflow-y:auto;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 14px)!important}
.sm-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.sm-head h3{margin:0;font-size:16px;display:flex;align-items:center;gap:6px}
.sm-head-acts{display:flex;gap:6px;align-items:center}
.sm-mini{height:28px;padding:0 9px;border:1px solid var(--ln);border-radius:8px;background:var(--s2);color:var(--tx);font-size:11.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.sm-stage{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px;border-radius:14px;background:#14171d;margin-bottom:10px;border:1px solid var(--ln)}
.sm-stage.light{background:#e9eef5}
.sm-cv-wrap{position:relative;width:220px;height:220px;border-radius:14px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,.35);touch-action:none;cursor:grab;background-image:linear-gradient(45deg,#333 25%,transparent 25%),linear-gradient(-45deg,#333 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#333 75%),linear-gradient(-45deg,transparent 75%,#333 75%);background-size:18px 18px;background-position:0 0,0 9px,9px -9px,-9px 0;background-color:#222}
.sm-stage.light .sm-cv-wrap{background-image:linear-gradient(45deg,#d8dde6 25%,transparent 25%),linear-gradient(-45deg,#d8dde6 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d8dde6 75%),linear-gradient(-45deg,transparent 75%,#d8dde6 75%);background-color:#f4f6fa}
.sm-cv-wrap.tool-erase,.sm-cv-wrap.tool-pick,.sm-cv-wrap.tool-keep{cursor:crosshair}
.sm-cv-wrap canvas{width:100%;height:100%;display:block}
.sm-hint{font-size:11px;color:rgba(255,255,255,.72);text-align:center}
.sm-stage.light .sm-hint{color:#3c4350}
.sm-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:10px}
.sm-tabs button{height:34px;border:1px solid var(--ln);border-radius:10px;background:var(--s2);color:var(--tx);font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.sm-tabs button.on{background:var(--c,#0084ff);border-color:transparent;color:#fff}
.sm-pane{display:flex;flex-direction:column;gap:8px}
.sm-pane.hide{display:none}
.sm-row{display:flex;align-items:center;gap:8px}
.sm-row label{font-size:11.5px;color:var(--mu);width:76px;flex:none;font-weight:600}
.sm-row input[type=range]{flex:1;accent-color:var(--c,#0084ff)}
.sm-row input[type=text]{flex:1;min-width:0}
.sm-row input[type=color]{width:34px;height:30px;padding:1px;border:1px solid var(--ln);border-radius:8px;background:transparent;cursor:pointer}
.sm-row select{flex:1;height:34px;border-radius:9px;border:1px solid var(--ln);background:var(--s2);color:var(--tx);padding:0 8px;font-size:12.5px;color-scheme:inherit}
.sm-row .sm-val{width:34px;text-align:right;font-size:11px;color:var(--mu);flex:none}
.sm-chips{display:flex;gap:5px;flex-wrap:wrap}
.sm-chips button{height:29px;padding:0 10px;border:1px solid var(--ln);border-radius:999px;background:var(--s2);color:var(--tx);font-size:11.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.sm-chips button.on{background:var(--c,#0084ff);border-color:transparent;color:#fff}
.sm-swatches{display:flex;gap:6px;flex-wrap:wrap}
.sm-sw{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.25);cursor:pointer;padding:0}
.sm-sw.on{border-color:var(--c,#0084ff);box-shadow:0 0 0 2px rgba(0,132,255,.35)}
.sm-stamps{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}
.sm-stamps button{height:34px;border:1px solid var(--ln);border-radius:8px;background:var(--s2);font-size:18px;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center}
.sm-stamps button img{width:22px;height:22px;object-fit:contain;pointer-events:none;vertical-align:middle}
.sm-acts{display:flex;gap:7px;margin-top:12px}
.sm-acts button{flex:1;height:40px;border-radius:11px;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px}
.sm-acts button.pri{flex:1.4}
.sm-row select option,.sm-row select optgroup{background:#ffffff;color:#111827}
html[data-theme=dark] .sm-row select option,html[data-theme=dark] .sm-row select optgroup{background:#1c212b;color:#f3f4f6}
`;

/**
 * Self-contained browser factory serialized into messenger.js (`createStickerMaker.toString()`).
 * Expects `{ sheet, closeSheet, ic, toast, api, S, c, trackStkUse, sendMedia, drawPanel }`.
 */
function createStickerMaker(dep) {
  const { sheet, closeSheet, ic, toast, api, S, c, trackStkUse, sendMedia, drawPanel } = dep;
  return function openStickerMakerStudio(initialUrl) {
    const GRADS = [
      ['#ff5f6d', '#ffc371'], ['#667eea', '#764ba2'], ['#00c6ff', '#0072ff'], ['#f953c6', '#b91d73'],
      ['#11998e', '#38ef7d'], ['#fc4a1a', '#f7b733'], ['#232526', '#414345'], ['#a18cd1', '#fbc2eb'],
    ];
    const STAMPS = ['🔥', '❤️', '😂', '😎', '💯', '👑', '✨', '⭐', '💥', '🎉', '😍', '🥰', '👍', '🚀', '😈', '💎'];
    const sh = sheet(
      '<div class="sm-head"><h3>' + ic('sticker', 18) + ' Sticker Studio</h3><div class="sm-head-acts">' +
        '<button type="button" class="sm-mini" id="smThemeBtn">' + ic('sun', 13) + ' Light BG</button>' +
        '<button type="button" class="sm-mini" id="smResetBtn">' + ic('restore', 13) + ' Reset</button>' +
        '<button type="button" class="sm-mini" id="smCloseBtn" aria-label="Close">' + ic('close', 15) + '</button>' +
      '</div></div>' +
      '<div class="sm-stage" id="smStage">' +
        '<div class="sm-cv-wrap" id="smCvWrap"><canvas id="smCanvas" width="512" height="512"></canvas></div>' +
        '<div class="sm-hint" id="smHint">Upload an image to start editing</div>' +
      '</div>' +
      '<div class="sm-row" style="margin-bottom:8px">' +
        '<label class="btn" style="width:auto;flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;padding:8px;border-radius:10px;background:var(--s2);font-size:12.5px;font-weight:700;color:var(--tx)">' + ic('upload', 15) + ' Upload Image<input type="file" id="smFileInp" accept="image/png,image/jpeg,image/webp,image/gif" class="hide"></label>' +
        '<button type="button" class="sm-mini" id="smUndoBtn" style="height:36px">' + ic('undo', 14) + ' Undo</button>' +
      '</div>' +
      '<div class="sm-tabs">' +
        '<button type="button" class="on" data-smt="photo">' + ic('image', 14) + ' Photo</button>' +
        '<button type="button" data-smt="bg">' + ic('scissors', 14) + ' Cutout</button>' +
        '<button type="button" data-smt="text">' + ic('type', 14) + ' Text</button>' +
        '<button type="button" data-smt="stamp">' + ic('export', 14) + ' Export</button>' +
      '</div>' +
      '<div class="sm-pane" data-smp="photo">' +
        '<div class="sm-row"><label>Zoom</label><input type="range" id="smScale" min="0.4" max="3" step="0.05" value="1"><span class="sm-val" id="smScaleV">100%</span></div>' +
        '<div class="sm-row"><label>Rotate</label><input type="range" id="smRot" min="-180" max="180" step="1" value="0"><span class="sm-val" id="smRotV">0°</span></div>' +
        '<div class="sm-row"><label>Brightness</label><input type="range" id="smBright" min="50" max="170" step="2" value="100"><span class="sm-val" id="smBrightV">100%</span></div>' +
        '<div class="sm-chips">' +
          '<button type="button" id="smRot90">' + ic('rotateCw', 13) + ' 90°</button>' +
          '<button type="button" id="smFlipH">' + ic('flipH', 13) + ' Flip H</button>' +
          '<button type="button" id="smFlipV">' + ic('flipV', 13) + ' Flip V</button>' +
        '</div>' +
        '<div class="sm-chips" id="smFilters">' +
          '<button type="button" class="on" data-f="none">Normal</button>' +
          '<button type="button" data-f="vivid">Vivid</button>' +
          '<button type="button" data-f="bw">B&W</button>' +
          '<button type="button" data-f="warm">Warm</button>' +
          '<button type="button" data-f="cool">Cool</button>' +
          '<button type="button" data-f="retro">Retro</button>' +
          '<button type="button" data-f="hc">Contrast</button>' +
        '</div>' +
      '</div>' +
      '<div class="sm-pane hide" data-smp="bg">' +
        '<div class="sm-chips">' +
          '<button type="button" id="smAutoBg">' + ic('scissors', 13) + ' Auto Cutout</button>' +
          '<button type="button" id="smSmartEdgeBtn">' + ic('bolt', 13) + ' Solid BG</button>' +
          '<button type="button" id="smPickBtn">' + ic('target', 13) + ' Tap Color</button>' +
          '<button type="button" id="smEraseBtn">' + ic('eraser', 13) + ' Eraser</button>' +
          '<button type="button" id="smKeepBtn">' + ic('brush', 13) + ' Keep Brush</button>' +
          '<button type="button" id="smRestoreBtn">' + ic('restore', 13) + ' Restore</button>' +
        '</div>' +
        '<div class="sm-row"><label>Edge / Tol</label><input type="range" id="smTol" min="8" max="110" step="2" value="38"><span class="sm-val" id="smTolV">38</span></div>' +
        '<div class="sm-row"><label>Brush Size</label><input type="range" id="smBrush" min="8" max="70" step="2" value="28"><span class="sm-val" id="smBrushV">28</span></div>' +
        '<div class="sm-row"><label>Background</label><div class="sm-chips" id="smBgMode">' +
          '<button type="button" class="on" data-bgm="none">None</button>' +
          '<button type="button" data-bgm="solid">Solid</button>' +
          '<button type="button" data-bgm="grad">Gradient</button>' +
          '<button type="button" data-bgm="blur">Blur</button>' +
        '</div></div>' +
        '<div class="sm-row" id="smSolidRow" style="display:none"><label>BG Color</label><input type="color" id="smBgCol" value="#1e293b"><div class="sm-swatches" id="smBgSw">' +
          ['#ffffff', '#000000', '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'].map((col) => '<button type="button" class="sm-sw" style="background:' + col + '" data-col="' + col + '"></button>').join('') +
        '</div></div>' +
        '<div class="sm-row" id="smGradRow" style="display:none"><label>Gradient</label><div class="sm-swatches" id="smGradSw">' +
          GRADS.map((g, i) => '<button type="button" class="sm-sw' + (i === 0 ? ' on' : '') + '" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')" data-gi="' + i + '"></button>').join('') +
        '</div></div>' +
        '<div class="sm-row"><label>Shape</label><div class="sm-chips" id="smShapes">' +
          [['none', 'Square'], ['round', 'Rounded'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star'], ['hex', 'Hex'], ['polaroid', 'Polaroid']].map(([k, l], i) => '<button type="button" class="' + (i === 0 ? 'on' : '') + '" data-sh="' + k + '">' + l + '</button>').join('') +
        '</div></div>' +
        '<div class="sm-row"><label>Outline</label><input type="color" id="smBorderCol" value="#ffffff"><input type="range" id="smBorderW" min="0" max="24" step="1" value="8"><span class="sm-val" id="smBorderWV">8</span></div>' +
      '</div>' +
      '<div class="sm-pane hide" data-smp="text">' +
        '<div class="sm-row"><label>Text</label><input type="text" id="smTxt" class="f" placeholder="English / বাংলা / Hindi…" maxlength="48"></div>' +
        '<div class="sm-row"><label>Font</label><select id="smFont">' +
          '<option value="bold sans-serif">Bold Sans</option>' +
          '<option value="700 \'Hind Siliguri\', sans-serif">Bangla Clean</option>' +
          '<option value="900 Impact, sans-serif">Impact Meme</option>' +
          '<option value="bold Georgia, serif">Classic Serif</option>' +
          '<option value="bold cursive">Playful Script</option>' +
        '</select></div>' +
        '<div class="sm-row"><label>Size</label><input type="range" id="smTxtSz" min="20" max="96" step="2" value="44"><span class="sm-val" id="smTxtSzV">44</span></div>' +
        '<div class="sm-row"><label>Colors</label><input type="color" id="smTxtCol" value="#ffffff"><input type="color" id="smTxtStroke" value="#000000"><select id="smTxtPill" style="max-width:110px"><option value="dark">Dark Pill</option><option value="none">No Pill</option><option value="white">White Pill</option><option value="accent">Accent Pill</option></select></div>' +
        '<div class="sm-row"><label>Rotate</label><input type="range" id="smTxtRot" min="-45" max="45" step="1" value="0"><span class="sm-val" id="smTxtRotV">0°</span></div>' +
        '<div class="sm-chips">' +
          '<button type="button" data-tpos="top">Top</button>' +
          '<button type="button" data-tpos="mid">Center</button>' +
          '<button type="button" data-tpos="bot">Bottom</button>' +
        '</div>' +
      '</div>' +
      '<div class="sm-pane hide" data-smp="stamp">' +
        '<div class="sm-stamps">' + STAMPS.map((em) => '<button type="button" data-stmp="' + em + '" aria-label="' + em + '">' + em + '</button>').join('') + '</div>' +
        '<div class="sm-chips"><button type="button" id="smClearStamps">Clear Stamps</button></div>' +
        '<div class="sm-row"><label>Name</label><input type="text" id="smName" class="f" placeholder="Sticker name" maxlength="40"></div>' +
        '<div class="sm-row"><label>Pack</label><input type="text" id="smPack" class="f" placeholder="My Stickers" value="My Stickers" maxlength="40"></div>' +
        '<div class="sm-row"><label>Size</label><select id="smOutSz"><option value="512x512">512 × 512 (HD)</option><option value="256x256">256 × 256 (Compact)</option><option value="512x384">512 × 384 (Wide)</option></select></div>' +
      '</div>' +
      '<div class="sm-acts">' +
        '<button type="button" class="btn" id="smDlBtn" disabled>' + ic('download', 15) + ' PNG</button>' +
        '<button type="button" class="btn" id="smSaveBtn" disabled>' + ic('check', 15) + ' Save</button>' +
        '<button type="button" class="btn pri" id="smSendBtn" disabled>' + ic('send', 15) + ' Save & Send</button>' +
      '</div>',
      'sm-sheet'
    );

    const cv = sh.querySelector('#smCanvas');
    const cvWrap = sh.querySelector('#smCvWrap');
    const stage = sh.querySelector('#smStage');
    const hint = sh.querySelector('#smHint');
    const dlBtn = sh.querySelector('#smDlBtn');
    const saveBtn = sh.querySelector('#smSaveBtn');
    const sendBtn = sh.querySelector('#smSendBtn');

    const st = {
      origCanvas: null,
      workCanvas: null,
      history: [],
      scale: 1, x: 0, y: 0, rot: 0, flipH: false, flipV: false,
      bright: 100, filter: 'none',
      tool: 'move', tol: 38, brush: 28,
      bgMode: 'none', bgCol: '#1e293b', gradIdx: 0,
      shape: 'none', borderCol: '#ffffff', borderW: 8,
      txt: '', font: 'bold sans-serif', txtSz: 44, txtCol: '#ffffff', txtStroke: '#000000', txtPill: 'dark', txtRot: 0, txtX: 256, txtY: 430,
      stamps: [],
      lightBg: false,
      lastSegMask: null,
      segBusy: false,
    };

    const setReady = (ok) => {
      dlBtn.disabled = !ok; saveBtn.disabled = !ok; sendBtn.disabled = !ok;
    };

    const EM_SPLIT_RE = /((?:[\u{1F1E6}-\u{1F1FF}]{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\u{1F3FB}|\u{1F3FC}|\u{1F3FD}|\u{1F3FE}|\u{1F3FF})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\u{1F3FB}|\u{1F3FC}|\u{1F3FD}|\u{1F3FE}|\u{1F3FF})?)*))/gu;
    const emCode = (str) => {
      const out = [];
      for (const ch of String(str || '')) {
        const cp = ch.codePointAt(0);
        if (cp === 0xfe0f || cp === 0xfe0e) continue;
        out.push(cp.toString(16));
      }
      return out.join('-');
    };
    const splitWithEm = (str) => {
      const s = String(str || '');
      if (!s) return [];
      const E = window.__emj;
      if (E && typeof E.split === 'function') {
        try { return E.split(s); } catch (e) {}
      }
      const parts = [];
      let last = 0;
      EM_SPLIT_RE.lastIndex = 0;
      let m;
      while ((m = EM_SPLIT_RE.exec(s)) !== null) {
        if (m.index > last) parts.push({ e: false, t: s.slice(last, m.index) });
        parts.push({ e: true, t: m[0] });
        last = EM_SPLIT_RE.lastIndex;
      }
      if (last < s.length) parts.push({ e: false, t: s.slice(last) });
      return parts;
    };
    const appleEmUrl = (em) => {
      const E = window.__emj;
      if (E && typeof E.url === 'function') {
        try { const u = E.url(em); if (u) return u; } catch (e) {}
      }
      if (E && typeof E.img === 'function') {
        try {
          const el = E.img(em);
          const src = el && (el.getAttribute('src') || el.src);
          if (src) return src;
        } catch (e) {}
      }
      const code = emCode(em);
      return code ? '/emoji/' + code + '.png' : '';
    };
    const appleEmCache = new Map();
    const getAppleEm = (em, onLoad) => {
      const key = emCode(em);
      if (!key) return null;
      let ent = appleEmCache.get(key);
      if (ent) return ent;
      const url = appleEmUrl(em);
      if (!url) return null;
      const img = new Image();
      ent = { img, ok: false, failed: false, promise: null };
      ent.promise = new Promise((resolve) => {
        img.onload = () => { ent.ok = true; resolve(ent); if (onLoad) onLoad(); };
        img.onerror = () => { ent.failed = true; resolve(ent); if (onLoad) onLoad(); };
      });
      img.src = url;
      appleEmCache.set(key, ent);
      return ent;
    };
    const ensureCanvasEmojis = () => {
      const tasks = [];
      st.stamps.forEach((sm) => {
        const ent = getAppleEm(sm.em, () => { if (cv.isConnected) render(); });
        if (ent && !ent.ok && !ent.failed) tasks.push(ent.promise);
      });
      const txt = String(st.txt || '').trim();
      if (txt) {
        splitWithEm(txt).forEach((seg) => {
          if (!seg.e) return;
          const ent = getAppleEm(seg.t, () => { if (cv.isConnected) render(); });
          if (ent && !ent.ok && !ent.failed) tasks.push(ent.promise);
        });
      }
      return tasks.length ? Promise.all(tasks) : Promise.resolve();
    };
    sh.querySelectorAll('.sm-stamps button[data-stmp]').forEach((b) => {
      const em = b.dataset.stmp;
      const u = appleEmUrl(em);
      if (!u) return;
      const img = new Image();
      img.alt = em;
      img.draggable = false;
      img.onerror = () => { b.textContent = em; };
      img.src = u;
      b.textContent = '';
      b.appendChild(img);
      getAppleEm(em);
    });
    const pushUndo = () => {
      if (!st.workCanvas) return;
      const copy = document.createElement('canvas');
      copy.width = st.workCanvas.width; copy.height = st.workCanvas.height;
      copy.getContext('2d').drawImage(st.workCanvas, 0, 0);
      st.history.push(copy);
      if (st.history.length > 8) st.history.shift();
    };
    const loadImageIntoStudio = (src) => {
      const img = new Image();
      if (/^https?:\/\//i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        const maxSide = 600;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const o = document.createElement('canvas'); o.width = w; o.height = h;
        o.getContext('2d').drawImage(img, 0, 0, w, h);
        const wk = document.createElement('canvas'); wk.width = w; wk.height = h;
        wk.getContext('2d').drawImage(o, 0, 0);
        st.origCanvas = o; st.workCanvas = wk; st.history = [];
        st.lastSegMask = null;
        st.scale = 1; st.x = 0; st.y = 0; st.rot = 0;
        sh.querySelector('#smScale').value = 1; sh.querySelector('#smScaleV').textContent = '100%';
        sh.querySelector('#smRot').value = 0; sh.querySelector('#smRotV').textContent = '0°';
        setReady(true);
        hint.textContent = 'Drag photo, text, or stamps directly on canvas';
        render();
      };
      img.onerror = () => toast('Could not load that image for editing');
      img.src = src;
    };

    const filterStr = () => {
      const b = 'brightness(' + st.bright + '%)';
      if (st.filter === 'vivid') return b + ' saturate(1.55) contrast(1.12)';
      if (st.filter === 'bw') return b + ' grayscale(1)';
      if (st.filter === 'warm') return b + ' sepia(0.32) saturate(1.25)';
      if (st.filter === 'cool') return b + ' hue-rotate(185deg) saturate(1.15)';
      if (st.filter === 'retro') return b + ' sepia(0.55) contrast(0.95)';
      if (st.filter === 'hc') return b + ' contrast(1.45) saturate(1.15)';
      return b;
    };

    const traceShape = (c2, w, h, shape, pad) => {
      const x = pad, y = pad, sw = w - pad * 2, shh = h - pad * 2, cx = w / 2, cy = h / 2;
      c2.beginPath();
      if (shape === 'circle') {
        c2.ellipse(cx, cy, sw / 2, shh / 2, 0, 0, Math.PI * 2);
      } else if (shape === 'round') {
        c2.roundRect(x, y, sw, shh, Math.min(sw, shh) * 0.16);
      } else if (shape === 'heart') {
        const r = Math.min(sw, shh) * 0.48;
        c2.moveTo(cx, cy + r * 0.85);
        c2.bezierCurveTo(cx - r * 1.15, cy + r * 0.15, cx - r * 1.1, cy - r * 0.85, cx, cy - r * 0.28);
        c2.bezierCurveTo(cx + r * 1.1, cy - r * 0.85, cx + r * 1.15, cy + r * 0.15, cx, cy + r * 0.85);
      } else if (shape === 'star') {
        const outer = Math.min(sw, shh) * 0.48, inner = outer * 0.46;
        for (let i = 0; i < 10; i++) {
          const ang = (Math.PI / 5) * i - Math.PI / 2;
          const rr = i % 2 === 0 ? outer : inner;
          const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
          if (i === 0) c2.moveTo(px, py); else c2.lineTo(px, py);
        }
        c2.closePath();
      } else if (shape === 'hex') {
        const r = Math.min(sw, shh) * 0.48;
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
          if (i === 0) c2.moveTo(px, py); else c2.lineTo(px, py);
        }
        c2.closePath();
      } else {
        c2.rect(x, y, sw, shh);
      }
    };

    const renderToCanvas = (targetCanvas, outW, outH) => {
      const c2 = targetCanvas.getContext('2d');
      targetCanvas.width = outW; targetCanvas.height = outH;
      const sx = outW / 512, sy = outH / 512;
      c2.clearRect(0, 0, outW, outH);
      if (!st.workCanvas) return;

      const pad = st.shape === 'polaroid' ? 18 * sx : (st.borderW > 0 ? st.borderW * sx : 0);
      c2.save();
      if (st.shape === 'polaroid') {
        c2.fillStyle = '#ffffff';
        c2.beginPath(); c2.roundRect(14 * sx, 14 * sy, outW - 28 * sx, outH - 28 * sy, 14 * sx); c2.fill();
        c2.beginPath(); c2.rect(30 * sx, 30 * sy, outW - 60 * sx, outH - 115 * sy); c2.clip();
      } else if (st.shape !== 'none') {
        traceShape(c2, outW, outH, st.shape, pad);
        c2.clip();
      }

      if (st.bgMode === 'solid') {
        c2.fillStyle = st.bgCol;
        c2.fillRect(0, 0, outW, outH);
      } else if (st.bgMode === 'grad') {
        const g = GRADS[st.gradIdx] || GRADS[0];
        const gr = c2.createLinearGradient(0, 0, outW, outH);
        gr.addColorStop(0, g[0]); gr.addColorStop(1, g[1]);
        c2.fillStyle = gr;
        c2.fillRect(0, 0, outW, outH);
      } else if (st.bgMode === 'blur' && st.origCanvas) {
        c2.save();
        c2.filter = 'blur(16px) brightness(0.9)';
        const r = Math.max(outW / st.origCanvas.width, outH / st.origCanvas.height);
        const bw = st.origCanvas.width * r, bh = st.origCanvas.height * r;
        c2.drawImage(st.origCanvas, (outW - bw) / 2, (outH - bh) / 2, bw, bh);
        c2.restore();
      }

      const fitR = Math.min((outW - pad * 2) / st.workCanvas.width, (outH - pad * 2) / st.workCanvas.height);
      const dw = st.workCanvas.width * fitR * st.scale;
      const dh = st.workCanvas.height * fitR * st.scale;
      c2.save();
      c2.translate(outW / 2 + st.x * sx, outH / 2 + st.y * sy);
      c2.rotate((st.rot * Math.PI) / 180);
      c2.scale(st.flipH ? -1 : 1, st.flipV ? -1 : 1);
      if (st.borderW > 0 && st.bgMode === 'none' && st.shape === 'none') {
        const bw = Math.max(1, st.borderW * sx * 0.78);
        const tmp = document.createElement('canvas');
        tmp.width = Math.max(1, Math.round(st.workCanvas.width));
        tmp.height = Math.max(1, Math.round(st.workCanvas.height));
        const tc = tmp.getContext('2d');
        tc.drawImage(st.workCanvas, 0, 0);
        const tid = tc.getImageData(0, 0, tmp.width, tmp.height);
        const td = tid.data;
        const br = parseInt(st.borderCol.slice(1, 3), 16) || 255;
        const bg = parseInt(st.borderCol.slice(3, 5), 16) || 255;
        const bb = parseInt(st.borderCol.slice(5, 7), 16) || 255;
        for (let i = 0; i < td.length; i += 4) {
          if (td[i + 3] > 110) {
            td[i] = br; td[i + 1] = bg; td[i + 2] = bb; td[i + 3] = 255;
          } else {
            td[i + 3] = 0;
          }
        }
        tc.putImageData(tid, 0, 0);
        c2.filter = 'none';
        const rings = bw > 8 ? [bw * 0.5, bw] : [bw];
        const steps = 20;
        rings.forEach((rad) => {
          for (let k = 0; k < steps; k++) {
            const ang = (Math.PI * 2 * k) / steps;
            c2.drawImage(tmp, -dw / 2 + Math.cos(ang) * rad, -dh / 2 + Math.sin(ang) * rad, dw, dh);
          }
        });
      }
      c2.filter = filterStr();
      c2.drawImage(st.workCanvas, -dw / 2, -dh / 2, dw, dh);
      c2.restore();
      c2.restore();

      if (st.borderW > 0 && st.shape !== 'none' && st.shape !== 'polaroid') {
        c2.save();
        traceShape(c2, outW, outH, st.shape, pad);
        c2.lineWidth = st.borderW * sx;
        c2.strokeStyle = st.borderCol;
        c2.stroke();
        c2.restore();
      } else if (st.borderW > 0 && st.shape === 'none' && st.bgMode !== 'none') {
        c2.save();
        c2.lineWidth = st.borderW * sx;
        c2.strokeStyle = st.borderCol;
        c2.strokeRect(pad / 2, pad / 2, outW - pad, outH - pad);
        c2.restore();
      }

      st.stamps.forEach((sm) => {
        const drawSz = sm.size * sx;
        const cx = sm.x * sx, cy = sm.y * sy;
        const ent = getAppleEm(sm.em, () => { if (cv.isConnected) render(); });
        c2.save();
        if (ent && ent.ok && ent.img.naturalWidth > 0) {
          c2.drawImage(ent.img, cx - drawSz / 2, cy - drawSz / 2, drawSz, drawSz);
        } else if (!ent || ent.failed) {
          c2.font = Math.round(drawSz) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
          c2.textAlign = 'center'; c2.textBaseline = 'middle';
          c2.fillText(sm.em, cx, cy);
        }
        c2.restore();
      });

      const txt = String(st.txt || '').trim();
      if (txt) {
        c2.save();
        c2.translate(st.txtX * sx, st.txtY * sy);
        c2.rotate((st.txtRot * Math.PI) / 180);
        const fsz = Math.round(st.txtSz * sx);
        c2.font = st.font.replace(/^(bold|700|900)\s+/i, '$1 ' + fsz + 'px ');
        if (!/px/i.test(c2.font)) c2.font = 'bold ' + fsz + 'px sans-serif';
        c2.textBaseline = 'middle';
        const segs = splitWithEm(txt);
        const emBox = fsz * 1.08;
        const emPad = fsz * 0.04;
        let tw = 0;
        const widths = segs.map((seg) => {
          const w = seg.e ? emBox : c2.measureText(seg.t).width;
          tw += w;
          return w;
        });
        if (st.txtPill !== 'none') {
          c2.fillStyle = st.txtPill === 'white' ? 'rgba(255,255,255,0.92)' : st.txtPill === 'accent' ? 'rgba(0,132,255,0.9)' : 'rgba(0,0,0,0.72)';
          c2.beginPath(); c2.roundRect(-tw / 2 - 18 * sx, -fsz * 0.72, tw + 36 * sx, fsz * 1.44, 16 * sx); c2.fill();
        }
        let xPos = -tw / 2;
        c2.textAlign = 'left';
        c2.lineJoin = 'round';
        segs.forEach((seg, idx) => {
          const w = widths[idx];
          if (seg.e) {
            const ent = getAppleEm(seg.t, () => { if (cv.isConnected) render(); });
            if (ent && ent.ok && ent.img.naturalWidth > 0) {
              const s = emBox - emPad * 2;
              c2.drawImage(ent.img, xPos + emPad, -s / 2, s, s);
            } else if (!ent || ent.failed) {
              c2.save();
              c2.font = Math.round(fsz) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
              c2.textAlign = 'center';
              c2.fillText(seg.t, xPos + w / 2, 0);
              c2.restore();
            }
          } else if (seg.t) {
            if (st.txtPill === 'none') {
              c2.lineWidth = Math.max(3, fsz * 0.14);
              c2.strokeStyle = st.txtStroke;
              c2.strokeText(seg.t, xPos, 0);
            }
            c2.fillStyle = st.txtCol;
            c2.fillText(seg.t, xPos, 0);
          }
          xPos += w;
        });
        c2.restore();
      }
    };

    const render = () => renderToCanvas(cv, 512, 512);

    const removeSmallIslands = (imgd, w, h, keepRatio) => {
      const d = imgd.data;
      const n = w * h;
      const labels = new Int32Array(n);
      const queue = new Int32Array(n);
      const areas = [0];
      let comp = 0;
      let maxArea = 0;
      for (let p = 0; p < n; p++) {
        if (labels[p] || d[p * 4 + 3] <= 45) continue;
        comp++;
        let head = 0, tail = 0;
        queue[tail++] = p;
        labels[p] = comp;
        while (head < tail) {
          const cur = queue[head++];
          const x = cur % w;
          const y = (cur - x) / w;
          if (x > 0 && !labels[cur - 1] && d[(cur - 1) * 4 + 3] > 45) { labels[cur - 1] = comp; queue[tail++] = cur - 1; }
          if (x + 1 < w && !labels[cur + 1] && d[(cur + 1) * 4 + 3] > 45) { labels[cur + 1] = comp; queue[tail++] = cur + 1; }
          if (y > 0 && !labels[cur - w] && d[(cur - w) * 4 + 3] > 45) { labels[cur - w] = comp; queue[tail++] = cur - w; }
          if (y + 1 < h && !labels[cur + w] && d[(cur + w) * 4 + 3] > 45) { labels[cur + w] = comp; queue[tail++] = cur + w; }
        }
        areas.push(tail);
        if (tail > maxArea) maxArea = tail;
      }
      if (!maxArea) return;
      const minKeep = Math.max(120, Math.round(maxArea * (keepRatio || 0.04)));
      for (let p = 0; p < n; p++) {
        const cid = labels[p];
        const ai = p * 4 + 3;
        if (!cid) {
          if (d[ai] < 24) d[ai] = 0;
          continue;
        }
        if (areas[cid] < minKeep) d[ai] = 0;
      }
    };

    const knockOutColor = (seedPts, tol) => {
      if (!st.workCanvas) return;
      pushUndo();
      const wc = st.workCanvas;
      const w = wc.width, h = wc.height;
      const wctx = wc.getContext('2d');
      const imgd = wctx.getImageData(0, 0, w, h);
      const d = imgd.data;
      const vis = new Uint8Array(w * h);
      const dist = (i, r, g, b) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);
      const stack = [];
      seedPts.forEach(([sx, sy]) => {
        const px = Math.min(Math.max(Math.round(sx), 0), w - 1);
        const py = Math.min(Math.max(Math.round(sy), 0), h - 1);
        const idx = (py * w + px) * 4;
        if (d[idx + 3] < 20) return;
        stack.push([px, py, d[idx], d[idx + 1], d[idx + 2]]);
      });
      const thr = tol * 2.6;
      while (stack.length) {
        const [px, py, sr, sg, sb] = stack.pop();
        const p = py * w + px;
        if (vis[p]) continue;
        vis[p] = 1;
        const i = p * 4;
        if (d[i + 3] === 0) continue;
        if (dist(i, sr, sg, sb) > thr) continue;
        d[i + 3] = 0;
        if (px > 0) stack.push([px - 1, py, sr, sg, sb]);
        if (px + 1 < w) stack.push([px + 1, py, sr, sg, sb]);
        if (py > 0) stack.push([px, py - 1, sr, sg, sb]);
        if (py + 1 < h) stack.push([px, py + 1, sr, sg, sb]);
      }
      removeSmallIslands(imgd, w, h, 0.015);
      wctx.putImageData(imgd, 0, 0);
      render();
    };

    const getPersonSegmenter = () => {
      if (!window.__atSegPromise) {
        window.__atSegPromise = (async () => {
          const mp = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
          const vision = await mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
          return await mp.ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        })().catch((err) => {
          window.__atSegPromise = null;
          throw err;
        });
      }
      return window.__atSegPromise;
    };

    const applySegMaskToWork = (maskObj, tol) => {
      if (!st.origCanvas || !st.workCanvas || !maskObj) return;
      const w = st.origCanvas.width, h = st.origCanvas.height;
      const mw = maskObj.w, mh = maskObj.h, md = maskObj.data;
      const wk = st.workCanvas;
      wk.width = w; wk.height = h;
      const wctx = wk.getContext('2d');
      wctx.drawImage(st.origCanvas, 0, 0);
      const imgd = wctx.getImageData(0, 0, w, h);
      const d = imgd.data;
      const thr = 0.25 + ((Math.min(110, Math.max(8, tol)) - 8) / 102) * 0.45;
      const band = 0.14;
      const lo = Math.max(0, thr - band);
      const hi = Math.min(1, thr + band);
      const invRange = 1 / Math.max(0.01, hi - lo);
      for (let y = 0; y < h; y++) {
        const fy = ((y + 0.5) / h) * mh - 0.5;
        const y0 = Math.max(0, Math.min(mh - 1, Math.floor(fy)));
        const y1 = Math.min(mh - 1, y0 + 1);
        const wy = Math.max(0, Math.min(1, fy - y0));
        for (let x = 0; x < w; x++) {
          const fx = ((x + 0.5) / w) * mw - 0.5;
          const x0 = Math.max(0, Math.min(mw - 1, Math.floor(fx)));
          const x1 = Math.min(mw - 1, x0 + 1);
          const wx = Math.max(0, Math.min(1, fx - x0));
          const top = md[y0 * mw + x0] * (1 - wx) + md[y0 * mw + x1] * wx;
          const bot = md[y1 * mw + x0] * (1 - wx) + md[y1 * mw + x1] * wx;
          const fg = top * (1 - wy) + bot * wy;
          let a = (fg - lo) * invRange;
          a = a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a);
          d[(y * w + x) * 4 + 3] = Math.round(a * 255);
        }
      }
      removeSmallIslands(imgd, w, h, 0.04);
      wctx.putImageData(imgd, 0, 0);
      render();
    };

    const runPersonCutout = async () => {
      if (!st.origCanvas || !st.workCanvas) return toast('Upload an image first');
      if (st.segBusy) return;
      const btn = sh.querySelector('#smAutoBg');
      const oldHtml = btn ? btn.innerHTML : '';
      st.segBusy = true;
      if (btn) { btn.disabled = true; btn.innerHTML = ic('clock', 13) + ' Cutting out…'; }
      hint.textContent = 'Detecting full body, face, hair, hands & clothes…';
      try {
        if (!st.lastSegMask) {
          const segmenter = await getPersonSegmenter();
          const res = segmenter.segment(st.origCanvas);
          try {
            const masks = res && res.confidenceMasks;
            if (!masks || !masks.length) throw new Error('No segmentation mask');
            const bgMask = masks[0];
            const mw = bgMask.width, mh = bgMask.height;
            const bgArr = bgMask.getAsFloat32Array();
            const fgArr = new Float32Array(mw * mh);
            for (let i = 0; i < fgArr.length; i++) {
              const v = 1 - bgArr[i];
              fgArr[i] = v < 0 ? 0 : v > 1 ? 1 : v;
            }
            st.lastSegMask = { w: mw, h: mh, data: fgArr };
          } finally {
            if (res && res.confidenceMasks) {
              res.confidenceMasks.forEach((m) => { try { if (m && m.close) m.close(); } catch (e) {} });
            }
            if (res && res.close) { try { res.close(); } catch (e) {} }
          }
        }
        pushUndo();
        applySegMaskToWork(st.lastSegMask, st.tol);
        hint.textContent = 'Cutout done! Adjust Edge/Tol & re-tap, or use Eraser / Keep Brush.';
      } catch (err) {
        const w = st.workCanvas.width, h = st.workCanvas.height;
        knockOutColor([[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]], st.tol);
        hint.textContent = 'AI cutout unavailable offline — used Solid BG edge cutout.';
        toast('AI cutout offline, used Solid BG fallback');
      } finally {
        st.segBusy = false;
        if (btn) { btn.disabled = false; btn.innerHTML = oldHtml || (ic('scissors', 13) + ' Auto Cutout'); }
      }
    };

    const canvasPt = (e) => {
      const rect = cv.getBoundingClientRect();
      return [(e.clientX - rect.left) * (512 / rect.width), (e.clientY - rect.top) * (512 / rect.height)];
    };
    const canvasToWorkPt = (cx, cy) => {
      if (!st.workCanvas) return null;
      const pad = st.shape === 'polaroid' ? 18 : (st.borderW > 0 ? st.borderW : 0);
      const fitR = Math.min((512 - pad * 2) / st.workCanvas.width, (512 - pad * 2) / st.workCanvas.height);
      const sc = fitR * st.scale;
      const dx = cx - (256 + st.x), dy = cy - (256 + st.y);
      const rad = (-st.rot * Math.PI) / 180;
      const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
      const ux = st.flipH ? -rx : rx;
      const uy = st.flipV ? -ry : ry;
      return [ux / sc + st.workCanvas.width / 2, uy / sc + st.workCanvas.height / 2];
    };

    let drag = null;
    cv.addEventListener('pointerdown', (e) => {
      if (!st.workCanvas) return;
      const [cx, cy] = canvasPt(e);
      if (st.tool === 'pick') {
        const wp = canvasToWorkPt(cx, cy);
        if (wp) knockOutColor([wp], st.tol);
        st.tool = 'move';
        cvWrap.className = 'sm-cv-wrap';
        sh.querySelector('#smPickBtn').classList.remove('on');
        hint.textContent = 'Background color removed!';
        return;
      }
      if (st.tool === 'erase') {
        pushUndo();
        drag = { kind: 'erase' };
        cv.setPointerCapture(e.pointerId);
        const wp = canvasToWorkPt(cx, cy);
        if (wp) {
          const wc = st.workCanvas.getContext('2d');
          wc.save(); wc.globalCompositeOperation = 'destination-out';
          wc.beginPath(); wc.arc(wp[0], wp[1], st.brush, 0, Math.PI * 2); wc.fill(); wc.restore();
          render();
        }
        return;
      }
      if (st.tool === 'keep' && st.origCanvas) {
        pushUndo();
        drag = { kind: 'keep' };
        cv.setPointerCapture(e.pointerId);
        const wp = canvasToWorkPt(cx, cy);
        if (wp) {
          const wc = st.workCanvas.getContext('2d');
          wc.save(); wc.beginPath(); wc.arc(wp[0], wp[1], st.brush, 0, Math.PI * 2); wc.clip();
          wc.drawImage(st.origCanvas, 0, 0); wc.restore();
          render();
        }
        return;
      }
      for (let i = st.stamps.length - 1; i >= 0; i--) {
        const sm = st.stamps[i];
        if (Math.hypot(cx - sm.x, cy - sm.y) < sm.size * 0.65) {
          drag = { kind: 'stamp', i, ox: cx - sm.x, oy: cy - sm.y };
          cv.setPointerCapture(e.pointerId);
          return;
        }
      }
      if (st.txt.trim() && Math.abs(cy - st.txtY) < Math.max(36, st.txtSz) && Math.abs(cx - st.txtX) < 180) {
        drag = { kind: 'text', ox: cx - st.txtX, oy: cy - st.txtY };
        cv.setPointerCapture(e.pointerId);
        return;
      }
      drag = { kind: 'img', ox: cx - st.x, oy: cy - st.y };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drag || !st.workCanvas) return;
      const [cx, cy] = canvasPt(e);
      if (drag.kind === 'erase') {
        const wp = canvasToWorkPt(cx, cy);
        if (wp) {
          const wc = st.workCanvas.getContext('2d');
          wc.save(); wc.globalCompositeOperation = 'destination-out';
          wc.beginPath(); wc.arc(wp[0], wp[1], st.brush, 0, Math.PI * 2); wc.fill(); wc.restore();
          render();
        }
      } else if (drag.kind === 'keep' && st.origCanvas) {
        const wp = canvasToWorkPt(cx, cy);
        if (wp) {
          const wc = st.workCanvas.getContext('2d');
          wc.save(); wc.beginPath(); wc.arc(wp[0], wp[1], st.brush, 0, Math.PI * 2); wc.clip();
          wc.drawImage(st.origCanvas, 0, 0); wc.restore();
          render();
        }
      } else if (drag.kind === 'stamp') {
        st.stamps[drag.i].x = cx - drag.ox; st.stamps[drag.i].y = cy - drag.oy; render();
      } else if (drag.kind === 'text') {
        st.txtX = cx - drag.ox; st.txtY = cy - drag.oy; render();
      } else if (drag.kind === 'img') {
        st.x = cx - drag.ox; st.y = cy - drag.oy; render();
      }
    });
    const endDrag = () => { drag = null; };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);

    sh.querySelector('#smCloseBtn').onclick = () => closeSheet();
    sh.querySelector('#smThemeBtn').onclick = (e) => {
      st.lightBg = !st.lightBg;
      stage.classList.toggle('light', st.lightBg);
      e.currentTarget.innerHTML = ic(st.lightBg ? 'moon' : 'sun', 13) + (st.lightBg ? ' Dark BG' : ' Light BG');
    };
    sh.querySelector('#smUndoBtn').onclick = () => {
      if (!st.history.length) return toast('Nothing to undo');
      st.workCanvas = st.history.pop();
      render();
    };
    sh.querySelector('#smResetBtn').onclick = () => {
      if (st.origCanvas) {
        st.workCanvas.width = st.origCanvas.width; st.workCanvas.height = st.origCanvas.height;
        st.workCanvas.getContext('2d').drawImage(st.origCanvas, 0, 0);
      }
      st.scale = 1; st.x = 0; st.y = 0; st.rot = 0; st.flipH = false; st.flipV = false;
      st.bright = 100; st.filter = 'none'; st.bgMode = 'none'; st.shape = 'none'; st.borderW = 8;
      st.txt = ''; st.txtX = 256; st.txtY = 430; st.txtRot = 0; st.stamps = [];
      sh.querySelector('#smScale').value = 1; sh.querySelector('#smScaleV').textContent = '100%';
      sh.querySelector('#smRot').value = 0; sh.querySelector('#smRotV').textContent = '0°';
      sh.querySelector('#smBright').value = 100; sh.querySelector('#smBrightV').textContent = '100%';
      sh.querySelector('#smTxt').value = '';
      sh.querySelector('#smBorderW').value = 8; sh.querySelector('#smBorderWV').textContent = '8';
      render();
    };
    sh.querySelector('#smFileInp').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = (ev) => loadImageIntoStudio(ev.target.result);
      fr.readAsDataURL(f);
    };
    sh.querySelectorAll('[data-smt]').forEach((b) => {
      b.onclick = () => {
        sh.querySelectorAll('[data-smt]').forEach((x) => x.classList.toggle('on', x === b));
        sh.querySelectorAll('[data-smp]').forEach((p) => p.classList.toggle('hide', p.dataset.smp !== b.dataset.smt));
      };
    });
    const bindRange = (id, key, fmt, vid) => {
      sh.querySelector(id).oninput = (e) => {
        st[key] = Number(e.target.value);
        if (vid) sh.querySelector(vid).textContent = fmt ? fmt(st[key]) : String(st[key]);
        render();
      };
    };
    bindRange('#smScale', 'scale', (v) => Math.round(v * 100) + '%', '#smScaleV');
    bindRange('#smRot', 'rot', (v) => v + '°', '#smRotV');
    bindRange('#smBright', 'bright', (v) => v + '%', '#smBrightV');
    bindRange('#smTol', 'tol', (v) => String(v), '#smTolV');
    bindRange('#smBrush', 'brush', (v) => String(v), '#smBrushV');
    bindRange('#smBorderW', 'borderW', (v) => String(v), '#smBorderWV');
    bindRange('#smTxtSz', 'txtSz', (v) => String(v), '#smTxtSzV');
    bindRange('#smTxtRot', 'txtRot', (v) => v + '°', '#smTxtRotV');
    sh.querySelector('#smRot90').onclick = () => { st.rot = ((st.rot + 90 + 180) % 360) - 180; sh.querySelector('#smRot').value = st.rot; sh.querySelector('#smRotV').textContent = st.rot + '°'; render(); };
    sh.querySelector('#smFlipH').onclick = (e) => { st.flipH = !st.flipH; e.currentTarget.classList.toggle('on', st.flipH); render(); };
    sh.querySelector('#smFlipV').onclick = (e) => { st.flipV = !st.flipV; e.currentTarget.classList.toggle('on', st.flipV); render(); };
    sh.querySelectorAll('#smFilters [data-f]').forEach((b) => {
      b.onclick = () => { sh.querySelectorAll('#smFilters [data-f]').forEach((x) => x.classList.toggle('on', x === b)); st.filter = b.dataset.f; render(); };
    });
    sh.querySelector('#smAutoBg').onclick = () => { runPersonCutout(); };
    sh.querySelector('#smSmartEdgeBtn').onclick = () => {
      if (!st.workCanvas) return toast('Upload an image first');
      const w = st.workCanvas.width, h = st.workCanvas.height;
      knockOutColor([[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]], st.tol);
      hint.textContent = 'Solid BG removed! Adjust Edge/Tol or use Eraser / Keep Brush.';
    };
    const pickBtn = sh.querySelector('#smPickBtn');
    const eraseBtn = sh.querySelector('#smEraseBtn');
    const keepBtn = sh.querySelector('#smKeepBtn');
    const syncBrushBtns = () => {
      pickBtn.classList.toggle('on', st.tool === 'pick');
      eraseBtn.classList.toggle('on', st.tool === 'erase');
      keepBtn.classList.toggle('on', st.tool === 'keep');
      cvWrap.className = st.tool === 'pick' ? 'sm-cv-wrap tool-pick' : st.tool === 'erase' ? 'sm-cv-wrap tool-erase' : st.tool === 'keep' ? 'sm-cv-wrap tool-keep' : 'sm-cv-wrap';
    };
    pickBtn.onclick = () => {
      st.tool = st.tool === 'pick' ? 'move' : 'pick';
      syncBrushBtns();
      hint.textContent = st.tool === 'pick' ? 'Tap the background color you want to erase' : 'Drag photo, text, or stamps directly on canvas';
    };
    eraseBtn.onclick = () => {
      st.tool = st.tool === 'erase' ? 'move' : 'erase';
      syncBrushBtns();
      hint.textContent = st.tool === 'erase' ? 'Draw over areas to erase (use Undo if needed)' : 'Drag photo, text, or stamps directly on canvas';
    };
    keepBtn.onclick = () => {
      st.tool = st.tool === 'keep' ? 'move' : 'keep';
      syncBrushBtns();
      hint.textContent = st.tool === 'keep' ? 'Paint back any missed face, hand, hair, leg, or clothes' : 'Drag photo, text, or stamps directly on canvas';
    };
    sh.querySelector('#smRestoreBtn').onclick = () => {
      if (!st.origCanvas) return;
      pushUndo();
      st.workCanvas.width = st.origCanvas.width; st.workCanvas.height = st.origCanvas.height;
      st.workCanvas.getContext('2d').drawImage(st.origCanvas, 0, 0);
      render();
    };
    sh.querySelectorAll('#smBgMode [data-bgm]').forEach((b) => {
      b.onclick = () => {
        sh.querySelectorAll('#smBgMode [data-bgm]').forEach((x) => x.classList.toggle('on', x === b));
        st.bgMode = b.dataset.bgm;
        sh.querySelector('#smSolidRow').style.display = st.bgMode === 'solid' ? 'flex' : 'none';
        sh.querySelector('#smGradRow').style.display = st.bgMode === 'grad' ? 'flex' : 'none';
        render();
      };
    });
    sh.querySelector('#smBgCol').oninput = (e) => { st.bgCol = e.target.value; render(); };
    sh.querySelectorAll('#smBgSw [data-col]').forEach((b) => {
      b.onclick = () => { st.bgCol = b.dataset.col; sh.querySelector('#smBgCol').value = st.bgCol; render(); };
    });
    sh.querySelectorAll('#smGradSw [data-gi]').forEach((b) => {
      b.onclick = () => { sh.querySelectorAll('#smGradSw [data-gi]').forEach((x) => x.classList.toggle('on', x === b)); st.gradIdx = Number(b.dataset.gi); render(); };
    });
    sh.querySelectorAll('#smShapes [data-sh]').forEach((b) => {
      b.onclick = () => { sh.querySelectorAll('#smShapes [data-sh]').forEach((x) => x.classList.toggle('on', x === b)); st.shape = b.dataset.sh; render(); };
    });
    sh.querySelector('#smBorderCol').oninput = (e) => { st.borderCol = e.target.value; render(); };
    sh.querySelector('#smTxt').oninput = (e) => { st.txt = e.target.value; render(); };
    sh.querySelector('#smFont').onchange = (e) => { st.font = e.target.value; render(); };
    sh.querySelector('#smTxtCol').oninput = (e) => { st.txtCol = e.target.value; render(); };
    sh.querySelector('#smTxtStroke').oninput = (e) => { st.txtStroke = e.target.value; render(); };
    sh.querySelector('#smTxtPill').onchange = (e) => { st.txtPill = e.target.value; render(); };
    sh.querySelectorAll('[data-tpos]').forEach((b) => {
      b.onclick = () => { st.txtX = 256; st.txtY = b.dataset.tpos === 'top' ? 76 : b.dataset.tpos === 'mid' ? 256 : 436; render(); };
    });
    sh.querySelectorAll('[data-stmp]').forEach((b) => {
      b.onclick = () => {
        st.stamps.push({ em: b.dataset.stmp, x: 140 + ((st.stamps.length * 42) % 240), y: 120 + ((st.stamps.length * 36) % 200), size: 68 });
        render();
        hint.textContent = 'Drag stamp anywhere on canvas';
      };
    });
    sh.querySelector('#smClearStamps').onclick = () => { st.stamps = []; render(); };

    const exportDataUrl = async () => {
      await ensureCanvasEmojis();
      const [ow, oh] = sh.querySelector('#smOutSz').value.split('x').map(Number);
      const out = document.createElement('canvas');
      renderToCanvas(out, ow || 512, oh || 512);
      return out.toDataURL('image/png');
    };
    dlBtn.onclick = async () => {
      if (!st.workCanvas) return;
      dlBtn.disabled = true;
      try {
        const a = document.createElement('a');
        a.href = await exportDataUrl();
        a.download = (sh.querySelector('#smName').value.trim() || 'sticker').replace(/[^a-z0-9_-]+/gi, '_') + '.png';
        a.click();
        toast('PNG downloaded');
      } finally {
        dlBtn.disabled = !st.workCanvas;
      }
    };
    const doSave = async (andSend) => {
      if (!st.workCanvas) return toast('Upload an image first');
      saveBtn.disabled = true; sendBtn.disabled = true;
      sendBtn.textContent = 'Saving…';
      try {
        const dataUrl = await exportDataUrl();
        const nm = sh.querySelector('#smName').value.trim() || st.txt.trim() || 'Custom Sticker';
        const pk = sh.querySelector('#smPack').value.trim() || 'My Stickers';
        const res = await api('/api/chat/custom-sticker', { name: nm, pack: pk, url: dataUrl });
        const j = await api('/api/chat/stickers');
        S.lib = j;
        closeSheet();
        toast('Sticker saved!');
        if (res && res.item && andSend) {
          trackStkUse(res.item.id);
          await sendMedia({ stickerId: res.item.id });
        } else {
          c.panel = true; c.pt = 'stk'; c.favOnly = false; c.pk = 0; drawPanel();
        }
      } catch (e) {
        toast(e.message || 'Save failed');
        saveBtn.disabled = false; sendBtn.disabled = false;
        sendBtn.innerHTML = ic('send', 15) + ' Save & Send';
      }
    };
    saveBtn.onclick = () => doSave(false);
    sendBtn.onclick = () => doSave(true);

    if (initialUrl) loadImageIntoStudio(initialUrl);
    else render();
  };
}

function mountStickerRoutes(app, ctx) {
  const {
    DATA_DIR,
    requireAuth,
    sameOriginGuard,
    mediaLib,
    loadJson,
    saveJson,
    saveDataUrl,
    removeUpload,
    loadMedia,
    fail,
  } = ctx;

  const CUSTOM_STICKERS_FILE = path.join(DATA_DIR, 'custom_stickers.json');
  const STICKER_PREFS_FILE = path.join(DATA_DIR, 'sticker-prefs.json');

  app.get('/api/chat/stickers', requireAuth, (req, res) => {
    const uname = req.user.username.toLowerCase();
    const customPacks = new Map();
    const regularPacks = new Map();
    const customIds = [];
    mediaLib.sticker.forEach((s) => {
      if (s.custom) {
        if (s.owner && s.owner !== uname && req.user.role !== 'admin') return;
        customIds.push(s.id);
        const pk = s.pack || 'My Stickers';
        if (!customPacks.has(pk)) customPacks.set(pk, []);
        customPacks.get(pk).push({ id: s.id, url: s.url, emoji: s.emoji, name: s.name, folder: s.folder || '', tags: s.tags, custom: true, createdAt: Number(s.createdAt) || 0 });
        return;
      }
      if (!regularPacks.has(s.pack)) regularPacks.set(s.pack, []);
      regularPacks.get(s.pack).push({ id: s.id, url: s.url, emoji: s.emoji, name: s.name, folder: s.folder || '', tags: s.tags });
    });
    const orderedCustom = [...customPacks].map(([name, items]) => ({
      name,
      custom: true,
      items: items.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    }));
    const orderedRegular = [...regularPacks].map(([name, items]) => ({ name, items }));
    res.set('Cache-Control', 'private, max-age=60');
    res.json({
      packs: [...orderedCustom, ...orderedRegular],
      customIds: customIds.reverse(),
    });
  });

  app.get('/api/chat/sticker-prefs', requireAuth, (req, res) => {
    res.json(getUserStickerPrefs(req.user.username, loadJson, STICKER_PREFS_FILE));
  });

  app.post('/api/chat/sticker-prefs', requireAuth, sameOriginGuard, (req, res) => {
    try {
      const key = req.user.username.toLowerCase();
      const body = req.body || {};
      const all = loadJson(STICKER_PREFS_FILE, {});
      const cur = getUserStickerPrefs(key, loadJson, STICKER_PREFS_FILE);
      if (Array.isArray(body.favorites)) {
        const seen = new Set();
        cur.favorites = [];
        for (const raw of body.favorites.slice(0, 150)) {
          const ref = typeof raw === 'string'
            ? sanitizeStickerRef({ id: raw }, mediaLib)
            : sanitizeStickerRef(raw, mediaLib);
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
}

module.exports = {
  STICKER_CSS,
  STICKER_STAMPS,
  STICKER_GRADS,
  BUILTIN_STICKERS,
  MEDIA_DIRS,
  mkId,
  normMedia,
  flattenMedia,
  ALLOWED_STK_MIMES,
  isSafeStickerUrl,
  sanitizeStickerRef,
  getUserStickerPrefs,
  createStickerMaker,
  mountStickerRoutes,
};