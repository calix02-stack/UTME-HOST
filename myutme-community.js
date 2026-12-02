/* MyUTME Community v2: groups (open to all users), invite links, group admin, lock, remove (site admin), images, friends, DMs.
   Uses the app's own `supabase`, `state`, `isAdmin`, `setView`. Needs community-setup.sql run once in Supabase. */
(function () {
  'use strict';
  var JK = 'mu_pending_join', JD = 'mu_pending_dm', BUCKET = 'mu-chat';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return typeof state !== 'undefined' && state && state.authUser ? state.authUser.id : null; }
  function myName() { var p = ((typeof state !== 'undefined' && state && state.profile) || null) || {}; return p.full_name || p.username || (typeof state !== 'undefined' && state.authUser && state.authUser.email ? state.authUser.email.split('@')[0] : 'Student'); }
  function siteAdmin() { try { return typeof isAdmin === 'function' && !!isAdmin(); } catch (e) { return false; } }
  function link(id) { return location.origin + '/?join=' + id; }
  try { var jq = new URLSearchParams(location.search).get('join'); if (jq && /^[0-9a-f-]{36}$/i.test(jq)) { localStorage.setItem(JK, jq); history.replaceState(history.state, '', location.pathname + location.hash); }
    var dq = new URLSearchParams(location.search).get('dm'); if (dq && /^[0-9a-f-]{36}$/i.test(dq)) { localStorage.setItem(JD, dq); history.replaceState(history.state, '', location.pathname + location.hash); } } catch (e) {}
  var css = '#mu-cm{position:fixed;inset:0;z-index:9500;background:#F4F7F3;display:none;flex-direction:column;font-family:system-ui,sans-serif;color:#10241A}#mu-cm.on{display:flex;animation:muCm .2s ease}@keyframes muCm{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
    '#mu-cm header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 12px;background:#0B6B45;color:#fff}#mu-cm header b{font-size:18px}' +
    '#mu-cm nav{display:flex;gap:6px;padding:8px 12px;background:#fff;border-bottom:2px solid #C9A227}#mu-cm nav button{flex:1;min-height:44px;border:0;border-radius:10px;background:#EEF3EE;font-weight:700;color:#0B6B45}#mu-cm nav button.on{background:#0B6B45;color:#fff}' +
    '#mu-cm main{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px calc(30px + env(safe-area-inset-bottom,0px))}' +
    '.mc-c{background:#fff;border-radius:16px;padding:14px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.06)}.mc-c h3{margin:0 0 8px;font-size:16px}.mc-e{color:#5a6d60;font-size:14px}.mc-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #e8eee8}.mc-row:first-of-type{border-top:0}' +
    '.mc-b{min-height:40px;border:0;border-radius:10px;background:#0B6B45;color:#fff;font-weight:700;padding:0 14px}.mc-g{background:#C9A227;color:#10241A}.mc-r{background:#B3261E}.mc-s{min-height:34px;padding:0 10px;font-size:13px}' +
    '#mu-cm input[type=text],#mu-cm input:not([type]),#mu-cm textarea{width:100%;box-sizing:border-box;padding:11px;border:1px solid #cfd8cf;border-radius:10px;font:16px system-ui;margin:4px 0}#mu-cm button:focus-visible,#mu-cm input:focus-visible{outline:3px solid #C9A227;outline-offset:2px}' +
    '.mc-chat{display:flex;flex-direction:column;height:100%}.mc-msgs{flex:1;overflow-y:auto;padding:4px 2px}.mc-m{max-width:82%;margin:6px 0;padding:9px 12px;border-radius:14px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.06);word-wrap:break-word}.mc-m.me{margin-left:auto;background:#DDF1E5}.mc-m small{display:block;color:#5a6d60;font-weight:700;margin-bottom:2px}.mc-m img{max-width:100%;border-radius:10px;display:block;margin:4px 0}' +
    '.mc-send{display:flex;gap:8px;padding-top:8px;align-items:center}.mc-send input{margin:0!important}#mu-cm .mc-n{display:inline-block;margin-left:6px;background:#e2543a;color:#fff;border-radius:999px;font:700 11px system-ui;min-width:18px;height:18px;line-height:18px;text-align:center;padding:0 5px}.mc-dot{position:absolute;top:-4px;right:-4px;background:#e2543a;color:#fff;border-radius:999px;font:700 10px system-ui;min-width:18px;height:18px;display:flex;align-items:center;justify-content:center;padding:0 4px;border:2px solid #0B6B45;box-sizing:border-box}#mc-banner{position:fixed;left:10px;right:10px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:9400;background:#0B6B45;color:#fff;border:2px solid #C9A227;border-radius:14px;padding:12px 14px;font:600 14px system-ui}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var root, main, timer = null, tab = 'groups', view = null, U = {}, lastTot = null, lastMark = {}, S = { comms: null, mine: {}, counts: {}, people: null, fr: null, err: '', q: '' };


  function dot(n) { return n > 0 ? '<span class="mc-n">' + (n > 99 ? '99+' : n) + '</span>' : ''; }
  function utotal() { var t = 0; Object.keys(U).forEach(function (k) { t += U[k]; }); return t; }
  function ensureBadges() { var t = utotal(); document.querySelectorAll('[data-action="open-community"]').forEach(function (b) { b.style.position = 'relative'; var d = b.querySelector('.mc-dot'); if (t > 0) { if (!d) { d = document.createElement('span'); d.className = 'mc-dot'; b.appendChild(d); } d.textContent = t > 99 ? '99+' : t; } else if (d) d.remove(); }); }
  async function notifyPhone(n) { try { if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return; var reg = await navigator.serviceWorker.ready; reg.showNotification('MyUTME Community', { body: n === 1 ? 'You have a new message.' : 'You have ' + n + ' new messages.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'mu-community', renotify: true, data: { url: './' } }); } catch (e) {} }
  async function refreshUnread() {
    if (!me() || !window.supabase) { U = {}; ensureBadges(); return; }
    try { var r = await supabase.rpc('mu_unread'); if (r.error) return; var nu = {}; (r.data || []).forEach(function (x) { nu[x.k] = Number(x.n) || 0; }); U = nu; var t = utotal();
      if (lastTot !== null && t > lastTot && document.hidden) notifyPhone(t - lastTot); lastTot = t; ensureBadges(); if (root && root.classList.contains('on') && !view) draw(); } catch (e) {}
  }
  async function markRead(v) { if (!v || !me()) return; var k = (v.type === 'c' ? 'c:' : 'd:') + v.id; if (Date.now() - (lastMark[k] || 0) < 6000) return; lastMark[k] = Date.now(); U[k] = 0; ensureBadges();
    try { await supabase.from('mu_reads').upsert({ user_id: me(), k: k, last_read: new Date().toISOString() }); } catch (e) {} }
  function pushCard() { if (!('Notification' in window) || Notification.permission === 'granted') return ''; return '<div class="mc-c"><h3>Phone notifications</h3><p class="mc-e">Get notified on your phone when someone messages you or your community.</p><button class="mc-b mc-g" data-a="push">Turn on notifications</button></div>'; }

  function setup() { return '<div class="mc-c"><h3>Community not set up yet</h3><p class="mc-e">Run <b>community-setup.sql</b> once in your Supabase SQL editor, then reopen Community.</p></div>'; }
  async function ensurePerson() { try { await supabase.from('mu_people').upsert({ user_id: me(), display_name: myName(), updated_at: new Date().toISOString() }); } catch (e) {} }
  async function loadGroups() {
    try { var a = await supabase.from('mu_communities').select('id,name,description,owner_id,locked').order('created_at', { ascending: false }).limit(80), b = await supabase.from('mu_members').select('community_id,user_id').limit(4000);
      if (a.error || b.error) throw (a.error || b.error);
      S.comms = a.data || []; S.mine = {}; S.counts = {}; (b.data || []).forEach(function (m) { S.counts[m.community_id] = (S.counts[m.community_id] || 0) + 1; if (m.user_id === me()) S.mine[m.community_id] = 1; }); S.err = '';
    } catch (e) { S.comms = null; S.err = 'setup'; } draw();
  }
  async function loadPeople() {
    try { var p = await supabase.from('mu_people').select('user_id,display_name').order('display_name').limit(300), f = await supabase.from('mu_friends').select('id,requester,addressee,status').limit(500);
      if (p.error || f.error) throw (p.error || f.error); S.people = p.data || []; S.fr = f.data || []; S.err = '';
    } catch (e) { S.people = null; S.err = 'setup'; } draw();
  }
  function relation(uid) { return (S.fr || []).filter(function (f) { return (f.requester === me() && f.addressee === uid) || (f.addressee === me() && f.requester === uid); })[0] || null; }
  function nameOf(uid) { if (uid === me()) return 'You'; var p = (S.people || []).filter(function (x) { return x.user_id === uid; })[0]; return p ? p.display_name : 'Student'; }
  function comm(id) { return (S.comms || []).filter(function (x) { return x.id === id; })[0]; }

  function groups() {
    if (S.err === 'setup') return setup();
    if (S.comms === null) { loadGroups(); return '<div class="mc-c mc-e">Loading…</div>'; }
    return pushCard() + '<div class="mc-c"><h3>Create a community</h3><input id="mc-n" placeholder="Community name" maxlength="50"><input id="mc-d" placeholder="What is it about? (optional)" maxlength="140"><button class="mc-b" style="width:100%;margin-top:6px" data-a="create">Create community</button><p class="mc-e">You become the admin of any community you create.</p></div>' +
      '<div class="mc-c"><h3>Communities</h3>' + (S.comms.length ? S.comms.map(function (c) { var inn = S.mine[c.id] || siteAdmin();
        return '<div class="mc-row"><div><b>' + esc(c.name) + (c.locked ? ' 🔒' : '') + dot(U['c:' + c.id]) + '</b><div class="mc-e">' + esc(c.description || '') + ' · ' + (S.counts[c.id] || 0) + ' members</div></div>' + (inn ? '<button class="mc-b" data-a="openc" data-i="' + c.id + '">Open</button>' : '<button class="mc-b mc-g" data-a="join" data-i="' + c.id + '">Join</button>') + '</div>'; }).join('') : '<p class="mc-e">No communities yet. Be the first to create one.</p>') + '</div>';
  }
  function people() {
    if (S.err === 'setup') return setup();
    if (S.people === null) { loadPeople(); return '<div class="mc-c mc-e">Loading…</div>'; }
    var q = S.q.toLowerCase(), list = S.people.filter(function (p) { return p.user_id !== me() && (!q || String(p.display_name).toLowerCase().indexOf(q) !== -1); });
    return '<div class="mc-c"><h3>Find students</h3><input id="mc-s" placeholder="Search by name" value="' + esc(S.q) + '">' + (list.length ? list.map(function (p) { var r = relation(p.user_id), b;
      if (!r) b = '<button class="mc-b" data-a="add" data-i="' + p.user_id + '">Add friend</button>'; else if (r.status === 'accepted') b = '<button class="mc-b mc-g" data-a="dm" data-i="' + p.user_id + '">Message</button>';
      else if (r.requester === me()) b = '<span class="mc-e">Requested</span>'; else b = '<button class="mc-b" data-a="accept" data-i="' + r.id + '">Accept</button>';
      return '<div class="mc-row"><b>' + esc(p.display_name) + '</b>' + b + '</div>'; }).join('') : '<p class="mc-e">No students found yet.</p>') + '</div>';
  }
  function messages() {
    if (S.err === 'setup') return setup();
    if (S.fr === null) { loadPeople(); return '<div class="mc-c mc-e">Loading…</div>'; }
    var pend = S.fr.filter(function (f) { return f.status === 'pending' && f.addressee === me(); }), fr = S.fr.filter(function (f) { return f.status === 'accepted'; });
    return (pend.length ? '<div class="mc-c"><h3>Friend requests</h3>' + pend.map(function (f) { return '<div class="mc-row"><b>' + esc(nameOf(f.requester)) + '</b><span><button class="mc-b" data-a="accept" data-i="' + f.id + '">Accept</button> <button class="mc-b mc-r" data-a="decline" data-i="' + f.id + '">Decline</button></span></div>'; }).join('') + '</div>' : '') +
      '<div class="mc-c"><h3>Friends</h3>' + (fr.length ? fr.map(function (f) { var o = f.requester === me() ? f.addressee : f.requester; return '<div class="mc-row"><b>' + esc(nameOf(o)) + dot(U['d:' + o]) + '</b><button class="mc-b mc-g" data-a="dm" data-i="' + o + '">Message</button></div>'; }).join('') : '<p class="mc-e">No friends yet. Find students in the People tab.</p>') + '</div>';
  }
  function isOwner(c) { return c && c.owner_id === me(); }
  function canPost() { if (!view || view.type !== 'c') return true; var c = comm(view.id); return !c || !c.locked || isOwner(c) || siteAdmin(); }
  function chatShell(title) {
    var c = view.type === 'c' ? comm(view.id) : null, tools = '';
    if (c) { tools = '<button class="mc-b mc-g mc-s" data-a="share">Invite link</button> <button class="mc-b mc-s" data-a="members">Members</button>' + ((isOwner(c) || siteAdmin()) ? ' <button class="mc-b mc-s" data-a="lock">' + (c.locked ? 'Unlock chat' : 'Lock chat') + '</button>' : ''); }
    return '<div class="mc-chat"><div class="mc-c" style="margin-bottom:8px"><button class="mc-b mc-s" data-a="back">← Back</button> <b style="margin-left:6px">' + esc(title) + (c && c.locked ? ' 🔒' : '') + '</b><div style="margin-top:8px">' + tools + '</div></div><div class="mc-msgs" id="mc-msgs"></div>' +
      '<div class="mc-send"><input type="file" id="mc-f" accept="image/*" hidden><button class="mc-b" data-a="img" aria-label="Send image" id="mc-imgb">📷</button><input id="mc-in" placeholder="' + (canPost() ? 'Type a message' : 'Only admins can send messages') + '" maxlength="1000"' + (canPost() ? '' : ' disabled') + '><button class="mc-b mc-g" data-a="send">Send</button></div></div>';
  }
  function imgUrl(p) { try { return supabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl; } catch (e) { return ''; } }
  async function pull() {
    if (!view) return; var el = document.getElementById('mc-msgs'); if (!el) return; markRead(view);
    try { var r = view.type === 'c' ? await supabase.from('mu_messages').select('user_id,author,body,image_path,created_at').eq('community_id', view.id).order('created_at').limit(200)
        : await supabase.from('mu_dms').select('sender,body,image_path,created_at').or('and(sender.eq.' + me() + ',recipient.eq.' + view.id + '),and(sender.eq.' + view.id + ',recipient.eq.' + me() + ')').order('created_at').limit(200);
      if (r.error) throw r.error; var near = el.scrollHeight - el.scrollTop - el.clientHeight < 80, rows = r.data || [];
      el.innerHTML = rows.length ? rows.map(function (m) { var mine = (m.user_id || m.sender) === me(); return '<div class="mc-m' + (mine ? ' me' : '') + '">' + (view.type === 'c' && !mine ? '<small>' + esc(m.author) + '</small>' : '') + (m.image_path ? '<img loading="lazy" src="' + esc(imgUrl(m.image_path)) + '" alt="Shared image" data-open="' + esc(imgUrl(m.image_path)) + '">' : '') + (m.body ? esc(m.body) : '') + '</div>'; }).join('') : '<p class="mc-e" style="text-align:center">No messages yet. Say hello.</p>';
      if (near || !el.dataset.s) { el.scrollTop = el.scrollHeight; el.dataset.s = 1; }
    } catch (e) { el.innerHTML = '<p class="mc-e">Could not load messages. Check your connection.</p>'; }
  }
  function openChat(v, title) { view = v; markRead(v); main.innerHTML = chatShell(title); main.style.overflow = 'hidden'; pull(); clearInterval(timer); timer = setInterval(pull, 4000); }
  function closeChat() { view = null; clearInterval(timer); main.style.overflow = ''; draw(); }
  function draw() { if (!root) return; var cn = 0, dn = 0; Object.keys(U).forEach(function (k) { if (k[0] === 'c') cn += U[k]; else dn += U[k]; }); var lb = { groups: 'Communities' + (cn ? ' (' + cn + ')' : ''), people: 'People', messages: 'Friends' + (dn ? ' (' + dn + ')' : '') };
    root.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); b.textContent = lb[b.dataset.t]; }); if (view) return; var sc = main.scrollTop; main.innerHTML = { groups: groups, people: people, messages: messages }[tab](); main.scrollTop = sc; }

  function compress(file) { return new Promise(function (res, rej) { var img = new Image(), u = URL.createObjectURL(file); img.onload = function () { var m = 1280, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? res(b) : rej(new Error('compress')); }, 'image/jpeg', 0.8); }; img.onerror = function () { rej(new Error('image')); }; img.src = u; }); }
  async function sendImage(file) {
    if (!file || !view || !canPost()) return; if (!/^image\//.test(file.type)) { alert('Please choose an image.'); return; }
    var btn = document.getElementById('mc-imgb'); if (btn) btn.disabled = true;
    try { var blob = await compress(file), path = (view.type === 'c' ? 'c' : 'd') + '/' + me() + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      var up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error;
      var r = view.type === 'c' ? await supabase.from('mu_messages').insert([{ community_id: view.id, user_id: me(), author: myName(), body: '', image_path: path }]) : await supabase.from('mu_dms').insert([{ sender: me(), recipient: view.id, body: '', image_path: path }]);
      if (r.error) throw r.error; pull();
    } catch (e) { alert('Could not send the image. Check that the setup SQL was run, then try again.'); }
    if (btn) btn.disabled = false;
  }
  async function showMembers() {
    var r = await supabase.from('mu_members').select('user_id,role').eq('community_id', view.id).limit(500); var ids = (r.data || []).map(function (m) { return m.user_id; });
    var p = ids.length ? await supabase.from('mu_people').select('user_id,display_name').in('user_id', ids) : { data: [] }; var nm = {}; (p.data || []).forEach(function (x) { nm[x.user_id] = x.display_name; });
    var el = document.getElementById('mc-msgs'); clearInterval(timer);
    el.innerHTML = '<div class="mc-c"><h3>Members (' + ids.length + ')</h3>' + (r.data || []).map(function (m) { return '<div class="mc-row"><span><b>' + esc(m.user_id === me() ? 'You' : (nm[m.user_id] || 'Student')) + '</b> <span class="mc-e">' + (m.role === 'owner' ? 'Group admin' : '') + '</span></span>' + (siteAdmin() && m.user_id !== me() ? '<button class="mc-b mc-r mc-s" data-a="remove" data-i="' + m.user_id + '">Remove</button>' : '') + '</div>'; }).join('') + '<button class="mc-b" style="margin-top:8px" data-a="chatback">Back to chat</button></div>';
  }
  async function joinById(id) {
    var r = await supabase.from('mu_members').insert([{ community_id: id, user_id: me(), role: 'member' }]); if (r.error && String(r.error.code) !== '23505') throw r.error;
  }
  async function joinAndOpen(id) {
    try { await ensurePerson(); await joinById(id); var c = await supabase.from('mu_communities').select('id,name,description,owner_id,locked').eq('id', id).single(); if (c.error) throw c.error;
      root.classList.add('on'); S.comms = [c.data]; tab = 'groups'; openChat({ type: 'c', id: id }, c.data.name); loadGroups().then(function () { if (!comm(id)) S.comms = (S.comms || []).concat(c.data); });
    } catch (e) { alert('Could not join this community. The link may be invalid.'); }
  }
  async function act(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, id = b.dataset.i;
    try {
      if (a === 'push') { window.__muAskPush = true; try { if (typeof subscribeToPush === 'function') await subscribeToPush(); } catch (x) {} if (Notification.permission === 'denied') alert('Notifications are blocked. Enable them for MyUTME in your phone or browser settings.'); draw(); return; }
      if (a === 'back') { closeChat(); return; }
      if (a === 'chatback') { var cc = view; view = null; var t0 = cc.type === 'c' ? (comm(cc.id) || {}).name : nameOf(cc.id); openChat(cc, t0 || 'Chat'); return; }
      if (a === 'create') { var n = document.getElementById('mc-n').value.trim(); if (n.length < 3) { alert('Give your community a name (at least 3 letters).'); return; }
        var r = await supabase.from('mu_communities').insert([{ name: n, description: document.getElementById('mc-d').value.trim(), owner_id: me() }]).select('id').single(); if (r.error) throw r.error;
        var j = await supabase.from('mu_members').insert([{ community_id: r.data.id, user_id: me(), role: 'owner' }]); if (j.error) throw j.error; S.comms = null; draw(); return; }
      if (a === 'join') { await joinById(id); S.comms = null; draw(); return; }
      if (a === 'openc') { var c = comm(id); openChat({ type: 'c', id: id }, c ? c.name : 'Community'); return; }
      if (a === 'share') { var u = link(view.id), nm = (comm(view.id) || {}).name || 'MyUTME community';
        if (navigator.share) { try { await navigator.share({ title: nm, text: 'Join ' + nm + ' on MyUTME', url: u }); return; } catch (x) { if (x && x.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(u); alert('Invite link copied:\n' + u); } catch (x) { prompt('Copy this invite link:', u); } return; }
      if (a === 'members') { showMembers(); return; }
      if (a === 'remove') { if (!siteAdmin()) return; if (!confirm('Remove this member from the community?')) return; var d = await supabase.from('mu_members').delete().eq('community_id', view.id).eq('user_id', id); if (d.error) throw d.error; showMembers(); return; }
      if (a === 'lock') { var cm = comm(view.id), nl = !cm.locked, ur = await supabase.from('mu_communities').update({ locked: nl }).eq('id', cm.id); if (ur.error) throw ur.error; cm.locked = nl; var v0 = view; view = null; openChat(v0, cm.name); return; }
      if (a === 'img') { document.getElementById('mc-f').click(); return; }
      if (a === 'add') { var ar = await supabase.from('mu_friends').insert([{ requester: me(), addressee: id, status: 'pending' }]); if (ar.error) throw ar.error; S.fr = null; S.people = null; draw(); return; }
      if (a === 'accept') { var ar2 = await supabase.from('mu_friends').update({ status: 'accepted' }).eq('id', id); if (ar2.error) throw ar2.error; S.fr = null; S.people = null; draw(); return; }
      if (a === 'decline') { await supabase.from('mu_friends').delete().eq('id', id); S.fr = null; S.people = null; draw(); return; }
      if (a === 'dm') { openChat({ type: 'd', id: id }, nameOf(id)); return; }
      if (a === 'send') { var inp = document.getElementById('mc-in'), t = inp.value.trim(); if (!t || !view || !canPost()) return; inp.value = '';
        var sr = view.type === 'c' ? await supabase.from('mu_messages').insert([{ community_id: view.id, user_id: me(), author: myName(), body: t }]) : await supabase.from('mu_dms').insert([{ sender: me(), recipient: view.id, body: t }]);
        if (sr.error) throw sr.error; pull(); return; }
    } catch (er) { alert(/row-level|policy|permission/i.test(String(er && er.message)) ? 'This action is not allowed (the chat may be locked, or you are not a member).' : 'Something went wrong. Please try again.'); }
  }
  async function open() {
    if (!me()) { alert('Please sign in to use Community.'); return; }
    root.classList.add('on'); try { sessionStorage.setItem('mu_cm_open', '1'); } catch (e) {} view = null; clearInterval(timer); S.comms = null; S.people = null; S.fr = null; S.err = ''; draw(); ensurePerson(); loadPeople();
  }
  function banner(on) { var b = document.getElementById('mc-banner'); if (on && !b) { b = document.createElement('div'); b.id = 'mc-banner'; b.textContent = 'You have been invited to a MyUTME community. Log in or create an account and you will join automatically.'; document.body.appendChild(b); } else if (!on && b) b.remove(); }
  function pendingDm() { var id = null; try { id = localStorage.getItem(JD); } catch (e) {} if (!id || !me()) return false; try { localStorage.removeItem(JD); } catch (e) {} root.classList.add('on'); tab = 'messages'; S.fr = null; S.people = null; loadPeople().then(function () { openChat({ type: 'd', id: id }, nameOf(id)); }); return true; }
  function pending() { if (pendingDm()) return; var id = null; try { id = localStorage.getItem(JK); } catch (e) {} if (!id) { banner(false); return; } if (!me()) { banner(true); return; } banner(false); try { localStorage.removeItem(JK); } catch (e) {} joinAndOpen(id); }
  function init() {
    root = document.createElement('div'); root.id = 'mu-cm'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'MyUTME Community');
    root.innerHTML = '<header><b>MyUTME Community</b><button class="mc-b mc-g" data-close>Close</button></header><nav><button data-t="groups">Communities</button><button data-t="people">People</button><button data-t="messages">Friends</button></nav><main></main>';
    document.body.appendChild(root); main = root.querySelector('main');
    root.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) { try { sessionStorage.removeItem('mu_cm_open'); } catch (x) {} root.classList.remove('on'); clearInterval(timer); view = null; main.style.overflow = ''; return; } var im = e.target.closest('[data-open]'); if (im) { window.open(im.dataset.open, '_blank'); return; } var t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; if (view) closeChat(); else draw(); return; } act(e); });
    root.addEventListener('change', function (e) { if (e.target.id === 'mc-f') { sendImage(e.target.files[0]); e.target.value = ''; } });
    root.addEventListener('input', function (e) { if (e.target.id === 'mc-s') { S.q = e.target.value; var pos = e.target.selectionStart; draw(); var n = document.getElementById('mc-s'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
    root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'mc-in') { e.preventDefault(); act({ target: root.querySelector('[data-a="send"]') }); } });
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-action="open-community"]'); if (t) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
    window.openMyUTMECommunity = open; (function () { var f = false; try { f = sessionStorage.getItem('mu_cm_open') === '1'; } catch (e) {} if (!f) return; var n = 0, w = setInterval(function () { n++; if (me()) { clearInterval(w); open(); } else if (n > 40) clearInterval(w); }, 250); })(); pending(); setInterval(pending, 2000); refreshUnread(); setInterval(refreshUnread, 15000); setInterval(ensureBadges, 1500); document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshUnread(); });
    if ('Notification' in window && Notification.permission === 'granted') setTimeout(function () { try { if (typeof subscribeToPush === 'function') subscribeToPush(); } catch (e) {} }, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
