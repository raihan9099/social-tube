const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let D = null;
let hook = null;
let SETTINGS = {};
const START = [0, 26];
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
let TURN_MS = 40000;
const ROOM_MS = 15 * 60000;
let MAX_BET = 100000;
const EMO = ['😎', '😂', '😡', '😭', '👏', '🔥'];
const MIN_ROLLS_FOR_STATS = 8; // stops quick resign/farming from counting

const FILE = path.join(__dirname, 'data', 'ludo.json');
let games = {};
let stats = {};
try {
  const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  games = raw.games || {};
  stats = raw.stats || {};
} catch (e) { games = {}; stats = {}; }

// ---------- avatar helpers (fixes missing / broken chat profile pictures) ----------
function normAvatar(src) {
  if (!src) return null;
  if (typeof src === 'object') {
    src = src.url || src.src || src.path || src.avatar || src.data || '';
  }
  src = String(src || '').trim();
  if (!src || src === 'null' || src === 'undefined') return null;
  if (/^(javascript|vbscript|file):/i.test(src)) return null;
  if (/^data:/i.test(src)) return /^data:image\//i.test(src) ? src : null;
  if (/^(https?:|blob:|\/)/i.test(src)) return src;
  return '/' + src.replace(/^\.?\//, '');
}
function pickAvatar(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const keys = ['avatar', 'avatarUrl', 'avatar_url', 'photo', 'photoURL', 'photoUrl', 'pic', 'picture', 'profilePic', 'profile_pic', 'profilePicture', 'profile_picture', 'image', 'img', 'pfp'];
  for (const k of keys) {
    const v = normAvatar(obj[k]);
    if (v) return v;
  }
  if (obj.profile && typeof obj.profile === 'object') {
    const nested = pickAvatar(obj.profile);
    if (nested) return nested;
  }
  return null;
}
function resolveAvatar(u, briefObj) {
  const a1 = pickAvatar(briefObj);
  if (a1) return a1;
  const a2 = pickAvatar(u);
  if (a2) return a2;
  if (D && typeof D.avatarOf === 'function' && u) {
    try {
      const a3 = normAvatar(D.avatarOf(u));
      if (a3) return a3;
    } catch (e) {}
  }
  return null;
}

// ---------- stats / levels ----------
const statOf = (n) => stats[n] || { p: 0, w: 0, l: 0, streak: 0, best: 0, earn: 0, xp: 0 };
function lvInfo(xp) {
  xp = Number(xp) || 0;
  const lvl = 1 + Math.floor(Math.sqrt(xp / 25));
  return { lvl, xp, base: 25 * (lvl - 1) * (lvl - 1), next: 25 * lvl * lvl };
}
const lvlOf = (n) => lvInfo(statOf(n).xp).lvl;
function recordStats(g, w) {
  g.xp = [0, 0];
  if (g.rollNo < MIN_ROLLS_FOR_STATS) return;
  g.players.forEach((n, i) => {
    const s = stats[n] || (stats[n] = { p: 0, w: 0, l: 0, streak: 0, best: 0, earn: 0, xp: 0 });
    s.p++;
    if (i === w) {
      s.w++; s.streak++; s.best = Math.max(s.best, s.streak); s.earn += g.bet;
      g.xp[i] = 30 + Math.min(20, Math.floor(g.bet / 500));
    } else { s.l++; s.streak = 0; g.xp[i] = 10; }
    s.xp += g.xp[i];
  });
}

const SSE = new Map();
const sseSend = (name, ev) => {
  const set = SSE.get(name);
  if (!set) return;
  const s = 'data: ' + JSON.stringify(ev) + '\n\n';
  for (const res of set) { try { res.write(s); } catch (e) {} }
};
const sseBroadcastGame = (g, reason) => {
  if (!g) return;
  for (const n of g.players) {
    const me = D && D.findUser ? D.findUser(n) : null;
    if (!me) continue;
    const set = SSE.get(n);
    if (!set) continue;
    const payload = { t: 'game', reason: reason || '', game: view(g, me) };
    const s = 'data: ' + JSON.stringify(payload) + '\n\n';
    for (const res of set) { try { res.write(s); } catch (e) {} }
  }
};
const sseBroadcastLobby = () => {
  const open = Object.values(games)
    .filter((g) => g.status === 'waiting')
    .slice(0, 30)
    .map((g) => ({
      id: g.id,
      bet: g.bet,
      priv: !!g.to,
      byName: g.players[0],
      to: g.to || '',
    }));
  for (const [name, set] of SSE) {
    const me = D && D.findUser ? D.findUser(name) : null;
    const out = open
      .filter((o) => o.byName && o.byName !== name && (!o.priv || o.to === name))
      .map((o) => ({ id: o.id, bet: o.bet, priv: o.priv, by: bf(o.byName, me) }));
    const s = 'data: ' + JSON.stringify({ t: 'lobby', open: out }) + '\n\n';
    for (const res of set) { try { res.write(s); } catch (e) {} }
  }
};

function save() {
  const now = Date.now();
  for (const [id, g] of Object.entries(games)) if (g.status === 'done' && now - g.updated > 2 * 864e5) delete games[id];
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify({ games, stats }));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) { console.error('[ludo] save failed:', e.message); }
}

function legal(g, pi, d) {
  const out = [];
  g.tokens[pi].forEach((p, i) => {
    if (p === -1) { if (d === 6) out.push(i); } else if (p + d <= 56) out.push(i);
  });
  return out;
}
function plog(g, e) {
  (g.log = g.log || []).push(e);
  if (g.log.length > 40) g.log.splice(0, g.log.length - 40);
}
function passTurn(g) { g.turn = 1 - g.turn; g.phase = 'roll'; g.sixes = 0; }
function finish(g, w, reason) {
  if (g.status === 'done') return;
  g.status = 'done'; g.winner = w; g.reason = reason; g.phase = 'over';
  recordStats(g, w);
  const pot = g.bet * 2;
  if (pot > 0 && D && D.findUser && D.addMoney) {
    const u = D.findUser(g.players[w]);
    if (u) D.addMoney(u, pot);
  }
}
function doRoll(g) {
  const pi = g.turn;
  const d = 1 + crypto.randomInt(6);
  g.dice = d; g.rollNo = (g.rollNo || 0) + 1;
  g.last = { by: pi, v: d, n: g.rollNo, note: '' };
  plog(g, { by: pi, k: 'roll', v: d });
  if (d === 6) g.sixes++; else g.sixes = 0;
  if (g.sixes >= 3) { g.last.note = 'three6'; plog(g, { by: pi, k: 'six3' }); passTurn(g); return; }
  if (!legal(g, pi, d).length) { g.last.note = 'nomove'; plog(g, { by: pi, k: 'skip' }); passTurn(g); return; }
  g.phase = 'move';
}
function doMove(g, ti) {
  const pi = g.turn, d = g.dice;
  const p = g.tokens[pi][ti];
  const np = p === -1 ? 0 : p + d;
  g.tokens[pi][ti] = np;
  let cap = false;
  if (np <= 50) {
    const cell = (START[pi] + np) % 52;
    if (!SAFE.has(cell)) {
      const o = 1 - pi;
      g.tokens[o].forEach((q, i) => {
        if (q >= 0 && q <= 50 && (START[o] + q) % 52 === cell) { g.tokens[o][i] = -1; cap = true; }
      });
    }
  }
  const fin = np === 56;
  g.last = { by: pi, v: d, n: g.rollNo, note: '', moved: ti, cap, fin };
  plog(g, { by: pi, k: cap ? 'cap' : fin ? 'fin' : p === -1 ? 'out' : 'move', v: d });
  if (g.tokens[pi].every((x) => x === 56)) return finish(g, pi, 'win');
  if (d === 6 || cap || fin) g.phase = 'roll'; else passTurn(g);
}
function touch(g, reason) {
  g.rev++; g.turnAt = g.updated = Date.now(); save();
  if (hook) { try { hook(g); } catch (e) { console.error('[ludo] invite sync failed:', e.message); } }
  try { sseBroadcastGame(g, reason); } catch (e) { console.error('[ludo] sse failed:', e.message); }
  try { if (g.status === 'waiting' || g.status === 'done') sseBroadcastLobby(); } catch (e) {}
}
function autoPlay(g) {
  const pi = g.turn;
  g.tm[pi]++;
  if (g.tm[pi] >= 3) { finish(g, 1 - pi, 'timeout'); return touch(g, 'timeout'); }
  plog(g, { by: pi, k: 'auto' });
  if (g.phase === 'roll') doRoll(g);
  if (g.status === 'playing' && g.phase === 'move' && g.turn === pi) {
    const m = legal(g, pi, g.dice).sort((a, b) => g.tokens[pi][b] - g.tokens[pi][a]);
    if (m.length) doMove(g, m[0]);
  }
  touch(g, 'auto');
}

