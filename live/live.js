// مهرجان OCT السينمائي — live digital edition (30 Dec 2026): one laptop on the screen runs the show, phones register, answer and play.
// 12 teams: in session A teams 1–6 register and play in Safety, 7–12 in Quality. In session B they swap: the laptops hand the names over and the phones move by themselves.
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
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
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
    }).then(function (k) { key = k; if (cl) BROKERS.forEach(connect); pend.splice(0).forEach(send); });
    function net() { onNet(cl.filter(function (c) { return c.connected; }).length); }
    function connect(u) {
      var c = mqtt.connect(u, { clientId: 'octl' + rid(), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 9000, clean: true, queueQoSZero: false }); cl.push(c);
      c.on('connect', function () { c.subscribe(base + from); net(); }); c.on('close', net); c.on('error', function () {});
      c.on('message', function (tp, buf) {
        var b = new Uint8Array(buf); if (b.length < 29) return;
        crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)).then(function (d) { var m = JSON.parse(new TextDecoder().decode(d)); if (seen[m.i]) return; seen[m.i] = 1; onMsg(m); }).catch(function () {});
      });
    }
    var sw = setInterval(function () { seen = {}; }, 600000);
    function send(m) {
      if (!key) { pend = [m]; return; } m.i = rid(); var iv = crypto.getRandomValues(new Uint8Array(12));
      crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(m))).then(function (d) { var o = new Uint8Array(12 + d.byteLength); o.set(iv); o.set(new Uint8Array(d), 12); cl.forEach(function (c) { if (c.connected) c.publish(base + me, o); }); });
    }
    return { send: send, close: function () { clearInterval(sw); cl.forEach(function (c) { c.end(true); }); cl = []; } };
  }
    // an option is a text, or [text, picture]
  function lab(o) { return Array.isArray(o) ? '<img class="oi" src="' + LVG.pic(o[1]) + '" alt="">' + esc(o[0]) : esc(o); }
  function qimg(q) { return q.img && q.t !== 'spot' ? '<img class="qi" src="' + LVG.pic(q.img) + '" alt="">' : ''; }
  var QLOGO = '<span class="ql"><b>يوم ثقافة الجودة</b><small dir="ltr">MARS • QUALITY CULTURE DAY • 2026</small></span>', ROOM = { S: 'السيفتي', Q: 'الكواليتي' };
  function skin(r) { document.body.classList.toggle('q', r === 'Q'); document.title = r === 'Q' ? 'يوم ثقافة الجودة 2026' : 'مهرجان OCT السينمائي · النسخة اللايف'; }
  var EMO = ['👏', '😂', '🔥', '😱', '❤️'], GAME = { race: 1, river: 1, quest: 1, power: 1, path: 1, sort: 1, spot: 1, erase: 1, bins: 1 }, FIN = { power: 1, path: 1, sort: 1 };
  function other(i) { return LV.SES.A.indexOf(i) >= 0 ? 'A' : 'B'; }

  // =============================================================== phone
  function phone() {
    var secret = location.hash.slice(1), sk = 'lvP_' + secret, S = null, at = 0, N = 0, P = lget(sk) || { id: rid(8) }, me8 = P.id.slice(0, 8), form = { team: null, name: P.name || '', no: P.no || '' }, err = '', last = '', sel = null, selQ = '', t0 = 0, sent = null, gm = null, emo = 0;
    function top() { return '<div class="top">' + (S && S.rm === 'Q' ? QLOGO : '<img src="../assets/lockup-horizontal.png" alt="مهرجان OCT السينمائي">') + '<span class="net"><i class="dot' + (N && live() ? ' on' : '') + '"></i>' + (N && live() ? 'متصل' : 'بيتوصل…') + '</span></div>'; }
    if (!/^[\w-]{12,}$/.test(secret)) { $app.innerHTML = '<div class="ph"><div class="card ctr"><p class="big">امسح الـQR اللي على الشاشة</p><p class="sub">اللينك ده ناقص. افتح الكاميرا ووجّهها على الشاشة الكبيرة.</p></div></div>'; return; }
    lset(sk, P);
    function live() { return S && Date.now() - at < 12000; }
    function mine() { if (!S) return -1; for (var i = 0; i < S.t.length; i++) if (S.t[i].ids.indexOf(me8) >= 0) return i; return -1; }
    function el() { return S && S.q && S.q.pz ? S.q.el : Date.now() - t0; }
    function qk() { return S && S.q ? S.q.id + '|' + S.q.go : ''; }
    function here(i) { return !S.ses || (S.act || [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]][S.ses === 'A' ? 0 : 1]).indexOf(i) >= 0; }
    // session B: this team now plays in the other room. Same person, same id, the other laptop already has the name
    function hop() { var i = mine(); if (i < 0 || S.ses !== 'B' || here(i) || !S.o || S.o === secret || hop.on) return; hop.on = 1; var k = 'lvP_' + S.o, o = lget(k); if (!o || !o.name) lset(k, { id: P.id, name: P.name, no: P.no, want: i, kn: 1 }); location.hash = S.o; location.reload(); }
    // the same person in the other room: one scan is enough, no typing (same day, same kind of game)
    function known() { var m = lget('lvMe'); if (P.name || P.want != null || !m || !S || m.g !== S.g || m.d !== new Date().toDateString()) return; P.name = form.name = m.name; P.no = form.no = m.no; P.want = m.team; P.kn = 1; lset(sk, P); ch.send({ k: 'reg', id: P.id, name: P.name, no: P.no, team: P.want, kn: 1 }); }
    var ch = Channel(secret, 'p', function (m) {
      if (m.k === 'full' && m.id === P.id) { P.want = null; lset(sk, P); P.kn = 0; lset(sk, P); err = m.w === 1 ? 'الفريق ده بيسجّل في الأوضة التانية.' : m.w === 2 ? 'الرقم ده مش متسجّل من الفترة الأولى. راجع الرقم، أو خلّي زميل من فريقك يضيفك من موبايله.' : 'الفريق ده كمل. اختار فريق تاني.'; form.team = null; draw(true); return; }
      if (m.k !== 'st' || (S && m.s.ep === S.ep && m.s.n < S.n)) return;
      var k0 = qk(), ph0 = S && S.ph; S = m.s; at = Date.now(); skin(S.rm); known();
      if (qk() !== k0) { sel = null; sent = null; t0 = 0; }
      if (S.q && S.ph === 'open') { var t = Date.now() - (S.q.el || 0); if (!t0 || Math.abs(t - t0) > 2500) t0 = t; }
      if (S.ph === 'open' && (ph0 !== 'open' || qk() !== k0)) try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
      var i = mine(); if (P.want != null && i >= 0) { P.want = null; lset(sk, P); } if (i >= 0 && P.name && known.t !== i) { known.t = i; lset('lvMe', { name: P.name, no: P.no, team: i, g: S.g, d: new Date().toDateString() }); }
      if (sent && S.q) { if (LV.MODE[S.q.t] === 'cap' ? S.t[i] && S.t[i].a : S.q.t === 'buzz' ? !S.q.bz || S.q.bz.id !== me8 : (S.q.ak || []).indexOf(me8) >= 0) sent.done = 1; if (S.q.t === 'buzz' && sent.done && S.ph === 'open') sent = sel = null; }   // the buzzer may come back to this phone
      hop(); draw();
    }, function (n) { N = n; if (n) ch.send({ k: 'hi', id: P.id }); draw(true); });
    function push() { if (sent) ch.send({ k: 'ans', id: P.id, q: sent.q, g: sent.g, v: sent.v, ms: sent.ms }); }
    function answer(v) { if (!S.q) return; sent = { q: S.q.id, g: S.q.go, v: v, ms: el(), done: 0 }; push(); draw(true); }
    // everything is repeated until the screen shows it arrived
    setInterval(function () {
      if (!live()) { draw(); if (N) ch.send({ k: 'hi', id: P.id }); return; }
      if (P.want != null && mine() < 0) ch.send({ k: 'reg', id: P.id, name: P.name, no: P.no, team: P.want, kn: P.kn ? 1 : 0 });
      if (S.ph === 'open' || S.ph === 'shut') { if (sent && !sent.done && S.q && S.q.id === sent.q && S.q.t !== 'quest') push(); if (gm && gm.v && gm.n < 3) { gm.n++; ch.send({ k: gm.k, id: P.id, q: gm.q, g: gm.g, v: gm.v, ms: gm.ms }); } }
      draw();
    }, 900);
    setInterval(function () { if (live() && mine() >= 0) ch.send({ k: 'hb', id: P.id }); }, 8000);
    function unmount() { if (gm) { gm.stop(); gm = null; } }
    function mount(q, cap) {
      var g = { key: qk() + (q.t === 'quest' ? '' : cap), q: q.id, g: q.go, k: LV.MODE[q.t] === 'cap' ? 'drf' : 'ind', v: null, n: 9, ms: 0, stop: function () {} }; gm = g;
      var r = LVG[q.t]($('#gm'), q, { el: el, me: me8, cap: function () { ch.send({ k: 'cap', id: P.id }); }, put: function (v, fin) { if (gm !== g) return; if (q.t === 'quest') { ch.send({ k: 'bx', id: P.id, q: q.id, g: q.go, b: v.b, v: v.v, ms: el() }); return; } var now = Date.now(); g.v = v; g.ms = el(); g.n = 0; if (fin || now - (g.at || 0) > 900) { g.at = now; ch.send({ k: g.k, id: P.id, q: g.q, g: g.g, v: v, ms: g.ms }); } } }, cap, S.t[mine()]); g.stop = r.stop || r; g.up = r.up; if (g.up) g.up(S.t[mine()]);
    }
    function draw(force) {
      var me = mine(), q = S && S.q, T = me >= 0 && S.t[me], cap = T && T.cap === me8, on = q && S.ph === 'open' && T && here(me), b = $('.bar b');
      if (b && q) b.style.transform = 'scaleX(' + (S.ph === 'open' && t0 ? Math.max(0, 1 - el() / 1000 / q.T) : 0) + ')';
      if (on && GAME[q.t] && !(LV.MODE[q.t] === 'cap' && T.a)) {   // the game keeps its own screen; the show's updates must not redraw it
        if (gm && gm.key === qk() + (q.t === 'quest' ? '' : cap) && $('#gm')) { if (gm.up) gm.up(T); return; } unmount(); last = '';
        $app.innerHTML = '<div class="ph g_' + q.t + '"><div class="bar"><b></b></div><p class="big" style="font-size:18px">' + esc(q.q) + '</p>' + (q.d ? '<p class="sub">' + esc(q.d) + '</p>' : '') + '<div id="gm"></div>' + (FIN[q.t] && cap ? '<button class="btn push" id="fin">خلصنا، ثبّتها</button>' : '') + '</div>';
        mount(q, cap); if ($('#fin')) $('#fin').onclick = function () { var v = gm && (gm.v || S.t[mine()].dv); if (q.t === 'power' && !v) toast('اقلب مفتاح الأول'); else if (!v || v.indexOf(null) >= 0) toast('لسه فيه مكان فاضي'); else answer(v); }; return;
      }
      unmount();
      var key = JSON.stringify([!!live(), N > 0, me, S && [S.ep, S.ph, S.ses, S.r, S.t, q && [q.id, q.go, q.bz, q.out, q.pz]], sel, sent && [sent.done, sent.v], err, form, P.want]), ae = document.activeElement;
      if (!force && (key === last || (ae && ae.tagName === 'INPUT' && me >= 0))) return; last = key;
      var h = '<div class="ph">' + top();
      if (!S) { $app.innerHTML = h + '<div class="card ctr push" style="margin-bottom:auto"><p class="big">ثانية واحدة…</p><p class="sub">بنوصّلك بالشاشة الكبيرة. سيب الصفحة مفتوحة.</p></div></div>'; return; }
      if (me < 0) { reg(h); return; }
      h += '<div class="top" style="font-weight:700"><b style="color:var(--gold)">' + esc(T.n) + '</b><span class="osw" style="font-size:24px;color:var(--gold)">' + T.s + '</span></div>';
      if (S.ses && !here(me)) h += away(me, T); else if (q) h += question(q, T, cap, me); else h += lobby(T, cap);
      $app.innerHTML = h + '</div>'; bind(q);
    }
    function reg(h) {
      var ae = document.activeElement, foc = ae && ae.id, grp = function (s, t) { return '<p class="gl">' + t + '</p>' + (S.act || LV.SES[s]).map(function (i) { var t = S.t[i], f = t.m.length >= LV.SEATS; return '<button data-t="' + i + '" class="' + (form.team === i ? 'on' : '') + '"' + (f ? ' disabled' : '') + '><span>' + esc(t.n) + '</span><span class="osw">' + (f ? 'كامل' : t.m.length + '/' + LV.SEATS) + '</span></button>'; }).join(''); };
      h += '<div class="card"><p class="ru" style="font-size:28px;color:var(--gold)">' + (S.cl ? 'ارجع لفريقك' : 'سجّل واختار فريقك') + '</p>' + (S.cl && P.want == null ? '<p class="sub">التسجيل كان في الفترة الأولى. اكتب نفس الرقم اللي سجّلت بيه.</p>' : '') + (P.want != null ? '<p class="big">بنسجّلك…</p>' : '<label for="nm0">اسمك</label><input id="nm0" maxlength="40" autocomplete="name" value="' + esc(form.name) + '"><label for="no0">رقم موبايلك</label><input id="no0" type="tel" inputmode="tel" autocomplete="tel" maxlength="17" dir="ltr" placeholder="01xxxxxxxxx" value="' + esc(form.no) + '">' + (S.cl ? '' : '<label>فريقك</label><div class="pick">' + (S.act ? grp('A', 'فرق أوضة ' + ROOM[S.rm === 'Q' ? 'Q' : 'S']) : grp('A', 'سيفتي 10 لـ 12') + grp('B', 'كواليتي 10 لـ 12')) + '</div>') + '<p class="err" role="alert">' + esc(err) + '</p><button class="btn" id="go" style="width:100%">سجّلني</button>') + '</div><p class="sub ctr">رقمك بيتحفظ على لابتوب المنظمين بس، ومش بيظهر لحد تاني.</p></div>';
      $app.innerHTML = h; if (!$('#nm0')) return;
      $('#nm0').oninput = function () { form.name = this.value; }; $('#no0').oninput = function () { form.no = this.value; };
      if (foc && $('#' + foc) && ae.tagName === 'INPUT') { var x = $('#' + foc); x.focus(); try { x.setSelectionRange(99, 99); } catch (e) {} }
      all('[data-t]').forEach(function (b) { b.onclick = function () { form.team = +b.dataset.t; err = ''; draw(true); }; });
      $('#go').onclick = function () { var no = LV.mobile(form.no); if (form.name.trim().length < 2) err = 'اكتب اسمك الأول.'; else if (!no) err = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.'; else if (form.team == null && !S.cl) err = 'اختار فريقك.'; else { P.name = form.name.trim(); P.no = no; P.want = S.cl ? S.act[0] : form.team; lset(sk, P); err = ''; ch.send({ k: 'reg', id: P.id, name: P.name, no: no, team: P.want }); } draw(true); };
    }
    function away(me, T) { if (S.ses === 'A' && P.kn) return '<div class="card ctr"><p class="big">أهلاً في أوضة ' + ROOM[S.rm === 'Q' ? 'Q' : 'S'] + '</p><p class="sub">إنتوا متسجلين خلاص. استنوا الفترة التانية تبدأ، والشاشة دي هتفتح لوحدها.</p></div>' + crew(T); return '<div class="card ctr"><p class="big">دلوقتي فريقكم مع ' + ROOM[S.rm === 'Q' ? 'S' : 'Q'] + '</p><p class="sub">' + 'امسح الـQR اللي على شاشة ' + (S.rm === 'Q' ? 'السيفتي' : 'الكواليتي') + '، وهتدخل باسمك وفريقك على طول. نتيجتكم هنا محفوظة.' + '</p></div>' + crew(T); }
    function crew(T) { return '<div class="card"><div class="mem">' + T.m.map(function (n, i) { return '<span class="' + (T.ci === i ? 'cap' : '') + '">' + (T.ci === i ? '★ ' : '') + esc(n) + '</span>'; }).join('') + '</div></div>'; }
    function lobby(T, cap) {
      var end = S.ph === 'final' || S.ph === 'day', first = esc((P.name || '').split(' ')[0]);
      return '<div class="card ctr"><p class="big">' + (end ? 'شكراً يا أبطال! 🎬' : S.ph === 'lobby' ? 'إنت معانا يا ' + first : esc(S.r || 'استعدوا')) + '</p><p class="sub">' + (end ? (S.rm === 'Q' ? 'الجودة شغلتنا كلنا' : 'كل يوم فيلم.. ونهايته سعيدة') : S.ph === 'lobby' ? 'بُص على الشاشة الكبيرة، وسيب الصفحة دي مفتوحة.' : esc(S.rd || 'بُص على الشاشة الكبيرة.')) + '</p></div>' +
        (S.ph === 'lobby' ? '' : '<div class="card ctr"><p class="sub">ابعت على الشاشة الكبيرة:</p><div class="emo">' + EMO.map(function (e, i) { return '<button data-e="' + i + '">' + e + '</button>'; }).join('') + '</div></div>') + crew(T) +
        '<p class="sub ctr">' + (cap ? 'إنت الكابتن ★: في أسئلة الفريق، موبايلك هو اللي بيثبّت الإجابة.' : 'الكابتن ★ بيثبّت إجابة الفريق في أسئلة الفريق.') + '</p>' + (cap || end ? '' : '<button class="btn o" id="mkcap" style="width:100%">أنا هبقى الكابتن</button>') +
        (S.ph === 'lobby' ? '<div class="card">' + (T.m.length < LV.SEATS ? '<label for="mt">ضيف زميل من غير موبايل</label><input id="mt" maxlength="40" placeholder="اسم زميلك"><div style="display:flex;gap:8px;margin-top:8px"><input id="mp" type="tel" dir="ltr" maxlength="17" placeholder="رقمه (لو معاه)" aria-label="رقم زميلك"><button class="btn" id="mtb">ضيف</button></div>' : '<p class="sub">الفريق كمل 7. جاهزين!</p>') + (cap ? '<label for="tn">اسم الفريق</label><div style="display:flex;gap:8px"><input id="tn" maxlength="22" value="' + esc(T.n) + '"><button class="btn" id="tnb">غيّر</button></div>' : '') + '</div>' : '');
    }
    function result(q, T) {
      var g = T.l, R = S.rv, t = 'ما وصلتش إجابة', ok = g && g.h && g.h[0];
      if (g) t = q.t === 'spot' ? 'لقيتوا ' + g.h[0] + ' من ' + g.h[1] : LV.RUN[q.t] ? 'متوسط فريقكم ' + g.avg + ' ✓' : q.t === 'vote' ? g.h[0] + ' من ' + g.h[1] + ' صوّتوا صح' : q.t === 'river' ? (g.h[1] === 1 ? 'عدّيتوا! 👏' : 'وصّلتوا ' + g.h[0] + ' من 6') : q.t === 'power' ? g.h[0] + ' من ' + g.h[1] + ' نقطة' : q.t === 'quest' ? (g.h[0] === 3 ? 'فتحتوا الكنز! 👑' : 'فتحتوا ' + g.h[0] + ' من 3 صناديق') : g.h[0] === g.h[1] ? 'صح! 👏' : g.h[0] ? g.h[0] + ' من ' + g.h[1] + ' صح' : 'مش دي';
      return '<div class="card ctr" style="border-color:' + (ok ? 'var(--ok)' : '#ff6b5e') + '"><p class="big">' + t + (g && g.p ? ' <span class="osw" style="color:var(--gold)">+' + g.p + '</span>' : '') + '</p><p class="sub">' + esc(R.e) + '</p></div>';
    }
    function question(q, T, cap, me) {
      if (selQ !== qk()) { selQ = qk(); sel = null; }
      var open = S.ph === 'open', shown = S.ph === 'show' && S.rv, R = S.rv, v = sent ? sent.v : sel, h = '<div class="bar"><b></b></div><p class="big" style="font-size:20px">' + esc(q.q) + '</p>' + (q.t === 'buzz' && S.ph === 'open' && !(q.bz && q.bz.id === me8) ? '' : qimg(q)), bz = q.bz, mineBz = bz && bz.id === me8, got = T.a || (sent && sent.done);
      if (shown) h += result(q, T);
      if (GAME[q.t]) return h + (shown ? '' : '<p class="big ctr push">' + (got ? 'وصلت ✓ بُص على الشاشة' : 'الوقت خلص. بُص على الشاشة') + '</p>');
      if (q.t === 'buzz' && open && !mineBz) {
        if (bz) return h + '<div class="card ctr"><p class="big">' + (bz.t === me ? esc(bz.n) + ' من فريقكم بيجاوب!' : esc(S.t[bz.t].n) + ' بيجاوبوا…') + '</p><p class="sub">' + (bz.t === me ? 'همسوله بالإجابة.' : 'لو غلطوا البازر هيفتح تاني.') + '</p></div>';
        if (q.out.indexOf(me) >= 0) return h + '<div class="card ctr"><p class="big">راحت عليكم المرة دي</p><p class="sub">لو باقي الفرق غلطت، البازر هيرجع لكم.</p></div>';
        return h + '<button class="bzr" id="bz"' + (q.pz ? ' disabled' : '') + '>أنا عارف!</button><p class="sub ctr">اللي يدوس الأول يجاوب. لو غلط، البازر بيفتح تاني للباقيين.</p>';
      }
      var gone = function (i) { return (q.no || []).indexOf(i) >= 0; }, can = open && !sent && (q.t === 'vote' ? 1 : q.t === 'buzz' ? mineBz : cap && !T.a), keep = T.hf;
      if (q.t === 'buzz' && mineBz) h += '<p class="big ctr" style="color:var(--gold)">إنت الأول! جاوب بسرعة</p>';
      if (q.t === 'mcq' || q.t === 'vote' || q.t === 'buzz') h += '<div class="opts">' + q.o.map(function (o, i) { return keep && keep.indexOf(i) < 0 ? '' : '<button class="op c' + (q.t === 'vote' ? (i ? 0 : 2) : i) + (v === i || (shown && R.k === i) ? ' on' : '') + (shown && R.k !== i || gone(i) ? ' dim' : '') + '" data-o="' + i + '"' + (can && !gone(i) ? '' : ' disabled') + '><i>' + (q.t === 'vote' ? (i ? '✗' : '✓') : LET[i]) + '</i>' + lab(o) + '</button>'; }).join('') + '</div>';
      if (q.t === 'multi') h += '<p class="sub">فيه ' + q.k + ' صح. الاختيار الغلط بيخصم.</p><div class="opts">' + q.o.map(function (o, i) { var on = (v || []).indexOf(i) >= 0, ok = shown && R.k.indexOf(i) >= 0; return '<button class="op cn' + (on || ok ? ' on' : '') + (shown && !ok ? ' dim' : '') + '" data-o="' + i + '"' + (can ? '' : ' disabled') + '><i>' + (on || ok ? '✓' : '') + '</i>' + esc(o) + '</button>'; }).join('') + '</div>';
      if (q.t === 'order') h += '<p class="sub">' + (shown ? 'الترتيب الصح:' : 'دوس عليهم بالترتيب. دوس تاني عشان تشيل.') + '</p><div class="opts">' + q.o.map(function (o, i) { var k = shown ? R.k.indexOf(i) : (v || []).indexOf(i); return '<button class="op cn' + (k >= 0 ? ' on' : '') + '" data-o="' + i + '"' + (can ? '' : ' disabled') + '><i>' + (k >= 0 ? k + 1 : '') + '</i>' + esc(o) + '</button>'; }).join('') + '</div>';
      if (shown) return h;
      if (got) h += '<p class="big ctr push">' + (q.t === 'vote' ? 'صوتك وصل ✓' : 'الإجابة وصلت ✓') + '</p>'; else if (sent) h += '<p class="big ctr push">بنبعت…</p>'; else if (!open) h += '<p class="big ctr push">الوقت خلص</p>';
      else if (q.t === 'vote' || q.t === 'buzz') h += q.t === 'vote' ? '<p class="sub ctr">صوّت بنفسك: كل صوت صح في الفريق بيزوّد النقط.</p>' : '';
      else if (cap) h += (q.half && !T.hu && q.o.length > 2 ? '<button class="btn o push" id="hlf">50:50 (مرة واحدة بس)</button>' : '<span class="push"></span>') + '<button class="btn" id="send"' + (ready(q) ? '' : ' disabled') + '>ثبّت الإجابة</button>';
      else h += '<div class="card ctr push"><p class="sub">ناقشوا سوا، والكابتن ★ ' + esc(T.m[T.ci] || '') + ' يثبّت الإجابة.</p><button class="btn o" id="mkcap" style="margin-top:6px">أنا هبقى الكابتن</button></div>';
      return h;
    }
    function ready(q) { return q.t === 'mcq' ? sel != null : q.t === 'multi' ? sel && sel.length : sel && sel.length === q.o.length; }
    function bind(q) {
      all('[data-o]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.o; if (q.t === 'vote' || q.t === 'buzz') return answer(i); if (q.t === 'mcq') sel = i; else { sel = (sel || []).slice(); var k = sel.indexOf(i); if (k >= 0) sel.splice(k, 1); else sel.push(i); } draw(true); }; });
      all('[data-e]').forEach(function (b) { b.onclick = function () { if (Date.now() - emo < 1200) return; emo = Date.now(); ch.send({ k: 'em', id: P.id, e: +b.dataset.e }); b.classList.add('hit'); setTimeout(function () { b.classList.remove('hit'); }, 400); }; });
      if ($('#bz')) $('#bz').onpointerdown = function () { this.disabled = true; this.textContent = '…'; ch.send({ k: 'bz', id: P.id, q: S.q.id, g: S.q.go, r: S.q.out.length, ms: el() }); setTimeout(function () { last = ''; }, 1500); };
      if ($('#send')) $('#send').onclick = function () { answer(sel); };
      if ($('#hlf')) $('#hlf').onclick = function () { this.disabled = true; sel = null; ch.send({ k: 'half', id: P.id, q: S.q.id }); };
      if ($('#mkcap')) $('#mkcap').onclick = function () { ch.send({ k: 'cap', id: P.id }); this.disabled = true; };
      if ($('#mtb')) $('#mtb').onclick = function () { var v = $('#mt').value.trim(), n = $('#mp').value.trim(); if (v.length < 2) return; if (n && !LV.mobile(n)) { toast('الرقم مش مظبوط'); return; } ch.send({ k: 'mate', id: P.id, name: v, no: n }); $('#mt').value = $('#mp').value = ''; document.activeElement.blur(); toast('ضفنا ' + v); };
      if ($('#tnb')) $('#tnb').onclick = function () { ch.send({ k: 'nm', id: P.id, name: $('#tn').value }); $('#tn').blur(); };
    }
    draw(true);
  }

  // =============================================================== presenter's laptop = the big screen
  function host() {
    var BANK = lget('lvBank4'), room = Q.get('room') === 'q' ? 'Q' : lget('lvRoom') || 'S', HL = null, PEER = null, game = null, ses = 'A', G = null, N = 0, ch = null, steps = [], lastTick = 0, hb = {}, FM = null, press = null, BOT = {}, QS = '', saveT = 0, castT = 0, MED = {}, SESN = { SA: 'الفترة الأولى · 10 لـ 12 · فرق 1 لـ 6', SB: 'الفترة التانية · 1 لـ 3 · فرق 7 لـ 12', QA: 'الفترة الأولى · 10 لـ 12 · فرق 7 لـ 12', QB: 'الفترة التانية · 1 لـ 3 · فرق 1 لـ 6' };
    function gk(g) { return 'lvG3_' + (room === 'Q' ? 'Q' : '') + g; }   // each room keeps its own game
    function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
    function login(msg) {
      $app.innerHTML = '<div class="ph"><div class="card"><p class="ru" style="font-size:30px;color:var(--gold)">شاشة المقدّم</p><p class="sub">افتحها على اللابتوب اللي على الشاشة الكبيرة بس.</p><label for="pw">الرقم السري</label><input id="pw" type="password" inputmode="numeric" dir="ltr" autocomplete="off"><p class="err">' + esc(msg || '') + '</p><button class="btn" id="in" style="width:100%">دخول</button></div></div>';
      function go() {
        var pw = $('#pw').value.trim(); $('#in').disabled = true;
        fetch('bank.enc.json?v=1.19.1').then(function (r) { return r.json(); }).then(function (f) {
          return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']).then(function (k) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(f.salt), iterations: f.it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); })
            .then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(f.iv) }, k, b64(f.data)); }).then(function (d) { BANK = JSON.parse(new TextDecoder().decode(d)); lset('lvBank4', BANK); pick(); });
        }).catch(function (e) { login(e && e.name === 'OperationError' ? 'الرقم السري غلط.' : 'مفيش نت. اتأكد من الاتصال وجرّب تاني.'); });
      }
      $('#in').onclick = go; $('#pw').onkeydown = function (e) { if (e.key === 'Enter') go(); }; $('#pw').focus();
    }
    function mk() { var g = { ep: Date.now(), n: 0, sec: rid(9), pos: { A: 0, B: 0 }, ph: 'lobby', go: 0, d: {}, res: {}, ans: {}, ind: {}, dr: {}, bx: {}, half: {}, out: [], t: [] }; for (var i = 0; i < LV.TEAMS; i++) g.t.push({ n: 'فريق ' + (i + 1), m: [], cap: '', adj: 0, qs: 0 }); return g; }
    function ld(g) { var x = lget(gk(g)); if (x) while (x.t.length < LV.TEAMS) x.t.push({ n: 'فريق ' + (x.t.length + 1), m: [], cap: '', adj: 0, qs: 0 }); return x; }   // a game saved with ten teams gets the new two
    function pick() {
      skin(room); var D = ld('D'), T = ld('T'), cnt = function (g, s) { return g ? LV.now(room, s).reduce(function (a, i) { return a + g.t[i].m.length; }, 0) : 0; };
      var b = function (g, s, G0, t) { var on = G0 && (cnt(G0, s) || G0.pos[s]); return '<button class="btn" data-g="' + g + '" data-s="' + s + '" style="width:100%;margin-top:10px">' + t + (on ? '<div style="font-size:14px;font-weight:700">كمّل من مكانك · ' + cnt(G0, s) + ' متسجلين</div>' : '') + '</button>'; };
      $app.innerHTML = '<div class="ph"><div class="tabs"><button data-rm="S" class="' + (room === 'S' ? 'on' : '') + '">أوضة السيفتي</button><button data-rm="Q" class="' + (room === 'Q' ? 'on' : '') + '">أوضة الكواليتي</button></div><div class="card"><p class="ru" style="font-size:30px;color:var(--gold)">' + (room === 'Q' ? 'يوم ثقافة الجودة' : 'يوم الحفلة') + '</p><p class="sub">لابتوب لكل أوضة. التسجيل في الفترة الأولى بس. في التانية الفرق بتبدّل، والموبايلات بتنقل لوحدها.</p>' + b('D', 'A', D, SESN[room + 'A']) + b('D', 'B', D, SESN[room + 'B']) + '</div><div class="card"><p class="ru" style="font-size:30px;color:var(--gold)">بروفة</p><p class="sub">جرّب براحتك، ما بتأثرش على اليوم. زرار «خروج» تحت على الشمال في أي وقت.</p><div class="row">' + b('T', 'A', T, 'بروفة الأولى') + b('T', 'B', T, 'بروفة التانية') + '</div>' + (T ? '<button class="btn o" id="rT" style="width:100%;margin-top:10px">امسح البروفة القديمة</button>' : '') + '</div><p class="sub">قبل ما الناس تدخل: F11 لملء الشاشة، وعلّي صوت اللابتوب.</p></div>';
      all('[data-g]').forEach(function (x) { x.onclick = function () { start(x.dataset.g, x.dataset.s); }; }); if ($('#rT')) $('#rT').onclick = function () { lset(gk('T'), null); pick(); }; all('[data-rm]').forEach(function (x) { x.onclick = function () { room = x.dataset.rm; lset('lvRoom', room); pick(); }; }); media();
    }
    function media() { if (room === 'Q') { if (!media.q) { media.q = 1; (function f(o) { if (typeof o === 'string') { if (/^([hc]\d\d|i_\w+|gawdat|face|chain|water|gasket|board)$/.test(o)) new Image().src = LVG.pic(o); } else if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { f(o[k]); }); })([BANK.QA, BANK.QB]); } return; } if (media.d) return; media.d = 1; BANK.A.forEach(function (r) { r.qs.forEach(function (q) { (q.story ? q.story.sc : []).forEach(function (s) { new Image().src = 'story/' + s.img; if (!s.au || MED[s.au]) return; MED[s.au] = 'story/' + s.au; fetch('story/' + s.au).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { MED[s.au] = URL.createObjectURL(b); }).catch(function () {}); }); }); }); }
    function shut() { return ses === 'B' && !!G.rx && room !== 'Q'; }   // no new names in session B, unless the other laptop never sent its list
    // Quality, session B: registration is open again (30 Dec). A team full of names from the morning gives a free seat to whoever is really here
    var up0 = Date.now();
    function idle(i) { if (room !== 'Q' || ses !== 'B' || act().indexOf(i) < 0 || G.t[i].m.length < LV.SEATS || Date.now() - up0 < 15000) return null; var L = G.t[i].m.filter(function (x) { return !x.id || Date.now() - (hb[x.id] || 0) > 40000; }); return L.filter(function (x) { return x.id !== G.t[i].cap || !x.id; })[0] || L[0] || null; }
    function act() { return LV.now(room, ses); }
    function part() { var a = 0, t = 0; steps.forEach(function (s, i) { if (s.k !== 'q') return; var d = s.q.T + 12; t += d; if (i < G.pos[ses] || (i === G.pos[ses] && G.ph === 'show')) a += d; }); return Math.round(a / t * 100); }
    // the two laptops tell each other their scores and how far they are; each room works alone if the other is off
    function tell() { if (HL && G) { var s = st(); HL.send({ k: 'pr', ses: ses, p: part(), at: s.r ? s.r.n : s.k === 'lobby' ? 'التسجيل' : 'خلصوا', end: s.k === 'final' || s.k === 'day' ? 1 : 0, tot: G.t.map(function (t, i) { return score(i); }), nm: G.t.map(function (t) { return t.n; }), sec: G.sec, ro: LV.now(room, 'A').map(function (i) { return { i: i, cap: G.t[i].cap, m: G.t[i].m.map(function (x) { return [x.id, x.n, x.no, x.at]; }) }; }) }); } }
    function heard(m) {
      if (!G || m.k !== 'pr' || !Array.isArray(m.tot)) return; PEER = { t: Date.now(), ses: m.ses, p: +m.p || 0, at: String(m.at || ''), end: m.end, sec: /^[\w-]{12,}$/.test(m.sec) ? m.sec : '' }; var c = 0;
      // the teams that registered in the other room this morning: take over whoever is missing here
      (Array.isArray(m.ro) ? m.ro : []).forEach(function (r) {
        if (LV.now(room, 'B').indexOf(r.i) < 0 || !Array.isArray(r.m)) return; var T = G.t[r.i]; if (r.m.length && !G.rx) { G.rx = 1; c = 1; }
        r.m.forEach(function (x) { var id = String(x[0] || '').slice(0, 24), no = String(x[2] || ''), nm = String(x[1] || ''); if (G.t.some(function (t) { return t.m.some(function (y) { return (id && y.id === id) || (no && y.no === no); }); }) || (!no && T.m.some(function (y) { return y.n === nm; }))) return; if (LV.seat(G.t, { id: id, name: nm, no: no, team: r.i, at: +x[3] || 0 }) === 'ok') { if (id && id === r.cap) T.cap = id; c = 1; } });
      });
      if (m.tot.some(Boolean)) G.t.forEach(function (t, i) { var v = Math.round(+m.tot[i]) || 0; if (!t.qm && t.qs !== v) { t.qs = v; c = 1; } });
      G.t.forEach(function (t, i) { var n = String((m.nm || [])[i] || '').slice(0, 22), df = 'فريق ' + (i + 1); if (n && n !== df && t.n === df) { t.n = n; c = 1; } });
      if (c) { save(); cast(); if (st().k === 'day' || st().k === 'lobby') draw(); } net();
    }
    function peer() { var o = ROOM[room === 'Q' ? 'S' : 'Q']; if (!PEER || Date.now() - PEER.t > 25000) return o + ': مش متصل'; if (PEER.ses !== ses) return o + ': فاتح الفترة التانية'.replace('التانية', PEER.ses === 'A' ? 'الأولى' : 'التانية'); return 'إحنا ' + part() + '% · ' + o + ' ' + (PEER.end ? 'خلصوا' : PEER.p + '% (' + PEER.at + ')'); }
    function gap() { return !!PEER && Date.now() - PEER.t < 25000 && PEER.ses === ses && Math.abs(part() - (PEER.end ? 100 : PEER.p)) > 10; }
    function start(g, s) {
      game = g; ses = s; G = ld(g) || mk(); PEER = null; G.ep = Date.now(); hb = {};
      steps = [{ k: 'lobby' }]; Object.keys(G.d).forEach(function (id) { if (!G.res[id] && !(G.ans[id] && Object.keys(G.ans[id]).length)) delete G.d[id]; });   // questions not played yet follow the newest bank
      BANK[(room === 'Q' ? 'Q' : '') + s].forEach(function (r) { var L = r.id === 'erase' && r.qs[2].it; if (L) r.qs.forEach(function (q) { q.mo = L.filter(function (c) { return !q.it.some(function (x) { return x[0] === c[0]; }); }); }); });   // «إقصاء الصور»: after the first nine come the others
      BANK[(room === 'Q' ? 'Q' : '') + s].forEach(function (r) { steps.push({ k: 'intro', r: r }); r.qs.forEach(function (q, i) { if (q.story && (!i || r.qs[i - 1].story.name !== q.story.name)) steps.push({ k: 'story', r: r, q: q }); steps.push({ k: 'q', r: r, q: q, i: i }); }); r.qs.forEach(function (q) { if (q.t === 'quest') steps.push({ k: 'keys', r: r, q: q }); }); if (r.x) steps.push({ k: 'board', r: r }); });
      steps.push({ k: 'final' }); if (s === 'B') steps.push({ k: 'day' });
      G.pos[s] = Math.min(G.pos[s] || 0, steps.length - 1); var c = st();
      if (c.k !== 'q') G.ph = c.k; else if (G.res[c.q.id]) G.ph = 'show'; else if (G.ph === 'open' || G.ph === 'shut') { G.ph = 'open'; G.t0 = Date.now(); G.pz = null; G.bz = null; } else opn();
      save(); ch = Channel(G.sec, 'h', msg, function (n) { N = n; if (n) cast(); net(); }); HL = Channel(BANK.hs + '|' + g, room === 'Q' ? 'p' : 'h', heard, tell);
      if (!start.once) { start.once = 1; setInterval(beat, 250); setInterval(cast, 2500); setInterval(tell, 5000); document.addEventListener('keydown', keys); addEventListener('resize', function () { if (G) draw(); }); addEventListener('pagehide', function () { if (G) lset(gk(game), G); }); }
      draw();
    }
    function quit() { stopFilm(); clearTimeout(saveT); clearTimeout(castT); castT = 0; if (G) lset(gk(game), G); if (ch) ch.close(); if (HL) HL.close(); ch = HL = null; G = null; var c = $('#cf'); if (c) c.remove(); pick(); toast('كل حاجة محفوظة. تقدر تكمّل من نفس المكان.'); }
    function st() { return steps[G.pos[ses]]; }
    function save() { G.n++; clearTimeout(saveT); lset(gk(game), G); }
    function soon(w) { G.n++; clearTimeout(saveT); saveT = setTimeout(function () { if (G) lset(gk(game), G); }, 600); if (!castT) castT = setTimeout(function () { castT = 0; cast(); }, w || 300); }
    function dealt(q) { if (!G.d[q.id]) G.d[q.id] = LV.deal(q, Math.random); return G.d[q.id]; }
    function score(i) { return LV.total(G.res, i) + (G.t[i].adj || 0); }
    function elap() { return G.pz != null ? G.pz : Date.now() - G.t0; }
    function dur(q) { return (G.T || q.T) + (LV.RUN[q.t] ? 3 : 0); }
    function online(i) { return BOT.on && !phones(i) ? G.t[i].m.length : G.t[i].m.filter(function (x) { return x.id && Date.now() - (hb[x.id] || 0) < 26000; }).length; }
    function phones(i) { return G.t[i].m.filter(function (x) { return x.id; }).length; }
    function pool(q, i) { var I = G.ind[q.id] || {}; return Object.keys(I).filter(function (k) { return I[k].t === i; }).map(function (k) { return I[k]; }); }
    function tally(q) { var A = Object.assign({}, G.ans[q.id]); if (LV.MODE[q.t] === 'all') { act().forEach(function (i) { if (A[i] && A[i].man) return; var r = LV.team(q, dealt(q).key, pool(q, i), online(i)); if (r) A[i] = r; else delete A[i]; }); if (LV.RUN[q.t]) LV.race(A); } if (q.t === 'quest') act().forEach(function (i) { var b = (G.bx[q.id] || {})[i]; if (!A[i] && b) A[i] = { h: [b.o[0] + b.o[1] + b.o[2], 3], ms: b.ms, n: b.n }; }); if (FIN[q.t]) act().forEach(function (i) { var v = (G.dr[q.id] || {})[i]; if (!A[i] && v) A[i] = { v: v, ms: null, h: LV.hits(q, dealt(q).key, v) }; }); return A; }
    function half(i, q) { if (G.half[i] !== q.id) return null; var k = dealt(q).key; return [k, k ? 0 : 1].sort(); }
    function cast() {
      if (!ch || !G) return; var s = st(), q = s.k === 'q' ? s.q : null, D = q && dealt(q), A = q && (G.ans[q.id] || {}), show = G.ph === 'show', p = q ? Object.assign({ id: q.id, go: G.go || 0, t: q.t, q: q.q, T: dur(q), el: elap(), pz: G.pz != null ? 1 : 0, half: q.half, img: q.img, no: G.no || [], out: G.out, bz: G.bz ? { t: G.bz.t, id: G.bz.id.slice(0, 8), n: G.bz.n } : null, ak: q.t === 'vote' ? Object.keys(G.ind[q.id] || {}).map(function (x) { return x.slice(0, 8); }) : [] }, D.pub) : null;
      ch.send({ k: 'st', s: { ep: G.ep, n: G.n, ses: ses, rm: room, g: game, act: act(), cl: shut() ? 1 : 0, o: ses === 'B' && PEER && PEER.sec || undefined, ph: q ? G.ph : s.k, r: s.r && s.r.n, rd: s.k === 'intro' ? s.r.d : '',
        t: G.t.map(function (t0, i) { var gone = idle(i), t = gone ? Object.assign({}, t0, { m: t0.m.filter(function (x) { return x !== gone; }) }) : t0; return { n: t.n, m: t.m.map(function (x) { return x.n; }), ids: t.m.map(function (x) { return x.id.slice(0, 8); }).filter(Boolean), cap: t.cap.slice(0, 8), ci: t.m.findIndex(function (x) { return x.id && x.id === t.cap; }), s: score(i), a: q && A[i] ? 1 : 0, bx: q && q.t === 'quest' ? qbox(q, i).o : undefined, bl: q && q.t === 'quest' ? qbox(q, i).l : undefined, dv: q && (q.t === 'path' || q.t === 'sort') ? (A[i] && A[i].v) || (G.dr[q.id] || {})[i] : undefined, pw: q && q.t === 'power' && act().indexOf(i) >= 0 ? sw(q, i).join('') : undefined, pl: q && q.t === 'power' && act().indexOf(i) >= 0 ? LV.loads(D.key, sw(q, i)).join('') : undefined, kw: q && q.t === 'power' ? Math.round(LV.kw(D.pub.L, LV.loads(D.key, sw(q, i))) * 100) / 100 : undefined, hu: G.half[i] ? 1 : 0, hf: q ? half(i, q) : null, l: show && G.res[q.id] && G.res[q.id][i] ? { h: G.res[q.id][i].h, avg: G.res[q.id][i].avg, p: G.res[q.id][i].p } : null }; }),
        q: p, rv: show && q ? { k: GAME[q.t] ? null : D.key, e: q.e } : null } });
    }
    function qbox(q, i) { var b = G.bx[q.id] = G.bx[q.id] || {}; return b[i] = b[i] || { o: [0, 0, 0], n: 0, l: null, ms: null }; }
    function sw(q, i) { var a = (G.ans[q.id] || {})[i]; return (a && a.v) || (G.dr[q.id] || {})[i] || q.L.map(function () { return 1; }); }
    function up() { save(); cast(); draw(); }
    function teamOf(id) { return G.t.findIndex(function (t) { return t.m.some(function (x) { return x.id && x.id === id; }); }); }
    function msg(m) {
      if (!G) return; var id = String(m.id || '').slice(0, 24), t = teamOf(id), s = st(), q = s.k === 'q' && G.ph === 'open' ? s.q : null, el; hb[id] = Date.now();
      if (m.k === 'hi') { if (!castT) castT = setTimeout(function () { castT = 0; cast(); }, 150); return; }
      if (m.k === 'hb') return;
      if (m.k === 'reg') { if (id.length < 8) return; var tm = +m.team, no = LV.mobile(m.no), old = no ? G.t.findIndex(function (x) { return x.m.some(function (y) { return y.no === no; }); }) : -1;
        if (shut() && old >= 0) tm = old; else if (shut() && !m.kn) return ch.send({ k: 'full', id: id, w: 2 }); else if (act().indexOf(tm) < 0 && t < 0 && old < 0) return ch.send({ k: 'full', id: id, w: 1 });
        var free = act().indexOf(tm) >= 0 && !G.t[tm].m.some(function (x) { return x.id === id || (no && x.no === no); }) && no && idle(tm); if (free) LV.drop(G.t, tm, function (x) { return x === free; });
        var r = LV.seat(G.t, { id: id, name: m.name, no: m.no, team: tm, at: Date.now() }); if (r === 'full') ch.send({ k: 'full', id: id }); else if (r === 'ok') up(); return; }
      if (t < 0) return;
      if (m.k === 'mate' && LV.seat(G.t, { name: m.name, no: m.no, team: t, at: Date.now() }) === 'ok') up();
      if (m.k === 'cap' && G.t[t].cap !== id) { G.t[t].cap = id; up(); }
      if (m.k === 'nm') { var n = String(m.name || '').trim().slice(0, 22); if (n && s.k === 'lobby' && G.t[t].cap === id) { G.t[t].n = n; up(); } }
      if (m.k === 'em' && EMO[m.e] && s.k !== 'q') fly(EMO[m.e]);
      if (act().indexOf(t) < 0) return;
      if (s.k === 'q' && G.ph === 'shut' && m.g === G.go && elap() < dur(s.q) * 1000 + LV.GRACE && s.q.t !== 'buzz') q = s.q;   // the last answer was already on its way
      if (!q || q.id !== m.q) return; var mode = LV.MODE[q.t], D = dealt(q); el = elap();
      if (m.k === 'half' && q.half && !G.half[t] && G.t[t].cap === id && D.pub.o.length > 2) { G.half[t] = q.id; tone(990, 0, .2); return up(); }
      if (m.g !== G.go) return;
      if (m.k === 'bz' && q.t === 'buzz' && !G.bz && G.pz == null && G.out.indexOf(t) < 0) {   // presses that land within 0.35 s are compared by each phone's own clock
        var ms = LV.took(m.ms, el), P = { t: t, id: id, ms: ms, n: G.t[t].m.filter(function (x) { return x.id === id; })[0].n }; if (press) { if (ms < press.ms) press = P; return; } press = P; var go0 = G.go; setTimeout(function () { var p = press; press = null; if (G && G.go === go0 && G.ph === 'open' && !G.bz) buzzed(p); }, 350); return;
      }
      ms = LV.took(m.ms, el); if (m.k === 'bx') { if (q.t === 'quest') box(q, t, id, +m.b, m.v, ms); return; } if (!LV.valid(q, D.pub, m.v, el)) return;
      if (m.k === 'ans') {
        if (q.t === 'buzz') { if (G.bz && G.bz.id === id) settle(m.v); return; }
        if (q.t === 'vote') { var I = G.ind[q.id] = G.ind[q.id] || {}; if (!I[id]) { I[id] = { t: t, v: m.v, ms: ms }; tone(660, 0, .06, .12); full(q); } return soon(); }
        if (mode === 'cap' && G.t[t].cap === id) put(t, m.v, ms);
      }
      if (m.k === 'drf' && FIN[q.t] && G.t[t].cap === id && !(G.ans[q.id] || {})[t]) { (G.dr[q.id] = G.dr[q.id] || {})[t] = m.v; soon(80); }
      if (m.k === 'ind' && mode === 'all') { I = G.ind[q.id] = G.ind[q.id] || {}; var o = I[id]; if (o && o.v[1] && q.t === 'river') return; I[id] = { t: t, v: m.v, ms: ms }; if (q.t === 'river' && m.v[1]) { tone(880, 0, .3); full(q); } if (q.t === 'spot') full(q); soon(); }
    }
    function busy() { var a = act().filter(function (i) { return G.t[i].m.length; }); return a.length ? a : act(); }
    // everyone is done: close early
    function full(q) { if (G.ph !== 'open') return; if (q.t === 'vote' ? busy().every(function (i) { return pool(q, i).length >= Math.max(1, online(i)); }) : q.t === 'spot' ? busy().every(function (i) { var p = pool(q, i); return p.length >= Math.max(1, online(i)) && p.every(function (x) { return x.v.length === q.h.length; }); }) : busy().every(function (i) { return pool(q, i).some(function (p) { return p.v[1]; }); })) { G.ph = 'shut'; up(); } }
    function put(t, v, ms, h) {
      var q = st().q, D = dealt(q), A = G.ans[q.id] = G.ans[q.id] || {}, o = A[t]; if (o && !h) { cast(); return; }
      A[t] = { v: v, ms: ms, h: h || LV.hits(q, D.key, v) }; if (h) A[t].man = 1; tone(660, 0, .12);
      if (G.ph === 'open' && busy().every(function (i) { return A[i]; })) G.ph = 'shut'; up();
    }
    function box(q, t, id, b, v, ms) {
      var x = qbox(q, t), ok; if (!(b >= 0 && b < 3) || !Array.isArray(v) || x.o[b]) return cast(); ok = LV.opens(dealt(q).key, b, v); x.l = [id.slice(0, 8), b, ok ? 1 : 0, (x.l ? x.l[3] : 0) + 1];
      if (ok) { x.o[b] = 1; SND.show(); if (x.o[0] + x.o[1] + x.o[2] === 3) x.ms = ms; } else { x.n++; tone(220, 0, .25); }
      var g0 = G.go; if (ok && G.ph === 'open' && busy().every(function (i) { return qbox(q, i).ms != null; })) setTimeout(function () { if (G && G.ph === 'open' && G.go === g0) { G.ph = 'shut'; up(); } }, 9000); soon(80);   // leave the phones time to open the big chest
    }
    function buzzed(p) { G.pz = Date.now() - G.t0; G.bz = p; G.bz.at = Date.now(); SND.open(); up(); }
    function settle(v) {   // v = the option, or null when time ran out
      var q = st().q, D = dealt(q), b = G.bz, A = G.ans[q.id] = G.ans[q.id] || {}; if (!b) return; A[b.t] = { v: v, ms: b.ms, h: [v === D.key ? 1 : 0, 1] }; G.bz = null;
      if (v === D.key) return reveal(); G.out.push(b.t); tone(196, 0, .5); G.no = G.no || []; if (v != null && G.no.indexOf(v) < 0) G.no.push(v);
      // wrong: that choice is struck out and the buzzer opens again for everyone else, with at least 15 s, until one choice is left.
      // When every team has tried, they all come back except the last one
      G.t0 = Date.now() - Math.max(0, Math.min(G.pz, (dur(q) - 15) * 1000)); G.pz = null; lastTick = 0;
      if (D.pub.o.length - G.no.length < 2) G.ph = 'shut'; else if (busy().every(function (i) { return G.out.indexOf(i) >= 0; })) G.out = busy().length > 1 ? [b.t] : []; up();
    }
    function award() {
      var s = st(), q = s.q, A = tally(q), R = {}; act().forEach(function (i) { var a = A[i]; if (a) R[i] = { h: a.h, avg: a.avg, p: s.r.x ? Math.max(0, LV.points(a.h, a.ms, dur(q), s.r.x) - (q.t === 'quest' ? (a.n || 0) * 10 : 0)) : 0 }; }); G.res[q.id] = R;
    }
    function reveal() { G.bz = null; G.pz = null; award(); G.ph = 'show'; SND.show(); up(); }
    // the clock starts the moment the question is on the screen
    function opn() { var q = st().q; dealt(q); G.ph = 'open'; G.t0 = Date.now(); G.T = 0; G.pz = null; G.bz = null; G.out = []; G.no = []; press = null; G.go = (G.go || 0) + 1; G.ans[q.id] = {}; G.ind[q.id] = {}; G.dr[q.id] = {}; G.bx[q.id] = {}; Object.keys(G.half).forEach(function (i) { if (G.half[i] === q.id) delete G.half[i]; }); SND.open(); }
    function go(at) { stopFilm(); all('#cf').forEach(function (c) { c.remove(); }); G.pos[ses] = Math.max(0, Math.min(steps.length - 1, at)); var s = st(); G.pz = null; G.bz = null; if (s.k !== 'q') G.ph = s.k; else if (G.res[s.q.id]) G.ph = 'show'; else opn(); if (s.k === 'final' || s.k === 'day') { SND.win(); confetti(); } up(); }
    function next() { var s = st(); if (s.k === 'q') { if (G.ph === 'open') { if (G.bz) return; G.ph = 'shut'; SND.end(); return up(); } if (G.ph === 'shut') return reveal(); } if (G.pos[ses] < steps.length - 1) go(G.pos[ses] + 1); }
    function redo() { var s = st(); if (s.k !== 'q') return; delete G.res[s.q.id]; opn(); up(); }
    function pause() { if (G.ph !== 'open' || G.bz) return; if (G.pz == null) G.pz = Date.now() - G.t0; else { G.t0 = Date.now() - G.pz; G.pz = null; } up(); }
    function keys(e) {
      if (!G || $('dialog') || /INPUT/.test((e.target || {}).tagName)) return; var k = e.key;
      if (k === ' ' || k === 'Enter' || k === 'ArrowLeft' || k === 'PageDown') { e.preventDefault(); if (Date.now() - (keys.t || 0) > 350) { keys.t = Date.now(); if (FM && !FM.end) playFilm(); else next(); } }
      if (k === 'ArrowRight' || k === 'PageUp') { e.preventDefault(); go(G.pos[ses] - 1); } if (k === 'p' || k === 'P' || k === 'ح') pause();
    }
    function beat() {
      if (!G) return; var ck = $('#now'); if (ck) ck.textContent = new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }); if (BOT.on) bots(); if (!G || st().k !== 'q') return; lanes(); if (G.ph !== 'open') return;
      var q = st().q, T = dur(q), l = T - elap() / 1000, c = $('.clk'), n = Math.max(0, Math.ceil(l));
      if (G.bz) { var w = 12 - (Date.now() - G.bz.at) / 1000, z = $('#bzc'); if (z) z.textContent = Math.max(0, Math.ceil(w)); if (w <= -1) settle(null); }
      else if (l <= -1.5) { G.ph = 'shut'; SND.end(); up(); return; }
      if (n <= 5 && n > 0 && n !== lastTick && G.pz == null) { lastTick = n; SND.tick(); }
      if (c) { $('b', c).textContent = n > 99 ? mmss(n) : n; c.style.setProperty('--p', Math.max(0, l / T * 100)); c.classList.toggle('hot', l <= 5); c.classList.toggle('pz', G.pz != null); }
    }
    function netHtml() { return '<i class="dot' + (N ? ' on' : '') + '"></i>' + (N ? 'متصل · ' + act().reduce(function (a, i) { return a + G.t[i].m.filter(function (x) { return x.id && Date.now() - (hb[x.id] || 0) < 26000; }).length; }, 0) + ' موبايل' : 'مفيش نت: دوس على الفريق وسجّل إجابته'); }
    function net() { var e = $('.ctl .net'); if (e && G) e.innerHTML = netHtml(); e = $('#peer'); if (e && G) { e.textContent = peer(); e.className = gap() ? 'gap' : ''; } } setInterval(net, 3000);
    function link() { return location.origin + location.pathname + (LOCAL && Q.get('ws') ? '?ws=' + Q.get('ws') : '') + '#' + G.sec; }
    function qr() { var x = qrcode(0, 'M'); x.addData(link()); x.make(); return x.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    function badge(b) { return !b ? '' : '<img class="bdg" src="badges/' + b + '.webp" alt="">'; }
    function board(idx, day) { var R = LV.rank(G.t, G.res, idx, day), mx = Math.max(1, R[0].s), qs = day && G.t.some(function (t) { return t.qs; }); return '<div class="brd' + (R.length > 5 ? ' ten' : '') + '">' + R.map(function (x, i) { return '<div><s style="width:' + Math.max(0, x.s / mx * 100) + '%"></s><i class="osw">' + (i + 1) + '</i><span>' + esc(G.t[x.i].n) + (qs ? ' <small>' + (room === 'Q' ? 'كواليتي ' : 'سيفتي ') + score(x.i) + (room === 'Q' ? ' + سيفتي ' : ' + كواليتي ') + (G.t[x.i].qs || 0) + '</small>' : '') + '</span><b class="osw">' + x.s + '</b></div>'; }).join('') + '</div>'; }
    var A0 = '../assets/agenda/', POST = { warm: '../assets/lockup-primary.png', nazer: A0 + 'nazer.jpg', kenz: A0 + 'kenz.jpg', haram: A0 + 'haram.jpg', lemby: A0 + 'lemby.jpg', gaheem: '../assets/huw-icon.jpg', tank: A0 + 'tank.jpg', zeinab: '../assets/zb/poster.jpg', hadsa: A0 + 'hadsa.jpg', million: '../assets/mil/studio.jpg' };
    function champ(i, t) { var w = G.t[i]; return '<div class="intro" style="gap:calc(var(--u)*3)"><div class="win" style="flex:1"><img src="' + (room === 'Q' ? LVG.pic('face') : '../assets/lockup-primary.png') + '" alt=""><p class="mm">' + t + '</p><p class="nm ru">' + esc(w.n) + '</p><p class="mm">' + esc(w.m.map(function (x) { return x.n; }).join(' · ')) + '</p></div><div style="flex:1.1">'; }
    function lane(i, pic) { return '<div class="lane" data-l="' + i + '"><span>' + esc(G.t[i].n) + '</span>' + (st().q.t === 'quest' ? '<div class="kss">' + [0, 1, 2].map(function () { return '<i class="ks">' + LVG.KEY + '</i>'; }).join('') + '</div>' : '<div class="trk"><u></u>' + (pic ? '<img src="' + pic + '" alt="">' : '') + '</div>') + '<b class="osw"></b></div>'; }
    function lanes() {
      var q = st().q, on = G.ph !== 'show'; if (q.t === 'vote') { var c = $('#vc'), n = 0, m = 0; if (c) { act().forEach(function (i) { n += pool(q, i).length; m += Math.max(online(i), pool(q, i).length); }); c.textContent = 'صوّت ' + n + ' من ' + m; } return; }
      if (!$('.lane')) return; var A = tally(q), mx = 0; act().forEach(function (i) { if (A[i] && A[i].avg > mx) mx = A[i].avg; });
      act().forEach(function (i) {
        var e = $('.lane[data-l="' + i + '"]'), a = A[i], f = 0, t = '—'; if (!e) return;
        if (q.t === 'spot') { var pp = pool(q, i), z0 = 0; pp.forEach(function (p) { z0 += p.v.length; }); f = z0 / (Math.max(1, online(i), pp.length) * q.h.length); t = pp.filter(function (p) { return p.v.length === q.h.length; }).length + ' ✓'; if (!on && a) { f = a.h[0] / a.h[1]; t = a.h[0] + '/' + a.h[1]; } }
        if (q.t === 'path' || q.t === 'sort') { var dv = (a && a.v) || [], nk = dealt(q).key.length; f = dv.filter(function (x) { return x != null; }).length / nk; t = on ? Math.round(f * nk) + '/' + nk : (a ? a.h[0] : 0) + '/' + nk; if (!on) f = a ? a.h[0] / nk : 0; }
        if (LV.RUN[q.t]) { f = a ? a.avg / Math.max(18, mx * 1.12) : 0; t = a ? a.avg : 0; }
        if (q.t === 'river') { f = a ? (a.won ? 1 : a.h[0] / 6) : 0; t = a ? (a.won ? '✓ ' + a.won : a.h[0] + '/6') : '0/6'; }
        if (q.t === 'power') { f = a && a.man ? 0 : LV.kw(dealt(q).pub.L, LV.loads(dealt(q).key, sw(q, i))) / 8; t = (f * 8).toFixed(1); e.classList.toggle('ok', f <= .5001); }
        if (q.t === 'quest') { var x = a && a.man ? [0, 1, 2].map(function (k) { return k < a.h[0]; }) : qbox(q, i).o; all('.ks', e).forEach(function (k, z) { k.classList.toggle('has', !!x[z]); }); t = x[0] && x[1] && x[2] ? '👑' : ''; }
        e.style.setProperty('--f', Math.max(0, Math.min(1, f))); $('b', e).textContent = t;
      });
    }
    function stage(s) {
      var q = s.q, h = '', L = act();
      if (s.k === 'lobby') { var B2 = ses === 'B', me = ROOM[room], ot = ROOM[room === 'Q' ? 'S' : 'Q'], six = act(), col = function (L) { return '<div class="lt">' + L.map(function (i) { var t = G.t[i]; return '<div><b>' + esc(t.n) + '</b><em>' + esc(t.m.map(function (y) { return y.n.split(' ')[0]; }).join('، ') || 'مستنيين…') + '</em><span class="osw">' + t.m.length + '/' + LV.SEATS + '</span></div>'; }).join('') + '</div>'; }; return '<div class="lob"><div><div class="qr">' + qr() + '</div></div><div><h1 class="ru">' + (B2 ? 'أهلاً في أوضة ' + me : 'امسح، سجّل، واختار فريقك') + '</h1><p>' + (B2 ? 'مفيش تسجيل تاني. إنتوا متسجلين من الفترة الأولى، والموبايل بينقل لوحده. لو ما نقلش، امسح الـQR.' : 'فرق ' + (six[0] + 1) + ' لـ ' + (six[5] + 1) + ' بس، بالاسم ورقم الموبايل. 7 في كل فريق، وأول واحد يسجّل هو الكابتن ★. زميلك من غير موبايل؟ ضيفه من عندك.') + '</p><div class="lt2">' + col(six.slice(0, 3)) + col(six.slice(3)) + '</div></div></div>'; }
      if (s.k === 'intro') return '<div class="intro">' + (s.r.id === 'hindi' ? '' : '<img src="' + (s.r.img ? LVG.pic(s.r.img) : POST[s.r.id]) + '" alt="">') + '<div><h1 class="ru">' + esc(s.r.n) + '</h1><p>' + esc(s.r.d) + '</p>' + (s.r.id === 'hindi' ? '<br><div class="bd">' + badge('water') + badge('land') + badge('climate') + '</div>' : '') + '</div></div>';
      if (s.k === 'story') return '<div class="film"><div class="fr"></div><p class="cap" aria-live="polite"></p><div class="ttl"><b class="ru"></b><span></span></div><i class="pg"></i></div>';
      if (s.k === 'keys') { var kd = dealt(q); return '<p class="h1 ru">إجابات الصناديق التلاتة</p><div class="kans">' + kd.pub.bx.map(function (b, i) { return '<div><b class="ru">الصندوق ' + LVG.AN[i] + '</b>' + b.qs.map(function (x, z) { return '<p>' + esc(x.q) + '<em>' + esc(x.o[kd.key[i][z]]) + '</em></p>'; }).join('') + '</div>'; }).join('') + '</div>'; }
      if (s.k === 'board') return '<p class="h1 ru">الترتيب بعد «' + esc(s.r.n) + '»</p>' + board(L);
      if (s.k === 'final') return champ(LV.rank(G.t, G.res, L)[0].i, 'بطل الفترة') + board(L) + '</div></div>';
      if (s.k === 'day') return champ(LV.rank(G.t, G.res, null, 1)[0].i, PEER && !PEER.end && Date.now() - PEER.t < 25000 ? 'لحد دلوقتي (' + ROOM[room === 'Q' ? 'S' : 'Q'] + ' لسه ما خلصوش)' : 'بطل اليوم من الـ12 فريق') + board(null, 1) + '</div></div>';
      var D = dealt(q), show = G.ph === 'show', K = D.key, n;
      h = '<div class="qh">' + badge(q.b) + (q.t === 'path' || q.t === 'order' && show ? '' : qimg(q)) + '<h2>' + esc(q.q) + '</h2>' + (show ? '' : '<div class="clk osw" style="--p:0"><b></b></div>') + '</div>';
      if (q.t === 'race') { h += (q.d ? '<p class="qd">' + esc(q.d) + (q.lim ? '' : ' الغلطة بتخصم واحدة.') + '</p>' : '') + '<div class="lns z">' + L.map(function (i) { return lane(i, '../assets/zb/p_walk.png'); }).join('') + '<img class="zz" src="../assets/zb/' + (show ? 'z_calm' : q.lim ? 'z_run' : 'z_angry') + '.png" alt=""></div>'; }
      else if (q.t === 'erase' || q.t === 'bins') h += '<p class="qd">' + esc(q.d) + '</p><div class="two">' + (q.t === 'erase' ? '<div class="hg n' + q.it.length + '">' + q.it.map(function (c) { return '<img src="' + LVG.pic(c[0]) + '" alt="">'; }).join('') + '</div>' : '<div class="kg">' + q.cat.map(function (c, i) { var n = 0; return '<div class="c' + i + '"><b>' + esc(c) + '</b><p>' + q.it.filter(function (x) { return x[2] === i && (show || n++ < 0); }).map(function (x) { return '<img src="' + LVG.pic(x[0]) + '" alt="">'; }).join('') + '</p></div>'; }).join('') + '</div>') + '<div class="lns">' + L.map(function (i) { return lane(i); }).join('') + '</div></div>';
      else if (q.t === 'spot') h += '<div class="two sp2"><div class="spt" style="aspect-ratio:' + q.a + '"><img src="' + LVG.pic(q.img) + '" alt=""><div>' + (show ? q.h.map(function (p, i) { return '<i style="left:' + p[0] + '%;top:' + p[1] + '%"></i>'; }).join('') : '') + '</div></div><div class="lns"><p class="qd">' + esc(q.d) + '</p>' + L.map(function (i) { return lane(i); }).join('') + '</div></div>';
      else if (q.t === 'path') { var inn = show ? K : []; h += '<p class="qd">' + esc(q.d) + '</p><div class="pb"><div class="sls">' + q.sl.map(function (x, i) { return '<div class="' + (i > 2 ? 'fx' : '') + '"><b>' + esc(x) + '</b>' + (show ? '<img src="' + LVG.pic(D.pub.o[K[i]][1]) + '" alt="">' : '<i>؟</i>') + '</div>'; }).join('') + '</div><div><div class="cds">' + D.pub.o.map(function (c, i) { return inn.indexOf(i) >= 0 ? '' : '<img src="' + LVG.pic(c[1]) + '" alt="">'; }).join('') + '</div>' + (show ? '<p class="sub ctr">الأربع كروت الدخيلة</p>' : '') + '</div></div><div class="lns tight">' + L.map(function (i) { return lane(i); }).join('') + '</div>'; }
      else if (q.t === 'sort') h += '<p class="qd">' + esc(q.d) + '</p><div class="two fs2"><div class="fish"><svg viewBox="0 0 1000 420" aria-hidden="true"><path d="M60 210H800" stroke="#8fc3ff" stroke-width="14"/><path d="M800 70q150 40 190 140-40 100-190 140 30-140 0-280z" fill="#8fc3ff"/><circle cx="905" cy="185" r="15" fill="#00006b"/><path d="M70 210L10 150q30 60 0 120z" fill="#8fc3ff"/>' + [0, 1, 2].map(function (i) { var x = 700 - i * 235; return '<path d="M' + x + ' 210L' + (x - 60) + ' 20" stroke="' + LVG.BC[i] + '" stroke-width="10"/><path d="M' + x + ' 210L' + (x - 60) + ' 400" stroke="' + LVG.BC[i + 3] + '" stroke-width="10"/>'; }).join('') + '</svg>' + q.cat.map(function (c, i) { return '<div class="fb" style="right:' + (22 + i % 3 * 25) + '%;' + (i < 3 ? 'top' : 'bottom') + ':0;--c:' + LVG.BC[i] + '"><b>' + esc(c) + '</b>' + (show ? q.c.filter(function (x) { return x[1][0] === i; }).map(function (x) { return '<span>' + esc(x[0]) + '</span>'; }).join('') : '') + '</div>'; }).join('') + '</div><div class="lns">' + L.map(function (i) { return lane(i); }).join('') + '</div></div>' + (show ? '' : '<div class="chs">' + D.pub.o.map(function (o) { return '<span>' + esc(o) + '</span>'; }).join('') + '</div>');
      else if (q.t === 'river') h += '<div class="rvw"><div class="dr">' + HUWRULES.ALL.map(function (k) { return '<span>' + LVG.face(k) + '</span>'; }).join('') + '</div></div><div class="lns">' + L.map(function (i) { return lane(i); }).join('') + '</div>';
      else if (q.t === 'power') h += '<div class="two pw2"><div>' + LVG.plant(D.pub.L, show ? LV.best(q) : D.pub.L.map(function () { return 1; }), { ring: show }) + '</div><div class="lns pwr">' + L.map(function (i) { return lane(i); }).join('') + '<p class="sub">' + (show ? 'المنوّر على الخريطة هو اللي لازم يفضل شغال.' : 'كيلووات لكل فريق. الكابتن على المفاتيح، وزمايله شايفين المصنع.') + '</p></div></div>';
      else if (q.t === 'quest') h += show ? '<div class="two q2"><div class="bigc" id="qc">' + LVG.chest({ m: 1 }) + '<div class="turn">' + [0, 1, 2].map(function () { return '<i>' + LVG.KEY + '</i>'; }).join('') + '</div></div><div class="lns">' + L.map(function (i) { return lane(i); }).join('') + '</div></div>' : '<div class="q3">' + [0, 1, 2].map(function (i) { return LVG.chest({ n: i }); }).join('') + '</div><div class="lns">' + L.map(function (i) { return lane(i); }).join('') + '</div>';
      else {
        if (q.t === 'buzz' && !show) h += G.bz ? '<div class="bzz"><b>' + esc(G.t[G.bz.t].n) + '</b> · ' + esc(G.bz.n) + ' بيجاوب <span class="osw" id="bzc">12</span></div>' : '<p class="qd">' + (G.ph === 'shut' ? 'محدش جاوب صح.' : G.out.length || (G.no || []).length ? 'غلط! البازر مفتوح لباقي الفرق.' : 'اللي يعرف يدوس البازر على موبايله.') + '</p>';
        if (q.t === 'vote' && !show) h += '<p class="qd" id="vc"></p>'; if (q.t === 'vote' && show) { n = [0, 0]; L.forEach(function (i) { pool(q, i).forEach(function (p) { n[p.v]++; }); }); }
        var o = show && q.t === 'order' ? K.map(function (i) { return D.pub.o[i]; }) : D.pub.o;
        h += '<div class="so n' + o.length + (q.t === 'order' && show ? ' ord' : '') + '">' + o.map(function (x, i) { var y = q.t === 'multi' ? K.indexOf(i) >= 0 : q.t === 'order' ? true : K === i, c = q.t === 'mcq' || q.t === 'buzz' ? 'c' + i : q.t === 'vote' ? (i ? 'c0' : 'c2') : 'cn'; return '<div class="op ' + c + (show ? (y ? ' yes' : ' no') : (G.no || []).indexOf(i) >= 0 && q.t === 'buzz' ? ' no' : '') + '"><i>' + (q.t === 'order' ? (show ? i + 1 : '•') : q.t === 'vote' ? (i ? '✗' : '✓') : LET[i]) + '</i>' + lab(x) + (n && n[0] + n[1] ? ' <span class="osw">' + Math.round(n[i] / (n[0] + n[1]) * 100) + '%</span>' : '') + '</div>'; }).join('') + '</div>';
      }
      return h + (show && q.t !== 'quest' ? '<p class="ex">' + esc(q.e) + '</p>' : '');
    }
    function goText(s) { return s.k === 'lobby' ? 'يلا نبدأ' : s.k === 'story' ? 'ابدأ التحقيق' : s.k === 'q' ? { open: 'اقفل الوقت', shut: 'اكشف الإجابة', show: 'اللي بعده' }[G.ph] : G.pos[ses] === steps.length - 1 ? '' : 'كمّل'; }
    function draw() {
      if (!G || $('dialog')) return; var s = st(); if (QS === G.go + 'show' + G.pos[ses] && G.ph === 'show' && $('#qc')) return net(); QS = ''; if (s.k === 'story' && FM && FM.at === G.pos[ses]) return net(); var q = s.k === 'q' ? s.q : null, A = q ? G.ans[q.id] || {} : {}, R = q && G.ph === 'show' ? G.res[q.id] || {} : null, plain = !q;
      $app.innerHTML = '<div class="st' + (s.k === 'story' ? ' dark' : '') + '">' + (game === 'T' ? '<div class="reh"><b>بروفة</b> ما بتأثرش على اليوم <button id="xt">اخرج من البروفة</button></div>' : '') + '<div class="bulbs"></div><div class="sthead">' + (room === 'Q' ? QLOGO : '<img src="../assets/lockup-horizontal.png" alt="مهرجان OCT السينمائي">') + '<span class="rn ru">' + (s.r && s.k !== 'intro' ? esc(s.r.n) + (q && s.r.qs.length > 1 ? ' · ' + (s.i + 1) + ' من ' + s.r.qs.length : '') + (s.r.x === 2 && q ? ' · دوبل' : s.r.x === 3 && q ? ' · النقط ×3' : '') : '') + '</span><span class="mv"><img src="../assets/mars-evexia.png" alt="Mars Snacking · Evexίa"></span></div><div class="main">' + stage(s) + '</div>' +
        (plain ? '' : '<div class="foot">' + act().map(function (i) { var t = G.t[i]; return '<button class="tm' + (A[i] && q.t !== 'buzz' ? ' in' : '') + (G.ph !== 'show' && G.out.indexOf(i) >= 0 ? ' out' : '') + (G.bz && G.bz.t === i ? ' now' : '') + '" data-tm="' + i + '"><span>' + esc(t.n) + '</span><b class="osw">' + (R ? (R[i] ? '+' + R[i].p : '0') : score(i)) + '</b></button>'; }).join('') + '</div>') +
        '<div class="bulbs"></div><div class="ctl"><button class="go" id="nx"' + (goText(s) ? '' : ' hidden') + '>' + goText(s) + '</button><button id="bk">رجوع</button>' + (s.k === 'story' ? '<button id="fp">وقّف / شغّل</button><button id="fr">عيد الفيديو</button>' : '') + (q ? (G.ph === 'open' ? '<button id="pz">' + (G.pz != null && !G.bz ? 'كمّل الوقت' : 'وقّف الوقت') + '</button>' : '') + '<button id="p30">+30 ثانية</button><button id="rd">عيد السؤال</button>' : '') + '<button id="jm">الأفلام</button><button id="tms">الفرق والنقط</button>' + (game === 'T' ? '<button id="bt">' + (BOT.on ? 'وقّف اللاعبين الوهميين' : 'لاعبين وهميين') + '</button>' : '') + '<span class="sp"></span><span id="peer"></span><span id="now"></span><span class="net">' + netHtml() + '</span><button id="cp">انسخ اللينك</button><button id="xx" class="x">✕ خروج</button></div></div>';
      var on = function (i, f) { var e = $('#' + i); if (e) e.onclick = function () { e.blur(); f(); }; };
      on('nx', next); on('bk', function () { go(G.pos[ses] - 1); }); on('jm', jump); on('tms', teams); on('xx', quit); on('xt', quit); on('pz', pause); on('rd', redo); on('fp', playFilm); on('fr', function () { stopFilm(); film(); }); on('bt', function () { botsOn(!BOT.on); });
      on('p30', function () { G.T = (G.T || q.T) + 30; if (G.ph === 'shut') G.ph = 'open'; up(); }); on('cp', function () { navigator.clipboard.writeText(link()).then(function () { toast('اللينك اتنسخ'); }, function () { prompt('اللينك', link()); }); });
      all('[data-tm]').forEach(function (b) { b.onclick = function () { manual(+b.dataset.tm); }; }); net(); beat(); if (s.k === 'story') film(); else fit(); if (q && q.t === 'quest' && G.ph === 'show') { QS = G.go + 'show' + G.pos[ses]; treasure(); }
    }
    // everything on the stage is sized in --u: shrink it until the screen holds it
    function fit() { var m = $('.main'), r = $('.st'), u = Math.min(innerWidth / 100, innerHeight * .0162), i = 0; if (!m) return; while (m.scrollHeight - m.clientHeight > 1 && i++ < 16) { u *= .97; m.style.setProperty('--u', u + 'px'); } }
    // key after key, then the chest opens on the message
    function treasure() { var c = $('#qc'), K = all('.turn i', c); K.forEach(function (k, i) { setTimeout(function () { if (!c.isConnected) return; k.classList.add('go'); tone(520 + i * 130, .35, .3); tone(200, .5, .12, .3); }, 700 + i * 1300); }); setTimeout(function () { if (!c.isConnected) return; $('.cx', c).classList.add('open', 'now'); $('.qh h2').textContent = 'الكنز الحقيقي… إنك ترجع بيتك سليم'; $('.qh h2').classList.add('ru', 'tre'); c.classList.add('done'); SND.win(); confetti(); }, 4900); }
    // ---- the incident films: pictures, voice and captions, played here so they work with no internet
    function stopFilm() { if (!FM) return; clearInterval(FM.h); if (FM.a) { FM.a.pause(); FM.a.src = ''; } FM = null; }
    function film() { stopFilm(); FM = { at: G.pos[ses], sc: st().q.story.sc, i: -1 }; scene(0); FM.h = setInterval(tickFilm, 100); }
    function scene(i) {
      var F = FM, s = F.sc[i], len = 0; F.i = i; F.c = -1; F.run = 1; F.p = 0; F.w = Date.now(); F.cue = s.cap.map(function (c) { var x = len; len += c[0].length + 6; return x; }); F.len = len; F.d = len / 13.5; if (F.a) F.a.pause(); F.a = null;
      $('.film .fr').innerHTML = '<img src="story/' + s.img + '" alt="">'; $('.film .ttl b').textContent = s.who; $('.film .ttl span').textContent = s.what;
      if (s.au) { var a = new Audio(MED[s.au] || 'story/' + s.au); F.a = a; a.onloadedmetadata = function () { if (isFinite(a.duration)) F.d = a.duration; }; a.onerror = function () { if (FM === F && F.a === a) F.a = null; }; a.play().catch(function () { if (FM === F && F.a === a && a.error == null) { F.run = 0; toast('دوس «وقّف / شغّل» عشان الصوت يشتغل'); } }); }
    }
    // the camera: put point (fx, fy) of the picture in the middle of the frame, z times wider than the frame, never past its edges
    function shot(k) { var im = $('.film .fr img'), W = im.parentNode.clientWidth, H = im.parentNode.clientHeight; if (!im.naturalWidth) return; var h = im.naturalHeight / im.naturalWidth * W, z = Math.max(k[3], H / h), c = function (v, a) { return Math.min(0, Math.max(a, v)); }; im.style.transform = 'translate(' + c(W / 2 - k[1] * W * z, W - W * z) + 'px,' + c(H * .45 - k[2] * h * z, H - h * z) + 'px) scale(' + z + ')'; }
    function playFilm() { var F = FM; if (!F || F.end) return; F.run = !F.run; F.w = Date.now(); if (F.a) { if (F.run) F.a.play(); else F.a.pause(); } }
    function tickFilm() {
      var F = FM; if (!F || F.end || !$('.film')) return; var now = Date.now(); if (F.run) F.p += (now - F.w) / 1000; F.w = now; var t = F.a ? F.a.currentTime : F.p, s = F.sc[F.i], x = t / F.d * F.len, c = 0; (F.a && s.cue || F.cue).forEach(function (q, i) { if ((F.a && s.cue ? t + .15 : x) >= q) c = i; });
      if (c !== F.c) { F.c = c; $('.film .cap').textContent = s.cap[c][0]; $('.film').classList.toggle('shk', !!s.cap[c][4]); }
      shot(s.cap[c]);
      $('.film .pg').style.width = Math.min(100, t / F.d * 100) + '%';
      if (F.a ? F.a.ended : t >= F.d + .4) { if (F.i < F.sc.length - 1) scene(F.i + 1); else { F.end = 1; $('.film').classList.add('end'); $('.film .cap').textContent = 'دلوقتي دوركم: ابدأوا التحقيق!'; } }
    }
    function fly(e) { var x = document.createElement('i'); x.className = 'fly'; x.textContent = e; x.style.left = 4 + Math.random() * 90 + '%'; document.body.appendChild(x); setTimeout(function () { x.remove(); }, 3200); }
    // ---- rehearsal only: made-up players, so one person can see the whole show
    function botsOn(v) { BOT = { on: v }; if (v) act().forEach(function (i) { if (!G.t[i].m.length) ['أحمد', 'منى', 'كريم', 'سارة', 'محمود', 'هبة', 'يوسف'].forEach(function (n) { G.t[i].m.push({ id: '', n: n + ' (وهمي)', no: '', at: Date.now() }); }); }); up(); }
    function bots() {
      var s = st(); if (s.k !== 'q' || G.ph !== 'open' || G.bz && !G.bz.bot) return; var q = s.q, D = dealt(q), k = q.id + G.go, el = elap() / 1000; if (BOT.k !== k) { BOT.k = k; BOT.t = {}; act().forEach(function (i) { BOT.t[i] = { at: 5 + Math.random() * Math.min(14, q.T * .4), ok: Math.random() < .65, sp: .5 + Math.random() * .4 }; }); }
      if (G.bz) { if (Date.now() - G.bz.at > 2500) settle(BOT.t[G.bz.t].ok ? D.key : D.pub.o.map(function (o, i) { return i; }).filter(function (i) { return i !== D.key && (G.no || []).indexOf(i) < 0; })[0]); BOT.k = ''; return; }
      act().some(function (i) {
        var b = BOT.t[i], I = G.ind[q.id]; if (phones(i) || !G.t[i].m.length) return false;
        if (LV.RUN[q.t]) { if (el > 3) G.t[i].m.forEach(function (x, j) { I['b' + i + j] = { t: i, v: [Math.floor((el - 3) * b.sp), Math.floor((el - 3) * .07)], ms: el * 1000 }; }); return false; }
        if (q.t === 'spot') { if (el < b.at + 4) return false; G.t[i].m.forEach(function (x, j) { I['b' + i + j] = I['b' + i + j] || { t: i, v: q.h.map(function (p) { return Math.random() < b.sp + .1 ? p : [50, 5]; }), ms: el * 1000 }; }); full(q); return G.ph !== 'open'; }
        if (q.t === 'river') { I['b' + i] = { t: i, v: [Math.min(5, Math.floor(el / 8 * b.sp * 2)), null], ms: el * 1000 }; return false; }
        if (q.t === 'power') { var g = LV.best(q); G.dr[q.id][i] = D.key.perm.map(function (l, z) { return el > b.at + z * 1.6 && (b.ok || z < 17) ? g[l] : 1; }); return false; }
        if (q.t === 'quest') { var z = Math.floor(el * b.sp / 9) - 1; if (z >= 0 && z < 3 && !qbox(q, i).o[z]) box(q, i, 'bot' + i, z, D.key[z], el * 1000); return false; }
        if (el < b.at) return false;
        if (q.t === 'buzz') { if (G.out.indexOf(i) >= 0) return false; buzzed({ t: i, id: 'bot', ms: el * 1000, n: G.t[i].m[0].n, bot: 1 }); return true; }
        if (q.t === 'vote') { if (I['b' + i + '0']) return false; G.t[i].m.forEach(function (x, j) { I['b' + i + j] = { t: i, v: Math.random() < .7 ? D.key : 1 - D.key, ms: el * 1000 }; }); full(q); return G.ph !== 'open'; }
        if ((G.ans[q.id] || {})[i]) return false; var n = Array.isArray(D.key) ? D.key.length : 1; put(i, null, el * 1000, [b.ok ? n : Math.floor(n / 2), n]); return true;
      });
    }
    function dlg(html) { var d = document.createElement('dialog'); d.innerHTML = html + '<div class="row"><button data-x>قفل</button></div>'; document.body.appendChild(d); d.addEventListener('close', function () { d.remove(); draw(); }); $('[data-x]', d).onclick = function () { d.close(); }; d.showModal(); return d; }
    // no internet, or a phone died: type the team's answer here
    function manual(t) {
      var s = st(); if (s.k !== 'q') return; var q = s.q, D = dealt(q), one = q.t === 'mcq' || q.t === 'buzz', n = { multi: (q.ok || []).length, vote: 7, race: 10, erase: 10, bins: 10, spot: 5, power: 10, river: 6, quest: 3 }[q.t] || (D.key || []).length, ask = { vote: 'كام واحد جاوب صح؟ (من 7)', race: 'قيّم أداء الفريق من 10', erase: 'قيّم أداء الفريق من 10', bins: 'قيّم أداء الفريق من 10', spot: 'لقوا كام حاجة؟ (من 5)', power: 'قيّم أداء الفريق من 10', river: 'وصّلوا كام واحد؟ (من 6)', quest: 'فتحوا كام صندوق؟' }[q.t] || 'كام واحدة صح؟ (من ' + n + ')', h = '<h3>إجابة ' + esc(G.t[t].n) + '</h3><p class="sub">' + (one ? 'اختار اللي الفريق قاله:' : ask) + '</p><div class="grid">';
      if (one) h += D.pub.o.map(function (o, i) { return '<button data-v="' + i + '">' + LET[i] + '</button>'; }).join(''); else for (var i = 0; i <= n; i++) h += '<button data-v="' + i + '">' + i + '</button>';
      var d = dlg(h + '<button data-v="x">من غير إجابة</button></div>');
      all('[data-v]', d).forEach(function (b) { b.onclick = function () {
        var A = G.ans[q.id] = G.ans[q.id] || {}, v = +b.dataset.v; d.remove();
        if (b.dataset.v === 'x') { delete A[t]; Object.keys(G.ind[q.id] || {}).forEach(function (k) { if (G.ind[q.id][k].t === t) delete G.ind[q.id][k]; }); if (G.ph === 'show') award(); return up(); }
        if (q.t === 'buzz' && G.ph === 'open') { G.bz = { t: t, id: '', ms: elap(), n: '', at: Date.now() }; if (G.pz == null) G.pz = Date.now() - G.t0; return settle(v); }
        A[t] = { man: 1, v: null, ms: null, h: one ? [v === D.key ? 1 : 0, 1] : [v, n], n: 0 }; if (LV.RUN[q.t]) A[t].avg = v * 2; if (G.ph === 'show') award(); else if (G.ph === 'open' && busy().every(function (i) { return A[i]; })) G.ph = 'shut'; up();
      }; });
    }
    function jump() { var d = dlg('<h3>روح لفيلم</h3><p class="sub">لو الوقت ضيّق، عدّي فيلم وروح للي بعده.</p><div class="grid">' + steps.map(function (s, i) { return s.k === 'intro' || s.k === 'lobby' || s.k === 'final' || s.k === 'day' ? '<button data-j="' + i + '">' + (s.k === 'intro' ? esc(s.r.n) : { lobby: 'التسجيل', final: 'بطل الفترة', day: 'بطل اليوم' }[s.k]) + '</button>' : ''; }).join('') + '</div>'); all('[data-j]', d).forEach(function (b) { b.onclick = function () { d.close(); go(+b.dataset.j); }; }); }
    function teams() {
      var d = dlg('<h3>الفرق والنقط</h3><div class="tt"><b>الفريق</b><b>' + ROOM[room] + '</b><b></b><b>' + ROOM[room === 'Q' ? 'S' : 'Q'] + '</b><b></b>' + G.t.map(function (t, i) { return '<span>' + esc(t.n) + ' · ' + t.m.length + '/7</span><span class="osw">' + score(i) + '</span><span><button data-ad="' + i + '" data-by="-50">−50</button> <button data-ad="' + i + '" data-by="50">+50</button></span><input type="number" data-q="' + i + '" value="' + (t.qs || 0) + '" aria-label="نقط الأوضة التانية ' + esc(t.n) + '"><button data-mm="' + i + '">الأعضاء</button>'; }).join('') + '</div><p class="sub">نقط الأوضة التانية بتوصل لوحدها طول ما اللابتوبين على النت. لو كتبتها بإيدك، هتفضل زي ما كتبتها.</p><div class="row"><button id="csv">نزّل كشف الحضور والنتيجة</button><button id="rst">امسح كل حاجة وابدأ من جديد</button></div>');
      all('[data-ad]', d).forEach(function (b) { b.onclick = function () { G.t[+b.dataset.ad].adj += +b.dataset.by; save(); cast(); d.close(); teams(); }; });
      all('[data-q]', d).forEach(function (b) { b.onchange = function () { var tq = G.t[+b.dataset.q]; tq.qs = Math.round(+b.value) || 0; tq.qm = b.value === '' ? 0 : 1; save(); }; });
      all('[data-mm]', d).forEach(function (b) { b.onclick = function () { d.close(); members(+b.dataset.mm); }; }); $('#csv', d).onclick = csv;
      $('#rst', d).onclick = function () { if (confirm(game === 'T' ? 'هتتمسح البروفة. متأكد؟' : 'هيتمسح تسجيل ونقط الـ12 فريق في الفترتين. متأكد؟')) { d.close(); quit(); lset(gk(game), null); pick(); } };
    }
    function members(i) {
      var t = G.t[i], d = dlg('<h3>' + esc(t.n) + '</h3>' + t.m.map(function (x, j) { return '<div class="row" style="align-items:center"><span style="flex:3">' + (x.id && x.id === t.cap ? '★ ' : '') + esc(x.n) + ' <small dir="ltr">' + esc(x.no) + '</small></span><button data-rm="' + j + '">شيل</button></div>'; }).join('') + '<div class="row"><button id="ad">＋ ضيف اسم</button></div>');
      all('[data-rm]', d).forEach(function (b) { b.onclick = function () { var x = t.m[+b.dataset.rm]; if (!confirm('تشيل ' + x.n + '؟')) return; LV.drop(G.t, i, function (y) { return y === x; }); save(); cast(); d.close(); members(i); }; });
      $('#ad', d).onclick = function () { var n = prompt('الاسم'); if (!n) return; var p = prompt('رقم الموبايل (اختياري)') || '', r = LV.seat(G.t, { name: n, no: p, team: i, at: Date.now() }); if (r === 'full') toast('الفريق كامل'); save(); cast(); d.close(); members(i); };
    }
    function csv() {
      var L = [['الفريق', 'الميعاد في أوضة ' + ROOM[room], 'الاسم', 'رقم الموبايل', 'وقت التسجيل', 'نقط ' + ROOM[room], 'نقط ' + ROOM[room === 'Q' ? 'S' : 'Q'], 'الإجمالي']];
      G.t.forEach(function (t, i) { t.m.forEach(function (x) { L.push([t.n, (other(i) === 'A') === (room !== 'Q') ? '10 لـ 12' : '1 لـ 3', x.n, x.no ? '="' + x.no + '"' : '', x.at ? new Date(x.at).toLocaleTimeString('en-GB') : '', score(i), t.qs || 0, score(i) + (t.qs || 0)]); }); });
      var s = '\ufeff' + L.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@]/.test(c) && !/^="0\d{10}"$/.test(c)) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = (room === 'Q' ? 'Quality Day' : 'OCT Live') + '_Attendance and Scores' + (game === 'T' ? '_Rehearsal' : '') + '.csv'; a.click();
    }
    function confetti() {
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; var c = document.createElement('canvas'); c.id = 'cf'; c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c); var x = c.getContext('2d'), P = [], t0 = Date.now();
      for (var i = 0; i < 160; i++) P.push([Math.random() * c.width, -Math.random() * c.height, 2 + Math.random() * 4, ['#ffd24a', '#d63a46', '#2b7fe0', '#35c878', '#fff'][i % 5], Math.random() * 6]);
      (function f() { x.clearRect(0, 0, c.width, c.height); P.forEach(function (p) { p[1] += p[2]; p[4] += .08; x.fillStyle = p[3]; x.fillRect(p[0] + Math.sin(p[4]) * 14, p[1], 9, 14 * Math.abs(Math.cos(p[4])) + 2); if (p[1] > c.height) p[1] = -20; }); if (Date.now() - t0 < 9000) requestAnimationFrame(f); else c.remove(); })();
    }
    if (BANK && BANK.v === 4) pick(); else login();
  }
  if (HOST) host(); else phone();
})();
