// The hand-drawn look: pencil outlines, colour shaded in with pencil strokes, brush lettering and paper.
// The wobble is only for looks and never touches marble movement.
(function (root) {
  'use strict';
  var MR = root.MR, TAU = Math.PI * 2;

  function noise(seed) { // repeatable, so drawings don't flicker
    var s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function trace(ctx, pts, closed) {
    ctx.beginPath();
    pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    if (closed) ctx.closePath();
  }

  function wobble(pts, closed, amount, rnd) {
    var out = [], n = closed ? pts.length : pts.length - 1;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / 22));
      for (var j = 0; j < k; j++) {
        var t = j / k;
        out.push([a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * amount,
                  a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * amount]);
      }
    }
    if (!closed) out.push(pts[pts.length - 1]);
    return out;
  }

  // Slanting coloured-pencil strokes over a box: some darker than the colour underneath, some lighter.
  function shade(ctx, x0, y0, x1, y1, rnd) {
    var h = y1 - y0, lean = h * 0.7, gap = 3.4, tone, x;
    ctx.lineCap = 'round';
    for (tone = 0; tone < 2; tone++) {
      ctx.beginPath();
      for (x = x0 - lean + rnd() * gap; x < x1; x += gap * (0.6 + rnd() * 0.9)) {
        var a = rnd() * 0.25, b = 0.75 + rnd() * 0.3;
        ctx.moveTo(x + lean * (1 - a), y0 + h * a); ctx.lineTo(x + lean * (1 - b) + (rnd() - 0.5) * 2, y0 + h * b);
      }
      ctx.strokeStyle = tone ? 'rgba(255,252,240,0.3)' : 'rgba(62,38,24,0.17)'; ctx.lineWidth = tone ? 1.1 : 1.3; ctx.stroke();
    }
  }

  // The same path with its points a steady distance apart. Sharp turns are kept.
  function even(path, gap) {
    var out = [], i, k;
    path.forEach(function (p, i) {
      var a = out[out.length - 1], b = path[i + 1];
      if (!a || !b) { out.push(p); return; }
      var ux = p.x - a.x, uy = p.y - a.y, vx = b.x - p.x, vy = b.y - p.y, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
      if (u >= gap || (u > 1.5 && v > 1.5 && ux * vx + uy * vy < 0.8 * u * v)) out.push(p);
    });
    for (i = out.length - 1; i > 0; i--) {
      var q = out[i - 1], r = out[i], n = Math.round(Math.hypot(r.x - q.x, r.y - q.y) / gap), extra = [];
      for (k = 1; k < n; k++) extra.push({ x: q.x + (r.x - q.x) * k / n, y: q.y + (r.y - q.y) * k / n });
      Array.prototype.splice.apply(out, [i, 0].concat(extra));
    }
    return out;
  }

  var ink = MR.ink = {
    LINE: '#2b2622',
    noise: noise,

    // An outline in pencil: the same line gone over three times, never in quite the same place.
    line: function (ctx, pts, o) {
      o = o || {};
      var rnd = noise(o.seed || 7), w = o.w || 2.6, clear = ctx.globalAlpha;
      ctx.save();
      ctx.strokeStyle = o.color || ink.LINE; ctx.lineJoin = ctx.lineCap = 'round';
      [[1.1, 0.62, 0.82], [2, 0.4, 0.6], [2.9, 0.26, 0.5]].forEach(function (k) {
        trace(ctx, wobble(pts, o.closed, k[0], rnd), o.closed); ctx.lineWidth = w * k[1]; ctx.globalAlpha = clear * k[2]; ctx.stroke();
      });
      ctx.restore();
    },

    // A pencil line along a path of { x, y } points. Paint it on a see-through sheet:
    // the grain is made by rubbing tiny specks back out.
    pencil: function (ctx, path, seed, bold) {   // bold: how much thicker than usual
      bold = bold || 1;
      var rnd = noise(seed || 21), pts = even(path, 5 * bold), i, pass;
      if (pts.length < 2) return;
      function drift() { // a slow, smooth sway either side of the true path, never more than 1.2 px
        var knots = [], k;
        for (k = 0; k <= pts.length / 9 + 2; k++) knots.push((rnd() - 0.5) * 2.4);
        return function (n) {
          var t = n / 9, a = Math.floor(t), f = t - a; f = f * f * (3 - 2 * f);
          return knots[a] + (knots[a + 1] - knots[a]) * f;
        };
      }
      function stroke(from, to, sx, sy, width, dark) {
        ctx.beginPath();
        for (var n = from; n <= to; n++) ctx.lineTo(pts[n].x + sx(n), pts[n].y + sy(n));
        ctx.lineWidth = width * bold; ctx.strokeStyle = 'rgba(66,66,74,' + dark + ')'; ctx.stroke();
      }
      ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
      for (pass = 0; pass < 2; pass++) {
        var sx = drift(), sy = drift();
        stroke(0, pts.length - 1, sx, sy, pass ? 1.1 : 2, pass ? 0.4 : 0.5);
        for (i = Math.floor(rnd() * 12); i < pts.length - 4; i += 14 + Math.floor(rnd() * 22)) { // pressing harder here and there
          stroke(i, Math.min(pts.length - 1, i + 5 + Math.floor(rnd() * 12)), sx, sy, 1.5 + rnd() * 0.9, 0.28);
        }
      }
      ctx.globalCompositeOperation = 'destination-out';
      pts.forEach(function (p) {
        for (var n = 0; n < 7; n++) {
          ctx.globalAlpha = 0.35 + rnd() * 0.5; ctx.beginPath();
          ctx.arc(p.x + (rnd() - 0.5) * 7 * bold, p.y + (rnd() - 0.5) * 7 * bold, (0.3 + rnd() * 0.5) * bold, 0, TAU); ctx.fill();
        }
      });
      ctx.restore();
    },

    // Colour: a flat wash with uneven pools, shaded over in slanting pencil strokes, and a darker edge.
    wash: function (ctx, pts, color, o) {
      o = o || {};
      var rnd = noise(o.seed || 3), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      pts.forEach(function (p) {
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      });
      ctx.save();
      trace(ctx, pts, true);
      ctx.fillStyle = color; ctx.fill();
      ctx.clip();
      var size = Math.max(x1 - x0, y1 - y0), n = o.pools === undefined ? 5 : o.pools;
      for (var i = 0; i < n; i++) {
        var cx = x0 + rnd() * (x1 - x0), cy = y0 + rnd() * (y1 - y0), r = size * (0.12 + rnd() * 0.16) + 5;
        var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        var tone = i % 2 ? '255,250,235' : '70,35,20';
        g.addColorStop(0, 'rgba(' + tone + ',' + (i % 2 ? 0.34 : 0.17) + ')');
        g.addColorStop(1, 'rgba(' + tone + ',0)');
        ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      if (n) shade(ctx, x0, y0, x1, y1, rnd);
      trace(ctx, pts, true);
      ctx.strokeStyle = 'rgba(60,30,15,0.16)'; ctx.lineWidth = 6; ctx.stroke();
      ctx.restore();
    },

    shape: function (ctx, pts, color, o) {
      o = o || {};
      ink.wash(ctx, pts, color, o);
      ink.line(ctx, pts, { closed: true, seed: o.seed, w: o.w });
    },

    // Short parallel shading strokes between two edges.
    hatch: function (ctx, x, y, dx, dy, lx, ly, count, seed) {
      var rnd = noise(seed || 5);
      ctx.save(); ctx.strokeStyle = 'rgba(43,38,34,0.62)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      ctx.beginPath();
      for (var i = 0; i < count; i++) {
        var k = 0.65 + rnd() * 0.45, sx = x + dx * i + rnd(), sy = y + dy * i + rnd();
        ctx.moveTo(sx, sy); ctx.lineTo(sx + lx * k, sy + ly * k);
      }
      ctx.stroke(); ctx.restore();
    },

    oval: function (x, y, rx, ry, from, to) {
      var pts = [], a = from === undefined ? 0 : from, b = to === undefined ? TAU : to;
      var n = Math.max(8, Math.round((rx + ry) * Math.abs(b - a) / 14));
      for (var i = 0; i <= n; i++) {
        if (i === n && to === undefined) break;
        var t = a + (b - a) * i / n;
        pts.push([x + Math.cos(t) * rx, y + Math.sin(t) * ry]);
      }
      return pts;
    },

    text: function (ctx, str, x, y, size, color, o) {
      o = o || {};
      ctx.save();
      ctx.font = size + 'px "Marble Hand", "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive';
      ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (o.halo) { ctx.strokeStyle = o.halo; ctx.lineWidth = size * 0.28; ctx.strokeText(str, x, y); }
      ctx.fillStyle = color || ink.LINE; ctx.fillText(str, x, y);
      ctx.restore();
    },

    // A tile of paper. Its blotches carry on over the edges, so tiles meet without a seam.
    paper: function (ctx, w, h) {
      var rnd = noise(11), i;
      ctx.fillStyle = '#f9f4e6'; ctx.fillRect(0, 0, w, h);
      for (i = 0; i < 46; i++) {
        var x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 200;
        [-w, 0, w].forEach(function (dx) {
          [-h, 0, h].forEach(function (dy) {
            var X = x + dx, Y = y + dy, g;
            if (X < -r || X > w + r || Y < -r || Y > h + r) return;
            g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
            g.addColorStop(0, i % 2 ? 'rgba(255,255,250,0.35)' : 'rgba(222,203,160,0.10)');
            g.addColorStop(1, 'rgba(240,230,200,0)');
            ctx.fillStyle = g; ctx.fillRect(X - r, Y - r, r * 2, r * 2);
          });
        });
      }
      for (i = 0; i < 2600; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(140,110,60,0.07)' : 'rgba(255,255,255,0.5)';
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1);
      }
    },
    // The darker edge all round a page.
    edges: function (ctx, w, h) {
      [[0, 0, 70, 0], [w, 0, w - 70, 0], [0, 0, 0, 60], [0, h, 0, h - 60]].forEach(function (e) {
        var g = ctx.createLinearGradient(e[0], e[1], e[2], e[3]);
        g.addColorStop(0, 'rgba(206,178,120,0.22)'); g.addColorStop(1, 'rgba(206,178,120,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(e[0], e[2]), Math.min(e[1], e[3]), Math.abs(e[2] - e[0]) || w, Math.abs(e[3] - e[1]) || h);
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
