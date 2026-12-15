// OCT Film Festival app — screens and flow.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var LS = 'octMe_v1', CFG = null, ME = null, PENDING = null, AFTER_REG = null, STAFF = null, boardTab = 'teams', boardTimer = null, curTeam = null;
  var ERR = {
    bad_mobile: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.', bad_name: 'اكتب اسمك.', bad_team: 'اختار فريقك من القايمة.',
    not_registered: 'محتاج تسجّل الأول.', game_closed: 'اللعبة مقفولة دلوقتي.', run_expired: 'المحاولة دي خلص وقتها، ابدأ تاني.',
    too_fast: 'الحل ده أسرع من الطبيعي، ماتسجلش.', bad_pin: 'الرقم السري غلط.', staff_login_expired: 'ادخل بالرقم السري تاني.',
    scoring_closed: 'التسجيل مقفول دلوقتي.', bad_points: 'السكور برّه الحدود المسموحة.', forbidden: 'مش مسموح لك تسجّل ده.', board_hidden: 'السكوربورد هيظهر قريب 🎬'
  };
  function err(e) { var c = e && (e.code || e.message); return ERR[c] || (/fetch|network|http_/i.test(String(c)) ? 'مفيش اتصال. اتأكد من النت وجرّب تاني.' : 'حصلت مشكلة: ' + c); }
  function toast(t) { var x = $('toast'); x.textContent = t; x.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { x.classList.remove('on'); }, 2600); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function store(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  ME = load();

  // ---------------- router ----------------
  function go(v) { if (location.hash !== '#' + v) location.hash = v; else route(); }
  function route() {
    var v = (location.hash || '#home').slice(1).split('?')[0] || 'home';
    if (!$('v-' + v)) v = 'home';
    if (v === 'huw' && !ME) { AFTER_REG = 'huw'; v = 'register'; }
    document.querySelectorAll('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'v-' + v); });
    clearInterval(boardTimer);
    window.scrollTo(0, 0);
    if (v === 'home') renderHome();
    if (v === 'register') renderRegister();
    if (v === 'huw') renderHuwIntro();
    if (v === 'board') { renderBoard(); boardTimer = setInterval(renderBoard, 30000); }
    if (v === 'how') renderHow();
    if (v === 'staff') renderStaff();
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go]'); if (!t) return;
    e.preventDefault(); ['win', 'lose'].forEach(function (i) { $(i).classList.remove('on'); }); go(t.dataset.go);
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
      '<div class="stub"><div class="k">نقطك</div><div class="v">' + (m.points || 0) + '</div><div class="k">' + (m.rank ? 'الترتيب ' + m.rank + ' من ' + m.of : 'لسه مالكش نقط') + '</div></div></div></div>';
  }
  function renderHome() {
    $('meCard').innerHTML = meCard(ME && ME.me);
    if (ME) API.call('me', { mobile: ME.mobile, token: ME.token }).then(function (r) { ME.me = r.me; store(ME); $('meCard').innerHTML = meCard(r.me); })
      .catch(function (e) { if ((e.code || e.message) === 'not_registered') { ME = null; store(null); $('meCard').innerHTML = meCard(null); } });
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
      var h = c.huw; $('howHuw').textContent = h.finish + ' نقطة للحل + ' + h.perfect + ' لو حليتها في 11 رحلة + ' + h.fast + ' لو في دقيقتين أو أقل (أو ' + h.good + ' لو في 4 دقايق أو أقل).';
      $('howTeam').innerHTML = '<li><b>محطات الأفلام</b> يوم المهرجان (' + c.stations.map(function (s) { return '«' + esc(s.name) + '»'; }).join('، ') + ').</li>' +
        '<li><b>OCT Got Talent</b>: لجنة التحكيم + تصويت الجمهور.</li><li><b>بوستر الفريق</b>: لجنة البوسترات بتقيّمه.</li><li><b>نقط أفراد الفريق</b>: مجموع نقط كل واحد في الفريق من الكوادر والألعاب.</li>';
    }).catch(function () {});
  }

  // ---------------- game ----------------
  function renderHuwIntro() {
    $('huwIntro').style.display = ''; $('huwGame').style.display = 'none'; $('huwErr').textContent = '';
    var m = ME && ME.me;
    $('huwBest').innerHTML = m && m.huwBestMs ? 'أحسن وقت ليك: <b style="color:var(--gold)">' + HUW.fmtP(m.huwBestMs) + '</b> · ' + m.huwBestPts + ' نقطة' : 'لاعب: <b>' + esc(m ? m.name : '') + '</b>';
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
      API.call('gameStart', { mobile: ME.mobile, token: ME.token }).then(function (r) { launch(r.runId); })
        .catch(function (e) {
          var c = e.code || e.message;
          if (c === 'not_registered') { ME = null; store(null); AFTER_REG = 'huw'; go('register'); return; }
          if (c === 'game_closed') { $('huwErr').textContent = err(e); $('huwPlay').disabled = false; return; }
          toast('مفيش اتصال: هتلعب تمرين من غير تسجيل وقت'); launch(null);
        });
    });
  }
  function launch(runId) {
    $('huwPlay').disabled = false;
    $('huwIntro').style.display = 'none'; $('huwGame').style.display = '';
    HUW.start({ runId: runId, onWin: won, onLose: lost });
  }
  function lost(reason) { $('lr').innerHTML = esc(reason) + '<br>المشهد هيتعاد من الأول والوقت هيبدأ من جديد.'; $('lose').classList.add('on'); }
  function confetti() {
    for (var i = 0; i < 46; i++) { var f = document.createElement('div'); f.className = 'cf'; f.textContent = ['💧', '🎬', '⭐', '🏆', '🍫'][i % 5]; f.style.left = Math.random() * 100 + 'vw'; f.style.animationDuration = (2 + Math.random() * 3) + 's'; f.style.animationDelay = Math.random() * 1.5 + 's'; document.body.appendChild(f); setTimeout(function (x) { x.remove(); }.bind(null, f), 7000); }
  }
  function won(res) {
    PENDING = res;
    $('wn').textContent = ME && ME.me ? ME.me.name : '';
    $('wt').textContent = HUW.fmtP(res.clientMs);
    $('wtr').textContent = 'اتحلت في ' + res.moves.length + ' رحلة' + (res.moves.length === 11 ? ' — حل مثالي! 🌟' : ' (أحسن حل 11)');
    $('wpts').style.display = 'none'; $('wst').textContent = res.practice ? 'ده كان تمرين، الوقت ماتسجلش.' : 'بنسجّل وقتك الرسمي…';
    $('wTop').innerHTML = '';
    $('win').classList.add('on'); confetti();
    if (!res.practice) submit();
  }
  function submit() {
    var res = PENDING; if (!res) return;
    API.call('gameFinish', { mobile: ME.mobile, token: ME.token, runId: res.runId, moves: res.moves }).then(function (r) {
      PENDING = null; ME.me = r.me; store(ME);
      $('wt').textContent = HUW.fmtP(r.ms);
      $('wpts').textContent = '+' + r.points + ' نقطة'; $('wpts').style.display = 'inline-block';
      $('wst').textContent = r.best ? '✓ ده أحسن وقت ليك واتسجّل في نقطك' : 'أحسن وقت ليك لسه ' + HUW.fmtP(r.bestMs) + ' — هو اللي محسوب';
      $('wTop').innerHTML = gameList(r.top);
    }).catch(function (e) {
      $('wst').innerHTML = esc(err(e)) + (/اتصال/.test(err(e)) ? ' <button class="btn o" id="retry" style="margin-top:6px">إعادة الإرسال</button>' : '');
      var b = $('retry'); if (b) b.onclick = function () { $('wst').textContent = 'بنجرّب تاني…'; submit(); };
    });
  }
  $('huwPlay').onclick = play;
  $('mv').onclick = function () { HUW.sail(); };
  $('rs').onclick = function () { HUW.stop(); play(); };
  $('ta').onclick = function () { $('lose').classList.remove('on'); play(); };
  $('pa').onclick = function () { $('win').classList.remove('on'); renderHuwIntro(); };

  // ---------------- boards ----------------
  function gameList(top) {
    if (!top || !top.length) return '<div class="empty">كن أول واحد على اللوحة! 🎬</div>';
    var myTail = ME && ME.me ? ME.me.tail : null, myName = ME && ME.me ? ME.me.name : null;
    return top.map(function (r, i) {
      var me = r.tail === myTail && r.name === myName;
      return '<li class="' + (me ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>' + esc(r.name) + '</b><small>' + (r.team ? 'فريق ' + r.team + ' · ' + esc(r.studio) : '') + ' · ' + r.trips + ' رحلة · ' + r.pts + ' نقطة</small></span><span class="sc">' + HUW.fmtP(r.ms) + '</span></li>';
    }).join('');
  }
  var COLORS = { stations: '#ffd24a', gt: '#e63946', posters: '#7fe3f0', associates: '#9fe8b3' };
  var LABEL = { stations: 'المحطات', gt: 'Got Talent', posters: 'البوستر', associates: 'نقط الأفراد' };
  function renderBoard() {
    API.call('board').then(function (b) {
      var h = '';
      if (boardTab === 'teams') {
        var w = b.weights || {};
        h = '<div class="keyrow">' + Object.keys(LABEL).map(function (k) { return '<span style="--c:' + COLORS[k] + '">' + LABEL[k] + ' ' + (w[k] != null ? w[k] + '%' : '') + '</span>'; }).join('') + '</div>';
        var any = b.teams.some(function (t) { return t.total > 0; });
        h += !any ? '<div class="empty">الفرق لسه ماجمعتش نقط. يوم 22 ديسمبر الشاشة دي هتولّع 🔥</div>' : '<ol class="lb">' + b.teams.map(function (t, i) {
          var myTeam = ME && ME.me && ME.me.team === t.no;
          var bars = Object.keys(LABEL).map(function (k) { return '<i style="width:' + ((t.parts[k] || 0) * (w[k] || 0) / 100) + '%;background:' + COLORS[k] + '"></i>'; }).join('');
          return '<li class="' + (myTeam ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</span><span class="who"><b>فريق ' + t.no + ' · ' + esc(t.studio) + '</b><small>محطات ' + t.raw.stationsDone + '/' + t.raw.stationsCount + (t.raw.gt != null ? ' · Got Talent ' + t.raw.gt : '') + ' · نقط الأفراد ' + t.raw.associatesPts + '</small><div class="bars">' + bars + '</div></span><span class="sc">' + t.total + '</span></li>';
        }).join('') + '</ol>';
      } else if (boardTab === 'people') {
        var myTail = ME && ME.me ? ME.me.tail : null, myName = ME && ME.me ? ME.me.name : null;
        h = !b.associates.length ? '<div class="empty">لسه محدش جمع نقط. جاوب الكوادر والعب «جحيم تحت الماء»!</div>' : '<ol class="lb">' + b.associates.map(function (a, i) {
          var me = a.tail === myTail && a.name === myName;
          return '<li class="' + (me ? 'me ' : '') + (i === 0 ? 'top1' : '') + '"><span class="n">' + (['🥇', '🥈', '🥉'][i] || a.rank) + '</span><span class="who"><b>' + esc(a.name) + '</b><small>' + (a.team ? 'فريق ' + a.team + ' · ' + esc(a.studio) : '') + ' · كوادر ' + a.qr + ' · ألعاب ' + a.games + '</small></span><span class="sc">' + a.pts + '</span></li>';
        }).join('') + '</ol>';
      } else h = '<ol class="lb">' + gameList(b.game) + '</ol>';
      $('bBody').innerHTML = h;
      $('bAt').textContent = 'آخر تحديث ' + new Date(b.at || Date.now()).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + ' · بيتحدّث كل 30 ثانية' + (API.demo ? ' · وضع تجربة' : '');
    }).catch(function (e) { $('bBody').innerHTML = '<div class="empty">' + esc(err(e)) + '</div>'; });
  }
  $('bTabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; boardTab = b.dataset.t;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); renderBoard();
  });

  // ---------------- staff ----------------
  var ROLE = { admin: 'أدمن', station: 'محطة', poster: 'لجنة البوسترات', gt: 'OCT Got Talent' };
  var POSTER_CRIT = [['الرسالة (HSE / الاستدامة)', 40], ['الفكرة والإبداع', 30], ['جودة التصميم', 20], ['روح المهرجان', 10]];
  function renderStaff() {
    try { STAFF = JSON.parse(sessionStorage.getItem('octStaff') || 'null'); } catch (e) { STAFF = null; }
    $('staffLogin').style.display = STAFF ? 'none' : ''; $('staffPanel').style.display = STAFF ? '' : 'none';
    if (STAFF) staffPanel();
  }
  $('pinBtn').onclick = function () {
    $('pinErr').textContent = ''; $('pinBtn').disabled = true;
    API.call('staffLogin', { pin: $('pin').value.trim() }).then(function (r) {
      STAFF = { token: r.staffToken, staff: r.staff, existing: r.existing }; sessionStorage.setItem('octStaff', JSON.stringify(STAFF)); $('pin').value = ''; renderStaff();
    }).catch(function (e) { $('pinErr').textContent = err(e); }).then(function () { $('pinBtn').disabled = false; });
  };
  $('stOut').onclick = function () { sessionStorage.removeItem('octStaff'); STAFF = null; curTeam = null; renderStaff(); };
  function kinds() {
    var st = STAFF.staff;
    if (st.role !== 'admin') return [[st.role, st.role === 'station' ? st.scope : st.role]];
    var k = CFG.stations.map(function (s) { return ['station', s.id, 'محطة «' + s.name + '»']; });
    return k.concat([['gt', 'gt', 'OCT Got Talent (النتيجة النهائية /100)'], ['poster', 'poster', 'لجنة البوسترات'], ['bonus', 'bonus', 'بونص / خصم للفريق']]);
  }
  function curKind() { var v = $('stKind').value || kinds()[0][0] + '|' + kinds()[0][1]; var p = v.split('|'); return { kind: p[0], scope: p[1] }; }
  function staffPanel() {
    config().then(function () {
      var st = STAFF.staff, ks = kinds();
      var stationName = st.role === 'station' ? (CFG.stations.filter(function (s) { return s.id === st.scope; })[0] || {}).name : '';
      $('stName').textContent = st.name; $('stRole').textContent = ROLE[st.role] + (stationName ? ' · «' + stationName + '»' : '');
      $('stKindBox').style.display = st.role === 'admin' ? '' : 'none'; $('stAdmin').style.display = st.role === 'admin' ? '' : 'none';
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
    $('stForm').style.display = ''; $('stErr').textContent = ''; $('stNote').value = ex ? ex.note : '';
    $('stTeamTitle').textContent = 'فريق ' + t.no + ' · ' + t.studio;
    $('stPrev').textContent = ex ? 'متسجّل: ' + ex.points : 'جديد';
    var max = k.kind === 'station' ? (CFG.stations.filter(function (s) { return s.id === k.scope; })[0] || { max: 100 }).max : 100;
    if (k.kind === 'poster') {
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
  function posterTotal() {
    var tot = 0; $('stInputs').querySelectorAll('input[type=range]').forEach(function (r) { tot += (+r.value) * POSTER_CRIT[+r.dataset.c][1] / 10; });
    $('posterTotal').textContent = Math.round(tot); return Math.round(tot);
  }
  $('stSave').onclick = function () {
    var k = curKind(), pts, note = $('stNote').value.trim();
    if (k.kind === 'poster') { pts = posterTotal(); note = POSTER_CRIT.map(function (c, i) { return c[0].split(' ')[0] + ' ' + $('stInputs').querySelector('[data-c="' + i + '"]').value; }).join(' · ') + (note ? ' · ' + note : ''); }
    else { pts = $('stPts').value; if (pts === '') { $('stErr').textContent = 'اكتب السكور.'; return; } pts = +pts; }
    $('stSave').disabled = true; $('stErr').textContent = '';
    API.call('score', { staffToken: STAFF.token, kind: k.kind, scope: k.scope, team: curTeam, points: pts, note: note }).then(function (r) {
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
      $('adminOut').textContent = '✓ تم' + (r.imported != null ? ': ' + r.imported + ' شخص من الكوادر' : '') + (r.teams != null ? ': ' + r.teams + ' فريق' : '');
      if (b.dataset.admin === 'syncTeams') CFG = null;
    }).catch(function (e2) { $('adminOut').textContent = err(e2); });
  });

  // ---------------- start ----------------
  if (API.demo) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:60;background:#e63946;color:#fff;font-size:11px;font-weight:800;padding:2px 10px;border-radius:20px'; d.textContent = 'وضع تجربة · DEMO'; document.body.appendChild(d); }
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
