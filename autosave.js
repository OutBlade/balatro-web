// Saves the current run in this browser and offers it again on the next visit.
// The game itself cannot resume a run, so this keeps a full emulator snapshot.
(function () {
  'use strict';

  var IN_RUN = ['round', 'round_end', 'shop', 'blind_select'];
  var EVERY_MS = 15000;
  var card = document.getElementById('resume');

  // ── Storage: one snapshot per ROM version ─────────────────────
  function store(mode, action) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open('balatro-web', 1);
      open.onupgradeneeded = function () { open.result.createObjectStore('runs'); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        var db = open.result;
        var tx = db.transaction('runs', mode);
        var request = action(tx.objectStore('runs'));
        tx.oncomplete = function () { db.close(); resolve(request.result); };
        tx.onabort = tx.onerror = function () { db.close(); reject(tx.error); };
      };
    });
  }
  function warn(error) { console.warn('Autosave:', error); } // Private windows can block storage.

  // ── Saving ────────────────────────────────────────────────────
  var lastScreen = null;
  var lastSave = 0;

  function save(now) {
    lastSave = Date.now();
    try {
      var run = { state: emu.gameManager.getState(), at: lastSave, round: now.round, ante: now.ante, money: now.money };
      store('readwrite', function (runs) { return runs.put(run, romVersion); }).catch(warn);
    } catch (error) { warn(error); }
  }
  function check(leaving) {
    if (!card.hidden || (document.hidden && !leaving)) return;
    var now = gameState();
    if (!now) return;
    var changed = now.screen !== lastScreen;
    lastScreen = now.screen;
    if (IN_RUN.indexOf(now.screen) >= 0) {
      if (leaving || changed || (!emu.paused && Date.now() - lastSave >= EVERY_MS)) save(now);
    } else if (changed && (now.screen === 'lose' || now.screen === 'win')) {
      store('readwrite', function (runs) { return runs.delete(romVersion); }).catch(warn);
    }
  }

  // ── Continue run ──────────────────────────────────────────────
  function offer(run) {
    var when = new Date(run.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    document.getElementById('resume-info').textContent =
      'Ante ' + run.ante + ', round ' + run.round + ', $' + run.money + '. Saved ' + when + '.';
    document.getElementById('resume-yes').onclick = function () {
      card.hidden = true;
      emu.gameManager.loadState(run.state);
    };
    document.getElementById('resume-no').onclick = function () { card.hidden = true; };
    helpEl.hidden = true;
    card.hidden = false;
    document.getElementById('resume-yes').focus();
  }

  emu && emu.on('start', function () {
    store('readonly', function (runs) { return runs.get(romVersion); })
      .then(function (run) { if (run) offer(run); }, warn)
      .then(function () {
        setInterval(check, 1000, false);
        document.addEventListener('visibilitychange', function () { if (document.hidden) check(true); });
        window.addEventListener('pagehide', function () { check(true); });
      });
  });
})();
