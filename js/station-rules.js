// Station scoring rules — kept identical to STR in backend/Code.gs (tests/rules.test.js checks both).
// A station's score is out of 100: (sum of earned points, clamped 0..max) ÷ max × 100, where max is the sum of
// all positive points (a «bonus» tick adds points but not to the max, so it can only make up lost points). A ticked «fail» item (critical mistake) makes the station score 0.
var STRULES = (function () {
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function clean(c, v) {
    var t = c.type, mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'fail' || t === 'bonus') return num(v) > 0 ? 1 : 0;
    return Math.max(0, Math.min(mx, Math.round(num(v) * 10) / 10));
  }
  function maxOf(c) {
    var t = c.type, p = num(c.points), mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'scale') return Math.max(0, p);
    if (t === 'count') return Math.max(0, p * mx);
    return 0;
  }
  function earned(c, v) {
    var t = c.type, p = num(c.points), mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'bonus') return v ? p : 0;
    if (t === 'count' || t === 'penalty') return p * v;
    if (t === 'scale') return p * v / mx;
    return 0;
  }
  function score(criteria, marks) {
    marks = marks || {};
    var max = 0, raw = 0, failed = false, done = 0, out = {};
    criteria.forEach(function (c) {
      max += maxOf(c);
      if (!(c.id in marks) || marks[c.id] === '' || marks[c.id] == null) return;
      var v = clean(c, marks[c.id]); out[c.id] = v; done++;
      if (c.type === 'fail' && v) failed = true;
      raw += earned(c, v);
    });
    raw = Math.round(raw * 10) / 10;
    var pct = max > 0 ? Math.round(Math.max(0, Math.min(max, raw)) / max * 1000) / 10 : 0;
    if (failed) pct = 0;
    return { raw: raw, max: max, pct: pct, failed: failed, done: done, total: criteria.length, marks: out };
  }
  return { score: score, clean: clean, maxOf: maxOf };
})();
if (typeof module !== 'undefined') module.exports = STRULES;
