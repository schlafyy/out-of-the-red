// Run: node test.js
var assert = require('assert');
var fs = require('fs');
var G = require('./game.js');
var papers = G.BUSINESSES[0];
var near = function (a, b, msg) { assert(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), (msg || '') + ' ' + a + ' vs ' + b); };
var seq = function (list) { var i = 0; return function () { return list[i++ % list.length]; }; };

// buying one at a time costs the same as buying in bulk (within rounding up of each purchase)
var one = 0;
for (var i = 0; i < 10; i++) one += G.cost(papers, i, 1);
assert(Math.abs(one - G.cost(papers, 0, 10)) <= 10);

// "max" never spends more than you have, and one more would be too many
[0, 14, 15, 16, 999, 123456, 9.9e12].forEach(function (cash) {
  [0, 7, 120].forEach(function (have) {
    var n = G.maxBuy(papers, have, cash);
    assert(n === 0 || G.cost(papers, have, n) <= cash, 'max too high at ' + cash);
    assert(G.cost(papers, have, n + 1) > cash, 'max too low at ' + cash);
  });
});

// ---- buying and earning ----
var s = G.newState(1000);
s.offerAt = 1e15; // no wagers in this part
assert.strictEqual(s.debt, 1000000);
assert.strictEqual(G.tap(s), 1);
assert.strictEqual(G.buy(s, 'papers', 1), false, 'cannot buy without the cash');
s.cash = 15;
assert.strictEqual(G.buy(s, 'papers', 1), true);
assert.strictEqual(s.cash, 0);
assert.strictEqual(G.buy(s, 'nonsense', 1), false);
assert.strictEqual(G.buy(s, 'papers', -3), false);
near(G.income(s), 0.2);

// ---- time: earnings and interest; a week away counts 8 hours in full and the rest at a quarter; a clock set backwards counts nothing ----
var r = G.advance(s, 11000);
near(r.gain, 2);
assert.strictEqual(r.interest, 0, 'no interest before the first repayment');
assert.strictEqual(G.interest(s), 0);
r = G.advance(s, 11000 + 7 * 86400000);
near(r.gain, 0.2 * (G.AWAY_CAP + 0.25 * (7 * 86400 - G.AWAY_CAP)));
assert.strictEqual(r.gap, 7 * 86400);
assert.strictEqual(s.debt, 1000000);
// after the first repayment it grows 1% an hour
var g = G.newState(0); g.offerAt = 1e15; g.paid = 1; g.debt = 999000;
near(G.interest(g), 999000 * 0.01 / 3600);
near(G.advance(g, 10000).interest, 999000 * (Math.exp(0.01 * 10 / 3600) - 1));
// away: charged in full when the businesses earned more than it, never more than they earned
g.owned.papers = 10; g.debt = 999000;
r = G.advance(g, 10000 + 8 * 3600000);
near(r.gain, 4.4 * G.AWAY_CAP);
near(r.interest, 999000 * (Math.exp(0.08) - 1));
g.owned.papers = 1; g.debt = 999000;
r = G.advance(g, g.at + 8 * 3600000);
near(r.interest, r.gain, 'capped at what was earned');
assert.strictEqual(G.advance(s, 5000).gain, 0);
// the same hour charges the same whether it passes in one step or in 3600
var a1 = G.newState(0), a2 = G.newState(0);
a1.offerAt = a2.offerAt = 1e15; a1.paid = a2.paid = 1;
G.advance(a1, 50000);
for (i = 1; i <= 50; i++) G.advance(a2, i * 1000);
near(a1.debt, a2.debt, 'interest does not depend on frame rate');

// ---- repayments ----
s = G.newState(0); s.offerAt = 1e15;
s.owned.papers = 10;
near(G.income(s), 4, 'tenth copy doubles the business');
s.cash = 999;
assert.strictEqual(G.pay(s), false, 'cannot pay without the cash');
s.cash = 1000;
assert.strictEqual(G.pay(s), true);
assert.strictEqual(s.cash, 0);
assert.strictEqual(s.debt, 999000);
assert.strictEqual(G.payment(s), 2000);
near(G.income(s), 4.4, 'a repayment adds 10%');
// interest leaves something after the tenth instalment; it can be paid off bit by bit
s.debt += 5000;
s.cash = 999000;
while (s.paid < 10 && G.pay(s)) { /* the nine left */ }
assert.strictEqual(s.paid, 10);
near(s.debt, 5000);
assert.strictEqual(G.clear(s), false);
s.cash = 2000;
assert.strictEqual(G.pay(s), true);
near(s.debt, 3000);
assert.strictEqual(s.cash, 0);
assert.strictEqual(G.pay(s), false);
s.cash = 4000;
s.offer = { kind: 'tap', id: '', stake: 60 };
assert.strictEqual(G.pay(s), true);
assert.strictEqual(s.offer, null, 'an offer staked on the old debt is withdrawn');
assert.strictEqual(s.debt, 0);
assert.strictEqual(s.cash, 1000);
assert.strictEqual(G.clear(s), true);
near(G.income(s), 16, 'out of debt doubles everything');
assert.strictEqual(G.interest(s), 0);
assert.strictEqual(G.pay(s), false);

