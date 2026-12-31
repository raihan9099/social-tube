/*
 * emoji-png.js
 * Reads a colour-bitmap emoji font (CBDT/CBLC, e.g. WhatsAppEmoji.ttf) ON THE SERVER and hands out
 * every emoji as a small PNG. The phone never downloads the font: it only loads the few PNGs it shows.
 *
 *   const { openFont, clientCss, clientJs } = require('./emoji-png.js');
 *   const f = openFont(fs.readFileSync('WhatsAppEmoji.ttf'));   // throws if the font has no CBDT/CBLC
 *   f.png('1f600')            -> Buffer | null     (code = code points in hex joined by "-")
 */

function openFont(buf) {
  const u16 = (o) => buf.readUInt16BE(o);
  const u32 = (o) => buf.readUInt32BE(o);

  // ---- table directory (supports .ttc: first font) ----
  let base = 0;
  if (buf.toString('latin1', 0, 4) === 'ttcf') base = u32(12);
  const tables = {};
  const n = u16(base + 4);
  for (let i = 0; i < n; i++) {
    const r = base + 12 + i * 16;
    tables[buf.toString('latin1', r, r + 4)] = { off: u32(r + 8), len: u32(r + 12) };
  }
  if (!tables.cmap) throw new Error('font has no cmap table');
  if (!tables.CBLC || !tables.CBDT) throw new Error('font is not a CBDT/CBLC bitmap emoji font (tables: ' + Object.keys(tables).join(',') + ')');

  // ---- cmap (format 12) ----
  let groups = null;
  {
    const c = tables.cmap.off;
    const cnt = u16(c + 2);
    for (let i = 0; i < cnt; i++) {
      const off = c + u32(c + 4 + i * 8 + 4);
      if (u16(off) !== 12) continue;
      const ng = u32(off + 12);
      const g = [];
      for (let k = 0; k < ng; k++) { const p = off + 16 + k * 12; g.push([u32(p), u32(p + 4), u32(p + 8)]); }
      if (!groups || g.length > groups.length) groups = g;
    }
    if (!groups) throw new Error('font has no format 12 cmap');
  }
  const glyphOf = (cp) => {
    let lo = 0, hi = groups.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, g = groups[mid];
      if (cp < g[0]) hi = mid - 1; else if (cp > g[1]) lo = mid + 1; else return g[2] + cp - g[0];
    }
    return undefined;
  };

  // ---- GSUB ligatures (flags, ZWJ families, skin tones, keycaps ...) ----
  const lig = new Map(); // "g1,g2,g3" -> ligature glyph
  const maxLig = { n: 1 };
  if (tables.GSUB) {
    try {
      const gs = tables.GSUB.off;
      const ll = gs + u16(gs + 8);
      const lc = u16(ll);
      const coverage = (o) => {
        const out = [];
        if (u16(o) === 1) { const c = u16(o + 2); for (let i = 0; i < c; i++) out.push(u16(o + 4 + i * 2)); }
        else { const rc = u16(o + 2); for (let i = 0; i < rc; i++) { const p = o + 4 + i * 6, s = u16(p), e = u16(p + 2), si = u16(p + 4); for (let g = s; g <= e; g++) out[si + g - s] = g; } }
        return out;
      };
      const ligSubtable = (st) => {
        if (u16(st) !== 1) return;
        const cov = coverage(st + u16(st + 2));
        const sc = u16(st + 4);
        for (let i = 0; i < sc; i++) {
          const set = st + u16(st + 6 + i * 2);
          const first = cov[i];
          const lcnt = u16(set);
          for (let j = 0; j < lcnt; j++) {
            const l = set + u16(set + 2 + j * 2);
            const out = u16(l), cc = u16(l + 2);
            const key = [first];
            for (let k = 0; k < cc - 1; k++) key.push(u16(l + 4 + k * 2));
            lig.set(key.join(','), out);
            if (key.length > maxLig.n) maxLig.n = key.length;
          }
        }
      };
      for (let i = 0; i < lc; i++) {
        const lk = ll + u16(ll + 2 + i * 2);
        const type = u16(lk), sub = u16(lk + 4);
        for (let k = 0; k < sub; k++) {
          let st = lk + u16(lk + 6 + k * 2), t = type;
          if (t === 7) { t = u16(st + 2); st += u32(st + 4); }
          if (t === 4) ligSubtable(st);
        }
      }
    } catch (e) { /* ligatures are optional: simple emoji still work */ }
  }

  // ---- CBLC / CBDT : glyph id -> PNG ----
  const cblc = tables.CBLC.off, cbdt = tables.CBDT.off;
  const strikes = [];
  {
    const ns = u32(cblc + 4);
    for (let i = 0; i < ns; i++) {
      const p = cblc + 8 + i * 48;
      strikes.push({ arr: cblc + u32(p), count: u32(p + 8), ppem: buf[p + 44] });
    }
    strikes.sort((a, b) => b.ppem - a.ppem);
  }
  const PNG_SIG = [0x89, 0x50, 0x4e, 0x47];
  function pngAt(start, end) {
    for (let o = start; o < Math.min(end - 4, start + 24); o++) {
      if (buf[o] === PNG_SIG[0] && buf[o + 1] === PNG_SIG[1] && buf[o + 2] === PNG_SIG[2] && buf[o + 3] === PNG_SIG[3]) {
        const len = o >= start + 4 ? u32(o - 4) : end - o;
        const stop = len > 0 && o + len <= end + 4 ? o + len : end;
        return Buffer.from(buf.subarray(o, stop));
      }
    }
    return null;
  }
  function bitmap(gid) {
    for (const s of strikes) {
      for (let i = 0; i < s.count; i++) {
        const e = s.arr + i * 8;
        const first = u16(e), last = u16(e + 2);
        if (gid < first || gid > last) continue;
        const st = s.arr + u32(e + 4);
        const fmt = u16(st), imgOff = cbdt + u32(st + 4), idx = gid - first;
        let a, b;
        if (fmt === 1) { a = u32(st + 8 + idx * 4); b = u32(st + 8 + (idx + 1) * 4); }
        else if (fmt === 3) { a = u16(st + 8 + idx * 2); b = u16(st + 8 + (idx + 1) * 2); }
        else if (fmt === 2) { const sz = u32(st + 8); a = sz * idx; b = a + sz; }
        else if (fmt === 4) {
          const ng = u32(st + 8); let found = -1;
          for (let k = 0; k < ng; k++) if (u16(st + 12 + k * 4) === gid) { found = k; break; }
          if (found < 0) continue;
          a = u16(st + 12 + found * 4 + 2); b = u16(st + 12 + (found + 1) * 4 + 2);
        } else if (fmt === 5) {
          const sz = u32(st + 8), ng = u32(st + 20); let found = -1;
          for (let k = 0; k < ng; k++) if (u16(st + 24 + k * 2) === gid) { found = k; break; }
          if (found < 0) continue;
          a = sz * found; b = a + sz;
        } else continue;
        if (!(b > a)) continue;
        const png = pngAt(imgOff + a, imgOff + b);
        if (png) return png;
      }
    }
    return null;
  }

  function resolve(cps) {
    const cands = [cps, cps.filter((c) => c !== 0xfe0f)];
    for (const seq of cands) {
      if (!seq.length) continue;
      let gl = [];
      let bad = false;
      for (const cp of seq) {
        const g = glyphOf(cp);
        if (g === undefined) { if (cp === 0xfe0f || cp === 0x200d) { bad = bad || cp === 0x200d; continue; } bad = true; break; }
        gl.push(g);
      }
      if (bad || !gl.length) continue;
      // greedy longest ligature match
      const out = [];
      for (let i = 0; i < gl.length;) {
        let hit = null, len = 1;
        for (let L = Math.min(maxLig.n, gl.length - i); L >= 2; L--) {
          const g = lig.get(gl.slice(i, i + L).join(','));
          if (g !== undefined) { hit = g; len = L; break; }
        }
        out.push(hit !== null ? hit : gl[i]);
        i += len;
      }
      if (out.length !== 1) continue;
      const png = bitmap(out[0]);
      if (png) return png;
    }
    return null;
  }

  return {
    png(code) {
      const cps = String(code).split('-').map((h) => parseInt(h, 16));
      if (!cps.length || cps.some((c) => !Number.isFinite(c) || c > 0x10ffff)) return null;
      try { return resolve(cps); } catch (e) { return null; }
    },
  };
}