function autoPatch(dir, backup) {
  let wrote = false;
  const DICE = 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7.5 18c-.83 0-1.5-.67-1.5-1.5S6.67 15 7.5 15s1.5.67 1.5 1.5S8.33 18 7.5 18zm0-9C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm0-9c-.83 0-1.5-.67-1.5-1.5S15.67 6 16.5 6s1.5.67 1.5 1.5S17.33 9 16.5 9z';

  const serverSteps = [
    { name: 'chat list / reply preview for game messages (server)', marker: "const previewPlain = (m) => (m.game ?", find: 'const previewPlain = (m) => (', rep: "const previewPlain = (m) => (m.game ? '🎲 Ludo game' : " },
    { name: 'reply preview for game messages (client)', marker: "const plain = (m) => (m.game ?", find: 'const plain = (m) => (', rep: "const plain = (m) => (m.game ? '🎲 Ludo game' : " },
    { name: 'unsend removes game card', marker: "'reactions', 'edited', 'game']", find: "'reactions', 'edited']", rep: "'reactions', 'edited', 'game']" },
    {
      name: 'game card + overlay css', marker: '.gcard{', find: '.inw .ta .em{vertical-align:-.3em}',
      rep: `.inw .ta .em{vertical-align:-.3em}
  .gcard{min-width:min(220px,70vw);max-width:270px;width:100%;padding:14px;border-radius:18px;background:linear-gradient(135deg,rgba(79,107,255,.16),rgba(124,77,255,.16));border:1px solid rgba(124,77,255,.4)}
  .gcard .gh{font-weight:800;font-size:16px}
  .gcard .gb{margin-top:4px;font-weight:600}
  .gcard .gs{margin-top:2px;color:var(--mu);font-size:13px}
  .gcard .pill{margin-top:10px;width:100%;justify-content:center;height:40px;touch-action:manipulation}
  .page.ludo{overflow:hidden;background:var(--bg,#fff)}
  .page.ludo .lf{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--bg,#fff)}`,
    },
    { name: 'dice icon', marker: "    dice: '", find: "pause: 'M6 5h4v14H6V5zm8 0h4v14h-4V5z',", rep: "pause: 'M6 5h4v14H6V5zm8 0h4v14h-4V5z',\n    dice: '" + DICE + "'," },
    { name: 'dice button in chat header', marker: 'data-x="ludo" aria-label="Play Ludo"', find: '<div class="who" data-x="prof"></div><button class="ib t" data-x="info"', rep: `<div class="who" data-x="prof"></div><button class="ib t" data-x="ludo" aria-label="Play Ludo">' + ic('dice') + '</button><button class="ib t" data-x="info"` },
    {
      name: 'game card in message list', marker: 'function gameCard(m)', find: 'function rowHtml(m, pos) {',
      rep: `function gameCard(m) {
        const G = m.game, mine = m.from === me(), st = G.status || 'waiting';
        let sub = '', btn = '';
        if (st === 'waiting') { sub = mine ? 'Waiting for ' + esc(c.other.title) + '…' : esc(c.other.title) + ' challenged you!'; btn = mine ? 'Open game' : 'Join game'; }
        else if (st === 'playing') { sub = 'Game in progress'; btn = 'Open game'; }
        else if (st === 'done') { sub = G.winnerName ? '🏆 ' + esc(G.winnerName) + ' won' : 'Game finished'; btn = 'Play again'; }
        else sub = 'Challenge cancelled';
        return '<div class="gcard" data-mid="' + esc(m.id) + '"><div class="gh">🎲 Ludo · 1v1</div><div class="gb">' + (G.bet ? '💰 Bet ' + mfmt(G.bet) + ' · Pot ' + mfmt(G.bet * 2) : 'Free game') + '</div><div class="gs">' + sub + '</div>' + (btn ? '<button class="pill pri" data-x="ludocard" data-g="' + esc(G.id) + '" data-st="' + st + '" data-bet="' + (G.bet || 0) + '">' + btn + '</button>' : '') + '</div>';
      }
      function rowHtml(m, pos) {`,
    },
    { name: 'render game card inside row', marker: 'if (m.game) inner += gameCard(m);', find: 'if (m.voice) inner += voiceHtml(m);', rep: 'if (m.voice) inner += voiceHtml(m);\n        if (m.game) inner += gameCard(m);' },
    { name: 'chat actions (ludo buttons)', marker: 'ludocard: (t) =>', find: 'back, prof: () => (c.other.group ? openInfo(c) : openProfile(c.u)), info: () => openInfo(c),', rep: `back, prof: () => (c.other.group ? openInfo(c) : openProfile(c.u)), info: () => openInfo(c),
        ludo: () => { if (c.other.group) return toast('Ludo is 1v1 only'); if (!c.friends) return toast('Connect first to play'); openLudo({ to: c.u }); },
        ludocard: (t) => { if (t.dataset.st === 'done') openLudo({ to: c.u, bet: t.dataset.bet }); else openLudo({ game: t.dataset.g }); },` },
    {
      name: 'openLudo (overlay inside messenger)', marker: 'function openLudo(o)', find: '// ---------- sync ----------',
      rep: `// ---------- ludo (plays inside the chat) ----------
    function openLudo(o) {
      o = o || {};
      const q = ['embed=1'];
      if (o.game) q.push('game=' + encodeURIComponent(o.game));
      if (o.to) q.push('to=' + encodeURIComponent(o.to));
      if (o.bet) q.push('bet=' + encodeURIComponent(o.bet));
      pushPage('ludo', '<iframe class="lf" title="Ludo" allow="autoplay" src="/ludo?' + q.join('&') + '"></iframe>', null, { onClose: () => kick() });
    }
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.ludo !== 'close') return;
      const top = S.stack[S.stack.length - 1];
      if (top && top.kind === 'ludo') back();
    });
  
    // ---------- sync ----------`,
    },
    { name: 'Menu tab: Ludo row', marker: 'data-x="ludo"><span class="ico">🎲</span>', find: `h += '<div class="sr" data-x="board">`, rep: `h += '<div class="sr" data-x="ludo"><span class="ico">🎲</span><span class="grow">Ludo<small>Play 1v1 and bet your coins</small></span></div>';
        h += '<div class="sr" data-x="board">` },
    { name: 'Menu tab: Ludo action', marker: 'ludo: () => openLudo(),', find: 'hme: () => openProfile(S.me.username),', rep: 'hme: () => openProfile(S.me.username),\n    ludo: () => openLudo(),' },
  ];

  const uiSteps = [
    { name: 'dice icon', marker: "IC.dice = '", find: `const ic = (n, s) => '<svg width="'`, rep: `IC.dice = '${DICE}';\n  const ic = (n, s) => '<svg width="'` },
    { name: 'game overlay css', marker: '#gov{', find: '#cov.off{visibility:hidden;pointer-events:none}', rep: `#cov.off{visibility:hidden;pointer-events:none}
  #gov{position:fixed;left:0;right:0;top:0;height:100dvh;height:100%;z-index:70;background:var(--bg);transform:translateY(100%);transition:transform .28s cubic-bezier(.3,.8,.3,1)}
  #gov.on{transform:none}
  #gov iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--bg)}` },
    {
      name: 'openGame overlay', marker: 'function openGame(o)', find: 'let OV = null, CH = null;',
      rep: `let OV = null, CH = null, GV = null;
  
    function openGame(o) {
      if (GV) return;
      o = o || {};
      const q = ['embed=1'];
      if (o.game) q.push('game=' + enc(o.game));
      if (o.to) q.push('to=' + enc(o.to));
      if (o.bet) q.push('bet=' + enc(o.bet));
      const el = document.createElement('div'); el.id = 'gov';
      const f = document.createElement('iframe');
      f.setAttribute('title', 'Ludo'); f.setAttribute('allow', 'autoplay'); f.src = '/ludo?' + q.join('&');
      el.appendChild(f); document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('on'));
      const rec = pushLayer(() => { GV = null; el.classList.remove('on'); setTimeout(() => el.remove(), 280); updPop(); });
      GV = { rec, el };
      updPop();
    }
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.ludo !== 'close') return;
      if (GV) dropLayer(GV.rec);
    });`,
    },
    { name: 'mini popup shows over game too', marker: 'const show = (!!OV || !!GV) && !!S.cur;', find: 'const show = !!OV && !!S.cur;', rep: 'const show = (!!OV || !!GV) && !!S.cur;' },
    { name: 'ACT.ludo', marker: 'ludo: () => openGame(),', find: 'chat: () => openChat(),', rep: 'chat: () => openChat(),\n    ludo: () => openGame(),' },
    { name: 'Games nav button', marker: 'data-tab="games"', find: '<button class="nav" data-tab="chat"><span class="i"></span>Chat</button>', rep: '<button class="nav" data-tab="chat"><span class="i"></span>Chat</button>\n    <button class="nav" data-tab="games"><span class="i"></span>Games</button>' },
    { name: 'Games nav icon', marker: "games: 'dice'", find: "chat: 'chat', me: 'person' };", rep: "chat: 'chat', games: 'dice', me: 'person' };" },
    { name: 'Games nav click', marker: "nav.dataset.tab === 'games'", find: "if (nav.dataset.tab === 'chat') { e.preventDefault(); e.stopImmediatePropagation(); openChat(); return; }", rep: "if (nav.dataset.tab === 'chat') { e.preventDefault(); e.stopImmediatePropagation(); openChat(); return; }\n      if (nav.dataset.tab === 'games') { e.preventDefault(); e.stopImmediatePropagation(); openGame(); return; }" },
    { name: 'You tab: Ludo row', marker: 'data-x="ludo"><span class="ico">', find: `if (u.role === 'admin') h += '<a class="sr" href="/admin">`, rep: `h += '<div class="sr" data-x="ludo"><span class="ico">' + ic('dice', 22) + '</span><span class="grow">Ludo 1v1<small>Play with friends, bet your coins</small></span></div>';
      if (u.role === 'admin') h += '<a class="sr" href="/admin">` },
  ];

  const count = (s, f) => (f ? s.split(f).length - 1 : 0);
  function patchFile(file, steps, extra) {
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) return false;
    let src = fs.readFileSync(full, 'utf8');
    const orig = src;
    const failed = [];
    const log = [];
    if (extra) src = extra(src, log);
    for (const s of steps) {
      if (src.includes(s.marker)) { log.push('  already  ' + s.name); continue; }
      const n = count(src, s.find);
      if (n !== 1) { failed.push('  FAILED   ' + s.name + '  (anchor found ' + n + ' times)'); continue; }
      src = src.split(s.find).join(s.rep);
      log.push('  patched  ' + s.name);
    }
    console.log('[ludo-patch] ' + file + ':');
    log.forEach((l) => console.log('[ludo-patch] ' + l));
    if (failed.length) {
      failed.forEach((l) => console.log('[ludo-patch] ' + l));
      console.log('[ludo-patch]  -> ' + file + ' NOT changed.');
      return false;
    }
    if (src !== orig) {
      if (backup) { const bak = full + '.bak-ludo'; if (!fs.existsSync(bak)) fs.writeFileSync(bak, orig); }
      fs.writeFileSync(full, src);
      wrote = true;
      console.log('[ludo-patch]   saved ' + file);
    }
    return true;
  }

  const REQ = "require('./ludo.js')(app, { requireAuth, findUser, addMoney, walletOf, brief, logActivity, withEmoji, settings, chats, threadKey, bump, persistChats });";
  patchFile('server.js', serverSteps, (src, log) => {
    const before = src;
    src = src.replace(/^[ \t]*h \+= '<a class="sr" href="\/ludo"[^\n]*\n/gm, '');
    if (src !== before) log.push('  removed  old plain /ludo menu link');
    const has = /require\('\.\/ludo\.js'\)\(app,[^\n]*\n?/;
    if (has.test(src)) {
      if (!src.includes(REQ)) { src = src.replace(has, REQ + '\n'); log.push('  patched  ludo require line (new deps)'); }
      else log.push('  already  ludo require line');
    } else if (src.includes('app.listen(port, host')) {
      src = src.replace('app.listen(port, host', () => REQ + '\napp.listen(port, host');
      log.push('  patched  ludo require line added');
    } else log.push('  WARNING  app.listen not found, add this line manually:\n  ' + REQ);
    return src;
  });
  patchFile('ui-render.js', uiSteps);
  return wrote;
}

function bf(nameOrUser, me) {
  const isObj = nameOrUser && typeof nameOrUser === 'object';
  const name = isObj ? (nameOrUser.username || nameOrUser.name || nameOrUser.id || '') : String(nameOrUser || '');
  let u = null;
  if (D && D.findUser && name) {
    try { u = D.findUser(name); } catch (e) { u = null; }
  }
  if (!u && isObj) u = nameOrUser;

  let o = null;
  if (u && D && D.brief) {
    try { o = D.brief(u, me, null); } catch (e) { o = null; }
  }
  const avatar = resolveAvatar(u || (isObj ? nameOrUser : null), o);
  const uname = (o && o.username) || (u && u.username) || name;
  const title = (o && (o.title || o.displayName)) || (u && (u.displayName || u.title || u.name || u.username)) || uname;
  const displayName = (o && (o.displayName || o.title)) || (u && (u.displayName || u.title || u.name || u.username)) || title;

  return {
    username: uname,
    title: title || uname || 'Player',
    displayName: displayName || title || uname || 'Player',
    avatar: avatar || null,
  };
}

function view(g, me) {
  const you = g.players.indexOf(me.username);
  return {
    id: g.id, rev: g.rev, status: g.status, bet: g.bet, pot: g.bet * 2, to: g.to || '',
    players: g.players.map((n) => Object.assign({}, bf(n, me), { lvl: lvlOf(n) })), you, tokens: g.tokens, turn: g.turn, phase: g.phase, dice: g.dice,
    last: g.last, winner: g.winner, reason: g.reason || '', xp: g.xp || [0, 0], log: (g.log || []).slice(-6), sixes: g.sixes || 0,
    movable: g.status === 'playing' && g.phase === 'move' ? legal(g, g.turn, g.dice) : [],
    chat: (g.chat || []).slice(-40),
    turnMax: Math.round(TURN_MS / 1000),
    turnLeft: g.status === 'playing' ? Math.max(0, Math.round((TURN_MS - (Date.now() - g.turnAt)) / 1000)) : 0,
  };
}

function init(app, deps) {
  D = deps || {};
  SETTINGS = D.settings || {};
  if (SETTINGS.ludoAutoPatch !== false) {
    try {
      if (autoPatch(__dirname, SETTINGS.ludoBackup !== false)) {
        try { fs.mkdirSync(path.join(__dirname, 'tmp'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'tmp', 'restart.txt'), String(Date.now())); } catch (e) {}
        console.log('[ludo-patch] UI updated.');
      }
    } catch (e) { console.error('[ludo-patch] failed:', e.message); }
  }
  const requireAuth = D.requireAuth || ((req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Login required' })));
  const findUser = D.findUser || (() => null);
  const addMoney = D.addMoney || (() => {});
  const walletOf = D.walletOf || (() => 0);
  const logActivity = D.logActivity || (() => {});
  const withEmoji = typeof D.withEmoji === 'function' ? D.withEmoji : ((s) => s);
  D.findUser = findUser;
  D.addMoney = addMoney;
  D.walletOf = walletOf;
  D.brief = D.brief || ((u) => ({
    username: u.username,
    title: u.displayName || u.title || u.username,
    displayName: u.displayName || u.title || u.username,
    avatar: resolveAvatar(u, null),
  }));
  MAX_BET = Number(SETTINGS.ludoMaxBet) || 100000;
  TURN_MS = (Number(SETTINGS.ludoTurnSeconds) || 40) * 1000;

  const activeOf = (name) => Object.values(games).find((g) => (g.status === 'waiting' || g.status === 'playing') && g.players.includes(name)) || null;
  const hasChat = () => !!(D.chats && D.threadKey && D.bump && D.persistChats);
  const lastEmo = {};
  const lastChat = {};

  function postInvite(g, me, toName) {
    if (!hasChat()) return;
    try {
      const key = D.threadKey(me.username, toName);
      const t = D.chats.threads[key];
      if (!t || !t.friends) return;
      const msg = { id: crypto.randomBytes(6).toString('hex'), from: me.username, t: Date.now(), game: { kind: 'ludo', id: g.id, bet: g.bet, status: 'waiting' } };
      t.messages.push(msg);
      if (t.messages.length > 1000) t.messages = t.messages.slice(-1000);
      D.bump(t); D.persistChats();
      g.thread = key; g.msgId = msg.id;
    } catch (e) { console.error('[ludo] invite failed:', e.message); }
  }
  hook = function syncInvite(g) {
    if (!g.thread || !hasChat()) return;
    try {
      const t = D.chats.threads[g.thread]; if (!t) return;
      const m = t.messages.find((x) => x.id === g.msgId);
      if (!m || !m.game) return;
      let wn = '';
      if (g.status === 'done' && g.winner != null) { const u = findUser(g.players[g.winner]); wn = u ? (u.displayName || u.username) : g.players[g.winner]; }
      if (m.game.status !== g.status || (m.game.winnerName || '') !== wn) {
        m.game.status = g.status;
        if (wn) m.game.winnerName = wn;
        D.bump(t); D.persistChats();
      }
    } catch (e) {}
  };
  const dropRoom = (g, status) => { g.status = status; if (hook) hook(g); delete games[g.id]; save(); sseBroadcastLobby(); };

  function mineGame(req, res, need) {
    const me = req.user;
    const g = games[String(req.body && req.body.id || '')];
    if (!g || !g.players.includes(me.username)) { res.status(404).json({ error: 'Game not found' }); return null; }
    if (need && g.status !== need) { res.status(400).json({ error: need === 'playing' ? 'Game is not running' : 'Game already started' }); return null; }
    return { g, me, pi: g.players.indexOf(me.username) };
  }
  const reply = (res, g, me) => res.json({ ok: true, game: view(g, me), money: walletOf(me) });

  setInterval(() => {
    const now = Date.now();
    for (const g of Object.values(games)) {
      if (g.status === 'waiting' && now - g.created > ROOM_MS) {
        const u = findUser(g.players[0]); if (u && g.bet) addMoney(u, g.bet);
        dropRoom(g, 'cancelled');
      } else if (g.status === 'playing' && now - g.turnAt > TURN_MS) autoPlay(g);
    }
  }, 4000).unref();

  app.post('/api/ludo/create', requireAuth, (req, res) => {
    try {
      const me = req.user, b = req.body || {};
      const bet = Math.floor(Number(b.bet) || 0);
      if (bet < 0 || bet > MAX_BET) return res.status(400).json({ error: 'Bet must be 0 - ' + MAX_BET });
      if (activeOf(me.username)) return res.status(400).json({ error: 'You already have a game running' });
      let to = '';
      if (b.to && String(b.to).trim()) {
        const t = findUser(b.to);
        if (!t || t.banned || t.id === me.id) return res.status(404).json({ error: 'Friend not found' });
        to = t.username;
      }
      if (walletOf(me) < bet) return res.status(400).json({ error: 'Not enough balance' });
      if (bet) addMoney(me, -bet);
      const now = Date.now();
      const g = {
        id: crypto.randomBytes(5).toString('hex'), players: [me.username], bet, to, status: 'waiting',
        tokens: [[-1, -1, -1, -1], [-1, -1, -1, -1]], turn: 0, phase: 'roll', dice: 0, sixes: 0, rollNo: 0, last: null,
        tm: [0, 0], rev: 1, created: now, turnAt: now, updated: now, winner: null, log: [], xp: [0, 0],
      };
      if (to) postInvite(g, me, to);
      games[g.id] = g; save();
      logActivity(req, me, 'ludo_create', 'bet ' + bet + (to ? ' to ' + to : ''));
      sseBroadcastLobby();
      sseBroadcastGame(g, 'created');
      res.json({ ok: true, id: g.id, money: walletOf(me) });
    } catch (e) { console.error('[ludo] create:', e); res.status(500).json({ error: e.message }); }
  });

  app.post('/api/ludo/join', requireAuth, (req, res) => {
    try {
      const me = req.user;
      const g = games[String(req.body && req.body.id || '')];
      if (!g || g.status !== 'waiting') return res.status(404).json({ error: 'Room is not available anymore' });
      if (g.players[0] === me.username) return res.status(400).json({ error: 'This is your own room' });
      if (g.to && g.to !== me.username) return res.status(403).json({ error: 'This room is private' });
      if (activeOf(me.username)) return res.status(400).json({ error: 'You already have a game running' });
      if (walletOf(me) < g.bet) return res.status(400).json({ error: 'Not enough balance' });
      if (g.bet) addMoney(me, -g.bet);
      g.players.push(me.username);
      g.status = 'playing'; g.turn = crypto.randomInt(2); g.phase = 'roll';
      touch(g, 'joined');
      logActivity(req, me, 'ludo_join', g.id + ' bet ' + g.bet);
      sseBroadcastLobby();
      reply(res, g, me);
    } catch (e) { console.error('[ludo] join:', e); res.status(500).json({ error: e.message }); }
  });

  app.post('/api/ludo/cancel', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res, 'waiting'); if (!c) return;
      const { g, me } = c;
      if (g.players[0] !== me.username) return res.status(403).json({ error: 'Only the creator can cancel' });
      if (g.bet) addMoney(me, g.bet);
      dropRoom(g, 'cancelled');
      res.json({ ok: true, money: walletOf(me) });
    } catch (e) { console.error('[ludo] cancel:', e); res.status(500).json({ error: e.message }); }
  });

  app.post('/api/ludo/roll', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res, 'playing'); if (!c) return;
      const { g, me, pi } = c;
      if (g.turn !== pi || g.phase !== 'roll') return res.status(400).json({ error: 'Not your turn' });
      g.tm[pi] = 0; doRoll(g); touch(g, 'roll');
      reply(res, g, me);
    } catch (e) { console.error('[ludo] roll:', e); res.status(500).json({ error: e.message }); }
  });

  app.post('/api/ludo/move', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res, 'playing'); if (!c) return;
      const { g, me, pi } = c;
      if (g.turn !== pi || g.phase !== 'move') return res.status(400).json({ error: 'Roll the dice first' });
      const ti = Number(req.body.token);
      if (!legal(g, pi, g.dice).includes(ti)) return res.status(400).json({ error: 'That token cannot move' });
      g.tm[pi] = 0; doMove(g, ti); touch(g, 'move');
      if (g.status === 'done') logActivity(req, me, 'ludo_win', g.id + ' pot ' + g.bet * 2);
      reply(res, g, me);
    } catch (e) { console.error('[ludo] move:', e); res.status(500).json({ error: e.message }); }
  });

  app.post('/api/ludo/resign', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res, 'playing'); if (!c) return;
      const { g, me, pi } = c;
      finish(g, 1 - pi, 'resign'); touch(g, 'resign');
      logActivity(req, me, 'ludo_resign', g.id);
      reply(res, g, me);
    } catch (e) { console.error('[ludo] resign:', e); res.status(500).json({ error: e.message }); }
  });

  // quick emotes (index into EMO), shown to both players over SSE
  app.post('/api/ludo/emote', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res, 'playing'); if (!c) return;
      const { g, me, pi } = c;
      const e = EMO[Number(req.body.e)];
      if (!e) return res.status(400).json({ error: 'Unknown emote' });
      const now = Date.now();
      if (now - (lastEmo[me.username] || 0) < 1200) return res.status(429).json({ error: 'Slow down' });
      lastEmo[me.username] = now;
      g.players.forEach((n) => sseSend(n, { t: 'emote', id: g.id, by: pi, e }));
      res.json({ ok: true });
    } catch (e) { console.error('[ludo] emote:', e); res.status(500).json({ error: e.message }); }
  });

  // live in-game quick chat popup (persisted on game + broadcast over SSE)
  app.post('/api/ludo/chat', requireAuth, (req, res) => {
    try {
      const c = mineGame(req, res); if (!c) return;
      const { g, me, pi } = c;
      const text = String((req.body && req.body.text) || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!text) return res.status(400).json({ error: 'Message is empty' });
      const now = Date.now();
      if (now - (lastChat[me.username] || 0) < 650) return res.status(429).json({ error: 'Slow down' });
      lastChat[me.username] = now;
      const info = bf(me.username, me);
      const msg = {
        id: crypto.randomBytes(4).toString('hex'),
        by: pi,
        name: info.title || info.displayName || me.username,
        avatar: info.avatar || null,
        text,
        at: now,
      };
      (g.chat = g.chat || []).push(msg);
      if (g.chat.length > 40) g.chat.splice(0, g.chat.length - 40);
      save();
      g.players.forEach((n) => sseSend(n, { t: 'chat', id: g.id, msg }));
      res.json({ ok: true, msg });
    } catch (e) { console.error('[ludo] chat:', e); res.status(500).json({ error: e.message }); }
  });

  // my stats + top 10 leaderboard (includes resolved user profile picture)
  app.get('/api/ludo/stats', requireAuth, (req, res) => {
    try {
      const me = req.user;
      const mine = statOf(me.username);
      const top = Object.entries(stats)
        .filter(([n, s]) => s.w > 0 && findUser(n) && !findUser(n).banned)
        .sort((a, b) => b[1].w - a[1].w || b[1].xp - a[1].xp)
        .slice(0, 10)
        .map(([n, s], i) => ({ rank: i + 1, user: bf(n, me), w: s.w, p: s.p, lvl: lvlOf(n), me: n === me.username }));
      res.json({ ok: true, me: Object.assign({}, mine, lvInfo(mine.xp), { user: bf(me.username, me) }), top });
    } catch (e) { console.error('[ludo] stats:', e); res.status(500).json({ error: e.message }); }
  });

  // animated leaderboard GIF (same look as topmoney.js), built from the server's own users
  const gifMod = LudoGif;
  app.get('/api/ludo/leaderboard.gif', requireAuth, async (req, res) => {
    try {
      const byMoney = req.query.by === 'money' && typeof D.listUsers === 'function';
      let rows;
      if (byMoney) {
        rows = (D.listUsers() || [])
          .filter((u) => u && u.username && !u.banned)
          .map((u) => ({
            id: u.username,
            name: u.displayName || u.username,
            avatar: resolveAvatar(u, null) || '',
            value: Number(walletOf(u)) || 0,
          }))
          .sort((a, b) => b.value - a.value).slice(0, 10);
      } else {
        rows = Object.entries(stats)
          .filter(([n, s]) => s.w > 0 && findUser(n) && !findUser(n).banned)
          .sort((a, b) => b[1].w - a[1].w || b[1].xp - a[1].xp).slice(0, 10)
          .map(([n, s]) => {
            const u = findUser(n);
            const info = bf(n, req.user);
            return { id: n, name: (u && (u.displayName || u.username)) || info.displayName || n, avatar: info.avatar || '', value: s.w };
          });
      }
      if (!rows.length) return res.status(404).json({ error: 'No ranked players yet' });
      const app_ = (SETTINGS && SETTINGS.appName) || 'LUDO';
      const file = await gifMod.renderLeaderboardGif(rows, byMoney
        ? { unit: 'money', title: 'CHAMPIONSHIP POINTS', subtitle: 'TOP 10 RICHEST', footer: 'Powered by ' + app_, baseDir: __dirname }
        : { unit: 'wins', title: 'LUDO CHAMPIONS', subtitle: 'TOP 10 PLAYERS', footer: 'Powered by ' + app_, baseDir: __dirname });
      res.set('Cache-Control', 'no-cache').type('gif').sendFile(file);
    } catch (e) {
      console.error('[ludo] gif:', e.message);
      if (res.headersSent) return;
      if (e.code === 'MODULE_NOT_FOUND') return res.status(501).json({ error: 'Run: npm i gifenc axios fs-extra @napi-rs/canvas' });
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/ludo/sync', requireAuth, (req, res) => {
    try {
      const me = req.user;
      const open = Object.values(games)
        .filter((g) => g.status === 'waiting' && g.players[0] !== me.username && (!g.to || g.to === me.username))
        .slice(0, 30).map((g) => ({ id: g.id, bet: g.bet, priv: !!g.to, by: bf(g.players[0], me) }));
      const act = activeOf(me.username);
      const out = { now: Date.now(), money: walletOf(me), open, mine: act ? act.id : null, me: bf(me.username, me) };
      const id = String(req.query.game || '');
      if (id) {
        const g = games[id];
        if (!g || !g.players.includes(me.username)) out.game = null;
        else if (String(g.rev) !== String(req.query.rev)) out.game = view(g, me);
      }
      res.json(out);
    } catch (e) { console.error('[ludo] sync:', e); res.status(500).json({ error: e.message }); }
  });

  app.get('/api/ludo/events', requireAuth, (req, res) => {
    const me = req.user;
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders && res.flushHeaders();
    res.write(': connected\n\n');
    const name = me.username;
    let set = SSE.get(name);
    if (!set) { set = new Set(); SSE.set(name, set); }
    set.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000);
    const kill = () => { clearInterval(ping); const s = SSE.get(name); if (s) { s.delete(res); if (!s.size) SSE.delete(name); } };
    req.on('close', kill);
    req.on('aborted', kill);
    res.on('error', kill);
  });

  app.get('/ludo', requireAuth, (req, res) => {
    try {
      logActivity(req, req.user, 'page_view', 'ludo');
      const q = req.query || {};
      const meBrief = bf(req.user.username, req.user);
      const boot = {
        me: req.user.username,
        meUser: meBrief,
        embed: q.embed === '1',
        game: /^[a-f0-9]{10}$/.test(String(q.game || '')) ? String(q.game) : '',
        to: String(q.to || '').slice(0, 24),
        bet: Math.max(0, Math.floor(Number(q.bet) || 0)),
        emotes: EMO,
      };
      const html = page(SETTINGS || {}, boot);
      res.type('html').set('Cache-Control', 'no-store').send(withEmoji(html));
    } catch (e) { console.error('[ludo] page:', e); res.status(500).type('text').send('Ludo page error: ' + e.message); }
  });
  console.log('[ludo] ready. open /ludo');
}

