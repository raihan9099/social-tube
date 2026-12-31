'use strict';

/* AudioTube video resolver (YouTube 144p-4320p + Real-Time YouTube Shorts & Live + Social Video Resolver).
 *
 * YouTube:
 *   - 720p and below use muxed streams (single video+audio stream) where available.
 *   - Above 720p (1080p / 1440p 2K / 2160p 4K / 4320p 8K) uses video-only streams
 *     paired seamlessly with the /api/stream/:id audio endpoint (X-Needs-Audio: 1).
 *
 * Real-Time YouTube Shorts & Live Shorts:
 *   - Live-rotating real-time Shorts feed (/api/shorts/feed, /api/shorts/preload)
 *   - Category & live vertical stream filtering (live=1, cat=..., q=...)
 *   - Real-time search (/api/shorts/search) with hashtags, channels & direct URLs
 *   - Instant YouTube IFrame live-style streaming + /api/shorts/stream proxy & /api/shorts/download
 *   - Works seamlessly with YouTube Data API v3, yt-dlp, or live YouTube Shorts web parsing
 */
const { spawn } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

module.exports = function mountVideo(app, ctx) {
  const {
    requireAuth,
    ytdlp,
    cookie,
    settings,
    openMedia,
    openMediaFast,
    sendDirectFast,
    sendFfmpeg,
    safeName: ctxSafeName,
    attachment: ctxAttachment,
    fail,
    abortOnClose,
    redact,
    logActivity,
    ensurePotProvider,
    ID_RE,
    dispatcher,
    fetch: ctxFetch,
    ytApiGet,
    hasYtAuth,
    ytSearchVideos,
    ytGetVideoInfo,
    YTDLP_ENABLED,
    YTDLP_STREAM_ENABLED = false,
    ytdlpSearch: ctxYtdlpSearch,
    buildYtClientLinks: ctxBuildYtClientLinks,
  } = ctx;

  const ytdlpRunSearch = typeof ctxYtdlpSearch === 'function'
    ? ctxYtdlpSearch
    : (args) => {
        const useCookie = cookie && typeof cookie.available === 'function' && cookie.available(settings);
        return ytdlp(args, { cookies: Boolean(useCookie), lane: 'search' });
      };
  const ytClientLinks = typeof ctxBuildYtClientLinks === 'function'
    ? ctxBuildYtClientLinks
    : (id) => ({
        id: String(id || ''),
        mode: 'youtube-client-api',
        watchUrl: `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
        shortsUrl: `https://www.youtube.com/shorts/${id}`,
      });

  const fetchFn = ctxFetch || globalThis.fetch;

  // =========================================================================
  // Shared helpers
  // =========================================================================
  const HEIGHTS = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320];
  const DEFAULT_VIDEO_HEIGHT = 1080;
  const FALLBACK_VIDEO_HEIGHT = 720;
  const MUXED_MAX = 720;
  const MAX_CACHE = 300;
  const MAX_FAIL = 200;
  const MAX_FMT_CACHE = 250;
  const FIRST_PIECE = 512 * 1024;
  const PIECE = 2 * 1024 * 1024;
  const NEXT_PREFETCH_SEC = 10;
  const NEXT_PREFETCH_MAX_ITEMS = 12;
  const NEXT_PREFETCH_MAX_BYTES = 8 * 1024 * 1024;
  const NEXT_PREFETCH_TTL_MS = 5 * 60 * 1000;
  const PARALLEL = 4;

  const defaultSafeName = (s) =>
    String(s || 'video')
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'video';
  const safeName = ctxSafeName || defaultSafeName;

  const defaultAttachment = (name, ext) => {
    const clean = safeName(name);
    const ascii = clean.replace(/[^\x20-\x7e]/g, '_');
    return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(clean)}.${ext}`;
  };
  const attachment = ctxAttachment || defaultAttachment;

  function lruSet(map, key, val, max) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    while (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function cacheGetFresh(map, key, max, marginMs = 0) {
    const hit = map.get(key);
    if (!hit) return null;
    if (hit.exp <= Date.now() + marginMs) {
      map.delete(key);
      return null;
    }
    lruSet(map, key, hit, max);
    return hit;
  }

  function safeHttpsUrl(raw) {
    const s = String(raw || '').trim();
    if (!s || !s.startsWith('https://')) return '';
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password) return '';
      return u.toString();
    } catch (e) {
      return '';
    }
  }

  function clampHeight(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_VIDEO_HEIGHT;
    let best = HEIGHTS[0];
    for (const h of HEIGHTS) {
      if (h <= n) best = h;
    }
    return best;
  }

  function estimateTenSecBytes({ size = 0, duration = 0, height = DEFAULT_VIDEO_HEIGHT } = {}) {
    const s = Number(size) || 0;
    const d = Number(duration) || 0;
    const h = Number(height) || DEFAULT_VIDEO_HEIGHT;
    if (s > 0 && d > 0) {
      const est = Math.ceil((s / d) * NEXT_PREFETCH_SEC);
      return Math.max(256 * 1024, Math.min(NEXT_PREFETCH_MAX_BYTES, Math.min(s, est)));
    }
    if (h >= 1080) return 3500 * 1024;
    if (h >= 720) return 2000 * 1024;
    return 1200 * 1024;
  }

  const prefetchStore = new Map();
  const prefetchPending = new Map();
  function prunePrefetchStore(now = Date.now()) {
    for (const [k, v] of prefetchStore) {
      if (!v || v.expiresAt <= now) prefetchStore.delete(k);
    }
    while (prefetchStore.size >= NEXT_PREFETCH_MAX_ITEMS) {
      const oldest = prefetchStore.keys().next().value;
      if (oldest === undefined) break;
      prefetchStore.delete(oldest);
    }
  }
  function parseStartZeroRange(rangeHeader) {
    if (!rangeHeader) return { start: 0, end: null };
    const m = /^bytes=(\d+)-(\d*)$/i.exec(String(rangeHeader).trim());
    if (!m) return null;
    const start = Number(m[1]);
    if (start !== 0) return null;
    return { start: 0, end: m[2] ? Number(m[2]) : null };
  }

  // =========================================================================
  // YOUTUBE 144p - 4320p (2K / 4K / 8K) RESOLVER & STREAM PROXY
  // =========================================================================
  const cache = new Map();
  const failures = new Map();
  const fmtCache = new Map();
  const pending = new Map();
  const fmtPending = new Map();

  const STRATEGIES = [
    { name: 'cookies-default', cookies: true },
    { name: 'guest-default', cookies: false },
    { name: 'cookies-mweb', cookies: true, client: 'default,mweb' },
    { name: 'guest-mweb', cookies: false, client: 'mweb' },
  ];
  let preferred = null;

  function selector(h, preferMuxed = false) {
    const lo = Math.round(h * 0.85);
    const hi = Math.round(h * 1.15);
    if (preferMuxed || h <= MUXED_MAX) {
      // ALWAYS match the requested height range (lo..hi) before falling back to lower muxed heights (e.g. 360p itag 18).
      return [
        `best[height>=${lo}][height<=${hi}][ext=mp4][vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `best[height>=${lo}][height<=${hi}][vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `bv*[height>=${lo}][height<=${hi}][ext=mp4][protocol~='^https?$']`,
        `bv*[height>=${lo}][height<=${hi}][protocol~='^https?$']`,
        `best[height<=${h}][ext=mp4][vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `best[height<=${h}][vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `bv*[height<=${h}][ext=mp4][protocol~='^https?$']`,
        `bv*[height<=${h}][protocol~='^https?$']`,
        `best[ext=mp4][vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `best[vcodec!=none][acodec!=none][protocol~='^https?$']`,
        `best[protocol~='^https?$']`,
      ].join('/');
    }
    return [
      `bv*[height>=${lo}][height<=${hi}][ext=mp4][protocol~='^https?$']`,
      `bv*[height>=${lo}][height<=${hi}][protocol~='^https?$']`,
      `best[height>=${lo}][height<=${hi}][ext=mp4][vcodec!=none][acodec!=none][protocol~='^https?$']`,
      `best[height>=${lo}][height<=${hi}][protocol~='^https?$']`,
      `bv*[height<=${h}][ext=mp4][protocol~='^https?$']`,
      `bv*[height<=${h}][protocol~='^https?$']`,
      `best[height<=${h}][ext=mp4][protocol~='^https?$']`,
      `best[height<=${h}][protocol~='^https?$']`,
      `bv*[protocol~='^https?$']`,
      `best[protocol~='^https?$']`,
    ].join('/');
  }

  function hasAudioTrack(j) {
    return !!(j && j.acodec && j.acodec !== 'none');
  }

  async function resolveOnce(id, strategy, h, opts = {}) {
    const args = ['--no-warnings', '-f', selector(h, Boolean(opts.preferMuxed)), '--no-playlist', '-J'];
    if (strategy.client) {
      args.push('--extractor-args', 'youtube:player_client=' + strategy.client);
      if (ensurePotProvider) await ensurePotProvider();
    }
    args.push('--', 'https://www.youtube.com/watch?v=' + id);
    const { stdout } = await ytdlp(args, { cookies: strategy.cookies });
    const j = JSON.parse(stdout);
    if (!j.url) throw new Error('No video stream found');
    if (String(j.protocol || '').startsWith('m3u8')) throw new Error('Only HLS is available for this video');
    const upstream = j.http_headers || {};
    const headers = { 'Accept-Encoding': 'identity' };
    for (const k of ['User-Agent', 'Accept', 'Accept-Language']) if (upstream[k]) headers[k] = upstream[k];
    const match = /[?&]expire=(\d+)/.exec(j.url);
    const upstreamExpiry = match ? Number(match[1]) * 1000 - 60000 : Infinity;
    const ttl = Math.max(1, Number(settings.streamCacheMinutes) || 25) * 60000;
    const actualH = Number(j.height) || 0;
    const muxed = hasAudioTrack(j);
    return {
      strategy: strategy.name,
      title: j.title || '',
      url: j.url,
      headers,
      ext: j.ext || 'mp4',
      vcodec: j.vcodec || '',
      acodec: j.acodec || 'none',
      needsAudio: !muxed,
      formatId: j.format_id || '',
      height: actualH,
      requested: h,
      protocol: j.protocol || 'https',
      size: Number(j.filesize || j.filesize_approx) || 0,
      exp: Math.min(Date.now() + ttl, upstreamExpiry),
    };
  }

  async function resolve(id, h, opts = {}) {
    const preferMuxed = Boolean(opts && opts.preferMuxed);
    const key = id + ':' + h + (preferMuxed ? ':m' : '');
    const hit = cacheGetFresh(cache, key, MAX_CACHE, 15000);
    if (hit) return hit;
    const bad = cacheGetFresh(failures, key, MAX_FAIL, 0);
    if (bad) throw new Error(bad.message);
    if (pending.has(key)) return pending.get(key);

    const task = (async () => {
      const choices = STRATEGIES.filter((s) => !s.cookies || (cookie && cookie.available(settings)));
      choices.sort((a, b) => Number(b.name === preferred) - Number(a.name === preferred));
      let last;
      for (const strategy of choices) {
        const started = Date.now();
        try {
          const v = await resolveOnce(id, strategy, h, { preferMuxed });
          preferred = strategy.name;
          lruSet(cache, key, v, MAX_CACHE);
          console.log('[video]', id, h + 'p', strategy.name, v.height + 'p', v.needsAudio ? 'dual' : 'muxed', (Date.now() - started) + 'ms');
          return v;
        } catch (e) {
          last = e;
          console.warn('[video]', id, h + 'p', strategy.name, 'failed:', redact(e.message));
        }
      }
      const message = redact(last ? last.message : 'Unable to resolve video stream');
      lruSet(failures, key, { message, exp: Date.now() + 90000 }, MAX_FAIL);
      throw new Error(message);
    })().finally(() => pending.delete(key));

    pending.set(key, task);
    return task;
  }

  async function resolveFormats(id) {
    const hit = cacheGetFresh(fmtCache, id, MAX_FMT_CACHE, 0);
    if (hit) return hit.data;
    if (fmtPending.has(id)) return fmtPending.get(id);

    const task = (async () => {
      const choices = STRATEGIES.filter((s) => !s.cookies || (cookie && cookie.available(settings)));
      choices.sort((a, b) => Number(b.name === preferred) - Number(a.name === preferred));
      let last;
      for (const strategy of choices) {
        try {
          const args = ['--no-warnings', '--no-playlist', '-J'];
          if (strategy.client) {
            args.push('--extractor-args', 'youtube:player_client=' + strategy.client);
            if (ensurePotProvider) await ensurePotProvider();
          }
          args.push('--', 'https://www.youtube.com/watch?v=' + id);
          const { stdout } = await ytdlp(args, { cookies: strategy.cookies, lane: 'search' });
          const j = JSON.parse(stdout);
          const formats = Array.isArray(j.formats) ? j.formats : [];
          const heightSet = new Set();
          for (const f of formats) {
            if (!f || !f.url) continue;
            if (f.vcodec && f.vcodec === 'none') continue;
            if (String(f.protocol || '').startsWith('m3u8')) continue;
            const fh = Number(f.height) || 0;
            if (fh >= 144) heightSet.add(clampHeight(fh));
          }
          const available = HEIGHTS.filter((h) => heightSet.has(h));
          const data = {
            id,
            title: j.title || '',
            duration: Number(j.duration) || 0,
            heights: available.length ? available : [360, 720],
            muxedMax: MUXED_MAX,
          };
          lruSet(fmtCache, id, { data, exp: Date.now() + 20 * 60000 }, MAX_FMT_CACHE);
          return data;
        } catch (e) {
          last = e;
        }
      }
      throw new Error(redact(last ? last.message : 'Unable to fetch video formats'));
    })().finally(() => fmtPending.delete(id));

    fmtPending.set(id, task);
    return task;
  }

  async function openRangeDirect(v, start, end, signal) {
    const headers = { ...v.headers, Range: `bytes=${start}-${end}` };
    const r = await fetchFn(v.url, { headers, signal, dispatcher });
    if (r.status === 200 || r.status === 206) return r;
    if (r.body) await r.body.cancel();
    const e = new Error('Media server replied ' + r.status);
    e.upstream = r.status;
    throw e;
  }

  async function fetchPieceDirect(v, from, to, signal) {
    let last;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await openRangeDirect(v, from, to, AbortSignal.any([signal, AbortSignal.timeout(45000)]));
        if (r.status !== 206) {
          if (r.body) await r.body.cancel();
          throw new Error('Media server ignored range request');
        }
        const buf = Buffer.from(await r.arrayBuffer());
        if (!buf.length) throw new Error('Empty media chunk');
        return buf;
      } catch (e) {
        if (signal.aborted) throw e;
        last = e;
        await new Promise((res) => setTimeout(res, Math.min(2000, attempt * 400)));
      }
    }
    throw last;
  }

  async function openMediaParallel(v, rangeHeader, signal) {
    if (typeof openMediaFast === 'function') return openMediaFast(v, rangeHeader, signal);
    if (typeof openMedia === 'function') return openMedia(v, rangeHeader, signal);
    const range = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader || '');
    const start = range ? Number(range[1]) : 0;
    const wanted = range && range[2] ? Number(range[2]) : Infinity;
    const firstEnd = Math.min(start + FIRST_PIECE - 1, wanted);
    const first = await openRangeDirect(v, start, firstEnd, signal);
    const headers = { 'Content-Type': first.headers.get('content-type') || 'video/mp4' };
    if (first.status !== 206) {
      if (first.headers.get('content-length')) headers['Content-Length'] = first.headers.get('content-length');
      return { status: 200, headers, stream: Readable.fromWeb(first.body) };
    }
    const total = Number((/\/(\d+)$/.exec(first.headers.get('content-range') || '') || [])[1]);
    if (!total) throw new Error('Media server did not report file size');
    const end = Math.min(wanted, total - 1);
    headers['Accept-Ranges'] = 'bytes';
    headers['Content-Length'] = end - start + 1;
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

    async function* parallelPieces() {
      let emitted = start;
      const queue = [];
      const firstBuf = await first.arrayBuffer().then(Buffer.from);
      let nextFrom = start + firstBuf.length;
      const localAc = new AbortController();
      const combined = AbortSignal.any([signal, localAc.signal]);
      const schedule = () => {
        while (queue.length < PARALLEL && nextFrom <= end && !combined.aborted) {
          const from = nextFrom;
          const to = Math.min(from + PIECE - 1, end);
          nextFrom = to + 1;
          const p = fetchPieceDirect(v, from, to, combined);
          p.catch(() => {});
          queue.push(p);
        }
      };
      try {
        emitted += firstBuf.length;
        schedule();
        yield firstBuf;
        while (emitted <= end) {
          schedule();
          if (!queue.length) break;
          const buf = await queue.shift();
          emitted += buf.length;
          yield buf;
        }
      } finally {
        localAc.abort();
      }
    }
    return { status: range ? 206 : 200, headers, stream: Readable.from(parallelPieces(), { objectMode: false }) };
  }

  function applyVideoHeaders(res, id, v) {
    res.setHeader('X-Needs-Audio', v.needsAudio ? '1' : '0');
    res.setHeader('X-Audio-Url', '/api/stream/' + id);
    res.setHeader('X-Video-Height', String(v.height || 0));
    res.setHeader('X-Video-Codec', String(v.vcodec || ''));
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }

  app.get('/api/vformats/:id', requireAuth, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!ID_RE.test(id)) return fail(res, new Error('Bad video id'), 400);
      const data = await resolveFormats(id);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.json(data);
    } catch (e) {
      fail(res, e);
    }
  });

  app.head('/api/vstream/:id', requireAuth, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!ID_RE.test(id)) return res.sendStatus(400);
      if (!YTDLP_STREAM_ENABLED) {
        res.setHeader('X-Stream-Mode', 'youtube-client-api');
        return res.sendStatus(410);
      }
      const h = clampHeight(req.query.h || DEFAULT_VIDEO_HEIGHT);
      const v = await resolve(id, h);
      applyVideoHeaders(res, id, v);
      res.setHeader('Accept-Ranges', 'bytes');
      if (v.size > 0) res.setHeader('Content-Length', String(v.size));
      res.setHeader('Content-Type', v.ext === 'webm' ? 'video/webm' : 'video/mp4');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).end();
    } catch (e) {
      console.warn('[vstream HEAD]', redact(e.message));
      if (!res.headersSent) res.sendStatus(502);
    }
  });

  app.get('/api/vstream/:id', requireAuth, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!ID_RE.test(id)) return fail(res, new Error('Bad video id'), 400);
      if (!YTDLP_STREAM_ENABLED) {
        return res.status(410).json({
          error: 'yt-dlp streaming is disabled. Stream via YouTube Client API.',
          ...ytClientLinks(id),
        });
      }
      const h = clampHeight(req.query.h || DEFAULT_VIDEO_HEIGHT);
      const signal = abortOnClose(res);
      let v = await resolve(id, h);
      let media;
      try {
        media = await openMediaParallel(v, req.headers.range, signal);
      } catch (e) {
        if (e.upstream === 403 || e.upstream === 410) {
          cache.delete(id + ':' + h);
          v = await resolve(id, h);
          media = await openMediaParallel(v, req.headers.range, signal);
        } else {
          throw e;
        }
      }
      const extra = {
        'Cache-Control': 'no-store',
        'X-Needs-Audio': v.needsAudio ? '1' : '0',
        'X-Audio-Url': '/api/stream/' + id,
        'X-Video-Height': String(v.height || 0),
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': media.headers['Content-Type'] || (v.ext === 'webm' ? 'video/webm' : 'video/mp4'),
      };
      if (logActivity) logActivity(req, req.user, 'video_stream', `${id} ${h}p`);
      sendDirectFast(res, media, extra);
    } catch (e) {
      fail(res, e);
    }
  });

  async function warmVideoMeta(id, h = DEFAULT_VIDEO_HEIGHT) {
    try {
      if (!ID_RE.test(String(id || ''))) return false;
      await resolve(String(id), clampHeight(h));
      return true;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // SHARED MEDIA HELPERS (Rate limit, log scrub, expiry, MP3 ffmpeg pipe)
  // =========================================================================
  const SM_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  const smRateMap = new Map();
  const SM_RATE_MAX = 600;
  function pruneRateMap(now) {
    for (const [k, v] of smRateMap) {
      if (!v || v.reset < now) smRateMap.delete(k);
    }
    while (smRateMap.size >= SM_RATE_MAX) {
      const oldest = smRateMap.keys().next().value;
      if (oldest === undefined) break;
      smRateMap.delete(oldest);
    }
  }
  function smAllowRate(req, bucket, maxPerMin = 30) {
    const uid = (req.user && (req.user.id || req.user.username)) || req.ip || 'anon';
    const key = `${bucket}:${uid}`;
    const now = Date.now();
    let rec = smRateMap.get(key);
    if (!rec || rec.reset < now) {
      rec = { count: 0, reset: now + 60000 };
      if (smRateMap.size >= SM_RATE_MAX) pruneRateMap(now);
      smRateMap.set(key, rec);
    }
    rec.count++;
    return rec.count <= maxPerMin;
  }

  function smScrub(msg) {
    return redact(msg)
      .replace(/\/(?:home|etc|tmp|var|usr|opt)\/[^\s'")]*/g, '[path]')
      .replace(/(?:data\/)?cookies2?\.js/gi, '[cookie-store]');
  }

  function extractMediaExpiry(url) {
    const m = /[?&](?:x-expires|expire|expires)=(\d{9,12})/i.exec(String(url || ''));
    if (!m) return Infinity;
    const sec = Number(m[1]);
    return Number.isFinite(sec) ? sec * 1000 - 45000 : Infinity;
  }

  function sendMediaMp3(res, media, name, kbps, signal) {
    const ffArgs = [
      '-hide_banner',
      '-loglevel', 'error',
      '-i', 'pipe:0',
      '-vn',
      '-c:a', 'libmp3lame',
      '-b:a', `${kbps}k`,
      '-f', 'mp3',
      'pipe:1',
    ];
    const ff = spawn(settings.ffmpegPath || 'ffmpeg', ffArgs);
    let errors = '';
    ff.stderr.on('data', (d) => { errors = (errors + d).slice(-500); });
    const cleanup = () => {
      try { ff.kill('SIGKILL'); } catch (e) {}
      try { if (media && media.stream && !media.stream.destroyed) media.stream.destroy(); } catch (e) {}
    };
    ff.on('error', () => {
      cleanup();
      if (!res.headersSent) fail(res, new Error('ffmpeg not found'));
      else res.destroy();
    });
    res.once('close', cleanup);
    if (signal) signal.addEventListener('abort', cleanup, { once: true });
    pipeline(media.stream, ff.stdin).catch(() => {});
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', attachment(name, 'mp3'));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    ff.stdout.pipe(res, { end: false });
    ff.once('close', (code) => {
      if (signal) signal.removeEventListener('abort', cleanup);
      if (code === 0) return res.end();
      console.error('[media-ffmpeg] exit', code, smScrub(errors).trim());
      if (res.headersSent) return res.destroy();
      res.removeHeader('Content-Disposition');
      fail(res, new Error('MP3 conversion failed'));
    });
  }

  // =========================================================================
  // REAL-TIME YOUTUBE SHORTS & LIVE SHORTS ENGINE
  // =========================================================================
  const SHORTS_CATEGORIES = [
    { id: 'all', name: 'For You', q: '#shorts trending viral' },
    { id: 'live', name: 'Live', q: 'live stream vertical shorts', live: true },
    { id: 'trending', name: 'Trending', q: 'trending youtube shorts today' },
    { id: 'nasheed', name: 'Nasheed', q: 'islamic nasheed naat #shorts' },
    { id: 'bangla', name: 'Bangla', q: 'bangla trending #shorts' },
    { id: 'music', name: 'Music', q: 'music viral #shorts' },
    { id: 'sports', name: 'Sports', q: 'football cricket highlights #shorts' },
    { id: 'tech', name: 'Tech', q: 'tech gadgets tips #shorts' },
    { id: 'funny', name: 'Funny', q: 'funny comedy #shorts' },
    { id: 'travel', name: 'Travel', q: 'nature travel cinematic #shorts' },
  ];
  const SHORTS_POOL_MAX = 240;
  const SHORTS_POOL_STALE_MS = 2 * 60000;
  const SHORTS_POOL_REFRESH_MS = 4 * 60000;
  const SHORTS_SEARCH_TTL = 90000;
  const SHORTS_SEARCH_MAX = 120;
  const shortsSearchCache = new Map();
  const shortsPool = {
    items: [],
    liveItems: [],
    updatedAt: 0,
    liveUpdatedAt: 0,
    source: 'youtube',
    warming: null,
  };
  let shortsCursorSeq = 0;

  function shuffleShorts(list) {
    const arr = Array.isArray(list) ? list.slice() : [];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function decodeYtText(v) {
    return String(v || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .trim();
  }

  function parseYtCompactCount(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
    const s = String(raw || '').replace(/,/g, '').trim();
    const m = /([\d.]+)\s*([KMB])?/i.exec(s);
    if (!m) return 0;
    let n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return 0;
    const suf = (m[2] || '').toUpperCase();
    if (suf === 'K') n *= 1e3;
    else if (suf === 'M') n *= 1e6;
    else if (suf === 'B') n *= 1e9;
    return Math.round(n);
  }

  function parseYtClockDur(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
    const s = String(raw || '').trim();
    if (!s || /live/i.test(s)) return 0;
    const parts = s.split(':').map((x) => parseInt(x, 10));
    if (parts.some((x) => !Number.isFinite(x) || x < 0)) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function parseIsoShortDur(iso) {
    const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(String(iso || ''));
    if (!m) return 0;
    return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
  }

  function normalizeShortItem(raw, opts = {}) {
    if (!raw) return null;
    const id = String(raw.id || '').trim();
    if (!ID_RE.test(id)) return null;
    const isLive = Boolean(
      raw.isLive === true ||
      raw.liveStatus === 'is_live' ||
      raw.live_status === 'is_live' ||
      raw.liveBroadcastContent === 'live' ||
      opts.forceLive === true
    );
    const dur = isLive ? 0 : Math.max(0, Math.round(Number(raw.duration) || 0));
    const channel = decodeYtText(raw.channel || raw.authorName || raw.author || 'YouTube').slice(0, 80);
    const handle = String(raw.author || channel).replace(/^@+/, '').replace(/\s+/g, '').slice(0, 48) || 'YouTube';
    const title = decodeYtText(raw.title || raw.caption || (isLive ? 'YouTube Live Short' : 'YouTube Short')).slice(0, 180);
    const thumb = safeHttpsUrl(raw.thumb || '') || `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
    const canonicalUrl = isLive
      ? `https://www.youtube.com/live/${encodeURIComponent(id)}`
      : `https://www.youtube.com/shorts/${encodeURIComponent(id)}`;
    return {
      id,
      platform: 'youtube',
      kind: isLive ? 'live' : 'short',
      isLive,
      verified: true,
      url: canonicalUrl,
      canonicalUrl,
      embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&loop=1&playlist=${encodeURIComponent(id)}`,
      title,
      caption: decodeYtText(raw.caption || raw.description || title).slice(0, 320),
      author: handle,
      authorName: channel,
      channel,
      thumb,
      duration: dur,
      views: Math.max(0, Math.round(Number(raw.views) || 0)),
      likes: Math.max(0, Math.round(Number(raw.likes) || 0)),
      watching: Math.max(0, Math.round(Number(raw.watching) || 0)),
      streamUrl: `/api/shorts/stream?id=${encodeURIComponent(id)}`,
      downloadMp4Url: `/api/shorts/download?id=${encodeURIComponent(id)}&type=mp4`,
      downloadMp3Url: `/api/shorts/download?id=${encodeURIComponent(id)}&type=mp3`,
      publishedAt: raw.publishedAt || '',
      catId: String(raw.catId || opts.catId || ''),
    };
  }

  function extractShortItemsFromYtInitialData(html, opts = {}) {
    const out = [];
    const seen = new Set();
    const push = (raw) => {
      const it = normalizeShortItem(raw, opts);
      if (!it || seen.has(it.id)) return;
      seen.add(it.id);
      out.push(it);
    };
    const m = /var ytInitialData = (\{[\s\S]*?\});<\/script>/.exec(String(html || ''))
      || /ytInitialData\s*=\s*(\{[\s\S]*?\});/.exec(String(html || ''));
    if (!m) return out;
    let data;
    try { data = JSON.parse(m[1]); } catch (e) { return out; }
    const textOf = (node) => {
      if (!node) return '';
      if (typeof node.simpleText === 'string') return node.simpleText;
      if (Array.isArray(node.runs)) return node.runs.map((r) => (r && r.text ? r.text : '')).join('');
      return '';
    };
    const walk = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 28 || out.length >= 60) return;
      if (node.reelItemRenderer && node.reelItemRenderer.videoId) {
        const rr = node.reelItemRenderer;
        const vid = String(rr.videoId || '');
        const thumbs = rr.thumbnail && Array.isArray(rr.thumbnail.thumbnails) ? rr.thumbnail.thumbnails : [];
        const thumb = thumbs.length ? thumbs[thumbs.length - 1].url : '';
        push({
          id: vid,
          title: textOf(rr.headline) || 'YouTube Short',
          channel: 'YouTube Shorts',
          thumb,
          views: parseYtCompactCount(textOf(rr.viewCountText)),
          isLive: false,
        });
      }
      if (node.shortsLockupViewModel) {
        const vm = node.shortsLockupViewModel;
        const onTap = vm.onTap && vm.onTap.innertubeCommand;
        const vid = onTap && onTap.reelWatchEndpoint && onTap.reelWatchEndpoint.videoId;
        if (vid && ID_RE.test(vid)) {
          const prim = vm.overlayMetadata && vm.overlayMetadata.primaryText && vm.overlayMetadata.primaryText.content;
          const sec = vm.overlayMetadata && vm.overlayMetadata.secondaryText && vm.overlayMetadata.secondaryText.content;
          const srcs = vm.thumbnail && Array.isArray(vm.thumbnail.sources) ? vm.thumbnail.sources : [];
          push({
            id: vid,
            title: prim || 'YouTube Short',
            channel: 'YouTube Shorts',
            thumb: srcs.length ? srcs[srcs.length - 1].url : '',
            views: parseYtCompactCount(sec),
            isLive: false,
          });
        }
      }
      if (node.videoRenderer && node.videoRenderer.videoId) {
        const vr = node.videoRenderer;
        const vid = String(vr.videoId || '');
        const durTxt = textOf(vr.lengthText);
        const dur = parseYtClockDur(durTxt);
        const badges = Array.isArray(vr.badges) ? vr.badges : [];
        const hasLiveBadge = badges.some((b) => {
          const lbl = String((b && b.metadataBadgeRenderer && b.metadataBadgeRenderer.label) || '');
          return /live/i.test(lbl);
        }) || (vr.thumbnailOverlays || []).some((o) => {
          const st = o && o.thumbnailOverlayTimeStatusRenderer && o.thumbnailOverlayTimeStatusRenderer.style;
          return st === 'LIVE';
        });
        const isLive = hasLiveBadge || Boolean(opts.liveOnly);
        const isShortUrl = Boolean(vr.navigationEndpoint && vr.navigationEndpoint.reelWatchEndpoint);
        const wantThis = opts.liveOnly ? isLive : (isLive || isShortUrl || (dur > 0 && dur <= 180) || opts.allowLong);
        if (wantThis) {
          const thumbs = vr.thumbnail && Array.isArray(vr.thumbnail.thumbnails) ? vr.thumbnail.thumbnails : [];
          const vcTxt = textOf(vr.viewCountText) || textOf(vr.shortViewCountText);
          push({
            id: vid,
            title: textOf(vr.title),
            channel: textOf(vr.ownerText || vr.longBylineText) || 'YouTube',
            thumb: thumbs.length ? thumbs[thumbs.length - 1].url : '',
            duration: dur,
            views: isLive ? 0 : parseYtCompactCount(vcTxt),
            watching: isLive ? parseYtCompactCount(vcTxt) : 0,
            isLive,
          });
        }
      }
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
      } else {
        for (const k of Object.keys(node)) {
          if (k === 'responseContext' || k === 'topbar' || k === 'trackingParams') continue;
          walk(node[k], depth + 1);
        }
      }
    };
    walk(data, 0);
    return out;
  }

  async function fetchShortsViaApi(query, limit, opts = {}) {
    if (typeof ytApiGet !== 'function' || (typeof hasYtAuth === 'function' && !hasYtAuth())) {
      return [];
    }
    const maxResults = Math.min(Math.max(Number(limit) || 18, 4), 40);
    const params = {
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      maxResults,
      q: String(query || '#shorts').trim().slice(0, 180),
    };
    if (opts.liveOnly) {
      params.eventType = 'live';
      params.order = opts.sort === 'views' ? 'viewCount' : (opts.sort === 'newest' ? 'date' : 'viewCount');
    } else {
      params.videoDuration = opts.dur === 'long' ? 'medium' : 'short';
      if (opts.sort === 'views') params.order = 'viewCount';
      else if (opts.sort === 'newest') params.order = 'date';
      else params.order = 'relevance';
    }
    if (opts.date === 'day') params.publishedAfter = new Date(Date.now() - 86400000).toISOString();
    else if (opts.date === 'week') params.publishedAfter = new Date(Date.now() - 7 * 86400000).toISOString();
    else if (opts.date === 'month') params.publishedAfter = new Date(Date.now() - 30 * 86400000).toISOString();

    const j = await ytApiGet('search', params);
    const rawItems = Array.isArray(j && j.items) ? j.items : [];
    const ids = rawItems.map((it) => it && it.id && it.id.videoId).filter((x) => ID_RE.test(x));
    const detailMap = new Map();
    if (ids.length) {
      try {
        const dj = await ytApiGet('videos', {
          part: 'snippet,contentDetails,statistics,liveStreamingDetails',
          id: ids.slice(0, 40).join(','),
        });
        for (const v of (Array.isArray(dj && dj.items) ? dj.items : [])) {
          if (v && ID_RE.test(v.id)) detailMap.set(v.id, v);
        }
      } catch (e) {}
    }
    const out = [];
    for (const it of rawItems) {
      const id = it && it.id && it.id.videoId;
      if (!ID_RE.test(id)) continue;
      const sn = (detailMap.get(id) && detailMap.get(id).snippet) || it.snippet || {};
      const cd = (detailMap.get(id) && detailMap.get(id).contentDetails) || {};
      const st = (detailMap.get(id) && detailMap.get(id).statistics) || {};
      const lv = (detailMap.get(id) && detailMap.get(id).liveStreamingDetails) || {};
      const isLive = Boolean(opts.liveOnly || sn.liveBroadcastContent === 'live' || lv.concurrentViewers);
      const thumbs = sn.thumbnails || {};
      const thumbUrl = (thumbs.high && thumbs.high.url) || (thumbs.medium && thumbs.medium.url) || (thumbs.default && thumbs.default.url) || '';
      const norm = normalizeShortItem({
        id,
        title: decodeYtText(sn.title),
        caption: decodeYtText((sn.description || sn.title || '').slice(0, 260)),
        channel: decodeYtText(sn.channelTitle),
        thumb: thumbUrl,
        duration: parseIsoShortDur(cd.duration),
        views: Number(st.viewCount) || 0,
        likes: Number(st.likeCount) || 0,
        watching: Number(lv.concurrentViewers) || 0,
        isLive,
        publishedAt: sn.publishedAt || '',
        catId: opts.catId || '',
      }, opts);
      if (norm) out.push(norm);
    }
    return out;
  }

  async function fetchShortsViaYtdlp(query, limit, opts = {}) {
    if (!YTDLP_ENABLED || typeof ytdlp !== 'function') return [];
    const n = Math.min(Math.max(Number(limit) || 18, 6), 36);
    const qStr = opts.liveOnly && !/live/i.test(query) ? `${query} live` : query;
    const { stdout } = await ytdlpRunSearch(
      ['--flat-playlist', '-J', '--no-warnings', '--', `ytsearch${n}:${qStr}`],
    );
    const j = JSON.parse(stdout || '{}');
    const entries = Array.isArray(j.entries) ? j.entries : [];
    const out = [];
    for (const e of entries) {
      if (!e || !ID_RE.test(String(e.id || ''))) continue;
      const isLive = e.live_status === 'is_live' || e.is_live === true || Boolean(opts.liveOnly && !e.duration);
      const dur = Number(e.duration) || 0;
      if (opts.liveOnly && !isLive) continue;
      if (!opts.liveOnly && !opts.allowLong && !isLive && dur > 180) continue;
      const norm = normalizeShortItem({
        id: e.id,
        title: e.title,
        channel: e.channel || e.uploader || 'YouTube',
        duration: dur,
        views: Number(e.view_count) || 0,
        isLive,
        catId: opts.catId || '',
      }, opts);
      if (norm) out.push(norm);
    }
    return out;
  }

  async function fetchShortsViaWeb(query, opts = {}) {
    const sp = opts.liveOnly ? '&sp=EgJAAQ%253D%253D' : '&sp=EgIYAQ%253D%253D';
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(String(query || '#shorts').slice(0, 140))}${sp}`;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const r = await fetchFn(url, {
        headers: {
          'User-Agent': SM_UA,
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: ac.signal,
        dispatcher,
      });
      if (!r.ok) return [];
      const html = await r.text();
      return extractShortItemsFromYtInitialData(html, opts);
    } catch (e) {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function queryShortsRealTime(query, limit = 18, opts = {}) {
    const q = String(query || '#shorts trending').trim().slice(0, 160);
    const cacheKey = `${q.toLowerCase()}|${limit}|${opts.liveOnly ? 1 : 0}|${opts.sort || 'rel'}|${opts.dur || 'all'}|${opts.date || 'all'}`;
    if (!opts.noCache) {
      const hit = cacheGetFresh(shortsSearchCache, cacheKey, SHORTS_SEARCH_MAX, 0);
      if (hit && hit.items.length) return { items: hit.items, source: hit.source };
    }
    let items = [];
    let source = YTDLP_ENABLED ? 'ytdlp-cookie' : 'youtube-live-web';
    if (YTDLP_ENABLED) {
      try {
        items = await fetchShortsViaYtdlp(q, limit, opts);
        source = 'ytdlp-cookie';
      } catch (e) {
        console.warn('[shorts-ytdlp]', smScrub(e.message));
      }
    }
    if (!items.length) {
      items = await fetchShortsViaWeb(q, opts);
      source = 'youtube-live-web';
    }
    if (items.length) {
      lruSet(shortsSearchCache, cacheKey, { items, source, exp: Date.now() + SHORTS_SEARCH_TTL }, SHORTS_SEARCH_MAX);
    }
    return { items, source };
  }

  function applyShortsFilters(items, q) {
    const sort = String((q && q.sort) || 'relevance').toLowerCase();
    const dur = String((q && q.dur) || 'all').toLowerCase();
    let list = Array.isArray(items) ? items.slice() : [];
    if (dur === 'short') list = list.filter((it) => it.isLive || (it.duration > 0 && it.duration <= 30));
    else if (dur === 'medium') list = list.filter((it) => it.isLive || (it.duration > 30 && it.duration <= 60));
    else if (dur === 'long') list = list.filter((it) => it.isLive || it.duration > 60);
    if (sort === 'views') list.sort((a, b) => (b.watching || b.views || 0) - (a.watching || a.views || 0));
    else if (sort === 'likes') list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    else if (sort === 'newest') list.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
    return list;
  }

  function shortsMergeIntoPool(fresh, targetLive, source) {
    if (!Array.isArray(fresh) || !fresh.length) return;
    const key = targetLive ? 'liveItems' : 'items';
    const seen = new Set();
    const merged = [];
    for (const it of fresh.concat(shortsPool[key])) {
      if (!it || !it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      merged.push(it);
      if (merged.length >= SHORTS_POOL_MAX) break;
    }
    shortsPool[key] = merged;
    if (targetLive) shortsPool.liveUpdatedAt = Date.now();
    else shortsPool.updatedAt = Date.now();
    if (source) shortsPool.source = source;
  }

  function shortsPoolTake(count, excludeSet, liveOnly) {
    const src = liveOnly ? shortsPool.liveItems : shortsPool.items;
    if (!src.length) return { items: [], cursor: 0 };
    const filtered = excludeSet && excludeSet.size ? src.filter((x) => !excludeSet.has(x.id)) : src;
    const list = filtered.length ? filtered : src;
    const start = shortsCursorSeq % list.length;
    const out = [];
    const take = Math.min(count, list.length);
    for (let i = 0; i < take; i++) {
      out.push(list[(start + i) % list.length]);
    }
    shortsCursorSeq = (shortsCursorSeq + take) % 100000;
    return { items: shuffleShorts(out), cursor: shortsCursorSeq };
  }

  function warmShortsPool(force = false) {
    if (shortsPool.warming) return shortsPool.warming;
    const stale = Date.now() - shortsPool.updatedAt >= SHORTS_POOL_STALE_MS;
    if (!force && !stale && shortsPool.items.length >= 16) return Promise.resolve();
    const task = (async () => {
      try {
        const picks = shuffleShorts(SHORTS_CATEGORIES.filter((c) => !c.live && c.id !== 'all')).slice(0, 3);
        const jobs = picks.map((c) => queryShortsRealTime(c.q, 14, { catId: c.id, noCache: force }));
        jobs.push(queryShortsRealTime('live stream vertical shorts', 12, { catId: 'live', liveOnly: true, noCache: force }));
        const results = await Promise.allSettled(jobs);
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          if (r.status === 'fulfilled' && r.value && r.value.items.length) {
            shortsMergeIntoPool(r.value.items, i === results.length - 1, r.value.source);
          }
        }
      } catch (e) {
        console.warn('[shorts-warm]', smScrub(e.message));
      }
    })().finally(() => { shortsPool.warming = null; });
    shortsPool.warming = task;
    return task;
  }

  const _shInitTimer = setTimeout(() => { warmShortsPool(true); }, 1800);
  if (_shInitTimer.unref) _shInitTimer.unref();
  const _shRefreshTimer = setInterval(() => { warmShortsPool(true); }, SHORTS_POOL_REFRESH_MS);
  if (_shRefreshTimer.unref) _shRefreshTimer.unref();

  function parseShortsTarget(query) {
    const rawId = String((query && query.id) || '').trim();
    if (ID_RE.test(rawId)) return { id: rawId, kind: 'short' };
    const rawUrl = String((query && query.url) || '').trim();
    if (!rawUrl) throw Object.assign(new Error('Missing YouTube Shorts id or url'), { status: 400 });
    if (ID_RE.test(rawUrl)) return { id: rawUrl, kind: 'short' };
    const parsed = routeSocialVideoUrl(rawUrl);
    if (parsed && parsed.platform === 'youtube' && ID_RE.test(parsed.id || '')) {
      return { id: parsed.id, kind: parsed.kind || 'short' };
    }
    throw Object.assign(new Error('Enter a valid YouTube Shorts, Live, or Video link'), { status: 400 });
  }

  // ---------- Real-Time YouTube Shorts HTTP routes ----------
  app.get('/api/shorts/categories', requireAuth, (req, res) => {
    res.json({ categories: SHORTS_CATEGORIES.map((c) => ({ id: c.id, name: c.name, live: !!c.live })) });
  });

  app.get('/api/shorts/preload', requireAuth, (req, res) => {
    const count = Math.min(Math.max(parseInt(req.query.count || req.query.limit, 10) || 12, 1), 30);
    const liveOnly = req.query.live === '1';
    const exRaw = String(req.query.exclude || '').trim();
    const excludeSet = exRaw ? new Set(exRaw.split(',').map((x) => x.trim()).filter((x) => ID_RE.test(x))) : null;
    res.setHeader('Cache-Control', 'no-store');
    const srcPool = liveOnly ? shortsPool.liveItems : shortsPool.items;
    if (srcPool.length) {
      if (Date.now() - (liveOnly ? shortsPool.liveUpdatedAt : shortsPool.updatedAt) >= SHORTS_POOL_STALE_MS) {
        warmShortsPool(false);
      }
      const { items, cursor } = shortsPoolTake(count, excludeSet, liveOnly);
      return res.json({ ok: true, type: liveOnly ? 'live' : 'shorts', ready: true, preloaded: true, items, cursor, hasMore: true, source: shortsPool.source });
    }
    warmShortsPool(false);
    return res.json({ ok: true, type: liveOnly ? 'live' : 'shorts', ready: false, preloaded: false, items: [], cursor: 0, hasMore: true });
  });

  async function handleShortsFeed(req, res) {
    try {
      if (!smAllowRate(req, 'shorts_feed', 30)) return fail(res, new Error('Too many requests. Please wait a moment.'), 429);
      const count = Math.min(Math.max(parseInt(req.query.count || req.query.limit, 10) || 12, 1), 30);
      const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);
      const refresh = req.query.refresh === '1';
      const catId = String(req.query.cat || '').trim().toLowerCase();
      const liveOnly = req.query.live === '1' || catId === 'live';
      const exRaw = String(req.query.exclude || '').trim();
      const excludeSet = exRaw ? new Set(exRaw.split(',').map((x) => x.trim()).filter((x) => ID_RE.test(x))) : null;
      res.setHeader('Cache-Control', 'no-store');

      if (catId && catId !== 'all') {
        const cat = SHORTS_CATEGORIES.find((c) => c.id === catId);
        const catQ = cat ? cat.q : `${catId} #shorts`;
        const { items: rawItems, source } = await queryShortsRealTime(catQ, Math.max(count + 6, 18), { catId, liveOnly, noCache: refresh });
        if (rawItems.length) shortsMergeIntoPool(rawItems, liveOnly, source);
        const filtered = excludeSet && excludeSet.size ? rawItems.filter((x) => !excludeSet.has(x.id)) : rawItems;
        const picked = shuffleShorts(filtered.length ? filtered : rawItems).slice(0, count);
        if (logActivity) logActivity(req, req.user, 'shorts_feed', `${catId}:${picked.length}`);
        return res.json({ ok: true, type: liveOnly ? 'live' : 'shorts', cat: catId, items: picked, cursor: cursor + picked.length, hasMore: true, source });
      }

      const srcPool = liveOnly ? shortsPool.liveItems : shortsPool.items;
      if (!refresh && cursor === 0 && srcPool.length >= 6) {
        const { items, cursor: nextCursor } = shortsPoolTake(count, excludeSet, liveOnly);
        warmShortsPool(false);
        return res.json({ ok: true, type: liveOnly ? 'live' : 'shorts', items, cursor: nextCursor, hasMore: true, preloaded: true, source: shortsPool.source });
      }

      const poolCats = liveOnly
        ? ['live stream vertical shorts', 'youtube live news music sports', 'live quran islamic gaming stream']
        : shuffleShorts(SHORTS_CATEGORIES.filter((c) => !c.live && c.id !== 'all')).slice(0, 2).map((c) => c.q);
      const settled = await Promise.allSettled(
        poolCats.map((qStr) => queryShortsRealTime(qStr, 14, { liveOnly, noCache: refresh }))
      );
      const fresh = [];
      const seen = new Set();
      let source = shortsPool.source;
      for (const s of settled) {
        if (s.status === 'fulfilled' && s.value && s.value.items.length) {
          source = s.value.source || source;
          for (const it of s.value.items) {
            if (!seen.has(it.id)) { seen.add(it.id); fresh.push(it); }
          }
        }
      }
      if (fresh.length) shortsMergeIntoPool(fresh, liveOnly, source);
      const combined = fresh.length ? fresh : (liveOnly ? shortsPool.liveItems : shortsPool.items);
      const filtered = excludeSet && excludeSet.size ? combined.filter((x) => !excludeSet.has(x.id)) : combined;
      const items = shuffleShorts(filtered.length ? filtered : combined).slice(0, count);
      if (logActivity) logActivity(req, req.user, 'shorts_feed', `${liveOnly ? 'live' : 'foryou'}:${items.length}`);
      return res.json({ ok: true, type: liveOnly ? 'live' : 'shorts', items, cursor: cursor + items.length, hasMore: items.length > 0 || shortsPool.items.length > 0, source });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  }
  app.get('/api/shorts/feed', requireAuth, handleShortsFeed);
  app.get('/api/shorts/foryou', requireAuth, handleShortsFeed);

  app.get('/api/shorts/status', requireAuth, (req, res) => {
    res.json({
      ok: true,
      poolSize: shortsPool.items.length,
      liveCount: shortsPool.liveItems.length,
      source: shortsPool.source,
      categories: SHORTS_CATEGORIES.length,
      mode: YTDLP_ENABLED ? 'ytdlp-cookie+youtube-client-api' : 'youtube-client-api',
      searchMode: YTDLP_ENABLED ? 'ytdlp-cookie' : 'youtube-live-web',
      streamMode: YTDLP_STREAM_ENABLED ? 'ytdlp' : 'youtube-client-api',
    });
  });

  app.get('/api/shorts/resolve', requireAuth, async (req, res) => {
    try {
      if (!smAllowRate(req, 'shorts_resolve', 40)) return fail(res, new Error('Too many requests. Please wait a moment.'), 429);
      const target = parseShortsTarget(req.query);
      let meta = { id: target.id, kind: target.kind, isLive: target.kind === 'live', ...ytClientLinks(target.id) };
      if (YTDLP_ENABLED && typeof ytdlp === 'function') {
        try {
          const { stdout } = await ytdlpRunSearch(['--no-warnings', '--no-playlist', '-J', '--skip-download', '--', `https://www.youtube.com/watch?v=${target.id}`]);
          const j = JSON.parse(stdout || '{}');
          meta = {
            ...meta,
            title: j.title || '',
            channel: j.channel || j.uploader || 'YouTube',
            duration: Number(j.duration) || 0,
            views: Number(j.view_count) || 0,
            likes: Number(j.like_count) || 0,
            isLive: j.is_live === true || j.live_status === 'is_live' || target.kind === 'live',
            thumb: safeHttpsUrl(j.thumbnail || ''),
          };
        } catch (e) {}
      }
      const item = normalizeShortItem(meta, { forceLive: target.kind === 'live' });
      if (!item) return fail(res, new Error('Could not resolve YouTube Short'), 404);
      if (logActivity) logActivity(req, req.user, 'shorts_resolve', item.id);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, item });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.get('/api/shorts/search', requireAuth, async (req, res) => {
    try {
      if (!smAllowRate(req, 'shorts_search', 30)) return fail(res, new Error('Too many requests. Please wait a moment.'), 429);
      const rawQ = String(req.query.q || '').trim().slice(0, 140);
      if (!rawQ) return fail(res, new Error('Enter a search query, #hashtag, @channel, or YouTube Shorts link'), 400);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 18, 1), 40);
      const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);
      const reqTab = String(req.query.tab || 'top').toLowerCase();
      res.setHeader('Cache-Control', 'no-store');

      const parsed = routeSocialVideoUrl(rawQ);
      if (parsed && parsed.platform === 'youtube' && ID_RE.test(parsed.id || '')) {
        const item = normalizeShortItem({
          id: parsed.id,
          title: `YouTube ${parsed.kind === 'live' ? 'Live' : 'Short'} (${parsed.id})`,
          channel: 'YouTube',
          isLive: parsed.kind === 'live',
        });
        return res.json({ ok: true, type: 'url', tab: 'shorts', query: rawQ, items: item ? [item] : [], channels: [], cursor: 1, hasMore: false });
      }

      const liveOnly = reqTab === 'live';
      const searchQuery = liveOnly ? rawQ : (/#shorts|\bshorts\b/i.test(rawQ) ? rawQ : `${rawQ} #shorts`);
      const { items: rawItems, source } = await queryShortsRealTime(searchQuery, Math.min(limit + 8, 40), {
        liveOnly,
        sort: req.query.sort,
        dur: req.query.dur,
        date: req.query.date,
        allowLong: reqTab === 'top' || reqTab === 'channels',
      });
      const items = applyShortsFilters(rawItems, req.query).slice(0, limit);
      const chMap = new Map();
      for (const it of items) {
        if (it.channel && !chMap.has(it.channel.toLowerCase())) {
          chMap.set(it.channel.toLowerCase(), {
            id: it.author || it.channel,
            username: it.author || it.channel,
            nickname: it.channel,
            verified: true,
            bio: 'YouTube Shorts creator',
          });
        }
      }
      const channels = Array.from(chMap.values()).slice(0, reqTab === 'channels' ? 20 : 6);
      if (logActivity) logActivity(req, req.user, 'shorts_search', rawQ.slice(0, 60));
      res.json({ ok: true, type: reqTab, tab: reqTab, query: rawQ, items, channels, cursor: cursor + items.length, hasMore: false, source });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.head('/api/shorts/stream', requireAuth, async (req, res) => {
    try {
      const target = parseShortsTarget(req.query);
      if (!YTDLP_STREAM_ENABLED) {
        res.setHeader('X-Stream-Mode', 'youtube-client-api');
        return res.sendStatus(410);
      }
      const h = clampHeight(req.query.h || DEFAULT_VIDEO_HEIGHT);
      const v = await resolve(target.id, h, { preferMuxed: true });
      applyVideoHeaders(res, target.id, v);
      res.setHeader('Accept-Ranges', 'bytes');
      if (v.size > 0) res.setHeader('Content-Length', String(v.size));
      res.setHeader('Content-Type', v.ext === 'webm' ? 'video/webm' : 'video/mp4');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).end();
    } catch (e) {
      console.warn('[shorts HEAD]', smScrub(e.message));
      if (!res.headersSent) res.sendStatus(e.status || 502);
    }
  });

  app.get('/api/shorts/stream', requireAuth, async (req, res) => {
    try {
      const target = parseShortsTarget(req.query);
      if (!YTDLP_STREAM_ENABLED) {
        return res.status(410).json({
          error: 'yt-dlp streaming is disabled. Stream via YouTube Client API.',
          ...ytClientLinks(target.id),
        });
      }
      const h = clampHeight(req.query.h || DEFAULT_VIDEO_HEIGHT);
      const signal = abortOnClose(res);
      let v = await resolve(target.id, h, { preferMuxed: true });
      let media;
      try {
        media = await openMediaParallel(v, req.headers.range, signal);
      } catch (e) {
        if (e.upstream === 403 || e.upstream === 410) {
          cache.delete(target.id + ':' + h + ':m');
          v = await resolve(target.id, h, { preferMuxed: true });
          media = await openMediaParallel(v, req.headers.range, signal);
        } else {
          throw e;
        }
      }
      if (logActivity) logActivity(req, req.user, 'shorts_stream', `${target.id} ${h}p`);
      sendDirectFast(res, media, {
        'Cache-Control': 'no-store',
        'X-Needs-Audio': v.needsAudio ? '1' : '0',
        'X-Audio-Url': '/api/stream/' + target.id,
        'X-Video-Height': String(v.height || 0),
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': media.headers['Content-Type'] || (v.ext === 'webm' ? 'video/webm' : 'video/mp4'),
      });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.get('/api/shorts/download', requireAuth, async (req, res) => {
    try {
      const target = parseShortsTarget(req.query);
      const type = String(req.query.type || 'mp4').toLowerCase() === 'mp3' ? 'mp3' : 'mp4';
      const signal = abortOnClose(res);
      const v = await resolve(target.id, clampHeight(req.query.h || DEFAULT_VIDEO_HEIGHT));
      const media = await openMediaParallel(v, null, signal);
      const baseTitle = req.query.title || v.title || `short-${target.id}`;
      const name = safeName(baseTitle);
      if (logActivity) logActivity(req, req.user, 'shorts_download', `${target.id} ${type}`);
      if (type === 'mp3') {
        const allowed = Array.isArray(settings.mp3Bitrates) && settings.mp3Bitrates.length ? settings.mp3Bitrates.map(Number) : [128, 192, 320];
        const reqKbps = Number(req.query.kbps);
        const kbps = allowed.includes(reqKbps) ? reqKbps : 192;
        if (typeof sendFfmpeg === 'function') {
          return sendFfmpeg(res, { hls: false, headers: v.headers, url: v.url }, media, ['-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-f', 'mp3'], {
            'Content-Type': 'audio/mpeg',
            'Content-Disposition': attachment(name, 'mp3'),
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
        }
        return sendMediaMp3(res, media, name, kbps, signal);
      }
      sendDirectFast(res, media, {
        'Content-Type': 'video/mp4',
        'Content-Disposition': attachment(name, 'mp4'),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  // =========================================================================
  // UNIFIED SOCIAL VIDEO RESOLVER (YouTube all + Facebook 33 + Instagram 12)
  // =========================================================================
  const SM_YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const SM_LOCALIZED_FB_RE = /^[a-z]{2}(?:-[a-z]{2})?\.facebook\.com$/;
  const SM_FB_HOSTS = new Set([
    'facebook.com',
    'www.facebook.com',
    'm.facebook.com',
    'mbasic.facebook.com',
    'web.facebook.com',
    'touch.facebook.com',
    'mobile.facebook.com',
    'business.facebook.com',
    'd.facebook.com',
    'x.facebook.com',
    'free.facebook.com',
    'mtouch.facebook.com',
    'upload.facebook.com',
    'l.facebook.com',
    'lm.facebook.com',
    'fb.watch',
    'www.fb.watch',
    'fb.gg',
    'www.fb.gg',
    'fb.me',
    'www.fb.me',
  ]);
  const SM_IG_HOSTS = new Set([
    'instagram.com',
    'www.instagram.com',
    'm.instagram.com',
    'instagr.am',
    'www.instagr.am',
    'ddinstagram.com',
    'www.ddinstagram.com',
    'kkinstagram.com',
    'www.kkinstagram.com',
    'vxinstagram.com',
    'www.vxinstagram.com',
  ]);
  const SM_YT_HOSTS = new Set([
    'youtu.be',
    'www.youtu.be',
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'gaming.youtube.com',
    'studio.youtube.com',
    'kids.youtube.com',
    'tv.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
  ]);
  const smCache = new Map();
  const smFailures = new Map();
  const smPending = new Map();
  const SM_MAX_CACHE = 200;
  const SM_MAX_FAIL = 150;

  function smIsIpOrLocal(host) {
    const h = String(host || '').toLowerCase();
    return (
      !h ||
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(h) ||
      h.includes(':')
    );
  }

  function smIsYtHost(h) {
    return SM_YT_HOSTS.has(h) || (h.endsWith('.youtube.com') && !smIsIpOrLocal(h));
  }

  function smIsFbHost(h) {
    return SM_FB_HOSTS.has(h) || SM_LOCALIZED_FB_RE.test(h);
  }

  function smIsIgHost(h) {
    return SM_IG_HOSTS.has(h);
  }

  function smSafeDecode(v) {
    try { return decodeURIComponent(String(v || '')); } catch (e) { return String(v || ''); }
  }

  function smExtractYtIdFromUrlObj(u) {
    const h = u.hostname.toLowerCase();
    const p = u.pathname || '/';
    const qp = u.searchParams;
    if (h === 'youtu.be' || h === 'www.youtu.be') {
      const seg = p.split('/').filter(Boolean)[0] || '';
      return SM_YT_ID_RE.test(seg) ? seg : '';
    }
    const vParam = qp.get('v') || qp.get('vi') || '';
    if (SM_YT_ID_RE.test(vParam)) return vParam;
    const pm = /^\/(?:shorts|live|embed|v|e|vi|reel|watch)\/([A-Za-z0-9_-]{11})(?:\/|$)/i.exec(p);
    if (pm && SM_YT_ID_RE.test(pm[1])) return pm[1];
    return '';
  }

  // ---------- Modular Platform Adapters & Universal Link Router ----------
  const SOCIAL_ADAPTERS = Object.freeze({
    youtube: {
      id: 'youtube',
      label: 'YouTube',
      referer: 'https://www.youtube.com/',
      verifyHost: smIsYtHost,
      parse(u) {
        const p = u.pathname || '/';
        const qp = u.searchParams;
        const ytId = smExtractYtIdFromUrlObj(u);
        if (ytId) {
          const kind = /^\/shorts\//i.test(p) ? 'short' : (/^\/live\//i.test(p) ? 'live' : 'video');
          const can = `https://www.youtube.com/watch?v=${ytId}`;
          return { platform: 'youtube', verified: true, kind, id: ytId, listId: qp.get('list') || '', url: can, canonicalUrl: can };
        }
        if (/^\/playlist\/?$/i.test(p) && qp.get('list')) {
          const listId = qp.get('list').replace(/[^A-Za-z0-9_-]/g, '');
          if (listId) {
            const can = `https://www.youtube.com/playlist?list=${listId}`;
            return { platform: 'youtube', verified: true, kind: 'playlist', id: listId, listId, url: can, canonicalUrl: can };
          }
        }
        const clipM = /^\/clip\/([A-Za-z0-9_-]{8,64})/i.exec(p);
        if (clipM) {
          const can = `https://www.youtube.com/clip/${clipM[1]}`;
          return { platform: 'youtube', verified: true, kind: 'clip', id: clipM[1], url: can, canonicalUrl: can };
        }
        if (/^\/(?:@[A-Za-z0-9._-]+|channel\/[A-Za-z0-9_-]+|c\/[^/]+|user\/[^/]+)\/?/i.test(p)) {
          const can = `https://www.youtube.com${p}`;
          return { platform: 'youtube', verified: true, kind: 'channel', id: p.replace(/^\/+|\/+$/g, ''), url: can, canonicalUrl: can };
        }
        if (/^\/results\/?$/i.test(p) && qp.get('search_query')) {
          const httpsHref = 'https://' + u.host + u.pathname + u.search + u.hash;
          return { platform: 'youtube', verified: true, kind: 'search', id: '', query: qp.get('search_query'), url: httpsHref, canonicalUrl: httpsHref };
        }
        return null;
      },
    },
    facebook: {
      id: 'facebook',
      label: 'Facebook',
      referer: 'https://www.facebook.com/',
      verifyHost: smIsFbHost,
      parse(u) {
        const h = u.hostname.toLowerCase();
        const p = u.pathname || '/';
        const qp = u.searchParams;
        if (h === 'fb.watch' || h === 'www.fb.watch') {
          const m = /^\/([A-Za-z0-9_-]{3,40})\/?$/i.exec(p);
          return m ? { platform: 'facebook', verified: true, kind: 'watch', id: m[1], url: `https://fb.watch/${m[1]}/`, canonicalUrl: `https://fb.watch/${m[1]}/` } : null;
        }
        if (h === 'fb.gg' || h === 'www.fb.gg') {
          const m = /^\/v\/([A-Za-z0-9_-]{3,60})\/?$/i.exec(p);
          return m ? { platform: 'facebook', verified: true, kind: 'gaming', id: m[1], url: `https://fb.gg/v/${m[1]}/`, canonicalUrl: `https://fb.gg/v/${m[1]}/` } : null;
        }
        if (h === 'fb.me' || h === 'www.fb.me') {
          const m = /^\/([A-Za-z0-9._-]{3,60})\/?$/i.exec(p);
          return m ? { platform: 'facebook', verified: true, kind: 'short', id: m[1], url: `https://fb.me/${m[1]}`, canonicalUrl: `https://fb.me/${m[1]}` } : null;
        }
        if (/^\/watch(?:\/live)?\/?$/i.test(p) && (qp.get('v') || qp.get('video_id'))) {
          const vid = String(qp.get('v') || qp.get('video_id')).replace(/[^A-Za-z0-9_-]/g, '');
          if (vid) return { platform: 'facebook', verified: true, kind: /\/live/i.test(p) ? 'live' : 'watch', id: vid, url: `https://www.facebook.com/watch/?v=${vid}`, canonicalUrl: `https://www.facebook.com/watch/?v=${vid}` };
        }
        let fm;
        if ((fm = /^\/(?:reel|reels)\/(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'reel', id: fm[1], url: `https://www.facebook.com/reel/${fm[1]}/`, canonicalUrl: `https://www.facebook.com/reel/${fm[1]}/` };
        }
        if ((fm = /^\/share\/(?:([vrp])\/)?([A-Za-z0-9_-]{4,64})\/?$/i.exec(p))) {
          const sub = fm[1] ? fm[1].toLowerCase() + '/' : '';
          return { platform: 'facebook', verified: true, kind: fm[1] === 'r' ? 'reel' : 'share', id: fm[2], url: `https://www.facebook.com/share/${sub}${fm[2]}/`, canonicalUrl: `https://www.facebook.com/share/${sub}${fm[2]}/` };
        }
        if ((fm = /^\/(?:[^/]+)\/videos\/(?:vb\.[^/]+\/)?(?:[^/]+\/)?(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'video', id: fm[1], url: `https://www.facebook.com${p}`, canonicalUrl: `https://www.facebook.com${p}` };
        }
        if ((fm = /^\/(?:[^/]+)\/reels\/(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'reel', id: fm[1], url: `https://www.facebook.com/reel/${fm[1]}/`, canonicalUrl: `https://www.facebook.com/reel/${fm[1]}/` };
        }
        if ((fm = /^\/groups\/([^/]+)\/(?:videos|posts|permalink)\/([A-Za-z0-9_-]{5,64})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'group-video', id: fm[2], url: `https://www.facebook.com${p}`, canonicalUrl: `https://www.facebook.com${p}` };
        }
        if ((fm = /^\/([^/]+)\/posts\/([A-Za-z0-9_-]{5,80})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'post', id: fm[2], url: `https://www.facebook.com${p}`, canonicalUrl: `https://www.facebook.com${p}` };
        }
        if (/^\/video\.php$/i.test(p) && (qp.get('v') || qp.get('id'))) {
          const vid = String(qp.get('v') || qp.get('id')).replace(/[^A-Za-z0-9_-]/g, '');
          if (vid) return { platform: 'facebook', verified: true, kind: 'video', id: vid, url: `https://www.facebook.com/watch/?v=${vid}`, canonicalUrl: `https://www.facebook.com/watch/?v=${vid}` };
        }
        if (/^\/video\/embed\/?$/i.test(p) && qp.get('video_id')) {
          const vid = String(qp.get('video_id')).replace(/[^A-Za-z0-9_-]/g, '');
          if (vid) return { platform: 'facebook', verified: true, kind: 'embed', id: vid, url: `https://www.facebook.com/watch/?v=${vid}`, canonicalUrl: `https://www.facebook.com/watch/?v=${vid}` };
        }
        if (/^\/(?:story|permalink)\.php$/i.test(p) && qp.get('story_fbid')) {
          const sid = String(qp.get('story_fbid')).replace(/[^A-Za-z0-9_-]/g, '');
          const oid = String(qp.get('id') || '').replace(/[^A-Za-z0-9_-]/g, '');
          const can = `https://www.facebook.com${p}?story_fbid=${encodeURIComponent(sid)}${oid ? '&id=' + encodeURIComponent(oid) : ''}`;
          return { platform: 'facebook', verified: true, kind: 'story', id: sid, url: can, canonicalUrl: can };
        }
        if (/^\/photo(?:\.php)?\/?$/i.test(p) && qp.get('fbid')) {
          const fbid = String(qp.get('fbid')).replace(/[^A-Za-z0-9_-]/g, '');
          if (fbid) return { platform: 'facebook', verified: true, kind: 'photo', id: fbid, url: `https://www.facebook.com/photo/?fbid=${encodeURIComponent(fbid)}`, canonicalUrl: `https://www.facebook.com/photo/?fbid=${encodeURIComponent(fbid)}` };
        }
        if ((fm = /^\/live\/(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'facebook', verified: true, kind: 'live', id: fm[1], url: `https://www.facebook.com/watch/live/?v=${fm[1]}`, canonicalUrl: `https://www.facebook.com/watch/live/?v=${fm[1]}` };
        }
        if (/^\/profile\.php$/i.test(p) && qp.get('v')) {
          const vid = String(qp.get('v')).replace(/[^A-Za-z0-9_-]/g, '');
          if (vid) return { platform: 'facebook', verified: true, kind: 'video', id: vid, url: `https://www.facebook.com/watch/?v=${vid}`, canonicalUrl: `https://www.facebook.com/watch/?v=${vid}` };
        }
        return null;
      },
    },
    instagram: {
      id: 'instagram',
      label: 'Instagram',
      referer: 'https://www.instagram.com/',
      verifyHost: smIsIgHost,
      parse(u) {
        const p = u.pathname || '/';
        let im;
        if ((im = /^\/(?:reel|reels)\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
          return { platform: 'instagram', verified: true, kind: 'reel', id: im[1], url: `https://www.instagram.com/reel/${im[1]}/`, canonicalUrl: `https://www.instagram.com/reel/${im[1]}/` };
        }
        if ((im = /^\/p\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
          return { platform: 'instagram', verified: true, kind: 'post', id: im[1], url: `https://www.instagram.com/p/${im[1]}/`, canonicalUrl: `https://www.instagram.com/p/${im[1]}/` };
        }
        if ((im = /^\/tv\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
          return { platform: 'instagram', verified: true, kind: 'tv', id: im[1], url: `https://www.instagram.com/tv/${im[1]}/`, canonicalUrl: `https://www.instagram.com/tv/${im[1]}/` };
        }
        if ((im = /^\/share\/(?:(reel|p)\/)?([A-Za-z0-9_-]{5,64})\/?$/i.exec(p))) {
          const sub = im[1] ? im[1].toLowerCase() + '/' : '';
          return { platform: 'instagram', verified: true, kind: im[1] === 'reel' ? 'reel' : 'share', id: im[2], url: `https://www.instagram.com/share/${sub}${im[2]}/`, canonicalUrl: `https://www.instagram.com/share/${sub}${im[2]}/` };
        }
        if ((im = /^\/([A-Za-z0-9._]{1,35})\/(reel|p)\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
          const kind = im[2].toLowerCase();
          return { platform: 'instagram', verified: true, kind, id: im[3], url: `https://www.instagram.com/${im[1]}/${kind}/${im[3]}/`, canonicalUrl: `https://www.instagram.com/${kind}/${im[3]}/` };
        }
        if ((im = /^\/stories\/([A-Za-z0-9._]{1,35})\/(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'instagram', verified: true, kind: 'story', id: im[2], url: `https://www.instagram.com/stories/${im[1]}/${im[2]}/`, canonicalUrl: `https://www.instagram.com/stories/${im[1]}/${im[2]}/` };
        }
        if ((im = /^\/reels\/audio\/(\d{5,30})\/?$/i.exec(p))) {
          return { platform: 'instagram', verified: true, kind: 'audio', id: im[1], url: `https://www.instagram.com/reels/audio/${im[1]}/`, canonicalUrl: `https://www.instagram.com/reels/audio/${im[1]}/` };
        }
        return null;
      },
    },
  });

  function routeSocialVideoUrl(raw) {
    let s = String(raw || '').trim();
    if (!s || s.length > 2048) return null;
    if (SM_YT_ID_RE.test(s)) {
      return { platform: 'youtube', verified: true, kind: 'video', id: s, url: `https://www.youtube.com/watch?v=${s}`, canonicalUrl: `https://www.youtube.com/watch?v=${s}` };
    }
    if (/^(?:javascript|data|vbscript|file|blob):/i.test(s)) return null;
    if (!/^https?:\/\//i.test(s)) {
      if (/^(?:www\.|m\.|mbasic\.|web\.|touch\.|mobile\.|business\.|music\.|gaming\.|studio\.|kids\.|tv\.|l\.|lm\.|dd|kk|vx)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be|facebook\.com|fb\.watch|fb\.gg|fb\.me|instagram\.com|instagr\.am|ddinstagram\.com|kkinstagram\.com|vxinstagram\.com)\//i.test(s)) {
        s = 'https://' + s;
      } else {
        return null;
      }
    }
    let u = null;
    for (let hop = 0; hop < 3; hop++) {
      try {
        u = new URL(s);
      } catch (e) {
        return null;
      }
      if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return null;
      const h = u.hostname.toLowerCase();
      if (smIsIpOrLocal(h)) return null;
      const p = u.pathname || '/';
      if ((h === 'l.facebook.com' || h === 'lm.facebook.com') && /^\/l\.php$/i.test(p)) {
        const inner = u.searchParams.get('u');
        if (inner) { s = inner; continue; }
      }
      if (smIsFbHost(h) && /^\/plugins\/video\.php$/i.test(p)) {
        const inner = u.searchParams.get('href');
        if (inner) { s = inner; continue; }
      }
      if (smIsYtHost(h) && /^\/attribution_link$/i.test(p)) {
        const inner = u.searchParams.get('u');
        if (inner) {
          const dec = smSafeDecode(inner);
          s = dec.startsWith('/') ? 'https://www.youtube.com' + dec : dec;
          continue;
        }
      }
      if (smIsYtHost(h) && /^\/redirect$/i.test(p)) {
        const inner = u.searchParams.get('q');
        if (inner) { s = inner; continue; }
      }
      if (smIsYtHost(h) && /^\/oembed$/i.test(p)) {
        const inner = u.searchParams.get('url');
        if (inner) { s = inner; continue; }
      }
      break;
    }
    if (!u) return null;
    const h = u.hostname.toLowerCase();
    for (const adapter of Object.values(SOCIAL_ADAPTERS)) {
      if (adapter.verifyHost(h)) {
        return adapter.parse(u);
      }
    }
    return null;
  }

  function parseSocialVideoUrl(raw) {
    return routeSocialVideoUrl(raw);
  }

  function detectAvailableFormats(j) {
    const rawList = Array.isArray(j && j.formats) ? j.formats : [];
    const safeList = [];
    const resSet = new Set();
    let bestMuxed = null;
    let bestVideo = null;
    let bestAudio = null;
    for (const f of rawList) {
      if (!f || !f.url || !isSafeSocialCdnUrl(f.url)) continue;
      const ext = String(f.ext || '').toLowerCase();
      const proto = String(f.protocol || '').toLowerCase();
      const hasV = f.vcodec && f.vcodec !== 'none';
      const hasA = f.acodec && f.acodec !== 'none';
      const isHls = /m3u8/i.test(proto) || ext === 'm3u8';
      const isDash = /dash|mpd/i.test(proto) || ext === 'mpd';
      const streamType = isHls ? 'hls' : (isDash ? 'dash' : (hasV && hasA ? 'muxed' : (hasV ? 'video' : (hasA ? 'audio' : 'unknown'))));
      if (streamType === 'unknown') continue;
      const height = Math.max(0, Math.floor(Number(f.height) || 0));
      const width = Math.max(0, Math.floor(Number(f.width) || 0));
      const tbr = Number(f.tbr) || 0;
      const abr = Number(f.abr) || 0;
      const entry = {
        formatId: String(f.format_id || ''),
        ext: isHls ? 'm3u8' : (isDash ? 'mpd' : (ext || 'mp4')),
        protocol: proto || 'https',
        streamType,
        width,
        height,
        fps: Number(f.fps) || 0,
        vcodec: hasV ? String(f.vcodec) : '',
        acodec: hasA ? String(f.acodec) : '',
        tbr,
        abr,
        filesize: Number(f.filesize || f.filesize_approx) || 0,
        _url: String(f.url),
        _headers: f.http_headers || null,
      };
      safeList.push(entry);
      if (hasV && height > 0) resSet.add(height);
      if (streamType === 'muxed' || streamType === 'hls') {
        if (!bestMuxed || height > bestMuxed.height || (height === bestMuxed.height && tbr > bestMuxed.tbr)) {
          bestMuxed = entry;
        }
      } else if (streamType === 'video') {
        if (!bestVideo || height > bestVideo.height || (height === bestVideo.height && tbr > bestVideo.tbr)) {
          bestVideo = entry;
        }
      } else if (streamType === 'audio') {
        if (!bestAudio || abr > bestAudio.abr || (abr === bestAudio.abr && tbr > bestAudio.tbr)) {
          bestAudio = entry;
        }
      }
    }
    const availableResolutions = Array.from(resSet).sort((a, b) => b - a);
    const strip = (e) => e ? {
      formatId: e.formatId,
      ext: e.ext,
      protocol: e.protocol,
      streamType: e.streamType,
      width: e.width,
      height: e.height,
      fps: e.fps,
      vcodec: e.vcodec,
      acodec: e.acodec,
      tbr: Math.round(e.tbr || 0),
      abr: Math.round(e.abr || 0),
      filesize: e.filesize,
    } : null;
    return {
      formats: safeList.slice(0, 60).map(strip),
      availableResolutions,
      bestMuxed: strip(bestMuxed),
      bestVideo: strip(bestVideo),
      bestAudio: strip(bestAudio),
      hasSeparateAudio: Boolean(!bestMuxed && bestVideo && bestAudio) || Boolean(bestAudio && bestVideo && bestVideo.height > (bestMuxed ? bestMuxed.height : 0)),
      _raw: { safeList, bestMuxed, bestVideo, bestAudio },
    };
  }

  function isSafeSocialCdnUrl(raw) {
    try {
      const u = new URL(String(raw || ''));
      if (u.protocol !== 'https:' || u.username || u.password) return false;
      const h = u.hostname.toLowerCase();
      if (smIsIpOrLocal(h)) return false;
      return (
        h === 'fbcdn.net' || h.endsWith('.fbcdn.net') ||
        h === 'fbsbx.com' || h.endsWith('.fbsbx.com') ||
        h === 'cdninstagram.com' || h.endsWith('.cdninstagram.com') ||
        h === 'facebook.com' || h.endsWith('.facebook.com') ||
        h === 'instagram.com' || h.endsWith('.instagram.com') ||
        h === 'googlevideo.com' || h.endsWith('.googlevideo.com') ||
        h === 'youtube.com' || h.endsWith('.youtube.com')
      );
    } catch (e) {
      return false;
    }
  }

  function validateSocialTarget(query) {
    const rawUrl = String((query && query.url) || '').trim();
    if (!rawUrl) throw Object.assign(new Error('Missing url parameter'), { status: 400 });
    const parsed = routeSocialVideoUrl(rawUrl);
    if (!parsed || !parsed.verified) {
      throw Object.assign(new Error('Unsupported link. Paste a verified YouTube, Facebook, or Instagram video link.'), { status: 400 });
    }
    return parsed;
  }

  async function resolveSocialMediaOnce(target) {
    const args = ['--no-warnings', '--no-playlist', '-J', '--', target.canonicalUrl || target.url];
    const { stdout } = await ytdlp(args, { cookies: false, lane: 'video' });
    const j = JSON.parse(stdout);
    const detected = detectAvailableFormats(j);
    const chosen = detected._raw.bestMuxed || detected._raw.bestVideo || detected._raw.safeList[0] || null;
    const directCandidate = j && j.url && isSafeSocialCdnUrl(j.url) ? String(j.url) : '';
    const streamUrlDirect = directCandidate || (chosen ? chosen._url : '');
    if (!streamUrlDirect || !isSafeSocialCdnUrl(streamUrlDirect)) {
      throw Object.assign(new Error('No playable stream URL found for this link.'), { status: 502 });
    }
    const upstream = (chosen && chosen._headers) || j.http_headers || {};
    const adapter = SOCIAL_ADAPTERS[target.platform];
    const referer = adapter ? adapter.referer : 'https://www.youtube.com/';
    const headers = {
      'Accept-Encoding': 'identity',
      'User-Agent': upstream['User-Agent'] || SM_UA,
      Referer: upstream.Referer || upstream.referer || referer,
      Accept: upstream.Accept || '*/*',
    };
    if (upstream['Accept-Language']) headers['Accept-Language'] = upstream['Accept-Language'];
    const ttl = Math.max(1, Math.min(20, Number(settings.streamCacheMinutes) || 12)) * 60000;
    const platLabel = adapter ? adapter.label : 'Video';
    const audioCandidate = detected._raw.bestAudio && isSafeSocialCdnUrl(detected._raw.bestAudio._url)
      ? detected._raw.bestAudio._url
      : '';
    return {
      id: `${target.platform}_${String(j.id || target.id || Date.now()).replace(/[^A-Za-z0-9_-]/g, '')}`,
      platform: target.platform,
      kind: target.kind,
      url: target.canonicalUrl || target.url,
      title: String(j.title || j.fulltitle || `${platLabel} Video`).slice(0, 220),
      caption: String(j.description || j.title || '').slice(0, 400),
      author: String(j.uploader_id || j.uploader || j.channel || platLabel).replace(/^@+/, '').slice(0, 80),
      authorName: String(j.uploader || j.channel || platLabel).slice(0, 100),
      thumb: safeHttpsUrl(j.thumbnail || ''),
      duration: Math.max(0, Math.floor(Number(j.duration) || 0)),
      views: Math.max(0, Number(j.view_count) || 0),
      likes: Math.max(0, Number(j.like_count) || 0),
      width: Number((chosen && chosen.width) || j.width) || 0,
      height: Number((chosen && chosen.height) || j.height) || 0,
      size: Number((chosen && chosen.filesize) || j.filesize || j.filesize_approx) || 0,
      streamType: chosen ? chosen.streamType : 'muxed',
      formats: detected.formats,
      availableResolutions: detected.availableResolutions,
      bestMuxed: detected.bestMuxed,
      bestVideo: detected.bestVideo,
      bestAudio: detected.bestAudio,
      hasSeparateAudio: Boolean(audioCandidate && (!detected._raw.bestMuxed || (chosen && chosen.streamType === 'video'))),
      _rawFormats: detected._raw.safeList,
      streamUrlDirect,
      audioUrlDirect: audioCandidate,
      headers,
      exp: Math.min(Date.now() + ttl, extractMediaExpiry(streamUrlDirect)),
    };
  }

  function pickSocialStreamUrl(data, opts) {
    opts = opts || {};
    if (opts.track === 'audio') {
      return data.audioUrlDirect || data.streamUrlDirect;
    }
    const list = Array.isArray(data._rawFormats) ? data._rawFormats : [];
    const reqFmt = String(opts.formatId || '').trim();
    if (reqFmt) {
      const exact = list.find((f) => f && f.formatId === reqFmt && isSafeSocialCdnUrl(f._url));
      if (exact) return { url: exact._url, streamType: exact.streamType, height: exact.height };
    }
    const reqH = Math.floor(Number(opts.height) || 0);
    if (reqH > 0 && list.length) {
      // Score across BOTH muxed/hls and video-only streams so a 360p muxed stream NEVER discards 720p/1080p/4K streams.
      const validPool = list.filter((f) => (f.streamType === 'muxed' || f.streamType === 'hls' || f.streamType === 'video') && f.height > 0 && isSafeSocialCdnUrl(f._url));
      if (validPool.length) {
        const isMuxed = (f) => (f.streamType === 'muxed' || f.streamType === 'hls') ? 1 : 0;
        const atOrBelow = validPool.filter((f) => f.height <= reqH).sort((a, b) => (b.height - a.height) || (isMuxed(b) - isMuxed(a)) || (b.tbr - a.tbr));
        const pick = atOrBelow[0] || validPool.slice().sort((a, b) => (a.height - b.height) || (isMuxed(b) - isMuxed(a)) || (b.tbr - a.tbr))[0];
        if (pick) return { url: pick._url, streamType: pick.streamType, height: pick.height };
      }
    }
    return { url: data.streamUrlDirect, streamType: data.streamType || 'muxed', height: data.height || 0 };
  }

  async function resolveSocialMedia(target, force = false) {
    const key = `${target.platform}:${target.canonicalUrl || target.url}`;
    if (!force) {
      const hit = cacheGetFresh(smCache, key, SM_MAX_CACHE, 10000);
      if (hit) return { data: hit, cached: true };
      const bad = cacheGetFresh(smFailures, key, SM_MAX_FAIL, 0);
      if (bad) throw Object.assign(new Error(bad.message), { status: bad.status || 502 });
    } else {
      smCache.delete(key);
      smFailures.delete(key);
    }
    if (smPending.has(key)) return smPending.get(key);
    const task = (async () => {
      try {
        const data = await resolveSocialMediaOnce(target);
        lruSet(smCache, key, data, SM_MAX_CACHE);
        return { data, cached: false };
      } catch (e) {
        let message = smScrub(e && e.message ? e.message : 'Unable to resolve video link');
        const status = (e && e.status) || 502;
        if (/private|log in|login|sign in|cookies/i.test(message)) {
          message = `This ${target.platform} video is private or requires login on that platform.`;
        } else if (/drm|protected|copyright/i.test(message)) {
          message = `This ${target.platform} video is protected and cannot be played externally.`;
        }
        lruSet(smFailures, key, { message, status, exp: Date.now() + 60000 }, SM_MAX_FAIL);
        throw Object.assign(new Error(message), { status });
      }
    })().finally(() => smPending.delete(key));
    smPending.set(key, task);
    return task;
  }

  async function openSocialMediaStream(v, rangeHeader, signal, overrideUrl) {
    const startUrl = overrideUrl || v.streamUrlDirect;
    if (!isSafeSocialCdnUrl(startUrl)) {
      throw Object.assign(new Error('Blocked unsafe upstream media host'), { status: 403 });
    }
    const reqHeaders = { ...v.headers };
    if (rangeHeader && /^bytes=\d+-\d*$/.test(rangeHeader)) reqHeaders.Range = rangeHeader;
    let currentUrl = startUrl;
    let r;
    for (let hop = 0; hop < 4; hop++) {
      r = await fetchFn(currentUrl, { headers: reqHeaders, redirect: 'manual', signal, dispatcher });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get('location');
        if (r.body) await r.body.cancel().catch(() => {});
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        if (!isSafeSocialCdnUrl(nextUrl)) {
          throw Object.assign(new Error('Blocked unsafe media redirect'), { status: 403 });
        }
        try {
          if (new URL(nextUrl).hostname !== new URL(currentUrl).hostname) delete reqHeaders.Cookie;
        } catch (e) {}
        currentUrl = nextUrl;
        continue;
      }
      break;
    }
    if (r && (r.status === 200 || r.status === 206)) {
      const headers = {
        'Content-Type': r.headers.get('content-type') || 'video/mp4',
        'Accept-Ranges': r.headers.get('accept-ranges') || 'bytes',
      };
      const cl = r.headers.get('content-length');
      const cr = r.headers.get('content-range');
      if (cl) headers['Content-Length'] = cl;
      if (cr) headers['Content-Range'] = cr;
      return { status: r.status, headers, stream: Readable.fromWeb(r.body) };
    }
    if (r && r.body) await r.body.cancel().catch(() => {});
    const e = new Error('Media server replied ' + (r ? r.status : 'error'));
    e.upstream = r ? r.status : 502;
    throw e;
  }

  function publicSocialMeta(v, cached) {
    const encUrl = encodeURIComponent(v.url);
    return {
      id: v.id,
      platform: v.platform,
      verified: true,
      kind: v.kind,
      url: v.url,
      title: v.title,
      caption: v.caption,
      author: v.author,
      authorName: v.authorName,
      thumb: v.thumb,
      duration: v.duration,
      views: v.views,
      likes: v.likes,
      width: v.width,
      height: v.height,
      size: v.size,
      streamType: v.streamType || 'muxed',
      availableResolutions: Array.isArray(v.availableResolutions) ? v.availableResolutions : [],
      formats: Array.isArray(v.formats) ? v.formats : [],
      hasSeparateAudio: Boolean(v.hasSeparateAudio),
      streamUrl: `/api/media/stream?url=${encUrl}`,
      audioStreamUrl: v.audioUrlDirect ? `/api/media/stream?url=${encUrl}&track=audio` : '',
      downloadMp4Url: `/api/media/download?url=${encUrl}&type=mp4`,
      downloadMp3Url: `/api/media/download?url=${encUrl}&type=mp3`,
      cached: Boolean(cached),
    };
  }

  app.get('/api/media/resolve', requireAuth, async (req, res) => {
    try {
      if (!smAllowRate(req, 'media_resolve', 30)) return fail(res, new Error('Too many requests. Please wait a moment.'), 429);
      const target = validateSocialTarget(req.query);
      if (target.platform === 'youtube' && (target.kind === 'video' || target.kind === 'short' || target.kind === 'live') && req.query.formats !== '1') {
        return res.json({
          ok: true,
          parsed: target,
          item: {
            id: target.id,
            platform: 'youtube',
            verified: true,
            kind: target.kind,
            url: target.canonicalUrl,
            title: `YouTube Video (${target.id})`,
            author: 'YouTube',
            thumb: `https://i.ytimg.com/vi/${encodeURIComponent(target.id)}/hqdefault.jpg`,
          },
        });
      }
      const { data, cached } = await resolveSocialMedia(target, req.query.force === '1');
      if (logActivity) logActivity(req, req.user, 'media_resolve', `${target.platform}:${target.id || 'url'}`);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, parsed: target, item: publicSocialMeta(data, cached) });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.get('/api/media/formats', requireAuth, async (req, res) => {
    try {
      if (!smAllowRate(req, 'media_formats', 20)) return fail(res, new Error('Too many requests. Please wait a moment.'), 429);
      const target = validateSocialTarget(req.query);
      const { data, cached } = await resolveSocialMedia(target, req.query.force === '1');
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        parsed: target,
        title: data.title,
        thumb: data.thumb,
        duration: data.duration,
        availableResolutions: data.availableResolutions || [],
        formats: data.formats || [],
        bestMuxed: data.bestMuxed || null,
        bestVideo: data.bestVideo || null,
        bestAudio: data.bestAudio || null,
        hasSeparateAudio: Boolean(data.hasSeparateAudio),
        streamUrl: `/api/media/stream?url=${encodeURIComponent(data.url)}`,
        audioStreamUrl: data.audioUrlDirect ? `/api/media/stream?url=${encodeURIComponent(data.url)}&track=audio` : '',
        cached: Boolean(cached),
      });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.head('/api/media/stream', requireAuth, async (req, res) => {
    try {
      const target = validateSocialTarget(req.query);
      const { data } = await resolveSocialMedia(target, false);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', req.query.track === 'audio' ? 'audio/mp4' : 'video/mp4');
      if (data.size > 0 && req.query.track !== 'audio') res.setHeader('Content-Length', String(data.size));
      res.setHeader('X-Media-Platform', target.platform);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).end();
    } catch (e) {
      if (!res.headersSent) res.sendStatus(e.status || 502);
    }
  });

  app.get('/api/media/stream', requireAuth, async (req, res) => {
    try {
      const target = validateSocialTarget(req.query);
      const streamOpts = { track: req.query.track, formatId: req.query.format_id, height: req.query.h };
      const pKey = `${target.platform}:${target.id || target.url}:${streamOpts.track || 'mux'}:${streamOpts.height || DEFAULT_VIDEO_HEIGHT}`;
      const rng = parseStartZeroRange(req.headers.range);
      const cachedHead = rng ? prefetchStore.get(pKey) : null;
      if (cachedHead && cachedHead.expiresAt > Date.now() && cachedHead.buf && cachedHead.buf.length > 0) {
        const end = rng.end !== null ? Math.min(rng.end, cachedHead.buf.length - 1) : (cachedHead.buf.length - 1);
        const slice = cachedHead.buf.subarray(0, end + 1);
        res.status(206);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', cachedHead.contentType || (streamOpts.track === 'audio' ? 'audio/mp4' : 'video/mp4'));
        res.setHeader('Content-Length', String(slice.length));
        if (cachedHead.totalSize > 0) res.setHeader('Content-Range', `bytes 0-${end}/${cachedHead.totalSize}`);
        res.setHeader('X-Prefetch-Hit', '10s');
        res.setHeader('X-Media-Platform', target.platform);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        return res.end(slice);
      }
      const signal = abortOnClose(res);
      let { data } = await resolveSocialMedia(target, false);
      let picked = pickSocialStreamUrl(data, streamOpts);
      let overrideUrl = typeof picked === 'string' ? picked : picked.url;
      let media;
      try {
        media = await openSocialMediaStream(data, req.headers.range, signal, overrideUrl);
      } catch (e) {
        if (e.upstream === 403 || e.upstream === 410) {
          ({ data } = await resolveSocialMedia(target, true));
          picked = pickSocialStreamUrl(data, streamOpts);
          overrideUrl = typeof picked === 'string' ? picked : picked.url;
          media = await openSocialMediaStream(data, req.headers.range, signal, overrideUrl);
        } else {
          throw e;
        }
      }
      if (logActivity) logActivity(req, req.user, 'media_stream', `${target.platform}:${target.id || 'url'}`);
      sendDirectFast(res, media, {
        'Cache-Control': 'no-store',
        'X-Media-Platform': target.platform,
        'X-Stream-Type': (typeof picked === 'object' && picked.streamType) || data.streamType || 'muxed',
        'X-Content-Type-Options': 'nosniff',
      });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.get('/api/video/prefetch-status', requireAuth, (req, res) => {
    prunePrefetchStore();
    const items = [];
    for (const [key, val] of prefetchStore) {
      items.push({
        key,
        seconds: val.seconds || NEXT_PREFETCH_SEC,
        bytes: val.buf ? val.buf.length : 0,
        mode: val.mode || 'range-10s',
        height: val.height || DEFAULT_VIDEO_HEIGHT,
      });
    }
    res.json({
      ok: true,
      defaultHeight: DEFAULT_VIDEO_HEIGHT,
      fallbackHeight: FALLBACK_VIDEO_HEIGHT,
      bufferSeconds: NEXT_PREFETCH_SEC,
      count: items.length,
      items,
    });
  });

  app.post('/api/video/prefetch-next', requireAuth, async (req, res) => {
    try {
      const b = req.body || {};
      const nextId = String(b.nextId || b.id || '').trim();
      const nextUrl = String(b.nextUrl || b.url || '').trim();
      const reqHeight = clampHeight(b.height || DEFAULT_VIDEO_HEIGHT);
      const duration = Math.max(0, Number(b.duration) || 0);
      if (!nextId && !nextUrl) return res.status(400).json({ error: 'Missing nextId or nextUrl' });

      // YouTube ID: keep yt-dlp video streaming disabled; only warm real-time Client API links/meta.
      if (nextId && ID_RE.test(nextId) && (!nextUrl || /youtube\.com|youtu\.be/i.test(nextUrl))) {
        const key = `youtube:${nextId}:${reqHeight}`;
        prunePrefetchStore();
        const links = ytClientLinks(nextId);
        prefetchStore.set(key, {
          key,
          mode: 'youtube-client-api',
          seconds: NEXT_PREFETCH_SEC,
          height: reqHeight,
          buf: null,
          links,
          expiresAt: Date.now() + NEXT_PREFETCH_TTL_MS,
        });
        return res.json({
          ok: true,
          preloaded: true,
          mode: 'youtube-client-api',
          id: nextId,
          height: reqHeight,
          seconds: NEXT_PREFETCH_SEC,
          maxBytes: 0,
          links,
        });
      }

      // Direct / Social media URL: strictly prefetch at most the first 10 seconds via HTTP Range.
      const target = validateSocialTarget({ url: nextUrl || nextId, platform: b.platform });
      const streamOpts = { track: b.track, formatId: b.format_id, height: reqHeight };
      const pKey = `${target.platform}:${target.id || target.url}:${streamOpts.track || 'mux'}:${reqHeight}`;
      prunePrefetchStore();
      const existing = prefetchStore.get(pKey);
      if (existing && existing.expiresAt > Date.now() && existing.buf) {
        return res.json({
          ok: true,
          preloaded: true,
          cached: true,
          mode: 'range-10s',
          height: reqHeight,
          seconds: NEXT_PREFETCH_SEC,
          bytes: existing.buf.length,
        });
      }
      if (prefetchPending.has(pKey)) {
        const out = await prefetchPending.get(pKey);
        return res.json(out);
      }

      const job = (async () => {
        const { data } = await resolveSocialMedia(target, false);
        const picked = pickSocialStreamUrl(data, streamOpts);
        const overrideUrl = typeof picked === 'string' ? picked : picked.url;
        const budget = estimateTenSecBytes({ size: data.size, duration: duration || data.duration || 0, height: reqHeight });
        const ac = new AbortController();
        const timer = setTimeout(() => { try { ac.abort(); } catch (e) {} }, 10000);
        try {
          const media = await openSocialMediaStream(data, `bytes=0-${budget - 1}`, ac.signal, overrideUrl);
          const chunks = [];
          let total = 0;
          const reader = media.body && typeof media.body.getReader === 'function' ? media.body.getReader() : null;
          if (reader) {
            while (total < budget) {
              const { done, value } = await reader.read();
              if (done || !value) break;
              const need = budget - total;
              const part = value.byteLength > need ? value.subarray(0, need) : value;
              chunks.push(Buffer.from(part));
              total += part.byteLength;
              if (total >= budget) { try { reader.cancel(); } catch (e) {} break; }
            }
          } else if (media.body && typeof media.body[Symbol.asyncIterator] === 'function') {
            for await (const chunk of media.body) {
              const bChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
              const need = budget - total;
              if (need <= 0) break;
              chunks.push(bChunk.length > need ? bChunk.subarray(0, need) : bChunk);
              total += Math.min(bChunk.length, need);
              if (total >= budget) break;
            }
          }
          const buf = Buffer.concat(chunks, total);
          const cr = media.headers && typeof media.headers.get === 'function' ? media.headers.get('content-range') : '';
          const mSize = cr && /\/(\d+)$/.exec(cr);
          const totalSize = mSize ? Number(mSize[1]) : (Number(data.size) || 0);
          const contentType = (media.headers && typeof media.headers.get === 'function' && media.headers.get('content-type')) || 'video/mp4';
          prefetchStore.set(pKey, {
            key: pKey,
            mode: 'range-10s',
            seconds: NEXT_PREFETCH_SEC,
            height: reqHeight,
            buf,
            totalSize,
            contentType,
            expiresAt: Date.now() + NEXT_PREFETCH_TTL_MS,
          });
          return {
            ok: true,
            preloaded: true,
            cached: false,
            mode: 'range-10s',
            height: reqHeight,
            seconds: NEXT_PREFETCH_SEC,
            bytes: buf.length,
            budgetBytes: budget,
          };
        } finally {
          clearTimeout(timer);
        }
      })();
      prefetchPending.set(pKey, job);
      try {
        const result = await job;
        return res.json(result);
      } finally {
        prefetchPending.delete(pKey);
      }
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  app.get('/api/media/download', requireAuth, async (req, res) => {
    try {
      const target = validateSocialTarget(req.query);
      const type = String(req.query.type || 'mp4').toLowerCase() === 'mp3' ? 'mp3' : 'mp4';
      const signal = abortOnClose(res);
      const streamOpts = { formatId: req.query.format_id, height: req.query.h };
      let { data } = await resolveSocialMedia(target, false);
      let picked = pickSocialStreamUrl(data, streamOpts);
      let overrideUrl = typeof picked === 'string' ? picked : picked.url;
      let media;
      try {
        media = await openSocialMediaStream(data, null, signal, overrideUrl);
      } catch (e) {
        if (e.upstream === 403 || e.upstream === 410) {
          ({ data } = await resolveSocialMedia(target, true));
          picked = pickSocialStreamUrl(data, streamOpts);
          overrideUrl = typeof picked === 'string' ? picked : picked.url;
          media = await openSocialMediaStream(data, null, signal, overrideUrl);
        } else {
          throw e;
        }
      }
      const baseTitle = req.query.title || data.title || `${target.platform}-${target.id || 'video'}`;
      const name = safeName(baseTitle);
      if (logActivity) logActivity(req, req.user, 'media_download', `${target.platform}:${target.id || 'url'} ${type}`);
      if (type === 'mp3') {
        const allowed = Array.isArray(settings.mp3Bitrates) && settings.mp3Bitrates.length ? settings.mp3Bitrates.map(Number) : [128, 192, 320];
        const reqKbps = Number(req.query.kbps);
        const kbps = allowed.includes(reqKbps) ? reqKbps : 192;
        if (typeof sendFfmpeg === 'function') {
          return sendFfmpeg(res, { hls: false, headers: data.headers, url: overrideUrl }, media, ['-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-f', 'mp3'], {
            'Content-Type': 'audio/mpeg',
            'Content-Disposition': attachment(name, 'mp3'),
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
        }
        return sendMediaMp3(res, media, name, kbps, signal);
      }
      sendDirectFast(res, media, {
        'Content-Type': 'video/mp4',
        'Content-Disposition': attachment(name, 'mp4'),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
    } catch (e) {
      fail(res, e, e.status || 502);
    }
  });

  return {
    warmVideoMeta,
    warmShortsPool,
    estimateTenSecBytes,
    SOCIAL_ADAPTERS,
    routeSocialVideoUrl,
    parseSocialVideoUrl,
    detectAvailableFormats,
    isSafeSocialCdnUrl,
    getCacheSize: () => cache.size,
    getPrefetchCount: () => prefetchStore.size,
    getShortsPoolSize: () => shortsPool.items.length,
    getShortsLiveCount: () => shortsPool.liveItems.length,
    getSocialCacheSize: () => smCache.size,
  };
};