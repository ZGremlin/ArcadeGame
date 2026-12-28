// The starter tower, and saving things in the browser.
(function (root) {
  'use strict';
  var MR = root.MR;

  MR.starterTower = function () {
    return { pieces: [
      { id: 1, type: 'ramp', x: 1, y: 3, w: 6, h: 2, flip: false },
      { id: 2, type: 'pinwheel', x: 10, y: 6, flip: true },
      { id: 3, type: 'ramp', x: 1, y: 10, w: 6, h: 1, flip: false },
      { id: 4, type: 'spring', x: 9, y: 14, tilt: 15 },
      { id: 5, type: 'ramp', x: 14, y: 9, w: 6, h: 1, flip: false },
      { id: 6, type: 'flipper', x: 21, y: 10, flip: false },
      { id: 7, type: 'cannon', x: 24, y: 13, angle: 72, power: 4 },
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
  var BEST = 'marble-run.best.v1', TOWER = 'marble-run.tower.v1';

  function usable(t) {
    return !!t && Array.isArray(t.pieces) && t.pieces.every(function (p) {
      return p && MR.pieceTypes[p.type] && isFinite(p.x) && isFinite(p.y);
    });
  }
  MR.storage = {
    loadBest: function () { var b = read(BEST); return typeof b === 'number' && isFinite(b) ? b : 0; },
    saveBest: function (n) { write(BEST, n); },
    loadTower: function () { var t = read(TOWER); return usable(t) ? t : null; },
    saveTower: function (t) { write(TOWER, t); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
