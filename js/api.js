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
    var K = 'octDemoDB_v2';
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
    var ZS = { open: true, timeSec: 180, finish: 20, clean: 5, fastSec: 90, fast: 5, goodSec: 130, good: 3, minSec: 25 };
    function zbTop(d) {
      return Object.keys(d.ledger).map(function (k) { return d.ledger[k]; }).filter(function (r) { return r.source === 'game:zb'; })
        .map(function (r) { return { name: r.name, team: r.team, studio: 'ستوديو ' + r.team, ms: r.ms, pts: r.points, mistakes: r.mistakes, attempts: r.attempts, tail: r.mobile.slice(-3) }; })
        .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, 10);
    }
    var W = { stations: 40, gt: 30, posters: 10, associates: 20 };
    var STATIONS = [['kenz', 'الكنز'], ['rahina', 'بين التانك والأرض'], ['lemby', 'اللمبي 8 كيلووات'], ['ww3', 'الحادثة العالمية التالتة'], ['haram', 'الهرم الرابع'], ['nazer', 'الناظر']];
    function crit(id) {
      return (window.STATION_CRITERIA || []).filter(function (r) { return r[0] === id; }).map(function (r) { return { station: r[0], id: r[1], group: r[2], text: r[3], how: r[4], type: r[5], points: r[6], max_count: r[7], judge: r[8], critical: r[9] === 'Y', order: r[10] }; });
    }
    var TEAMS = []; for (var i = 1; i <= 18; i++) TEAMS.push({ no: i, studio: 'ستوديو ' + i, film: '' });
    var PINS = { '444444': { name: 'حكم 1 (رئيس اللجنة)', role: 'gthead', scope: 'gt' }, '555555': { name: 'حكم 2', role: 'judge', scope: 'gt' }, '000000': { name: 'عمر برغش (تجربة)', role: 'admin', scope: 'all' }, '111111': { name: 'محطة الكنز', role: 'station', scope: 'kenz' }, '666666': { name: 'محطة بين التانك والأرض', role: 'station', scope: 'rahina' }, '777777': { name: 'محطة اللمبي', role: 'station', scope: 'lemby' }, '888888': { name: 'محطة الناظر', role: 'station', scope: 'nazer' },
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
        .map(function (r) { return { name: r.name, team: r.team, studio: 'ستوديو ' + r.team, ms: r.ms, pts: r.points, trips: r.trips, attempts: r.attempts, tail: r.mobile.slice(-3) }; })
        .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, 10);
    }
    function me(d, m) {
      var a = d.assoc[m], b = board(d), mine = b.associates.filter(function (x) { return x.mobile === m; })[0], best = d.ledger['game:huw:' + m], zb = d.ledger['game:zb:' + m];
      var tr = b.teams.filter(function (t) { return t.no === a.team; })[0];
      return { name: a.name, team: a.team, studio: a.team ? 'ستوديو ' + a.team : '', tail: m.slice(-3), points: mine ? mine.pts : 0, qr: mine ? mine.qr : 0, games: mine ? mine.games : 0,
        rank: mine ? mine.rank : null, of: b.associates.length, teamRank: tr ? b.teams.indexOf(tr) + 1 : null, huwBestMs: best ? best.ms : null, huwBestPts: best ? best.points : null, huwAttempts: best ? best.attempts : null,
        zbBestMs: zb ? zb.ms : null, zbBestPts: zb ? zb.points : null, zbMistakes: zb ? zb.mistakes : null, zbAttempts: zb ? zb.attempts : null, milPts: d.ledger['game:mil:' + m] ? d.ledger['game:mil:' + m].points : null, milPrize: d.ledger['game:mil:' + m] ? d.ledger['game:mil:' + m].prize : null };
    }
    function scoresFor(d, st) {
      return Object.keys(d.ledger).map(function (k) { var r = d.ledger[k]; return { key: k, source: r.source, team: r.team, points: r.points, by: r.by, note: r.note || '', marks: r.marks }; })
        .filter(function (r) { return st.role === 'station' ? r.source === 'station:' + st.scope : st.role === 'poster' ? (r.source === 'poster' && r.by === st.name) : st.role === 'gt' ? r.source === 'gt' : r.source !== 'qr' && r.source.indexOf('game:') !== 0; });
    }

    // ---- OCT Got Talent (demo) ----
    function gtInit(d) { if (!d.gt) { d.gt = { acts: TEAMS.map(function (t, i) { return { team: t.no, order: i + 1, half: i < 9 ? 1 : 2, status: 'waiting', startedAt: null, endedAt: null, duration: 0, voteClosesAt: null, waived: false, note: '' }; }), scores: {}, votes: [], announced: false }; } return d.gt; }
    function gtRes(g) {
      var list = g.acts.map(function (a) {
        var js = Object.keys(g.scores).map(function (k) { return g.scores[k]; }).filter(function (x) { return x.team === a.team; }).map(function (x) { return x.total; });
        var vs = g.votes.filter(function (v) { return v.team === a.team; }).map(function (v) { return v.score; });
        var avg = function (x) { return x.length ? x.reduce(function (p, q) { return p + q; }, 0) / x.length : null; };
        var panel = avg(js); if (panel != null && a.duration > 660 && !a.waived) panel -= 5; var aud = avg(vs);
        var best = panel == null ? null : aud == null ? panel : (panel + aud) / 2, r1 = function (x) { return x == null ? null : Math.round(x * 10) / 10; };
        return { team: a.team, studio: 'ستوديو ' + a.team, film: 'فيلم ' + a.team, status: a.status, judges: js.length, votes: vs.length, panel: r1(panel), audience: r1(aud), best: r1(best), overtime: a.duration > 660 && !a.waived, choiceEligible: vs.length >= 10 };
      });
      var best = list.filter(function (t) { return t.best != null; }).sort(function (a, b) { return b.best - a.best; });
      var choice = list.filter(function (t) { return t.choiceEligible; }).sort(function (a, b) { return b.audience - a.audience; })[0] || null;
      return { list: list, best: best, choice: choice };
    }
    function gtHandle(d, p) {
      var g = gtInit(d), a = p.action, now = Date.now();
      var acts = g.acts.slice().sort(function (x, y) { return x.order - y.order; });
      var act = acts.filter(function (x) { return x.team === +p.team; })[0];
      if (a === 'gtState') {
        var view = acts.map(function (x) { return { order: x.order, half: x.half, team: x.team, studio: 'ستوديو ' + x.team, film: 'فيلم ' + x.team, status: x.status, startedAt: x.startedAt, endedAt: x.endedAt, voteClosesAt: x.voteClosesAt }; });
        var live = view.filter(function (x) { return x.status === 'live'; })[0] || null;
        var vote = view.filter(function (x) { return x.voteClosesAt && x.voteClosesAt > now; })[0] || null;
        var last = view.filter(function (x) { return x.status === 'ended'; }).sort(function (x, y) { return y.endedAt - x.endedAt; })[0] || null;
        var r = { acts: view, live: live, vote: vote, onStage: live || last, next: view.filter(function (x) { return x.status === 'waiting'; })[0] || null, announced: g.announced, voteMinutes: 5, now: now };
        if (g.announced) { var rr = gtRes(g); r.results = { best: rr.best, choice: rr.choice }; }
        return r;
      }
      if (a === 'gtVote') {
        if (!act || !(act.voteClosesAt > now)) fail('vote_closed');
        if (g.votes.some(function (v) { return v.team === act.team && v.device === p.device; })) fail('already_voted');
        if (p.mobile && d.assoc[norm(p.mobile)] && d.assoc[norm(p.mobile)].team === act.team) fail('own_team');
        g.votes.push({ team: act.team, device: p.device, score: Math.round((p.message * 4 + p.creativity * 3) / 70 * 1000) / 10 }); save(d); return { voted: act.team };
      }
      var st = d.staff[p.staffToken]; if (!st) fail('staff_login_expired');
      var mine = function () { return Object.keys(g.scores).map(function (k) { return g.scores[k]; }).filter(function (x) { return x.judge === st.name; }); };
      if (a === 'gtMine') return { mine: mine() };
      if (a === 'gtScore') {
        if (!act || act.status === 'waiting' || act.status === 'absent') fail('act_not_started'); if (act.status === 'closed') fail('act_closed');
        var tot = p.message * 4 + p.creativity * 3 + p.participation * 2 + p.stage * 1;
        g.scores[act.team + ':' + st.name] = { team: act.team, judge: st.name, message: p.message, creativity: p.creativity, participation: p.participation, stage: p.stage, total: tot, note: p.note || '', safety: !!p.safety }; save(d);
        return { total: tot, mine: mine() };
      }
      if (a === 'gtPanel') {
        return { acts: acts.map(function (x) { var js = Object.keys(g.scores).map(function (k) { return g.scores[k]; }).filter(function (s) { return s.team === x.team; }); return { team: x.team, order: x.order, half: x.half, status: x.status, duration: x.duration, waived: x.waived, judges: js.map(function (s) { return s.judge; }), votes: g.votes.filter(function (v) { return v.team === x.team; }).length, safety: js.filter(function (s) { return s.safety; }).map(function (s) { return s.judge; }), voteClosesAt: x.voteClosesAt, note: x.note }; }), required: 3, overtime: 660, announced: g.announced, now: now };
      }
      if (a === 'gtControl') {
        var op = p.op;
        if (op === 'announce') { g.announced = !!p.value; save(d); return { done: op }; }
        if (op === 'start') { if (acts.some(function (x) { return x.status === 'live'; })) fail('another_live'); act.status = 'live'; act.startedAt = now; }
        else if (op === 'end') { act.status = 'ended'; act.endedAt = now; act.duration = Math.round((now - act.startedAt) / 1000); act.voteClosesAt = now + 5 * 60000; }
        else if (op === 'closeVote') act.voteClosesAt = now;
        else if (op === 'close') { var n = Object.keys(g.scores).filter(function (k) { return g.scores[k].team === act.team; }).length; if (n < 3 && !p.reason) fail('judges_missing'); act.status = 'closed'; if (p.reason) act.note = p.reason; }
        else if (op === 'reopen') act.status = act.endedAt ? 'ended' : 'waiting';
        else if (op === 'absent') act.status = 'absent';
        else if (op === 'waive') act.waived = !!p.value;
        else if (op === 'move') { var i = acts.indexOf(act), j = p.dir === 'up' ? i - 1 : p.dir === 'down' ? i + 1 : acts.length - 1; if (j >= 0 && j < acts.length) { acts.splice(i, 1); acts.splice(j, 0, act); acts.forEach(function (x, k) { x.order = k + 1; }); } }
        save(d); return { done: op };
      }
    }
    // demo engagement: a small picture built from the demo data (the real one is worked out by the server)
    function demoEng(d) {
      var people = Object.keys(d.assoc).map(function (m) { var a = d.assoc[m], q = d.ledger['qr:' + m], h = d.ledger['game:huw:' + m], z = d.ledger['game:zb:' + m];
        var huw = h ? { pts: h.points, ms: h.ms, att: h.attempts || 1 } : null, zb = z ? { pts: z.points, ms: z.ms, att: z.attempts || 1, mistakes: z.mistakes || 0 } : null;
        return { name: a.name, tail: m.slice(-3), team: a.team, studio: 'ستوديو ' + a.team, app: true, reg: '2026-12-16 16:00', huw: huw, zb: zb, qr: q ? q.points : null, total: (q ? q.points : 0) + (huw ? huw.pts : 0) + (zb ? zb.pts : 0), huwTries: 0, zbTries: 0 }; });
      var n = people.length, pl = people.filter(function (p) { return p.huw || p.zb; }).length;
      var g = function (k, max) { var x = people.filter(function (p) { return p[k]; }); return { players: x.length, avgPts: x.length ? x.reduce(function (s, p) { return s + p[k].pts; }, 0) / x.length : null, max: max, full: x.filter(function (p) { return p[k].pts >= max; }).length, firstTry: x.filter(function (p) { return p[k].att === 1; }).length, avgSec: null, medSec: null, medAtt: null, avgAtt: null, maxAtt: null, stuck: 0, clean: k === 'zb' ? x.filter(function (p) { return !p.zb.mistakes; }).length : null, open: true }; };
      return { at: new Date().toISOString().replace('T', ' ').slice(0, 19), summary: { reach: n, registered: n, withTeam: n, noTeam: 0, players: pl, huw: 0, zb: 0, both: 0, notPlayed: n - pl, stuckOnly: 0, qrPeople: n, qrOnly: 0, qrLinked: n, formMembers: 90 },
        games: { huw: g('huw', 30), zb: g('zb', 30) }, teams: TEAMS.slice(0, 6).map(function (t) { var m = people.filter(function (p) { return p.team === t.no; }); return { no: t.no, studio: t.studio, members: 15, registered: m.length, players: m.filter(function (p) { return p.huw || p.zb; }).length, both: 0, qrPeople: m.length, pts: m.reduce(function (s, p) { return s + p.total; }, 0), coverage: m.length / 15, playRate: 0 }; }),
        hours: [], reasons: {}, qrTop: people.slice().sort(function (a, b) { return b.qr - a.qr; }).map(function (p) { return { name: p.name, tail: p.tail, qr: p.qr, app: true, team: p.team }; }),
        flags: { noTeam: 0, dupNames: [], testNames: [] }, eventDay: { stations: STATIONS.map(function (s) { return { id: s[0], name: s[1], teams: 0, of: 18 }; }), posters: { scores: 0, teams: 0 }, gtManual: 0, bonus: 0, gt: { acts: [], ended: 0, judgeScores: 0, votes: 0, voters: 0 } },
        people: people.sort(function (a, b) { return b.total - a.total; }) };
    }
    function handle(p) {
      var d = db(), a = p.action, res;
      if (a === 'config') res = { version: 'demo', demo: true, teams: TEAMS, stations: STATIONS.map(function (s) { return { id: s[0], name: s[1], max: 100, criteria: crit(s[0]) }; }), huw: { open: true, finish: S.finish, perfect: S.perfect, fastSec: S.fastSec, fast: S.fast, goodSec: S.goodSec, good: S.good }, zb: ZS, mil: { open: true, perQ: 2, max: 30 }, boardPublic: true };
      else if (a === 'nzRoom' || a === 'nzHost') {   // «الناظر» demo: sample questions only — the real bank never enters this public repo
        res = { room: 'demo', key: '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff' };
        if (a === 'nzHost') {
          var hs = d.staff[p.staffToken]; if (!hs) fail('staff_login_expired'); if (hs.role !== 'admin' && hs.scope !== 'nazer') fail('forbidden');
          res.teams = TEAMS; res.bank = [];
          for (var zs = 1; zs <= 5; zs++) for (var zq = 1; zq <= 12; zq++) res.bank.push({ id: (zs - 1) * 12 + zq, ses: zs, sname: 'حصة تجربة ' + zs, q: 'سؤال تجربة رقم ' + zq + '؟', o: ['إجابة أولى', 'إجابة تانية', 'إجابة تالتة'], c: 'أبج'[zq % 3], note: 'ملاحظة للناظر.', pts: 10 });
        }
      }
      else if (a === 'register') {
        var m = norm(p.mobile); if (!m) fail('bad_mobile'); var n = String(p.name || '').trim(); if (!n) fail('bad_name');
        var tok = 't' + Math.random().toString(36).slice(2); var keep = d.assoc[m] ? d.assoc[m].team : +p.team || 0;
        d.assoc[m] = { name: n, team: keep, token: tok }; save(d); res = { token: tok, me: me(d, m) };
      } else if (a === 'me') { res = { me: me(d, auth(d, p)) }; }
      else if (a === 'gameStart') { var m2 = auth(d, p); if (d.ledger['game:huw:' + m2]) fail('huw_done'); d.att = d.att || {}; d.att[m2] = (d.att[m2] || 0) + 1; var id = 'r' + Date.now(); d.runs[id] = { m: m2, t0: Date.now() }; save(d); res = { runId: id, attempt: d.att[m2] }; }
      else if (a === 'gameFinish') {
        var m3 = auth(d, p), run = d.runs[p.runId]; if (!run || run.m !== m3) fail('run_expired'); delete d.runs[p.runId];
        var ms = Date.now() - run.t0, chk = HUWRULES.replay(p.moves);
        if (chk.ok && ms < S.minSec * 1000) chk = { ok: false, error: 'too_fast' };
        if (!chk.ok) { save(d); fail(chk.error); }
        var pts = HUWRULES.points(ms, chk.trips, S), key = 'game:huw:' + m3;
        if (d.ledger[key]) { save(d); fail('huw_done'); }
        d.ledger[key] = { category: 'associate', source: 'game:huw', team: d.assoc[m3].team, mobile: m3, name: d.assoc[m3].name, points: pts, ms: ms, trips: chk.trips, attempts: (d.att || {})[m3] || 1 };
        save(d); res = { ms: ms, trips: chk.trips, points: pts, attempts: d.ledger[key].attempts, best: true, bestMs: ms, done: true, top: gameTop(d), me: me(d, m3) };
      } else if (a === 'gameBoard') res = { top: gameTop(d) };
      else if (a === 'zbStart') { var z1 = auth(d, p); if (d.ledger['game:zb:' + z1]) fail('zb_done'); d.zatt = d.zatt || {}; d.zatt[z1] = (d.zatt[z1] || 0) + 1; var zid = 'z' + Date.now(); d.runs[zid] = { m: z1, t0: Date.now() }; save(d); res = { runId: zid, attempt: d.zatt[z1], timeSec: ZS.timeSec }; }
      else if (a === 'zbFinish') {
        var z2 = auth(d, p), zr = d.runs[p.runId]; if (!zr || zr.m !== z2) fail('run_expired'); delete d.runs[p.runId];
        var zms = Date.now() - zr.t0, zc = ZBRULES.replay(p.log, zms);
        if (zc.ok && zms < ZS.minSec * 1000) zc = { ok: false, error: 'too_fast' };
        if (!zc.ok) { save(d); fail(zc.error); }
        var zk = 'game:zb:' + z2; if (d.ledger[zk]) { save(d); fail('zb_done'); }
        var zp = ZBRULES.points(zms, zc.mistakes, ZS);
        d.ledger[zk] = { category: 'associate', source: 'game:zb', team: d.assoc[z2].team, mobile: z2, name: d.assoc[z2].name, points: zp, ms: zms, mistakes: zc.mistakes, attempts: (d.zatt || {})[z2] || 1 };
        save(d); res = { ms: zms, mistakes: zc.mistakes, points: zp, attempts: d.ledger[zk].attempts, done: true, top: zbTop(d), me: me(d, z2) };
      } else if (a === 'zbBoard') res = { top: zbTop(d) };
      // «من سيوفر المليون» demo: a made-up bank (the real questions live only in the sheet's MilBank tab)
      else if (a === 'milShow') res = { shown: true };
      else if (a === 'milStart' || a === 'milAnswer' || a === 'milLL' || a === 'milWalk') {
        var mm = auth(d, p), key3 = 'game:mil:' + mm, R = (d.mil = d.mil || {})[mm];
        var PRZ = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
        var mkQ = function (lv) { var perm = [0, 1, 2, 3].sort(function () { return Math.random() - .5; }); return { lv: lv, perm: perm, at: Date.now() }; };
        var pub = function (r) { var o = ['إجابة صحيحة (تجربة)', 'إجابة غلط 1', 'إجابة غلط 2', 'إجابة غلط 3']; return { lv: r.lv, time: r.lv < 5 ? 30 : r.lv < 10 ? 45 : 60, ll: r.ll, removed: r.rm || [], q: { text: 'سؤال تجريبي رقم ' + (r.lv + 1) + ' — الإجابة الصحيحة مكتوب عليها «صحيحة»', type: r.lv === 4 ? 'سينما' : 'مناخ', opts: r.perm.map(function (i) { return o[i]; }) } }; };
        var fin = function (r, why) { var n = why === 'won' ? 15 : why === 'walk' ? r.lv : (r.lv >= 10 ? 10 : r.lv >= 5 ? 5 : 0); delete d.mil[mm];
          if (p.staffToken && d.staff[p.staffToken]) return { reason: why, count: n, prize: n ? PRZ[n - 1] : 0, points: n * 2, max: 30, test: true, me: me(d, mm) };
          var old = d.ledger[key3], att = (d.milAtt = d.milAtt || {})[mm] || 1, raw = n * 2, pen = Math.min(Math.floor(raw / 2), att - 1), pts = raw - pen, better = !old || pts > old.points;
          if (better) d.ledger[key3] = { category: 'associate', source: 'game:mil', team: d.assoc[mm].team, mobile: mm, name: d.assoc[mm].name, points: pts, prize: n ? PRZ[n - 1] : 0 };
          return { reason: why, count: n, prize: n ? PRZ[n - 1] : 0, points: pts, raw: raw, penalty: pen, attempt: att, max: 30, best: better ? pts : old.points, improved: better, first: !old, me: me(d, mm) }; };
        if (a === 'milStart') { if (p.staffToken && d.staff[p.staffToken] && !R) { R = null; } if (R) res = Object.assign(pub(R), { resumed: true }); else { if (!(p.staffToken && d.staff[p.staffToken])) { d.milAtt = d.milAtt || {}; d.milAtt[mm] = (d.milAtt[mm] || 0) + 1; } R = d.mil[mm] = Object.assign(mkQ(0), { ll: {} }); res = pub(R); } }
        else if (!R) fail('run_expired');
        else if (a === 'milWalk') res = { end: fin(R, 'walk') };
        else if (a === 'milLL') { if (R.ll[p.kind]) fail('ll_used'); R.ll[p.kind] = 1; var ci0 = R.perm.indexOf(0), wr = [0, 1, 2, 3].filter(function (i) { return i !== ci0; });
          res = p.kind === 'fifty' ? { removed: (R.rm = wr.slice(0, 2)) } : p.kind === 'phone' ? { idx: ci0, sure: true } : { votes: [0, 1, 2, 3].map(function (i) { return i === ci0 ? 70 : 10; }) }; }
        else { var ci = R.perm.indexOf(0), ok = +p.choice === ci; res = { correct: ok, correctIdx: ci, expl: 'شرح تجريبي.' };
          if (!ok) res.end = fin(R, +p.choice < 0 ? 'time_up' : 'wrong'); else if (R.lv + 1 >= 15) { R.lv = 15; res.end = fin(R, 'won'); }
          else { var nx = Object.assign(mkQ(R.lv + 1), { ll: R.ll }); d.mil[mm] = nx; var pb = pub(nx); res.lv = pb.lv; res.q = pb.q; res.time = pb.time; } }
        save(d);
      }
      else if (a === 'milBoard') {
        var mtop = Object.keys(d.ledger).filter(function (k) { return /^game:mil:/.test(k); }).map(function (k) { var r = d.ledger[k]; return { name: r.name, team: r.team, studio: '', pts: r.points, level: r.points / 2, prize: r.prize }; })
          .sort(function (x, y) { return y.level - x.level; }).slice(0, 10);
        res = { top: mtop, stats: { plays: mtop.length, people: mtop.length, avgLevel: mtop.length ? mtop.reduce(function (a2, r) { return a2 + r.level; }, 0) / mtop.length : 0, won: 0, hardest: [] } };
      }
      else if (a === 'board') { var b = board(d); res = { teams: b.teams, associates: b.associates.slice(0, 20), game: gameTop(d), zb: zbTop(d), weights: W, at: Date.now() }; }
      else if (a === 'staffLogin') { var st = PINS[String(p.pin)]; if (!st) fail('bad_pin'); var t = 's' + Date.now(); d.staff[t] = st; save(d); res = { staffToken: t, staff: st, existing: scoresFor(d, st) }; }
      else if (a === 'score') {
        var s2 = d.staff[p.staffToken]; if (!s2) fail('staff_login_expired'); var kind = p.kind || s2.role, team = +p.team, pts2 = +p.points, key2, src;
        var mk = null;
        if (kind === 'station') {
          var sid = s2.role === 'admin' ? p.scope : s2.scope; key2 = 'station:' + sid + ':' + team; src = 'station:' + sid;
          var cr = crit(sid);
          if (p.marks && cr.length) {
            mk = Object.assign({}, (d.ledger[key2] || {}).marks || {});
            Object.keys(p.marks).forEach(function (id) { var c = cr.filter(function (x) { return x.id === id; })[0]; if (!c) return; if (p.marks[id] === null || p.marks[id] === '') delete mk[id]; else mk[id] = STRULES.clean(c, p.marks[id]); });
            var sr = STRULES.score(cr, mk); pts2 = sr.pct; p.note = sr.raw + ' / ' + sr.max + ' (' + sr.done + ' / ' + sr.total + ' بند)' + (sr.failed ? ' · صفر: خطأ قاتل' : '') + (p.note ? ' · ' + p.note : '');
          }
        }
        else if (kind === 'poster') { key2 = 'poster:' + team + ':' + s2.name; src = 'poster'; }
        else if (kind === 'gt') { key2 = 'gt:' + team; src = 'gt'; }
        else if (kind === 'bonus') { key2 = 'bonus:' + team + ':' + Date.now(); src = 'bonus'; }
        if (!isFinite(pts2) || (kind !== 'bonus' && (pts2 < 0 || pts2 > 100))) fail('bad_points');
        d.ledger[key2] = { category: 'team', source: src, team: team, points: pts2, by: s2.name, note: p.note || '' }; if (mk) d.ledger[key2].marks = mk; save(d);
        res = { saved: key2, points: pts2, existing: scoresFor(d, s2) };
      } else if (a.indexOf('gt') === 0) res = gtHandle(d, p);
      else if (a === 'formGet' || a === 'formSave' || a === 'formView') {
        if (['haram', 'ww3'].indexOf(p.station) < 0) fail('bad_station');
        var fst = p.staffToken && d.staff[p.staffToken], ftm, fby;
        if (fst) { ftm = +p.team; fby = fst.name; } else { var fm = auth(d, p); ftm = +d.assoc[fm].team; fby = d.assoc[fm].name; if (a === 'formView') fail('forbidden'); }
        if (!ftm) fail('bad_team');
        d.forms = d.forms || {}; var fk = 'form:' + p.station + ':' + ftm, now = new Date(Date.now() + 2 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
        if (a === 'formSave') { var old = d.forms[fk]; d.forms[fk] = { key: fk, station: p.station, team_no: ftm, data: String(p.data || '{}'), first_at: old ? old.first_at : now, updated_at: now, by: fby, saves: (old ? old.saves : 0) + 1 }; save(d); }
        res = { form: d.forms[fk] || null };
      }
      else if (a === 'importQR' || a === 'syncTeams' || a === 'recompute') res = { demo: true };
      else if (a === 'engagement') res = window.ENG_DEMO || demoEng(d);
      else fail('unknown_action');
      res.ok = true; return res;
    }
    return { handle: handle, reset: function () { localStorage.removeItem(K); } };
  })();

  return { call: call, demo: demo, resetDemo: DEMO.reset };
})();
