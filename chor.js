'use strict';

/**
 * ============================================================================
 *  CHOR POLICE: GRAND HEIST EDITION (All-in-One Express Module)
 *  Drop-in replacement preserving original API & data persistence:
 *    - GET  /api/chor/me
 *    - POST /api/chor/start
 *    - POST /api/chor/finish
 *    - GET  /chor
 *    - module.exports = init;
 *    - module.exports._test = { page, client };
 * ============================================================================
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'data', 'chor.json');
let stats = {};
try {
  stats = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (e) {
  stats = {};
}

const save = () => {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(stats));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('[chor] save failed:', e.message);
  }
};

const runs = new Map();

function init(app, D) {
  D = D || {};
  const S = D.settings || {};
  const requireAuth = D.requireAuth || ((q, r, n) => (q.user ? n() : r.status(401).json({ error: 'Login required' })));
  const addMoney = D.addMoney || (() => {});
  const findUser = D.findUser || (() => null);
  const log = D.logActivity || (() => {});
  const withEmoji = typeof D.withEmoji === 'function' ? D.withEmoji : (s) => s;
  const per = isNaN(Number(S.chorReward)) || S.chorReward === undefined ? 3 : Number(S.chorReward);
  const cap = Number(S.chorDailyCap) || 200;
  const today = () => new Date().toISOString().slice(0, 10);

  const rec = (n) => {
    const u = stats[n] || (stats[n] = { lvl: 1, stars: 0, best: {}, day: '', earn: 0 });
    if (u.day !== today()) {
      u.day = today();
      u.earn = 0;
    }
    return u;
  };

  setInterval(() => {
    const cutoff = Date.now() - 36e5;
    for (const [k, v] of runs) {
      if (v.at < cutoff) runs.delete(k);
    }
  }, 6e5).unref();

  app.get('/api/chor/me', requireAuth, (req, res) => {
    const u = rec(req.user.username);
    const top = Object.entries(stats)
      .filter(([n]) => findUser(n))
      .sort((a, b) => b[1].lvl - a[1].lvl || b[1].stars - a[1].stars)
      .slice(0, 5)
      .map(([n, s]) => {
        const f = findUser(n);
        return {
          name: (f && (f.displayName || f.username)) || n,
          lvl: s.lvl - 1,
          stars: s.stars,
          me: n === req.user.username,
        };
      });
    res.json({
      ok: true,
      lvl: u.lvl,
      stars: u.stars,
      best: u.best || {},
      earn: u.earn,
      cap: per ? cap : 0,
      top,
    });
  });

  app.post('/api/chor/start', requireAuth, (req, res) => {
    const u = rec(req.user.username);
    const lvl = Math.floor(Number(req.body && req.body.level) || 0);
    if (lvl < 1 || lvl > u.lvl) {
      return res.status(400).json({ error: 'Level locked' });
    }
    const token = crypto.randomBytes(8).toString('hex');
    runs.set(token, { u: req.user.username, lvl, at: Date.now() });
    res.json({ ok: true, token });
  });

  app.post('/api/chor/finish', requireAuth, (req, res) => {
    const b = req.body || {};
    const run = runs.get(String(b.token || ''));
    if (!run || run.u !== req.user.username) {
      return res.status(400).json({ error: 'Run expired' });
    }
    runs.delete(String(b.token));
    if ((Date.now() - run.at) / 1000 < 8) {
      return res.status(400).json({ error: 'Too fast' });
    }
    const u = rec(run.u);
    const stars = Math.min(3, Math.max(1, Math.floor(Number(b.stars) || 1)));
    const prev = u.best[run.lvl] || 0;
    let reward = 0;
    if (stars > prev) {
      u.stars += stars - prev;
      u.best[run.lvl] = stars;
      reward = Math.max(0, Math.min(per * (stars - prev), cap - u.earn));
      if (reward) {
        const me = findUser(run.u);
        if (me) {
          addMoney(me, reward);
          u.earn += reward;
        } else {
          reward = 0;
        }
      }
    }
    u.lvl = Math.max(u.lvl, run.lvl + 1);
    save();
    log(req, req.user, 'chor_level', 'lvl ' + run.lvl + ' stars ' + stars + ' +' + reward);
    res.json({
      ok: true,
      reward,
      lvl: u.lvl,
      best: u.best,
      stars: u.stars,
      earn: u.earn,
    });
  });

  app.get('/chor', requireAuth, (req, res) => {
    log(req, req.user, 'page_view', 'chor');
    res.type('html').set('Cache-Control', 'no-store').send(withEmoji(page(S, { embed: req.query.embed === '1' })));
  });

  console.log('[chor] ready. open /chor');
}

/* ============================================================================
 *  COMIC-NOIR PLAY STORE THEME CSS
 * ========================================================================== */
const CSS = `
:root {
  --bg-deep: #070b14;
  --panel-bg: #10192d;
  --panel-sub: #0b1222;
  --panel-border: #2e4168;
  --gold-top: #fef08a;
  --gold-mid: #fbbf24;
  --gold-bot: #d97706;
  --gold-edge: #92400e;
  --ink: #070b14;
  --text-main: #f4f7fc;
  --text-muted: #94a3b8;
  --safe: #34d399;
  --warn: #fbbf24;
  --danger: #ef4444;
  --cyan: #38bdf8;
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  background: var(--bg-deep);
  color: var(--text-main);
  font: 700 14px/1.35 system-ui, -apple-system, "Segoe UI", "Hind Siliguri", Roboto, sans-serif;
  overflow: hidden;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}

#app {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-deep);
}

#cv {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

/* ---------- HUD Perimeter ---------- */
.hud-wrap {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: calc(env(safe-area-inset-top, 0px) + 10px) 12px calc(env(safe-area-inset-bottom, 0px) + 12px);
  z-index: 6;
}

.top-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.left-grp {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  pointer-events: auto;
}

.right-grp {
  display: flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
  flex: 0 0 auto;
}

.card-hud {
  background: rgba(12, 20, 36, 0.92);
  border: 2px solid var(--panel-border);
  border-radius: 14px;
  padding: 7px 12px;
  box-shadow: 0 4px 0 rgba(3, 6, 14, 0.72);
  min-width: 0;
}

.hud-line1 {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hud-line1 b { color: var(--gold-mid); }
.hud-line1 em { font-style: normal; color: var(--cyan); font-weight: 800; }

.hud-line2 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  font-weight: 800;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hud-line2 .ok { color: var(--safe); }
.hud-line2 .loot { color: var(--gold-top); }
.hud-line2 .key { color: var(--gold-mid); }

.stamina-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 5px;
}

.stamina-lbl {
  font-size: 9px;
  color: #93c5fd;
  letter-spacing: 0.5px;
}

.stamina-track {
  width: 78px;
  height: 5px;
  border-radius: 4px;
  background: #1a2742;
  overflow: hidden;
}

#stBar {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #818cf8);
  border-radius: 4px;
  transition: width 0.06s linear;
}

.ib {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: 2px solid var(--panel-border);
  background: rgba(18, 28, 49, 0.94);
  color: var(--text-main);
  font-size: 17px;
  font-weight: 800;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 4px 0 rgba(3, 6, 14, 0.74);
  padding: 0;
  flex: 0 0 auto;
  transition: transform 0.1s ease, filter 0.1s ease;
}

.ib:hover { filter: brightness(1.1); }
.ib:active { transform: translateY(2px); box-shadow: 0 2px 0 rgba(3, 6, 14, 0.74); }

.alert-box {
  background: rgba(12, 20, 36, 0.92);
  border: 2px solid var(--panel-border);
  border-radius: 12px;
  padding: 6px 10px;
  box-shadow: 0 4px 0 rgba(3, 6, 14, 0.72);
  min-width: 112px;
}

.alert-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

#atxt.clr { color: var(--safe); }
#atxt.wrn { color: var(--warn); }
#atxt.dng { color: var(--danger); }

#ab {
  height: 6px;
  width: 100%;
  border-radius: 4px;
  background: #1a2742;
  overflow: hidden;
  margin-top: 4px;
}

#ab i {
  display: block;
  height: 100%;
  width: 0%;
  background: var(--safe);
  border-radius: 4px;
  transition: width 0.08s linear, background 0.15s;
}

/* ---------- Toast Notification ---------- */
#toast {
  position: absolute;
  top: calc(env(safe-area-inset-top, 0px) + 76px);
  left: 50%;
  transform: translateX(-50%) translateY(-8px);
  background: rgba(12, 20, 36, 0.94);
  border: 2px solid var(--gold-mid);
  color: var(--text-main);
  padding: 6px 16px;
  border-radius: 12px;
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 0.2px;
  opacity: 0;
  pointer-events: none;
  z-index: 8;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
  transition: opacity 0.2s ease, transform 0.2s ease;
  white-space: nowrap;
}

#toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

/* ---------- Bottom Control Dock ---------- */
.bot-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
}

.ctrl-grp {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
  flex-wrap: wrap;
}

.cbtn {
  position: relative;
  height: 54px;
  min-width: 68px;
  padding: 0 13px;
  border-radius: 15px;
  border: 2px solid #33476d;
  background: rgba(16, 25, 45, 0.92);
  color: #eaf0ff;
  font-size: 12px;
  font-weight: 800;
  box-shadow: 0 4px 0 rgba(4, 7, 15, 0.84);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  transition: transform 0.1s ease, background 0.15s ease;
}

.cbtn small {
  font-size: 9px;
  color: #94a3b8;
  font-weight: 700;
}

.cbtn:active {
  transform: translateY(2px);
  box-shadow: 0 2px 0 rgba(4, 7, 15, 0.84);
}

.cbtn .badge {
  position: absolute;
  top: -7px;
  right: -6px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 10px;
  background: var(--gold-mid);
  color: #241500;
  border: 2px solid #090e1a;
  font-size: 10px;
  font-weight: 900;
  display: grid;
  place-items: center;
  font-variant-numeric: tabular-nums;
}

#sn.on {
  background: rgba(16, 185, 129, 0.9);
  border-color: #6ee7b7;
  color: #042f1e;
  box-shadow: 0 4px 0 #064e3b;
}
#sn.on small { color: #064e3b; }

#dash.on {
  background: rgba(56, 189, 248, 0.9);
  border-color: #bae6fd;
  color: #082f49;
  box-shadow: 0 4px 0 #075985;
}
#dash.on small { color: #082f49; }

#act {
  min-width: 92px;
  border-color: #d97706;
  background: rgba(245, 158, 11, 0.24);
  color: #fef3c7;
}

#act.hot {
  background: linear-gradient(180deg, #fcd34d, #f59e0b);
  border-color: #fef08a;
  color: #241500;
  box-shadow: 0 4px 0 #92400e;
}
#act.hot small { color: #451a03; }

.cbtn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

/* ---------- Overlay Screens & Modals ---------- */
#ov {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 38%, rgba(8, 14, 28, 0.36), rgba(4, 7, 16, 0.85));
  padding: 16px;
  z-index: 12;
  overflow: auto;
}

.title-wrap {
  width: 100%;
  max-width: 440px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.svg-logo {
  width: min(370px, 86vw);
  height: auto;
  filter: drop-shadow(0 14px 26px rgba(0, 0, 0, 0.82));
  margin-bottom: 6px;
}

.tagline {
  font-size: 12px;
  font-weight: 800;
  color: #cbd5e1;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  margin-bottom: 12px;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
}

.btn-stack {
  width: 100%;
  max-width: 300px;
}

.btn-row {
  display: flex;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
}

.pn {
  background: var(--panel-bg);
  border: 2px solid var(--panel-border);
  border-radius: 22px;
  padding: 22px;
  width: 100%;
  max-width: 400px;
  text-align: center;
  max-height: 90vh;
  overflow: auto;
  box-shadow: 0 12px 0 rgba(3, 6, 14, 0.78), 0 24px 52px rgba(0, 0, 0, 0.68);
  animation: pop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes pop {
  from { opacity: 0; transform: translateY(10px) scale(0.96); }
  to { opacity: 1; transform: none; }
}

.pn h2 {
  margin: 0 0 6px;
  font-size: 27px;
  font-weight: 900;
  letter-spacing: -0.4px;
}

.pn p {
  margin: 0 0 12px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
}

.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 46px;
  margin-top: 9px;
  border-radius: 14px;
  border: 2px solid var(--panel-border);
  font-weight: 800;
  font-size: 14.5px;
  background: #1b2844;
  color: #f1f5f9;
  cursor: pointer;
  box-shadow: 0 4px 0 #080c17;
  transition: transform 0.1s ease, filter 0.12s ease;
}

.btn:hover:not(:disabled) { filter: brightness(1.08); }
.btn:active:not(:disabled) { transform: translateY(2px); box-shadow: 0 2px 0 #080c17; }
.btn:disabled { opacity: 0.42; cursor: not-allowed; }

.btn.p {
  height: 52px;
  font-size: 17px;
  border-color: var(--gold-top);
  background: linear-gradient(180deg, #fcd34d 0%, #f59e0b 100%);
  color: #241500;
  box-shadow: 0 5px 0 var(--gold-edge), 0 12px 26px rgba(245, 158, 11, 0.28);
}

.btn.p:active:not(:disabled) { box-shadow: 0 2px 0 var(--gold-edge); }

.btn.sm {
  height: 41px;
  font-size: 12.5px;
  margin-top: 0;
  flex: 1;
}

.meta-line {
  margin-top: 12px;
  font-size: 12px;
  color: #e2e8f0;
  font-variant-numeric: tabular-nums;
  display: flex;
  gap: 8px;
  justify-content: center;
  flex-wrap: wrap;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.8);
}

.hint-line {
  margin-top: 12px;
  font-size: 11px;
  color: #94a3b8;
  font-weight: 600;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.8);
}

/* ---------- Level Select Grid ---------- */
.lvlsel {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-top: 12px;
  max-height: 290px;
  overflow: auto;
  padding-right: 3px;
}

.lvlsel button {
  height: 58px;
  margin: 0;
  border-radius: 12px;
  border: 2px solid #2e4066;
  font-size: 15px;
  font-weight: 900;
  background: #1a2742;
  color: #f8fafc;
  box-shadow: 0 3px 0 #080d18;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.05;
}

.lvlsel button.p {
  background: linear-gradient(180deg, #fcd34d, #f59e0b);
  border-color: var(--gold-top);
  color: #241500;
  box-shadow: 0 3px 0 var(--gold-edge);
}

.lvlsel button.locked {
  opacity: 0.42;
  cursor: not-allowed;
  background: #0d1424;
  border-color: #1f2b44;
}

.lvlsel small { font-size: 9px; margin-top: 3px; letter-spacing: 0.5px; }
.lvlsel span.thm { font-size: 8px; opacity: 0.72; text-transform: uppercase; margin-top: 2px; }

/* ---------- Shop & Trophies ---------- */
.shop-list, .ach-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  max-height: 300px;
  overflow: auto;
  text-align: left;
}

.shop-item, .ach-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 13px;
  border: 1.5px solid #263656;
  background: var(--panel-sub);
}

.shop-info b, .ach-info b {
  display: block;
  font-size: 13px;
  color: #f8fafc;
}

.shop-info span, .ach-info span {
  display: block;
  font-size: 11px;
  color: #94a3b8;
  font-weight: 600;
}

.pips {
  display: flex;
  gap: 3px;
  margin-top: 4px;
}

.pips i {
  width: 12px;
  height: 5px;
  border-radius: 3px;
  background: #1e2d4a;
}

.pips i.on { background: var(--gold-mid); }

.buy-btn {
  min-width: 76px;
  height: 34px;
  border-radius: 10px;
  border: 2px solid var(--gold-top);
  background: linear-gradient(180deg, #fcd34d, #f59e0b);
  color: #241500;
  font-size: 12px;
  font-weight: 900;
  cursor: pointer;
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}

.buy-btn:disabled {
  background: #1e293b;
  border-color: #334155;
  color: #64748b;
  cursor: not-allowed;
}

.ach-item.done {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(6, 78, 59, 0.25);
}

.ach-ico {
  font-size: 22px;
  width: 34px;
  text-align: center;
  flex: 0 0 auto;
}

/* ---------- Leaderboard / Settings / Stats ---------- */
.lb {
  text-align: left;
  font-weight: 700;
  font-size: 12px;
  color: #94a3b8;
}
.lb div { display: flex; justify-content: space-between; padding: 3px 5px; border-radius: 6px; }
.lb .me { color: var(--gold-mid); background: rgba(251, 191, 36, 0.1); }

.set {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 12px 0;
  font-size: 13.5px;
  color: #e2e8f0;
}

.set input[type=range] { width: 130px; accent-color: var(--gold-mid); }

.toggle {
  width: 50px;
  height: 28px;
  border-radius: 14px;
  background: #1e293b;
  border: 2px solid #33476d;
  position: relative;
  cursor: pointer;
  padding: 0;
}
.toggle.on { background: #10b981; border-color: #6ee7b7; }
.toggle i { position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
.toggle.on i { transform: translateX(22px); }

.stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  background: var(--panel-sub);
  border: 1.5px solid #22304f;
  border-radius: 12px;
  padding: 12px;
  margin: 12px 0;
  text-align: left;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.stats-grid span { color: #64748b; display: block; font-size: 10.5px; }
.stats-grid b { color: #f8fafc; font-size: 14px; }
.stats-grid b.gold { color: var(--gold-mid); }
.stats-grid b.grn { color: var(--safe); }
.stats-grid b.red { color: #f87171; }

.receipt {
  background: var(--panel-sub);
  border: 1.5px solid #22304f;
  border-radius: 12px;
  padding: 11px 13px;
  margin: 10px 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.receipt div { display: flex; justify-content: space-between; }
.receipt .tot { border-top: 1px dashed #33476d; padding-top: 6px; margin-top: 3px; font-size: 14px; color: var(--gold-mid); font-weight: 900; }

.busted-tag {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.16);
  border: 1.5px solid rgba(239, 68, 68, 0.6);
  color: #f87171;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.9px;
  margin-bottom: 8px;
}

.stars-big {
  font-size: 40px;
  letter-spacing: 6px;
  margin-bottom: 4px;
  filter: drop-shadow(0 4px 12px rgba(251, 191, 36, 0.45));
}

/* ---------- Safe-Cracking Tumbler Overlay ---------- */
.safe-dial-wrap {
  position: relative;
  width: 210px;
  height: 210px;
  margin: 12px auto 14px;
}

.safe-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 12px solid #1e2d4a;
  background: radial-gradient(circle, #18233a 0%, #0b111f 100%);
  box-shadow: inset 0 6px 18px rgba(0, 0, 0, 0.7), 0 8px 20px rgba(0, 0, 0, 0.55);
}

.safe-zone {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
}

.safe-needle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 6px;
  height: 92px;
  background: linear-gradient(180deg, #fef08a, #f59e0b);
  border-radius: 4px;
  transform-origin: bottom center;
  transform: translate(-50%, -100%) rotate(0deg);
  box-shadow: 0 0 12px rgba(251, 191, 36, 0.7);
}

.safe-core {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 72px;
  height: 72px;
  border-radius: 50%;
  border: 3px solid #fbbf24;
  background: #10192d;
  color: #fbbf24;
  font-size: 13px;
  font-weight: 900;
  display: grid;
  place-items: center;
}

.tumblers {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 10px;
}

.tumblers i {
  width: 24px;
  height: 10px;
  border-radius: 5px;
  background: #1e293b;
  border: 1.5px solid #334155;
}
.tumblers i.on {
  background: var(--safe);
  border-color: #a7f3d0;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.65);
}

/* ---------- Scrollbars ---------- */
.lvlsel::-webkit-scrollbar,
.shop-list::-webkit-scrollbar,
.ach-list::-webkit-scrollbar,
.pn::-webkit-scrollbar { width: 5px; }
.lvlsel::-webkit-scrollbar-track,
.shop-list::-webkit-scrollbar-track,
.ach-list::-webkit-scrollbar-track { background: #0a101d; border-radius: 3px; }
.lvlsel::-webkit-scrollbar-thumb,
.shop-list::-webkit-scrollbar-thumb,
.ach-list::-webkit-scrollbar-thumb { background: #31456c; border-radius: 3px; }

@media (max-width: 520px) {
  .alert-box { min-width: 88px; padding: 5px 8px; }
  .stamina-track { width: 54px; }
  .cbtn { height: 48px; min-width: 56px; padding: 0 8px; font-size: 10.5px; }
  .cbtn small { font-size: 8px; }
  #act { min-width: 72px; }
  .lvlsel { grid-template-columns: repeat(4, 1fr); }
}

/* ---------- Fullscreen Stage & Rotate Landscape Mode ---------- */
#stage {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-deep);
}

#stage.rot {
  top: 50%;
  left: 50%;
  right: auto;
  bottom: auto;
  width: 100vh;
  width: 100dvh;
  height: 100vw;
  transform: translate(-50%, -50%) rotate(90deg);
  transform-origin: center center;
}

#rotBanner {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 25;
  display: none;
  align-items: center;
  gap: 8px;
  background: rgba(16, 25, 45, 0.96);
  border: 2px solid var(--gold-mid);
  border-radius: 999px;
  padding: 6px 14px;
  color: var(--gold-top);
  font-size: 11.5px;
  font-weight: 800;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65);
  cursor: pointer;
  white-space: nowrap;
}
#rotBanner.show { display: flex; }

/* ---------- Room Discovery Chip ---------- */
#roomChip {
  position: absolute;
  top: calc(env(safe-area-inset-top, 0px) + 12px);
  left: 50%;
  transform: translateX(-50%);
  background: rgba(10, 16, 30, 0.88);
  border: 1.5px solid rgba(56, 189, 248, 0.55);
  border-radius: 999px;
  padding: 4px 14px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.7px;
  color: #bae6fd;
  pointer-events: none;
  white-space: nowrap;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
}

/* ---------- Two-Handed Mobile Controls: Left Joystick + Right Run Arc ---------- */
.joy-pad {
  position: relative;
  width: 122px;
  height: 122px;
  border-radius: 50%;
  border: 2.5px solid rgba(148, 163, 184, 0.42);
  background: radial-gradient(circle, rgba(16, 25, 45, 0.34) 0%, rgba(10, 16, 30, 0.68) 100%);
  box-shadow: inset 0 0 22px rgba(0, 0, 0, 0.45), 0 6px 16px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
  touch-action: none;
  flex: 0 0 auto;
  margin-left: 6px;
  margin-bottom: 4px;
}

.joy-pad .joy-ring {
  position: absolute;
  inset: 18px;
  border-radius: 50%;
  border: 1.5px dashed rgba(251, 191, 36, 0.25);
  pointer-events: none;
}

.joy-pad .joy-lbl {
  position: absolute;
  bottom: -16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.8px;
  color: rgba(148, 163, 184, 0.72);
  pointer-events: none;
  white-space: nowrap;
}

#joyKnob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  border: 2.5px solid #fef08a;
  background: radial-gradient(circle at 35% 30%, #fcd34d 0%, #d97706 100%);
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.65);
  pointer-events: none;
  display: grid;
  place-items: center;
  font-size: 16px;
  color: #241500;
  font-weight: 900;
}

.right-pad {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  pointer-events: auto;
  margin-right: 4px;
  margin-bottom: 2px;
}

.right-util {
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 6px;
  align-items: end;
}

.right-primary {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.cbtn.run-btn {
  width: 82px;
  height: 82px;
  min-width: 82px;
  border-radius: 50%;
  border: 3px solid #38bdf8;
  background: radial-gradient(circle at 35% 28%, rgba(56, 189, 248, 0.92), rgba(2, 132, 199, 0.92));
  color: #082f49;
  font-size: 13px;
  font-weight: 900;
  box-shadow: 0 5px 0 #075985, 0 12px 24px rgba(14, 165, 233, 0.35);
}
.cbtn.run-btn small { color: #082f49; font-size: 9px; font-weight: 900; letter-spacing: 0.6px; }
.cbtn.run-btn.on {
  transform: translateY(3px) scale(0.97);
  background: radial-gradient(circle at 35% 28%, #bae6fd, #38bdf8);
  box-shadow: 0 2px 0 #075985, 0 0 22px rgba(56, 189, 248, 0.65);
}

.cbtn.act-btn {
  width: 72px;
  height: 54px;
  min-width: 72px;
  border-radius: 16px;
}

.cbtn.util-btn {
  width: 52px;
  height: 52px;
  min-width: 52px;
  padding: 0;
  border-radius: 14px;
  font-size: 18px;
}
.cbtn.util-btn small { font-size: 8px; }

#camBtn.wide {
  border-color: var(--gold-mid);
  color: var(--gold-top);
}
#rotBtn.on {
  border-color: var(--safe);
  color: var(--safe);
}

/* Compact landscape mobile layout (short viewport height) */
@media (max-height: 500px) {
  .hud-wrap { padding: 7px 10px 8px; }
  .ib { width: 34px; height: 34px; font-size: 15px; border-radius: 10px; }
  .card-hud { padding: 5px 9px; border-radius: 11px; }
  .hud-line1 { font-size: 10px; }
  .hud-line2 { font-size: 11.5px; }
  .alert-box { padding: 4px 8px; min-width: 90px; }
  #roomChip { top: 8px; font-size: 10px; padding: 3px 10px; }
  .joy-pad { width: 104px; height: 104px; }
  #joyKnob { width: 44px; height: 44px; }
  .cbtn.run-btn { width: 72px; height: 72px; min-width: 72px; }
  .cbtn.util-btn { width: 46px; height: 46px; min-width: 46px; font-size: 16px; }
  .cbtn.act-btn { width: 66px; height: 46px; min-width: 66px; }
  .svg-logo { width: min(240px, 50vw); }
  .btn { height: 40px; }
  .btn.p { height: 44px; font-size: 15px; }
  .pn { padding: 14px 16px; max-height: 92%; }
}
`;

/* ============================================================================
 *  CLIENT RUNTIME — CHOR POLICE: GRAND HEIST EDITION
 * ========================================================================== */
