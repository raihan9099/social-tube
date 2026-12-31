'use strict';

/**
 * SocialTube Ultra Pro Max SVG Icon Pack (svg.js)
 * ---------------------------------------------------------------------------
 * Drop-in CommonJS icon library for server.js, ui-render.js, and video.js.
 * - Consistent 64x64 rounded-squircle liquid-glass badge system
 * - Multi-stop diagonal gradients + top glass sheen + inner bevel rim
 * - Grounded micro-shadow beneath every vector glyph for crisp depth
 * - Lightweight pure gradients (no heavy SVG blur filters) for 60fps scrolling
 * - Guaranteed unique <defs> IDs per icon (zero collisions on the same DOM)
 * - Root `width="24" height="24"` placed first for `_scaleSvg(raw, sz)`
 * - Exports plain `{ iconName: '<svg ...>...</svg>' }` object
 */

/**
 * Builds a glossy rounded-squircle SVG badge with unique gradient IDs.
 * @param {string} id      Icon key (used for unique <defs> IDs)
 * @param {string} c1      Top-left gradient stop
 * @param {string} c2      Mid gradient stop
 * @param {string} c3      Bottom-right gradient stop
 * @param {string} body    Inner SVG markup (centered around 32,32)
 * @param {object} [opts]  Optional styling overrides
 */
function badge(id, c1, c2, c3, body, opts = {}) {
  const safe = String(id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const gBg = `sg_${safe}_bg`;
  const gGl = `sg_${safe}_gl`;
  const gRm = `sg_${safe}_rm`;
  const gSh = `sg_${safe}_sh`;
  const rimA = opts.light ? '0.65' : '0.34';
  const rimB = opts.light ? '0.28' : '0.07';
  const glossA = opts.light ? '0.52' : '0.34';
  const shadow = opts.noShadow
    ? ''
    : `<g transform="translate(0 1.8)" opacity="${opts.light ? '0.10' : '0.20'}">${body
        .replace(/\bfill="(?!none)[^"]+"/gi, 'fill="#000"')
        .replace(/\bstroke="(?!none)[^"]+"/gi, 'stroke="#000"')}</g>`;
  const extraDefs = opts.defs || '';
  const innerStroke = opts.light ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.10)';
  return (
    `<svg width="24" height="24" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `<defs>` +
    `<linearGradient id="${gBg}" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0%" stop-color="${c1}"/>` +
    `<stop offset="52%" stop-color="${c2}"/>` +
    `<stop offset="100%" stop-color="${c3}"/>` +
    `</linearGradient>` +
    `<linearGradient id="${gGl}" x1="32" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0%" stop-color="#fff" stop-opacity="${glossA}"/>` +
    `<stop offset="100%" stop-color="#fff" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="${gRm}" x1="12" y1="4" x2="52" y2="60" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0%" stop-color="#fff" stop-opacity="${rimA}"/>` +
    `<stop offset="50%" stop-color="#fff" stop-opacity="0.06"/>` +
    `<stop offset="100%" stop-color="#fff" stop-opacity="${rimB}"/>` +
    `</linearGradient>` +
    `<radialGradient id="${gSh}" cx="0.5" cy="0.08" r="0.72">` +
    `<stop offset="0%" stop-color="#fff" stop-opacity="${opts.light ? '0.45' : '0.20'}"/>` +
    `<stop offset="100%" stop-color="#fff" stop-opacity="0"/>` +
    `</radialGradient>` +
    extraDefs +
    `</defs>` +
    `<rect x="2" y="2" width="60" height="60" rx="17" fill="url(#${gBg})"/>` +
    `<rect x="2" y="2" width="60" height="60" rx="17" fill="url(#${gSh})"/>` +
    `<path d="M19 4h26c8.3 0 15 6.7 15 15v5c-9 5.2-19 7.8-28 7.8S13 29.2 4 24v-5c0-8.3 6.7-15 15-15z" fill="url(#${gGl})"/>` +
    `<rect x="3" y="3" width="58" height="58" rx="16" stroke="${innerStroke}" stroke-width="1"/>` +
    `<rect x="2.75" y="2.75" width="58.5" height="58.5" rx="16.25" stroke="url(#${gRm})" stroke-width="1.35"/>` +
    shadow +
    body +
    `</svg>`
  );
}

// Curated luxury palette families
const P = {
  rose:    ['#FF5E8A', '#F43F5E', '#BE123C'],
  sunset:  ['#FF8A4C', '#F97316', '#DC2626'],
  amber:   ['#FDE047', '#F59E0B', '#D97706'],
  gold:    ['#FFE27A', '#F59E0B', '#B45309'],
  emerald: ['#34D399', '#10B981', '#047857'],
  teal:    ['#2DD4BF', '#0D9488', '#0F766E'],
  cyan:    ['#38BDF8', '#0EA5E9', '#0369A1'],
  blue:    ['#60A5FA', '#3B82F6', '#1D4ED8'],
  indigo:  ['#818CF8', '#6366F1', '#4338CA'],
  violet:  ['#A78BFA', '#8B5CF6', '#6D28D9'],
  fuchsia: ['#F472B6', '#D946EF', '#9333EA'],
  slate:   ['#64748B', '#475569', '#1E293B'],
  dark:    ['#334155', '#1E293B', '#0F172A'],
  obsidian:['#27272A', '#18181B', '#09090B'],
  pearl:   ['#FFFFFF', '#F8FAFC', '#E2E8F0'],
  coral:   ['#FB7185', '#FF5A3C', '#E11D48'],
  lime:    ['#A3E635', '#65A30D', '#3F6212'],
  sky:     ['#7DD3FC', '#38BDF8', '#0284C7'],
  berry:   ['#F472B6', '#EC4899', '#9D174D'],
};

