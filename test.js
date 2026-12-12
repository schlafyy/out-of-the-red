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

// ---- time: earnings and interest; a week away counts 8 hours; a clock set backwards counts nothing ----
var r = G.advance(s, 11000);
near(r.gain, 2);
assert.strictEqual(r.interest, 0, 'no interest before the first repayment');
assert.strictEqual(G.interest(s), 0);
r = G.advance(s, 11000 + 7 * 86400000);
near(r.gain, 0.2 * G.AWAY_CAP);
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
near(k.debt, 1000650);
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
j.cash = 1e12; while (G.pay(j)) { /* clear it */ }
assert.strictEqual(j.log[0].text, 'Debt cleared: everything you earn doubles');
assert.deepStrictEqual(G.load(G.save(j), 1e12).log, j.log);
assert.deepStrictEqual(G.load('{"log":[1,null,{"text":5},{"text":"ok","fig":7,"bad":"yes","at":-1}]}', 9).log, [{ at: 0, text: 'ok', fig: '', bad: false }]);

// ---- selling up ----
var v = G.newState(0);
v.runEarned = 4e6; v.earned = 4e6; v.cash = 5000; v.owned.papers = 30; v.tap = 2;
assert.strictEqual(G.repGain(v), 0, 'not while in debt');
assert.strictEqual(G.sell(v, 0), false);
v.debt = 0; v.paid = 10;
assert.strictEqual(G.repGain(v), 4);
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

// ---- reputation perks ----
var q = G.newState(0); q.offerAt = 1e15; q.rep = 5;
assert.strictEqual(G.buyPerk(q, 'seed'), true);
assert.strictEqual(q.rep, 3);
near(G.tapValue(q), 1.3, 'spent reputation no longer pays its 10%');
assert.strictEqual(G.buyPerk(q, 'seed'), false, 'level two costs 4');
assert.strictEqual(G.buyPerk(q, 'nothing'), false);
q.rep = 40;
G.buyPerk(q, 'away'); assert.strictEqual(G.awayCap(q), 12 * 3600);
G.buyPerk(q, 'credit'); G.borrow(q, 1000); near(q.debt, 1000000 + 500 * 1.25);
G.buyPerk(q, 'nerve'); q.offerAt = 0; G.settle(q, 2000, seq([0.9]));
assert.strictEqual(q.offer.stake, Math.ceil(0.01 * q.debt * 1.5));
for (i = 0; i < 9; i++) G.buyPerk(q, 'nerve');
assert.strictEqual(G.perk(q, 'nerve'), 3, 'perks have a top level');

// ---- terms ----
q.debt = 0; q.paid = 10; q.runEarned = 4e6; q.owned.papers = 20; q.mgr.papers = 'f';
var repBefore = q.rep;
assert.strictEqual(G.sell(q, 5000, 'nocredit'), true);
assert.deepStrictEqual([q.terms, q.rep, q.cash, q.mgr, q.debt], ['nocredit', repBefore + 4, 5000, {}, 5000000]);
assert.strictEqual(G.borrow(q, 1e9), false, 'no loans on these terms');
assert.strictEqual(G.price(q, papers, 1), Math.ceil(0.85 * 15));
q.debt = 0; q.paid = 10; q.runEarned = 4e6;
assert.strictEqual(G.repGain(q), 5, 'a quarter more reputation');
G.sell(q, 5000, 'hardmoney'); q.paid = 1;
near(G.interest(q), q.debt * 0.05 / 3600);
near(G.tapValue(q), 1.2 * (1 + 0.1 * q.rep));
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
var junk = G.load('{"terms":"free money","perks":{"seed":99,"hack":3},"mgr":{"papers":"z","carwash":"f","nope":"f"}}', 9);
assert.deepStrictEqual([junk.terms, junk.perks, junk.mgr], ['standard', { seed: 4 }, { carwash: 'f' }]);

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
var ts = G.newState(0); ts.debt = 0; ts.paid = 10; ts.runEarned = 1e6; // repGain 2 on standard terms
assert.strictEqual(G.nextRepAt(ts), 2250000, 'the third point comes at 9 x 250,000');
ts.runEarned = G.nextRepAt(ts); assert.strictEqual(G.repGain(ts), 3);
ts.perks.seed = 2; assert.strictEqual(G.nextCash(ts), 20000);
var sheet = function (id) { var o = {}; G.termSheet(ts, G.TERMS.filter(function (t) { return t.id === id; })[0]).forEach(function (r) { o[r.label] = r; }); return o; };
assert(G.termSheet(ts, G.TERMS[0]).every(function (r) { return !r.diff; }), 'standard terms depart from nothing');
assert.strictEqual(sheet('standard')['On the whole debt'].value, '$50,000 an hour');
assert.strictEqual(sheet('hardmoney').Interest.value, '5% an hour');
assert.strictEqual(sheet('hardmoney')['Each repayment adds'].diff, true);
assert.strictEqual(sheet('nocredit')['The loan shark'].value, 'Will not lend');
assert.strictEqual(sheet('nocredit').Prices.value, '15% less');
assert.strictEqual(sheet('hounded')['The collector calls'].value, 'Every 45 seconds');
assert.strictEqual(sheet('hounded')['His first stake'].value, '$100,000');
assert.strictEqual(sheet('handson')['A shift pays'].value, 'Triple');
assert.strictEqual(sheet('handson')['Businesses earn'].value, '40% less');
assert.strictEqual(sheet('nocredit')['Reputation at the end'].value, '25% more');
G.TERMS.slice(1).forEach(function (t) { assert(G.termSheet(ts, t).some(function (r) { return r.diff; }), t.id + ' shows what it changes'); });

console.log('game rules ok');
