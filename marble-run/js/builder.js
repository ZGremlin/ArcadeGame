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
    if (type.sweep) type.sweep.forEach(function (s) { bars = bars.concat(type.bars(p, s)); });
    if (type.room) bars = bars.concat(type.room(p));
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
  // Shaped ramps are many short bars. They may touch another ramp near their ends, but not in the middle.
  function trackClash(a, b) {
    function middle(s, t) {
      for (var i = 3; i < s.length - 2; i++) if (t.some(function (o) { return pointToBar(s[i].ax, s[i].ay, o) < 14; })) return true;
      return false;
    }
    return a.some(function (s) { return b.some(function (t) { return rampClash(s, t); }); }) || middle(a, b) || middle(b, a);
  }
  // A loop: ramps may join the ends of its track, but nothing may touch the ring or the ride inside.
  function hoopClash(p, a, q, b) {
    var hp = MR.pieceTypes[p.type].hoop, hq = MR.pieceTypes[q.type].hoop;
    return a.some(function (s, i) {
      return b.some(function (t, j) { return (!hp || !i) && (!hq || !j) ? rampClash(s, t) : gap(s, t) < -1; });
    });
  }
  function track(p) { return MR.pieceTypes[p.type].track; }
  function near(a, b) { // a quick check first, so a page full of pieces stays quick to build on
    function box(s) {
      return s.reduce(function (o, t) {
        return [Math.min(o[0], t.ax - t.r, t.bx - t.r), Math.min(o[1], t.ay - t.r, t.by - t.r), Math.max(o[2], t.ax + t.r, t.bx + t.r), Math.max(o[3], t.ay + t.r, t.by + t.r)];
      }, [1e9, 1e9, -1e9, -1e9]);
    }
    var m = box(a), n = box(b);
    return m[0] < n[2] + 20 && n[0] < m[2] + 20 && m[1] < n[3] + 20 && n[1] < m[3] + 20;
  }
  function inside(ball, cup) { return cup.type === 'cup' && Math.abs(ball.x - cup.x) <= 1 && ball.y >= cup.y && ball.y <= cup.y + 2; }
  function clash(p, q) {
    var a = room(p), b = room(q);
    if ((p.type === 'ball' && inside(p, q)) || (q.type === 'ball' && inside(q, p))) return true;
    if (!near(a, b)) return false;
    if (track(p) && track(q)) return MR.pieceTypes[p.type].hoop || MR.pieceTypes[q.type].hoop ? hoopClash(p, a, q, b) : trackClash(a, b);
    var ramp = track(p) ? p : track(q) ? q : null, other = ramp === p ? q : p;
    if (ramp && other.type === 'flipper') {   // a ramp may lead straight onto the flipper's hinge
      var all = MR.pieceTypes[ramp.type].bars(ramp).slice(0, MR.pieceTypes[ramp.type].hoop ? 1 : undefined), X = other.x * G, Y = other.y * G;
      var r = { ax: all[0].ax, ay: all[0].ay, bx: all[all.length - 1].bx, by: all[all.length - 1].by };
      if ((r.ax === X && r.ay === Y) || (r.bx === X && r.by === Y)) {
        // ...as long as it arrives from behind it or from above.
        var fx = r.ax === X && r.ay === Y ? r.bx : r.ax;
        return other.flip ? fx < X : fx > X;
      }
    }
    return a.some(function (s) { return b.some(function (t) { return gap(s, t) < -1; }); });
  }

  function put(tower, from) { tower.pieces = from.pieces; }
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

  B.start = function () { return MR.startOf(this.tower, this.level); };   // null until the sandbox has a ball
  B.cup = function () { return MR.cupOf(this.tower, this.level); };

  // Would this piece fit? A piece never clashes with itself (same id).
  B.fits = function (p) {
    var type = MR.pieceTypes[p.type], page = MR.pageOf(this.level);
    if (type.valid && type.fixture && !type.valid(p, page)) return false;
    return room(p).every(function (s) {
      return s.ax >= 0 && s.bx >= 0 && s.ax <= page.w && s.bx <= page.w && s.ay >= 0 && s.by >= 0 && s.ay <= page.h && s.by <= page.h;
    }) && !MR.fixtures(this.level).concat(this.tower.pieces).some(function (q) {
      return q.id !== p.id && Math.abs(q.x - p.x) < 20 && Math.abs(q.y - p.y) < 20 && clash(p, q);   // nothing reaches 10 squares
    });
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
    if (JSON.stringify(tower) !== JSON.stringify(this.tower)) this.apply(function (t) { put(t, tower); });
  };
  B.undo = function () {
    if (!this.past.length) return false;
    this.future.push(copy(this.tower)); put(this.tower, this.past.pop()); this.onChange(); return true;
  };
  B.redo = function () {
    if (!this.future.length) return false;
    this.past.push(copy(this.tower)); put(this.tower, this.future.pop()); this.onChange(); return true;
  };

  // ---- Turning, flipping and resizing: each returns the new settings ----
  MR.edits = {
    turns: function (p) { // every position after this one, in order
      var out = [], i, k, type = MR.pieceTypes[p.type];
      if (type.turns) return type.turns(p);
      if (p.type === 'ramp') {
        var sizes = MR.rampShapes.filter(function (s) { return s.w === p.w; });
        for (i = 1; i < sizes.length; i++) out.push({ h: sizes[(p.h + i) % sizes.length].h });
      } else if (p.type === 'spring') {
        k = MR.springAngles.indexOf(p.tilt);
        for (i = 1; i < MR.springAngles.length; i++) out.push({ tilt: MR.springAngles[(k + i) % MR.springAngles.length] });
      }
      return out;
    },
    flip: function (p) {
      if (MR.pieceTypes[p.type].mirror) return MR.pieceTypes[p.type].mirror(p);
      if (p.type === 'spring') return { tilt: -p.tilt || 0 };
      if (p.type === 'cannon') return { angle: 180 - p.angle };
      if (p.type === 'ramp') return { flip: !p.flip, x: p.x + (p.flip ? -p.w : p.w) }; // stays in the same place
      return { flip: !p.flip };
    },
    // Ramps switch between long and short; curves step through their sizes. Other pieces: null.
    length: function (p) {
      var sizes = MR.pieceTypes[p.type].sizes, lengths = MR.pieceTypes[p.type].lengths;
      if (sizes) return { size: sizes[(sizes.indexOf(p.size || sizes[0]) + 1) % sizes.length] };
      if (lengths) return { w: lengths[(lengths.indexOf(p.w) + 1) % lengths.length] };
      return p.type === 'ramp' ? { w: p.w === 6 ? 3 : 6, h: p.w === 6 ? Math.min(p.h, 3) : p.h } : null;
    },
    // Drag one end of a ramp; the other end stays put.
    rampEnd: function (p, highEnd, x, y) {
      if (p.type === 'straight') return MR.pieceTypes.straight.lengths.map(function (w) {   // here the "high" end is the left one
        var ex = highEnd ? p.x + p.w - w : p.x + w;
        return { far: Math.abs(ex * G - x), to: { x: highEnd ? ex : p.x, w: w }, endIsHigh: highEnd };
      }).sort(function (a, b) { return a.far - b.far; });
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

  // Where the track of a piece begins and ends, in squares. A straight piece clicks onto these.
  MR.trackEnds = function (p) {
    if (p.type === 'flipper') return [{ x: p.x, y: p.y }];
    if (!track(p)) return [];
    var bars = MR.pieceTypes[p.type].bars(p), last = MR.pieceTypes[p.type].hoop ? bars[0] : bars[bars.length - 1];
    return [{ x: bars[0].ax / G, y: bars[0].ay / G }, { x: last.bx / G, y: last.by / G }].filter(function (e) {
      return Math.abs(e.x - Math.round(e.x)) + Math.abs(e.y - Math.round(e.y)) < 1e-6;
    }).map(function (e) { return { x: Math.round(e.x), y: Math.round(e.y) }; });
  };
  // A straight piece held at (x, y), not yet lined up with the squares: the nearest place where it joins other track.
  B.magnet = function (p, x, y) {
    var found = null, near = 0.9, self = this;
    this.tower.pieces.forEach(function (q) {
      if (q.id === p.id) return;
      MR.trackEnds(q).forEach(function (e) {
        [0, p.w].forEach(function (side) {
          var far = Math.hypot(e.x - side - x, e.y - y), at = Object.assign({}, p, { x: e.x - side, y: e.y });
          if (far < near && self.fits(at)) { near = far; found = { x: at.x, y: at.y }; }
        });
      });
    });
    return found;
  };

  // A fresh piece of each kind, as it comes out of the tray.
  MR.freshPiece = function (type, x, y) {
    var p = { id: -1, type: type, x: x, y: y };
    if (type === 'ramp') { p.w = 6; p.h = 1; p.flip = false; }
    if (type === 'pinwheel' || type === 'flipper') p.flip = false;
    if (type === 'spring') p.tilt = 0;
    if (type === 'cannon') { p.angle = 60; p.power = 8; }
    return Object.assign(p, MR.pieceTypes[type].fresh);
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
      } else if (type === 'straight') {
        [3, 2, 1].forEach(function (w) { all.push(Object.assign({}, p, { w: w })); });
      } else if (type === 'curve') {
        [2, 3].forEach(function (s) { all.push(Object.assign({}, p, { size: s }), Object.assign({}, p, { size: s, flip: true })); });
      } else if (p.flip === false) all.push(Object.assign({}, p, { flip: true }));
      for (k = 0; k < all.length; k++) if (self.fits(all[k])) return all[k];
    }
    return null;
  };

  MR.Builder = Builder;
})(typeof window !== 'undefined' ? window : globalThis);
