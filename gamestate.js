// Reads the current screen from the game's own memory: `game_sm` and `g_game_vars` in
// source/game.c of GBALATRO/balatro-gba. The page cannot see it otherwise, the game is one canvas.
//
// gameState() returns { screen, round, ante, money, row }, or null while the game is still booting.
var gameState = (function () {
  'use strict';

  // struct { active_update; state_infos; num_infos; state; registered } followed by g_game_vars.
  // Same RAM addresses in v0.2.2 and v0.2.3. v1.1 has no such table and is not searched.
  // Check the address again before adding a new ROM version.
  var STATE_INFOS = 0x03004ff8, NUM_STATES = 11;
  var ROUND = 15, ANTE = 16, MONEY = 17; // Words from the start of game_sm.
  var ROW = { round: 271, shop: 547 };   // Cursor row: selection.y of the round and shop grids.
  var STATES = ['splash', 'main_menu', 'options', 'run_setup', 'run_setup', 'round', 'round_end',
                'shop', 'blind_select', 'lose', 'win'];
  var SCAN_WORDS = 1 << 22;
  var ram = null, at = -1, scanFrom = 0;

  function isLive(i) {
    // The ROM image holds a copy of the table too, but only the running one has an update function.
    return ram[i + 1] === STATE_INFOS && ram[i + 2] === NUM_STATES && ram[i] !== 0;
  }
  function read() {
    var screen = STATES[ram[at + 3]];
    return screen ? { screen: screen, round: ram[at + ROUND], ante: ram[at + ANTE], money: ram[at + MONEY] | 0,
                      row: ROW[screen] ? ram[at + ROW[screen]] : null } : null;
  }

  return function () {
    if (!started) return null;
    if (romVersion === '1.1') return { screen: 'game', round: 0, ante: 0, money: 0 };
    var heap = emu.gameManager.Module.HEAPU8;
    if (!ram || ram.buffer !== heap.buffer) ram = new Uint32Array(heap.buffer);
    if (at >= 0 && isLive(at)) return read();
    at = -1;
    // Search a slice per call so the game does not stutter.
    var end = Math.min(scanFrom + SCAN_WORDS, ram.length - ROW.shop);
    for (var i = scanFrom; i < end; i++) {
      if (ram[i + 1] === STATE_INFOS && isLive(i)) { at = i; scanFrom = 0; return read(); }
    }
    scanFrom = end >= ram.length - ROW.shop ? 0 : end;
    return null;
  };
})();
