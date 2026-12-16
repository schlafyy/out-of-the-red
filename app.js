// The screen: draws the state from game.js and turns taps into its actions.
(function () {
  var G = window.Game;
  var P = window.Portal || null; // the CrazyGames build (portal/crazygames.js): its save store and ads. Null on the phone.
  var KEY = 'outofthered.save';
  var $ = function (id) { return document.getElementById(id); };
  var stored = null;
  try { stored = (P && P.store || localStorage).getItem(KEY); } catch (e) { /* private mode: play without saving */ }
  var s = G.load(stored, Date.now());
  var qty = '1';
  var wasClear = G.clear(s);
  var hint = false, ledgerSeen = false, noteTimer;
  var lastDebt = G.owes(s), countdown = null, journalKey = '';
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function persist() {
    try {
      (P && P.store || localStorage).setItem(KEY, G.save(s));
      if (plogDirty) { localStorage.setItem(LOGKEY, plog.join('\n')); plogDirty = false; }
    } catch (e) { /* storage full or blocked */ }
  }
  // Writes only when the text changed, so the 60-a-second redraw costs nothing when numbers stand still.
  function put(el, text) { if (el.textContent !== text) el.textContent = text; }
  function show(el, on) { if (el.hidden === on) el.hidden = !on; }
  function span(secs) {
    var m = Math.round(secs / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
  }
  function clock(secs) { secs = Math.max(0, Math.ceil(secs)); return Math.floor(secs / 60) + ':' + ('0' + secs % 60).slice(-2); }
  // One message at a time under the header: kind is '', 'won' or 'lost'. It leaves on its own or when tapped.
  function note(html, kind, secs) {
    $('note').innerHTML = html;
    $('note').className = 'away ' + (kind || '');
    $('note').hidden = false;
    hint = false;
    clearTimeout(noteTimer);
    if (secs !== 0) noteTimer = setTimeout(function () { $('note').hidden = true; }, (secs || 7) * 1000);
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function compact(n) { return '$' + (n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : +(n / 1e3).toFixed(1) + 'K'); }


  // ---- sound: made in the browser, no audio files. Off with the switch in Ledger. ----
  var audio = null, muted = false;
  try { muted = localStorage.getItem(KEY + '.mute') === '1'; } catch (e) { /* no storage: sound stays on */ }
  // one voice: a tone that fades out; `to` slides the pitch
  function tone(freq, at, dur, vol, type, to) {
    var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  var SOUNDS = {
    tap: function () { tone(520, 0, 0.05, 0.07, 'triangle', 360); },
    buy: function () { tone(1320, 0, 0.07, 0.09, 'triangle'); tone(1760, 0.07, 0.12, 0.09, 'triangle'); },          // a till
    double: function () { tone(1320, 0, 0.07, 0.09, 'triangle'); tone(1760, 0.07, 0.09, 0.09, 'triangle'); tone(2640, 0.16, 0.22, 0.08, 'triangle'); },
    pay: function () { tone(150, 0, 0.16, 0.5, 'sine', 50); tone(90, 0.01, 0.2, 0.35, 'square', 45); },               // a rubber stamp coming down
    borrow: function () { tone(440, 0, 0.1, 0.1, 'triangle'); tone(330, 0.1, 0.18, 0.1, 'triangle'); },
    won: function () { tone(660, 0, 0.1, 0.1, 'triangle'); tone(880, 0.1, 0.1, 0.1, 'triangle'); tone(1100, 0.2, 0.25, 0.1, 'triangle'); },
    lost: function () { tone(330, 0, 0.18, 0.12, 'triangle'); tone(247, 0.18, 0.35, 0.12, 'triangle'); },
    clear: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.13, i === 3 ? 0.7 : 0.16, 0.12, 'triangle'); }); },
  };
  function play(name) {
    if (muted || (P && P.quiet())) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!audio && AC) audio = new AC();
      if (!audio) return;
      if (audio.state === 'suspended') audio.resume(); // phones only allow sound after a touch
      SOUNDS[name]();
    } catch (e) { /* no sound is fine */ }
  }

  // ---- a small ink drawing for each line of the ledger ----
  var ICONS = {
    train: '<circle cx="16" cy="18" r="9"/><path d="M16 18v-5M13 4h6M16 4v5M23 10l1.5-1.5"/>',
    papers: '<path d="M6 7h15v17a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3z"/><path d="M21 12h5v12a3 3 0 0 1-2 2.8"/><path d="M10 12h7M10 16h7M10 20h4"/>',
    carwash: '<path d="M4 22v-4.5l2.5-1 2.5-5.5h12l3.5 5.5 3 1V22z"/><path d="M9 16.500h13"/><circle class="w" cx="10" cy="22.5" r="2.5"/><circle class="w" cx="22" cy="22.5" r="2.5"/><path d="M11 4.500v2M16 3.500v3M21 4.500v2"/>',
    cart: '<path d="M5 12l3-6h16l3 6z"/><path d="M7 12v10h18V12M7 17h18"/><circle class="w" cx="11" cy="25" r="2.5"/><circle class="w" cx="21" cy="25" r="2.5"/>',
    laundry: '<rect x="7" y="4" width="18" height="24" rx="2"/><circle cx="16" cy="18" r="5.5"/><path d="M10 8h4M20 8h2M12.5 18.500c1.2-1 2.3-1 3.5 0s2.3 1 3.5 0"/>',
    shop: '<path d="M5 13l2-7h18l2 7"/><path d="M5 13a2.750 2.750 0 0 0 5.5 0 2.750 2.750 0 0 0 5.5 0 2.750 2.750 0 0 0 5.5 0 2.750 2.750 0 0 0 5.5 0"/><path d="M7 16.500V27h18V16.500M13 27v-6.500h6V27"/>',
    garage: '<path d="M4 14l12-8 12 8"/><path d="M7 12.500V27h18V12.500M11 27v-9h10v9M11 21h10M11 24h10"/>',
    flats: '<path d="M9 28V5h14v23M5 28h22"/><path d="M13 9h2M17 9h2M13 13h2M17 13h2M13 17h2M17 17h2M13 21h2M17 21h2M14.5 28v-3h3v3"/>',
    studio: '<rect x="4" y="6" width="24" height="16" rx="2"/><path d="M12 27h8M16 22v5M13 11l-3 3 3 3M19 11l3 3-3 3"/>',
    ships: '<path d="M4 20h24l-3 6H7z"/><path d="M9 20v-6h14v6M13 14V9h6v5M16 9V5"/>',
    bank: '<path d="M4 12l12-7 12 7z"/><path d="M7 12v11M12.3 12v11M19.7 12v11M25 12v11M4 27h24M5.5 23h21"/>',
    chips: '<rect x="9" y="9" width="14" height="14" rx="1.5"/><rect x="13" y="13" width="6" height="6"/><path d="M13 9V5M19 9V5M13 27v-4M19 27v-4M9 13H5M9 19H5M27 13h-4M27 19h-4"/>',
    rockets: '<path d="M16 4c4 3 5.5 8 5 14H11c-.5-6 1-11 5-14z"/><circle cx="16" cy="12" r="2"/><path d="M11 16l-4 5h4.5M21 16l4 5h-4.5M13.5 22l2.5 5 2.5-5"/>',
  };

  // ---- play log, for balancing: a line a minute of play plus one per decision. Kept on this device; copied out by hand in Ledger. ----
  var LOGKEY = KEY + '.playlog', LOG_LINES = 1500, plog = [], plogDirty = false, lastSnap = s.stats.secs;
  try { plog = (localStorage.getItem(LOGKEY) || '').split('\n').filter(Boolean).slice(-LOG_LINES); } catch (e) { /* no storage: log this visit only */ }
  function rec(line) {
    plog.push(line);
    if (plog.length > LOG_LINES) plog.splice(0, plog.length - LOG_LINES);
    plogDirty = true;
  }
  function ev(type, detail) { rec('e,' + Math.round(s.stats.secs) + ',' + type + (detail === undefined ? '' : ',' + detail)); }
  var r3 = function (n) { return +n.toPrecision(4); };
  function snap() {
    lastSnap = s.stats.secs;
    rec(['s', Math.round(s.stats.secs), r3(s.cash), r3(G.owes(s)), r3(G.income(s)), r3(G.tapValue(s)), s.paid, s.stats.taps, s.tap, s.run, s.rep,
      s.stats.won, s.stats.lost, s.stats.loans, G.BUSINESSES.map(function (b) { return G.owned(s, b.id); }).join('/'),
      r3(s.debt), r3(s.shark), r3(s.family), Object.keys(s.mort).length, s.lent.length].join(','));
  }
  function playLog() {
    return ['# Out of the Red play log. Times are seconds played.',
      '# s,time,cash,debt,income/s,tap value,repayments,taps,training,venture,reputation,wagers won,wagers lost,loans,owned ' + G.BUSINESSES.map(function (b) { return b.id; }).join('/') + ',bank,shark,family,mortgages,loans out',
      '# e,time,event,detail'].concat(plog).join('\n');
  }
  // ---- built once ----
  var stamps = [];
  for (var i = 0; i < G.PAYMENTS; i++) stamps.push($('stamps').appendChild(document.createElement('li')));
  var rows = [{ id: 'train', name: 'Training' }].concat(G.BUSINESSES).map(function (b) {
    var li = document.createElement('li');
    li.className = 'row';
    li.innerHTML = '<svg class="row-icon" viewBox="0 0 32 32" aria-hidden="true">' + ICONS[b.id] + '</svg><div class="row-main"><h3></h3><p class="row-sub"></p></div>' +
      '<button class="buy" type="button"><span class="buy-n"></span><span class="buy-cost"></span></button>' +
      (b.id === 'train' ? '' : '<div class="row-extra" hidden><button class="btn plain mgr" type="button" data-k="f"></button><button class="btn plain mgr" type="button" data-k="b"></button></div>');
    $('list').appendChild(li);
    var r = { b: b, li: li, title: li.querySelector('h3'), sub: li.querySelector('.row-sub'), btn: li.querySelector('.buy'),
      n: li.querySelector('.buy-n'), cost: li.querySelector('.buy-cost'), amount: 0 };
    r.extra = li.querySelector('.row-extra');
    [].forEach.call(li.querySelectorAll('.mgr'), function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-k');
        if (!G.hire(s, b.id, k)) return;
        play('buy');
        ev('hire', b.id + ',' + k);
        persist();
        draw();
      });
    });
    r.btn.addEventListener('click', function () {
      var next = b.id === 'train' ? 0 : G.nextMilestone(G.owned(s, b.id));
      var before = b.id === 'train' ? G.tapValue(s) : G.income(s);
      if (!(b.id === 'train' ? G.train(s) : G.buy(s, b.id, r.amount))) return;
      // what the purchase added, rising off its row
      var up = document.createElement('span');
      up.className = 'gain';
      up.textContent = b.id === 'train' ? '+' + G.money(G.tapValue(s) - before, true) + ' a tap' : '+' + G.money(G.income(s) - before, true) + ' a second';
      up.addEventListener('animationend', function () { up.remove(); });
      li.appendChild(up);
      if (hint) $('note').hidden = true; // the first-run hint has done its job
      ev(b.id === 'train' ? 'train' : 'buy', b.id === 'train' ? s.tap : b.id + ',' + r.amount);
      play(next && G.owned(s, b.id) >= next ? 'double' : 'buy');
      if (next && G.owned(s, b.id) >= next) note('<b>' + G.owned(s, b.id) + ' ' + b.plural + '.</b> They now earn ' + (G.at(s).mile === 3 ? 'triple' : 'double') + '.');
      persist();
      draw();
    });
    return r;
  });
  var STATS = ['Earned in all', 'Earned in this venture', 'Shifts worked', 'Time played', 'Interest charged', 'Loans taken',
    'Wagers won', 'Wagers lost', 'Venture', 'Place', 'Terms', 'Reputation'].map(function (label) {
    var dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    $('stats').appendChild(dt);
    return $('stats').appendChild(dd);
  });

  // The place and the terms to choose from when selling up, and the landmarks reputation builds.
  var nextTerms = 'standard', nextPlace = '', placeKey = '';
  function facts(id, labels) {
    return labels.map(function (label) {
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label;
      $(id).appendChild(dt);
      return $(id).appendChild(dd);
    });
  }
  var SELLFACTS = facts('sell-facts', ['Reputation', 'Left to spend', 'Earned in this venture', 'Selling now adds', 'One more point at', 'New place, new terms']);
  var NEXTFACTS = facts('next-facts', ['Venture', 'You will owe', 'You start with', 'You lose', 'You keep']);
  // Each choice opens into its terms sheet when picked.
  var TERMROWS = G.TERMS.map(function (t) {
    var c = document.createElement('div'), b = document.createElement('button'), dl = document.createElement('dl');
    c.className = 'choice';
    b.type = 'button';
    b.innerHTML = '<b>' + t.name + '</b><span>' + t.text + '</span>';
    b.addEventListener('click', function () { pickTerms(t.id); draw(); });
    dl.className = 'stats sheet';
    c.appendChild(b); c.appendChild(dl);
    $('terms').appendChild(c);
    return { t: t, box: c, btn: b, dl: dl, key: '' };
  });
  function pickTerms(id) {
    nextTerms = id;
    TERMROWS.forEach(function (r) { r.btn.setAttribute('aria-pressed', String(r.t.id === id)); r.dl.hidden = r.t.id !== id; r.box.classList.toggle('on', r.t.id === id); });
  }
  pickTerms('standard');
  var FIRST = ' The first venture you sell here pays ' + G.FIRST_REP + ' more reputation.';
  // The three places on offer change with every venture sold, so their cards are rebuilt then.
  function drawPlaces() {
    var on = G.placesOffered(s), key = s.run + '|' + nextPlace;
    if (on.indexOf(nextPlace) < 0) nextPlace = on[0];
    if (key === placeKey && key === s.run + '|' + nextPlace) return;
    placeKey = s.run + '|' + nextPlace;
    $('places').innerHTML = on.map(function (id) {
      var p = G.place(id);
      return '<div class="choice' + (id === nextPlace ? ' on' : '') + '"><button type="button" data-p="' + id + '" aria-pressed="' + (id === nextPlace) + '"><b>' + p.name + '</b><span>' + p.text + (s.firsts[id] ? '' : FIRST) + '</span></button></div>';
    }).join('');
  }
  $('places').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-p]');
    if (b) { nextPlace = b.getAttribute('data-p'); draw(); }
  });
  var PERKROWS = G.LANDMARKS.map(function (p) {
    var li = document.createElement('li');
    li.className = 'row';
    li.innerHTML = '<div class="row-main"><h3>' + p.name + '</h3><p class="row-sub">' + p.text + '</p></div><button class="buy" type="button"></button>';
    $('perks').appendChild(li);
    var pr = { p: p, btn: li.querySelector('.buy') };
    pr.btn.addEventListener('click', function () {
      if (!G.buyMark(s, p.id)) return;
      play('buy');
      ev('mark', p.id);
      breather();
      persist();
      draw();
      if (P && G.finished(s)) P.happy();
      if (G.finished(s)) ask({ title: 'The town is finished', yes: 'Carry on', only: true,
        text: 'All ' + G.LANDMARKS.length + ' landmarks stand. It took ' + (s.run + 1) + ' ventures and ' + s.repAll + ' reputation. Nothing is taken away: the town is yours, and the ventures go on for as long as you like.' });
    });
    return pr;
  });
  // One line in the Mortgages list for each business you own.
  var MORTROWS = G.BUSINESSES.map(function (b) {
    var li = document.createElement('li');
    li.className = 'row';
    li.innerHTML = '<div class="row-main"><h3>' + b.name + '</h3><p class="row-sub"></p></div><button class="buy" type="button"></button>';
    $('morts').appendChild(li);
    var mr = { b: b, li: li, sub: li.querySelector('.row-sub'), btn: li.querySelector('.buy') };
    mr.btn.addEventListener('click', function () {
      var had = s.mort[b.id], amount = had ? had.owe : G.mortgageCash(s, b);
      if (!(had ? G.redeem(s, b.id) : G.mortgage(s, b.id, Date.now()))) return;
      play(had ? 'pay' : 'borrow');
      ev(had ? 'redeem' : 'mortgage', b.id + ',' + r3(amount));
      persist();
      draw();
    });
    return mr;
  });
  var lentKey = '';
  $('lent').addEventListener('click', function (e) {
    var i = e.target.getAttribute('data-i');
    if (i === null) return;
    var got = G.collect(s, +i);
    if (!got) return;
    play('buy');
    ev('collect', r3(got));
    note('Your collector came back with <b>' + G.money(got) + '</b>.');
    persist();
    draw();
  });
  // The town stays under the header while the list scrolls; the header's height changes with its strip and notes.
  if (window.ResizeObserver) new ResizeObserver(function () { document.documentElement.style.setProperty('--top-h', document.querySelector('.top').offsetHeight + 'px'); }).observe(document.querySelector('.top'));

  // Wide, short screens: the town joins the figures on the left, and the tabs move over what they open, on the right.
  var wide = window.matchMedia && matchMedia('(orientation: landscape) and (min-width: 720px)');
  function place() {
    var top = document.querySelector('.top'), wrap = document.querySelector('.townwrap');
    if (wide && wide.matches) { top.appendChild(wrap); document.body.insertBefore($('tabs'), document.querySelector('main')); }
    else { $('p-books').insertBefore(wrap, $('place-note')); top.insertBefore($('tabs'), $('note')); }
  }
  place();
  if (wide && wide.addEventListener) wide.addEventListener('change', place);

  // ---- the town at the top of Businesses: tap a block to pick that business ----
  var T = window.Town, townKey = '', townSel = null, townAt = null, townCenters = {};
  var ZOOM_MIN = 0.5, ZOOM_MAX = 2, zoom = 1;
  try { zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +localStorage.getItem(KEY + '.zoom') || 1)); } catch (e) { /* no storage: the usual size */ }
  var townShown = {};
  G.BUSINESSES.forEach(function (b) { townShown[b.id] = T.shown(G.owned(s, b.id)); });
  var townSize = [0, 0];
  function sizeTown() { var g = $('town').firstChild; if (g) { g.setAttribute('width', townSize[0] * zoom); g.setAttribute('height', townSize[1] * zoom); } }
  function townTo(id, smooth) {
    var c = townCenters[id], box = $('town');
    if (c) box.scrollTo({ left: c[0] * zoom - box.clientWidth / 2, top: c[1] * zoom - box.clientHeight / 2, behavior: smooth && !calm ? 'smooth' : 'auto' });
  }
  function drawTown(now) {
    var fresh = {}, any = null, best = null, top = 0;
    G.BUSINESSES.forEach(function (b) {
      var n = T.shown(G.owned(s, b.id)), inc = G.businessIncome(s, b);
      if (n > townShown[b.id]) { fresh[b.id] = townShown[b.id]; any = b.id; }
      townShown[b.id] = n;
      if (inc > top) { top = inc; best = b.id; }
    });
    var car = s.wager ? (s.wager.kind === 'own' ? s.wager.id : '') : null, man = G.garnishing(s, now) ? best : null;
    var key = G.BUSINESSES.map(function (b) { return townShown[b.id] + '.' + T.level(G.owned(s, b.id)) + (G.owned(s, b.id) ? 'o' : '') + (s.mort[b.id] ? 'm' : ''); }).join(',') + '|' + townSel + '|' + car + '|' + man +
      '|' + JSON.stringify(s.shut) + Object.keys(s.marks) + s.lent.map(function (l) { return l.kind + (l.bad ? '!' : ''); }) + '|' + s.past;
    if (key === townKey) return;
    var first = !townKey, r = T.draw(G, s, { sel: townSel, fresh: fresh, car: car, man: man, t: now / 1000 });
    townKey = key; townCenters = r.centers; townSize = [r.width, r.height];
    $('town').innerHTML = r.svg;
    sizeTown();
    if (first) { // open on what you own
      var mine = G.BUSINESSES.filter(function (b) { return G.owned(s, b.id); });
      townTo((mine[Math.floor((mine.length - 1) / 2)] || G.BUSINESSES[0]).id);
    } else if (any) townTo(any, true); // follow the building that just went up
  }
  // Two fingers on the town make it bigger or smaller; the spot between them stays where it is.
  var pinch = null;
  function spread(e) { return Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }
  function zoomTo(z, x, y) { // (x, y): a point of the town's box that keeps its place
    var box = $('town'), was = zoom, px = (box.scrollLeft + x) / was, py = (box.scrollTop + y) / was;
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    if (zoom === was) return;
    sizeTown();
    box.scrollLeft = px * zoom - x; box.scrollTop = py * zoom - y;
    try { localStorage.setItem(KEY + '.zoom', zoom.toFixed(2)); } catch (e) { /* stays for this visit only */ }
  }
  $('town').addEventListener('touchstart', function (e) { if (e.touches.length === 2) pinch = { d: spread(e), z: zoom }; }, { passive: true });
  $('town').addEventListener('touchmove', function (e) {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    var r = $('town').getBoundingClientRect();
    zoomTo(pinch.z * spread(e) / pinch.d, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top);
  }, { passive: false });
  $('town').addEventListener('touchend', function (e) { if (e.touches.length < 2) pinch = null; });
  $('town').addEventListener('gesturestart', function (e) { e.preventDefault(); }); // Safari's own page zoom
  $('town').addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-b]'), id = g && g.getAttribute('data-b');
    townSel = id && id !== townSel ? id : null;
    if (townSel && $('p-books').hidden) $('t-books').click(); // in two columns the town shows on every tab; its card lives in Businesses
    draw();
  });
  $('tc-buy').addEventListener('click', function () {
    var r = rows.filter(function (x) { return x.b.id === townSel; })[0];
    if (r && !r.li.hidden) r.btn.click();
  });
  function task(w) {
    return w.kind === 'own' ? 'Own ' + w.target + ' ' + (w.target === 1 ? G.find(w.id).name.toLowerCase() : G.find(w.id).plural)
      : w.kind === 'cash' ? 'Earn ' + G.money(w.target) + ' in total' : 'Earn ' + G.money(w.target) + ' from shifts alone';
  }

  // ---- drawn every frame ----
  function draw() {
    var now = Date.now(), rate = G.income(s), clear = G.clear(s);
    // the moment the debt clears, the red figure runs down to zero before the screen turns green
    if (clear && !wasClear && !calm && !countdown) countdown = { from: lastDebt, until: now + 1300 };
    lastDebt = G.owes(s) || lastDebt;
    if (countdown) {
      var k = Math.max(0, (countdown.until - now) / 1300);
      if (k > 0) {
        put($('headline'), G.money(-Math.ceil(countdown.from * k * k * k)));
        put($('headline-label'), 'You owe this');
        return;
      }
      countdown = null;
    }
    put($('headline-label'), clear ? 'In the black' : G.interest(s) ? 'Owed, growing ' + G.money(G.interest(s), true) + ' a second' : 'Owed. No interest until you repay.');
    if (clear && !wasClear) {
      $('headline').classList.add('pop');
      $('paidfull').hidden = false;
      play('clear');
      if (P) { P.happy(); breather(); }
      setTimeout(function () { $('paidfull').hidden = true; }, 4000);
      note('You are out of the red. Everything you earn is now <b>doubled</b>.', 'won', 10);
    }
    document.body.classList.toggle('clear', clear);
    // the strip under the figures: a running wager if there is one, otherwise the next repayment
    var sw = s.wager, due0 = G.payment(s);
    show($('strip'), !!(sw || due0));
    if (sw) {
      var left = (sw.until - now) / 1000;
      put($('strip-text'), task(sw));
      put($('strip-value'), clock(left));
      $('strip-bar').style.width = Math.min(100, 100 * G.progress(s) / sw.target) + '%';
      $('strip').classList.toggle('hurry', left < 15);
    } else if (due0) {
      put($('strip-text'), s.paid < G.PAYMENTS ? 'Next repayment' : 'Still owed to the bank');
      put($('strip-value'), G.money(Math.ceil(due0)));
      $('strip-bar').style.width = Math.min(100, 100 * s.cash / due0) + '%';
      $('strip').classList.remove('hurry');
    }
    wasClear = clear;
    put($('headline'), clear ? G.money(s.cash) : G.money(-Math.ceil(G.owes(s))));
    $('headline').classList.toggle('clear', clear);
    put($('cash-label'), clear ? 'Earned' : 'Cash');
    put($('cash'), G.money(clear ? s.earned : s.cash));
    put($('rate'), G.money(rate, true));
    put($('work-pay'), '+' + G.money(G.tapValue(s), true) + ' a shift · hold to keep working');
    // the Debt tab asks for attention when there is something to decide there
    $('t-debt').classList.toggle('alert', !!(G.payable(s) || s.offer || s.ask || s.lent.some(function (l) { return l.bad; })));
    put($('t-debt'), clear ? 'Lend' : 'Debt');
    $('t-sell').classList.toggle('alert', G.repGain(s) >= 1 && !ledgerSeen);

    if (!$('p-books').hidden || (wide && wide.matches)) {
      drawTown(now);
      show($('towncard'), !!townSel);
      show($('place-note'), s.place !== 'home');
      put($('place-note'), G.at(s).name + '. ' + G.at(s).text);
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
        show(r.li, i - 1 <= top + 2);
        if (r.li.hidden) {
          if (b.id === townSel) { put($('tc-title'), 'An empty block'); put($('tc-sub'), 'Nothing is built here yet.'); show($('tc-buy'), false); }
          return;
        }
        var have = G.owned(s, b.id), next = G.nextMilestone(have), most = G.afford(s, b), mgr = s.mgr[b.id];
        r.amount = qty === 'max' ? Math.max(1, most) : +qty;
        var title = b.name + (have ? '<span class="count">×' + have + '</span>' : '');
        if (r.title.innerHTML !== title) r.title.innerHTML = title;
        put(r.sub, have ? G.money(G.businessIncome(s, b), true) + ' a second' + (next ? (G.at(s).mile === 3 ? ' · triples at ' : ' · doubles at ') + next : '') + (mgr ? (mgr === 'f' ? ' · foreman' : ' · buyer') : '') + (s.mort[b.id] ? ' · mortgaged' : '')
          : G.money(b.income * G.bonus(s) * G.venture(s).income * (G.at(s).inc[b.id] || G.at(s).income) * (G.has(s, 'harbour') ? 1.5 : 1), true) + ' a second each');
        put(r.n, 'Buy ' + r.amount);
        put(r.cost, G.money(G.price(s, b, r.amount)));
        show(r.extra, !mgr && have >= G.managerAt(s));
        if (!r.extra.hidden) {
          var pay = G.money(G.managerCost(s, b));
          put(r.extra.children[0], 'Foreman: earns double · ' + pay);
          put(r.extra.children[1], 'Buyer: copies 25% cheaper · ' + pay);
          r.extra.children[0].disabled = r.extra.children[1].disabled = G.managerCost(s, b) > s.cash;
        }
        r.btn.disabled = most < r.amount;
        var fill = Math.floor(Math.min(100, 100 * s.cash / G.price(s, b, r.amount)));
        if (r.fill !== fill) { r.fill = fill; r.btn.style.setProperty('--p', fill + '%'); }
        if (b.id === townSel) { // the picked block's card mirrors its line in the list
          if ($('tc-title').innerHTML !== title) $('tc-title').innerHTML = title;
          put($('tc-sub'), r.sub.textContent); put($('tc-n'), r.n.textContent); put($('tc-cost'), r.cost.textContent);
          show($('tc-buy'), true);
          $('tc-buy').disabled = r.btn.disabled;
          $('tc-buy').style.setProperty('--p', fill + '%');
        }
      });
    }

    if (!$('p-debt').hidden) {
      stamps.forEach(function (li, i) {
        li.classList.toggle('paid', i < s.paid);
        li.classList.toggle('next', i === s.paid);
        put(li, i < s.paid ? '' : compact(G.instalment(s, i)));
      });
      var due = G.payment(s), can = G.payable(s), last = s.paid >= G.PAYMENTS;
      $('pay').disabled = !can;
      put($('pay-label'), can && can < due ? 'Pay what you have' : 'Pay ' + G.money(Math.ceil(due)));
      // nothing here that changes every frame: a number ticking inside the button is tiring to look at; the fill shows progress
      put($('pay-sub'), can ? (can < due ? 'toward what is left' : '') : 'not enough cash yet');
      $('pay').style.setProperty('--p', Math.floor(Math.min(100, 100 * s.cash / (due || 1))) + '%');
      var v = G.venture(s), adds = 'Each repayment adds ' + Math.round(v.repay * 100) + '% to everything you earn.';
      put($('pay-note'), clear ? 'Debt cleared. Everything you earn is doubled.'
        : !due ? 'The bank is paid. Your earnings double once nobody else is owed.'
          : last ? 'All ten instalments are paid. ' + G.money(Math.ceil(s.debt)) + ' is still owed to the bank; pay any amount toward it.'
            : s.paid ? 'The bank charges ' + v.interest * (G.has(s, 'townhall') ? 0.5 : 1) + '% an hour. ' + adds + ' Your earnings double once the bank, the shark and family are all paid.'
              : 'No interest yet: the bank starts at ' + v.interest * (G.has(s, 'townhall') ? 0.5 : 1) + '% an hour with your first repayment. ' + adds);
      show($('pay'), !!due);
      show($('refi'), s.shark > 0 && s.debt > 0);
      $('refi').disabled = !G.refiLeft(s);
      put($('refi-sub'), G.refiLeft(s) ? '+' + G.money(Math.ceil(s.shark * (1 + G.REFI_FEE))) + ' at the bank' : 'after your next repayment');

      var w = s.wager || (s.offer && Object.assign({}, s.offer, G.terms(s, s.offer))), stake = w ? G.money(w.stake) : '';
      show($('wager-buttons'), !!s.offer);
      show($('wager-meter'), !!s.wager);
      if (s.wager) {
        var got = G.progress(s);
        put($('wager-text'), task(w) + '.');
        $('wager-bar').style.width = Math.min(100, 100 * got / w.target) + '%';
        put($('wager-note'), (w.kind === 'own' ? got + ' of ' + w.target : G.money(got) + ' of ' + G.money(w.target)) +
          ' · ' + clock((w.until - now) / 1000) + ' left · ' + stake + ' at stake');
      } else if (s.offer) {
        put($('wager-text'), '“' + task(w) + ' within ' + clock(w.secs) + '. ' + (clear ? 'Do it and I pay you ' + stake + '. Miss it and you pay me the same.”'
          : 'Do it and I knock ' + stake + ' off what you owe. Miss it and I add ' + stake + '.”'));
        put($('wager-note'), w.kind === 'tap' ? 'Only money from Work counts. Holding the button is enough.' : w.kind === 'cash' ? 'Everything you earn counts, businesses and shifts.' : '');
      } else {
        put($('wager-text'), 'He will be back with another wager in ' + clock((s.offerAt - now) / 1000) + '.');
        put($('wager-note'), '');
      }

      show($('shark'), !clear && (G.venture(s).shark || s.shark > 0));
      var loan = G.loanAmount(s), wait = G.sharkWait(s, now), owed = G.money(Math.ceil(s.shark));
      put($('shark-text'), !s.shark ? '“' + G.money(loan) + ' in your hand right now. You owe me ' + G.money(loan * (1 + G.loanFee(s))) + ', and it grows ' + G.SHARK_RATE * 100 + '% an hour.”'
        : G.garnishing(s, now) ? '“You owe me ' + owed + '. I am taking a quarter of what your businesses earn until it is paid.”'
          : '“You owe me ' + owed + '. Pay within ' + clock((s.sharkDue - now) / 1000) + ', or I start collecting it myself.”');
      put($('shark-note'), G.garnishing(s, now) ? 'Only half of what he takes comes off the loan.' : '');
      show($('borrow'), G.venture(s).shark);
      $('borrow').disabled = !!wait;
      put($('borrow'), wait ? 'Back in ' + clock(wait) : 'Borrow ' + G.money(loan));
      show($('payshark'), s.shark > 0);
      $('payshark').disabled = s.cash < 1;
      put($('payshark'), s.cash >= 1 && s.cash < s.shark ? 'Pay what you have' : 'Pay ' + owed);

      show($('family'), !clear && (G.venture(s).shark || s.family > 0));
      var fam = G.money(Math.ceil(s.family));
      put($('family-text'), s.family ? (s.familyOff ? '“You owe us ' + fam + '. Do not ask again.”' : '“You owe us ' + fam + '. You said within half an hour: ' + clock((s.familyDue - now) / 1000) + ' left.”')
        : s.familyOff ? '“Not after last time.”' : '“We can lend you ' + G.money(G.familyAmount(s)) + '. No interest. Just pay it back within half an hour.”');
      put($('family-note'), s.familyOff ? 'They will not lend again in this venture.' : s.trust ? 'Paid back in time ' + s.trust + (s.trust === 1 ? ' time.' : ' times.') : '');
      show($('askfamily'), !s.family && !s.familyOff);
      put($('askfamily'), 'Borrow ' + G.money(G.familyAmount(s)));
      show($('payfamily'), s.family > 0);
      $('payfamily').disabled = s.cash < 1;
      put($('payfamily'), s.cash >= 1 && s.cash < s.family ? 'Pay what you have' : 'Pay ' + fam);

      var any = false;
      MORTROWS.forEach(function (mr) {
        var m = s.mort[mr.b.id], cash = G.mortgageCash(s, mr.b);
        show(mr.li, !!m || cash >= 1);
        if (mr.li.hidden) return;
        any = true;
        put(mr.sub, m ? 'Earning half. ' + clock((m.due - now) / 1000) + ' left to pay off ' + G.money(m.owe) + '.'
          : G.money(cash) + ' now, ' + G.money(Math.ceil(cash * G.MORT_BACK)) + ' to pay it off.');
        put(mr.btn, m ? 'Pay off' : 'Mortgage');
        mr.btn.disabled = !!m && m.owe > s.cash;
      });
      show($('mortgages'), any);

      show($('lending'), clear);
      if (clear) {
        var a = s.ask, full = s.lent.length >= G.slots(s);
        put($('ask-text'), a ? a.who + ' asks for ' + G.money(a.amount) + ' and promises ' + G.money(a.back) + ' back in ' + a.secs / 60 + ' minutes.'
          : full ? 'Every loan you can make is out.' : 'Someone else will ask in ' + clock((s.askAt - now) / 1000) + '.');
        show($('ask-buttons'), !!a);
        if (a) { $('lend').disabled = a.amount > s.cash; put($('lend'), 'Lend ' + G.money(a.amount)); }
        var lk = s.lent.map(function (l) { return l.who + l.back + (l.bad ? 'bad' : clock((l.due - now) / 1000)); }).join('|');
        if (lk !== lentKey) {
          lentKey = lk;
          $('lent').innerHTML = s.lent.map(function (l, i) {
            return '<li class="row"><div class="row-main"><h3>' + esc(l.who) + '</h3><p class="row-sub">' + (l.bad ? 'Has not paid back the ' + G.money(l.amount) + ' you lent.'
              : 'Owes you ' + G.money(l.back) + ' in ' + clock((l.due - now) / 1000) + '.') + '</p></div>' +
              (l.bad ? '<button class="buy" type="button" data-i="' + i + '">Send the collector</button>' : '') + '</li>';
          }).join('');
        }
      }
    }

    if (!$('p-sell').hidden) {
      var rep = G.repGain(s), pct = function (n) { return '+' + Math.round(n * G.REP_BONUS * 100) + '% earnings'; };
      put($('sell-text'), !clear ? 'Out of debt, you can sell everything and start a bigger venture with a bigger debt. What this one earned becomes reputation, and every point adds 10% to all you earn, for good.'
        : 'You can sell now, or stay and earn more first. The longer you stay, the more reputation you leave with.');
      drawPlaces();
      [s.repAll + ' · ' + pct(s.repAll), String(s.rep), G.money(s.runEarned), clear ? rep + ' · ' + pct(rep) : 'Clear the debt first', G.money(G.nextRepAt(s)) + ' earned',
        (G.firstRep(s) ? '+' + G.firstRep(s) + ' on this sale' : 'Nothing on this sale') + ' \u00b7 ' + Object.keys(s.firsts).filter(function (k) { return k !== 'home' && k !== 'standard'; }).length + ' of ' + (G.PLACES.length + G.TERMS.length - 2) + ' claimed']
        .forEach(function (v, i) { put(SELLFACTS[i], v); });
      ['No. ' + (s.run + 2), G.money(G.nextDebt(s, nextPlace)), G.money(G.nextCash(s, nextPlace)), 'Cash, businesses, managers, training, loans you made', 'Reputation, landmarks']
        .forEach(function (v, i) { put(NEXTFACTS[i], v); });
      TERMROWS.forEach(function (r) {
        put(r.btn.lastChild, r.t.text + (r.t.id === 'standard' || s.firsts[r.t.id] ? '' : FIRST));
        if (r.dl.hidden) return;
        var rows = G.termSheet(s, r.t, nextPlace), key = rows.map(function (x) { return x.value; }).join('|');
        if (key === r.key) return;
        r.key = key;
        r.dl.innerHTML = rows.map(function (x) { return '<dt' + (x.diff ? ' class="diff"' : '') + '>' + x.label + '</dt><dd' + (x.diff ? ' class="diff"' : '') + '>' + x.value + '</dd>'; }).join('');
      });
      PERKROWS.forEach(function (pr) {
        var full = G.has(s, pr.p.id);
        put(pr.btn, full ? 'Built' : 'Build · ' + pr.p.cost);
        pr.btn.disabled = full || pr.p.cost > s.rep;
      });
      var built = G.LANDMARKS.filter(function (m) { return G.has(s, m.id); }).length;
      put($('marks-note'), 'Built with reputation, kept for good, and they stand in your town. Reputation you spend still adds its 10%. ' + built + ' of ' + G.LANDMARKS.length + ' built, ' + s.rep + ' reputation to spend.' + (G.finished(s) ? ' The town is finished.' : ''));
      $('sell').disabled = rep < 1;
      put($('sell'), !clear ? 'Clear the debt first' : rep < 1 ? 'Earn more before selling' : 'Sell up on ' + G.TERMS.filter(function (t) { return t.id === nextTerms; })[0].name.toLowerCase());
    }

    if (!$('p-ledger').hidden) {
      var st = s.stats;
      [G.money(s.earned), G.money(s.runEarned), st.taps.toLocaleString('en'), span(st.secs), G.money(st.interest), String(st.loans),
        String(st.won), String(st.lost), 'No. ' + (s.run + 1), G.at(s).name, G.venture(s).name, s.repAll + ' · +' + Math.round(s.repAll * G.REP_BONUS * 100) + '% earnings']
        .forEach(function (v, i) { put(STATS[i], v); });
      var key = s.log.length + ':' + (s.log[0] ? s.log[0].at + s.log[0].text : '');
      if (key !== journalKey) {
        journalKey = key;
        $('journal').innerHTML = s.log.length ? s.log.map(function (e) {
          var d = new Date(e.at), old = Date.now() - e.at > 20 * 3600000;
          var when = (old ? d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' : '') + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return '<li><span><time>' + when + '</time>' + esc(e.text) + '</span><b class="' + (e.bad ? 'bad' : '') + '">' + esc(e.fig) + '</b></li>';
        }).join('') : '<li class="none">Nothing yet. Repayments, loans and wagers are written down here.</li>';
      }
    }
  }

  // ---- questions asked in the game's own window, not the browser's ----
  // ask({ title, text, yes, input, value }) resolves to true/false, or with `input` to the text typed (null when cancelled).
  var dlg = $('dlg'), answer = null;
  function ask(o) {
    if (!dlg.showModal) return Promise.resolve(o.input ? prompt(o.title + ' ' + o.text, o.value || '') : confirm(o.title + ' ' + o.text)); // very old browsers
    put($('dlg-title'), o.title);
    put($('dlg-text'), o.text);
    put($('dlg-yes'), o.yes);
    $('dlg-input').hidden = !o.input;
    $('dlg-input').value = o.value || '';
    $('dlg-input').readOnly = !!o.value;
    $('dlg-no').hidden = !!o.value || !!o.only;
    dlg.returnValue = '';
    dlg.showModal();
    if (o.value) $('dlg-input').select();
    return new Promise(function (done) { answer = function () { var yes = dlg.returnValue === 'yes'; done(o.input ? (yes ? $('dlg-input').value : null) : yes); }; });
  }
  $('dlg-yes').addEventListener('click', function () { dlg.close('yes'); });
  $('dlg-no').addEventListener('click', function () { dlg.close(''); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(''); }); // a tap outside the window cancels
  dlg.addEventListener('close', function () { if (answer) { var a = answer; answer = null; a(); } });

  // ---- actions ----
  function act(id, fn) { $(id).addEventListener('click', function () { if (fn() !== false) { persist(); draw(); } }); }
  $('tabs').addEventListener('click', function (e) {
    var id = e.target.getAttribute('aria-controls');
    if (!id) return;
    [].forEach.call($('tabs').children, function (t) {
      t.setAttribute('aria-selected', String(t === e.target));
      $(t.getAttribute('aria-controls')).hidden = t !== e.target;
    });
    window.scrollTo(0, 0);
    document.querySelector('main').scrollTop = 0; // in two columns the panel scrolls, not the page
    if (id === 'p-sell') ledgerSeen = true;
    draw();
  });
  act('pay', function () {
    var before = s.paid;
    if (!G.pay(s)) return false;
    play('pay');
    ev('pay', s.paid + ',' + r3(s.debt));
    if (s.paid > before) breather();
    if (s.paid > before) for (var i = before; i < s.paid; i++) stamps[i].classList.add('fresh');
  });
  act('accept', function () {
    if (!G.accept(s, Date.now())) return false;
    ev('accept', [s.wager.kind, s.wager.id, r3(s.wager.target), s.wager.secs, r3(s.wager.stake)].join(','));
  });
  act('decline', function () { var o = s.offer; if (!G.decline(s, Date.now())) return false; ev('decline', o.kind); });
  act('borrow', function () { if (!G.borrow(s, Date.now())) return false; play('borrow'); ev('borrow', r3(G.loanAmount(s))); });
  act('payshark', function () { if (!G.payShark(s)) return false; play('pay'); ev('payshark', r3(s.shark)); });
  act('refi', function () { var owed = s.shark; if (!G.refinance(s)) return false; play('borrow'); ev('refi', r3(owed)); });
  act('askfamily', function () { if (!G.askFamily(s, Date.now())) return false; play('borrow'); ev('family', r3(s.family)); });
  act('payfamily', function () { if (!G.payFamily(s)) return false; play('pay'); ev('payfamily', r3(s.family)); });
  act('lend', function () { var a = s.ask; if (!G.lend(s, Date.now())) return false; play('buy'); ev('lend', a.kind + ',' + r3(a.amount)); });
  act('pass', function () { var a = s.ask; if (!G.pass(s, Date.now())) return false; ev('pass', a.kind); });
  $('mute').addEventListener('click', function () {
    muted = !muted;
    try { localStorage.setItem(KEY + '.mute', muted ? '1' : '0'); } catch (e) { /* stays for this visit only */ }
    drawMute();
    play('buy');
  });
  function drawMute() { put($('mute'), muted ? 'Sound is off' : 'Sound is on'); $('mute').setAttribute('aria-pressed', String(!muted)); }
  drawMute();
  function lower(name) { return name.charAt(0).toLowerCase() + name.slice(1); }
  // an action that waits for the answer to a question first
  function asked(id, question, fn) {
    $(id).addEventListener('click', function () { ask(question()).then(function (a) { if (a && fn(a) !== false) { persist(); draw(); } }); });
  }
  asked('sell', function () {
    return { title: 'Sell up on ' + G.TERMS.filter(function (t) { return t.id === nextTerms; })[0].name.toLowerCase() + '?', yes: 'Sell up',
      text: 'You lose every business, your managers, your training, the loans you made and the debt-free doubling, and start again in ' + lower(G.place(nextPlace).name) + ' owing ' + G.money(G.nextDebt(s, nextPlace)) + '. You keep your reputation and landmarks.' };
  }, function () {
    var rep = G.repGain(s) + G.firstRep(s);
    if (!G.sell(s, Date.now(), nextTerms, nextPlace)) return false;
    ev('sell', rep + ',' + nextTerms + ',' + s.place);
    pickTerms('standard');
    stamps.forEach(function (li) { li.classList.remove('fresh'); });
    ledgerSeen = false;
    note('Sold. Venture no. ' + (s.run + 1) + ' starts with <b>' + rep + '</b> more reputation and a debt of <b>' + G.money(s.debt) + '</b>.');
    breather();
  });
  asked('reset', function () {
    return { title: 'Wipe everything?', yes: 'Wipe it', text: 'Reputation and landmarks included. You go back to owing ' + G.money(G.BASE_DEBT) + ', and it cannot be undone.' };
  }, function () {
    s = G.newState(Date.now());
    lastSnap = 0;
    ev('wipe');
    stamps.forEach(function (li) { li.classList.remove('fresh'); });
    $('note').hidden = true;
  });
  // Moving a game between the browser and the home-screen app, which do not share storage.
  $('export').addEventListener('click', function () {
    persist();
    var code = btoa(G.save(s));
    var byHand = function () { ask({ title: 'Your save code', text: 'Copy all of it, then paste it in the game where you want it.', yes: 'Done', input: true, value: code }); };
    var done = function () { note('Save code copied. Open the game where you want it, go to Ledger and choose <b>Paste save code</b>.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, byHand);
    else byHand();
  });
  asked('import', function () {
    return { title: 'Paste save code', yes: 'Replace this game', text: 'It replaces the game on this screen.', input: true };
  }, function (code) {
    var text, d;
    try { text = atob(code.trim()); d = JSON.parse(text); } catch (e) { d = null; }
    // G.load would turn rubbish into a fresh game, so refuse anything that is not a save before it can wipe this one
    if (!d || typeof d !== 'object' || typeof d.earned !== 'number' || typeof d.owned !== 'object') { note('That is not a save code. Nothing was changed.', 'lost'); return false; }
    s = G.load(text, Date.now());
    lastSnap = s.stats.secs;
    ev('import');
    wasClear = G.clear(s);
    stamps.forEach(function (li) { li.classList.remove('fresh'); });
    note('Game moved here: <b>' + G.money(s.earned) + '</b> earned so far.');
  });
  $('copylog').addEventListener('click', function () {
    var text = playLog();
    var done = function () { note('Play log copied: ' + plog.length + ' lines. Paste it where you want to share it.'); };
    var byHand = function () { var box = $('logtext'); box.value = text; box.hidden = false; box.focus(); box.select(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, byHand); else byHand();
  });
  $('qty').addEventListener('click', function (e) {
    var n = e.target.getAttribute('data-n');
    if (!n) return;
    qty = n;
    [].forEach.call($('qty').children, function (b) { b.setAttribute('aria-pressed', String(b === e.target)); });
    draw();
  });
  $('note').addEventListener('click', function () { $('note').hidden = true; });

  var work = $('work');
  function shift(x) {
    var v = G.tap(s), f = document.createElement('span');
    play('tap');
    f.textContent = '+' + G.money(v, true);
    f.style.left = Math.max(0, Math.min(x - 20 + Math.random() * 70 - 35, work.offsetWidth - 70)) + 'px';
    f.addEventListener('animationend', function () { f.remove(); });
    var box = $('floaters');
    if (box.children.length < 8) box.appendChild(f);
    draw();
  }
  // pointerdown, not click: every finger counts and there is no wait for the finger to lift.
  // Hold to keep working: five shifts a second for as long as a finger rests on the button, so nobody has to hammer the screen.
  var holding = 0, holdX = 0;
  function release() { clearInterval(holding); holding = 0; work.classList.remove('down'); }
  work.addEventListener('pointerdown', function (e) {
    work.classList.add('down');
    holdX = e.clientX - work.getBoundingClientRect().left;
    shift(holdX);
    if (!holding) holding = setInterval(function () { shift(holdX); }, 200);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { work.addEventListener(t, release); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) release(); });
  // A held key works like a held finger: Enter or Space on Work, or anywhere when nothing else has the focus.
  document.addEventListener('keydown', function (e) {
    if ((e.key !== 'Enter' && e.key !== ' ') || (e.target !== work && e.target !== document.body) || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.adwall')) return;
    e.preventDefault();
    if (e.repeat) return;
    work.classList.add('down');
    holdX = work.offsetWidth / 2;
    shift(holdX);
    if (!holding) holding = setInterval(function () { shift(holdX); }, 200);
  });
  document.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') release(); });
  work.addEventListener('blur', release);
  window.addEventListener('blur', release); // a key let go in another window never sends its keyup here
  work.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // CrazyGames build only (P is null on the phone). Ads by choice: a button in the note pays `amount` once the ad has played to the end.
  // stay: the note waits until tapped; otherwise it leaves after half a minute.
  function offerCash(amount, label, stay) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ink';
    b.innerHTML = '<span>' + label + '</span><span class="btn-sub">+' + G.money(amount) + '</span>';
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      $('note').hidden = true;
      if (!P.rewarded) return;
      P.rewarded(function (ok) {
        if (!ok) { note('No ad could be shown, so nothing was added.'); return; }
        G.gain(s, amount);
        ev('adbonus', r3(amount));
        play('buy');
        persist();
        note('Paid: <b>' + G.money(amount) + '</b>.', 'won');
      });
    });
    $('note').appendChild(b);
    clearTimeout(noteTimer);
    if (!stay) noteTimer = setTimeout(function () { $('note').hidden = true; }, 30000);
  }
  // Every quarter of an hour of play (the first after ten minutes), when nothing else is being said: ten minutes of earnings up front.
  var visit = Date.now(), nextAdvance = 600;
  function advanceOffer() {
    if (!P || !P.rewarded || (Date.now() - visit) / 1000 < nextAdvance || !$('note').hidden || G.income(s) <= 0) return;
    nextAdvance += 900;
    note('An advance on your businesses: ten minutes of what they earn, paid now.', '', 0);
    offerCash(600 * G.income(s), 'Watch an ad: take it', false);
  }
  // An ad at a natural break (a repayment, the debt cleared, a landmark, a sale): never while Work is held, never in the first five minutes.
  // CrazyGames spaces ads three minutes apart itself.
  var lastBreak = 0;
  function breather() {
    if (!P || (Date.now() - visit) / 1000 <= 300 || Date.now() - lastBreak < 180000) return;
    lastBreak = Date.now();
    setTimeout(function () { if (!holding) P.pause(); }, 1200);
  }

  // ---- time ----
  function frame() {
    var r = G.advance(s, Date.now()), parts = [], kind = '';
    if (r.gap >= 60) {
      parts.push('While you were away for ' + span(r.gap) + ', your businesses earned <b>' + G.money(r.gain) + '</b>' +
        (r.interest >= 1 ? ' and the debt grew by <b>' + G.money(r.interest) + '</b>' : '') + '.' +
        (r.gap > G.awayCap(s) ? ' The first ' + G.awayCap(s) / 3600 + ' hours count in full, the rest at a quarter.' : ''));
    }
    if (r.gap >= 60) ev('away', Math.round(r.secs) + ',' + r3(r.gain) + ',' + r3(r.interest));
    if (r.voided) ev('void');
    if (r.wager) ev(r.wager.won ? 'won' : 'lost', r3(r.wager.stake));
    if (s.stats.secs - lastSnap >= 60 || s.stats.secs < lastSnap) snap();
    if (r.voided) parts.push('The collector called off your wager while you were away.');
    if (r.wager) {
      var m = '<b>' + G.money(r.wager.stake) + '</b>';
      kind = r.wager.won ? 'won' : 'lost';
      play(kind);
      parts.push(r.wager.won ? (r.wager.debt ? 'Wager won. The collector knocked ' + m + ' off your debt.' : 'Wager won. The collector paid you ' + m + '.')
        : (r.wager.debt ? 'Wager lost. The collector added ' + m + ' to your debt.' : 'Wager lost. You paid the collector ' + m + '.'));
      persist();
    }
    r.events.forEach(function (e) {
      if (e.type === 'seized') { ev('seized', e.id + ',' + e.n); kind = 'lost'; parts.push('The mortgage ran out. <b>' + e.n + ' ' + esc(e.n === 1 ? G.find(e.id).name.toLowerCase() : G.find(e.id).plural) + '</b> repossessed.'); }
      if (e.type === 'cutoff') { ev('cutoff'); kind = 'lost'; parts.push('The half hour is up. Family will not lend again in this venture.'); }
      if (e.type === 'default') { ev('default', e.who); kind = 'lost'; parts.push(esc(e.who) + ' has not paid you back.'); }
      if (e.type === 'repaid') { ev('repaid', r3(e.amount)); kind = kind || 'won'; parts.push(esc(e.who) + ' paid you back <b>' + G.money(e.amount) + '</b>.'); }
    });
    if (r.events.length) { play(kind === 'lost' ? 'lost' : 'buy'); persist(); }
    if (parts.length) note(parts.join(' '), kind || '', r.secs >= 60 ? 15 : 8);
    if (r.gap >= 300 && r.gain >= 1 && P && P.rewarded) offerCash(r.gain, 'Watch an ad: earn it again', true); // five minutes away or more: rare enough to matter
    advanceOffer();
    draw();
    requestAnimationFrame(frame);
  }
  if (!s.earned) { note((P && P.desktop ? 'Click' : 'Tap') + ' or hold <b>Work a shift</b> to earn your first dollars, then buy a paper round. It keeps earning while you do other things.', '', 0); hint = true; }
  setInterval(persist, 5000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); });
  window.addEventListener('pagehide', persist);
  frame();

  // Updates. A home-screen app is resumed, not reloaded, so it would run old code for days. Each time it comes
  // back to the front it compares the game's files with the ones it started from, and reloads if they changed.
  var started = null;
  function fingerprint() {
    return Promise.all(['index.html', 'style.css', 'game.js', 'town.js', 'app.js'].map(function (f) {
      return fetch(f, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(f); return r.text(); });
    })).then(function (texts) {
      var all = texts.join(''), h = 5381;
      for (var i = 0; i < all.length; i++) h = (h * 33 + all.charCodeAt(i)) | 0;
      return all.length + ':' + h;
    });
  }
  if (location.protocol === 'https:' && !P) { // a portal serves its own copy: no offline copy, no self-update
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
    fingerprint().then(function (v) { started = v; }, function () { /* offline: check next time */ });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      fingerprint().then(function (v) {
        if (!started) { started = v; return; }
        if (v !== started) { persist(); location.reload(); }
      }, function () { /* offline: keep playing */ });
    });
  }
}());
