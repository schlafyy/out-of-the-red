// Game rules only, no screen code: the page and test.js (node) both load this.
(function (root) {
  // The debt is repaid in ten instalments that grow, so they stay within reach as the businesses grow.
  var INSTALMENTS = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 250000, 362000];
  var PAYMENTS = INSTALMENTS.length, DEBT = INSTALMENTS.reduce(function (a, b) { return a + b; }, 0);
  var GROWTH = 1.15; // each copy of a business costs 15% more than the last
  var MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400]; // owning this many doubles that business
  var TAP_COST = 60, TAP_GROWTH = 4;
  var AWAY_CAP = 8 * 3600; // seconds of earnings kept while the game is closed
  var BUSINESSES = [
    { id: 'papers', name: 'Paper round', cost: 15, income: 0.2 },
    { id: 'carwash', name: 'Car wash', cost: 120, income: 1 },
    { id: 'cart', name: 'Food cart', cost: 1300, income: 8 },
    { id: 'laundry', name: 'Laundrette', cost: 14000, income: 50 },
    { id: 'shop', name: 'Corner shop', cost: 160000, income: 300 },
    { id: 'garage', name: 'Repair garage', cost: 2e6, income: 1800 },
    { id: 'flats', name: 'Block of flats', cost: 26e6, income: 11000 },
    { id: 'studio', name: 'Software studio', cost: 400e6, income: 70000 },
  ];

  function newState(now) {
    return { cash: 0, earned: 0, owned: {}, tap: 0, paid: 0, at: now || Date.now() };
  }
  function owned(s, id) { return s.owned[id] || 0; }
  function debt(s) { return INSTALMENTS.slice(s.paid).reduce(function (a, b) { return a + b; }, 0); }
  function payment(s) { return INSTALMENTS[s.paid] || 0; }
  // Every payment adds 10% to all earnings; clearing the debt doubles them.
  function bonus(s) { return (1 + 0.1 * s.paid) * (s.paid >= PAYMENTS ? 2 : 1); }
  function doubles(n) { return MILESTONES.filter(function (m) { return n >= m; }).length; }
  function nextMilestone(n) { return MILESTONES.filter(function (m) { return n < m; })[0] || 0; }
  function businessIncome(s, b) { return owned(s, b.id) * b.income * Math.pow(2, doubles(owned(s, b.id))) * bonus(s); }
  function income(s) { return BUSINESSES.reduce(function (sum, b) { return sum + businessIncome(s, b); }, 0); }
  // A tap also pays 2% of a second's income, so working stays worth it later on.
  function tapValue(s) { return Math.pow(2, s.tap) * bonus(s) + 0.02 * income(s); }
  function tapCost(s) { return TAP_COST * Math.pow(TAP_GROWTH, s.tap); }

  function cost(b, have, n) { return Math.ceil(b.cost * Math.pow(GROWTH, have) * (Math.pow(GROWTH, n) - 1) / (GROWTH - 1)); }
  function maxBuy(b, have, cash) {
    var n = Math.floor(Math.log(cash * (GROWTH - 1) / (b.cost * Math.pow(GROWTH, have)) + 1) / Math.log(GROWTH));
    while (n > 0 && cost(b, have, n) > cash) n--; // rounding can overshoot by one
    return Math.max(0, n);
  }
  function find(id) { return BUSINESSES.filter(function (b) { return b.id === id; })[0]; }

  function buy(s, id, n) {
    var b = find(id), price = b && n > 0 ? cost(b, owned(s, id), n) : Infinity;
    if (price > s.cash) return false;
    s.cash -= price;
    s.owned[id] = owned(s, id) + n;
    return true;
  }
  function train(s) {
    var price = tapCost(s);
    if (price > s.cash) return false;
    s.cash -= price;
    s.tap++;
    return true;
  }
  function pay(s) {
    if (s.paid >= PAYMENTS || s.cash < payment(s)) return false;
    s.cash -= payment(s);
    s.paid++;
    return true;
  }
  function gain(s, amount) { s.cash += amount; s.earned += amount; }
  function tap(s) { var v = tapValue(s); gain(s, v); return v; }
  // Moves the clock to `now` and pays what the businesses earned since; also covers time with the game closed.
  function advance(s, now) {
    var secs = Math.min(Math.max(0, (now - s.at) / 1000), AWAY_CAP);
    var got = income(s) * secs;
    gain(s, got);
    s.at = now;
    return { secs: secs, gain: got };
  }

  function save(s) { return JSON.stringify(s); }
  // A save that is missing, broken or tampered into nonsense gives a fresh game instead of a broken one.
  function load(text, now) {
    var s = newState(now), d;
    try { d = JSON.parse(text); } catch (e) { return s; }
    if (!d || typeof d !== 'object') return s;
    var num = function (v, max) { return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(v, max) : 0; };
    s.cash = num(d.cash, 1e300);
    s.earned = num(d.earned, 1e300);
    s.tap = Math.floor(num(d.tap, 400));
    s.paid = Math.floor(num(d.paid, PAYMENTS));
    BUSINESSES.forEach(function (b) { var n = Math.floor(num(d.owned && d.owned[b.id], 5000)); if (n) s.owned[b.id] = n; });
    var at = num(d.at, now || Date.now());
    if (at) s.at = at;
    return s;
  }

  var UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  // Every digit below ten million ($1,000,000 is the debt), then three figures and a unit: $12.3M, $4.56B.
  function money(n, cents) {
    var a = Math.abs(n), sign = n < 0 ? '−' : '';
    if (a < 1e7) {
      var whole = cents && a < 100 && a % 1 ? a.toFixed(a < 10 ? 2 : 1) : String(Math.floor(a)).replace(/\B(?=(\d{3})+$)/g, ',');
      return sign + '$' + whole;
    }
    var u = Math.min(Math.floor(Math.log10(a) / 3), UNITS.length - 1), v = a / Math.pow(1000, u);
    if (u === UNITS.length - 1 && v >= 1000) return sign + '$' + a.toExponential(2).replace('+', '');
    return sign + '$' + (v >= 100 ? Math.floor(v) : v >= 10 ? Math.floor(v * 10) / 10 : Math.floor(v * 100) / 100) + UNITS[u];
  }

  var api = {
    DEBT: DEBT, PAYMENTS: PAYMENTS, payment: payment, BUSINESSES: BUSINESSES, AWAY_CAP: AWAY_CAP,
    newState: newState, owned: owned, debt: debt, bonus: bonus, nextMilestone: nextMilestone, businessIncome: businessIncome,
    income: income, tapValue: tapValue, tapCost: tapCost, cost: cost, maxBuy: maxBuy, buy: buy, train: train, pay: pay,
    tap: tap, advance: advance, save: save, load: load, money: money,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
}(this));
