// «الناظر» — buzzers for 3 vs 3 on their own phones + the moderator's panel (Omar, 22 Dec 2026).
// Presses travel over two public MQTT brokers at once (whichever arrives first counts), encrypted with a key that only
// registered phones and the moderator get from our server. Questions live in the sheet (NazerBank) and go to the moderator only.
(function () {
  var $app = document.getElementById('app'), Q = new URLSearchParams(location.search);
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var BROKERS = LOCAL && Q.get('ws') ? Q.get('ws').split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function sget(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function rid() { var a = new Uint8Array(8); crypto.getRandomValues(a); return Array.from(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function toast(t) { var x = document.getElementById('toast'); x.textContent = t; x.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { x.className = ''; }, 2600); }
  function vib(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  var wl = null; function awake() { try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (w) { wl = w; }, function () {}); } catch (e) {} }
  document.addEventListener('visibilitychange', function () { awake(); if (AC && AC.state !== 'running') AC.resume(); });
  var myId = lget('nzId'); if (!myId) { myId = rid(); lset('nzId', myId); }

  // ---------------- sound: one buzzer per team, made in the browser so nothing has to download ----------------
  var AC = null;
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iPhone: play even on silent
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); } catch (e) {}
  }
  document.addEventListener('pointerdown', unlock);
  function beep(f, at, len) {
    var t = AC.currentTime + at, g = AC.createGain(), c = AC.createDynamicsCompressor();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .008); g.gain.setValueAtTime(.9, t + len - .05); g.gain.linearRampToValueAtTime(0, t + len);
    [[f, 'square'], [f * 1.012, 'sawtooth'], [f * 2.01, 'square']].forEach(function (x, i) { var o = AC.createOscillator(); o.type = x[1]; o.frequency.value = x[0]; var k = AC.createGain(); k.gain.value = i === 2 ? .35 : .6; o.connect(k); k.connect(g); o.start(t); o.stop(t + len); });
    g.connect(c); c.connect(AC.destination);
  }
  function buzzer(side) { window.__buzz = (window.__buzz || '') + side; unlock(); if (!AC) return; try { if (side === 'a') beep(165, 0, 1); else { beep(440, 0, .3); beep(440, .38, .5); } } catch (e) {} }

  // ---------------- channel ----------------
  function Channel(cred, role, onMsg, onNet) {
    var key = null, seen = {}, cl = [], me = role === 'h' ? '/h' : '/p', from = role === 'h' ? '/p' : '/h', base = 'octff26/' + cred.room;
    var raw = Uint8Array.from(cred.key.match(/../g), function (h) { return parseInt(h, 16); });
    var ready = crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']).then(function (k) { key = k; });
    function net() { onNet(cl.filter(function (c) { return c.connected; }).length); }
    BROKERS.forEach(function (u) {
      var c = mqtt.connect(u, { clientId: 'oct' + rid(), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 9000, clean: true, queueQoSZero: false });
      cl.push(c);
      c.on('connect', function () { c.subscribe(base + from); if (role === 'h') c.subscribe(base + me); net(); });
      c.on('close', net); c.on('error', function () {});
      c.on('message', function (tp, buf) {
        var at = Date.now(), b = new Uint8Array(buf); if (b.length < 29) return;
        ready.then(function () { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)); }).then(function (d) {
          var m = JSON.parse(new TextDecoder().decode(d)); if (seen[m.i]) return; seen[m.i] = 1; onMsg(m, at);
        }).catch(function () {});
      });
    });
    setInterval(function () { seen = {}; }, 600000);
    return { send: function (m) {
      m.i = rid(); seen[m.i] = 1;
      return ready.then(function () {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(m))).then(function (d) {
          var o = new Uint8Array(12 + d.byteLength); o.set(iv); o.set(new Uint8Array(d), 12);
          cl.forEach(function (c) { if (c.connected) c.publish(base + me, o); });
        });
      });
    } };
  }
  function head(t, right) { return '<div class="top"><a class="lnk" href="../">→ رجوع</a><b class="ruqaa">' + t + '</b>' + (right || '<span></span>') + '</div>'; }
  function netTag(n) { return '<span class="net"><i class="dot' + (n ? ' on' : '') + '"></i>' + (n ? 'متصل' : 'بيتوصل…') + '</span>'; }
  function apiErr(e) {
    var c = String(e && (e.code || e.message)), M = { bad_pin: 'الرقم السري غلط.', staff_login_expired: 'ادخل بالرقم السري تاني.', forbidden: 'الرقم ده مش بتاع محطة «الناظر».', no_bank: 'بنك الأسئلة فاضي في الشيت.' };
    return M[c] || (/fetch|network|http_/i.test(c) ? 'مفيش اتصال. اتأكد من النت وجرّب تاني.' : 'حصلت مشكلة: ' + c);
  }

  // =============================================================== one phone between the teams (no internet needed)
  function duel() {
    document.body.innerHTML = '<div class="duel"><button class="half a" data-s="a"></button><div class="bar"><button class="btn o" id="dBack">→ رجوع</button><button class="btn" id="dNew">↺ سؤال جديد</button></div><button class="half b" data-s="b"></button></div><div id="toast"></div>';
    var H = document.querySelectorAll('.half'), won = null, nm = { a: Q.get('a') || 'الفريق الأحمر', b: Q.get('b') || 'الفريق الأزرق' };
    function draw() { H.forEach(function (h) { var s = h.dataset.s; h.className = 'half ' + s + (won ? (won === s ? ' win' : ' lose') : ''); h.innerHTML = (won === s ? 'إنتوا الأول!' : won ? '' : 'دوس!') + '<small>' + esc(nm[s]) + '</small>'; }); }
    H.forEach(function (h) { h.addEventListener('pointerdown', function (e) { e.preventDefault(); if (won) return; won = h.dataset.s; buzzer(won); vib(300); draw(); }); });
    document.getElementById('dNew').onclick = function () { won = null; draw(); };
    document.getElementById('dBack').onclick = function () { if (history.length > 1) history.back(); else location.href = './'; };
    awake(); draw();
  }

  // =============================================================== player
  function player() {
    var ME = lget('octMe_v1'), cred = lget('nzCred'), S = null, sAt = 0, N = 0, ch = null, off = null, best = 1e9, pressed = null, want = null, full = false, lastKey = '';
    if (!ME || !ME.token) {
      $app.innerHTML = head('الناظر') + '<div class="card ctr"><p style="font-size:20px;font-weight:900">سجّل اسمك وفريقك الأول</p><p class="sub">عشان لما تدوس البازر، الناظر يعرف مين اللي داس.</p><a class="btn" style="display:block;text-decoration:none;margin-top:12px" href="../#nazer">🎟️ سجّل وارجع للبازر</a></div>';
      return;
    }
    var nm = (ME.me && ME.me.name) || 'متسابق', team = (ME.me && +ME.me.team) || 0;
    function start(c) {
      cred = c; lset('nzCred', c);
      ch = Channel(c, 'p', msg, function (n) { N = n; if (n) ping(); draw(true); });
      setInterval(ping, 4000); setInterval(function () { draw(); }, 1000);
    }
    function load() {
      API.call('nzRoom', { mobile: ME.mobile, token: ME.token }).then(function (r) { if (!ch) start({ room: r.room, key: r.key }); })
        .catch(function (e) {
          if (ch) return; if ((e.code || e.message) === 'not_registered') { $app.innerHTML = head('الناظر') + '<div class="card ctr"><p class="sub">محتاج تسجّل تاني على الموبايل ده.</p><a class="btn" style="display:block;text-decoration:none;margin-top:12px" href="../#register">سجّل</a></div>'; return; }
          setTimeout(load, 3000);
        });
    }
    function seat() { return S && S.seats.filter(function (x) { return x.id === myId; })[0]; }
    function ping() { if (ch && N) ch.send({ k: 'ping', id: myId, c: Date.now() }); }
    function sit(side) { want = { side: side, key: S.mk }; full = false; ch.send({ k: 'sit', id: myId, name: nm, side: side }); draw(true); }
    function msg(m) {
      if (m.k === 'pong' && m.id === myId) { var r = Date.now() - m.c; if (r < best + 40) { off = m.h - (m.c + r / 2); if (r < best) best = r; } best += 2; return; }
      if (m.k === 'full' && m.id === myId) { full = true; want = null; draw(true); return; }
      if (m.k !== 'st') return;
      if (S && m.s.ep === S.ep && m.s.n < S.n) return;
      if (S && m.s.ep < S.ep && Date.now() - sAt < 9000) return;
      if (S && S.mk !== m.s.mk) { want = null; full = false; }
      var was = S; S = m.s; sAt = Date.now();
      if (!was) for (var i = 0; i < 4; i++) setTimeout(ping, i * 250);
      if (want && !seat() && want.key === S.mk) ch.send({ k: 'sit', id: myId, name: nm, side: want.side });
      if (pressed && pressed !== S.tok) pressed = null;
      if (S.ph === 'buzz' && S.win && S.win.id === myId && !(was && was.ph === 'buzz' && was.tok === S.tok)) vib([200, 80, 200]);
      draw();
    }
    function press(e) {
      if (e) e.preventDefault();
      if (!S || S.ph !== 'open' || pressed === S.tok || !seat()) return;
      var tok = S.tok, t = off == null ? null : Date.now() + off; pressed = tok; vib(60);
      (function again(k) { if (pressed !== tok || !S || S.ph !== 'open' || S.tok !== tok || k > 12) return; ch.send({ k: 'buzz', id: myId, tok: tok, t: t }); setTimeout(function () { again(k + 1); }, 350); })(0);
      draw(true);
    }
    function draw(force) {
      var live = S && Date.now() - sAt < 9000, me = live && seat(), key = JSON.stringify([!!live, N > 0, live && S.n && [S.ph, S.tok, S.mk, S.win, S.seats, S.sc, S.q, S.ses, S.st], pressed, want, full]);
      if (!force && key === lastKey) return; lastKey = key;
      var h = head('الناظر', netTag(N));
      if (!live) { $app.innerHTML = h + '<div class="buzzwrap"><button class="buzz off" disabled>البازر<small>لسه مابدأناش</small></button><div class="say">استنى الناظر يبدأ الحصة…<div class="sub">سيب الصفحة دي مفتوحة.</div></div></div>'; return; }
      h += '<div class="score"><div class="sd a"><small>' + esc(S.an) + '</small><b>' + S.sc.a + '</b></div><div class="mid">الحصة ' + S.ses + '<b>سؤال ' + S.q + '</b></div><div class="sd b"><small>' + esc(S.bn) + '</small><b>' + S.sc.b + '</b></div></div>';
      if (!me) {
        var cnt = function (s) { return S.seats.filter(function (x) { return x.side === s; }).length; }, mine = team === S.a ? 'a' : team === S.b ? 'b' : '';
        var b = function (s) { var f = cnt(s) >= NZ.SEATS; return '<button class="btn ' + s + '" data-sit="' + s + '"' + (f || want ? ' disabled' : '') + ' style="margin-top:10px;padding:22px 12px;font-size:22px">' + (f ? 'الكراسي مليانة · ' : 'ألعب مع ') + esc(s === 'a' ? S.an : S.bn) + '<div style="font-size:14px">' + cnt(s) + ' من ' + NZ.SEATS + '</div></button>'; };
        $app.innerHTML = h + '<div class="buzzwrap" style="align-items:stretch"><div class="say">' + (want ? 'ثانية واحدة…' : 'هتلعب الحصة دي يا ' + esc(nm.split(' ')[0]) + '؟') + '<div class="sub">' + (full ? 'الكراسي اتملت. استنى الحصة الجاية.' : '3 من كل فريق في كل حصة.') + '</div></div>' + (mine ? b(mine) : b('a') + b('b')) + '</div>';
        $app.querySelectorAll('[data-sit]').forEach(function (x) { x.onclick = function () { sit(x.dataset.sit); }; }); return;
      }
      var s = me.side, cls = 'off', big = 'البازر', say = 'اسمع السؤال كويس… البازر لسه مقفول';
      if (S.ph === 'open') { if (pressed === S.tok) { cls = ''; big = 'دوست!'; say = 'ثانية… بنشوف مين الأول'; } else { cls = 'open'; big = 'دوس!'; say = 'البازر مفتوح!'; } }
      if (S.ph === 'buzz') { if (S.win.id === myId) { cls = 'win'; big = 'إنت الأول!'; say = 'جاوب دلوقتي 🎤'; } else if (S.win.side === s) { say = esc(S.win.name) + ' من فريقك داس الأول 👏'; } else say = esc(S.win.name) + ' من الفريق التاني داس الأول'; }
      if (S.ph === 'steal') { if (S.st === s) { cls = 'win'; big = 'فرصتكم!'; say = 'الفريق التاني غلط. جاوبوا إنتوا!'; } else say = 'الفرصة راحت للفريق التاني'; }
      if (S.ph === 'done') say = 'استعد للسؤال الجاي';
      if (S.ph === 'end') { say = 'الحصة خلصت 🔔 شكراً يا بطل'; big = 'خلصنا'; }
      $app.innerHTML = h + '<div class="buzzwrap"><button class="buzz ' + s + ' ' + cls + '" id="bz">' + big + '<small>' + esc(nm.split(' ').slice(0, 2).join(' ')) + '</small></button><div class="say">' + say + '</div></div><button class="btn o" id="up" style="width:auto;margin:0 auto">قوم من الكرسي</button>';
      document.getElementById('bz').addEventListener('pointerdown', press);
      document.getElementById('up').onclick = function () { want = null; ch.send({ k: 'up', id: myId }); };
    }
    $app.innerHTML = head('الناظر') + '<div class="say" style="margin-top:30vh">بنجهّز البازر…</div>';
    awake(); document.addEventListener('pointerdown', awake, { once: true });
    if (cred && cred.room && !API.demo) start(cred);   // reopening is instant
    load();
  }

  // =============================================================== moderator
  function host() {
    var H = lget('nzHost'), G = lget('nzGame'), N = 0, ch = null, hb = {}, presses = [], openAt = 0, timer = null, rival = null, TEAMS = {};
    if (H && Date.now() - H.at > 18 * 3600e3) { H = null; lset('nzHost', null); }
    function login(msg) {
      $app.innerHTML = head('لوحة الناظر') + '<div class="card"><p class="sub">الصفحة دي للمودريتور بس: فيها الأسئلة والإجابات.</p><label for="pin">الرقم السري بتاع محطة «الناظر»</label><input id="pin" inputmode="numeric" maxlength="8" dir="ltr" autocomplete="one-time-code"><div class="err" id="er">' + esc(msg || '') + '</div><button class="btn" id="in">دخول</button></div>';
      document.getElementById('in').onclick = function () {
        var b = this; b.disabled = true;
        API.call('staffLogin', { pin: document.getElementById('pin').value.trim() }).then(function (r) {
          sessionStorage.setItem('octStaff', JSON.stringify({ token: r.staffToken, staff: r.staff, existing: r.existing })); return fetchBank(r.staffToken);
        }).catch(function (e) { b.disabled = false; document.getElementById('er').textContent = apiErr(e); });
      };
    }
    function fetchBank(tok) {
      return API.call('nzHost', { staffToken: tok }).then(function (r) {
        if (!r.bank || !r.bank.length) { var e = new Error('no_bank'); throw e; }
        H = { room: r.room, key: r.key, bank: r.bank, teams: r.teams, at: Date.now() }; lset('nzHost', H); begin();
      });
    }
    var begun = false;
    function begin() {
      (H.teams || []).forEach(function (t) { TEAMS[t.no] = t.studio; });
      if (begun) { draw(); return; } begun = true;
      ch = Channel(H, 'h', msg, function (n) { N = n; if (n) cast(); draw(); });
      setInterval(function () { cast(); var d = JSON.stringify(G && G.seats.map(function (s) { return alive(s.id); })); if (d !== begin.d) { begin.d = d; draw(); } clock(); }, 1000);
      awake(); draw();
    }
    function alive(id) { return hb[id] && Date.now() - hb[id] < 11000; }
    function tn(no) { return 'فريق ' + no + (TEAMS[no] ? ' · ' + TEAMS[no] : ''); }
    function save() { G.n++; lset('nzGame', G); }
    function qOf() { return H.bank.filter(function (x) { return x.ses === G.ses; })[G.q - 1]; }
    function qCount() { return H.bank.filter(function (x) { return x.ses === G.ses; }).length; }
    var tick = 0;
    function cast(now) {   // a small state message every 2 s, and at once after every change. No question text ever leaves this phone.
      if (!G || !ch || rival) return; if (!now && ++tick % 2) return;
      ch.send({ k: 'st', from: myId, s: { ep: G.ep, n: G.n, mk: G.mk, a: G.a, b: G.b, an: tn(G.a), bn: tn(G.b), ses: G.ses, q: G.q, ph: G.ph, tok: G.tok, win: G.win, st: G.st, seats: G.seats, sc: NZ.scores(G.res, G.adj) } });
    }
    function up() { save(); cast(true); draw(); }
    function msg(m, at) {
      if (m.k === 'st' && m.from !== myId) { if (!G || m.s.ep > G.ep) { rival = { s: m.s, at: at }; draw(); } else if (rival) rival = null; return; }
      if (rival) return;
      if (m.k === 'ping') { hb[m.id] = at; ch.send({ k: 'pong', id: m.id, c: m.c, h: at }); return; }
      if (!G) return;
      if (m.k === 'sit') { hb[m.id] = at; if (NZ.sit(G.seats, { id: String(m.id).slice(0, 20), name: String(m.name).slice(0, 40), side: m.side === 'b' ? 'b' : 'a' }) === 'full') ch.send({ k: 'full', id: m.id }); else up(); return; }
      if (m.k === 'up') { if (G.seats.some(function (x) { return x.id === m.id; })) { G.seats = G.seats.filter(function (x) { return x.id !== m.id; }); up(); } return; }
      if (m.k === 'buzz') {
        var p = G.seats.filter(function (x) { return x.id === m.id; })[0]; if (!p || m.tok !== G.tok || (G.ph !== 'open' && G.ph !== 'buzz') || presses.some(function (x) { return x.id === m.id; })) return;
        presses.push({ id: p.id, name: p.name, side: p.side, t: NZ.pressTime(m.t, openAt, at), n: presses.length });
        if (G.ph === 'open') { if (!timer) timer = setTimeout(function () { timer = null; if (G.ph === 'open' && presses.length) winner(NZ.order(presses)[0]); }, 250); }   // wait ¼ s for a slower network, then the earliest press wins
        else draw();
      }
    }
    function winner(p) { G.ph = 'buzz'; G.win = { id: p.id, name: p.name, side: p.side }; buzzer(p.side); vib([300, 80, 300]); up(); }
    function reset() { clearTimeout(timer); timer = null; presses = []; G.win = null; G.st = ''; G.tok = rid(); }
    function result(side, pts) { G.res[G.ses + ':' + G.q] = { s: side, p: pts }; G.ph = 'done'; up(); }
    var ACT = {
      open: function () { reset(); openAt = Date.now(); G.ph = 'open'; if (!G.t0) G.t0 = Date.now(); up(); },
      close: function () { reset(); G.ph = 'ready'; up(); },
      ma: function () { winner({ id: '', name: 'فريق ' + G.a, side: 'a' }); }, mb: function () { winner({ id: '', name: 'فريق ' + G.b, side: 'b' }); },
      right: function () { result(G.win.side, qOf().pts); },
      wrong: function () { G.st = NZ.other(G.win.side); G.ph = 'steal'; up(); },
      sright: function () { result(G.st, NZ.steal(qOf().pts)); },
      none: function () { result('', 0); },
      redo: function () { delete G.res[G.ses + ':' + G.q]; reset(); G.ph = 'ready'; up(); },
      next: function () { if (G.q < qCount()) goQ(G.q + 1); else { G.ph = 'end'; up(); } },
      nses: function () { goSes(G.ses + 1); },
      fresh: function () { if (confirm('تبدأ ماتش جديد؟ السكور الحالي هيتمسح من اللوحة.')) { G = null; lset('nzGame', null); draw(); } },
      out: function () { if (confirm('تخرج من اللوحة على الموبايل ده؟')) { lset('nzHost', null); location.reload(); } },
      clear: function () { G.seats = []; up(); },
      snda: function () { buzzer('a'); }, sndb: function () { buzzer('b'); },
      ap: function () { adj('a', 5); }, am: function () { adj('a', -5); }, bp: function () { adj('b', 5); }, bm: function () { adj('b', -5); },
      take: function () {
        var s = rival.s; rival = null;
        if (!G || G.mk.split('#')[0] !== s.mk.split('#')[0]) G = { mk: s.mk, a: s.a, b: s.b, ses: s.ses, q: s.q, res: {}, adj: { a: s.sc.a, b: s.sc.b }, seats: s.seats, n: 0, t0: 0 };
        G.ep = Date.now(); G.ses = s.ses; G.q = s.q; G.mk = s.mk; G.seats = s.seats; var have = NZ.scores(G.res); G.adj = { a: s.sc.a - have.a, b: s.sc.b - have.b }; reset(); G.ph = G.res[G.ses + ':' + G.q] ? 'done' : 'ready'; up();
      }
    };
    function adj(s, d) { G.adj[s] += d; up(); }
    function goQ(q) { reset(); G.q = q; G.ph = G.res[G.ses + ':' + q] ? 'done' : 'ready'; up(); }
    function goSes(n) { if (n === G.ses) return; G.ses = n; G.seats = []; G.t0 = 0; G.mk = G.mk.split('#')[0] + '#' + n; var q = 1; while (q < qCount() && G.res[n + ':' + q]) q++; goQ(q); }
    function clock() { var e = document.getElementById('ck'); if (!e || !G) return; if (!G.t0) { e.textContent = '8:00'; return; } var s = 480 - Math.floor((Date.now() - G.t0) / 1000), n = Math.abs(s); e.textContent = (s < 0 ? '+' : '') + Math.floor(n / 60) + ':' + ('0' + n % 60).slice(-2); e.style.color = s < 0 ? '#ff8d7e' : ''; }
    function setup() {
      var P = NZ.pairAt(window.OCT_AGENDA, Date.now()), nos = Object.keys(window.OCT_AGENDA.teams).map(Number);
      var opt = function (v) { return nos.map(function (n) { return '<option value="' + n + '"' + (n === v ? ' selected' : '') + '>' + esc(tn(n)) + '</option>'; }).join(''); };
      $app.innerHTML = head('لوحة الناظر', netTag(N)) + '<div class="card"><p class="sub">الفريقين جايين من الأجندة حسب الساعة. غيّرهم لو محتاج.</p><label>الماتش</label><select id="mt">' + P.list.map(function (x, i) { return '<option value="' + i + '"' + (x === P.now ? ' selected' : '') + '>' + x.at + ' — فريق ' + x.a + ' ضد فريق ' + x.b + '</option>'; }).join('') + '</select><label>🔴 الفريق الأحمر</label><select id="ta">' + opt(P.now.a) + '</select><label>🔵 الفريق الأزرق</label><select id="tb">' + opt(P.now.b) + '</select><button class="btn" id="go" style="margin-top:16px">🔔 ابدأ الماتش</button></div><div class="card"><p class="sub">علّي صوت الموبايل على الآخر وجرّب:</p><div class="row"><button class="btn a" data-x="snda">🔊 بازر الأحمر</button><button class="btn b" data-x="sndb">🔊 بازر الأزرق</button></div></div><button class="btn o" data-x="out" style="margin-top:12px">خروج</button>';
      var a = document.getElementById('ta'), b = document.getElementById('tb');
      document.getElementById('mt').onchange = function () { var x = P.list[+this.value]; a.value = x.a; b.value = x.b; };
      document.getElementById('go').onclick = function () { if (a.value === b.value) { toast('اختار فريقين مختلفين'); return; } unlock(); G = { ep: Date.now(), n: 0, mk: rid() + '#1', a: +a.value, b: +b.value, ses: 1, q: 1, ph: 'ready', tok: '', win: null, st: '', seats: [], res: {}, adj: { a: 0, b: 0 }, t0: 0 }; up(); };
      bind();
    }
    function bind() { $app.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = function () { ACT[b.dataset.x](); }; }); }
    function seatsHtml() {
      return '<div class="seats">' + ['a', 'b'].map(function (s) { var L = G.seats.filter(function (x) { return x.side === s; }), h = ''; for (var i = 0; i < NZ.SEATS; i++) h += L[i] ? '<li><i class="dot' + (alive(L[i].id) ? ' on' : '') + '"></i><span>' + esc(L[i].name) + '</span><button data-rm="' + L[i].id + '" aria-label="شيل">✕</button></li>' : '<li class="empty">كرسي فاضي</li>'; return '<ul>' + h + '</ul>'; }).join('') + '</div>';
    }
    function draw() {
      if (!begun) return;
      if (rival && Date.now() - rival.at < 12000) { $app.innerHTML = head('لوحة الناظر', netTag(N)) + '<div class="card ctr"><p style="font-size:20px;font-weight:900">فيه موبايل تاني ماسك اللوحة دلوقتي</p><p class="sub">' + esc(rival.s.an) + ' ضد ' + esc(rival.s.bn) + ' · الحصة ' + rival.s.ses + ' · سؤال ' + rival.s.q + '</p><button class="btn" data-x="take" style="margin-top:12px">امسك اللوحة من الموبايل ده</button></div>'; bind(); return; }
      rival = null;
      if (!G) { if (!document.getElementById('go')) setup(); else document.querySelector('.net').outerHTML = netTag(N); return; }
      var q = qOf(), sc = NZ.scores(G.res, G.adj), c = '', nmS = function (s) { return 'فريق ' + (s === 'a' ? G.a : G.b); };
      var h = head('لوحة الناظر', netTag(N)) + '<div class="score"><div class="sd a"><small>' + esc(tn(G.a)) + '</small><b>' + sc.a + '</b></div><div class="mid">وقت الحصة<b id="ck"></b></div><div class="sd b"><small>' + esc(tn(G.b)) + '</small><b>' + sc.b + '</b></div></div>';
      h += '<div class="tabs" style="margin-top:9px">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-ses="' + n + '" class="' + (n === G.ses ? 'on' : '') + '">حصة ' + n + '</button>'; }).join('') + '</div>';
      var qs = '<div class="qs">'; for (var i = 1; i <= qCount(); i++) { var r = G.res[G.ses + ':' + i]; qs += '<button data-q="' + i + '" class="' + (r ? r.s || 'x' : '') + (i === G.q ? ' on' : '') + '">' + i + '</button>'; } h += qs + '</div>';
      if (G.ph === 'end') {
        var ss = NZ.scores(G.res, null, G.ses), last = G.ses === NZ.SES;
        h += '<div class="card ctr"><p class="ruqaa" style="font-size:28px;color:var(--gold)">' + (last ? 'الماتش خلص!' : 'الحصة ' + G.ses + ' خلصت') + '</p><p style="font-size:19px;font-weight:900;margin-top:6px">' + (last ? 'السكور النهائي' : 'نقط الحصة') + ': ' + nmS('a') + ' ' + (last ? sc.a : ss.a) + ' · ' + nmS('b') + ' ' + (last ? sc.b : ss.b) + '</p>' + (last ? '<p class="sub">سجّل السكور لكل فريق في ورقة المحطة، وبعدها ابدأ الماتش الجديد.</p><a class="btn" style="display:block;text-decoration:none;margin-top:12px" href="../#staff">💾 سجّل السكور</a><button class="btn o" data-x="fresh" style="margin-top:10px">ماتش جديد</button>' : '<button class="btn" data-x="nses" style="margin-top:12px">ابدأ الحصة ' + (G.ses + 1) + ' (3 جداد من كل فريق) ›</button>') + '</div>';
      } else {
        if (G.ph === 'open') c = '<div class="wait">🔔 البازر مفتوح… مستنيين أول واحد يدوس</div><div class="row"><button class="btn o" data-x="close">اقفل البازر</button><button class="btn o" data-x="none">محدش عارف · للجمهور</button></div><div class="row"><button class="btn o" data-x="ma">داس: ' + nmS('a') + '</button><button class="btn o" data-x="mb">داس: ' + nmS('b') + '</button></div>';
        if (G.ph === 'ready') c = '<button class="btn" data-x="open" style="margin-top:10px;font-size:24px;padding:18px">🔔 افتح البازر</button>';
        if (G.ph === 'buzz') {
          var L = NZ.order(presses), t0 = L.length ? L[0].t : 0;
          c = '<div class="who ' + G.win.side + '"><span>داس الأول</span><b>' + esc(G.win.name) + '</b><span>' + esc(tn(G.win.side === 'a' ? G.a : G.b)) + '</span></div>' + (L.length > 1 ? '<div class="ord">' + L.map(function (p, i) { return '<button data-w="' + p.id + '">' + (i + 1) + '. ' + esc(p.name) + (i ? ' +' + ((p.t - t0) / 1000).toFixed(2) + 'ث' : '') + '</button>'; }).join('') + '</div>' : '') +
            '<div class="row"><button class="btn ok" data-x="right">✓ صح +' + q.pts + '</button><button class="btn no" data-x="wrong">✗ غلط</button></div><button class="btn o" data-x="open" style="margin-top:8px">↺ افتح البازر تاني</button>';
        }
        if (G.ph === 'steal') c = '<div class="who ' + G.st + '"><span>فرصة السرقة</span><b>' + esc(nmS(G.st)) + '</b></div><div class="row"><button class="btn ok" data-x="sright">✓ صح +' + NZ.steal(q.pts) + '</button><button class="btn no" data-x="none">✗ غلط · للجمهور</button></div>';
        if (G.ph === 'done') { var R = G.res[G.ses + ':' + G.q] || { s: '', p: 0 }; c = '<div class="wait" style="animation:none">' + (R.s ? '+' + R.p + ' لـ' + nmS(R.s) : 'السؤال راح للجمهور') + '</div>' + (q.note ? '<p class="sub ctr">💡 ' + esc(q.note) + '</p>' : '') + '<button class="btn" data-x="next" style="margin-top:8px">' + (G.q < qCount() ? 'السؤال الجاي ›' : 'خلّص الحصة ›') + '</button><button class="btn o" data-x="redo" style="margin-top:8px">↺ عيد السؤال ده</button>'; }
        h += '<div class="card"><div class="sub">سؤال ' + G.q + ' من ' + qCount() + ' · ' + esc(q.sname) + '</div><div class="q">' + esc(q.q) + '</div>' + q.o.map(function (o, i) { var l = 'أبج'[i]; return '<div class="opt' + (l === q.c ? ' ok' : '') + '"><i>' + l + '</i><span>' + esc(o) + '</span></div>'; }).join('') + '</div>' + c;
      }
      h += '<div class="card" style="padding:10px 12px">' + seatsHtml() + '<div class="sub" style="font-size:12px;margin-top:6px">المتسابقين يفتحوا الأبلكيشن ← «الناظر · البازر» ← يقعدوا.</div></div>';
      h += '<details class="card" style="padding:10px 14px"' + (draw.op ? ' open' : '') + '><summary>أدوات</summary><div class="row"><button class="btn a" data-x="snda" style="font-size:15px">🔊 الأحمر</button><button class="btn b" data-x="sndb" style="font-size:15px">🔊 الأزرق</button></div><div class="row"><button class="btn o" data-x="ap">أحمر +5</button><button class="btn o" data-x="am">أحمر −5</button><button class="btn o" data-x="bp">أزرق +5</button><button class="btn o" data-x="bm">أزرق −5</button></div><div class="row"><button class="btn o" data-x="clear">فضّي الكراسي</button><button class="btn o" data-x="fresh">ماتش جديد</button></div><a class="btn o" style="display:block;text-align:center;text-decoration:none;margin-top:8px" href="?duel=1&a=' + encodeURIComponent(nmS('a')) + '&b=' + encodeURIComponent(nmS('b')) + '">📱 النت وقع؟ موبايل واحد في النص</a><button class="btn o" data-x="out" style="margin-top:8px">خروج</button></details>';
      $app.innerHTML = h; bind(); clock();
      var d = $app.querySelector('details'); d.ontoggle = function () { draw.op = d.open; };
      $app.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { G.seats = G.seats.filter(function (x) { return x.id !== b.dataset.rm; }); up(); }; });
      $app.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { goQ(+b.dataset.q); }; });
      $app.querySelectorAll('[data-ses]').forEach(function (b) { b.onclick = function () { goSes(+b.dataset.ses); }; });
      $app.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { var p = presses.filter(function (x) { return x.id === b.dataset.w; })[0]; G.win = { id: p.id, name: p.name, side: p.side }; up(); }; });
    }
    if (G && G.ph === 'open') { G.ph = 'ready'; }
    var st = sget('octStaff');
    if (H) begin();
    if (st && st.token) { if (!H) $app.innerHTML = head('لوحة الناظر') + '<div class="say" style="margin-top:30vh">بنجيب الأسئلة…</div>'; fetchBank(st.token).catch(function (e) { if (!H) login(apiErr(e)); }); }
    else if (!H) login();
  }

  if (Q.get('duel')) duel(); else if (Q.get('host')) host(); else player();
})();
