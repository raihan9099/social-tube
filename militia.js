'use strict';
/**
 * militia.js — "Sky Militia": a 2D jetpack shooter with real-time 1v1 between users.
 *
 *   require('./militia.js')(app, { requireAuth, findUser, addMoney, walletOf, logActivity, withEmoji, settings });
 *   then open  /militia        (invite links look like /militia?join=ABCD)
 *
 * Optional settings
 *   militiaReward        coins per qualifying win against bots (0 = off, default 0)
 *   militiaOnlineReward  coins per server-verified online 1v1 win (default: 2 x militiaReward)
 *   militiaDebug         true exposes window.__mil in the page for testing
 *   militiaBg            optional map of { canyon, bunker, skyline, rooftops, temple } -> image URL/path
 *                        (auto-detects local files in data/militia-bg/ or public/militia/bg/ as .webp/.png/.jpg;
 *                        falls back seamlessly to built-in layered procedural parallax backgrounds)
 *
 * What it contains
 *   - Server : page + stats + profile (boy/girl + outfit + loadout) + leaderboard, a dependency-free WebSocket
 *              (RFC 6455) with an SSE + POST fallback, matchmaking, private rooms, hit validation, Elo, rewards.
 *              Runs in ONE node process (rooms live in memory). WebSocket auth uses one-time tickets.
 *   - Client : canvas game, dual-stick touch controls, locked landscape, 20 SVG guns, procedural gun audio,
 *              wardrobe, armory, bots (DM / team) and online 1v1 with shooter-side (lag compensated) hit detection.
 *
 * Controls
 *   touch : left stick = move (push up = jetpack) | right stick = aim (push far = fire) | buttons: swap, grenade, reload, GG
 *   PC    : A/D or arrows + W/Space (jetpack) | mouse = aim + fire | Q swap | G grenade | R reload | 1-6 emotes | Esc menu
 *
 * Network protocol (JSON arrays, element 0 = message type)
 *   client -> server : q (quick match)  qc  rc <map> <limit> (create room)  rj <code>  rs <map> <limit>  go  lv  rm (rematch)  pi <ts>
 *   server -> client : hi  mq  ru (room)  st (match start)  rs (resume)  en (result)  ol/oc/or (opponent left/lost/back)  rq  er  po
 *   in a match       : s (state 30 Hz)  f (fire)  g (grenade)  x (explosion fx)  p (pickup)  e (emote)  h (hit on opponent)  d (my death)
 * "What you see is what you hit": the SHOOTER's client tests every bullet/beam against the opponent exactly as it is drawn on the
 * shooter's screen and sends an `h` message; the victim's client applies the damage; the server only validates damage per weapon,
 * a damage-per-second budget and message shapes, relays everything else, keeps the score and decides the winner.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// =====================================================================
// PERSISTENCE
// =====================================================================
const FILE = path.join(__dirname, 'data', 'militia.json');
const DB = { users: {}, prof: {}, on: {} };
try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    DB.users = j.users || {};
    DB.prof = j.prof || {};
    DB.on = j.on || {};
} catch (e) { /* first run */ }
let saveTimer = null;
function saveNow() {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        fs.writeFileSync(FILE + '.tmp', JSON.stringify(DB));
        fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) {
        console.error('[militia] save failed:', e.message);
    }
}
function saveSoon() {
    if (saveTimer)
        return;
    saveTimer = setTimeout(saveNow, 800);
    if (saveTimer.unref)
        saveTimer.unref();
}
process.on('exit', () => {
    if (saveTimer)
        saveNow();
});
const D = MilData();
const X = { addMoney: () => { }, walletOf: () => 0, logActivity: () => { }, reward: 0, onReward: 0, findUser: null, brief: null, chats: null, threadKey: null, bump: null, persistChats: null };
const isBlockedUser = (a, b) => !!(a && b && Array.isArray(a.blocked) && a.blocked.includes(b.username));
function syncChatCards(room, patch) {
    if (!room || !room.chatRefs || !room.chatRefs.length || !X.chats || !X.chats.threads)
        return;
    let dirty = false;
    for (const ref of room.chatRefs) {
        const t = X.chats.threads[ref.key];
        if (!t || !Array.isArray(t.messages))
            continue;
        const msg = t.messages.find((m) => m && m.id === ref.msgId && m.game && m.game.kind === 'militia');
        if (!msg)
            continue;
        Object.assign(msg.game, patch);
        if (typeof X.bump === 'function')
            X.bump(t);
        dirty = true;
    }
    if (dirty && typeof X.persistChats === 'function') {
        try {
            X.persistChats();
        } catch (e) { /* ignore */ }
    }
}
const uname = (u) => String((u && (u.username || u.id)) || 'anon');
const dispName = (u) => String((u && (u.displayName || u.username)) || 'Player').slice(0, 14);
const statOf = (n) => DB.users[n] || { m: 0, w: 0, k: 0, d: 0 };
const onRec = (n, disp) => {
    const r = DB.on[n] || (DB.on[n] = { r: 1000, m: 0, w: 0, l: 0, d: 0, k: 0, x: 0, n: disp || n });
    if (disp)
        r.n = disp;
    return r;
};
const onPub = (n) => {
    const r = DB.on[n];
    return r ? { r: r.r, w: r.w, l: r.l } : null;
};
const today = () => new Date().toISOString().slice(0, 10);
const MAP_SCALE_VALUES = [1, 2, 3, 4];
const cleanMapScale = (v) => { const n = Number(v); return MAP_SCALE_VALUES.includes(n) ? n : 2; };
const bucketHit = {};
function rateOk(key, max, perMs) {
    const now = Date.now(), b = bucketHit[key] || (bucketHit[key] = { n: 0, t: now });
    if (now - b.t > perMs) {
        b.n = 0;
        b.t = now;
    }
    return ++b.n <= max;
}
function readJson(req, cb) {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length)
        return cb(req.body);
    if (req.readableEnded || (req.complete && req.body !== undefined))
        return cb(req.body || {});
    let s = '';
    req.on('data', (d) => {
        s += d;
        if (s.length > 20000)
            req.destroy();
    });
    req.on('end', () => {
        try {
            cb(JSON.parse(s || '{}'));
        } catch (e) {
            cb({});
        }
    });
    req.on('error', () => cb({}));
}
// =====================================================================
// WEBSOCKET (minimal RFC 6455 server: text frames, ping/pong, fragmentation)
// =====================================================================
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', WS_MAX = 16384;
const wsAccept = (key) => crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
function wsFrame(op, payload) {
    const len = payload.length;
    let head;
    if (len < 126) {
        head = Buffer.allocUnsafe(2);
        head[1] = len;
    } else if (len < 65536) {
        head = Buffer.allocUnsafe(4);
        head[1] = 126;
        head.writeUInt16BE(len, 2);
    } else {
        head = Buffer.allocUnsafe(10);
        head[1] = 127;
        head.writeUInt32BE(0, 2);
        head.writeUInt32BE(len, 6);
    }
    head[0] = 0x80 | op;
    return Buffer.concat([head, payload]);
}
function wsServe(socket, onMsg, onClose, onAlive) {
    let buf = Buffer.alloc(0), frag = null, fragLen = 0, closed = false;
    const api = {
        send(str) {
            if (closed || socket.destroyed)
                return;
            try {
                socket.write(wsFrame(1, Buffer.from(str)));
            } catch (e) { /* ignore */ }
        },
        ping() {
            if (closed || socket.destroyed)
                return;
            try {
                socket.write(wsFrame(9, Buffer.alloc(0)));
            } catch (e) { /* ignore */ }
        },
        close(code) {
            if (closed)
                return;
            closed = true;
            try {
                const b = Buffer.alloc(2);
                b.writeUInt16BE(code || 1000, 0);
                socket.write(wsFrame(8, b));
                socket.end();
            } catch (e) { /* ignore */ }
            const t = setTimeout(() => {
                try {
                    socket.destroy();
                } catch (e) { /* ignore */ }
            }, 400);
            if (t.unref)
                t.unref();
        },
        feed(chunk) {
            if (closed)
                return;
            buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
            if (buf.length > WS_MAX * 4)
                return api.close(1009);
            for (;;) {
                if (buf.length < 2)
                    return;
                const b0 = buf[0], b1 = buf[1], fin = !!(b0 & 0x80), op = b0 & 0x0f;
                let len = b1 & 0x7f, off = 2;
                if (!(b1 & 0x80))
                    return api.close(1002); // client frames must be masked
                if (len === 126) {
                    if (buf.length < 4)
                        return;
                    len = buf.readUInt16BE(2);
                    off = 4;
                } else if (len === 127) {
                    if (buf.length < 10)
                        return;
                    if (buf.readUInt32BE(2))
                        return api.close(1009);
                    len = buf.readUInt32BE(6);
                    off = 10;
                }
                if (len > WS_MAX)
                    return api.close(1009);
                if (buf.length < off + 4 + len)
                    return;
                const mask = buf.subarray(off, off + 4), payload = Buffer.allocUnsafe(len);
                for (let i = 0; i < len; i++)
                    payload[i] = buf[off + 4 + i] ^ mask[i & 3];
                buf = buf.subarray(off + 4 + len);
                onAlive();
                if (op === 8)
                    return api.close(1000);
                if (op === 9) {
                    try {
                        socket.write(wsFrame(10, payload));
                    } catch (e) { /* ignore */ }
                    continue;
                }
                if (op === 10)
                    continue;
                if (op === 1 || op === 2 || op === 0) {
                    if (op !== 0) {
                        frag = [];
                        fragLen = 0;
                        frag.isText = op === 1;
                    }
                    if (!frag)
                        return api.close(1002);
                    frag.push(payload);
                    fragLen += len;
                    if (fragLen > WS_MAX)
                        return api.close(1009);
                    if (fin) {
                        const full = frag.length === 1 ? frag[0] : Buffer.concat(frag), txt = frag.isText;
                        frag = null;
                        if (txt)
                            onMsg(full.toString('utf8'));
                    }
                }
            }
        },
    };
    socket.on('data', (c) => api.feed(c));
    socket.on('close', () => {
        closed = true;
        onClose();
    });
    socket.on('error', () => { });
    return api;
}
function wsAttach(server) {
    if (!server || typeof server.on !== 'function' || typeof server.listenerCount !== 'function')
        return false;
    if (server.__milWs)
        return true;
    server.__milWs = true;
    server.on('upgrade', (req, socket, head) => {
        let url;
        try {
            url = new URL(req.url, 'http://x');
        } catch (e) {
            return;
        }
        if (url.pathname !== '/militia/ws') {
            if (server.listenerCount('upgrade') <= 1)
                socket.destroy();
            return;
        }
        handleUpgrade(req, socket, head, url);
    });
    return true;
}
function handleUpgrade(req, socket, head, url) {
    const key = req.headers['sec-websocket-key'], tk = url.searchParams.get('tk'), T = tk && tickets.get(tk);
    let okOrigin = true;
    if (req.headers.origin) {
        try {
            const normHost = (v) => String(v || '').trim().toLowerCase().replace(/:(80|443)$/, '');
            const oh = normHost(new URL(req.headers.origin).host);
            const hh = normHost(req.headers.host);
            const xfh = normHost(String(req.headers['x-forwarded-host'] || '').split(',')[0]);
            okOrigin = (!!hh && oh === hh) || (!!xfh && oh === xfh);
        } catch (e) {
            okOrigin = false;
        }
    }
    if (!key || !T || T.exp < Date.now() || !okOrigin || String(req.headers.upgrade).toLowerCase() !== 'websocket') {
        try {
            socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        } catch (e) { /* ignore */ }
        socket.destroy();
        return;
    }
    tickets.delete(tk);
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n');
    socket.setNoDelay(true);
    socket.setTimeout(0);
    socket.setKeepAlive(true, 20000);
    let conn = null;
    const api = wsServe(socket, (s) => {
        if (conn)
            onClientMessage(conn, s);
    }, () => {
        if (conn)
            connClosed(conn);
    }, () => {
        if (conn)
            conn.last = Date.now();
    });
    conn = makeConn(T.user, 'ws', (s) => api.send(s), () => api.close(1000));
    conn.api = api;
    conn.req = T.req;
    send(conn, ['hi', conn.id, 1]);
    onConnect(conn);
    if (head && head.length)
        api.feed(head);
}
// =====================================================================
// HUB: connections, matchmaking, rooms, relay, validation, ratings
// =====================================================================
const HUB = { conns: new Map(), byCid: new Map(), queue: [], queueScale: new Map(), rooms: new Map(), codes: new Map(), byUser: new Map(), rid: 0, sweep: null };
const tickets = new Map();
const lastClaimOn = {}, dailyOn = {}, pairOn = {};
const CODE_KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const send = (c, arr) => {
    if (c && c.alive) {
        try {
            c.out(JSON.stringify(arr));
        } catch (e) { /* ignore */ }
    }
};
const isNum = (v) => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e6;
const shape = (m, n) => m.length === n && m.every((v, i) => i === 0 || isNum(v));
function makeConn(user, kind, out, closeFn) {
    const name = uname(user), old = HUB.conns.get(name);
    const c = { id: crypto.randomBytes(6).toString('hex'), user, name, disp: dispName(user), kind, out, closeFn, alive: true, last: Date.now(), tok: 240, tAt: Date.now(), api: null, req: null, replaced: false };
    HUB.conns.set(name, c);
    HUB.byCid.set(c.id, c);
    if (old && old !== c) {
        old.replaced = true;
        send(old, ['er', 'dup']);
        try {
            old.closeFn();
        } catch (e) { /* ignore */ }
        HUB.byCid.delete(old.id);
        old.alive = false;
    }
    return c;
}
function connClosed(c) {
    const wasAlive = c.alive;
    c.alive = false;
    HUB.byCid.delete(c.id);
    if (c.replaced || HUB.conns.get(c.name) !== c)
        return;
    HUB.conns.delete(c.name);
    void wasAlive;
    dequeue(c.name);
    const room = HUB.byUser.get(c.name);
    if (!room)
        return;
    const idx = slotOf(room, c.name), slot = room.p[idx];
    if (room.st === 'play' && slot) {
        slot.gone = Date.now();
        slot.conn = null;
        send(connOf(room, 1 - idx), ['oc']);
        clearTimeout(slot.graceT);
        slot.graceT = setTimeout(() => {
            if (slot.gone)
                finish(room, 'forfeit', idx);
        }, 12000);
    } else
        leaveRoom(c.name);
}
function onConnect(c) {
    const room = HUB.byUser.get(c.name);
    if (!room)
        return;
    const idx = slotOf(room, c.name), slot = room.p[idx];
    if (!slot)
        return;
    slot.conn = c;
    if (room.st === 'play') {
        slot.gone = 0;
        clearTimeout(slot.graceT);
        send(connOf(room, 1 - idx), ['or']);
        send(c, ['rs', { you: idx, sc: room.sc, left: Math.max(0, room.t0 + room.time * 1000 - Date.now()) }]);
    } else
        sendRoom(room);
    if (room.st !== 'play' && slot.res && !slot.seen) {
        slot.seen = true;
        send(c, ['en', slot.res]);
    } // the result was missed while offline
}
const slotOf = (room, name) => room.p.findIndex((p) => p && p.name === name);
const connOf = (room, i) => (room.p[i] && room.p[i].conn && room.p[i].conn.alive ? room.p[i].conn : null);
function dequeue(name) {
    const i = HUB.queue.indexOf(name);
    if (i >= 0)
        HUB.queue.splice(i, 1);
    HUB.queueScale.delete(name);
}
function genCode() {
    for (;;) {
        let s = '';
        for (let i = 0; i < 4; i++)
            s += CODE_KEYS[crypto.randomInt(CODE_KEYS.length)];
        if (!HUB.codes.has(s))
            return s;
    }
}
function mkRoom(priv) {
    const room = { id: ++HUB.rid, code: priv ? genCode() : '', p: [null, null], st: 'wait', map: -1, mapScale: 2, limit: 10, time: 240, seed: 0, t0: 0, sc: [0, 0], priv, timer: null, rematch: [false, false], at: Date.now(), chatRefs: [], invitedAt: {} };
    HUB.rooms.set(room.id, room);
    if (priv)
        HUB.codes.set(room.code, room);
    return room;
}
function addPlayer(room, c) {
    const idx = room.p[0] ? 1 : 0;
    room.p[idx] = { name: c.name, disp: c.disp, user: c.user, prof: D.cleanProf(DB.prof[c.name]), conn: c, gone: 0, graceT: null, deadAt: 0, bucket: 320, bAt: Date.now() };
    HUB.byUser.set(c.name, room);
    room.at = Date.now();
    return idx;
}
function sendRoom(room) {
    for (let i = 0; i < 2; i++) {
        const o = room.p[1 - i];
        send(connOf(room, i), ['ru', { code: room.code, you: i, map: room.map, mapScale: room.mapScale, limit: room.limit, priv: room.priv, opp: o ? { n: o.disp } : null }]);
    }
}
function destroyRoom(room) {
    clearTimeout(room.timer);
    if (room.st === 'wait')
        syncChatCards(room, { status: 'cancelled' });
    for (const s of room.p)
        if (s) {
            clearTimeout(s.graceT);
            if (HUB.byUser.get(s.name) === room)
                HUB.byUser.delete(s.name);
        }
    HUB.rooms.delete(room.id);
    if (room.code)
        HUB.codes.delete(room.code);
}
function leaveRoom(name) {
    const room = HUB.byUser.get(name);
    if (!room)
        return;
    const idx = slotOf(room, name);
    if (idx < 0) {
        HUB.byUser.delete(name);
        return;
    }
    if (room.st === 'play')
        finish(room, 'forfeit', idx);
    const slot = room.p[idx], opp = room.p[1 - idx];
    clearTimeout(slot && slot.graceT);
    room.p[idx] = null;
    HUB.byUser.delete(name);
    if (!opp) {
        destroyRoom(room);
        return;
    }
    send(connOf(room, 1 - idx), ['ol']);
    if (!room.p[0]) {
        room.p[0] = room.p[1];
        room.p[1] = null;
    } // the remaining player becomes host
    if (room.st !== 'play') {
        room.st = 'wait';
        room.rematch = [false, false];
        room.at = Date.now();
        sendRoom(room);
    }
}
function queueUp(c, mapScale) {
    leaveRoom(c.name);
    dequeue(c.name);
    HUB.queue.push(c.name);
    HUB.queueScale.set(c.name, cleanMapScale(mapScale));
    send(c, ['mq', HUB.queue.length]);
    while (HUB.queue.length >= 2) {
        const a = HUB.queue.shift(), b = HUB.queue.shift(), ca = HUB.conns.get(a), cb = HUB.conns.get(b);
        const scaleA = HUB.queueScale.get(a) || 2;
        if (!ca || a === b) {
            HUB.queueScale.delete(a);
            if (cb)
                HUB.queue.unshift(b);
            continue;
        }
        if (!cb) {
            HUB.queueScale.delete(b);
            HUB.queue.unshift(a);
            continue;
        }
        HUB.queueScale.delete(a);
        HUB.queueScale.delete(b);
        const room = mkRoom(false);
        room.mapScale = scaleA; // the first player in the queue defines the quick-match arena size.
        addPlayer(room, ca);
        addPlayer(room, cb);
        startMatch(room);
    }
    for (const n of HUB.queue)
        send(HUB.conns.get(n), ['mq', HUB.queue.length]);
}
function createRoom(c, map, limit, mapScale) {
    leaveRoom(c.name);
    dequeue(c.name);
    const room = mkRoom(true);
    room.map = Math.max(-1, Math.min(D.MAPS.length - 1, map | 0));
    room.mapScale = cleanMapScale(mapScale);
    room.limit = [5, 10, 15, 25].indexOf(limit | 0) >= 0 ? limit | 0 : 10;
    addPlayer(room, c);
    sendRoom(room);
}
function joinRoom(c, code) {
    const room = HUB.codes.get(code);
    if (!room)
        return send(c, ['er', 'nocode']);
    if (room.p.some((p) => p && p.name === c.name))
        return send(c, ['er', 'self']);
    if (room.st === 'play')
        return send(c, ['er', 'busy']);
    if (room.p[0] && room.p[1])
        return send(c, ['er', 'full']);
    leaveRoom(c.name);
    dequeue(c.name);
    addPlayer(room, c);
    room.st = 'wait';
    sendRoom(room);
}
function startMatch(room) {
    room.st = 'play';
    room.seed = crypto.randomBytes(4).readUInt32BE(0) >>> 1;
    room.sc = [0, 0];
    room.rematch = [false, false];
    room.t0 = Date.now() + 3200;
    room.mapIdx = room.map < 0 ? crypto.randomInt(D.MAPS.length) : room.map;
    room.at = Date.now();
    for (const s of room.p) {
        s.deadAt = 0;
        s.bucket = 320;
        s.bAt = Date.now();
        s.gone = 0;
        s.res = null;
        s.seen = true;
    }
    for (let i = 0; i < 2; i++) {
        const o = room.p[1 - i];
        send(connOf(room, i), ['st', { seed: room.seed, map: room.mapIdx, mapScale: room.mapScale, limit: room.limit, time: room.time, you: i, cd: 3, opp: { n: o.disp, p: o.prof } }]);
    }
    syncChatCards(room, { status: 'playing', map: room.mapIdx, mapScale: room.mapScale, kills: room.limit });
    clearTimeout(room.timer);
    room.timer = setTimeout(() => finish(room, 'time'), 3200 + room.time * 1000 + 1500);
    try {
        X.logActivity(room.p[0].conn && room.p[0].conn.req, room.p[0].user, 'militia_match', room.p[0].name + ' vs ' + room.p[1].name);
    } catch (e) { /* ignore */ }
}
function eloDelta(ra, rb, sa) {
    const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
    return Math.round(24 * (sa - ea));
}
function rewardFor(room, idx, secs) {
    const rw = X.onReward;
    if (!(rw > 0))
        return 0;
    const me = room.p[idx], opp = room.p[1 - idx], now = Date.now(), day = today();
    if (!me || !opp || secs < 45 || room.sc[idx] < 3)
        return 0;
    const dk = me.name + day, pk = [me.name, opp.name].sort().join('|') + day;
    if (now - (lastClaimOn[me.name] || 0) < 60000 || (dailyOn[dk] || 0) >= 10 || (pairOn[pk] || 0) >= 3)
        return 0;
    try {
        X.addMoney(me.user, rw);
    } catch (e) {
        return 0;
    }
    lastClaimOn[me.name] = now;
    dailyOn[dk] = (dailyOn[dk] || 0) + 1;
    pairOn[pk] = (pairOn[pk] || 0) + 1;
    try {
        X.logActivity(me.conn && me.conn.req, me.user, 'militia_online_win', 'reward ' + rw);
    } catch (e) { /* ignore */ }
    return rw;
}
function finish(room, why, forfeit) {
    if (room.st !== 'play')
        return;
    room.st = 'done';
    clearTimeout(room.timer);
    room.at = Date.now();
    const a = room.p[0], b = room.p[1];
    if (!a || !b)
        return;
    const secs = Math.max(0, Math.round((Date.now() - room.t0) / 1000));
    let w = -1;
    if (forfeit === 0 || forfeit === 1)
        w = 1 - forfeit;
    else if (room.sc[0] > room.sc[1])
        w = 0;
    else if (room.sc[1] > room.sc[0])
        w = 1;
    const A = onRec(a.name, a.disp), B = onRec(b.name, b.disp), rated = secs >= 20;
    const dA = rated ? eloDelta(A.r, B.r, w === 0 ? 1 : w === 1 ? 0 : 0.5) : 0;
    if (rated) {
        A.r = Math.max(100, A.r + dA);
        B.r = Math.max(100, B.r - dA);
        A.m++;
        B.m++;
        A.k += room.sc[0];
        B.k += room.sc[1];
        A.x += room.sc[1];
        B.x += room.sc[0];
        if (w === 0) {
            A.w++;
            B.l++;
        } else if (w === 1) {
            B.w++;
            A.l++;
        } else {
            A.d++;
            B.d++;
        }
    }
    saveSoon();
    syncChatCards(room, { status: 'done', winnerName: w === 0 ? a.disp : w === 1 ? b.disp : 'Draw', score: room.sc.slice() });
    for (let i = 0; i < 2; i++) {
        const s = room.p[i], reward = w === i ? rewardFor(room, i, secs) : 0, R = i === 0 ? A : B;
        let money = 0;
        try {
            money = X.walletOf(s.user);
        } catch (e) { /* ignore */ }
        s.res = { w, sc: room.sc, why, secs, you: i, reward, money, rt: R.r, dr: i === 0 ? dA : -dA };
        s.seen = !!(s.conn && s.conn.alive);
        send(s.conn, ['en', s.res]);
    }
}
function setRoom(c, map, limit, mapScale) {
    const room = HUB.byUser.get(c.name);
    if (!room || room.st !== 'wait' || slotOf(room, c.name) !== 0)
        return;
    room.map = Math.max(-1, Math.min(D.MAPS.length - 1, map | 0));
    room.mapScale = cleanMapScale(mapScale);
    if ([5, 10, 15, 25].indexOf(limit | 0) >= 0)
        room.limit = limit | 0;
    syncChatCards(room, { map: room.map, mapScale: room.mapScale, kills: room.limit });
    sendRoom(room);
}
function hostStart(c) {
    const room = HUB.byUser.get(c.name);
    if (!room || room.st !== 'wait' || slotOf(room, c.name) !== 0 || !room.p[1])
        return;
    startMatch(room);
}
function rematch(c) {
    const room = HUB.byUser.get(c.name), idx = room ? slotOf(room, c.name) : -1;
    if (!room || room.st !== 'done' || idx < 0 || !room.p[1 - idx])
        return;
    room.rematch[idx] = true;
    send(connOf(room, 1 - idx), ['rq']);
    if (room.rematch[0] && room.rematch[1])
        startMatch(room);
}
function onHit(room, idx, m) {
    // ['h', dmg, wid, kx, ky, hs]  sent by the shooter; the shooter's client decides hits on what it sees
    const slot = room.p[idx], dmg = m[1], wid = m[2] | 0, now = Date.now();
    if (!(dmg > 0) || !(m.length === 6) || !isNum(m[3]) || !isNum(m[4]))
        return;
    const maxHit = wid === 20 ? 110 : D.WEAPONS[wid] ? D.WEAPONS[wid].maxHit : 0;
    if (!maxHit || dmg > maxHit)
        return;
    slot.bucket = Math.min(320, slot.bucket + (now - slot.bAt) * 0.26);
    slot.bAt = now; // ~260 damage per second budget
    if (slot.bucket < dmg * 0.9)
        return;
    slot.bucket -= dmg;
    const clip = (v) => Math.max(-1200, Math.min(1200, Math.round(v)));
    send(connOf(room, 1 - idx), ['h', Math.round(dmg * 10) / 10, wid, clip(m[3]), clip(m[4]), m[5] ? 1 : 0]);
}
function onDeath(room, idx, m) {
    // ['d', wid, x, y, dropWid, suicide]  sent by the victim
    const slot = room.p[idx], now = Date.now();
    if (!shape(m, 6) || now < room.t0 - 200 || now - slot.deadAt < 1800)
        return;
    slot.deadAt = now;
    if (!m[5])
        room.sc[1 - idx]++;
    send(connOf(room, 1 - idx), m);
    if (room.sc[1 - idx] >= room.limit)
        finish(room, 'limit');
}
const RELAY = { s: 12, f: 9, g: 7, x: 4, p: 2, e: 2 };
function dispatch(c, m, raw) {
    const t = m[0], now = Date.now();
    switch (t) {
        case 'pi':
            send(c, ['po', m[1], now]);
            return;
        case 'q':
            queueUp(c, m[1]);
            return;
        case 'qc':
            dequeue(c.name);
            return;
        case 'rc':
            createRoom(c, m[1], m[2], m[3]);
            return;
        case 'rj':
            joinRoom(c, String(m[1] || '').toUpperCase().slice(0, 4));
            return;
        case 'rs':
            setRoom(c, m[1], m[2], m[3]);
            return;
        case 'go':
            hostStart(c);
            return;
        case 'lv':
            dequeue(c.name);
            leaveRoom(c.name);
            return;
        case 'rm':
            rematch(c);
            return;
        default: break;
    }
    const room = HUB.byUser.get(c.name);
    if (!room || room.st !== 'play')
        return;
    const idx = slotOf(room, c.name);
    if (idx < 0)
        return;
    if (RELAY[t]) {
        if (t === 's' ? !(shape(m, 11) || shape(m, 12)) : !shape(m, RELAY[t]))
            return;
        if (t === 'e') {
            const sl = room.p[idx];
            if (!(m[1] >= 0 && m[1] <= 5) || now - (sl.emAt || 0) < 900)
                return;
            sl.emAt = now;
        }
        const o = connOf(room, 1 - idx);
        if (o)
            o.out(raw);
    } else if (t === 'h')
        onHit(room, idx, m);
    else if (t === 'd')
        onDeath(room, idx, m);
}
function onClientMessage(c, raw) {
    if (typeof raw !== 'string' || raw.length > 1500 || !c.alive)
        return;
    const now = Date.now();
    c.tok = Math.min(300, c.tok + (now - c.tAt) * 0.3);
    c.tAt = now;
    c.last = now;
    if (c.tok < 1)
        return;
    c.tok -= 1;
    let m;
    try {
        m = JSON.parse(raw);
    } catch (e) {
        return;
    }
    if (!Array.isArray(m) || typeof m[0] !== 'string')
        return;
    dispatch(c, m, raw);
}
// =====================================================================
// HTTP ROUTES
// =====================================================================
let wsReady = false;
function init(app, deps) {
    const Dp = deps || {}, SETTINGS = Dp.settings || {};
    const requireAuth = Dp.requireAuth || ((req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Login required' })));
    const withEmoji = typeof Dp.withEmoji === 'function' ? Dp.withEmoji : ((s) => s);
    if (typeof Dp.addMoney === 'function')
        X.addMoney = Dp.addMoney;
    if (typeof Dp.walletOf === 'function')
        X.walletOf = Dp.walletOf;
    if (typeof Dp.logActivity === 'function')
        X.logActivity = Dp.logActivity;
    if (typeof Dp.findUser === 'function')
        X.findUser = Dp.findUser;
    if (typeof Dp.brief === 'function')
        X.brief = Dp.brief;
    if (Dp.chats && Dp.chats.threads)
        X.chats = Dp.chats;
    if (typeof Dp.threadKey === 'function')
        X.threadKey = Dp.threadKey;
    if (typeof Dp.bump === 'function')
        X.bump = Dp.bump;
    if (typeof Dp.persistChats === 'function')
        X.persistChats = Dp.persistChats;
    if (Dp.httpServer && !wsReady)
        wsReady = wsAttach(Dp.httpServer);
    X.reward = Number(SETTINGS.militiaReward) || 0;
    X.onReward = Number(SETTINGS.militiaOnlineReward) || X.reward * 2;
    const lastClaim = {}, daily = {};
    if (!HUB.sweep) {
        HUB.sweep = setInterval(() => {
            const now = Date.now();
            for (const c of HUB.conns.values()) {
                if (c.kind === 'ws') {
                    if (now - c.last > 45000) {
                        try {
                            c.closeFn();
                        } catch (e) { /* ignore */ }
                    } else if (c.api)
                        c.api.ping();
                }
            }
            for (const r of HUB.rooms.values())
                if (now - r.at > (r.st === 'play' ? 900000 : 600000))
                    destroyRoom(r);
            for (const [k, t] of tickets)
                if (t.exp < now)
                    tickets.delete(k);
            const day = today();
            if (day !== HUB.day) {
                HUB.day = day;
                for (const k of Object.keys(dailyOn))
                    delete dailyOn[k];
                for (const k of Object.keys(pairOn))
                    delete pairOn[k];
                for (const k of Object.keys(bucketHit))
                    delete bucketHit[k];
            }
        }, 15000);
        if (HUB.sweep.unref)
            HUB.sweep.unref();
    }
    const BG_DIRS = [path.join(__dirname, 'data', 'militia-bg'), path.join(__dirname, 'public', 'militia', 'bg')];
    const BG_EXTS = ['webp', 'png', 'jpg', 'jpeg'];
    const BG_MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
    const BG_KEYS = new Set(D.MAPS.map((m) => String(m.name || '').toLowerCase()).filter(Boolean));
    function resolveCustomBgFile(rawName) {
        const clean = path.basename(String(rawName || ''));
        const m = /^([a-z0-9_-]+)\.(webp|png|jpe?g)$/i.exec(clean);
        if (!m)
            return null;
        const key = m[1].toLowerCase(), ext = m[2].toLowerCase();
        if (!BG_KEYS.has(key) || !BG_MIME[ext])
            return null;
        for (const dir of BG_DIRS) {
            const fp = path.join(dir, clean);
            const resolved = path.resolve(fp);
            const base = path.resolve(dir) + path.sep;
            if (!resolved.startsWith(base))
                continue;
            try {
                if (fs.existsSync(resolved) && fs.statSync(resolved).isFile())
                    return { file: resolved, mime: BG_MIME[ext] };
            } catch (e) { /* ignore */ }
        }
        return null;
    }
    function scanCustomBgs(settings) {
        const out = {};
        const custom = settings && typeof settings.militiaBg === 'object' ? settings.militiaBg : null;
        for (const key of BG_KEYS) {
            if (custom && typeof custom[key] === 'string' && custom[key].trim()) {
                const u = custom[key].trim();
                if (/^(https?:\/\/|\/)/i.test(u)) {
                    out[key] = u;
                    continue;
                }
            }
            for (const ext of BG_EXTS) {
                if (resolveCustomBgFile(key + '.' + ext)) {
                    out[key] = '/militia/bg/' + key + '.' + ext;
                    break;
                }
            }
        }
        return out;
    }
    app.get('/militia/bg/:name', (req, res) => {
        const raw = String((req.params && req.params.name) || '');
        const hit = resolveCustomBgFile(raw);
        if (hit) {
            res.set('Content-Type', hit.mime);
            res.set('Cache-Control', 'public, max-age=86400');
            return res.sendFile(hit.file);
        }
        const sm = /^([a-z0-9_-]+)\.svg$/i.exec(path.basename(raw));
        if (sm && BG_KEYS.has(sm[1].toLowerCase())) {
            const svg = MAP_SVG.get(sm[1].toLowerCase());
            if (svg) {
                res.set('Content-Type', 'image/svg+xml; charset=utf-8');
                res.set('Cache-Control', 'public, max-age=86400');
                return res.send(svg);
            }
        }
        return res.status(404).end();
    });
    const cleanCode = (raw) => {
        const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return /^[A-HJ-NP-Z2-9]{4}$/.test(s) ? s : null;
    };
    app.get('/militia/join/:code', requireAuth, (req, res) => {
        const code = cleanCode(req.params.code);
        const emb = req.query && req.query.embed === '1' ? '&embed=1' : '';
        res.redirect(code ? '/militia?join=' + code + emb : '/militia' + (emb ? '?embed=1' : ''));
    });
    app.get('/militia/:code', requireAuth, (req, res, next) => {
        const code = cleanCode(req.params.code);
        if (!code)
            return next();
        const emb = req.query && req.query.embed === '1' ? '&embed=1' : '';
        res.redirect('/militia?join=' + code + emb);
    });
    app.get('/militia', requireAuth, (req, res) => {
        try {
            if (!wsReady)
                wsReady = wsAttach(req.socket && req.socket.server);
            if (typeof Dp.logActivity === 'function')
                Dp.logActivity(req, req.user, 'page_view', 'militia');
            const q = req.query || {}, me = uname(req.user);
            const jn = cleanCode(q.join || q.game);
            let toTarget = null;
            if (q.to && X.findUser && X.chats && X.threadKey) {
                const other = X.findUser(String(q.to).trim());
                if (other && uname(other) !== me && !other.banned && !isBlockedUser(req.user, other) && !isBlockedUser(other, req.user)) {
                    const key = X.threadKey(req.user.username, other.username);
                    const tr = X.chats.threads[key];
                    if (tr && tr.friends)
                        toTarget = { u: other.username, n: dispName(other) };
                }
            }
            const rawMap = q.map != null && q.map !== '' ? Number(q.map) : NaN;
            const preMap = Number.isFinite(rawMap) ? Math.max(-1, Math.min(D.MAPS.length - 1, rawMap | 0)) : null;
            const rawKills = q.kills != null && q.kills !== '' ? (Number(q.kills) | 0) : 0;
            const preKills = [5, 10, 15, 25].indexOf(rawKills) >= 0 ? rawKills : null;
            const boot = {
                name: dispName(req.user),
                embed: q.embed === '1',
                reward: X.reward,
                stats: statOf(me),
                prof: DB.prof[me] ? D.cleanProf(DB.prof[me]) : null,
                onl: onPub(me),
                ws: wsReady,
                join: jn,
                to: toTarget,
                map: preMap,
                kills: preKills,
                bgs: scanCustomBgs(SETTINGS),
                canChat: !!(X.chats && X.findUser && X.threadKey && X.bump && X.persistChats),
                debug: !!SETTINGS.militiaDebug,
            };
            res.type('html').set('Cache-Control', 'no-store').send(withEmoji(page(SETTINGS, boot)));
        } catch (e) {
            console.error('[militia] page:', e);
            res.status(500).type('text').send('Militia page error: ' + e.message);
        }
    });
    app.get('/api/militia/friends', requireAuth, (req, res) => {
        try {
            if (!X.chats || !X.chats.threads || !X.findUser)
                return res.json({ ok: true, friends: [] });
            const me = req.user, list = [];
            for (const [k, t] of Object.entries(X.chats.threads)) {
                if (!t || !t.friends)
                    continue;
                const parts = k.split('|');
                if (!parts.includes(me.username))
                    continue;
                const otherName = parts.find((p) => p !== me.username);
                const other = otherName ? X.findUser(otherName) : null;
                if (!other || other.banned || isBlockedUser(me, other) || isBlockedUser(other, me))
                    continue;
                const b = typeof X.brief === 'function' ? X.brief(other, me, t) : null;
                const lastMsg = Array.isArray(t.messages) && t.messages.length ? t.messages[t.messages.length - 1] : null;
                const lastTime = lastMsg ? (lastMsg.t || 0) : (t.created || 0);
                list.push({
                    u: other.username,
                    n: (b && b.title) || dispName(other),
                    av: (b && b.avatar) || '',
                    on: !!(b && b.online),
                    mil: HUB.conns.has(uname(other)),
                    t: lastTime,
                });
            }
            list.sort((a, b) => ((b.mil ? 2 : 0) - (a.mil ? 2 : 0)) || ((b.on ? 1 : 0) - (a.on ? 1 : 0)) || (b.t - a.t));
            res.json({ ok: true, friends: list });
        } catch (e) {
            console.error('[militia] friends:', e);
            res.json({ ok: true, friends: [] });
        }
    });
    app.post('/api/militia/invite', requireAuth, (req, res) => {
        const me = req.user, meName = uname(me);
        if (!rateOk('inv' + meName, 20, 60000))
            return res.status(429).json({ error: 'Slow down a little' });
        if (!X.chats || !X.findUser || !X.threadKey || !X.bump || !X.persistChats)
            return res.status(501).json({ error: 'Chat invite is not connected' });
        readJson(req, (b) => {
            try {
                const other = X.findUser(String((b && b.to) || '').trim());
                if (!other || other.id === me.id || other.banned)
                    return res.status(404).json({ error: 'Friend not found' });
                if (isBlockedUser(me, other) || isBlockedUser(other, me))
                    return res.status(403).json({ error: "You can't message this person" });
                const key = X.threadKey(me.username, other.username);
                const t = X.chats.threads[key];
                if (!t || !t.friends)
                    return res.status(403).json({ error: 'Connect as friends in chat first' });
                const code = cleanCode(b && b.code);
                const room = code ? HUB.codes.get(code) : HUB.byUser.get(meName);
                if (!room || !room.priv || room.st !== 'wait' || slotOf(room, meName) < 0)
                    return res.status(409).json({ error: 'Create a waiting room first' });
                const now = Date.now();
                if (room.invitedAt[other.username] && now - room.invitedAt[other.username] < 8000)
                    return res.status(429).json({ error: 'Invite already sent just now' });
                if (slotOf(room, meName) === 0) {
                    if (b && b.map != null && b.map !== '')
                        room.map = Math.max(-1, Math.min(D.MAPS.length - 1, Number(b.map) | 0));
                    if (b && [5, 10, 15, 25].indexOf(Number(b.kills) | 0) >= 0)
                        room.limit = Number(b.kills) | 0;
                    if (b && b.mapScale != null)
                        room.mapScale = cleanMapScale(b.mapScale);
                    sendRoom(room);
                }
                const msg = {
                    id: crypto.randomBytes(6).toString('hex'),
                    from: me.username,
                    t: now,
                    game: {
                        kind: 'militia',
                        id: room.code,
                        map: room.map,
                        mapScale: room.mapScale,
                        kills: room.limit,
                        status: 'waiting',
                        fromName: dispName(me),
                    },
                };
                if (!Array.isArray(t.messages))
                    t.messages = [];
                t.messages.push(msg);
                if (t.messages.length > 1000)
                    t.messages = t.messages.slice(-1000);
                X.bump(t);
                X.persistChats();
                room.chatRefs.push({ key, msgId: msg.id });
                room.invitedAt[other.username] = now;
                room.at = now;
                try {
                    X.logActivity(req, me, 'militia_invite', 'to ' + other.username + ' room ' + room.code);
                } catch (e) { /* ignore */ }
                res.json({ ok: true, code: room.code, to: other.username, name: dispName(other), msgId: msg.id });
            } catch (e) {
                console.error('[militia] invite:', e);
                res.status(500).json({ error: e.message || 'Could not send invite' });
            }
        });
    });
    app.get('/api/militia/stats', requireAuth, (req, res) => {
        res.json({ ok: true, stats: statOf(uname(req.user)), online: onPub(uname(req.user)) });
    });
    app.post('/api/militia/profile', requireAuth, (req, res) => {
        const me = uname(req.user);
        if (!rateOk('pf' + me, 40, 60000))
            return res.status(429).json({ error: 'slow down' });
        readJson(req, (b) => {
            const prof = D.cleanProf(b && b.p ? b.p : b);
            DB.prof[me] = prof;
            saveSoon();
            res.json({ ok: true, prof });
        });
    });
    app.get('/api/militia/top', requireAuth, (req, res) => {
        const top = Object.keys(DB.on).map((k) => DB.on[k]).filter((r) => r.m >= 1).sort((a, b) => b.r - a.r).slice(0, 10).map((r) => ({ n: String(r.n).slice(0, 14), r: r.r, w: r.w, l: r.l }));
        res.json({ ok: true, top });
    });
    // matches vs bots run in the browser, so rewards are small, capped and rate limited
    app.post('/api/militia/result', requireAuth, (req, res) => {
        readJson(req, (b) => {
            try {
                const me = req.user, mn = uname(me);
                const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
                const bots = num(b.bots, 0, 7), secs = num(b.secs, 0, 1200), kills = num(b.kills, 0, 100), deaths = num(b.deaths, 0, 200);
                const diff = ['easy', 'normal', 'hard'].includes(b.diff) ? b.diff : 'normal', win = !!b.win;
                const s = DB.users[mn] || (DB.users[mn] = { m: 0, w: 0, k: 0, d: 0 });
                if (secs >= 20) {
                    s.m++;
                    if (win)
                        s.w++;
                    s.k += kills;
                    s.d += deaths;
                    saveSoon();
                }
                let reward = 0;
                const now = Date.now(), dk = mn + today();
                if (X.reward > 0 && win && bots >= 2 && secs >= 90 && now - (lastClaim[mn] || 0) >= 120000 && (daily[dk] || 0) < 10) {
                    reward = Math.round(X.reward * ({ easy: 1, normal: 1.5, hard: 2 })[diff]);
                    X.addMoney(me, reward);
                    lastClaim[mn] = now;
                    daily[dk] = (daily[dk] || 0) + 1;
                    X.logActivity(req, me, 'militia_win', 'reward ' + reward);
                }
                res.json({ ok: true, reward, money: X.walletOf(me), stats: s });
            } catch (e) {
                console.error('[militia] result:', e);
                res.status(500).json({ error: e.message });
            }
        });
    });
    // ---- realtime: ticket for WebSocket, SSE stream + POST uplink as the fallback
    app.post('/api/militia/net/ticket', requireAuth, (req, res) => {
        const me = uname(req.user);
        if (!rateOk('tk' + me, 30, 60000))
            return res.status(429).json({ error: 'slow down' });
        const tk = crypto.randomBytes(14).toString('hex');
        tickets.set(tk, { user: req.user, req, exp: Date.now() + 30000 });
        res.json({ ok: true, tk, ws: wsReady });
    });
    app.get('/api/militia/net/stream', requireAuth, (req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 1500\n\n');
        if (req.socket) {
            req.socket.setNoDelay(true);
            req.socket.setTimeout(0);
        }
        const write = (s) => {
            try {
                res.write('data: ' + s + '\n\n');
                if (typeof res.flush === 'function')
                    res.flush();
            } catch (e) { /* ignore */ }
        };
        const c = makeConn(req.user, 'sse', write, () => {
            try {
                res.end();
            } catch (e) { /* ignore */ }
        });
        c.req = req;
        send(c, ['hi', c.id, 0]);
        onConnect(c);
        const hb = setInterval(() => {
            try {
                res.write(': hb\n\n');
                if (typeof res.flush === 'function')
                    res.flush();
            } catch (e) { /* ignore */ }
        }, 15000);
        if (hb.unref)
            hb.unref();
        req.on('close', () => {
            clearInterval(hb);
            connClosed(c);
        });
    });
    app.post('/api/militia/net/send', requireAuth, (req, res) => {
        readJson(req, (b) => {
            const c = HUB.byCid.get(String(b && b.c));
            if (!c || !c.alive || c.name !== uname(req.user) || !Array.isArray(b.m))
                return res.status(200).json({ ok: false });
            for (const m of b.m.slice(0, 40)) {
                try {
                    onClientMessage(c, JSON.stringify(m));
                } catch (e) { /* ignore bad message */ }
            }
            res.json({ ok: true });
        });
    });
    console.log('[militia] ready. open /militia');
}
// =====================================================================
// DATA  (shared by the server for validation and by the browser)
// =====================================================================
function MilData() {
    const mk = (k, n, tier, cls, o) => Object.assign({
        k, n, tier, cls, dmg: 10, rate: 0.1, mag: 30, reload: 1.5, spd: 1000, spread: 0.03, pel: 1, life: 0.9, len: 24,
        rec: 12, hs: 1.6, grav: 0, pref: 320, rng: 650, rank: 2, pw: 3, col: '#fff3b0', bw: 2.4,
    }, o);
    // 20 weapons: 10 standard (tier 1) + 10 high level (tier 2, only found on the map)
    const WEAPONS = [
        // ---------------- standard ----------------
        mk('pistol', 'Pistol', 1, 'Sidearm', { dmg: 16, rate: 0.26, mag: 12, reload: 1.0, spread: 0.02, len: 14, rec: 10, rank: 0, rng: 560, pw: 0 }),
        mk('revolver', 'Revolver', 1, 'Sidearm', { dmg: 36, rate: 0.52, mag: 6, reload: 1.9, spd: 1250, spread: 0.012, life: 1.0, len: 18, rec: 40, rank: 1, pref: 420, rng: 760, pw: 2, col: '#ffe08a', bw: 3 }),
        mk('uzi', 'Micro Uzi', 1, 'SMG', { dmg: 8, rate: 0.065, mag: 40, reload: 1.5, spread: 0.09, life: 0.7, len: 18, rec: 9, rank: 2, pref: 240, rng: 520 }),
        mk('smg', 'SMG', 1, 'SMG', { dmg: 10, rate: 0.08, mag: 32, reload: 1.5, spd: 1050, spread: 0.055, life: 0.8, len: 24, rec: 10, rank: 2.2, pref: 290, rng: 600 }),
        mk('carbine', 'Carbine', 1, 'Rifle', { dmg: 9, rate: 0.085, mag: 30, reload: 1.6, spd: 1200, spread: 0.03, life: 0.95, len: 28, rec: 10, rank: 2.6, pref: 380, rng: 720 }),
        mk('ak', 'AK-47', 1, 'Rifle', { dmg: 13, rate: 0.1, mag: 30, reload: 1.7, spd: 1100, spread: 0.05, life: 0.9, len: 30, rec: 13, rank: 3, pref: 340, rng: 680 }),
        mk('shotgun', 'Pump Shotgun', 1, 'Shotgun', { dmg: 9, rate: 0.85, mag: 6, reload: 2.0, spd: 950, spread: 0.2, pel: 8, life: 0.32, len: 32, rec: 90, rank: 2.5, pref: 170, rng: 280, col: '#ffd27a' }),
        mk('dbl', 'Double Barrel', 1, 'Shotgun', { dmg: 11, rate: 0.45, mag: 2, reload: 1.8, spd: 920, spread: 0.26, pel: 10, life: 0.3, len: 30, rec: 110, rank: 2.7, pref: 150, rng: 260, pw: 2, col: '#ffd27a' }),
        mk('hunter', 'Hunting Rifle', 1, 'Rifle', { dmg: 54, rate: 0.8, mag: 5, reload: 2.0, spd: 1900, spread: 0.004, life: 1.0, len: 40, rec: 60, rank: 2.8, pref: 560, rng: 1000, pw: 2, bw: 3 }),
        mk('crossbow', 'Crossbow', 1, 'Special', { dmg: 50, rate: 0.9, mag: 4, reload: 1.7, spd: 1400, spread: 0, life: 1.4, len: 30, rec: 8, grav: 380, rank: 2.4, pref: 420, rng: 800, pw: 2, bolt: true, col: '#e8d9b0', bw: 3 }),
        // ---------------- high level ----------------
        mk('dmr', 'Marksman Rifle', 2, 'Rifle', { dmg: 30, rate: 0.32, mag: 10, reload: 1.9, spd: 2000, spread: 0.006, life: 1.0, len: 36, rec: 22, rank: 3.2, pref: 520, rng: 950, pw: 1, bw: 3 }),
        mk('sniper', 'Heavy Sniper', 2, 'Sniper', { dmg: 95, rate: 1.2, mag: 5, reload: 2.4, spd: 2600, spread: 0, life: 1.1, len: 44, rec: 80, rank: 3.6, pref: 650, rng: 1150, pw: 1, bw: 3.6 }),
        mk('minigun', 'Minigun', 2, 'Heavy', { dmg: 6, rate: 0.045, mag: 150, reload: 3.5, spd: 1150, spread: 0.1, life: 0.8, len: 30, rec: 5, spin: 0.55, rank: 3.8, pref: 360, rng: 700, pw: 1 }),
        mk('rocket', 'Rocket Launcher', 2, 'Launcher', { dmg: 0, blast: 95, br: 110, rate: 1.3, mag: 2, reload: 2.6, spd: 650, spread: 0.01, life: 2.5, len: 36, rec: 100, rocket: true, rank: 3.5, pref: 420, rng: 700, pw: 1, col: '#ffb347' }),
        mk('gl', 'Grenade Launcher', 2, 'Launcher', { dmg: 0, blast: 80, br: 95, rate: 0.8, mag: 4, reload: 2.4, spd: 640, spread: 0.02, life: 2.2, len: 28, rec: 60, grav: 900, lob: true, fuse: 1.8, rank: 3.3, pref: 380, rng: 620, pw: 1 }),
        mk('plasma', 'Plasma Rifle', 2, 'Energy', { dmg: 17, rate: 0.11, mag: 36, reload: 1.9, spd: 1050, spread: 0.03, life: 0.9, len: 28, rec: 6, energy: true, col: '#7dd3fc', rank: 3.4, pref: 360, rng: 700, pw: 1, bw: 4 }),
        mk('laser', 'Laser Rifle', 2, 'Energy', { dmg: 5, rate: 0.035, mag: 80, reload: 2.2, spread: 0.004, hitscan: true, rng2: 950, len: 30, rec: 2, col: '#fb7185', rank: 3.6, pref: 380, rng: 760, pw: 1, bw: 2 }),
        mk('rail', 'Railgun', 2, 'Energy', { dmg: 100, rate: 1.6, mag: 2, reload: 3.0, spread: 0, hitscan: true, pierce: true, rng2: 1800, len: 40, rec: 90, col: '#a5b4fc', rank: 3.9, pref: 600, rng: 1200, pw: 0.6, bw: 5 }),
        mk('flame', 'Flamethrower', 2, 'Heavy', { dmg: 3.2, rate: 0.03, mag: 120, reload: 2.8, spd: 780, spread: 0.16, life: 0.34, len: 26, rec: 3, flame: true, rank: 3.1, pref: 140, rng: 230, pw: 1, col: '#ff9d2e' }),
        mk('autosg', 'Auto Shotgun', 2, 'Shotgun', { dmg: 7, rate: 0.17, mag: 12, reload: 2.3, spd: 900, spread: 0.16, pel: 6, life: 0.3, len: 34, rec: 45, rank: 3.3, pref: 190, rng: 300, pw: 1, col: '#ffd27a' }),
    ];
    const WID = {};
    WEAPONS.forEach((w, i) => {
        w.id = i;
        WID[w.k] = i;
        w.maxHit = Math.ceil(Math.max(w.dmg * w.pel * w.hs, w.blast || 0) * 1.15) + 4;
    });
    const mp = (a) => a.map((r) => ({ x: r[0], y: r[1], w: r[2], h: r[3] }));
    const MAPS = [
        {
            name: 'Canyon', w: 3200, h: 1600, verb: 0.5,
            theme: { sky: ['#4db8ff', '#d9f3ff'], far: '#8fb4d6', near: '#6e9bbd', rock: '#7a5a40', top: '#5cb040' },
            plats: mp([[0, 1500, 3200, 100], [180, 1260, 420, 28], [720, 1070, 360, 28], [1180, 1320, 300, 28], [1520, 930, 420, 28], [1700, 1210, 380, 28], [2180, 1060, 360, 28], [2520, 1290, 430, 28], [2760, 860, 300, 28], [300, 820, 380, 28], [1100, 660, 320, 28], [2000, 620, 340, 28], [60, 1040, 140, 28], [3020, 1100, 140, 28], [1000, 1390, 60, 110], [2230, 1390, 60, 110], [1560, 1390, 100, 110]]),
        },
        {
            name: 'Bunker', w: 2800, h: 1400, night: true, verb: 0.2,
            theme: { sky: ['#0b1330', '#2a3764'], far: '#1d2a52', near: '#162040', rock: '#3a4358', top: '#68748f' },
            plats: mp([[0, 1300, 2800, 100], [150, 1100, 500, 28], [2150, 1100, 500, 28], [900, 1150, 1000, 28], [400, 880, 380, 28], [2020, 880, 380, 28], [1000, 800, 800, 28], [100, 640, 300, 28], [2400, 640, 300, 28], [1150, 540, 500, 28], [1350, 1180, 100, 120], [700, 1020, 160, 28], [1940, 1020, 160, 28]]),
        },
        {
            name: 'Skyline', w: 3600, h: 1800, verb: 0.35,
            theme: { sky: ['#ff9a5a', '#ffe1ac'], far: '#e58a6a', near: '#c96f5f', rock: '#5a4a52', top: '#e2a14a' },
            plats: mp([[0, 1700, 3600, 100], [150, 1480, 400, 28], [700, 1300, 300, 28], [1150, 1480, 350, 28], [1600, 1250, 420, 28], [2150, 1480, 350, 28], [2650, 1300, 300, 28], [3050, 1480, 400, 28], [400, 1050, 350, 28], [1000, 900, 400, 28], [1700, 800, 300, 28], [2300, 950, 400, 28], [2900, 1050, 350, 28], [700, 650, 300, 28], [1500, 520, 500, 28], [2500, 640, 300, 28], [200, 780, 200, 28], [3200, 780, 200, 28]]),
        },
        {
            name: 'Rooftops', w: 3000, h: 1500, night: true, verb: 0.3,
            theme: { sky: ['#140b2e', '#5b2a6e'], far: '#2a1950', near: '#1d1239', rock: '#2b2f45', top: '#f472b6' },
            plats: mp([[0, 1400, 3000, 100], [160, 1050, 320, 350], [620, 880, 300, 520], [1120, 1150, 260, 250], [1500, 820, 380, 580], [2050, 1000, 300, 400], [2520, 760, 340, 640], [380, 690, 260, 28], [1060, 640, 300, 28], [1960, 610, 280, 28], [2400, 480, 240, 28], [700, 420, 260, 28], [1520, 430, 420, 28], [80, 860, 140, 28], [2860, 1100, 120, 28]]),
        },
        {
            name: 'Temple', w: 3000, h: 1700, verb: 0.4,
            theme: { sky: ['#7fd1a8', '#eaf9c9'], far: '#5aa17f', near: '#3f8363', rock: '#5b5143', top: '#4caf50' },
            plats: mp([[0, 1600, 3000, 100], [200, 1400, 420, 28], [760, 1230, 360, 28], [1320, 1400, 360, 28], [1840, 1230, 360, 28], [2380, 1400, 420, 28], [460, 1030, 300, 28], [1050, 880, 340, 28], [1620, 1030, 340, 28], [2180, 880, 300, 28], [120, 780, 260, 28], [700, 650, 300, 28], [1300, 560, 400, 28], [2000, 650, 300, 28], [2620, 780, 260, 28], [1450, 1500, 100, 100], [880, 1500, 80, 100], [2060, 1500, 80, 100]]),
        },
    ];
    const WARD = {
        skins: ['#f7d6bd', '#f0c29b', '#d9a377', '#b97c52', '#8a5738', '#5f3b25'],
        hairColors: ['#17171c', '#4a2c17', '#8a5a2b', '#d6a94c', '#b8442b', '#9ca3af', '#7c3aed', '#ec4899'],
        colors: ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7', '#14b8a6', '#ec4899', '#84cc16', '#f97316', '#e5e7eb'],
        jets: [
            { n: 'Steel', c: '#6b7280', f: ['#fff3b0', '#ff9d2e'] }, { n: 'Gold', c: '#c9a227', f: ['#fff7c2', '#ffb703'] },
            { n: 'Crimson', c: '#b91c1c', f: ['#ffe0b2', '#ff5a36'] }, { n: 'Cobalt', c: '#1d4ed8', f: ['#e0f2fe', '#38bdf8'] },
            { n: 'Emerald', c: '#047857', f: ['#ecfccb', '#4ade80'] }, { n: 'Violet', c: '#6d28d9', f: ['#f5d0fe', '#c084fc'] },
        ],
        heads: ['None', 'Helmet', 'Cap', 'Bandana', 'Beret', 'Headset', 'Goggles'],
        hair: { m: ['Short', 'Spiky', 'Buzz', 'Mohawk', 'Curly', 'Slick'], f: ['Ponytail', 'Bob', 'Long', 'Braid', 'Bun', 'Pixie'] },
        outfits: {
            m: [
                { n: 'Recruit', st: 'camo', top: '#55683f', bot: '#3f4e2e', tr: '#2b3620', bt: 'pants' },
                { n: 'Shadow', st: 'armor', top: '#272d3a', bot: '#1a1f2a', tr: '#4b5568', bt: 'pants' },
                { n: 'Desert', st: 'camo', top: '#bfa174', bot: '#947b54', tr: '#6f5c3d', bt: 'pants' },
                { n: 'Arctic', st: 'arctic', top: '#e8f0f8', bot: '#a9bdd6', tr: '#5f7fab', bt: 'pants' },
                { n: 'Street', st: 'hoodie', top: '#3b4454', bot: '#27456e', tr: '#aab2c0', bt: 'pants' },
                { n: 'Pilot', st: 'suit', top: '#e8761f', bot: '#e8761f', tr: '#fde68a', bt: 'pants' },
                { n: 'Cyber', st: 'cyber', top: '#171c38', bot: '#0f1330', tr: '#22d3ee', bt: 'pants' },
                { n: 'Royal', st: 'royal', top: '#8f1d2c', bot: '#262c4a', tr: '#fbbf24', bt: 'pants' },
            ],
            f: [
                { n: 'Recruit', st: 'camo', top: '#5b7a55', bot: '#3f5a3a', tr: '#f9a8d4', bt: 'pants' },
                { n: 'Shadow', st: 'armor', top: '#2b2535', bot: '#1c1824', tr: '#a78bfa', bt: 'pants' },
                { n: 'Desert', st: 'camo', top: '#c9a97a', bot: '#a8875c', tr: '#7a5f3a', bt: 'shorts' },
                { n: 'Arctic', st: 'arctic', top: '#f1f6fb', bot: '#b9cbe0', tr: '#7a9bc4', bt: 'pants' },
                { n: 'Street', st: 'hoodie', top: '#a64d79', bot: '#2f3e66', tr: '#fbcfe8', bt: 'skirt' },
                { n: 'Pilot', st: 'suit', top: '#ec6a52', bot: '#ec6a52', tr: '#ffe4b5', bt: 'pants' },
                { n: 'Cyber', st: 'cyber', top: '#1b1740', bot: '#120f33', tr: '#f472b6', bt: 'skirt' },
                { n: 'Royal', st: 'royal', top: '#6d1f5c', bot: '#2a2450', tr: '#fcd34d', bt: 'skirt' },
            ],
        },
    };
    // starting loadout choices: primary (slot 2) and sidearm (slot 1)
    const LOADOUT = { primary: [WID.uzi, WID.smg, WID.carbine, WID.ak, WID.shotgun, WID.dbl, WID.hunter, WID.crossbow], side: [WID.pistol, WID.revolver] };
    // defaults: one for boys, one for girls
    const DEF = {
        m: { g: 'm', s: 0, c: 0, h: 0, hc: 1, k: 1, hd: 0, j: 0, a: WID.ak, b: WID.pistol },
        f: { g: 'f', s: 0, c: 6, h: 0, hc: 2, k: 1, hd: 0, j: 3, a: WID.ak, b: WID.pistol },
    };
    function cleanProf(p) {
        p = p || {};
        const g = p.g === 'f' ? 'f' : 'm', d = DEF[g];
        const ri = (v, n, dv) => {
            v = Math.floor(Number(v));
            return v >= 0 && v < n ? v : dv;
        };
        const a = Math.floor(Number(p.a)), b = Math.floor(Number(p.b));
        return {
            g, s: ri(p.s, WARD.outfits[g].length, d.s), c: ri(p.c, WARD.colors.length, d.c), h: ri(p.h, WARD.hair[g].length, d.h),
            hc: ri(p.hc, WARD.hairColors.length, d.hc), k: ri(p.k, WARD.skins.length, d.k), hd: ri(p.hd, WARD.heads.length, 0),
            j: ri(p.j, WARD.jets.length, d.j), a: LOADOUT.primary.indexOf(a) >= 0 ? a : d.a, b: LOADOUT.side.indexOf(b) >= 0 ? b : d.b,
        };
    }
    function randLook(i) {
        const g = Math.random() < 0.5 ? 'm' : 'f', R = (n) => (Math.random() * n) | 0;
        return cleanProf({ g, s: R(8), c: i == null ? R(10) : i % 10, h: R(6), hc: R(8), k: R(6), hd: R(7), j: R(6), a: LOADOUT.primary[R(8)], b: 0 });
    }
    function mulberry(a) {
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    return {
        WEAPONS, WID, MAPS, WARD, LOADOUT, DEF, cleanProf, randLook, mulberry,
        BOTNAMES: ['Viper', 'Ghost', 'Raptor', 'Nova', 'Blaze', 'Hawk', 'Rogue', 'Titan'],
        TIER_COL: { 1: '#7dd3fc', 2: '#fbbf24' },
    };
}
// =====================================================================
// ENGINE  (simulation; runs in the browser and is unit-testable in Node)
// =====================================================================
function MilEngine(D) {
    const PW = 20, PH = 40, G = 1500, PI2 = Math.PI * 2;
    const WP = D.WEAPONS, MAPS = D.MAPS, WARD = D.WARD, PRIMARY = D.LOADOUT.primary, BOTNAMES = D.BOTNAMES;
    const EXPL = { id: 20, n: 'Grenade' };
    const wname = (id) => (id === 20 ? 'Grenade' : WP[id] ? WP[id].n : '');
    const rnd = (a, b) => a + Math.random() * (b - a);
    const clampf = (v, a, b) => (v < a ? a : v > b ? b : v);
    const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const angDiff = (a, b) => {
        let d = b - a;
        while (d > Math.PI)
            d -= PI2;
        while (d < -Math.PI)
            d += PI2;
        return d;
    };
    const r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
    function moveBody(b, dt, plats, M) {
        b.hitX = false;
        b.x += b.vx * dt;
        for (let i = 0; i < plats.length; i++) {
            const p = plats[i];
            if (!hit(b, p))
                continue;
            if (b.vx > 0)
                b.x = p.x - b.w;
            else if (b.vx < 0)
                b.x = p.x + p.w;
            else
                continue;
            b.vx = 0;
            b.hitX = true;
        }
        if (b.x < 0) {
            b.x = 0;
            b.vx = 0;
            b.hitX = true;
        }
        if (b.x + b.w > M.w) {
            b.x = M.w - b.w;
            b.vx = 0;
            b.hitX = true;
        }
        b.y += b.vy * dt;
        b.grounded = false;
        b.hitCeil = false;
        for (let i = 0; i < plats.length; i++) {
            const p = plats[i];
            if (!hit(b, p))
                continue;
            if (b.vy > 0) {
                b.y = p.y - b.h;
                b.grounded = true;
            } else if (b.vy < 0) {
                b.y = p.y + p.h;
                b.hitCeil = true;
            } else
                continue;
            b.vy = 0;
        }
        if (b.y < 0) {
            b.y = 0;
            if (b.vy < 0)
                b.vy = 0;
            b.hitCeil = true;
        }
        if (b.y > M.h + 200) {
            b.y = M.h - 200;
            b.vy = 0;
        }
    }
    // ray vs box: distance along (dx,dy) where the ray first enters the box, Infinity if none within maxT
    function rayBox(ox, oy, dx, dy, b, maxT) {
        let t0 = 0, t1 = maxT;
        if (dx > -1e-9 && dx < 1e-9) {
            if (ox < b.x || ox > b.x + b.w)
                return Infinity;
        } else {
            let a = (b.x - ox) / dx, c = (b.x + b.w - ox) / dx;
            if (a > c) {
                const t = a;
                a = c;
                c = t;
            }
            if (a > t0)
                t0 = a;
            if (c < t1)
                t1 = c;
            if (t0 > t1)
                return Infinity;
        }
        if (dy > -1e-9 && dy < 1e-9) {
            if (oy < b.y || oy > b.y + b.h)
                return Infinity;
        } else {
            let a = (b.y - oy) / dy, c = (b.y + b.h - oy) / dy;
            if (a > c) {
                const t = a;
                a = c;
                c = t;
            }
            if (a > t0)
                t0 = a;
            if (c < t1)
                t1 = c;
            if (t0 > t1)
                return Infinity;
        }
        return t0;
    }
    function rayWorld(plats, ox, oy, dx, dy, maxT) {
        let best = maxT;
        for (let i = 0; i < plats.length; i++) {
            const t = rayBox(ox, oy, dx, dy, plats[i], best);
            if (t < best)
                best = t;
        }
        return best;
    }
    function create(cfg) {
        const baseMap = MAPS[(((cfg.map | 0) % MAPS.length) + MAPS.length) % MAPS.length];
        const mapScale = [1, 2, 3, 4].includes(Number(cfg.mapScale)) ? Number(cfg.mapScale) : 2;
        const M = mapScale === 1 ? baseMap : Object.assign({}, baseMap, {
            w: Math.round(baseMap.w * mapScale), h: Math.round(baseMap.h * mapScale), scale: mapScale,
            plats: baseMap.plats.map((p) => ({ x: p.x * mapScale, y: p.y * mapScale, w: p.w * mapScale, h: p.h * mapScale }))
        });
        const plats = M.plats, tdm = cfg.mode === 'tdm', online = !!cfg.online;
        const skill = ({ easy: 0.35, normal: 0.6, hard: 0.85 })[cfg.diff] || 0.6;
        const seed = (cfg.seed != null ? cfg.seed : Math.random() * 4294967296) >>> 0;
        const R = D.mulberry(seed);
        const E = {
            map: M, mapScale, W: M.w, H: M.h, cfg, seed, t: 0, mt: 0, over: false, winner: '', winId: -1, winTeam: -1, winIdx: -2, overAt: 0,
            players: [], bullets: [], nades: [], beams: [], booms: [], pickups: [], feed: [], events: [],
            input: { mx: 0, jet: false, ax: 1, ay: 0, fire: false, swap: false, nade: false, reload: false },
            teamScore: [0, 0], nextId: 1, WP, online, out: [], clock: 0, freeze: online ? (cfg.online.cd || 0) : 0, lastCd: -1,
            net: online ? { buf: [], off: null, delay: 100, snaps: 0, hpLock: 0, t0: 0, tick: 0, lastTs: -1 } : null,
            hitAcc: { d: 0, w: 0, kx: 0, ky: 0, hs: 0 }, pcap: 600, pickSeq: 5000, stats: { shots: 0, hits: 0, dmg: 0 }, lastSay: -9,
        };
        const byId = (id) => E.players.find((p) => p.id === id);
        const ts = () => Math.round(E.clock - E.net.t0);
        // ---------------- particles (typed arrays, no GC) ----------------
        const PCAP = 700, P = { x: new Float32Array(PCAP), y: new Float32Array(PCAP), vx: new Float32Array(PCAP), vy: new Float32Array(PCAP), l: new Float32Array(PCAP), m: new Float32Array(PCAP), s: new Float32Array(PCAP), g: new Float32Array(PCAP), c: new Uint8Array(PCAP), cols: [], n: 0 };
        const pmap = {};
        E.P = P;
        function cidx(c) {
            let i = pmap[c];
            if (i === undefined) {
                i = P.cols.length;
                P.cols.push(c);
                pmap[c] = i;
            }
            return i;
        }
        function spark(x, y, n, col, spd, g, life) {
            const ci = cidx(col), cap = Math.min(PCAP, E.pcap);
            for (let i = 0; i < n && P.n < cap; i++) {
                const a = Math.random() * PI2, s = (0.2 + Math.random() * 0.8) * (spd || 200), k = P.n++;
                P.x[k] = x;
                P.y[k] = y;
                P.vx[k] = Math.cos(a) * s;
                P.vy[k] = Math.sin(a) * s - 40;
                P.l[k] = P.m[k] = life || 0.3 + Math.random() * 0.5;
                P.s[k] = 1.5 + Math.random() * 2;
                P.g[k] = g == null ? 600 : g;
                P.c[k] = ci;
            }
        }
        function updateParts(dt) {
            for (let i = 0; i < P.n;) {
                P.l[i] -= dt;
                if (P.l[i] <= 0) {
                    const k = --P.n;
                    P.x[i] = P.x[k];
                    P.y[i] = P.y[k];
                    P.vx[i] = P.vx[k];
                    P.vy[i] = P.vy[k];
                    P.l[i] = P.l[k];
                    P.m[i] = P.m[k];
                    P.s[i] = P.s[k];
                    P.g[i] = P.g[k];
                    P.c[i] = P.c[k];
                    continue;
                }
                P.vy[i] += P.g[i] * dt;
                P.x[i] += P.vx[i] * dt;
                P.y[i] += P.vy[i] * dt;
                i++;
            }
        }
        E.spark = spark;
        // ---------------- spawn points ----------------
        const spawns = [];
        for (const p of plats) {
            if (p.w < 140)
                continue;
            const ks = p.w > 800 ? [0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92] : [0.2, 0.5, 0.8];
            for (const k of ks) {
                const b = { x: p.x + p.w * k - PW / 2, y: p.y - PH - 1, w: PW, h: PH };
                if (!plats.some((q) => hit(b, q)))
                    spawns.push({ x: b.x, y: b.y });
            }
        }
        E.spawns = spawns;
        // ---------------- players ----------------
        function mk(name, isBot, idx, team, look) {
            const lk = tdm ? Object.assign({}, look, { c: team }) : look;
            return {
                id: E.nextId++, idx, name, team, look: lk, color: WARD.colors[lk.c],
                bot: isBot ? { t: 0, skill, strafe: 1, burst: 0.8, pause: 0, err: 0, lx: 0, lt: 0, jetT: 0, away: 0, awayDir: 1, nadeCD: 3 + Math.random() * 3, target: null, goal: null } : null,
                x: 0, y: 0, ox: 0, oy: 0, w: PW, h: PH, vx: 0, vy: 0, hp: 100, armor: 0, fuel: 100, fuelDelay: 0,
                slots: [lk.b, lk.a], ammo: [WP[lk.b].mag, WP[lk.a].mag], cur: 1, cool: 0, reload: 0, nades: 2, aim: 0, face: 1, dry: 0,
                dead: true, respawn: 0.01, inv: 0, kills: 0, deaths: 0, deathN: 0, jetting: false, grounded: false, run: 0, spin: 0, flash: 0, em: 0, emT: 0,
                inp: { mx: 0, jet: false, ax: 1, ay: 0, fire: false, swap: false, nade: false, reload: false },
                hitX: false, hitCeil: false, remote: false, vis: true,
            };
        }
        const myLook = D.cleanProf(cfg.look);
        if (online) {
            const you = cfg.online.you | 0, pl = [null, null];
            pl[you] = mk(cfg.name || 'You', false, you, you, myLook);
            pl[1 - you] = mk(cfg.online.opp.n || 'Rival', false, 1 - you, 1 - you, D.cleanProf(cfg.online.opp.look));
            pl[1 - you].remote = true;
            E.players.push(pl[0], pl[1]);
            E.me = pl[you];
            E.opp = pl[1 - you];
        } else {
            const total = 1 + Math.max(1, Math.min(7, cfg.bots | 0));
            E.players.push(mk(cfg.name || 'You', !!cfg.allBots, 0, 0, myLook));
            for (let i = 1; i < total; i++)
                E.players.push(mk(BOTNAMES[(i - 1) % BOTNAMES.length], true, i, tdm ? (i % 2 === 1 ? 1 : 0) : i, D.randLook(i)));
            E.me = E.players[0];
        }
        if (!E.me.bot)
            E.me.inp = E.input;
        if (!tdm)
            E.players.forEach((p) => {
                p.team = p.id;
            });
        function spawnPlayer(p, at) {
            let best = at || null;
            if (!best) {
                let bd = -1;
                for (let i = 0; i < 7; i++) {
                    const s = spawns[(Math.random() * spawns.length) | 0];
                    let md = 1e9;
                    for (const q of E.players) {
                        if (q.dead || q === p)
                            continue;
                        md = Math.min(md, Math.hypot(q.x - s.x, q.y - s.y));
                    }
                    if (md > bd) {
                        bd = md;
                        best = s;
                    }
                }
            }
            p.x = p.ox = best.x;
            p.y = p.oy = best.y;
            p.vx = p.vy = 0;
            p.hp = 100;
            p.armor = 0;
            p.fuel = 100;
            p.slots = [p.look.b, p.bot ? PRIMARY[(Math.random() * PRIMARY.length) | 0] : p.look.a];
            p.ammo = [WP[p.slots[0]].mag, WP[p.slots[1]].mag];
            p.cur = 1;
            p.cool = 0;
            p.reload = 0;
            p.nades = 2;
            p.spin = 0;
            p.dead = false;
            p.inv = 2;
            p.jetting = false;
            p.vis = true;
            spark(p.x + 10, p.y + 20, 16, p.color, 260, 0);
            E.events.push({ t: 'spawn', x: p.x, y: p.y, id: p.id });
        }
        if (online) {
            const a = spawns[Math.floor(R() * spawns.length)];
            let b = spawns[0], bd = -1;
            for (const s of spawns) {
                const d = Math.hypot(s.x - a.x, s.y - a.y);
                if (d > bd) {
                    bd = d;
                    b = s;
                }
            }
            spawnPlayer(E.players[0], a);
            spawnPlayer(E.players[1], b);
            E.opp.slots = [E.opp.look.b, E.opp.look.a];
            E.opp.cur = 1;
        } else
            E.players.forEach((p) => spawnPlayer(p));
        // ---------------- pickups (rolled from the shared seed so both online players agree) ----------------
        const POOL = [[], [], []];
        WP.forEach((w) => {
            if (w.pw > 0)
                POOL[w.tier].push(w);
        });
        function pickWeapon(rf, tier) {
            const pool = POOL[tier];
            let tot = 0;
            for (const w of pool)
                tot += w.pw;
            let x = rf() * tot;
            for (const w of pool) {
                x -= w.pw;
                if (x <= 0)
                    return w.id;
            }
            return pool[pool.length - 1].id;
        }
        function rollPickup(k) {
            const rf = D.mulberry((seed ^ Math.imul(k.id + 1, 2654435761) ^ Math.imul(k.n + 1, 40503)) >>> 0);
            if (k.power)
                return { type: 'weapon', wp: pickWeapon(rf, 2) };
            const x = rf();
            if (x < 0.28)
                return { type: 'health' };
            if (x < 0.42)
                return { type: 'armor' };
            if (x < 0.55)
                return { type: 'nade' };
            if (x < 0.6)
                return { type: 'weapon', wp: pickWeapon(rf, 2) };
            return { type: 'weapon', wp: pickWeapon(rf, 1) };
        }
        const shuf = spawns.slice();
        for (let i = shuf.length - 1; i > 0; i--) {
            const j = Math.floor(R() * (i + 1)), t = shuf[i];
            shuf[i] = shuf[j];
            shuf[j] = t;
        }
        const spots = shuf.slice(0, Math.min(12, shuf.length));
        const byY = spots.map((s, i) => i).sort((a, b) => spots[a].y - spots[b].y);
        spots.forEach((s, i) => {
            const k = { id: i, x: s.x + 1, y: s.y + PH - 18, w: 18, h: 18, vx: 0, vy: 0, type: 'health', wp: 0, on: true, home: true, power: byY.indexOf(i) < 3, n: 0, respawn: 0, life: 1e9, noPick: 0, grounded: false };
            const r = rollPickup(k);
            k.type = r.type;
            k.wp = r.wp || 0;
            E.pickups.push(k);
        });
        function dropWeapon(x, y, wid, id) {
            if (wid == null || wid <= 0)
                return;
            const pid = id != null ? id : ++E.pickSeq;
            E.pickups.push({ id: pid, x, y, w: 18, h: 18, vx: ((pid * 7919) % 121) - 60, vy: -200, type: 'weapon', wp: wid, on: true, home: false, power: false, n: 0, respawn: 0, life: 25, noPick: 0.8, grounded: false });
        }
        // ---------------- targeting helpers ----------------
        const TL = [];
        function targets(p) {
            TL.length = 0;
            if (online) {
                if (p === E.me) {
                    const o = E.opp;
                    if (o.vis && !o.dead && o.inv <= 0)
                        TL.push(o);
                }
                return TL;
            }
            for (let i = 0; i < E.players.length; i++) {
                const q = E.players[i];
                if (q.dead || q === p || q.inv > 0 || q.team === p.team)
                    continue;
                TL.push(q);
            }
            return TL;
        }
        const MZ = { x: 0, y: 0, ca: 0, sa: 0 }, HS = { x: 0, y: 0 };
        function muzzle(p, w) {
            const cx = p.x + 10, cy = p.y + 16, ca = Math.cos(p.aim), sa = Math.sin(p.aim), md = 8 + w.len;
            let t = rayWorld(plats, cx, cy, ca, sa, md);
            t = t < md ? Math.max(0, t - 2) : md;
            MZ.x = cx + ca * t;
            MZ.y = cy + sa * t;
            MZ.ca = ca;
            MZ.sa = sa;
        }
        // ---------------- damage ----------------
        function flushHits() {
            const a = E.hitAcc;
            if (a.d > 0)
                E.out.push(['h', r1(a.d), a.w, r0(a.kx), r0(a.ky), a.hs ? 1 : 0]);
            a.d = 0;
            a.kx = 0;
            a.ky = 0;
            a.hs = 0;
        }
        // owner hit q for amt.  Online: only my hits on the opponent count, decided here ("what you see is what you hit").
        function dealHit(owner, q, amt, w, kx, ky, hs) {
            if (online) {
                if (owner !== E.me || q !== E.opp)
                    return;
                const a = E.hitAcc;
                if (a.d > 0 && a.w !== w.id)
                    flushHits();
                a.d += amt;
                a.w = w.id;
                a.kx += kx;
                a.ky += ky;
                a.hs = a.hs || hs;
                E.events.push({ t: 'hitm', x: q.x + 10, y: q.y + 14, hs: !!hs, d: amt });
                E.stats.hits++;
                E.stats.dmg += amt;
                spark(q.x + 10, q.y + 14, 5, '#c0392b', 160);
                q.hp = Math.max(0, q.hp - amt);
                E.net.hpLock = E.clock + 300;
                return;
            }
            damage(q, amt, owner.id, w.n, w.id, hs);
            q.vx += kx;
            q.vy += ky;
        }
        function damage(q, amt, ownerId, wn, wid, hs) {
            if (q.dead || q.inv > 0 || E.over)
                return;
            const raw = amt;
            if (q.armor > 0) {
                const a = Math.min(q.armor, amt * 0.6);
                q.armor -= a;
                amt -= a;
            }
            q.hp -= amt;
            E.events.push({ t: 'hit', id: q.id, x: q.x + 10, y: q.y + 14 });
            if (ownerId === E.me.id && q !== E.me) {
                E.events.push({ t: 'hitm', x: q.x + 10, y: q.y + 14, hs: !!hs, d: raw });
                E.stats.hits++;
                E.stats.dmg += raw;
            }
            spark(q.x + 10, q.y + 14, 5, '#c0392b', 160);
            if (q.hp <= 0)
                kill(q, ownerId, wn, wid);
        }
        function kill(q, ownerId, wn, wid) {
            q.dead = true;
            q.hp = 0;
            q.deaths++;
            q.respawn = 3;
            q.jetting = false;
            q.spin = 0;
            const k = byId(ownerId), su = !k || k === q;
            if (!su) {
                k.kills++;
                if (tdm)
                    E.teamScore[k.team]++;
            }
            E.feed.push({ a: su ? '' : k.name, b: q.name, w: wn, t: E.t });
            const dw = q.slots[q.cur];
            q.deathN++;
            dropWeapon(q.x, q.y, dw, 1000 + q.deathN * 2 + q.idx);
            spark(q.x + 10, q.y + 20, 22, q.color, 300);
            spark(q.x + 10, q.y + 20, 14, '#b91c1c', 260);
            E.events.push({ t: 'die', id: q.id, x: q.x, y: q.y });
            if (online) {
                if (q === E.me)
                    E.out.push(['d', wid == null ? -1 : wid, r1(q.x), r1(q.y), dw, su ? 1 : 0]);
                return;
            }
            if (E.over)
                return;
            const lim = cfg.killLimit || 15;
            if (!tdm && !su && k.kills >= lim)
                endMatch(k.name, k.id, -1);
            else if (tdm && E.teamScore[0] >= lim)
                endMatch('Blue team', -1, 0);
            else if (tdm && E.teamScore[1] >= lim)
                endMatch('Red team', -1, 1);
        }
        function endMatch(label, id, team) {
            E.over = true;
            E.winner = label;
            E.winId = id;
            E.winTeam = team;
            E.overAt = E.t;
        }
        E.humanWon = () => (online ? E.winIdx === E.me.idx : tdm ? E.winTeam === E.me.team : E.winId === E.me.id);
        E.isDraw = () => (online ? E.winIdx === -1 : E.winTeam === -2);
        E.board = () => E.players.slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
        function explode(x, y, r, dmg, owner, wn, wid, visualOnly) {
            E.booms.push({ x, y, r, t: 0 });
            E.events.push({ t: 'boom', x, y, r });
            spark(x, y, 26, '#ffb347', 380);
            spark(x, y, 14, '#666', 200);
            if (visualOnly || !owner)
                return;
            if (online && owner === E.me)
                E.out.push(['x', r1(x), r1(y), r]);
            for (let i = 0; i < E.players.length; i++) {
                const q = E.players[i];
                if (q.dead)
                    continue;
                const dx = q.x + q.w / 2 - x, dy = q.y + q.h / 2 - y, d = Math.hypot(dx, dy);
                if (d > r)
                    continue;
                const f = 1 - d / r, k = (700 * f) / (d || 1), kx = dx * k * 0.6, ky = dy * k * 0.6 - 120 * f;
                if (online) {
                    if (owner !== E.me)
                        continue;
                    if (q === E.me) {
                        damage(q, dmg * f * 0.6, owner.id, wn, wid);
                        q.vx += kx;
                        q.vy += ky;
                    } else if (q === E.opp && q.vis && q.inv <= 0)
                        dealHit(owner, q, dmg * f, WP[wid] || EXPL, kx, ky, false);
                } else {
                    const friendly = tdm && q !== owner && q.team === owner.team;
                    if (!friendly)
                        damage(q, dmg * f * (q === owner ? 0.6 : 1), owner.id, wn, wid);
                    q.vx += kx;
                    q.vy += ky;
                }
            }
        }
        // ---------------- shooting ----------------
        const bpool = [];
        function addBullet(x, y, vx, vy, w, p, remote) {
            const b = bpool.length ? bpool.pop() : {};
            b.x = b.ox = x;
            b.y = b.oy = y;
            b.vx = vx;
            b.vy = vy;
            b.w = w.id;
            b.dmg = w.dmg;
            b.owner = p.id;
            b.team = p.team;
            b.life = w.life;
            b.grav = w.grav;
            b.remote = !!remote;
            b.rocket = !!w.rocket;
            b.boomed = false;
            E.bullets.push(b);
        }
        function spawnShot(p, wid, mx, my, ang, seed2, remote, adv) {
            const w = WP[wid], rr = D.mulberry(seed2 >>> 0);
            for (let i = 0; i < w.pel; i++) {
                const a = ang + (rr() - 0.5) * 2 * w.spread, sp = w.spd * (w.pel > 1 ? 0.9 + rr() * 0.2 : 1), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
                addBullet(mx + vx * adv, my + vy * adv, vx, vy, w, p, remote);
            }
        }
        function launchShell(p, w, mx, my, ang, remote, adv) {
            const vx = Math.cos(ang) * w.spd, vy = Math.sin(ang) * w.spd;
            E.nades.push({ x: mx - 4 + vx * adv, y: my - 4 + vy * adv, ox: mx - 4, oy: my - 4, w: 8, h: 8, vx, vy, fuse: w.fuse, owner: p.id, team: p.team, wid: w.id, blast: w.blast, br: w.br, impact: true, grav: w.grav, replica: !!remote, hitX: false, hitCeil: false, grounded: false });
        }
        function addBeam(x1, y1, x2, y2, w) {
            E.beams.push({ x1, y1, x2, y2, life: w.pierce ? 0.28 : 0.13, max: w.pierce ? 0.28 : 0.13, col: w.col, bw: Math.max(2.2, w.bw) });
        }
        function fireHitscan(p, w, mx, my) {
            const a = p.aim + (Math.random() - 0.5) * 2 * w.spread, ca = Math.cos(a), sa = Math.sin(a);
            const tmax = rayWorld(plats, mx, my, ca, sa, w.rng2), tg = targets(p);
            let best = tmax, bq = null;
            for (let i = 0; i < tg.length; i++) {
                const q = tg[i], t = rayBox(mx, my, ca, sa, q, tmax);
                if (t === Infinity)
                    continue;
                if (w.pierce)
                    dealHit(p, q, w.dmg, w, ca * 260, sa * 260 - 80, false);
                else if (t < best) {
                    best = t;
                    bq = q;
                }
            }
            if (bq)
                dealHit(p, bq, w.dmg, w, 0, 0, false);
            const len = w.pierce ? tmax : best;
            HS.x = mx + ca * len;
            HS.y = my + sa * len;
            addBeam(mx, my, HS.x, HS.y, w);
            if (len >= tmax - 0.5 && tmax < w.rng2)
                spark(HS.x, HS.y, w.pierce ? 10 : 3, w.col, 160, 0, 0.3);
        }
        function eject(p, w) {
            const ci = cidx('#e0b84a'), k = P.n;
            if (k >= Math.min(PCAP, E.pcap))
                return;
            P.n++;
            P.x[k] = p.x + 10 - p.face * 2;
            P.y[k] = p.y + 14;
            P.vx[k] = -p.face * rnd(50, 110);
            P.vy[k] = rnd(-170, -90);
            P.l[k] = P.m[k] = 0.8;
            P.s[k] = w.dmg >= 30 ? 3.2 : 2.2;
            P.g[k] = 900;
            P.c[k] = ci;
        }
        function startReload(p) {
            const w = WP[p.slots[p.cur]];
            if (p.reload > 0 || p.ammo[p.cur] >= w.mag)
                return;
            p.reload = w.reload;
            E.events.push({ t: 'reload', x: p.x, y: p.y, id: p.id, w: w.id, d: w.reload });
        }
        function tryFire(p) {
            const wid = p.slots[p.cur], w = WP[wid];
            if (p.reload > 0 || p.cool > 0)
                return;
            if (w.spin && p.spin < 1)
                return;
            if (p.ammo[p.cur] <= 0) {
                if (p.dry <= 0) {
                    p.dry = 0.4;
                    E.events.push({ t: 'dry', x: p.x, y: p.y, id: p.id });
                }
                startReload(p);
                return;
            }
            p.cool = w.rate;
            p.ammo[p.cur]--;
            p.flash = 0.14;
            if (p === E.me)
                E.stats.shots++;
            muzzle(p, w);
            const mx = MZ.x, my = MZ.y, ca = MZ.ca, sd = (Math.random() * 4294967296) >>> 0;
            let hx = 0, hy = 0;
            if (w.hitscan) {
                fireHitscan(p, w, mx, my);
                hx = HS.x;
                hy = HS.y;
            } else if (w.lob)
                launchShell(p, w, mx, my, p.aim, false, 0);
            else
                spawnShot(p, wid, mx, my, p.aim, sd, false, 0);
            p.vx -= ca * w.rec;
            if (!w.flame && !w.hitscan && !w.energy && !w.rocket && !w.lob && !w.bolt)
                eject(p, w);
            E.events.push({ t: 'shot', w: wid, x: mx, y: my, id: p.id });
            if (online && p === E.me)
                E.out.push(['f', ts(), wid, r1(mx), r1(my), r3(p.aim), sd, r1(hx), r1(hy)]);
            if (p.ammo[p.cur] <= 0)
                startReload(p);
        }
        function throwNade(p) {
            if (p.nades <= 0)
                return;
            p.nades--;
            const vx = Math.cos(p.aim) * 520 + p.vx * 0.5, vy = Math.sin(p.aim) * 520 - 120;
            E.nades.push({ x: p.x + 6, y: p.y + 8, ox: p.x + 6, oy: p.y + 8, w: 8, h: 8, vx, vy, fuse: 1.6, owner: p.id, team: p.team, wid: -1, blast: 90, br: 105, impact: false, grav: G, replica: false, hitX: false, hitCeil: false, grounded: false });
            E.events.push({ t: 'throw', x: p.x, y: p.y, id: p.id });
            if (online && p === E.me)
                E.out.push(['g', ts(), r1(p.x + 6), r1(p.y + 8), r0(vx), r0(vy), 1.6]);
        }
        // ---------------- bots ----------------
        function los(x1, y1, x2, y2) {
            const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
            return d < 1 ? true : rayWorld(plats, x1, y1, dx / d, dy / d, d) >= d - 2;
        }
        E.los = los;
        function botThink(p, dt) {
            const b = p.bot, inp = p.inp, sk = b.skill, cx = p.x + p.w / 2, cy = p.y + p.h / 2, w = WP[p.slots[p.cur]];
            inp.mx = 0;
            inp.jet = false;
            inp.fire = false;
            b.t -= dt;
            b.nadeCD -= dt;
            if (b.t <= 0) {
                b.t = 0.15 + Math.random() * 0.15;
                let best = null, bd = 1e9;
                for (const q of E.players) {
                    if (q.dead || q === p || (tdm && q.team === p.team))
                        continue;
                    const d = Math.hypot(q.x - p.x, q.y - p.y);
                    if (d < bd) {
                        bd = d;
                        best = q;
                    }
                }
                b.target = best;
                b.goal = null;
                let gd = 1e9;
                for (const k of E.pickups) {
                    if (!k.on)
                        continue;
                    const want = (k.type === 'health' && p.hp < 60) || (k.type === 'armor' && p.armor < 30) || (k.type === 'nade' && p.nades < 2) || (k.type === 'weapon' && WP[k.wp].rank > w.rank);
                    if (!want)
                        continue;
                    const d = Math.hypot(k.x - p.x, k.y - p.y);
                    if (d < gd && d < (p.hp < 45 ? 2200 : 700)) {
                        gd = d;
                        b.goal = k;
                    }
                }
                if (Math.random() < 0.35)
                    b.strafe *= -1;
            }
            const T = b.target;
            let want = 0, tx = null, ty = null;
            if (b.goal) {
                tx = b.goal.x;
                ty = b.goal.y;
                want = Math.abs(tx - p.x) < 10 ? 0 : Math.sign(tx - p.x);
            } else if (T) {
                const pref = w.pref, dx = T.x - p.x, d = Math.abs(dx);
                want = d > pref + 70 ? Math.sign(dx) : d < pref - 90 ? -Math.sign(dx) : b.strafe * 0.6;
                tx = T.x;
                ty = T.y;
            }
            if (b.away > 0) {
                b.away -= dt;
                want = b.awayDir;
            }
            inp.mx = want;
            let up = false;
            if (ty !== null && ty < p.y - 50)
                up = true;
            if (p.hitX && want !== 0)
                up = true;
            if (p.vy > 380)
                up = true;
            if (b.jetT > 0) {
                b.jetT -= dt;
                up = true;
            }
            if (up && p.fuel > 6)
                inp.jet = true;
            b.lt += dt;
            if (b.lt > 1) {
                if (want !== 0 && Math.abs(p.x - b.lx) < 6) {
                    b.jetT = 0.5;
                    if (p.hitCeil) {
                        b.away = 0.7;
                        b.awayDir = Math.random() < 0.5 ? -1 : 1;
                    }
                }
                b.lx = p.x;
                b.lt = 0;
            }
            if (T) {
                const tcx = T.x + T.w / 2, tcy = T.y + T.h / 2, d = Math.hypot(tcx - cx, tcy - cy), t = w.hitscan ? 0 : d / w.spd;
                const desired0 = Math.atan2(tcy + T.vy * t * 0.5 - cy - (w.grav ? w.grav * t * t * 0.5 : 0), tcx + T.vx * t - cx);
                b.err = clampf(b.err + (Math.random() - 0.5) * dt * 4, -1, 1);
                const desired = desired0 + b.err * (1 - sk) * 0.35, diff = angDiff(p.aim, desired), rate = 3 + sk * 9;
                p.aim += clampf(diff, -rate * dt, rate * dt);
                inp.ax = Math.cos(p.aim);
                inp.ay = Math.sin(p.aim);
                const vis = los(cx, cy, tcx, tcy);
                if (vis && d < w.rng && Math.abs(diff) < 0.12 + (1 - sk) * 0.12) {
                    if (b.pause > 0)
                        b.pause -= dt;
                    else {
                        inp.fire = true;
                        b.burst -= dt;
                        if (b.burst <= 0) {
                            b.burst = 0.5 + Math.random() * 1.2;
                            b.pause = (1 - sk) * 1.2 + Math.random() * 0.4;
                        }
                    }
                } else if (w.spin && vis && d < w.rng)
                    inp.fire = Math.abs(diff) < 0.5;
                if (vis && b.nadeCD <= 0 && p.nades > 0 && d > 160 && d < 460 && Math.random() < 0.02) {
                    inp.nade = true;
                    b.nadeCD = 4 + Math.random() * 4;
                }
            } else {
                const des = want >= 0 ? 0 : Math.PI;
                p.aim += clampf(angDiff(p.aim, des), -6 * dt, 6 * dt);
                inp.ax = Math.cos(p.aim);
                inp.ay = Math.sin(p.aim);
            }
            if (p.ammo[p.cur] <= 0 && p.reload <= 0) {
                if (p.ammo[1 - p.cur] > 0)
                    inp.swap = true;
                else
                    inp.reload = true;
            } else if (!T && p.ammo[p.cur] < w.mag * 0.5 && p.reload <= 0)
                inp.reload = true;
        }
        // ---------------- player update ----------------
        function updatePlayer(p, dt) {
            const inp = p.inp;
            let w = WP[p.slots[p.cur]];
            p.cool = Math.max(0, p.cool - dt);
            p.dry = Math.max(0, p.dry - dt);
            if (p.flash > 0)
                p.flash -= dt;
            if (p.inv > 0)
                p.inv -= dt;
            if (p.reload > 0) {
                p.reload -= dt;
                if (p.reload <= 0) {
                    p.reload = 0;
                    p.ammo[p.cur] = w.mag;
                }
            }
            if (inp.swap) {
                inp.swap = false;
                p.cur = 1 - p.cur;
                p.reload = 0;
                p.cool = 0.25;
                p.spin = 0;
                w = WP[p.slots[p.cur]];
                E.events.push({ t: 'swap', x: p.x, y: p.y, id: p.id });
            }
            if (inp.reload) {
                inp.reload = false;
                startReload(p);
            }
            if (inp.nade) {
                inp.nade = false;
                throwNade(p);
            }
            if (w.spin) {
                if (inp.fire && p.reload <= 0 && p.ammo[p.cur] > 0)
                    p.spin = Math.min(1, p.spin + dt / w.spin);
                else
                    p.spin = Math.max(0, p.spin - dt * 1.6);
            } else
                p.spin = 0;
            if (Math.hypot(inp.ax, inp.ay) > 0.01 && !p.bot)
                p.aim = Math.atan2(inp.ay, inp.ax);
            if (Math.abs(inp.mx) > 0.12) p.face = inp.mx > 0 ? 1 : -1;
            else if (Math.abs(p.vx) > 45) p.face = p.vx > 0 ? 1 : -1;
            else p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
            const maxv = 230, target = inp.mx * maxv, acc = p.grounded ? 2600 : 1300, fric = p.grounded ? 2400 : 300;
            if (Math.abs(inp.mx) > 0.05) {
                if (p.vx < target)
                    p.vx = Math.min(target, p.vx + acc * dt);
                else
                    p.vx = Math.max(target, p.vx - acc * dt);
            } else {
                const s = Math.sign(p.vx);
                p.vx -= s * Math.min(Math.abs(p.vx), fric * dt);
            }
            p.vy += G * dt;
            p.jetting = false;
            if (inp.jet && p.fuel > 0) {
                p.vy -= 3100 * dt;
                if (p.vy < -380)
                    p.vy = -380;
                p.fuel = Math.max(0, p.fuel - 30 * dt);
                p.jetting = true;
                p.fuelDelay = 1.0;
            } else {
                p.fuelDelay -= dt;
                if (p.grounded)
                    p.fuel = Math.min(100, p.fuel + 38 * dt);
                else if (p.fuelDelay <= 0)
                    p.fuel = Math.min(100, p.fuel + 10 * dt);
            }
            if (p.vy > 900)
                p.vy = 900;
            if (inp.fire)
                tryFire(p);
            moveBody(p, dt, plats, M);
            if (p.grounded && Math.abs(p.vx) > 20)
                p.run += Math.abs(p.vx) * dt * 0.06;
        }
        // ---------------- projectiles ----------------
        function boomRocket(b, owner, x, y) {
            if (b.boomed)
                return;
            b.boomed = true;
            const w = WP[b.w];
            explode(x, y, w.br, w.blast, owner, 'Rocket', w.id);
        }
        function updateBullets(dt) {
            const bl = E.bullets;
            for (let bi = bl.length - 1; bi >= 0; bi--) {
                const b = bl[bi], w = WP[b.w];
                b.ox = b.x;
                b.oy = b.y;
                b.life -= dt;
                if (b.grav)
                    b.vy += b.grav * dt;
                if (w.flame) {
                    const dr = Math.max(0, 1 - 1.3 * dt);
                    b.vx *= dr;
                    b.vy = b.vy * dr - 60 * dt;
                }
                const sp = Math.hypot(b.vx, b.vy) * dt, n = Math.max(1, Math.ceil(sp / 8)), sx = (b.vx * dt) / n, sy = (b.vy * dt) / n;
                const owner = b.remote ? null : byId(b.owner), tg = owner ? targets(owner) : null;
                let dead = false;
                for (let i = 0; i < n; i++) {
                    b.x += sx;
                    b.y += sy;
                    if (b.x < 0 || b.x > M.w || b.y < -200 || b.y > M.h) {
                        dead = true;
                        break;
                    }
                    let blocked = false;
                    for (let j = 0; j < plats.length; j++) {
                        const p = plats[j];
                        if (b.x > p.x && b.x < p.x + p.w && b.y > p.y && b.y < p.y + p.h) {
                            blocked = true;
                            break;
                        }
                    }
                    if (blocked) {
                        dead = true;
                        spark(b.x, b.y, w.flame ? 1 : 4, w.energy ? w.col : '#ddd', 140);
                        if (b.rocket && owner)
                            boomRocket(b, owner, b.x - sx, b.y - sy);
                        break;
                    }
                    if (!tg)
                        continue;
                    for (let j = 0; j < tg.length; j++) {
                        const q = tg[j];
                        if (b.x > q.x - 1 && b.x < q.x + q.w + 1 && b.y > q.y && b.y < q.y + q.h) {
                            dead = true;
                            if (b.rocket)
                                boomRocket(b, owner, b.x, b.y);
                            else {
                                const hs = b.y < q.y + 10;
                                dealHit(owner, q, b.dmg * (hs ? w.hs : 1), w, 0, 0, hs);
                            }
                            break;
                        }
                    }
                    if (dead)
                        break;
                }
                if (!dead && b.life <= 0) {
                    dead = true;
                    if (b.rocket && owner)
                        boomRocket(b, owner, b.x, b.y);
                }
                if (b.rocket && Math.random() < 0.7)
                    spark(b.x, b.y, 1, '#ffb347', 40, 0, 0.35);
                if (dead) {
                    bl[bi] = bl[bl.length - 1];
                    bl.pop();
                    bpool.push(b);
                }
            }
        }
        function updateNades(dt) {
            const nl = E.nades;
            for (let i = nl.length - 1; i >= 0; i--) {
                const g = nl[i];
                g.ox = g.x;
                g.oy = g.y;
                g.fuse -= dt;
                g.vy += g.grav * dt;
                const ovx = g.vx, ovy = g.vy;
                moveBody(g, dt, plats, M);
                if (g.hitX) {
                    g.vx = -ovx * 0.5;
                    if (Math.abs(ovx) > 80)
                        E.events.push({ t: 'bounce', x: g.x, y: g.y });
                }
                if (g.grounded) {
                    if (Math.abs(ovy) > 120)
                        E.events.push({ t: 'bounce', x: g.x, y: g.y });
                    g.vy = Math.abs(ovy) > 120 ? -ovy * 0.4 : 0;
                    g.vx = (g.hitX ? g.vx : ovx) * 0.7;
                } else if (g.hitCeil)
                    g.vy = -ovy * 0.4;
                if (g.replica) {
                    if (g.fuse < -1.2) {
                        nl[i] = nl[nl.length - 1];
                        nl.pop();
                    }
                    continue;
                }
                const owner = byId(g.owner);
                let boom = g.fuse <= 0;
                if (!boom && g.impact && owner) {
                    const tg = targets(owner);
                    for (let j = 0; j < tg.length; j++)
                        if (hit(g, tg[j])) {
                            boom = true;
                            break;
                        }
                }
                if (boom) {
                    explode(g.x + 4, g.y + 4, g.br, g.blast, owner, g.wid >= 0 ? WP[g.wid].n : 'Grenade', g.wid >= 0 ? g.wid : EXPL.id);
                    nl[i] = nl[nl.length - 1];
                    nl.pop();
                }
            }
        }
        function usePickup(p, k) {
            if (k.type === 'health' && p.hp < 100) {
                p.hp = Math.min(100, p.hp + 50);
                return true;
            }
            if (k.type === 'armor' && p.armor < 100) {
                p.armor = Math.min(100, p.armor + 50);
                return true;
            }
            if (k.type === 'nade' && p.nades < 4) {
                p.nades = Math.min(4, p.nades + 2);
                return true;
            }
            if (k.type === 'weapon') {
                const si = p.slots.indexOf(k.wp);
                if (si >= 0) {
                    if (p.ammo[si] < WP[k.wp].mag) {
                        p.ammo[si] = WP[k.wp].mag;
                        return true;
                    }
                    return false;
                }
                dropWeapon(p.x, p.y, p.slots[p.cur]);
                p.slots[p.cur] = k.wp;
                p.ammo[p.cur] = WP[k.wp].mag;
                p.reload = 0;
                p.spin = 0;
                return true;
            }
            return false;
        }
        function takePickup(k) {
            k.on = false;
            if (k.home) {
                k.respawn = k.power ? 40 : 18;
                k.n++;
            }
        }
        function updatePickups(dt) {
            for (let i = E.pickups.length - 1; i >= 0; i--) {
                const k = E.pickups[i];
                if (!k.on) {
                    if (k.home) {
                        k.respawn -= dt;
                        if (k.respawn <= 0) {
                            const r = rollPickup(k);
                            k.type = r.type;
                            k.wp = r.wp || 0;
                            k.on = true;
                        }
                    } else
                        E.pickups.splice(i, 1);
                    continue;
                }
                if (!k.home) {
                    k.life -= dt;
                    if (k.life <= 0) {
                        E.pickups.splice(i, 1);
                        continue;
                    }
                }
                k.noPick -= dt;
                k.vy += G * dt;
                moveBody(k, dt, plats, M);
                if (k.grounded)
                    k.vx *= 0.8;
                if (k.noPick > 0)
                    continue;
                for (let j = 0; j < E.players.length; j++) {
                    const p = E.players[j];
                    if (p.dead || p.remote)
                        continue;
                    if (!(p.x - 6 < k.x + k.w && p.x + p.w + 6 > k.x && p.y - 6 < k.y + k.h && p.y + p.h + 6 > k.y))
                        continue;
                    if (usePickup(p, k)) {
                        takePickup(k);
                        E.events.push({ t: 'pick', x: k.x, y: k.y, id: p.id, ty: k.type });
                        if (online)
                            E.out.push(['p', k.id]);
                        break;
                    }
                }
            }
        }
        // ---------------- online: remote player, incoming messages ----------------
        function pushSnap(m) {
            const n = E.net, t = m[1], d = E.clock - t;
            if (n.off === null || d < n.off)
                n.off = d;
            else
                n.off += (d - n.off) * 0.02;
            const b = n.buf;
            if (b.length && t <= b[b.length - 1].ts)
                return;
            b.push({ ts: t, x: m[2], y: m[3], vx: m[4], vy: m[5], aim: m[6], fl: m[7], hp: m[8], ar: m[9], wid: m[10], face: m.length > 11 ? (m[11] < 0 ? -1 : 1) : null });
            if (b.length > 40)
                b.shift();
            n.snaps++;
        }
        function interpRemote(dt) {
            const o = E.opp, n = E.net, b = n.buf;
            if (!b.length || n.off === null)
                return;
            const rt = E.clock - n.off - n.delay;
            let a = null, c = null;
            for (let i = b.length - 1; i >= 0; i--) {
                if (b[i].ts <= rt) {
                    a = b[i];
                    c = b[i + 1] || null;
                    break;
                }
            }
            let x, y, vx, vy, aim, S;
            if (!a) {
                S = b[0];
                x = S.x;
                y = S.y;
                vx = S.vx;
                vy = S.vy;
                aim = S.aim;
            } else if (!c) {
                S = a;
                const e = Math.min(rt - a.ts, 120) / 1000;
                x = a.x + a.vx * e;
                y = a.y + a.vy * e;
                vx = a.vx;
                vy = a.vy;
                aim = a.aim;
            } else {
                const k = clampf((rt - a.ts) / Math.max(1, c.ts - a.ts), 0, 1);
                S = k > 0.5 ? c : a;
                vx = a.vx;
                vy = a.vy;
                if (Math.hypot(c.x - a.x, c.y - a.y) > 400) {
                    x = c.x;
                    y = c.y;
                } else {
                    x = a.x + (c.x - a.x) * k;
                    y = a.y + (c.y - a.y) * k;
                }
                aim = a.aim + angDiff(a.aim, c.aim) * k;
            }
            const wasDead = o.dead, fl = S.fl;
            o.ox = o.x;
            o.oy = o.y;
            o.x = x;
            o.y = y;
            o.vx = vx;
            o.vy = vy;
            o.aim = aim;
            o.face = S.face == null ? (Math.abs(vx) > 45 ? (vx > 0 ? 1 : -1) : (Math.cos(aim) >= 0 ? 1 : -1)) : S.face;
            o.jetting = !!(fl & 1);
            o.grounded = !!(fl & 2);
            o.reload = fl & 4 ? 0.3 : 0;
            o.dead = !!(fl & 8);
            o.inv = fl & 16 ? 1 : 0;
            o.armor = S.ar;
            o.slots[o.cur] = S.wid;
            o.hp = E.clock < n.hpLock ? Math.min(o.hp, S.hp) : S.hp;
            if (o.grounded && Math.abs(vx) > 20)
                o.run += Math.abs(vx) * dt * 0.06;
            if (wasDead && !o.dead) {
                spark(o.x + 10, o.y + 20, 16, o.color, 260, 0);
                E.events.push({ t: 'spawn', x: o.x, y: o.y, id: o.id });
            }
        }
        function sendState() {
            const n = E.net, me = E.me;
            if ((n.tick++ & 1) !== 0)
                return;
            const t = ts();
            if (t === n.lastTs)
                return;
            n.lastTs = t;
            const fl = (me.jetting ? 1 : 0) | (me.grounded ? 2 : 0) | (me.reload > 0 ? 4 : 0) | (me.dead ? 8 : 0) | (me.inv > 0 ? 16 : 0);
            E.out.push(['s', t, r1(me.x), r1(me.y), r0(me.vx), r0(me.vy), r3(me.aim), fl, Math.max(0, Math.ceil(me.hp)), Math.ceil(me.armor), me.slots[me.cur], me.face < 0 ? -1 : 1]);
        }
        E.onNet = function (m) {
            const o = E.opp, me = E.me;
            if (!online || !Array.isArray(m))
                return;
            switch (m[0]) {
                case 's':
                    pushSnap(m);
                    break;
                case 'f': { // ['f', ts, wid, mx, my, ang, seed, hx, hy]
                    const w = WP[m[2]];
                    if (!w || o.dead)
                        break;
                    const adv = clampf((E.clock - (m[1] + (E.net.off || 0))) / 1000, 0, 0.12);
                    o.aim = m[5];
                    if (Math.abs(o.vx) < 45) o.face = Math.cos(o.aim) >= 0 ? 1 : -1;
                    o.flash = 0.16;
                    if (w.hitscan) {
                        addBeam(m[3], m[4], m[7], m[8], w);
                        spark(m[7], m[8], 2, w.col, 120, 0, 0.25);
                    } else if (w.lob)
                        launchShell(o, w, m[3], m[4], m[5], true, adv);
                    else
                        spawnShot(o, m[2], m[3], m[4], m[5], m[6], true, adv);
                    E.events.push({ t: 'shot', w: m[2], x: m[3], y: m[4], id: o.id });
                    break;
                }
                case 'h': { // I was hit: ['h', dmg, wid, kx, ky, hs]
                    if (me.dead || me.inv > 0 || E.over || E.freeze > 0)
                        break;
                    const dmg = clampf(+m[1] || 0, 0, 400);
                    damage(me, dmg, o.id, wname(m[2]), m[2], !!m[5]);
                    me.vx += clampf(+m[3] || 0, -1200, 1200);
                    me.vy += clampf(+m[4] || 0, -1200, 1200);
                    break;
                }
                case 'g': // ['g', ts, x, y, vx, vy, fuse]
                    E.nades.push({ x: m[2], y: m[3], ox: m[2], oy: m[3], w: 8, h: 8, vx: m[4], vy: m[5], fuse: m[6], owner: o.id, team: o.team, wid: -1, blast: 90, br: 105, impact: false, grav: G, replica: true, hitX: false, hitCeil: false, grounded: false });
                    E.events.push({ t: 'throw', x: m[2], y: m[3], id: o.id });
                    break;
                case 'x': { // explosion fx from the owner
                    explode(m[1], m[2], m[3], 0, null, '', 0, true);
                    let bi = -1, bd = 160;
                    for (let i = 0; i < E.bullets.length; i++) {
                        const b = E.bullets[i];
                        if (b.remote && b.rocket) {
                            const d = Math.hypot(b.x - m[1], b.y - m[2]);
                            if (d < bd) {
                                bd = d;
                                bi = i;
                            }
                        }
                    }
                    if (bi >= 0) {
                        const b = E.bullets[bi];
                        E.bullets[bi] = E.bullets[E.bullets.length - 1];
                        E.bullets.pop();
                        bpool.push(b);
                    }
                    let ni = -1;
                    bd = 160;
                    for (let i = 0; i < E.nades.length; i++) {
                        const g = E.nades[i];
                        if (g.replica) {
                            const d = Math.hypot(g.x - m[1], g.y - m[2]);
                            if (d < bd) {
                                bd = d;
                                ni = i;
                            }
                        }
                    }
                    if (ni >= 0) {
                        E.nades[ni] = E.nades[E.nades.length - 1];
                        E.nades.pop();
                    }
                    break;
                }
                case 'd': { // opponent died: ['d', wid, x, y, dropWid, su]
                    if (o.dead && o.hp <= 0 && o.deadSeen)
                        break;
                    o.dead = true;
                    o.deadSeen = true;
                    o.hp = 0;
                    o.deaths++;
                    o.deathN++;
                    if (!m[5])
                        me.kills++;
                    E.feed.push({ a: m[5] ? '' : me.name, b: o.name, w: wname(m[1]), t: E.t });
                    dropWeapon(m[2], m[3], m[4], 1000 + o.deathN * 2 + o.idx);
                    spark(m[2] + 10, m[3] + 20, 22, o.color, 300);
                    spark(m[2] + 10, m[3] + 20, 14, '#b91c1c', 260);
                    E.events.push({ t: 'die', id: o.id, x: m[2], y: m[3] });
                    break;
                }
                case 'e':
                    o.em = clampf(m[1] | 0, 0, 5);
                    o.emT = 2.6;
                    break;
                case 'p': { // opponent picked item id
                    for (const k of E.pickups) {
                        if (k.id !== m[1] || !k.on)
                            continue;
                        takePickup(k);
                        E.events.push({ t: 'pick', x: k.x, y: k.y, id: o.id, ty: k.type });
                        break;
                    }
                    break;
                }
                default: break;
            }
        };
        // quick chat bubble (online only)
        E.say = function (n) {
            if (!online || E.over || E.t - E.lastSay < 1)
                return false;
            E.lastSay = E.t;
            E.me.em = n | 0;
            E.me.emT = 2.6;
            E.out.push(['e', n | 0]);
            return true;
        };
        // result from the server (authoritative for online matches)
        E.netEnd = function (res) {
            if (E.over)
                return;
            E.over = true;
            E.overAt = E.t;
            E.winIdx = res.w;
            if (res.sc)
                E.players.forEach((p) => {
                    p.kills = res.sc[p.idx] | 0;
                    p.deaths = res.sc[1 - p.idx] | 0;
                });
            E.winner = res.w < 0 ? 'Draw' : E.players.find((p) => p.idx === res.w).name;
        };
        // ---------------- main step ----------------
        E.step = function (dt) {
            E.t += dt;
            if (online && E.net.t0 === 0)
                E.net.t0 = E.clock || 1;
            for (const p of E.players)
                if (p.emT > 0)
                    p.emT -= dt;
            updateParts(dt);
            for (const b of E.booms)
                b.t += dt;
            for (let i = E.booms.length - 1; i >= 0; i--)
                if (E.booms[i].t >= 0.5)
                    E.booms.splice(i, 1);
            for (let i = E.beams.length - 1; i >= 0; i--) {
                E.beams[i].life -= dt;
                if (E.beams[i].life <= 0)
                    E.beams.splice(i, 1);
            }
            if (E.feed.length > 8)
                E.feed.splice(0, E.feed.length - 8);
            if (E.over)
                return;
            if (E.freeze > 0) {
                const c = Math.ceil(E.freeze);
                if (c !== E.lastCd) {
                    E.lastCd = c;
                    E.events.push({ t: 'cd', n: c });
                }
                E.freeze -= dt;
                if (E.freeze <= 0) {
                    E.mt = 0;
                    E.events.push({ t: 'go' });
                }
                if (online) {
                    interpRemote(dt);
                    sendState();
                }
                return;
            }
            E.mt += dt;
            for (const p of E.players) {
                p.ox = p.x;
                p.oy = p.y;
                if (p.flash > 0 && p.remote)
                    p.flash -= dt;
            }
            if (online)
                interpRemote(dt);
            for (const p of E.players) {
                if (p.remote)
                    continue;
                if (p.dead) {
                    p.respawn -= dt;
                    if (p.respawn <= 0) {
                        if (online) {
                            let best = spawns[0], bd = -1;
                            for (const s of spawns) {
                                const d = Math.hypot(s.x - E.opp.x, s.y - E.opp.y);
                                if (d > bd) {
                                    bd = d;
                                    best = s;
                                }
                            }
                            spawnPlayer(p, best);
                        } else
                            spawnPlayer(p);
                    }
                    continue;
                }
                if (p.bot)
                    botThink(p, dt);
                updatePlayer(p, dt);
            }
            updateBullets(dt);
            updateNades(dt);
            updatePickups(dt);
            if (online) {
                flushHits();
                sendState();
            } else if (E.mt >= (cfg.time || 300) && !E.over) {
                if (tdm)
                    endMatch(E.teamScore[0] >= E.teamScore[1] ? (E.teamScore[0] === E.teamScore[1] ? 'Draw' : 'Blue team') : 'Red team', -1, E.teamScore[0] > E.teamScore[1] ? 0 : E.teamScore[1] > E.teamScore[0] ? 1 : -2);
                else {
                    const top = E.board()[0];
                    endMatch(top.name, top.id, -1);
                }
            }
        };
        // ---------------- aim line ("targeting line") ----------------
        // fills out.p with x,y pairs; out.n = number of floats; out.hit = true when the line ends on an enemy
        E.trace = function (p, out) {
            const w = WP[p.slots[p.cur]], ca = Math.cos(p.aim), sa = Math.sin(p.aim), md = 8 + w.len;
            const cx = p.x + 10, cy = p.y + 16;
            let t0 = rayWorld(plats, cx, cy, ca, sa, md);
            t0 = t0 < md ? Math.max(0, t0 - 2) : md;
            const mx = cx + ca * t0, my = cy + sa * t0;
            out.n = 0;
            out.hit = false;
            out.p[out.n++] = mx;
            out.p[out.n++] = my;
            const range = Math.min(w.hitscan ? w.rng2 : w.spd * w.life, w.lob ? 700 : 1500);
            if (!w.grav) {
                let t = rayWorld(plats, mx, my, ca, sa, range);
                for (const q of E.players) {
                    if (q === p || q.dead || (!online && q.team === p.team && tdm) || (online && q !== E.opp) || (q.remote && !q.vis))
                        continue;
                    const tq = rayBox(mx, my, ca, sa, q, t);
                    if (tq < t) {
                        t = tq;
                        out.hit = true;
                    }
                }
                out.p[out.n++] = mx + ca * t;
                out.p[out.n++] = my + sa * t;
                return;
            }
            // ballistic arc
            let x = mx, y = my, vx = ca * w.spd, vy = sa * w.spd;
            const step = 0.025, maxT = Math.min(w.life, 1.6);
            for (let t = 0; t < maxT && out.n < out.p.length - 2; t += step) {
                vy += w.grav * step;
                const nx = x + vx * step, ny = y + vy * step;
                let blocked = false;
                for (let j = 0; j < plats.length; j++) {
                    const q = plats[j];
                    if (nx > q.x && nx < q.x + q.w && ny > q.y && ny < q.y + q.h) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked || ny > M.h || nx < 0 || nx > M.w) {
                    out.p[out.n++] = x;
                    out.p[out.n++] = y;
                    return;
                }
                x = nx;
                y = ny;
                out.p[out.n++] = x;
                out.p[out.n++] = y;
            }
        };
        return E;
    }
    return { create, PW, PH, rayBox, rayWorld };
}
// =====================================================================
// ART  (20 SVG guns + character renderer)
// =====================================================================
function MilArt(D) {
    const WP = D.WEAPONS, WARD = D.WARD, A = {};
    const PI2 = Math.PI * 2;
    // ---------------- SVG helpers ----------------
    const GR = {
        st: ['#c3ccd8', '#76838f', '#363e4b'], bk: ['#5a6478', '#2d323f', '#171b24'], wd: ['#c98d55', '#8c5628', '#4f2d15'],
        gd: ['#ffe58a', '#dba92a', '#8d6410'], gl: ['#e6fbff', '#46c8f5', '#0b6aa8'], rd: ['#ffdada', '#f25a5a', '#8d1414'],
        ol: ['#9fb06c', '#5f7636', '#303c19'], wh: ['#ffffff', '#d6deea', '#8f9db5'], or: ['#ffb877', '#ea6a22', '#93310c'],
    };
    const DEFS = '<defs>' + Object.keys(GR).map((k) => '<linearGradient id="' + k + '" x1="0" y1="0" x2="0" y2="1">' + GR[k].map((c, i) => '<stop offset="' + i / 2 + '" stop-color="' + c + '"/>').join('') + '</linearGradient>').join('') + '</defs>';
    const F = (v) => (v.charAt(0) === '#' ? v : 'url(#' + v + ')');
    const R = (x, y, w, h, f, rx) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '" fill="' + F(f) + '"/>';
    const Pg = (pts, f) => '<polygon points="' + pts + '" fill="' + F(f) + '"/>';
    const Cc = (x, y, r, f) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + F(f) + '"/>';
    const Ln = (d, s, w) => '<path d="' + d + '" stroke="' + s + '" stroke-width="' + w + '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    const Fp = (d, f) => '<path d="' + d + '" fill="' + F(f) + '"/>';
    const HL = (x, y, w) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="1.7" rx=".8" fill="#fff" opacity=".3"/>';
    const rep = (n, fn) => {
        let s = '';
        for (let i = 0; i < n; i++)
            s += fn(i);
        return s;
    };
    // vb = svg size, a = [x of the hand on the barrel axis, y of the barrel axis], m = x of the muzzle tip
    const GUNS = [
        { vb: [100, 64], a: [28, 19], m: 97, svg: // pistol
            R(20, 10, 72, 18, 'st', 4) + R(91, 15, 6, 8, 'bk', 1.5) + rep(4, (i) => R(28 + i * 5, 12, 1.8, 14, 'bk')) + R(56, 12, 16, 6, 'bk', 1) +
                R(20, 27, 52, 9, 'bk', 2) + Pg('18,28 42,28 38,62 12,62', 'bk') + rep(3, (i) => R(15 - i * 0.6, 42 + i * 5, 20, 1.5, '#fff').replace('/>', ' opacity=".12"/>')) +
                Ln('M44 35 Q50 49 62 36', '#161a22', 3.2) + R(52, 36, 3, 7, 'st', 1) + R(24, 6, 6, 5, 'bk', 1) + R(84, 6, 5, 5, 'bk', 1) + HL(24, 12, 64) + R(12, 58, 28, 6, 'st', 2) },
        { vb: [124, 66], a: [32, 20], m: 116, svg: // revolver
            R(62, 14, 54, 12, 'st', 3) + R(62, 25, 42, 8, 'st', 2) + R(42, 9, 26, 25, 'st', 5) + R(48, 11, 2, 21, 'bk') + R(58, 11, 2, 21, 'bk') +
                Pg('28,12 46,10 46,34 34,38 24,30', 'st') + Pg('26,10 34,3 37,10', 'st') + Pg('22,30 40,32 36,64 12,62', 'wd') + Cc(28, 48, 2, 'gd') +
                Ln('M40 34 Q44 48 56 36', '#2c333f', 3) + R(106, 9, 4, 6, 'bk') + R(30, 7, 5, 5, 'bk') + HL(64, 15, 48) },
        { vb: [124, 80], a: [36, 22], m: 118, svg: // micro uzi
            Ln('M28 18 L4 13 L4 34 L28 30', '#9aa5b6', 2.6) + R(26, 10, 76, 26, 'bk', 3) + R(30, 6, 60, 6, 'st', 2) + R(94, 14, 10, 16, 'bk', 2) + R(102, 17, 16, 10, 'st', 2) +
                rep(5, (i) => R(44 + i * 9, 14, 4, 12, '#0b0d12', 1)) + R(36, 36, 17, 26, 'bk', 3) + R(38, 58, 13, 20, 'st', 2) + R(37, 74, 15, 4, 'bk', 1) + R(80, 34, 10, 14, 'bk', 2) +
                R(32, 3, 6, 4, 'bk') + R(96, 9, 5, 5, 'bk') + HL(30, 12, 70) },
        { vb: [142, 78], a: [42, 22], m: 136, svg: // smg
            Pg('2,14 32,16 32,28 2,30', 'bk') + R(30, 12, 88, 22, 'bk', 3) + R(46, 8, 52, 4, 'st') + R(96, 10, 36, 26, 'st', 3) + rep(4, (i) => R(100 + i * 7, 15, 3.4, 16, '#12151c', 1)) +
                R(130, 18, 8, 8, 'st', 1.5) + Fp('M56 34 L70 34 Q74 52 72 72 L58 74 Q60 54 56 34 Z', 'bk') + Pg('38,34 54,34 52,64 34,64', 'bk') +
                Ln('M56 36 Q62 47 72 36', '#161a22', 3) + R(60, 2, 24, 9, 'bk', 2) + Cc(78, 6.5, 2.6, 'rd') + HL(34, 13, 80) },
        { vb: [170, 82], a: [58, 24], m: 166, svg: // carbine
            R(8, 20, 46, 8, 'st', 2) + R(2, 16, 24, 18, 'bk', 4) + R(50, 14, 64, 20, 'bk', 3) + R(54, 6, 52, 6, 'st', 2) + R(102, 3, 6, 12, 'st') +
                R(112, 16, 38, 18, 'bk', 3) + rep(4, (i) => R(118 + i * 8, 19, 3.4, 12, '#12151c', 1)) + R(148, 21, 10, 8, 'st') + R(154, 19, 12, 12, 'bk', 2) +
                Fp('M72 34 L88 34 Q94 50 92 66 L78 68 Q80 50 72 34 Z', 'bk') + Pg('50,34 68,34 64,66 46,64', 'bk') + R(48, 32, 54, 7, 'bk', 2) + Ln('M70 38 Q76 49 88 38', '#161a22', 3) + HL(52, 15, 60) },
        { vb: [190, 84], a: [66, 25], m: 188, svg: // AK-47
            Pg('2,22 62,20 62,42 26,50 4,42', 'wd') + R(60, 16, 56, 18, 'st', 2) + R(62, 12, 52, 5, 'st', 2) + R(114, 18, 36, 16, 'wd', 3) + R(116, 13, 32, 6, 'wd', 2) +
                R(116, 9, 38, 5, 'st', 2) + R(148, 22, 36, 7, 'st', 2) + R(180, 19, 8, 13, 'bk', 2) + R(160, 12, 4, 10, 'st') + Fp('M84 34 L100 34 Q114 56 111 78 L92 78 Q98 56 84 34 Z', 'st') +
                Pg('58,34 76,34 70,68 54,64', 'wd') + Ln('M78 36 Q84 48 96 36', '#2c333f', 3) + HL(62, 17, 52) },
        { vb: [192, 74], a: [64, 22], m: 190, svg: // pump shotgun
            Pg('4,22 56,16 56,42 30,50 6,42', 'wd') + R(72, 16, 114, 9, 'st', 3) + R(184, 17, 6, 7, 'bk', 1) + R(80, 27, 96, 8, 'st', 3) + R(112, 26, 44, 14, 'wd', 5) +
                rep(4, (i) => R(118 + i * 8, 28, 2, 10, '#3a1e0c', 1)) + R(54, 12, 36, 26, 'bk', 3) + R(66, 14, 14, 6, '#0b0d12', 1) + Ln('M58 38 Q64 49 76 38', '#161a22', 3) + R(180, 12, 4, 5, 'gd') + HL(74, 17, 110) },
        { vb: [182, 72], a: [60, 22], m: 178, svg: // double barrel
            Pg('4,24 54,17 54,42 26,52 6,44', 'wd') + R(68, 14, 108, 9, 'st', 3) + R(68, 24, 108, 9, 'st', 3) + R(68, 22, 108, 3, 'bk') + R(172, 15, 6, 17, 'bk', 1.5) +
                R(52, 12, 28, 26, 'st', 3) + R(58, 18, 16, 3, 'gd') + R(58, 25, 16, 3, 'gd') + R(92, 34, 42, 10, 'wd', 4) + R(60, 38, 3, 8, 'st') + Ln('M56 38 Q62 49 74 38', '#2c333f', 3) + R(170, 9, 4, 5, 'gd') + HL(70, 15, 100) },
        { vb: [202, 74], a: [66, 24], m: 200, svg: // hunting rifle
            Pg('2,26 68,22 68,42 40,50 4,44', 'wd') + R(80, 20, 120, 7, 'st', 2) + R(92, 27, 54, 9, 'wd', 3) + R(62, 17, 34, 16, 'st', 2) + Ln('M86 20 L86 11', '#c3ccd8', 2.4) + Cc(86, 10, 2.6, 'st') +
                R(78, 5, 66, 10, 'bk', 4) + R(86, 4, 4, 12, 'gd') + R(130, 4, 4, 12, 'gd') + R(86, 14, 4, 6, 'bk') + R(130, 14, 4, 6, 'bk') + Cc(80, 10, 4.4, 'gl') + Ln('M66 33 Q72 45 84 34', '#2c333f', 3) + HL(82, 21, 114) },
        { vb: [152, 92], a: [52, 29], m: 148, svg: // crossbow
            Pg('0,28 22,28 22,44 6,50', 'wd') + R(14, 31, 130, 9, 'wd', 3) + R(44, 26, 102, 3.4, '#e3d3a8', 1) + Pg('148,27.7 138,23 138,32.4', 'st') +
                Ln('M106 6 Q136 36 106 68', '#2b333f', 8) + Ln('M106 6 Q134 36 106 68', '#4b5668', 2) + Ln('M106 6 L86 30 L106 68', '#e5e7eb', 1.6) + R(96, 26, 16, 20, 'bk', 3) +
                R(46, 40, 24, 12, 'bk', 3) + Pg('48,42 64,42 60,70 46,68', 'wd') + Ln('M70 48 Q76 58 86 46', '#2c333f', 3) + R(60, 20, 5, 7, 'bk') },
        { vb: [212, 84], a: [68, 26], m: 208, svg: // marksman rifle (dmr)
            Pg('4,22 60,18 60,44 30,52 6,44', 'bk') + R(20, 14, 30, 6, 'st', 3) + R(58, 16, 72, 20, 'bk', 3) + R(124, 18, 58, 16, 'st', 3) + R(124, 14, 58, 4, 'bk') + rep(4, (i) => R(130 + i * 12, 22, 6, 8, '#12151c', 2)) +
                R(168, 19, 40, 14, 'bk', 4) + R(180, 23, 28, 6, 'st', 2) + R(76, 3, 60, 11, 'bk', 4) + Cc(77, 8.5, 5.4, 'gl') + R(92, 2, 4, 13, 'gd') + R(118, 2, 4, 13, 'gd') + R(86, 13, 6, 5, 'st') + R(112, 13, 6, 5, 'st') +
                Ln('M148 36 L142 58', '#9aa5b6', 2.4) + Ln('M156 36 L164 58', '#9aa5b6', 2.4) + R(80, 36, 18, 28, 'bk', 2) + Pg('60,36 78,36 74,68 56,66', 'bk') + HL(60, 17, 68) },
        { vb: [252, 96], a: [80, 31], m: 250, svg: // heavy sniper
            Pg('4,28 72,24 72,52 38,64 6,56', 'bk') + R(14, 20, 42, 7, 'st', 3) + R(126, 27, 96, 9, 'st', 2) + R(220, 22, 30, 19, 'bk', 3) + rep(3, (i) => R(228 + i * 6, 24, 2.4, 15, '#0b0d12')) +
                R(70, 21, 66, 24, 'bk', 3) + R(74, 16, 58, 5, 'st', 2) + R(86, 3, 94, 15, 'bk', 6) + Cc(89, 10.5, 8, 'gl') + Cc(176, 10.5, 7, 'bk') + R(104, 2, 5, 17, 'gd') + R(152, 2, 5, 17, 'gd') + R(124, 0, 12, 5, 'st', 2) +
                R(100, 44, 32, 18, 'bk', 2) + Pg('68,45 88,45 82,78 62,74', 'bk') + Ln('M172 40 L160 90', '#9aa5b6', 3) + Ln('M184 40 L198 90', '#9aa5b6', 3) + R(154, 88, 14, 4, 'bk', 2) + R(192, 88, 14, 4, 'bk', 2) + HL(128, 28, 92) },
        { vb: [196, 98], a: [58, 44], m: 192, svg: // minigun
            R(100, 30, 88, 8, 'st', 3) + R(100, 40, 88, 8, 'st', 3) + R(100, 50, 88, 8, 'st', 3) + R(122, 26, 8, 36, 'bk', 2) + R(156, 26, 8, 36, 'bk', 2) + R(182, 26, 10, 36, 'st', 2) +
                R(76, 24, 32, 40, 'bk', 6) + R(34, 28, 46, 32, 'st', 5) + rep(4, (i) => R(40 + i * 9, 31, 4, 26, '#1c212b', 1)) + R(30, 66, 52, 26, 'ol', 3) + R(48, 62, 16, 4, 'bk', 2) +
                rep(5, (i) => R(84 + i * 7, 64 - i * 3, 6, 8, 'gd', 1.5)) + R(40, 12, 44, 6, 'bk', 3) + R(46, 16, 4, 12, 'bk') + R(76, 16, 4, 10, 'bk') + R(104, 20, 10, 5, 'bk') + HL(102, 31, 84) },
        { vb: [234, 92], a: [86, 38], m: 228, svg: // rocket launcher
            R(22, 24, 186, 28, 'ol', 12) + R(2, 18, 34, 40, 'ol', 8) + R(4, 24, 10, 28, '#0b0d12', 5) + R(198, 20, 18, 36, 'bk', 5) + Pg('212,28 232,38 212,48', 'rd') +
                R(60, 22, 6, 32, 'bk', 2) + R(150, 22, 6, 32, 'bk', 2) + R(104, 34, 24, 8, 'gd', 2) + R(122, 50, 14, 28, 'bk', 4) + Pg('72,50 90,50 86,80 68,78', 'bk') + R(100, 13, 16, 9, 'st', 2) + R(28, 10, 46, 8, 'bk', 3) + HL(24, 26, 182) },
        { vb: [172, 92], a: [60, 34], m: 170, svg: // grenade launcher
            R(86, 24, 78, 22, 'st', 9) + R(158, 20, 12, 30, 'bk', 4) + R(58, 18, 36, 34, 'st', 8) + Cc(76, 24, 4.5, 'gd') + Cc(87, 31, 4.5, 'gd') + Cc(83, 43, 4.5, 'gd') + Cc(69, 43, 4.5, 'gd') + Cc(65, 31, 4.5, 'gd') + Cc(76, 35, 3, 'bk') +
                R(52, 12, 24, 12, 'bk', 3) + R(112, 46, 12, 28, 'bk', 4) + Pg('52,50 72,50 66,82 46,78', 'bk') + R(6, 26, 48, 10, 'bk', 4) + R(0, 21, 10, 22, 'st', 3) + R(100, 10, 5, 14, 'st') + HL(88, 25, 74) },
        { vb: [192, 86], a: [64, 31], m: 190, svg: // plasma rifle
            Pg('8,26 36,22 36,48 8,42', 'wh') + R(10, 28, 22, 3, 'gl') + Pg('34,22 120,16 152,22 182,27 182,39 152,43 120,47 34,45', 'wh') + R(40, 40, 112, 6, 'bk', 3) + R(84, 20, 46, 13, 'gl', 6.5) + HL(90, 22, 34) +
                R(40, 27, 36, 3, 'gl') + R(136, 30, 40, 3, 'gl') + Pg('150,19 190,26 190,30 150,29', 'st') + Pg('150,43 190,36 190,32 150,33', 'st') + Cc(186, 31, 6, 'gl') + Cc(186, 31, 2.6, '#ffffff') +
                Pg('58,45 78,45 74,75 54,72', 'bk') + R(100, 10, 26, 7, 'bk', 3) + Cc(113, 13.5, 2, 'gl') },
        { vb: [194, 82], a: [62, 29], m: 192, svg: // laser rifle
            Pg('6,22 32,20 32,42 6,38', 'bk') + R(8, 27, 22, 3, 'rd') + Pg('30,18 96,14 122,18 122,42 96,46 30,44', 'bk') + R(70, 23, 40, 11, 'rd', 5.5) + HL(74, 25, 30) +
                rep(5, (i) => R(122 + i * 12, 18, 5, 22, 'rd', 2)) + R(120, 26, 70, 6, 'st', 3) + Cc(190, 29, 6, 'rd') + Cc(190, 29, 2.6, '#ffffff') + Pg('52,44 72,44 68,74 48,70', 'bk') + R(60, 8, 52, 5, 'st', 2) + R(72, 3, 8, 6, 'bk', 2) },
        { vb: [246, 92], a: [76, 36], m: 242, svg: // railgun
            Pg('4,26 50,22 50,52 4,46', 'bk') + R(8, 32, 36, 4, 'gl') + R(96, 22, 146, 7, 'st', 2) + R(96, 42, 146, 7, 'st', 2) + R(96, 31, 146, 9, 'gl', 4) + rep(5, (i) => R(112 + i * 24, 17, 8, 38, 'gd', 2)) +
                R(48, 16, 56, 40, 'bk', 7) + R(56, 22, 40, 8, 'gl', 3) + R(56, 36, 40, 8, 'gl', 3) + Cc(240, 35.5, 5, 'gl') + Pg('62,56 84,56 80,86 58,82', 'bk') + R(72, 6, 42, 9, 'bk', 3) + Cc(75, 10.5, 3.4, 'gl') + HL(98, 23, 140) },
        { vb: [202, 98], a: [58, 44], m: 196, svg: // flamethrower
            R(8, 22, 66, 54, 'or', 18) + R(26, 22, 6, 54, 'bk') + R(50, 22, 6, 54, 'bk') + R(30, 13, 14, 10, 'st', 2) + HL(14, 28, 52) + Ln('M72 54 Q88 70 98 56', '#2b303c', 5) +
                R(78, 36, 58, 18, 'bk', 4) + R(132, 40, 58, 9, 'st', 3) + R(180, 36, 14, 17, 'bk', 3) + R(140, 33, 34, 3, 'gd') + Pg('194,38 202,44.5 194,51', 'or') + Pg('194,41 198,44.5 194,48', 'gd') +
                Pg('90,54 108,54 104,84 86,82', 'bk') + R(150, 50, 10, 24, 'bk', 3) + HL(134, 41, 50) },
        { vb: [192, 88], a: [66, 27], m: 188, svg: // auto shotgun
            Pg('4,24 60,18 60,42 30,50 6,42', 'bk') + R(8, 28, 26, 3, 'gd') + R(58, 14, 68, 24, 'bk', 3) + R(64, 9, 52, 5, 'st', 2) + R(74, 17, 22, 3, 'gd') + R(124, 20, 64, 10, 'st', 3) + R(176, 19, 12, 12, 'bk', 2) +
                R(124, 32, 50, 10, 'bk', 3) + Cc(98, 62, 24, 'bk') + Cc(98, 62, 19, 'st') + Cc(98, 62, 9, 'bk') + rep(6, (i) => '<rect x="97" y="46" width="2" height="10" fill="#14171e" transform="rotate(' + i * 60 + ' 98 62)"/>') +
                Pg('58,38 76,38 72,70 54,68', 'bk') + R(112, 10, 6, 10, 'st') + HL(60, 15, 64) },
    ];
    const GUNKEYS = WP.map((w) => w.k);
    A.GUNS = GUNS;
    const svgCache = [], urlCache = [];
    A.gunSvg = (wid) => svgCache[wid] || (svgCache[wid] = '<svg xmlns="http://www.w3.org/2000/svg" width="' + GUNS[wid].vb[0] + '" height="' + GUNS[wid].vb[1] + '" viewBox="0 0 ' + GUNS[wid].vb[0] + ' ' + GUNS[wid].vb[1] + '">' + DEFS + GUNS[wid].svg + '</svg>');
    A.gunUrl = (wid) => urlCache[wid] || (urlCache[wid] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(A.gunSvg(wid)));
    A.gunImg = (wid, cls) => '<img class="' + (cls || 'gun') + '" alt="' + WP[wid].n + '" src="' + A.gunUrl(wid) + '" draggable="false">';
    // in-game scale: the grip-to-muzzle distance equals the weapon's `len` so bullets leave exactly at the barrel tip
    A.meta = (wid) => {
        const g = GUNS[wid], S = WP[wid].len / (g.m - g.a[0]);
        return { S, ax: g.a[0], ay: g.a[1], w: g.vb[0], h: g.vb[1] };
    };
    // ---------------- raster sprites (SVG -> canvas, drawn fast every frame) ----------------
    const sprites = [];
    function sprite(wid) {
        let s = sprites[wid];
        if (s)
            return s.ready ? s : null;
        s = sprites[wid] = { ready: false, failed: false, cv: null };
        try {
            const img = new Image(), g = GUNS[wid];
            img.onload = () => {
                try {
                    const cv = document.createElement('canvas');
                    cv.width = g.vb[0] * 2;
                    cv.height = g.vb[1] * 2;
                    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                    s.cv = cv;
                    s.ready = true;
                } catch (e) {
                    s.failed = true;
                }
            };
            img.onerror = () => {
                s.failed = true;
            };
            img.src = A.gunUrl(wid);
        } catch (e) {
            s.failed = true;
        }
        return null;
    }
    A.preload = () => {
        for (let i = 0; i < GUNS.length; i++)
            sprite(i);
    };
    A.ready = () => sprites.length === GUNS.length && sprites.every((s) => s && (s.ready || s.failed));
    function fallbackGun(ctx, wid) {
        const w = WP[wid];
        ctx.fillStyle = '#2a2f3a';
        ctx.fillRect(0, -2.5, w.len, 5);
        ctx.fillStyle = '#6b7280';
        ctx.fillRect(-6, -2, 8, 4);
    }
    // draws the gun with its hand-anchor at (0,0), muzzle toward +x
    A.drawGun = (ctx, wid) => {
        const s = sprite(wid), m = A.meta(wid);
        if (!s) {
            fallbackGun(ctx, wid);
            return;
        }
        ctx.drawImage(s.cv, -m.ax * m.S, -m.ay * m.S, m.w * m.S, m.h * m.S);
    };
    // draws the gun scaled to fit in a box (map pickups, hud)
    A.drawIcon = (ctx, wid, cx, cy, bw, bh) => {
        const s = sprite(wid), g = GUNS[wid];
        if (!s)
            return;
        const k = Math.min(bw / g.vb[0], bh / g.vb[1]);
        ctx.drawImage(s.cv, cx - g.vb[0] * k / 2, cy - g.vb[1] * k / 2, g.vb[0] * k, g.vb[1] * k);
    };
    // ---------------- character ----------------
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
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
        return 'rgb(' + c(n >> 16) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
    }
    A.shade = shade;
    // look = {g,s,c,h,hc,k,hd,j}; pose = {f,aim,run,t,grounded,vx,vy,jet,gun,flash,acc,detail}
    A.drawChar = function (ctx, L, P) {
        const girl = L.g === 'f', F = P.f || 1, t = P.t || 0, o = WARD.outfits[L.g][L.s], jet = WARD.jets[L.j];
        const sk = WARD.skins[L.k], hcol = WARD.hairColors[L.hc], acc = P.acc || WARD.colors[L.c], hr = girl ? 6.9 : 7.2;
        const gr = P.grounded !== false, moving = gr && Math.abs(P.vx || 0) > 20, run = P.run || 0;
        const bob = moving ? Math.abs(Math.sin(run)) * 1.2 : gr ? Math.sin(t * 2.4) * 0.45 : 0;
        const sway = moving ? Math.sin(run * 1.3) * 2 : Math.sin(t * 2) * 0.8, air = !gr, big = !!P.detail;
        const skD = shade(sk, 0.86), line = 'rgba(12,16,26,.55)';
        ctx.save();
        ctx.lineJoin = 'round';
        // ---- back hair (behind everything)
        ctx.fillStyle = hcol;
        if (girl) {
            if (L.h === 0) {
                ctx.beginPath();
                ctx.moveTo(-F * 4, 2);
                ctx.quadraticCurveTo(-F * (13 + sway), 2 + bob, -F * (11 + sway * 1.5), (air ? 14 : 19) + bob);
                ctx.quadraticCurveTo(-F * 8, 9, -F * 5, 8);
                ctx.closePath();
                ctx.fill();
            } else if (L.h === 1) {
                ctx.beginPath();
                ctx.ellipse(-F * 1.2, 8.4 + bob * 0.5, 8, 8.4, 0, 0, PI2);
                ctx.fill();
            } else if (L.h === 2) {
                ctx.beginPath();
                ctx.moveTo(-F * 6.5, 2 + bob);
                ctx.quadraticCurveTo(-F * 11, 14, -F * (9 + sway * 0.5), 27);
                ctx.lineTo(-F * 2, 25);
                ctx.lineTo(-F * 2, 8);
                ctx.closePath();
                ctx.fill();
            } else if (L.h === 3) {
                for (let i = 0; i < 5; i++) {
                    ctx.beginPath();
                    ctx.arc(-F * (6 + i * 1.5 + sway * i * 0.18), 7 + i * 3.4 + bob, 2.5 - i * 0.22, 0, PI2);
                    ctx.fill();
                }
            } else if (L.h === 4) {
                ctx.beginPath();
                ctx.arc(-F * 3.6, -2.4 + bob * 0.5, 3.8, 0, PI2);
                ctx.fill();
            }
        }
        // ---- jetpack
        const jx = -F * 11;
        ctx.fillStyle = jet.c;
        rr(ctx, jx - 3.6, 11 + bob, 7.2, 17, 2.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.28)';
        ctx.fillRect(jx - 2.6, 12 + bob, 1.5, 14);
        ctx.fillStyle = '#2b3342';
        rr(ctx, jx - 3, 27 + bob, 6, 3.2, 1);
        ctx.fill();
        if (P.jet) {
            const fl = 14 + (P.flick != null ? P.flick : Math.random()) * 12, g = ctx.createLinearGradient(0, 29, 0, 29 + fl);
            g.addColorStop(0, jet.f[0]);
            g.addColorStop(0.5, jet.f[1]);
            g.addColorStop(1, 'rgba(255,80,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(jx - 3.4, 29.5 + bob);
            ctx.lineTo(jx + 3.4, 29.5 + bob);
            ctx.lineTo(jx, 29.5 + fl);
            ctx.closePath();
            ctx.fill();
        }
        // ---- legs
        const sw = moving ? Math.sin(run) * 6 : 0, legH = gr || (P.vy || 0) > 0 ? 14 : 10, bt = o.bt;
        const legCol = o.bot, bootCol = '#1b2030';
        for (let s = -1; s <= 1; s += 2) {
            const lx = s < 0 ? -6 + sw : 1 - sw;
            ctx.fillStyle = bt === 'shorts' ? sk : legCol;
            rr(ctx, lx, 26, 5, legH, 2);
            ctx.fill();
            if (bt === 'shorts') {
                ctx.fillStyle = legCol;
                rr(ctx, lx - 0.4, 26, 5.8, 6.4, 2);
                ctx.fill();
            }
            ctx.fillStyle = bootCol;
            rr(ctx, lx - 0.4, 26 + legH - 4.4, 5.8, 4.4, 1.6);
            ctx.fill();
            if (o.st === 'armor') {
                ctx.fillStyle = o.tr;
                rr(ctx, lx - 0.4, 31, 5.8, 3.6, 1.4);
                ctx.fill();
            }
            if (o.st === 'camo') {
                ctx.fillStyle = 'rgba(0,0,0,.22)';
                ctx.beginPath();
                ctx.ellipse(lx + 2.5, 31 + s, 2, 1.4, 0, 0, PI2);
                ctx.fill();
            }
            if (o.st === 'suit') {
                ctx.fillStyle = o.tr;
                ctx.fillRect(lx + 2, 27, 1, legH - 5);
            }
            if (o.st === 'cyber') {
                ctx.fillStyle = o.tr;
                ctx.fillRect(lx + 2.2, 27, 0.9, legH - 5);
            }
        }
        if (bt === 'skirt') {
            ctx.fillStyle = o.top;
            ctx.beginPath();
            ctx.moveTo(-7.4, 25.6);
            ctx.lineTo(7.4, 25.6);
            ctx.lineTo(9.6, 33 + (moving ? Math.sin(run) * 0.6 : 0));
            ctx.lineTo(-9.6, 33 + (moving ? Math.cos(run) * 0.6 : 0));
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = o.tr;
            ctx.fillRect(-9.2, 32, 18.4, 1.2);
        }
        // ---- torso
        const ty = bob * 0.6;
        ctx.save();
        ctx.translate(0, ty);
        if (o.st === 'hoodie') {
            ctx.fillStyle = shade(o.top, 0.8);
            ctx.beginPath();
            ctx.ellipse(-F * 3, 11.8, 6.4, 3.8, 0, 0, PI2);
            ctx.fill();
        }
        ctx.fillStyle = o.top;
        if (girl) {
            ctx.beginPath();
            ctx.moveTo(-7.4, 12.6);
            ctx.quadraticCurveTo(-7.8, 11, -5.6, 11);
            ctx.lineTo(5.6, 11);
            ctx.quadraticCurveTo(7.8, 11, 7.4, 12.6);
            ctx.lineTo(6.1, 27.6);
            ctx.lineTo(-6.1, 27.6);
            ctx.closePath();
            ctx.fill();
        } else {
            rr(ctx, -8, 11, 16, 17, 4);
            ctx.fill();
        }
        if (o.st === 'camo') {
            ctx.fillStyle = o.tr;
            ctx.globalAlpha = 0.55;
            for (const b of [[-4, 16, 3.4, 2.2], [3, 21, 4, 2.4], [-2, 25, 2.6, 1.6], [5, 15, 2.2, 1.6]]) {
                ctx.beginPath();
                ctx.ellipse(b[0], b[1], b[2], b[3], 0.4, 0, PI2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        } else if (o.st === 'armor') {
            ctx.fillStyle = o.tr;
            rr(ctx, -5.6, 13, 11.2, 9, 2.4);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.16)';
            ctx.fillRect(-4.8, 13.6, 9.6, 1.4);
            rr(ctx, -10, 10.6, 5.4, 5, 2);
            ctx.fillStyle = o.tr;
            ctx.fill();
            rr(ctx, 4.6, 10.6, 5.4, 5, 2);
            ctx.fill();
            ctx.fillStyle = '#10141c';
            ctx.fillRect(-7, 21.6, 3.6, 3.4);
            ctx.fillRect(3.4, 21.6, 3.6, 3.4);
        } else if (o.st === 'arctic') {
            ctx.fillStyle = o.tr;
            ctx.fillRect(-8, 17, 16, 1.6);
            ctx.fillRect(-8, 22, 16, 1.2);
            ctx.fillStyle = '#ffffff';
            for (let i = -2; i <= 2; i++) {
                ctx.beginPath();
                ctx.arc(i * 2.6, 11.4, 2.3, 0, PI2);
                ctx.fill();
            }
        } else if (o.st === 'hoodie') {
            ctx.fillStyle = shade(o.top, 0.78);
            rr(ctx, -5, 20.4, 10, 5, 1.6);
            ctx.fill();
            ctx.strokeStyle = o.tr;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(-1.6, 12);
            ctx.lineTo(-1.8, 17.5);
            ctx.moveTo(1.6, 12);
            ctx.lineTo(1.8, 17.5);
            ctx.stroke();
        } else if (o.st === 'suit') {
            ctx.fillStyle = o.tr;
            ctx.fillRect(-0.5, 11, 1, 14);
            ctx.beginPath();
            ctx.arc(-4.4, 16.4, 2, 0, PI2);
            ctx.fillStyle = acc;
            ctx.fill();
            ctx.fillStyle = o.tr;
            ctx.fillRect(-8, 21, 16, 1);
        } else if (o.st === 'cyber') {
            ctx.strokeStyle = o.tr;
            ctx.lineWidth = 0.9;
            if (big) {
                ctx.shadowColor = o.tr;
                ctx.shadowBlur = 6;
            }
            ctx.beginPath();
            ctx.moveTo(-7.4, 15);
            ctx.lineTo(-2, 15);
            ctx.lineTo(0, 18);
            ctx.lineTo(0, 25);
            ctx.moveTo(7.4, 15);
            ctx.lineTo(2, 15);
            ctx.lineTo(0, 18);
            ctx.moveTo(-5, 22);
            ctx.lineTo(-1.6, 22);
            ctx.stroke();
            ctx.shadowBlur = 0;
        } else if (o.st === 'royal') {
            ctx.fillStyle = acc;
            ctx.beginPath();
            ctx.moveTo(-8, 12);
            ctx.lineTo(-4.4, 11.4);
            ctx.lineTo(8, 24.6);
            ctx.lineTo(4.6, 26.2);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = o.tr;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.arc(F * 1.6, 14.4 + i * 4, 1, 0, PI2);
                ctx.fill();
            }
            rr(ctx, -10, 10.4, 5.4, 2.8, 1);
            ctx.fill();
            rr(ctx, 4.6, 10.4, 5.4, 2.8, 1);
            ctx.fill();
        }
        ctx.fillStyle = '#171b25';
        ctx.fillRect(-8, 24.2, 16, 2.4);
        ctx.fillStyle = o.tr;
        ctx.fillRect(-1.6, 24.2, 3.2, 2.4);
        ctx.restore();
        // ---- neck + head
        ctx.fillStyle = skD;
        ctx.fillRect(-2, 11.4 + ty, 4, 3.4);
        const hy = 6 + bob * 0.5;
        ctx.fillStyle = sk;
        ctx.beginPath();
        ctx.arc(0, hy, hr, 0, PI2);
        ctx.fill();
        ctx.fillStyle = skD;
        ctx.beginPath();
        ctx.arc(-F * 3.9, hy + 1.2, 1.5, 0, PI2);
        ctx.fill();
        // face
        const blink = (t % 4.2) > 4.08;
        ctx.fillStyle = '#ffffff';
        if (!blink) {
            ctx.beginPath();
            ctx.ellipse(F * 3, hy - 0.2, 1.7, 1.5, 0, 0, PI2);
            ctx.fill();
        }
        ctx.fillStyle = '#1b2230';
        if (!blink) {
            ctx.beginPath();
            ctx.arc(F * 3.5, hy - 0.2, 0.95, 0, PI2);
            ctx.fill();
        } else
            ctx.fillRect(F * 2.2 - 0.2, hy - 0.4, 2.6, 0.7);
        ctx.strokeStyle = girl ? '#161a22' : hcol;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(F * 1.6, hy - 2.7);
        ctx.lineTo(F * 4.4, hy - 2.4);
        ctx.stroke();
        if (girl) {
            ctx.beginPath();
            ctx.moveTo(F * 4.4, hy - 1.3);
            ctx.lineTo(F * 5.7, hy - 2.1);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,110,140,.38)';
            ctx.beginPath();
            ctx.arc(F * 3.8, hy + 2.6, 1.5, 0, PI2);
            ctx.fill();
        }
        ctx.strokeStyle = girl ? '#b13a57' : 'rgba(80,30,20,.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(F * 2.4, hy + 3.7);
        ctx.quadraticCurveTo(F * 3.4, hy + 4.5, F * 4.5, hy + 3.7);
        ctx.stroke();
        // ---- front hair
        ctx.fillStyle = hcol;
        const cap = (rad, top) => {
            ctx.beginPath();
            ctx.arc(0, hy - 0.4, rad, Math.PI, 0);
            ctx.lineTo(rad, hy - 2.7 + (top || 0));
            ctx.quadraticCurveTo(0, hy - 3.6 + (top || 0), -rad, hy - 2.7 + (top || 0));
            ctx.closePath();
            ctx.fill();
        };
        if (!girl) {
            if (L.h === 0) {
                cap(hr + 0.6);
            } else if (L.h === 1) {
                cap(hr + 0.5);
                for (let i = 0; i < 5; i++) {
                    const x = -6 + i * 3;
                    ctx.beginPath();
                    ctx.moveTo(x - 1.9, hy - 5.6);
                    ctx.lineTo(x + 0.4, hy - 6 - [3.4, 5, 4.2, 5, 3.4][i]);
                    ctx.lineTo(x + 2.3, hy - 5.6);
                    ctx.closePath();
                    ctx.fill();
                }
            } else if (L.h === 2) {
                ctx.globalAlpha = 0.8;
                cap(hr + 0.1, -0.8);
                ctx.globalAlpha = 1;
            } else if (L.h === 3) {
                cap(hr - 0.4, -1.2);
                ctx.beginPath();
                ctx.moveTo(-F * 5.4, hy - 5);
                ctx.lineTo(-F * 3, hy - 11);
                ctx.lineTo(F * 0.4, hy - 9.4);
                ctx.lineTo(F * 1.6, hy - 11.4);
                ctx.lineTo(F * 3.4, hy - 6.6);
                ctx.lineTo(F * 4.2, hy - 4.8);
                ctx.closePath();
                ctx.fill();
            } else if (L.h === 4) {
                for (let a = 0; a < 7; a++) {
                    const an = Math.PI + (a / 6) * Math.PI;
                    ctx.beginPath();
                    ctx.arc(Math.cos(an) * (hr - 0.4), hy - 0.4 + Math.sin(an) * (hr - 0.4), 2.7, 0, PI2);
                    ctx.fill();
                }
                cap(hr - 1, 0.6);
            } else {
                cap(hr + 0.7);
                ctx.beginPath();
                ctx.ellipse(-F * 6.6, hy + 0.2, 2.6, 4.6, 0, 0, PI2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,.35)';
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.arc(0, hy - 0.6, hr - 0.9, Math.PI * 1.15, Math.PI * 1.7);
                ctx.stroke();
            }
        } else {
            cap(hr + 0.6, L.h === 5 ? -0.8 : 0);
            ctx.beginPath();
            ctx.moveTo(F * (hr + 0.5), hy - 3.6);
            ctx.quadraticCurveTo(F * (hr * 0.5), hy + 1.4, F * 0.4, hy - 2.2);
            ctx.lineTo(F * 0.4, hy - 5.4);
            ctx.closePath();
            ctx.fill();
            if (L.h === 0) {
                ctx.fillStyle = acc;
                ctx.beginPath();
                ctx.arc(-F * 5.2, hy - 1.4, 1.4, 0, PI2);
                ctx.fill();
            }
        }
        // ---- headgear
        const hd = L.hd, hg = shade(o.top, 0.7);
        if (hd === 1) {
            ctx.fillStyle = '#4a5363';
            ctx.beginPath();
            ctx.arc(0, hy - 0.8, hr + 1.4, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = acc;
            ctx.fillRect(-(hr + 1.4), hy - 1.6, 2 * (hr + 1.4), 1.8);
            ctx.fillStyle = 'rgba(255,255,255,.22)';
            ctx.beginPath();
            ctx.ellipse(-F * 2, hy - 5.8, 3, 1.1, -0.3, 0, PI2);
            ctx.fill();
        } else if (hd === 2) {
            ctx.fillStyle = acc;
            ctx.beginPath();
            ctx.arc(0, hy - 0.6, hr + 0.9, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = shade(acc, 0.72);
            ctx.beginPath();
            ctx.ellipse(F * (hr + 1.6), hy - 1.6, 4.8, 1.5, 0, 0, PI2);
            ctx.fill();
        } else if (hd === 3) {
            ctx.fillStyle = acc;
            ctx.fillRect(-(hr + 0.5), hy - 3.6, 2 * (hr + 0.5), 2.5);
            ctx.beginPath();
            ctx.moveTo(-F * (hr + 0.2), hy - 3);
            ctx.lineTo(-F * (hr + 5), hy - 4.8 + sway * 0.3);
            ctx.lineTo(-F * (hr + 4), hy - 1);
            ctx.closePath();
            ctx.fill();
        } else if (hd === 4) {
            ctx.save();
            ctx.translate(-F * 0.8, hy - 5.4);
            ctx.rotate(-F * 0.28);
            ctx.fillStyle = shade(acc, 0.8);
            ctx.beginPath();
            ctx.ellipse(0, 0, hr + 2.4, 3.5, 0, 0, PI2);
            ctx.fill();
            ctx.fillRect(-0.5, -4.4, 1, 1.8);
            ctx.restore();
        } else if (hd === 5) {
            ctx.strokeStyle = '#242a35';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, hy - 0.4, hr + 0.8, Math.PI * 1.04, Math.PI * 1.98);
            ctx.stroke();
            ctx.fillStyle = '#242a35';
            ctx.beginPath();
            ctx.arc(-F * 0.8, hy + 1, 2.8, 0, PI2);
            ctx.fill();
            ctx.fillStyle = acc;
            ctx.beginPath();
            ctx.arc(-F * 0.8, hy + 1, 1.2, 0, PI2);
            ctx.fill();
            ctx.strokeStyle = '#242a35';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(F * 0.4, hy + 3);
            ctx.quadraticCurveTo(F * 3, hy + 6.8, F * 5, hy + 5.6);
            ctx.stroke();
            ctx.fillStyle = '#242a35';
            ctx.beginPath();
            ctx.arc(F * 5, hy + 5.6, 1, 0, PI2);
            ctx.fill();
        } else if (hd === 6) {
            ctx.fillStyle = '#2b3342';
            ctx.fillRect(-(hr + 0.7), hy - 4.2, 2 * (hr + 0.7), 2.4);
            const lg = ctx.createLinearGradient(0, hy - 6, 0, hy - 1);
            lg.addColorStop(0, '#fff');
            lg.addColorStop(0.35, acc);
            lg.addColorStop(1, shade(acc, 0.5));
            ctx.fillStyle = lg;
            rr(ctx, F > 0 ? 0.6 : -8.2, hy - 6.4, 7.6, 4.6, 2);
            ctx.fill();
            ctx.strokeStyle = '#1b2230';
            ctx.lineWidth = 0.8;
            ctx.stroke();
        }
        // ---- arm + gun (rotates with aim)
        const wid = P.gun != null ? P.gun : 0, mt = A.meta(wid), w = WP[wid];
        ctx.save();
        ctx.translate(0, 16 + ty);
        ctx.rotate(P.aim || 0);
        if (F < 0)
            ctx.scale(1, -1);
        ctx.fillStyle = o.top;
        rr(ctx, -1.2, -2.4, 9.4, 4.8, 2.2);
        ctx.fill();
        ctx.fillStyle = acc;
        ctx.fillRect(3.2, -2.4, 1.8, 4.8);
        if (!P.nogun) {
            ctx.save();
            ctx.translate(8, 0);
            A.drawGun(ctx, wid);
            ctx.restore();
        }
        ctx.fillStyle = sk;
        ctx.beginPath();
        ctx.arc(8.6, 0.4, 2.3, 0, PI2);
        ctx.fill();
        if (w.len >= 22 && !P.nogun) {
            ctx.beginPath();
            ctx.arc(8 + w.len * 0.55, 1.2, 2.1, 0, PI2);
            ctx.fill();
        }
        if (P.flash > 0 && !w.hitscan && !P.nogun) {
            const k = Math.min(1, P.flash / 0.05), L2 = (w.rocket || w.rec > 60 ? 15 : 10) * (0.6 + 0.4 * k), x0 = 8 + w.len;
            ctx.globalAlpha = Math.min(1, k + 0.3);
            ctx.fillStyle = w.col;
            ctx.beginPath();
            ctx.moveTo(x0, 0);
            ctx.lineTo(x0 + L2 * 0.4, -L2 * 0.38);
            ctx.lineTo(x0 + L2, 0);
            ctx.lineTo(x0 + L2 * 0.4, L2 * 0.38);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.moveTo(x0, 0);
            ctx.lineTo(x0 + L2 * 0.5, -L2 * 0.16);
            ctx.lineTo(x0 + L2 * 0.62, 0);
            ctx.lineTo(x0 + L2 * 0.5, L2 * 0.16);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
        }
        ctx.restore();
        ctx.restore();
    };
    // renders an idle, slowly aiming character into a UI canvas (menus / wardrobe)
    A.preview = function (cv, L, t, opt) {
        opt = opt || {};
        const ctx = cv.getContext('2d'), w = cv.width, h = cv.height, ng = !!opt.nogun;
        const s = (ng ? Math.min(w / 34, h / 54) : Math.min(w / 74, h / 56)) * (opt.zoom || 1), cx = ng ? w / 2 : w / 2 - 8 * s, ty = h / 2 - 16 * s;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (!opt.noShadow) {
            ctx.fillStyle = 'rgba(0,0,0,.28)';
            ctx.beginPath();
            ctx.ellipse(cx + 3 * s, ty + 41.5 * s, 12 * s, 2.2 * s, 0, 0, PI2);
            ctx.fill();
        }
        ctx.setTransform(s, 0, 0, s, cx, ty);
        A.drawChar(ctx, L, { f: opt.face || 1, aim: opt.aim != null ? opt.aim : -0.2 + Math.sin(t * 0.8) * 0.14, t, grounded: true, vx: 0, vy: 0, run: 0, gun: opt.gun != null ? opt.gun : L.a, detail: true, nogun: ng });
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    return A;
}
// =====================================================================
// AUDIO  (procedural, baked into AudioBuffers once; clean, positional, compressed)
// =====================================================================
function MilAudio(D) {
    const WP = D.WEAPONS, TAU = Math.PI * 2;
    const S = { on: true, vol: 0.85, ctx: null, nv: 0, bufs: {}, panner: false, listener: { x: 0, y: 0 }, jets: [], baked: false };
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    function rng(seed) {
        let s = (seed >>> 0) || 0x9e3779b9;
        return () => {
            s ^= s << 13;
            s >>>= 0;
            s ^= s >>> 17;
            s ^= s << 5;
            s >>>= 0;
            return s / 2147483648 - 1;
        };
    }
    // ---- sample synthesis -------------------------------------------------
    // ck: crack (highpassed noise), bd: body (swept lowpass noise), th: low thump (swept sine), tl: tail (dark noise),
    // ring: metallic ring, zap: energy chirp, wh: swept band-pass whoosh, cr: debris crackle count
    function synth(sr, R, seed) {
        const n = Math.max(1, (sr * R.dur) | 0), out = new Float32Array(n), nz = rng(seed);
        let hpY = 0, hpX = 0, l1 = 0, l2 = 0, t1 = 0, t2 = 0, ph = 0, rph = 0, zph = 0, bLo = 0, bBand = 0;
        const hpA = Math.exp(-TAU * (R.ckF || 2500) / sr), tdl = R.tdl == null ? 0.012 : R.tdl;
        for (let i = 0; i < n; i++) {
            const t = i / sr, w = nz();
            let v = 0;
            if (R.ck) {
                hpY = hpA * (hpY + w - hpX);
                hpX = w;
                v += hpY * R.ck * Math.exp(-t * (R.ckD || 400));
            }
            if (R.bd) {
                const fc = R.bF1 + (R.bF0 - R.bF1) * Math.exp(-t * (R.bS || 40)), g = 1 - Math.exp(-TAU * fc / sr);
                l1 += g * (w - l1);
                l2 += g * (l1 - l2);
                v += l2 * R.bd * Math.exp(-t * (R.bD || 30));
            }
            if (R.th) {
                const f = R.tF1 + (R.tF0 - R.tF1) * Math.exp(-t * (R.tS || 25));
                ph += TAU * f / sr;
                v += Math.sin(ph) * R.th * Math.exp(-t * (R.tD || 20));
            }
            if (R.tl && t >= tdl) {
                const te = t - tdl, g = 1 - Math.exp(-TAU * (R.tF || 700) / sr);
                t1 += g * (w - t1);
                t2 += g * (t1 - t2);
                v += t2 * R.tl * Math.exp(-te * (R.tD2 || 5)) * (1 - Math.exp(-te * 120));
            }
            if (R.ring) {
                rph += TAU * R.ring.f / sr;
                v += Math.sin(rph) * R.ring.a * Math.exp(-t * R.ring.d) * (1 - Math.exp(-t * 400));
            }
            if (R.zap) {
                const z = R.zap, f = z.f1 + (z.f0 - z.f1) * Math.exp(-t * z.s);
                zph += TAU * f / sr;
                v += (z.saw ? ((zph / TAU) % 1) * 2 - 1 : Math.sin(zph)) * z.a * Math.exp(-t * z.d) * (1 - Math.exp(-t * 500));
            }
            if (R.wh) {
                const h = R.wh, fc = Math.min(6000, h.f0 + (h.f1 - h.f0) * Math.min(1, t / h.t)), f = 2 * Math.sin(Math.PI * fc / sr);
                bLo += f * bBand;
                const hi = w - bLo - 0.6 * bBand;
                bBand += f * hi;
                v += bBand * h.a * Math.min(1, t * h.in) * Math.exp(-Math.max(0, t - h.hold) * h.d);
            }
            out[i] = v;
        }
        if (R.cr) { // debris crackle
            for (let c = 0; c < R.cr; c++) {
                const st = ((0.12 + (nz() * 0.5 + 0.5) * (R.dur - 0.5)) * sr) | 0, a = (0.15 + (nz() * 0.5 + 0.5) * 0.35) * (1 - st / n * 0.6), len = Math.min(n - st, (sr * 0.03) | 0);
                for (let k = 0; k < len; k++)
                    out[st + k] += nz() * a * Math.exp(-k / (sr * 0.005));
            }
        }
        let pk = 0;
        for (let i = 0; i < n; i++) {
            const x = Math.tanh(out[i] * 1.15);
            out[i] = x;
            const a = x < 0 ? -x : x;
            if (a > pk)
                pk = a;
        }
        const g = (R.gain || 0.9) / (pk || 1), fade = Math.min(n, (sr * 0.008) | 0);
        for (let i = 0; i < n; i++) {
            let v = out[i] * g;
            if (i > n - fade)
                v *= (n - i) / fade;
            out[i] = v;
        }
        return out;
    }
    // gun recipes (one signature per weapon)
    const REC = {
        pistol: { dur: 0.9, ck: 0.9, ckF: 2800, ckD: 600, bd: 0.9, bF0: 3200, bF1: 700, bS: 90, bD: 55, th: 0.55, tF0: 210, tF1: 75, tS: 40, tD: 38, tl: 0.28, tF: 900, tD2: 6, gain: 0.85 },
        revolver: { dur: 1.2, ck: 1, ckF: 2400, ckD: 450, bd: 1, bF0: 2600, bF1: 420, bS: 70, bD: 38, th: 0.8, tF0: 150, tF1: 55, tS: 30, tD: 24, tl: 0.4, tF: 800, tD2: 4.5, ring: { f: 1450, a: 0.05, d: 9 }, gain: 0.92 },
        uzi: { dur: 0.35, ck: 0.9, ckF: 3600, ckD: 900, bd: 0.8, bF0: 3800, bF1: 1100, bS: 110, bD: 85, th: 0.4, tF0: 240, tF1: 110, tS: 60, tD: 70, tl: 0.14, tF: 1200, tD2: 14, gain: 0.7 },
        smg: { dur: 0.42, ck: 0.9, ckF: 3200, ckD: 800, bd: 0.85, bF0: 3400, bF1: 900, bS: 100, bD: 70, th: 0.45, tF0: 200, tF1: 90, tS: 55, tD: 60, tl: 0.16, tF: 1100, tD2: 11, gain: 0.75 },
        carbine: { dur: 0.55, ck: 1, ckF: 3000, ckD: 650, bd: 0.9, bF0: 3000, bF1: 800, bS: 85, bD: 55, th: 0.55, tF0: 180, tF1: 80, tS: 45, tD: 48, tl: 0.22, tF: 1000, tD2: 8, gain: 0.8 },
        ak: { dur: 0.7, ck: 1, ckF: 2600, ckD: 520, bd: 1, bF0: 2700, bF1: 600, bS: 80, bD: 46, th: 0.7, tF0: 160, tF1: 65, tS: 38, tD: 34, tl: 0.3, tF: 900, tD2: 6.5, gain: 0.86 },
        shotgun: { dur: 1.1, ck: 0.9, ckF: 1800, ckD: 300, bd: 1.2, bF0: 2000, bF1: 260, bS: 55, bD: 26, th: 1, tF0: 110, tF1: 42, tS: 26, tD: 16, tl: 0.5, tF: 650, tD2: 4, gain: 0.95 },
        dbl: { dur: 1.2, ck: 1, ckF: 1700, ckD: 280, bd: 1.3, bF0: 1900, bF1: 230, bS: 50, bD: 22, th: 1.1, tF0: 100, tF1: 38, tS: 24, tD: 14, tl: 0.55, tF: 600, tD2: 3.6, gain: 1 },
        hunter: { dur: 1.4, ck: 1.1, ckF: 2200, ckD: 380, bd: 1, bF0: 2300, bF1: 330, bS: 60, bD: 30, th: 0.9, tF0: 130, tF1: 50, tS: 30, tD: 20, tl: 0.5, tF: 700, tD2: 3.4, ring: { f: 1100, a: 0.04, d: 8 }, gain: 0.92 },
        crossbow: { dur: 0.6, ck: 0.3, ckF: 3500, ckD: 900, zap: { f0: 420, f1: 130, s: 28, a: 0.7, d: 9 }, wh: { f0: 1800, f1: 700, t: 0.12, a: 0.5, in: 200, hold: 0.02, d: 22 }, ring: { f: 240, a: 0.35, d: 11 }, gain: 0.6 },
        dmr: { dur: 0.9, ck: 1.1, ckF: 3000, ckD: 600, bd: 0.95, bF0: 2900, bF1: 540, bS: 75, bD: 40, th: 0.7, tF0: 150, tF1: 60, tS: 36, tD: 28, tl: 0.35, tF: 850, tD2: 5.4, gain: 0.88 },
        sniper: { dur: 1.9, ck: 1.3, ckF: 2000, ckD: 300, bd: 1.1, bF0: 2200, bF1: 220, bS: 44, bD: 20, th: 1.1, tF0: 100, tF1: 34, tS: 20, tD: 10, tl: 0.7, tF: 520, tD2: 2.4, ring: { f: 900, a: 0.05, d: 6 }, gain: 1 },
        minigun: { dur: 0.3, ck: 0.8, ckF: 3000, ckD: 800, bd: 0.9, bF0: 2800, bF1: 700, bS: 100, bD: 80, th: 0.6, tF0: 190, tF1: 90, tS: 60, tD: 75, tl: 0.14, tF: 1000, tD2: 12, gain: 0.66 },
        rocket: { dur: 1.4, ck: 0.3, ckF: 1500, ckD: 200, bd: 0.5, bF0: 1500, bF1: 200, bS: 40, bD: 18, th: 0.7, tF0: 90, tF1: 40, tS: 20, tD: 12, wh: { f0: 300, f1: 2400, t: 0.35, a: 1.1, in: 40, hold: 0.25, d: 3.6 }, tl: 0.3, tF: 500, tD2: 3.4, gain: 0.95 },
        gl: { dur: 0.7, ck: 0.5, ckF: 1600, ckD: 400, bd: 0.7, bF0: 1400, bF1: 300, bS: 70, bD: 40, th: 1, tF0: 140, tF1: 70, tS: 30, tD: 26, ring: { f: 170, a: 0.35, d: 14 }, tl: 0.2, tF: 600, tD2: 7, gain: 0.85 },
        plasma: { dur: 0.5, zap: { f0: 1700, f1: 360, s: 22, a: 0.8, d: 7 }, wh: { f0: 3000, f1: 1500, t: 0.2, a: 0.35, in: 300, hold: 0.02, d: 18 }, ring: { f: 2200, a: 0.12, d: 16 }, th: 0.3, tF0: 200, tF1: 90, tS: 40, tD: 50, gain: 0.7 },
        laser: { dur: 0.18, zap: { f0: 2600, f1: 1500, s: 20, a: 0.7, d: 16, saw: 1 }, wh: { f0: 5000, f1: 3500, t: 0.1, a: 0.25, in: 500, hold: 0.01, d: 30 }, gain: 0.5 },
        rail: { dur: 1.6, ck: 1, ckF: 2600, ckD: 400, bd: 0.8, bF0: 2500, bF1: 300, bS: 50, bD: 20, th: 1.1, tF0: 120, tF1: 40, tS: 18, tD: 9, zap: { f0: 3000, f1: 200, s: 14, a: 0.4, d: 6 }, ring: { f: 1300, a: 0.18, d: 4 }, tl: 0.5, tF: 700, tD2: 3, gain: 0.95 },
        flame: { dur: 0.28, wh: { f0: 1100, f1: 650, t: 0.1, a: 1, in: 80, hold: 0.05, d: 12 }, bd: 0.4, bF0: 900, bF1: 400, bS: 30, bD: 14, gain: 0.55 },
        autosg: { dur: 0.8, ck: 0.9, ckF: 1900, ckD: 340, bd: 1.1, bF0: 2100, bF1: 300, bS: 60, bD: 30, th: 0.9, tF0: 115, tF1: 46, tS: 26, tD: 18, tl: 0.35, tF: 700, tD2: 5, gain: 0.9 },
        // effects
        grenade: { dur: 0.32, wh: { f0: 1300, f1: 260, t: 0.28, a: 0.65, in: 90, hold: 0.015, d: 13 }, ck: 0.12, ckF: 3200, ckD: 900, gain: 0.62 },
        boom: { dur: 2.3, ck: 0.5, ckF: 1400, ckD: 80, bd: 1.2, bF0: 1800, bF1: 110, bS: 7, bD: 3.4, th: 1.3, tF0: 75, tF1: 26, tS: 5, tD: 3.2, tl: 0.9, tF: 380, tD2: 1.9, tdl: 0.05, cr: 26, gain: 1 },
        bounce: { dur: 0.25, ring: { f: 2600, a: 0.5, d: 30 }, ck: 0.3, ckF: 4000, ckD: 700, gain: 0.4 },
        hit: { dur: 0.09, ring: { f: 1800, a: 0.5, d: 60 }, ck: 0.4, ckF: 4000, ckD: 500, gain: 0.5 },
        hurt: { dur: 0.32, bd: 0.8, bF0: 900, bF1: 200, bS: 30, bD: 14, th: 0.7, tF0: 160, tF1: 70, tS: 20, tD: 14, gain: 0.75 },
        die: { dur: 0.9, th: 0.9, tF0: 140, tF1: 40, tS: 6, tD: 5, bd: 0.5, bF0: 700, bF1: 140, bS: 10, bD: 7, tl: 0.25, tF: 400, tD2: 5, gain: 0.8 },
        empty: { dur: 0.07, ck: 0.8, ckF: 2500, ckD: 700, ring: { f: 1500, a: 0.3, d: 50 }, gain: 0.45 },
        magout: { dur: 0.1, ck: 0.9, ckF: 1400, ckD: 200, th: 0.4, tF0: 420, tF1: 200, tS: 60, tD: 50, gain: 0.5 },
        magin: { dur: 0.16, bd: 0.7, bF0: 1400, bF1: 300, bS: 40, bD: 30, th: 0.6, tF0: 200, tF1: 90, tS: 40, tD: 30, ck: 0.5, ckF: 1800, ckD: 300, gain: 0.55 },
        rack: { dur: 0.22, wh: { f0: 2500, f1: 1200, t: 0.1, a: 0.9, in: 500, hold: 0.03, d: 14 }, ck: 0.7, ckF: 2500, ckD: 350, ring: { f: 1700, a: 0.12, d: 22 }, gain: 0.5 },
        shellin: { dur: 0.11, ck: 0.6, ckF: 2200, ckD: 350, th: 0.4, tF0: 260, tF1: 140, tS: 50, tD: 50, gain: 0.5 },
        charge: { dur: 0.8, zap: { f0: 300, f1: 1900, s: 5, a: 0.5, d: 2.4 }, wh: { f0: 800, f1: 3200, t: 0.6, a: 0.25, in: 30, hold: 0.5, d: 10 }, gain: 0.45 },
        casing: { dur: 0.3, ring: { f: 4300, a: 0.5, d: 26 }, ck: 0.3, ckF: 5000, ckD: 600, gain: 0.3 },
    };
    const VARIANTS = { pistol: 2, revolver: 2, uzi: 3, smg: 3, carbine: 3, ak: 3, shotgun: 2, dbl: 2, hunter: 2, minigun: 3, plasma: 2, laser: 3, flame: 3, autosg: 2, dmr: 2, boom: 2, bounce: 2, casing: 3 };
    function bake1(name) {
        const c = S.ctx, R = REC[name];
        if (!c || !R || S.bufs[name])
            return;
        const nvar = VARIANTS[name] || 1, arr = [];
        for (let v = 0; v < nvar; v++) {
            const f = synth(c.sampleRate, R, 1000 + v * 7717 + name.length * 131), b = c.createBuffer(1, f.length, c.sampleRate);
            if (b.copyToChannel)
                b.copyToChannel(f, 0);
            else
                b.getChannelData(0).set(f);
            arr.push(b);
        }
        S.bufs[name] = arr;
    }
    function bakeAll() {
        const names = Object.keys(REC);
        let i = 0;
        (function next() {
            if (!S.ctx)
                return;
            const t0 = Date.now();
            while (i < names.length && Date.now() - t0 < 12)
                bake1(names[i++]);
            if (i < names.length)
                setTimeout(next, 0);
            else
                S.baked = true;
        })();
    }
    // ---- graph ------------------------------------------------------------
    function buildGraph() {
        const c = S.ctx;
        S.master = c.createGain();
        S.master.gain.value = S.vol;
        S.comp = c.createDynamicsCompressor();
        S.comp.threshold.value = -17;
        S.comp.knee.value = 14;
        S.comp.ratio.value = 5;
        S.comp.attack.value = 0.003;
        S.comp.release.value = 0.2;
        S.hp = c.createBiquadFilter();
        S.hp.type = 'highpass';
        S.hp.frequency.value = 26;
        S.dry = c.createGain();
        S.wet = c.createGain();
        S.wet.gain.value = 0.3;
        S.conv = c.createConvolver();
        const len = (c.sampleRate * 2.0) | 0, ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const d = ir.getChannelData(ch), r = rng(77 + ch * 999);
            let lp = 0;
            for (let i = 0; i < len; i++) {
                const t = i / c.sampleRate, k = 0.55 * Math.exp(-t * 1.4) + 0.04;
                lp += k * (r() - lp);
                d[i] = lp * Math.exp(-t * 2.7) * (1 - Math.exp(-t * 70)) * 3.2;
            }
        }
        S.conv.buffer = ir;
        S.dry.connect(S.hp);
        S.hp.connect(S.comp);
        S.wet.connect(S.conv);
        S.conv.connect(S.comp);
        S.comp.connect(S.master);
        S.master.connect(c.destination);
        S.panner = typeof c.createStereoPanner === 'function';
        const n = c.sampleRate | 0;
        S.noise = c.createBuffer(1, n, c.sampleRate);
        const nd = S.noise.getChannelData(0), r = rng(4242);
        for (let i = 0; i < n; i++)
            nd[i] = r();
    }
    S.unlock = function () {
        if (!S.ctx) {
            try {
                const C = window.AudioContext || window.webkitAudioContext;
                if (!C)
                    return false;
                S.ctx = new C({ latencyHint: 'interactive' });
                buildGraph();
                bakeAll();
            } catch (e) {
                S.ctx = null;
                return false;
            }
        }
        if (S.ctx.state === 'suspended')
            S.ctx.resume();
        return true;
    };
    S.setVol = (v) => {
        S.vol = clamp(v, 0, 1);
        if (S.master)
            S.master.gain.setTargetAtTime(S.on ? S.vol : 0, S.ctx.currentTime, 0.02);
    };
    S.setOn = (on) => {
        S.on = !!on;
        if (S.master)
            S.master.gain.setTargetAtTime(S.on ? S.vol : 0, S.ctx.currentTime, 0.02);
        if (!S.on)
            for (const j of S.jets)
                if (j)
                    j.g.gain.value = 0;
    };
    S.setReverb = (verb) => {
        if (S.wet)
            S.wet.gain.setTargetAtTime(0.12 + 0.5 * (verb || 0), S.ctx.currentTime, 0.05);
    };
    // ---- playback ---------------------------------------------------------
    S.play = function (name, o) {
        const c = S.ctx;
        if (!c || !S.on || S.nv > 28)
            return null;
        if (c.state === 'suspended') c.resume().catch(() => { });
        if (!S.bufs[name])
            bake1(name);
        const arr = S.bufs[name];
        if (!arr)
            return null;
        o = o || {};
        const src = c.createBufferSource();
        src.buffer = arr[(Math.random() * arr.length) | 0];
        src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * 0.05);
        let node = src;
        if (o.lp && o.lp < 16000) {
            const f = c.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = o.lp;
            f.Q.value = 0.4;
            node.connect(f);
            node = f;
        }
        const g = c.createGain();
        g.gain.value = o.vol == null ? 1 : o.vol;
        node.connect(g);
        node = g;
        if (S.panner && o.pan) {
            const p = c.createStereoPanner();
            p.pan.value = clamp(o.pan, -1, 1);
            node.connect(p);
            node = p;
        }
        node.connect(S.dry);
        if (o.wet !== 0)
            node.connect(S.wet);
        S.nv++;
        src.onended = () => {
            S.nv--;
        };
        src.start(0);
        return src;
    };
    // positional play relative to the listener (the camera)
    S.at = function (name, x, y, o) {
        o = o || {};
        const dx = x - S.listener.x, dy = y - S.listener.y, d = o.self ? 0 : Math.hypot(dx, dy);
        return S.play(name, {
            vol: (o.vol == null ? 1 : o.vol) * (o.self ? 1 : Math.max(0.14, Math.pow(Math.max(0, 1 - d / 2400), 1.35))),
            pan: o.self ? 0 : clamp(dx / 1000, -1, 1) * 0.85, lp: o.self ? 0 : Math.max(1300, 17000 * Math.exp(-d / 850)), rate: o.rate, wet: o.wet,
        });
    };
    S.shot = (wid, x, y, self) => {
        const w = WP[wid];
        if (w)
            S.at(w.k, x, y, { self, vol: self ? 1 : 0.9 });
    };
    S.boom = (x, y, r) => S.at('boom', x, y, { vol: 1, rate: r && r < 100 ? 1.15 : 1 });
    S.grenade = (x, y, self) => S.at('grenade', x, y, { self, vol: 0.82 });
    S.hit = () => S.play('hit', { vol: 0.7, wet: 0 });
    S.hurt = () => S.play('hurt', { vol: 0.9, wet: 0.2 });
    S.die = (x, y) => S.at('die', x, y, { vol: 0.9 });
    S.empty = (x, y, self) => S.at('empty', x, y, { self, vol: 0.8 });
    S.bounce = (x, y) => S.at('bounce', x, y, { vol: 0.7 });
    S.casing = (x, y) => S.at('casing', x, y, { vol: 0.6, wet: 0.1 });
    S.tone = function (f, dur, type, vol, f2, when) {
        const c = S.ctx;
        if (!c || !S.on)
            return;
        const t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(f, t);
        if (f2)
            o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(S.dry);
        o.start(t);
        o.stop(t + dur + 0.03);
    };
    S.pick = (x, y, self) => {
        if (self) {
            S.tone(660, 0.1, 'triangle', 0.13);
            S.tone(990, 0.14, 'triangle', 0.13, 0, 0.07);
        } else
            S.at('magout', x, y, { vol: 0.5 });
    };
    S.ui = (k) => {
        if (k === 'click')
            S.tone(1250, 0.035, 'square', 0.05);
        else if (k === 'ok') {
            S.tone(520, 0.08, 'triangle', 0.12);
            S.tone(780, 0.1, 'triangle', 0.12, 0, 0.06);
        } else if (k === 'back')
            S.tone(420, 0.07, 'triangle', 0.1, 300);
    };
    S.beep = (go) => {
        if (go) {
            S.tone(880, 0.35, 'square', 0.1);
            S.tone(1320, 0.4, 'triangle', 0.1, 0, 0.02);
        } else
            S.tone(520, 0.14, 'square', 0.08);
    };
    S.win = () => [523, 659, 784, 1046].forEach((f, i) => S.tone(f, 0.24, 'triangle', 0.16, 0, i * 0.13));
    S.lose = () => [392, 330, 262].forEach((f, i) => S.tone(f, 0.32, 'triangle', 0.14, 0, i * 0.2));
    // reload: mechanical sounds timed across the reload duration, matched to the weapon type
    S.reload = function (wid, dur, x, y, self) {
        const w = WP[wid];
        if (!w || !S.ctx)
            return;
        const at = (f, nm, vol) => setTimeout(() => S.at(nm, x, y, { self, vol: vol || 0.8 }), Math.max(0, f * dur * 1000));
        const k = w.k;
        if (k === 'shotgun' || k === 'dbl' || k === 'autosg') {
            const n = k === 'dbl' ? 2 : 3;
            for (let i = 0; i < n; i++)
                at(0.15 + i * (0.65 / n), 'shellin');
            at(0.9, 'rack');
        } else if (k === 'hunter' || k === 'sniper' || k === 'dmr') {
            at(0.2, 'magout');
            at(0.55, 'magin');
            at(0.82, 'rack');
            at(0.92, 'rack', 0.6);
        } else if (w.energy || w.hitscan)
            at(0.05, 'charge', 0.9);
        else if (k === 'rocket' || k === 'gl') {
            at(0.25, 'magin');
            at(0.8, 'rack');
        } else if (k === 'minigun' || k === 'flame') {
            at(0.2, 'magin');
            at(0.7, 'magin');
        } else if (k === 'crossbow') {
            at(0.3, 'rack');
            at(0.75, 'magin');
        } else {
            at(0.15, 'magout');
            at(0.6, 'magin');
            if (w.tier > 0 && k !== 'pistol' && k !== 'revolver')
                at(0.9, 'rack', 0.7);
        }
    };
    // ---- jetpack loops (0 = me, 1 = nearest other) --------------------------
    function makeJet() {
        const c = S.ctx, src = c.createBufferSource();
        src.buffer = S.noise;
        src.loop = true;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 520;
        bp.Q.value = 0.7;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2600;
        const g = c.createGain();
        g.gain.value = 0;
        const o = c.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 56;
        const og = c.createGain();
        og.gain.value = 0.35;
        src.connect(bp);
        bp.connect(lp);
        lp.connect(g);
        o.connect(og);
        og.connect(g);
        let out = g, pan = null;
        if (S.panner) {
            pan = c.createStereoPanner();
            g.connect(pan);
            out = pan;
        }
        out.connect(S.dry);
        src.start();
        o.start();
        return { g, bp, pan };
    }
    S.jetSet = function (slot, level, x, y, self) {
        const c = S.ctx;
        if (!c)
            return;
        let j = S.jets[slot];
        if (!j) {
            if (level <= 0)
                return;
            j = S.jets[slot] = makeJet();
        }
        const d = self ? 0 : Math.hypot(x - S.listener.x, y - S.listener.y), att = self ? 1 : Math.max(0, 1 - d / 1500);
        j.g.gain.setTargetAtTime(S.on ? level * 0.07 * att * att : 0, c.currentTime, 0.05);
        j.bp.frequency.setTargetAtTime(480 + level * 300, c.currentTime, 0.08);
        if (j.pan && !self)
            j.pan.pan.setTargetAtTime(clamp((x - S.listener.x) / 1000, -1, 1) * 0.8, c.currentTime, 0.05);
    };
    S.jetOff = () => {
        for (let i = 0; i < S.jets.length; i++)
            if (S.jets[i])
                S.jets[i].g.gain.setTargetAtTime(0, S.ctx.currentTime, 0.04);
    };
    S.synth = synth;
    S.REC = REC;
    return S;
}
// =====================================================================
// NET  (browser side transport: WebSocket first, SSE + batched POST as a fallback)
// =====================================================================
function MilNet() {
    const N = { st: 'idle', mode: '', rtt: 0, onmsg: null, onopen: null, onclose: null, want: false };
    let ws = null, es = null, cid = '', q = [], busy = false, qTimer = 0, tries = 0, pingT = 0, retryT = 0, noWs = false, sseTick = 0;
    try {
        noWs = sessionStorage.getItem('mil_nows') === '1';
    } catch (e) { }
    function opened(m) {
        N.st = 'open';
        tries = 0;
        clearInterval(pingT);
        pingT = setInterval(() => N.send(['pi', Date.now()]), 2000);
        N.send(['pi', Date.now()]);
        if (N.onopen)
            N.onopen(m);
    }
    function closed(keep) {
        clearInterval(pingT);
        const was = N.st === 'open';
        N.st = N.want ? 'connecting' : 'idle';
        if (was && N.onclose)
            N.onclose();
        if (N.want && !keep)
            retry();
    }
    function retry() {
        clearTimeout(retryT);
        if (!N.want)
            return;
        retryT = setTimeout(go, Math.min(4000, 350 * Math.pow(2, tries++)));
    }
    function dispatch(m) {
        if (!Array.isArray(m))
            return;
        if (m[0] === 'po') {
            const r = Date.now() - m[1];
            N.rtt = N.rtt ? N.rtt * 0.7 + r * 0.3 : r;
            return;
        }
        if (N.onmsg)
            N.onmsg(m);
    }
    function parse(e) {
        try {
            return JSON.parse(e.data);
        } catch (er) {
            return null;
        }
    }
    function openWs(tk) {
        let done = false, sock;
        try {
            sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/militia/ws?tk=' + encodeURIComponent(tk));
        } catch (e) {
            failWs();
            return;
        }
        ws = sock;
        const to = setTimeout(() => {
            if (!done) {
                done = true;
                try {
                    sock.close();
                } catch (e) { }
                failWs();
            }
        }, 4500);
        sock.onmessage = (e) => {
            const m = parse(e);
            if (!m)
                return;
            if (!done && m[0] === 'hi') {
                done = true;
                clearTimeout(to);
                N.mode = 'ws';
                opened(m);
                return;
            }
            dispatch(m);
        };
        sock.onclose = () => {
            clearTimeout(to);
            if (!done) {
                done = true;
                failWs();
                return;
            }
            if (ws === sock) {
                ws = null;
                closed();
            }
        };
        sock.onerror = () => { };
    }
    function failWs() {
        noWs = true;
        try {
            sessionStorage.setItem('mil_nows', '1');
        } catch (e) { }
        if (N.want)
            openSse();
    }
    function openSse() {
        let src;
        try {
            src = new EventSource('/api/militia/net/stream');
        } catch (e) {
            retry();
            return;
        }
        es = src;
        src.onmessage = (e) => {
            const m = parse(e);
            if (!m)
                return;
            if (m[0] === 'hi') {
                cid = m[1];
                N.mode = 'sse';
                opened(m);
                return;
            }
            dispatch(m);
        };
        src.onerror = () => {
            if (es !== src)
                return;
            if (src.readyState === 2) {
                es = null;
                closed();
            } else if (N.st === 'open')
                closed(true); // the browser reconnects by itself
        };
    }
    function flush() {
        if (busy || !q.length || !cid)
            return;
        const batch = q;
        q = [];
        busy = true;
        fetch('/api/militia/net/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ c: cid, m: batch }), keepalive: true, credentials: 'same-origin' })
            .then(() => { }, () => { }).then(() => {
            busy = false;
            if (q.length)
                setTimeout(flush, 0);
        });
    }
    function go() {
        if (!N.want || N.st === 'open')
            return;
        fetch('/api/militia/net/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
            .then((j) => {
            if (!N.want)
                return;
            if (j.ws && !noWs && typeof WebSocket !== 'undefined')
                openWs(j.tk);
            else
                openSse();
        })
            .catch(() => {
            if (N.want) {
                N.st = 'connecting';
                retry();
            }
        });
    }
    N.connect = function () {
        N.want = true;
        if (N.st === 'open' || N.st === 'connecting')
            return;
        N.st = 'connecting';
        tries = 0;
        go();
    };
    N.send = function (m) {
        if (N.st !== 'open')
            return false;
        if (N.mode === 'ws') {
            if (!ws || ws.readyState !== 1)
                return false;
            if (m[0] === 's' && ws.bufferedAmount > 32768)
                return false;
            ws.send(JSON.stringify(m));
            return true;
        }
        if (m[0] === 's') {
            // SSE is the fallback transport; retain 2 of every 3 snapshots (20 Hz)
            // instead of dropping half of them (15 Hz), so remote movement stays smoother.
            if ((sseTick++ % 3) === 2)
                return true;
            for (let i = q.length - 1; i >= 0; i--)
                if (q[i][0] === 's') {
                    q.splice(i, 1);
                    break;
                }
        }
        q.push(m);
        if (!qTimer)
            qTimer = setTimeout(() => {
                qTimer = 0;
                flush();
            }, 12);
        return true;
    };
    N.close = function () {
        if (N.mode === 'sse' && cid && q.length) {
            try {
                fetch('/api/militia/net/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ c: cid, m: q }), keepalive: true, credentials: 'same-origin' }).catch(() => { });
            } catch (e) { }
        }
        N.want = false;
        clearTimeout(retryT);
        clearInterval(pingT);
        N.st = 'idle';
        q = [];
        try {
            if (ws)
                ws.close();
        } catch (e) { }
        try {
            if (es)
                es.close();
        } catch (e) { }
        ws = null;
        es = null;
        cid = '';
    };
    return N;
}
// =====================================================================
// CLIENT  (runs in the browser): menus, wardrobe, armory, lobby, input, rendering, loop
// =====================================================================
function client(BOOT) {
    'use strict';
    const D = MilData(), EN = MilEngine(D), ART = MilArt(D), AU = MilAudio(D), NET = MilNet();
    const WP = D.WEAPONS, WARD = D.WARD, PI2 = Math.PI * 2;
    const $ = (s) => document.querySelector(s);
    const stage = $('#stage'), cv = $('#cv'), ui = $('#ui'), toastEl = $('#toast');
    const ctx = cv.getContext('2d', { alpha: false, desynchronized: true }) || cv.getContext('2d');
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    const touchy = !finePointer && (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
    const jparse = (s, d) => {
        try {
            const v = JSON.parse(s);
            return v == null ? d : v;
        } catch (e) {
            return d;
        }
    };
    const LS = { get(k, d) {
            try {
                const v = localStorage.getItem(k);
                return v == null ? d : v;
            } catch (e) {
                return d;
            }
        }, set(k, v) {
            try {
                localStorage.setItem(k, v);
            } catch (e) { }
        } };
    // ---------- settings / profile ----------
    const SET = Object.assign({ sfx: 1, vol: 85, gfx: 'auto', radar: 0, aim: 1, fps: 0 }, jparse(LS.get('mil_set', '{}'), {}));
    if (LS.get('mil_set', null) === null && LS.get('mil_sfx', '1') === '0')
        SET.sfx = 0;
    const saveSet = () => LS.set('mil_set', JSON.stringify(SET));
    let PROF = null, profT = 0;
    if (BOOT.prof)
        PROF = D.cleanProf(BOOT.prof);
    else {
        const lp = jparse(LS.get('mil_prof', ''), null);
        if (lp && lp.g)
            PROF = D.cleanProf(lp);
    }
    function saveProf(now) {
        LS.set('mil_prof', JSON.stringify(PROF));
        clearTimeout(profT);
        profT = setTimeout(() => {
            try {
                fetch('/api/militia/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(PROF), credentials: 'same-origin' }).catch(() => { });
            } catch (e) { }
        }, now ? 0 : 700);
    }
    const ratingText = () => (BOOT.onl ? 'Rating ' + BOOT.onl.r + ' · ' + BOOT.onl.w + 'W ' + BOOT.onl.l + 'L' : 'Unranked · play online to get rated');
    // ---------- state ----------
    const GFX = { low: { dpr: 1, parts: 100 }, med: { dpr: 1.25, parts: 220 }, high: { dpr: 2, parts: 600 } };
    let qual = SET.gfx === 'low' ? 'low' : SET.gfx === 'high' ? 'high' : (touchy ? 'med' : 'high');
    let SW = 800, SH = 400, DPR = 1, rot = false, LW = 0, LH = 0, UIS = 1, skyKey = '', skyCv = null;
    const bgCache = {}, customBgs = {}, svgBgs = {}, MAP_SVG = MilMapSvg(), bgUrls = (BOOT && BOOT.bgs && typeof BOOT.bgs === 'object') ? BOOT.bgs : {};
    let E = null, scene = 'boot', acc = 0, lastT = 0, shake = 0, hurt = 0, overShown = false, startedAt = 0, alpha = 0, ovl = false, OL = null;
    let hitMark = 0, hitKill = false, cdNum = 0, cdT = 0, goT = 0, fps = 60, fpsN = 0, fpsAcc = 0, qT = 0, lostT = 0, wTab = 's', afTier = 0, chosenG = '', TUT = false, emoteOpen = false;
    const pops = [];
    const cam = { x: 0, y: 0 }, keys = {}, mouse = { x: 0, y: 0, seen: false, down: false }, sticks = { l: null, r: null };
    const TR = { p: new Float32Array(240), n: 0, hit: false };
    const DEF = { mode: 'dm', map: 0, scale: 2, bots: 3, diff: 'normal', kills: 15 };
    const MAP_SIZES = [[1, '1× Normal'], [2, '2× Large'], [3, '3× XL'], [4, '4× Huge']];
    const cleanScale = (v) => { const n = Number(v); return [1, 2, 3, 4].includes(n) ? n : 2; };
    const P = Object.assign({}, DEF, jparse(LS.get('mil_prefs', '{}'), {}));
    P.scale = cleanScale(P.scale);
    const saveP = () => LS.set('mil_prefs', JSON.stringify(P));
    const LB = { st: 'idle', code: '', room: null, queue: 0, top: null, autoCreate: false, autoInvite: false };
    const INV = { open: false, list: null, loading: false, q: '', sent: {}, busy: {} };
    const previews = [];
    const ACT = {};
    // ---------- stage + forced landscape ----------
    function layout(force) {
        const W = Math.max(1, Math.round(window.innerWidth || document.documentElement.clientWidth || 1));
        const H = Math.max(1, Math.round(window.innerHeight || document.documentElement.clientHeight || 1));
        const nextRot = touchy && H > W; // CSS rotation is for touch phones/tablets only; never rotate a desktop PC window.
        const nextSW = nextRot ? H : W, nextSH = nextRot ? W : H;
        const nextDPR = Math.min(GFX[qual].dpr, window.devicePixelRatio || 1);
        if (!force && W === LW && H === LH && nextRot === rot && nextDPR === DPR)
            return;
        LW = W;
        LH = H;
        rot = nextRot;
        SW = nextSW;
        SH = nextSH;
        DPR = nextDPR;
        UIS = clamp(SH / 400, 0.8, 1.4);
        stage.style.width = SW + 'px';
        stage.style.height = SH + 'px';
        stage.style.transform = rot ? 'translate3d(' + W + 'px,0,0) rotate(90deg)' : 'none';
        const cw = Math.max(1, Math.round(SW * DPR)), ch = Math.max(1, Math.round(SH * DPR));
        if (cv.width !== cw) cv.width = cw;
        if (cv.height !== ch) cv.height = ch;
        cv.style.width = SW + 'px';
        cv.style.height = SH + 'px';
        ui.style.fontSize = clamp(SH / 28, 11, 17) + 'px';
        skyKey = '';
        for (const bk of Object.keys(bgCache))
            delete bgCache[bk];
    }
    let rzT = 0, layoutTimers = [];
    const onResize = () => {
        clearTimeout(rzT);
        rzT = setTimeout(() => layout(true), 45);
    };
    const refreshLayout = () => {
        layout(true);
        layoutTimers.forEach(clearTimeout);
        layoutTimers = [60, 180, 360].map((ms) => setTimeout(() => layout(true), ms));
    };
    addEventListener('resize', onResize, { passive: true });
    addEventListener('orientationchange', refreshLayout, { passive: true });
    document.addEventListener('fullscreenchange', refreshLayout);
    document.addEventListener('webkitfullscreenchange', refreshLayout);
    if (screen.orientation && screen.orientation.addEventListener)
        screen.orientation.addEventListener('change', refreshLayout);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onResize, { passive: true });
        window.visualViewport.addEventListener('scroll', onResize, { passive: true });
    }
    layout(true);
    const toLocal = (e) => {
        if (!rot) {
            const r = stage.getBoundingClientRect();
            return { x: e.clientX - r.left, y: e.clientY - r.top };
        }
        return { x: e.clientY, y: LW - e.clientX };
    };
    function lockLand() {
        if (!touchy) return; // orientation locking is not a desktop feature.
        try {
            if (screen.orientation && screen.orientation.lock)
                screen.orientation.lock('landscape').catch(() => { });
        } catch (e) { }
    }
    function goFull() {
        try {
            const el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
            if (f && !document.fullscreenElement && !document.webkitFullscreenElement) {
                const p = f.call(el);
                if (p && p.then)
                    p.then(() => { lockLand(); refreshLayout(); }, () => { lockLand(); refreshLayout(); });
                else {
                    lockLand();
                    setTimeout(() => refreshLayout(), 80);
                }
            } else {
                lockLand();
                setTimeout(() => refreshLayout(), 80);
            }
        } catch (e) { }
    }
    let wl = null;
    function keepAwake() {
        try {
            if (navigator.wakeLock && !wl)
                navigator.wakeLock.request('screen').then((l) => {
                    wl = l;
                    l.addEventListener('release', () => {
                        wl = null;
                    });
                }, () => { });
        } catch (e) { }
    }
    // block every browser gesture that could move or zoom the page
    for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'])
        document.addEventListener(t, (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => {
        if (!e.target.closest || !e.target.closest('.scroll, .panel'))
            e.preventDefault();
    }, { passive: false });
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    // ---------- audio ----------
    AU.on = !!SET.sfx;
    AU.vol = SET.vol / 100;
    function unlockAudio() {
        if (AU.unlock()) {
            AU.setOn(!!SET.sfx);
            AU.setVol(SET.vol / 100);
        }
    }
    // ---------- ui helpers ----------
    function view(inner, cls) {
        previews.length = 0;
        ui.innerHTML = '<div class="ovl' + (cls ? ' ' + cls : '') + '">' + inner + '</div>';
    }
    function hideUI() {
        previews.length = 0;
        ui.innerHTML = '';
    }
    let toastT = 0;
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('on');
        clearTimeout(toastT);
        toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
    }
    function fit(c) {
        const pr = Math.min(2, window.devicePixelRatio || 1);
        c.width = Math.max(8, Math.round(c.offsetWidth * pr));
        c.height = Math.max(8, Math.round(c.offsetHeight * pr));
    }
    function mountPreview(c, get, opt) {
        if (!c)
            return;
        fit(c);
        previews.push({ cv: c, get, opt: opt || {}, done: false });
    }
    function drawPreviews(ts) {
        for (let i = 0; i < previews.length; i++) {
            const p = previews[i];
            if (p.done || !p.cv.isConnected)
                continue;
            if (p.cv.width < 16 && p.cv.offsetWidth > 0)
                fit(p.cv);
            ART.preview(p.cv, p.get(), ts / 1000 + (p.opt.ph || 0), p.opt);
            if (p.opt.once)
                p.done = true;
        }
    }
    function chips(k, opts, cur, act) {
        return '<div class="chips">' + opts.map((o) => '<button class="chip' + (String(cur) === String(o[0]) ? ' on' : '') + '" data-a="' + (act || 'chip') + '" data-k="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>';
    }
    ui.addEventListener('click', (e) => {
        const el = e.target.closest('[data-a]');
        if (!el || el.disabled)
            return;
        const fn = ACT[el.dataset.a];
        if (!fn)
            return;
        unlockAudio();
        AU.ui('click');
        fn(el, e);
    });
    function exitGame() {
        NET.close();
        if (BOOT.embed && window.parent !== window)
            window.parent.postMessage({ militia: 'close' }, location.origin);
        else
            location.href = '/';
    }
    // ---------- first time: boy or girl ----------
    function showChooser() {
        scene = 'chooser';
        chosenG = '';
        view('<div class="panel chs"><div class="mh"><h1>Choose your pilot</h1><p>Who is flying today? You can restyle outfits any time in the Wardrobe.</p></div>' +
            '<div class="cards"><button class="pc m" data-a="pick" data-g="m"><canvas id="pvm"></canvas><b>Boy</b><span>Recruit camo · Blue</span></button>' +
            '<button class="pc f" data-a="pick" data-g="f"><canvas id="pvf"></canvas><b>Girl</b><span>Recruit camo · Pink</span></button></div>' +
            '<div class="mact"><button class="btn pri big" id="chgo" data-a="chgo" disabled>Start flying</button></div></div>');
        mountPreview($('#pvm'), () => D.DEF.m, { ph: 0 });
        mountPreview($('#pvf'), () => D.DEF.f, { ph: 1.7 });
    }
    ACT.pick = (el) => {
        chosenG = el.dataset.g;
        ui.querySelectorAll('.pc').forEach((c) => c.classList.toggle('on', c === el));
        const b = $('#chgo');
        if (b)
            b.disabled = false;
    };
    ACT.chgo = () => {
        if (!chosenG)
            return;
        PROF = D.cleanProf(D.DEF[chosenG]);
        saveProf(true);
        if (BOOT.join || BOOT.to || LB.autoInvite)
            showLobby();
        else
            showHome();
    };
    // ---------- home ----------
    function showHome() {
        scene = 'home';
        E = null;
        ovl = false;
        INV.open = false;
        if (AU.ctx)
            AU.jetOff();
        if (NET.st !== 'idle')
            NET.close();
        const st = BOOT.stats || { m: 0, w: 0, k: 0, d: 0 };
        view('<div class="panel home"><div class="hl"><canvas class="pv" id="pv"></canvas><div class="pn"><b>' + esc(BOOT.name) + '</b><span>' + esc(ratingText()) + '</span></div></div>' +
            '<div class="hr"><div class="logo">SKY <i>MILITIA</i></div><p class="tag">Jetpack arena shooter · 20 guns · 1v1 online</p>' +
            '<div class="hb"><button class="btn pri big" data-a="online">Online 1v1</button>' +
            '<div class="hrow2">' + (BOOT.canChat !== false ? '<button class="btn big invbtn" data-a="quickinv">Chat Invite</button>' : '') + '<button class="btn big" data-a="practice">Practice vs Bots</button></div>' +
            '<div class="hrow"><button class="btn" data-a="ward">Wardrobe</button><button class="btn" data-a="armory">Armory</button><button class="btn" data-a="settings">Settings</button><button class="btn dng" data-a="exit">Exit</button></div></div>' +
            '<div class="hint">Matches ' + st.m + ' &middot; Wins ' + st.w + ' &middot; Kills ' + st.k + ' &middot; Deaths ' + st.d + '</div></div></div>');
        mountPreview($('#pv'), () => PROF, {});
    }
    ACT.home = () => showHome();
    ACT.exit = () => exitGame();
    ACT.online = () => {
        goFull();
        showLobby();
    };
    ACT.quickinv = () => {
        goFull();
        LB.autoCreate = true;
        LB.autoInvite = true;
        showLobby();
    };
    ACT.practice = () => showPractice();
    ACT.ward = () => showWard();
    ACT.armory = () => showArmory();
    ACT.settings = () => showSettings();
    // ---------- practice (bots) ----------
    function showPractice() {
        scene = 'practice';
        view('<div class="panel"><div class="mh"><h1>Practice</h1><p>Loadout: ' + esc(WP[PROF.a].n) + ' + ' + esc(WP[PROF.b].n) + '</p></div>' +
            '<div class="mrow"><span>Mode</span>' + chips('mode', [['dm', 'Deathmatch'], ['tdm', 'Team']], P.mode) + '</div>' +
            '<div class="mrow"><span>Map</span>' + chips('map', D.MAPS.map((m, i) => [i, m.name]), P.map) + '</div>' +
            '<div class="mrow"><span>Map size</span>' + chips('scale', MAP_SIZES, P.scale) + '</div>' +
            '<div class="mrow"><span>Bots</span>' + chips('bots', [[1, '1'], [3, '3'], [5, '5'], [7, '7']], P.bots) + '</div>' +
            '<div class="mrow"><span>Level</span>' + chips('diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], P.diff) + '</div>' +
            '<div class="mrow"><span>Kills to win</span>' + chips('kills', [[10, '10'], [15, '15'], [25, '25']], P.kills) + '</div>' +
            '<div class="mact"><button class="btn pri" data-a="pplay">Play</button><button class="btn" data-a="armory">Loadout</button><button class="btn" data-a="home">Back</button></div></div>');
    }
    ACT.chip = (el) => {
        const k = el.dataset.k, v = el.dataset.v;
        P[k] = k === 'mode' || k === 'diff' ? v : (k === 'scale' ? cleanScale(v) : Number(v));
        saveP();
        el.parentNode.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
    };
    ACT.pplay = () => {
        unlockAudio();
        goFull();
        startPractice();
    };
    // ---------- wardrobe ----------
    const WTABS = [['s', 'Outfit'], ['c', 'Color'], ['h', 'Hair'], ['hc', 'Hair color'], ['k', 'Skin'], ['hd', 'Headgear'], ['j', 'Jetpack']];
    function swatches(k, list, cur) {
        return '<div class="sws">' + list.map((c, i) => '<button class="sw' + (cur === i ? ' on' : '') + '" style="background:' + c + '" data-a="set" data-k="' + k + '" data-v="' + i + '"></button>').join('') + '</div>';
    }
    function wardOptions() {
        const g = PROF.g;
        if (wTab === 's')
            return '<div class="otiles">' + WARD.outfits[g].map((o, i) => '<button class="otile' + (PROF.s === i ? ' on' : '') + '" data-a="set" data-k="s" data-v="' + i + '"><canvas data-o="' + i + '"></canvas><span>' + o.n + '</span></button>').join('') + '</div>';
        if (wTab === 'c')
            return swatches('c', WARD.colors, PROF.c);
        if (wTab === 'hc')
            return swatches('hc', WARD.hairColors, PROF.hc);
        if (wTab === 'k')
            return swatches('k', WARD.skins, PROF.k);
        if (wTab === 'h')
            return chips('h', WARD.hair[g].map((n, i) => [i, n]), PROF.h, 'set');
        if (wTab === 'hd')
            return chips('hd', WARD.heads.map((n, i) => [i, n]), PROF.hd, 'set');
        return '<div class="sws">' + WARD.jets.map((j, i) => '<button class="sw wide' + (PROF.j === i ? ' on' : '') + '" style="background:' + j.c + '" data-a="set" data-k="j" data-v="' + i + '"><em>' + j.n + '</em></button>').join('') + '</div>';
    }
    function paintOutfitTiles() {
        ui.querySelectorAll('canvas[data-o]').forEach((c) => {
            fit(c);
            ART.preview(c, Object.assign({}, PROF, { s: +c.dataset.o }), 0, { noShadow: true, aim: 1.25, zoom: 1, nogun: true });
        });
    }
    function renderWardOptions() {
        const o = $('#wopts');
        if (o) {
            o.innerHTML = wardOptions();
            if (wTab === 's')
                paintOutfitTiles();
        }
    }
    function showWard() {
        scene = 'ward';
        view('<div class="panel ward"><div class="wl"><canvas class="pv big" id="pvw"></canvas>' +
            '<div class="gsw"><button class="chip' + (PROF.g === 'm' ? ' on' : '') + '" data-a="gender" data-v="m">Boy</button><button class="chip' + (PROF.g === 'f' ? ' on' : '') + '" data-a="gender" data-v="f">Girl</button></div></div>' +
            '<div class="wr"><div class="tabs">' + WTABS.map((t) => '<button class="tab' + (wTab === t[0] ? ' on' : '') + '" data-a="wtab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
            '<div class="scroll wopts" id="wopts">' + wardOptions() + '</div><div class="mact"><button class="btn pri" data-a="home">Done</button></div></div></div>');
        mountPreview($('#pvw'), () => PROF, {});
        if (wTab === 's')
            paintOutfitTiles();
    }
    ACT.wtab = (el) => {
        wTab = el.dataset.v;
        ui.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === el));
        renderWardOptions();
    };
    ACT.set = (el) => {
        PROF[el.dataset.k] = +el.dataset.v;
        PROF = D.cleanProf(PROF);
        saveProf();
        renderWardOptions();
    };
    ACT.gender = (el) => {
        const g = el.dataset.v;
        if (g === PROF.g)
            return;
        PROF = D.cleanProf(Object.assign({}, D.DEF[g], { k: PROF.k, a: PROF.a, b: PROF.b }));
        saveProf(true);
        wTab = 's';
        showWard(); // new gender = that gender's default look (skin tone and loadout are kept)
    };
    // ---------- armory (20 SVG guns, equip loadout) ----------
    const statN = (w) => {
        const dmg = (w.blast ? w.blast : w.dmg * w.pel * (w.pel > 1 ? 0.55 : 1)), rng = w.hitscan ? w.rng2 : w.spd * w.life;
        return [clamp(dmg / 110, 0.05, 1), clamp((1 / w.rate) / 22, 0.05, 1), clamp(rng / 1700, 0.05, 1), clamp(w.mag / 100, 0.05, 1)];
    };
    function armoryCards() {
        return WP.map((w) => {
            const prim = D.LOADOUT.primary.indexOf(w.id) >= 0, side = D.LOADOUT.side.indexOf(w.id) >= 0;
            const role = w.id === PROF.a ? 'Primary' : w.id === PROF.b ? 'Sidearm' : (prim || side) ? 'Tap to equip' : w.tier === 2 ? 'Map pickup' : 'Map pickup';
            const s = statN(w), eq = w.id === PROF.a || w.id === PROF.b;
            return '<button class="gc t' + w.tier + (eq ? ' on' : '') + '" data-a="equip" data-w="' + w.id + '">' + ART.gunImg(w.id) + '<b>' + esc(w.n) + '</b><span class="cl">' + esc(w.cls) + (w.tier === 2 ? ' &middot; Elite' : '') + '</span>' +
                '<div class="bars">' + ['DMG', 'ROF', 'RNG', 'MAG'].map((n, i) => '<div><i>' + n + '</i><u><s style="width:' + Math.round(s[i] * 100) + '%"></s></u></div>').join('') + '</div><em class="rl' + (eq ? ' eq' : '') + '">' + role + '</em></button>';
        }).join('');
    }
    function showArmory() {
        scene = 'armory';
        view('<div class="panel armory"><div class="ah"><div><h1>Armory</h1><p>20 guns &middot; 10 elite weapons spawn on the map</p></div>' +
            '<div class="tabs"><button class="tab' + (afTier === 0 ? ' on' : '') + '" data-a="aft" data-v="0">All</button><button class="tab' + (afTier === 1 ? ' on' : '') + '" data-a="aft" data-v="1">Standard</button><button class="tab' + (afTier === 2 ? ' on' : '') + '" data-a="aft" data-v="2">Elite</button></div></div>' +
            '<div class="scroll agrid f' + afTier + '" id="agrid">' + armoryCards() + '</div><div class="mact"><button class="btn pri" data-a="home">Done</button></div></div>');
    }
    ACT.aft = (el) => {
        afTier = +el.dataset.v;
        ui.querySelectorAll('.ah .tab').forEach((t) => t.classList.toggle('on', t === el));
        const g = $('#agrid');
        if (g)
            g.className = 'scroll agrid f' + afTier;
    };
    ACT.equip = (el) => {
        const id = +el.dataset.w;
        if (D.LOADOUT.primary.indexOf(id) >= 0)
            PROF.a = id;
        else if (D.LOADOUT.side.indexOf(id) >= 0)
            PROF.b = id;
        else {
            toast(WP[id].n + ' is found on the map during a match');
            return;
        }
        saveProf();
        const g = $('#agrid'), top = g ? g.scrollTop : 0;
        showArmory();
        const g2 = $('#agrid');
        if (g2)
            g2.scrollTop = top;
    };
    // ---------- settings ----------
    function showSettings() {
        scene = 'settings';
        view('<div class="panel"><div class="mh"><h1>Settings</h1></div>' +
            '<div class="mrow"><span>Sound</span>' + chips('sfx', [[1, 'On'], [0, 'Off']], SET.sfx, 'sett') + '</div>' +
            '<div class="mrow"><span>Volume</span>' + chips('vol', [[30, '30'], [60, '60'], [85, '85'], [100, '100']], SET.vol, 'sett') + '</div>' +
            '<div class="mrow"><span>Graphics</span>' + chips('gfx', [['auto', 'Auto'], ['high', 'High'], ['low', 'Fast']], SET.gfx, 'sett') + '</div>' +
            '<div class="mrow"><span>Aim line</span>' + chips('aim', [[1, 'On'], [0, 'Off']], SET.aim, 'sett') + '</div>' +
            '<div class="mrow"><span>Radar</span>' + chips('radar', [[0, 'Off'], [1, 'On']], SET.radar, 'sett') + '</div>' +
            '<div class="mrow"><span>FPS meter</span>' + chips('fps', [[0, 'Off'], [1, 'On']], SET.fps, 'sett') + '</div>' +
            '<div class="mact"><button class="btn pri" data-a="home">Done</button></div></div>');
    }
    ACT.sett = (el) => {
        const k = el.dataset.k, v = el.dataset.v;
        SET[k] = k === 'gfx' ? v : Number(v);
        saveSet();
        el.parentNode.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
        if (k === 'sfx')
            AU.setOn(!!SET.sfx);
        else if (k === 'vol')
            AU.setVol(SET.vol / 100);
        else if (k === 'gfx') {
            qual = v === 'low' ? 'low' : v === 'high' ? 'high' : (touchy ? 'med' : 'high');
            layout(true);
        }
    };
    // ---------- online lobby & quick chat invite ----------
    const KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const ERRS = { nocode: 'Room not found or expired', full: 'That room is full', busy: 'That match already started', dup: 'Opened in another tab', self: 'You cannot play yourself', rate: 'Slow down a little', nomatch: 'The match is over' };
    function loadFriends(force) {
        if (INV.loading)
            return;
        if (INV.list && !force)
            return;
        INV.loading = true;
        fetch('/api/militia/friends', { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
            .then((j) => {
                INV.list = (j && Array.isArray(j.friends)) ? j.friends : [];
            })
            .catch(() => {
                if (!INV.list)
                    INV.list = [];
            })
            .finally(() => {
                INV.loading = false;
                if (scene === 'lobby' && INV.open)
                    renderInviteList();
            });
    }
    function inviteItemsHtml() {
        if (INV.loading && !INV.list)
            return '<div class="spin"></div>';
        const q = INV.q.trim().toLowerCase();
        const list = (INV.list || []).filter((f) => !q || f.n.toLowerCase().includes(q) || f.u.toLowerCase().includes(q));
        if (!list.length)
            return '<div class="hint">' + (q ? 'No matching friends' : 'No chat friends yet — connect in Messenger first.') + '</div>';
        const code = LB.room ? LB.room.code : '';
        return list.map((f) => {
            const key = code + ':' + f.u, sent = !!INV.sent[key], busy = !!INV.busy[key];
            const av = f.av ? '<img src="' + esc(f.av) + '" alt="">' : '<i>' + esc((f.n || f.u).slice(0, 1).toUpperCase()) + '</i>';
            const badge = f.mil ? '<em class="ibdg mil">In Militia</em>' : f.on ? '<em class="ibdg on">Online</em>' : '<em class="ibdg">Chat</em>';
            return '<div class="invr"><div class="iav' + (f.on || f.mil ? ' on' : '') + '">' + av + '</div>' +
                '<div class="inm"><b>' + esc(f.n) + '</b><span>@' + esc(f.u) + ' ' + badge + '</span></div>' +
                '<button class="btn ' + (sent ? 'sent' : 'pri') + ' sm" data-a="sendinv" data-u="' + esc(f.u) + '"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Sending...' : sent ? 'Sent \u2713' : 'Invite') + '</button></div>';
        }).join('');
    }
    function renderInviteList() {
        const box = $('#invlist');
        if (box)
            box.innerHTML = inviteItemsHtml();
    }
    function sendChatInvite(toUser, btn) {
        if (!LB.room || !LB.room.code)
            return;
        const code = LB.room.code, key = code + ':' + toUser;
        if (INV.busy[key])
            return;
        INV.busy[key] = true;
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Sending...';
        } else if (INV.open)
            renderInviteList();
        fetch('/api/militia/invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ to: toUser, code, map: LB.room.map, mapScale: LB.room.mapScale, kills: LB.room.limit }),
        })
            .then((r) => r.json().then((j) => ({ ok: r.ok, j })).catch(() => ({ ok: false, j: {} })))
            .then(({ ok, j }) => {
                delete INV.busy[key];
                if (!ok || !j.ok) {
                    toast((j && j.error) || 'Could not send invite');
                    if (INV.open)
                        renderInviteList();
                    else if (btn) {
                        btn.disabled = false;
                        btn.textContent = 'Send Invite';
                    }
                    return;
                }
                INV.sent[key] = true;
                toast('Duel invite sent to ' + (j.name || toUser));
                if (INV.open)
                    renderInviteList();
                else
                    renderLobby();
            })
            .catch(() => {
                delete INV.busy[key];
                toast('Could not send invite');
                if (INV.open)
                    renderInviteList();
                else if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Send Invite';
                }
            });
    }
    ui.addEventListener('input', (e) => {
        if (e.target && e.target.id === 'invq') {
            INV.q = e.target.value || '';
            renderInviteList();
        }
    });
    function showLobby() {
        scene = 'lobby';
        NET.connect();
        if (BOOT.to && !LB.room && LB.st === 'idle')
            LB.autoCreate = true;
        renderLobby();
        if (!LB.top)
            fetch('/api/militia/top', { credentials: 'same-origin' }).then((r) => r.json()).then((j) => {
                LB.top = j.top || [];
                if (scene === 'lobby')
                    renderLobby();
            }).catch(() => {
                LB.top = [];
            });
    }
    function renderLobby() {
        if (scene !== 'lobby')
            return;
        let h = '';
        if (NET.st !== 'open')
            h = '<div class="mh"><h1>Online 1v1</h1><p>' + (NET.st === 'connecting' ? 'Connecting to the arena...' : 'Not connected') + '</p></div><div class="spin"></div><div class="mact"><button class="btn" data-a="lbback">Back</button></div>';
        else if (LB.st === 'search')
            h = '<div class="mh"><h1>Finding an opponent</h1><p>' + (LB.queue > 1 ? LB.queue + ' pilots waiting' : 'You are first in line, hang tight') + '</p></div><div class="spin"></div><div class="mact"><button class="btn dng" data-a="qcancel">Cancel</button></div>';
        else if (LB.st === 'join') {
            h = '<div class="mh"><h1>Join a room</h1><p>Enter the 4 character code</p></div><div class="code">' + [0, 1, 2, 3].map((i) => '<span class="cs">' + esc(LB.code[i] || '') + '</span>').join('') + '</div>' +
                '<div class="kp">' + KEYS.split('').map((c) => '<button data-a="key" data-v="' + c + '">' + c + '</button>').join('') + '<button class="wide" data-a="kback">&#9003;</button></div>' +
                '<div class="mact"><button class="btn pri" data-a="jgo"' + (LB.code.length === 4 ? '' : ' disabled') + '>Join</button><button class="btn" data-a="jcancel">Back</button></div>';
        } else if (LB.st === 'room' && LB.room && INV.open) {
            h = '<div class="invm"><div class="invh"><div><h1>Quick Chat Invite</h1><p>Room <b>' + esc(LB.room.code) + '</b> &middot; ' + esc(LB.room.map < 0 ? 'Random' : D.MAPS[LB.room.map].name) + ' &middot; ' + LB.room.mapScale + '× map &middot; ' + LB.room.limit + ' kills</p></div><button class="btn sm" data-a="invclose">Back to Room</button></div>' +
                '<input id="invq" class="invq" type="search" placeholder="Search chat friends..." value="' + esc(INV.q) + '">' +
                '<div class="scroll invlist" id="invlist">' + inviteItemsHtml() + '</div></div>';
        } else if (LB.st === 'room' && LB.room) {
            const R = LB.room, host = R.you === 0, opp = R.opp, mapN = R.map < 0 ? 'Random' : D.MAPS[R.map].name;
            const tSent = BOOT.to ? !!INV.sent[R.code + ':' + BOOT.to.u] : false;
            const toBar = BOOT.to && !opp ? '<div class="tobar"><span>Challenge <b>' + esc(BOOT.to.n) + '</b> in chat</span><button class="btn ' + (tSent ? 'sent' : 'pri') + ' sm" data-a="sendinv" data-u="' + esc(BOOT.to.u) + '">' + (tSent ? 'Sent \u2713' : 'Send Duel Card') + '</button></div>' : '';
            h = '<div class="mh"><h1>Room</h1></div>' + toBar + '<div class="rmrow"><div class="rml"><div class="code">' + R.code.split('').map((c) => '<span class="cs">' + esc(c) + '</span>').join('') + '</div>' +
                '<div class="mact">' + (BOOT.canChat !== false ? '<button class="btn pri" data-a="invopen">Quick Chat Invite</button>' : '') + '<button class="btn" data-a="copylink">Copy Link</button></div>' +
                '<div class="slots"><div class="slot on"><b>' + esc(BOOT.name) + '</b><span>You' + (host ? ' &middot; host' : '') + '</span></div><div class="slot' + (opp ? ' on' : '') + '"><b>' + (opp ? esc(opp.n) : 'Waiting...') + '</b><span>' + (opp ? (host ? 'Joined' : 'Host') : 'Invite or share code') + '</span></div></div></div>' +
                '<div class="rmr">' + (host ? '<div class="mrow"><span>Map</span>' + chips('map', [[-1, 'Random']].concat(D.MAPS.map((m, i) => [i, m.name])), R.map, 'rset') + '</div><div class="mrow"><span>Map size</span>' + chips('mapScale', MAP_SIZES, R.mapScale, 'rset') + '</div><div class="mrow"><span>Kills to win</span>' + chips('limit', [[5, '5'], [10, '10'], [15, '15'], [25, '25']], R.limit, 'rset') + '</div>'
                : '<div class="hint">Map: ' + esc(mapN) + ' &middot; ' + (R.mapScale || 2) + '× arena &middot; first to ' + R.limit + ' kills</div>') +
                '<div class="mact">' + (host ? '<button class="btn pri" data-a="rstart"' + (opp ? '' : ' disabled') + '>Start match</button>' : '<div class="hint">Waiting for the host to start...</div>') + '<button class="btn dng" data-a="rleave">Leave</button></div></div></div>';
        } else {
            const top = (LB.top || []).slice(0, 6).map((t, i) => '<div class="tr"><i>' + (i + 1) + '</i><b>' + esc(t.n) + '</b><span>' + t.r + '</span></div>').join('') || '<div class="hint">No ranked pilots yet. Be the first!</div>';
            h = '<div class="mh"><h1>Online 1v1</h1><p>' + esc(ratingText()) + ' &middot; ping ' + Math.round(NET.rtt) + ' ms</p></div>' +
                '<div class="mrow"><span>Map size</span>' + chips('scale', MAP_SIZES, P.scale) + '</div>' +
                '<div class="hint sm">Quick Match uses the first player in queue’s map-size choice.</div>' +
                '<div class="lbrow"><div class="lbl"><button class="btn pri big" data-a="qmatch">Quick Match</button>' +
                (BOOT.canChat !== false ? '<button class="btn big invbtn" data-a="invcreate">Quick Chat Invite</button>' : '') +
                '<button class="btn big" data-a="rcreate">Create Room</button><button class="btn big" data-a="rjoin">Join with Code</button></div>' +
                '<div class="lbr"><h3>Top pilots</h3>' + top + '</div></div><div class="mact"><button class="btn" data-a="lbback">Back</button></div>';
        }
        view('<div class="panel lobby' + (INV.open ? ' invpanel' : '') + '">' + h + '</div>');
    }
    const leaveRoom = () => {
        NET.send(['lv']);
        LB.st = 'idle';
        LB.room = null;
        LB.code = '';
        LB.autoCreate = false;
        LB.autoInvite = false;
        INV.open = false;
    };
    ACT.lbback = () => {
        leaveRoom();
        NET.close();
        showHome();
    };
    ACT.qmatch = () => {
        LB.st = 'search';
        LB.queue = 1;
        NET.send(['q', P.scale]);
        renderLobby();
    };
    ACT.qcancel = () => {
        NET.send(['qc']);
        LB.st = 'idle';
        renderLobby();
    };
    ACT.rcreate = () => {
        LB.autoInvite = false;
        NET.send(['rc', BOOT.map != null ? BOOT.map : -1, BOOT.kills != null ? BOOT.kills : 10, P.scale]);
    };
    ACT.invcreate = () => {
        LB.autoInvite = true;
        NET.send(['rc', BOOT.map != null ? BOOT.map : -1, BOOT.kills != null ? BOOT.kills : 10, P.scale]);
    };
    ACT.invopen = () => {
        INV.open = true;
        loadFriends(true);
        renderLobby();
    };
    ACT.invclose = () => {
        INV.open = false;
        renderLobby();
    };
    ACT.sendinv = (el) => {
        const u = el.dataset.u;
        if (u)
            sendChatInvite(u, el);
    };
    ACT.rjoin = () => {
        LB.st = 'join';
        LB.code = '';
        renderLobby();
    };
    ACT.key = (el) => {
        if (LB.code.length < 4) {
            LB.code += el.dataset.v;
            renderLobby();
        }
    };
    ACT.kback = () => {
        LB.code = LB.code.slice(0, -1);
        renderLobby();
    };
    ACT.jgo = () => {
        if (LB.code.length === 4)
            NET.send(['rj', LB.code]);
    };
    ACT.jcancel = () => {
        LB.st = 'idle';
        LB.code = '';
        renderLobby();
    };
    ACT.rset = (el) => {
        const R = LB.room;
        if (!R)
            return;
        const k = el.dataset.k, v = +el.dataset.v;
        if (k === 'map') R.map = v;
        else if (k === 'mapScale') R.mapScale = cleanScale(v);
        else R.limit = v;
        NET.send(['rs', R.map, R.limit, R.mapScale]);
        el.parentNode.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
    };
    ACT.rstart = () => NET.send(['go']);
    ACT.rleave = () => {
        leaveRoom();
        renderLobby();
    };
    ACT.copylink = () => {
        const link = location.origin + '/militia?join=' + (LB.room ? LB.room.code : '');
        try {
            navigator.clipboard.writeText(link).then(() => toast('Invite link copied'), () => toast(link));
        } catch (e) {
            toast(link);
        }
    };
    // ---------- network events ----------
    NET.onopen = () => {
        if (scene === 'netwait') {
            lostT = Date.now() - 12000;
            return;
        } // the server answers with 'rs' (resume) or 'en' (result); give up after 8 more seconds
        if (scene === 'lobby') {
            if (BOOT.join) {
                const c = String(BOOT.join).toUpperCase().slice(0, 4);
                BOOT.join = null;
                LB.autoCreate = false;
                LB.autoInvite = false;
                if (c.length === 4)
                    NET.send(['rj', c]);
            } else if (LB.autoCreate || BOOT.to) {
                LB.autoCreate = false;
                NET.send(['rc', BOOT.map != null ? BOOT.map : -1, BOOT.kills != null ? BOOT.kills : 10, P.scale]);
            }
            renderLobby();
        }
    };
    NET.onclose = () => {
        if (E && E.online && (scene === 'play' || scene === 'over') && !E.over) {
            scene = 'netwait';
            lostT = Date.now();
            view('<div class="panel small"><div class="mh"><h1>Connection lost</h1><p>Reconnecting to the match...</p></div><div class="spin"></div></div>');
        } else if (scene === 'lobby') {
            LB.st = 'idle';
            LB.room = null;
            INV.open = false;
            renderLobby();
        }
    };
    NET.onmsg = function (m) {
        const t = m[0];
        if (t.length === 1) {
            if (E && E.online && !E.over) {
                E.clock = performance.now();
                E.onNet(m);
            }
            return;
        }
        switch (t) {
            case 'mq':
                LB.queue = m[1] | 0;
                if (scene === 'lobby' && LB.st === 'search')
                    renderLobby();
                break;
            case 'ru':
                LB.st = 'room';
                LB.room = m[1];
                if (m[1] && m[1].opp && INV.open) {
                    INV.open = false;
                    toast(m[1].opp.n + ' joined!');
                } else if (LB.autoInvite) {
                    LB.autoInvite = false;
                    INV.open = true;
                    loadFriends(true);
                }
                if (scene === 'lobby')
                    renderLobby();
                break;
            case 'er': {
                const msg = ERRS[m[1]] || 'Something went wrong';
                toast(msg);
                if (m[1] === 'dup') {
                    NET.close();
                    showHome();
                } else if (scene === 'lobby' && LB.st === 'join')
                    renderLobby();
                break;
            }
            case 'st':
                startOnline(m[1]);
                break;
            case 'rs':
                if (scene === 'netwait') {
                    scene = 'play';
                    hideUI();
                    lastT = performance.now();
                    acc = 0;
                }
                break;
            case 'en':
                if (E && E.online) {
                    E.clock = performance.now();
                    OL.res = m[1];
                    if (m[1].rt)
                        BOOT.onl = { r: m[1].rt, w: (BOOT.onl ? BOOT.onl.w : 0) + (m[1].w === E.me.idx ? 1 : 0), l: (BOOT.onl ? BOOT.onl.l : 0) + (m[1].w >= 0 && m[1].w !== E.me.idx ? 1 : 0) };
                    E.netEnd(m[1]);
                    if (scene === 'netwait') {
                        scene = 'play';
                        hideUI();
                    }
                }
                break;
            case 'ol':
                if (OL) {
                    OL.left = true;
                    if (scene === 'over') {
                        const b = $('#again');
                        if (b) {
                            b.disabled = true;
                            b.textContent = 'Opponent left';
                        }
                    } else if (scene === 'lobby') {
                        LB.room && (LB.room.opp = null);
                        renderLobby();
                    }
                }
                break;
            case 'oc':
                if (OL)
                    toast('Opponent connection lost, waiting...');
                break;
            case 'or':
                if (OL)
                    toast('Opponent is back');
                break;
            case 'rq':
                if (OL) {
                    OL.rq = true;
                    if (scene === 'over') {
                        const h = $('#rw');
                        if (h)
                            h.textContent = 'Your opponent wants a rematch!';
                    }
                }
                break;
            default: break;
        }
    };
    // ---------- starting / ending matches ----------
    function beginMatch() {
        refreshLayout();
        E.clock = performance.now();
        E.pcap = GFX[qual].parts;
        const me = E.me;
        cam.x = me.x;
        cam.y = me.y;
        scene = 'play';
        ovl = false;
        acc = 0;
        lastT = performance.now();
        overShown = false;
        shake = 0;
        hurt = 0;
        hitMark = 0;
        startedAt = Date.now();
        sticks.l = sticks.r = null;
        mouse.down = false;
        cdNum = 0;
        cdT = 0;
        goT = 0;
        emoteOpen = false;
        pops.length = 0;
        TUT = LS.get('mil_tut', '') !== '1';
        if (TUT)
            LS.set('mil_tut', '1');
        if (AU.ctx)
            AU.setReverb(E.map.verb);
        keepAwake();
        lockLand();
    }
    function startPractice() {
        hideUI();
        OL = null;
        E = EN.create({ map: P.map, mapScale: P.scale, mode: P.mode, bots: P.bots, diff: P.diff, killLimit: P.kills, time: 300, name: BOOT.name, look: PROF });
        beginMatch();
    }
    function startOnline(info) {
        unlockAudio();
        hideUI();
        LB.st = 'idle';
        OL = { res: null, left: false, rq: false };
        E = EN.create({ map: info.map, mapScale: info.mapScale, mode: 'duel', seed: info.seed, name: BOOT.name, look: PROF, killLimit: info.limit, time: info.time, online: { you: info.you, cd: info.cd || 3, opp: { n: info.opp.n, look: info.opp.p } } });
        beginMatch();
    }
    function pauseGame() {
        if (scene !== 'play' || !E)
            return;
        const online = E.online;
        ovl = true;
        if (!online)
            scene = 'pause';
        view('<div class="panel small"><div class="mh"><h1>' + (online ? 'Menu' : 'Paused') + '</h1></div><div class="mact col"><button class="btn pri" data-a="resume">Resume</button>' +
            '<button class="btn" data-a="snd2">Sound ' + (SET.sfx ? 'on' : 'off') + '</button><button class="btn dng" data-a="quit">' + (online ? 'Leave match (forfeit)' : 'Quit to menu') + '</button><button class="btn" data-a="exit">Exit to Home</button></div></div>');
    }
    ACT.resume = () => {
        hideUI();
        ovl = false;
        scene = 'play';
        lastT = performance.now();
    };
    ACT.snd2 = (el) => {
        SET.sfx = SET.sfx ? 0 : 1;
        saveSet();
        AU.setOn(!!SET.sfx);
        el.textContent = 'Sound ' + (SET.sfx ? 'on' : 'off');
    };
    ACT.quit = (el) => {
        if (E && E.online && !el.dataset.sure) {
            el.dataset.sure = '1';
            el.textContent = 'Tap again to forfeit';
            return;
        }
        if (E && E.online) {
            NET.send(['lv']);
            AU.jetOff();
        }
        E = null;
        ovl = false;
        showHome();
    };
    ACT.again = () => startPractice();
    ACT.menu = () => {
        E = null;
        showHome();
    };
    ACT.rematch = (el) => {
        NET.send(['rm']);
        el.disabled = true;
        el.textContent = 'Waiting for opponent...';
    };
    ACT.tolobby = () => {
        NET.send(['lv']);
        E = null;
        LB.st = 'idle';
        LB.room = null;
        showLobby();
    };
    function showOver() {
        scene = 'over';
        ovl = false;
        AU.jetOff();
        const won = E.humanWon(), draw = E.isDraw(), online = E.online;
        if (won)
            AU.win();
        else
            AU.lose();
        const secs = Math.round((Date.now() - startedAt) / 1000);
        const rows = E.board().map((p, i) => '<tr class="' + (p === E.me ? 'me' : '') + '"><td>' + (i + 1) + '</td><td><i class="dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</td><td>' + p.kills + '</td><td>' + p.deaths + '</td></tr>').join('');
        const sx = E.stats, accy = sx.shots ? Math.min(100, Math.round(100 * sx.hits / sx.shots)) : 0;
        let extra = '';
        if (online && OL && OL.res) {
            const r = OL.res;
            extra = (r.dr ? 'Rating ' + (r.dr >= 0 ? '+' : '') + r.dr + ' &rarr; ' + r.rt : (r.secs < 20 ? 'Too short to be rated' : 'Rating unchanged &middot; ' + r.rt)) + (r.reward ? ' &middot; +' + r.reward + ' coins' : '');
        }
        view('<div class="panel"><div class="mh"><h1 class="' + (won ? 'win' : '') + '">' + (draw ? 'Draw' : won ? 'Victory!' : 'Defeat') + '</h1><p>' + (draw ? 'Nobody won this one' : esc(E.winner) + ' won the match') + '</p></div>' +
            '<table class="tb"><tr><th>#</th><th>Player</th><th>Kills</th><th>Deaths</th></tr>' + rows + '</table><div class="hint">Damage dealt ' + Math.round(sx.dmg) + ' &middot; Accuracy ' + accy + '%</div><div class="hint" id="rw">' + extra + '</div>' +
            '<div class="mact">' + (online ? '<button class="btn pri" id="again" data-a="rematch"' + (OL && OL.left ? ' disabled' : '') + '>' + (OL && OL.left ? 'Opponent left' : 'Rematch') + '</button><button class="btn" data-a="tolobby">Lobby</button>' : '<button class="btn pri" data-a="again">Rematch</button><button class="btn" data-a="menu">Menu</button>') +
            '<button class="btn" data-a="exit">Home</button></div></div>');
        if (!online) {
            try {
                fetch('/api/militia/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: P.mode, map: P.map, bots: P.bots, diff: P.diff, kills: E.me.kills, deaths: E.me.deaths, win: won && !draw, secs }) })
                    .then((r) => r.json()).then((j) => {
                    if (j && j.stats)
                        BOOT.stats = j.stats;
                    const el = $('#rw');
                    if (el && j && j.reward)
                        el.textContent = 'Reward: +' + j.reward + ' coins';
                }).catch(() => { });
            } catch (e) { }
        }
    }
    // ---------- input ----------
    const R_STICK = () => 56 * UIS;
    function buttons() {
        const u = UIS, r = 25 * u, y0 = SH * 0.3;
        return [
            { id: 'pause', x: SW - 28 * u, y: 28 * u, r: 17 * u, t: 'II' },
            ...(E && E.online ? [{ id: 'emote', x: SW - 28 * u, y: 28 * u + 42 * u, r: 17 * u, t: 'GG' }] : []),
            { id: 'swap', x: SW - 42 * u, y: y0, r, t: '\u21C4' },
            { id: 'nade', x: SW - 42 * u, y: y0 + r * 2.3, r, t: '\u25CF' },
            { id: 'reload', x: SW - 42 * u, y: y0 + r * 4.6, r, t: '\u21BB' },
        ];
    }
    const EMO = ['GG', 'Nice!', 'Oops!', 'Wow!', 'Rematch?', 'Thanks'];
    function emoteRects() {
        const u = UIS, w = 62 * u, g = 6 * u, x0 = SW / 2 - (6 * w + 5 * g) / 2, out = [];
        for (let i = 0; i < 6; i++)
            out.push({ i, x: x0 + i * (w + g), y: 46 * u, w, h: 26 * u });
        return out;
    }
    function uiTap(p, pad) {
        if (emoteOpen)
            for (const r of emoteRects())
                if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) {
                    E.say(r.i);
                    emoteOpen = false;
                    return true;
                }
        for (const b of buttons())
            if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + pad) {
                btnAct(b.id);
                return true;
            }
        emoteOpen = false;
        return false;
    }
    function btnAct(id) {
        if (!E)
            return;
        if (id === 'emote')
            emoteOpen = !emoteOpen;
        else if (id === 'pause')
            pauseGame();
        else if (id === 'swap')
            E.input.swap = true;
        else if (id === 'nade')
            E.input.nade = true;
        else if (id === 'reload')
            E.input.reload = true;
    }
    stage.addEventListener('pointerdown', (e) => {
        unlockAudio();
        if (scene !== 'play' || ovl)
            return;
        if (e.cancelable) e.preventDefault();
        const p = toLocal(e);
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
            mouse.x = p.x;
            mouse.y = p.y;
            mouse.seen = true;
            if (uiTap(p, 6))
                return;
            try { stage.setPointerCapture(e.pointerId); } catch (er) { }
            mouse.down = true;
            return;
        }
        try {
            stage.setPointerCapture(e.pointerId);
        } catch (er) { }
        if (uiTap(p, 8))
            return;
        const side = p.x < SW * 0.5 ? 'l' : 'r';
        if (!sticks[side])
            sticks[side] = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y, vx: 0, vy: 0, fire: false };
        lockLand();
    });
    function movePtr(e) {
        if (scene !== 'play')
            return;
        const p = toLocal(e);
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
            mouse.x = p.x;
            mouse.y = p.y;
            mouse.seen = true;
            return;
        }
        for (const k of ['l', 'r']) {
            const s = sticks[k];
            if (!s || s.id !== e.pointerId)
                continue;
            const R = R_STICK();
            let dx = p.x - s.ox, dy = p.y - s.oy;
            const len = Math.hypot(dx, dy);
            if (len > R) {
                dx = dx / len * R;
                dy = dy / len * R;
            }
            s.x = s.ox + dx;
            s.y = s.oy + dy;
            s.vx = dx / R;
            s.vy = dy / R;
        }
    }
    addEventListener('pointermove', movePtr, { passive: true });
    const rel = (e) => {
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
            mouse.down = false;
            return;
        }
        for (const k of ['l', 'r'])
            if (sticks[k] && sticks[k].id === e.pointerId)
                sticks[k] = null;
    };
    stage.addEventListener('pointerup', rel);
    stage.addEventListener('pointercancel', rel);
    stage.addEventListener('lostpointercapture', rel);
    addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))
            return;
        const k = e.key.toLowerCase();
        if (scene === 'play' && !ovl && E) {
            if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 'd', 'q', 'g', 'r'].indexOf(k) >= 0)
                e.preventDefault();
            if (!keys[k] && E.online && k >= '1' && k <= '6')
                E.say(+k - 1);
            if (!keys[k]) {
                if (k === 'q')
                    E.input.swap = true;
                else if (k === 'g')
                    E.input.nade = true;
                else if (k === 'r')
                    E.input.reload = true;
                else if (k === 'escape' || k === 'p')
                    pauseGame();
            }
        } else if (ovl && k === 'escape' && scene !== 'over')
            ACT.resume();
        else if (scene === 'lobby' && LB.st === 'join') {
            if (k.length === 1 && KEYS.indexOf(k.toUpperCase()) >= 0 && LB.code.length < 4) {
                LB.code += k.toUpperCase();
                renderLobby();
            } else if (k === 'backspace') {
                LB.code = LB.code.slice(0, -1);
                renderLobby();
            } else if (k === 'enter' && LB.code.length === 4)
                NET.send(['rj', LB.code]);
        }
        keys[k] = true;
    });
    addEventListener('keyup', (e) => {
        keys[e.key.toLowerCase()] = false;
    });
    addEventListener('blur', () => {
        for (const k in keys)
            keys[k] = false;
        mouse.down = false;
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (scene === 'play' && E && !E.online)
                pauseGame();
        } else {
            lastT = performance.now();
            if (scene === 'play')
                keepAwake();
        }
    });
    function gather() {
        const inp = E.input, locked = ovl || E.freeze > 0 || E.over;
        let mx = 0, jet = false;
        if (!locked) {
            if (keys.a || keys.arrowleft) mx -= 1;
            if (keys.d || keys.arrowright) mx += 1;
            if (keys.w || keys[' '] || keys.arrowup) jet = true;
            const L = sticks.l;
            if (L) {
                if (Math.abs(L.vx) > 0.2) mx += L.vx;
                if (L.vy < -0.5) jet = true;
            }
        }
        // Aim is updated even during the 1v1 countdown, so a PC mouse movement
        // before GO does not leave the pilot facing the default direction.
        let fire = !locked && mouse.down;
        const Rs = sticks.r;
        if (Rs) {
            const m = Math.hypot(Rs.vx, Rs.vy);
            if (m > 0.2) {
                inp.ax = Rs.vx / m;
                inp.ay = Rs.vy / m;
            }
            if (m > 0.62) Rs.fire = !locked;
            else if (m < 0.42 || locked) Rs.fire = false;
            if (Rs.fire && !locked) fire = true;
        } else if (mouse.seen && !E.me.dead) {
            const s = SH / 620, me = E.me;
            const sx = (lerp(me.ox, me.x, alpha) + 10 - cam.x) * s + SW / 2;
            const sy = (lerp(me.oy, me.y, alpha) + 16 - cam.y) * s + SH / 2;
            const a = Math.atan2(mouse.y - sy, mouse.x - sx);
            inp.ax = Math.cos(a);
            inp.ay = Math.sin(a);
        }
        inp.mx = locked ? 0 : clamp(mx, -1, 1);
        inp.jet = locked ? false : jet;
        inp.fire = locked ? false : fire;
        if (locked && !ovl && E.freeze > 0 && !E.me.dead && Math.hypot(inp.ax, inp.ay) > 0.01) {
            E.me.aim = Math.atan2(inp.ay, inp.ax);
            E.me.face = Math.cos(E.me.aim) >= 0 ? 1 : -1;
        }
    }
    // ---------- engine events -> sound, shake, feedback ----------
    function handleEvents() {
        const me = E.me;
        AU.listener.x = cam.x;
        AU.listener.y = cam.y;
        for (let i = 0; i < E.events.length; i++) {
            const ev = E.events[i], self = ev.id === me.id;
            switch (ev.t) {
                case 'shot': {
                    const w = WP[ev.w];
                    AU.shot(ev.w, ev.x, ev.y, self);
                    if (self)
                        shake = Math.max(shake, Math.min(5, w.rec / 22));
                    if (!w.flame && !w.hitscan && !w.energy && !w.rocket && !w.lob && !w.bolt && Math.random() < Math.min(1, w.rate * 7))
                        setTimeout(() => AU.casing(ev.x, ev.y + 34), 340);
                    break;
                }
                case 'boom': {
                    AU.boom(ev.x, ev.y, ev.r);
                    const d = Math.hypot(ev.x - cam.x, ev.y - cam.y);
                    shake = Math.max(shake, 12 * clamp(1 - d / 1300, 0.1, 1));
                    break;
                }
                case 'hit':
                    if (self) {
                        hurt = 0.55;
                        AU.hurt();
                        shake = Math.max(shake, 4);
                    }
                    break;
                case 'hitm': {
                    hitMark = 0.22;
                    hitKill = false;
                    AU.hit();
                    E.hmx = ev.x;
                    E.hmy = ev.y;
                    let pp = null;
                    for (let j = pops.length - 1; j >= 0; j--)
                        if (pops[j].t > 0.5 && Math.abs(pops[j].x - ev.x) < 40 && Math.abs(pops[j].y - ev.y) < 50) {
                            pp = pops[j];
                            break;
                        }
                    if (pp) {
                        pp.v += ev.d || 0;
                        pp.t = 0.8;
                        pp.hs = pp.hs || ev.hs;
                    } else
                        pops.push({ x: ev.x, y: ev.y - 14, v: ev.d || 0, t: 0.8, hs: ev.hs });
                    break;
                }
                case 'die':
                    AU.die(ev.x, ev.y);
                    if (self)
                        shake = 12;
                    else if (hitMark > 0)
                        hitKill = true;
                    break;
                case 'pick':
                    AU.pick(ev.x, ev.y, self);
                    break;
                case 'reload':
                    AU.reload(ev.w, ev.d, ev.x, ev.y, self);
                    break;
                case 'swap':
                    AU.at('magout', ev.x, ev.y, { self, vol: 0.6 });
                    break;
                case 'throw':
                    AU.grenade(ev.x, ev.y, self);
                    break;
                case 'bounce':
                    AU.bounce(ev.x, ev.y);
                    break;
                case 'dry':
                    AU.empty(ev.x, ev.y, self);
                    break;
                case 'cd':
                    cdNum = ev.n;
                    cdT = 1;
                    AU.beep(false);
                    break;
                case 'go':
                    cdNum = 0;
                    goT = 0.8;
                    AU.beep(true);
                    break;
                default: break;
            }
        }
        E.events.length = 0;
        // jetpack loops: slot 0 = me, slot 1 = nearest other jetting pilot
        if (AU.ctx) {
            AU.jetSet(0, me.jetting && scene === 'play' ? 1 : 0, me.x, me.y, true);
            let near = null, nd = 1500;
            for (const p of E.players) {
                if (p === me || p.dead || !p.jetting)
                    continue;
                const d = Math.hypot(p.x - cam.x, p.y - cam.y);
                if (d < nd) {
                    nd = d;
                    near = p;
                }
            }
            AU.jetSet(1, near ? 1 : 0, near ? near.x : 0, near ? near.y : 0, false);
        }
    }
    // ---------- drawing helpers ----------
    function rr(x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function txt(s, x, y, size, col, align, weight) {
        ctx.font = (weight || '700') + ' ' + size + 'px system-ui, Arial, sans-serif';
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = col;
        ctx.fillText(s, x, y);
    }
    function bar(x, y, w, h, f, col, bg) {
        ctx.fillStyle = bg || 'rgba(0,0,0,.45)';
        rr(x, y, w, h, h / 2);
        ctx.fill();
        if (f > 0) {
            ctx.fillStyle = col;
            rr(x, y, Math.max(h, w * clamp(f, 0, 1)), h, h / 2);
            ctx.fill();
        }
    }
    function getCustomBg(name) {
        const key = String(name || '').toLowerCase(), url = bgUrls[key];
        if (!url)
            return null;
        if (!customBgs[key]) {
            const img = new Image();
            const rec = { img, ok: false, err: false };
            customBgs[key] = rec;
            img.onload = () => { rec.ok = img.naturalWidth > 0; };
            img.onerror = () => { rec.err = true; };
            img.src = url;
        }
        return customBgs[key].ok ? customBgs[key].img : null;
    }
    function getEmbeddedSvgBg(name) {
        const key = String(name || '').toLowerCase();
        if (!svgBgs[key]) {
            const svg = MAP_SVG.get(key);
            if (!svg)
                return null;
            const img = new Image();
            const rec = { img, ok: false, err: false };
            svgBgs[key] = rec;
            img.onload = () => { rec.ok = img.naturalWidth > 0; };
            img.onerror = () => { rec.err = true; };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        }
        return svgBgs[key].ok ? svgBgs[key].img : null;
    }
    function ensureSky(M) {
        const th = M.theme, name = String(M.name || 'Canyon').toLowerCase();
        const key = name + '|' + th.sky[0] + th.sky[1] + '|' + Math.round(SW) + 'x' + Math.round(SH) + (M.night ? 'n' : '');
        if (key === skyKey && skyCv)
            return;
        skyKey = key;
        skyCv = document.createElement('canvas');
        skyCv.width = Math.max(1, Math.round(SW));
        skyCv.height = Math.max(1, Math.round(SH));
        const c = skyCv.getContext('2d'), w = skyCv.width, h = skyCv.height, rng = D.mulberry(name.length * 997 + 17);
        const g = c.createLinearGradient(0, 0, 0, h);
        if (name === 'canyon') {
            g.addColorStop(0, '#2a8fe6');
            g.addColorStop(0.55, '#7ccbff');
            g.addColorStop(0.84, '#d9f2ff');
            g.addColorStop(1, '#f4dfc2');
        } else if (name === 'bunker') {
            g.addColorStop(0, '#0a1020');
            g.addColorStop(0.45, '#152036');
            g.addColorStop(1, '#24314f');
        } else if (name === 'skyline') {
            g.addColorStop(0, '#49315e');
            g.addColorStop(0.32, '#c86058');
            g.addColorStop(0.68, '#ff9c5c');
            g.addColorStop(1, '#ffe4b0');
        } else if (name === 'rooftops') {
            g.addColorStop(0, '#0c0620');
            g.addColorStop(0.48, '#28114a');
            g.addColorStop(0.84, '#5b226d');
            g.addColorStop(1, '#9d327e');
        } else if (name === 'temple') {
            g.addColorStop(0, '#42a58c');
            g.addColorStop(0.5, '#8ad9b4');
            g.addColorStop(0.84, '#d8f4c8');
            g.addColorStop(1, '#f1f8d5');
        } else {
            g.addColorStop(0, th.sky[0]);
            g.addColorStop(1, th.sky[1]);
        }
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        if (name === 'canyon') {
            const sx = w * 0.78, sy = h * 0.24, r = Math.min(w, h) * 0.085;
            const sg = c.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 4.2);
            sg.addColorStop(0, 'rgba(255,252,225,.95)');
            sg.addColorStop(0.24, 'rgba(255,235,175,.55)');
            sg.addColorStop(1, 'rgba(255,220,150,0)');
            c.fillStyle = sg;
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#fff9de';
            c.beginPath();
            c.arc(sx, sy, r * 0.72, 0, PI2);
            c.fill();
        } else if (name === 'skyline') {
            const sx = w * 0.52, sy = h * 0.56, r = Math.min(w, h) * 0.14;
            const sg = c.createRadialGradient(sx, sy, r * 0.15, sx, sy, r * 3.6);
            sg.addColorStop(0, 'rgba(255,250,210,.95)');
            sg.addColorStop(0.32, 'rgba(255,190,110,.55)');
            sg.addColorStop(1, 'rgba(255,120,70,0)');
            c.fillStyle = sg;
            c.fillRect(0, 0, w, h);
            const disc = c.createLinearGradient(0, sy - r, 0, sy + r);
            disc.addColorStop(0, '#fff7cc');
            disc.addColorStop(1, '#ff9852');
            c.fillStyle = disc;
            c.beginPath();
            c.arc(sx, sy, r, 0, PI2);
            c.fill();
        } else if (name === 'rooftops') {
            for (let i = 0; i < 110; i++) {
                const px = rng() * w, py = rng() * h * 0.62, sz = 0.8 + rng() * 1.9;
                c.fillStyle = 'rgba(255,255,255,' + (0.3 + rng() * 0.65).toFixed(2) + ')';
                c.fillRect(px, py, sz, sz);
            }
            const mx = w * 0.22, my = h * 0.22, mr = Math.min(w, h) * 0.068;
            const mg = c.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 3.8);
            mg.addColorStop(0, 'rgba(244,200,255,.45)');
            mg.addColorStop(0.5, 'rgba(192,132,252,.16)');
            mg.addColorStop(1, 'rgba(91,33,182,0)');
            c.fillStyle = mg;
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#fdf4ff';
            c.beginPath();
            c.arc(mx, my, mr, 0, PI2);
            c.fill();
            c.fillStyle = 'rgba(170,130,210,.28)';
            c.beginPath();
            c.arc(mx - mr * 0.25, my - mr * 0.12, mr * 0.2, 0, PI2);
            c.arc(mx + mr * 0.28, my + mr * 0.22, mr * 0.16, 0, PI2);
            c.arc(mx + mr * 0.06, my - mr * 0.34, mr * 0.11, 0, PI2);
            c.fill();
            const hz = c.createLinearGradient(0, h * 0.55, 0, h);
            hz.addColorStop(0, 'rgba(244,114,182,0)');
            hz.addColorStop(1, 'rgba(244,114,182,.26)');
            c.fillStyle = hz;
            c.fillRect(0, h * 0.55, w, h * 0.45);
        } else if (name === 'bunker') {
            const beamCount = Math.max(3, Math.round(w / 260));
            for (let i = 0; i < beamCount; i++) {
                const bx = (i + 0.5) * (w / beamCount);
                const bg = c.createLinearGradient(bx, 0, bx, h * 0.85);
                bg.addColorStop(0, 'rgba(148,197,255,.20)');
                bg.addColorStop(0.55, 'rgba(125,211,252,.05)');
                bg.addColorStop(1, 'rgba(125,211,252,0)');
                c.fillStyle = bg;
                c.beginPath();
                c.moveTo(bx - 16, 0);
                c.lineTo(bx + 16, 0);
                c.lineTo(bx + 125, h * 0.9);
                c.lineTo(bx - 125, h * 0.9);
                c.closePath();
                c.fill();
                c.fillStyle = '#0f172a';
                c.fillRect(bx - 26, 0, 52, 10);
                c.fillStyle = '#bfe3ff';
                c.fillRect(bx - 19, 6, 38, 4);
            }
            c.fillStyle = 'rgba(0,0,0,.35)';
            c.fillRect(0, 0, w, 14);
        } else if (name === 'temple') {
            const sx = w * 0.16, sy = -h * 0.08;
            const sg = c.createRadialGradient(sx, sy + h * 0.12, 10, sx, sy + h * 0.12, h * 0.9);
            sg.addColorStop(0, 'rgba(255,252,210,.55)');
            sg.addColorStop(0.45, 'rgba(250,255,205,.18)');
            sg.addColorStop(1, 'rgba(250,255,205,0)');
            c.fillStyle = sg;
            c.fillRect(0, 0, w, h);
            c.save();
            for (let i = 0; i < 4; i++) {
                const ox = w * (0.04 + i * 0.2), bw = 55 + i * 24;
                const rg = c.createLinearGradient(ox, 0, ox + 170, h);
                rg.addColorStop(0, 'rgba(255,253,210,.2)');
                rg.addColorStop(1, 'rgba(255,253,210,0)');
                c.fillStyle = rg;
                c.beginPath();
                c.moveTo(ox, 0);
                c.lineTo(ox + bw, 0);
                c.lineTo(ox + bw + 210, h);
                c.lineTo(ox + 150, h);
                c.closePath();
                c.fill();
            }
            c.restore();
        } else if (M.night) {
            c.fillStyle = 'rgba(255,255,255,.8)';
            for (let i = 0; i < 80; i++)
                c.fillRect(rng() * w, rng() * h * 0.72, 1.6, 1.6);
        }
    }
    function buildTileLayer(name, layer, th, tileW, tileH) {
        const cv2 = document.createElement('canvas');
        cv2.width = tileW;
        cv2.height = tileH;
        const c = cv2.getContext('2d'), rng = D.mulberry(name.length * 313 + layer * 977 + 53);
        const h = tileH, w = tileW;
        if (name === 'canyon') {
            if (layer === 0) {
                c.fillStyle = '#9b9cb8';
                c.beginPath();
                c.moveTo(0, h);
                for (let x = 0; x <= w; x += 20) {
                    const m = Math.sin(x / w * PI2 * 2) * 26 + Math.sin(x / w * PI2 * 5 + 1) * 14;
                    const plat = m > 12 ? 12 : m;
                    c.lineTo(x, h * 0.56 - plat - Math.abs(Math.sin(x / w * PI2 * 3)) * 22);
                }
                c.lineTo(w, h);
                c.closePath();
                c.fill();
                const mesas = [[0.08, 0.14, 0.42], [0.34, 0.18, 0.38], [0.64, 0.12, 0.46], [0.83, 0.13, 0.4]];
                for (const ms of mesas) {
                    const mx = ms[0] * w, mw = ms[1] * w, top = ms[2] * h;
                    const mg = c.createLinearGradient(0, top, 0, h);
                    mg.addColorStop(0, '#c27b5c');
                    mg.addColorStop(0.65, '#9d6250');
                    mg.addColorStop(1, '#7c534c');
                    c.fillStyle = mg;
                    c.beginPath();
                    c.moveTo(mx - mw * 0.25, h);
                    c.lineTo(mx, top + 14);
                    c.lineTo(mx + mw * 0.08, top);
                    c.lineTo(mx + mw * 0.92, top);
                    c.lineTo(mx + mw, top + 14);
                    c.lineTo(mx + mw * 1.25, h);
                    c.closePath();
                    c.fill();
                    c.fillStyle = 'rgba(255,220,175,.22)';
                    c.fillRect(mx + mw * 0.08, top, mw * 0.84, 5);
                }
            } else {
                const mg = c.createLinearGradient(0, h * 0.45, 0, h);
                mg.addColorStop(0, '#9c5a3d');
                mg.addColorStop(0.5, '#7a4531');
                mg.addColorStop(1, '#583123');
                c.fillStyle = mg;
                c.beginPath();
                c.moveTo(0, h);
                for (let x = 0; x <= w; x += 24) {
                    const t = x / w * PI2;
                    const y = h * 0.67 - (Math.sin(t * 2 + 0.6) * 28 + Math.sin(t * 6 + 1.2) * 10 + Math.cos(t * 4) * 16);
                    c.lineTo(x, y);
                }
                c.lineTo(w, h);
                c.closePath();
                c.fill();
                c.fillStyle = 'rgba(255,195,140,.13)';
                for (let y = Math.round(h * 0.56); y < h; y += 22)
                    c.fillRect(0, y, w, 4);
                c.fillStyle = '#4f3a2a';
                for (let i = 0; i < 14; i++) {
                    const cx = Math.round(rng() * w), ch = 14 + rng() * 18;
                    const base = h * 0.67 - (Math.sin(cx / w * PI2 * 2 + 0.6) * 28 + Math.sin(cx / w * PI2 * 6 + 1.2) * 10 + Math.cos(cx / w * PI2 * 4) * 16);
                    c.fillRect(cx - 2, base - ch, 4, ch + 4);
                    c.fillRect(cx - 7, base - ch * 0.68, 5, 3);
                    c.fillRect(cx - 7, base - ch * 0.92, 3, ch * 0.28);
                    c.fillRect(cx + 2, base - ch * 0.52, 5, 3);
                    c.fillRect(cx + 4, base - ch * 0.78, 3, ch * 0.28);
                }
            }
        } else if (name === 'bunker') {
            if (layer === 0) {
                c.fillStyle = '#182238';
                c.fillRect(0, 0, w, h);
                const bay = w / 4;
                for (let i = 0; i < 4; i++) {
                    const bx = i * bay;
                    c.fillStyle = '#121b2d';
                    c.fillRect(bx + 18, 22, bay - 36, h - 22);
                    c.strokeStyle = '#2b3957';
                    c.lineWidth = 4;
                    c.strokeRect(bx + 18, 22, bay - 36, h - 22);
                    c.fillStyle = '#1e2c48';
                    c.fillRect(bx, 0, 16, h);
                    c.fillRect(bx + bay - 16, 0, 16, h);
                    c.fillStyle = '#0e1626';
                    for (let vy = 56; vy < h * 0.56; vy += 14)
                        c.fillRect(bx + 42, vy, bay - 84, 6);
                    if (i % 2 === 0) {
                        const dx = bx + bay * 0.28, dy = h * 0.58, dw = bay * 0.44, dh = h * 0.42;
                        c.fillStyle = '#1b263d';
                        c.fillRect(dx, dy, dw, dh);
                        c.strokeStyle = '#475569';
                        c.lineWidth = 3;
                        c.strokeRect(dx, dy, dw, dh);
                        c.beginPath();
                        c.moveTo(dx + dw / 2, dy);
                        c.lineTo(dx + dw / 2, dy + dh);
                        c.stroke();
                        c.fillStyle = '#eab308';
                        for (let s = 0; s < dw; s += 20)
                            c.fillRect(dx + s, dy - 7, 10, 5);
                    }
                }
            } else {
                c.fillStyle = '#27344d';
                c.fillRect(0, h * 0.2, w, 14);
                c.fillRect(0, h * 0.78, w, 18);
                c.fillStyle = '#334155';
                c.fillRect(0, h * 0.22, w, 4);
                c.fillRect(0, h * 0.8, w, 5);
                const step = w / 3;
                for (let i = 0; i < 3; i++) {
                    const px = i * step + 40;
                    c.strokeStyle = '#1f2b42';
                    c.lineWidth = 10;
                    c.beginPath();
                    c.moveTo(px, 0);
                    c.lineTo(px, h);
                    c.moveTo(px + 28, 0);
                    c.lineTo(px + 28, h);
                    c.stroke();
                    c.lineWidth = 3;
                    for (let y = 0; y < h; y += 52) {
                        c.beginPath();
                        c.moveTo(px, y);
                        c.lineTo(px + 28, y + 26);
                        c.lineTo(px, y + 52);
                        c.stroke();
                    }
                }
                c.fillStyle = '#0f172a';
                c.fillRect(0, h * 0.9, w, h * 0.1);
                for (let x = 0; x < w; x += 32) {
                    c.fillStyle = '#d97706';
                    c.beginPath();
                    c.moveTo(x, h * 0.9);
                    c.lineTo(x + 14, h * 0.9);
                    c.lineTo(x + 4, h * 0.94);
                    c.lineTo(x - 10, h * 0.94);
                    c.closePath();
                    c.fill();
                }
            }
        } else if (name === 'skyline') {
            if (layer === 0) {
                let x = 0;
                while (x < w) {
                    const bw = 38 + Math.round(rng() * 54), bh = h * (0.28 + rng() * 0.44);
                    const y = h - bh;
                    c.fillStyle = 'rgba(130,68,88,.72)';
                    c.fillRect(x, y, bw - 3, bh);
                    if (rng() > 0.55) {
                        c.fillRect(x + bw * 0.25, y - 16, bw * 0.45, 16);
                        if (rng() > 0.5)
                            c.fillRect(x + bw * 0.47, y - 42, 2, 28);
                    }
                    x += bw;
                }
            } else {
                const bg = c.createLinearGradient(0, h * 0.45, 0, h);
                bg.addColorStop(0, '#5f374c');
                bg.addColorStop(1, '#312030');
                let x = 0;
                while (x < w) {
                    const bw = 48 + Math.round(rng() * 68), bh = h * (0.26 + rng() * 0.42);
                    const y = h - bh;
                    c.fillStyle = bg;
                    c.fillRect(x, y, bw - 4, bh);
                    c.fillStyle = 'rgba(255,190,120,.26)';
                    c.fillRect(x, y, bw - 4, 2);
                    c.fillStyle = 'rgba(255,220,145,.55)';
                    for (let wy = y + 14; wy < h - 18; wy += 16) {
                        for (let wx = x + 8; wx < x + bw - 14; wx += 13) {
                            if (rng() > 0.48)
                                c.fillRect(wx, wy, 5, 7);
                        }
                    }
                    if (rng() > 0.78) {
                        c.fillStyle = '#3b2435';
                        c.fillRect(x + 12, y - 22, 2, 22);
                        c.fillRect(x + 28, y - 22, 2, 22);
                        c.fillRect(x + 8, y - 34, 26, 13);
                    }
                    x += bw;
                }
                c.strokeStyle = 'rgba(65,35,52,.7)';
                c.lineWidth = 2.5;
                c.beginPath();
                c.moveTo(0, h * 0.78);
                c.quadraticCurveTo(w * 0.25, h * 0.54, w * 0.5, h * 0.78);
                c.quadraticCurveTo(w * 0.75, h * 0.54, w, h * 0.78);
                c.stroke();
            }
        } else if (name === 'rooftops') {
            if (layer === 0) {
                let x = 0;
                while (x < w) {
                    const bw = 42 + Math.round(rng() * 56), bh = h * (0.34 + rng() * 0.48);
                    const y = h - bh;
                    c.fillStyle = '#1f123e';
                    c.fillRect(x, y, bw - 3, bh);
                    c.fillStyle = rng() > 0.5 ? 'rgba(244,114,182,.28)' : 'rgba(34,211,238,.25)';
                    c.fillRect(x, y, 2, bh);
                    if (rng() > 0.5)
                        c.fillRect(x + bw * 0.46, y - 28, 2, 28);
                    x += bw;
                }
            } else {
                let x = 0;
                while (x < w) {
                    const bw = 54 + Math.round(rng() * 72), bh = h * (0.28 + rng() * 0.44);
                    const y = h - bh;
                    c.fillStyle = '#150d2d';
                    c.fillRect(x, y, bw - 4, bh);
                    const neon = rng() > 0.5 ? '#f472b6' : '#22d3ee';
                    c.fillStyle = neon;
                    c.globalAlpha = 0.65;
                    c.fillRect(x, y, bw - 4, 2);
                    c.globalAlpha = 1;
                    for (let wy = y + 14; wy < h - 18; wy += 16) {
                        for (let wx = x + 9; wx < x + bw - 16; wx += 14) {
                            const r = rng();
                            if (r > 0.62) {
                                c.fillStyle = r > 0.86 ? '#f472b6' : r > 0.75 ? '#38bdf8' : '#fde047';
                                c.fillRect(wx, wy, 6, 6);
                            }
                        }
                    }
                    if (rng() > 0.66) {
                        const sx = x + 8, sy = y + 18 + Math.round(rng() * 30), sw = Math.min(bw - 20, 44);
                        c.fillStyle = neon;
                        c.globalAlpha = 0.75;
                        c.fillRect(sx, sy, sw, 12);
                        c.fillStyle = '#0f0a22';
                        c.fillRect(sx + 3, sy + 3, sw - 6, 6);
                        c.fillStyle = '#ffffff';
                        c.fillRect(sx + 6, sy + 5, sw * 0.52, 2);
                        c.globalAlpha = 1;
                    }
                    x += bw;
                }
            }
        } else if (name === 'temple') {
            if (layer === 0) {
                c.fillStyle = '#539e82';
                c.beginPath();
                c.moveTo(0, h);
                for (let x = 0; x <= w; x += 24) {
                    const t = x / w * PI2;
                    c.lineTo(x, h * 0.62 - Math.sin(t * 2) * 28 - Math.cos(t * 4) * 18);
                }
                c.lineTo(w, h);
                c.closePath();
                c.fill();
                const pyrs = [[0.14, 0.24, 0.34], [0.62, 0.22, 0.4]];
                for (const p of pyrs) {
                    const px = p[0] * w, pw = p[1] * w, top = p[2] * h;
                    const steps = 6, sh = (h - top) / steps;
                    for (let i = 0; i < steps; i++) {
                        const inset = (steps - 1 - i) * (pw * 0.08);
                        c.fillStyle = i % 2 === 0 ? '#4d7c66' : '#436e5b';
                        c.fillRect(px + inset, top + i * sh, pw - inset * 2, sh + 1);
                    }
                    c.fillStyle = '#3f6353';
                    c.fillRect(px + pw * 0.38, top - 16, pw * 0.24, 16);
                }
            } else {
                const mg = c.createLinearGradient(0, h * 0.45, 0, h);
                mg.addColorStop(0, '#2f7254');
                mg.addColorStop(1, '#1c4d38');
                c.fillStyle = mg;
                c.beginPath();
                c.moveTo(0, h);
                for (let x = 0; x <= w; x += 18) {
                    const t = x / w * PI2;
                    const lump = Math.abs(Math.sin(t * 7)) * 24 + Math.sin(t * 3) * 18;
                    c.lineTo(x, h * 0.68 - lump);
                }
                c.lineTo(w, h);
                c.closePath();
                c.fill();
                c.fillStyle = '#605a4d';
                for (let i = 0; i < 4; i++) {
                    const cx = Math.round((i + 0.35) * (w / 4)), ch = 90 + Math.round(rng() * 65);
                    c.fillRect(cx, h - ch, 24, ch);
                    c.fillRect(cx - 5, h - ch, 34, 9);
                    c.fillStyle = '#479458';
                    c.fillRect(cx - 5, h - ch - 3, 34, 5);
                    c.fillStyle = '#605a4d';
                }
                c.strokeStyle = 'rgba(34,110,64,.8)';
                c.lineWidth = 2.5;
                for (let i = 0; i < 10; i++) {
                    const vx = rng() * w, vl = 50 + rng() * 90;
                    c.beginPath();
                    c.moveTo(vx, 0);
                    c.quadraticCurveTo(vx + (rng() - 0.5) * 32, vl * 0.5, vx + (rng() - 0.5) * 18, vl);
                    c.stroke();
                }
            }
        } else {
            c.fillStyle = layer === 0 ? th.far : th.near;
            c.beginPath();
            c.moveTo(0, h);
            for (let x = 0; x <= w; x += 24)
                c.lineTo(x, h * (layer === 0 ? 0.56 : 0.72) - Math.sin(x / w * PI2 * 3 + layer * 2) * 36);
            c.lineTo(w, h);
            c.closePath();
            c.fill();
        }
        return cv2;
    }
    function ensureBgLayers(M) {
        const name = String(M.name || 'Canyon').toLowerCase();
        const th = M.theme;
        const tw = Math.max(640, Math.round(Math.min(1280, Math.max(SW, 900))));
        const thh = Math.max(240, Math.round(SH * 0.78));
        const k = name + '|' + tw + 'x' + thh;
        if (bgCache[k])
            return bgCache[k];
        const rec = {
            tw, thh,
            far: buildTileLayer(name, 0, th, tw, thh),
            near: buildTileLayer(name, 1, th, tw, thh),
        };
        bgCache[k] = rec;
        return rec;
    }
    function drawTiledLayer(cv2, par, baseY, s, cx, cy, mh) {
        const tw = cv2.width, thh = cv2.height;
        const off = ((cx * s * par) % tw + tw) % tw;
        const vo = clamp((cy - mh / 2) * s * par * 0.22, -SH * 0.14, SH * 0.14);
        const y = Math.round(baseY - thh - vo);
        for (let x = -off; x < SW + tw; x += tw)
            ctx.drawImage(cv2, Math.round(x), y, tw, thh);
    }
    function drawAtmosphere(M, ts, menuMode) {
        const name = String(M.name || '').toLowerCase(), t = (ts || 0) * 0.001;
        if (name === 'canyon' || name === 'skyline') {
            ctx.fillStyle = name === 'skyline' ? 'rgba(255,215,175,.28)' : 'rgba(255,255,255,.52)';
            for (let i = 0; i < 6; i++) {
                const cw = 90 + (i % 3) * 44, ch = 20 + (i % 2) * 10;
                const cx = ((i * 230 + t * (9 + i * 2)) % (SW + cw * 2)) - cw;
                const cy = SH * (0.1 + (i % 3) * 0.11);
                ctx.beginPath();
                ctx.ellipse(cx, cy, cw * 0.5, ch * 0.5, 0, 0, PI2);
                ctx.ellipse(cx - cw * 0.22, cy + 4, cw * 0.34, ch * 0.42, 0, 0, PI2);
                ctx.ellipse(cx + cw * 0.24, cy + 5, cw * 0.32, ch * 0.38, 0, 0, PI2);
                ctx.fill();
            }
            if (name === 'skyline' && qual !== 'low') {
                ctx.strokeStyle = 'rgba(48,22,38,.55)';
                ctx.lineWidth = 1.5;
                for (let i = 0; i < 5; i++) {
                    const bx = ((i * 190 + t * 28) % (SW + 80)) - 40;
                    const by = SH * (0.28 + (i % 3) * 0.08) + Math.sin(t * 4 + i) * 4;
                    const flap = Math.sin(t * 9 + i * 1.7) * 3.5;
                    ctx.beginPath();
                    ctx.moveTo(bx - 6, by + flap);
                    ctx.quadraticCurveTo(bx - 2, by - 2, bx, by);
                    ctx.quadraticCurveTo(bx + 2, by - 2, bx + 6, by + flap);
                    ctx.stroke();
                }
            }
        } else if (name === 'bunker') {
            for (let i = 0; i < 4; i++) {
                const bx = (i + 0.5) * (SW / 4);
                const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4 + i * 1.5), 2);
                ctx.fillStyle = 'rgba(245,158,11,' + (pulse * 0.7).toFixed(2) + ')';
                ctx.beginPath();
                ctx.arc(bx, 18, 4.2, 0, PI2);
                ctx.fill();
                if (qual !== 'low') {
                    const gg = ctx.createRadialGradient(bx, 18, 1, bx, 18, 28);
                    gg.addColorStop(0, 'rgba(251,191,36,' + (pulse * 0.42).toFixed(2) + ')');
                    gg.addColorStop(1, 'rgba(251,191,36,0)');
                    ctx.fillStyle = gg;
                    ctx.fillRect(bx - 28, -10, 56, 56);
                }
            }
        } else if (name === 'rooftops') {
            if (qual !== 'low') {
                ctx.save();
                for (let i = 0; i < 2; i++) {
                    const sx = SW * (i === 0 ? 0.22 : 0.76);
                    const ang = Math.sin(t * 0.55 + i * 2.1) * 0.36;
                    ctx.save();
                    ctx.translate(sx, SH);
                    ctx.rotate(ang);
                    const lg = ctx.createLinearGradient(0, 0, 0, -SH * 1.05);
                    lg.addColorStop(0, i === 0 ? 'rgba(244,114,182,.18)' : 'rgba(34,211,238,.16)');
                    lg.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.fillStyle = lg;
                    ctx.beginPath();
                    ctx.moveTo(-12, 0);
                    ctx.lineTo(12, 0);
                    ctx.lineTo(86, -SH * 1.05);
                    ctx.lineTo(-86, -SH * 1.05);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }
                ctx.strokeStyle = 'rgba(220,210,255,.18)';
                ctx.lineWidth = 1;
                const drops = menuMode ? 28 : 42;
                ctx.beginPath();
                for (let i = 0; i < drops; i++) {
                    const rx = ((i * 173 + t * -140) % (SW + 60) + SW + 60) % (SW + 60) - 30;
                    const ry = ((i * 97 + t * 520) % (SH + 40)) - 20;
                    ctx.moveTo(rx, ry);
                    ctx.lineTo(rx - 5, ry + 15);
                }
                ctx.stroke();
                ctx.restore();
            }
        } else if (name === 'temple' && qual !== 'low') {
            for (let i = 0; i < 18; i++) {
                const fx = ((i * 137 + Math.sin(t * 0.8 + i) * 28) % SW + SW) % SW;
                const fy = ((SH - ((i * 71 + t * 18) % (SH * 0.9))) + SH) % SH;
                const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.5 + i * 2.1));
                ctx.fillStyle = 'rgba(254,249,195,' + a.toFixed(2) + ')';
                ctx.beginPath();
                ctx.arc(fx, fy, 1.8 + (i % 2), 0, PI2);
                ctx.fill();
            }
        }
    }
    function drawWorldBg(M, s, cx, cy, mh, ts, menuMode) {
        ensureSky(M);
        ctx.drawImage(skyCv, 0, 0, SW, SH);
        const customImg = getCustomBg(M.name) || getEmbeddedSvgBg(M.name);
        if (customImg) {
            const iw = customImg.naturalWidth || 1600, ih = customImg.naturalHeight || 900;
            const scale = Math.max(SH / ih, SW / iw, 1);
            const dw = iw * scale, dh = ih * scale;
            const rawOff = cx * s * 0.14;
            const tileIdx = Math.floor(rawOff / dw);
            const off = ((rawOff % dw) + dw) % dw;
            const maxShift = Math.max(0, dh - SH);
            const vFrac = mh > 0 ? clamp(cy / mh, 0, 1) : 0.5;
            const dy = -maxShift * vFrac;
            for (let i = 0, x = -off; x < SW + dw; i++, x += dw) {
                if ((tileIdx + i) % 2 !== 0) {
                    ctx.save();
                    ctx.translate(x + dw, 0);
                    ctx.scale(-1, 1);
                    ctx.drawImage(customImg, 0, dy, dw, dh);
                    ctx.restore();
                } else {
                    ctx.drawImage(customImg, x, dy, dw, dh);
                }
            }
            ctx.fillStyle = menuMode ? 'rgba(5,8,18,.44)' : (M.night ? 'rgba(5,8,18,.20)' : 'rgba(5,8,18,.14)');
            ctx.fillRect(0, 0, SW, SH);
            drawAtmosphere(M, ts, menuMode);
            return;
        }
        const L = ensureBgLayers(M);
        drawTiledLayer(L.far, 0.10, SH * 0.98, s, cx, cy, mh);
        const haze = ctx.createLinearGradient(0, SH * 0.55, 0, SH);
        haze.addColorStop(0, 'rgba(255,255,255,0)');
        haze.addColorStop(1, M.night ? 'rgba(10,12,28,.22)' : 'rgba(255,248,230,.14)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, SH * 0.55, SW, SH * 0.45);
        drawTiledLayer(L.near, 0.24, SH * 1.03, s, cx, cy, mh);
        drawAtmosphere(M, ts, menuMode);
        if (menuMode) {
            ctx.fillStyle = 'rgba(5,8,18,.38)';
            ctx.fillRect(0, 0, SW, SH);
        } else {
            ctx.fillStyle = M.night ? 'rgba(6,8,20,.14)' : 'rgba(10,16,28,.08)';
            ctx.fillRect(0, 0, SW, SH);
        }
    }
    function drawPlatform(p, M, th) {
        const name = String(M.name || '').toLowerCase();
        ctx.fillStyle = th.rock;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        if (p.h > 60) {
            ctx.fillStyle = 'rgba(0,0,0,.28)';
            ctx.fillRect(p.x, p.y + p.h * 0.42, p.w, p.h * 0.58);
        }
        if (name === 'canyon') {
            ctx.fillStyle = 'rgba(0,0,0,.14)';
            for (let sy = p.y + 16; sy < p.y + p.h - 4; sy += 16)
                ctx.fillRect(p.x, sy, p.w, 3);
            ctx.fillStyle = 'rgba(255,215,170,.1)';
            for (let sx = p.x + 18; sx < p.x + p.w - 18; sx += 58)
                ctx.fillRect(sx, p.y + 11, 20, Math.min(4, p.h - 11));
        } else if (name === 'bunker') {
            ctx.fillStyle = 'rgba(255,255,255,.07)';
            for (let sx = p.x + 14; sx < p.x + p.w - 10; sx += 44) {
                ctx.fillRect(sx, p.y + 12, 3, 3);
                ctx.fillRect(sx + 16, p.y + Math.min(p.h - 8, 18), 3, 3);
            }
            if (p.h >= 24 && p.w >= 100) {
                ctx.fillStyle = 'rgba(234,179,8,.42)';
                for (let sx = p.x + 8; sx < p.x + p.w - 18; sx += 26)
                    ctx.fillRect(sx, p.y + Math.min(p.h, 30) - 6, 12, 3);
            }
        } else if (name === 'skyline') {
            ctx.fillStyle = 'rgba(0,0,0,.16)';
            for (let sx = p.x + 48; sx < p.x + p.w - 8; sx += 48)
                ctx.fillRect(sx, p.y + 8, 2, p.h - 8);
        } else if (name === 'rooftops') {
            if (p.h > 80) {
                for (let wy = p.y + 26; wy < p.y + p.h - 24; wy += 26) {
                    for (let wx = p.x + 16; wx < p.x + p.w - 22; wx += 26) {
                        const lit = ((wx * 13 + wy * 7) % 11) > 4;
                        if (lit) {
                            ctx.fillStyle = ((wx + wy) % 3 === 0) ? 'rgba(244,114,182,.55)' : 'rgba(56,189,248,.48)';
                            ctx.fillRect(wx, wy, 10, 12);
                        }
                    }
                }
            }
        } else if (name === 'temple') {
            ctx.fillStyle = 'rgba(0,0,0,.18)';
            for (let sx = p.x + 36; sx < p.x + p.w - 6; sx += 36)
                ctx.fillRect(sx, p.y + 9, 2, p.h - 9);
            if (p.h >= 24)
                ctx.fillRect(p.x, p.y + 20, p.w, 2);
        }
        ctx.fillStyle = 'rgba(0,0,0,.22)';
        ctx.fillRect(p.x, p.y + Math.min(p.h, 40) - 5, p.w, 5);
        ctx.fillStyle = th.top;
        ctx.fillRect(p.x, p.y, p.w, Math.min(9, p.h));
        if (name === 'canyon' || name === 'temple') {
            ctx.fillStyle = name === 'temple' ? '#3d8f44' : '#4a9834';
            for (let sx = p.x + 10; sx < p.x + p.w - 10; sx += 28)
                ctx.fillRect(sx, p.y + 7, 10, 5);
        } else if (name === 'rooftops') {
            ctx.fillStyle = 'rgba(244,114,182,.42)';
            ctx.fillRect(p.x, p.y + 8, p.w, 3);
        }
        ctx.fillStyle = 'rgba(255,255,255,.24)';
        ctx.fillRect(p.x, p.y, p.w, 2);
    }
    function backdrop(ts) {
        const roomMap = (scene === 'lobby' && LB.room && LB.room.map >= 0) ? LB.room.map : P.map;
        const M = D.MAPS[roomMap] || D.MAPS[0], s = SH / 620;
        drawWorldBg(M, s, ts * 0.04, M.h / 2, M.h, ts, true);
    }
    function drawSoldier(p) {
        if (p.dead || (p.remote && !p.vis))
            return;
        const x = lerp(p.ox, p.x, alpha), y = lerp(p.oy, p.y, alpha), wid = p.slots[p.cur], w = WP[wid];
        ctx.save();
        if (p.inv > 0 && Math.floor(E.t * 14) % 2 === 0)
            ctx.globalAlpha = 0.45;
        ctx.translate(x + 10, y);
        ART.drawChar(ctx, p.look, { f: p.face, aim: p.aim, run: p.run, t: E.t, grounded: p.grounded, vx: p.vx, vy: p.vy, jet: p.jetting, gun: wid, flash: p.flash });
        ctx.restore();
        if (p.flash > 0 && qual !== 'low' && !w.hitscan) {
            const mx = x + 10 + Math.cos(p.aim) * (8 + w.len), my = y + 16 + Math.sin(p.aim) * (8 + w.len), g = ctx.createRadialGradient(mx, my, 1, mx, my, 44);
            g.addColorStop(0, 'rgba(255,230,160,.5)');
            g.addColorStop(1, 'rgba(255,160,60,0)');
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = g;
            ctx.fillRect(mx - 44, my - 44, 88, 88);
            ctx.restore();
        }
        if (p.emT > 0) {
            const t = EMO[p.em] || '', cxx = x + 10;
            ctx.font = '800 12px system-ui';
            const bw = ctx.measureText(t).width + 14;
            ctx.globalAlpha = Math.min(1, p.emT * 2);
            ctx.fillStyle = 'rgba(255,255,255,.96)';
            rr(cxx - bw / 2, y - 46, bw, 18, 9);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cxx - 4, y - 28.5);
            ctx.lineTo(cxx + 4, y - 28.5);
            ctx.lineTo(cxx, y - 23);
            ctx.closePath();
            ctx.fill();
            txt(t, cxx, y - 33, 12, '#111827', 'center', '800');
            ctx.globalAlpha = 1;
        }
        if (p !== E.me) {
            const cx = x + 10;
            txt(p.name, cx, y - 12, 11, 'rgba(255,255,255,.9)', 'center');
            ctx.fillStyle = 'rgba(0,0,0,.5)';
            ctx.fillRect(cx - 14, y - 9, 28, 3);
            ctx.fillStyle = p.hp > 35 ? '#4ade80' : '#ef4444';
            ctx.fillRect(cx - 14, y - 9, 28 * Math.max(0, p.hp) / 100, 3);
        }
        if (p.reload > 0 && !p.remote) {
            const k = 1 - p.reload / w.reload;
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x + 10, y - 20, 6, -Math.PI / 2, -Math.PI / 2 + k * PI2);
            ctx.stroke();
        }
    }
    function drawPickup(k) {
        const bob = Math.sin(E.t * 3 + k.x) * 2, x = k.x, y = k.y + bob;
        ctx.save();
        if (k.type === 'weapon') {
            const t2 = WP[k.wp].tier === 2;
            if (t2 && qual !== 'low') {
                const g = ctx.createRadialGradient(x + 9, y + 9, 2, x + 9, y + 9, 32);
                g.addColorStop(0, 'rgba(251,191,36,.5)');
                g.addColorStop(1, 'rgba(251,191,36,0)');
                ctx.fillStyle = g;
                ctx.fillRect(x - 24, y - 24, 66, 66);
            }
            ctx.fillStyle = 'rgba(14,19,32,.92)';
            rr(x - 8, y - 4, 34, 24, 6);
            ctx.fill();
            ctx.strokeStyle = t2 ? '#fbbf24' : 'rgba(125,211,252,.85)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ART.drawIcon(ctx, k.wp, x + 9, y + 8, 28, 17);
        } else if (k.type === 'health') {
            ctx.fillStyle = '#fff';
            rr(x, y, 18, 18, 4);
            ctx.fill();
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(x + 7, y + 3, 4, 12);
            ctx.fillRect(x + 3, y + 7, 12, 4);
        } else if (k.type === 'armor') {
            ctx.fillStyle = '#3b82f6';
            ctx.beginPath();
            ctx.moveTo(x + 9, y);
            ctx.lineTo(x + 18, y + 4);
            ctx.lineTo(x + 15, y + 15);
            ctx.lineTo(x + 9, y + 19);
            ctx.lineTo(x + 3, y + 15);
            ctx.lineTo(x, y + 4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#bfdbfe';
            ctx.fillRect(x + 8, y + 4, 2, 10);
        } else {
            ctx.fillStyle = '#2e7d32';
            ctx.beginPath();
            ctx.arc(x + 9, y + 10, 8, 0, PI2);
            ctx.fill();
            ctx.fillStyle = '#a7f3d0';
            ctx.fillRect(x + 7, y, 4, 4);
        }
        ctx.restore();
    }
    function drawAim(me) {
        if (!SET.aim || me.dead || scene !== 'play' || E.over)
            return;
        E.trace(me, TR);
        const w = WP[me.slots[me.cur]], col = TR.hit ? '#ff5c5c' : (w.energy || w.hitscan) ? w.col : '#ffffff';
        ctx.save();
        ctx.translate(lerp(me.ox, me.x, alpha) - me.x, lerp(me.oy, me.y, alpha) - me.y);
        ctx.lineCap = 'round';
        ctx.strokeStyle = col;
        ctx.lineWidth = w.spd > 1900 || w.hitscan ? 1.2 : 1.7;
        ctx.globalAlpha = 0.5;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -E.t * 44;
        ctx.beginPath();
        ctx.moveTo(TR.p[0], TR.p[1]);
        for (let i = 2; i < TR.n; i += 2)
            ctx.lineTo(TR.p[i], TR.p[i + 1]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.95;
        const ex = TR.p[TR.n - 2], ey = TR.p[TR.n - 1];
        ctx.beginPath();
        ctx.arc(ex, ey, 4.2, 0, PI2);
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.6, 0, PI2);
        ctx.fill();
        ctx.restore();
    }
    function drawBullets() {
        ctx.lineCap = 'round';
        for (let i = 0; i < E.bullets.length; i++) {
            const b = E.bullets[i], w = WP[b.w], x = lerp(b.ox, b.x, alpha), y = lerp(b.oy, b.y, alpha);
            if (b.remote) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = 0.82;
                ctx.strokeStyle = w.col || '#fff';
                ctx.lineWidth = Math.max(3, (w.bw || 2) * 2.1);
                ctx.beginPath();
                ctx.moveTo(x - b.vx * 0.045, y - b.vy * 0.045);
                ctx.lineTo(x, y);
                ctx.stroke();
                ctx.globalAlpha = 0.95;
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(x, y, 2.2, 0, PI2);
                ctx.fill();
                ctx.restore();
            }
            if (w.flame) {
                const k = clamp(b.life / w.life, 0, 1), r = 3 + (1 - k) * 9;
                ctx.globalAlpha = Math.min(1, k * 1.4) * 0.7;
                ctx.fillStyle = k > 0.6 ? '#ffe27a' : k > 0.3 ? '#ff9d2e' : '#d9481c';
                ctx.beginPath();
                ctx.arc(x, y, r, 0, PI2);
                ctx.fill();
                ctx.globalAlpha = 1;
            } else if (w.energy) {
                ctx.strokeStyle = w.col;
                ctx.globalAlpha = 0.5;
                ctx.lineWidth = 7;
                ctx.beginPath();
                ctx.moveTo(x - b.vx * 0.03, y - b.vy * 0.03);
                ctx.lineTo(x, y);
                ctx.stroke();
                ctx.globalAlpha = 1;
                ctx.fillStyle = '#e0f7ff';
                ctx.beginPath();
                ctx.arc(x, y, 3.2, 0, PI2);
                ctx.fill();
            } else if (w.rocket) {
                const a = Math.atan2(b.vy, b.vx);
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(a);
                ctx.fillStyle = '#8b9bb0';
                rr(-12, -3, 18, 6, 2);
                ctx.fill();
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.moveTo(6, -3);
                ctx.lineTo(12, 0);
                ctx.lineTo(6, 3);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ffb347';
                ctx.beginPath();
                ctx.moveTo(-12, -2);
                ctx.lineTo(-20 - Math.random() * 6, 0);
                ctx.lineTo(-12, 2);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            } else if (w.bolt) {
                const a = Math.atan2(b.vy, b.vx);
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(a);
                ctx.strokeStyle = '#e8d9b0';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(-14, 0);
                ctx.lineTo(4, 0);
                ctx.stroke();
                ctx.fillStyle = '#cbd5e1';
                ctx.beginPath();
                ctx.moveTo(3, -2.4);
                ctx.lineTo(8, 0);
                ctx.lineTo(3, 2.4);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            } else {
                ctx.strokeStyle = w.col;
                ctx.lineWidth = w.bw;
                ctx.beginPath();
                ctx.moveTo(x - b.vx * 0.022, y - b.vy * 0.022);
                ctx.lineTo(x, y);
                ctx.stroke();
            }
        }
        for (let i = 0; i < E.nades.length; i++) {
            const n = E.nades[i], x = lerp(n.ox, n.x, alpha), y = lerp(n.oy, n.y, alpha), gl = n.wid >= 0;
            ctx.save();
            ctx.globalAlpha = n.replica ? 0.9 : 0.72;
            ctx.strokeStyle = gl ? '#fbbf24' : '#86efac';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(x + 4 - n.vx * 0.025, y + 4 - n.vy * 0.025);
            ctx.lineTo(x + 4, y + 4);
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = n.fuse < 0.5 && Math.floor(E.t * 14) % 2 ? '#ef4444' : gl ? '#d97706' : '#2e7d32';
            ctx.beginPath();
            ctx.arc(x + 4, y + 4, gl ? 4.4 : 5, 0, PI2);
            ctx.fill();
            ctx.strokeStyle = gl ? '#fde68a' : '#a7f3d0';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        for (let i = 0; i < E.beams.length; i++) {
            const b = E.beams[i], k = b.life / b.max;
            ctx.strokeStyle = b.col;
            ctx.globalAlpha = k * 0.5;
            ctx.lineWidth = b.bw * 4;
            ctx.beginPath();
            ctx.moveTo(b.x1, b.y1);
            ctx.lineTo(b.x2, b.y2);
            ctx.stroke();
            ctx.globalAlpha = k;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = b.bw * 1.1;
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }
    function drawParts() {
        const P2 = E.P;
        for (let ci = 0; ci < P2.cols.length; ci++) {
            ctx.fillStyle = P2.cols[ci];
            ctx.beginPath();
            for (let i = 0; i < P2.n; i++) {
                if (P2.c[i] !== ci)
                    continue;
                const sz = P2.s[i] * clamp(P2.l[i] / P2.m[i] * 1.6, 0.25, 1);
                ctx.rect(P2.x[i], P2.y[i], sz, sz);
            }
            ctx.fill();
        }
    }
    function drawPops(dt) {
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            p.t -= dt;
            if (p.t <= 0) {
                pops.splice(i, 1);
                continue;
            }
            const rise = (0.8 - p.t) * 46, sz = 12 + Math.min(10, p.v / 6) + (p.hs ? 3 : 0);
            ctx.globalAlpha = clamp(p.t / 0.3, 0, 1);
            ctx.font = '900 ' + sz + 'px system-ui, Arial';
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(0,0,0,.65)';
            ctx.strokeText(String(Math.round(p.v)), p.x, p.y - rise);
            ctx.fillStyle = p.hs ? '#fbbf24' : '#ffffff';
            ctx.fillText(String(Math.round(p.v)), p.x, p.y - rise);
        }
        ctx.globalAlpha = 1;
    }
    // ---------- render ----------
    const MENU = { boot: 1, home: 1, chooser: 1, practice: 1, lobby: 1, ward: 1, armory: 1, settings: 1 };
    function render(dt, ts) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        if (!E || MENU[scene]) {
            backdrop(ts);
            return;
        }
        const th = E.map.theme, vh = 620, s = SH / vh, vw = SW / s, me = E.me;
        alpha = scene === 'play' ? clamp(acc * 60, 0, 1) : 1;
        const mx = lerp(me.ox, me.x, alpha), my = lerp(me.oy, me.y, alpha);
        const tx = mx + 10 + Math.cos(me.aim) * 80, ty = my + 20 + Math.sin(me.aim) * 50, k = 1 - Math.exp(-dt * 7);
        if (!me.dead || scene === 'over') {
            cam.x += (tx - cam.x) * k;
            cam.y += (ty - cam.y) * k;
        }
        cam.x = vw >= E.W ? E.W / 2 : clamp(cam.x, vw / 2, E.W - vw / 2);
        cam.y = vh >= E.H ? E.H / 2 : clamp(cam.y, vh / 2, E.H - vh / 2);
        shake = Math.max(0, shake - dt * 30);
        hurt = Math.max(0, hurt - dt * 1.6);
        hitMark = Math.max(0, hitMark - dt);
        drawWorldBg(E.map, s, cam.x, cam.y, E.H, ts, false);
        const ox = SW / 2 - cam.x * s + (shake ? (Math.random() - 0.5) * shake : 0), oy = SH / 2 - cam.y * s + (shake ? (Math.random() - 0.5) * shake : 0);
        ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * ox, DPR * oy);
        const l = cam.x - vw / 2 - 60, r = cam.x + vw / 2 + 60, tp = cam.y - vh / 2 - 60, bt = cam.y + vh / 2 + 60;
        for (const p of E.map.plats) {
            if (p.x > r || p.x + p.w < l || p.y > bt || p.y + p.h < tp)
                continue;
            drawPlatform(p, E.map, th);
        }
        for (const kk of E.pickups)
            if (kk.on && kk.x > l && kk.x < r)
                drawPickup(kk);
        for (const p of E.players)
            if (p !== me)
                drawSoldier(p);
        drawSoldier(me);
        drawAim(me);
        drawBullets();
        for (const b of E.booms) {
            const kb = b.t / 0.5, rad = b.r * (0.35 + 0.65 * kb), gg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad);
            gg.addColorStop(0, 'rgba(255,240,170,' + (1 - kb) + ')');
            gg.addColorStop(0.5, 'rgba(255,140,40,' + 0.8 * (1 - kb) + ')');
            gg.addColorStop(1, 'rgba(120,40,0,0)');
            ctx.fillStyle = gg;
            ctx.beginPath();
            ctx.arc(b.x, b.y, rad, 0, PI2);
            ctx.fill();
        }
        drawParts();
        drawPops(dt);
        if (hitMark > 0) {
            const a = clamp(hitMark / 0.22, 0, 1), x = E.hmx, y = E.hmy, g = 5 + (1 - a) * 4;
            ctx.strokeStyle = hitKill ? '#ff4d4d' : '#ffffff';
            ctx.globalAlpha = a;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x - g, y - g);
            ctx.lineTo(x - g - 5, y - g - 5);
            ctx.moveTo(x + g, y - g);
            ctx.lineTo(x + g + 5, y - g - 5);
            ctx.moveTo(x - g, y + g);
            ctx.lineTo(x - g - 5, y + g + 5);
            ctx.moveTo(x + g, y + g);
            ctx.lineTo(x + g + 5, y + g + 5);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
        hud(dt);
    }
    function hud(dt) {
        const hdt = clamp(dt || 1 / 60, 0, 0.1);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const me = E.me, u = UIS, online = E.online, tdm = E.cfg.mode === 'tdm', opp = E.opp;
        bar(14, 12, 170 * u, 13 * u, me.hp / 100, me.hp > 35 ? '#ef4444' : '#dc2626');
        txt('HP ' + Math.ceil(me.hp), 20, 22.5 * u, 10 * u, '#fff', 'left', '800');
        if (me.armor > 0)
            bar(14, 29 * u, 170 * u, 7 * u, me.armor / 100, '#3b82f6');
        bar(14, 39 * u, 170 * u, 7 * u, me.fuel / 100, me.fuel > 20 ? '#fb923c' : '#f87171');
        txt('JET', 190 * u, 46 * u, 9 * u, 'rgba(255,255,255,.7)', 'left', '700');
        let fy = 64 * u;
        for (const f of E.feed) {
            if (E.t - f.t > 5)
                continue;
            ctx.globalAlpha = clamp(5 - (E.t - f.t), 0, 1);
            txt((f.a ? f.a + '  \u25B8  ' : '') + f.b + (f.a ? '  (' + f.w + ')' : '  died'), 14, fy, 11 * u, '#fff', 'left', '600');
            fy += 15 * u;
        }
        ctx.globalAlpha = 1;
        const left = Math.max(0, Math.ceil((E.cfg.time || 300) - E.mt)), tm = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        const label = online ? me.name.slice(0, 10) + '  ' + me.kills + ' - ' + opp.kills + '  ' + opp.name.slice(0, 10)
            : tdm ? 'BLUE ' + E.teamScore[0] + '  -  ' + E.teamScore[1] + ' RED' : 'You ' + me.kills + '  \u00B7  Top ' + E.board()[0].kills + '  /  ' + P.kills;
        ctx.font = '800 ' + 13 * u + 'px system-ui';
        const pw = ctx.measureText(label).width + 80 * u;
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        rr(SW / 2 - pw / 2, 10, pw, 26 * u, 13 * u);
        ctx.fill();
        txt(label, SW / 2 - 24 * u, 28 * u, 13 * u, '#fff', 'center', '800');
        txt(tm, SW / 2 + pw / 2 - 28 * u, 28 * u, 13 * u, '#fbbf24', 'center', '800');
        // weapon panel
        const wid = me.slots[me.cur], w = WP[wid], other = WP[me.slots[1 - me.cur]], ax = SW / 2, ay = SH - 14 * u, pw2 = 236 * u, ph2 = 44 * u;
        ctx.fillStyle = 'rgba(8,12,24,.58)';
        rr(ax - pw2 / 2, ay - ph2, pw2, ph2, 14 * u);
        ctx.fill();
        ctx.strokeStyle = w.tier === 2 ? 'rgba(251,191,36,.7)' : 'rgba(255,255,255,.18)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ART.drawIcon(ctx, wid, ax - pw2 / 2 + 44 * u, ay - ph2 / 2, 70 * u, 30 * u);
        ctx.globalAlpha = 0.5;
        ART.drawIcon(ctx, me.slots[1 - me.cur], ax + pw2 / 2 - 22 * u, ay - ph2 / 2 - 1 * u, 34 * u, 18 * u);
        ctx.globalAlpha = 1;
        txt(w.n, ax - pw2 / 2 + 86 * u, ay - 25 * u, 11 * u, w.tier === 2 ? '#fbbf24' : '#e5e7eb', 'left', '800');
        txt(me.ammo[me.cur] + ' / ' + w.mag, ax - pw2 / 2 + 86 * u, ay - 9 * u, 13 * u, me.reload > 0 ? '#fbbf24' : '#fff', 'left', '800');
        txt('\u25CF' + me.nades, ax + pw2 / 2 - 52 * u, ay - 9 * u, 12 * u, '#a7f3d0', 'right', '800');
        if (me.reload > 0)
            bar(ax - pw2 / 2 + 86 * u, ay - 5 * u, 100 * u, 3 * u, 1 - me.reload / w.reload, '#fbbf24');
        if (w.spin && me.spin > 0)
            bar(ax - pw2 / 2 + 86 * u, ay - 5 * u, 100 * u, 3 * u, me.spin, '#38bdf8');
        // radar (optional, off by default)
        if (SET.radar) {
            const mw = 120 * u, mh = mw * E.H / E.W, mx = SW - 56 * u - mw, my = 10, k = mw / E.W;
            ctx.fillStyle = 'rgba(0,0,0,.4)';
            ctx.fillRect(mx, my, mw, mh);
            ctx.fillStyle = 'rgba(255,255,255,.5)';
            for (const p of E.map.plats)
                ctx.fillRect(mx + p.x * k, my + p.y * k, Math.max(1.5, p.w * k), Math.max(1.5, p.h * k));
            for (const p of E.players) {
                if (p.dead)
                    continue;
                ctx.fillStyle = p === me ? '#fff' : (tdm ? (p.team === me.team ? '#60a5fa' : '#f87171') : '#f87171');
                ctx.fillRect(mx + p.x * k - 1.5, my + p.y * k - 1.5, 3.5, 3.5);
            }
        }
        if (emoteOpen)
            for (const r of emoteRects()) {
                ctx.fillStyle = 'rgba(8,12,24,.82)';
                rr(r.x, r.y, r.w, r.h, r.h / 2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,.35)';
                ctx.lineWidth = 1;
                ctx.stroke();
                txt(EMO[r.i], r.x + r.w / 2, r.y + r.h * 0.67, 12 * u, '#fff', 'center', '800');
            }
        if (TUT && E.mt < 7 && !E.over) {
            const lines = touchy ? ['Left stick: move  \u00B7  push UP for the jetpack', 'Right stick: aim  \u00B7  push far to fire', 'Buttons: swap gun \u00B7 grenade \u00B7 reload'] : ['A / D or arrows: move  \u00B7  W or Space: jetpack', 'Mouse: aim  \u00B7  hold click: fire', 'Q swap gun  \u00B7  G grenade  \u00B7  R reload' + (online ? '  \u00B7  1-6 emotes' : '')];
            ctx.globalAlpha = clamp((7 - E.mt) / 1.5, 0, 1);
            ctx.fillStyle = 'rgba(8,12,24,.72)';
            rr(SW / 2 - 190 * u, 54 * u, 380 * u, 62 * u, 14 * u);
            ctx.fill();
            lines.forEach((l, i) => txt(l, SW / 2, (74 + i * 16) * u, 12 * u, '#e5e7eb', 'center', '700'));
            ctx.globalAlpha = 1;
        }
        if (me.dead && !E.over) {
            ctx.fillStyle = 'rgba(0,0,0,.35)';
            ctx.fillRect(0, 0, SW, SH);
            txt('Respawning in ' + Math.max(1, Math.ceil(me.respawn)), SW / 2, SH / 2, 26 * u, '#fff', 'center', '800');
        }
        if (cdNum > 0 && E.freeze > 0) {
            ctx.globalAlpha = clamp(cdT, 0.25, 1);
            txt(String(cdNum), SW / 2, SH * 0.42, 86 * u, '#fbbf24', 'center', '900');
            ctx.globalAlpha = 1;
            txt(online ? 'vs ' + opp.name : 'Get ready', SW / 2, SH * 0.42 + 34 * u, 16 * u, '#fff', 'center', '700');
            cdT -= hdt;
        }
        if (goT > 0) {
            ctx.globalAlpha = clamp(goT / 0.4, 0, 1);
            txt('GO!', SW / 2, SH * 0.42, 80 * u, '#4ade80', 'center', '900');
            ctx.globalAlpha = 1;
            goT -= hdt;
        }
        const lowHp = me.hp < 30 && !me.dead ? 0.25 + 0.2 * Math.sin(E.t * 7) : 0;
        if (hurt > 0 || lowHp > 0) {
            const a = Math.max(hurt, lowHp), g = ctx.createRadialGradient(SW / 2, SH / 2, SH * 0.3, SW / 2, SH / 2, SH * 0.9);
            g.addColorStop(0, 'rgba(220,38,38,0)');
            g.addColorStop(1, 'rgba(220,38,38,' + a + ')');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, SW, SH);
        }
        if (online || SET.fps)
            txt((online ? Math.round(NET.rtt) + ' ms  ' : '') + (SET.fps ? Math.round(fps) + ' fps' : ''), 14, SH - 10, 10 * u, 'rgba(255,255,255,.55)', 'left', '700');
        // touch controls
        if (touchy || sticks.l || sticks.r) {
            const R = R_STICK();
            const drawStick = (s, dx, dy, fireRing) => {
                const bx = s ? s.ox : dx, by = s ? s.oy : dy, kx = s ? s.x : dx, ky = s ? s.y : dy;
                ctx.globalAlpha = s ? 0.55 : 0.22;
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(bx, by, R, 0, PI2);
                ctx.fill();
                if (fireRing) {
                    ctx.strokeStyle = s && s.fire ? '#fbbf24' : '#ef4444';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(bx, by, R * 0.62, 0, PI2);
                    ctx.stroke();
                }
                ctx.fillStyle = '#1f2937';
                ctx.beginPath();
                ctx.arc(kx, ky, R * 0.42, 0, PI2);
                ctx.fill();
                ctx.globalAlpha = 1;
            };
            drawStick(sticks.l, SW * 0.13, SH * 0.72, false);
            drawStick(sticks.r, SW * 0.78, SH * 0.72, true);
            for (const b of buttons()) {
                ctx.globalAlpha = 0.5;
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                ctx.arc(b.x, b.y, b.r, 0, PI2);
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.strokeStyle = 'rgba(255,255,255,.6)';
                ctx.lineWidth = 2;
                ctx.stroke();
                txt(b.id === 'nade' ? String(me.nades) : b.t, b.x, b.y + 5 * u, (b.id === 'pause' ? 12 : 18) * u, '#fff', 'center', '800');
            }
        }
    }
    // ---------- main loop ----------
    const STEP = 1 / 60;
    function adaptQuality() {
        if (SET.gfx !== 'auto' || scene !== 'play') {
            qT = 0;
            return;
        }
        const order = ['low', 'med', 'high'], i = order.indexOf(qual), cap = order.indexOf(touchy ? 'med' : 'high');
        if (fps < 52)
            qT = Math.min(qT, 0) - 1;
        else if (fps > 58)
            qT = Math.max(qT, 0) + 1;
        else
            qT = 0;
        if (qT <= -2 && i > 0) {
            qual = order[i - 1];
            qT = 0;
            layout(true);
            if (E)
                E.pcap = GFX[qual].parts;
        } else if (qT >= 8 && i < cap) {
            qual = order[i + 1];
            qT = 0;
            layout(true);
            if (E)
                E.pcap = GFX[qual].parts;
        }
    }
    function frame(ts) {
        requestAnimationFrame(frame);
        let dt = (ts - lastT) / 1000 || 0;
        lastT = ts;
        if (dt > 0.1)
            dt = 0.1;
        fpsAcc += dt;
        fpsN++;
        if (fpsAcc >= 1) {
            fps = fpsN / fpsAcc;
            fpsAcc = 0;
            fpsN = 0;
            adaptQuality();
        }
        if (E && scene === 'play') {
            E.clock = ts;
            gather();
            acc += dt;
            let n = 0;
            while (acc >= STEP && n < 6) {
                E.step(STEP);
                acc -= STEP;
                n++;
            }
            if (n === 6)
                acc = 0;
            handleEvents();
            if (E.online && E.out.length) {
                for (let i = 0; i < E.out.length; i++)
                    NET.send(E.out[i]);
                E.out.length = 0;
            }
            if (E.over && !overShown && E.t - E.overAt > 0.9) {
                overShown = true;
                showOver();
            }
        } else if (scene === 'netwait' && lostT && Date.now() - lostT > 20000) {
            lostT = 0;
            E = null;
            NET.close();
            view('<div class="panel small"><div class="mh"><h1>Connection lost</h1><p>The match could not be resumed.</p></div><div class="mact"><button class="btn pri" data-a="home">Home</button></div></div>');
        }
        render(dt, ts);
        if (previews.length)
            drawPreviews(ts);
    }
    // ---------- boot ----------
    if (BOOT.debug)
        window.__mil = { pops, get emoteOpen() {
                return emoteOpen;
            }, get TUT() {
                return TUT;
            }, get E() {
                return E;
            }, get scene() {
                return scene;
            }, get PROF() {
                return PROF;
            }, get fps() {
                return fps;
            }, ACT, NET, AU, ART, D, EN, LB, SET, P, TR, cam };
    ART.preload();
    requestAnimationFrame((ts) => {
        lastT = ts;
        requestAnimationFrame(frame);
    });
    if (!PROF)
        showChooser();
    else if (BOOT.join || BOOT.to)
        showLobby();
    else
        showHome();
}
// =====================================================================
// PAGE
// =====================================================================
const CSS = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;width:100%;height:100%;background:#05070d;color:#fff;overflow:hidden;overscroll-behavior:none;font:15px/1.4 system-ui,"Hind Siliguri","Noto Sans Bengali",Arial,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-touch-callout:none}
body{position:fixed;top:0;left:0;right:0;bottom:0}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation}
input{font:inherit;color:inherit;-webkit-user-select:text;user-select:text;touch-action:auto}
img{-webkit-user-drag:none;user-select:none}
#stage{position:fixed;left:0;top:0;transform-origin:0 0;overflow:hidden;background:#05070d;touch-action:none}
#cv{position:absolute;left:0;top:0;display:block}
#ui{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;font-size:14px}
#toast{position:absolute;left:50%;bottom:14%;transform:translateX(-50%) translateY(10px);background:rgba(10,14,26,.95);border:1px solid rgba(255,255,255,.2);padding:.55em 1.1em;border-radius:1.2em;font:700 13px system-ui,Arial,sans-serif;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:50;max-width:80%;text-align:center}
#toast.on{opacity:1;transform:translateX(-50%)}
.ovl{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 100% at 50% 0%,rgba(40,60,140,.42),rgba(4,8,18,.8));pointer-events:auto;padding:.6em}
.panel{width:min(96%,44em);max-height:97%;overflow:auto;background:linear-gradient(160deg,rgba(24,32,58,.94),rgba(12,16,32,.96));border:1px solid rgba(255,255,255,.12);border-radius:1.5em;padding:1em 1.3em;box-shadow:0 24px 60px rgba(0,0,0,.55);touch-action:pan-y}
.panel.small{width:min(80%,22em)}
.scroll{overflow:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch}
.mh{text-align:center;margin-bottom:.5em}
.mh h1{margin:0;font-size:2em;letter-spacing:.03em;font-weight:900}
.mh h1.win{color:#fbbf24}
.mh p{margin:.15em 0 0;color:#9fb0d0;font-size:.85em}
.mrow{display:flex;align-items:center;gap:.7em;margin:.5em 0}
.mrow>span{width:7em;flex:none;color:#9fb0d0;font-weight:700;font-size:.85em}
.chips{display:flex;flex-wrap:wrap;gap:.4em}
.chip{height:2.2em;padding:0 1em;border-radius:1.1em;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);font-weight:700;font-size:.85em}
.chip.on{background:linear-gradient(135deg,#5b6cff,#8b5cf6);border-color:transparent;box-shadow:0 .3em 1em rgba(91,108,255,.5)}
.mact{display:flex;gap:.7em;justify-content:center;align-items:center;margin-top:.8em;flex-wrap:wrap}
.mact.col{flex-direction:column;align-items:stretch}
.btn{height:2.9em;padding:0 1.5em;border-radius:1.5em;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.16);font-weight:800;font-size:.95em}
.btn.big{height:3.2em;font-size:1.05em}
.btn.pri{background:linear-gradient(135deg,#ffd76a,#ff9d2e);color:#3b2300;border-color:transparent;box-shadow:0 .5em 1.3em rgba(245,158,11,.4)}
.btn.dng{color:#f87171}
.btn:disabled{opacity:.45;pointer-events:none}
.btn:active{transform:scale(.97)}
.hint{text-align:center;color:#9fb0d0;font-size:.82em;margin-top:.6em}
.hint.sm{font-size:.75em;opacity:.8}
.tb{width:100%;border-collapse:collapse;margin:.5em 0;font-size:.85em}
.tb th{color:#9fb0d0;text-align:left;font-weight:700;padding:.3em .4em}
.tb td{padding:.35em .4em;border-top:1px solid rgba(255,255,255,.08)}
.tb tr.me td{background:rgba(251,191,36,.12);font-weight:800}
.dot{display:inline-block;width:.7em;height:.7em;border-radius:50%;margin-right:.5em}
.spin{width:2.4em;height:2.4em;border:3px solid rgba(255,255,255,.2);border-top-color:#fbbf24;border-radius:50%;margin:.8em auto;animation:sp .9s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
/* first-time chooser */
.chs{width:min(94%,38em);text-align:center;padding-top:.7em;padding-bottom:.8em}
.cards{display:flex;gap:1em;justify-content:center;margin:.5em 0}
.pc{flex:1;max-width:15em;border-radius:1.2em;padding:.6em;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;transition:transform .15s,border-color .15s,box-shadow .15s}
.pc canvas{width:100%;height:10.5em;display:block}
.pc b{font-size:1.2em;margin-top:.1em}
.pc span{font-size:.75em;color:#9fb0d0}
.pc.m.on{border-color:#4f8cff;background:rgba(79,140,255,.14);box-shadow:0 0 2em rgba(79,140,255,.4)}
.pc.f.on{border-color:#ff6fa8;background:rgba(255,111,168,.14);box-shadow:0 0 2em rgba(255,111,168,.4)}
.pc:active{transform:scale(.98)}
/* home */
.home{display:flex;gap:1.4em;align-items:center;width:min(96%,52em)}
.hl{flex:0 0 34%;display:flex;flex-direction:column;align-items:center;background:radial-gradient(circle at 50% 40%,rgba(120,140,255,.2),transparent 70%);border-radius:1em}
.pv{width:100%;height:15em;display:block}
.pv.big{height:21em}
.pn{text-align:center;margin-top:.1em}
.pn b{display:block;font-size:1.15em}
.pn span{font-size:.78em;color:#9fb0d0}
.hr{flex:1;min-width:0}
.logo{font-size:2.3em;font-weight:900;letter-spacing:.04em;line-height:1}
.logo i{font-style:normal;color:#fbbf24}
.tag{margin:.35em 0 .8em;color:#9fb0d0;font-size:.85em}
.hb{display:flex;flex-direction:column;gap:.55em}
.hrow2{display:flex;gap:.5em}
.hrow2 .btn{flex:1;padding:0 .8em}
.hrow{display:grid;grid-template-columns:repeat(4,1fr);gap:.5em}
.hrow .btn{padding:0;font-size:.82em}
.invbtn{background:linear-gradient(135deg,rgba(79,107,255,.32),rgba(124,77,255,.34));border-color:rgba(139,92,246,.55)}
/* wardrobe */
.ward{display:flex;gap:1em;width:min(97%,58em);height:min(96%,26em);overflow:hidden}
.wl{flex:0 0 30%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 35%,rgba(120,140,255,.2),transparent 70%);border-radius:1em}
.gsw{display:flex;gap:.4em;margin-top:.3em}
.wr{flex:1;min-width:0;display:flex;flex-direction:column}
.tabs{display:flex;gap:.35em;flex-wrap:wrap;margin-bottom:.6em}
.tab{padding:.45em .9em;border-radius:1em;background:rgba(255,255,255,.07);font-weight:700;font-size:.8em;border:1px solid transparent}
.tab.on{background:linear-gradient(135deg,#5b6cff,#8b5cf6);box-shadow:0 .3em 1em rgba(91,108,255,.45)}
.wopts{flex:1;min-height:0}
.otiles{display:grid;grid-template-columns:repeat(4,1fr);gap:.5em}
.otile{display:flex;flex-direction:column;align-items:center;padding:.3em;border-radius:.9em;background:rgba(255,255,255,.06);border:2px solid transparent}
.otile canvas{width:100%;height:6.4em;display:block}
.otile span{font-size:.72em;font-weight:700;color:#cbd5e1}
.otile.on{border-color:#fbbf24;background:rgba(251,191,36,.12)}
.sws{display:flex;flex-wrap:wrap;gap:.6em}
.sw{width:2.6em;height:2.6em;border-radius:50%;border:3px solid rgba(255,255,255,.2)}
.sw.on{border-color:#fff;box-shadow:0 0 0 2px #fbbf24}
.sw.wide{width:5.6em;border-radius:1.4em}
.sw.wide em{font-style:normal;font-size:.7em;font-weight:800;text-shadow:0 1px 2px #000}
/* armory */
.armory{width:min(97%,60em);height:min(96%,27em);display:flex;flex-direction:column;overflow:hidden}
.ah{display:flex;justify-content:space-between;align-items:flex-end;gap:1em;margin-bottom:.6em}
.ah h1{margin:0;font-size:1.6em}
.ah p{margin:.1em 0 0;color:#9fb0d0;font-size:.8em}
.ah .tabs{margin:0}
.agrid{flex:1;min-height:0;padding:3px;display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5em,1fr));gap:.6em;align-content:start}
.agrid.f1 .gc.t2{display:none}
.agrid.f2 .gc.t1{display:none}
.gc{display:flex;flex-direction:column;align-items:stretch;gap:.15em;padding:.55em .6em;border-radius:1em;background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.1);text-align:left}
.gc.t2{border-color:rgba(251,191,36,.55);background:linear-gradient(160deg,rgba(251,191,36,.15),rgba(255,255,255,.03))}
.gc.on{box-shadow:0 0 0 2px #7dd3fc}
.gc.t2.on{box-shadow:0 0 0 2px #fbbf24}
.gc img.gun{height:3.4em;width:100%;object-fit:contain;margin-bottom:.2em}
.gc b{font-size:.9em}
.gc .cl{font-size:.68em;color:#9fb0d0}
.bars{display:grid;grid-template-columns:1fr 1fr;gap:.2em .6em;margin:.3em 0}
.bars div{display:flex;align-items:center;gap:.3em}
.bars i{font-style:normal;font-size:.55em;color:#8ea0c0;width:2.4em;font-weight:800}
.bars u{flex:1;height:.35em;background:rgba(255,255,255,.1);border-radius:.2em;overflow:hidden;text-decoration:none;display:block}
.bars s{display:block;height:100%;background:linear-gradient(90deg,#38bdf8,#818cf8);border-radius:.2em;text-decoration:none}
.gc.t2 .bars s{background:linear-gradient(90deg,#fbbf24,#f97316)}
.rl{font-style:normal;font-size:.66em;font-weight:800;color:#7dd3fc}
.gc.t2 .rl{color:#fbbf24}
.rl.eq{color:#4ade80!important}
/* lobby */
.lobby{width:min(94%,40em)}
.lbrow{display:flex;gap:1.2em;align-items:stretch}
.lbl{flex:1;display:flex;flex-direction:column;gap:.55em}
.lbr{flex:1;background:rgba(255,255,255,.05);border-radius:1em;padding:.7em .9em}
.lbr h3{margin:0 0 .4em;font-size:.85em;color:#9fb0d0;font-weight:800}
.tr{display:flex;align-items:center;gap:.6em;padding:.28em 0;border-top:1px solid rgba(255,255,255,.07);font-size:.85em}
.tr i{width:1.4em;font-style:normal;color:#fbbf24;font-weight:800}
.tr b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tr span{font-weight:800;color:#7dd3fc}
.code{display:flex;gap:.5em;justify-content:center;margin:.6em 0}
.rmrow{display:flex;gap:1.2em;align-items:flex-start}
.rml{flex:0 0 42%}
.rmr{flex:1;min-width:0}
.rmr .mrow>span{width:5.5em}
.cs{width:2.4em;height:3em;border-radius:.7em;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;font-size:1.5em;font-weight:900}
.kp{display:grid;grid-template-columns:repeat(11,1fr);gap:.3em;margin:.5em 0}
.kp button{height:2.3em;border-radius:.6em;background:rgba(255,255,255,.09);font-weight:800}
.kp button:active{background:#5b6cff}
.kp .wide{background:rgba(248,113,113,.2)}
.slots{display:flex;gap:.6em;margin:.5em 0}
.slot{flex:1;padding:.6em .8em;border-radius:.9em;background:rgba(255,255,255,.05);border:1px dashed rgba(255,255,255,.2);text-align:center}
.slot.on{border-style:solid;border-color:#4ade80;background:rgba(74,222,128,.08)}
.slot b{display:block}
.slot span{font-size:.75em;color:#9fb0d0}
.btn.sm{height:2.2em;padding:0 .95em;font-size:.8em;border-radius:1.1em}
.btn.sent{background:rgba(74,222,128,.16);border-color:rgba(74,222,128,.45);color:#86efac}
.tobar{display:flex;align-items:center;justify-content:space-between;gap:.7em;padding:.5em .8em;border-radius:.9em;background:rgba(91,108,255,.16);border:1px solid rgba(125,211,252,.32);margin-bottom:.6em;font-size:.88em}
.invpanel{width:min(96%,42em);height:min(95%,25em);display:flex;flex-direction:column;overflow:hidden}
.invm{display:flex;flex-direction:column;height:100%;min-height:0;gap:.55em}
.invh{display:flex;align-items:center;justify-content:space-between;gap:.8em}
.invh h1{margin:0;font-size:1.35em;font-weight:900}
.invh p{margin:.1em 0 0;font-size:.78em;color:#9fb0d0}
.invq{width:100%;height:2.5em;padding:0 .95em;border-radius:1.25em;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);outline:none;font-size:.88em}
.invq:focus{border-color:#7dd3fc}
.invlist{flex:1;min-height:0;display:flex;flex-direction:column;gap:.4em;padding-right:2px}
.invr{display:flex;align-items:center;gap:.65em;padding:.45em .65em;border-radius:.9em;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
.iav{position:relative;width:2.35em;height:2.35em;border-radius:50%;background:linear-gradient(135deg,#4f6bff,#8b5cf6);display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden;font-weight:900}
.iav img{width:100%;height:100%;object-fit:cover;display:block}
.iav i{font-style:normal}
.iav.on{box-shadow:0 0 0 2px #4ade80}
.inm{flex:1;min-width:0}
.inm b{display:block;font-size:.9em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.inm span{display:flex;align-items:center;gap:.4em;font-size:.74em;color:#9fb0d0}
.ibdg{font-style:normal;padding:.1em .45em;border-radius:.6em;background:rgba(255,255,255,.08);font-size:.86em;font-weight:700}
.ibdg.on{background:rgba(74,222,128,.16);color:#86efac}
.ibdg.mil{background:rgba(251,191,36,.2);color:#fde68a}
`;
function MilMapSvg() {
    const NS = 'http:' + '//www.w3.org/2000/svg';
    const wrap = (defs, body) => '<svg xmlns="' + NS + '" viewBox="0 0 1600 900" width="1600" height="900" preserveAspectRatio="xMidYMid slice"><defs>' + defs + '</defs>' + body + '</svg>';
    const canyon = () => wrap(
        '<linearGradient id="cSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f86e0"/><stop offset=".48" stop-color="#6fc5ff"/><stop offset=".78" stop-color="#d8f0ff"/><stop offset="1" stop-color="#f7dfc0"/></linearGradient>'
        + '<radialGradient id="cSun" cx=".52" cy=".16" r=".36"><stop offset="0" stop-color="#fffef0" stop-opacity="1"/><stop offset=".28" stop-color="#ffe7a8" stop-opacity=".68"/><stop offset=".65" stop-color="#ffd28a" stop-opacity=".18"/><stop offset="1" stop-color="#ffd28a" stop-opacity="0"/></radialGradient>'
        + '<linearGradient id="cFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8a9c4"/><stop offset="1" stop-color="#e5b99e"/></linearGradient>'
        + '<linearGradient id="cMesa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d27a58"/><stop offset=".55" stop-color="#a85641"/><stop offset="1" stop-color="#7c3e32"/></linearGradient>'
        + '<linearGradient id="cRockL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0925d"/><stop offset=".55" stop-color="#b55d38"/><stop offset="1" stop-color="#773923"/></linearGradient>'
        + '<linearGradient id="cRockR" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dc8b57"/><stop offset=".55" stop-color="#a95232"/><stop offset="1" stop-color="#6e3320"/></linearGradient>'
        + '<linearGradient id="cFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eab676"/><stop offset=".6" stop-color="#c97e47"/><stop offset="1" stop-color="#8b4d2b"/></linearGradient>'
        + '<linearGradient id="cHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6c4" stop-opacity="0"/><stop offset="1" stop-color="#f7dfc0" stop-opacity=".55"/></linearGradient>',
        '<rect width="1600" height="900" fill="url(#cSky)"/>'
        + '<rect width="1600" height="900" fill="url(#cSun)"/>'
        + '<circle cx="832" cy="144" r="56" fill="#fffce8"/>'
        + '<g fill="#ffffff" opacity=".68"><path d="M90 190c42-4 72-36 122-24 22-32 82-32 104-2 36-6 64 12 72 34z"/><path d="M1110 155c38-6 68-30 116-20 26-28 88-26 112 2 34-4 58 14 68 32z"/><path d="M460 250c28-2 52-20 88-14 18-18 58-16 74 2 24-2 42 10 48 22z" opacity=".65"/><path d="M980 285c24-2 44-16 72-10 14-14 44-14 58 2 20-2 34 8 40 18z" opacity=".55"/></g>'
        + '<path d="M0 540L130 490L240 490L310 430L490 430L560 475L690 475L730 510L860 510L900 455L1080 455L1140 495L1290 495L1350 440L1510 440L1600 500V900H0Z" fill="url(#cFar)"/>'
        + '<path d="M140 660L210 355L255 340L520 340L565 365L630 520L710 660Z" fill="url(#cMesa)" opacity=".88"/>'
        + '<path d="M930 660L990 385L1030 370L1295 370L1345 405L1425 660Z" fill="url(#cMesa)" opacity=".88"/>'
        + '<path d="M255 340H520L532 356H246Z" fill="#f0b082" opacity=".45"/>'
        + '<path d="M1030 370H1295L1308 386H1020Z" fill="#f0b082" opacity=".45"/>'
        + '<path d="M180 650Q250 455 390 440Q530 455 585 650H495Q460 520 390 512Q320 520 278 650Z" fill="#a85641"/>'
        + '<path d="M1010 650Q1075 470 1205 458Q1335 470 1395 650H1310Q1278 532 1205 524Q1135 532 1096 650Z" fill="#9c4e3b"/>'
        + '<rect y="470" width="1600" height="220" fill="url(#cHaze)"/>'
        + '<path d="M0 645Q260 595 520 640T1060 630T1600 645V900H0Z" fill="url(#cFloor)"/>'
        + '<path d="M0 690Q340 650 680 695T1360 680L1600 690V900H0Z" fill="#b96d3c" opacity=".62"/>'
        + '<g fill="#3f3327"><path d="M170 432h14v-68a7 7 0 0 0-14 0zm-22-36h24v8h-24a6 6 0 0 1 0-8zm2 0h8v-28a4 4 0 0 0-8 0zm34 10h20v8h-20zm12 0h8v-24a4 4 0 0 0-8 0z"/><path d="M1410 422h14v-76a7 7 0 0 0-14 0zm-22-38h24v8h-24a6 6 0 0 1 0-8zm2 0h8v-28a4 4 0 0 0-8 0zm34 12h20v8h-20zm12 0h8v-24a4 4 0 0 0-8 0z"/><path d="M620 662h10v-44a5 5 0 0 0-10 0zm-14-22h16v6h-16zm2 0h6v-16a3 3 0 0 0-6 0zm22 6h14v6h-14zm8 0h6v-14a3 3 0 0 0-6 0z"/><path d="M950 656h9v-38a4.5 4.5 0 0 0-9 0zm-12-18h14v5h-14zm2 0h5v-14a2.5 2.5 0 0 0-5 0z"/></g>'
        + '<path d="M0 290L135 320L190 420L270 445L320 565L425 680L460 760H0Z" fill="url(#cRockL)"/>'
        + '<path d="M0 405L155 435L210 545L310 595L365 735H0Z" fill="#773923" opacity=".48"/>'
        + '<path d="M1600 285L1460 325L1405 425L1325 455L1275 570L1175 685L1140 760H1600Z" fill="url(#cRockR)"/>'
        + '<path d="M1600 415L1450 445L1390 555L1290 605L1230 740H1600Z" fill="#6e3320" opacity=".48"/>'
        + '<g fill="#f5c08c" opacity=".25"><rect x="0" y="360" width="145" height="6"/><rect x="0" y="490" width="240" height="7"/><rect x="0" y="615" width="335" height="8"/><rect x="1455" y="365" width="145" height="6"/><rect x="1360" y="495" width="240" height="7"/><rect x="1265" y="620" width="335" height="8"/></g>'
        + '<path d="M0 785L180 778L340 792L590 780L820 790L1060 776L1340 788L1600 778V900H0Z" fill="#9a552f"/>'
        + '<path d="M0 806L260 800L510 816L760 804L1040 814L1300 800L1600 810V900H0Z" fill="#723c22" opacity=".75"/>'
        + '<g fill="#3e6e42"><ellipse cx="290" cy="766" rx="22" ry="9"/><ellipse cx="1310" cy="768" rx="24" ry="10"/><ellipse cx="520" cy="780" rx="16" ry="7"/><ellipse cx="1080" cy="778" rx="18" ry="8"/></g>'
    );
    const bunker = () => wrap(
        '<linearGradient id="bWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b111e"/><stop offset=".45" stop-color="#18253d"/><stop offset="1" stop-color="#22324f"/></linearGradient>'
        + '<linearGradient id="bBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8e4ff" stop-opacity=".34"/><stop offset=".55" stop-color="#6ec2f5" stop-opacity=".09"/><stop offset="1" stop-color="#6ec2f5" stop-opacity="0"/></linearGradient>'
        + '<linearGradient id="bFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2638"/><stop offset="1" stop-color="#0c1220"/></linearGradient>'
        + '<pattern id="bHaz" width="28" height="16" patternUnits="userSpaceOnUse"><rect width="28" height="16" fill="#161b26"/><polygon points="0,16 12,0 24,0 12,16" fill="#d99714"/></pattern>',
        '<rect width="1600" height="900" fill="url(#bWall)"/>'
        + '<g fill="#0f1728" opacity=".88"><rect x="60" y="90" width="260" height="630"/><rect x="400" y="90" width="260" height="630"/><rect x="740" y="90" width="260" height="630"/><rect x="1080" y="90" width="260" height="630"/><rect x="1420" y="90" width="180" height="630"/></g>'
        + '<g stroke="#2c3e5e" stroke-width="5" fill="none"><rect x="60" y="90" width="260" height="630"/><rect x="400" y="90" width="260" height="630"/><rect x="740" y="90" width="260" height="630"/><rect x="1080" y="90" width="260" height="630"/></g>'
        + '<g fill="#0a101d"><rect x="96" y="185" width="188" height="10"/><rect x="96" y="210" width="188" height="10"/><rect x="96" y="235" width="188" height="10"/><rect x="436" y="185" width="188" height="10"/><rect x="436" y="210" width="188" height="10"/><rect x="436" y="235" width="188" height="10"/><rect x="776" y="185" width="188" height="10"/><rect x="776" y="210" width="188" height="10"/><rect x="776" y="235" width="188" height="10"/><rect x="1116" y="185" width="188" height="10"/><rect x="1116" y="210" width="188" height="10"/><rect x="1116" y="235" width="188" height="10"/></g>'
        + '<rect y="120" width="1600" height="18" fill="#2c3c57"/><rect y="144" width="1600" height="10" fill="#1e2a3f"/><rect y="698" width="1600" height="22" fill="#26344d"/>'
        + '<g fill="url(#bBeam)"><polygon points="160,26 220,26 390,740 0,740"/><polygon points="500,26 560,26 730,740 330,740"/><polygon points="840,26 900,26 1070,740 670,740"/><polygon points="1180,26 1240,26 1410,740 1010,740"/><polygon points="1480,26 1540,26 1600,380 1310,740"/></g>'
        + '<path d="M0 0H1600V44H0Z" fill="#0d1422"/>'
        + '<g fill="#d9f2ff"><rect x="150" y="22" width="80" height="9" rx="3"/><rect x="490" y="22" width="80" height="9" rx="3"/><rect x="830" y="22" width="80" height="9" rx="3"/><rect x="1170" y="22" width="80" height="9" rx="3"/><rect x="1470" y="22" width="80" height="9" rx="3"/></g>'
        + '<g><rect x="125" y="458" width="130" height="262" fill="#202e47" stroke="#475b7d" stroke-width="5"/><line x1="190" y1="458" x2="190" y2="720" stroke="#111a2b" stroke-width="6"/><rect x="164" y="432" width="52" height="12" rx="4" fill="#fbbf24"/>'
        + '<rect x="805" y="458" width="130" height="262" fill="#202e47" stroke="#475b7d" stroke-width="5"/><line x1="870" y1="458" x2="870" y2="720" stroke="#111a2b" stroke-width="6"/><rect x="844" y="432" width="52" height="12" rx="4" fill="#fbbf24"/>'
        + '<rect x="1145" y="458" width="130" height="262" fill="#202e47" stroke="#475b7d" stroke-width="5"/><line x1="1210" y1="458" x2="1210" y2="720" stroke="#111a2b" stroke-width="6"/><rect x="1184" y="432" width="52" height="12" rx="4" fill="#f97316"/></g>'
        + '<g fill="#25344f"><path d="M0 0H42V720H0Z"/><path d="M336 0H378V720H336Z"/><path d="M676 0H718V720H676Z"/><path d="M1016 0H1058V720H1016Z"/><path d="M1356 0H1398V720H1356Z"/></g>'
        + '<g stroke="#3d5278" stroke-width="3" opacity=".7"><path d="M342 0L372 45L342 90L372 135L342 180L372 225L342 270"/><path d="M682 0L712 45L682 90L712 135L682 180L712 225L682 270"/><path d="M1022 0L1052 45L1022 90L1052 135L1022 180L1052 225L1022 270"/><path d="M1362 0L1392 45L1362 90L1392 135L1362 180L1392 225L1362 270"/></g>'
        + '<rect y="720" width="1600" height="18" fill="url(#bHaz)"/>'
        + '<rect y="738" width="1600" height="162" fill="url(#bFloor)"/>'
        + '<g fill="#384966" opacity=".45"><rect x="120" y="790" width="160" height="6"/><rect x="520" y="810" width="180" height="6"/><rect x="940" y="788" width="170" height="6"/><rect x="1300" y="815" width="180" height="6"/></g>'
    );
    const skyline = () => wrap(
        '<linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c264e"/><stop offset=".3" stop-color="#9e4359"/><stop offset=".62" stop-color="#f2844e"/><stop offset="1" stop-color="#ffe09e"/></linearGradient>'
        + '<radialGradient id="sSun" cx=".62" cy=".58" r=".34"><stop offset="0" stop-color="#fffce0" stop-opacity="1"/><stop offset=".36" stop-color="#ffcf7a" stop-opacity=".75"/><stop offset="1" stop-color="#ff8c42" stop-opacity="0"/></radialGradient>'
        + '<linearGradient id="sWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb870"/><stop offset="1" stop-color="#5a344c"/></linearGradient>'
        + '<linearGradient id="sMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c3148"/><stop offset="1" stop-color="#221526"/></linearGradient>',
        '<rect width="1600" height="900" fill="url(#sSky)"/>'
        + '<rect width="1600" height="900" fill="url(#sSun)"/>'
        + '<circle cx="992" cy="522" r="118" fill="#fff7c9"/>'
        + '<g fill="#ffcf9e" opacity=".36"><path d="M40 245c90-18 190-64 310-32 70-42 175-30 235 6 70-12 135 10 175 28z"/><path d="M980 230c85-16 175-52 285-26 65-34 155-24 215 10 55-8 95 6 120 20z"/><path d="M220 355c65-10 135-32 215-16 48-24 125-18 168 6z" opacity=".7"/></g>'
        + '<path d="M0 640Q210 555 430 610Q640 530 920 600Q1180 545 1410 595L1600 570V900H0Z" fill="#d97b62" opacity=".45"/>'
        + '<g fill="#8c445c" opacity=".82">'
        + '<rect x="20" y="420" width="76" height="480"/><rect x="108" y="340" width="66" height="560"/><rect x="140" y="290" width="4" height="55"/><rect x="184" y="460" width="84" height="440"/>'
        + '<rect x="282" y="380" width="72" height="520"/><rect x="366" y="305" width="90" height="595"/><rect x="408" y="245" width="6" height="65"/><rect x="470" y="430" width="78" height="470"/>'
        + '<rect x="562" y="365" width="64" height="535"/><rect x="640" y="410" width="88" height="490"/><rect x="742" y="330" width="72" height="570"/><rect x="776" y="275" width="4" height="55"/>'
        + '<rect x="830" y="445" width="86" height="455"/><rect x="930" y="390" width="62" height="510"/><rect x="1430" y="395" width="74" height="505"/><rect x="1518" y="330" width="82" height="570"/>'
        + '</g>'
        + '<rect y="640" width="1600" height="260" fill="url(#sWater)"/>'
        + '<g stroke="#4a283c" fill="none"><rect x="1115" y="465" width="14" height="190" fill="#4a283c"/><rect x="1315" y="465" width="14" height="190" fill="#4a283c"/><path d="M970 618Q1050 530 1122 470Q1222 570 1322 470Q1395 540 1470 618" stroke-width="5"/><path d="M970 618H1470" stroke-width="9"/><path d="M1122 470L1045 618M1122 470L1085 618M1122 470L1165 618M1122 470L1215 618M1322 470L1275 618M1322 470L1230 618M1322 470L1365 618M1322 470L1405 618" stroke-width="1.8" opacity=".75"/></g>'
        + '<g fill="#ffe6a3" opacity=".62"><rect x="920" y="655" width="150" height="5" rx="2"/><rect x="950" y="672" width="110" height="4" rx="2"/><rect x="975" y="688" width="80" height="3" rx="2"/><rect x="995" y="704" width="60" height="3" rx="2"/></g>'
        + '<g fill="url(#sMid)">'
        + '<rect x="0" y="545" width="112" height="355"/><rect x="134" y="468" width="98" height="432"/><rect x="250" y="575" width="124" height="325"/><rect x="394" y="495" width="116" height="405"/>'
        + '<rect x="536" y="560" width="96" height="340"/><rect x="652" y="485" width="122" height="415"/><rect x="798" y="592" width="136" height="308"/><rect x="1290" y="565" width="112" height="335"/><rect x="1420" y="495" width="180" height="405"/>'
        + '</g>'
        + '<g fill="#ffcf7d" opacity=".72">'
        + '<rect x="22" y="572" width="12" height="9"/><rect x="48" y="572" width="12" height="9"/><rect x="74" y="598" width="12" height="9"/><rect x="22" y="624" width="12" height="9"/>'
        + '<rect x="154" y="495" width="12" height="9"/><rect x="180" y="495" width="12" height="9"/><rect x="206" y="520" width="12" height="9"/><rect x="154" y="546" width="12" height="9"/><rect x="180" y="572" width="12" height="9"/>'
        + '<rect x="414" y="520" width="12" height="9"/><rect x="440" y="546" width="12" height="9"/><rect x="466" y="520" width="12" height="9"/><rect x="414" y="598" width="12" height="9"/>'
        + '<rect x="676" y="510" width="14" height="9"/><rect x="706" y="536" width="14" height="9"/><rect x="736" y="510" width="14" height="9"/><rect x="676" y="562" width="14" height="9"/><rect x="706" y="588" width="14" height="9"/>'
        + '<rect x="1446" y="520" width="14" height="9"/><rect x="1478" y="546" width="14" height="9"/><rect x="1510" y="520" width="14" height="9"/><rect x="1542" y="546" width="14" height="9"/><rect x="1446" y="598" width="14" height="9"/>'
        + '</g>'
        + '<g stroke="#361c2e" stroke-width="2.5" fill="none"><path d="M490 310q10-10 20 0q10-10 20 0"/><path d="M538 294q8-8 16 0q8-8 16 0"/><path d="M580 316q7-7 14 0q7-7 14 0"/></g>'
    );
    const rooftops = () => wrap(
        '<linearGradient id="rSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#09051a"/><stop offset=".45" stop-color="#241046"/><stop offset=".8" stop-color="#5d1f6b"/><stop offset="1" stop-color="#a8327e"/></linearGradient>'
        + '<radialGradient id="rMoon" cx=".72" cy=".19" r=".24"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".3" stop-color="#d8b4fe" stop-opacity=".38"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>'
        + '<linearGradient id="rBeamP" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f472b6" stop-opacity=".34"/><stop offset="1" stop-color="#f472b6" stop-opacity="0"/></linearGradient>'
        + '<linearGradient id="rBeamC" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#22d3ee" stop-opacity=".32"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient>',
        '<rect width="1600" height="900" fill="url(#rSky)"/>'
        + '<rect width="1600" height="900" fill="url(#rMoon)"/>'
        + '<circle cx="1152" cy="171" r="64" fill="#f5efff"/>'
        + '<g fill="#cbb5eb" opacity=".45"><circle cx="1132" cy="158" r="14"/><circle cx="1174" cy="186" r="10"/><circle cx="1158" cy="144" r="7"/></g>'
        + '<g fill="#fff"><circle cx="120" cy="90" r="2"/><circle cx="260" cy="145" r="1.6"/><circle cx="410" cy="65" r="2.2"/><circle cx="580" cy="128" r="1.5"/><circle cx="720" cy="84" r="2"/><circle cx="890" cy="112" r="1.8"/><circle cx="1310" cy="96" r="2.2"/><circle cx="1440" cy="150" r="1.6"/><circle cx="1510" cy="70" r="2"/><circle cx="340" cy="210" r="1.4"/><circle cx="640" cy="220" r="1.5"/><circle cx="960" cy="200" r="1.8"/></g>'
        + '<polygon points="280,900 470,0 640,0 370,900" fill="url(#rBeamC)"/>'
        + '<polygon points="1040,900 840,0 670,0 950,900" fill="url(#rBeamP)"/>'
        + '<polygon points="1320,900 1510,0 1600,0 1420,900" fill="url(#rBeamC)" opacity=".75"/>'
        + '<g fill="#221242">'
        + '<rect x="0" y="390" width="94" height="510"/><rect x="110" y="310" width="84" height="590"/><rect x="208" y="425" width="76" height="475"/><rect x="302" y="290" width="96" height="610"/>'
        + '<rect x="418" y="385" width="88" height="515"/><rect x="526" y="330" width="104" height="570"/><rect x="652" y="420" width="82" height="480"/><rect x="752" y="355" width="96" height="545"/>'
        + '<rect x="866" y="410" width="90" height="490"/><rect x="974" y="310" width="110" height="590"/><rect x="1104" y="395" width="82" height="505"/><rect x="1206" y="295" width="98" height="605"/>'
        + '<rect x="1322" y="380" width="102" height="520"/><rect x="1442" y="320" width="158" height="580"/>'
        + '</g>'
        + '<g fill="#120b28">'
        + '<rect x="0" y="510" width="220" height="390"/><rect x="260" y="455" width="200" height="445"/><rect x="520" y="530" width="230" height="370"/>'
        + '<rect x="810" y="475" width="210" height="425"/><rect x="1080" y="520" width="220" height="380"/><rect x="1350" y="450" width="250" height="450"/>'
        + '</g>'
        + '<g fill="#f472b6"><rect x="0" y="510" width="220" height="4"/><rect x="520" y="530" width="230" height="4"/><rect x="1080" y="520" width="220" height="4"/></g>'
        + '<g fill="#22d3ee"><rect x="260" y="455" width="200" height="4"/><rect x="810" y="475" width="210" height="4"/><rect x="1350" y="450" width="250" height="4"/></g>'
        + '<g stroke="#3d2f6b" stroke-width="4" fill="none"><line x1="330" y1="455" x2="330" y2="380"/><line x1="885" y1="475" x2="885" y2="395"/><line x1="1435" y1="450" x2="1435" y2="365"/></g>'
        + '<g fill="#fb7185"><circle cx="330" cy="380" r="5"/><circle cx="885" cy="395" r="5"/><circle cx="1435" cy="365" r="5"/></g>'
        + '<g><rect x="28" y="542" width="16" height="10" fill="#22d3ee"/><rect x="58" y="542" width="16" height="10" fill="#f472b6"/><rect x="118" y="572" width="16" height="10" fill="#fde047"/><rect x="152" y="572" width="16" height="10" fill="#22d3ee"/>'
        + '<rect x="292" y="485" width="16" height="10" fill="#f472b6"/><rect x="328" y="515" width="16" height="10" fill="#22d3ee"/><rect x="364" y="485" width="16" height="10" fill="#fde047"/><rect x="400" y="545" width="16" height="10" fill="#22d3ee"/>'
        + '<rect x="556" y="560" width="76" height="22" rx="4" fill="#f472b6" opacity=".88"/><rect x="564" y="566" width="44" height="10" rx="2" fill="#0d071e"/>'
        + '<rect x="845" y="505" width="16" height="10" fill="#22d3ee"/><rect x="880" y="535" width="16" height="10" fill="#f472b6"/><rect x="915" y="505" width="16" height="10" fill="#22d3ee"/>'
        + '<rect x="1116" y="555" width="84" height="22" rx="4" fill="#22d3ee" opacity=".88"/><rect x="1126" y="561" width="52" height="10" rx="2" fill="#0d071e"/>'
        + '<rect x="1390" y="482" width="18" height="11" fill="#f472b6"/><rect x="1426" y="512" width="18" height="11" fill="#fde047"/><rect x="1462" y="482" width="18" height="11" fill="#22d3ee"/><rect x="1498" y="542" width="18" height="11" fill="#f472b6"/></g>'
    );
    const temple = () => wrap(
        '<linearGradient id="tSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3aa088"/><stop offset=".48" stop-color="#86d8b3"/><stop offset=".82" stop-color="#daf4c7"/><stop offset="1" stop-color="#f4f8d4"/></linearGradient>'
        + '<linearGradient id="tRay" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffee0" stop-opacity=".44"/><stop offset="1" stop-color="#fffee0" stop-opacity="0"/></linearGradient>'
        + '<linearGradient id="tMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f9d6" stop-opacity="0"/><stop offset="1" stop-color="#cfe9c8" stop-opacity=".75"/></linearGradient>'
        + '<linearGradient id="tCan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c7555"/><stop offset="1" stop-color="#174431"/></linearGradient>',
        '<rect width="1600" height="900" fill="url(#tSky)"/>'
        + '<circle cx="1060" cy="400" r="88" fill="#fffde2" opacity=".78"/>'
        + '<g fill="url(#tRay)"><polygon points="1220,0 1420,0 820,900 580,900"/><polygon points="1480,0 1600,0 1120,900 940,900"/><polygon points="990,0 1110,0 440,900 320,900" opacity=".6"/></g>'
        + '<path d="M0 540Q260 440 520 515T1080 485T1600 520V900H0Z" fill="#5da889" opacity=".6"/>'
        + '<g fill="#4f856e">'
        + '<rect x="195" y="455" width="320" height="45"/><rect x="225" y="410" width="260" height="45"/><rect x="258" y="365" width="194" height="45"/><rect x="292" y="322" width="126" height="45"/><rect x="322" y="280" width="66" height="44"/>'
        + '<rect x="655" y="515" width="240" height="38"/><rect x="680" y="478" width="190" height="38"/><rect x="708" y="442" width="134" height="38"/><rect x="738" y="408" width="74" height="36"/>'
        + '<rect x="1085" y="468" width="290" height="42"/><rect x="1115" y="426" width="230" height="42"/><rect x="1148" y="384" width="164" height="42"/><rect x="1182" y="344" width="96" height="42"/>'
        + '</g>'
        + '<g fill="#2e5948" opacity=".45"><rect x="334" y="280" width="42" height="220"/><rect x="760" y="408" width="30" height="145"/><rect x="1214" y="344" width="32" height="166"/></g>'
        + '<rect y="485" width="1600" height="240" fill="url(#tMist)"/>'
        + '<path d="M0 640Q140 535 280 615Q420 535 560 620Q740 555 900 625Q1080 545 1240 615Q1420 525 1600 610V900H0Z" fill="url(#tCan)"/>'
        + '<g fill="#5b5748">'
        + '<rect x="40" y="515" width="245" height="385"/><rect x="25" y="492" width="275" height="26"/><rect x="96" y="610" width="130" height="290" fill="#1b2922"/>'
        + '<rect x="1315" y="520" width="245" height="380"/><rect x="1300" y="496" width="275" height="26"/><rect x="1374" y="616" width="128" height="284" fill="#1b2922"/>'
        + '<rect x="455" y="620" width="34" height="280"/><rect x="445" y="608" width="54" height="16"/>'
        + '<rect x="1105" y="610" width="34" height="290"/><rect x="1095" y="598" width="54" height="16"/>'
        + '</g>'
        + '<g fill="#41944e"><rect x="22" y="486" width="282" height="14" rx="6"/><rect x="1296" y="490" width="282" height="14" rx="6"/><rect x="442" y="602" width="60" height="11" rx="4"/><rect x="1092" y="592" width="60" height="11" rx="4"/></g>'
        + '<g stroke="#2a6e3e" stroke-width="5" fill="none" stroke-linecap="round"><path d="M120 0Q160 150 110 290T155 490"/><path d="M1480 0Q1440 165 1495 310T1445 495"/><path d="M295 496Q315 585 292 675"/><path d="M1305 500Q1285 590 1308 680"/></g>'
        + '<path d="M0 805Q280 765 560 800T1120 792T1600 805V900H0Z" fill="#193d2d"/>'
    );
    const ALL = { canyon: canyon(), bunker: bunker(), skyline: skyline(), rooftops: rooftops(), temple: temple() };
    return {
        keys: () => Object.keys(ALL),
        get: (name) => ALL[String(name || '').toLowerCase()] || null,
        dataUrl: (name) => {
            const s = ALL[String(name || '').toLowerCase()];
            return s ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : null;
        },
    };
}
const MAP_SVG = MilMapSvg();
// the browser code never changes, so it is flattened once: indentation and full-line comments are stripped
let CODE_CACHE = null;
function embeddedCode() {
    if (CODE_CACHE)
        return CODE_CACHE;
    const raw = [MilData, MilEngine, MilArt, MilAudio, MilNet, MilMapSvg].map((f) => 'const ' + f.name + ' = ' + f.toString() + ';').join('\n') + '\n(' + client.toString() + ')';
    CODE_CACHE = raw.replace(/^[ \t]+/gm, '').replace(/^\/\/.*$/gm, '').replace(/\n{2,}/g, '\n');
    return CODE_CACHE;
}
function page(cfg, boot) {
    cfg = cfg || {};
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const bootJson = JSON.stringify(boot || {}).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#05070d">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Sky Militia · ${esc(cfg.appName || 'AudioTube')}</title>
<style>${CSS}</style>
</head>
<body>
<div id="stage"><canvas id="cv"></canvas><div id="ui"></div><div id="toast"></div></div>
<script>
${embeddedCode()}(${bootJson});
</script>
</body>
</html>`;
}
module.exports = init;
module.exports._test = { MilData, MilEngine, MilArt, MilAudio, MilNet, MilMapSvg, page, D, HUB, DB, finish, tickets, wsAttach };