function client(BOOT) {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const PI = Math.PI;
  const TAU = PI * 2;
  const W = 26;
  const H = 20;

  const cv = $('#cv');
  const cx = cv.getContext('2d');
  const stageEl = $('#stage');
  const rotBanner = $('#rotBanner');
  const roomChip = $('#roomChip');
  const joyPad = $('#joyPad');
  const joyKnob = $('#joyKnob');
  const ov = $('#ov');
  const hudWrap = $('#hudw');
  const hLv = $('#hlv');
  const hInfo = $('#hinfo');
  const hTime = $('#htime');
  const atxt = $('#atxt');
  const ab = $('#ab i');
  const stBar = $('#stBar');
  const toastEl = $('#toast');
  const snBtn = $('#sn');
  const dashBtn = $('#dash');
  const coinBtn = $('#coin');
  const smokeBtn = $('#smoke');
  const actBtn = $('#act');
  const coinCnt = $('#coinCnt');
  const smokeCnt = $('#smokeCnt');
  const camBtn = $('#camBtn');
  const rotBtn = $('#rotBtn');

  // Cached offscreen dynamic lighting buffer
  const lc = document.createElement('canvas');
  const lx = lc.getContext('2d');

  // Runtime state
  let G = null;
  let state = 'menu'; // 'menu' | 'play' | 'pause' | 'safe' | 'lose' | 'win'
  let keys = {};
  let joy = null;
  let sneakHeld = false;
  let dashHeld = false;
  let interactQueued = false;
  let coinQueued = false;
  let smokeQueued = false;
  let rotateMode = false;
  let camMode = 'room'; // 'room' zoomed room-by-room | 'wide' exterior peek
  let wideTs = 26;
  let roomTs = 52;
  let curZoomTs = 26;
  let ts = 32;
  let ox = 0;
  let oy = 0;
  let lastFrame = 0;
  let token = '';
  let toastTimer = null;
  let safeGame = null;
  let rainDrops = [];
  let fireflies = [];
  let dustMotes = [];
  let clouds = [];
  let lightning = 0;

  // Server account snapshot
  let me = { lvl: 1, top: [], earn: 0, cap: 0, stars: 0, best: {} };

  // Persistent local profile (upgrades, trophies, bank, audio prefs)
  const DEFAULT_PREFS = {
    sfx: true,
    ambience: true,
    volume: 0.65,
    dayNight: true,
    weather: true,
    bank: 0,
    totalStolen: 0,
    safesCracked: 0,
    lightsToggled: 0,
    ghostWins: 0,
    coinsTossed: 0,
    smokesUsed: 0,
    upgrades: {
      sneakers: 0,
      lungs: 0,
      pockets: 0,
      coins: 0,
      smoke: 0,
      pick: 0,
    },
    achievements: {},
  };

  let prefs = JSON.parse(JSON.stringify(DEFAULT_PREFS));
  try {
    const raw = localStorage.getItem('chor_grand_prefs_v2');
    if (raw) {
      const parsed = JSON.parse(raw);
      prefs = Object.assign(prefs, parsed);
      prefs.upgrades = Object.assign({}, DEFAULT_PREFS.upgrades, parsed.upgrades || {});
      prefs.achievements = Object.assign({}, parsed.achievements || {});
    }
  } catch (e) {}

  function savePrefs() {
    try {
      localStorage.setItem('chor_grand_prefs_v2', JSON.stringify(prefs));
    } catch (e) {}
  }

  function showToast(msg, ms) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 1900);
  }

  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));

  async function api(p, b) {
    try {
      const r = await fetch(p, {
        method: b ? 'POST' : 'GET',
        headers: b ? { 'Content-Type': 'application/json' } : {},
        body: b ? JSON.stringify(b) : undefined,
      });
      if (r.status === 401) {
        location.href = '/login';
        return null;
      }
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  /* --------------------------------------------------------------------------
   *  MODULE A: HIDEOUT UPGRADES & ACHIEVEMENTS
   * ------------------------------------------------------------------------ */
  const UPGRADES = [
    {
      id: 'sneakers',
      name: 'Soft Sneakers',
      desc: 'Quieter footsteps & faster sneaking',
      max: 4,
      base: 180,
      step: 160,
    },
    {
      id: 'lungs',
      name: 'Turbo Lungs',
      desc: 'More stamina & quicker dash recharge',
      max: 4,
      base: 200,
      step: 180,
    },
    {
      id: 'pockets',
      name: 'Deep Pockets',
      desc: '+15% bonus value on every loot item',
      max: 4,
      base: 240,
      step: 220,
    },
    {
      id: 'coins',
      name: 'Coin Pouch',
      desc: '+2 distraction decoy coins per heist',
      max: 3,
      base: 160,
      step: 180,
    },
    {
      id: 'smoke',
      name: 'Smoke Stash',
      desc: '+1 blinding smoke bomb per heist',
      max: 3,
      base: 260,
      step: 260,
    },
    {
      id: 'pick',
      name: 'Pro Lockpick',
      desc: 'Wider sweet-spot on wall safes',
      max: 3,
      base: 220,
      step: 200,
    },
  ];

  const upgradeCost = (u) => {
    const lv = prefs.upgrades[u.id] || 0;
    return u.base + lv * u.step;
  };

  const ACHIEVEMENTS = [
    { id: 'first_heist', ico: '🏆', name: 'First Score', desc: 'Complete your first robbery' },
    { id: 'ghost', ico: '👻', name: 'Ghost Thief', desc: 'Finish a heist without being spotted' },
    { id: 'safe_cracker', ico: '🔐', name: 'Safe Cracker', desc: 'Crack 1 locked wall safe' },
    { id: 'shadow_ninja', ico: '💡', name: 'Shadow Ninja', desc: 'Flip 5 room light switches' },
    { id: 'trickster', ico: '🪙', name: 'Coin Trickster', desc: 'Toss 5 decoy coins to distract guards' },
    { id: 'ninja_smoke', ico: '💨', name: 'Vanish Act', desc: 'Drop 3 smoke bombs to break vision' },
    { id: 'big_haul', ico: '💰', name: 'High Roller', desc: 'Accumulate $2,500 total stolen cash' },
    { id: 'master', ico: '👑', name: 'Kingpin', desc: 'Reach Level 10 or higher' },
  ];

  function unlockAch(id) {
    if (prefs.achievements[id]) return;
    const found = ACHIEVEMENTS.find((a) => a.id === id);
    if (!found) return;
    prefs.achievements[id] = Date.now();
    savePrefs();
    sfx.ach();
    showToast(found.ico + ' Trophy: ' + found.name, 2500);
  }

  /* --------------------------------------------------------------------------
   *  MODULE B: RICH PROCEDURAL WEB AUDIO ENGINE (30+ SFX + AMBIENCE)
   * ------------------------------------------------------------------------ */
  let ac = null;
  let noiseBuf = null;
  let rainNode = null;
  let rainGain = null;
  let lastAlarmPulse = 0;
  let lastHeartPulse = 0;
  let lastCamBeep = 0;
  let lastLaserHum = 0;

  function ensureAudio() {
    if (!prefs.sfx && !prefs.ambience) return null;
    try {
      if (!ac) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        ac = new Ctor();
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      if (!noiseBuf && ac) {
        const len = ac.sampleRate * 1.5;
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return ac;
    } catch (e) {
      return null;
    }
  }

  function tone(f, ef, d, t, vol, delay) {
    if (!prefs.sfx || prefs.volume <= 0.001) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = t || 'triangle';
      o.frequency.setValueAtTime(Math.max(25, f), now);
      if (ef !== f) o.frequency.exponentialRampToValueAtTime(Math.max(25, ef), now + d);
      g.gain.setValueAtTime(Math.max(0.0002, (vol || 0.08) * prefs.volume), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + d + 0.03);
    } catch (e) {}
  }

  function noiseBurst(dur, cutoff, q, vol, delay, type) {
    if (!prefs.sfx || prefs.volume <= 0.001) return;
    const ctx = ensureAudio();
    if (!ctx || !noiseBuf) return;
    try {
      const now = ctx.currentTime + (delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = type || 'bandpass';
      flt.frequency.setValueAtTime(cutoff || 900, now);
      flt.Q.setValueAtTime(q || 1.2, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, (vol || 0.06) * prefs.volume), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      src.start(now, Math.random() * 0.4, dur + 0.02);
    } catch (e) {}
  }

  function updateRainAmbience(active) {
    if (!prefs.ambience || !active || prefs.volume <= 0.001) {
      if (rainGain && ac) {
        try { rainGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2); } catch (e) {}
      }
      return;
    }
    const ctx = ensureAudio();
    if (!ctx || !noiseBuf) return;
    try {
      if (!rainNode) {
        rainNode = ctx.createBufferSource();
        rainNode.buffer = noiseBuf;
        rainNode.loop = true;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 1400;
        flt.Q.value = 0.65;
        rainGain = ctx.createGain();
        rainGain.gain.value = 0.0001;
        rainNode.connect(flt);
        flt.connect(rainGain);
        rainGain.connect(ctx.destination);
        rainNode.start();
      }
      rainGain.gain.setTargetAtTime(0.028 * prefs.volume, ctx.currentTime, 0.25);
    } catch (e) {}
  }

  const sfx = {
    step: (surface, sneak) => {
      if (sneak) {
        tone(surface === 'wood' ? 130 : 95, 65, 0.04, 'sine', 0.025);
        return;
      }
      if (surface === 'wood') {
        tone(175, 86, 0.065, 'triangle', 0.065);
        noiseBurst(0.04, 650, 1.5, 0.025);
      } else if (surface === 'marble' || surface === 'vault') {
        tone(290, 140, 0.055, 'sine', 0.06);
        noiseBurst(0.035, 1900, 2.2, 0.02);
      } else if (surface === 'puddle') {
        noiseBurst(0.11, 2400, 1.4, 0.085);
        tone(340, 180, 0.06, 'sine', 0.05);
      } else {
        tone(140, 72, 0.05, 'triangle', 0.05);
      }
    },
    creak: () => {
      tone(220, 155, 0.16, 'sawtooth', 0.055);
      tone(310, 240, 0.14, 'triangle', 0.045, 0.07);
    },
    dash: () => {
      noiseBurst(0.18, 900, 0.9, 0.08);
      tone(220, 420, 0.11, 'sine', 0.05);
    },
    loot: (tier) => {
      const base = 660 + (tier || 0) * 85;
      tone(base, base * 1.25, 0.09, 'triangle', 0.11, 0);
      tone(base * 1.5, base * 1.9, 0.16, 'sine', 0.1, 0.06);
      tone(base * 2, base * 2, 0.12, 'sine', 0.06, 0.11);
    },
    key: () => {
      tone(1046, 1318, 0.07, 'sine', 0.09, 0);
      tone(1396, 1760, 0.12, 'triangle', 0.09, 0.055);
      tone(2093, 2093, 0.14, 'sine', 0.06, 0.1);
    },
    door: (op) => {
      if (op) {
        tone(190, 310, 0.14, 'sawtooth', 0.035);
        noiseBurst(0.08, 420, 2, 0.04);
      } else {
        tone(220, 110, 0.09, 'triangle', 0.07);
        noiseBurst(0.05, 500, 1.8, 0.04);
      }
    },
    unlock: () => {
      tone(420, 520, 0.06, 'square', 0.055, 0);
      tone(580, 740, 0.06, 'square', 0.055, 0.055);
      tone(880, 1180, 0.14, 'triangle', 0.09, 0.11);
    },
    locked: () => {
      tone(160, 108, 0.08, 'sawtooth', 0.06, 0);
      tone(142, 95, 0.09, 'sawtooth', 0.06, 0.09);
    },
    hide: (en) => {
      noiseBurst(0.11, 520, 1.2, 0.05);
      tone(en ? 270 : 165, en ? 140 : 285, 0.11, 'sine', 0.075);
    },
    sw: (on) => {
      tone(on ? 580 : 360, on ? 720 : 250, 0.045, 'square', 0.06);
      noiseBurst(0.025, 2200, 3, 0.04);
    },
    coinToss: () => {
      tone(1450, 2200, 0.07, 'sine', 0.07);
    },
    coinBounce: () => {
      tone(2350, 1980, 0.06, 'sine', 0.09, 0);
      tone(2640, 2180, 0.05, 'sine', 0.07, 0.07);
      tone(2880, 2400, 0.04, 'sine', 0.05, 0.14);
    },
    smoke: () => {
      noiseBurst(0.45, 700, 0.7, 0.12);
      tone(190, 90, 0.22, 'sine', 0.07);
    },
    disarm: () => {
      tone(620, 440, 0.07, 'triangle', 0.08, 0);
      tone(840, 1080, 0.14, 'sine', 0.09, 0.075);
    },
    laserZap: () => {
      tone(980, 190, 0.16, 'sawtooth', 0.1);
      noiseBurst(0.12, 2600, 2, 0.09);
    },
    laserTick: (t) => {
      if (t - lastLaserHum < 1.2) return;
      lastLaserHum = t;
      tone(120, 140, 0.08, 'sine', 0.025);
    },
    safeTick: () => {
      tone(1600, 900, 0.028, 'square', 0.045);
    },
    safeClunk: () => {
      tone(340, 160, 0.09, 'triangle', 0.1);
      tone(880, 1320, 0.14, 'sine', 0.09, 0.05);
    },
    safeFail: () => {
      tone(180, 110, 0.15, 'sawtooth', 0.09);
    },
    safeOpen: () => {
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f * 1.02, 0.18, 'triangle', 0.11, i * 0.07));
    },
    stairs: () => {
      tone(240, 320, 0.06, 'triangle', 0.065, 0);
      tone(320, 410, 0.06, 'triangle', 0.065, 0.07);
      tone(410, 520, 0.08, 'triangle', 0.065, 0.14);
    },
    elev: () => {
      tone(587, 587, 0.18, 'sine', 0.09, 0);
      tone(784, 784, 0.28, 'sine', 0.09, 0.14);
    },
    bird: () => {
      tone(1250, 1840, 0.07, 'sine', 0.07, 0);
      tone(1420, 2020, 0.08, 'sine', 0.06, 0.08);
      noiseBurst(0.18, 1200, 1.3, 0.055, 0.02);
    },
    bark: () => {
      tone(350, 175, 0.08, 'sawtooth', 0.1, 0);
      tone(380, 145, 0.11, 'sawtooth', 0.11, 0.11);
      noiseBurst(0.08, 700, 1.2, 0.06, 0);
    },
    yawn: () => {
      tone(310, 210, 0.26, 'sine', 0.045);
    },
    radio: () => {
      noiseBurst(0.07, 2200, 3.2, 0.055, 0);
      tone(1400, 1850, 0.05, 'square', 0.045, 0.05);
      noiseBurst(0.06, 2000, 3, 0.045, 0.1);
    },
    camBeep: (t) => {
      if (t - lastCamBeep < 0.24) return;
      lastCamBeep = t;
      tone(1120, 1180, 0.05, 'square', 0.04);
    },
    sting: () => {
      tone(420, 880, 0.12, 'sawtooth', 0.09, 0);
      tone(660, 1020, 0.17, 'square', 0.07, 0.06);
      sfx.radio();
    },
    alarm: (t) => {
      if (t - lastAlarmPulse < 0.72) return;
      lastAlarmPulse = t;
      tone(740, 490, 0.24, 'sawtooth', 0.055);
      tone(520, 780, 0.22, 'sawtooth', 0.045, 0.24);
    },
    heartbeat: (t, danger) => {
      const gap = danger ? 0.42 : 0.76;
      if (t - lastHeartPulse < gap) return;
      lastHeartPulse = t;
      tone(74, 48, 0.08, 'sine', danger ? 0.1 : 0.055, 0);
      tone(68, 42, 0.07, 'sine', danger ? 0.08 : 0.04, 0.14);
    },
    thunder: () => {
      noiseBurst(0.95, 180, 0.6, 0.11, 0, 'lowpass');
    },
    buy: () => {
      tone(660, 880, 0.07, 'triangle', 0.09, 0);
      tone(990, 1320, 0.15, 'sine', 0.1, 0.07);
    },
    ach: () => {
      [587, 740, 880, 1175].forEach((f, i) => tone(f, f * 1.01, 0.18, 'triangle', 0.09, i * 0.08));
    },
    lose: () => {
      tone(320, 210, 0.16, 'sawtooth', 0.11, 0);
      tone(240, 135, 0.24, 'sawtooth', 0.11, 0.14);
      tone(150, 72, 0.42, 'square', 0.09, 0.32);
    },
    win: () => {
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        tone(f, f * 1.01, i === 4 ? 0.44 : 0.15, 'triangle', 0.11, i * 0.085);
      });
    },
    click: () => tone(520, 610, 0.038, 'triangle', 0.055),
  };

  /* --------------------------------------------------------------------------
   *  MODULE C: MATH, RNG, PATHFINDING & RAYCASTING
   * ------------------------------------------------------------------------ */
  const rng = (s) => () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const angd = (a, b) => {
    let d = (a - b) % TAU;
    if (d > PI) d -= TAU;
    if (d < -PI) d += TAU;
    return d;
  };

  function bfs(g, a, b) {
    const ax = clamp(Math.floor(a.x), 0, W - 1);
    const ay = clamp(Math.floor(a.y), 0, H - 1);
    const bx = clamp(Math.floor(b.x), 0, W - 1);
    const by = clamp(Math.floor(b.y), 0, H - 1);
    const q = [[ax, ay]];
    const pv = new Int32Array(W * H).fill(-1);
    pv[ay * W + ax] = -2;
    let hd = 0;
    while (hd < q.length) {
      const [cx0, cy0] = q[hd++];
      if (cx0 === bx && cy0 === by) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx0 + dx;
        const ny = cy0 + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (g[ny][nx] === 1) continue;
        const idx = ny * W + nx;
        if (pv[idx] !== -1) continue;
        pv[idx] = cy0 * W + cx0;
        q.push([nx, ny]);
      }
    }
    const endIdx = by * W + bx;
    if (pv[endIdx] === -1) return [];
    const out = [];
    let cur = endIdx;
    while (cur !== -2 && cur !== -1) {
      out.push({ x: (cur % W) + 0.5, y: Math.floor(cur / W) + 0.5 });
      cur = pv[cur];
    }
    out.reverse();
    return out;
  }

  function flood(g, s) {
    const sx = clamp(Math.floor(s.x), 0, W - 1);
    const sy = clamp(Math.floor(s.y), 0, H - 1);
    const vis = new Uint8Array(W * H);
    if (g[sy][sx] === 1) return vis;
    const q = [[sx, sy]];
    vis[sy * W + sx] = 1;
    let hd = 0;
    while (hd < q.length) {
      const [x, y] = q[hd++];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || g[ny][nx] === 1) continue;
        const id = ny * W + nx;
        if (!vis[id]) {
          vis[id] = 1;
          q.push([nx, ny]);
        }
      }
    }
    return vis;
  }

  function isSmokeBlocking(x, y) {
    if (!G || !G.smokes || !G.smokes.length) return false;
    for (let i = 0; i < G.smokes.length; i++) {
      const sm = G.smokes[i];
      if (sm.floor === G.pl.floor && Math.hypot(x - sm.x, y - sm.y) < sm.r) return true;
    }
    return false;
  }

  function opaque(F, x, y, checkSmoke) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    if (i < 0 || j < 0 || i >= W || j >= H) return true;
    if (F.g[j][i] === 1) return true;
    for (let k = 0; k < F.doors.length; k++) {
      const d = F.doors[k];
      if (!d.open && d.x === i && d.y === j) return true;
    }
    if (checkSmoke && isSmokeBlocking(x, y)) return true;
    return false;
  }

  function los(F, x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) return true;
    const n = Math.ceil(dist / 0.14);
    for (let i = 1; i < n; i++) {
      if (opaque(F, x0 + (dx * i) / n, y0 + (dy * i) / n, true)) return false;
    }
    return true;
  }

  function castRay(F, ox0, oy0, a, maxD) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const step = 0.09;
    let d = 0.12;
    while (d < maxD) {
      if (opaque(F, ox0 + c * d, oy0 + s * d, true)) {
        return {
          x: ox0 + c * Math.max(0.05, d - 0.03),
          y: oy0 + s * Math.max(0.05, d - 0.03),
        };
      }
      d += step;
    }
    return { x: ox0 + c * maxD, y: oy0 + s * maxD };
  }

  function conePoly(F, ox0, oy0, a, half, range, rays) {
    const pts = [{ x: ox0, y: oy0 }];
    for (let i = 0; i <= rays; i++) {
      pts.push(castRay(F, ox0, oy0, a - half + (i / rays) * half * 2, range));
    }
    return pts;
  }

  /* --------------------------------------------------------------------------
   *  MODULE D: 20 HANDCRAFTED LEVELS WITH THEMES, WEATHER & BRIEFINGS
   * ------------------------------------------------------------------------ */
  const LEVELS = [
    { n: 1,  name: 'Small House',        floors: 1, rooms: 4,  cops: 0,  cams: 0, dogs: 0, birds: 1, alarms: 0, elevators: 0, lockDoors: 0, safes: 0, lasers: 0, lootCount: 4,  par: 55,  diff: 0.7,  need: 0.5,  theme: 'house',   weather: 'fireflies', brief: 'Warm-up cottage. Grab cash & slip back to the van.' },
    { n: 2,  name: 'Family House',       floors: 1, rooms: 5,  cops: 1,  cams: 0, dogs: 0, birds: 1, alarms: 0, elevators: 0, lockDoors: 0, safes: 0, lasers: 0, lootCount: 5,  par: 60,  diff: 0.8,  need: 0.5,  theme: 'house',   weather: 'clear',     brief: 'Watch out for the sleepy homeowner.' },
    { n: 3,  name: 'Neighbor House',     floors: 1, rooms: 5,  cops: 1,  cams: 0, dogs: 0, birds: 2, alarms: 0, elevators: 0, lockDoors: 1, safes: 1, lasers: 0, lootCount: 5,  par: 68,  diff: 0.9,  need: 0.55, theme: 'house',   weather: 'fireflies', brief: 'Find the brass key & crack the bedroom safe.' },
    { n: 4,  name: 'Garden Villa',       floors: 1, rooms: 6,  cops: 1,  cams: 0, dogs: 1, birds: 2, alarms: 0, elevators: 0, lockDoors: 1, safes: 1, lasers: 0, lootCount: 6,  par: 72,  diff: 1.0,  need: 0.55, theme: 'mansion', weather: 'fireflies', brief: 'Watchdog on duty. Sneak past puddles & creaks.' },
    { n: 5,  name: 'Luxury House',       floors: 2, rooms: 7,  cops: 2,  cams: 0, dogs: 1, birds: 2, alarms: 1, elevators: 0, lockDoors: 1, safes: 1, lasers: 0, lootCount: 7,  par: 82,  diff: 1.1,  need: 0.58, theme: 'mansion', weather: 'rain',      brief: 'Rainy night at a two-story estate.' },
    { n: 6,  name: 'Apartment',          floors: 2, rooms: 7,  cops: 2,  cams: 1, dogs: 0, birds: 2, alarms: 1, elevators: 1, lockDoors: 2, safes: 1, lasers: 1, lootCount: 8,  par: 90,  diff: 1.2,  need: 0.58, theme: 'mansion', weather: 'clear',     brief: 'First CCTV camera & laser tripwire online.' },
    { n: 7,  name: 'Security Mansion',   floors: 2, rooms: 8,  cops: 3,  cams: 1, dogs: 2, birds: 3, alarms: 1, elevators: 0, lockDoors: 2, safes: 1, lasers: 1, lootCount: 9,  par: 98,  diff: 1.35, need: 0.6,  theme: 'mansion', weather: 'rain',      brief: 'Two guard dogs patrol the marble halls.' },
    { n: 8,  name: 'Multi-Floor Tower',  floors: 3, rooms: 8,  cops: 3,  cams: 2, dogs: 1, birds: 3, alarms: 2, elevators: 1, lockDoors: 2, safes: 2, lasers: 1, lootCount: 10, par: 108, diff: 1.5,  need: 0.6,  theme: 'mansion', weather: 'storm',     brief: 'Use the lift or stairs to hit all three floors.' },
    { n: 9,  name: 'Police Property',    floors: 2, rooms: 9,  cops: 4,  cams: 2, dogs: 2, birds: 3, alarms: 2, elevators: 1, lockDoors: 3, safes: 2, lasers: 2, lootCount: 11, par: 115, diff: 1.65, need: 0.6,  theme: 'bank',    weather: 'rain',      brief: 'Heavy officer presence. Toss coins to clear halls.' },
    { n: 10, name: 'High Security',      floors: 3, rooms: 9,  cops: 4,  cams: 3, dogs: 2, birds: 4, alarms: 2, elevators: 2, lockDoors: 3, safes: 2, lasers: 2, lootCount: 12, par: 124, diff: 1.8,  need: 0.62, theme: 'bank',    weather: 'storm',     brief: 'Disable alarms & darken rooms with switches.' },
    { n: 11, name: 'Bank Building',      floors: 3, rooms: 10, cops: 5,  cams: 3, dogs: 2, birds: 4, alarms: 3, elevators: 2, lockDoors: 3, safes: 2, lasers: 2, lootCount: 13, par: 132, diff: 1.95, need: 0.65, theme: 'bank',    weather: 'rain',      brief: 'Classic granite bank vault with laser corridors.' },
    { n: 12, name: 'Museum',             floors: 3, rooms: 10, cops: 5,  cams: 4, dogs: 2, birds: 4, alarms: 3, elevators: 2, lockDoors: 4, safes: 2, lasers: 3, lootCount: 14, par: 140, diff: 2.1,  need: 0.65, theme: 'bank',    weather: 'clear',     brief: 'Priceless relics protected by sweeping CCTV.' },
    { n: 13, name: 'Casino Floor',       floors: 3, rooms: 10, cops: 6,  cams: 4, dogs: 3, birds: 4, alarms: 3, elevators: 2, lockDoors: 4, safes: 2, lasers: 3, lootCount: 15, par: 148, diff: 2.25, need: 0.65, theme: 'bank',    weather: 'fireflies', brief: 'High-stakes heist. Smoke bombs save runs.' },
    { n: 14, name: 'Private Jet Hangar', floors: 3, rooms: 10, cops: 6,  cams: 4, dogs: 3, birds: 5, alarms: 4, elevators: 2, lockDoors: 4, safes: 2, lasers: 3, lootCount: 16, par: 156, diff: 2.4,  need: 0.68, theme: 'vault',   weather: 'rain',      brief: 'Steel fortress with interlocking laser barriers.' },
    { n: 15, name: 'Government Vault',   floors: 4, rooms: 10, cops: 7,  cams: 5, dogs: 3, birds: 5, alarms: 4, elevators: 2, lockDoors: 5, safes: 3, lasers: 3, lootCount: 17, par: 166, diff: 2.55, need: 0.7,  theme: 'vault',   weather: 'storm',     brief: 'Four fortified floors packed with gold bars.' },
    { n: 16, name: 'Penthouse',          floors: 4, rooms: 10, cops: 7,  cams: 5, dogs: 3, birds: 5, alarms: 4, elevators: 3, lockDoors: 5, safes: 3, lasers: 4, lootCount: 18, par: 174, diff: 2.7,  need: 0.7,  theme: 'mansion', weather: 'clear',     brief: 'Sky-high penthouse dripping with diamonds.' },
    { n: 17, name: 'Diamond Exchange',   floors: 4, rooms: 11, cops: 8,  cams: 5, dogs: 4, birds: 5, alarms: 5, elevators: 3, lockDoors: 5, safes: 3, lasers: 4, lootCount: 19, par: 182, diff: 2.85, need: 0.7,  theme: 'vault',   weather: 'rain',      brief: 'Precision timing required around laser grids.' },
    { n: 18, name: 'Presidential Suite', floors: 4, rooms: 11, cops: 8,  cams: 6, dogs: 4, birds: 6, alarms: 5, elevators: 3, lockDoors: 6, safes: 3, lasers: 4, lootCount: 20, par: 190, diff: 3.0,  need: 0.72, theme: 'vault',   weather: 'storm',     brief: 'Maximum security patrols & relentless cameras.' },
    { n: 19, name: 'Secret Facility',    floors: 5, rooms: 11, cops: 9,  cams: 6, dogs: 4, birds: 6, alarms: 5, elevators: 3, lockDoors: 6, safes: 3, lasers: 5, lootCount: 21, par: 205, diff: 3.2,  need: 0.75, theme: 'vault',   weather: 'storm',     brief: 'Five deep floors of alarms, lasers & hounds.' },
    { n: 20, name: 'Final Heist',        floors: 5, rooms: 12, cops: 10, cams: 7, dogs: 5, birds: 7, alarms: 6, elevators: 3, lockDoors: 7, safes: 4, lasers: 5, lootCount: 22, par: 225, diff: 3.5,  need: 0.75, theme: 'vault',   weather: 'storm',     brief: 'The legend maker. Clean out the crown vault!' },
  ];

  const LEVEL_COUNT = LEVELS.length;
  const levelCfg = (n) => LEVELS[clamp(n - 1, 0, LEVEL_COUNT - 1)];

  /* --------------------------------------------------------------------------
   *  MODULE E: MULTI-FLOOR ARCHITECTURAL GENERATOR & EXTERIOR SIDES
   * ------------------------------------------------------------------------ */
  let nid = 1;
  const uid = () => nid++;

  const LOOT_TABLE = [
    { t: 'cash',   label: 'Cash Stack',   v: 60,  c: '#22c55e', ch: '$', tier: 0 },
    { t: 'watch',  label: 'Rolex Watch',  v: 95,  c: '#38bdf8', ch: 'W', tier: 1 },
    { t: 'tech',   label: 'Pro Tablet',   v: 120, c: '#94a3b8', ch: 'T', tier: 1 },
    { t: 'gold',   label: 'Gold Ingot',   v: 165, c: '#facc15', ch: 'G', tier: 2 },
    { t: 'vase',   label: 'Ming Vase',    v: 200, c: '#67e8f9', ch: 'V', tier: 2 },
    { t: 'jewel',  label: 'Diamond',      v: 245, c: '#e879f9', ch: 'J', tier: 3 },
    { t: 'art',    label: 'Oil Painting', v: 320, c: '#fb923c', ch: 'A', tier: 3 },
    { t: 'rare',   label: 'Crown Relic',  v: 480, c: '#fb7185', ch: 'R', tier: 4 },
  ];

  function carveCorr(g, rm, x0, y0, x1, y1) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      for (let dy = 0; dy <= 1; dy++) {
        const y = clamp(y0 + dy, 1, H - 2);
        if (x > 0 && x < W - 1) {
          g[y][x] = 0;
          if (rm[y][x] === -1) rm[y][x] = -2;
        }
      }
    }
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let dx = 0; dx <= 1; dx++) {
        const x = clamp(x1 + dx, 1, W - 2);
        if (y > 0 && y < H - 1) {
          g[y][x] = 0;
          if (rm[y][x] === -1) rm[y][x] = -2;
        }
      }
    }
  }

  function buildExterior(seed, cfg) {
    const R = rng(seed * 4129 + 911);
    const trees = [];
    const bushes = [];
    const lamps = [];
    const pipes = [];
    const acUnits = [];

    // Perimeter trees swaying around all four building sides
    for (let i = 0; i < 6; i++) {
      trees.push({ side: 'left', y: 1.5 + i * 3.1 + R() * 0.8, sz: 0.78 + R() * 0.34, phase: R() * TAU });
      trees.push({ side: 'right', y: 1.5 + i * 3.1 + R() * 0.8, sz: 0.78 + R() * 0.34, phase: R() * TAU });
    }
    for (let i = 0; i < 7; i++) {
      trees.push({ side: 'top', x: 1.5 + i * 3.7 + R() * 0.9, sz: 0.72 + R() * 0.32, phase: R() * TAU });
    }
    // Hedges flanking front facade entrance
    for (let i = 0; i < 5; i++) {
      bushes.push({ side: 'bottom', x: 2 + i * 2.1, sz: 0.55 + R() * 0.2, flower: cfg.theme === 'house' || cfg.theme === 'mansion' });
      bushes.push({ side: 'bottom', x: 16 + i * 2.1, sz: 0.55 + R() * 0.2, flower: cfg.theme === 'house' || cfg.theme === 'mansion' });
    }
    // Exterior streetlamps along front sidewalk
    lamps.push({ x: 3.5, y: H + 1.45 });
    lamps.push({ x: 11.2, y: H + 1.45 });
    lamps.push({ x: 19.5, y: H + 1.45 });
    lamps.push({ x: 24.5, y: H + 1.45 });

    // Side building facade details (AC units & drainage pipes)
    for (let i = 0; i < 4; i++) {
      acUnits.push({ side: i % 2 === 0 ? 'left' : 'right', y: 3.2 + i * 4.1 });
      pipes.push({ side: i % 2 === 0 ? 'right' : 'left', y: 2.0 + i * 4.8 });
    }

    return {
      trees,
      bushes,
      lamps,
      pipes,
      acUnits,
      hasPool: cfg.theme === 'mansion',
      hasColumns: cfg.theme === 'bank' || cfg.theme === 'mansion',
      hasCaution: cfg.theme === 'vault',
      vanX: 13.0,
      vanY: H + 2.15,
    };
  }

  function genFloor(seed, cfg, floorIdx) {
    const R = rng(seed * 7919 + floorIdx * 1013 + 37);
    const g = Array.from({ length: H }, () => Array(W).fill(1));
    const roomMap = Array.from({ length: H }, () => Array(W).fill(-1));
    const rooms = [];

    const roomTypes =
      cfg.theme === 'vault'
        ? ['vault', 'hall', 'storage', 'vault', 'dining', 'living', 'balcony', 'bath']
        : cfg.theme === 'bank'
          ? ['vault', 'hall', 'living', 'storage', 'dining', 'bath', 'balcony']
          : ['living', 'bedroom', 'kitchen', 'dining', 'bath', 'storage', 'hall', 'balcony'];

    const target = clamp(cfg.rooms, 4, 12);
    for (let t = 0; t < 380 && rooms.length < target; t++) {
      const w = 4 + Math.floor(R() * 4);
      const h = 4 + Math.floor(R() * 3);
      const x = 1 + Math.floor(R() * (W - w - 2));
      const y = 1 + Math.floor(R() * (H - h - 2));
      if (
        rooms.some(
          (r) =>
            x < r.x + r.w + 1 &&
            x + w + 1 > r.x &&
            y < r.y + r.h + 1 &&
            y + h + 1 > r.y,
        )
      ) {
        continue;
      }
      const type = roomTypes[Math.floor(R() * roomTypes.length)];
      const id = rooms.length;
      rooms.push({
        id,
        x,
        y,
        w,
        h,
        cx: x + (w >> 1),
        cy: y + (h >> 1),
        type,
        floor: floorIdx,
        lit: true,
        visited: floorIdx === 0 && id === 0,
        reveal: floorIdx === 0 && id === 0 ? 1 : 0,
      });
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) {
          g[j][i] = 0;
          roomMap[j][i] = id;
        }
      }
    }

    if (rooms.length < 3) return genFloor(seed + 19, cfg, floorIdx);

    rooms.sort((a, b) => a.cx - b.cx + (a.cy - b.cy) * 0.4);
    rooms.forEach((r, idx) => {
      r.id = idx;
      r.visited = floorIdx === 0 && idx === 0;
      r.reveal = floorIdx === 0 && idx === 0 ? 1 : 0;
      for (let j = r.y; j < r.y + r.h; j++) {
        for (let i = r.x; i < r.x + r.w; i++) {
          roomMap[j][i] = idx;
        }
      }
    });

    if (cfg.theme === 'bank' || cfg.theme === 'vault') {
      rooms[rooms.length - 1].type = 'vault';
    }

    for (let i = 1; i < rooms.length; i++) {
      carveCorr(g, roomMap, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy);
    }
    // Add flanking loops for authentic Stealth gameplay
    if (rooms.length >= 4) {
      carveCorr(g, roomMap, rooms[0].cx, rooms[0].cy, rooms[rooms.length - 2].cx, rooms[rooms.length - 2].cy);
    }
    if (rooms.length >= 6) {
      carveCorr(g, roomMap, rooms[1].cx, rooms[1].cy, rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cy);
    }

    const occ = new Set();
    const oc = (i, j) => i + ',' + j;

    // Doors placed neatly in framed 1-tile corridor throats
    const doors = [];
    for (const r of rooms) {
      const sides = [
        [r.x - 1, r.cy],
        [r.x + r.w, r.cy],
        [r.cx, r.y - 1],
        [r.cx, r.y + r.h],
      ];
      for (const s of sides) {
        if (s[0] <= 0 || s[1] <= 0 || s[0] >= W - 1 || s[1] >= H - 1 || g[s[1]][s[0]] !== 0) continue;
        const hF = g[s[1]][s[0] - 1] === 1 && g[s[1]][s[0] + 1] === 1;
        const vF = g[s[1] - 1][s[0]] === 1 && g[s[1] + 1][s[0]] === 1;
        if (!hF && !vF) continue;
        if (doors.some((d) => Math.abs(d.x - s[0]) + Math.abs(d.y - s[1]) < 2)) continue;
        if (R() < 0.74) {
          doors.push({ x: s[0], y: s[1], open: false, locked: false, secret: false, horizontal: hF, floor: floorIdx });
          occ.add(oc(s[0], s[1]));
        }
      }
    }

    const free = (r, edge) => {
      const cs = [];
      for (let j = r.y; j < r.y + r.h; j++) {
        for (let i = r.x; i < r.x + r.w; i++) {
          if (g[j][i] !== 0 || (i === r.cx && j === r.cy) || occ.has(oc(i, j))) continue;
          if (doors.some((d) => Math.abs(d.x - i) + Math.abs(d.y - j) <= 1)) continue;
          const onEdge = i === r.x || i === r.x + r.w - 1 || j === r.y || j === r.y + r.h - 1;
          if (edge && !onEdge) continue;
          cs.push({ x: i, y: j });
        }
      }
      if (!cs.length) return edge ? free(r, false) : null;
      return cs[Math.floor(R() * cs.length)];
    };

    const furniture = [];
    const hides = [];
    const loot = [];
    const cams = [];
    const alarms = [];
    const dogs = [];
    const birds = [];
    const keys = [];
    const switches = [];
    const lamps = [];
    const safes = [];
    const lasers = [];
    const puddles = [];
    const creaks = [];

    const fMap = {
      kitchen: ['counter', 'fridge', 'plant'],
      bedroom: ['bed', 'wardrobe', 'lamp_stand'],
      living: ['sofa', 'table', 'plant', 'bookshelf'],
      bath: ['tub', 'sink', 'cabinet'],
      dining: ['dining_table', 'cabinet', 'plant'],
      vault: ['pedestal', 'shelf', 'crate'],
      storage: ['shelf', 'crate', 'wardrobe'],
      hall: ['cabinet', 'pedestal', 'plant'],
      balcony: ['table', 'plant', 'crate'],
    };

    rooms.forEach((r) => {
      lamps.push({
        x: r.cx + 0.5,
        y: r.cy + 0.5,
        roomId: r.id,
        radius: Math.max(r.w, r.h) * 0.85 + 1.45,
        color: r.type === 'vault' ? '#fde68a' : r.type === 'bath' ? '#bae6fd' : '#ffdfa0',
      });

      const sw = free(r, true);
      if (sw) {
        occ.add(oc(sw.x, sw.y));
        switches.push({ id: uid(), x: sw.x + 0.5, y: sw.y + 0.5, on: true, roomId: r.id, floor: floorIdx });
      }

      // Room-appropriate props & reusable hiding spots
      const opts = fMap[r.type] || ['shelf', 'crate'];
      const count = r.w * r.h >= 20 ? 3 : 2;
      for (let t = 0; t < count; t++) {
        const p = free(r, true);
        if (!p) break;
        occ.add(oc(p.x, p.y));
        const ft = opts[t % opts.length];
        furniture.push({
          x: p.x + 0.5,
          y: p.y + 0.5,
          t: ft,
          w: ft === 'bed' || ft === 'sofa' || ft === 'dining_table' ? 0.94 : ft === 'plant' || ft === 'lamp_stand' ? 0.62 : 0.84,
          h: ft === 'bed' || ft === 'wardrobe' || ft === 'fridge' || ft === 'tub' ? 0.92 : ft === 'plant' || ft === 'lamp_stand' ? 0.62 : 0.78,
        });
        if (ft === 'wardrobe' || ft === 'bed' || ft === 'cabinet') {
          hides.push({ id: uid(), x: p.x + 0.5, y: p.y + 0.5, t: ft, cooldown: 0, floor: floorIdx });
        }
      }

      // Surface hazards: Puddles in bath/kitchen & creaky boards in living/bedroom/storage
      if (r.type === 'bath' || r.type === 'kitchen') {
        const p = free(r, false);
        if (p) puddles.push({ x: p.x + 0.5, y: p.y + 0.5, r: 0.44 + R() * 0.14 });
      } else if ((r.type === 'living' || r.type === 'bedroom' || r.type === 'storage') && R() < 0.65) {
        const p = free(r, false);
        if (p) creaks.push({ x: p.x + 0.5, y: p.y + 0.5, cd: 0 });
      }
    });

    // Guarantee at least one hiding spot per floor
    if (!hides.length && rooms.length) {
      const r = rooms[Math.min(1, rooms.length - 1)];
      const p = free(r, true) || { x: r.x, y: r.y };
      occ.add(oc(p.x, p.y));
      furniture.push({ x: p.x + 0.5, y: p.y + 0.5, t: 'wardrobe', w: 0.86, h: 0.86 });
      hides.push({ id: uid(), x: p.x + 0.5, y: p.y + 0.5, t: 'wardrobe', cooldown: 0, floor: floorIdx });
    }

    // Loot across rooms
    const fLoot = Math.max(2, Math.ceil(cfg.lootCount / Math.max(1, cfg.floors)));
    for (let i = 0; i < fLoot; i++) {
      const r = rooms[i % rooms.length];
      const p = free(r, false) || { x: r.cx, y: r.cy };
      occ.add(oc(p.x, p.y));
      const maxT = Math.min(LOOT_TABLE.length - 1, Math.floor(2 + cfg.diff * 1.55));
      const tt = LOOT_TABLE[r.type === 'vault' ? clamp(Math.floor(R() * (maxT + 1)), 3, maxT) : Math.floor(R() * (maxT + 1))];
      loot.push({
        id: uid(),
        x: p.x + 0.5,
        y: p.y + 0.5,
        ...tt,
        got: false,
        bob: R() * TAU,
        floor: floorIdx,
      });
    }

    // High-value crackable Wall Safes
    const fSafes = Math.min(rooms.length - 1, Math.ceil((cfg.safes || 0) / Math.max(1, cfg.floors)));
    for (let i = 0; i < fSafes; i++) {
      const r = rooms[rooms.length - 1 - (i % Math.max(1, rooms.length - 1))];
      const p = free(r, true);
      if (!p) continue;
      occ.add(oc(p.x, p.y));
      safes.push({
        id: uid(),
        x: p.x + 0.5,
        y: p.y + 0.5,
        opened: false,
        reward: 240 + cfg.n * 35,
        floor: floorIdx,
      });
    }

    // Cycling Laser Tripwires with Disarm Keypad
    const fLasers = Math.min(rooms.length - 1, Math.ceil((cfg.lasers || 0) / Math.max(1, cfg.floors)));
    for (let i = 0; i < fLasers; i++) {
      const r = rooms[1 + (i % Math.max(1, rooms.length - 1))];
      const yRow = r.cy;
      lasers.push({
        id: uid(),
        x1: r.x + 0.12,
        y1: yRow + 0.5,
        x2: r.x + r.w - 0.12,
        y2: yRow + 0.5,
        period: 4.2 + R() * 1.4,
        phase: R() * 4,
        active: true,
        disarmed: false,
        floor: floorIdx,
      });
    }

    // CCTV Security Cameras
    const fCams = Math.min(rooms.length - 1, Math.ceil(cfg.cams / Math.max(1, cfg.floors)));
    for (let i = 0; i < fCams; i++) {
      const r = rooms[(i + 1) % rooms.length];
      cams.push({
        id: uid(),
        x: r.x + 0.45,
        y: r.y + 0.45,
        base: PI * 0.25,
        a: PI * 0.25,
        amp: 0.58 + R() * 0.16,
        sweep: 0.72 + R() * 0.55 + cfg.diff * 0.05,
        range: 5.2 + Math.min(1.5, cfg.diff * 0.28),
        spotted: 0,
        floor: floorIdx,
      });
    }

    // Alarm & Laser Control Panels
    const fAlarms = Math.min(rooms.length, Math.max(fLasers > 0 ? 1 : 0, Math.ceil(cfg.alarms / Math.max(1, cfg.floors))));
    for (let i = 0; i < fAlarms; i++) {
      const r = rooms[(i + 1) % rooms.length];
      const p = free(r, true);
      if (!p) continue;
      occ.add(oc(p.x, p.y));
      alarms.push({ id: uid(), x: p.x + 0.5, y: p.y + 0.5, on: false, disarmed: false, floor: floorIdx });
    }

    // Guard Dogs
    const fDogs = Math.ceil(cfg.dogs / Math.max(1, cfg.floors));
    for (let i = 0; i < fDogs && i < rooms.length - 1; i++) {
      const r = rooms[1 + (i % (rooms.length - 1))];
      dogs.push({
        x: r.x + 0.85,
        y: r.y + 0.85,
        facing: 1,
        alert: 0,
        patrol: [
          { x: r.x + 0.85, y: r.y + 0.85 },
          { x: r.x + r.w - 0.85, y: r.y + r.h - 0.85 },
        ],
        pi: 1,
        wait: 0.4,
        phase: R() * TAU,
        floor: floorIdx,
      });
    }

    // Startled Birds
    const fBirds = Math.max(floorIdx === 0 ? Math.min(1, cfg.birds) : 0, Math.ceil(cfg.birds / Math.max(1, cfg.floors)));
    for (let i = 0; i < fBirds; i++) {
      const r = rooms[i % rooms.length];
      const p = free(r, false) || { x: r.cx, y: r.cy };
      birds.push({ x: p.x + 0.5, y: p.y + 0.5, hx: p.x + 0.5, hy: p.y + 0.5, vx: 0, vy: 0, fly: 0, floor: floorIdx });
    }

    // Locked Doors + Keys
    const fLocks = Math.min(Math.ceil(cfg.lockDoors / Math.max(1, cfg.floors)), Math.max(0, Math.floor(doors.length * 0.5)));
    for (let i = 0; i < fLocks; i++) {
      const d = doors[i + 1] || doors[i];
      if (!d) continue;
      d.locked = true;
      d.keyId = i;
      const kr = rooms[Math.min(i, Math.max(0, rooms.length - 1))];
      const kp = free(kr, false) || { x: kr.cx, y: kr.cy };
      occ.add(oc(kp.x, kp.y));
      keys.push({ id: uid(), x: kp.x + 0.5, y: kp.y + 0.5, got: false, keyId: i, floor: floorIdx });
    }
    if (doors.length >= 4 && cfg.n >= 3) {
      const u = doors.find((d) => !d.locked);
      if (u) u.secret = true;
    }

    // Guard / Police / Resident NPCs
    const npcs = [];
    const fCops = Math.max(cfg.cops > 0 ? 1 : 0, Math.min(6, Math.ceil(cfg.cops / Math.max(1, cfg.floors))));
    const nTypes = ['police', 'guard', 'resident'];
    for (let i = 0; i < fCops; i++) {
      if (rooms.length < 2) break;
      const a = Math.min(rooms.length - 1, 1 + (i % (rooms.length - 1)));
      const b = (a + 1 + Math.floor(R() * (rooms.length - 1))) % rooms.length;
      const ra = rooms[a];
      const rb = rooms[b === a ? (a + 1) % rooms.length : b];
      const pts = bfs(g, { x: ra.cx, y: ra.cy }, { x: rb.cx, y: rb.cy });
      if (pts.length > 2) {
        const si = pts.length >> 1;
        const type = cfg.n === 2 ? 'resident' : nTypes[i % 3];
        npcs.push({
          type,
          pts,
          i: si,
          dir: i % 2 === 0 ? 1 : -1,
          x: pts[si].x,
          y: pts[si].y,
          a: 0,
          ta: 0,
          wait: R() * 0.9,
          yawnT: 4 + R() * 5,
          spd: Math.min(3.2, (type === 'resident' ? 1.32 : type === 'police' ? 1.56 : 1.48) + 0.11 * cfg.diff),
          state: 'patrol',
          susp: 0,
          blindT: 0,
          lastSee: null,
          investigate: null,
          searchT: 0,
          look: 0,
          phase: R() * TAU,
          speed01: 0,
          facing: 1,
          floor: floorIdx,
        });
      }
    }

    return {
      g, rooms, roomMap, doors, furniture, hides, loot, cams, alarms,
      dogs, birds, npcs, keys, switches, lamps, safes, lasers, puddles, creaks, floorIdx,
    };
  }

  function ensureReach(F, a, b) {
    const reach = flood(F.g, a);
    if (!reach[clamp(Math.floor(b.y), 0, H - 1) * W + clamp(Math.floor(b.x), 0, W - 1)]) {
      carveCorr(F.g, F.roomMap, Math.floor(a.x), Math.floor(a.y), Math.floor(b.x), Math.floor(b.y));
    }
  }

  function initAtmosphere(weather) {
    rainDrops = [];
    fireflies = [];
    dustMotes = [];
    clouds = [];
    if (weather === 'rain' || weather === 'storm') {
      const cnt = weather === 'storm' ? 130 : 75;
      for (let i = 0; i < cnt; i++) {
        rainDrops.push({ x: Math.random(), y: Math.random(), sp: 0.65 + Math.random() * 0.55, len: 12 + Math.random() * 14 });
      }
    }
    if (weather === 'fireflies') {
      for (let i = 0; i < 24; i++) {
        fireflies.push({ x: Math.random(), y: Math.random(), p: Math.random() * TAU, sp: 0.015 + Math.random() * 0.02 });
      }
    }
    for (let i = 0; i < 32; i++) {
      dustMotes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.25, vy: -0.12 - Math.random() * 0.14, p: Math.random() * TAU });
    }
    for (let i = 0; i < 6; i++) {
      clouds.push({ x: Math.random() * 1.4 - 0.2, y: Math.random() * 0.85, w: 0.18 + Math.random() * 0.16, sp: 0.008 + Math.random() * 0.012 });
    }
  }

  function genLevel(n) {
    const cfg = levelCfg(n);
    const floors = [];
    for (let f = 0; f < cfg.floors; f++) floors.push(genFloor(n, cfg, f));

    const f0 = floors[0];
    const fTop = floors[floors.length - 1];
    const start = { x: f0.rooms[0].cx + 0.5, y: f0.rooms[0].cy + 0.5, floor: 0 };
    const exit = { x: fTop.rooms[fTop.rooms.length - 1].cx + 0.5, y: fTop.rooms[fTop.rooms.length - 1].cy + 0.5, floor: floors.length - 1 };

    const stairs = [];
    const elevators = [];
    if (floors.length > 1) {
      for (let f = 0; f < floors.length; f++) {
        const fl = floors[f];
        const sr = fl.rooms[fl.rooms.length - 1];
        const sx = clamp(sr.x + sr.w - 1, 1, W - 2);
        const sy = clamp(sr.y + 1, 1, H - 2);
        fl.g[sy][sx] = 0;
        stairs.push({ x: sx + 0.5, y: sy + 0.5, floor: f, to: (f + 1) % floors.length });
        ensureReach(fl, { x: fl.rooms[0].cx + 0.5, y: fl.rooms[0].cy + 0.5 }, { x: sx + 0.5, y: sy + 0.5 });
      }
    }
    if (cfg.elevators > 0 && floors.length > 1) {
      for (let f = 0; f < floors.length; f++) {
        const fl = floors[f];
        const er = fl.rooms[Math.min(1, fl.rooms.length - 1)];
        const ex = clamp(er.x + 1, 1, W - 2);
        const ey = clamp(er.y + er.h - 1, 1, H - 2);
        fl.g[ey][ex] = 0;
        elevators.push({ x: ex + 0.5, y: ey + 0.5, floor: f, target: (f + 1) % floors.length });
        ensureReach(fl, { x: fl.rooms[0].cx + 0.5, y: fl.rooms[0].cy + 0.5 }, { x: ex + 0.5, y: ey + 0.5 });
      }
    }

    floors.forEach((fl, i) => {
      const anc = i === 0 ? start : stairs.find((s) => s.floor === i) || { x: fl.rooms[0].cx + 0.5, y: fl.rooms[0].cy + 0.5 };
      fl.loot.forEach((l) => ensureReach(fl, anc, l));
      fl.keys.forEach((k) => ensureReach(fl, anc, k));
      fl.safes.forEach((sf) => ensureReach(fl, anc, sf));
    });
    ensureReach(fTop, { x: fTop.rooms[0].cx + 0.5, y: fTop.rooms[0].cy + 0.5 }, exit);

    f0.furniture = f0.furniture.filter((fu) => Math.hypot(fu.x - start.x, fu.y - start.y) > 0.78);
    fTop.furniture = fTop.furniture.filter((fu) => Math.hypot(fu.x - exit.x, fu.y - exit.y) > 0.78);

    const allLoot = floors.flatMap((f) => f.loot);
    const need = Math.max(1, Math.min(allLoot.length, Math.ceil(allLoot.length * cfg.need)));
    const startCoins = 3 + (prefs.upgrades.coins || 0) * 2;
    const startSmoke = 1 + (prefs.upgrades.smoke || 0);
    const maxStamina = 100 + (prefs.upgrades.lungs || 0) * 22;

    initAtmosphere(cfg.weather);
    lightning = 0;

    return {
      n,
      cfg,
      floors,
      elevators,
      stairs,
      start,
      exit,
      exterior: buildExterior(n, cfg),
      pl: {
        x: start.x,
        y: start.y,
        floor: 0,
        dir: 0,
        facing: 1,
        sneaking: false,
        dashing: false,
        hiding: null,
        carrying: [],
        keys: [],
        cap: allLoot.length + 4,
        noise: 0,
        phase: 0,
        speed01: 0,
        stepT: 0,
        squash: 0,
        stamina: maxStamina,
        maxStamina,
        coins: startCoins,
        smokes: startSmoke,
      },
      t: 0,
      alert: 0,
      alarmActive: false,
      allLoot,
      caughtReason: 'vision',
      objective: { collected: 0, needed: need, value: 0, safeValue: 0, escapeReady: false },
      paused: false,
      night: prefs.dayNight ? n !== 1 && n % 4 !== 0 : true,
      hitstop: 0,
      shake: 0,
      flash: 0,
      flashCol: '#ef4444',
      wipe: 0,
      parts: [],
      floats: [],
      thrownCoins: [],
      smokes: [],
      rings: [],
      prompt: null,
      camX: start.x,
      camY: start.y,
      spotted: 0,
      safesOpened: 0,
      lightningTimer: 6 + Math.random() * 7,
    };
  }

  /* --------------------------------------------------------------------------
   *  MODULE E: STEALTH AI, GADGETS, HAZARDS, SAFE MINIGAME & SIMULATION
   * ------------------------------------------------------------------------ */
  function floorAt(fi) {
    if (!G || !G.floors.length) return null;
    return G.floors[clamp(fi == null ? G.pl.floor : fi, 0, G.floors.length - 1)];
  }

  function solid(F, x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return true;
    if (F.g[iy][ix] === 1) return true;
    for (let i = 0; i < F.doors.length; i++) {
      const d = F.doors[i];
      if (!d.open && d.x === ix && d.y === iy) return true;
    }
    return false;
  }

  function blocked(F, x, y, r) {
    const rr = r || 0.24;
    if (
      solid(F, x - rr, y - rr) ||
      solid(F, x + rr, y - rr) ||
      solid(F, x - rr, y + rr) ||
      solid(F, x + rr, y + rr)
    ) {
      return true;
    }
    for (let i = 0; i < F.furniture.length; i++) {
      const fu = F.furniture[i];
      if (fu.t === 'plant' || fu.t === 'lamp_stand') continue;
      const hw = fu.w * 0.41;
      const hh = fu.h * 0.41;
      if (Math.abs(x - fu.x) < hw + rr * 0.6 && Math.abs(y - fu.y) < hh + rr * 0.6) {
        return true;
      }
    }
    return false;
  }

  function roomAt(F, x, y) {
    const ix = clamp(Math.floor(x), 0, W - 1);
    const iy = clamp(Math.floor(y), 0, H - 1);
    const id = F.roomMap[iy][ix];
    if (id < 0) return null;
    return F.rooms.find((r) => r.id === id) || null;
  }

  function surfaceAt(F, x, y) {
    for (let i = 0; i < F.puddles.length; i++) {
      const p = F.puddles[i];
      if (Math.hypot(x - p.x, y - p.y) < p.r) return 'puddle';
    }
    const r = roomAt(F, x, y);
    if (!r) return 'wood';
    if (r.type === 'bath' || r.type === 'kitchen' || r.type === 'dining' || r.type === 'hall') return 'marble';
    if (r.type === 'vault') return 'vault';
    return 'wood';
  }

  function burst(x, y, col, count, spd, sz) {
    if (!G) return;
    const n = count || 8;
    const sp = spd || 2.1;
    const s = sz || 2.6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = (0.35 + Math.random() * 0.85) * sp;
      G.parts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 0.5,
        life: 0.38 + Math.random() * 0.36,
        maxLife: 0.74,
        sz: s * (0.65 + Math.random() * 0.7),
        col,
      });
    }
  }

  function ring(x, y, r, col) {
    if (!G) return;
    G.rings.push({ x, y, r: 0.14, max: r, col: col || '#fde68a', life: 0.75, maxLife: 0.75 });
  }

  function floater(x, y, text, col) {
    if (!G) return;
    G.floats.push({ x, y, vy: -1.15, text, col: col || '#fde68a', life: 1.05, maxLife: 1.05 });
  }

  function fmtTime(t) {
    const s = Math.max(0, Math.floor(t));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateGadgetBadges() {
    if (!G) return;
    if (coinCnt) coinCnt.textContent = String(G.pl.coins);
    if (smokeCnt) smokeCnt.textContent = String(G.pl.smokes);
    if (coinBtn) coinBtn.disabled = G.pl.coins <= 0 || !!G.pl.hiding;
    if (smokeBtn) smokeBtn.disabled = G.pl.smokes <= 0;
  }

  function emitNoise(F, x, y, radius, col, lure) {
    if (!G) return;
    G.pl.noise = Math.max(G.pl.noise, radius);
    ring(x, y, radius, col || 'rgba(147,197,253,0.85)');
    if (lure !== false) {
      for (let i = 0; i < F.npcs.length; i++) {
        const n = F.npcs[i];
        if (n.blindT > 0) continue;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < radius + 0.65 && n.state !== 'chase') {
          n.investigate = { x, y };
          n.state = 'search';
          n.searchT = Math.max(n.searchT, 3.2);
          n.susp = Math.min(0.92, n.susp + 0.25);
        }
      }
      for (let i = 0; i < F.dogs.length; i++) {
        const dg = F.dogs[i];
        if (Math.hypot(dg.x - x, dg.y - y) < radius + 0.5) {
          dg.alert = Math.min(1, dg.alert + 0.42);
        }
      }
    }
  }

  function throwCoin(F) {
    if (!G || G.pl.coins <= 0 || G.pl.hiding) return;
    G.pl.coins--;
    const a = G.pl.dir;
    const dist = 4.2;
    let tx = G.pl.x;
    let ty = G.pl.y;
    for (let s = 0.3; s <= dist; s += 0.25) {
      const nx = G.pl.x + Math.cos(a) * s;
      const ny = G.pl.y + Math.sin(a) * s;
      if (solid(F, nx, ny)) break;
      tx = nx;
      ty = ny;
    }
    G.thrownCoins.push({
      sx: G.pl.x,
      sy: G.pl.y,
      tx,
      ty,
      x: G.pl.x,
      y: G.pl.y,
      t: 0,
      dur: 0.44,
      floor: G.pl.floor,
      landed: false,
      stay: 4.5,
    });
    sfx.coinToss();
    floater(G.pl.x, G.pl.y - 0.5, 'TOSS!', '#fde047');
    prefs.coinsTossed = (prefs.coinsTossed || 0) + 1;
    savePrefs();
    if (prefs.coinsTossed >= 5) unlockAch('trickster');
    updateGadgetBadges();
  }

  function dropSmoke(F) {
    if (!G || G.pl.smokes <= 0) return;
    G.pl.smokes--;
    G.smokes.push({
      x: G.pl.x,
      y: G.pl.y,
      r: 0.4,
      maxR: 2.35,
      life: 4.2,
      maxLife: 4.2,
      floor: G.pl.floor,
    });
    sfx.smoke();
    burst(G.pl.x, G.pl.y, '#cbd5e1', 16, 2.2, 4.2);
    ring(G.pl.x, G.pl.y, 2.5, '#cbd5e1');
    floater(G.pl.x, G.pl.y - 0.6, 'SMOKE!', '#e2e8f0');
    // Blind nearby guards right away
    for (let i = 0; i < F.npcs.length; i++) {
      const n = F.npcs[i];
      if (Math.hypot(n.x - G.pl.x, n.y - G.pl.y) < 3.0) {
        n.blindT = 3.6;
        n.state = 'blind';
        n.susp = Math.max(0, n.susp - 0.35);
        floater(n.x, n.y - 0.7, 'BLIND!', '#94a3b8');
      }
    }
    prefs.smokesUsed = (prefs.smokesUsed || 0) + 1;
    savePrefs();
    if (prefs.smokesUsed >= 3) unlockAch('ninja_smoke');
    updateGadgetBadges();
  }

  /* ---------- Safe-Cracking 3-Tumbler Minigame ---------- */
  function openSafe(sf) {
    if (!G || sf.opened) return;
    const pickLv = prefs.upgrades.pick || 0;
    const zoneDeg = 46 + pickLv * 11;
    safeGame = {
      safe: sf,
      angle: 0,
      speed: 145 + Math.min(70, G.n * 3.5),
      dir: 1,
      stage: 0,
      target: 65 + Math.random() * 230,
      zone: zoneDeg,
      shake: 0,
    };
    state = 'safe';
    sfx.click();
    renderSafeOverlay();
  }

  function updateSafe(dt) {
    if (!safeGame) return;
    safeGame.angle = (safeGame.angle + safeGame.dir * safeGame.speed * dt + 360) % 360;
    if (safeGame.shake > 0) safeGame.shake = Math.max(0, safeGame.shake - dt * 4);
    const needle = $('#safeNeedle');
    if (needle) {
      needle.style.transform = `translate(-50%, -100%) rotate(${safeGame.angle}deg)`;
    }
  }

  function hitSafeDial() {
    if (!safeGame || !G) return;
    const d = Math.abs((((safeGame.angle - safeGame.target + 540) % 360) - 180));
    if (d <= safeGame.zone * 0.5) {
      safeGame.stage++;
      if (safeGame.stage >= 3) {
        closeSafe(true);
        return;
      }
      sfx.safeClunk();
      safeGame.dir *= -1;
      safeGame.speed += 28;
      safeGame.target = (safeGame.target + 115 + Math.random() * 130) % 360;
      renderSafeOverlay();
    } else {
      sfx.safeFail();
      safeGame.shake = 1;
      safeGame.dir *= -1;
      const F = floorAt();
      if (F) emitNoise(F, safeGame.safe.x, safeGame.safe.y, 3.8, '#f87171', true);
      showToast('CLINK! Guard heard the safe!');
      renderSafeOverlay();
    }
  }

  function closeSafe(won) {
    if (!safeGame) return;
    const sf = safeGame.safe;
    safeGame = null;
    state = 'play';
    ov.style.display = 'none';
    if (won && G) {
      sf.opened = true;
      G.safesOpened++;
      G.objective.safeValue += sf.reward;
      G.objective.value += sf.reward;
      sfx.safeOpen();
      burst(sf.x, sf.y, '#fbbf24', 18, 2.8, 3.4);
      ring(sf.x, sf.y, 1.9, '#fbbf24');
      floater(sf.x, sf.y - 0.55, '+$' + sf.reward + ' SAFE!', '#fde047');
      showToast('SAFE CRACKED! +$' + sf.reward);
      prefs.safesCracked = (prefs.safesCracked || 0) + 1;
      savePrefs();
      if (prefs.safesCracked >= 1) unlockAch('safe_cracker');
    } else {
      sfx.click();
    }
  }

  /* ---------- Context-Sensitive Interaction Prompt ---------- */
  function bestPrompt(F) {
    if (!G) return null;
    const pl = G.pl;
    if (pl.hiding) {
      return { type: 'unhide', obj: pl.hiding, label: 'EXIT HIDE', key: 'E', d: 0, x: pl.hiding.x, y: pl.hiding.y };
    }
    let best = null;
    const consider = (type, obj, label, d, x, y, locked) => {
      if (d > 1.28) return;
      if (!best || d < best.d) {
        best = { type, obj, label, key: 'E', d, x, y, locked: !!locked };
      }
    };

    // Exit door when heist target is satisfied
    if (G.objective.escapeReady && pl.floor === G.exit.floor) {
      consider('exit', G.exit, 'ESCAPE!', Math.hypot(pl.x - G.exit.x, pl.y - G.exit.y), G.exit.x, G.exit.y);
    }

    // Loot items
    for (let i = 0; i < F.loot.length; i++) {
      const l = F.loot[i];
      if (l.got) continue;
      consider('loot', l, 'STEAL ' + (l.label || 'LOOT').toUpperCase(), Math.hypot(pl.x - l.x, pl.y - l.y), l.x, l.y);
    }

    // Wall safes
    for (let i = 0; i < F.safes.length; i++) {
      const sf = F.safes[i];
      if (sf.opened) continue;
      consider('safe', sf, 'CRACK SAFE', Math.hypot(pl.x - sf.x, pl.y - sf.y), sf.x, sf.y);
    }

    // Keys
    for (let i = 0; i < F.keys.length; i++) {
      const k = F.keys[i];
      if (k.got) continue;
      consider('key', k, 'TAKE KEY', Math.hypot(pl.x - k.x, pl.y - k.y), k.x, k.y);
    }

    // Doors
    for (let i = 0; i < F.doors.length; i++) {
      const d = F.doors[i];
      const dx = d.x + 0.5;
      const dy = d.y + 0.5;
      const dist = Math.hypot(pl.x - dx, pl.y - dy);
      if (d.locked) {
        const hasKey = pl.keys.indexOf(d.keyId) >= 0;
        consider('door', d, hasKey ? 'UNLOCK' : 'LOCKED', dist, dx, dy, !hasKey);
      } else {
        consider('door', d, d.open ? 'CLOSE' : 'OPEN', dist, dx, dy);
      }
    }

    // Stairs
    for (let i = 0; i < G.stairs.length; i++) {
      const s = G.stairs[i];
      if (s.floor !== pl.floor) continue;
      consider('stairs', s, 'FLOOR ' + (s.to + 1), Math.hypot(pl.x - s.x, pl.y - s.y), s.x, s.y);
    }

    // Elevators
    for (let i = 0; i < G.elevators.length; i++) {
      const e = G.elevators[i];
      if (e.floor !== pl.floor) continue;
      consider('elev', e, 'ELEVATOR F' + (e.target + 1), Math.hypot(pl.x - e.x, pl.y - e.y), e.x, e.y);
    }

    // Reusable hiding spots
    for (let i = 0; i < F.hides.length; i++) {
      const h = F.hides[i];
      if (h.cooldown > 0) continue;
      consider('hide', h, 'HIDE', Math.hypot(pl.x - h.x, pl.y - h.y), h.x, h.y);
    }

    // Alarm & Laser panels
    for (let i = 0; i < F.alarms.length; i++) {
      const al = F.alarms[i];
      if (al.disarmed) continue;
      consider('alarm', al, 'DISARM PANEL', Math.hypot(pl.x - al.x, pl.y - al.y), al.x, al.y);
    }

    // Room light switches
    for (let i = 0; i < F.switches.length; i++) {
      const sw = F.switches[i];
      consider('sw', sw, sw.on ? 'LIGHTS OFF' : 'LIGHTS ON', Math.hypot(pl.x - sw.x, pl.y - sw.y), sw.x, sw.y);
    }

    return best;
  }

  function doInteract(F) {
    if (!G) return;
    const p = G.prompt || bestPrompt(F);
    if (!p) return;
    const pl = G.pl;

    if (p.type === 'unhide') {
      p.obj.cooldown = 0.65;
      pl.hiding = null;
      pl.squash = 0.25;
      sfx.hide(false);
      burst(pl.x, pl.y, '#94a3b8', 6, 1.3, 2.2);
      return;
    }

    if (p.type === 'exit') {
      win();
      return;
    }

    if (p.type === 'loot') {
      const l = p.obj;
      l.got = true;
      pl.carrying.push(l);
      G.objective.collected++;
      const pBonus = 1 + (prefs.upgrades.pockets || 0) * 0.15;
      const val = Math.round((l.v || 50) * pBonus);
      G.objective.value += val;
      G.objective.escapeReady = G.objective.collected >= G.objective.needed;
      pl.squash = 0.28;
      sfx.loot(l.tier);
      burst(l.x, l.y, l.c || '#fbbf24', 12, 2.4, 3);
      floater(l.x, l.y - 0.45, '+$' + val, '#fde047');
      if (G.objective.escapeReady && G.objective.collected === G.objective.needed) {
        showToast('TARGET MET! Head to the EXIT beacon!');
        ring(G.exit.x, G.exit.y, 2.6, '#34d399');
      }
      return;
    }

    if (p.type === 'safe') {
      openSafe(p.obj);
      return;
    }

    if (p.type === 'key') {
      const k = p.obj;
      k.got = true;
      pl.keys.push(k.keyId);
      sfx.key();
      burst(k.x, k.y, '#fde047', 10, 2.1, 2.8);
      floater(k.x, k.y - 0.45, 'KEY!', '#fde047');
      showToast('Picked up a door key!');
      return;
    }

    if (p.type === 'door') {
      const d = p.obj;
      if (d.locked) {
        const ki = pl.keys.indexOf(d.keyId);
        if (ki < 0) {
          sfx.locked();
          floater(d.x + 0.5, d.y + 0.1, 'NEED KEY', '#f87171');
          return;
        }
        d.locked = false;
        d.open = true;
        sfx.unlock();
        burst(d.x + 0.5, d.y + 0.5, '#fbbf24', 10, 1.8, 2.6);
        floater(d.x + 0.5, d.y + 0.1, 'UNLOCKED!', '#34d399');
      } else {
        d.open = !d.open;
        sfx.door(d.open);
        emitNoise(F, d.x + 0.5, d.y + 0.5, 2.4, 'rgba(148,163,184,0.55)', true);
      }
      return;
    }

    if (p.type === 'stairs') {
      pl.floor = p.obj.to;
      const dest = G.stairs.find((s) => s.floor === pl.floor) || G.floors[pl.floor].rooms[0];
      pl.x = dest.x != null ? dest.x : dest.cx + 0.5;
      pl.y = dest.y != null ? dest.y : dest.cy + 0.5;
      G.camX = pl.x;
      G.camY = pl.y;
      G.wipe = 1;
      sfx.stairs();
      showToast('Floor ' + (pl.floor + 1));
      return;
    }

    if (p.type === 'elev') {
      pl.floor = p.obj.target;
      const dest = G.elevators.find((e) => e.floor === pl.floor) || G.floors[pl.floor].rooms[0];
      pl.x = dest.x != null ? dest.x : dest.cx + 0.5;
      pl.y = dest.y != null ? dest.y : dest.cy + 0.5;
      G.camX = pl.x;
      G.camY = pl.y;
      G.wipe = 1;
      sfx.elev();
      showToast('Elevator → Floor ' + (pl.floor + 1));
      return;
    }

    if (p.type === 'hide') {
      pl.hiding = p.obj;
      pl.x = p.obj.x;
      pl.y = p.obj.y;
      pl.squash = 0.3;
      sfx.hide(true);
      burst(p.obj.x, p.obj.y, '#94a3b8', 7, 1.4, 2.4);
      floater(p.obj.x, p.obj.y - 0.5, 'HIDDEN', '#cbd5e1');
      return;
    }

    if (p.type === 'alarm') {
      const al = p.obj;
      al.disarmed = true;
      al.on = false;
      G.alarmActive = false;
      F.lasers.forEach((ls) => {
        ls.disarmed = true;
        ls.active = false;
      });
      sfx.disarm();
      burst(al.x, al.y, '#34d399', 14, 2.4, 3);
      floater(al.x, al.y - 0.5, 'LASERS OFF!', '#34d399');
      showToast('Security panel & lasers disarmed!');
      return;
    }

    if (p.type === 'sw') {
      const sw = p.obj;
      sw.on = !sw.on;
      const rm = F.rooms.find((r) => r.id === sw.roomId);
      if (rm) rm.lit = sw.on;
      sfx.sw(sw.on);
      floater(sw.x, sw.y - 0.45, sw.on ? 'LIGHTS ON' : 'DARKENED', sw.on ? '#fde047' : '#60a5fa');
      if (!sw.on) {
        prefs.lightsToggled = (prefs.lightsToggled || 0) + 1;
        savePrefs();
        if (prefs.lightsToggled >= 5) unlockAch('shadow_ninja');
      }
      return;
    }
  }

  /* ---------- Particles, Weather & Atmosphere Simulation ---------- */
  function updateFx(dt) {
    if (!G) return;
    if (G.wipe > 0) G.wipe = Math.max(0, G.wipe - dt * 2.4);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 24);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.8);

    for (let i = G.parts.length - 1; i >= 0; i--) {
      const p = G.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        G.parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }

    for (let i = G.rings.length - 1; i >= 0; i--) {
      const r = G.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        G.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.r = r.max * (0.12 + 0.88 * Math.pow(prog, 0.72));
    }

    for (let i = G.floats.length - 1; i >= 0; i--) {
      const fl = G.floats[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        G.floats.splice(i, 1);
        continue;
      }
      fl.y += fl.vy * dt;
      fl.vy *= 0.95;
    }

    // Thrown distraction coins
    const F = floorAt();
    for (let i = G.thrownCoins.length - 1; i >= 0; i--) {
      const c = G.thrownCoins[i];
      if (!c.landed) {
        c.t += dt;
        const u = Math.min(1, c.t / c.dur);
        c.x = c.sx + (c.tx - c.sx) * u;
        c.y = c.sy + (c.ty - c.sy) * u;
        if (u >= 1) {
          c.landed = true;
          sfx.coinBounce();
          burst(c.x, c.y, '#fde047', 6, 1.5, 2.2);
          if (F && c.floor === G.pl.floor) {
            emitNoise(F, c.x, c.y, 5.4, '#fde047', true);
          }
        }
      } else {
        c.stay -= dt;
        if (c.stay <= 0) G.thrownCoins.splice(i, 1);
      }
    }

    // Active smoke clouds
    for (let i = G.smokes.length - 1; i >= 0; i--) {
      const sm = G.smokes[i];
      sm.life -= dt;
      if (sm.life <= 0) {
        G.smokes.splice(i, 1);
        continue;
      }
      const p = 1 - sm.life / sm.maxLife;
      sm.r = sm.maxR * (p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.72) / 0.28) * 0.45);
    }
  }

  function updateAtmosphere(dt) {
    if (!G) return;
    clouds.forEach((c) => {
      c.x += c.sp * dt;
      if (c.x > 1.35) c.x = -0.38;
    });
    rainDrops.forEach((r) => {
      r.x -= dt * 0.18 * r.sp;
      r.y += dt * 0.85 * r.sp;
      if (r.y > 1.1) {
        r.y = -0.1;
        r.x = Math.random() * 1.3;
      }
      if (r.x < -0.15) r.x = 1.15;
    });
    fireflies.forEach((f) => {
      f.p += dt * 2.2;
      f.x += Math.sin(f.p * 0.7) * dt * 0.015;
      f.y += Math.cos(f.p * 0.55) * dt * 0.012;
    });
    dustMotes.forEach((m) => {
      m.p += dt * 1.4;
      m.x += (m.vx + Math.sin(m.p) * 0.1) * dt;
      m.y += m.vy * dt;
      if (m.y < 0) m.y = H;
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
    });
    if (lightning > 0) lightning = Math.max(0, lightning - dt * 2.8);
    if (prefs.weather && G.cfg.weather === 'storm' && state === 'play') {
      G.lightningTimer -= dt;
      if (G.lightningTimer <= 0) {
        G.lightningTimer = 7 + Math.random() * 9;
        lightning = 0.85;
        sfx.thunder();
      }
    }
  }

  function updateShowcase(dt) {
    if (!G) return;
    G.t += dt;
    const F = floorAt(0);
    if (!F) return;
    F.npcs.forEach((n) => {
      n.phase += dt * 5.2;
      const t = n.pts[n.i];
      if (!t) return;
      const dx = t.x - n.x;
      const dy = t.y - n.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.16) {
        n.i += n.dir;
        if (n.i >= n.pts.length || n.i < 0) {
          n.dir *= -1;
          n.i = clamp(n.i + n.dir * 2, 0, n.pts.length - 1);
        }
      } else {
        const sp = 0.95;
        n.x += (dx / d) * sp * dt;
        n.y += (dy / d) * sp * dt;
        n.ta = Math.atan2(dy, dx);
        n.a += angd(n.ta, n.a) * Math.min(1, dt * 6);
        n.facing = dx < -0.05 ? -1 : 1;
        n.speed01 = 0.7;
      }
    });
    F.cams.forEach((c) => {
      c.a = c.base + Math.sin(G.t * c.sweep) * c.amp;
    });
    F.lasers.forEach((ls) => {
      if (ls.disarmed) {
        ls.active = false;
        return;
      }
      const cyc = ((G.t + ls.phase) % ls.period) / ls.period;
      ls.active = cyc < 0.6;
    });
    F.loot.forEach((l) => (l.bob += dt * 2.8));
    updateAtmosphere(dt);
  }

  /* ---------- Main Gameplay Simulation Loop ---------- */
  function pointToSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function update(dt) {
    if (!G || state !== 'play' || G.paused) return;
    if (G.hitstop > 0) {
      G.hitstop -= dt;
      return;
    }

    const F = floorAt();
    if (!F) return;
    const pl = G.pl;
    G.t += dt;

    // Cooldowns on reusable hides & creaks
    for (let i = 0; i < F.hides.length; i++) {
      if (F.hides[i].cooldown > 0) F.hides[i].cooldown = Math.max(0, F.hides[i].cooldown - dt);
    }
    for (let i = 0; i < F.creaks.length; i++) {
      if (F.creaks[i].cd > 0) F.creaks[i].cd = Math.max(0, F.creaks[i].cd - dt);
    }

    // Loot bob animation
    for (let i = 0; i < F.loot.length; i++) F.loot[i].bob += dt * 3.1;

    // Queued gadgets & actions
    if (interactQueued) {
      interactQueued = false;
      doInteract(F);
    }
    if (coinQueued) {
      coinQueued = false;
      throwCoin(F);
    }
    if (smokeQueued) {
      smokeQueued = false;
      dropSmoke(F);
    }

    // Movement vector (WASD / Arrows / Touch Joystick)
    let mx = 0;
    let my = 0;
    if (keys.ArrowLeft || keys.KeyA) mx -= 1;
    if (keys.ArrowRight || keys.KeyD) mx += 1;
    if (keys.ArrowUp || keys.KeyW) my -= 1;
    if (keys.ArrowDown || keys.KeyS) my += 1;
    if (joy && joy.active) {
      mx += joy.dx;
      my += joy.dy;
    }
    const ml = Math.hypot(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }

    const sneakerLv = prefs.upgrades.sneakers || 0;
    const pocketLv = prefs.upgrades.pockets || 0;
    const carryDrag = Math.max(0.76, 1 - pl.carrying.length * Math.max(0.008, 0.024 - pocketLv * 0.004));
    const wantSneak = !!(keys.ShiftLeft || keys.ShiftRight || sneakHeld);
    const wantDash = !!(keys.KeyF || dashHeld) && !wantSneak && ml > 0.15 && !pl.hiding && pl.stamina > 8;

    pl.sneaking = wantSneak;
    pl.dashing = wantDash;
    if (pl.dashing) {
      pl.stamina = Math.max(0, pl.stamina - dt * 34);
    } else {
      pl.stamina = Math.min(pl.maxStamina, pl.stamina + dt * (ml > 0.1 ? 14 : 26));
    }

    let baseSpd = 3.65 + sneakerLv * 0.24;
    if (pl.sneaking) baseSpd = 2.08 + sneakerLv * 0.22;
    else if (pl.dashing) baseSpd = 5.45 + sneakerLv * 0.28;
    const spd = baseSpd * carryDrag;

    if (ml > 0.08 && !pl.hiding) {
      const nx = pl.x + mx * spd * dt;
      const ny = pl.y + my * spd * dt;
      if (!blocked(F, nx, pl.y, 0.23)) pl.x = nx;
      if (!blocked(F, pl.x, ny, 0.23)) pl.y = ny;
      pl.dir = Math.atan2(my, mx);
      if (mx < -0.1) pl.facing = -1;
      else if (mx > 0.1) pl.facing = 1;
      pl.speed01 = clamp(ml * (pl.dashing ? 1.35 : pl.sneaking ? 0.55 : 1), 0, 1.4);
      pl.phase += dt * (pl.dashing ? 18 : pl.sneaking ? 8 : 13);

      const surf = surfaceAt(F, pl.x, pl.y);
      pl.stepT -= dt;
      if (pl.stepT <= 0) {
        pl.stepT = pl.dashing ? 0.19 : pl.sneaking ? 0.42 : 0.28;
        sfx.step(surf, pl.sneaking);
        let nr = pl.dashing ? 3.8 : pl.sneaking ? 0.65 : 2.1;
        if (surf === 'puddle') nr *= 1.55;
        if (surf === 'marble' || surf === 'vault') nr *= 1.22;
        nr *= Math.max(0.58, 1 - sneakerLv * 0.11);
        pl.noise = Math.max(pl.noise, nr);
        if (!pl.sneaking && nr > 1.7) {
          ring(pl.x, pl.y, nr, surf === 'puddle' ? 'rgba(56,189,248,0.72)' : 'rgba(148,163,184,0.38)');
        }
      }

      // Creaky floorboard hazard
      if (!pl.sneaking) {
        for (let i = 0; i < F.creaks.length; i++) {
          const cr = F.creaks[i];
          if (cr.cd <= 0 && Math.hypot(pl.x - cr.x, pl.y - cr.y) < 0.45) {
            cr.cd = 3.2;
            sfx.creak();
            floater(cr.x, cr.y - 0.4, 'CREAK!', '#fbbf24');
            emitNoise(F, cr.x, cr.y, 4.6, '#fbbf24', true);
          }
        }
      }
    } else {
      pl.speed01 *= 0.78;
    }

    pl.noise = Math.max(0, pl.noise - dt * 3.4);
    pl.squash *= Math.pow(0.05, dt);

    // Smooth camera follow
    G.camX += (pl.x - G.camX) * Math.min(1, dt * 7);
    G.camY += (pl.y - G.camY) * Math.min(1, dt * 7);

    // Cycling Laser Tripwires
    let laserDanger = false;
    for (let i = 0; i < F.lasers.length; i++) {
      const ls = F.lasers[i];
      if (ls.disarmed) {
        ls.active = false;
        continue;
      }
      const cyc = ((G.t + ls.phase) % ls.period) / ls.period;
      ls.active = cyc < 0.58;
      if (ls.active) {
        const d = pointToSegDist(pl.x, pl.y, ls.x1, ls.y1, ls.x2, ls.y2);
        if (d < 1.3) laserDanger = true;
        if (!pl.hiding && d < 0.24) {
          sfx.laserZap();
          G.shake = 14;
          G.flash = 0.85;
          G.flashCol = '#ef4444';
          G.caughtReason = 'laser';
          lose();
          return;
        }
      }
    }
    if (laserDanger) sfx.laserTick(G.t);

    // Startled Birds
    for (let i = 0; i < F.birds.length; i++) {
      const b = F.birds[i];
      if (b.fly > 0) {
        b.fly -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.fly <= 0) {
          b.x = b.hx;
          b.y = b.hy;
          b.vx = 0;
          b.vy = 0;
        }
        continue;
      }
      if (!pl.hiding && !pl.sneaking && Math.hypot(pl.x - b.x, pl.y - b.y) < 2.2) {
        b.fly = 3.2;
        const a = Math.atan2(b.y - pl.y, b.x - pl.x);
        b.vx = Math.cos(a) * 3.8;
        b.vy = Math.sin(a) * 3.8;
        sfx.bird();
        floater(b.x, b.y - 0.5, 'SQUAWK!', '#fde047');
        emitNoise(F, b.x, b.y, 5.2, '#fde047', true);
      }
    }

    // Guard Dogs
    for (let i = 0; i < F.dogs.length; i++) {
      const dg = F.dogs[i];
      dg.phase += dt * 7;
      const tgt = dg.patrol[dg.pi];
      if (tgt) {
        const dx = tgt.x - dg.x;
        const dy = tgt.y - dg.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.16) {
          dg.pi = (dg.pi + 1) % dg.patrol.length;
        } else {
          const sp = dg.alert > 0.45 ? 1.85 : 1.05;
          dg.x += (dx / d) * sp * dt;
          dg.y += (dy / d) * sp * dt;
          dg.facing = dx < -0.05 ? -1 : 1;
        }
      }
      const dp = Math.hypot(pl.x - dg.x, pl.y - dg.y);
      const smokeBlock = isSmokeBlocking(dg.x, dg.y) || isSmokeBlocking(pl.x, pl.y);
      if (!pl.hiding && !smokeBlock && dp < (pl.sneaking ? 2.1 : 3.2) && los(F, dg.x, dg.y, pl.x, pl.y)) {
        dg.alert = Math.min(1, dg.alert + dt * 0.9);
        if (dg.alert >= 0.96) {
          dg.alert = 0.5;
          sfx.bark();
          floater(dg.x, dg.y - 0.5, 'WOOF!', '#f87171');
          emitNoise(F, dg.x, dg.y, 6.2, '#f87171', true);
          G.spotted++;
        }
      } else {
        dg.alert = Math.max(0, dg.alert - dt * 0.35);
      }
      if (!pl.hiding && dp < 0.5 && dg.alert > 0.72) {
        G.caughtReason = 'dog';
        lose();
        return;
      }
    }

    // CCTV Cameras
    for (let i = 0; i < F.cams.length; i++) {
      const c = F.cams[i];
      c.a = c.base + Math.sin(G.t * c.sweep) * c.amp;
      const d = Math.hypot(pl.x - c.x, pl.y - c.y);
      const inCone =
        !pl.hiding &&
        d < c.range &&
        Math.abs(angd(Math.atan2(pl.y - c.y, pl.x - c.x), c.a)) < 0.36 &&
        los(F, c.x, c.y, pl.x, pl.y);
      if (inCone) {
        c.spotted = Math.min(1, c.spotted + dt * 1.15);
        sfx.camBeep(G.t);
        if (c.spotted >= 1) {
          G.alarmActive = true;
          G.spotted++;
          floater(c.x, c.y - 0.4, 'CAMERA!', '#f87171');
          emitNoise(F, pl.x, pl.y, 7.5, '#ef4444', true);
          c.spotted = 0.35;
        }
      } else {
        c.spotted = Math.max(0, c.spotted - dt * 0.65);
      }
    }

    // Police / Guards / Residents AI
    let maxSusp = 0;
    for (let i = 0; i < F.npcs.length; i++) {
      const n = F.npcs[i];
      n.phase += dt * (n.state === 'chase' ? 12 : 6.2);

      // Blinding smoke state
      if (n.blindT > 0) {
        n.blindT -= dt;
        n.state = 'blind';
        n.a += Math.sin(G.t * 4 + i) * dt * 1.8;
        n.speed01 = 0.1;
        if (n.blindT <= 0) n.state = 'patrol';
        continue;
      }

      // Check sight to player
      const rm = roomAt(F, n.x, n.y);
      const darkRoom = rm && rm.lit === false;
      const sightRange = (n.type === 'resident' ? 4.4 : n.type === 'police' ? 5.6 : 5.2) * (darkRoom ? 0.62 : 1);
      const halfCone = n.type === 'resident' ? 0.42 : 0.48;
      const dp = Math.hypot(pl.x - n.x, pl.y - n.y);
      const angToP = Math.atan2(pl.y - n.y, pl.x - n.x);
      const sees =
        !pl.hiding &&
        dp < sightRange &&
        Math.abs(angd(angToP, n.a)) < halfCone &&
        los(F, n.x, n.y, pl.x, pl.y);

      const hears = !pl.hiding && pl.noise > 1.2 && dp < pl.noise + 0.55;

      if (sees) {
        const rate = (dp < 2.2 ? 2.4 : 1.15) * (darkRoom ? 0.72 : 1);
        const wasLow = n.susp < 0.75;
        n.susp = Math.min(1, n.susp + dt * rate);
        n.lastSee = { x: pl.x, y: pl.y };
        n.investigate = { x: pl.x, y: pl.y };
        if (n.susp >= 0.95) {
          if (n.state !== 'chase') {
            G.spotted++;
            sfx.sting();
            G.shake = 5;
            G.flash = 0.3;
            G.flashCol = '#ef4444';
            floater(n.x, n.y - 0.75, '!', '#ef4444');
          }
          n.state = 'chase';
        } else if (wasLow && n.susp >= 0.45) {
          n.state = 'search';
          n.searchT = 2.6;
        }
      } else {
        n.susp = Math.max(0, n.susp - dt * (n.state === 'chase' ? 0.16 : 0.35));
        if (hears && n.state !== 'chase') {
          n.investigate = { x: pl.x, y: pl.y };
          n.state = 'search';
          n.searchT = 2.9;
          n.susp = Math.min(0.85, n.susp + 0.25);
        }
      }

      if (n.susp > maxSusp) maxSusp = n.susp;

      // Movement by AI state
      let tx = n.x;
      let ty = n.y;
      let spdN = n.spd;

      if (n.state === 'chase' && n.lastSee) {
        tx = n.lastSee.x;
        ty = n.lastSee.y;
        spdN = n.spd * 1.48;
        if (Math.hypot(tx - n.x, ty - n.y) < 0.35 && !sees) {
          n.state = 'search';
          n.searchT = 3.2;
        }
      } else if (n.state === 'search') {
        n.searchT -= dt;
        if (n.investigate && Math.hypot(n.investigate.x - n.x, n.investigate.y - n.y) > 0.38) {
          tx = n.investigate.x;
          ty = n.investigate.y;
          spdN = n.spd * 1.12;
        } else {
          n.look += dt * 2.5;
          n.ta = n.a + Math.sin(n.look) * 0.9;
          n.speed01 = 0;
        }
        if (n.searchT <= 0) {
          n.state = 'patrol';
          n.investigate = null;
        }
      } else {
        // Patrol + resident yawn charm
        if (n.type === 'resident') {
          n.yawnT -= dt;
          if (n.yawnT <= 0) {
            n.yawnT = 6 + Math.random() * 5;
            if (dp < 7) sfx.yawn();
            floater(n.x, n.y - 0.72, 'Zzz', '#93c5fd');
          }
        }
        if (n.wait > 0) {
          n.wait -= dt;
          n.speed01 = 0;
        } else if (n.pts.length) {
          const wp = n.pts[n.i];
          tx = wp.x;
          ty = wp.y;
          if (Math.hypot(tx - n.x, ty - n.y) < 0.18) {
            n.wait = 0.45 + Math.random() * 0.6;
            n.i += n.dir;
            if (n.i >= n.pts.length || n.i < 0) {
              n.dir *= -1;
              n.i = clamp(n.i + n.dir * 2, 0, n.pts.length - 1);
            }
          }
        }
      }

      const dtx = tx - n.x;
      const dty = ty - n.y;
      const dlen = Math.hypot(dtx, dty);
      if (dlen > 0.12 && n.wait <= 0) {
        const vx = (dtx / dlen) * spdN * dt;
        const vy = (dty / dlen) * spdN * dt;
        if (!solid(F, n.x + vx, n.y)) n.x += vx;
        if (!solid(F, n.x, n.y + vy)) n.y += vy;
        n.ta = Math.atan2(dty, dtx);
        n.facing = dtx < -0.05 ? -1 : 1;
        n.speed01 = clamp(spdN / 2.2, 0, 1.3);
      }
      n.a += angd(n.ta, n.a) * Math.min(1, dt * 6.5);

      // Caught check
      if (!pl.hiding && dp < 0.48 && (n.state === 'chase' || n.susp > 0.85)) {
        G.caughtReason = n.type;
        lose();
        return;
      }
    }

    // Progressive Room Discovery (separate rooms reveal as you enter)
    const activeRm = roomAt(F, pl.x, pl.y);
    if (activeRm && !activeRm.visited) {
      activeRm.visited = true;
      const vNow = F.rooms.filter((r) => r.visited).length;
      sfx.key();
      floater(pl.x, pl.y - 0.65, activeRm.type.toUpperCase() + ' (' + vNow + '/' + F.rooms.length + ')', '#38bdf8');
      showToast('Entered ' + activeRm.type.toUpperCase() + ' · Room ' + vNow + '/' + F.rooms.length, 2000);
      ring(activeRm.cx + 0.5, activeRm.cy + 0.5, Math.max(activeRm.w, activeRm.h) * 0.65, 'rgba(56,189,248,0.6)');
    }
    let visitedCount = 0;
    for (let i = 0; i < F.rooms.length; i++) {
      const r = F.rooms[i];
      if (r.visited) visitedCount++;
      const nearDoor = !r.visited && Math.hypot(pl.x - (r.cx + 0.5), pl.y - (r.cy + 0.5)) < Math.max(r.w, r.h) * 0.65 + 1.4;
      const targetRev = r.visited ? 1 : nearDoor ? 0.35 : 0;
      r.reveal += (targetRev - r.reveal) * Math.min(1, dt * 5.2);
    }

    // Dynamic audio & global alert level
    G.alert = G.alarmActive ? Math.max(maxSusp, 0.72) : maxSusp;
    if (G.alarmActive) sfx.alarm(G.t);
    if (G.alert > 0.45) sfx.heartbeat(G.t, G.alert > 0.82);

    // Update prompt & FX
    G.prompt = bestPrompt(F);
    updateFx(dt);
    updateAtmosphere(dt);

    // Sync HUD + Room Progress Chip
    if (roomChip) {
      const rName = activeRm ? activeRm.type.toUpperCase() : 'HALLWAY';
      roomChip.textContent = rName + ' · STEP ' + visitedCount + '/' + F.rooms.length;
    }
    if (hLv) hLv.innerHTML = 'LVL <b>' + G.n + '</b> · <em>F' + (pl.floor + 1) + '/' + G.floors.length + '</em> · RM ' + visitedCount + '/' + F.rooms.length;
    if (hTime) hTime.textContent = fmtTime(G.t);
    if (hInfo) {
      const keyTag = pl.keys.length ? ' · <span class="key">🔑 ' + pl.keys.length + '</span>' : '';
      const lootTag = '<span class="loot">LOOT ' + G.objective.collected + '/' + G.objective.needed + '</span>';
      const safeTag = G.objective.safeValue > 0 ? ' · <span class="loot">+$' + G.objective.safeValue + '</span>' : '';
      const escTag = G.objective.escapeReady ? ' · <span class="ok">EXIT OPEN!</span>' : '';
      hInfo.innerHTML = lootTag + safeTag + keyTag + escTag;
    }
    if (ab) ab.style.width = Math.round(G.alert * 100) + '%';
    if (atxt) {
      atxt.textContent = G.alarmActive ? 'ALARM!' : G.alert > 0.7 ? 'SPOTTED!' : G.alert > 0.3 ? 'SUSPICIOUS' : 'CALM';
      atxt.style.color = G.alert > 0.7 || G.alarmActive ? '#f87171' : G.alert > 0.3 ? '#fbbf24' : '#94a3b8';
    }
    if (stBar) {
      stBar.style.width = Math.round((pl.stamina / pl.maxStamina) * 100) + '%';
    }
    if (actBtn) {
      actBtn.classList.toggle('hot', !!G.prompt);
      const sm = actBtn.querySelector('small');
      if (sm) sm.textContent = G.prompt ? G.prompt.label.slice(0, 8) : 'ACT';
    }
    updateGadgetBadges();
  }

  /* --------------------------------------------------------------------------
   *  MODULE F: FULL 2.5D BUILDING SIDES & ARCHITECTURAL DIORAMA RENDERER
   * ------------------------------------------------------------------------ */
  let viewW = 800;
  let viewH = 600;

  function fit() {
    const rawW = window.innerWidth || 800;
    const rawH = window.innerHeight || 600;
    if (rotateMode) {
      viewW = Math.max(320, Math.floor(rawH));
      viewH = Math.max(240, Math.floor(rawW));
    } else {
      const r = cv.parentElement ? cv.parentElement.getBoundingClientRect() : { width: rawW, height: rawH };
      viewW = Math.max(320, Math.floor(r.width || rawW));
      viewH = Math.max(240, Math.floor(r.height || rawH));
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.floor(viewW * dpr);
    cv.height = Math.floor(viewH * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Wide showcase zoom showing all 4 exterior building sides + front street/van
    const padX = W + 4.8;
    const padY = H + 5.6;
    wideTs = Math.max(16, Math.min(viewW / padX, viewH / padY));
    // Fullscreen zoomed room-by-room tile scale (shows ~11-14 tiles wide edge-to-edge)
    roomTs = Math.max(wideTs * 1.65, Math.min(viewW / 12.8, viewH / 8.2));
    if (!curZoomTs || curZoomTs < 10) curZoomTs = wideTs;
    ts = state === 'menu' || camMode === 'wide' ? wideTs : roomTs;
    ox = (viewW - W * ts) * 0.5;
    oy = (viewH - H * ts) * 0.44;
    lc.width = Math.max(2, Math.floor(viewW * 0.5));
    lc.height = Math.max(2, Math.floor(viewH * 0.5));
    if (rotBanner) {
      const isPortrait = rawH > rawW && rawW < 760 && !rotateMode;
      rotBanner.classList.toggle('show', isPortrait);
    }
  }

  function updateCameraTransform() {
    if (!G) return;
    const useWide = state === 'menu' || camMode === 'wide';
    const targetTs = useWide ? wideTs : roomTs;
    curZoomTs += (targetTs - curZoomTs) * 0.14;
    ts = curZoomTs;
    if (useWide) {
      ox = (viewW - W * ts) * 0.5;
      oy = (viewH - H * ts) * 0.44;
    } else {
      const desiredOx = viewW * 0.5 - G.camX * ts;
      const desiredOy = viewH * 0.5 - G.camY * ts;
      // Softly clamp so exterior building sides stay nicely framed at edges
      const margin = ts * 2.2;
      const minOx = viewW - W * ts - margin;
      const maxOx = margin;
      const minOy = viewH - H * ts - margin * 1.25;
      const maxOy = margin * 0.9;
      ox = minOx <= maxOx ? clamp(desiredOx, minOx, maxOx) : (viewW - W * ts) * 0.5;
      oy = minOy <= maxOy ? clamp(desiredOy, minOy, maxOy) : (viewH - H * ts) * 0.5;
    }
  }

  function drawRoomFog(F, t) {
    if (state === 'menu' || !G) return;
    for (let i = 0; i < F.rooms.length; i++) {
      const r = F.rooms[i];
      if (r.reveal >= 0.98) continue;
      const alpha = (1 - r.reveal) * 0.91;
      const rx = ox + r.x * ts;
      const ry = oy + r.y * ts;
      const rw = r.w * ts;
      const rh = r.h * ts;
      cx.save();
      cx.fillStyle = `rgba(6, 11, 24, ${alpha})`;
      cx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
      cx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.35})`;
      cx.lineWidth = 1.5;
      cx.setLineDash([6, 6]);
      cx.strokeRect(rx + 3, ry + 3, Math.max(4, rw - 6), Math.max(4, rh - 6));
      cx.setLineDash([]);
      // Subtle pulsing "?" icon hinting unexplored separate room
      if (alpha > 0.35) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 2.5 + i);
        cx.fillStyle = `rgba(186, 230, 253, ${alpha * 0.72 * pulse})`;
        cx.font = '900 ' + Math.max(14, Math.floor(ts * 0.55)) + 'px Inter,sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText('?', rx + rw * 0.5, ry + rh * 0.45);
        cx.font = '800 ' + Math.max(8, Math.floor(ts * 0.19)) + 'px Inter,sans-serif';
        cx.fillStyle = `rgba(148, 163, 184, ${alpha * 0.7})`;
        cx.fillText(r.type.toUpperCase(), rx + rw * 0.5, ry + rh * 0.66);
      }
      cx.restore();
    }
  }

  function themePal(theme) {
    if (theme === 'mansion') {
      return {
        wallCap: '#1f293d',
        extFront: '#e7decb',
        extSide: '#cfc3ab',
        extTrim: '#a89a7e',
        roof: '#3a4a68',
        roofHi: '#51658a',
        awning: '#7f1d1d',
        awning2: '#b91c1c',
        lawn: '#1c3b2f',
        lawn2: '#234a3b',
        brick: 'rgba(92,76,54,0.22)',
      };
    }
    if (theme === 'bank') {
      return {
        wallCap: '#182235',
        extFront: '#c8d1dc',
        extSide: '#a5b2c2',
        extTrim: '#78889c',
        roof: '#27344a',
        roofHi: '#3c4e6c',
        awning: '#1e3a5f',
        awning2: '#2d5385',
        lawn: '#1d3230',
        lawn2: '#243c39',
        brick: 'rgba(51,65,85,0.25)',
      };
    }
    if (theme === 'vault') {
      return {
        wallCap: '#111827',
        extFront: '#64748b',
        extSide: '#475569',
        extTrim: '#334155',
        roof: '#1f2937',
        roofHi: '#374151',
        awning: '#b45309',
        awning2: '#f59e0b',
        lawn: '#16202b',
        lawn2: '#1b2835',
        brick: 'rgba(15,23,42,0.38)',
      };
    }
    // Cozy suburban house
    return {
      wallCap: '#1d283f',
      extFront: '#c98863',
      extSide: '#a86c4c',
      extTrim: '#7d4d35',
      roof: '#42374f',
      roofHi: '#5c4d6e',
      awning: '#92400e',
      awning2: '#d97706',
      lawn: '#1b3d2b',
      lawn2: '#214933',
      brick: 'rgba(67,20,7,0.22)',
    };
  }

  function roomPal(type, lit) {
    const dim = lit === false ? 0.72 : 1;
    let c1 = '#8f7255';
    let c2 = '#7c6248';
    let rug = null;
    if (type === 'kitchen') {
      c1 = '#cfd6e0';
      c2 = '#aeb8c7';
    } else if (type === 'bath') {
      c1 = '#b5d4e2';
      c2 = '#99bfd1';
    } else if (type === 'dining') {
      c1 = '#9c7856';
      c2 = '#866647';
      rug = '#7f1d1d';
    } else if (type === 'living') {
      c1 = '#a47d59';
      c2 = '#8f6c4c';
      rug = '#1e3a5f';
    } else if (type === 'bedroom') {
      c1 = '#9a7a62';
      c2 = '#866852';
      rug = '#5b21b6';
    } else if (type === 'vault') {
      c1 = '#475569';
      c2 = '#394657';
      rug = '#92400e';
    } else if (type === 'storage') {
      c1 = '#6f6559';
      c2 = '#5e554b';
    } else if (type === 'hall') {
      c1 = '#b8afa0';
      c2 = '#a29889';
    } else if (type === 'balcony') {
      c1 = '#7f8c9b';
      c2 = '#6d7a89';
    }
    return { c1, c2, rug, dim };
  }

  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawExteriorGround(pal, ext, t) {
    const bx = ox;
    const by = oy;
    const bw = W * ts;
    const bh = H * ts;

    // Deep night backdrop / manicured outer estate grass
    const bgGrad = cx.createLinearGradient(0, 0, 0, viewH);
    bgGrad.addColorStop(0, '#070c17');
    bgGrad.addColorStop(0.55, '#0b1422');
    bgGrad.addColorStop(1, '#0d1524');
    cx.fillStyle = bgGrad;
    cx.fillRect(0, 0, viewW, viewH);

    // Outer lawn yard surrounding all 4 sides of building
    const marginX = ts * 2.55;
    const marginTop = ts * 2.1;
    const yardH = bh + marginTop + ts * 1.15;
    cx.fillStyle = pal.lawn;
    rrect(cx, bx - marginX, by - marginTop, bw + marginX * 2, yardH, ts * 0.6);
    cx.fill();

    // Subtle mowing stripes across lawn
    cx.save();
    rrect(cx, bx - marginX, by - marginTop, bw + marginX * 2, yardH, ts * 0.6);
    cx.clip();
    cx.fillStyle = pal.lawn2;
    for (let sx = bx - marginX; sx < bx + bw + marginX; sx += ts * 1.55) {
      cx.fillRect(sx, by - marginTop, ts * 0.78, yardH);
    }
    cx.restore();

    // Stone walkway path on left/right sides around the building
    cx.fillStyle = 'rgba(148,163,184,0.16)';
    cx.fillRect(bx - ts * 0.85, by - ts * 0.55, bw + ts * 1.7, bh + ts * 1.2);

    // Backyard fence along north, west, and east property lines
    cx.strokeStyle = '#3f2e21';
    cx.lineWidth = Math.max(2, ts * 0.13);
    cx.strokeRect(bx - marginX + ts * 0.12, by - marginTop + ts * 0.12, bw + marginX * 2 - ts * 0.24, yardH - ts * 0.2);
    // Fence posts
    cx.fillStyle = '#5c422f';
    for (let px = bx - marginX + ts * 0.12; px <= bx + bw + marginX - ts * 0.12; px += ts * 1.6) {
      cx.fillRect(px - ts * 0.09, by - marginTop + ts * 0.04, ts * 0.18, ts * 0.18);
    }

    // Mansion sparkling swimming pool on east side yard
    if (ext && ext.hasPool) {
      const px = bx + bw + ts * 0.78;
      const py = by + ts * 3.8;
      const pw = ts * 1.45;
      const ph = ts * 6.8;
      cx.fillStyle = '#d6d3cb';
      rrect(cx, px - ts * 0.18, py - ts * 0.18, pw + ts * 0.36, ph + ts * 0.36, ts * 0.22);
      cx.fill();
      const poolG = cx.createLinearGradient(px, py, px + pw, py + ph);
      poolG.addColorStop(0, '#0284c7');
      poolG.addColorStop(0.5, '#0ea5e9');
      poolG.addColorStop(1, '#0369a1');
      cx.fillStyle = poolG;
      rrect(cx, px, py, pw, ph, ts * 0.14);
      cx.fill();
      // Animated pool water caustics
      cx.strokeStyle = 'rgba(224,242,254,0.42)';
      cx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const wy = py + ((i * 1.15 + t * 0.4) % 6.2) * ts + ts * 0.3;
        cx.beginPath();
        cx.moveTo(px + ts * 0.18, wy);
        cx.quadraticCurveTo(px + pw * 0.5, wy + Math.sin(t * 2.5 + i) * ts * 0.15, px + pw - ts * 0.18, wy);
        cx.stroke();
      }
      // Chrome pool ladder
      cx.strokeStyle = '#e2e8f0';
      cx.lineWidth = 2;
      cx.strokeRect(px + pw * 0.3, py - ts * 0.08, ts * 0.22, ts * 0.32);
    }

    // Front concrete sidewalk & curb
    const walkY = by + bh + ts * 0.92;
    cx.fillStyle = '#64748b';
    cx.fillRect(0, walkY, viewW, ts * 0.72);
    cx.strokeStyle = 'rgba(15,23,42,0.38)';
    cx.lineWidth = 1;
    for (let sx = 0; sx < viewW; sx += ts * 1.4) {
      cx.beginPath();
      cx.moveTo(sx, walkY);
      cx.lineTo(sx, walkY + ts * 0.72);
      cx.stroke();
    }
    // Curb lip
    cx.fillStyle = '#94a3b8';
    cx.fillRect(0, walkY + ts * 0.72, viewW, ts * 0.13);

    // Front asphalt street
    const roadY = walkY + ts * 0.85;
    cx.fillStyle = '#141923';
    cx.fillRect(0, roadY, viewW, viewH - roadY);
    // Dashed yellow center lane markings
    cx.fillStyle = 'rgba(251,191,36,0.52)';
    const dashY = roadY + ts * 0.98;
    for (let dx = -ts; dx < viewW + ts; dx += ts * 2.2) {
      cx.fillRect(dx, dashY, ts * 1.05, Math.max(2, ts * 0.09));
    }

    // Drifting moonlight cloud shadows
    if (prefs.weather) {
      cx.fillStyle = 'rgba(3,7,18,0.22)';
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        cx.beginPath();
        cx.ellipse(c.x * viewW, c.y * viewH, c.w * viewW * 0.5, c.w * viewH * 0.2, 0, 0, TAU);
        cx.fill();
      }
    }
  }

  function drawBuildingSides(pal, ext, t) {
    const bx = ox;
    const by = oy;
    const bw = W * ts;
    const bh = H * ts;
    const sideW = ts * 0.62;
    const frontH = ts * 0.82;
    const roofH = ts * 0.48;

    // Grounded architectural drop shadow around entire building footprint
    cx.fillStyle = 'rgba(2, 6, 16, 0.62)';
    rrect(cx, bx - sideW + ts * 0.3, by - roofH + ts * 0.38, bw + sideW * 2 + ts * 0.32, bh + frontH + roofH + ts * 0.15, ts * 0.25);
    cx.fill();

    // -------- REAR (NORTH) ROOF EAVES & CHIMNEYS --------
    const roofGrad = cx.createLinearGradient(0, by - roofH, 0, by + ts * 0.12);
    roofGrad.addColorStop(0, pal.roofHi);
    roofGrad.addColorStop(1, pal.roof);
    cx.fillStyle = roofGrad;
    cx.fillRect(bx - sideW * 0.55, by - roofH, bw + sideW * 1.1, roofH + ts * 0.1);
    cx.strokeStyle = '#0a0f1c';
    cx.lineWidth = Math.max(1.5, ts * 0.06);
    cx.strokeRect(bx - sideW * 0.55, by - roofH, bw + sideW * 1.1, roofH + ts * 0.1);

    // Roof shingle ridges along north eaves
    cx.strokeStyle = 'rgba(255,255,255,0.08)';
    cx.lineWidth = 1;
    for (let rx = bx; rx < bx + bw; rx += ts * 0.8) {
      cx.beginPath();
      cx.moveTo(rx, by - roofH);
      cx.lineTo(rx, by);
      cx.stroke();
    }
    // Brick chimney & rooftop HVAC ducts
    cx.fillStyle = '#5b3428';
    cx.fillRect(bx + ts * 2.8, by - roofH - ts * 0.22, ts * 1.15, ts * 0.55);
    cx.fillStyle = '#784839';
    cx.fillRect(bx + ts * 2.7, by - roofH - ts * 0.26, ts * 1.35, ts * 0.14);
    // Metal rooftop vents
    cx.fillStyle = '#475569';
    cx.fillRect(bx + bw - ts * 5.2, by - roofH - ts * 0.12, ts * 1.8, ts * 0.44);
    cx.fillStyle = '#94a3b8';
    cx.fillRect(bx + bw - ts * 5.0, by - roofH - ts * 0.04, ts * 1.4, ts * 0.1);

    // -------- LEFT (WEST) & RIGHT (EAST) FULL EXTERIOR BUILDING SIDES --------
    // Left wall slab
    cx.fillStyle = pal.extSide;
    cx.fillRect(bx - sideW, by - ts * 0.12, sideW, bh + frontH + ts * 0.12);
    cx.strokeStyle = '#0b1020';
    cx.lineWidth = Math.max(1.5, ts * 0.06);
    cx.strokeRect(bx - sideW, by - ts * 0.12, sideW, bh + frontH + ts * 0.12);

    // Right wall slab
    cx.fillStyle = pal.extSide;
    cx.fillRect(bx + bw, by - ts * 0.12, sideW, bh + frontH + ts * 0.12);
    cx.strokeRect(bx + bw, by - ts * 0.12, sideW, bh + frontH + ts * 0.12);

    // Exterior brick / siding horizontal courses along both sides
    cx.strokeStyle = pal.brick;
    cx.lineWidth = 1;
    for (let sy = by + ts * 0.35; sy < by + bh + frontH; sy += ts * 0.38) {
      cx.beginPath();
      cx.moveTo(bx - sideW, sy);
      cx.lineTo(bx, sy);
      cx.moveTo(bx + bw, sy);
      cx.lineTo(bx + bw + sideW, sy);
      cx.stroke();
    }

    // Side shuttered glowing windows
    for (let wy = 2.4; wy < H - 1.8; wy += 4.2) {
      const ly = by + wy * ts;
      // Left side window
      cx.fillStyle = '#1e293b';
      cx.fillRect(bx - sideW * 0.78, ly, sideW * 0.44, ts * 1.55);
      cx.fillStyle = '#fde68a';
      cx.globalAlpha = 0.52 + 0.1 * Math.sin(t * 1.5 + wy);
      cx.fillRect(bx - sideW * 0.7, ly + ts * 0.12, sideW * 0.28, ts * 1.3);
      cx.globalAlpha = 1;
      // Right side window
      cx.fillStyle = '#1e293b';
      cx.fillRect(bx + bw + sideW * 0.34, ly, sideW * 0.44, ts * 1.55);
      cx.fillStyle = '#fde68a';
      cx.globalAlpha = 0.48 + 0.1 * Math.cos(t * 1.4 + wy);
      cx.fillRect(bx + bw + sideW * 0.42, ly + ts * 0.12, sideW * 0.28, ts * 1.3);
      cx.globalAlpha = 1;
    }

    // Drainage pipes & AC condenser units mounted on exterior sides
    if (ext) {
      ext.pipes.forEach((p) => {
        const px = p.side === 'left' ? bx - sideW * 0.16 : bx + bw + sideW * 0.08;
        const py = by + p.y * ts;
        cx.fillStyle = '#64748b';
        cx.fillRect(px, py - ts * 0.6, ts * 0.11, ts * 2.2);
        cx.fillStyle = '#94a3b8';
        cx.fillRect(px - ts * 0.03, py, ts * 0.17, ts * 0.08);
        cx.fillRect(px - ts * 0.03, py + ts * 1.1, ts * 0.17, ts * 0.08);
      });

      ext.acUnits.forEach((ac, i) => {
        const ax = ac.side === 'left' ? bx - sideW - ts * 0.16 : bx + bw + sideW * 0.16;
        const ay = by + ac.y * ts;
        cx.fillStyle = '#cbd5e1';
        rrect(cx, ax, ay, ts * 0.56, ts * 0.72, ts * 0.08);
        cx.fill();
        cx.strokeStyle = '#334155';
        cx.lineWidth = 1.2;
        cx.stroke();
        // Spinning fan grille inside AC unit
        const fcx = ax + ts * 0.28;
        const fcy = ay + ts * 0.36;
        cx.fillStyle = '#1e293b';
        cx.beginPath();
        cx.arc(fcx, fcy, ts * 0.2, 0, TAU);
        cx.fill();
        cx.strokeStyle = '#94a3b8';
        cx.lineWidth = 1.4;
        const ang = t * 6.5 + i;
        for (let b = 0; b < 3; b++) {
          const a = ang + (b * TAU) / 3;
          cx.beginPath();
          cx.moveTo(fcx, fcy);
          cx.lineTo(fcx + Math.cos(a) * ts * 0.17, fcy + Math.sin(a) * ts * 0.17);
          cx.stroke();
        }
      });
    }

    // -------- FRONT (SOUTH) ARCHITECTURAL FACADE & ENTRANCE --------
    const fy = by + bh;
    const fGrad = cx.createLinearGradient(0, fy, 0, fy + frontH);
    fGrad.addColorStop(0, pal.extFront);
    fGrad.addColorStop(1, pal.extTrim);
    cx.fillStyle = fGrad;
    cx.fillRect(bx, fy, bw, frontH);
    cx.strokeStyle = '#0b1020';
    cx.lineWidth = Math.max(1.5, ts * 0.06);
    cx.strokeRect(bx, fy, bw, frontH);

    // Caution hazard stripe for bank vault levels
    if (ext && ext.hasCaution) {
      cx.save();
      cx.beginPath();
      cx.rect(bx, fy + frontH - ts * 0.18, bw, ts * 0.18);
      cx.clip();
      cx.fillStyle = '#f59e0b';
      cx.fillRect(bx, fy + frontH - ts * 0.18, bw, ts * 0.18);
      cx.fillStyle = '#111827';
      for (let hx = bx - ts; hx < bx + bw + ts; hx += ts * 0.45) {
        cx.beginPath();
        cx.moveTo(hx, fy + frontH);
        cx.lineTo(hx + ts * 0.22, fy + frontH - ts * 0.18);
        cx.lineTo(hx + ts * 0.4, fy + frontH - ts * 0.18);
        cx.lineTo(hx + ts * 0.18, fy + frontH);
        cx.closePath();
        cx.fill();
      }
      cx.restore();
    }

    // Front glowing facade windows with flowerboxes
    for (let wx = 1.8; wx < W - 2; wx += 3.6) {
      if (Math.abs(wx + 0.8 - W * 0.5) < 2.9) continue; // Keep space for grand front door
      const x = bx + wx * ts;
      const y = fy + ts * 0.14;
      cx.fillStyle = '#1e293b';
      cx.fillRect(x, y, ts * 1.55, ts * 0.46);
      cx.fillStyle = '#fde68a';
      cx.globalAlpha = 0.62;
      cx.fillRect(x + ts * 0.08, y + ts * 0.06, ts * 1.39, ts * 0.34);
      cx.globalAlpha = 1;
      // Window pane divider
      cx.strokeStyle = '#334155';
      cx.lineWidth = 1.5;
      cx.beginPath();
      cx.moveTo(x + ts * 0.77, y);
      cx.lineTo(x + ts * 0.77, y + ts * 0.46);
      cx.stroke();
      // Flowerbox under cozy windows
      cx.fillStyle = '#5b3428';
      cx.fillRect(x - ts * 0.06, y + ts * 0.46, ts * 1.67, ts * 0.12);
      cx.fillStyle = '#22c55e';
      cx.fillRect(x, y + ts * 0.42, ts * 1.55, ts * 0.06);
    }

    // Grand Front Entry Porch, Canopy Awning, Steps & Double Doors
    const midX = bx + bw * 0.5;
    const doorW = ts * 2.5;
    // Stone entry steps spilling onto sidewalk
    cx.fillStyle = '#94a3b8';
    cx.fillRect(midX - doorW * 0.78, fy + frontH - ts * 0.05, doorW * 1.56, ts * 0.28);
    cx.fillStyle = '#cbd5e1';
    cx.fillRect(midX - doorW * 0.66, fy + frontH - ts * 0.08, doorW * 1.32, ts * 0.14);
    // Double entry door frame
    cx.fillStyle = '#3b2416';
    cx.fillRect(midX - doorW * 0.42, fy + ts * 0.14, doorW * 0.84, frontH - ts * 0.16);
    cx.strokeStyle = '#fbbf24';
    cx.lineWidth = 1.4;
    cx.beginPath();
    cx.moveTo(midX, fy + ts * 0.14);
    cx.lineTo(midX, fy + frontH);
    cx.stroke();
    // Brass doorknobs
    cx.fillStyle = '#fbbf24';
    cx.beginPath();
    cx.arc(midX - ts * 0.14, fy + frontH * 0.58, ts * 0.065, 0, TAU);
    cx.arc(midX + ts * 0.14, fy + frontH * 0.58, ts * 0.065, 0, TAU);
    cx.fill();

    // Classical columns for bank/mansion
    if (ext && ext.hasColumns) {
      [-doorW * 0.58, doorW * 0.46].forEach((off) => {
        cx.fillStyle = '#f1f5f9';
        cx.fillRect(midX + off, fy + ts * 0.02, ts * 0.26, frontH);
        cx.fillStyle = '#cbd5e1';
        cx.fillRect(midX + off - ts * 0.06, fy, ts * 0.38, ts * 0.12);
        cx.fillRect(midX + off - ts * 0.06, fy + frontH - ts * 0.1, ts * 0.38, ts * 0.12);
      });
    }

    // Striped Entrance Awning / Canopy
    const awW = doorW * 1.28;
    const awX = midX - awW * 0.5;
    const awY = fy - ts * 0.06;
    const stripes = 6;
    const stW = awW / stripes;
    for (let i = 0; i < stripes; i++) {
      cx.fillStyle = i % 2 === 0 ? pal.awning : pal.awning2;
      cx.fillRect(awX + i * stW, awY, stW + 0.5, ts * 0.28);
    }
    cx.strokeStyle = '#090d16';
    cx.lineWidth = 1.4;
    cx.strokeRect(awX, awY, awW, ts * 0.28);

    // Address plaque
    cx.fillStyle = '#0f172a';
    rrect(cx, midX + doorW * 0.65, fy + ts * 0.18, ts * 0.95, ts * 0.34, ts * 0.06);
    cx.fill();
    cx.fillStyle = '#fbbf24';
    cx.font = 'bold ' + Math.max(8, Math.floor(ts * 0.2)) + 'px Inter,sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText('#' + (G ? G.n : 1) + '0' + (G ? G.pl.floor + 1 : 1), midX + doorW * 0.65 + ts * 0.475, fy + ts * 0.36);

    // Exterior front warm porch sconces
    [midX - doorW * 0.72, midX + doorW * 0.72].forEach((sx) => {
      const sy = fy + ts * 0.26;
      const g = cx.createRadialGradient(sx, sy, 1, sx, sy, ts * 0.95);
      g.addColorStop(0, 'rgba(253,224,71,0.52)');
      g.addColorStop(1, 'rgba(253,224,71,0)');
      cx.fillStyle = g;
      cx.beginPath();
      cx.arc(sx, sy, ts * 0.95, 0, TAU);
      cx.fill();
      cx.fillStyle = '#fef08a';
      cx.beginPath();
      cx.arc(sx, sy, ts * 0.09, 0, TAU);
      cx.fill();
    });
  }

  function drawExteriorProps(ext, t) {
    if (!ext) return;
    const bx = ox;
    const by = oy;
    const bw = W * ts;

    // Perimeter swaying trees
    ext.trees.forEach((tr) => {
      let tx = bx;
      let ty = by;
      if (tr.side === 'left') {
        tx = bx - ts * 1.55;
        ty = by + tr.y * ts;
      } else if (tr.side === 'right') {
        tx = bx + bw + ts * 1.55;
        ty = by + tr.y * ts;
      } else {
        tx = bx + tr.x * ts;
        ty = by - ts * 1.32;
      }
      const sway = Math.sin(t * 1.4 + tr.phase) * ts * 0.06;
      const rad = ts * 0.72 * tr.sz;
      // Soft ground shadow
      cx.fillStyle = 'rgba(0,0,0,0.34)';
      cx.beginPath();
      cx.ellipse(tx + ts * 0.16, ty + ts * 0.16, rad * 0.95, rad * 0.72, 0, 0, TAU);
      cx.fill();
      // Foliage layers
      cx.fillStyle = '#14532d';
      cx.beginPath();
      cx.arc(tx + sway, ty, rad, 0, TAU);
      cx.fill();
      cx.fillStyle = '#166534';
      cx.beginPath();
      cx.arc(tx + sway - rad * 0.16, ty - rad * 0.14, rad * 0.72, 0, TAU);
      cx.fill();
      cx.fillStyle = '#22c55e';
      cx.globalAlpha = 0.25;
      cx.beginPath();
      cx.arc(tx + sway - rad * 0.26, ty - rad * 0.26, rad * 0.42, 0, TAU);
      cx.fill();
      cx.globalAlpha = 1;
    });

    // Flowering front hedges / bushes
    ext.bushes.forEach((b) => {
      const tx = bx + b.x * ts;
      const ty = by + H * ts + ts * 0.98;
      const rad = ts * 0.42 * b.sz;
      cx.fillStyle = '#15803d';
      cx.beginPath();
      cx.arc(tx, ty, rad, 0, TAU);
      cx.fill();
      cx.fillStyle = '#22c55e';
      cx.beginPath();
      cx.arc(tx - rad * 0.2, ty - rad * 0.2, rad * 0.55, 0, TAU);
      cx.fill();
      if (b.flower) {
        cx.fillStyle = '#f472b6';
        cx.beginPath();
        cx.arc(tx + rad * 0.3, ty - rad * 0.1, ts * 0.06, 0, TAU);
        cx.arc(tx - rad * 0.25, ty + rad * 0.12, ts * 0.06, 0, TAU);
        cx.fill();
      }
    });

    // Streetlamps along front sidewalk
    ext.lamps.forEach((lp) => {
      const lx0 = ox + lp.x * ts;
      const ly0 = oy + lp.y * ts;
      cx.fillStyle = '#334155';
      cx.fillRect(lx0 - ts * 0.06, ly0 - ts * 0.85, ts * 0.12, ts * 0.9);
      const glow = cx.createRadialGradient(lx0, ly0 - ts * 0.82, 1, lx0, ly0 - ts * 0.3, ts * 1.9);
      glow.addColorStop(0, 'rgba(254,240,138,0.42)');
      glow.addColorStop(1, 'rgba(254,240,138,0)');
      cx.fillStyle = glow;
      cx.beginPath();
      cx.arc(lx0, ly0 - ts * 0.3, ts * 1.9, 0, TAU);
      cx.fill();
      cx.fillStyle = '#fef9c3';
      cx.beginPath();
      cx.arc(lx0, ly0 - ts * 0.82, ts * 0.13, 0, TAU);
      cx.fill();
    });

    // Parked Comic-Noir GETAWAY VAN on the street
    const vx = ox + ext.vanX * ts;
    const vy = oy + ext.vanY * ts;
    const vw = ts * 2.95;
    const vh = ts * 1.18;
    // Headlight beams spilling across street
    const beam = cx.createLinearGradient(vx + vw * 0.45, vy, vx + vw * 0.45 + ts * 3.6, vy);
    beam.addColorStop(0, 'rgba(254,249,195,0.34)');
    beam.addColorStop(1, 'rgba(254,249,195,0)');
    cx.fillStyle = beam;
    cx.beginPath();
    cx.moveTo(vx + vw * 0.48, vy - vh * 0.38);
    cx.lineTo(vx + vw * 0.48 + ts * 3.6, vy - vh * 0.95);
    cx.lineTo(vx + vw * 0.48 + ts * 3.6, vy + vh * 0.95);
    cx.lineTo(vx + vw * 0.48, vy + vh * 0.38);
    cx.closePath();
    cx.fill();
    // Van drop shadow
    cx.fillStyle = 'rgba(0,0,0,0.52)';
    rrect(cx, vx - vw * 0.5 + 3, vy - vh * 0.5 + 4, vw, vh, ts * 0.22);
    cx.fill();
    // Van body
    cx.fillStyle = '#1e293b';
    rrect(cx, vx - vw * 0.5, vy - vh * 0.5, vw, vh, ts * 0.2);
    cx.fill();
    cx.strokeStyle = '#fbbf24';
    cx.lineWidth = 1.4;
    cx.stroke();
    // Racing stripe & roof rack
    cx.fillStyle = '#fbbf24';
    cx.fillRect(vx - vw * 0.44, vy - ts * 0.06, vw * 0.65, ts * 0.12);
    cx.fillStyle = '#0f172a';
    rrect(cx, vx + vw * 0.16, vy - vh * 0.38, vw * 0.26, vh * 0.76, ts * 0.1);
    cx.fill();
    // Blinking hazard lights
    if (Math.sin(t * 7) > 0.1) {
      cx.fillStyle = '#f59e0b';
      cx.beginPath();
      cx.arc(vx - vw * 0.48, vy - vh * 0.34, ts * 0.09, 0, TAU);
      cx.arc(vx - vw * 0.48, vy + vh * 0.34, ts * 0.09, 0, TAU);
      cx.fill();
    }
    // Red taillights
    cx.fillStyle = '#ef4444';
    cx.fillRect(vx - vw * 0.5, vy - vh * 0.36, ts * 0.08, ts * 0.22);
    cx.fillRect(vx - vw * 0.5, vy + vh * 0.14, ts * 0.08, ts * 0.22);
    // Warm exhaust puff
    const ex = ((t * 1.6) % 1);
    cx.fillStyle = `rgba(203,213,225,${(1 - ex) * 0.25})`;
    cx.beginPath();
    cx.arc(vx - vw * 0.54 - ex * ts * 0.7, vy + vh * 0.25, ts * (0.09 + ex * 0.18), 0, TAU);
    cx.fill();
    // Label "GETAWAY" when escape ready
    if (G && G.objective.escapeReady) {
      cx.fillStyle = '#34d399';
      cx.font = 'bold ' + Math.max(9, Math.floor(ts * 0.24)) + 'px Inter,sans-serif';
      cx.textAlign = 'center';
      cx.fillText('GETAWAY', vx, vy - vh * 0.68 - Math.abs(Math.sin(t * 4)) * 3);
    }
  }

  /* ---------- Interior Floor Tiles, Rugs, Hazards & Walls ---------- */
  function drawFloorTiles(F) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (F.g[y][x] !== 0) continue;
        const px = ox + x * ts;
        const py = oy + y * ts;
        const rmId = F.roomMap[y][x];
        const rm = rmId >= 0 ? F.rooms.find((r) => r.id === rmId) : null;
        const rp = roomPal(rm ? rm.type : 'hall', rm ? rm.lit : true);
        cx.fillStyle = (x + y) % 2 === 0 ? rp.c1 : rp.c2;
        cx.fillRect(px, py, ts + 0.5, ts + 0.5);
        // Wood plank / marble grout detail
        cx.strokeStyle = 'rgba(0,0,0,0.09)';
        cx.lineWidth = 1;
        if (rm && (rm.type === 'kitchen' || rm.type === 'bath' || rm.type === 'vault')) {
          cx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        } else {
          cx.beginPath();
          cx.moveTo(px, py + ts * 0.5);
          cx.lineTo(px + ts, py + ts * 0.5);
          cx.stroke();
        }
        if (rm && rm.lit === false) {
          cx.fillStyle = 'rgba(5,9,20,0.42)';
          cx.fillRect(px, py, ts + 0.5, ts + 0.5);
        }
      }
    }

    // Room woven rugs
    F.rooms.forEach((r) => {
      const rp = roomPal(r.type, r.lit);
      if (!rp.rug || r.w < 3 || r.h < 3) return;
      const rx = ox + (r.x + 0.75) * ts;
      const ry = oy + (r.y + 0.75) * ts;
      const rw = (r.w - 1.5) * ts;
      const rh = (r.h - 1.5) * ts;
      cx.fillStyle = rp.rug;
      cx.globalAlpha = 0.72;
      rrect(cx, rx, ry, rw, rh, ts * 0.14);
      cx.fill();
      cx.strokeStyle = 'rgba(253,230,138,0.45)';
      cx.lineWidth = 2;
      rrect(cx, rx + ts * 0.14, ry + ts * 0.14, Math.max(4, rw - ts * 0.28), Math.max(4, rh - ts * 0.28), ts * 0.08);
      cx.stroke();
      cx.globalAlpha = 1;
    });
  }

  function drawPuddlesAndCreaks(F, t) {
    // Reflective water puddles
    F.puddles.forEach((p) => {
      const x = ox + p.x * ts;
      const y = oy + p.y * ts;
      const rad = p.r * ts;
      cx.fillStyle = 'rgba(56,189,248,0.34)';
      cx.beginPath();
      cx.ellipse(x, y, rad, rad * 0.74, 0.2, 0, TAU);
      cx.fill();
      cx.strokeStyle = 'rgba(186,230,253,0.45)';
      cx.lineWidth = 1.2;
      const rip = ((t * 0.8) % 1) * rad * 0.85;
      cx.beginPath();
      cx.ellipse(x, y, rip, rip * 0.72, 0.2, 0, TAU);
      cx.stroke();
    });
    // Creaky cracked wooden boards
    F.creaks.forEach((c) => {
      const x = ox + c.x * ts;
      const y = oy + c.y * ts;
      cx.fillStyle = 'rgba(69,26,3,0.38)';
      rrect(cx, x - ts * 0.36, y - ts * 0.18, ts * 0.72, ts * 0.36, 3);
      cx.fill();
      cx.strokeStyle = 'rgba(251,191,36,0.42)';
      cx.lineWidth = 1.1;
      cx.beginPath();
      cx.moveTo(x - ts * 0.24, y - ts * 0.06);
      cx.lineTo(x + ts * 0.06, y + ts * 0.08);
      cx.lineTo(x + ts * 0.22, y - ts * 0.04);
      cx.stroke();
    });
  }

  function drawTransitAndExit(t) {
    if (!G) return;
    // Stairs
    G.stairs.forEach((s) => {
      if (s.floor !== G.pl.floor) return;
      const x = ox + s.x * ts;
      const y = oy + s.y * ts;
      cx.fillStyle = '#334155';
      rrect(cx, x - ts * 0.42, y - ts * 0.42, ts * 0.84, ts * 0.84, 5);
      cx.fill();
      cx.strokeStyle = '#94a3b8';
      cx.lineWidth = 1.4;
      cx.stroke();
      for (let i = 0; i < 4; i++) {
        cx.fillStyle = i % 2 === 0 ? '#64748b' : '#475569';
        cx.fillRect(x - ts * 0.32, y - ts * 0.32 + i * ts * 0.16, ts * 0.64, ts * 0.13);
      }
      cx.fillStyle = '#38bdf8';
      cx.font = 'bold ' + Math.max(8, Math.floor(ts * 0.22)) + 'px Inter,sans-serif';
      cx.textAlign = 'center';
      cx.fillText('F' + (s.to + 1), x, y + ts * 0.56);
    });
    // Elevators
    G.elevators.forEach((e) => {
      if (e.floor !== G.pl.floor) return;
      const x = ox + e.x * ts;
      const y = oy + e.y * ts;
      cx.fillStyle = '#1e293b';
      rrect(cx, x - ts * 0.42, y - ts * 0.42, ts * 0.84, ts * 0.84, 5);
      cx.fill();
      cx.strokeStyle = '#fbbf24';
      cx.lineWidth = 2;
      cx.stroke();
      cx.fillStyle = '#fbbf24';
      cx.font = 'bold ' + Math.max(8, Math.floor(ts * 0.2)) + 'px Inter,sans-serif';
      cx.textAlign = 'center';
      cx.fillText('E→' + (e.target + 1), x, y + ts * 0.08);
    });
    // Exit Beacon
    if (G.pl.floor === G.exit.floor) {
      const x = ox + G.exit.x * ts;
      const y = oy + G.exit.y * ts;
      const ready = G.objective.escapeReady;
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      cx.fillStyle = ready ? `rgba(52,211,153,${0.26 + pulse * 0.24})` : 'rgba(148,163,184,0.22)';
      cx.beginPath();
      cx.arc(x, y, ts * (0.58 + (ready ? pulse * 0.14 : 0)), 0, TAU);
      cx.fill();
      cx.strokeStyle = ready ? '#34d399' : '#64748b';
      cx.lineWidth = 2.4;
      cx.stroke();
      cx.fillStyle = ready ? '#a7f3d0' : '#94a3b8';
      cx.font = 'bold ' + Math.max(8, Math.floor(ts * 0.2)) + 'px Inter,sans-serif';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText('EXIT', x, y);
    }
  }

  function drawVisionCones(F) {
    // CCTV camera cones
    F.cams.forEach((c) => {
      const poly = conePoly(F, c.x, c.y, c.a, 0.36, c.range, 20);
      cx.beginPath();
      cx.moveTo(ox + c.x * ts, oy + c.y * ts);
      poly.forEach((p) => cx.lineTo(ox + p.x * ts, oy + p.y * ts));
      cx.closePath();
      cx.fillStyle = c.spotted > 0.2 ? 'rgba(239,68,68,0.34)' : 'rgba(248,113,113,0.18)';
      cx.fill();
    });
    // NPC flashlight vision cones
    F.npcs.forEach((n) => {
      if (n.blindT > 0) return;
      const rm = roomAt(F, n.x, n.y);
      const darkRoom = rm && rm.lit === false;
      const range = (n.type === 'resident' ? 4.4 : n.type === 'police' ? 5.6 : 5.2) * (darkRoom ? 0.62 : 1);
      const half = n.type === 'resident' ? 0.42 : 0.48;
      const poly = conePoly(F, n.x, n.y, n.a, half, range, 22);
      const g = cx.createRadialGradient(ox + n.x * ts, oy + n.y * ts, 2, ox + n.x * ts, oy + n.y * ts, range * ts);
      if (n.state === 'chase') {
        g.addColorStop(0, 'rgba(239,68,68,0.45)');
        g.addColorStop(1, 'rgba(239,68,68,0.03)');
      } else if (n.state === 'search' || n.susp > 0.25) {
        g.addColorStop(0, 'rgba(251,191,36,0.36)');
        g.addColorStop(1, 'rgba(251,191,36,0.02)');
      } else {
        g.addColorStop(0, 'rgba(254,240,138,0.28)');
        g.addColorStop(1, 'rgba(254,240,138,0.02)');
      }
      cx.beginPath();
      cx.moveTo(ox + n.x * ts, oy + n.y * ts);
      poly.forEach((p) => cx.lineTo(ox + p.x * ts, oy + p.y * ts));
      cx.closePath();
      cx.fillStyle = g;
      cx.fill();
    });
  }

  function drawLasers(F, t) {
    F.lasers.forEach((ls) => {
      const x1 = ox + ls.x1 * ts;
      const y1 = oy + ls.y1 * ts;
      const x2 = ox + ls.x2 * ts;
      const y2 = oy + ls.y2 * ts;
      // Emitter wall nodes
      cx.fillStyle = ls.disarmed ? '#34d399' : '#334155';
      cx.beginPath();
      cx.arc(x1, y1, ts * 0.14, 0, TAU);
      cx.arc(x2, y2, ts * 0.14, 0, TAU);
      cx.fill();
      if (ls.active && !ls.disarmed) {
        const fl = 0.65 + 0.35 * Math.sin(t * 28);
        cx.strokeStyle = `rgba(239,68,68,${0.32 * fl})`;
        cx.lineWidth = Math.max(4, ts * 0.2);
        cx.beginPath();
        cx.moveTo(x1, y1);
        cx.lineTo(x2, y2);
        cx.stroke();
        cx.strokeStyle = '#fecaca';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.moveTo(x1, y1);
        cx.lineTo(x2, y2);
        cx.stroke();
      }
    });
  }

  function drawFurniture16(F) {
    F.furniture.forEach((fu) => {
      const x = ox + fu.x * ts;
      const y = oy + fu.y * ts;
      const w = fu.w * ts;
      const h = fu.h * ts;
      // Soft ambient drop shadow
      cx.fillStyle = 'rgba(0,0,0,0.32)';
      rrect(cx, x - w * 0.5 + 2, y - h * 0.5 + 3, w, h, 4);
      cx.fill();

      switch (fu.t) {
        case 'bed':
          cx.fillStyle = '#5c3a21';
          rrect(cx, x - w * 0.5, y - h * 0.5, w, h, 5);
          cx.fill();
          cx.fillStyle = '#e2e8f0';
          rrect(cx, x - w * 0.43, y - h * 0.42, w * 0.86, h * 0.8, 3);
          cx.fill();
          cx.fillStyle = '#4f46e5';
          rrect(cx, x - w * 0.43, y - h * 0.06, w * 0.86, h * 0.44, 3);
          cx.fill();
          // Pillows
          cx.fillStyle = '#f8fafc';
          rrect(cx, x - w * 0.36, y - h * 0.36, w * 0.32, h * 0.22, 3);
          cx.fill();
          rrect(cx, x + w * 0.04, y - h * 0.36, w * 0.32, h * 0.22, 3);
          cx.fill();
          break;
        case 'wardrobe':
          cx.fillStyle = '#6b4226';
          rrect(cx, x - w * 0.5, y - h * 0.5, w, h, 4);
          cx.fill();
          cx.strokeStyle = '#3b2110';
          cx.lineWidth = 1.6;
          cx.stroke();
          cx.beginPath();
          cx.moveTo(x, y - h * 0.46);
          cx.lineTo(x, y + h * 0.46);
          cx.stroke();
          cx.fillStyle = '#fbbf24';
          cx.beginPath();
          cx.arc(x - w * 0.1, y, 2.2, 0, TAU);
          cx.arc(x + w * 0.1, y, 2.2, 0, TAU);
          cx.fill();
          break;
        case 'sofa':
          cx.fillStyle = '#991b1b';
          rrect(cx, x - w * 0.5, y - h * 0.42, w, h * 0.84, 6);
          cx.fill();
          cx.fillStyle = '#dc2626';
          rrect(cx, x - w * 0.4, y - h * 0.2, w * 0.8, h * 0.52, 4);
          cx.fill();
          cx.fillStyle = '#fde68a';
          rrect(cx, x - w * 0.32, y - h * 0.14, w * 0.22, h * 0.26, 3);
          cx.fill();
          break;
        case 'dining_table':
          cx.fillStyle = '#78350f';
          rrect(cx, x - w * 0.5, y - h * 0.36, w, h * 0.72, 4);
          cx.fill();
          cx.fillStyle = '#f1f5f9';
          cx.fillRect(x - w * 0.44, y - h * 0.1, w * 0.88, h * 0.2);
          break;
        case 'counter':
          cx.fillStyle = '#475569';
          rrect(cx, x - w * 0.5, y - h * 0.42, w, h * 0.84, 3);
          cx.fill();
          cx.fillStyle = '#cbd5e1';
          cx.fillRect(x - w * 0.44, y - h * 0.34, w * 0.88, h * 0.68);
          break;
        case 'fridge':
          cx.fillStyle = '#e2e8f0';
          rrect(cx, x - w * 0.44, y - h * 0.46, w * 0.88, h * 0.92, 4);
          cx.fill();
          cx.strokeStyle = '#64748b';
          cx.lineWidth = 1.5;
          cx.stroke();
          cx.beginPath();
          cx.moveTo(x - w * 0.44, y - h * 0.08);
          cx.lineTo(x + w * 0.44, y - h * 0.08);
          cx.stroke();
          break;
        case 'tub':
          cx.fillStyle = '#f8fafc';
          rrect(cx, x - w * 0.48, y - h * 0.44, w * 0.96, h * 0.88, ts * 0.25);
          cx.fill();
          cx.fillStyle = '#7dd3fc';
          rrect(cx, x - w * 0.36, y - h * 0.3, w * 0.72, h * 0.6, ts * 0.18);
          cx.fill();
          break;
        case 'bookshelf':
          cx.fillStyle = '#5c3a21';
          rrect(cx, x - w * 0.48, y - h * 0.4, w * 0.96, h * 0.8, 3);
          cx.fill();
          ['#ef4444', '#3b82f6', '#22c55e', '#fbbf24', '#a855f7'].forEach((bc, bi) => {
            cx.fillStyle = bc;
            cx.fillRect(x - w * 0.38 + bi * (w * 0.15), y - h * 0.26, w * 0.12, h * 0.52);
          });
          break;
        case 'crate':
          cx.fillStyle = '#a16207';
          rrect(cx, x - w * 0.44, y - h * 0.44, w * 0.88, h * 0.88, 3);
          cx.fill();
          cx.strokeStyle = '#451a03';
          cx.lineWidth = 1.6;
          cx.stroke();
          cx.beginPath();
          cx.moveTo(x - w * 0.4, y - h * 0.4);
          cx.lineTo(x + w * 0.4, y + h * 0.4);
          cx.stroke();
          break;
        case 'pedestal':
          cx.fillStyle = '#cbd5e1';
          rrect(cx, x - w * 0.4, y - h * 0.4, w * 0.8, h * 0.8, 4);
          cx.fill();
          cx.fillStyle = '#991b1b';
          rrect(cx, x - w * 0.28, y - h * 0.28, w * 0.56, h * 0.56, 3);
          cx.fill();
          break;
        case 'plant':
          cx.fillStyle = '#b45309';
          cx.beginPath();
          cx.arc(x, y, w * 0.34, 0, TAU);
          cx.fill();
          cx.fillStyle = '#15803d';
          for (let i = 0; i < 5; i++) {
            const a = (i * TAU) / 5;
            cx.beginPath();
            cx.ellipse(x + Math.cos(a) * w * 0.26, y + Math.sin(a) * h * 0.26, w * 0.24, h * 0.14, a, 0, TAU);
            cx.fill();
          }
          break;
        case 'lamp_stand':
          cx.fillStyle = '#fef08a';
          cx.beginPath();
          cx.arc(x, y, w * 0.38, 0, TAU);
          cx.fill();
          cx.strokeStyle = '#d97706';
          cx.lineWidth = 1.5;
          cx.stroke();
          break;
        default:
          // table / cabinet / sink / shelf
          cx.fillStyle = '#64748b';
          rrect(cx, x - w * 0.45, y - h * 0.4, w * 0.9, h * 0.8, 4);
          cx.fill();
          cx.fillStyle = '#94a3b8';
          rrect(cx, x - w * 0.36, y - h * 0.3, w * 0.72, h * 0.6, 3);
          cx.fill();
          break;
      }
      // Subtle reusable-hide highlight rim
      const isHide = F.hides.some((hd) => hd.x === fu.x && hd.y === fu.y && hd.cooldown <= 0);
      if (isHide) {
        cx.strokeStyle = 'rgba(56,189,248,0.42)';
        cx.lineWidth = 1.4;
        rrect(cx, x - w * 0.52, y - h * 0.52, w * 1.04, h * 1.04, 5);
        cx.stroke();
      }
    });
  }

  function drawPropsAndLoot(F, t) {
    // Room light switches
    F.switches.forEach((sw) => {
      const x = ox + sw.x * ts;
      const y = oy + sw.y * ts;
      cx.fillStyle = '#0f172a';
      rrect(cx, x - ts * 0.16, y - ts * 0.2, ts * 0.32, ts * 0.4, 3);
      cx.fill();
      cx.fillStyle = sw.on ? '#fde047' : '#60a5fa';
      cx.beginPath();
      cx.arc(x, y, ts * 0.08, 0, TAU);
      cx.fill();
    });

    // Alarm & Laser Disarm Panels
    F.alarms.forEach((al) => {
      const x = ox + al.x * ts;
      const y = oy + al.y * ts;
      cx.fillStyle = '#1e293b';
      rrect(cx, x - ts * 0.24, y - ts * 0.28, ts * 0.48, ts * 0.56, 4);
      cx.fill();
      cx.strokeStyle = al.disarmed ? '#34d399' : '#ef4444';
      cx.lineWidth = 1.6;
      cx.stroke();
      cx.fillStyle = al.disarmed ? '#34d399' : (Math.sin(t * 9) > 0 ? '#ef4444' : '#7f1d1d');
      cx.beginPath();
      cx.arc(x, y - ts * 0.06, ts * 0.08, 0, TAU);
      cx.fill();
    });

    // Wall Safes
    F.safes.forEach((sf) => {
      const x = ox + sf.x * ts;
      const y = oy + sf.y * ts;
      cx.fillStyle = sf.opened ? '#1e293b' : '#475569';
      rrect(cx, x - ts * 0.32, y - ts * 0.32, ts * 0.64, ts * 0.64, 5);
      cx.fill();
      cx.strokeStyle = sf.opened ? '#64748b' : '#fbbf24';
      cx.lineWidth = 2;
      cx.stroke();
      if (!sf.opened) {
        cx.strokeStyle = '#fde047';
        cx.lineWidth = 1.6;
        cx.beginPath();
        cx.arc(x, y, ts * 0.14, 0, TAU);
        cx.stroke();
      }
    });

    // Golden Keys
    F.keys.forEach((k) => {
      if (k.got) return;
      const x = ox + k.x * ts;
      const y = oy + k.y * ts + Math.sin(t * 4.5) * 3;
      cx.fillStyle = 'rgba(253,224,71,0.32)';
      cx.beginPath();
      cx.arc(x, y, ts * 0.32, 0, TAU);
      cx.fill();
      cx.strokeStyle = '#fde047';
      cx.lineWidth = 2.4;
      cx.beginPath();
      cx.arc(x - ts * 0.1, y, ts * 0.1, 0, TAU);
      cx.moveTo(x, y);
      cx.lineTo(x + ts * 0.2, y);
      cx.moveTo(x + ts * 0.14, y);
      cx.lineTo(x + ts * 0.14, y + ts * 0.08);
      cx.stroke();
    });

    // 8-Tier Loot Items
    F.loot.forEach((l) => {
      if (l.got) return;
      const x = ox + l.x * ts;
      const y = oy + l.y * ts + Math.sin(l.bob) * 3.5;
      const pulse = 0.55 + 0.45 * Math.sin(l.bob * 1.4);
      cx.fillStyle = l.c || '#fbbf24';
      cx.globalAlpha = 0.26 * pulse;
      cx.beginPath();
      cx.arc(x, y, ts * 0.38, 0, TAU);
      cx.fill();
      cx.globalAlpha = 1;
      // Distinct loot silhouette
      cx.fillStyle = l.c || '#fbbf24';
      cx.strokeStyle = '#0f172a';
      cx.lineWidth = 1.6;
      if (l.tier >= 3) {
        // Faceted diamond / crown jewel
        cx.beginPath();
        cx.moveTo(x, y - ts * 0.24);
        cx.lineTo(x + ts * 0.22, y);
        cx.lineTo(x, y + ts * 0.24);
        cx.lineTo(x - ts * 0.22, y);
        cx.closePath();
        cx.fill();
        cx.stroke();
      } else {
        cx.beginPath();
        cx.arc(x, y, ts * 0.2, 0, TAU);
        cx.fill();
        cx.stroke();
      }
      // Sparkle glint
      cx.fillStyle = '#ffffff';
      cx.beginPath();
      cx.arc(x - ts * 0.06, y - ts * 0.07, Math.max(1.5, ts * 0.05), 0, TAU);
      cx.fill();
    });
  }

  function drawDoors(F) {
    F.doors.forEach((d) => {
      const px = ox + d.x * ts;
      const py = oy + d.y * ts;
      if (d.open) {
        cx.fillStyle = 'rgba(120,53,15,0.45)';
        cx.fillRect(px + ts * 0.05, py + ts * 0.05, ts * 0.14, ts * 0.9);
      } else {
        cx.fillStyle = d.locked ? '#991b1b' : '#92400e';
        rrect(cx, px + ts * 0.06, py + ts * 0.18, ts * 0.88, ts * 0.64, 3);
        cx.fill();
        cx.strokeStyle = d.locked ? '#fca5a5' : '#451a03';
        cx.lineWidth = 1.8;
        cx.stroke();
        // Brass knob or padlock
        cx.fillStyle = d.locked ? '#fde047' : '#fbbf24';
        cx.beginPath();
        cx.arc(px + ts * 0.5, py + ts * 0.5, ts * 0.1, 0, TAU);
        cx.fill();
      }
    });
  }

  function drawActors(F, t) {
    const list = [];
    if (G && !G.pl.hiding) list.push({ y: G.pl.y, kind: 'pl' });
    F.npcs.forEach((n) => list.push({ y: n.y, kind: 'npc', n }));
    F.dogs.forEach((dg) => list.push({ y: dg.y, kind: 'dog', dg }));
    F.birds.forEach((b) => list.push({ y: b.y, kind: 'bird', b }));
    list.sort((a, b) => a.y - b.y);

    list.forEach((it) => {
      if (it.kind === 'pl') {
        const pl = G.pl;
        const x = ox + pl.x * ts;
        const y = oy + pl.y * ts;
        const bob = Math.sin(pl.phase) * ts * 0.05 * Math.min(1, pl.speed01);
        const sq = 1 + pl.squash * 0.28;
        cx.save();
        cx.translate(x, y);
        // Ground shadow
        cx.fillStyle = 'rgba(0,0,0,0.42)';
        cx.beginPath();
        cx.ellipse(0, ts * 0.26, ts * 0.28, ts * 0.12, 0, 0, TAU);
        cx.fill();
        cx.scale(pl.facing * (pl.sneaking ? 1.04 : 1) * sq, (pl.sneaking ? 0.84 : 1) / sq);
        // Loot sack behind back
        if (pl.carrying.length) {
          cx.fillStyle = '#a16207';
          cx.beginPath();
          cx.arc(-ts * 0.22, -ts * 0.02 + bob, ts * 0.18 + Math.min(4, pl.carrying.length * 0.6), 0, TAU);
          cx.fill();
          cx.strokeStyle = '#0f172a';
          cx.lineWidth = 1.6;
          cx.stroke();
        }
        // Striped burglar torso
        cx.fillStyle = '#111827';
        rrect(cx, -ts * 0.2, -ts * 0.12 + bob, ts * 0.4, ts * 0.34, 6);
        cx.fill();
        cx.fillStyle = '#e5e7eb';
        cx.fillRect(-ts * 0.18, -ts * 0.02 + bob, ts * 0.36, ts * 0.07);
        cx.fillRect(-ts * 0.18, ts * 0.1 + bob, ts * 0.36, ts * 0.07);
        // Head + black eye mask + beanie
        cx.fillStyle = '#fde68a';
        cx.beginPath();
        cx.arc(0, -ts * 0.24 + bob, ts * 0.2, 0, TAU);
        cx.fill();
        cx.fillStyle = '#0f172a';
        cx.fillRect(-ts * 0.18, -ts * 0.3 + bob, ts * 0.36, ts * 0.1);
        cx.fillStyle = '#ffffff';
        cx.beginPath();
        cx.arc(ts * 0.08, -ts * 0.25 + bob, ts * 0.036, 0, TAU);
        cx.arc(-ts * 0.04, -ts * 0.25 + bob, ts * 0.036, 0, TAU);
        cx.fill();
        // Knitted beanie cap
        cx.fillStyle = '#1e293b';
        cx.beginPath();
        cx.arc(0, -ts * 0.3 + bob, ts * 0.19, PI, TAU);
        cx.fill();
        cx.strokeStyle = '#0f172a';
        cx.lineWidth = 1.6;
        cx.stroke();
        cx.restore();
      } else if (it.kind === 'npc') {
        const n = it.n;
        const x = ox + n.x * ts;
        const y = oy + n.y * ts;
        const bob = Math.sin(n.phase) * ts * 0.05 * Math.min(1, n.speed01);
        cx.save();
        cx.translate(x, y);
        cx.fillStyle = 'rgba(0,0,0,0.4)';
        cx.beginPath();
        cx.ellipse(0, ts * 0.26, ts * 0.28, ts * 0.12, 0, 0, TAU);
        cx.fill();
        cx.scale(n.facing, 1);
        // Uniform / bathrobe body
        cx.fillStyle = n.type === 'police' ? '#1d4ed8' : n.type === 'guard' ? '#334155' : '#0f766e';
        rrect(cx, -ts * 0.22, -ts * 0.12 + bob, ts * 0.44, ts * 0.38, 6);
        cx.fill();
        cx.strokeStyle = '#0f172a';
        cx.lineWidth = 1.6;
        cx.stroke();
        // Badge / coffee mug
        if (n.type === 'resident') {
          cx.fillStyle = '#f8fafc';
          cx.fillRect(ts * 0.18, -ts * 0.02 + bob, ts * 0.12, ts * 0.14);
        } else {
          cx.fillStyle = '#fbbf24';
          cx.beginPath();
          cx.arc(ts * 0.09, 0 + bob, ts * 0.05, 0, TAU);
          cx.fill();
        }
        // Head
        cx.fillStyle = '#fed7aa';
        cx.beginPath();
        cx.arc(0, -ts * 0.24 + bob, ts * 0.2, 0, TAU);
        cx.fill();
        cx.strokeStyle = '#0f172a';
        cx.lineWidth = 1.4;
        cx.stroke();
        // Cap
        if (n.type !== 'resident') {
          cx.fillStyle = n.type === 'police' ? '#1e3a8a' : '#0f172a';
          cx.beginPath();
          cx.arc(0, -ts * 0.3 + bob, ts * 0.21, PI, TAU);
          cx.fill();
          cx.fillRect(-ts * 0.06, -ts * 0.31 + bob, ts * 0.3, ts * 0.06);
        }
        cx.restore();
        // Suspicion / Alert Overhead Icon
        if (n.blindT > 0) {
          cx.fillStyle = '#cbd5e1';
          cx.font = 'bold ' + Math.max(10, Math.floor(ts * 0.3)) + 'px Inter,sans-serif';
          cx.textAlign = 'center';
          cx.fillText('◎', x, y - ts * 0.62);
        } else if (n.state === 'chase') {
          cx.fillStyle = '#ef4444';
          cx.font = '900 ' + Math.max(12, Math.floor(ts * 0.42)) + 'px Inter,sans-serif';
          cx.textAlign = 'center';
          cx.fillText('!', x, y - ts * 0.6);
        } else if (n.susp > 0.25 || n.state === 'search') {
          cx.fillStyle = '#fbbf24';
          cx.font = '900 ' + Math.max(11, Math.floor(ts * 0.36)) + 'px Inter,sans-serif';
          cx.textAlign = 'center';
          cx.fillText('?', x, y - ts * 0.6);
        }
      } else if (it.kind === 'dog') {
        const dg = it.dg;
        const x = ox + dg.x * ts;
        const y = oy + dg.y * ts;
        cx.save();
        cx.translate(x, y);
        cx.scale(dg.facing, 1);
        cx.fillStyle = '#92400e';
        rrect(cx, -ts * 0.28, -ts * 0.14, ts * 0.56, ts * 0.28, 8);
        cx.fill();
        cx.strokeStyle = '#0f172a';
        cx.lineWidth = 1.5;
        cx.stroke();
        // Red collar & wagging tail
        cx.fillStyle = '#ef4444';
        cx.fillRect(ts * 0.08, -ts * 0.14, ts * 0.08, ts * 0.28);
        cx.strokeStyle = '#78350f';
        cx.lineWidth = 3;
        cx.beginPath();
        cx.moveTo(-ts * 0.28, -ts * 0.04);
        cx.lineTo(-ts * 0.4, -ts * 0.16 + Math.sin(dg.phase * 2) * ts * 0.08);
        cx.stroke();
        cx.restore();
      } else if (it.kind === 'bird') {
        const b = it.b;
        const x = ox + b.x * ts;
        const y = oy + b.y * ts;
        const flap = b.fly > 0 ? Math.sin(t * 28) * ts * 0.14 : 0;
        cx.strokeStyle = '#f8fafc';
        cx.lineWidth = 2.2;
        cx.beginPath();
        cx.moveTo(x - ts * 0.16, y - flap);
        cx.quadraticCurveTo(x, y - ts * 0.08, x + ts * 0.16, y - flap);
        cx.stroke();
      }
    });
  }

  function drawWalls25D(F, pal) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (F.g[y][x] !== 1) continue;
        const px = ox + x * ts;
        const py = oy + y * ts;
        cx.fillStyle = pal.wallCap;
        cx.fillRect(px, py, ts + 0.6, ts + 0.6);
        // Beveled 2.5D south face showing room plaster interior
        if (y + 1 < H && F.g[y + 1][x] === 0) {
          cx.fillStyle = '#334155';
          cx.fillRect(px, py + ts * 0.72, ts + 0.6, ts * 0.28);
          cx.fillStyle = 'rgba(255,255,255,0.08)';
          cx.fillRect(px, py + ts * 0.72, ts + 0.6, 2);
        }
      }
    }
  }

  function drawCameras(F) {
    F.cams.forEach((c) => {
      const x = ox + c.x * ts;
      const y = oy + c.y * ts;
      cx.save();
      cx.translate(x, y);
      cx.rotate(c.a);
      cx.fillStyle = '#1e293b';
      rrect(cx, -ts * 0.16, -ts * 0.12, ts * 0.34, ts * 0.24, 3);
      cx.fill();
      cx.fillStyle = c.spotted > 0.2 ? '#ef4444' : '#f87171';
      cx.beginPath();
      cx.arc(ts * 0.16, 0, ts * 0.06, 0, TAU);
      cx.fill();
      cx.restore();
    });
  }

  function drawSmokeAndCoins(t) {
    if (!G) return;
    // Thrown distraction coins
    G.thrownCoins.forEach((c) => {
      if (c.floor !== G.pl.floor) return;
      const arc = c.landed ? 0 : Math.sin((c.t / c.dur) * PI) * ts * 0.85;
      const x = ox + c.x * ts;
      const y = oy + c.y * ts - arc;
      cx.fillStyle = '#fde047';
      cx.beginPath();
      cx.arc(x, y, Math.max(3.5, ts * 0.12), 0, TAU);
      cx.fill();
      cx.strokeStyle = '#92400e';
      cx.lineWidth = 1.4;
      cx.stroke();
    });
    // Expanding blinding smoke clouds
    G.smokes.forEach((sm) => {
      if (sm.floor !== G.pl.floor) return;
      const x = ox + sm.x * ts;
      const y = oy + sm.y * ts;
      const r = sm.r * ts;
      const a = Math.min(1, sm.life / 1.2) * 0.78;
      const g = cx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(226,232,240,${a})`);
      g.addColorStop(0.65, `rgba(148,163,184,${a * 0.7})`);
      g.addColorStop(1, 'rgba(71,85,105,0)');
      cx.fillStyle = g;
      cx.beginPath();
      cx.arc(x, y, r, 0, TAU);
      cx.fill();
      // Subtle swirling puff lobes
      for (let i = 0; i < 4; i++) {
        const ang = t * 0.9 + (i * TAU) / 4;
        cx.fillStyle = `rgba(203,213,225,${a * 0.45})`;
        cx.beginPath();
        cx.arc(x + Math.cos(ang) * r * 0.35, y + Math.sin(ang) * r * 0.35, r * 0.42, 0, TAU);
        cx.fill();
      }
    });
  }

  function drawLightingPass(F) {
    if (!G || !G.night) return;
    const lw = lc.width;
    const lh = lc.height;
    const sx = lw / viewW;
    const sy = lh / viewH;

    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, lw, lh);
    lx.fillStyle = 'rgba(4, 9, 22, 0.54)';
    lx.fillRect(0, 0, lw, lh);

    // Punch warm pools out of darkness
    lx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, rad, alpha) => {
      const px = (ox + wx * ts) * sx;
      const py = (oy + wy * ts) * sy;
      const pr = rad * ts * sx;
      const g = lx.createRadialGradient(px, py, pr * 0.08, px, py, pr);
      g.addColorStop(0, `rgba(0,0,0,${alpha})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = g;
      lx.beginPath();
      lx.arc(px, py, pr, 0, TAU);
      lx.fill();
    };

    // Player visibility halo
    punch(G.pl.x, G.pl.y, 4.4, 0.95);
    // Lit room ceiling lamps
    F.lamps.forEach((lp) => {
      const rm = F.rooms.find((r) => r.id === lp.roomId);
      if (rm && rm.lit === false) return;
      punch(lp.x, lp.y, lp.radius, 0.82);
    });
    // Guard flashlights
    F.npcs.forEach((n) => {
      if (n.blindT > 0) return;
      punch(n.x + Math.cos(n.a) * 1.6, n.y + Math.sin(n.a) * 1.6, 3.2, 0.72);
    });
    // Exterior streetlamps
    if (G.exterior) {
      G.exterior.lamps.forEach((l) => punch(l.x, l.y - 0.3, 3.1, 0.78));
    }

    cx.drawImage(lc, 0, 0, viewW, viewH);

    // Storm lightning flash
    if (lightning > 0) {
      cx.fillStyle = `rgba(224,242,254,${lightning * 0.48})`;
      cx.fillRect(0, 0, viewW, viewH);
    }
  }

  function drawWeatherOverlay() {
    if (!G || !prefs.weather) return;
    if (G.cfg.weather === 'rain' || G.cfg.weather === 'storm') {
      cx.strokeStyle = 'rgba(186,230,253,0.38)';
      cx.lineWidth = 1.25;
      cx.beginPath();
      rainDrops.forEach((r) => {
        const x = r.x * viewW;
        const y = r.y * viewH;
        cx.moveTo(x, y);
        cx.lineTo(x - 6, y + 18);
      });
      cx.stroke();
    } else if (G.cfg.weather === 'fireflies') {
      fireflies.forEach((f) => {
        const a = 0.25 + 0.75 * Math.abs(Math.sin(f.p));
        cx.fillStyle = `rgba(253,224,71,${a})`;
        cx.beginPath();
        cx.arc(f.x * viewW, f.y * viewH, 2.2, 0, TAU);
        cx.fill();
      });
    }
    dustMotes.forEach((m) => {
      cx.fillStyle = 'rgba(255,255,255,0.16)';
      cx.beginPath();
      cx.arc(ox + m.x * ts, oy + m.y * ts, 1.3, 0, TAU);
      cx.fill();
    });
  }

  function drawParticlesAndPrompts() {
    if (!G) return;
    // Expanding noise rings
    G.rings.forEach((r) => {
      const a = r.life / r.maxLife;
      cx.strokeStyle = r.col;
      cx.globalAlpha = a * 0.75;
      cx.lineWidth = 2;
      cx.beginPath();
      cx.arc(ox + r.x * ts, oy + r.y * ts, r.r * ts, 0, TAU);
      cx.stroke();
    });
    cx.globalAlpha = 1;
    // Particles
    G.parts.forEach((p) => {
      const a = Math.max(0, p.life / p.maxLife);
      cx.globalAlpha = a;
      cx.fillStyle = p.col;
      cx.beginPath();
      cx.arc(ox + p.x * ts, oy + p.y * ts, p.sz, 0, TAU);
      cx.fill();
    });
    cx.globalAlpha = 1;
    // Floating combat/loot text
    cx.font = 'bold ' + Math.max(10, Math.floor(ts * 0.34)) + 'px Inter,sans-serif';
    cx.textAlign = 'center';
    G.floats.forEach((fl) => {
      const a = Math.max(0, fl.life / fl.maxLife);
      cx.globalAlpha = a;
      cx.fillStyle = '#090d16';
      cx.fillText(fl.text, ox + fl.x * ts + 1, oy + fl.y * ts + 1);
      cx.fillStyle = fl.col;
      cx.fillText(fl.text, ox + fl.x * ts, oy + fl.y * ts);
    });
    cx.globalAlpha = 1;
    // Diegetic [E] world badge over active interactable
    if (state === 'play' && G.prompt) {
      const p = G.prompt;
      const x = ox + p.x * ts;
      const y = oy + (p.y - 0.85) * ts;
      const txt = '[' + p.key + '] ' + p.label;
      cx.font = '900 11px Inter,sans-serif';
      const tw = cx.measureText(txt).width + 18;
      cx.fillStyle = p.locked ? 'rgba(127,29,29,0.92)' : 'rgba(15,23,42,0.92)';
      rrect(cx, x - tw * 0.5, y - 12, tw, 24, 12);
      cx.fill();
      cx.strokeStyle = p.locked ? '#f87171' : '#fbbf24';
      cx.lineWidth = 1.6;
      cx.stroke();
      cx.fillStyle = p.locked ? '#fecaca' : '#fde68a';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(txt, x, y);
    }
  }

  function drawMinimap(F) {
    if (state !== 'play' || !G) return;
    const mw = 96;
    const mh = 74;
    const mx = viewW - mw - 12;
    const my = 56;
    if (viewW < 360) return;
    cx.fillStyle = 'rgba(7,12,24,0.82)';
    rrect(cx, mx, my, mw, mh, 10);
    cx.fill();
    cx.strokeStyle = 'rgba(56,189,248,0.38)';
    cx.lineWidth = 1.4;
    cx.stroke();
    const cw = (mw - 8) / W;
    const ch = (mh - 8) / H;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (F.g[y][x] === 0) {
          const rid = F.roomMap[y][x];
          const rm = rid >= 0 ? F.rooms.find((rr) => rr.id === rid) : null;
          cx.fillStyle = rm && !rm.visited ? 'rgba(30,41,59,0.72)' : 'rgba(148,163,184,0.38)';
          cx.fillRect(mx + 4 + x * cw, my + 4 + y * ch, cw, ch);
        }
      }
    }
    F.loot.forEach((l) => {
      if (l.got) return;
      const rm = roomAt(F, l.x, l.y);
      if (rm && !rm.visited) return;
      cx.fillStyle = '#fbbf24';
      cx.fillRect(mx + 4 + l.x * cw - 1, my + 4 + l.y * ch - 1, 3, 3);
    });
    F.npcs.forEach((n) => {
      const rm = roomAt(F, n.x, n.y);
      if (rm && !rm.visited) return;
      cx.fillStyle = '#ef4444';
      cx.fillRect(mx + 4 + n.x * cw - 1.5, my + 4 + n.y * ch - 1.5, 3.5, 3.5);
    });
    cx.fillStyle = '#34d399';
    cx.beginPath();
    cx.arc(mx + 4 + G.pl.x * cw, my + 4 + G.pl.y * ch, 3, 0, TAU);
    cx.fill();
  }

  function draw() {
    if (!G) return;
    const F = floorAt(state === 'menu' ? 0 : G.pl.floor);
    if (!F) return;
    const pal = themePal(G.cfg.theme);

    updateCameraTransform();

    cx.save();
    if (G.shake > 0.4) {
      cx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    }

    drawExteriorGround(pal, G.exterior, G.t);
    drawBuildingSides(pal, G.exterior, G.t);
    drawExteriorProps(G.exterior, G.t);
    drawFloorTiles(F);
    drawPuddlesAndCreaks(F, G.t);
    drawTransitAndExit(G.t);
    drawVisionCones(F);
    drawLasers(F, G.t);
    drawFurniture16(F);
    drawPropsAndLoot(F, G.t);
    drawDoors(F);
    drawActors(F, G.t);
    drawRoomFog(F, G.t);
    drawWalls25D(F, pal);
    drawCameras(F);
    drawSmokeAndCoins(G.t);
    drawLightingPass(F);
    drawWeatherOverlay();
    drawParticlesAndPrompts();
    drawMinimap(F);

    // Damage / alert red vignette flash
    if (G.flash > 0) {
      cx.fillStyle = G.flashCol || '#ef4444';
      cx.globalAlpha = G.flash * 0.28;
      cx.fillRect(0, 0, viewW, viewH);
      cx.globalAlpha = 1;
    }

    // Floor transition wipe
    if (G.wipe > 0) {
      cx.fillStyle = `rgba(6,10,20,${G.wipe})`;
      cx.fillRect(0, 0, viewW, viewH);
    }

    // Dynamic floating left-canvas joystick indicator (only when dragging outside #joyPad)
    if (joy && joy.active && joy.floating) {
      cx.strokeStyle = 'rgba(255,255,255,0.42)';
      cx.lineWidth = 2;
      cx.beginPath();
      cx.arc(joy.sx, joy.sy, 42, 0, TAU);
      cx.stroke();
      cx.fillStyle = 'rgba(251,191,36,0.78)';
      cx.beginPath();
      cx.arc(joy.sx + joy.dx * 32, joy.sy + joy.dy * 32, 18, 0, TAU);
      cx.fill();
    }

    cx.restore();
  }

  /* --------------------------------------------------------------------------
   *  MODULE G: UI PANELS, SAFE OVERLAY, INPUTS, LOOP & PAGE SHELL
   * ------------------------------------------------------------------------ */
  const LOGO_SVG =
    '<svg class="svg-logo" viewBox="0 0 420 126" xmlns="http://www.w3.org/2000/svg">' +
    '<defs>' +
    '<linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#fef08a"/><stop offset="48%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/>' +
    '</linearGradient>' +
    '<linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#93c5fd"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<g transform="rotate(-2.2 210 62)">' +
    '<rect x="26" y="18" width="368" height="84" rx="20" fill="#090f1d" stroke="#fbbf24" stroke-width="4"/>' +
    '<path d="M56 36 C70 28 84 36 86 50 L54 50 C54 44 55 40 56 36Z" fill="#1e293b" stroke="#0b1020" stroke-width="2"/>' +
    '<rect x="52" y="50" width="38" height="12" rx="4" fill="#0f172a"/>' +
    '<circle cx="63" cy="56" r="3" fill="#fff"/><circle cx="78" cy="56" r="3" fill="#fff"/>' +
    '<text x="234" y="62" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="44" letter-spacing="2" fill="url(#cg)" stroke="#090d16" stroke-width="5" paint-order="stroke">CHOR</text>' +
    '<text x="234" y="92" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="22" letter-spacing="7" fill="url(#pg)" stroke="#090d16" stroke-width="3.5" paint-order="stroke">POLICE HEIST</text>' +
    '</g></svg>';

  function setHudVisible(vis) {
    if (hudWrap) hudWrap.style.display = vis ? '' : 'none';
  }

  function showOverlay(html) {
    ov.innerHTML = html;
    ov.style.display = 'grid';
  }

  function hideOverlay() {
    ov.style.display = 'none';
  }

  function bindOverlayBtn(id, fn) {
    const el = $('#' + id);
    if (el) el.addEventListener('click', () => { sfx.click(); fn(); });
  }

  function menu() {
    state = 'menu';
    setHudVisible(false);
    updateRainAmbience(false);
    if (!G || G.n !== Math.min(LEVELS.length, Math.max(1, me.lvl || 1))) {
      G = genLevel(Math.min(LEVELS.length, Math.max(1, me.lvl || 1)));
    }
    const lbRows = (me.top || []).slice(0, 5).map((r, i) => {
      return '<div class="' + (r.me ? 'me' : '') + '"><span>#' + (i + 1) + ' ' + escapeHtml(r.name) + '</span><span>LVL ' + r.lvl + ' · ★' + r.stars + '</span></div>';
    }).join('');
    const unlockedLvl = Math.min(LEVELS.length, Math.max(1, me.lvl || 1));
    showOverlay(
      '<div class="title-wrap">' +
        LOGO_SVG +
        '<div class="tagline">20-Level Stealth Heist · Grand Edition</div>' +
        '<div class="btn-stack">' +
          '<button class="btn p" id="playBtn">▶ PLAY HEIST · LVL ' + unlockedLvl + '</button>' +
          '<div class="btn-row">' +
            '<button class="btn sm" id="lvlBtn">LEVELS</button>' +
            '<button class="btn sm" id="shopBtn">SHOP ($' + Math.floor(prefs.bank || 0) + ')</button>' +
          '</div>' +
          '<div class="btn-row">' +
            '<button class="btn sm" id="achBtn">TROPHIES</button>' +
            '<button class="btn sm" id="setBtn">SETTINGS</button>' +
          '</div>' +
        '</div>' +
        '<div class="meta-line"><span>★ ' + (me.stars || 0) + '/60</span><span>·</span><span>Today ' + (me.earn || 0) + '/' + (me.cap || 0) + '</span></div>' +
        (lbRows ? '<div class="pn" style="margin-top:12px;padding:12px 14px;max-width:300px"><div class="lb">' + lbRows + '</div></div>' : '') +
        '<div class="hint-line">WASD Move · Shift Sneak · F Dash · Q Coin · G Smoke · E Act</div>' +
      '</div>'
    );
    bindOverlayBtn('playBtn', () => startLevel(unlockedLvl));
    bindOverlayBtn('lvlBtn', levelPanel);
    bindOverlayBtn('shopBtn', shopPanel);
    bindOverlayBtn('achBtn', trophyPanel);
    bindOverlayBtn('setBtn', settingsPanel);
  }

  function levelPanel() {
    const unlocked = Math.max(1, me.lvl || 1);
    const items = LEVELS.map((cfg, i) => {
      const n = i + 1;
      const locked = n > unlocked;
      const st = (me.best && me.best[n]) || 0;
      const starStr = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : '☆☆☆';
      return '<button data-lv="' + n + '" class="' + (n === unlocked ? 'p' : '') + (locked ? ' locked' : '') + '"' + (locked ? ' disabled' : '') + '>' +
        '<b>' + n + '</b>' +
        '<span class="thm">' + cfg.theme + '</span>' +
        '<small>' + starStr + '</small></button>';
    }).join('');
    showOverlay(
      '<div class="pn">' +
        '<h2>Select Heist</h2>' +
        '<p>Choose your building — 4 exterior themes, multi-floor mansions, lasers & safes.</p>' +
        '<div class="lvlsel">' + items + '</div>' +
        '<button class="btn" id="backMenu">← Back</button>' +
      '</div>'
    );
    ov.querySelectorAll('[data-lv]').forEach((b) => {
      b.addEventListener('click', () => {
        const n = Number(b.getAttribute('data-lv'));
        if (n >= 1 && n <= unlocked) {
          sfx.click();
          startLevel(n);
        }
      });
    });
    bindOverlayBtn('backMenu', menu);
  }

  function shopPanel() {
    const bank = Math.floor(prefs.bank || 0);
    const items = UPGRADES.map((u) => {
      const lv = prefs.upgrades[u.id] || 0;
      const maxed = lv >= u.max;
      const cost = upgradeCost(u);
      const pips = Array.from({ length: u.max }, (_, k) => '<i class="' + (k < lv ? 'on' : '') + '"></i>').join('');
      return '<div class="shop-item">' +
        '<div class="shop-info"><b>' + escapeHtml(u.name) + '</b><span>' + escapeHtml(u.desc) + '</span><div class="pips">' + pips + '</div></div>' +
        '<button class="buy-btn" data-up="' + u.id + '"' + (maxed || bank < cost ? ' disabled' : '') + '>' + (maxed ? 'MAX' : '$' + cost) + '</button>' +
      '</div>';
    }).join('');
    showOverlay(
      '<div class="pn">' +
        '<h2>Hideout Gear</h2>' +
        '<p>Spend stolen cash on permanent stealth upgrades. Bank: <b style="color:#fbbf24">$' + bank + '</b></p>' +
        '<div class="shop-list">' + items + '</div>' +
        '<button class="btn" id="backMenu">← Back</button>' +
      '</div>'
    );
    ov.querySelectorAll('[data-up]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-up');
        const u = UPGRADES.find((x) => x.id === id);
        if (!u) return;
        const lv = prefs.upgrades[id] || 0;
        const cost = upgradeCost(u);
        if (lv >= u.max || (prefs.bank || 0) < cost) return;
        prefs.bank -= cost;
        prefs.upgrades[id] = lv + 1;
        savePrefs();
        sfx.buy();
        showToast('Upgraded ' + u.name + ' to Lv ' + (lv + 1) + '!');
        shopPanel();
      });
    });
    bindOverlayBtn('backMenu', menu);
  }

  function trophyPanel() {
    const items = ACHIEVEMENTS.map((a) => {
      const done = !!prefs.achievements[a.id];
      return '<div class="ach-item' + (done ? ' done' : '') + '">' +
        '<div class="ach-ico">' + (done ? a.ico : '🔒') + '</div>' +
        '<div class="ach-info"><b>' + escapeHtml(a.name) + '</b><span>' + escapeHtml(a.desc) + '</span></div>' +
      '</div>';
    }).join('');
    const gotCount = Object.keys(prefs.achievements || {}).length;
    showOverlay(
      '<div class="pn">' +
        '<h2>Trophies (' + gotCount + '/' + ACHIEVEMENTS.length + ')</h2>' +
        '<p>Lifetime loot: <b style="color:#fbbf24">$' + Math.floor(prefs.totalStolen || 0) + '</b> · Ghost Wins: ' + (prefs.ghostWins || 0) + '</p>' +
        '<div class="ach-list">' + items + '</div>' +
        '<button class="btn" id="backMenu">← Back</button>' +
      '</div>'
    );
    bindOverlayBtn('backMenu', menu);
  }

  function settingsPanel() {
    const tog = (id, label, on) =>
      '<div class="set"><span>' + label + '</span><button class="toggle' + (on ? ' on' : '') + '" id="' + id + '"><i></i></button></div>';
    showOverlay(
      '<div class="pn">' +
        '<h2>Settings</h2>' +
        tog('tSfx', 'Sound Effects', prefs.sfx) +
        tog('tAmb', 'Rain Ambience', prefs.ambience) +
        '<div class="set"><span>Master Volume</span><input type="range" id="volRange" min="0" max="1" step="0.05" value="' + prefs.volume + '"></div>' +
        tog('tNight', 'Dynamic Night Lighting', prefs.dayNight) +
        tog('tWeather', 'Weather & Storms', prefs.weather) +
        '<button class="btn" id="backMenu">← Back</button>' +
      '</div>'
    );
    const bindTog = (id, key) => {
      const el = $('#' + id);
      if (!el) return;
      el.addEventListener('click', () => {
        prefs[key] = !prefs[key];
        el.classList.toggle('on', prefs[key]);
        savePrefs();
        sfx.click();
      });
    };
    bindTog('tSfx', 'sfx');
    bindTog('tAmb', 'ambience');
    bindTog('tNight', 'dayNight');
    bindTog('tWeather', 'weather');
    const vr = $('#volRange');
    if (vr) {
      vr.addEventListener('input', () => {
        prefs.volume = Number(vr.value);
        savePrefs();
      });
    }
    bindOverlayBtn('backMenu', menu);
  }

  function renderSafeOverlay() {
    if (!safeGame) return;
    const zStart = (safeGame.target - safeGame.zone * 0.5 + 360) % 360;
    const bgConic = 'conic-gradient(from ' + zStart + 'deg, rgba(52,211,153,0.68) 0deg ' + safeGame.zone + 'deg, transparent ' + safeGame.zone + 'deg 360deg)';
    const pips = [0, 1, 2].map((i) => '<i class="' + (i < safeGame.stage ? 'on' : '') + '"></i>').join('');
    showOverlay(
      '<div class="pn">' +
        '<h2>Crack the Safe</h2>' +
        '<p>Hit SPACE or TAP when the needle crosses the green zone! ($' + safeGame.safe.reward + ')</p>' +
        '<div class="tumblers">' + pips + '</div>' +
        '<div class="safe-dial-wrap" id="safeDial">' +
          '<div class="safe-ring"></div>' +
          '<div class="safe-zone" style="background:' + bgConic + '"></div>' +
          '<div class="safe-needle" id="safeNeedle" style="transform:translate(-50%,-100%) rotate(' + safeGame.angle + 'deg)"></div>' +
          '<div class="safe-core">' + (safeGame.stage + 1) + '/3</div>' +
        '</div>' +
        '<div class="btn-row">' +
          '<button class="btn p sm" id="safeHit">CRACK!</button>' +
          '<button class="btn sm" id="safeCancel">CANCEL</button>' +
        '</div>' +
      '</div>'
    );
    const hit = $('#safeHit');
    if (hit) hit.addEventListener('click', hitSafeDial);
    const dial = $('#safeDial');
    if (dial) dial.addEventListener('click', hitSafeDial);
    bindOverlayBtn('safeCancel', () => closeSafe(false));
  }

  function pause() {
    if (!G || state !== 'play') return;
    state = 'pause';
    G.paused = true;
    showOverlay(
      '<div class="pn">' +
        '<h2>Paused</h2>' +
        '<p>Level ' + G.n + ' · ' + escapeHtml(G.cfg.name) + ' (' + G.cfg.theme.toUpperCase() + ')</p>' +
        '<div class="stats-grid">' +
          '<div><span>Loot</span><b class="gold">' + G.objective.collected + '/' + G.objective.needed + '</b></div>' +
          '<div><span>Safes</span><b>' + G.safesOpened + '/' + (G.cfg.safes || 0) + '</b></div>' +
          '<div><span>Time</span><b>' + fmtTime(G.t) + '</b></div>' +
          '<div><span>Spotted</span><b class="' + (G.spotted ? 'red' : 'grn') + '">' + G.spotted + '</b></div>' +
        '</div>' +
        '<button class="btn p" id="resBtn">▶ Resume</button>' +
        '<div class="btn-row">' +
          '<button class="btn sm" id="rstBtn">↺ Restart</button>' +
          '<button class="btn sm" id="menuBtn">Menu</button>' +
        '</div>' +
      '</div>'
    );
    bindOverlayBtn('resBtn', () => {
      state = 'play';
      G.paused = false;
      hideOverlay();
    });
    bindOverlayBtn('rstBtn', () => startLevel(G.n));
    bindOverlayBtn('menuBtn', menu);
  }

  function lose() {
    if (!G) return;
    state = 'lose';
    setHudVisible(false);
    sfx.lose();
    updateRainAmbience(false);
    const reasons = {
      police: 'Busted by the Patrol Officer!',
      guard: 'Caught by Security!',
      resident: 'The Homeowner Woke Up!',
      dog: 'Cornered by the Guard Dog!',
      laser: 'Tripped a Security Laser!',
    };
    const msg = reasons[G.caughtReason] || 'Spotted in the Act!';
    showOverlay(
      '<div class="pn">' +
        '<div class="busted-tag">BUSTED!</div>' +
        '<h2>Heist Failed</h2>' +
        '<p>' + msg + '</p>' +
        '<div class="stats-grid">' +
          '<div><span>Loot Taken</span><b class="gold">' + G.objective.collected + '/' + G.objective.needed + '</b></div>' +
          '<div><span>Time</span><b>' + fmtTime(G.t) + '</b></div>' +
          '<div><span>Value</span><b class="gold">$' + G.objective.value + '</b></div>' +
          '<div><span>Spotted</span><b class="red">' + G.spotted + '</b></div>' +
        '</div>' +
        '<button class="btn p" id="retryBtn">↺ Retry Level ' + G.n + '</button>' +
        '<button class="btn" id="menuBtn">Back to Title</button>' +
      '</div>'
    );
    bindOverlayBtn('retryBtn', () => startLevel(G.n));
    bindOverlayBtn('menuBtn', menu);
  }

  async function win() {
    if (!G) return;
    state = 'win';
    setHudVisible(false);
    sfx.win();
    updateRainAmbience(false);

    const ghost = G.spotted === 0;
    const fast = G.t <= G.cfg.par;
    const stars = 1 + (ghost ? 1 : 0) + (fast ? 1 : 0);
    const ghostBonus = ghost ? 150 + G.n * 25 : 0;
    const speedBonus = fast ? 100 + G.n * 15 : 0;
    const totalCash = G.objective.value + ghostBonus + speedBonus;

    prefs.bank = (prefs.bank || 0) + totalCash;
    prefs.totalStolen = (prefs.totalStolen || 0) + totalCash;
    unlockAch('first_heist');
    if (ghost) {
      prefs.ghostWins = (prefs.ghostWins || 0) + 1;
      unlockAch('ghost');
    }
    if ((prefs.totalStolen || 0) >= 2500) unlockAch('big_haul');
    if (G.n >= 10) unlockAch('master');
    savePrefs();

    const prevBest = (me.best && me.best[G.n]) || 0;
    if (stars > prevBest) {
      me.stars = (me.stars || 0) + (stars - prevBest);
      if (!me.best) me.best = {};
      me.best[G.n] = stars;
    }
    me.lvl = Math.max(me.lvl || 1, Math.min(LEVELS.length, G.n + 1));

    const finishRes = await api('/api/chor/finish', {
      token,
      level: G.n,
      stars,
      time: Math.floor(G.t),
      loot: G.objective.collected,
      spotted: G.spotted,
    });
    if (finishRes && finishRes.ok) {
      me.lvl = finishRes.lvl;
      me.stars = finishRes.stars;
      me.best = finishRes.best;
      me.earn = finishRes.earn;
    }

    const rewardNote = finishRes && finishRes.reward ? ' · Server +' + finishRes.reward + ' Coins' : '';
    showOverlay(
      '<div class="pn">' +
        '<div class="stars-big">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</div>' +
        '<h2>Clean Getaway!</h2>' +
        '<p>Level ' + G.n + ' · ' + fmtTime(G.t) + ' (Par ' + fmtTime(G.cfg.par) + ')' + rewardNote + '</p>' +
        '<div class="receipt">' +
          '<div><span>Stolen Loot (' + G.objective.collected + ')</span><span>$' + (G.objective.value - G.objective.safeValue) + '</span></div>' +
          '<div><span>Wall Safes (' + G.safesOpened + ')</span><span>$' + G.objective.safeValue + '</span></div>' +
          '<div><span>Ghost Bonus</span><span>' + (ghost ? '+$' + ghostBonus : '—') + '</span></div>' +
          '<div><span>Speed Bonus</span><span>' + (fast ? '+$' + speedBonus : '—') + '</span></div>' +
          '<div class="tot"><span>TOTAL HAUL</span><span>+$' + totalCash + '</span></div>' +
        '</div>' +
        (G.n < LEVELS.length ? '<button class="btn p" id="nextBtn">▶ Next Heist (Lvl ' + (G.n + 1) + ')</button>' : '<button class="btn p" id="nextBtn">🏆 Play Again</button>') +
        '<div class="btn-row">' +
          '<button class="btn sm" id="shopBtn">Shop</button>' +
          '<button class="btn sm" id="menuBtn">Menu</button>' +
        '</div>' +
      '</div>'
    );
    bindOverlayBtn('nextBtn', () => startLevel(G.n < LEVELS.length ? G.n + 1 : 1));
    bindOverlayBtn('shopBtn', shopPanel);
    bindOverlayBtn('menuBtn', menu);
  }

  async function startLevel(n) {
    G = genLevel(n);
    state = 'play';
    safeGame = null;
    hideOverlay();
    setHudVisible(true);
    updateRainAmbience(G.cfg.weather === 'rain' || G.cfg.weather === 'storm');
    updateGadgetBadges();
    const res = await api('/api/chor/start', { level: n });
    if (res && res.ok) token = res.token;
    showToast(G.cfg.brief || G.cfg.name, 2600);
  }

  async function refresh() {
    const res = await api('/api/chor/me');
    if (res && res.ok) me = res;
  }

  /* ---------- Main Animation Loop ---------- */
  function loop(tsMs) {
    if (!lastFrame) lastFrame = tsMs;
    const dt = Math.min(0.05, Math.max(0.001, (tsMs - lastFrame) / 1000));
    lastFrame = tsMs;

    if (state === 'menu') {
      updateShowcase(dt);
    } else if (state === 'play') {
      update(dt);
    } else if (state === 'safe') {
      updateSafe(dt);
    }
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- Keyboard, Touch Joystick & Control Listeners ---------- */
  window.addEventListener('resize', fit);
  window.addEventListener('blur', () => {
    keys = {};
    sneakHeld = false;
    dashHeld = false;
    joy = null;
  });

  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) {
      e.preventDefault();
    }
    if (state === 'safe') {
      if (c === 'Space' || c === 'Enter' || c === 'KeyE') hitSafeDial();
      else if (c === 'Escape') closeSafe(false);
      return;
    }
    if (state === 'play') {
      if ((c === 'KeyE' || c === 'Space') && !keys[c]) interactQueued = true;
      if (c === 'KeyQ' && !keys[c]) coinQueued = true;
      if (c === 'KeyG' && !keys[c]) smokeQueued = true;
      if (c === 'Escape' || c === 'KeyP') pause();
    } else if (state === 'pause' && (c === 'Escape' || c === 'KeyP')) {
      state = 'play';
      if (G) G.paused = false;
      hideOverlay();
    } else if (state === 'menu' && c === 'Enter') {
      startLevel(Math.min(LEVELS.length, Math.max(1, me.lvl || 1)));
    }
    keys[c] = true;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // Remap screen pointer coordinates into stage space (works identically in rotated landscape mode!)
  function toStageXY(clientX, clientY) {
    const rw = window.innerWidth || viewW;
    const rh = window.innerHeight || viewH;
    if (rotateMode) {
      // Stage is rotated +90deg clockwise around center
      const sx = clientY;
      const sy = rw - clientX;
      return { x: sx, y: sy };
    }
    return { x: clientX, y: clientY };
  }

  function updateJoyKnobVisual() {
    if (!joyKnob) return;
    const kx = joy && joy.active ? joy.dx * 34 : 0;
    const ky = joy && joy.active ? joy.dy * 34 : 0;
    joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
  }

  function toggleRotateMode() {
    rotateMode = !rotateMode;
    if (stageEl) stageEl.classList.toggle('rot', rotateMode);
    if (rotBtn) rotBtn.classList.toggle('on', rotateMode);
    // Also try native Fullscreen + Landscape orientation lock when entering rotate mode
    try {
      const docEl = document.documentElement;
      if (rotateMode && docEl && docEl.requestFullscreen && !document.fullscreenElement) {
        docEl.requestFullscreen().catch(() => {});
      } else if (!rotateMode && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      if (rotateMode && screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (e) {}
    joy = null;
    updateJoyKnobVisual();
    fit();
    showToast(rotateMode ? 'Landscape Fullscreen ON' : 'Normal View');
  }

  // Dedicated Left-Hand Virtual Joystick Pad (multi-touch safe)
  if (joyPad) {
    joyPad.addEventListener('pointerdown', (e) => {
      if (state !== 'play') return;
      e.preventDefault();
      e.stopPropagation();
      try { joyPad.setPointerCapture(e.pointerId); } catch (err) {}
      const pt = toStageXY(e.clientX, e.clientY);
      joy = { id: e.pointerId, active: true, floating: false, sx: pt.x, sy: pt.y, dx: 0, dy: 0 };
      updateJoyKnobVisual();
    });
    joyPad.addEventListener('pointermove', (e) => {
      if (!joy || !joy.active || joy.id !== e.pointerId) return;
      const pt = toStageXY(e.clientX, e.clientY);
      const dx = pt.x - joy.sx;
      const dy = pt.y - joy.sy;
      const d = Math.hypot(dx, dy);
      const max = 38;
      joy.dx = d > 2 ? (dx / d) * Math.min(1, d / max) : 0;
      joy.dy = d > 2 ? (dy / d) * Math.min(1, d / max) : 0;
      updateJoyKnobVisual();
    });
    const endPadJoy = (e) => {
      if (joy && joy.id === e.pointerId) {
        joy = null;
        updateJoyKnobVisual();
      }
    };
    joyPad.addEventListener('pointerup', endPadJoy);
    joyPad.addEventListener('pointercancel', endPadJoy);
  }

  // Left-half canvas floating joystick fallback (so touching anywhere on left side steers smoothly)
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play' || joy) return;
    const pt = toStageXY(e.clientX, e.clientY);
    if (pt.x > viewW * 0.62) return; // Reserve right side for running/action thumb
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    joy = { id: e.pointerId, active: true, floating: true, sx: pt.x, sy: pt.y, dx: 0, dy: 0 };
    updateJoyKnobVisual();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!joy || !joy.active || joy.id !== e.pointerId) return;
    const pt = toStageXY(e.clientX, e.clientY);
    const dx = pt.x - joy.sx;
    const dy = pt.y - joy.sy;
    const d = Math.hypot(dx, dy);
    const max = 42;
    joy.dx = d > 2 ? (dx / d) * Math.min(1, d / max) : 0;
    joy.dy = d > 2 ? (dy / d) * Math.min(1, d / max) : 0;
    updateJoyKnobVisual();
  });
  const endJoy = (e) => {
    if (joy && joy.id === e.pointerId) {
      joy = null;
      updateJoyKnobVisual();
    }
  };
  cv.addEventListener('pointerup', endJoy);
  cv.addEventListener('pointercancel', endJoy);

  // Right-Hand Gadget & Action button wiring (multi-touch safe)
  const bindHold = (el, onChange) => {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      onChange(true);
      el.classList.add('on');
    });
    const off = (e) => {
      if (e) e.stopPropagation();
      onChange(false);
      el.classList.remove('on');
    };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
  };
  // Toggle Sneak with tap OR hold Run button smoothly on right thumb
  if (snBtn) {
    snBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sneakHeld = !sneakHeld;
      snBtn.classList.toggle('on', sneakHeld);
      sfx.click();
    });
  }
  bindHold(dashBtn, (v) => (dashHeld = v));
  if (coinBtn) coinBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'play') coinQueued = true; });
  if (smokeBtn) smokeBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'play') smokeQueued = true; });
  if (actBtn) actBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'play') interactQueued = true; });

  const backBtn = $('#back');
  if (backBtn) backBtn.addEventListener('click', () => { sfx.click(); menu(); });
  if (camBtn) {
    camBtn.addEventListener('click', () => {
      camMode = camMode === 'room' ? 'wide' : 'room';
      camBtn.classList.toggle('wide', camMode === 'wide');
      sfx.click();
      showToast(camMode === 'wide' ? 'Full Building Peek' : 'Room Zoom View');
    });
  }
  if (rotBtn) rotBtn.addEventListener('click', () => { sfx.click(); toggleRotateMode(); });
  if (rotBanner) rotBanner.addEventListener('click', () => { sfx.click(); toggleRotateMode(); });

  const lightBtn = $('#lightBtn');
  if (lightBtn) {
    lightBtn.addEventListener('click', () => {
      if (!G) return;
      G.night = !G.night;
      sfx.click();
      showToast(G.night ? 'Night Lighting ON' : 'Daylight Mode ON');
    });
  }
  const muteBtn = $('#muteBtn');
  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      prefs.sfx = !prefs.sfx;
      savePrefs();
      muteBtn.textContent = prefs.sfx ? '🔊' : '🔇';
      if (prefs.sfx) sfx.click();
    });
  }
  const pauseBtn = $('#pauseBtn');
  if (pauseBtn) pauseBtn.addEventListener('click', () => { sfx.click(); pause(); });

  // Headless smoke-test hook preserved for automated verification
  window.__c = {
    gen: (n) => { G = genLevel(n); return G; },
    update: (dt) => update(dt || 0.016),
    state: () => state,
    start: startLevel,
    getG: () => G,
    toggleRotate: toggleRotateMode,
    setCam: (m) => { camMode = m === 'wide' ? 'wide' : 'room'; },
  };

  fit();
  if (!BOOT || !BOOT.test) {
    refresh().then(() => {
      G = genLevel(Math.min(LEVELS.length, Math.max(1, me.lvl || 1)));
      menu();
      requestAnimationFrame(loop);
    });
  } else {
    G = genLevel(1);
  }
}

function page(cfg, boot) {
  const b = Object.assign({ embed: false, test: false }, boot || {});
  return (
    '<!doctype html><html lang="en"><head>' +
    '<meta charset="utf-8"/>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/>' +
    '<title>Chor Police — Grand Heist Edition</title>' +
    '<style>' + CSS + '</style>' +
    '</head><body>' +
    '<div id="stage">' +
      '<canvas id="cv"></canvas>' +
      '<button id="rotBanner" type="button">⟳ Rotate Fullscreen Landscape</button>' +
      '<div id="hudw" class="hud-wrap" style="display:none">' +
        '<div id="roomChip">LIVING · STEP 1/4</div>' +
        '<div class="top-row">' +
          '<div class="left-grp">' +
            '<button class="ib" id="back" title="Menu">⌂</button>' +
            '<div class="card-hud">' +
              '<div class="hud-line1"><span id="hlv">LVL 1</span><span>·</span><span id="htime">0:00</span></div>' +
              '<div class="hud-line2" id="hinfo">LOOT 0/3</div>' +
              '<div class="stamina-row"><span class="stamina-lbl">RUN</span><div class="stamina-track"><i id="stBar"></i></div></div>' +
            '</div>' +
          '</div>' +
          '<div class="right-grp">' +
            '<div class="alert-box">' +
              '<div class="alert-top"><span id="atxt" class="clr">CALM</span></div>' +
              '<div id="ab"><i></i></div>' +
            '</div>' +
            '<button class="ib" id="camBtn" title="Room Zoom / Full Building">👁</button>' +
            '<button class="ib" id="rotBtn" title="Rotate Landscape Fullscreen">⟳</button>' +
            '<button class="ib" id="lightBtn" title="Toggle Lighting">🌙</button>' +
            '<button class="ib" id="muteBtn" title="Mute Audio">🔊</button>' +
            '<button class="ib" id="pauseBtn" title="Pause">⏸</button>' +
          '</div>' +
        '</div>' +
        '<div id="toast"></div>' +
        '<div class="bot-row">' +
          '<div class="joy-pad" id="joyPad">' +
            '<div class="joy-ring"></div>' +
            '<div id="joyKnob">✚</div>' +
            '<span class="joy-lbl">MOVE / TURN</span>' +
          '</div>' +
          '<div class="right-pad">' +
            '<div class="right-util">' +
              '<button class="cbtn util-btn" id="sn"><span>🤫</span><small>SNEAK</small></button>' +
              '<button class="cbtn util-btn" id="coin"><span>🪙</span><small>COIN</small><b class="badge" id="coinCnt">3</b></button>' +
              '<button class="cbtn util-btn" id="smoke"><span>💨</span><small>SMOKE</small><b class="badge" id="smokeCnt">1</b></button>' +
            '</div>' +
            '<div class="right-primary">' +
              '<button class="cbtn act-btn" id="act"><span>✋</span><small>ACT</small></button>' +
              '<button class="cbtn run-btn" id="dash"><span>⚡</span><small>RUN</small></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="ov"></div>' +
    '</div>' +
    '<script>(' + client.toString() + ')(' + JSON.stringify(b) + ');</script>' +
    '</body></html>'
  );
}

module.exports = init;
module.exports._test = { page, client };