// ---- the loan shark ----
var k = G.newState(0); k.offerAt = 1e15;
assert.strictEqual(G.loanAmount(k), 500);
assert.strictEqual(G.borrow(k, 1000), true);
assert.strictEqual(k.cash, 500);
near(k.shark, 650, 'the shark keeps his own book'); assert.strictEqual(k.debt, 1000000); near(G.owes(k), 1000650);
assert.strictEqual(k.earned, 0, 'a loan is not earnings');
assert.strictEqual(G.borrow(k, 2000), false, 'one loan every ten minutes');
assert.strictEqual(G.sharkWait(k, 2000), 599);
assert.strictEqual(G.borrow(k, 601000), true);
assert.strictEqual(G.borrow(s, 1e12), false, 'no loans once out of debt');

// ---- training ----
var t = G.newState(0);
t.cash = 60;
assert.strictEqual(G.train(t), true);
assert.strictEqual(G.tapValue(t), 2);
assert.strictEqual(G.tapCost(t), 240);

// ---- the collector ----
var c = G.newState(0);
assert.strictEqual(G.settle(c, 0, seq([0.9])), null);
assert.deepStrictEqual(c.offer, { kind: 'tap', id: '', stake: 10000 });
assert.deepStrictEqual(G.terms(c, c.offer), { target: 180, secs: 60 });
assert.strictEqual(G.accept(c, 1000), true);
assert.strictEqual(c.offer, null);
for (i = 0; i < 179; i++) G.tap(c);
assert.strictEqual(G.settle(c, 30000), null, 'not there yet, time left');
G.tap(c);
assert.deepStrictEqual(G.settle(c, 31000), { won: true, stake: 10000, debt: true });
assert.strictEqual(c.debt, 990000);
assert.strictEqual(c.wager, null);
assert.strictEqual(G.settle(c, 60000, seq([0.9])), null);
assert.strictEqual(c.offer, null, 'a wait between wagers');
G.settle(c, 181000, seq([0.5]));
assert.strictEqual(c.offer.kind, 'cash');
G.accept(c, 181000);
assert.deepStrictEqual(G.settle(c, 181000 + 120000, seq([0.9])), { won: false, stake: c.stats.lost && 9900, debt: true });
assert.strictEqual(c.debt, 999900);
// an "earn" wager counts what you earn after taking it, whatever you spend meanwhile
c.offer = { kind: 'cash', id: '', stake: 100 }; c.wager = null;
assert.deepStrictEqual(G.terms(c, c.offer), { target: 360, secs: 120 });
G.accept(c, 5e6);
for (i = 0; i < 360; i++) { G.tap(c); c.cash = 0; }
assert.strictEqual(G.settle(c, 5e6 + 1000).won, true);
// a wager that runs out while the game is closed is called off, not lost
c.offer = { kind: 'tap', id: '', stake: 100 }; c.wager = null;
G.accept(c, 6e6);
var lostBefore = c.stats.lost, debtBefore = c.debt;
c.at = 6e6;
r = G.advance(c, 6e6 + 3600000);
assert.deepStrictEqual([r.voided, r.wager, c.wager, c.stats.lost, c.debt], [true, null, null, lostBefore, debtBefore]);
// "own" wagers name a business within reach and a target above what you have
c.cash = 100; c.offer = null; c.offerAt = 0;
G.settle(c, 1e7, seq([0.1, 0]));
assert.deepStrictEqual([c.offer.kind, c.offer.id], ['own', 'papers']);
var can = G.maxBuy(papers, G.owned(c, 'papers'), c.cash);
assert(can >= 1);
var budget = c.cash + (G.income(c) + G.tempo(c) * G.tapValue(c)) * 96;
assert.deepStrictEqual(G.terms(c, c.offer), { target: G.owned(c, 'papers') + G.maxBuy(papers, G.owned(c, 'papers'), budget), secs: 120 });
assert(G.terms(c, c.offer).target > G.owned(c, 'papers') + can, 'more than you can buy right now');
// late in the game a cheap business is not a free win: the target grows with what you earn
var late = G.newState(0); late.owned = { papers: 38, carwash: 11, cart: 15, laundry: 10, shop: 3 }; late.tap = 5; late.paid = 10; late.debt = 0; late.cash = 534400;
var lt = G.terms(late, { kind: 'own', id: 'carwash', stake: 1 });
assert(G.cost(G.find('carwash'), 11, lt.target - 11) > late.cash + G.income(late) * 60, 'cannot be met from cash and a minute of income');
late.offer = null; G.settle(late, 0, seq([0.9]));
assert.strictEqual(late.offer.stake, Math.ceil(G.income(late) * 60), 'a minute of income at stake');
// buying first and accepting after does not win: the target moves with you
G.buy(c, 'papers', can);
G.accept(c, 1e7);
assert.strictEqual(G.settle(c, 1e7 + 1000), null);
assert(c.wager.target > G.owned(c, 'papers'));
c.wager = null; c.offer = { kind: 'own', id: 'papers', stake: 1 };
assert.strictEqual(G.decline(c, 1e7), true);
assert.strictEqual(c.offer, null);
// out of debt the stake is cash, and a loss never takes more than you hold
var w = G.newState(0);
w.debt = 0; w.paid = 10; w.cash = 300;
G.settle(w, 0, seq([0.9]));
G.accept(w, 0);
assert.deepStrictEqual(G.settle(w, 61000, seq([0.9])), { won: false, stake: 300, debt: false });
assert.strictEqual(w.cash, 0);

