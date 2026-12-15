// API client. Real backend = Google Apps Script web app (backend/Code.gs).
// POST with text/plain avoids the CORS preflight that Apps Script can't answer.
var API = (function () {
  var URL_ = (window.OCT_CONFIG && OCT_CONFIG.API_URL) || '';
  var demo = !URL_ || /[?&]demo=1/.test(location.search);

  function call(action, params) {
    params = Object.assign({ action: action }, params || {});
    if (demo) return Promise.resolve().then(function () { return DEMO.handle(params); });
    return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(params), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.json(); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.error || 'error'); e.code = j.error; throw e; } return j; });
  }

  // ---------------- DEMO backend (same rules, kept in this browser) ----------------
  var DEMO = (function () {
    var K = 'octDemoDB_v1';
    function db() {
      var d; try { d = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { d = null; }
      if (!d) {
        d = { assoc: {}, ledger: {}, plays: [], runs: {}, staff: {} };
        // a few sample rows so the scoreboard isn't empty in demo
        var names = ['محمد فريد', 'علي طنطاوي', 'نسمة عبد النبي', 'كريم كرم', 'منة الله محمد', 'أحمد زكي'];
        names.forEach(function (n, i) {
          var m = '0100000000' + i;
          d.assoc[m] = { name: n, team: (i % 6) + 1, token: 'x' };
          d.ledger['qr:' + m] = { category: 'associate', source: 'qr', team: (i % 6) + 1, mobile: m, name: n, points: 9 + i * 7 };
        });
        [[1, 'kenz', 82], [2, 'kenz', 74], [1, 'rahina', 90], [3, 'nazer', 66], [4, 'lemby', 71]].forEach(function (x) {
          d.ledger['station:' + x[1] + ':' + x[0]] = { category: 'team', source: 'station:' + x[1], team: x[0], points: x[2] };
        });
        d.ledger['gt:2'] = { category: 'team', source: 'gt', team: 2, points: 88 };
        d.ledger['poster:1:demo'] = { category: 'team', source: 'poster', team: 1, points: 76 };
        save(d);
      }
      return d;
    }
    function save(d) { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) {} }
    var S = { finish: 20, perfect: 5, fastSec: 120, fast: 5, goodSec: 240, good: 3, minSec: 20 };
    var W = { stations: 40, gt: 30, posters: 10, associates: 20 };
    var STATIONS = [['kenz', 'فيلم الكنز'], ['rahina', 'الرهينة'], ['lemby', 'اللمبي 8 كيلووات'], ['dawarly', 'دورلي شكراً'], ['ww3', 'الحرب العالمية التالتة'], ['haram', 'الهرم الرابع'], ['nazer', 'الناظر']];
    var TEAMS = []; for (var i = 1; i <= 18; i++) TEAMS.push({ no: i, studio: 'ستوديو ' + i, film: '' });
    var PINS = { '000000': { name: 'عمر برغش (تجربة)', role: 'admin', scope: 'all' }, '111111': { name: 'محطة فيلم الكنز', role: 'station', scope: 'kenz' },
      '222222': { name: 'لجنة البوسترات 1', role: 'poster', scope: 'poster' }, '333333': { name: 'عمر مسعود', role: 'gt', scope: 'gt' } };
    function norm(v) {
      var s = String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/\D/g, '');
      if (s.indexOf('20') === 0 && s.length === 12) s = '0' + s.slice(2);
      if (s.length === 10 && s[0] === '1') s = '0' + s;
      return /^01[0125]\d{8}$/.test(s) ? s : '';
    }
    function fail(e) { var x = new Error(e); x.code = e; throw x; }
    function auth(d, p) { var m = norm(p.mobile); var a = d.assoc[m]; if (!a || a.token !== p.token) fail('not_registered'); return m; }
    function board(d) {
      var teams = {}; TEAMS.forEach(function (t) { teams[t.no] = { no: t.no, studio: t.studio, film: '', st: 0, done: 0, gt: null, po: [], as: 0, bonus: 0 }; });
      var people = {};
      Object.keys(d.assoc).forEach(function (m) { var a = d.assoc[m]; people[m] = { mobile: m, name: a.name, team: a.team, pts: 0, qr: 0, games: 0 }; });
      Object.keys(d.ledger).forEach(function (k) {
        var r = d.ledger[k];
        if (r.category === 'associate') { var p = people[r.mobile] || (people[r.mobile] = { mobile: r.mobile, name: r.name, team: r.team, pts: 0, qr: 0, games: 0 }); p.pts += r.points; if (r.source === 'qr') p.qr += r.points; else p.games += r.points; return; }
        var t = teams[r.team]; if (!t) return;
        if (r.source.indexOf('station:') === 0) { t.st += r.points; t.done++; } else if (r.source === 'gt') t.gt = r.points; else if (r.source === 'poster') t.po.push(r.points); else if (r.source === 'bonus') t.bonus += r.points;
      });
      Object.keys(people).forEach(function (m) { var p = people[m], t = teams[p.team]; if (t && p.pts > 0) t.as += p.pts; });
      var list = Object.keys(teams).map(function (k) { return teams[k]; });
      var maxAs = Math.max.apply(null, list.map(function (t) { return t.as; }).concat([1]));
      var r1 = function (x) { return Math.round(x * 10) / 10; };
      list.forEach(function (t) {
        var st = t.st / (STATIONS.length * 100) * 100, gt = t.gt || 0, po = t.po.length ? t.po.reduce(function (a, b) { return a + b; }, 0) / t.po.length : 0, as = t.as / maxAs * 100;
        t.parts = { stations: r1(st), gt: r1(gt), posters: r1(po), associates: r1(as) };
        t.total = r1((st * W.stations + gt * W.gt + po * W.posters + as * W.associates) / 100 + t.bonus);
        t.raw = { stationsDone: t.done, stationsCount: STATIONS.length, gt: t.gt, posterVotes: t.po.length, associatesPts: t.as };
      });
      list.sort(function (a, b) { return b.total - a.total || a.no - b.no; });
      var assoc = Object.keys(people).map(function (m) { return people[m]; }).filter(function (p) { return p.pts > 0; }).sort(function (a, b) { return b.pts - a.pts; })
        .map(function (p, i) { return { rank: i + 1, name: p.name, team: p.team, studio: 'ستوديو ' + p.team, pts: p.pts, qr: p.qr, games: p.games, tail: p.mobile.slice(-3), mobile: p.mobile }; });
      return { teams: list, associates: assoc };
    }
    function gameTop(d) {
      return Object.keys(d.ledger).map(function (k) { return d.ledger[k]; }).filter(function (r) { return r.source === 'game:huw'; })
        .map(function (r) { return { name: r.name, team: r.team, studio: 'ستوديو ' + r.team, ms: r.ms, pts: r.points, trips: r.trips, tail: r.mobile.slice(-3) }; })
        .sort(function (a, b) { return b.pts - a.pts || a.ms - b.ms; }).slice(0, 10);
    }
    function me(d, m) {
      var a = d.assoc[m], b = board(d), mine = b.associates.filter(function (x) { return x.mobile === m; })[0], best = d.ledger['game:huw:' + m];
      var tr = b.teams.filter(function (t) { return t.no === a.team; })[0];
      return { name: a.name, team: a.team, studio: a.team ? 'ستوديو ' + a.team : '', tail: m.slice(-3), points: mine ? mine.pts : 0, qr: mine ? mine.qr : 0, games: mine ? mine.games : 0,
        rank: mine ? mine.rank : null, of: b.associates.length, teamRank: tr ? b.teams.indexOf(tr) + 1 : null, huwBestMs: best ? best.ms : null, huwBestPts: best ? best.points : null };
    }
    function scoresFor(d, st) {
      return Object.keys(d.ledger).map(function (k) { var r = d.ledger[k]; return { key: k, source: r.source, team: r.team, points: r.points, by: r.by, note: r.note || '' }; })
        .filter(function (r) { return st.role === 'station' ? r.source === 'station:' + st.scope : st.role === 'poster' ? (r.source === 'poster' && r.by === st.name) : st.role === 'gt' ? r.source === 'gt' : r.source !== 'qr' && r.source !== 'game:huw'; });
    }
    function handle(p) {
      var d = db(), a = p.action, res;
      if (a === 'config') res = { version: 'demo', demo: true, teams: TEAMS, stations: STATIONS.map(function (s) { return { id: s[0], name: s[1], max: 100 }; }), huw: { open: true, finish: S.finish, perfect: S.perfect, fastSec: S.fastSec, fast: S.fast, goodSec: S.goodSec, good: S.good }, boardPublic: true };
      else if (a === 'register') {
        var m = norm(p.mobile); if (!m) fail('bad_mobile'); var n = String(p.name || '').trim(); if (!n) fail('bad_name');
        var tok = 't' + Math.random().toString(36).slice(2); var keep = d.assoc[m] ? d.assoc[m].team : +p.team || 0;
        d.assoc[m] = { name: n, team: keep, token: tok }; save(d); res = { token: tok, me: me(d, m) };
      } else if (a === 'me') { res = { me: me(d, auth(d, p)) }; }
      else if (a === 'gameStart') { var m2 = auth(d, p), id = 'r' + Date.now(); d.runs[id] = { m: m2, t0: Date.now() }; save(d); res = { runId: id }; }
      else if (a === 'gameFinish') {
        var m3 = auth(d, p), run = d.runs[p.runId]; if (!run || run.m !== m3) fail('run_expired'); delete d.runs[p.runId];
        var ms = Date.now() - run.t0, chk = HUWRULES.replay(p.moves);
        if (chk.ok && ms < S.minSec * 1000) chk = { ok: false, error: 'too_fast' };
        if (!chk.ok) { save(d); fail(chk.error); }
        var pts = HUWRULES.points(ms, chk.trips, S), key = 'game:huw:' + m3, prev = d.ledger[key];
        var imp = !prev || pts > prev.points || (pts === prev.points && ms < prev.ms);
        if (imp) d.ledger[key] = { category: 'associate', source: 'game:huw', team: d.assoc[m3].team, mobile: m3, name: d.assoc[m3].name, points: pts, ms: ms, trips: chk.trips };
        save(d); res = { ms: ms, trips: chk.trips, points: pts, best: imp, bestMs: imp ? ms : prev.ms, top: gameTop(d), me: me(d, m3) };
      } else if (a === 'gameBoard') res = { top: gameTop(d) };
      else if (a === 'board') { var b = board(d); res = { teams: b.teams, associates: b.associates.slice(0, 20), game: gameTop(d), weights: W, at: Date.now() }; }
      else if (a === 'staffLogin') { var st = PINS[String(p.pin)]; if (!st) fail('bad_pin'); var t = 's' + Date.now(); d.staff[t] = st; save(d); res = { staffToken: t, staff: st, existing: scoresFor(d, st) }; }
      else if (a === 'score') {
        var s2 = d.staff[p.staffToken]; if (!s2) fail('staff_login_expired'); var kind = p.kind || s2.role, team = +p.team, pts2 = +p.points, key2, src;
        if (kind === 'station') { var sid = s2.role === 'admin' ? p.scope : s2.scope; key2 = 'station:' + sid + ':' + team; src = 'station:' + sid; }
        else if (kind === 'poster') { key2 = 'poster:' + team + ':' + s2.name; src = 'poster'; }
        else if (kind === 'gt') { key2 = 'gt:' + team; src = 'gt'; }
        else if (kind === 'bonus') { key2 = 'bonus:' + team + ':' + Date.now(); src = 'bonus'; }
        if (!isFinite(pts2) || (kind !== 'bonus' && (pts2 < 0 || pts2 > 100))) fail('bad_points');
        d.ledger[key2] = { category: 'team', source: src, team: team, points: pts2, by: s2.name, note: p.note || '' }; save(d);
        res = { saved: key2, points: pts2, existing: scoresFor(d, s2) };
      } else if (a === 'importQR' || a === 'syncTeams' || a === 'recompute') res = { demo: true };
      else fail('unknown_action');
      res.ok = true; return res;
    }
    return { handle: handle, reset: function () { localStorage.removeItem(K); } };
  })();

  return { call: call, demo: demo, resetDemo: DEMO.reset };
})();
