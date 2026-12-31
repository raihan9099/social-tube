'use strict';

/**
 * games.js — the Games hub + game loader.
 * server.js-এ শুধু এক লাইন:
 *   require('./games.js')(app, { requireAuth, findUser, addMoney, walletOf, brief, logActivity, withEmoji, settings, chats, threadKey, bump, persistChats });
 *
 * নতুন গেম যোগ করতে:
 *   1) নতুন <name>.js ফাইল বানান (export = init(app, deps))
 *   2) নিচের GAME_MODULES অ্যারেতে নাম যোগ করুন
 *   3) GAMES অ্যারেতে hub entry যোগ করুন
 * server.js-এ আর হাত দিতে হবে না।
 */

const fs = require('fs');
const path = require('path');

// =====================================================================
// 1) কোন কোন গেম মডিউল লোড হবে (order matters — আগে গেম, পরে hub)
// =====================================================================
const GAME_MODULES = ['ludo', 'strike', 'militia', 'snake', 'chor'];

// =====================================================================
// 2) GAME LIST — hub page-এ যা দেখাবে
// =====================================================================
const GAMES = [
  { id: 'ludo', name: 'Ludo', desc: 'Play 1v1 and bet your coins', path: '/ludo', tags: ['1v1', 'Bet coins', 'Chat invite'], icon: 'dice', colors: ['#5b6cff', '#8b5cf6'], hub: true, featured: true, chat: true },
  { id: 'strike', name: 'Neon Strike', desc: '3D first-person shooter vs bots', path: '/strike', tags: ['3D FPS', 'Bots', 'Team'], icon: 'strike', colors: ['#06b6d4', '#2563eb'], hub: true, badge: 'NEW' },
  { id: 'militia', name: 'Sky Militia', desc: 'Jetpack arena shooter', path: '/militia', tags: ['2D', 'Jetpack', 'Bots'], icon: 'jet', colors: ['#f59e0b', '#ef4444'], hub: true },
  { id: 'snake', name: 'Snake', desc: '1v1 arcade snake — eat fruit, don\'t crash', path: '/snake', tags: ['1v1', 'Arcade', 'Bet coins'], icon: 'pad', colors: ['#22c55e', '#0ea5e9'], hub: true },
  { id: 'chor', name: 'Chor Police', desc: 'Sneak past the police, steal the loot', path: '/chor', tags: ['Stealth', 'Solo', 'Earn coins'], icon: 'mask', colors: ['#14b8a6', '#7c3aed'], hub: true, badge: 'NEW' },
];

// =====================================================================
// 3) ICON LOCATIONS
// =====================================================================
const PLACES = {
  nav: true,
  youTab: true,
  menuTab: true,
  chatHeader: true,
};
const HUB_LABEL = 'Games';
const HUB_SUB = 'Ludo, Neon Strike, Sky Militia, Snake';

// ---------------------------------------------------------------------
function loadGames(app, gameDeps) {
  const loaded = [];
  for (const name of GAME_MODULES) {
    try {
      const mod = require('./' + name + '.js');
      if (typeof mod === 'function') { mod(app, gameDeps); loaded.push(name); }
      else console.error('[games] ' + name + '.js does not export a function');
    } catch (e) {
      console.error('[games] failed to load ' + name + '.js: ' + e.message);
    }
  }
  console.log('[games] loaded modules: ' + (loaded.join(', ') || 'none'));
  return loaded;
}

