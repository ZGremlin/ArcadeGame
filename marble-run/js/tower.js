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
      { id: 6, type: 'flipper', x: 21, y: 10, flip: false },
      { id: 7, type: 'cannon', x: 24, y: 13, angle: 76, power: 4 },
      { id: 8, type: 'pinwheel', x: 22, y: 8, flip: true } // bonus: only a flip reaches it
    ] };
  };

  // Private browsing can refuse storage. The game still works, it just forgets.
  function read(key) {
    try { return JSON.parse(root.localStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, value) {
    try { root.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* not saved */ }
  }
  var BEST = 'marble-run.best.v1', TOWER = 'marble-run.tower.v1', TESTS = 'marble-run.tests.v1', MUTE = 'marble-run.mute.v1';

  function whole(n, lo, hi) { return typeof n === 'number' && n === Math.round(n) && n >= lo && n <= hi; }
  function usable(t) { // ignore anything damaged instead of breaking the game
    if (!t || !Array.isArray(t.pieces)) return false;
    var used = {}, ids = {};
    return t.pieces.every(function (p) {
      var type = p && MR.pieceTypes.hasOwnProperty(p.type) && MR.pieceTypes[p.type];
      if (!type || !whole(p.x, 0, C.COLS) || !whole(p.y, 0, C.ROWS) || !whole(p.id, 1, 1e9) || ids[p.id]) return false;
      ids[p.id] = true;
      used[p.type] = (used[p.type] || 0) + 1;
      if (used[p.type] > type.supply) return false;
      if (p.type === 'ramp') return MR.rampShapes.some(function (s) { return s.w === p.w && s.h === p.h; });
      if (p.type === 'spring') return MR.springAngles.indexOf(p.tilt) >= 0;
      if (p.type === 'cannon') return whole(p.angle, 0, 180) && whole(p.power, 0, C.CANNON_MAX_POWER);
      return true;
    });
  }
  MR.storage = {
    loadBest: function () { var b = read(BEST); return typeof b === 'number' && isFinite(b) ? b : 0; },
    saveBest: function (n) { write(BEST, n); },
    loadTower: function () { var t = read(TOWER); return usable(t) ? t : null; },
    saveTower: function (t) { write(TOWER, t); },
    loadTests: function () { var n = read(TESTS); return whole(n, 0, C.TESTS) ? n : C.TESTS; },
    saveTests: function (n) { write(TESTS, n); },
    loadMute: function () { return read(MUTE) === true; },
    saveMute: function (on) { write(MUTE, on); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
