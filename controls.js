// Key bindings and the Enter key. Bindings live in the emulator's own settings, so the controls
// card and the emulator's "Control Settings" always show the same keys.
var lastInputAt = 0; // Read by autosave.js.

var keyBindings = (function () {
  'use strict';

  var DEFAULTS = {};
  DEFAULTS[BTN.B] = 27; DEFAULTS[BTN.A] = 32; DEFAULTS[BTN.L] = 13; DEFAULTS[BTN.R] = 8;
  DEFAULTS[4] = 38; DEFAULTS[5] = 40; DEFAULTS[6] = 37; DEFAULTS[7] = 39;
  var NAMES = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 27: 'Esc', 32: 'Space',
                37: '\u2190', 38: '\u2191', 39: '\u2192', 40: '\u2193' };
  var RESERVED = [70, 72, 122]; // F, H, F11

  var buttons = Array.from(document.querySelectorAll('[data-bind]'));
  var note = document.getElementById('keys-note');
  var waiting = null; // The button that waits for a key.

  function keyName(code) {
    var name = NAMES[code] || (emu.keyMap && emu.keyMap[code]) || 'Key ' + code;
    return name.length === 1 ? name.toUpperCase() : name.charAt(0).toUpperCase() + name.slice(1);
  }
  function keyOf(index) {
    var control = started && emu.controls[0][index];
    return (control && control.value) || DEFAULTS[index];
  }
  function show() {
    buttons.forEach(function (b) {
      b.textContent = b === waiting ? 'Press a key' : keyName(keyOf(b.dataset.bind));
      b.classList.toggle('waiting', b === waiting);
      b.disabled = !started;
    });
    // The second key set only works while the player has not given those keys another job.
    document.querySelectorAll('[data-alias]').forEach(function (el) {
      el.hidden = boundByUser(Number(el.dataset.alias));
    });
  }
  function set(index, code) {
    var control = emu.controls[0][index] || (emu.controls[0][index] = {});
    control.value = code;
  }
  function stop(message) {
    waiting = null;
    note.textContent = message || 'Click a key to change it.';
    show();
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      if (waiting === b) return stop();
      waiting = b;
      note.textContent = 'Press the new key now, or click again to cancel.';
      show();
    });
  });
  document.getElementById('keys-reset').addEventListener('click', function () {
    if (!started) return;
    Object.keys(DEFAULTS).forEach(function (index) { set(index, DEFAULTS[index]); });
    emu.saveSettings();
    stop('All keys are back to normal.');
  });

  // Enter (Play hand) confirms wherever there is no hand to play. Works for every input device.
  function confirms() {
    var now = gameState();
    if (!now || now.screen === 'game') return false;
    if (now.screen === 'round') return now.row === 2; // Buttons below the hand.
    if (now.screen === 'shop') return now.row !== 0;  // Row 0 are the jokers, where it sells.
    return true;
  }
  emu && emu.on('start', function () {
    var manager = emu.gameManager;
    var original = manager.simulateInput;
    var sentAsA = false;
    manager.simulateInput = function (player, index, value) {
      lastInputAt = Date.now();
      if (Number(index) === BTN.L) {
        if (value) sentAsA = confirms();
        if (sentAsA) index = BTN.A;
        if (!value) sentAsA = false;
      }
      return original.call(manager, player, index, value);
    };
    show();
  });
  stop();

  return {
    waiting: function () { return !!waiting; },
    refresh: function () { stop(); },
    // Takes the next key press for the waiting button. A key in use elsewhere swaps places.
    take: function (code) {
      if (RESERVED.indexOf(code) >= 0) {
        note.textContent = keyName(code) + ' is used by this page. Press another key.';
        return;
      }
      var index = waiting.dataset.bind;
      var old = keyOf(index);
      var other = buttons.find(function (b) { return b !== waiting && keyOf(b.dataset.bind) === code; });
      [2, 3].forEach(function (unused) { // Start and Select do nothing in this game: free their keys.
        if (keyOf(unused) === code) set(unused, 0);
      });
      if (other) set(other.dataset.bind, old);
      set(index, code);
      emu.saveSettings();
      stop(other ? 'Saved. The two keys swapped places.' : 'Saved.');
    }
  };
})();
