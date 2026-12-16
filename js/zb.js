// «ازاي تخنق زينب؟» — the game screen (canvas). Rules + item list live in zb-rules.js; the server replays the deposit log.
// Art: Gemini (Nano Banana) generations in assets/zb/, cut out and sized for phones.
var ZBG = (function () {
  var W = 960, H = 720, FLOOR = 478, FEET = 702;
  var BX = function (i) { return 524 + i * 97; };            // bin centres (right side of the kitchen)
  var BIN_W = 94, BIN_H = 168;
  var PSPEED = 260, PSPEED_CARRY = 220;
  var CFG = { zs: 175, th: 2, cd: 5.5, lives: 3 };           // Zeinab chase speed, mistakes to trigger a chase, chase seconds
  var MAD = ['هو إحنا مش اتفقنا نفرز صح؟!', 'إنت بتتعلم ولا بتستفزني؟!', 'أنا هتجنن منك!', 'إيه العك ده؟!', 'بص على الصندوق قبل ما ترمي!', 'يا نهار أبيض! إنت قصدك تتعبني؟!', 'لأ لأ لأ! مش كده!'];
  var OK = ['أهو كده! برافو!', 'الله! أخيرًا فهمت!', 'صح! كمّل.', 'كنت فاقدة الأمل بس ماشي.', 'شاطر! كده الكلام.'];
  var R = ZBRULES, IMG = {}, ready = false, onReady = [];
  var cv, X, raf, S, onWin, onLose, runId, practice, timeLimit, t0, lastTs, log;
  var K = { l: 0, r: 0 };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- assets ----------
  var NAMES = ['bg', 'z_calm', 'z_angry', 'z_run', 'p_idle', 'p_walk', 'p_carry', 'bin0', 'bin1', 'bin2', 'bin3', 'bin4', 'f_calm', 'f_sus', 'f_ann', 'f_fur', 'f_happy']
    .concat(R.ITEMS.map(function (it) { return 'it_' + it[0]; }));
  function preload(cb) {
    if (ready) return cb && cb();
    if (cb) onReady.push(cb);
    if (preload.started) return; preload.started = true;
    var left = NAMES.length;
    NAMES.forEach(function (n) {
      var im = new Image(); im.decoding = 'async';
      im.onload = im.onerror = function () { if (--left === 0) { ready = true; onReady.splice(0).forEach(function (f) { f(); }); } };
      im.src = 'assets/zb/' + n + (n === 'bg' || n.indexOf('f_') === 0 ? '.jpg' : '.png') + '?v=1.5.0';
      IMG[n] = im;
    });
  }
  function ok(im) { return im && im.complete && im.naturalWidth > 0; }

  // ---------- helpers ----------
  var rnd = function (a, b) { return a + Math.random() * (b - a); }, pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  function shuf(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fmt(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function fmtP(ms) { return fmt(ms) + '.' + (Math.floor(ms / 100) % 10); }
  function nearBin() { for (var i = 0; i < 5; i++) if (Math.abs(S.px - BX(i)) < 44) return i; return -1; }
  function nearItem() { var bi = -1, bd = 60; S.fl.forEach(function (f, i) { var d = Math.abs(f.x - S.px); if (d < bd) { bd = d; bi = i; } }); return bi; }
  function say(t, d) { S.say = t; S.sayT = d || 2.4; }
  function fx(o) { S.fx.push(Object.assign({ life: 1, max: 1, vy: -60, size: 34, col: '#fff' }, o)); }
  function expr() {
    if (S.zt > 0 && S.zexp) return S.zexp;
    if (S.chase > 0) return 'fur';
    return ['calm', 'sus', 'ann', 'fur'][Math.min(S.anger, 3)];
  }

  // ---------- sound (Web Audio, no files) ----------
  var AC = null, muted = false;
  try { muted = localStorage.getItem('zbMute') === '1'; } catch (e) {}
  function au() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); }
  function tone(f, d, ty, v, f2, dl) {
    if (muted || !AC) return; var t = AC.currentTime + (dl || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = ty || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.03);
  }
  var SFX = {
    pick: function () { tone(520, 0.1, 'square', 0.07, 900); }, drop: function () { tone(300, 0.12, 'triangle', 0.15, 120); },
    good: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.15, 'triangle', 0.15, 0, i * 0.08); }); },
    bad: function () { tone(220, 0.5, 'sawtooth', 0.16, 70); tone(140, 0.5, 'square', 0.08, 60, 0.1); },
    shout: function () { tone(420, 0.6, 'sawtooth', 0.14, 150); }, step: function () { tone(90, 0.05, 'square', 0.03); },
    chase: function () { tone(600, 0.15, 'square', 0.05, 420); }, lose: function () { [400, 330, 260, 160].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.12, 0, i * 0.2); }); }
  };
  function setMute(m) { muted = m; try { localStorage.setItem('zbMute', m ? '1' : '0'); } catch (e) {} if ($('zbSnd')) $('zbSnd').textContent = m ? '🔇' : '🔊'; }

  // ---------- game flow ----------
  function start(opts) {
    au(); runId = opts.runId || null; practice = !runId; onWin = opts.onWin; onLose = opts.onLose;
    timeLimit = (opts.timeSec || 180) * 1000;
    cv = $('zbCv'); X = cv.getContext('2d');
    var items = shuf(R.ITEMS.map(function (it) { return it[0]; }));
    S = { fl: items.map(function (id, i) { return { id: id, x: 112 + (i % 10) * 36 + (Math.floor(i / 10) % 2) * 18 + rnd(-5, 5), y: 548 + Math.floor(i / 10) * 66 + rnd(-10, 10), r: rnd(-0.35, 0.35) }; }),
      carry: null, px: 470, face: -1, walk: 0, stun: 0, inv: 0, anger: 0, angerT: 0, ok: 0, mist: 0, lives: CFG.lives,
      chase: 0, chT: 0, zx: 70, zface: 1, zwalk: 0, zexp: null, zt: 0, say: '', sayT: 0, hint: '', hintT: 0, hintBad: false,
      pop: [0, 0, 0, 0, 0], fx: [], over: false, target: null, stepT: 0, ms: 0 };
    log = []; K.l = K.r = 0;
    t0 = performance.now(); lastTs = t0;
    say('أنا شايفاك… افرز صح!', 2.6);
    resize(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    preload(function () {});
  }
  function stop() { cancelAnimationFrame(raf); raf = null; if (S) S.over = true; K.l = K.r = 0; }

  function action() {
    if (!S || S.over || S.stun > 0) return; au();
    if (S.carry) {
      var b = nearBin();
      if (b >= 0) deposit(b);
      else { S.fl.push({ id: S.carry, x: S.px, y: rnd(545, 685), r: rnd(-0.3, 0.3) }); S.carry = null; SFX.drop(); }
    } else {
      var i = nearItem();
      if (i >= 0) pickUp(i);
    }
  }
  function pickUp(i) { S.carry = S.fl.splice(i, 1)[0].id; SFX.pick(); if (R.ITEMS[R.IDX[S.carry]][2] === 4) { S.zexp = 'sus'; S.zt = 0.9; } }
  function deposit(b) {
    var id = S.carry, it = R.ITEMS[R.IDX[id]]; S.carry = null; S.pop[b] = 0.4; SFX.drop();
    log.push([id, b, Math.round(S.ms)]);
    fx({ img: 'it_' + id, x: BX(b), y: FEET - BIN_H - 10, vy: 90, life: 0.4, max: 0.4, shrink: 1, size: 56 });
    var glass = id === 'glass' ? ' — لفّها كويس في ورق جرايد' : id === 'syringe' ? ' — في عبوة مقفولة' : '';
    if (it[2] === b) {
      S.ok++; S.anger = Math.max(0, S.anger - 1); S.zexp = 'happy'; S.zt = 1.4; say(pick(OK), 1.8); SFX.good();
      fx({ txt: '✔', x: BX(b), y: FEET - BIN_H - 40, col: '#7CFC7C', size: 44 });
      S.hint = '✔ ' + it[1] + ' ← ' + R.BINS[b].n + glass; S.hintT = 2.2; S.hintBad = false;
      if (!S.fl.length && !S.carry) end(true);
    } else {
      S.mist++; S.anger++; S.angerT = 0; SFX.bad(); setTimeout(SFX.shout, 150); S.zexp = 'fur'; S.zt = 2.2;
      say(id === 'syringe' && Math.random() < 0.6 ? 'دي سرنجة يا بني آدم! إنت بتعمل إيه؟!' : Math.random() < 0.5 ? 'إنت بتحط ' + it[1] + ' في ' + R.BINS[b].n + ' يا عبقري؟!' : pick(MAD), 2.6);
      fx({ txt: '✘', x: BX(b), y: FEET - BIN_H - 40, col: '#ff6b6b', size: 44 });
      S.hint = '✘ ' + it[1] + ' مكانها: ' + R.BINS[it[2]].n + glass; S.hintT = 3; S.hintBad = true; S.stun = 0.6;
      S.fl.push({ id: id, x: rnd(120, 450), y: rnd(545, 685), r: rnd(-0.4, 0.4) });
      if (S.anger >= CFG.th && S.chase <= 0) { S.chase = CFG.cd; say('تعالى هنا!', 1.5); }
    }
  }
  function caught() {
    S.lives--; S.stun = 1.1; S.inv = 2.6; S.chase = 0; S.target = null;
    if (S.carry) { S.fl.push({ id: S.carry, x: S.px, y: rnd(545, 685), r: 0 }); S.carry = null; }
    S.zexp = 'fur'; S.zt = 1.6; say('مسكتك! دلوقتي اتفرز إنت!', 2); SFX.shout();
    fx({ txt: '💔', x: S.px, y: FEET - 290, size: 50 });
    S.px = Math.max(40, Math.min(920, S.px + (S.px > S.zx ? 1 : -1) * 110)); S.anger = Math.max(1, S.anger - 2);
    if (S.lives <= 0) end(false, 'caught');
  }
  function end(win, why) {
    S.over = true; K.l = K.r = 0; draw();
    if (win) { setTimeout(function () { onWin && onWin({ log: log.slice(), clientMs: Math.round(S.ms), mistakes: S.mist, runId: runId, practice: practice }); }, 700); }
    else { SFX.lose(); setTimeout(function () { onLose && onLose(why === 'time' ? '⏰ الوقت خلص والزبالة لسه في المطبخ!' : '💔 زينب مسكتك ' + CFG.lives + ' مرات!'); }, 700); }
  }

  // ---------- update ----------
  function update(dt) {
    S.ms += dt * 1000;
    ['stun', 'inv', 'zt', 'sayT', 'hintT'].forEach(function (k) { if (S[k] > 0) S[k] -= dt; });
    for (var i = 0; i < 5; i++) if (S.pop[i] > 0) S.pop[i] -= dt;
    S.fx = S.fx.filter(function (f) { f.y += f.vy * dt; return (f.life -= dt) > 0; });
    var mv = 0;
    if (S.stun <= 0) {
      if (K.l || K.r) { S.target = null; mv = (K.r ? 1 : 0) - (K.l ? 1 : 0); }
      else if (S.target) {
        var d = S.target.x - S.px;
        if (Math.abs(d) < 6) { var t = S.target; S.target = null; if (t.item && !S.carry && S.fl.indexOf(t.item) >= 0) pickUp(S.fl.indexOf(t.item)); else if (t.act) action(); }
        else mv = Math.sign(d);
      }
    }
    if (mv) {
      var sp = S.carry ? PSPEED_CARRY : PSPEED, nx = S.px + mv * sp * dt;
      if (S.target && Math.sign(S.target.x - nx) !== mv) nx = S.target.x;
      S.face = mv; S.px = Math.max(30, Math.min(930, nx)); S.walk += dt * 11;
      if ((S.stepT -= dt) <= 0) { SFX.step(); S.stepT = 0.26; }
    } else S.walk = 0;
    if (S.ms >= timeLimit) return end(false, 'time');
    if (S.anger > 0 && (S.angerT += dt) > 14) { S.anger--; S.angerT = 0; }
    if (S.chase > 0) {
      S.chase -= dt; S.zwalk += dt * 14; var dz = S.px - S.zx; S.zface = dz >= 0 ? 1 : -1;
      S.zx += Math.sign(dz) * Math.min(Math.abs(dz), CFG.zs * dt);
      if ((S.chT -= dt) <= 0) { SFX.chase(); S.chT = 0.32; }
      if (Math.abs(dz) < 46 && S.inv <= 0) caught();
    } else {
      var hd = 70 - S.zx; if (Math.abs(hd) > 3) { S.zx += Math.sign(hd) * 80 * dt; S.zwalk += dt * 8; S.zface = hd > 0 ? 1 : -1; } else { S.zface = 1; S.zwalk = 0; }
    }
    hud();
  }
  function hud() {
    $('zbLives').textContent = '❤️'.repeat(Math.max(0, S.lives)) + '🖤'.repeat(CFG.lives - Math.max(0, S.lives));
    $('zbTime').textContent = fmt(timeLimit - S.ms); $('zbTime').classList.toggle('low', timeLimit - S.ms < 30000);
    $('zbDone').textContent = S.ok + '/' + R.ITEMS.length;
    $('zbMist').textContent = S.mist;
    var e = expr(), f = IMG['f_' + (e === 'happy' ? 'happy' : e)];
    var face = $('zbFace'); if (ok(f) && face.dataset.e !== e) { face.src = f.src; face.dataset.e = e; }
    $('zbMood').textContent = { calm: 'هادية', sus: 'مستغربة', ann: 'متعصبة', fur: 'غاضبة جداً', happy: 'مبسوطة' }[e];
    face.classList.toggle('mad', e === 'fur');
  }

  // ---------- drawing ----------
  function sprite(name, x, feetY, h, flip, rot, bob, sx) {
    var im = IMG[name]; if (!ok(im)) return;
    var w = h * im.naturalWidth / im.naturalHeight;
    X.save(); X.translate(x, feetY + (bob || 0)); if (rot) X.rotate(rot); X.scale((flip ? -1 : 1) * (sx || 1), 1);
    X.drawImage(im, -w / 2, -h, w, h); X.restore();
  }
  function shadow(x, w) { X.save(); X.fillStyle = 'rgba(30,10,30,.28)'; X.beginPath(); X.ellipse(x, FEET + 2, w, w * 0.2, 0, 0, 7); X.fill(); X.restore(); }
  function bubble(t, x, y) {
    X.save(); var fs = 26; X.font = '800 ' + fs + 'px Cairo, Tahoma, Arial'; var w = X.measureText(t).width;
    if (w > 520) { fs = Math.floor(fs * 520 / w); X.font = '800 ' + fs + 'px Cairo, Tahoma, Arial'; w = X.measureText(t).width; }
    var bw = w + 34, bh = fs + 26, bx = Math.max(8, Math.min(W - 8 - bw, x - bw / 2));
    X.fillStyle = '#fff'; X.strokeStyle = '#3a1e08'; X.lineWidth = 4;
    X.beginPath(); X.roundRect(bx, y - bh / 2, bw, bh, 18); X.fill(); X.stroke();
    X.beginPath(); X.moveTo(x - 10, y + bh / 2 - 2); X.lineTo(x + 2, y + bh / 2 + 20); X.lineTo(x + 14, y + bh / 2 - 2); X.fill(); X.stroke();
    X.fillRect(x - 8, y + bh / 2 - 6, 20, 6);
    X.fillStyle = '#2a1406'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.direction = 'rtl'; X.fillText(t, bx + bw / 2, y + 2); X.restore();
  }
  function drawBin(i) {
    var pop = Math.max(0, S ? S.pop[i] : 0), hot = S && S.carry && nearBin() === i, x = BX(i);
    shadow(x, 40);
    X.save(); X.translate(x, FEET); X.scale(1 + pop * 0.15, 1 + pop * 0.3);
    var im = IMG['bin' + i];
    if (ok(im)) { var h = BIN_H, w = h * im.naturalWidth / im.naturalHeight; if (hot) { X.shadowColor = '#fff6a0'; X.shadowBlur = 26; } X.drawImage(im, -w / 2, -h, w, h); X.shadowBlur = 0; }
    // label in real fonts
    var b = R.BINS[i]; X.font = '900 17px Cairo, Tahoma, Arial'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.direction = 'rtl';
    var lw = Math.max(62, X.measureText(b.s).width + 16);
    X.fillStyle = 'rgba(255,250,235,.95)'; X.strokeStyle = b.c; X.lineWidth = 3;
    X.beginPath(); X.roundRect(-lw / 2, -BIN_H * 0.36 - 15, lw, 30, 8); X.fill(); X.stroke();
    X.fillStyle = '#2a1406'; X.fillText(b.s, 0, -BIN_H * 0.36 + 1);
    X.restore();
  }
  function drawItem(f, near) {
    X.save(); X.translate(f.x, f.y); X.rotate(f.r);
    X.fillStyle = 'rgba(30,10,30,.25)'; X.beginPath(); X.ellipse(0, 22, 30, 7, 0, 0, 7); X.fill();
    if (near) { X.shadowColor = '#fff6a0'; X.shadowBlur = 22; }
    var im = IMG['it_' + f.id]; if (ok(im)) { var s = 76, w = s * im.naturalWidth / Math.max(im.naturalWidth, im.naturalHeight), h = s * im.naturalHeight / Math.max(im.naturalWidth, im.naturalHeight); X.drawImage(im, -w / 2, 24 - h, w, h); }
    X.restore();
    if (near) label(R.ITEMS[R.IDX[f.id]][1], f.x, f.y - 52);
  }
  function label(t, x, y) {
    X.save(); X.font = '800 19px Cairo, Tahoma, Arial'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.direction = 'rtl';
    var w = X.measureText(t).width + 18; x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x)); X.fillStyle = 'rgba(20,8,4,.8)'; X.beginPath(); X.roundRect(x - w / 2, y - 15, w, 30, 10); X.fill();
    X.fillStyle = '#fff'; X.fillText(t, x, y + 1); X.restore();
  }
  function drawPlayer() {
    var moving = S.walk > 0, step = Math.sin(S.walk), bob = moving ? -Math.abs(step) * 7 : Math.sin(performance.now() / 400) * 1.5;
    var name = S.carry ? 'p_carry' : moving ? 'p_walk' : 'p_idle';
    shadow(S.px, 44);
    X.save(); if (S.inv > 0 && Math.floor(S.inv * 10) % 2) X.globalAlpha = 0.45;
    sprite(name, S.px, FEET, 262, S.face < 0, moving ? step * 0.04 : 0, bob, moving ? 1 + Math.cos(S.walk * 2) * 0.03 : 1);
    X.restore();
    if (S.carry) {
      var im = IMG['it_' + S.carry], hx = S.px + S.face * 50, hy = FEET - 146 + bob;
      if (ok(im)) { var s = 76, w = s * im.naturalWidth / Math.max(im.naturalWidth, im.naturalHeight), h = s * im.naturalHeight / Math.max(im.naturalWidth, im.naturalHeight); X.drawImage(im, hx - w / 2, hy - h / 2, w, h); }
      label(R.ITEMS[R.IDX[S.carry]][1], S.px, FEET - 292 + bob);
    }
    if (S.anger >= 2 || S.chase > 0) { X.font = '30px sans-serif'; X.textAlign = 'center'; X.fillText('💦', S.px - S.face * 38, FEET - 268); }
    if (S.stun > 0) { X.font = '32px sans-serif'; X.textAlign = 'center'; X.fillText('💫', S.px, FEET - 280); }
  }
  function drawZeinab() {
    var ch = S.chase > 0, e = expr(), mad = e === 'fur' || e === 'ann';
    var name = ch ? 'z_run' : mad ? 'z_angry' : 'z_calm';
    var step = Math.sin(S.zwalk), bob = ch ? -Math.abs(step) * 10 : S.zwalk ? -Math.abs(step) * 4 : Math.sin(performance.now() / 500) * 1.5;
    var shake = e === 'fur' && !ch ? Math.sin(performance.now() / 30) * 2 : 0;
    shadow(S.zx, 46);
    sprite(name, S.zx + shake, FEET, ch ? 282 : 272, S.zface < 0, ch ? step * 0.05 : 0, bob);
    if (e === 'fur') { X.font = '38px sans-serif'; X.textAlign = 'center'; X.fillText('💢', S.zx + S.zface * 52, FEET - 300); }
  }
  function draw() {
    X.clearRect(0, 0, W, H);
    var bg = IMG.bg;
    if (ok(bg)) { var sy = bg.naturalHeight * 0.2, sh = bg.naturalHeight - sy, sw = Math.min(bg.naturalWidth, sh * W / H); X.drawImage(bg, 0, sy, sw, sh, 0, 0, W, H); }
    else { X.fillStyle = '#4a2e1c'; X.fillRect(0, 0, W, H); }
    if (!S) return;
    for (var i = 0; i < 5; i++) drawBin(i);
    var near = !S.carry ? nearItem() : -1;
    S.fl.map(function (f, i) { return [f, i]; }).sort(function (a, b) { return a[0].y - b[0].y; }).forEach(function (p) { drawItem(p[0], p[1] === near); });
    if (S.chase > 0) { drawPlayer(); drawZeinab(); } else { drawZeinab(); drawPlayer(); }
    S.fx.forEach(function (f) {
      X.save(); X.globalAlpha = Math.min(1, f.life / f.max * 1.5);
      if (f.img) { var im = IMG[f.img], s = f.size * (f.shrink ? f.life / f.max : 1); if (ok(im)) X.drawImage(im, f.x - s / 2, f.y - s / 2, s, s); }
      else { X.font = '900 ' + f.size + 'px Cairo, Tahoma, Arial'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillStyle = f.col; X.strokeStyle = '#000'; X.lineWidth = 5; X.strokeText(f.txt, f.x, f.y); X.fillText(f.txt, f.x, f.y); }
      X.restore();
    });
    if (S.sayT > 0) bubble(S.say, Math.max(150, S.zx + 40), FEET - 330);
    var msg = S.hintT > 0 ? S.hint : '';
    if (msg) {
      X.save(); X.font = '800 22px Cairo, Tahoma, Arial'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.direction = 'rtl';
      var w = Math.min(W - 20, X.measureText(msg).width + 30); X.fillStyle = 'rgba(15,6,3,.82)'; X.beginPath(); X.roundRect(W / 2 - w / 2, 14, w, 40, 14); X.fill();
      X.fillStyle = S.hintBad ? '#ff9a9a' : '#b9ffb0'; X.fillText(msg, W / 2, 35); X.restore();
    }
  }
  function loop(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0); lastTs = ts;
    if (S && !S.over) update(dt);
    if (S) draw();
    if (S && !S.over) raf = requestAnimationFrame(loop);
  }
  function resize() {
    if (!cv) return; var dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 360;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * H / W);
    X.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    if (S) draw();
  }

  // ---------- input ----------
  function tapAt(ev) {
    if (!S || S.over) return; au();
    var r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * H / r.height;
    if (y < FLOOR - 260) return;
    var bi = -1; for (var i = 0; i < 5; i++) if (Math.abs(x - BX(i)) < BIN_W / 2 + 6 && y > FEET - BIN_H - 30) bi = i;
    if (bi >= 0 && S.carry) { S.target = { x: BX(bi), act: true }; return; }
    if (!S.carry) {
      var best = -1, bd = 70; S.fl.forEach(function (f, i) { var d = Math.hypot(f.x - x, (f.y - y) * 0.6); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { S.target = { x: S.fl[best].x, act: true, item: S.fl[best] }; return; }
    }
    S.target = { x: Math.max(30, Math.min(930, x)), act: false };
  }
  function bind() {
    if (bind.done) return; bind.done = true;
    $('zbCv').addEventListener('pointerdown', function (e) { e.preventDefault(); tapAt(e); });
    [['zbL', 'l'], ['zbR', 'r']].forEach(function (p) {
      var b = $(p[0]);
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); au(); K[p[1]] = 1; });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { b.addEventListener(t, function () { K[p[1]] = 0; }); });
    });
    $('zbA').addEventListener('pointerdown', function (e) { e.preventDefault(); action(); });
    $('zbSnd').addEventListener('click', function () { au(); setMute(!muted); });
    setMute(muted);
    addEventListener('keydown', function (e) {
      if (!S || S.over || !document.getElementById('zbGame').offsetParent) return;
      var c = e.code;
      if (c === 'ArrowLeft' || c === 'KeyA') { K.l = 1; e.preventDefault(); } else if (c === 'ArrowRight' || c === 'KeyD') { K.r = 1; e.preventDefault(); }
      else if (c === 'Space' || c === 'ArrowUp' || c === 'Enter') { e.preventDefault(); if (!e.repeat) action(); }
    });
    addEventListener('keyup', function (e) { var c = e.code; if (c === 'ArrowLeft' || c === 'KeyA') K.l = 0; if (c === 'ArrowRight' || c === 'KeyD') K.r = 0; });
    addEventListener('blur', function () { K.l = K.r = 0; });
    addEventListener('resize', resize);
  }

  return {
    start: function (o) { bind(); start(o); }, stop: stop, preload: preload, fmt: fmt, fmtP: fmtP,
    // test hooks
    _state: function () { return S; }, _action: action, _deposit: function (b) { deposit(b); }, _cfg: CFG
  };
})();
