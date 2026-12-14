// Balance check: a bot plays the rules in game.js with the game open the whole time and reports how long each venture takes.
// Run: node sim.js. In the first sections it never leaves the game and declines wagers unless a row says otherwise;
// the last section plays as a person would: sessions through the day, the game closed in between, landmarks built, places chosen, wagers taken.
var G = require('./game.js');
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
var TAPS = 3, CAP = 72 * 3600, CAP_DAYS = 30 * 86400; // shifts a second while the bot is working; a venture not cleared in three days is given up

// o: { ventures, tapMins (of play, at the start of each venture), day ([[minutes played, minutes away], ...], repeated), marks (true: build the cheapest landmark whenever it can be afforded), place (id to take when it is on offer, else the first on offer; 'home' stays home), force (id: every later venture is run there, on offer or not),
//       check (function (state, now, what advance returned, 'sold' after a sale): called every step, for soak.js),
//       wager (shifts a second while a wager runs: 5 is holding Work, 0 declines them all), shark: 'repay' | 'buyout', family, mortgage, lend: 'all' | 'safe' | 'fair' | 'wild', stay (minutes in the black before selling), terms: [id for venture 2, 3, ...], seed }
function play(o) {
  var now = 0, s = G.newState(0), rnd = rng(o.seed || 1), out = [], began = 0, played = 0, clearAt = -1, clearPlayed = 0, slot = 0, left = o.day ? o.day[0][0] * 60 : Infinity, seized = 0, lentOut = 0, lentBad = 0;
  var T0 = G.TERMS[0];
  function withOne(b) { s.owned[b.id] = G.owned(s, b.id) + 1; var v = G.income(s); s.owned[b.id]--; return v; }
  function spend(working) {
    for (;;) {
      var inc = G.income(s), rate = inc + (working ? TAPS * G.tapValue(s) : 0), best = null, t = G.venture(s);
      var consider = function (cost, gain, act) {
        if (gain <= 0 || cost <= 0) return;
        var time = Math.max(0, cost - s.cash) / Math.max(rate, 1e-9) + cost / gain;
        if (!best || time < best.time) best = { time: time, cost: cost, act: act };
      };
      G.BUSINESSES.forEach(function (b) {
        consider(G.price(s, b, 1), withOne(b) - inc, function () { G.buy(s, b.id, 1); });
        if (G.owned(s, b.id) >= G.managerAt(s) && !s.mgr[b.id]) consider(G.managerCost(s, b), G.businessIncome(s, b), function () { G.hire(s, b.id, 'f'); });
      });
      if (working) consider(G.tapCost(s), TAPS * (G.tapValue(s) - 0.02 * inc), function () { G.train(s); });
      var due = G.payment(s), r = 0.01 * t.interest / 3600;
      if (due) {
        var last = due >= s.debt;
        consider(due, last ? inc : s.paid < G.PAYMENTS ? inc * t.repay / (1 + t.repay * s.paid) + (s.paid ? due * r : -(s.debt - due) * r) : due * r, function () { G.pay(s); });
      }
      if (!best || best.cost > s.cash) return;
      var before = s.cash; best.act();
      if (s.cash === before) return; // refused: do not spin
    }
  }
  while (out.length < o.ventures && !(o.until && (now > o.until * 1000 || out.done))) {
    if (left-- <= 0) { now += o.day[slot][1] * 60000; slot = (slot + 1) % o.day.length; left = o.day[slot][0] * 60 - 1; } // the game was closed: one long step
    now += 1000; played++;
    var res = G.advance(s, now, rnd), working = played / 60 < o.tapMins;
    res.events.forEach(function (e) { if (e.type === 'seized') seized++; if (e.type === 'default') lentBad++; });
    if (s.offer) { if (o.wager) G.accept(s, now); else G.decline(s, now); }
    var w = s.wager, saving = false;
    for (var i = w ? o.wager : working ? TAPS : 0; i > 0; i--) G.tap(s);
    if (w && w.kind === 'own') { // everything goes into the business he named
      var wb = G.find(w.id), n = Math.min(G.afford(s, wb), w.target - G.owned(s, w.id));
      if (n > 0) G.buy(s, w.id, n);
      saving = true;
    }
    var ending = s.paid >= G.PAYMENTS - 1; // near the end it stops borrowing and pays everyone off
    if (!G.clear(s) && s.debt <= 0) { saving = true; G.payShark(s); G.payFamily(s); }
    if (s.shark > 0 && now > s.sharkDue - 180000) { saving = true; G.payShark(s); }
    if (s.family > 0 && now > s.familyDue - 300000) { saving = true; G.payFamily(s); }
    if (!G.clear(s) && !ending) {
      if (o.shark && G.borrow(s, now) && o.shark === 'buyout') G.refinance(s);
      if (o.family) G.askFamily(s, now);
      if (o.mortgage && !Object.keys(s.mort).length) {
        var top = G.BUSINESSES.slice().sort(function (a, b) { return G.businessIncome(s, b) - G.businessIncome(s, a); })[0];
        G.mortgage(s, top.id, now);
      }
    }
    Object.keys(s.mort).forEach(function (id) { if (now > s.mort[id].due - 300000) { saving = true; G.redeem(s, id); } });
    if (G.clear(s)) {
      for (var k = s.lent.length - 1; k >= 0; k--) if (s.lent[k].bad) G.collect(s, k, rnd);
      if (s.ask) {
        if (!o.lend || (o.lend !== 'all' && o.lend !== s.ask.kind)) G.pass(s, now);
        else if (s.ask.amount <= s.cash) { G.lend(s, now); lentOut++; } else saving = true;
      }
    }
    if (!saving) spend(working);
    if (o.check) o.check(s, now, res);
    if (G.clear(s) && clearAt < 0) { clearAt = now; clearPlayed = played; }
    var done = G.clear(s) && now - clearAt >= (o.stay || 0) * 60000 && G.repGain(s) >= 1, gaveUp = now - began > (o.day ? CAP_DAYS : CAP) * 1000;
    if (done || gaveUp) {
      out.push({ clear: clearAt < 0 ? null : (clearAt - began) / 1000, total: (now - began) / 1000, played: clearAt < 0 ? null : clearPlayed, rep: gaveUp && !done ? 0 : G.repGain(s), earned: s.runEarned, income: G.income(s),
        place: s.place, interest: s.stats.interest, won: s.stats.won, lost: s.stats.lost, seized: seized, loans: s.stats.loans, lentOut: lentOut, lentBad: lentBad, terms: s.terms });
      if (!done) break;
      var tl = o.terms || [];
      var on = G.placesOffered(s);
      G.sell(s, now, tl[Math.min(out.length, tl.length) - 1] || T0.id, o.place === 'home' ? '' : on.indexOf(o.place) >= 0 ? o.place : o.place === 'last' ? on[2] : on[0]);
      if (o.force) { s.place = o.force; s.debt = 0; for (var k2 = 0; k2 < G.PAYMENTS; k2++) s.debt += G.instalment(s, k2); s.cash = G.seedCash(s); }
      if (o.marks) G.LANDMARKS.forEach(function (m) { G.buyMark(s, m.id); }); // cheapest first: they are listed by price
      if (!out.done && Object.keys(s.marks).length === G.LANDMARKS.length) out.done = now / 1000;
      if (o.check) o.check(s, now, null, 'sold');
      began = now; played = 0; clearAt = -1; seized = 0; lentOut = 0; lentBad = 0; s.stats.interest = 0; s.stats.loans = 0; s.stats.won = 0; s.stats.lost = 0;
    }
  }
  out.rep = s.repAll; out.marks = Object.keys(s.marks).length;
  return out;
}

