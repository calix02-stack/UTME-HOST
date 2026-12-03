/* MyUTME Community v7 - WhatsApp-style chats, groups, friend suggestions, friend requests, delete messages/photos.
   Uses the app's own `supabase`, `state`, `isAdmin`. Run community-update.sql once in Supabase (adds delete + notification rules). */
(function () {
  'use strict';
  var JK = 'mu_pending_join', JD = 'mu_pending_dm', BUCKET = 'mu-chat', SEEN = 'mu_req_seen', PUSHX = 'mu_push_dismiss';

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return typeof state !== 'undefined' && state && state.authUser ? state.authUser.id : null; }
  function myName() { var st = (typeof state !== 'undefined' && state) ? state : {}, p = st.profile || {}; return p.username || p.full_name || (st.authUser && st.authUser.email ? st.authUser.email.split('@')[0] : 'Student'); }
  function siteAdmin() { try { return typeof isAdmin === 'function' && !!isAdmin(); } catch (e) { return false; } }
  function link(id) { return location.origin + '/?join=' + id; }
  function same(a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); }
  try {
    var jq = new URLSearchParams(location.search).get('join'); if (jq && /^[0-9a-f-]{36}$/i.test(jq)) { localStorage.setItem(JK, jq); history.replaceState(history.state, '', location.pathname + location.hash); }
    var dq = new URLSearchParams(location.search).get('dm'); if (dq && /^[0-9a-f-]{36}$/i.test(dq)) { localStorage.setItem(JD, dq); history.replaceState(history.state, '', location.pathname + location.hash); }
  } catch (e) {}

  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chat: '<path d="M4 5.5h16v11H10l-4.5 3.5V16.5H4z"/>',
    group: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c0-3.2 2.7-5 6-5s6 1.8 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M17.5 14.2c2.2.2 3.5 1.6 3.5 3.8"/>',
    find: '<circle cx="9.5" cy="8.5" r="3.4"/><path d="M3 19.5c0-3.2 2.8-5 6.5-5s6.5 1.8 6.5 5"/><path d="M19 7.5v6M16 10.5h6"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
    send: '<path d="M3 20.5l18-8.5L3 3.5v6.6l11 1.9-11 1.9z" fill="currentColor" stroke="none"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5"/>',
    reply: '<path d="M10 7L4 12.5l6 5.5v-3.5c5 0 8 1.2 10 4.5-.6-5.800-4-9-10-9.500z"/>',
    more: '<circle cx="12" cy="5.500" r="1.600" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.600" fill="currentColor" stroke="none"/><circle cx="12" cy="18.500" r="1.600" fill="currentColor" stroke="none"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
    lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 018 0v2.500"/>',
    link: '<path d="M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1"/>',
    users: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19.500c0-3.200 2.700-5 6-5s6 1.800 6 5"/>'
  };
  function ic(n, s) { s = s || 22; return '<svg class="mc-ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

  /* ---------- styles ---------- */
  var css =
    '#mu-cm{position:fixed;inset:0;z-index:9500;background:#E8EEE6;display:none;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#10241A;-webkit-tap-highlight-color:transparent}' +
    '#mu-cm.on{display:flex;justify-content:center;animation:mcIn .18s ease}@keyframes mcIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '#mu-cm *{box-sizing:border-box}#mu-cm button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;padding:0}#mu-cm .mc-ic{display:block;flex:none}' +
    '#mu-cm .mc-app{width:100%;max-width:760px;height:100%;display:flex;flex-direction:column;background:#fff;position:relative;overflow:hidden}' +
    '@media(min-width:800px){#mu-cm{background:#0B3B28}#mu-cm .mc-app{box-shadow:0 0 40px rgba(0,0,0,.35)}}' +
    '#mu-cm header{flex:none;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 8px 10px 6px;background:#0B6B45;color:#fff;min-height:60px}' +
    '#mu-cm header .mc-ib{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;color:#fff}#mu-cm header .mc-ib:active{background:rgba(255,255,255,.16)}' +
    '#mu-cm header .mc-ht{flex:1;min-width:0}#mu-cm header .mc-ht b{display:block;font-size:19px;font-weight:700;letter-spacing:.1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#mu-cm header .mc-ht small{display:block;font-size:12.5px;opacity:.82;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#mu-cm header.sel{background:#143D2B}#mu-cm header .mc-hav{width:40px;height:40px}' +
    '#mu-cm main{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#fff;position:relative}' +
    '#mu-cm main.chat{overflow:hidden;display:flex;flex-direction:column;background:#E8EEE6}' +
    '#mu-cm nav{flex:none;display:flex;background:#fff;border-top:1px solid #E3E9E2;padding-bottom:env(safe-area-inset-bottom,0px)}' +
    '#mu-cm nav button{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 0 8px;color:#6B7B72;font-size:11.5px;font-weight:600;position:relative}' +
    '#mu-cm nav button .mc-pill{width:58px;height:30px;border-radius:16px;display:grid;place-items:center;position:relative;transition:background .15s}' +
    '#mu-cm nav button.on{color:#0B6B45;font-weight:800}#mu-cm nav button.on .mc-pill{background:#D6EDDD}' +
    '#mu-cm .mc-bd{position:absolute;top:-8px;right:-2px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#18A558;color:#fff;font:700 11px/19px system-ui;text-align:center;border:2px solid #fff;box-sizing:content-box}' +
    '#mu-cm .mc-bd.red{background:#E2543A}' +
    /* lists */
    '#mu-cm .mc-sb{padding:10px 12px 6px;background:#fff;position:sticky;top:0;z-index:2}#mu-cm .mc-sb label{display:flex;align-items:center;gap:8px;background:#F0F4EF;border-radius:24px;padding:0 14px;height:44px;color:#6B7B72}' +
    '#mu-cm .mc-sb input{flex:1;min-width:0;border:0;background:none;outline:0;font:16px system-ui;color:#10241A}' +
    '#mu-cm .mc-li{display:flex;align-items:center;gap:13px;padding:10px 16px;cursor:pointer;min-height:68px}#mu-cm .mc-li:active{background:#F1F6F0}' +
    '#mu-cm .mc-av{width:50px;height:50px;border-radius:50%;color:#fff;display:grid;place-items:center;font-weight:800;font-size:20px;flex:none;letter-spacing:.2px}#mu-cm .mc-av.sq{border-radius:16px}' +
    '#mu-cm .mc-lb{flex:1;min-width:0;border-bottom:1px solid #EEF2ED;padding:6px 0 12px;margin:-6px 0 -12px}#mu-cm .mc-li:last-child .mc-lb{border-bottom:0}' +
    '#mu-cm .mc-l1,#mu-cm .mc-l2{display:flex;align-items:center;justify-content:space-between;gap:8px}' +
    '#mu-cm .mc-l1 b{font-size:16.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}#mu-cm .mc-l1 time{font-size:12px;color:#6B7B72;flex:none}#mu-cm .mc-l1 time.u{color:#18A558;font-weight:700}' +
    '#mu-cm .mc-l2{margin-top:3px}#mu-cm .mc-l2 span{font-size:14px;color:#667781;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
    '#mu-cm .mc-l2 .mc-n{flex:none;min-width:21px;height:21px;border-radius:11px;background:#18A558;color:#fff;font:700 12px/21px system-ui;text-align:center;padding:0 6px}' +
    '#mu-cm .mc-h{padding:16px 16px 6px;font-size:13px;font-weight:700;color:#0B6B45;letter-spacing:.2px}' +
    '#mu-cm .mc-btn{height:36px;padding:0 16px;border-radius:18px;background:#0B6B45;color:#fff;font-weight:700;font-size:14px;flex:none;white-space:nowrap}#mu-cm .mc-btn:active{filter:brightness(.9)}' +
    '#mu-cm .mc-btn.o{background:#fff;color:#0B6B45;border:1.5px solid #0B6B45}#mu-cm .mc-btn.g{background:#F0F4EF;color:#10241A}#mu-cm .mc-btn.r{background:#fff;color:#C2362B;border:1.5px solid #E7B9B4}#mu-cm .mc-btn.full{width:100%;height:46px;border-radius:23px;font-size:15.5px}' +
    '#mu-cm .mc-acts{display:flex;gap:8px;flex:none}' +
    '#mu-cm .mc-count{margin:8px 16px 4px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#0B6B45,#0F8556);color:#fff;display:flex;align-items:center;gap:12px}' +
    '#mu-cm .mc-count .ci{width:44px;height:44px;border-radius:14px;background:rgba(255,255,255,.16);display:grid;place-items:center}#mu-cm .mc-count b{display:block;font-size:22px;line-height:1.1}#mu-cm .mc-count span{font-size:13px;opacity:.9}' +
    '#mu-cm .mc-more{display:block;margin:10px auto 22px;height:42px;padding:0 22px;border-radius:21px;background:#E6F2E9;color:#0B6B45;font-weight:700}' +
    '#mu-cm .mc-empty{text-align:center;padding:48px 28px;color:#667781}#mu-cm .mc-empty .eb{width:84px;height:84px;border-radius:50%;background:#E6F2E9;color:#0B6B45;display:grid;place-items:center;margin:0 auto 14px}' +
    '#mu-cm .mc-empty b{display:block;color:#10241A;font-size:17px;margin-bottom:5px}#mu-cm .mc-empty p{margin:0 0 16px;font-size:14.5px;line-height:1.45}' +
    '#mu-cm .mc-fab{position:absolute;right:18px;bottom:calc(82px + env(safe-area-inset-bottom,0px));width:58px;height:58px;border-radius:18px;background:#C9A227;color:#10241A;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.28);z-index:3}' +
    '#mu-cm .mc-fab[hidden]{display:none}' +
    '#mu-cm .mc-note{margin:8px 14px;padding:12px 14px;border-radius:14px;background:#FFF7DA;color:#5C4A00;font-size:13.5px;display:flex;align-items:center;gap:10px}#mu-cm .mc-note p{margin:0;flex:1}' +
    '#mu-cm .mc-err{padding:30px 22px;text-align:center}#mu-cm .mc-err h3{margin:0 0 6px}#mu-cm .mc-err p{margin:0 0 14px;color:#667781}' +
    /* chat */
    '#mu-cm .mc-msgs{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;padding:10px 10px 8px;background-color:#E8EEE6;background-image:radial-gradient(rgba(11,107,69,.07) 1.2px,transparent 1.3px);background-size:22px 22px}' +
    '#mu-cm .mc-day{align-self:center;margin:10px 0 6px}#mu-cm .mc-day span{display:block;background:rgba(255,255,255,.92);color:#51655A;font-size:12px;font-weight:600;padding:5px 12px;border-radius:9px;box-shadow:0 1px 2px rgba(0,0,0,.08)}' +
    '#mu-cm .mc-m{position:relative;width:fit-content;min-width:78px;max-width:84%;margin:2px 0;padding:6px 10px 6px;border-radius:12px 12px 12px 3px;background:#fff;align-self:flex-start;box-shadow:0 1px 1.5px rgba(0,0,0,.12);word-wrap:break-word;overflow-wrap:anywhere;font-size:15.5px;line-height:1.38;transition:transform .12s;user-select:none;-webkit-user-select:none}' +
    '#mu-cm .mc-m.me{align-self:flex-end;background:#DBF4CF;border-radius:12px 12px 3px 12px}#mu-cm .mc-m.sel{outline:2px solid #0B6B45;outline-offset:1px}#mu-cm .mc-m.gap{margin-top:8px}' +
    '#mu-cm .mc-nm{display:block;font-weight:700;font-size:13px;margin-bottom:2px}#mu-cm .mc-nm em{font-style:normal;font-weight:700;font-size:10px;background:#C9A227;color:#fff;border-radius:6px;padding:1px 6px;margin-left:6px}' +
    '#mu-cm .mc-tm{float:right;font-size:11px;color:#667781;margin:9px 0 -2px 12px}#mu-cm .mc-t{white-space:pre-wrap}' +
    '#mu-cm .mc-q{border-left:4px solid #0B6B45;background:rgba(11,107,69,.1);border-radius:8px;padding:5px 9px;margin:1px 0 6px}#mu-cm .mc-q b{display:block;font-size:12.5px;color:#0B6B45}#mu-cm .mc-q span{display:block;font-size:13px;color:#445;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:62vw}' +
    '#mu-cm .mc-img{display:block;width:100%;max-width:260px;max-height:320px;object-fit:cover;border-radius:8px;margin:2px 0 3px;background:#d9e2d8;cursor:zoom-in}' +
    '#mu-cm .mc-comp{flex:none;padding:6px 8px calc(8px + env(safe-area-inset-bottom,0px));background:transparent}' +
    '#mu-cm .mc-rb{display:flex;align-items:center;gap:8px;background:#fff;border-left:4px solid #0B6B45;border-radius:12px 12px 0 0;padding:7px 8px 7px 11px;margin:0 52px -6px 0;position:relative;z-index:1}#mu-cm .mc-rb[hidden]{display:none}#mu-cm .mc-rb div{flex:1;min-width:0}' +
    '#mu-cm .mc-rb b{display:block;font-size:12.5px;color:#0B6B45}#mu-cm .mc-rb span{display:block;font-size:13px;color:#51655A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mu-cm .mc-rb button{width:30px;height:30px;color:#667781}' +
    '#mu-cm .mc-crow{display:flex;align-items:flex-end;gap:7px}#mu-cm .mc-pillbox{flex:1;display:flex;align-items:center;background:#fff;border-radius:24px;min-height:48px;padding:0 4px 0 16px;box-shadow:0 1px 2px rgba(0,0,0,.1)}' +
    '#mu-cm .mc-pillbox input{flex:1;min-width:0;border:0;outline:0;background:none;font:16px system-ui;color:#10241A;padding:12px 0}#mu-cm .mc-pillbox button{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#667781}' +
    '#mu-cm .mc-sendb{width:48px;height:48px;border-radius:50%;background:#0B6B45;color:#fff;display:grid;place-items:center;flex:none;box-shadow:0 1px 3px rgba(0,0,0,.25)}#mu-cm .mc-sendb:active{filter:brightness(.88)}#mu-cm button:disabled{opacity:.5}' +
    '#mu-cm .mc-lockbar{padding:14px;text-align:center;font-size:13.5px;color:#51655A;background:#F4F7F3;border-top:1px solid #E3E9E2}#mu-cm .mc-lockbar .mc-ic{display:inline-block;vertical-align:-4px;margin-right:4px}' +
    '#mu-cm .mc-nomsg{align-self:center;margin:auto;background:rgba(255,255,255,.92);padding:10px 16px;border-radius:12px;color:#51655A;font-size:14px}' +
    /* sheets, toast, lightbox */
    '#mu-cm .mc-sbg{position:absolute;inset:0;background:rgba(0,0,0,.45);z-index:20;display:flex;align-items:flex-end;animation:mcFade .15s ease}@keyframes mcFade{from{opacity:0}to{opacity:1}}' +
    '#mu-cm .mc-sheet{width:100%;max-height:86%;overflow-y:auto;background:#fff;border-radius:22px 22px 0 0;padding:10px 18px calc(18px + env(safe-area-inset-bottom,0px));animation:mcUp .2s ease}@keyframes mcUp{from{transform:translateY(40px)}to{transform:none}}' +
    '#mu-cm .mc-grab{width:40px;height:4px;border-radius:2px;background:#D4DCD3;margin:0 auto 14px}#mu-cm .mc-sheet h3{margin:0 0 6px;font-size:19px}#mu-cm .mc-sheet p{margin:0 0 14px;color:#51655A;font-size:14.5px;line-height:1.45}' +
    '#mu-cm .mc-sheet input,#mu-cm .mc-sheet textarea{width:100%;border:1.5px solid #D4DCD3;border-radius:14px;padding:13px 14px;font:16px system-ui;margin:0 0 10px;outline:0;color:#10241A;background:#fff}#mu-cm .mc-sheet input:focus{border-color:#0B6B45}' +
    '#mu-cm .mc-sheet .mc-btn+.mc-btn{margin-top:8px}#mu-cm .mc-ginfo{text-align:center;margin-bottom:12px}#mu-cm .mc-ginfo .mc-av{width:78px;height:78px;font-size:32px;margin:0 auto 8px;border-radius:24px}#mu-cm .mc-ginfo b{font-size:20px;display:block}#mu-cm .mc-ginfo span{color:#667781;font-size:13.5px}' +
    '#mu-cm .mc-tag{font-size:11px;font-weight:700;color:#7A5F00;background:#F6E9B5;border-radius:6px;padding:2px 7px;margin-left:8px}' +
    '#mu-cm .mc-lb2{position:absolute;inset:0;z-index:30;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}#mu-cm .mc-lb2 img{max-width:100%;max-height:100%;object-fit:contain}' +
    '#mu-cm .mc-lb2 button{position:absolute;top:calc(10px + env(safe-area-inset-top,0px));left:8px;width:44px;height:44px;color:#fff;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center}' +
    '#mu-cm button:focus-visible,#mu-cm input:focus-visible{outline:3px solid #C9A227;outline-offset:1px}' +
    '#mc-toast{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translate(-50%,-140%);z-index:9700;background:#10241A;color:#fff;padding:12px 18px;border-radius:14px;font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:min(92vw,420px);transition:transform .25s ease;display:flex;gap:10px;align-items:center}#mc-toast.on{transform:translate(-50%,0)}#mc-toast.tap{cursor:pointer}' +
    '#mc-banner{position:fixed;left:12px;right:12px;bottom:12px;z-index:9400;background:#0B6B45;color:#fff;padding:12px 14px;border-radius:14px;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)}' +
    '.mc-dot{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#E2543A;color:#fff;font:700 11px/18px system-ui,sans-serif;text-align:center;pointer-events:none}' +
    '@media(prefers-reduced-motion:reduce){#mu-cm *{animation:none!important;transition:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- state ---------- */
  var root, app, head, main, navEl, timer = null, tab = 'chats', view = null, U = {}, lastTot = null, lastMark = {}, reqCount = 0, swiped = 0, toastT = null;
  var S = { comms: null, mine: {}, counts: {}, people: null, fr: null, err: '', q: '', nmap: {}, dept: {}, sug: 20, lastD: {}, lastC: {} };
  var PAL = ['#0B6B45', '#2563A8', '#B4531F', '#7A3DB5', '#A8324F', '#1F7A8C', '#8A6D00', '#4B5D2A'];
  function colorFor(uid) { var h = 0, t = String(uid || ''); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return PAL[h % PAL.length]; }
  function avatar(uid, name, cls) { return '<span class="mc-av ' + (cls || '') + '" style="background:' + colorFor(uid) + '">' + esc(String(name || '?').trim().charAt(0).toUpperCase() || '?') + '</span>'; }
  function utotal() { var t = 0; Object.keys(U).forEach(function (k) { t += U[k]; }); return t; }
  function badge(n, red) { return n > 0 ? '<span class="mc-bd' + (red ? ' red' : '') + '">' + (n > 99 ? '99+' : n) + '</span>' : ''; }
  function ensureBadges() {
    var t = utotal() + reqCount;
    document.querySelectorAll('[data-action="open-community"]').forEach(function (b) {
      b.style.position = 'relative'; var d = b.querySelector('.mc-dot');
      if (t > 0) { if (!d) { d = document.createElement('span'); d.className = 'mc-dot'; b.appendChild(d); } d.textContent = t > 99 ? '99+' : t; } else if (d) d.remove();
    });
  }
  function toast(msg, onTap) {
    var t = document.getElementById('mc-toast'); if (!t) { t = document.createElement('div'); t.id = 'mc-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); t.addEventListener('click', function () { var f = t._tap; t.classList.remove('on'); if (f) f(); }); }
    t.textContent = msg; t._tap = onTap || null; t.classList.toggle('tap', !!onTap); void t.offsetWidth; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, onTap ? 6000 : 3200);
  }
  async function notifyPhone(title, body, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
      var reg = await navigator.serviceWorker.ready;
      reg.showNotification(title, { body: body, icon: 'icon-192.png', badge: 'icon-192.png', tag: tag || 'mu-community', renotify: true, data: { url: './' } });
    } catch (e) {}
  }
  function errKind(e) {
    var m = String((e && (e.message || e.details)) || e || ''), c = String((e && e.code) || '');
    if (!navigator.onLine || /fetch|network|timeout|timed out|abort|load failed|offline|connection/i.test(m)) return 'offline';
    if (/^(42P01|42883|PGRST202|PGRST205)$/.test(c) || /does not exist|schema cache|could not find the (table|function)/i.test(m)) return 'setup';
    return 'other';
  }
  function errCard() {
    if (S.err === 'setup') return '<div class="mc-err"><h3>Community not set up yet</h3><p>Run <b>community-setup.sql</b> once in your Supabase SQL editor, then reopen Community.</p></div>';
    var off = S.err === 'offline';
    return '<div class="mc-err"><h3>' + (off ? 'No internet connection' : 'Could not load Community') + '</h3><p>' + (off ? 'Check your network and try again.' : 'Something went wrong. Please try again.') + '</p><button class="mc-btn" data-a="retry">Try again</button></div>';
  }
  function hhmm(d) { try { return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function dayLabel(d) { var n = new Date(), y = new Date(Date.now() - 864e5); if (d.toDateString() === n.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday'; try { return d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d.toDateString(); } }
  function listTime(iso) { if (!iso) return ''; var d = new Date(iso), n = new Date(), y = new Date(Date.now() - 864e5); if (d.toDateString() === n.toDateString()) return hhmm(d); if (d.toDateString() === y.toDateString()) return 'Yesterday'; try { return d.toLocaleDateString([], { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }
  function nameOf(uid) { if (same(uid, me())) return 'You'; return (S.nmap && S.nmap[uid]) || ((S.people || []).filter(function (x) { return x.user_id === uid; })[0] || {}).display_name || 'Student'; }
  function deptOf(uid) { return (S.dept && S.dept[uid]) || ''; }
  function senderName(uid, author) { if (same(uid, me())) return 'You'; return (S.nmap && S.nmap[uid]) || author || 'Student'; }
  function comm(id) { return (S.comms || []).filter(function (x) { return x.id === id; })[0]; }
  function isOwner(c) { return !!c && c.owner_id === me(); }
  function canPost() { if (!view || view.type !== 'c') return true; var c = comm(view.id); return !c || !c.locked || isOwner(c) || siteAdmin(); }
  function relation(uid) { return (S.fr || []).filter(function (f) { return (f.requester === me() && f.addressee === uid) || (f.addressee === me() && f.requester === uid); })[0] || null; }

  /* reply quote is packed into the body with an invisible marker (same format as before, old messages still work) */
  var Q = '\u2063';
  function enc(t) { var r = view && view.reply; if (!r) return t; return Q + JSON.stringify({ u: r.u, a: String(r.a).slice(0, 24), t: String(r.t).slice(0, 70), i: r.i || '' }) + Q + t; }
  function dec(b) { b = b || ''; if (b.charAt(0) === Q) { var j = b.indexOf(Q, 1); if (j > 0) { try { return { q: JSON.parse(b.slice(1, j)), text: b.slice(j + 1) }; } catch (e) {} } } return { q: null, text: b }; }
  function preview(m) { var p = dec(m.body); return p.text || (m.image_path ? '\uD83D\uDCF7 Photo' : ''); }

  /* ---------- data ---------- */
  async function ensurePerson() {
    var row = { user_id: me(), display_name: myName(), updated_at: new Date().toISOString() }, dep = (typeof state !== 'undefined' && state && state.profile && state.profile.department) || '';
    try { var r = await supabase.from('mu_people').upsert(dep ? Object.assign({ department: dep }, row) : row); if (r && r.error && dep) await supabase.from('mu_people').upsert(row); } catch (e) {}
  }
  async function loadGroups() {
    try {
      var a = await supabase.from('mu_communities').select('id,name,description,owner_id,locked').order('created_at', { ascending: false }).limit(80), b = await supabase.from('mu_members').select('community_id,user_id').limit(4000);
      if (a.error || b.error) throw (a.error || b.error);
      S.comms = a.data || []; S.mine = {}; S.counts = {};
      (b.data || []).forEach(function (m) { S.counts[m.community_id] = (S.counts[m.community_id] || 0) + 1; if (m.user_id === me()) S.mine[m.community_id] = 1; }); S.err = '';
    } catch (e) { S.comms = null; S.err = errKind(e); }
    draw(); loadPreviews();
  }
  async function loadPeople(silent) {
    try {
      var plist, pr = await supabase.rpc('mu_all_people');
      if (pr.error || !Array.isArray(pr.data)) { var p = await supabase.from('mu_people').select('user_id,display_name,department').order('display_name').limit(5000); if (p.error) p = await supabase.from('mu_people').select('user_id,display_name').order('display_name').limit(5000); if (p.error) throw p.error; plist = p.data || []; }
      else plist = pr.data.map(function (x) { return { user_id: x.user_id, display_name: x.display_name, department: x.department }; });
      S.dept = {}; plist.forEach(function (x) { if (x.department) S.dept[x.user_id] = x.department; });
      var f = await supabase.from('mu_friends').select('id,requester,addressee,status').limit(3000); if (f.error) throw f.error;
      S.nmap = {}; plist.forEach(function (x) { S.nmap[x.user_id] = x.display_name; }); S.people = plist; S.fr = f.data || []; S.err = '';
    } catch (e) { if (!silent || !S.people) { S.people = null; S.err = errKind(e); } }
    if (!silent) draw();
    loadPreviews();
  }
  var pvBusy = false;
  async function loadPreviews() {
    if (pvBusy || !me() || !window.supabase) return; pvBusy = true;
    try {
      var d = await supabase.from('mu_dms').select('sender,recipient,body,image_path,created_at').or('sender.eq.' + me() + ',recipient.eq.' + me()).order('created_at', { ascending: false }).limit(300);
      if (!d.error) { var ld = {}; (d.data || []).forEach(function (m) { var o = same(m.sender, me()) ? m.recipient : m.sender; if (!ld[o]) ld[o] = { t: preview(m), at: m.created_at, mine: same(m.sender, me()) }; }); S.lastD = ld; }
      var ids = Object.keys(S.mine); 
      if (ids.length) { var c = await supabase.from('mu_messages').select('community_id,user_id,author,body,image_path,created_at').in('community_id', ids).order('created_at', { ascending: false }).limit(400);
        if (!c.error) { var lc = {}; (c.data || []).forEach(function (m) { if (!lc[m.community_id]) lc[m.community_id] = { t: preview(m), at: m.created_at, who: same(m.user_id, me()) ? 'You' : (S.nmap[m.user_id] || m.author || 'Student') }; }); S.lastC = lc; } }
    } catch (e) {}
    pvBusy = false; if (root && root.classList.contains('on') && !view) { var ae = document.activeElement; if (!(ae && ae.id === 'mc-s')) draw(); }
  }
  async function refreshUnread() {
    if (!me() || !window.supabase) { U = {}; reqCount = 0; ensureBadges(); return; }
    try {
      var r = await supabase.rpc('mu_unread');
      if (!r.error) { var nu = {}; (r.data || []).forEach(function (x) { nu[x.k] = Number(x.n) || 0; }); U = nu; var t = utotal(); if (lastTot !== null && t > lastTot && document.hidden) notifyPhone('MyUTME Community', (t - lastTot) === 1 ? 'You have a new message.' : 'You have ' + (t - lastTot) + ' new messages.', 'mu-community'); lastTot = t; }
    } catch (e) {}
    await pollRequests();
    ensureBadges(); if (root && root.classList.contains('on') && !view) { var ae = document.activeElement; if (!(ae && ae.id === 'mc-s')) draw(); }
  }
  function seenSet() { try { var a = JSON.parse(localStorage.getItem(SEEN + '_' + me()) || 'null'); return Array.isArray(a) ? a : null; } catch (e) { return null; } }
  function saveSeen(a) { try { localStorage.setItem(SEEN + '_' + me(), JSON.stringify(a.slice(-300))); } catch (e) {} }
  async function pollRequests() {
    try {
      var r = await supabase.from('mu_friends').select('id,requester').eq('addressee', me()).eq('status', 'pending').limit(100); if (r.error) return;
      var rows = r.data || [], before = reqCount; reqCount = rows.length;
      var seen = seenSet(), ids = rows.map(function (x) { return x.id; });
      if (seen === null) { saveSeen(ids); }
      else {
        var fresh = rows.filter(function (x) { return seen.indexOf(x.id) === -1; });
        if (fresh.length) {
          var missing = fresh.map(function (x) { return x.requester; }).filter(function (u) { return !S.nmap[u]; });
          if (missing.length) { try { var pp = await supabase.from('mu_people').select('user_id,display_name').in('user_id', missing); (pp.data || []).forEach(function (x) { S.nmap[x.user_id] = x.display_name; }); } catch (e) {} }
          var onReq = root && root.classList.contains('on') && !view && tab === 'requests';
          if (!onReq) {
            var msg = fresh.length === 1 ? nameOf(fresh[0].requester) + ' sent you a friend request' : fresh.length + ' new friend requests';
            if (document.hidden) notifyPhone('New friend request', msg, 'mu-friend-req'); else toast(msg, function () { open('requests'); });
          }
          saveSeen(seen.concat(fresh.map(function (x) { return x.id; })));
        }
      }
      if (before !== reqCount && root && root.classList.contains('on') && !view && (tab === 'requests' || tab === 'find')) loadPeople(true);
    } catch (e) {}
  }
  function markReqSeen() { if (!me() || !S.fr) return; var ids = S.fr.filter(function (f) { return f.status === 'pending' && f.addressee === me(); }).map(function (f) { return f.id; }); var s = seenSet() || []; saveSeen(s.concat(ids.filter(function (i) { return s.indexOf(i) === -1; }))); }
  async function markRead(v) {
    if (!v || !me()) return; var k = (v.type === 'c' ? 'c:' : 'd:') + v.id; if (Date.now() - (lastMark[k] || 0) < 6000) return; lastMark[k] = Date.now(); U[k] = 0; ensureBadges();
    try { await supabase.from('mu_reads').upsert({ user_id: me(), k: k, last_read: new Date().toISOString() }); } catch (e) {}
  }

  /* ---------- list screens ---------- */
  function pushNote() {
    var dis = false; try { dis = localStorage.getItem(PUSHX) === '1'; } catch (e) {}
    if (dis || !('Notification' in window) || Notification.permission === 'granted') return '';
    return '<div class="mc-note"><p><b>Get alerts on your phone</b><br>Know when someone messages you or sends a friend request.</p><button class="mc-btn" data-a="push">Turn on</button><button data-a="pushx" aria-label="Dismiss" style="width:30px;height:30px">' + ic('close', 18) + '</button></div>';
  }
  function searchBox(ph) { return '<div class="mc-sb"><label>' + ic('search', 20) + '<input id="mc-s" type="text" placeholder="' + esc(ph) + '" value="' + esc(S.q) + '" autocomplete="off"></label></div>'; }
  function emptyState(icon, title, text, btn) { return '<div class="mc-empty"><div class="eb">' + ic(icon, 40) + '</div><b>' + esc(title) + '</b><p>' + esc(text) + '</p>' + (btn || '') + '</div>'; }

  function chatsList() {
    var m = me(), q = S.q.toLowerCase();
    var friends = S.fr.filter(function (f) { return f.status === 'accepted'; }).map(function (f) { return f.requester === m ? f.addressee : f.requester; })
      .filter(function (u) { return !q || nameOf(u).toLowerCase().indexOf(q) !== -1; });
    friends.sort(function (a, b) { var x = (S.lastD[a] || {}).at || '', y = (S.lastD[b] || {}).at || ''; return x === y ? nameOf(a).localeCompare(nameOf(b)) : (x < y ? 1 : -1); });
    if (!friends.length) return q ? emptyState('search', 'No match', 'No friend with that name.') : emptyState('chat', 'No chats yet', 'Add friends from the Find tab, then start chatting here.', '<button class="mc-btn" data-a="gofind">Find friends</button>');
    return friends.map(function (u) {
      var l = S.lastD[u], n = U['d:' + u] || 0;
      return '<div class="mc-li" data-a="dm" data-i="' + esc(u) + '">' + avatar(u, nameOf(u)) + '<div class="mc-lb"><div class="mc-l1"><b>' + esc(nameOf(u)) + '</b><time class="' + (n ? 'u' : '') + '">' + esc(l ? listTime(l.at) : '') + '</time></div><div class="mc-l2"><span>' + (l ? (l.mine ? 'You: ' : '') + esc(l.t) : 'Say hello') + '</span>' + (n ? '<i class="mc-n">' + (n > 99 ? '99+' : n) + '</i>' : '') + '</div></div></div>';
    }).join('');
  }
  function groupRow(c, joined) {
    var l = S.lastC[c.id], n = U['c:' + c.id] || 0, cnt = S.counts[c.id] || 0, sub;
    if (joined && l) sub = esc(l.who) + ': ' + esc(l.t); else sub = esc(c.description || (cnt + ' member' + (cnt === 1 ? '' : 's')));
    return '<div class="mc-li" ' + (joined ? 'data-a="openc" data-i="' + esc(c.id) + '"' : '') + '>' + avatar(c.id, c.name, 'sq') + '<div class="mc-lb"><div class="mc-l1"><b>' + esc(c.name) + (c.locked ? ' \uD83D\uDD12' : '') + '</b>' + (joined ? '<time class="' + (n ? 'u' : '') + '">' + esc(l ? listTime(l.at) : '') + '</time>' : '') + '</div><div class="mc-l2"><span>' + (joined ? sub : cnt + ' member' + (cnt === 1 ? '' : 's') + (c.description ? ' \u00B7 ' + esc(c.description) : '')) + '</span>' + (joined ? (n ? '<i class="mc-n">' + (n > 99 ? '99+' : n) + '</i>' : '') : '<button class="mc-btn o" data-a="join" data-i="' + esc(c.id) + '">Join</button>') + '</div></div></div>';
  }
  function groupsList() {
    var q = S.q.toLowerCase(), all = S.comms.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) !== -1; });
    var mine = all.filter(function (c) { return S.mine[c.id] || siteAdmin(); }), other = all.filter(function (c) { return !(S.mine[c.id] || siteAdmin()); });
    mine.sort(function (a, b) { var x = (S.lastC[a.id] || {}).at || '', y = (S.lastC[b.id] || {}).at || ''; return x < y ? 1 : x > y ? -1 : 0; });
    var h = '';
    if (!all.length) return q ? emptyState('search', 'No match', 'No group with that name.') : emptyState('group', 'No groups yet', 'Start the first study group and invite your friends.', '<button class="mc-btn" data-a="newgroup">Create a group</button>');
    if (mine.length) h += '<div class="mc-h">Your groups</div>' + mine.map(function (c) { return groupRow(c, true); }).join('');
    if (other.length) h += '<div class="mc-h">Discover groups</div>' + other.map(function (c) { return groupRow(c, false); }).join('');
    return h;
  }
  function seedRank(uid) { var s = me() + new Date().toDateString() + uid, h = 7; for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h; }
  function findList() {
    var m = me(), q = S.q.toLowerCase(), rel = {};
    S.fr.forEach(function (f) { rel[f.requester === m ? f.addressee : f.requester] = 1; });
    var sug = S.people.filter(function (p) { return p.user_id !== m && !rel[p.user_id] && (!q || String(p.display_name).toLowerCase().indexOf(q) !== -1); });
    if (q) sug.sort(function (a, b) { return String(a.display_name).localeCompare(String(b.display_name)); }); else sug.sort(function (a, b) { return seedRank(a.user_id) - seedRank(b.user_id); });
    var shown = sug.slice(0, S.sug), h = '';
    h += '<div class="mc-h">' + (q ? 'Results' : 'Suggested for you') + '</div>';
    if (!shown.length) return h + emptyState('users', q ? 'No student found' : 'No more suggestions', q ? 'Try another username.' : 'You have connected with everyone for now.');
    h += shown.map(function (p) { return '<div class="mc-li">' + avatar(p.user_id, p.display_name) + '<div class="mc-lb"><div class="mc-l1"><b>' + esc(p.display_name) + '</b></div><div class="mc-l2"><span>' + esc(deptOf(p.user_id)) + '</span><button class="mc-btn" data-a="add" data-i="' + esc(p.user_id) + '">Add</button></div></div></div>'; }).join('');
    if (sug.length > shown.length) h += '<button class="mc-more" data-a="more">Show 5 more</button>'; else h += '<div style="height:20px"></div>';
    return h;
  }
  function requestsPage() {
    var m = me(), pend = S.fr.filter(function (f) { return f.status === 'pending' && f.addressee === m; }), sent = S.fr.filter(function (f) { return f.status === 'pending' && f.requester === m; }), h = '';
    if (!pend.length && !sent.length) return emptyState('bell', 'No requests', 'When someone sends you a friend request, it shows up here.', '<button class="mc-btn" data-a="gofind">Find friends</button>');
    if (pend.length) h += '<div class="mc-h">Friend requests (' + pend.length + ')</div>' + pend.map(function (f) { return '<div class="mc-li">' + avatar(f.requester, nameOf(f.requester)) + '<div class="mc-lb"><div class="mc-l1"><b>' + esc(nameOf(f.requester)) + '</b></div><div class="mc-l2"><span>' + esc(deptOf(f.requester) || 'Wants to be your friend') + '</span></div><div class="mc-acts" style="margin-top:8px"><button class="mc-btn" data-a="accept" data-i="' + f.id + '">Confirm</button><button class="mc-btn g" data-a="decline" data-i="' + f.id + '">Delete</button></div></div></div>'; }).join('');
    if (sent.length) h += '<div class="mc-h">Sent requests (' + sent.length + ')</div>' + sent.map(function (f) { return '<div class="mc-li">' + avatar(f.addressee, nameOf(f.addressee)) + '<div class="mc-lb"><div class="mc-l1"><b>' + esc(nameOf(f.addressee)) + '</b></div><div class="mc-l2"><span>' + esc(deptOf(f.addressee) || 'Request sent') + '</span><button class="mc-btn g" data-a="decline" data-i="' + f.id + '">Cancel</button></div></div></div>'; }).join('');
    return h;
  }
  function needs() { if (S.err) return errCard(); if (tab === 'groups') { if (S.comms === null) { loadGroups(); return '<div class="mc-empty"><p>Loading\u2026</p></div>'; } } else if (S.fr === null || S.people === null) { loadPeople(); return '<div class="mc-empty"><p>Loading\u2026</p></div>'; } return null; }
  function shell() {
    var w = needs(); if (w) return w;
    if (tab === 'groups') return searchBox('Search groups') + '<div id="mc-list">' + groupsList() + '</div>';
    if (tab === 'find') return searchBox('Search by username') + '<div id="mc-list">' + findList() + '</div>';
    if (tab === 'requests') return '<div id="mc-list">' + requestsPage() + '</div>';
    return pushNote() + searchBox('Search friends') + '<div id="mc-list">' + chatsList() + '</div>';
  }
  function updateList() { var l = document.getElementById('mc-list'); if (!l || needs()) return; l.innerHTML = { chats: chatsList, groups: groupsList, find: findList, requests: requestsPage }[tab](); }

  var TABS = [['chats', 'Chats', 'chat'], ['groups', 'Groups', 'group'], ['find', 'Find', 'find'], ['requests', 'Requests', 'bell']];
  function renderNav() {
    var cn = 0, dn = 0; Object.keys(U).forEach(function (k) { if (k[0] === 'c') cn += U[k]; else dn += U[k]; });
    var bd = { chats: dn, groups: cn, find: 0, requests: reqCount };
    navEl.innerHTML = TABS.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '" aria-label="' + t[1] + '"><span class="mc-pill">' + ic(t[2], 23) + badge(bd[t[0]], t[0] === 'requests') + '</span>' + t[1] + '</button>'; }).join('');
  }
  function renderHead() {
    head.className = ''; head.innerHTML = '<button class="mc-ib" data-close aria-label="Close community">' + ic('back', 24) + '</button><div class="mc-ht"><b>Community</b></div>';
  }
  function draw() {
    if (!root || !root.classList.contains('on')) return; renderNav(); var fb = document.getElementById('mc-fab'); if (fb) fb.hidden = !(tab === 'groups' && !view && !S.err && S.comms); if (view) return;
    var ae = document.activeElement; if (ae && ae.id === 'mc-s') { updateList(); return; }
    renderHead(); app.classList.remove('in-chat'); navEl.style.display = ''; main.className = '';
    var sc = main.scrollTop; main.innerHTML = shell(); main.scrollTop = sc;
  }

  /* ---------- chat ---------- */
  function chatHead() {
    var c = view.type === 'c' ? comm(view.id) : null, m = view.sel != null && view.rows ? view.rows[view.sel] : null;
    if (m) {
      var can = canDelete(m);
      head.className = 'sel'; head.innerHTML = '<button class="mc-ib" data-a="unsel" aria-label="Cancel selection">' + ic('close', 24) + '</button><div class="mc-ht"><b>1 selected</b></div><button class="mc-ib" data-a="reply" data-k="' + view.sel + '" aria-label="Reply">' + ic('reply', 22) + '</button>' + (can ? '<button class="mc-ib" data-a="delask" data-k="' + view.sel + '" aria-label="Delete message">' + ic('trash', 22) + '</button>' : '');
      return;
    }
    var title = view.title || 'Chat', subt = c ? ((S.counts[c.id] || 0) + ' member' + ((S.counts[c.id] || 0) === 1 ? '' : 's') + (c.locked ? ' \u00B7 locked' : '')) : deptOf(view.id);
    head.className = ''; head.innerHTML = '<button class="mc-ib" data-a="back" aria-label="Back">' + ic('back', 24) + '</button>' + avatar(view.id, title, (c ? 'sq ' : '') + 'mc-hav') + '<div class="mc-ht" ' + (c ? 'data-a="info" style="cursor:pointer"' : '') + '><b>' + esc(title) + '</b><small>' + esc(subt) + '</small></div>' + (c ? '<button class="mc-ib" data-a="info" aria-label="Group info">' + ic('more', 22) + '</button>' : '');
  }
  function chatShell() {
    var locked = !canPost();
    return '<div class="mc-msgs" id="mc-msgs"></div><div class="mc-comp">' + (locked ? '<div class="mc-lockbar" style="margin:0 -8px -8px">' + ic('lock', 16) + 'Only the group admin can send messages</div>' :
      '<div class="mc-rb" id="mc-rb" hidden></div><div class="mc-crow"><div class="mc-pillbox"><input id="mc-in" type="text" placeholder="Message" autocomplete="off" enterkeyhint="send"><input type="file" id="mc-f" accept="image/*" hidden><button data-a="img" id="mc-imgb" aria-label="Send photo">' + ic('image', 24) + '</button></div><button class="mc-sendb" data-a="send" aria-label="Send">' + ic('send', 22) + '</button></div>') + '</div>';
  }
  function imgUrl(p) { try { return supabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl; } catch (e) { return ''; } }
  async function fetchMsgs(isC) {
    var cols = isC ? 'id,user_id,author,body,image_path,created_at' : 'id,sender,body,image_path,created_at', v = view;
    function build(c) { return isC ? supabase.from('mu_messages').select(c).eq('community_id', v.id).order('created_at').limit(300) : supabase.from('mu_dms').select(c).or('and(sender.eq.' + me() + ',recipient.eq.' + v.id + '),and(sender.eq.' + v.id + ',recipient.eq.' + me() + ')').order('created_at').limit(300); }
    var r = await build(cols); if (r.error && /\bid\b|column/i.test(String(r.error.message || ''))) r = await build(cols.replace('id,', '')); return r;
  }
  function canDelete(m) {
    if (!m || !m.id) return false; var uid = m.user_id || m.sender;
    if (same(uid, me())) return true;
    return view.type === 'c' && (isOwner(comm(view.id)) || siteAdmin());
  }
  async function pull() {
    if (!view) return; var v = view, el = document.getElementById('mc-msgs'); if (!el) return; markRead(v);
    try {
      if (S.people === null && S.err !== 'setup') await loadPeople(true);
      var isC = v.type === 'c', r = await fetchMsgs(isC); if (r.error) throw r.error; if (v !== view) return;
      var rows = r.data || [], sig = rows.map(function (m) { return m.id || m.created_at; }).join(',') + '|' + Object.keys(S.nmap || {}).length;
      if (el.dataset.sig === sig && el.dataset.v === String(v.id)) return;
      var near = el.scrollHeight - el.scrollTop - el.clientHeight < 90, keep = el.scrollTop, first = !el.dataset.s, cur = isC ? (comm(v.id) || {}) : {}, prevDay = '', prevU = null, html = '';
      v.rows = rows; if (v.sel != null) { v.sel = null; chatHead(); }
      rows.forEach(function (m, i) {
        var uid = m.user_id || m.sender, mine = same(uid, me()), d = new Date(m.created_at), day = d.toDateString(), p = dec(m.body), newDay = day !== prevDay;
        if (newDay) { prevDay = day; prevU = null; html += '<div class="mc-day"><span>' + esc(dayLabel(d)) + '</span></div>'; }
        var showName = isC && !mine && !same(prevU, uid); prevU = uid;
        html += '<div class="mc-m' + (mine ? ' me' : '') + (showName || (i && !newDay && rows[i - 1] && !same(rows[i - 1].user_id || rows[i - 1].sender, uid)) ? ' gap' : '') + '" data-k="' + i + '">' +
          (showName ? '<span class="mc-nm" style="color:' + colorFor(uid) + '">' + esc(senderName(uid, m.author)) + (cur.owner_id && uid === cur.owner_id ? '<em>admin</em>' : '') + '</span>' : '') +
          (p.q ? '<div class="mc-q"><b>' + esc(same(p.q.u, me()) ? 'You' : (p.q.a || 'Student')) + '</b><span>' + esc(p.q.t || '') + '</span></div>' : '') +
          (m.image_path ? '<img class="mc-img" loading="lazy" src="' + esc(imgUrl(m.image_path)) + '" alt="Shared photo" data-open="' + esc(imgUrl(m.image_path)) + '">' : '') +
          (p.text ? '<span class="mc-t">' + esc(p.text) + '</span>' : '') + '<span class="mc-tm">' + esc(hhmm(d)) + '</span></div>';
      });
      el.innerHTML = rows.length ? html : '<div class="mc-nomsg">No messages yet. Say hello \uD83D\uDC4B</div>'; el.dataset.sig = sig; el.dataset.v = String(v.id);
      if (near || first) el.scrollTop = el.scrollHeight; else el.scrollTop = keep; el.dataset.s = 1;
    } catch (e) { if (!el.dataset.sig) el.innerHTML = '<div class="mc-nomsg">' + (errKind(e) === 'offline' ? 'No internet connection. Messages load when you are back online.' : 'Could not load messages. Please try again.') + '</div>'; }
  }
  function renderRb() { var b = document.getElementById('mc-rb'); if (!b) return; var r = view && view.reply; if (!r) { b.hidden = true; b.innerHTML = ''; return; } b.hidden = false; b.innerHTML = '<div><b>' + esc(same(r.u, me()) ? 'You' : r.a) + '</b><span>' + esc(r.t) + '</span></div><button data-a="noreply" aria-label="Cancel reply">' + ic('close', 18) + '</button>'; }
  function startReply(k) {
    var m = view && view.rows && view.rows[k]; if (!m) return; var uid = m.user_id || m.sender, p = dec(m.body), mine = same(uid, me());
    view.reply = { u: uid, a: mine ? myName() : senderName(uid, m.author), t: p.text || (m.image_path ? '\uD83D\uDCF7 Photo' : ''), i: m.id || '' };
    unselect(); renderRb(); var inp = document.getElementById('mc-in'); if (inp && !inp.disabled) inp.focus();
  }
  function select(k) {
    if (!view || !view.rows || !view.rows[k]) return; var el = document.getElementById('mc-msgs'); if (!el) return;
    el.querySelectorAll('.mc-m.sel').forEach(function (x) { x.classList.remove('sel'); });
    if (view.sel === k) { view.sel = null; } else { view.sel = k; var n = el.querySelector('.mc-m[data-k="' + k + '"]'); if (n) n.classList.add('sel'); try { navigator.vibrate && navigator.vibrate(10); } catch (x) {} }
    chatHead();
  }
  function unselect() { if (!view) return; view.sel = null; var el = document.getElementById('mc-msgs'); if (el) el.querySelectorAll('.mc-m.sel').forEach(function (x) { x.classList.remove('sel'); }); chatHead(); }
  function openChat(v, title) {
    view = v; view.title = title || v.title || 'Chat'; view.sel = null; var fb0 = document.getElementById('mc-fab'); if (fb0) fb0.hidden = true; markRead(v); app.classList.add('in-chat'); navEl.style.display = 'none'; main.className = 'chat'; main.innerHTML = chatShell(); chatHead();
    renderRb(); pull(); clearInterval(timer); timer = setInterval(pull, 3500);
  }
  function closeChat() { view = null; clearInterval(timer); loadPreviews(); draw(); }

  /* ---------- sheets ---------- */
  function sheet(html) { closeSheet(); var bg = document.createElement('div'); bg.className = 'mc-sbg'; bg.innerHTML = '<div class="mc-sheet" role="dialog"><div class="mc-grab"></div>' + html + '</div>'; bg.addEventListener('click', function (e) { if (e.target === bg) closeSheet(); }); app.appendChild(bg); return bg; }
  function closeSheet() { var s = app.querySelector('.mc-sbg'); if (s) s.remove(); }
  function ask(title, text, okLabel) {
    return new Promise(function (res) {
      var bg = sheet('<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><button class="mc-btn r full" id="mc-ok">' + esc(okLabel) + '</button><button class="mc-btn g full" id="mc-no">Cancel</button>');
      bg.querySelector('#mc-ok').onclick = function () { closeSheet(); res(true); }; bg.querySelector('#mc-no').onclick = function () { closeSheet(); res(false); };
      bg.addEventListener('click', function (e) { if (e.target === bg) res(false); });
    });
  }
  async function deleteMessage(k) {
    var m = view && view.rows && view.rows[k]; if (!m || !canDelete(m)) return;
    var photo = !!m.image_path, ok = await ask(photo ? 'Delete photo?' : 'Delete message?', 'This deletes it for everyone and removes it from the database' + (photo ? ', including the photo file.' : '.'), 'Delete for everyone'); if (!ok) return;
    var tbl = view.type === 'c' ? 'mu_messages' : 'mu_dms';
    try {
      if (photo) { var rm = await supabase.storage.from(BUCKET).remove([m.image_path]); if (rm.error) throw rm.error; if (!rm.data || !rm.data.length) { var e1 = new Error('policy'); e1.photo = true; throw e1; } }
      var d = await supabase.from(tbl).delete().eq('id', m.id).select('id'); if (d.error) throw d.error;
      if (!d.data || !d.data.length) throw new Error('policy');
      unselect(); var el = document.getElementById('mc-msgs'); if (el) el.dataset.sig = ''; pull(); loadPreviews(); toast(photo ? 'Photo deleted' : 'Message deleted');
    } catch (er) { toast(/policy|row-level|permission|denied/i.test(String(er && er.message)) ? 'Not allowed yet. Run community-update.sql in Supabase once, then try again.' : 'Could not delete. Check your connection and try again.'); }
  }
  async function showInfo() {
    var c = comm(view.id); if (!c) return;
    var bg = sheet('<div class="mc-ginfo">' + avatar(c.id, c.name, 'sq') + '<b>' + esc(c.name) + (c.locked ? ' \uD83D\uDD12' : '') + '</b><span>' + esc(c.description || 'Study group') + '</span></div>' +
      '<button class="mc-btn g full" data-a="share">' + ic('link', 18).replace('class="mc-ic"', 'class="mc-ic" style="display:inline-block;vertical-align:-4px;margin-right:6px"') + 'Invite link</button>' +
      ((isOwner(c) || siteAdmin()) ? '<button class="mc-btn g full" data-a="lock">' + (c.locked ? 'Unlock chat for everyone' : 'Lock chat (admin only)') + '</button>' : '') +
      '<div class="mc-h" style="padding-left:0" id="mc-mh">Members</div><div id="mc-mem"><p>Loading\u2026</p></div>');
    try {
      var r = await supabase.from('mu_members').select('user_id,role').eq('community_id', view.id).limit(500), ids = (r.data || []).map(function (m) { return m.user_id; });
      var p = ids.length ? await supabase.from('mu_people').select('user_id,display_name').in('user_id', ids) : { data: [] }, nm = {}; (p.data || []).forEach(function (x) { nm[x.user_id] = x.display_name; });
      var mh = bg.querySelector('#mc-mh'), ml = bg.querySelector('#mc-mem'); if (!ml) return; mh.textContent = 'Members (' + ids.length + ')';
      ml.innerHTML = (r.data || []).map(function (m) { var n = same(m.user_id, me()) ? myName() + ' (You)' : ((S.nmap && S.nmap[m.user_id]) || nm[m.user_id] || 'Student');
        return '<div class="mc-li" style="padding:8px 0;min-height:58px;cursor:default">' + avatar(m.user_id, n) + '<div class="mc-lb" style="border:0;margin:0;padding:0"><div class="mc-l1"><b>' + esc(n) + (m.role === 'owner' ? '<span class="mc-tag">Group admin</span>' : '') + '</b>' + (siteAdmin() && !same(m.user_id, me()) ? '<button class="mc-btn r" data-a="remove" data-i="' + esc(m.user_id) + '">Remove</button>' : '') + '</div>' + (deptOf(m.user_id) ? '<div class="mc-l2"><span>' + esc(deptOf(m.user_id)) + '</span></div>' : '') + '</div></div>'; }).join('');
    } catch (e) { var ml2 = bg.querySelector('#mc-mem'); if (ml2) ml2.innerHTML = '<p>Could not load members.</p>'; }
  }
  function newGroupSheet() { sheet('<h3>New group</h3><p>Anyone on MyUTME can find and join it.</p><input id="mc-n" type="text" placeholder="Group name" maxlength="50"><input id="mc-d" type="text" placeholder="What is it about? (optional)" maxlength="140"><button class="mc-btn full" data-a="create">Create group</button>'); var n = document.getElementById('mc-n'); if (n) setTimeout(function () { n.focus(); }, 120); }

  /* ---------- images ---------- */
  function compress(file) { return new Promise(function (res, rej) { var img = new Image(), u = URL.createObjectURL(file); img.onload = function () { var m = 1280, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? res(b) : rej(new Error('compress')); }, 'image/jpeg', 0.8); }; img.onerror = function () { rej(new Error('image')); }; img.src = u; }); }
  async function sendImage(file) {
    if (!file || !view || !canPost()) return; if (!/^image\//.test(file.type)) { toast('Please choose an image.'); return; }
    var btn = document.getElementById('mc-imgb'); if (btn) btn.disabled = true;
    try {
      var blob = await compress(file), path = (view.type === 'c' ? 'c' : 'd') + '/' + me() + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      var up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error;
      var r = view.type === 'c' ? await supabase.from('mu_messages').insert([{ community_id: view.id, user_id: me(), author: myName(), body: enc(''), image_path: path }]) : await supabase.from('mu_dms').insert([{ sender: me(), recipient: view.id, body: enc(''), image_path: path }]);
      if (r.error) { try { await supabase.storage.from(BUCKET).remove([path]); } catch (x) {} throw r.error; }
      if (view) { view.reply = null; renderRb(); } pull();
    } catch (e) { toast('Could not send the photo. Try again.'); }
    if (btn) btn.disabled = false;
  }
  function lightbox(src) { var d = document.createElement('div'); d.className = 'mc-lb2'; d.innerHTML = '<button aria-label="Close photo">' + ic('back', 24) + '</button><img alt="Photo" src="' + esc(src) + '">'; d.addEventListener('click', function () { d.remove(); }); app.appendChild(d); }

  /* ---------- actions ---------- */
  async function joinById(id) { var r = await supabase.from('mu_members').insert([{ community_id: id, user_id: me(), role: 'member' }]); if (r.error && String(r.error.code) !== '23505') throw r.error; }
  async function joinAndOpen(id) {
    try {
      await ensurePerson(); await joinById(id); var c = await supabase.from('mu_communities').select('id,name,description,owner_id,locked').eq('id', id).single(); if (c.error) throw c.error;
      root.classList.add('on'); S.comms = [c.data]; S.mine[id] = 1; tab = 'groups'; openChat({ type: 'c', id: id }, c.data.name); loadGroups().then(function () { if (!comm(id)) S.comms = (S.comms || []).concat(c.data); });
    } catch (e) { toast('Could not join this community. The link may be invalid.'); }
  }
  async function act(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, id = b.dataset.i;
    try {
      if (a === 'push') { window.__muAskPush = true; try { if (typeof subscribeToPush === 'function') await subscribeToPush(); } catch (x) {} if (Notification.permission === 'denied') toast('Notifications are blocked. Enable them for MyUTME in your phone settings.'); draw(); return; }
      if (a === 'pushx') { try { localStorage.setItem(PUSHX, '1'); } catch (x) {} draw(); return; }
      if (a === 'retry') { S.err = ''; S.comms = null; S.people = null; S.fr = null; draw(); return; }
      if (a === 'back') { closeChat(); return; }
      if (a === 'unsel') { unselect(); return; }
      if (a === 'gofind') { switchTab('find'); return; }
      if (a === 'newgroup') { newGroupSheet(); return; }
      if (a === 'info') { showInfo(); return; }
      if (a === 'create') {
        var n = document.getElementById('mc-n').value.trim(); if (n.length < 3) { toast('Give your group a name (at least 3 letters).'); return; }
        b.disabled = true; var r = await supabase.from('mu_communities').insert([{ name: n, description: document.getElementById('mc-d').value.trim(), owner_id: me() }]).select('id').single(); if (r.error) { b.disabled = false; throw r.error; }
        var j = await supabase.from('mu_members').insert([{ community_id: r.data.id, user_id: me(), role: 'owner' }]); if (j.error) throw j.error; closeSheet(); S.comms = null; draw(); toast('Group created'); return;
      }
      if (a === 'join') { b.disabled = true; await joinById(id); S.comms = null; draw(); toast('You joined the group'); return; }
      if (a === 'openc') { var c = comm(id); openChat({ type: 'c', id: id }, c ? c.name : 'Group'); return; }
      if (a === 'share') {
        var u = link(view.id), nm = (comm(view.id) || {}).name || 'MyUTME community';
        if (navigator.share) { try { await navigator.share({ title: nm, text: 'Join ' + nm + ' on MyUTME', url: u }); return; } catch (x) { if (x && x.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(u); toast('Invite link copied'); } catch (x) { prompt('Copy this invite link:', u); } return;
      }
      if (a === 'remove') { if (!siteAdmin()) return; if (!(await ask('Remove member?', 'They will be removed from this group.', 'Remove'))) return; var d = await supabase.from('mu_members').delete().eq('community_id', view.id).eq('user_id', id); if (d.error) throw d.error; S.counts[view.id] = Math.max(0, (S.counts[view.id] || 1) - 1); showInfo(); chatHead(); return; }
      if (a === 'lock') { var cm = comm(view.id), nl = !cm.locked, ur = await supabase.from('mu_communities').update({ locked: nl }).eq('id', cm.id); if (ur.error) throw ur.error; cm.locked = nl; closeSheet(); var v0 = view; view = null; openChat(v0, cm.name); toast(nl ? 'Chat locked. Only admins can send.' : 'Chat unlocked'); return; }
      if (a === 'img') { document.getElementById('mc-f').click(); return; }
      if (a === 'add') {
        b.disabled = true; var ar = await supabase.from('mu_friends').insert([{ requester: me(), addressee: id, status: 'pending' }]); if (ar.error) { b.disabled = false; throw ar.error; }
        var nm2 = nameOf(id); (S.fr = S.fr || []).push({ id: 'tmp' + id, requester: me(), addressee: id, status: 'pending' }); updateList(); toast('Request sent to ' + nm2); loadPeople(true).then(function () { if (!view) draw(); }); return;
      }
      if (a === 'accept') { var ar2 = await supabase.from('mu_friends').update({ status: 'accepted' }).eq('id', id); if (ar2.error) throw ar2.error; S.fr = null; reqCount = Math.max(0, reqCount - 1); toast('Friend added. You can chat now.'); draw(); ensureBadges(); return; }
      if (a === 'decline') { var dr = await supabase.from('mu_friends').delete().eq('id', id); if (dr.error) throw dr.error; S.fr = null; reqCount = Math.max(0, reqCount - 1); draw(); ensureBadges(); return; }
      if (a === 'dm') { openChat({ type: 'd', id: id }, nameOf(id)); return; }
      if (a === 'reply') { startReply(Number(b.dataset.k)); return; }
      if (a === 'noreply') { if (view) view.reply = null; renderRb(); return; }
      if (a === 'delask') { deleteMessage(Number(b.dataset.k)); return; }
      if (a === 'more') { S.sug += 5; updateList(); return; }
      if (a === 'send') {
        var inp = document.getElementById('mc-in'); if (!inp) return; var t = inp.value.trim(); if (!t || !view || !canPost()) return; inp.value = ''; var body = enc(t);
        var sr = view.type === 'c' ? await supabase.from('mu_messages').insert([{ community_id: view.id, user_id: me(), author: myName(), body: body }]) : await supabase.from('mu_dms').insert([{ sender: me(), recipient: view.id, body: body }]);
        if (sr.error) { inp.value = t; throw sr.error; } view.reply = null; renderRb(); pull(); return;
      }
    } catch (er) { toast(errKind(er) === 'offline' ? 'No internet connection. Check your network and try again.' : /row-level|policy|permission/i.test(String(er && er.message)) ? 'Not allowed (the chat may be locked, or you are not a member).' : 'Something went wrong. Please try again.'); }
  }
  function switchTab(t) { tab = t; S.q = ''; S.sug = 20; if (view) { view = null; clearInterval(timer); } if (t === 'requests') { markReqSeen(); } draw(); if (t === 'chats' || t === 'find' || t === 'requests') loadPeople(true).then(function () { if (!view && tab === t) draw(); }); }
  async function open(t) {
    if (!me()) { toast('Please sign in to use Community.'); return; }
    root.classList.add('on'); try { sessionStorage.setItem('mu_cm_open', '1'); } catch (e) {} view = null; clearInterval(timer); S.comms = null; S.people = null; S.fr = null; S.err = ''; S.q = ''; S.sug = 20; tab = (t && /^(chats|groups|find|requests)$/.test(t)) ? t : tab; if (tab === 'requests') markReqSeen(); draw(); ensurePerson(); loadPeople();
  }
  function banner(on) { var b = document.getElementById('mc-banner'); if (on && !b) { b = document.createElement('div'); b.id = 'mc-banner'; b.textContent = 'You have been invited to a MyUTME community. Log in or create an account and you will join automatically.'; document.body.appendChild(b); } else if (!on && b) b.remove(); }
  function pendingDm() { var id = null; try { id = localStorage.getItem(JD); } catch (e) {} if (!id || !me()) return false; try { localStorage.removeItem(JD); } catch (e) {} root.classList.add('on'); tab = 'chats'; S.fr = null; S.people = null; loadPeople().then(function () { openChat({ type: 'd', id: id }, nameOf(id)); }); return true; }
  function pending() { if (pendingDm()) return; var id = null; try { id = localStorage.getItem(JK); } catch (e) {} if (!id) { banner(false); return; } if (!me()) { banner(true); return; } banner(false); try { localStorage.removeItem(JK); } catch (e) {} joinAndOpen(id); }

  /* ---------- boot ---------- */
  function init() {
    root = document.createElement('div'); root.id = 'mu-cm'; root.setAttribute('aria-label', 'MyUTME Community');
    root.innerHTML = '<div class="mc-app"><header></header><main></main><nav></nav><button class="mc-fab" id="mc-fab" data-a="newgroup" aria-label="Create group" hidden>' + ic('plus', 28) + '</button></div>';
    document.body.appendChild(root); app = root.querySelector('.mc-app'); head = app.querySelector('header'); main = app.querySelector('main'); navEl = app.querySelector('nav');
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { try { sessionStorage.removeItem('mu_cm_open'); } catch (x) {} root.classList.remove('on'); clearInterval(timer); view = null; closeSheet(); return; }
      var im = e.target.closest('[data-open]'); if (im) { lightbox(im.dataset.open); return; }
      var t = e.target.closest('[data-t]'); if (t) { switchTab(t.dataset.t); return; }
      var bm = e.target.closest('.mc-m'); if (bm && !e.target.closest('[data-a]')) { if (Date.now() - swiped < 500) return; select(Number(bm.dataset.k)); return; }
      act(e);
    });
    window.addEventListener('online', function () { if (root.classList.contains('on') && S.err && S.err !== 'setup') { S.err = ''; S.comms = null; S.people = null; S.fr = null; draw(); } });
    /* long-press selects, swipe right replies */
    var sb = null, sx = 0, sy = 0, dx = 0, lp = null;
    root.addEventListener('touchstart', function (e) { var bm = e.target.closest('.mc-m'); clearTimeout(lp); if (!bm || e.touches.length !== 1) { sb = null; return; } sb = bm; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; lp = setTimeout(function () { if (sb) { swiped = Date.now(); select(Number(sb.dataset.k)); sb.style.transform = ''; sb = null; } }, 480); }, { passive: true });
    root.addEventListener('touchmove', function (e) { if (!sb) return; var x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy; if (Math.abs(x) > 8 || Math.abs(y) > 8) clearTimeout(lp); if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x) * 0.8) { sb.style.transform = ''; sb = null; return; } dx = Math.max(0, Math.min(x, 90)); sb.style.transform = 'translateX(' + dx + 'px)'; }, { passive: true });
    root.addEventListener('touchend', function () { clearTimeout(lp); if (!sb) return; var bm = sb; sb = null; bm.style.transform = ''; if (dx >= 56) { swiped = Date.now(); startReply(Number(bm.dataset.k)); try { navigator.vibrate && navigator.vibrate(15); } catch (x) {} } dx = 0; }, { passive: true });
    root.addEventListener('change', function (e) { if (e.target.id === 'mc-f') { sendImage(e.target.files[0]); e.target.value = ''; } });
    root.addEventListener('input', function (e) { if (e.target.id === 'mc-s') { S.q = e.target.value; S.sug = 20; updateList(); } });
    root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'mc-in') { e.preventDefault(); act({ target: root.querySelector('[data-a="send"]') }); } if (e.key === 'Enter' && (e.target.id === 'mc-n' || e.target.id === 'mc-d')) { e.preventDefault(); act({ target: root.querySelector('[data-a="create"]') }); } if (e.key === 'Escape') { closeSheet(); } });
    setInterval(function () { if (!root.classList.contains('on') || view || document.hidden || tab === 'groups') return; var ae = document.activeElement; if (ae && ae.id === 'mc-s') return; loadPeople(true).then(function () { if (root.classList.contains('on') && !view && tab !== 'groups') draw(); }); }, 15000);
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-action="open-community"]'); if (t) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
    window.openMyUTMECommunity = open;
    (function () { var f = false; try { f = sessionStorage.getItem('mu_cm_open') === '1'; } catch (e) {} if (!f) return; var n = 0, w = setInterval(function () { n++; if (me()) { clearInterval(w); open(); } else if (n > 40) clearInterval(w); }, 250); })();
    pending(); setInterval(pending, 2000); refreshUnread(); setInterval(refreshUnread, 15000); setInterval(ensureBadges, 1500); document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshUnread(); });
    if ('Notification' in window && Notification.permission === 'granted') setTimeout(function () { try { if (typeof subscribeToPush === 'function') subscribeToPush(); } catch (e) {} }, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
