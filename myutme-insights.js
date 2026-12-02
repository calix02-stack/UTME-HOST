/* MyUTME Study Hub v2: home, revision, analytics, planner, AI shortcuts, exam bodies, community.
   Uses the app's own `supabase`, `state`, `setView`, `__getMarked`, `weakLocalRead`, `sendAiMessage`. No fake data. */
(function () {
  'use strict';
  var LS = 'mu_insights_v1';
  function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function pct(a, b) { return b > 0 ? Math.round(a / b * 100) : 0; }
  function uid() { return window.state && state.authUser ? state.authUser.id : null; }
  var css = '#mu-ins-fab{position:fixed;right:14px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9000;background:#0B6B45;color:#fff;border:2px solid #C9A227;border-radius:999px;padding:11px 16px;font:700 14px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.2)}' +
    '#mu-ins{position:fixed;inset:0;z-index:9500;background:#F4F7F3;display:none;flex-direction:column;font-family:system-ui,sans-serif;color:#10241A}#mu-ins.on{display:flex;animation:muIn .22s ease}@keyframes muIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '#mu-ins header{display:flex;align-items:center;justify-content:space-between;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px;background:#0B6B45;color:#fff}' +
    '#mu-ins nav{display:flex;gap:6px;padding:8px 12px;background:#fff;border-bottom:2px solid #C9A227;overflow-x:auto}#mu-ins nav button{flex:0 0 auto;min-height:44px;border:0;border-radius:10px;background:#EEF3EE;font-weight:700;color:#0B6B45;padding:0 14px}#mu-ins nav button.on{background:#0B6B45;color:#fff}' +
    '#mu-ins main{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px calc(40px + env(safe-area-inset-bottom,0px))}' +
    '.mu-c{background:#fff;border-radius:16px;padding:14px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.06)}.mu-c h3{margin:0 0 8px;font-size:16px}.mu-hero{background:linear-gradient(135deg,#0B6B45,#084d32);color:#fff;border-bottom:4px solid #C9A227}' +
    '.mu-bar{height:10px;border-radius:6px;background:#E3EAE3;overflow:hidden}.mu-bar i{display:block;height:100%;background:#C9A227}.mu-row{display:flex;justify-content:space-between;gap:8px;font-size:14px;margin:8px 0 4px}' +
    '.mu-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.mu-stat b{display:block;font-size:24px;color:#0B6B45}' +
    '#mu-ins input,#mu-ins select,#mu-ins textarea{width:100%;box-sizing:border-box;padding:11px;border:1px solid #cfd8cf;border-radius:10px;font:16px system-ui;margin:4px 0}' +
    '.mu-b{min-height:44px;border:0;border-radius:10px;background:#0B6B45;color:#fff;font-weight:700;padding:0 14px}.mu-g{background:#C9A227;color:#10241A}.mu-r{background:#B3261E}.mu-e{color:#5a6d60;font-size:14px}' +
    '.mu-q{border-top:1px solid #e3eae3;padding:10px 0}.mu-badge{display:inline-block;margin:3px;padding:6px 10px;border-radius:999px;background:#FFF6D8;border:1px solid #C9A227;font-size:13px;font-weight:700}.mu-off{opacity:.45;background:#eee;border-color:#ccc}' +
    '#mu-ins button:focus-visible,#mu-ins input:focus-visible,#mu-ins textarea:focus-visible,#mu-ins select:focus-visible{outline:3px solid #C9A227;outline-offset:2px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var tab = 'home', root, main, rows = null, openQ = {}, qFilter = '', cm = { posts: null, open: null, replies: null, err: '' };

  async function fetchHistory() {
    try { var u = uid(); if (!u || !window.supabase) return null;
      var r = await supabase.from('exam_history').select('mode,subjects,subject_scores,total_score,max_score,total_questions,answered_count,submitted_at,exam_title').eq('user_id', u).order('submitted_at', { ascending: true }).limit(500);
      return r.error ? null : r.data || []; } catch (e) { return null; }
  }
  function streak(d) { var days = d.days || {}, n = 0, t = new Date(); if (!days[today()]) t.setDate(t.getDate() - 1); while (days[t.toISOString().slice(0, 10)]) { n++; t.setDate(t.getDate() - 1); } return n; }
  function subjStats() {
    var subj = {}; (rows || []).forEach(function (r) { var ss = r.subject_scores || {};
      Object.keys(ss).forEach(function (k) { var v = ss[k], sc = typeof v === 'number' ? v : (v && (v.score != null ? v.score : v.correct)), mx = v && typeof v === 'object' ? (v.max != null ? v.max : v.total) : null;
        if (sc == null) return; subj[k] = subj[k] || { s: 0, m: 0, n: 0 }; subj[k].s += +sc; subj[k].m += mx != null ? +mx : 0; subj[k].n++; }); });
    return Object.keys(subj).map(function (k) { var o = subj[k]; return { k: k, p: o.m ? pct(o.s, o.m) : null, n: o.n }; }).filter(function (x) { return x.p !== null; }).sort(function (a, b) { return a.p - b.p; });
  }
  function marked() { try { return typeof __getMarked === 'function' ? __getMarked() : []; } catch (e) { return []; } }
  function weak() { try { return typeof weakLocalRead === 'function' && uid() ? weakLocalRead(uid()) : []; } catch (e) { return []; } }
  function go(v) { root.classList.remove('on'); if (typeof setView === 'function') setView(v); }
  function askAI(text) { root.classList.remove('on'); if (typeof setView === 'function') setView('ai-assistant'); setTimeout(function () { if (typeof sendAiMessage === 'function') sendAiMessage(text); }, 500); }

  function home() {
    var d = load(), p = window.state && state.profile || {}, nm = p.full_name || p.name || p.first_name || (state.authUser && state.authUser.email ? state.authUser.email.split('@')[0] : 'Student');
    var goal = d.goal || 30, done = (d.days || {})[today()] || 0, n = rows ? rows.length : 0;
    var avg = n ? Math.round(rows.reduce(function (a, r) { return a + pct(r.total_score, r.max_score); }, 0) / n) : null;
    var qs = rows ? rows.reduce(function (a, r) { return a + (r.answered_count || 0); }, 0) : 0, sh = subjStats();
    var h = '<div class="mu-c mu-hero"><div style="opacity:.85;font-size:13px">Welcome back</div><div style="font-size:24px;font-weight:800">' + esc(nm) + '</div><div class="mu-row"><span>' + done + ' / ' + goal + ' min today</span><span>🔥 ' + streak(d) + '-day streak</span></div><div class="mu-bar"><i style="width:' + Math.min(100, pct(done, goal)) + '%"></i></div></div>';
    h += '<div class="mu-grid"><div class="mu-c mu-stat"><b>' + n + '</b>Exams taken</div><div class="mu-c mu-stat"><b>' + (avg == null ? '–' : avg + '%') + '</b>Average score</div><div class="mu-c mu-stat"><b>' + qs + '</b>Questions answered</div><div class="mu-c mu-stat"><b>' + (marked().length + weak().length) + '</b>To revise</div></div>';
    h += '<div class="mu-c"><h3>Recommended today</h3><p>' + (sh.length ? 'Revise <b>' + esc(sh[0].k) + '</b> (' + sh[0].p + '%).' : weak().length ? 'Redo your ' + weak().length + ' missed questions.' : 'Take a past-question or CBT practice to unlock personal recommendations.') + '</p></div>';
    h += '<div class="mu-c"><h3>Quick access</h3><div class="mu-grid"><button class="mu-b" data-go="mysubjects">Practice</button><button class="mu-b" data-go="mockexam">Mock Arena</button><button class="mu-b" data-go="flashcards">Flashcards</button><button class="mu-b" data-go="topic">Topic practice</button><button class="mu-b" data-go="ai-assistant">AI Tutor</button><button class="mu-b mu-g" data-a="log">+15 min studied</button></div></div>';
    var recent = (rows || []).slice(-4).reverse().map(function (r) { return '<div class="mu-row"><span>' + esc(r.exam_title || r.mode) + '</span><span>' + pct(r.total_score, r.max_score) + '%</span></div>'; }).join('');
    return h + '<div class="mu-c"><h3>Recent activity</h3>' + (recent || '<p class="mu-e">Nothing yet. Finish an exam and it will show here.</p>') + '</div>';
  }
  function qCard(q, key) {
    var opts = q.options || [], ci = typeof q.correct_answer === 'number' ? q.correct_answer : -1, d = load(), seen = (d.rev || {})[key];
    var ans = ci >= 0 ? esc(String.fromCharCode(65 + ci) + '. ' + (opts[ci] || '')) : esc(q.correct_answer || '');
    return '<div class="mu-q"><div class="mu-e">' + esc(q.subject_name || 'General') + '</div><div>' + esc(q.text || q.question || '') + '</div>' +
      (openQ[key] ? '<div class="mu-c" style="background:#EAF4EE;margin-top:6px"><b>Answer:</b> ' + ans + (q.explanation ? '<br>' + esc(q.explanation) : '') + '</div>' : '') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="mu-b" data-a="show" data-k="' + esc(key) + '">' + (openQ[key] ? 'Hide' : 'Show answer') + '</button><button class="mu-b mu-g" data-a="seen" data-k="' + esc(key) + '">' + (seen ? '✓ Revised' : 'Mark revised') + '</button><button class="mu-b" data-a="askq" data-k="' + esc(key) + '">Explain with AI</button></div></div>';
  }
  var qMap = {};
  function revision() {
    var items = []; marked().forEach(function (q, i) { items.push({ q: q, key: 'm' + (q.h || i), src: 'Marked' }); }); weak().forEach(function (q, i) { items.push({ q: q, key: 'w' + (q.question_id || i), src: 'Missed' }); });
    qMap = {}; items.forEach(function (x) { qMap[x.key] = x.q; });
    if (!items.length) return '<div class="mu-c"><h3>Revision Centre</h3><p class="mu-e">No marked or missed questions yet. Mark a question during practice, or answer some wrongly, and it will be collected here for revision.</p></div>';
    var subs = {}; items.forEach(function (x) { subs[x.q.subject_name || 'General'] = 1; });
    var shown = items.filter(function (x) { return !qFilter || (x.q.subject_name || 'General') === qFilter; });
    var d = load(), rv = items.filter(function (x) { return (d.rev || {})[x.key]; }).length;
    return '<div class="mu-c"><h3>Revision progress</h3><div class="mu-row"><span>' + rv + ' of ' + items.length + ' revised</span><span>' + pct(rv, items.length) + '%</span></div><div class="mu-bar"><i style="width:' + pct(rv, items.length) + '%"></i></div>' +
      '<select data-f><option value="">All topics and subjects</option>' + Object.keys(subs).map(function (s) { return '<option' + (s === qFilter ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></div>' +
      '<div class="mu-c">' + shown.slice(0, 40).map(function (x) { return '<div class="mu-e" style="margin-top:6px">' + x.src + '</div>' + qCard(x.q, x.key); }).join('') + (shown.length > 40 ? '<p class="mu-e">Showing 40 of ' + shown.length + '. Use the filter to narrow down.</p>' : '') + '</div>';
  }
  function analytics() {
    if (rows === null) return '<div class="mu-c mu-e">Sign in and complete an exam to see analytics. If you are signed in, your history could not be loaded right now.</div>';
    if (!rows.length) return '<div class="mu-c"><h3>No exams yet</h3><p class="mu-e">Finish a CBT or past-question exam and your analytics will appear here.</p></div>';
    var s = rows.map(function (r) { return pct(r.total_score, r.max_score); }), av = function (a) { return a.length ? Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length) : null; };
    var avg = av(s), trend = s.length > 5 ? av(s.slice(-5)) - av(s.slice(-10, -5)) : null, sh = subjStats();
    var bars = s.slice(-12).map(function (p) { return '<div style="flex:1;display:flex;align-items:flex-end;height:90px;margin:0 2px"><div title="' + p + '%" style="width:100%;height:' + Math.max(p, 3) + '%;background:#0B6B45;border-top:3px solid #C9A227;border-radius:4px 4px 0 0"></div></div>'; }).join('');
    var h = '<div class="mu-c"><h3>Overall</h3><div style="font-size:34px;font-weight:800;color:#0B6B45">' + avg + '%</div><div class="mu-e">Average over ' + rows.length + ' exams' + (trend === null ? '' : ' · ' + (trend >= 0 ? '▲ ' : '▼ ') + Math.abs(trend) + ' pts vs previous 5') + '</div><div style="display:flex;margin-top:10px">' + bars + '</div></div>';
    h += '<div class="mu-c"><h3>Subjects (weakest first)</h3>' + (sh.length ? sh.map(function (x) { return '<div class="mu-row"><b>' + esc(x.k) + '</b><span>' + x.p + '% · ' + x.n + ' exams</span></div><div class="mu-bar"><i style="width:' + x.p + '%"></i></div>'; }).join('') : '<p class="mu-e">Subject breakdown is not available in your saved results yet.</p>') + '</div>';
    if (sh.length) h += '<div class="mu-c"><h3>Weak area and advice</h3><p>Your weakest subject is <b>' + esc(sh[0].k) + '</b> at ' + sh[0].p + '%. Do a 20-minute topic drill, review its missed questions in Revision, then retake a past paper.</p></div>';
    return h + '<div class="mu-c"><h3>Learning history</h3>' + rows.slice(-8).reverse().map(function (r) { return '<div class="mu-row"><span>' + esc(r.exam_title || r.mode) + '</span><span>' + pct(r.total_score, r.max_score) + '% · ' + new Date(r.submitted_at).toLocaleDateString() + '</span></div>'; }).join('') + '</div>';
  }
  function planner() {
    var d = load(), goal = d.goal || 30, done = (d.days || {})[today()] || 0, tt = d.tt || [], ch = ['Answer 20 questions in one subject', 'Redo 10 missed questions', 'Study one new topic for 20 minutes', 'Take one timed mini-CBT'], c = ch[new Date().getDate() % ch.length];
    return '<div class="mu-c"><h3>Daily goal</h3><div class="mu-row"><span>' + done + ' / ' + goal + ' min today</span><span>🔥 ' + streak(d) + '-day streak</span></div><div class="mu-bar"><i style="width:' + Math.min(100, pct(done, goal)) + '%"></i></div><div style="display:flex;gap:8px;margin-top:10px"><button class="mu-b mu-g" data-a="log">+15 min studied</button><button class="mu-b" data-a="goal">Set goal</button></div></div>' +
      '<div class="mu-c"><h3>Today\'s challenge</h3><p>' + c + '</p><button class="mu-b mu-g" data-a="chal">' + (d.chal === today() ? '✓ Completed' : 'Mark complete') + '</button></div>' +
      '<div class="mu-c"><h3>Timetable</h3>' + (tt.length ? tt.map(function (x, i) { return '<div class="mu-row"><span><b>' + esc(x.day) + '</b> ' + esc(x.time) + ' · ' + esc(x.subject) + '</span><button class="mu-b mu-r" style="min-height:36px" data-a="del" data-i="' + i + '">Remove</button></div>'; }).join('') : '<p class="mu-e">No sessions planned yet.</p>') +
      '<select id="mu-day"><option>Mon</option><option>Tue</option><option>Wed</option><option>Thu</option><option>Fri</option><option>Sat</option><option>Sun</option></select><input id="mu-time" type="time" value="18:00"><input id="mu-sub" placeholder="Subject or topic"><button class="mu-b" data-a="add" style="width:100%;margin-top:6px">Add session</button><button class="mu-b mu-g" data-a="remind" style="width:100%;margin-top:8px">Enable study reminders</button><p class="mu-e">Reminders appear while MyUTME is open or installed, on devices that allow notifications.</p></div>' +
      '<div class="mu-c"><h3>My notes</h3><textarea id="mu-n" rows="5" placeholder="Formulas, mistakes to avoid, topics to revisit...">' + esc(d.notes || '') + '</textarea><button class="mu-b" data-a="note" style="width:100%">Save notes</button><p class="mu-e">Saved on this device.</p></div>';
  }
  function aiTab() {
    return '<div class="mu-c"><h3>AI Learning Assistant</h3><p class="mu-e">Type a subject or topic, then choose what you need. Opens the AI Tutor with your request.</p><input id="mu-ait" placeholder="e.g. Differentiation, Photosynthesis">' +
      '<div class="mu-grid" style="margin-top:6px"><button class="mu-b" data-ai="simple">Explain simply</button><button class="mu-b" data-ai="rev">Revision plan</button><button class="mu-b" data-ai="quiz">Test me</button><button class="mu-b" data-ai="guide">Study guidance</button></div></div>' +
      '<div class="mu-c"><button class="mu-b mu-g" data-go="ai-assistant" style="width:100%">Open AI Tutor chat and history</button></div>';
  }
  function exams() {
    var n = (window.SUBJECTS || []).length;
    return '<div class="mu-c"><h3>JAMB / UTME</h3><p>' + n + ' subjects with past questions, topic drills, notes and mock exams.</p><button class="mu-b" data-go="mysubjects">Open JAMB practice</button></div>' +
      '<div class="mu-c"><h3>WAEC</h3><p>Available now: English and Mathematics past papers.</p><p class="mu-e">Content needed: more WAEC subjects as <b>questions-waec-&lt;subject&gt;.json</b> files.</p><button class="mu-b" data-go="mysubjects">Open practice</button></div>' +
      '<div class="mu-c"><h3>NECO</h3><p class="mu-e">No NECO questions are in the app yet. Real past papers are needed as <b>questions-neco-&lt;subject&gt;.json</b> files. Nothing is invented in the meantime.</p></div>';
  }
  function badges() {
    var n = rows ? rows.length : 0, qs = rows ? rows.reduce(function (a, r) { return a + (r.answered_count || 0); }, 0) : 0, best = rows ? Math.max.apply(null, rows.map(function (r) { return pct(r.total_score, r.max_score); }).concat(0)) : 0, st = streak(load());
    return [['First exam', n >= 1], ['10 exams', n >= 10], ['100 questions', qs >= 100], ['70%+ score', best >= 70], ['3-day streak', st >= 3], ['7-day streak', st >= 7]].map(function (b) { return '<span class="mu-badge' + (b[1] ? '' : ' mu-off') + '">' + (b[1] ? '🏅 ' : '🔒 ') + b[0] + '</span>'; }).join('');
  }
  async function loadPosts() { cm.err = ''; try { var r = await supabase.from('mu_posts').select('id,author,subject,title,body,created_at').order('created_at', { ascending: false }).limit(30); if (r.error) throw r.error; cm.posts = r.data || []; } catch (e) { cm.posts = null; cm.err = 'setup'; } draw(); }
  async function loadReplies(id) { try { var r = await supabase.from('mu_replies').select('author,body,created_at').eq('post_id', id).order('created_at').limit(100); cm.replies = r.data || []; } catch (e) { cm.replies = []; } draw(); }
  function community() {
    var h = '<div class="mu-c"><h3>Achievement badges</h3>' + badges() + '</div>';
    if (!uid()) return h + '<div class="mu-c mu-e">Sign in to join the discussion.</div>';
    if (cm.err === 'setup') return h + '<div class="mu-c"><h3>Discussion centre</h3><p class="mu-e">Not set up yet. Run <b>community-setup.sql</b> once in your Supabase SQL editor, then reopen this tab.</p></div>';
    if (cm.posts === null) { loadPosts(); return h + '<div class="mu-c mu-e">Loading…</div>'; }
    if (cm.open) { var p = cm.posts.filter(function (x) { return x.id === cm.open; })[0] || {};
      return h + '<div class="mu-c"><button class="mu-b" data-a="back">← Back</button><h3 style="margin-top:10px">' + esc(p.title) + '</h3><div class="mu-e">' + esc(p.author) + ' · ' + esc(p.subject) + '</div><p>' + esc(p.body) + '</p><hr>' + (cm.replies || []).map(function (r) { return '<div class="mu-q"><b>' + esc(r.author) + '</b><div>' + esc(r.body) + '</div></div>'; }).join('') + '<textarea id="mu-rp" rows="3" placeholder="Write a reply"></textarea><button class="mu-b" data-a="reply" style="width:100%">Reply</button></div>'; }
    return h + '<div class="mu-c"><h3>Ask the community</h3><input id="mu-pt" placeholder="Title" maxlength="120"><input id="mu-ps" placeholder="Subject (e.g. Physics)" maxlength="40"><textarea id="mu-pb" rows="3" placeholder="Your question or tip" maxlength="1500"></textarea><button class="mu-b" data-a="post" style="width:100%">Post</button></div><div class="mu-c"><h3>Discussions</h3>' +
      (cm.posts.length ? cm.posts.map(function (x) { return '<div class="mu-q"><b>' + esc(x.title) + '</b><div class="mu-e">' + esc(x.author) + ' · ' + esc(x.subject) + '</div><button class="mu-b" style="min-height:36px;margin-top:4px" data-a="open" data-i="' + x.id + '">Open</button></div>'; }).join('') : '<p class="mu-e">No discussions yet. Start the first one.</p>') + '</div>';
  }
  var TABS = [['home', 'Home'], ['revision', 'Revision'], ['analytics', 'Analytics'], ['planner', 'Planner'], ['ai', 'AI Coach'], ['exams', 'Exams'], ['community', 'Community']];
  function draw() { if (!root) return; root.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); });
    var f = { home: home, revision: revision, analytics: analytics, planner: planner, ai: aiTab, exams: exams, community: community }[tab]; var sc = main.scrollTop; main.innerHTML = f(); main.scrollTop = sc; }
  function aiText(kind, topic) { var t = topic || 'the topic I am studying';
    return { simple: 'Explain ' + t + ' in very simple words with one example, for a UTME student.', rev: 'Give me a short 3-day revision plan for ' + t + ' for UTME.', quiz: 'Ask me 5 UTME-style multiple choice questions on ' + t + ', one at a time, and mark my answers.', guide: 'How should I study ' + t + ' to score high in UTME? Give clear steps.' }[kind]; }
  async function act(e) {
    var g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    var ai = e.target.closest('[data-ai]'); if (ai) { var el = document.getElementById('mu-ait'); askAI(aiText(ai.dataset.ai, el && el.value.trim())); return; }
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, d = load();
    if (a === 'log') { d.days = d.days || {}; d.days[today()] = (d.days[today()] || 0) + 15; }
    else if (a === 'goal') { var g2 = parseInt(prompt('Daily goal in minutes', d.goal || 30), 10); if (g2 > 0) d.goal = g2; }
    else if (a === 'chal') { d.chal = today(); }
    else if (a === 'add') { var s = document.getElementById('mu-sub').value.trim(); if (!s) return; d.tt = (d.tt || []).concat({ day: document.getElementById('mu-day').value, time: document.getElementById('mu-time').value, subject: s }); }
    else if (a === 'del') { (d.tt = d.tt || []).splice(+b.dataset.i, 1); }
    else if (a === 'note') { d.notes = document.getElementById('mu-n').value; }
    else if (a === 'show') { openQ[b.dataset.k] = !openQ[b.dataset.k]; draw(); return; }
    else if (a === 'seen') { d.rev = d.rev || {}; d.rev[b.dataset.k] = !d.rev[b.dataset.k]; }
    else if (a === 'askq') { var q = qMap[b.dataset.k] || {}; askAI('Explain this question and why the correct answer is right: ' + (q.text || q.question || '') + ' Options: ' + (q.options || []).join(' | ')); return; }
    else if (a === 'remind') { if (!('Notification' in window)) { alert('Notifications are not supported on this device.'); return; } Notification.requestPermission().then(function (p) { alert(p === 'granted' ? 'Reminders enabled.' : 'Permission not granted.'); }); return; }
    else if (a === 'open') { cm.open = b.dataset.i; cm.replies = null; loadReplies(cm.open); return; }
    else if (a === 'back') { cm.open = null; draw(); return; }
    else if (a === 'post' || a === 'reply') {
      var nm = (state.profile && (state.profile.full_name || state.profile.name)) || (state.authUser.email || 'Student').split('@')[0];
      try { var res;
        if (a === 'post') { var t = document.getElementById('mu-pt').value.trim(), bd = document.getElementById('mu-pb').value.trim(); if (!t || !bd) { alert('Add a title and your question.'); return; }
          res = await supabase.from('mu_posts').insert([{ user_id: uid(), author: nm, subject: document.getElementById('mu-ps').value.trim() || 'General', title: t, body: bd }]); if (res.error) throw res.error; cm.posts = null; }
        else { var rb = document.getElementById('mu-rp').value.trim(); if (!rb) return; res = await supabase.from('mu_replies').insert([{ post_id: cm.open, user_id: uid(), author: nm, body: rb }]); if (res.error) throw res.error; loadReplies(cm.open); return; }
      } catch (er) { alert('Could not post right now. Please try again.'); }
      draw(); return; }
    save(d); draw();
  }
  function remindTick() { if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var d = load(), n = new Date(), k = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n.getDay()], hm = n.toTimeString().slice(0, 5), f = d.fired || {};
    (d.tt || []).forEach(function (x) { var id = today() + x.time + x.subject; if (x.day === k && x.time === hm && !f[id]) { f[id] = 1; new Notification('MyUTME study time', { body: x.subject, icon: 'icon-192.png' }); } }); d.fired = f; save(d); }
  async function open() { root.classList.add('on'); draw(); rows = await fetchHistory(); draw(); }
  function init() {
    var fab = document.createElement('button'); fab.id = 'mu-ins-fab'; fab.textContent = '📚 Study Hub'; fab.setAttribute('aria-label', 'Open Study Hub'); document.body.appendChild(fab);
    root = document.createElement('div'); root.id = 'mu-ins'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'MyUTME Study Hub');
    root.innerHTML = '<header><b style="font-size:18px">MyUTME Study Hub</b><button class="mu-b mu-g" data-close>Close</button></header><nav>' + TABS.map(function (t) { return '<button data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav><main></main>';
    document.body.appendChild(root); main = root.querySelector('main'); fab.onclick = open;
    root.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) { root.classList.remove('on'); return; } var t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; draw(); return; } act(e); });
    root.addEventListener('change', function (e) { if (e.target.matches('[data-f]')) { qFilter = e.target.value; draw(); } });
    setInterval(remindTick, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
