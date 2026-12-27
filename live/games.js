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
  // «الكنز»: everyone reads the three questions, the captain turns the dials
  function lock(box, q, api, cap) {
    var v = [null, null, null], at = 0, wait = 0, live = 1;
    function draw() {
      var x = q.qs[at]; box.innerHTML = '<div class="lk"><div class="dial" dir="ltr">' + v.map(function (d, i) { return '<button data-d="' + i + '" class="' + (i === at ? 'on' : '') + '"><small>سؤال ' + (i + 1) + '</small><b class="osw">' + (d == null ? '·' : d + 1) + '</b></button>'; }).join('') + '</div><p class="big" style="font-size:18px">' + esc(x.q) + '</p><div class="opts">' + x.o.map(function (o, i) { return '<button class="op cn' + (v[at] === i ? ' on' : '') + '" data-v="' + i + '" style="min-height:48px;padding:8px 10px;font-size:16px"><i>' + (i + 1) + '</i>' + esc(o) + '</button>'; }).join('') + '</div>' + (cap ? '<button class="btn" data-open' + (v.indexOf(null) >= 0 || wait ? ' disabled' : '') + '>' + (wait ? 'القفل ما فتحش. ' + wait : 'افتح القفل 🔓') + '</button>' : '<p class="sub ctr">ناقشوا سوا، والكابتن ★ هو اللي بيفتح القفل.</p>') + '</div>';
      Array.from(box.querySelectorAll('[data-d]')).forEach(function (b) { b.onclick = function () { at = +b.dataset.d; draw(); }; });
      Array.from(box.querySelectorAll('[data-v]')).forEach(function (b) { b.onclick = function () { v[at] = +b.dataset.v; var n = v.indexOf(null); if (n >= 0) at = n; draw(); }; });
      var o = box.querySelector('[data-open]'); if (o) o.onclick = function () { api.put(v.slice(), 1); wait = 6; draw(); buzz(60); var h = setInterval(function () { if (!live || --wait <= 0) { clearInterval(h); wait = 0; if (live) draw(); } }, 1000); };
    }
    draw(); return function () { live = 0; };
  }
  // «اللمبي 8 كيلووات»: the captain works the switches; the team decides
  function power(box, q, api, cap) {
    var v = q.L.map(function () { return 2; }), live = 1;
    function draw() {
      var k = LV.kw(q.L, v), top = box.querySelector('.pwl') ? box.querySelector('.pwl').scrollTop : 0;
      box.innerHTML = '<div class="pw"><div class="kw ' + (k <= 4 ? 'ok' : '') + '"><b class="osw">' + k.toFixed(1) + '</b><span>كيلووات · المطلوب 4 أو أقل</span></div>' + (cap ? '' : '<p class="sub">دي الأحمال. قولوا للكابتن ★ يقفل إيه.</p>') + '<div class="pwl">' + q.L.map(function (l, i) { return '<button data-i="' + i + '" class="s' + v[i] + '"' + (cap ? '' : ' disabled') + '><span>' + esc(l.n) + '</span><b>' + ['مقفول', 'نص', 'شغال'][v[i]] + '</b></button>'; }).join('') + '</div></div>'; box.querySelector('.pwl').scrollTop = top;
      if (cap) Array.from(box.querySelectorAll('[data-i]')).forEach(function (b) { b.onclick = function () { if (!live) return; var i = +b.dataset.i; v[i] = q.L[i].l ? (v[i] + 2) % 3 : v[i] ? 0 : 2; draw(); api.put(v.slice()); }; });
    }
    draw(); return function () { live = 0; };
  }
  return { race: race, river: river, lock: lock, power: power, face: face };
})();
