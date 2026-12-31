(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) root.ATEffects = api;
  if (typeof window !== 'undefined') window.ATEffects = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function createEffectsModule() {
  'use strict';

  /**
   * SocialTube Smart SVG Text Effects (/effect.js)
   * -------------------------------------------------------------------------
   * Standalone UMD module (Node.js + Browser) providing:
   *   - 30 refined, non-cluttered text effects across 6 categories (+6 legacy aliases)
   *   - Crisp vector SVG shapes for every effect (including Love, Star, Pets, Nature, Fun, Magic)
   *   - Smart density scaling (2 / 3 / 4 subtle floating SVGs based on message length)
   *   - Gentle ambient GPU-friendly drift & restrained tap burst (respects reduced-motion)
   *   - Dedicated Express routes mounted via mountEffects(app, deps):
   *       GET  /effect.js
   *       GET  /api/effects
   *       GET  /api/effects/svg/:id
   *       GET  /api/effects/thread/:target
   *       POST /api/effects/thread
   */

  const SAFE_HEX_RE = /^#[0-9a-f]{3,8}$/i;
  const DEFAULT_COLOR = '#ffffff';

  function safeColor(c, fallback) {
    const s = String(c || '').trim();
    if (SAFE_HEX_RE.test(s)) return s;
    return fallback || DEFAULT_COLOR;
  }

  function clampSize(sz, lo, hi, fallback) {
    const n = Number(sz);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  }

  function escAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Crisp 24x24 vector path bodies (zero emoji glyphs).
  const SVG_PATHS = {
    // Utility sparkle accent for smart paired float
    twinkle: '<path d="M12 2.5l1.9 6.2 6.2 1.9-6.2 1.9-1.9 6.2-1.9-6.2-6.2-1.9 6.2-1.9z" fill="currentColor"/>',
    // Love (5)
    love: '<path d="M12 20.4c-.3 0-.6-.1-.8-.3-3.1-2.5-7.4-6-7.4-10.1A4.7 4.7 0 0 1 8.5 5.3c1.5 0 2.8.8 3.5 1.9.7-1.1 2-1.9 3.5-1.9a4.7 4.7 0 0 1 4.7 4.7c0 4.1-4.3 7.6-7.4 10.1-.2.2-.5.3-.8.3z" fill="currentColor"/><path d="M7.6 8.2a2.4 2.4 0 0 0-1.3 2.1" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.35" stroke-linecap="round"/>',
    kiss: '<path d="M3.2 12.2c2.2-1.8 4.4-3 6.2-3 1.2 0 1.9.8 2.6.8s1.4-.8 2.6-.8c1.8 0 4 1.2 6.2 3-1.6 2.8-4.8 4.8-8.8 4.8s-7.2-2-8.8-4.8z" fill="currentColor"/><path d="M5.4 12.2c2.1.6 4.4.8 6.6.8s4.5-.2 6.6-.8" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1.15" stroke-linecap="round"/>',
    cupid: '<path d="M12 19.6c-.2 0-.5-.1-.7-.2-2.7-2.2-6.1-5-6.1-8.3A3.8 3.8 0 0 1 9 7.3c1.2 0 2.3.6 3 1.6.7-1 1.8-1.6 3-1.6a3.8 3.8 0 0 1 3.8 3.8c0 3.3-3.4 6.1-6.1 8.3-.2.1-.5.2-.7.2z" fill="currentColor"/><path d="M4.2 17.8L19.6 5.4m0 0h-3.8m3.8 0v3.8M5.8 16.2l-1.9.1m1.9-.1l.1 1.9" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    hug: '<path d="M9.6 18.6c-2.2-1.8-5.1-4.2-5.1-7a3.2 3.2 0 0 1 5.1-2.5 3.2 3.2 0 0 1 5.1 2.5c0 2.8-2.9 5.2-5.1 7z" fill="currentColor"/><path d="M14.8 15.8c-.3-.2-.6-.5-.9-.8a4.8 4.8 0 0 0 2.6-3.7c0-1.6-1-2.9-2.5-3.2a3 3 0 0 1 5.3 1.9c0 2.3-2.5 4.2-4.5 5.8z" fill="currentColor" opacity=".72"/>',
    rose: '<path d="M12 13.5V21m0-4.2c1.8-.3 3.2-1.6 3.6-3.4-1.8.3-3.2 1.6-3.6 3.4zm0 1.4c-1.8-.3-3.2-1.6-3.6-3.4 1.8.3 3.2 1.6 3.6 3.4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 13.8a4.6 4.6 0 0 1-4.6-4.6c0-2.1 1.3-3.7 3.1-4.3.7-.3 1.1-.8 1.5-1.5.4.7.8 1.2 1.5 1.5 1.8.6 3.1 2.2 3.1 4.3A4.6 4.6 0 0 1 12 13.8z" fill="currentColor"/><path d="M9.6 8.2c.8-1 2.1-1.3 3.2-.8 1 .4 1.5 1.3 1.3 2.2-.2 1-1.1 1.6-2.1 1.6s-1.8-.7-1.8-1.5c0-.5.4-.9.9-.9" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.2" stroke-linecap="round"/>',
    // Sky (5)
    star: '<path d="M12 3.2l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.5l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor"/>',
    moon: '<path d="M15.8 14.9A6.9 6.9 0 0 1 9.1 5.4a7.3 7.3 0 1 0 9.5 9.5c-.9.2-1.8.2-2.8 0z" fill="currentColor"/><path d="M17.2 5.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" fill="currentColor" opacity=".82"/>',
    galaxy: '<circle cx="12" cy="12" r="4.8" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.2" ry="3.2" transform="rotate(-24 12 12)" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".82"/><circle cx="18.2" cy="6.2" r="1.15" fill="currentColor" opacity=".9"/>',
    rainbow: '<path d="M4 17a8 8 0 0 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7.2 17a4.8 4.8 0 0 1 9.6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".78"/><path d="M10.2 17a1.8 1.8 0 0 1 3.6 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>',
    bolt: '<path d="M13.4 2.8L5.4 13h5.4l-.8 8.2L18.6 10h-5.4z" fill="currentColor"/>',
    // Pets (5)
    pet: '<ellipse cx="12" cy="15.2" rx="4.2" ry="3.5" fill="currentColor"/><circle cx="7.4" cy="10.4" r="1.75" fill="currentColor"/><circle cx="10.4" cy="7.5" r="1.7" fill="currentColor"/><circle cx="13.8" cy="7.5" r="1.7" fill="currentColor"/><circle cx="16.7" cy="10.4" r="1.75" fill="currentColor"/>',
    cat: '<path d="M6.4 9.2L5.5 4.3l4.2 2.4a7.7 7.7 0 0 1 4.6 0l4.2-2.4-.9 4.9c.7 1 1.1 2.2 1.1 3.5 0 3.7-3 6.5-6.7 6.5s-6.7-2.8-6.7-6.5c0-1.3.4-2.5 1.1-3.5z" fill="currentColor"/><circle cx="9.6" cy="12.2" r="1" fill="rgba(15,23,42,.58)"/><circle cx="14.4" cy="12.2" r="1" fill="rgba(15,23,42,.58)"/><path d="M10.9 14.3l1.1.8 1.1-.8" fill="none" stroke="rgba(15,23,42,.58)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>',
    dog: '<path d="M7 9.4c-1.8-.4-3.1 1.1-2.8 3.2.2 1.5.9 2.9 1.7 3.2.7-1.4 1.1-3.5 1.1-6.4zm10 0c1.8-.4 3.1 1.1 2.8 3.2-.2 1.5-.9 2.9-1.7 3.2-.7-1.4-1.1-3.5-1.1-6.4z" fill="currentColor" opacity=".82"/><circle cx="12" cy="12.4" r="5.6" fill="currentColor"/><circle cx="9.8" cy="11.6" r=".95" fill="rgba(15,23,42,.55)"/><circle cx="14.2" cy="11.6" r=".95" fill="rgba(15,23,42,.55)"/><ellipse cx="12" cy="14" rx="1.4" ry=".95" fill="rgba(15,23,42,.62)"/>',
    bunny: '<ellipse cx="9.2" cy="7.2" rx="1.9" ry="4.5" transform="rotate(-10 9.2 7.2)" fill="currentColor"/><ellipse cx="14.8" cy="7.2" rx="1.9" ry="4.5" transform="rotate(10 14.8 7.2)" fill="currentColor"/><circle cx="12" cy="14.5" r="5.3" fill="currentColor"/><circle cx="10" cy="13.8" r=".9" fill="rgba(15,23,42,.52)"/><circle cx="14" cy="13.8" r=".9" fill="rgba(15,23,42,.52)"/><path d="M11.2 15.6h1.6" stroke="rgba(15,23,42,.52)" stroke-width="1.2" stroke-linecap="round"/>',
    panda: '<circle cx="6.8" cy="7.2" r="2.4" fill="currentColor"/><circle cx="17.2" cy="7.2" r="2.4" fill="currentColor"/><circle cx="12" cy="12.8" r="6.4" fill="currentColor"/><ellipse cx="9.4" cy="12.3" rx="1.6" ry="1.9" transform="rotate(-16 9.4 12.3)" fill="rgba(15,23,42,.68)"/><ellipse cx="14.6" cy="12.3" rx="1.6" ry="1.9" transform="rotate(16 14.6 12.3)" fill="rgba(15,23,42,.68)"/><circle cx="9.7" cy="12" r=".6" fill="#fff"/><circle cx="14.3" cy="12" r=".6" fill="#fff"/><ellipse cx="12" cy="15" rx="1.1" ry=".7" fill="rgba(15,23,42,.68)"/>',
    // Nature (5)
    fire: '<path d="M12.7 3.2c.4 2.6-1.1 4.1-2.1 5.3-1.4 1.6-2.8 3.2-2.8 5.8a4.8 4.8 0 0 0 9.6 0c0-3.2-1.9-5.7-3.6-7.7-.5-.6-.9-2-1.1-3.4z" fill="currentColor"/><path d="M12.3 18.2a2.2 2.2 0 0 1-2.2-2.2c0-1.4 1-2.3 2-3.3.9.9 2.3 2 2.3 3.3a2.2 2.2 0 0 1-2.1 2.2z" fill="rgba(255,255,255,.46)"/>',
    snow: '<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M12 3.2v17.6M4.4 7.6l15.2 8.8M19.6 7.6L4.4 16.4"/><path d="M10.1 5.2L12 7l1.9-1.8M10.1 18.8L12 17l1.9 1.8"/></g>',
    sakura: '<g fill="currentColor"><ellipse cx="12" cy="7.2" rx="2.7" ry="4" /><ellipse cx="16.6" cy="10.5" rx="2.7" ry="4" transform="rotate(72 16.6 10.5)"/><ellipse cx="14.8" cy="15.9" rx="2.7" ry="4" transform="rotate(144 14.8 15.9)"/><ellipse cx="9.2" cy="15.9" rx="2.7" ry="4" transform="rotate(216 9.2 15.9)"/><ellipse cx="7.4" cy="10.5" rx="2.7" ry="4" transform="rotate(288 7.4 10.5)"/></g><circle cx="12" cy="12" r="2" fill="rgba(255,255,255,.55)"/>',
    leaf: '<path d="M18.8 5.2C11.8 5 6.2 8.6 5.6 16.2c-.1.9-.3 1.7-.6 2.5l1.3.7c.7-.3 1.6-.6 2.7-.7 7.3-.7 10.5-6.2 9.8-13.5z" fill="currentColor"/><path d="M6.4 18.2c2.5-3.4 5.9-6.6 10.4-9.8" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.35" stroke-linecap="round"/>',
    wave: '<path d="M12 3.8c3.6 4.8 6.2 7.8 6.2 11a6.2 6.2 0 1 1-12.4 0c0-3.2 2.6-6.2 6.2-11z" fill="currentColor"/><path d="M9 14.8a3.2 3.2 0 0 0 2.8 2.9" fill="none" stroke="rgba(255,255,255,.48)" stroke-width="1.3" stroke-linecap="round"/>',
    // Fun (5)
    party: '<path d="M4.8 19.2L10 6.8l7.2 7.2-12.4 5.2z" fill="currentColor"/><path d="M14.6 5.6l1.1 2.2 2.2 1.1-2.2 1.1-1.1 2.2-1.1-2.2-2.2-1.1 2.2-1.1z" fill="currentColor" opacity=".88"/><circle cx="19" cy="14.5" r="1.2" fill="currentColor" opacity=".8"/>',
    cake: '<rect x="5" y="12.5" width="14" height="6.8" rx="2" fill="currentColor"/><path d="M5 14.8c1.4 1 2.8 1 4.2 0 1.4-1 2.8-1 4.2 0 1.4 1 2.8 1 5.6 0" fill="none" stroke="rgba(255,255,255,.48)" stroke-width="1.25" stroke-linecap="round"/><path d="M12 9.2v3.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 4.6c1.2 1.4 1.6 2.3 1.6 3.1a1.6 1.6 0 1 1-3.2 0c0-.8.4-1.7 1.6-3.1z" fill="currentColor" opacity=".9"/>',
    crown: '<path d="M4.4 17.6L3.2 8l5.1 3.7L12 5.4l3.7 6.3L20.8 8l-1.2 9.6a1.4 1.4 0 0 1-1.4 1.2H5.8a1.4 1.4 0 0 1-1.4-1.2z" fill="currentColor"/><path d="M7.2 16.2h9.6" stroke="rgba(255,255,255,.42)" stroke-width="1.2" stroke-linecap="round"/>',
    music: '<path d="M9.6 17.4V7.2l9.2-2.2v10.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.4" cy="17.4" r="2.6" fill="currentColor"/><circle cx="16.6" cy="15.2" r="2.6" fill="currentColor"/>',
    money: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.2v9.6m2.5-7.1c-.4-.9-1.3-1.4-2.5-1.4-1.4 0-2.4.7-2.4 1.8 0 2.5 5 1.1 5 3.8 0 1.1-1.1 1.9-2.6 1.9-1.3 0-2.2-.5-2.6-1.5" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
    // Magic (5)
    vault: '<rect x="5.4" y="10.4" width="13.2" height="9.4" rx="2.6" fill="currentColor"/><path d="M8.6 10.4V8.2a3.4 3.4 0 1 1 6.8 0v2.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="15.1" r="1.4" fill="rgba(15,23,42,.58)"/>',
    butterfly: '<path d="M12 12.2C10.5 7.4 6.2 4.6 4.4 6.9c-1.5 2-.4 5.6 3 6.3-1.6 1.4-1.7 4.4.4 5.1 1.7.6 3.5-1.3 4.2-4.1zm0 0c1.5-4.8 5.8-7.6 7.6-5.3 1.5 2 .4 5.6-3 6.3 1.6 1.4 1.7 4.4-.4 5.1-1.7.6-3.5-1.3-4.2-4.1z" fill="currentColor"/><path d="M12 8.2v8.4" stroke="rgba(255,255,255,.65)" stroke-width="1.3" stroke-linecap="round"/>',
    magic: '<path d="M5.2 18.8l9.8-9.8 2.2 2.2-9.8 9.8-2.2-2.2z" fill="currentColor"/><path d="M17 3.4l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7z" fill="currentColor"/><circle cx="10.4" cy="6.2" r="1" fill="currentColor" opacity=".82"/>',
    ghost: '<path d="M6.4 19.6v-8a5.6 5.6 0 1 1 11.2 0v8l-2.2-1.8-1.7 1.8-1.7-1.8-1.7 1.8-1.7-1.8z" fill="currentColor"/><circle cx="9.9" cy="11.2" r="1.05" fill="rgba(15,23,42,.62)"/><circle cx="14.1" cy="11.2" r="1.05" fill="rgba(15,23,42,.62)"/>',
    diamond: '<path d="M7.2 5.4h9.6l3.4 4.8L12 19.8 3.8 10.2z" fill="currentColor"/><path d="M3.8 10.2h16.4M9.4 5.4L8.2 10.2 12 19.8l3.8-9.6-1.2-4.8" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1.15" stroke-linejoin="round"/>',
  };

  const CAT_PATHS = {
    all: SVG_PATHS.twinkle,
    love: SVG_PATHS.love,
    sky: SVG_PATHS.star,
    pets: SVG_PATHS.pet,
    nature: SVG_PATHS.sakura,
    fun: SVG_PATHS.crown,
    magic: SVG_PATHS.diamond,
  };

  const FX_CATS = [
    { id: 'all', name: 'All' },
    { id: 'love', name: 'Love' },
    { id: 'sky', name: 'Sky' },
    { id: 'pets', name: 'Pets' },
    { id: 'nature', name: 'Nature' },
    { id: 'fun', name: 'Fun' },
    { id: 'magic', name: 'Magic' },
  ];

  // Restrained, modern palette — soft shadows, low visual noise, crisp SVG tint.
  const FX_LIST = [
    // Love (5)
    { id: 'love', cat: 'love', name: 'Love', color: '#fda4af', motion: 'rise', bg: 'linear-gradient(135deg,#9f1239,#be123c 55%,#db2777)', glow: 'rgba(225,29,72,.22)', count: 8 },
    { id: 'kiss', cat: 'love', name: 'Kiss', color: '#f9a8d4', motion: 'float', bg: 'linear-gradient(135deg,#701a75,#a21caf 55%,#db2777)', glow: 'rgba(219,39,119,.20)', count: 7 },
    { id: 'cupid', cat: 'love', name: 'Cupid', color: '#fecdd3', motion: 'arc', bg: 'linear-gradient(135deg,#881337,#e11d48 58%,#ec4899)', glow: 'rgba(244,63,94,.20)', count: 8 },
    { id: 'hug', cat: 'love', name: 'Warm Hug', color: '#fde68a', motion: 'pop', bg: 'linear-gradient(135deg,#92400e,#b45309 55%,#be185d)', glow: 'rgba(217,119,6,.18)', count: 7 },
    { id: 'rose', cat: 'love', name: 'Rose', color: '#fda4af', motion: 'rain', bg: 'linear-gradient(135deg,#4c0519,#881337 55%,#9d174d)', glow: 'rgba(190,24,93,.22)', count: 8 },
    // Sky (5)
    { id: 'star', cat: 'sky', name: 'Star', color: '#fef08a', motion: 'burst', bg: 'linear-gradient(135deg,#1e1b4b,#312e81 55%,#4338ca)', glow: 'rgba(129,140,248,.22)', count: 8 },
    { id: 'moon', cat: 'sky', name: 'Moonlit', color: '#e2e8f0', motion: 'float', bg: 'linear-gradient(135deg,#0f172a,#1e293b 55%,#334155)', glow: 'rgba(148,163,184,.20)', count: 7 },
    { id: 'galaxy', cat: 'sky', name: 'Galaxy', color: '#c4b5fd', motion: 'orbit', bg: 'linear-gradient(135deg,#1e1b4b,#4c1d95 55%,#0369a1)', glow: 'rgba(139,92,246,.22)', count: 8 },
    { id: 'rainbow', cat: 'sky', name: 'Rainbow', color: '#bae6fd', motion: 'arc', bg: 'linear-gradient(135deg,#3730a3,#0369a1 52%,#0f766e)', glow: 'rgba(56,189,248,.20)', count: 8 },
    { id: 'bolt', cat: 'sky', name: 'Thunder', color: '#fde047', motion: 'pop', bg: 'linear-gradient(135deg,#0f172a,#0c4a6e 55%,#1d4ed8)', glow: 'rgba(56,189,248,.22)', count: 7 },
    // Pets (5)
    { id: 'pet', cat: 'pets', name: 'Pet Pals', color: '#fde68a', motion: 'bounce', bg: 'linear-gradient(135deg,#78350f,#92400e 55%,#b45309)', glow: 'rgba(217,119,6,.20)', count: 8 },
    { id: 'cat', cat: 'pets', name: 'Kitty', color: '#f5d0fe', motion: 'bounce', bg: 'linear-gradient(135deg,#581c87,#86198f 55%,#a21caf)', glow: 'rgba(192,38,211,.20)', count: 7 },
    { id: 'dog', cat: 'pets', name: 'Puppy', color: '#fed7aa', motion: 'bounce', bg: 'linear-gradient(135deg,#7c2d12,#b45309 55%,#ca8a04)', glow: 'rgba(217,119,6,.18)', count: 7 },
    { id: 'bunny', cat: 'pets', name: 'Bunny', color: '#fbcfe8', motion: 'bounce', bg: 'linear-gradient(135deg,#831843,#be185d 55%,#db2777)', glow: 'rgba(236,72,153,.20)', count: 7 },
    { id: 'panda', cat: 'pets', name: 'Panda', color: '#d1fae5', motion: 'pop', bg: 'linear-gradient(135deg,#0f172a,#1f2937 55%,#065f46)', glow: 'rgba(16,185,129,.18)', count: 7 },
    // Nature (5)
    { id: 'fire', cat: 'nature', name: 'Blaze', color: '#fed7aa', motion: 'rise', bg: 'linear-gradient(135deg,#7c2d12,#c2410c 55%,#b91c1c)', glow: 'rgba(234,88,12,.22)', count: 8 },
    { id: 'snow', cat: 'nature', name: 'Snowfall', color: '#e0f2fe', motion: 'rain', bg: 'linear-gradient(135deg,#0c4a6e,#0369a1 55%,#0284c7)', glow: 'rgba(56,189,248,.20)', count: 8 },
    { id: 'sakura', cat: 'nature', name: 'Sakura', color: '#fce7f3', motion: 'rain', bg: 'linear-gradient(135deg,#831843,#be185d 58%,#ec4899)', glow: 'rgba(244,114,182,.20)', count: 8 },
    { id: 'leaf', cat: 'nature', name: 'Forest', color: '#bbf7d0', motion: 'sway', bg: 'linear-gradient(135deg,#064e3b,#047857 55%,#059669)', glow: 'rgba(16,185,129,.20)', count: 7 },
    { id: 'wave', cat: 'nature', name: 'Ocean', color: '#bae6fd', motion: 'wave', bg: 'linear-gradient(135deg,#134e4a,#0369a1 55%,#1d4ed8)', glow: 'rgba(14,165,233,.22)', count: 7 },
    // Fun (5)
    { id: 'party', cat: 'fun', name: 'Party', color: '#f5d0fe', motion: 'burst', bg: 'linear-gradient(135deg,#4c1d95,#6d28d9 55%,#be185d)', glow: 'rgba(139,92,246,.22)', count: 9 },
    { id: 'cake', cat: 'fun', name: 'Birthday', color: '#fde68a', motion: 'rise', bg: 'linear-gradient(135deg,#9d174d,#be185d 55%,#b45309)', glow: 'rgba(219,39,119,.20)', count: 8 },
    { id: 'crown', cat: 'fun', name: 'Royal', color: '#fde047', motion: 'pop', bg: 'linear-gradient(135deg,#1c1917,#451a03 55%,#92400e)', glow: 'rgba(251,191,36,.20)', count: 7 },
    { id: 'music', cat: 'fun', name: 'Melody', color: '#ddd6fe', motion: 'wave', bg: 'linear-gradient(135deg,#312e81,#5b21b6 55%,#9d174d)', glow: 'rgba(109,40,217,.22)', count: 7 },
    { id: 'money', cat: 'fun', name: 'Jackpot', color: '#bbf7d0', motion: 'rain', bg: 'linear-gradient(135deg,#064e3b,#047857 55%,#854d0e)', glow: 'rgba(16,185,129,.20)', count: 8 },
    // Magic (5)
    { id: 'vault', cat: 'magic', name: 'Secret Tap', color: '#bae6fd', motion: 'burst', bg: 'linear-gradient(135deg,#1e293b,#334155 55%,#0f766e)', glow: 'rgba(14,165,233,.20)', count: 7 },
    { id: 'butterfly', cat: 'magic', name: 'Flutter', color: '#bfdbfe', motion: 'sway', bg: 'linear-gradient(135deg,#1e3a8a,#1d4ed8 55%,#6d28d9)', glow: 'rgba(59,130,246,.22)', count: 7 },
    { id: 'magic', cat: 'magic', name: 'Magic', color: '#e9d5ff', motion: 'orbit', bg: 'linear-gradient(135deg,#3b0764,#5b21b6 55%,#0e7490)', glow: 'rgba(139,92,246,.22)', count: 8 },
    { id: 'ghost', cat: 'magic', name: 'Spooky', color: '#e9d5ff', motion: 'float', bg: 'linear-gradient(135deg,#18181b,#3b0764 55%,#4c1d95)', glow: 'rgba(168,85,247,.20)', count: 7 },
    { id: 'diamond', cat: 'magic', name: 'Diamond', color: '#cffafe', motion: 'burst', bg: 'linear-gradient(135deg,#083344,#0369a1 55%,#0284c7)', glow: 'rgba(56,189,248,.22)', count: 8 },
  ];

  const FX_LEGACY = { prism: 'rainbow', orbit: 'galaxy', pulse: 'love', flare: 'fire', glitch: 'bolt', confetti: 'party' };
  const FX_MAP = Object.create(null);
  FX_LIST.forEach((x) => { FX_MAP[x.id] = x; });
  Object.keys(FX_LEGACY).forEach((oldId) => {
    if (!FX_MAP[oldId] && FX_MAP[FX_LEGACY[oldId]]) FX_MAP[oldId] = FX_MAP[FX_LEGACY[oldId]];
  });
  const ALLOWED_TEXT_FX = new Set(Object.keys(FX_MAP));

  function normalizeFxId(raw) {
    const k = String(raw || '').trim().toLowerCase();
    return FX_MAP[k] ? FX_MAP[k].id : '';
  }

  function fxSvg(id, size, colorOverride) {
    const isTwinkle = id === 'twinkle';
    const def = isTwinkle ? null : FX_MAP[String(id || '').trim().toLowerCase()];
    const pathBody = isTwinkle ? SVG_PATHS.twinkle : (def ? SVG_PATHS[def.id] : SVG_PATHS.love);
    if (!pathBody) return '';
    const sz = clampSize(size, 8, 96, 16);
    const col = safeColor(colorOverride || (def ? def.color : '#ffffff'), '#ffffff');
    return '<svg class="fx-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" style="color:' + col + '" aria-hidden="true">' + pathBody + '</svg>';
  }

  function fxCatSvg(catId, size) {
    const k = String(catId || 'all').trim().toLowerCase();
    const pathBody = CAT_PATHS[k] || CAT_PATHS.all;
    const sz = clampSize(size, 10, 24, 13);
    return '<svg class="fx-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" aria-hidden="true">' + pathBody + '</svg>';
  }

  // Smart density: never overcrowds short replies like "Hi" or "Ok".
  function smartFloatCount(textLen) {
    const n = Number(textLen) || 0;
    if (n <= 12) return 2;
    if (n <= 56) return 3;
    return 4;
  }

  // Calm corner-anchored positions that never obscure bubble text.
  const FLOAT_SLOTS = [
    { x: '96%', y: '-10%', dx: '3px', dy: '-5px', sz: 12, r0: '-5deg', r1: '6deg', d: '4.6s', dl: '-0.6s', main: true },
    { x: '4%', y: '104%', dx: '-3px', dy: '4px', sz: 11, r0: '5deg', r1: '-6deg', d: '5.2s', dl: '-2.1s', main: true },
    { x: '2%', y: '-8%', dx: '-2px', dy: '-4px', sz: 9, r0: '-4deg', r1: '5deg', d: '4.9s', dl: '-1.4s', main: false },
    { x: '95%', y: '106%', dx: '3px', dy: '4px', sz: 9, r0: '4deg', r1: '-5deg', d: '5.6s', dl: '-3.0s', main: false },
  ];

  function fxFloatHtml(fxId, seed, textLen) {
    const canon = normalizeFxId(fxId);
    const def = canon ? FX_MAP[canon] : null;
    if (!def) return '';
    const count = smartFloatCount(textLen);
    let h = 0;
    const ss = String(seed || canon);
    for (let i = 0; i < ss.length; i++) h = ((h << 5) - h + ss.charCodeAt(i)) | 0;
    h = Math.abs(h);
    const rain = def.motion === 'rain';
    let out = '<span class="fx-float-layer" aria-hidden="true">';
    for (let i = 0; i < count; i++) {
      const sl = FLOAT_SLOTS[i];
      const usePrimary = sl.main || (h % 3 === 0);
      const dy = rain ? ('-' + sl.dy).replace('--', '') : sl.dy;
      const svg = usePrimary ? fxSvg(canon, sl.sz, def.color) : fxSvg('twinkle', sl.sz, def.color);
      out += '<span class="fx-fp" style="--fx-x:' + sl.x + ';--fx-y:' + sl.y + ';--fx-dx:' + sl.dx + ';--fx-dy:' + dy + ';--fx-r0:' + sl.r0 + ';--fx-r1:' + sl.r1 + ';--fx-d:' + sl.d + ';--fx-dl:' + sl.dl + '">' + svg + '</span>';
    }
    return out + '</span>';
  }

  function triggerTextFx(bub, fxId) {
    const canon = normalizeFxId(fxId);
    const def = canon ? FX_MAP[canon] : null;
    if (!bub || !def || typeof document === 'undefined') return;
    bub.classList.remove('fx-burst');
    void bub.offsetWidth;
    bub.classList.add('fx-burst');
    const old = bub.querySelector('.fx-layer');
    if (old) old.remove();
    const layer = document.createElement('span');
    layer.className = 'fx-layer';
    const n = Math.max(6, Math.min(9, def.count || 7));
    const mot = def.motion || 'burst';
    for (let i = 0; i < n; i++) {
      const sp = document.createElement('span');
      sp.className = 'fx-p';
      const sz = i % 3 === 0 ? 11 : 14;
      sp.innerHTML = i % 4 === 3 ? fxSvg('twinkle', sz, def.color) : fxSvg(canon, sz, def.color);
      const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.28;
      const dist = 28 + Math.random() * 28;
      let tx = Math.cos(angle) * dist;
      let ty = Math.sin(angle) * dist - 8;
      if (mot === 'rise') { tx = (Math.random() - 0.5) * 64; ty = -(28 + Math.random() * 44); }
      else if (mot === 'rain') { tx = (Math.random() - 0.5) * 66; ty = 22 + Math.random() * 40; }
      else if (mot === 'float') { tx = (Math.random() - 0.5) * 56; ty = -(18 + Math.random() * 38); }
      else if (mot === 'arc') { const p = n > 1 ? i / (n - 1) : 0.5; tx = (p - 0.5) * 86; ty = -(Math.sin(p * Math.PI) * 44 + 10); }
      else if (mot === 'bounce') { tx = (Math.random() - 0.5) * 68; ty = -(18 + Math.random() * 36); }
      else if (mot === 'sway') { tx = (i % 2 === 0 ? 1 : -1) * (22 + Math.random() * 32); ty = (Math.random() - 0.5) * 40 - 8; }
      else if (mot === 'wave') { const p = n > 1 ? i / (n - 1) : 0.5; tx = (p - 0.5) * 84; ty = Math.sin(p * Math.PI * 2) * 18 - 14; }
      else if (mot === 'orbit') { tx = Math.cos(angle) * (dist + 6); ty = Math.sin(angle) * (dist * 0.65); }
      sp.style.setProperty('--tx', tx.toFixed(1) + 'px');
      sp.style.setProperty('--ty', ty.toFixed(1) + 'px');
      sp.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 42) + 'deg');
      sp.style.setProperty('--d', (720 + Math.round(Math.random() * 240)) + 'ms');
      sp.style.animationDelay = Math.round(Math.random() * 80) + 'ms';
      layer.appendChild(sp);
    }
    bub.appendChild(layer);
    setTimeout(() => { layer.remove(); bub.classList.remove('fx-burst'); }, 1050);
  }

  function renderPickerHtml(activeFx, sampleText) {
    const cur = normalizeFxId(activeFx);
    const sample = escAttr(String(sampleText || 'Hello').trim().slice(0, 16) || 'Hello');
    const tabs = FX_CATS.map((ct, idx) =>
      '<button type="button" class="fx-tab' + (idx === 0 ? ' on' : '') + '" data-x="fxcat" data-cat="' + ct.id + '">' +
      fxCatSvg(ct.id, 13) + '<span>' + escAttr(ct.name) + '</span></button>'
    ).join('');
    const cards = FX_LIST.map((f) =>
      '<button type="button" class="fx-opt' + (cur === f.id ? ' on' : '') + '" data-x="fxsel" data-id="' + f.id + '" data-cat="' + f.cat + '" style="--fx-bg:' + f.bg + ';--fx-glow:' + f.glow + '">' +
      '<span class="fx-opt-ico">' + fxSvg(f.id, 19, f.color) + '</span>' +
      '<span class="fx-opt-nm">' + escAttr(f.name) + '</span>' +
      '<span class="fx-opt-prev">' + sample + '</span>' +
      '</button>'
    ).join('');
    return '<h3>Text effects</h3>' +
      '<p class="fx-sub">Tap an effect to send this message with crisp SVG accents.</p>' +
      '<div class="fx-tabs">' + tabs + '</div>' +
      '<div class="fx-grid">' +
      '<button type="button" class="fx-opt fx-opt-none' + (!cur ? ' on' : '') + '" data-x="fxsel" data-id="">Off (Normal message)</button>' +
      cards +
      '</div>';
  }

  // Clean, restrained, smart CSS — crisp SVGs, subtle glow, smooth GPU drift, reduced-motion safe.
  const EFFECT_CSS = `
.fx-svg{display:block;flex:0 0 auto;pointer-events:none;overflow:visible}
.fx-sub{margin:-4px 0 10px;font-size:12px;line-height:1.4;color:var(--mu)}
.fx-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;margin-bottom:4px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.fx-tabs::-webkit-scrollbar{display:none}
.fx-tab{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:999px;border:1px solid var(--ln);background:var(--s2);color:var(--mu);font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease,border-color .15s ease}
.fx-tab .fx-svg{opacity:.82}
.fx-tab.on{background:var(--c,#0095f6);border-color:var(--c,#0095f6);color:#fff}
.fx-tab.on .fx-svg{opacity:1;color:#fff}
.fx-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:2px 0 6px;max-height:52vh;overflow-y:auto;-webkit-overflow-scrolling:touch}
@media(max-width:380px){.fx-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.fx-opt{position:relative;overflow:hidden;border-radius:12px;padding:9px 7px 7px;text-align:center;background:var(--s2);border:1px solid var(--ln);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:5px;transition:transform .14s ease,border-color .14s ease,background .14s ease}
.fx-opt:active{transform:scale(.97)}
.fx-opt.on{border-color:#38bdf8;box-shadow:0 0 0 1.5px rgba(56,189,248,.35)}
.fx-opt.hide{display:none!important}
.fx-opt-ico{width:34px;height:34px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;background:var(--fx-bg,rgba(255,255,255,.1));border:1px solid rgba(255,255,255,.14);box-shadow:0 2px 8px var(--fx-glow,rgba(0,0,0,.18))}
.fx-opt-nm{font-size:11px;font-weight:600;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.fx-opt-prev{width:100%;font-size:10px;font-weight:500;padding:3px 6px;border-radius:8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#fff;background:var(--fx-bg,linear-gradient(135deg,#334155,#475569))}
.fx-opt-none{grid-column:1 / -1;justify-content:center;align-items:center;flex-direction:row;padding:9px 10px;font-size:12px;font-weight:600;color:var(--mu)}
#app .page.chat .bub.fx-bub{position:relative!important;overflow:visible!important;cursor:pointer;background:var(--fx-bg,linear-gradient(135deg,#334155,#475569))!important;color:#fff!important;border:1px solid rgba(255,255,255,.14)!important;box-shadow:0 2px 10px var(--fx-glow,rgba(0,0,0,.16))!important;transition:transform .2s cubic-bezier(.22,1,.36,1)}
#app .page.chat .bub.fx-bub .tx{position:relative;z-index:2}
#app .page.chat .bub.fx-sealed .tx{filter:blur(8px);opacity:.15;user-select:none!important;-webkit-user-select:none!important}
.fx-curtain{position:absolute;inset:0;z-index:4;border-radius:inherit;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;font-size:12px;font-weight:600;letter-spacing:.02em;color:#e2e8f0;background:linear-gradient(135deg,rgba(15,23,42,.92),rgba(30,41,59,.9));-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(186,230,253,.28);overflow:hidden;pointer-events:none;transition:opacity .32s ease,transform .36s cubic-bezier(.22,1,.36,1)}
.bub.fx-open .fx-curtain{opacity:0;transform:scale(1.04) translateY(-4px)}
#app .page.chat .bub.fx-burst.fx-m-pop,#app .page.chat .bub.fx-burst.fx-m-burst,#app .page.chat .bub.fx-burst.fx-m-orbit{animation:stFxPop .38s cubic-bezier(.22,1.2,.36,1)}
#app .page.chat .bub.fx-burst.fx-m-rise,#app .page.chat .bub.fx-burst.fx-m-float,#app .page.chat .bub.fx-burst.fx-m-arc{animation:stFxBeat .48s cubic-bezier(.22,1,.36,1)}
#app .page.chat .bub.fx-burst.fx-m-bounce{animation:stFxBounce .46s cubic-bezier(.22,1,.36,1)}
#app .page.chat .bub.fx-burst.fx-m-wave,#app .page.chat .bub.fx-burst.fx-m-sway,#app .page.chat .bub.fx-burst.fx-m-rain{animation:stFxWave .52s ease}
.fx-layer{position:absolute;inset:0;pointer-events:none;overflow:visible;z-index:12}
.fx-float-layer{position:absolute;inset:0;pointer-events:none;overflow:visible;z-index:3}
.fx-fp{position:absolute;left:var(--fx-x,96%);top:var(--fx-y,-8%);display:inline-flex;align-items:center;justify-content:center;pointer-events:none;opacity:.82;will-change:transform,opacity;filter:drop-shadow(0 1px 2px rgba(0,0,0,.24));transform:translate(-50%,-50%);animation:stFxFloatLoop var(--fx-d,4.8s) ease-in-out var(--fx-dl,0s) infinite alternate}
.fx-p{position:absolute;left:50%;top:50%;display:inline-flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(.55);animation:stFxPart var(--d,820ms) cubic-bezier(.16,.84,.32,1) forwards;filter:drop-shadow(0 1px 2px rgba(0,0,0,.2))}
@keyframes stFxFloatLoop{0%{transform:translate(-50%,-50%) translate3d(0,0,0) scale(.94) rotate(var(--fx-r0,-5deg));opacity:.62}55%{opacity:.9}100%{transform:translate(-50%,-50%) translate3d(var(--fx-dx,3px),var(--fx-dy,-5px),0) scale(1.04) rotate(var(--fx-r1,6deg));opacity:.88}}
@keyframes stFxPop{0%{transform:scale(.97)}50%{transform:scale(1.03)}100%{transform:scale(1)}}
@keyframes stFxBeat{0%{transform:scale(1)}35%{transform:scale(1.035)}100%{transform:scale(1)}}
@keyframes stFxBounce{0%,100%{transform:translateY(0)}38%{transform:translateY(-4px)}72%{transform:translateY(1px)}}
@keyframes stFxWave{0%,100%{transform:translateY(0)}35%{transform:translateY(-2.5px) rotate(-.6deg)}70%{transform:translateY(1.5px) rotate(.5deg)}}
@keyframes stFxPart{0%{opacity:0;transform:translate(-50%,-50%) scale(.5) rotate(0deg)}18%{opacity:.95}72%{opacity:.85}100%{opacity:0;transform:translate(calc(-50% + var(--tx,0px)),calc(-50% + var(--ty,-36px))) scale(1.06) rotate(var(--rot,24deg))}}
@media(prefers-reduced-motion:reduce){.fx-fp{animation:none!important;opacity:.76}.bub.fx-burst{animation:none!important}.fx-p{display:none!important}}
`.trim();

  // Mount dedicated Express routes for effect.js & /api/effects/*
  function mountEffects(app, deps) {
    if (!app || typeof app.get !== 'function') return;
    const d = deps || {};
    const requireAuth = typeof d.requireAuth === 'function' ? d.requireAuth : (req, res, next) => next();
    const withThread = typeof d.withThread === 'function' ? d.withThread : null;
    const getThreadByTarget = typeof d.getThreadByTarget === 'function' ? d.getThreadByTarget : null;
    const bump = typeof d.bump === 'function' ? d.bump : () => {};
    const persistChats = typeof d.persistChats === 'function' ? d.persistChats : () => {};
    const fsMod = d.fs || (typeof require === 'function' ? (() => { try { return require('fs'); } catch (e) { return null; } })() : null);
    const pathMod = d.path || (typeof require === 'function' ? (() => { try { return require('path'); } catch (e) { return null; } })() : null);
    const baseDir = d.baseDir || (typeof __dirname === 'string' ? __dirname : '');

    // Dedicated static route for /effect.js (with runtime fallback if file path differs)
    app.get('/effect.js', (req, res) => {
      if (fsMod && pathMod) {
        const cwd = typeof process !== 'undefined' && typeof process.cwd === 'function' ? process.cwd() : '';
        const candidates = [
          baseDir ? pathMod.join(baseDir, 'effect.js') : '',
          baseDir ? pathMod.join(baseDir, 'public', 'effect.js') : '',
          cwd ? pathMod.join(cwd, 'effect.js') : '',
          cwd ? pathMod.join(cwd, 'public', 'effect.js') : '',
        ].filter(Boolean);
        const hit = candidates.find((p) => { try { return fsMod.existsSync(p); } catch (e) { return false; } });
        if (hit) {
          res.set('Content-Type', 'application/javascript; charset=utf-8');
          res.set('Cache-Control', 'public, max-age=300');
          return res.sendFile(hit);
        }
      }
      const fallbackBundle =
        '(function(r){var a=(' + createEffectsModule.toString() + ')();' +
        'if(typeof module==="object"&&module.exports)module.exports=a;' +
        'if(r)r.ATEffects=a;if(typeof window!=="undefined")window.ATEffects=a;' +
        '})(typeof window!=="undefined"?window:(typeof globalThis!=="undefined"?globalThis:this));';
      res.set('Content-Type', 'application/javascript; charset=utf-8');
      res.set('Cache-Control', 'public, max-age=300');
      return res.send(fallbackBundle);
    });

    // Dedicated catalog route: GET /api/effects
    app.get('/api/effects', (req, res) => {
      res.set('Cache-Control', 'public, max-age=300');
      res.json({
        ok: true,
        count: FX_LIST.length,
        categories: FX_CATS,
        effects: FX_LIST.map((f) => ({
          id: f.id,
          cat: f.cat,
          name: f.name,
          color: f.color,
          motion: f.motion,
          bg: f.bg,
          glow: f.glow,
          svgUrl: '/api/effects/svg/' + f.id,
        })),
        aliases: FX_LEGACY,
      });
    });

    // Dedicated SVG vector route: GET /api/effects/svg/:id
    app.get('/api/effects/svg/:id', (req, res) => {
      const id = String((req.params && req.params.id) || '').trim().toLowerCase();
      const canon = id === 'twinkle' ? 'twinkle' : normalizeFxId(id);
      if (!canon) return res.status(404).type('text/plain').send('Effect not found');
      const sz = clampSize(req.query && req.query.size, 12, 96, 24);
      const col = req.query && req.query.color ? safeColor(req.query.color, '') : '';
      res.set('Content-Type', 'image/svg+xml; charset=utf-8');
      res.set('Cache-Control', 'public, max-age=86400');
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(fxSvg(canon, sz, col || undefined));
    });

    // Dedicated thread read route: GET /api/effects/thread/:target
    if (getThreadByTarget) {
      app.get('/api/effects/thread/:target', requireAuth, (req, res) => {
        const info = getThreadByTarget(req.user, req.params && req.params.target);
        if (!info || !info.thread) return res.status(404).json({ error: 'Thread not found' });
        const fx = normalizeFxId(info.thread.textFx);
        return res.json({
          ok: true,
          textFx: fx,
          effect: fx ? { id: fx, name: FX_MAP[fx].name, svgUrl: '/api/effects/svg/' + fx } : null,
        });
      });
    }

    // Dedicated thread write route: POST /api/effects/thread
    if (withThread && typeof app.post === 'function') {
      app.post('/api/effects/thread', requireAuth, (req, res) => withThread(req, res, (t) => {
        const raw = req.body && req.body.textFx !== undefined ? req.body.textFx : '';
        const clean = String(raw || '').trim().toLowerCase();
        if (clean && !ALLOWED_TEXT_FX.has(clean)) {
          return res.status(400).json({ error: 'Invalid text effect' });
        }
        const canon = clean ? normalizeFxId(clean) : '';
        t.textFx = canon;
        bump(t);
        persistChats(false);
        return res.json({
          ok: true,
          textFx: canon,
          effect: canon ? { id: canon, name: FX_MAP[canon].name, svgUrl: '/api/effects/svg/' + canon } : null,
        });
      }));
    }
  }

  return {
    EFFECT_CSS,
    FX_CATS,
    FX_LIST,
    FX_LEGACY,
    FX_MAP,
    ALLOWED_TEXT_FX,
    normalizeFxId,
    fxSvg,
    fxCatSvg,
    smartFloatCount,
    fxFloatHtml,
    triggerTextFx,
    renderPickerHtml,
    mountEffects,
    createEffectsModule,
  };
});