// ---------------- browser side ----------------
const clientCss = '.em{width:1.2em;height:1.2em;vertical-align:-.28em;display:inline-block;object-fit:contain;background:none;-webkit-user-drag:none}' +
  '.bub.big .em,.se .em,.eg .em,.rxbar .em,.sg .em{width:1em;height:1em;vertical-align:baseline}.likeb .em{width:1em;height:1em;vertical-align:middle}';

function clientJs(ver) {
  return '(' + function (V) {
    var RE = /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?)/gu;
    var SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|NOSCRIPT)$/;
    function code(s) { var a = []; for (var ch of s) a.push(ch.codePointAt(0).toString(16)); return a.join('-'); }
    function isEmoji(s) { return /[\uFE0F\u20E3]/.test(s) || Array.from(s).length > 1 || /\p{Emoji_Presentation}/u.test(s); }
    function bad() { var s = document.createElement('span'); s.className = 'emx'; s.textContent = this.alt; if (this.parentNode) this.parentNode.replaceChild(s, this); }
    function mk(ch) {
      var im = new Image();
      im.className = 'em'; im.alt = ch; im.draggable = false; im.decoding = 'async';
      im.onerror = bad;
      im.src = '/emoji/' + code(ch) + '.png?v=' + V;
      return im;
    }
    function conv(node) {
      var t = node.nodeValue, m, last = 0, changed = false, frag;
      RE.lastIndex = 0;
      while ((m = RE.exec(t))) {
        if (!isEmoji(m[0])) continue;
        if (!frag) frag = document.createDocumentFragment();
        if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
        frag.appendChild(mk(m[0]));
        last = m.index + m[0].length; changed = true;
      }
      if (!changed || !node.parentNode) return;
      if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
    function okParent(p) { return p && !SKIP.test(p.tagName) && p.className !== 'emx' && !p.isContentEditable; }
    function scan(root) {
      if (root.nodeType === 3) { if (okParent(root.parentNode)) conv(root); return; }
      if (root.nodeType !== 1 || SKIP.test(root.tagName)) return;
      var w = document.createTreeWalker(root, 4), n, list = [];
      while ((n = w.nextNode())) if (okParent(n.parentNode)) list.push(n);
      list.forEach(conv);
    }
    var mo = new MutationObserver(function (ms) {
      ms.forEach(function (r) {
        if (r.type === 'characterData') { if (r.target.parentNode) scan(r.target); }
        else r.addedNodes.forEach(scan);
      });
    });
    // used by the message box (contenteditable) in the messenger
    window.__emj = {
      has: function (t) { RE.lastIndex = 0; var m; while ((m = RE.exec(t))) if (isEmoji(m[0])) return true; return false; },
      split: function (t) {
        var out = [], last = 0, m; RE.lastIndex = 0;
        while ((m = RE.exec(t))) {
          if (!isEmoji(m[0])) continue;
          if (m.index > last) out.push({ t: t.slice(last, m.index) });
          out.push({ t: m[0], e: 1 }); last = m.index + m[0].length;
        }
        if (last < t.length || !out.length) out.push({ t: t.slice(last) });
        return out;
      },
      img: function (ch) { var im = mk(ch); im.contentEditable = 'false'; return im; }
    };
    function start() { scan(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }.toString() + ')(' + JSON.stringify(String(ver)) + ');';
}

module.exports = { openFont, clientCss, clientJs };