// ---- the journal ----
var j = G.newState(0); j.offerAt = 1e15; j.at = 4000;
j.cash = 1000; G.pay(j);
assert.deepStrictEqual(j.log[0], { at: 4000, text: 'Repayment 1 of 10', fig: '\u2212$1,000', bad: false });
G.borrow(j, 5000);
assert.deepStrictEqual([j.log[0].fig, j.log[0].bad], ['+$650', true]);
j.cash = 1e4; G.buy(j, 'papers', 10);
assert.strictEqual(j.log[0].text, '10 paper rounds: they now earn double');
G.advance(j, j.at + 3600000);
assert.deepStrictEqual([j.log[1].text, j.log[0].text, j.log[0].bad], ['Away for 1 h: the businesses earned', 'Interest while away', true]);
for (i = 0; i < 40; i++) G.borrow(j, j.sharkAt + 1);
assert.strictEqual(j.log.length, 5, 'only the last 5 entries are kept');
j.cash = 1e12; while (G.pay(j)) { /* the bank */ }
assert.strictEqual(G.clear(j), false, 'the shark is still owed'); G.payShark(j);
assert.strictEqual(j.log[0].text, 'Debt cleared: everything you earn doubles');
assert.deepStrictEqual(G.load(G.save(j), 1e12).log, j.log);
assert.deepStrictEqual(G.load('{"log":[1,null,{"text":5},{"text":"ok","fig":7,"bad":"yes","at":-1}]}', 9).log, [{ at: 0, text: 'ok', fig: '', bad: false }]);

// ---- selling up ----
var v = G.newState(0);
v.runEarned = 4e6; v.earned = 4e6; v.cash = 5000; v.owned.papers = 30; v.tap = 2;
assert.strictEqual(G.repGain(v), 0, 'not while in debt');
assert.strictEqual(G.sell(v, 0), false);
v.debt = 0; v.paid = 10;
assert.strictEqual(G.repGain(v), 4, 'six points for each tenfold: 6 x log10(1 + 4 debts earned)');
v.runEarned = 34e9; assert.strictEqual(G.repGain(v), 27, 'a night in the black is worth more, not 369 points'); v.runEarned = 4e6;
assert.strictEqual(G.nextDebt(v), 5000000);
assert.strictEqual(G.sell(v, 0), true);
assert.deepStrictEqual([v.rep, v.run, v.debt, v.cash, v.paid, v.tap, v.owned, v.earned], [4, 1, 5000000, 0, 0, 0, {}, 4e6]);
assert.strictEqual(G.payment(v), 5000, 'instalments grow with the debt');
assert.strictEqual(G.instalment(v, 9), 1810000);
// out of debt a wager never stakes more than the cash you hold
var rich = G.newState(0); rich.debt = 0; rich.paid = 10; rich.owned.studio = 50; rich.cash = 12345;
G.settle(rich, 0, seq([0.9]));
assert.strictEqual(rich.offer.stake, 12345);
assert.strictEqual(G.loanAmount(v), 2500);
near(G.tapValue(v), 1.4, 'reputation pays 10% a point');

// ---- managers ----
var m = G.newState(0); m.offerAt = 1e15;
m.owned.papers = 10; m.cash = 1000;
assert.strictEqual(G.hire(m, 'carwash', 'f'), false, 'needs ten of the business');
assert.strictEqual(G.hire(m, 'papers', 'x'), false);
near(G.income(m), 4);
assert.strictEqual(G.hire(m, 'papers', 'f'), true);
assert.strictEqual(m.cash, 625);
near(G.income(m), 8, 'a foreman doubles the business');
assert.strictEqual(G.hire(m, 'papers', 'b'), false, 'one manager a business');
var m2 = G.newState(0); m2.owned.papers = 10; m2.cash = 1000; G.hire(m2, 'papers', 'b');
assert.strictEqual(G.price(m2, papers, 1), Math.ceil(0.75 * 15 * Math.pow(1.15, 10)), 'a buyer makes copies a quarter cheaper');
var can2 = G.afford(m2, papers);
assert(G.price(m2, papers, can2) <= m2.cash && G.price(m2, papers, can2 + 1) > m2.cash);
var cashBefore = m2.cash; G.buy(m2, 'papers', 1);
assert.strictEqual(cashBefore - m2.cash, Math.ceil(0.75 * 15 * Math.pow(1.15, 10)));

