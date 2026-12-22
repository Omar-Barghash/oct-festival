// Runs backend/Code.gs in node with fake Google services and walks the main flows.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
function mkSheet(name) {
  const s = { name, d: [], rtl: false };
  const norm = v => (typeof v === 'string' && v[0] === "'") ? v.slice(1) : v;
  const ensure = (r, c) => { while (s.d.length < r) s.d.push([]); s.d.forEach(row => { while (row.length < c) row.push(''); }); };
  const width = () => Math.max(1, ...s.d.map(r => r.length));
  const range = (r, c, nr, nc) => ({
    getValues: () => { ensure(r + nr - 1, c + nc - 1); return s.d.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc)); },
    setValues: v => { ensure(r + v.length - 1, c + v[0].length - 1); v.forEach((row, i) => row.forEach((x, j) => s.d[r - 1 + i][c - 1 + j] = norm(x))); return range(r, c, nr, nc); },
    setValue: x => { ensure(r, c); s.d[r - 1][c - 1] = norm(x); },
    clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (s.d[r - 1 + i]) s.d[r - 1 + i][c - 1 + j] = ''; },
    setNumberFormat: () => range(r, c, nr, nc), setFontWeight: () => range(r, c, nr, nc), setBackground: () => range(r, c, nr, nc), setFontColor: () => range(r, c, nr, nc)
  });
  const lastRow = () => { for (let i = s.d.length - 1; i >= 0; i--) if (s.d[i].some(x => x !== '')) return i + 1; return 0; };
  Object.assign(s, {
    getName: () => name, getLastRow: lastRow, getMaxRows: () => 1000,
    getRange: (a, b, c, d) => typeof a === 'string' ? range(1, 1, 1, 1) : range(a, b, c || 1, d || 1),
    getDataRange: () => { const lr = Math.max(lastRow(), 1); return { getValues: () => { ensure(lr, width()); return s.d.slice(0, lr).map(r => r.slice(0, width())); } }; },
    appendRow: row => { const lr = lastRow(); ensure(lr + 1, row.length); s.d[lr] = row.map(norm); while (s.d[lr].length < width()) s.d[lr].push(''); },
    setFrozenRows: () => {}, setRightToLeft: v => { s.rtl = v; }, clear: () => { s.d = []; }
  });
  return s;
}
function mkSS() {
  const sheets = [mkSheet('Sheet1')];
  return { sheets, setSpreadsheetTimeZone() {}, getSheetByName: n => sheets.find(x => x.name === n) || null,
    insertSheet: n => { const x = mkSheet(n); sheets.push(x); return x; }, getSheets: () => sheets, deleteSheet: x => sheets.splice(sheets.indexOf(x), 1) };
}
const main = mkSS(), qr = mkSS(), reg = mkSS();
qr.insertSheet('Leaderboard').d = [['#', 'الاسم', 'الموبايل', 'كوادر اتجاوبت', 'أسئلة الوعي', 'النقط'], [1, 'عمر برغش', 1225181610, 1, '0 / 1', 7], [2, 'حد تاني', 1099999999, 2, '', 6]];
reg.sheets[0].d = [['Timestamp', 'رقم الفريق', 'اسم الستوديو', 'اسم الفيلم أو الاستعراض اللي هتقدموه يوم المهرجان', 'فكرة', 'اسم المخرج بالكامل', 'القسم', 'رقم الموبايل', 'الإيميل', 'النجم 01', 'النجم 02'],
  ['t', 1, 'Oct Presents', 'عبده فى مهمة مستحيلة', '', 'محمد فريد', '', '', '', 'a', 'b'], ['t', 2, 'الشعلة المضيئة', 'عف... لوتو', '', 'على طنطاوى', '', '', '', 'c', '']];
const cache = new Map(); let uuid = 0; let clock = Date.parse('2026-12-16T10:00:00Z');
const ctx = {
  SpreadsheetApp: { openById: id => id === 'MAIN' ? main : id.startsWith('1AKV') ? qr : reg },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ text: t }) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  PropertiesService: (() => { const pr = new Map(); return { getScriptProperties: () => ({ getProperty: k => pr.has(k) ? pr.get(k) : null, setProperty: (k, v) => pr.set(k, v) }) }; })(),
  Utilities: { getUuid: () => 'u' + (++uuid), formatDate: d => d.toISOString(), DigestAlgorithm: { SHA_256: 1 },
    computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(s).digest()).map(b => b > 127 ? b - 256 : b) },
  ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
  Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } },
  console
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../backend/Code.gs', 'utf8').replace("'1jGYqCA3Crbsa26fgwR-ULvCRdUQSNHHCrEadxuwKzJE'", "'MAIN'") + ';this.API_=API;this.doPost_=doPost;this.setup_=setup;this.cron_=cron;this.reset_=function(){_cache={};};this.scanAliases=scanAliases;this.bust_=bust_;', ctx);
const call = p => { ctx.reset_(); const r = JSON.parse(ctx.doPost_({ postData: { contents: JSON.stringify(p) } }).text); return r; };

