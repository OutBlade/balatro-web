// Reads the current screen from the game's own memory: `game_sm` and `g_game_vars` in
// source/game.c of GBALATRO/balatro-gba. The page cannot see it otherwise, the game is one canvas.
//
// gameState() returns { screen, round, ante, money, row }, or null while the game is still booting.
// gameState.peek(word) reads a word relative to game_sm, gameState.follow(pointer, word) behind a pointer.
// gamePoint(event) turns a click into game pixels.
var gameState = (function () {
  'use strict';

  // struct { active_update; state_infos; num_infos; state; registered } followed by g_game_vars.
  // Same RAM addresses in v0.2.2 and v0.2.3. v1.1 has no such table and is not searched.
  // Check the address again before adding a new ROM version.
  var GAME_SM = 0x03004f48, STATE_INFOS = 0x03004ff8, NUM_STATES = 11;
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

  function refresh() { // The view goes stale when the emulator's memory grows.
    var heap = emu.gameManager.Module.HEAPU8;
    if (!ram || ram.buffer !== heap.buffer) ram = new Uint32Array(heap.buffer);
  }
  function peek(word) { refresh(); return at < 0 ? 0 : ram[at + word]; }
  function follow(pointer, word) {
    if (pointer >>> 15 !== 0x03000000 >>> 15) return 0; // All game data lives in the 32 KB fast RAM.
    return peek((pointer - GAME_SM) / 4 + word);
  }

  function state() {
    if (!started) return null;
    if (romVersion === '1.1') return { screen: 'game', round: 0, ante: 0, money: 0 };
    refresh();
    if (at >= 0 && isLive(at)) return read();
    at = -1;
    // Search a slice per call so the game does not stutter.
    var end = Math.min(scanFrom + SCAN_WORDS, ram.length - ROW.shop);
    for (var i = scanFrom; i < end; i++) {
      if (ram[i + 1] === STATE_INFOS && isLive(i)) { at = i; scanFrom = 0; return read(); }
    }
    scanFrom = end >= ram.length - ROW.shop ? 0 : end;
    return null;
  }
  state.peek = peek;
  state.follow = follow;
  return state;
})();

function gamePoint(e) {
  // The 240x160 picture is centred in the canvas, or at its top when the window is taller than wide.
  var box = emu.canvas.getBoundingClientRect();
  var scale = Math.min(box.width / 240, box.height / 160);
  var x = Math.floor((e.clientX - box.left - (box.width - 240 * scale) / 2) / scale);
  var top = box.height > box.width ? 0 : (box.height - 160 * scale) / 2;
  var y = Math.floor((e.clientY - box.top - top) / scale);
  return x >= 0 && x < 240 && y >= 0 && y < 160 ? { x: x, y: y } : null;
}
