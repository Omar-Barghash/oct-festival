// «ازاي تخنق زينب؟» rules — kept identical to ZB in backend/Code.gs (tests/rules.test.js checks both).
// A run = all 30 items once. The client sends the deposit log [[itemId, bin, tMs], ...];
// the server replays it: every item must end in its own bin, wrong bins count as mistakes.
var ZBRULES = (function () {
  // bins: 0 organic · 1 plastic · 2 paper · 3 metal · 4 hazardous
  var BINS = [
    { n: 'مخلفات عضوية', s: 'عضوي', c: '#3c9a3f' },
    { n: 'مخلفات بلاستيكية', s: 'بلاستيك', c: '#2f6fc4' },
    { n: 'مخلفات ورقية', s: 'ورق', c: '#e0a92a' },
    { n: 'مخلفات معدنية', s: 'معدن', c: '#7b7f86' },
    { n: 'مخلفات خطرة', s: 'خطر', c: '#c0392b' }
  ];
  // [id, Arabic name, bin]
  var ITEMS = [
    ['banana', 'قشرة موز', 0], ['orange', 'قشر برتقال', 0], ['apple', 'بقايا تفاحة', 0],
    ['egg', 'قشر بيض', 0], ['bread', 'بقايا عيش', 0], ['carrot', 'بقايا خضار', 0],
    ['bottle', 'زجاجة مياه بلاستيك', 1], ['bag', 'كيس بلاستيك', 1], ['cup', 'كوباية بلاستيك', 1],
    ['yogurt', 'علبة زبادي', 1], ['shampoo', 'زجاجة شامبو', 1], ['spoon', 'معلقة بلاستيك', 1],
    ['newspaper', 'جريدة', 2], ['box', 'كرتونة', 2], ['paper', 'ورقة متكرمشة', 2],
    ['notebook', 'كشكول قديم', 2], ['envelope', 'ظرف ورقي', 2], ['paperbag', 'كيس ورقي', 2],
    ['tuna', 'علبة تونة', 3], ['soda', 'علبة كانز', 3], ['foil', 'ورق ألومنيوم', 3],
    ['foodcan', 'علبة فول معدن', 3], ['cap', 'غطا معدن', 3], ['fork', 'شوكة معدن', 3],
    ['syringe', 'سرنجة مستعملة', 4], ['battery', 'بطارية', 4], ['pills', 'دوا منتهي الصلاحية', 4],
    ['bulb', 'لمبة فلورسنت', 4], ['spray', 'عبوة مبيد', 4], ['glass', 'كوباية زجاج مكسورة', 4]
  ];
  var IDX = {}; ITEMS.forEach(function (it, i) { IDX[it[0]] = i; });
  var MIN_GAP = 250;   // ms between two deposits: you have to walk to a bin

  function replay(log, ms) {
    if (!Array.isArray(log) || log.length < ITEMS.length || log.length > 200) return { ok: false, error: 'bad_log' };
    var done = {}, mistakes = 0, last = -1;
    for (var i = 0; i < log.length; i++) {
      var e = log[i];
      if (!Array.isArray(e) || e.length !== 3 || !(e[0] in IDX)) return { ok: false, error: 'bad_entry_' + (i + 1) };
      var bin = +e[1], t = +e[2];
      if (!(bin >= 0 && bin <= 4) || bin !== Math.floor(bin) || !(t >= 0)) return { ok: false, error: 'bad_entry_' + (i + 1) };
      if (last >= 0 && t - last < MIN_GAP) return { ok: false, error: 'too_quick_' + (i + 1) };
      if (ms != null && t > ms + 3000) return { ok: false, error: 'clock_' + (i + 1) };
      last = t;
      if (done[e[0]]) return { ok: false, error: 'twice_' + (i + 1) };
      if (ITEMS[IDX[e[0]]][2] === bin) done[e[0]] = 1; else mistakes++;
    }
    if (Object.keys(done).length !== ITEMS.length) return { ok: false, error: 'not_finished' };
    return { ok: true, mistakes: mistakes, sorted: ITEMS.length };
  }
  // s: { finish, clean, fastSec, fast, goodSec, good }
  function points(ms, mistakes, s) {
    var p = +s.finish;
    if (mistakes === 0) p += +s.clean;
    if (ms <= s.fastSec * 1000) p += +s.fast; else if (ms <= s.goodSec * 1000) p += +s.good;
    return p;
  }
  return { BINS: BINS, ITEMS: ITEMS, IDX: IDX, MIN_GAP: MIN_GAP, replay: replay, points: points };
})();
if (typeof module !== 'undefined') module.exports = ZBRULES;
