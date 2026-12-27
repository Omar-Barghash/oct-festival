// Live edition rules — pure functions, tested by tests/live.test.js.
var LV = (function () {
  var SEATS = 7, TEAMS = 5, PTS = 100, FAST = 50, GRACE = 4000, BASE = { A: 1, B: 6 };
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function range(n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; }
  // turns a bank question into what the phones may see (pub) and what only the presenter's laptop keeps (key)
  function deal(q, rnd) {
    var p, o;
    if (q.t === 'mcq') { p = shuffle(range(q.o.length), rnd); return { pub: { o: p.map(function (i) { return q.o[i]; }) }, key: p.indexOf(0) }; }
    if (q.t === 'tf') return { pub: { o: ['صح', 'فيلم هندي'] }, key: q.a ? 0 : 1 };
    if (q.t === 'order') { do p = shuffle(range(q.o.length), rnd); while (p.every(function (x, i) { return x === i; })); return { pub: { o: p.map(function (i) { return q.o[i]; }) }, key: range(q.o.length).map(function (i) { return p.indexOf(i); }) }; }
    if (q.t === 'multi') { o = q.ok.concat(q.no); p = shuffle(range(o.length), rnd); return { pub: { o: p.map(function (i) { return o[i]; }), k: q.ok.length }, key: range(o.length).filter(function (j) { return p[j] < q.ok.length; }) }; }
    if (q.t === 'sort') return { pub: { o: q.items.slice() }, key: q.items.map(function (id) { return ZBRULES.ITEMS[ZBRULES.IDX[id]][2]; }) };
  }
  function valid(q, n, v) {
    var int = function (x, m) { return typeof x === 'number' && x === Math.floor(x) && x >= 0 && x < m; };
    if (q.t === 'mcq' || q.t === 'tf') return int(v, n);
    if (!Array.isArray(v) || v.length > n) return false;
    if (q.t === 'sort') return v.length === n && v.every(function (x) { return int(x, 5); });
    var s = {}; return v.every(function (x) { if (!int(x, n) || s[x]) return false; s[x] = 1; return true; }) && (q.t !== 'order' || v.length === n);
  }
  // how many parts are right, out of how many
  function hits(q, key, v) {
    if (q.t === 'mcq' || q.t === 'tf') return [v === key ? 1 : 0, 1];
    if (q.t === 'order' || q.t === 'sort') return [key.filter(function (k, i) { return v[i] === k; }).length, key.length];
    var ok = v.filter(function (x) { return key.indexOf(x) >= 0; }).length; return [Math.max(0, ok - (v.length - ok)), key.length];
  }
  // the phone reports how long the team had the question in front of it; never trusted beyond 5 s of network delay
  function took(ms, elapsed) { if (typeof ms !== 'number' || !isFinite(ms)) ms = elapsed; return Math.max(0, elapsed - 5000, Math.min(ms, elapsed)); }
  function points(h, ms, T, x) { var f = h[0] / h[1], b = f === 1 && ms != null ? FAST * Math.max(0, 1 - ms / (T * 1000)) : 0; return Math.round((PTS * f + b) * x); }
  function total(res, t) { var s = 0; Object.keys(res).forEach(function (id) { var r = res[id][t]; if (r) s += r.p; }); return s; }
  function rank(teams, res) { return teams.map(function (t, i) { return { i: i, s: total(res, i) + (t.adj || 0) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }); }
  function seat(teams, m) {   // one person, one team; the first one in answers for the team
    var name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), T = teams[m.team]; if (!T || name.length < 2) return 'bad';
    var old = -1; teams.forEach(function (t, i) { t.m.forEach(function (x) { if (m.id && x.id === m.id) old = i; }); });
    if (old === m.team) { T.m.forEach(function (x) { if (x.id === m.id) { x.n = name; x.no = m.no || x.no; } }); return 'ok'; }
    if (!m.id && T.m.some(function (x) { return x.n === name; })) return 'ok';
    if (T.m.length >= SEATS) return 'full';
    if (old >= 0) { teams[old].m = teams[old].m.filter(function (x) { return x.id !== m.id; }); if (teams[old].cap === m.id) teams[old].cap = (teams[old].m.filter(function (x) { return x.id; })[0] || {}).id || ''; }
    T.m.push({ id: m.id || '', n: name, no: String(m.no || '').slice(0, 12), at: m.at || 0 }); if (m.id && !T.cap) T.cap = m.id;
    return 'ok';
  }
  return { SEATS: SEATS, TEAMS: TEAMS, GRACE: GRACE, BASE: BASE, deal: deal, valid: valid, hits: hits, took: took, points: points, total: total, rank: rank, seat: seat };
})();
if (typeof module !== 'undefined') module.exports = LV;
