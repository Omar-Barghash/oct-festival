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
