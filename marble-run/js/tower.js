// The starter tower, and saving things in the browser.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;

  MR.starterTower = function () {
    return { pieces: [
      { id: 1, type: 'ramp', x: 1, y: 3, w: 6, h: 2, flip: false },
      { id: 2, type: 'pinwheel', x: 10, y: 6, flip: true },
      { id: 3, type: 'ramp', x: 1, y: 10, w: 6, h: 1, flip: false },
      { id: 4, type: 'spring', x: 9, y: 14, tilt: 15 },
      { id: 5, type: 'ramp', x: 14, y: 9, w: 6, h: 1, flip: false },
      { id: 6, type: 'flipper', x: 20, y: 10, flip: false },
      { id: 7, type: 'cannon', x: 23, y: 12, angle: 80, power: 8 },
      { id: 8, type: 'pinwheel', x: 20, y: 4, flip: false } // bonus: only a flip reaches it
    ] };
  };

  // Private browsing can refuse storage. The game still works, it just forgets.
  function read(key) {
    try { return JSON.parse(root.localStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, value) {
    try { root.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* not saved */ }
  }
  // Free build keeps the names it had before levels existed, so nothing saved is lost.
  function key(level, what) { return level.id === 'free' ? 'marble-run.' + what + '.v1' : 'marble-run.' + level.id + '.' + what + '.v1'; }
  var TESTS = 'marble-run.tests.v1', MUTE = 'marble-run.mute.v1', PLACE = 'marble-run.level.v1';

  // An untouched starter tower from an earlier version is swapped for today's.
  function oldStarter(t) {
    var p = t.pieces;
    return p.length === 8 && [72, 76].some(function (angle) {
      var old = MR.starterTower().pieces;
      Object.assign(old[5], { x: 21, y: 10 }); Object.assign(old[6], { x: 24, y: 13, angle: angle, power: 4 }); Object.assign(old[7], { x: 22, y: 8, flip: true });
      return JSON.stringify(old) === JSON.stringify(p);
    });
  }

  function whole(n, lo, hi) { return typeof n === 'number' && n === Math.round(n) && n >= lo && n <= hi; }
  function usable(t, level) { // ignore anything damaged instead of breaking the game
    if (!t || !Array.isArray(t.pieces)) return false;
    var used = {}, ids = {};
    if (t.start && !(whole(t.start.x, 1, C.COLS - 1) && whole(t.start.y, 1, C.ROWS - 1))) return false;
    return t.pieces.every(function (p) {
      var type = p && MR.pieceTypes.hasOwnProperty(p.type) && MR.pieceTypes[p.type];
      if (!type || !whole(p.x, 0, C.COLS) || !whole(p.y, 0, C.ROWS) || !whole(p.id, 1, 1e9) || ids[p.id]) return false;
      ids[p.id] = true;
      used[p.type] = (used[p.type] || 0) + 1;
      if (used[p.type] > (level.supply[p.type] || 0)) return false;
      if (p.type === 'ramp') return MR.rampShapes.some(function (s) { return s.w === p.w && s.h === p.h; });
      if (p.type === 'spring') return MR.springAngles.indexOf(p.tilt) >= 0;
      if (type.valid) return type.valid(p);
      return true;
    });
  }
  MR.storage = {
    loadBest: function (level) { var b = read(key(level, 'best')); return typeof b === 'number' && isFinite(b) ? b : 0; },
    saveBest: function (level, n) { write(key(level, 'best'), n); },
    loadStars: function (level) { var n = read(key(level, 'stars')); return whole(n, 0, 3) ? n : 0; },
    saveStars: function (level, n) { write(key(level, 'stars'), n); },
    loadTower: function (level) { var t = read(key(level, 'tower')); return usable(t, level) && !oldStarter(t) && (t.pieces.length || !level.opening) ? t : null; },
    saveTower: function (level, t) { write(key(level, 'tower'), t); },
    loadPlace: function () { return MR.level(read(PLACE)); },
    savePlace: function (level) { write(PLACE, level.id); },
    loadTests: function () { var n = read(TESTS); return whole(n, 0, C.TESTS) ? n : C.TESTS; },
    saveTests: function (n) { write(TESTS, n); },
    loadMute: function () { return read(MUTE) === true; },
    saveMute: function (on) { write(MUTE, on); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