// ---- landmarks ----
var q = G.newState(0); q.offerAt = 1e15; q.rep = q.repAll = 12;
assert.strictEqual(G.buyMark(q, 'station'), true);
assert.deepStrictEqual([q.rep, q.repAll], [2, 12]);
near(G.tapValue(q), 2.2, 'spent reputation still pays its 10%');
assert.strictEqual(G.buyMark(q, 'station'), false, 'built once');
assert.strictEqual(G.buyMark(q, 'lighthouse'), false, 'costs 25');
assert.strictEqual(G.buyMark(q, 'nothing'), false);
q.rep = 200; q.repAll = 210;
G.buyMark(q, 'lighthouse'); assert.strictEqual(G.awayCap(q), 16 * 3600);
G.buyMark(q, 'creditunion'); G.borrow(q, 1000); near(q.shark, 500 * 1.1);
G.buyMark(q, 'racecourse'); q.offerAt = 0; G.settle(q, 2000, seq([0.9]));
assert.strictEqual(q.offer.stake, Math.ceil(0.01 * G.owes(q) * 2));
var lm = G.newState(0); lm.rep = 5000; lm.owned.papers = 5; lm.cash = 1000; lm.paid = 1;
assert.strictEqual(G.hire(lm, 'papers', 'f'), false, 'ten of a business for a manager');
G.buyMark(lm, 'university'); assert.strictEqual(G.hire(lm, 'papers', 'f'), true); assert.strictEqual(lm.cash, 1000 - 187.5);
var was = G.income(lm); G.buyMark(lm, 'harbour'); near(G.income(lm), was * 1.5); near(G.tapValue(lm), 1.1 + 0.02 * was * 1.5, 'shifts are not businesses');
G.buyMark(lm, 'market'); assert.strictEqual(G.price(lm, papers, 1), Math.ceil(0.9 * 15 * Math.pow(1.15, 5)));
G.buyMark(lm, 'townhall'); near(G.interest(lm), lm.debt * 0.005 / 3600);
G.buyMark(lm, 'exchange'); assert.strictEqual(G.slots(lm), 4);
lm.debt = 0; lm.paid = 10; lm.runEarned = 4e6; var plain = G.repGain(lm);
G.buyMark(lm, 'observatory'); assert.deepStrictEqual([plain, G.repGain(lm)], [4, 6]);
assert.strictEqual(lm.rep, 5000 - 1350);
var late = G.newState(0); late.run = 4; assert.strictEqual(G.nextDebt(late), 937.5e6, 'from the fifth venture on the debt grows by half'); late.run = 6; assert.strictEqual(G.instalment(late, 0), 1406250);
assert.deepStrictEqual(G.load(G.save(lm), 1).marks, lm.marks);

// ---- places ----
var pl = G.newState(0); pl.debt = 0; pl.paid = 10; pl.runEarned = 4e6;
var on = G.placesOffered(pl);
assert(on.length === 3 && on.indexOf('home') < 0 && on[0] !== on[1] && on[1] !== on[2] && on[0] !== on[2]);
assert.deepStrictEqual(G.placesOffered(pl), on, 'the same three however often you look');
G.sell(pl, 0, 'standard', G.PLACES.filter(function (p) { return p.id !== 'home' && on.indexOf(p.id) < 0; })[0].id);
assert.strictEqual(pl.place, 'home', 'a place that was not on offer');
pl.debt = 0; pl.paid = 10; pl.runEarned = 1e9; on = G.placesOffered(pl);
G.sell(pl, 0, 'standard', on[1]); assert.strictEqual(pl.place, on[1]);
assert.strictEqual(G.load(G.save(pl), 1).place, on[1]);
var gh = G.newState(0); gh.run = 1; gh.place = 'ghost'; gh.owned.papers = 1;
assert.deepStrictEqual([G.instalment(gh, 0), G.payment(gh), G.nextDebt(gh, 'ghost'), G.nextDebt(gh)], [2500, 2500, 12500000, 25000000]);
near(G.income(gh), 0.14);
gh.debt = 0; gh.paid = 10; gh.runEarned = 10e6; assert.strictEqual(G.repGain(gh), 4, 'counted against the halved debt');
gh.place = 'boom'; assert.strictEqual(G.price(gh, papers, 1), 18); near(G.income(gh), 0.4 * 4);
assert(G.price(gh, papers, G.afford(gh, papers, 5000)) <= 5000 && G.price(gh, papers, G.afford(gh, papers, 5000) + 1) > 5000);
gh.place = 'capital'; gh.owned.papers = 10; near(G.income(gh), 10 * 0.2 * 3 * 4); assert.strictEqual(G.price(gh, papers, 1), Math.ceil(1.5 * 15 * Math.pow(1.15, 10)));
gh.place = 'port'; gh.owned = { papers: 1, ships: 1 }; near(G.income(gh), (0.2 * 0.7 + 480000 * 4) * 4);
gh.place = 'mill'; assert.deepStrictEqual([G.price(gh, G.find('garage'), 1), G.price(gh, G.find('shop'), 1)], [1e6, 200000]);
assert.strictEqual(G.load('{"place":"the moon"}', 1).place, 'home');

