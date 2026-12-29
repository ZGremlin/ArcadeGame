// The later pieces: two shaped ramps, a loop, a see-saw, a bucket, a slingshot, a Ferris wheel,
// a boxing glove and a fan. The first five are in pieces.js.
//
// Besides bars, bounce and hit (see pieces.js), a piece here may have:
//   group             which tray tab it lives under: 'ramps', 'launch' or 'move'
//   fresh, valid      its settings when new, and a check used when loading a save
//   turns, mirror     what Rotate and Flip change
//   carry(world, body, n)   moves a marble it is holding; n counts steps since the catch
//   move(world, body, dt)   its own movement, and pace(body): how fast its edge goes
//   blow(world, body)       pushes the marble without touching it
//   room(p)           extra space it needs around it
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, T = MR.pieceTypes, bar = MR.bar;

  function dir(p) { return p.flip ? -1 : 1; }
  function yesNo(p) { return typeof p.flip === 'boolean'; }
  function smooth(k) { k = k < 0 ? 0 : k > 1 ? 1 : k; return k * k * (3 - 2 * k); }
  function chain(pts, name) { // a smooth curve made of short bars
    var out = [], i;
    for (i = 1; i < pts.length; i++) out.push(bar(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], C.RAMP_R, name));
    return out;
  }
  function others(list, now) { // every other choice, starting with the next one
    var k = list.indexOf(now), out = [], i;
    for (i = 1; i < list.length; i++) out.push(list[(k + i) % list.length]);
    return out;
  }

  // ---- Shaped ramps ----
  // A marble follows the bend and keeps its speed instead of tapping along each short bar.
  function glide(world, body, c) {
    var m = world.marble, vn = m.vx * c.nx + m.vy * c.ny, speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    world.touching = { nx: c.nx, ny: c.ny };
    if (vn >= 0) return true;
    if (-vn > C.QUIET_HIT && -vn > speed * 0.3) return false;   // a real knock, not a bend
    m.vx -= vn * c.nx; m.vy -= vn * c.ny;
    if (-vn > 12 && -vn <= speed * 0.3) {                       // only round a bend: a soft landing gains nothing
      var now = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
      if (now > 0) { m.vx *= speed / now; m.vy *= speed / now; }
    }
    return true;
  }
  T.curve = { // { x, y, size, flip } : (x,y) is the top; it ends flat, size squares across and down
    label: 'Curve', group: 'ramps', launches: 0, bounce: C.RAMP_BOUNCE, track: true, hit: glide,
    fresh: { size: 3, flip: false }, sizes: [2, 3, 4, 5],
    valid: function (p) { return yesNo(p) && T.curve.sizes.indexOf(p.size) >= 0; },
    bars: function (p) {
      var r = p.size * G, d = dir(p), pts = [], n = 14, i, a;
      for (i = 0; i <= n; i++) {
        a = MR.rad(90 * i / n);
        pts.push(i === n ? [(p.x + d * p.size) * G, (p.y + p.size) * G] : [p.x * G + d * r * (1 - MR.cos(a)), p.y * G + r * MR.sin(a)]);
      }
      return chain(pts);
    },
    mirror: function (p) { return { flip: !p.flip, x: p.x + (p.flip ? -p.size : p.size) }; }
  };
  T.jump = { // { x, y, flip } : (x,y) is the high end; it dips, then kicks up
    label: 'Ski jump', group: 'ramps', launches: 0, bounce: C.RAMP_BOUNCE, track: true, hit: glide,
    fresh: { flip: false }, valid: yesNo,
    bars: function (p) {
      var d = dir(p), pts = [], n = 16, i, t, u;
      for (i = 0; i <= n; i++) {
        t = i / n; u = 1 - t;
        pts.push([(p.x + d * (3 * u * u * t * 1.6 + 3 * u * t * t * 3.2 + t * t * t * 5)) * G,
          (p.y + 3 * u * u * t * 2.2 + 3 * u * t * t * 2.9 + t * t * t * 1.5) * G]);
      }
      return chain(pts);
    },
    mirror: function (p) { return { flip: !p.flip, x: p.x + (p.flip ? -5 : 5) }; }
  };

  // ---- Loop ----
  // The ring is open at the bottom, where the track leads in and out. Inside, the marble
  // rides the ring like a rail: gravity slows it going up and speeds it coming down.
  // Without enough speed it rolls back out the way it came. It works from either side.
  var LANE = 17.5;                                   // from the track to the middle of the marble
  MR.loopGap = function (p) {                        // how far the opening reaches either side of the bottom
    var r = p.size * G, c = 1 - 38 / r;
    return { x: r * Math.sqrt(1 - c * c), cos: c };
  };
  T.loop = { // { x, y, size } : (x,y) is the bottom of the ring, size its radius in squares
    label: 'Loop', group: 'ramps', launches: 0, bounce: 0.3, track: true, hoop: true, travels: true, sizes: [2, 3],
    fresh: { size: 2 }, mirror: function () { return null; },   // both sides are the same
    valid: function (p) { return T.loop.sizes.indexOf(p.size) >= 0; },
    bars: function (p) {
      var r = p.size * G, X = p.x * G, Y = p.y * G, gap = MR.loopGap(p), pts = [], n = 28, i, a, x, y;
      for (i = 0; i <= n; i++) {                     // round from the left of the opening to the right
        a = MR.rad(360 * i / n); x = -r * MR.sin(a); y = -r + r * MR.cos(a);
        if (MR.cos(a) < gap.cos) pts.push([X + x, Y + y]);
      }
      pts.unshift([X - gap.x, Y - 38]); pts.push([X + gap.x, Y - 38]);
      return [bar(X - r, Y, X + r, Y, C.RAMP_R, 'base')].concat(chain(pts, 'ring'));
    },
    room: function (p) {                             // nothing may stand where the marble rides
      var r = p.size * G - LANE, X = p.x * G, Y = p.y * G - p.size * G, out = [], n = 20, i, a, b;
      for (i = 0; i < n; i++) {
        a = MR.rad(360 * i / n); b = MR.rad(360 * (i + 1) / n);
        out.push(bar(X + r * MR.sin(a), Y + r * MR.cos(a), X + r * MR.sin(b), Y + r * MR.cos(b), C.MARBLE_R + 1));
      }
      return out;
    },
    hit: function (world, b, c) {
      if (c.bar.name !== 'base') return false;
      var m = world.marble, x = m.x - b.piece.x * G, v = m.vx, inside = MR.loopGap(b.piece).x - 5;
      if (c.ny > -0.9 || Math.abs(x) > inside || Math.abs(v) < 40 || (Math.abs(x) > inside - 12 && x * v > 0)) return glide(world, b, c);
      b.way = v > 0 ? 1 : -1; b.along = x * b.way; b.pace = Math.abs(v);
      world.hold(b);
      m.vx = v;
      return true;
    },
    carry: function (world, b, n) {
      var m = world.marble, p = b.piece, R = p.size * G, r = R - LANE, round = 2 * MR.rad(180) * r, out = MR.loopGap(p).x - 3;
      var up = b.along > 0 && b.along < round, a = up ? b.along / r : 0;
      if (up) b.pace -= C.GRAVITY * C.LOOP_PULL * MR.sin(a) * C.DT;
      if (b.pace < 0) b.pace *= 1 - C.LOOP_DRAG * C.DT;   // rolling back out it settles, so it can't rock for ever
      b.along += b.pace * C.DT;
      up = b.along > 0 && b.along < round; a = up ? b.along / r : 0;
      var flat = up ? 0 : b.along <= 0 ? b.along : b.along - round, x = p.x * G + b.way * (flat + r * MR.sin(a)), y = p.y * G - R + r * MR.cos(a);
      var ease = n < 12 ? 0.35 : 1;                  // settle onto the rail
      m.x = x; m.y += (y - m.y) * ease;
      m.vx = b.way * b.pace * MR.cos(a); m.vy = -b.pace * MR.sin(a); m.spin = b.way * b.pace / C.MARBLE_R;
      if (flat > -out && flat < out && (up || Math.abs(b.pace) > 35)) return;
      m.y = y + 0.5; m.vx = b.way * b.pace; m.vy = 0;
      world.held = null;
      if (flat > 0) world.emit('looped', b, b.pace);
    }
  };

  // ---- See-saw ----
  // The plank and the marble push on each other. A small weight keeps one end down.
  T.seesaw = { // { x, y, flip } : (x,y) is the pivot; rests with its left end down, or right when flipped
    label: 'See-saw', group: 'move', launches: 0, bounce: 0.12, sweep: [0.25, 0.5, 0.75, 1],
    fresh: { flip: false }, valid: yesNo,
    bars: function (p, swing) {
      var a = MR.rad(C.SEESAW_TILT * (2 * (swing || 0) - 1)) * dir(p), X = p.x * G, Y = p.y * G;
      var ex = MR.cos(a) * C.SEESAW_LEN, ey = MR.sin(a) * C.SEESAW_LEN;
      return [bar(X - ex, Y - ey, X + ex, Y + ey, 5, 'plank'), bar(X, Y + 16, X, Y + 30, 7)];
    },
    pace: function (b) { return Math.abs(b.swingRate) * C.SEESAW_LEN; },
    move: function (world, b, dt) {
      var d = dir(b.piece), was = b.swing;
      b.swingRate = (b.swingRate - d * C.SEESAW_REST / C.SEESAW_HEFT * dt) * (1 - 0.5 * dt);
      b.swing += d * b.swingRate * dt / (2 * MR.rad(C.SEESAW_TILT));
      if (b.swing <= 0 || b.swing >= 1) {
        b.swing = b.swing <= 0 ? 0 : 1;
        if (Math.abs(b.swingRate) > 0.8) world.emit('clack', b, Math.abs(b.swingRate) * 60);
        b.swingRate = 0;
      }
      if (b.swing !== was) b.bars = b.type.bars(b.piece, b.swing);
    },
    jam: function (b) { b.swingRate = 0; },
    hit: function (world, b, c) {
      if (c.bar.name !== 'plank') return false;
      var m = world.marble, d = dir(b.piece), rx = c.px - b.piece.x * G, ry = c.py - b.piece.y * G, w = b.swingRate;
      var vn = (m.vx + ry * w) * c.nx + (m.vy - rx * w) * c.ny;
      world.touching = { nx: c.nx, ny: c.ny };
      if (vn >= 0) return true;
      var e = -vn > C.QUIET_HIT ? b.type.bounce : 0, arm = rx * c.ny - ry * c.nx;
      var push = -(1 + e) * vn / (1 + arm * arm / C.SEESAW_HEFT), next = w - push * arm / C.SEESAW_HEFT;
      if ((b.swing <= 0 && next * d < 0) || (b.swing >= 1 && next * d > 0)) { push = -(1 + e) * vn; next = 0; }  // already right down
      m.vx += push * c.nx; m.vy += push * c.ny;
      b.swingRate = Math.max(-C.SEESAW_FASTEST, Math.min(C.SEESAW_FASTEST, next));
      if (-vn > C.QUIET_HIT) world.emit('bump', b, -vn);
      return true;
    }
  };

  // ---- Bucket ----
  function bucketAt(p, swing, x, y) {
    var a = MR.rad(C.BUCKET_TIP * swing) * dir(p), s = MR.sin(a), c = MR.cos(a);
    return { x: p.x * G + x * c - y * s, y: p.y * G + x * s + y * c };
  }
  T.bucket = { // { x, y, flip } : (x,y) is its middle; tips to the right, or left when flipped
    label: 'Bucket', group: 'move', launches: 0, bounce: 0.15, sweep: [0.25, 0.5, 0.75, 1], travels: true,
    fresh: { flip: false }, valid: yesNo,
    bars: function (p, swing) {
      swing = swing || 0;
      var a = bucketAt(p, swing, -30, -24), b = bucketAt(p, swing, -21, 22), c = bucketAt(p, swing, 21, 22), d = bucketAt(p, swing, 30, -24);
      var e = bucketAt(p, swing, -25, 2), f = bucketAt(p, swing, 25, 2);   // a raised floor, so the marble shows over the rim
      return [bar(a.x, a.y, b.x, b.y, 4), bar(e.x, e.y, f.x, f.y, 4, 'base'), bar(b.x, b.y, c.x, c.y, 4), bar(c.x, c.y, d.x, d.y, 4)];
    },
    room: function (p) { var q = bucketAt(p, 1, 0, -40); return [bar(p.x * G, p.y * G, q.x, q.y, C.MARBLE_R + 1)]; },
    spins: true,
    pace: function (b) { return b.swingMode === 'back' ? 220 : 0; },
    hit: function (world, b, c) {
      if (c.bar.name !== 'base' || b.swingMode !== 'rest' || c.ny > -0.5) return false;
      world.hold(b);
      return true;
    },
    carry: function (world, b, n) { // wait a moment, tip over, let the marble roll out
      var m = world.marble, wait = 84, tip = 132, k = (n - wait) / tip, q;
      b.swing = smooth(k); b.bars = b.type.bars(b.piece, b.swing);
      q = bucketAt(b.piece, b.swing, 0, -14.5 - 22 * smooth((k - 0.55) / 0.45));
      var ease = n < 40 ? 0.15 : 1;
      m.x += (q.x - m.x) * ease; m.y += (q.y - m.y) * ease;
      if (k < 1) return;
      var a = MR.rad(C.BUCKET_TIP);
      m.vx = MR.sin(a) * C.BUCKET_POUR * dir(b.piece); m.vy = -MR.cos(a) * C.BUCKET_POUR;
      b.swingMode = 'back'; b.wait = 0.5;
      world.held = null; world.emit('pour', b, C.BUCKET_POUR);
    },
    move: function (world, b, dt) { // swing back upright
      b.swingRate = 0;
      if (b.swingMode !== 'back') return;
      if (b.wait > 0) { b.wait -= dt; return; }
      b.swing -= dt / 0.6;
      b.swingRate = -MR.rad(C.BUCKET_TIP) / 0.6 * dir(b.piece);
      if (b.swing <= 0) { b.swing = 0; b.swingMode = 'rest'; b.swingRate = 0; }
      b.bars = b.type.bars(b.piece, b.swing);
    }
  };

  // ---- Slingshot ----
  function slingAim(p) {
    var a = MR.rad(p.angle);
    return { x: MR.cos(a), y: -MR.sin(a), speed: C.SLING_MIN_SPEED + C.SLING_SPEED_STEP * p.power };
  }
  MR.slingPull = function (p) { return 24 + p.power * 1.6; };   // how far back the pouch goes
  T.sling = { // { x, y, angle, power } : (x,y) is the middle of the fork
    label: 'Slingshot', group: 'launch', launches: C.LAUNCHES, bounce: 0.3, aim: slingAim, pulls: true,
    fresh: { angle: 50, power: 8 },
    valid: function (p) { return T.cannon.valid(p); },
    bars: function (p) {
      var d = slingAim(p), X = p.x * G, Y = p.y * G, jx = X - d.x * 12, jy = Y - d.y * 12;
      var ax = X + d.x * 26 - d.y * 28, ay = Y + d.y * 26 + d.x * 28, bx = X + d.x * 26 + d.y * 28, by = Y + d.y * 26 - d.x * 28;
      return [bar(jx, jy, ax, ay, 5), bar(jx, jy, bx, by, 5), bar(ax, ay, bx, by, 3, 'band'),
        bar(X, Y, X, Y + 30, 6), bar(X - 20, Y + 35, X + 20, Y + 35, 5)];
    },
    room: function (p) {
      var d = slingAim(p), X = p.x * G, Y = p.y * G, back = MR.slingPull(p);
      return [bar(X - d.x * back, Y - d.y * back, X + d.x * 76, Y + d.y * 76, C.MARBLE_R + 1)];
    },
    muzzle: function (p) { var d = slingAim(p), r = MR.slingPull(p); return { x: p.x * G - d.x * r, y: p.y * G - d.y * r }; },
    turns: function (p) { return T.cannon.turns(p); },
    mirror: function (p) { return { angle: 180 - p.angle }; },
    hit: function (world, b) {
      if (b.shots <= 0) return false;
      world.hold(b);
      return true;
    },
    carry: function (world, b, n) {
      var m = world.marble, d = slingAim(b.piece), far = 8 - (8 + MR.slingPull(b.piece)) * smooth((n - 20) / 76);
      m.x += (b.piece.x * G + d.x * far - m.x) * 0.2; m.y += (b.piece.y * G + d.y * far - m.y) * 0.2;
      if (n >= 108) world.fire(b);
    }
  };

  // ---- Ferris wheel ----
  // The whole wheel is solid from outside. Whatever touches it rides in the nearest seat.
  MR.wheelTurn = function (p, tick) { return MR.rad(C.FERRIS_SPEED * tick * C.DT) * dir(p); };
  function seatAt(p, i, tick) {
    var a = MR.rad(360 / C.FERRIS_SEATS * i) + MR.wheelTurn(p, tick);
    return { x: MR.sin(a), y: -MR.cos(a) };
  }
  function wheelExit(p) {
    var a = MR.rad(C.FERRIS_EXIT), r = C.FERRIS_R + C.MARBLE_R + 3;
    return { x: p.x * G + MR.sin(a) * r * dir(p), y: p.y * G - MR.cos(a) * r };
  }
  T.ferris = { // { x, y, flip } : (x,y) is the axle; turns clockwise, or the other way when flipped
    label: 'Ferris wheel', short: 'Wheel', group: 'move', launches: 0, bounce: 0.2, travels: true,
    fresh: { flip: false }, valid: yesNo,
    bars: function (p) {
      var X = p.x * G, Y = p.y * G;
      return [bar(X, Y, X, Y, C.FERRIS_R, 'wheel'), bar(X - 58, Y + 112, X + 58, Y + 112, 5), bar(X - 30, Y + 80, X - 46, Y + 110, 5), bar(X + 30, Y + 80, X + 46, Y + 110, 5)];
    },
    room: function (p) { var e = wheelExit(p); return [bar(e.x, e.y, e.x, e.y, C.MARBLE_R + 2)]; },
    hit: function (world, b, c) {
      if (c.bar.name !== 'wheel') return false;
      var near = -2, i, s, dot;
      for (i = 0; i < C.FERRIS_SEATS; i++) {
        s = seatAt(b.piece, i, world.tick); dot = s.x * c.nx + s.y * c.ny;
        if (dot > near) { near = dot; b.seat = i; }
      }
      b.leaving = 0;
      world.hold(b);
      return true;
    },
    carry: function (world, b, n) {
      var m = world.marble, p = b.piece, d = dir(p), s = seatAt(p, b.seat, world.tick), out = wheelExit(p);
      var x = p.x * G + s.x * C.FERRIS_RING, y = p.y * G + s.y * C.FERRIS_RING;
      if (!b.leaving) {
        var ease = n < 60 ? 0.12 : 1, e = MR.rad(C.FERRIS_EXIT), ux = s.x * d, uy = -s.y;  // ux, uy: sine and cosine from the top
        m.x += (x - m.x) * ease; m.y += (y - m.y) * ease;
        var past = ux * MR.cos(e) - uy * MR.sin(e), front = uy * MR.cos(e) + ux * MR.sin(e);
        if (n > 60 && past >= 0 && past < 0.2 && front > 0) b.leaving = 1;
        return;
      }
      var k = smooth(b.leaving++ / 36);
      m.x = x + (out.x - x) * k; m.y = y + (out.y - y) * k;
      if (k < 1) return;
      m.x = out.x; m.y = out.y; m.vx = C.FERRIS_TOSS * d; m.vy = -60;
      b.leaving = 0; world.held = null; world.emit('pour', b, C.FERRIS_TOSS);
    }
  };

  // ---- Boxing glove ----
  function deckAt(p, x, y) {
    var a = MR.rad(p.tilt), d = dir(p), c = MR.cos(a), s = MR.sin(a);   // x runs forward along the platform, y down from it
    return { x: p.x * G + d * (x * c + y * s), y: p.y * G - x * s + y * c };
  }
  T.glove = { // { x, y, tilt, flip } : (x,y) is the middle of the platform; punches right, or left when flipped
    label: 'Boxing glove', short: 'Glove', group: 'launch', launches: C.LAUNCHES, bounce: 0.12,
    fresh: { tilt: 0, flip: false }, tilts: [0, 15, 30, 45],
    valid: function (p) { return yesNo(p) && T.glove.tilts.indexOf(p.tilt) >= 0; },
    turns: function (p) { return others(T.glove.tilts, p.tilt).map(function (t) { return { tilt: t }; }); },
    bars: function (p) {
      var a = deckAt(p, -68, 0), b = deckAt(p, 68, 0), c = deckAt(p, -52, -22), d = deckAt(p, -46, -22);
      return [bar(a.x, a.y, b.x, b.y, 5, 'deck'), bar(c.x, c.y, d.x, d.y, 14)];
    },
    room: function (p) { var a = deckAt(p, -18, -18), b = deckAt(p, 62, -18); return [bar(a.x, a.y, b.x, b.y, C.MARBLE_R + 1)]; },
    hit: function (world, b, c) {
      var p = b.piece, up = deckAt(p, 0, -1), ux = up.x - p.x * G, uy = up.y - p.y * G;
      if (c.bar.name !== 'deck' || b.shots <= 0 || c.nx * ux + c.ny * uy < 0.7) return false;
      var f = deckAt(p, 1, 0), along = (c.px - p.x * G) * (f.x - p.x * G) + (c.py - p.y * G) * (f.y - p.y * G);
      b.seat = Math.max(-18, Math.min(62, along)); b.reach = 0;
      world.hold(b);
      return true;
    },
    carry: function (world, b, n) { // the marble waits where it landed until the glove arrives
      var m = world.marble, q = deckAt(b.piece, b.seat, -17.5), ease = n < 50 ? 0.2 : 1;
      m.x += (q.x - m.x) * ease; m.y += (q.y - m.y) * ease;
      if (n > 60) b.reach += C.GLOVE_REACH * C.DT;
      if (n <= 60 || b.reach < b.seat + 18) return;
      var a = MR.rad(b.piece.tilt + C.GLOVE_LIFT);
      b.reach = b.seat + 18;
      m.vx = MR.cos(a) * C.GLOVE_SPEED * dir(b.piece); m.vy = -MR.sin(a) * C.GLOVE_SPEED;
      b.shots--; world.held = null; world.emit('launch', b, C.GLOVE_SPEED);
    }
  };

  // ---- Fan ----
  function fanAim(p) { var a = MR.rad(p.angle); return { x: MR.cos(a), y: -MR.sin(a) }; }
  function crossing(ax, ay, bx, by, s) {
    function side(px, py, qx, qy, rx, ry) { return (qx - px) * (ry - py) - (qy - py) * (rx - px); }
    if (s.ax === s.bx && s.ay === s.by) { // a round piece: does the line pass through it?
      var ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((s.ax - ax) * ex + (s.ay - ay) * ey) / (ex * ex + ey * ey || 1)));
      var dx = s.ax - ax - ex * t, dy = s.ay - ay - ey * t;
      return dx * dx + dy * dy < s.r * s.r;
    }
    return side(ax, ay, bx, by, s.ax, s.ay) * side(ax, ay, bx, by, s.bx, s.by) < 0 && side(s.ax, s.ay, s.bx, s.by, ax, ay) * side(s.ax, s.ay, s.bx, s.by, bx, by) < 0;
  }
  T.fan = { // { x, y, angle } : 0 blows right, 90 up, 180 left, 270 down
    label: 'Fan', group: 'move', launches: 0, bounce: 0.3,
    fresh: { angle: 0 },
    valid: function (p) { return typeof p.angle === 'number' && p.angle >= 0 && p.angle < 360 && p.angle % 45 === 0; },
    turns: function (p) { return others([0, 45, 90, 135, 180, 225, 270, 315], p.angle).map(function (a) { return { angle: a }; }); },
    mirror: function (p) { return { angle: (540 - p.angle) % 360 }; },
    bars: function (p) {
      var d = fanAim(p), X = p.x * G, Y = p.y * G;
      return [bar(X + d.y * 26, Y - d.x * 26, X - d.y * 26, Y + d.x * 26, 9), bar(X, Y, X - d.x * 16, Y - d.y * 16, 8)];
    },
    blow: function (world, b) {
      var m = world.marble, d = fanAim(b.piece), rx = m.x - b.piece.x * G, ry = m.y - b.piece.y * G;
      var along = rx * d.x + ry * d.y, off = rx * -d.y + ry * d.x, i, j, w;
      if (along < 0 || along > C.FAN_LENGTH || off > C.FAN_WIDTH || off < -C.FAN_WIDTH) return;
      for (i = 0; i < world.bodies.length; i++) {       // other pieces shelter the marble
        w = world.bodies[i];
        if (w === b) continue;
        for (j = 0; j < w.bars.length; j++) if (crossing(m.x - d.x * along, m.y - d.y * along, m.x, m.y, w.bars[j])) return;
      }
      var push = C.FAN_GRIP * (C.FAN_SPEED * (1 - along / C.FAN_FADE) - (m.vx * d.x + m.vy * d.y));
      if (push <= 0) return;
      m.vx += d.x * push * C.DT; m.vy += d.y * push * C.DT;
      if (world.tick - b.lastGust > 60) world.emit('gust', b);
      b.lastGust = world.tick;
    }
  };

  MR.aimOf = function (p) { return p.type === 'sling' ? slingAim(p) : MR.cannonAim(p); };
  MR.canAim = function (p) { return p.type === 'cannon' || p.type === 'sling'; };
  MR.fanAim = fanAim; MR.deckAt = deckAt; MR.seatAt = seatAt;
})(typeof window !== 'undefined' ? window : globalThis);
