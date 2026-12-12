// Game rules only, no screen code: the page and test.js (node) both load this.
(function (root) {
  // The first debt is repaid in ten instalments that grow, so they stay within reach as the businesses grow.
  var INSTALMENTS = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 250000, 362000];
  var PAYMENTS = INSTALMENTS.length, BASE_DEBT = INSTALMENTS.reduce(function (a, b) { return a + b; }, 0);
  var DEBT_GROWTH = 5; // each new venture starts with five times the debt of the last
  var RATE = 0.01; // interest: 1% of the debt an hour, starting with the first repayment
  var SHARK_FEE = 0.3, SHARK_WAIT = 600; // a loan puts 130% of itself on the debt; one loan every ten minutes
  var REP_BONUS = 0.1, REP_UNIT = 250000; // reputation from selling up: +10% each, sqrt(earned / 250,000) points
  var OFFER_WAIT = 150; // seconds between the collector's wagers
  var GROWTH = 1.15; // each copy of a business costs 15% more than the last
  var MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400]; // owning this many doubles that business
  var TAP_COST = 60, TAP_GROWTH = 4;
  var AWAY_CAP = 8 * 3600; // seconds of earnings (and interest) counted while the game is closed
  var BUSINESSES = [
    { id: 'papers', name: 'Paper round', plural: 'paper rounds', cost: 15, income: 0.2 },
    { id: 'carwash', name: 'Car wash', plural: 'car washes', cost: 120, income: 1 },
    { id: 'cart', name: 'Food cart', plural: 'food carts', cost: 1300, income: 8 },
    { id: 'laundry', name: 'Laundrette', plural: 'laundrettes', cost: 14000, income: 50 },
    { id: 'shop', name: 'Corner shop', plural: 'corner shops', cost: 160000, income: 300 },
    { id: 'garage', name: 'Repair garage', plural: 'repair garages', cost: 2e6, income: 1800 },
    { id: 'flats', name: 'Block of flats', plural: 'blocks of flats', cost: 26e6, income: 11000 },
    { id: 'studio', name: 'Software studio', plural: 'software studios', cost: 400e6, income: 70000 },
  ];

  var LOG_MAX = 5; // entries kept in the journal
  function newStats() { return { taps: 0, tapEarned: 0, secs: 0, interest: 0, loans: 0, won: 0, lost: 0 }; }
  function newState(now) {
    return { cash: 0, earned: 0, runEarned: 0, owned: {}, tap: 0, paid: 0, debt: BASE_DEBT, run: 0, rep: 0,
      sharkAt: 0, offer: null, wager: null, offerAt: 0, log: [], pace: 0, paceTaps: 0, paceSecs: 0, stats: newStats(), at: now === undefined ? Date.now() : now };
  }
  function owned(s, id) { return s.owned[id] || 0; }
  // The journal: what happened to the debt and the business, newest first. `bad` entries are written in red.
  function entry(s, text, fig, bad) {
    s.log.unshift({ at: s.at, text: text, fig: fig || '', bad: !!bad });
    if (s.log.length > LOG_MAX) s.log.length = LOG_MAX;
  }
  function span(secs) {
    var m = Math.round(secs / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
  }
  function scale(s) { return Math.pow(DEBT_GROWTH, s.run); }
  function clear(s) { return s.debt <= 0; }
  // Every repayment adds 10% to all earnings, being out of debt doubles them, reputation adds 10% a point.
  function bonus(s) { return (1 + 0.1 * s.paid) * (clear(s) ? 2 : 1) * (1 + REP_BONUS * s.rep); }
  function doubles(n) { return MILESTONES.filter(function (m) { return n >= m; }).length; }
  function nextMilestone(n) { return MILESTONES.filter(function (m) { return n < m; })[0] || 0; }
  function businessIncome(s, b) { return owned(s, b.id) * b.income * Math.pow(2, doubles(owned(s, b.id))) * bonus(s); }
  function income(s) { return BUSINESSES.reduce(function (sum, b) { return sum + businessIncome(s, b); }, 0); }
  // A tap also pays 2% of a second's income, so working stays worth it later on.
  function tapValue(s) { return Math.pow(2, s.tap) * bonus(s) + 0.02 * income(s); }
  function tapCost(s) { return TAP_COST * Math.pow(TAP_GROWTH, s.tap); }
  // No interest until the first repayment: a new player's debt does not climb before they can do anything about it.
  function charging(s) { return !clear(s) && s.paid > 0; }
  function interest(s) { return charging(s) ? s.debt * RATE / 3600 : 0; } // a second

  function cost(b, have, n) { return Math.ceil(b.cost * Math.pow(GROWTH, have) * (Math.pow(GROWTH, n) - 1) / (GROWTH - 1)); }
  function maxBuy(b, have, cash) {
    var n = Math.floor(Math.log(cash * (GROWTH - 1) / (b.cost * Math.pow(GROWTH, have)) + 1) / Math.log(GROWTH));
    while (n > 0 && cost(b, have, n) > cash) n--; // rounding can overshoot by one
    return Math.max(0, n);
  }
  function find(id) { return BUSINESSES.filter(function (b) { return b.id === id; })[0]; }

  function gain(s, amount) { s.cash += amount; s.earned += amount; s.runEarned += amount; }
  function buy(s, id, n) {
    var b = find(id), price = b && n > 0 ? cost(b, owned(s, id), n) : Infinity;
    if (price > s.cash) return false;
    s.cash -= price;
    var was = doubles(owned(s, id));
    s.owned[id] = owned(s, id) + n;
    if (doubles(owned(s, id)) > was) entry(s, owned(s, id) + ' ' + b.plural + ': they now earn double');
    return true;
  }
  function train(s) {
    var price = tapCost(s);
    if (price > s.cash) return false;
    s.cash -= price;
    s.tap++;
    return true;
  }
  function tap(s) {
    var v = tapValue(s);
    gain(s, v);
    s.stats.taps++;
    s.paceTaps++;
    s.stats.tapEarned += v;
    return v;
  }

  // ---- the debt ----
  // Takes `amount` off the debt; the last of it goes with the last stamp.
  function cut(s, amount) {
    s.debt -= amount;
    if (s.debt < 0.5) { // a waiting offer was staked on a debt that is gone
      s.debt = 0; s.paid = PAYMENTS; s.offer = null;
      entry(s, 'Debt cleared: everything you earn doubles');
    }
  }
  // The next instalment; after the tenth, whatever interest and loans have left.
  function instalment(s, i) { return INSTALMENTS[i] * scale(s); }
  function payment(s) { return clear(s) ? 0 : s.paid < PAYMENTS ? Math.min(INSTALMENTS[s.paid] * scale(s), s.debt) : s.debt; }
  // What a press of the pay button would take now: a whole instalment, or any cash toward the rest. 0 = cannot pay.
  function payable(s) {
    var due = payment(s);
    if (!due) return 0;
    if (s.paid < PAYMENTS) return s.cash >= due ? due : 0;
    return s.cash >= 1 ? Math.min(s.cash, due) : 0;
  }
  function pay(s) {
    var amount = payable(s);
    if (!amount) return false;
    s.cash -= amount;
    entry(s, s.paid < PAYMENTS ? 'Repayment ' + (s.paid + 1) + ' of ' + PAYMENTS : 'Paid toward interest and loans', money(-amount));
    if (s.paid < PAYMENTS) s.paid++;
    cut(s, amount);
    return true;
  }
  // The loan shark: cash now, 130% of it on the debt.
  function loanAmount(s) { return Math.max(500 * scale(s), Math.floor(900 * income(s))); }
  function sharkWait(s, now) { return Math.max(0, Math.ceil((s.sharkAt - now) / 1000)); }
  function borrow(s, now) {
    if (clear(s) || sharkWait(s, now)) return false;
    var amount = loanAmount(s);
    s.cash += amount;
    s.debt += amount * (1 + SHARK_FEE);
    s.sharkAt = now + SHARK_WAIT * 1000;
    s.stats.loans++;
    entry(s, 'Loan shark: ' + money(amount) + ' in hand, more on the debt', '+' + money(amount * (1 + SHARK_FEE)), true);
    return true;
  }

  // ---- the collector's wagers: a task against the clock, staked on the debt ----
  function stakeFor(s) {
    var mins = income(s) * 60;
    // out of debt the stake is a minute of income in cash, and never more than you hold: a loss can always be paid in full
    return Math.ceil(clear(s) ? Math.max(1, Math.min(Math.max(mins, 1000), s.cash)) : 0.01 * s.debt); // in debt: 1% of it, so a keen player trims the debt without erasing it
  }
  // An offer names the task and the stake; its target and time are set from where you stand when you take it,
  // so getting ready first and then accepting wins nothing.
  var OWN_SECS = 120;
  // Wagers ask for 60% of how fast this player has lately been tapping, between 1.5 and 6 taps a second,
  // so they stay a contest for a fast tapper and possible for a slow one.
  function tempo(s) { return Math.min(6, Math.max(1.5, 0.6 * s.pace)); }
  // What you could spend on one business in the two minutes: your cash plus most of what the businesses and
  // steady tapping (1.5 a second) bring in. The wager is to put all of that into it.
  function ownBudget(s) { return s.cash + (income(s) + tempo(s) * tapValue(s)) * OWN_SECS * 0.8; }
  function terms(s, o) {
    if (o.kind === 'own') {
      var b = find(o.id), have = owned(s, o.id);
      return { target: have + Math.max(maxBuy(b, have, ownBudget(s)), maxBuy(b, have, s.cash) + 1), secs: OWN_SECS };
    }
    if (o.kind === 'cash') return { target: Math.ceil((income(s) + tempo(s) * tapValue(s)) * 120), secs: 120 };
    return { target: Math.ceil(tapValue(s) * 60 * tempo(s)), secs: 60 };
  }
  function makeOffer(s, rnd) {
    var stake = stakeFor(s), roll = rnd();
    if (roll < 0.4) {
      var top = -1;
      BUSINESSES.forEach(function (b, i) { if (owned(s, b.id)) top = i; });
      var b = BUSINESSES[Math.min(BUSINESSES.length - 1, Math.floor(rnd() * (top + 2)))];
      if (maxBuy(b, owned(s, b.id), ownBudget(s)) >= 1) return { kind: 'own', id: b.id, stake: stake }; // within reach at all
    }
    return { kind: roll < 0.7 ? 'cash' : 'tap', id: '', stake: stake };
  }
  function progress(s) {
    var w = s.wager;
    // 'cash' counts everything earned since the wager was taken, so spending or borrowing during it changes nothing
    return !w ? 0 : w.kind === 'own' ? owned(s, w.id) : (w.kind === 'cash' ? s.earned : s.stats.tapEarned) - w.base;
  }
  function accept(s, now) {
    if (!s.offer || s.wager) return false;
    var t = terms(s, s.offer);
    s.wager = { kind: s.offer.kind, id: s.offer.id, stake: s.offer.stake, target: t.target, secs: t.secs,
      until: now + t.secs * 1000, base: s.offer.kind === 'cash' ? s.earned : s.stats.tapEarned };
    s.offer = null;
    return true;
  }
  function decline(s, now) {
    if (!s.offer) return false;
    s.offer = null;
    s.offerAt = now + OFFER_WAIT * 1000;
    return true;
  }
  // Ends a wager that was met or ran out, and puts a new offer on the table when it is time.
  // Returns null, or { won: true/false, stake: what moved, debt: whether it moved on the debt or in cash }.
  function settle(s, now, rnd) {
    var w = s.wager, result = null;
    if (w && (progress(s) >= w.target || now >= w.until)) {
      var won = progress(s) >= w.target, onDebt = !clear(s), moved = w.stake;
      if (won) { s.stats.won++; if (onDebt) { moved = Math.min(moved, s.debt); cut(s, moved); } else gain(s, moved); }
      else { s.stats.lost++; if (onDebt) s.debt += moved; else { moved = Math.min(s.cash, moved); s.cash -= moved; } }
      result = { won: won, stake: moved, debt: onDebt };
      entry(s, (won ? 'Wager won: ' : 'Wager lost: ') + (onDebt ? (won ? 'off the debt' : 'added to the debt') : (won ? 'paid to you' : 'paid by you')),
        (won === onDebt ? '\u2212' : '+') + money(moved), !won);
      s.wager = null;
      s.offerAt = now + OFFER_WAIT * 1000;
    }
    if (!s.wager && !s.offer && now >= s.offerAt) s.offer = makeOffer(s, rnd || Math.random);
    return result;
  }

  // ---- selling up: a bigger venture, with reputation that lasts ----
  function repGain(s) { return clear(s) ? Math.floor(Math.sqrt(s.runEarned / REP_UNIT)) : 0; }
  function nextDebt(s) { return BASE_DEBT * scale(s) * DEBT_GROWTH; }
  function sell(s, now) {
    var got = repGain(s);
    if (got < 1) return false;
    s.rep += got;
    s.run++;
    s.cash = 0; s.runEarned = 0; s.owned = {}; s.tap = 0; s.paid = 0;
    s.debt = BASE_DEBT * scale(s);
    entry(s, 'Sold up: venture no. ' + (s.run + 1) + ' begins', '+' + got + ' reputation');
    s.sharkAt = 0; s.offer = null; s.wager = null; s.offerAt = now + OFFER_WAIT * 1000;
    return true;
  }

  // Moves the clock to `now`: pays what the businesses earned, charges interest, settles wagers. Also covers time with the game closed.
  function advance(s, now, rnd) {
    var secs = Math.min(Math.max(0, (now - s.at) / 1000), AWAY_CAP);
    var away = secs >= 60, voided = false;
    var got = income(s) * secs, charged = charging(s) ? s.debt * (Math.exp(RATE * secs / 3600) - 1) : 0;
    if (away) charged = Math.min(charged, got); // time away never costs more than it earned
    gain(s, got);
    s.debt += charged;
    s.stats.interest += charged;
    s.stats.secs += secs;
    // tapping pace: measured over 20 seconds of play at a time; the best recent pace fades when you slow down
    if (away) { s.paceTaps = 0; s.paceSecs = 0; } else {
      s.paceSecs += secs;
      if (s.paceSecs >= 20) { s.pace = Math.max(s.paceTaps / s.paceSecs, s.pace * 0.93); s.paceTaps = 0; s.paceSecs = 0; }
    }
    s.at = now;
    // a wager that ran out while the game was closed is called off, not lost
    if (away) {
      entry(s, 'Away for ' + span(secs) + ': the businesses earned', '+' + money(got));
      if (charged >= 1) entry(s, 'Interest while away', '+' + money(charged), true);
    }
    if (away && s.wager && now >= s.wager.until && progress(s) < s.wager.target) {
      s.wager = null; s.offerAt = now; voided = true;
      entry(s, 'Wager called off while you were away');
    }
    return { secs: secs, gain: got, interest: charged, wager: settle(s, now, rnd), voided: voided };
  }

  function save(s) { return JSON.stringify(s); }
  // A save that is missing, broken or tampered into nonsense gives a fresh game instead of a broken one.
  function load(text, now) {
    now = now || Date.now();
    var s = newState(now), d;
    try { d = JSON.parse(text); } catch (e) { return s; }
    if (!d || typeof d !== 'object') return s;
    var num = function (v, max) { return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(v, max) : 0; };
    s.cash = num(d.cash, 1e300);
    s.earned = num(d.earned, 1e300);
    s.runEarned = num(d.runEarned === undefined ? d.earned : d.runEarned, 1e300);
    s.tap = Math.floor(num(d.tap, 400));
    s.paid = Math.floor(num(d.paid, PAYMENTS));
    s.run = Math.floor(num(d.run, 100));
    s.rep = Math.floor(num(d.rep, 1e9));
    BUSINESSES.forEach(function (b) { var n = Math.floor(num(d.owned && d.owned[b.id], 5000)); if (n) s.owned[b.id] = n; });
    // saves from before interest had no debt: it was the instalments still to pay
    s.debt = d.debt === undefined ? INSTALMENTS.slice(s.paid).reduce(function (a, b) { return a + b; }, 0) : num(d.debt, 1e300);
    if (clear(s)) s.paid = PAYMENTS;
    s.pace = num(d.pace, 30); s.paceTaps = num(d.paceTaps, 1e6); s.paceSecs = num(d.paceSecs, 60);
    s.sharkAt = num(d.sharkAt, now + SHARK_WAIT * 1000);
    s.offerAt = num(d.offerAt, now + OFFER_WAIT * 1000);
    var deal = function (o, live) {
      if (!o || typeof o !== 'object' || ['own', 'cash', 'tap'].indexOf(o.kind) < 0 || (o.kind === 'own' && !find(o.id))) return null;
      var r = { kind: o.kind, id: o.kind === 'own' ? o.id : '', stake: num(o.stake, 1e300) };
      if (!live) return r;
      r.target = num(o.target, 1e300); r.secs = num(o.secs, 3600); r.until = num(o.until, now + 3600000); r.base = num(o.base, 1e300);
      return r.target && r.secs ? r : null;
    };
    s.offer = deal(d.offer, false);
    s.wager = deal(d.wager, true);
    if (s.wager) s.offer = null;
    if (Array.isArray(d.log)) {
      s.log = d.log.slice(0, LOG_MAX).filter(function (e) { return e && typeof e === 'object' && typeof e.text === 'string'; }).map(function (e) {
        return { at: num(e.at, now), text: e.text.slice(0, 80), fig: typeof e.fig === 'string' ? e.fig.slice(0, 24) : '', bad: e.bad === true };
      });
    }
    Object.keys(s.stats).forEach(function (k) { s.stats[k] = num(d.stats && d.stats[k], 1e300); });
    var at = num(d.at, now);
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
    BASE_DEBT: BASE_DEBT, PAYMENTS: PAYMENTS, BUSINESSES: BUSINESSES, AWAY_CAP: AWAY_CAP, SHARK_FEE: SHARK_FEE, REP_BONUS: REP_BONUS,
    newState: newState, owned: owned, clear: clear, bonus: bonus, nextMilestone: nextMilestone, businessIncome: businessIncome,
    income: income, tapValue: tapValue, tapCost: tapCost, interest: interest, cost: cost, maxBuy: maxBuy, find: find,
    buy: buy, train: train, tap: tap, instalment: instalment, payment: payment, payable: payable, pay: pay, loanAmount: loanAmount, sharkWait: sharkWait,
    borrow: borrow, makeOffer: makeOffer, terms: terms, tempo: tempo, progress: progress, accept: accept, decline: decline, settle: settle,
    repGain: repGain, nextDebt: nextDebt, sell: sell, span: span, advance: advance, save: save, load: load, money: money,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
}(this));