// ---- terms ----
q.debt = 0; q.shark = 0; q.paid = 10; q.runEarned = 4e6; q.owned.papers = 20; q.mgr.papers = 'f';
var repBefore = q.rep;
assert.strictEqual(G.sell(q, 5000, 'nocredit'), true);
assert.deepStrictEqual([q.terms, q.rep, q.cash, q.mgr, q.debt], ['nocredit', repBefore + 4, 50000, {}, 5000000]);
assert.strictEqual(G.borrow(q, 1e9), false, 'no loans on these terms');
assert.strictEqual(G.price(q, papers, 1), Math.ceil(0.9 * 15));
assert.strictEqual(G.askFamily(q, 1e9), false, 'nor from family');
q.owned.papers = 10; assert.strictEqual(G.mortgage(q, 'papers', 1e9), false, 'nor against a business'); q.owned = {};
q.debt = 0; q.paid = 10; q.runEarned = 4e6;
assert.strictEqual(G.repGain(q), 1, 'counted against the bigger debt: 6 x log10(1.8) x 1.25');
q.runEarned = 40e6; assert.strictEqual(G.repGain(q), 7, 'a quarter more reputation than the 5 of standard terms');
G.sell(q, 5000, 'hardmoney'); q.paid = 1;
near(G.interest(q), q.debt * 0.5 / 3600);
near(G.tapValue(q), 1.15 * (1 + 0.1 * q.repAll));
var hs = G.newState(0); hs.terms = 'handson'; hs.owned.papers = 5;
near(G.income(hs), 0.6);
near(G.tapValue(hs), 3 + 0.02 * 0.6);
var ho = G.newState(0); ho.terms = 'hounded'; ho.offer = { kind: 'tap', id: '', stake: 1 };
G.decline(ho, 0);
assert.strictEqual(ho.offerAt, 45000);
G.settle(ho, 45000, seq([0.9]));
assert.strictEqual(ho.offer.stake, 20000);
var un = G.newState(0); un.debt = 0; un.paid = 10; un.runEarned = 1e6; G.sell(un, 0, 'made up');
assert.strictEqual(un.terms, 'standard');
assert.strictEqual(G.BUSINESSES.length, 12);
assert.strictEqual(G.venture(ho).name, 'Hounded');
var keys = fs.readFileSync(__dirname + '/game.js', 'utf8').split('var api = {')[1].split('};')[0].match(/\b(\w+):/g);
assert.strictEqual(keys.length, new Set(keys).size, 'no name is exported twice');
[m, m2, q].forEach(function (x) { x.at = 5e11; if (x.offerAt > 1e12) x.offerAt = 0; assert.deepStrictEqual(G.load(G.save(x), 1e12), x); });
var junk = G.load('{"v":4,"terms":"free money","marks":{"station":true,"hack":true,"harbour":1},"mgr":{"papers":"z","carwash":"f","nope":"f"}}', 9);
assert.deepStrictEqual([junk.terms, junk.marks, junk.mgr], ['standard', { station: true }, { carwash: 'f' }]);

// ---- saves: round trip, old saves, and rubbish gives a clean game ----
c.offer = null; G.settle(c, 2e7, seq([0.9])); G.accept(c, 2e7);
[s, k, c, v].forEach(function (x) {
  x.at = 5e11; if (x.offerAt > 1e12) x.offerAt = 0; // times a real game could hold
  assert.deepStrictEqual(G.load(G.save(x), 1e12), x);
});
var old = G.load('{"cash":12,"earned":900,"owned":{"papers":3},"tap":1,"paid":2,"at":500}', 1000);
assert.deepStrictEqual([old.debt, old.runEarned, old.run, old.stats.taps], [997000, 900, 0, 0]);
['', 'null', '{', '[1,2]', '{"cash":-5,"paid":99,"tap":"x","owned":{"papers":1e99,"evil":3},"at":"soon","debt":"lots","offer":{"kind":"evil"},' +
  '"wager":{"kind":"own","id":"nope","target":1,"secs":1},"stats":{"taps":-1,"hack":5},"rep":-3}'].forEach(function (bad) {
  var g = G.load(bad, 77);
  assert(g.cash >= 0 && g.paid <= 10 && g.tap === 0 && !g.owned.evil && (g.owned.papers || 0) <= 5000 && g.at === 77, bad);
  assert(g.offer === null && g.wager === null && g.stats.taps === 0 && g.stats.hack === undefined && g.rep === 0 && isFinite(g.debt), bad);
  G.advance(g, 5000); G.tap(g); // and it still plays
});

assert.strictEqual(G.money(0), '$0');
assert.strictEqual(G.money(0.6, true), '$0.60');
assert.strictEqual(G.money(12.5, true), '$12.5');
assert.strictEqual(G.money(1234.9), '$1,234');
assert.strictEqual(G.money(-1000000), '−$1,000,000');
assert.strictEqual(G.money(4567890), '$4,567,890');
assert.strictEqual(G.money(12345678), '$12.3M');
assert.strictEqual(G.money(4567890123), '$4.56B');
assert(/e/.test(G.money(1e40)));
// ---- the terms written out for the Sell up page ----
var ts = G.newState(0); ts.debt = 0; ts.paid = 10; ts.runEarned = 1e6; // repGain 1 on standard terms
near(G.nextRepAt(ts), 1e6 * (Math.pow(10, 2 / 6) - 1), 'the second point');
ts.runEarned = G.nextRepAt(ts); assert.strictEqual(G.repGain(ts), 2);
assert.strictEqual(G.nextCash(ts), 0); ts.marks.station = true; assert.strictEqual(G.nextCash(ts), 50000);
var sheet = function (id) { var o = {}; G.termSheet(ts, G.TERMS.filter(function (t) { return t.id === id; })[0]).forEach(function (r) { o[r.label] = r; }); return o; };
assert(G.termSheet(ts, G.TERMS[0]).every(function (r) { return !r.diff; }), 'standard terms depart from nothing');
assert.strictEqual(sheet('standard')['On the whole debt'].value, '$50,000 an hour');
assert.strictEqual(sheet('hardmoney').Interest.value, '50% an hour');
assert.strictEqual(sheet('hardmoney')['Each repayment adds'].diff, true);
assert.strictEqual(sheet('nocredit').Lenders.value, 'Nobody lends');
assert.strictEqual(sheet('nocredit').Prices.value, '10% less');
assert.strictEqual(sheet('hounded')['The collector calls'].value, 'Every 45 seconds');
assert.strictEqual(sheet('hounded')['His first stake'].value, '$100,000');
assert.strictEqual(sheet('handson')['A shift pays'].value, 'Triple');
assert.strictEqual(sheet('handson')['Businesses earn'].value, '40% less');
assert.strictEqual(sheet('nocredit')['Reputation at the end'].value, '25% more');
G.TERMS.slice(1).forEach(function (t) { assert(G.termSheet(ts, t).some(function (r) { return r.diff; }), t.id + ' shows what it changes'); });

