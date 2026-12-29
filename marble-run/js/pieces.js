// The first five pieces: their solid outlines and what each does when hit.
// The later ones are in machines.js. To add a piece, add an entry to MR.pieceTypes there
// and its drawing to draw-machines.js.
//
// Every solid part is a "bar": a line from (ax,ay) to (bx,by) with a rounded
// thickness r. A bar whose two ends are the same point is a circle.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL;

  function bar(ax, ay, bx, by, r, name) {
    return { ax: ax, ay: ay, bx: bx, by: by, r: r, name: name || '' };
  }

  MR.bar = bar;

  // Ramp sizes, in grid squares across and down. Flipping makes them run left.
  MR.rampShapes = [
    { name: 'short', w: 3, h: 0 }, { name: 'short', w: 3, h: 1 },
    { name: 'short', w: 3, h: 2 }, { name: 'short', w: 3, h: 3 },
    { name: 'long', w: 6, h: 0 }, { name: 'long', w: 6, h: 1 }, { name: 'long', w: 6, h: 2 },
    { name: 'long', w: 6, h: 3 }, { name: 'long', w: 6, h: 4 }
  ];

  MR.springAngles = [-45, -30, -15, 0, 15, 30, 45]; // tilt from straight up

  MR.cannonAim = function (p) {
    var a = MR.rad(p.angle); // 0 = right, 90 = straight up, 180 = left
    return { x: MR.cos(a), y: -MR.sin(a), speed: C.CANNON_MIN_SPEED + C.CANNON_SPEED_STEP * p.power };
  };

  MR.pieceTypes = {
    // The ball and the cup. The sandbox has one of each to place; a level has its own. The marble never "hits" these as pieces.
    ball: { // { x, y } : the middle of the marble before it drops
      label: 'Ball', group: 'basics', fixture: true, launches: 0, bounce: 0,
      valid: function (p, page) { return p.x >= 1 && p.x < page.cols && p.y >= 1 && p.y < page.rows; },
      bars: function (p) { return [bar(p.x * G, p.y * G, p.x * G, p.y * G, C.MARBLE_R + 3)]; },
      turns: function () { return []; }, mirror: function () { return null; }
    },
    cup: { // { x, y, shape, size } : the middle of its mouth. Without a shape or size: a large funnel
      label: 'Cup', group: 'basics', fixture: true, launches: 0, bounce: 0.2, sizes: [3, 2, 1],
      fresh: { shape: 'funnel', size: 3 },
      valid: function (p) {
        return (p.shape === undefined || MR.cupShapes.indexOf(p.shape) >= 0) && (p.size === undefined || MR.pieceTypes.cup.sizes.indexOf(p.size) >= 0);
      },
      bars: function (p) { return MR.cupBars(p); },
      room: function (p) { var a = MR.cupForm(p).mouth; return [bar(p.x * G - a, p.y * G, p.x * G + a, p.y * G, 4)]; },
      turns: function (p) { // "turning" a cup steps through its shapes
        var now = MR.cupShapes.indexOf(p.shape || 'funnel');
        return [1, 2, 3].map(function (n) { return { shape: MR.cupShapes[(now + n) % 4] }; });
      },
      mirror: function () { return null; }
    },
    ramp: { // { x, y, w, h, flip } : (x,y) is the high end
      label: 'Ramp', group: 'ramps', launches: 0, track: true,
      bars: function (p) {
        var dx = p.flip ? -p.w : p.w;
        return [bar(p.x * G, p.y * G, (p.x + dx) * G, (p.y + p.h) * G, C.RAMP_R)];
      },
      bounce: C.RAMP_BOUNCE
    },
    straight: { // { x, y, w } : flat, w squares long; (x,y) is the left end. Makes smooth joins
      label: 'Straight', group: 'ramps', launches: 0, track: true, joins: true, bounce: C.RAMP_BOUNCE,
      fresh: { w: 4 }, lengths: [1, 2, 3, 4, 5, 6, 7, 8],
      valid: function (p) { return MR.pieceTypes.straight.lengths.indexOf(p.w) >= 0; },
      bars: function (p) { return [bar(p.x * G, p.y * G, (p.x + p.w) * G, p.y * G, C.RAMP_R)]; },
      turns: function () { return []; }, mirror: function () { return null; }
    },

    pinwheel: { // { x, y, flip } : turns clockwise, or the other way when flipped
      label: 'Pinwheel', group: 'move', launches: 0, multiplier: 1,
      bars: function (p) { return [bar(p.x * G, p.y * G, p.x * G, p.y * G, C.WHEEL_R)]; },
      hit: function (world, body, c) {
        // Whatever side is hit, throw the marble the way the wheel turns.
        var m = world.marble, d = body.piece.flip ? -1 : 1;
        var tx = -c.ny * d, ty = c.nx * d;
        var along = m.vx * tx + m.vy * ty;
        var out = -(m.vx * c.nx + m.vy * c.ny);
        if (out <= 0) return true;
        along = Math.max(along, C.WHEEL_KNOCK);
        out = Math.max(out * 0.5, 100);
        m.vx = tx * along + c.nx * out;
        m.vy = ty * along + c.ny * out;
        world.emit('knock', body, along);
        return true;
      }
    },

    spring: { // { x, y, tilt } : (x,y) is the middle of its base
      label: 'Spring', group: 'launch', launches: C.LAUNCHES,
      bars: function (p) {
        var s = MR.sin(MR.rad(p.tilt)), c = MR.cos(MR.rad(p.tilt)), X = p.x * G, Y = p.y * G;
        function at(x, y) { return { x: X + x * c - y * s, y: Y + x * s + y * c }; }
        var a = at(-22, -30), b = at(22, -30), d = at(18, -4), e = at(-18, -4);
        return [
          bar(a.x, a.y, b.x, b.y, 5, 'pad'),
          bar(e.x, e.y, d.x, d.y, 4), bar(a.x, a.y, e.x, e.y, 3), bar(b.x, b.y, d.x, d.y, 3)
        ];
      },
      bounce: 0.25,
      hit: function (world, body, c) {
        if (c.bar.name !== 'pad' || body.shots <= 0) return false;
        var a = MR.rad(body.piece.tilt), ux = MR.sin(a), uy = -MR.cos(a), m = world.marble;
        if (c.nx * ux + c.ny * uy < 0.5) return false;            // underside or edge
        if (m.vx * c.nx + m.vy * c.ny >= 0) return true;          // already leaving
        var along = m.vx * -uy + m.vy * ux;
        m.vx = -uy * along * 0.9 + ux * C.SPRING_SPEED;
        m.vy = ux * along * 0.9 + uy * C.SPRING_SPEED;
        body.shots--;
        world.emit('launch', body, C.SPRING_SPEED);
        return true;
      }
    },

    cannon: { // { x, y, angle, power } : (x,y) is the pivot
      label: 'Cannon', group: 'launch', launches: C.LAUNCHES,
      valid: function (p) {
        return [p.angle, p.power].every(function (n) { return typeof n === 'number' && n === Math.round(n) && n >= 0; }) && p.angle <= 180 && p.power <= C.CANNON_MAX_POWER;
      },
      turns: function (p) {
        var out = [], i;
        for (i = 1; i < 19; i++) out.push({ angle: (Math.round(p.angle / 10) - i + 38) % 19 * 10 });
        return out;
      },
      bars: function (p) {
        var d = MR.cannonAim(p), X = p.x * G, Y = p.y * G;
        return [
          bar(X - d.x * 12, Y - d.y * 12, X + d.x * 44, Y + d.y * 44, 17, 'barrel'),
          bar(X, Y, X, Y + 26, 14), bar(X - 24, Y + 34, X + 24, Y + 34, 5)
        ];
      },
      bounce: 0.3,
      hit: function (world, body) {
        if (body.shots <= 0) return false;
        world.hold(body);
        return true;
      }
    },

    flipper: { // { x, y, flip } : (x,y) is the pivot; points right, or left when flipped
      label: 'Flipper', group: 'launch', launches: C.LAUNCHES,
      bars: function (p, swing) { // swing: 0 = resting, 1 = fully up
        var a = MR.rad(C.FLIPPER_REST - C.FLIPPER_SWING * (swing || 0));
        var X = p.x * G, Y = p.y * G + 3, d = p.flip ? -1 : 1; // 3 lower, so a ramp joins it with no bump
        return [
          bar(X, Y, X + MR.cos(a) * C.FLIPPER_LEN * d, Y + MR.sin(a) * C.FLIPPER_LEN, C.FLIPPER_R, 'arm'),
          bar(X, Y + 6, X, Y + 25, 8)
        ];
      },
      bounce: 0.2,
      hit: function (world, body, c) {
        if ((body.swingMode !== 'up' && body.swingMode !== 'hold') || c.bar.name !== 'arm' || c.ny > 0) return false;
        var m = world.marble;
        // One swing is one hit: don't clip a marble that is already on its way, or drag it back as the arm rises.
        if (body.swingUsed) return body.swingMode === 'up' || m.vx * c.nx + m.vy * c.ny >= 0;
        var d = body.piece.flip ? -1 : 1;
        var ex = c.px - c.bar.ax, ey = c.py - c.bar.ay, along = Math.sqrt(ex * ex + ey * ey) / C.FLIPPER_LEN;
        var aim = MR.rad(C.FLIPPER_AIM_HINGE + (C.FLIPPER_AIM_TIP - C.FLIPPER_AIM_HINGE) * Math.min(1, along));
        m.vx = C.FLIPPER_LAUNCH * MR.cos(aim) * d;
        m.vy = -C.FLIPPER_LAUNCH * MR.sin(aim);
        body.swingUsed = true; body.shots--;
        world.emit('launch', body, C.FLIPPER_LAUNCH);
        return true;
      }
    }
  };

  // ---- Cups ----
  // Four shapes in three sizes. Each form is measured from the middle of the mouth, in pixels:
  // mouth (half its width), walls (its solid lines: x, y, x, y, thickness), low (how tall it is), and
  // in (the marble has landed once it is this deep, above this floor and this close to the middle).
  // draw-pieces.js draws the same numbers, so what you see is what the marble hits.
  MR.cupShapes = ['funnel', 'mug', 'goblet', 'bottle'];
  function both(list) { // the left side, and the same again on the right
    return list.concat(list.map(function (w) { return [-w[0], w[1], -w[2], w[3], w[4]]; }));
  }
  var FORMS = {
    funnel: function (size) {
      var a = [34, 48, 66][size - 1], n = [18, 20, 22][size - 1];
      return { mouth: a, neck: n, low: 101, in: [50, 96, n],
        walls: [[-a, 0, -n, 44, 4], [a, 0, n, 44, 4], [-n, 44, -n, 92, 4], [n, 44, n, 92, 4], [-n - 12, 96, n + 12, 96, 5]] };
    },
    mug: function (size) {
      var a = [30, 42, 56][size - 1];
      return { mouth: a, low: 71, in: [28, 66, a],
        walls: both([[-a, 0, -a + 3, 62, 4]]).concat([[-a + 3, 66, a - 3, 66, 5],   // then the handle, which slopes so nothing rests on it
          [a, 12, a + 19, 24, 3.5], [a + 19, 24, a + 17, 42, 3.5], [a + 17, 42, a - 2, 52, 3.5]]) };
    },
    goblet: function (size) {
      var a = [32, 44, 60][size - 1];
      return { mouth: a, low: 101, in: [20, 50, a],
        walls: both([[-a, 0, -a * 0.93, 20, 4], [-a * 0.93, 20, -a * 0.62, 40, 4], [-a * 0.62, 40, 0, 50, 4], [0, 86, -26, 96, 5]]).concat([[0, 50, 0, 86, 4]]) };
    },
    bottle: function (size) {
      var a = [24, 30, 38][size - 1], b = a + 16;
      return { mouth: a, body: b, low: 101, in: [42, 96, b],
        walls: both([[-a, 0, -a, 42, 4], [-a, 42, -b, 62, 4], [-b, 62, -b, 94, 4]]).concat([[-b, 96, b, 96, 5]]) };
    }
  };
  MR.cupForm = function (cup) { return FORMS[cup.shape || 'funnel'](cup.size || 3); };
  MR.cupBars = function (cup) {
    var x = cup.x * G, y = cup.y * G;
    return MR.cupForm(cup).walls.map(function (w) { return bar(x + w[0], y + w[1], x + w[2], y + w[3], w[4]); });
  };
  MR.inCup = function (cup, x, y) {
    var cx = cup.x * G, cy = cup.y * G, f = MR.cupForm(cup).in;
    return y > cy + f[0] && y < cy + f[1] && x > cx - f[2] && x < cx + f[2];
  };
})(typeof window !== 'undefined' ? window : globalThis);
