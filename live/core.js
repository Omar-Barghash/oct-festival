// Live edition rules — pure functions, tested by tests/live.test.js.
var LV = (function () {
  var SEATS = 7, TEAMS = 10, PTS = 100, FAST = 50, GRACE = 4000, SES = { A: [0, 1, 2, 3, 4], B: [5, 6, 7, 8, 9] };
  // cap = the captain's phone answers · buzz = first phone to press · vote/race/river = every phone plays
  var MODE = { mcq: 'cap', multi: 'cap', order: 'cap', lock: 'cap', power: 'cap', buzz: 'buzz', vote: 'all', race: 'all', river: 'all' };
  var HR = typeof HUWRULES !== 'undefined' ? HUWRULES : null;
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function range(n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; }
  // turns a bank question into what the phones may see (pub) and what only the presenter's laptop keeps (key)
  function deal(q, rnd) {
    var p, o;
    if (q.t === 'mcq' || q.t === 'buzz') { p = shuffle(range(q.o.length), rnd); return { pub: { o: p.map(function (i) { return q.o[i]; }) }, key: p.indexOf(0) }; }
    if (q.t === 'vote') return { pub: { o: ['صح', 'فيلم هندي'] }, key: q.a ? 0 : 1 };
    if (q.t === 'order') { do p = shuffle(range(q.o.length), rnd); while (p.every(function (x, i) { return x === i; })); return { pub: { o: p.map(function (i) { return q.o[i]; }) }, key: range(q.o.length).map(function (i) { return p.indexOf(i); }) }; }
    if (q.t === 'multi') { o = q.ok.concat(q.no); p = shuffle(range(o.length), rnd); return { pub: { o: p.map(function (i) { return o[i]; }), k: q.ok.length }, key: range(o.length).filter(function (j) { return p[j] < q.ok.length; }) }; }
    if (q.t === 'lock') { var k = []; return { pub: { qs: q.qs.map(function (x) { var s = shuffle(range(x.o.length), rnd); k.push(s.indexOf(x.k)); return { q: x.q, o: s.map(function (i) { return x.o[i]; }) }; }) }, key: k }; }
    if (q.t === 'power') return { pub: { L: q.L.map(function (l) { return { n: l.n, c: l.c, w: l.w, l: l.l }; }) }, key: q.L.map(function (l) { return [l.k, l.y]; }) };
    if (q.t === 'race') return { pub: { bins: q.bins, sh: q.sh, lim: q.lim, d: q.d }, key: null };
    return { pub: {}, key: null };
  }
  function int(x, m) { return typeof x === 'number' && x === Math.floor(x) && x >= 0 && x < m; }
  function valid(q, pub, v, el) {
    var n = (pub.o || []).length;
    if (q.t === 'mcq' || q.t === 'buzz' || q.t === 'vote') return int(v, n);
    if (!Array.isArray(v)) return false;
    if (q.t === 'lock') return v.length === 3 && v.every(function (x, i) { return int(x, pub.qs[i].o.length); });
    if (q.t === 'power') return v.length === pub.L.length && v.every(function (x, i) { return int(x, 3) && (x !== 1 || pub.L[i].l); });
    if (q.t === 'race') return v.length === 2 && int(v[0], 999) && int(v[1], 999) && v[0] + v[1] <= (el || 0) / 180 + 5;
    if (q.t === 'river') return v.length === 2 && int(v[0], 7) && (v[1] === null || (Array.isArray(v[1]) && HR.replay(v[1]).ok));
    if (v.length > n) return false;
    var s = {}; return v.every(function (x) { if (!int(x, n) || s[x]) return false; s[x] = 1; return true; }) && (q.t !== 'order' || v.length === n);
  }
  // how many parts are right, out of how many
  function hits(q, key, v) {
    if (q.t === 'mcq' || q.t === 'buzz' || q.t === 'vote') return [v === key ? 1 : 0, 1];
    if (q.t === 'order' || q.t === 'lock') return [key.filter(function (k, i) { return v[i] === k; }).length, key.length];
    if (q.t === 'power') return [Math.max(0, key.reduce(function (s, k, i) { return s + (v[i] === k[0] ? 10 : k[1] === 'hyg' || k[1] === 'safe' ? -25 : k[1] === 'dim' && v[i] === 0 ? -15 : 0); }, 0)), key.length * 10];
    var ok = v.filter(function (x) { return key.indexOf(x) >= 0; }).length; return [Math.max(0, ok - (v.length - ok)), key.length];
  }
  function kw(L, v) { return L.reduce(function (s, l, i) { return s + l.w * v[i] / 2; }, 0) * .08; }
  // rounds where everyone plays: one team result out of its phones. P = [{v, ms}], on = phones of the team that are connected
  function team(q, key, P, on) {
    if (!P.length) return null; var n = Math.max(P.length, on || 0), s = 0, ms = 0, w;
    if (q.t === 'vote') { w = P.filter(function (p) { return p.v === key; }); w.forEach(function (p) { ms += p.ms; }); return { h: [w.length, n], ms: w.length ? ms / w.length : null }; }
    if (q.t === 'race') { P.forEach(function (p) { s += Math.max(0, p.v[0] - p.v[1]); }); return { avg: Math.round(s / n * 10) / 10, h: null, ms: null }; }
    w = P.filter(function (p) { return p.v[1]; }); if (w.length) return { h: [1, 1], ms: Math.min.apply(0, w.map(function (p) { return p.ms; })), won: w.length };
    return { h: [Math.max.apply(0, P.map(function (p) { return p.v[0]; })), 12], ms: null, won: 0 };
  }
  // the race is scored against the best team of that level
  function race(A) { var mx = 0; Object.keys(A).forEach(function (i) { mx = Math.max(mx, A[i].avg); }); Object.keys(A).forEach(function (i) { A[i].h = [A[i].avg, Math.max(mx, 1)]; }); }
  // the phone reports how long the team had the question in front of it; never trusted beyond 5 s of network delay
  function took(ms, elapsed) { if (typeof ms !== 'number' || !isFinite(ms)) ms = elapsed; return Math.max(0, elapsed - 5000, Math.min(ms, elapsed)); }
  function points(h, ms, T, x) { var f = h[0] / h[1], b = f === 1 && ms != null ? FAST * Math.max(0, 1 - ms / (T * 1000)) : 0; return Math.round((PTS * f + b) * x); }
  function total(res, t) { var s = 0; Object.keys(res).forEach(function (id) { var r = res[id][t]; if (r) s += r.p; }); return s; }
  // idx = the teams to rank; day = add the Quality score too
  function rank(teams, res, idx, day) { return (idx || range(teams.length)).map(function (i) { var t = teams[i]; return { i: i, s: total(res, i) + (t.adj || 0) + (day ? t.qs || 0 : 0) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }); }
  // Egyptian mobile: Arabic digits, spaces, +20 are all fine. '' = not a mobile number
  function mobile(s) { s = String(s || '').replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/\D/g, '').replace(/^(00)?20(?=1)/, '0'); return /^01[0125]\d{8}$/.test(s) ? s : ''; }
  function drop(teams, i, f) { var t = teams[i], out = t.m.filter(f)[0]; t.m = t.m.filter(function (x) { return !f(x); }); if (out && t.cap && t.cap === out.id) t.cap = (t.m.filter(function (x) { return x.id; })[0] || {}).id || ''; }
  function seat(teams, m) {   // one person, one team; the first one in answers for the team. Same number on a new phone = same person
    var name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), T = teams[m.team], no = mobile(m.no); if (!T || name.length < 2 || (m.id && !no)) return 'bad';
    var same = function (x) { return (m.id && x.id === m.id) || (no && x.no === no); }, me = T.m.filter(same)[0];
    if (me) { if (m.id && me.id !== m.id) { if (T.cap === me.id && me.id) T.cap = m.id; me.id = m.id; if (!T.cap) T.cap = m.id; } me.n = name; me.no = no || me.no; teams.forEach(function (t, i) { if (t !== T) drop(teams, i, same); }); return 'ok'; }
    if (!m.id && T.m.some(function (x) { return x.n === name; })) return 'ok';
    if (T.m.length >= SEATS) return 'full';
    teams.forEach(function (t, i) { drop(teams, i, same); });
    T.m.push({ id: m.id || '', n: name, no: no, at: m.at || 0 }); if (m.id && !T.cap) T.cap = m.id;
    return 'ok';
  }
  return { SEATS: SEATS, TEAMS: TEAMS, GRACE: GRACE, SES: SES, MODE: MODE, deal: deal, valid: valid, hits: hits, kw: kw, team: team, race: race, took: took, points: points, total: total, rank: rank, seat: seat, drop: drop, mobile: mobile, shuffle: shuffle };
})();
if (typeof module !== 'undefined') module.exports = LV;
