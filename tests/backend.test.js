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
  Utilities: { getUuid: () => 'u' + (++uuid), formatDate: d => d.toISOString(), DigestAlgorithm: { SHA_256: 1 },
    computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(s).digest()).map(b => b > 127 ? b - 256 : b) },
  ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
  Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } },
  console
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../backend/Code.gs', 'utf8').replace("'1jGYqCA3Crbsa26fgwR-ULvCRdUQSNHHCrEadxuwKzJE'", "'MAIN'") + ';this.API_=API;this.doPost_=doPost;this.setup_=setup;this.reset_=function(){_cache={};};', ctx);
const call = p => { ctx.reset_(); const r = JSON.parse(ctx.doPost_({ postData: { contents: JSON.stringify(p) } }).text); return r; };

ctx.setup_();
assert(main.getSheetByName('Ledger') && !main.getSheetByName('Sheet1'), 'tabs created');
let c = call({ action: 'config' });
assert.strictEqual(c.teams.length, 2); assert.strictEqual(c.stations.length, 7);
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
s = call({ action: 'gameStart', mobile: '01225181610', token: tok }); clock += 150000;
let f = call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: sol });
assert(f.ok && f.points === 28 && f.best, JSON.stringify(f)); assert.strictEqual(f.me.points, 35);
s = call({ action: 'gameStart', mobile: '01225181610', token: tok }); clock += 300000;
f = call({ action: 'gameFinish', mobile: '01225181610', token: tok, runId: s.runId, moves: sol });
assert(f.ok && f.points === 25 && !f.best && f.me.points === 35, 'worse run does not replace best');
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
// team1: stations 85/700*100=12.14*40 + assoc 100*20 → (485.7+2000)/100=24.9 ; team2: st 60/700=8.57*40=342.9 + gt 90*30=2700 + poster 70*10=700 → 37.4
assert.strictEqual(t1.total, 24.9, JSON.stringify(t1)); assert.strictEqual(t2.total, 37.4, JSON.stringify(t2));
assert.strictEqual(b.teams[0].no, 2);
assert(call({ action: 'recompute', staffToken: ad.staffToken }).ok);
assert(main.getSheetByName('Scoreboard').d.length > 4);
console.log('backend OK · board:', JSON.stringify(b.teams.map(t => [t.no, t.total, t.parts])));
