// How each piece looks. All drawings are made with code.
// Each piece may have: behind (never moves, under the marble), front (never
// moves, over the marble) and live (redrawn every frame because it moves).
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, ink = MR.ink, TAU = Math.PI * 2;

  var COLOR = MR.colors = {
    ramp: '#a9b583', rampInside: '#cdd3ab', bracket: '#9c8b78',
    flipper: '#e2736a', spring: '#a98fc7', cannon: '#7f91a6', cannonDark: '#5c6b7e', cup: '#dfb566',
    wheel: ['#d2604f', '#e8b84c', '#5f9f80', '#7fb4cf'], wood: '#a08d78'
  };

  function at(ctx, x, y, angle, fn) {
    ctx.save(); ctx.translate(x, y); if (angle) ctx.rotate(angle); fn(); ctx.restore();
  }

  function trace3(ctx, s) { // shade the folded corner
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14 * s, -9); ctx.lineTo(17 * s, -21); ctx.lineTo(3 * s, -14); ctx.closePath();
    ctx.fillStyle = 'rgba(60,30,20,0.17)'; ctx.fill();
  }

  // Small marbles showing launches left: filled = still available.
  function shots(ctx, x, y, left) {
    for (var i = 0; i < C.LAUNCHES; i++) {
      var px = x + (i - (C.LAUNCHES - 1) / 2) * 15;
      ctx.beginPath(); ctx.arc(px, y, 5, 0, TAU);
      ctx.fillStyle = i < left ? MR.marbleColor : '#f9f4e6'; ctx.fill();
      ctx.strokeStyle = i < left ? ink.LINE : 'rgba(43,38,34,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
  function ground(ctx, x, y, w, seed) {
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
    g.addColorStop(0, 'rgba(120,90,50,0.26)'); g.addColorStop(1, 'rgba(120,90,50,0)');
    ctx.save(); ctx.translate(x + 8, y); ctx.scale(1, 0.13); ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, w, 0, TAU); ctx.fill(); ctx.restore();
    ink.hatch(ctx, x + w * 0.35, y - 1, 9, 0.6, -13, 5, 4, seed);
  }

  // Ramps are drawn from the high end to the low end, and mirrored when flipped.
  function onRamp(ctx, p, fn) {
    ctx.save(); ctx.translate(p.x * G, p.y * G); ctx.scale(p.flip ? -1 : 1, 1);
    ctx.rotate(Math.atan2(p.h, p.w)); fn(Math.hypot(p.w, p.h) * G, p.w * 17 + p.h * 5 + 1); ctx.restore();
  }

  MR.drawAt = at; MR.drawGround = ground; MR.drawShots = shots;   // also used by draw-machines.js

  MR.art = {
    ramp: {
      behind: function (ctx, p) {
        var d = p.flip ? -1 : 1;
        (p.w > 1 ? [0.16, 0.84] : [0.5]).forEach(function (k, i) { // brackets on the wall behind
          at(ctx, (p.x + d * p.w * k) * G, (p.y + p.h * k) * G, 0, function () {
            ctx.scale(d, 1);
            ink.shape(ctx, [[-14, 0], [9, 3], [9, 35], [-3, 35], [-3, 21]], COLOR.bracket, { seed: p.w + i, w: 2.2, pools: 2 });
            ink.hatch(ctx, -2, 16, 2.6, 2.6, -5, -5, 3, 4 + i);
            ctx.beginPath(); ctx.arc(3, 28, 2, 0, TAU); ctx.strokeStyle = ink.LINE; ctx.lineWidth = 1.2; ctx.stroke();
          });
        });
        onRamp(ctx, p, function (L, seed) { // far lip and the inside of the trough
          ink.shape(ctx, [[3, -18], [L + 7, -18], [L + 7, -2], [3, -2]], COLOR.rampInside, { seed: seed + 5, w: 2.4 });
          ink.line(ctx, [[8, -13], [L + 2, -13]], { seed: seed + 6, w: 1.2 });
          ink.hatch(ctx, L * 0.3, -11, 8, 0, -4, 4, 7, seed + 8);
        });
      },
      front: function (ctx, p) {
        onRamp(ctx, p, function (L, seed) {
          // The rounded, open lower end
          ink.shape(ctx, [[L - 4, -8], [L + 1, -9], [L + 3, -4], [L + 6, -8], [L + 7, -18], [L + 12, -17], [L + 12, -5], [L + 8, 5], [L + 1, 9], [L - 4, 8]],
            COLOR.rampInside, { seed: seed + 4, w: 2.4, pools: 2 });
          ink.shape(ctx, [[-5, -8], [L + 1, -8], [L + 3, 0], [L, 9], [-3, 8], [-6, 2]], COLOR.ramp, { seed: seed + 9, w: 3.2, pools: 8 });
          ink.line(ctx, [[1, -4], [L - 4, -4]], { seed: seed + 3, w: 1, color: 'rgba(43,38,34,0.7)' });
          ink.line(ctx, [[14, -1], [L * 0.55, -1]], { seed: seed + 7, w: 1.6, color: 'rgba(255,255,240,0.55)' });
          ink.hatch(ctx, 5, 1, 7, 0, -5, 6, 6, seed);
          if (L > 60) ink.hatch(ctx, L - 38, 1, 6, 0, -5, 6, 6, seed + 2);
        });
      }
    },

    pinwheel: {
      live: function (ctx, p, v) {
        at(ctx, p.x * G, p.y * G, 0, function () {
          at(ctx, 0, 0, v.angle || 0, function () {
            var s = p.flip ? -1 : 1, i, order = [0, 1, 2, 0, 3];
            for (i = 0; i < 5; i++) {
              at(ctx, 0, 0, i * TAU / 5, function () { // a paper sail with its corner folded to the middle
                var c = COLOR.wheel[order[i]];
                ink.shape(ctx, [[0, 0], [-7 * s, -15], [-9 * s, -33], [7 * s, -31], [17 * s, -21], [14 * s, -9]], c, { seed: i + 3, w: 2.4, pools: 4 });
                ink.shape(ctx, [[0, 0], [14 * s, -9], [17 * s, -21], [3 * s, -14]], c, { seed: i + 9, w: 1.6, pools: 0 });
                trace3(ctx, s); ink.hatch(ctx, 6 * s, -8, 2.6 * s, -2.6, 5 * s, -1, 4, i + 2);
              });
            }
          });
          ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fillStyle = '#cfc2ae'; ctx.fill();
          ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2.2; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, TAU); ctx.fillStyle = ink.LINE; ctx.fill();
          // Curved marks: which way it throws, bolder while it spins.
          var speed = Math.min(1, Math.abs(v.rate || 0) / 12), d = p.flip ? -1 : 1;
          ctx.strokeStyle = 'rgba(43,38,34,' + (0.4 + speed * 0.5) + ')'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
          for (var q = 0; q < 3; q++) {
            var a0 = q * TAU / 3 - 1.9, sweep = 0.55 + speed * 0.5;
            ctx.beginPath(); ctx.arc(0, 0, 40, a0, a0 + sweep); ctx.stroke();
            if (speed > 0.1) { ctx.beginPath(); ctx.arc(0, 0, 46, a0 + 0.15, a0 + sweep - 0.1); ctx.stroke(); }
            var end = d > 0 ? a0 + sweep : a0, ex = Math.cos(end) * 40, ey = Math.sin(end) * 40;
            var back = end - d * 0.16;
            ctx.beginPath(); ctx.moveTo(Math.cos(back) * 45, Math.sin(back) * 45); ctx.lineTo(ex, ey);
            ctx.lineTo(Math.cos(back) * 36, Math.sin(back) * 36); ctx.stroke();
          }
        });
      }
    },

    spring: {
      behind: function (ctx, p) { ground(ctx, p.x * G, p.y * G + 2, 40, p.id); },
      live: function (ctx, p, v) {
        var squash = v.kick ? Math.sin(v.kick * 14) * v.kick * 9 : 0; // v.kick fades 1 -> 0
        at(ctx, p.x * G, p.y * G, MR.rad(p.tilt), function () {
          var top = -27 - squash, pts = [], i;
          ink.shape(ctx, [[-21, -7], [21, -7], [23, 1], [-23, 1]], COLOR.wood, { seed: p.id, w: 2.4, pools: 2 });
          for (i = 0; i <= 6; i++) pts.push([i % 2 ? 14 : -14, -7 + (top + 7) * i / 6]);
          ctx.lineCap = ctx.lineJoin = 'round';
          ctx.beginPath(); pts.forEach(function (q, n) { if (n) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
          ctx.strokeStyle = ink.LINE; ctx.lineWidth = 6.5; ctx.stroke();
          ctx.strokeStyle = v.shots > 0 ? COLOR.spring : '#cfc6b8'; ctx.lineWidth = 3; ctx.stroke();
          ink.shape(ctx, [[-25, top - 8], [25, top - 8], [27, top - 3], [24, top + 2], [-24, top + 2], [-27, top - 3]],
            v.shots > 0 ? COLOR.spring : '#cfc6b8', { seed: p.id + 4, w: 2.8, pools: 3 });
        });
        if (!v.hidePips) shots(ctx, p.x * G, p.y * G + 16, v.shots);
      }
    },

    cannon: {
      behind: function (ctx, p) { ground(ctx, p.x * G, p.y * G + 40, 58, p.id); },
      live: function (ctx, p, v) {
        var X = p.x * G, Y = p.y * G, a = -MR.rad(p.angle), recoil = (v.kick || 0) * 13;
        var shake = v.loaded ? Math.sin(v.time * 70) * 1.3 : 0, body = v.shots > 0 || v.loaded ? COLOR.cannon : '#b3b5b5';
        at(ctx, X - Math.cos(a) * recoil + shake, Y - Math.sin(a) * recoil, a, function () {
          var up = Math.cos(a) < 0 ? -1 : 1; // keep the lever on top
          ink.line(ctx, [[-14, -18 * up], [-15, -27 * up], [-24, -28 * up]], { seed: 4, w: 2.4 });
          ctx.beginPath(); ctx.arc(-26, -28 * up, 4, 0, TAU); ctx.fillStyle = COLOR.cannonDark; ctx.fill();
          ctx.strokeStyle = ink.LINE; ctx.lineWidth = 1.8; ctx.stroke();
          ink.shape(ctx, ink.oval(-33, 0, 5, 6), COLOR.cannonDark, { seed: 5, w: 2.2, pools: 1 });
          ink.shape(ctx, [[-8, -19], [12, -18], [48, -14], [48, 14], [12, 18], [-8, 19], [-22, 15], [-29, 6], [-29, -6], [-22, -15]], body, { seed: 6, w: 3 });
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-14, -11, 58, 4);
          ink.shape(ctx, [[8, -20], [15, -20], [15, 20], [8, 20]], body, { seed: 8, w: 2.2, pools: 2 });
          ink.shape(ctx, [[48, -18], [58, -18], [58, 18], [48, 18]], body, { seed: 9, w: 2.8, pools: 2 });
          ink.shape(ctx, ink.oval(58, 0, 5, 14), '#38424f', { seed: 10, w: 2, pools: 1 });
          ink.hatch(ctx, -12, 9, 7, 0, -4, 7, 8, 12);
        });
        ink.shape(ctx, [[X - 8, Y - 6], [X, Y - 10], [X + 8, Y - 6], [X + 17, Y + 31], [X - 17, Y + 31]], COLOR.wood, { seed: p.id + 2, w: 2.6 });
        ctx.beginPath(); ctx.arc(X, Y, 4.5, 0, TAU); ctx.fillStyle = '#cfc2ae'; ctx.fill();
        ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2; ctx.stroke();
        ink.shape(ctx, [[X - 28, Y + 30], [X + 28, Y + 30], [X + 28, Y + 39], [X - 28, Y + 39]], COLOR.wood, { seed: p.id + 3, w: 2.4, pools: 3 });
        if (!v.hidePips) shots(ctx, X, Y + 52, v.shots);
      }
    },

    flipper: {
      behind: function (ctx, p) { ground(ctx, p.x * G, p.y * G + 36, 40, p.id); },
      live: function (ctx, p, v) {
        var X = p.x * G, Y = p.y * G, d = p.flip ? -1 : 1, L = C.FLIPPER_LEN;
        ink.shape(ctx, [[X - 7, Y + 4], [X + 7, Y + 4], [X + 13, Y + 36], [X - 13, Y + 36]], '#c9655b', { seed: p.id + 1, w: 2.4, pools: 2 });
        ctx.save(); ctx.translate(X, Y + 3); ctx.scale(d, 1);
        ctx.rotate(MR.rad(C.FLIPPER_REST - C.FLIPPER_SWING * (v.swing || 0)));
        var pts = ink.oval(0, 0, 10, 10, Math.PI / 2, Math.PI * 1.5).concat(ink.oval(L, 0, 8, 8, -Math.PI / 2, Math.PI / 2));
        ink.shape(ctx, pts, v.shots > 0 ? COLOR.flipper : '#cdbab0', { seed: p.id + 5, w: 3 });
        ink.line(ctx, [[14, -5], [L - 4, -4]], { seed: 2, w: 1.2, color: 'rgba(255,240,230,0.8)' });
        ink.hatch(ctx, 14, 3, 8, 0, -4, 5, 7, 9);
        ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fillStyle = COLOR.wood; ctx.fill();
        ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
        if (!v.hidePips) shots(ctx, X, Y + 48, v.shots);
      }
    }
  };

  // A straight piece is a flat ramp of any length.
  MR.art.straight = {
    behind: function (ctx, p) { MR.art.ramp.behind(ctx, flat(p)); },
    front: function (ctx, p) { MR.art.ramp.front(ctx, flat(p)); }
  };
  function flat(p) { return { x: p.x, y: p.y, w: p.w, h: 0, flip: false }; }

  // Cups are drawn from the same numbers the marble bumps into (MR.cupForm). Each shape gives the
  // left side of its outline from the rim down; the right side mirrors it.
  var CUPS = {
    funnel: function (f) {
      var a = f.mouth, n = f.neck;
      return { rim: 13, side: [[-a - 2, 6], [-n - 5, 48], [-n - 5, 86], [-n - 18, 92], [-n - 18, 101]], rings: [[47, n + 5], [86, n + 5]] };
    },
    mug: function (f) { return { rim: 9, side: [[-f.mouth - 3, 6], [-f.mouth, 62], [-f.mouth + 6, 71]], rings: [[14, f.mouth + 2]] }; },
    goblet: function (f) {
      var a = f.mouth;
      return { rim: 11, side: [[-a - 3, 4], [-a * 0.93 - 4, 21], [-a * 0.62 - 3, 43], [-7, 54], [-5, 70], [-7, 84], [-29, 93], [-29, 101]], rings: [[10, a + 1]] };
    },
    bottle: function (f) {
      var a = f.mouth, b = f.body;
      return { rim: 7, side: [[-a - 4, 4], [-a - 4, 41], [-b - 4, 61], [-b - 4, 96], [-b, 101]], rings: [[12, a + 4], [40, a + 4]] };
    }
  };
  MR.art.cup = {
    behind: function (ctx, cup) {
      var CX = cup.x * G, CY = cup.y * G, f = MR.cupForm(cup), look = CUPS[cup.shape || 'funnel'](f);
      ground(ctx, CX, CY + f.low, Math.max(44, f.mouth * 0.94), 2);
      if (cup.shape === 'mug') {                                // the handle
        var h = f.walls.slice(-3), pts = [[h[0][0], h[0][1]]].concat(h.map(function (w) { return [w[2], w[3]]; })).map(function (q) { return [CX + q[0], CY + q[1]]; });
        ink.line(ctx, pts, { seed: 12, w: 11 }); ink.line(ctx, pts, { seed: 12, w: 5.5, color: COLOR.cup });
      }
      ink.shape(ctx, ink.oval(CX, CY - 1, f.mouth + 4, look.rim), '#edd092', { seed: 21, w: 2.8 });
      ink.hatch(ctx, CX + f.mouth * 0.3, CY + 2, 7, -0.6, -4, 7, f.mouth > 40 ? 5 : 3, 4);
    },
    front: function (ctx, cup) {
      var CX = cup.x * G, CY = cup.y * G, f = MR.cupForm(cup), look = CUPS[cup.shape || 'funnel'](f), a = f.mouth;
      var right = look.side.map(function (q) { return [CX - q[0], CY + q[1]]; }), left = look.side.map(function (q) { return [CX + q[0], CY + q[1]]; }).reverse();
      var rim = ink.oval(CX, CY - 1, a + 4, look.rim, Math.PI, 0);
      ink.shape(ctx, rim.concat(right, left), COLOR.cup, { seed: 23, w: 3.2, pools: 8 });
      look.rings.forEach(function (r, i) { ink.line(ctx, ink.oval(CX, CY + r[0], r[1], 5, Math.PI, 0), { seed: 5 + i, w: 1.8 }); });
      if (!cup.shape || cup.shape === 'funnel') ink.hatch(ctx, CX + a * 0.79, CY + 18, -7, 7, -13, 3, a > 40 ? 5 : 3, 8);
      ink.hatch(ctx, CX + (f.neck || f.body || a) - (f.neck ? -2 : 4), CY + (cup.shape === 'bottle' ? 68 : f.neck ? 56 : 18), 0, 6, -12, 2, cup.shape === 'goblet' ? 3 : 5, 9);
    }
  };
  // Where the marble starts: a small open chute.
  MR.art.ball = {
    behind: function (ctx, start) {
      var x = start.x * G, y = start.y * G;
      ink.shape(ctx, [[x - 20, y - 26], [x + 20, y - 26], [x + 20, y + 14], [x - 20, y + 14]], '#efe3c6', { seed: 31, w: 1.8, pools: 3 });
    },
    front: function (ctx, start, o) {          // o: { page, word } to keep the word on the page and how big it is, or { unnamed }
      var x = start.x * G, y = start.y * G;
      ink.shape(ctx, [[x - 25, y - 28], [x - 17, y - 28], [x - 15, y + 15], [x - 21, y + 15]], '#c9ad7a', { seed: 32, w: 2.4, pools: 2 });
      ink.shape(ctx, [[x + 25, y - 28], [x + 17, y - 28], [x + 15, y + 15], [x + 21, y + 15]], '#c9ad7a', { seed: 33, w: 2.4, pools: 2 });
      var k = (o && o.word) || 1, side = o && o.page && start.x > o.page.cols * 0.75 ? -1 : 1;   // near the right edge the word goes on the left
      if (!o || !o.unnamed) ink.text(ctx, 'start', x + side * (26 + 32 * k), y - 8, 21 * k, 'rgba(43,38,34,0.75)');
    }
  };

  // A whole piece at once: for the tray, and while it is being carried.
  MR.drawPiece = function (ctx, p) {
    var art = MR.art[p.type];
    if (art.behind) art.behind(ctx, p);
    if (p.type === 'ball') MR.drawMarble(ctx, p.x * G, p.y * G, 0);
    var look = { shots: C.LAUNCHES, time: 0, kick: 0 };
    if (art.air) art.air(ctx, p, 0);
    if (art.live) art.live(ctx, p, look);
    if (art.over) art.over(ctx, p, look);
    if (art.front) art.front(ctx, p);
  };

  // The marble's colour is the player's choice. Its lighter and darker glass is mixed from the one colour.
  MR.marbleColors = ['#1683e6', '#d8402f', '#ee8a2a', '#f0c02e', '#3f9e4d', '#25a5a0', '#8350c4', '#e667a6', '#4a464c', '#e9e6dd'];
  var glass = null;
  function mix(c, to, k) { // k of the way from a colour to white (255) or black (0)
    return [1, 3, 5].map(function (i) { return Math.round(parseInt(c.substr(i, 2), 16) * (1 - k) + to * k); }).join(',');
  }
  MR.setMarbleColor = function (c) {
    MR.marbleColor = c;
    glass = c === MR.marbleColors[0] ? ['#c9f1ff', '#4db8ff', '#0f76dd', '#0a4fae', 'rgba(160,240,255,0.75)', 'rgba(5,50,130,0.45)']
      : ['rgb(' + mix(c, 255, 0.8) + ')', 'rgb(' + mix(c, 255, 0.32) + ')', c, 'rgb(' + mix(c, 0, 0.32) + ')', 'rgba(' + mix(c, 255, 0.65) + ',0.75)', 'rgba(' + mix(c, 0, 0.6) + ',0.45)'];
  };
  MR.setMarbleColor(MR.marbleColors[0]);
  MR.drawMarble = function (ctx, x, y, spin) {
    var R = C.MARBLE_R, g = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, R);
    g.addColorStop(0, glass[0]); g.addColorStop(0.3, glass[1]); g.addColorStop(0.72, glass[2]); g.addColorStop(1, glass[3]);
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip(); ctx.translate(x, y); ctx.rotate(spin);  // a swirl inside, so you can see it roll
    ctx.strokeStyle = glass[4]; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(5, 5, 8, 2.6, 4.9); ctx.stroke();
    ctx.strokeStyle = glass[5]; ctx.beginPath(); ctx.arc(-5, -4, 8, 5.7, 8); ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 4, y - 5.5, 3.6, 2.2, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
  };
})(typeof window !== 'undefined' ? window : globalThis);
