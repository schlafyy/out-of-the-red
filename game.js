// Game rules only, no screen code: the page and test.js (node) both load this.
(function (root) {
  // The first debt is repaid in ten instalments that grow, so they stay within reach as the businesses grow.
  var INSTALMENTS = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 250000, 362000];
  var PAYMENTS = INSTALMENTS.length, BASE_DEBT = INSTALMENTS.reduce(function (a, b) { return a + b; }, 0);
  // Each of the first four new ventures starts with five times the debt of the last; after that, half again as much.
  // (At five times throughout, the debt outran the twelve businesses at about the seventeenth venture: a day or more of play to clear one.)
  var DEBT_GROWTH = 5, DEBT_STEEP = 4, DEBT_LATER = 1.5, DEBT_FLAT = 30, DEBT_LAST = 1.3, DEBT_TOP = 39; // x5 a venture for four, x1.5 up to the thirtieth, x1.3 after; from the fortieth venture on it stays the same
  var RATE = 0.01; // interest: 1% of the debt an hour, starting with the first repayment
  var SHARK_FEE = 0.3, SHARK_WAIT = 600; // a loan puts 130% of itself on the debt; one loan every ten minutes
  // Reputation from selling up: +10% each. Six points for every tenfold the venture earned, counted in multiples of the debt it began with.
  // (It was sqrt(earned / 250,000), then twice the cube root: two hours in the black still gave 92 points, and the next venture cleared in 4 minutes.)
  var REP_BONUS = 0.1, REP_K = 6;
  var OFFER_WAIT = 150; // seconds between the collector's wagers
  var GROWTH = 1.15; // each copy of a business costs 15% more than the last
  var MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400]; // owning this many doubles that business
  var TAP_COST = 60, TAP_GROWTH = 4;
  var AWAY_CAP = 8 * 3600; // seconds counted in full while the game is closed
  var AWAY_LATER = 0.25; // past that the businesses keep earning (and interest keeps running) at a quarter, with no limit
  var FIRST_REP = 10; // reputation paid once for the first venture sold in each place, and once on each set of terms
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
    { id: 'hardmoney', name: 'Hard money', text: 'Interest is 50% an hour while the game is open, but each repayment adds 15% to what you earn. Half again the reputation.', interest: 50, repay: 0.15, shark: true, cost: 1, wait: 1, stake: 1, tap: 1, income: 1, rep: 1.5 },
    { id: 'nocredit', name: 'No credit', text: 'Nobody lends: no shark, no family, no mortgages. Everything costs 10% less. A quarter more reputation.', interest: 1, repay: 0.1, shark: false, cost: 0.9, wait: 1, stake: 1, tap: 1, income: 1, rep: 1.25 },
    { id: 'hounded', name: 'Hounded', text: 'The collector is back every 45 seconds and doubles his stakes. Half again the reputation.', interest: 1, repay: 0.1, shark: true, cost: 1, wait: 0.3, stake: 2, tap: 1, income: 1, rep: 1.5 },
    { id: 'handson', name: 'Hands on', text: 'Shifts pay triple, businesses earn 40% less. Half again the reputation.', interest: 1, repay: 0.1, shark: true, cost: 1, wait: 1, stake: 1, tap: 3, income: 0.6, rep: 1.5 },
  ];
  function T(s) { return TERMS.filter(function (t) { return t.id === s.terms; })[0] || TERMS[0]; }
  // Where a venture is run: picked when you sell up, from three on offer. Each place bends one rule.
  var PLACES = [
    { id: 'home', name: 'Your home town', text: 'Nothing out of the ordinary.' },
    { id: 'port', name: 'A port town', text: 'Shipping lines earn four times as much and food carts double. Everything else earns 30% less.', income: 0.7, inc: { ships: 4, cart: 2 } },
    { id: 'mill', name: 'A mill town', text: 'Repair garages and chip plants cost half. Everything else costs a quarter more.', cost: 1.25, costs: { garage: 0.5, chips: 0.5 } },
    { id: 'resort', name: 'A seaside resort', text: 'Car washes, food carts and laundrettes earn double. Everything else earns 40% less.', income: 0.6, inc: { carwash: 2, cart: 2, laundry: 2 } },
    { id: 'boom', name: 'A boom town', text: 'Businesses earn double. Each copy costs 20% more than the last, not 15%.', income: 2, growth: 1.2 },
    { id: 'capital', name: 'The capital', text: 'Every doubling is a tripling. Everything costs half again as much.', cost: 1.5, mile: 3 },
    { id: 'ghost', name: 'A ghost town', text: 'You owe half as much. Businesses earn 30% less.', income: 0.7, owe: 0.5 },
  ];
  PLACES.forEach(function (p) {
    var d = { income: 1, inc: {}, cost: 1, costs: {}, growth: GROWTH, mile: 2, owe: 1, rep: 1 };
    Object.keys(d).forEach(function (k) { if (p[k] === undefined) p[k] = d[k]; });
  });
  function place(id) { return PLACES.filter(function (p) { return p.id === id; })[0] || PLACES[0]; }
  function Pl(s) { return place(s.place); }
  function mix(a) { a = Math.imul(a ^ a >>> 15, 0x2c1b3c6d); a = Math.imul(a ^ a >>> 12, 0x297a2d39); return (a ^ a >>> 15) >>> 0; }
  // The three places on offer after this venture: the same for everyone at the same venture, so there is nothing to reroll.
  function placesOffered(s) {
    var ids = PLACES.slice(1).map(function (p) { return p.id; }), out = [];
    while (out.length < 3) out.push(ids.splice(mix((s.run + 1) * 97 + out.length) % ids.length, 1)[0]);
    return out;
  }
  // Landmarks: bought with reputation, kept for good, and they stand in the town from then on.
  // Reputation spent still adds its 10%: `repAll` is all you ever earned, `rep` is what is left to spend.
  var LANDMARKS = [
    { id: 'station', name: 'Railway station', cost: 10, text: 'Every venture starts with cash in hand: 1% of its debt.' },
    { id: 'lighthouse', name: 'Lighthouse', cost: 25, text: 'Eight more hours at the full rate while you are away.' },
    { id: 'creditunion', name: 'Credit union', cost: 40, text: 'The loan shark adds 10% on top of a loan, not 30%.' },
    { id: 'townhall', name: 'Town hall', cost: 60, text: 'The bank charges half the interest.' },
    { id: 'racecourse', name: 'Racecourse', cost: 80, text: 'The collector\u2019s stakes are twice as big.' },
    { id: 'university', name: 'University', cost: 120, text: 'Managers from five of a business, at half the price.' },
    { id: 'market', name: 'Covered market', cost: 170, text: 'Everything costs 10% less.' },
    { id: 'exchange', name: 'Stock exchange', cost: 230, text: 'A fourth loan out at once when you lend.' },
    { id: 'harbour', name: 'Harbour', cost: 320, text: 'Businesses earn half again as much.' },
    { id: 'observatory', name: 'Observatory', cost: 450, text: 'Selling up pays half again the reputation.' },
  ];
  function has(s, id) { return s.marks[id] === true; }
  function finished(s) { return LANDMARKS.every(function (m) { return has(s, m.id); }); }
  function buyMark(s, id) {
    var m = LANDMARKS.filter(function (x) { return x.id === id; })[0];
    if (!m || has(s, id) || m.cost > s.rep) return false;
    s.rep -= m.cost;
    s.marks[id] = true;
    entry(s, 'Built: the ' + m.name.toLowerCase(), '\u2212' + m.cost + ' reputation');
    if (finished(s)) entry(s, 'The town is finished');
    return true;
  }
  function unit(s) { return scale(s) * Pl(s).owe; } // how many times the first debt this venture began with
  function seedCash(s) { return has(s, 'station') ? 0.01 * BASE_DEBT * unit(s) : 0; }
  function awayCap(s) { return AWAY_CAP + (has(s, 'lighthouse') ? 8 * 3600 : 0); }
  function loanFee(s) { return has(s, 'creditunion') ? 0.1 : SHARK_FEE; }
  // A manager for a business you own ten of: the foreman doubles what it earns, the buyer makes its copies a quarter cheaper. One or the other.
  function managerAt(s) { return has(s, 'university') ? 5 : 10; }
  function managerCost(s, b) { return 25 * b.cost * (has(s, 'university') ? 0.5 : 1); }
  function hire(s, id, kind) {
    var b = find(id);
    if (!b || (kind !== 'f' && kind !== 'b') || s.mgr[id] || owned(s, id) < managerAt(s) || managerCost(s, b) > s.cash) return false;
    s.cash -= managerCost(s, b);
    s.mgr[id] = kind;
    entry(s, (kind === 'f' ? 'Foreman' : 'Buyer') + ' hired for the ' + b.plural, money(-managerCost(s, b)));
    return true;
  }
  function priceMult(s, b) { return T(s).cost * (Pl(s).costs[b.id] || Pl(s).cost) * (has(s, 'market') ? 0.9 : 1) * (s.mgr[b.id] === 'b' ? 0.75 : 1); }
  function price(s, b, n) { return cost(b, owned(s, b.id), n, priceMult(s, b), Pl(s).growth); }
  function afford(s, b, cash) { return maxBuy(b, owned(s, b.id), cash === undefined ? s.cash : cash, priceMult(s, b), Pl(s).growth); }
  function newStats() { return { taps: 0, tapEarned: 0, secs: 0, interest: 0, loans: 0, won: 0, lost: 0 }; }
  function newState(now) {
    return { v: 4, cash: 0, earned: 0, runEarned: 0, owned: {}, tap: 0, paid: 0, debt: BASE_DEBT, run: 0, rep: 0, repAll: 0,
      terms: 'standard', place: 'home', marks: {}, mgr: {},
      shark: 0, sharkDue: 0, family: 0, familyDue: 0, familyOff: false, trust: 0, refi: 0, mort: {}, lent: [], ask: null, askAt: 0, shut: {}, past: [], firsts: {},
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
  function scaleAt(run) { run = Math.min(run, DEBT_TOP); return Math.pow(DEBT_GROWTH, Math.min(run, DEBT_STEEP)) * Math.pow(DEBT_LATER, Math.min(Math.max(0, run - DEBT_STEEP), DEBT_FLAT - DEBT_STEEP)) * Math.pow(DEBT_LAST, Math.max(0, run - DEBT_FLAT)); }
  function scale(s) { return scaleAt(s.run); }
  // `debt` is what the bank is owed; the loan shark and family keep their own books.
  function owes(s) { return s.debt + s.shark + s.family; }
  function clear(s) { return owes(s) <= 0; }
  // Every repayment adds 10% to all earnings, being out of debt doubles them, reputation adds 10% a point.
  function bonus(s) { return (1 + T(s).repay * s.paid) * (clear(s) ? 2 : 1) * (1 + REP_BONUS * s.repAll); }
  function doubles(n) { return MILESTONES.filter(function (m) { return n >= m; }).length; }
  function nextMilestone(n) { return MILESTONES.filter(function (m) { return n < m; })[0] || 0; }
  function businessIncome(s, b) { return owned(s, b.id) * b.income * Math.pow(Pl(s).mile, doubles(owned(s, b.id))) * bonus(s) * T(s).income * (Pl(s).inc[b.id] || Pl(s).income) * (has(s, 'harbour') ? 1.5 : 1) * (s.mgr[b.id] === 'f' ? 2 : 1) * (s.mort[b.id] ? 0.5 : 1); }
  function income(s) { return BUSINESSES.reduce(function (sum, b) { return sum + businessIncome(s, b); }, 0); }
  // A tap also pays 2% of a second's income, so working stays worth it later on.
  function tapValue(s) { return Math.pow(2, s.tap) * bonus(s) * T(s).tap + 0.02 * income(s); }
  function tapCost(s) { return TAP_COST * Math.pow(TAP_GROWTH, s.tap); }
  // No interest until the first repayment: a new player's debt does not climb before they can do anything about it.
  function charging(s) { return s.debt > 0 && s.paid > 0; }
  function rate(s) { return RATE * T(s).interest * (has(s, 'townhall') ? 0.5 : 1); }
  function interest(s) { return ((charging(s) ? s.debt * rate(s) : 0) + s.shark * SHARK_RATE) / 3600; } // a second, bank and shark together

  // `mult` is the discount from the venture's terms, its place and a buyer; `g` is how much dearer each copy is. Callers with a game in hand use price() and afford().
  function cost(b, have, n, mult, g) { g = g || GROWTH; return Math.ceil((mult || 1) * b.cost * Math.pow(g, have) * (Math.pow(g, n) - 1) / (g - 1)); }
  function maxBuy(b, have, cash, mult, g) {
    g = g || GROWTH;
    var n = Math.floor(Math.log(cash * (g - 1) / ((mult || 1) * b.cost * Math.pow(g, have)) + 1) / Math.log(g));
    while (n > 0 && cost(b, have, n, mult, g) > cash) n--; // rounding can overshoot by one
    return Math.max(0, n);
  }
  function find(id) { return BUSINESSES.filter(function (b) { return b.id === id; })[0]; }

  function gain(s, amount) { s.cash += amount; s.earned += amount; s.runEarned += amount; }
  function buy(s, id, n) {
    var b = find(id), price = b && n > 0 ? cost(b, owned(s, id), n, priceMult(s, b), Pl(s).growth) : Infinity;
    if (price > s.cash) return false;
    s.cash -= price;
    var was = doubles(owned(s, id));
    s.owned[id] = owned(s, id) + n;
    if (owned(s, id) >= s.shut[id]) delete s.shut[id]; // rebuilt to what it was before the bank took its half
    if (doubles(owned(s, id)) > was) entry(s, owned(s, id) + ' ' + b.plural + ': they now earn ' + (Pl(s).mile === 3 ? 'triple' : 'double'));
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

  // ---- the debts: the bank, the loan shark and family ----
  function cleared(s) {
    s.debt = s.shark = s.family = 0; s.paid = PAYMENTS; s.offer = null; // a waiting offer was staked on a debt that is gone
    entry(s, 'Debt cleared: everything you earn doubles');
  }
  // Takes `amount` off what is owed: off one creditor (`only`), or the bank first, then the shark, then family.
  function cut(s, amount, only) {
    (only ? [only] : ['debt', 'shark', 'family']).forEach(function (k) {
      var x = Math.min(amount, s[k]);
      s[k] -= x; amount -= x;
      if (s[k] < 0.5) s[k] = 0;
    });
    if (!s.debt) s.paid = PAYMENTS; // the last of the bank's money goes with the last stamp
    if (clear(s)) cleared(s);
  }
  // The bank's next instalment; after the tenth, whatever interest and bought-out loans have left.
  function instalment(s, i) { return INSTALMENTS[i] * unit(s); }
  function payment(s) { return s.debt <= 0 ? 0 : s.paid < PAYMENTS ? Math.min(INSTALMENTS[s.paid] * unit(s), s.debt) : s.debt; }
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
    entry(s, s.paid < PAYMENTS ? 'Repayment ' + (s.paid + 1) + ' of ' + PAYMENTS : 'Paid the bank toward what is left', money(-amount));
    if (s.paid < PAYMENTS) s.paid++;
    cut(s, amount, 'debt');
    return true;
  }
  // The loan shark: five minutes of income in your hand, 130% of it owed to him, growing 10% an hour.
  // Ten minutes after the first loan he starts taking a quarter of what the businesses earn, and only half of that comes off what you owe.
  var SHARK_RATE = 0.1, SHARK_DUE = 600, GARNISH = 0.25;
  function loanAmount(s) { return Math.max(500 * scale(s), Math.floor(300 * income(s))); }
  function sharkWait(s, now) { return Math.max(0, Math.ceil((s.sharkAt - now) / 1000)); }
  function borrow(s, now) {
    if (clear(s) || !T(s).shark || sharkWait(s, now)) return false;
    var amount = loanAmount(s);
    s.cash += amount;
    if (!s.shark) s.sharkDue = now + SHARK_DUE * 1000;
    s.shark += amount * (1 + loanFee(s));
    s.sharkAt = now + SHARK_WAIT * 1000;
    s.stats.loans++;
    entry(s, 'Loan shark: ' + money(amount) + ' in hand', '+' + money(amount * (1 + loanFee(s))), true);
    return true;
  }
  function garnishing(s, now) { return s.shark > 0 && now >= s.sharkDue; }
  function payShark(s) {
    if (!s.shark || s.cash < 1) return false;
    var amount = Math.min(s.cash, s.shark);
    s.cash -= amount;
    entry(s, 'Paid the loan shark', money(-amount));
    cut(s, amount, 'shark');
    return true;
  }
  // The bank will take over what you owe the shark, for 10% on top: once for each repayment you have made it.
  var REFI_FEE = 0.1;
  function refiLeft(s) { return s.debt > 0 && s.shark > 0 ? Math.max(0, s.paid - s.refi) : 0; }
  function refinance(s) {
    if (!refiLeft(s)) return false;
    var amount = s.shark * (1 + REFI_FEE);
    s.debt += amount; s.shark = 0; s.refi++;
    entry(s, 'The bank bought out the loan shark', '+' + money(amount), true);
    return true;
  }
  // Family: two minutes of income, no interest, one loan at a time. Each one paid back within the half hour makes the
  // next half again as big; one left longer and they lend no more in this venture.
  var FAMILY_SECS = 1800, TRUST_MAX = 4;
  function familyAmount(s) { return Math.floor(Math.max(200 * scale(s), 120 * income(s)) * (1 + 0.5 * s.trust)); }
  function askFamily(s, now) {
    if (clear(s) || !T(s).shark || s.familyOff || s.family) return false;
    var amount = familyAmount(s);
    s.cash += amount; s.family = amount; s.familyDue = now + FAMILY_SECS * 1000;
    entry(s, 'Family lent you money', '+' + money(amount), true);
    return true;
  }
  function payFamily(s) {
    if (!s.family || s.cash < 1) return false;
    var amount = Math.min(s.cash, s.family);
    s.cash -= amount;
    if (amount >= s.family && !s.familyOff && s.trust < TRUST_MAX) s.trust++;
    entry(s, 'Paid family back', money(-amount));
    cut(s, amount, 'family');
    return true;
  }

  // ---- mortgages: ten minutes of a business's income now; it earns half until redeemed at 120%, within fifteen minutes ----
  var MORT_SECS = 900, MORT_BACK = 1.2;
  function mortgageCash(s, b) { return s.mort[b.id] || !T(s).shark ? 0 : Math.floor(businessIncome(s, b) * 600); }
  function mortgage(s, id, now) {
    var b = find(id), amount = b ? mortgageCash(s, b) : 0;
    if (amount < 1) return false;
    s.cash += amount;
    s.mort[id] = { owe: Math.ceil(amount * MORT_BACK), due: now + MORT_SECS * 1000 };
    entry(s, 'Mortgaged the ' + b.plural, '+' + money(amount), true);
    return true;
  }
  function redeem(s, id) {
    var m = s.mort[id];
    if (!m || m.owe > s.cash) return false;
    s.cash -= m.owe;
    delete s.mort[id];
    entry(s, 'Redeemed the ' + find(id).plural, money(-m.owe));
    return true;
  }

  // ---- lending, once you are out of debt: three minutes of income to someone who asks, up to three loans out ----
  // The riskier the borrower, the more they promise. A loan that is not repaid waits for you to send your own collector, who brings back a quarter to three quarters of it.
  var BORROWERS = [
    { id: 'safe', back: 1.5, secs: 180, fail: 0.05, who: ['A baker', 'A schoolteacher', 'A dentist'] },
    { id: 'fair', back: 2, secs: 240, fail: 0.25, who: ['A café owner', 'A cab driver', 'A builder'] },
    { id: 'wild', back: 3.5, secs: 300, fail: 0.5, who: ['A gambler', 'A club promoter', 'A man with a sure thing'] },
  ];
  var LEND_SLOTS = 3, ASK_WAIT = 45;
  function borrower(id) { return BORROWERS.filter(function (k) { return k.id === id; })[0]; }
  function makeAsk(s, rnd) {
    var k = BORROWERS[Math.floor(rnd() * BORROWERS.length) % BORROWERS.length], amount = Math.max(1000, Math.floor(180 * income(s)));
    return { kind: k.id, who: k.who[Math.floor(rnd() * k.who.length) % k.who.length], amount: amount, back: Math.floor(amount * k.back), secs: k.secs };
  }
  function lend(s, now) {
    var a = s.ask;
    if (!a || a.amount > s.cash || s.lent.length >= slots(s)) return false;
    s.cash -= a.amount;
    s.lent.push({ kind: a.kind, who: a.who, amount: a.amount, back: a.back, due: now + a.secs * 1000, bad: false });
    s.ask = null; s.askAt = now + ASK_WAIT * 1000;
    return true;
  }
  function slots(s) { return LEND_SLOTS + (has(s, 'exchange') ? 1 : 0); }
  function pass(s, now) {
    if (!s.ask) return false;
    s.ask = null; s.askAt = now + ASK_WAIT * 1000;
    return true;
  }
  function collect(s, i, rnd) {
    var l = s.lent[i];
    if (!l || !l.bad) return 0;
    var got = Math.floor(l.amount * (0.25 + 0.5 * (rnd || Math.random)()));
    s.cash += got;
    s.lent.splice(i, 1);
    entry(s, 'Your collector called on ' + l.who.charAt(0).toLowerCase() + l.who.slice(1), '+' + money(got));
    return got;
  }
  // Loans that fell due are repaid or not, and the next person asks when there is room.
  function lending(s, now, rnd) {
    var out = [];
    s.lent.forEach(function (l) {
      if (l.bad || now < l.due) return;
      if (rnd() < borrower(l.kind).fail) {
        l.bad = true;
        entry(s, l.who + ' has not paid you back', '', true);
        out.push({ type: 'default', who: l.who });
      } else {
        s.cash += l.amount; gain(s, l.back - l.amount); l.done = true; // only the profit counts as earned
        entry(s, l.who + ' paid you back', '+' + money(l.back));
        out.push({ type: 'repaid', who: l.who, amount: l.back });
      }
    });
    s.lent = s.lent.filter(function (l) { return !l.done; });
    if (clear(s) && !s.ask && s.lent.length < slots(s) && now >= s.askAt) s.ask = makeAsk(s, rnd);
    return out;
  }

  // ---- the collector's wagers: a task against the clock, staked on the debt ----
  function wait(s) { return OFFER_WAIT * T(s).wait; }
  function stakeFor(s) {
    var mins = income(s) * 60;
    // out of debt the stake is a minute of income in cash, and never more than you hold: a loss can always be paid in full
    var m = T(s).stake * (has(s, 'racecourse') ? 2 : 1);
    return Math.ceil(clear(s) ? Math.max(1, Math.min(Math.max(mins, 1000) * m, s.cash)) : 0.01 * owes(s) * m); // in debt: 1% of it, so a keen player trims the debt without erasing it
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
      if (won) { s.stats.won++; if (onDebt) { moved = Math.min(moved, owes(s)); cut(s, moved); } else gain(s, moved); }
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
  function repMult(s) { return REP_K * T(s).rep * Pl(s).rep * (has(s, 'observatory') ? 1.5 : 1); }
  function repRaw(s) { return repMult(s) * Math.log10(1 + s.runEarned / (BASE_DEBT * unit(s))) + 1e-9; }
  function repGain(s) { return clear(s) ? Math.floor(repRaw(s)) : 0; }
  // Selling a venture run somewhere new, or on terms not tried before, pays extra once. Home and standard terms do not count.
  function firstRep(s) { return (s.place !== 'home' && !s.firsts[s.place] ? FIRST_REP : 0) + (s.terms !== 'standard' && !s.firsts[s.terms] ? FIRST_REP : 0); }
  // `at` is the place the next venture would be run in.
  function nextDebt(s, at) { return BASE_DEBT * scaleAt(s.run + 1) * place(at).owe; }
  function nextCash(s, at) { return has(s, 'station') ? 0.01 * nextDebt(s, at) : 0; }
  // What this venture must have earned for the next point of reputation.
  function nextRepAt(s) { return BASE_DEBT * unit(s) * (Math.pow(10, (Math.floor(repRaw(s)) + 1) / repMult(s)) - 1); }
  // The terms written out line by line for the venture that would follow this one. `diff` marks a line that departs from standard terms.
  function termSheet(s, t, at) {
    var debt = nextDebt(s, at), secs = OFFER_WAIT * t.wait, o = TERMS[0];
    function pct(x) { return Math.round(Math.abs(x) * 100) + '%'; }
    function vs(x) { return x === 1 ? 'The usual' : x === 2 ? 'Double' : x === 3 ? 'Triple' : pct(x - 1) + (x > 1 ? ' more' : ' less'); }
    return [
      ['Interest', pct(RATE * t.interest) + ' an hour', t.interest !== o.interest],
      ['On the whole debt', money(debt * RATE * t.interest) + ' an hour', t.interest !== o.interest],
      ['Each repayment adds', pct(t.repay) + ' to earnings', t.repay !== o.repay],
      ['Lenders', t.shark ? 'Shark adds ' + pct(loanFee(s)) : 'Nobody lends', t.shark !== o.shark],
      ['Prices', vs(t.cost), t.cost !== o.cost],
      ['The collector calls', 'Every ' + (secs < 60 ? secs + ' seconds' : secs / 60 + ' minutes'), t.wait !== o.wait],
      ['His first stake', money(0.01 * debt * t.stake * (has(s, 'racecourse') ? 2 : 1)), t.stake !== o.stake],
      ['A shift pays', vs(t.tap), t.tap !== o.tap],
      ['Businesses earn', vs(t.income), t.income !== o.income],
      ['Reputation at the end', vs(t.rep), t.rep !== o.rep],
    ].map(function (r) { return { label: r[0], value: r[1], diff: r[2] }; });
  }
  var PAST_MAX = 12;
  function sell(s, now, terms, at) {
    var got = repGain(s), offered = placesOffered(s), next = TERMS.filter(function (t) { return t.id === terms; })[0] || TERMS[0];
    if (got < 1) return false;
    got += firstRep(s); s.firsts[s.place] = true; s.firsts[s.terms] = true;
    s.rep += got; s.repAll += got;
    s.run++;
    s.place = offered.indexOf(at) >= 0 ? at : 'home';
    s.past = s.past.concat(s.terms).slice(-PAST_MAX); s.shut = {}; // the terms each venture was run on: the town puts up a monument for each
    s.cash = seedCash(s); s.runEarned = 0; s.owned = {}; s.mgr = {}; s.tap = 0; s.paid = 0; s.terms = next.id;
    s.debt = BASE_DEBT * unit(s);
    entry(s, 'Sold up: no. ' + (s.run + 1) + ' begins' + (s.place === 'home' ? '' : ' in ' + Pl(s).name.charAt(0).toLowerCase() + Pl(s).name.slice(1)), '+' + got + ' reputation');
    s.sharkAt = 0; s.offer = null; s.wager = null; s.offerAt = now + wait(s) * 1000;
    s.shark = 0; s.family = 0; s.familyOff = false; s.trust = 0; s.refi = 0; s.mort = {}; s.lent = []; s.ask = null; s.askAt = now;
    return true;
  }

  // Moves the clock to `now`: pays what the businesses earned, charges interest, settles wagers. Also covers time with the game closed.
  function advance(s, now, rnd) {
    var gap = Math.max(0, (now - s.at) / 1000), cap = awayCap(s);
    var secs = Math.min(gap, cap) + AWAY_LATER * Math.max(0, gap - cap); // seconds of earnings this stretch is worth
    var away = gap >= 60, voided = false;
    var got = income(s) * secs, from = s.at, events = [];
    // with the game closed the bank charges no more than the usual rate, whatever the terms: hard money is for when you are watching
    var hourly = away ? Math.min(rate(s), RATE) : rate(s);
    var bank = charging(s) ? s.debt * (Math.exp(hourly * secs / 3600) - 1) : 0, shark = s.shark * (Math.exp(SHARK_RATE * secs / 3600) - 1);
    var charged = bank + shark;
    if (away && charged > got) { bank *= got / charged; shark *= got / charged; charged = got; } // time away never costs more than it earned
    gain(s, got);
    s.debt += bank; s.shark += shark;
    // the shark, overdue: a quarter of what the businesses earn, half of it off what you owe him
    if (s.shark > 0 && from >= s.sharkDue) { var take = Math.min(GARNISH * got, 2 * s.shark); s.cash -= take; cut(s, take / 2, 'shark'); }
    // deadlines do not run while the game is closed
    if (away) { s.sharkDue += now - from; s.familyDue += now - from; Object.keys(s.mort).forEach(function (id) { s.mort[id].due += now - from; }); }
    s.stats.interest += charged;
    s.stats.secs += secs;
    s.at = now;
    // a wager that ran out while the game was closed is called off, not lost
    if (away) {
      entry(s, 'Away for ' + span(gap) + ': the businesses earned', '+' + money(got));
      if (charged >= 1) entry(s, 'Interest while away', '+' + money(charged), true);
    }
    if (away && s.wager && now >= s.wager.until && progress(s) < s.wager.target) {
      s.wager = null; s.offerAt = now; voided = true;
      entry(s, 'Wager called off while you were away');
    }
    if (s.family > 0 && !s.familyOff && now >= s.familyDue) {
      s.familyOff = true;
      entry(s, 'Family will not lend again in this venture', '', true);
      events.push({ type: 'cutoff' });
    }
    Object.keys(s.mort).forEach(function (id) {
      if (now < s.mort[id].due) return;
      var lost = Math.ceil(owned(s, id) / 2);
      s.shut[id] = Math.max(s.shut[id] || 0, owned(s, id)); // the town keeps the lots boarded up until you own this many again
      s.owned[id] = owned(s, id) - lost;
      delete s.mort[id];
      entry(s, 'Repossessed: ' + lost + ' ' + (lost === 1 ? find(id).name.toLowerCase() : find(id).plural), '', true);
      events.push({ type: 'seized', id: id, n: lost });
    });
    events = events.concat(lending(s, now, rnd || Math.random));
    return { secs: secs, gap: gap, gain: got, interest: charged, wager: settle(s, now, rnd), voided: voided, events: events };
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
    s.run = Math.floor(num(d.run, 1e6));
    if (TERMS.some(function (t) { return t.id === d.terms; })) s.terms = d.terms;
    if (PLACES.some(function (p) { return p.id === d.place; })) s.place = d.place;
    LANDMARKS.forEach(function (m) { if (d.marks && d.marks[m.id] === true) s.marks[m.id] = true; });
    PLACES.concat(TERMS).forEach(function (x) { if (d.firsts && d.firsts[x.id] === true) s.firsts[x.id] = true; });
    BUSINESSES.forEach(function (b) { var k = d.mgr && d.mgr[b.id]; if (k === 'f' || k === 'b') s.mgr[b.id] = k; });
    s.rep = Math.floor(num(d.rep, 1e9));
    // saves from before reputation was reined in, twice: what they hold is recounted the new way (337 became 61, 61 becomes 26)
    var v = typeof d.v === 'number' ? d.v : 1;
    if (v < 2) s.rep = Math.floor(2 * Math.cbrt(s.rep * s.rep / 4) + 1e-9);
    if (v < 3) s.rep = Math.floor(REP_K * Math.log10(1 + Math.pow(s.rep / 2, 3)) + 1e-9);
    // saves from before landmarks: perks are gone, and what was spent on them (level n cost 2n) is handed back
    if (v < 4) ['seed', 'away', 'credit', 'nerve'].forEach(function (id) { var l = Math.floor(num(d.perks && d.perks[id], 4)); s.rep += l * (l + 1); });
    s.repAll = v >= 4 ? Math.max(s.rep, Math.floor(num(d.repAll, 1e9))) : s.rep;
    BUSINESSES.forEach(function (b) { var n = Math.floor(num(d.owned && d.owned[b.id], 5000)); if (n) s.owned[b.id] = n; });
    // saves from before interest had no debt: it was the instalments still to pay
    s.debt = d.debt === undefined ? INSTALMENTS.slice(s.paid).reduce(function (a, b) { return a + b; }, 0) : num(d.debt, 1e300);
    s.shark = num(d.shark, 1e300); s.sharkDue = num(d.sharkDue, now + SHARK_DUE * 1000);
    s.family = num(d.family, 1e300); s.familyDue = num(d.familyDue, now + FAMILY_SECS * 1000); s.familyOff = d.familyOff === true;
    s.trust = Math.floor(num(d.trust, TRUST_MAX)); s.refi = Math.floor(num(d.refi, PAYMENTS));
    BUSINESSES.forEach(function (b) {
      var m = d.mort && d.mort[b.id];
      if (m && typeof m === 'object' && num(m.owe, 1e300) && s.owned[b.id]) s.mort[b.id] = { owe: num(m.owe, 1e300), due: num(m.due, now + MORT_SECS * 1000) };
    });
    BUSINESSES.forEach(function (b) { var n = Math.floor(num(d.shut && d.shut[b.id], 5000)); if (n > owned(s, b.id)) s.shut[b.id] = n; });
    // ventures sold before the town kept count are taken as run on standard terms
    var past = (Array.isArray(d.past) ? d.past : []).filter(function (id) { return TERMS.some(function (t) { return t.id === id; }); });
    while (past.length < s.run) past.unshift('standard');
    s.past = past.slice(-Math.min(PAST_MAX, s.run));
    var loan = function (l, out) {
      if (!l || typeof l !== 'object' || !borrower(l.kind) || typeof l.who !== 'string' || !num(l.amount, 1e300)) return null;
      var r = { kind: l.kind, who: l.who.slice(0, 40), amount: num(l.amount, 1e300), back: num(l.back, 1e300) };
      if (out) { r.due = num(l.due, now + 300000); r.bad = l.bad === true; } else r.secs = num(l.secs, 3600) || 180;
      return r;
    };
    if (Array.isArray(d.lent)) s.lent = d.lent.slice(0, 50).map(function (l) { return loan(l, true); }).filter(Boolean).slice(0, slots(s));
    s.ask = loan(d.ask, false);
    s.askAt = num(d.askAt, now + ASK_WAIT * 1000);
    if (!s.debt || clear(s)) s.paid = PAYMENTS;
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
    BASE_DEBT: BASE_DEBT, PAYMENTS: PAYMENTS, BUSINESSES: BUSINESSES, AWAY_CAP: AWAY_CAP, AWAY_LATER: AWAY_LATER, FIRST_REP: FIRST_REP, firstRep: firstRep, SHARK_FEE: SHARK_FEE, REP_BONUS: REP_BONUS,
    TERMS: TERMS, venture: T, PLACES: PLACES, place: place, at: Pl, placesOffered: placesOffered, LANDMARKS: LANDMARKS, has: has, finished: finished, buyMark: buyMark, seedCash: seedCash, awayCap: awayCap, loanFee: loanFee,
    managerAt: managerAt, managerCost: managerCost, slots: slots, hire: hire, price: price, afford: afford,
    newState: newState, owned: owned, clear: clear, bonus: bonus, nextMilestone: nextMilestone, businessIncome: businessIncome,
    income: income, tapValue: tapValue, tapCost: tapCost, interest: interest, cost: cost, maxBuy: maxBuy, find: find,
    buy: buy, train: train, tap: tap, instalment: instalment, payment: payment, payable: payable, pay: pay, loanAmount: loanAmount, sharkWait: sharkWait,
    borrow: borrow, makeOffer: makeOffer, terms: terms, tempo: tempo, progress: progress, accept: accept, decline: decline, settle: settle,
    owes: owes, payShark: payShark, garnishing: garnishing, refiLeft: refiLeft, refinance: refinance, REFI_FEE: REFI_FEE, SHARK_RATE: SHARK_RATE,
    familyAmount: familyAmount, askFamily: askFamily, payFamily: payFamily, mortgageCash: mortgageCash, mortgage: mortgage, redeem: redeem, MORT_BACK: MORT_BACK,
    BORROWERS: BORROWERS, LEND_SLOTS: LEND_SLOTS, makeAsk: makeAsk, lend: lend, pass: pass, collect: collect,
    gain: gain, repGain: repGain, nextDebt: nextDebt, nextCash: nextCash, nextRepAt: nextRepAt, termSheet: termSheet, sell: sell, span: span, advance: advance, save: save, load: load, money: money,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
}(this));
