// The screen: draws the state from game.js and turns taps into its actions.
(function () {
  var G = window.Game;
  var KEY = 'outofthered.save';
  var $ = function (id) { return document.getElementById(id); };
  var stored = null;
  try { stored = localStorage.getItem(KEY); } catch (e) { /* private mode: play without saving */ }
  var s = G.load(stored, Date.now());
  var qty = '1';

  function persist() { try { localStorage.setItem(KEY, G.save(s)); } catch (e) { /* storage full or blocked */ } }
  // Writes only when the text changed, so the 60-a-second redraw costs nothing when numbers stand still.
  function put(el, text) { if (el.textContent !== text) el.textContent = text; }
  function span(secs) {
    var m = Math.round(secs / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
  }

  // ---- built once ----
  var stamps = [];
  for (var i = 0; i < G.PAYMENTS; i++) stamps.push($('stamps').appendChild(document.createElement('li')));
  var rows = [{ id: 'train', name: 'Training' }].concat(G.BUSINESSES).map(function (b) {
    var li = document.createElement('li');
    li.className = 'row';
    li.innerHTML = '<div class="row-main"><h3></h3><p class="row-sub"></p></div>' +
      '<button class="buy" type="button"><span class="buy-n"></span><span class="buy-cost"></span></button>';
    $('list').appendChild(li);
    var r = { b: b, li: li, title: li.querySelector('h3'), sub: li.querySelector('.row-sub'), btn: li.querySelector('.buy'),
      n: li.querySelector('.buy-n'), cost: li.querySelector('.buy-cost'), amount: 0 };
    r.btn.addEventListener('click', function () {
      if (b.id === 'train' ? G.train(s) : G.buy(s, b.id, r.amount)) { persist(); draw(); }
    });
    return r;
  });

  // ---- drawn every frame ----
  function draw() {
    var debt = G.debt(s), rate = G.income(s), clear = debt === 0;
    put($('headline-label'), clear ? 'In the black' : 'You owe');
    put($('headline'), clear ? G.money(s.cash) : G.money(-debt));
    $('headline').classList.toggle('clear', clear);
    put($('cash-label'), clear ? 'Earned in all' : 'Cash');
    put($('cash'), G.money(clear ? s.earned : s.cash));
    put($('rate'), G.money(rate, true));
    put($('work-pay'), '+' + G.money(G.tapValue(s), true) + ' a tap');

    stamps.forEach(function (li, i) { li.classList.toggle('paid', i < s.paid); });
    var pay = $('pay'), short = G.payment(s) - s.cash;
    pay.hidden = clear;
    pay.disabled = short > 0;
    put(pay, short > 0 ? 'Need ' + G.money(Math.ceil(short)) + ' more' : 'Pay ' + G.money(G.payment(s)));
    put($('pay-note'), clear ? 'Debt cleared. Everything you earn is doubled.'
      : 'Each repayment adds 10% to everything you earn. Clear the debt and it all doubles.');

    var top = -1; // the last business owned; the next two are shown as what to aim for
    G.BUSINESSES.forEach(function (b, i) { if (G.owned(s, b.id)) top = i; });
    rows.forEach(function (r, i) {
      var b = r.b;
      if (b.id === 'train') {
        put(r.title, 'Training · level ' + s.tap);
        put(r.sub, 'The next level doubles what a shift pays.');
        put(r.n, 'Train');
        put(r.cost, G.money(G.tapCost(s)));
        r.btn.disabled = G.tapCost(s) > s.cash;
        return;
      }
      r.li.hidden = i - 1 > top + 2;
      if (r.li.hidden) return;
      var have = G.owned(s, b.id), next = G.nextMilestone(have);
      var most = G.maxBuy(b, have, s.cash);
      r.amount = qty === 'max' ? Math.max(1, most) : +qty;
      r.title.innerHTML = b.name + (have ? '<span class="count">×' + have + '</span>' : '');
      put(r.sub, have ? G.money(G.businessIncome(s, b), true) + ' a second' + (next ? ' · doubles at ' + next : '')
        : G.money(b.income * G.bonus(s), true) + ' a second each');
      put(r.n, 'Buy ' + r.amount);
      put(r.cost, G.money(G.cost(b, have, r.amount)));
      r.btn.disabled = most < r.amount;
    });
  }

  // ---- actions ----
  $('pay').addEventListener('click', function () {
    if (!G.pay(s)) return;
    stamps[s.paid - 1].classList.add('fresh');
    persist();
    draw();
  });
  $('qty').addEventListener('click', function (e) {
    var n = e.target.getAttribute('data-n');
    if (!n) return;
    qty = n;
    [].forEach.call($('qty').children, function (b) { b.setAttribute('aria-pressed', String(b === e.target)); });
    draw();
  });
  $('reset').addEventListener('click', function () {
    if (!confirm('Start over? This wipes your progress and puts you back ' + G.money(G.DEBT) + ' in debt.')) return;
    s = G.newState(Date.now());
    persist();
    $('away').hidden = true;
    draw();
  });
  $('away').addEventListener('click', function () { $('away').hidden = true; });

  var work = $('work');
  function shift(x) {
    var v = G.tap(s), f = document.createElement('span');
    f.textContent = '+' + G.money(v, true);
    f.style.left = Math.max(0, Math.min(x - 20, work.offsetWidth - 70)) + 'px';
    f.addEventListener('animationend', function () { f.remove(); });
    var box = $('floaters');
    if (box.children.length < 24) box.appendChild(f);
    draw();
  }
  // pointerdown, not click: every finger counts and there is no wait for the finger to lift.
  work.addEventListener('pointerdown', function (e) {
    work.classList.add('down');
    shift(e.clientX - work.getBoundingClientRect().left);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
    work.addEventListener(t, function () { work.classList.remove('down'); });
  });
  work.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) shift(work.offsetWidth / 2); });
  work.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---- time ----
  function frame() {
    var r = G.advance(s, Date.now());
    if (r.secs >= 60 && r.gain > 0) {
      $('away').innerHTML = 'While you were away for ' + span(r.secs) + ', your businesses earned <b>' + G.money(r.gain) + '</b>.' +
        (r.secs >= G.AWAY_CAP ? ' They keep earning for 8 hours at most.' : '');
      $('away').hidden = false;
    }
    draw();
    requestAnimationFrame(frame);
  }
  setInterval(persist, 5000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); });
  window.addEventListener('pagehide', persist);
  frame();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}());