ctx.setup_();
assert(main.getSheetByName('Ledger') && !main.getSheetByName('Sheet1'), 'tabs created');
let c = call({ action: 'config' });
assert.strictEqual(c.teams.length, 2); assert.strictEqual(c.stations.length, 6, 'dawarly is a side activity');
assert.deepStrictEqual(c.stations.map(s => s.criteria.length), [12, 18, 3, 20, 8, 1]); assert.strictEqual(c.stations[1].name, 'بين التانك والأرض');
// QR import ran in setup: Omar 7 points even before registering
let b = call({ action: 'board' }); assert.strictEqual(b.associates[0].pts, 7); assert(!('mobile' in b.associates[0]), 'no mobiles on public board');
// register (Arabic digits, 10-digit, +20 forms)
let r = call({ action: 'register', name: 'عمر برغش', mobile: '٠١٢٢٥١٨١٦١٠', team: 1 });
assert(r.ok, JSON.stringify(r)); const tok = r.token; assert.strictEqual(r.me.points, 7); assert.strictEqual(r.me.team, 1);
assert.strictEqual(call({ action: 'register', name: 'x', mobile: '12345', team: 1 }).error, 'bad_mobile');
assert.strictEqual(call({ action: 'register', name: 'x', mobile: '01012345678', team: 9 }).error, 'bad_team');
assert.strictEqual(call({ action: 'me', mobile: '01225181610', token: 'wrong' }).error, 'not_registered');
// game: invalid, too fast, valid
const sol = [['R','V'],['R'],['P','W'],['V'],['R','S'],['R','P'],['R','G'],['W'],['V','P'],['R'],['R','W']];
let s = call({ action: 'gameStart', mobile: '+201225181610', token: tok }); assert(s.runId);
clock += 5000; assert.strictEqual(call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: sol }).error, 'too_fast');
assert.strictEqual(call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: sol }).error, 'run_expired', 'one finish per run');
s = call({ action: 'gameStart', mobile: '01225181610', token: tok }); clock += 90000;
assert.strictEqual(call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: [['R', 'S']] }).error, 'rule4_trip_1');
s = call({ action: 'gameStart', mobile: '01225181610', token: tok }); const s2 = call({ action: 'gameStart', mobile: '01225181610', token: tok }); clock += 150000;
let f = call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: sol });
assert(f.ok && f.points === 28 && f.best, JSON.stringify(f)); assert.strictEqual(f.me.points, 35);
assert.strictEqual(f.attempts, 4, 'four «أكشن» presses before the first correct solve'); assert.strictEqual(f.me.huwAttempts, 4); assert.strictEqual(f.top[0].attempts, 4);
// v1.3.0: first correct solve locks the game
assert.strictEqual(call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s2.runId, moves: sol }).error, 'huw_done', 'a run opened earlier cannot replace the first solve');
assert.strictEqual(call({ action: 'gameStart', mobile: '01225181610', token: tok }).error, 'huw_done', 'no new run after a correct solve');
assert.strictEqual(call({ action: 'me', mobile: '01225181610', token: tok }).me.points, 35);
// «ازاي تخنق زينب؟»
const ZR = require('../js/zb-rules.js');
const zlog = ZR.ITEMS.map((it, i) => [it[0], it[2], 2000 + i * 2000]); zlog.unshift(['battery', 0, 500]);
let z = call({ action: 'zbStart', mobile: '01225181610', token: tok }); assert(z.runId && z.attempt === 1 && z.timeSec === 180);
clock += 10000; assert.strictEqual(call({ action: 'zbFinish', mobile: '01225181610', token: tok, runId: z.runId, log: zlog }).error.indexOf('clock_'), 0, 'log ahead of the server clock');
z = call({ action: 'zbStart', mobile: '01225181610', token: tok }); clock += 400000;
assert.strictEqual(call({ action: 'zbFinish', mobile: '01225181610', token: tok, runId: z.runId, log: zlog }).error, 'time_up');
z = call({ action: 'zbStart', mobile: '01225181610', token: tok }); clock += 70000;
let zf = call({ action: 'zbFinish', mobile: '01225181610', token: tok, runId: z.runId, log: JSON.stringify(zlog) });
assert(zf.ok, JSON.stringify(zf)); assert.strictEqual(zf.mistakes, 1); assert.strictEqual(zf.points, 25); assert.strictEqual(zf.attempts, 3);
assert.strictEqual(zf.me.zbBestPts, 25); assert.strictEqual(zf.me.zbMistakes, 1); assert.strictEqual(zf.me.points, 60);
assert.strictEqual(call({ action: 'zbStart', mobile: '01225181610', token: tok }).error, 'zb_done', 'locked after the first win');
assert.strictEqual(call({ action: 'zbBoard' }).top[0].mistakes, 1);
assert.strictEqual(call({ action: 'config' }).zb.finish, 20);
assert.strictEqual(main.getSheetByName('Ledger').d.filter(x => String(x[0]).startsWith('game:huw')).length, 1);
// staff
const staff = main.getSheetByName('Staff').d; const pin = role => String(staff.find(x => x[1] === role)[3]);
const pinOf = scope => String(staff.find(x => x[2] === scope)[3]);
assert.strictEqual(call({ action: 'staffLogin', pin: '9' }).error, 'bad_pin');
const st = call({ action: 'staffLogin', pin: pinOf('kenz') }); assert(st.ok);
assert.strictEqual(call({ action: 'score', staffToken: st.staffToken, team: 1, points: 120 }).error, 'bad_points');
assert(call({ action: 'score', staffToken: st.staffToken, team: 1, points: 80 }).ok);
assert(call({ action: 'score', staffToken: st.staffToken, team: 1, points: 85, note: 'fix' }).ok, 'rescore overwrites');
assert.strictEqual(call({ action: 'score', staffToken: st.staffToken, kind: 'gt', team: 1, points: 50 }).error, 'forbidden');
// ---- scoring sheet: two scorers fill parts, the server merges and scores ----
{
  const j1 = call({ action: 'staffLogin', pin: pinOf('kenz') }), j2 = call({ action: 'staffLogin', pin: pinOf('kenz') });
  let r = call({ action: 'score', staffToken: j1.staffToken, team: 2, points: 0, marks: { K01: 2, K02: 1, K03: 1, X02: 2 } });
  assert(r.ok, JSON.stringify(r)); assert.strictEqual(r.points, 22, '(6+8+10-2)');
  r = call({ action: 'score', staffToken: j2.staffToken, team: 2, points: 0, marks: { K09: 9, K10: 1, BOGUS: 5 } });
  assert.strictEqual(r.points, 38, '22+9+7');
  const ex = r.existing.find(x => x.team === 2); assert.deepStrictEqual(ex.marks, { K01: 2, K02: 1, K03: 1, X02: 2, K09: 9, K10: 1 }); assert(/^38 \/ 100/.test(ex.note), ex.note);
  r = call({ action: 'score', staffToken: j1.staffToken, team: 2, points: 0, marks: { X02: null } }); assert.strictEqual(r.points, 40, 'un-mark');
  // Got Talent manual result: admin only
  assert.strictEqual(call({ action: 'score', staffToken: call({ action: 'staffLogin', pin: pin('gt') }).staffToken, kind: 'gt', team: 1, points: 50 }).error, 'forbidden');
  // rahina critical mistake → 0
  const sh = call({ action: 'staffLogin', pin: pinOf('rahina') });
  r = call({ action: 'score', staffToken: sh.staffToken, team: 1, points: 0, marks: { B01: 1, B03: 1, B06: 1 } }); assert.strictEqual(r.points, 26);
  r = call({ action: 'score', staffToken: sh.staffToken, team: 1, points: 0, marks: { F01: 1 } }); assert.strictEqual(r.points, 0); assert(/خطأ قاتل/.test(r.existing[0].note));
  r = call({ action: 'score', staffToken: sh.staffToken, team: 1, points: 0, marks: { F01: 0 } }); assert.strictEqual(r.points, 26);
  assert.strictEqual(main.getSheetByName('Marks').d.length, 3, 'header + 2 sheets');
  // clear the test rows so the board numbers below stay as before
  const L = main.getSheetByName('Ledger'); L.d = L.d.filter(x => !(x[0] === 'station:kenz:2' || x[0] === 'station:rahina:1'));
}
const po = call({ action: 'staffLogin', pin: pin('poster') });
assert(call({ action: 'score', staffToken: po.staffToken, kind: 'poster', team: 2, points: 70 }).ok);
const ad = call({ action: 'staffLogin', pin: pin('admin') });
assert(call({ action: 'score', staffToken: ad.staffToken, kind: 'gt', team: 2, points: 90 }).ok);
assert(call({ action: 'score', staffToken: ad.staffToken, kind: 'station', scope: 'nazer', team: 2, points: 60 }).ok);
assert.strictEqual(call({ action: 'importQR', staffToken: st.staffToken }).error, 'forbidden');
assert.strictEqual(call({ action: 'importQR', staffToken: ad.staffToken }).imported, 2);
assert.strictEqual(main.getSheetByName('Ledger').d.filter(x => String(x[0]).startsWith('qr:')).length, 2, 'QR upserts, no duplicates');
b = call({ action: 'board' });
const t1 = b.teams.find(t => t.no === 1), t2 = b.teams.find(t => t.no === 2);
// team1: stations 85/600*100=14.17*40 + assoc 100*20 → (566.7+2000)/100=25.7 ; team2: st 60/600=10*40=400 + gt 90*30=2700 + poster 70*10=700 → 38
assert.strictEqual(t1.total, 25.7, JSON.stringify(t1)); assert.strictEqual(t2.total, 38, JSON.stringify(t2));
assert.strictEqual(b.teams[0].no, 2);
assert(call({ action: 'recompute', staffToken: ad.staffToken }).ok);
assert(main.getSheetByName('Scoreboard').d.length > 4);