function hm(secs) { if (secs === null) return 'never'; var m = Math.round(secs / 60); return m >= 1440 ? Math.floor(m / 1440) + 'd' + ('0' + Math.floor(m % 1440 / 60)).slice(-2) + 'h' : m < 60 ? m + 'm' : Math.floor(m / 60) + 'h' + ('0' + m % 60).slice(-2); }
function pad(x, n) { x = String(x); return x + Array(Math.max(1, n - x.length + 1)).join(' '); }
function row(name, r) {
  console.log(pad(name, 26) + r.map(function (v) { return pad(hm(v.clear) + ' +' + v.rep + (v.seized ? ' (' + v.seized + ' seized)' : '') + (v.won + v.lost ? ' ' + v.won + '-' + v.lost : ''), 16); }).join('') + ' rep ' + r.rep);
}
module.exports = play;
if (require.main !== module) return;
var base = { ventures: 4, tapMins: 10 };
function run(name, extra) { var o = {}; Object.keys(base).forEach(function (k) { o[k] = base[k]; }); Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); var r = play(o); row(name, r); return r; }

console.log('Time to clear each venture and the reputation it paid (bot works shifts for the first 10 minutes of each, sells the moment it is clear)\n');
console.log(pad('', 26) + ['venture 1', 'venture 2', 'venture 3', 'venture 4'].map(function (x) { return pad(x, 16); }).join(''));
run('no borrowing');
run('never works a shift*', { tapMins: 0.5 });
run('works all the time', { tapMins: 1e9 });
run('shark, repaid in time', { shark: 'repay' });
run('shark, bank buys out', { shark: 'buyout' });
run('family', { family: true });
run('mortgage the best', { mortgage: true });
run('all four', { shark: 'buyout', family: true, mortgage: true });
console.log('  * 30 seconds of shifts, to afford the first paper round\n');

