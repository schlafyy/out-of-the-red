// Run: node test.js
var assert = require('assert');
var G = require('./game.js');
var papers = G.BUSINESSES[0];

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

var s = G.newState(1000);
assert.strictEqual(G.debt(s), 1000000);
assert.strictEqual(G.tap(s), 1);
assert.strictEqual(G.buy(s, 'papers', 1), false, 'cannot buy without the cash');
s.cash = 15;
assert.strictEqual(G.buy(s, 'papers', 1), true);
assert.strictEqual(s.cash, 0);
assert.strictEqual(G.buy(s, 'nonsense', 1), false);
assert.strictEqual(G.buy(s, 'papers', -3), false);
assert(Math.abs(G.income(s) - 0.2) < 1e-9);

// time: 10 s pays 10 s; a week away pays the 8 hour cap; a clock set backwards pays nothing
assert(Math.abs(G.advance(s, 11000).gain - 2) < 1e-9);
assert(Math.abs(G.advance(s, 11000 + 7 * 86400000).gain - 0.2 * G.AWAY_CAP) < 1e-6);
assert.strictEqual(G.advance(s, 5000).gain, 0);

// tenth copy doubles the business; a payment adds 10%; the last payment doubles everything
s.owned.papers = 10;
assert(Math.abs(G.income(s) - 4) < 1e-9);
s.cash = 999;
assert.strictEqual(G.pay(s), false, 'cannot pay without the cash');
s.cash = 1000;
assert.strictEqual(G.pay(s), true);
assert.strictEqual(s.cash, 0);
assert.strictEqual(G.debt(s), 999000);
assert.strictEqual(G.payment(s), 2000);
assert(Math.abs(G.income(s) - 4.4) < 1e-9);
s.cash = 1e7;
while (G.pay(s)) { /* pay it all off */ }
assert.strictEqual(G.debt(s), 0);
assert.strictEqual(s.paid, 10);
assert.strictEqual(s.cash, 1e7 - 999000);
assert.strictEqual(G.payment(s), 0);
assert(Math.abs(G.income(s) - 16) < 1e-9);

// training doubles the tap
var t = G.newState(0);
t.cash = 60;
assert.strictEqual(G.train(t), true);
assert.strictEqual(G.tapValue(t), 2);
assert.strictEqual(G.tapCost(t), 240);

// saves: round trip, and rubbish gives a clean game
var back = G.load(G.save(s), 1e9);
assert.deepStrictEqual(back, s);
['', 'null', '{', '[1,2]', '{"cash":-5,"paid":99,"tap":"x","owned":{"papers":1e99,"evil":3},"at":"soon"}'].forEach(function (bad) {
  var r = G.load(bad, 77);
  assert(r.cash >= 0 && r.paid <= 10 && r.tap === 0 && !r.owned.evil && (r.owned.papers || 0) <= 5000 && r.at === 77, bad);
});

assert.strictEqual(G.money(0), '$0');
assert.strictEqual(G.money(0.6, true), '$0.60');
assert.strictEqual(G.money(12.5, true), '$12.5');
assert.strictEqual(G.money(1234.9), '$1,234');
assert.strictEqual(G.money(-1000000), '−$1,000,000');
assert.strictEqual(G.money(-50000), '−$50,000');
assert.strictEqual(G.money(12345678), '$12.3M');
assert.strictEqual(G.money(4567890), '$4,567,890');
assert.strictEqual(G.money(4567890123), '$4.56B');
assert.strictEqual(G.money(999999.9), '$999,999');
assert.strictEqual(G.money(999999999), '$999M');
assert(/e/.test(G.money(1e40)));
console.log('game rules ok');
