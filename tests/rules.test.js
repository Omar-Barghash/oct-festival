// Checks the game rules: BFS solution, invalid moves, and that browser + server copies agree.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const R = require('../js/huw-rules.js');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../backend/Code.gs', 'utf8') + ';this.HUW_SRV=HUW;', ctx);
const S0 = ctx.HUW_SRV; const SRV = { replay: m => JSON.parse(JSON.stringify(S0.replay(m))), points: (a,b,c) => S0.points(a,b,c) };
// BFS for the shortest solution
const ALL = R.ALL; const key = (pos, boat) => ALL.map(k => pos[k]).join('') + boat;
function solve() {
  const start = { pos: Object.fromEntries(ALL.map(k => [k, 'L'])), boat: 'L', moves: [] };
  const seen = new Set([key(start.pos, 'L')]); const q = [start];
  while (q.length) {
    const s = q.shift();
    if (ALL.every(k => s.pos[k] === 'R')) return s.moves;
    const here = ALL.filter(k => s.pos[k] === s.boat); const opts = [];
    here.forEach((a, i) => { opts.push([a]); here.slice(i + 1).forEach(b => opts.push([a, b])); });
    for (const m of opts) {
      const r = R.replay(s.moves.concat([m]));
      const pos = { ...s.pos }; m.forEach(k => pos[k] = s.boat === 'L' ? 'R' : 'L');
      const boat = s.boat === 'L' ? 'R' : 'L';
      if (r.ok || r.error === 'not_finished') { const kk = key(pos, boat); if (!seen.has(kk)) { seen.add(kk); q.push({ pos, boat, moves: s.moves.concat([m]) }); } }
    }
  }
}
const sol = solve();
assert.strictEqual(sol.length, 11, 'shortest solution is 11 trips');
assert.deepStrictEqual(R.replay(sol), { ok: true, trips: 11 });
assert.deepStrictEqual(SRV.replay(sol), { ok: true, trips: 11 });
// invalid cases
const bad = [[], [['V', 'P']], [['R', 'R']], [['X']], [['R', 'S', 'G']], [['R'], ['S']], 'nope', [['R', 'V']]];
bad.forEach(b => { assert.strictEqual(R.replay(b).ok, false, JSON.stringify(b)); assert.deepStrictEqual(R.replay(b), SRV.replay(b)); });
assert.strictEqual(R.replay([['R', 'S']]).error, 'rule4_trip_1');
// random agreement
for (let i = 0; i < 3000; i++) {
  const n = 1 + Math.floor(Math.random() * 14), mv = [];
  for (let j = 0; j < n; j++) { const a = ALL[Math.random() * 6 | 0], b = ALL[Math.random() * 6 | 0]; mv.push(Math.random() < .4 ? [a] : [a, b]); }
  assert.deepStrictEqual(R.replay(mv), SRV.replay(mv));
}
// points
const s = { finish: 20, perfect: 5, fastSec: 120, fast: 5, goodSec: 240, good: 3 };
const ss = { huw_points_finish: 20, huw_points_perfect: 5, huw_fast_sec: 120, huw_points_fast: 5, huw_good_sec: 240, huw_points_good: 3 };
[[60000, 11, 30], [130000, 11, 28], [300000, 11, 25], [60000, 13, 25], [250000, 15, 20]].forEach(([ms, t, p]) => {
  assert.strictEqual(R.points(ms, t, s), p); assert.strictEqual(SRV.points(ms, t, ss), p);
});
// «ازاي تخنق زينب؟»: browser and server copies agree
const Z = require('../js/zb-rules.js');
vm.runInContext('this.ZB_SRV=ZB;', ctx);
const ZS = { replay: (l, m) => JSON.parse(JSON.stringify(ctx.ZB_SRV.replay(l, m))), points: (a, b, c) => ctx.ZB_SRV.points(a, b, c) };
assert.strictEqual(Z.ITEMS.length, 30); [0, 1, 2, 3, 4].forEach(b => assert.strictEqual(Z.ITEMS.filter(i => i[2] === b).length, 6));
const good = Z.ITEMS.map((it, i) => [it[0], it[2], 1000 + i * 1500]);
assert.deepStrictEqual(Z.replay(good, 60000), { ok: true, mistakes: 0, sorted: 30 });
const withMist = [['banana', 1, 500]].concat(good); assert.deepStrictEqual(Z.replay(withMist, 60000), { ok: true, mistakes: 1, sorted: 30 });
assert.strictEqual(Z.replay(good.slice(1), 60000).error, 'bad_log');
assert.strictEqual(Z.replay(good.slice(0, 29).concat([['banana', 0, 99999]]), 99999).error, 'twice_30');
assert.strictEqual(Z.replay(good.map((e, i) => [e[0], e[1], i * 100]), 60000).error, 'too_quick_2');
assert.strictEqual(Z.replay(good, 20000).error.indexOf('clock_'), 0);
assert.strictEqual(Z.replay(good.map(e => [e[0], 9, e[2]]), 60000).error, 'bad_entry_1');
for (let i = 0; i < 2000; i++) {
  const l = []; let t = 0; for (let j = 0; j < 30 + (Math.random() * 6 | 0); j++) { t += 200 + Math.random() * 900; l.push([Z.ITEMS[Math.random() * 30 | 0][0], Math.random() * 5 | 0, Math.round(t)]); }
  assert.deepStrictEqual(Z.replay(l, 80000), ZS.replay(l, 80000));
}
const zs = { finish: 20, clean: 5, fastSec: 90, fast: 5, goodSec: 130, good: 3 };
[[60000, 0, 30], [100000, 0, 28], [200000, 0, 25], [60000, 2, 25], [150000, 1, 20]].forEach(([ms, m, p]) => { assert.strictEqual(Z.points(ms, m, zs), p); assert.strictEqual(ZS.points(ms, m, zs), p); });
console.log('rules OK · solution:', JSON.stringify(sol));