console.log('Terms for ventures 2 to 4 (no borrowing)');
G.TERMS.forEach(function (t) { run(t.id, { terms: [t.id, t.id, t.id] }); });

console.log('\nWagers: won-lost after the reputation (no borrowing; holding Work is 5 shifts a second, the wagers are set for 3)');
[['standard', 'declined', 0], ['standard', 'held', 5], ['standard', 'at 4 a second', 4], ['standard', 'at 3 a second', 3], ['hounded', 'declined', 0], ['hounded', 'held', 5], ['hounded', 'at 3 a second', 3]].forEach(function (x) {
  run(x[0] + ', ' + x[1], { wager: x[2], terms: [x[0], x[0], x[0]] });
});
run('all credit, held', { wager: 5, shark: 'buyout', family: true, mortgage: true });

console.log('\nStaying in the black before selling (no borrowing, no lending)');
[0, 30, 120, 480].forEach(function (m) { var r = run('stay ' + m + ' min', { stay: m }); console.log(pad('', 26) + 'four ventures took ' + hm(r.reduce(function (a, v) { return a + v.total; }, 0))); });

console.log('\nLending for an hour in the black, venture 1 (average of 8 runs)');
[null, 'all', 'safe', 'fair', 'wild'].forEach(function (kind) {
  var e = 0, n = 0, bad = 0, rep = 0;
  for (var seed = 1; seed <= 8; seed++) { var v = play({ ventures: 1, tapMins: 10, stay: 60, lend: kind, seed: seed })[0]; e += v.earned / 8; n += v.lentOut / 8; bad += v.lentBad / 8; rep += v.rep / 8; }
  console.log(pad(kind || 'no lending', 26) + pad('earned ' + G.money(e), 18) + pad('rep +' + rep.toFixed(1), 12) + (kind ? n.toFixed(1) + ' loans, ' + bad.toFixed(1) + ' not repaid' : ''));
});

console.log('\nPlaces for ventures 2 to 4, whether on offer or not (no borrowing / every creditor)');
G.PLACES.forEach(function (p) { run(p.id, { force: p.id }); run('  with credit', { force: p.id, shark: 'buyout', family: true, mortgage: true }); });

console.log('\nA player\u2019s days: time on the clock to clear each venture / of which played, and the reputation it paid');
console.log('(takes every wager holding Work, borrows from everyone, lends to everyone, takes the first place on offer, builds each landmark when it can, sells at the first session after clearing unless it says otherwise)');
var DAYS = {
  'casual, 3 x 10 min a day': [[10, 300], [10, 300], [10, 810]],
  'regular, 20 + 20 + 30 min': [[20, 240], [20, 240], [30, 890]],
  'keen, 3 x 45 + 60 min': [[45, 120], [45, 120], [45, 180], [60, 825]],
};
var person = { tapMins: 5, wager: 5, shark: 'buyout', family: true, mortgage: true, lend: 'all', marks: true };
// Plays until every landmark is built or `days` have passed; prints the first six ventures and how far it got.
function days(name, extra, limit) {
  var o = { ventures: 400 }; [person, extra].forEach(function (x) { Object.keys(x).forEach(function (k) { o[k] = x[k]; }); });
  o.until = (limit || 90) * 86400;
  var r = play(o), total = r.reduce(function (a, v) { return a + v.total; }, 0), played = r.reduce(function (a, v) { return a + (v.played || 0); }, 0);
  console.log(pad(name, 30) + r.slice(0, 5).map(function (v) { return pad(hm(v.clear) + '/' + hm(v.played) + ' +' + v.rep, 19); }).join(''));
  console.log(pad('', 30) + r.length + ' ventures in ' + hm(total) + ' (' + hm(played) + ' played), reputation ' + r.rep + ', landmarks ' + r.marks + ' of ' + G.LANDMARKS.length +
    (r.done ? ', all built on day ' + Math.ceil(r.done / 86400) : '') + ', wagers ' + r.reduce(function (a, v) { return a + v.won; }, 0) + '-' + r.reduce(function (a, v) { return a + v.lost; }, 0) +
    ', seized ' + r.reduce(function (a, v) { return a + v.seized; }, 0) + ', last venture cleared in ' + hm(r[r.length - 1].played) + ' of play');
}
Object.keys(DAYS).forEach(function (name) {
  console.log('\n' + name);
  days('  sells at once', { day: DAYS[name] });
  days('  stays a day in the black', { day: DAYS[name], stay: 1440 });
  days('  stays six hours in the black', { day: DAYS[name], stay: 360 });
});
