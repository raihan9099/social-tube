let SVG_ICONS = {};
// Master default for suggestion features (search suggestions + Messenger People SUGGESTED section).
// Set to false to disable suggestions by default for all users (users can still toggle in You -> Suggestions).
const DEFAULT_SUGGESTIONS = false;
const DEFAULT_SEARCH_SUGGESTIONS = true;
try { SVG_ICONS = require('./svg.js'); } catch (e) { SVG_ICONS = {}; }
const FONT_LINK = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap">';

const EMOJI_FONT_CSS = `
@font-face{
  font-family:"WhatsAppEmoji";
  src:url("/WhatsAppEmoji.ttf") format("truetype");
  font-display:swap;
}
.wa-emoji{
  font-family:"WhatsAppEmoji","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;
  font-style:normal;
  font-weight:700;
}
`;

const THEME_BOOT = '<script>try{var g=function(k,d){var v=localStorage.getItem("mx_"+k);return v==null?d:JSON.parse(v)};var t=g("theme","dark");var dk=t==="dark"||t==="black"||(t==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);var h=document.documentElement;h.dataset.theme=dk?"dark":"light";h.dataset.black=t==="black"?"1":"0";h.dataset.font=g("font","inter");var m=document.querySelector("meta[data-sync]");if(m)m.content=dk?"#000000":"#eaf1f8"}catch(e){}</script>';

const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(String(c || '').trim()) ? String(c).trim() : '#ff5a3c');

const BASE_CSS = `
:root{--a:#ff5a3c;--bg:#eaf1f8;--sf:#ffffff;--s2:#dfe8f3;--tx:#0f1d2e;--mu:#566a82;--ln:#cfdbe9;--ok:#16a34a;--bad:#ef4444;--hov:rgba(15,29,46,.06);--font:"Inter","Hind Siliguri","Noto Sans Bengali","Noto Sans Devanagari",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--emoji-font:"WhatsAppEmoji","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;--sat:0px;--sab:env(safe-area-inset-bottom,0px)}
html[data-theme=dark]{--bg:#000000;--sf:#06080d;--s2:#0b0e15;--tx:#f4f8ff;--mu:#8c9ab2;--ln:rgba(190,218,255,.13);--hov:rgba(56,189,248,.09)}
html[data-font=siliguri]{--font:"Hind Siliguri","Noto Sans Bengali","Noto Sans Devanagari","Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
html[data-font=bengali]{--font:"Noto Sans Bengali","Hind Siliguri","Noto Sans Devanagari",system-ui,sans-serif}
html[data-font=devanagari]{--font:"Noto Sans Devanagari","Noto Sans Bengali","Hind Siliguri",system-ui,sans-serif}
html[data-font=inter]{--font:"Inter","Hind Siliguri","Noto Sans Bengali","Noto Sans Devanagari",system-ui,sans-serif}
html[data-font=system]{--font:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali","Noto Sans Devanagari",sans-serif}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--bg);color:var(--tx);font:15px/1.45 var(--font);-webkit-text-size-adjust:100%;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
input,textarea,select,button{font:inherit;color:inherit}
button{background:none;border:0;padding:0;cursor:pointer}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid color-mix(in srgb,var(--a) 75%,#38bdf8);outline-offset:2px}
a{color:inherit}
.hide{display:none!important}
.grow{flex:1;min-width:0}
::-webkit-scrollbar{width:5px;height:5px}
::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--mu) 36%,transparent);border-radius:99px}
::-webkit-scrollbar-track{background:transparent}
`;

const APP_CSS = `
:root{--a:#ef4444;--bg:#eaf1f8;--sf:#ffffff;--s2:#dfe8f3;--tx:#0f1d2e;--mu:#566a82;--ln:#cfdbe9;--hov:rgba(15,29,46,.07);--chip:#e1eaf5;--chipx:#0f1d2e;--chipt:#f8fbff;--glass:rgba(246,250,255,.86);--rim:rgba(255,255,255,.78);--card-shd:0 6px 22px rgba(15,29,46,.065),0 1px 2px rgba(15,29,46,.04);--card-shd-hi:0 14px 36px rgba(15,29,46,.12),0 2px 6px rgba(15,29,46,.06);--aura:radial-gradient(circle at 8% 0%,rgba(125,211,252,.22),transparent 42%),radial-gradient(circle at 92% 100%,rgba(165,180,252,.18),transparent 44%)}
html[data-theme=dark]{--bg:#000000;--sf:#06080d;--s2:#0b0e15;--tx:#f1f6ff;--mu:#8a9cb5;--ln:rgba(190,218,255,.13);--hov:rgba(190,218,255,.08);--chip:#0b0e15;--chipx:#f2f6ff;--chipt:#000000;--glass:rgba(0,0,0,.88);--rim:rgba(255,255,255,.08);--card-shd:0 12px 34px rgba(0,0,0,.85),0 0 26px rgba(56,189,248,.07),inset 0 1px rgba(255,255,255,.06);--card-shd-hi:0 20px 48px rgba(0,0,0,.94),0 0 36px rgba(56,189,248,.13),inset 0 1px rgba(255,255,255,.12);--aura:radial-gradient(circle at 12% 0%,rgba(56,189,248,.11),transparent 42%),radial-gradient(circle at 88% 100%,rgba(99,102,241,.09),transparent 44%)}
html[data-black="1"][data-theme=dark]{--bg:#000000;--sf:#04060a;--s2:#090c12;--ln:rgba(190,218,255,.14);--chip:#090c12;--glass:rgba(0,0,0,.92);--aura:radial-gradient(circle at 12% 0%,rgba(56,189,248,.09),transparent 42%),radial-gradient(circle at 88% 100%,rgba(99,102,241,.07),transparent 44%)}
html,body{overflow:hidden;overscroll-behavior:none;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
input{-webkit-user-select:text;user-select:text}
#app{position:fixed;left:0;right:0;top:0;bottom:0;height:100%;height:100dvh;max-width:540px;margin:0 auto;background:var(--aura),var(--bg);display:flex;flex-direction:column;overflow:hidden;transition:none!important}
@media(min-width:560px){body{background:radial-gradient(circle at 50% 0%,color-mix(in srgb,var(--s2) 60%,var(--bg)),var(--bg))}#app{box-shadow:0 0 0 1px var(--ln),0 28px 80px rgba(2,6,23,.42)}}
.top{flex:none;display:flex;align-items:center;gap:4px;padding:4px 10px 4px 14px;min-height:46px;background:var(--glass);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);border-bottom:1px solid var(--ln);box-shadow:inset 0 -1px 0 var(--rim);z-index:5}
.logo{display:flex;align-items:center;gap:7px;flex:1;min-width:0;font-weight:800;font-size:21px;letter-spacing:-1.05px}
.logo span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top .ib:first-child{margin-left:-8px}
.top.g{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;padding-right:6px}
.top.g .logo{flex:none;min-width:0}
.tr{display:flex;justify-content:flex-end;align-items:center}
.mtg{position:relative;display:flex;background:var(--chip);border:1px solid var(--ln);border-radius:19px;padding:3px;height:37px;box-shadow:inset 0 1px 2px rgba(0,0,0,.08);opacity:0;transform:translateY(-18px) scale(.9);pointer-events:none;transition:opacity .35s ease,transform .5s cubic-bezier(.2,1.35,.4,1)}
.mtg.in{opacity:1;transform:none;pointer-events:auto}
.mtg .thumb{position:absolute;left:3px;top:3px;bottom:3px;width:56px;border-radius:15px;background:var(--chipx);box-shadow:0 3px 10px rgba(0,0,0,.22);transition:transform .32s cubic-bezier(.3,.9,.3,1)}
.mtg[data-mode=video] .thumb{transform:translateX(56px)}
.mtg button{position:relative;z-index:1;width:56px;font-size:13px;font-weight:600;color:var(--tx);transition:color .25s;display:flex;align-items:center;justify-content:center;gap:4px}
.mtg[data-mode=audio] button[data-m=audio],.mtg[data-mode=video] button[data-m=video]{color:var(--chipt)}
@media(max-width:400px){.logo{font-size:17px;gap:4px}.logo svg{width:26px;height:18px}.mtg button{font-size:12.5px}}
.qpill{flex:1;min-width:0;height:40px;border-radius:20px;background:var(--s2);border:1px solid var(--ln);display:flex;align-items:center;padding:0 16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font-weight:500;box-shadow:inset 0 1px 2px rgba(0,0,0,.05)}
.ib{width:42px;height:42px;border-radius:50%;display:inline-grid;place-items:center;flex:none;color:var(--tx);position:relative;transition:background .15s,transform .12s,color .15s}
.ib:hover{background:var(--hov)}
.ib:active{background:var(--hov);transform:scale(.92)}
.ib.on{color:var(--a)}
.ib.wh{color:#fff}
.ib.wh:active{background:rgba(255,255,255,.2)}
.me-av{width:33px;height:33px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;font-size:13px;overflow:hidden;border:2px solid var(--sf);box-shadow:0 0 0 1px var(--ln),0 3px 10px rgba(0,0,0,.18)}
.me-av img{width:100%;height:100%;object-fit:cover}
.me-av.av-bot,.avc.av-bot,.ttsh-row .av.av-bot{border-radius:50%!important;border:0!important;background:transparent!important;box-shadow:none!important;overflow:hidden!important}
.me-av.av-bot img,.avc.av-bot img,.ttsh-row .av.av-bot img{width:100%;height:100%;aspect-ratio:1/1;border-radius:50%!important;object-fit:contain!important;background:transparent!important}
.chips{flex:none;display:flex;gap:8px;overflow-x:auto;padding:9px 12px 10px;scrollbar-width:none;background:var(--glass);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);border-bottom:1px solid var(--ln)}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;padding:0 15px;height:34px;border-radius:12px;background:var(--chip);border:1px solid var(--ln);font-weight:600;font-size:13px;white-space:nowrap;transition:background .16s,color .16s,transform .12s,box-shadow .16s,border-color .16s}
.chip:hover{border-color:color-mix(in srgb,var(--mu) 45%,var(--ln))}
.chip:active{transform:scale(.95)}
.chip.on{background:var(--chipx);color:var(--chipt);border-color:transparent;box-shadow:0 4px 14px rgba(0,0,0,.18)}
#views{flex:1;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-top:4px;padding-bottom:14px}
.vc{cursor:pointer;margin:0 11px 15px;padding:0 0 13px;border-radius:22px;background:var(--sf);border:1px solid var(--ln);box-shadow:var(--card-shd);overflow:hidden;transition:transform .18s cubic-bezier(.22,1,.36,1),box-shadow .18s ease,border-color .18s ease}
@media(hover:hover){.vc:hover{transform:translateY(-2px);box-shadow:var(--card-shd-hi);border-color:color-mix(in srgb,var(--a) 28%,var(--ln))}}
.vc:active{transform:scale(.984)}
.vc .tb{position:relative;aspect-ratio:16/9;background:var(--s2);overflow:hidden;margin:0;border-radius:0}
.vc .tb::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 58%,rgba(4,9,18,.28));pointer-events:none}
.vc .tb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s ease}
@media(hover:hover){.vc:hover .tb img{transform:scale(1.03)}}
.du{position:absolute;right:9px;bottom:9px;z-index:2;background:rgba(6,12,22,.82);color:#fff;font-size:11.5px;font-weight:700;padding:2.5px 8px;border-radius:8px;line-height:1.45;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.14);font-variant-numeric:tabular-nums}
.np{position:absolute;left:9px;top:9px;z-index:2;background:linear-gradient(135deg,var(--a),color-mix(in srgb,var(--a) 72%,#0284c7));color:#fff;font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:12px;display:none;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(0,0,0,.32)}
.itm.cur .np{display:flex}
.np i{display:inline-flex;align-items:flex-end;gap:2px;height:11px}
.np i b{display:block;width:2px;height:4px;background:#fff;border-radius:1px}
body.playing .itm.cur .np i b{animation:eq .9s infinite ease-in-out}
.np i b:nth-child(2){animation-delay:.2s!important}
.np i b:nth-child(3){animation-delay:.4s!important}
@keyframes eq{0%,100%{height:3px}50%{height:11px}}
.vc .inf{display:flex;gap:12px;padding:12px 7px 0 13px}
.ca{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;font-size:15px;flex:none;overflow:hidden;box-shadow:0 3px 10px rgba(0,0,0,.18),inset 0 1px rgba(255,255,255,.22)}
.vc .mid{flex:1;min-width:0}
.vc .mid b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:650;font-size:14.7px;line-height:1.34;letter-spacing:-.15px}
.vc .mid span,.vr .mid span{display:block;color:var(--mu);font-size:12.5px;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vc .ib{margin-top:-4px;width:38px;height:38px}
.vr{display:flex;gap:12px;padding:9px 9px 9px 10px;margin:0 11px 10px;border-radius:18px;background:var(--sf);border:1px solid var(--ln);box-shadow:var(--card-shd);cursor:pointer;align-items:flex-start;transition:transform .15s,background .15s,box-shadow .15s}
@media(hover:hover){.vr:hover{box-shadow:var(--card-shd-hi);border-color:color-mix(in srgb,var(--a) 24%,var(--ln))}}
.vr:active{background:var(--hov);transform:scale(.988)}
.vr .tb{position:relative;width:162px;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:var(--s2);flex:none;box-shadow:0 2px 8px rgba(0,0,0,.12)}
.vr .tb img{width:100%;height:100%;object-fit:cover;display:block}
.vr .mid{flex:1;min-width:0;padding-top:2px}
.vr .mid b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:650;font-size:14px;line-height:1.32}
.vr .ib{width:36px;height:36px;margin-top:-4px}
.vr .np{left:5px;top:5px;font-size:11px;padding:1.5px 6px}
.itm.cur .mid b{color:var(--a)}
.sk .tb,.sk .ca,.sk .l1,.sk .l2{background:linear-gradient(90deg,var(--s2),color-mix(in srgb,var(--ln) 85%,var(--sf)),var(--s2));background-size:200% 100%;animation:sh 1.25s ease-in-out infinite}
.sk .l1{height:14px;border-radius:7px;width:88%}
.sk .l2{height:11px;border-radius:6px;width:50%;margin-top:8px}
@keyframes sh{to{background-position:-200% 0}}
.empty{text-align:center;color:var(--mu);padding:48px 28px}
.empty p{margin:0 0 6px;color:var(--tx);font-weight:650;font-size:16.5px}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:0 17px;height:39px;border-radius:19px;background:var(--chip);font-weight:650;font-size:14px;border:1px solid var(--ln);transition:transform .12s,box-shadow .15s,background .15s}
.btn:active{transform:scale(.95)}
.btn.pri{background:linear-gradient(135deg,var(--a),color-mix(in srgb,var(--a) 78%,#0284c7));color:#fff;border-color:transparent;box-shadow:0 6px 18px color-mix(in srgb,var(--a) 32%,transparent)}
.btn.dng{color:#ef4444}
.more{display:block;margin:10px auto 28px}
.seg{display:flex;gap:8px;padding:8px 12px 10px;overflow-x:auto;scrollbar-width:none}
.seg::-webkit-scrollbar{display:none}
.seg button{flex:none;padding:0 15px;height:34px;border-radius:17px;background:var(--chip);border:1px solid var(--ln);font-weight:600;font-size:13.5px;transition:background .15s,color .15s,box-shadow .15s}
.seg button.on{background:var(--chipx);color:var(--chipt);border-color:transparent;box-shadow:0 3px 10px rgba(0,0,0,.16)}
#mini{flex:none;position:relative;display:flex;align-items:center;gap:10px;margin:5px 10px 7px;padding:5px 6px 5px 5px;background:var(--glass);-webkit-backdrop-filter:blur(26px) saturate(1.6);backdrop-filter:blur(26px) saturate(1.6);border:1px solid var(--ln);border-radius:20px;height:64px;overflow:hidden;box-shadow:0 12px 32px rgba(2,6,23,.24),inset 0 1px var(--rim)}
#mini .th{width:84px;height:100%;background:#000;flex:none;cursor:pointer;border-radius:14px;overflow:hidden;box-shadow:0 3px 10px rgba(0,0,0,.22)}
#mini .th img{width:100%;height:100%;object-fit:cover;display:block}
#mini .mid{flex:1;min-width:0;cursor:pointer}
#mini .mid b{display:block;font-weight:650;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mini .mid span{display:block;color:var(--mu);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mini .pg{position:absolute;left:14px;right:14px;bottom:0;height:3px;border-radius:3px;background:color-mix(in srgb,var(--ln) 80%,transparent);overflow:hidden}
#mini .pg i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--a),#38bdf8);box-shadow:0 0 8px var(--a)}
#nav{flex:none;display:flex;background:var(--glass);-webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);padding-bottom:var(--sab);border-top:1px solid var(--ln);box-shadow:inset 0 1px var(--rim)}
.nav{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 0 6px;color:var(--mu);font-size:10.5px;font-weight:500;transition:color .16s,transform .12s}
.nav:active{transform:scale(.94)}
.nav.on{font-weight:700;color:var(--tx)}
.nav.on::after{content:"";position:absolute;top:0;left:24%;right:24%;height:3px;border-radius:0 0 4px 4px;background:linear-gradient(90deg,var(--a),#38bdf8);box-shadow:0 2px 10px color-mix(in srgb,var(--a) 55%,transparent)}
.nav .mbadge{position:absolute!important;top:3px;left:calc(50% + 6px);margin:0!important;background:#0084ff!important;box-shadow:0 2px 8px rgba(0,132,255,.45)}
.spw{position:fixed;inset:0;z-index:55;background:var(--aura),var(--bg);display:flex;flex-direction:column;max-width:540px;margin:0 auto;padding-top:0}
.sph{display:flex;align-items:center;gap:6px;padding:8px 10px 8px 6px;flex:none;border-bottom:1px solid var(--ln)}
.sph-form{flex:1;min-width:0;display:flex;align-items:center;gap:6px}
.sph-box{position:relative;flex:1;min-width:0;display:flex;align-items:center}
.sph input{flex:1;min-width:0;width:100%;height:42px;border:1px solid var(--ln);outline:0;background:var(--sf);border-radius:21px;padding:0 36px 0 16px;color:var(--tx);font-size:16px;box-shadow:inset 0 1px 2px rgba(0,0,0,.04);-webkit-appearance:none;appearance:none}
.sph input::-webkit-search-cancel-button,.sph input::-webkit-search-decoration{display:none;-webkit-appearance:none}
.sph input:focus{border-color:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 18%,transparent)}
.sph-clr{position:absolute;right:4px;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--mu);background:transparent;border:0;cursor:pointer;padding:0}
.sph-clr[hidden]{display:none}
.sph-clr:active{background:var(--hov);color:var(--tx)}
.sph-go{flex:none;width:42px;height:42px;border-radius:50%;border:0;display:flex;align-items:center;justify-content:center;background:var(--a);color:#fff;cursor:pointer;box-shadow:0 4px 12px color-mix(in srgb,var(--a) 32%,transparent);transition:transform .12s,opacity .12s}
.sph-go:active{transform:scale(.93)}
.spl{flex:1;overflow-y:auto;overscroll-behavior:contain}
.sg{display:flex;align-items:center;gap:14px;width:100%;padding:0 8px 0 18px;height:50px;text-align:left;transition:background .12s}
.sg:active{background:var(--hov)}
.sg span.t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15.5px}
.sg svg{color:var(--mu);flex:none}
.up-bar{display:flex;align-items:center;gap:11px;margin:8px 11px 10px;padding:11px 14px;border-radius:18px;background:var(--sf);border:1px solid color-mix(in srgb,var(--a) 65%,var(--ln));cursor:pointer;font-size:13.5px;box-shadow:var(--card-shd)}
.up-bar b{display:block;font-size:13.5px}
.up-bar small{display:block;color:var(--mu);font-size:12px}
.up-badge{display:inline-block;padding:2px 8px;border-radius:10px;background:linear-gradient(135deg,var(--a),#0284c7);color:#fff;font-size:11px;font-weight:700;vertical-align:middle}
.up-meta{margin:6px 18px 8px;padding:11px 13px;border-radius:14px;background:var(--s2);font-size:13px;border:1px solid var(--ln)}
.up-meta b{font-size:14px}
.up-meta small{display:block;color:var(--mu);font-size:12px;margin-top:2px}
.up-notes{margin:0 18px 8px;padding:11px 13px;border-radius:14px;background:var(--s2);font-size:13px;white-space:pre-wrap;max-height:160px;overflow-y:auto;border:1px solid var(--ln)}
.sw{position:fixed;inset:0;z-index:100;background:rgba(4,9,18,0);display:flex;align-items:flex-end;justify-content:center;padding:0 10px calc(10px + var(--sab));transition:background .22s}
.sw.on{background:rgba(4,9,18,.54);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
.sh{width:100%;max-width:400px;background:var(--sf);border:1px solid var(--ln);border-radius:28px;padding:10px 0 16px;max-height:78%;overflow-y:auto;transform:translateY(110%) scale(.96);opacity:0;transition:transform .28s cubic-bezier(.22,1,.36,1),opacity .2s;overscroll-behavior:contain;box-shadow:0 24px 64px rgba(2,6,23,.48),inset 0 1px var(--rim);scrollbar-width:none}
.sh::-webkit-scrollbar{display:none}
.sw.on .sh{transform:none;opacity:1}
.grab{display:block;width:38px;height:4.5px;border-radius:3px;background:var(--mu);opacity:.38;margin:0 auto 10px}
.sh h3{margin:0 18px 2px;font-size:17px;font-weight:750;letter-spacing:-.2px}
.sh .tt{margin:0 18px 8px;color:var(--mu);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sh>.f,.sh>.acts{margin-left:18px;margin-right:18px}
.opt{display:flex;align-items:center;gap:16px;width:100%;padding:0 18px;height:48px;text-align:left;font-size:14.5px;font-weight:500;transition:background .12s}
.opt:hover,.opt:active{background:var(--hov)}
.opt svg{color:var(--tx);flex:none}
.opt.dng{color:#ef4444}
.opt.dng svg{color:#ef4444}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:9px;padding:6px 18px 10px}
.grid2 button{padding:13px 10px;border-radius:16px;background:var(--chip);border:1px solid var(--ln);font-weight:650;text-align:center;font-size:14px;transition:transform .12s,border-color .15s}
.grid2 button:active{transform:scale(.97)}
.grid2 button small{display:block;color:var(--mu);font-weight:400;font-size:11.5px;margin-top:2px}
.dl-lbl{padding:10px 18px 2px;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mu)}
.off-tag{display:inline-block;padding:1px 6px;border-radius:6px;background:rgba(14,165,233,.16);color:#38bdf8;font-size:10px;font-weight:700;letter-spacing:.04em;margin-right:5px;vertical-align:1px}
.off-tag.vid{background:rgba(16,185,129,.16);color:#34d399}
.off-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 12px 10px;font-size:12.5px;color:var(--mu)}
.f{display:block;width:calc(100% - 36px);padding:12px 14px;border-radius:14px;border:1px solid var(--ln);background:var(--s2);outline:0;margin-top:8px;color:var(--tx)}
.f:focus{border-color:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 18%,transparent)}
.acts{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.ps{padding:5px 18px 8px}
.ps b{display:block;font-size:12px;color:var(--mu);font-weight:600;margin-bottom:6px;letter-spacing:.2px}
.pcs{display:flex;flex-wrap:wrap;gap:6px}
.pc{padding:0 12px;height:30px;border-radius:15px;background:var(--chip);font-size:13px;font-weight:500}
.pc.on{background:var(--chipx);color:var(--chipt)}
.sec{margin:10px 18px 2px;font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--a)}
.trow{display:flex;align-items:center;gap:12px;padding:6px 18px;min-height:46px;cursor:pointer}
.trow:active{background:var(--hov)}
.trow small{display:block;color:var(--mu);font-size:11.5px;margin-top:1px}
.spdbig{text-align:center;padding:2px 0 0}
.spdbig b{font-size:34px;font-weight:700;letter-spacing:-1px;font-variant-numeric:tabular-nums}
.rng{-webkit-appearance:none;appearance:none;width:100%;height:28px;background:none;outline:0;margin:0}
.rng::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:var(--ln)}
.rng::-moz-range-track{height:4px;border-radius:2px;background:var(--ln)}
.rng::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:var(--a);margin-top:-8px;border:0}
.rng::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:var(--a);border:0}
.srow{display:flex;justify-content:space-between;gap:12px;padding:7px 18px;font-size:13.5px;border-bottom:1px solid var(--ln)}
.srow span:first-child{color:var(--mu)}
.srow span:last-child{font-variant-numeric:tabular-nums;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stabs{display:flex;gap:6px;padding:4px 14px 8px;position:sticky;top:-8px;background:var(--sf);z-index:2}
.stabs button{flex:1;height:30px;border-radius:15px;background:var(--chip);font-size:12.5px;font-weight:600}
.stabs button.on{background:var(--chipx);color:var(--chipt)}
.srl{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}
.srl b{display:inline;margin:0;font-size:13px;color:var(--tx);font-weight:600;letter-spacing:0}
.srl span{color:var(--mu);font-size:12.5px;font-variant-numeric:tabular-nums}
.dots{display:flex;flex-wrap:wrap;gap:10px;padding:4px 18px 10px}
.adot{width:30px;height:30px;border-radius:50%;border:3px solid var(--sf);box-shadow:0 0 0 1px var(--ln)}
.adot.on{box-shadow:0 0 0 2px var(--tx)}
.nt{margin:4px 18px 6px;color:var(--mu);font-size:11.5px;line-height:1.4}
.plr{display:flex;align-items:center;gap:12px;padding:6px 14px;cursor:pointer}
.plr:active{background:var(--hov)}
.plc{width:56px;height:56px;border-radius:12px;background:var(--s2);overflow:hidden;display:grid;place-items:center;flex:none;color:var(--mu)}
.plc img{width:100%;height:100%;object-fit:cover}
.plr small{display:block;color:var(--mu);font-size:12.5px}
.plh{display:flex;align-items:center;gap:6px;padding:0 12px 8px}
.plh b{font-size:18px}
.fpw{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;max-width:520px;margin:0 auto;transform:translateY(100%);transition:transform .28s cubic-bezier(.3,.8,.3,1);background:var(--bg);overflow:hidden}
.fpw.on{transform:none}
.amb{position:absolute;left:-20%;right:-20%;top:0;height:62%;background-size:cover;background-position:center;filter:blur(70px) saturate(1.8);opacity:.42;z-index:0;pointer-events:none;-webkit-mask-image:linear-gradient(#000 30%,transparent);mask-image:linear-gradient(#000 30%,transparent);transition:background-image .4s}
.fpw.noamb .amb{display:none}
.ptop{position:relative;z-index:3;flex:none;display:flex;align-items:center;justify-content:space-between;padding:6px 6px 4px}
.vwrap,.wb{position:relative;z-index:1}
.vwrap{flex:none}
.vd{position:relative;aspect-ratio:16/9;background:#000;overflow:hidden;touch-action:none}
.vd .vi{width:100%;height:100%;object-fit:cover;display:block}
.fpw.amode .vwrap{display:grid;place-items:center;padding:8px 0 6px}
.fpw.amode .vd{width:min(80vw,40vh,380px);aspect-ratio:1;border-radius:24px;box-shadow:0 22px 54px rgba(0,0,0,.5);transition:transform .45s cubic-bezier(.3,.9,.3,1)}
.fpw.amode .vd .vi{transform:scale(1.34)}
body:not(.playing) .fpw.amode .vd{transform:scale(.88)}
.vd.yt-live .vi,.vd.yt-live .vctl,.vd.yt-live .yseek,.vd.yt-live .vctl *{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}
.yt-host{position:fixed;z-index:62;background:#000;overflow:hidden!important;border-radius:0;box-shadow:none;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none}
.yt-host.hide,.yt-host.hide *{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}
.yt-host .yt-crop{position:absolute;inset:0;overflow:hidden!important;background:#000;pointer-events:none!important;z-index:0}
.yt-host:not(.docked) .yt-crop iframe,.yt-host:not(.docked) .yt-crop #at-yt-frame{position:absolute!important;top:-74px!important;left:-2%!important;width:104%!important;height:calc(100% + 148px)!important;border:0!important;display:block!important;pointer-events:none!important}
.yt-host .yt-shield{position:absolute;inset:0;z-index:2;background:#000;opacity:0;pointer-events:none;transition:opacity .2s ease;overflow:hidden}
.yt-host .yt-shield .yt-poster{width:100%;height:100%;object-fit:cover;display:block;opacity:1;filter:brightness(.55)}
.yt-host.yt-loading .yt-shield,.yt-host.yt-paused .yt-shield,.yt-host.yt-ended .yt-shield{background:#000!important;opacity:1!important;transition:none}
.yt-endsug{display:none;position:absolute;inset:0;z-index:9!important;padding:10px 12px;background:rgba(4,7,14,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);flex-direction:column;justify-content:flex-start;gap:8px;overflow:hidden;pointer-events:auto!important;touch-action:manipulation}
.yt-host.yt-ended:not(.docked):not(.yt-bg-audio):not(.in-vpop) .yt-endsug.has-items{display:flex!important}
.yt-endsug-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#fff;font-size:12px;font-weight:700;letter-spacing:.02em}
.yt-endsug-re{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,.16);color:#fff;font-size:11.5px;font-weight:600;border:1px solid rgba(255,255,255,.2);cursor:pointer}
.yt-endsug-re:hover{background:rgba(255,255,255,.26)}
.yt-endsug-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:8px;width:100%}
.yt-endsug-card{position:relative;display:block;width:100%;height:100%;min-height:0;border-radius:10px;overflow:hidden;background:#0f172a;padding:0;border:1px solid rgba(255,255,255,.18);cursor:pointer;text-align:left;pointer-events:auto!important;-webkit-tap-highlight-color:transparent}

.yt-endsug-card img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .2s;pointer-events:none}
.yt-endsug-card:hover img{transform:scale(1.04)}
.yt-endsug-card .yt-es-t{position:absolute;left:0;right:0;top:0;padding:6px 8px 18px;background:linear-gradient(180deg,rgba(0,0,0,.88),transparent);color:#fff;font-size:11px;font-weight:700;line-height:1.22;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;pointer-events:none}
.yt-endsug-card .yt-es-d{position:absolute;right:5px;bottom:5px;padding:1px 5px;border-radius:4px;background:rgba(0,0,0,.82);color:#fff;font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;pointer-events:none}
.yt-host.yt-bezel-guard:not(.yt-paused):not(.yt-ended) .vctl .cc .bigw .ppi,html.yt-bezel-guard #vpop .vp-play .ppi{opacity:0!important;visibility:hidden!important}
#vpop.yt-mode:not(.yt-vpop-paused):not(.yt-vpop-ended) .vp-play .ppi,html.pip-only-video #vpop.yt-mode:not(.yt-vpop-paused):not(.yt-vpop-ended) .vp-play .ppi,body.playing .yt-host.in-vmode:not(.yt-paused):not(.yt-ended) .vctl .cc .bigw .ppi,html.pip-only-video .yt-host.yt-bezel-guard:not(.yt-paused):not(.yt-ended) .vctl .cc .bigw .ppi{opacity:0!important;visibility:hidden!important}
.yt-host .vctl .cc{display:flex!important;opacity:1;pointer-events:none;gap:28px}
.yt-host .vctl .cc .ib{background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;border:0!important;filter:drop-shadow(0 1px 4px rgba(0,0,0,.75));pointer-events:none}
.yt-host .vctl .cc .ib:hover,.yt-host .vctl .cc .ib:active,.yt-host .vctl .cc .ib:focus,.yt-host .vctl .cc .ib:focus-visible{background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;outline:none!important}
.yt-host .vctl .cc .ib:active{transform:scale(.92)}
.yt-host .vctl .cc .bigw{width:62px;height:62px;background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}
.yt-host.ctl .vctl,.yt-host.yt-paused .vctl,.yt-host.yt-ended .vctl{opacity:1;pointer-events:auto}
body.buffering .yt-host:not(.ctl):not(.lk) .vctl,body.buffering .vd.vm:not(.ctl):not(.lk) .vctl{opacity:1;background:none;pointer-events:none}
body.buffering .yt-host:not(.ctl):not(.lk) .vctl .trr,body.buffering .yt-host:not(.ctl):not(.lk) .vctl .tm,body.buffering .yt-host:not(.ctl):not(.lk) .vctl .br,body.buffering .yt-host:not(.ctl):not(.lk) .vctl .cc .ib:not(.bigw),body.buffering .vd.vm:not(.ctl):not(.lk) .vctl .trr,body.buffering .vd.vm:not(.ctl):not(.lk) .vctl .tm,body.buffering .vd.vm:not(.ctl):not(.lk) .vctl .br,body.buffering .vd.vm:not(.ctl):not(.lk) .vctl .cc .ib:not(.bigw){opacity:0;pointer-events:none}
.yt-host:not(.ctl):not(.yt-paused):not(.yt-ended):not(.lk) .vctl,.yt-host:not(.ctl):not(.yt-paused):not(.yt-ended):not(.lk) .vctl *{pointer-events:none!important}
.yt-host .yseek{opacity:0;pointer-events:none;transition:opacity .2s}
.yt-host.ctl .yseek,.yt-host.yt-paused .yseek,.yt-host.yt-ended .yseek{opacity:1;pointer-events:auto}
.yt-host .h2x,.yt-host .hud{z-index:6!important}
.yt-host.in-amode{border-radius:24px;box-shadow:0 22px 54px rgba(0,0,0,.5)}
.yt-host.in-vpop{border-radius:14px;box-shadow:0 12px 34px rgba(0,0,0,.55);z-index:9997!important}
.yt-host.in-vpop .vctl,.yt-host.in-vpop .yseek{display:none!important;pointer-events:none!important}
.yt-host.in-vpop:not(.docked) .yt-crop iframe,.yt-host.in-vpop:not(.docked) .yt-crop #at-yt-frame{top:-74px!important;left:-4%!important;width:108%!important;height:calc(100% + 148px)!important}
.yt-host.yt-bg-audio{position:fixed!important;left:-2px!important;top:-2px!important;width:2px!important;height:2px!important;opacity:.001!important;pointer-events:none!important;z-index:-1!important}
.yt-host.yt-bg-audio .vctl,.yt-host.yt-bg-audio .yseek,.yt-host.yt-bg-audio .hud,.yt-host.yt-bg-audio .h2x,.yt-host.yt-bg-audio .yt-shield{display:none!important;pointer-events:none!important}
.yt-host.docked{display:none!important}
.yt-host.docked .vctl,.yt-host.docked .yseek,.yt-host.docked .hud,.yt-host.docked .h2x,.yt-host.docked .yt-shield{display:none!important;pointer-events:none!important}
.yt-host:fullscreen,.yt-host:-webkit-full-screen{inset:0!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;border-radius:0!important;box-shadow:none!important;z-index:2147483647!important}
.yt-host:fullscreen .yt-crop iframe,.yt-host:-webkit-full-screen .yt-crop iframe{top:-88px!important;left:-2%!important;width:104%!important;height:calc(100% + 176px)!important}
.vbar{display:none!important}
.fpw.amode .vctl,.fpw.amode .yseek{display:none}
.vctl{position:absolute;inset:0;z-index:4;background:linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,0) 32%,rgba(0,0,0,0) 62%,rgba(0,0,0,.72));opacity:0;pointer-events:none;transition:opacity .22s;color:#fff}
.vd.ctl .vctl{opacity:1;pointer-events:auto}
.vd:not(.ctl):not(.lk) .vctl,.vd:not(.ctl):not(.lk) .vctl *{pointer-events:none!important}
.vctl .trr{position:absolute;right:4px;top:4px;display:flex}
.vctl .cc{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;gap:34px;pointer-events:none}
.vctl .cc .ib{width:46px;height:46px;background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;border:0!important;filter:drop-shadow(0 1px 4px rgba(0,0,0,.75));pointer-events:none}
.vd.ctl:not(.lk) .vctl .cc .ib,.yt-host.ctl:not(.lk) .vctl .cc .ib,.yt-host.yt-paused:not(.lk) .vctl .cc .ib,.yt-host.yt-ended:not(.lk) .vctl .cc .ib{pointer-events:auto}
.vctl .cc .ib:hover,.vctl .cc .ib:active,.vctl .cc .ib:focus,.vctl .cc .ib:focus-visible{background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;outline:none!important}
.vctl .cc .ib:active{transform:scale(.92)}
.vctl .cc .bigw{width:62px;height:62px;background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}
.vctl .tm{position:absolute;left:12px;bottom:15px;font-size:12.5px;font-variant-numeric:tabular-nums;cursor:pointer}
.vctl .br{position:absolute;right:4px;bottom:6px;display:flex;align-items:center;gap:2px}
.vctl .fsb{width:36px;height:36px}
.vctl .lkb{display:none;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:64px;height:64px;background:rgba(0,0,0,.55);pointer-events:none}
.vd.lk .vctl>*:not(.lkb),.yt-host.lk .vctl>*:not(.lkb){display:none!important;pointer-events:none!important}
.vd.lk .vctl,.yt-host.lk .vctl{background:none}
.vd.lk.ctl .vctl .lkb,.yt-host.lk.ctl .vctl .lkb{display:grid;pointer-events:auto}
.vd.lk:not(.ctl) .vctl .lkb,.yt-host.lk:not(.ctl) .vctl .lkb{display:none!important;pointer-events:none!important}
.vd.lk .yseek,.yt-host.lk .yseek{display:none!important;pointer-events:none!important}
.spchip{height:24px;padding:0 9px;border-radius:12px;background:rgba(255,255,255,.2);color:#fff;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;margin-right:4px}
.spchip:active{background:rgba(255,255,255,.35)}
.yseek{position:absolute;left:0;right:0;bottom:-7px;width:100%;margin:0;height:20px;-webkit-appearance:none;appearance:none;background:none;outline:0;z-index:5}
.yseek::-webkit-slider-runnable-track{height:3px;background:linear-gradient(90deg,var(--a) var(--p,0%),rgba(255,255,255,.3) var(--p,0%))}
.yseek::-moz-range-track{height:3px;background:rgba(255,255,255,.3)}
.yseek::-moz-range-progress{height:3px;background:var(--a)}
.yseek::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;border-radius:50%;background:var(--a);margin-top:-5px;border:0;transition:transform .15s}
.yseek::-moz-range-thumb{width:13px;height:13px;border-radius:50%;background:var(--a);border:0}
.vd:not(.ctl) .yseek::-webkit-slider-thumb{transform:scale(0)}
.vd.ctl .yseek::-webkit-slider-thumb:active{transform:scale(1.4)}
.seekr{-webkit-appearance:none;appearance:none;width:100%;height:24px;background:none;outline:0;margin:0;display:block}
.seekr::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--a) var(--p,0%),var(--ln) var(--p,0%))}
.seekr::-moz-range-track{height:4px;border-radius:2px;background:var(--ln)}
.seekr::-moz-range-progress{height:4px;border-radius:2px;background:var(--a)}
.seekr::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:var(--a);margin-top:-5px;border:0}
.seekr::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:var(--a);border:0}
.yseek.seekr{height:20px}
.vf{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000;z-index:3}
.vd.vm .vi{display:none}
.vd video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:1}
.vd[data-fit=cover] video{object-fit:cover}
.vd[data-fit=fill] video{object-fit:fill}
.vd[data-mirror="1"] video{transform:scaleX(-1)}
.vd:fullscreen{aspect-ratio:auto;width:100%;height:100%}
.vd:-webkit-full-screen{aspect-ratio:auto;width:100%;height:100%}
.vd:not(.vm) .vonly{display:none}
.fpw:not(.vmode) .vonlyp{display:none}
.rip{position:absolute;top:0;bottom:0;width:40%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;font-weight:600;font-size:13px;background:rgba(255,255,255,.18);z-index:4;pointer-events:none;opacity:1;transition:opacity .25s}
.rip.L{left:0;border-radius:0 80% 80% 0/0 50% 50% 0}
.rip.R{right:0;border-radius:80% 0 0 80%/50% 0 0 50%}
.rip.out{opacity:0}
.rip .chv{display:flex}
.rip.L .chv{transform:scaleX(-1)}
.rip .chv svg{opacity:.25;animation:chv .9s infinite}
.rip .chv svg:nth-child(2){animation-delay:.15s}
.rip .chv svg:nth-child(3){animation-delay:.3s}
@keyframes chv{0%,100%{opacity:.2}40%{opacity:1}}
.h2x{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:5;background:rgba(0,0,0,.65);color:#fff;border-radius:16px;padding:5px 12px;font-size:13px;font-weight:600;pointer-events:none;display:flex;align-items:center;gap:4px}
.hud{position:absolute;top:16%;left:50%;transform:translateX(-50%);z-index:6;background:rgba(0,0,0,.72);color:#fff;border-radius:18px;padding:7px 14px;font-weight:600;font-size:13px;display:flex;align-items:center;gap:8px;pointer-events:none;opacity:0;transition:opacity .2s;white-space:nowrap}
.hud.on{opacity:1}
.mseg{flex:none;display:flex;background:var(--chip);border-radius:17px;padding:3px;height:34px}
.mseg button{padding:0 16px;border-radius:14px;font-weight:600;font-size:13.5px;color:var(--tx)}
.mseg button.on{background:var(--chipx);color:var(--chipt)}
.spin{width:28px;height:28px;border-radius:50%;border:3px solid rgba(255,255,255,.35);border-top-color:#fff;animation:rot .8s linear infinite}
@keyframes rot{to{transform:rotate(360deg)}}
body.buffering .bigw .ppi,body.buffering .abig .ppi{display:none}
body.buffering .bigw .spin,body.buffering .abig .spin{display:block}
body:not(.buffering) .bigw .spin,body:not(.buffering) .abig .spin{display:none}
.abig{width:68px;height:68px;border-radius:50%;background:var(--tx);color:var(--bg);display:grid;place-items:center;flex:none;transition:transform .12s}
.abig:active{transform:scale(.93)}
.abig .spin{border-color:rgba(128,128,128,.35);border-top-color:var(--bg)}
.wb{flex:1;overflow-y:auto;overscroll-behavior:contain;padding-bottom:calc(16px + var(--sab))}
.wt{display:flex;align-items:center;gap:6px;padding:10px 10px 2px 18px}
.wt h2{margin:0;font-size:18px;font-weight:700;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.wc{display:flex;align-items:center;gap:10px;margin-top:8px}
.wc b{font-weight:600;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fpw.amode .wc{margin-top:2px}
.fpw.amode .wc #wAv{display:none}
.fpw.amode .wc b{font-weight:500;color:var(--mu)}
.fpw.vmode .hrt{display:none}
.hrt{width:46px;height:46px}
.actl{padding:4px 22px 6px}
.actl .tl2{display:flex;justify-content:space-between;font-size:12px;color:var(--mu);font-variant-numeric:tabular-nums;margin-top:-2px}
.actl .row{display:flex;align-items:center;justify-content:space-between;margin-top:8px}
.actl .row .ib{width:46px;height:46px;color:var(--tx)}
.actl .row .ib.on{color:var(--a)}
.fpw.vmode .actl,.fpw:not(.amode) .actl{display:none!important}
.rb{position:absolute;font-size:9px;font-weight:800;top:13px;right:11px}
.pills{display:flex;gap:8px;overflow-x:auto;padding:12px 14px;scrollbar-width:none}
.pills::-webkit-scrollbar{display:none}
.pill{flex:none;display:flex;align-items:center;gap:7px;height:34px;padding:0 14px;border-radius:17px;background:var(--chip);font-weight:500;font-size:14px;white-space:nowrap}
.pill.on{background:var(--chipx);color:var(--chipt)}
.un{display:flex;align-items:center;gap:10px;padding:8px 14px 6px;border-top:1px solid var(--ln);margin-top:4px}
.un b{flex:1;font-size:16px}
.un label{display:flex;align-items:center;gap:8px;color:var(--mu);font-size:13px}
.sw2{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:11px;background:var(--mu);position:relative;transition:background .15s;flex:none;border:0;margin:0;cursor:pointer}
.sw2::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}
.sw2:checked{background:var(--a)}
.sw2:checked::after{left:18px}
.mecard{display:flex;align-items:center;gap:14px;padding:18px;margin:12px 11px 10px;border-radius:22px;background:linear-gradient(145deg,var(--sf),color-mix(in srgb,var(--s2) 48%,var(--sf)));border:1px solid var(--ln);box-shadow:var(--card-shd)}
.avc{width:66px;height:66px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:750;font-size:26px;overflow:hidden;flex:none;border:2.5px solid var(--sf);box-shadow:0 0 0 1px var(--ln),0 6px 18px rgba(0,0,0,.22)}
.avc img{width:100%;height:100%;object-fit:cover}
.mecard small{display:block;color:var(--mu)}
.sr{display:flex;align-items:center;gap:14px;padding:6px 14px;margin:3px 11px;border-radius:16px;min-height:54px;background:color-mix(in srgb,var(--sf) 72%,transparent);border:1px solid color-mix(in srgb,var(--ln) 65%,transparent);cursor:pointer;text-decoration:none;transition:background .15s,border-color .15s,transform .12s}
.sr:hover{background:var(--sf);border-color:var(--ln)}
.sr:active{background:var(--hov);transform:scale(.99)}
.sr small{display:block;color:var(--mu);font-size:12.5px}
.sr .ico{width:34px;height:34px;display:grid;place-items:center;flex:none;border-radius:11px;background:var(--s2)}
.sr select{background:var(--chip);border:1px solid var(--ln);border-radius:11px;padding:6px 11px;outline:0;font-weight:600}
.sr .seg{padding:0}
.ctw{display:flex;gap:10px;padding:4px 16px 12px;overflow-x:auto;scrollbar-width:none}
.ctw::-webkit-scrollbar{display:none}
.ctb{flex:none;width:70px;height:88px;border-radius:18px;display:flex;align-items:flex-end;justify-content:center;color:#fff;font-size:11.5px;font-weight:700;padding:0 0 9px;border:3px solid transparent;box-shadow:0 6px 16px rgba(0,0,0,.18),inset 0 1px rgba(255,255,255,.26);transition:transform .14s,box-shadow .14s}
.ctb:active{transform:scale(.94)}
.ctb.on{border-color:var(--tx);transform:translateY(-3px);box-shadow:0 10px 22px rgba(0,0,0,.26)}
h4.hh{margin:18px 16px 6px;font-size:11.5px;color:var(--mu);font-weight:750;letter-spacing:.75px;text-transform:uppercase}
#toast{position:fixed;left:50%;bottom:calc(130px + var(--sab));transform:translate(-50%,20px);background:rgba(13,22,35,.98);color:#eef4fc;padding:10px 19px;border-radius:24px;border:1px solid rgba(255,255,255,.12);opacity:0;pointer-events:none;transition:.25s;z-index:200;max-width:86%;text-align:center;font-size:13.5px;font-weight:550;box-shadow:0 8px 20px rgba(0,0,0,.35)}
#toast.on{opacity:1;transform:translate(-50%,0)}
html.cov-open,body.cov-open{background:var(--bg)!important;overflow:hidden!important;overscroll-behavior:none!important;width:100%!important;height:100%!important}
html.cov-open #app,body.cov-open #app{display:none!important;visibility:hidden!important;pointer-events:none!important;opacity:0!important}
#cov{position:fixed!important;left:0!important;right:0!important;top:0!important;bottom:0!important;width:100%!important;max-width:none!important;height:100%!important;z-index:90!important;background:var(--bg)!important;overflow:hidden!important;overscroll-behavior:none!important;margin:0!important;padding:0!important;transform:none!important;transition:none!important}
#cov.off{display:none!important;visibility:hidden!important;pointer-events:none!important;opacity:0!important}
@media (prefers-reduced-motion:reduce){#app,#cov,.spw,.st-vfoot,.st-rbox,.st-ib{transition:none!important;animation:none!important}}
#gov{position:fixed;left:0;right:0;top:0;bottom:0;height:100%;z-index:91;background:var(--bg);transform:translateY(100%);transition:transform .28s cubic-bezier(.22,1,.36,1)}
#gov.on{transform:none}
#mov{position:fixed;left:0;right:0;top:0;bottom:0;height:100%;z-index:92;background:#0e1217;transform:translateY(100%);transition:transform .28s cubic-bezier(.22,1,.36,1)}
#mov.on{transform:none}
#mov iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#0e1217}
#gov iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--bg)}
#cov iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--bg);display:block;margin:0;padding:0}
#pop{position:fixed;z-index:9999;display:none;align-items:center;gap:5px;padding:5px 6px 5px 5px;border-radius:30px;background:rgba(13,22,35,.94);color:#fff;box-shadow:0 14px 36px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.16);max-width:min(344px,calc(100vw - 16px));touch-action:none;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
#pop.on{display:flex}
#pop img{width:36px;height:36px;border-radius:50%;object-fit:cover;flex:none;background:#1e293b;cursor:pointer}
#pop .ttl{flex:1;min-width:0;max-width:118px;font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 4px;cursor:pointer}
#pop .ib{width:32px;height:32px;color:#fff}
#pop .ib:active{background:rgba(255,255,255,.18)}
#pop.min .ttl,#pop.min .ib{display:none}
#pop.min{padding:4px}
#vpop{position:fixed;z-index:9998;display:none;width:min(256px,66vw);aspect-ratio:16/9;border-radius:14px;background:#000;overflow:hidden;box-shadow:0 16px 42px rgba(0,0,0,.62);border:1px solid rgba(255,255,255,.18);touch-action:none;user-select:none}
#vpop.on{display:none!important}
#vpop.on.manual{display:block!important;z-index:9998;width:min(288px,76vw)}
#vpop.on.manual.yt-mode,#vpop.on.manual.yt-mode .vp-stage{background:transparent!important}
html.cov-open #vpop,#vpop.yt-mode .vp-stage video{display:none!important}
#vpop.on.manual .vp-ctl{z-index:4}
html.pip-only-video #vpop.on{display:block!important}
#vpop .vp-stage{position:absolute;inset:0;background:#000}
#vpop .vp-stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:block}
#vpop .vp-ctl{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(180deg,rgba(0,0,0,.62),transparent 42%,transparent 68%,rgba(0,0,0,.45));opacity:0;pointer-events:none;transition:opacity .18s ease}
#vpop:not(.ctl) .vp-ctl,#vpop:not(.ctl) .vp-ctl *{pointer-events:none}
#vpop.ctl .vp-ctl{opacity:1;pointer-events:auto}
@media(hover:hover){#vpop:hover .vp-ctl{opacity:1;pointer-events:auto}#vpop:hover .vp-ctl .vp-nav,#vpop:hover .vp-ctl .vp-play{pointer-events:auto}}
#vpop .vp-top{display:flex;align-items:center;justify-content:flex-end;gap:2px;padding:4px}
#vpop .vp-b{width:32px;height:32px;color:#fff;border-radius:50%;background:rgba(0,0,0,.38);display:grid;place-items:center;padding:0}
#vpop .vp-b:active{background:rgba(255,255,255,.22)}
#vpop .vp-mid{flex:1;display:flex;align-items:center;justify-content:center;gap:14px;pointer-events:none;padding-bottom:0}
#vpop .vp-nav{width:32px;height:32px;border-radius:50%;background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;border:0!important;filter:drop-shadow(0 1px 4px rgba(0,0,0,.75));color:#fff;pointer-events:none;display:grid;place-items:center;padding:0}
#vpop.ctl .vp-nav,#vpop.ctl .vp-play{pointer-events:auto}
#vpop .vp-nav:hover,#vpop .vp-nav:active,#vpop .vp-nav:focus,#vpop .vp-nav:focus-visible{background:transparent!important;background-color:transparent!important;box-shadow:none!important;outline:none!important}
#vpop .vp-nav:active{transform:scale(.92)}
#vpop .vp-play{width:40px;height:40px;border-radius:50%;background:transparent!important;background-color:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;border:0!important;filter:drop-shadow(0 1px 5px rgba(0,0,0,.8));color:#fff;pointer-events:none;position:relative;display:grid;place-items:center;padding:0}
#vpop .vp-play:hover,#vpop .vp-play:active,#vpop .vp-play:focus,#vpop .vp-play:focus-visible{background:transparent!important;background-color:transparent!important;box-shadow:none!important;outline:none!important}
#vpop .vp-play:active{transform:scale(.92)}
#vpop .vp-play .spin{display:none;position:absolute;width:24px;height:24px;border:2.5px solid rgba(255,255,255,.28);border-top-color:#fff;border-radius:50%;animation:rot .8s linear infinite}
body.buffering #vpop .vp-play .spin{display:block}
body.buffering #vpop .vp-play .ppi{opacity:0}
#vpop .vp-bar{position:absolute;left:0;right:0;bottom:0;height:2.5px;background:rgba(255,255,255,.2);z-index:3;pointer-events:none}
#vpop .vp-bar i{display:block;height:100%;width:0;background:var(--a,#ff5a3c)}
html.pip-only-video,html.pip-only-video body{background:#000!important;overflow:hidden!important}
html.pip-only-video #app,html.pip-only-video #pop,html.pip-only-video #toast,html.pip-only-video #cov,html.pip-only-video #gov,html.pip-only-video #mov,html.pip-only-video .ov,html.pip-only-video .shw{display:none!important;visibility:hidden!important}
html.pip-only-video .fpw,html.pip-only-video .vwrap,html.pip-only-video .vd,html.pip-only-video #vpop,html.pip-only-video #vpop .vp-stage{position:fixed!important;inset:0!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;transform:none!important;box-shadow:none!important;background:#000!important;overflow:hidden!important;z-index:2147483000!important;aspect-ratio:auto!important;display:block!important}
html.pip-only-video .fpw>.ptop,html.pip-only-video .fpw>.wb,html.pip-only-video .fpw>.amb,html.pip-only-video .vd>.vi,html.pip-only-video .vd>.h2x,html.pip-only-video .vd>.hud,html.pip-only-video .vd>.yseek,html.pip-only-video .vd>.rip,html.pip-only-video #vpop>.vp-bar,html.pip-only-video #vpop .vp-top,html.pip-only-video .vctl .trr,html.pip-only-video .vctl .tm,html.pip-only-video .vctl .br,html.pip-only-video .vctl .lkb{display:none!important;opacity:0!important;pointer-events:none!important}
html.pip-only-video video.at-main-vid,html.pip-only-video #yt-host{position:fixed!important;inset:0!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;opacity:1!important;object-fit:contain!important;background:#000!important;z-index:2147483001!important;display:block!important;visibility:visible!important;border-radius:0!important}
html.pip-only-video .yt-host .yseek,html.pip-only-video .yt-host .h2x,html.pip-only-video .yt-host .hud{display:none!important;opacity:0!important;pointer-events:none!important}
html.pip-only-video .yt-host .yt-shield{pointer-events:none!important}
html.pip-only-video .yt-host:not(.yt-loading):not(.yt-paused):not(.yt-ended) .yt-shield{opacity:0!important}
html.pip-only-video .yt-host.yt-loading .yt-shield,html.pip-only-video .yt-host.yt-paused .yt-shield,html.pip-only-video .yt-host.yt-ended .yt-shield{opacity:1!important;display:block!important}
html.pip-only-video .yt-host>.vctl,html.pip-only-video .vd>.vctl{display:block!important;opacity:1!important;background:none!important;pointer-events:none!important;z-index:2147483005!important}
html.pip-only-video .yt-host>.vctl .cc,html.pip-only-video .vd>.vctl .cc{display:flex!important;opacity:1!important;gap:20px!important;pointer-events:none!important}
html.pip-only-video .yt-host>.vctl .cc .ib,html.pip-only-video .vd>.vctl .cc .ib{width:40px!important;height:40px!important;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;filter:drop-shadow(0 1px 4px rgba(0,0,0,.8))!important;pointer-events:auto!important;opacity:1!important}
html.pip-only-video .yt-host>.vctl .cc .bigw,html.pip-only-video .vd>.vctl .cc .bigw{width:50px!important;height:50px!important;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}
html.pip-only-video #vpop>.vp-ctl{display:flex!important;opacity:1!important;background:none!important;justify-content:center!important;pointer-events:none!important;z-index:2147483005!important}
html.pip-only-video #vpop .vp-mid{padding-bottom:0!important;gap:18px!important}
html.pip-only-video #vpop .vp-nav,html.pip-only-video #vpop .vp-play{background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;pointer-events:auto!important;opacity:1!important}
@media (display-mode: picture-in-picture){
  html:not(.cov-open),html:not(.cov-open) body{background:#000!important;overflow:hidden!important}
  html:not(.cov-open) #app,html:not(.cov-open) #pop,html:not(.cov-open) #toast,html:not(.cov-open) #cov,html:not(.cov-open) #gov,html:not(.cov-open) #mov,html:not(.cov-open) .ov,html:not(.cov-open) .shw,html:not(.cov-open) .fpw>.ptop,html:not(.cov-open) .fpw>.wb,html:not(.cov-open) .fpw>.amb,html:not(.cov-open) .vd>.vi,html:not(.cov-open) .vd>.h2x,html:not(.cov-open) .vd>.hud,html:not(.cov-open) .vd>.yseek,html:not(.cov-open) .vd>.rip,html:not(.cov-open) #vpop>.vp-bar,html:not(.cov-open) #vpop .vp-top,html:not(.cov-open) .vctl .trr,html:not(.cov-open) .vctl .tm,html:not(.cov-open) .vctl .br,html:not(.cov-open) .vctl .lkb,html:not(.cov-open) .yt-host>.yseek,html:not(.cov-open) .yt-host>.h2x,html:not(.cov-open) .yt-host>.hud{display:none!important}
  html:not(.cov-open) .fpw,html:not(.cov-open) .vwrap,html:not(.cov-open) .vd,html:not(.cov-open) #vpop,html:not(.cov-open) #vpop .vp-stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;transform:none!important;background:#000!important;aspect-ratio:auto!important;display:block!important}
  html:not(.cov-open) video.at-main-vid,html:not(.cov-open) #yt-host{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;opacity:1!important;object-fit:contain!important;background:#000!important;display:block!important;border-radius:0!important}
  html:not(.cov-open) .yt-host .yt-shield{pointer-events:none!important}
  html:not(.cov-open) .yt-host.yt-loading .yt-shield,html:not(.cov-open) .yt-host.yt-paused .yt-shield,html:not(.cov-open) .yt-host.yt-ended .yt-shield{opacity:1!important;display:block!important}
  html:not(.cov-open) .yt-host>.vctl,html:not(.cov-open) .vd>.vctl{display:block!important;opacity:1!important;background:none!important;pointer-events:none!important;z-index:2147483005!important}
  html:not(.cov-open) .yt-host>.vctl .cc,html:not(.cov-open) .vd>.vctl .cc{display:flex!important;opacity:1!important;gap:20px!important;pointer-events:none!important}
  html:not(.cov-open) .yt-host>.vctl .cc .ib,html:not(.cov-open) .vd>.vctl .cc .ib{width:40px!important;height:40px!important;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;filter:drop-shadow(0 1px 4px rgba(0,0,0,.8))!important;pointer-events:auto!important;opacity:1!important}
  html:not(.cov-open) .yt-host>.vctl .cc .bigw,html:not(.cov-open) .vd>.vctl .cc .bigw{width:50px!important;height:50px!important;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}
  html:not(.cov-open) #vpop>.vp-ctl{display:flex!important;opacity:1!important;background:none!important;justify-content:center!important;pointer-events:none!important;z-index:2147483005!important}
  html:not(.cov-open) #vpop .vp-mid{padding-bottom:0!important;gap:18px!important}
  html:not(.cov-open) #vpop .vp-nav,html:not(.cov-open) #vpop .vp-play{background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important;pointer-events:auto!important;opacity:1!important}
}
@media(max-width:400px){.nav{font-size:9.5px;padding:7px 0 5px}}
#app.sh-full #top{display:none!important}
#app.sh-full #views{overflow:hidden!important;display:flex;flex-direction:column}
#v-shorts{flex:1;min-height:0;height:100%;position:relative;background:#000;color:#fff;overflow:hidden}
.fyp-top{position:absolute;left:0;right:0;top:0;z-index:8;box-sizing:border-box;display:flex;flex-direction:column;gap:6px;padding:8px 12px 10px 12px;background:linear-gradient(180deg,rgba(0,0,0,.82),rgba(0,0,0,.38) 65%,transparent);pointer-events:none}
.fyp-top-row{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%}
.fyp-top .fyp-ttl{min-width:0;flex:1;font-size:15.5px;font-weight:700;letter-spacing:-.2px;text-shadow:0 1px 4px rgba(0,0,0,.7);display:flex;align-items:center;gap:6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;pointer-events:auto}
.fyp-top .fyp-ttl span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fyp-top .fyp-btns{display:flex;align-items:center;gap:6px;flex:none;pointer-events:auto}
.fyp-top .ib{color:#fff;width:36px;height:36px;flex:none;background:rgba(0,0,0,.42);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.fyp-cats{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;pointer-events:auto;padding-bottom:2px}
.fyp-cats::-webkit-scrollbar{display:none}
.fyp-cat{flex:none;height:28px;padding:0 11px;border-radius:999px;background:rgba(255,255,255,.16);color:rgba(255,255,255,.92);font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.14);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.fyp-cat.on{background:#ff0033;border-color:#ff0033;color:#fff}
.fyp-cat.live::before{content:"";width:6px;height:6px;border-radius:50%;background:#ff3b5c;display:inline-block}
.fyp-cat.on.live::before{background:#fff;animation:fypPulse 1.1s ease-in-out infinite}
@keyframes fypPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.82)}}
.fyp-live-dot{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.4px;background:#ff0033;color:#fff;vertical-align:middle;text-transform:uppercase}
.fyp-live-dot::before{content:"";width:5px;height:5px;border-radius:50%;background:#fff;animation:fypPulse 1.1s ease-in-out infinite}
.fyp-yt-mount{position:absolute;inset:0;z-index:1;background:#000;overflow:hidden;pointer-events:none}
.fyp-yt-mount iframe{position:absolute;left:50%;top:50%;width:100%;height:120%;min-width:100%;min-height:120%;border:0;transform:translate(-50%,-50%) scale(1.18);pointer-events:none}
.fyp-yt-shield{position:absolute;inset:0;z-index:2;cursor:pointer}
.fyp-thumb-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;background:#000}
.fyp-thumb-shade{display:none!important;position:absolute;inset:0;z-index:2;pointer-events:none}
.fyp-heart-pop{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.4);z-index:7;color:#ff0033;font-size:74px;line-height:1;pointer-events:none;opacity:0;animation:fypHeart .7s ease-out forwards}
@keyframes fypHeart{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}30%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-62%) scale(1.35)}}
.tts-page{position:absolute;inset:0;z-index:12;background:#0d0d10;color:#fff;display:flex;flex-direction:column;overflow:hidden}
.tts-bar{display:flex;align-items:center;gap:6px;padding:8px 10px 8px;background:#0d0d10;border-bottom:1px solid rgba(255,255,255,.08)}
.tts-bar .ib{color:#fff;width:36px;height:36px;flex:none;position:relative}
.tts-bar .tts-fdot{position:absolute;top:6px;right:6px;width:8px;height:8px;border-radius:50%;background:#ff0033}
.tts-inw{flex:1;min-width:0;display:flex;align-items:center;gap:6px;height:38px;padding:0 8px 0 11px;border-radius:12px;background:rgba(255,255,255,.11)}
.tts-inw input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;color:#fff;font-size:14.5px}
.tts-inw input::placeholder{color:rgba(255,255,255,.5)}
.tts-inw .tts-clr{width:28px;height:28px;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;display:grid;place-items:center;flex:none}
.tts-go{height:34px;padding:0 11px;border-radius:10px;background:#ff0033;color:#fff;font-size:13px;font-weight:700;flex:none}
.tts-tabs{display:flex;align-items:stretch;border-bottom:1px solid rgba(255,255,255,.09);background:#0d0d10;padding:0 6px}
.tts-tab{flex:1;height:40px;font-size:13.5px;font-weight:600;color:rgba(255,255,255,.6);position:relative;display:flex;align-items:center;justify-content:center}
.tts-tab.on{color:#fff;font-weight:700}
.tts-tab.on::after{content:"";position:absolute;left:22%;right:22%;bottom:0;height:2.5px;border-radius:2px;background:#ff0033}
.tts-af{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:6px;padding:8px 10px 4px;scrollbar-width:none}
.tts-af::-webkit-scrollbar{display:none}
.tts-chip{flex:none;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;background:rgba(255,255,255,.1);color:#fff;font-size:12px;font-weight:600;white-space:nowrap}
.tts-chip.on{background:rgba(255,0,51,.2);border:1px solid rgba(255,0,51,.6);color:#ff6b81}
.tts-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 10px 24px}
.tts-sec{margin-bottom:14px}
.tts-sh{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:700;color:rgba(255,255,255,.62);text-transform:uppercase;letter-spacing:.3px;margin:2px 2px 8px}
.tts-sh button{color:rgba(255,255,255,.55);font-size:12px;font-weight:600;text-transform:none}
.tts-tags{display:flex;flex-wrap:wrap;gap:7px}
.tts-tag{padding:7px 11px;border-radius:10px;background:rgba(255,255,255,.08);color:#fff;font-size:13px;font-weight:500;display:inline-flex;align-items:center;gap:5px}
.tts-tag.rec{background:rgba(255,255,255,.06);color:rgba(255,255,255,.9)}
.tts-urow{display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:12px}
.tts-urow:active{background:rgba(255,255,255,.08)}
.tts-uav{width:44px;height:44px;border-radius:50%;flex:none;background:linear-gradient(135deg,#ff0033,#ff6b6b);display:grid;place-items:center;font-weight:800;font-size:17px;color:#fff;overflow:hidden}
.tts-uav img{width:100%;height:100%;object-fit:cover}
.tts-um{flex:1;min-width:0}
.tts-um b{display:block;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tts-um span{display:block;font-size:12px;color:rgba(255,255,255,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.tts-ubtn{height:30px;padding:0 13px;border-radius:8px;background:#ff0033;color:#fff;font-size:12.5px;font-weight:700;flex:none}
.tts-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.tts-card{position:relative;border-radius:12px;overflow:hidden;background:#1a1a20;cursor:pointer;display:flex;flex-direction:column}
.tts-th{position:relative;width:100%;aspect-ratio:3/4;background:linear-gradient(135deg,#1f1f27,#2c161c);overflow:hidden}
.tts-th img{width:100%;height:100%;object-fit:cover;display:block}
.tts-th .tts-dur{position:absolute;right:6px;top:6px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.68);font-size:11px;font-weight:600;color:#fff}
.tts-th .tts-dur.live{background:#ff0033;font-weight:800}
.tts-th .tts-send{position:absolute;left:6px;top:6px;width:28px;height:28px;border-radius:50%;background:rgba(0,0,0,.58);color:#fff;display:grid;place-items:center}
.tts-th .tts-views{position:absolute;left:6px;bottom:6px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.6);font-size:11px;font-weight:600;color:#fff;display:inline-flex;align-items:center;gap:3px}
.tts-cm{padding:7px 8px 8px}
.tts-cm p{margin:0;font-size:12.5px;line-height:1.3;color:rgba(255,255,255,.92);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.tts-cm small{display:block;margin-top:4px;font-size:11.5px;color:rgba(255,255,255,.58);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tts-empty{padding:44px 18px;text-align:center;color:rgba(255,255,255,.68);display:flex;flex-direction:column;align-items:center;gap:10px}
.tts-empty b{color:#fff;font-size:15.5px}
.tts-fgrp{margin:10px 0 12px}
.tts-fgrp h5{margin:0 0 7px;font-size:12.5px;color:var(--m);text-transform:uppercase;letter-spacing:.3px}
.tts-fopts{display:flex;flex-wrap:wrap;gap:7px}
.tts-fopts button{padding:7px 12px;border-radius:10px;background:var(--c);color:var(--t);font-size:13px;font-weight:600;border:1px solid var(--bd)}
.tts-fopts button.on{background:#ff0033;color:#fff;border-color:#ff0033}
.ttsh-prev{display:flex;gap:10px;align-items:center;padding:8px;border-radius:12px;background:var(--c);margin-bottom:10px}
.ttsh-prev img,.ttsh-prev .ph{width:46px;height:60px;border-radius:8px;object-fit:cover;background:#1a1a20;flex:none;display:grid;place-items:center;color:#fff}
.ttsh-prev .tx{flex:1;min-width:0}
.ttsh-prev b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttsh-prev span{display:block;font-size:12px;color:var(--m);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttsh-in{width:100%;height:38px;padding:0 12px;border-radius:10px;border:1px solid var(--bd);background:var(--c);color:var(--t);font-size:14px;margin-bottom:8px;box-sizing:border-box}
.ttsh-list{max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-bottom:10px}
.ttsh-row{display:flex;align-items:center;gap:10px;padding:7px 6px;border-radius:10px}
.ttsh-row .av{width:36px;height:36px;border-radius:50%;flex:none;background:linear-gradient(135deg,#ff0033,#b91c1c);color:#fff;display:grid;place-items:center;font-weight:700;font-size:14px;overflow:hidden}
.ttsh-row .av img{width:100%;height:100%;object-fit:cover}
.ttsh-row .nm{flex:1;min-width:0}
.ttsh-row .nm b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttsh-row .nm small{display:block;font-size:11.5px;color:var(--m)}
.ttsh-row .sbtn{height:30px;padding:0 13px;border-radius:999px;background:#ff0033;color:#fff;font-size:12.5px;font-weight:700;flex:none}
.ttsh-row .sbtn.sent{background:var(--c);color:var(--m)}
.ttsh-utils{display:flex;gap:8px;padding-top:8px;border-top:1px solid var(--bd)}
.ttsh-utils button{flex:1;height:38px;border-radius:10px;background:var(--c);color:var(--t);font-size:12.5px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:5px}
.fyp-feed{height:100%;width:100%;overflow-y:scroll;overflow-x:hidden;scroll-snap-type:y mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-y:contain;background:#000}
.fyp-feed::-webkit-scrollbar{display:none}
.fyp-slide{position:relative;height:100%;width:100%;scroll-snap-align:start;scroll-snap-stop:always;background:#000;overflow:hidden;display:grid;place-items:center}
.fyp-slide video{width:100%;height:100%;object-fit:cover;background:#000;display:block}
.fyp-pp{display:none!important;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3;width:68px;height:68px;border-radius:50%;background:rgba(0,0,0,.52);color:#fff;opacity:0;pointer-events:none}
.fyp-slide.paused .fyp-pp{display:none!important;opacity:0!important}
.fyp-side{position:absolute;right:10px;bottom:76px;z-index:5;display:flex;flex-direction:column;align-items:center;gap:14px}
.fyp-act{display:flex;flex-direction:column;align-items:center;gap:3px;color:#fff;font-size:11.5px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.85)}
.fyp-act span:not(.fyp-act-btn){display:none}
.fyp-act-btn{width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,.38);color:#fff;display:grid;place-items:center;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.fyp-act-btn:active{transform:scale(.92)}
.fyp-info{display:none!important;position:absolute;left:12px;right:74px;bottom:18px;z-index:5;pointer-events:none}
.fyp-user{font-size:15px;font-weight:700;margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fyp-cap{pointer-events:auto;font-size:13.5px;line-height:1.35;color:rgba(255,255,255,.94);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}
.fyp-cap.exp{-webkit-line-clamp:8}
.fyp-stats{margin-top:5px;font-size:11.5px;color:rgba(255,255,255,.78);font-variant-numeric:tabular-nums}
.fyp-vbadge{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:rgba(16,185,129,.22);color:#6ee7b7;border:1px solid rgba(110,231,183,.38);vertical-align:middle}
.fyp-state-thumb{width:168px;max-width:60vw;aspect-ratio:16/9;object-fit:cover;border-radius:12px;margin-bottom:10px;border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 24px rgba(0,0,0,.45)}
.fyp-prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.22);z-index:6}
.fyp-prog i{display:block;height:100%;width:0%;background:var(--a);transition:width .1s linear}
.fyp-state{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 24px;text-align:center;color:#fff;background:#000;gap:10px}
.fyp-state .fyp-ico{width:60px;height:60px;border-radius:20px;background:rgba(255,255,255,.1);display:grid;place-items:center;margin-bottom:4px}
.fyp-state b{font-size:17px}
.fyp-state p{margin:0;color:rgba(255,255,255,.72);font-size:13.5px;line-height:1.45;max-width:300px}
.fyp-spin{width:34px;height:34px;border:3px solid rgba(255,255,255,.22);border-top-color:var(--a);border-radius:50%;animation:fypSpin .75s linear infinite}
@keyframes fypSpin{to{transform:rotate(360deg)}}
.fyp-tail{height:120px;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.7);font-size:13px;gap:8px;scroll-snap-align:end;background:#000}
.fyp-err-ol{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:rgba(0,0,0,.82);padding:20px;text-align:center}
.fyp-slide:has(.fyp-err-ol:not(.hide)) .fyp-pp{display:none}
.fyp-err-ol p{margin:0 0 12px;font-size:13.5px;color:rgba(255,255,255,.9)}
@media(min-width:768px){
  #app,.spw,.fpw{max-width:940px}
  .fpw.vmode .vwrap{width:min(100%,820px);margin:10px auto 0}
  .fpw.amode .vd{width:min(380px,44vh)}
  #v-home{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:6px 16px 20px;align-items:stretch}
  #v-home>*{grid-column:1 / -1;margin-inline:0}
  #v-home .vc{grid-column:auto;margin:0;height:100%;display:flex;flex-direction:column}
  #v-home .vc .mid b{font-size:15.5px}
  #v-home .vc .mid span{font-size:13px}
  #v-home .vr{width:100%;max-width:860px;margin:0 auto 12px}
  #v-home .vr .tb{width:210px}
  #v-home .vr .mid b{font-size:15.5px}
  #v-lib .plr,#v-lib .plh,#v-lib .off-bar,#v-lib .seg,#v-me .mecard,#v-me .sr,#v-me .ctw,#v-me .dots,#v-me h4.hh{max-width:720px;margin-left:auto;margin-right:auto}
  #v-shorts .fyp-feed,#v-shorts .fyp-top,#v-shorts .tts-page{max-width:460px;margin:0 auto}
  .tts-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  #vpop{width:min(360px,38vw)}
  .sw{align-items:center;padding:24px}
  .sh{max-width:480px;border-radius:24px;padding:18px 0 20px}
  .grab{display:none}
}
@media(min-width:1100px){
  #app,.spw,.fpw{max-width:1180px}
  #v-home{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding:8px 20px 24px}
  .fpw.vmode .vwrap{width:min(100%,900px)}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
/* ==================== STORIES UI ==================== */
.st-tray{display:flex;gap:12px;padding:12px 12px 11px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--ln);background:transparent;margin-bottom:8px}
.st-tray::-webkit-scrollbar{display:none}
.st-item{flex:none;width:72px;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;background:none;border:0;color:var(--tx);padding:0;font:inherit}
.st-ring{position:relative;width:66px;height:66px;border-radius:50%;padding:2.5px;display:grid;place-items:center;transition:transform .16s ease}
.st-item:active .st-ring{transform:scale(.93)}
.st-ring.unseen{background:conic-gradient(from 210deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5,#feda75)}
.st-ring.cf{background:linear-gradient(135deg,#22c55e,#10b981,#06b6d4)}
.st-ring.seen{background:var(--ln)}
.st-ring.self-empty{background:none;border:1.5px dashed var(--mu)}
.st-av{width:100%;height:100%;border-radius:50%;overflow:hidden;border:2.5px solid var(--bg);display:grid;place-items:center;font-weight:700;font-size:21px;color:#fff;background:#222}
.st-av img{width:100%;height:100%;object-fit:cover;display:block}
.st-plus{position:absolute;right:0;bottom:0;width:22px;height:22px;border-radius:50%;background:var(--a);color:#fff;border:2.5px solid var(--bg);display:grid;place-items:center;font-size:15px;font-weight:700;line-height:1}
.st-lbl{font-size:11.5px;font-weight:500;max-width:72px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--tx)}
.st-item.seen .st-lbl{color:var(--mu)}
.st-mebadge{position:absolute;left:-2px;top:-2px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:#10b981;color:#fff;font-size:10px;border:2px solid var(--bg)}

.st-ov{position:fixed;inset:0;z-index:260;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;padding:0;overflow:hidden;animation:stFade .18s ease}
@keyframes stFade{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:none}}
.st-ov-bg{position:absolute;inset:-28px;background-size:cover;background-position:center;filter:blur(36px) brightness(.38) saturate(1.35);opacity:0;pointer-events:none;transition:opacity .25s ease}
@media(min-width:640px){.st-ov-bg{opacity:.92}}
.st-stage-wrap{position:relative;width:100%;height:100dvh;display:flex;flex-direction:column;overflow:hidden;background:#000;transition:transform .16s ease,opacity .16s ease;will-change:transform}
@media(min-width:640px){.st-stage-wrap{height:96dvh;width:min(calc(96dvh * 9 / 16),90vw);border-radius:20px;box-shadow:0 28px 90px rgba(0,0,0,.8);border:1px solid rgba(255,255,255,.14)}}
.st-navbtn{display:none;position:fixed;top:50%;transform:translateY(-50%);z-index:270;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(20,20,26,.66);backdrop-filter:blur(12px);color:#fff;align-items:center;justify-content:center;cursor:pointer;font-size:22px;transition:transform .14s ease,background .14s ease}
.st-navbtn:hover{background:rgba(40,40,52,.88);transform:translateY(-50%) scale(1.06)}
.st-navbtn.prev{left:max(16px,calc(50% - min(calc(96dvh * 9 / 16),90vw)/2 - 64px))}
.st-navbtn.next{right:max(16px,calc(50% - min(calc(96dvh * 9 / 16),90vw)/2 - 64px))}
@media(min-width:640px){.st-navbtn{display:flex}}
.st-canvas{position:relative;flex:1;min-height:0;width:100%;height:100%;overflow:hidden;background:#0a0a0d;user-select:none;touch-action:none}
.st-media{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.st-vig{position:absolute;inset:0;pointer-events:none}
.st-warm{position:absolute;inset:0;pointer-events:none;background:#ff944d;mix-blend-mode:soft-light}
.st-draw-svg,.st-draw-cv{position:absolute;inset:0;width:100%;height:100%}
.st-draw-svg{pointer-events:none;z-index:6}
.st-draw-cv{z-index:12;cursor:crosshair}

.st-prog{position:absolute;top:10px;left:10px;right:10px;z-index:22;display:flex;gap:3.5px;pointer-events:none;transition:opacity .18s ease}
.st-seg{flex:1;height:2.5px;border-radius:3px;background:rgba(255,255,255,.32);overflow:hidden}
.st-seg>i{display:block;height:100%;width:0;background:#fff;border-radius:3px}
.st-vhdr{position:absolute;top:20px;left:10px;right:10px;z-index:22;display:flex;align-items:center;gap:8px;text-shadow:0 1px 6px rgba(0,0,0,.6);transition:opacity .18s ease}
.st-vhdr .sav{width:36px;height:36px;border-radius:50%;overflow:hidden;flex:none;display:grid;place-items:center;font-weight:700;font-size:14px;border:1.5px solid rgba(255,255,255,.65);box-shadow:0 2px 8px rgba(0,0,0,.4)}
.st-vhdr .sav img{width:100%;height:100%;object-fit:cover}
.st-vhdr .meta{min-width:0;flex:1}
.st-vhdr .meta b{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-vhdr .meta small{display:flex;align-items:center;gap:5px;font-size:11.5px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-ov.holding .st-prog,.st-ov.holding .st-vhdr,.st-ov.holding .st-vfoot,.st-ov.holding .st-cap,.st-ov.holding .st-music{opacity:.12}
.st-cfpill{background:#10b981;color:#fff;font-size:9.5px;font-weight:700;padding:1.5px 6px;border-radius:99px;text-transform:uppercase;letter-spacing:.03em;text-shadow:none}
.st-top-scrim{position:absolute;top:0;left:0;right:0;height:126px;background:linear-gradient(to bottom,rgba(0,0,0,.68) 0%,rgba(0,0,0,.22) 60%,transparent 100%);pointer-events:none;z-index:10}
.st-bot-scrim{position:absolute;bottom:0;left:0;right:0;height:calc(190px + env(safe-area-inset-bottom,0px));background:linear-gradient(to top,rgba(0,0,0,.78) 0%,rgba(0,0,0,.35) 55%,transparent 100%);pointer-events:none;z-index:10}
.st-ib{width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.38);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none;transition:transform .12s ease,background .14s ease}
.st-ib:active{transform:scale(.9)}

.st-zones{position:absolute;inset:70px 0 calc(84px + env(safe-area-inset-bottom,0px));z-index:14;display:flex;touch-action:none}
.st-zones .zl{flex:0 0 28%}
.st-zones .zm{flex:1}
.st-zones .zr{flex:0 0 32%}

.st-tx-ov{position:absolute;transform:translate(-50%,-50%);z-index:16;max-width:86%;text-align:center;line-height:1.25;word-break:break-word;pointer-events:none}
.st-tx-ov.bg-pill{padding:6px 14px;border-radius:12px;background:rgba(0,0,0,.55);backdrop-filter:blur(6px)}
.st-tx-ov.bg-solid{padding:6px 14px;border-radius:12px;background:#fff;color:#111!important}
.st-tx-ov.bg-glow{text-shadow:0 0 14px rgba(255,61,110,.9),0 2px 10px rgba(0,0,0,.75)}
.st-tx-ov.bg-none{text-shadow:0 2px 10px rgba(0,0,0,.78)}

.st-stk{position:absolute;transform:translate(-50%,-50%);z-index:18;max-width:86%;min-width:140px}
.st-stk-card{background:rgba(255,255,255,.95);color:#111827;border-radius:16px;padding:12px 14px;box-shadow:0 12px 32px rgba(0,0,0,.38);backdrop-filter:blur(10px)}
.st-stk-card h5{margin:0 0 8px;font-size:13.5px;font-weight:700;text-align:center;color:#111827}
.st-poll-row{display:flex;flex-direction:column;gap:6px}
.st-poll-btn{position:relative;overflow:hidden;border:1.5px solid #e5e7eb;background:#f9fafb;color:#111827;border-radius:10px;padding:8px 12px;font-size:13px;font-weight:600;display:flex;justify-content:space-between;align-items:center;cursor:pointer;text-align:left}
.st-poll-btn .bar{position:absolute;left:0;top:0;bottom:0;background:rgba(255,61,110,.2);pointer-events:none;transition:width .35s ease}
.st-poll-btn.picked{border-color:#ff3d6e;color:#be123c}
.st-poll-btn.right{border-color:#16a34a;background:#dcfce7;color:#14532d}
.st-poll-btn.wrong{border-color:#dc2626;background:#fee2e2;color:#7f1d1d}
.st-poll-btn>span{position:relative;z-index:1}
.st-qa-in{display:flex;gap:6px}
.st-qa-in input{flex:1;min-width:0;border:1px solid #d1d5db;border-radius:10px;padding:7px 10px;font-size:12.5px;background:#fff;color:#111}
.st-qa-in button{border:0;border-radius:10px;padding:0 12px;background:#ff3d6e;color:#fff;font-weight:700;font-size:12px;cursor:pointer}
.st-slider-w{display:flex;align-items:center;gap:8px}
.st-slider-w input[type=range]{flex:1;accent-color:#ff3d6e}
.st-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:14px;font-size:13px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:nowrap}
.st-chip.loc{background:rgba(255,255,255,.94);color:#e11d48}
.st-chip.men{background:linear-gradient(135deg,#ec4899,#8b5cf6);color:#fff}
.st-chip.tag{background:rgba(20,20,24,.78);border:1px solid rgba(255,255,255,.28);color:#38bdf8;backdrop-filter:blur(8px)}

/* Tap-for-sound pill when mobile autoplay policy blocks unmuted story audio */

.st-music{position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:17;max-width:90%;pointer-events:auto;transition:opacity .18s ease}
.st-music.in-creator{bottom:calc(86px + env(safe-area-inset-bottom,0px))}
.st-mcard{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:15px;background:rgba(15,15,22,.72);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.18);color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.45);transition:border-color .2s ease,box-shadow .2s ease}
.st-mcard.buffering{border-color:rgba(255,61,110,.58);box-shadow:0 10px 30px rgba(255,61,110,.22)}
.st-mcard img{width:40px;height:40px;border-radius:9px;object-fit:cover;flex:none;transition:opacity .2s ease}
.st-mcard.buffering img{opacity:.76}
.st-mcard .mi{min-width:0;max-width:190px}
.st-mcard .mi b{display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-mcard .mi small{display:flex;align-items:center;gap:4px;font-size:10.5px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-mcard.vinyl{border-radius:99px;padding:6px 14px 6px 6px}
.st-mcard.vinyl img{border-radius:50%;animation:stSpin 5s linear infinite}
.st-mcard.vinyl.paused img,.st-mcard.vinyl.buffering img{animation-play-state:paused}
.st-mcard.compact{padding:5px 12px;border-radius:99px;gap:6px}
.st-mcard.compact img{width:22px;height:22px;border-radius:50%}
@keyframes stSpin{to{transform:rotate(360deg)}}
.st-eq{display:flex;align-items:flex-end;gap:2px;height:14px;flex:none}
.st-eq i{display:block;width:2.5px;height:14px;background:#ff3d6e;border-radius:2px;transform-origin:bottom;animation:stEq .7s ease-in-out infinite alternate}
.st-eq i:nth-child(2){animation-delay:.18s}
.st-eq i:nth-child(3){animation-delay:.35s}
.st-eq.paused i{animation-play-state:paused;transform:scaleY(.28)!important}
.st-eq.buffering i{opacity:.55;animation-duration:.42s}
@keyframes stEq{from{transform:scaleY(.28)}to{transform:scaleY(1)}}
.st-lyric{margin-top:4px;font-size:11.5px;font-style:italic;text-align:center;color:#fde68a;text-shadow:0 1px 6px rgba(0,0,0,.85)}

.st-cap{position:absolute;left:16px;right:16px;bottom:calc(68px + env(safe-area-inset-bottom,0px));z-index:16;font-size:13.5px;line-height:1.35;text-align:center;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.9);pointer-events:none;transition:opacity .18s ease}
.st-vfoot{position:absolute;left:0;right:0;bottom:0;z-index:22;display:flex;align-items:center;gap:8px;padding:14px 12px calc(12px + env(safe-area-inset-bottom,0px));background:transparent;border-top:0;transition:padding .18s ease,opacity .18s ease}
html.kb-open .st-vfoot{padding-bottom:8px;background:rgba(0,0,0,.62);backdrop-filter:blur(10px)}
.st-rbox{flex:1;display:flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.38);border-radius:99px;padding:0 6px 0 15px;height:44px;background:rgba(0,0,0,.32);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:box-shadow .16s ease,border-color .16s ease,background .16s ease}
.st-rbox:focus-within{border-color:#ff3d6e;background:rgba(0,0,0,.58);box-shadow:0 0 0 1.5px rgba(255,61,110,.55)}
.st-rbox [data-va="send"]{transition:transform .12s ease,color .15s ease,background .15s ease;border-radius:50%}
.st-rbox [data-va="send"]:active{transform:scale(.86)}
.st-rbox.has-text [data-va="send"]{background:#ff3d6e!important;color:#fff!important}
.st-rbox input{flex:1;min-width:0;border:0;background:none;color:#fff;font:inherit;font-size:14px;outline:none}
.st-rbox input::placeholder{color:rgba(255,255,255,.72)}
.st-qreact{position:absolute;left:12px;right:12px;bottom:calc(66px + env(safe-area-inset-bottom,0px));z-index:23;display:flex;justify-content:center;gap:6px;opacity:0;pointer-events:none;transition:opacity .16s ease}
.st-qreact.on{opacity:1;pointer-events:auto}
.st-qreact button{width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(15,15,22,.82);backdrop-filter:blur(10px);font-size:20px;line-height:1;cursor:pointer;display:grid;place-items:center;overflow:hidden;position:relative}
.st-qreact button::before,.st-qreact button::after{content:none!important;display:none!important}
.st-qreact button>:nth-child(n+2){display:none!important}
.st-qreact button img{width:24px;height:24px;display:block;object-fit:contain;pointer-events:none}
.st-burst{position:absolute;left:50%;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:30;font-size:48px;pointer-events:none;animation:stBurst 1s ease forwards}
@keyframes stBurst{0%{opacity:1;transform:translate(-50%,0) scale(.7)}60%{opacity:1;transform:translate(-50%,-150px) scale(1.25)}100%{opacity:0;transform:translate(-50%,-220px) scale(1.4)}}

/* Instagram Full-Screen Creator */
.st-chdr{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:10px 12px 10px;background:linear-gradient(to bottom,rgba(0,0,0,.58),transparent);z-index:24;pointer-events:none}
.st-chdr>*{pointer-events:auto}
.st-ctools{display:flex;gap:6px;margin-left:auto;align-items:center}
.st-ctools button{height:36px;min-width:36px;padding:0 11px;border-radius:99px;border:1px solid rgba(255,255,255,.24);background:rgba(0,0,0,.42);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer}
.st-ctools button.on{background:#ff3d6e;border-color:#ff3d6e}
.st-rail{position:absolute;right:10px;top:50%;transform:translateY(-54%);z-index:23;display:flex;flex-direction:column;gap:9px;align-items:center}
.st-rail button{width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(0,0,0,.42);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font-size:16px;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;position:relative;transition:transform .12s ease,background .14s ease}
.st-rail button:active{transform:scale(.9)}
.st-rail button.on{background:linear-gradient(135deg,#ff3d6e,#ff7b3b);border-color:transparent;box-shadow:0 4px 16px rgba(255,61,110,.5)}
.st-rail button span{font-size:9px;font-weight:700;line-height:1;margin-top:1px;letter-spacing:.01em;text-shadow:0 1px 4px rgba(0,0,0,.7)}
.st-drawer{position:absolute;left:0;right:0;bottom:calc(62px + env(safe-area-inset-bottom,0px));background:rgba(14,15,20,.92);backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);border-top:1px solid rgba(255,255,255,.14);border-top-left-radius:22px;border-top-right-radius:22px;padding:10px 12px 12px;max-height:54dvh;overflow-y:auto;z-index:26;box-shadow:0 -12px 40px rgba(0,0,0,.55);animation:stSheetUp .18s ease}
@keyframes stSheetUp{from{transform:translateY(28px);opacity:.4}to{transform:none;opacity:1}}
.st-drawer-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px}
.st-drawer-hd b{font-size:13.5px;font-weight:700}
.st-drawer-hd button{border:0;background:rgba(255,255,255,.14);color:#fff;padding:5px 12px;border-radius:99px;font-size:11.5px;font-weight:700;cursor:pointer}
.st-media.fit-contain{object-fit:contain;z-index:1}
.st-media.mirrored{transform:scaleX(-1)}
.st-vbg{position:absolute;inset:-18px;width:calc(100% + 36px);height:calc(100% + 36px);object-fit:cover;filter:blur(26px) brightness(.55);pointer-events:none;z-index:0}
.st-canvas.fr-polaroid{box-sizing:border-box;border:12px solid #fff;border-bottom-width:42px;border-radius:6px}
.st-canvas.fr-neon{box-shadow:inset 0 0 0 4px #ff3d6e,inset 0 0 28px rgba(124,58,237,.75)}
.st-canvas.fr-gold{box-shadow:inset 0 0 0 5px #f59e0b,inset 0 0 0 9px rgba(251,191,36,.35)}
.st-canvas.fr-rounded{border-radius:26px;box-shadow:inset 0 0 0 3px rgba(255,255,255,.35)}
.st-canvas.fr-cinema::before,.st-canvas.fr-cinema::after{content:"";position:absolute;left:0;right:0;height:10%;background:#000;z-index:12;pointer-events:none}
.st-canvas.fr-cinema::before{top:0}
.st-canvas.fr-cinema::after{bottom:0}
.st-aud-pill{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:99px;background:rgba(0,0,0,.52);border:1px solid rgba(255,255,255,.22);color:#fff;font-size:10.5px;font-weight:700;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.st-aud-pill.muted{background:rgba(220,38,38,.55);border-color:rgba(248,113,113,.55)}
.st-mix-box{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:9px;margin-bottom:9px}
.st-mix-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;font-size:12px;font-weight:700}
.st-mix-btn{border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.1);color:#fff;border-radius:99px;padding:4px 11px;font-size:11px;font-weight:700;cursor:pointer}
.st-mix-btn.on{background:#dc2626;border-color:#f87171}
.st-mix-btn.ok{background:#059669;border-color:#34d399}
.st-spd-row{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}
.st-spd-row button{flex:1;min-width:44px;padding:6px 4px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font-size:11.5px;font-weight:700;cursor:pointer}
.st-spd-row button.on{background:rgba(255,61,110,.32);border-color:#ff3d6e}
.st-em-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-bottom:8px}
.st-em-grid button{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);border-radius:9px;font-size:20px;line-height:1;padding:6px 0;cursor:pointer}
.st-em-grid button:active{transform:scale(.9)}
.st-paused-badge{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:16;padding:8px 16px;border-radius:99px;background:rgba(0,0,0,.55);color:#fff;font-size:12px;font-weight:700;letter-spacing:.05em;pointer-events:none;backdrop-filter:blur(8px)}
.st-emoji-stk{line-height:1;filter:drop-shadow(0 4px 12px rgba(0,0,0,.45));user-select:none}
.st-dtabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin-bottom:9px}
.st-dtabs::-webkit-scrollbar{display:none}
.st-dtabs button{flex:none;padding:5px 11px;border-radius:99px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e5e7eb;font-size:11.5px;font-weight:600;cursor:pointer}
.st-dtabs button.on{background:#fff;color:#111;border-color:#fff}
.st-fstrip{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:6px}
.st-fstrip::-webkit-scrollbar{display:none}
.st-ftile{flex:none;width:62px;display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;padding:0}
.st-ftile .fpv{width:58px;height:68px;border-radius:10px;overflow:hidden;border:2px solid transparent;background:#222}
.st-ftile.on .fpv{border-color:#ff3d6e}
.st-ftile .fpv img,.st-ftile .fpv div{width:100%;height:100%;object-fit:cover}
.st-slrow{display:flex;align-items:center;gap:10px;margin:7px 0;font-size:12px}
.st-slrow label{width:76px;color:#cbd5e1;flex:none}
.st-slrow input[type=range]{flex:1;accent-color:#ff3d6e}
.st-slrow span{width:38px;text-align:right;font-variant-numeric:tabular-nums;color:#fff}
.st-sgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.st-sbtn{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px 4px;color:#fff;font-size:11px;font-weight:600;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer}
.st-cfoot{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:7px;padding:10px 10px calc(12px + env(safe-area-inset-bottom,0px));background:linear-gradient(to top,rgba(0,0,0,.86) 0%,rgba(0,0,0,.58) 70%,transparent 100%);z-index:27}
.st-cfoot .aud{padding:8px 11px;border-radius:99px;border:1px solid rgba(255,255,255,.26);background:rgba(0,0,0,.48);backdrop-filter:blur(10px);color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.st-cfoot .aud.cf{background:rgba(16,185,129,.26);border-color:#10b981;color:#6ee7b7}
.st-cfoot .share{margin-left:auto;padding:10px 18px;border-radius:99px;border:0;background:linear-gradient(135deg,#ff3d6e,#ff7b3b);color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:0 4px 16px rgba(255,61,110,.45)}
.st-cfoot .share:disabled{opacity:.55;cursor:wait}
.st-grad-row{display:flex;gap:8px;margin-bottom:10px;overflow-x:auto;scrollbar-width:none}
.st-grad-row button{flex:none;width:44px;height:44px;border-radius:12px;border:2px solid rgba(255,255,255,.25);cursor:pointer}
.st-grad-row button.on{border-color:#fff;transform:scale(1.06)}
.st-swrow{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0}
.st-sw{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.35);cursor:pointer}
.st-sw.on{border-color:#fff;transform:scale(1.15)}
.st-inp{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.1);color:#fff;border-radius:10px;padding:8px 11px;font:inherit;font-size:13px;outline:none;margin-bottom:7px}
.st-mchips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 8px}
.st-mchips::-webkit-scrollbar{display:none}
.st-mchips button{flex:none;padding:5px 11px;border-radius:99px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#f3f4f6;font-size:11.5px;font-weight:600;cursor:pointer}
.st-mchips button:active,.st-mchips button.on{background:#ff3d6e;border-color:#ff3d6e;color:#fff}
.st-mres{display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:12px;background:rgba(255,255,255,.06);margin-bottom:6px;cursor:pointer;border:1px solid transparent}
.st-mres.on{border-color:#ff3d6e;background:rgba(255,61,110,.16)}
.st-mres img{width:44px;height:44px;border-radius:8px;object-fit:cover;flex:none}
.st-mres .grow{min-width:0;flex:1}
.st-mres b{display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-mres small{display:block;font-size:11px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-mplay{width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(0,0,0,.45);color:#fff;font-size:12px;display:grid;place-items:center;cursor:pointer;flex:none}
.st-mplay.on{background:#ff3d6e;border-color:#ff3d6e}
.st-audio-note{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;color:#9ca3af;margin-top:6px;padding:4px 2px}
.st-audio-note b{color:#f9a8d4;font-weight:600}
.st-rmchips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.st-rmchips button{padding:4px 9px;border-radius:99px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#f3f4f6;font-size:11px;cursor:pointer}
.st-sheet{position:absolute;left:0;right:0;bottom:0;max-height:76%;background:#13141a;border-top-left-radius:20px;border-top-right-radius:20px;border-top:1px solid rgba(255,255,255,.14);z-index:35;display:flex;flex-direction:column;overflow:hidden;animation:stSheetUp .18s ease}
.st-sheet header{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.08);font-weight:700;font-size:14.5px}
.st-sheet .body{padding:12px 14px calc(16px + env(safe-area-inset-bottom,0px));overflow-y:auto;flex:1}
.st-vrow{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.st-vrow .av{width:38px;height:38px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-weight:700;font-size:14px;flex:none}
.st-vrow .av img{width:100%;height:100%;object-fit:cover}
.st-cfr{display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--ln)}
.st-cfr .av{width:42px;height:42px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-weight:700;color:#fff;flex:none}
.st-cfr .av img{width:100%;height:100%;object-fit:cover}
.st-cfr button{padding:6px 13px;border-radius:99px;border:1px solid var(--ln);background:var(--s2);color:var(--tx);font-size:12px;font-weight:700;cursor:pointer}
.st-cfr button.on{background:#10b981;border-color:#10b981;color:#fff}
.st-arch-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.st-arch-tile{position:relative;aspect-ratio:9/16;border-radius:12px;overflow:hidden;border:1px solid var(--ln);cursor:pointer;background:#111}
.st-arch-tile img,.st-arch-tile video{width:100%;height:100%;object-fit:cover;display:block}
.st-arch-tile span{position:absolute;left:5px;right:5px;bottom:5px;font-size:10.5px;color:#fff;font-weight:600;text-shadow:0 1px 4px rgba(0,0,0,.85);background:rgba(0,0,0,.45);border-radius:6px;padding:2px 5px;text-align:center}
/* Ensure glossy SVG badges in .sr .ico keep full proportions */
.sr .ico svg{display:block;flex:none}
`;

function wrapEmojis(text) {
  if (!text) return '';
  const emojiRegex = /([\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}]+)/gu;
  return String(text).replace(emojiRegex, '<span class="wa-emoji">$1</span>');
}

function clientMain(BOOT) {
  'use strict';
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const pDoc = window.parent.document;
      if (pDoc && (pDoc.getElementById('cov') || (pDoc.getElementById('app') && pDoc.getElementById('pop')))) {
        try { window.parent.postMessage({ type: 'at-close-chat' }, location.origin); } catch (e) {}
        try { document.documentElement.innerHTML = ''; } catch (e) {}
        return;
      }
    }
  } catch (e) {}
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent;
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const IC = {
    home: 'M12 4.33l7 6.12V20h-3v-6H8v6H5v-9.55l7-6.12M12 3L4 10v11h6v-6h4v6h6V10l-8-7z',
    search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    lib: 'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-1 9h-4v5.5c0 1.38-1.12 2.5-2.5 2.5S10 17.88 10 16.5s1.12-2.5 2.5-2.5c.54 0 1.04.18 1.5.5V8h5v3z',
    chat: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z',
    person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    play: 'M8 5v14l11-7L8 5z',
    pause: 'M6 5h4v14H6V5zm8 0h4v14h-4V5z',
    next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    prev: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
    shuffle: 'M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z',
    repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
    heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    heartO: 'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55l-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z',
    dl: 'M17 18v1H6v-1h11zm-.5-6.6l-.7-.7-3.8 3.7V4h-1v10.4l-3.8-3.8-.7.7 5 5 5-4.9z',
    upd: 'M12 2L4 9h5v6h6V9h5l-8-7zM5 18v2h14v-2H5z',
    more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    queue: 'M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z',
    timer: 'M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z',
    down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    nw: 'M5 15h2V8.41L18.59 20 20 18.59 8.41 7H15V5H5v10z',
    share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z',
    logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  };
  IC.replay = 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z';
  IC.pip = 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z';
  IC.fs = 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z';
  IC.dice = 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7.5 18c-.83 0-1.5-.67-1.5-1.5S6.67 15 7.5 15s1.5.67 1.5 1.5S8.33 18 7.5 18zm0-9C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm0-9c-.83 0-1.5-.67-1.5-1.5S15.67 6 16.5 6s1.5.67 1.5 1.5S17.33 9 16.5 9z';
  IC.speed = 'M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z';
  IC.info = 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z';
  IC.vol = 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z';
  IC.mute = 'M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z';
  IC.sun = 'M20 8.69V4h-4.69L12 .69 8.69 4H4v4.69L.69 12 4 15.31V20h4.69L12 23.31 15.31 20H20v-4.69L23.31 12 20 8.69zM12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6zm0-10c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4z';
  IC.unlock = 'M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z';
  IC.eq = 'M10 20h4V4h-4v16zm-6 0h4v-8H4v8zM16 9v11h4V9h-4z';
  IC.plus = 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z';
  IC.plist = 'M14 10H2v2h12v-2zm0-4H2v2h12V6zm4 8v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zM2 16h8v-2H2v2z';
  IC.edit = 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z';
  IC.check = 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';
  IC.target = 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm0-14a6 6 0 1 0 6 6 6 6 0 0 0-6-6zm0 10a4 4 0 1 1 4-4 4 4 0 0 1-4 4zm0-6a2 2 0 1 0 2 2 2 2 0 0 0-2-2z';
  IC.send = 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z';
  IC.link = 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z';
  IC.music = 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z';
  const BIC = (BOOT && BOOT.icons && typeof BOOT.icons === 'object') ? BOOT.icons : {};
  const _scaleSvg = (raw, sz) => String(raw || '').replace(/width="[^"]*"/, 'width="' + sz + '"').replace(/height="[^"]*"/, 'height="' + sz + '"');
  const bic = (n, s) => {
    const sz = s || 26;
    const raw = BIC[n] || '';
    if (typeof raw === 'string' && raw.trim().startsWith('<svg')) return _scaleSvg(raw, sz);
    if (raw) return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + raw + '"/></svg>';
    return ic(n, sz);
  };
  const ic = (n, s) => {
    const sz = s || 24;
    if (IC[n]) return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + IC[n] + '"/></svg>';
    const raw = BIC[n] || IC.music || '';
    if (typeof raw === 'string' && raw.trim().startsWith('<svg')) return _scaleSvg(raw, sz);
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + raw + '"/></svg>';
  };
  const LOGO = '<svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true" style="flex:none"><defs><linearGradient id="atLg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff3d6e"/><stop offset="55%" stop-color="#ff5a3c"/><stop offset="100%" stop-color="#ffb020"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="18" fill="url(#atLg1)"/><path d="M18 35v-4a14 14 0 0 1 28 0v4" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><rect x="13" y="31" width="9" height="16" rx="4.5" fill="#fff"/><rect x="42" y="31" width="9" height="16" rx="4.5" fill="#fff"/><path d="M29 30l11 6.5L29 43z" fill="#fff"/></svg>';
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const fmt = (s) => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const fmtSp = (n) => String(Math.round(Number(n) * 100) / 100) + 'x';
  const fmtMB = (b) => { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  const Q_LADDER = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320];
  const Q_OPTS_STD = ['144', '240', '360', '480', '720', '1080', '1440', '2160', '4320'];
  const Q_OPTS_LIVE = ['144', '240', '360', '480', '720', '1080', '1440', '2160'];
  const cleanQualityVal = (v, allow8k = true) => {
    const allowed = allow8k ? Q_OPTS_STD : Q_OPTS_LIVE;
    const s = String(v == null ? '' : v).trim();
    return allowed.indexOf(s) >= 0 ? s : '1080';
  };
  const qLabel = (q) => ({ '144': '144p', '240': '240p', '360': '360p', '480': '480p', '720': '720p', '1080': '1080p', '1440': '1440p 2K', '2160': '2160p 4K', '4320': '4320p 8K' }[cleanQualityVal(q)] || '1080p');
  const actualQNum = () => (A.videoHeight || S.actualH || Number(cleanQualityVal(S.curQ || activeQualityPref())) || 1080);
  const actualQBadge = () => {
    const act = actualQNum();
    const req = cleanQualityVal(S.curQ || activeQualityPref());
    return act ? act + 'p' : qLabel(req);
  };
  const thumb = (id) => 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
  const slim = (t) => ({ id: t.id, title: t.title || '', channel: t.channel || '', duration: t.duration || 0 });
  const chAv = (name, size) => {
    const h = hue(name || '?'), ch = Array.from(String(name || '?'))[0] || '?';
    return '<span class="ca" style="' + (size ? 'width:' + size + 'px;height:' + size + 'px;' : '') + 'background:linear-gradient(135deg,hsl(' + h + ',60%,48%),hsl(' + ((h + 40) % 360) + ',60%,36%))">' + esc(ch.toUpperCase()) + '</span>';
  };

  const CHAT_CSS = 'html,body{overscroll-behavior:none!important;overscroll-behavior-y:none!important;overflow:hidden!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important}';
  const CHAT_NOSUG_CSS = '[data-at-sug-hidden="1"]{display:none!important}html[data-hide-suggested="1"] #suggested,html[data-hide-suggested="1"] .suggested,html[data-hide-suggested="1"] .sug-sec,html[data-hide-suggested="1"] .sug-list,html[data-hide-suggested="1"] .people-suggested,html[data-hide-suggested="1"] [data-section="suggested"],html[data-hide-suggested="1"] [data-sec="suggested"]{display:none!important}';
  const CT = {
    classic: { n: 'Classic', bar: null, sw: '#0084ff' },
    love: { n: 'Love', bar: '#ff6b81', sw: 'linear-gradient(180deg,#ff6b81,#b4004e)' },
    berry: { n: 'Berry', bar: '#c471ed', sw: 'linear-gradient(180deg,#c471ed,#3a1c8f)' },
    ocean: { n: 'Ocean', bar: '#4facfe', sw: 'linear-gradient(180deg,#4facfe,#014f86)' },
    sunset: { n: 'Sunset', bar: '#ffb347', sw: 'linear-gradient(180deg,#ffb347,#c2255c)' },
  };
  const ACC = ['#ff0000', '#ff5a3c', '#ffb020', '#2fa05a', '#00b8d9', '#3d7bff', '#8b5cf6', '#ff4fa3'];
  const EQP = { flat: [0, 0, 0], bass: [7, 0, 0], vocal: [-2, 4, 1], treble: [0, 0, 7], rock: [5, -2, 4], soft: [-3, 2, -4] };
  const PS_DEF = { speed: 1, step: 15, fit: 'contain', away: 'popup', wake: true, q: '1080', ytQ: '1080', liveQ: '1080', otherQ: '1080', dbl: true, hold: true, ambient: true, mirror: false, remain: false, hide: 3, resume: true, pitch: true, haptic: true, boost: 100, bass: 0, eq: 'flat', bright: 100, contrast: 100, sat: 100 };
  const PS_BOOL = ['wake', 'dbl', 'hold', 'ambient', 'mirror', 'remain', 'resume', 'pitch', 'haptic'];
  const PS_NUM = ['speed', 'step', 'hide', 'boost', 'bass', 'bright', 'contrast', 'sat'];
  const POS = LS.get('at_pos', {});
  const cachedHome = LS.get('at_home_cache', []);

  const savedPS = LS.get('at_ps', null);
  const initialPS = Object.assign({}, PS_DEF, savedPS || {});
  if (!LS.get('at_q_def_1080_v1', false)) {
    initialPS.q = '1080';
    initialPS.ytQ = '1080';
    initialPS.liveQ = '1080';
    initialPS.otherQ = '1080';
    LS.set('at_ps', initialPS);
    LS.set('at_q_def_1080_v1', true);
  } else {
    initialPS.ytQ = cleanQualityVal(initialPS.ytQ != null ? initialPS.ytQ : initialPS.q, true);
    initialPS.liveQ = cleanQualityVal(initialPS.liveQ != null ? initialPS.liveQ : initialPS.q, false);
    initialPS.otherQ = cleanQualityVal(initialPS.otherQ != null ? initialPS.otherQ : initialPS.q, true);
    initialPS.q = cleanQualityVal(initialPS.ytQ, true);
  }

  const NET_Q = {
    DEFAULT_Q: '1080',
    FALLBACK_Q: '720',
    BUFFER_AHEAD_SEC: 10,
    locked720For: '',
    manualOverrideFor: '',
    bufEvents: [],
    bufStartAt: 0,
    lastBufCheckAt: 0,
    lastPrefetchKey: '',
    qRepairCount: 0,
    lastQRepairAt: 0,
  };

  const S = {
    tab: 'home', q: '', chip: '', results: Array.isArray(cachedHome) ? cachedHome : [], loading: false, err: '', lastQ: '', lim: BOOT.limit, hasMore: false,
    queue: [], qi: -1, cur: null, fav: LS.get('at_fav', []), hist: LS.get('at_hist', []), rs: LS.get('at_rs', []),
    pls: LS.get('at_pls', []), plOpen: null, ab: { a: null, b: null }, locked: false, vtab: 'play',
    accent: LS.get('at_accent', '#ff0000'),
    shuffle: LS.get('at_shuffle', false), repeat: LS.get('at_repeat', 0), auto: LS.get('at_auto', true),
    feedReady: false, ps: initialPS, lib: 'fav', mode: LS.get('at_mode', 'audio') === 'video' ? 'video' : 'audio',
    sleepT: null, sleepEnd: false, sleepAt: 0, retry: 0, meP: null, ct: LS.get('mx_ct', 'classic'), full: LS.get('at_full', false),
    held: false, noTap: 0, dt: null,
    dual: false, audioOnlyStream: false, muted: !!LS.get('at_muted', false), vol: (() => { const rv = LS.get('at_vol', 1); return (rv === null || rv === undefined || rv === '' || !isFinite(Number(rv))) ? 1 : Math.max(0, Math.min(1, Number(rv))); })(),
    wantPlay: false, buf: { v: false, a: false }, syncHold: false, auRetry: 0, curQ: String(initialPS.ytQ || '1080'), actualH: 0, vFormats: {}, awayT: null, popOpen: false, inVPop: false,
    appUpdate: (typeof window !== 'undefined' && window.__AT_UPDATE) ? window.__AT_UPDATE : { available: false },
    sug: LS.get('at_sug_v2', !(BOOT && BOOT.searchSuggestionsEnabled === false)) !== false,
    chatSug: LS.get('at_chat_sug', !!(BOOT && BOOT.suggestionsEnabled === true)) === true,
    pref: { theme: LS.get('mx_theme', 'dark'), font: LS.get('mx_font', 'inter') },
  };
  const A = document.createElement('video');
  A.className = 'at-main-vid';
  A.preload = 'auto';
  A.disablePictureInPicture = false;
  A.autoPictureInPicture = true;
  A.setAttribute('autopictureinpicture', '');
  A.setAttribute('playsinline', '');
  A.setAttribute('webkit-playsinline', '');
  const AU = document.createElement('audio');
  AU.preload = 'auto';
  try {
    AU.setAttribute('playsinline', '');
    AU.setAttribute('webkit-playsinline', '');
    AU.setAttribute('x-webkit-airplay', 'allow');
    AU.style.cssText = 'position:fixed;width:0;height:0;opacity:0;pointer-events:none;left:-9999px;top:-9999px';
    if (document.body && !AU.parentNode) document.body.appendChild(AU);
  } catch (e) {}
  const USE_YT_PLAYER = true;
  const YT_CTL = { apiPromise: null, player: null, ready: false, host: null, timer: null, qTimer: null, shieldTimer: null, bezelTimer: null, pending: null, state: -1, curTime: 0, duration: 0, lastPos: 0, lastSave: 0, _qAppliedFor: '' };
  const YT_Q_MAP = { '144': 'tiny', '240': 'small', '360': 'medium', '480': 'large', '720': 'hd720', '1080': 'hd1080', '1440': 'hd1440', '2160': 'hd2160', '4320': 'highres' };
  const YT_Q_ALL_MAX = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
  const YT_Q_HEIGHT = { highres: 2160, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
  function isCurrentLiveVideo() {
    if (S.cur && (S.cur.isLive || S.cur.live)) return true;
    const u = String((S.cur && S.cur.url) || '');
    if (/youtube\.com\/live\//i.test(u)) return true;
    if (S.useYt && YT_CTL.ready && YT_CTL.player) {
      try {
        const vd = typeof YT_CTL.player.getVideoData === 'function' ? YT_CTL.player.getVideoData() : null;
        if (vd && vd.isLive) return true;
        const d = typeof YT_CTL.player.getDuration === 'function' ? Number(YT_CTL.player.getDuration()) : NaN;
        if (YT_CTL.state === 1 && d === 0) return true;
      } catch (e) {}
    }
    return false;
  }
  function currentQualityKey() {
    if (S.useYt) return isCurrentLiveVideo() ? 'liveQ' : 'ytQ';
    return 'otherQ';
  }
  function activeQualityPref() {
    if (S.cur && NET_Q.locked720For === S.cur.id) return NET_Q.FALLBACK_Q;
    const k = currentQualityKey();
    return cleanQualityVal(S.ps[k], k !== 'liveQ');
  }
  const ytQualityName = (q) => (YT_Q_MAP[cleanQualityVal(q)] || 'hd1080');
  function ytPickQuality(reqQ, levels) {
    const clean = Array.isArray(levels) ? levels.filter((x) => x && x !== 'auto' && x !== 'default') : [];
    const want = cleanQualityVal(reqQ, true);
    const target = ytQualityName(want);
    if (!clean.length) return target;
    if (clean.indexOf(target) >= 0) return target;
    const tIdx = YT_Q_ALL_MAX.indexOf(target);
    if (tIdx >= 0) {
      for (let i = tIdx + 1; i < YT_Q_ALL_MAX.length; i++) {
        if (clean.indexOf(YT_Q_ALL_MAX[i]) >= 0) return YT_Q_ALL_MAX[i];
      }
      for (let i = tIdx - 1; i >= 0; i--) {
        if (clean.indexOf(YT_Q_ALL_MAX[i]) >= 0) return YT_Q_ALL_MAX[i];
      }
    }
    for (const lvl of YT_Q_ALL_MAX) { if (clean.indexOf(lvl) >= 0) return lvl; }
    return clean[0];
  }
  function ytSyncFormats(levels) {
    if (!S.cur || !Array.isArray(levels) || !levels.length) return;
    const hs = Array.from(new Set(levels.map((l) => YT_Q_HEIGHT[l] || 0).filter((h) => h > 0))).sort((a, b) => a - b);
    if (hs.length) S.vFormats[S.cur.id] = { heights: hs };
  }
  function ytForceQuality(reqQ, tries, allowHigherRange) {
    clearTimeout(YT_CTL.qTimer); YT_CTL.qTimer = null;
    if (!S.useYt || !YT_CTL.ready || !YT_CTL.player) return;
    const isLocked720 = !!(S.cur && NET_Q.locked720For === S.cur.id);
    const want = isLocked720 ? NET_Q.FALLBACK_Q : cleanQualityVal(reqQ != null ? reqQ : (S.curQ || activeQualityPref()), !isCurrentLiveVideo());
    const applyOnce = () => {
      if (!S.useYt || !YT_CTL.ready || !YT_CTL.player) return;
      try {
        const levels = typeof YT_CTL.player.getAvailableQualityLevels === 'function' ? YT_CTL.player.getAvailableQualityLevels() : [];
        if (levels && levels.length) ytSyncFormats(levels);
        const best = ytPickQuality(want, levels);
        const hiBound = (!isLocked720 && allowHigherRange && (Number(want) || 0) >= 1080) ? 'highres' : best;
        if (typeof YT_CTL.player.setPlaybackQualityRange === 'function') YT_CTL.player.setPlaybackQualityRange(best, hiBound);
        if (typeof YT_CTL.player.setPlaybackQuality === 'function') YT_CTL.player.setPlaybackQuality(best);
        const curQ = typeof YT_CTL.player.getPlaybackQuality === 'function' ? YT_CTL.player.getPlaybackQuality() : '';
        const h = YT_Q_HEIGHT[curQ] || (levels && levels.length ? (YT_Q_HEIGHT[best] || 0) : 0);
        if (h > 0 && S.actualH !== h) { S.actualH = h; updFull(); }
      } catch (e) {}
    };
    applyOnce();
    const n = Number(tries) || 0;
    if (n > 0) {
      const delays = [350, 900, 1800, 3200];
      const step = (idx) => {
        if (idx >= delays.length || idx >= n) return;
        YT_CTL.qTimer = setTimeout(() => {
          YT_CTL.qTimer = null;
          applyOnce();
          step(idx + 1);
        }, delays[idx]);
      };
      step(0);
    }
  }
  function isWeakNetworkHint() {
    try {
      const conn = typeof navigator !== 'undefined' && (navigator.connection || navigator.mozConnection || navigator.webkitConnection);
      if (!conn) return false;
      if (conn.saveData) return true;
      const et = String(conn.effectiveType || '').toLowerCase();
      if (et === 'slow-2g' || et === '2g') return true;
      // Avoid false positives on 5GHz mobile WebViews where downlink often reports stale <3.5 values.
      const dl = Number(conn.downlink);
      if (Number.isFinite(dl) && dl > 0 && dl < 1.0) return true;
    } catch (e) {}
    return false;
  }
  function resetNetQForTrack(trackId) {
    NET_Q.locked720For = '';
    NET_Q.manualOverrideFor = '';
    NET_Q.bufEvents = [];
    NET_Q.bufStartAt = 0;
    NET_Q.lastBufCheckAt = 0;
    NET_Q.qRepairCount = 0;
    NET_Q.lastQRepairAt = 0;
    S.actualH = 0;
    if (trackId && NET_Q.lastPrefetchKey && !NET_Q.lastPrefetchKey.startsWith(String(trackId) + '->')) {
      NET_Q.lastPrefetchKey = '';
    }
  }
  function repairLowQualityIfNeeded(actualCode) {
    if (!S.useYt || !YT_CTL.ready || !YT_CTL.player || !S.cur || S.mode !== 'video') return false;
    const curH = YT_Q_HEIGHT[String(actualCode || '')] || 0;
    const want = (NET_Q.locked720For === S.cur.id) ? NET_Q.FALLBACK_Q : activeQualityPref();
    const wantH = Number(cleanQualityVal(want, !isCurrentLiveVideo())) || 1080;
    if (wantH < 720 || !curH || curH >= Math.min(wantH, 720)) return false;
    if (NET_Q.qRepairCount >= 4) return false;
    const now = Date.now();
    if (now - NET_Q.lastQRepairAt < 1600) return false;
    let levels = [];
    try {
      levels = typeof YT_CTL.player.getAvailableQualityLevels === 'function' ? YT_CTL.player.getAvailableQualityLevels() : [];
    } catch (e) {}
    const hasHigher = Array.isArray(levels) && levels.some((lv) => (YT_Q_HEIGHT[lv] || 0) > curH);
    if (Array.isArray(levels) && levels.length > 0 && !hasHigher) return false;
    NET_Q.qRepairCount += 1;
    NET_Q.lastQRepairAt = now;
    ytForceQuality(want, 2, NET_Q.locked720For !== S.cur.id);
    return true;
  }
  function lockFallback720() {
    if (!S.cur || !S.cur.id) return false;
    if (S.mode !== 'video') return false;
    if (NET_Q.locked720For === S.cur.id) return false;
    if (NET_Q.manualOverrideFor === S.cur.id) return false;
    const curTarget = Number(cleanQualityVal(S.curQ || activeQualityPref(), true)) || 1080;
    if (curTarget <= 720) return false;
    NET_Q.locked720For = S.cur.id;
    NET_Q.bufEvents = [];
    NET_Q.bufStartAt = 0;
    S.curQ = NET_Q.FALLBACK_Q;
    if (S.useYt && YT_CTL.ready && YT_CTL.player) {
      YT_CTL._qAppliedFor = S.cur.id + ':' + NET_Q.FALLBACK_Q;
      ytForceQuality(NET_Q.FALLBACK_Q, 3);
      toast('Weak network · Locked at 720p');
      return true;
    }
    if (typeof changeQuality === 'function' && !S.audioOnlyStream) {
      changeQuality(NET_Q.FALLBACK_Q, currentQualityKey(), true);
      toast('Weak network · Locked at 720p');
      return true;
    }
    return true;
  }
  function recordBufferSignal(isBuffering) {
    if (!S.cur || S.mode !== 'video') return;
    if (NET_Q.locked720For === S.cur.id || NET_Q.manualOverrideFor === S.cur.id) return;
    const now = Date.now();
    if (isBuffering) {
      if (!NET_Q.bufStartAt) NET_Q.bufStartAt = now;
      NET_Q.bufEvents = NET_Q.bufEvents.filter((ts) => now - ts < 15000);
      if (!NET_Q.bufEvents.length || now - NET_Q.bufEvents[NET_Q.bufEvents.length - 1] > 1800) {
        NET_Q.bufEvents.push(now);
      }
      if (isWeakNetworkHint() || NET_Q.bufEvents.length >= 2) {
        lockFallback720();
      }
    } else {
      NET_Q.bufStartAt = 0;
    }
  }
  function ensureRolling10sBuffer() {
    if (!S.cur || S.mode !== 'video' || !S.wantPlay) return;
    const now = Date.now();
    if (now - NET_Q.lastBufCheckAt < 1200) return;
    NET_Q.lastBufCheckAt = now;
    if (NET_Q.bufStartAt && now - NET_Q.bufStartAt >= 2500) {
      lockFallback720();
      return;
    }
    if (S.useYt && YT_CTL.ready && YT_CTL.player) {
      try {
        const dur = Number(YT_CTL.duration || (YT_CTL.player.getDuration && YT_CTL.player.getDuration())) || 0;
        const frac = Number(YT_CTL.player.getVideoLoadedFraction && YT_CTL.player.getVideoLoadedFraction()) || 0;
        const ahead = dur > 0 ? (frac * dur - (YT_CTL.curTime || 0)) : 0;
        if (ahead > 0 && ahead < 2 && isWeakNetworkHint()) lockFallback720();
      } catch (e) {}
      return;
    }
    if (typeof bufferedAhead === 'function') {
      const ahead = bufferedAhead();
      try { A.preload = ahead >= NET_Q.BUFFER_AHEAD_SEC ? 'metadata' : 'auto'; } catch (e) {}
      if (ahead < 2 && !A.paused && isWeakNetworkHint()) lockFallback720();
    }
  }
  function triggerServerPrefetchNext() {
    if (!S.cur || !S.cur.id) return;
    if (typeof peekNext !== 'function') return;
    const nxt = peekNext();
    if (!nxt || (!nxt.id && !nxt.url)) return;
    const key = String(S.cur.id) + '->' + String(nxt.id || nxt.url);
    if (NET_Q.lastPrefetchKey === key) return;
    NET_Q.lastPrefetchKey = key;
    const prefH = Number(cleanQualityVal(S.ps[currentQualityKey()] || NET_Q.DEFAULT_Q, true)) || 1080;
    try {
      fetch('/api/video/prefetch-next', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentId: String(S.cur.id),
          nextId: nxt.id ? String(nxt.id) : '',
          nextUrl: nxt.url ? String(nxt.url) : '',
          height: prefH,
          duration: Number(nxt.duration) || 0,
          seconds: NET_Q.BUFFER_AHEAD_SEC,
        }),
      }).catch(() => {});
    } catch (e) {}
  }
  let ytEndSugToken = 0, ytEndSugCacheId = '', ytEndSugCacheItems = [];
  function ytCollectFallbackSug(ownerId) {
    const seen = new Set(ownerId ? [String(ownerId)] : []);
    const out = [];
    const pushIt = (it) => {
      if (!it || !it.id || out.length >= 4) return;
      const sid = String(it.id);
      if (seen.has(sid) || !/^[\w-]{11}$/.test(sid)) return;
      seen.add(sid); out.push(slim(it));
    };
    if (Array.isArray(S.queue)) {
      for (let i = Math.max(0, S.qi + 1); i < S.queue.length && out.length < 4; i++) pushIt(S.queue[i]);
      for (let i = 0; i < S.queue.length && out.length < 4; i++) pushIt(S.queue[i]);
    }
    if (Array.isArray(S.results)) {
      for (let i = 0; i < S.results.length && out.length < 4; i++) pushIt(S.results[i]);
    }
    return out;
  }
  function renderYtEndSugItems(items, ownerId) {
    const box = document.getElementById('ytEndSug');
    if (!box) return;
    const list = (Array.isArray(items) ? items : []).filter((x) => x && x.id && /^[\w-]{11}$/.test(String(x.id))).slice(0, 4);
    if (!list.length) { box.innerHTML = ''; box.dataset.esFor = ''; box.classList.remove('has-items'); return; }
    box.dataset.esFor = String(ownerId || (S.cur && S.cur.id) || '');




    let h = '<div class="yt-endsug-hd"><span>Suggested videos</span><button type="button" class="yt-endsug-re" data-es-re="1">Replay</button></div><div class="yt-endsug-grid">';
    list.forEach((it, idx) => {
      h += '<button type="button" class="yt-endsug-card" data-es-idx="' + idx + '" aria-label="Play ' + esc(it.title || 'video') + '">' +
        '<img src="' + esc(thumb(it.id)) + '" alt="" loading="eager" decoding="async">' +
        '<span class="yt-es-t">' + esc(it.title || 'Untitled') + '</span>' +
        (Number(it.duration) > 0 ? '<span class="yt-es-d">' + esc(fmt(it.duration)) + '</span>' : '') +
      '</button>';
    });
    h += '</div>';
    box.innerHTML = h;
    box.classList.add('has-items');
    const re = box.querySelector('[data-es-re]');
    if (re) re.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const host = YT_CTL.host || document.getElementById('yt-host'); if (host) host.classList.remove('yt-ended', 'yt-paused'); syncSeek(0); syncPlay(); });
    box.querySelectorAll('[data-es-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-es-idx')) || 0;
        const picked = list[idx];
        if (!picked || !picked.id) return;
        const host = YT_CTL.host || document.getElementById('yt-host');
        if (host) host.classList.remove('yt-ended', 'yt-paused');
        box.classList.remove('has-items');
        if (S.mode !== 'video') { S.mode = 'video'; LS.set('at_mode', 'video'); }
        play([picked].concat(list.filter((_, j) => j !== idx)), 0, true);
      });
    });









  }
  async function loadYtEndSug() {
    const prefetchOnly = !!(arguments.length && arguments[0]);
    const owner = S.cur;

    if (!owner || !owner.id) return;
    const ownerId = String(owner.id);
    if (ytEndSugCacheId === ownerId && ytEndSugCacheItems.length) {
      if (!prefetchOnly) renderYtEndSugItems(ytEndSugCacheItems, ownerId);
      return;
    }
    const tok = ++ytEndSugToken;
    const box = document.getElementById('ytEndSug');
    if (box && !prefetchOnly && box.dataset.esFor !== ownerId) { box.innerHTML = ''; box.classList.remove('has-items'); }
    const fallback = ytCollectFallbackSug(ownerId);
    if (!prefetchOnly && fallback.length) renderYtEndSugItems(fallback, ownerId);
    try {
      const qStr = '?limit=8&title=' + enc(owner.title || '') + '&channel=' + enc(owner.channel || '');
      const r = await fetch('/api/related/' + encodeURIComponent(ownerId) + qStr, { credentials: 'same-origin' });
      if (!r.ok || tok !== ytEndSugToken || !S.cur || String(S.cur.id) !== ownerId) return;
      const j = await r.json().catch(() => ({}));
      const arr = Array.isArray(j.items) ? j.items : (Array.isArray(j.results) ? j.results : []);
      const seen = new Set([ownerId]);
      const merged = [];
      arr.forEach((it) => {
        if (!it || !it.id || merged.length >= 4) return;
        const sid = String(it.id);
        if (seen.has(sid) || !/^[\w-]{11}$/.test(sid)) return;
        seen.add(sid); merged.push(slim(it));
      });
      if (merged.length < 4) {
        fallback.forEach((it) => {
          if (!it || !it.id || merged.length >= 4) return;
          const sid = String(it.id);
          if (seen.has(sid) || !/^[\w-]{11}$/.test(sid)) return;
          seen.add(sid); merged.push(slim(it));
        });
      }
      if (arr.length) { ytEndSugCacheId = ownerId; ytEndSugCacheItems = merged.slice(); }
      if (merged.length && (!prefetchOnly || (YT_CTL.host && YT_CTL.host.classList.contains('yt-ended')))) {
        renderYtEndSugItems(merged, ownerId);
      }
    } catch (e) {}
  }























  function ytUpdatePoster() {
    const host = YT_CTL.host || document.getElementById('yt-host');
    if (!host) return;
    const img = host.querySelector('.yt-poster');
    if (!img) return;
    const src = S.cur && S.cur.id ? thumb(S.cur.id) : '';
    if (src && img.getAttribute('src') !== src) img.src = src;
    else if (!src) img.removeAttribute('src');
  }
  function ytHideNativeChrome() {
    if (!YT_CTL.player) return;
    try { if (typeof YT_CTL.player.unloadModule === 'function') { YT_CTL.player.unloadModule('captions'); YT_CTL.player.unloadModule('cc'); } } catch (e) {}
    try { if (typeof YT_CTL.player.setOption === 'function') YT_CTL.player.setOption('captions', 'track', {}); } catch (e) {}
  }
  function ytClearBezelGuard() {
    clearTimeout(YT_CTL.bezelTimer); YT_CTL.bezelTimer = null;
    const host = YT_CTL.host || document.getElementById('yt-host');
    if (host) host.classList.remove('yt-bezel-guard');
    try { if (document.documentElement && document.documentElement.classList) document.documentElement.classList.remove('yt-bezel-guard'); } catch (e) {}
  }
  function ytArmBezelGuard(ms) {
    clearTimeout(YT_CTL.bezelTimer); YT_CTL.bezelTimer = null;
    const host = YT_CTL.host || document.getElementById('yt-host');
    if (host) host.classList.add('yt-bezel-guard');
    try { if (document.documentElement && document.documentElement.classList) document.documentElement.classList.add('yt-bezel-guard'); } catch (e) {}
    YT_CTL.bezelTimer = setTimeout(() => {
      YT_CTL.bezelTimer = null;
      const h = YT_CTL.host || document.getElementById('yt-host');
      if (h) h.classList.remove('yt-bezel-guard');
      try { if (document.documentElement && document.documentElement.classList) document.documentElement.classList.remove('yt-bezel-guard'); } catch (e) {}
    }, Math.max(800, Number(ms) || 1400));
  }
  function ytSyncVPopState(mode) {
    try {
      const vp = (typeof document !== 'undefined' && typeof document.getElementById === 'function') ? document.getElementById('vpop') : null;
      if (!vp || vp.id !== 'vpop' || !vp.classList) return;
      if (mode === 'paused') { vp.classList.remove('yt-vpop-ended'); vp.classList.add('yt-vpop-paused'); }
      else if (mode === 'ended') { vp.classList.remove('yt-vpop-paused'); vp.classList.add('yt-vpop-ended'); }
      else { vp.classList.remove('yt-vpop-paused', 'yt-vpop-ended'); }
    } catch (e) {}
  }
  function ytSetShield(mode) {
    clearTimeout(YT_CTL.shieldTimer); YT_CTL.shieldTimer = null;
    const host = YT_CTL.host || document.getElementById('yt-host');
    if (!host) return;
    if (mode === 'playing') {
      ytSyncVPopState('playing');
      ytArmBezelGuard(1400);
      YT_CTL.shieldTimer = setTimeout(() => {
        YT_CTL.shieldTimer = null;
        if (S.useYt && YT_CTL.state === 1) host.classList.remove('yt-loading', 'yt-paused', 'yt-ended');
      }, 600);
      return;
    }
    if (mode === 'ended') {
      ytSyncVPopState('ended');
      ytClearBezelGuard();
      host.classList.remove('yt-loading', 'yt-paused', 'ctl');
      host.classList.add('yt-ended');
      clearTimeout(hideT);
      try { loadYtEndSug(); } catch (e) {}
      return;
    }
    if (mode === 'paused') {
      ytSyncVPopState('paused');
      ytClearBezelGuard();
      host.classList.remove('yt-loading', 'yt-ended', 'ctl');
      host.classList.add('yt-paused');
      clearTimeout(hideT);
      return;
    }
    ytSyncVPopState('loading');
    ytArmBezelGuard(1600);
    host.classList.remove('yt-paused', 'yt-ended');
    host.classList.add('yt-loading');
    clearTimeout(hideT);
  }
  function ensureYtHost() {
    if (YT_CTL.host && document.body.contains(YT_CTL.host)) return YT_CTL.host;
    let el = document.getElementById('yt-host');
    if (!el) {
      el = document.createElement('div');
      el.id = 'yt-host';
      el.className = 'yt-host hide vd vm yt-loading';
      el.setAttribute('data-x', 'vtap');

      const crop = document.createElement('div');
      crop.className = 'yt-crop';
      const inner = document.createElement('div');
      inner.id = 'at-yt-frame';
      crop.appendChild(inner);
      el.appendChild(crop);

      const shield = document.createElement('div');
      shield.className = 'yt-shield';
      shield.setAttribute('aria-hidden', 'true');
      const poster = document.createElement('img');
      poster.className = 'yt-poster';
      poster.alt = '';
      shield.appendChild(poster);
      el.appendChild(shield);

      const endSug = document.createElement('div');
      endSug.className = 'yt-endsug';
      endSug.id = 'ytEndSug';
      ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend'].forEach((ev) => endSug.addEventListener(ev, (e) => { e.stopPropagation(); }));
      el.appendChild(endSug);

      const h2x = document.createElement('div');
      h2x.className = 'h2x hide';
      h2x.innerHTML = '2x ' + ic('next', 16);
      el.appendChild(h2x);

      const hud = document.createElement('div');
      hud.className = 'hud';
      el.appendChild(hud);

      const vctl = document.createElement('div');
      vctl.className = 'vctl';
      vctl.innerHTML =
        '<div class="trr">' +
          '<button class="ib wh vonly" data-x="popup" aria-label="Popup player">' + ic('pip', 22) + '</button>' +
          '<button class="ib wh vonly" data-x="lock" aria-label="Lock controls">' + ic('lock', 22) + '</button>' +
          '<button class="ib wh" data-x="vset" aria-label="Player settings">' + ic('gear', 22) + '</button>' +
        '</div>' +
        '<button class="ib wh lkb" data-x="unlock" aria-label="Unlock controls">' + ic('unlock', 30) + '</button>' +
        '<div class="cc">' +
          '<button class="ib wh" data-x="prev" aria-label="Previous">' + ic('prev', 30) + '</button>' +
          '<button class="ib wh bigw pp" data-pp="big" data-x="toggle" aria-label="Play or pause"><span class="ppi"></span><i class="spin"></i></button>' +
          '<button class="ib wh" data-x="next" aria-label="Next">' + ic('next', 30) + '</button>' +
        '</div>' +
        '<div class="tm" data-x="tmtoggle"><span class="tcur">0:00</span> / <span class="tdur">0:00</span></div>' +
        '<div class="br">' +
          '<button class="spchip qchip" data-x="qsheet" aria-label="Video quality">720p</button>' +
          '<button class="spchip spchip-cur" data-x="speedsheet" aria-label="Playback speed">1x</button>' +
          '<button class="ib wh fsb" data-x="fs" aria-label="Fullscreen">' + ic('fs', 22) + '</button>' +
        '</div>';
      el.appendChild(vctl);

      const seek = document.createElement('input');
      seek.className = 'seekr yseek';
      seek.type = 'range';
      seek.min = '0';
      seek.max = '0';
      seek.step = '0.1';
      seek.value = '0';
      seek.setAttribute('aria-label', 'Seek');
      seek.addEventListener('input', () => {
        seek._drag = true;
        const d = Number(seek.max) || 1, pc = seek.value / d * 100;
        $$('.seekr').forEach((o) => { if (o !== seek) o.value = seek.value; o.style.setProperty('--p', pc + '%'); });
        $$('.tcur').forEach((a) => { a.textContent = fmt(seek.value); });
      });
      seek.addEventListener('change', () => {
        syncSeek(Number(seek.value));
        seek._drag = false;
      });
      el.appendChild(seek);

      el.addEventListener('click', (e) => {
        if (el.classList.contains('docked')) {
          e.stopPropagation();
          openFull();
        }
      });

      bindVd(el);
      document.body.appendChild(el);
    }
    YT_CTL.host = el;
    return el;
  }
  function loadYtApi() {
    if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
    if (YT_CTL.apiPromise) return YT_CTL.apiPromise;
    YT_CTL.apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === 'function') { try { prev(); } catch (e) {} }
        resolve(window.YT);
      };
      const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
      if (!existing) {
        const s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.async = true;
        s.onerror = () => { YT_CTL.apiPromise = null; reject(new Error('YouTube player script failed to load')); };
        document.head.appendChild(s);
      }
      setTimeout(() => { if (!window.YT || !window.YT.Player) { YT_CTL.apiPromise = null; reject(new Error('YouTube player timed out')); } }, 15000);
    });
    return YT_CTL.apiPromise;
  }
  function isChatOrModalOpen() {
    try {
      if (OV || GV || MV) return true;
      const h = document.documentElement;
      if (h && h.classList && h.classList.contains('cov-open')) return true;
    } catch (e) {}
    return false;
  }
  function syncYtBox() {
    const host = YT_CTL.host || document.getElementById('yt-host');
    if (!host) return;
    ytUpdatePoster();
    if (!S.useYt || !S.cur) {
      host.classList.add('hide');
      host.classList.remove('docked', 'in-amode', 'in-vpop', 'in-vmode', 'yt-bg-audio');
      return;
    }
    const osPip = !isChatOrModalOpen() && document.documentElement.classList.contains('pip-only-video') && (document.hidden || isOsPipWindow());
    if (osPip && S.mode === 'video') {
      host.classList.remove('hide', 'in-amode', 'in-vpop', 'docked', 'yt-bg-audio');
      host.style.left = ''; host.style.top = ''; host.style.width = ''; host.style.height = '';
      return;
    }
    if (S.inVPop && S.mode === 'video' && !isChatOrModalOpen()) {
      const vp = document.getElementById('vpop');
      const vps = vp ? vp.querySelector('.vp-stage') : null;
      if (vp && vp.classList.contains('on') && vps) {
        const vr = vps.getBoundingClientRect();
        if (vr.width >= 40 && vr.height >= 24) {
          host.classList.remove('hide', 'docked', 'in-amode', 'in-vmode', 'yt-bg-audio');
          host.classList.add('in-vpop');
          host.style.left = Math.round(vr.left) + 'px';
          host.style.top = Math.round(vr.top) + 'px';
          host.style.width = Math.round(vr.width) + 'px';
          host.style.height = Math.round(vr.height) + 'px';
          return;
        }
      }
    }
    const bgAudioKeepalive = !!(S.awayAudio && S.awayPrevUseYt && S.wantPlay && !(AU && AU.getAttribute('src') && !AU.paused));
    if (bgAudioKeepalive || (S.mode === 'audio' && S.wantPlay && !S.audioOnlyStream && (!AU || !AU.getAttribute('src')))) {
      host.classList.remove('hide', 'docked', 'in-amode', 'in-vpop', 'in-vmode');
      host.classList.add('yt-bg-audio');
      host.style.left = ''; host.style.top = ''; host.style.width = ''; host.style.height = '';
      return;
    }
    // Never show any floating video popup automatically while staying inside the website.
    if (isChatOrModalOpen() || !FP || S.mode !== 'video') {
      host.classList.remove('docked', 'in-vpop', 'in-amode', 'in-vmode', 'yt-bg-audio');
      host.classList.add('hide');
      host.style.left = ''; host.style.top = ''; host.style.width = ''; host.style.height = '';
      return;
    }
    const target = FP.el.querySelector('.vd');
    if (target) {
      target.classList.add('yt-live');
      const r = target.getBoundingClientRect();
      if (r.width >= 20 && r.height >= 20) {
        host.classList.remove('hide', 'docked', 'in-amode', 'in-vpop', 'yt-bg-audio');
        host.classList.add('in-vmode');
        host.style.left = Math.round(r.left) + 'px';
        host.style.top = Math.round(r.top) + 'px';
        host.style.width = Math.round(r.width) + 'px';
        host.style.height = Math.round(r.height) + 'px';
        return;
      }
    }
    host.classList.remove('docked', 'in-amode', 'in-vpop', 'in-vmode', 'yt-bg-audio');
    host.classList.add('hide');
    host.style.left = ''; host.style.top = ''; host.style.width = ''; host.style.height = '';
  }
  function ytApplyAudio() {
    if (!YT_CTL.ready || !YT_CTL.player) return;
    const v = Math.max(0, Math.min(100, Math.round((Number(S.vol) || 0) * 100)));
    try {
      YT_CTL.player.setVolume(v);
      if (S.muted || v === 0) YT_CTL.player.mute();
      else YT_CTL.player.unMute();
    } catch (e) {}
  }
  function ytStartPoll() {
    if (YT_CTL.timer) return;
    YT_CTL.timer = setInterval(() => {
      if (!S.useYt || !YT_CTL.ready || !YT_CTL.player) { clearInterval(YT_CTL.timer); YT_CTL.timer = null; return; }
      try {
        const ct = Number(YT_CTL.player.getCurrentTime && YT_CTL.player.getCurrentTime()) || 0;
        const d = Number(YT_CTL.player.getDuration && YT_CTL.player.getDuration()) || 0;
        YT_CTL.curTime = ct;
        if (d > 0) YT_CTL.duration = d;
        if (S.ab.a != null && S.ab.b != null && ct >= S.ab.b) syncSeek(S.ab.a);
        if (!document.hidden && YT_CTL.state === 1) {
          schedSyncYtBox();
          updProgress();
        }
        const now = Date.now();
        if (YT_CTL.state === 1 && !S.wantPlay && !(S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU.paused && !AU._pendingHandoff)) { try { YT_CTL.player.pauseVideo(); } catch (e) {} }
        if (YT_CTL.state === 1) {
          ensureRolling10sBuffer();
          const curCode = typeof YT_CTL.player.getPlaybackQuality === 'function' ? YT_CTL.player.getPlaybackQuality() : '';
          if (curCode) repairLowQualityIfNeeded(curCode);
          if (d > 12 && ct >= d - 0.6) ytHideNativeChrome();
        } else if (S.wantPlay && (YT_CTL.state === -1 || YT_CTL.state === 5) && YT_CTL.bootAt && now - YT_CTL.bootAt > 3200 && !(S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU.paused)) {
          S.wantPlay = false;
          document.body.classList.remove('playing', 'buffering');
          ytSetShield('paused');
          updPlayState();
        } else if (YT_CTL.state === 3 && NET_Q.bufStartAt && now - NET_Q.bufStartAt >= 2500) {
          lockFallback720();
        }
        if (now - YT_CTL.lastPos > 1000) { YT_CTL.lastPos = now; setPos(); }
        if (now - YT_CTL.lastSave > 5000) {
          YT_CTL.lastSave = now;
          savePos();
          if (S.cur) LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: Math.floor(ct) });
        }
      } catch (e) {}
    }, 350);
  }
  function ytStopPoll() {
    if (YT_CTL.timer) { clearInterval(YT_CTL.timer); YT_CTL.timer = null; }
  }
  function ytCurTime() {
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !isNaN(AU.currentTime) && AU.currentTime > 0) return AU.currentTime || 0;
    if (S.useYt) return YT_CTL.curTime || 0;
    return A.currentTime || 0;
  }
  function isMediaPaused() {
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU._pendingHandoff) return !S.wantPlay || AU.paused;
    if (S.useYt) {
      if (!S.wantPlay) return true;
      if (YT_CTL.state === 1 || YT_CTL.state === 3) return false;
      if (S.wantPlay && (YT_CTL.state === -1 || YT_CTL.state === 5) && (!YT_CTL.bootAt || (Date.now() - YT_CTL.bootAt) < 3200)) return false;
      return true;
    }
    if (!S.wantPlay && A.paused) return true;
    if (S.wantPlay && (S.syncHold || S.buf.v || S.buf.a || S.syncStarting || document.body.classList.contains('buffering'))) return false;
    return A.paused;
  }
  async function ytLoadVideo(id, startSeconds, qOverride, token) {
    YT_CTL._qAppliedFor = '';
    YT_CTL.bootAt = Date.now();
    YT_CTL.playedId = '';
    YT_CTL.autoplayRetriedFor = '';
    YT_CTL.loadId = id;
    const prevHost = ensureYtHost();
    if (prevHost) prevHost.classList.remove('ctl');
    ytUpdatePoster();
    ytSetShield('loading');
    syncYtBox();
    const qRaw = cleanQualityVal(qOverride != null ? qOverride : activeQualityPref(), !isCurrentLiveVideo());
    const req = { id, startSeconds: Math.max(0, Number(startSeconds) || 0), qRaw, quality: ytQualityName(qRaw), token };
    YT_CTL.pending = req;
    const applyPending = () => {
      const p = YT_CTL.pending;
      if (!p || p.token !== startToken || !YT_CTL.player) return;
      YT_CTL.pending = null;
      YT_CTL.curTime = p.startSeconds || 0;
      YT_CTL.duration = 0;
      YT_CTL.bootAt = Date.now();
      ytUpdatePoster();
      ytSetShield('loading');
      ytApplyAudio();
      try { YT_CTL.player.setPlaybackRate(S.ps.speed || 1); } catch (e) {}
      try {
        YT_CTL.player.loadVideoById({
          videoId: p.id,
          startSeconds: p.startSeconds || 0,
          suggestedQuality: p.quality || 'hd1080',
        });
        if (typeof YT_CTL.player.playVideo === 'function') YT_CTL.player.playVideo();
      } catch (e) {}
      ytHideNativeChrome();
      ytForceQuality(p.qRaw, 3);
      syncYtBox();
      ytStartPoll();
    };
    const mountPlayer = (YTAPI) => {
      if (token !== startToken || !S.useYt || !YTAPI || typeof YTAPI.Player !== 'function') return;
      if (YT_CTL.player && YT_CTL.ready) { applyPending(); return; }
      if (YT_CTL.player) return;
      YT_CTL.player = new YTAPI.Player('at-yt-frame', {
        width: '100%',
        height: '100%',
        videoId: id,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          controls: 0,
          enablejsapi: 1,
          rel: 0,
          modestbranding: 1,
          disablekb: 1,
          fs: 0,
          cc_load_policy: 0,
          iv_load_policy: 3,
          autohide: 1,
          showinfo: 0,
          start: Math.floor(req.startSeconds || 0),
          origin: location.origin,
        },
        events: {
          onReady: () => {
            YT_CTL.ready = true;
            if (!S.useYt || !S.cur) {
              YT_CTL.pending = null;
              YT_CTL.state = -1;
              try { YT_CTL.player.stopVideo(); } catch (e) {}
              try { YT_CTL.player.mute(); } catch (e) {}
              ytStopPoll();
              return;
            }
            silenceCompetingMedia(true);
            ytApplyAudio();
            ytHideNativeChrome();
            if (YT_CTL.pending && YT_CTL.pending.token === startToken) {
              if (YT_CTL.pending.id !== id || YT_CTL.pending.startSeconds > 0) applyPending();
              else {
                const qUse = YT_CTL.pending.qRaw;
                YT_CTL.pending = null;
                YT_CTL.bootAt = Date.now();
                try { YT_CTL.player.setPlaybackRate(S.ps.speed || 1); } catch (e) {}
                try { YT_CTL.player.playVideo(); } catch (e) {}
                ytHideNativeChrome();
                ytForceQuality(qUse, 3);
                syncYtBox();
                ytStartPoll();
              }
            } else {
              YT_CTL.pending = null;
              try { YT_CTL.player.stopVideo(); YT_CTL.player.mute(); } catch (e) {}
              ytStopPoll();
            }
          },
          onPlaybackQualityChange: (ev) => {
            if (!S.useYt) return;
            const qCode = String((ev && ev.data) || '');
            try {
              const levels = typeof YT_CTL.player.getAvailableQualityLevels === 'function' ? YT_CTL.player.getAvailableQualityLevels() : [];
              if (levels && levels.length) ytSyncFormats(levels);
            } catch (e) {}
            const h = YT_Q_HEIGHT[qCode] || 0;
            if (S.cur && NET_Q.locked720For === S.cur.id && qCode && qCode !== 'hd720') {
              ytForceQuality(NET_Q.FALLBACK_Q, 1);
              return;
            }
            if (qCode && repairLowQualityIfNeeded(qCode)) return;
            if (h > 0) { S.actualH = h; updFull(); }
          },
          onStateChange: (ev) => {
            if (!S.useYt || !S.cur) {
              YT_CTL.state = -1;
              if (YT_CTL.player) { try { YT_CTL.player.stopVideo(); YT_CTL.player.mute(); } catch (e) {} }
              ytStopPoll();
              return;
            }
            const st = Number(ev && ev.data);
            YT_CTL.state = st;
            if (st === 1) {
              YT_CTL.playedId = S.cur ? String(S.cur.id || '1') : '1';
              if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU.paused && !AU._pendingHandoff) {
                try { YT_CTL.player.pauseVideo(); } catch (e) {}
                return;
              }
              if (!S.wantPlay) {
                try { YT_CTL.player.pauseVideo(); } catch (e) {}
                return;
              }
              if (typeof AF === 'object' && AF) {
                const curFocus = AF.getState();
                if ((curFocus && curFocus.owner !== 'main-player') || !S.wantPlay) {
                  try { YT_CTL.player.pauseVideo(); } catch (e) {}
                  return;
                }
                AF.markPlaying('main-player', null, { kind: S.mode === 'video' ? 'video' : 'audio' });
              }
              S.wantPlay = true;
              silenceCompetingMedia(true);
              document.body.classList.add('playing');
              document.body.classList.remove('buffering');
              recordBufferSignal(false);
              try { YT_CTL.duration = Number(YT_CTL.player.getDuration()) || YT_CTL.duration; } catch (e) {}
              ytHideNativeChrome();
              {
                const prefQ = (S.cur && NET_Q.locked720For === S.cur.id) ? NET_Q.FALLBACK_Q : activeQualityPref();
                S.curQ = prefQ;
                const qKey = (S.cur ? S.cur.id : '') + ':' + prefQ;
                if (YT_CTL._qAppliedFor !== qKey) {
                  YT_CTL._qAppliedFor = qKey;
                  ytForceQuality(prefQ, 2);
                }
              }
              ytSetShield('playing');
              try { loadYtEndSug(true); } catch (e) {}
              try { setMeta(); setPos(); } catch (e) {}
              triggerServerPrefetchNext();
              armHide(); acquireWL(); notifySingleSession(); syncYtBox(); ytStartPoll(); updPlayState(); updProgress();
            } else if (st === 3) {
              document.body.classList.remove('playing');
              document.body.classList.add('buffering');
              recordBufferSignal(true);
              ytHideNativeChrome();
              ytSetShield('loading');
              updPlayState();
            } else if (st === 5 || (st === -1 && S.wantPlay)) {
              const bootAge = YT_CTL.bootAt ? (Date.now() - YT_CTL.bootAt) : 0;
              if (S.wantPlay && bootAge < 2800) {
                document.body.classList.remove('playing');
                document.body.classList.add('buffering');
                ytHideNativeChrome();
                ytSetShield('loading');
                if (st === 5 && YT_CTL.ready && YT_CTL.player) {
                  try { YT_CTL.player.playVideo(); } catch (e) {}
                }
                updPlayState();
              } else {
                S.wantPlay = false;
                document.body.classList.remove('playing', 'buffering');
                ytHideNativeChrome();
                ytSetShield('paused');
                updPlayState();
              }
            } else if (st === 2 || st === -1) {
              const bootAge = YT_CTL.bootAt ? (Date.now() - YT_CTL.bootAt) : 0;
              if (S._ytHandedOffPause || (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && (!AU.paused || AU._pendingHandoff))) {
                S._ytHandedOffPause = false;
                return;
              }
              const curId = S.cur ? String(S.cur.id || '1') : '1';
              if (st === 2 && S.wantPlay && YT_CTL.bootAt && bootAge < 1600 && YT_CTL.playedId !== curId && YT_CTL.autoplayRetriedFor !== curId) {
                YT_CTL.autoplayRetriedFor = curId;
                try { ytApplyAudio(); YT_CTL.player.playVideo(); } catch (e) {}
                updPlayState();
                return;
              }
              if (st === 2 && typeof document !== 'undefined' && document.hidden && S.awayAudio && S.awayPrevUseYt && S.wantPlay && (!S._lastPauseAt || (Date.now() - S._lastPauseAt) > 800) && S._bgAutoResumeFor !== curId && (Date.now() - (S._awayEnterAt || 0) < 2500)) {
                S._bgAutoResumeFor = curId;
                try { ytApplyAudio(); YT_CTL.player.playVideo(); } catch (e) {}
                return;
              }
              S.wantPlay = false;
              document.body.classList.remove('playing', 'buffering');
              ytHideNativeChrome();
              ytSetShield('paused');
              if (st === 2) {
                releaseWL();
                if (typeof AF === 'object' && AF) AF.markPaused('main-player', null, { external: true });
                notifySingleSessionPause();
              }
              updPlayState();
            } else if (st === 0) {
            document.body.classList.remove('playing', 'buffering');
            ytSetShield('ended');
            if (S.cur && POS[S.cur.id] != null) { delete POS[S.cur.id]; persistPos(); }
            if (S.sleepEnd) { S.sleepEnd = false; S.wantPlay = false; if (S.tab === 'me') renderMe(); updPlayState(); return; }
            if (S.repeat === 2) { syncSeek(0); syncPlay(); return; }
            if (!S.auto) { S.wantPlay = false; if (typeof AF === 'object' && AF) AF.release('main-player', null, { clearMeta: false, reason: 'ended', cleanup: false }); updPlayState(); return; }
            next(true);
          }
        },
        onError: (ev) => {
          if (!S.useYt) return;
          const code = Number(ev && ev.data) || 0;
          document.body.classList.remove('buffering');
          ytSetShield('ended');
          S.wantPlay = false; updPlayState();
          if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: !(S.queue.length > 1 && S.auto), reason: 'yt-error-' + code });
          if (code === 101 || code === 150) toast('This video cannot be embedded by its owner');
          else toast('Could not play this video (' + code + ')');
          if (S.queue.length > 1 && S.auto) {
            const tok = startToken;
            clearTimeout(S.skipT);
            S.skipT = setTimeout(() => { S.skipT = null; if (tok === startToken && S.auto) next(true); }, 2000);
          }
        },
        },
      });
    };
    if (window.YT && typeof window.YT.Player === 'function') {
      mountPlayer(window.YT);
      return;
    }
    let YTAPI;
    try { YTAPI = await loadYtApi(); } catch (e) {
      if (token === startToken) {
        S.wantPlay = false;
        document.body.classList.remove('buffering');
        if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: true, reason: 'yt-api-error' });
        updPlayState();
        toast('Could not load YouTube player');
      }
      return;
    }
    mountPlayer(YTAPI);
  }
  let _ytBoxRaf = 0;
  function schedSyncYtBox() {
    if (!S.useYt || _ytBoxRaf) return;
    _ytBoxRaf = requestAnimationFrame(() => {
      _ytBoxRaf = 0;
      if (S.useYt) syncYtBox();
    });
  }
  window.addEventListener('resize', schedSyncYtBox, { passive: true });
  window.addEventListener('scroll', schedSyncYtBox, { passive: true, capture: true });
  function bufferedAhead() {
    try {
      const ct = A.currentTime || 0, b = A.buffered;
      if (!b || !b.length) return 0;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= ct + 0.5 && b.end(i) >= ct) return Math.max(0, b.end(i) - ct);
      }
      return 0;
    } catch (e) { return 0; }
  }

  // High-speed local IndexedDB cache:
  //   - 'tracks': manual offline saves + 24h auto-renewing Favorites/Playlists (up to 1000+ videos)
  //   - 'next10': ephemeral related-next-10 audio blobs (purged whenever user switches videos)
  const LIB_TTL_MS = 24 * 60 * 60 * 1000;
  const LIB_MAX_IDS = 1000;
  const OFF = { db: null, busy: new Set(), urls: new Set(), currentUrl: null, items: [], loaded: false, libTimer: null, libAC: null, libRunning: false, libPending: false };
  const NEXT10 = { ac: null, token: 0, ownerId: null, timer: null };

  function offlineDB() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('Offline storage is unavailable'));
    if (OFF.db) return Promise.resolve(OFF.db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('audiotube_offline_v2', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('tracks')) db.createObjectStore('tracks', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('next10')) db.createObjectStore('next10', { keyPath: 'id' });
      };
      req.onsuccess = () => { OFF.db = req.result; resolve(OFF.db); };
      req.onerror = () => reject(req.error || new Error('Could not open offline storage'));
    });
  }
  async function idbGetFrom(storeName, id) {
    const db = await offlineDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const q = tx.objectStore(storeName).get(String(id));
      q.onsuccess = () => resolve(q.result || null);
      q.onerror = () => reject(q.error);
    });
  }
  async function offlineGet(id) {
    const sid = String(id);
    const main = await idbGetFrom('tracks', sid);
    if (main && main.blob) {
      if (main.source === 'lib24h' && navigator.onLine && (Number(main.expiresAt) || 0) <= Date.now()) {
        scheduleSyncLibraryCache();
      }
      return main;
    }
    const nxt = await idbGetFrom('next10', sid).catch(() => null);
    if (nxt && nxt.blob) return nxt;
    return null;
  }
  async function offlinePut(track, blob, source, storeName, ownerId, meta) {
    if (!blob || !blob.size) throw new Error('Empty media response');
    const st = storeName === 'next10' ? 'next10' : 'tracks';
    const now = Date.now();
    const isVid = (meta && meta.kind === 'video') || /^video\//i.test(blob.type || '');
    const kind = isVid ? 'video' : 'audio';
    const quality = (meta && Number(meta.quality)) ? Number(meta.quality) : 0;
    const db = await offlineDB();
    const rec = {
      id: String(track.id),
      title: track.title || '',
      channel: track.channel || '',
      duration: track.duration || 0,
      kind,
      quality,
      blob,
      size: blob.size,
      savedAt: now,
      expiresAt: source === 'manual' ? 0 : (now + LIB_TTL_MS),
      source: source || 'manual',
      ownerId: ownerId ? String(ownerId) : '',
      type: blob.type || (isVid ? 'video/mp4' : 'audio/mpeg'),
    };
    return new Promise((resolve, reject) => {
      const tx = db.transaction(st, 'readwrite');
      tx.objectStore(st).put(rec);
      tx.oncomplete = () => { if (st === 'tracks') OFF.loaded = false; resolve(rec); };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Offline save failed'));
    });
  }
  async function offlineList() {
    const db = await offlineDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const q = tx.objectStore('tracks').getAll();
      q.onsuccess = () => {
        const rows = (q.result || []).filter((r) => r && r.id && r.blob).map((r) => ({
          id: String(r.id),
          title: r.title || r.id,
          channel: r.channel || '',
          duration: Number(r.duration) || 0,
          kind: (r.kind === 'video' || /^video\//i.test(r.type || '')) ? 'video' : 'audio',
          quality: Number(r.quality) || 0,
          size: Number(r.size) || (r.blob ? r.blob.size : 0),
          savedAt: Number(r.savedAt) || 0,
          source: r.source || 'manual',
          type: r.type || '',
          _offline: true,
        })).sort((a, b) => b.savedAt - a.savedAt);
        OFF.items = rows;
        OFF.loaded = true;
        resolve(rows);
      };
      q.onerror = () => reject(q.error);
    });
  }
  async function offlineDelete(id) {
    const sid = String(id);
    const db = await offlineDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['tracks', 'next10'], 'readwrite');
      tx.objectStore('tracks').delete(sid);
      tx.objectStore('next10').delete(sid);
      tx.oncomplete = () => {
        OFF.items = OFF.items.filter((x) => x.id !== sid);
        resolve(true);
      };
      tx.onerror = () => reject(tx.error);
    });
  }
  async function offlineHas(id) { try { return !!(await idbGetFrom('tracks', id)); } catch (e) { return false; } }
  async function offlineHasFreshTrack(id) {
    try {
      const rec = await idbGetFrom('tracks', id);
      if (!rec || !rec.blob) return false;
      if (rec.source === 'manual') return true;
      return (Number(rec.expiresAt) || 0) > Date.now();
    } catch (e) { return false; }
  }
  async function offlineSave(track, quiet, opts) {
    if (!track || !track.id || OFF.busy.has(String(track.id))) return false;
    const o = opts || {};
    const wantVideo = o.kind === 'video';
    const wantH = [360, 480, 720, 1080].includes(Number(o.height)) ? Number(o.height) : 720;
    const id = String(track.id); OFF.busy.add(id);
    try {
      if (!o.force) {
        const curRec = await idbGetFrom('tracks', id).catch(() => null);
        if (curRec && curRec.blob && curRec.source === 'manual') {
          const curIsVid = curRec.kind === 'video' || /^video\//i.test(curRec.type || '');
          if (!wantVideo || curIsVid) {
            if (!quiet) toast('Already saved offline');
            return true;
          }
        }
      }
      if (!quiet) toast(wantVideo ? ('Saving video offline (' + wantH + 'p)…') : 'Saving audio offline…');
      let r;
      if (wantVideo) {
        r = await fetch('/api/download/' + encodeURIComponent(id) + '?format=mp4&h=' + wantH + '&inline=1&title=' + enc(track.title || id), { credentials: 'same-origin', cache: 'no-store' });
      } else {
        r = await fetch('/api/stream/' + encodeURIComponent(id), { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok && r.status !== 401) {
          r = await fetch('/api/download/' + encodeURIComponent(id) + '?format=m4a&inline=1&title=' + enc(track.title || id), { credentials: 'same-origin', cache: 'no-store' });
        }
      }
      if (!r.ok) {
        let msg = r.status === 401 ? 'Please sign in to save offline' : (wantVideo ? 'Video download failed' : 'Audio download failed');
        try { const j = await r.json(); if (j && j.error) msg = j.error; } catch (e) {}
        throw new Error(msg);
      }
      const blob = await r.blob();
      if (!blob.size || /text\/html|application\/json/i.test(blob.type || '')) {
        throw new Error(wantVideo ? 'Server did not return a video file' : 'Server did not return an audio file');
      }
      await offlinePut(track, blob, 'manual', 'tracks', '', { kind: wantVideo ? 'video' : 'audio', quality: wantVideo ? wantH : 0 });
      await offlineList().catch(() => {});
      if (S.tab === 'lib' && S.lib === 'off') renderLib();
      if (!quiet) toast((wantVideo ? 'Saved video offline (' + wantH + 'p · ' : 'Saved audio offline (') + fmtMB(blob.size) + ')');
      return true;
    } catch (e) { if (!quiet) toast(e.message || 'Offline save failed'); return false; }
    finally { OFF.busy.delete(id); }
  }
  async function offlineEntryUrl(id) {
    const rec = await offlineGet(id); if (!rec || !rec.blob) return null;
    const url = URL.createObjectURL(rec.blob); OFF.urls.add(url);
    return { url, rec };
  }
  async function offlineObjectUrl(id) {
    const entry = await offlineEntryUrl(id);
    return entry ? entry.url : null;
  }
  function revokeOfflineUrl(url) { if (url && OFF.urls.has(url)) { URL.revokeObjectURL(url); OFF.urls.delete(url); } }

  function collectLibraryTracks() {
    const seen = new Set(), out = [];
    const add = (t) => {
      if (!t || !t.id || seen.has(String(t.id))) return;
      if (!/^[\w-]{11}$/.test(String(t.id))) return;
      seen.add(String(t.id));
      out.push(slim(t));
    };
    (S.fav || []).forEach(add);
    (S.pls || []).forEach((p) => { (p && Array.isArray(p.items) ? p.items : []).forEach(add); });
    return out.slice(0, LIB_MAX_IDS);
  }
  function scheduleSyncLibraryCache() {
    clearTimeout(OFF.libTimer);
    OFF.libTimer = setTimeout(() => { syncLibraryCache(); }, 600);
  }
  async function syncLibraryCache() {
    if (USE_YT_PLAYER || !navigator.onLine) return;
    if (OFF.libRunning) { OFF.libPending = true; return; }
    const tracks = collectLibraryTracks();
    const ids = tracks.map((t) => t.id);
    if (!ids.length) return;
    OFF.libRunning = true;
    if (OFF.libAC) { try { OFF.libAC.abort(); } catch (e) {} }
    const ac = new AbortController();
    OFF.libAC = ac;
    try {
      // Push full favorite + playlist list (up to 1000) to server for 24h shared auto-renewing disk cache.
      const favorites = (S.fav || []).map((t) => (t && t.id ? t.id : '')).filter(Boolean).slice(0, LIB_MAX_IDS);
      const playlists = (S.pls || []).map((p) => ({
        items: (p && Array.isArray(p.items) ? p.items.map((t) => (t && t.id ? t.id : '')).filter(Boolean) : []),
      }));
      fetch('/api/cache/sync-library', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, favorites, playlists }),
        signal: ac.signal,
      }).catch(() => {});

      // Low-priority client IndexedDB 24h pre-cache / renew (concurrency = 1, paused while video is buffering).
      const need = [];
      for (let i = 0; i < tracks.length; i++) {
        if (ac.signal.aborted) break;
        const t = tracks[i];
        if (!(await offlineHasFreshTrack(t.id))) need.push(t);
      }
      let idx = 0;
      const worker = async () => {
        while (!ac.signal.aborted && idx < need.length) {
          if (S.wantPlay && (document.body.classList.contains('buffering') || A.readyState < 2 || bufferedAhead() < 15)) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          const t = need[idx++];
          if (!t || !t.id || OFF.busy.has(t.id)) continue;
          OFF.busy.add(t.id);
          try {
            const r = await fetch('/api/stream/' + encodeURIComponent(t.id), { credentials: 'same-origin', signal: ac.signal });
            if (!r.ok) continue;
            const ct = r.headers.get('content-type') || '';
            if (/text\/html|application\/json/i.test(ct)) continue;
            const blob = await r.blob();
            if (blob && blob.size && !ac.signal.aborted) {
              await offlinePut(t, blob, 'lib24h', 'tracks', '');
            }
          } catch (e) {}
          finally { OFF.busy.delete(t.id); }
        }
      };
      await worker();
    } catch (e) {}
    finally {
      OFF.libRunning = false;
      if (OFF.libAC === ac) OFF.libAC = null;
      if (OFF.libPending) { OFF.libPending = false; scheduleSyncLibraryCache(); }
    }
  }

  async function cleanupNext10Store(keepOwnerId) {
    try {
      const db = await offlineDB();
      await new Promise((resolve) => {
        const tx = db.transaction('next10', 'readwrite');
        const store = tx.objectStore('next10');
        const req = store.openCursor();
        req.onsuccess = () => {
          const cur = req.result;
          if (!cur) return;
          const v = cur.value || {};
          if (!keepOwnerId || (v.ownerId !== keepOwnerId && v.id !== keepOwnerId)) {
            try { cur.delete(); } catch (e) {}
          }
          cur.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch (e) {}
  }
  function cancelNext10() {
    clearTimeout(NEXT10.timer); NEXT10.timer = null;
    NEXT10.token++;
    if (NEXT10.ac) { try { NEXT10.ac.abort(); } catch (e) {} NEXT10.ac = null; }
  }
  function runNext10Cache(track) {
    if (!track || !track.id) return;
    const ownerId = String(track.id);
    if (NEXT10.ownerId === ownerId && (NEXT10.timer || NEXT10.ac)) return;
    cancelNext10();
    NEXT10.ownerId = ownerId;
    const token = NEXT10.token;
    // Immediately purge ephemeral caches from the previous video (never touches 24h Favorites/Playlists).
    cleanupNext10Store(ownerId);
    if (USE_YT_PLAYER || !navigator.onLine) return;

    const ac = new AbortController();
    NEXT10.ac = ac;
    NEXT10.timer = setTimeout(async () => {
      NEXT10.timer = null;
      if (token !== NEXT10.token || ac.signal.aborted) return;
      // Never compete with the active video while it is still loading/buffering or paused.
      if (!S.cur || S.cur.id !== ownerId || document.body.classList.contains('buffering') || A.paused || A.readyState < 2) {
        if (NEXT10.ac === ac) NEXT10.ac = null;
        return;
      }
      try {
        let related = [];
        try {
          const qStr = '?limit=10&title=' + enc(track.title || '') + '&channel=' + enc(track.channel || '');
          const r = await fetch('/api/related/' + encodeURIComponent(ownerId) + qStr, { credentials: 'same-origin', signal: ac.signal });
          if (r.ok) {
            const j = await r.json().catch(() => ({}));
            const arr = Array.isArray(j.items) ? j.items : (Array.isArray(j.results) ? j.results : []);
            if (arr.length) related = arr;
          }
        } catch (e) {}
        if (token !== NEXT10.token || ac.signal.aborted || !S.cur || S.cur.id !== ownerId) return;

        // Fill up to 10 from current queue / feed results if related returned fewer.
        const seen = new Set([ownerId]);
        const list = [];
        const addRel = (item) => {
          if (!item || !item.id || list.length >= 10) return;
          const sid = String(item.id);
          if (seen.has(sid) || !/^[\w-]{11}$/.test(sid)) return;
          seen.add(sid); list.push(slim(item));
        };
        related.forEach(addRel);
        if (list.length < 10 && Array.isArray(S.queue)) {
          for (let i = Math.max(0, S.qi + 1); i < S.queue.length && list.length < 10; i++) addRel(S.queue[i]);
        }
        if (list.length < 10 && Array.isArray(S.results)) {
          for (let i = 0; i < S.results.length && list.length < 10; i++) addRel(S.results[i]);
        }
        if (!list.length) return;

        // Ask server to abort previous next-10 job and warm upcoming tracks (single-worker on server).
        fetch('/api/cache/next10', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentId: ownerId, ids: list.map((x) => x.id), q: String(S.ps.q || '720') }),
          signal: ac.signal,
        }).catch(() => {});

        // Download related-next-10 audio sequentially (concurrency = 1) so the active stream never stalls.
        let idx = 0;
        while (token === NEXT10.token && !ac.signal.aborted && idx < list.length) {
          if (document.body.classList.contains('buffering') || A.paused || !S.cur || S.cur.id !== ownerId || bufferedAhead() < 15) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          const item = list[idx++];
          if (!item || !item.id) continue;
          try {
            if (await offlineHasFreshTrack(item.id)) continue;
            const existing = await idbGetFrom('next10', item.id).catch(() => null);
            if (existing && existing.blob && existing.ownerId === ownerId) continue;
            const resp = await fetch('/api/stream/' + encodeURIComponent(item.id), { credentials: 'same-origin', signal: ac.signal });
            if (!resp.ok) continue;
            const ct = resp.headers.get('content-type') || '';
            if (/text\/html|application\/json/i.test(ct)) continue;
            const blob = await resp.blob();
            if (blob && blob.size && token === NEXT10.token && !ac.signal.aborted) {
              await offlinePut(item, blob, 'next10', 'next10', ownerId);
            }
          } catch (e) {}
        }
      } catch (e) {}
      finally {
        if (NEXT10.ac === ac) NEXT10.ac = null;
      }
    }, 3500);
  }

  // Lightweight audio-only muted preload (prevents double audio & wasted video bandwidth).
  const NEXT_PRELOAD = { el: null, id: null, mode: null, url: null, ready: false };
  function clearNextPreload() {
    const p = NEXT_PRELOAD;
    if (p.el) { try { p.el.pause(); p.el.removeAttribute('src'); p.el.load(); } catch (e) {} }
    p.id = p.mode = p.url = null; p.ready = false;
  }
  function preloadNext() {
    if (S.mode !== 'audio') { clearNextPreload(); return; }
    const n = peekNext();
    if (!n || !n.id) { clearNextPreload(); return; }
    const url = mediaUrl(n.id);
    if (NEXT_PRELOAD.id === String(n.id) && NEXT_PRELOAD.mode === 'audio' && NEXT_PRELOAD.url === url) return;
    clearNextPreload();
    const el = document.createElement('audio');
    el.preload = 'metadata'; el.muted = true; el.volume = 0;
    NEXT_PRELOAD.el = el; NEXT_PRELOAD.id = String(n.id); NEXT_PRELOAD.mode = 'audio'; NEXT_PRELOAD.url = url;
    el.addEventListener('canplay', () => { if (NEXT_PRELOAD.el === el) NEXT_PRELOAD.ready = true; }, { once: true });
    el.src = url; try { el.load(); } catch (e) {}
  }

  async function api(p, body, opts) {
    const opt = { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: {} };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    if (opts && opts.signal) opt.signal = opts.signal;
    const r = await fetch(p, opt);
    if (r.status === 401) { location.href = '/login'; throw new Error('Login required'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }
  let toastT;
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); };
  const vib = (ms) => { if (S.ps.haptic && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } };
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  function applyPrefs() {
    const th = S.pref.theme;
    const dark = th === 'dark' || th === 'black' || (th === 'auto' && mq.matches);
    const d = document.documentElement;
    d.dataset.theme = dark ? 'dark' : 'light';
    d.dataset.black = th === 'black' ? '1' : '0';
    d.dataset.font = S.pref.font;
    d.style.setProperty('--a', S.accent);
    const c = barColor(dark);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = c;
    try { if (window.AndroidApp && window.AndroidApp.setStatusBarColor) window.AndroidApp.setStatusBarColor(c); } catch (e) {}
  }
  function barColor(dark) {
    if (OV && CT[S.ct] && CT[S.ct].bar) return CT[S.ct].bar;
    if (dark) return '#000000';
    return OV ? '#f4f8fd' : '#eaf1f8';
  }
  if (mq.addEventListener) mq.addEventListener('change', applyPrefs);

  const BK = []; let pend = 0, chatHistBackAt = 0;
  function pushLayer(fn) { const r = { fn, dead: false }; BK.push(r); history.pushState({ l: BK.length }, ''); return r; }
  function dropLayer(r) {
    if (!r || r.dead) return;
    r.dead = true;
    const i = BK.indexOf(r); if (i >= 0) BK.splice(i, 1);
    try { r.fn(); } catch (e) {}
    pend++; history.back();
  }
  const closeTop = () => {
    const topSw = document.querySelector('.sw:last-of-type');
    if (topSw && topSw._locked) return;
    dropLayer(BK[BK.length - 1]);
  };
  window.addEventListener('popstate', () => {
    if (pend > 0) { pend--; return; }
    if (chatHistBackAt && Date.now() < chatHistBackAt) { chatHistBackAt = 0; return; }
    chatHistBackAt = 0;
    if (OV && typeof closeChatProfileOverlay === 'function' && closeChatProfileOverlay(true)) {
      history.pushState({ l: BK.length }, '');
      return;
    }
    const r = BK[BK.length - 1];
    if (r && r._locked) { history.pushState({ l: BK.length }, ''); return; }
    BK.pop();
    if (r && !r.dead) { r.dead = true; try { r.fn(); } catch (e) {} }
  });
  function sheet(html, acts, opts) {
    opts = opts || {};
    const w = document.createElement('div'); w.className = 'sw';
    w.innerHTML = '<div class="sh"><i class="grab"></i>' + html + '</div>';
    w._acts = acts || {};
    w._locked = !!opts.locked;
    (document.fullscreenElement || document.body).appendChild(w);
    const rec = pushLayer(() => { w.classList.remove('on'); setTimeout(() => w.remove(), 230); });
    rec._locked = !!opts.locked;
    w._forceClose = () => { rec._locked = false; w._locked = false; dropLayer(rec); };
    w.addEventListener('click', (e) => {
      if ((e.target === w && !w._locked) || (e.target && e.target.closest && e.target.closest('[data-stclose]'))) dropLayer(rec);
    });
    requestAnimationFrame(() => w.classList.add('on'));
    return w;
  }

  const curPl = () => S.pls.find((p) => p.id === S.plOpen) || null;
  const savePls = () => { LS.set('at_pls', S.pls); try { if (window.ATOffline && window.ATOffline.savePlaylists) window.ATOffline.savePlaylists('pls', S.pls); } catch (e) {} scheduleSyncLibraryCache(); };
  const getList = (n) => (n === 'main' ? S.results : n === 'hist' ? S.hist : n === 'fav' ? S.fav : n === 'queue' ? S.queue : n === 'off' ? OFF.items : n === 'pl' ? (curPl() ? curPl().items : []) : []);
  const isFav = (id) => S.fav.some((x) => x.id === id);
  const NP = '<span class="np"><i><b></b><b></b><b></b></i>Now playing</span>';
  function cardHtml(t, list, i) {
    const cur = S.cur && S.cur.id === t.id;
    return '<div class="vc itm' + (cur ? ' cur' : '') + '" data-l="' + list + '" data-i="' + i + '"><div class="tb"><img loading="lazy" src="' + thumb(t.id) + '" alt="">' + (t.duration ? '<span class="du">' + fmt(t.duration) + '</span>' : '') + NP + '</div><div class="inf">' + chAv(t.channel, 36) + '<div class="mid"><b>' + esc(t.title) + '</b><span>' + esc(t.channel || 'YouTube') + '</span></div><button class="ib" data-x="more" data-l="' + list + '" data-i="' + i + '" aria-label="More">' + ic('more') + '</button></div></div>';
  }
  function rowHtml(t, list, i) {
    const cur = S.cur && S.cur.id === t.id;
    return '<div class="vr itm' + (cur ? ' cur' : '') + '" data-l="' + list + '" data-i="' + i + '"><div class="tb"><img loading="lazy" src="' + thumb(t.id) + '" alt="">' + (t.duration ? '<span class="du">' + fmt(t.duration) + '</span>' : '') + NP + '</div><div class="mid"><b>' + esc(t.title) + '</b><span>' + esc(t.channel || 'YouTube') + '</span></div><button class="ib" data-x="more" data-l="' + list + '" data-i="' + i + '" aria-label="More">' + ic('more', 20) + '</button></div>';
  }
  const skel = () => Array.from({ length: 4 }, () => '<div class="vc sk"><div class="tb"></div><div class="inf"><span class="ca"></span><div class="mid"><div class="l1"></div><div class="l2"></div></div></div></div>').join('');

  function meAvatar() {
    const u = BOOT.me, p = S.meP || {}, name = p.displayName || u.username, h = hue(u.username);
    const bot = String(u.username || '').toLowerCase() === 'social_chat';
    if (p.avatar) return '<span class="me-av' + (bot ? ' av-bot' : '') + '"><img src="' + esc(p.avatar) + '" alt=""></span>';
    return '<span class="me-av" style="background:linear-gradient(135deg,hsl(' + h + ',65%,50%),hsl(' + ((h + 40) % 360) + ',65%,38%))">' + esc((Array.from(name)[0] || '?').toUpperCase()) + '</span>';
  }
  function renderTop() {
    const t = $('#top');
    if (S.q && S.tab === 'home') t.innerHTML = '<button class="ib" data-x="qback" aria-label="Back">' + ic('back') + '</button><div class="qpill" data-x="opensearch">' + esc(S.q) + '</div><button class="ib" data-x="gome" aria-label="Account">' + meAvatar() + '</button>';
    else t.innerHTML = '<div class="logo">' + LOGO + '<span>' + esc(BOOT.app) + '</span></div>' +
      '<div class="mtg' + (S.feedReady ? ' in' : '') + '" data-mode="' + S.mode + '"><i class="thumb"></i><button data-x="mode" data-m="audio">Audio</button><button data-x="mode" data-m="video">Video</button></div>' +
      '<div class="tr"><button class="ib" data-x="opensearch" aria-label="Search">' + ic('search') + '</button><button class="ib" data-x="gome" aria-label="Account">' + meAvatar() + '</button></div>';
    t.className = S.q && S.tab === 'home' ? 'top' : 'top g';
  }
  function syncMode() { const m = $('.mtg'); if (m) m.dataset.mode = S.mode; }
  function renderChips() {
    const c = $('#chips');
    c.innerHTML = ['All'].concat(BOOT.chips).map((x) => '<button class="chip' + (((x === 'All' && !S.chip) || x === S.chip) && !S.q ? ' on' : '') + '" data-x="chip" data-q="' + esc(x) + '">' + esc(x) + '</button>').join('');
    c.classList.toggle('hide', S.tab !== 'home');
  }

  function renderHome() {
    const box = $('#v-home'); let h = '';
    if (!isUpdateDismissed(S.appUpdate)) {
      h += '<div class="up-bar" data-x="appupdate">' + ic('upd', 22) + '<div class="grow"><b>New update available · v' + esc(S.appUpdate.version || '') + '</b><small>Click to download APK (' + esc(fmtMB(S.appUpdate.size)) + ')</small></div><span class="up-badge">Update</span></div>';
    }
    h += '<div id="atStoriesTray">' + storiesTrayHtml() + '</div>';
    if (S.loading) h += skel();
    else if (S.err) h += '<div class="empty"><p>Could not load</p>' + esc(S.err) + '<div style="margin-top:14px"><button class="btn pri" data-x="retry">Try again</button></div></div>';
    else if (!S.results.length) {
      if (S.q) h += '<div class="empty"><p>No results for &ldquo;' + esc(S.q) + '&rdquo;</p>Try a different keyword, paste a YouTube link, or check spelling.<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn pri" data-x="retry">Try again</button><button class="btn" data-x="qback">Clear search</button></div></div>';
      else if (S.chip) h += '<div class="empty"><p>No videos in ' + esc(S.chip) + '</p>Pick another category or return to all videos.<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn pri" data-x="retry">Try again</button><button class="btn" data-x="chip" data-q="All">Show all</button></div></div>';
      else h += '<div class="empty"><p>Search or pick a topic</p>Tap Search or any category above to stream audio or 2K / 4K / 8K video with minimal data usage.</div>';
    }
    else {
      h += '<div style="height:4px"></div>' + S.results.map((t, i) => cardHtml(t, 'main', i)).join('');
      if ((S.hasMore || S.results.length >= S.lim) && S.lim < 100) h += '<button class="btn more" data-x="loadmore">Show more</button>';
    }
    box.innerHTML = h;
    stPaintTray();
    if (!S.loading && !S.feedReady) { S.feedReady = true; const m = $('.mtg'); if (m) requestAnimationFrame(() => m.classList.add('in')); }
  }
  function renderLib() {
    const box = $('#v-lib');
    const tabs = [['fav', 'Liked'], ['hist', 'History'], ['queue', 'Queue'], ['pl', 'Playlists'], ['off', 'Offline']];
    let h = '<div class="seg">' + tabs.map((x) => '<button data-x="libtab" data-t="' + x[0] + '" class="' + (S.lib === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
    if (S.lib === 'off') {
      if (!OFF.loaded) {
        box.innerHTML = h + '<div class="empty"><p>Loading offline library…</p></div>';
        offlineList().then(() => { if (S.tab === 'lib' && S.lib === 'off') renderLib(); }).catch(() => {
          box.innerHTML = h + '<div class="empty"><p>Offline storage unavailable</p>Your browser blocked IndexedDB storage.</div>';
        });
        return;
      }
      if (!OFF.items.length) {
        h += '<div class="empty"><p>No offline videos or audio</p>Tap Save offline or Download on any song/video to save it for playback without internet.</div>';
      } else {
        const totalBytes = OFF.items.reduce((s, r) => s + (Number(r.size) || 0), 0);
        h += '<div class="off-bar"><span>' + OFF.items.length + ' saved · ' + fmtMB(totalBytes) + '</span><button class="btn pri" data-x="offplayall">Play all</button></div>';
        h += OFF.items.map((t, i) => {
          const cur = S.cur && S.cur.id === t.id;
          const badge = t.kind === 'video' ? ('<span class="off-tag vid">VIDEO' + (t.quality ? ' ' + t.quality + 'p' : '') + '</span>') : '<span class="off-tag">AUDIO</span>';
          return '<div class="vr itm' + (cur ? ' cur' : '') + '" data-x="offplay" data-i="' + i + '"><div class="tb"><img loading="lazy" src="' + thumb(t.id) + '" alt="">' + (t.duration ? '<span class="du">' + fmt(t.duration) + '</span>' : '') + NP + '</div><div class="mid"><b>' + esc(t.title) + '</b><span>' + badge + esc(fmtMB(t.size)) + (t.channel ? ' · ' + esc(t.channel) : '') + '</span></div><button class="ib" data-x="offdel" data-id="' + esc(t.id) + '" aria-label="Remove offline">' + ic('trash', 19) + '</button></div>';
        }).join('');
      }
      box.innerHTML = h; return;
    }
    if (S.lib === 'pl') {
      const p = curPl();
      if (!p) {
        h += '<div style="padding:0 12px 10px"><button class="btn pri" data-x="plnew">+ New playlist</button></div>';
        if (!S.pls.length) h += '<div class="empty"><p>No playlists yet</p>Create one, then use "Add to playlist" on any song.</div>';
        else h += S.pls.map((q) => '<div class="plr" data-x="plopen" data-id="' + q.id + '"><div class="plc">' + (q.items[0] ? '<img src="' + thumb(q.items[0].id) + '" alt="">' : ic('queue', 26)) + '</div><div class="grow"><b>' + esc(q.name) + '</b><small>' + q.items.length + ' songs</small></div></div>').join('');
      } else {
        h += '<div class="plh"><button class="ib" data-x="plback" aria-label="Back">' + ic('back') + '</button><b class="grow">' + esc(p.name) + '</b><button class="ib" data-x="plren" aria-label="Rename">' + ic('edit', 20) + '</button><button class="ib" data-x="pldel" aria-label="Delete playlist">' + ic('trash', 20) + '</button></div>';
        if (!p.items.length) h += '<div class="empty"><p>Empty playlist</p>Open the menu on any song and choose "Add to playlist".</div>';
        else h += '<div style="display:flex;gap:8px;padding:0 12px 10px"><button class="btn pri" data-x="plplay">Play all</button><button class="btn" data-x="plshuf">Shuffle</button></div>' + p.items.map((t, i) => rowHtml(t, 'pl', i)).join('');
      }
      box.innerHTML = h; return;
    }
    const L = S.lib === 'fav' ? S.fav : S.lib === 'hist' ? S.hist : S.queue;
    if (!L.length) h += '<div class="empty"><p>' + (S.lib === 'fav' ? 'No liked songs yet' : S.lib === 'hist' ? 'No history yet' : 'Queue is empty') + '</p>' + (S.lib === 'fav' ? 'Tap Like on the watch screen to keep songs here.' : S.lib === 'hist' ? 'Songs you play show up here.' : 'Play a song or use "Add to queue".') + '</div>';
    else {
      h += '<div style="display:flex;gap:8px;padding:0 12px 10px"><button class="btn pri" data-x="playall">Play all</button>' + (S.lib === 'hist' ? '<button class="btn dng" data-x="clearhist">Clear history</button>' : '') + '</div>';
      h += L.map((t, i) => rowHtml(t, S.lib, i)).join('');
    }
    box.innerHTML = h;
  }
  function renderMe() {
    const box = $('#v-me'), u = BOOT.me, p = S.meP || {};
    const name = p.displayName || u.username, hu = hue(u.username);
    const avInner = p.avatar ? '<img src="' + esc(p.avatar) + '" alt="">' : esc(Array.from(name)[0] ? Array.from(name)[0].toUpperCase() : '?');
    const bg = p.avatar ? '' : 'background:linear-gradient(135deg,hsl(' + hu + ',65%,50%),hsl(' + ((hu + 40) % 360) + ',65%,38%))';
    const showUpd = !isUpdateDismissed(S.appUpdate);
    const updSub = showUpd ? 'Version ' + S.appUpdate.version + ' available — tap to download APK' : 'Check and download latest APK manually';
    const updTag = showUpd ? '<span class="up-badge">New</span>' : '';
    const googleG = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.0 24.0 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
    const balTxt = Number.isFinite(p.money) ? ('$' + Number(p.money).toLocaleString()) : '';
    const gAmt = Number(p.googleBonusAmount) || 1000;
    const bot = String(u.username || '').toLowerCase() === 'social_chat';
    let h = '<div class="mecard"><div class="avc' + (p.avatar && bot ? ' av-bot' : '') + '" style="' + bg + '">' + avInner + '</div><div class="grow"><b style="font-size:20px">' + esc(name) + '</b><small>@' + esc(u.username) + (u.role === 'admin' ? ' · Admin' : '') + (balTxt ? ' · Balance ' + esc(balTxt) : '') + '</small></div></div>';
    if (p.googleBonusEligible) {
      h += '<a class="sr" href="/api/auth/google/link" style="background:linear-gradient(135deg,rgba(66,133,244,.14),rgba(52,168,83,.1));border-radius:16px;margin:6px 0 10px"><span class="ico">' + googleG + '</span><span class="grow"><b>Sign in with Google · +$' + esc(gAmt.toLocaleString()) + ' Bonus</b><small>Verify with Google to claim your ' + esc(gAmt.toLocaleString()) + ' bonus balance</small></span></a>';
    }
    h += '<div class="sr" data-x="chat"><span class="ico">' + ic('chat', 22) + '</span><span class="grow">Profile and messages<small>Tap your photo inside Messages to edit your profile</small></span></div>';
    h += '<h4 class="hh">Stories</h4>';
    h += '<div class="sr" data-x="stcreate"><span class="ico">' + bic('story', 26) + '</span><span class="grow">Create Story<small>Photos, videos, 12 filters, music, polls &amp; drawing</small></span></div>';
    h += '<div class="sr" data-x="stcf"><span class="ico">' + bic('closeFriends', 26) + '</span><span class="grow">Close Friends<small>Choose who sees your green-ring private stories</small></span></div>';
    h += '<div class="sr" data-x="starchive"><span class="ico">' + bic('archive', 26) + '</span><span class="grow">Story Archive<small>View your past stories &amp; insights</small></span></div>';
    h += '<div class="sr" data-x="ludo"><span class="ico">' + ic('dice', 22) + '</span><span class="grow">Games<small>Ludo, Neon Strike, Sky Militia, Snake</small></span></div>';
    h += '<div class="sr" data-x="militia"><span class="ico">' + ic('target', 22) + '</span><span class="grow">Sky Militia 1v1<small>Challenge friends, 20 guns, 5 maps</small></span></div>';
    if (u.role === 'admin') h += '<a class="sr" href="/admin"><span class="ico">' + ic('gear', 22) + '</span><span class="grow">Admin Dashboard<small>Users, APK updates &amp; activity logs</small></span></a>';
    h += '<h4 class="hh">Settings &amp; Updates</h4><div class="sr" data-x="appupdate"><span class="ico">' + ic('upd', 22) + '</span><span class="grow">App Update<small>' + esc(updSub) + '</small></span>' + updTag + '</div>';
    h += '<h4 class="hh">Appearance</h4><div class="sr" style="cursor:default"><span class="grow">Theme</span><div class="seg">' + ['auto', 'light', 'dark', 'black'].map((v) => '<button data-x="theme" data-v="' + v + '" class="' + (S.pref.theme === v ? 'on' : '') + '">' + v[0].toUpperCase() + v.slice(1) + '</button>').join('') + '</div></div>';
    h += '<div class="sr" style="cursor:default"><span class="grow">Accent colour<small>Seek bar, buttons and highlights</small></span></div><div class="dots">' + ACC.map((c) => '<button class="adot' + (S.accent === c ? ' on' : '') + '" data-x="accent" data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div>';
    h += '<div class="sr" style="cursor:default"><span class="grow">Font<small>Bangla, Hindi and English supported</small></span><select data-font>' + [['inter', 'Inter + Bangla'], ['siliguri', 'Hind Siliguri'], ['bengali', 'Noto Bengali'], ['devanagari', 'Noto Devanagari'], ['system', 'System']].map((f) => '<option value="' + f[0] + '"' + (S.pref.font === f[0] ? ' selected' : '') + '>' + f[1] + '</option>').join('') + '</select></div>';
    h += '<div class="sr" style="cursor:default"><span class="grow">Chat theme<small>Colours the chat background and the status bar</small></span></div><div class="ctw">' + Object.keys(CT).map((k) => '<button class="ctb' + (S.ct === k ? ' on' : '') + '" data-x="ct" data-k="' + k + '" style="background:' + CT[k].sw + '">' + CT[k].n + '</button>').join('') + '</div>';
    h += '<label class="sr"><span class="grow">Full screen<small>Optional. Hides the status bar on your next tap</small></span><input type="checkbox" class="sw2" data-set="full"' + (S.full ? ' checked' : '') + '></label>';
    h += '<h4 class="hh">Suggestions</h4>';
    h += '<label class="sr"><span class="grow">People suggestions (Chat)<small>Show the SUGGESTED users list inside Messenger People tab</small></span><input type="checkbox" class="sw2" data-set="chatSug"' + (S.chatSug ? ' checked' : '') + '></label>';
    h += '<label class="sr"><span class="grow">Search suggestions<small>Show live suggestions while typing in search</small></span><input type="checkbox" class="sw2" data-set="sug"' + (S.sug ? ' checked' : '') + '></label>';
    h += '<label class="sr"><span class="grow">Background push alerts<small>Receive message &amp; request alerts when closed</small></span><input type="checkbox" class="sw2" data-set="pushNotif"' + (S.pushOn ? ' checked' : '') + '></label>';
    h += '<h4 class="hh">Playback</h4><div class="sr" style="cursor:default"><span class="grow">Playback mode<small>720p default with manual YouTube, Live &amp; Other controls</small></span><div class="mseg"><button data-x="mode" data-m="audio" class="' + (S.mode === 'audio' ? 'on' : '') + '">Audio</button><button data-x="mode" data-m="video" class="' + (S.mode === 'video' ? 'on' : '') + '">Video</button></div></div>' + (u.role === 'admin' ? '<div class="sr" data-x="ytlogin"><span class="ico">' + ic('play', 22) + '</span><span class="grow">Connect YouTube Account<small>Admin only · Shared for all users</small></span></div>' : '') + '<div class="sr" data-x="vset"><span class="ico">' + ic('gear', 22) + '</span><span class="grow">Player settings<small>Quality (YouTube, Live &amp; Other · 720p), speed, sound</small></span></div><label class="sr"><span class="grow">Autoplay<small>Play the next song automatically</small></span><input type="checkbox" class="sw2" data-set="auto"' + (S.auto ? ' checked' : '') + '></label>';
    h += '<div class="sr" data-x="sleep"><span class="ico">' + ic('timer', 22) + '</span><span class="grow">Sleep timer<small>' + (S.sleepAt ? 'Stops at ' + new Date(S.sleepAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : S.sleepEnd ? 'Stops after this song' : 'Off') + '</small></span></div>';
    h += '<h4 class="hh">Account</h4>';
    if (p.googleLinked) {
      h += '<div class="sr" style="cursor:default"><span class="ico">' + googleG + '</span><span class="grow">Google connected<small>' + esc(p.googleEmail || 'Verified Google account') + '</small></span></div>';
    } else {
      h += '<a class="sr" href="/api/auth/google/link"><span class="ico">' + googleG + '</span><span class="grow">' + (p.googleBonusEligible ? 'Link Google (+$' + esc(gAmt.toLocaleString()) + ' Bonus)' : 'Link Google account') + '<small>' + (p.googleBonusEligible ? 'Sign in with Google to unlock your bonus balance' : 'Use Google for fast sign-in') + '</small></span></a>';
    }
    h += '<div class="sr" data-x="pw"><span class="ico">' + ic('lock', 22) + '</span><span class="grow">Change password</span></div>';
    h += '<h4 class="hh">Legal &amp; Privacy</h4>';
    h += '<div class="sr" data-x="terms"><span class="ico">' + ic('info', 22) + '</span><span class="grow">Terms of Service<small>Rules, safety &amp; usage terms for ' + esc(BOOT.app || 'SocialTube') + '</small></span></div>';
    h += '<div class="sr" data-x="privacy"><span class="ico">' + ic('lock', 22) + '</span><span class="grow">Privacy Policy<small>How ' + esc(BOOT.app || 'SocialTube') + ' handles &amp; protects your data</small></span></div>';
    h += '<div class="sr" data-x="logout" style="color:#f44"><span class="ico">' + ic('logout', 22) + '</span><span class="grow">Sign out</span></div><div style="height:24px"></div>';
    box.innerHTML = h;
  }
  // ---------- Real-Time YouTube Shorts & Live Shorts (Vertical Streaming Feed) ----------
  const SH_CATS = [
    { id: 'all', name: 'For You', live: false },
    { id: 'live', name: 'Live', live: true },
    { id: 'trending', name: 'Trending', live: false },
    { id: 'nasheed', name: 'Nasheed', live: false },
    { id: 'bangla', name: 'Bangla', live: false },
    { id: 'music', name: 'Music', live: false },
    { id: 'sports', name: 'Sports', live: false },
    { id: 'tech', name: 'Tech', live: false },
    { id: 'funny', name: 'Funny', live: false },
    { id: 'travel', name: 'Travel', live: false },
  ];
  const SH = {
    items: [],
    seen: new Set(),
    cursor: 0,
    hasMore: true,
    loading: false,
    err: '',
    muted: false,
    activeIdx: -1,
    obs: null,
    feedEl: null,
    cat: 'all',
    query: '',
    searchOpen: false,
    sTab: 'top',
    sDraft: '',
    sLoading: false,
    sErr: '',
    sItems: [],
    sChannels: [],
    sCursor: 0,
    sHasMore: false,
    filters: { sort: 'relevance', dur: 'all', date: 'all' },
    recent: LS.get('at_sh_recent', []),
    ytPlayer: null,
    ytIdx: -1,
    ytToken: 0,
    ytTimer: null,
    ytPaused: false,
    ytSeq: 0,
    autoScroll: true,
  };
  const SH_TRENDING = ['#shorts', '#live', '#trending', '#nasheed', '#bangla', '#football', '#cricket', '#music', '#tech', '#funny'];
  const shFilterActive = () => SH.filters.sort !== 'relevance' || SH.filters.dur !== 'all' || SH.filters.date !== 'all';
  const shSaveRecent = (q) => {
    const clean = String(q || '').trim();
    if (!clean) return;
    SH.recent = [clean].concat((Array.isArray(SH.recent) ? SH.recent : []).filter((x) => x.toLowerCase() !== clean.toLowerCase())).slice(0, 10);
    LS.set('at_sh_recent', SH.recent);
  };
  const shFmtDur = (s) => { s = Math.round(Number(s) || 0); return s > 0 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : ''; };

  function shFmtNum(n) {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return n ? String(n) : '';
  }

  let _shAdvancing = false;
  function shAutoAdvance() {
    if (!SH.autoScroll || _shAdvancing || S.tab !== 'shorts') return;
    _shAdvancing = true;
    setTimeout(() => { _shAdvancing = false; }, 800);
    const nextIdx = SH.activeIdx + 1;
    const nextSlide = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="' + nextIdx + '"]');
    if (nextSlide) {
      SH.activeIdx = nextIdx;
      nextSlide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const nextIt = SH.items[nextIdx];
      if (nextIt) {
        setTimeout(() => {
          if (SH.activeIdx === nextIdx && S.tab === 'shorts') {
            if (shIsYtSlide(nextIt)) shPlayYtSlide(nextSlide, nextIt, nextIdx, { force: true });
            else {
              const v = nextSlide.querySelector('video');
              if (v) shPlayVideo(nextSlide, v, nextIt, { force: true });
            }
          }
        }, 320);
      }
    } else if (SH.hasMore && !SH.loading) {
      shLoadFeed(false).then(() => {
        const afterLoadSlide = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="' + nextIdx + '"]');
        if (afterLoadSlide) {
          SH.activeIdx = nextIdx;
          afterLoadSlide.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const nextIt = SH.items[nextIdx];
          if (nextIt) {
            setTimeout(() => {
              if (SH.activeIdx === nextIdx && S.tab === 'shorts') {
                if (shIsYtSlide(nextIt)) shPlayYtSlide(afterLoadSlide, nextIt, nextIdx, { force: true });
                else {
                  const v = afterLoadSlide.querySelector('video');
                  if (v) shPlayVideo(afterLoadSlide, v, nextIt, { force: true });
                }
              }
            }, 320);
          }
        }
      }).catch(() => {});
    }
  }

  function shStopYtTimer() {
    if (SH.ytTimer) { clearInterval(SH.ytTimer); SH.ytTimer = null; }
  }

  function shDestroyYt() {
    SH.ytSeq++;
    shStopYtTimer();
    const p = SH.ytPlayer;
    SH.ytPlayer = null;
    SH.ytIdx = -1;
    SH.ytPaused = false;
    if (p) {
      try { if (typeof p.pauseVideo === 'function') p.pauseVideo(); } catch (e) {}
      try { if (typeof p.stopVideo === 'function') p.stopVideo(); } catch (e) {}
      try { if (typeof p.destroy === 'function') p.destroy(); } catch (e) {}
    }
    $$('#v-shorts .fyp-yt-mount').forEach((m) => { m.innerHTML = ''; });
    $$('#v-shorts .fyp-slide').forEach((sl) => sl.classList.add('paused'));
  }

  function shPauseAll(keepFocus) {
    const p = SH.ytPlayer;
    if (p) {
      try { if (typeof p.pauseVideo === 'function') p.pauseVideo(); } catch (e) {}
      SH.ytPaused = true;
    }
    shStopYtTimer();
    $$('#v-shorts video, #v-shorts audio.fyp-sep-audio').forEach((v) => { try { v.pause(); } catch (e) {} });
    $$('#v-shorts .fyp-slide').forEach((sl) => sl.classList.add('paused'));
    if (!keepFocus && typeof AF === 'object' && AF) AF.release('youtube-shorts', null, { reason: 'pause-all' });
  }

  function mediaStreamUrl(it, bust, opts) {
    if (!it) return '';
    opts = opts || {};
    const isSocial = it.platform === 'facebook' || it.platform === 'instagram';
    if (isSocial) {
      if (!it.url) return '';
      let url = '/api/media/stream?url=' + enc(it.url);
      if (opts.track === 'audio') url += '&track=audio';
      if (opts.format_id) url += '&format_id=' + enc(opts.format_id);
      else if (opts.h && Number(opts.h) > 0) url += '&h=' + enc(Math.floor(Number(opts.h)));
      return url + (bust ? '&_=' + Date.now() : '');
    }
    const yid = String(it.id || '').trim();
    if (!yid) return '';
    let url = '/api/shorts/stream?id=' + enc(yid);
    if (opts.h && Number(opts.h) > 0) url += '&h=' + enc(Math.floor(Number(opts.h)));
    return url + (bust ? '&_=' + Date.now() : '');
  }
  function mediaDownloadUrl(it, type, kbps, title) {
    if (!it) return '';
    const isSocial = it.platform === 'facebook' || it.platform === 'instagram';
    if (isSocial) {
      if (!it.url) return '';
      return '/api/media/download?url=' + enc(it.url) + '&type=' + enc(type || 'mp4') + (kbps ? '&kbps=' + enc(kbps) : '') + '&title=' + enc(title || 'video');
    }
    const yid = String(it.id || '').trim();
    if (!yid) return '';
    return '/api/shorts/download?id=' + enc(yid) + '&type=' + enc(type || 'mp4') + (kbps ? '&kbps=' + enc(kbps) : '') + '&title=' + enc(title || 'short');
  }
  function mediaPlatLabel(it) {
    if (!it) return 'Shorts';
    if (it.platform === 'facebook') return 'Facebook';
    if (it.platform === 'instagram') return 'Instagram';
    if (it.isLive) return 'Live';
    return 'Shorts';
  }
  const shIsYtSlide = (it) => Boolean(USE_YT_PLAYER && it && it.platform !== 'facebook' && it.platform !== 'instagram' && /^[A-Za-z0-9_-]{11}$/.test(String(it.id || '')));

  function shPlayYtSlide(slide, it, idx, opts) {
    opts = opts || {};
    if (!slide || !it || !shIsYtSlide(it)) return;
    if (S.tab !== 'shorts' && !opts.allowOffTab) return;
    // Pause any non-YT video elements inside Shorts feed
    $$('#v-shorts video, #v-shorts audio.fyp-sep-audio').forEach((other) => { try { other.pause(); } catch (e) {} });

    // Toggle resume if same active player is already mounted
    if (SH.ytPlayer && SH.ytIdx === idx && !opts.forceRebuild) {
      const reqSame = AF.requestFocus({
        owner: 'youtube-shorts',
        sourceId: String(it.id),
        streamKey: 'ytshort:' + it.id,
        kind: 'video',
        backgroundAllowed: false,
        force: true,
        meta: { title: it.title || 'YouTube Short', artist: it.channel || it.author || 'YouTube Shorts', artwork: it.thumb || '' },
        onLoseFocus: () => shPauseAll(true),
        onPause: () => shPauseAll(true),
        onStop: () => shDestroyYt(),
        onCleanup: () => shDestroyYt(),
      });
      if (!reqSame.granted) return;
      SH.ytToken = reqSame.token;
      try {
        if (SH.muted && typeof SH.ytPlayer.mute === 'function') SH.ytPlayer.mute();
        else if (!SH.muted && typeof SH.ytPlayer.unMute === 'function') SH.ytPlayer.unMute();
        if (typeof SH.ytPlayer.playVideo === 'function') SH.ytPlayer.playVideo();
        SH.ytPaused = false;
        slide.classList.remove('paused');
        AF.markPlaying('youtube-shorts', reqSame.token, { onStalePause: () => shPauseAll(true) });
      } catch (e) {}
      return;
    }

    shDestroyYt();
    const mySeq = ++SH.ytSeq;
    const req = AF.requestFocus({
      owner: 'youtube-shorts',
      sourceId: String(it.id),
      streamKey: 'ytshort:' + it.id,
      kind: 'video',
      backgroundAllowed: false,
      force: !!opts.force || opts.force !== false,
      meta: { title: it.title || 'YouTube Short', artist: it.channel || it.author || 'YouTube Shorts', artwork: it.thumb || '' },
      onLoseFocus: () => shPauseAll(true),
      onPause: () => shPauseAll(true),
      onStop: () => shDestroyYt(),
      onCleanup: () => shDestroyYt(),
    });
    if (!req.granted) return;
    SH.ytToken = req.token;
    SH.ytIdx = idx;
    SH.ytPaused = false;

    const mount = slide.querySelector('.fyp-yt-mount');
    const errBox = slide.querySelector('.fyp-err-ol');
    const bar = slide.querySelector('.fyp-prog i');
    if (!mount) return;
    if (errBox) errBox.classList.add('hide');
    slide.classList.remove('paused');

    const slot = document.createElement('div');
    const slotId = 'sh-yt-' + mySeq;
    slot.id = slotId;
    mount.innerHTML = '';
    mount.appendChild(slot);

    const startProgPoll = () => {
      shStopYtTimer();
      if (it.isLive) { if (bar) bar.style.width = '100%'; return; }
      SH.ytTimer = setInterval(() => {
        if (mySeq !== SH.ytSeq || !SH.ytPlayer || !bar) return;
        try {
          const ct = Number(SH.ytPlayer.getCurrentTime()) || 0;
          const dur = Number(SH.ytPlayer.getDuration()) || 0;
          if (dur > 0 && isFinite(dur)) {
            bar.style.width = Math.min(100, (ct / dur) * 100) + '%';
            if (!it.isLive && dur > 1.5 && ct >= dur - 0.4 && SH.autoScroll) {
              shStopYtTimer();
              shAutoAdvance();
            }
          }
        } catch (e) {}
      }, 250);
    };

    const bootVars = {
      autoplay: 1,
      controls: 0,
      playsinline: 1,
      rel: 0,
      modestbranding: 1,
      iv_load_policy: 3,
      disablekb: 1,
      fs: 0,
      enablejsapi: 1,
      origin: location.origin,
      widget_referrer: location.origin,
    };

    loadYtApi().then((YT) => {
      if (mySeq !== SH.ytSeq || S.tab !== 'shorts') return;
      const p = new YT.Player(slotId, {
        videoId: it.id,
        width: '100%',
        height: '100%',
        playerVars: bootVars,
        events: {
          onReady: (ev) => {
            if (mySeq !== SH.ytSeq) { try { ev.target.destroy(); } catch (e) {} return; }
            try {
              if (SH.muted) ev.target.mute();
              else ev.target.unMute();
              ev.target.playVideo();
            } catch (e) {}
            startProgPoll();
          },
          onStateChange: (ev) => {
            if (mySeq !== SH.ytSeq) return;
            const st = ev.data;
            if (st === 1) {
              SH.ytPaused = false;
              slide.classList.remove('paused');
              if (errBox) errBox.classList.add('hide');
              const ok = AF.markPlaying('youtube-shorts', SH.ytToken, { onStalePause: () => shPauseAll(true) });
              if (!ok) { try { ev.target.pauseVideo(); } catch (e) {} slide.classList.add('paused'); }
              startProgPoll();
            } else if (st === 2) {
              SH.ytPaused = true;
              slide.classList.add('paused');
              AF.markPaused('youtube-shorts', SH.ytToken, { reason: 'user' });
            } else if (st === 0) {
              if (!it.isLive) {
                if (SH.autoScroll) {
                  shAutoAdvance();
                } else {
                  try { ev.target.seekTo(0, true); ev.target.playVideo(); } catch (e) {}
                }
              } else {
                slide.classList.add('paused');
              }
            }
          },
          onError: () => {
            if (mySeq !== SH.ytSeq) return;
            shStopYtTimer();
            slide.classList.add('paused');
            if (errBox) errBox.classList.remove('hide');
            AF.fail('youtube-shorts', SH.ytToken, { clearMeta: false });
          },
        },
      });
      SH.ytPlayer = p;
    }).catch(() => {
      if (mySeq !== SH.ytSeq) return;
      slide.classList.add('paused');
      if (errBox) errBox.classList.remove('hide');
      AF.fail('youtube-shorts', SH.ytToken, { clearMeta: false });
    });
  }

  function shPlayVideo(slide, v, it, opts) {
    opts = opts || {};
    if (!v || !it) return;
    if (S.tab !== 'shorts' && !opts.allowOffTab) return;
    shDestroyYt();
    const src = opts.src || mediaStreamUrl(it, !!opts.bust);
    const curSrc = v.getAttribute('src');
    if (opts.forceSrc || !curSrc) {
      v.src = src;
    }
    const streamKey = String(v.getAttribute('src') || src);
    const req = AF.requestFocus({
      owner: 'youtube-shorts',
      sourceId: String(it.id || it.url || ''),
      streamKey,
      kind: 'video',
      backgroundAllowed: false,
      force: !!opts.force,
      meta: { title: it.title || it.caption || 'SocialTube', artist: it.author ? '@' + it.author : mediaPlatLabel(it), artwork: it.thumb || '' },
      onLoseFocus: () => shPauseAll(true),
      onPause: () => shPauseAll(true),
      onStop: () => shPauseAll(true),
      onCleanup: () => shPauseAll(true),
    });
    if (!req.granted) return;
    $$('#v-shorts video').forEach((other) => {
      if (other !== v) { try { other.pause(); } catch (e) {} }
    });
    if (req.duplicate && !v.paused && !opts.force) return;
    v.muted = SH.muted;
    v.onended = () => {
      if (SH.autoScroll) {
        shAutoAdvance();
      } else {
        try { v.currentTime = 0; v.play(); } catch (e) {}
      }
    };
    v.ontimeupdate = () => {
      const bar = slide && slide.querySelector('.fyp-prog i');
      if (bar && v.duration) bar.style.width = Math.min(100, (v.currentTime / v.duration) * 100) + '%';
      if (!it.isLive && v.duration > 1.5 && v.currentTime >= v.duration - 0.35 && SH.autoScroll) {
        v.ontimeupdate = null;
        shAutoAdvance();
      }
    };
    const tok = req.token;
    const p = v.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        const ok = AF.markPlaying('youtube-shorts', tok, {
          onStalePause: () => { try { v.pause(); } catch (e) {} },
        });
        if (!ok && slide) slide.classList.add('paused');
      }).catch((err) => {
        if (slide) slide.classList.add('paused');
        if (!err || err.name !== 'AbortError') AF.fail('youtube-shorts', tok, { clearMeta: false });
      });
    } else {
      AF.markPlaying('youtube-shorts', tok, {
        onStalePause: () => { try { v.pause(); } catch (e) {} },
      });
    }
  }

  function shDownloadSheet(item) {
    if (!item || (!item.url && !item.id)) return;
    const plat = mediaPlatLabel(item);
    const title = item.title || (item.author ? item.author + '-' + item.id : 'short-' + (item.id || 'video'));
    const brs = Array.isArray(BOOT.bitrates) && BOOT.bitrates.length ? BOOT.bitrates : [128, 192, 320];
    let h = '<h3>Download ' + esc(plat) + '</h3><div class="tt">' + esc(item.caption || item.title || item.url) + '</div>';
    h += '<div class="grid2">';
    h += '<button data-x="shdlgo" data-url="' + esc(mediaDownloadUrl(item, 'mp4', '', title)) + '">MP4 Video<small>Original stream</small></button>';
    h += brs.map((b) => '<button data-x="shdlgo" data-url="' + esc(mediaDownloadUrl(item, 'mp3', b, title)) + '">MP3 ' + b + 'k<small>Audio only</small></button>').join('');
    h += '</div>';
    sheet(h, {
      shdlgo: (btn) => {
        closeTop();
        const a = document.createElement('a');
        a.href = btn.dataset.url;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Download started');
      },
    });
  }

  async function shShare(item) {
    if (!item || (!item.url && !item.id)) return;
    const shareUrl = item.canonicalUrl || item.url || ('https://www.youtube.com/shorts/' + item.id);
    const title = item.title || item.caption || (item.channel || 'YouTube Short');
    const isYt = shIsYtSlide(item);
    let h = '<h3>Share ' + (item.isLive ? 'Live Short' : (isYt ? 'YouTube Short' : mediaPlatLabel(item))) + '</h3>' +
      '<div class="ttsh-prev">' +
        (item.thumb ? '<img src="' + esc(item.thumb) + '" alt="">' : '<div class="ph">' + ic('shorts', 22) + '</div>') +
        '<div class="tx"><b>' + esc(item.channel || (item.author ? '@' + item.author : 'YouTube Shorts')) + '</b><span>' + esc(title) + '</span></div>' +
      '</div>' +
      '<input class="ttsh-in" id="ttsh-note" type="text" placeholder="Add a message (optional)" maxlength="300">' +
      '<input class="ttsh-in" id="ttsh-filter" type="search" placeholder="Search friends or groups...">' +
      '<div class="ttsh-list" id="ttsh-list"><div style="text-align:center;color:var(--m);padding:18px;font-size:13px">Loading chats...</div></div>' +
      '<div class="ttsh-utils">' +
        '<button type="button" data-x="shcopy">' + ic('link', 16) + 'Copy link</button>' +
        (!item.isLive ? '<button type="button" data-x="shdl">' + ic('dl', 16) + 'Save</button>' : '') +
        (navigator.share ? '<button type="button" data-x="shsys">' + ic('share', 16) + 'More</button>' : '') +
      '</div>';
    let allThreads = [];
    const sentSet = new Set();
    const renderList = (f) => {
      const box = $('#ttsh-list');
      if (!box) return;
      const needle = String(f || '').trim().toLowerCase();
      const rows = allThreads.filter((th) => {
        const o = th.other || {};
        const name = String(o.title || o.displayName || o.username || '').toLowerCase();
        return !needle || name.includes(needle) || String(o.username || '').toLowerCase().includes(needle);
      });
      if (!rows.length) {
        box.innerHTML = '<div style="text-align:center;color:var(--m);padding:16px;font-size:13px">' + (allThreads.length ? 'No matching chats' : 'No friends yet — add friends in Messenger first.') + '</div>';
        return;
      }
      box.innerHTML = rows.map((th) => {
        const o = th.other || {};
        const to = String(o.username || '');
        const label = o.title || o.displayName || to || 'Chat';
        const init = (label[0] || '?').toUpperCase();
        const sent = sentSet.has(to);
        const isBotAv = !!(o.avatar && (o.isBot || to.toLowerCase() === 'social_chat'));
        return '<div class="ttsh-row">' +
          '<div class="av' + (isBotAv ? ' av-bot' : '') + '">' + (o.avatar ? '<img src="' + esc(o.avatar) + '" alt="">' : esc(init)) + '</div>' +
          '<div class="nm"><b>' + esc(label) + '</b><small>' + (o.group ? 'Group chat' : '@' + esc(to)) + '</small></div>' +
          '<button type="button" class="sbtn' + (sent ? ' sent' : '') + '" data-x="shsend" data-to="' + esc(to) + '">' + (sent ? 'Sent' : 'Send') + '</button>' +
        '</div>';
      }).join('');
    };
    sheet(h, {
      shcopy: () => {
        (navigator.clipboard ? navigator.clipboard.writeText(shareUrl) : Promise.reject()).then(() => toast('Link copied'), () => toast(shareUrl));
      },
      shdl: () => { closeTop(); shDownloadSheet(item); },
      shsys: () => { navigator.share({ title, url: shareUrl }).catch(() => {}); },
      shsend: async (btn) => {
        const to = btn.dataset.to;
        if (!to || sentSet.has(to)) return;
        btn.disabled = true;
        btn.textContent = '...';
        const noteEl = $('#ttsh-note');
        const note = noteEl ? noteEl.value.trim() : '';
        try {
          const payload = isYt
            ? {
                to,
                text: note || undefined,
                ytShort: {
                  id: String(item.id || ''),
                  url: shareUrl,
                  title: String(title),
                  author: String(item.channel || item.author || 'YouTube Shorts'),
                  thumb: String(item.thumb || ''),
                  duration: Number(item.duration) || 0,
                  views: Number(item.views) || 0,
                  likes: Number(item.likes) || 0,
                  isLive: !!item.isLive,
                },
              }
            : { to, text: (note ? note + '\n' : '') + shareUrl };
          await api('/api/chat/send', payload);
          sentSet.add(to);
          btn.classList.add('sent');
          btn.textContent = 'Sent';
          toast('Sent to chat');
        } catch (e) {
          btn.disabled = false;
          btn.textContent = 'Send';
          toast(e.message || 'Failed to send');
        }
      },
    });
    const flt = $('#ttsh-filter');
    if (flt) flt.addEventListener('input', () => renderList(flt.value));
    try {
      const res = await api('/api/chat/threads');
      allThreads = Array.isArray(res.threads) ? res.threads : [];
      renderList(flt ? flt.value : '');
    } catch (e) {
      const box = $('#ttsh-list');
      if (box) box.innerHTML = '<div style="text-align:center;color:var(--m);padding:16px;font-size:13px">Could not load chats.</div>';
    }
  }

  function shBuildSlide(it, i) {
    const el = document.createElement('section');
    el.className = 'fyp-slide paused';
    el.dataset.idx = String(i);
    const isYt = shIsYtSlide(it);
    const who = it.channel || (it.author ? '@' + it.author : mediaPlatLabel(it));
    const cap = it.caption || it.title || '';
    const stats = [];
    if (it.isLive && it.watching) stats.push(shFmtNum(it.watching) + ' watching');
    else if (it.views) stats.push(shFmtNum(it.views) + ' views');
    if (it.likes) stats.push(shFmtNum(it.likes) + ' likes');
    const isVerified = Boolean(it.verified === true || it.platform === 'youtube' || it.platform === 'facebook' || it.platform === 'instagram');
    const resList = Array.isArray(it.availableResolutions)
      ? it.availableResolutions.filter((n) => Number(n) > 0).map((n) => Math.floor(Number(n)))
      : [];
    let selH = 0;
    const hasSepAudio = Boolean(!isYt && it.hasSeparateAudio && it.audioStreamUrl);

    const mediaHtml = isYt
      ? (it.thumb ? '<img class="fyp-thumb-bg" src="' + esc(it.thumb) + '" alt="" loading="lazy">' : '') +
        '<div class="fyp-yt-mount"></div>' +
        '<div class="fyp-thumb-shade"></div>' +
        '<div class="fyp-yt-shield" data-sh-tap="1" aria-label="Play or pause"></div>'
      : '<video playsinline webkit-playsinline preload="none"' + (it.thumb ? ' poster="' + esc(it.thumb) + '"' : '') + '></video>' +
        (hasSepAudio ? '<audio class="fyp-sep-audio" preload="none"></audio>' : '');

    el.innerHTML =
      mediaHtml +
      '<div class="fyp-err-ol hide"><div><p>Could not stream this video right now.</p><div style="display:flex;gap:8px;justify-content:center"><button class="btn pri" data-fyp="retry-one">Retry</button>' + (isYt ? '<button class="btn" data-fyp="openfull">Full Player</button>' : '') + '</div></div></div>' +
      '<div class="fyp-side">' +
        '<button class="fyp-act" data-fyp="like" aria-label="Like"><span class="fyp-act-btn">' + ic('heart', 22) + '</span><span>' + (it.likes ? shFmtNum(it.likes) : 'Like') + '</span></button>' +
        (resList.length ? '<button class="fyp-act" data-fyp="qual" aria-label="Video quality"><span class="fyp-act-btn" data-qlbl>Auto</span><span>Quality</span></button>' : '') +
        (isYt ? '<button class="fyp-act" data-fyp="openfull" aria-label="Open full player"><span class="fyp-act-btn">' + ic('fs', 20) + '</span><span>Full</span></button>' : '') +
        (!it.isLive ? '<button class="fyp-act" data-fyp="dl" aria-label="Download"><span class="fyp-act-btn">' + ic('dl', 22) + '</span><span>Save</span></button>' : '') +
        '<button class="fyp-act" data-fyp="share" aria-label="Share"><span class="fyp-act-btn">' + ic('share', 20) + '</span><span>Share</span></button>' +
      '</div>' +
      '<div class="fyp-info hide"></div>' +
      '<div class="fyp-prog"><i></i></div>';

    const bar = el.querySelector('.fyp-prog i');
    const errBox = el.querySelector('.fyp-err-ol');
    let liked = false;
    let lastTap = 0;

    const popHeart = () => {
      const h = document.createElement('div');
      h.className = 'fyp-heart-pop';
      h.textContent = '♥';
      el.appendChild(h);
      setTimeout(() => h.remove(), 760);
    };

    if (isYt) {
      const shield = el.querySelector('.fyp-yt-shield');
      if (shield) {
        shield.addEventListener('click', () => {
          const now = Date.now();
          if (now - lastTap < 280) {
            liked = true;
            popHeart();
            return;
          }
          lastTap = now;
          if (SH.ytPlayer && SH.ytIdx === i && !SH.ytPaused) {
            try { SH.ytPlayer.pauseVideo(); } catch (e) {}
            SH.ytPaused = true;
            el.classList.add('paused');
            if (typeof AF === 'object' && AF) AF.markPaused('youtube-shorts', SH.ytToken, { reason: 'user' });
          } else {
            shPlayYtSlide(el, it, i, { force: true });
          }
        });
      }
    } else {
      const v = el.querySelector('video');
      const sepAu = el.querySelector('audio.fyp-sep-audio');
      const qLbl = el.querySelector('[data-qlbl]');
      v.muted = SH.muted;
      if (sepAu) {
        sepAu.muted = SH.muted;
        sepAu.src = mediaStreamUrl(it, false, { track: 'audio' });
      }
      const syncAudio = (forceSeek) => {
        if (!sepAu) return;
        try {
          sepAu.muted = v.muted;
          sepAu.playbackRate = v.playbackRate || 1;
          if (forceSeek || Math.abs((sepAu.currentTime || 0) - (v.currentTime || 0)) > 0.35) {
            sepAu.currentTime = v.currentTime || 0;
          }
        } catch (e) {}
      };
      v.addEventListener('play', () => {
        el.classList.remove('paused');
        errBox.classList.add('hide');
        if (sepAu) { syncAudio(true); sepAu.play().catch(() => {}); }
      });
      v.addEventListener('pause', () => {
        el.classList.add('paused');
        if (sepAu) { try { sepAu.pause(); } catch (e) {} }
      });
      v.addEventListener('seeking', () => syncAudio(true));
      v.addEventListener('seeked', () => syncAudio(true));
      v.addEventListener('ratechange', () => syncAudio(false));
      v.addEventListener('ended', () => {
        if (sepAu) { try { sepAu.pause(); sepAu.currentTime = 0; } catch (e) {} }
      });
      v.addEventListener('timeupdate', () => {
        if (v.duration && isFinite(v.duration)) {
          bar.style.width = Math.min(100, (v.currentTime / v.duration) * 100) + '%';
        }
        if (sepAu && !v.paused && Math.abs((sepAu.currentTime || 0) - (v.currentTime || 0)) > 0.5) syncAudio(true);
      });
      v.addEventListener('error', () => {
        if (sepAu) { try { sepAu.pause(); } catch (e) {} }
        if (v.getAttribute('src')) errBox.classList.remove('hide');
        if (typeof AF === 'object' && AF) {
          const curFocus = AF.getState();
          if (curFocus && curFocus.owner === 'youtube-shorts' && curFocus.sourceId === String(it.id || it.url || '')) {
            AF.fail('youtube-shorts', null, { clearMeta: false });
          }
        }
      });
      v.addEventListener('click', () => {
        if (v.paused) {
          shPlayVideo(el, v, it, { force: true, src: selH ? mediaStreamUrl(it, false, { h: selH }) : undefined });
        } else {
          v.pause();
          if (typeof AF === 'object' && AF) AF.markPaused('youtube-shorts', null, { reason: 'user' });
        }
      });
      el._shPickQ = (nextH) => {
        const at = v.currentTime || 0;
        const wasPlaying = !v.paused;
        selH = nextH;
        if (qLbl) qLbl.textContent = selH ? selH + 'p' : 'Auto';
        closeTop();
        const nextSrc = mediaStreamUrl(it, true, selH ? { h: selH } : undefined);
        v.src = nextSrc;
        v.addEventListener('loadedmetadata', () => {
          try { if (at > 0 && isFinite(at)) v.currentTime = at; } catch (er) {}
          syncAudio(true);
          if (wasPlaying) v.play().catch(() => {});
        }, { once: true });
        if (wasPlaying) shPlayVideo(el, v, it, { forceSrc: true, src: nextSrc, force: true });
      };
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fyp]');
      if (!btn) return;
      const a = btn.dataset.fyp;
      if (a === 'like') {
        liked = !liked;
        const b = btn.querySelector('.fyp-act-btn');
        if (b) b.style.color = liked ? '#ff0033' : '#fff';
        if (liked) popHeart();
      } else if (a === 'dl') shDownloadSheet(it);
      else if (a === 'share') shShare(it);
      else if (a === 'cap') btn.classList.toggle('exp');
      else if (a === 'openfull' && isYt) {
        shDestroyYt();
        S.mode = 'video';
        play([{ id: it.id, title: it.title || 'YouTube Short', channel: it.channel || it.author || 'YouTube', duration: Number(it.duration) || 0 }], 0);
      } else if (a === 'qual' && resList.length && el._shPickQ) {
        const opts = [{ h: 0, lbl: 'Auto (best compatible)' }].concat(resList.map((h) => ({ h, lbl: h + 'p' })));
        const html = '<h3>Video quality</h3><div class="list">' + opts.map((o) =>
          '<button class="srow' + (selH === o.h ? ' on' : '') + '" data-x="shqpick" data-h="' + o.h + '"><span>' + esc(o.lbl) + '</span>' + (selH === o.h ? ic('check', 18) : '') + '</button>'
        ).join('') + '</div>';
        sheet(html, {
          shqpick: (b) => el._shPickQ(Math.max(0, Math.floor(Number(b.dataset.h) || 0))),
        });
      } else if (a === 'retry-one') {
        errBox.classList.add('hide');
        if (isYt) {
          shPlayYtSlide(el, it, i, { force: true, forceRebuild: true });
        } else {
          const v = el.querySelector('video');
          const sepAu = el.querySelector('audio.fyp-sep-audio');
          if (sepAu) sepAu.src = mediaStreamUrl(it, true, { track: 'audio' });
          shPlayVideo(el, v, it, { forceSrc: true, bust: true, force: true, src: mediaStreamUrl(it, true, selH ? { h: selH } : undefined) });
        }
      }
    });
    return el;
  }

  function shEnsureObserver() {
    if (SH.obs) SH.obs.disconnect();
    if (!('IntersectionObserver' in window) || !SH.feedEl) return;
    SH.obs = new IntersectionObserver((entries) => {
      for (const ent of entries) {
        const slide = ent.target;
        const idx = Number(slide.dataset.idx);
        const it = SH.items[idx];
        if (!it) continue;
        if (ent.isIntersecting && ent.intersectionRatio >= 0.6 && S.tab === 'shorts') {
          SH.activeIdx = idx;
          if (shIsYtSlide(it)) {
            shPlayYtSlide(slide, it, idx, { force: false });
          } else {
            const v = slide.querySelector('video');
            if (v) shPlayVideo(slide, v, it, { force: false });
          }
          // Quietly preload next non-YT media slide
          const nextIt = SH.items[idx + 1];
          const nextV = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="' + (idx + 1) + '"] video');
          if (nextIt && nextV && !shIsYtSlide(nextIt) && !nextV.getAttribute('src')) {
            nextV.preload = 'metadata';
            nextV.src = mediaStreamUrl(nextIt, false);
          }
          if (SH.hasMore && !SH.loading && idx >= SH.items.length - 3) {
            shLoadFeed(false);
          }
        } else {
          const v = slide.querySelector('video');
          if (v) { try { v.pause(); } catch (e) {} }
          if (SH.ytIdx === idx && SH.ytPlayer) {
            try { SH.ytPlayer.pauseVideo(); } catch (e) {}
            slide.classList.add('paused');
          }
        }
      }
    }, { root: SH.feedEl, threshold: [0.2, 0.6, 0.85] });
  }

  function shSyncHeader() {
    const ttl = $('#fyp-ttl-txt');
    if (ttl) {
      ttl.textContent = 'Shorts';
    }
    const sp = $('#tts-page');
    if (sp) sp.classList.toggle('hide', !SH.searchOpen);
    const rst = $('#fyp-reset-btn');
    if (rst) rst.classList.toggle('hide', !SH.query);
    $$('#v-shorts .fyp-cat').forEach((b) => {
      b.classList.toggle('on', !SH.query && b.dataset.cat === SH.cat);
    });
    const autoBtn = $('#fyp-auto-btn');
    if (autoBtn) {
      autoBtn.classList.toggle('pri', SH.autoScroll);
      autoBtn.style.background = SH.autoScroll ? '#ff0033' : 'rgba(255,255,255,.14)';
      autoBtn.title = 'Auto Scroll: ' + (SH.autoScroll ? 'ON' : 'OFF');
    }
    if (SH.searchOpen) shRenderSearchOverlay();
  }

  function shFilterSheet() {
    const f = Object.assign({}, SH.filters);
    const grp = (title, key, opts) =>
      '<div class="tts-fgrp"><h5>' + title + '</h5><div class="tts-fopts">' +
        opts.map((o) => '<button type="button" class="' + (f[key] === o[0] ? 'on' : '') + '" data-x="shfopt" data-k="' + key + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') +
      '</div></div>';
    const html = '<h3>Shorts Filters</h3>' +
      grp('Sort by', 'sort', [['relevance', 'Relevance'], ['views', 'Most viewed'], ['likes', 'Most liked'], ['newest', 'Newest']]) +
      grp('Duration', 'dur', [['all', 'Any length'], ['short', 'Under 30s'], ['medium', '30–60s'], ['long', 'Over 60s']]) +
      grp('Upload date', 'date', [['all', 'Anytime'], ['day', 'Last 24h'], ['week', 'This week'], ['month', 'This month']]) +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
        '<button type="button" class="btn" style="flex:1" data-x="shfreset">Reset</button>' +
        '<button type="button" class="btn pri" style="flex:2" data-x="shfapply">Apply</button>' +
      '</div>';
    sheet(html, {
      shfopt: (btn) => {
        f[btn.dataset.k] = btn.dataset.v;
        btn.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
      },
      shfreset: () => {
        SH.filters = { sort: 'relevance', dur: 'all', date: 'all' };
        closeTop();
        if (SH.sDraft) shExecSearch(SH.sDraft, SH.sTab, true);
        else shRenderSearchOverlay();
      },
      shfapply: () => {
        SH.filters = Object.assign({}, f);
        closeTop();
        if (SH.sDraft) shExecSearch(SH.sDraft, SH.sTab, true);
        else shRenderSearchOverlay();
      },
    });
  }

  function shOpenItemsInFeed(list, startIdx, label) {
    if (!Array.isArray(list) || !list.length) return;
    shDestroyYt();
    shPauseAll();
    SH.searchOpen = false;
    SH.query = label || SH.sDraft || '';
    SH.items = [];
    SH.seen.clear();
    list.forEach((it) => { if (it && (it.id || it.url) && !SH.seen.has(it.id || it.url)) { SH.seen.add(it.id || it.url); SH.items.push(it); } });
    SH.cursor = SH.items.length;
    SH.hasMore = false;
    SH.loading = false;
    SH.err = '';
    SH.activeIdx = -1;
    if (!SH.feedEl) shRenderShell();
    SH.feedEl.innerHTML = '';
    shEnsureObserver();
    SH.items.forEach((it, idx) => {
      const slide = shBuildSlide(it, idx);
      SH.feedEl.appendChild(slide);
      if (SH.obs) SH.obs.observe(slide);
    });
    shSyncHeader();
    shRenderState();
    shSyncTail();
    const sIdx = Math.max(0, startIdx || 0);
    const target = SH.feedEl.querySelector('.fyp-slide[data-idx="' + sIdx + '"]');
    if (target) {
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        const itObj = SH.items[sIdx];
        if (itObj && S.tab === 'shorts') {
          SH.activeIdx = sIdx;
          if (shIsYtSlide(itObj)) shPlayYtSlide(target, itObj, sIdx, { force: true, forceRebuild: true });
          else {
            const v = target.querySelector('video');
            if (v) shPlayVideo(target, v, itObj, { force: true });
          }
        }
      }, 30);
    }
  }

  function shRenderSearchOverlay() {
    const sp = $('#tts-page');
    if (!sp) return;
    const fBtn = sp.querySelector('#tts-fbtn');
    if (fBtn) {
      const oldDot = fBtn.querySelector('.tts-fdot');
      if (shFilterActive() && !oldDot) fBtn.insertAdjacentHTML('beforeend', '<span class="tts-fdot"></span>');
      else if (!shFilterActive() && oldDot) oldDot.remove();
    }
    const clr = sp.querySelector('#tts-clr');
    const sin = sp.querySelector('#tts-sin');
    if (clr && sin) clr.classList.toggle('hide', !sin.value);
    sp.querySelectorAll('.tts-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === SH.sTab));
    const af = sp.querySelector('#tts-af');
    if (af) {
      const chips = [];
      const sortLbl = { likes: 'Most liked', views: 'Most viewed', newest: 'Newest' }[SH.filters.sort];
      const durLbl = { short: '< 30s', medium: '30–60s', long: '> 60s' }[SH.filters.dur];
      const dateLbl = { day: '24h', week: 'This week', month: 'This month' }[SH.filters.date];
      if (sortLbl) chips.push('<button type="button" class="tts-chip on" data-x="shclearf" data-k="sort">' + sortLbl + ' ×</button>');
      if (durLbl) chips.push('<button type="button" class="tts-chip on" data-x="shclearf" data-k="dur">' + durLbl + ' ×</button>');
      if (dateLbl) chips.push('<button type="button" class="tts-chip on" data-x="shclearf" data-k="date">' + dateLbl + ' ×</button>');
      af.innerHTML = chips.join('');
      af.classList.toggle('hide', !chips.length);
    }
    const body = sp.querySelector('#tts-body');
    if (!body) return;
    if (!SH.sDraft) {
      const rec = Array.isArray(SH.recent) ? SH.recent : [];
      let h = '';
      if (rec.length) {
        h += '<div class="tts-sec"><div class="tts-sh"><span>Recent</span><button type="button" data-x="shclearrec">Clear</button></div><div class="tts-tags">' +
          rec.map((r) => '<button type="button" class="tts-tag rec" data-x="shpick" data-q="' + esc(r) + '">' + ic('clock', 13) + esc(r) + '</button>').join('') +
        '</div></div>';
      }
      h += '<div class="tts-sec"><div class="tts-sh"><span>Trending Shorts &amp; Live tags</span></div><div class="tts-tags">' +
        SH_TRENDING.map((t) => '<button type="button" class="tts-tag" data-x="shpick" data-q="' + esc(t) + '">' + esc(t) + '</button>').join('') +
      '</div></div>';
      body.innerHTML = h;
      return;
    }
    if (SH.sLoading && !SH.sItems.length && !SH.sChannels.length) {
      body.innerHTML = '<div class="tts-empty"><div class="fyp-spin"></div><b>Searching ' + esc(SH.sDraft) + '...</b></div>';
      return;
    }
    if (SH.sErr && !SH.sItems.length && !SH.sChannels.length) {
      body.innerHTML = '<div class="tts-empty"><div class="fyp-ico" style="width:52px;height:52px;border-radius:16px;background:rgba(255,255,255,.08);display:grid;place-items:center">' + ic('search', 24) + '</div><b>No results</b><p style="margin:0;font-size:13px;max-width:260px">' + esc(SH.sErr) + '</p><button type="button" class="btn pri" data-x="shretry">Try again</button></div>';
      return;
    }
    let h = '';
    const renderChannelRows = (list) => list.map((u) => {
      const uname = u.username || u.nickname || '';
      const nick = u.nickname || uname;
      return '<div class="tts-urow" data-x="shopench" data-u="' + esc(nick) + '">' +
        '<div class="tts-uav">' + esc((nick[0] || 'Y').toUpperCase()) + '</div>' +
        '<div class="tts-um"><b>' + esc(nick) + (u.verified ? ' ✓' : '') + '</b><span>' + esc(u.bio || 'YouTube Shorts creator') + '</span></div>' +
        '<button type="button" class="tts-ubtn" data-x="shopench" data-u="' + esc(nick) + '">Watch</button>' +
      '</div>';
    }).join('');
    const renderGrid = (list) => '<div class="tts-grid">' + list.map((it, idx) =>
      '<div class="tts-card" data-x="shplay" data-i="' + idx + '">' +
        '<div class="tts-th">' +
          (it.thumb ? '<img src="' + esc(it.thumb) + '" alt="" loading="lazy">' : '') +
          '<button type="button" class="tts-send" data-x="shshare" data-i="' + idx + '" aria-label="Send to chat">' + ic('share', 14) + '</button>' +
          (it.isLive ? '<span class="tts-dur live">● LIVE</span>' : (it.duration ? '<span class="tts-dur">' + esc(shFmtDur(it.duration)) + '</span>' : '')) +
          ((it.watching || it.views || it.likes) ? '<span class="tts-views">' + ic('play', 10) + esc(shFmtNum(it.watching || it.views || it.likes)) + '</span>' : '') +
        '</div>' +
        '<div class="tts-cm"><p>' + esc(it.title || it.caption || 'YouTube Short') + '</p><small>' + esc(it.channel || it.author || 'YouTube Shorts') + '</small></div>' +
      '</div>'
    ).join('') + '</div>';

    if (SH.sTab === 'channels') {
      h = SH.sChannels.length ? renderChannelRows(SH.sChannels) : '<div class="tts-empty"><b>No channels found</b></div>';
    } else if (SH.sTab === 'top') {
      if (SH.sChannels.length) h += '<div class="tts-sec"><div class="tts-sh"><span>Channels</span><button type="button" data-x="shtab" data-tab="channels">See all</button></div>' + renderChannelRows(SH.sChannels.slice(0, 3)) + '</div>';
      if (SH.sItems.length) h += '<div class="tts-sec"><div class="tts-sh"><span>Shorts &amp; Live</span></div>' + renderGrid(SH.sItems) + '</div>';
    } else {
      h = SH.sItems.length ? renderGrid(SH.sItems) : '<div class="tts-empty"><b>No ' + (SH.sTab === 'live' ? 'live streams' : 'Shorts') + ' found</b></div>';
    }
    body.innerHTML = h;
  }

  async function shExecSearch(raw, tab, reset) {
    const q = String(raw || '').trim();
    if (!q) {
      SH.sDraft = ''; SH.sItems = []; SH.sChannels = []; SH.sErr = ''; SH.sCursor = 0; SH.sHasMore = false;
      shRenderSearchOverlay();
      return;
    }
    SH.sDraft = q;
    SH.sTab = tab || SH.sTab || 'top';
    shSaveRecent(q);
    if (reset) { SH.sItems = []; SH.sChannels = []; SH.sCursor = 0; SH.sHasMore = false; SH.sErr = ''; }
    const sin = $('#tts-sin');
    if (sin && sin.value !== q) sin.value = q;
    SH.sLoading = true;
    shRenderSearchOverlay();
    try {
      const qs = 'q=' + enc(q) + '&tab=' + enc(SH.sTab) + '&limit=18&cursor=' + SH.sCursor +
        '&sort=' + enc(SH.filters.sort) + '&dur=' + enc(SH.filters.dur) + '&date=' + enc(SH.filters.date);
      const j = await api('/api/shorts/search?' + qs);
      const inItems = Array.isArray(j.items) ? j.items : [];
      const inCh = Array.isArray(j.channels) ? j.channels : [];
      if (reset) { SH.sItems = inItems; SH.sChannels = inCh; }
      else {
        const seenIds = new Set(SH.sItems.map((x) => x.id));
        inItems.forEach((x) => { if (x && x.id && !seenIds.has(x.id)) { seenIds.add(x.id); SH.sItems.push(x); } });
      }
      SH.sCursor = Number(j.cursor) || (SH.sCursor + inItems.length);
      SH.sHasMore = !!j.hasMore;
      SH.sErr = '';
    } catch (e) {
      SH.sErr = e.message || 'Search failed.';
    }
    SH.sLoading = false;
    shRenderSearchOverlay();
  }

  function shRenderShell() {
    const box = $('#v-shorts');
    if (!box) return;
    box.innerHTML =
      '<div class="fyp-top">' +
        '<div class="fyp-top-row">' +
          '<div class="fyp-ttl">' + ic('shorts', 18) + '<span id="fyp-ttl-txt">Shorts</span>' +
            '<button class="ib hide" id="fyp-reset-btn" data-x="fypreset" style="width:24px;height:24px;margin-left:2px" aria-label="Back to Shorts">' + ic('close', 14) + '</button>' +
          '</div>' +
          '<div class="fyp-btns">' +
            '<button class="ib' + (SH.autoScroll ? ' pri' : '') + '" id="fyp-auto-btn" data-x="shautoscroll" aria-label="Auto Scroll" title="Auto Scroll: ' + (SH.autoScroll ? 'ON' : 'OFF') + '" style="font-size:11px;font-weight:700;width:auto;padding:0 8px;border-radius:12px;background:' + (SH.autoScroll ? '#ff0033' : 'rgba(255,255,255,.14)') + ';color:#fff">Auto</button>' +
            '<button class="ib" data-x="fyppaste" aria-label="Paste video link" title="Paste link">' + ic('link', 18) + '</button>' +
            '<button class="ib" data-x="fypsearchtoggle" aria-label="Search Shorts">' + ic('search', 18) + '</button>' +
            '<button class="ib" data-x="fyprefresh" aria-label="Refresh real-time feed">' + ic('replay', 18) + '</button>' +
            '<button class="ib" data-x="fypmute" id="fyp-mute-btn" aria-label="Mute or unmute">' + ic(SH.muted ? 'mute' : 'vol', 18) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="fyp-cats">' +
          SH_CATS.map((c) => '<button type="button" class="fyp-cat' + (c.live ? ' live' : '') + (c.id === SH.cat && !SH.query ? ' on' : '') + '" data-x="shcat" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>').join('') +
        '</div>' +
      '</div>' +
      '<div class="tts-page hide" id="tts-page">' +
        '<div class="tts-bar">' +
          '<button type="button" class="ib" data-x="fypsearchclose" aria-label="Back">' + ic('back', 20) + '</button>' +
          '<div class="tts-inw">' +
            ic('search', 16) +
            '<input id="tts-sin" type="search" placeholder="Search YouTube Shorts, Live, #tags or link" autocomplete="off" enterkeyhint="search">' +
            '<button type="button" class="tts-clr hide" id="tts-clr" data-x="shclr" aria-label="Clear">' + ic('close', 12) + '</button>' +
          '</div>' +
          '<button type="button" class="tts-go" data-x="fypsearchgo">Search</button>' +
          '<button type="button" class="ib" id="tts-fbtn" data-x="shfilter" aria-label="Filters">' + ic('eq', 18) + '</button>' +
        '</div>' +
        '<div class="tts-tabs">' +
          '<button type="button" class="tts-tab on" data-x="shtab" data-tab="top">Top</button>' +
          '<button type="button" class="tts-tab" data-x="shtab" data-tab="shorts">Shorts</button>' +
          '<button type="button" class="tts-tab" data-x="shtab" data-tab="live">Live</button>' +
          '<button type="button" class="tts-tab" data-x="shtab" data-tab="channels">Channels</button>' +
        '</div>' +
        '<div class="tts-af hide" id="tts-af"></div>' +
        '<div class="tts-body" id="tts-body"></div>' +
      '</div>' +
      '<div class="fyp-feed" id="fyp-feed"></div>' +
      '<div id="fyp-state"></div>';
    SH.feedEl = box.querySelector('#fyp-feed');
    const sin = box.querySelector('#tts-sin');
    if (sin) {
      sin.value = SH.sDraft || SH.query || '';
      sin.addEventListener('input', () => {
        const clr = $('#tts-clr');
        if (clr) clr.classList.toggle('hide', !sin.value);
      });
      sin.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); shExecSearch(sin.value, SH.sTab, true); }
        else if (e.key === 'Escape') { SH.searchOpen = false; shSyncHeader(); }
      });
    }
    shSyncHeader();
    shEnsureObserver();
  }

  function shRenderState() {
    const st = $('#fyp-state');
    if (!st) return;
    if (SH.items.length) {
      st.innerHTML = '';
      st.style.display = 'none';
      return;
    }
    st.style.display = 'block';
    if (SH.loading) {
      const prevThumb = SH.pendingThumb || '';
      st.innerHTML = '<div class="fyp-state">' + (prevThumb ? '<img class="fyp-state-thumb" src="' + esc(prevThumb) + '" alt="">' : '') + '<div class="fyp-spin"></div><b>' + (SH.query ? 'Opening ' + esc(SH.query) + '...' : (SH.cat === 'live' ? 'Loading Live Shorts...' : 'Loading real-time Shorts...')) + '</b></div>';
    } else if (SH.err) {
      st.innerHTML = '<div class="fyp-state"><div class="fyp-ico">' + ic('shorts', 28) + '</div><b>Could not load Shorts</b><p>' + esc(SH.err) + '</p><div style="display:flex;gap:8px;margin-top:6px"><button class="btn pri" data-x="fyprefresh">Try again</button>' + (SH.query ? '<button class="btn" data-x="fypreset">For You</button>' : '') + '</div></div>';
    } else {
      st.innerHTML = '<div class="fyp-state"><div class="fyp-ico">' + ic('shorts', 28) + '</div><b>YouTube Shorts Live</b><p>Swipe up and down to stream real-time YouTube Shorts and Live videos.</p><button class="btn pri" style="margin-top:6px" data-x="fyprefresh">Load Shorts</button></div>';
    }
  }

  function shSyncTail() {
    if (!SH.feedEl) return;
    const old = SH.feedEl.querySelector('.fyp-tail');
    if (old) old.remove();
    if (!SH.items.length) return;
    if (SH.loading) {
      const t = document.createElement('div');
      t.className = 'fyp-tail';
      t.innerHTML = '<div class="fyp-spin" style="width:20px;height:20px;border-width:2px"></div><span>Loading live Shorts...</span>';
      SH.feedEl.appendChild(t);
    } else if (SH.err) {
      const t = document.createElement('div');
      t.className = 'fyp-tail';
      t.innerHTML = '<button class="btn pri" data-x="fypmore">Retry loading more</button>';
      SH.feedEl.appendChild(t);
    }
  }

  async function shLoadFeed(reset) {
    if (SH.loading) return;
    if (reset) {
      shDestroyYt();
      shPauseAll();
      SH.items = [];
      SH.seen.clear();
      SH.cursor = 0;
      SH.hasMore = true;
      SH.activeIdx = -1;
      if (SH.feedEl) SH.feedEl.innerHTML = '';
      shEnsureObserver();
    }
    SH.loading = true;
    SH.err = '';
    shSyncHeader();
    shRenderState();
    shSyncTail();
    try {
      let apiUrl;
      const q = String(SH.query || '').trim();
      const exParam = SH.items.length ? '&exclude=' + enc(SH.items.slice(-80).map((x) => x.id).filter(Boolean).join(',')) : '';
      if (q) {
        const parsedQ = (typeof parseExternalVideoLink === 'function') ? parseExternalVideoLink(q) : null;
        if (parsedQ && (parsedQ.platform === 'facebook' || parsedQ.platform === 'instagram')) {
          apiUrl = '/api/media/resolve?url=' + enc(parsedQ.canonicalUrl || parsedQ.url);
        } else if (parsedQ && parsedQ.platform === 'youtube' && parsedQ.id) {
          apiUrl = '/api/shorts/resolve?id=' + enc(parsedQ.id);
        } else {
          apiUrl = '/api/shorts/search?q=' + enc(q) + '&limit=12&cursor=' + SH.cursor;
        }
      } else {
        apiUrl = '/api/shorts/feed?count=12&cursor=' + SH.cursor + '&cat=' + enc(SH.cat) + (SH.cat === 'live' ? '&live=1' : '') + (reset ? '&refresh=1' : '') + exParam;
      }
      const j = await api(apiUrl);
      const incoming = j && j.item ? [j.item] : (Array.isArray(j.items) ? j.items : []);
      const added = [];
      for (const it of incoming) {
        if (!it || !it.id || SH.seen.has(it.id)) continue;
        SH.seen.add(it.id);
        added.push(it);
      }
      SH.cursor = Number(j.cursor) || (SH.cursor + incoming.length);
      SH.hasMore = j && j.item ? false : (j.hasMore !== false && incoming.length > 0);
      if (!SH.feedEl) shRenderShell();
      const startLen = SH.items.length;
      SH.items = SH.items.concat(added);
      const oldTail = SH.feedEl && SH.feedEl.querySelector('.fyp-tail');
      if (oldTail) oldTail.remove();
      added.forEach((it, offset) => {
        const slide = shBuildSlide(it, startLen + offset);
        SH.feedEl.appendChild(slide);
        if (SH.obs) SH.obs.observe(slide);
      });
      if (!SH.items.length) {
        SH.err = q ? 'No Shorts found for "' + q + '".' : 'Could not load YouTube Shorts right now. Tap Try again.';
      }
    } catch (e) {
      SH.err = e.message || 'Could not load YouTube Shorts right now.';
    }
    SH.loading = false;
    shRenderState();
    shSyncTail();
    if (SH.items.length && SH.activeIdx < 0 && S.tab === 'shorts') {
      const firstSlide = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="0"]');
      if (firstSlide && SH.items[0]) {
        SH.activeIdx = 0;
        if (shIsYtSlide(SH.items[0])) shPlayYtSlide(firstSlide, SH.items[0], 0, { force: true });
        else {
          const fv = firstSlide.querySelector('video');
          if (fv) shPlayVideo(firstSlide, fv, SH.items[0], { force: true });
        }
      }
    }
  }

  let _shPrefetching = false;
  async function shPrefetchPreloaded() {
    if (_shPrefetching || SH.loading || SH.items.length || SH.query) return;
    _shPrefetching = true;
    try {
      const j = await api('/api/shorts/preload?count=12');
      if (j && j.ready && Array.isArray(j.items) && j.items.length && !SH.items.length && !SH.query) {
        const added = [];
        for (const it of j.items) {
          if (!it || !it.id || SH.seen.has(it.id)) continue;
          SH.seen.add(it.id);
          added.push(it);
        }
        if (added.length) {
          SH.items = added;
          SH.cursor = Number(j.cursor) || added.length;
          SH.hasMore = j.hasMore !== false;
          if (S.tab === 'shorts' && SH.feedEl && !SH.feedEl.children.length) {
            added.forEach((it, idx) => {
              const slide = shBuildSlide(it, idx);
              SH.feedEl.appendChild(slide);
              if (SH.obs) SH.obs.observe(slide);
            });
            shRenderState();
            shSyncTail();
          }
        }
      }
    } catch (e) {}
    _shPrefetching = false;
  }

  function renderShorts() {
    if (!SH.feedEl || !$('#fyp-feed')) {
      shRenderShell();
    }
    if (SH.items.length && SH.feedEl && !SH.feedEl.querySelector('.fyp-slide')) {
      SH.items.forEach((it, idx) => {
        const slide = shBuildSlide(it, idx);
        SH.feedEl.appendChild(slide);
        if (SH.obs) SH.obs.observe(slide);
      });
    } else if (SH.items.length && SH.obs) {
      $$('#fyp-feed .fyp-slide').forEach((s) => SH.obs.observe(s));
    }
    shRenderState();
    shSyncTail();
    if (!SH.items.length && !SH.loading && !SH.err) {
      shLoadFeed(false);
    } else if (SH.activeIdx >= 0 && S.tab === 'shorts') {
      const curSlide = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="' + SH.activeIdx + '"]');
      const curIt = SH.items[SH.activeIdx];
      if (curSlide && curIt) {
        if (shIsYtSlide(curIt)) shPlayYtSlide(curSlide, curIt, SH.activeIdx, { force: true });
        else {
          const curV = curSlide.querySelector('video');
          if (curV && curV.paused && curV.getAttribute('src')) shPlayVideo(curSlide, curV, curIt, { force: true });
        }
      }
    } else if (SH.items.length && S.tab === 'shorts') {
      const firstSlide = SH.feedEl && SH.feedEl.querySelector('.fyp-slide[data-idx="0"]');
      if (firstSlide && SH.items[0]) {
        SH.activeIdx = 0;
        if (shIsYtSlide(SH.items[0])) shPlayYtSlide(firstSlide, SH.items[0], 0, { force: true });
        else {
          const fv = firstSlide.querySelector('video');
          if (fv && !fv.getAttribute('src')) shPlayVideo(firstSlide, fv, SH.items[0], { force: true });
        }
      }
    }
  }

  function setTab(t) {
    if (S.tab === 'shorts' && t !== 'shorts') shDestroyYt(), shPauseAll();
    S.tab = t;
    const appBox = $('#app');
    if (appBox) appBox.classList.toggle('sh-full', t === 'shorts');
    ['home', 'shorts', 'lib', 'me'].forEach((k) => { const el = $('#v-' + k); if (el) el.classList.toggle('hide', k !== t); });
    $$('.nav').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    renderTop(); renderChips();
    if (t === 'home') renderHome();
    else if (t === 'shorts') {
      try { if (typeof AF === 'object' && AF) AF.pause(null, { reason: 'tab-switch-shorts' }); else syncPause(); } catch (e) {}
      renderShorts();
    }
    else if (t === 'lib') renderLib();
    else renderMe();
    $('#views').scrollTop = 0;
  }
  function extractYtId(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const p = (typeof parseExternalVideoLink === 'function') ? parseExternalVideoLink(s) : null;
    if (p && p.platform === 'youtube' && (p.kind === 'video' || p.kind === 'short' || p.kind === 'live') && /^[A-Za-z0-9_-]{11}$/.test(p.id)) {
      return p.id;
    }
    const m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch(?:_popup)?\?(?:.*&)?vi?=|shorts\/|live\/|embed\/|v\/|e\/|vi\/|reel\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i);
    return m ? m[1] : '';
  }
  function smSafeDecode(v) {
    try { return decodeURIComponent(String(v || '').replace(/\+/g, ' ')); } catch (e) { return String(v || ''); }
  }
  function smSplitUrl(raw) {
    const s = String(raw || '').trim();
    const m = /^(https?):\/\/([^/?#@\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?(#.*)?$/i.exec(s);
    if (!m) return null;
    const hostPort = m[2].toLowerCase();
    const host = hostPort.replace(/:\d+$/, '');
    if (!host || host === 'localhost' || /\.local$|\.internal$/i.test(host) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.indexOf(':') >= 0) return null;
    const pathname = m[3] || '/';
    const search = m[4] || '';
    const params = {};
    if (search.length > 1) {
      const pairs = search.slice(1).split('&');
      for (let i = 0; i < pairs.length; i++) {
        const kv = pairs[i];
        if (!kv) continue;
        const eq = kv.indexOf('=');
        const k = smSafeDecode(eq >= 0 ? kv.slice(0, eq) : kv).toLowerCase();
        const v = smSafeDecode(eq >= 0 ? kv.slice(eq + 1) : '');
        if (k && !(k in params)) params[k] = v;
      }
    }
    return { proto: m[1].toLowerCase(), host, pathname, search, params, hash: m[5] || '', href: s };
  }
  function smIsYtHost(h) {
    return h === 'youtu.be' || h === 'www.youtu.be' || h === 'youtube.com' || h.endsWith('.youtube.com') || h === 'youtube-nocookie.com' || h === 'www.youtube-nocookie.com';
  }
  function smIsFbHost(h) {
    return /^(?:www\.|m\.|mbasic\.|web\.|touch\.|mobile\.|business\.|d\.|x\.|free\.|mtouch\.|upload\.|l\.|lm\.|[a-z]{2}(?:-[a-z]{2})?\.)?facebook\.com$/.test(h) || h === 'fb.watch' || h === 'www.fb.watch' || h === 'fb.gg' || h === 'www.fb.gg' || h === 'fb.me' || h === 'www.fb.me';
  }
  function smIsIgHost(h) {
    return /^(?:www\.|m\.)?(?:instagram\.com|instagr\.am|ddinstagram\.com|kkinstagram\.com|vxinstagram\.com)$/.test(h);
  }
  function parseExternalVideoLink(raw) {
    let s = String(raw || '').trim();
    if (!s || s.length > 2048) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) {
      return { platform: 'youtube', kind: 'video', id: s, url: 'https://www.youtube.com/watch?v=' + s, canonicalUrl: 'https://www.youtube.com/watch?v=' + s };
    }
    if (/^(?:javascript|data|vbscript|file|blob):/i.test(s)) return null;
    if (!/^https?:\/\//i.test(s)) {
      if (/^(?:www\.|m\.|mbasic\.|web\.|touch\.|mobile\.|business\.|music\.|gaming\.|studio\.|kids\.|tv\.|l\.|lm\.|dd|kk|vx|[a-z]{2}(?:-[a-z]{2})?\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be|facebook\.com|fb\.watch|fb\.gg|fb\.me|instagram\.com|instagr\.am|ddinstagram\.com|kkinstagram\.com|vxinstagram\.com)\//i.test(s)) {
        s = 'https://' + s;
      } else {
        return null;
      }
    }
    let u = null;
    for (let hop = 0; hop < 3; hop++) {
      u = smSplitUrl(s);
      if (!u) return null;
      const h = u.host, p = u.pathname, qp = u.params;
      if ((h === 'l.facebook.com' || h === 'lm.facebook.com') && /^\/l\.php$/i.test(p) && qp.u) { s = qp.u; continue; }
      if (smIsFbHost(h) && /^\/plugins\/video\.php$/i.test(p) && qp.href) { s = qp.href; continue; }
      if (smIsYtHost(h) && /^\/attribution_link$/i.test(p) && qp.u) { s = qp.u.charAt(0) === '/' ? 'https://www.youtube.com' + qp.u : qp.u; continue; }
      if (smIsYtHost(h) && /^\/redirect$/i.test(p) && qp.q) { s = qp.q; continue; }
      if (smIsYtHost(h) && /^\/oembed$/i.test(p) && qp.url) { s = qp.url; continue; }
      break;
    }
    if (!u) return null;
    const h = u.host, p = u.pathname, qp = u.params;
    // 1. YouTube (all formats)
    if (smIsYtHost(h)) {
      let ytId = '';
      if (h === 'youtu.be' || h === 'www.youtu.be') {
        const seg = p.split('/').filter(Boolean)[0] || '';
        if (/^[A-Za-z0-9_-]{11}$/.test(seg)) ytId = seg;
      } else {
        const vp = qp.v || qp.vi || '';
        if (/^[A-Za-z0-9_-]{11}$/.test(vp)) ytId = vp;
        else {
          const ym = /^\/(?:shorts|live|embed|v|e|vi|reel|watch)\/([A-Za-z0-9_-]{11})(?:\/|$)/i.exec(p);
          if (ym) ytId = ym[1];
        }
      }
      if (ytId) {
        return {
          platform: 'youtube',
          kind: /^\/shorts\//i.test(p) ? 'short' : (/^\/live\//i.test(p) ? 'live' : 'video'),
          id: ytId,
          listId: qp.list || '',
          url: 'https://www.youtube.com/watch?v=' + ytId,
          canonicalUrl: 'https://www.youtube.com/watch?v=' + ytId,
        };
      }
      if (/^\/playlist\/?$/i.test(p) && qp.list) {
        const listId = qp.list.replace(/[^A-Za-z0-9_-]/g, '');
        if (listId) return { platform: 'youtube', kind: 'playlist', id: listId, listId, url: 'https://www.youtube.com/playlist?list=' + listId, canonicalUrl: 'https://www.youtube.com/playlist?list=' + listId };
      }
      const cm = /^\/clip\/([A-Za-z0-9_-]{8,64})/i.exec(p);
      if (cm) return { platform: 'youtube', kind: 'clip', id: cm[1], url: 'https://www.youtube.com/clip/' + cm[1], canonicalUrl: 'https://www.youtube.com/clip/' + cm[1] };
      if (/^\/(?:@[A-Za-z0-9._-]+|channel\/[A-Za-z0-9_-]+|c\/[^/]+|user\/[^/]+)\/?/i.test(p)) {
        return { platform: 'youtube', kind: 'channel', id: p.replace(/^\/+|\/+$/g, ''), url: 'https://www.youtube.com' + p, canonicalUrl: 'https://www.youtube.com' + p };
      }
      if (/^\/results\/?$/i.test(p) && qp.search_query) {
        return { platform: 'youtube', kind: 'search', id: '', query: qp.search_query, url: u.href, canonicalUrl: u.href };
      }
      return null;
    }
    // 2. Facebook (33 verified video/reel/watch/share/story formats)
    if (smIsFbHost(h)) {
      let fm;
      if (h === 'fb.watch' || h === 'www.fb.watch') {
        fm = /^\/([A-Za-z0-9_-]{3,40})\/?$/i.exec(p);
        return fm ? { platform: 'facebook', kind: 'watch', id: fm[1], url: 'https://fb.watch/' + fm[1] + '/', canonicalUrl: 'https://fb.watch/' + fm[1] + '/' } : null;
      }
      if (h === 'fb.gg' || h === 'www.fb.gg') {
        fm = /^\/v\/([A-Za-z0-9_-]{3,60})\/?$/i.exec(p);
        return fm ? { platform: 'facebook', kind: 'gaming', id: fm[1], url: 'https://fb.gg/v/' + fm[1] + '/', canonicalUrl: 'https://fb.gg/v/' + fm[1] + '/' } : null;
      }
      if (h === 'fb.me' || h === 'www.fb.me') {
        fm = /^\/([A-Za-z0-9._-]{3,60})\/?$/i.exec(p);
        return fm ? { platform: 'facebook', kind: 'short', id: fm[1], url: 'https://fb.me/' + fm[1], canonicalUrl: 'https://fb.me/' + fm[1] } : null;
      }
      if (/^\/watch(?:\/live)?\/?$/i.test(p) && (qp.v || qp.video_id)) {
        const vid = String(qp.v || qp.video_id).replace(/[^A-Za-z0-9_-]/g, '');
        if (vid) return { platform: 'facebook', kind: /\/live/i.test(p) ? 'live' : 'watch', id: vid, url: 'https://www.facebook.com/watch/?v=' + vid, canonicalUrl: 'https://www.facebook.com/watch/?v=' + vid };
      }
      if ((fm = /^\/(?:reel|reels)\/(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'reel', id: fm[1], url: 'https://www.facebook.com/reel/' + fm[1] + '/', canonicalUrl: 'https://www.facebook.com/reel/' + fm[1] + '/' };
      }
      if ((fm = /^\/share\/(?:([vrp])\/)?([A-Za-z0-9_-]{4,64})\/?$/i.exec(p))) {
        const sub = fm[1] ? fm[1].toLowerCase() + '/' : '';
        return { platform: 'facebook', kind: fm[1] === 'r' ? 'reel' : 'share', id: fm[2], url: 'https://www.facebook.com/share/' + sub + fm[2] + '/', canonicalUrl: 'https://www.facebook.com/share/' + sub + fm[2] + '/' };
      }
      if ((fm = /^\/(?:[^/]+)\/videos\/(?:vb\.[^/]+\/)?(?:[^/]+\/)?(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'video', id: fm[1], url: 'https://www.facebook.com' + p, canonicalUrl: 'https://www.facebook.com' + p };
      }
      if ((fm = /^\/(?:[^/]+)\/reels\/(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'reel', id: fm[1], url: 'https://www.facebook.com/reel/' + fm[1] + '/', canonicalUrl: 'https://www.facebook.com/reel/' + fm[1] + '/' };
      }
      if ((fm = /^\/groups\/([^/]+)\/(?:videos|posts|permalink)\/([A-Za-z0-9_-]{5,64})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'group-video', id: fm[2], url: 'https://www.facebook.com' + p, canonicalUrl: 'https://www.facebook.com' + p };
      }
      if ((fm = /^\/([^/]+)\/posts\/([A-Za-z0-9_-]{5,80})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'post', id: fm[2], url: 'https://www.facebook.com' + p, canonicalUrl: 'https://www.facebook.com' + p };
      }
      if (/^\/video\.php$/i.test(p) && (qp.v || qp.id)) {
        const vid = String(qp.v || qp.id).replace(/[^A-Za-z0-9_-]/g, '');
        if (vid) return { platform: 'facebook', kind: 'video', id: vid, url: 'https://www.facebook.com/watch/?v=' + vid, canonicalUrl: 'https://www.facebook.com/watch/?v=' + vid };
      }
      if (/^\/video\/embed\/?$/i.test(p) && qp.video_id) {
        const vid = String(qp.video_id).replace(/[^A-Za-z0-9_-]/g, '');
        if (vid) return { platform: 'facebook', kind: 'embed', id: vid, url: 'https://www.facebook.com/watch/?v=' + vid, canonicalUrl: 'https://www.facebook.com/watch/?v=' + vid };
      }
      if (/^\/(?:story|permalink)\.php$/i.test(p) && qp.story_fbid) {
        const sid = String(qp.story_fbid).replace(/[^A-Za-z0-9_-]/g, '');
        const oid = String(qp.id || '').replace(/[^A-Za-z0-9_-]/g, '');
        const can = 'https://www.facebook.com' + p + '?story_fbid=' + sid + (oid ? '&id=' + oid : '');
        return { platform: 'facebook', kind: 'story', id: sid, url: can, canonicalUrl: can };
      }
      if (/^\/photo(?:\.php)?\/?$/i.test(p) && qp.fbid) {
        const fbid = String(qp.fbid).replace(/[^A-Za-z0-9_-]/g, '');
        if (fbid) return { platform: 'facebook', kind: 'photo', id: fbid, url: 'https://www.facebook.com/photo/?fbid=' + fbid, canonicalUrl: 'https://www.facebook.com/photo/?fbid=' + fbid };
      }
      if ((fm = /^\/live\/(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'facebook', kind: 'live', id: fm[1], url: 'https://www.facebook.com/watch/live/?v=' + fm[1], canonicalUrl: 'https://www.facebook.com/watch/live/?v=' + fm[1] };
      }
      if (/^\/profile\.php$/i.test(p) && qp.v) {
        const vid = String(qp.v).replace(/[^A-Za-z0-9_-]/g, '');
        if (vid) return { platform: 'facebook', kind: 'video', id: vid, url: 'https://www.facebook.com/watch/?v=' + vid, canonicalUrl: 'https://www.facebook.com/watch/?v=' + vid };
      }
      return null;
    }
    // 4. Instagram (12 verified video/reel/tv/share/story formats)
    if (smIsIgHost(h)) {
      let im;
      if ((im = /^\/(?:reel|reels)\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
        return { platform: 'instagram', kind: 'reel', id: im[1], url: 'https://www.instagram.com/reel/' + im[1] + '/', canonicalUrl: 'https://www.instagram.com/reel/' + im[1] + '/' };
      }
      if ((im = /^\/p\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
        return { platform: 'instagram', kind: 'post', id: im[1], url: 'https://www.instagram.com/p/' + im[1] + '/', canonicalUrl: 'https://www.instagram.com/p/' + im[1] + '/' };
      }
      if ((im = /^\/tv\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
        return { platform: 'instagram', kind: 'tv', id: im[1], url: 'https://www.instagram.com/tv/' + im[1] + '/', canonicalUrl: 'https://www.instagram.com/tv/' + im[1] + '/' };
      }
      if ((im = /^\/share\/(?:(reel|p)\/)?([A-Za-z0-9_-]{5,64})\/?$/i.exec(p))) {
        const sub = im[1] ? im[1].toLowerCase() + '/' : '';
        return { platform: 'instagram', kind: im[1] === 'reel' ? 'reel' : 'share', id: im[2], url: 'https://www.instagram.com/share/' + sub + im[2] + '/', canonicalUrl: 'https://www.instagram.com/share/' + sub + im[2] + '/' };
      }
      if ((im = /^\/([A-Za-z0-9._]{1,35})\/(reel|p)\/([A-Za-z0-9_-]{5,40})(?:\/embed)?\/?$/i.exec(p))) {
        const kind = im[2].toLowerCase();
        return { platform: 'instagram', kind, id: im[3], url: 'https://www.instagram.com/' + im[1] + '/' + kind + '/' + im[3] + '/', canonicalUrl: 'https://www.instagram.com/' + kind + '/' + im[3] + '/' };
      }
      if ((im = /^\/stories\/([A-Za-z0-9._]{1,35})\/(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'instagram', kind: 'story', id: im[2], url: 'https://www.instagram.com/stories/' + im[1] + '/' + im[2] + '/', canonicalUrl: 'https://www.instagram.com/stories/' + im[1] + '/' + im[2] + '/' };
      }
      if ((im = /^\/reels\/audio\/(\d{5,30})\/?$/i.exec(p))) {
        return { platform: 'instagram', kind: 'audio', id: im[1], url: 'https://www.instagram.com/reels/audio/' + im[1] + '/', canonicalUrl: 'https://www.instagram.com/reels/audio/' + im[1] + '/' };
      }
      return null;
    }
    return null;
  }
  function parseDurSec(v) {
    if (typeof v === 'number' && isFinite(v)) return Math.max(0, Math.floor(v));
    const s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    if (/^\d+(?:\.\d+)?$/.test(s)) return Math.max(0, Math.floor(Number(s)));
    const parts = s.split(':').map((p) => Number(p));
    if (parts.length >= 2 && parts.length <= 3 && parts.every((n) => isFinite(n) && n >= 0)) {
      return parts.reduce((acc, n) => acc * 60 + Math.floor(n), 0);
    }
    return 0;
  }
  function routeSocialVideoLink(raw) {
    const parsed = parseExternalVideoLink(raw);
    if (!parsed || !parsed.platform) return null;
    return Object.assign({ verified: true }, parsed);
  }
  function normYtTrack(x) {
    if (!x || typeof x !== 'object') return null;
    const id = extractYtId(x.id || x.videoId || x.ytId || x.url || x.link || '');
    if (!id) return null;
    const title = String(x.title || x.name || ('YouTube Video (' + id + ')')).trim();
    const channel = String(x.channel || x.author || x.channelTitle || x.uploader || x.owner || 'YouTube').trim();
    const duration = parseDurSec(x.duration != null ? x.duration : (x.durationSeconds != null ? x.durationSeconds : (x.lengthSeconds != null ? x.lengthSeconds : x.durationText)));
    return Object.assign({}, x, { id, title, channel, duration });
  }
  function normSearchList(j) {
    const raw = Array.isArray(j) ? j : (Array.isArray(j && j.results) ? j.results : (Array.isArray(j && j.items) ? j.items : (Array.isArray(j && j.videos) ? j.videos : [])));
    const seen = new Set();
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const t = normYtTrack(raw[i]);
      if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
    }
    return out;
  }
  let searchSeq = 0, searchAC = null;
  let _homeSilentBusy = false;
  async function refreshHomeSilent() {
    if (_homeSilentBusy || S.q || S.chip || S.loading || S.tab !== 'home') return;
    _homeSilentBusy = true;
    try {
      const ex = (Array.isArray(S.results) && S.results.length) ? '&exclude=' + enc(S.results.map((x) => x.id).slice(-120).join(',')) : '';
      const j = await api('/api/feed/remix?limit=' + S.lim + '&fresh=1' + ex);
      const list = normSearchList(j);
      if (list.length && !S.q && !S.chip && S.tab === 'home') {
        S.results = list.slice(0, 100);
        S.hasMore = list.length >= S.lim && S.lim < 100;
        LS.set('at_home_cache', S.results.slice(0, 40).map(slim));
        const vw = document.getElementById('views');
        if (!vw || vw.scrollTop < 120) renderHome();
      }
    } catch (e) {} finally { _homeSilentBusy = false; }
  }
  async function search(q, home, more) {
    q = String(q || '').trim(); if (!q) return;
    const seq = ++searchSeq;
    if (searchAC) { try { searchAC.abort(); } catch (e) {} searchAC = null; }
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    searchAC = ac;
    if (!more) {
      S.lim = BOOT.limit; S.hasMore = false;
      try {
        const vw = (typeof $ === 'function' ? $('#views') : null) || (typeof document !== 'undefined' ? document.getElementById('views') : null);
        if (vw) vw.scrollTop = 0;
      } catch (e) {}
    }
    S.q = home ? '' : q; S.lastQ = q; if (!home) S.chip = '';
    if (!more) { S.loading = true; S.err = ''; }
    if (!home && !more && typeof openSocialLinkInApp === 'function') {
      const ext = parseExternalVideoLink(q);
      if (ext && (ext.platform === 'facebook' || ext.platform === 'instagram' || (ext.platform === 'youtube' && ext.kind === 'short'))) {
        if (searchAC) { try { searchAC.abort(); } catch (e) {} searchAC = null; }
        S.loading = false;
        openSocialLinkInApp(ext.canonicalUrl || ext.url);
        return;
      }
    }
    if (S.tab !== 'home') setTab('home'); else { renderTop(); renderChips(); renderHome(); }
    const ytId = !home ? extractYtId(q) : '';
    const apiQ = ytId ? ytId : q;
    const prevLen = more ? S.results.length : 0;
    try {
      // Use 50-category remix feed on Home ("All"), with automatic fallback to /api/search
      const useRemix = Boolean(home && !S.chip);
      const exIds = (useRemix && S.results.length && (more || !S.q)) ? '&exclude=' + enc(S.results.map((x) => x.id).slice(-120).join(',')) : '';
      let j = null;
      let list = [];
      if (useRemix) {
        try {
          j = await api('/api/feed/remix?limit=' + S.lim + (more ? '' : '&fresh=1') + exIds, null, ac ? { signal: ac.signal } : undefined);
          list = normSearchList(j);
        } catch (remixErr) {
          if (remixErr && remixErr.name === 'AbortError') return;
          if (!more) {
            j = await api('/api/search?q=' + enc(q) + '&limit=' + S.lim, null, ac ? { signal: ac.signal } : undefined);
            list = normSearchList(j);
          } else {
            throw remixErr;
          }
        }
        if (!list.length && !more) {
          j = await api('/api/search?q=' + enc(q) + '&limit=' + S.lim, null, ac ? { signal: ac.signal } : undefined);
          list = normSearchList(j);
        }
      } else {
        j = await api('/api/search?q=' + enc(apiQ) + '&limit=' + S.lim, null, ac ? { signal: ac.signal } : undefined);
        list = normSearchList(j);
      }
      if (seq !== searchSeq) return;
      if (!list.length && ytId && !more) {
        list = [{ id: ytId, title: 'YouTube Video (' + ytId + ')', channel: 'YouTube', duration: 0 }];
      }
      if (more) {
        const seen = new Set(S.results.map((r) => r.id));
        const merged = S.results.concat(list.filter((x) => !seen.has(x.id))).slice(0, 100);
        S.results = merged;
        S.hasMore = (j && typeof j.hasMore === 'boolean') ? j.hasMore : (merged.length > prevLen && merged.length < 100);
      } else {
        S.results = list.slice(0, 100);
        S.hasMore = (j && typeof j.hasMore === 'boolean') ? j.hasMore : (list.length >= S.lim && S.lim < 100);
      }
      if (home && !S.chip && S.results.length) {
        LS.set('at_home_cache', S.results.slice(0, 40).map(slim));
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      if (seq !== searchSeq) return;
      if (!more && ytId) {
        S.results = [{ id: ytId, title: 'YouTube Video (' + ytId + ')', channel: 'YouTube', duration: 0 }];
        S.err = '';
        S.hasMore = false;
      } else if (more) {
        toast((e && e.message) || 'Could not load more results');
      } else {
        S.err = (e && e.message) || 'Search failed';
        S.results = [];
        S.hasMore = false;
      }
    }
    if (seq === searchSeq) {
      if (searchAC === ac) searchAC = null;
      S.loading = false;
      if (S.tab === 'home') {
        renderHome();
        if (!more) {
          try {
            const vw = (typeof $ === 'function' ? $('#views') : null) || (typeof document !== 'undefined' ? document.getElementById('views') : null);
            if (vw) vw.scrollTop = 0;
          } catch (e) {}
        }
      }
    }
  }
  let SP = null, sugT, sugSeq = 0, sugAC = null;
  function cancelSugReq() {
    clearTimeout(sugT);
    sugSeq++;
    if (sugAC) { try { sugAC.abort(); } catch (e) {} sugAC = null; }
  }
  function renderSug(list, recent) {
    const box = $('#spl'); if (!box) return;
    if (!S.sug) { box.innerHTML = ''; return; }
    box.innerHTML = list.map((s) => '<div class="sg" data-x="sugpick" data-q="' + esc(s) + '"><span style="display:flex">' + ic(recent ? 'clock' : 'search', 22) + '</span><span class="t">' + esc(s) + '</span><button class="ib" data-x="sugfill" data-q="' + esc(s) + '" aria-label="Use this text">' + ic('nw', 20) + '</button></div>').join('');
  }
  function openSearch() {
    if (SP) return;
    const w = document.createElement('div'); w.className = 'spw';
    w.innerHTML = '<div class="sph"><button type="button" class="ib" data-x="spback" aria-label="Back">' + ic('back') + '</button><form class="sph-form" role="search" action="#"><div class="sph-box"><input id="q" type="search" placeholder="Search ' + esc(BOOT.app) + ' or paste YouTube link" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" aria-label="Search videos"><button type="button" class="sph-clr" id="qclr" data-x="spclear" aria-label="Clear search" hidden>' + ic('close', 18) + '</button></div><button type="submit" class="sph-go" aria-label="Search">' + ic('search', 20) + '</button></form></div><div class="spl" id="spl"></div>';
    document.body.appendChild(w);
    const rec = pushLayer(() => { cancelSugReq(); SP = null; w.remove(); });
    SP = { el: w, rec };
    const form = w.querySelector('.sph-form');
    const inp = w.querySelector('#q');
    const clr = w.querySelector('#qclr');
    const syncClr = () => { if (clr) clr.hidden = !inp.value; };
    inp.value = S.q || '';
    syncClr();
    if (S.sug) {
      if (inp.value.trim()) { setTimeout(() => { if (SP && inp.isConnected) inp.dispatchEvent(new Event('input')); }, 20); }
      else renderSug(S.rs, true);
    }
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submitSearch(inp.value); });
    inp.addEventListener('input', () => {
      syncClr();
      cancelSugReq();
      if (!S.sug) { const box = $('#spl'); if (box) box.innerHTML = ''; return; }
      const v = inp.value.trim();
      if (!v) { renderSug(S.rs, true); return; }
      const reqSeq = ++sugSeq;
      sugT = setTimeout(async () => {
        if (!S.sug || !SP || reqSeq !== sugSeq) return;
        const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        sugAC = ac;
        try {
          const j = await api('/api/suggest?q=' + enc(v), null, ac ? { signal: ac.signal } : undefined);
          if (sugAC === ac) sugAC = null;
          if (!S.sug || !SP || reqSeq !== sugSeq || inp.value.trim() !== v) return;
          const items = Array.isArray(j) ? j : (Array.isArray(j && j.suggestions) ? j.suggestions : []);
          renderSug(items, false);
        } catch (e) {
          if (sugAC === ac) sugAC = null;
        }
      }, 180);
    });
    inp.addEventListener('search', () => { syncClr(); if (!inp.value.trim() && S.sug) renderSug(S.rs, true); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submitSearch(inp.value); } });
    const spl = w.querySelector('#spl');
    if (spl) {
      let spY = 0;
      spl.addEventListener('touchstart', (e) => { spY = (e.touches && e.touches[0]) ? e.touches[0].clientY : 0; }, { passive: true });
      spl.addEventListener('touchmove', (e) => { if (spY && e.touches && e.touches[0] && e.touches[0].clientY - spY > 60) { spY = 0; inp.blur(); } }, { passive: true });
      spl.addEventListener('click', (e) => { if (!e.target.closest('.sg,button')) inp.blur(); });
    }
    inp.focus(); inp.select();
  }
  function submitSearch(q) {
    q = String(q || '').trim(); if (!q) return;
    cancelSugReq();
    S.rs = [q].concat(S.rs.filter((x) => x !== q)).slice(0, 8); LS.set('at_rs', S.rs);
    if (SP) dropLayer(SP.rec);
    const parsed = parseExternalVideoLink(q);
    if (parsed && (parsed.platform === 'facebook' || parsed.platform === 'instagram' || (parsed.platform === 'youtube' && parsed.kind === 'short')) && typeof openSocialLinkInApp === 'function') {
      openSocialLinkInApp(parsed.canonicalUrl || parsed.url);
      return;
    }
    search(q, false);
  }

  function createAudioFocusManager(env) {
    env = env || {};
    let seq = 0;
    let current = null;
    const owners = Object.create(null);
    const instanceId = String(env.instanceId || ('at_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36)));
    let bc = null;

    function callSafe(fn, a, b) {
      if (typeof fn !== 'function') return;
      try { fn(a, b); } catch (e) {}
    }

    function yieldAllFromRemote() {
      const prev = current;
      const keys = Object.keys(owners);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const h = owners[k];
        if (h && typeof h.onLoseFocus === 'function') callSafe(h.onLoseFocus, 'remote-focus', 'remote');
        else if (h && typeof h.onPause === 'function') callSafe(h.onPause, 'remote-focus', 'remote');
      }
      if (prev) {
        callSafe(env.suspendAudioContext, prev.owner, 'remote-focus');
        if (current) {
          current.state = 'paused';
          syncMediaSessionState('paused', current.meta);
        }
      }
    }

    function ensureBc() {
      if (bc || env.broadcastChannel === false) return bc;
      try {
        if (typeof env.createBroadcastChannel === 'function') bc = env.createBroadcastChannel('at_audio_focus_v1');
        else if (typeof BroadcastChannel === 'function') bc = new BroadcastChannel('at_audio_focus_v1');
        if (bc) {
          bc.onmessage = (ev) => {
            const d = ev && ev.data;
            if (!d || d.type !== 'claim' || d.instanceId === instanceId) return;
            yieldAllFromRemote();
          };
        }
      } catch (e) { bc = null; }
      return bc;
    }

    function broadcastClaim(owner, sourceId, streamKey, kind) {
      const ch = ensureBc();
      if (!ch) return;
      try {
        ch.postMessage({ type: 'claim', instanceId, owner, sourceId, streamKey, kind, ts: Date.now() });
      } catch (e) {}
    }

    function setOsAudioSession() {
      try {
        const nav = env.navigator || (typeof navigator !== 'undefined' ? navigator : null);
        if (nav && nav.audioSession) {
          nav.audioSession.type = 'playback';
        }
      } catch (e) {}
    }

    function syncMediaSessionState(state, meta) {
      if (typeof env.syncMediaSession === 'function') {
        try { env.syncMediaSession(state, meta, current); } catch (e) {}
      }
    }

    function registerOwner(name, handlers) {
      if (!name) return;
      owners[name] = Object.assign({}, owners[name] || {}, handlers || {});
    }

    function stopOtherOwners(exceptOwner, reason) {
      const keys = Object.keys(owners);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === exceptOwner) continue;
        const h = owners[k];
        if (h && typeof h.onLoseFocus === 'function') {
          callSafe(h.onLoseFocus, reason || 'focus-taken', exceptOwner);
        } else if (h && typeof h.onPause === 'function') {
          callSafe(h.onPause, reason || 'focus-taken', exceptOwner);
        }
      }
    }

    function requestFocus(req) {
      req = req || {};
      const owner = String(req.owner || '');
      if (!owner) return { granted: false, duplicate: false, token: 0 };
      const sourceId = req.sourceId != null ? String(req.sourceId) : '';
      const streamKey = req.streamKey != null ? String(req.streamKey) : sourceId;
      const kind = req.kind === 'video' ? 'video' : 'audio';

      if (req.onPause || req.onStop || req.onCleanup || req.onLoseFocus) {
        registerOwner(owner, {
          onPause: req.onPause || (owners[owner] && owners[owner].onPause),
          onStop: req.onStop || (owners[owner] && owners[owner].onStop),
          onCleanup: req.onCleanup || (owners[owner] && owners[owner].onCleanup),
          onLoseFocus: req.onLoseFocus || (owners[owner] && owners[owner].onLoseFocus),
        });
      }

      if (
        !req.force &&
        current &&
        current.owner === owner &&
        current.sourceId === sourceId &&
        current.streamKey === streamKey &&
        current.kind === kind &&
        (current.state === 'acquiring' || current.state === 'playing')
      ) {
        return { granted: true, duplicate: true, token: current.token };
      }

      const prev = current;
      if (prev) {
        if (prev.owner !== owner) {
          const ph = owners[prev.owner];
          if (ph && typeof ph.onLoseFocus === 'function') callSafe(ph.onLoseFocus, 'focus-taken', owner);
          else if (ph && typeof ph.onPause === 'function') callSafe(ph.onPause, 'focus-taken', owner);
          callSafe(env.suspendAudioContext, prev.owner, owner);
        } else if (req.stopSameOwner && (prev.sourceId !== sourceId || prev.streamKey !== streamKey)) {
          const ph = owners[owner];
          if (ph && typeof ph.onStop === 'function') callSafe(ph.onStop, 'replaced', owner);
        }
      }

      stopOtherOwners(owner, 'focus-taken');

      const token = ++seq;
      current = {
        owner,
        sourceId,
        streamKey,
        kind,
        token,
        state: 'acquiring',
        backgroundAllowed: req.backgroundAllowed,
        meta: req.meta || null,
      };

      setOsAudioSession();
      if (owner === 'main-player' || req.resumeAudioContext) {
        callSafe(env.resumeAudioContext, owner);
      }
      syncMediaSessionState(req.initialState || 'paused', req.meta || null);
      if (!req.fromBroadcast) broadcastClaim(owner, sourceId, streamKey, kind);
      return { granted: true, duplicate: false, token };
    }

    function markPlaying(owner, token, opts) {
      opts = opts || {};
      if (!current || current.owner !== owner || (token != null && current.token !== token)) {
        callSafe(opts.onStalePause);
        return false;
      }
      current.state = 'playing';
      if (opts.kind) current.kind = opts.kind === 'video' ? 'video' : 'audio';
      if (opts.meta) current.meta = opts.meta;
      if (opts.backgroundAllowed !== undefined) current.backgroundAllowed = opts.backgroundAllowed;
      setOsAudioSession();
      if (owner === 'main-player') callSafe(env.resumeAudioContext, owner);
      syncMediaSessionState('playing', current.meta);
      return true;
    }

    function markPaused(owner, token, opts) {
      opts = opts || {};
      if (!current || current.owner !== owner) return false;
      if (token != null && current.token !== token) return false;
      current.state = 'paused';
      callSafe(env.suspendAudioContext, owner, opts.reason || 'paused');
      syncMediaSessionState('paused', current.meta);
      return true;
    }

    function pause(owner, opts) {
      opts = opts || {};
      const targetOwner = owner || (current && current.owner);
      if (!targetOwner) return false;
      const h = owners[targetOwner];
      if (h && typeof h.onPause === 'function') callSafe(h.onPause, opts.reason || 'pause');
      if (current && current.owner === targetOwner) {
        current.state = 'paused';
        callSafe(env.suspendAudioContext, targetOwner, opts.reason || 'pause');
        syncMediaSessionState('paused', current.meta);
      }
      return true;
    }

    function release(owner, token, opts) {
      opts = opts || {};
      if (!owner) return false;
      const h = owners[owner];
      if (current && current.owner === owner && (token == null || current.token === token)) {
        const prevMeta = current.meta;
        if (opts.cleanup !== false && h && typeof h.onCleanup === 'function') {
          callSafe(h.onCleanup, opts.reason || 'release');
        }
        current = null;
        callSafe(env.suspendAudioContext, owner, opts.reason || 'release');
        syncMediaSessionState('none', opts.clearMeta ? null : prevMeta);
        return true;
      }
      return false;
    }

    function fail(owner, token, opts) {
      opts = opts || {};
      if (!owner) return false;
      const h = owners[owner];
      if (h && typeof h.onCleanup === 'function') callSafe(h.onCleanup, opts.reason || 'error');
      else if (h && typeof h.onStop === 'function') callSafe(h.onStop, opts.reason || 'error');
      return release(owner, token, {
        clearMeta: opts.clearMeta !== false,
        reason: opts.reason || 'error',
        cleanup: false,
      });
    }

    function handleVisibilityChange(hidden) {
      if (!hidden || !current) return { action: 'none' };
      if (current.state !== 'playing' && current.state !== 'acquiring') return { action: 'none' };
      const allowBg = typeof env.isBackgroundAllowed === 'function'
        ? !!env.isBackgroundAllowed(current)
        : (typeof current.backgroundAllowed === 'function' ? !!current.backgroundAllowed(current) : !!current.backgroundAllowed);
      if (allowBg) return { action: 'continue-background', owner: current.owner };
      pause(current.owner, { reason: 'background' });
      return { action: 'paused-background', owner: current.owner };
    }

    function getState() {
      return current ? Object.assign({}, current) : null;
    }

    function getToken() {
      return current ? current.token : 0;
    }

    ensureBc();

    return {
      registerOwner,
      requestFocus,
      markPlaying,
      markPaused,
      pause,
      release,
      fail,
      handleVisibilityChange,
      getState,
      getToken,
    };
  }

  function suspendFxCtx() {
    if (typeof FX === 'object' && FX && FX.ctx && FX.ctx.state === 'running') {
      try { FX.ctx.suspend().catch(() => {}); } catch (e) {}
    }
  }
  function resumeFxCtx() {
    if (typeof FX === 'object' && FX && FX.ctx && FX.ctx.state === 'suspended') {
      try { FX.ctx.resume().catch(() => {}); } catch (e) {}
    }
  }

  const AF = createAudioFocusManager({
    navigator: typeof navigator !== 'undefined' ? navigator : null,
    suspendAudioContext: (owner) => {
      if (!owner || owner === 'main-player') suspendFxCtx();
    },
    resumeAudioContext: (owner) => {
      if (owner === 'main-player') resumeFxCtx();
    },
    isBackgroundAllowed: (cur) => {
      if (!cur) return false;
      if (cur.owner === 'main-player') return S.mode === 'audio' || S.ps.away === 'audio' || S.ps.away === 'popup';
      if (cur.owner === 'chat-iframe') return cur.kind === 'audio' && S.ps.away !== 'pause';
      return false;
    },
    syncMediaSession: (state, meta, cur) => {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.playbackState = state || 'none';
        if (state === 'none' && !meta && (!cur || !S.cur)) {
          navigator.mediaSession.metadata = null;
        } else if (meta && (!cur || cur.owner !== 'main-player') && typeof MediaMetadata === 'function') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: meta.title || BOOT.app,
            artist: meta.artist || BOOT.app,
            album: BOOT.app,
            artwork: meta.artwork ? (typeof buildMediaArtwork === 'function' ? buildMediaArtwork(meta.artwork) : [{ src: meta.artwork, sizes: '480x360', type: 'image/jpeg' }]) : [],
          });
        }
      } catch (e) {}
    },
  });

  AF.registerOwner('main-player', {
    onLoseFocus: (reason, nextOwner) => {
      const fromChat = nextOwner === 'chat-iframe' || reason === 'chat-focus';
      syncPause(fromChat);
      suspendFxCtx();
    },
    onPause: (reason) => {
      syncPause(reason === 'chat-focus');
      suspendFxCtx();
    },
    onStop: () => {
      stopPlaybackSession(false);
      suspendFxCtx();
      document.body.classList.remove('playing', 'buffering');
      updPlayState();
    },
    onCleanup: () => {
      stopPlaybackSession(false);
      suspendFxCtx();
      document.body.classList.remove('playing', 'buffering');
      updPlayState();
    },
  });
  AF.registerOwner('youtube-shorts', {
    onLoseFocus: () => shPauseAll(true),
    onPause: () => shPauseAll(true),
    onStop: () => shDestroyYt(),
    onCleanup: () => shDestroyYt(),
  });
  AF.registerOwner('story-viewer', {
    onLoseFocus: () => {
      if (_stV && !_stV.paused && typeof _stV.togglePause === 'function') { _stV.togglePause(); return; }
      stStopAudio();
      $$('.st-viewer video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
    onPause: () => {
      if (_stV && !_stV.paused && typeof _stV.togglePause === 'function') { _stV.togglePause(); return; }
      stStopAudio();
      $$('.st-viewer video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
    onStop: () => { closeStoryViewer(true); },
    onCleanup: () => {
      stStopAudio();
      $$('.st-viewer video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
  });
  AF.registerOwner('story-creator', {
    onLoseFocus: () => {
      stStopAudio();
      $$('#stCreator video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
    onPause: () => {
      stStopAudio();
      $$('#stCreator video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
    onStop: () => {
      stStopAudio();
      $$('#stCreator video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
    onCleanup: () => {
      stStopAudio();
      $$('#stCreator video').forEach((v) => { try { v.pause(); } catch (e) {} });
    },
  });
  AF.registerOwner('chat-iframe', {
    onLoseFocus: (reason) => notifySingleSession(reason),
    onPause: (reason) => notifySingleSession(reason),
    onStop: (reason) => notifySingleSession(reason),
    onCleanup: (reason) => notifySingleSession(reason),
  });

  function applyAudioRouting() {
    if (S.useYt) { ytApplyAudio(); return; }
    const v = Math.max(0, Math.min(1, Number(S.vol) || 0));
    const m = !!S.muted || v === 0;
    if (S.dual) {
      A.muted = true; A.volume = 0;
      AU.muted = m; AU.volume = v;
    } else {
      AU.muted = true; AU.volume = 0;
      A.muted = m; A.volume = v;
    }
  }
  function applyPitch() {
    const v = !!S.ps.pitch;
    [A, AU].forEach((el) => {
      try { el.preservesPitch = v; el.webkitPreservesPitch = v; el.mozPreservesPitch = v; } catch (e) {}
    });
  }
  function syncRate(rate) {
    const r = rate != null ? rate : (S.held ? 2 : S.ps.speed);
    if (S.useYt) {
      if (YT_CTL.ready && YT_CTL.player) { try { YT_CTL.player.setPlaybackRate(r); } catch (e) {} }
      return;
    }
    A.defaultPlaybackRate = S.ps.speed; A.playbackRate = r;
    if (S.dual) { AU.defaultPlaybackRate = S.ps.speed; AU.playbackRate = r; }
  }
  function notifySingleSession(reason) {
    try {
      if (CH && CH.f && CH.f.contentWindow) {
        CH.f.contentWindow.postMessage({ atAudio: 'media-play', atFocus: { type: 'yield', reason: reason || 'focus-taken' } }, location.origin);
      }
    } catch (e) {}
  }
  function notifySingleSessionPause() {
    try {
      if (CH && CH.f && CH.f.contentWindow) {
        CH.f.contentWindow.postMessage({ atAudio: 'media-pause', atFocus: { type: 'parent-paused' } }, location.origin);
      }
    } catch (e) {}
  }
  function killCompanion(preserveState) {
    try { AU.pause(); } catch (e) {}
    if (AU._metaFn) { AU.removeEventListener('loadedmetadata', AU._metaFn); AU._metaFn = null; }
    if (AU.getAttribute('src')) { AU.removeAttribute('src'); try { AU.load(); } catch (e) {} }
    S.dual = false; S.auRetry = 0; S.buf.a = false;
    if (!preserveState) { S.syncHold = false; S.buf.v = false; S.actualH = 0; }
    applyAudioRouting();
  }
  function silenceCompetingMedia(keepYt) {
    try { if (typeof AF === 'object' && AF && S.cur) AF.requestFocus({ owner: 'main-player', sourceId: String(S.cur.id || ''), streamKey: String(S.cur.id || '') + ':' + S.mode, kind: S.mode === 'video' ? 'video' : 'audio', force: false }); } catch (e) {}
    try { if (typeof stStopAudio === 'function') stStopAudio(); } catch (e) {}
    try { if (typeof ST === 'object' && ST && ST.audio) { ST.audio.pause(); ST.audio.removeAttribute('src'); } } catch (e) {}
    try { if (typeof shDestroyYt === 'function') shDestroyYt(); } catch (e) {}
    $$('.st-viewer video, #stCreator video, #v-shorts video, #v-shorts audio.fyp-sep-audio').forEach((v) => { try { v.pause(); v.muted = true; } catch (e) {} });
    notifySingleSession();
    if (keepYt) {
      const prevReset = S.mediaResetting;
      S.mediaResetting = true;
      if (A._metaFn) { A.removeEventListener('loadedmetadata', A._metaFn); A._metaFn = null; }
      if (AU._metaFn) { AU.removeEventListener('loadedmetadata', AU._metaFn); AU._metaFn = null; }
      try { A.pause(); } catch (e) {}
      try { AU.pause(); } catch (e) {}
      A.muted = true; AU.muted = true;
      try { A.volume = 0; AU.volume = 0; } catch (e) {}
      if (A.getAttribute('src')) { A.removeAttribute('src'); try { A.load(); } catch (e) {} }
      if (AU.getAttribute('src')) { AU.removeAttribute('src'); try { AU.load(); } catch (e) {} }
      S.dual = false; S.buf.v = false; S.buf.a = false; S.syncHold = false; S.syncStarting = false;
      S.mediaResetting = prevReset;
    } else {
      YT_CTL.pending = null;
      YT_CTL.state = -1;
      if (YT_CTL.player) {
        try { YT_CTL.player.pauseVideo(); } catch (e) {}
        try { YT_CTL.player.stopVideo(); } catch (e) {}
        try { YT_CTL.player.mute(); } catch (e) {}
      }
      ytStopPoll();
    }
  }
  function stopPlaybackSession(keepToken, preserveYt) {
    if (!keepToken) startToken++;
    clearTimeout(S.awayT); S.awayT = null;
    clearTimeout(S.pf); S.pf = null;
    clearTimeout(S.skipT); S.skipT = null;
    cancelNext10();
    if (headAC) { try { headAC.abort(); } catch (e) {} headAC = null; }
    S.mediaResetting = true;
    S.wantPlay = false; S.syncHold = false; S.syncStarting = false;
    S.buf.v = false; S.buf.a = false;
    try { if (typeof stStopAudio === 'function') stStopAudio(); } catch (e) {}
    try { if (typeof ST === 'object' && ST && ST.audio) { ST.audio.pause(); ST.audio.removeAttribute('src'); } } catch (e) {}
    try { if (typeof shDestroyYt === 'function') shDestroyYt(); } catch (e) {}
    $$('.st-viewer video, #v-shorts video, #v-shorts audio.fyp-sep-audio').forEach((v) => { try { v.pause(); v.muted = true; } catch (e) {} });
    try { A.pause(); } catch (e) {}
    try { AU.pause(); } catch (e) {}
    if (A._metaFn) { A.removeEventListener('loadedmetadata', A._metaFn); A._metaFn = null; }
    if (AU._metaFn) { AU.removeEventListener('loadedmetadata', AU._metaFn); AU._metaFn = null; }
    A.muted = true; AU.muted = true;
    try { A.volume = 0; AU.volume = 0; } catch (e) {}
    if (A.getAttribute('src')) { A.removeAttribute('src'); try { A.load(); } catch (e) {} }
    if (AU.getAttribute('src')) { AU.removeAttribute('src'); try { AU.load(); } catch (e) {} }
    if (OFF.currentUrl) { revokeOfflineUrl(OFF.currentUrl); OFF.currentUrl = null; }
    ytStopPoll();
    clearTimeout(YT_CTL.qTimer); YT_CTL.qTimer = null;
    clearTimeout(YT_CTL.shieldTimer); YT_CTL.shieldTimer = null;
    ytClearBezelGuard();
    if (YT_CTL.host) { YT_CTL.host.classList.remove('yt-paused', 'yt-loading', 'yt-ended', 'yt-bg-audio'); }
    YT_CTL.pending = null; YT_CTL.curTime = 0; YT_CTL.duration = 0; YT_CTL._qAppliedFor = '';
    if (!preserveYt) {
      if (YT_CTL.player) {
        try { YT_CTL.player.pauseVideo(); } catch (e) {}
        try { YT_CTL.player.stopVideo(); } catch (e) {}
        try { YT_CTL.player.mute(); } catch (e) {}
      }
      YT_CTL.state = -1;
      S.useYt = false;
      syncYtBox();
    }
    S.dual = false; S.auRetry = 0; S.actualH = 0;
    applyAudioRouting();
    S.mediaResetting = false;
  }
  function attachMetaSeek(el, seekTo, token) {
    if (el._metaFn) { el.removeEventListener('loadedmetadata', el._metaFn); el._metaFn = null; }
    if (!(seekTo > 0.5)) return;
    const fn = () => {
      el.removeEventListener('loadedmetadata', fn);
      if (el._metaFn === fn) el._metaFn = null;
      if (token !== startToken || !isFinite(el.duration)) return;
      el.currentTime = Math.min(seekTo, Math.max(0, el.duration - 1));
    };
    el._metaFn = fn;
    el.addEventListener('loadedmetadata', fn);
  }
  function handlePlayPromise(p, token, isCompanion) {
    if (!p || !p.catch) return;
    p.catch((err) => {
      if (token !== startToken) return;
      if (err && err.name === 'AbortError') return;
      if (err && err.name === 'NotAllowedError') {
        S.wantPlay = false; S.syncHold = false; S.syncStarting = false;
        if (isCompanion) { try { A.pause(); } catch (e) {} }
        if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: false, reason: 'not-allowed' });
        document.body.classList.remove('buffering', 'playing');
        updPlayState();
      } else {
        if (typeof AF === 'object' && AF && !isCompanion) AF.fail('main-player', null, { clearMeta: false, reason: 'play-rejected' });
      }
    });
  }
  function detectNoAudioTrack(el) {
    if (!el || !el.getAttribute('src')) return false;
    try {
      if (typeof el.mozHasAudio === 'boolean' && el.mozHasAudio === false) return true;
      if (el.audioTracks && typeof el.audioTracks.length === 'number' && el.readyState >= 1 && el.audioTracks.length === 0) return true;
      if (typeof el.webkitAudioDecodedByteCount === 'number' && el.currentTime >= 1.2 && el.webkitAudioDecodedByteCount === 0) {
        if (typeof el.webkitDecodedFrameCount !== 'number' || el.webkitDecodedFrameCount > 0) return true;
      }
    } catch (e) {}
    return false;
  }
  function ensureVideoHasAudio(token) {
    if (token !== startToken || S.mediaResetting || S.useYt || S.dual || S.audioOnlyStream || !S.cur || !A.getAttribute('src')) return;
    if (S.auFailedFor === S.cur.id) return;
    if (!detectNoAudioTrack(A)) return;
    const curT = A.currentTime || 0;
    const wasWantPlay = S.wantPlay || !A.paused;
    S.dual = true; S.auRetry = 0; S.buf.a = true; S.syncHold = true; S.syncStarting = false; S.wantPlay = wasWantPlay;
    applyAudioRouting();
    AU.src = '/api/stream/' + S.cur.id;
    AU.defaultPlaybackRate = S.ps.speed; AU.playbackRate = S.ps.speed;
    attachMetaSeek(AU, curT, token);
    try { A.pause(); } catch (e) {}
    try { AU.load(); } catch (e) {}
    document.body.classList.add('buffering');
    updPlayState();
  }
  function checkBothReady(token) {
    if (token !== startToken || S.useYt || !S.wantPlay || S.syncStarting) return;
    if (!A.getAttribute('src')) return;
    if (!S.dual) {
      if (A.paused) {
        applyAudioRouting();
        syncRate();
        handlePlayPromise(A.play(), token, false);
      }
      if (!A.paused && A.readyState >= 2) {
        document.body.classList.remove('buffering');
        S.buf.v = false; S.syncHold = false;
      } else {
        document.body.classList.add('buffering');
      }
      updPlayState();
      return;
    }
    const aReady = A.readyState >= 2;
    const auReady = AU.readyState >= 2 && Boolean(AU.getAttribute('src'));
    if (aReady && auReady) {
      S.syncStarting = true;
      const drift = Math.abs((AU.currentTime || 0) - (A.currentTime || 0));
      if (drift > 0.25) {
        try { AU.currentTime = A.currentTime || 0; } catch (e) {}
      }
      S.buf.v = false; S.buf.a = false; S.syncHold = false;
      applyAudioRouting();
      syncRate();
      if (FX.ctx && FX.ctx.state === 'suspended') { try { FX.ctx.resume().catch(() => {}); } catch (e) {} }
      const p1 = A.play(); handlePlayPromise(p1, token, false);
      const p2 = AU.play(); handlePlayPromise(p2, token, true);
      Promise.allSettled([Promise.resolve(p1), Promise.resolve(p2)]).then(() => {
        if (token !== startToken) return;
        S.syncStarting = false;
        if (!A.paused && !AU.paused && !S.buf.v && !S.buf.a) document.body.classList.remove('buffering');
        updPlayState();
      });
      notifySingleSession();
      updPlayState();
    } else {
      S.syncHold = true;
      document.body.classList.add('buffering');
      if (!A.paused) { try { A.pause(); } catch (e) {} }
      if (!AU.paused) { try { AU.pause(); } catch (e) {} }
      updPlayState();
    }
  }
  function syncPause(fromChat) {
    clearTimeout(S.skipT); S.skipT = null;
    S.wantPlay = false; S.syncHold = false; S.syncStarting = false;
    S._lastPauseAt = Date.now(); S._bgAutoResumeFor = ''; S._ytHandedOffPause = false;
    if (S.awayAudio && S.awayPrevUseYt && AU) {
      AU._pendingHandoff = false;
      try { AU.pause(); } catch (e) {}
    }
    if (S.useYt) {
      YT_CTL.pending = null;
      ytSetShield('paused');
      if (YT_CTL.player) { try { YT_CTL.player.pauseVideo(); } catch (e) {} }
      if (S.awayAudio) syncYtBox();
    } else if (!(S.awayAudio && S.awayPrevUseYt)) {
      try { A.pause(); } catch (e) {}
      if (S.dual) { try { AU.pause(); } catch (e) {} }
    }
    if (typeof AF === 'object' && AF) AF.markPaused('main-player', null, { reason: fromChat ? 'chat-focus' : 'user' });
    if (!fromChat) notifySingleSessionPause();
    document.body.classList.remove('playing', 'buffering');
    updPlayState();
  }
  function syncPlay() {
    if (!S.cur) return;
    clearTimeout(S.skipT); S.skipT = null;
    const focusRes = (typeof AF === 'object' && AF)
      ? AF.requestFocus({
          owner: 'main-player',
          sourceId: String(S.cur.id || ''),
          streamKey: String(S.cur.id || '') + ':' + S.mode + ':' + activeQualityPref(),
          kind: S.mode === 'video' ? 'video' : 'audio',
          force: isMediaPaused(),
        })
      : { granted: true, duplicate: false, token: 0 };
    if (focusRes.duplicate && !isMediaPaused()) return;
    S.wantPlay = true; S.syncHold = false; S.syncStarting = false; S._lastPauseAt = 0; S._bgAutoResumeFor = '';
    silenceCompetingMedia(!!S.useYt);
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU._pendingHandoff) {
      try {
        const pp = AU.play();
        if (pp && typeof pp.catch === 'function') pp.catch(() => {});
        if (typeof AF === 'object' && AF) AF.markPlaying('main-player', null, { kind: 'audio' });
        if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {} }
      } catch (e) {}
      notifySingleSession();
      updPlayState();
      return;
    }
    if (S.useYt) {
      YT_CTL.bootAt = Date.now();
      if (YT_CTL.state !== 1) document.body.classList.add('buffering');
      ytSetShield('loading');
      ytApplyAudio();
      if (YT_CTL.ready && YT_CTL.player) { try { YT_CTL.player.playVideo(); } catch (e) {} }
      notifySingleSession(); syncYtBox();
      updPlayState();
      return;
    }
    if (FX.ctx && FX.ctx.state === 'suspended') { try { FX.ctx.resume().catch(() => {}); } catch (e) {} }
    applyAudioRouting();
    syncRate();
    if (S.dual && AU.getAttribute('src')) {
      checkBothReady(startToken);
    } else {
      if (A.readyState < 2) document.body.classList.add('buffering');
      handlePlayPromise(A.play(), startToken, false);
      notifySingleSession();
      updPlayState();
    }
  }
  function syncSeek(sec) {
    if (!S.cur) return;
    const d = durOf(), t = Math.max(0, Math.min(d || 1e9, Number(sec) || 0));
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src')) {
      try { AU.currentTime = t; } catch (e) {}
      S.awayAt = t;
      try { setPos(); } catch (e) {}
      updProgress();
      return;
    }
    if (S.useYt) {
      YT_CTL.curTime = t;
      if (YT_CTL.state !== 2 && YT_CTL.state !== 0) ytArmBezelGuard(1600);
      if (YT_CTL.ready && YT_CTL.player) { try { YT_CTL.player.seekTo(t, true); } catch (e) {} }
      updProgress();
      return;
    }
    if (S.dual && AU.getAttribute('src')) {
      S.syncHold = true; S.syncStarting = false;
      document.body.classList.add('buffering');
      try { A.pause(); } catch (e) {}
      try { AU.pause(); } catch (e) {}
      try { A.currentTime = t; } catch (e) {}
      try { AU.currentTime = t; } catch (e) {}
      updPlayState();
    } else {
      try { A.currentTime = t; } catch (e) {}
    }
    updProgress();
  }
  function maybeResumeDual() {
    checkBothReady(startToken);
  }

  function pushHist(t) { S.hist = [slim(t)].concat(S.hist.filter((x) => x.id !== t.id)).slice(0, 50); LS.set('at_hist', S.hist); }
  function play(list, i, keepMode, forceOffline) {
    const t = list[i]; if (!t) return;
    if (list.length > 200) { const from = Math.max(0, Math.min(i - 20, list.length - 200)); S.queue = list.slice(from, from + 200); S.qi = i - from; }
    else { S.queue = list.slice(); S.qi = i; }
    // Keep the user's selected mode (Audio or Video) while always loading full video+audio underneath
    // so switching between Audio and Video is instantaneous at the exact timestamp.
    S.popOpen = false;
    start(t, undefined, undefined, false, false, !!forceOffline);
  }
  function mediaUrl(id, bust, qOverride, forceAudio) {
    const useAudio = !!forceAudio;
    const u = (useAudio ? '/api/stream/' : '/api/vstream/') + id, q = [];
    if (!useAudio) {
      const qv = cleanQualityVal(qOverride != null ? qOverride : (S.ps.otherQ || S.ps.q || '720'), true);
      q.push('h=' + qv);
    }
    if (bust) q.push('_=' + Date.now());
    return u + (q.length ? '?' + q.join('&') : '');
  }

  let startToken = 0, headAC = null;
  async function start(t, at, qOverride, isFallback, forceAudio, forceOffline) {
    if (!t || !t.id) return;
    const sameTrack = !!(S.cur && S.cur.id === String(t.id));
    const token = ++startToken;
    const reqQ = qOverride != null ? cleanQualityVal(qOverride, true) : activeQualityPref();
    if (typeof AF === 'object' && AF) {
      AF.requestFocus({
        owner: 'main-player',
        sourceId: String(t.id),
        streamKey: String(t.id) + ':' + S.mode + ':' + reqQ,
        kind: S.mode === 'video' ? 'video' : 'audio',
        force: true,
        stopSameOwner: false,
      });
    }
    const willReuseYt = !!(USE_YT_PLAYER && navigator.onLine && !forceOffline && !(t && t._offline) && YT_CTL.player && YT_CTL.ready);
    stopPlaybackSession(true, willReuseYt);
    silenceCompetingMedia(willReuseYt);

    S.cur = slim(t); S.ab = { a: null, b: null }; S.wantPlay = true;
    if (!sameTrack) { S._next10StartedFor = ''; S.auFailedFor = ''; resetNetQForTrack(t.id); ytEndSugCacheId = ''; ytEndSugCacheItems = []; const _es = document.getElementById('ytEndSug'); if (_es) { _es.innerHTML = ''; _es.dataset.esFor = ''; _es.classList.remove('has-items'); } }
    S.curQ = sameTrack && NET_Q.locked720For === t.id ? NET_Q.FALLBACK_Q : reqQ;
    if (!isFallback && (qOverride == null || !sameTrack)) { S.retry = 0; S.triedAudioFallback = false; }

    let resumed = 0;
    if (at === undefined && S.ps.resume) { const p = POS[t.id]; if (p && p > 15) { at = p; resumed = p; } }
    const seekTo = Number(at) > 0.5 ? Number(at) : 0;
    const vid = S.mode === 'video';
    const loadAudioOnly = !!forceAudio || !navigator.onLine;
    S.audioOnlyStream = loadAudioOnly;
    const vUrl = mediaUrl(t.id, false, qOverride, loadAudioOnly);

    document.body.classList.add('buffering');
    if (vid) { if (!FP) openFull(); attachVideo(); } else detachVideo();
    syncRate(S.ps.speed); applyPitch(); applyFilter(); fxApply(); applyAudioRouting();
    setMeta(); updUI();

    const setSource = (src, needDual, audioSrc, actualH) => {
      if (token !== startToken) { if (src && src.startsWith('blob:')) revokeOfflineUrl(src); return; }
      if (OFF.currentUrl) { revokeOfflineUrl(OFF.currentUrl); OFF.currentUrl = null; }
      if (src && src.startsWith('blob:')) OFF.currentUrl = src;
      killCompanion(true);
      S.dual = !!needDual; S.actualH = Number(actualH) || 0;
      S.buf.v = true; S.buf.a = S.dual; S.syncHold = S.dual; S.syncStarting = false;
      document.body.classList.add('buffering');
      applyAudioRouting();
      A.src = src; attachMetaSeek(A, seekTo, token);
      if (S.dual && audioSrc) {
        AU.src = audioSrc; AU.defaultPlaybackRate = S.ps.speed; AU.playbackRate = S.ps.speed;
        attachMetaSeek(AU, seekTo, token);
        try { A.load(); } catch (e) {}
        try { AU.load(); } catch (e) {}
        checkBothReady(token);
      } else {
        handlePlayPromise(A.play(), token);
        updPlayState();
      }
    };

    if (forceOffline || !navigator.onLine || (t && t._offline)) {
      try {
        const entry = await offlineEntryUrl(t.id);
        if (token !== startToken) { if (entry) revokeOfflineUrl(entry.url); return; }
        if (entry && entry.url) {
          const rec = entry.rec || {};
          const isSavedVid = rec.kind === 'video' || /^video\//i.test(rec.type || '') || /^video\//i.test((rec.blob && rec.blob.type) || '');
          S.useYt = false;
          if (isSavedVid) {
            S.mode = 'video'; LS.set('at_mode', 'video');
            S.audioOnlyStream = false;
            if (!FP) openFull();
            if (FP) { FP.el.classList.remove('amode'); FP.el.classList.add('vmode'); const vd = FP.el.querySelector('.vd'); if (vd) vd.classList.add('ctl'); }
            attachVideo();
          } else {
            S.audioOnlyStream = true;
            if (S.mode !== 'audio') { S.mode = 'audio'; LS.set('at_mode', 'audio'); }
            detachVideo();
            if (FP) { FP.el.classList.add('amode'); FP.el.classList.remove('vmode'); }
          }
          setSource(entry.url, false, '', Number(rec.quality) || 0);
          if (resumed) toast('Resumed from ' + fmt(resumed));
          pushHist(S.cur);
          LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: seekTo });
          setMeta(); updUI(); syncMode(); syncYtBox();
          return;
        } else {
          document.body.classList.remove('buffering');
          S.wantPlay = false;
          if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: true, reason: 'offline-missing' });
          toast('This track is not saved offline');
          return;
        }
      } catch (e) {
        document.body.classList.remove('buffering');
        S.wantPlay = false;
        if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: true, reason: 'offline-error' });
        toast('This track is not saved offline');
        return;
      }
    }

    if (USE_YT_PLAYER && navigator.onLine) {
      if ((document.hidden || S.awayAudio) && S.ps.away !== 'pause' && t && t.id && S.bgAudioReadyId === String(t.id) && S.bgAudioReadyUrl) {
        const bgUrl = S.bgAudioReadyUrl;
        S._awayEnterAt = Date.now(); S._bgAutoResumeFor = ''; S._ytHandedOffPause = false; AU._handoffId = String(t.id); AU._pendingHandoff = false;
        S.useYt = true;
        S.awayAudio = true;
        S.awayPrevUseYt = true;
        S.awayOrigMode = S.mode;
        S.awayAt = seekTo;
        S.audioOnlyStream = true;
        try { if (YT_CTL.player && typeof YT_CTL.player.pauseVideo === 'function') YT_CTL.player.pauseVideo(); } catch (e) {}
        try {
          if (AU.parentNode !== document.body && document.body) document.body.appendChild(AU);
          AU.src = bgUrl;
          AU.volume = S.muted ? 0 : Math.max(0, Math.min(1, Number(S.vol) || 1));
          AU.muted = !!S.muted;
          AU.playbackRate = S.ps.speed || 1;
          if (seekTo > 0.5) attachMetaSeek(AU, seekTo, token);
          const pp = AU.play();
          if (pp && typeof pp.catch === 'function') pp.catch(() => {});
        } catch (e) {}
        pushHist(S.cur);
        LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: seekTo });
        setMeta(); setPos(); updUI(); syncYtBox();
        return;
      }
      S.useYt = true;
      S.audioOnlyStream = false;
      document.body.classList.add('buffering');
      if ((document.hidden || S.awayAudio) && S.ps.away !== 'pause' && t && t.id) {
        S.awayAudio = true; S.awayPrevUseYt = true; S.awayOrigMode = S.awayOrigMode || S.mode; S.mode = 'audio'; S._awayEnterAt = Date.now(); S._bgAutoResumeFor = '';
      }
      if (vid && !S.awayAudio) { if (!FP) openFull(); attachVideo(); } else detachVideo();
      setMeta(); updUI();
      ytLoadVideo(t.id, seekTo, qOverride, token);
      try { warmBgAudio(t.id); } catch (e) {}
      if (resumed) toast('Resumed from ' + fmt(resumed));
      pushHist(S.cur);
      LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: seekTo });
      setMeta(); updUI(); syncYtBox();
      return;
    }

    if (loadAudioOnly) {
      setSource(vUrl, false, '', 0);
    } else {
      // Online playback ALWAYS loads full video+audio together (in rolling 15s server windows)
      // even if Audio UI is selected, so tapping Video shows the video instantly with zero reload.
      // Default to dual audio on HEAD timeout, network error, or non-OK response so video-only
      // adaptive streams (including 360p/480p/720p) never play silently. applyAudioRouting() mutes A
      // whenever S.dual is true, preventing double audio even if A happens to be muxed.
      let needDual = true, audioSrc = '/api/stream/' + t.id, actualH = 0;
      let headTimer = null, ac = null;
      try {
        ac = new AbortController();
        headAC = ac;
        headTimer = setTimeout(() => { try { ac.abort(); } catch (e) {} }, 8000);
        const hr = await fetch(vUrl, { method: 'HEAD', signal: ac.signal });
        if (token !== startToken) return;
        if (hr && hr.ok) {
          needDual = hr.headers.get('X-Needs-Audio') === '1';
          audioSrc = hr.headers.get('X-Audio-Url') || ('/api/stream/' + t.id);
          actualH = Number(hr.headers.get('X-Video-Height')) || 0;
        }
      } catch (e) {
        if (token !== startToken) return;
        needDual = true; audioSrc = '/api/stream/' + t.id;
      } finally {
        clearTimeout(headTimer);
        if (ac && headAC === ac) headAC = null;
      }
      if (token !== startToken) return;
      setSource(vUrl, needDual, audioSrc, actualH);
    }
    if (resumed) toast('Resumed from ' + fmt(resumed));
    pushHist(S.cur);
    LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: seekTo });
    setMeta(); updUI();
  }
  function peekNext() {
    if (!S.queue.length || S.shuffle) return null;
    const n = S.qi + 1;
    if (n < S.queue.length) return S.queue[n];
    return S.repeat === 1 ? S.queue[0] : null;
  }
  function next(auto) {
    if (!S.queue.length) return;
    let n;
    if (S.shuffle && S.queue.length > 1) {
      const choices = S.queue.map((_, i) => i).filter((i) => i !== S.qi);
      n = choices[Math.floor(Math.random() * choices.length)];
    } else {
      n = S.qi + 1;
      if (n >= S.queue.length) { if (S.repeat === 1 || !auto) n = 0; else { const keepEnded = Boolean(auto && S.useYt && YT_CTL.state === 0); S.wantPlay = false; if (keepEnded) { document.body.classList.remove('playing', 'buffering'); ytSetShield('ended'); if (typeof AF === 'object' && AF) AF.release('main-player', null, { clearMeta: false, reason: 'ended', cleanup: false }); updPlayState(); } else syncPause(); return; } }
    }
    S.qi = n; start(S.queue[n]);
  }
  function prev() {
    if (!S.queue.length) return;
    if (ytCurTime() > 3) { syncSeek(0); return; }
    S.qi = S.qi > 0 ? S.qi - 1 : S.queue.length - 1; start(S.queue[S.qi]);
  }
  function toggle() {
    if (!S.cur) return;
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU._pendingHandoff) {
      if (AU.paused || !S.wantPlay) syncPlay();
      else syncPause();
      return;
    }
    if (S.useYt) {
      if (YT_CTL.state === 1 && S.wantPlay) syncPause();
      else syncPlay();
      return;
    }
    if (A.paused) { if (!A.getAttribute('src')) { start(S.cur, POS[S.cur.id] || 0); return; } syncPlay(); }
    else syncPause();
  }
  function stopAll() {
    cancelNext10();
    stopPlaybackSession(false);
    if (typeof AF === 'object' && AF) AF.release('main-player', null, { clearMeta: true, reason: 'stop-all', cleanup: false });
    suspendFxCtx();
    setOsPipMode(false);
    if (S.inVPop) closeVPop(false);
    S.cur = null; S.qi = -1; S.popOpen = false; clearSleep();
    document.body.classList.remove('playing', 'buffering');
    pop.classList.remove('on');
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) {} }
    notifySingleSessionPause();
    updUI();
  }
  function toggleFav(t) {
    if (!t) return;
    if (isFav(t.id)) { S.fav = S.fav.filter((x) => x.id !== t.id); toast('Removed from liked songs'); }
    else { S.fav.unshift(slim(t)); S.fav = S.fav.slice(0, 1000); toast('Added to liked songs'); vib(15); }
    LS.set('at_fav', S.fav); scheduleSyncLibraryCache(); updUI(); if (S.tab === 'lib') renderLib();
  }
  function clearSleep() { clearTimeout(S.sleepT); S.sleepT = null; S.sleepAt = 0; S.sleepEnd = false; }
  function setSleep(min) {
    clearSleep();
    if (min === 'end') { S.sleepEnd = true; toast('Will stop after this song'); }
    else if (min > 0) {
      S.sleepAt = Date.now() + min * 60000;
      S.sleepT = setTimeout(() => { syncPause(); S.sleepAt = 0; S.sleepT = null; toast('Sleep timer: paused'); if (S.tab === 'me') renderMe(); }, min * 60000);
      toast('Sleep timer set for ' + min + ' min');
    } else toast('Sleep timer off');
    if (S.tab === 'me') renderMe();
  }

  const persistPos = () => LS.set('at_pos', POS);
  function savePos() {
    const d = durOf();
    if (!S.cur || !d || d < 300) return;
    const c = ytCurTime();
    if (c < 15 || c > d - 20) { if (POS[S.cur.id] != null) { delete POS[S.cur.id]; persistPos(); } return; }
    delete POS[S.cur.id]; POS[S.cur.id] = Math.floor(c);
    const k = Object.keys(POS); if (k.length > 40) delete POS[k[0]];
    persistPos();
  }

  const FX = { ctx: null };
  function fxInit() {
    if (FX.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      const c = new AC();
      const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 200;
      const mid = c.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1500; mid.Q.value = 1;
      const high = c.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 4000;
      const gain = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -3; comp.knee.value = 0; comp.ratio.value = 20; comp.attack.value = 0.003; comp.release.value = 0.25;
      c.createMediaElementSource(A).connect(low);
      try { c.createMediaElementSource(AU).connect(low); } catch (e) {}
      low.connect(mid); mid.connect(high); high.connect(gain); gain.connect(comp); comp.connect(c.destination);
      FX.ctx = c; FX.low = low; FX.mid = mid; FX.high = high; FX.gain = gain;
      return true;
    } catch (e) { FX.ctx = null; return false; }
  }
  function fxApply() {
    const need = S.ps.boost !== 100 || S.ps.bass > 0 || S.ps.eq !== 'flat';
    if (!FX.ctx && !need) return;
    if (!FX.ctx && !fxInit()) { if (!FX.warned) { FX.warned = true; toast('Sound effects are not supported here'); } return; }
    const p = EQP[S.ps.eq] || EQP.flat;
    FX.low.gain.value = Math.min(18, p[0] + S.ps.bass);
    FX.mid.gain.value = p[1];
    FX.high.gain.value = p[2];
    FX.gain.gain.value = S.ps.boost / 100;
    if (FX.ctx.state === 'suspended') { try { FX.ctx.resume().catch(() => {}); } catch (e) {} }
  }
  function applyFilter() {
    const b = S.ps.bright, c = S.ps.contrast, s = S.ps.sat;
    A.style.filter = (b === 100 && c === 100 && s === 100) ? '' : 'brightness(' + (b / 100) + ') contrast(' + (c / 100) + ') saturate(' + (s / 100) + ')';
  }

  A.addEventListener('playing', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    if (S.useYt) { try { A.pause(); A.muted = true; } catch (e) {} return; }
    clearTimeout(S.skipT); S.skipT = null;
    S.buf.v = false; S.retry = 0; S.syncStarting = false;
    armHide(); acquireWL();
    if (FX.ctx && FX.ctx.state === 'suspended') { try { FX.ctx.resume().catch(() => {}); } catch (e) {} }
    if (S.dual) {
      applyAudioRouting();
      if (AU.paused && AU.readyState >= 2 && !S.syncHold) {
        if (Math.abs((AU.currentTime || 0) - (A.currentTime || 0)) > 0.25) { try { AU.currentTime = A.currentTime || 0; } catch (e) {} }
        handlePlayPromise(AU.play(), startToken, true);
      } else if (AU.paused && AU.readyState < 2) {
        S.syncHold = true;
        try { A.pause(); } catch (e) {}
        document.body.classList.add('buffering');
        return;
      }
    } else if (!S.audioOnlyStream) {
      ensureVideoHasAudio(startToken);
    }
    if (typeof AF === 'object' && AF) {
      AF.markPlaying('main-player', null, {
        kind: S.mode === 'video' ? 'video' : 'audio',
        onStalePause: () => { try { A.pause(); AU.pause(); } catch (e) {} },
      });
    }
    document.body.classList.add('playing'); document.body.classList.remove('buffering');
    recordBufferSignal(false);
    updPlayState();
    notifySingleSession();
    triggerServerPrefetchNext();
    // Only start background pre-caching AFTER active playback is actually running.
    if (S.cur && S._next10StartedFor !== S.cur.id) {
      S._next10StartedFor = S.cur.id;
      if (S.mode !== 'video') { clearTimeout(S.pf); S.pf = setTimeout(preloadNext, 2500); }
      runNext10Cache(S.cur);
    }
  });
  A.addEventListener('pause', () => {
    if (S.mediaResetting || S.syncHold || S.syncStarting) return;
    if (!S.buf.v && !S.buf.a && !document.body.classList.contains('buffering')) {
      S.wantPlay = false;
      if (typeof AF === 'object' && AF) AF.markPaused('main-player', null, { external: true });
    }
    document.body.classList.remove('playing'); updPlayState(); releaseWL();
    if (S.dual && !AU.paused) { try { AU.pause(); } catch (e) {} }
    if (FP) { clearTimeout(hideT); FP.el.querySelector('.vd').classList.add('ctl'); }
  });
  A.addEventListener('waiting', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    document.body.classList.add('buffering'); S.buf.v = true;
    recordBufferSignal(true);
    if (S.dual && !AU.paused) { S.syncHold = true; try { AU.pause(); } catch (e) {} }
  });
  A.addEventListener('loadeddata', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    S.buf.v = false;
    if (S.dual) checkBothReady(startToken);
    else if (S.wantPlay && A.paused) handlePlayPromise(A.play(), startToken);
  });
  A.addEventListener('canplay', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    S.buf.v = false;
    if (S.dual) checkBothReady(startToken);
    else if (S.wantPlay && A.paused) handlePlayPromise(A.play(), startToken);
    else if (!S.buf.a && (!S.wantPlay || !A.paused)) document.body.classList.remove('buffering');
  });
  A.addEventListener('loadstart', () => {
    if (!S.mediaResetting && S.cur && A.getAttribute('src')) document.body.classList.add('buffering');
  });
  A.addEventListener('loadedmetadata', () => {
    if (S.mediaResetting) return;
    if (A.videoHeight) { S.actualH = A.videoHeight; updFull(); }
  });
  A.addEventListener('resize', () => {
    if (A.videoHeight) { S.actualH = A.videoHeight; updFull(); }
  });
  A.addEventListener('seeked', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    if (S.dual && AU.getAttribute('src')) {
      if (Math.abs((AU.currentTime || 0) - (A.currentTime || 0)) > 0.25) {
        try { AU.currentTime = A.currentTime || 0; } catch (e) {}
      }
      checkBothReady(startToken);
    }
  });
  A.addEventListener('ended', () => {
    if (S.mediaResetting || !A.getAttribute('src')) return;
    if (S.dual) { try { AU.pause(); } catch (e) {} }
    if (S.cur && POS[S.cur.id] != null) { delete POS[S.cur.id]; persistPos(); }
    if (S.sleepEnd) { S.sleepEnd = false; S.wantPlay = false; if (S.tab === 'me') renderMe(); return; }
    if (S.repeat === 2) { syncSeek(0); syncPlay(); return; }
    if (!S.auto) { S.wantPlay = false; return; }
    next(true);
  });
  A.addEventListener('error', async () => {
    if (S.mediaResetting || !S.cur || !A.getAttribute('src')) return;
    // Ignore benign abort errors triggered during rapid source changes.
    if (A.error && A.error.code === 1) return;
    document.body.classList.remove('buffering');
    const tok = startToken;
    if (S.audioOnlyStream && !String(A.currentSrc || '').startsWith('blob:')) {
      try {
        const u = await offlineObjectUrl(S.cur.id);
        if (u && tok === startToken) {
          const at = A.currentTime || 0; A.src = u; OFF.currentUrl = u; attachMetaSeek(A, at, tok);
          handlePlayPromise(A.play(), tok); toast('Playing saved offline audio'); return;
        }
      } catch (e) {}
    }
    if (!S.audioOnlyStream) {
      const at = A.currentTime || 0;
      if (S.retry < 1) {
        S.retry++;
        start(S.cur, at, cleanQualityVal(S.curQ || activeQualityPref(), true), true);
        return;
      }
      if (!S.triedAudioFallback) {
        S.triedAudioFallback = true;
        S.retry++;
        toast('Video unavailable. Switching to audio.');
        S.mode = 'audio'; LS.set('at_mode', 'audio');
        start(S.cur, at, null, true, true);
        return;
      }
    }
    if (S.retry < 1) {
      S.retry++; const at = A.currentTime || 0;
      A.src = mediaUrl(S.cur.id, true, null, S.audioOnlyStream); attachMetaSeek(A, at, tok);
      handlePlayPromise(A.play(), tok); return;
    }
    S.wantPlay = false; S.syncHold = false; updPlayState();
    if (typeof AF === 'object' && AF) AF.fail('main-player', null, { clearMeta: !(S.queue.length > 1 && S.auto), reason: 'media-error' });
    toast('Could not play this one.');
    clearTimeout(S.skipT);
    if (S.queue.length > 1 && S.auto) {
      S.skipT = setTimeout(() => {
        S.skipT = null;
        if (tok === startToken && S.queue.length > 1 && S.auto && A.paused) next(true);
      }, 2200);
    }
  });
  AU.addEventListener('waiting', () => {
    if (S.mediaResetting || !S.dual) return; S.buf.a = true; document.body.classList.add('buffering');
    if (!A.paused) { S.syncHold = true; try { A.pause(); } catch (e) {} }
  });
  AU.addEventListener('loadeddata', () => {
    if (S.mediaResetting || !S.dual) return; S.buf.a = false;
    checkBothReady(startToken);
  });
  AU.addEventListener('canplay', () => {
    if (S.mediaResetting || !S.dual) return; S.buf.a = false;
    checkBothReady(startToken);
  });
  AU.addEventListener('playing', () => {
    if (S.mediaResetting) return;
    if (S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src')) {
      if (!S.wantPlay) { AU._pendingHandoff = false; try { AU.pause(); } catch (e) {} return; }
      if (AU._pendingHandoff) {
        AU._pendingHandoff = false;
        S._ytHandedOffPause = true;
        try { if (YT_CTL.player && typeof YT_CTL.player.pauseVideo === 'function') YT_CTL.player.pauseVideo(); } catch (e) {}
        AU.volume = S.muted ? 0 : Math.max(0, Math.min(1, Number(S.vol) || 1));
        AU.muted = !!S.muted;
      }
      S.wantPlay = true; S.auRetry = 0;
      if (typeof AF === 'object' && AF) AF.markPlaying('main-player', null, { kind: 'audio' });
      document.body.classList.add('playing');
      document.body.classList.remove('buffering');
      try { setMeta(); setPos(); } catch (e) {}
      syncYtBox();
      updPlayState();
      return;
    }
    if (!S.dual) return; S.buf.a = false; S.auRetry = 0; S.syncStarting = false;

    applyAudioRouting();
    if (FX.ctx && FX.ctx.state === 'suspended') { try { FX.ctx.resume().catch(() => {}); } catch (e) {} }
    if (A.paused && A.readyState >= 2 && !S.syncHold) {
      handlePlayPromise(A.play(), startToken, false);
    }
  });
  AU.addEventListener('loadedmetadata', () => {
    if (S.mediaResetting) return;
    if (S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src')) {
      try { setMeta(); setPos(); } catch (e) {}
    }
  });
  AU.addEventListener('timeupdate', () => {
    if (S.mediaResetting || !(S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src'))) return;
    const ct = Number(AU.currentTime) || 0;
    if (ct > 0) S.awayAt = ct;
    updProgress();
    const now = Date.now();
    if (now - (AU._lastPosSync || 0) > 1000) {
      AU._lastPosSync = now;
      try { setPos(); } catch (e) {}
    }
    if (now - (AU._lastSave || 0) > 5000) {
      AU._lastSave = now;
      savePos();
      if (S.cur) LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: Math.floor(ct) });
    }
  });
  AU.addEventListener('pause', () => {
    if (S.mediaResetting || !(S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src'))) return;
    if (AU.ended || AU._swapping || AU._pendingHandoff) return;
    if (S.wantPlay) {
      S.wantPlay = false;
      S._lastPauseAt = Date.now();
      if (typeof AF === 'object' && AF) AF.markPaused('main-player', null, { external: true });
      document.body.classList.remove('playing', 'buffering');
      updPlayState();
    }
  });
  AU.addEventListener('ended', () => {
    if (S.mediaResetting || !(S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src'))) return;
    if (S.cur && POS[S.cur.id] != null) { delete POS[S.cur.id]; persistPos(); }
    if (S.sleepEnd) { S.sleepEnd = false; S.wantPlay = false; if (S.tab === 'me') renderMe(); updPlayState(); return; }
    if (S.repeat === 2) { try { AU.currentTime = 0; AU.play().catch(() => {}); } catch (e) {} return; }
    if (!S.auto) { S.wantPlay = false; updPlayState(); return; }
    next(true);
  });
  AU.addEventListener('seeked', () => {
    if (!S.mediaResetting && S.awayAudio && S.awayPrevUseYt && AU.getAttribute('src')) { try { setPos(); } catch (e) {} return; }
    if (!S.mediaResetting && S.dual && AU.getAttribute('src') && Math.abs((AU.currentTime || 0) - (A.currentTime || 0)) <= 0.25) {
      checkBothReady(startToken);
    }
  });
  AU.addEventListener('error', () => {
    if (S.mediaResetting || !S.cur || !AU.getAttribute('src')) return;
    if (AU.error && AU.error.code === 1) return;
    if (S.awayAudio && S.awayPrevUseYt) {
      const vidId = String(S.cur.id || '');
      const at = Number(AU.currentTime) || Number(S.awayAt) || 0;
      AU._pendingHandoff = false; AU._swapping = true;
      try { AU.pause(); AU.removeAttribute('src'); AU.load(); } catch (e) {}
      AU._swapping = false;
      if (S.bgAudioReadyId === vidId) S.bgAudioReadyUrl = '';
      syncYtBox();
      if (S.wantPlay && S.useYt) {
        if (YT_CTL.ready && YT_CTL.player && YT_CTL.loadId === vidId) {
          try { ytApplyAudio(); YT_CTL.player.playVideo(); } catch (e) {}
        } else if (S.cur && String(S.cur.id) === vidId) {
          try { ytLoadVideo(vidId, at, activeQualityPref(), startToken); } catch (e) {}
        }
      }
      return;
    }
    if (!S.dual) return;
    if (AU.error && AU.error.code === 1) return;
    const at = A.currentTime || 0;
    if (S.auRetry < 1) {
      S.auRetry++; S.buf.a = true; S.syncHold = true; S.syncStarting = false;
      AU.src = '/api/stream/' + S.cur.id + '?_=' + Date.now();
      attachMetaSeek(AU, at, startToken);
      try { A.pause(); } catch (e) {}
      try { AU.load(); } catch (e) {}
      document.body.classList.add('buffering');
      return;
    }
    S.auFailedFor = S.cur.id;
    killCompanion(true);
    S.syncHold = false; S.syncStarting = false;
    if (!detectNoAudioTrack(A)) {
      applyAudioRouting();
      if (S.wantPlay && A.paused) handlePlayPromise(A.play(), startToken, false);
      toast('Switched to built-in audio');
    } else {
      document.body.classList.remove('buffering');
      toast('Audio stream unavailable for this video');
    }
  });

  let lastPos = 0, lastSave = 0;
  A.addEventListener('timeupdate', () => {
    updProgress();
    ensureRolling10sBuffer();
    if (!S.dual && !S.audioOnlyStream && !A.paused && A.currentTime >= 1.2) {
      ensureVideoHasAudio(startToken);
    }
    if (S.dual && !A.paused && !AU.paused && AU.readyState >= 2 && !S.syncHold) {
      const drift = (AU.currentTime || 0) - (A.currentTime || 0), base = S.held ? 2 : S.ps.speed;
      if (Math.abs(drift) > 0.35) {
        try { AU.currentTime = A.currentTime || 0; AU.playbackRate = base; } catch (e) {}
      } else if (Math.abs(drift) > 0.05) {
        AU.playbackRate = Math.max(0.25, Math.min(3, base * (drift > 0 ? 0.94 : 1.06)));
      } else if (Math.abs(AU.playbackRate - base) > 0.005) {
        AU.playbackRate = base;
      }
    }
    if (S.ab.a != null && S.ab.b != null && A.currentTime >= S.ab.b) syncSeek(S.ab.a);
    const now = Date.now();
    if (now - lastPos > 1000) { lastPos = now; setPos(); }
    if (now - lastSave > 5000) { lastSave = now; savePos(); if (S.cur) LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: S.mode, position: Math.floor(A.currentTime || 0) }); }
  });
  A.addEventListener('durationchange', () => { updProgress(); setPos(); });

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.atAudio === 'voice-play') { syncPause(true); }
    const f = e.data.atFocus;
    if (f && typeof AF === 'object' && AF) {
      if (f.type === 'request' || e.data.atAudio === 'voice-play') {
        AF.requestFocus({
          owner: 'chat-iframe',
          sourceId: String((f && f.sourceId) || 'chat'),
          streamKey: String((f && f.streamKey) || 'chat'),
          kind: (f && f.kind === 'video') ? 'video' : 'audio',
          backgroundAllowed: !!(f && f.backgroundAllowed),
          force: true,
        });
        if (f && f.playing) AF.markPlaying('chat-iframe', null, { meta: f.meta || null });
      } else if (f.type === 'playing') {
        AF.markPlaying('chat-iframe', null, { meta: f.meta || null });
      } else if (f.type === 'paused') {
        AF.markPaused('chat-iframe', null, { reason: f.reason || 'paused' });
      } else if (f.type === 'release' || f.type === 'fail') {
        AF.release('chat-iframe', null, { clearMeta: f.type === 'fail', reason: f.type });
      }
    } else if (e.data.atAudio === 'voice-play' && typeof AF === 'object' && AF) {
      AF.requestFocus({
        owner: 'chat-iframe',
        sourceId: 'chat',
        streamKey: 'chat',
        kind: 'audio',
        force: true,
      });
    }
  });

  function buildMediaArtwork(srcOrId) {
    const raw = String(srcOrId || '').trim();
    if (!raw) return [];
    let ytId = '';
    if (/^[\w-]{11}$/.test(raw)) ytId = raw;
    else {
      const m = raw.match(/i\.ytimg\.com\/vi\/([\w-]{11})\//i);
      if (m) ytId = m[1];
    }
    const list = [];
    if (ytId) {
      const sameOrigin = (typeof location !== 'undefined' && location.origin ? location.origin : '') + '/api/thumb/' + encodeURIComponent(ytId);
      const cdn = 'https://i.ytimg.com/vi/' + encodeURIComponent(ytId) + '/hqdefault.jpg';
      ['96x96', '128x128', '192x192', '256x256', '384x384', '512x512', '480x360'].forEach((sz) => {
        list.push({ src: sameOrigin, sizes: sz, type: 'image/jpeg' });
      });
      list.push({ src: cdn, sizes: '480x360', type: 'image/jpeg' });
      return list;
    }
    let abs = raw;
    try { if (raw.startsWith('/') && typeof location !== 'undefined' && location.origin) abs = location.origin + raw; } catch (e) {}
    return [
      { src: abs, sizes: '192x192', type: 'image/jpeg' },
      { src: abs, sizes: '512x512', type: 'image/jpeg' },
      { src: abs, sizes: '480x360', type: 'image/jpeg' },
    ];
  }
  function warmBgAudio(vidId) {
    const id = String(vidId || '').trim();
    if (!id || !/^[\w-]{11}$/.test(id) || S.bgAudioReadyId === id) return;
    S.bgAudioReadyId = id;
    S.bgAudioReadyUrl = '';
    const streamUrl = '/api/stream/' + encodeURIComponent(id);
    const dlUrl = '/api/download/' + encodeURIComponent(id) + '?format=m4a&inline=1';
    fetch(streamUrl, { method: 'HEAD', credentials: 'same-origin' })
      .then((hr) => {
        if (S.bgAudioReadyId !== id) return;
        if (hr && hr.ok) { S.bgAudioReadyUrl = streamUrl; return; }
        return fetch(dlUrl, { method: 'HEAD', credentials: 'same-origin' }).then((dr) => {
          if (S.bgAudioReadyId !== id) return;
          if (dr && dr.ok && dr.headers && /^HIT-/i.test(String(dr.headers.get('X-Cache') || ''))) S.bgAudioReadyUrl = dlUrl;
        });
      })
      .catch(() => {});
  }
  function setMeta() {
    ytUpdatePoster();
    if (!('mediaSession' in navigator) || !S.cur) return;
    try {
      const art = buildMediaArtwork(S.cur.id || S.cur.thumb || '');
      navigator.mediaSession.metadata = new MediaMetadata({
        title: String(S.cur.title || BOOT.app || 'SocialTube'),
        artist: String(S.cur.channel || BOOT.app || 'SocialTube'),
        album: String(BOOT.app || 'SocialTube'),
        artwork: art,
      });
    } catch (e) {}
  }
  function setPos() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    let d = 0, pos = 0, rate = 1;
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src')) {
      d = isFinite(AU.duration) && AU.duration > 0 ? AU.duration : durOf();
      pos = Number(AU.currentTime) || 0;
      rate = Number(AU.playbackRate) || Number(S.ps.speed) || 1;
    } else if (S.useYt) {
      d = durOf();
      pos = ytCurTime();
      rate = Number(S.ps.speed) || 1;
    } else {
      d = A.duration;
      pos = Number(A.currentTime) || 0;
      rate = Number(A.playbackRate) || 1;
    }
    if (!isFinite(d) || d <= 0) return;
    try { navigator.mediaSession.setPositionState({ duration: d, playbackRate: rate > 0 ? rate : 1, position: Math.max(0, Math.min(pos, d)) }); } catch (e) {}
  }
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession, set = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
    set('play', () => { if (!S.cur || (Date.now() - (S._lastPauseAt || 0) < 300) || (!isMediaPaused() && S.wantPlay)) return; syncPlay(); }); set('pause', () => { if (!S.cur || (!S.wantPlay && (Date.now() - (S._lastPauseAt || 0) < 400))) return; syncPause(); });
    set('previoustrack', () => prev()); set('nexttrack', () => next(false));
    set('seekbackward', (d) => skip(-((d && d.seekOffset) || S.ps.step)));
    set('seekforward', (d) => skip((d && d.seekOffset) || S.ps.step));
    set('seekto', (d) => { if (d && typeof d.seekTime === 'number') syncSeek(d.seekTime); });
    set('stop', () => stopAll());
    set('enterpictureinpicture', () => {
      if (S.mode === 'video' && S.cur && !isChatOrModalOpen() && !isMediaPaused() && (FP || S.inVPop)) popupPlayer(true);
    });
  }

  const durOf = () => (S.useYt ? (YT_CTL.duration > 0 ? YT_CTL.duration : (S.cur && S.cur.duration) || 0) : (isFinite(A.duration) && A.duration > 0 ? A.duration : (S.cur && S.cur.duration) || 0));
  function updProgress() {
    const d = durOf(), c = ytCurTime(), pc = d ? Math.min(100, c / d * 100) : 0;
    const pg = $('#mini .pg i'); if (pg) pg.style.width = pc + '%';
    const vpg = $('#vpop .vp-bar i'); if (vpg) vpg.style.width = pc + '%';
    let drag = false;
    $$('.seekr').forEach((sk) => { if (sk._drag) { drag = true; return; } sk.max = d || 0; sk.value = c; sk.style.setProperty('--p', pc + '%'); });
    if (!drag) $$('.tcur').forEach((a) => { a.textContent = S.ps.remain && d ? '-' + fmt(Math.max(0, d - c)) : fmt(c); });
    $$('.tdur').forEach((b) => { b.textContent = fmt(d); });
  }
  function updPlayState() {
    try { if (typeof A === 'object' && A) { A.controls = false; A.removeAttribute('controls'); } } catch (e) {}
    try { if (typeof AU === 'object' && AU) { AU.controls = false; AU.removeAttribute('controls'); } } catch (e) {}
    const playing = (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU._pendingHandoff)
      ? (!!S.wantPlay && !AU.paused)
      : (S.useYt
          ? (!!S.wantPlay && (YT_CTL.state === 1 || YT_CTL.state === 3 || ((YT_CTL.state === -1 || YT_CTL.state === 5) && (!YT_CTL.bootAt || (Date.now() - YT_CTL.bootAt) < 3200))))
          : (!!S.wantPlay && (!A.paused || S.syncHold || S.buf.v || S.buf.a || S.syncStarting || document.body.classList.contains('buffering'))));
    const mode = playing ? 'pause' : 'play';
    $$('[data-pp]').forEach((b) => {
      const sp = b.querySelector('.ppi');
      if (!sp) return;
      if (b.dataset.ppMode === mode && sp.firstChild && (typeof sp.querySelectorAll !== 'function' || sp.querySelectorAll('svg').length === 1)) return;
      b.dataset.ppMode = mode;
      sp.innerHTML = ic(mode, b.dataset.pp === 'big' ? 34 : (b.dataset.pp === 'vpop' ? 22 : 24));
    });
    if ('mediaSession' in navigator && S.cur) { try { navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch (e) {} }
  }
  function updUI() {
    const has = !!S.cur;
    const popShowing = (S.popOpen || S.inVPop || !!OV || !!GV) && has && !FP;
    const mini = $('#mini'); mini.classList.toggle('hide', !has || !!FP || popShowing);
    if (has) { mini.querySelector('img').src = thumb(S.cur.id); mini.querySelector('b').textContent = S.cur.title; mini.querySelector('span').textContent = S.cur.channel || ''; }
    $$('.itm[data-l]').forEach((r) => { const t = getList(r.dataset.l)[Number(r.dataset.i)]; r.classList.toggle('cur', !!(t && S.cur && t.id === S.cur.id)); });
    try { if (typeof A === 'object' && A) { const apOn = !!(S.mode === 'video' && has && !isChatOrModalOpen() && (FP || S.inVPop) && !isMediaPaused()); A.autoPictureInPicture = apOn; if (typeof A.setAttribute === 'function') { if (apOn) A.setAttribute('autopictureinpicture', ''); else if (typeof A.removeAttribute === 'function') A.removeAttribute('autopictureinpicture'); } } } catch (e) {}
    syncMode(); updPlayState(); updProgress(); updPop(); updFull();
    if (!has && FP) closeFull();
    if (YT_CTL.host || S.useYt) syncYtBox();
  }

  let FP = null, hideT = null;
  function armHide() {
    clearTimeout(hideT);
    const sec = (S.ps.hide === 0 || S.ps.hide === '0') ? 0 : (Number(S.ps.hide) || 3);
    const paused = isMediaPaused();
    if (!paused && sec > 0 && !S.locked) {
      hideT = setTimeout(() => {
        if (FP) { const vd = FP.el.querySelector('.vd'); if (vd) vd.classList.remove('ctl'); }
        if (YT_CTL.host) YT_CTL.host.classList.remove('ctl');
      }, sec * 1000);
    }
  }
  function bindVd(vd) {
    let tm = null;
    const chip = vd.querySelector('.h2x');
    const endHold = () => { clearTimeout(tm); if (!S.held) return; S.held = false; S.noTap = Date.now(); syncRate(S.ps.speed); chip.classList.add('hide'); };
    vd.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,input,.sw') || S.locked || !vd.classList.contains('vm')) return;
      if (S.ps.hold) { clearTimeout(tm); tm = setTimeout(() => { if (isMediaPaused()) return; S.held = true; syncRate(2); vib(12); chip.classList.remove('hide'); }, 450); }
    });
    const end = () => { clearTimeout(tm); endHold(); };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => vd.addEventListener(ev, end));
  }
  function openFull() {
    if (FP || !S.cur) return;
    if (S.inVPop) { S.inVPop = false; const vp = $('#vpop'); if (vp) vp.classList.remove('on', 'ctl', 'manual', 'yt-mode'); }
    const isVid = S.mode === 'video';
    const isYtVid = !!(S.useYt && isVid);
    const w = document.createElement('div'); w.className = isVid ? 'fpw vmode' : 'fpw amode';
    w.innerHTML = '<div class="amb"></div>' +
      '<div class="ptop"><button class="ib" data-x="fpclose" aria-label="Minimize">' + ic('down', 30) + '</button><div class="mseg"><button class="mb" data-x="mode" data-m="audio">Audio</button><button class="mb" data-x="mode" data-m="video">Video</button></div><button class="ib" data-x="vset" aria-label="Player settings">' + ic('gear', 22) + '</button></div>' +
      '<div class="vwrap"><div class="vd' + (isYtVid ? ' vm yt-live' : ' ctl') + '" data-x="vtap"><img class="vi" alt="">' +
      '<div class="h2x hide">2x ' + ic('next', 16) + '</div><div class="hud"></div>' +
      '<div class="vctl"><div class="trr"><button class="ib wh vonly" data-x="popup" aria-label="Popup player">' + ic('pip', 22) + '</button><button class="ib wh vonly" data-x="lock" aria-label="Lock controls">' + ic('lock', 22) + '</button><button class="ib wh" data-x="vset" aria-label="Player settings">' + ic('gear', 22) + '</button></div>' +
      '<button class="ib wh lkb" data-x="unlock" aria-label="Unlock controls">' + ic('unlock', 30) + '</button>' +
      '<div class="cc"><button class="ib wh" data-x="prev" aria-label="Previous">' + ic('prev', 32) + '</button><button class="ib wh bigw pp" data-pp="big" data-x="toggle" aria-label="Play or pause"><span class="ppi"></span><i class="spin"></i></button><button class="ib wh" data-x="next" aria-label="Next">' + ic('next', 32) + '</button></div>' +
      '<div class="tm" data-x="tmtoggle"><span class="tcur">0:00</span> / <span class="tdur">0:00</span></div><div class="br"><button class="spchip" id="qChip" data-x="qsheet" aria-label="Video quality">' + actualQBadge() + '</button><button class="spchip" id="spChip" data-x="speedsheet" aria-label="Playback speed">1x</button><button class="ib wh fsb" data-x="fs" aria-label="Fullscreen">' + ic('fs', 22) + '</button></div></div>' +
      '<input class="seekr yseek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Seek"></div></div>' +
      '<div class="wb"><div class="wt"><div class="grow"><h2 id="wTitle"></h2><div class="wc"><span id="wAv"></span><b id="wCh"></b></div></div><button class="ib hrt" id="hrt" data-x="fpfav" aria-label="Like"></button></div>' +
      '<div class="actl"><input class="seekr" type="range" min="0" max="0" step="0.1" value="0" aria-label="Seek"><div class="tl2"><span class="tcur">0:00</span><span class="tdur">0:00</span></div>' +
      '<div class="row"><button class="ib" id="aShuf" data-x="shuffle" aria-label="Shuffle">' + ic('shuffle', 24) + '</button><button class="ib" data-x="prev" aria-label="Previous">' + ic('prev', 34) + '</button><button class="abig" data-pp="big" data-x="toggle" aria-label="Play or pause"><span class="ppi"></span><i class="spin"></i></button><button class="ib" data-x="next" aria-label="Next">' + ic('next', 34) + '</button><button class="ib" id="aRep" data-x="repeat" aria-label="Loop"></button></div></div>' +
      '<div class="pills"><button class="pill" data-x="fpfav" id="pLike"></button><button class="pill" data-x="fpoff">' + ic('dl', 20) + 'Save offline</button><button class="pill" data-x="fpdl">' + ic('dl', 20) + 'Download</button><button class="pill" data-x="fpshare">' + ic('share', 20) + 'Share</button><button class="pill vonlyp" data-x="qsheet" id="pQuality">' + ic('gear', 20) + '<span id="pQTxt">Quality ' + actualQBadge() + '</span></button><button class="pill" data-x="speedsheet">' + ic('speed', 20) + '<span id="pSpd">Speed</span></button><button class="pill" data-x="sound">' + ic('eq', 20) + 'Sound</button><button class="pill" data-x="abloop" id="pAB">' + ic('repeat', 20) + '<span>A-B loop</span></button><button class="pill" data-x="fppl">' + ic('plist', 20) + 'Playlist</button><button class="pill vonlyp" data-x="repeat" id="pLoop">' + ic('repeat', 20) + '<span>Loop</span></button><button class="pill vonlyp" data-x="shuffle" id="pShuf">' + ic('shuffle', 20) + 'Shuffle</button><button class="pill vonlyp" data-x="popup">' + ic('pip', 20) + 'Popup</button><button class="pill" data-x="vset">' + ic('gear', 20) + 'Settings</button><button class="pill" data-x="sleep">' + ic('timer', 20) + 'Timer</button><button class="pill" data-x="fpchat">' + ic('chat', 20) + 'Chat</button></div>' +
      '<div class="un"><b>Up next</b><label>Autoplay<input type="checkbox" class="sw2" data-set="auto"' + (S.auto ? ' checked' : '') + '></label></div><div id="wList"></div></div>';
    w._acts = {}; document.body.appendChild(w); S.locked = false;
    const rec = pushLayer(() => {
      FP = null; clearTimeout(hideT); S.locked = false;
      const at = A.currentTime || 0, wasVideo = S.mode === 'video';
      if (S.inVPop && wasVideo && S.cur) {
        if (S.useYt) {
          parkMedia();
        } else {
          const st = $('#vpop .vp-stage');
          if (st && A.parentNode !== st) st.appendChild(A);
          A.style.width = ''; A.style.height = ''; A.style.opacity = '';
        }
        w.classList.remove('on'); setTimeout(() => w.remove(), 220);
        updUI(); syncMode();
        return;
      }
      if (S.cur) S.popOpen = true;
      if (wasVideo && S.cur) {
        S.mode = 'audio'; LS.set('at_mode', 'audio');
        parkMedia();
        LS.set('at_session', { queue: S.queue.slice(0, 200), qi: S.qi, cur: S.cur, mode: 'audio', position: at });
        toast('Continuing as audio');
      } else parkMedia();
      w.classList.remove('on'); setTimeout(() => w.remove(), 280);
      updUI(); syncMode();
    });
    FP = { el: w, rec, sig: '' };
    $$('.seekr', w).forEach((sk) => {
      sk.addEventListener('input', () => {
        sk._drag = true; const d = Number(sk.max) || 1, pc = sk.value / d * 100;
        $$('.seekr', w).forEach((o) => { if (o !== sk) o.value = sk.value; o.style.setProperty('--p', pc + '%'); });
        $$('.tcur', w).forEach((a) => { a.textContent = fmt(sk.value); });
      });
      sk.addEventListener('change', () => { syncSeek(Number(sk.value)); sk._drag = false; });
    });
    bindVd(w.querySelector('.vd'));
    requestAnimationFrame(() => w.classList.add('on'));
    updUI(); applyPS(); armHide();
  }
  const closeFull = () => { if (FP) dropLayer(FP.rec); };

  function ensureMediaHost() {
    let host = document.getElementById('at-media-host');
    if (!host) { host = document.createElement('div'); host.id = 'at-media-host'; host.style.cssText = 'position:fixed;left:-2px;top:-2px;width:1px;height:1px;overflow:hidden;opacity:.001;pointer-events:none;z-index:-1;'; document.body.appendChild(host); }
    return host;
  }
  function parkMedia() {
    const host = ensureMediaHost();
    if (A.parentNode !== host) host.appendChild(A);
    A.style.width = '1px'; A.style.height = '1px'; A.style.opacity = '.001';
  }
  function attachVideo() {
    if (!FP) return;
    const vd = FP.el.querySelector('.vd');
    if (S.useYt) {
      vd.classList.add('vm', 'yt-live');
      syncYtBox();
      setTimeout(syncYtBox, 80);
      return;
    }
    vd.classList.remove('yt-live');
    if (A.parentNode !== vd) vd.insertBefore(A, vd.querySelector('.vctl'));
    A.style.width = ''; A.style.height = ''; A.style.opacity = '';
    vd.classList.add('vm'); vd.dataset.fit = S.ps.fit; vd.dataset.mirror = S.ps.mirror ? '1' : '0';
  }
  function detachVideo() {
    if (S.inVPop) closeVPop(false);
    setOsPipMode(false);
    if (S.useYt) {
      if (FP) { const vd = FP.el.querySelector('.vd'); vd.classList.remove('vm', 'lk'); S.locked = false; }
      syncYtBox();
      setTimeout(syncYtBox, 80);
      return;
    }
    parkMedia();
    if (FP) { const vd = FP.el.querySelector('.vd'); vd.classList.remove('vm', 'lk'); S.locked = false; }
  }
  function setMode(m) {
    if (S.mode === m) return;
    const was = S.mode, at = ytCurTime();
    S.mode = m; LS.set('at_mode', m);
    if (m === 'video') silenceCompetingMedia(!!S.useYt);
    if (S.cur && S.useYt) {
      if (m === 'video') {
        if (!FP) openFull();
        if (FP) { attachVideo(); FP.el.classList.remove('amode'); FP.el.classList.add('vmode'); }
        ytApplyAudio();
      } else {
        detachVideo();
        if (FP) { FP.el.classList.add('amode'); FP.el.classList.remove('vmode'); FP.el.querySelector('.vd').classList.remove('vm'); }
      }
      syncYtBox();
      setTimeout(syncYtBox, 120);
      toast(m === 'video' ? 'Video mode' : 'Audio mode');
      syncMode(); updFull(); if (S.tab === 'me') renderMe();
      return;
    }
    if (S.cur && was === 'video' && m === 'audio') {
      detachVideo();
      if (FP) { FP.el.classList.add('amode'); FP.el.classList.remove('vmode'); FP.el.querySelector('.vd').classList.remove('vm'); }
    } else if (S.cur && was === 'audio' && m === 'video') {
      if (A.getAttribute('src') && !S.audioOnlyStream) {
        silenceCompetingMedia(false);
        if (!FP) openFull();
        if (FP) { attachVideo(); FP.el.classList.remove('amode'); FP.el.classList.add('vmode'); }
        applyAudioRouting();
        if (S.wantPlay && A.paused) {
          if (S.dual && AU.getAttribute('src')) checkBothReady(startToken);
          else handlePlayPromise(A.play(), startToken);
        }
      } else {
        start(S.cur, at);
      }
    }
    toast(m === 'video' ? 'Video mode' : 'Audio mode');
    syncMode(); updFull(); if (S.tab === 'me') renderMe();
  }
  function playAs(m, list, i) {
    if (S.mode !== m) { S.mode = m; LS.set('at_mode', m); if (S.tab === 'me') renderMe(); }
    play(list, i, true);
  }
  function skip(sec) { if (!S.cur) return; syncSeek(ytCurTime() + sec); }
  function dtSeek(vd, side) {
    const dt = S.dt; dt.t = Date.now(); dt.total += S.ps.step; skip(side * S.ps.step); vib(10);
    clearTimeout(dt.o); clearTimeout(dt.r);
    if (!dt.el) { dt.el = document.createElement('div'); vd.appendChild(dt.el); }
    const el = dt.el; el.className = 'rip ' + (side < 0 ? 'L' : 'R');
    el.innerHTML = '<span class="chv">' + ic('play', 22).repeat(3) + '</span><b>' + (side < 0 ? '−' : '+') + dt.total + ' seconds</b>';
    dt.o = setTimeout(() => { el.classList.add('out'); dt.r = setTimeout(() => { el.remove(); if (S.dt === dt) S.dt = null; }, 280); }, 650);
  }
  let WL = null;
  async function acquireWL() {
    if (!S.ps.wake || S.mode !== 'video' || !navigator.wakeLock || WL || document.hidden) return;
    try { WL = await navigator.wakeLock.request('screen'); WL.addEventListener('release', () => { WL = null; }); } catch (e) {}
  }
  function releaseWL() { if (WL) { try { WL.release(); } catch (e) {} WL = null; } }
  function applyPS() {
    syncRate(); applyPitch(); applyFilter();
    if (FP) { const vd = FP.el.querySelector('.vd'); vd.dataset.fit = S.ps.fit; vd.dataset.mirror = S.ps.mirror ? '1' : '0'; FP.el.classList.toggle('noamb', !S.ps.ambient); }
    updFull(); updProgress();
  }
  function changeQuality(newQ, targetKey, isAutoFallback) {
    const key = targetKey || currentQualityKey();
    const cleanQ = cleanQualityVal(newQ, key !== 'liveQ');
    if (!isAutoFallback) {
      S.ps[key] = cleanQ;
      const activePref = activeQualityPref();
      S.ps.q = activePref;
      S.curQ = activePref;
      if (S.cur) {
        NET_Q.manualOverrideFor = S.cur.id;
        NET_Q.locked720For = '';
      }
      LS.set('at_ps', S.ps);
    } else {
      S.curQ = cleanQ;
    }
    applyPS();
    if (!isAutoFallback && key !== currentQualityKey()) {
      const catNames = { ytQ: 'YouTube quality', liveQ: 'Live streaming quality', otherQ: 'Other videos quality' };
      toast((catNames[key] || 'Quality') + ': ' + qLabel(cleanQ));
      return;
    }
    if (S.useYt && YT_CTL.ready && YT_CTL.player) {
      YT_CTL._qAppliedFor = isAutoFallback && S.cur ? (S.cur.id + ':' + cleanQ) : '';
      ytForceQuality(cleanQ, 2);
      if (!isAutoFallback) toast('Quality: ' + qLabel(cleanQ));
      return;
    }
    if (!S.cur || S.audioOnlyStream) {
      if (!isAutoFallback) toast('Quality: ' + qLabel(cleanQ));
      return;
    }
    const curPos = A.currentTime || 0;
    const wasPlaying = !A.paused || S.wantPlay;
    S.curQ = cleanQ;
    LS.set('at_ps', S.ps);
    applyPS();

    const vUrl = mediaUrl(S.cur.id, false, cleanQ);
    const qNum = Number(cleanQ);

    const tok = startToken;
    const reqId = S.cur.id;
    const qTrack = S.cur;
    if (headAC) { try { headAC.abort(); } catch (e) {} }
    const ac = new AbortController();
    headAC = ac;
    const qTimer = setTimeout(() => { try { ac.abort(); } catch (e) {} }, 8000);
    fetch(vUrl, { method: 'HEAD', signal: ac.signal }).then((hr) => {
      clearTimeout(qTimer);
      if (headAC === ac) headAC = null;
      if (tok !== startToken || !S.cur || S.cur.id !== reqId) return;
      let needDual = true, audioSrc = '/api/stream/' + reqId, actualH = 0;
      if (hr && hr.ok) {
        needDual = hr.headers.get('X-Needs-Audio') === '1';
        audioSrc = hr.headers.get('X-Audio-Url') || ('/api/stream/' + reqId);
        actualH = Number(hr.headers.get('X-Video-Height')) || 0;
      }
      S.actualH = actualH || (qNum > 0 ? qNum : 0);
      S.wantPlay = wasPlaying;

      if (needDual && S.dual && AU.getAttribute('src')) {
        S.syncHold = true; S.syncStarting = false; S.buf.v = true;
        document.body.classList.add('buffering');
        try { A.pause(); } catch (e) {}
        try { AU.pause(); } catch (e) {}
        if (audioSrc && AU.getAttribute('src') !== audioSrc) {
          S.buf.a = true;
          AU.src = audioSrc;
          attachMetaSeek(AU, curPos, tok);
          try { AU.load(); } catch (e) {}
        } else {
          try { AU.currentTime = curPos; } catch (e) {}
        }
        applyAudioRouting();
        A.src = vUrl;
        attachMetaSeek(A, curPos, tok);
        try { A.load(); } catch (e) {}
        toast('Quality: ' + actualQBadge());
        updFull();
        return;
      }
      start(qTrack, curPos, cleanQ);
      toast('Quality: ' + qLabel(cleanQ));
    }).catch(() => {
      clearTimeout(qTimer);
      if (headAC === ac) headAC = null;
      if (tok !== startToken || !S.cur || S.cur.id !== reqId) return;
      start(qTrack, curPos, cleanQ);
      toast('Quality: ' + qLabel(cleanQ));
    });
  }
  function setPS(k, v) {
    if (PS_NUM.indexOf(k) >= 0) v = Number(v);
    else if (PS_BOOL.indexOf(k) >= 0) v = v === true || v === 'true';
    if (k === 'q' || k === 'ytQ' || k === 'liveQ' || k === 'otherQ') {
      changeQuality(v, k === 'q' ? currentQualityKey() : k);
      return;
    }
    S.ps[k] = v; LS.set('at_ps', S.ps); applyPS();
    if (k === 'wake') { if (v) acquireWL(); else releaseWL(); }
    if (k === 'hide') armHide();
    if (k === 'boost' || k === 'bass' || k === 'eq') fxApply();
  }
  let vpopHideT = null;
  function armVPopHide() {
    clearTimeout(vpopHideT);
    const vp = $('#vpop');
    if (vp && S.inVPop && !document.documentElement.classList.contains('pip-only-video') && !isMediaPaused()) {
      vpopHideT = setTimeout(() => { vp.classList.remove('ctl'); }, 3000);
    }
  }
  function setOsPipMode(on) {
    const h = document.documentElement;
    if (on && !isChatOrModalOpen() && S.mode === 'video' && S.cur && (FP || S.inVPop) && !isMediaPaused()) {
      h.classList.add('pip-only-video');
    } else {
      h.classList.remove('pip-only-video');
    }
  }
  function isOsPipWindow() {
    try {
      if (isChatOrModalOpen() || isMediaPaused()) return false;
      if (window.matchMedia && window.matchMedia('(display-mode: picture-in-picture)').matches) return true;
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return false;
      if (S.mode !== 'video' || !S.cur || (!FP && !S.inVPop)) return false;
      const sw = (screen && screen.height) || 0;
      if (sw > 480 && innerHeight > 0 && innerHeight <= 310 && innerWidth <= 480) return true;
    } catch (e) {}
    return false;
  }
  function isNativeApp() {
    try {
      if (window.AndroidApp) return true;
      if (window.webkit && window.webkit.messageHandlers) return true;
      const ua = navigator.userAgent || '';
      if (/;\s*wv\)|SocialTubeApp/i.test(ua)) return true;
    } catch (e) {}
    return false;
  }
  function clampVPopBox(vp) {
    if (!vp) return;
    const pos = LS.get('at_vpop', null);
    if (pos && Array.isArray(pos) && pos.length === 2) {
      const w = vp.offsetWidth || Math.min(288, Math.round(innerWidth * 0.76)) || 260;
      const h = vp.offsetHeight || Math.round(w * 9 / 16) || 146;
      const x = Math.max(6, Math.min(Math.max(6, innerWidth - w - 6), Number(pos[0]) || 0));
      const y = Math.max(6, Math.min(Math.max(6, innerHeight - h - 6), Number(pos[1]) || 0));
      vp.style.left = x + 'px'; vp.style.top = y + 'px'; vp.style.right = 'auto'; vp.style.bottom = 'auto';
    } else {
      vp.style.left = ''; vp.style.top = '';
      vp.style.right = '10px';
      vp.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + 74px)';
    }
  }
  function openVPop(manual) {
    if (S.mode !== 'video' || !S.cur) return;
    // App keeps automatic OS PiP behavior; browsers (desktop & mobile) open floating popup manually on tap.
    if (!manual && !document.hidden && !isOsPipWindow()) {
      toast('Tap the popup button to float this video');
      return;
    }
    const vp = $('#vpop'); if (!vp) return;
    setOsPipMode(false);
    if (!S.useYt) {
      const st = vp.querySelector('.vp-stage');
      if (st && A.parentNode !== st) st.appendChild(A);
      A.style.width = ''; A.style.height = ''; A.style.opacity = '';
      vp.classList.remove('yt-mode', 'yt-vpop-paused', 'yt-vpop-ended');
    } else {
      vp.classList.add('yt-mode');
      if (YT_CTL.state === 2) { vp.classList.remove('yt-vpop-ended'); vp.classList.add('yt-vpop-paused'); }
      else if (YT_CTL.state === 0) { vp.classList.remove('yt-vpop-paused'); vp.classList.add('yt-vpop-ended'); }
      else { vp.classList.remove('yt-vpop-paused', 'yt-vpop-ended'); }
    }
    S.inVPop = true; S.popOpen = false;
    vp.classList.add('on', 'ctl');
    if (manual) vp.classList.add('manual');
    else vp.classList.remove('manual');
    clampVPopBox(vp);
    if (FP) dropLayer(FP.rec);
    updUI(); updPlayState(); updProgress(); armVPopHide();
    if (S.useYt) {
      syncYtBox();
      setTimeout(syncYtBox, 80);
      setTimeout(syncYtBox, 260);
    }
  }
  function closeVPop(expandToFull) {
    clearTimeout(vpopHideT);
    const vp = $('#vpop');
    S.inVPop = false;
    if (vp) vp.classList.remove('on', 'ctl', 'manual', 'yt-mode', 'yt-vpop-paused', 'yt-vpop-ended');
    if (expandToFull && S.cur) {
      openFull();
      if (S.mode === 'video') attachVideo();
    } else if (!FP && !S.useYt) {
      parkMedia();
    }
    if (S.useYt) { syncYtBox(); setTimeout(syncYtBox, 80); }
    updUI();
  }
  function tryNativePip() {
    if (!A || A.readyState < 1) return Promise.reject(new Error('not-ready'));
    if (document.pictureInPictureEnabled && !A.disablePictureInPicture && typeof A.requestPictureInPicture === 'function') {
      return A.requestPictureInPicture();
    }
    if (typeof A.webkitSupportsPresentationMode === 'function' && A.webkitSupportsPresentationMode('picture-in-picture')) {
      try { A.webkitSetPresentationMode('picture-in-picture'); return Promise.resolve(); } catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(new Error('unsupported'));
  }
  // Desktop Chrome/Edge: floating window, clean chrome-free YouTube player with SocialTube SVG controls below it
  let ytPipWin = null;
  async function openYtDocPip() {
    if (ytPipWin) { ytPipWin.close(); return; }
    let id = S.cur.id;
    const at = Math.floor(ytCurTime());
    const initDur = Math.max(0, Number(durOf()) || 0);
    const reqQ = (S.cur && NET_Q.locked720For === S.cur.id) ? '720' : '1080';
    let win;
    try {
      win = await window.documentPictureInPicture.requestWindow({ width: 480, height: 320 });
    } catch (e) { toast('Could not open the popup player'); return; }
    ytPipWin = win;
    syncPause();
    const d = win.document;
    const prevSvg = ic('prev', 18);
    const nextSvg = ic('next', 18);
    const playSvg = ic('play', 20);
    const pauseSvg = ic('pause', 20);
    d.head.innerHTML =
      '<style>' +
      '*{box-sizing:border-box}' +
      'html,body{margin:0;height:100vh;width:100vw;display:flex;flex-direction:column;background:#000;color:#fff;font:12px/1 system-ui,-apple-system,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}' +
      '.stage{position:relative;flex:1;min-height:0;width:100%;background:#000;overflow:hidden}' +
      '.stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;pointer-events:none;background:#000}' +
      '.tap{position:absolute;inset:0;z-index:2;border:0;margin:0;padding:0;background:transparent;cursor:pointer}' +
      '.bar{height:50px;flex:0 0 50px;display:flex;align-items:center;gap:4px;padding:0 12px 0 8px;background:#0b0b0f;border-top:1px solid rgba(255,255,255,.08)}' +
      '.btn{width:34px;height:34px;flex:0 0 34px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:999px;background:transparent;color:#fff;cursor:pointer;padding:0;transition:background .15s,transform .12s}' +
      '.btn:hover{background:rgba(255,255,255,.12)}' +
      '.btn:active{transform:scale(.92)}' +
      '.btn.pp{width:36px;height:36px;flex:0 0 36px;background:rgba(255,255,255,.1)}' +
      '.btn.pp:hover{background:rgba(255,255,255,.2)}' +
      '.btn svg{display:block;fill:currentColor}' +
      '.seek{flex:1;min-width:48px;height:18px;margin:0 8px 0 6px;-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer;--pct:0%}' +
      '.seek::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:linear-gradient(to right,#ef4444 0%,#ef4444 var(--pct),rgba(255,255,255,.22) var(--pct),rgba(255,255,255,.22) 100%)}' +
      '.seek::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:12px;height:12px;border-radius:999px;background:#ef4444;border:2px solid #fff;margin-top:-4px;box-shadow:0 1px 4px rgba(0,0,0,.55);transition:transform .12s}' +
      '.seek:hover::-webkit-slider-thumb{transform:scale(1.16)}' +
      '.seek::-moz-range-track{height:4px;border-radius:999px;background:rgba(255,255,255,.22)}' +
      '.seek::-moz-range-progress{height:4px;border-radius:999px;background:#ef4444}' +
      '.seek::-moz-range-thumb{width:12px;height:12px;border-radius:999px;background:#ef4444;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.55)}' +
      '.tm{flex:0 0 auto;font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.68);white-space:nowrap;letter-spacing:.01em}' +
      '.tm b{color:#fff;font-weight:600}' +
      '.tm i{font-style:normal;margin:0 3px;opacity:.5}' +
      '</style>';
    d.body.innerHTML =
      '<div class="stage">' +
        '<iframe allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
        '<button type="button" class="tap" data-a="toggle" aria-label="Play or pause"></button>' +
      '</div>' +
      '<div class="bar">' +
        '<button type="button" class="btn" data-a="prev" aria-label="Previous">' + prevSvg + '</button>' +
        '<button type="button" class="btn pp" data-a="toggle" aria-label="Play or pause">' + pauseSvg + '</button>' +
        '<button type="button" class="btn" data-a="next" aria-label="Next">' + nextSvg + '</button>' +
        '<input type="range" class="seek" min="0" max="' + initDur + '" step="0.5" value="' + at + '" aria-label="Seek">' +
        '<span class="tm"><b class="cur">' + fmt(at) + '</b><i>/</i><span class="dur">' + fmt(initDur) + '</span></span>' +
      '</div>';
    const frame = d.querySelector('iframe');
    const ppBtn = d.querySelector('.btn.pp');
    const seek = d.querySelector('.seek');
    const curEl = d.querySelector('.tm .cur');
    const durEl = d.querySelector('.tm .dur');
    frame.src = location.origin + '/yt-popup?v=' + encodeURIComponent(id) + '&t=' + at + '&q=' + reqQ;
    const fw = () => frame.contentWindow || null;
    const player = () => { const w = fw(); return (w && w.yp) || null; };
    const setSeekPct = (val, max) => {
      const pct = max > 0 ? Math.max(0, Math.min(100, (val / max) * 100)) : 0;
      seek.style.setProperty('--pct', pct.toFixed(2) + '%');
    };
    const syncIcon = (st) => {
      if (!ppBtn) return;
      const playing = st === 1 || st === 3;
      const want = playing ? pauseSvg : playSvg;
      if (ppBtn.dataset.st !== (playing ? '1' : '0')) {
        ppBtn.dataset.st = playing ? '1' : '0';
        ppBtn.innerHTML = want;
        ppBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      }
    };
    setSeekPct(at, initDur);
    let dragging = false, endedId = '', last = at, knownDur = initDur;
    const togglePlay = () => {
      const w = fw();
      if (w && typeof w.ypToggle === 'function') { w.ypToggle(); return; }
      const p = player();
      if (!p) return;
      try {
        const st = p.getPlayerState();
        if (st === 1 || st === 3) { p.pauseVideo(); syncIcon(2); }
        else { p.playVideo(); syncIcon(1); }
      } catch (e) {}
    };
    d.body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const act = b.dataset.a;
      if (act === 'prev') prev();
      else if (act === 'next') next(false);
      else if (act === 'toggle') togglePlay();
    });
    const onMsg = (ev) => {
      if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'at-yp-state') return;
      syncIcon(Number(ev.data.state));
    };
    win.addEventListener('message', onMsg);
    window.addEventListener('message', onMsg);
    seek.addEventListener('input', () => {
      dragging = true;
      const v = Number(seek.value) || 0;
      curEl.textContent = fmt(v);
      setSeekPct(v, Number(seek.max) || knownDur);
    });
    seek.addEventListener('change', () => {
      const p = player();
      const v = Number(seek.value) || 0;
      last = v;
      if (p) { try { p.seekTo(v, true); } catch (e) {} }
      dragging = false;
    });
    const timer = setInterval(() => {
      const p = player();
      if (!p) return;
      if (!isMediaPaused()) syncPause();
      if (S.cur && S.cur.id !== id) {
        id = S.cur.id;
        endedId = '';
        last = 0;
        knownDur = Math.max(0, Number(durOf()) || 0);
        const w = fw();
        if (w && typeof w.ypLoad === 'function') w.ypLoad(id, 0);
        else { try { p.loadVideoById(id); } catch (e) {} }
        return;
      }
      try {
        last = p.getCurrentTime() || 0;
        const total = p.getDuration() || knownDur || 0;
        if (total > 0) knownDur = total;
        seek.max = knownDur;
        if (!dragging) {
          seek.value = last;
          curEl.textContent = fmt(last);
          setSeekPct(last, knownDur);
        }
        durEl.textContent = fmt(knownDur);
        const st = p.getPlayerState();
        syncIcon(st);
        if (st === 0 && endedId !== id) { endedId = id; next(false); }
      } catch (e) {}
    }, 350);
    win.addEventListener('pagehide', () => {
      clearInterval(timer);
      win.removeEventListener('message', onMsg);
      window.removeEventListener('message', onMsg);
      ytPipWin = null;
      if (S.cur && S.cur.id === id) syncSeek(last);
    });
  }
  async function popupPlayer(fromOs) {
    if (S.mode !== 'video' || !S.cur) { if (!fromOs) toast('Switch to Video to use the popup player'); return; }
    if (fromOs && (isChatOrModalOpen() || isMediaPaused() || (!FP && !S.inVPop))) {
      setOsPipMode(false);
      return;
    }
    // Toggle off if already in native PiP, Safari PiP, Document PiP, or floating video popup.
    if (!fromOs) {
      if (ytPipWin) { try { ytPipWin.close(); } catch (e) {} return; }
      if (document.pictureInPictureElement) { try { await document.exitPictureInPicture(); } catch (e) {} return; }
      if (A.webkitPresentationMode === 'picture-in-picture' && typeof A.webkitSetPresentationMode === 'function') { try { A.webkitSetPresentationMode('inline'); } catch (e) {} return; }
      if (S.inVPop) { closeVPop(true); return; }
    }
    const nativeApp = isNativeApp();
    // Native app keeps its exact existing OS PiP flow unchanged (never when Messenger is open or paused).
    if (nativeApp && (fromOs || document.hidden || isOsPipWindow())) {
      setOsPipMode(true);
      if (S.useYt) syncYtBox();
      return;
    }
    // Desktop browser Document PiP with clean chrome-free /yt-popup player.
    if (!fromOs && S.useYt && window.documentPictureInPicture && !nativeApp) {
      openYtDocPip();
      return;
    }
    // Prefer native video-only PiP when using <video> element directly.
    if (!S.useYt && A.readyState >= 1) {
      try { await tryNativePip(); return; } catch (e) {}
    }
    // OS-triggered PiP flow (app/OS).
    if (fromOs || document.hidden || isOsPipWindow()) {
      setOsPipMode(true);
      if (S.useYt) syncYtBox();
      return;
    }
    // Manual floating popup on Android/iOS mobile & non-DocPiP browsers.
    openVPop(true);
    if (!nativeApp && S.useYt && !window.documentPictureInPicture && /Android|iPhone|iPad|iPod/i.test((navigator && navigator.userAgent) || '') && !S._ytPipHintShown) {
      S._ytPipHintShown = true;
      toast('In-app popup on — mobile browsers block YouTube over other apps');
    }
  }
  function awayAudio(forBgBrowser) {
    if (!S.cur) return;
    if (S.awayAudio && S.awayPrevUseYt && AU && AU.getAttribute('src') && !AU.paused) return;
    const at = Math.max(0, Number(ytCurTime()) || 0);
    const wasYt = !!S.useYt;
    const vidId = String(S.cur.id || '');
    setOsPipMode(false);
    S.awayAudio = true; S._awayEnterAt = Date.now(); S._bgAutoResumeFor = '';
    S.awayPrevUseYt = wasYt;
    S.awayPrevInVPop = !!S.inVPop;
    S.awayOrigMode = S.mode;
    S.awayAt = at;
    S.mode = 'audio';
    const startBgAu = (url, seekAt) => {
      if (!url || !S.awayAudio || !S.cur || String(S.cur.id) !== vidId) return;
      try {
        AU._dlTriedForId = ''; AU._handoffId = vidId; AU._pendingHandoff = true;
        AU._swapping = true;
        if (typeof document !== 'undefined' && document.body && !AU.parentNode && typeof document.body.appendChild === 'function') {
          try { document.body.appendChild(AU); } catch (e) {}
        }
        AU.src = url;
        if (seekAt > 1) {
          const seekOnReady = () => { try { AU.currentTime = seekAt; } catch (e) {} AU.removeEventListener('loadedmetadata', seekOnReady); };
          if (AU.readyState >= 1) { try { AU.currentTime = seekAt; } catch (e) {} }
          else AU.addEventListener('loadedmetadata', seekOnReady);
        }
        AU.volume = 0;
        AU.muted = true;
        AU.playbackRate = (S.ps && S.ps.speed) || 1;
        const pp = AU.play();
        if (pp && typeof pp.catch === 'function') pp.catch(() => {
          if (AU._pendingHandoff && AU._handoffId === vidId) {
            AU._pendingHandoff = false; AU._swapping = true;
            try { AU.pause(); AU.removeAttribute('src'); AU.load(); } catch (er) {}
            AU._swapping = false;
            if (S.bgAudioReadyId === vidId) S.bgAudioReadyUrl = '';
            syncYtBox();
          }
        });
        AU._swapping = false;
        try { setMeta(); if (typeof setPos === 'function') setPos(); } catch (e) {}
        if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {} }
        syncYtBox();
      } catch (e) { AU._swapping = false; }
    };
    S.awayAt = at;
    S.mode = 'audio';
    if (forBgBrowser && wasYt && vidId) {
      // Keep background playback alive: probe cached /api/stream/:id (returns 200 only when cached locally);
      // otherwise keep YT_CTL.player active via .yt-bg-audio offscreen keepalive so Android Chrome never drops audio.
      S.wantPlay = true;
      try { setMeta(); } catch (e) {}
      if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {} }
      if (S.bgAudioReadyId === vidId && S.bgAudioReadyUrl) {
        startBgAu(S.bgAudioReadyUrl, at);
      } else {
        const streamUrl = '/api/stream/' + encodeURIComponent(vidId);
        const dlUrl = '/api/download/' + encodeURIComponent(vidId) + '?format=m4a&inline=1';
        fetch(streamUrl, { method: 'HEAD', credentials: 'same-origin' })
          .then((hr) => {
            if (!S.awayAudio || !S.cur || String(S.cur.id) !== vidId) return;
            if (hr && hr.ok) {
              S.bgAudioReadyId = vidId; S.bgAudioReadyUrl = streamUrl;
              startBgAu(streamUrl, Math.max(0, Number(ytCurTime()) || at));
              return;
            }
            return fetch(dlUrl, { method: 'HEAD', credentials: 'same-origin' }).then((dr) => {
              if (!dr || !dr.ok || !dr.headers || !/^HIT-/i.test(String(dr.headers.get('X-Cache') || '')) || !S.awayAudio || !S.cur || String(S.cur.id) !== vidId) return;
              S.bgAudioReadyId = vidId; S.bgAudioReadyUrl = dlUrl;
              startBgAu(dlUrl, Math.max(0, Number(ytCurTime()) || at));
            });
          })
          .catch(() => {});
      }
      if (false) fetch('/api/stream/' + encodeURIComponent(vidId), { method: 'HEAD', credentials: 'same-origin' })
        .then((hr) => {
          if (!hr || !hr.ok || !document.hidden || !S.awayAudio || !S.cur || String(S.cur.id) !== vidId) return;
          const curAt = Math.max(0, Number(ytCurTime()) || at);
          try { if (YT_CTL.player && typeof YT_CTL.player.pauseVideo === 'function') YT_CTL.player.pauseVideo(); } catch (e) {}
          try {
            AU.src = '/api/stream/' + encodeURIComponent(vidId);
            if (curAt > 1) {
              const seekOnReady = () => { try { AU.currentTime = curAt; } catch (e) {} AU.removeEventListener('loadedmetadata', seekOnReady); };
              if (AU.readyState >= 1) { try { AU.currentTime = curAt; } catch (e) {} }
              else AU.addEventListener('loadedmetadata', seekOnReady);
            }
            AU.volume = S.muted ? 0 : Math.max(0, Math.min(1, Number(S.vol) || 1));
            AU.muted = !!S.muted;
            AU.playbackRate = S.ps.speed || 1;
            const pp = AU.play();
            if (pp && typeof pp.catch === 'function') pp.catch(() => {});
            syncYtBox();
          } catch (e) {}
        })
        .catch(() => {});
    } else if (!S.useYt) {
      parkMedia();
    }
    if (FP) { FP.el.classList.add('amode'); FP.el.classList.remove('vmode'); FP.el.querySelector('.vd').classList.remove('vm'); }
    if (S.useYt) syncYtBox();
    syncMode();
  }
  function qualityOptions(curId, modeKey) {
    const key = modeKey || currentQualityKey();
    const base = key === 'liveQ' ? Q_OPTS_LIVE : Q_OPTS_STD;
    const sel = cleanQualityVal(S.ps[key], key !== 'liveQ');
    const act = actualQNum();
    const showAct = key === currentQualityKey() && curId && act;
    return base.map((k) => {
      if (showAct && sel === k && act !== Number(k)) return [k, qLabel(k) + ' (' + act + 'p)'];
      return [k, qLabel(k)];
    });
  }
  function vsetSheet(tab) {
    if (tab) S.vtab = tab;
    const curId = S.cur ? S.cur.id : '';
    const TABS = [['play', 'Playback'], ['video', 'Video'], ['audio', 'Sound'], ['more', 'More']];
    const chips = (k, label, opts) => '<div class="ps"><b>' + label + '</b><div class="pcs">' + opts.map((o) => '<button class="pc' + (String(S.ps[k]) === String(o[0]) ? ' on' : '') + '" data-x="ps" data-k="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>';
    const tog = (k, label, sub) => '<label class="trow"><span class="grow">' + label + '<small>' + sub + '</small></span><input type="checkbox" class="sw2" data-pst="' + k + '"' + (S.ps[k] ? ' checked' : '') + '></label>';
    const sld = (k, label, min, max, step, unit) => '<div class="ps"><div class="srl"><b>' + label + '</b><span data-sv="' + k + '">' + S.ps[k] + unit + '</span></div><input type="range" class="rng" data-pss="' + k + '" data-u="' + unit + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + S.ps[k] + '" aria-label="' + label + '"></div>';
    const updBadge = (S.appUpdate && S.appUpdate.available) ? ' <span class="up-badge">v' + esc(S.appUpdate.version) + '</span>' : '';
    const bodies = {
      play: () => '<button class="opt" data-x="speedsheet">' + ic('speed') + '<span class="grow">Playback speed</span><span style="color:var(--mu)">' + fmtSp(S.ps.speed) + '</span></button>' +
        chips('step', 'Double tap to skip', [[5, '5s'], [10, '10s'], [15, '15s'], [30, '30s'], [60, '60s']]) +
        tog('dbl', 'Double tap to seek', 'Tap left or right twice, keep tapping for more') +
        tog('hold', 'Hold for 2x speed', 'Press and hold the video, release to go back') +
        tog('resume', 'Resume where you left', 'Long songs continue from your last position') +
        tog('pitch', 'Keep natural pitch', 'Voice stays normal when speed changes') +
        tog('haptic', 'Vibration feedback', 'Small buzz on seek, hold and like') +
        chips('hide', 'Hide controls after', [[0, 'Never'], [2, '2s'], [3, '3s'], [5, '5s']]) +
        tog('remain', 'Show remaining time', 'Tap the time on the player to switch') +
        '<button class="opt" data-x="sleep">' + ic('timer') + 'Sleep timer</button>',
      video: () => chips('ytQ', 'YouTube videos quality', qualityOptions(curId, 'ytQ')) +
        chips('liveQ', 'Live streaming videos quality', qualityOptions(curId, 'liveQ')) +
        chips('otherQ', 'Other videos quality', qualityOptions(curId, 'otherQ')) +
        '<div class="nt">Default is 1080p across all video types. If the network becomes weak, playback auto-switches and stays locked at 720p. Current video loads 10s ahead while the server preloads the next video (first 10s only).</div>' +
        chips('fit', 'Picture size', [['contain', 'Fit'], ['cover', 'Fill'], ['fill', 'Stretch']]) +
        tog('mirror', 'Mirror video', 'Flip the picture left to right') +
        tog('ambient', 'Ambient glow', 'Soft colour glow behind the player') +
        sld('bright', 'Brightness', 30, 170, 5, '%') + sld('contrast', 'Contrast', 60, 160, 5, '%') + sld('sat', 'Colour', 0, 200, 5, '%') +
        chips('away', 'When you leave the app', [['popup', 'Popup window'], ['audio', 'Audio only'], ['pause', 'Pause']]) +
        tog('wake', 'Keep screen on', 'While watching video') +
        '<button class="opt" data-x="popup">' + ic('pip') + 'Open popup player now</button>',
      audio: () => chips('eq', 'Equaliser', [['flat', 'Flat'], ['bass', 'Bass'], ['vocal', 'Vocal'], ['treble', 'Treble'], ['rock', 'Rock'], ['soft', 'Soft']]) +
        sld('boost', 'Volume boost', 100, 300, 10, '%') + sld('bass', 'Extra bass', 0, 12, 1, ' dB') +
        '<div class="nt">Effects use your device audio engine. Boost above 150% may sound distorted, keep your ears safe.</div>',
      more: () => '<div class="sec">Accent colour</div><div class="dots">' + ACC.map((c) => '<button class="adot' + (S.accent === c ? ' on' : '') + '" data-x="accent" data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div>' +
        '<button class="opt" data-x="appupdate">' + ic('upd') + '<span class="grow">App update</span>' + updBadge + '</button>' +
        '<button class="opt" data-x="stats">' + ic('info') + 'Stats for nerds</button>' +
        '<button class="opt dng" data-x="psreset">' + ic('replay') + 'Reset player settings</button>',
    };
    const w = sheet('<h3>Player settings</h3><div class="stabs">' + TABS.map((x) => '<button data-x="stab" data-t="' + x[0] + '" class="' + (S.vtab === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div><div id="setBody">' + bodies[S.vtab]() + '</div>', {
      stab: (t) => { S.vtab = t.dataset.t; w.querySelectorAll('.stabs button').forEach((b) => b.classList.toggle('on', b === t)); w.querySelector('#setBody').innerHTML = bodies[S.vtab](); w.querySelector('.sh').scrollTop = 0; },
      ps: (t) => { setPS(t.dataset.k, t.dataset.v); w.querySelectorAll('[data-x="ps"][data-k="' + t.dataset.k + '"]').forEach((b) => b.classList.toggle('on', b.dataset.v === t.dataset.v)); },
      popup: () => { closeTop(); setTimeout(() => popupPlayer(), 80); },
      speedsheet: () => { closeTop(); setTimeout(speedSheet, 280); },
      stats: () => { closeTop(); setTimeout(statsSheet, 280); },
      sleep: () => { closeTop(); setTimeout(sleepSheet, 280); },
      appupdate: () => { closeTop(); setTimeout(() => checkAppUpdate(true), 240); },
      psreset: () => { S.ps = Object.assign({}, PS_DEF); S.curQ = '1080'; resetNetQForTrack(''); LS.set('at_ps', S.ps); applyPS(); fxApply(); closeTop(); toast('Player settings reset'); },
    });
    if (curId && !S.vFormats[curId]) {
      api('/api/vformats/' + curId).then((j) => {
        S.vFormats[curId] = j || { heights: [] };
        if (w.isConnected && S.vtab === 'video') { const b = w.querySelector('#setBody'); if (b) b.innerHTML = bodies.video(); }
      }).catch(() => {});
    }
  }
  function speedSheet() {
    const pre = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
    const h = '<h3>Playback speed</h3><div class="spdbig"><b id="spdv">' + fmtSp(S.ps.speed) + '</b></div>' +
      '<div class="ps"><input type="range" class="rng" data-spd min="0.25" max="3" step="0.05" value="' + S.ps.speed + '" aria-label="Speed"></div>' +
      '<div class="ps"><div class="pcs">' + pre.map((n) => '<button class="pc' + (S.ps.speed === n ? ' on' : '') + '" data-x="ps" data-k="speed" data-v="' + n + '">' + (n === 1 ? 'Normal' : fmtSp(n)) + '</button>').join('') + '</div></div>';
    const w = sheet(h, {
      ps: (t) => { setPS('speed', t.dataset.v); w.querySelector('#spdv').textContent = fmtSp(S.ps.speed); w.querySelector('[data-spd]').value = S.ps.speed; w.querySelectorAll('.pc').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === S.ps.speed)); },
    });
  }
  function statsSheet() {
    const rows = () => {
      const vb = A.buffered, vbe = vb && vb.length ? vb.end(vb.length - 1) : 0;
      const ab = AU.buffered, abe = ab && ab.length ? ab.end(ab.length - 1) : 0;
      const q = A.getVideoPlaybackQuality ? A.getVideoPlaybackQuality() : null;
      const drift = S.dual ? Math.round(((AU.currentTime || 0) - (A.currentTime || 0)) * 1000) + ' ms' : 'n/a';
      const r = [
        ['Mode', S.mode === 'video' ? (S.dual ? 'Video (Dual HD synced)' : 'Video (Single muxed)') : 'Audio'],
        ['Video ID', S.cur ? S.cur.id : '-'],
        ['Requested quality', S.mode === 'video' ? qLabel(S.curQ || activeQualityPref()) : 'audio'],
        ['Actual resolution', A.videoWidth ? A.videoWidth + ' x ' + A.videoHeight : (S.actualH ? S.actualH + 'p' : 'n/a')],
        ['Speed', fmtSp(A.playbackRate || 1)],
        ['Volume', Math.round((S.muted ? 0 : S.vol) * 100) + '%' + (S.ps.boost !== 100 ? ' (boost ' + S.ps.boost + '%)' : '')],
        ['Position', fmt(A.currentTime) + ' / ' + fmt(durOf())],
        ['Video buffered', fmt(vbe)],
        ['Audio buffered', S.dual ? fmt(abe) : 'same stream'],
        ['A/V drift', drift],
        ['Dropped frames', q ? q.droppedVideoFrames + ' / ' + q.totalVideoFrames : 'n/a'],
      ];
      return r.map((x) => '<div class="srow"><span>' + x[0] + '</span><span>' + esc(x[1]) + '</span></div>').join('');
    };
    const w = sheet('<h3>Stats for nerds</h3><div class="stb">' + rows() + '</div><div class="acts"><button class="btn pri" data-x="strf">Refresh</button></div>', { strf: () => { w.querySelector('.stb').innerHTML = rows(); } });
  }
  function updReleaseKey(info) {
    if (!info) return '';
    if (info.releaseId) return String(info.releaseId);
    return String((info.uploadedAt || 0) + '_' + String(info.sha256 || '').slice(0, 12) + '_' + (Number(info.versionCode) || 1));
  }
  function updStateKey() {
    return 'at_upd_state_' + String((BOOT && BOOT.me && BOOT.me.username) || '').toLowerCase();
  }
  function readUpdState() {
    const v = LS.get(updStateKey(), null);
    return v && typeof v === 'object' ? v : { releaseId: '', installed: false, snoozeUntil: 0 };
  }
  function isUpdateDismissed(info) {
    if (!info || !info.available) return true;
    const rel = updReleaseKey(info);
    if (info.installed === true) return true;
    const now = Date.now();
    if ((Number(info.snoozeUntil) || 0) > now) return true;
    const st = readUpdState();
    // Only honor local installed/later dismissal if it matches THIS exact uploaded release
    if (st.releaseId && st.releaseId === rel) {
      if (st.installed === true) return true;
      if ((Number(st.snoozeUntil) || 0) > now) return true;
    }
    return false;
  }
  function dismissUpdate(action, code, releaseId) {
    const isInst = action === 'installed';
    const rel = String(releaseId || updReleaseKey(S.appUpdate) || '');
    const prev = readUpdState();
    const sameRel = prev.releaseId === rel;
    const snoozeUntil = isInst ? 0 : (Date.now() + 5 * 24 * 60 * 60 * 1000);
    const next = {
      releaseId: rel,
      installed: Boolean(isInst || (sameRel && prev.installed)),
      snoozeUntil: isInst ? 0 : Math.max(sameRel ? (Number(prev.snoozeUntil) || 0) : 0, snoozeUntil),
    };
    LS.set(updStateKey(), next);
    if (S.appUpdate && S.appUpdate.available) {
      S.appUpdate.installed = next.installed;
      S.appUpdate.snoozeUntil = next.snoozeUntil;
      S.appUpdate.snoozed = !next.installed && next.snoozeUntil > Date.now();
      S.appUpdate.dismissed = true;
    }
    if (S.tab === 'home') renderHome();
    if (S.tab === 'me') renderMe();
    fetch('/api/app/update/dismiss', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: isInst ? 'installed' : (action === 'download' ? 'download' : 'later'),
        versionCode: Number(code) || 1,
        releaseId: rel,
      }),
    }).catch(() => {});
  }
  function appUpdateSheet(info, manual) {
    const mandatory = !!(info && info.available && info.mandatory);
    let html = '<h3>' + (info && info.available ? 'New update available' : 'App update') + '</h3>';
    if (!info || !info.available) {
      html += '<div class="tt">You are up to date. No new APK update has been published yet.</div><div class="acts"><button class="btn pri" data-x="upok">OK</button></div>';
      sheet(html, { upok: () => closeTop() }); return;
    }
    const code = Number(info.versionCode) || 1;
    const rel = updReleaseKey(info);
    const meta = [];
    if (info.version) meta.push('Version ' + info.version);
    if (info.versionCode) meta.push('Build ' + info.versionCode);
    if (info.size) meta.push(fmtMB(info.size));
    if (info.uploadedAt) meta.push(new Date(info.uploadedAt).toLocaleDateString());
    html += '<div class="up-meta"><b>' + esc(BOOT.app) + ' ' + esc(info.version || '') + '</b>' +
      (mandatory ? ' <span class="up-badge">Required</span>' : ' <span class="up-badge">New</span>') +
      '<small>' + esc(meta.join(' · ')) + '</small>' +
      (info.fileName ? '<small>' + esc(info.fileName) + '</small>' : '') + '</div>';
    if (info.notes) html += '<div class="up-notes">' + esc(info.notes) + '</div>';
    html += '<div class="acts" style="flex-wrap:wrap"><button class="btn pri" data-x="updl">Click to download APK</button>' +
      '<button class="btn" data-x="upinst">I already installed</button>' +
      (mandatory ? '' : '<button class="btn" data-x="uplater">Later</button>') + '</div>';
    const closeUp = () => { if (w && w._forceClose) w._forceClose(); else closeTop(); };
    const w = sheet(html, {
      updl: () => {
        const a = document.createElement('a'); a.href = info.downloadUrl || '/api/app/update/download'; a.download = info.fileName || 'update.apk';
        document.body.appendChild(a); a.click(); a.remove();
        dismissUpdate('download', code, rel);
        toast('Downloading APK update…');
        closeUp();
      },
      upinst: () => { dismissUpdate('installed', code, rel); toast('Hidden until a new update is uploaded'); closeUp(); },
      uplater: () => { dismissUpdate('later', code, rel); toast('Reminder paused for 5 days (or until next upload)'); closeUp(); },
      upok: () => closeTop(),
    }, { locked: mandatory && !manual });
  }
  async function checkAppUpdate(manual) {
    try {
      const j = await api('/api/app/update');
      S.appUpdate = j && j.available ? j : { available: false };
      if (S.tab === 'home') renderHome();
      if (S.tab === 'me') renderMe();
    } catch (e) { if (manual) { toast(e.message || 'Could not check for updates'); return; } }
    const info = S.appUpdate;
    if (manual) { appUpdateSheet(info, true); return; }
    if (!info || !info.available || isUpdateDismissed(info)) return;
    appUpdateSheet(info, false);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(S.awayT); S.awayT = null;
      if (typeof AF === 'object' && AF) {
        const curFocus = AF.getState();
        if (curFocus && curFocus.owner !== 'main-player') {
          AF.handleVisibilityChange(true);
        }
      }
      if (S.cur && !document.pictureInPictureElement && !ytPipWin && !isChatOrModalOpen()) {
        const nativeApp = isNativeApp();
        if (nativeApp) {
          // Keep existing app behavior untouched, but only when active video is actually open & playing (never in Messenger/paused).
          if (S.ps.away === 'audio' && !isMediaPaused()) awayAudio(true);
          else if (S.ps.away === 'pause' && !isMediaPaused()) syncPause();
          else if (S.ps.away === 'popup' && S.mode === 'video' && (FP || S.inVPop) && !isMediaPaused()) {
            setOsPipMode(true);
            if (S.useYt) syncYtBox();
            if (!S.useYt && A.readyState >= 1 && !A.paused) { try { tryNativePip().catch(() => {}); } catch (e) {} }
          } else if (!isMediaPaused()) {
            awayAudio(true);
          }
        } else {
          // Browser (desktop & mobile): keep music playing smoothly in background when switching to other apps.
          if (S.ps.away === 'pause' && !isMediaPaused()) syncPause();
          else if (!isMediaPaused()) {
            if (!S.useYt && S.mode === 'video' && S.ps.away === 'popup' && A.readyState >= 1 && !A.paused) {
              try { tryNativePip().catch(() => { awayAudio(true); }); } catch (e) { awayAudio(true); }
            } else {
              awayAudio(true);
            }
          }
        }
      }
      releaseWL();
    } else {
      clearTimeout(S.awayT); S.awayT = null;
      if (!isOsPipWindow()) { setOsPipMode(false); if (S.useYt) syncYtBox(); }
      if (S.awayAudio) {
        const wasBgYt = !!S.awayPrevUseYt;
        const wasInVPop = !!S.awayPrevInVPop;
        S._bgAutoResumeFor = ''; S._ytHandedOffPause = false;
        const hasAuSrc = !!(wasBgYt && AU && AU.getAttribute('src'));
        const usedAuFallback = !!(hasAuSrc && !AU.paused && !AU._pendingHandoff);
        const bgTime = usedAuFallback && !isNaN(AU.currentTime) && AU.currentTime > 0 ? AU.currentTime : (Number(S.awayAt) || 0);
        const bgWasPlaying = usedAuFallback || !isMediaPaused();
        S.awayAudio = false;
        S.awayPrevUseYt = false;
        S.awayPrevInVPop = false;
        if (S.cur) {
          const at = bgTime > 0 ? bgTime : ytCurTime();
          if (hasAuSrc && AU) {
            AU._pendingHandoff = false; AU._swapping = true; try { AU.pause(); AU.removeAttribute('src'); AU.load(); } catch (e) {} AU._swapping = false;
          }
          S.mode = S.awayOrigMode || 'video';
          S.awayOrigMode = '';
          if (S.mode === 'video' && wasInVPop && !FP) S.inVPop = true;

          silenceCompetingMedia(!!S.useYt);
          if (S.useYt) {
            if (FP) {
              attachVideo();
              FP.el.classList.remove('amode'); FP.el.classList.add('vmode');
            }
            ytApplyAudio();
            syncYtBox();
            if (usedAuFallback && YT_CTL.ready && YT_CTL.player) {
              try { if (at > 0 && Math.abs((YT_CTL.player.getCurrentTime() || 0) - at) > 1.5) { ytArmBezelGuard(1600); YT_CTL.player.seekTo(at, true); } } catch (e) {}
              if (bgWasPlaying || S.wantPlay) { try { YT_CTL.player.playVideo(); } catch (e) {} }
            } else if (S.wantPlay && YT_CTL.ready && YT_CTL.player && YT_CTL.state !== 1 && YT_CTL.state !== 3) {
              try { YT_CTL.player.playVideo(); } catch (e) {}
            } else if (!S.wantPlay && YT_CTL.ready && YT_CTL.player && (YT_CTL.state === 1 || YT_CTL.state === 3)) {
              try { YT_CTL.player.pauseVideo(); } catch (e) {}
            }
            setTimeout(syncYtBox, 120);
          } else if (FP && A.getAttribute('src') && !S.audioOnlyStream) {
            attachVideo(); FP.el.classList.remove('amode'); FP.el.classList.add('vmode');
            applyAudioRouting();
            if (S.wantPlay && A.paused) {
              if (S.dual && AU.getAttribute('src')) checkBothReady(startToken);
              else handlePlayPromise(A.play(), startToken);
            }
          } else if (FP) {
            start(S.cur, at);
          }
          syncMode(); updFull(); updPlayState(); updProgress();
        }
      }
      else if (S.mode === 'video' && !isMediaPaused()) acquireWL();
    }
  });
  window.addEventListener('pagehide', () => {
    if (isNativeApp() && !isChatOrModalOpen() && S.mode === 'video' && S.cur && S.ps.away === 'popup' && (FP || S.inVPop) && !isMediaPaused()) {
      setOsPipMode(true);
      if (S.useYt) syncYtBox();
    }
  });
  window.addEventListener('pageshow', () => { if (!isOsPipWindow()) { setOsPipMode(false); if (S.useYt) syncYtBox(); } });
  window.addEventListener('resize', () => {
    if (isOsPipWindow()) { setOsPipMode(true); if (S.useYt) syncYtBox(); }
    else if (!document.hidden) { setOsPipMode(false); if (S.useYt) syncYtBox(); }
  });
  try {
    const pipMq = window.matchMedia && window.matchMedia('(display-mode: picture-in-picture)');
    if (pipMq && pipMq.addEventListener) pipMq.addEventListener('change', (ev) => { setOsPipMode(!!ev.matches || isOsPipWindow()); if (S.useYt) syncYtBox(); });
  } catch (e) {}
  A.addEventListener('enterpictureinpicture', () => { if (S.inVPop) { const vp = $('#vpop'); if (vp) vp.classList.remove('on'); } });
  A.addEventListener('leavepictureinpicture', () => { setOsPipMode(false); if (S.inVPop) { const vp = $('#vpop'); if (vp) vp.classList.add('on'); } });
  A.addEventListener('webkitpresentationmodechanged', () => { if (A.webkitPresentationMode !== 'picture-in-picture') setOsPipMode(false); });
  function updFull() {
    if (!FP || !S.cur) return;
    const w = FP.el, t = S.cur, vid = S.mode === 'video';
    const img = w.querySelector('.vi'); if (img.dataset.id !== t.id) { img.dataset.id = t.id; img.src = thumb(t.id); w.querySelector('.amb').style.backgroundImage = 'url("' + thumb(t.id) + '")'; }
    w.querySelector('#wTitle').textContent = t.title;
    w.querySelector('#wCh').textContent = t.channel || 'YouTube';
    const av = w.querySelector('#wAv'); if (av.dataset.n !== t.channel) { av.dataset.n = t.channel; av.innerHTML = chAv(t.channel, 36); }
    const f = isFav(t.id);
    const like = w.querySelector('#pLike'); like.innerHTML = ic(f ? 'heart' : 'heartO', 20) + (f ? 'Liked' : 'Like'); like.classList.toggle('on', f);
    const hr = w.querySelector('#hrt'); hr.innerHTML = ic(f ? 'heart' : 'heartO', 26); hr.classList.toggle('on', f);
    w.querySelector('#pShuf').classList.toggle('on', S.shuffle);
    w.querySelector('#aShuf').classList.toggle('on', S.shuffle);
    const ar = w.querySelector('#aRep'); ar.classList.toggle('on', S.repeat > 0); ar.innerHTML = ic('repeat', 24) + (S.repeat === 2 ? '<b class="rb">1</b>' : '');
    w.querySelectorAll('.mb').forEach((b) => b.classList.toggle('on', b.dataset.m === S.mode));
    w.classList.toggle('vmode', vid); w.classList.toggle('amode', !vid);
    const actlEl = w.querySelector('.actl'); if (actlEl) actlEl.style.display = vid ? 'none' : '';
    const sp = fmtSp(S.ps.speed);
    $$('#spChip,.spchip-cur').forEach((c) => { c.textContent = sp; });
    const pSpd = w.querySelector('#pSpd'); if (pSpd) pSpd.textContent = S.ps.speed === 1 ? 'Speed' : sp;
    const qb = actualQBadge();
    $$('#qChip,.qchip').forEach((c) => { c.textContent = qb; });
    const pq = w.querySelector('#pQTxt'); if (pq) pq.textContent = 'Quality ' + qb;
    const lp = w.querySelector('#pLoop'); lp.classList.toggle('on', S.repeat > 0); lp.querySelector('span').textContent = ['Loop', 'Loop all', 'Loop one'][S.repeat];
    const ab = w.querySelector('#pAB'), s = S.ab; ab.classList.toggle('on', s.a != null);
    ab.querySelector('span').textContent = s.a == null ? 'A-B loop' : s.b == null ? 'A ' + fmt(s.a) + ' · set B' : fmt(s.a) + ' – ' + fmt(s.b);
    const sig = S.qi + '|' + S.queue.map((x) => x.id).join(',');
    if (FP.sig !== sig) { FP.sig = sig; w.querySelector('#wList').innerHTML = S.queue.map((x, i) => rowHtml(x, 'queue', i)).join('') || '<div class="empty">Queue is empty</div>'; }
  }
  function offlineSheet(t) {
    if (!t || !t.id) return;
    const h = '<h3>Save offline</h3><div class="tt">' + esc(t.title) + '</div>' +
      '<div class="dl-lbl">Play inside app without internet</div>' +
      '<div class="grid2">' +
      '<button data-x="offgo" data-k="video" data-h="360">Video 360p<small>Smaller size</small></button>' +
      '<button data-x="offgo" data-k="video" data-h="720">Video 720p<small>HD quality</small></button>' +
      '<button data-x="offgo" data-k="audio">Audio only<small>Fastest &amp; lightest</small></button>' +
      '</div>';
    sheet(h, {
      offgo: (b) => {
        closeTop();
        offlineSave(t, false, { kind: b.dataset.k, height: Number(b.dataset.h) || 720, force: true });
      },
    });
  }
  function downloadSheet(t) {
    if (!t || !t.id) return;
    const h = '<h3>Download &amp; Offline</h3><div class="tt">' + esc(t.title) + '</div>' +
      '<div class="dl-lbl">Download Video (MP4 · yt-dlp)</div>' +
      '<div class="grid2">' +
      [360, 480, 720, 1080].map((q) => '<button data-x="dlgo" data-f="mp4" data-h="' + q + '">MP4 ' + q + 'p<small>' + (q >= 720 ? 'HD video' : 'Data saver') + '</small></button>').join('') +
      '</div>' +
      '<div class="dl-lbl">Download Audio (yt-dlp)</div>' +
      '<div class="grid2"><button data-x="dlgo" data-f="m4a">M4A<small>Original quality, fastest</small></button>' +
      BOOT.bitrates.map((k) => '<button data-x="dlgo" data-f="mp3" data-k="' + k + '">MP3 ' + k + 'k<small>Works everywhere</small></button>').join('') +
      '</div>' +
      '<div class="dl-lbl">Save Offline (In-app)</div>' +
      '<div class="grid2">' +
      '<button data-x="offgo" data-k="video" data-h="360">Offline 360p<small>Video without internet</small></button>' +
      '<button data-x="offgo" data-k="video" data-h="720">Offline 720p<small>HD video offline</small></button>' +
      '<button data-x="offgo" data-k="audio">Offline Audio<small>Lightest storage</small></button>' +
      '</div>';
    sheet(h, {
      dlgo: (b) => {
        const fmt = b.dataset.f;
        const a = document.createElement('a');
        a.href = '/api/download/' + encodeURIComponent(t.id) + '?format=' + encodeURIComponent(fmt) +
          (b.dataset.h ? '&h=' + encodeURIComponent(b.dataset.h) : '') +
          (b.dataset.k ? '&kbps=' + encodeURIComponent(b.dataset.k) : '') +
          '&title=' + enc(t.title || t.id);
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
        closeTop();
        toast(fmt === 'mp4' ? ('Video download started (' + (b.dataset.h || '720') + 'p MP4). Merging may take a moment.') : 'Download started. Large files can take a minute.');
      },
      offgo: (b) => {
        closeTop();
        offlineSave(t, false, { kind: b.dataset.k, height: Number(b.dataset.h) || 720, force: true });
      },
    });
  }
  function moreSheet(list, i) {
    const t = getList(list)[i]; if (!t) return;
    const fav = isFav(t.id);
    const rmLabel = list === 'hist' ? 'Remove from history' : list === 'pl' ? 'Remove from playlist' : list === 'queue' ? 'Remove from queue' : '';
    const h = '<h3>' + esc(t.title) + '</h3><div class="tt">' + esc(t.channel || '') + '</div>' +
      '<button class="opt" data-x="mplay">' + ic('play') + 'Play audio</button><button class="opt" data-x="mvid">' + ic('play') + 'Play video</button><button class="opt" data-x="mnext">' + ic('next') + 'Play next in queue</button><button class="opt" data-x="mq">' + ic('queue') + 'Add to queue</button><button class="opt" data-x="mpl">' + ic('plist') + 'Add to playlist</button>' +
      '<button class="opt" data-x="mfav">' + ic(fav ? 'heart' : 'heartO') + (fav ? 'Remove from liked songs' : 'Save to liked songs') + '</button><button class="opt" data-x="moff">' + ic('dl') + 'Save for offline playback</button><button class="opt" data-x="mdl">' + ic('dl') + 'Download</button><button class="opt" data-x="msh">' + ic('share') + 'Share</button>' +
      (rmLabel ? '<button class="opt dng" data-x="mrm">' + ic('trash') + rmLabel + '</button>' : '');
    sheet(h, {
      mplay: () => { closeTop(); playAs('audio', getList(list), i); },
      mvid: () => { closeTop(); playAs('video', getList(list), i); },
      mnext: () => { closeTop(); if (!S.queue.length) { play([t], 0); return; } S.queue.splice(S.qi + 1, 0, slim(t)); if (FP) FP.sig = ''; updFull(); toast('Will play next'); },
      mq: () => { closeTop(); if (!S.queue.length) { play([t], 0); return; } S.queue.push(slim(t)); if (FP) FP.sig = ''; updFull(); toast('Added to queue'); },
      mpl: () => { closeTop(); setTimeout(() => addToPlSheet(t), 280); },
      mfav: () => { closeTop(); toggleFav(t); },
      moff: () => { closeTop(); setTimeout(() => offlineSheet(t), 220); },
      mdl: () => { closeTop(); setTimeout(() => downloadSheet(t), 260); },
      msh: () => { closeTop(); shareTrack(t); },
      mrm: () => {
        closeTop();
        if (list === 'hist') { S.hist.splice(i, 1); LS.set('at_hist', S.hist); }
        else if (list === 'pl') { const p = curPl(); if (p) { p.items.splice(i, 1); savePls(); } }
        else if (list === 'queue') { if (i === S.qi) { toast("Can't remove the song that is playing"); return; } S.queue.splice(i, 1); if (i < S.qi) S.qi--; if (FP) FP.sig = ''; updFull(); }
        if (S.tab === 'lib') renderLib();
      },
    });
  }
  function plNameSheet(title, val, cb) {
    sheet('<h3>' + title + '</h3><input class="f" id="plname" maxlength="40" placeholder="Playlist name" value="' + esc(val || '') + '"><div class="acts"><button class="btn pri" data-x="plok">Save</button></div>', {
      plok: () => { const v = ($('#plname').value || '').trim(); if (!v) { toast('Enter a name'); return; } closeTop(); cb(v); },
    });
    setTimeout(() => { const i = $('#plname'); if (i) { i.focus(); i.select(); } }, 280);
  }
  function addToPlSheet(t) {
    const row = (p) => { const has = p.items.some((x) => x.id === t.id); return '<button class="opt" data-x="pladd" data-id="' + p.id + '">' + ic(has ? 'check' : 'plus') + '<span class="grow" style="text-align:left">' + esc(p.name) + '</span><small style="color:var(--mu)">' + p.items.length + '</small></button>'; };
    sheet('<h3>Add to playlist</h3><div class="tt">' + esc(t.title) + '</div><button class="opt" data-x="plnew2">' + ic('plus') + 'New playlist</button>' + S.pls.map(row).join(''), {
      pladd: (b) => { const p = S.pls.find((x) => x.id === b.dataset.id); if (!p) return; const i = p.items.findIndex((x) => x.id === t.id); if (i >= 0) { p.items.splice(i, 1); toast('Removed from ' + p.name); } else { p.items.unshift(slim(t)); toast('Added to ' + p.name); } savePls(); closeTop(); if (S.tab === 'lib') renderLib(); },
      plnew2: () => { closeTop(); setTimeout(() => plNameSheet('New playlist', '', (n) => { S.pls.unshift({ id: Date.now().toString(36), name: n, items: [slim(t)] }); savePls(); toast('Added to ' + n); if (S.tab === 'lib') renderLib(); }), 280); },
    });
  }
  function shareTrack(t) {
    const url = 'https://youtu.be/' + t.id;
    if (navigator.share) { navigator.share({ title: t.title, url }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied'), () => toast(url));
  }
  function sleepSheet() {
    const o = [[5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], ['end', 'End of this song'], [0, 'Turn off']];
    sheet('<h3>Sleep timer</h3>' + o.map((x) => '<button class="opt" data-x="sl" data-m="' + x[0] + '">' + ic(x[0] === 0 ? 'close' : 'clock') + x[1] + '</button>').join(''), { sl: (b) => { closeTop(); const m = b.dataset.m; setSleep(m === 'end' ? 'end' : Number(m)); } });
  }
  function legalSheet(kind) {
    const docs = BOOT && BOOT.legal;
    const appName = (BOOT && BOOT.app) || 'SocialTube';
    const renderBody = (k) => {
      const isPriv = k === 'privacy';
      const list = (docs && (isPriv ? docs.privacy : docs.terms)) || [];
      const title = isPriv ? 'Privacy Policy' : 'Terms of Service';
      const updated = (docs && docs.updated) || 'December 2026';
      const tabs = '<div style="display:flex;gap:8px;padding:0 18px 12px">' +
        '<button type="button" class="btn' + (!isPriv ? ' pri' : '') + '" data-x="ltab" data-k="terms" style="flex:1;padding:9px 10px;font-size:13px">Terms of Service</button>' +
        '<button type="button" class="btn' + (isPriv ? ' pri' : '') + '" data-x="ltab" data-k="privacy" style="flex:1;padding:9px 10px;font-size:13px">Privacy Policy</button>' +
        '</div>';
      const body = list.map((s) => '<div style="margin:0 0 14px"><h4 style="margin:0 0 4px;font-size:14px;font-weight:700;color:var(--tx)">' + esc(s.h) + '</h4><p style="margin:0;font-size:13px;line-height:1.58;color:var(--mu)">' + esc(s.p) + '</p></div>').join('');
      return '<h3 style="margin-bottom:2px">' + esc(title) + '</h3>' +
        '<p style="margin:0 18px 12px;font-size:12px;color:var(--mu)">' + esc(appName) + ' · Last updated ' + esc(updated) + '</p>' +
        tabs +
        '<div style="padding:2px 18px 6px">' + body + '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px 4px;border-top:1px solid var(--ln);margin-top:8px">' +
        '<a href="' + (isPriv ? '/privacy' : '/terms') + '" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;font-weight:600;color:var(--a);text-decoration:none">Open full page</a>' +
        '<button type="button" class="btn" data-stclose="1" style="padding:8px 16px;font-size:13px">Close</button>' +
        '</div>';
    };
    const w = sheet(renderBody(kind === 'privacy' ? 'privacy' : 'terms'), {
      ltab: (b) => {
        const sh = w.querySelector('.sh');
        if (!sh) return;
        sh.innerHTML = '<i class="grab"></i>' + renderBody(b.dataset.k === 'privacy' ? 'privacy' : 'terms');
        sh.scrollTop = 0;
      },
    });
  }
  function pwSheet() {
    sheet('<h3>Change password</h3><input class="f" id="pw1" type="password" placeholder="Current password" autocomplete="current-password"><input class="f" id="pw2" type="password" placeholder="New password (min 4)" autocomplete="new-password"><div class="acts"><button class="btn pri" data-x="pwgo">Update password</button></div>', {
      pwgo: async () => { try { await api('/api/auth/change-password', { oldPassword: $('#pw1').value, newPassword: $('#pw2').value }); closeTop(); toast('Password updated'); } catch (e) { toast(e.message); } },
    });
  }

  let OV = null, CH = null, GV = null, MV = null;
  function openMilitia(o) {
    if (MV) return; o = o || {}; const q = ['embed=1'];
    if (o.game) q.push('game=' + enc(o.game)); if (o.to) q.push('to=' + enc(o.to)); if (o.map != null) q.push('map=' + enc(o.map)); if (o.kills != null) q.push('kills=' + enc(o.kills));
    const el = document.createElement('div'); el.id = 'mov';
    const fr = document.createElement('iframe'); fr.setAttribute('title', 'Sky Militia'); fr.setAttribute('allow', 'autoplay; fullscreen'); fr.src = '/militia?' + q.join('&');
    el.appendChild(fr); document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
    const rec = pushLayer(() => {
      MV = null;
      el.classList.remove('on');
      try { const fr0 = el.querySelector('iframe'); if (fr0) fr0.src = 'about:blank'; } catch (e) {}
      setTimeout(() => el.remove(), 280);
      updPop();
    });
    MV = { rec, el }; updPop();
  }
  window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.militia === 'close' && MV) dropLayer(MV.rec); });
  function openGame(o) {
    if (GV) return; o = o || {}; const q = ['embed=1'];
    if (o.game) q.push('game=' + enc(o.game)); if (o.to) q.push('to=' + enc(o.to)); if (o.bet) q.push('bet=' + enc(o.bet));
    const el = document.createElement('div'); el.id = 'gov';
    const f = document.createElement('iframe'); f.setAttribute('title', 'Ludo'); f.setAttribute('allow', 'autoplay'); f.src = (o.game || o.to ? '/ludo?' : '/games?') + q.join('&');
    el.appendChild(f); document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
    const rec = pushLayer(() => {
      GV = null;
      el.classList.remove('on');
      try { const fr0 = el.querySelector('iframe'); if (fr0) fr0.src = 'about:blank'; } catch (e) {}
      setTimeout(() => el.remove(), 280);
      updPop();
    });
    GV = { rec, el }; updPop();
  }
  window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.ludo === 'close' && GV) dropLayer(GV.rec); });
  function openSocialLinkInApp(rawUrl, item) {
    const parsed = parseExternalVideoLink(rawUrl);
    if (!parsed) return false;
    if (OV && OV.rec) dropLayer(OV.rec);
    if (parsed.platform === 'youtube') {
      if (parsed.kind === 'short' && parsed.id) {
        const shItem = {
          id: parsed.id,
          platform: 'youtube',
          kind: 'short',
          isLive: Boolean(item && item.isLive),
          verified: true,
          url: 'https://www.youtube.com/shorts/' + parsed.id,
          canonicalUrl: 'https://www.youtube.com/shorts/' + parsed.id,
          title: (item && item.title) || ('YouTube Short (' + parsed.id + ')'),
          caption: (item && (item.caption || item.title)) || '',
          channel: (item && (item.channel || item.author)) || 'YouTube Shorts',
          author: (item && item.author) || 'YouTubeShorts',
          thumb: (item && item.thumb) || ('https://i.ytimg.com/vi/' + parsed.id + '/hqdefault.jpg'),
          duration: Number(item && item.duration) || 0,
          views: Number(item && item.views) || 0,
          likes: Number(item && item.likes) || 0,
        };
        setTab('shorts');
        shOpenItemsInFeed([shItem], 0, 'Shared Short');
        return true;
      }
      if ((parsed.kind === 'video' || parsed.kind === 'live') && parsed.id) {
        const track = { id: parsed.id, title: (item && item.title) || ('YouTube Video (' + parsed.id + ')'), channel: (item && item.author) || 'YouTube', duration: 0 };
        setTab('home');
        S.mode = 'video';
        play([track], 0);
        search(parsed.id, false);
        return true;
      }
      if (parsed.kind === 'search' && parsed.query) { search(parsed.query, false); return true; }
      search(parsed.id || parsed.url, false);
      return true;
    }
    if (parsed.platform === 'facebook' || parsed.platform === 'instagram') {
      setTab('shorts');
      SH.searchOpen = false;
      SH.query = String(parsed.canonicalUrl || parsed.url);
      shSyncHeader();
      shLoadFeed(true);
      return true;
    }
    return false;
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.atSocialMedia === 'open' && e.data.url) {
      openSocialLinkInApp(String(e.data.url), e.data.item);
      return;
    }
    if (e.data.atShorts !== 'open' || !e.data.url) return;
    openSocialLinkInApp(String(e.data.url), e.data.item);
  });
  function isSugHdrEl(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|NAV|FOOTER|SCRIPT|STYLE|IMG|SVG)$/.test(tag)) return false;
    if (el.closest && el.closest('nav,footer,[role="tablist"]')) return false;
    if (el.children && el.children.length > 2) return false;
    const raw = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length > 32) return false;
    return /^suggested(?:\s+(?:people|friends|users|for\s+you))?(?:\s*[:\-·(]?\s*\d+\s*\)?)?$/i.test(raw);
  }
  function isOtherSecHdrEl(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (/^(NAV|FOOTER|INPUT|FORM)$/.test(tag)) return true;
    if (el.getAttribute && el.getAttribute('role') === 'tablist') return true;
    if (/^H[1-6]$/.test(tag)) return true;
    if (el.getAttribute && el.getAttribute('role') === 'heading') return true;
    const cls = String(el.className || '');
    const raw = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length > 36) return false;
    if (/\b(sec|sect|lbl|hdr|head|title|grp|group-h)\b/i.test(cls) && (!el.children || el.children.length <= 2)) return true;
    return /^(?:friends|online|active(?:\s+now)?|all\s+(?:people|users|friends)|contacts|requests?|pending|sent|groups?|blocked|mutual|chats?|search\s+results?)(?:\s*[:\-·(]?\s*\d+\s*\)?)?$/i.test(raw);
  }
  function markHidden(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.getAttribute('data-at-sug-hidden') !== '1') node.setAttribute('data-at-sug-hidden', '1');
  }
  function applyChatSug() {
    if (!CH || !CH.f) return;
    let doc; try { doc = CH.f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.documentElement) return;
    const prevBusy = !!doc.__atObsBusy;
    doc.__atObsBusy = true;
    try {
      let st = doc.getElementById('at-nosug-style');
      if (S.chatSug) {
        doc.documentElement.removeAttribute('data-hide-suggested');
        if (st) st.remove();
        doc.querySelectorAll('[data-at-sug-hidden="1"]').forEach((n) => n.removeAttribute('data-at-sug-hidden'));
        return;
      }
      if (doc.documentElement.getAttribute('data-hide-suggested') !== '1') {
        doc.documentElement.setAttribute('data-hide-suggested', '1');
      }
      if (!st) {
        st = doc.createElement('style');
        st.id = 'at-nosug-style';
        st.textContent = CHAT_NOSUG_CSS;
        (doc.head || doc.documentElement).appendChild(st);
      }
      const nodes = doc.querySelectorAll('h1,h2,h3,h4,h5,h6,div,span,p,label,header,legend');
      for (let i = 0; i < nodes.length; i++) {
        const hdr = nodes[i];
        if (hdr.closest && hdr.closest('.cmsgs')) continue;
        if (!isSugHdrEl(hdr)) continue;
        const par = hdr.parentElement;
        const pTag = par ? String(par.tagName || '').toUpperCase() : '';
        let wrappedOnly = false;
        if (par && !/^(BODY|HTML|MAIN)$/.test(pTag) && par.firstElementChild === hdr) {
          const pMeta = String(par.className || '') + ' ' + String(par.id || '');
          const isPageWrap = /\b(page|tab|view|panel|scroll|list[-_]?wrap|content|app|root|people|friends|contacts)\b/i.test(pMeta);
          const isSugWrap = pTag === 'SECTION' || /\b(suggested|sug[-_]?(?:sec|list|wrap|box))\b/i.test(pMeta);
          const hasNavOrInput = par.querySelector && par.querySelector('nav,footer,[role="tablist"],input[type="search"]');
          if (!isPageWrap && isSugWrap && !hasNavOrInput) {
            let hasOther = false;
            for (let s = hdr.nextElementSibling; s; s = s.nextElementSibling) {
              if (isOtherSecHdrEl(s)) { hasOther = true; break; }
            }
            if (!hasOther) wrappedOnly = true;
          }
        }
        if (wrappedOnly) {
          markHidden(par);
        } else {
          markHidden(hdr);
          for (let s = hdr.nextElementSibling; s; s = s.nextElementSibling) {
            if (isOtherSecHdrEl(s) || isSugHdrEl(s)) break;
            markHidden(s);
          }
        }
      }
    } catch (e) {} finally {
      doc.__atObsBusy = prevBusy;
    }
  }
  function paintChat() {
    if (!CH) return;
    try { const d = CH.f.contentDocument; if (!d || !d.documentElement) return; if (S.ct === 'classic' || !CT[S.ct]) d.documentElement.removeAttribute('data-ct'); else d.documentElement.dataset.ct = S.ct; } catch (e) {}
    applyChatSug();
  }
  function setChatTheme(id) { if (!CT[id]) return; S.ct = id; LS.set('mx_ct', id); paintChat(); applyPrefs(); if (S.tab === 'me') renderMe(); toast(CT[id].n + ' theme'); }
  const CHAT_PROF_BACK_CSS = '#at-prof-back{position:fixed!important;top:10px!important;left:10px!important;z-index:2147483640!important;display:inline-flex!important;align-items:center!important;gap:6px!important;height:36px!important;padding:0 14px 0 11px!important;border-radius:999px!important;border:1px solid rgba(148,163,184,.38)!important;background:rgba(15,23,42,.86)!important;color:#fff!important;font:600 13px/1 system-ui,-apple-system,sans-serif!important;box-shadow:0 6px 20px rgba(0,0,0,.35)!important;backdrop-filter:blur(10px)!important;-webkit-backdrop-filter:blur(10px)!important;cursor:pointer!important;-webkit-tap-highlight-color:transparent!important}#at-prof-back:active{transform:scale(.95)!important}';
  function isChatElVisible(el, win) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isConnected === false) return false;
    if (el.hasAttribute && el.hasAttribute('hidden')) return false;
    if (el.getAttribute && (el.getAttribute('aria-hidden') === 'true' || el.getAttribute('data-at-prof-closed') === '1')) return false;
    const cls = String(el.className || '');
    if (/\b(hide|hidden|off|closed)\b/i.test(cls) && !/\b(on|open|show|active)\b/i.test(cls)) return false;
    try {
      const cs = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
      if (cs) {
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      } else if (el.style) {
        if (el.style.display === 'none' || el.style.visibility === 'hidden' || el.style.opacity === '0') return false;
      }
    } catch (e) {
      if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    }
    if (typeof el.getBoundingClientRect === 'function') {
      try {
        const r = el.getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0) && (r.width < 32 || r.height < 32)) return false;
      } catch (e) {}
    }
    return true;
  }
  function isChatProfileRoute(win) {
    if (!win || !win.location) return false;
    const p = String(win.location.pathname || '');
    const s = String(win.location.search || '');
    if (p && !/^\/messenger\/?$/i.test(p) && /\/(profile|user|u|info|member|about)(\/|$)/i.test(p)) return true;
    if (/[?&](profile|view|page)=(profile|info|user)/i.test(s)) return true;
    return false;
  }
  function isChatProfileEl(el, win) {
    if (!el || el.nodeType !== 1 || el.id === 'at-prof-back') return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (/^(HTML|BODY|MAIN|NAV|FOOTER|HEADER|SCRIPT|STYLE|INPUT|TEXTAREA|SELECT|BUTTON|A|IMG|SVG)$/.test(tag)) return false;
    if (!isChatElVisible(el, win)) return false;
    const pageAttr = String((el.getAttribute && (el.getAttribute('data-page') || el.getAttribute('data-view') || el.getAttribute('data-screen') || el.getAttribute('data-modal'))) || '');
    const meta = (String(el.id || '') + ' ' + String(el.className || '') + ' ' + pageAttr).trim();
    if (/\b(chats?|inbox|people|friends|contacts|requests?|menu|settings|composer|emoji|search[-_]?page)\b/i.test(pageAttr)) return false;
    // Never classify an active chat thread, message composer, or main tab page as a profile overlay.
    if (el.querySelector && el.querySelector('.cmsgs,textarea,[contenteditable="true"],nav,[role="tablist"]')) return false;
    const isExplicitProf = /\b(profile|user[-_]?profile|prof[-_]?(?:page|view|modal|ov|overlay|sheet|panel|drawer)|chat[-_]?info|peer[-_]?info|user[-_]?info|member[-_]?info|contact[-_]?info)\b/i.test(meta);
    if (!isExplicitProf && /\b(cmsgs?|msg[-_]?list|messages|thread|composer|inbox)\b/i.test(meta)) return false;
    if (isExplicitProf) {
      if (/\b(page|view|panel|modal|sheet|drawer|ov|overlay|info|profile|dialog)\b/i.test(meta) || (el.getAttribute && el.getAttribute('role') === 'dialog') || /\b(on|open|show|active)\b/i.test(meta)) {
        return true;
      }
    }
    const isDialog = (el.getAttribute && (el.getAttribute('role') === 'dialog' || el.getAttribute('aria-modal') === 'true')) || /\b(modal|sheet|drawer|ov|overlay)\b/i.test(meta);
    if (isDialog) {
      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length >= 12 && txt.length <= 2400) {
        const cues = txt.match(/\b(profile|block|unblock|unfriend|add friend|remove friend|message|mute|report|bio|username|joined|mutual|voice call|video call|chat info|view media|shared media)\b/gi) || [];
        const uniq = new Set(cues.map((c) => c.toLowerCase()));
        if (uniq.size >= 2 || (uniq.has('profile') && /@[a-zA-Z0-9_.-]{2,}/.test(txt))) return true;
      }
    }
    return false;
  }
  function findOpenChatProfile(doc, win) {
    if (!doc || !doc.querySelectorAll) return null;
    const sels = [
      '.page.profile.on', '.page.prof.on', '.page.info.on',
      '[data-page="profile"]', '[data-view="profile"]', '[data-screen="profile"]',
      '#profile', '#profPage', '#userProfile', '#chatInfo', '#peerInfo', '#userInfo',
      '.profile-page', '.profile-modal', '.prof-ov', '.chat-info', '.user-info',
      '[role="dialog"]', '[aria-modal="true"]', '.modal.on', '.sheet.on', '.drawer.on', '.ov.on',
      '.modal.open', '.sheet.open', '.drawer.open', '.ov.open',
      '.modal.show', '.sheet.show', '.drawer.show', '.ov.show',
      '.page.on',
    ];
    let nodes = [];
    try { nodes = doc.querySelectorAll(sels.join(',')); } catch (e) { nodes = doc.querySelectorAll('div,section,aside'); }
    let best = null;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (!isChatProfileEl(n, win)) continue;
      if (!best) { best = n; continue; }
      const bIsDlg = best.getAttribute && best.getAttribute('role') === 'dialog';
      const nIsDlg = n.getAttribute && n.getAttribute('role') === 'dialog';
      if (nIsDlg && !bIsDlg) best = n;
    }
    return best;
  }
  function rememberChatBeforeProfile(doc, win, profEl) {
    if (!doc || !doc.querySelectorAll) return;
    try {
      const pages = doc.querySelectorAll('.page.on,.page.active,[data-page].on,.chat.on');
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        if (p === profEl || isChatProfileEl(p, win)) continue;
        if (isChatElVisible(p, win)) {
          doc.__atLastChatPage = p;
          return;
        }
      }
      if (!doc.__atLastChatPage) {
        const fallbackChat = doc.querySelector('.page.chat') || doc.querySelector('[data-page="chat"]') || doc.querySelector('.page.chats');
        if (fallbackChat && fallbackChat !== profEl) doc.__atLastChatPage = fallbackChat;
      }
    } catch (e) {}
  }
  function isBackCtrlEl(el) {
    if (!el || el.nodeType !== 1 || el.id === 'at-prof-back') return false;
    const tag = String(el.tagName || '').toUpperCase();
    const cls = String(el.className || '');
    const meta = (cls + ' ' + String((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('data-action') || el.getAttribute('data-act') || '')) || '')).toLowerCase();
    const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    if (el.hasAttribute && (el.hasAttribute('data-back') || el.hasAttribute('data-close') || el.hasAttribute('data-dismiss'))) return true;
    if (/\b(back|bk|close|cls|dismiss|go-back|btn-back|nav-back|hdr-back)\b/.test(meta)) return true;
    if (/^(BUTTON|A)$/.test(tag) || (el.getAttribute && el.getAttribute('role') === 'button')) {
      if (/^(←|‹|‹\s*back|←\s*back|back|close|×|✕|✖|<)$/i.test(txt)) return true;
    }
    return false;
  }
  function hasVisibleChatProfBack(profEl, win) {
    if (!profEl || profEl.__atBackBroken || !profEl.querySelectorAll) return false;
    const ctrls = profEl.querySelectorAll('button,a,[role="button"],.back,.bk,.close,.cls,[data-back],[data-close],[aria-label*="back" i],[aria-label*="close" i]');
    for (let i = 0; i < ctrls.length; i++) {
      const c = ctrls[i];
      if (!isBackCtrlEl(c)) continue;
      if (isChatElVisible(c, win)) {
        if (typeof c.getBoundingClientRect === 'function') {
          try {
            const r = c.getBoundingClientRect();
            if (r && r.width >= 16 && r.height >= 16 && r.bottom > 0 && r.right > 0 && (!win.innerHeight || r.top < win.innerHeight)) return true;
          } catch (e) { return true; }
        } else {
          return true;
        }
      }
    }
    return false;
  }
  function removeChatProfBackBtn(doc) {
    if (!doc) return;
    const prevBusy = !!doc.__atObsBusy;
    doc.__atObsBusy = true;
    try {
      const b = doc.getElementById('at-prof-back');
      if (b) b.remove();
    } catch (e) {} finally {
      doc.__atObsBusy = prevBusy;
    }
  }
  function isNativeSocialChat(doc) {
    if (!doc) return false;
    try {
      if (doc.querySelector && doc.querySelector('#home.page #tabc')) return true;
      if (doc.documentElement && doc.documentElement.classList && doc.documentElement.classList.contains('in-iframe')) return true;
      if (doc.querySelector && doc.querySelector('.page.prof .bar [data-x="back"]')) return true;
    } catch (e) {}
    return false;
  }
  function closeChatProfileOverlay(fromPopstate) {
    if (!CH || !CH.f) return false;
    let doc, win; try { doc = CH.f.contentDocument; win = CH.f.contentWindow; } catch (e) { return false; }
    if (!doc || !win || doc.__atClosingProf || isNativeSocialChat(doc)) return false;
    doc.__atClosingProf = true;
    const prevBusy = !!doc.__atObsBusy;
    doc.__atObsBusy = true;
    try {
      if (isChatProfileRoute(win)) {
        removeChatProfBackBtn(doc);
        const targetUrl = '/messenger' + (CH.u ? '?u=' + enc(CH.u) : '');
        try {
          const before = String(win.location.href || '');
          if (!fromPopstate && win.history && win.history.length > 1) {
            if (typeof chatHistBackAt !== 'undefined') chatHistBackAt = Date.now() + 350;
            win.history.back();
            setTimeout(() => {
              try {
                if (String(win.location.href || '') === before) {
                  if (typeof chatHistBackAt !== 'undefined') chatHistBackAt = 0;
                  if (typeof win.location.replace === 'function') win.location.replace(targetUrl);
                  else win.location.href = targetUrl;
                }
              } catch (er) {}
            }, 220);
          } else if (typeof win.location.replace === 'function') {
            win.location.replace(targetUrl);
          } else {
            win.location.href = targetUrl;
          }
        } catch (e) {
          try { win.location.href = targetUrl; } catch (er) {}
        }
        return true;
      }
      const prof = findOpenChatProfile(doc, win);
      if (!prof) {
        removeChatProfBackBtn(doc);
        return false;
      }
      try {
        if (typeof win.KeyboardEvent === 'function' && typeof doc.dispatchEvent === 'function') {
          doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
        }
      } catch (e) {}
      if (isChatProfileEl(prof, win)) {
        try {
          if (prof.classList) prof.classList.remove('on', 'open', 'show', 'active');
          if (isChatElVisible(prof, win)) {
            if (prof.getAttribute('data-at-prof-prev-disp') === null) {
              prof.setAttribute('data-at-prof-prev-disp', (prof.style && prof.style.display) || '');
            }
            prof.setAttribute('data-at-prof-closed', '1');
            prof.setAttribute('aria-hidden', 'true');
            if (prof.style) prof.style.display = 'none';
            doc.__atHasClosedProf = true;
          }
        } catch (e) {}
      }
      try {
        const prev = doc.__atLastChatPage;
        if (prev && prev !== prof && prev.isConnected !== false) {
          const hasVisiblePage = Array.prototype.some.call(doc.querySelectorAll('.page.on,.page.active'), (p) => p !== prof && isChatElVisible(p, win));
          if (!hasVisiblePage) {
            if (prev.classList) { prev.classList.add('on'); prev.classList.remove('hide', 'hidden', 'off'); }
            if (prev.style && prev.style.display === 'none') prev.style.display = '';
            prev.removeAttribute('aria-hidden');
          }
        }
      } catch (e) {}
      try { if (typeof doc.dispatchEvent === 'function' && typeof win.CustomEvent === 'function') doc.dispatchEvent(new win.CustomEvent('at-prof-closed')); } catch (e) {}
      removeChatProfBackBtn(doc);
      return true;
    } finally {
      doc.__atObsBusy = prevBusy;
      doc.__atClosingProf = false;
    }
  }
  function ensureChatProfileBackBtn(doc, win) {
    if (!doc || !win || !doc.body || doc.__atClosingProf) return;
    if (isNativeSocialChat(doc)) { removeChatProfBackBtn(doc); return; }
    const prevBusy = !!doc.__atObsBusy;
    doc.__atObsBusy = true;
    try {
      const onRoute = isChatProfileRoute(win);
      const prof = onRoute ? null : findOpenChatProfile(doc, win);
      if (!onRoute && !prof) {
        removeChatProfBackBtn(doc);
        return;
      }
      if (prof) rememberChatBeforeProfile(doc, win, prof);
      if (prof && hasVisibleChatProfBack(prof, win)) {
        removeChatProfBackBtn(doc);
        return;
      }
      if (doc.getElementById('at-prof-back')) return;
      const btn = doc.createElement('button');
      btn.id = 'at-prof-back';
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Back to chat');
      btn.innerHTML = '&#8592; Back';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeChatProfileOverlay(false);
      });
      doc.body.appendChild(btn);
    } finally {
      doc.__atObsBusy = prevBusy;
    }
  }
  function clearStaleChatProfFlags(doc) {
    if (!doc || !doc.__atHasClosedProf) return;
    const prevBusy = !!doc.__atObsBusy;
    doc.__atObsBusy = true;
    try {
      doc.__atHasClosedProf = false;
      doc.querySelectorAll('[data-at-prof-closed="1"]').forEach((n) => {
        const prevD = n.getAttribute('data-at-prof-prev-disp');
        n.removeAttribute('data-at-prof-closed');
        n.removeAttribute('data-at-prof-prev-disp');
        n.removeAttribute('aria-hidden');
        if (n.style) n.style.display = prevD || '';
      });
    } catch (e) {} finally {
      doc.__atObsBusy = prevBusy;
    }
  }
  function isIgnoredChatMutation(mut) {
    if (!mut) return true;
    const tgt = mut.target;
    if (tgt && tgt.nodeType === 1) {
      if (tgt.id === 'at-prof-back' || tgt.id === 'at-nosug-style') return true;
      if (tgt.closest && tgt.closest('#at-prof-back,.cmsgs')) return true;
    }
    const added = mut.addedNodes || [];
    const removed = mut.removedNodes || [];
    if (!added.length && !removed.length) return true;
    let meaningful = false;
    for (let i = 0; i < added.length; i++) {
      const n = added[i];
      if (n && n.nodeType === 1 && n.id !== 'at-prof-back' && n.id !== 'at-nosug-style') { meaningful = true; break; }
    }
    if (!meaningful) {
      for (let i = 0; i < removed.length; i++) {
        const n = removed[i];
        if (n && n.nodeType === 1 && n.id !== 'at-prof-back' && n.id !== 'at-nosug-style') { meaningful = true; break; }
      }
    }
    return !meaningful;
  }
  function hookChat(f) {
    let doc, win; try { doc = f.contentDocument; win = f.contentWindow; } catch (e) { return; }
    if (!doc || !win || !doc.documentElement || doc.__atFx) return; doc.__atFx = true; paintChat();
    try { const st = doc.createElement('style'); st.id = 'at-chat-fx-style'; st.textContent = CHAT_CSS + CHAT_PROF_BACK_CSS; (doc.head || doc.documentElement).appendChild(st); } catch (e) {}
    try {
      doc.addEventListener('click', (e) => {
        if (isNativeSocialChat(doc)) return;
        const t = e.target;
        if (!t || (t.closest && t.closest('#at-prof-back'))) return;
        const prof = findOpenChatProfile(doc, win);
        if (prof) {
          const backHit = t.closest ? t.closest('button,a,[role="button"],.back,.bk,.close,.cls,[data-back],[data-close]') : null;
          if (backHit && isBackCtrlEl(backHit) && prof.contains(backHit)) {
            setTimeout(() => {
              if (!OV || doc.__atClosingProf || isNativeSocialChat(doc)) return;
              if (isChatProfileEl(prof, win)) {
                prof.__atBackBroken = true;
                closeChatProfileOverlay(false);
              } else {
                removeChatProfBackBtn(doc);
              }
            }, 90);
          }
        } else {
          if (doc.__atHasClosedProf) clearStaleChatProfFlags(doc);
          if (!(t.closest && t.closest('textarea,input,[contenteditable="true"]'))) {
            rememberChatBeforeProfile(doc, win, null);
          }
        }
        if (doc.__atClickT) clearTimeout(doc.__atClickT);
        doc.__atClickT = setTimeout(() => {
          doc.__atClickT = null;
          if (OV && !isNativeSocialChat(doc)) ensureChatProfileBackBtn(doc, win);
        }, 120);
      }, true);
      doc.addEventListener('keydown', (e) => {
        if (isNativeSocialChat(doc)) return;
        if (!e || e.key !== 'Escape' || e.isTrusted === false || doc.__atClosingProf) return;
        if (closeChatProfileOverlay(false)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
      if (typeof win.addEventListener === 'function') {
        win.addEventListener('popstate', () => { if (OV && !isNativeSocialChat(doc)) ensureChatProfileBackBtn(doc, win); });
        win.addEventListener('pagehide', () => {
          try { if (doc.__atSugObs) { doc.__atSugObs.disconnect(); doc.__atSugObs = null; } } catch (e) {}
          if (doc.__atSugT) { clearTimeout(doc.__atSugT); doc.__atSugT = null; }
          if (doc.__atClickT) { clearTimeout(doc.__atClickT); doc.__atClickT = null; }
        });
      }
    } catch (e) {}
    try {
      if (typeof win.MutationObserver === 'function' && doc.body && !doc.__atSugObs) {
        doc.__atSugObs = new win.MutationObserver((muts) => {
          if (!OV || doc.__atObsBusy || doc.__atClosingProf || doc.__atSugT) return;
          if (muts && muts.length) {
            let any = false;
            for (let i = 0; i < muts.length; i++) {
              if (!isIgnoredChatMutation(muts[i])) { any = true; break; }
            }
            if (!any) return;
          }
          doc.__atSugT = setTimeout(() => {
            doc.__atSugT = null;
            if (!OV || doc.__atObsBusy || doc.__atClosingProf) return;
            if (!S.chatSug) applyChatSug();
            if (!isNativeSocialChat(doc)) ensureChatProfileBackBtn(doc, win);
          }, 250);
        });
        doc.__atSugObs.observe(doc.body, { childList: true, subtree: true });
      }
    } catch (e) {}
    ensureChatProfileBackBtn(doc, win);
    const bottom = () => {
      try {
        const e = doc.querySelector('.page.chat.on .cmsgs') || doc.querySelector('.page.chat .cmsgs');
        if (e && e.scrollHeight - e.clientHeight - e.scrollTop > 1) e.scrollTop = e.scrollHeight;
      } catch (e) {}
    };
    if (CH) CH.bottom = bottom;
  }
  function fitChat() {
    if (!CH) return;
    CH.el.style.top = '0px';
    CH.el.style.bottom = '0px';
    CH.el.style.height = '100%';
    CH.el.style.transform = 'none';
  }
  function openChat(u) {
    if (OV) return;
    setOsPipMode(false);
    try { if (typeof A === 'object' && A) A.autoPictureInPicture = false; } catch (e) {}
    if (S.inVPop) { if (S.cur) S.popOpen = true; closeVPop(false); }
    if (!CH) {
      const el = document.createElement('div'); el.id = 'cov';
      const f = document.createElement('iframe'); f.setAttribute('allow', 'microphone; clipboard-read; clipboard-write; autoplay; notifications'); f.setAttribute('title', 'Messages'); f.src = '/messenger' + (u ? '?u=' + enc(u) : '');
      el.appendChild(f); document.body.appendChild(el); CH = { el, f, u: u || '', h: 0, t: 0, mode: '', bottom: null };
      f.addEventListener('load', () => {
        try {
          const cw = f.contentWindow;
          const p = cw && cw.location ? String(cw.location.pathname || '') : '';
          if (p === '/' || p === '/index.html') {
            if (OV) dropLayer(OV.rec);
            else if (CH) {
              CH.el.classList.add('off');
              document.documentElement.classList.remove('cov-open');
              document.body.classList.remove('cov-open');
            }
            try { f.src = '/messenger' + (CH && CH.u ? '?u=' + enc(CH.u) : ''); } catch (e) {}
            return;
          }
        } catch (e) {}
        hookChat(f);
      });
    } else {
      CH.u = u || '';
      try { CH.f.contentWindow.postMessage({ type: 'at-open-chat', u: u || '' }, location.origin); } catch (e) {}
    }
    CH.el.classList.remove('off');
    document.documentElement.classList.add('cov-open');
    document.body.classList.add('cov-open');
    const rec = pushLayer(() => {
      OV = null;
      document.documentElement.classList.remove('cov-open');
      document.body.classList.remove('cov-open');
      setOsPipMode(false);
      applyPrefs();
      if (CH) {
        CH.el.classList.add('off');
        CH.mode = '';
        try {
          const d = CH.f.contentDocument;
          if (d) {
            if (d.__atSugT) { clearTimeout(d.__atSugT); d.__atSugT = null; }
            if (d.__atClickT) { clearTimeout(d.__atClickT); d.__atClickT = null; }
            d.__atClosingProf = false;
            d.__atObsBusy = false;
            removeChatProfBackBtn(d);
            if (d.activeElement && d.activeElement.blur) d.activeElement.blur();
          }
          if (CH.f && CH.f.contentWindow) {
            CH.f.contentWindow.postMessage({ atFocus: { type: 'overlay-hidden' } }, location.origin);
          }
        } catch (e) {}
      }
      if (typeof AF === 'object' && AF) {
        const curFocus = AF.getState();
        if (curFocus && curFocus.owner === 'chat-iframe') AF.release('chat-iframe', null, { reason: 'overlay-hidden' });
      }
      updPop(); fitApp();
      if (S.useYt) syncYtBox();
    });
    OV = { rec }; applyPrefs(); updPop(); fitChat();
    if (S.useYt) syncYtBox();
  }
  const pop = $('#pop');
  function updPop() {
    const show = (S.popOpen || !!OV || !!GV) && !!S.cur && !FP && !S.inVPop;
    pop.classList.toggle('on', show);
    if (show) {
      pop.querySelector('img').src = thumb(S.cur.id);
      pop.querySelector('.ttl').textContent = S.cur.title;
    } else {
      pop.querySelector('.ttl').textContent = '';
    }
  }
  (function popInit() {
    const pos = LS.get('at_pop', null);
    const place = (x, y) => { const w = pop.offsetWidth || 240, h = pop.offsetHeight || 46; x = Math.max(6, Math.min(innerWidth - w - 6, x)); y = Math.max(6, Math.min(innerHeight - h - 6, y)); pop.style.left = x + 'px'; pop.style.top = y + 'px'; pop.style.right = 'auto'; pop.style.bottom = 'auto'; };
    if (pos) place(pos[0], pos[1]); else { pop.style.right = '8px'; pop.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + 66px)'; }
    let d = null;
    pop.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const r = pop.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false }; try { pop.setPointerCapture(e.pointerId); } catch (er) {} });
    pop.addEventListener('pointermove', (e) => { if (!d) return; if (Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) > 6) d.moved = true; if (d.moved) place(e.clientX - d.dx, e.clientY - d.dy); });
    const end = () => { if (!d) return; const moved = d.moved; if (moved) { const r = pop.getBoundingClientRect(); LS.set('at_pop', [r.left, r.top]); } d = null; pop._moved = moved; setTimeout(() => { pop._moved = false; }, 50); };
    pop.addEventListener('pointerup', end); pop.addEventListener('pointercancel', end);
  })();
  const ACT = {
    chip: (t) => { const q = t.dataset.q; S.q = ''; if (q === 'All') { S.chip = ''; search(BOOT.homeQuery, true); } else { S.chip = q; search(q, true); } },
    opensearch: () => openSearch(),
    spback: () => { cancelSugReq(); if (SP) dropLayer(SP.rec); },
    spclear: () => { const i = $('#q'), clr = $('#qclr'); cancelSugReq(); if (i) { i.value = ''; i.focus(); } if (clr) clr.hidden = true; if (S.sug) renderSug(S.rs, true); },
    sugpick: (t) => submitSearch(t.dataset.q),
    sugfill: (t, e) => { e.stopPropagation(); const i = $('#q'); if (i) { i.value = t.dataset.q; i.focus(); i.dispatchEvent(new Event('input')); } },
    qback: () => {
      searchSeq++;
      if (searchAC) { try { searchAC.abort(); } catch (e) {} searchAC = null; }
      cancelSugReq();
      try { const vw = $('#views'); if (vw) vw.scrollTop = 0; } catch (e) {}
      S.q = ''; S.chip = ''; S.lastQ = ''; S.err = ''; S.loading = false;
      const cached = LS.get('at_home_cache', []);
      S.results = Array.isArray(cached) ? cached : [];
      S.hasMore = false;
      renderTop(); renderChips(); renderHome();
      if (!S.results.length) search(BOOT.homeQuery, true);
      else refreshHomeSilent();
    },
    gome: () => setTab('me'),
    retry: () => search(S.lastQ || S.q || BOOT.homeQuery, !S.q),
    loadmore: () => { const mq = S.lastQ || S.q || BOOT.homeQuery; S.lim = Math.min(100, S.lim + 25); search(mq, !S.q, true); },
    more: (t, e) => { e.stopPropagation(); moreSheet(t.dataset.l, Number(t.dataset.i)); },
    libtab: (t) => { S.lib = t.dataset.t; S.plOpen = null; if (S.lib === 'off') OFF.loaded = false; renderLib(); },
    playall: () => { const L = S.lib === 'fav' ? S.fav : S.lib === 'hist' ? S.hist : S.queue; if (L.length) play(L, 0); },
    offplay: (t) => { const i = Number(t.dataset.i); if (OFF.items[i]) play(OFF.items, i, true, true); },
    offplayall: () => { if (OFF.items.length) play(OFF.items, 0, true, true); },
    offdel: async (t, e) => {
      e.stopPropagation();
      const id = t.dataset.id; if (!id) return;
      try { await offlineDelete(id); renderLib(); toast('Removed from offline'); } catch (err) { toast('Could not remove offline item'); }
    },
    clearhist: () => { S.hist = []; LS.set('at_hist', []); renderLib(); },
    plnew: () => plNameSheet('New playlist', '', (n) => { S.pls.unshift({ id: Date.now().toString(36), name: n, items: [] }); savePls(); renderLib(); }),
    plopen: (t) => { S.plOpen = t.dataset.id; renderLib(); }, plback: () => { S.plOpen = null; renderLib(); },
    plplay: () => { const p = curPl(); if (p && p.items.length) play(p.items, 0); },
    plshuf: () => { const p = curPl(); if (p && p.items.length) { S.shuffle = true; LS.set('at_shuffle', true); play(p.items, Math.floor(Math.random() * p.items.length)); } },
    plren: () => { const p = curPl(); if (p) plNameSheet('Rename playlist', p.name, (n) => { p.name = n; savePls(); renderLib(); }); },
    pldel: () => { const p = curPl(); if (p && confirm('Delete playlist "' + p.name + '"?')) { S.pls = S.pls.filter((x) => x !== p); S.plOpen = null; savePls(); renderLib(); } },
    toggle: () => { const now = Date.now(); if (S._lastActToggleAt && now - S._lastActToggleAt < 180) return; S._lastActToggleAt = now; toggle(); }, next: () => next(false), prev,
    shuffle: () => { S.shuffle = !S.shuffle; LS.set('at_shuffle', S.shuffle); updFull(); toast(S.shuffle ? 'Shuffle on' : 'Shuffle off'); },
    repeat: () => { S.repeat = (S.repeat + 1) % 3; LS.set('at_repeat', S.repeat); updFull(); toast(['Loop off', 'Loop all', 'Loop one'][S.repeat]); },
    abloop: () => {
      const ab = S.ab, c = A.currentTime || 0;
      if (ab.a == null) { ab.a = c; toast('Point A set at ' + fmt(c) + '. Tap again for point B'); }
      else if (ab.b == null) { if (c <= ab.a + 1) { toast('Pick a point later than A'); return; } ab.b = c; toast('Looping ' + fmt(ab.a) + ' to ' + fmt(c)); }
      else { S.ab = { a: null, b: null }; toast('A-B loop off'); } updFull();
    },
    openfull: () => openFull(), fpclose: () => closeFull(),
    vtap: (t, e) => {
      if (e.target.closest('input,.sw,.yt-endsug') || Date.now() - S.noTap < 350) return;
      if (S.locked) {
        t.classList.toggle('ctl');
        if (YT_CTL.host && t !== YT_CTL.host) YT_CTL.host.classList.toggle('ctl', t.classList.contains('ctl'));
        clearTimeout(hideT);
        if (t.classList.contains('ctl')) hideT = setTimeout(() => { t.classList.remove('ctl'); if (YT_CTL.host) YT_CTL.host.classList.remove('ctl'); }, 2500);
        return;
      }
      if (!t.classList.contains('vm')) { toggle(); return; }
      const r = t.getBoundingClientRect(), x = e.clientX - r.left, now = Date.now(), side = S.ps.dbl ? (x < r.width * 0.4 ? -1 : x > r.width * 0.6 ? 1 : 0) : 0;
      if (side && S.dt && S.dt.side === side && now - S.dt.t < 650) { clearTimeout(S.tapT); S.lastTap = null; dtSeek(t, side); armHide(); return; }
      if (side && S.lastTap && now - S.lastTap.t < 320 && S.lastTap.side === side) { clearTimeout(S.tapT); S.lastTap = null; S.dt = { side, total: 0, t: now, el: null, o: 0, r: 0 }; dtSeek(t, side); armHide(); return; }
      S.lastTap = { t: now, side };
      clearTimeout(S.tapT);
      S.tapT = setTimeout(() => {
        S.lastTap = null;
        t.classList.toggle('ctl');
        if (YT_CTL.host && t !== YT_CTL.host) YT_CTL.host.classList.toggle('ctl', t.classList.contains('ctl'));
        armHide();
      }, side ? 300 : 0);
    },
    lock: () => {
      S.locked = true;
      if (FP) { const vd = FP.el.querySelector('.vd'); if (vd) { vd.classList.add('lk'); vd.classList.remove('ctl'); } }
      if (YT_CTL.host) { YT_CTL.host.classList.add('lk'); YT_CTL.host.classList.remove('ctl'); }
      clearTimeout(hideT);
      toast('Controls locked. Tap the screen, then the lock to unlock');
    },
    unlock: () => {
      S.locked = false;
      if (FP) { const vd = FP.el.querySelector('.vd'); if (vd) { vd.classList.remove('lk'); vd.classList.add('ctl'); } }
      if (YT_CTL.host) { YT_CTL.host.classList.remove('lk'); YT_CTL.host.classList.add('ctl'); }
      armHide(); vib(12);
    },
    tmtoggle: (t, e) => { e.stopPropagation(); setPS('remain', !S.ps.remain); armHide(); },
    speedsheet: () => speedSheet(), qsheet: () => vsetSheet('video'), popup: () => popupPlayer(), vset: () => vsetSheet(), sound: () => vsetSheet('audio'),
    appupdate: () => checkAppUpdate(true),
    ytlogin: async () => {
      if (!BOOT.me || BOOT.me.role !== 'admin') {
        toast('Only admin can connect the YouTube account');
        return;
      }
      try {
        const r = await api('/api/yt/device-code', {});
        if (!r.device_code) {
          toast(r.error || 'Failed to start YouTube login');
          return;
        }
        const rawVerify = String(r.verification_url || r.verification_uri || '').trim();
        let safeVerify = '';
        try {
          const vu = new URL(rawVerify);
          if (vu.protocol === 'https:') safeVerify = vu.toString();
        } catch (e) {}
        const safeCode = esc(r.user_code || '');
        const linkHtml = safeVerify
          ? '<a href="' + esc(safeVerify) + '" target="_blank" rel="noopener noreferrer" style="color:var(--pri);text-decoration:underline">' + esc(safeVerify) + '</a>'
          : '<span>' + esc(rawVerify || 'https://www.google.com/device') + '</span>';
        const html = '<h3>Connect YouTube Account</h3>' +
          '<div class="tt" style="margin-bottom:12px">Google TV Device Login (No terminal required!)</div>' +
          '<ol style="margin-left:20px;margin-bottom:16px;line-height:1.6;font-size:14px">' +
          '<li>Open verification link: ' + linkHtml + '</li>' +
          '<li>Enter code: <b style="font-size:18px;letter-spacing:2px;color:var(--pri);background:var(--sf2);padding:2px 8px;border-radius:6px">' + safeCode + '</b></li>' +
          '</ol>' +
          '<div id="ytPollStatus" style="text-align:center;font-weight:500;color:var(--mu);margin-bottom:16px">Waiting for you to authorize in your browser...</div>' +
          '<div class="acts"><button class="btn pri" data-stclose="1">Close</button></div>';
        const w = sheet(html);
        let polling = true;
        let delay = Math.max(3, Number(r.interval) || 5) * 1000;
        let pollTimer = null;
        const scheduleNext = () => {
          if (!polling || !document.body.contains(w)) return;
          pollTimer = setTimeout(pollOnce, delay);
        };
        const pollOnce = async () => {
          if (!polling || !document.body.contains(w)) {
            polling = false;
            if (pollTimer) clearTimeout(pollTimer);
            return;
          }
          try {
            const pr = await api('/api/yt/device-poll', { device_code: r.device_code });
            if (pr.success) {
              polling = false;
              toast('Successfully logged into YouTube!');
              if (w._forceClose) w._forceClose();
              return;
            }
            if (pr.slow_down) {
              delay = Math.min(30000, delay + 5000);
            } else if (pr.error && !pr.pending) {
              polling = false;
              const stEl = w.querySelector('#ytPollStatus');
              if (stEl) stEl.textContent = 'Error: ' + pr.error;
              return;
            }
          } catch (e) {}
          scheduleNext();
        };
        scheduleNext();
      } catch (e) {
        toast(e.message || 'Failed to start YouTube login');
      }
    },
    fs: async () => {
      const target = (S.useYt && YT_CTL.host && !YT_CTL.host.classList.contains('hide')) ? YT_CTL.host : (FP && FP.el.querySelector('.vd'));
      if (!target) return;
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
          try { screen.orientation.unlock(); } catch (e) {}
          enterFull();
        } else {
          await target.requestFullscreen();
          try { await screen.orientation.lock('landscape'); } catch (e) {}
        }
      } catch (e) {
        toast('Fullscreen is not available');
      }
    },
    fpfav: () => toggleFav(S.cur), fpoff: () => { if (S.cur) offlineSheet(S.cur); }, fpdl: () => { if (S.cur) downloadSheet(S.cur); }, fpshare: () => { if (S.cur) shareTrack(S.cur); },
    fppl: () => { if (S.cur) addToPlSheet(S.cur); }, fpchat: () => { closeFull(); setTimeout(() => openChat(), 240); },
    stop: () => stopAll(), sleep: () => sleepSheet(), pw: () => pwSheet(),
    terms: () => legalSheet('terms'), privacy: () => legalSheet('privacy'),
    chat: () => openChat(), ludo: () => openGame(), militia: () => openMilitia(),
    stcreate: () => openStoryCreator(), stcf: () => openCloseFriends(), starchive: () => openStoryArchive(),
    theme: (t) => { S.pref.theme = t.dataset.v; LS.set('mx_theme', t.dataset.v); applyPrefs(); renderMe(); },
    accent: (t) => { S.accent = t.dataset.c; LS.set('at_accent', S.accent); applyPrefs(); $$('[data-x=accent]').forEach((b) => b.classList.toggle('on', b.dataset.c === S.accent)); },
    logout: async () => { try { await api('/api/auth/logout', {}); } catch (e) {} location.href = '/login'; },
    vpopexpand: () => closeVPop(true),
    vpopaudio: () => {
      if (!S.cur) return;
      closeVPop(false);
      S.mode = 'audio'; LS.set('at_mode', 'audio'); S.popOpen = true;
      silenceCompetingMedia(!!S.useYt);
      if (S.useYt) { ytApplyAudio(); syncYtBox(); }
      else { parkMedia(); applyAudioRouting(); }
      updUI(); syncMode(); toast('Continuing as audio');
    },
    vpopclose: () => { closeVPop(false); stopAll(); },
    popmin: () => { if (!pop._moved) pop.classList.toggle('min'); },
    popexpand: () => {
      if (pop._moved || !S.cur) return;
      if (OV || GV) { pop.classList.toggle('min'); return; }
      const at = ytCurTime();
      S.popOpen = false; S.mode = 'video'; LS.set('at_mode', 'video');
      silenceCompetingMedia(!!S.useYt);
      openFull();
      if (S.useYt) {
        attachVideo();
        ytApplyAudio();
        syncYtBox();
        setTimeout(syncYtBox, 120);
        updUI(); syncMode(); updFull();
      } else if (A.getAttribute('src') && !S.audioOnlyStream) {
        attachVideo();
        applyAudioRouting();
        if (S.wantPlay && A.paused) {
          if (S.dual && AU.getAttribute('src')) checkBothReady(startToken);
          else handlePlayPromise(A.play(), startToken);
        }
        updUI(); syncMode(); updFull();
      } else {
        start(S.cur, at);
      }
    },
    ct: (t) => setChatTheme(t.dataset.k), mode: (t) => setMode(t.dataset.m),
    fyprefresh: () => shLoadFeed(true),
    shautoscroll: () => {
      SH.autoScroll = !SH.autoScroll;
      shSyncHeader();
      toast('Auto Scroll: ' + (SH.autoScroll ? 'ON' : 'OFF'));
    },
    fypmore: () => shLoadFeed(false),
    fypreset: () => { SH.query = ''; SH.sDraft = ''; SH.searchOpen = false; const sin = $('#tts-sin'); if (sin) sin.value = ''; shSyncHeader(); shLoadFeed(true); },
    shcat: (t) => {
      const cat = t.dataset.cat || 'all';
      SH.query = '';
      SH.cat = cat;
      shSyncHeader();
      shLoadFeed(true);
    },
    fypsearchtoggle: () => {
      SH.searchOpen = !SH.searchOpen;
      if (SH.searchOpen) shPauseAll();
      shSyncHeader();
      if (SH.searchOpen) { const sin = $('#tts-sin'); if (sin) { sin.value = SH.sDraft || SH.query || ''; setTimeout(() => sin.focus(), 40); } }
    },
    fypsearchclose: () => { SH.searchOpen = false; shSyncHeader(); },
    fypsearchgo: () => { const sin = $('#tts-sin'); shExecSearch(sin ? sin.value : '', SH.sTab, true); },
    shclr: () => { const sin = $('#tts-sin'); if (sin) { sin.value = ''; sin.focus(); } SH.sDraft = ''; SH.sItems = []; SH.sChannels = []; SH.sErr = ''; shRenderSearchOverlay(); },
    shclearrec: () => { SH.recent = []; LS.set('at_sh_recent', []); shRenderSearchOverlay(); },
    shpick: (t) => { const q = t.dataset.q || ''; const tab = q.toLowerCase() === '#live' ? 'live' : SH.sTab; shExecSearch(q, tab, true); },
    shtab: (t) => { const tab = t.dataset.tab || 'top'; SH.sTab = tab; if (SH.sDraft) shExecSearch(SH.sDraft, tab, true); else shRenderSearchOverlay(); },
    shfilter: () => shFilterSheet(),
    shclearf: (t) => {
      const k = t.dataset.k;
      SH.filters[k] = k === 'sort' ? 'relevance' : 'all';
      if (SH.sDraft) shExecSearch(SH.sDraft, SH.sTab, true); else shRenderSearchOverlay();
    },
    shretry: () => { if (SH.sDraft) shExecSearch(SH.sDraft, SH.sTab, true); },
    shopench: (t, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      const ch = String(t.dataset.u || '').trim();
      if (!ch) return;
      SH.searchOpen = false;
      SH.query = ch;
      shSyncHeader();
      shLoadFeed(true);
    },
    shplay: (t) => {
      const idx = Number(t.dataset.i) || 0;
      shOpenItemsInFeed(SH.sItems, idx, SH.sDraft);
    },
    shshare: (t, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      const it = SH.sItems[Number(t.dataset.i) || 0];
      if (it) shShare(it);
    },
    fyppaste: async () => {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        toast('Clipboard paste is not available here');
        return;
      }
      try {
        const text = String(await navigator.clipboard.readText() || '').trim();
        if (!text) { toast('Clipboard is empty'); return; }
        const routed = routeSocialVideoLink(text);
        if (!routed) { toast('No supported social video link found'); return; }
        openSocialLinkInApp(routed.canonicalUrl || routed.url);
      } catch (e) {
        toast('Allow clipboard access to paste a video link');
      }
    },
    fypmute: () => {
      SH.muted = !SH.muted;
      if (SH.ytPlayer) {
        try { if (SH.muted) SH.ytPlayer.mute(); else SH.ytPlayer.unMute(); } catch (e) {}
      }
      $$('#v-shorts video, #v-shorts audio.fyp-sep-audio').forEach((v) => { v.muted = SH.muted; });
      const b = $('#fyp-mute-btn');
      if (b) b.innerHTML = ic(SH.muted ? 'mute' : 'vol', 18);
      toast(SH.muted ? 'Muted' : 'Sound on');
    },
  };
  function isPlayerOverlayCtlActive(btn) {
    if (!btn || !btn.closest) return true;
    const vctl = btn.closest('.vctl');
    if (vctl) {
      const host = vctl.closest('.yt-host, .vd');
      if (!host) return false;
      if (S.locked || (host.classList && host.classList.contains('lk'))) {
        return !!(btn.dataset && btn.dataset.x === 'unlock' && host.classList && host.classList.contains('ctl'));
      }
      if (typeof isOsPipWindow === 'function' && isOsPipWindow()) return true;
      if (document.documentElement && document.documentElement.classList && document.documentElement.classList.contains('pip-only-video')) return true;
      const cl = host.classList;
      if (!cl) return false;
      if (btn.dataset && btn.dataset.x === 'toggle' && cl.contains('yt-host') && (cl.contains('yt-loading') || cl.contains('yt-paused') || cl.contains('yt-ended') || isMediaPaused())) return true;
      const shown = cl.contains('ctl') || (cl.contains('yt-host') && (cl.contains('yt-paused') || cl.contains('yt-ended')));
      if (!shown) return false;
      try {
        const cs = getComputedStyle(vctl);
        if (cs && (cs.opacity === '0' || cs.display === 'none' || cs.pointerEvents === 'none')) return false;
      } catch (e) {}
      return true;
    }
    const vpCtl = btn.closest('#vpop .vp-ctl');
    if (vpCtl) {
      const vp = vpCtl.closest('#vpop');
      if (!vp) return false;
      if (document.documentElement && document.documentElement.classList && document.documentElement.classList.contains('pip-only-video')) return true;
      if (vp.classList && vp.classList.contains('ctl')) return true;
      try {
        const cs = getComputedStyle(vpCtl);
        if (cs && cs.opacity !== '0' && cs.pointerEvents !== 'none') return true;
      } catch (e) {}
      return false;
    }
    return true;
  }
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && !a.hasAttribute('download') && !a.hasAttribute('data-no-intercept') && !a.closest('.no-intercept') && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)) {
      const href = a.getAttribute('href') || '';
      const routed = routeSocialVideoLink(href);
      if (routed) {
        e.preventDefault();
        e.stopPropagation();
        openSocialLinkInApp(routed.canonicalUrl || routed.url);
      }
    }
  }, true);
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-x]');
    if (t) {
      if (!isPlayerOverlayCtlActive(t)) {
        const host = t.closest('.yt-host, .vd');
        if (host) { ACT.vtap(host, e); return; }
        const vp = t.closest('#vpop');
        if (vp && vp.classList) { vp.classList.add('ctl'); return; }
        return;
      }
      const lay = t.closest('.sw'), fn = (lay && lay._acts && lay._acts[t.dataset.x]) || ACT[t.dataset.x];
      if (fn) fn(t, e);
      return;
    }
    const nav = e.target.closest('.nav');
    if (nav) {
      if (nav.dataset.tab === 'chat') { e.preventDefault(); e.stopImmediatePropagation(); openChat(); return; }
      if (nav.dataset.tab === 'games') { e.preventDefault(); e.stopImmediatePropagation(); openGame(); return; }
      if (nav.dataset.tab === 'home' && S.tab === 'home') { $('#views').scrollTo({ top: 0, behavior: 'smooth' }); return; }
      setTab(nav.dataset.tab); return;
    }
    const row = e.target.closest('.itm[data-l]');
    if (row) play(getList(row.dataset.l), Number(row.dataset.i));
  }, true);
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.set === 'auto') { S.auto = t.checked; LS.set('at_auto', S.auto); $$('[data-set=auto]').forEach((x) => { x.checked = S.auto; }); }
    else if (t.dataset && t.dataset.set === 'full') setFull(t.checked);
    else if (t.dataset && t.dataset.set === 'sug') { S.sug = !!t.checked; LS.set('at_sug_v2', S.sug); $$('[data-set=sug]').forEach((x) => { x.checked = S.sug; }); if (!S.sug) { const box = $('#spl'); if (box) box.innerHTML = ''; } toast(S.sug ? 'Search suggestions on' : 'Search suggestions off'); }
    else if (t.dataset && t.dataset.set === 'chatSug') { S.chatSug = !!t.checked; LS.set('at_chat_sug', S.chatSug); $$('[data-set=chatSug]').forEach((x) => { x.checked = S.chatSug; }); applyChatSug(); toast(S.chatSug ? 'People suggestions on' : 'People suggestions off'); }
    else if (t.dataset && t.dataset.set === 'pushNotif') {
      if (!window.ATPush) { t.checked = false; toast('Push notifications unavailable'); }
      else {
        try {
          if (t.checked) { await window.ATPush.subscribe(); S.pushOn = true; toast('Background push alerts on'); }
          else { await window.ATPush.unsubscribe(); S.pushOn = false; toast('Background push alerts off'); }
        } catch (err) { t.checked = !t.checked; S.pushOn = !!t.checked; toast(err && err.message ? err.message : 'Push setup failed'); }
      }
    }
    else if (t.dataset && t.dataset.pst) setPS(t.dataset.pst, t.checked);
    else if (t.hasAttribute && t.hasAttribute('data-font')) { S.pref.font = t.value; LS.set('mx_font', t.value); applyPrefs(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.spd !== undefined) { setPS('speed', t.value); const v = $('#spdv'); if (v) v.textContent = fmtSp(S.ps.speed); $$('.sw .pc').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === S.ps.speed)); }
    else if (t.dataset && t.dataset.pss) { setPS(t.dataset.pss, t.value); $$('[data-sv="' + t.dataset.pss + '"]').forEach((x) => { x.textContent = t.value + (t.dataset.u || ''); }); }
  });
  document.addEventListener('contextmenu', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('input,textarea,[contenteditable="true"],[contenteditable=""]')) return;
    const sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    e.preventDefault();
  });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && BK.length) { const topSw = document.querySelector('.sw:last-of-type'); if (topSw && topSw._locked) return; closeTop(); }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '') || !S.cur || OV) return;
    if (e.code === 'Space' || e.key === 'k') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') skip(S.ps.step); else if (e.key === 'ArrowLeft') skip(-S.ps.step);
    else if (e.key === 'l') skip(10); else if (e.key === 'j') skip(-10);
    else if (e.key === 'n') next(false); else if (e.key === 'p') prev();
    else if (e.key === '>' || e.key === '.') { setPS('speed', Math.min(3, S.ps.speed + 0.25)); toast(fmtSp(S.ps.speed)); }
    else if (e.key === '<' || e.key === ',') { setPS('speed', Math.max(0.25, S.ps.speed - 0.25)); toast(fmtSp(S.ps.speed)); }
    else if (/^[0-9]$/.test(e.key)) { const d = durOf(); if (d) syncSeek(d * Number(e.key) / 10); }
    else if (e.key === 'm') { S.muted = !S.muted; LS.set('at_muted', S.muted); applyAudioRouting(); toast(S.muted ? 'Muted' : 'Unmuted'); }
    else if (e.key === 'f') ACT.fs();
  });
  function enterFull() { const d = document.documentElement; if (!S.full || OV || GV || MV || document.fullscreenElement || !d.requestFullscreen) return; try { const p = d.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  function setFull(on) { S.full = !!on; LS.set('at_full', S.full); if (S.full) enterFull(); else if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} } $$('[data-set=full]').forEach((x) => { x.checked = S.full; }); }
  document.addEventListener('pointerup', enterFull, true);
  const appEl = $('#app');
  function fitApp() {
    if (appEl) {
      appEl.style.top = '0px';
      appEl.style.bottom = '0px';
      appEl.style.height = '100%';
      appEl.style.transform = 'none';
    }
  }
  window.addEventListener('resize', fitApp);
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'at-close-chat' && OV) dropLayer(OV.rec);
    else if (e.data.type === 'at-close-chat' && CH) {
      CH.el.classList.add('off');
      document.documentElement.classList.remove('cov-open');
      document.body.classList.remove('cov-open');
      updPop(); fitApp();
    }
  });
  // ==================== INSTAGRAM-STYLE STORIES CLIENT ====================
  const ST = {
    groups: [],
    loading: false,
    loaded: false,
    cfCount: 0,
    viewerEl: null,
    creatorEl: null,
    audio: typeof Audio !== 'undefined' ? new Audio() : null,
    preloadAudio: typeof Audio !== 'undefined' ? new Audio() : null,
    raf: 0,
    auTrackId: '',
    auStart: 0,
    auEnd: 15,
    auVol: 0.78,
    auMuted: false,
    auLoop: true,
    auPaused: false,
    auState: 'idle',
    auToken: 0,
    auFallback: false,
    auBound: false,
    auSeekDone: false,
    auRecoveries: 0,
    auStallT: null,
    auWaitUntil: 0,
    auWarmSet: new Set(),
    auPreloadId: '',
    auOnStatus: null,
  };

  const ST_FILTERS = [
    { id: 'normal', n: 'Normal', css: '' },
    { id: 'clarendon', n: 'Clarendon', css: 'contrast(1.2) saturate(1.32)' },
    { id: 'juno', n: 'Juno', css: 'contrast(1.12) saturate(1.38) sepia(.08)' },
    { id: 'lark', n: 'Lark', css: 'brightness(1.08) contrast(.96) saturate(1.16)' },
    { id: 'ludwig', n: 'Ludwig', css: 'brightness(1.05) contrast(1.08) saturate(.92)' },
    { id: 'gingham', n: 'Gingham', css: 'brightness(1.06) hue-rotate(-10deg) sepia(.12)' },
    { id: 'valencia', n: 'Valencia', css: 'contrast(1.06) brightness(1.08) sepia(.18)' },
    { id: 'lofi', n: 'Lo-Fi', css: 'contrast(1.35) saturate(1.15)' },
    { id: 'moon', n: 'Moon', css: 'grayscale(1) contrast(1.12) brightness(1.08)' },
    { id: 'vintage', n: 'Vintage', css: 'sepia(.45) contrast(1.08) brightness(.95)' },
    { id: 'sunset', n: 'Sunset', css: 'saturate(1.4) hue-rotate(-16deg) brightness(1.04)' },
    { id: 'slate', n: 'Slate', css: 'saturate(.6) contrast(1.18) brightness(.96)' },
  ];

  const ST_GRADS = [
    'linear-gradient(135deg,#ff3d6e 0%,#7c3aed 55%,#2563eb 100%)',
    'linear-gradient(135deg,#0f172a 0%,#312e81 50%,#db2777 100%)',
    'linear-gradient(135deg,#f59e0b 0%,#ef4444 52%,#8b5cf6 100%)',
    'linear-gradient(135deg,#10b981 0%,#06b6d4 52%,#3b82f6 100%)',
    'linear-gradient(135deg,#ec4899 0%,#f43f5e 52%,#fb923c 100%)',
    'linear-gradient(135deg,#111827 0%,#1f2937 50%,#059669 100%)',
  ];

  const ST_COLORS = ['#ffffff', '#111827', '#ff3d6e', '#fbbf24', '#22c55e', '#38bdf8', '#a855f7', '#fb7185'];
  const ST_QUICK = ['❤️', '🔥', '😂', '😍', '😮', '👏'];
  const ST_MOODS = ['Trending', 'Bangla song', 'Lofi', 'Romantic', 'Sad song', 'Nasheed'];
  const ST_FRAMES = [
    { id: 'none', n: 'None' },
    { id: 'polaroid', n: 'Polaroid' },
    { id: 'neon', n: 'Neon' },
    { id: 'cinema', n: 'Cinema' },
    { id: 'gold', n: 'Gold' },
    { id: 'rounded', n: 'Card' },
  ];
  const ST_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const ST_EMOJI_STAMPS = ['🔥', '❤️', '😂', '😍', '✨', '🎉', '💯', '🎵', '😭', '🙏', '👑', '😎', '🥳', '🌟', '🦋', '☕'];

  function stVideoDefaults(vs) {
    const o = (vs && typeof vs === 'object') ? vs : {};
    const spd = Number(o.speed);
    const ts = Math.max(0, Math.min(120, Number(o.trimStart) || 0));
    const te = Math.max(0, Math.min(120, Number(o.trimEnd) || 0));
    return {
      muteOriginal: Boolean(o.muteOriginal),
      originalVolume: Number.isFinite(Number(o.originalVolume)) ? Math.max(0, Math.min(1, Number(o.originalVolume))) : 1,
      speed: ST_SPEEDS.includes(spd) ? spd : 1,
      mirror: Boolean(o.mirror),
      fit: o.fit === 'contain' ? 'contain' : 'cover',
      trimStart: ts,
      trimEnd: te > ts ? te : 0,
    };
  }
  function stFrameCls(frameStyle) {
    return ST_FRAMES.some((f) => f.id === frameStyle && f.id !== 'none') ? (' fr-' + frameStyle) : '';
  }
  function stMediaCls(vs) {
    const v = stVideoDefaults(vs);
    return (v.fit === 'contain' ? ' fit-contain' : '') + (v.mirror ? ' mirrored' : '');
  }

  function stAudioStreamUrl(id, useFallback) {
    const eid = encodeURIComponent(String(id || ''));
    return useFallback
      ? ('/api/download/' + eid + '?format=m4a&inline=1')
      : ('/api/stream/' + eid);
  }

  function stParseDurSec(d) {
    if (typeof d === 'number' && Number.isFinite(d)) return Math.max(0, Math.round(d));
    const parts = String(d || '').trim().split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  function stFmtDur(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function stFilterCss(filterId, intensity, adj) {
    const f = ST_FILTERS.find((x) => x.id === filterId) || ST_FILTERS[0];
    const k = Math.max(0, Math.min(1, (Number(intensity ?? 100)) / 100));
    const a = adj || {};
    const parts = [];
    if (f.css && k > 0.01) parts.push(f.css);
    const br = 1 + (Number(a.brightness) || 0) / 100;
    const ct = 1 + (Number(a.contrast) || 0) / 100;
    const sa = 1 + (Number(a.saturation) || 0) / 100;
    if (Math.abs(br - 1) > 0.01) parts.push('brightness(' + br.toFixed(2) + ')');
    if (Math.abs(ct - 1) > 0.01) parts.push('contrast(' + ct.toFixed(2) + ')');
    if (Math.abs(sa - 1) > 0.01) parts.push('saturate(' + sa.toFixed(2) + ')');
    if ((Number(a.blur) || 0) > 0.1) parts.push('blur(' + Number(a.blur).toFixed(1) + 'px)');
    return parts.join(' ') || 'none';
  }

  function stAgo(ts) {
    const d = Math.max(1, Math.floor((Date.now() - (Number(ts) || Date.now())) / 1000));
    if (d < 60) return d + 's';
    if (d < 3600) return Math.floor(d / 60) + 'm';
    return Math.floor(d / 3600) + 'h';
  }

  function stAvatarInner(u) {
    if (u && u.avatar) return '<img src="' + esc(u.avatar) + '" alt="">';
    const nm = (u && (u.displayName || u.username)) || '?';
    return esc(Array.from(nm)[0] ? Array.from(nm)[0].toUpperCase() : '?');
  }

  function stAvatarBg(u) {
    const hu = hue((u && u.username) || 'user');
    return 'background:linear-gradient(135deg,hsl(' + hu + ',72%,52%),hsl(' + ((hu + 48) % 360) + ',72%,40%))';
  }

  // ---- Audio-Only Engine for Stories (no YouTube video overlay) ----
  function stAudioClearStall() {
    if (ST.auStallT) {
      if (typeof clearTimeout === 'function') clearTimeout(ST.auStallT);
      ST.auStallT = null;
    }
  }

  function stAudioPausePreload() {
    if (!ST.preloadAudio) return;
    try {
      ST.preloadAudio.pause();
      ST.preloadAudio.removeAttribute('src');
    } catch (e) {}
    ST.auPreloadId = '';
  }

  function stAudioEmit(state) {
    ST.auState = state;
    if (typeof ST.auOnStatus === 'function') {
      try { ST.auOnStatus(state); } catch (e) {}
    }
  }

  function stAudioSyncVol() {
    if (!ST.audio) return;
    try {
      const vol = Math.max(0, Math.min(1, Number(ST.auVol ?? 0.78)));
      ST.audio.volume = vol;
      ST.audio.muted = !!ST.auMuted || vol <= 0;
    } catch (e) {}
  }

  function stAudioSeekStart() {
    if (!ST.audio) return;
    try {
      const dur = Number(ST.audio.duration);
      const ready = Number(ST.audio.readyState || 0);
      const start = Math.max(0, Number(ST.auStart) || 0);
      if (Number.isFinite(dur) && dur > 1) {
        const safeStart = start >= dur - 0.5 ? 0 : start;
        ST.auStart = safeStart;
        if (Math.abs((ST.audio.currentTime || 0) - safeStart) > 0.35) {
          ST.audio.currentTime = safeStart;
        }
        ST.auSeekDone = true;
      } else if (ready >= 1 && start > 0 && Math.abs((ST.audio.currentTime || 0) - start) > 0.35) {
        ST.audio.currentTime = start;
        ST.auSeekDone = true;
      }
    } catch (e) {}
  }

  function stAudioArmStall(token) {
    stAudioClearStall();
    if (typeof setTimeout !== 'function' || !ST.audio || ST.auPaused || !ST.auTrackId) return;
    ST.auStallT = setTimeout(() => {
      ST.auStallT = null;
      if (!ST.audio || ST.auToken !== token || ST.auPaused || !ST.auTrackId) return;
      if (Number(ST.audio.readyState || 0) >= 3 && !ST.audio.paused) return;
      if (!ST.auFallback) {
        ST.auFallback = true;
        ST.auSeekDone = false;
        try {
          ST.audio.src = stAudioStreamUrl(ST.auTrackId, true);
          ST.audio.load();
        } catch (e) {
          stAudioEmit('error');
          return;
        }
        stAudioTryPlay(token);
      } else if ((ST.auRecoveries || 0) < 1) {
        ST.auRecoveries = (ST.auRecoveries || 0) + 1;
        try {
          if (Number(ST.audio.readyState || 0) < 1) ST.audio.load();
          stAudioSeekStart();
        } catch (e) {}
        stAudioTryPlay(token);
      }
    }, 2800);
  }

  function stAudioTryPlay(token) {
    if (!ST.audio || ST.auToken !== token || ST.auPaused || !ST.auTrackId) return;
    try {
      const pr = ST.audio.play();
      if (pr && typeof pr.then === 'function') {
        pr.then(() => {
          if (ST.auToken === token && !ST.auPaused) {
            stAudioClearStall();
            if (!ST.auSeekDone && Number(ST.auStart || 0) > 0) stAudioSeekStart();
            stAudioEmit('playing');
          }
        }).catch((err) => {
          if (ST.auToken !== token || ST.auPaused) return;
          const nm = String((err && err.name) || '');
          if (nm === 'NotAllowedError') {
            stAudioClearStall();
            stAudioEmit('blocked');
          } else if (nm !== 'AbortError') {
            stAudioClearStall();
            stAudioEmit('error');
          }
        });
      }
    } catch (e) {
      if (ST.auToken === token && !ST.auPaused) {
        stAudioClearStall();
        stAudioEmit('error');
      }
    }
  }

  function stAudioBindOnce() {
    if (ST.auBound || !ST.audio) return;
    ST.auBound = true;
    try {
      ST.audio.preload = 'auto';
      ST.audio.playsInline = true;
    } catch (e) {}
    ST.audio.addEventListener('loadedmetadata', () => {
      if (!ST.auTrackId) return;
      stAudioSeekStart();
      if (!ST.auPaused) stAudioTryPlay(ST.auToken);
    });
    ST.audio.addEventListener('canplay', () => {
      if (!ST.auTrackId) return;
      stAudioClearStall();
      if (!ST.auSeekDone && Number(ST.auStart || 0) > 0) stAudioSeekStart();
      if (!ST.auPaused && ST.audio.paused) stAudioTryPlay(ST.auToken);
    });
    ST.audio.addEventListener('seeked', () => {
      if (!ST.auTrackId) return;
      ST.auSeekDone = true;
      stAudioClearStall();
      if (!ST.auPaused && ST.audio.paused) stAudioTryPlay(ST.auToken);
    });
    ST.audio.addEventListener('waiting', () => {
      if (!ST.auTrackId || ST.auPaused) return;
      stAudioEmit('buffering');
      stAudioArmStall(ST.auToken);
    });
    ST.audio.addEventListener('stalled', () => {
      if (!ST.auTrackId || ST.auPaused) return;
      stAudioEmit('buffering');
      stAudioArmStall(ST.auToken);
    });
    ST.audio.addEventListener('playing', () => {
      if (!ST.auTrackId) return;
      stAudioClearStall();
      ST.auRecoveries = 0;
      if (!ST.auSeekDone && Number(ST.auStart || 0) > 0) stAudioSeekStart();
      stAudioEmit('playing');
    });
    ST.audio.addEventListener('pause', () => {
      stAudioClearStall();
      if (!ST.auTrackId) return;
      if (ST.auPaused) stAudioEmit('paused');
    });
    ST.audio.addEventListener('timeupdate', () => {
      if (!ST.auTrackId || ST.auPaused) return;
      const t = Number(ST.audio.currentTime) || 0;
      if (ST.auEnd > ST.auStart + 0.5 && t >= ST.auEnd - 0.12) {
        if (ST.auLoop) {
          try { ST.audio.currentTime = ST.auStart; } catch (e) {}
        } else {
          ST.auPaused = true;
          try { ST.audio.pause(); } catch (e) {}
          stAudioEmit('paused');
        }
      }
    });
    ST.audio.addEventListener('ended', () => {
      if (!ST.auTrackId || ST.auPaused) return;
      if (ST.auLoop) {
        try { ST.audio.currentTime = ST.auStart; } catch (e) {}
        stAudioTryPlay(ST.auToken);
      } else {
        ST.auPaused = true;
        stAudioEmit('paused');
      }
    });
    ST.audio.addEventListener('error', () => {
      stAudioClearStall();
      if (!ST.auTrackId) return;
      if (!ST.auFallback) {
        ST.auFallback = true;
        ST.auSeekDone = false;
        const tok = ST.auToken;
        try {
          ST.audio.src = stAudioStreamUrl(ST.auTrackId, true);
          ST.audio.load();
        } catch (e) {
          stAudioEmit('error');
          return;
        }
        if (!ST.auPaused) {
          stAudioEmit('buffering');
          stAudioArmStall(tok);
          stAudioTryPlay(tok);
        }
      } else {
        stAudioEmit('error');
        if (typeof AF === 'object' && AF && ST.auOnFailRelease) AF.fail(ST.auOwner || 'story-viewer', null, { clearMeta: false });
      }
    });
  }

  function stAudioSetPaused(paused) {
    ST.auPaused = !!paused;
    stAudioClearStall();
    if (!ST.audio || !ST.auTrackId) return;
    if (ST.auPaused) {
      try { ST.audio.pause(); } catch (e) {}
      stAudioEmit('paused');
    } else {
      stAudioSyncVol();
      stAudioTryPlay(ST.auToken);
    }
  }

  function stAudioStopOnly() {
    ST.auToken++;
    stAudioClearStall();
    ST.auOnStatus = null;
    ST.auTrackId = '';
    ST.auState = 'idle';
    ST.auPaused = false;
    ST.auFallback = false;
    ST.auSeekDone = false;
    ST.auRecoveries = 0;
    try { ST.audio.pause(); } catch (e) {}
    try { ST.audio.removeAttribute('src'); } catch (e) {}
  }

  function stAudioPlay(music, opts) {
    opts = opts || {};
    stAudioBindOnce();
    if (!music || !music.trackId || music.muted) {
      stAudioStopOnly();
      return;
    }
    const vid = String(music.trackId);
    const startSec = Math.max(0, Number(music.startSec) || 0);
    const durSec = Math.max(5, Math.min(30, Number(music.durationSec) || 15));
    const endSec = startSec + durSec;
    const sameTrack = ST.auTrackId === vid && !!ST.audio.getAttribute('src');

    ST.auStart = startSec;
    ST.auEnd = endSec;
    ST.auVol = Math.max(0, Math.min(1, Number(music.volume ?? 0.78)));
    ST.auMuted = !!opts.muted;
    ST.auLoop = opts.loop !== false;
    ST.auPaused = !!opts.paused;
    ST.auOnStatus = opts.onStatus || null;
    stAudioSyncVol();

    if (sameTrack) {
      const tok = ST.auToken;
      stAudioClearStall();
      if (opts.seek) {
        ST.auSeekDone = false;
        stAudioSeekStart();
      }
      if (ST.auPaused) {
        try { ST.audio.pause(); } catch (e) {}
        stAudioEmit('paused');
      } else {
        stAudioTryPlay(tok);
      }
      return;
    }

    stAudioPausePreload();
    stAudioClearStall();
    const token = ++ST.auToken;
    ST.auTrackId = vid;
    ST.auFallback = false;
    ST.auSeekDone = false;
    ST.auRecoveries = 0;
    stAudioEmit('loading');
    try {
      ST.audio.src = stAudioStreamUrl(vid, false);
      ST.audio.load();
    } catch (e) {
      stAudioEmit('error');
      return;
    }
    if (!ST.auPaused) {
      stAudioArmStall(token);
      stAudioTryPlay(token);
    }
  }

  function stStopAudio() {
    stAudioStopOnly();
    stAudioPausePreload();
    if (ST.raf) { cancelAnimationFrame(ST.raf); ST.raf = 0; }
  }

  async function stApi(p, body, method) {
    const opt = { method: method || (body ? 'POST' : 'GET'), headers: {} };
    if (body !== undefined && opt.method !== 'GET') {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = JSON.stringify(body);
    }
    const r = await fetch(p, opt);
    if (r.status === 401) { location.href = '/login'; throw new Error('Login required'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  }

  function stWarmStoryTracks(ids) {
    if (!Array.isArray(ids) || !ids.length) return;
    if (!(ST.auWarmSet instanceof Set)) ST.auWarmSet = new Set();
    const todo = [];
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i] || '').trim();
      if (!id || ST.auWarmSet.has(id) || todo.includes(id)) continue;
      ST.auWarmSet.add(id);
      todo.push(id);
      if (todo.length >= 6) break;
    }
    if (!todo.length) return;
    stApi('/api/stories/music/warm', { ids: todo }).catch(() => {
      todo.forEach((id) => ST.auWarmSet.delete(id));
    });
  }

  function stPreloadNextTrack(music) {
    if (!music || !music.trackId || music.muted || !ST.preloadAudio) return;
    const vid = String(music.trackId || '').trim();
    if (!vid || ST.auPreloadId === vid || ST.auTrackId === vid) return;
    ST.auPreloadId = vid;
    stWarmStoryTracks([vid]);
    const pa = ST.preloadAudio;
    const streamU = stAudioStreamUrl(vid, false);
    const dlU = stAudioStreamUrl(vid, true);
    const loadSrc = (u) => {
      if (ST.auPreloadId !== vid || !ST.preloadAudio) return;
      try {
        pa.muted = true;
        pa.volume = 0;
        pa.preload = 'auto';
        pa.src = u;
        pa.load();
      } catch (e) {}
    };
    if (typeof fetch === 'function') {
      fetch(streamU, { method: 'HEAD' }).then((r) => {
        loadSrc(r && r.ok ? streamU : dlU);
      }).catch(() => {
        loadSrc(dlU);
      });
    } else {
      loadSrc(dlU);
    }
  }

  function storiesTrayHtml() {
    const me = S.meP || BOOT.me || { username: 'you' };
    const selfG = ST.groups.find((g) => g.isSelf);
    const others = ST.groups.filter((g) => !g.isSelf);
    let h = '<div class="st-tray">';
    const selfRing = selfG ? (selfG.hasCloseFriends ? 'cf' : 'unseen') : 'self-empty';
    h += '<button class="st-item" data-st="self" aria-label="Your Story">';
    h += '<div class="st-ring ' + selfRing + '"><div class="st-av" style="' + (me.avatar ? '' : stAvatarBg(me)) + '">' + stAvatarInner(me) + '</div><span class="st-plus">+</span></div>';
    h += '<span class="st-lbl">' + (selfG ? 'Your Story' : 'Add Story') + '</span></button>';
    others.forEach((g) => {
      const rCls = g.hasCloseFriends ? 'cf' : (g.hasUnseen ? 'unseen' : 'seen');
      h += '<button class="st-item' + (!g.hasUnseen ? ' seen' : '') + '" data-st="view" data-u="' + esc(g.username) + '">';
      h += '<div class="st-ring ' + rCls + '"><div class="st-av" style="' + (g.avatar ? '' : stAvatarBg(g)) + '">' + stAvatarInner(g) + '</div>' + (g.hasCloseFriends ? '<span class="st-mebadge">★</span>' : '') + '</div>';
      h += '<span class="st-lbl">' + esc(g.displayName || g.username) + '</span></button>';
    });
    h += '</div>';
    return h;
  }

  function stPaintTray() {
    const el = $('#atStoriesTray');
    if (!el) return;
    el.innerHTML = storiesTrayHtml();
    el.querySelectorAll('[data-st]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (btn.dataset.st === 'self') {
          const selfG = ST.groups.find((g) => g.isSelf);
          if (e.target.closest('.st-plus') || !selfG) openStoryCreator();
          else openStoryViewer(ST.groups.indexOf(selfG), 0);
        } else if (btn.dataset.st === 'view') {
          const gi = ST.groups.findIndex((g) => g.username === btn.dataset.u);
          if (gi >= 0) openStoryViewer(gi, 0);
        }
      });
    });
  }

  async function stLoadFeed() {
    if (ST.loading) return;
    ST.loading = true;
    try {
      const j = await stApi('/api/stories/feed');
      ST.groups = Array.isArray(j.groups) ? j.groups : [];
      ST.cfCount = Number(j.closeFriendsCount) || 0;
      ST.loaded = true;
      const warmIds = [];
      for (let i = 0; i < ST.groups.length && warmIds.length < 6; i++) {
        const list = (ST.groups[i] && Array.isArray(ST.groups[i].stories)) ? ST.groups[i].stories : [];
        for (let k = 0; k < list.length && warmIds.length < 6; k++) {
          const m = list[k] && list[k].music;
          if (m && m.trackId && !m.muted) warmIds.push(String(m.trackId));
        }
      }
      if (warmIds.length) stWarmStoryTracks(warmIds);
    } catch (e) { /* keep old tray */ }
    finally { ST.loading = false; stPaintTray(); }
  }

  function stRenderOverlays(story) {
    let h = '';
    if (Array.isArray(story.drawPaths) && story.drawPaths.length) {
      h += '<svg class="st-draw-svg" viewBox="0 0 100 100" preserveAspectRatio="none">';
      story.drawPaths.forEach((p) => {
        if (!p.points || p.points.length < 2) return;
        const d = p.points.map((pt, i) => (i ? 'L' : 'M') + pt[0] + ' ' + pt[1]).join(' ');
        if (p.glow) h += '<path d="' + d + '" fill="none" stroke="' + esc(p.color) + '" stroke-width="' + (Number(p.size) * 0.48) + '" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>';
        h += '<path d="' + d + '" fill="none" stroke="' + esc(p.color) + '" stroke-width="' + (Number(p.size) * 0.22) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      });
      h += '</svg>';
    }
    if (Array.isArray(story.textOverlays)) {
      story.textOverlays.forEach((t) => {
        const ff = t.font === 'serif' ? 'Georgia,serif' : t.font === 'mono' ? 'monospace' : 'inherit';
        const fw = t.font === 'bold' ? '800' : '600';
        h += '<div class="st-tx-ov bg-' + esc(t.bg || 'pill') + '" style="left:' + (t.x || 50) + '%;top:' + (t.y || 34) + '%;color:' + esc(t.color || '#fff') + ';font-size:' + (t.size || 26) + 'px;font-family:' + ff + ';font-weight:' + fw + '">' + esc(t.text) + '</div>';
      });
    }
    return h;
  }

  function stMusicWidgetHtml(m, opts) {
    if (!m || !m.trackId) return '';
    opts = opts || {};
    const st = m.style || 'card';
    const paused = !!opts.paused;
    let h = '<div class="st-music' + (opts.inCreator ? ' in-creator' : '') + '"><div class="st-mcard ' + esc(st) + (paused ? ' paused' : '') + '">';
    h += '<img src="' + esc(thumb(m.trackId)) + '" alt="">';
    if (st === 'compact') {
      h += '<div class="mi"><b>' + esc(m.title) + '</b></div>';
    } else {
      h += '<div class="mi"><b>' + esc(m.title) + '</b><small>' + esc(m.artist || 'Story Music') + '</small></div>';
    }
    h += '<div class="st-eq' + (paused ? ' paused' : '') + '"><i></i><i></i><i></i></div>';
    h += '</div>';
    if (m.lyricsLine) h += '<div class="st-lyric">“' + esc(m.lyricsLine) + '”</div>';
    h += '</div>';
    return h;
  }

  function stStickerHtml(stk, story, viewerMode) {
    const me = (BOOT.me && BOOT.me.username) || '';
    const pos = 'left:' + (stk.x || 50) + '%;top:' + (stk.y || 52) + '%';
    if (stk.kind === 'location') return '<div class="st-stk" style="' + pos + '"><div class="st-chip loc">📍 ' + esc(stk.label) + '</div></div>';
    if (stk.kind === 'mention') return '<div class="st-stk" style="' + pos + '"><div class="st-chip men">@' + esc(stk.label) + '</div></div>';
    if (stk.kind === 'hashtag') return '<div class="st-stk" style="' + pos + '"><div class="st-chip tag">#' + esc(stk.label) + '</div></div>';
    if (stk.kind === 'emoji') return '<div class="st-stk" style="' + pos + '"><div class="st-emoji-stk" style="font-size:' + Math.max(28, Math.min(120, Number(stk.size) || 56)) + 'px">' + esc(stk.emoji || '🔥') + '</div></div>';
    if (stk.kind === 'poll') {
      const votes = stk.votes || {};
      const vals = Object.values(votes);
      const total = vals.length;
      const c0 = vals.filter((v) => v === 0).length;
      const my = Object.prototype.hasOwnProperty.call(votes, me) ? votes[me] : null;
      const showPct = my !== null || (story && story.username === me);
      const p0 = total ? Math.round((c0 / total) * 100) : 0;
      const p1 = total ? 100 - p0 : 0;
      return '<div class="st-stk" style="' + pos + ';width:78%"><div class="st-stk-card"><h5>' + esc(stk.question) + '</h5><div class="st-poll-row">' +
        [0, 1].map((i) => {
          const pct = i === 0 ? p0 : p1;
          return '<button class="st-poll-btn' + (my === i ? ' picked' : '') + '"' + (viewerMode ? ' data-vote="' + esc(stk.id) + '" data-val="' + i + '"' : ' type="button"') + '>' +
            '<i class="bar" style="width:' + (showPct ? pct : 0) + '%"></i><span>' + esc((stk.options && stk.options[i]) || (i ? 'No' : 'Yes')) + '</span>' +
            (showPct ? '<span>' + pct + '%</span>' : '') + '</button>';
        }).join('') + '</div></div></div>';
    }
    if (stk.kind === 'quiz') {
      const votes = stk.votes || {};
      const my = Object.prototype.hasOwnProperty.call(votes, me) ? votes[me] : null;
      const reveal = my !== null || (story && story.username === me);
      return '<div class="st-stk" style="' + pos + ';width:80%"><div class="st-stk-card"><h5>' + esc(stk.question) + '</h5><div class="st-poll-row">' +
        (stk.options || []).map((o, i) => {
          let cls = 'st-poll-btn';
          if (reveal && i === stk.correctIndex) cls += ' right';
          else if (my === i && i !== stk.correctIndex) cls += ' wrong';
          return '<button class="' + cls + '"' + (viewerMode ? ' data-vote="' + esc(stk.id) + '" data-val="' + i + '"' : ' type="button"') + '><span>' + esc(o) + '</span></button>';
        }).join('') + '</div></div></div>';
    }
    if (stk.kind === 'slider') {
      const votes = stk.votes || {};
      const vals = Object.values(votes).map(Number);
      const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
      const my = Object.prototype.hasOwnProperty.call(votes, me) ? votes[me] : 50;
      return '<div class="st-stk" style="' + pos + ';width:78%"><div class="st-stk-card"><h5>' + esc(stk.prompt) + '</h5>' +
        '<div class="st-slider-w"><span>' + esc(stk.emoji || '🔥') + '</span><input type="range" min="0" max="100" value="' + my + '"' + (viewerMode ? ' data-slide="' + esc(stk.id) + '"' : ' disabled') + '>' +
        (avg !== null ? '<b style="font-size:12px">' + avg + '%</b>' : '') + '</div></div></div>';
    }
    if (stk.kind === 'question') {
      const cnt = Array.isArray(stk.answers) ? stk.answers.length : 0;
      return '<div class="st-stk" style="' + pos + ';width:80%"><div class="st-stk-card"><h5>' + esc(stk.prompt) + '</h5>' +
        (viewerMode ? '<div class="st-qa-in"><input placeholder="Type your answer…" maxlength="200" data-qain="' + esc(stk.id) + '"><button data-qasend="' + esc(stk.id) + '">Send</button></div>' : '<div style="text-align:center;font-size:11.5px;color:#6b7280">Viewers can send answers</div>') +
        (cnt ? '<div style="margin-top:6px;text-align:center;font-size:11px;color:#6b7280">' + cnt + ' answer' + (cnt > 1 ? 's' : '') + '</div>' : '') + '</div></div>';
    }
    return '';
  }

  // ---------- STORY VIEWER (INSTAGRAM FULL-SCREEN + AUDIO-ONLY MUSIC) ----------
  function closeStoryViewer(fromFocus) {
    stStopAudio();
    if (ST.viewerEl) {
      $$('.st-viewer video').forEach((v) => { try { v.pause(); v.removeAttribute('src'); } catch (e) {} });
      ST.viewerEl.remove(); ST.viewerEl = null;
    }
    _stV = null;
    document.removeEventListener('keydown', stViewerKey);
    if (!fromFocus && typeof AF === 'object' && AF) AF.release('story-viewer', null, { reason: 'close-viewer', cleanup: false });
  }
  let _stV = null;
  function stViewerKey(e) {
    if (!_stV || !ST.viewerEl) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') closeStoryViewer();
    else if (e.key === 'ArrowRight') _stV.next();
    else if (e.key === 'ArrowLeft') _stV.prev();
    else if (e.key === ' ') { e.preventDefault(); _stV.togglePause(); }
  }

  function openStoryViewer(groupIdx, storyIdx, customGroup) {
    closeStoryViewer();
    closeStoryCreator();
    const groups = customGroup ? [customGroup] : ST.groups;
    if (!groups[groupIdx] || !groups[groupIdx].stories.length) return;
    const initS = groups[groupIdx].stories[Math.max(0, storyIdx || 0)];
    if (typeof AF === 'object' && AF) {
      ST.auOwner = 'story-viewer';
      ST.auOnFailRelease = !!(initS && initS.mediaKind !== 'video');
      AF.requestFocus({
        owner: 'story-viewer',
        sourceId: String((initS && initS.id) || (groups[groupIdx] && groups[groupIdx].username) || 'story'),
        kind: (initS && initS.mediaKind === 'video') ? 'video' : 'audio',
        backgroundAllowed: false,
        force: true,
      });
    }
    try { if (!A.paused) A.pause(); } catch (e) {}

    const V = {
      gi: groupIdx,
      si: Math.max(0, storyIdx || 0),
      paused: false,
      muted: false,
      holding: false,
      progress: 0,
      lastTs: 0,
      confirmDel: false,
      sheet: null,
      groups,
      custom: Boolean(customGroup),
    };
    const el = document.createElement('div');
    el.className = 'st-ov';
    el.id = 'stViewer';
    document.body.appendChild(el);
    ST.viewerEl = el;
    document.addEventListener('keydown', stViewerKey);

    const curG = () => V.groups[V.gi];
    const curS = () => curG() && curG().stories[V.si];
    const isOwner = (s) => s && BOOT.me && s.username === BOOT.me.username;

    function syncPauseVisuals() {
      const p = V.paused || V.holding || !!V.sheet;
      const eq = el.querySelector('.st-music .st-eq');
      if (eq) eq.classList.toggle('paused', p);
      const mc = el.querySelector('.st-music .st-mcard');
      if (mc) mc.classList.toggle('paused', p);
      el.classList.toggle('holding', V.holding);
      const pb = el.querySelector('#stPausedBadge');
      if (pb) pb.classList.toggle('hide', !V.paused || V.holding || !!V.sheet);
      const vd = el.querySelector('video.st-media');
      if (vd) { if (p) vd.pause(); else vd.play().catch(() => {}); }
      const vbg = el.querySelector('video.st-vbg');
      if (vbg) { if (p) vbg.pause(); else vbg.play().catch(() => {}); }
      stAudioSetPaused(p);
    }

    function preloadUpcoming() {
      const upcoming = [];
      let gIdx = V.gi, sIdx = V.si + 1;
      while (upcoming.length < 2 && gIdx < V.groups.length) {
        const grp = V.groups[gIdx];
        if (grp && Array.isArray(grp.stories) && sIdx < grp.stories.length) {
          upcoming.push(grp.stories[sIdx]);
          sIdx++;
        } else {
          gIdx++;
          sIdx = 0;
        }
      }
      const warmIds = upcoming
        .map((st) => (st && st.music && st.music.trackId && !st.music.muted) ? String(st.music.trackId) : '')
        .filter(Boolean);
      if (warmIds.length) stWarmStoryTracks(warmIds);
      const nextMusic = upcoming.find((st) => st && st.music && st.music.trackId && !st.music.muted);
      if (nextMusic && nextMusic.music) stPreloadNextTrack(nextMusic.music);
    }

    function playMusic(s) {
      if (!s || !s.music || !s.music.trackId || s.music.muted) {
        ST.auWaitUntil = 0;
        stAudioStopOnly();
        preloadUpcoming();
        return;
      }
      ST.auWaitUntil = Date.now() + 6000;
      stAudioPlay(s.music, {
        muted: V.muted,
        paused: V.paused || !!V.sheet,
        loop: true,
        seek: true,
        onStatus: (state) => {
          if (!ST.viewerEl) return;
          const isBuf = state === 'loading' || state === 'buffering';
          const mc = el.querySelector('.st-music .st-mcard');
          if (mc) mc.classList.toggle('buffering', isBuf);
          const eq = el.querySelector('.st-music .st-eq');
          if (eq) eq.classList.toggle('buffering', isBuf);
          if (state === 'playing') {
            ST.auWaitUntil = 0;
            preloadUpcoming();
          }
        },
      });
    }

    function markViewed(s) {
      if (!s || s.username === BOOT.me.username) return;
      stApi('/api/stories/' + encodeURIComponent(s.id) + '/view', {}).catch(() => {});
      if (!Array.isArray(s.viewers)) s.viewers = [];
      if (!s.viewers.some((v) => v.username === BOOT.me.username)) {
        s.viewers.push({ username: BOOT.me.username, displayName: (S.meP && S.meP.displayName) || BOOT.me.username, viewedAt: Date.now() });
      }
      const g = curG();
      if (g) g.hasUnseen = g.stories.some((x) => !x.viewers.some((v) => v.username === BOOT.me.username));
    }

    function tick(ts) {
      if (!ST.viewerEl) return;
      if (!V.lastTs) V.lastTs = ts;
      const dt = Math.min(0.25, (ts - V.lastTs) / 1000);
      V.lastTs = ts;
      const s = curS();
      const waitAu = !!(s && s.music && s.music.trackId && !s.music.muted && !V.muted &&
        !V.paused && !V.holding && !V.sheet &&
        (ST.auState === 'loading' || ST.auState === 'buffering') &&
        Date.now() < (ST.auWaitUntil || 0));
      if (s && !V.paused && !V.holding && !V.sheet && !waitAu) {
        const dur = Math.max(4, Number(s.durationSec) || 8);
        V.progress += dt / dur;
        const bar = el.querySelector('.st-seg[data-i="' + V.si + '"] > i');
        if (bar) bar.style.width = Math.min(100, V.progress * 100) + '%';
        if (V.progress >= 1) { V.next(); return; }
      }
      ST.raf = requestAnimationFrame(tick);
    }

    function burst(emoji) {
      const b = document.createElement('div');
      b.className = 'st-burst';
      b.textContent = emoji;
      const wrap = el.querySelector('.st-stage-wrap');
      if (wrap) { wrap.appendChild(b); setTimeout(() => b.remove(), 1050); }
    }

    function render(keepAudio) {
      const g = curG(), s = curS();
      if (!g || !s) { closeStoryViewer(); if (!V.custom) stPaintTray(); return; }

      if (!keepAudio) stAudioStopOnly();

      const flt = stFilterCss(s.filterId, s.filterIntensity, s.adjustments);
      const vs = stVideoDefaults(s.videoSettings);
      const vig = Number((s.adjustments && s.adjustments.vignette) || 0);
      const warm = Number((s.adjustments && s.adjustments.warmth) || 0);
      const owner = isOwner(s);
      const hasPrev = V.si > 0 || V.gi > 0;
      const hasNext = V.si + 1 < g.stories.length || V.gi + 1 < V.groups.length;
      const vdMuted = V.muted || vs.muteOriginal;
      const hasSong = !!(s.music && s.music.trackId && !s.music.muted);
      const audioTag = s.mediaKind === 'video'
        ? (hasSong ? (vs.muteOriginal ? '♪ Music' : '♪ Mix') : (vs.muteOriginal ? '🔇 Muted' : '🔊 Original'))
        : (hasSong ? '♪ Music' : '');
      let mediaHtml = '';
      if (s.mediaKind === 'gradient') mediaHtml = '<div class="st-media" style="background:' + esc(s.gradientCss || ST_GRADS[0]) + ';filter:' + flt + '"></div>';
      else if (s.mediaKind === 'video') {
        if (vs.fit === 'contain') mediaHtml += '<video class="st-vbg" src="' + esc(s.mediaUrl) + '" autoplay loop muted playsinline webkit-playsinline aria-hidden="true"></video>';
        mediaHtml += '<video class="st-media' + stMediaCls(vs) + '" src="' + esc(s.mediaUrl) + '" autoplay playsinline webkit-playsinline ' + (vdMuted ? 'muted' : '') + ' style="filter:' + flt + '"></video>';
      } else mediaHtml = '<img class="st-media" src="' + esc(s.mediaUrl) + '" alt="" style="filter:' + flt + '">';

      const bgStyle = (s.mediaKind === 'image' && s.mediaUrl)
        ? 'background-image:url(\'' + esc(s.mediaUrl) + '\')'
        : ('background:' + esc(s.gradientCss || '#111'));

      let h = '<div class="st-ov-bg" style="' + bgStyle + '"></div>';
      if (hasPrev) h += '<button class="st-navbtn prev" data-va="prev" aria-label="Previous story">‹</button>';
      if (hasNext) h += '<button class="st-navbtn next" data-va="next" aria-label="Next story">›</button>';

      h += '<div class="st-stage-wrap"><div class="st-canvas' + stFrameCls(s.frameStyle) + '">';
      h += mediaHtml;
      if (warm > 0) h += '<div class="st-warm" style="opacity:' + (warm / 100 * 0.48) + '"></div>';
      if (vig > 0) h += '<div class="st-vig" style="background:radial-gradient(circle,transparent 35%,rgba(0,0,0,' + (vig / 100 * 0.8) + ') 100%)"></div>';
      h += '<div class="st-top-scrim"></div><div class="st-bot-scrim"></div>';
      h += stRenderOverlays(s);
      h += '<div class="st-prog">' + g.stories.map((_, i) => '<div class="st-seg" data-i="' + i + '"><i style="width:' + (i < V.si ? 100 : i === V.si ? Math.min(100, V.progress * 100) : 0) + '%"></i></div>').join('') + '</div>';
      h += '<div class="st-vhdr">';
      h += '<div class="sav" style="' + (g.avatar ? '' : stAvatarBg(g)) + '">' + stAvatarInner(g) + '</div>';
      h += '<div class="meta"><b>' + esc(g.displayName || g.username) + (s.audience === 'close_friends' ? ' <span class="st-cfpill">Close</span>' : '') + '</b><small>' + stAgo(s.createdAt) + (s.music && s.music.title ? ' · ♪ ' + esc(s.music.title) : '') + (audioTag ? ' · ' + esc(audioTag) : '') + '</small></div>';
      if (s.music || s.mediaKind === 'video') h += '<button class="st-ib" data-va="mute" aria-label="Mute">' + ic(V.muted ? 'mute' : 'vol', 18) + '</button>';
      if (owner) h += '<button class="st-ib" data-va="insights" aria-label="Insights">' + bic('eye', 20) + '</button>';
      h += '<button class="st-ib" data-va="close" aria-label="Close">' + ic('close', 20) + '</button></div>';
      h += '<div id="stPausedBadge" class="st-paused-badge' + (V.paused && !V.holding && !V.sheet ? '' : ' hide') + '">PAUSED</div>';

      // Tap / hold / swipe navigation zones
      h += '<div class="st-zones"><div class="zl" data-z="prev"></div><div class="zm" data-z="mid"></div><div class="zr" data-z="next"></div></div>';

      // Stickers + music card + caption
      (s.stickers || []).forEach((stk) => { h += stStickerHtml(stk, s, true); });
      h += stMusicWidgetHtml(s.music, { paused: V.paused || V.holding || !!V.sheet });
      if (s.caption) h += '<div class="st-cap">' + esc(s.caption) + '</div>';

      if (!owner) {
        h += '<div class="st-qreact" id="stQReact">' + ST_QUICK.map((em) => '<button data-react="' + em + '">' + em + '</button>').join('') + '</div>';
      }

      // Floating Instagram-style bottom bar directly over the canvas scrim
      h += '<div class="st-vfoot">';
      if (owner) {
        h += '<button class="st-ib" style="width:auto;padding:0 13px;border-radius:99px;font-size:12.5px;font-weight:700;gap:6px;display:inline-flex" data-va="insights">' + (s.viewerCount || (s.viewers || []).length) + ' views</button>';
        h += '<button class="st-ib" style="width:auto;padding:0 12px;border-radius:99px;font-size:12px;font-weight:700" data-va="hl">+ Highlight</button>';
        h += '<button class="st-ib" style="margin-left:auto;' + (V.confirmDel ? 'background:#dc2626;width:auto;padding:0 12px;border-radius:99px;font-size:12px;font-weight:700' : '') + '" data-va="del">' + (V.confirmDel ? 'Confirm?' : ic('trash', 18)) + '</button>';
      } else {
        h += '<div class="st-rbox"><input id="stReplyIn" placeholder="Send message…" maxlength="300"><button class="st-ib" style="width:32px;height:32px;background:none" data-va="send">' + ic('send', 18) + '</button></div>';
        h += '<button class="st-ib" data-va="reactbar" aria-label="Reactions">😊</button>';
        h += '<button class="st-ib" style="' + (s.isLiked ? 'color:#ff3d6e' : '') + '" data-va="like" aria-label="Like">' + ic(s.isLiked ? 'heart' : 'heartO', 20) + '</button>';
      }
      h += '</div>';

      // Insights / Highlight Sheet
      if (V.sheet === 'insights') {
        const viewers = Array.isArray(s.viewers) ? s.viewers : [];
        const replies = Array.isArray(s.replies) ? s.replies : [];
        h += '<div class="st-sheet"><header><span>Story Insights</span><button class="st-ib" data-va="closesheet">' + ic('close', 18) + '</button></header><div class="body">';
        h += '<h4 style="margin:0 0 8px;font-size:12.5px;color:#9ca3af;text-transform:uppercase">Viewers (' + viewers.length + ')</h4>';
        if (!viewers.length) h += '<p style="font-size:13px;color:#9ca3af">No views yet.</p>';
        else viewers.forEach((v) => {
          h += '<div class="st-vrow"><div class="av" style="' + (v.avatar ? '' : stAvatarBg(v)) + '">' + stAvatarInner(v) + '</div><div style="flex:1;min-width:0"><b style="font-size:13px">' + esc(v.displayName || v.username) + '</b><br><small style="font-size:11px;color:#9ca3af">@' + esc(v.username) + ' · ' + stAgo(v.viewedAt) + '</small></div>' + (v.liked ? '<span style="font-size:16px">❤️</span>' : '') + (v.reaction ? '<span style="font-size:18px">' + esc(v.reaction) + '</span>' : '') + '</div>';
        });
        h += '<h4 style="margin:14px 0 8px;font-size:12.5px;color:#9ca3af;text-transform:uppercase">Replies (' + replies.length + ')</h4>';
        if (!replies.length) h += '<p style="font-size:13px;color:#9ca3af">No replies yet.</p>';
        else replies.forEach((r) => {
          h += '<div class="st-vrow"><div style="flex:1"><b style="font-size:13px">' + esc(r.displayName || r.from) + '</b><div style="font-size:13px;color:#e5e7eb;margin-top:2px">' + esc(r.text) + '</div></div><small style="color:#9ca3af;font-size:11px">' + stAgo(r.at) + '</small></div>';
        });
        h += '</div></div>';
      } else if (V.sheet === 'hl') {
        h += '<div class="st-sheet"><header><span>Save to Highlight</span><button class="st-ib" data-va="closesheet">' + ic('close', 18) + '</button></header><div class="body">';
        h += '<input class="st-inp" id="stHlName" maxlength="28" placeholder="New highlight name (e.g. Travel)">';
        h += '<button class="st-inp" style="width:100%;border-radius:12px;padding:11px;border:0;background:linear-gradient(135deg,#ff3d6e,#ff7b3b);color:#fff;font-weight:700;cursor:pointer" data-va="hlsave">Create Highlight</button>';
        h += '</div></div>';
      }

      h += '</div></div>';
      el.innerHTML = h;

      bindEvents(s);
      // Apply saved videoSettings (original audio volume, muteOriginal, speed, trim loop)
      const vdEl = el.querySelector('video.st-media');
      if (vdEl && s.mediaKind === 'video') {
        vdEl.volume = vs.muteOriginal ? 0 : vs.originalVolume;
        vdEl.muted = V.muted || vs.muteOriginal;
        vdEl.playbackRate = vs.speed;
        const syncStart = () => {
          if (vs.trimStart > 0 && vdEl.currentTime < vs.trimStart - 0.1) {
            try { vdEl.currentTime = vs.trimStart; } catch (e) {}
          }
        };
        vdEl.addEventListener('loadedmetadata', syncStart, { once: true });
        if (vdEl.readyState >= 1) syncStart();
        vdEl.addEventListener('timeupdate', () => {
          const endT = vs.trimEnd > vs.trimStart ? vs.trimEnd : 0;
          if (endT > 0 && vdEl.currentTime >= endT) {
            try { vdEl.currentTime = vs.trimStart; } catch (e) {}
          }
        });
        vdEl.addEventListener('ended', () => {
          try { vdEl.currentTime = vs.trimStart || 0; if (!V.paused && !V.holding && !V.sheet) vdEl.play().catch(() => {}); } catch (e) {}
        });
      }
    }

    function bindEvents(s) {
      const vsCur = stVideoDefaults(s.videoSettings);
      el.querySelectorAll('[data-va]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const a = b.dataset.va;
          if (a === 'close') closeStoryViewer();
          else if (a === 'prev') V.prev();
          else if (a === 'next') V.next();
          else if (a === 'mute') {
            V.muted = !V.muted;
            ST.auMuted = V.muted;
            stAudioSyncVol();
            const vd = el.querySelector('video.st-media');
            if (vd) { vd.muted = V.muted || vsCur.muteOriginal; vd.volume = vsCur.muteOriginal ? 0 : vsCur.originalVolume; }
            b.innerHTML = ic(V.muted ? 'mute' : 'vol', 18);
          } else if (a === 'insights') { V.sheet = 'insights'; V.paused = true; syncPauseVisuals(); render(true); }
          else if (a === 'hl') { V.sheet = 'hl'; V.paused = true; syncPauseVisuals(); render(true); }
          else if (a === 'closesheet') { V.sheet = null; V.paused = false; V.lastTs = 0; render(true); syncPauseVisuals(); }
          else if (a === 'hlsave') {
            const title = (el.querySelector('#stHlName') || {}).value || '';
            if (!title.trim()) return toast('Enter a highlight title');
            try {
              await stApi('/api/stories/highlights', { title: title.trim(), storyIds: [s.id], coverUrl: s.mediaUrl || '' });
              toast('Saved to highlight!');
              V.sheet = null; V.paused = false; render(true); syncPauseVisuals();
            } catch (err) { toast(err.message); }
          } else if (a === 'del') {
            if (!V.confirmDel) { V.confirmDel = true; render(true); setTimeout(() => { if (V.confirmDel) { V.confirmDel = false; if (ST.viewerEl) render(true); } }, 3500); return; }
            try {
              await stApi('/api/stories/' + encodeURIComponent(s.id), {}, 'DELETE');
              toast('Story deleted');
              await stLoadFeed();
              closeStoryViewer();
            } catch (err) { toast(err.message); }
          } else if (a === 'like') {
            s.isLiked = !s.isLiked;
            if (s.isLiked) burst('❤️');
            stApi('/api/stories/' + encodeURIComponent(s.id) + '/react', { liked: s.isLiked }).catch(() => {});
            b.style.color = s.isLiked ? '#ff3d6e' : '';
            b.innerHTML = ic(s.isLiked ? 'heart' : 'heartO', 20);
          } else if (a === 'reactbar') {
            const qr = el.querySelector('#stQReact');
            if (qr) qr.classList.toggle('on');
          } else if (a === 'send') {
            const inp = el.querySelector('#stReplyIn');
            const text = inp ? inp.value.trim() : '';
            if (!text) return;
            try {
              await stApi('/api/stories/' + encodeURIComponent(s.id) + '/reply', { text });
              inp.value = '';
              const rb = inp.closest('.st-rbox'); if (rb) rb.classList.remove('has-text');
              toast('Reply sent!');
            } catch (err) { toast(err.message); }
          }
        });
      });

      // Instagram gestures: hold-to-pause, swipe-down-to-close, left/right tap, double-tap like
      const zones = el.querySelector('.st-zones');
      const wrap = el.querySelector('.st-stage-wrap');
      if (zones && wrap) {
        let holdTimer = 0, didHold = false, pDown = false, startY = 0, startX = 0, dragY = 0, lastTap = 0;
        zones.addEventListener('pointerdown', (e) => {
          pDown = true; didHold = false; startY = e.clientY; startX = e.clientX; dragY = 0;
          clearTimeout(holdTimer);
          holdTimer = setTimeout(() => {
            if (!pDown || Math.abs(dragY) > 12) return;
            didHold = true;
            V.holding = true;
            syncPauseVisuals();
          }, 180);
        });
        zones.addEventListener('pointermove', (e) => {
          if (!pDown) return;
          const dy = e.clientY - startY;
          const dx = Math.abs(e.clientX - startX);
          if (dy > 14 && dy > dx) {
            dragY = dy;
            clearTimeout(holdTimer);
            wrap.style.transition = 'none';
            wrap.style.transform = 'translateY(' + Math.min(dy * 0.85, 220) + 'px) scale(' + Math.max(0.88, 1 - dy / 1400) + ')';
            wrap.style.opacity = String(Math.max(0.45, 1 - dy / 420));
          }
        });
        const finishPtr = (e) => {
          if (!pDown) return;
          pDown = false;
          clearTimeout(holdTimer);
          if (dragY > 88) {
            closeStoryViewer();
            return;
          }
          if (dragY > 0) {
            wrap.style.transition = 'transform .16s ease,opacity .16s ease';
            wrap.style.transform = '';
            wrap.style.opacity = '';
          }
          if (didHold) {
            V.holding = false;
            V.lastTs = 0;
            syncPauseVisuals();
            didHold = false;
            return;
          }
          if (dragY > 14) { dragY = 0; return; }
          const zoneEl = e.target && e.target.closest('[data-z]');
          const z = zoneEl ? zoneEl.dataset.z : '';
          if (z === 'prev') { V.prev(); return; }
          if (z === 'next') { V.next(); return; }
          // Center tap: double-tap = Like, single-tap = pause/resume
          const now = Date.now();
          if (now - lastTap < 270 && !isOwner(s)) {
            lastTap = 0;
            if (!s.isLiked) {
              s.isLiked = true;
              stApi('/api/stories/' + encodeURIComponent(s.id) + '/react', { liked: true }).catch(() => {});
              const lb = el.querySelector('[data-va="like"]');
              if (lb) { lb.style.color = '#ff3d6e'; lb.innerHTML = ic('heart', 20); }
            }
            burst('❤️');
          } else {
            lastTap = now;
            V.togglePause();
          }
        };
        zones.addEventListener('pointerup', finishPtr);
        zones.addEventListener('pointercancel', () => {
          pDown = false; clearTimeout(holdTimer);
          if (V.holding) { V.holding = false; V.lastTs = 0; syncPauseVisuals(); }
          wrap.style.transition = ''; wrap.style.transform = ''; wrap.style.opacity = '';
        });
      }

      const rin = el.querySelector('#stReplyIn');
      if (rin) {
        const rbox = rin.closest('.st-rbox');
        const syncRbox = () => { if (rbox) rbox.classList.toggle('has-text', rin.value.trim() !== ''); };
        syncRbox();
        rin.addEventListener('input', syncRbox);
        rin.addEventListener('focus', () => { V.paused = true; syncPauseVisuals(); const qr = el.querySelector('#stQReact'); if (qr) qr.classList.add('on'); });
        rin.addEventListener('blur', () => { setTimeout(() => { V.paused = false; V.lastTs = 0; syncPauseVisuals(); }, 140); });
        rin.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const sb = el.querySelector('[data-va="send"]'); if (sb) sb.click(); syncRbox(); } });
        const foot = el.querySelector('.st-vfoot');
        if (foot) {
          foot.addEventListener('pointerdown', (e) => {
            if (e.target.closest('[data-va="send"],[data-va="reactbar"],[data-va="like"]')) e.preventDefault();
          });
        }
      }
      el.querySelectorAll('[data-react]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const em = b.dataset.react;
          burst(em);
          stApi('/api/stories/' + encodeURIComponent(s.id) + '/react', { emoji: em }).catch(() => {});
          const qr = el.querySelector('#stQReact'); if (qr) qr.classList.remove('on');
        });
      });
      el.querySelectorAll('[data-vote]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          try {
            const j = await stApi('/api/stories/' + encodeURIComponent(s.id) + '/vote', { stickerId: b.dataset.vote, value: Number(b.dataset.val) });
            const idx = (s.stickers || []).findIndex((x) => x.id === b.dataset.vote);
            if (idx >= 0 && j.sticker) s.stickers[idx] = j.sticker;
            render(true);
          } catch (err) { toast(err.message); }
        });
      });
      el.querySelectorAll('[data-slide]').forEach((r) => {
        r.addEventListener('change', async (e) => {
          e.stopPropagation();
          try {
            const j = await stApi('/api/stories/' + encodeURIComponent(s.id) + '/vote', { stickerId: r.dataset.slide, value: Number(r.value) });
            const idx = (s.stickers || []).findIndex((x) => x.id === r.dataset.slide);
            if (idx >= 0 && j.sticker) s.stickers[idx] = j.sticker;
            render(true);
          } catch (err) { toast(err.message); }
        });
      });
      el.querySelectorAll('[data-qasend]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = b.dataset.qasend;
          const inp = el.querySelector('[data-qain="' + id + '"]');
          const text = inp ? inp.value.trim() : '';
          if (!text) return toast('Write an answer first');
          try {
            const j = await stApi('/api/stories/' + encodeURIComponent(s.id) + '/vote', { stickerId: id, text });
            const idx = (s.stickers || []).findIndex((x) => x.id === id);
            if (idx >= 0 && j.sticker) s.stickers[idx] = j.sticker;
            toast('Answer sent!'); render(true);
          } catch (err) { toast(err.message); }
        });
      });
      el.querySelectorAll('[data-qain]').forEach((inp) => {
        inp.addEventListener('focus', () => { V.paused = true; syncPauseVisuals(); });
        inp.addEventListener('blur', () => { V.paused = false; V.lastTs = 0; syncPauseVisuals(); });
      });
    }

    V.togglePause = () => {
      V.paused = !V.paused;
      V.lastTs = 0;
      syncPauseVisuals();
    };
    V.next = () => {
      V.confirmDel = false; V.sheet = null; V.paused = false; V.holding = false; V.progress = 0; V.lastTs = 0;
      const g = curG();
      if (g && V.si + 1 < g.stories.length) V.si++;
      else if (V.gi + 1 < V.groups.length) { V.gi++; V.si = 0; }
      else { closeStoryViewer(); if (!V.custom) stPaintTray(); return; }
      const ns = curS();
      markViewed(ns); render(false); playMusic(ns);
    };
    V.prev = () => {
      V.confirmDel = false; V.sheet = null; V.paused = false; V.holding = false; V.progress = 0; V.lastTs = 0;
      if (V.si > 0) V.si--;
      else if (V.gi > 0) { V.gi--; V.si = V.groups[V.gi].stories.length - 1; }
      const ns = curS();
      markViewed(ns); render(false); playMusic(ns);
    };

    _stV = V;
    const first = curS();
    markViewed(first);
    render(false);
    playMusic(first);
    ST.raf = requestAnimationFrame(tick);
  }

  // ---------- STORY CREATOR (INSTAGRAM FULL-SCREEN + AUDIO-ONLY MUSIC PICKER) ----------
  function closeStoryCreator(fromFocus) {
    stStopAudio();
    if (ST.creatorEl) {
      ST.creatorEl.querySelectorAll('video').forEach((v) => { try { v.pause(); v.removeAttribute('src'); } catch (e) {} });
      ST.creatorEl.remove(); ST.creatorEl = null;
    }
    if (!fromFocus && typeof AF === 'object' && AF) AF.release('story-creator', null, { reason: 'close-creator', cleanup: false });
  }

  function stCompressImage(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = () => reject(new Error('Could not read file'));
      r.onload = () => {
        if (String(file.type || '').startsWith('video/')) {
          if (file.size > 14 * 1024 * 1024) return reject(new Error('Video must be under 14 MB'));
          return resolve({ kind: 'video', dataUrl: String(r.result) });
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxW = 1080, maxH = 1920;
          let w = img.width, h = img.height;
          const sc = Math.min(1, maxW / w, maxH / h);
          w = Math.max(1, Math.round(w * sc));
          h = Math.max(1, Math.round(h * sc));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve({ kind: 'image', dataUrl: cv.toDataURL('image/jpeg', 0.85) });
        };
        img.src = String(r.result);
      };
      r.readAsDataURL(file);
    });
  }

  function openStoryCreator() {
    closeStoryViewer();
    closeStoryCreator();
    if (typeof AF === 'object' && AF) {
      ST.auOwner = 'story-creator';
      ST.auOnFailRelease = false;
      AF.requestFocus({ owner: 'story-creator', sourceId: 'creator', kind: 'audio', backgroundAllowed: false, force: true });
    }
    try { if (!A.paused) A.pause(); } catch (e) {}

    const C = {
      mediaKind: 'gradient',
      mediaDataUrl: '',
      gradientCss: ST_GRADS[0],
      filterId: 'normal',
      filterIntensity: 100,
      frameStyle: 'none',
      vidDur: 0,
      durationSec: 8,
      vs: { muteOriginal: false, originalVolume: 1, speed: 1, mirror: false, fit: 'cover', trimStart: 0, trimEnd: 0 },
      adj: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 18, blur: 0 },
      music: null,
      musicMaxDur: 180,
      musicResults: [],
      musicQuery: '',
      musicLoading: false,
      musicSearchTimer: 0,
      previewId: '',
      previewPlaying: false,
      stickers: [],
      textOverlays: [],
      drawPaths: [],
      drawColor: '#ff3d6e',
      drawSize: 6,
      drawGlow: true,
      tab: '',
      audience: 'everyone',
      caption: '',
      stkMode: 'poll',
      emojiPick: '🔥',
      emojiSize: 60,
      txDraft: { text: '', color: '#ffffff', bg: 'pill', font: 'bold', size: 28 },
      posting: false,
    };

    const el = document.createElement('div');
    el.className = 'st-ov';
    el.id = 'stCreator';
    const fileIn = document.createElement('input');
    fileIn.type = 'file';
    fileIn.accept = 'image/*,video/*';
    fileIn.id = 'stFileIn';
    fileIn.className = 'hide';
    el.appendChild(fileIn);
    document.body.appendChild(el);
    ST.creatorEl = el;

    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      if (!f) return;
      try {
        const res = await stCompressImage(f);
        C.mediaKind = res.kind;
        C.mediaDataUrl = res.dataUrl;
        if (res.kind === 'video') {
          C.vs = { muteOriginal: false, originalVolume: 1, speed: 1, mirror: false, fit: 'cover', trimStart: 0, trimEnd: 0 };
          C.vidDur = 0;
          const probeV = document.createElement('video');
          probeV.preload = 'metadata';
          probeV.onloadedmetadata = () => {
            const d = Math.round(Number(probeV.duration) || 0);
            if (d > 0) {
              C.vidDur = Math.min(120, d);
              C.vs.trimStart = 0;
              C.vs.trimEnd = Math.min(30, d);
              C.durationSec = Math.max(5, Math.min(30, d));
              if (ST.creatorEl && C.tab === 'video') render();
            }
          };
          probeV.src = res.dataUrl;
        }
        render();
      } catch (e) { toast(e.message); }
      fileIn.value = '';
    });

    function previewMusicObj(mObj) {
      if (!mObj || !mObj.trackId) {
        stAudioStopOnly();
        C.previewId = '';
        C.previewPlaying = false;
        return;
      }
      if (typeof AF === 'object' && AF) {
        ST.auOwner = 'story-creator';
        ST.auOnFailRelease = C.mediaKind !== 'video';
        AF.requestFocus({ owner: 'story-creator', sourceId: String(mObj.trackId), kind: 'audio', backgroundAllowed: false, force: true });
      }
      C.previewId = mObj.trackId;
      C.previewPlaying = true;
      stAudioPlay(mObj, {
        muted: false,
        loop: true,
        seek: true,
        onStatus: (state) => {
          if (!ST.creatorEl) return;
          const isBuf = state === 'loading' || state === 'buffering';
          if (state === 'playing' || isBuf) {
            C.previewPlaying = true;
          } else if (state === 'error' || state === 'blocked') {
            C.previewPlaying = false;
            if (state === 'error') toast('Could not load song audio — try another track');
            else toast('Tap Play to start audio preview');
          }
          const pb = el.querySelector('[data-ca="mprev"]');
          if (pb) pb.textContent = (state === 'playing' || isBuf) ? 'Stop' : 'Play';
          el.querySelectorAll('[data-mprevrow]').forEach((rb) => {
            const active = C.previewPlaying && C.previewId === rb.dataset.mprevrow;
            rb.classList.toggle('on', active);
            rb.textContent = active ? '■' : '▶';
          });
          const eq = el.querySelector('.st-music .st-eq');
          if (eq) {
            eq.classList.toggle('paused', !C.previewPlaying);
            eq.classList.toggle('buffering', isBuf);
          }
          const mc = el.querySelector('.st-music .st-mcard');
          if (mc) {
            mc.classList.toggle('paused', !C.previewPlaying);
            mc.classList.toggle('buffering', isBuf);
          }
        },
      });
    }

    async function doMusicSearch(qRaw) {
      const q = String(qRaw || '').trim();
      C.musicQuery = q;
      const mySeq = (C.musicSeq = (C.musicSeq || 0) + 1);
      if (!q) { C.musicResults = []; C.musicLoading = false; render(); return; }
      const ytId = extractYtId(q);
      C.musicLoading = true;
      render();
      try {
        const j = await stApi('/api/search?q=' + encodeURIComponent(ytId || q) + '&limit=10');
        if (mySeq !== C.musicSeq) return;
        let list = normSearchList(j);
        if (!list.length && ytId) list = [{ id: ytId, title: 'YouTube Audio (' + ytId + ')', channel: 'YouTube', duration: 0 }];
        C.musicResults = list;
        if (list.length) stWarmStoryTracks(list.slice(0, 4).map((t) => t && t.id).filter(Boolean));
      } catch (err) {
        if (mySeq !== C.musicSeq) return;
        if (ytId) {
          C.musicResults = [{ id: ytId, title: 'YouTube Audio (' + ytId + ')', channel: 'YouTube', duration: 0 }];
          stWarmStoryTracks([ytId]);
        } else toast(err.message);
      }
      finally { if (mySeq === C.musicSeq) { C.musicLoading = false; if (ST.creatorEl) render(); } }
    }

    function setupDrawCanvas() {
      const cv = el.querySelector('#stDrawCv');
      if (!cv) return;
      const rect = cv.getBoundingClientRect();
      cv.width = Math.max(1, Math.round(rect.width * 2));
      cv.height = Math.max(1, Math.round(rect.height * 2));
      const ctx = cv.getContext('2d');
      ctx.scale(2, 2);
      const w = rect.width, h = rect.height;

      const redraw = () => {
        ctx.clearRect(0, 0, w, h);
        C.drawPaths.forEach((p) => {
          if (p.points.length < 2) return;
          ctx.save();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (p.glow) { ctx.shadowColor = p.color; ctx.shadowBlur = 12; }
          ctx.beginPath();
          p.points.forEach((pt, i) => {
            const x = (pt[0] / 100) * w, y = (pt[1] / 100) * h;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        });
      };
      redraw();

      let cur = null;
      const ptOf = (ev) => {
        const r = cv.getBoundingClientRect();
        const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
        const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
        return [
          Math.max(0, Math.min(100, Math.round(((cx - r.left) / r.width) * 1000) / 10)),
          Math.max(0, Math.min(100, Math.round(((cy - r.top) / r.height) * 1000) / 10)),
        ];
      };
      const start = (ev) => { ev.preventDefault(); cur = { color: C.drawColor, size: C.drawSize, glow: C.drawGlow, points: [ptOf(ev)] }; C.drawPaths.push(cur); };
      const move = (ev) => { if (!cur) return; ev.preventDefault(); cur.points.push(ptOf(ev)); redraw(); };
      const end = () => { if (!cur) return; if (cur.points.length < 2) C.drawPaths.pop(); cur = null; };
      cv.addEventListener('pointerdown', start);
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
    }

    function syncCreatorVideoAudio() {
      const v = el.querySelector('video.st-media');
      if (!v) return;
      if (!C.vs.muteOriginal && typeof AF === 'object' && AF) {
        AF.requestFocus({ owner: 'story-creator', sourceId: 'creator-video', kind: 'video', backgroundAllowed: false, force: false });
      }
      v.muted = !!C.vs.muteOriginal;
      v.volume = C.vs.muteOriginal ? 0 : Math.max(0, Math.min(1, Number(C.vs.originalVolume)));
      v.playbackRate = Number(C.vs.speed) || 1;
      v.classList.toggle('fit-contain', C.vs.fit === 'contain');
      v.classList.toggle('mirrored', !!C.vs.mirror);
    }

    function audioMixerHtml() {
      if (C.mediaKind !== 'video') return '';
      let h = '<div class="st-mix-box">';
      h += '<div class="st-mix-hd"><span>Video Original Audio</span><button type="button" class="st-mix-btn ' + (C.vs.muteOriginal ? 'on' : 'ok') + '" data-ca="vmute">' + (C.vs.muteOriginal ? '🔇 Muted (Music Only)' : '🔊 Sound ON') + '</button></div>';
      h += '<div class="st-slrow"><label>Original</label><input type="range" min="0" max="100" value="' + (C.vs.muteOriginal ? 0 : Math.round(C.vs.originalVolume * 100)) + '" data-vs="originalVolume"><span>' + (C.vs.muteOriginal ? 'Muted' : Math.round(C.vs.originalVolume * 100) + '%') + '</span></div>';
      if (C.music) {
        h += '<div class="st-slrow"><label>Music</label><input type="range" min="0" max="100" value="' + Math.round((C.music.volume ?? 0.78) * 100) + '" data-mus="volume"><span>' + Math.round((C.music.volume ?? 0.78) * 100) + '%</span></div>';
      }
      h += '</div>';
      return h;
    }

    function drawerHtml() {
      const titles = { filters: 'Filters', adjust: 'Adjust', video: (C.mediaKind === 'video' ? 'Video & Audio Studio' : 'Frame & Duration'), music: 'Music', stickers: 'Stickers', text: 'Text', draw: 'Draw' };
      let h = '<div class="st-drawer-hd"><b>' + (titles[C.tab] || 'Edit') + '</b><button data-ca="hidedrawer">Done</button></div>';
      if (C.tab === 'video') {
        if (C.mediaKind === 'video') {
          h += audioMixerHtml();
          h += '<div style="font-size:11px;font-weight:700;color:#d1d5db;margin:4px 0 5px">Playback Speed</div>';
          h += '<div class="st-spd-row">' + ST_SPEEDS.map((sp) => '<button type="button" class="' + (Number(C.vs.speed) === sp ? 'on' : '') + '" data-vspd="' + sp + '">' + sp + 'x</button>').join('') + '</div>';
          h += '<div class="st-spd-row">' +
            '<button type="button" class="' + (C.vs.fit === 'cover' ? 'on' : '') + '" data-vfit="cover">Fill Screen</button>' +
            '<button type="button" class="' + (C.vs.fit === 'contain' ? 'on' : '') + '" data-vfit="contain">Fit Full</button>' +
            '<button type="button" class="' + (C.vs.mirror ? 'on' : '') + '" data-ca="vmirror">⇄ Flip</button>' +
            '</div>';
          const maxTrim = Math.max(10, Math.min(120, C.vidDur || 30));
          h += '<div class="st-slrow"><label>Trim Start</label><input type="range" min="0" max="' + Math.max(0, maxTrim - 2) + '" value="' + Math.min(C.vs.trimStart || 0, Math.max(0, maxTrim - 2)) + '" data-vs="trimStart"><span>' + stFmtDur(C.vs.trimStart || 0) + (C.vs.trimStart ? '' : '0:00') + '</span></div>';
          h += '<div class="st-slrow"><label>Trim End</label><input type="range" min="2" max="' + maxTrim + '" value="' + (C.vs.trimEnd > 0 ? Math.min(maxTrim, C.vs.trimEnd) : maxTrim) + '" data-vs="trimEnd"><span>' + stFmtDur(C.vs.trimEnd > 0 ? C.vs.trimEnd : maxTrim) + '</span></div>';
        }
        h += '<div style="font-size:11px;font-weight:700;color:#d1d5db;margin:6px 0 5px">Frame Style</div>';
        h += '<div class="st-spd-row">' + ST_FRAMES.map((fr) => '<button type="button" class="' + (C.frameStyle === fr.id ? 'on' : '') + '" data-frame="' + fr.id + '">' + fr.n + '</button>').join('') + '</div>';
        h += '<div class="st-slrow"><label>Duration</label><input type="range" min="5" max="30" value="' + Math.max(5, Math.min(30, C.durationSec || 8)) + '" data-ca="stdur"><span>' + Math.max(5, Math.min(30, C.durationSec || 8)) + 's</span></div>';
      } else if (C.tab === 'filters') {
        h += '<div class="st-grad-row">' + ST_GRADS.map((g, i) => '<button data-grad="' + i + '" style="background:' + g + '" class="' + (C.mediaKind === 'gradient' && C.gradientCss === g ? 'on' : '') + '" aria-label="Gradient"></button>').join('') + '</div>';
        h += '<div class="st-fstrip">';
        ST_FILTERS.forEach((f) => {
          const pv = C.mediaKind === 'image'
            ? '<img src="' + esc(C.mediaDataUrl) + '" alt="" style="filter:' + (f.css || 'none') + '">'
            : '<div style="background:' + esc(C.gradientCss) + ';filter:' + (f.css || 'none') + '"></div>';
          h += '<button class="st-ftile' + (C.filterId === f.id ? ' on' : '') + '" data-flt="' + f.id + '"><div class="fpv">' + pv + '</div>' + f.n + '</button>';
        });
        h += '</div>';
        h += '<div class="st-slrow"><label>Intensity</label><input type="range" min="0" max="100" value="' + C.filterIntensity + '" data-ca="intensity"><span>' + C.filterIntensity + '%</span></div>';
      } else if (C.tab === 'adjust') {
        const rows = [
          ['brightness', 'Brightness', -50, 50],
          ['contrast', 'Contrast', -50, 50],
          ['saturation', 'Saturation', -50, 50],
          ['warmth', 'Warmth', 0, 100],
          ['vignette', 'Vignette', 0, 100],
          ['blur', 'Blur', 0, 12],
        ];
        rows.forEach(([k, l, mn, mx]) => {
          h += '<div class="st-slrow"><label>' + l + '</label><input type="range" min="' + mn + '" max="' + mx + '" value="' + C.adj[k] + '" data-adj="' + k + '"><span>' + C.adj[k] + '</span></div>';
        });
        h += '<button class="st-inp" style="margin-top:4px;cursor:pointer;text-align:center;font-weight:700" data-ca="resetadj">Reset Adjustments</button>';
      } else if (C.tab === 'music') {
        if (C.mediaKind === 'video') h += audioMixerHtml();
        h += '<div style="display:flex;gap:6px;margin-bottom:8px"><input class="st-inp" style="margin:0;flex:1" id="stMusicQ" placeholder="Search songs, nasheed, lofi…" value="' + esc(C.musicQuery) + '"><button style="border:0;background:#ff3d6e;color:#fff;border-radius:10px;padding:0 13px;font-weight:700;cursor:pointer" data-ca="msearch">Search</button></div>';
        h += '<div class="st-mchips">' + ST_MOODS.map((m) => '<button data-mood="' + esc(m) + '"' + (C.musicQuery.toLowerCase() === m.toLowerCase() ? ' class="on"' : '') + '>' + esc(m) + '</button>').join('') + '</div>';
        if (C.music) {
          const maxStart = Math.max(15, Math.min(360, (C.musicMaxDur || 180) - (C.music.durationSec || 15)));
          h += '<div style="background:rgba(255,61,110,.14);border:1px solid rgba(255,61,110,.42);border-radius:12px;padding:9px;margin-bottom:9px">';
          h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><img src="' + esc(thumb(C.music.trackId)) + '" style="width:36px;height:36px;border-radius:8px;object-fit:cover"><div style="flex:1;min-width:0"><b style="display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(C.music.title) + '</b><small style="color:#d1d5db">' + esc(C.music.artist || 'Story Music') + ' · Added to story</small></div><button data-ca="mprev" style="border:0;background:#ff3d6e;color:#fff;border-radius:99px;padding:5px 11px;font-size:11px;font-weight:700;cursor:pointer">' + (C.previewPlaying ? 'Stop' : 'Play') + '</button><button data-ca="mrm" style="border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:99px;padding:5px 9px;font-size:11px;cursor:pointer">✕</button></div>';
          h += '<div class="st-slrow"><label>Start</label><input type="range" min="0" max="' + maxStart + '" value="' + Math.min(maxStart, C.music.startSec || 0) + '" data-mus="startSec"><span>' + (stFmtDur(C.music.startSec || 0) || '0:00') + '</span></div>';
          h += '<div class="st-slrow"><label>Clip</label><input type="range" min="5" max="30" value="' + (C.music.durationSec || 15) + '" data-mus="durationSec"><span>' + (C.music.durationSec || 15) + 's</span></div>';
          if (C.mediaKind !== 'video') {
            h += '<div class="st-slrow"><label>Volume</label><input type="range" min="0" max="100" value="' + Math.round((C.music.volume ?? 0.78) * 100) + '" data-mus="volume"><span>' + Math.round((C.music.volume ?? 0.78) * 100) + '%</span></div>';
          }
          h += '<div style="display:flex;gap:6px;margin-bottom:6px">' + ['card', 'compact', 'vinyl'].map((st) => '<button data-mstyle="' + st + '" style="flex:1;padding:5px;border-radius:8px;border:1px solid ' + (C.music.style === st ? '#ff3d6e' : 'rgba(255,255,255,.2)') + ';background:' + (C.music.style === st ? 'rgba(255,61,110,.3)' : 'transparent') + ';color:#fff;font-size:11.5px;font-weight:600;cursor:pointer">' + st[0].toUpperCase() + st.slice(1) + '</button>').join('') + '</div>';
          h += '<input class="st-inp" style="margin:0" id="stLyricIn" maxlength="70" placeholder="Optional lyric / mood note…" value="' + esc(C.music.lyricsLine || '') + '"></div>';
        }
        if (C.musicLoading) h += '<p style="font-size:12.5px;color:#9ca3af;margin:6px 0">Searching songs…</p>';
        else if (C.musicResults.length) {
          h += C.musicResults.slice(0, 10).map((t) => {
            const ds = stFmtDur(stParseDurSec(t.duration));
            const isSel = C.music && C.music.trackId === t.id;
            const isPrev = C.previewPlaying && C.previewId === t.id;
            return '<div class="st-mres' + (isSel ? ' on' : '') + '" data-mpick="' + esc(t.id) + '"><img src="' + esc(thumb(t.id)) + '" alt=""><div class="grow"><b>' + esc(t.title) + '</b><small>' + esc(t.channel || t.author || 'Story Music') + (ds ? ' · ' + ds : '') + '</small></div><button type="button" class="st-mplay' + (isPrev ? ' on' : '') + '" data-mprevrow="' + esc(t.id) + '" aria-label="Preview">' + (isPrev ? '■' : '▶') + '</button></div>';
          }).join('');
        } else {
          h += '<p style="font-size:12px;color:#9ca3af;margin:4px 0">Tap a mood above or search any song to add audio to your story.</p>';
        }
        h += '<div class="st-audio-note"><span>Audio-only · syncs with photo &amp; video stories</span>' + (C.music ? '<b>✓ Added</b>' : '') + '</div>';
      } else if (C.tab === 'stickers') {
        const kinds = [
          ['poll', 'poll', 'Poll'],
          ['question', 'question', 'Q&A'],
          ['slider', 'sliders', 'Slider'],
          ['quiz', 'quiz', 'Quiz'],
          ['emoji', 'story', 'Emoji'],
          ['location', 'location', 'Location'],
          ['mention', 'mention', 'Mention'],
          ['hashtag', 'hashtag', 'Hashtag'],
        ];
        h += '<div class="st-sgrid">' + kinds.map((k) => '<button class="st-sbtn" data-stkind="' + k[0] + '" style="' + (C.stkMode === k[0] ? 'border-color:#ff3d6e;background:rgba(255,61,110,.22)' : '') + '">' + bic(k[1], 28) + '<span>' + k[2] + '</span></button>').join('') + '</div>';
        h += '<div style="margin-top:10px">';
        if (C.stkMode === 'emoji') {
          h += '<div class="st-em-grid">' + ST_EMOJI_STAMPS.map((em) => '<button type="button" data-empick="' + em + '" style="' + (C.emojiPick === em ? 'border-color:#ff3d6e;background:rgba(255,61,110,.3)' : '') + '">' + em + '</button>').join('') + '</div>';
          h += '<div class="st-slrow"><label>Size</label><input type="range" min="36" max="110" value="' + (C.emojiSize || 60) + '" data-ca="emsize"><span>' + (C.emojiSize || 60) + 'px</span></div>';
        } else if (C.stkMode === 'poll') {
          h += '<input class="st-inp" id="stP_q" placeholder="Ask a poll question…" maxlength="90"><div style="display:flex;gap:6px"><input class="st-inp" id="stP_a" placeholder="Option 1 (Yes)" maxlength="32"><input class="st-inp" id="stP_b" placeholder="Option 2 (No)" maxlength="32"></div>';
        } else if (C.stkMode === 'question') {
          h += '<input class="st-inp" id="stQ_p" placeholder="Ask me anything…" maxlength="90">';
        } else if (C.stkMode === 'slider') {
          h += '<div style="display:flex;gap:6px"><input class="st-inp" style="flex:1" id="stSl_p" placeholder="Rate this vibe" maxlength="70"><input class="st-inp" style="width:64px;text-align:center" id="stSl_e" value="🔥" maxlength="4"></div>';
        } else if (C.stkMode === 'quiz') {
          h += '<input class="st-inp" id="stQz_q" placeholder="Quiz question…" maxlength="90"><div style="display:flex;gap:6px"><input class="st-inp" id="stQz_0" placeholder="Option A (correct)"><input class="st-inp" id="stQz_1" placeholder="Option B"></div><div style="display:flex;gap:6px"><input class="st-inp" id="stQz_2" placeholder="Option C (optional)"><input class="st-inp" id="stQz_3" placeholder="Option D (optional)"></div>';
        } else {
          const ph = C.stkMode === 'location' ? 'City or place (e.g. Dhaka)' : C.stkMode === 'mention' ? 'Username (without @)' : 'Hashtag (without #)';
          h += '<input class="st-inp" id="stLb_v" placeholder="' + ph + '" maxlength="50">';
        }
        h += '<button class="st-inp" style="background:linear-gradient(135deg,#ff3d6e,#7c3aed);border:0;font-weight:700;cursor:pointer" data-ca="addstk">+ Add Sticker</button></div>';
        if (C.stickers.length) {
          h += '<div class="st-rmchips">' + C.stickers.map((x) => '<button data-rmstk="' + esc(x.id) + '">' + esc(x.kind === 'emoji' ? x.emoji : x.kind) + ' ✕</button>').join('') + '</div>';
        }
      } else if (C.tab === 'text') {
        h += '<input class="st-inp" id="stTxIn" placeholder="Write overlay text…" maxlength="120" value="' + esc(C.txDraft.text) + '">';
        h += '<div class="st-swrow">' + ST_COLORS.map((c) => '<button class="st-sw' + (C.txDraft.color === c ? ' on' : '') + '" style="background:' + c + '" data-txcol="' + c + '"></button>').join('') + '</div>';
        h += '<div style="display:flex;gap:6px;margin-bottom:8px">' + ['pill', 'solid', 'glow', 'none'].map((b) => '<button data-txbg="' + b + '" style="flex:1;padding:6px;border-radius:8px;border:1px solid ' + (C.txDraft.bg === b ? '#ff3d6e' : 'rgba(255,255,255,.2)') + ';background:rgba(255,255,255,.06);color:#fff;font-size:11.5px;font-weight:600;cursor:pointer">' + b + '</button>').join('') + '</div>';
        h += '<div class="st-slrow"><label>Size</label><input type="range" min="16" max="44" value="' + C.txDraft.size + '" data-ca="txsize"><span>' + C.txDraft.size + 'px</span></div>';
        h += '<button class="st-inp" style="background:linear-gradient(135deg,#ff3d6e,#ff7b3b);border:0;font-weight:700;cursor:pointer" data-ca="addtx">+ Add Text Overlay</button>';
        if (C.textOverlays.length) {
          h += '<div class="st-rmchips">' + C.textOverlays.map((x) => '<button data-rmtx="' + esc(x.id) + '">' + esc(x.text.slice(0, 14)) + ' ✕</button>').join('') + '</div>';
        }
      } else if (C.tab === 'draw') {
        h += '<p style="font-size:12px;color:#d1d5db;margin:0 0 6px">Draw directly on the full-screen canvas!</p>';
        h += '<div class="st-swrow">' + ST_COLORS.map((c) => '<button class="st-sw' + (C.drawColor === c ? ' on' : '') + '" style="background:' + c + '" data-drcol="' + c + '"></button>').join('') + '</div>';
        h += '<div class="st-slrow"><label>Brush</label><input type="range" min="2" max="20" value="' + C.drawSize + '" data-ca="drsize"><span>' + C.drawSize + 'px</span></div>';
        h += '<div style="display:flex;gap:8px;margin-top:6px"><button class="st-inp" style="flex:1;margin:0;cursor:pointer;font-weight:700;background:' + (C.drawGlow ? 'rgba(255,61,110,.3)' : 'rgba(255,255,255,.08)') + '" data-ca="drglow">Neon: ' + (C.drawGlow ? 'ON' : 'OFF') + '</button><button class="st-inp" style="flex:1;margin:0;cursor:pointer;font-weight:700" data-ca="drundo">Undo</button><button class="st-inp" style="flex:1;margin:0;cursor:pointer;font-weight:700" data-ca="drclear">Clear</button></div>';
      }
      return h;
    }

    function render() {
      const flt = stFilterCss(C.filterId, C.filterIntensity, C.adj);
      let mediaHtml = '';
      if (C.mediaKind === 'gradient') mediaHtml = '<div class="st-media" style="background:' + esc(C.gradientCss) + ';filter:' + flt + '"></div>';
      else if (C.mediaKind === 'video') {
        if (C.vs.fit === 'contain') mediaHtml += '<video class="st-vbg" src="' + esc(C.mediaDataUrl) + '" autoplay loop muted playsinline webkit-playsinline aria-hidden="true"></video>';
        mediaHtml += '<video class="st-media' + stMediaCls(C.vs) + '" src="' + esc(C.mediaDataUrl) + '" autoplay loop playsinline webkit-playsinline ' + (C.vs.muteOriginal ? 'muted' : '') + ' style="filter:' + flt + '"></video>';
      } else mediaHtml = '<img class="st-media" src="' + esc(C.mediaDataUrl) + '" alt="" style="filter:' + flt + '">';

      const audLabel = C.audience === 'close_friends' ? '★ Close' : C.audience === 'friends' ? 'Friends' : 'Everyone';
      const rail = [
        ['music', '♪', 'Music'],
        ['video', C.mediaKind === 'video' ? '🎬' : '▢', C.mediaKind === 'video' ? 'Video' : 'Frame'],
        ['text', 'Aa', 'Text'],
        ['stickers', '✦', 'Stick'],
        ['filters', '◉', 'Filter'],
        ['adjust', '◐', 'Tune'],
        ['draw', '✎', 'Draw'],
      ];
      let h = '<div class="st-ov-bg" style="' + (C.mediaKind === 'image' && C.mediaDataUrl ? 'background-image:url(\'' + esc(C.mediaDataUrl) + '\')' : 'background:' + esc(C.gradientCss)) + '"></div>';
      h += '<div class="st-stage-wrap"><div class="st-canvas' + stFrameCls(C.frameStyle) + '">';
      h += mediaHtml;
      if (C.adj.warmth > 0) h += '<div class="st-warm" style="opacity:' + (C.adj.warmth / 100 * 0.48) + '"></div>';
      if (C.adj.vignette > 0) h += '<div class="st-vig" style="background:radial-gradient(circle,transparent 35%,rgba(0,0,0,' + (C.adj.vignette / 100 * 0.8) + ') 100%)"></div>';
      h += stRenderOverlays({ textOverlays: C.textOverlays, drawPaths: C.tab === 'draw' ? [] : C.drawPaths });
      C.stickers.forEach((stk) => { h += stStickerHtml(stk, null, false); });
      if (C.tab !== 'music') h += stMusicWidgetHtml(C.music, { inCreator: true, paused: !C.previewPlaying });
      if (C.caption && !C.tab) h += '<div class="st-cap">' + esc(C.caption) + '</div>';
      if (C.tab === 'draw') h += '<canvas class="st-draw-cv" id="stDrawCv"></canvas>';

      // Floating Instagram-style top bar with 1-tap video original audio mute toggle
      h += '<div class="st-chdr"><button class="st-ib" data-ca="close" aria-label="Close">' + ic('close', 20) + '</button><div class="st-ctools">' +
        (C.mediaKind === 'video' ? '<button type="button" class="st-aud-pill' + (C.vs.muteOriginal ? ' muted' : '') + '" data-ca="vmute" aria-label="Toggle video sound">' + (C.vs.muteOriginal ? '🔇 Muted' : '🔊 Sound ON') + '</button>' : '') +
        '<button data-ca="upload">' + bic('camera', 17) + ' Photo / Video</button></div></div>';

      // Floating right vertical tool rail
      h += '<div class="st-rail">' + rail.map((r) => '<button data-ctab="' + r[0] + '" class="' + (C.tab === r[0] ? 'on' : '') + '" aria-label="' + r[2] + '">' + r[1] + '<span>' + r[2] + '</span></button>').join('') + '</div>';

      // Slide-up frosted glass drawer (only shown when a tool is active)
      if (C.tab) h += '<div class="st-drawer">' + drawerHtml() + '</div>';

      // Floating bottom share bar
      h += '<div class="st-cfoot">';
      h += '<button class="aud' + (C.audience === 'close_friends' ? ' cf' : '') + '" data-ca="aud">' + audLabel + '</button>';
      h += '<input class="st-inp" style="margin:0;flex:1;min-width:0;padding:8px 12px;border-radius:99px" id="stCapIn" maxlength="160" placeholder="Add caption…" value="' + esc(C.caption) + '">';
      h += '<button class="share" data-ca="post"' + (C.posting ? ' disabled' : '') + '>' + (C.posting ? 'Sharing…' : 'Share') + '</button>';
      h += '</div></div></div>';

      el.innerHTML = '';
      el.appendChild(fileIn);
      el.insertAdjacentHTML('beforeend', h);
      syncCreatorVideoAudio();
      const cvd = el.querySelector('video.st-media');
      if (cvd) {
        cvd.addEventListener('timeupdate', () => {
          const endT = C.vs.trimEnd > C.vs.trimStart ? C.vs.trimEnd : 0;
          if (endT > 0 && cvd.currentTime >= endT) {
            try { cvd.currentTime = C.vs.trimStart || 0; } catch (e) {}
          }
        });
      }
      bindCreator();
      if (C.tab === 'draw') setupDrawCanvas();
    }

    function bindCreator() {
      const cap = el.querySelector('#stCapIn');
      if (cap) cap.addEventListener('input', () => { C.caption = cap.value; });
      const lyr = el.querySelector('#stLyricIn');
      if (lyr && C.music) lyr.addEventListener('input', () => { C.music.lyricsLine = lyr.value; });
      const txi = el.querySelector('#stTxIn');
      if (txi) txi.addEventListener('input', () => { C.txDraft.text = txi.value; });

      el.querySelectorAll('[data-ctab]').forEach((b) => b.addEventListener('click', () => {
        const next = b.dataset.ctab;
        C.tab = (C.tab === next) ? '' : next;
        render();
        if (C.tab === 'music' && !C.musicResults.length && !C.musicLoading && !C.musicQuery) {
          doMusicSearch('Trending song');
        }
      }));
      el.querySelectorAll('[data-mood]').forEach((b) => b.addEventListener('click', () => { doMusicSearch(b.dataset.mood); }));
      el.querySelectorAll('[data-grad]').forEach((b) => b.addEventListener('click', () => { C.mediaKind = 'gradient'; C.mediaDataUrl = ''; C.gradientCss = ST_GRADS[Number(b.dataset.grad)]; render(); }));
      el.querySelectorAll('[data-flt]').forEach((b) => b.addEventListener('click', () => { C.filterId = b.dataset.flt; render(); }));
      const syncPreviewFilter = () => {
        const media = el.querySelector('.st-canvas .st-media');
        if (media) media.style.filter = stFilterCss(C.filterId, C.filterIntensity, C.adj);
        const wm = el.querySelector('.st-canvas .st-warm');
        if (wm) wm.style.opacity = String((C.adj.warmth || 0) / 100 * 0.48);
        const vg = el.querySelector('.st-canvas .st-vig');
        if (vg) vg.style.background = 'radial-gradient(circle,transparent 35%,rgba(0,0,0,' + ((C.adj.vignette || 0) / 100 * 0.8) + ') 100%)';
      };
      el.querySelectorAll('[data-adj]').forEach((r) => r.addEventListener('input', () => {
        C.adj[r.dataset.adj] = Number(r.value);
        const sp = r.parentElement && r.parentElement.querySelector('span');
        if (sp) sp.textContent = String(r.value);
        syncPreviewFilter();
      }));
      el.querySelectorAll('[data-mus]').forEach((r) => {
        r.addEventListener('input', () => {
          if (!C.music) return;
          const k = r.dataset.mus;
          C.music[k] = k === 'volume' ? Number(r.value) / 100 : Number(r.value);
          if (k === 'volume') {
            ST.auVol = Math.max(0, Math.min(1, Number(r.value) / 100));
            stAudioSyncVol();
          }
          const sp = r.parentElement && r.parentElement.querySelector('span');
          if (sp) sp.textContent = k === 'volume' ? r.value + '%' : k === 'startSec' ? stFmtDur(r.value) || '0:00' : r.value + 's';
        });
        r.addEventListener('change', () => {
          if (!C.music) return;
          const k = r.dataset.mus;
          if ((k === 'startSec' || k === 'durationSec') && C.previewPlaying) {
            ST.auStart = Math.max(0, Number(C.music.startSec) || 0);
            ST.auEnd = ST.auStart + Math.max(5, Math.min(30, Number(C.music.durationSec) || 15));
            if (k === 'startSec') stAudioSeekStart();
          }
        });
      });
      el.querySelectorAll('[data-mstyle]').forEach((b) => b.addEventListener('click', () => { if (C.music) { C.music.style = b.dataset.mstyle; render(); } }));
      el.querySelectorAll('[data-vspd]').forEach((b) => b.addEventListener('click', () => { C.vs.speed = Number(b.dataset.vspd) || 1; syncCreatorVideoAudio(); render(); }));
      el.querySelectorAll('[data-vfit]').forEach((b) => b.addEventListener('click', () => { C.vs.fit = b.dataset.vfit === 'contain' ? 'contain' : 'cover'; render(); }));
      el.querySelectorAll('[data-frame]').forEach((b) => b.addEventListener('click', () => { C.frameStyle = b.dataset.frame; render(); }));
      el.querySelectorAll('[data-empick]').forEach((b) => b.addEventListener('click', () => { C.emojiPick = b.dataset.empick; render(); }));
      el.querySelectorAll('[data-vs]').forEach((r) => {
        r.addEventListener('input', () => {
          const k = r.dataset.vs;
          const sp = r.parentElement && r.parentElement.querySelector('span');
          if (k === 'originalVolume') {
            const val = Number(r.value) / 100;
            C.vs.originalVolume = val;
            C.vs.muteOriginal = val <= 0;
            syncCreatorVideoAudio();
            if (sp) sp.textContent = C.vs.muteOriginal ? 'Muted' : r.value + '%';
            const topP = el.querySelector('.st-chdr [data-ca="vmute"]');
            if (topP) { topP.classList.toggle('muted', C.vs.muteOriginal); topP.textContent = C.vs.muteOriginal ? '🔇 Muted' : '🔊 Sound ON'; }
            const mxB = el.querySelector('.st-mix-box [data-ca="vmute"]');
            if (mxB) { mxB.classList.toggle('on', C.vs.muteOriginal); mxB.classList.toggle('ok', !C.vs.muteOriginal); mxB.textContent = C.vs.muteOriginal ? '🔇 Muted (Song Only)' : '🔊 Sound ON'; }
          } else if (k === 'trimStart') {
            C.vs.trimStart = Number(r.value) || 0;
            if (C.vs.trimEnd > 0 && C.vs.trimEnd <= C.vs.trimStart + 1) C.vs.trimEnd = Math.min(120, C.vs.trimStart + 2);
            if (sp) sp.textContent = stFmtDur(C.vs.trimStart) || '0:00';
            const cvd = el.querySelector('video.st-media');
            if (cvd) { try { cvd.currentTime = C.vs.trimStart; } catch (e) {} }
          } else if (k === 'trimEnd') {
            C.vs.trimEnd = Math.max((C.vs.trimStart || 0) + 2, Number(r.value) || 10);
            if (sp) sp.textContent = stFmtDur(C.vs.trimEnd) || (C.vs.trimEnd + 's');
          }
        });
      });
      el.querySelectorAll('[data-stkind]').forEach((b) => b.addEventListener('click', () => { C.stkMode = b.dataset.stkind; render(); }));
      el.querySelectorAll('[data-txcol]').forEach((b) => b.addEventListener('click', () => { C.txDraft.color = b.dataset.txcol; render(); }));
      el.querySelectorAll('[data-txbg]').forEach((b) => b.addEventListener('click', () => { C.txDraft.bg = b.dataset.txbg; render(); }));
      el.querySelectorAll('[data-drcol]').forEach((b) => b.addEventListener('click', () => { C.drawColor = b.dataset.drcol; render(); }));
      el.querySelectorAll('[data-rmstk]').forEach((b) => b.addEventListener('click', () => { C.stickers = C.stickers.filter((x) => x.id !== b.dataset.rmstk); render(); }));
      el.querySelectorAll('[data-rmtx]').forEach((b) => b.addEventListener('click', () => { C.textOverlays = C.textOverlays.filter((x) => x.id !== b.dataset.rmtx); render(); }));

      el.querySelectorAll('[data-mprevrow]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tid = btn.dataset.mprevrow;
        const t = C.musicResults.find((x) => x.id === tid);
        if (!t) return;
        if (C.previewPlaying && C.previewId === tid) {
          previewMusicObj(null);
          render();
          return;
        }
        const dur = stParseDurSec(t.duration);
        C.musicMaxDur = dur > 20 ? dur : 180;
        const tempM = { trackId: tid, title: t.title, artist: t.channel || t.author || 'Story Music', startSec: 0, durationSec: 15, volume: C.music ? C.music.volume : 0.78, muted: false, style: C.music ? C.music.style : 'card', lyricsLine: '' };
        C.music = tempM;
        render();
        previewMusicObj(tempM);
      }));

      el.querySelectorAll('[data-mpick]').forEach((row) => row.addEventListener('click', () => {
        const t = C.musicResults.find((x) => x.id === row.dataset.mpick);
        if (!t) return;
        const dur = stParseDurSec(t.duration);
        C.musicMaxDur = dur > 20 ? dur : 180;
        C.music = { trackId: t.id, title: t.title, artist: t.channel || t.author || 'Story Music', startSec: 0, durationSec: 15, volume: (C.music ? C.music.volume : 0.78), muted: false, style: (C.music && C.music.style) || 'card', lyricsLine: (C.music && C.music.lyricsLine) || '' };
        if (C.mediaKind === 'video' && !C.vs.muteOriginal) {
          toast('Music added to video story! Tap "Sound ON" to mute original audio if desired.');
        } else {
          toast('Music added to story!');
        }
        render();
        previewMusicObj(C.music);
      }));

      el.querySelectorAll('[data-ca]').forEach((b) => {
        const ev = b.tagName === 'INPUT' ? 'input' : 'click';
        b.addEventListener(ev, async () => {
          const a = b.dataset.ca;
          if (a === 'close') closeStoryCreator();
          else if (a === 'hidedrawer') { C.tab = ''; render(); }
          else if (a === 'upload') fileIn.click();
          else if (a === 'vmute') {
            C.vs.muteOriginal = !C.vs.muteOriginal;
            if (!C.vs.muteOriginal && C.vs.originalVolume <= 0) C.vs.originalVolume = 1;
            syncCreatorVideoAudio();
            render();
          } else if (a === 'vmirror') { C.vs.mirror = !C.vs.mirror; syncCreatorVideoAudio(); render(); }
          else if (a === 'stdur') { C.durationSec = Math.max(5, Math.min(30, Number(b.value) || 8)); const sp = b.parentElement && b.parentElement.querySelector('span'); if (sp) sp.textContent = C.durationSec + 's'; }
          else if (a === 'emsize') { C.emojiSize = Number(b.value) || 60; const sp = b.parentElement && b.parentElement.querySelector('span'); if (sp) sp.textContent = C.emojiSize + 'px'; }
          else if (a === 'intensity') { C.filterIntensity = Number(b.value); const sp = b.parentElement && b.parentElement.querySelector('span'); if (sp) sp.textContent = b.value + '%'; syncPreviewFilter(); }
          else if (a === 'txsize') { C.txDraft.size = Number(b.value); const sp = b.parentElement && b.parentElement.querySelector('span'); if (sp) sp.textContent = b.value + 'px'; }
          else if (a === 'drsize') { C.drawSize = Number(b.value); const sp = b.parentElement && b.parentElement.querySelector('span'); if (sp) sp.textContent = b.value + 'px'; }
          else if (a === 'drglow') { C.drawGlow = !C.drawGlow; render(); }
          else if (a === 'drundo') { C.drawPaths.pop(); render(); }
          else if (a === 'drclear') { C.drawPaths = []; render(); }
          else if (a === 'resetadj') { C.adj = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0, blur: 0 }; render(); }
          else if (a === 'aud') {
            C.audience = C.audience === 'everyone' ? 'friends' : C.audience === 'friends' ? 'close_friends' : 'everyone';
            render();
          } else if (a === 'msearch') {
            const q = (el.querySelector('#stMusicQ') || {}).value || '';
            doMusicSearch(q);
          } else if (a === 'mprev') {
            if (C.previewPlaying) { previewMusicObj(null); render(); }
            else if (C.music) { previewMusicObj(C.music); b.textContent = 'Stop'; }
          } else if (a === 'mrm') { previewMusicObj(null); C.music = null; render(); }
          else if (a === 'addtx') {
            if (!C.txDraft.text.trim()) return toast('Enter some text first');
            C.textOverlays.push({ id: 'tx_' + Date.now(), text: C.txDraft.text.trim(), color: C.txDraft.color, bg: C.txDraft.bg, font: 'bold', size: C.txDraft.size, x: 50, y: 26 + (C.textOverlays.length % 3) * 14 });
            C.txDraft.text = '';
            C.tab = '';
            render();
          } else if (a === 'addstk') {
            const id = 'stk_' + Date.now();
            const y = 44 + (C.stickers.length % 3) * 10;
            if (C.stkMode === 'emoji') {
              C.stickers.push({ id, kind: 'emoji', emoji: C.emojiPick || '🔥', size: C.emojiSize || 60, x: 50, y });
            } else if (C.stkMode === 'poll') {
              const q = (el.querySelector('#stP_q') || {}).value || 'Vote now!';
              const o0 = (el.querySelector('#stP_a') || {}).value || 'Yes';
              const o1 = (el.querySelector('#stP_b') || {}).value || 'No';
              C.stickers.push({ id, kind: 'poll', question: q.trim() || 'Vote now!', options: [o0.trim() || 'Yes', o1.trim() || 'No'], votes: {}, x: 50, y });
            } else if (C.stkMode === 'question') {
              const pr = (el.querySelector('#stQ_p') || {}).value || 'Ask me anything';
              C.stickers.push({ id, kind: 'question', prompt: pr.trim() || 'Ask me anything', answers: [], x: 50, y });
            } else if (C.stkMode === 'slider') {
              const pr = (el.querySelector('#stSl_p') || {}).value || 'Rate this vibe';
              const em = (el.querySelector('#stSl_e') || {}).value || '🔥';
              C.stickers.push({ id, kind: 'slider', prompt: pr.trim() || 'Rate this vibe', emoji: em.trim() || '🔥', votes: {}, x: 50, y });
            } else if (C.stkMode === 'quiz') {
              const q = (el.querySelector('#stQz_q') || {}).value || 'Guess!';
              const opts = [0, 1, 2, 3].map((i) => ((el.querySelector('#stQz_' + i) || {}).value || '').trim()).filter(Boolean);
              if (opts.length < 2) return toast('Enter at least 2 quiz options');
              C.stickers.push({ id, kind: 'quiz', question: q.trim(), options: opts, correctIndex: 0, votes: {}, x: 50, y });
            } else {
              const val = ((el.querySelector('#stLb_v') || {}).value || '').trim();
              if (!val) return toast('Enter a value first');
              C.stickers.push({ id, kind: C.stkMode, label: val, x: 50, y });
            }
            C.tab = '';
            render();
          } else if (a === 'post') {
            if (C.posting) return;
            C.posting = true; render();
            try {
              const musicPayload = C.music ? {
                trackId: C.music.trackId,
                title: C.music.title,
                artist: C.music.artist || 'Story Music',
                startSec: Math.max(0, Math.round(Number(C.music.startSec) || 0)),
                durationSec: Math.max(5, Math.min(30, Math.round(Number(C.music.durationSec) || 15))),
                volume: Math.max(0, Math.min(1, Number(C.music.volume ?? 0.78))),
                muted: !!C.music.muted,
                style: C.music.style || 'card',
                lyricsLine: String(C.music.lyricsLine || '').slice(0, 70),
              } : null;
              const finalDur = C.mediaKind === 'video'
                ? Math.max(5, Math.min(30, Math.round(Number(C.durationSec) || (musicPayload ? musicPayload.durationSec : 15))))
                : (musicPayload ? musicPayload.durationSec : Math.max(5, Math.min(30, Math.round(Number(C.durationSec) || 8))));
              await stApi('/api/stories/create', {
                mediaKind: C.mediaKind,
                mediaDataUrl: C.mediaKind === 'gradient' ? null : C.mediaDataUrl,
                gradientCss: C.mediaKind === 'gradient' ? C.gradientCss : null,
                caption: C.caption,
                filterId: C.filterId,
                filterIntensity: C.filterIntensity,
                adjustments: C.adj,
                frameStyle: C.frameStyle,
                videoSettings: C.vs,
                music: musicPayload,
                stickers: C.stickers,
                textOverlays: C.textOverlays,
                drawPaths: C.drawPaths,
                audience: C.audience,
                durationSec: finalDur,
              });
              toast('Story shared!');
              closeStoryCreator();
              await stLoadFeed();
            } catch (err) {
              C.posting = false;
              toast(err.message);
              render();
            }
          }
        });
      });

      const mq = el.querySelector('#stMusicQ');
      if (mq) {
        mq.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            clearTimeout(C.musicSearchTimer);
            doMusicSearch(mq.value);
          }
        });
        mq.addEventListener('input', () => {
          C.musicQuery = mq.value;
          clearTimeout(C.musicSearchTimer);
        });
      }
    }

    render();
  }

  // ---------- CLOSE FRIENDS MANAGER ----------
  async function openCloseFriends() {
    let data = { users: [] };
    try { data = await stApi('/api/stories/friends'); } catch (e) { return toast(e.message); }
    const cf = new Set(data.closeFriends || []);
    const renderBody = () => {
      if (!data.users.length) return '<div class="empty">No users found yet. Add friends in Messages first!</div>';
      return data.users.map((u) => '<div class="st-cfr"><div class="av" style="' + (u.avatar ? '' : stAvatarBg(u)) + '">' + stAvatarInner(u) + '</div><div style="flex:1;min-width:0"><b>' + esc(u.displayName) + '</b><br><small style="color:var(--mu)">@' + esc(u.username) + (u.isFriend ? ' · Friend' : '') + '</small></div><button data-cftog="' + esc(u.username) + '" class="' + (cf.has(u.username) ? 'on' : '') + '">' + (cf.has(u.username) ? '★ Close' : '+ Add') + '</button></div>').join('');
    };
    const w = sheet('<h3>Close Friends</h3><div id="stCFList">' + renderBody() + '</div><div class="acts"><button class="btn pri" data-stclose="1">Done</button></div>');
    const cb = w.querySelector('[data-stclose]'); if (cb) cb.addEventListener('click', () => w._forceClose());
    const bind = () => {
      w.querySelectorAll('[data-cftog]').forEach((b) => b.addEventListener('click', async () => {
        const u = b.dataset.cftog;
        const remove = cf.has(u);
        try {
          const j = await stApi('/api/stories/close-friends', { username: u, remove });
          cf.clear(); (j.closeFriends || []).forEach((x) => cf.add(x));
          const list = w.querySelector('#stCFList'); if (list) { list.innerHTML = renderBody(); bind(); }
        } catch (err) { toast(err.message); }
      }));
    };
    bind();
  }

  // ---------- STORY ARCHIVE ----------
  async function openStoryArchive() {
    let data = { stories: [] };
    try { data = await stApi('/api/stories/archive'); } catch (e) { return toast(e.message); }
    const list = data.stories || [];
    const inner = !list.length
      ? '<div class="empty">No stories yet. Share your first story!</div>'
      : '<div class="st-arch-grid">' + list.map((s, i) => {
          const pv = s.mediaKind === 'gradient'
            ? '<div style="width:100%;height:100%;background:' + esc(s.gradientCss || ST_GRADS[0]) + '"></div>'
            : s.mediaKind === 'video'
              ? '<video src="' + esc(s.mediaUrl) + '" muted playsinline></video>'
              : '<img src="' + esc(s.mediaUrl) + '" alt="">';
          return '<div class="st-arch-tile" data-aridx="' + i + '">' + pv + '<span>' + esc(new Date(s.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })) + ' · ' + (s.viewerCount || 0) + '👁</span></div>';
        }).join('') + '</div>';
    const w = sheet('<h3>Story Archive</h3>' + inner + '<div class="acts"><button class="btn pri" data-stclose="1">Close</button></div>');
    const cb = w.querySelector('[data-stclose]'); if (cb) cb.addEventListener('click', () => w._forceClose());
    w.querySelectorAll('[data-aridx]').forEach((tile) => tile.addEventListener('click', () => {
      const s = list[Number(tile.dataset.aridx)];
      if (!s) return;
      if (w._forceClose) w._forceClose();
      openStoryViewer(0, 0, {
        username: s.username,
        displayName: s.displayName,
        avatar: s.avatar,
        isSelf: true,
        stories: [s],
      });
    }));
  }
  // ==================== END STORIES CLIENT ====================

  function init() {
    applyPrefs(); fitApp(); history.replaceState({ l: 0 }, '');
    A.defaultPlaybackRate = S.ps.speed; A.playbackRate = S.ps.speed; A.autoPictureInPicture = true;
    applyPitch(); applyFilter(); applyAudioRouting();
    if (USE_YT_PLAYER && navigator.onLine) { try { loadYtApi().catch(() => {}); } catch (e) {} }
    const icons = { home: 'home', shorts: 'shorts', lib: 'lib', chat: 'chat', games: 'dice', me: 'person' };
    $$('.nav').forEach((b) => { b.querySelector('.i').innerHTML = ic(icons[b.dataset.tab], 24); });
    $$('[data-pp]').forEach((b) => { if (!b.querySelector('.ppi')) b.insertAdjacentHTML('afterbegin', '<span class="ppi"></span>'); });
    $('#mini [data-x=next]').innerHTML = ic('next', 24); $('#mini [data-x=stop]').innerHTML = ic('close', 22);
    $('#pop [data-x=prev]').innerHTML = ic('prev', 18); $('#pop [data-x=next]').innerHTML = ic('next', 18); $('#pop [data-x=stop]').innerHTML = ic('close', 18);
    (function vpopInit() {
      const vp = $('#vpop'); if (!vp) return;
      vp.querySelector('[data-x=vpopexpand]').innerHTML = ic('fs', 16);
      vp.querySelector('[data-x=vpopaudio]').innerHTML = ic('eq', 16);
      vp.querySelector('[data-x=vpopclose]').innerHTML = ic('close', 16);
      const vpPrev = vp.querySelector('.vp-mid [data-x=prev]'); if (vpPrev) vpPrev.innerHTML = ic('prev', 18);
      const vpNext = vp.querySelector('.vp-mid [data-x=next]'); if (vpNext) vpNext.innerHTML = ic('next', 18);
      const pos = LS.get('at_vpop', null);
      const place = (x, y) => {
        const w = vp.offsetWidth || 248, h = vp.offsetHeight || 140;
        x = Math.max(6, Math.min(innerWidth - w - 6, x));
        y = Math.max(6, Math.min(innerHeight - h - 6, y));
        vp.style.left = x + 'px'; vp.style.top = y + 'px'; vp.style.right = 'auto'; vp.style.bottom = 'auto';
        if (S.useYt && S.inVPop) syncYtBox();
      };
      if (pos && Array.isArray(pos) && pos.length === 2) place(pos[0], pos[1]);
      else { vp.style.right = '10px'; vp.style.bottom = 'calc(env(safe-area-inset-bottom,0px) + 74px)'; }
      let d = null;
      vp.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        const r = vp.getBoundingClientRect();
        d = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false };
        try { vp.setPointerCapture(e.pointerId); } catch (er) {}
      });
      vp.addEventListener('pointermove', (e) => {
        if (!d) return;
        if (Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) > 6) d.moved = true;
        if (d.moved) place(e.clientX - d.dx, e.clientY - d.dy);
      });
      const end = () => {
        if (!d) return;
        const moved = d.moved;
        if (moved) { const r = vp.getBoundingClientRect(); LS.set('at_vpop', [r.left, r.top]); }
        else { vp.classList.toggle('ctl'); if (vp.classList.contains('ctl')) armVPopHide(); }
        d = null;
      };
      vp.addEventListener('pointerup', end); vp.addEventListener('pointercancel', end);
      vp.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) closeVPop(true); });
      window.addEventListener('resize', () => {
        if (!S.inVPop || document.documentElement.classList.contains('pip-only-video')) return;
        const r = vp.getBoundingClientRect();
        place(r.left, r.top);
      });
    })();
    const savedSession = LS.get('at_session', null);
    if (savedSession && savedSession.cur && savedSession.cur.id) {
      S.queue = Array.isArray(savedSession.queue) ? savedSession.queue.slice(0, 200) : [savedSession.cur];
      S.qi = Math.max(0, Math.min(S.queue.length - 1, Number(savedSession.qi) || 0));
      S.cur = slim(savedSession.cur);
      if (savedSession.mode === 'audio' || savedSession.mode === 'video') S.mode = savedSession.mode;
      if (savedSession.position > 15) POS[S.cur.id] = Number(savedSession.position);
    }
    setTab('home'); updUI(); updPlayState();
    if (!S.results.length) search(BOOT.homeQuery, true);
    else refreshHomeSilent();
    const initQ = new URLSearchParams(location.search);
    const gStatus = initQ.get('google_status');
    const welcomeBonus = initQ.get('welcome') === 'google_bonus';
    if (gStatus || welcomeBonus) {
      history.replaceState({ l: 0 }, '', '/');
      const gMsgs = {
        bonus: 'Google connected! +1,000 bonus balance added.',
        linked: 'Google account linked successfully.',
        already_linked: 'Your Google account is already linked.',
        taken: 'That Google account is already linked to another user.',
        cancelled: 'Google sign-in was cancelled.',
        state: 'Google session expired. Please try again.',
        not_configured: 'Google sign-in is not configured on the server.',
        config: 'Server public URL is not configured properly.',
        failed: 'Could not connect Google account. Please try again.',
      };
      if (gStatus && gMsgs[gStatus]) setTimeout(() => toast(gMsgs[gStatus]), 450);
    }
    api('/api/profile/me').then((j) => {
      S.meP = j.me;
      renderTop();
      if (S.tab === 'me') renderMe();
      if (welcomeBonus && j.me && j.me.googleBonusEligible) {
        const amt = Number(j.me.googleBonusAmount) || 1000;
        const gSvg = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.0 24.0 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
        sheet(
          '<h3>Claim $' + esc(amt.toLocaleString()) + ' Bonus</h3>' +
          '<p style="margin:6px 0 16px;color:var(--mu);font-size:14px;line-height:1.45">Your new account starts with <b>$0</b> balance. Sign in with Google now to claim your <b>$' + esc(amt.toLocaleString()) + '</b> bonus.</p>' +
          '<a href="/api/auth/google/link" style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:46px;border-radius:12px;background:#fff;color:#111827;border:1px solid #d1d5db;font-weight:600;font-size:14.5px;text-decoration:none;margin-bottom:8px">' + gSvg + '<span>Sign in with Google</span></a>' +
          '<button type="button" data-stclose="1" style="width:100%;height:42px;border-radius:12px;border:0;background:var(--s2);color:var(--tx);font-weight:600;font-size:14px;cursor:pointer">Maybe later</button>'
        );
      }
    }).catch(() => {});
    setTimeout(() => checkAppUpdate(false), 500);
    setTimeout(() => stLoadFeed(), 300);
    setTimeout(() => shPrefetchPreloaded(), 800);
    setTimeout(() => scheduleSyncLibraryCache(), 2500);
    const u = initQ.get('chat');
    if (u !== null) { history.replaceState({ l: 0 }, '', '/'); setTimeout(() => openChat(u || undefined), 300); }
    const deepRaw = initQ.get('open') || initQ.get('url') || initQ.get('play') || initQ.get('v') || initQ.get('vi') || '';
    const deepTxt = !deepRaw ? (String(initQ.get('text') || '').match(/https?:\/\/[^\s<>'"]+/i) || [])[0] || '' : '';
    const deepTarget = (deepRaw || deepTxt).trim();
    if (deepTarget && parseExternalVideoLink(deepTarget)) {
      history.replaceState({ l: 0 }, '', '/');
      setTimeout(() => openSocialLinkInApp(deepTarget), 150);
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      try {
        navigator.serviceWorker.addEventListener('message', (ev) => {
          const msg = ev && ev.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'at-open-chat' && msg.u) {
            openChat(msg.u);
          }
        });
      } catch (e) {}
    }
    if (window.ATOffline && window.ATOffline.mountIndicator) window.ATOffline.mountIndicator();
    if (window.ATOffline && window.ATOffline.getPlaylists) {
      window.ATOffline.getPlaylists('pls').then((cachedPls) => {
        if (Array.isArray(cachedPls) && cachedPls.length && (!S.pls || !S.pls.length)) { S.pls = cachedPls; }
      }).catch(() => {});
    }
    if (window.ATPush && window.ATPush.getStatus) {
      window.ATPush.getStatus().then((st) => { S.pushOn = !!(st && st.enabled); }).catch(() => {});
    }
  }
  init();
}
function buildOgTags(cfg, meta, defaults) {
  cfg = cfg || {};
  meta = meta || {};
  defaults = defaults || {};
  const app = String(cfg.appName || 'SocialTube').trim();
  const title = String(meta.title || cfg.ogTitle || defaults.title || (app + ' — HD Music & Video')).trim();
  const desc = String(meta.description || cfg.ogDescription || defaults.description || ('Listen to HD music, stream videos, and chat with friends on ' + app + '.')).trim();
  const img = String(meta.image || cfg.ogImage || '/og-image.png').trim();
  const safeImg = /^(https?:\/\/|\/)/i.test(img) ? img : '/og-image.png';
  const url = String(meta.url || '').trim();
  const safeUrl = /^https?:\/\//i.test(url) ? url : '';
  const w = Number(meta.width) || (safeImg.includes('/og-image') && meta.isManual ? 1200 : 512);
  const h = Number(meta.height) || (safeImg.includes('/og-image') && meta.isManual ? 630 : 512);
  const card = safeImg.includes('/og-image') && meta.isManual ? 'summary_large_image' : 'summary';
  const tags = [
    `<meta name="description" content="${escHtml(desc)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escHtml(app)}">`,
    `<meta property="og:title" content="${escHtml(title)}">`,
    `<meta property="og:description" content="${escHtml(desc)}">`,
    `<meta property="og:image" content="${escHtml(safeImg)}">`,
    /^https:\/\//i.test(safeImg) ? `<meta property="og:image:secure_url" content="${escHtml(safeImg)}">` : '',
    `<meta property="og:image:width" content="${w}">`,
    `<meta property="og:image:height" content="${h}">`,
    safeUrl ? `<meta property="og:url" content="${escHtml(safeUrl)}">` : '',
    safeUrl ? `<link rel="canonical" href="${escHtml(safeUrl)}">` : '',
    `<link rel="image_src" href="${escHtml(safeImg)}">`,
    `<meta name="twitter:card" content="${card}">`,
    `<meta name="twitter:title" content="${escHtml(title)}">`,
    `<meta name="twitter:description" content="${escHtml(desc)}">`,
    `<meta name="twitter:image" content="${escHtml(safeImg)}">`,
  ].filter(Boolean);
  return tags.join('\n');
}
function renderPage(cfg, user, meta) {
  cfg = cfg || {};
  const app = cfg.appName || 'SocialTube';
  const chips = Array.isArray(cfg.chips) && cfg.chips.length ? cfg.chips.map(String).slice(0, 14) : ['Nasheed', 'Quran recitation', 'Bangla gojol', 'Islamic lecture', 'Bangla song', 'Hindi song', 'Lofi', 'Podcast'];
  const boot = JSON.stringify({
    me: { username: user.username, role: user.role },
    app,
    limit: Math.min(Math.max(Number(cfg.searchLimit) || 25, 5), 50),
    bitrates: Array.isArray(cfg.mp3Bitrates) && cfg.mp3Bitrates.length ? cfg.mp3Bitrates.map(Number).filter(Boolean) : [128, 192, 320],
    homeQuery: String(cfg.homeQuery || 'trending islamic nasheed gojol naat 2025'),
    chips,
    suggestionsEnabled: typeof cfg.suggestions === 'boolean' ? cfg.suggestions : DEFAULT_SUGGESTIONS,
    searchSuggestionsEnabled: typeof cfg.searchSuggestions === 'boolean' ? cfg.searchSuggestions : (typeof cfg.suggestions === 'boolean' ? cfg.suggestions : DEFAULT_SEARCH_SUGGESTIONS),
    icons: SVG_ICONS,
    legal: buildLegalDocs(app),
  }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="dark" data-font="inter">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#000000" data-sync="1">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>${escHtml(app)} — HD Music &amp; Video</title>
${buildOgTags(cfg, meta, { title: app + ' — HD Music & Video', description: 'Stream HD music & videos, share stories, and chat with friends on ' + app + '.' })}
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${FONT_LINK}
${THEME_BOOT}
<style>${BASE_CSS}${APP_CSS}${EMOJI_FONT_CSS}</style>
</head>
<body>
<div id="app">
  <header class="top" id="top"></header>
  <div class="chips" id="chips"></div>
  <main id="views">
    <div id="v-home"></div><div id="v-shorts" class="hide"></div><div id="v-lib" class="hide"></div><div id="v-me" class="hide"></div>
  </main>
  <div id="mini" class="hide">
    <div class="pg"><i></i></div>
    <div class="th" data-x="openfull"><img alt=""></div>
    <div class="mid" data-x="openfull"><b></b><span></span></div>
    <button class="ib pp" data-pp="mini" data-x="toggle" aria-label="Play or pause"></button>
    <button class="ib" data-x="next" aria-label="Next"></button>
    <button class="ib" data-x="stop" aria-label="Close player"></button>
  </div>
  <nav id="nav">
    <button class="nav on" data-tab="home"><span class="i"></span>Home</button>
    <button class="nav" data-tab="shorts"><span class="i"></span>Shorts</button>
    <button class="nav" data-tab="lib"><span class="i"></span>Library</button>
    <button class="nav" data-tab="chat"><span class="i"></span>Chat</button>
    <button class="nav" data-tab="games"><span class="i"></span>Games</button>
    <button class="nav" data-tab="me"><span class="i"></span>You</button>
  </nav>
</div>
<div id="pop"><img alt="" data-x="popexpand"><div class="ttl" data-x="popexpand"></div><button class="ib" data-x="prev" aria-label="Previous"></button><button class="ib pp" data-pp="pop" data-x="toggle" aria-label="Play or pause"></button><button class="ib" data-x="next" aria-label="Next"></button><button class="ib" data-x="stop" aria-label="Turn off audio"></button></div>
<div id="vpop" class="ctl" aria-label="Floating video player"><div class="vp-stage"></div><div class="vp-ctl"><div class="vp-top"><button class="ib vp-b" data-x="vpopexpand" aria-label="Expand video"></button><button class="ib vp-b" data-x="vpopaudio" aria-label="Audio only"></button><button class="ib vp-b" data-x="vpopclose" aria-label="Close popup"></button></div><div class="vp-mid"><button class="ib vp-nav" data-x="prev" aria-label="Previous"></button><button class="ib vp-play pp" data-pp="vpop" data-x="toggle" aria-label="Play or pause"><span class="ppi"></span><i class="spin"></i></button><button class="ib vp-nav" data-x="next" aria-label="Next"></button></div></div><div class="vp-bar"><i></i></div></div>
<div id="toast"></div>
<script defer src="/app-offline.js"></script>
<script defer src="/push-client.js"></script>
<script>(${clientMain.toString()})(${boot});</script>
</body>
</html>`;
}

const LOGIN_CSS = `
html,body{--bg:#b9e1fb;--sf:#ffffff;--s2:#eef2f6;--tx:#111827;--mu:#64748b;--ln:rgba(255,255,255,.9);color-scheme:light;background:#c5e6fc;color:#111827;font-family:"Inter","Hind Siliguri","Noto Sans Bengali",system-ui,-apple-system,sans-serif}
body{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:74px 20px 32px;overflow-x:hidden;overflow-y:auto;position:relative;isolation:isolate;background:linear-gradient(180deg,#8acbf7 0%,#a9d9fa 26%,#cee9fc 52%,#edf7fe 78%,#f7fbff 100%)}
.sky-clouds{position:fixed;inset:0;z-index:-2;pointer-events:none;overflow:hidden;background:radial-gradient(ellipse 65% 42% at 50% 4%,rgba(112,188,242,.55),transparent 65%),radial-gradient(ellipse 52% 28% at 14% 72%,rgba(255,255,255,.92) 0%,rgba(255,255,255,.68) 46%,transparent 76%),radial-gradient(ellipse 38% 24% at 4% 84%,rgba(255,255,255,.98) 0%,rgba(255,255,255,.8) 52%,transparent 80%),radial-gradient(ellipse 58% 30% at 86% 74%,rgba(255,255,255,.94) 0%,rgba(255,255,255,.72) 48%,transparent 78%),radial-gradient(ellipse 42% 26% at 96% 86%,rgba(255,255,255,.98) 0%,rgba(255,255,255,.82) 52%,transparent 80%),radial-gradient(ellipse 44% 26% at 32% 88%,rgba(255,255,255,.96) 0%,rgba(255,255,255,.74) 55%,transparent 82%),radial-gradient(ellipse 48% 28% at 68% 90%,rgba(255,255,255,.97) 0%,rgba(255,255,255,.78) 52%,transparent 80%),radial-gradient(ellipse 80% 24% at 50% 100%,#ffffff 0%,rgba(255,255,255,.92) 58%,transparent 92%)}
.sky-clouds:before,.sky-clouds:after{content:"";position:absolute;border-radius:50%;filter:blur(26px);background:rgba(255,255,255,.74);pointer-events:none}
.sky-clouds:before{width:54vw;height:28vw;min-width:340px;min-height:170px;left:-10vw;bottom:4vh}
.sky-clouds:after{width:56vw;height:30vw;min-width:360px;min-height:180px;right:-12vw;bottom:2vh}
.sky-ring{position:fixed;z-index:-1;pointer-events:none;left:50%;top:58%;transform:translate(-50%,-36%);width:min(820px,118vw);height:min(820px,118vw);border-radius:50%;border:1.5px solid rgba(255,255,255,.76);box-shadow:0 0 0 92px rgba(255,255,255,.045),inset 0 0 90px rgba(255,255,255,.14)}
.sky-ring:after{content:"";position:absolute;inset:78px;border-radius:50%;border:1px solid rgba(255,255,255,.32)}
.lg-brand{position:fixed;top:calc(env(safe-area-inset-top,0px) + 26px);left:calc(env(safe-area-inset-left,0px) + 32px);z-index:5;display:inline-flex;align-items:center;gap:10px;text-decoration:none;color:#0f172a;font-weight:750;font-size:17px;letter-spacing:-.35px}
.lg-brand-ic{width:30px;height:30px;border-radius:9px;background:linear-gradient(180deg,#23262f 0%,#0f1116 100%);display:grid;place-items:center;box-shadow:0 6px 16px rgba(15,23,42,.22),inset 0 1px rgba(255,255,255,.2)}
.card{width:100%;max-width:398px;position:relative;padding:34px 30px 26px;border-radius:28px;background:linear-gradient(180deg,rgba(202,240,253,.92) 0%,rgba(232,246,254,.95) 34%,rgba(255,255,255,.97) 68%,#ffffff 100%);backdrop-filter:blur(22px) saturate(1.15);-webkit-backdrop-filter:blur(22px) saturate(1.15);border:1px solid rgba(255,255,255,.92);box-shadow:0 26px 68px rgba(56,118,176,.16),0 8px 22px rgba(168,122,226,.14),0 1px 0 rgba(255,255,255,.98) inset;color:#111827}
.card:after{content:"";position:absolute;left:18px;right:18px;bottom:-2px;height:4px;border-radius:99px;background:linear-gradient(90deg,rgba(96,214,250,.55),rgba(196,158,248,.52),rgba(244,174,218,.48));filter:blur(6px);z-index:-1;pointer-events:none}
.lg-ico-box{width:56px;height:56px;margin:0 auto 20px;border-radius:16px;background:linear-gradient(180deg,#ffffff 0%,#f0f5f9 100%);border:1px solid rgba(255,255,255,.96);box-shadow:0 12px 26px rgba(24,58,92,.1),0 2px 5px rgba(24,58,92,.05);display:grid;place-items:center;color:#111827}
.lg-title{margin:0;text-align:center;font-size:23px;font-weight:700;letter-spacing:-.5px;color:#0f172a;line-height:1.25}
.lg-sub{margin:8px auto 24px;max-width:290px;text-align:center;font-size:13.2px;line-height:1.48;color:#64748b;font-weight:450}
.lg-fields{display:flex;flex-direction:column;gap:11px}
.lg-inp-wrap{position:relative;display:flex;align-items:center}
.lg-inp-ic{position:absolute;left:14px;width:17px;height:17px;color:#6b7280;pointer-events:none;display:grid;place-items:center}
.lg-inp-ic svg{width:17px;height:17px}
.lg-inp-wrap input{display:block;width:100%;height:46px;margin:0;padding:0 14px 0 42px;border-radius:12px;border:1px solid transparent;background:#eef1f5;color:#0f172a;outline:0;font-size:14.2px;font-weight:450;transition:background .16s,border-color .16s,box-shadow .16s}
.lg-inp-wrap input::placeholder{color:#8c96a6}
.lg-inp-wrap input:focus{background:#ffffff;border-color:#cbd5e1;box-shadow:0 0 0 3.5px rgba(56,189,248,.18)}
.lg-inp-wrap.has-r input{padding-right:42px}
.lg-eye{position:absolute;right:8px;width:32px;height:32px;border:0;background:transparent;color:#6b7280;border-radius:8px;cursor:pointer;display:grid;place-items:center;padding:0;transition:background .15s,color .15s}
.lg-eye:hover{background:rgba(15,23,42,.06);color:#0f172a}
.lg-eye svg{width:17px;height:17px}
.lg-meta-row{display:flex;justify-content:flex-end;margin:8px 0 0}
.lg-forgot{background:transparent;border:0;padding:2px 2px;font-size:12.5px;font-weight:550;color:#1f2937;cursor:pointer;transition:opacity .15s}
.lg-forgot:hover{opacity:.72;text-decoration:underline}
.err{min-height:18px;margin:8px 0 4px;text-align:center;font-size:12.5px;font-weight:500;color:#dc2626;line-height:1.4}
.err.info{color:#0369a1}
.go{width:100%;height:46px;margin-top:6px;padding:0 16px;border:0;border-radius:12px;background:linear-gradient(180deg,#2e323e 0%,#141720 100%);color:#ffffff;font-weight:600;font-size:14.5px;letter-spacing:-.1px;cursor:pointer;box-shadow:0 10px 22px rgba(17,24,39,.2),inset 0 1px rgba(255,255,255,.14);transition:transform .12s,box-shadow .16s,opacity .16s}
.go:hover{box-shadow:0 14px 28px rgba(17,24,39,.26),inset 0 1px rgba(255,255,255,.18);filter:brightness(1.04)}
.go:active{transform:scale(.986)}
.go:disabled{opacity:.6;cursor:not-allowed}
.lg-div{display:flex;align-items:center;gap:12px;margin:20px 0 16px;color:#6b7280;font-size:12px;font-weight:500}
.lg-div:before,.lg-div:after{content:"";flex:1;height:1px;background-image:radial-gradient(circle,#cbd5e1 1px,transparent 1px);background-size:6px 1px;background-repeat:repeat-x;background-position:center}
.lg-socials{display:flex;flex-direction:column;gap:10px}
.soc-btn{width:100%;height:46px;border-radius:12px;background:#ffffff;border:1px solid #e7ebf2;display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:0 16px;color:#111827;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;box-shadow:0 2px 6px rgba(15,23,42,.04);transition:transform .12s,border-color .15s,box-shadow .15s,background .15s}
.soc-btn:hover{border-color:#d2dae6;background:#f9fbfd;box-shadow:0 5px 14px rgba(15,23,42,.08);transform:translateY(-1px)}
.soc-btn:active{transform:scale(.97)}
.soc-btn svg{width:20px;height:20px;display:block;flex:none}
.lg-switch{margin:18px 0 0;text-align:center;font-size:12.6px;color:#64748b}
.lg-switch button{background:transparent;border:0;padding:0 2px;font-size:12.6px;font-weight:650;color:#111827;cursor:pointer}
.lg-switch button:hover{text-decoration:underline}
.lg-hide{display:none!important}
.lg-legal-bg{position:fixed;inset:0;z-index:999;background:rgba(15,23,42,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:16px}
.lg-legal-bg.on{display:flex}
.lg-legal-card{width:100%;max-width:600px;max-height:84vh;display:flex;flex-direction:column;background:rgba(255,255,255,.97);color:#0f172a;border:1px solid rgba(15,23,42,.08);border-radius:24px;box-shadow:0 28px 70px rgba(15,23,42,.28);overflow:hidden}
.lg-legal-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px 12px;border-bottom:1px solid #e2e8f0}
.lg-legal-hd h2{margin:0;font-size:18px;font-weight:750;letter-spacing:-.2px;color:#0f172a}
.lg-legal-hd small{display:block;font-size:12px;color:#64748b;margin-top:2px}
.lg-legal-x{width:34px;height:34px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;color:#334155;font-size:20px;line-height:1;display:grid;place-items:center;cursor:pointer;flex:none}
.lg-legal-x:hover{background:#eef2f7;color:#0f172a}
.lg-legal-tabs{display:flex;gap:8px;padding:12px 20px 0}
.lg-legal-tabs button{flex:1;height:36px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;color:#475569;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.lg-legal-tabs button.on{background:#111827;color:#fff;border-color:#111827}
.lg-legal-bd{padding:14px 20px 18px;overflow-y:auto;overscroll-behavior:contain;line-height:1.6}
.lg-legal-bd h4{margin:14px 0 4px;font-size:14px;font-weight:700;color:#0f172a}
.lg-legal-bd h4:first-child{margin-top:0}
.lg-legal-bd p{margin:0;font-size:13px;color:#475569}
.lg-legal-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:12.5px}
.lg-legal-ft a{color:#0284c7;font-weight:600;text-decoration:none}
.lg-legal-ft a:hover{text-decoration:underline}
.lg-legal-ft button{height:34px;padding:0 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:600;font-size:12.5px;cursor:pointer}
@media(max-width:480px){.lg-legal-bg{align-items:flex-end;padding:0}.lg-legal-card{max-height:88vh;border-radius:24px 24px 0 0}}
@media(max-width:480px){body{padding:92px 20px 28px}.lg-brand{position:absolute;top:calc(env(safe-area-inset-top,0px) + 28px);left:calc(env(safe-area-inset-left,0px) + 32px);font-size:16px}.card{padding:30px 22px 24px;border-radius:26px}.sky-ring{width:140vw;height:140vw}}
`;

function buildLegalDocs(appName) {
  const app = String(appName || 'SocialTube').trim() || 'SocialTube';
  return {
    updated: 'December 2026',
    terms: [
      { h: '1. Acceptance of Terms', p: 'By creating an account, signing in, or using ' + app + ', you agree to these Terms of Service and our Privacy Policy. If you do not agree with these terms, please stop using the service.' },
      { h: '2. Accounts & Security', p: 'You may sign in using a username and password or supported OAuth providers such as Google. You are responsible for keeping your password confidential and for all activity that happens under your account.' },
      { h: '3. Platform Features', p: app + ' provides real-time messaging, group chats, voice notes, stickers, GIFs, Stories with Close Friends, HD music and video streaming, Shorts, offline saving tools, and built-in mini-games such as Ludo and Sky Militia.' },
      { h: '4. Acceptable Use', p: 'Do not use ' + app + ' to share illegal, harmful, abusive, harassing, hateful, misleading, or sexually explicit content. Spamming, impersonating other users, attempting to bypass security, scraping data, or disrupting servers is strictly prohibited.' },
      { h: '5. User Content', p: 'You retain ownership of the messages, photos, videos, avatars, custom stickers, and stories you submit. By posting or sending content, you grant ' + app + ' a limited license to host, process, and deliver it solely to operate the features you choose to use.' },
      { h: '6. Third-Party Content & Links', p: 'Music, videos, Shorts, external links, GIFs, and stickers may be served by third-party platforms such as YouTube or external media hosts. Those services operate under their own terms and availability, and ' + app + ' is not responsible for third-party content or outages.' },
      { h: '7. Virtual Balance & Games', p: 'Any in-app balance, rewards, or sign-up bonuses shown in ' + app + ' are virtual items for entertainment and mini-games only. They have no real-world monetary value and cannot be exchanged for cash.' },
      { h: '8. Moderation & Termination', p: 'Administrators may remove violating content, reset access, or suspend and ban accounts that break these Terms or put other users or the service at risk.' },
      { h: '9. Changes & Disclaimers', p: app + ' is provided on an "as is" and "as available" basis without warranties of uninterrupted availability. We may update features or these Terms from time to time; continuing to use ' + app + ' after updates means you accept the revised Terms.' },
    ],
    privacy: [
      { h: '1. Overview', p: 'This Privacy Policy explains what information ' + app + ' collects, how we use it to run your chats, stories, media, and games, and the controls you have over your data.' },
      { h: '2. Information We Collect', p: 'We collect account details you provide (username, display name, bio, avatar, and password hash). If you choose to link or sign in with Google, we receive your basic profile info, email address, and profile photo. We also store messages, attachments, voice notes, stories, Close Friends lists, custom stickers, and mini-game records needed to deliver the app.' },
      { h: '3. How We Use Your Information', p: 'We use your data strictly to authenticate your account, deliver real-time messages and stories to your chosen recipients, remember your theme and playback preferences, send optional push notifications when enabled, prevent abuse, and maintain app performance.' },
      { h: '4. Cookies, Local Storage & Caching', p: app + ' uses session cookies to keep you signed in securely. Your browser localStorage and cache may store interface preferences (theme, font, accent, chat theme, player quality), recently used stickers/GIFs, and media you save for faster or offline playback.' },
      { h: '5. Sharing & Visibility', p: 'Direct and group messages are delivered only to conversation participants. Stories follow your chosen visibility or Close Friends list. ' + app + ' does not sell or rent your personal information to advertisers or third parties.' },
      { h: '6. Third-Party Services', p: 'When you use optional features such as Google Sign-In, YouTube video/music streaming, external GIF/sticker libraries, or browser push notifications, those providers receive only the technical requests needed to fulfill the action under their respective privacy policies.' },
      { h: '7. Security & Data Retention', p: 'Passwords are stored using cryptographic hashing, and private user uploads and chat media require an authenticated session to access. Basic security and activity logs are retained as needed to protect accounts and resolve abuse.' },
      { h: '8. Your Privacy Controls', p: 'You can update your profile and avatar, change your password, toggle suggestions and background push alerts in the You tab, remove stories or saved items, clear browser cache/storage, or contact an administrator to request account deletion.' },
      { h: '9. Children & Policy Updates', p: app + ' is not directed to young children without parental guidance. We may update this Privacy Policy as features evolve; any updates will be reflected by the "Last updated" date above.' },
    ],
  };
}

function renderLegalSectionsHtml(sections) {
  return (Array.isArray(sections) ? sections : []).map((s) =>
    `<section class="lg-sec"><h2>${escHtml(s.h)}</h2><p>${escHtml(s.p)}</p></section>`
  ).join('');
}

function renderLegalPage(cfg, meta, kind) {
  cfg = cfg || {};
  const app = cfg.appName || 'SocialTube';
  const isPriv = kind === 'privacy';
  const docs = buildLegalDocs(app);
  const title = isPriv ? 'Privacy Policy' : 'Terms of Service';
  const desc = isPriv
    ? 'Learn how ' + app + ' collects, uses, and protects your account, messages, stories, and media.'
    : 'Read the Terms of Service for using ' + app + ' messaging, stories, music, video, and games.';
  const bodyHtml = renderLegalSectionsHtml(isPriv ? docs.privacy : docs.terms);
  const backHref = (meta && meta.loggedIn) ? '/' : '/login';
  const backLabel = (meta && meta.loggedIn) ? 'Back to ' + app : 'Back to Sign in';
  const LEGAL_CSS = `
body{overflow:auto;min-height:100dvh;padding:24px 16px 48px;background:radial-gradient(circle at 12% 0%,rgba(56,189,248,.12),transparent 42%),radial-gradient(circle at 90% 100%,rgba(99,102,241,.08),transparent 44%),var(--bg);color:var(--tx)}
.lgp-wrap{max-width:760px;margin:0 auto}
.lgp-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;flex-wrap:wrap}
.lgp-brand{display:inline-flex;align-items:center;gap:10px;text-decoration:none;color:var(--tx);font-weight:800;font-size:17px;letter-spacing:-.3px}
.lgp-brand-ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:linear-gradient(135deg,var(--a),#0284c7);box-shadow:0 6px 18px color-mix(in srgb,var(--a) 28%,transparent)}
.lgp-back{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:12px;background:var(--sf);border:1px solid var(--ln);color:var(--tx);font-size:13px;font-weight:600;text-decoration:none}
.lgp-back:hover{border-color:var(--a)}
.lgp-card{background:var(--sf);border:1px solid var(--ln);border-radius:24px;padding:26px 24px 28px;box-shadow:0 16px 46px rgba(2,6,23,.14)}
.lgp-tabs{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap}
.lgp-tabs a{padding:9px 16px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--mu);font-size:13px;font-weight:650;text-decoration:none;transition:background .15s,color .15s,border-color .15s}
.lgp-tabs a.on{background:var(--a);border-color:var(--a);color:#fff}
.lgp-h1{margin:0 0 6px;font-size:28px;font-weight:800;letter-spacing:-.6px;line-height:1.18}
.lgp-meta{margin:0 0 22px;font-size:13px;color:var(--mu)}
.lg-sec{padding:14px 0;border-top:1px solid var(--ln)}
.lg-sec:first-of-type{border-top:0;padding-top:4px}
.lg-sec h2{margin:0 0 6px;font-size:15.5px;font-weight:700;color:var(--tx)}
.lg-sec p{margin:0;font-size:14px;line-height:1.68;color:var(--mu)}
.lgp-ft{margin-top:20px;padding-top:14px;border-top:1px solid var(--ln);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12.5px;color:var(--mu)}
.lgp-ft a{color:var(--a);font-weight:600;text-decoration:none}
.lgp-ft a:hover{text-decoration:underline}
@media(max-width:520px){.lgp-card{padding:20px 18px 22px;border-radius:20px}.lgp-h1{font-size:23px}}
`;
  return `<!doctype html>
<html lang="en" data-theme="dark" data-font="inter">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000" data-sync="1">
<title>${escHtml(title)} · ${escHtml(app)}</title>
${buildOgTags(cfg, meta, { title: title + ' · ' + app, description: desc })}
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${FONT_LINK}
${THEME_BOOT}
<style>:root{--a:${safeColor(cfg.accent)}}${BASE_CSS}${LEGAL_CSS}${EMOJI_FONT_CSS}</style>
</head>
<body>
<div class="lgp-wrap">
  <div class="lgp-top">
    <a class="lgp-brand" href="${escHtml(backHref)}">
      <span class="lgp-brand-ic" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 64 64" fill="none"><path d="M18 35v-4a14 14 0 0 1 28 0v4" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><rect x="13" y="31" width="9" height="16" rx="4.5" fill="#fff"/><rect x="42" y="31" width="9" height="16" rx="4.5" fill="#fff"/><path d="M29 30l11 6.5L29 43z" fill="#fff"/></svg>
      </span>
      <span>${escHtml(app)}</span>
    </a>
    <a class="lgp-back" href="${escHtml(backHref)}">&larr; ${escHtml(backLabel)}</a>
  </div>
  <main class="lgp-card">
    <div class="lgp-tabs">
      <a href="/terms"${!isPriv ? ' class="on"' : ''}>Terms of Service</a>
      <a href="/privacy"${isPriv ? ' class="on"' : ''}>Privacy Policy</a>
    </div>
    <h1 class="lgp-h1">${escHtml(title)}</h1>
    <p class="lgp-meta">${escHtml(app)} &middot; Last updated ${escHtml(docs.updated)}</p>
    ${bodyHtml}
    <div class="lgp-ft">
      <span>&copy; ${new Date().getFullYear()} ${escHtml(app)}. All rights reserved.</span>
      <span><a href="/terms">Terms</a> &middot; <a href="/privacy">Privacy</a></span>
    </div>
  </main>
</div>
</body>
</html>`;
}

function renderLogin(cfg, meta) {
  cfg = cfg || {};
  const app = cfg.appName || 'SocialTube';
  const oauth = (meta && meta.oauth) || {};
  if (meta && (meta.legal === 'terms' || meta.legal === 'privacy')) return renderLegalPage(cfg, meta, meta.legal);
  const legalJson = JSON.stringify(buildLegalDocs(app)).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="light" data-font="inter">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#9dd3f6">
<title>Sign in · ${escHtml(app)}</title>
${buildOgTags(cfg, meta, { title: app + ' — Chat, Music & Stories', description: 'Connect with friends, chat in real time, and stream HD music & videos on ' + app + '.' })}
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${FONT_LINK}
<style>:root{--a:${safeColor(cfg.accent)}}${BASE_CSS}${LOGIN_CSS}${EMOJI_FONT_CSS}</style>
</head>
<body>
<div class="sky-clouds" aria-hidden="true"></div>
<div class="sky-ring" aria-hidden="true"></div>
<a class="lg-brand" href="/login" aria-label="${escHtml(app)}">
  <span class="lg-brand-ic" aria-hidden="true">
    <svg width="18" height="18" viewBox="0 0 64 64" fill="none"><path d="M18 35v-4a14 14 0 0 1 28 0v4" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><rect x="13" y="31" width="9" height="16" rx="4.5" fill="#fff"/><rect x="42" y="31" width="9" height="16" rx="4.5" fill="#fff"/><path d="M29 30l11 6.5L29 43z" fill="#fff"/></svg>
  </span>
  <span>${escHtml(app)}</span>
</a>
<main class="card">
  <div class="lg-ico-box" aria-hidden="true">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
  </div>
  <h1 class="lg-title" id="lgTitle">Sign in with email</h1>
  <p class="lg-sub" id="lgSub">Connect your chats, music, and videos together in one place. For free</p>
  <form id="lgForm" method="post" action="/api/auth/login" autocomplete="on" novalidate>
  <div class="lg-fields">
    <div class="lg-inp-wrap">
      <span class="lg-inp-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4.24-8 5-8-5V6l8 5 8-5v2.24z"/></svg></span>
      <input id="u" name="username" type="text" placeholder="Email or username" aria-label="Email or username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64">
    </div>
    <div class="lg-inp-wrap has-r">
      <span class="lg-inp-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 10h-1V7a5 5 0 0 0-10 0v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-9-3a3 3 0 0 1 6 0v3H9V7zm3 11a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5z"/></svg></span>
      <input id="p" name="password" type="password" placeholder="Password" aria-label="Password" autocomplete="current-password" maxlength="100">
      <button type="button" class="lg-eye" id="eyeBtn" aria-label="Show password" title="Show password">
        <svg id="eyeIc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
      </button>
    </div>
    <div class="lg-inp-wrap lg-hide" id="c2">
      <span class="lg-inp-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 10h-1V7a5 5 0 0 0-10 0v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-9-3a3 3 0 0 1 6 0v3H9V7z"/></svg></span>
      <input id="p2" name="confirmPassword" type="password" placeholder="Confirm password" aria-label="Confirm password" autocomplete="new-password" maxlength="100">
    </div>
  </div>
  <div class="lg-meta-row" id="forgotRow">
    <button type="button" class="lg-forgot" id="forgotBtn">Forgot password?</button>
  </div>
  <div class="err" id="err" role="alert"></div>
  <button class="go" id="go" type="submit">Get Started</button>
  </form>
  <div class="lg-div"><span>Or sign in with</span></div>
  <div class="lg-socials">
    <a class="soc-btn" href="/api/auth/google" id="gBtn" aria-label="Continue with Google" title="${oauth.google === false ? 'Google sign-in (needs GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET)' : 'Continue with Google'}">
      <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.0 24.0 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
      <span>Continue with Google</span>
    </a>
    <button type="button" class="soc-btn" id="guestBtn" aria-label="Continue as a guest">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      <span>Continue as a guest</span>
    </button>
  </div>
  <p style="text-align:center;font-size:12px;color:var(--mu);margin-top:16px;">
    By continuing, you agree to our <a href="/terms" target="_blank" rel="noopener noreferrer" data-legal="terms" style="color:var(--a);text-decoration:underline;">Terms of Service</a> &amp; <a href="/privacy" target="_blank" rel="noopener noreferrer" data-legal="privacy" style="color:var(--a);text-decoration:underline;">Privacy Policy</a>.
  </p>
  <p class="lg-switch"><span id="swText">Don't have an account?</span> <button type="button" id="swBtn">Sign up</button></p>
</main>
<div class="lg-legal-bg" id="lgLegal" role="dialog" aria-modal="true" aria-labelledby="lgLegalTitle">
  <div class="lg-legal-card">
    <div class="lg-legal-hd">
      <div>
        <h2 id="lgLegalTitle">Terms of Service</h2>
        <small id="lgLegalMeta">${escHtml(app)}</small>
      </div>
      <button type="button" class="lg-legal-x" id="lgLegalClose" aria-label="Close">&times;</button>
    </div>
    <div class="lg-legal-tabs">
      <button type="button" id="lgTabTerms" data-ltab="terms" class="on">Terms of Service</button>
      <button type="button" id="lgTabPrivacy" data-ltab="privacy">Privacy Policy</button>
    </div>
    <div class="lg-legal-bd" id="lgLegalBody"></div>
    <div class="lg-legal-ft">
      <a id="lgLegalFull" href="/terms" target="_blank" rel="noopener noreferrer">Open full page</a>
      <button type="button" id="lgLegalOk">Done</button>
    </div>
  </div>
</div>
<script>
(function(){
  var mode='login',showPw=false,$=function(i){return document.getElementById(i)};
  var LEGAL=${legalJson};
  function escL(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function openLegal(kind){
    var isPriv=kind==='privacy';
    var list=(LEGAL&&(isPriv?LEGAL.privacy:LEGAL.terms))||[];
    $('lgLegalTitle').textContent=isPriv?'Privacy Policy':'Terms of Service';
    $('lgLegalMeta').textContent=${JSON.stringify(app)}+' · Last updated '+((LEGAL&&LEGAL.updated)||'December 2026');
    $('lgTabTerms').classList.toggle('on',!isPriv);
    $('lgTabPrivacy').classList.toggle('on',isPriv);
    $('lgLegalFull').href=isPriv?'/privacy':'/terms';
    var bd=$('lgLegalBody');
    bd.innerHTML=list.map(function(s){return '<h4>'+escL(s.h)+'</h4><p>'+escL(s.p)+'</p>'}).join('');
    bd.scrollTop=0;
    $('lgLegal').classList.add('on');
  }
  function closeLegal(){$('lgLegal').classList.remove('on')}
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest&&e.target.closest('[data-legal]');
    if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&e.button===0){e.preventDefault();openLegal(a.getAttribute('data-legal'))}
  });
  $('lgTabTerms').onclick=function(){openLegal('terms')};
  $('lgTabPrivacy').onclick=function(){openLegal('privacy')};
  $('lgLegalClose').onclick=closeLegal;
  $('lgLegalOk').onclick=closeLegal;
  $('lgLegal').addEventListener('click',function(e){if(e.target===$('lgLegal'))closeLegal()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeLegal()});
  var ERR_MAP={
    google_not_configured:'Google sign-in is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server .env.',
    cancelled:'Sign-in was cancelled. Please try again.',
    state:'Sign-in session expired. Please try again.',
    token:'Could not complete Google sign-in. Check redirect URI and credentials.',
    profile:'Could not load your Google profile.',
    banned:'This account is banned.',
    config:'Server public URL is not configured properly.',
    failed:'Sign-in failed. Please try again.'
  };
  function showMsg(msg,isInfo){
    var el=$('err');
    el.className=isInfo?'err info':'err';
    el.textContent=msg||'';
  }
  try{
    var qp=new URLSearchParams(location.search);
    var oe=qp.get('oauth_err');
    if(oe&&Object.prototype.hasOwnProperty.call(ERR_MAP,oe)){
      showMsg(ERR_MAP[oe],false);
      if(window.history&&history.replaceState)history.replaceState(null,'',location.pathname);
    }
  }catch(e){}
  function setMode(m){
    mode=m;
    var isReg=m==='reg';
    $('lgForm').action=isReg?'/api/auth/register':'/api/auth/login';
    $('lgTitle').textContent=isReg?'Create your account':'Sign in with email';
    $('lgSub').textContent=isReg?'Sign up with username, then sign in with Google to get 1,000 bonus balance.':'Connect your chats, music, and videos together in one place. For free';
    $('u').placeholder=isReg?'Username':'Email or username';
    $('u').setAttribute('aria-label',isReg?'Username':'Email or username');
    $('c2').classList.toggle('lg-hide',!isReg);
    $('forgotRow').classList.toggle('lg-hide',isReg);
    $('go').textContent=isReg?'Create Account':'Get Started';
    $('p').autocomplete=isReg?'new-password':'current-password';
    $('swText').textContent=isReg?'Already have an account?':"Don't have an account?";
    $('swBtn').textContent=isReg?'Sign in':'Sign up';
    showMsg('',false);
  }
  $('swBtn').onclick=function(){setMode(mode==='login'?'reg':'login')};
  $('eyeBtn').onclick=function(){
    showPw=!showPw;
    $('p').type=showPw?'text':'password';
    $('p2').type=showPw?'text':'password';
    $('eyeBtn').setAttribute('aria-label',showPw?'Hide password':'Show password');
    $('eyeBtn').title=showPw?'Hide password':'Show password';
    $('eyeIc').innerHTML=showPw
      ?'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
      :'<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
  };
  $('forgotBtn').onclick=function(){
    showMsg('Use Google sign-in, or ask an admin to reset your password.',true);
  };
  async function submit(e){
    if(e&&e.preventDefault)e.preventDefault();
    var u=$('u').value.trim(),p=$('p').value;
    if(!u||!p){showMsg(mode==='login'?'Enter your email/username and password.':'Enter a username and password.',false);return}
    if(mode==='reg'&&p!==$('p2').value){showMsg('Passwords do not match.',false);return}
    $('go').disabled=true;showMsg('',false);
    try{
      var nextP='';try{var np=new URLSearchParams(location.search).get('next')||'';if(np&&np.charAt(0)==='/'&&np.charAt(1)!=='/')nextP=np;}catch(er){}
      var payload=mode==='login'?{username:u,password:p,next:nextP}:{username:u,password:p};
      var r=await fetch(mode==='login'?'/api/auth/login':'/api/auth/register',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      var j=await r.json().catch(function(){return{}});
      if(!r.ok)throw new Error(j.error||'Something went wrong');
      var redir=(j&&typeof j.redirect==='string'&&j.redirect.charAt(0)==='/'&&j.redirect.charAt(1)!=='/')?j.redirect:'';
      location.href=redir||(j.role==='admin'?'/admin':(mode==='reg'&&j.googleBonusEligible?'/?welcome=google_bonus':'/'));
    }catch(e){showMsg(e.message,false);$('go').disabled=false}
  }
  async function guestLogin(){
    var btn=$('guestBtn');
    if(!btn||btn.disabled)return;
    btn.disabled=true;$('go').disabled=true;showMsg('',false);
    try{
      var nextP='';try{var np=new URLSearchParams(location.search).get('next')||'';if(np&&np.charAt(0)==='/'&&np.charAt(1)!=='/')nextP=np;}catch(er){}
      var r=await fetch('/api/auth/guest',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({next:nextP})});
      var j=await r.json().catch(function(){return{}});
      if(!r.ok)throw new Error(j.error||'Guest sign-in failed');
      var redir=(j&&typeof j.redirect==='string'&&j.redirect.charAt(0)==='/'&&j.redirect.charAt(1)!=='/')?j.redirect:'';
      location.href=redir||'/';
    }catch(e){showMsg(e.message,false);btn.disabled=false;$('go').disabled=false}
  }
  if($('guestBtn'))$('guestBtn').addEventListener('click',guestLogin);
  $('lgForm').addEventListener('submit',submit);
})();
</script>
</body>
</html>`;
}

const ADMIN_CSS = `
body{overflow:auto;background:radial-gradient(circle at 12% 0%,rgba(56,189,248,.09),transparent 42%),radial-gradient(circle at 90% 100%,rgba(99,102,241,.07),transparent 44%),var(--bg)}
.wrap{max-width:1080px;margin:0 auto;padding:calc(var(--sat) + 18px) 16px 52px}
.hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:18px;padding:15px 20px;border-radius:22px;background:var(--sf);border:1px solid var(--ln);box-shadow:0 10px 30px rgba(2,6,23,.12)}
.hd h1{margin:0;font-size:23px;flex:1;min-width:150px;letter-spacing:-.6px;font-weight:800}
.hd h1 i{font-style:normal;color:var(--a)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 15px;border-radius:12px;background:var(--s2);font-weight:650;font-size:13px;text-decoration:none;cursor:pointer;border:1px solid var(--ln);white-space:nowrap;transition:transform .12s,border-color .15s,box-shadow .15s}
.btn:hover{border-color:color-mix(in srgb,var(--a) 60%,#38bdf8)}
.btn:active{transform:scale(.96)}
.btn:disabled{opacity:.55;cursor:not-allowed}
.btn.pri{background:linear-gradient(135deg,var(--a),color-mix(in srgb,var(--a) 74%,#0284c7));color:#fff;border-color:transparent;box-shadow:0 6px 16px color-mix(in srgb,var(--a) 26%,transparent)}
.btn.dng{color:var(--bad)}
.btn.dng.solid{background:var(--bad);color:#fff;border-color:transparent}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}
@media(max-width:600px){.stats{grid-template-columns:repeat(2,1fr)}}
.stat{position:relative;overflow:hidden;background:var(--sf);border:1px solid var(--ln);border-radius:20px;padding:16px 18px;box-shadow:0 8px 24px rgba(2,6,23,.09)}
.stat::before{content:"";position:absolute;left:0;right:0;top:0;height:2.5px;background:linear-gradient(90deg,var(--a),#38bdf8);opacity:.65}
.stat b{display:block;font-size:28px;font-variant-numeric:tabular-nums;letter-spacing:-.7px;font-weight:800}
.stat span{color:var(--mu);font-size:12.5px;font-weight:600}
.tabs{display:flex;gap:7px;margin-bottom:14px;flex-wrap:wrap}
.tabs button{padding:9px 17px;border-radius:13px;background:var(--sf);border:1px solid var(--ln);font-weight:650;font-size:13.5px;transition:background .15s,color .15s,box-shadow .15s}
.tabs button.on{background:linear-gradient(135deg,var(--a),color-mix(in srgb,var(--a) 76%,#0284c7));color:#fff;border-color:transparent;box-shadow:0 6px 18px color-mix(in srgb,var(--a) 28%,transparent)}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.bar input,.bar select{padding:11px 14px;border-radius:13px;border:1px solid var(--ln);background:var(--sf);outline:0;min-width:120px;flex:1;font-size:14px}
.bar input:focus,.bar select:focus{border-color:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 16%,transparent)}
.list{background:var(--sf);border:1px solid var(--ln);border-radius:20px;overflow:hidden;box-shadow:0 10px 28px rgba(2,6,23,.09)}
.u{display:flex;align-items:center;gap:12px;padding:13px 16px;border-bottom:1px solid var(--ln);flex-wrap:wrap;transition:background .12s}
.u:hover{background:var(--hov)}
.u:last-child{border-bottom:0}
.uav{width:38px;height:38px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:700;color:#fff;overflow:hidden;font-size:15px}
.uav img{width:100%;height:100%;object-fit:cover}
.uav.av-bot{border-radius:50%!important;background:transparent!important;overflow:hidden!important}
.uav.av-bot img{width:100%;height:100%;aspect-ratio:1/1;border-radius:50%!important;object-fit:contain!important;background:transparent!important}
.u .grow{min-width:150px;flex:1}
.u b{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:14.5px}
.u small{color:var(--mu);display:block;font-size:12px;margin-top:2px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ln);margin-right:3px;flex:none}
.dot.on{background:var(--ok)}
.tag{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;background:var(--s2);vertical-align:middle}
.tag.bad{background:var(--bad);color:#fff}
.tag.adm{background:var(--a);color:#fff}
.tag.req{background:#d97706;color:#fff}
.acts{display:flex;gap:5px;flex-wrap:wrap}
.a{display:flex;gap:10px;padding:9px 14px;border-bottom:1px solid var(--ln);font-size:13px;align-items:baseline}
.a:last-child{border-bottom:0}
.a time{color:var(--mu);font-size:11.5px;width:96px;flex:none;font-variant-numeric:tabular-nums}
.a .w{flex:1;min-width:0;overflow-wrap:anywhere}
.a em{font-style:normal;font-weight:700}
.a .ip{color:var(--mu);font-size:11px;margin-left:4px}
.cardbox{background:var(--sf);border:1px solid var(--ln);border-radius:14px;padding:16px;margin-bottom:12px}
.cardbox h2{margin:0 0 10px;font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 14px;margin:10px 0}
.kv div{font-size:12.5px}
.kv span{display:block;color:var(--mu);font-size:11.5px}
.kv b{font-weight:600;word-break:break-all}
.notes{background:var(--s2);border-radius:10px;padding:10px 12px;font-size:13px;white-space:pre-wrap;margin:10px 0}
.frm{display:grid;gap:10px}
.frm .row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:560px){.frm .row2{grid-template-columns:1fr}}
.frm label{display:block;font-size:12.5px;font-weight:600;color:var(--mu)}
.frm input[type=text],.frm input[type=number],.frm input[type=file],.frm textarea{display:block;width:100%;margin-top:5px;padding:9px 12px;border-radius:10px;border:1px solid var(--ln);background:var(--bg);color:var(--tx);font:inherit;font-size:14px;outline:0}
.frm textarea{min-height:80px;resize:vertical}
.frm input:focus,.frm textarea:focus{border-color:var(--a)}
.chk{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:500;color:var(--tx);cursor:pointer}
.chk input{width:17px;height:17px;accent-color:var(--a)}
.pbar{height:8px;background:var(--s2);border-radius:99px;overflow:hidden;margin-top:6px}
.pbar i{display:block;height:100%;width:0;background:var(--a);transition:width .15s}
.ptxt{font-size:12px;color:var(--mu);margin-top:4px}
.empty{padding:28px;text-align:center;color:var(--mu);font-size:13.5px}
.mdl-bg{position:fixed;inset:0;background:rgba(0,0,0,.62);display:grid;place-items:center;padding:16px;z-index:300}
.mdl{width:100%;max-width:400px;background:var(--sf);border:1px solid var(--ln);border-radius:16px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.mdl h3{margin:0 0 6px;font-size:17px}
.mdl p{margin:0 0 12px;font-size:13.5px;color:var(--mu)}
.mdl input{display:block;width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--ln);background:var(--bg);color:var(--tx);font-size:15px;outline:0;margin-bottom:12px}
.mdl input:focus{border-color:var(--a)}
.mdl .macts{display:flex;justify-content:flex-end;gap:8px}
#toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);background:#2b2b2b;color:#fff;padding:11px 18px;border-radius:8px;opacity:0;pointer-events:none;transition:.25s;z-index:400;font-size:14px;font-weight:500;max-width:86%;text-align:center}
#toast.on{opacity:1;transform:translate(-50%,0)}
`;

function renderAdmin(cfg, username) {
  cfg = cfg || {};
  const app = cfg.appName || 'SocialTube';
  const boot = JSON.stringify({ app, username: username || '' }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" data-theme="dark" data-font="inter">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<title>Admin · ${escHtml(app)} — HD Music &amp; Video</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="icon" type="image/png" href="/icon-192.png">
${FONT_LINK}
${THEME_BOOT}
<style>:root{--a:${safeColor(cfg.accent)}}${BASE_CSS}${ADMIN_CSS}${EMOJI_FONT_CSS}</style>
</head>
<body>
<div class="wrap">
  <div class="hd">
    <h1>${escHtml(app)}<i>.</i> admin</h1>
    <a class="btn" href="/">Open app</a>
    <a class="btn" href="/messenger">Messenger</a>
    <button class="btn dng" id="out" type="button">Sign out</button>
  </div>
  <div class="stats">
    <div class="stat"><b id="sU">–</b><span>Total users</span></div>
    <div class="stat"><b id="sO">–</b><span>Online now</span></div>
    <div class="stat"><b id="sB">–</b><span>Banned</span></div>
    <div class="stat"><b id="sA">–</b><span>Admins</span></div>
  </div>
  <div class="tabs">
    <button type="button" data-t="users" class="on">Users</button>
    <button type="button" data-t="update">App Update (APK)</button>
    <button type="button" data-t="logs">Activity</button>
  </div>
  <div id="pUsers">
    <div class="bar">
      <input id="q" type="search" placeholder="Search username or display name" autocomplete="off">
      <select id="f">
        <option value="">All users</option>
        <option value="admin">Admins</option>
        <option value="banned">Banned</option>
        <option value="online">Online</option>
      </select>
      <button class="btn" id="rf" type="button">Refresh</button>
    </div>
    <div class="list" id="ul"><div class="empty">Loading…</div></div>
  </div>
  <div id="pUpdate" class="hide">
    <div class="cardbox" id="curUpd"><div class="empty">Loading current update…</div></div>
    <div class="cardbox">
      <h2>Upload new APK update</h2>
      <form class="frm" id="upForm">
        <label>APK file (.apk, max 250 MB)<input id="upFile" type="file" accept=".apk,application/vnd.android.package-archive"></label>
        <div class="row2">
          <label>Version (e.g. 1.2.0)<input id="upVer" type="text" maxlength="32" placeholder="1.2.0"></label>
          <label>Version code (optional integer)<input id="upCode" type="number" min="1" step="1" placeholder="Auto"></label>
        </div>
        <label>Release notes / changelog<textarea id="upNotes" maxlength="2000" placeholder="What changed in this update?"></textarea></label>
        <label class="chk"><input id="upMand" type="checkbox"><span>Mandatory update (blocks closing popup until downloaded)</span></label>
        <div id="upProg" class="hide"><div class="pbar"><i id="upBar"></i></div><div class="ptxt" id="upTxt">0%</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" id="upBtn" type="submit">Upload &amp; Publish APK</button><button class="btn" id="upRef" type="button">Refresh</button></div>
      </form>
    </div>
  </div>
  <div id="pLogs" class="hide">
    <div class="bar"><input id="lq" type="search" placeholder="Filter activity by user or text" autocomplete="off"><button class="btn" id="rl" type="button">Refresh</button><button class="btn dng" id="cl" type="button">Clear logs</button></div>
    <div class="list" id="ll"><div class="empty">Loading…</div></div>
  </div>
</div>
<div id="toast"></div>
<script>
(function (BOOT) {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var U = [], LOGS = [], UPD = null, toastT, uploading = false;
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2600); }
  function fmtMB(b) { b = Number(b) || 0; if (!b) return '0 MB'; return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function api(p, body, method) {
    var opt = { method: method || (body ? 'POST' : 'GET'), headers: {} };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(p, opt).then(function (r) {
      if (r.status === 401) { location.href = '/login'; throw new Error('Login required'); }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Request failed'); return j; });
    });
  }
  function when(v) {
    if (!v) return ''; var d = new Date(v); if (isNaN(d.getTime())) return String(v || '');
    var diff = Date.now() - d.getTime();
    if (diff < 60000) return 'just now'; if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
    if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago'; if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago';
    return d.toLocaleDateString();
  }
  function modal(opts) {
    var bg = document.createElement('div'); bg.className = 'mdl-bg';
    var inpHtml = opts.input ? '<input id="mInp" type="' + esc(opts.inputType || 'text') + '" placeholder="' + esc(opts.placeholder || '') + '" value="' + esc(opts.value || '') + '">' : '';
    bg.innerHTML = '<div class="mdl"><h3>' + esc(opts.title || 'Confirm') + '</h3>' + (opts.text ? '<p>' + esc(opts.text) + '</p>' : '') + inpHtml +
      '<div class="macts"><button class="btn" type="button" id="mNo">Cancel</button><button class="btn ' + (opts.danger ? 'dng solid' : 'pri') + '" type="button" id="mOk">' + esc(opts.okText || 'OK') + '</button></div></div>';
    document.body.appendChild(bg);
    var close = function () { bg.remove(); };
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    bg.querySelector('#mNo').onclick = close;
    var inp = bg.querySelector('#mInp');
    var submit = function () { var val = inp ? inp.value : true; close(); if (opts.onOk) opts.onOk(val); };
    bg.querySelector('#mOk').onclick = submit;
    if (inp) { inp.focus(); inp.select(); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); }
  }
  function renderUsers() {
    var q = ($('#q').value || '').trim().toLowerCase(), f = $('#f').value;
    var list = U.filter(function (u) {
      var un = String(u.username || '').toLowerCase(), dn = String(u.displayName || '').toLowerCase();
      if (q && un.indexOf(q) < 0 && dn.indexOf(q) < 0) return false;
      if (f === 'admin' && u.role !== 'admin') return false; if (f === 'banned' && !u.banned) return false; if (f === 'online' && !u.online) return false; return true;
    });
    $('#sU').textContent = U.length; $('#sO').textContent = U.filter(function (u) { return u.online; }).length;
    $('#sB').textContent = U.filter(function (u) { return u.banned; }).length; $('#sA').textContent = U.filter(function (u) { return u.role === 'admin'; }).length;
    if (!list.length) { $('#ul').innerHTML = '<div class="empty">No users found</div>'; return; }
    $('#ul').innerHTML = list.map(function (u) {
      var name = String(u.username || ''), disp = String(u.displayName || name), me = name === BOOT.username;
      var tags = (u.role === 'admin' ? '<span class="tag adm">admin</span>' : '') + (u.banned ? '<span class="tag bad">banned</span>' : '') + (me ? '<span class="tag">you</span>' : '');
      var bits = ['@' + name];
      if (u.createdAt || u.created) bits.push('joined ' + new Date(u.createdAt || u.created).toLocaleDateString());
      if (u.lastSeen || u.lastLogin) bits.push('seen ' + when(u.lastSeen || u.lastLogin));
      if (u.messages != null) bits.push(u.messages + ' msgs');
      if (u.money != null) bits.push('$' + Number(u.money).toLocaleString());
      var h = hue(name), av = u.avatar ? '<img src="' + esc(u.avatar) + '" alt="">' : esc((disp[0] || '?').toUpperCase()), acts = '';
      if (!me) {
        acts += '<button class="btn" type="button" data-a="role" data-v="' + (u.role === 'admin' ? 'user' : 'admin') + '">' + (u.role === 'admin' ? 'Make user' : 'Make admin') + '</button>';
        acts += '<button class="btn" type="button" data-a="' + (u.banned ? 'unban' : 'ban') + '">' + (u.banned ? 'Unban' : 'Ban') + '</button>';
        acts += '<button class="btn" type="button" data-a="kick">Kick</button>';
      }
      acts += '<button class="btn" type="button" data-a="give">Wallet +/-</button><button class="btn" type="button" data-a="reset">Reset password</button>';
      if (!me) acts += '<button class="btn dng" type="button" data-a="delete">Delete</button>';
      var isBotAv = !!(u.avatar && (u.isBot || name.toLowerCase() === 'social_chat'));
      return '<div class="u" data-u="' + esc(name) + '"><div class="uav' + (isBotAv ? ' av-bot' : '') + '" style="' + (isBotAv ? 'background:transparent' : 'background:linear-gradient(135deg,hsl(' + h + ',65%,50%),hsl(' + ((h + 40) % 360) + ',65%,36%))') + '">' + av + '</div>' +
        '<div class="grow"><b>' + (u.online ? '<span class="dot on" title="Online"></span>' : '<span class="dot" title="Offline"></span>') + esc(disp) + tags + '</b><small>' + esc(bits.join(' · ')) + '</small></div>' +
        '<div class="acts">' + acts + '</div></div>';
    }).join('');
  }
  function renderUpdateCard() {
    var box = $('#curUpd');
    if (!UPD || !UPD.available) { box.innerHTML = '<h2>Current published APK</h2><div class="empty">No APK update published yet. Upload one below to notify logged-in users automatically.</div>'; return; }
    var sha = UPD.sha256 ? String(UPD.sha256).slice(0, 16) + '…' : 'n/a';
    box.innerHTML = '<h2>Current published APK <span class="tag adm">v' + esc(UPD.version || '') + '</span>' + (UPD.mandatory ? ' <span class="tag req">Mandatory</span>' : '') + '</h2>' +
      '<div class="kv"><div><span>Version / Build</span><b>' + esc(UPD.version || '-') + ' (code ' + esc(UPD.versionCode || '-') + ')</b></div><div><span>File name</span><b>' + esc(UPD.fileName || 'update.apk') + '</b></div><div><span>Size</span><b>' + esc(fmtMB(UPD.size)) + '</b></div><div><span>Downloads</span><b>' + esc(UPD.downloads || 0) + '</b></div><div><span>Uploaded</span><b>' + esc(UPD.uploadedAt ? new Date(UPD.uploadedAt).toLocaleString() : '-') + (UPD.uploadedBy ? ' by ' + esc(UPD.uploadedBy) : '') + '</b></div><div><span>SHA-256</span><b>' + esc(sha) + '</b></div></div>' +
      (UPD.notes ? '<div class="notes">' + esc(UPD.notes) + '</div>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><a class="btn pri" href="' + esc(UPD.downloadUrl || '/api/app/update/download') + '" download>Download APK</a><button class="btn" type="button" id="edUpBtn">Edit details</button><button class="btn dng" type="button" id="delUpBtn">Delete APK</button></div>' +
      '<form class="frm hide" id="edUpForm" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--ln)"><div class="row2"><label>Version<input id="edVer" type="text" maxlength="32" value="' + esc(UPD.version || '') + '"></label><label>Version code<input id="edCode" type="number" min="1" step="1" value="' + esc(UPD.versionCode || '') + '"></label></div><label>Release notes<textarea id="edNotes" maxlength="2000">' + esc(UPD.notes || '') + '</textarea></label><label class="chk"><input id="edMand" type="checkbox"' + (UPD.mandatory ? ' checked' : '') + '><span>Mandatory update</span></label><div style="display:flex;gap:8px"><button class="btn pri" type="submit">Save changes</button><button class="btn" type="button" id="edCancel">Cancel</button></div></form>';
    box.querySelector('#edUpBtn').onclick = function () { box.querySelector('#edUpForm').classList.toggle('hide'); };
    box.querySelector('#edCancel').onclick = function () { box.querySelector('#edUpForm').classList.add('hide'); };
    box.querySelector('#edUpForm').onsubmit = function (e) {
      e.preventDefault();
      api('/api/admin/update/meta', { version: $('#edVer').value.trim(), versionCode: Number($('#edCode').value) || undefined, notes: $('#edNotes').value.trim(), mandatory: $('#edMand').checked })
        .then(function (j) { UPD = j && j.update ? j.update : j; renderUpdateCard(); toast('Update details saved'); }).catch(function (er) { toast(er.message); });
    };
    box.querySelector('#delUpBtn').onclick = function () {
      modal({ title: 'Delete published APK?', text: 'Users will no longer see this update until you upload a new APK.', okText: 'Delete', danger: true, onOk: function () { api('/api/admin/update', null, 'DELETE').then(function () { UPD = { available: false }; renderUpdateCard(); toast('APK update deleted'); }).catch(function (er) { toast(er.message); }); } });
    };
  }
  function renderLogs() {
    var q = ($('#lq').value || '').trim().toLowerCase();
    var list = !q ? LOGS : LOGS.filter(function (x) { return ((x.username || x.user || '') + ' ' + (x.text || x.action || '') + ' ' + (x.detail || '') + ' ' + (x.ip || '')).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) { $('#ll').innerHTML = '<div class="empty">No activity found</div>'; return; }
    $('#ll').innerHTML = list.map(function (x) {
      var txt = x.text || ((x.action || '') + (x.detail ? ' — ' + x.detail : '')), who = x.username || x.user || '', ip = x.ip || '';
      return '<div class="a"><time>' + esc(when(x.at || x.time || x.t)) + '</time><div class="w">' + (who ? '<em>' + esc(who) + '</em> ' : '') + esc(txt) + (ip ? '<span class="ip">' + esc(ip) + '</span>' : '') + '</div></div>';
    }).join('');
  }
  function loadUsers() { return api('/api/admin/users').then(function (j) { U = Array.isArray(j) ? j : (j.users || j.list || []); renderUsers(); }).catch(function (e) { $('#ul').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }); }
  function loadUpdate() { return api('/api/admin/update').then(function (j) { UPD = j && j.update ? j.update : j; renderUpdateCard(); }).catch(function (e) { $('#curUpd').innerHTML = '<h2>Current published APK</h2><div class="empty">' + esc(e.message) + '</div>'; }); }
  function loadLogs() { return api('/api/admin/activity').then(function (j) { LOGS = Array.isArray(j) ? j : (j.activity || j.logs || j.list || []); renderLogs(); }).catch(function (e) { $('#ll').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }); }
  function loadAll() { loadUsers(); loadUpdate(); loadLogs(); }
  function setTab(t) {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    $('#pUsers').classList.toggle('hide', t !== 'users'); $('#pUpdate').classList.toggle('hide', t !== 'update'); $('#pLogs').classList.toggle('hide', t !== 'logs');
  }
  function runUserAction(name, action, extra, btn) {
    var body = Object.assign({ username: name, action: action }, extra || {}); if (btn) btn.disabled = true;
    api('/api/admin/user', body).then(function (j) { toast((j && j.message) || ('Updated ' + name)); return Promise.all([loadUsers(), loadLogs()]); }).catch(function (er) { toast(er.message); }).then(function () { if (btn) btn.disabled = false; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]');
    if (b) {
      var row = b.closest('.u'), name = row && row.dataset.u; if (!name) return;
      var action = b.dataset.a;
      if (action === 'role') return runUserAction(name, 'role', { role: b.dataset.v }, b);
      if (action === 'ban') return modal({ title: 'Ban ' + name + '?', text: 'This will immediately log them out and block access.', okText: 'Ban', danger: true, onOk: function () { runUserAction(name, 'ban', null, b); } });
      if (action === 'unban' || action === 'kick') return runUserAction(name, action, null, b);
      if (action === 'reset') return modal({ title: 'Reset password for ' + name, text: 'Enter a new password (min 4 characters).', input: true, inputType: 'password', placeholder: 'New password', okText: 'Update', onOk: function (val) { val = String(val || ''); if (val.length < 4) return toast('Password must be at least 4 characters'); runUserAction(name, 'reset', { password: val }, b); } });
      if (action === 'give') return modal({ title: 'Adjust wallet for ' + name, text: 'Enter positive or negative amount (e.g. 500 or -200).', input: true, inputType: 'number', placeholder: '500', okText: 'Apply', onOk: function (val) { var amt = Number(val); if (!isFinite(amt) || amt === 0) return toast('Enter a valid non-zero number'); runUserAction(name, 'give', { amount: amt }, b); } });
      if (action === 'delete') return modal({ title: 'Delete user ' + name + '?', text: 'This permanently deletes the account and signs them out.', okText: 'Delete', danger: true, onOk: function () { runUserAction(name, 'delete', null, b); } });
      return;
    }
    var t = e.target.closest('.tabs button'); if (t) return setTab(t.dataset.t);
    if (e.target.id === 'rf') { loadUsers(); toast('Users refreshed'); }
    else if (e.target.id === 'rl') { loadLogs(); toast('Logs refreshed'); }
    else if (e.target.id === 'upRef') { loadUpdate(); toast('Update status refreshed'); }
    else if (e.target.id === 'cl') modal({ title: 'Clear activity logs?', text: 'All recorded activity entries will be removed.', okText: 'Clear', danger: true, onOk: function () { api('/api/admin/clear-activity', {}).then(function () { LOGS = []; renderLogs(); toast('Logs cleared'); }).catch(function (er) { toast(er.message); }); } });
  });
  $('#upForm').addEventListener('submit', function (e) {
    e.preventDefault(); if (uploading) return;
    var fInp = $('#upFile'), file = fInp.files && fInp.files[0], ver = ($('#upVer').value || '').trim(), code = ($('#upCode').value || '').trim(), notes = ($('#upNotes').value || '').trim(), mand = $('#upMand').checked ? '1' : '0';
    if (!file) return toast('Select an .apk file first'); if (!/\.apk$/i.test(file.name)) return toast('File must end with .apk'); if (!ver) return toast('Enter a version number (e.g. 1.2.0)');
    uploading = true; var btn = $('#upBtn'), prog = $('#upProg'), bar = $('#upBar'), txt = $('#upTxt');
    btn.disabled = true; prog.classList.remove('hide'); bar.style.width = '0%'; txt.textContent = 'Starting upload…';
    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/update/upload', true);
    xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
    xhr.setRequestHeader('x-apk-version', encodeURIComponent(ver));
    if (code) xhr.setRequestHeader('x-apk-version-code', encodeURIComponent(code));
    xhr.setRequestHeader('x-apk-notes', encodeURIComponent(notes));
    xhr.setRequestHeader('x-apk-mandatory', mand);
    xhr.setRequestHeader('x-apk-name', encodeURIComponent(file.name));
    xhr.upload.onprogress = function (ev) { if (!ev.lengthComputable) return; var pct = Math.min(100, Math.round(ev.loaded / ev.total * 100)); bar.style.width = pct + '%'; txt.textContent = 'Uploading… ' + pct + '% (' + fmtMB(ev.loaded) + ' / ' + fmtMB(ev.total) + ')'; };
    xhr.onload = function () {
      uploading = false; btn.disabled = false; var j = {}; try { j = JSON.parse(xhr.responseText || '{}'); } catch (er) {}
      if (xhr.status === 401) { location.href = '/login'; return; }
      if (xhr.status >= 200 && xhr.status < 300) {
        bar.style.width = '100%'; txt.textContent = 'Published successfully!'; toast('APK v' + ver + ' published');
        fInp.value = ''; $('#upVer').value = ''; $('#upCode').value = ''; $('#upNotes').value = ''; $('#upMand').checked = false;
        UPD = j && j.update ? j.update : j; renderUpdateCard(); loadLogs(); setTimeout(function () { prog.classList.add('hide'); }, 2200);
      } else { txt.textContent = j.error || 'Upload failed'; toast(j.error || 'Upload failed'); }
    };
    xhr.onerror = function () { uploading = false; btn.disabled = false; txt.textContent = 'Network error during upload'; toast('Network error during upload'); };
    xhr.send(file);
  });
  $('#q').addEventListener('input', renderUsers); $('#f').addEventListener('change', renderUsers); $('#lq').addEventListener('input', renderLogs);
  $('#out').addEventListener('click', function () { fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(function () {}).then(function () { location.href = '/login'; }); });
  setTab('users'); loadAll();
  setInterval(function () { if (!document.hidden && !uploading) { loadUsers(); loadLogs(); } }, 30000);
})(${boot});
</script>
</body>
</html>`;
}

module.exports = { renderPage, renderLogin, renderAdmin, wrapEmojis };
