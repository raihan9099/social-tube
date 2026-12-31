/* SocialTube Messenger — Smart Inbox Features (Search, Pinned, Disappearing, Voice Speed/Transcript, Group Polls) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ATSmartInbox = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const DISAPPEAR_OPTIONS = [
    { ms: 0, label: 'Off' },
    { ms: 86400000, label: '24 hours' },
    { ms: 604800000, label: '7 days' },
  ];
  const VOICE_SPEEDS = [1, 1.25, 1.5, 2];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function isExpired(msg, now) {
    if (!msg || !msg.expiresAt) return false;
    return Number(msg.expiresAt) <= (now == null ? Date.now() : now);
  }

  function filterActiveMessages(messages, now) {
    const t = now == null ? Date.now() : now;
    if (!Array.isArray(messages)) return [];
    return messages.filter((m) => !isExpired(m, t));
  }

  function formatRemaining(expiresAt, now) {
    const diff = Number(expiresAt) - (now == null ? Date.now() : now);
    if (!Number.isFinite(diff) || diff <= 0) return 'Expired';
    const mins = Math.ceil(diff / 60000);
    if (mins < 60) return mins + 'm left';
    const hrs = Math.ceil(diff / 3600000);
    if (hrs < 48) return hrs + 'h left';
    return Math.ceil(diff / 86400000) + 'd left';
  }

  function searchMessages(messages, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q || !Array.isArray(messages)) return [];
    const now = Date.now();
    const hits = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m || m.deleted || isExpired(m, now)) continue;
      const hay = [
        m.text || '',
        m.transcript || '',
        m.poll && m.poll.question ? m.poll.question : '',
        m.poll && Array.isArray(m.poll.options) ? m.poll.options.map((o) => o.text || '').join(' ') : '',
        m.videoName || '',
      ].join(' ').toLowerCase();
      if (hay.includes(q)) hits.push(m);
    }
    return hits;
  }

  function summarizePoll(poll, myUsername) {
    const opts = Array.isArray(poll && poll.options) ? poll.options : [];
    const voters = new Set();
    const counts = opts.map((o) => {
      const votes = Array.isArray(o.votes) ? o.votes : [];
      votes.forEach((u) => voters.add(u));
      return {
        id: String(o.id),
        text: String(o.text || ''),
        count: votes.length,
        picked: !!myUsername && votes.includes(myUsername),
      };
    });
    const totalVotes = counts.reduce((sum, x) => sum + x.count, 0);
    return {
      question: String((poll && poll.question) || ''),
      multi: !!(poll && poll.multi),
      totalVoters: voters.size,
      totalVotes,
      options: counts.map((x) => Object.assign({}, x, {
        pct: totalVotes > 0 ? Math.round((x.count / totalVotes) * 100) : 0,
      })),
    };
  }

  const POLL_SVG =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M5 20v-7m7 7V4m7 16v-11"/>' +
    '</svg>';
  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="20 6 9 17 4 12"/>' +
    '</svg>';

  function renderPollCard(msg, myUsername) {
    const s = summarizePoll(msg && msg.poll, myUsername);
    const rows = s.options.map((o) => (
      '<button type="button" class="at-poll-opt' + (o.picked ? ' picked' : '') + '" data-poll-msg="' + esc(msg.id) + '" data-poll-opt="' + esc(o.id) + '">' +
        '<span class="at-poll-fill" style="width:' + o.pct + '%"></span>' +
        '<span class="at-poll-lbl">' +
          (o.picked ? '<span class="at-poll-chk">' + CHECK_SVG + '</span>' : '<span class="at-poll-dot"></span>') +
          '<span>' + esc(o.text) + '</span>' +
        '</span>' +
        '<span class="at-poll-num">' + o.count + ' · ' + o.pct + '%</span>' +
      '</button>'
    )).join('');
    return (
      '<div class="at-poll-card" data-mid="' + esc(msg.id) + '">' +
        '<div class="at-poll-head">' +
          '<span class="at-poll-ico">' + POLL_SVG + '</span>' +
          '<div class="at-poll-q">' + esc(s.question) + '</div>' +
        '</div>' +
        '<div class="at-poll-meta">' +
          '<span class="at-poll-live"></span>' +
          '<span>' + s.totalVoters + ' voter' + (s.totalVoters === 1 ? '' : 's') + (s.multi ? ' · Multiple choice' : ' · Single choice') + '</span>' +
        '</div>' +
        '<div class="at-poll-opts">' + rows + '</div>' +
      '</div>'
    );
  }

  function renderPinnedBanner(pinnedIds, messages) {
    if (!Array.isArray(pinnedIds) || !pinnedIds.length || !Array.isArray(messages)) return '';
    const found = pinnedIds
      .map((id) => messages.find((m) => m && m.id === id && !m.deleted))
      .filter(Boolean);
    if (!found.length) return '';
    const top = found[found.length - 1];
    const preview = top.text
      ? top.text.slice(0, 72)
      : top.poll
        ? '📊 ' + top.poll.question
        : top.voice
          ? '🎤 Voice message'
          : top.image
            ? '📷 Photo'
            : top.video
              ? '🎬 Video'
              : 'Pinned message';
    return (
      '<div class="at-pin-bar" data-pin-jump="' + esc(top.id) + '">' +
        '<span class="at-pin-ico">📌</span>' +
        '<div class="at-pin-txt"><b>Pinned' + (found.length > 1 ? ' (' + found.length + ')' : '') + '</b><span>' + esc(preview) + '</span></div>' +
        '<button type="button" class="at-pin-unpin" data-pin-toggle="' + esc(top.id) + '" aria-label="Unpin">×</button>' +
      '</div>'
    );
  }

  function ensureStyles() {
    if (typeof document === 'undefined' || document.getElementById('at-smart-inbox-css')) return;
    const st = document.createElement('style');
    st.id = 'at-smart-inbox-css';
    st.textContent =
      '.at-pin-bar{display:flex;align-items:center;gap:8px;padding:7px 12px;background:rgba(0,132,255,.10);border-bottom:1px solid rgba(0,132,255,.22);cursor:pointer;font-size:12.5px;flex:0 0 auto;z-index:18}' +
      '.at-pin-ico{font-size:14px;flex:0 0 auto}' +
      '.at-pin-txt{flex:1 1 0%;min-width:0;display:flex;flex-direction:column;gap:1px}' +
      '.at-pin-txt b{font-size:11px;color:#0084ff;letter-spacing:.2px;text-transform:uppercase}' +
      '.at-pin-txt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.9}' +
      '.at-pin-unpin{width:32px;height:32px;border-radius:999px;border:0;background:transparent;color:inherit;font-size:18px;cursor:pointer;opacity:.7;display:grid;place-items:center}' +
      '.at-search-bar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid rgba(148,163,184,.25);background:var(--bg,#111);flex:0 0 auto;z-index:19}' +
      '.at-search-bar input{flex:1 1 0%;min-width:0;height:34px;border-radius:999px;border:1px solid rgba(148,163,184,.35);background:transparent;color:inherit;padding:0 12px;font-size:13px;outline:none}' +
      '.at-search-bar button{height:30px;min-width:30px;padding:0 8px;border-radius:8px;border:1px solid rgba(148,163,184,.3);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer}' +
      '.at-search-bar .cnt{font-size:11.5px;opacity:.75;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '.at-msg-hit{outline:2px solid #f59e0b!important;outline-offset:2px;border-radius:14px;transition:outline-color .2s}' +
      '@keyframes atPollGlow{0%,100%{box-shadow:0 -10px 26px -10px rgba(244,63,94,.42),0 12px 28px -8px rgba(239,68,68,.42),0 0 18px -6px rgba(255,255,255,.22),inset 0 1px 0 rgba(255,255,255,.28),inset 0 -1px 0 rgba(255,255,255,.18)}50%{box-shadow:0 -12px 30px -8px rgba(251,113,133,.54),0 14px 32px -6px rgba(220,38,38,.52),0 0 22px -4px rgba(255,255,255,.28),inset 0 1px 0 rgba(255,255,255,.36),inset 0 -1px 0 rgba(255,255,255,.24)}}' +
      '.at-poll-card{position:relative;overflow:hidden;isolation:isolate;min-width:236px;max-width:310px;padding:13px 14px 14px;border-radius:18px;border:1px solid rgba(255,255,255,.22);background:radial-gradient(125% 58% at 50% 0%,rgba(255,255,255,.22) 0%,rgba(255,255,255,.04) 52%,transparent 100%),radial-gradient(115% 54% at 50% 100%,rgba(248,250,252,.17) 0%,rgba(244,63,94,.11) 46%,transparent 100%),linear-gradient(162deg,#282c3c 0%,#121521 48%,#1d2130 100%);box-shadow:0 -10px 26px -10px rgba(244,63,94,.42),0 12px 28px -8px rgba(239,68,68,.42),0 0 18px -6px rgba(255,255,255,.22),inset 0 1px 0 rgba(255,255,255,.28),inset 0 -1px 0 rgba(255,255,255,.18);animation:atPollGlow 4.8s ease-in-out infinite;color:#f1f5f9}' +
      '.at-poll-card::before,.at-poll-card::after{content:"";position:absolute;left:14%;right:14%;height:2px;border-radius:999px;pointer-events:none;z-index:1}' +
      '.at-poll-card::before{top:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.78),rgba(255,92,108,.75),transparent);filter:blur(.3px)}' +
      '.at-poll-card::after{bottom:0;background:linear-gradient(90deg,transparent,rgba(255,77,90,.82),rgba(255,255,255,.68),transparent);filter:blur(.3px)}' +
      '.at-poll-head{position:relative;z-index:2;display:flex;align-items:flex-start;gap:8px;margin-bottom:4px}' +
      '.at-poll-ico{flex:0 0 auto;width:24px;height:24px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;color:#ff4d5a;background:rgba(239,68,68,.16);border:1px solid rgba(255,92,108,.38);box-shadow:0 0 10px -2px rgba(239,68,68,.45)}' +
      '.at-poll-q{flex:1 1 0%;min-width:0;font-weight:750;font-size:14px;line-height:1.34;color:#ff5c6c;text-shadow:0 1px 10px rgba(239,68,68,.28)}' +
      '.at-poll-meta{position:relative;z-index:2;display:flex;align-items:center;gap:6px;font-size:11px;color:rgba(226,232,240,.76);margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.11)}' +
      '.at-poll-live{width:6px;height:6px;border-radius:50%;background:#ff4d5a;box-shadow:0 0 8px rgba(255,77,90,.85);flex:0 0 auto}' +
      '.at-poll-opts{position:relative;z-index:2;display:flex;flex-direction:column;gap:7px}' +
      '.at-poll-opt{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:8px 10px;border-radius:11px;border:1px solid rgba(255,92,108,.36);background:rgba(255,255,255,.05);color:#ff727f;font-size:12.8px;font-weight:650;cursor:pointer;text-align:left;transition:transform .14s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease}' +
      '.at-poll-opt:hover{border-color:rgba(255,92,108,.72);background:rgba(255,77,90,.12)}' +
      '.at-poll-opt:active{transform:scale(.985)}' +
      '.at-poll-opt.picked{border-color:#ff4d5a;color:#ff8a95;background:rgba(239,68,68,.15);box-shadow:0 0 14px -4px rgba(255,77,90,.52),inset 0 1px 0 rgba(255,255,255,.18)}' +
      '.at-poll-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(239,68,68,.40) 0%,rgba(244,63,94,.22) 82%,rgba(255,255,255,.14) 100%);pointer-events:none;transition:width .28s cubic-bezier(.22,1,.36,1)}' +
      '.at-poll-lbl,.at-poll-num{position:relative;z-index:1}' +
      '.at-poll-lbl{display:inline-flex;align-items:center;gap:6px;min-width:0;line-height:1.25}' +
      '.at-poll-dot{width:6px;height:6px;border-radius:50%;border:1.5px solid rgba(255,114,127,.72);flex:0 0 auto}' +
      '.at-poll-chk{width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#ff4d5a;color:#fff;flex:0 0 auto;box-shadow:0 0 8px rgba(255,77,90,.65)}' +
      '.at-poll-num{font-size:11px;font-weight:700;color:#f1f5f9;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.15);border-radius:7px;padding:2px 7px;font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '@media(prefers-reduced-motion:reduce){.at-poll-card{animation:none!important}}' +
      '.at-exp-tag{display:inline-flex;align-items:center;gap:3px;font-size:10px;opacity:.68;margin-left:6px}' +
      '.at-tx-btn{margin-left:6px;padding:2px 7px;border-radius:999px;border:1px solid rgba(148,163,184,.35);background:transparent;color:inherit;font-size:10.5px;font-weight:600;cursor:pointer}' +
      '.at-tx-box{margin-top:4px;padding:5px 8px;border-radius:8px;font-size:11.5px;line-height:1.35;background:rgba(148,163,184,.14);max-width:260px}' +
      '@media(min-width:768px){' +
        '.at-pin-bar,.at-search-bar{padding-left:max(24px,calc((100% - 900px) / 2));padding-right:max(24px,calc((100% - 900px) / 2))}' +
        '.at-pin-bar{font-size:13.5px;padding-top:9px;padding-bottom:9px}' +
        '.at-search-bar input{height:38px;font-size:14.5px}' +
        '.at-poll-card{min-width:270px;max-width:370px;padding:15px 17px 16px}' +
        '.at-poll-q{font-size:15.5px}' +
        '.at-poll-opt{font-size:14px;padding:10px 12px}' +
        '.at-tx-box{max-width:340px;font-size:13px;padding:7px 10px}' +
      '}';
    (document.head || document.documentElement).appendChild(st);
  }

  function nextSpeed(cur) {
    const idx = VOICE_SPEEDS.indexOf(Number(cur) || 1);
    return VOICE_SPEEDS[(idx + 1) % VOICE_SPEEDS.length];
  }

  function transcribeVoiceLive(onText, onDone) {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      if (typeof onDone === 'function') onDone(new Error('Speech recognition is not supported in this browser'));
      return null;
    }
    const rec = new SR();
    rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript + ' ';
        else interim += res[0].transcript;
      }
      if (typeof onText === 'function') onText((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (typeof onDone === 'function') onDone(new Error((e && e.error) || 'Could not transcribe'));
    };
    rec.onend = () => {
      if (typeof onDone === 'function') onDone(null, finalText.trim());
    };
    try { rec.start(); } catch (err) { if (typeof onDone === 'function') onDone(err); }
    return rec;
  }

  function openSearchBar(chatEl, getMessagesFn, scrollToMsgFn) {
    ensureStyles();
    if (!chatEl) return;
    const old = chatEl.querySelector('.at-search-bar');
    if (old) { old.remove(); chatEl.querySelectorAll('.at-msg-hit').forEach((n) => n.classList.remove('at-msg-hit')); return; }
    const bar = document.createElement('div');
    bar.className = 'at-search-bar';
    bar.innerHTML =
      '<input type="search" placeholder="Search messages…" aria-label="Search messages in chat">' +
      '<span class="cnt">0/0</span>' +
      '<button type="button" data-dir="prev" aria-label="Previous match">▲</button>' +
      '<button type="button" data-dir="next" aria-label="Next match">▼</button>' +
      '<button type="button" data-dir="close" aria-label="Close search">✕</button>';
    const hdr = chatEl.querySelector('.bar.chb');
    if (hdr && hdr.nextSibling) hdr.parentNode.insertBefore(bar, hdr.nextSibling);
    else chatEl.prepend(bar);

    const inp = bar.querySelector('input');
    const cnt = bar.querySelector('.cnt');
    let hits = [];
    let idx = 0;

    const clearMarks = () => chatEl.querySelectorAll('.at-msg-hit').forEach((n) => n.classList.remove('at-msg-hit'));
    const findMsgNode = (mid) => {
      const want = String(mid || '');
      if (!want) return null;
      const list = chatEl.querySelectorAll('[data-mid]');
      for (let i = 0; i < list.length; i++) {
        if (list[i].getAttribute('data-mid') === want) return list[i];
      }
      return null;
    };
    const focusHit = () => {
      clearMarks();
      if (!hits.length) { cnt.textContent = '0/0'; return; }
      idx = ((idx % hits.length) + hits.length) % hits.length;
      cnt.textContent = (idx + 1) + '/' + hits.length;
      const target = hits[idx];
      if (typeof scrollToMsgFn === 'function') scrollToMsgFn(target.id);
      const node = findMsgNode(target.id);
      if (node) {
        node.classList.add('at-msg-hit');
        try { node.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
      }
    };
    const runSearch = () => {
      hits = searchMessages(getMessagesFn(), inp.value);
      idx = 0;
      focusHit();
    };
    inp.addEventListener('input', runSearch);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        clearMarks();
        bar.remove();
      } else if (e.key === 'Enter' && hits.length) {
        e.preventDefault();
        idx += e.shiftKey ? -1 : 1;
        focusHit();
      }
    });
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-dir]');
      if (!btn) return;
      const dir = btn.dataset.dir;
      if (dir === 'close') { clearMarks(); bar.remove(); }
      else if (dir === 'prev') { idx--; focusHit(); }
      else if (dir === 'next') { idx++; focusHit(); }
    });
    setTimeout(() => { try { inp.focus(); } catch (_) {} }, 20);
  }

  function openPollSheet(sheetFn, closeSheetFn, onSubmit) {
    ensureStyles();
    const html =
      '<h3>Create a Poll</h3>' +
      '<input class="f" id="atPollQ" maxlength="140" placeholder="Ask a question…">' +
      '<div id="atPollOpts" style="display:flex;flex-direction:column;gap:8px;margin-top:8px">' +
        '<input class="f at-po" maxlength="60" placeholder="Option 1">' +
        '<input class="f at-po" maxlength="60" placeholder="Option 2">' +
        '<input class="f at-po" maxlength="60" placeholder="Option 3 (optional)">' +
        '<input class="f at-po" maxlength="60" placeholder="Option 4 (optional)">' +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;margin:10px 4px;font-size:13px"><input type="checkbox" id="atPollMulti"> Allow multiple choices</label>' +
      '<div class="pacts"><button class="pill" data-x="cancel">Cancel</button><button class="pill pri" data-x="send">Send Poll</button></div>';
    const rootEl = sheetFn(html, '', {
      cancel: () => closeSheetFn(),
      send: () => {
        const q = String((rootEl.querySelector('#atPollQ') || {}).value || '').trim();
        const opts = Array.from(rootEl.querySelectorAll('.at-po'))
          .map((i) => String(i.value || '').trim())
          .filter(Boolean);
        const multi = !!(rootEl.querySelector('#atPollMulti') || {}).checked;
        if (!q || opts.length < 2) return;
        closeSheetFn();
        if (typeof onSubmit === 'function') onSubmit({ question: q, options: opts, multi });
      },
    });
  }

  function openDisappearSheet(sheetFn, closeSheetFn, currentMs, onPick) {
    const html =
      '<h3>Disappearing Messages</h3>' +
      '<p style="color:var(--mu);margin:0 4px 12px;font-size:13px">New messages in this chat automatically expire after the chosen time.</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' +
      DISAPPEAR_OPTIONS.map((o) => (
        '<button type="button" class="pill' + (Number(currentMs || 0) === o.ms ? ' pri' : '') + '" data-x="dpick" data-ms="' + o.ms + '">' + esc(o.label) + '</button>'
      )).join('') +
      '</div>';
    sheetFn(html, '', {
      dpick: (btn) => {
        const ms = Number(btn && btn.dataset ? btn.dataset.ms : 0) || 0;
        closeSheetFn();
        if (typeof onPick === 'function') onPick(ms);
      },
    });
  }

  return {
    DISAPPEAR_OPTIONS,
    VOICE_SPEEDS,
    isExpired,
    filterActiveMessages,
    formatRemaining,
    searchMessages,
    summarizePoll,
    renderPollCard,
    renderPinnedBanner,
    ensureStyles,
    nextSpeed,
    transcribeVoiceLive,
    openSearchBar,
    openPollSheet,
    openDisappearSheet,
  };
});