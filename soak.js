// Soak test: random players (habits, terms, places, creditors) play for months while every step is checked for nonsense.
// Run: node soak.js <minutes> <seed>. Prints what broke and a summary of how the ventures went.
var play = require('./sim.js'), G = require('./game.js');
var mins = +process.argv[2] || 1, seed0 = +process.argv[3] || 1, end = Date.now() + mins * 60000;
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
var bad = {}, nbad = 0, runs = 0, vent = [], towns = [], steps = 0;
// key order and businesses owned zero times are allowed to differ
function canon(x) { return JSON.stringify(x, function (k, v) { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; var o = {}; Object.keys(v).sort().forEach(function (i) { if (v[i] !== 0) o[i] = v[i]; }); return o; }); }
function fail(msg, cfg) { nbad++; if (!bad[msg]) bad[msg] = { n: 0, cfg: cfg }; bad[msg].n++; }
var DAYS = [null, [[10, 300], [10, 300], [10, 810]], [[20, 240], [20, 240], [30, 890]], [[45, 120], [45, 120], [45, 180], [60, 825]], [[15, 1425]], [[5, 60], [5, 2800]], [[30, 10050]]];
for (var n = 0; Date.now() < end; n++) {
  var r = rng(seed0 * 1000 + n), pick = function (a) { return a[Math.floor(r() * a.length)]; };
  var cfg = { seed: seed0 * 1000 + n, ventures: 400, until: 150 * 86400, tapMins: pick([0.5, 5, 10, 1e9]), day: pick(DAYS), wager: pick([0, 3, 5]), shark: pick([null, 'repay', 'buyout']), family: r() < 0.5, mortgage: r() < 0.5,
    lend: pick([null, 'all', 'safe', 'fair', 'wild']), stay: pick([0, 0, 60, 360, 1440]), marks: r() < 0.8, place: pick(['home', 'last', undefined].concat(G.PLACES.map(function (p) { return p.id; }))), terms: [] };
  if (!cfg.day) cfg.until = 3 * 86400; // never closes the game: three days straight is plenty
  var mixTerms = r() < 0.6, one = pick(G.TERMS).id;
  for (var i = 0; i < 400; i++) cfg.terms.push(mixTerms ? pick(G.TERMS).id : one);
  var last = { run: 0, repAll: 0, earned: 0 }, name = JSON.stringify({ day: cfg.day, tap: cfg.tapMins, wager: cfg.wager, shark: cfg.shark, family: cfg.family, mort: cfg.mortgage, lend: cfg.lend, stay: cfg.stay, place: cfg.place, terms: mixTerms ? 'mixed' : one, seed: cfg.seed });
  cfg.check = function (s, now, res, what) {
    steps++;
    var f = function (m) { fail(m, name); }, fin = function (k, v) { if (typeof v !== 'number' || !isFinite(v)) f(k + ' is not a number'); else if (v < -1e-6 * Math.max(1, Math.abs(s.earned))) f(k + ' is negative'); };
    ['cash', 'earned', 'runEarned', 'debt', 'shark', 'family', 'rep', 'repAll', 'paid', 'tap', 'run', 'trust', 'refi'].forEach(function (k) { fin(k, s[k]); });
    fin('income', G.income(s)); fin('tapValue', G.tapValue(s));
    if (s.rep > s.repAll) f('more reputation to spend than ever earned');
    if (s.rep % 1 || s.repAll % 1) f('reputation is not whole');
    if (s.earned < last.earned - 1e-6 * last.earned) f('lifetime earnings went down');
    if (s.repAll < last.repAll) f('lifetime reputation went down');
    if (s.run < last.run || s.run > last.run + 1) f('venture number jumped');
    if (s.paid > G.PAYMENTS) f('more repayments than there are');
    if (s.log.length > 5) f('journal too long');
    if (s.lent.length > G.slots(s)) f('more loans out than slots');
    if (!G.clear(s) && s.lent.length && !s.debt && !s.shark && !s.family) f('lending while in debt');
    G.BUSINESSES.forEach(function (b) { var o = G.owned(s, b.id), p = G.price(s, b, 1); if (o < 0 || o % 1) f('owns a broken number of ' + b.id); if (!(p > 0) || !isFinite(p)) f('price of ' + b.id + ' is broken'); });
    if (res) {
      if (!isFinite(res.gain) || res.gain < 0) f('advance paid a broken amount');
      if (res.gap >= 60 && res.interest > res.gain * (1 + 1e-9) + 1e-9) f('time away cost more than it earned');
      if (res.secs > res.gap + 1e-9) f('counted more time than passed');
    }
    if (what === 'sold' || (res && res.gap >= 60)) { // the save survives a round trip
      var t = G.save(s), back = G.save(G.load(t, s.at));
      if (back !== t) { var a = JSON.parse(t), b = JSON.parse(back), k = Object.keys(a).filter(function (x) { return canon(a[x]) !== canon(b[x]); }); if (k.length) f('save changes when loaded: ' + k.join(',')); }
    }
    if (what === 'sold') { if (s.repAll <= last.repAll) f('sold for no reputation'); if (!(s.debt > 0)) f('new venture without a debt'); }
    last.run = s.run; last.repAll = s.repAll; last.earned = s.earned;
  };
  var out;
  try { out = play(cfg); } catch (e) { fail('crashed: ' + e.message, name); continue; }
  runs++;
  out.forEach(function (v, i) { vent.push({ n: i + 1, terms: v.terms, place: v.place, played: v.played, clear: v.clear, rep: v.rep, won: v.won, lost: v.lost, seized: v.seized, bad: v.lentBad, lent: v.lentOut, day: !!cfg.day, cfg: name }); });
  if (cfg.marks && cfg.day) towns.push({ day: out.done ? Math.ceil(out.done / 86400) : null, marks: out.marks, ventures: out.length, cfg: name });
}
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : NaN; }
function q(a, p) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN; }
function m(x) { return isNaN(x) ? '-' : Math.round(x / 60) + 'm'; }
function table(title, key) {
  console.log('\n' + title + ': ventures, never cleared, minutes of play to clear (median / slowest tenth), reputation (median)');
  var g = {}; vent.forEach(function (v) { var k = key(v); if (k !== null) (g[k] = g[k] || []).push(v); });
  Object.keys(g).forEach(function (k) { var ok = g[k].filter(function (v) { return v.played !== null; });
    console.log('  ' + (k + '                ').slice(0, 16) + String(g[k].length).padStart(6) + String(g[k].length - ok.length).padStart(6) + ('   ' + m(med(ok.map(function (v) { return v.played; }))) + ' / ' + m(q(ok.map(function (v) { return v.played; }), 0.9))).padEnd(20) + ' +' + med(ok.map(function (v) { return v.rep; }))); });
}
console.log('SOAK seed ' + seed0 + ': ' + runs + ' players, ' + vent.length + ' ventures, ' + steps + ' steps checked, ' + nbad + ' failed checks');
Object.keys(bad).forEach(function (k) { console.log('  FAILED ' + bad[k].n + 'x: ' + k + '\n     first seen with ' + bad[k].cfg); });
table('By terms (venture 2 on)', function (v) { return v.n > 1 ? v.terms : null; });
table('By place (venture 2 on)', function (v) { return v.n > 1 ? v.place : null; });
table('By venture number', function (v) { return v.n <= 6 ? 'no. ' + v.n : v.n <= 15 ? 'no. 07-15' : v.n <= 30 ? 'no. 16-30' : 'no. 31+'; });
var w = vent.reduce(function (a, v) { a.won += v.won; a.lost += v.lost; a.seized += v.seized; a.lent += v.lent; a.bad += v.bad; return a; }, { won: 0, lost: 0, seized: 0, lent: 0, bad: 0 });
console.log('\nWagers won ' + w.won + ', lost ' + w.lost + '. Repossessions ' + w.seized + '. Loans made ' + w.lent + ', not repaid ' + w.bad + '.');
var fin = towns.filter(function (t) { return t.day; });
console.log('Players who build landmarks and close the game between sessions: ' + towns.length + ', town finished within 150 days: ' + fin.length + ' (day: fastest ' + q(fin.map(function (t) { return t.day; }), 0) + ', median ' + med(fin.map(function (t) { return t.day; })) + ', slowest ' + q(fin.map(function (t) { return t.day; }), 1) + ')');
towns.filter(function (t) { return !t.day; }).slice(0, 6).forEach(function (t) { console.log('  not finished: ' + t.marks + ' landmarks, ' + t.ventures + ' ventures, ' + t.cfg); });
var stuck = vent.filter(function (v) { return v.played === null; });
stuck.slice(0, 6).forEach(function (v) { console.log('  never cleared: venture ' + v.n + ' on ' + v.terms + ' in ' + v.place + ', ' + v.cfg); });