// ---- three creditors ----
// plays up to `to` in half-minute steps, as an open game does; one long step would count as time away
var walk = function (g, to, rnd) { var all = []; while (g.at < to) all = all.concat(G.advance(g, Math.min(to, g.at + 30000), rnd).events); return all; };
var d = G.newState(0); d.offerAt = 1e15; d.owned.papers = 10; // $4 a second
G.borrow(d, 0);
near(d.shark, 1200 * 1.3);
near(G.interest(d), d.shark * 0.1 / 3600, 'the shark charges from the first second, the bank not before a repayment');
assert.strictEqual(G.garnishing(d, 599000), false);
walk(d, 599000); // 599 s of income, shark interest, nothing taken yet
var cashBefore = d.cash, sharkBefore = d.shark;
G.advance(d, 600000); G.advance(d, 610000); // overdue for the last ten seconds
near(d.cash - cashBefore, 4 * 11 - 0.25 * 4 * 10, 'he takes a quarter of what the businesses earn');
assert(d.shark < sharkBefore && sharkBefore - d.shark < 0.25 * 4 * 10, 'and less than that comes off the loan');
assert.strictEqual(G.refiLeft(d), 0, 'the bank buys him out only after a repayment');
d.cash = 1000; G.pay(d);
assert.strictEqual(G.refiLeft(d), 1);
var owedShark = d.shark, bankBefore = d.debt;
assert.strictEqual(G.refinance(d), true);
near(d.debt, bankBefore + owedShark * 1.1); assert.strictEqual(d.shark, 0);
assert.strictEqual(G.refinance(d), false, 'nothing left to buy out');
d.shark = 500; assert.strictEqual(G.refiLeft(d), 0, 'once for each repayment');
d.cash = 200; assert.strictEqual(G.payShark(d), true); near(d.shark, 300); assert.strictEqual(d.cash, 0);
assert.strictEqual(G.payShark(d), false);
d.cash = 1e9; G.payShark(d); assert.strictEqual(d.shark, 0); assert.strictEqual(G.clear(d), false);

var f = G.newState(0); f.offerAt = 1e15; f.owned.papers = 10;
assert.strictEqual(G.familyAmount(f), 480, 'two minutes of income');
assert.strictEqual(G.askFamily(f, 0), true);
assert.deepStrictEqual([f.cash, f.family, f.earned], [480, 480, 0]);
assert.strictEqual(G.askFamily(f, 1), false, 'one loan at a time');
near(G.interest(f), 0, 'family charges nothing');
assert.strictEqual(G.payFamily(f), true);
assert.deepStrictEqual([f.family, f.trust, G.familyAmount(f)], [0, 1, 720]);
G.askFamily(f, 1000); f.cash = 0;
walk(f, 1000 + 1800000);
assert.strictEqual(f.familyOff, true, 'left past the half hour');
f.cash = 1e6; G.payFamily(f);
assert.deepStrictEqual([f.family, f.trust], [0, 1]);
assert.strictEqual(G.askFamily(f, 1e7), false, 'they do not lend again in this venture');
var gone = G.newState(0); gone.offerAt = 1e15; gone.owned.papers = 10; G.askFamily(gone, 0);
G.advance(gone, 8 * 3600000);
assert.strictEqual(gone.familyOff, false, 'deadlines do not run while the game is closed');
// a won wager comes off the bank first, then the others; clearing all three clears the debt
var all = G.newState(0); all.debt = 100; all.shark = 50; all.family = 30; all.paid = 3; all.offerAt = 1e15;
all.wager = { kind: 'tap', id: '', stake: 120, target: 0, secs: 60, until: 60000, base: 0 };
G.settle(all, 1, seq([0.9]));
assert.deepStrictEqual([all.debt, all.shark, all.family, all.paid, G.clear(all)], [0, 30, 30, 10, false]);
all.cash = 60; G.payShark(all); G.payFamily(all);
assert.deepStrictEqual([G.clear(all), all.log[0].text], [true, 'Debt cleared: everything you earn doubles']);

