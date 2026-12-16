// The CrazyGames build only (portal/build.mjs puts it in front of the game): starts their SDK, then the game.
// window.Portal is what app.js asks for: the save store, ads at natural breaks, and when to stay quiet.
// On any other host, or with the SDK blocked, the game runs as on the phone, with no ads and a local save.
(function () {
  var SDK = window.CrazyGames && window.CrazyGames.SDK, adPlaying = false, busy = false, seq = 0;
  var P = window.Portal = { store: null, rewarded: null, pause: function () {}, happy: function () {}, quiet: function () { return adPlaying; },
    desktop: !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) }; // only for wording: 'Click' or 'Tap'

  // Things only the phone version needs: the play log (for balancing) and moving a save between browser and home-screen app.
  var css = document.createElement('style');
  css.textContent = 'section:has(#log-title), section:has(#move-title) { display: none; } body { user-select: none; -webkit-user-select: none; }' +
    '.adwall { position: fixed; inset: 0; z-index: 99; background: rgb(0 0 0 / 0.6); }';
  document.head.appendChild(css);

  function start(ready) {
    ['game.js', 'town.js', 'app.js'].forEach(function (src) {
      var el = document.createElement('script');
      el.src = src; el.async = false; // in order
      if (src === 'app.js' && ready) el.onload = ready;
      document.body.appendChild(el);
    });
  }
  if (!SDK) return start();

  // An ad. From its start the screen is blocked and the game silent until it ends. done(true) only when it played to the end, and only once.
  // A watchdog ends a request that never starts (30 s) or an ad that never reports its end (2 min), so the game can never stay blocked.
  function ad(kind, done) {
    if (busy) return done(false, 'busy'); // one ad at a time: two breaks can fall on the same moment
    busy = true;
    var wall = null, dog, id = ++seq;
    var over = function (ok, err) {
      if (!busy || id !== seq) return;
      busy = false; adPlaying = false; clearTimeout(dog);
      if (wall) { wall.remove(); try { SDK.game.gameplayStart(); } catch (e) { /* not fatal */ } }
      done(ok, err);
    };
    dog = setTimeout(function () { over(false, 'timeout'); }, 30000);
    try {
      SDK.ad.requestAd(kind, {
        adStarted: function () {
          if (!busy || id !== seq) return;
          adPlaying = true;
          clearTimeout(dog); dog = setTimeout(function () { over(false, 'timeout'); }, 120000);
          wall = document.createElement('div'); wall.className = 'adwall'; document.body.appendChild(wall);
          try { SDK.game.gameplayStop(); } catch (e) { /* not fatal */ }
        },
        adFinished: function () { over(true); },
        adError: function (e) { over(false, e && e.code); },
      });
    } catch (e) { over(false, 'other'); }
  }

  Promise.race([SDK.init(), new Promise(function (_, no) { setTimeout(no, 8000); })]).then(function () {
    if (SDK.environment !== 'crazygames' && SDK.environment !== 'local') return;
    try { SDK.data.getItem('outofthered.save'); P.store = SDK.data; } catch (e) { /* data module off: local save */ }
    try { P.desktop = SDK.user.systemInfo.device.type === 'desktop'; } catch (e) { /* keep the guess from the pointer */ }
    try { SDK.game.loadingStart(); } catch (e) { /* not fatal */ }
    var muteSetting = function () { return !!(SDK.game.settings && SDK.game.settings.muteAudio); };
    P.quiet = function () { return adPlaying || muteSetting(); };
    // the sounds read the setting themselves; registering is what tells CrazyGames the game honours their mute
    try { SDK.game.addSettingsChangeListener(function () {}); } catch (e) { /* not fatal */ }
    P.pause = function () { ad('midgame', function () {}); };
    P.happy = function () { try { SDK.game.happytime(); } catch (e) { /* not fatal */ } };
    // reward(ok, why): ok only when the ad played to the end. Ads switched off for the game take the offer away for good.
    P.rewarded = function (reward) {
      ad('rewarded', function (ok, why) {
        if (why === 'adsDisabled' || why === 'adblock') P.rewarded = null;
        reward(ok, why);
      });
    };
    // CrazyGames shows no ads in Basic Launch, and their rules forbid a rewarded button that does nothing: offer none then.
    // The SDK keeps that decision in ad.initInfo (undocumented); this reads it the way the SDK's own ad check does.
    try {
      var info = SDK.ad.initInfo, place = info && info.adsAllowedByPlacement && info.adsAllowedByPlacement.rewarded;
      if (place ? !place.allowed : info && (info.launchFlow === 'basic' || info.isKids || info.isBot)) P.rewarded = null;
    } catch (e) { /* not readable: the first refused ad takes the offer away instead */ }
    return SDK.ad.hasAdblock().then(function (blocked) { if (blocked) P.rewarded = null; }, function () {});
  }).catch(function () { /* SDK failed: play without it */ }).then(function () {
    start(function () {
      try { SDK.game.loadingStop(); SDK.game.gameplayStart(); } catch (e) { /* outside CrazyGames */ }
    });
  });
}());
