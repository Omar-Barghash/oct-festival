// OCT Film Festival app — screens and flow.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var agTimer = null, voteTimer = null, judgeTimer = null, GT = null, VOTE = {}, JUDGE = {};
  var LS = 'octMe_v1', CFG = null, ME = null, PENDING = null, AFTER_REG = null, STAFF = null, boardTab = 'teams', boardTimer = null, engTab = 'over', engTimer = null, ENG = null, engQ = '', curTeam = null;
  var ERR = {
    bad_mobile: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.', bad_name: 'اكتب اسمك.', bad_team: 'اختار فريقك من القايمة.',
    not_registered: 'محتاج تسجّل الأول.', game_closed: 'اللعبة مقفولة دلوقتي.', huw_done: 'إنت حليتها خلاص ونقطك اتحسبت — كل واحد ليه حل صح واحد بس.', zb_done: 'إنت خلّصتها خلاص ونقطك اتحسبت — كل واحد ليه مرة واحدة محسوبة.', time_up: 'الوقت كان خلص، ماتسجلش.', run_expired: 'المحاولة دي خلص وقتها، ابدأ تاني.',
    too_fast: 'الحل ده أسرع من الطبيعي، ماتسجلش.', bad_pin: 'الرقم السري غلط.', staff_login_expired: 'ادخل بالرقم السري تاني.',
    scoring_closed: 'التسجيل مقفول دلوقتي.', vote_closed: 'التصويت على الفقرة دي اتقفل.', already_voted: 'إنت صوّت للفقرة دي قبل كده ✓', own_team: 'ماينفعش تصوّت لفريقك 😉',
    act_not_started: 'الفقرة لسه مابدأتش.', act_closed: 'الفقرة اتقفلت، اطلب من رئيس اللجنة يفتحها.', another_live: 'فيه فقرة تانية شغالة، انهيها الأول.', not_live: 'الفقرة مش شغالة.', judges_missing: 'لسه مش كل الحكام سلّموا.', already_started: 'الفقرة بدأت، ماينفعش تتحرك.', bad_device: 'افتح الصفحة من المتصفح العادي.', bad_points: 'السكور برّه الحدود المسموحة.', forbidden: 'مش مسموح لك تسجّل ده.', board_hidden: 'السكوربورد هيظهر قريب 🎬', form_closed: 'الورقة مقفولة دلوقتي.', too_long: 'الكلام طويل أوي، اختصروا شوية.', bad_data: 'حصلت مشكلة في الورقة، جرّب تاني.', bad_station: 'المحطة مش موجودة.', unknown_action: 'السيرفر لسه مااتحدّثش للنسخة دي — جرّب كمان شوية.'
  };
  function err(e) { var c = e && (e.code || e.message); return ERR[c] || (/fetch|network|http_/i.test(String(c)) ? 'مفيش اتصال. اتأكد من النت وجرّب تاني.' : 'حصلت مشكلة: ' + c); }
  function toast(t) { var x = $('toast'); x.textContent = t; x.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { x.classList.remove('on'); }, 2600); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function store(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  ME = load();

  // ---------------- router ----------------
  function staffSession() { try { return JSON.parse(sessionStorage.getItem('octStaff') || 'null'); } catch (e) { return null; } }
  function isAdmin() { var s = staffSession(); return !!(s && s.staff && s.staff.role === 'admin'); }
  function isStaff() { var s = staffSession(); return !!(s && s.staff); }
  // «من سيوفر المليون» is open to everyone (Omar, 20 Dec 2026 19:43 — launch)
  // team agenda: admins and moderators see it now, everyone from Tuesday morning (Omar, 20 Dec 2026)
  function agOpen() { var A = window.OCT_AGENDA; return !!A && Date.now() >= Date.parse(A.openAt); }
  function markAdmin() { document.body.classList.toggle('is-admin', isAdmin()); document.body.classList.toggle('is-staff', isStaff()); document.body.classList.toggle('ag-open', agOpen()); }
  function go(v) { if (location.hash !== '#' + v) location.hash = v; else route(); }
  function route() {
    var v = (location.hash || '#home').slice(1).split('?')[0] || 'home';
    // «من سيوفر المليون» is its own full-screen page (mil/); registration first
    if (v === 'agenda' && !isStaff() && !agOpen()) v = 'home';
    if (v === 'agenda' && !isStaff() && !ME) { AFTER_REG = 'agenda'; v = 'register'; }
    if (v === 'sform' && !isStaff() && !agOpen()) v = 'home';
    if (v === 'sform' && !isStaff() && !ME) { AFTER_REG = location.hash.slice(1); v = 'register'; }
    if (v === 'mil') { if (ME) { location.href = 'mil/'; return; } AFTER_REG = 'mil'; v = 'register'; }
    if (v === 'tank') { location.href = 'tank/'; return; }   // «بين التانك والأرض» station papers: static page, open to everyone (Omar, 22 Dec 2026)
    if (v === 'kenz') { location.href = 'kenz/'; return; }   // «الكنز» chest questions: static page, no answers in it
    if (v === 'nazer') { if (ME) { location.href = 'nazer/'; return; } AFTER_REG = 'nazer'; v = 'register'; }   // «الناظر» buzzer: its own full-screen page
    if (!$('v-' + v)) v = 'home';
    // scoreboard and «how points work» are for admins only
    if ((v === 'board' || v === 'how' || v === 'eng') && !isAdmin()) v = 'home';
    markAdmin(); ['win', 'lose'].forEach(function (i) { $(i).classList.remove('on'); });
    if (v === 'huw' && !ME) { AFTER_REG = 'huw'; v = 'register'; }
    if (v === 'zb' && !ME) { AFTER_REG = 'zb'; v = 'register'; }
    ['zbWin', 'zbLose'].forEach(function (i) { $(i).classList.remove('on'); });
    if (v !== 'zb' && window.ZBG) ZBG.stop();
    document.querySelectorAll('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'v-' + v); });
    clearInterval(boardTimer); clearInterval(voteTimer); clearInterval(judgeTimer); clearInterval(engTimer); clearInterval(agTimer);
    window.scrollTo(0, 0);
    if (v === 'home') renderHome();
    if (v === 'register') renderRegister();
    if (v === 'huw') renderHuwIntro();
    if (v === 'zb') renderZbIntro();
    if (v === 'board') { renderBoard(); boardTimer = setInterval(renderBoard, 30000); }
    if (v === 'how') renderHow();
    if (v === 'eng') { renderEng(true); engTimer = setInterval(function () { renderEng(true); }, 60000); }
    if (v === 'staff') renderStaff();
    if (v === 'vote') renderVote();
    if (v === 'agenda') { renderAgenda(); agTimer = setInterval(paintAgendaNow, 30000); }
    if (v !== 'sform' && SF && SF.dirty) sfSave(true);
    if (v === 'sform') renderSform();
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go]'); if (!t) return;
    e.preventDefault(); ['win', 'lose', 'zbWin', 'zbLose'].forEach(function (i) { $(i).classList.remove('on'); }); go(t.dataset.go);
  });
  window.addEventListener('hashchange', route);
  if (/[?&]screen=1/.test(location.search)) document.body.classList.add('screen');

  function config() {
    if (CFG) return Promise.resolve(CFG);
    return API.call('config').then(function (c) { CFG = c; return c; });
  }

  // ---------------- home ----------------
  function meCard(m) {
    if (!m) return '<div class="ticket"><div class="row"><div><div class="en" style="font-size:11px;color:var(--gold)">ADMIT ONE</div><h3>احجز تذكرتك للمهرجان</h3><div class="sub">سجّل اسمك وموبايلك وفريقك عشان نقطك تتجمع.</div></div><div class="stub"><div style="font-size:34px">🎟️</div></div></div><button class="btn g" data-go="register" style="margin-top:12px">سجّل دلوقتي</button></div>';
    return '<div class="ticket"><div class="row"><div style="min-width:0"><div class="en" style="font-size:11px;color:var(--gold)">ADMIT ONE · ' + esc(m.tail ? '•••' + m.tail : '') + '</div><h3 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(m.name) + '</h3><div class="sub">' + (m.team ? 'فريق ' + m.team + (m.studio ? ' · ' + esc(m.studio) : '') : 'من غير فريق') + '</div></div>' +
      '<div class="stub"><div class="k">نقطك</div><div class="v">' + (m.points || 0) + '</div><div class="k">' + (!m.points ? 'لسه مالكش نقط' : isAdmin() && m.rank ? 'الترتيب ' + m.rank + ' من ' + m.of : 'بتتحسب لفريقك') + '</div></div></div></div>';
  }
  function renderHome() {
    $('meCard').innerHTML = meCard(ME && ME.me);
    if (ME) API.call('me', { mobile: ME.mobile, token: ME.token }).then(function (r) { ME.me = r.me; store(ME); $('meCard').innerHTML = meCard(r.me); })
      .catch(function (e) { if ((e.code || e.message) === 'not_registered') { ME = null; store(null); $('meCard').innerHTML = meCard(null); } });
  }


  // ---------------- station forms: Lifting Permit («الهرم الرابع») + 5 Whys («الحادثة العالمية التالتة») ----------------
  // Team members type here (one phone per team); the server keeps the latest copy per team; Mickey scores it (Omar, 20 Dec 2026).
  var SF = null, sfTimer = null;
  function sfStation() { var m = /[?&]st=(\w+)/.exec(location.hash); return m && STATION_FORMS[m[1]] ? m[1] : 'haram'; }
  function sfTeam() { return isStaff() ? (+sessionStorage.getItem('octAgTeam') || 1) : ((ME && ME.me && +ME.me.team) || 0); }
  function sfKey(st, team) { return 'octForm_' + st + '_' + team; }
  function sfLoadLocal(st, team) { try { return JSON.parse(localStorage.getItem(sfKey(st, team)) || 'null'); } catch (e) { return null; } }
  function sfStoreLocal() { try { localStorage.setItem(sfKey(SF.st, SF.team), JSON.stringify({ data: SF.data, dirty: SF.dirty, at: Date.now() })); } catch (e) {} }
  function sfAuth() { return isStaff() ? { staffToken: (staffSession() || {}).token, team: SF.team } : { mobile: ME.mobile, token: ME.token }; }
  function sfFieldDone(f, v) {
    if (v == null || v === '') return false;
    if (f.kind === 'yn') return v.length === f.rows.length && v.every(function (x) { return x; });
    if (f.kind === 'rows') return v.some(function (r) { return r && (r[0] || r[1]); });
    if (f.kind === 'list') return v.some(function (x) { return x && String(x).trim(); });
    if (f.kind === 'multi') return v.length > 0;
    return String(v).trim() !== '';
  }
  function sfPartProgress(p) {
    var n = 0, d = 0;
    p.sections.forEach(function (s) { s.fields.forEach(function (f) { n++; if (sfFieldDone(f, SF.data[f.id])) d++; }); });
    return [d, n];
  }
  function sfField(f) {
    var v = SF.data[f.id], h = '<div class="sff" data-f="' + f.id + '">' + (f.label ? '<label>' + esc(f.label) + '</label>' : '') + (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '');
    if (f.kind === 'text') h += '<input data-k="v" maxlength="300" value="' + esc(v || '') + '">';
    else if (f.kind === 'area') h += '<textarea data-k="v" rows="3" maxlength="1500">' + esc(v || '') + '</textarea>';
    else if (f.kind === 'pick' || f.kind === 'multi') {
      var arr = f.kind === 'multi' ? (v || []) : [v];
      h += '<div class="sfopts">' + f.opts.map(function (o, i) { var on = arr.indexOf(String(i)) >= 0; return '<button type="button" data-k="o" data-i="' + i + '" class="' + (on ? 'on' : '') + '">' + (f.kind === 'multi' ? (on ? '☑ ' : '☐ ') : (on ? '● ' : '○ ')) + esc(o) + '</button>'; }).join('') + '</div>';
    } else if (f.kind === 'yn') {
      v = v || [];
      h += '<div class="sfyn">' + f.rows.map(function (r, i) {
        return '<div class="r"><span>' + esc(r) + '</span><button type="button" data-k="y" data-i="' + i + '" data-y="y" class="' + (v[i] === 'y' ? 'on y' : '') + '">✓ سليم</button><button type="button" data-k="y" data-i="' + i + '" data-y="n" class="' + (v[i] === 'n' ? 'on n' : '') + '">✗ عيب</button></div>';
      }).join('') + '</div>';
    } else if (f.kind === 'rows') {
      v = v || [];
      var n = Math.max(3, Math.min(f.n, v.filter(function (r) { return r && (r[0] || r[1]); }).length + 1));
      h += '<div class="sfrows">' + Array.apply(null, Array(n)).map(function (_, i) {
        var r = v[i] || ['', ''];
        return '<div class="r"><b>' + (i + 1) + '</b><input data-k="ra" data-i="' + i + '" placeholder="' + esc(f.a) + '" maxlength="200" value="' + esc(r[0]) + '"><input data-k="rb" data-i="' + i + '" placeholder="' + esc(f.b) + '" maxlength="300" value="' + esc(r[1]) + '"></div>';
      }).join('') + '</div>';
    } else if (f.kind === 'list') {
      v = v || [];
      h += '<div class="sflist">' + Array.apply(null, Array(f.n)).map(function (_, i) {
        return '<div class="r"><b>' + (i + 1) + '</b><input data-k="l" data-i="' + i + '" maxlength="300" placeholder="' + esc(f.ph ? f.ph[i] : '') + '" value="' + esc(v[i] || '') + '"></div>';
      }).join('') + '</div>';
    }
    return h + '</div>';
  }
  function sfFindField(id) { var r = null; SF.def.parts.forEach(function (p) { p.sections.forEach(function (s) { s.fields.forEach(function (f) { if (f.id === id) r = f; }); }); }); return r; }
  function sfDraw() {
    var def = SF.def, t = CFG && (CFG.teams || []).filter(function (x) { return +x.no === SF.team; })[0];
    $('sfHead').innerHTML = '<div class="en" style="font-size:11px;color:var(--gold)">' + esc(def.name) + ' · 22.12.2026</div><h3>' + def.icon + ' ' + esc(def.title) + '</h3><div class="sub">' +
      (SF.team ? 'فريق ' + SF.team + (t && t.studio ? ' · ' + esc(t.studio) : '') : '') + '</div><div class="hint" style="margin-top:6px">' + esc(def.intro) + '</div>';
    $('sfTabs').innerHTML = def.parts.map(function (p, i) { var pr = sfPartProgress(p); return '<button type="button" data-p="' + i + '" class="' + (i === SF.part ? 'on' : '') + (pr[0] === pr[1] ? ' full' : '') + '">' + esc(p.tab || p.title.replace(/:.*$/, '')) + '<small>' + pr[0] + '/' + pr[1] + '</small></button>'; }).join('');
    var p = def.parts[SF.part];
    $('sfBody').innerHTML = '<h3 class="sfh">' + esc(p.title) + '</h3>' + (p.sub ? '<div class="sub">' + esc(p.sub) + '</div>' : '') +
      p.sections.map(function (s) { return '<div class="card sfsec"><h4>' + esc(s.title) + '</h4>' + s.fields.map(sfField).join('') + '</div>'; }).join('') +
      '<div class="sfnav">' + (SF.part > 0 ? '<button type="button" class="btn o" data-p="' + (SF.part - 1) + '">→ اللي قبله</button>' : '<span></span>') +
      (SF.part < def.parts.length - 1 ? '<button type="button" class="btn o" data-p="' + (SF.part + 1) + '">اللي بعده ←</button>' : '') + '</div>';
    sfStatus();
  }
  function sfStatus(msg) {
    var s = SF.saved;
    $('sfState').innerHTML = msg || (SF.dirty ? '<span style="color:#ffb3b3">فيه تعديلات لسه ماتحفظتش على الأبلكيشن</span>' :
      s ? '✓ محفوظ على الأبلكيشن' + (s.by ? ' · ' + esc(s.by) : '') + (s.updated_at ? ' · ' + esc(String(s.updated_at).slice(11, 16)) : '') : 'لسه ماتحفظش');
  }
  function sfChanged() {
    SF.dirty = true; sfStoreLocal(); sfStatus();
    var pr = sfPartProgress(SF.def.parts[SF.part]), b = $('sfTabs').querySelector('[data-p="' + SF.part + '"] small'); if (b) b.textContent = pr[0] + '/' + pr[1];
    clearTimeout(sfTimer); sfTimer = setTimeout(function () { sfSave(true); }, 6000);
  }
  function sfSave(auto) {
    if (!SF || !SF.dirty || SF.busy) return Promise.resolve();
    SF.busy = true; clearTimeout(sfTimer); if (!auto) $('sfSave').disabled = true;
    var sent = JSON.stringify(SF.data);
    return API.call('formSave', Object.assign({ station: SF.st, data: sent }, sfAuth())).then(function (r) {
      if (JSON.stringify(SF.data) === sent) SF.dirty = false;
      SF.saved = r.form; sfStoreLocal(); sfStatus(); if (!auto) toast('✓ اتحفظ على الأبلكيشن');
    }).catch(function (e) { sfStatus('<span style="color:#ffb3b3">ماتحفظش: ' + esc(err(e)) + ' — هنجرّب تاني</span>'); if (!auto) toast(err(e)); clearTimeout(sfTimer); sfTimer = setTimeout(function () { sfSave(true); }, 15000); })
      .then(function () { SF.busy = false; $('sfSave').disabled = false; });
  }
  function renderSform() {
    var st = sfStation(), team = sfTeam();
    $('sfPick').style.display = isStaff() ? '' : 'none';
    if (!team) { SF = null; $('sfHead').innerHTML = '<h3>اختار فريقك الأول</h3><div class="sub">الورقة دي بتتحفظ باسم فريقك. ادخل «سجّل» واختار فريقك.</div>'; $('sfTabs').innerHTML = ''; $('sfBody').innerHTML = '<button class="btn g" data-go="register">سجّل واختار فريقك</button>'; $('sfState').textContent = ''; return; }
    var loc = sfLoadLocal(st, team);
    SF = { st: st, team: team, def: STATION_FORMS[st], part: 0, data: (loc && loc.data) || {}, dirty: !!(loc && loc.dirty), saved: null, busy: false };
    sfDraw();
    config().then(function () { if (SF && SF.st === st) sfDraw(); }).catch(function () {});
    if (isStaff()) {
      var sel = $('sfTeam');
      config().then(function () {
        sel.innerHTML = CFG.teams.map(function (t) { return '<option value="' + t.no + '">فريق ' + t.no + ' · ' + esc(t.studio) + '</option>'; }).join('');
        sel.value = team; sel.onchange = function () { sessionStorage.setItem('octAgTeam', sel.value); renderSform(); };
      }).catch(function () {});
    }
    API.call('formGet', Object.assign({ station: st }, isStaff() ? { staffToken: (staffSession() || {}).token, team: team } : { mobile: ME.mobile, token: ME.token })).then(function (r) {
      if (!SF || SF.st !== st || SF.team !== team) return;
      SF.saved = r.form;
      if (r.form && !SF.dirty) { try { SF.data = JSON.parse(r.form.data || '{}'); } catch (e) {} sfStoreLocal(); sfDraw(); }
      else sfStatus();
      if (SF.dirty) sfSave(true);
    }).catch(function (e) {
      var c = e.code || e.message;
      if (c === 'not_registered') { ME = null; store(null); AFTER_REG = location.hash.slice(1); go('register'); return; }
      sfStatus('<span style="color:#ffb3b3">' + esc(err(e)) + '</span>');
    });
  }
  $('sfTabs').onclick = $('sfBody').onclick = function (e) {
    if (!SF) return;
    var p = e.target.closest('[data-p]');
    if (p) { SF.part = +p.dataset.p; sfDraw(); window.scrollTo(0, $('sfTabs').offsetTop - 10); if (SF.dirty) sfSave(true); return; }
    var b = e.target.closest('button[data-k]'); if (!b) return;
    var fid = b.closest('.sff').dataset.f, f = sfFindField(fid), i = b.dataset.i;
    if (b.dataset.k === 'o') {
      if (f.kind === 'pick') SF.data[fid] = SF.data[fid] === i ? '' : i;
      else { var a = (SF.data[fid] || []).slice(), k = a.indexOf(i); if (k >= 0) a.splice(k, 1); else a.push(i); SF.data[fid] = a; }
    } else if (b.dataset.k === 'y') { var y = (SF.data[fid] || []).slice(); while (y.length < f.rows.length) y.push(''); y[+i] = y[+i] === b.dataset.y ? '' : b.dataset.y; SF.data[fid] = y; }
    b.closest('.sff').outerHTML = sfField(f); sfChanged();
  };
  $('sfBody').oninput = function (e) {
    if (!SF) return;
    var el = e.target.closest('[data-k]'); if (!el || el.tagName === 'BUTTON') return;
    var fid = el.closest('.sff').dataset.f, f = sfFindField(fid), k = el.dataset.k, i = +el.dataset.i;
    if (k === 'v') SF.data[fid] = el.value;
    else if (k === 'l') { var l = (SF.data[fid] || []).slice(); l[i] = el.value; SF.data[fid] = l; }
    else if (k === 'ra' || k === 'rb') {
      var rr = (SF.data[fid] || []).map(function (x) { return x ? x.slice() : ['', '']; }); while (rr.length <= i) rr.push(['', '']);
      rr[i][k === 'ra' ? 0 : 1] = el.value; SF.data[fid] = rr;
      var shown = el.closest('.sfrows').querySelectorAll('.r').length, used = rr.filter(function (r) { return r && (r[0] || r[1]); }).length;
      if (used >= shown && shown < f.n) { var wrap = document.createElement('div'); wrap.innerHTML = sfField(f); el.closest('.sfrows').appendChild(wrap.querySelector('.sfrows .r:last-child')); }
    }
    sfChanged();
  };
  $('sfSave').onclick = function () { if (SF && !SF.dirty) { toast('✓ محفوظ خلاص'); return; } sfSave(false); };
  window.addEventListener('pagehide', function () { if (SF && SF.dirty) sfSave(true); });
  function sfReadOnly(def, data) {
    // compact read-only view for the station scorer
    return def.parts.map(function (p) {
      return '<div class="sfro"><h4>' + esc(p.title) + '</h4>' + p.sections.map(function (s) {
        return s.fields.map(function (f) {
          var v = data[f.id], out = '';
          if (f.kind === 'yn') out = f.rows.map(function (r, i) { return (v && v[i] === 'y' ? '✓ ' : v && v[i] === 'n' ? '✗ ' : '— ') + esc(r); }).join('<br>');
          else if (f.kind === 'pick') out = v !== undefined && v !== '' ? esc(f.opts[+v]) : '—';
          else if (f.kind === 'multi') out = (v || []).map(function (i) { return esc(f.opts[+i]); }).join('، ') || '—';
          else if (f.kind === 'rows') out = (v || []).filter(function (r) { return r && (r[0] || r[1]); }).map(function (r) { return '• ' + esc(r[0]) + ' ← ' + esc(r[1]); }).join('<br>') || '—';
          else if (f.kind === 'list') out = (v || []).filter(function (x) { return x; }).map(function (x, i) { return (i + 1) + '. ' + esc(x); }).join('<br>') || '—';
          else out = v ? esc(v) : '—';
          return '<div><small>' + esc(f.label || s.title) + '</small><div>' + out + '</div></div>';
        }).join('');
      }).join('') + '</div>';
    }).join('');
  }

  // ---------------- team agenda ----------------
  var AR_D = '٠١٢٣٤٥٦٧٨٩';
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return AR_D[d]; }); }
  function hm(t) { var p = t.split(':'), h = +p[0], h12 = h > 12 ? h - 12 : h; return { t: h12 + ':' + p[1], ap: h < 12 ? 'ص' : 'م' }; }
  function agTeamNo() {
    if (isStaff()) { var k = +sessionStorage.getItem('octAgTeam'); if (k) return k; return (ME && ME.me && +ME.me.team) || 1; }
    return (ME && ME.me && +ME.me.team) || 0;
  }
  function agRows(no) {
    var A = window.OCT_AGENDA, tm = A.teams[no], rows = [];
    rows.push({ k: 'big', from: '09:00', to: '09:30', title: 'الافتتاح', note: 'على المسرح · كلنا مع بعض', img: 'assets/lockup-primary.png', wide: true });
    function block(list, slot) {
      if (!list.length) return;
      var gt = list[0][0] === 'gt';
      rows.push({ k: 'hd', from: list[0][1], title: (slot === 1 ? 'الفترة الأولى · ' : 'الفترة التانية · ') + (gt ? 'OCT Got Talent' : 'سينما السلامة والاستدامة') });
      list.forEach(function (it, i) {
        var st = A.stations[it[0]], note = [];
        if (it[0] === 'gt') note.push('ادخلوا المسرح واقعدوا — سينما كل الفرق: اتفرّجوا على أفلام زمايلكم وصوّتوا من الأبلكيشن بعد كل فيلم');
        else {
          note.push('محطة ' + arNum(i + 1) + ' من ' + arNum(list.length));
          if (st.topic) note.push(st.topic);
        }
        var tag = '';
        if (it[3]) tag = it[3];
        if (it[4]) { var o = (CFG && CFG.teams || []).filter(function (t) { return +t.no === +it[4]; })[0]; tag = 'ضد فريق ' + arNum(it[4]) + (o && o.studio ? ' · ' + o.studio : ''); }
        rows.push({ k: it[0] === 'gt' ? 'big' : '', from: it[1], to: it[2], title: st.name, note: note.join(' · '), tag: tag, img: st.img, wide: it[0] === 'gt' });
      });
    }
    if (tm) {
      var am = tm.items.filter(function (x) { return x[1] < '12:30'; }), pm = tm.items.filter(function (x) { return x[1] >= '12:30'; });
      block(am, 1);
      rows.push({ k: 'sep', from: '12:10', to: '13:40', title: 'بريك · ساعة ونص', note: 'أكل وصلاة وراحة — وجرّب ألعاب الأبلكيشن 🎮' });
      block(pm, 2);
    } else {
      rows.push({ k: 'sep', from: '09:30', to: '16:20', title: 'محطات سينما السلامة والاستدامة وOCT Got Talent', note: 'اختار فريقك من «سجّل» عشان تشوف مواعيد فريقك بالظبط.' });
    }
    rows.push({ k: 'big', from: '16:30', to: '17:00', title: 'الختام وجوايز الأوسكار', note: 'على المسرح · أحسن فريق وأحسن أسوشيت وتماثيل «النجم»', img: 'assets/lockup-primary.png', wide: true });
    return rows;
  }
  function renderAgenda() {
    var A = window.OCT_AGENDA; if (!A) return;
    var sel = $('agTeam');
    function draw() {
      var no = agTeamNo(), tm = A.teams[no], t = CFG && (CFG.teams || []).filter(function (x) { return +x.no === no; })[0];
      $('agHead').innerHTML = '<div class="row"><div style="min-width:0"><div class="en" style="font-size:11px;color:var(--gold)">YOUR DAY · 22.12.2026</div><h3>' + (no ? 'أجندة فريق ' + arNum(no) : 'أجندة اليوم') + '</h3><div class="sub">' +
        (t && t.studio ? esc(t.studio) + (t.film ? ' · «' + esc(t.film) + '»' : '') : (no ? '' : 'من 9 الصبح لـ 5 بالليل')) + '</div></div><div class="stub"><div class="k">' + (tm ? 'الصبح' : '') + '</div><div class="v" style="font-size:15px">' +
        (tm ? (tm.batch === 1 ? 'المحطات' : 'Got Talent') : '🎬') + '</div><div class="k">' + (tm ? 'بعد البريك: ' + (tm.batch === 1 ? 'Got Talent' : 'المحطات') : '') + '</div></div></div>';
      $('agList').innerHTML = agRows(no).map(function (r) {
        var a = hm(r.from), b = r.to ? hm(r.to) : null;
        return '<li class="' + r.k + '" data-from="' + r.from + '" data-to="' + (r.to || '') + '">' +
          (r.k === 'hd' ? '<div class="t"></div>' : '<div class="t">' + a.t + '<small>' + a.ap + '</small></div>') + '<span class="dot"></span>' +
          '<div class="box">' + (r.img ? '<img src="' + r.img + '" alt="" loading="lazy"' + (r.wide ? ' class="wide"' : '') + '>' : '') +
          '<div style="min-width:0"><b>' + esc(r.title) + '<span class="live" hidden>دلوقتي</span></b>' + (b ? '<div class="n">' + a.t + ' ' + a.ap + ' ← ' + b.t + ' ' + b.ap + '</div>' : '') +
          (r.note ? '<div class="n">' + esc(r.note) + '</div>' : '') + (r.tag ? '<span class="tag">' + esc(r.tag) + '</span>' : '') + '</div></div></li>';
      }).join('');
      paintAgendaNow();
    }
    if (isStaff()) {
      var opts = Object.keys(A.teams).map(Number).sort(function (a, b) { return a - b; });
      sel.innerHTML = opts.map(function (n) { var t = CFG && (CFG.teams || []).filter(function (x) { return +x.no === n; })[0]; return '<option value="' + n + '">فريق ' + n + (t && t.studio ? ' · ' + esc(t.studio) : '') + '</option>'; }).join('');
      sel.value = agTeamNo(); sel.onchange = function () { sessionStorage.setItem('octAgTeam', sel.value); draw(); };
      $('agGate').textContent = agOpen() ? 'الأجندة ظاهرة للكل دلوقتي.' : 'ظاهرة ليك إنت بس دلوقتي — هتظهر لكل الزملاء الثلاثاء 22 ديسمبر الساعة 6 الصبح.';
    }
    draw();
    config().then(function () { if ($('v-agenda').classList.contains('on')) { if (isStaff()) { var v = sel.value; renderAgendaOptsOnly(); sel.value = v; } draw(); } }).catch(function () {});
    function renderAgendaOptsOnly() {
      var opts = Object.keys(A.teams).map(Number).sort(function (a, b) { return a - b; });
      sel.innerHTML = opts.map(function (n) { var t = CFG && (CFG.teams || []).filter(function (x) { return +x.no === n; })[0]; return '<option value="' + n + '">فريق ' + n + (t && t.studio ? ' · ' + esc(t.studio) : '') + '</option>'; }).join('');
    }
    if (ME && !isStaff()) API.call('me', { mobile: ME.mobile, token: ME.token }).then(function (r) { var old = ME.me && ME.me.team; ME.me = r.me; store(ME); if (+old !== +(r.me && r.me.team)) draw(); }).catch(function () {});
  }
  function paintAgendaNow() {
    var A = window.OCT_AGENDA, n = new Date(), loc = new Date(n.getTime() + (n.getTimezoneOffset() + 120) * 60000);   // Cairo time
    var day = loc.getFullYear() + '-' + String(loc.getMonth() + 1).padStart(2, '0') + '-' + String(loc.getDate()).padStart(2, '0');
    var hhmm = String(loc.getHours()).padStart(2, '0') + ':' + String(loc.getMinutes()).padStart(2, '0'), onDay = A && day === A.day;
    document.querySelectorAll('#agList li').forEach(function (li) {
      var f = li.dataset.from, t = li.dataset.to, now = onDay && t && f <= hhmm && hhmm < t, done = onDay && t && hhmm >= t;
      li.classList.toggle('now', !!now); li.classList.toggle('done', !!done && !now);
      var l = li.querySelector('.live'); if (l) l.hidden = !now;
    });
  }

  // ---------------- register ----------------
  function renderRegister() {
    $('regErr').textContent = '';
    if (ME) { $('rName').value = ME.me ? ME.me.name : ''; $('rMobile').value = ME.mobile; }
    var sel = $('rTeam');
    sel.innerHTML = '<option value="">جاري تحميل الفرق…</option>';
    config().then(function (c) {
      sel.innerHTML = '<option value="">— اختار فريقك —</option>' + c.teams.map(function (t) { return '<option value="' + t.no + '">فريق ' + t.no + ' · ' + esc(t.studio) + '</option>'; }).join('') + '<option value="0">فريقي مش في القايمة</option>';
      if (ME && ME.me && ME.me.team) sel.value = ME.me.team;
    }).catch(function (e) { sel.innerHTML = '<option value="">—</option>'; $('regErr').textContent = err(e); });
  }
  $('regForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('rName').value.trim(), mobile = $('rMobile').value.trim(), team = $('rTeam').value;
    if (!name) return ($('regErr').textContent = ERR.bad_name);
    if (team === '') return ($('regErr').textContent = ERR.bad_team);
    $('regBtn').disabled = true; $('regErr').textContent = '';
    API.call('register', { name: name, mobile: mobile, team: team }).then(function (r) {
      ME = { mobile: r.me && mobile, token: r.token, me: r.me };
      ME.mobile = normalize(mobile); store(ME);
      toast('أهلاً ' + r.me.name + ' 🎬 تذكرتك جاهزة');
      var next = AFTER_REG || 'home'; AFTER_REG = null; go(next);
    }).catch(function (e2) { $('regErr').textContent = err(e2); }).then(function () { $('regBtn').disabled = false; });
  });
  function normalize(v) {
    var s = String(v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/\D/g, '');
    if (s.indexOf('20') === 0 && s.length === 12) s = '0' + s.slice(2);
    if (s.length === 10 && s[0] === '1') s = '0' + s;
    return s;
  }

  // ---------------- how ----------------
  function renderHow() {
    config().then(function (c) {
      var z = c.zb; if (z) $('howZb').textContent = z.finish + ' نقطة لفرز الـ30 قطعة + ' + z.clean + ' من غير ولا غلطة + ' + z.fast + ' لو في ' + z.fastSec + ' ثانية أو أقل (أو ' + z.good + ' لو في ' + z.goodSec + ' ثانية).';
      var h = c.huw; $('howHuw').textContent = h.finish + ' نقطة للحل + ' + h.perfect + ' لو حليتها في 11 رحلة + ' + h.fast + ' لو في دقيقتين أو أقل (أو ' + h.good + ' لو في 4 دقايق أو أقل).';
      $('howTeam').innerHTML = '<li><b>محطات الأفلام</b> يوم المهرجان (' + c.stations.map(function (s) { return '«' + esc(s.name) + '»'; }).join('، ') + ').</li>' +
        '<li><b>OCT Got Talent</b>: لجنة التحكيم + تصويت الجمهور.</li><li><b>بوستر الفريق</b>: لجنة البوسترات بتقيّمه.</li><li><b>نقط أفراد الفريق</b>: مجموع نقط كل واحد في الفريق من الكوادر والألعاب.</li>';
    }).catch(function () {});
  }

  // ---------------- game ----------------
  function attTxt(n) { return n ? (n === 1 ? 'من أول محاولة 🌟 · ' : 'في ' + n + ' محاولات · ') : ''; }
  function refreshMe() {
    if (!ME) return;
    API.call('me', { mobile: ME.mobile, token: ME.token }).then(function (r) {
      ME.me = r.me; store(ME); if ($('huwIntro').style.display !== 'none') { var e = $('huwErr').textContent; renderHuwIntro(true); $('huwErr').textContent = e; }
      if ($('v-zb').classList.contains('on') && $('zbIntro').style.display !== 'none') { var e2 = $('zbErr').textContent; renderZbIntro(true); $('zbErr').textContent = e2; }
    }).catch(function () {});
  }
  function renderHuwIntro(noFetch) {
    if (!noFetch) refreshMe();
    $('huwIntro').style.display = ''; $('huwGame').style.display = 'none'; $('huwErr').textContent = '';
    var m = ME && ME.me;
    var done = !!(m && m.huwBestMs);   // one correct solve per person: after it the game is locked
    $('huwBest').innerHTML = done ? '✓ حليتها في <b style="color:var(--gold)">' + HUW.fmtP(m.huwBestMs) + '</b> · ' + attTxt(m.huwAttempts) + m.huwBestPts + ' نقطة اتحسبت ليك<br>كل واحد ليه حل صح واحد بس، فاللعبة اتقفلت عليك.' : 'لاعب: <b>' + esc(m ? m.name : '') + '</b> · لو غلطت تعيد، وأول حل صح هو اللي بيتحسب.';
    $('huwPlay').style.display = done ? 'none' : '';
  }
  function countdown(cb) {
    var L = $('leader'), n = 3; L.classList.add('on'); $('leaderN').textContent = n;
    var ring = L.querySelector('.ring'), t0 = Date.now();
    var iv = setInterval(function () {
      var e = Date.now() - t0; ring.style.setProperty('--p', ((e % 800) / 8) + '%');
      var k = 3 - Math.floor(e / 800);
      if (k <= 0) { clearInterval(iv); L.classList.remove('on'); cb(); } else $('leaderN').textContent = k;
    }, 50);
  }
  function play() {
    $('huwErr').textContent = ''; $('huwPlay').disabled = true;
    ['win', 'lose'].forEach(function (i) { $(i).classList.remove('on'); });
    countdown(function () {
      // cover the screen with the game art while the server starts the official timer (it can take a few seconds)
      $('huwLoadT').textContent = 'جاري تجهيز المشهد… الوقت لسه مابدأش'; $('huwLoad').classList.add('on');
      var slow = setTimeout(function () { $('huwLoadT').textContent = 'النت بطيء شوية… ثواني والمشهد يبدأ'; }, 8000);
      API.call('gameStart', { mobile: ME.mobile, token: ME.token }).then(function (r) { clearTimeout(slow); if (r.attempt) toast('المحاولة رقم ' + r.attempt + ' 🎬'); launch(r.runId); })
        .catch(function (e) {
          clearTimeout(slow); $('huwLoad').classList.remove('on');
          var c = e.code || e.message;
          if (c === 'not_registered') { ME = null; store(null); AFTER_REG = 'huw'; go('register'); return; }
          if (c === 'huw_done') { refreshMe(); $('huwErr').textContent = err(e); $('huwPlay').style.display = 'none'; $('huwPlay').disabled = false; return; }
          if (c === 'game_closed') { $('huwErr').textContent = err(e); $('huwPlay').disabled = false; return; }
          toast('مفيش اتصال: هتلعب تمرين من غير تسجيل وقت'); launch(null);
        });
    });
  }
  function launch(runId) {
    $('huwPlay').disabled = false;
    $('huwIntro').style.display = 'none'; $('huwGame').style.display = '';
    HUW.start({ runId: runId, onWin: won, onLose: lost });
    $('huwLoad').classList.remove('on');
  }
  function lost(reason) { $('lr').innerHTML = esc(reason) + '<br>المشهد هيتعاد من الأول والوقت هيبدأ من جديد.'; $('lose').classList.add('on'); }
  function confetti(set) {
    for (var i = 0; i < 46; i++) { var f = document.createElement('div'); f.className = 'cf'; f.textContent = (set || ['💧', '🎬', '⭐', '🏆', '🍫'])[i % 5]; f.style.left = Math.random() * 100 + 'vw'; f.style.animationDuration = (2 + Math.random() * 3) + 's'; f.style.animationDelay = Math.random() * 1.5 + 's'; document.body.appendChild(f); setTimeout(function (x) { x.remove(); }.bind(null, f), 7000); }
  }
  function won(res) {
    PENDING = res;
    $('wn').textContent = ME && ME.me ? ME.me.name : '';
    $('wt').textContent = HUW.fmtP(res.clientMs);
    $('wtr').textContent = 'اتحلت في ' + res.moves.length + ' رحلة' + (res.moves.length === 11 ? ' — حل مثالي! 🌟' : ' (أحسن حل 11)');
    $('wpts').style.display = 'none'; $('wst').textContent = res.practice ? 'ده كان تمرين، الوقت ماتسجلش.' : 'بنسجّل وقتك الرسمي…';
    $('wTop').innerHTML = ''; $('pa').style.display = res.practice ? '' : 'none';
    $('win').classList.add('on'); confetti();
    if (!res.practice) submit();
  }
  function submit() {
    var res = PENDING; if (!res) return;
    API.call('gameFinish', { mobile: ME.mobile, token: ME.token, runId: res.runId, moves: res.moves }).then(function (r) {
      PENDING = null; ME.me = r.me; store(ME);
      $('wt').textContent = HUW.fmtP(r.ms);
      $('wpts').textContent = '+' + r.points + ' نقطة'; $('wpts').style.display = 'inline-block';
      $('wtr').textContent += r.attempts ? ' · ' + (r.attempts === 1 ? 'من أول محاولة 🌟' : 'في ' + r.attempts + ' محاولات') : ''; $('wst').textContent = '✓ اتسجّل في نقطك — ده الحل اللي محسوب ليك، واللعبة اتقفلت عليك.'; $('pa').style.display = 'none';
      $('wTop').innerHTML = gameList(r.top);
    }).catch(function (e) {
      if ((e.code || e.message) === 'huw_done') refreshMe();
      $('wst').innerHTML = esc(err(e)) + (/اتصال/.test(err(e)) ? ' <button class="btn o" id="retry" style="margin-top:6px">إعادة الإرسال</button>' : '');
      var b = $('retry'); if (b) b.onclick = function () { $('wst').textContent = 'بنجرّب تاني…'; submit(); };
    });
  }
  $('huwPlay').onclick = play;
  $('mv').onclick = function () { HUW.sail(); };
  $('rs').onclick = function () { HUW.stop(); play(); };
  $('ta').onclick = function () { $('lose').classList.remove('on'); play(); };
  $('pa').onclick = function () { $('win').classList.remove('on'); renderHuwIntro(); };

  // ---------------- game: «ازاي تخنق زينب؟» ----------------
  var ZPENDING = null;
  function renderZbIntro(noFetch) {
    if (!noFetch) refreshMe();
    ZBG.preload();
    $('zbIntro').style.display = ''; $('zbGame').style.display = 'none'; $('zbErr').textContent = '';
    var m = ME && ME.me, done = !!(m && m.zbBestMs);
    $('zbBest').innerHTML = done ? '✓ خلّصتها في <b style="color:var(--gold)">' + ZBG.fmtP(m.zbBestMs) + '</b> · ' + (m.zbMistakes != null ? m.zbMistakes + ' غلطة · ' : '') + attTxt(m.zbAttempts) + m.zbBestPts + ' نقطة اتحسبت ليك<br>كل واحد ليه مرة واحدة محسوبة، فاللعبة اتقفلت عليك.' : 'لاعب: <b>' + esc(m ? m.name : '') + '</b> · لو خسرت تعيد، وأول مرة تخلّص فيها هي اللي بتتحسب.';
    $('zbPlay').style.display = done ? 'none' : '';
    config().then(function (c) {
      var z = c.zb; if (!z) return;
      $('zbLimit').textContent = Math.round(z.timeSec / 60 * 10) / 10 + ' دقايق';
      $('zbPts').textContent = z.finish + ' نقطة لو فرزت الـ30 + ' + z.clean + ' لو من غير ولا غلطة + ' + z.fast + ' لو في ' + z.fastSec + ' ثانية أو أقل (أو ' + z.good + ' لو في ' + z.goodSec + ' ثانية أو أقل).';
    }).catch(function () {});
  }
  function zbPlay() {
    $('zbErr').textContent = ''; $('zbPlay').disabled = true;
    ['zbWin', 'zbLose'].forEach(function (i) { $(i).classList.remove('on'); });
    ZBG.preload();
    countdown(function () {
      $('zbLoadT').textContent = 'جاري تجهيز المطبخ… الوقت لسه مابدأش'; $('zbLoad').classList.add('on');
      var slow = setTimeout(function () { $('zbLoadT').textContent = 'النت بطيء شوية… ثواني والمشهد يبدأ'; }, 8000);
      API.call('zbStart', { mobile: ME.mobile, token: ME.token }).then(function (r) { clearTimeout(slow); if (r.attempt) toast('المحاولة رقم ' + r.attempt + ' 🎬'); ZBG.preload(function () { zbLaunch(r.runId, r.timeSec); }); })
        .catch(function (e) {
          clearTimeout(slow); $('zbLoad').classList.remove('on');
          var c = e.code || e.message;
          if (c === 'not_registered') { ME = null; store(null); AFTER_REG = 'zb'; go('register'); return; }
          if (c === 'zb_done') { refreshMe(); $('zbErr').textContent = err(e); $('zbPlay').style.display = 'none'; $('zbPlay').disabled = false; return; }
          if (c === 'game_closed') { $('zbErr').textContent = err(e); $('zbPlay').disabled = false; return; }
          toast('مفيش اتصال: هتلعب تمرين من غير تسجيل'); ZBG.preload(function () { zbLaunch(null, 180); });
        });
    });
  }
  function zbLaunch(runId, timeSec) {
    $('zbPlay').disabled = false;
    $('zbIntro').style.display = 'none'; $('zbGame').style.display = '';
    ZBG.start({ runId: runId, timeSec: timeSec || (CFG && CFG.zb ? CFG.zb.timeSec : 180), onWin: zbWon, onLose: zbLost });
    $('zbLoad').classList.remove('on');
    $('zbGame').scrollIntoView({ block: 'start' });
  }
  function zbLost(reason) { $('zbLr').innerHTML = esc(reason) + '<br>المشهد هيتعاد من الأول والوقت هيبدأ من جديد.'; $('zbLose').classList.add('on'); }
  function zbWon(res) {
    ZPENDING = res;
    $('zbWn').textContent = ME && ME.me ? ME.me.name : '';
    $('zbWt').textContent = ZBG.fmtP(res.clientMs);
    $('zbWtr').textContent = res.mistakes ? res.mistakes + ' غلطة' : 'من غير ولا غلطة! 🌟';
    $('zbWpts').style.display = 'none'; $('zbWst').textContent = res.practice ? 'ده كان تمرين، ماتسجلش.' : 'بنسجّل نتيجتك الرسمية…';
    $('zbTop').innerHTML = ''; $('zbPa').style.display = res.practice ? '' : 'none';
    $('zbWin').classList.add('on'); confetti(['♻️', '🎬', '⭐', '🏆', '🌿']);
    if (!res.practice) zbSubmit();
  }
  function zbSubmit() {
    var res = ZPENDING; if (!res) return;
    API.call('zbFinish', { mobile: ME.mobile, token: ME.token, runId: res.runId, log: res.log }).then(function (r) {
      ZPENDING = null; ME.me = r.me; store(ME);
      $('zbWt').textContent = ZBG.fmtP(r.ms);
      $('zbWpts').textContent = '+' + r.points + ' نقطة'; $('zbWpts').style.display = 'inline-block';
      $('zbWtr').textContent = (r.mistakes ? r.mistakes + ' غلطة' : 'من غير ولا غلطة! 🌟') + (r.attempts ? ' · ' + (r.attempts === 1 ? 'من أول محاولة' : 'في ' + r.attempts + ' محاولات') : '');
      $('zbWst').textContent = '✓ اتسجّل في نقطك — ودي المرة المحسوبة ليك، واللعبة اتقفلت عليك.'; $('zbPa').style.display = 'none';
      $('zbTop').innerHTML = zbList(r.top);
    }).catch(function (e) {
      if ((e.code || e.message) === 'zb_done') refreshMe();
      $('zbWst').innerHTML = esc(err(e)) + (/اتصال/.test(err(e)) ? ' <button class="btn o" id="zbRetry" style="margin-top:6px">إعادة الإرسال</button>' : '');
      var b = $('zbRetry'); if (b) b.onclick = function () { $('zbWst').textContent = 'بنجرّب تاني…'; zbSubmit(); };
    });
  }
  function zbList(top) {
    if (!top || !top.length) return '<div class="empty">كن أول واحد على اللوحة! 🎬</div>';
    var myTail = ME && ME.me ? ME.me.tail : null, myName = ME && ME.me ? ME.me.name : null;
    return top.map(function (r, i) {
      var me = r.tail === myTail && r.name === myName;
      return '<li class="' + (me ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>' + esc(r.name) + '</b><small>' + (r.team ? 'فريق ' + r.team + ' · ' + esc(r.studio) : '') + ' · ' + r.mistakes + ' غلطة · ' + (r.attempts ? r.attempts + ' محاولة · ' : '') + r.pts + ' نقطة</small></span><span class="sc">' + ZBG.fmtP(r.ms) + '</span></li>';
    }).join('');
  }
  $('zbPlay').onclick = zbPlay;
  $('zbRs').onclick = function () { ZBG.stop(); zbPlay(); };
  $('zbTa').onclick = function () { $('zbLose').classList.remove('on'); zbPlay(); };
  $('zbPa').onclick = function () { $('zbWin').classList.remove('on'); renderZbIntro(); };

  // ---------------- boards ----------------
  function gameList(top) {
    if (!top || !top.length) return '<div class="empty">كن أول واحد على اللوحة! 🎬</div>';
    var myTail = ME && ME.me ? ME.me.tail : null, myName = ME && ME.me ? ME.me.name : null;
    return top.map(function (r, i) {
      var me = r.tail === myTail && r.name === myName;
      return '<li class="' + (me ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>' + esc(r.name) + '</b><small>' + (r.team ? 'فريق ' + r.team + ' · ' + esc(r.studio) : '') + ' · ' + r.trips + ' رحلة · ' + (r.attempts ? r.attempts + ' محاولة · ' : '') + r.pts + ' نقطة</small></span><span class="sc">' + HUW.fmtP(r.ms) + '</span></li>';
    }).join('');
  }
  var COLORS = { stations: '#ffd24a', gt: '#e63946', posters: '#7fe3f0', associates: '#9fe8b3' };
  var LABEL = { stations: 'المحطات', gt: 'Got Talent', posters: 'البوستر', associates: 'نقط الأفراد' };
  function renderBoard() {
    API.call('board', { staffToken: (staffSession() || {}).token }).then(function (b) {
      var h = '';
      if (boardTab === 'teams') {
        var w = b.weights || {};
        h = '<div class="keyrow">' + Object.keys(LABEL).map(function (k) { return '<span style="--c:' + COLORS[k] + '">' + LABEL[k] + ' ' + (w[k] != null ? w[k] + '%' : '') + '</span>'; }).join('') + '</div>';
        var any = b.teams.some(function (t) { return t.total > 0; });
        h += !any ? '<div class="empty">الفرق لسه ماجمعتش نقط. يوم 22 ديسمبر الشاشة دي هتولّع 🔥</div>' : '<ol class="lb">' + b.teams.map(function (t, i) {
          var myTeam = ME && ME.me && ME.me.team === t.no;
          var bars = Object.keys(LABEL).map(function (k) { return '<i style="width:' + ((t.parts[k] || 0) * (w[k] || 0) / 100) + '%;background:' + COLORS[k] + '"></i>'; }).join('');
          return '<li class="' + (myTeam ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>فريق ' + t.no + ' · ' + esc(t.studio) + '</b><small>محطات ' + t.raw.stationsDone + '/' + t.raw.stationsCount + (t.raw.gt != null ? ' · Got Talent ' + t.raw.gt : '') + ' · نقط الأفراد ' + t.raw.associatesPts + (t.raw.factor && t.raw.factor < 1 ? ' · عددهم ' + t.raw.size + ' (السكور × 15/' + t.raw.size + ' من ' + t.raw.beforeSize + ')' : '') + '</small><div class="bars">' + bars + '</div></span><span class="sc">' + t.total + '</span></li>';
        }).join('') + '</ol>';
      } else if (boardTab === 'people') {
        var myTail = ME && ME.me ? ME.me.tail : null, myName = ME && ME.me ? ME.me.name : null;
        h = !b.associates.length ? '<div class="empty">لسه محدش جمع نقط. جاوب الكوادر والعب «جحيم تحت الماء»!</div>' : '<ol class="lb">' + b.associates.map(function (a, i) {
          var me = a.tail === myTail && a.name === myName;
          return '<li class="' + (me ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || a.rank) + '</span><span class="who"><b>' + esc(a.name) + '</b><small>' + (a.team ? 'فريق ' + a.team + ' · ' + esc(a.studio) : '') + ' · كوادر ' + a.qr + ' · ألعاب ' + a.games + '</small></span><span class="sc">' + a.pts + '</span></li>';
        }).join('') + '</ol>';
      } else if (boardTab === 'gt') {
        return API.call('gtState').then(function (g) {
          if (!g.announced || !g.results) { $('bBody').innerHTML = '<div class="empty">نتايج OCT Got Talent هتظهر هنا بعد «إعلان النتايج» على المسرح 🎭</div>'; return; }
          var c = g.results.choice;
          $('bBody').innerHTML = (c ? '<div class="ticket" style="margin:6px 0 10px"><div class="k">🎟️ اختيار الجمهور · Audience Choice</div><h3>فريق ' + c.team + ' · ' + esc(c.studio) + '</h3><div class="sub">«' + esc(c.film) + '» · ' + c.audience + ' من 100 · ' + c.votes + ' تقييم</div></div>' : '') +
            '<div class="keyrow"><span style="--c:#ffd24a">أحسن أداء = 50% لجنة التحكيم + 50% الجمهور</span></div><ol class="lb">' + g.results.best.map(function (t, i) {
              return '<li class="' + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>فريق ' + t.team + ' · ' + esc(t.studio) + '</b><small>«' + esc(t.film) + '» · اللجنة ' + t.panel + (t.audience != null ? ' · الجمهور ' + t.audience : '') + (t.overtime ? ' · خصم وقت' : '') + '</small></span><span class="sc">' + t.best + '</span></li>';
            }).join('') + '</ol>';
        });
      } else if (boardTab === 'mil') {
        // «من سيوفر المليون» — admins & moderators (Omar, 20 Dec 2026)
        return API.call('milBoard', { staffToken: (staffSession() || {}).token }).then(function (m) {
          var st = m.stats || {}, PR = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
          var x = '<div class="keyrow"><span style="--c:#ffd24a">لعبوا ' + (st.people || 0) + '</span><span style="--c:#7fe3f0">متوسط الوصول: سؤال ' + (st.avgLevel || 0) + '</span><span style="--c:#9fe8b3">وفّروا المليون ' + (st.won || 0) + '</span></div>';
          x += !(m.top || []).length ? '<div class="empty">لسه محدش لعب «من سيوفر المليون» 💰</div>' : '<ol class="lb">' + m.top.map(function (r, i) {
            return '<li class="' + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>' + esc(r.name) + '</b><small>' + (r.team ? 'فريق ' + r.team + ' · ' + esc(r.studio) + ' · ' : '') + 'جاوب ' + r.level + ' صح · ' + r.pts + ' نقطة</small></span><span class="sc">' + (r.level ? PR[r.level - 1].toLocaleString('en-US') + '<small style="display:block;font-size:10px">توفير</small>' : 0) + '</span></li>';
          }).join('') + '</ol>';
          if ((st.hardest || []).length) x += '<h3 style="margin:14px 4px 6px;color:var(--gold);font-size:15px">أصعب الأسئلة (وقّعت ناس أكتر)</h3><ol class="lb">' + st.hardest.map(function (q) {
            return '<li><span class="n">' + q.level + '</span><span class="who"><b style="font-size:13px;line-height:1.5">' + esc(q.q) + '</b><small>السؤال رقم ' + q.level + '</small></span><span class="sc">' + q.out + '</span></li>';
          }).join('') + '</ol>';
          $('bBody').innerHTML = x;
        });
      } else if (boardTab === 'zb') h = '<ol class="lb">' + zbList(b.zb) + '</ol>';
      else h = '<ol class="lb">' + gameList(b.game) + '</ol>';
      $('bBody').innerHTML = h;
      $('bAt').textContent = 'آخر تحديث ' + new Date(b.at || Date.now()).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + ' · بيتحدّث كل 30 ثانية' + (API.demo ? ' · وضع تجربة' : '');
    }).catch(function (e) { $('bBody').innerHTML = '<div class="empty">' + esc(err(e)) + '</div>'; });
  }
  $('bTabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; boardTab = b.dataset.t;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); renderBoard();
  });

  // ---------------- engagement (admin) — Omar, 17 Dec 2026 ----------------
  // How associates engage with the festival and the app. Read-only; refreshes every minute.
  function pc(a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; }
  function engDur(s) { if (s == null) return '–'; s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function kpi(label, value, note, cls) { return '<div class="ek' + (cls ? ' ' + cls : '') + '"><small>' + esc(label) + '</small><b>' + value + '</b>' + (note ? '<i>' + esc(note) + '</i>' : '') + '</div>'; }
  function meter(v, max, color) { return '<span class="em"><i style="width:' + (max ? Math.min(100, v / max * 100) : 0) + '%' + (color ? ';background:' + color : '') + '"></i></span>'; }
  function engOver(e) {
    var s = e.summary, h = '';
    h += '<div class="egrid">' +
      kpi('اتفاعلوا', s.reach, 'سجّلوا أو جاوبوا QR') +
      kpi('سجّلوا في الأبلكيشن', s.registered, s.withTeam + ' بفريق · ' + s.noTeam + ' من غير فريق', s.noTeam ? 'warn' : '') +
      kpi('لعبوا', s.players, pc(s.players, s.registered) + ' من اللي سجّلوا') +
      kpi('لعبوا اللعبتين', s.both, pc(s.both, s.players) + ' من اللي لعبوا') +
      kpi('جاوبوا QR', s.qrPeople, s.qrOnly + ' منهم مش مسجّلين', s.qrOnly ? 'warn' : '') +
      kpi('أعضاء الفرق في الفورم', s.formMembers, pc(s.withTeam, s.formMembers) + ' منهم في الأبلكيشن') + '</div>';
    // funnel
    var f = [['سجّلوا', s.registered], ['لعبوا لعبة', s.players], ['لعبوا الاتنين', s.both]];
    h += '<div class="card"><h3 class="eh">من التسجيل للعب</h3>' + f.map(function (x) { return '<div class="erow"><span>' + x[0] + '</span>' + meter(x[1], s.registered) + '<b>' + x[1] + '</b></div>'; }).join('') +
      (s.notPlayed ? '<div class="sub">' + s.notPlayed + ' سجّلوا وما لعبوش' + (s.stuckOnly ? ' (' + s.stuckOnly + ' منهم بدأوا وما خلّصوش)' : '') + '.</div>' : '') + '</div>';
    // timeline
    var hrs = e.hours.slice(-36), mx = Math.max.apply(null, [1].concat(hrs.map(function (x) { return x.reg + x.huw + x.zb; })));
    h += '<div class="card"><h3 class="eh">بالساعة</h3><div class="keyrow"><span style="--c:#ffd24a">تسجيل</span><span style="--c:#7fe3f0">جحيم تحت الماء</span><span style="--c:#9fe8b3">زينب</span></div><div class="ehrs">' +
      hrs.map(function (x) { var t = x.reg + x.huw + x.zb; return '<div class="eh1" title="' + esc(x.h) + ': ' + x.reg + ' تسجيل · ' + x.huw + ' جحيم · ' + x.zb + ' زينب"><div class="ebar" style="height:' + Math.round(t / mx * 100) + '%"><i style="flex:' + x.zb + ';background:#9fe8b3"></i><i style="flex:' + x.huw + ';background:#7fe3f0"></i><i style="flex:' + x.reg + ';background:#ffd24a"></i></div><small>' + x.h.slice(11, 13) + '</small></div>'; }).join('') +
      '</div><div class="sub">آخر ' + hrs.length + ' ساعة فيها حركة · ' + (hrs.length ? esc(hrs[0].h.slice(5, 10)) + ' ← ' + esc(hrs[hrs.length - 1].h.slice(5, 10)) : '') + '</div></div>';
    // needs attention
    var al = [];
    if (s.noTeam) al.push(['hi', s.noTeam + ' مسجّلين من غير فريق، نقطهم مش بتروح لأي فريق. غيّر team_no في تاب Associates أو اطلب منهم يسجّلوا تاني بنفس الرقم.']);
    var zero = e.teams.filter(function (t) { return !t.players; });
    if (zero.length) al.push(['hi', zero.length + ' فرق مفيش منهم ولا لاعب: ' + zero.map(function (t) { return t.no; }).join('، ') + '.']);
    if (s.qrOnly) al.push(['mid', s.qrOnly + ' جاوبوا QR ومش مسجّلين في الأبلكيشن، نقطهم مش بتتحسب لفريق.']);
    var tl = function (t) { return '<bdi dir="ltr">…' + esc(t) + '</bdi>'; };
    e.flags.dupNames.forEach(function (d) { al.push(['mid', '<b>' + esc(d.name.trim()) + '</b> بـ ' + d.entries.length + ' أرقام مختلفة، فالنقط ممكن تكون متقسمة: ' + d.entries.map(function (x) { return tl(x.tail) + ' (' + (x.app ? 'أبلكيشن' : 'كوادر') + (x.qr != null ? ' · ' + x.qr + ' نقطة كوادر' : '') + ')'; }).join('، ') + '.', 1]); });
    if (e.flags.testNames.length) al.push(['lo', e.flags.testNames.length + ' تسجيلات شكلها تجربة: ' + e.flags.testNames.map(function (x) { return '«' + esc(x.name) + '» ' + tl(x.tail); }).join('، ') + '.', 1]);
    if (e.games.huw.players && e.games.huw.full / e.games.huw.players > 0.6) al.push(['lo', '«جحيم تحت الماء» سهلة: ' + pc(e.games.huw.full, e.games.huw.players) + ' خدوا النقط كاملة، فمش بتفرّق بين الناس.']);
    if (e.games.zb.players && !e.games.zb.full) al.push(['lo', 'محدش خد الـ' + e.games.zb.max + ' في «زينب»: أسرع وقت أبطأ من حد بونص السرعة.']);
    if (al.length) h += '<div class="card"><h3 class="eh">محتاج انتباه</h3><ul class="eal">' + al.map(function (x) { return '<li class="' + x[0] + '">' + (x[2] ? x[1] : esc(x[1])) + '</li>'; }).join('') + '</ul></div>';
    return h;
  }
  function engTeams(e) {
    var mx = Math.max.apply(null, [1].concat(e.teams.map(function (t) { return t.pts; })));
    return '<div class="card" style="padding:8px 10px"><div class="keyrow"><span style="--c:#ffd24a">سجّلوا من أعضاء الفورم</span><span style="--c:#7fe3f0">لعبوا</span></div><ol class="lb">' + e.teams.map(function (t, i) {
      return '<li><span class="n">' + t.no + '</span><span class="who"><b>' + esc(t.studio) + '</b><div class="ets"><span class="et">سجّلوا ' + t.registered + ' من ' + t.members + '</span><span class="et">لعبوا ' + t.players + '</span><span class="et">الاتنين ' + t.both + '</span><span class="et">كوادر ' + t.qrPeople + '</span><span class="et">' + t.pts + ' نقطة</span></div>' +
        '<div class="bars"><i style="width:' + Math.round((t.coverage || 0) * 100) + '%;background:#ffd24a"></i></div><div class="bars"><i style="width:' + Math.round((t.playRate || 0) * 100) + '%;background:#7fe3f0"></i></div></span><span class="sc">' + pc(t.players, t.members) + '</span></li>';
    }).join('') + '</ol><div class="sub">مترتبين بنسبة أعضاء الفريق اللي لعبوا (من عدد الأعضاء في فورم التسجيل).</div></div>';
  }
  function engGames(e) {
    var G = e.games;
    var card = function (title, g, extra) {
      return '<div class="card"><h3 class="eh">' + title + (g.open ? '' : ' <span class="pill">مقفولة</span>') + '</h3><div class="egrid">' +
        kpi('لعيبة', g.players) + kpi('متوسط النقط', (g.avgPts == null ? '–' : g.avgPts) + ' / ' + g.max) + kpi('خدوا ' + g.max + ' كاملة', g.full, pc(g.full, g.players)) +
        kpi('من أول محاولة', g.firstTry, pc(g.firstTry, g.players)) + kpi('متوسط الوقت', engDur(g.avgSec), 'الوسيط ' + engDur(g.medSec)) + kpi('المحاولات', g.medAtt == null ? '–' : g.medAtt, 'الوسيط · المتوسط ' + (g.avgAtt == null ? '–' : g.avgAtt)) +
        (extra || '') + '</div>' + (g.maxAtt ? '<div class="sub">أكتر محاولات: ' + esc(g.maxAtt.name) + ' (' + g.maxAtt.att + ')' + (g.stuck ? ' · ' + g.stuck + ' بدأوا وما خلّصوش' : '') + '</div>' : '') + '</div>';
    };
    var qr = '<div class="card"><h3 class="eh">كوادر الـQR · أعلى 10</h3><ol class="lb">' + e.qrTop.map(function (p, i) {
      return '<li><span class="n">' + (i + 1) + '</span><span class="who"><b>' + esc(p.name) + '</b><small><bdi dir="ltr">…' + p.tail + '</bdi>' + (p.app ? (p.team ? ' · فريق ' + p.team : ' · من غير فريق') : ' · مش مسجّل في الأبلكيشن') + '</small></span><span class="sc">' + p.qr + '</span></li>';
    }).join('') + '</ol></div>';
    return card('جحيم تحت الماء', G.huw) + card('ازاي تخنق زينب؟', G.zb, kpi('من غير ولا غلطة', G.zb.clean, pc(G.zb.clean, G.zb.players))) + qr;
  }
  function engPeople(e) {
    var q = engQ.trim().toLowerCase();
    var list = e.people.filter(function (p) { return !q || (p.name + ' ' + p.tail + ' ' + p.studio + ' ' + (p.team || '')).toLowerCase().indexOf(q) >= 0; });
    var tag = function (ok, txt) { return '<span class="et ' + (ok ? 'ok' : 'no') + '">' + txt + '</span>'; };
    return '<div class="card" style="padding:8px 10px"><input id="eQ" placeholder="دوّر باسم، آخر 3 أرقام، أو فريق" value="' + esc(engQ) + '" style="font-size:15px;padding:9px 12px">' +
      '<div class="sub" style="margin:6px 2px">' + list.length + ' من ' + e.people.length + ' · مترتبين بالنقط</div><ol class="lb">' + list.slice(0, 200).map(function (p) {
        var bits = [];
        bits.push(p.app ? (p.team ? 'فريق ' + p.team : '<span style="color:var(--bad)">من غير فريق</span>') : '<span style="color:var(--bad)">QR بس</span>');
        if (p.reg) bits.push('سجّل ' + esc(p.reg.slice(5).replace('-', '/')));
        var tags = tag(!!p.huw, '💧 ' + (p.huw ? p.huw.pts + (p.huw.att ? ' · ' + p.huw.att + ' مح' : '') : (p.huwTries ? 'بدأ' : '—'))) +
          tag(!!p.zb, '🗑️ ' + (p.zb ? p.zb.pts + ' · ' + p.zb.mistakes + ' غلط' : (p.zbTries ? 'بدأ' : '—'))) +
          tag(p.qr != null, '🖼️ ' + (p.qr != null ? p.qr : '—'));
        return '<li><span class="who"><b>' + esc(p.name) + ' <small><bdi dir="ltr">…' + p.tail + '</bdi></small></b><small>' + bits.join(' · ') + '</small><div class="ets">' + tags + '</div></span><span class="sc">' + p.total + '</span></li>';
      }).join('') + '</ol></div>';
  }
  function engDay(e) {
    var d = e.eventDay, h = '<div class="card"><h3 class="eh">المحطات</h3>' + d.stations.map(function (s) {
      return '<div class="erow"><span>' + esc(s.name) + '</span>' + meter(s.teams, s.of) + '<b>' + s.teams + '/' + s.of + '</b></div>';
    }).join('') + '<div class="sub">عدد الفرق اللي اتسجّلها سكور في كل محطة' + (d.stations.some(function (s) { return s.teams; }) ? '' : ' — لسه محدش سجّل، ده يوم 22 ديسمبر') + '.</div></div>';
    h += '<div class="card"><h3 class="eh">OCT Got Talent</h3><div class="egrid">' + kpi('فقرات خلصت', d.gt.ended + ' / ' + d.gt.acts.length) + kpi('تقييمات الحكام', d.gt.judgeScores) + kpi('أصوات الجمهور', d.gt.votes, d.gt.voters + ' موبايل') + '</div>' +
      (d.gt.votes ? '<ol class="lb">' + d.gt.acts.filter(function (a) { return a.votes || a.judges; }).map(function (a) { return '<li><span class="n">' + a.team + '</span><span class="who"><b>' + esc(a.studio) + '</b><small>' + a.judges + ' حكام · ' + a.votes + ' صوت</small></span></li>'; }).join('') + '</ol>' : '') + '</div>';
    h += '<div class="card"><h3 class="eh">لجنة البوسترات والبونص</h3><div class="egrid">' + kpi('تقييمات البوسترات', d.posters.scores, d.posters.teams + ' فريق') + kpi('بونص / خصم', d.bonus) + kpi('Got Talent يدوي', d.gtManual) + '</div></div>';
    return h;
  }
  function drawEng() {
    var e = ENG; if (!e) return;
    var h = engTab === 'teams' ? engTeams(e) : engTab === 'games' ? engGames(e) : engTab === 'people' ? engPeople(e) : engTab === 'day' ? engDay(e) : engOver(e);
    $('eBody').innerHTML = h;
    var q = $('eQ'); if (q) q.addEventListener('input', function () { engQ = this.value; var pos = this.selectionStart; drawEng(); var n = $('eQ'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} });
    $('eAt').textContent = 'آخر تحديث ' + (e.at || '').slice(11, 16) + ' · بيتحدّث كل دقيقة · الأرقام مش بتظهر غير للأدمن' + (API.demo ? ' · وضع تجربة' : '');
  }
  function renderEng(fetch) {
    if (ENG) drawEng();
    if (!fetch) return;
    API.call('engagement', { staffToken: (staffSession() || {}).token }).then(function (e) { ENG = e; if ($('v-eng').classList.contains('on')) drawEng(); })
      .catch(function (e2) { if (!ENG) $('eBody').innerHTML = '<div class="empty">' + esc(err(e2)) + '</div>'; });
  }
  $('eTabs').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; engTab = b.dataset.t;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); drawEng();
  });

  // ---------------- staff ----------------
  var ROLE = { admin: 'أدمن', station: 'محطة', poster: 'لجنة البوسترات', gt: 'مسؤول OCT Got Talent', judge: 'حكم OCT Got Talent', gthead: 'رئيس لجنة التحكيم' };
  var POSTER_CRIT = [['الرسالة (HSE / الاستدامة)', 40], ['الفكرة والإبداع', 30], ['جودة التصميم', 20], ['روح المهرجان', 10]];
  function renderStaff() {
    try { STAFF = JSON.parse(sessionStorage.getItem('octStaff') || 'null'); } catch (e) { STAFF = null; }
    markAdmin();
    $('staffLogin').style.display = STAFF ? 'none' : ''; $('staffPanel').style.display = STAFF ? '' : 'none';
    if (STAFF) staffPanel();
  }
  $('pinBtn').onclick = function () {
    $('pinErr').textContent = ''; $('pinBtn').disabled = true;
    API.call('staffLogin', { pin: $('pin').value.trim() }).then(function (r) {
      STAFF = { token: r.staffToken, staff: r.staff, existing: r.existing }; sessionStorage.setItem('octStaff', JSON.stringify(STAFF)); $('pin').value = ''; markAdmin(); renderStaff();
    }).catch(function (e) { $('pinErr').textContent = err(e); }).then(function () { $('pinBtn').disabled = false; });
  };
  $('stOut').onclick = function () { clearInterval(judgeTimer); sessionStorage.removeItem('octStaff'); STAFF = null; curTeam = null; markAdmin(); renderStaff(); };
  function kinds() {
    var st = STAFF.staff;
    if (st.role !== 'admin') return [[st.role, st.role === 'station' ? st.scope : st.role]];
    var k = CFG.stations.map(function (s) { return ['station', s.id, 'محطة «' + s.name + '»']; });
    return k.concat([['gt', 'gt', 'OCT Got Talent — تعديل يدوي للنتيجة (أدمن بس)'], ['poster', 'poster', 'لجنة البوسترات'], ['bonus', 'bonus', 'بونص / خصم للفريق']]);
  }
  function curKind() { var v = $('stKind').value || kinds()[0][0] + '|' + kinds()[0][1]; var p = v.split('|'); return { kind: p[0], scope: p[1] }; }
  function staffPanel() {
    config().then(function () {
      var st = STAFF.staff, ks = kinds();
      var stationName = st.role === 'station' ? (CFG.stations.filter(function (s) { return s.id === st.scope; })[0] || {}).name : '';
      $('stName').textContent = st.name; $('stRole').textContent = ROLE[st.role] + (stationName ? ' · «' + stationName + '»' : '');
      var isJudge = st.role === 'judge' || st.role === 'gthead', isCtrl = st.role === 'gthead' || st.role === 'gt' || st.role === 'admin';
      $('nzHostBox').style.display = st.role === 'admin' || (st.role === 'station' && st.scope === 'nazer') ? 'block' : 'none';
      $('stKindBox').style.display = st.role === 'admin' ? '' : 'none'; $('stAdmin').style.display = st.role === 'admin' ? '' : 'none';
      var noForm = isJudge || st.role === 'gt';   // Got Talent results come from the judges; manual /100 is admin-only
      $('stTeamBox').style.display = noForm ? 'none' : ''; if (noForm) $('stForm').style.display = 'none';
      $('gtJudge').style.display = isJudge ? '' : 'none'; $('gtCtrl').style.display = isCtrl ? '' : 'none';
      clearInterval(judgeTimer);
      if (isJudge || isCtrl) { gtRefreshStaff(); judgeTimer = setInterval(gtRefreshStaff, 5000); }
      if (noForm) return;
      if (st.role === 'admin' && !$('stKind').options.length) $('stKind').innerHTML = ks.map(function (k) { return '<option value="' + k[0] + '|' + k[1] + '">' + esc(k[2]) + '</option>'; }).join('');
      drawTeams();
    }).catch(function (e) { toast(err(e)); });
  }
  $('stKind').onchange = function () { curTeam = null; $('stForm').style.display = 'none'; drawTeams(); };
  function existingFor(team) {
    var k = curKind(), src = k.kind === 'station' ? 'station:' + k.scope : k.kind;
    return (STAFF.existing || []).filter(function (r) { return r.source === src && r.team === team && (k.kind !== 'poster' || r.by === STAFF.staff.name); })[0];
  }
  function drawTeams() {
    $('stTeams').innerHTML = CFG.teams.map(function (t) {
      var ex = curKind().kind !== 'bonus' && existingFor(t.no);
      return '<button data-team="' + t.no + '" class="' + (ex ? 'done ' : '') + (curTeam === t.no ? 'on' : '') + '"><b>' + t.no + '</b>' + esc(t.studio) + (ex ? '<br>✓ ' + ex.points : '') + '</button>';
    }).join('');
  }
  $('stTeams').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; curTeam = +b.dataset.team; drawTeams(); openForm();
  });
  function openForm() {
    var k = curKind(), t = CFG.teams.filter(function (x) { return x.no === curTeam; })[0], ex = k.kind !== 'bonus' && existingFor(curTeam);
    $('stForm').style.display = ''; $('stErr').textContent = ''; $('stNote').value = ex ? String(ex.note || '').replace(/^[\d.]+ \/ [\d.]+ \([^)]*\)( · صفر: خطأ قاتل)?( · )?/, '') : ''; SHEET = null;
    $('stTeamTitle').textContent = 'فريق ' + t.no + ' · ' + t.studio;
    $('stPrev').textContent = ex ? 'متسجّل: ' + ex.points : 'جديد';
    var max = k.kind === 'station' ? (CFG.stations.filter(function (s) { return s.id === k.scope; })[0] || { max: 100 }).max : 100;
    var stn = k.kind === 'station' ? CFG.stations.filter(function (s) { return s.id === k.scope; })[0] : null;
    if (stn && stn.criteria && stn.criteria.length) { sheetForm(stn, ex); }
    else if (k.kind === 'poster') {
      $('stInputs').innerHTML = '<div class="hint">كل بند من 1 لـ 10. الإجمالي من 100 بالأوزان.</div>' + POSTER_CRIT.map(function (c, i) {
        return '<div class="crit"><span>' + c[0] + ' <small style="color:#9fb3d1">' + c[1] + '%</small></span><input type="range" min="1" max="10" value="5" data-c="' + i + '"><output>5</output></div>';
      }).join('') + '<div style="text-align:center;margin-top:8px">الإجمالي: <b id="posterTotal" style="font-family:Oswald;font-size:26px;color:var(--gold)">50</b> / 100</div>';
      $('stInputs').querySelectorAll('input').forEach(function (r) { r.oninput = function () { r.nextElementSibling.value = r.value; posterTotal(); }; });
      posterTotal();
    } else {
      var lo = k.kind === 'bonus' ? -50 : 0, hi = k.kind === 'bonus' ? 50 : max, val = ex ? ex.points : (k.kind === 'bonus' ? 0 : '');
      $('stInputs').innerHTML = '<label>' + (k.kind === 'bonus' ? 'بونص (+) أو خصم (−)' : 'السكور من ' + max) + '</label><div class="stepper"><button type="button" data-d="-5">−</button><input id="stPts" type="number" inputmode="numeric" min="' + lo + '" max="' + hi + '" value="' + val + '"><button type="button" data-d="5">+</button></div>' +
        '<input type="range" id="stRange" min="' + lo + '" max="' + hi + '" value="' + (val === '' ? 0 : val) + '">';
      var inp = $('stPts'), rng = $('stRange');
      rng.oninput = function () { inp.value = rng.value; }; inp.oninput = function () { rng.value = inp.value; };
      $('stInputs').querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { var v = Math.max(lo, Math.min(hi, (+inp.value || 0) + +b.dataset.d)); inp.value = v; rng.value = v; }; });
    }
    $('stForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ---- station scoring sheet (criteria) ----
  var SHEET = null;
  function sheetForm(stn, ex) {
    var crit = stn.criteria, judges = [];
    crit.forEach(function (c) { if (c.judge && c.judge !== 'All' && c.judge !== AI_JUDGE && judges.indexOf(c.judge) < 0) judges.push(c.judge); });
    SHEET = { crit: crit, marks: Object.assign({}, (ex && ex.marks) || {}), touched: {}, judge: '' };
    var chips = judges.length ? '<div class="jchips">' + [''].concat(judges).map(function (j) { return '<button type="button" data-j="' + j + '"' + (j === '' ? ' class="on"' : '') + '>' + (j ? 'الحكم ' + j : 'كل البنود') + '</button>'; }).join('') + '</div>' : '';
    var html = '<div class="hint">علّم على كل بند. المجموع من 100 بيتحسب لوحده.' + (judges.length ? ' لو أكتر من حكم: كل واحد يختار جزءه ويحفظ، والأبلكيشن بيجمّعهم.' : '') + '</div>' + chips + '<div id="shBody">';
    var g = null;
    crit.forEach(function (c) {
      if (c.group !== g) { if (g !== null) html += '</div>'; g = c.group; html += '<div class="sgrp"><h4>' + esc(g) + '</h4>'; }
      html += '<div class="sitem t-' + c.type + (c.critical ? ' crit' : '') + '" data-id="' + esc(c.id) + '" data-judge="' + esc(c.judge || '') + '">' +
        '<div class="stxt"><b>' + esc(c.text) + '</b>' + (c.how ? '<small>' + esc(c.how) + '</small>' : '') + '<small class="spts">' + ptsLabel(c) + '</small></div>' + ctrl(c) + '</div>';
    });
    html += (g !== null ? '</div>' : '') + '</div><div class="stotal" id="shTotal"></div>';
    if (window.STATION_FORMS && STATION_FORMS[stn.id]) html = '<details class="card sfview" id="sfView"><summary>📄 ورقة الفريق على الأبلكيشن (' + esc(STATION_FORMS[stn.id].title) + ')</summary><div id="sfViewBody" class="sub">…</div></details>' + html;
    $('stInputs').innerHTML = html;
    if ($('sfView')) loadTeamForm(stn.id, curTeam);
    $('stInputs').querySelectorAll('.sitem').forEach(function (el) { paintItem(el); });
    $('stInputs').onclick = function (e) {
      if (!SHEET) return;
      var j = e.target.closest('[data-j]');
      if (j) {
        SHEET.judge = j.dataset.j; $('stInputs').querySelectorAll('[data-j]').forEach(function (x) { x.classList.toggle('on', x === j); });
        $('stInputs').querySelectorAll('.sitem').forEach(function (el) { var jd = el.dataset.judge; el.style.display = !SHEET.judge || !jd || jd === 'All' || jd === SHEET.judge ? '' : 'none'; });
        $('stInputs').querySelectorAll('.sgrp').forEach(function (gr) { gr.style.display = [].some.call(gr.querySelectorAll('.sitem'), function (x) { return x.style.display !== 'none'; }) ? '' : 'none'; });
        return;
      }
      var b = e.target.closest('[data-act]'); if (!b) return;
      var el = b.closest('.sitem'), c = critById(el.dataset.id), v = SHEET.marks[c.id];
      if (b.dataset.act === 'tog') v = +v ? 0 : 1;
      else { v = (+v || 0) + (+b.dataset.act); v = Math.max(0, Math.min(c.max_count || 1, v)); }
      SHEET.marks[c.id] = v; SHEET.touched[c.id] = 1; paintItem(el);
    };
    $('stInputs').oninput = function (e) {
      if (!SHEET) return;
      var inp = e.target.closest('.snum'); if (!inp) return;
      var el = inp.closest('.sitem'), c = critById(el.dataset.id);
      SHEET.marks[c.id] = inp.value === '' ? '' : STRULES.clean(c, inp.value); SHEET.touched[c.id] = 1; el.classList.toggle('set', inp.value !== ''); paintTotal();
    };
    paintTotal();
  }
  var AI_JUDGE = 'ميكي';   // criteria Mickey scores from the team's app form; the station scorer can't change them
  function loadTeamForm(stId, team) {
    API.call('formView', { staffToken: STAFF.token, station: stId, team: team }).then(function (r) {
      var b = $('sfViewBody'); if (!b || curTeam !== team) return;
      if (!r.form) { b.innerHTML = 'الفريق لسه ماكتبش حاجة على الأبلكيشن.'; return; }
      var d = {}; try { d = JSON.parse(r.form.data || '{}'); } catch (e) {}
      b.innerHTML = '<div class="hint">أول حفظ: <b>' + esc(String(r.form.first_at).slice(11, 16)) + '</b> · آخر حفظ: <b>' + esc(String(r.form.updated_at).slice(11, 16)) + '</b> · ' + esc(r.form.by || '') + '</div>' + sfReadOnly(STATION_FORMS[stId], d);
    }).catch(function (e) { var b = $('sfViewBody'); if (b) b.textContent = err(e); });
  }
  function critById(id) { return SHEET.crit.filter(function (c) { return c.id === id; })[0]; }
  function ptsLabel(c) {
    if (c.type === 'check') return '+' + c.points;
    if (c.type === 'bonus') return 'بونص +' + c.points;
    if (c.type === 'count') return '+' + c.points + ' لكل واحد · لحد ' + c.max_count;
    if (c.type === 'scale') return 'من ' + c.max_count + ' ⇐ ' + c.points + ' نقطة';
    if (c.type === 'penalty') return c.points + ' لكل مرة · لحد ' + c.max_count;
    if (c.type === 'fail') return 'خطأ قاتل ⇐ المحطة كلها صفر';
    return '';
  }
  function ctrl(c) {
    if (c.judge === AI_JUDGE) return '<span class="sai">ميكي بيقيّمها<br>من ورقة الأبلكيشن</span>';
    if (c.type === 'check' || c.type === 'fail' || c.type === 'bonus') return '<button type="button" class="stog" data-act="tog"></button>';
    if (c.type === 'scale') return '<input class="snum" type="number" inputmode="decimal" min="0" max="' + c.max_count + '">';
    return '<div class="sstep"><button type="button" data-act="-1">−</button><span class="sval"></span><button type="button" data-act="1">+</button></div>';
  }
  function paintItem(el) {
    var c = critById(el.dataset.id), v = SHEET.marks[c.id], has = v !== undefined && v !== '' && v !== null;
    el.classList.toggle('set', has); el.classList.toggle('yes', !!(+v));
    var t = el.querySelector('.stog'); if (t) t.textContent = +v ? (c.type === 'fail' ? '✗ حصل' : '✓') : (has ? 'لأ' : '—');
    var s = el.querySelector('.sval'); if (s) s.textContent = has ? v : '0';
    var n = el.querySelector('.snum'); if (n && document.activeElement !== n) n.value = has ? v : '';
    paintTotal();
  }
  function paintTotal() {
    var r = STRULES.score(SHEET.crit, SHEET.marks), t = $('shTotal'); if (!t) return r;
    t.innerHTML = (r.failed ? '<div class="sfail">خطأ قاتل ⇐ المحطة صفر</div>' : '') + 'المجموع: <b>' + r.pct + '</b> / 100<small>' + r.raw + ' من ' + r.max + ' نقطة · ' + r.done + ' / ' + r.total + ' بند متعلّم</small>';
    return r;
  }
  function posterTotal() {
    var tot = 0; $('stInputs').querySelectorAll('input[type=range]').forEach(function (r) { tot += (+r.value) * POSTER_CRIT[+r.dataset.c][1] / 10; });
    $('posterTotal').textContent = Math.round(tot); return Math.round(tot);
  }
  $('stSave').onclick = function () {
    var k = curKind(), pts, note = $('stNote').value.trim(), extra = {};
    if (k.kind === 'poster') { pts = posterTotal(); note = POSTER_CRIT.map(function (c, i) { return c[0].split(' ')[0] + ' ' + $('stInputs').querySelector('[data-c="' + i + '"]').value; }).join(' · ') + (note ? ' · ' + note : ''); }
    else if (SHEET && $('shTotal')) {
      var send = {}; Object.keys(SHEET.touched).forEach(function (id) { send[id] = SHEET.marks[id] === undefined ? null : SHEET.marks[id]; });
      // checks this scorer can see but left untouched count as «no» (so the total is honest), unless another judge already marked them
      SHEET.crit.forEach(function (c) { var jd = c.judge; if (jd === AI_JUDGE) return; if (SHEET.judge && jd && jd !== 'All' && jd !== SHEET.judge) return; if (!(c.id in send) && !(c.id in SHEET.marks)) send[c.id] = 0; });
      extra = { marks: send }; pts = STRULES.score(SHEET.crit, Object.assign({}, SHEET.marks, send)).pct;
    }
    else { pts = $('stPts').value; if (pts === '') { $('stErr').textContent = 'اكتب السكور.'; return; } pts = +pts; }
    $('stSave').disabled = true; $('stErr').textContent = '';
    API.call('score', Object.assign({ staffToken: STAFF.token, kind: k.kind, scope: k.scope, team: curTeam, points: pts, note: note }, extra)).then(function (r) {
      STAFF.existing = r.existing; sessionStorage.setItem('octStaff', JSON.stringify(STAFF));
      toast('✓ اتسجّل ' + r.points + ' لفريق ' + curTeam); curTeam = null; $('stForm').style.display = 'none'; drawTeams();
    }).catch(function (e) {
      $('stErr').textContent = err(e);
      if ((e.code || e.message) === 'staff_login_expired') { sessionStorage.removeItem('octStaff'); setTimeout(renderStaff, 1200); }
    }).then(function () { $('stSave').disabled = false; });
  };
  $('stAdmin').addEventListener('click', function (e) {
    var b = e.target.closest('[data-admin]'); if (!b) return;
    $('adminOut').textContent = '…';
    API.call(b.dataset.admin, { staffToken: STAFF.token }).then(function (r) {
      $('adminOut').textContent = '✓ تم' + (r.imported != null ? ': ' + r.imported + ' شخص من الكوادر' : '') + (r.teams != null ? ': ' + r.teams + ' فريق' : '') + (b.dataset.admin === 'aiImport' ? ': ' + r.imported + ' تقييم' : '');
      if (b.dataset.admin === 'syncTeams') CFG = null;
    }).catch(function (e2) { $('adminOut').textContent = err(e2); });
  });


  // ---------------- OCT Got Talent: audience vote ----------------
  function device() {
    var d; try { d = localStorage.getItem('octDev'); } catch (e) {}
    if (!d) { d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('octDev', d); } catch (e) {} }
    return d;
  }
  // keyed by the act's start time too, so a film shown again in a new round can be rated again
  function votedKey(v) { return 'octVoted_' + v.team + '_' + (v.startedAt || 0); }
  function hasVoted(v) { try { return !!localStorage.getItem(votedKey(v)); } catch (e) { return false; } }
  function mmss(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function nums(el, k, store) {
    el.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return '<button type="button" data-n="' + n + '"' + (store[k] === n ? ' class="on"' : '') + '>' + n + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; store[k] = +b.dataset.n; el.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); el.dispatchEvent(new Event('pick', { bubbles: true })); };
  }
  function renderVote() {
    var skew = 0, tick = null;
    function paint(g) {
      skew = g.now - Date.now(); GT = g;
      var v = g.vote, st = g.onStage;
      if (v && !hasVoted(v)) {
        if (VOTE.team !== v.team || VOTE.startedAt !== v.startedAt) { VOTE = { team: v.team, startedAt: v.startedAt }; nums(document.querySelector('#vBox [data-k=message]'), 'message', VOTE); nums(document.querySelector('#vBox [data-k=creativity]'), 'creativity', VOTE); $('vErr').textContent = ''; }
        $('vStage').innerHTML = '<h2>' + esc(v.film || v.studio) + '</h2><div class="film2">فريق ' + v.team + ' · ' + esc(v.studio) + '</div><div class="clock" id="vClock"></div><div class="sub">التصويت بيقفل بعد</div>';
        $('vBox').style.display = ''; checkSend();
        clearInterval(tick); tick = setInterval(function () { var left = v.voteClosesAt - (Date.now() + skew); var c = $('vClock'); if (c) c.textContent = mmss(left); if (left <= 0) { clearInterval(tick); load(); } }, 250);
      } else {
        clearInterval(tick); $('vBox').style.display = 'none';
        var msg = v && hasVoted(v) ? '✓ صوتك وصل لفريق ' + v.team + '. استنى الفقرة الجاية!' : 'التصويت بيفتح أول ما الفقرة تخلص.';
        $('vStage').innerHTML = (st ? '<div class="sub">على المسرح دلوقتي</div><h2>' + esc(st.film || st.studio) + '</h2><div class="film2">فريق ' + st.team + ' · ' + esc(st.studio) + '</div>' : g.next ? '<div class="sub">الفقرة الجاية</div><h2>' + esc(g.next.film || g.next.studio) + '</h2><div class="film2">فريق ' + g.next.team + ' · ' + esc(g.next.studio) + '</div>' : '<h2>OCT Got Talent</h2>') + '<p class="sub" style="margin-top:8px">' + msg + '</p>';
      }
    }
    function load() { API.call('gtState').then(paint).catch(function (e) { $('vStage').innerHTML = '<h2>OCT Got Talent</h2><p class="sub">' + esc(err(e)) + '</p>'; }); }
    load(); voteTimer = setInterval(function () { if ($('vBox').style.display === 'none') load(); }, 12000);
  }
  function checkSend() { $('vSend').disabled = !(VOTE.message && VOTE.creativity); }
  document.getElementById('vBox').addEventListener('pick', checkSend);
  $('vSend').onclick = function () {
    var t = VOTE.team, vk = votedKey(VOTE); $('vSend').disabled = true; $('vErr').textContent = '';
    var p = { team: t, message: VOTE.message, creativity: VOTE.creativity, device: device() };
    if (ME) { p.mobile = ME.mobile; p.token = ME.token; }
    API.call('gtVote', p).then(function () { try { localStorage.setItem(vk, '1'); } catch (e) {} toast('✓ صوتك وصل! شكراً 🎬'); VOTE = {}; renderVoteRefresh(); })
      .catch(function (e) { var c = e.code || e.message; if (c === 'already_voted' || c === 'own_team') { try { localStorage.setItem(vk, '1'); } catch (x) {} } $('vErr').textContent = err(e); $('vSend').disabled = false; if (c === 'vote_closed' || c === 'already_voted' || c === 'own_team') setTimeout(renderVoteRefresh, 1500); });
  };
  function renderVoteRefresh() { clearInterval(voteTimer); renderVote(); }

  // ---------------- OCT Got Talent: judges + head of panel ----------------
  var CRIT = [['message', 'الرسالة', 40, 'رسالة السلامة / الاستدامة واضحة وصحيحة حسب معايير Mars؟', '1–3 مش واضحة · 4–6 عامة · 7–8 واضحة وصحيحة · 9–10 مؤثرة'],
    ['creativity', 'الإبداع', 30, 'الفكرة جديدة؟ فيها مفاجأة أو كوميديا أو لمسة سينما؟', '1–3 مكررة · 4–6 فيها لمسة · 7–8 حلوة ومتنفذة · 9–10 مختلفة تمامًا'],
    ['participation', 'مشاركة الفريق', 20, 'كام واحد من الفريق شارك فعلًا؟', '1–3 أقل من 5 · 4–6 من 5 لـ 9 · 7–8 من 10 لـ 13 · 9–10 الفريق كله'],
    ['stage', 'الأداء على المسرح', 10, 'الصوت والتوقيت والحركة والأزياء والتفاعل', '1–3 متلخبط · 4–6 مقبول · 7–8 مضبوط · 9–10 احترافي']];
  var OUTBOX = 'octJudgeOutbox';
  function outbox() { try { return JSON.parse(localStorage.getItem(OUTBOX) || '[]'); } catch (e) { return []; } }
  function setOutbox(a) { try { localStorage.setItem(OUTBOX, JSON.stringify(a)); } catch (e) {} }
  function flushOutbox() {
    var q = outbox(); if (!q.length || !STAFF) return Promise.resolve();
    var item = q[0];
    return API.call('gtScore', Object.assign({ staffToken: STAFF.token }, item)).then(function (r) { setOutbox(outbox().slice(1)); JUDGE.mine = r.mine; return flushOutbox(); })
      .catch(function (e) { var c = e.code || e.message; if (!/fetch|network|http_/i.test(String(c))) { setOutbox(outbox().slice(1)); toast(err(e)); } });
  }
  function gtRefreshStaff() {
    var st = STAFF && STAFF.staff; if (!st) return;
    var isJudge = st.role === 'judge' || st.role === 'gthead', isCtrl = st.role === 'gthead' || st.role === 'gt' || st.role === 'admin';
    flushOutbox().then(function () {
      var jobs = [API.call('gtState')];
      if (isJudge) jobs.push(API.call('gtMine', { staffToken: STAFF.token })); else jobs.push(null);
      if (isCtrl) jobs.push(API.call('gtPanel', { staffToken: STAFF.token })); else jobs.push(null);
      return Promise.all(jobs);
    }).then(function (r) {
      GT = r[0]; if (r[1]) JUDGE.mine = r[1].mine;
      if (isJudge) drawJudge();
      if (isCtrl && r[2]) drawCtrl(r[2]);
      var q = outbox().length; $('jOutbox').textContent = q ? '⏳ ' + q + ' تقييم مستني النت، هيتبعت لوحده.' : '';
    }).catch(function (e) { var c = e.code || e.message; if (c === 'staff_login_expired') { sessionStorage.removeItem('octStaff'); renderStaff(); } else $('jOutbox').textContent = '⚠ ' + err(e); });
  }
  function judgeTarget() {
    if (!GT) return null;
    var open = GT.acts.filter(function (a) { return a.status === 'live' || a.status === 'ended'; });
    if (JUDGE.pick) { var p = open.filter(function (a) { return a.team === JUDGE.pick; })[0]; if (p) return p; }
    return GT.onStage && (GT.onStage.status === 'live' || GT.onStage.status === 'ended') ? GT.onStage : null;
  }
  function drawJudge() {
    var a = judgeTarget(), mine = JUDGE.mine || [];
    if (!a) { $('jStage').innerHTML = '<h2>استنى الفقرة الجاية</h2>' + (GT && GT.next ? '<div class="film2">الجاية: فريق ' + GT.next.team + ' · ' + esc(GT.next.studio) + '</div>' : ''); $('jForm').style.display = 'none'; JUDGE.team = null; }
    else {
      $('jStage').innerHTML = '<h2>' + esc(a.film || a.studio) + '</h2><div class="film2">فريق ' + a.team + ' · ' + esc(a.studio) + ' <span class="chip ' + a.status + '">' + (a.status === 'live' ? 'على المسرح' : 'خلصت') + '</span></div>';
      if (JUDGE.team !== a.team) {
        JUDGE.team = a.team; var ex = mine.filter(function (m) { return m.team === a.team; })[0] || {};
        JUDGE.v = { message: ex.message, creativity: ex.creativity, participation: ex.participation, stage: ex.stage };
        $('jCrit').innerHTML = CRIT.map(function (c) { return '<div class="crow"><b>' + c[1] + ' <span class="pill">' + c[2] + '%</span></b><small>' + c[3] + '</small><small>' + c[4] + '</small><div class="nums" data-k="' + c[0] + '"></div></div>'; }).join('');
        CRIT.forEach(function (c) { nums($('jCrit').querySelector('[data-k=' + c[0] + ']'), c[0], JUDGE.v); });
        $('jNote').value = ex.note || ''; $('jSafe').checked = !!ex.safety; $('jErr').textContent = ''; jTotal();
        $('jSend').textContent = ex.total ? '✓ عدّل التقييم' : '✓ سلّم التقييم';
      }
      $('jForm').style.display = '';
    }
    $('jMine').innerHTML = mine.length ? mine.map(function (m) { var t = (CFG && CFG.teams.filter(function (x) { return x.no === m.team; })[0]) || {}; var act = GT && GT.acts.filter(function (x) { return x.team === m.team; })[0]; var canEdit = act && (act.status === 'live' || act.status === 'ended');
      return '<li><span class="n">' + m.team + '</span><span class="who"><b>' + esc(t.studio || '') + '</b><small>' + (m.safety ? '⚠ ' : '') + (canEdit ? 'تقدر تعدّل لحد ما الفقرة تتقفل' : 'اتقفلت') + '</small></span><span class="sc">' + m.total + '</span>' + (canEdit ? '<button class="btn o" data-edit="' + m.team + '" style="padding:4px 10px;font-size:12px">عدّل</button>' : '') + '</li>'; }).join('') : '<div class="empty">لسه ماقيّمتش فقرات.</div>';
  }
  $('jMine').addEventListener('click', function (e) { var b = e.target.closest('[data-edit]'); if (!b) return; JUDGE.pick = +b.dataset.edit; JUDGE.team = null; drawJudge(); $('jForm').scrollIntoView({ behavior: 'smooth' }); });
  function jTotal() { var v = JUDGE.v || {}, ok = CRIT.every(function (c) { return v[c[0]]; }); $('jTotal').textContent = ok ? v.message * 4 + v.creativity * 3 + v.participation * 2 + v.stage : '—'; $('jSend').disabled = !ok; }
  $('jCrit').addEventListener('pick', jTotal);
  $('jSend').onclick = function () {
    var item = Object.assign({ team: JUDGE.team, note: $('jNote').value.trim(), safety: $('jSafe').checked }, JUDGE.v);
    $('jSend').disabled = true;
    API.call('gtScore', Object.assign({ staffToken: STAFF.token }, item)).then(function (r) { JUDGE.mine = r.mine; JUDGE.pick = null; toast('✓ اتسجّل ' + r.total + ' لفريق ' + item.team); JUDGE.team = null; drawJudge(); })
      .catch(function (e) { var c = e.code || e.message; if (/fetch|network|http_/i.test(String(c))) { var q = outbox().filter(function (x) { return x.team !== item.team; }); q.push(item); setOutbox(q); toast('⏳ مفيش نت، التقييم محفوظ وهيتبعت لوحده'); gtRefreshStaff(); } else $('jErr').textContent = err(e); })
      .then(function () { $('jSend').disabled = false; });
  };
  var ST_AR = { waiting: 'مستنية', live: 'على المسرح', ended: 'خلصت', closed: 'اتقفلت', absent: 'غايب' };
  function drawCtrl(p) {
    var names = {}; (CFG ? CFG.teams : []).forEach(function (t) { names[t.no] = t.studio; });
    var now = Date.now() + ((p.now || Date.now()) - Date.now());
    var half = 0;
    $('cList').innerHTML = p.acts.map(function (a, i) {
      var h = a.half !== half ? '<li style="justify-content:center;color:var(--gold);font-weight:800">النص ' + (half = a.half) + '</li>' : '';
      var b = [];
      if (a.status === 'waiting') b.push('<button class="go" data-op="start">▶ ابدأ الفقرة</button>', '<button data-op="move" data-dir="up">▲</button>', '<button data-op="move" data-dir="down">▼</button>', '<button data-op="move" data-dir="last">أجّل للآخر</button>', '<button data-op="absent">غياب</button>');
      if (a.status === 'live') b.push('<button class="go" data-op="end">■ انهِ الفقرة (يفتح التصويت)</button>');
      if (a.status === 'ended') { if (a.voteClosesAt && a.voteClosesAt > now) b.push('<button data-op="closeVote">اقفل التصويت بدري</button>'); b.push('<button class="ok" data-op="close">✓ اقفل الفقرة</button>'); }
      if (a.status === 'closed' || a.status === 'absent') b.push('<button data-op="reopen">افتحها تاني</button>');
      if (a.duration > p.overtime) b.push('<button data-op="waive" data-v="' + (a.waived ? '' : '1') + '">' + (a.waived ? 'رجّع خصم الوقت' : 'إلغاء خصم الوقت') + '</button>');
      var info = 'حكام ' + a.judges.length + '/' + p.required + ' · أصوات ' + a.votes + (a.duration ? ' · ' + mmss(a.duration * 1000) + (a.duration > p.overtime && !a.waived ? ' (−5)' : '') : '') + (a.voteClosesAt && a.voteClosesAt > now ? ' · التصويت مفتوح' : '');
      return h + '<li data-team="' + a.team + '"><span class="n">' + a.team + '</span><span class="who"><b>' + esc(names[a.team] || '') + '<span class="chip ' + a.status + '">' + ST_AR[a.status] + '</span></b><small>' + info + (a.safety.length ? '<br>⚠ ' + esc(a.safety.join(' · ')) : '') + (a.note ? '<br>' + esc(a.note) : '') + '</small></span><div class="acts">' + b.join('') + '</div></li>';
    }).join('');
    $('cAnnounce').textContent = p.announced ? '🙈 إخفاء النتايج' : '📣 إعلان النتايج'; $('cAnnounce').dataset.v = p.announced ? '' : '1';
  }
  $('cList').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-op]'); if (!b) return;
    var team = +b.closest('li').dataset.team, op = b.dataset.op, extra = {};
    if (op === 'move') extra.dir = b.dataset.dir;
    if (op === 'waive') extra.value = !!b.dataset.v;
    if (op === 'absent') extra.reason = 'غياب';
    b.disabled = true; $('cOut').textContent = '…';
    var send = function (x) { return API.call('gtControl', Object.assign({ staffToken: STAFF.token, op: op, team: team }, extra, x || {})); };
    send().catch(function (e2) {
      if ((e2.code || e2.message) === 'judges_missing') { $('cOut').innerHTML = 'لسه مش كل الحكام سلّموا. <button class="btn o" id="forceClose" style="padding:4px 10px;font-size:12px">اقفلها بالموجود</button>'; $('forceClose').onclick = function () { send({ reason: 'اتقفلت بأقل من 3 حكام (رئيس اللجنة)' }).then(function () { $('cOut').textContent = '✓'; gtRefreshStaff(); }).catch(function (x) { $('cOut').textContent = err(x); }); }; throw null; }
      throw e2;
    }).then(function () { $('cOut').textContent = '✓ تم'; gtRefreshStaff(); }).catch(function (e3) { if (e3) $('cOut').textContent = err(e3); b.disabled = false; });
  });
  $('cAnnounce').onclick = function () { var v = !!this.dataset.v; API.call('gtControl', { staffToken: STAFF.token, op: 'announce', value: v }).then(function () { toast(v ? '📣 النتايج ظهرت في السكوربورد' : 'النتايج اتخفت'); gtRefreshStaff(); }).catch(function (e) { $('cOut').textContent = err(e); }); };
  $('cRefresh').onclick = gtRefreshStaff;

  // ---------------- start ----------------
  if (API.demo) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:60;background:#e63946;color:#fff;font-size:11px;font-weight:800;padding:2px 10px;border-radius:20px'; d.textContent = 'وضع تجربة · DEMO'; document.body.appendChild(d); }
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