// ---- mortgages ----
var m = G.newState(0); m.offerAt = 1e15; m.owned.papers = 10; m.owned.carwash = 1;
assert.strictEqual(G.mortgageCash(m, papers), 2400, 'ten minutes of its income');
assert.strictEqual(G.mortgage(m, 'papers', 0), true);
assert.deepStrictEqual([m.cash, m.earned, m.mort.papers], [2400, 0, { owe: 2880, due: 900000 }]);
near(G.income(m), 2 + 1, 'it earns half until redeemed');
assert.strictEqual(G.mortgage(m, 'papers', 1), false);
assert.strictEqual(G.mortgage(m, 'cart', 1), false, 'nothing to mortgage');
m.cash = 2879; assert.strictEqual(G.redeem(m, 'papers'), false);
m.cash = 2880; assert.strictEqual(G.redeem(m, 'papers'), true);
near(G.income(m), 5); assert.deepStrictEqual(m.mort, {});
G.mortgage(m, 'papers', 0); G.mortgage(m, 'carwash', 0);
var seized = walk(m, 900000);
assert.deepStrictEqual(seized, [{ type: 'seized', id: 'papers', n: 5 }, { type: 'seized', id: 'carwash', n: 1 }]);
assert.deepStrictEqual([G.owned(m, 'papers'), G.owned(m, 'carwash'), m.mort], [5, 0, {}]);
// the town keeps the lots boarded up until the business is back to what it was
assert.deepStrictEqual(m.shut, { papers: 10, carwash: 1 });
assert.deepStrictEqual(G.load(G.save(m), 1).shut, { papers: 10, carwash: 1 });
m.cash = 1e9; G.buy(m, 'papers', 4); assert.strictEqual(m.shut.papers, 10); G.buy(m, 'papers', 1); assert.strictEqual(m.shut.papers, undefined);
// each venture sold is remembered by the terms it was run on
var sold = G.newState(0); sold.debt = 0; sold.runEarned = 4e6; sold.shut = { papers: 3 };
G.sell(sold, 0, 'hardmoney'); sold.debt = 0; sold.runEarned = 4e9; G.sell(sold, 0, 'standard');
assert.deepStrictEqual([sold.past, sold.shut], [['standard', 'hardmoney'], {}]);
assert.deepStrictEqual(G.load(G.save(sold), 1).past, ['standard', 'hardmoney']);
assert.deepStrictEqual(G.load(JSON.stringify({ v: 2, run: 3, past: ['hounded', 'nonsense'] }), 1).past, ['standard', 'standard', 'hounded'], 'old saves: standard terms');
assert.deepStrictEqual(G.load(JSON.stringify({ v: 2, run: 1, past: ['hounded', 'handson', 'nocredit'], shut: { papers: 'x' } }), 1).past, ['nocredit']);
var idle = G.newState(0); idle.offerAt = 1e15; idle.owned.papers = 10; G.mortgage(idle, 'papers', 0);
assert.deepStrictEqual(G.advance(idle, 8 * 3600000).events, [], 'nothing is repossessed while the game is closed');
assert.strictEqual(G.owned(idle, 'papers'), 10);

// ---- lending, once out of debt ----
var l = G.newState(0); l.offerAt = 1e15; l.owned.papers = 10;
G.advance(l, 1000, seq([0]));
assert.strictEqual(l.ask, null, 'nobody asks while you are in debt');
l.debt = 0; l.paid = 10; l.cash = 5000; l.earned = l.runEarned = 0;
G.advance(l, 2000, seq([0])); // income is now $16 a second
assert.deepStrictEqual(l.ask, { kind: 'safe', who: 'A baker', amount: 2880, back: 4320, secs: 180 });
var held = l.cash;
assert.strictEqual(G.lend(l, 2000), true);
assert.strictEqual(l.cash, held - 2880);
assert.deepStrictEqual([l.ask, l.lent.length], [null, 1]);
G.advance(l, 30000, seq([0.99])); assert.strictEqual(l.ask, null, 'the next one takes 45 seconds');
G.advance(l, 47000, seq([0.99]));
assert.strictEqual(l.ask.kind, 'wild');
assert.strictEqual(G.pass(l, 47000), true);
var before = { cash: l.cash, earned: l.earned };
var ev = G.advance(l, 182000, seq([0.5])).events; // 0.5 is above the baker's 5%: repaid
assert.deepStrictEqual(ev, [{ type: 'repaid', who: 'A baker', amount: 4320 }]);
near(l.cash - before.cash, 16 * 135 + 4320); near(l.earned - before.earned, 16 * 135 + 1440, 'only the profit counts as earned');
assert.strictEqual(l.lent.length, 0);
l.ask = G.makeAsk(l, seq([0.99, 0])); l.cash = 1e6; G.lend(l, 200000);
ev = G.advance(l, 200000 + 300000, seq([0.1])).events; // below the gambler's 50%: not repaid
assert.deepStrictEqual([ev[0].type, l.lent[0].bad], ['default', true]);
assert.strictEqual(G.collect(l, 1), 0);
var had = l.cash, lentAmount = l.lent[0].amount;
assert.strictEqual(G.collect(l, 0, seq([0.5])), Math.floor(lentAmount * 0.5));
assert.deepStrictEqual([l.cash - had, l.lent.length], [Math.floor(lentAmount * 0.5), 0]);
for (i = 0; i < 5; i++) { l.ask = G.makeAsk(l, seq([0])); G.lend(l, 1e6); }
assert.strictEqual(l.lent.length, 3, 'three loans out at most');
l.cash = 0; l.ask = G.makeAsk(l, seq([0])); l.lent = [];
assert.strictEqual(G.lend(l, 1e6), false, 'not without the cash');