// ---- OCT Got Talent ----
staff.push(['حكم 1', 'gthead', 'gt', '700001', 'TRUE'], ['حكم 2', 'judge', 'gt', '700002', 'TRUE'], ['حكم 3', 'judge', 'gt', '700003', 'TRUE']);
let g = call({ action: 'gtState' }); assert(g.ok && g.acts.length === 2 && g.acts[0].status === 'waiting', JSON.stringify(g));
const h = call({ action: 'staffLogin', pin: '700001' }), j2 = call({ action: 'staffLogin', pin: '700002' }), j3 = call({ action: 'staffLogin', pin: '700003' });
assert.strictEqual(call({ action: 'gtControl', staffToken: j2.staffToken, op: 'start', team: 1 }).error, 'forbidden');
assert.strictEqual(call({ action: 'gtScore', staffToken: j2.staffToken, team: 1, message: 8, creativity: 7, participation: 9, stage: 6 }).error, 'act_not_started');
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'move', team: 2, dir: 'up' }).ok);
g = call({ action: 'gtState' }); assert.strictEqual(g.acts[0].team, 2, 'reordered');
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'start', team: 2 }).ok);
assert.strictEqual(call({ action: 'gtControl', staffToken: h.staffToken, op: 'start', team: 1 }).error, 'another_live');
assert.strictEqual(call({ action: 'gtVote', team: 2, device: 'devAAAAAAAA', message: 9, creativity: 9 }).error, 'vote_closed');
clock += 12 * 60000;   // 12 minutes on stage → overtime
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'end', team: 2 }).ok);
g = call({ action: 'gtState' }); assert(g.vote && g.vote.team === 2 && g.onStage.team === 2);
[h, j2, j3].forEach((x, i) => assert.strictEqual(call({ action: 'gtScore', staffToken: x.staffToken, team: 2, message: 8, creativity: 7, participation: 9, stage: 6 + i }).total, 32 + 21 + 18 + 6 + i));
assert(call({ action: 'gtScore', staffToken: j2.staffToken, team: 2, message: 9, creativity: 7, participation: 9, stage: 7 }).ok, 'judge edits before close');
for (let i = 0; i < 12; i++) assert(call({ action: 'gtVote', team: 2, device: 'device' + 'X'.repeat(4) + i, message: 10, creativity: 9 }).ok);
assert.strictEqual(call({ action: 'gtVote', team: 2, device: 'deviceXXXX0', message: 10, creativity: 9 }).error, 'already_voted');
assert.strictEqual(call({ action: 'gtVote', team: 2, mobile: '01225181610', token: tok, device: 'omarphone123', message: 1, creativity: 1 }).ok, true, 'other team ok');
clock += 6 * 60000;
assert.strictEqual(call({ action: 'gtVote', team: 2, device: 'lateDevice99', message: 5, creativity: 5 }).error, 'vote_closed');
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'close', team: 2 }).ok);
assert.strictEqual(call({ action: 'gtScore', staffToken: j2.staffToken, team: 2, message: 1, creativity: 1, participation: 1, stage: 1 }).error, 'act_closed');
// team 1: start/end quickly, own-team vote blocked (Omar is team 1)
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'start', team: 1 }).ok); clock += 9 * 60000;
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'end', team: 1 }).ok);
assert.strictEqual(call({ action: 'gtVote', team: 1, mobile: '01225181610', token: tok, device: 'omarphone123', message: 10, creativity: 10 }).error, 'own_team');
assert.strictEqual(call({ action: 'gtControl', staffToken: h.staffToken, op: 'close', team: 1 }).error, 'judges_missing');
assert(call({ action: 'gtScore', staffToken: h.staffToken, team: 1, message: 10, creativity: 10, participation: 10, stage: 10 }).ok);
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'close', team: 1, reason: 'جهازين وقعوا' }).ok);
g = call({ action: 'gtState' }); assert(!g.results, 'hidden before announce');
let bb = call({ action: 'board' }); assert.strictEqual(bb.teams.find(t => t.no === 2).raw.gt, 90, 'manual gt ledger still wins before announce');
const panel = call({ action: 'gtPanel', staffToken: h.staffToken }); assert(!panel.results && panel.acts.find(a => a.team === 2).votes === 13);
assert(call({ action: 'gtControl', staffToken: h.staffToken, op: 'announce', value: true }).ok);
g = call({ action: 'gtState' });
const r2 = g.results.best.find(x => x.team === 2), r1 = g.results.best.find(x => x.team === 1);
// team 2 panel: (77 + 80 + 78)/3 = 78.33 − 5 overtime = 73.3 ; audience 12×(40+27)/70*100=95.7 and 1×10 → (12*95.7+10)/13=89.1 ; best (73.3+89.1)/2=81.2
assert.strictEqual(r2.panel, 74.3, JSON.stringify(r2)); assert.strictEqual(r2.audience, 89.1, JSON.stringify(r2)); assert.strictEqual(r2.best, 81.7);
assert.strictEqual(r1.best, 100); assert.strictEqual(g.results.choice.team, 2);
bb = call({ action: 'board' }); assert.strictEqual(bb.teams.find(t => t.no === 1).raw.gt, 100, 'announced GT feeds best team');
console.log('gt OK');

