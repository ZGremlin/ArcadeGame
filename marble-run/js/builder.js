// Building rules: how many pieces are left, what fits where, undo and redo.
// Knows nothing about the mouse or the screen.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL;

  // ---- Do two pieces overlap? ----
  function side(ax, ay, bx, by, px, py) { return (bx - ax) * (py - ay) - (by - ay) * (px - ax); }
  function cross(a, b) {
    return side(a.ax, a.ay, a.bx, a.by, b.ax, b.ay) * side(a.ax, a.ay, a.bx, a.by, b.bx, b.by) < 0 &&
           side(b.ax, b.ay, b.bx, b.by, a.ax, a.ay) * side(b.ax, b.ay, b.bx, b.by, a.bx, a.by) < 0;
  }
  function pointToBar(px, py, s) {
    var ex = s.bx - s.ax, ey = s.by - s.ay, l = ex * ex + ey * ey;
    var t = l ? Math.max(0, Math.min(1, ((px - s.ax) * ex + (py - s.ay) * ey) / l)) : 0;
    return Math.hypot(px - s.ax - ex * t, py - s.ay - ey * t);
  }
  MR.pointToBar = pointToBar;
  function gap(a, b) {
    var d = cross(a, b) ? 0 : Math.min(pointToBar(a.ax, a.ay, b), pointToBar(a.bx, a.by, b),
      pointToBar(b.ax, b.ay, a), pointToBar(b.bx, b.by, a));
    return d - a.r - b.r;
  }

  // All the room a piece needs, including where the flipper swings and a
  // marble's width in front of the cannon.
  function room(p) {
    var type = MR.pieceTypes[p.type], bars = type.bars(p, 0);
    if (p.type === 'flipper') bars = bars.concat(type.bars(p, 0.5)[0], type.bars(p, 1)[0]);
    if (p.type === 'cannon') {
      var d = MR.cannonAim(p), X = p.x * G, Y = p.y * G;
      bars.push({ ax: X, ay: Y, bx: X + d.x * 78, by: Y + d.y * 78, r: C.MARBLE_R + 1 });
    }
    return bars;
  }

  function rampClash(a, b) { // ramps may join or touch at an end, but not cross or lie on top of each other
    if (cross(a, b)) return true;
    var dx = a.bx - a.ax, dy = a.by - a.ay;
    if (side(a.ax, a.ay, a.bx, a.by, b.ax, b.ay) !== 0 || side(a.ax, a.ay, a.bx, a.by, b.bx, b.by) !== 0) return false;
    var len = dx * dx + dy * dy;
    var t0 = ((b.ax - a.ax) * dx + (b.ay - a.ay) * dy) / len, t1 = ((b.bx - a.ax) * dx + (b.by - a.ay) * dy) / len;
    return Math.min(1, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > 1e-6;
  }
  function clash(p, q) {
    var a = room(p), b = room(q);
    if (p.type === 'ramp' && q.type === 'ramp') return rampClash(a[0], b[0]);
    var ramp = p.type === 'ramp' ? p : q.type === 'ramp' ? q : null, other = ramp === p ? q : p;
    if (ramp && other.type === 'flipper') {   // a ramp may lead straight onto the flipper's hinge
      var r = MR.pieceTypes.ramp.bars(ramp)[0], X = other.x * G, Y = other.y * G;
      if ((r.ax === X && r.ay === Y) || (r.bx === X && r.by === Y)) {
        // ...as long as it arrives from behind it or from above.
        var fx = r.ax === X && r.ay === Y ? r.bx : r.ax;
        return other.flip ? fx < X : fx > X;
      }
    }
    return a.some(function (s) { return b.some(function (t) { return gap(s, t) < -1; }); });
  }

  function cupRoom(cup) {
    var x = cup.x * G, y = cup.y * G;
    return MR.cupBars(cup).concat({ ax: x - 66, ay: y, bx: x + 66, by: y, r: 4 });
  }

  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  function Builder(tower, level) {
    this.open(tower, level);
    this.onChange = function () {};
  }
  var B = Builder.prototype;

  // Start working on another tower, with nothing to undo yet.
  B.open = function (tower, level) {
    this.tower = tower; this.level = level || MR.levels[0];
    this.past = []; this.future = [];
    this.heldBack = null;                 // the tower before a drag that is still going on
  };

  B.find = function (id) { return this.tower.pieces.filter(function (p) { return p.id === id; })[0] || null; };
  B.left = function (type) {
    return (this.level.supply[type] || 0) - this.tower.pieces.filter(function (p) { return p.type === type; }).length;
  };

  // Would this piece fit? A piece never clashes with itself (same id).
  B.fits = function (p) {
    var bars = room(p), start = this.level.start, ok = bars.every(function (s) {
      return s.ax >= 0 && s.bx >= 0 && s.ax <= C.WIDTH && s.bx <= C.WIDTH && s.ay >= 0 && s.by >= 0 && s.ay <= C.HEIGHT && s.by <= C.HEIGHT &&
        pointToBar(start.x * G, start.y * G, s) > C.MARBLE_R + s.r + 2;
    });
    return ok && !cupRoom(this.level.cup).some(function (c) { return bars.some(function (s) { return gap(c, s) < -1; }); }) &&
      !this.tower.pieces.some(function (q) { return q.id !== p.id && clash(p, q); });
  };

  // ---- Making changes ----
  B.remember = function (before) {
    this.past.push(before);
    if (this.past.length > 200) this.past.shift();
    this.future.length = 0;
  };
  B.apply = function (edit) {
    if (!this.heldBack) this.remember(copy(this.tower));
    edit(this.tower);
    this.onChange();
  };
  // Between begin() and end(), many small changes count as one step for undo.
  B.begin = function () { if (!this.heldBack) this.heldBack = copy(this.tower); };
  B.end = function () {
    var before = this.heldBack;
    this.heldBack = null;
    if (before && JSON.stringify(before) !== JSON.stringify(this.tower)) { this.remember(before); this.onChange(); }
  };

  B.add = function (p) { // returns the new piece, or null when it can't go there
    if (this.left(p.type) <= 0) return null;
    var piece = copy(p);
    piece.id = this.tower.pieces.reduce(function (n, q) { return Math.max(n, q.id); }, 0) + 1;
    if (!this.fits(piece)) return null;
    this.apply(function (t) { t.pieces.push(piece); });
    return piece;
  };
  B.change = function (id, to) {
    var p = this.find(id), next, key, different = false;
    if (!p) return false;
    next = copy(p);
    for (key in to) { if (next[key] !== to[key]) different = true; next[key] = to[key]; }
    if (!different) return true;
    if (!this.fits(next)) return false;
    this.apply(function () { for (key in to) p[key] = to[key]; });
    return true;
  };
  B.remove = function (id) {
    if (!this.find(id)) return;
    this.apply(function (t) { t.pieces = t.pieces.filter(function (p) { return p.id !== id; }); });
  };
  B.replace = function (tower) {
    if (JSON.stringify(tower) !== JSON.stringify(this.tower)) this.apply(function (t) { t.pieces = tower.pieces; });
  };
  B.undo = function () {
    if (!this.past.length) return false;
    this.future.push(copy(this.tower)); this.tower.pieces = this.past.pop().pieces; this.onChange(); return true;
  };
  B.redo = function () {
    if (!this.future.length) return false;
    this.past.push(copy(this.tower)); this.tower.pieces = this.future.pop().pieces; this.onChange(); return true;
  };

  // ---- Turning, flipping and resizing: each returns the new settings ----
  MR.edits = {
    turns: function (p) { // every position after this one, in order
      var out = [], i, k;
      if (p.type === 'ramp') {
        var sizes = MR.rampShapes.filter(function (s) { return s.w === p.w; });
        for (i = 1; i < sizes.length; i++) out.push({ h: sizes[(p.h + i) % sizes.length].h });
      } else if (p.type === 'spring') {
        k = MR.springAngles.indexOf(p.tilt);
        for (i = 1; i < MR.springAngles.length; i++) out.push({ tilt: MR.springAngles[(k + i) % MR.springAngles.length] });
      } else if (p.type === 'cannon') {
        for (i = 1; i < 19; i++) out.push({ angle: (Math.round(p.angle / 10) - i + 38) % 19 * 10 });
      }
      return out;
    },
    flip: function (p) {
      if (p.type === 'spring') return { tilt: -p.tilt || 0 };
      if (p.type === 'cannon') return { angle: 180 - p.angle };
      if (p.type === 'ramp') return { flip: !p.flip, x: p.x + (p.flip ? -p.w : p.w) }; // stays in the same place
      return { flip: !p.flip };
    },
    length: function (p) { return { w: p.w === 6 ? 3 : 6, h: p.w === 6 ? Math.min(p.h, 3) : p.h }; },
    // Drag one end of a ramp; the other end stays put.
    rampEnd: function (p, highEnd, x, y) {
      var d = p.flip ? -1 : 1, fx = highEnd ? p.x + d * p.w : p.x, fy = highEnd ? p.y + p.h : p.y, options = [];
      MR.rampShapes.forEach(function (s) {
        [1, -1].forEach(function (dir) {          // the moving end, to either side, above or below
          [1, -1].forEach(function (down) {
            if (s.h === 0 && down < 0) return;
            var ex = fx + dir * s.w, ey = fy + down * s.h, fixedIsHigh = down > 0;
            options.push({ far: Math.hypot(ex * G - x, ey * G - y), to: {
              x: fixedIsHigh ? fx : ex, y: fixedIsHigh ? fy : ey, w: s.w, h: s.h, flip: (fixedIsHigh ? dir : -dir) < 0
            }, endIsHigh: !fixedIsHigh });
          });
        });
      });
      return options.sort(function (a, b) { return a.far - b.far; });
    }
  };

  // A fresh piece of each kind, as it comes out of the tray.
  MR.freshPiece = function (type, x, y) {
    var p = { id: -1, type: type, x: x, y: y };
    if (type === 'ramp') { p.w = 6; p.h = 1; p.flip = false; }
    if (type === 'pinwheel' || type === 'flipper') p.flip = false;
    if (type === 'spring') p.tilt = 0;
    if (type === 'cannon') { p.angle = 60; p.power = 8; }
    return p;
  };

  // Find a way to fit a new piece at a clicked spot: as it comes, then turned,
  // flipped or shortened, then the neighbouring grid points.
  B.fitNear = function (type, x, y) {
    if (this.left(type) <= 0) return null;
    var around = [[0, 0], [0, -1], [1, 0], [-1, 0], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]], i, k, p, self = this;
    function ways(q) {
      var list = [q];
      MR.edits.turns(q).forEach(function (t) { list.push(Object.assign({}, q, t)); });
      return list;
    }
    for (i = 0; i < around.length; i++) {
      p = MR.freshPiece(type, x + around[i][0], y + around[i][1]);
      var all = ways(p);
      if (type === 'ramp') {
        all = all.concat(ways(Object.assign({}, p, { w: 3 })), ways(Object.assign({}, p, { flip: true })), ways(Object.assign({}, p, { w: 3, flip: true })));
      } else if (p.flip === false) all.push(Object.assign({}, p, { flip: true }));
      for (k = 0; k < all.length; k++) if (self.fits(all[k])) return all[k];
    }
    return null;
  };

  MR.Builder = Builder;
})(typeof window !== 'undefined' ? window : globalThis);