// the new books survive a save, and nonsense in them does not
var bk = G.newState(5); bk.owned.papers = 10; bk.shark = 70; bk.sharkDue = 5; bk.family = 40; bk.familyDue = 6; bk.familyOff = true; bk.trust = 2; bk.refi = 1; bk.paid = 2;
bk.mort = { papers: { owe: 9, due: 7 } }; bk.lent = [{ kind: 'fair', who: 'A builder', amount: 5, back: 8, due: 9, bad: true }]; bk.ask = G.makeAsk(bk, seq([0])); bk.askAt = 3;
assert.deepStrictEqual(G.load(G.save(bk), 5), bk);
var junk = G.load(JSON.stringify({ earned: 1, owned: { papers: 2 }, debt: 5, shark: -4, family: 'x', trust: 99, refi: {}, mort: { papers: { owe: 'a' }, cart: { owe: 5, due: 1 }, zzz: 1 },
  lent: [{ kind: 'nope', who: 'x', amount: 1 }, { kind: 'safe', who: 5, amount: 1 }, null, { kind: 'safe', who: 'A baker', amount: 3, back: 4, due: 'x', bad: 'yes' }], ask: { kind: 'wild' } }), 1000);
assert.deepStrictEqual([junk.shark, junk.family, junk.trust, junk.refi, junk.mort, junk.ask], [0, 0, 4, 0, {}, null]);
assert.deepStrictEqual(junk.lent, [{ kind: 'safe', who: 'A baker', amount: 3, back: 4, due: 0, bad: false }]);
var sold = G.newState(0); sold.debt = 0; sold.paid = 10; sold.runEarned = 4e6; sold.trust = 3; sold.familyOff = true; sold.refi = 4; sold.mort = { papers: { owe: 1, due: 1 } }; sold.lent = [1];
G.sell(sold, 0);
assert.deepStrictEqual([sold.trust, sold.familyOff, sold.refi, sold.mort, sold.lent, sold.shark], [0, false, 0, {}, [], 0]);

// reputation earned under the old formula is recounted once, when an old save loads
assert.strictEqual(G.load(JSON.stringify({ earned: 5, owned: {}, rep: 337, perks: { seed: 3 } }), 1).rep, 38, '337 became 61, and 61 becomes 26; the 12 spent on seed money comes back');
assert.strictEqual(G.load(JSON.stringify({ v: 2, rep: 61 }), 1).rep, 26);
var kept = G.load(JSON.stringify({ v: 3, earned: 5, owned: {}, rep: 337 }), 1);
assert.strictEqual(kept.rep, 337);
assert.strictEqual(G.load(G.save(kept), 1).rep, 337, 'and only once');
assert.strictEqual(G.load(JSON.stringify({ earned: 5, owned: {}, rep: 337, perks: { seed: 3 } }), 1).repAll, 38);
assert.deepStrictEqual([G.load('{"v":4,"rep":3,"repAll":50}', 1).repAll, G.load('{"v":4,"rep":30,"repAll":5}', 1).repAll], [50, 30]);

console.log('game rules ok');

// ---- firsts: a new place or new terms pays 10 more reputation, once each; the town is finished with all ten landmarks ----
var fi = G.newState(0); fi.offerAt = 1e15; fi.debt = 0; fi.runEarned = 4e6; fi.place = 'port'; fi.terms = 'hounded';
var base = G.repGain(fi);
assert.strictEqual(G.firstRep(fi), 20);
G.sell(fi, 0, 'hounded', 'nowhere');
assert.strictEqual(fi.rep, base + 20);
assert.strictEqual(G.firstRep(fi), 0, 'home, and hounded already claimed');
fi = G.load(G.save(fi), 0);
assert.strictEqual(fi.firsts.port, true);
assert.strictEqual(G.load(JSON.stringify({ v: 4, firsts: { port: 1, junk: true } }), 0).firsts.port, undefined);
var plain = G.newState(0); plain.debt = 0; plain.runEarned = 4e6;
assert.strictEqual(G.firstRep(plain), 0, 'home on standard terms pays nothing extra');
var fin = G.newState(0); fin.rep = 2000;
G.LANDMARKS.slice(1).forEach(function (m) { G.buyMark(fin, m.id); });
assert.strictEqual(G.finished(fin), false);
G.buyMark(fin, 'station');
assert.strictEqual(G.finished(fin), true);
assert.strictEqual(fin.log[0].text, 'The town is finished');
console.log('firsts and ending ok');

// ---- hard money charges the usual rate while the game is closed; debt grows x1.3 a venture after the thirtieth ----
var hm = G.newState(0); hm.offerAt = 1e15; hm.terms = 'hardmoney'; hm.paid = 1; hm.debt = 1e6; hm.owned = { rockets: 1 };
var open = G.advance(hm, 30000).interest; near(open, 1e6 * (Math.exp(0.5 * 30 / 3600) - 1));
hm.debt = 1e6; near(G.advance(hm, 30000 + 3600000).interest, 1e6 * (Math.exp(0.01) - 1));
var far = G.newState(0); far.run = 29; var d30 = G.nextDebt(far); far.run = 30; near(G.nextDebt(far) / d30, 1.3); far.run = 28; near(d30 / G.nextDebt(far), 1.5);
console.log('hard money away and late debt ok');

// ---- from the fortieth venture on the debt stays the same ----
far.run = 38; var d40 = G.nextDebt(far); far.run = 37; near(d40 / G.nextDebt(far), 1.3); far.run = 39; assert.strictEqual(G.nextDebt(far), d40); far.run = 500; assert.strictEqual(G.nextDebt(far), d40);
assert.strictEqual(G.load(JSON.stringify({ v: 4, run: 250 }), 0).run, 250);
console.log('debt cap ok');
