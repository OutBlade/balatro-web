// Anonymous usage statistics: which screen people are on, for how long, and what they press there.
// No cookies, no stored ID, no IP address, no typed text. Details: README, "Usage statistics".
//
// The game is one canvas, so the page cannot see its menus. The current screen is read from the
// game's own memory instead: `game_sm` in source/game.c of GBALATRO/balatro-gba.
(function () {
  'use strict';

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var ENDPOINT = LOCAL ? 'http://127.0.0.1:8787/e' : document.currentScript.dataset.endpoint;
  var OFF_KEY = 'balatro-web:usage-off';

  var toggle = document.getElementById('usage-toggle');
  function optedOut() { return recall(OFF_KEY) === '1'; }
  function label() { toggle.textContent = optedOut() ? 'Turn on' : 'Turn off'; }
  label();
  toggle.addEventListener('click', function () {
    remember(OFF_KEY, optedOut() ? '0' : '1');
    label();
    if (optedOut()) queue = [];
  });

  var blocked = !ENDPOINT || navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
                navigator.webdriver || /bot|crawl|spider|lighthouse/i.test(navigator.userAgent);
  var queue = [];
  if (blocked) return;

  var POLL_MS = 250;
  var IDLE_MS = 60000;     // The clock stops after a minute without input.
  var FLUSH_MS = 20000;
  var MAX_EVENTS = 2000;   // Per page load.

  var sid = Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
  var seq = 0;
  var loadMs = null;

  function push(event) {
    if (optedOut() || seq >= MAX_EVENTS) return;
    event.seq = seq++;
    queue.push(event);
  }
  function flush() {
    while (queue.length && !optedOut()) {
      var body = JSON.stringify({
        sid: sid, device: touchFirst ? 'touch' : 'desktop', version: romVersion, load: loadMs,
        events: queue.slice(0, 100)
      });
      if (!navigator.sendBeacon(ENDPOINT, body)) return; // Browser queue full: retry on the next flush.
      queue = queue.slice(100);
    }
  }

  // ── Game memory ───────────────────────────────────────────────
  // struct { active_update; state_infos; num_infos; state; registered } followed by g_game_vars.
  // Same RAM addresses in v0.2.2 and v0.2.3. v1.1 has no such table and is not searched.
  var STATE_INFOS = 0x03004ff8, NUM_STATES = 11;
  var ANTE = 16; // Words from the start of game_sm.
  var STATES = ['splash', 'main_menu', 'options', 'run_setup', 'run_setup', 'round', 'round_end',
                'shop', 'blind_select', 'lose', 'win'];
  var SCAN_WORDS = 1 << 22;
  var ram = null, at = -1, scanFrom = 0;

  function isLive(i) {
    // The ROM image holds a copy of the table too, but only the running one has an update function.
    return ram[i + 1] === STATE_INFOS && ram[i + 2] === NUM_STATES && ram[i] !== 0;
  }
  function gameState() {
    var heap = emu.gameManager.Module.HEAPU8;
    if (!ram || ram.buffer !== heap.buffer) ram = new Uint32Array(heap.buffer);
    if (at >= 0 && isLive(at)) return { screen: STATES[ram[at + 3]] || 'game', ante: ram[at + ANTE] };
    at = -1;
    // Search a slice per poll so the game does not stutter. Until the game has booted there is
    // nothing to find, so the current screen ("loading") stays.
    var end = Math.min(scanFrom + SCAN_WORDS, ram.length - ANTE);
    for (var i = scanFrom; i < end; i++) {
      if (ram[i + 1] === STATE_INFOS && isLive(i)) { at = i; scanFrom = 0; return gameState(); }
    }
    scanFrom = end >= ram.length - ANTE ? 0 : end;
    return { screen: under || 'loading', ante: 0 };
  }

  function current() {
    if (!document.getElementById('problem').hidden) return { screen: 'problem', ante: 0 };
    if (!helpEl.hidden) return { screen: 'help', ante: 0 };
    if (!started) return { screen: 'loading', ante: 0 };
    if (emu.isPopupOpen()) return { screen: 'emulator_popup', ante: 0 };
    if (emu.settingsMenuOpen) return { screen: 'emulator_settings', ante: 0 };
    if (emu.paused) return { screen: 'paused', ante: 0 };
    return romVersion === '1.1' ? { screen: 'game', ante: 0 } : gameState();
  }

  // ── Time per screen ───────────────────────────────────────────
  var visit = null;
  var lastTick = performance.now();
  var lastInput = lastTick;

  // Coming back from one of these continues the earlier stay instead of starting a new one.
  var OVERLAYS = ['help', 'paused', 'emulator_popup', 'emulator_settings'];
  var under = null;

  function open(now, resumed) {
    if (OVERLAYS.indexOf(now.screen) < 0) {
      resumed = resumed || now.screen === under;
      under = now.screen;
    }
    visit = { screen: now.screen, ante: now.ante, ms: 0, keys: {}, resumed: resumed };
  }
  function close() {
    if (!visit) return;
    push({ kind: 'screen', screen: visit.screen, ante: visit.ante, ms: Math.round(visit.ms),
           keys: visit.keys, target: visit.resumed ? 'resumed' : '' });
    visit = null;
  }
  function tick() {
    var t = performance.now();
    var dt = Math.min(t - lastTick, 1000);
    lastTick = t;
    if (document.hidden) return;
    if (visit && t - lastInput < IDLE_MS) visit.ms += dt;
    var now = current();
    if (!visit) open(now, false);
    else if (now.screen !== visit.screen) { close(); open(now, false); }
    else visit.ante = now.ante;
  }
  setInterval(tick, POLL_MS);
  setInterval(flush, FLUSH_MS);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      close();
      flush();
    } else {
      lastTick = lastInput = performance.now();
      if (!visit) open(current(), true); // Still set when the page was opened in a background tab.
    }
  });
  // Safari can unload without a visibilitychange.
  window.addEventListener('pagehide', function () { close(); flush(); });

  // ── Game buttons (keyboard, gamepad and touch all end up in simulateInput) ──
  var BUTTONS = { 0: 'B', 2: 'Select', 3: 'Start', 4: 'Up', 5: 'Down', 6: 'Left', 7: 'Right',
                  8: 'A', 10: 'L', 11: 'R' };
  var held = {};
  var lastPress = 0;
  function count(name) {
    if (visit) visit.keys[name] = (visit.keys[name] || 0) + 1;
  }
  emu && emu.on('start', function () {
    loadMs = Math.round(performance.now());
    var manager = emu.gameManager;
    var original = manager.simulateInput;
    manager.simulateInput = function (player, index, value) {
      lastPress = lastInput = performance.now();
      if (value && !held[index] && BUTTONS[index]) count(BUTTONS[index]);
      held[index] = !!value;
      return original.apply(manager, arguments);
    };
  });
  // Keys the game ignored. Only the number is counted, never which key.
  window.addEventListener('keydown', function (e) {
    lastInput = performance.now();
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|f|h)$/i.test(e.key)) return;
    if (!visit || !started || !helpEl.hidden || emulatorBusy()) return;
    setTimeout(function () { if (lastPress < e.timeStamp) count('ignored'); }, 0);
  }, true);

  // ── Clicks and taps ───────────────────────────────────────────
  function gamePoint(e) {
    // The 240x160 picture is centred in the canvas, or at its top when the window is taller than wide.
    var box = emu.canvas.getBoundingClientRect();
    var scale = Math.min(box.width / 240, box.height / 160);
    var x = Math.floor((e.clientX - box.left - (box.width - 240 * scale) / 2) / scale);
    var top = box.height > box.width ? 0 : (box.height - 160 * scale) / 2;
    var y = Math.floor((e.clientY - box.top - top) / scale);
    return x >= 0 && x < 240 && y >= 0 && y < 160 ? { x: x, y: y } : null;
  }
  function slug(text) {
    return text.trim().split('\n')[0].toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30);
  }
  function describe(e) {
    var el = e.target;
    if (!(el instanceof Element)) return null;
    if (emu && el === emu.canvas) {
      var p = gamePoint(e);
      return p ? { target: 'game', x: p.x, y: p.y } : { target: 'black_bars' };
    }
    if (el.closest('.ejs_virtualGamepad_parent')) return null; // Already counted as game buttons.
    var bar = el.closest('.ejs_menu_bar button');
    if (bar) return { target: 'toolbar:' + slug(bar.textContent) };
    // Popups can contain text people typed (cheats, netplay names), so they get no label.
    if (el.closest('.ejs_popup_container')) return { target: 'emulator_popup' };
    if (el.closest('.ejs_menu_bar, .ejs_settings_parent')) return { target: 'emulator_settings' };
    var own = el.closest('button, a');
    if (own) return { target: 'page:' + (own.id || slug(own.textContent)) };
    return { target: helpEl.contains(el) ? 'page:help_text' : 'page:background' };
  }
  window.addEventListener('pointerdown', function (e) {
    lastInput = performance.now();
    var click = describe(e);
    if (!click || !visit) return;
    click.kind = 'click';
    click.screen = visit.screen;
    push(click);
  }, true);

  open(current(), false);
})();
