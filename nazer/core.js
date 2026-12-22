// «الناظر» buzzer rules — pure functions, tested by tests/nazer.test.js.
var NZ = (function () {
  var SES = 5, QS = 12, SEATS = 3;
  // The moderator's phone is the referee. A press carries the time it happened on the moderator's clock (the player's
  // phone measures the offset). Presses can't be earlier than «open», later than arrival, or claim more than 1.5 s of delay.
  function pressTime(t, openAt, arrived) {
    if (typeof t !== 'number' || !isFinite(t)) t = arrived;
    return Math.max(openAt, arrived - 1500, Math.min(t, arrived));
  }
  function order(list) { return list.slice().sort(function (x, y) { return x.t - y.t || x.n - y.n; }); }
  function other(s) { return s === 'a' ? 'b' : 'a'; }
  function steal(p) { return Math.round((+p || 10) / 2); }
  // res: { "ses:q": { s: 'a' | 'b' | '', p: points } } — the score is always recomputed, so a corrected answer never counts twice
  function scores(res, adj, ses) {
    var o = { a: 0, b: 0 };
    Object.keys(res || {}).forEach(function (k) { var r = res[k]; if (r.s && (ses == null || +k.split(':')[0] === ses)) o[r.s] += r.p; });
    if (ses == null && adj) { o.a += adj.a || 0; o.b += adj.b || 0; }
    return o;
  }
  function sit(seats, p) {
    var me = seats.filter(function (x) { return x.id === p.id; })[0];
    if (me && me.side === p.side) { me.name = p.name; return 'ok'; }
    if (seats.filter(function (x) { return x.side === p.side; }).length >= SEATS) return 'full';
    if (me) { me.side = p.side; me.name = p.name; } else seats.push({ id: p.id, name: p.name, side: p.side });
    return 'ok';
  }
  // the pair playing now (or next) from the team agenda
  function pairAt(agenda, now) {
    var L = [];
    Object.keys(agenda.teams).forEach(function (t) {
      agenda.teams[t].items.forEach(function (i) {
        if (i[0] !== 'nazer' || +t > +i[4]) return;
        L.push({ a: +t, b: +i[4], from: Date.parse(agenda.day + 'T' + i[1] + ':00+02:00'), to: Date.parse(agenda.day + 'T' + i[2] + ':00+02:00'), at: i[1] });
      });
    });
    L.sort(function (x, y) { return x.from - y.from; });
    return { list: L, now: L.filter(function (x) { return now < x.to; })[0] || L[L.length - 1] };
  }
  return { SES: SES, QS: QS, SEATS: SEATS, pressTime: pressTime, order: order, other: other, steal: steal, scores: scores, sit: sit, pairAt: pairAt };
})();
if (typeof module !== 'undefined') module.exports = NZ;
