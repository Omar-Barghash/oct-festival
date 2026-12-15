// «جحيم تحت الماء» rules — kept identical to HUW in backend/Code.gs (tests/rules.test.js checks both).
// Internal sides: 'L' = start bank, 'R' = finish bank (drawn right→left on screen for Arabic readers).
var HUWRULES = (function () {
  var KIND = { R: 1, S: 1, G: 1 };
  var ALL = ['R', 'S', 'G', 'V', 'P', 'W'];
  function bad(arr) { var a = 0, b = 0; arr.forEach(function (k) { if (KIND[k]) a++; else b++; }); return a > 0 && b > a; }
  function replay(moves) {
    if (!Array.isArray(moves) || moves.length < 1 || moves.length > 200) return { ok: false, error: 'bad_moves' };
    var pos = {}; ALL.forEach(function (k) { pos[k] = 'L'; });
    var boat = 'L';
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (!Array.isArray(m) || m.length < 1 || m.length > 2) return { ok: false, error: 'bad_trip_' + (i + 1) };
      if (m.length === 2 && m[0] === m[1]) return { ok: false, error: 'dup_' + (i + 1) };
      var to = boat === 'L' ? 'R' : 'L';
      for (var j = 0; j < m.length; j++) {
        if (!(m[j] in pos) || pos[m[j]] !== boat) return { ok: false, error: 'not_on_bank_' + (i + 1) };
        pos[m[j]] = to;
      }
      boat = to;
      var l = [], r = [];
      ALL.forEach(function (k) { (pos[k] === 'L' ? l : r).push(k); });
      if (bad(l) || bad(r)) return { ok: false, error: 'rule4_trip_' + (i + 1) };
    }
    var done = ALL.every(function (k) { return pos[k] === 'R'; });
    return done ? { ok: true, trips: moves.length } : { ok: false, error: 'not_finished' };
  }
  function points(ms, trips, s) {
    var p = +s.finish;
    if (trips === 11) p += +s.perfect;
    if (ms <= s.fastSec * 1000) p += +s.fast; else if (ms <= s.goodSec * 1000) p += +s.good;
    return p;
  }
  return { KIND: KIND, ALL: ALL, bad: bad, replay: replay, points: points };
})();
if (typeof module !== 'undefined') module.exports = HUWRULES;
