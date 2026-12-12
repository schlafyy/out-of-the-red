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
    { id: 'ships', name: 'Shipping line', plural: 'shipping lines', cost: 7e9, income: 480000 },
    { id: 'bank', name: 'Private bank', plural: 'private banks', cost: 130e9, income: 3600000 },
    { id: 'chips', name: 'Chip plant', plural: 'chip plants', cost: 2.5e12, income: 28e6 },
    { id: 'rockets', name: 'Launch company', plural: 'launch companies', cost: 50e12, income: 230e6 },
  ];

  var LOG_MAX = 5; // entries kept in the journal
  // The terms a venture is run on, chosen when you sell up. Harder terms pay more reputation.
  var TERMS = [
    { id: 'standard', name: 'Standard terms', text: 'The usual: 1% interest an hour, the shark lends, the collector calls.', interest: 1, repay: 0.1, shark: true, cost: 1, wait: 1, stake: 1, tap: 1, income: 1, rep: 1 },
    { id: 'hardmoney', name: 'Hard money', text: 'Interest is 5% an hour, but each repayment adds 20% to what you earn. Half again the reputation.', interest: 5, repay: 0.2, shark: true, cost: 1, wait: 1, stake: 1, tap: 1, income: 1, rep: 1.5 },
    { id: 'nocredit', name: 'No credit', text: 'The shark will not lend. Everything costs 15% less. A quarter more reputation.', interest: 1, repay: 0.1, shark: false, cost: 0.85, wait: 1, stake: 1, tap: 1, income: 1, rep: 1.25 },
    { id: 'hounded', name: 'Hounded', text: 'The collector is back every 45 seconds and doubles his stakes. Half again the reputation.', interest: 1, repay: 0.1, shark: true, cost: 1, wait: 0.3, stake: 2, tap: 1, income: 1, rep: 1.5 },
    { id: 'handson', name: 'Hands on', text: 'Shifts pay triple, businesses earn 40% less. Half again the reputation.', interest: 1, repay: 0.1, shark: true, cost: 1, wait: 1, stake: 1, tap: 3, income: 0.6, rep: 1.5 },
  ];
  function T(s) { return TERMS.filter(function (t) { return t.id === s.terms; })[0] || TERMS[0]; }
  // Lasting perks bought with reputation. Spent reputation no longer adds its 10%. Level n costs 2n.
  var PERKS = [
    { id: 'seed', name: 'Seed money', max: 4, text: 'Start each venture with cash in hand.' },
    { id: 'away', name: 'Night staff', max: 4, text: 'Four more hours counted while you are away.' },
    { id: 'credit', name: 'Good credit', max: 4, text: 'The shark adds 5 points less on top of a loan.' },
    { id: 'nerve', name: 'Nerve', max: 3, text: 'The collector\u2019s stakes are half again as big.' },
  ];
  function perk(s, id) { return s.perks[id] || 0; }
  function perkCost(s, id) { return 2 * (perk(s, id) + 1); }
  function buyPerk(s, id) {
    var p = PERKS.filter(function (x) { return x.id === id; })[0];
    if (!p || perk(s, id) >= p.max || perkCost(s, id) > s.rep) return false;
    s.rep -= perkCost(s, id);
    s.perks[id] = perk(s, id) + 1;
    return true;
  }
  function seedCash(s) { return 1000 * perk(s, 'seed') * perk(s, 'seed') * scale(s); }
  function awayCap(s) { return AWAY_CAP + 4 * 3600 * perk(s, 'away'); }
  function loanFee(s) { return SHARK_FEE - 0.05 * perk(s, 'credit'); }
  // A manager for a business you own ten of: the foreman doubles what it earns, the buyer makes its copies a quarter cheaper. One or the other.
  var MANAGER_AT = 10;
  function managerCost(b) { return 25 * b.cost; }
  function hire(s, id, kind) {
    var b = find(id);
    if (!b || (kind !== 'f' && kind !== 'b') || s.mgr[id] || owned(s, id) < MANAGER_AT || managerCost(b) > s.cash) return false;
    s.cash -= managerCost(b);
    s.mgr[id] = kind;
    entry(s, (kind === 'f' ? 'Foreman' : 'Buyer') + ' hired for the ' + b.plural, money(-managerCost(b)));
    return true;
  }
  function priceMult(s, b) { return T(s).cost * (s.mgr[b.id] === 'b' ? 0.75 : 1); }
  function price(s, b, n) { return cost(b, owned(s, b.id), n, priceMult(s, b)); }
  function afford(s, b, cash) { return maxBuy(b, owned(s, b.id), cash === undefined ? s.cash : cash, priceMult(s, b)); }
  function newStats() { return { taps: 0, tapEarned: 0, secs: 0, interest: 0, loans: 0, won: 0, lost: 0 }; }
  function newState(now) {
    return { cash: 0, earned: 0, runEarned: 0, owned: {}, tap: 0, paid: 0, debt: BASE_DEBT, run: 0, rep: 0,
      terms: 'standard', perks: {}, mgr: {},
      sharkAt: 0, offer: null, wager: null, offerAt: 0, log: [], stats: newStats(), at: now === undefined ? Date.now() : now };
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
  function bonus(s) { return (1 + T(s).repay * s.paid) * (clear(s) ? 2 : 1) * (1 + REP_BONUS * s.rep); }
  function doubles(n) { return MILESTONES.filter(function (m) { return n >= m; }).length; }
  function nextMilestone(n) { return MILESTONES.filter(function (m) { return n < m; })[0] || 0; }
  function businessIncome(s, b) { return owned(s, b.id) * b.income * Math.pow(2, doubles(owned(s, b.id))) * bonus(s) * T(s).income * (s.mgr[b.id] === 'f' ? 2 : 1); }
  function income(s) { return BUSINESSES.reduce(function (sum, b) { return sum + businessIncome(s, b); }, 0); }
  // A tap also pays 2% of a second's income, so working stays worth it later on.
  function tapValue(s) { return Math.pow(2, s.tap) * bonus(s) * T(s).tap + 0.02 * income(s); }
  function tapCost(s) { return TAP_COST * Math.pow(TAP_GROWTH, s.tap); }
  // No interest until the first repayment: a new player's debt does not climb before they can do anything about it.
  function charging(s) { return !clear(s) && s.paid > 0; }
  function rate(s) { return RATE * T(s).interest; }
  function interest(s) { return charging(s) ? s.debt * rate(s) / 3600 : 0; } // a second

  // `mult` is the discount from the venture's terms and a buyer; callers with a game in hand use price() and afford().
  function cost(b, have, n, mult) { return Math.ceil((mult || 1) * b.cost * Math.pow(GROWTH, have) * (Math.pow(GROWTH, n) - 1) / (GROWTH - 1)); }
  function maxBuy(b, have, cash, mult) {
    var n = Math.floor(Math.log(cash * (GROWTH - 1) / ((mult || 1) * b.cost * Math.pow(GROWTH, have)) + 1) / Math.log(GROWTH));
    while (n > 0 && cost(b, have, n, mult) > cash) n--; // rounding can overshoot by one
    return Math.max(0, n);
  }
  function find(id) { return BUSINESSES.filter(function (b) { return b.id === id; })[0]; }

  function gain(s, amount) { s.cash += amount; s.earned += amount; s.runEarned += amount; }
  function buy(s, id, n) {
    var b = find(id), price = b && n > 0 ? cost(b, owned(s, id), n, priceMult(s, b)) : Infinity;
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
  // Five minutes of income (it was fifteen: one loan could more than double the debt and dwarf the ten instalments).
  function loanAmount(s) { return Math.max(500 * scale(s), Math.floor(300 * income(s))); }
  function sharkWait(s, now) { return Math.max(0, Math.ceil((s.sharkAt - now) / 1000)); }
  function borrow(s, now) {
    if (clear(s) || !T(s).shark || sharkWait(s, now)) return false;
    var amount = loanAmount(s);
    s.cash += amount;
    s.debt += amount * (1 + loanFee(s));
    s.sharkAt = now + SHARK_WAIT * 1000;
    s.stats.loans++;
    entry(s, 'Loan shark: ' + money(amount) + ' in hand, more on the debt', '+' + money(amount * (1 + loanFee(s))), true);
    return true;
  }

  // ---- the collector's wagers: a task against the clock, staked on the debt ----
  function wait(s) { return OFFER_WAIT * T(s).wait; }
  function stakeFor(s) {
    var mins = income(s) * 60;
    // out of debt the stake is a minute of income in cash, and never more than you hold: a loss can always be paid in full
    var m = T(s).stake * (1 + 0.5 * perk(s, 'nerve'));
    return Math.ceil(clear(s) ? Math.max(1, Math.min(Math.max(mins, 1000) * m, s.cash)) : 0.01 * s.debt * m); // in debt: 1% of it, so a keen player trims the debt without erasing it
  }
  // An offer names the task and the stake; its target and time are set from where you stand when you take it,
  // so getting ready first and then accepting wins nothing.
  var OWN_SECS = 120;
  // Wagers assume three shifts a second. Holding Work gives five, so a wager means holding for most of it, not hammering the screen.
  function tempo() { return 3; }
  // What you could spend on one business in the two minutes: your cash plus most of what the businesses and
  // steady tapping (1.5 a second) bring in. The wager is to put all of that into it.
  function ownBudget(s) { return s.cash + (income(s) + tempo(s) * tapValue(s)) * OWN_SECS * 0.8; }
  function terms(s, o) {
    if (o.kind === 'own') {
      var b = find(o.id), have = owned(s, o.id);
      return { target: have + Math.max(afford(s, b, ownBudget(s)), afford(s, b) + 1), secs: OWN_SECS };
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
      if (afford(s, b, ownBudget(s)) >= 1) return { kind: 'own', id: b.id, stake: stake }; // within reach at all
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
    s.offerAt = now + wait(s) * 1000;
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
      s.offerAt = now + wait(s) * 1000;
    }
    if (!s.wager && !s.offer && now >= s.offerAt) s.offer = makeOffer(s, rnd || Math.random);
    return result;
  }

  // ---- selling up: a bigger venture, with reputation that lasts ----
  function repGain(s) { return clear(s) ? Math.floor(Math.sqrt(s.runEarned / REP_UNIT) * T(s).rep) : 0; }
  function nextDebt(s) { return BASE_DEBT * scale(s) * DEBT_GROWTH; }
  function nextCash(s) { return seedCash(s) * DEBT_GROWTH; }
  // What this venture must have earned for the next point of reputation.
  function nextRepAt(s) { var n = Math.floor(Math.sqrt(s.runEarned / REP_UNIT) * T(s).rep) + 1; return REP_UNIT * Math.pow(n / T(s).rep, 2); }
  // The terms written out line by line for the venture that would follow this one. `diff` marks a line that departs from standard terms.
  function termSheet(s, t) {
    var debt = nextDebt(s), secs = OFFER_WAIT * t.wait, o = TERMS[0];
    function pct(x) { return Math.round(Math.abs(x) * 100) + '%'; }
    function vs(x) { return x === 1 ? 'The usual' : x === 2 ? 'Double' : x === 3 ? 'Triple' : pct(x - 1) + (x > 1 ? ' more' : ' less'); }
    return [
      ['Interest', pct(RATE * t.interest) + ' an hour', t.interest !== o.interest],
      ['On the whole debt', money(debt * RATE * t.interest) + ' an hour', t.interest !== o.interest],
      ['Each repayment adds', pct(t.repay) + ' to earnings', t.repay !== o.repay],
      ['The loan shark', t.shark ? 'Lends, ' + pct(loanFee(s)) + ' on top' : 'Will not lend', t.shark !== o.shark],
      ['Prices', vs(t.cost), t.cost !== o.cost],
      ['The collector calls', 'Every ' + (secs < 60 ? secs + ' seconds' : secs / 60 + ' minutes'), t.wait !== o.wait],
      ['His first stake', money(0.01 * debt * t.stake * (1 + 0.5 * perk(s, 'nerve'))), t.stake !== o.stake],
      ['A shift pays', vs(t.tap), t.tap !== o.tap],
      ['Businesses earn', vs(t.income), t.income !== o.income],
      ['Reputation at the end', vs(t.rep), t.rep !== o.rep],
    ].map(function (r) { return { label: r[0], value: r[1], diff: r[2] }; });
  }
  function sell(s, now, terms) {
    var got = repGain(s), next = TERMS.filter(function (t) { return t.id === terms; })[0] || TERMS[0];
    if (got < 1) return false;
    s.rep += got;
    s.run++;
    s.cash = seedCash(s); s.runEarned = 0; s.owned = {}; s.mgr = {}; s.tap = 0; s.paid = 0; s.terms = next.id;
    s.debt = BASE_DEBT * scale(s);
    entry(s, 'Sold up: venture no. ' + (s.run + 1) + ' begins', '+' + got + ' reputation');
    s.sharkAt = 0; s.offer = null; s.wager = null; s.offerAt = now + wait(s) * 1000;
    return true;
  }

  // Moves the clock to `now`: pays what the businesses earned, charges interest, settles wagers. Also covers time with the game closed.
  function advance(s, now, rnd) {
    var secs = Math.min(Math.max(0, (now - s.at) / 1000), awayCap(s));
    var away = secs >= 60, voided = false;
    var got = income(s) * secs, charged = charging(s) ? s.debt * (Math.exp(rate(s) * secs / 3600) - 1) : 0;
    if (away) charged = Math.min(charged, got); // time away never costs more than it earned
    gain(s, got);
    s.debt += charged;
    s.stats.interest += charged;
    s.stats.secs += secs;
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
    if (TERMS.some(function (t) { return t.id === d.terms; })) s.terms = d.terms;
    PERKS.forEach(function (p) { var l = Math.floor(num(d.perks && d.perks[p.id], p.max)); if (l) s.perks[p.id] = l; });
    BUSINESSES.forEach(function (b) { var k = d.mgr && d.mgr[b.id]; if (k === 'f' || k === 'b') s.mgr[b.id] = k; });
    s.rep = Math.floor(num(d.rep, 1e9));
    BUSINESSES.forEach(function (b) { var n = Math.floor(num(d.owned && d.owned[b.id], 5000)); if (n) s.owned[b.id] = n; });
    // saves from before interest had no debt: it was the instalments still to pay
    s.debt = d.debt === undefined ? INSTALMENTS.slice(s.paid).reduce(function (a, b) { return a + b; }, 0) : num(d.debt, 1e300);
    if (clear(s)) s.paid = PAYMENTS;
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
    TERMS: TERMS, venture: T, PERKS: PERKS, perk: perk, perkCost: perkCost, buyPerk: buyPerk, seedCash: seedCash, awayCap: awayCap, loanFee: loanFee,
    MANAGER_AT: MANAGER_AT, managerCost: managerCost, hire: hire, price: price, afford: afford,
    newState: newState, owned: owned, clear: clear, bonus: bonus, nextMilestone: nextMilestone, businessIncome: businessIncome,
    income: income, tapValue: tapValue, tapCost: tapCost, interest: interest, cost: cost, maxBuy: maxBuy, find: find,
    buy: buy, train: train, tap: tap, instalment: instalment, payment: payment, payable: payable, pay: pay, loanAmount: loanAmount, sharkWait: sharkWait,
    borrow: borrow, makeOffer: makeOffer, terms: terms, tempo: tempo, progress: progress, accept: accept, decline: decline, settle: settle,
    repGain: repGain, nextDebt: nextDebt, nextCash: nextCash, nextRepAt: nextRepAt, termSheet: termSheet, sell: sell, span: span, advance: advance, save: save, load: load, money: money,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
}(this));