// v1.2.0 — board hidden from the public, admins still see it
{
  const set = main.getSheetByName('Settings').d, row = set.find(r => r[0] === 'board_public'); row[1] = 'FALSE'; cache.delete('board');
  assert.strictEqual(call({ action: 'board' }).error, 'board_hidden', 'public cannot see board');
  assert.strictEqual(call({ action: 'board', staffToken: st.staffToken }).error, 'board_hidden', 'station scorer cannot see board');
  assert(call({ action: 'board', staffToken: ad.staffToken }).teams, 'admin sees board');
  assert.strictEqual(call({ action: 'gameBoard' }).top.length, 0, 'game top hidden from public');
  row[1] = 'TRUE';
  console.log('admin-only board OK');
}

// v1.4.0 — edits in the registration form flow in on the 10-min cron; late teams join the running order
{
  reg.sheets[0].d[1][2] = 'ستوديو متعدّل'; reg.sheets[0].d[1][3] = 'فيلم جديد';
  reg.sheets[0].d.push(['t', 3, 'فريق متأخر', 'فيلم 3', '', 'حد', '', '', '', 'x', '']);
  ctx.reset_(); ctx.cron_();
  const cf = call({ action: 'config' });
  assert.strictEqual(cf.teams.length, 3, 'new team synced');
  const t1 = cf.teams.find(t => +t.no === 1 || +t.team_no === 1);
  assert(JSON.stringify(t1).includes('ستوديو متعدّل') && JSON.stringify(t1).includes('فيلم جديد'), 'edited names synced: ' + JSON.stringify(t1));
  const gs = call({ action: 'gtState' });
  assert.strictEqual(gs.acts.length, 3, 'late team added to running order');
  assert.deepStrictEqual(gs.acts.map(a => [a.team, +a.half]), [[1, 1], [3, 1], [2, 2]], '3 teams → 2/1, late team at the end of half 1: ' + JSON.stringify(gs.acts.map(a => [a.team, a.half])));
  reg.sheets[0].d.push(['t', 4, 'رابع', 'فيلم 4', '', 'حد', '', '', '', '', '']);
  ctx.reset_(); ctx.cron_();
  const g4 = call({ action: 'gtState' });
  assert.deepStrictEqual(g4.acts.map(a => [a.team, +a.half]), [[1, 1], [3, 1], [2, 2], [4, 2]], '4 teams → 2/2: ' + JSON.stringify(g4.acts.map(a => [a.team, a.half])));
  assert(JSON.stringify(gs.acts).includes('ستوديو متعدّل'), 'Got Talent shows the new studio name');
  console.log('team auto-sync OK');
}
// v1.7.0 — engagement dashboard (admin only)
{
  assert.strictEqual(call({ action: 'engagement', staffToken: st.staffToken }).error, 'forbidden', 'station PIN cannot open it');
  assert(!call({ action: 'engagement' }).ok, 'no token');
  const e = call({ action: 'engagement', staffToken: ad.staffToken, fresh: 1 });
  assert(e.ok, JSON.stringify(e));
  assert(e.summary.registered >= 1 && e.summary.huw >= 1, JSON.stringify(e.summary));
  const om = e.people.find(x => x.name === 'عمر برغش' && x.app);
  assert(om && om.huw && om.huw.att === 4 && om.qr === 7 && om.tail === '610', JSON.stringify(om));
  assert(!JSON.stringify(e).includes('01225181610'), 'no full mobile numbers');
  assert.strictEqual(e.summary.qrOnly, 1, 'QR player who never opened the app');
  assert(e.teams.find(t => t.no === 1).registered >= 1);
  assert(e.eventDay.stations.length === 6 && e.eventDay.stations.find(x => x.id === 'nazer').teams === 1);
  assert(e.eventDay.gt.acts.length >= 2);
  console.log('engagement OK', JSON.stringify(e.summary));
}
// v1.8.0 — one person on two numbers (Omar, 18 Dec 2026)
{
  const lbs = qr.getSheetByName('Leaderboard');
  const ar = qr.insertSheet('All Responses');
  ar.d = [['الوقت', 'الكادر', 'النوع', 'الاسم', 'الموبايل', 'الإجابة', 'إجابة إضافية', 'صح/غلط', 'النقط']];
  // typo person: main 01011111111 (registered) frames 1,2 ; typo 01011111119 frames 2 (dup, 3 pts) and 3 (5 pts)
  lbs.d.push([3, 'سعيد', 1011111111, 2, '', 8], [4, 'سعيد', 1011111119, 2, '', 8]);
  ar.d.push(['d', 1, '', 'سعيد', 1011111111, '', '', '', 5], ['d', 2, '', 'سعيد', 1011111111, '', '', '', 3], ['d', 2, '', 'سعيد', 1011111119, '', '', '', 3], ['d', 3, '', 'سعيد', 1011111119, '', '', '', 5]);
  // far-away number, same name → different person
  lbs.d.push([5, 'سعيد', 1099998888, 1, '', 4]); ar.d.push(['d', 1, '', 'سعيد', 1099998888, '', '', '', 4]);
  // test account on QR
  lbs.d.push([6, 'A', 1076549876, 1, '', 3]);
  const rs = call({ action: 'register', name: 'سعيد', mobile: '01011111111', team: 2 }); assert(rs.ok);
  ctx.reset_(); assert.strictEqual(ctx.scanAliases(), 1, 'one candidate: the 1-digit typo, not the far number');
  const al = main.getSheetByName('Aliases'); const row = al.d[al.d.length - 1];
  assert.deepStrictEqual([row[0], row[1], row[4]], ['01011111119', '01011111111', 'TRUE'], 'same name → applied automatically');
  // short name of the full name, 2 digits apart → same person, automatic; different name, 1 digit apart → review only
  lbs.d.push([7, 'محمد عادل', 1002849536, 5, '', 42], [8, 'محمد ', 1002849525, 1, '', 3], [9, 'Ahmed Ali', 1055550000, 1, '', 5], [10, 'Mona Samir', 1055550001, 1, '', 7]);
  ctx.reset_(); assert.strictEqual(ctx.scanAliases(), 2);
  const r2 = al.d.slice(-2);
  assert.deepStrictEqual([r2[0][0], r2[0][1], r2[0][4]], ['01002849525', '01002849536', 'TRUE'], 'محمد ↔ محمد عادل');
  assert.strictEqual(r2[1][4], 'FALSE', 'different names → review'); assert(/review/.test(r2[1][6]));
  ctx.reset_(); assert.strictEqual(ctx.scanAliases(), 0, 'nothing new on a second run');
  main.getSheetByName('Archived').d.push(['t', '01076549876', 'A', 'Ledger', 'test', '']);
  ctx.reset_(); ctx.cron_();
  let bb = call({ action: 'board' });
  const sa = bb.associates.filter(a => a.name === 'سعيد');
  assert.strictEqual(sa.length, 2, 'main+typo merged, far number separate: ' + JSON.stringify(sa));
  assert.strictEqual(sa.find(a => a.tail === '111').pts, 13, '8 + 8 − duplicated frame 2 (3)');
  assert.strictEqual(sa.find(a => a.tail === '111').team, 2);
  const L = main.getSheetByName('Ledger').d;
  assert(L.some(r => r[0] === 'qr:01011111119' && +r[7] === 0 && /merged into/.test(r[10])), 'typo row zeroed');
  assert(!L.some(r => r[0] === 'qr:01076549876'), 'archived number not imported');
  // merged app accounts: two registrations of one person, both solved «جحيم تحت الماء»
  const sol = [['R','V'],['R'],['P','W'],['V'],['R','S'],['R','P'],['R','G'],['W'],['V','P'],['R'],['R','W']];
  const play = (mob, name) => { const r1 = call({ action: 'register', name, mobile: mob, team: 2 }); const g = call({ action: 'gameStart', mobile: mob, token: r1.token }); clock += 100000; const f1 = call({ action: 'gameFinish', mobile: mob, token: r1.token, runId: g.runId, moves: sol }); assert(f1.ok, JSON.stringify(f1)); clock += 60000; return r1.token; };
  play('01055555551', 'محمد توفيق'); const tk2 = play('01066666662', 'محمد توفيق');
  al.d.push(['01066666662', '01055555551', 'محمد توفيق', 'merged', 'TRUE', 't', '']);
  ctx.reset_(); ctx.cron_();
  bb = call({ action: 'board' });
  const mt = bb.associates.filter(a => a.name === 'محمد توفيق');
  assert.strictEqual(mt.length, 1, 'one person'); assert.strictEqual(mt[0].tail, '551'); assert.strictEqual(mt[0].games, 30, 'first try only, not 60');
  assert(main.getSheetByName('Ledger').d.some(r => r[0] === 'game:huw:01066666662' && +r[7] === 0 && /^voided:/.test(r[10])));
  assert.strictEqual(call({ action: 'gameStart', mobile: '01066666662', token: tk2 }).error, 'huw_done');
  assert.strictEqual(call({ action: 'zbStart', mobile: '01066666662', token: tk2 }).runId != null, true, 'zb still open: nobody played it');
  ctx.reset_(); ctx.cron_(); assert.strictEqual(main.getSheetByName('Ledger').d.filter(r => /^voided:/.test(r[10] || '')).length, 1, 'idempotent');
  const e2 = call({ action: 'engagement', staffToken: ad.staffToken, fresh: 1 });
  assert(!e2.flags.dupNames.some(d => /توفيق/.test(d.name)), 'merged person not flagged twice');
  assert.strictEqual(e2.flags.dupNames.filter(d => d.name === 'سعيد').length, 1, 'far number still shows as same name, different person');
  console.log('aliases OK');
}
// v1.8.3 team size cap: bigger than 15 → score × 15/size
{
  const T = main.getSheetByName('Teams'); if (T.d[0].indexOf('size') < 0) T.d[0].push('size');
  const iNo = T.d[0].indexOf('team_no'), iSz = T.d[0].indexOf('size');
  const row = T.d.find((r, i) => i > 0 && +r[iNo] === 2);
  ctx.bust_(); ctx.reset_(); const b0 = call({ action: 'board' }).teams.find(t => t.no === 2);
  row[iSz] = 18; ctx.bust_(); ctx.reset_();
  const b1 = call({ action: 'board', fresh: 1 }).teams.find(t => t.no === 2);
  assert.strictEqual(b1.raw.size, 18); assert.strictEqual(b1.raw.factor, 0.833);
  assert(Math.abs(b1.total - Math.round(b0.total * 15 / 18 * 10) / 10) <= 0.1, b0.total + ' → ' + b1.total);
  row[iSz] = 14; ctx.bust_(); ctx.reset_(); const b2 = call({ action: 'board', fresh: 1 }).teams.find(t => t.no === 2);
  assert.strictEqual(b2.total, b0.total, '15 or fewer → no change'); row[iSz] = '';
  // Omar 21 Dec 2026: automatic — more people scoring in the app than the sheet says → the bigger number is the size
  { row[iSz] = 3; const A = main.getSheetByName('Associates'), hA = A.d[0];
    for (let k = 0; k < 17; k++) { const r = call({ action: 'register', name: 'لاعب حجم ' + k, mobile: '0109' + String(10000000 + k).slice(1), team: 2 }); assert(r.token, JSON.stringify(r));
      ctx.ledgerUpsert_({ key: 'test:size:' + k, category: 'associate', source: 'qr', team_no: 2, mobile: '0109' + String(10000000 + k).slice(1), name: 'x', points: 1, max_points: 1, by: 't', note: '' }); }
    ctx.bust_(); ctx.reset_(); const b3 = call({ action: 'board', fresh: 1 }).teams.find(t => t.no === 2);
    assert(b3.raw.activeMembers >= 17 && b3.raw.size === b3.raw.activeMembers && b3.raw.sheetSize === 3 && Math.abs(b3.raw.factor - Math.round(15 / b3.raw.size * 1000) / 1000) < 1e-9, JSON.stringify(b3.raw));
    const L = main.getSheetByName('Ledger'); L.d = L.d.filter(r => !String(r[0]).startsWith('test:size:'));
    A.d = A.d.filter((r, i) => i === 0 || !String(r[hA.indexOf('name')]).startsWith('لاعب حجم')); row[iSz] = ''; ctx.bust_(); ctx.reset_(); }
  console.log('team size OK', b0.total, '→', b1.total);
}
// v1.10.0 «من سيوفر المليون»: answers only on the server, one counted run, resume, lifelines, safe havens
{
  const MB = main.getSheetByName('MilBank'); assert(MB, 'MilBank tab created');
  for (let l = 1; l <= 15; l++) for (let k = 0; k < 2; k++) MB.d.push(['q' + l + k, l, 'مناخ', 'سؤال ' + l + '-' + k, 'صح' + l, 'غلط1', 'غلط2', 'غلط3', 'شرح', 'test', 'TRUE']);
  const r2 = call({ action: 'register', name: 'لاعب المليون', mobile: '01011112222', team: 2 }); const T2 = r2.token, M2 = '01011112222';
  let s = call({ action: 'milStart', mobile: M2, token: T2 });
  assert(s.ok && s.lv === 0 && s.q.opts.length === 4 && !('a1' in s.q), JSON.stringify(s));
  assert(!JSON.stringify(s).includes('"perm"'), 'no answer order leaks');
  const ci = q => q.opts.findIndex(o => /^صح/.test(o));
  // resume returns the same question
  let s2 = call({ action: 'milStart', mobile: M2, token: T2 }); assert(s2.resumed && s2.q.text === s.q.text);
  let f = call({ action: 'milLL', mobile: M2, token: T2, kind: 'fifty' }); assert.strictEqual(f.removed.length, 2); assert(!f.removed.includes(ci(s.q)));
  assert.strictEqual(call({ action: 'milLL', mobile: M2, token: T2, kind: 'fifty' }).error, 'll_used');
  // audience + friend always on the correct answer (Omar 20 Dec 2026)
  const au = call({ action: 'milLL', mobile: M2, token: T2, kind: 'aud' });
  assert.strictEqual(au.votes.reduce((a, b) => a + b, 0), 100); assert(au.votes.every((v, i) => i === ci(s.q) || v < au.votes[ci(s.q)]), JSON.stringify(au));
  assert.strictEqual(call({ action: 'milLL', mobile: M2, token: T2, kind: 'phone' }).idx, ci(s.q));
  { const C = ctx.MIL; for (let lv = 0; lv < 15; lv++) for (let k = 0; k < 200; k++) {
      const run = { lv, q: { perm: [2, 0, 3, 1], removed: k % 3 ? [] : [0, 2], extra: 0 } }, c = run.q.perm.indexOf(0);
      if (run.q.removed.includes(c)) run.q.removed = [];
      const v = C.lifeline(run, 'aud').votes; assert.strictEqual(v.reduce((a, b) => a + b, 0), 100);
      assert(v.every((x, i) => i === c || (x < v[c] && x >= 0)), lv + ' ' + JSON.stringify(v));
      assert(run.q.removed.every(i => v[i] === 0)); } }
  let q = s.q;
  for (let i = 0; i < 6; i++) { const a = call({ action: 'milAnswer', mobile: M2, token: T2, choice: ci(q), lv: i }); assert(a.correct, JSON.stringify(a));
    // a retry of the same answer (reply lost on a bad connection) gets the SAME reply — never judged against the next question (COP27 case, 20 Dec 2026)
    if (i === 2) { const again = call({ action: 'milAnswer', mobile: M2, token: T2, choice: ci(q), lv: i }); assert.deepStrictEqual(again, a); }
    q = a.q; }
  // too late on question 7 → falls back to the 1,000 safe haven (5 correct)
  clock += 200000;
  let w = call({ action: 'milAnswer', mobile: M2, token: T2, choice: ci(q) });
  assert(!w.correct && w.timeUp && w.end.count === 5 && w.end.prize === 1000 && w.end.points === 10, JSON.stringify(w.end));
  assert(w.end.first && w.end.improved && w.end.best === 10, JSON.stringify(w.end));
  assert.strictEqual(call({ action: 'me', mobile: M2, token: T2 }).me.milPts, 10);
  const ad2 = ad;
  const mb = call({ action: 'milBoard', staffToken: ad2.staffToken });
  assert(mb.top.length === 1 && mb.top[0].level === 6 && mb.stats.plays === 1 && mb.stats.hardest.length === 1 && mb.stats.hardest[0].level === 7, JSON.stringify(mb));
  assert.strictEqual(call({ action: 'milBoard' }).ok, false, 'staff only');
  // staff can replay; test runs never touch the scores
  let ts = call({ action: 'milStart', mobile: M2, token: T2, staffToken: ad.staffToken }); assert(ts.q && ts.lv === 0, JSON.stringify(ts));
  let tw = call({ action: 'milAnswer', mobile: M2, token: T2, staffToken: ad.staffToken, choice: ci(ts.q) });
  let te = call({ action: 'milWalk', mobile: M2, token: T2, staffToken: ad.staffToken }); assert(te.end.test && te.end.points === 2, JSON.stringify(te));
  assert.strictEqual(call({ action: 'me', mobile: M2, token: T2 }).me.milPts, 10, 'real score untouched');
  assert.strictEqual(call({ action: 'milBoard', staffToken: ad.staffToken }).stats.tests, 1);
  // Omar 21 Dec 2026: everyone can play again; a worse run keeps the best, a better run replaces it
  { let r1 = call({ action: 'milStart', mobile: M2, token: T2 }); assert(r1.q && r1.lv === 0 && !r1.error, JSON.stringify(r1));
    let lw = call({ action: 'milAnswer', mobile: M2, token: T2, choice: (ci(r1.q) + 1) % 4, lv: 0 });
    assert(!lw.correct && lw.end.points === 0 && lw.end.improved === false && lw.end.best === 10, JSON.stringify(lw.end));
    assert.strictEqual(call({ action: 'me', mobile: M2, token: T2 }).me.milPts, 10, 'worse run never lowers the best');
    let r2 = call({ action: 'milStart', mobile: M2, token: T2 }), qq = r2.q;
    for (let i = 0; i < 14; i++) { const a = call({ action: 'milAnswer', mobile: M2, token: T2, choice: ci(qq), lv: i }); assert(a.correct, JSON.stringify(a)); qq = a.q; }
    let wn = call({ action: 'milAnswer', mobile: M2, token: T2, choice: ci(qq), lv: 14 });
    // 3rd try: the million is worth 30 − 2 (one point per extra attempt, Omar 21 Dec 2026)
    assert(wn.end.reason === 'won' && wn.end.improved && wn.end.raw === 30 && wn.end.attempt === 3 && wn.end.penalty === 2 && wn.end.points === 28, JSON.stringify(wn.end));
    assert.strictEqual(call({ action: 'me', mobile: M2, token: T2 }).me.milPts, 28, 'better run replaces the best');
    assert.strictEqual(call({ action: 'milBoard', staffToken: ad.staffToken }).top.filter(t => t.tail === M2.slice(-3)).length, 1, 'one row per person'); }
  // Omar 21 Dec 2026 (Hader Hasan, LED): time spent on the «correct» screen before the next question must not count
  { const rr = call({ action: 'register', name: 'قارئ الشرح', mobile: '01011114444', team: 1 }), mm = '01011114444', tk = rr.token;
    let q0 = call({ action: 'milStart', mobile: mm, token: tk }); call({ action: 'milShow', mobile: mm, token: tk, lv: 0 });
    let a0 = call({ action: 'milAnswer', mobile: mm, token: tk, choice: ci(q0.q), lv: 0 }); assert(a0.correct, JSON.stringify(a0));
    clock += 120000;   // two minutes reading the explanation
    assert(call({ action: 'milShow', mobile: mm, token: tk, lv: 1 }).shown);
    clock += 25000;    // answers inside the 30 seconds after seeing it
    let a1 = call({ action: 'milAnswer', mobile: mm, token: tk, choice: ci(a0.q), lv: 1 }); assert(a1.correct && !a1.timeUp, JSON.stringify(a1));
    call({ action: 'milWalk', mobile: mm, token: tk }); }
  // walk away keeps the current level
  const r3 = call({ action: 'register', name: 'منسحب', mobile: '01011113333', team: 1 });
  let t3 = call({ action: 'milStart', mobile: '01011113333', token: r3.token });
  call({ action: 'milAnswer', mobile: '01011113333', token: r3.token, choice: ci(t3.q) });
  let wk = call({ action: 'milWalk', mobile: '01011113333', token: r3.token }); assert(wk.end.count === 1 && wk.end.prize === 100 && wk.end.points === 2, JSON.stringify(wk));
  console.log('millionaire OK');
}
// ---- v1.13.0: team forms + Mickey's marks ----
{
  const staffRows = main.getSheetByName('Staff').d;
  const pinOf = (role, scope) => String(staffRows.find(r => r[1] === role && (!scope || r[2] === scope))[3]);
  const adm = call({ action: 'staffLogin', pin: pinOf('admin') }).staffToken;
  const hs = call({ action: 'staffLogin', pin: pinOf('station', 'haram') }).staffToken;
  const ks = call({ action: 'staffLogin', pin: pinOf('station', 'kenz') }).staffToken;
  assert.strictEqual(call({ action: 'formGet', mobile: '01225181610', token: tok, station: 'haram' }).form, null);
  assert.strictEqual(call({ action: 'formSave', mobile: '01225181610', token: tok, station: 'kenz', data: '{}' }).error, 'bad_station');
  assert.strictEqual(call({ action: 'formSave', mobile: '01225181610', token: 'bad', station: 'haram', data: '{}' }).error, 'not_registered');
  let fs1 = call({ action: 'formSave', mobile: '01225181610', token: tok, station: 'haram', data: JSON.stringify({ p_req: 'عمر' }) });
  assert(fs1.ok && fs1.form.team_no === 1 && fs1.form.saves === 1 && fs1.form.by === 'عمر برغش', JSON.stringify(fs1));
  clock += 60000;
  let fs2 = call({ action: 'formSave', mobile: '01225181610', token: tok, station: 'haram', data: JSON.stringify({ p_req: 'عمر', p_bank: 'فريد' }) });
  assert(fs2.form.saves === 2 && fs2.form.first_at === fs1.form.first_at && fs2.form.updated_at !== fs1.form.updated_at, 'first_at kept');
  assert.strictEqual(main.getSheetByName('Forms').d.filter(r => r[0]).length, 2, 'one row per team + header');
  assert.strictEqual(JSON.parse(call({ action: 'formGet', mobile: '01225181610', token: tok, station: 'haram' }).form.data).p_bank, 'فريد');
  assert.strictEqual(call({ action: 'formSave', mobile: '01225181610', token: tok, station: 'haram', data: 'not json' }).error, 'bad_data');
  // station scorer of the station can view, another station's scorer can't, scorers can't write
  assert.strictEqual(call({ action: 'formView', staffToken: hs, station: 'haram', team: 1 }).form.saves, 2);
  assert.strictEqual(call({ action: 'formView', staffToken: ks, station: 'haram', team: 1 }).error, 'forbidden');
  assert.strictEqual(call({ action: 'formSave', staffToken: hs, station: 'haram', team: 1, data: '{}' }).error, 'forbidden');
  assert.strictEqual(call({ action: 'formView', mobile: '01225181610', token: tok, station: 'haram' }).error, 'forbidden');
  assert(call({ action: 'formSave', staffToken: adm, station: 'ww3', team: 2, data: '{"i1_what":"x"}' }).ok, 'admin writes for any team');
  // forms_open = FALSE closes saving for associates
  main.getSheetByName('Settings').appendRow(['forms_open', 'FALSE', '']);
  assert.strictEqual(call({ action: 'formSave', mobile: '01225181610', token: tok, station: 'haram', data: '{}' }).error, 'form_closed');
  main.getSheetByName('Settings').d.find(r => r[0] === 'forms_open')[1] = 'TRUE';
  // the haram scorer ticks P01–P03; P04 (Mickey's) sent by a scorer is ignored
  let sc = call({ action: 'score', staffToken: hs, team: 1, points: 0, marks: { P01: 4, P02: 5, P03: 1, P04: 10 } });
  assert(sc.ok, JSON.stringify(sc)); assert.strictEqual(sc.points, 84, '105 / 125');
  // Mickey's row in AIMarks → cron merges it: + P04 5/10 = 10 points → 115 / 125 = 92
  const aim = main.getSheetByName('AIMarks'); aim.d = [['station', 'team_no', 'marks', 'note', 'by', 'status', 'done_at'], ['haram', 1, '{"P04":5,"P01":0}', 'تصريح كويس بس ناقصه الأوزان', 'ميكي', '', ''], ['ww3', 2, '{"W1-1":1,"W1-2":1}', '', 'ميكي', '', ''], ['haram', 9, '{"P04":5}', '', 'ميكي', '', '']];
  ctx.reset_(); ctx.cron_();
  assert.strictEqual(aim.d[1][5], 'done · 92', aim.d[1][5]); assert.strictEqual(aim.d[2][5], 'done · 10', aim.d[2][5]); assert.strictEqual(aim.d[3][5], 'error: bad_team');
  const led = main.getSheetByName('Ledger').d.find(r => r[0] === 'station:haram:1');
  assert.strictEqual(led[7], 92); assert(String(led[10]).indexOf('ناقصه الأوزان') > 0, 'note kept');
  ctx.reset_(); ctx.cron_(); assert.strictEqual(aim.d[1][5], 'done · 92', 'done rows are not imported twice');
  // a later save by the scorer keeps Mickey's P04 (and P01 from Mickey was ignored: not his criterion)
  sc = call({ action: 'score', staffToken: hs, team: 1, points: 0, marks: { P02: 4, P04: 0 } });
  assert.strictEqual(sc.points, 88, '60 + 20 + 20 + 10 = 110 / 125');
  assert.strictEqual(call({ action: 'aiImport', staffToken: hs }).error, 'forbidden');
  assert.strictEqual(call({ action: 'aiImport', staffToken: adm }).imported, 0);
  console.log('forms + AI marks OK');
}
// ---- v1.14.0: «الناظر» question bank + buzzer channel ----
{
  const pinOf = (role, scope) => String(main.getSheetByName('Staff').d.find(r => r[1] === role && (!scope || r[2] === scope))[3]);
  const nz = call({ action: 'staffLogin', pin: pinOf('station', 'nazer') }).staffToken, kz = call({ action: 'staffLogin', pin: pinOf('station', 'kenz') }).staffToken;
  main.getSheetByName('NazerBank').appendRow([2, 1, 'حصة', 'س2؟', 'x', 'y', 'z', 'ب', 'n', 'src', 10, 'TRUE']);
  main.getSheetByName('NazerBank').appendRow([1, 1, 'حصة', 'س1؟', 'x', 'y', 'z', 'أ', '', '', '', '']);
  main.getSheetByName('NazerBank').appendRow([3, 1, 'حصة', 'مقفول', 'x', 'y', 'z', 'أ', '', '', 10, 'FALSE']);
  const h = call({ action: 'nzHost', staffToken: nz });
  assert.deepStrictEqual(h.bank.map(q => [q.id, q.c, q.pts]), [[1, 'أ', 10], [2, 'ب', 10]]);
  assert.strictEqual(call({ action: 'nzHost', staffToken: kz }).error, 'forbidden');
  assert.strictEqual(call({ action: 'nzHost', mobile: '01225181610', token: tok }).error, 'staff_login_expired');
  assert.strictEqual(call({ action: 'nzRoom' }).error, 'not_registered');
  const r = call({ action: 'nzRoom', mobile: '01225181610', token: tok });
  assert(r.ok && r.room === h.room && r.key === h.key && !r.bank, 'players get the channel, not the questions');
  console.log('nazer OK');
}
console.log('backend OK · board:', JSON.stringify(b.teams.map(t => [t.no, t.total, t.parts])));
