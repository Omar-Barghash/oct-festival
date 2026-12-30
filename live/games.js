// Games that run on the phone itself. Each gets the element to draw in, the question, and api = {el(): ms since it opened, put(v, final): report the result}.
var LVG = (function () {
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
  function count(box, api, then) {   // 3-2-1 before games of speed
    var dead = 0, h = setInterval(f, 100); f();
    function f() { if (dead) return; var l = Math.ceil(3 - api.el() / 1000); if (l > 0) { if (box.dataset.c !== String(l)) { box.dataset.c = l; box.innerHTML = '<div class="cnt osw">' + l + '</div>'; } } else { clearInterval(h); dead = 1; box.innerHTML = ''; then(); } }
    return function () { dead = 1; clearInterval(h); };
  }
  // «ازاي تخنق زينب؟»
  function race(box, q, api) {
    var ok = 0, no = 0, bins = q.bins.slice(), pool = [], cur = null, lock = 0, lim = 0, live = 1, I = ZBRULES.ITEMS, hide = q.sh > 0;
    var stop = count(box, api, function () {
      box.innerHTML = '<div class="rc"><div class="rcs"><b class="g">✓ <span id="rok">0</span></b><b class="r">✗ <span id="rno">0</span></b></div><div class="lim"><b></b></div><div class="rci"></div><div class="rcb"></div></div>'; draw(); next();
    });
    function draw() { var b = box.querySelector('.rcb'); b.style.gridTemplateColumns = 'repeat(' + bins.length + ',1fr)'; b.innerHTML = bins.map(function (i) { var z = ZBRULES.BINS[i]; return '<button data-b="' + i + '" aria-label="' + z.n + '" style="border-color:' + z.c + '"><img src="../assets/zb/bin' + i + '.png" alt="">' + (hide ? '' : '<span>' + z.s + '</span>') + '</button>'; }).join(''); Array.from(b.children).forEach(function (x) { x.onpointerdown = function (e) { e.preventDefault(); hit(+x.dataset.b, x); }; x.onclick = function (e) { if (!e.detail) hit(+x.dataset.b, x); }; }); }
    function next() {
      if (!live) return; if (!pool.length) pool = LV.shuffle(I.filter(function (x) { return q.bins.indexOf(x[2]) >= 0; }), Math.random); var c = pool.pop(); if (c === cur) c = pool.pop() || c; cur = c;
      if (q.sh && (ok + no) % q.sh === 0 && ok + no) { bins = LV.shuffle(bins, Math.random); draw(); }
      box.querySelector('.rci').innerHTML = '<div class="pop"><img src="../assets/zb/it_' + cur[0] + '.png" alt=""><span>' + cur[1] + '</span></div>'; box.querySelector('.rci').dataset.bin = cur[2];
      if (q.lim) { clearTimeout(lim); lim = setTimeout(function () { hit(-1); }, q.lim * 1000); var b = box.querySelector('.lim b'); b.style.transition = 'none'; b.style.transform = 'scaleX(1)'; void b.offsetWidth; b.style.transition = 'transform ' + q.lim + 's linear'; b.style.transform = 'scaleX(0)'; }
    }
    function hit(b, x) {
      if (!live || lock) return; lock = 1; var g = b === cur[2]; if (g) ok++; else { no++; buzz(120); } clearTimeout(lim);
      box.querySelector('#rok').textContent = ok; box.querySelector('#rno').textContent = no; box.querySelector('.rci').className = 'rci ' + (g ? 'good' : 'bad'); if (!g) { var y = box.querySelector('[data-b="' + cur[2] + '"]'); if (y) y.classList.add('was'); }
      api.put([ok, no]); setTimeout(function () { lock = 0; if (!live) return; Array.from(box.querySelectorAll('.was')).forEach(function (z) { z.classList.remove('was'); }); box.querySelector('.rci').className = 'rci'; next(); }, g ? 160 : 650);
    }
    return function () { live = 0; stop(); clearTimeout(lim); };
  }
  // «جحيم تحت الماء»: three inputs, three outputs, a boat for two
  var NM = { R: 'الأمطار', S: 'السطحية', G: 'الجوفية', V: 'البخار', P: 'المنتج', W: 'الصرف' };
  function face(k) {
    var i = HUWRULES.KIND[k], c = i ? ['#7fdcff', '#1d8fc9', '#0b4f6c'] : ['#c79362', '#6b4220', '#4d2c18'];
    return '<svg viewBox="0 0 60 66" aria-hidden="true"><path d="M30 14S7 38 7 49a23 23 0 0 0 46 0C53 38 30 14 30 14z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="3"/>' + (i ? '<circle cx="24" cy="44" r="4.6" fill="#fff"/><circle cx="36" cy="44" r="4.6" fill="#fff"/><circle cx="25" cy="45" r="2.4" fill="#123"/><circle cx="37" cy="45" r="2.4" fill="#123"/><path d="M24 53q6 6 12 0" stroke="#123" stroke-width="2.4" fill="none"/>' : '<path d="M18 39l9 3M42 39l-9 3" stroke="#2a1405" stroke-width="3"/><circle cx="24" cy="46" r="4" fill="#ffe14a"/><circle cx="36" cy="46" r="4" fill="#ffe14a"/><path d="M23 57q7-5 14 0" stroke="#2a1405" stroke-width="2.6" fill="none"/>') + '<path d="M15 24a15 13 0 0 1 30 0z" fill="' + c[1] + '" stroke="#ffd24a" stroke-width="1.6"/><rect x="11" y="23" width="38" height="4.5" rx="2.2" fill="' + c[2] + '" stroke="#ffd24a" stroke-width="1.4"/></svg>';
  }
  function river(box, q, api) {
    var W, boat, seat, mv, best = 0, busy = 0, live = 1, done = 0;
    box.innerHTML = '<div class="rv"><p class="sub">الزرق مدخلات والبني مخرجات. القارب بيشيل 1 أو 2 ولازم حد يسوقه. لو المخرجات زادت عن المدخلات على ضفة فيها مدخلات، المحاولة تضيع.</p><div class="rvm" role="status"></div><div class="rvs"><div class="bk" data-s="L"><i>البداية</i><div></div></div><div class="sea"><div class="boat"><div></div></div></div><div class="bk" data-s="R"><i>الوصول</i><div></div></div></div><div class="rvb"><button class="btn" data-go>أبحر</button><button class="btn o" data-re>من الأول</button></div></div>';
    var $ = function (s) { return box.querySelector(s); };
    function say(t, bad) { var m = $('.rvm'); m.textContent = t; m.className = 'rvm' + (bad ? ' bad' : ''); }
    function reset(t, bad) { W = { R: 'L', S: 'L', G: 'L', V: 'L', P: 'L', W: 'L' }; boat = 'L'; seat = []; mv = []; busy = 0; draw(); say(t || 'دوس على اللي هيركب، وبعدها «أبحر».', bad); }
    function btn(k) { return '<button data-k="' + k + '" aria-label="' + NM[k] + '">' + face(k) + '<small>' + NM[k] + '</small></button>'; }
    function draw() {
      ['L', 'R'].forEach(function (s) { $('[data-s=' + s + '] div').innerHTML = HUWRULES.ALL.filter(function (k) { return W[k] === s && seat.indexOf(k) < 0; }).map(btn).join(''); $('[data-s=' + s + ']').classList.toggle('here', boat === s); });
      $('.boat').className = 'boat at' + boat; $('.boat div').innerHTML = seat.map(btn).join(''); Array.from(box.querySelectorAll('[data-k]')).forEach(function (b) { b.onclick = function () { pick(b.dataset.k); }; }); $('[data-go]').disabled = !seat.length || busy || done;
    }
    function pick(k) { if (busy || done) return; var i = seat.indexOf(k); if (i >= 0) seat.splice(i, 1); else if (W[k] !== boat) return say('القارب على الضفة التانية.', 1); else if (seat.length > 1) return say('القارب بيشيل اتنين بس.', 1); else seat.push(k); draw(); }
    function sail() {
      if (busy || !seat.length || done) return; busy = 1; mv.push(seat.slice()); boat = boat === 'L' ? 'R' : 'L'; $('.boat').className = 'boat at' + boat; $('[data-go]').disabled = true;
      setTimeout(function () {
        if (!live) return; seat.forEach(function (k) { W[k] = boat; }); seat = []; busy = 0; draw(); var l = HUWRULES.ALL.filter(function (k) { return W[k] === 'L'; }), r = HUWRULES.ALL.filter(function (k) { return W[k] === 'R'; });
        if (HUWRULES.bad(l) || HUWRULES.bad(r)) { busy = 1; buzz(200); say('الميزان اختل! المخرجات زادت. جرّب تاني…', 1); setTimeout(function () { if (live) reset('من الأول. فكّر مين يرجّع القارب.'); }, 1700); return; }
        if (r.length > best) best = r.length; if (r.length === 6) { done = 1; draw(); say('عدّيتوا كلكم في ' + mv.length + ' رحلة! 👏'); buzz([80, 60, 80]); api.put([6, mv], 1); return; }
        say('الرحلة ' + mv.length + ' وصلت.'); api.put([best, null]);
      }, 700);
    }
    $('[data-go]').onclick = sail; $('[data-re]').onclick = function () { if (!busy && !done) reset(); }; reset();
    return function () { live = 0; };
  }
  // the approved chest, cut into lid / body / lock so it really opens. n = small box number, m = the message inside
  var AN = ['١', '٢', '٣'], KEY = '<svg viewBox="0 0 120 48" aria-hidden="true"><g fill="#f0c04a" stroke="#7a5410" stroke-width="2.5"><path d="M24 3a21 21 0 1 0 0 42 21 21 0 0 0 0-42zm0 12a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" fill-rule="evenodd"/><path d="M44 19h70v10h-6v12h-9V29h-7v9h-9v-9H44z"/></g><path d="M12 13a17 17 0 0 1 14-6" stroke="#fff3c0" stroke-width="3" fill="none"/></svg>';
  function chest(o) {
    return '<div class="cx' + (o.open ? ' open' : '') + (o.now ? ' now' : '') + '"><i class="ray"></i><img class="lid" src="art/lid.webp" alt="">' + (o.n != null ? '<b class="num ru lidn">' + AN[o.n] + '</b>' : '') + '<div class="in">' + (o.m ? '<div class="mir"><img src="art/message.svg" alt="الكنز الحقيقي… إنك ترجع بيتك سليم"></div>' : '<div class="ky">' + KEY + '</div>') + '</div><img class="bdy" src="art/body.webp" alt=""><img class="lck" src="art/lock.webp" alt=""></div>';
  }
  // «الكنز»: three small boxes, a key in each; the three keys open the big one. Any phone of the team can work on any box
  function quest(box, q, api) {
    var v = [[], [], []].map(function () { return [null, null, null]; }), at = -1, qi = 0, wait = 0, live = 1, T = { bx: [0, 0, 0], bl: null }, seen = null, turned = 0, fin = 0, wt = 0;
    function n() { return T.bx[0] + T.bx[1] + T.bx[2]; }
    function ring() { return '<div class="ring">' + T.bx.map(function (o, i) { return '<span class="' + (o ? 'has' : '') + '">' + KEY + '</span>'; }).join('') + '</div>'; }
    function hall(fresh) {
      box.innerHTML = '<div class="qs">' + ring() + '<p class="sub ctr">كل صندوق بـ3 أسئلة. قسّموا نفسكم: كل واحد يفتح صندوق.</p><div class="bxs">' + [0, 1, 2].map(function (i) { return '<button data-b="' + i + '"' + (T.bx[i] ? ' disabled' : '') + ' aria-label="الصندوق ' + (i + 1) + '">' + chest({ n: i, open: T.bx[i], now: fresh === i }) + '<span>' + (T.bx[i] ? 'اتفتح ✓' : 'افتحه') + '</span></button>'; }).join('') + '</div></div>';
      each('[data-b]', function (b) { b.onclick = function () { at = +b.dataset.b; qi = 0; one(); }; });
    }
    function each(s, f) { Array.from(box.querySelectorAll(s)).forEach(f); }
    function one() {
      var x = q.bx[at].qs[qi], w = v[at]; box.innerHTML = '<div class="lk"><div class="dial" dir="ltr">' + w.map(function (d, i) { return '<button data-d="' + i + '" class="' + (i === qi ? 'on' : '') + '"><small>سؤال ' + (i + 1) + '</small><b class="osw">' + (d == null ? '·' : d + 1) + '</b></button>'; }).join('') + '</div><p class="big" style="font-size:18px">' + esc(x.q) + '</p><div class="opts">' + x.o.map(function (o, i) { return '<button class="op cn' + (w[qi] === i ? ' on' : '') + '" data-v="' + i + '" style="min-height:48px;padding:8px 10px;font-size:16px"><i>' + (i + 1) + '</i>' + esc(o) + '</button>'; }).join('') + '</div><div style="display:flex;gap:8px"><button class="btn o" data-back style="flex:1">الصناديق</button><button class="btn" data-open style="flex:2"' + (w.indexOf(null) >= 0 || wait ? ' disabled' : '') + '>' + (wait ? 'القفل ما فتحش. ' + wait : 'افتح صندوق ' + (at + 1)) + '</button></div></div>';
      each('[data-d]', function (b) { b.onclick = function () { qi = +b.dataset.d; one(); }; }); box.querySelector('[data-back]').onclick = function () { at = -1; hall(); };
      each('[data-v]', function (b) { b.onclick = function () { w[qi] = +b.dataset.v; var z = w.indexOf(null); if (z >= 0) qi = z; one(); }; });
      box.querySelector('[data-open]').onclick = function () { var b = at; api.put({ b: b, v: w.slice() }, 1); this.disabled = true; this.textContent = 'بيفتح…'; clearTimeout(wt); wt = setTimeout(function () { if (live && at === b) one(); }, 3500); };
    }
    function big() {
      box.innerHTML = '<div class="qs">' + (fin ? '' : '<p class="big ctr">معاكم التلات مفاتيح! لفّهم واحد ورا التاني.</p>') + '<div class="bigc">' + chest({ m: 1, open: fin, now: fin }) + '</div>' + (fin ? '<p class="ru ctr" style="font-size:26px;color:var(--gold)">الكنز الحقيقي… إنك ترجع بيتك سليم</p>' : '<div class="turn">' + [0, 1, 2].map(function (i) { return '<button data-k="' + i + '" class="' + (i < turned ? 'done' : '') + '"' + (i === turned ? '' : ' disabled') + '>' + KEY + '<span>المفتاح ' + AN[i] + '</span></button>'; }).join('') + '</div>') + '</div>';
      each('[data-k]', function (b) { b.onclick = function () { turned++; buzz(60); b.classList.add('go'); setTimeout(function () { if (!live) return; if (turned === 3) { fin = 1; buzz([80, 60, 200]); } big(); }, 650); }; });
    }
    function up(t) {
      if (!t || !t.bx) return; var k = JSON.stringify([t.bx, t.bl]); if (k === seen) return; seen = k; var o = T; T = { bx: t.bx, bl: t.bl }; var fresh = T.bx.findIndex(function (x, i) { return x && !o.bx[i]; });
      if (n() === 3) { buzz([60, 40, 60]); at = -1; hall(fresh); setTimeout(function () { if (live) big(); }, fresh >= 0 ? 1900 : 0); return; }
      if (fresh >= 0 && (at < 0 || at === fresh)) { at = -1; buzz([60, 40, 60]); hall(fresh); return; }
      var l = t.bl; if (l && l[0] === api.me && !l[2] && (!o.bl || o.bl[3] !== l[3])) { clearTimeout(wt); buzz(200); wait = 6; if (at >= 0) one(); var h = setInterval(function () { if (!live || --wait <= 0) { clearInterval(h); wait = 0; } if (live && at >= 0) one(); }, 1000); }
      else if (at < 0) hall();
    }
    hall(); return { stop: function () { live = 0; clearTimeout(wt); }, up: up };
  }
  // «اللمبي 8 كيلووات»: one phone is the back of the board (switches with no names), the others are the plant. They must talk
  var ICO = { fan: '<svg viewBox="0 0 40 40"><g fill="#0b1633"><circle cx="20" cy="20" r="4"/><path d="M20 17C13 12 14 3 21 4c5 1 4 8-1 13zM23 20c5-7 14-6 13 1-1 5-8 4-13-1zM20 23c7 5 6 14-1 13-5-1-4-8 1-13zM17 20c-5 7-14 6-13-1 1-5 8-4 13 1z"/></g></svg>', motor: '<svg viewBox="0 0 40 40"><path fill="#0b1633" fill-rule="evenodd" d="M17 3h6l1 5 4 2 5-3 4 5-4 4 1 4 5 2-2 6h-5l-3 3 1 5-6 3-4-4h-4l-3 4-6-3 1-5-3-4-5-1v-6l5-2 1-4-3-4 4-5 5 2 4-2zm3 11a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg>', heat: '', lamp: '' };
  function plant(L, on, o) { return '<div class="plant"><img src="art/plant.webp" alt="المصنع من فوق">' + L.map(function (l, i) { return '<i data-l="' + i + '" class="ld ' + l.t + (on[i] ? ' on' : '') + (o && o.ring && on[i] ? ' keep' : '') + '" style="left:' + l.x + '%;top:' + l.y + '%">' + ICO[l.t] + '</i>'; }).join('') + '</div>'; }
  function lit(root, on, ids) { Array.from(root.querySelectorAll('[data-l]')).forEach(function (e) { var i = +e.dataset.l, c = !!on[i]; if (e.classList.contains('on') !== c) { e.classList.toggle('on', c); if (ids) { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); } } }); }
  function power(box, q, api, cap, T0) {
    var L = q.L, n = L.length, live = 1, on = L.map(function () { return 1; }), v = L.map(function () { return 1; }), kw = 8, solo = T0 && T0.ids.length < 2, tab = cap ? 'sw' : 'map', seen = null, mine = 0;
    function parse(s) { return s.split('').map(Number); }
    if (T0 && T0.pw) { v = parse(T0.pw); on = parse(T0.pl); kw = T0.kw; }
    function meter() { return '<div class="mtr' + (kw <= 4.001 ? ' ok' : '') + '"><b class="osw">' + kw.toFixed(2) + '</b><span>kW · الهدف 4 أو أقل</span></div>'; }
    function draw() {
      var tabs = cap && solo ? '<div class="tabs"><button data-t="sw" class="' + (tab === 'sw' ? 'on' : '') + '">المفاتيح</button><button data-t="map" class="' + (tab === 'map' ? 'on' : '') + '">المصنع</button></div>' : '';
      if (tab === 'sw') box.innerHTML = '<div class="pnl">' + tabs + '<div class="bulb"></div>' + meter() + '<p class="say">' + (solo ? 'اقلب المفتاح وبُص على المصنع.' : 'إنت مش شايف المصنع.. اسمع كلام زمايلك.') + '</p><div class="sws">' + v.map(function (x, i) { return '<button data-s="' + i + '" role="switch" aria-checked="' + !!x + '" aria-label="مفتاح ' + (i + 1) + '" class="' + (x ? 'up' : '') + '"><em>تشغيل</em><i></i><em>قفل</em></button>'; }).join('') + '</div><div class="bulb"></div></div>';
      else box.innerHTML = '<div class="map">' + tabs + '<p class="sub ctr">' + (solo ? 'لف الموبايل بالعرض عشان تكبر.' : 'إنت شايف المصنع. قول لزميلك اللي على المفاتيح إيه اللي طفى، وإيه اللازم يرجع. لف الموبايل بالعرض عشان تكبر.') + '</p>' + plant(L, on) + meter() + '<div class="rms">' + q.R.map(function (r, i) { return '<div><b>' + esc(r.n) + '</b><small>' + esc(r.s) + '</small><p>' + L.map(function (l, j) { return l.r === i ? '<span data-l="' + j + '" class="' + (on[j] ? 'on' : '') + '">' + esc(l.t === 'lamp' ? 'لمبة ' + l.n.split(' ')[1] : l.n.replace(' ' + r.n, '')) + '</span>' : ''; }).join('') + '</p></div>'; }).join('') + '</div>' + (cap ? '' : '<button class="btn o" data-cap>أنا همسك المفاتيح</button>') + '</div>';
      Array.from(box.querySelectorAll('[data-t]')).forEach(function (b) { b.onclick = function () { tab = b.dataset.t; draw(); }; });
      Array.from(box.querySelectorAll('[data-s]')).forEach(function (b) { b.onclick = function () { if (!live) return; var i = +b.dataset.s; v[i] = v[i] ? 0 : 1; mine = Date.now(); b.classList.toggle('up', !!v[i]); b.setAttribute('aria-checked', !!v[i]); buzz(25); api.put(v.slice(), 1); }; });
      var c = box.querySelector('[data-cap]'); if (c) c.onclick = function () { c.disabled = true; api.cap(); };
    }
    function up(t) {
      if (!t || !t.pw) return; if (t.ids.length < 2 !== solo) { solo = t.ids.length < 2; if (!solo && cap) tab = 'sw'; seen = null; draw(); } if (t.pw === seen) return; seen = t.pw; on = parse(t.pl); kw = t.kw;
      if (Date.now() - mine > 2500) { v = parse(t.pw); Array.from(box.querySelectorAll('[data-s]')).forEach(function (b, i) { b.classList.toggle('up', !!v[i]); }); }
      lit(box, on, 1); var m = box.querySelector('.mtr'); if (m) m.outerHTML = meter();
    }
    draw(); return { stop: function () { live = 0; }, up: up };
  }
  // ---- Quality room
  // one round of a speed game: clue or picture → tap; right − wrong. o = {draw(card), hit(answer) → is it right, html}
  function speed(box, q, api, deck, o) {
    var ok = 0, no = 0, pool = LV.shuffle(deck, Math.random), cur = null, lock = 0, lim = 0, live = 1;
    var stop = count(box, api, function () { box.innerHTML = '<div class="rc"><div class="rcs"><b class="g">✓ <span id="rok">0</span></b><b class="r">✗ <span id="rno">0</span></b></div>' + (q.lim ? '<div class="lim"><b></b></div>' : '') + o.html + '</div>'; o.start(hit); next(); });
    function next() {
      if (!live) return; if (!pool.length) { var d = o.more && o.more(hit); if (!d) return done(); pool = LV.shuffle(d, Math.random); } cur = pool.pop(); o.draw(cur);
      if (q.lim) { clearTimeout(lim); lim = setTimeout(function () { hit(null); }, q.lim * 1000); var b = box.querySelector('.lim b'); b.style.transition = 'none'; b.style.transform = 'scaleX(1)'; void b.offsetWidth; b.style.transition = 'transform ' + q.lim + 's linear'; b.style.transform = 'scaleX(0)'; }
    }
    function done() { live = 0; stop(); clearTimeout(lim); api.put([ok, no], 1); box.innerHTML = '<div class="rc"><div class="card ctr"><p class="big">خلصت كل الصور! 👏</p><p class="rcs" style="justify-content:center;gap:24px"><b class="g">✓ ' + ok + '</b><b class="r">✗ ' + no + '</b></p><p class="sub">استنى باقي زمايلك.</p></div></div>'; }
    function hit(a) {
      if (!live || lock) return; lock = 1; clearTimeout(lim); var g = a === o.key(cur); if (g) ok++; else { no++; buzz(120); }
      box.querySelector('#rok').textContent = ok; box.querySelector('#rno').textContent = no; o.mark(cur, a, g); api.put([ok, no]);
      setTimeout(function () { lock = 0; if (!live) return; o.clear(cur, g); next(); }, g ? 180 : 750);
    }
    return function () { live = 0; stop(); clearTimeout(lim); };
  }
  function pic(n) { return 'q/' + n + '.webp'; }
  // «إقصاء الصور»: read the clue, knock its picture off the board
  function erase(box, q, api) {
    var rest = LV.shuffle(q.mo || [], Math.random), grid = function (L, hit) { var g = box.querySelector('.eg'); g.className = 'eg n' + (L.length > 16 ? 25 : L.length > 9 ? 16 : 9); g.innerHTML = LV.shuffle(L, Math.random).map(function (c) { return '<button data-p="' + c[0] + '" aria-label="' + esc(c[2]) + '"><img src="' + pic(c[0]) + '" alt=""></button>'; }).join(''); Array.from(g.children).forEach(function (b) { b.onclick = function () { if (!b.classList.contains('gone')) hit(b.dataset.p); }; }); return L; }, by = function (n) { return box.querySelector('[data-p="' + n + '"]'); };
    return speed(box, q, api, q.it, {
      html: '<div class="clue" role="status"></div><div class="eg n' + q.it.length + '"></div>', key: function (c) { return c[0]; },
      start: function (hit) { grid(q.it, hit); (q.mo || []).forEach(function (c) { new Image().src = pic(c[0]); }); },
      more: function (hit) { return rest.length ? grid(rest.splice(0, q.it.length), hit) : null; },
      draw: function (c) { box.querySelector('.clue').textContent = c[1]; }, mark: function (c, a, g) { by(c[0]).classList.add(g ? 'good' : 'was'); if (!g && a) by(a).classList.add('bad'); },
      clear: function (c) { Array.from(box.querySelectorAll('.eg button')).forEach(function (b) { b.classList.remove('good', 'was', 'bad'); }); by(c[0]).classList.add('gone'); }
    });
  }
  // «صنّف الخطر»: four kinds of hazard
  function bins(box, q, api) {
    return speed(box, q, api, q.it, {
      html: '<div class="rci"></div><div class="kb">' + q.cat.map(function (c, i) { return '<button class="c' + i + '" data-c="' + i + '">' + esc(c) + '</button>'; }).join('') + '</div>', key: function (c) { return c[2]; },
      start: function (hit) { Array.from(box.querySelectorAll('[data-c]')).forEach(function (b) { b.onclick = function () { hit(+b.dataset.c); }; }); },
      draw: function (c) { var r = box.querySelector('.rci'); r.innerHTML = '<div class="pop"><img src="' + pic(c[0]) + '" alt="' + esc(c[1]) + '">' + (c[0][0] === 'c' ? '' : '<span>' + esc(c[1]) + '</span>') + '</div>'; r.dataset.bin = c[2]; }, mark: function (c, a, g) { box.querySelector('.rci').className = 'rci ' + (g ? 'good' : 'bad'); if (!g) box.querySelector('[data-c="' + c[2] + '"]').classList.add('was'); },
      clear: function () { box.querySelector('.rci').className = 'rci'; Array.from(box.querySelectorAll('.was')).forEach(function (b) { b.classList.remove('was'); }); }
    });
  }
  // «جودت»: tap what must not go into production. The phone does not know the right places
  function spot(box, q, api) {
    var v = [];
    box.innerHTML = '<div class="spw"><p class="sub ctr" id="spn"></p><div class="spt" style="aspect-ratio:' + q.a + '"><img src="' + pic(q.img) + '" alt="جودت بهدوم الشغل"><div></div></div></div>'; draw();
    function draw() { box.querySelector('#spn').textContent = v.length < q.k ? 'فاضل ' + (q.k - v.length) + '. دوس على العلامة عشان تشيلها.' : 'علّمت الـ' + q.k + ' ✓ دوس على علامة عشان تغيّرها.'; box.querySelector('.spt div').innerHTML = v.map(function (p, i) { return '<button data-m="' + i + '" style="left:' + p[0] + '%;top:' + p[1] + '%" aria-label="شيل العلامة">' + (i + 1) + '</button>'; }).join(''); Array.from(box.querySelectorAll('[data-m]')).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); v.splice(+b.dataset.m, 1); draw(); api.put(v.slice(), 1); }; }); }
    box.querySelector('.spt').onclick = function (e) { if (v.length >= q.k) return; var r = this.getBoundingClientRect(), f = function (x) { return Math.round(Math.max(0, Math.min(100, x)) * 10) / 10; }; v.push([f((e.clientX - r.left) / r.width * 100), f((e.clientY - r.top) / r.height * 100)]); buzz(25); draw(); api.put(v.slice(), 1); };
    return function () {};
  }
  // the captain fills the board, his team watches it fill on their own phones. o = {n: places, draw(v, cap)}
  function board(box, api, cap, T0, n, draw) {
    var v = T0 && T0.dv ? T0.dv.slice() : Array(n).fill(null), mine = 0, seen = JSON.stringify(v);
    function put() { mine = Date.now(); seen = JSON.stringify(v); api.put(v.slice(), 1); show(); }
    function show() { draw(v, put); if (!cap) { var b = document.createElement('div'); b.className = 'ctr'; b.innerHTML = '<p class="sub">ناقشوا سوا. الكابتن ★ هو اللي بيحط الكروت.</p><button class="btn o">أنا هبقى الكابتن</button>'; b.lastChild.onclick = function () { this.disabled = true; api.cap(); }; box.firstElementChild.appendChild(b); } }
    show(); return { stop: function () {}, up: function (t) { if (!t || !t.dv || Date.now() - mine < 2500) return; var k = JSON.stringify(t.dv); if (k === seen) return; seen = k; v = t.dv.slice(); show(); } };
  }
  // «اقطع طريق التلوث»
  function path(box, q, api, cap, T0) {
    var at = -1;
    return board(box, api, cap, T0, q.sl.length, function (v, put) {
      var f = at >= 0 && v[at] == null ? at : v.indexOf(null);
      box.innerHTML = '<div class="pth"><div class="sls">' + q.sl.map(function (s, i) { var c = v[i]; return '<button data-s="' + i + '" class="' + (i > 2 ? 'fx' : '') + (cap && i === f ? ' on' : '') + '"' + (cap ? '' : ' disabled') + '><b>' + esc(s) + '</b>' + (c == null ? '<i>' + (cap && i === f ? 'اختار كارت' : '') + '</i>' : '<img src="' + pic(q.o[c][1]) + '" alt="' + esc(q.o[c][0]) + '">') + '</button>'; }).join('') + '</div><div class="cds">' + q.o.map(function (c, i) { return v.indexOf(i) >= 0 ? '' : '<button data-k="' + i + '" aria-label="' + esc(c[0]) + '"' + (cap ? '' : ' disabled') + '><img src="' + pic(c[1]) + '" alt=""></button>'; }).join('') + '</div></div>';
      if (!cap) return;
      Array.from(box.querySelectorAll('[data-s]')).forEach(function (b) { b.onclick = function () { at = +b.dataset.s; v[at] = null; put(); }; });
      Array.from(box.querySelectorAll('[data-k]')).forEach(function (b) { b.onclick = function () { if (f < 0) return; v[f] = +b.dataset.k; at = -1; buzz(25); put(); }; });
    });
  }
  // «Fishbone»
  var BC = ['#d31145', '#2b7fe0', '#15916a', '#b86a00', '#7a4fd0', '#0f8b9a'];
  function sort(box, q, api, cap, T0) {
    var at = -1;
    return board(box, api, cap, T0, q.o.length, function (v, put) {
      var c = at >= 0 ? at : v.indexOf(null);
      box.innerHTML = '<div class="srt">' + (c >= 0 ? '<div class="now"><small>سبب ' + (v.filter(function (x) { return x != null; }).length + 1 > q.o.length ? q.o.length : v.filter(function (x) { return x != null; }).length + 1) + ' من ' + q.o.length + '</small>' + esc(q.o[c]) + '</div>' : '<div class="now"><small>خلصتوا الكروت ✓</small>دوس على سبب تحت لو عايز تغيّره</div>') + '<div class="bn">' + q.cat.map(function (n, i) { return '<button data-c="' + i + '" style="background:' + BC[i] + '"' + (cap && c >= 0 ? '' : ' disabled') + '>' + esc(n) + '</button>'; }).join('') + '</div><div class="dn">' + q.o.map(function (o, i) { return v[i] == null ? '' : '<button data-r="' + i + '" style="border-color:' + BC[v[i]] + '"' + (cap ? '' : ' disabled') + '><span>' + esc(o) + '</span><b>' + esc(q.cat[v[i]]) + '</b></button>'; }).join('') + '</div></div>';
      if (!cap) return;
      Array.from(box.querySelectorAll('[data-c]')).forEach(function (b) { b.onclick = function () { v[c] = +b.dataset.c; at = -1; buzz(25); put(); }; });
      Array.from(box.querySelectorAll('[data-r]')).forEach(function (b) { b.onclick = function () { at = +b.dataset.r; v[at] = null; put(); }; });
    });
  }
  return { erase: erase, bins: bins, spot: spot, path: path, sort: sort, pic: pic, BC: BC, race: race, river: river, quest: quest, power: power, face: face, chest: chest, plant: plant, KEY: KEY, AN: AN };
})();