// ---- station scoring sheets: browser and server copies agree ----
{
  const SR = require('../js/station-rules.js');
  const ctx2 = {}; vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(__dirname + '/../backend/Code.gs', 'utf8') + ';this.STR_SRV=STR;this.DC=DEFAULT_CRITERIA;', ctx2);
  const rows = ctx2.DC.map(r => ({ station: r[0], id: r[1], type: r[5], points: r[6], max_count: r[7] }));
  const by = st => rows.filter(r => r.station === st);
  const both = (st, m) => { const a = SR.score(by(st), m), b = JSON.parse(JSON.stringify(ctx2.STR_SRV.score(by(st), m))); assert.deepStrictEqual(a, b); return a; };
  // browser copy of the criteria = server copy
  const web = fs.readFileSync(__dirname + '/../js/station-criteria.js', 'utf8'); const c3 = {}; vm.createContext(c3); vm.runInContext(web + ';this.X=STATION_CRITERIA;', c3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c3.X)), JSON.parse(JSON.stringify(ctx2.DC)), 'criteria copies match');
  // six scored stations, maxima as in the source sheets
  assert.deepStrictEqual([...new Set(rows.map(r => r.station))], ['kenz', 'rahina', 'ww3', 'lemby', 'haram', 'nazer']);
  assert.strictEqual(both('kenz', {}).max, 100); assert.strictEqual(both('haram', {}).max, 125); assert.strictEqual(both('rahina', {}).max, 100); assert.strictEqual(both('lemby', {}).max, 180);
  // full marks = 100
  const full = st => Object.fromEntries(by(st).filter(c => c.type !== 'penalty' && c.type !== 'fail' && c.type !== 'bonus').map(c => [c.id, c.max_count]));
  ['kenz', 'rahina', 'ww3', 'lemby', 'haram', 'nazer'].forEach(st => assert.strictEqual(both(st, full(st)).pct, 100, st));
  // lemby: 16/18 right (160) and one critical load off (−25) = 135/180 = 75
  assert.strictEqual(both('lemby', { L01: 16, X01: 1 }).pct, 75);
  // penalties can't go below 0
  assert.strictEqual(both('haram', { X03: 10 }).pct, 0);
  // a critical mistake zeroes the station
  const r1 = both('rahina', Object.assign(full('rahina'), { F02: 1 })); assert.strictEqual(r1.pct, 0); assert(r1.failed);
  // values are clamped to their range
  assert.strictEqual(both('rahina', { B14: 50 }).raw, 8);
  // nazer: board points only, 75 of 150 = 50
  assert.strictEqual(both('nazer', { N01: 150 }).pct, 50);
  // pyramid (20 Dec): 4 floors (60) + 5 items inspected (25) + permit opened (20) + permit quality 5/10 (10) = 115 / 125 = 92
  assert.strictEqual(both('haram', { P01: 4, P02: 5, P03: 1, P04: 5 }).pct, 92);
  // 3 floors (45) + banksman bonus (5) = 50 / 125 = 40; bonus never lifts a full score above 100
  assert.strictEqual(both('haram', { P01: 3, B01: 1 }).pct, 40);
  assert.strictEqual(both('haram', Object.assign(full('haram'), { B01: 1 })).pct, 100);
  console.log('station sheets ok');
}