function init(app, deps) {
  const D = deps || {};
  const SETTINGS = D.settings || {};
  const requireAuth = D.requireAuth || ((req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Login required' })));
  const walletOf = D.walletOf || (() => 0);
  const logActivity = D.logActivity || (() => {});
  const withEmoji = typeof D.withEmoji === 'function' ? D.withEmoji : ((s) => s);

  // ---- সব গেম একসাথে লোড (server.js-এ আর আলাদা require লাগবে না) ----
  const gameDeps = {
    requireAuth,
    findUser: D.findUser,
    addMoney: D.addMoney,
    walletOf,
    brief: D.brief,
    logActivity,
    withEmoji,
    settings: SETTINGS,
    chats: D.chats,
    threadKey: D.threadKey,
    bump: D.bump,
    persistChats: D.persistChats,
  };
  loadGames(app, gameDeps);

  // ---- তারপর hub-এর auto-patch ----
  if (SETTINGS.gamesAutoPatch !== false) {
    try {
      if (autoPatch(__dirname, SETTINGS.gamesBackup !== false)) {
        try { fs.mkdirSync(path.join(__dirname, 'tmp'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'tmp', 'restart.txt'), String(Date.now())); } catch (e) {}
        console.log('[games-patch] UI updated. Restart the server once.');
      }
    } catch (e) { console.error('[games-patch] failed:', e.message); }
  }

  const list = () => GAMES.filter((g) => g.hub !== false).map((g) => ({ id: g.id, name: g.name, desc: g.desc, path: g.path, tags: g.tags || [], icon: g.icon, colors: g.colors, featured: !!g.featured, badge: g.badge || '' }));

  app.get('/api/games/list', requireAuth, (req, res) => res.json({ ok: true, games: list(), places: PLACES }));

  app.get('/games', requireAuth, (req, res) => {
    try {
      logActivity(req, req.user, 'page_view', 'games');
      const boot = { embed: (req.query || {}).embed === '1', games: list(), money: walletOf(req.user) };
      res.type('html').set('Cache-Control', 'no-store').send(withEmoji(page(SETTINGS, boot)));
    } catch (e) { console.error('[games] page:', e); res.status(500).type('text').send('Games page error: ' + e.message); }
  });
  console.log('[games] ready. open /games  (' + list().length + ' games)');
}
init.register = (g) => { if (g && g.id && !GAMES.some((x) => x.id === g.id)) GAMES.push(g); };

// =====================================================================
// AUTO PATCH (unchanged from original — hub UI redirect)
// =====================================================================
function autoPatch(dir, backup) {
  let wrote = false;
  const serverSteps = [];
  const uiSteps = [];

  if (PLACES.menuTab || PLACES.chatHeader) {
    serverSteps.push({
      name: 'messenger Ludo overlay: open hub when no game / friend is given',
      marker: "(o.game || o.to ? '/ludo' : '/games')",
      find: `src="/ludo?' + q.join('&') + '"></iframe>'`,
      rep: `src="' + (o.game || o.to ? '/ludo' : '/games') + '?' + q.join('&') + '"></iframe>'`,
    });
  }
  if (PLACES.menuTab) {
    serverSteps.push({
      name: 'Menu tab row label',
      marker: '<span class="grow">' + HUB_LABEL + '<small>' + HUB_SUB,
      find: '<span class="grow">Ludo<small>Play 1v1 and bet your coins</small></span>',
      rep: '<span class="grow">' + HUB_LABEL + '<small>' + HUB_SUB + '</small></span>',
    });
  }
  if (PLACES.nav || PLACES.youTab) {
    uiSteps.push({
      name: 'Games overlay: open hub when no game / friend is given',
      marker: "'/games?'",
      find: "f.src = '/ludo?' + q.join('&');",
      rep: "f.src = (o.game || o.to ? '/ludo?' : '/games?') + q.join('&');",
    });
  }
  if (PLACES.youTab) {
    uiSteps.push({
      name: 'You tab row label',
      marker: '<span class="grow">' + HUB_LABEL + '<small>' + HUB_SUB,
      find: '<span class="grow">Ludo 1v1<small>Play with friends, bet your coins</small></span>',
      rep: '<span class="grow">' + HUB_LABEL + '<small>' + HUB_SUB + '</small></span>',
    });
  }

  const count = (s, f) => (f ? s.split(f).length - 1 : 0);
  function patchFile(file, steps) {
    const full = path.join(dir, file);
    if (!steps.length || !fs.existsSync(full)) return;
    let src = fs.readFileSync(full, 'utf8');
    const orig = src, log = [], failed = [];
    for (const s of steps) {
      if (src.includes(s.marker)) { log.push('  already  ' + s.name); continue; }
      const n = count(src, s.find);
      if (n !== 1) { failed.push('  SKIPPED  ' + s.name + '  (anchor found ' + n + ' times; run ludo.js patch first, then restart)'); continue; }
      src = src.split(s.find).join(s.rep);
      log.push('  patched  ' + s.name);
    }
    console.log('[games-patch] ' + file + ':');
    log.concat(failed).forEach((l) => console.log('[games-patch] ' + l));
    if (src !== orig) {
      if (backup) { const bak = full + '.bak-games'; if (!fs.existsSync(bak)) fs.writeFileSync(bak, orig); }
      fs.writeFileSync(full, src);
      wrote = true;
      console.log('[games-patch]   saved ' + file);
    }
  }
  patchFile('server.js', serverSteps);
  patchFile('ui-render.js', uiSteps);
  return wrote;
}

// =====================================================================
// HUB PAGE (unchanged)
// =====================================================================
function client(BOOT) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mfmt = (n) => { n = Number(n) || 0; for (const x of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= x[0]) return (n / x[0]).toFixed(1).replace(/\.0$/, '') + x[1]; return String(Math.floor(n)); };
  const ICONS = {
    dice: '<rect x="10" y="10" width="44" height="44" rx="11" fill="none" stroke="#fff" stroke-width="4"/><circle cx="22" cy="22" r="4" fill="#fff"/><circle cx="42" cy="22" r="4" fill="#fff"/><circle cx="32" cy="32" r="4" fill="#fff"/><circle cx="22" cy="42" r="4" fill="#fff"/><circle cx="42" cy="42" r="4" fill="#fff"/>',
    strike: '<circle cx="32" cy="32" r="18" fill="none" stroke="#fff" stroke-width="4"/><circle cx="32" cy="32" r="3.5" fill="#fff"/><path d="M32 6v14M32 44v14M6 32h14M44 32h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    jet: '<rect x="22" y="12" width="20" height="28" rx="9" fill="none" stroke="#fff" stroke-width="4"/><path d="M26 44c-2 6 0 11 6 14 6-3 8-8 6-14" fill="#fff" fill-opacity=".9"/><path d="M22 26h-6v10h6M42 26h6v10h-6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    pad: '<rect x="8" y="20" width="48" height="26" rx="13" fill="none" stroke="#fff" stroke-width="4"/><path d="M22 28v10M17 33h10" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="42" cy="30" r="3" fill="#fff"/><circle cx="48" cy="36" r="3" fill="#fff"/>',
    mask: '<path d="M8 26c8-6 16-6 24-2 8-4 16-4 24 2-1 10-6 16-14 16-5 0-8-3-10-6-2 3-5 6-10 6-8 0-13-6-14-16z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><circle cx="21" cy="31" r="4" fill="#fff"/><circle cx="43" cy="31" r="4" fill="#fff"/>',
  };
  const icon = (g, size) => '<span class="ic" style="width:' + size + 'px;height:' + size + 'px;background:linear-gradient(135deg,' + g.colors[0] + ',' + g.colors[1] + ');box-shadow:0 10px 24px ' + g.colors[0] + '66"><svg viewBox="0 0 64 64" width="' + size * 0.62 + '" height="' + size * 0.62 + '">' + (ICONS[g.icon] || ICONS.pad) + '</svg></span>';
  let last = ''; try { last = localStorage.getItem('gh_last') || ''; } catch (e) {}
  const go = (g) => { try { localStorage.setItem('gh_last', g.id); } catch (e) {} location.href = g.path + (BOOT.embed ? '?embed=1' : ''); };

  $('#bal').textContent = '\uD83D\uDCB0 ' + mfmt(BOOT.money);
  $('#back').onclick = () => { if (BOOT.embed && window.parent !== window) window.parent.postMessage({ ludo: 'close' }, location.origin); else location.href = '/'; };

  const games = BOOT.games.slice();
  const feat = games.find((g) => g.featured) || games[0];
  const rest = games.filter((g) => g !== feat);
  let h = '';
  if (feat) h += '<button class="hero" data-g="' + esc(feat.id) + '" style="background:linear-gradient(135deg,' + feat.colors[0] + ',' + feat.colors[1] + ')">' + icon(feat, 72) +
    '<div class="tx"><b>' + esc(feat.name) + '</b>' + (last === feat.id ? '<em>Last played</em>' : '') + '<p>' + esc(feat.desc) + '</p><div class="tg">' + feat.tags.map((t) => '<i>' + esc(t) + '</i>').join('') + '</div></div><span class="go">Play</span></button>';
  h += '<div class="grid">' + rest.map((g, i) => '<button class="gc" data-g="' + esc(g.id) + '" style="animation-delay:' + (i * 70) + 'ms">' + icon(g, 64) +
    (g.badge ? '<span class="bd">' + esc(g.badge) + '</span>' : '') + (last === g.id ? '<span class="bd lp">Last played</span>' : '') +
    '<b>' + esc(g.name) + '</b><p>' + esc(g.desc) + '</p><div class="tg">' + g.tags.map((t) => '<i>' + esc(t) + '</i>').join('') + '</div></button>').join('') + '</div>';
  if (!games.length) h = '<div class="empty">No games yet.</div>';
  $('#main').innerHTML = h;
  $('#main').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; const g = games.find((x) => x.id === b.dataset.g); if (g) go(g); };
}

