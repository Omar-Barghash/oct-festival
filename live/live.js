// مهرجان OCT السينمائي — live digital edition (30 Dec 2026): one laptop on the screen runs the show, phones register and answer.
// No server: the laptop is the referee and keeps everything (names, scores). Messages travel over two public MQTT brokers at once,
// AES-encrypted with the secret in the QR code. The question bank is in this public repo only as an encrypted file (bank.enc.json).
(function () {
  var $app = document.getElementById('app'), Q = new URLSearchParams(location.search), HOST = Q.has('host');
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var BROKERS = LOCAL && Q.get('ws') ? Q.get('ws').split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  var LET = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lset(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rid(n) { var a = new Uint8Array(n || 6); crypto.getRandomValues(a); return Array.from(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function toast(t) { var x = document.getElementById('toast'); x.textContent = t; x.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { x.className = ''; }, 2800); }
  function $(s, r) { return (r || document).querySelector(s); }
  function all(s, r) { return Array.from((r || document).querySelectorAll(s)); }
  function awake() { try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {} }
  document.addEventListener('visibilitychange', awake); awake(); document.addEventListener('pointerdown', awake, { once: true });
  if ('serviceWorker' in navigator && (!LOCAL || Q.has('sw'))) navigator.serviceWorker.register('../sw.js').catch(function () {});
  var AC = null;
  function unlock() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); } catch (e) {} }
  document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);
  function tone(f, at, len, v) { if (!AC) return; try { var t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v || .35, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + len); } catch (e) {} }
  var SND = { open: function () { tone(523, 0, .25); tone(784, .14, .4); }, tick: function () { tone(880, 0, .08, .2); }, end: function () { tone(330, 0, .5); tone(262, .2, .7); }, show: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .09, .5); }); }, win: function () { [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * .13, .9); }); } };

  function Channel(secret, role, onMsg, onNet) {
    var key = null, base = '', seen = {}, cl = [], me = role === 'h' ? '/h' : '/p', from = role === 'h' ? '/p' : '/h', pend = [];
    crypto.subtle.digest('SHA-256', new TextEncoder().encode('octlive|' + secret)).then(function (h) {
      h = new Uint8Array(h); base = 'octlive26/' + Array.from(h.slice(0, 8), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      return crypto.subtle.importKey('raw', h.slice(16, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    }).then(function (k) { key = k; BROKERS.forEach(connect); pend.splice(0).forEach(send); });
    function net() { onNet(cl.filter(function (c) { return c.connected; }).length); }
    function connect(u) {
      var c = mqtt.connect(u, { clientId: 'octl' + rid(), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 9000, clean: true, queueQoSZero: false }); cl.push(c);
      c.on('connect', function () { c.subscribe(base + from); net(); }); c.on('close', net); c.on('error', function () {});
      c.on('message', function (tp, buf) {
        var b = new Uint8Array(buf); if (b.length < 29) return;
        crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)).then(function (d) { var m = JSON.parse(new TextDecoder().decode(d)); if (seen[m.i]) return; seen[m.i] = 1; onMsg(m); }).catch(function () {});
      });
    }
    setInterval(function () { seen = {}; }, 600000);
    function send(m) {
      if (!key) { pend = [m]; return; } m.i = rid(); var iv = crypto.getRandomValues(new Uint8Array(12));
      crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(m))).then(function (d) { var o = new Uint8Array(12 + d.byteLength); o.set(iv); o.set(new Uint8Array(d), 12); cl.forEach(function (c) { if (c.connected) c.publish(base + me, o); }); });
    }
    return { send: send };
  }
  function zi(id) { return ZBRULES.ITEMS[ZBRULES.IDX[id]]; }

  // =============================================================== phone
  function phone() {
    var secret = location.hash.slice(1), sk = 'lvP_' + secret, S = null, at = 0, N = 0, P = lget(sk) || { id: rid(8) }, form = { team: null, name: P.name || '', no: P.no || '' }, err = '', last = '', sel = null, selQ = '', t0 = 0, sent = null, tapped = null;
    function top() { return '<div class="top"><img src="../assets/lockup-horizontal.png" alt="مهرجان OCT السينمائي"><span class="net"><i class="dot' + (N && live() ? ' on' : '') + '"></i>' + (N && live() ? 'متصل' : 'بيتوصل…') + '</span></div>'; }
    if (!/^[\w-]{12,}$/.test(secret)) { $app.innerHTML = '<div class="ph">' + '<div class="card ctr"><p class="big">امسح الـQR اللي على الشاشة</p><p class="sub">اللينك ده ناقص. افتح الكاميرا ووجّهها على الشاشة الكبيرة.</p></div></div>'; return; }
    lset(sk, P);
    function live() { return S && Date.now() - at < 12000; }
    function mine() { if (!S) return -1; for (var i = 0; i < S.t.length; i++) if (S.t[i].ids.indexOf(P.id) >= 0) return i; return -1; }
    var ch = Channel(secret, 'p', function (m) {
      if (m.k === 'full' && m.id === P.id) { P.want = null; lset(sk, P); err = 'الفريق ده كمل. اختار فريق تاني.'; form.team = null; draw(true); return; }
      if (m.k !== 'st' || (S && m.s.ep === S.ep && m.s.n < S.n)) return;
      var q0 = S && S.q && S.q.id + S.q.go, ph0 = S && S.ph; S = m.s; at = Date.now();
      if (S.q && S.q.id + S.q.go !== q0) { sel = null; sent = null; tapped = null; t0 = 0; }
      if (S.q && S.ph === 'open' && !t0) t0 = Date.now() - (S.q.el || 0);
      if (S.ph === 'open' && ph0 !== 'open') try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
      if (P.want != null && mine() >= 0) { P.want = null; lset(sk, P); }
      if (sent && S.t[mine()] && S.t[mine()].a) sent.done = 1;
      draw();
    }, function (n) { N = n; if (n) ch.send({ k: 'hi', id: P.id }); draw(true); });
    // everything is repeated until the screen shows it arrived
    setInterval(function () {
      if (!live()) { draw(); if (N) ch.send({ k: 'hi', id: P.id }); return; }
      if (P.want != null && mine() < 0) ch.send({ k: 'reg', id: P.id, name: P.name, no: P.no, team: P.want });
      if (sent && !sent.done && (S.ph === 'open' || S.ph === 'shut') && S.q && S.q.id === sent.q) ch.send({ k: 'ans', id: P.id, q: sent.q, v: sent.v, ms: sent.ms });
      draw();
    }, 900);
    function draw(force) {
      var me = mine(), q = S && S.q, left = q && t0 && S.ph === 'open' ? Math.max(0, q.T - (Date.now() - t0) / 1000) : 0;
      var b = $('.bar b'); if (b && q) b.style.transform = 'scaleX(' + (S.ph === 'open' ? left / q.T : 0) + ')';
      var key = JSON.stringify([!!live(), N > 0, me, S && [S.ep, S.ph, S.r, S.t, q && q.id, q && q.go], sel, sent && sent.done, err, form.team, tapped, P.want]);
      if (!force && key === last) return; if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.id !== 'nm0' && !force && me >= 0) return; last = key;
      var h = '<div class="ph">' + top();
      if (!S) { $app.innerHTML = h + '<div class="card ctr push" style="margin-bottom:auto"><p class="big">ثانية واحدة…</p><p class="sub">بنوصّلك بالشاشة الكبيرة. سيب الصفحة مفتوحة.</p></div></div>'; return; }
      if (me < 0) { reg(h); return; }
      var T = S.t[me], cap = T.cap === P.id, tn = '<b style="color:var(--gold)">' + esc(T.n) + '</b>';
      h += '<div class="top" style="font-weight:700"><span>' + tn + '</span><span class="osw" style="font-size:24px;color:var(--gold)">' + T.s + '</span></div>';
      if (q && (S.ph === 'read' || S.ph === 'open' || S.ph === 'shut' || S.ph === 'show')) h += question(q, T, cap); else h += lobby(T, cap, me);
      $app.innerHTML = h + '</div>'; bind(q, cap, me);
    }
    function reg(h) {
      var ae = document.activeElement, foc = ae && ae.id;
      h += '<div class="card"><p class="ru" style="font-size:28px;color:var(--gold)">سجّل واختار فريقك</p>' + (P.want != null ? '<p class="big">بنسجّلك…</p>' : '<label for="nm0">اسمك</label><input id="nm0" maxlength="40" autocomplete="name" value="' + esc(form.name) + '"><label for="no0">الرقم الوظيفي (اختياري)</label><input id="no0" inputmode="numeric" maxlength="12" dir="ltr" value="' + esc(form.no) + '"><label>فريقك</label><div class="pick">' + S.t.map(function (t, i) { var f = t.m.length >= LV.SEATS; return '<button data-t="' + i + '" class="' + (form.team === i ? 'on' : '') + '"' + (f ? ' disabled' : '') + '><span>' + esc(t.n) + '</span><span class="osw">' + (f ? 'كامل' : t.m.length + '/' + LV.SEATS) + '</span></button>'; }).join('') + '</div><p class="err">' + esc(err) + '</p><button class="btn" id="go" style="width:100%">سجّلني</button>') + '</div><p class="sub ctr">الاسم والرقم بيتحفظوا على لابتوب المنظمين بس، لكشف الحضور.</p></div>';
      $app.innerHTML = h; if ($('#nm0')) {
        $('#nm0').oninput = function () { form.name = this.value; }; $('#no0').oninput = function () { form.no = this.value; };
        if (foc && $('#' + foc) && ae.tagName === 'INPUT') { var x = $('#' + foc); x.focus(); try { x.setSelectionRange(99, 99); } catch (e) {} }
        all('[data-t]').forEach(function (b) { b.onclick = function () { form.team = +b.dataset.t; err = ''; draw(true); }; });
        $('#go').onclick = function () { if (form.name.trim().length < 2) err = 'اكتب اسمك الأول.'; else if (form.team == null) err = 'اختار فريقك.'; else { P.name = form.name.trim(); P.no = form.no.trim(); P.want = form.team; lset(sk, P); err = ''; ch.send({ k: 'reg', id: P.id, name: P.name, no: P.no, team: P.want }); } draw(true); };
      }
    }
    function lobby(T, cap, me) {
      var end = S.ph === 'final';
      return '<div class="card ctr"><p class="big">' + (end ? 'شكراً يا أبطال! 🎬' : S.ph === 'lobby' ? 'إنت معانا يا ' + esc((P.name || '').split(' ')[0]) : esc(S.r || 'استعدوا')) + '</p><p class="sub">' + (end ? 'كل يوم فيلم.. ونهايته سعيدة' : 'بُص على الشاشة الكبيرة، وسيب الصفحة دي مفتوحة.') + '</p></div>' +
        '<div class="card"><div class="mem">' + T.m.map(function (n, i) { return '<span class="' + (T.ci === i ? 'cap' : '') + '">' + (T.ci === i ? '★ ' : '') + esc(n) + '</span>'; }).join('') + '</div><p class="sub" style="margin-top:8px">' + (cap ? 'إنت الكابتن: موبايلك هو اللي بيبعت إجابة الفريق.' : 'الكابتن ★ بيبعت إجابة الفريق.') + '</p>' + (cap || end ? '' : '<button class="btn o" id="mkcap" style="width:100%;margin-top:8px">أنا هبقى الكابتن</button>') + '</div>' +
        (S.ph === 'lobby' ? '<div class="card">' + (T.m.length < LV.SEATS ? '<label for="mt">ضيف زميل من غير موبايل</label><div style="display:flex;gap:8px"><input id="mt" maxlength="40" placeholder="اسم زميلك"><button class="btn" id="mtb">ضيف</button></div>' : '<p class="sub">الفريق كمل 7. جاهزين!</p>') + (cap ? '<label for="tn">اسم الفريق</label><div style="display:flex;gap:8px"><input id="tn" maxlength="22" value="' + esc(T.n) + '"><button class="btn" id="tnb">غيّر</button></div>' : '') + '</div>' : '');
    }
    function question(q, T, cap) {
      if (selQ !== q.id + q.go) { selQ = q.id + q.go; sel = null; }
      var can = S.ph === 'open' && cap && !sent && !T.a, h = '<div class="bar"><b></b></div><p class="big" style="font-size:20px">' + esc(q.q) + '</p>', v = sent ? sent.v : sel, R = S.rv, shown = S.ph === 'show' && R;
      if (shown) { var g = T.l; h += '<div class="card ctr" style="border-color:' + (g && g.h[0] ? 'var(--ok)' : '#ff6b5e') + '"><p class="big">' + (!g ? 'ما وصلتش إجابة' : g.h[0] === g.h[1] ? 'صح! 👏' : g.h[0] ? g.h[0] + ' من ' + g.h[1] + ' صح' : 'مش دي') + (g && g.p ? ' <span class="osw" style="color:var(--gold)">+' + g.p + '</span>' : '') + '</p><p class="sub">' + esc(R.e) + '</p></div>'; }
      if (q.t === 'mcq' || q.t === 'tf') h += '<div class="opts">' + q.o.map(function (o, i) { return '<button class="op c' + (q.t === 'tf' ? (i ? 0 : 2) : i) + (v === i || (shown && R.k === i) ? ' on' : '') + (shown && R.k !== i ? ' dim' : '') + '" data-o="' + i + '"' + (can ? '' : ' disabled') + '><i>' + (q.t === 'tf' ? (i ? '✗' : '✓') : LET[i]) + '</i>' + esc(o) + '</button>'; }).join('') + '</div>';
      if (q.t === 'multi') { h += '<p class="sub">فيه ' + q.k + ' صح. الاختيار الغلط بيخصم.</p><div class="opts">' + q.o.map(function (o, i) { var on = (v || []).indexOf(i) >= 0, ok = shown && R.k.indexOf(i) >= 0; return '<button class="op cn' + (on || ok ? ' on' : '') + (shown && !ok ? ' dim' : '') + '" data-o="' + i + '"' + (can ? '' : ' disabled') + '><i>' + (on || ok ? '✓' : '') + '</i>' + esc(o) + '</button>'; }).join('') + '</div>'; }
      if (q.t === 'order') { h += '<p class="sub">' + (shown ? 'الترتيب الصح:' : 'دوس عليهم بالترتيب. دوس تاني عشان تشيل.') + '</p><div class="opts">' + q.o.map(function (o, i) { var k = shown ? R.k.indexOf(i) : (v || []).indexOf(i); return '<button class="op cn' + (k >= 0 ? ' on' : '') + '" data-o="' + i + '"' + (can ? '' : ' disabled') + '><i>' + (k >= 0 ? k + 1 : '') + '</i>' + esc(o) + '</button>'; }).join('') + '</div>'; }
      if (q.t === 'sort') { var w = shown ? R.k : (v || []); h += (shown ? '' : '<p class="sub">دوس على الحاجة، وبعدها على سلتها.</p>') + '<div class="its">' + q.o.map(function (id, i) { var z = zi(id), g = w[i]; return '<button data-it="' + i + '" class="' + (tapped === i ? 'on' : '') + '" aria-label="' + esc(z[1]) + '"' + (can ? '' : ' disabled') + '><img src="../assets/zb/it_' + id + '.png" alt="">' + (g != null ? '<em style="background:' + ZBRULES.BINS[g].c + '">' + ZBRULES.BINS[g].s + '</em>' : '') + '</button>'; }).join('') + '</div><div class="bins">' + ZBRULES.BINS.map(function (z, i) { return '<button data-bin="' + i + '" style="background:' + z.c + '"' + (can ? '' : ' disabled') + '>' + z.s + '</button>'; }).join('') + '</div>'; }
      if (S.ph === 'read') h += '<p class="big ctr push">اقروا السؤال… هنبدأ دلوقتي</p>';
      else if (S.ph === 'open' || S.ph === 'shut') {
        if (T.a || (sent && sent.done)) h += '<p class="big ctr push">الإجابة وصلت ✓</p>';
        else if (sent) h += '<p class="big ctr push">بنبعت…</p>';
        else if (S.ph === 'shut') h += '<p class="big ctr push">الوقت خلص</p>';
        else if (cap) h += '<button class="btn push" id="send"' + (ready(q) ? '' : ' disabled') + '>ثبّت الإجابة</button>';
        else h += '<div class="card ctr push"><p class="sub">ناقشوا سوا، والكابتن ★ ' + esc(T.m[T.ci] || '') + ' يثبّت الإجابة.</p><button class="btn o" id="mkcap" style="margin-top:6px">أنا هبقى الكابتن</button></div>';
      }
      return h;
    }
    function ready(q) { return q.t === 'mcq' || q.t === 'tf' ? sel != null : q.t === 'multi' ? sel && sel.length : q.t === 'order' ? sel && sel.length === q.o.length : sel && q.o.every(function (x, i) { return sel[i] != null; }); }
    function bind(q, cap, me) {
      all('[data-o]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.o; if (q.t === 'mcq' || q.t === 'tf') sel = i; else { sel = (sel || []).slice(); var k = sel.indexOf(i); if (k >= 0) sel.splice(k, 1); else sel.push(i); } draw(true); }; });
      all('[data-it]').forEach(function (b) { b.onclick = function () { tapped = +b.dataset.it; draw(true); }; });
      all('[data-bin]').forEach(function (b) { b.onclick = function () { if (tapped == null) { toast('اختار حاجة الأول'); return; } sel = q.o.map(function (x, i) { return sel && sel[i] != null ? sel[i] : null; }); sel[tapped] = +b.dataset.bin; var n = sel.indexOf(null); tapped = n >= 0 ? n : null; draw(true); }; });
      if ($('#send')) $('#send').onclick = function () { sent = { q: q.id, v: sel, ms: Date.now() - t0, done: 0 }; ch.send({ k: 'ans', id: P.id, q: q.id, v: sel, ms: sent.ms }); draw(true); };
      if ($('#mkcap')) $('#mkcap').onclick = function () { ch.send({ k: 'cap', id: P.id }); this.disabled = true; };
      if ($('#mtb')) $('#mtb').onclick = function () { var v = $('#mt').value.trim(); if (v.length < 2) return; ch.send({ k: 'mate', id: P.id, name: v }); $('#mt').value = ''; $('#mt').blur(); toast('ضفنا ' + v); };
      if ($('#tnb')) $('#tnb').onclick = function () { ch.send({ k: 'nm', id: P.id, name: $('#tn').value }); $('#tn').blur(); };
    }
    draw(true);
  }

  // =============================================================== presenter's laptop = the big screen
  function host() {
    var BANK = lget('lvBank'), slot = null, G = null, N = 0, ch = null, steps = [], lastTick = 0, hb = {};
    function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
    function login(msg) {
      $app.innerHTML = '<div class="ph"><div class="card"><p class="ru" style="font-size:30px;color:var(--gold)">شاشة المقدّم</p><p class="sub">افتحها على اللابتوب اللي على الشاشة الكبيرة بس.</p><label for="pw">الرقم السري</label><input id="pw" type="password" inputmode="numeric" dir="ltr" autocomplete="off"><p class="err">' + esc(msg || '') + '</p><button class="btn" id="in" style="width:100%">دخول</button></div></div>';
      function go() {
        var pw = $('#pw').value.trim(); $('#in').disabled = true;
        fetch('bank.enc.json?v=1.15.0').then(function (r) { return r.json(); }).then(function (f) {
          return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']).then(function (k) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(f.salt), iterations: f.it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); })
            .then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(f.iv) }, k, b64(f.data)); }).then(function (d) { BANK = JSON.parse(new TextDecoder().decode(d)); lset('lvBank', BANK); pick(); });
        }).catch(function (e) { login(e && e.name === 'OperationError' ? 'الرقم السري غلط.' : 'مفيش نت. اتأكد من الاتصال وجرّب تاني.'); });
      }
      $('#in').onclick = go; $('#pw').onkeydown = function (e) { if (e.key === 'Enter') go(); }; $('#pw').focus();
    }
    function pick() {
      var c = function (s, t) { var g = lget('lvG_' + s); return '<button class="btn" data-s="' + s + '" style="width:100%;margin-top:10px">' + t + (g ? '<div style="font-size:14px;font-weight:700">كمّل من مكانك · ' + g.t.reduce(function (a, x) { return a + x.m.length; }, 0) + ' متسجلين</div>' : '') + '</button>'; };
      $app.innerHTML = '<div class="ph"><div class="card"><p class="ru" style="font-size:30px;color:var(--gold)">أنهي فترة؟</p>' + c('A', 'الفترة الأولى · 10 لـ 12') + c('B', 'الفترة التانية · 1 لـ 3') + c('T', 'بروفة (ما بتأثرش على اليوم)') + '</div><p class="sub">قبل ما الناس تدخل: F11 لملء الشاشة، وعلّي صوت اللابتوب.</p></div>';
      all('[data-s]').forEach(function (b) { b.onclick = function () { start(b.dataset.s); }; });
    }
    function bk() { return BANK[slot === 'B' ? 'B' : 'A']; }
    function start(s) {
      slot = s; G = lget('lvG_' + s); var base = LV.BASE[s] || 1;
      if (!G) { G = { ep: Date.now(), n: 0, sec: rid(9), at: 0, ph: 'lobby', d: {}, res: {}, ans: {}, t: [] }; for (var i = 0; i < LV.TEAMS; i++) G.t.push({ n: 'فريق ' + (base + i), m: [], cap: '', adj: 0 }); }
      G.ep = Date.now(); if (G.ph === 'open') G.ph = 'read';
      steps = [{ k: 'lobby' }];
      bk().forEach(function (r) { steps.push({ k: 'intro', r: r }); r.qs.forEach(function (q, i) { if (q.story && (!i || r.qs[i - 1].story.name !== q.story.name)) steps.push({ k: 'story', r: r, q: q }); steps.push({ k: 'q', r: r, q: q, i: i }); }); if (r.x) steps.push({ k: 'board', r: r }); });
      steps.push({ k: 'final' });
      save(); if (!ch) { ch = Channel(G.sec, 'h', msg, function (n) { N = n; if (n) cast(); var e = $('.ctl .net'); if (e) e.innerHTML = netHtml(); }); setInterval(beat, 250); setInterval(cast, 2500); document.addEventListener('keydown', keys); }
      draw();
    }
    function st() { return steps[G.at]; }
    function save() { G.n++; lset('lvG_' + slot, G); }
    function dealt(q) { if (!G.d[q.id]) G.d[q.id] = LV.deal(q, Math.random); return G.d[q.id]; }
    function score(i) { return LV.total(G.res, i) + (G.t[i].adj || 0); }
    function cast() {
      if (!ch || !G) return; var s = st(), q = s.k === 'q' ? s.q : null, D = q && dealt(q), A = q && (G.ans[q.id] || {}), show = G.ph === 'show';
      ch.send({ k: 'st', s: { ep: G.ep, n: G.n, ph: s.k === 'q' ? G.ph : s.k, r: s.r && s.r.n,
        t: G.t.map(function (t, i) { return { n: t.n, m: t.m.map(function (x) { return x.n; }), ids: t.m.map(function (x) { return x.id; }).filter(Boolean), cap: t.cap, ci: t.m.findIndex(function (x) { return x.id && x.id === t.cap; }), s: score(i), a: q && A[i] ? 1 : 0, l: show && G.res[q.id] && A[i] ? { h: A[i].h, p: (G.res[q.id][i] || { p: 0 }).p } : null }; }),
        q: q ? { id: q.id, go: G.go || 0, t: q.t, q: q.q, o: D.pub.o, k: D.pub.k, T: G.T || q.T, el: G.ph === 'open' ? Date.now() - G.t0 : 0 } : null, rv: show && q ? { k: D.key, e: q.e } : null } });
    }
    function up() { save(); cast(); draw(); }
    function teamOf(id) { return G.t.findIndex(function (t) { return t.m.some(function (x) { return x.id && x.id === id; }); }); }
    function msg(m) {
      if (!G) return; var id = String(m.id || '').slice(0, 24), t = teamOf(id); hb[id] = Date.now();
      if (m.k === 'hi') { clearTimeout(msg.t); msg.t = setTimeout(cast, 150); return; }
      if (m.k === 'reg') { if (id.length < 8) return; var r = LV.seat(G.t, { id: id, name: m.name, no: String(m.no || ''), team: +m.team, at: Date.now() }); if (r === 'full') ch.send({ k: 'full', id: id }); else if (r === 'ok') { up(); } return; }
      if (t < 0) return;
      if (m.k === 'mate') { if (LV.seat(G.t, { name: m.name, team: t, at: Date.now() }) === 'ok') up(); }
      if (m.k === 'cap') { if (G.t[t].cap !== id) { G.t[t].cap = id; up(); } }
      if (m.k === 'nm') { var n = String(m.name || '').trim().slice(0, 22); if (n && st().k === 'lobby' && G.t[t].cap === id) { G.t[t].n = n; up(); } }
      if (m.k === 'ans') {
        var s = st(); if (s.k !== 'q' || s.q.id !== m.q || (G.ph !== 'open' && G.ph !== 'shut') || G.t[t].cap !== id) return;
        var A = G.ans[m.q] = G.ans[m.q] || {}, el = Date.now() - G.t0; if (A[t]) { cast(); return; }
        if (el > (G.T || s.q.T) * 1000 + LV.GRACE) return; put(t, m.v, LV.took(m.ms, el));
      }
    }
    function put(t, v, ms) {
      var q = st().q, D = dealt(q); if (!LV.valid(q, D.pub.o.length, v)) return; var A = G.ans[q.id] = G.ans[q.id] || {}; A[t] = { v: v, ms: ms, h: LV.hits(q, D.key, v) }; tone(660, 0, .12);
      var need = G.t.filter(function (x) { return x.m.length; }).length || LV.TEAMS; if (G.ph === 'open' && Object.keys(A).length >= need) G.ph = 'shut'; up();
    }
    function award() { var s = st(), q = s.q, A = G.ans[q.id] || {}, R = {}; G.t.forEach(function (t, i) { if (A[i]) R[i] = { p: s.r.x ? LV.points(A[i].h, A[i].ms, G.T || q.T, s.r.x) : 0 }; }); G.res[q.id] = R; }
    function go(at) { G.at = Math.max(0, Math.min(steps.length - 1, at)); var s = st(); G.T = 0; G.ph = s.k === 'q' ? (G.res[s.q.id] ? 'show' : 'read') : s.k; if (s.k === 'final') { SND.win(); confetti(); } up(); }
    function next() {
      var s = st();
      if (s.k === 'q') { if (G.ph === 'read') { G.ph = 'open'; G.t0 = Date.now(); G.go = (G.go || 0) + 1; G.ans[s.q.id] = {}; SND.open(); return up(); } if (G.ph === 'open') { G.ph = 'shut'; SND.end(); return up(); } if (G.ph === 'shut') { award(); G.ph = 'show'; SND.show(); return up(); } }
      if (G.at < steps.length - 1) go(G.at + 1);
    }
    function redo() { var s = st(); if (s.k !== 'q') return; delete G.res[s.q.id]; delete G.ans[s.q.id]; G.ph = 'read'; G.T = 0; up(); }
    function keys(e) { if ($('dialog') || /INPUT/.test((e.target || {}).tagName)) return; if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); if (Date.now() - (keys.t || 0) > 350) { keys.t = Date.now(); next(); } } if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(G.at - 1); } }
    function beat() {
      if (!G || G.ph !== 'open' || st().k !== 'q') return; var T = G.T || st().q.T, l = T - (Date.now() - G.t0) / 1000, c = $('.clk');
      if (l <= -1.5) { G.ph = 'shut'; SND.end(); up(); return; } var n = Math.max(0, Math.ceil(l)); if (n <= 5 && n > 0 && n !== lastTick) { lastTick = n; SND.tick(); }
      if (c) { $('b', c).textContent = n; c.style.setProperty('--p', Math.max(0, l / T * 100)); c.classList.toggle('hot', l <= 5); }
    }
    function netHtml() { return '<i class="dot' + (N ? ' on' : '') + '"></i>' + (N ? 'متصل · ' + Object.keys(hb).length + ' موبايل' : 'مفيش نت: دوس على الفريق وسجّل إجابته'); }
    function link() { return location.origin + location.pathname + (LOCAL && Q.get('ws') ? '?ws=' + Q.get('ws') : '') + '#' + G.sec; }
    function qr() { var x = qrcode(0, 'M'); x.addData(link()); x.make(); return x.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    function badge(b) { return '<img class="bdg" src="badges/' + b + '.webp" alt="">'; }
    function board() { var R = LV.rank(G.t, G.res), mx = Math.max(1, R[0].s); return '<div class="brd">' + R.map(function (x, i) { return '<div><s style="width:' + Math.max(0, x.s / mx * 100) + '%"></s><i class="osw">' + (i + 1) + '</i><span>' + esc(G.t[x.i].n) + '</span><b class="osw">' + x.s + '</b></div>'; }).join('') + '</div>'; }
    var POST = { nazer: '../assets/agenda/nazer.jpg', haram: '../assets/agenda/haram.jpg', zeinab: '../assets/zb/poster.jpg', hadsa: '../assets/agenda/hadsa.jpg', million: '../assets/mil/studio.jpg', warm: '../assets/lockup-primary.png' };
    function stage(s) {
      var q = s.q, h = '';
      if (s.k === 'lobby') return '<div class="lob"><div><div class="qr">' + qr() + '</div></div><div><h1 class="ru">امسح، سجّل، واختار فريقك</h1><p>7 في كل فريق. أول واحد يسجّل هو الكابتن، وموبايله بيبعت إجابات الفريق. زميلك من غير موبايل؟ ضيفه من عندك.</p><div class="lt">' + G.t.map(function (t) { return '<div><b>' + esc(t.n) + '</b><em>' + esc(t.m.map(function (x) { return x.n; }).join('، ') || 'مستنيين أبطاله…') + '</em><span class="osw">' + t.m.length + '/' + LV.SEATS + '</span></div>'; }).join('') + '</div></div></div>';
      if (s.k === 'intro') return '<div class="intro">' + (s.r.id === 'hindi' ? '' : '<img src="' + POST[s.r.id] + '" alt="">') + '<div><h1 class="ru">' + esc(s.r.n) + '</h1><p>' + esc(s.r.d) + '</p>' + (s.r.id === 'hindi' ? '<br><div class="bd">' + badge('water') + badge('land') + badge('climate') + '</div>' : '') + '</div></div>';
      if (s.k === 'story') return '<div class="story"><h2 class="ru">' + esc(q.story.name) + ' · ' + esc(q.story.title) + '</h2><p>' + esc(q.story.txt) + '</p></div>';
      if (s.k === 'board') return '<p class="h1 ru">الترتيب بعد «' + esc(s.r.n) + '»</p>' + board();
      if (s.k === 'final') { var w = G.t[LV.rank(G.t, G.res)[0].i]; return '<div class="intro" style="gap:calc(var(--u)*3)"><div class="win" style="flex:1"><img src="../assets/lockup-primary.png" alt=""><p class="mm">بطل الفترة</p><p class="nm ru">' + esc(w.n) + '</p><p class="mm">' + esc(w.m.map(function (x) { return x.n; }).join(' · ')) + '</p></div><div style="flex:1">' + board() + '</div></div>'; }
      var D = dealt(q), show = G.ph === 'show', T = G.T || q.T, K = D.key;
      h = '<div class="qh">' + badge(q.b) + '<h2>' + esc(q.q) + '</h2><div class="clk osw" style="--p:' + (G.ph === 'read' || G.ph === 'open' ? 100 : 0) + '"><b>' + (G.ph === 'read' ? T : 0) + '</b></div></div>';
      var o = show && q.t === 'order' ? K.map(function (i) { return D.pub.o[i]; }) : D.pub.o;
      if (q.t === 'sort') h += '<div class="sit">' + o.map(function (id, i) { var z = zi(id), b = ZBRULES.BINS[K[i]]; return '<div><img src="../assets/zb/it_' + id + '.png" alt="">' + z[1] + (show ? '<em style="background:' + b.c + '">' + b.s + '</em>' : '') + '</div>'; }).join('') + '</div>' + (show ? '' : '<div class="sbin">' + ZBRULES.BINS.map(function (b, i) { return '<img src="../assets/zb/bin' + i + '.png" alt="' + b.n + '">'; }).join('') + '</div>');
      else h += '<div class="so n' + o.length + '">' + o.map(function (x, i) { var y = q.t === 'multi' ? K.indexOf(i) >= 0 : q.t === 'order' ? true : K === i, c = q.t === 'mcq' ? 'c' + i : q.t === 'tf' ? (i ? 'c0' : 'c2') : 'cn'; return '<div class="op ' + c + (show ? (y ? ' yes' : ' no') : '') + '"><i>' + (q.t === 'order' ? (show ? i + 1 : '•') : q.t === 'tf' ? (i ? '✗' : '✓') : LET[i]) + '</i>' + esc(x) + '</div>'; }).join('') + '</div>';
      if (show) h += '<p class="ex">' + esc(q.e) + '</p>';
      return h;
    }
    function goText(s) { return s.k === 'lobby' ? 'يلا نبدأ' : s.k === 'q' ? { read: 'ابدأ الوقت', open: 'اقفل الوقت', shut: 'اكشف الإجابة', show: 'اللي بعده' }[G.ph] : s.k === 'final' ? '' : 'كمّل'; }
    function draw() {
      if (!G || $('dialog')) return; var s = st(), A = s.k === 'q' ? G.ans[s.q.id] || {} : {}, R = s.k === 'q' && G.ph === 'show' ? G.res[s.q.id] || {} : null;
      $app.innerHTML = '<div class="st"><div class="bulbs"></div><div class="sthead"><img src="../assets/lockup-horizontal.png" alt="مهرجان OCT السينمائي"><span class="rn ru">' + (s.r && s.k !== 'intro' ? esc(s.r.n) + (s.k === 'q' && s.r.qs.length > 1 ? ' · ' + (s.i + 1) + ' من ' + s.r.qs.length : '') + (s.r.x === 2 && s.k === 'q' ? ' · دوبل' : '') : '') + '</span><span class="mv"><img src="../assets/mars-evexia.png" alt="Mars Snacking · Evexίa"></span></div><div class="main">' + stage(s) + '</div>' +
        (s.k === 'lobby' || s.k === 'final' || s.k === 'board' ? '' : '<div class="foot">' + G.t.map(function (t, i) { return '<button class="tm' + (A[i] && G.ph !== 'read' ? ' in' : '') + '" data-tm="' + i + '"><span>' + esc(t.n) + '</span><b class="osw">' + (R ? (R[i] ? '+' + R[i].p : '0') : score(i)) + '</b></button>'; }).join('') + '</div>') +
        '<div class="bulbs"></div><div class="ctl"><button class="go" id="nx"' + (goText(s) ? '' : ' hidden') + '>' + goText(s) + '</button><button id="bk">رجوع</button>' + (s.k === 'q' ? '<button id="p30">+30 ثانية</button><button id="rd">عيد السؤال</button>' : '') + '<button id="jm">الجولات</button><button id="tms">الفرق</button><span class="sp"></span><span class="net">' + netHtml() + '</span><button id="cp">انسخ اللينك</button></div></div>';
      $('#nx').onclick = function () { this.blur(); next(); }; $('#bk').onclick = function () { go(G.at - 1); }; $('#jm').onclick = jump; $('#tms').onclick = teams;
      if ($('#p30')) { $('#p30').onclick = function () { G.T = (G.T || s.q.T) + 30; if (G.ph === 'shut') { G.ph = 'open'; } up(); }; $('#rd').onclick = redo; }
      $('#cp').onclick = function () { navigator.clipboard.writeText(link()).then(function () { toast('اللينك اتنسخ'); }, function () { prompt('اللينك', link()); }); };
      all('[data-tm]').forEach(function (b) { b.onclick = function () { manual(+b.dataset.tm); }; }); beat();
    }
    function dlg(html) { var d = document.createElement('dialog'); d.innerHTML = html + '<div class="row"><button data-x>قفل</button></div>'; document.body.appendChild(d); d.addEventListener('close', function () { d.remove(); draw(); }); $('[data-x]', d).onclick = function () { d.close(); }; d.showModal(); return d; }
    // no internet, or a phone died: type the team's answer here
    function manual(t) {
      var s = st(); if (s.k !== 'q' || G.ph === 'read') { toast('ابدأ الوقت الأول'); return; } var q = s.q, D = dealt(q), one = q.t === 'mcq' || q.t === 'tf', n = q.t === 'multi' ? q.ok.length : D.key.length, h = '<h3>إجابة ' + esc(G.t[t].n) + '</h3><p class="sub">' + (one ? 'اختار اللي الفريق رفعه:' : 'كام واحدة صح؟ (من ' + n + ')') + '</p><div class="grid">';
      if (one) h += D.pub.o.map(function (o, i) { return '<button data-v="' + i + '">' + (q.t === 'tf' ? esc(o) : LET[i]) + '</button>'; }).join(''); else for (var i = 0; i <= n; i++) h += '<button data-v="' + i + '">' + i + '</button>';
      var d = dlg(h + '<button data-v="x">من غير إجابة</button></div>');
      all('[data-v]', d).forEach(function (b) { b.onclick = function () {
        var A = G.ans[q.id] = G.ans[q.id] || {}; if (b.dataset.v === 'x') delete A[t]; else { var v = +b.dataset.v; A[t] = { v: null, ms: null, h: one ? [v === D.key ? 1 : 0, 1] : [v, n] }; }
        if (G.ph === 'show') award(); else if (G.ph === 'open' && Object.keys(A).length >= (G.t.filter(function (x) { return x.m.length; }).length || LV.TEAMS)) G.ph = 'shut'; save(); cast(); d.close();
      }; });
    }
    function jump() { var d = dlg('<h3>روح لجولة</h3><div class="grid">' + steps.map(function (s, i) { return s.k === 'intro' || s.k === 'lobby' || s.k === 'final' ? '<button data-j="' + i + '">' + (s.k === 'intro' ? esc(s.r.n) : s.k === 'lobby' ? 'التسجيل' : 'النهاية') + '</button>' : ''; }).join('') + '</div>'); all('[data-j]', d).forEach(function (b) { b.onclick = function () { d.close(); go(+b.dataset.j); }; }); }
    function teams() {
      var d = dlg('<h3>الفرق والحضور</h3>' + G.t.map(function (t, i) { return '<div class="row" style="align-items:center"><span style="flex:3">' + esc(t.n) + ' · ' + t.m.length + '/7 · ' + score(i) + '</span><button data-ad="' + i + '" data-by="-50">−50</button><button data-ad="' + i + '" data-by="50">+50</button><button data-add="' + i + '">＋ اسم</button></div>'; }).join('') + '<div class="row"><button id="csv">نزّل كشف الحضور والنتيجة</button><button id="rst">امسح الفترة وابدأ من جديد</button><button id="chs">غيّر الفترة</button></div>');
      all('[data-ad]', d).forEach(function (b) { b.onclick = function () { G.t[+b.dataset.ad].adj += +b.dataset.by; save(); cast(); d.close(); teams(); }; });
      all('[data-add]', d).forEach(function (b) { b.onclick = function () { var n = prompt('الاسم'); if (n) { var r = LV.seat(G.t, { name: n, team: +b.dataset.add, at: Date.now() }); if (r === 'full') toast('الفريق كامل'); save(); cast(); d.close(); teams(); } }; });
      $('#csv', d).onclick = csv; $('#chs', d).onclick = function () { location.reload(); };
      $('#rst', d).onclick = function () { if (confirm('هيتمسح التسجيل والنقط بتوع الفترة دي. متأكد؟')) { lset('lvG_' + slot, null); location.reload(); } };
    }
    function csv() {
      var L = [['الفترة', 'الفريق', 'الاسم', 'الرقم الوظيفي', 'وقت التسجيل', 'نقط الفريق']], nm = { A: 'الأولى', B: 'التانية', T: 'بروفة' }[slot];
      G.t.forEach(function (t, i) { t.m.forEach(function (x) { L.push([nm, t.n, x.n, x.no, x.at ? new Date(x.at).toLocaleTimeString('en-GB') : '', score(i)]); }); });
      var s = '\ufeff' + L.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@]/.test(c)) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = 'OCT Live_Attendance and Scores_Slot ' + slot + '.csv'; a.click();
    }
    function confetti() {
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; var c = document.createElement('canvas'); c.id = 'cf'; c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c); var x = c.getContext('2d'), P = [], t0 = Date.now();
      for (var i = 0; i < 160; i++) P.push([Math.random() * c.width, -Math.random() * c.height, 2 + Math.random() * 4, ['#ffd24a', '#d63a46', '#2b7fe0', '#35c878', '#fff'][i % 5], Math.random() * 6]);
      (function f() { x.clearRect(0, 0, c.width, c.height); P.forEach(function (p) { p[1] += p[2]; p[4] += .08; x.fillStyle = p[3]; x.fillRect(p[0] + Math.sin(p[4]) * 14, p[1], 9, 14 * Math.abs(Math.cos(p[4])) + 2); if (p[1] > c.height) p[1] = -20; }); if (Date.now() - t0 < 9000) requestAnimationFrame(f); else c.remove(); })();
    }
    if (BANK && BANK.A) pick(); else login();
  }
  if (HOST) host(); else phone();
})();
