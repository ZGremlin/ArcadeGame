// How the later pieces look (see machines.js). Same layers as draw-pieces.js, plus:
//   over   redrawn like live, but on top of the marble (the front of a bucket or a seat)
//   air    light moving marks that are not part of the piece (the fan's breeze)
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, ink = MR.ink, art = MR.art, COLOR = MR.colors, TAU = Math.PI * 2;
  var at = MR.drawAt, ground = MR.drawGround, shots = MR.drawShots;
  Object.assign(COLOR, { plank: '#d9a066', fork: '#b88a5c', bucket: '#93b8a8', bucketIn: '#6f9486', rim: '#e8b84c', glove: '#d2604f', box: '#7fa7a3', fan: '#9fc0c4' });
  var SPENT = '#cfc6b8';

  function dot(ctx, x, y, r, color) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2; ctx.stroke();
  }
  function bracket(ctx, x, y, seed) { // the same wall bracket the ramps have
    ink.shape(ctx, [[x - 14, y], [x + 9, y + 3], [x + 9, y + 35], [x - 3, y + 35], [x - 3, y + 21]], COLOR.bracket, { seed: seed, w: 2.2, pools: 2 });
    ink.hatch(ctx, x - 2, y + 16, 2.6, 2.6, -5, -5, 3, 4 + seed);
  }

  // ---- Shaped ramps: a trough that follows the bend ----
  function bend(p) { // points along the ramp, each with the direction pointing away from its surface
    var bars = MR.pieceTypes[p.type].bars(p), d = p.flip ? -1 : 1, pts = [[bars[0].ax, bars[0].ay]];
    bars.forEach(function (b) { pts.push([b.bx, b.by]); });
    return pts.map(function (q, i) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x: q[0], y: q[1], nx: d * (b[1] - a[1]) / len, ny: -d * (b[0] - a[0]) / len };
    });
  }
  function band(pts, near, far) { // the strip between two distances from the surface line
    return pts.map(function (q) { return [q.x + q.nx * far, q.y + q.ny * far]; })
      .concat(pts.slice().reverse().map(function (q) { return [q.x + q.nx * near, q.y + q.ny * near]; }));
  }
  var shaped = {
    behind: function (ctx, p) {
      var pts = bend(p), n = pts.length - 1, seed = p.id % 7;
      [0.3, 0.8].forEach(function (k, i) { var q = pts[Math.round(n * k)]; bracket(ctx, q.x, q.y, 2 + i); });
      ink.shape(ctx, band(pts, 0, 17), COLOR.rampInside, { seed: seed + 5, w: 2.4 });
      ink.line(ctx, pts.map(function (q) { return [q.x + q.nx * 12, q.y + q.ny * 12]; }), { seed: seed + 6, w: 1.2 });
    },
    front: function (ctx, p) {
      var pts = bend(p), seed = p.id % 7;
      ink.shape(ctx, band(pts, -8, 8), COLOR.ramp, { seed: seed + 9, w: 3.2, pools: 8 });
      ink.line(ctx, pts.slice(1, -1).map(function (q) { return [q.x + q.nx * 4, q.y + q.ny * 4]; }), { seed: seed + 3, w: 1, color: 'rgba(43,38,34,0.7)' });
      ink.line(ctx, pts.slice(2, -4).map(function (q) { return [q.x + q.nx, q.y + q.ny]; }), { seed: seed + 7, w: 1.6, color: 'rgba(255,255,240,0.55)' });
      pts.slice(-6, -1).forEach(function (q, i) { ink.hatch(ctx, q.x - q.nx, q.y - q.ny, 5, 0, -q.nx * 6 - 3, -q.ny * 6, 2, seed + i); });
    }
  };
  art.curve = shaped; art.jump = shaped;

  // ---- Loop ----
  // Low on each side the marble passes in front of the ring, so that part is painted behind it.
  function ringPart(p, from, to, near, far) { // angles from the bottom, going up the left side
    var R = p.size * G, X = p.x * G, Y = p.y * G - R, n = Math.max(6, Math.round(R * Math.abs(to - from) / 16)), a = [], b = [], i, t;
    for (i = 0; i <= n; i++) {
      t = from + (to - from) * i / n;
      a.push([X - Math.sin(t) * (R + near), Y + Math.cos(t) * (R + near)]);
      b.unshift([X - Math.sin(t) * (R + far), Y + Math.cos(t) * (R + far)]);
    }
    return a.concat(b);
  }
  art.loop = {
    behind: function (ctx, p) {
      var R = p.size * G, X = p.x * G, Y = p.y * G, open = Math.acos(MR.loopGap(p).cos), side;
      for (side = -1; side <= 1; side += 2) { // two posts hold the ring up
        ink.shape(ctx, [[X + side * (R - 2), Y - R], [X + side * (R + 8), Y - R], [X + side * (R + 8), Y + 34], [X + side * (R - 2), Y + 34]], COLOR.bracket, { seed: 6 + side, w: 2.2, pools: 3 });
      }
      ink.shape(ctx, ringPart(p, open - 0.1, TAU - open + 0.1, -16, 2), COLOR.rampInside, { seed: 5, w: 2.2, pools: 6 });
      ink.shape(ctx, ringPart(p, -open - 0.05, open + 0.05, -7, 7), COLOR.rampInside, { seed: 8, w: 2.6, pools: 3 });
      ink.shape(ctx, [[X - R, Y - 17], [X + R, Y - 17], [X + R, Y - 2], [X - R, Y - 2]], COLOR.rampInside, { seed: 9, w: 2.2, pools: 4 });
    },
    front: function (ctx, p) {
      var R = p.size * G, X = p.x * G, Y = p.y * G, open = Math.acos(MR.loopGap(p).cos), i, t;
      ink.shape(ctx, ringPart(p, open, TAU - open, -6, 8), COLOR.ramp, { seed: 12, w: 3.2, pools: 9 });
      for (i = 0; i < 9; i++) {
        t = 0.75 + i * 0.09;
        ink.hatch(ctx, X + Math.sin(t) * (R + 6), Y - R + Math.cos(t) * (R + 6), 4, -3, -Math.sin(t) * 7 - 2, -Math.cos(t) * 7, 1, i + 3);
      }
      ink.shape(ctx, [[X - R - 5, Y - 8], [X + R + 5, Y - 8], [X + R + 7, Y], [X + R + 4, Y + 8], [X - R - 4, Y + 8], [X - R - 7, Y]], COLOR.ramp, { seed: 15, w: 3.2, pools: 7 });
      ink.line(ctx, [[X - R + 2, Y - 4], [X + R - 2, Y - 4]], { seed: 4, w: 1, color: 'rgba(43,38,34,0.7)' });
      ink.hatch(ctx, X + R - 40, Y + 1, 7, 0, -5, 6, 6, 5);
    }
  };

  // ---- See-saw ----
  art.seesaw = {
    behind: function (ctx, p) { ground(ctx, p.x * G, p.y * G + 38, 46, p.id); },
    live: function (ctx, p, v) {
      var X = p.x * G, Y = p.y * G, d = p.flip ? -1 : 1, L = C.SEESAW_LEN;
      ink.shape(ctx, [[X - 5, Y - 1], [X + 5, Y - 1], [X + 21, Y + 37], [X - 21, Y + 37]], COLOR.wood, { seed: 5, w: 2.6, pools: 3 });
      ink.hatch(ctx, X + 6, Y + 14, 1.5, 6, -7, 3, 4, 6);
      at(ctx, X, Y, MR.rad(C.SEESAW_TILT * (2 * (v.swing || 0) - 1)) * d, function () {
        // The small weight that keeps one end down hangs under the plank.
        ink.shape(ctx, [[-d * (L - 14) - 9, 6], [-d * (L - 14) + 9, 6], [-d * (L - 14) + 11, 20], [-d * (L - 14) - 11, 20]], COLOR.cannonDark, { seed: 8, w: 2.2, pools: 2 });
        ink.shape(ctx, [[-L - 4, -5], [L + 4, -5], [L + 6, 1], [L + 3, 6], [-L - 3, 6], [-L - 6, 1]], COLOR.plank, { seed: 11, w: 3, pools: 8 });
        ink.line(ctx, [[-L + 10, 1], [-20, 0]], { seed: 3, w: 1, color: 'rgba(43,38,34,0.5)' });
        ink.line(ctx, [[18, 1], [L - 12, 1]], { seed: 4, w: 1, color: 'rgba(43,38,34,0.5)' });
      });
      dot(ctx, X, Y + 1, 5.5, '#cfc2ae');
    }
  };

  // ---- Bucket ----
  function tilt(p, v) { return MR.rad(C.BUCKET_TIP * (v.swing || 0)) * (p.flip ? -1 : 1); }
  art.bucket = {
    behind: function (ctx, p) {
      var X = p.x * G, Y = p.y * G;
      ink.shape(ctx, [[X - 5, Y - 4], [X + 5, Y - 4], [X + 5, Y + 46], [X - 5, Y + 46]], COLOR.bracket, { seed: 3, w: 2.2, pools: 2 });
      ink.shape(ctx, [[X - 15, Y + 44], [X + 15, Y + 44], [X + 15, Y + 51], [X - 15, Y + 51]], COLOR.wood, { seed: 4, w: 2.2, pools: 2 });
      ground(ctx, X, Y + 52, 30, p.id);
    },
    live: function (ctx, p, v) { // the inside
      at(ctx, p.x * G, p.y * G, tilt(p, v), function () {
        ink.shape(ctx, ink.oval(0, -25, 32, 8), COLOR.bucketIn, { seed: 12, w: 2.4, pools: 2 });
      });
    },
    over: function (ctx, p, v) {
      var d = p.flip ? -1 : 1;
      at(ctx, p.x * G, p.y * G, tilt(p, v), function () {
        var rim = ink.oval(0, -25, 33, 8, Math.PI, 0);
        ink.shape(ctx, rim.concat([[33, -20], [25, 25], [0, 28], [-25, 25], [-33, -20]]), COLOR.bucket, { seed: 14, w: 3, pools: 5 });
        ink.line(ctx, ink.oval(0, -8, 30, 6, Math.PI, 0), { seed: 5, w: 1.6 });
        ink.line(ctx, ink.oval(0, 13, 26, 5, Math.PI, 0), { seed: 6, w: 1.6 });
        ink.hatch(ctx, 24, -14, -1.4, 6, -8, 2, 6, 7);
        // A lip on the side it pours from
        ink.shape(ctx, [[d * 27, -28], [d * 41, -29], [d * 34, -17]], COLOR.bucket, { seed: 9, w: 2.4, pools: 1 });
        dot(ctx, 0, 0, 5, '#cfc2ae');
      });
    }
  };

  // ---- Slingshot ----
  function sling(p, v) { // where the fork's tips and the pouch are
    var a = MR.aimOf(p), X = p.x * G, Y = p.y * G, back = v.loaded && v.marble ? null : v.shots > 0 ? 4 : -22;
    var pouch = back === null ? { x: v.marble.x, y: v.marble.y } : { x: X - a.x * (back - v.kick * 34), y: Y - a.y * (back - v.kick * 34) };
    return { a: a, X: X, Y: Y, pouch: pouch,
      tips: [1, -1].map(function (s) { return { x: X + a.x * 26 - a.y * 28 * s, y: Y + a.y * 26 + a.x * 28 * s }; }) };
  }
  function rubber(ctx, from, to, spent) {
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = ink.LINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = spent ? SPENT : COLOR.glove; ctx.lineWidth = 3.4; ctx.stroke();
  }
  art.sling = {
    behind: function (ctx, p) { ground(ctx, p.x * G, p.y * G + 42, 44, p.id); },
    live: function (ctx, p, v) {
      var s = sling(p, v), X = s.X, Y = s.Y, spent = v.shots <= 0 && !v.loaded;
      ink.shape(ctx, [[X - 7, Y], [X + 7, Y], [X + 8, Y + 34], [X - 8, Y + 34]], COLOR.wood, { seed: 3, w: 2.6, pools: 2 });
      ink.shape(ctx, [[X - 25, Y + 31], [X + 25, Y + 31], [X + 25, Y + 40], [X - 25, Y + 40]], COLOR.wood, { seed: 4, w: 2.4, pools: 3 });
      rubber(ctx, s.tips[1], s.pouch, spent);
      at(ctx, X, Y, Math.atan2(s.a.y, s.a.x), function () { // a forked branch, opening the way it shoots
        ink.shape(ctx, [[-24, -6], [-9, -7], [-3, -18], [8, -29], [28, -34], [31, -25], [14, -20], [5, -10], [3, 0], [5, 10], [14, 20], [31, 25], [28, 34], [8, 29], [-3, 18], [-9, 7], [-24, 6]], spent ? '#c9bda9' : COLOR.fork, { seed: 7, w: 3, pools: 5 });
        ink.hatch(ctx, -17, 1, 4, 0, -3, 4, 4, 5);
      });
      rubber(ctx, s.tips[0], s.pouch, spent);
      dot(ctx, X, Y, 4.5, '#cfc2ae');
      if (!v.hidePips) shots(ctx, X, Y + 54, v.shots);
    },
    over: function (ctx, p, v) { // the leather pouch holds the marble from behind
      var s = sling(p, v), a = Math.atan2(s.a.y, s.a.x);
      at(ctx, s.pouch.x, s.pouch.y, a, function () {
        ink.shape(ctx, v.loaded ? ink.oval(-6, 0, 9, 14, Math.PI / 2, Math.PI * 1.5) : ink.oval(0, 0, 5, 11), '#a0674a', { seed: 6, w: 2.4, pools: 1 });
      });
    }
  };

  // ---- Ferris wheel ----
  function seats(p, v, fn) {
    for (var i = 0; i < C.FERRIS_SEATS; i++) {
      var s = MR.seatAt(p, i, v.tick || 0);
      fn(p.x * G + s.x * C.FERRIS_RING, p.y * G + s.y * C.FERRIS_RING, s, i);
    }
  }
  art.ferris = {
    behind: function (ctx, p) {
      var X = p.x * G, Y = p.y * G;
      ground(ctx, X, Y + 120, 84, p.id);
      [-1, 1].forEach(function (s) {
        ink.shape(ctx, [[X - 4 * s, Y - 4], [X + 6 * s, Y - 4], [X + 53 * s, Y + 110], [X + 41 * s, Y + 110]], COLOR.wood, { seed: 5 + s, w: 2.6, pools: 4 });
      });
      ink.shape(ctx, [[X - 62, Y + 107], [X + 62, Y + 107], [X + 62, Y + 117], [X - 62, Y + 117]], COLOR.wood, { seed: 8, w: 2.6, pools: 4 });
    },
    live: function (ctx, p, v) {
      var X = p.x * G, Y = p.y * G;
      ctx.beginPath(); ctx.arc(X, Y, C.FERRIS_RING, 0, TAU); ctx.fillStyle = 'rgba(232,184,76,0.13)'; ctx.fill();
      ctx.lineCap = 'round';
      seats(p, v, function (x, y) {
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(x, y);
        ctx.strokeStyle = ink.LINE; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = COLOR.rim; ctx.lineWidth = 2; ctx.stroke();
      });
      [[C.FERRIS_RING, 8.5, 4], [44, 5.5, 2]].forEach(function (r) {
        ctx.beginPath(); ctx.arc(X, Y, r[0], 0, TAU);
        ctx.strokeStyle = ink.LINE; ctx.lineWidth = r[1]; ctx.stroke(); ctx.strokeStyle = COLOR.rim; ctx.lineWidth = r[2]; ctx.stroke();
      });
      dot(ctx, X, Y, 11, '#cfc2ae'); dot(ctx, X, Y, 3, ink.LINE);
      // Which way it turns
      var d = p.flip ? -1 : 1;
      ctx.strokeStyle = 'rgba(43,38,34,0.65)'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.arc(X, Y, 26, d > 0 ? -2.2 : -0.94 - 0.0, d > 0 ? -0.94 : -2.2, d < 0); ctx.stroke();
      var ex = X + Math.cos(-0.94) * 26 * d, ey = Y + Math.sin(-0.94) * 26;
      ctx.beginPath(); ctx.moveTo(ex - 9 * d, ey - 3); ctx.lineTo(ex, ey); ctx.lineTo(ex + 1 * d, ey - 10); ctx.stroke();
    },
    over: function (ctx, p, v) { // seats stay upright, and tip a little as they let go
      seats(p, v, function (x, y, s, i) {
        var lean = v.seat === i && v.leaving ? (p.flip ? -1 : 1) * Math.min(0.9, v.leaving / 36) : 0;
        at(ctx, x, y, lean, function () {
          ink.shape(ctx, [[-17, 1], [17, 1], [14, 15], [6, 19], [-6, 19], [-14, 15]], COLOR.wheel[i % 4], { seed: 3 + i, w: 2.5, pools: 2 });
          ink.line(ctx, [[-14, 6], [14, 6]], { seed: i, w: 1.1, color: 'rgba(43,38,34,0.6)' });
        });
      });
    }
  };

  // ---- Boxing glove ----
  function onDeck(ctx, p, fn) {
    ctx.save(); ctx.translate(p.x * G, p.y * G); ctx.scale(p.flip ? -1 : 1, 1); ctx.rotate(-MR.rad(p.tilt)); fn(); ctx.restore();
  }
  art.glove = {
    behind: function (ctx, p) {
      [-44, 44].forEach(function (x, i) { var q = MR.deckAt(p, x, 2); bracket(ctx, q.x, q.y, 3 + i); });
    },
    live: function (ctx, p, v) {
      var out = v.loaded ? v.reach || 0 : v.kick * v.kick * (v.reach || 0), spent = v.shots <= 0 && !v.loaded, back = v.loaded && !out ? -4 : 0;
      onDeck(ctx, p, function () {
        ink.shape(ctx, [[-70, -5], [70, -5], [72, 1], [69, 7], [-69, 7], [-72, 1]], COLOR.plank, { seed: 9, w: 3, pools: 6 });
        ink.hatch(ctx, -20, 0, 14, 0, -5, 5, 7, 4);
        if (out > 4) { // the arm behind the glove is a stretched spring
          var pts = [], n = 8, i;
          for (i = 0; i <= n; i++) pts.push([-52 + (out + 4) * i / n, -22 + (i % 2 ? 8 : -8)]);
          ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); pts.forEach(function (q) { ctx.lineTo(q[0], q[1]); });
          ctx.strokeStyle = ink.LINE; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = COLOR.spring; ctx.lineWidth = 2.6; ctx.stroke();
        }
        ink.shape(ctx, [[-68, -38], [-50, -38], [-50, -7], [-68, -7]], COLOR.box, { seed: 6, w: 2.6, pools: 3 });
        ctx.save(); ctx.translate(out + back, 0);
        ink.shape(ctx, [[-54, -31], [-47, -32], [-47, -12], [-54, -13]], '#f4ecd6', { seed: 5, w: 2.2, pools: 1 });          // cuff
        ink.shape(ctx, [[-47, -33], [-39, -37], [-32, -33], [-30, -24], [-31, -14], [-38, -9], [-47, -11]], spent ? SPENT : COLOR.glove, { seed: 8, w: 3, pools: 3 });
        ink.line(ctx, [[-46, -25], [-39, -26], [-35, -22]], { seed: 7, w: 2 });                                              // thumb
        ctx.restore();
      });
      if (!v.hidePips) shots(ctx, p.x * G, p.y * G + 26, v.shots);
    }
  };

  // ---- Fan ----
  art.fan = {
    behind: function (ctx, p) {
      var X = p.x * G, Y = p.y * G;
      ink.shape(ctx, [[X - 5, Y], [X + 5, Y], [X + 6, Y + 42], [X - 6, Y + 42]], COLOR.wood, { seed: 3, w: 2.4, pools: 2 });
      ink.shape(ctx, [[X - 19, Y + 40], [X + 19, Y + 40], [X + 19, Y + 48], [X - 19, Y + 48]], COLOR.wood, { seed: 4, w: 2.4, pools: 2 });
      ground(ctx, X, Y + 49, 36, p.id);
    },
    air: function (ctx, p, time) { // three soft strokes drifting away, and gone where the breeze ends
      var d = MR.fanAim(p);
      ctx.save(); ctx.translate(p.x * G, p.y * G); ctx.rotate(Math.atan2(d.y, d.x)); ctx.lineCap = 'round'; ctx.lineWidth = 2;
      [-26, 0, 26].forEach(function (off, k) {
        for (var j = 0; j < 2; j++) {
          var t = ((time * 0.9 + k * 0.37 + j * 0.5) % 1 + 1) % 1, x = 26 + t * (C.FAN_LENGTH - 70), i;
          ctx.strokeStyle = 'rgba(70,110,125,' + (0.5 * Math.sin(Math.PI * Math.min(1, t + 0.12))).toFixed(3) + ')'; ctx.beginPath();
          for (i = 0; i <= 8; i++) ctx.lineTo(x + i * 5.5, off + Math.sin(i * 0.8 + k) * 3);
          ctx.stroke();
        }
      });
      ctx.restore();
    },
    live: function (ctx, p, v) { // seen from the side: a cage, blades and a motor
      var d = MR.fanAim(p), turn = (v.time || 0) * 26;
      at(ctx, p.x * G, p.y * G, Math.atan2(d.y, d.x), function () {
        ink.shape(ctx, [[-25, -9], [-6, -12], [-6, 12], [-25, 9]], COLOR.cannon, { seed: 5, w: 2.6, pools: 2 });
        ink.shape(ctx, ink.oval(0, 0, 10, 35), '#e6eee9', { seed: 6, w: 3, pools: 2 });
        [0, 1, 2].forEach(function (i) { // blades flicker past as thin petals
          var y = Math.sin(turn + i * TAU / 3) * 27;
          ink.shape(ctx, [[-3, 0], [3, 0], [5, y * 0.6], [1, y], [-4, y * 0.7]], COLOR.wheel[i], { seed: 2 + i, w: 1.8, pools: 0 });
        });
        ink.line(ctx, ink.oval(0, 0, 10, 35), { closed: true, seed: 6, w: 2.2 });
        ink.line(ctx, [[0, -34], [6, -12], [6, 12], [0, 34]], { seed: 8, w: 1.2 });
        dot(ctx, 5, 0, 5, '#cfc2ae');
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
