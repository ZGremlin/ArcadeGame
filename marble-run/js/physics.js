// Marble movement. Knows nothing about points, drawing or the mouse.
// It only reports what happened through world.events.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;

  function World(tower, level) {
    var self = this;
    this.level = level = level || MR.levels[0];
    var start = MR.startOf(tower, level) || { x: 1, y: 1 };
    this.cup = MR.cupOf(tower, level);
    this.page = MR.pageOf(level);
    this.tick = 0;
    this.distance = 0;
    this.ending = null;       // 'cup' | 'left' | 'stopped' | 'time'
    this.events = [];
    this.held = null;         // the piece holding the marble, if any
    this.heldTicks = 0;
    this.holdTicks = 0;
    this.turn = 0;            // the player turning the revolver: 1 up, -1 down
    this.waited = 0;          // steps spent waiting for the player to fire it
    this.marble = { x: start.x * C.CELL, y: start.y * C.CELL, vx: 0, vy: 0, spin: 0 };
    this.touching = null;     // last surface touched this tick, for rolling
    this.track = null; this.trackTick = -1000;   // the last piece of track it was on, and when
    this.stillX = this.marble.x; this.stillY = this.marble.y; this.stillTicks = 0;
    // Always in the same order, so it can't matter which piece was placed first.
    this.bodies = tower.pieces.filter(function (p) { return !MR.pieceTypes[p.type].fixture; }).sort(function (a, b) {
      return a.x - b.x || a.y - b.y || (a.type < b.type ? -1 : a.type > b.type ? 1 : (a.w - b.w) || (a.h - b.h) || a.flip - b.flip || (a.size || 0) - (b.size || 0));
    }).map(function (p) {
      var type = MR.pieceTypes[p.type];
      return {
        piece: p, type: type, bars: type.bars(p, 0), shots: type.launches,
        lastTouch: -1000, ignore: false,
        swing: 0, swingMode: 'rest', swingRate: 0, holdTicks: 0, swingUsed: false, lastGust: -1000
      };
    });
    if (this.cup) this.bodies.push({ piece: null, type: { bounce: 0.2 }, bars: MR.cupBars(this.cup), shots: 0, lastTouch: -1000 });
    this.flippers = this.bodies.filter(function (b) { return b.piece && b.piece.type === 'flipper'; });
    this.movers = this.bodies.filter(function (b) { return b.piece && (b.type.move || b.piece.type === 'flipper'); });
    this.fans = this.bodies.filter(function (b) { return b.type.blow; });
    this.emit = function (kind, body, strength) {
      self.events.push({ kind: kind, body: body, piece: body ? body.piece : null,
        x: self.marble.x, y: self.marble.y, strength: strength || 0, tick: self.tick });
    };
    this.hold = function (body) {
      self.held = body; self.heldTicks = 0;
      self.holdTicks = Math.round(C.CANNON_PAUSE / C.DT);
      self.marble.vx = self.marble.vy = 0;
      self.emit('catch', body);
    };
  }

  function boxOf(bars) {
    var o = { of: bars, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, i, s, far;
    for (i = 0; i < bars.length; i++) {
      s = bars[i]; far = s.r + C.MARBLE_R + 1;
      o.x0 = Math.min(o.x0, s.ax - far, s.bx - far); o.x1 = Math.max(o.x1, s.ax + far, s.bx + far);
      o.y0 = Math.min(o.y0, s.ay - far, s.by - far); o.y1 = Math.max(o.y1, s.ay + far, s.by + far);
    }
    return o;
  }

  // Deepest overlap between the marble and anything solid.
  var hit = { depth: 0, nx: 0, ny: 0, px: 0, py: 0, bar: null, body: null };
  function deepest(world) {
    var m = world.marble;
    hit.depth = 0; hit.body = null;
    for (var i = 0; i < world.bodies.length; i++) {
      if (!world.bodies[i].ignore) overlap(world.bodies[i], m);
    }
    return hit.body !== null;
  }
  function overlap(body, m) {
    var o = body.box;                      // a quick look first: is the marble anywhere near?
    if (!o || o.of !== body.bars) o = body.box = boxOf(body.bars);
    if (m.x < o.x0 || m.x > o.x1 || m.y < o.y0 || m.y > o.y1) return;
    for (var j = 0; j < body.bars.length; j++) {
      var s = body.bars[j], ex = s.bx - s.ax, ey = s.by - s.ay, len2 = ex * ex + ey * ey;
      var t = len2 > 0 ? ((m.x - s.ax) * ex + (m.y - s.ay) * ey) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      var px = s.ax + ex * t, py = s.ay + ey * t, dx = m.x - px, dy = m.y - py;
      var reach = C.MARBLE_R + s.r, d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach) continue;
      var d = Math.sqrt(d2);
      if (reach - d > hit.depth + 1e-9) {
        hit.depth = reach - d; hit.body = body; hit.bar = s; hit.px = px; hit.py = py;
        if (d > 1e-9) { hit.nx = dx / d; hit.ny = dy / d; } else { hit.nx = 0; hit.ny = -1; }
      }
    }
  }

  // A straight piece makes a smooth join with the track next to it: the marble rolls round
  // the corner and keeps its speed, with no hop.
  function join(world, body, nx, ny) {
    var m = world.marble, from = world.track, next = world.tick - world.trackTick <= 2;
    world.track = body; world.trackTick = world.tick;
    if (!from || from === body || !next || !(from.type.joins || body.type.joins) || body.type.hoop) return false;
    var vn = m.vx * nx + m.vy * ny, speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    if (vn >= 0 || -vn > speed * 0.75) return false;
    m.vx -= vn * nx; m.vy -= vn * ny;
    var now = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    m.vx *= speed / now; m.vy *= speed / now;
    world.touching = { nx: nx, ny: ny };
    return true;
  }

  function respond(world) {
    var m = world.marble, body = hit.body, nx = hit.nx, ny = hit.ny;
    m.x += nx * (hit.depth + 1e-6); m.y += ny * (hit.depth + 1e-6);
    if (body.piece && world.tick - body.lastTouch > 1) world.emit('touch', body);
    body.lastTouch = world.tick;
    if (body.type.track && join(world, body, nx, ny)) return;
    if (body.type.hit && body.type.hit(world, body, hit)) return;

    // The piece's own movement at the point of contact.
    var sx = 0, sy = 0;
    if (body.swingRate && hit.bar.name === 'arm') {
      sx = -(hit.py - hit.bar.ay) * body.swingRate; sy = (hit.px - hit.bar.ax) * body.swingRate;
    }
    if (body.swingRate && body.type.spins) {
      sx = -(hit.py - body.piece.y * C.CELL) * body.swingRate; sy = (hit.px - body.piece.x * C.CELL) * body.swingRate;
    }
    var vn = (m.vx - sx) * nx + (m.vy - sy) * ny;
    if (vn < 0) {
      var e = -vn > C.QUIET_HIT ? body.type.bounce : 0;
      m.vx -= (1 + e) * vn * nx; m.vy -= (1 + e) * vn * ny;
      if (-vn > C.QUIET_HIT) world.emit('bump', body, -vn);
      if (body.swingMode === 'up' && !body.swingUsed && hit.bar.name === 'arm') {
        body.swingUsed = true; body.shots--;
        world.emit('launch', body, -vn);
      }
    }
    world.touching = { nx: nx, ny: ny };
  }

  function moveFlipper(f, dt) {
    var full = MR.rad(C.FLIPPER_SWING), side = f.piece.flip ? -1 : 1;
    f.swingRate = 0;
    if (f.swingMode === 'up') {
      f.swing = Math.min(1, f.swing + C.FLIPPER_UP_SPEED * dt / full);
      f.swingRate = -C.FLIPPER_UP_SPEED * side;
      if (f.swing >= 1) { f.swingMode = 'hold'; f.holdTicks = Math.round(C.FLIPPER_HOLD / C.DT); }
    } else if (f.swingMode === 'down') {
      f.swing = Math.max(0, f.swing - C.FLIPPER_DOWN_SPEED * dt / full);
      f.swingRate = C.FLIPPER_DOWN_SPEED * side;
      if (f.swing <= 0) f.swingMode = 'rest';
    } else return;
    f.bars = f.type.bars(f.piece, f.swing);
  }

  function moveOne(world, b, dt) { if (b.type.move) b.type.move(world, b, dt); else moveFlipper(b, dt); }

  function capSpeed(m) {
    var s2 = m.vx * m.vx + m.vy * m.vy;
    if (s2 > C.MAX_SPEED * C.MAX_SPEED) {
      var k = C.MAX_SPEED / Math.sqrt(s2);
      m.vx *= k; m.vy *= k;
    }
  }

  World.prototype.pressFlippers = function () {
    this.flippers.forEach(function (f) {
      if (f.swingMode !== 'rest' || f.shots <= 0) return;
      f.swingMode = 'up'; f.swingUsed = false;
      this.emit('swing', f);
    }, this);
  };

  // The revolver that is waiting for the player to aim and fire, if any.
  World.prototype.gun = function () { return this.held && this.held.ready ? this.held : null; };
  // Point it at a spot on the page.
  World.prototype.aimAt = function (x, y) {
    var b = this.gun(), p = b && b.piece;
    if (!b) return;
    var deg = Math.atan2(p.y * C.CELL - y, (x - p.x * C.CELL) * (p.flip ? -1 : 1)) * 180 / Math.PI;
    if (deg < -100) deg = 180;             // up and behind it
    b.want = Math.max(C.GUN_LOW, Math.min(C.GUN_HIGH, Math.round(deg)));
  };

  World.prototype.fire = function (body) {
    var d = MR.aimOf(body.piece), m = this.marble, from = body.type.muzzle && body.type.muzzle(body.piece);
    m.x = from ? from.x : body.piece.x * C.CELL; m.y = from ? from.y : body.piece.y * C.CELL;
    m.vx = d.x * d.speed; m.vy = d.y * d.speed;
    body.shots--;
    body.ignore = true;       // it is inside the barrel until it clears the muzzle
    this.held = null;
    this.emit('launch', body, d.speed);
  };

  // Advance exactly one 1/240 second step.
  World.prototype.step = function (pressed) {
    if (this.ending) return;
    var m = this.marble, i, j, k;
    this.tick++;
    if (pressed && !(this.held && this.held.type.press && this.held.type.press(this, this.held))) this.pressFlippers();
    for (i = 0; i < this.flippers.length; i++) {
      var f = this.flippers[i];
      if (f.swingMode === 'hold' && --f.holdTicks <= 0) f.swingMode = 'down';
    }

    if (this.held) {
      var b = this.held, p = b.piece, hx = m.x, hy = m.y;
      for (i = 0; i < this.movers.length; i++) moveOne(this, this.movers[i], C.DT);
      this.stillTicks = 0;
      if (b.type.carry) {
        b.type.carry(this, b, ++this.heldTicks);
        if (b.type.travels) this.distance += Math.sqrt((m.x - hx) * (m.x - hx) + (m.y - hy) * (m.y - hy));
      } else {
        m.x += (p.x * C.CELL - m.x) * 0.08; m.y += (p.y * C.CELL - m.y) * 0.08;
        if (--this.holdTicks <= 0) this.fire(b);
      }
    } else {
      var barrel = null;
      for (i = 0; i < this.bodies.length; i++) if (this.bodies[i].ignore) barrel = this.bodies[i];
      if (!barrel) m.vy += C.GRAVITY * C.DT;   // the barrel guides it straight out
      if (!barrel) for (i = 0; i < this.fans.length; i++) this.fans[i].type.blow(this, this.fans[i]);
      capSpeed(m);
      this.touching = null;
      var x0 = m.x, y0 = m.y, swinging = false;
      for (i = 0; i < this.flippers.length; i++) if (this.flippers[i].swingMode !== 'rest') swinging = true;
      var speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
      if (swinging) speed = Math.max(speed, C.FLIPPER_LEN * C.FLIPPER_UP_SPEED);
      for (i = 0; i < this.movers.length; i++) if (this.movers[i].type.pace) speed = Math.max(speed, this.movers[i].type.pace(this.movers[i]));
      var parts = Math.max(1, Math.ceil(speed * C.DT / C.MAX_TRAVEL)), dt = C.DT / parts;

      for (k = 0; k < parts && !this.held; k++) {
        var px = m.x, py = m.y, before = this.movers.map(function (q) { return [q.swing, q.bars, q.swingMode]; });
        for (i = 0; i < this.movers.length; i++) moveOne(this, this.movers[i], dt);
        m.x += m.vx * dt; m.y += m.vy * dt;
        for (j = 0; j < 12 && !this.held && deepest(this); j++) respond(this);
        if (!this.held && deepest(this) && hit.depth > 0.05) {
          // Squeezed with nowhere to go: put everything back where it was a
          // moment ago instead of letting the marble be forced through.
          m.x = px; m.y = py; m.vx = m.vy = 0;
          for (i = 0; i < this.movers.length; i++) {
            var q = this.movers[i];
            q.swing = before[i][0]; q.bars = before[i][1];
            q.swingMode = before[i][2] === 'up' ? 'down' : before[i][2];
            if (q.type.jam) q.type.jam(q);
          }
        }
        capSpeed(m);
      }
      this.distance += Math.sqrt((m.x - x0) * (m.x - x0) + (m.y - y0) * (m.y - y0));

      if (this.touching && !this.held) {   // rolling
        var tx = -this.touching.ny, ty = this.touching.nx, vt = m.vx * tx + m.vy * ty;
        var slow = Math.min(Math.abs(vt), (C.ROLL_DRAG + C.ROLL_DAMP * Math.abs(vt)) * C.DT);
        if (vt < 0) slow = -slow;
        m.vx -= tx * slow; m.vy -= ty * slow;
        m.spin = vt / C.MARBLE_R;
      }
      if (barrel && !this.held) {
        hit.depth = 0; hit.body = null; overlap(barrel, m);
        var aim = MR.aimOf(barrel.piece), along = (m.x - barrel.piece.x * C.CELL) * aim.x + (m.y - barrel.piece.y * C.CELL) * aim.y;
        if (hit.body === null && (!barrel.type.pulls || along > 0)) barrel.ignore = false;
        else if (m.vx * aim.x + m.vy * aim.y < aim.speed * 0.5) { // something blocked the muzzle
          barrel.ignore = false;
          if (barrel.shots > 0) this.hold(barrel); else this.jammed = true;
        }
      }
    }
    this.checkEnding();
  };

  World.prototype.checkEnding = function () {
    var m = this.marble, R = C.MARBLE_R;
    if (this.held) return;
    if (this.jammed) this.ending = 'stopped';
    else if (this.cup && MR.inCup(this.cup, m.x, m.y)) this.ending = 'cup';
    else if (m.x < -R || m.x > this.page.w + R || m.y < -R || m.y > this.page.h + R) this.ending = 'left';
    else {
      var dx = m.x - this.stillX, dy = m.y - this.stillY;
      if (dx * dx + dy * dy > C.STILL_DISTANCE * C.STILL_DISTANCE) {
        this.stillX = m.x; this.stillY = m.y; this.stillTicks = 0;
      } else if (++this.stillTicks * C.DT >= C.STILL_TIME) this.ending = 'stopped';
    }
    if (!this.ending && (this.tick - this.waited) * C.DT >= this.page.time) this.ending = 'time';
    if (this.ending) this.emit('end', null);
  };

  MR.World = World;

  // Where a cannon or slingshot shot goes, using the real movement code, up to the first hit.
  MR.cannonPath = function (tower, piece, level) {
    var w = new World(tower, level), pts = [], body = null, i;
    w.bodies.forEach(function (b) { if (b.piece === piece) body = b; });
    w.fire(body); w.events.length = 0;
    for (i = 0; i < 240 * 5 && !w.ending; i++) {
      w.step(false);
      if (w.events.some(function (e) { return e.kind === 'touch' || e.kind === 'bump' || e.kind === 'catch'; })) break;
      if (!body.ignore && i % 7 === 0) pts.push({ x: w.marble.x, y: w.marble.y });
    }
    pts.push({ x: w.marble.x, y: w.marble.y });
    return pts;
  };
})(typeof window !== 'undefined' ? window : globalThis);