// =====================================================================
// Animated leaderboard GIF (same design + animation as topmoney.js)
// Needs: npm i gifenc axios fs-extra @napi-rs/canvas
// =====================================================================
const LudoGif = (function () {
let fse, axios, GIFEncoder, quantize, applyPalette, createCanvas, loadImage, CACHE_DIR, ready = false;
function boot() {
	if (ready) return;
	fse = require("fs-extra");
	axios = require("axios");
	({ GIFEncoder, quantize, applyPalette } = require("gifenc"));
	let L;
	try { L = require("@napi-rs/canvas"); } catch (_) { L = require("canvas"); }
	createCanvas = L.createCanvas; loadImage = L.loadImage;
	CACHE_DIR = path.join(__dirname, "cache");
	fse.ensureDirSync(CACHE_DIR);
	try {
		for (const f of fse.readdirSync(CACHE_DIR)) {
			if (/^ludogif_.*\.gif$/i.test(f)) fse.unlinkSync(path.join(CACHE_DIR, f));
		}
	} catch (_) { /* ignore */ }
	ready = true;
}

const GIF = {
	title: "LUDO CHAMPIONS",
	subtitle: "TOP 10 PLAYERS",
	footer: "Powered by LUDO",
	unit: "wins",
	width: 900,
	introFrames: 22,
	holdFrames: 16,
	introDelay: 70,
	holdDelay: 90,
	cacheSeconds: 45,
	loop: false,
	endHoldMs: 60000
};

const REF_W = 2000, REF_H = 1600;
const BW = 880, BH = 230, GAP_X = 40, GAP_Y = 30;
const START_X = (REF_W - (BW * 2 + GAP_X)) / 2;
const START_Y = 240;
const TAU = Math.PI * 2;

const FONT_HEAD = 'Impact, "Arial Black", "DejaVu Sans", Arial, sans-serif';
const FONT_TEXT = 'Arial, "DejaVu Sans", sans-serif';
const RANK_COLORS = ["#facc15", "#cbd5e1", "#fb923c"];
const RED = "#dc2626";

function parseMoney(val) {
	if (typeof val === "number") return isNaN(val) ? 0 : val;
	if (typeof val === "string") {
		const n = parseFloat(val.replace(/,/g, ""));
		return isNaN(n) ? 0 : n;
	}
	return 0;
}

function formatMoney(val) {
	if (typeof val === "string") {
		const n = parseFloat(val.replace(/,/g, ""));
		if (isNaN(n)) return val;
		val = n;
	}
	if (typeof val !== "number" || isNaN(val)) return "0";
	const units = [
		{ v: 1e63, s: "Vg" }, { v: 1e60, s: "NoDc" }, { v: 1e57, s: "OcDc" }, { v: 1e54, s: "SpDc" },
		{ v: 1e51, s: "SxDc" }, { v: 1e48, s: "QiDc" }, { v: 1e45, s: "QaDc" }, { v: 1e42, s: "TDc" },
		{ v: 1e39, s: "DDc" }, { v: 1e36, s: "UDc" }, { v: 1e33, s: "Dc" }, { v: 1e30, s: "No" },
		{ v: 1e27, s: "Oc" }, { v: 1e24, s: "Sp" }, { v: 1e21, s: "Sx" }, { v: 1e18, s: "Qi" },
		{ v: 1e15, s: "Q" }, { v: 1e12, s: "T" }, { v: 1e9, s: "B" }, { v: 1e6, s: "M" }, { v: 1e3, s: "K" }
	];
	for (const u of units) {
		if (val >= u.v) return (val / u.v).toFixed(1).replace(/\.0$/, "") + u.s;
	}
	return String(Math.floor(val));
}

function makeFmt(unit) {
	if (unit === "money") return v => formatMoney(v);
	return v => { const n = Math.round(v); return n + (n === 1 ? " WIN" : " WINS"); };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

function rr(ctx, x, y, w, h, r) {
	r = Math.max(0, Math.min(r, w / 2, h / 2));
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function fitText(ctx, text, maxWidth, baseSize, minSize, face) {
	maxWidth = Math.max(60, maxWidth);
	let size = baseSize;
	ctx.font = `bold ${size}px ${face}`;
	while (ctx.measureText(text).width > maxWidth && size > minSize) {
		size -= 1;
		ctx.font = `bold ${size}px ${face}`;
	}
	let t = text;
	if (ctx.measureText(t).width > maxWidth) {
		while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
		t += "…";
	}
	return { text: t, size };
}

async function loadAvatar(src, baseDir) {
	try {
		if (!src) return null;
		src = normAvatar(src);
		if (!src) return null;
		if (/^data:/i.test(src)) return await loadImage(Buffer.from(src.slice(src.indexOf(",") + 1), "base64"));
		if (/^https?:\/\//i.test(src)) {
			const res = await axios.get(src, { responseType: "arraybuffer", timeout: 8000 });
			return await loadImage(Buffer.from(res.data));
		}
		const rel = decodeURIComponent(src.split("?")[0]).replace(/^\/+/, "");
		const roots = [
			path.join(baseDir, "public"),
			path.join(baseDir, "public", "uploads"),
			path.join(baseDir, "public", "avatars"),
			baseDir,
			path.join(baseDir, "uploads"),
			path.join(baseDir, "avatars"),
			path.join(baseDir, "data"),
			path.join(baseDir, "data", "uploads"),
		];
		for (const root of roots) {
			const file = path.resolve(root, rel);
			if (file.startsWith(path.resolve(root) + path.sep) && fse.existsSync(file)) return await loadImage(file);
		}
	} catch (_) { /* fall through */ }
	return null;
}

function drawAvatar(ctx, x, y, w, h, img, name) {
	ctx.save();
	ctx.beginPath();
	ctx.rect(x, y, w, h);
	ctx.clip();

	if (img) {
		const imgRatio = img.width / img.height;
		const boxRatio = w / h;
		let sx = 0, sy = 0, sw = img.width, sh = img.height;
		if (imgRatio > boxRatio) {
			sw = img.height * boxRatio;
			sx = (img.width - sw) / 2;
		} else {
			sh = img.width / boxRatio;
		}
		ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
	} else {
		const g = ctx.createLinearGradient(x, y, x + w, y + h);
		g.addColorStop(0, "#334155");
		g.addColorStop(1, "#0f172a");
		ctx.fillStyle = g;
		ctx.fillRect(x, y, w, h);
		ctx.fillStyle = "rgba(255,255,255,0.8)";
		ctx.font = `bold 80px ${FONT_HEAD}`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(String(name || "?").trim().charAt(0).toUpperCase() || "?", x + w / 2, y + h / 2);
	}
	ctx.restore();
}

function buildBackground(W, H, u, cfg) {
	const canvas = createCanvas(W, H);
	const ctx = canvas.getContext("2d");
	ctx.scale(u, u);

	ctx.fillStyle = "#000000";
	ctx.fillRect(0, 0, REF_W, REF_H);

	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	const title = fitText(ctx, cfg.title, REF_W - 400, 85, 40, FONT_HEAD);
	ctx.font = `bold ${title.size}px ${FONT_HEAD}`;
	ctx.fillStyle = "#ffffff";
	ctx.fillText(title.text, REF_W / 2, 110);

	ctx.fillStyle = RED;
	ctx.fillRect(200, 140, REF_W - 400, 6);

	const sub = fitText(ctx, cfg.subtitle, 600, 28, 14, FONT_TEXT);
	ctx.font = `bold ${sub.size}px ${FONT_TEXT}`;
	ctx.fillStyle = "rgba(255,255,255,0.7)";
	ctx.fillText(sub.text, REF_W / 2, 200);

	ctx.textAlign = "right";
	ctx.font = `italic 24px ${FONT_TEXT}`;
	ctx.fillStyle = "rgba(255,255,255,0.4)";
	ctx.fillText(cfg.footer, REF_W - 40, REF_H - 30);

	return canvas;
}

function buildCard(r, rank, avatar, valueFinal, u2) {
	const canvas = createCanvas(Math.ceil(BW * u2), Math.ceil(BH * u2));
	const ctx = canvas.getContext("2d");
	ctx.scale(u2, u2);

	const accent = rank <= 3 ? RANK_COLORS[rank - 1] : RED;

	rr(ctx, 0, 0, BW, BH, 15);
	ctx.fillStyle = "#111115";
	ctx.fill();
	const sheen = ctx.createLinearGradient(0, 0, BW, 0);
	sheen.addColorStop(0, "rgba(255,255,255,0.05)");
	sheen.addColorStop(1, "rgba(255,255,255,0)");
	rr(ctx, 0, 0, BW, BH, 15);
	ctx.fillStyle = sheen;
	ctx.fill();

	ctx.save();
	rr(ctx, 0, 0, BW, BH, 15);
	ctx.clip();
	ctx.fillStyle = accent;
	ctx.fillRect(0, 0, 15, BH);
	ctx.restore();

	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	const rk = fitText(ctx, String(rank), 100, 75, 40, FONT_HEAD);
	ctx.font = `bold ${rk.size}px ${FONT_HEAD}`;
	ctx.fillStyle = rank <= 3 ? accent : "#ffffff";
	ctx.fillText(rk.text, 80, 145);

	drawAvatar(ctx, 150, 25, 150, 180, avatar, r.name);
	ctx.strokeStyle = rank <= 3 ? accent : "rgba(255,255,255,0.18)";
	ctx.lineWidth = 3;
	ctx.strokeRect(150, 25, 150, 180);

	const moneyRight = BW - 40;
	const money = fitText(ctx, valueFinal, 300, 65, 28, FONT_HEAD);
	ctx.font = `bold ${money.size}px ${FONT_HEAD}`;
	const moneyW = ctx.measureText(money.text).width;

	const nameMax = (moneyRight - moneyW) - 330 - 50;
	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	const nm = fitText(ctx, String(r.name || "Unknown").toUpperCase(), nameMax, 50, 20, FONT_TEXT);
	ctx.font = `bold ${nm.size}px ${FONT_TEXT}`;
	ctx.fillText(nm.text, 330, 112);

	return { canvas, accent, moneyFont: `bold ${money.size}px ${FONT_HEAD}` };
}

function cardPos(i) {
	const col = i % 2;
	const row = Math.floor(i / 2);
	return { col, row, x: START_X + col * (BW + GAP_X), y: START_Y + row * (BH + GAP_Y) };
}

function drawFrame(ctx, f, total, cards, fmt) {
	const t = f / total;
	const pulse = 0.5 + 0.5 * Math.sin(t * TAU);

	for (let i = 0; i < cards.length; i++) {
		const c = cards[i];
		const p = cardPos(i);
		const start = Math.floor(i * 0.9);

		const appear = easeOut((f - start) / 7);
		if (appear <= 0) continue;
		const count = easeOut((f - start - 2) / 12);
		const dx = (p.col === 0 ? -1 : 1) * (1 - appear) * 420;
		const x = p.x + dx;

		ctx.save();
		ctx.globalAlpha = appear;
		ctx.drawImage(c.canvas, x, p.y, BW, BH);

		ctx.textAlign = "right";
		ctx.textBaseline = "alphabetic";
		ctx.font = c.moneyFont;
		ctx.fillStyle = i === 0 ? "#fde68a" : "#ffffff";
		ctx.fillText(fmt(c.value * count), x + BW - 40, p.y + 145);

		const barX = x + 330, barY = p.y + 186, barW = BW - 40 - 330, barH = 14;
		rr(ctx, barX, barY, barW, barH, 7);
		ctx.fillStyle = "rgba(255,255,255,0.10)";
		ctx.fill();
		const fw = Math.max(barH, barW * clamp(c.ratio, 0, 1) * count);
		const bg = ctx.createLinearGradient(barX, 0, barX + fw, 0);
		bg.addColorStop(0, c.accent);
		bg.addColorStop(1, i === 0 ? "#fff3b0" : "#ff8a8a");
		ctx.save();
		ctx.shadowColor = c.accent;
		ctx.shadowBlur = 14;
		rr(ctx, barX, barY, fw, barH, 7);
		ctx.fillStyle = bg;
		ctx.fill();
		ctx.restore();

		if (i === 0) {
			ctx.save();
			ctx.shadowColor = RANK_COLORS[0];
			ctx.shadowBlur = 24 + 22 * pulse;
			rr(ctx, x, p.y, BW, BH, 15);
			ctx.strokeStyle = `rgba(250,204,21,${(0.45 + 0.45 * pulse).toFixed(3)})`;
			ctx.lineWidth = 4;
			ctx.stroke();
			ctx.restore();
		}

		ctx.restore();
	}
}

async function renderGif(rows, cfg) {
	const W = cfg.width;
	const H = Math.round((W * REF_H) / REF_W);
	const u = W / REF_W;
	const fmt = makeFmt(cfg.unit);

	const avatars = await Promise.all(rows.map(r => loadAvatar(r.avatar, cfg.baseDir)));

	const topVal = Math.max(1, parseMoney(rows[0].value));
	const cards = rows.map((r, i) => {
		const value = parseMoney(r.value);
		const card = buildCard(r, i + 1, avatars[i], fmt(value), u);
		card.value = value;
		card.ratio = clamp(value / topVal, 0, 1);
		return card;
	});

	const bg = buildBackground(W, H, u, cfg);
	const frame = createCanvas(W, H);
	const ctx = frame.getContext("2d");
	const gif = GIFEncoder();
	const total = cfg.introFrames + cfg.holdFrames;

	for (let f = 0; f < total; f++) {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.clearRect(0, 0, W, H);
		ctx.drawImage(bg, 0, 0);

		ctx.save();
		ctx.scale(u, u);
		drawFrame(ctx, f, total, cards, fmt);
		ctx.restore();

		const rgba = ctx.getImageData(0, 0, W, H).data;
		const palette = quantize(rgba, 256);
		const index = applyPalette(rgba, palette);
		const isLast = f === total - 1;
		let delay = f < cfg.introFrames ? cfg.introDelay : cfg.holdDelay;
		if (isLast && !cfg.loop) delay = cfg.endHoldMs;
		const opts = { palette, delay };
		if (f === 0) opts.repeat = cfg.loop ? 0 : -1;
		gif.writeFrame(index, W, H, opts);

		if (f % 2 === 1) await new Promise(r => setImmediate(r));
	}

	gif.finish();
	const file = path.join(CACHE_DIR, `ludogif_${Date.now()}.gif`);
	await fse.writeFile(file, Buffer.from(gif.bytes()));
	return file;
}

let renderQueue = Promise.resolve();
const cache = new Map();

function renderLeaderboardGif(rows, opts) {
	const cfg = Object.assign({}, GIF, opts || {});
	cfg.baseDir = cfg.baseDir || __dirname;
	rows = (rows || []).slice(0, 10);
	if (!rows.length) return Promise.reject(new Error("No data"));

	const run = async () => {
		boot();
		const sig = cfg.unit + "|" + cfg.title + "|" + rows.map(r => `${r.id}:${parseMoney(r.value)}:${r.name}:${r.avatar || ''}`).join("|");
		const hit = cache.get(sig);
		if (hit && Date.now() - hit.at < cfg.cacheSeconds * 1000 && fse.existsSync(hit.path)) return hit.path;

		const file = await renderGif(rows, cfg);

		if (hit && hit.path !== file) {
			const old = hit.path;
			const tm = setTimeout(() => fse.remove(old).catch(() => {}), 120000);
			if (tm.unref) tm.unref();
		}
		cache.set(sig, { at: Date.now(), path: file });
		return file;
	};
	const p = renderQueue.then(run);
	renderQueue = p.catch(() => {});
	return p;
}

return { renderLeaderboardGif };
})();

const CSS = `
:root{
  --bg:#09327c;--bg2:#051b46;--bg3:#124cb8;
  --sf:#0b398c;--sf2:#082864;--sf3:#0f46a8;
  --tx:#f8fbff;--mu:#a9c2ef;--ln:rgba(255,212,59,.35);
  --a:#2563eb;--a2:#1d4ed8;--gold:#ffd43b;--gold2:#f59e0b;
  --sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);
  --sal:env(safe-area-inset-left,0px);--sar:env(safe-area-inset-right,0px);
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{
  margin:0;height:100%;min-height:100%;
  background:
    radial-gradient(circle at 50% 0%,#1658c7 0%,#09327c 48%,#051b46 100%);
  background-color:var(--bg);
  color:var(--tx);
  font:15px/1.35 "Hind Siliguri","Noto Sans Bengali","Inter",system-ui,sans-serif;
  -webkit-user-select:none;user-select:none;
  overscroll-behavior:contain;-webkit-text-size-adjust:100%;
}
body:before{
  content:"";position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.12;
  background-image:
    linear-gradient(45deg,#ffffff 25%,transparent 25%),
    linear-gradient(-45deg,#ffffff 25%,transparent 25%),
    linear-gradient(45deg,transparent 75%,#ffffff 75%),
    linear-gradient(-45deg,transparent 75%,#ffffff 75%);
  background-size:36px 36px;background-position:0 0,0 18px,18px -18px,-18px 0;
}
input,button{font:inherit;color:inherit;touch-action:manipulation}
input{-webkit-user-select:text;user-select:text}
button{background:none;border:0;padding:0;cursor:pointer}
a{color:inherit;text-decoration:none}

#app{
  position:relative;z-index:1;max-width:480px;margin:0 auto;
  min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;
  padding-left:var(--sal);padding-right:var(--sar);
  padding-bottom:calc(12px + var(--sab));overflow-x:hidden;
}
body.in-game #app{
  height:100vh;height:100dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;
  padding-bottom:calc(6px + var(--sab));
}

.bar{
  position:sticky;top:0;z-index:25;display:flex;align-items:center;gap:6px;
  padding:calc(var(--sat) + 5px) 8px 5px;
  background:linear-gradient(180deg,rgba(7,37,92,.96),rgba(7,37,92,.86));
  border-bottom:1.5px solid rgba(255,212,59,.35);
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);flex:none;
}
body.in-game .bar{padding:calc(var(--sat) + 4px) 8px 4px}
.bar h1{margin:0 0 0 2px;font-size:20px;font-weight:900;letter-spacing:-.3px;font-family:"Inter","Hind Siliguri",sans-serif;white-space:nowrap;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.35)}
.bar h1 i{font-style:normal;color:var(--gold)}
.grow{flex:1;min-width:0}
.ib{width:38px;height:38px;min-width:38px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);touch-action:manipulation}
.ib:active{background:rgba(255,212,59,.25);transform:scale(.94)}
.ib.dng-ic{color:#fca5a5;border-color:rgba(248,113,113,.35);background:rgba(239,68,68,.15)}
.wal{
  background:linear-gradient(180deg,#ffe066,#f59e0b);color:#3b2300;
  border-radius:18px;padding:4px 11px;font-size:13px;font-weight:900;
  border:1.5px solid #fff3b0;
  box-shadow:0 3px 10px rgba(0,0,0,.35);white-space:nowrap;
}

#main{flex:1;display:flex;flex-direction:column;min-height:0}
body.in-game #main{justify-content:center;gap:6px;padding:4px 0 2px}

/* ---------- lobby (royal blue + gold theme) ---------- */
.card{
  background:linear-gradient(180deg,rgba(12,58,140,.96),rgba(7,37,92,.96));
  border:1.5px solid rgba(255,212,59,.38);border-radius:18px;
  margin:8px 10px;padding:14px;
  box-shadow:0 10px 26px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.12);
}
.card h3{margin:0 0 10px;font-size:15.5px;font-weight:800;color:#ffe066}
.hint{color:var(--mu);font-size:12.5px;margin-top:8px}
.hero{
  display:flex;align-items:center;gap:12px;
  background:linear-gradient(135deg,#1253c4,#0b388a 58%,#062159);
  color:#fff;border:2px solid var(--gold);position:relative;overflow:hidden;
}
.hero:after{content:"";position:absolute;right:-30px;top:-40px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,rgba(255,212,59,.32),transparent 70%)}
.hero .hav{position:relative;z-index:1;padding:2.5px;border-radius:14px;background:linear-gradient(145deg,#ffe08a,#f59e0b);display:flex;flex:none;box-shadow:0 6px 14px rgba(0,0,0,.35)}
.lvb{flex:none;width:54px;height:54px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(145deg,#ffe066,#f59e0b);color:#3b2300;font-weight:900;font-size:11px;line-height:1.05;text-align:center;border:1.5px solid #fff3b0;box-shadow:0 6px 16px rgba(0,0,0,.35);position:relative;z-index:1}
.lvb b{display:block;font-size:21px}
.xp{height:8px;border-radius:5px;background:rgba(255,255,255,.18);overflow:hidden;margin:6px 0 4px}
.xp i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#ffe066,#ff9d2e);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.hero small{opacity:.9;font-size:12px;color:#dbeafe}
.sg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
.sc{background:rgba(4,20,54,.55);border:1px solid rgba(255,212,59,.26);border-radius:12px;padding:8px 3px;text-align:center}
.sc b{display:block;font-size:16.5px;font-weight:900;color:#ffe066;font-variant-numeric:tabular-nums}
.sc small{color:var(--mu);font-size:11px}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.chip{padding:0 14px;height:38px;border-radius:19px;background:rgba(4,20,54,.55);border:1.5px solid rgba(255,212,59,.28);color:#eaf2ff;font-weight:700;font-size:13.5px;transition:transform .12s;touch-action:manipulation}
.chip:active{transform:scale(.95)}
.chip.on{background:linear-gradient(180deg,#ffe066,#f59e0b);border-color:#fff3b0;color:#3b2300;box-shadow:0 4px 12px rgba(245,158,11,.4)}
.f{display:block;width:100%;padding:11px 14px;border-radius:12px;border:1.5px solid rgba(255,212,59,.32);background:rgba(4,20,54,.65);color:#fff;outline:0;margin-top:10px;font-size:16px}
.f::placeholder{color:#8faad9}
.f:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(255,212,59,.22)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:22px;background:rgba(255,255,255,.1);border:1.5px solid rgba(255,255,255,.22);color:#fff;font-weight:800;font-size:14.5px;transition:transform .12s;touch-action:manipulation}
.btn.pri{background:linear-gradient(180deg,#ffe066,#f59e0b);border-color:#fff3b0;color:#3b2300;box-shadow:0 6px 18px rgba(0,0,0,.35)}
.btn.gold{background:linear-gradient(180deg,#ffe066,#ff9d2e);border-color:#fff3b0;color:#3b2300;box-shadow:0 6px 18px rgba(245,158,11,.4)}
.btn.dng{color:#fca5a5;border-color:rgba(248,113,113,.4);background:rgba(239,68,68,.18)}
.btn.full{width:100%;margin-top:12px}
.btn:disabled{opacity:.45;box-shadow:none}
.btn:active:not(:disabled){transform:scale(.96)}
.room{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid rgba(255,212,59,.18)}
.room:first-of-type{border-top:0}
.room b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff}
.room small{display:block;color:var(--mu);font-size:12.5px}
.av{position:relative;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;overflow:hidden;flex:none;line-height:1;text-transform:uppercase;background:#1e3a8a}
.av.sq{border-radius:10px}
.av img{width:100%;height:100%;object-fit:cover;object-position:center top;display:block}
.av .fb{display:grid;place-items:center;width:100%;height:100%}
.empty{text-align:center;color:var(--mu);padding:16px 0;font-size:13.5px}
.lbr{display:flex;align-items:center;gap:9px;padding:8px 6px;border-radius:12px}
.lbr.me{background:rgba(255,212,59,.16);border:1px solid rgba(255,212,59,.3)}
.lbr .rk{width:26px;text-align:center;font-weight:900;font-size:15px;color:var(--gold);flex:none}
.lbr .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;font-weight:700;color:#fff}
.lbr small{display:block;color:var(--mu);font-size:12px}
.lbr .sc2{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13.5px;flex:none;color:#ffe066}
.lv{display:inline-block;margin-left:5px;color:#fbbf24;font-size:12px;font-weight:900;white-space:nowrap}

/* ---------- game screen (matches Ludo King royal blue + gold screenshot) ---------- */
.gtop{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:0 10px;min-height:22px;flex:none;
}
.pot{color:#ffe066;font-weight:800;font-size:12.5px;white-space:nowrap}
.pot b{color:#fff}
.st-pill{
  font-size:12px;font-weight:800;color:#fff;
  background:rgba(4,20,54,.62);border:1px solid rgba(255,212,59,.45);
  border-radius:12px;padding:2px 10px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:65%;
}
.st-pill.my{background:rgba(255,212,59,.2);border-color:var(--gold);color:#ffe066;animation:stPulse 1.2s ease-in-out infinite alternate}
@keyframes stPulse{from{box-shadow:0 0 0 rgba(255,212,59,0)}to{box-shadow:0 0 12px rgba(255,212,59,.45)}}

.bw{
  position:relative;margin:0 auto;
  width:min(calc(100% - 12px),calc(100dvh - 255px),450px);
  aspect-ratio:1/1;
  border-radius:16px;padding:4px;
  background:linear-gradient(145deg,#ffe066,#f59e0b 65%,#b45309);
  box-shadow:0 14px 32px rgba(0,0,0,.52),0 0 0 2px rgba(255,243,176,.22);
  line-height:0;flex:none;touch-action:manipulation;
}
@supports not (height:100dvh){.bw{width:min(calc(100% - 12px),calc(100vh - 255px),450px)}}
.bw.shake{animation:bsh .35s}
@keyframes bsh{20%{transform:translate(-3px,1px)}40%{transform:translate(3px,-2px)}60%{transform:translate(-2px,2px)}80%{transform:translate(2px,-1px)}}
.bw svg{border-radius:12px;overflow:hidden;background:#fff;width:100%;height:100%;display:block;touch-action:manipulation}

/* Emoji pop sits in the VERTICAL MIDDLE SIDE facing opposite (never at the top!) */
.emo-mid{
  position:absolute;top:50%;left:0;right:0;transform:translateY(-50%);
  pointer-events:none;z-index:30;height:0;
}
.eb{
  position:absolute;top:0;transform:translateY(-50%);
  display:flex;align-items:center;gap:6px;
  background:linear-gradient(180deg,#ffffff,#e8f1ff);
  color:#0c2b66;border:2.5px solid var(--gold);
  border-radius:28px;padding:5px 12px 5px 7px;
  box-shadow:0 10px 26px rgba(0,0,0,.48);
  white-space:nowrap;
}
.eb.l{left:8px;border-bottom-left-radius:8px;animation:ebL 2.3s cubic-bezier(.2,.95,.3,1) forwards}
.eb.r{right:8px;flex-direction:row-reverse;padding:5px 7px 5px 12px;border-bottom-right-radius:8px;animation:ebR 2.3s cubic-bezier(.2,.95,.3,1) forwards}
.eb .em-g{font-size:38px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.18))}
.eb .em-av{width:26px;height:26px;border-radius:50%;overflow:hidden;border:2px solid var(--cc,#ffd43b);flex:none}
@keyframes ebL{
  0%{opacity:0;transform:translate(-26px,-50%) scale(.4)}
  14%{opacity:1;transform:translate(6px,-50%) scale(1.12)}
  26%{opacity:1;transform:translate(0,-50%) scale(1)}
  82%{opacity:1;transform:translate(0,-50%) scale(1)}
  100%{opacity:0;transform:translate(18px,-58%) scale(.82)}
}
@keyframes ebR{
  0%{opacity:0;transform:translate(26px,-50%) scale(.4)}
  14%{opacity:1;transform:translate(-6px,-50%) scale(1.12)}
  26%{opacity:1;transform:translate(0,-50%) scale(1)}
  82%{opacity:1;transform:translate(0,-50%) scale(1)}
  100%{opacity:0;transform:translate(-18px,-58%) scale(.82)}
}

.tk{transition:transform .14s linear}
.tk .in{transform-origin:0 0}
.tk.sm .in{transform:scale(.62)}
.tk .hit{fill:transparent;pointer-events:none}
.tk .rg{display:none;fill:rgba(255,212,59,.26);stroke:#ffe066;stroke-width:.11}
.tk.can{cursor:pointer}
.tk.can .hit{pointer-events:all}
.tk.can .rg{display:block;animation:pu .7s infinite alternate}
@keyframes pu{from{stroke-opacity:.35;transform:scale(.92)}to{stroke-opacity:1;transform:scale(1.1)}}
.hlr{fill:none;stroke-width:.09;animation:hlp 1.1s ease-in-out infinite alternate}
@keyframes hlp{from{stroke-opacity:.2}to{stroke-opacity:.85}}

/* Side-by-side 2-player pods (exact match to screenshot Maya Bot / Elena Bot) */
.pods{
  display:grid;grid-template-columns:1fr 1fr;gap:8px;
  margin:2px 8px 0;flex:none;
}
.pod{
  position:relative;display:flex;flex-direction:column;gap:6px;
  padding:8px 9px 10px;border-radius:14px;
  background:linear-gradient(180deg,#0c429c 0%,#082861 100%);
  border:2px solid rgba(255,212,59,.55);
  box-shadow:0 8px 20px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.15);
  transition:border-color .22s,box-shadow .22s,opacity .22s;
  min-width:0;
}
.pod.turn{
  border-color:#ffe066;
  box-shadow:0 0 0 2px rgba(255,224,102,.32),0 10px 24px rgba(0,0,0,.46);
}
.pod-top{display:flex;align-items:center;gap:5px;min-width:0}
.pod-dot{width:11px;height:11px;border-radius:50%;background:var(--cc);border:1.5px solid #fff;flex:none;box-shadow:0 0 6px var(--cc)}
.pod-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800;font-size:13.5px;color:#fff}
.pod-lv{color:#fbbf24;font-weight:900;font-size:11.5px;white-space:nowrap;flex:none}
.pod-mid{display:flex;align-items:center;justify-content:space-between;gap:6px}
.pod.right .pod-mid{flex-direction:row-reverse}
.pod-av{
  width:52px;height:52px;flex:none;padding:2px;border-radius:12px;
  background:var(--cc);box-shadow:0 4px 10px rgba(0,0,0,.35);
  display:flex;
}
.pod-av .av{width:100%!important;height:100%!important;border-radius:10px}
.dc-box{
  width:52px;height:52px;flex:none;padding:3px;border-radius:13px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--cc) 90%,#fff),var(--cc));
  box-shadow:0 4px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.5);
  display:grid;place-items:center;cursor:default;touch-action:manipulation;
  transition:transform .12s,box-shadow .2s;
}
.dc-box svg{width:100%;height:100%;display:block;border-radius:9px}
.dc-box.ready{
  cursor:pointer;
  box-shadow:0 0 0 3px #ffe066,0 0 16px rgba(255,224,102,.85);
  animation:dGlow 1s ease-in-out infinite alternate;
}
.dc-box.ready:active{transform:scale(.92)}
@keyframes dGlow{from{transform:scale(1)}to{transform:scale(1.07)}}
.dc-box.roll svg{animation:shake .52s}
@keyframes shake{0%{transform:rotate(0)}20%{transform:rotate(-24deg) scale(1.12)}45%{transform:rotate(20deg)}70%{transform:rotate(-10deg) scale(1.06)}100%{transform:rotate(0)}}
.pod-bot{display:flex;align-items:center;gap:6px;min-height:14px}
.pips{display:flex;gap:4px;align-items:center}
.pips i{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.14);border:1.5px solid rgba(255,255,255,.38)}
.pips i.on{background:var(--cc);border-color:#fff;box-shadow:0 0 6px var(--cc)}
.pod-cnt{font-size:11.5px;font-weight:900;color:#eaf2ff;font-variant-numeric:tabular-nums}
.pod-tm{margin-left:auto;font-size:11.5px;font-weight:900;color:#ffe066;font-variant-numeric:tabular-nums}
.pod-tm.lo{color:#ff6b6b;animation:tick 1s infinite}
@keyframes tick{50%{opacity:.4}}
.tbar{position:absolute;left:9px;right:9px;bottom:4px;height:4px;border-radius:2px;background:rgba(0,0,0,.38);overflow:hidden}
.tbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--gold),#fff3b0);border-radius:2px;transition:width .25s linear}
.tbar i.lo{background:#ef4444}
.pod-wait{display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;min-height:76px;color:#dbeafe;font-size:12.5px;font-weight:700;gap:4px}

/* ---------- bottom corner dock: Quick Chat (left corner) + Emoji (bottom-right) ---------- */
.dock{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  margin:2px 8px 0;flex:none;
}
.qchat-btn{
  position:relative;width:44px;height:44px;min-width:44px;border-radius:14px;
  display:grid;place-items:center;color:#3b2300;
  background:linear-gradient(180deg,#ffe066,#f59e0b);
  border:2px solid #fff3b0;
  box-shadow:0 6px 14px rgba(0,0,0,.4);
  touch-action:manipulation;flex:none;
}
.qchat-btn:active{transform:scale(.92)}
.qchat-btn .bdg{
  position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;padding:0 4px;
  border-radius:9px;background:#ef4444;color:#fff;font-size:10.5px;font-weight:900;
  display:grid;place-items:center;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);
}
.qchat-btn .bdg:empty,.qchat-btn .bdg[data-n="0"]{display:none}
.emo{
  display:flex;align-items:center;gap:5px;margin-left:auto;
  padding:4px 6px;border-radius:24px;
  background:linear-gradient(180deg,rgba(12,58,140,.92),rgba(7,37,92,.92));
  border:1.5px solid rgba(255,212,59,.45);
  box-shadow:0 6px 14px rgba(0,0,0,.35);
  overflow-x:auto;scrollbar-width:none;max-width:calc(100% - 52px);
}
.emo::-webkit-scrollbar{display:none}
.emo button{
  width:36px;height:36px;min-width:36px;border-radius:50%;
  background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);
  font-size:19px;display:grid;place-items:center;transition:transform .12s;
  touch-action:manipulation;
}
.emo button:active{transform:scale(.82);background:rgba(255,212,59,.3)}

/* ---------- Live Chat Popup Overlay ---------- */
.qc-bg{
  position:fixed;inset:0;z-index:44;background:rgba(2,10,28,.45);
  backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);
  display:none;
}
.qc-bg.on{display:block}
.qc-pop{
  position:fixed;left:50%;bottom:calc(62px + var(--sab));
  transform:translate(-50%,16px) scale(.96);opacity:0;pointer-events:none;
  width:min(calc(100% - 16px),440px);max-height:min(62dvh,420px);
  display:flex;flex-direction:column;
  background:linear-gradient(180deg,#0f4199 0%,#07255c 100%);
  border:2px solid var(--gold);border-radius:18px;
  box-shadow:0 20px 48px rgba(0,0,0,.62);
  z-index:45;overflow:hidden;
  transition:opacity .18s ease,transform .2s cubic-bezier(.2,.9,.3,1);
}
.qc-pop.on{opacity:1;pointer-events:all;transform:translate(-50%,0) scale(1)}
.qc-hd{
  display:flex;align-items:center;gap:8px;padding:9px 12px;
  background:rgba(4,20,54,.55);border-bottom:1.5px solid rgba(255,212,59,.3);flex:none;
}
.qc-hd b{font-size:14.5px;color:#ffe066;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qc-hd small{color:#cfe0ff;font-size:11.5px;display:block;font-weight:600}
.qc-x{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font-size:18px;font-weight:900;display:grid;place-items:center;flex:none}
.qc-list{
  flex:1;min-height:110px;max-height:240px;overflow-y:auto;-webkit-overflow-scrolling:touch;
  padding:10px;display:flex;flex-direction:column;gap:8px;
}
.qc-empty{margin:auto;color:var(--mu);font-size:12.5px;text-align:center;padding:18px 8px}
.qm{display:flex;align-items:flex-end;gap:7px;max-width:88%}
.qm.me{align-self:flex-end;flex-direction:row-reverse}
.qm .qb{
  background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);
  color:#fff;padding:7px 11px;border-radius:14px 14px 14px 4px;font-size:13.5px;line-height:1.3;word-break:break-word;
}
.qm.me .qb{
  background:linear-gradient(180deg,#ffe066,#f59e0b);color:#3b2300;
  border-color:#fff3b0;border-radius:14px 14px 4px 14px;font-weight:700;
}
.qm .qt{font-size:10px;color:#9cb7ea;margin-top:2px;display:block}
.qm.me .qt{text-align:right;color:#dbeafe}
.qc-chips{
  display:flex;gap:5px;padding:6px 10px 4px;overflow-x:auto;scrollbar-width:none;
  border-top:1px solid rgba(255,255,255,.1);flex:none;
}
.qc-chips::-webkit-scrollbar{display:none}
.qc-chips button{
  flex:none;padding:5px 10px;border-radius:14px;font-size:12px;font-weight:700;
  background:rgba(255,212,59,.14);border:1px solid rgba(255,212,59,.45);color:#ffe066;
  white-space:nowrap;touch-action:manipulation;
}
.qc-chips button:active{background:var(--gold);color:#3b2300}
.qc-in{
  display:flex;gap:6px;padding:6px 10px 10px;flex:none;
}
.qc-in input{
  flex:1;min-width:0;height:40px;border-radius:20px;padding:0 14px;
  background:rgba(4,20,54,.72);border:1.5px solid rgba(255,212,59,.35);
  color:#fff;font-size:16px;outline:0;
}
.qc-in input:focus{border-color:var(--gold)}
.qc-in button{
  height:40px;padding:0 16px;border-radius:20px;flex:none;
  background:linear-gradient(180deg,#ffe066,#f59e0b);color:#3b2300;
  font-weight:900;font-size:13.5px;border:1.5px solid #fff3b0;
}

/* ---------- overlays, confetti, toast ---------- */
.ov{position:fixed;inset:0;background:rgba(2,10,28,.76);display:grid;place-items:center;z-index:55;padding:18px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.ov>div{background:linear-gradient(180deg,#0f4199,#07255c);border:2px solid var(--gold);border-radius:24px;padding:24px 20px 18px;max-width:340px;width:100%;text-align:center;animation:pop .32s cubic-bezier(.2,1.4,.4,1);box-shadow:0 24px 60px rgba(0,0,0,.6);position:relative;overflow:hidden;color:#fff}
.ov.win>div:before{content:"";position:absolute;left:50%;top:-90px;width:260px;height:260px;margin-left:-130px;background:radial-gradient(circle,rgba(255,215,106,.5),transparent 65%)}
.ov .tro{font-size:52px;line-height:1;position:relative;animation:bob 1.6s ease-in-out infinite alternate}
@keyframes bob{to{transform:translateY(-6px) rotate(5deg)}}
.ov h2{margin:8px 0 6px;font-size:24px;position:relative;color:#ffe066}
.ov p{margin:0 0 12px;color:#dbeafe;position:relative;font-size:14px}
.ov .gain{font-size:22px;font-weight:900;margin-bottom:4px;position:relative}
.ov .xpg{display:inline-block;padding:3px 12px;border-radius:12px;background:rgba(255,212,59,.18);border:1px solid var(--gold);color:#ffe066;font-weight:800;font-size:12.5px;margin-bottom:8px;position:relative}
.ov-btns{display:flex;gap:10px;margin-top:10px}
.ov-btns .btn{flex:1;margin:0}
@keyframes pop{from{transform:scale(.82);opacity:0}to{transform:none;opacity:1}}
.cf{position:fixed;top:-12px;width:9px;height:14px;z-index:65;pointer-events:none;animation:fall linear forwards}
@keyframes fall{to{transform:translateY(105vh) rotate(720deg);opacity:.9}}
#toast{position:fixed;left:50%;bottom:calc(68px + var(--sab));transform:translate(-50%,20px);background:#07255c;border:1.5px solid var(--gold);color:#fff;padding:9px 16px;border-radius:14px;opacity:0;pointer-events:none;transition:.25s;z-index:99;max-width:88%;text-align:center;font-size:13.5px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#toast.on{opacity:1;transform:translate(-50%,0)}

@media (max-height:700px){
  .bw{width:min(calc(100% - 12px),calc(100dvh - 230px),410px)}
  .pod{padding:6px 8px 9px;gap:4px}
  .pod-av,.dc-box{width:46px;height:46px}
  .emo button{width:33px;height:33px;min-width:33px;font-size:17px}
  .qchat-btn{width:40px;height:40px;min-width:40px}
}
@media (max-width:360px){
  .bar h1{font-size:18px}
  .wal{font-size:12px;padding:4px 9px}
  .pods{gap:6px;margin:2px 6px 0}
  .pod{padding:6px 7px 9px}
  .pod-av,.dc-box{width:44px;height:44px}
  .pod-nm{font-size:12.5px}
  .emo{gap:4px;padding:3px 5px}
  .emo button{width:31px;height:31px;min-width:31px;font-size:16px}
  .dock{margin:2px 6px 0;gap:5px}
}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

function client(BOOT) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NS = 'http://www.w3.org/2000/svg';
  // Classic 4-color board matching reference: Blue (top-left), Red (top-right), Green (bottom-right), Yellow (bottom-left)
  // Server 1v1 uses START=[0,26]: player 0 = Blue (top-left), player 1 = Green (bottom-right)
  const PC = [
    { name: 'Blue', a: '#4bb4ff', b: '#0d7ae5', dark: '#064d99', rim: '#1692f6' },
    { name: 'Green', a: '#4ade80', b: '#059c3f', dark: '#045f26', rim: '#059c3f' },
  ];
  const RED_C = { a: '#ff6b6b', b: '#e51f24', dark: '#991115' };
  const YEL_C = { a: '#fff066', b: '#f6c80e', dark: '#a67b00' };
  const COL = [PC[0].b, PC[1].b];
  const START = [0, 26];
  const TRACK = [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [14, 7], [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [7, 14], [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6]];
  const HOME = [[[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]], [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]]];
  // Active 1v1 yards: Blue (top-left) & Green (bottom-right)
  const BASE = [[[2.05, 2.05], [3.95, 2.05], [2.05, 3.95], [3.95, 3.95]], [[11.05, 11.05], [12.95, 11.05], [11.05, 12.95], [12.95, 12.95]]];
  // Decorative yards: Red (top-right) & Yellow (bottom-left)
  const DECO_RED = [[11.05, 2.05], [12.95, 2.05], [11.05, 3.95], [12.95, 3.95]];
  const DECO_YEL = [[2.05, 11.05], [3.95, 11.05], [2.05, 12.95], [3.95, 12.95]];
  const STAR_CELLS = [8, 21, 34, 47];
  const DOTS = {
    1: [[30, 30]],
    2: [[17, 17], [43, 43]],
    3: [[17, 17], [30, 30], [43, 43]],
    4: [[17, 17], [43, 17], [17, 43], [43, 43]],
    5: [[17, 17], [43, 17], [30, 30], [17, 43], [43, 43]],
    6: [[17, 15], [43, 15], [17, 30], [43, 30], [17, 45], [43, 45]],
  };
  const EM = BOOT.emotes || ['😀', '😂', '😡', '😭', '👏', '🔥'];
  const QUICK_CHATS = ['Good luck!', 'Nice move!', 'Oops!', 'Hurry up!', 'GG!', 'Rematch?'];
  const S = {
    id: null, rev: 0, g: null, open: [], view: '', money: 0, lastN: null,
    capRev: 0, finRev: 0, recv: 0, bet: BOOT.bet || 100, busy: false,
    myTurn: false, doneRev: 0, ev: null, stats: null, meUser: BOOT.meUser || null,
    emoteAt: 0, chatAt: 0, tick: -1, chat: [], chatOpen: false, unread: 0,
  };
  const T = {};
  let toastT, diceIv, polling = false, ac = null;

  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); };
  const mfmt = (n) => { n = Number(n) || 0; for (const x of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= x[0]) return (n / x[0]).toFixed(1).replace(/\.0$/, '') + x[1]; return String(Math.floor(n)); };
  const tfmt = (ts) => { try { const d = new Date(ts); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  async function api(p, body) {
    const opt = { method: body ? 'POST' : 'GET', headers: {} };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch(p, opt);
    if (r.status === 401) { location.href = '/login'; throw new Error('Login required'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }

  // ---------- avatar rendering with full fallback & error protection ----------
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  function normAv(src) {
    if (!src) return null;
    if (typeof src === 'object') src = src.url || src.src || src.path || src.avatar || '';
    src = String(src || '').trim();
    if (!src || src === 'null' || src === 'undefined') return null;
    if (/^(javascript|vbscript|file):/i.test(src)) return null;
    if (/^data:/i.test(src)) return /^data:image\//i.test(src) ? src : null;
    if (/^(https?:|blob:|\/)/i.test(src)) return src;
    return '/' + src.replace(/^\.?\//, '');
  }
  function getAv(u) {
    if (!u || typeof u !== 'object') return null;
    const keys = ['avatar', 'avatarUrl', 'avatar_url', 'photo', 'photoURL', 'photoUrl', 'pic', 'picture', 'profilePic', 'profile_pic', 'profilePicture', 'profile_picture', 'image', 'img', 'pfp'];
    for (const k of keys) {
      const v = normAv(u[k]);
      if (v) return v;
    }
    return null;
  }
  window.__ludoAvErr = function (img) {
    try {
      const host = img.parentNode;
      if (!host) return;
      const ch = img.getAttribute('data-ch') || '?';
      const bg = img.getAttribute('data-bg') || '';
      if (bg) host.style.background = bg;
      img.remove();
      const s = document.createElement('span');
      s.className = 'fb';
      s.textContent = ch;
      host.appendChild(s);
    } catch (e) {}
  };
  function av(u, size, sq) {
    u = u || {};
    const sz = size || 40;
    const name = u.displayName || u.title || u.username || '?';
    const uname = u.username || u.displayName || name;
    const h = hue(uname);
    const ch = (Array.from(String(name))[0] || '?').toUpperCase();
    const bg = 'linear-gradient(135deg,hsl(' + h + ',70%,52%),hsl(' + ((h + 40) % 360) + ',70%,40%))';
    const src = getAv(u);
    const cls = 'av' + (sq ? ' sq' : '');
    if (src) {
      return '<span class="' + cls + '" style="width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * 0.44) + 'px;background:' + bg + '"><img src="' + esc(src) + '" alt="' + esc(name) + '" referrerpolicy="no-referrer" decoding="async" data-ch="' + esc(ch) + '" data-bg="' + esc(bg) + '" onerror="window.__ludoAvErr(this)"></span>';
    }
    return '<span class="' + cls + '" style="width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * 0.44) + 'px;background:' + bg + '"><span class="fb">' + esc(ch) + '</span></span>';
  }

  const diceSvg = (n, pipCol) => '<svg viewBox="0 0 60 60" width="60" height="60"><defs><linearGradient id="dg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dde5f2"/></linearGradient></defs><rect x="2" y="2" width="56" height="56" rx="12" fill="url(#dg)" stroke="rgba(255,255,255,.9)" stroke-width="2"/><rect x="6" y="5" width="48" height="22" rx="9" fill="#fff" opacity=".65"/>' + (DOTS[n || 1] || DOTS[1]).map((d) => '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="5.6" fill="' + (n ? '#1e293b' : (pipCol || '#64748b')) + '" opacity="' + (n ? '1' : '.42') + '"/>').join('') + '</svg>';
  function setMoney(m) { if (m != null) { S.money = m; const b = $('#bal'); if (b) b.textContent = '💰 ' + mfmt(m); } }

  // ---------- custom mobile-friendly confirm modal ----------
  function askConfirm(title, desc, yesLabel, onYes) {
    const old = $('#cfm'); if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'cfm';
    el.className = 'ov';
    el.innerHTML = '<div><h2 style="font-size:21px;margin:0 0 6px">' + esc(title) + '</h2><p>' + esc(desc) + '</p><div class="ov-btns"><button class="btn" id="cfmNo">Cancel</button><button class="btn pri" id="cfmYes">' + esc(yesLabel) + '</button></div></div>';
    document.body.appendChild(el);
    el.querySelector('#cfmNo').onclick = () => el.remove();
    el.querySelector('#cfmYes').onclick = () => { el.remove(); onYes(); };
  }

  // ---------- sound + haptics ----------
  const sfxOn = () => { try { return localStorage.getItem('ludo_sfx') !== '0'; } catch (e) { return true; } };
  const vib = (p) => { if (sfxOn() && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } };
  function beep(f, d, type, vol, when) {
    if (!sfxOn()) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (when || 0);
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const SFX = {
    roll() { [300, 380, 460, 540, 620].forEach((f, i) => beep(f, 0.05, 'square', 0.05, i * 0.06)); },
    step() { beep(560, 0.05, 'sine', 0.08); },
    cap() { beep(220, 0.18, 'sawtooth', 0.1); beep(140, 0.25, 'sawtooth', 0.1, 0.1); },
    home() { [660, 880, 1100].forEach((f, i) => beep(f, 0.12, 'triangle', 0.12, i * 0.08)); },
    turn() { beep(880, 0.1, 'sine', 0.1); beep(1320, 0.12, 'sine', 0.08, 0.1); },
    emo() { beep(740, 0.07, 'sine', 0.08); beep(990, 0.09, 'sine', 0.07, 0.07); },
    chat() { beep(640, 0.06, 'sine', 0.07); beep(920, 0.08, 'sine', 0.06, 0.06); },
    win() { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.2, 'triangle', 0.15, i * 0.13)); },
    lose() { [392, 330, 262].forEach((f, i) => beep(f, 0.25, 'triangle', 0.12, i * 0.18)); },
  };
  function confetti() {
    const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ffffff', '#ff9d2e'];
    for (let i = 0; i < 64; i++) {
      const el = document.createElement('i'); el.className = 'cf';
      el.style.left = Math.random() * 100 + 'vw'; el.style.background = cols[i % cols.length];
      el.style.borderRadius = i % 3 ? '2px' : '50%';
      el.style.animationDuration = 2 + Math.random() * 2.2 + 's'; el.style.animationDelay = Math.random() * 0.6 + 's';
      document.body.appendChild(el); setTimeout(() => el.remove(), 5200);
    }
  }

  // ---------- classic 4-color board matching screenshot pixel-for-pixel ----------
  function starPts(cx, cy, r) {
    let p = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? r * 0.44 : r;
      p += (cx + Math.cos(a) * rr).toFixed(3) + ',' + (cy + Math.sin(a) * rr).toFixed(3) + ' ';
    }
    return p;
  }
  function pinMarkup(gradId, darkCol, coreCol) {
    return '<circle cy=".25" r=".31" fill="' + coreCol + '" stroke="' + darkCol + '" stroke-width=".045"/>' +
      '<path d="M0 .26 C-.17 .06 -.31 -.07 -.31 -.26 A.31 .31 0 1 1 .31 -.26 C.31 -.07 .17 .06 0 .26 Z" fill="url(#' + gradId + ')" stroke="#0f172a" stroke-width=".045" stroke-linejoin="round"/>' +
      '<circle cy="-.26" r=".18" fill="#ffffff"/>' +
      '<circle cy="-.26" r=".12" fill="url(#' + gradId + ')"/>' +
      '<circle cx="-.04" cy="-.31" r=".04" fill="#ffffff" opacity=".9"/>';
  }
  function boardSvg() {
    const cell = (x, y, f, st) => '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + f + '" stroke="' + (st || '#94a3b8') + '" stroke-width=".035"/>';
    let s = '<svg id="bd" viewBox="0 0 15 15" xmlns="' + NS + '"><defs>' +
      '<linearGradient id="p0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PC[0].a + '"/><stop offset="1" stop-color="' + PC[0].b + '"/></linearGradient>' +
      '<linearGradient id="p1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PC[1].a + '"/><stop offset="1" stop-color="' + PC[1].b + '"/></linearGradient>' +
      '<linearGradient id="pr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + RED_C.a + '"/><stop offset="1" stop-color="' + RED_C.b + '"/></linearGradient>' +
      '<linearGradient id="py" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + YEL_C.a + '"/><stop offset="1" stop-color="' + YEL_C.b + '"/></linearGradient>' +
      '</defs>' +
      '<rect width="15" height="15" fill="#ffffff"/>';

    // 4 colored yards matching screenshot: Blue TL, Red TR, Yellow BL, Green BR
    [[0, 0, '#1692f6'], [9, 0, '#e51f24'], [0, 9, '#fdd819'], [9, 9, '#059c3f']].forEach((b) => {
      s += '<rect x="' + b[0] + '" y="' + b[1] + '" width="6" height="6" fill="' + b[2] + '"/>' +
        '<rect x="' + (b[0] + 0.9) + '" y="' + (b[1] + 0.9) + '" width="4.2" height="4.2" rx=".32" fill="#ffffff"/>';
    });

    // Grid path cells
    TRACK.forEach((c, i) => {
      const f = i === 0 ? '#1692f6' : i === 13 ? '#e51f24' : i === 26 ? '#059c3f' : i === 39 ? '#fdd819' : '#ffffff';
      s += cell(c[0], c[1], f);
    });

    // Colored home lanes
    for (let k = 0; k < 5; k++) {
      s += cell(1 + k, 7, '#1692f6');
      s += cell(13 - k, 7, '#059c3f');
      s += cell(7, 1 + k, '#e51f24');
      s += cell(7, 13 - k, '#fdd819');
    }

    // Start square white hollow rings (matching screenshot!)
    [[1, 6], [8, 1], [13, 8], [6, 13]].forEach((p) => {
      s += '<circle cx="' + (p[0] + 0.5) + '" cy="' + (p[1] + 0.5) + '" r=".32" fill="none" stroke="#ffffff" stroke-opacity=".9" stroke-width=".055"/>';
    });

    // Safe star icons (matching screenshot!)
    STAR_CELLS.forEach((i) => {
      const c = TRACK[i];
      s += '<polygon points="' + starPts(c[0] + 0.5, c[1] + 0.5, 0.34) + '" fill="#ffffff" stroke="#334155" stroke-width=".05" stroke-linejoin="round"/>';
    });

    // Colored arrows at the outer entrance of each home lane
    const arr = (x, y, rot, col) => '<g transform="translate(' + (x + 0.5) + ' ' + (y + 0.5) + ') rotate(' + rot + ')"><path d="M-.26 0 L.2 0 M.05 -.16 L.23 0 L.05 .16" fill="none" stroke="' + col + '" stroke-width=".07" stroke-linecap="round" stroke-linejoin="round"/></g>';
    s += arr(0, 7, 0, '#1692f6');
    s += arr(7, 0, 90, '#e51f24');
    s += arr(14, 7, 180, '#059c3f');
    s += arr(7, 14, -90, '#eab308');

    // Decorative faded pins in inactive Red & Yellow yards so board matches full classic look while active Blue & Green pop
    s += '<g opacity=".36">';
    DECO_RED.forEach((c) => { s += '<g transform="translate(' + c[0] + ' ' + c[1] + ')">' + pinMarkup('pr', RED_C.dark, RED_C.b) + '</g>'; });
    DECO_YEL.forEach((c) => { s += '<g transform="translate(' + c[0] + ' ' + c[1] + ')">' + pinMarkup('py', YEL_C.dark, YEL_C.b) + '</g>'; });
    s += '</g>';

    // Center 4 finish triangles
    s += '<polygon points="6,6 7.5,7.5 6,9" fill="#1692f6"/>' +
      '<polygon points="6,6 9,6 7.5,7.5" fill="#e51f24"/>' +
      '<polygon points="9,6 7.5,7.5 9,9" fill="#059c3f"/>' +
      '<polygon points="6,9 9,9 7.5,7.5" fill="#fdd819"/>';

    return s + '<g id="hl"></g><g id="tk"></g><g id="fx"></g></svg>';
  }

  function mkTokens() {
    const layer = $('#tk');
    for (let pi = 0; pi < 2; pi++) for (let ti = 0; ti < 4; ti++) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'tk');
      g.innerHTML = '<g class="in"><circle class="hit" cy="0" r=".78"/><circle class="rg" cy=".04" r=".58"/><g class="hp">' +
        pinMarkup('p' + pi, PC[pi].dark, PC[pi].b) +
        '</g></g>';
      layer.appendChild(g);
      T[pi + '_' + ti] = { el: g, hp: g.querySelector('.hp'), p: -9, seq: 0 };
      g.addEventListener('click', () => { if (g.classList.contains('can')) moveToken(ti); });
      setPos(T[pi + '_' + ti], BASE[pi][ti], [0, 0], false);
    }
  }
  function posOf(pi, p, ti) {
    if (p < 0) return BASE[pi][ti];
    if (p <= 50) { const c = TRACK[(START[pi] + p) % 52]; return [c[0] + 0.5, c[1] + 0.5]; }
    const c = HOME[pi][p - 51]; return [c[0] + 0.5, c[1] + 0.5];
  }
  function setPos(t, pos, off, small) {
    t.el.style.transform = 'translate(' + (pos[0] + off[0]) + 'px,' + (pos[1] + off[1]) + 'px)';
    t.el.classList.toggle('sm', !!small);
  }
  function hop(t) { try { t.hp.animate([{ transform: 'translateY(0px)' }, { transform: 'translateY(-.34px)' }, { transform: 'translateY(0px)' }], { duration: 130 }); } catch (e) {} }
  function burst(pos, col, n) {
    const fx = $('#fx'); if (!fx || !pos) return;
    n = n || 12;
    for (let i = 0; i < n; i++) {
      const c = document.createElementNS(NS, 'circle'), a = Math.PI * 2 * i / n + Math.random() * 0.5, d = 0.7 + Math.random() * 0.8;
      c.setAttribute('cx', pos[0]); c.setAttribute('cy', pos[1]); c.setAttribute('r', 0.055 + Math.random() * 0.07); c.setAttribute('fill', i % 2 ? col : '#ffe066');
      fx.appendChild(c);
      try {
        c.animate([{ transform: 'translate(0px,0px) scale(1)', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) scale(.2)', opacity: 0 }], { duration: 600 + Math.random() * 250, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => c.remove();
      } catch (e) { c.remove(); }
    }
  }
  function applyTokens(g) {
    const groups = {};
    const key = (pi, p, ti) => (p < 0 ? 'b' + pi + ti : posOf(pi, p, ti).join(','));
    g.tokens.forEach((arr, pi) => arr.forEach((p, ti) => { const k = key(pi, p, ti); (groups[k] = groups[k] || []).push(pi + '_' + ti); }));
    g.tokens.forEach((arr, pi) => arr.forEach((p, ti) => {
      const t = T[pi + '_' + ti], grp = groups[key(pi, p, ti)];
      const multi = grp.length > 1 && p >= 0;
      const off = multi ? [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0, 0], [0, 0]][grp.indexOf(pi + '_' + ti) % 6] : [0, 0];
      const done = () => { setPos(t, posOf(pi, p, ti), off, multi); hop(t); };
      t.seq++; const my = t.seq;
      if (t.p >= 0 && p > t.p && p - t.p <= 6) {
        let q = t.p;
        const step = () => { if (t.seq !== my) return; q++; SFX.step(); if (q >= p) { done(); return; } setPos(t, posOf(pi, q, ti), [0, 0], false); hop(t); setTimeout(step, 130); };
        step();
      } else setPos(t, posOf(pi, p, ti), off, multi);
      t.p = p;
    }));
  }
  function drawHl(g) {
    const hl = $('#hl'); if (!hl) return;
    hl.innerHTML = '';
    const l = g.last;
    if (!l || l.moved == null || g.status === 'waiting') return;
    const p = g.tokens[l.by][l.moved], pos = posOf(l.by, p, l.moved);
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('class', 'hlr'); c.setAttribute('cx', pos[0]); c.setAttribute('cy', pos[1]); c.setAttribute('r', 0.52); c.setAttribute('stroke', COL[l.by]);
    hl.appendChild(c);
  }

  // ---------- lobby ----------
  function drawStats() {
    const hero = $('#hero'), sgc = $('#sgc'), lb = $('#lb');
    const j = S.stats, m = j && j.me;
    const meUser = (m && m.user) || S.meUser || { username: BOOT.me, displayName: BOOT.me };
    if (hero) {
      const lvl = m ? m.lvl : 1, have = m ? m.xp - m.base : 0, need = m ? m.next - m.base : 25;
      const nm = meUser.displayName || meUser.title || meUser.username || 'Player';
      hero.innerHTML = '<span class="hav">' + av(meUser, 50, true) + '</span><div class="grow" style="position:relative;z-index:1;min-width:0"><b style="font-size:16px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nm) + '</b><div class="xp"><i style="width:' + Math.min(100, Math.round(have / need * 100)) + '%"></i></div><small>' + have + ' / ' + need + ' XP to Lv ' + (lvl + 1) + '</small></div><div class="lvb">Lv<b>' + lvl + '</b></div>';
    }
    if (sgc) {
      const p = m ? m.p : 0, w = m ? m.w : 0;
      sgc.innerHTML = '<div class="sg" style="margin:0"><div class="sc"><b>' + p + '</b><small>Played</small></div><div class="sc"><b>' + w + '</b><small>Won</small></div><div class="sc"><b>' + (p ? Math.round(w / p * 100) : 0) + '%</b><small>Win rate</small></div><div class="sc"><b>' + (m ? m.best : 0) + '</b><small>Best streak</small></div></div>' +
        '<div class="hint" style="text-align:center">Coins won in total: <b style="color:#ffe066">💰 ' + mfmt(m ? m.earn : 0) + '</b>' + (m && m.streak > 1 ? ' · 🔥 ' + m.streak + ' wins in a row' : '') + '</div>';
    }
    if (lb) {
      const top = (j && j.top) || [];
      lb.innerHTML = top.length ? top.map((r) => {
        const nm = r.user.title || r.user.displayName || r.user.username;
        return '<div class="lbr' + (r.me ? ' me' : '') + '"><span class="rk">' + (r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank) + '</span>' + av(r.user, 38, true) + '<div class="grow" style="min-width:0"><span class="nm">' + esc(nm) + ' <span class="lv">Lvl ' + r.lvl + '</span></span><small>' + r.p + ' played</small></div><span class="sc2">' + r.w + ' wins</span></div>';
      }).join('') : '<div class="empty">No ranked games yet. Win a game to get on the board.</div>';
    }
  }
  async function loadStats() { try { S.stats = await api('/api/ludo/stats'); if (S.stats && S.stats.me && S.stats.me.user) S.meUser = S.stats.me.user; if (S.view === 'lobby') drawStats(); } catch (e) {} }
  function viewLobby() {
    S.view = 'lobby';
    S.chatOpen = false;
    document.body.classList.remove('in-game');
    const rs = $('#rs'); if (rs) rs.style.display = 'none';
    closeChat();
    const chal = BOOT.to ? '<div class="hint" style="margin-top:0">Challenge goes to <b style="color:#ffe066">@' + esc(BOOT.to) + '</b> and appears in your chat.</div>' : '';
    $('#main').innerHTML =
      '<div class="card hero" id="hero"></div><div class="card" id="sgc"></div>' +
      '<div class="card"><h3>🎲 New game · 1 vs 1</h3>' + chal + '<div class="chips" id="bets" style="margin-top:10px"></div>' +
      '<input class="f" id="cbet" type="number" min="0" inputmode="numeric" placeholder="Custom bet">' +
      '<input class="f" id="cto" maxlength="24" autocapitalize="none" placeholder="Challenge a friend (username, optional)" value="' + esc(BOOT.to || '') + '">' +
      '<button class="btn pri full" id="mk">Create game</button><div class="hint">Winner takes the whole pot. Your bet is locked until the game ends.</div></div>' +
      '<div class="card"><h3>Open games</h3><div id="rooms"></div></div>' +
      '<a class="card hero" id="mil" href="/militia' + (BOOT.embed ? '?embed=1' : '') + '" onclick="location.replace(this.href);return false" style="display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,#0f3b6b,#0a1a33)"><span style="font-size:32px">🚀</span><div class="grow" style="position:relative;z-index:1"><b style="font-size:16px">Sky Militia</b><div class="hint" style="color:#bcd0f0;margin:2px 0 0">Jetpack shooter vs bots. Play now</div></div></a>' +
      '<div class="card"><h3>🏆 Leaderboard</h3><div id="lb"></div><button class="btn full" id="gifb">🎞 Show animated leaderboard</button><div id="gifw"></div></div>';
    const presets = [0, 100, 500, 1000, 5000];
    if (S.bet && !presets.includes(S.bet)) $('#cbet').value = S.bet;
    const draw = () => { $('#bets').innerHTML = presets.map((b) => '<button class="chip' + (S.bet === b ? ' on' : '') + '" data-b="' + b + '">' + (b ? mfmt(b) : 'Free') + '</button>').join(''); };
    draw();
    $('#bets').onclick = (e) => { const b = e.target.closest('[data-b]'); if (b) { S.bet = Number(b.dataset.b); $('#cbet').value = ''; draw(); } };
    $('#cbet').oninput = (e) => { if (e.target.value !== '') { S.bet = Math.max(0, Math.floor(Number(e.target.value) || 0)); draw(); } };
    $('#mk').onclick = () => createGame(S.bet, $('#cto').value.trim());
    drawStats(); loadStats();
    $('#gifb').onclick = () => {
      $('#gifw').innerHTML = '<img alt="Leaderboard" src="/api/ludo/leaderboard.gif?t=' + Date.now() + '" style="width:100%;border-radius:14px;margin-top:12px;background:#000" onerror="this.outerHTML=\'<div class=empty>GIF is not available right now</div>\'">';
      $('#gifb').textContent = '🔁 Replay';
    };
    drawRooms(true);
  }
  async function createGame(bet, to) {
    try {
      const j = await api('/api/ludo/create', { bet, to });
      setMoney(j.money); S.id = j.id; S.rev = 0; S.g = null; S.chat = []; S.unread = 0; sync();
    } catch (e) { toast(e.message); }
  }
  function drawRooms(force) {
    const box = $('#rooms'); if (!box) return;
    const sig = JSON.stringify(S.open.map((r) => [r.id, r.bet, r.by && (r.by.title || r.by.username), r.by && getAv(r.by)]));
    if (box._sig === sig && !force) return; box._sig = sig;
    box.innerHTML = S.open.length ? S.open.map((r) => {
      const nm = (r.by && (r.by.title || r.by.displayName || r.by.username)) || 'Player';
      return '<div class="room">' + av(r.by, 42, true) + '<div class="grow"><b>' + esc(nm) + '</b><small>Bet ' + (r.bet ? '💰 ' + mfmt(r.bet) : 'Free') + (r.priv ? ' · Challenge for you' : '') + '</small></div><button class="btn pri" data-j="' + esc(r.id) + '" style="min-height:36px;height:36px;padding:0 16px">Join</button></div>';
    }).join('') : '<div class="empty">No open games right now. Create one and wait for a challenger.</div>';
    box.onclick = async (e) => {
      const b = e.target.closest('[data-j]'); if (!b) return;
      try { const j = await api('/api/ludo/join', { id: b.dataset.j }); setMoney(j.money); S.id = j.game.id; S.rev = 0; S.g = null; S.chat = j.game.chat || []; S.unread = 0; setGame(j.game); } catch (er) { toast(er.message); }
    };
  }

  // ---------- live chat popup overlay ----------
  function updBadge() {
    const b = $('#qchatBadge');
    if (!b) return;
    b.dataset.n = String(S.unread || 0);
    b.textContent = S.unread > 0 ? (S.unread > 9 ? '9+' : String(S.unread)) : '';
  }
  function renderChat() {
    const list = $('#qcList');
    if (!list) return;
    const g = S.g;
    if (!g || !S.chat.length) {
      list.innerHTML = '<div class="qc-empty">Say hi or tap a quick message below!</div>';
      return;
    }
    list.innerHTML = S.chat.map((m) => {
      const mine = m.by === g.you;
      const p = g.players && g.players[m.by];
      const u = p || { username: m.name || 'Player', displayName: m.name || 'Player', avatar: m.avatar || null };
      return '<div class="qm' + (mine ? ' me' : '') + '">' + av(u, 28, false) + '<div><div class="qb">' + esc(m.text) + '</div><span class="qt">' + esc(tfmt(m.at)) + '</span></div></div>';
    }).join('');
    list.scrollTop = list.scrollHeight;
  }
  function openChat() {
    if (!S.g) return;
    S.chatOpen = true;
    S.unread = 0;
    updBadge();
    const bg = $('#qcBg'), pop = $('#qcPop');
    if (bg) bg.classList.add('on');
    if (pop) pop.classList.add('on');
    const opp = S.g.players[1 - S.g.you];
    const hd = $('#qcTitle'), sub = $('#qcSub');
    if (hd) hd.textContent = opp ? (opp.title || opp.displayName || opp.username) : 'Live Chat';
    if (sub) sub.textContent = opp ? 'In-game live chat' : 'Waiting for opponent';
    renderChat();
    setTimeout(() => { const inp = $('#qcInput'); if (inp) inp.blur(); }, 10);
  }
  function closeChat() {
    S.chatOpen = false;
    const bg = $('#qcBg'), pop = $('#qcPop');
    if (bg) bg.classList.remove('on');
    if (pop) pop.classList.remove('on');
  }
  async function sendChat(text) {
    const g = S.g;
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!g || !text) return;
    if (Date.now() - S.chatAt < 650) return;
    S.chatAt = Date.now();
    try {
      const j = await api('/api/ludo/chat', { id: g.id, text });
      const inp = $('#qcInput'); if (inp) inp.value = '';
      if (j.msg && !S.chat.some((x) => x.id === j.msg.id)) {
        S.chat.push(j.msg);
        if (S.chat.length > 40) S.chat.shift();
        renderChat();
      }
    } catch (e) { toast(e.message); }
  }
  function onChatMsg(msg) {
    if (!msg || S.chat.some((x) => x.id === msg.id)) return;
    S.chat.push(msg);
    if (S.chat.length > 40) S.chat.shift();
    const mine = S.g && msg.by === S.g.you;
    if (S.chatOpen) {
      renderChat();
    } else if (!mine) {
      S.unread = (S.unread || 0) + 1;
      updBadge();
      SFX.chat();
      vib(20);
      toast((msg.name || 'Opponent') + ': ' + msg.text);
    }
  }

  // ---------- game view (board + side-by-side pods + corner quick chat + right-bottom emojis) ----------
  function viewGame() {
    S.view = 'game'; S.lastN = null; S.myTurn = false;
    document.body.classList.add('in-game');
    $('#main').innerHTML =
      '<div class="gtop"><span class="pot" id="pot"></span><span class="st-pill" id="st"></span></div>' +
      '<div class="bw" id="bw">' + boardSvg() + '<div class="emo-mid" id="emoMid"></div></div>' +
      '<div class="pods"><div class="pod left" id="cMe"></div><div class="pod right" id="cOpp"></div></div>' +
      '<div class="dock">' +
        '<button class="qchat-btn" id="qchatBtn" aria-label="Live Chat">' +
          '<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-3 10H7v-2h10v2zm-3 3H7v-2h7v2zm3-6H7V7h10v2z"/></svg>' +
          '<span class="bdg" id="qchatBadge" data-n="0"></span>' +
        '</button>' +
        '<div class="emo" id="emo">' + EM.map((e, i) => '<button data-e="' + i + '" aria-label="Emote ' + e + '">' + e + '</button>').join('') + '</div>' +
      '</div>' +
      '<div id="res"></div>';

    mkTokens();
    $('#qchatBtn').onclick = () => (S.chatOpen ? closeChat() : openChat());
    $('#emo').onclick = async (e) => {
      const b = e.target.closest('[data-e]'); if (!b || !S.g || S.g.status !== 'playing') return;
      if (Date.now() - S.emoteAt < 1200) return; S.emoteAt = Date.now();
      try { await api('/api/ludo/emote', { id: S.g.id, e: Number(b.dataset.e) }); } catch (er) { toast(er.message); }
    };
    const rs = $('#rs');
    if (rs) {
      rs.onclick = async () => {
        const g = S.g; if (!g) return;
        if (g.status === 'waiting') {
          try { const j = await api('/api/ludo/cancel', { id: g.id }); setMoney(j.money); S.id = null; S.g = null; viewLobby(); sync(); }
          catch (e) { toast(e.message); }
          return;
        }
        if (g.status === 'playing') {
          askConfirm('Resign game?', g.bet ? 'You will forfeit your bet of ' + mfmt(g.bet) + '.' : 'Your opponent will win this game.', 'Resign', async () => {
            try { const j = await api('/api/ludo/resign', { id: g.id }); setMoney(j.money); setGame(j.game); }
            catch (e) { toast(e.message); }
          });
        }
      };
    }
    updBadge();
  }

  async function rollDice() {
    const g = S.g; if (!g || S.busy || g.status !== 'playing' || g.turn !== g.you || g.phase !== 'roll') return;
    S.busy = true;
    try { const j = await api('/api/ludo/roll', { id: g.id }); setMoney(j.money); setGame(j.game); } catch (e) { toast(e.message); }
    S.busy = false;
  }
  async function moveToken(ti) {
    const g = S.g; if (!g || S.busy) return;
    S.busy = true;
    try { const j = await api('/api/ludo/move', { id: g.id, token: ti }); setMoney(j.money); setGame(j.game); } catch (e) { toast(e.message); }
    S.busy = false;
  }

  function podHtml(g, idx, isMe) {
    const p = g.players[idx];
    const el = $(isMe ? '#cMe' : '#cOpp');
    if (!el) return;
    const on = g.status === 'playing' && g.turn === idx;
    el.style.setProperty('--cc', COL[idx]);
    el.classList.toggle('turn', on);
    if (!p) {
      el.innerHTML = '<div class="pod-wait"><span>⏳</span><span>' + (g.to ? 'Waiting @' + esc(g.to) : 'Waiting opponent') + '</span></div>';
      return;
    }
    const nm = p.title || p.displayName || p.username || 'Player';
    const home = g.tokens[idx].filter((x) => x === 56).length;
    let pips = ''; for (let i = 0; i < 4; i++) pips += '<i class="' + (i < home ? 'on' : '') + '"></i>';
    const canRoll = isMe && on && g.phase === 'roll';
    const dId = isMe ? 'dcMe' : 'dcOpp';
    el.innerHTML =
      '<div class="pod-top"><span class="pod-dot"></span><span class="pod-nm">' + esc(nm) + '</span><span class="pod-lv">Lvl ' + (p.lvl || 1) + '</span></div>' +
      '<div class="pod-mid">' +
        '<span class="pod-av">' + av(p, 48, true) + '</span>' +
        '<div class="dc-box' + (canRoll ? ' ready' : '') + '" id="' + dId + '" role="' + (isMe ? 'button' : 'img') + '" aria-label="' + (isMe ? 'Roll dice' : 'Opponent dice') + '"></div>' +
      '</div>' +
      '<div class="pod-bot"><div class="pips">' + pips + '</div><span class="pod-cnt">' + home + '/4</span><span class="pod-tm" data-tm="' + (on ? 1 : 0) + '"></span></div>' +
      '<div class="tbar"><i data-tb="' + (on ? 1 : 0) + '"></i></div>';
    const dEl = $('#' + dId);
    if (dEl) {
      const showVal = (g.last && g.last.by === idx) ? g.last.v : 0;
      dEl.innerHTML = diceSvg(showVal, COL[idx]);
      if (isMe) dEl.onclick = rollDice;
    }
  }

  function showEmote(by, e) {
    const g = S.g; if (!g) return;
    const host = $('#emoMid'); if (!host) return;
    const isMe = by === g.you;
    const p = g.players && g.players[by];
    const side = isMe ? 'l' : 'r';
    host.querySelectorAll('.eb.' + side).forEach((x) => x.remove());
    const b = document.createElement('div');
    b.className = 'eb ' + side;
    b.style.setProperty('--cc', COL[by]);
    b.innerHTML = '<span class="em-av">' + av(p || { username: '?' }, 24, false) + '</span><span class="em-g">' + esc(e) + '</span>';
    host.appendChild(b);
    setTimeout(() => b.remove(), 2350);
    if (!isMe) SFX.emo();
  }

  function animPodDice(idx, v) {
    clearInterval(diceIv);
    const dId = (S.g && idx === S.g.you) ? '#dcMe' : '#dcOpp';
    const box = $(dId);
    if (!box) return;
    let k = 0;
    box.classList.remove('roll'); void box.offsetWidth; box.classList.add('roll');
    SFX.roll(); vib(20);
    diceIv = setInterval(() => {
      const cur = $(dId);
      if (!cur) { clearInterval(diceIv); return; }
      cur.innerHTML = diceSvg(1 + Math.floor(Math.random() * 6), COL[idx]);
      if (++k > 7) { clearInterval(diceIv); cur.innerHTML = diceSvg(v, COL[idx]); }
    }, 65);
  }

  function setGame(g) {
    if (S.view !== 'game' || !$('#bd')) viewGame();
    const first = S.g === null || S.g.id !== g.id;
    S.g = g; S.rev = g.rev; S.recv = Date.now();
    if (first) {
      S.chat = Array.isArray(g.chat) ? g.chat.slice(-40) : [];
      S.unread = 0;
      updBadge();
      if (S.chatOpen) renderChat();
    } else if (Array.isArray(g.chat) && g.chat.length >= S.chat.length) {
      S.chat = g.chat.slice(-40);
      if (S.chatOpen) renderChat();
    }
    const you = g.you;
    podHtml(g, you, true);
    podHtml(g, 1 - you, false);
    $('#pot').innerHTML = g.bet ? 'Pot <b>💰 ' + mfmt(g.pot) + '</b>' : 'Free match';

    applyTokens(g); drawHl(g);
    const my = g.status === 'playing' && g.turn === you;
    const mv = my && g.phase === 'move' ? g.movable : [];
    for (let ti = 0; ti < 4; ti++) {
      T[you + '_' + ti].el.classList.toggle('can', mv.includes(ti));
      T[(1 - you) + '_' + ti].el.classList.remove('can');
      if (mv.includes(ti) && T[you + '_' + ti].el.parentNode) {
        T[you + '_' + ti].el.parentNode.appendChild(T[you + '_' + ti].el);
      }
    }

    if (g.last) {
      if (!first && g.last.n !== S.lastN) animPodDice(g.last.by, g.last.v);
      S.lastN = g.last.n;
      if (!first && g.last.cap && S.capRev !== g.rev) {
        S.capRev = g.rev; SFX.cap();
        const mine = g.last.by === you;
        toast(mine ? 'You captured a token!' : 'Your token was captured!');
        const bw = $('#bw'), pos = posOf(g.last.by, g.tokens[g.last.by][g.last.moved], g.last.moved);
        setTimeout(() => { burst(pos, COL[g.last.by], 16); if (bw) { bw.classList.remove('shake'); void bw.offsetWidth; bw.classList.add('shake'); } }, 320);
        if (!mine) vib([60, 40, 60]);
      }
      if (!first && g.last.fin && S.finRev !== g.rev) {
        S.finRev = g.rev; SFX.home();
        const pos = posOf(g.last.by, 56, g.last.moved);
        setTimeout(() => burst(pos, '#ffd43b', 18), 320);
      }
    }
    if (!first && my && !S.myTurn && g.phase === 'roll') { SFX.turn(); vib(40); }
    S.myTurn = my;

    const st = $('#st');
    const opp = g.players[1 - you];
    if (st) {
      let msg = '';
      if (g.status === 'waiting') msg = 'Waiting for opponent…';
      else if (g.status === 'playing') {
        if (my) msg = g.phase === 'roll' ? (g.sixes ? 'Bonus roll! Tap dice' : 'Your turn · Tap dice') : 'Tap a glowing pin';
        else msg = ((opp && (opp.title || opp.username)) || 'Opponent') + "'s turn";
        const n = g.last && g.last.note;
        if (n === 'three6') msg = '3 sixes · Turn lost';
        else if (n === 'nomove' && !my) msg = 'No move possible';
      } else msg = 'Game over';
      st.textContent = msg;
      st.classList.toggle('my', my && g.status === 'playing');
    }

    const emo = $('#emo'); if (emo) emo.style.display = g.status === 'playing' ? '' : 'none';
    const rs = $('#rs');
    if (rs) {
      rs.style.display = g.status === 'done' ? 'none' : '';
      rs.setAttribute('aria-label', g.status === 'waiting' ? 'Cancel room' : 'Resign game');
      rs.title = g.status === 'waiting' ? 'Cancel room' : 'Resign';
      rs.innerHTML = g.status === 'waiting'
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>';
    }

    const res = $('#res');
    if (g.status === 'done') {
      const won = g.winner === you;
      if (S.doneRev !== g.rev) { S.doneRev = g.rev; if (won) { SFX.win(); confetti(); vib([80, 50, 80, 50, 160]); } else SFX.lose(); setTimeout(loadStats, 400); }
      const why = g.reason === 'resign' ? (won ? 'Opponent resigned' : 'You resigned') : g.reason === 'timeout' ? (won ? 'Opponent ran out of time' : 'You ran out of time') : (won ? 'All 4 pins reached home' : 'Opponent got all pins home');
      const gain = g.bet ? '<div class="gain" style="color:' + (won ? '#4ade80' : '#f87171') + '">' + (won ? '+' : '−') + '💰 ' + mfmt(won ? g.pot - g.bet : g.bet) + '</div>' : '';
      const xg = g.xp && g.xp[you] > 0 ? '<div class="xpg">+' + g.xp[you] + ' XP</div>' : '';
      res.innerHTML = '<div class="ov' + (won ? ' win' : '') + '"><div><div class="tro">' + (won ? '🏆' : '🎲') + '</div><h2>' + (won ? 'You won!' : 'You lost') + '</h2>' + gain + xg + '<p>' + esc(why) + '</p><button class="btn gold full" id="rm" style="margin-top:4px">Rematch</button><button class="btn full" id="lb2">Back to lobby</button></div></div>';
      $('#lb2').onclick = () => { S.id = null; S.g = null; viewLobby(); sync(); };
      $('#rm').onclick = () => { const o = g.players[1 - you]; S.id = null; S.g = null; createGame(g.bet, o ? o.username : ''); };
    } else res.innerHTML = '';
  }

  async function sync() {
    if (polling) return; polling = true;
    try {
      const j = await api('/api/ludo/sync?game=' + (S.id || '') + '&rev=' + S.rev);
      setMoney(j.money); S.open = j.open || [];
      if (j.me) S.meUser = j.me;
      if (!S.id && j.mine) { S.id = j.mine; S.rev = 0; S.g = null; polling = false; return sync(); }
      if (S.id) {
        if (j.game === null) { S.id = null; S.g = null; toast('Game is gone'); viewLobby(); }
        else if (j.game) setGame(j.game);
      } else { if (S.view !== 'lobby') viewLobby(); drawRooms(); }
    } catch (e) {}
    polling = false;
  }

  function startEvents() {
    if (S.ev) return;
    if (!('EventSource' in window)) return;
    try {
      const ev = new EventSource('/api/ludo/events');
      S.ev = ev;
      ev.onmessage = (e) => {
        let d = null;
        try { d = JSON.parse(e.data); } catch (er) { return; }
        if (!d) return;
        if (d.t === 'game') {
          if (d.game && S.id && d.game.id === S.id) {
            if ((d.game.rev || 0) >= (S.rev || 0)) setGame(d.game);
          }
        } else if (d.t === 'lobby') {
          S.open = d.open || [];
          if (S.view === 'lobby') drawRooms();
        } else if (d.t === 'emote') {
          if (S.g && d.id === S.g.id) showEmote(d.by, d.e);
        } else if (d.t === 'chat') {
          if (S.g && d.id === S.g.id) onChatMsg(d.msg);
        }
      };
      ev.onerror = () => { try { ev.close(); } catch (er) {} S.ev = null; setTimeout(startEvents, 2500); };
    } catch (e) {}
  }

  // Wire persistent live chat overlay elements
  const qcBg = $('#qcBg'), qcX = $('#qcX'), qcForm = $('#qcForm'), qcChips = $('#qcChips'), qcInput = $('#qcInput');
  if (qcChips) qcChips.innerHTML = QUICK_CHATS.map((q) => '<button type="button" data-q="' + esc(q) + '">' + esc(q) + '</button>').join('');
  if (qcBg) qcBg.onclick = closeChat;
  if (qcX) qcX.onclick = closeChat;
  if (qcChips) qcChips.onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) sendChat(b.dataset.q); };
  if (qcForm) qcForm.onsubmit = (e) => { e.preventDefault(); if (qcInput) sendChat(qcInput.value); };

  setInterval(() => {
    const g = S.g; if (!g || g.status !== 'playing') return;
    const left = Math.max(0, g.turnLeft - (Date.now() - S.recv) / 1000), lo = left <= 8;
    document.querySelectorAll('[data-tm="1"]').forEach((el) => { el.textContent = Math.ceil(left) + 's'; el.classList.toggle('lo', lo); });
    document.querySelectorAll('[data-tm="0"]').forEach((el) => { el.textContent = ''; el.classList.remove('lo'); });
    document.querySelectorAll('[data-tb="1"]').forEach((el) => { el.style.width = (left / (g.turnMax || 40) * 100) + '%'; el.classList.toggle('lo', lo); });
    document.querySelectorAll('[data-tb="0"]').forEach((el) => { el.style.width = '0'; });
    const c = Math.ceil(left);
    if (S.myTurn && c <= 5 && c > 0 && c !== S.tick) { S.tick = c; beep(1000, 0.05, 'square', 0.05); }
  }, 250);
  setInterval(() => { if (!S.ev) sync(); }, 4000);
  setInterval(sync, 12000);

  $('#back').onclick = () => {
    if (S.chatOpen) return closeChat();
    if (S.ev) { try { S.ev.close(); } catch (e) {} S.ev = null; }
    if (BOOT.embed && window.parent !== window) window.parent.postMessage({ ludo: 'close' }, location.origin); else location.href = '/';
  };
  const snd = $('#snd');
  const drawSnd = () => { snd.textContent = sfxOn() ? '🔊' : '🔇'; };
  snd.onclick = () => { try { localStorage.setItem('ludo_sfx', sfxOn() ? '0' : '1'); } catch (e) {} drawSnd(); beep(700, 0.08, 'sine', 0.1); };
  drawSnd();
  viewLobby();
  startEvents();
  (async () => {
    if (BOOT.game) {
      try { const j = await api('/api/ludo/join', { id: BOOT.game }); setMoney(j.money); S.id = j.game.id; S.rev = 0; S.g = null; S.chat = j.game.chat || []; setGame(j.game); }
      catch (e) { if (/balance/i.test(e.message)) toast(e.message); }
    }
    sync();
  })();
}

function page(cfg, boot) {
  cfg = cfg || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bootJson = JSON.stringify(boot || {}).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#09327c">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<title>Ludo · ${esc(cfg.appName || 'AudioTube')}</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800;900&display=swap">
<style>${CSS}</style>
</head>
<body>
<div id="app">
  <div class="bar"><button class="ib" id="back" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg></button><h1>Ludo<i>.</i></h1><span class="grow"></span><button class="ib dng-ic" id="rs" style="display:none" aria-label="Resign"></button><button class="ib" id="snd" aria-label="Sound">🔊</button><span class="wal" id="bal">💰 …</span></div>
  <main id="main"></main>
</div>
<div class="qc-bg" id="qcBg"></div>
<div class="qc-pop" id="qcPop" role="dialog" aria-label="Live Chat">
  <div class="qc-hd"><div class="grow"><b id="qcTitle">Live Chat</b><small id="qcSub">In-game live chat</small></div><button class="qc-x" id="qcX" aria-label="Close chat">×</button></div>
  <div class="qc-list" id="qcList"></div>
  <div class="qc-chips" id="qcChips"></div>
  <form class="qc-in" id="qcForm"><input id="qcInput" maxlength="160" autocomplete="off" placeholder="Type a message…"><button type="submit">Send</button></form>
</div>
<div id="toast"></div>
<script>(${client.toString()})(${bootJson});</script>
</body>
</html>`;
}

module.exports = init;
module.exports._test = { autoPatch, doRoll, doMove, legal, page, bf, normAvatar, pickAvatar, resolveAvatar, setDeps: (d) => { D = d; } };