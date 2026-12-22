// Saves the current run in this browser and continues it on the next visit, however long ago.
// The game itself cannot resume a run, so this keeps a full emulator snapshot.
// Snapshots only fit the emulator core and ROM that made them: keep old ROM files available, and
// test old snapshots before updating EmulatorJS.
(function () {
  'use strict';

  var IN_RUN = ['round', 'round_end', 'shop', 'blind_select'];
  var EVERY_MS = 5000;
  var VERSION_KEY = 'balatro-web:run-version'; // Read by index.html to open the ROM of the saved run.
  var toast = document.getElementById('resumed');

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
  var discarded = false; // "Start over" was pressed and the game has not restarted yet.
  var askedToKeep = false;

  function save(now) {
    lastSave = Date.now();
    try {
      var run = { state: emu.gameManager.getState(), at: lastSave, round: now.round, ante: now.ante, money: now.money };
      store('readwrite', function (runs) { return runs.put(run, romVersion); })
        .then(function () { remember(VERSION_KEY, romVersion); }).catch(warn);
    } catch (error) { warn(error); }
    // Ask the browser not to clear this when the disk fills up. Firefox would show a prompt.
    if (!askedToKeep && navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) {
      askedToKeep = true;
      navigator.storage.persist().catch(warn);
    }
  }
  function remove() {
    try { localStorage.removeItem(VERSION_KEY); } catch (e) {}
    store('readwrite', function (runs) { return runs.delete(romVersion); }).catch(warn);
  }
  function check(leaving) {
    if (document.hidden && !leaving) return;
    var now = gameState();
    if (!now) return;
    var changed = now.screen !== lastScreen;
    var inRun = IN_RUN.indexOf(now.screen) >= 0;
    if (discarded && inRun) return;
    discarded = false;
    // Options are kept by the game's own save file.
    if (leaving || (changed && lastScreen === 'options')) emu.gameManager.saveSaveFiles();
    lastScreen = now.screen;
    if (inRun) {
      var active = !emu.paused && lastInputAt > lastSave - 15000; // Scoring goes on after the last press.
      if (leaving || changed || (active && Date.now() - lastSave >= EVERY_MS)) save(now);
    } else if (changed && (now.screen === 'lose' || now.screen === 'win')) {
      remove();
    }
  }

  // ── Continuing and starting over ──────────────────────────────
  function resume(run) {
    emu.gameManager.loadState(run.state);
    document.getElementById('resumed-info').textContent =
      'Run continued: ante ' + run.ante + ', round ' + run.round + ', $' + run.money;
    toast.hidden = false;
    setTimeout(function () { toast.hidden = true; }, 8000);
  }
  function startOver() {
    discarded = true;
    remove();
    toast.hidden = true;
    setHelp(false);
    emu.gameManager.restart();
  }
  // The run is gone afterwards, so it takes a second press.
  document.querySelectorAll('.start-over').forEach(function (button) {
    var timer;
    button.addEventListener('click', function () {
      if (!started) return;
      clearTimeout(timer);
      if (button.dataset.sure) {
        delete button.dataset.sure;
        button.textContent = 'Start over';
        startOver();
      } else {
        button.dataset.sure = '1';
        button.textContent = 'Delete this run?';
        timer = setTimeout(function () { delete button.dataset.sure; button.textContent = 'Start over'; }, 4000);
      }
    });
  });

  emu && emu.on('start', function () {
    store('readonly', function (runs) { return runs.get(romVersion); })
      .then(function (run) { if (run) resume(run); })
      .catch(warn)
      .then(function () {
        setInterval(check, 1000, false);
        document.addEventListener('visibilitychange', function () { if (document.hidden) check(true); });
        window.addEventListener('pagehide', function () { check(true); });
      });
  });
})();
