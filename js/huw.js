// «جحيم تحت الماء» — the game screen. Rules live in huw-rules.js; the server re-checks every move.
var HUW = (function () {
  var C = [
    { k: 'R', a: 'مياه الأمطار', s: 'الأمطار', n: 'Rainwater', t: 'in' },
    { k: 'S', a: 'المياه السطحية', s: 'السطحية', n: 'Surface Water', t: 'in' },
    { k: 'G', a: 'المياه الجوفية', s: 'الجوفية', n: 'Groundwater', t: 'in' },
    { k: 'V', a: 'بخار الماء', s: 'البخار', n: 'Water Vapour', t: 'out' },
    { k: 'P', a: 'المياه في المنتج', s: 'المنتج', n: 'Product Water', t: 'out' },
    { k: 'W', a: 'مياه الصرف', s: 'الصرف', n: 'Wastewater', t: 'out' }
  ];
  var NM = {}; C.forEach(function (c) { NM[c.k] = c; });
  var SIDE = { L: 'البداية', R: 'الوصول' };
  var $ = function (id) { return document.getElementById(id); };
  var S, moves, busy, t0, tick, runId, DR = {}, onWin, onLose, practice = false;

  // ---- drawings (drop + hard hat; inputs blue, outputs brown — same colours as the station helmets) ----
  function svg(k) {
    var inp = HUWRULES.KIND[k];
    var body = inp ? ['#7fdcff', '#1d8fc9'] : ['#c79362', '#6b4220'];
    var hat = inp ? ['#2ab0e0', '#0b4f6c'] : ['#b5783e', '#4d2c18'];
    var face = inp
      ? '<circle cx="24" cy="44" r="4.6" fill="#fff"/><circle cx="36" cy="44" r="4.6" fill="#fff"/><circle cx="25" cy="45" r="2.4" fill="#123"/><circle cx="37" cy="45" r="2.4" fill="#123"/><path d="M24 53q6 6 12 0" stroke="#123" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="17" cy="51" r="3" fill="#ff9bb0" opacity=".6"/><circle cx="43" cy="51" r="3" fill="#ff9bb0" opacity=".6"/>'
      : '<path d="M18 39l9 3M42 39l-9 3" stroke="#2a1405" stroke-width="3" stroke-linecap="round"/><ellipse cx="24" cy="46" rx="4.2" ry="3.4" fill="#ffe14a"/><ellipse cx="36" cy="46" rx="4.2" ry="3.4" fill="#ffe14a"/><circle cx="24" cy="46.5" r="1.8" fill="#200"/><circle cx="36" cy="46.5" r="1.8" fill="#200"/><path d="M23 56q7-5 14 0" stroke="#2a1405" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 60 66" aria-hidden="true"><defs><linearGradient id="b' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + body[0] + '"/><stop offset="1" stop-color="' + body[1] + '"/></linearGradient>' +
      '<linearGradient id="h' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + hat[0] + '"/><stop offset="1" stop-color="' + hat[1] + '"/></linearGradient></defs>' +
      '<path d="M30 14C30 14 7 38 7 49a23 23 0 0 0 46 0C53 38 30 14 30 14z" fill="url(#b' + k + ')" stroke="' + body[1] + '" stroke-width="2.5"/>' +
      '<ellipse cx="20" cy="40" rx="3.5" ry="6" fill="#fff" opacity=".35" transform="rotate(20 20 40)"/>' + face +
      '<path d="M15 24a15 13 0 0 1 30 0z" fill="url(#h' + k + ')" stroke="#ffd24a" stroke-width="1.6"/><rect x="11" y="23" width="38" height="4.5" rx="2.2" fill="url(#h' + k + ')" stroke="#ffd24a" stroke-width="1.4"/><rect x="28" y="11.5" width="4" height="12" rx="2" fill="#ffd24a" opacity=".9"/></svg>';
  }
  var BOAT = '<svg viewBox="0 0 140 40" preserveAspectRatio="none"><defs><linearGradient id="bt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9a35a"/><stop offset="1" stop-color="#7a4a1e"/></linearGradient></defs>' +
    '<path d="M2 6h136l-14 28q-2 4-7 4H23q-5 0-7-4z" fill="url(#bt)" stroke="#ffd24a" stroke-width="2"/><path d="M8 12h124" stroke="#5a3515" stroke-width="2"/><path d="M14 20h112" stroke="#5a3515" stroke-width="1.5" opacity=".6"/></svg>';

  function geo() {
    var sc = $('sc'), W = sc.clientWidth, H = sc.clientHeight, bw = W * 0.28, z = Math.min(52, (bw - 14) / 2);
    return { W: W, H: H, bw: bw, z: z, bW: 2 * z + 34, bY: H * 0.62 };
  }
  // internal L (start) is drawn on the RIGHT; R (finish) on the LEFT
  function boatX(g) { return S.boat === 'L' ? g.W - g.bw - g.bW - 4 : g.bw + 4; }
  function layout() {
    var g = geo(), b = $('boat');
    b.style.width = g.bW + 'px'; b.style.top = g.bY + 'px'; b.style.left = boatX(g) + 'px';
    $('bankR').classList.toggle('here', S.boat === 'L'); $('bankL').classList.toggle('here', S.boat === 'R');
    C.forEach(function (c) {
      var d = DR[c.k], w = S.where[c.k], x, y;
      d.style.width = g.z + 'px';
      d.classList.toggle('sel', w === 'B');
      if (w === 'B') { var i = S.seat.indexOf(c.k); x = boatX(g) + 12 + i * (g.z + 8); y = g.bY - g.z + 6; }
      else {
        var l = C.filter(function (q) { return S.where[q.k] === w; }).map(function (q) { return q.k; }), j = l.indexOf(c.k);
        var bx = w === 'L' ? g.W - g.bw + 4 : 6;
        x = bx + (j % 2) * (g.z + 6); y = 34 + Math.floor(j / 2) * (g.z + 26);
      }
      d.style.left = x + 'px'; d.style.top = y + 'px';
    });
    $('tp').textContent = moves.length;
  }
  function build() {
    $('boat').innerHTML = BOAT;
    C.forEach(function (c) {
      if (DR[c.k]) return;
      var d = document.createElement('div'); d.className = 'dr'; d.setAttribute('role', 'button');
      d.setAttribute('aria-label', c.a); d.innerHTML = svg(c.k) + '<small>' + c.s + '</small>';
      d.onclick = function () { pick(c.k); };
      $('sc').appendChild(d); DR[c.k] = d;
    });
  }
  function hop(k) { var d = DR[k]; d.classList.remove('hop'); void d.offsetWidth; d.classList.add('hop'); }
  function shake(k) { var d = DR[k]; d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); }
  function msg(t, c) { $('msg').innerHTML = t; $('msg').className = c || 'good'; }

  function pick(k) {
    if (busy || !S) return;
    var c = NM[k], w = S.where[k];
    if (w === 'B') { S.seat = S.seat.filter(function (x) { return x !== k; }); S.where[k] = S.boat; hop(k); layout(); msg('«' + c.a + '» رجعت للضفة.'); return; }
    if (w !== S.boat) { shake(k); msg('القارب على ضفة ' + SIDE[S.boat] + '، و«' + c.a + '» مش هتعرف توصله.', 'bad'); return; }
    if (S.seat.length >= 2) { shake(k); msg('القاعدة 2: القارب بيشيل شخصيتين بالكتير.', 'bad'); return; }
    S.seat.push(k); S.where[k] = 'B'; hop(k); layout();
    msg('«' + c.a + '» نطّت في القارب! ' + (S.seat.length < 2 ? 'اختار كمان واحدة أو ' : '') + 'دوس «أبحر».');
  }

  function sail() {
    if (busy || !S) return;
    if (!S.seat.length) { msg('القاعدة 3: القارب مايبحرش فاضي. دوس على شخصية الأول.', 'bad'); return; }
    busy = true;
    var pass = S.seat.slice();
    moves.push(pass.slice());
    pass.forEach(function (k) { DR[k].classList.add('sail'); });
    S.boat = S.boat === 'L' ? 'R' : 'L'; layout(); msg('القارب بيبحر…');
    setTimeout(function () {
      pass.forEach(function (k) { DR[k].classList.remove('sail'); S.where[k] = S.boat; });
      S.seat = []; layout(); pass.forEach(hop);
      setTimeout(function () {
        busy = false;
        var l = [], r = [];
        C.forEach(function (c) { (S.where[c.k] === 'L' ? l : r).push(c.k); });
        var badSide = HUWRULES.bad(l) ? 'L' : HUWRULES.bad(r) ? 'R' : null;
        if (badSide) {
          var arr = badSide === 'L' ? l : r, a = arr.filter(function (k) { return HUWRULES.KIND[k]; }).length;
          stop(); onLose && onLose('على ضفة ' + SIDE[badSide] + ' بقى فيه ' + num(arr.length - a, 'مخرج', 'مخرجات') + ' قصاد ' + num(a, 'مدخل', 'مدخلات') + ' بس. الميزان اختل!');
          return;
        }
        if (C.every(function (c) { return S.where[c.k] === 'R'; })) { stop(); onWin && onWin({ moves: moves.slice(), clientMs: Date.now() - t0, runId: runId, practice: practice }); }
        else msg('الرحلة ' + moves.length + ' وصلت بسلام. كمّل!');
      }, 650);
    }, 1850);
  }

  function num(n, one, many) { return n === 1 ? one + ' واحد' : n === 2 ? (one === 'مخرج' ? 'مخرجين' : 'مدخلين') : n + ' ' + many; }
  function stop() { clearInterval(tick); tick = null; }
  function fmt(ms) { var s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function fmtP(ms) { return fmt(ms) + '.' + (Math.floor(ms / 100) % 10); }

  function start(opts) {
    runId = opts.runId || null; practice = !runId; onWin = opts.onWin; onLose = opts.onLose;
    S = { where: { R: 'L', S: 'L', G: 'L', V: 'L', P: 'L', W: 'L' }, boat: 'L', seat: [] };
    moves = []; busy = false;
    build(); Object.keys(DR).forEach(function (k) { DR[k].classList.remove('sail'); });
    layout();
    t0 = Date.now(); stop();
    tick = setInterval(function () { $('tm').textContent = fmt(Date.now() - t0); }, 250);
    $('tm').textContent = '00:00';
    msg(practice ? 'وضع تمرين (مفيش اتصال بالسيرفر، الوقت مش هيتسجل). دوس على شخصية تنط في القارب.' : 'الوقت شغال! دوس على شخصية تنط في القارب، وبعدين «أبحر».');
  }

  window.addEventListener('resize', function () { if (S) layout(); });
  return { start: start, sail: sail, stop: stop, fmt: fmt, fmtP: fmtP, CHARS: C,
    // test hook: lets the automated test play exact moves
    _pick: pick, _state: function () { return S; } };
})();
