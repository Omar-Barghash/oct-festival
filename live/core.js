// Live edition rules — pure functions, tested by tests/live.test.js.
var LV = (function () {
  var SEATS = 7, TEAMS = 12, PTS = 100, FAST = 50, GRACE = 4000, SES = { A: [0, 1, 2, 3, 4, 5], B: [6, 7, 8, 9, 10, 11] };
  // cap = the captain's phone answers · buzz = first phone to press · vote/race/river = every phone plays · quest = any phone of the team
  var MODE = { mcq: 'cap', multi: 'cap', order: 'cap', power: 'cap', quest: 'any', buzz: 'buzz', vote: 'all', race: 'all', river: 'all', path: 'cap', sort: 'cap', spot: 'all', erase: 'all', bins: 'all' };
  var RUN = { race: 1, erase: 1, bins: 1 };   // games of speed: every phone scores right − wrong, teams are ranked by the average
  function now(room, s) { return SES[room === 'Q' ? (s === 'A' ? 'B' : 'A') : s]; }   // the teams in this room: Quality has the other six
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
    if (q.t === 'quest') { var k = []; return { pub: { bx: q.bx.map(function (b, i) { k.push([]); return { qs: b.qs.map(function (x) { var s = shuffle(range(x.o.length), rnd); k[i].push(s.indexOf(x.k)); return { q: x.q, o: s.map(function (j) { return x.o[j]; }) }; }) }; }) }, key: k }; }
    // «اللمبي»: the switches carry no names — perm[switch] = the load it really works
    if (q.t === 'power') return { pub: { L: q.L.map(function (l) { return { n: l.n, r: l.r, w: l.w, t: l.t, x: l.x, y: l.y }; }), R: q.R.map(function (r) { return { n: r.n, s: r.s }; }) }, key: { perm: shuffle(range(q.L.length), rnd) } };
    // Quality: path = six places on the board, ten cards · sort = causes on the fishbone, some fit two bones · spot = taps on a picture
    if (q.t === 'path') { o = q.ok.concat(q.no); p = shuffle(range(o.length), rnd); return { pub: { o: p.map(function (i) { return o[i]; }), sl: q.sl, d: q.d }, key: q.ok.map(function (x, i) { return p.indexOf(i); }) }; }
    if (q.t === 'sort') { p = shuffle(range(q.c.length), rnd); return { pub: { o: p.map(function (i) { return q.c[i][0]; }), cat: q.cat, d: q.d }, key: p.map(function (i) { return q.c[i][1]; }) }; }
    if (q.t === 'spot') return { pub: { img: q.img, a: q.a, k: q.h.length, d: q.d }, key: q.h };
    if (q.t === 'erase' || q.t === 'bins') return { pub: { it: q.it, mo: q.mo, cat: q.cat, lim: q.lim, d: q.d }, key: null };
    if (q.t === 'race') return { pub: { bins: q.bins, sh: q.sh, lim: q.lim, d: q.d }, key: null };
    return { pub: {}, key: null };
  }
  function int(x, m) { return typeof x === 'number' && x === Math.floor(x) && x >= 0 && x < m; }
  function valid(q, pub, v, el) {
    var n = (pub.o || []).length;
    if (q.t === 'mcq' || q.t === 'buzz' || q.t === 'vote') return int(v, n);
    if (!Array.isArray(v)) return false;
    if (q.t === 'power') return v.length === pub.L.length && v.every(function (x) { return x === 0 || x === 1; });
    if (q.t === 'path') { var u = {}; return v.length === pub.sl.length && v.every(function (x) { if (x === null) return true; if (!int(x, n) || u[x]) return false; u[x] = 1; return true; }); }
    if (q.t === 'sort') return v.length === n && v.every(function (x) { return x === null || int(x, pub.cat.length); });
    if (q.t === 'spot') return v.length <= pub.k && v.every(function (x) { return Array.isArray(x) && x.length === 2 && x.every(function (y) { return typeof y === 'number' && y >= 0 && y <= 100; }); });
    if (RUN[q.t]) return v.length === 2 && int(v[0], 999) && int(v[1], 999) && v[0] + v[1] <= (el || 0) / 180 + 5;
    if (q.t === 'river') return v.length === 2 && int(v[0], 7) && (v[1] === null || (Array.isArray(v[1]) && HR.replay(v[1]).ok));
    if (v.length > n) return false;
    var s = {}; return v.every(function (x) { if (!int(x, n) || s[x]) return false; s[x] = 1; return true; }) && (q.t !== 'order' || v.length === n);
  }
  // how many parts are right, out of how many
  function hits(q, key, v) {
    if (q.t === 'mcq' || q.t === 'buzz' || q.t === 'vote') return [v === key ? 1 : 0, 1];
    if (q.t === 'order') return [key.filter(function (k, i) { return v[i] === k; }).length, key.length];
    if (q.t === 'path') return [key.filter(function (k, i) { return v[i] === k; }).length, key.length];
    if (q.t === 'sort') return [key.filter(function (k, i) { return k.indexOf(v[i]) >= 0; }).length, key.length];
    if (q.t === 'spot') return [spots(q, v), key.length];
    if (q.t === 'power') return [Math.max(0, power(q, loads(key, v))), 180];
    var ok = v.filter(function (x) { return key.indexOf(x) >= 0; }).length; return [Math.max(0, ok - (v.length - ok)), key.length];
  }
  // each tap takes the nearest thing still free, within 8% of the picture's width
  function spots(q, v) { var D = [], T = {}, H = {}, c = 0; v.forEach(function (p, i) { q.h.forEach(function (h, j) { var d = Math.hypot(p[0] - h[0], (p[1] - h[1]) / q.a); if (d <= 8) D.push([d, i, j]); }); }); D.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) { if (T[x[1]] || H[x[2]]) return; T[x[1]] = H[x[2]] = 1; c++; }); return c; }
  function loads(key, v) { var o = []; key.perm.forEach(function (l, s) { o[l] = v[s]; }); return o; }   // switch order → load order
  function kw(L, on) { return L.reduce(function (s, l, i) { return s + (on[i] ? l.w : 0); }, 0); }
  // 10 for each of the 10 loads and 8 rooms of lamps; −25 for a hygiene or safety load off, −15 for a dark room where people walk
  function power(q, on) {
    var s = 0; q.L.forEach(function (l, i) { if (l.t !== 'lamp') s += on[i] === l.k ? 10 : l.h === 'hyg' ? -25 : 0; });
    q.R.forEach(function (r, i) { var c = 0; q.L.forEach(function (l, j) { if (l.t === 'lamp' && l.r === i) c += on[j]; }); s += r.c.indexOf(c) >= 0 ? 10 : r.y === 'safe' ? -25 : r.y === 'dim' && !c ? -15 : 0; });
    return s;
  }
  // the right state of the plant: needed loads on, the first c lamps of each room on
  function best(q) { var seen = {}; return q.L.map(function (l) { if (l.t !== 'lamp') return l.k; seen[l.r] = (seen[l.r] || 0) + 1; return seen[l.r] <= q.R[l.r].c[0] ? 1 : 0; }); }
  function opens(key, b, v) { return Array.isArray(v) && !!key[b] && key[b].every(function (k, i) { return v[i] === k; }); }
  // rounds where everyone plays: one team result out of its phones. P = [{v, ms}], on = phones of the team that are connected
  function team(q, key, P, on) {
    if (!P.length) return null; var n = Math.max(P.length, on || 0), s = 0, ms = 0, w;
    if (q.t === 'vote') { w = P.filter(function (p) { return p.v === key; }); w.forEach(function (p) { ms += p.ms; }); return { h: [w.length, n], ms: w.length ? ms / w.length : null }; }
    if (q.t === 'spot') { P.forEach(function (p) { s += spots(q, p.v); }); return { h: [s, n * key.length], ms: null }; }
    if (RUN[q.t]) { P.forEach(function (p) { s += Math.max(0, p.v[0] - p.v[1]); }); return { avg: Math.round(s / n * 10) / 10, h: null, ms: null }; }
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
  return { SEATS: SEATS, TEAMS: TEAMS, GRACE: GRACE, SES: SES, MODE: MODE, RUN: RUN, now: now, deal: deal, valid: valid, hits: hits, kw: kw, loads: loads, best: best, opens: opens, team: team, race: race, took: took, points: points, total: total, rank: rank, seat: seat, drop: drop, mobile: mobile, shuffle: shuffle };
})();
if (typeof module !== 'undefined') module.exports = LV;
