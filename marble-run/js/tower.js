// Saving things in the browser, and the starter tower the sandbox used to open with
// (still used by the automatic checks, and to recognise old saves).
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
  function drop(key) {
    try { root.localStorage.removeItem(key); } catch (e) { /* nothing was saved */ }
  }
  function key(level, what) { return level.id === 'free' ? 'marble-run.' + what + '.v1' : 'marble-run.' + level.id + '.' + what + '.v1'; }
  // The sandbox has kept its first name, 'free'. Its page moved to a new name when it became empty: see oldPage.
  function towerKey(level) { return level.open ? 'marble-run.tower.v2' : key(level, 'tower'); }
  var TESTS = 'marble-run.tests.v1', MUTE = 'marble-run.mute.v1', PLACE = 'marble-run.level.v1', ACTION = 'marble-run.camera.v1', COINS = 'marble-run.coins.v1', GAME = 'marble-run.game.v1', COLOR = 'marble-run.marble.v1';

  // The sandbox used to begin with a starter tower, a start and a cup. If the player built something
  // there, bring it over with its ball and cup. An untouched starter makes way for the empty page.
  function oldPage(level) {
    var t = read('marble-run.tower.v1'), id;
    if (!usable(t, level) || !t.pieces.length || oldStarter(t)) return null;
    id = t.pieces.reduce(function (n, p) { return Math.max(n, p.id); }, 0);
    var at = t.start || { x: 2, y: 1 };
    var page = { pieces: [{ id: id + 1, type: 'ball', x: at.x, y: at.y }, { id: id + 2, type: 'cup', x: 29, y: 14 }].concat(t.pieces) };
    return usable(page, level) ? page : null;
  }
  function oldStarter(t) {
    var p = t.pieces;
    if (JSON.stringify(p) === JSON.stringify(MR.starterTower().pieces)) return true;
    return p.length === 8 && [72, 76].some(function (angle) {
      var old = MR.starterTower().pieces;
      Object.assign(old[5], { x: 21, y: 10 }); Object.assign(old[6], { x: 24, y: 13, angle: angle, power: 4 }); Object.assign(old[7], { x: 22, y: 8, flip: true });
      return JSON.stringify(old) === JSON.stringify(p);
    });
  }

  function whole(n, lo, hi) { return typeof n === 'number' && n === Math.round(n) && n >= lo && n <= hi; }
  function usable(t, level) { // ignore anything damaged instead of breaking the game
    if (!t || !Array.isArray(t.pieces)) return false;
    var used = {}, ids = {}, page = MR.pageOf(level);
    return t.pieces.every(function (p) {
      var type = p && MR.pieceTypes.hasOwnProperty(p.type) && MR.pieceTypes[p.type];
      if (!type || !whole(p.x, 0, page.cols) || !whole(p.y, 0, page.rows) || !whole(p.id, 1, 1e9) || ids[p.id]) return false;
      ids[p.id] = true;
      used[p.type] = (used[p.type] || 0) + 1;
      if (used[p.type] > MR.supply(level, p.type)) return false;
      if (p.type === 'ramp') return MR.rampShapes.some(function (s) { return s.w === p.w && s.h === p.h; });
      if (p.type === 'spring') return MR.springAngles.indexOf(p.tilt) >= 0;
      if (type.valid) return type.valid(p, page);
      return true;
    });
  }
  // Levels used to open with a piece or two in place. A saved page with just those, untouched, was not
  // built by the player, so it makes way for the empty one. These are fingerprints of those pages.
  var OPENINGS = {
    'm-steps': 1715574657, 'm-longshot': 1721972274, 'm-sling': 98784886, 'm-bounce': -155090380, 'm-gap': 1716635744,
    'm-breeze': -1625221503, 'm-tip': -1946108935, 'm-bend': -1961111516, 'm-flick': 752068108, 'm-slope': -204697506,
    'm-punch': -358517219, 'm-balance': 1206521594, 'm-post': -1528428663, 'm-loop': -1108104215, 'm-wheel': -2139232249,
    'm-hop': 234854720, 'm-stairs': -1069473230, 'm-gale': 1013716929, 'm-fair': 1891280349, 'm-road': 1211586299,
    'm-climb': 370213131, 'm-relay': -979546668, 'm-cross': -2086588319, 'm-bridge': -1199340645, 'm-tower': -1731787358,
    'm-roller': -1441243805, 'm-works': -668979387, 'm-express': 164502395, 'm-needle': -669142384, 'm-tour': -1146186081
  };
  function print(text) { for (var n = 0, i = 0; i < text.length; i++) n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0; return n; }
  MR.storage = {
    loadBest: function (level) { var b = read(key(level, 'best')); return typeof b === 'number' && isFinite(b) ? b : 0; },
    saveBest: function (level, n) { write(key(level, 'best'), n); },
    loadStars: function (level) { var n = read(key(level, 'stars')); return whole(n, 0, 3) ? n : 0; },
    saveStars: function (level, n) { write(key(level, 'stars'), n); },
    loadTower: function (level) {
      var t = read(towerKey(level));
      if (usable(t, level) && print(JSON.stringify(t.pieces)) !== OPENINGS[level.id]) return t;
      return level.open ? oldPage(level) : null;
    },
    saveTower: function (level, t) { write(towerKey(level), t); },
    // Pieces bought for a level, and coins (null before the shop's first day).
    loadExtra: function (level) {
      var was = read(key(level, 'extra')), extra = {};
      if (was && !level.open) MR.shop.kinds.forEach(function (t) { if (whole(was[t], 1, MR.shop.most)) extra[t] = was[t]; });
      return extra;
    },
    saveExtra: function (level) { write(key(level, 'extra'), level.extra); },
    loadCoins: function () { var n = read(COINS); return whole(n, 0, 1e9) ? n : null; },
    saveCoins: function (n) { write(COINS, n); },
    loadPlace: function () { return MR.level(read(PLACE)); },
    savePlace: function (level) { write(PLACE, level.id); },
    // The level that Continue Game goes back to, or null. Before the start menu this was worked out from the last page open.
    loadGame: function () {
      var l = MR.level(read(GAME)), place = MR.level(read(PLACE)), s = MR.storage;
      if (l.targets) return l;
      if (place.targets) return place;
      return MR.levels.filter(function (l) { return s.played(l); }).pop() || null;
    },
    saveGame: function (level) { write(GAME, level.id); },
    played: function (level) { // has anything been done in this level?
      var t = this.loadTower(level);
      return !!level.targets && (this.loadStars(level) > 0 || this.loadBest(level) > 0 || Object.keys(this.loadExtra(level)).length > 0 || !!(t && t.pieces.length));
    },
    // A new game: every level as if it had never been played. The sandbox and the settings are left alone.
    clearGame: function () {
      MR.levels.forEach(function (l) { if (l.targets) ['best', 'stars', 'tower', 'extra'].forEach(function (what) { drop(key(l, what)); }); });
      [GAME, COINS, TESTS].forEach(drop);
    },
    loadColor: function () { var c = read(COLOR); return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : MR.marbleColors[0]; },
    saveColor: function (c) { write(COLOR, c); },
    loadTests: function () { var n = read(TESTS); return whole(n, 0, C.TESTS) ? n : C.TESTS; },
    saveTests: function (n) { write(TESTS, n); },
    loadMute: function () { return read(MUTE) === true; },
    saveMute: function (on) { write(MUTE, on); },
    loadAction: function (usual) { var on = read(ACTION); return typeof on === 'boolean' ? on : usual; },   // the action camera
    saveAction: function (on) { write(ACTION, on); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