const CSS = `
:root{--bg:#eef1f7;--sf:#fff;--tx:#0e1424;--mu:#667189;--ln:#e0e5ef;--sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px)}
html[data-theme=dark]{--bg:#070a14;--sf:#111729;--tx:#eaf0ff;--mu:#8d9ab5;--ln:#222c45}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;min-height:100%;background:var(--bg);color:var(--tx);font:15px/1.4 "Hind Siliguri","Noto Sans Bengali","Inter",system-ui,sans-serif;-webkit-user-select:none;user-select:none}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:left}
#app{max-width:560px;margin:0 auto;min-height:100vh;padding-bottom:calc(24px + var(--sab))}
.bar{display:flex;align-items:center;gap:6px;padding:calc(var(--sat) + 8px) 10px 6px}
.bar h1{margin:0 0 0 2px;font-size:24px;font-weight:800;letter-spacing:-.4px;flex:1}
.ib{width:40px;height:40px;border-radius:50%;display:grid;place-items:center}
.ib:active{background:rgba(128,128,128,.2)}
.wal{background:linear-gradient(135deg,#ffd76a,#f59e0b);color:#3b2300;border-radius:18px;padding:5px 14px;font-weight:800;box-shadow:0 3px 12px rgba(245,158,11,.4)}
#main{padding:8px 12px}
.ic{display:grid;place-items:center;border-radius:22%;flex:none}
.hero{position:relative;display:flex;align-items:center;gap:14px;width:100%;padding:18px;border-radius:26px;color:#fff;overflow:hidden;box-shadow:0 16px 36px rgba(40,40,120,.35);transition:transform .15s}
.hero:active,.gc:active{transform:scale(.975)}
.hero:after{content:"";position:absolute;right:-40px;top:-50px;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.35),transparent 70%)}
.hero .ic{background:rgba(255,255,255,.2)!important;box-shadow:none!important}
.hero .tx{flex:1;min-width:0;position:relative;z-index:1}
.hero b{font-size:22px;font-weight:900}
.hero em,.bd{font-style:normal;font-size:10.5px;font-weight:800;letter-spacing:.4px;padding:2px 8px;border-radius:9px;background:rgba(255,255,255,.25);margin-left:8px;vertical-align:3px}
.hero p{margin:2px 0 8px;opacity:.9}
.hero .go{position:relative;z-index:1;background:#fff;color:#1f2563;font-weight:900;padding:9px 18px;border-radius:20px}
.tg{display:flex;flex-wrap:wrap;gap:5px}
.tg i{font-style:normal;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:10px;background:rgba(128,128,128,.16)}
.hero .tg i{background:rgba(255,255,255,.22)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
.gc{position:relative;display:flex;flex-direction:column;gap:6px;padding:16px;border-radius:22px;background:var(--sf);border:1px solid var(--ln);box-shadow:0 10px 26px rgba(8,12,30,.08);transition:transform .15s;animation:up .4s both}
@keyframes up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.gc b{font-size:17px;font-weight:800;margin-top:6px}
.gc p{margin:0 0 4px;color:var(--mu);font-size:13px}
.gc .bd{position:absolute;right:12px;top:12px;margin:0;background:linear-gradient(135deg,#22d3ee,#6366f1);color:#fff}
.gc .bd.lp{background:rgba(128,128,128,.22);color:var(--mu)}
.empty{text-align:center;color:var(--mu);padding:40px 0}
`;

function page(cfg, boot) {
  cfg = cfg || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bootJson = JSON.stringify(boot || {}).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0a0d13">
<title>Games · ${esc(cfg.appName || 'AudioTube')}</title>
<script>try{var t=JSON.parse(localStorage.getItem('mx_theme')||'"auto"');var d=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}</script>
<style>${CSS}</style>
</head>
<body>
<div id="app">
  <div class="bar"><button class="ib" id="back" aria-label="Back"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg></button><h1>Games</h1><span class="wal" id="bal">\u{1F4B0} …</span></div>
  <main id="main"></main>
</div>
<script>(${client.toString()})(${bootJson});</script>
</body>
</html>`;
}

module.exports = init;
module.exports._test = { autoPatch, page, GAMES, PLACES, GAME_MODULES, loadGames };