const icons = {
  // =========================================================================
  // 1. NAVIGATION & CORE UI
  // =========================================================================
  home: badge(
    'home', ...P.blue,
    `<path d="M16 30.5L32 17l16 13.5" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M21 29.5V45a2.5 2.5 0 0 0 2.5 2.5H28V38a4 4 0 0 1 8 0v9.5h4.5A2.5 2.5 0 0 0 43 45V29.5" fill="#fff"/>`
  ),

  lib: badge(
    'lib', ...P.violet,
    `<rect x="16" y="18" width="9" height="29" rx="3" fill="#fff"/>` +
    `<rect x="28" y="21" width="9" height="26" rx="3" fill="#fff" opacity="0.88"/>` +
    `<path d="M40.5 20.5l6.8-1.4a2.4 2.4 0 0 1 2.8 1.9l4.2 21.8a2.4 2.4 0 0 1-1.9 2.8l-6.8 1.4a2.4 2.4 0 0 1-2.8-1.9l-4.2-21.8a2.4 2.4 0 0 1 1.9-2.8z" fill="#FDE047"/>`
  ),

  chat: badge(
    'chat', ...P.sky,
    `<path d="M16 21.5A5.5 5.5 0 0 1 21.5 16h21a5.5 5.5 0 0 1 5.5 5.5v15A5.5 5.5 0 0 1 42.5 42H29l-9.5 6.8a1 1 0 0 1-1.58-.82V42A5.5 5.5 0 0 1 16 36.5v-15z" fill="#fff"/>` +
    `<circle cx="25" cy="29" r="2.6" fill="#0284C7"/>` +
    `<circle cx="32" cy="29" r="2.6" fill="#0284C7"/>` +
    `<circle cx="39" cy="29" r="2.6" fill="#0284C7"/>`
  ),

  people: badge(
    'people', ...P.indigo,
    `<circle cx="25.5" cy="25" r="6.8" fill="#fff"/>` +
    `<path d="M14.5 44.5c0-5.8 4.9-10 11-10s11 4.2 11 10a2 2 0 0 1-2 2h-18a2 2 0 0 1-2-2z" fill="#fff"/>` +
    `<circle cx="41.5" cy="27.5" r="5.3" fill="#fff" opacity="0.82"/>` +
    `<path d="M37.5 36.2c4.8.4 9.5 3.6 9.5 8.5a1.8 1.8 0 0 1-1.8 1.8h-6.6" fill="#fff" opacity="0.82"/>`
  ),

  padd: badge(
    'padd', ...P.emerald,
    `<circle cx="26.5" cy="24.5" r="7" fill="#fff"/>` +
    `<path d="M14.5 45c0-6 5.4-10.2 12-10.2S38.5 39 38.5 45a2 2 0 0 1-2 2h-20a2 2 0 0 1-2-2z" fill="#fff"/>` +
    `<circle cx="44" cy="25" r="8.5" fill="#FDE047"/>` +
    `<path d="M44 20.8v8.4M39.8 25h8.4" stroke="#047857" stroke-width="3" stroke-linecap="round"/>`
  ),

  person: badge(
    'person', ...P.blue,
    `<circle cx="32" cy="23.5" r="8.5" fill="#fff"/>` +
    `<path d="M16 46c0-7.2 7.2-12.5 16-12.5S48 38.8 48 46a2.5 2.5 0 0 1-2.5 2.5h-27A2.5 2.5 0 0 1 16 46z" fill="#fff"/>`
  ),

  user: badge(
    'user', ...P.indigo,
    `<circle cx="32" cy="23.5" r="8.2" fill="#fff"/>` +
    `<path d="M16.5 45.5c0-7 6.9-12 15.5-12s15.5 5 15.5 12a2.5 2.5 0 0 1-2.5 2.5H19a2.5 2.5 0 0 1-2.5-2.5z" fill="#fff"/>` +
    `<circle cx="45" cy="18.5" r="4" fill="#A5F3FC"/>`
  ),

  search: badge(
    'search', ...P.cyan,
    `<circle cx="29" cy="28.5" r="11.5" stroke="#fff" stroke-width="4.8"/>` +
    `<path d="M37.8 37.3L47.5 47" stroke="#fff" stroke-width="5.2" stroke-linecap="round"/>` +
    `<path d="M23.5 24.5a6.5 6.5 0 0 1 6-2.5" stroke="#BAE6FD" stroke-width="2.6" stroke-linecap="round"/>`
  ),

  back: badge(
    'back', ...P.slate,
    `<path d="M37.5 18L22.5 32l15 14" stroke="#fff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M24 32h21" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>`
  ),

  close: badge(
    'close', ...P.rose,
    `<path d="M21.5 21.5l21 21M42.5 21.5l-21 21" stroke="#fff" stroke-width="5.2" stroke-linecap="round"/>`
  ),

  more: badge(
    'more', ...P.slate,
    `<circle cx="19" cy="32" r="4.6" fill="#fff"/>` +
    `<circle cx="32" cy="32" r="4.6" fill="#fff"/>` +
    `<circle cx="45" cy="32" r="4.6" fill="#fff"/>`
  ),

  plus: badge(
    'plus', ...P.emerald,
    `<path d="M32 17.5v29M17.5 32h29" stroke="#fff" stroke-width="5.6" stroke-linecap="round"/>`
  ),

  check: badge(
    'check', ...P.emerald,
    `<path d="M18.5 33.5l9.2 9.5L46 22.5" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  info: badge(
    'info', ...P.blue,
    `<circle cx="32" cy="20.5" r="3.6" fill="#fff"/>` +
    `<rect x="28.8" y="28.5" width="6.4" height="17.5" rx="3.2" fill="#fff"/>`
  ),

  gear: badge(
    'gear', ...P.slate,
    `<circle cx="32" cy="32" r="10.2" stroke="#fff" stroke-width="5.2"/>` +
    `<g stroke="#fff" stroke-width="5.2" stroke-linecap="round">` +
    `<line x1="32" y1="15.5" x2="32" y2="21.2"/>` +
    `<line x1="32" y1="42.8" x2="32" y2="48.5"/>` +
    `<line x1="15.5" y1="32" x2="21.2" y2="32"/>` +
    `<line x1="42.8" y1="32" x2="48.5" y2="32"/>` +
    `<line x1="20.3" y1="20.3" x2="24.4" y2="24.4"/>` +
    `<line x1="39.6" y1="39.6" x2="43.7" y2="43.7"/>` +
    `<line x1="43.7" y1="20.3" x2="39.6" y2="24.4"/>` +
    `<line x1="24.4" y1="39.6" x2="20.3" y2="43.7"/>` +
    `</g>` +
    `<circle cx="32" cy="32" r="4.8" fill="#94A3B8"/>`
  ),

  menu: badge(
    'menu', ...P.slate,
    `<path d="M18 22h28M18 32h28M18 42h20" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>`
  ),

  grid: badge(
    'grid', ...P.indigo,
    `<rect x="16.5" y="16.5" width="13" height="13" rx="4" fill="#fff"/>` +
    `<rect x="34.5" y="16.5" width="13" height="13" rx="4" fill="#fff" opacity="0.82"/>` +
    `<rect x="16.5" y="34.5" width="13" height="13" rx="4" fill="#fff" opacity="0.82"/>` +
    `<rect x="34.5" y="34.5" width="13" height="13" rx="4" fill="#FDE047"/>`
  ),

  list: badge(
    'list', ...P.teal,
    `<circle cx="18.5" cy="22" r="3" fill="#FDE047"/>` +
    `<circle cx="18.5" cy="32" r="3" fill="#fff"/>` +
    `<circle cx="18.5" cy="42" r="3" fill="#fff"/>` +
    `<path d="M26 22h20M26 32h20M26 42h14" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>`
  ),

  refresh: badge(
    'refresh', ...P.cyan,
    `<path d="M45 27a14 14 0 1 0 1.2 10.2" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M46 17.5v9.8h-9.8" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  filter: badge(
    'filter', ...P.violet,
    `<path d="M16 19.5h32L36 33.5v12.2l-8 3.8V33.5L16 19.5z" fill="#fff"/>`
  ),

  // =========================================================================
  // 2. MEDIA & PLAYBACK
  // =========================================================================
  music: badge(
    'music', ...P.coral,
    `<path d="M26 41.5V21.2l21-4.7v20.3" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M26 26.8l21-4.7" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round"/>` +
    `<ellipse cx="21" cy="42.5" rx="6" ry="4.6" fill="#fff"/>` +
    `<ellipse cx="42" cy="37.8" rx="6" ry="4.6" fill="#fff"/>`
  ),

  play: badge(
    'play', ...P.rose,
    `<path d="M24 18.5a2.4 2.4 0 0 1 3.65-2.05l21.2 13.5a2.4 2.4 0 0 1 0 4.1l-21.2 13.5A2.4 2.4 0 0 1 24 45.5v-27z" fill="#fff"/>`
  ),

  pause: badge(
    'pause', ...P.sunset,
    `<rect x="19" y="17.5" width="9.8" height="29" rx="4" fill="#fff"/>` +
    `<rect x="35.2" y="17.5" width="9.8" height="29" rx="4" fill="#fff"/>`
  ),

  prev: badge(
    'prev', ...P.violet,
    `<rect x="17" y="18.5" width="6.2" height="27" rx="3.1" fill="#fff"/>` +
    `<path d="M46.5 20.5a2 2 0 0 0-3.1-1.66L26 30.34a2 2 0 0 0 0 3.32l17.4 11.5a2 2 0 0 0 3.1-1.66v-23z" fill="#fff"/>`
  ),

  next: badge(
    'next', ...P.violet,
    `<rect x="40.8" y="18.5" width="6.2" height="27" rx="3.1" fill="#fff"/>` +
    `<path d="M17.5 20.5a2 2 0 0 1 3.1-1.66L38 30.34a2 2 0 0 1 0 3.32L20.6 45.16a2 2 0 0 1-3.1-1.66v-23z" fill="#fff"/>`
  ),

  replay: badge(
    'replay', ...P.indigo,
    `<path d="M18.8 27.5A14 14 0 1 1 20 39.5" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M17.5 18.2v9.6h9.6" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M29.5 27.5l8 4.5-8 4.5v-9z" fill="#FDE047"/>`
  ),

  repeat: badge(
    'repeat', ...P.teal,
    `<path d="M17.5 29v-3a6 6 0 0 1 6-6H44" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M39.5 15l5.8 5-5.8 5" stroke="#fff" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M46.5 35v3a6 6 0 0 1-6 6H20" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M24.5 39l-5.8 5 5.8 5" stroke="#fff" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  shuffle: badge(
    'shuffle', ...P.fuchsia,
    `<path d="M16 22h8l16 20h8M48 22h-8l-5.2 6.5M16 42h8l5.2-6.5" stroke="#fff" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M44 17.5l5.2 4.5-5.2 4.5M44 37.5l5.2 4.5-5.2 4.5" stroke="#FDE047" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  queue: badge(
    'queue', ...P.indigo,
    `<path d="M16 21h25M16 31h25M16 41h14" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M37 35.5a1.5 1.5 0 0 1 2.3-1.26l9.6 6.2a1.5 1.5 0 0 1 0 2.52l-9.6 6.2A1.5 1.5 0 0 1 37 47.9v-12.4z" fill="#FDE047"/>`
  ),

  plist: badge(
    'plist', ...P.berry,
    `<path d="M16 21h23M16 30.5h23M16 40h15" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M41.5 41.5V28l8-2v13" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="38" cy="42.5" r="4.2" fill="#FDE047"/>`
  ),

  eq: badge(
    'eq', ...P.cyan,
    `<rect x="16" y="29" width="6.5" height="17" rx="3.25" fill="#fff"/>` +
    `<rect x="25" y="18" width="6.5" height="28" rx="3.25" fill="#FDE047"/>` +
    `<rect x="34" y="25" width="6.5" height="21" rx="3.25" fill="#fff"/>` +
    `<rect x="43" y="21" width="6.5" height="25" rx="3.25" fill="#A5F3FC"/>`
  ),

  speed: badge(
    'speed', ...P.sunset,
    `<path d="M16.5 41a17 17 0 0 1 31 0" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>` +
    `<path d="M32 37l10.5-12.5" stroke="#FDE047" stroke-width="4.4" stroke-linecap="round"/>` +
    `<circle cx="32" cy="39" r="4.6" fill="#fff"/>` +
    `<circle cx="19" cy="31" r="2" fill="#fff" opacity="0.7"/>` +
    `<circle cx="32" cy="21" r="2" fill="#fff" opacity="0.7"/>` +
    `<circle cx="45" cy="31" r="2" fill="#fff" opacity="0.7"/>`
  ),

  vol: badge(
    'vol', ...P.blue,
    `<path d="M15 26.5h7.2l9.8-8a1.4 1.4 0 0 1 2.3 1.1v24.8a1.4 1.4 0 0 1-2.3 1.1l-9.8-8H15a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" fill="#fff"/>` +
    `<path d="M40.5 25a10 10 0 0 1 0 14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M46 19.5a17 17 0 0 1 0 25" stroke="#BAE6FD" stroke-width="3.8" stroke-linecap="round"/>`
  ),

  mute: badge(
    'mute', ...P.slate,
    `<path d="M15 26.5h7.2l9.8-8a1.4 1.4 0 0 1 2.3 1.1v24.8a1.4 1.4 0 0 1-2.3 1.1l-9.8-8H15a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z" fill="#fff"/>` +
    `<path d="M40.5 26.5l10 11M50.5 26.5l-10 11" stroke="#FB7185" stroke-width="4.4" stroke-linecap="round"/>`
  ),

  video: badge(
    'video', ...P.rose,
    `<rect x="13" y="20" width="27" height="24" rx="6" fill="#fff"/>` +
    `<path d="M40.5 28.5l9.5-5.5a1.5 1.5 0 0 1 2.25 1.3v15.4a1.5 1.5 0 0 1-2.25 1.3l-9.5-5.5v-7z" fill="#FDE047"/>` +
    `<circle cx="22.5" cy="28" r="2.6" fill="#F43F5E"/>`
  ),

  fullscreen: badge(
    'fullscreen', ...P.dark,
    `<path d="M17 25v-6a2 2 0 0 1 2-2h6M39 17h6a2 2 0 0 1 2 2v6M47 39v6a2 2 0 0 1-2 2h-6M25 47h-6a2 2 0 0 1-2-2v-6" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  fs: badge(
    'fs', ...P.dark,
    `<path d="M17 25v-6a2 2 0 0 1 2-2h6M39 17h6a2 2 0 0 1 2 2v6M47 39v6a2 2 0 0 1-2 2h-6M25 47h-6a2 2 0 0 1-2-2v-6" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<rect x="27" y="27" width="10" height="10" rx="2.5" fill="#38BDF8"/>`
  ),

  pip: badge(
    'pip', ...P.indigo,
    `<rect x="14" y="18" width="36" height="28" rx="5.5" stroke="#fff" stroke-width="4"/>` +
    `<rect x="30" y="31" width="15" height="11" rx="3" fill="#FDE047"/>` +
    `<path d="M21 24.5l5 5M26 24.5v5h-5" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  nw: badge(
    'nw', ...P.cyan,
    `<rect x="15" y="21" width="28" height="28" rx="5.5" stroke="#fff" stroke-width="4"/>` +
    `<path d="M33 15h16v16M48.5 15.5L31 33" stroke="#FDE047" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  dl: badge(
    'dl', ...P.emerald,
    `<path d="M32 16v21.5M22.5 29L32 38.5 41.5 29" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M17.5 45.5h29" stroke="#FDE047" stroke-width="5" stroke-linecap="round"/>`
  ),

  download: badge(
    'download', ...P.emerald,
    `<path d="M32 16v21.5M22.5 29L32 38.5 41.5 29" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M17.5 40.5v4.2A2.3 2.3 0 0 0 19.8 47h24.4a2.3 2.3 0 0 0 2.3-2.3v-4.2" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  upload: badge(
    'upload', ...P.blue,
    `<path d="M32 39V17.5M22.5 26L32 16.5 41.5 26" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M17.5 40.5v4.2A2.3 2.3 0 0 0 19.8 47h24.4a2.3 2.3 0 0 0 2.3-2.3v-4.2" stroke="#FDE047" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  timer: badge(
    'timer', ...P.amber,
    `<path d="M26 14h12M32 14v5" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>` +
    `<circle cx="32" cy="34.5" r="14.5" stroke="#fff" stroke-width="4.6"/>` +
    `<path d="M32 26.5v8.5l5.5 4" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M43 22l3.5-3.5" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`
  ),

  clock: badge(
    'clock', ...P.sky,
    `<circle cx="32" cy="32" r="15.5" fill="#fff"/>` +
    `<path d="M32 22v10.5l7.2 4.4" stroke="#0284C7" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="32" cy="32" r="2.2" fill="#0284C7"/>`
  ),

  heart: badge(
    'heart', ...P.rose,
    `<path d="M32 47.8C29.6 46 15.5 36.2 15.5 25.6c0-5.4 4.2-9.6 9.3-9.6 3.1 0 5.7 1.5 7.2 3.9 1.5-2.4 4.1-3.9 7.2-3.9 5.1 0 9.3 4.2 9.3 9.6 0 10.6-14.1 20.4-16.5 22.2z" fill="#fff"/>`
  ),

  heartO: badge(
    'heartO', ...P.berry,
    `<path d="M32 46.8C29.8 45 16.5 35.8 16.5 25.8c0-4.9 3.8-8.8 8.5-8.8 2.9 0 5.4 1.5 7 3.8 1.6-2.3 4.1-3.8 7-3.8 4.7 0 8.5 3.9 8.5 8.8 0 10-13.3 19.2-15.5 21z" stroke="#fff" stroke-width="4.6" stroke-linejoin="round"/>`
  ),

  star: badge(
    'star', ...P.gold,
    `<path d="M32 14.5l5.1 10.3 11.4 1.65-8.25 8.05 1.95 11.35L32 40.5l-10.2 5.35 1.95-11.35-8.25-8.05 11.4-1.65L32 14.5z" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`
  ),

  starO: badge(
    'starO', ...P.amber,
    `<path d="M32 15.5l4.9 9.95 10.95 1.6-7.92 7.72 1.87 10.9L32 40.52l-9.8 5.15 1.87-10.9-7.92-7.72 10.95-1.6L32 15.5z" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>`
  ),

  camera: badge(
    'camera', ...P.indigo,
    `<path d="M16 24.5a4 4 0 0 1 4-4h4.5l2.6-3.8A3 3 0 0 1 29.6 15.4h4.8a3 3 0 0 1 2.5 1.3l2.6 3.8H44a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4v-18z" fill="#fff"/>` +
    `<circle cx="32" cy="33.5" r="7.5" fill="#4F46E5"/>` +
    `<circle cx="32" cy="33.5" r="3.4" fill="#A5F3FC"/>` +
    `<circle cx="42.5" cy="26.2" r="2" fill="#F43F5E"/>`
  ),

  image: badge(
    'image', ...P.teal,
    `<rect x="14.5" y="16.5" width="35" height="31" rx="6" fill="#fff"/>` +
    `<circle cx="25" cy="26.5" r="4" fill="#F59E0B"/>` +
    `<path d="M18.5 42.5l9.5-10.5a2 2 0 0 1 3 .1l5.2 5.8 3.6-3.8a2 2 0 0 1 3 .1l4.7 5.3v3a1.5 1.5 0 0 1-1.5 1.5H20a1.5 1.5 0 0 1-1.5-1.5z" fill="#0D9488"/>`
  ),

  mic: badge(
    'mic', ...P.coral,
    `<rect x="25" y="14.5" width="14" height="22" rx="7" fill="#fff"/>` +
    `<path d="M18.5 31a13.5 13.5 0 0 0 27 0M32 44.5V50M25 50h14" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>`
  ),

  micOff: badge(
    'micOff', ...P.slate,
    `<rect x="25" y="14.5" width="14" height="22" rx="7" fill="#fff" opacity="0.88"/>` +
    `<path d="M19 31a13 13 0 0 0 21.6 9.8M32 44.5V50M25 50h14" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>` +
    `<path d="M17 17l30 30" stroke="#FB7185" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  headphones: badge(
    'headphones', ...P.violet,
    `<path d="M17 34.5V31a15 15 0 0 1 30 0v3.5" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
    `<rect x="13.5" y="31.5" width="9.5" height="16" rx="4.75" fill="#fff"/>` +
    `<rect x="41" y="31.5" width="9.5" height="16" rx="4.75" fill="#fff"/>` +
    `<rect x="21" y="35" width="2.5" height="9" rx="1.25" fill="#FDE047"/>` +
    `<rect x="40.5" y="35" width="2.5" height="9" rx="1.25" fill="#FDE047"/>`
  ),

  radio: badge(
    'radio', ...P.cyan,
    `<circle cx="32" cy="34" r="5" fill="#FDE047"/>` +
    `<path d="M23.5 25.5a12 12 0 0 0 0 17M40.5 25.5a12 12 0 0 1 0 17" stroke="#fff" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M17.5 19.5a20.5 20.5 0 0 0 0 29M46.5 19.5a20.5 20.5 0 0 1 0 29" stroke="#BAE6FD" stroke-width="3.6" stroke-linecap="round"/>`
  ),

  film: badge(
    'film', ...P.obsidian,
    `<rect x="14" y="17" width="36" height="30" rx="5" stroke="#fff" stroke-width="4"/>` +
    `<path d="M23 17v30M41 17v30M14 27h9M14 37h9M41 27h9M41 37h9" stroke="#fff" stroke-width="3.2"/>` +
    `<path d="M29 27l8 5-8 5V27z" fill="#F43F5E"/>`
  ),

  tv: badge(
    'tv', ...P.dark,
    `<rect x="14" y="18" width="36" height="24" rx="5" fill="#fff"/>` +
    `<path d="M24 47.5h16M32 42v5.5" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>` +
    `<path d="M28.5 24.5l9.5 5.5-9.5 5.5v-11z" fill="#3B82F6"/>`
  ),

  hd: badge(
    'hd', ...P.gold,
    `<rect x="13" y="19" width="38" height="26" rx="6" fill="#fff"/>` +
    `<path d="M20 26.5v11M28.5 26.5v11M20 32h8.5" stroke="#B45309" stroke-width="3.4" stroke-linecap="round"/>` +
    `<path d="M35.5 26.5h4.2a5.5 5.5 0 0 1 0 11h-4.2v-11z" stroke="#B45309" stroke-width="3.2" stroke-linejoin="round"/>`
  ),

  // =========================================================================
  // 3. MESSAGING, SOCIAL & PROFILE
  // =========================================================================
  send: badge(
    'send', ...P.blue,
    `<path d="M47.8 16.4a1.6 1.6 0 0 0-2.1-1.9L15.4 26.4a1.6 1.6 0 0 0 .1 3l12.2 4.2 4.2 12.2a1.6 1.6 0 0 0 3 .1l12.9-29.5z" fill="#fff"/>` +
    `<path d="M27.7 33.6l9.6-9.6" stroke="#2563EB" stroke-width="3.2" stroke-linecap="round"/>`
  ),

  reply: badge(
    'reply', ...P.cyan,
    `<path d="M26 20.5L14.5 31 26 41.5V35c9.8 0 16.5 2.5 22 10-1.2-11.5-7.6-19-22-19v-5.5z" fill="#fff"/>`
  ),

  edit: badge(
    'edit', ...P.indigo,
    `<path d="M41.5 16.5a4.5 4.5 0 0 1 6.3 6.3L26.5 44.1l-9.2 2.9 2.9-9.2 21.3-21.3z" fill="#fff"/>` +
    `<path d="M37.5 20.5l6 6" stroke="#4F46E5" stroke-width="3.2" stroke-linecap="round"/>`
  ),

  copy: badge(
    'copy', ...P.slate,
    `<rect x="23" y="23" width="23" height="25" rx="5" fill="#fff"/>` +
    `<path d="M18 39v-20a4 4 0 0 1 4-4h17" stroke="#CBD5E1" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M29 31.5h11M29 38.5h8" stroke="#475569" stroke-width="3" stroke-linecap="round"/>`
  ),

  trash: badge(
    'trash', ...P.rose,
    `<path d="M19 23h26M26.5 23v-4a2.5 2.5 0 0 1 2.5-2.5h6a2.5 2.5 0 0 1 2.5 2.5v4" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>` +
    `<path d="M22.5 23l1.8 22a3.5 3.5 0 0 0 3.5 3.2h8.4a3.5 3.5 0 0 0 3.5-3.2l1.8-22H22.5z" fill="#fff"/>` +
    `<path d="M29 30.5v11M35 30.5v11" stroke="#E11D48" stroke-width="3" stroke-linecap="round"/>`
  ),

  smile: badge(
    'smile', ...P.amber,
    `<circle cx="32" cy="32" r="16.5" fill="#fff"/>` +
    `<circle cx="26.2" cy="27.8" r="2.6" fill="#B45309"/>` +
    `<circle cx="37.8" cy="27.8" r="2.6" fill="#B45309"/>` +
    `<path d="M24 35.5c2 4.6 5.1 6.5 8 6.5s6-1.9 8-6.5" stroke="#B45309" stroke-width="3.4" stroke-linecap="round"/>`
  ),

  sticker: badge(
    'sticker', ...P.fuchsia,
    `<path d="M22 16h20a6 6 0 0 1 6 6v14.5L36.5 48H22a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6z" fill="#fff"/>` +
    `<path d="M36.5 48v-7.5a4 4 0 0 1 4-4H48L36.5 48z" fill="#E9D5FF"/>` +
    `<circle cx="26.5" cy="28" r="2.3" fill="#9333EA"/>` +
    `<circle cx="37.5" cy="28" r="2.3" fill="#9333EA"/>` +
    `<path d="M26 34.5c1.8 2.8 4.2 3.8 6 3.8s4.2-1 6-3.8" stroke="#9333EA" stroke-width="2.8" stroke-linecap="round"/>`
  ),

  gif: badge(
    'gif', ...P.emerald,
    `<rect x="12" y="19" width="40" height="26" rx="7" fill="#fff"/>` +
    `<text x="32" y="37.5" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="16" letter-spacing="0.5" fill="#047857">GIF</text>`
  ),

  bell: badge(
    'bell', ...P.amber,
    `<path d="M32 14.5a2.8 2.8 0 0 1 2.8 2.8v1.2A11.5 11.5 0 0 1 44.5 30v7.5l3.3 4.2a1.5 1.5 0 0 1-1.2 2.4H17.4a1.5 1.5 0 0 1-1.2-2.4l3.3-4.2V30a11.5 11.5 0 0 1 9.7-11.5v-1.2A2.8 2.8 0 0 1 32 14.5z" fill="#fff"/>` +
    `<path d="M27.5 46a4.8 4.8 0 0 0 9 0" fill="#fff"/>`
  ),

  bellOff: badge(
    'bellOff', ...P.slate,
    `<path d="M32 15a2.5 2.5 0 0 1 2.5 2.5v1.1A11.2 11.2 0 0 1 44 29.8v7l3.2 4.1a1.4 1.4 0 0 1-1.1 2.2H18a1.4 1.4 0 0 1-1.1-2.2l3.1-4.1v-7A11.2 11.2 0 0 1 29.5 18.6v-1.1A2.5 2.5 0 0 1 32 15z" fill="#fff" opacity="0.82"/>` +
    `<path d="M28 45a4.4 4.4 0 0 0 8 0" fill="#fff" opacity="0.82"/>` +
    `<path d="M16 16l32 32" stroke="#FB7185" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  block: badge(
    'block', ...P.rose,
    `<circle cx="32" cy="32" r="16" stroke="#fff" stroke-width="5"/>` +
    `<path d="M21 21l22 22" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`
  ),

  shield: badge(
    'shield', ...P.emerald,
    `<path d="M32 13.5l16 6.2v12.8c0 10.6-7.2 17.4-16 20-8.8-2.6-16-9.4-16-20V19.7l16-6.2z" fill="#fff"/>` +
    `<path d="M25.5 32.5l4.8 4.8L39.5 27" stroke="#047857" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  lock: badge(
    'lock', ...P.amber,
    `<path d="M23 28v-5.5a9 9 0 0 1 18 0V28" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>` +
    `<rect x="17" y="27.5" width="30" height="22" rx="6" fill="#fff"/>` +
    `<circle cx="32" cy="36.8" r="3.4" fill="#B45309"/>` +
    `<rect x="30.4" y="38.5" width="3.2" height="5.5" rx="1.6" fill="#B45309"/>`
  ),

  unlock: badge(
    'unlock', ...P.emerald,
    `<path d="M23 27.5v-5.2a9 9 0 0 1 17.4-3.3" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>` +
    `<rect x="17" y="27.5" width="30" height="22" rx="6" fill="#fff"/>` +
    `<circle cx="32" cy="36.8" r="3.4" fill="#047857"/>` +
    `<rect x="30.4" y="38.5" width="3.2" height="5.5" rx="1.6" fill="#047857"/>`
  ),

  logout: badge(
    'logout', ...P.sunset,
    `<path d="M29 17.5H20a4 4 0 0 0-4 4v21a4 4 0 0 0 4 4h9" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M39.5 23.5L48.5 32l-9 8.5M47.5 32H27" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  eye: badge(
    'eye', ...P.cyan,
    `<path d="M12.5 32C16.8 23.5 23.8 19.5 32 19.5S47.2 23.5 51.5 32C47.2 40.5 40.2 44.5 32 44.5S16.8 40.5 12.5 32z" fill="#fff"/>` +
    `<circle cx="32" cy="32" r="7.4" fill="#0284C7"/>` +
    `<circle cx="32" cy="32" r="3.2" fill="#0F172A"/>` +
    `<circle cx="34.8" cy="29.4" r="1.8" fill="#fff"/>`
  ),

  eyeOff: badge(
    'eyeOff', ...P.slate,
    `<path d="M13 32c4.2-8.2 11-12 19-12s14.8 3.8 19 12c-4.2 8.2-11 12-19 12s-14.8-3.8-19-12z" stroke="#fff" stroke-width="4"/>` +
    `<circle cx="32" cy="32" r="5" fill="#fff"/>` +
    `<path d="M16 16l32 32" stroke="#FB7185" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  share: badge(
    'share', ...P.blue,
    `<path d="M40.5 21.5L23.5 32l17 10.5" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="42.5" cy="20" r="6" fill="#FDE047"/>` +
    `<circle cx="21.5" cy="32" r="6" fill="#fff"/>` +
    `<circle cx="42.5" cy="44" r="6" fill="#fff"/>`
  ),

  link: badge(
    'link', ...P.indigo,
    `<path d="M27.5 36.5l9-9" stroke="#FDE047" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M27 25l-4.5 4.5a7.8 7.8 0 0 0 11 11L38 36" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M37 39l4.5-4.5a7.8 7.8 0 0 0-11-11L26 28" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  globe: badge(
    'globe', ...P.sky,
    `<circle cx="32" cy="32" r="16.5" stroke="#fff" stroke-width="4"/>` +
    `<ellipse cx="32" cy="32" rx="7.6" ry="16.5" stroke="#fff" stroke-width="3.2"/>` +
    `<path d="M16.5 26.5h31M16.5 37.5h31" stroke="#BAE6FD" stroke-width="3"/>`
  ),

  pin: badge(
    'pin', ...P.rose,
    `<path d="M32 14.5c-8.3 0-14.5 6.2-14.5 14 0 9.6 11.4 19.6 13.4 21.3a1.7 1.7 0 0 0 2.2 0c2-1.7 13.4-11.7 13.4-21.3 0-7.8-6.2-14-14.5-14z" fill="#fff"/>` +
    `<circle cx="32" cy="28.5" r="5.6" fill="#E11D48"/>`
  ),

  location: badge(
    'location', ...P.coral,
    `<path d="M32 14c-8.3 0-14.5 6.2-14.5 14 0 9.8 11.4 19.8 13.4 21.5a1.7 1.7 0 0 0 2.2 0c2-1.7 13.4-11.7 13.4-21.5 0-7.8-6.2-14-14.5-14z" fill="#fff"/>` +
    `<circle cx="32" cy="28" r="5.8" fill="#F97316"/>` +
    `<circle cx="32" cy="28" r="2.2" fill="#fff"/>`
  ),

  cake: badge(
    'cake', ...P.berry,
    `<rect x="17" y="33" width="30" height="15" rx="4" fill="#fff"/>` +
    `<path d="M17 37.5c2.5 2.4 5 2.4 7.5 0s5-2.4 7.5 0 5 2.4 7.5 0 5-2.4 7.5 0" stroke="#F472B6" stroke-width="3" stroke-linecap="round"/>` +
    `<rect x="22" y="25.5" width="20" height="8" rx="3" fill="#FDE047"/>` +
    `<rect x="30.2" y="18.5" width="3.6" height="7" rx="1.8" fill="#fff"/>` +
    `<path d="M32 12c2.2 2.2 3 4.2 1.8 6a2.3 2.3 0 0 1-3.6 0c-1.2-1.8-.4-3.8 1.8-6z" fill="#FDE047"/>`
  ),

  briefcase: badge(
    'briefcase', ...P.dark,
    `<path d="M25.5 22.5v-3a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3" stroke="#fff" stroke-width="4"/>` +
    `<rect x="14.5" y="22.5" width="35" height="25" rx="5.5" fill="#fff"/>` +
    `<path d="M14.5 32.5h35" stroke="#334155" stroke-width="2.6"/>` +
    `<rect x="28" y="29.5" width="8" height="6.2" rx="2" fill="#F59E0B"/>`
  ),

  grad: badge(
    'grad', ...P.indigo,
    `<path d="M32 17.5L13.5 26.8 32 36l18.5-9.2L32 17.5z" fill="#fff"/>` +
    `<path d="M21 31.8v9.8c0 2.6 4.9 5.4 11 5.4s11-2.8 11-5.4v-9.8l-11 5.4-11-5.4z" fill="#E0E7FF"/>` +
    `<path d="M47 28.5v13" stroke="#FDE047" stroke-width="3.2" stroke-linecap="round"/>` +
    `<circle cx="47" cy="42.5" r="2.8" fill="#FDE047"/>`
  ),

  calendar: badge(
    'calendar', ...P.rose,
    `<rect x="15" y="19.5" width="34" height="29" rx="6" fill="#fff"/>` +
    `<path d="M15 26.5a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v3H15v-3z" fill="#BE123C"/>` +
    `<path d="M24 14.5v8M40 14.5v8" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>` +
    `<rect x="22" y="34.5" width="5.5" height="5.5" rx="1.5" fill="#F43F5E"/>` +
    `<rect x="30" y="34.5" width="5.5" height="5.5" rx="1.5" fill="#FDA4AF"/>` +
    `<rect x="38" y="34.5" width="5.5" height="5.5" rx="1.5" fill="#FDA4AF"/>`
  ),

  wallet: badge(
    'wallet', ...P.emerald,
    `<rect x="14" y="20" width="36" height="27" rx="6.5" fill="#fff"/>` +
    `<path d="M18 20l22-5.5a3 3 0 0 1 3.7 2.2l.8 3.3H18z" fill="#FDE047"/>` +
    `<path d="M37 29h13v9H37a4.5 4.5 0 0 1 0-9z" fill="#047857"/>` +
    `<circle cx="38.2" cy="33.5" r="2.4" fill="#FDE047"/>`
  ),

  trophy: badge(
    'trophy', ...P.gold,
    `<path d="M22 17h20v13a10 10 0 0 1-20 0V17z" fill="#fff"/>` +
    `<path d="M22 20h-4.5a4.5 4.5 0 0 0 0 9H22M42 20h4.5a4.5 4.5 0 0 1 0 9H42" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>` +
    `<rect x="29" y="39.5" width="6" height="6" fill="#fff"/>` +
    `<rect x="23" y="45" width="18" height="4.5" rx="2.25" fill="#fff"/>` +
    `<path d="M32 22.5l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6 1.8-3.6z" fill="#D97706"/>`
  ),

  crown: badge(
    'crown', ...P.gold,
    `<path d="M14.5 42.5L17 21.5l10.2 8.2L32 16l4.8 13.7L47 21.5l2.5 21a2.5 2.5 0 0 1-2.5 2.8H17a2.5 2.5 0 0 1-2.5-2.8z" fill="#fff"/>` +
    `<circle cx="17" cy="20" r="2.8" fill="#FEF08A"/>` +
    `<circle cx="32" cy="14.8" r="3.2" fill="#FEF08A"/>` +
    `<circle cx="47" cy="20" r="2.8" fill="#FEF08A"/>` +
    `<rect x="19" y="40.5" width="26" height="3.2" rx="1.6" fill="#D97706"/>`
  ),

  coin: badge(
    'coin', ...P.amber,
    `<circle cx="32" cy="32" r="16.5" fill="#fff"/>` +
    `<circle cx="32" cy="32" r="12.2" stroke="#D97706" stroke-width="2.8"/>` +
    `<text x="32" y="38.2" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="18" fill="#B45309">$</text>`
  ),

  gift: badge(
    'gift', ...P.rose,
    `<rect x="16" y="29" width="32" height="19" rx="4.5" fill="#fff"/>` +
    `<rect x="13.5" y="22.5" width="37" height="7.5" rx="3" fill="#FEF08A"/>` +
    `<rect x="29.2" y="22.5" width="5.6" height="25.5" fill="#E11D48"/>` +
    `<path d="M32 22.5c-4.5-6-10.5-6-11-2-.4 3.2 4.5 2 11 2zM32 22.5c4.5-6 10.5-6 11-2 .4 3.2-4.5 2-11 2z" fill="#FEF08A"/>`
  ),

  target: badge(
    'target', ...P.coral,
    `<circle cx="32" cy="32" r="16.5" fill="#fff"/>` +
    `<circle cx="32" cy="32" r="11" fill="#E11D48"/>` +
    `<circle cx="32" cy="32" r="6" fill="#fff"/>` +
    `<circle cx="32" cy="32" r="2.8" fill="#F59E0B"/>`
  ),

  dice: badge(
    'dice', ...P.violet,
    `<rect x="15.5" y="15.5" width="33" height="33" rx="8.5" fill="#fff"/>` +
    `<circle cx="24" cy="24" r="3.1" fill="#6D28D9"/>` +
    `<circle cx="40" cy="24" r="3.1" fill="#6D28D9"/>` +
    `<circle cx="32" cy="32" r="3.2" fill="#EC4899"/>` +
    `<circle cx="24" cy="40" r="3.1" fill="#6D28D9"/>` +
    `<circle cx="40" cy="40" r="3.1" fill="#6D28D9"/>`
  ),

  verified: badge(
    'verified', ...P.blue,
    `<path d="M32 13l4.6 4.1 6.2-.5 1.8 5.9 5.5 2.8-1.4 6 1.4 6-5.5 2.8-1.8 5.9-6.2-.5L32 51l-4.6-4.1-6.2.5-1.8-5.9-5.5-2.8 1.4-6-1.4-6 5.5-2.8 1.8-5.9 6.2.5L32 13z" fill="#fff"/>` +
    `<path d="M25.5 32.5l4.6 4.6 9-9.5" stroke="#1D4ED8" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  // =========================================================================
  // 4. STORIES, STUDIO & STICKER EDITOR
  // =========================================================================
  story: badge(
    'story', '#F97316', '#EC4899', '#7C3AED',
    `<circle cx="32" cy="32" r="16" stroke="#fff" stroke-width="3.8" stroke-dasharray="6.4 4.2" stroke-linecap="round"/>` +
    `<circle cx="32" cy="32" r="10.2" fill="#fff"/>` +
    `<path d="M32 27.5v9M27.5 32h9" stroke="#DB2777" stroke-width="3.6" stroke-linecap="round"/>`
  ),

  closeFriends: badge(
    'closeFriends', ...P.emerald,
    `<path d="M32 14.5l5.1 10.3 11.4 1.65-8.25 8.05 1.95 11.35L32 40.5l-10.2 5.35 1.95-11.35-8.25-8.05 11.4-1.65L32 14.5z" fill="#fff"/>`
  ),

  archive: badge(
    'archive', ...P.slate,
    `<rect x="14" y="16" width="36" height="10" rx="3.5" fill="#fff"/>` +
    `<path d="M17.5 27.5h29v16.5a4.5 4.5 0 0 1-4.5 4.5H22a4.5 4.5 0 0 1-4.5-4.5V27.5z" fill="#E2E8F0"/>` +
    `<rect x="26" y="34.5" width="12" height="4.2" rx="2.1" fill="#475569"/>`
  ),

  poll: badge(
    'poll', ...P.blue,
    `<rect x="16" y="18" width="22" height="8" rx="4" fill="#fff"/>` +
    `<rect x="16" y="29" width="32" height="8" rx="4" fill="#FDE047"/>` +
    `<rect x="16" y="40" width="15" height="8" rx="4" fill="#fff" opacity="0.86"/>`
  ),

  question: badge(
    'question', ...P.violet,
    `<path d="M24 24.5c0-4.4 3.5-7.8 8.2-7.8 4.8 0 8.2 3.1 8.2 7.2 0 3.7-2.2 5.6-5.2 7.2-2.2 1.2-3.2 2.4-3.2 4.9" stroke="#fff" stroke-width="5.2" stroke-linecap="round"/>` +
    `<circle cx="32" cy="44.8" r="3.4" fill="#FDE047"/>`
  ),

  sliders: badge(
    'sliders', ...P.coral,
    `<path d="M16 23h32M16 32h32M16 41h32" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity="0.72"/>` +
    `<circle cx="25" cy="23" r="4.8" fill="#fff"/>` +
    `<circle cx="40" cy="32" r="4.8" fill="#FDE047"/>` +
    `<circle cx="29" cy="41" r="4.8" fill="#fff"/>`
  ),

  quiz: badge(
    'quiz', ...P.emerald,
    `<rect x="15" y="16" width="34" height="32" rx="7" fill="#fff"/>` +
    `<path d="M23.5 27.5l3 3 5.5-6" stroke="#059669" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M36 28h7" stroke="#64748B" stroke-width="3.2" stroke-linecap="round"/>` +
    `<circle cx="26.5" cy="38" r="2.6" fill="#CBD5E1"/>` +
    `<path d="M33.5 38h9.5" stroke="#CBD5E1" stroke-width="3.2" stroke-linecap="round"/>`
  ),

  mention: badge(
    'mention', ...P.indigo,
    `<circle cx="32" cy="32" r="7.2" stroke="#fff" stroke-width="4.2"/>` +
    `<path d="M39.2 24.8v9.8a4.2 4.2 0 0 0 8.4 0V32a15.6 15.6 0 1 0-6.2 12.4" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>`
  ),

  hashtag: badge(
    'hashtag', ...P.cyan,
    `<path d="M26 16l-4 32M42 16l-4 32M16 26h32M15 38h32" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>`
  ),

  sparkles: badge(
    'sparkles', ...P.violet,
    `<path d="M30 14l3.5 11.5L45 29l-11.5 3.5L30 44l-3.5-11.5L15 29l11.5-3.5L30 14z" fill="#fff"/>` +
    `<path d="M44 37l1.8 5.2L51 44l-5.2 1.8L44 51l-1.8-5.2L37 44l5.2-1.8L44 37z" fill="#FDE047"/>` +
    `<circle cx="19" cy="18" r="2.4" fill="#FDE047"/>`
  ),

  fire: badge(
    'fire', ...P.sunset,
    `<path d="M33.5 14c1 6.5-2.8 9.2-5 12-1.6-1.8-2.3-4.2-2.2-6.5-5.8 4-9.8 10-9.8 16.5C16.5 44.3 23.4 50 32 50s15.5-5.7 15.5-14c0-9.2-6.8-16.8-14-22z" fill="#fff"/>` +
    `<path d="M32 30.5c3.5 3.2 5.8 6.4 5.8 10a5.8 5.8 0 0 1-11.6 0c0-3.6 2.3-6.8 5.8-10z" fill="#F59E0B"/>`
  ),

  bolt: badge(
    'bolt', ...P.amber,
    `<path d="M36 13.5L18.5 35H31l-3 15.5L45.5 29H33l3-15.5z" fill="#fff" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>`
  ),

  folder: badge(
    'folder', ...P.amber,
    `<path d="M14 23a5 5 0 0 1 5-5h9.2a4 4 0 0 1 3 1.4l2.3 2.6H45a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V23z" fill="#fff"/>` +
    `<path d="M14 28h36v14a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V28z" fill="#FEF3C7"/>`
  ),

  palette: badge(
    'palette', ...P.fuchsia,
    `<path d="M32 14.5c-9.9 0-17.5 7.4-17.5 16.8 0 9.1 7.2 16.2 16.2 16.2 2.8 0 4.5-1.8 4.5-3.8 0-1.1-.4-2.1-1.1-2.9-.7-.8-1-1.6-1-2.5 0-2 1.6-3.5 3.8-3.5h4.2c4.8 0 8.4-3.2 8.4-7.8 0-7.2-7.8-12.5-17.5-12.5z" fill="#fff"/>` +
    `<circle cx="24" cy="27.5" r="3" fill="#F43F5E"/>` +
    `<circle cx="32" cy="22.5" r="3" fill="#F59E0B"/>` +
    `<circle cx="40.5" cy="26.5" r="3" fill="#10B981"/>` +
    `<circle cx="23.5" cy="36.5" r="3" fill="#3B82F6"/>`
  ),

  wallpaper: badge(
    'wallpaper', ...P.indigo,
    `<path d="M15 24v-6a3 3 0 0 1 3-3h6M40 15h6a3 3 0 0 1 3 3v6M49 40v6a3 3 0 0 1-3 3h-6M24 49h-6a3 3 0 0 1-3-3v-6" stroke="#fff" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="25.5" cy="26.5" r="3.4" fill="#FDE047"/>` +
    `<path d="M20 42l8.5-9.5 5 5.2 4.2-4.6L44 42H20z" fill="#fff"/>`
  ),

  sun: badge(
    'sun', ...P.amber,
    `<circle cx="32" cy="32" r="9.5" fill="#fff"/>` +
    `<g stroke="#fff" stroke-width="4.2" stroke-linecap="round">` +
    `<line x1="32" y1="14" x2="32" y2="18.2"/>` +
    `<line x1="32" y1="45.8" x2="32" y2="50"/>` +
    `<line x1="14" y1="32" x2="18.2" y2="32"/>` +
    `<line x1="45.8" y1="32" x2="50" y2="32"/>` +
    `<line x1="19.3" y1="19.3" x2="22.3" y2="22.3"/>` +
    `<line x1="41.7" y1="41.7" x2="44.7" y2="44.7"/>` +
    `<line x1="44.7" y1="19.3" x2="41.7" y2="22.3"/>` +
    `<line x1="22.3" y1="41.7" x2="19.3" y2="44.7"/>` +
    `</g>`
  ),

  moon: badge(
    'moon', ...P.indigo,
    `<path d="M42.8 39.2A14.5 14.5 0 0 1 24.8 21.2c0-2.1.4-4.1 1.2-5.9A15.8 15.8 0 1 0 48.7 38c-1.8.8-3.8 1.2-5.9 1.2z" fill="#fff"/>` +
    `<path d="M42.5 16l1.2 3.2L47 20.5l-3.3 1.2L42.5 25l-1.2-3.3-3.3-1.2 3.3-1.3 1.2-3.2z" fill="#FDE047"/>`
  ),

  restore: badge(
    'restore', ...P.teal,
    `<path d="M18.5 28A14.5 14.5 0 1 1 21 40.5" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M17.5 18.5v9.8h9.8" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M32 25v7.5l5 3" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  undo: badge(
    'undo', ...P.slate,
    `<path d="M24 22l-9 8.5 9 8.5" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M16 30.5h20a10 10 0 0 1 0 20h-4" stroke="#fff" stroke-width="4.8" stroke-linecap="round"/>`
  ),

  scissors: badge(
    'scissors', ...P.rose,
    `<circle cx="21.5" cy="22.5" r="5.5" stroke="#fff" stroke-width="3.8"/>` +
    `<circle cx="21.5" cy="41.5" r="5.5" stroke="#fff" stroke-width="3.8"/>` +
    `<path d="M26 25.5L47.5 41.5M26 38.5L47.5 22.5" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>`
  ),

  type: badge(
    'type', ...P.dark,
    `<path d="M18 20h28M32 20v26M25 46h14" stroke="#fff" stroke-width="5.2" stroke-linecap="round"/>` +
    `<circle cx="44" cy="43" r="3.4" fill="#38BDF8"/>`
  ),

  export: badge(
    'export', ...P.blue,
    `<path d="M32 37.5V16M23.5 24L32 15.5 40.5 24" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M17.5 31.5v11.5a4 4 0 0 0 4 4h21a4 4 0 0 0 4-4V31.5" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>`
  ),

  rotateCw: badge(
    'rotateCw', ...P.cyan,
    `<path d="M45.5 27a14.5 14.5 0 1 0-1.2 12" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M46.5 17.5v10h-10" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  flipH: badge(
    'flipH', ...P.violet,
    `<path d="M32 15v34" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="4 4"/>` +
    `<path d="M26 21L15 38h11V21z" fill="#fff"/>` +
    `<path d="M38 21l11 17H38V21z" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/>`
  ),

  flipV: badge(
    'flipV', ...P.violet,
    `<path d="M15 32h34" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="4 4"/>` +
    `<path d="M23 26L40 15v11H23z" fill="#fff"/>` +
    `<path d="M23 38l17 11V38H23z" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/>`
  ),

  eraser: badge(
    'eraser', ...P.berry,
    `<path d="M22.5 46l-7.5-7.5a3.5 3.5 0 0 1 0-5l17-17a3.5 3.5 0 0 1 5 0l11.5 11.5a3.5 3.5 0 0 1 0 5L35 46H22.5z" fill="#fff"/>` +
    `<path d="M23 30l12 12" stroke="#EC4899" stroke-width="3"/>` +
    `<path d="M20 46h28" stroke="#FDE047" stroke-width="3.6" stroke-linecap="round"/>`
  ),

  brush: badge(
    'brush', ...P.sunset,
    `<path d="M44.5 16.5a4 4 0 0 1 3 6.6L32.8 38.2l-7-7L40.9 16.1a4 4 0 0 1 3.6.4z" fill="#fff"/>` +
    `<path d="M25.5 32.5c-5 0-8.5 3.5-8.5 8.5 0 2.5-.8 4.4-2.5 6 4.2 1.8 11.8 1.8 15.2-2.2 2.4-2.8 2.1-6.5-.2-9.2l-4-3.1z" fill="#FDE047"/>`
  ),

  // =========================================================================
  // 5. PLATFORMS, UPDATES & SYSTEM
  // =========================================================================
  shorts: badge(
    'shorts', '#FF1E42', '#E11D48', '#991B1B',
    `<path d="M39.8 18.6c-2.1-3.3-6.5-4.3-9.8-2.2l-10.1 6.2c-2.3 1.4-3.7 4-3.4 6.7.2 2 1.3 3.7 2.8 4.8l-1 .6c-3.3 2.1-4.3 6.5-2.2 9.8 2.1 3.3 6.5 4.3 9.8 2.2l10.1-6.2c2.3-1.4 3.7-4 3.4-6.7-.2-2-1.3-3.7-2.8-4.8l1-.6c3.3-2.1 4.3-6.5 2.2-9.8z" fill="#fff"/>` +
    `<path d="M27.8 26.2l10.2 5.8-10.2 5.8V26.2z" fill="#E11D48"/>`
  ),

  youtube: badge(
    'youtube', '#FF3B5C', '#EF4444', '#B91C1C',
    `<rect x="13" y="19.5" width="38" height="25" rx="7.5" fill="#fff"/>` +
    `<path d="M28.5 26.2l11.2 5.8-11.2 5.8V26.2z" fill="#DC2626"/>`
  ),

  google: badge(
    'google', ...P.pearl,
    `<path d="M46.5 32.4c0-1.1-.1-2.1-.3-3.1H32v5.9h8.2c-.35 1.9-1.45 3.5-3.1 4.6v3.8h5c2.9-2.7 4.4-6.7 4.4-11.2z" fill="#4285F4"/>` +
    `<path d="M32 47c4.1 0 7.5-1.35 10-3.65l-5-3.8c-1.35.9-3.05 1.45-5 1.45-3.85 0-7.15-2.6-8.3-6.1h-5.1v3.95A15 15 0 0 0 32 47z" fill="#34A853"/>` +
    `<path d="M23.7 34.9a9 9 0 0 1 0-5.8v-3.95h-5.1a15 15 0 0 0 0 13.7l5.1-3.95z" fill="#FBBC05"/>` +
    `<path d="M32 23c2.2 0 4.2.75 5.75 2.25l4.3-4.3A14.95 14.95 0 0 0 32 17a15 15 0 0 0-13.4 8.15l5.1 3.95C24.85 25.6 28.15 23 32 23z" fill="#EA4335"/>`,
    { light: true, noShadow: true }
  ),

  upd: badge(
    'upd', ...P.cyan,
    `<path d="M45.5 27a14.5 14.5 0 1 0-1.2 12" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>` +
    `<path d="M46.5 17.5v9.8h-9.8" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M32 38.5V26.5M27.5 31l4.5-4.5 4.5 4.5" stroke="#FDE047" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  down: badge(
    'down', ...P.slate,
    `<path d="M18.5 25.5L32 39l13.5-13.5" stroke="#fff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  apk: badge(
    'apk', ...P.lime,
    `<path d="M20 34v-4a12 12 0 0 1 24 0v4H20z" fill="#fff"/>` +
    `<path d="M24 20l-3.5-4.5M40 20l3.5-4.5" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>` +
    `<circle cx="27" cy="27.5" r="2.2" fill="#3F6212"/>` +
    `<circle cx="37" cy="27.5" r="2.2" fill="#3F6212"/>` +
    `<rect x="20" y="36.5" width="24" height="12" rx="4" fill="#fff"/>` +
    `<path d="M32 39.5v6M29 42.5l3 3 3-3" stroke="#3F6212" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  warning: badge(
    'warning', ...P.amber,
    `<path d="M29.4 16.8a3 3 0 0 1 5.2 0l14.5 25.5A3 3 0 0 1 46.5 47H17.5a3 3 0 0 1-2.6-4.7l14.5-25.5z" fill="#fff"/>` +
    `<rect x="30" y="25.5" width="4" height="10.5" rx="2" fill="#B45309"/>` +
    `<circle cx="32" cy="41.2" r="2.5" fill="#B45309"/>`
  ),

  error: badge(
    'error', ...P.rose,
    `<circle cx="32" cy="32" r="16" fill="#fff"/>` +
    `<path d="M26 26l12 12M38 26L26 38" stroke="#E11D48" stroke-width="4.4" stroke-linecap="round"/>`
  ),

  success: badge(
    'success', ...P.emerald,
    `<circle cx="32" cy="32" r="16" fill="#fff"/>` +
    `<path d="M24.5 32.5l5.2 5.2 10.2-10.5" stroke="#047857" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`
  ),

  bookmark: badge(
    'bookmark', ...P.violet,
    `<path d="M21 16a3.5 3.5 0 0 1 3.5-3.5h15A3.5 3.5 0 0 1 43 16v32.5L32 41.2 21 48.5V16z" fill="#fff"/>`
  ),

  bookmarkO: badge(
    'bookmarkO', ...P.indigo,
    `<path d="M22 17a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v30.5l-10-6.8-10 6.8V17z" stroke="#fff" stroke-width="4.2" stroke-linejoin="round"/>`
  ),

  comment: badge(
    'comment', ...P.sky,
    `<path d="M16 21a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H27l-8.5 6.5V41A5 5 0 0 1 16 36V21z" fill="#fff"/>` +
    `<path d="M23.5 25.5h17M23.5 32.5h11.5" stroke="#0284C7" stroke-width="3.2" stroke-linecap="round"/>`
  ),

  phone: badge(
    'phone', ...P.emerald,
    `<path d="M22.5 16.5l5.5 7.5-3.6 3.6c2.6 4.7 6.3 8.4 11 11l3.6-3.6 7.5 5.5-2.6 5.2a4.5 4.5 0 0 1-4.8 2.4C26.5 46.2 17.8 37.5 15.9 23.9a4.5 4.5 0 0 1 2.4-4.8l4.2-2.6z" fill="#fff"/>`
  ),

  mail: badge(
    'mail', ...P.blue,
    `<rect x="14" y="19" width="36" height="26" rx="6" fill="#fff"/>` +
    `<path d="M16.5 22.5L32 34l15.5-11.5" stroke="#2563EB" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
};

const IG_SVGS = {
  mic: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`,
  img: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
  stk: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5Z"/><path d="M15 2v5a1.5 1.5 0 0 0 1.5 1.5H21"/><circle cx="9.5" cy="13" r=".8" fill="currentColor"/><circle cx="14.5" cy="13" r=".8" fill="currentColor"/><path d="M9.5 16.2c1.2.9 3.8.9 5 0"/></svg>`,
  cam: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  send: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>`,
  like: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>`,
};

const UI_SVGS = { ...icons };
icons.IG_SVGS = IG_SVGS;
icons.UI_SVGS = UI_SVGS;

module.exports = icons;