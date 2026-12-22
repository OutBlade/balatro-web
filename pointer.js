// Mouse and touch control. The game only knows the d-pad, so a click moves the game's own cursor to
// what was clicked and then presses the button. Cards and jokers are looked up in the game's memory.
var pointerPlaying = false; // Read by usage.js: these presses are not the player's own.
var clickTarget = function () { return 'nothing'; }; // What a click would hit, for usage.js.

(function () {
  'use strict';
  if (!emu || romVersion === '1.1') return;

  var UP = 4, DOWN = 5, LEFT = 6, RIGHT = 7;
  var HOLD_MS = 350;

  // Words from the start of game_sm, like in gamestate.js. Same in v0.2.2 and v0.2.3.
  // A grid is the struct { rows; num_rows; selection.x; selection.y }.
  var GRID = { main_menu: 178, options: 226, round: 268, deck: 342, seed: 358, shop: 544, over: 156 };
  var OWNED_JOKERS = -2961, SHOP_ITEMS = -724;         // List { head; tail; len }
  var HAND = 77, HAND_TOP = 93, HAND_SELECTED = 94, HAND_STATE = 96, HAND_READY = 1;
  var BLIND = 34, SETTINGS = 43;                       // Bytes: current blind; speed, music, sound
  var SETUP_STATE = 340, SHOP_STATE = 540, BLIND_STATE = 139, READY = 1;

  var peek = gameState.peek, follow = gameState.follow;
  var tip = document.getElementById('tip');

  function inside(p, left, top, right, bottom) { return p.x >= left && p.x < right && p.y >= top && p.y < bottom; }
  function byte(word, index) { return (peek(word) >>> (8 * index)) & 255; }

  // ── Where cards and jokers are ────────────────────────────────
  // SpriteObject { sprite; tx; ty; x; y; ... } in 1/256 pixels. A card is 24 px wide in a 32 px sprite.
  function onSprite(p, object, reach) {
    var x = (follow(object, 3) | 0) >> 8, y = (follow(object, 4) | 0) >> 8;
    return inside(p, x + 4, y, x + 28, Math.max(y + 32, reach || 0));
  }
  function inList(p, list) {
    var node = peek(list), count = Math.min(peek(list + 2), 16);
    for (var i = 0; i < count && node; i++) { // ListNode { prev; next; data }
      if (onSprite(p, follow(node, 2))) return i;
      node = follow(node, 1);
    }
    return -1;
  }
  function inHand(p) {
    var top = peek(HAND_TOP) | 0;
    // Card 0 is the rightmost one and lies on top. The cursor counts from the left.
    for (var i = 0; i <= top && i < 16; i++) {
      var card = peek(HAND + i);
      if (card && onSprite(p, card, 124)) return top - i;
    }
    return -1;
  }

  // ── What a click means on each screen ─────────────────────────
  // { id, grid, x, y, press } or { id, run }. Coordinates are game pixels, 240 x 160.
  function button(id, grid, x, y) { return { id: id, grid: grid, x: x, y: y, press: BTN.A }; }

  var SCREENS = {
    splash: function () { return { id: 'skip', run: function () { return press(BTN.A); } }; },
    round_end: function () { return { id: 'cash_out', run: function () { return press(BTN.A); } }; },
    main_menu: function (p) {
      if (inside(p, 86, 119, 120, 139)) return button('play', 'main_menu', 0, 0);
      if (inside(p, 120, 119, 155, 139)) return button('options', 'main_menu', 1, 0);
    },
    run_setup: function (p) {
      var seed = peek(SETUP_STATE) === 1, grid = seed ? 'seed' : 'deck', row = seed ? 4 : 1;
      if (inside(p, 42, 116, 134, 132)) return button('play', grid, 0, row);
      if (inside(p, 34, 132, 206, 148)) return button('back', grid, 0, row + 1);
      if (!seed) {
        if (inside(p, 138, 116, 154, 132)) return button('use_seed', grid, 1, 1);
        if (inside(p, 154, 116, 198, 132)) return button('seed', grid, 2, 1);
        return;
      }
      if (inside(p, 138, 116, 198, 132)) return button('deck', grid, 1, 4);
      if (inside(p, 40, 53, 200, 109)) {
        var column = Math.floor((p.x - 40) / 16), line = Math.floor((p.y - 53) / 14);
        // The last line has a double-width key at each end.
        if (line === 3) column = column < 2 ? 0 : column > 7 ? 7 : column - 1;
        return button('key_' + line + '_' + column, grid, column, line);
      }
    },
    options: function (p) {
      if (inside(p, 84, 24, 98, 42)) return step('slower', LEFT);
      if (inside(p, 98, 24, 156, 42)) return step('faster', RIGHT);
      if (inside(p, 46, 55, 130, 73)) return button('contrast', 'options', 0, 1);
      if (inside(p, 142, 55, 186, 73)) return button('big', 'options', 1, 1);
      if (inside(p, 34, 84, 206, 102)) return volume('music', p, 2, 1);
      if (inside(p, 34, 108, 206, 126)) return volume('sound', p, 3, 2);
      if (inside(p, 43, 132, 118, 148)) return button('save', 'options', 0, 4);
      if (inside(p, 122, 132, 197, 148)) return button('cancel', 'options', 1, 4);
    },
    blind_select: function (p) {
      var blind = Math.min(byte(BLIND, 0), 2), left = 73 + 40 * blind;
      if (inside(p, left, 53, left + 38, 114)) return blindButton('select_blind', UP);
      if (blind < 2 && inside(p, left, 131, left + 38, 150)) return blindButton('skip_blind', DOWN);
    },
    round: function (p) {
      var i = inHand(p);
      if (i >= 0) return button('card_' + i, 'round', i, 1);
      if (inside(p, 82, 126, 118, 147)) return handButton('play_hand', BTN.L);
      if (inside(p, 162, 126, 198, 147)) return handButton('discard', BTN.R);
      if (inside(p, 119, 135, 140, 149)) return button('sort_rank', 'round', 1, 2);
      if (inside(p, 140, 135, 161, 149)) return button('sort_suit', 'round', 2, 2);
      return ownedJoker(p, 'round');
    },
    shop: function (p) {
      if (inside(p, 80, 67, 114, 87)) return button('next_round', 'shop', 0, 1);
      if (inside(p, 80, 87, 114, 107)) return button('reroll', 'shop', 0, 2);
      var i = inList(p, SHOP_ITEMS);
      if (i >= 0) return joker('shop_joker_' + i, 'shop', i + 1, 1, BTN.A, SHOP_ITEMS, 'buy');
      return ownedJoker(p, 'shop');
    },
    lose: gameOver, win: gameOver
  };
  function gameOver(p) {
    if (inside(p, 30, 87, 108, 106)) return button('reuse_seed', 'over', 0, 0);
    if (inside(p, 42, 108, 111, 125)) return button('new_run', 'over', 0, 1);
    if (inside(p, 114, 108, 198, 125)) return button('main_menu', 'over', 1, 1);
  }
  function ownedJoker(p, grid) {
    var i = inList(p, OWNED_JOKERS);
    if (i >= 0) return joker('joker_' + i, grid, i, 0, BTN.L, OWNED_JOKERS, 'sell');
  }

  function step(id, direction) {
    return { id: id, run: async function () { if (await moveTo(GRID.options, 0, 0)) await press(direction); } };
  }
  function volume(id, p, row, index) {
    var wanted = Math.max(0, Math.min(5, Math.round((p.x - 39) / 162 * 5)));
    return { id: id, run: async function () {
      if (!await moveTo(GRID.options, 0, row)) return;
      for (var i = 0; i < 6 && byte(SETTINGS, index) !== wanted; i++) {
        await press(byte(SETTINGS, index) < wanted ? RIGHT : LEFT);
      }
    } };
  }
  function blindButton(id, direction) {
    return { id: id, run: async function () { await press(direction); await press(BTN.A); } };
  }
  function handButton(id, key) {
    return { id: id, run: async function () {
      if (!peek(HAND_SELECTED)) return say('Select cards first');
      // Play and Discard work from the hand, wherever the cursor is in it.
      if (await moveTo(GRID.round, null, 1)) await press(key);
    } };
  }
  // The first click picks a joker, the second one buys or sells it. Nobody should sell by accident.
  function joker(id, grid, x, y, key, list, verb) {
    var g = GRID[grid];
    return { id: id, hold: grid === 'shop', grid: grid, x: x, y: y, run: async function () {
      if (peek(g + 2) !== x || peek(g + 3) !== y || chosen !== id) {
        if (!await moveTo(g, x, y)) return;
        chosen = id;
        return say((touchFirst ? 'Tap' : 'Click') + ' again to ' + verb + (grid === 'shop' ? ', hold to read' : ''));
      }
      var before = peek(list + 2);
      chosen = null;
      await press(key);
      await frames(4);
      if (verb === 'buy' && peek(list + 2) === before) say('Not enough money or no free joker slot');
      else tip.hidden = true;
    } };
  }

  // ── Pressing buttons ──────────────────────────────────────────
  function pause(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  async function frames(count) {
    var end = emu.gameManager.getFrameNum() + count, limit = performance.now() + 500;
    while (emu.gameManager.getFrameNum() < end && performance.now() < limit) await pause(4);
  }
  async function press(key, length) {
    send(key, 1);
    await frames(length || 2);
    send(key, 0);
    await frames(length || 2);
  }
  function send(key, value) {
    pointerPlaying = true;
    emu.gameManager.simulateInput(0, key, value);
    pointerPlaying = false;
  }
  // Moves the cursor with the d-pad and checks the result after each step. x = null: any column.
  async function moveTo(grid, x, y) {
    for (var i = 0, stuck = 0; i < 40 && stuck < 5; i++) {
      var atX = peek(grid + 2) | 0, atY = peek(grid + 3) | 0;
      if (atY === y && (x === null || atX === x)) return true;
      var key;
      if (atY !== y) {
        key = atY < y ? DOWN : UP;
        if (grid === GRID.shop && atY === 1 && y === 2 && atX > 0) key = LEFT; // Reroll is only below Next Round.
      } else {
        key = atX < x ? RIGHT : LEFT;
        // The hand and the seed keyboard wrap around: take the short way.
        var width = grid === GRID.round && y === 1 ? (peek(HAND_TOP) | 0) + 1 : grid === GRID.seed && y < 4 ? (y < 3 ? 10 : 8) : 0;
        if (width && Math.abs(atX - x) * 2 > width) key = key === LEFT ? RIGHT : LEFT;
      }
      await press(key, stuck ? 2 : 1); // One frame is enough unless the game skipped it.
      stuck = peek(grid + 2) === atX >>> 0 && peek(grid + 3) === atY >>> 0 ? stuck + 1 : 0;
    }
    return false;
  }

  // ── Clicks ────────────────────────────────────────────────────
  var queue = [], busy = false, chosen = null, down = null, tipTimer;

  function say(text) {
    tip.textContent = text;
    tip.hidden = false;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tip.hidden = true; }, 2500);
  }
  function ready(screen) {
    if (screen === 'round') return (peek(HAND_STATE) & 255) === HAND_READY;
    if (screen === 'shop') return peek(SHOP_STATE) === READY;
    if (screen === 'blind_select') return peek(BLIND_STATE) === READY;
    return true;
  }
  function find(e) {
    if (!started || emu.paused || emulatorBusy() || !helpEl.hidden) return null;
    var p = gamePoint(e), now = p && gameState();
    var target = now && SCREENS[now.screen] && ready(now.screen) && SCREENS[now.screen](p);
    if (!target) return null;
    target.screen = now.screen;
    return target;
  }
  clickTarget = function (e) {
    var target = find(e);
    return target ? target.id.replace(/_?\d+/g, '') : 'nothing';
  };
  async function work() {
    if (busy) return;
    busy = true;
    try {
      while (queue.length) {
        var target = queue.shift();
        var limit = performance.now() + 600;
        while (!ready(target.screen) && performance.now() < limit) await pause(16);
        var now = gameState();
        if (!now || now.screen !== target.screen || !ready(target.screen)) { queue = []; break; }
        if (target.run) await target.run();
        else if (await moveTo(GRID[target.grid], target.x, target.y)) await press(target.press);
        if (!target.hold) chosen = target.id.indexOf('joker_') === 0 ? chosen : null;
      }
    } finally { busy = false; }
  }
  async function read(hold) { // Held on a joker in the shop: show its description until release.
    hold.reading = true;
    while (busy) await pause(16);
    busy = true;
    tip.hidden = true;
    try {
      if (await moveTo(GRID.shop, hold.target.x, hold.target.y)) {
        chosen = hold.target.id;
        send(BTN.B, 1);
        do { await pause(16); } while (down === hold);
        await frames(4);
        send(BTN.B, 0);
      }
    } finally { busy = false; }
  }
  function release() {
    if (down) clearTimeout(down.timer);
    down = null;
  }

  window.addEventListener('pointerdown', function (e) {
    release();
    if (e.target !== emu.canvas || e.button !== 0 || !e.isPrimary) return;
    var target = find(e);
    if (!target) return;
    var hold = down = { target: target };
    if (target.hold) hold.timer = setTimeout(function () { read(hold); }, HOLD_MS);
  }, true);
  window.addEventListener('pointerup', function (e) {
    var hold = down;
    release();
    if (!hold || hold.reading) return;
    var target = find(e);
    if (target && target.id === hold.target.id && queue.length < 8) { queue.push(target); work(); }
  }, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse' && e.target === emu.canvas) emu.canvas.style.cursor = find(e) ? 'pointer' : '';
  }, { capture: true, passive: true });
})();
