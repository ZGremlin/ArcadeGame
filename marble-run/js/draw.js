// Puts the whole scene on screen. Only looks at the game; never changes it.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, ink = MR.ink, TAU = Math.PI * 2;

  function sheet() { return document.createElement('canvas'); }
  function Scene(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.page = sheet(); this.back = sheet(); this.front = sheet(); this.line = sheet();
    this.scale = 0; this.layerScale = 1; this.dirty = true; this.skip = null;
    this.time = 0; this.live = {};    // per-piece animation: spin, recoil and so on
    this.still = {};                  // ready-made pictures of pieces that are at rest
    this.trail = []; this.pops = []; this.sparks = [];
    this.last = [];                   // everywhere the most recent marble went...
    this.lineDirty = false;           // ...and whether its pencil line needs sketching again
  }

  Scene.prototype.resize = function (scale) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.layerScale = Math.min(3, scale * C.FOLLOW_ZOOM);   // sharp enough for the close-up camera
    this.canvas.width = Math.round(C.WIDTH * scale); this.canvas.height = Math.round(C.HEIGHT * scale);
    var self = this;
    [this.page, this.back, this.front].forEach(function (c) {
      c.width = Math.round(C.WIDTH * self.layerScale); c.height = Math.round(C.HEIGHT * self.layerScale);
    });
    this.line.width = this.canvas.width; this.line.height = this.canvas.height;   // only seen from the usual distance
    this.still = {};
    this.paintPage();
    this.dirty = this.lineDirty = true;
  };
  Scene.prototype.towerChanged = function () { this.dirty = true; };

  // Drawing a piece takes a while, so one that isn't moving is drawn once and reused.
  Scene.prototype.stamp = function (p, layer, v) {
    var key = p.id + layer, look = JSON.stringify(p) + v.shots + '/' + v.angle.toFixed(3), s = this.layerScale, q = this.still[key];
    if (!q || q.look !== look) {
      var b = MR.pieceBox(p), m = 46, c = q ? q.sheet : sheet();
      q = this.still[key] = { look: look, sheet: c, x: b.x0 - m, y: b.y0 - m, w: b.x1 - b.x0 + m * 2, h: b.y1 - b.y0 + m * 2 };
      c.width = Math.ceil(q.w * s); c.height = Math.ceil(q.h * s);
      var x = c.getContext('2d'); x.setTransform(s, 0, 0, s, -q.x * s, -q.y * s);
      MR.art[p.type][layer](x, p, v);
    }
    this.ctx.drawImage(q.sheet, q.x, q.y, q.sheet.width / s, q.sheet.height / s);
  };

  // The empty page is painted once.
  Scene.prototype.paintPage = function () {
    var b = this.page.getContext('2d'), s = this.layerScale, i;
    b.setTransform(s, 0, 0, s, 0, 0);
    ink.paper(b, C.WIDTH, C.HEIGHT);
    b.strokeStyle = 'rgba(110,92,60,0.13)'; b.lineWidth = 1; b.beginPath();
    for (i = 1; i < C.COLS; i++) { b.moveTo(i * G, 0); b.lineTo(i * G, C.HEIGHT); }
    for (i = 1; i < C.ROWS; i++) { b.moveTo(0, i * G); b.lineTo(C.WIDTH, i * G); }
    b.stroke();
  };
  // Parts that don't move during a run are repainted only when the tower changes.
  Scene.prototype.paintStill = function (tower, skip, level) {
    var s = this.layerScale, b = this.back.getContext('2d'), f = this.front.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.drawImage(this.page, 0, 0);
    b.setTransform(s, 0, 0, s, 0, 0); f.setTransform(s, 0, 0, s, 0, 0);
    f.clearRect(0, 0, C.WIDTH, C.HEIGHT);
    MR.fixtures(level).concat(tower.pieces).forEach(function (p) {
      var art = MR.art[p.type];
      if (p.id === skip) return;
      if (art.behind) art.behind(b, p);
      if (art.front) art.front(f, p);
    });
    this.dirty = false; this.skip = skip;
  };

  Scene.prototype.piece = function (id) {
    return this.live[id] || (this.live[id] = { angle: 0, rate: 0, kick: 0 });
  };
  Scene.prototype.clearEffects = function () { this.trail = []; this.pops = []; this.sparks = []; };
  Scene.prototype.startRun = function () { this.clearEffects(); this.last = []; this.lineDirty = true; };

  // Called after every movement step so nothing is missed on a slow screen.
  Scene.prototype.watch = function (run, news) {
    var self = this, m = run.world.marble;
    var hidden = run.world.held && run.world.held.piece.type === 'cannon';   // out of sight in the barrel
    if (run.world.tick % 4 === 0 && (!run.world.held || run.world.held.piece.type === 'loop')) {
      this.trail.push({ x: m.x, y: m.y, v: Math.hypot(m.vx, m.vy) });
      if (this.trail.length > 22) this.trail.shift();
    }
    if (run.world.held && run.world.held.piece.type !== 'loop') this.trail.length = 0;
    if (run.world.tick % 5 === 0 || run.world.ending) {
      this.last.push(hidden ? null : { x: m.x, y: m.y }); this.lineDirty = true;
    }
    run.world.events.forEach(function (e) {
      if (e.kind === 'knock') self.piece(e.piece.id).rate = (e.piece.flip ? -1 : 1) * 24;
      if (e.kind === 'launch') self.piece(e.piece.id).kick = 1;
      if (e.kind === 'launch' && e.piece.type === 'cannon') self.smoke(e.piece);
      if (e.kind === 'launch' || e.kind === 'knock' || (e.kind === 'bump' && e.strength > 220)) {
        self.sparks.push({ x: e.x, y: e.y, age: 0, life: 0.28, look: e.kind === 'launch' && e.piece.type !== 'cannon' ? 'big' : 'small' });
      }
      if (e.kind === 'end' && run.world.ending === 'cup') {
        self.sparks.push({ x: run.world.cup.x * G, y: run.world.cup.y * G - 6, age: 0, life: 1.1, look: 'party' });
      }
    });
    news.forEach(function (n) { self.pops.push({ text: n.text, x: n.x, y: n.y - 26, age: 0, big: n.big }); });
  };
  Scene.prototype.smoke = function (p) {
    var d = MR.cannonAim(p);
    for (var i = 0; i < 5; i++) {
      this.sparks.push({ look: 'smoke', x: p.x * G + d.x * 70, y: p.y * G + d.y * 70, age: -i * 0.03, life: 0.65,
        vx: d.x * (90 - i * 12) + (i - 2) * 16 * -d.y, vy: d.y * (90 - i * 12) + (i - 2) * 16 * d.x, size: 8 + (i * 3) % 7 });
    }
  };

  // view: { tower, level, run, marble, noMarble, mode, camera, path, handles, ghost, skip, selected, spot, seconds }
  Scene.prototype.draw = function (view) {
    var ctx = this.ctx, s = this.scale, dt = view.seconds, self = this, run = view.run, cam = view.camera;
    this.time += dt;
    var skip = view.skip || null;
    if (this.dirty) { // forget pictures of pieces that are gone
      var here = {}; view.tower.pieces.forEach(function (p) { here[p.id + 'live'] = here[p.id + 'over'] = true; });
      for (var k in this.still) if (!here[k]) delete this.still[k];
    }
    if (this.dirty || skip !== this.skip) this.paintStill(view.tower, skip, view.level);
    var z = s * cam.zoom;
    ctx.setTransform(z, 0, 0, z, this.canvas.width / 2 - cam.x * z, this.canvas.height / 2 - cam.y * z);
    ctx.drawImage(this.back, 0, 0, C.WIDTH, C.HEIGHT);

    if (view.mode !== 'running') this.drawLast();
    if (view.spot) this.drawSpot(view.spot);
    view.paths.forEach(function (p) { self.drawPath(p); });
    if (view.mode === 'running') this.drawTrail();

    var bodies = {};
    if (run) run.world.bodies.forEach(function (b) { if (b.piece) bodies[b.piece.id] = b; });
    var running = view.mode === 'running', reach = 230 + 640 / cam.zoom;   // pieces out of the camera's sight are skipped
    function drawLayer(p, layer) {
      var art = MR.art[p.type], b = bodies[p.id], v = self.piece(p.id);
      if (layer === 'live') { v.angle += v.rate * dt; v.rate *= Math.exp(-dt * 1.1); v.kick = Math.max(0, v.kick - dt * 2.6); if (Math.abs(v.rate) < 0.1) v.rate = 0; }
      if (!art[layer] || p.id === skip || Math.abs(p.x * G - cam.x) > reach || Math.abs(p.y * G - cam.y) > reach) return;
      var loaded = !!(run && b && run.world.held === b), look = { angle: v.angle, rate: v.rate, kick: v.kick, time: self.time,
        shots: b ? b.shots : MR.pieceTypes[p.type].launches, swing: b ? b.swing : 0, loaded: loaded, marble: view.marble,
        reach: b && b.reach, seat: b && b.seat, leaving: b && b.leaving, tick: run ? run.world.tick : 0 };
      var turning = p.type === 'ferris' ? look.tick : p.type === 'fan' && running;
      if (!running && p.type === 'fan') look.time = 0;
      if (turning || loaded || look.swing || look.kick || look.rate) art[layer](ctx, p, look);
      else self.stamp(p, layer, look);
    }
    view.tower.pieces.forEach(function (p) { if (MR.art[p.type].air && p.id !== skip) MR.art[p.type].air(ctx, p, running ? self.time : 0); });
    var held = run && run.world.held && run.world.held.piece.type === 'cannon';
    var inBarrel = run && run.world.bodies.some(function (b) { return b.ignore && b.piece.type === 'cannon'; });
    // While it leaves the barrel the marble is drawn first, so the cannon covers it.
    if (inBarrel) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);
    view.tower.pieces.forEach(function (p) { drawLayer(p, 'live'); });
    if (!held && !inBarrel && !view.noMarble) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);
    view.tower.pieces.forEach(function (p) { drawLayer(p, 'over'); });
    ctx.drawImage(this.front, 0, 0, C.WIDTH, C.HEIGHT);

    if (view.selected) this.drawFrame(view.selected, 'rgba(22,131,230,0.85)');
    if (view.ghost) this.drawGhost(view.ghost);
    (view.handles || []).forEach(function (h) { self.drawHandle(h); });
    this.drawSparks(dt); this.drawPops(dt);
  };

  // A pencil line showing where the last marble went, and a small cross where it ended.
  // It is sketched once on its own sheet, not every frame.
  Scene.prototype.drawLast = function () {
    if (this.lineDirty) this.paintLast();
    if (this.last.length) this.ctx.drawImage(this.line, 0, 0, C.WIDTH, C.HEIGHT);
  };
  Scene.prototype.paintLast = function () {
    var s = this.scale, b = this.line.getContext('2d'), end = this.last[this.last.length - 1], parts = [[]];
    b.setTransform(s, 0, 0, s, 0, 0); b.clearRect(0, 0, C.WIDTH, C.HEIGHT);
    this.lineDirty = false;
    this.last.forEach(function (p) { if (p) parts[parts.length - 1].push(p); else parts.push([]); });
    parts.forEach(function (path, i) { ink.pencil(b, path, 21 + i); });
    if (!end) return;
    ink.pencil(b, [{ x: end.x - 7, y: end.y - 6 }, { x: end.x + 6, y: end.y + 7 }], 5);
    ink.pencil(b, [{ x: end.x + 7, y: end.y - 7 }, { x: end.x - 6, y: end.y + 6 }], 6);
  };

  Scene.prototype.drawSpot = function (q) { // where a click would start a new piece
    var ctx = this.ctx, x = q.x * G, y = q.y * G, r = q.open ? 10 : 7;
    ctx.strokeStyle = q.open ? MR.colors.marble : 'rgba(43,38,34,0.45)'; ctx.lineWidth = q.open ? 3 : 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
  };

  // The box around a piece, in pixels.
  MR.pieceBox = function (p) {
    var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    MR.pieceTypes[p.type].bars(p, 0).forEach(function (s) {
      b.x0 = Math.min(b.x0, s.ax - s.r, s.bx - s.r); b.x1 = Math.max(b.x1, s.ax + s.r, s.bx + s.r);
      b.y0 = Math.min(b.y0, s.ay - s.r, s.by - s.r); b.y1 = Math.max(b.y1, s.ay + s.r, s.by + s.r);
    });
    if (MR.pieceTypes[p.type].track) { b.y0 -= 12; b.y1 += 14; }
    if (p.type === 'bucket') b.y1 += 26;
    if (p.type === 'ball') { b.y0 -= 12; b.x0 -= 9; b.x1 += 9; }   // the chute around it
    if (MR.pieceTypes[p.type].launches) b.y1 += 22;   // the shot counter underneath
    return b;
  };
  Scene.prototype.drawFrame = function (p, color) {
    var b = MR.pieceBox(p), ctx = this.ctx, m = 9;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.rect(b.x0 - m, b.y0 - m, b.x1 - b.x0 + m * 2, b.y1 - b.y0 + m * 2); ctx.stroke(); ctx.restore();
  };
  Scene.prototype.drawGhost = function (g) {
    var ctx = this.ctx;
    ctx.save(); ctx.globalAlpha = g.ok ? 0.88 : 0.4; MR.drawPiece(ctx, g.piece); ctx.restore();
    this.drawFrame(g.piece, g.ok ? 'rgba(63,143,98,0.95)' : 'rgba(200,67,47,0.95)');
    if (!g.ok) {
      var b = MR.pieceBox(g.piece);
      ink.text(ctx, 'no room', Math.max(50, Math.min(C.WIDTH - 50, (b.x0 + b.x1) / 2)), Math.max(16, b.y0 - 24), 24, '#c8432f', { halo: '#fbf7ea' });
    }
  };

  Scene.prototype.drawPath = function (pts) {
    var ctx = this.ctx;
    ctx.fillStyle = 'rgba(43,38,34,0.55)';
    pts.forEach(function (p, i) {
      if (i === pts.length - 1) return;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.3, 0, TAU); ctx.fill();
    });
    var e = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(22,131,230,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(e.x, e.y, C.MARBLE_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  };

  Scene.prototype.drawHandle = function (a) {   // the yellow dots
    var ctx = this.ctx;
    if (a.fromX !== undefined) {
      ctx.strokeStyle = 'rgba(43,38,34,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([2, 6]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.fromX, a.fromY); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(a.x, a.y, a.active ? 12 : 10, 0, TAU);
    ctx.fillStyle = a.active ? '#ffd45e' : '#f3bd45'; ctx.fill();
    ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2.6; ctx.stroke();
    if (a.label) {
      var left = a.x >= a.fromX;   // keep the label off the dotted path
      if (a.x < 130) left = false;
      ink.text(ctx, a.label, a.x + (left ? -14 : 14), Math.max(16, a.y - 19), 22, ink.LINE, { align: left ? 'right' : 'left', halo: 'rgba(249,244,230,0.9)' });
    }
  };

  Scene.prototype.drawTrail = function () { // three quick ink strokes behind a fast marble
    var ctx = this.ctx, t = this.trail, n = t.length;
    if (n < 6 || t[n - 1].v < 260) return;
    ctx.strokeStyle = ink.LINE; ctx.lineCap = ctx.lineJoin = 'round';
    [-7, 0, 7].forEach(function (off, k) {
      var from = Math.max(0, n - 4 - Math.min(n, Math.round(t[n - 1].v / 45)) - (k === 1 ? 3 : 0)), to = n - 4;
      ctx.lineWidth = k === 1 ? 1.8 : 1.3; ctx.globalAlpha = 0.6; ctx.beginPath();
      for (var i = from; i <= to; i++) {
        var a = t[Math.max(0, i - 1)], b = t[Math.min(n - 1, i + 1)], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        var x = t[i].x - (b.y - a.y) / len * off, y = t[i].y + (b.x - a.x) / len * off;
        if (i === from) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    });
  };

  Scene.prototype.drawSparks = function (dt) {
    var ctx = this.ctx;
    this.sparks = this.sparks.filter(function (p) { return (p.age += dt) < p.life; });
    this.sparks.forEach(function (p) {
      if (p.age < 0) return;
      var k = p.age / p.life, i, a;
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.lineCap = 'round';
      if (p.look === 'smoke') {
        var far = (1 - Math.exp(-p.age * 5)) / 5 * 3, r = p.size * (0.7 + k * 1.3);
        ctx.beginPath(); ctx.arc(p.x + p.vx * far, p.y + p.vy * far - k * 14, r, 0, TAU);
        ctx.fillStyle = '#ece4d6'; ctx.fill(); ctx.strokeStyle = ink.LINE; ctx.lineWidth = 1.8; ctx.stroke();
      } else if (p.look === 'party') {        // paper scraps thrown up and falling back
        for (i = 0; i < 30; i++) {
          a = Math.PI * (1.12 + 0.76 * ((i * 7) % 30) / 29); var v = 260 + (i * 53) % 190, t = p.age;
          ctx.save();
          ctx.translate(p.x + Math.cos(a) * v * t, p.y + Math.sin(a) * v * t + 420 * t * t); ctx.rotate(i + t * (4 + i % 5));
          ctx.fillStyle = MR.colors.wheel[i % 4]; ctx.fillRect(-5, -3.5, 10, 7);
          ctx.strokeStyle = ink.LINE; ctx.lineWidth = 1.3; ctx.strokeRect(-5, -3.5, 10, 7); ctx.restore();
        }
      } else {
        var big = p.look === 'big', n = big ? 9 : 6, reach = big ? 40 : 24;
        ctx.lineWidth = 2; ctx.strokeStyle = ink.LINE; ctx.beginPath();
        for (i = 0; i < n; i++) {
          a = i / n * TAU + 0.3; var r0 = 14 + reach * k, r1 = r0 + reach * 0.3 * (1 - k) + 2;
          ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0); ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
        }
        ctx.stroke();
      }
      ctx.restore();
    });
  };

  Scene.prototype.drawPops = function (dt) {
    var ctx = this.ctx;
    this.pops = this.pops.filter(function (p) { return (p.age += dt) < 1.2; });
    this.pops.forEach(function (p) {
      var grow = Math.min(1, p.age * 9), size = (p.big ? 46 : 31) * (grow < 1 ? 0.5 + grow * 0.7 : 1 + Math.max(0, 0.2 - (p.age - 0.11) * 2));
      ctx.save(); ctx.globalAlpha = Math.min(1, (1.2 - p.age) * 3);
      ctx.translate(Math.max(50, Math.min(C.WIDTH - 50, p.x)), Math.max(28, p.y - p.age * 34)); ctx.rotate(-0.07);
      ink.text(ctx, p.text, 0, 0, size, p.big ? '#c8432f' : ink.LINE, { halo: '#fbf7ea' });
      ctx.restore();
    });
  };

  // A small picture of a level for the level page: its start, its cup and the pieces already placed.
  MR.levelPicture = function (canvas, level) {
    var x = canvas.getContext('2d'), a = level.start, b = level.cup, W = canvas.width, H = canvas.height;
    var x0 = Math.min(a.x * G - 45, b.x * G - 85), x1 = Math.max(a.x * G + 45, b.x * G + 85), y0 = Math.min(a.y * G - 40, b.y * G - 30), y1 = Math.max(a.y * G + 40, b.y * G + 115);
    level.opening.forEach(function (p) { var q = MR.pieceBox(p); x0 = Math.min(x0, q.x0 - 20); x1 = Math.max(x1, q.x1 + 20); y0 = Math.min(y0, q.y0 - 20); y1 = Math.max(y1, q.y1 + 20); });
    var k = Math.min(W / (x1 - x0), H / (y1 - y0), W / 640);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    x.setTransform(k, 0, 0, k, W / 2 - (x0 + x1) / 2 * k, H / 2 - (y0 + y1) / 2 * k);
    MR.art.ball.behind(x, a); MR.art.cup.behind(x, b);
    level.opening.forEach(function (p) { if (MR.art[p.type].behind) MR.art[p.type].behind(x, p); });
    level.opening.forEach(function (p) { if (MR.art[p.type].live) MR.art[p.type].live(x, p, { shots: C.LAUNCHES, time: 0, hidePips: true }); });
    MR.drawMarble(x, a.x * G, a.y * G, 0);
    level.opening.forEach(function (p) { if (MR.art[p.type].front) MR.art[p.type].front(x, p); });
    level.opening.forEach(function (p) { if (MR.art[p.type].over) MR.art[p.type].over(x, p, { shots: C.LAUNCHES, time: 0, hidePips: true }); });
    MR.art.ball.front(x, a, true); MR.art.cup.front(x, b);
  };

  // A small picture of a piece for a tray or menu button.
  MR.pieceIcon = function (type, w, h) {
    var c = sheet(), x = c.getContext('2d'), k = 2, p = MR.freshPiece(type, 0, 0);
    var fit = { ball: [0.9, 0, 6], cup: [0.36, 0, -45], ramp: [0.42, -60, -10], pinwheel: [0.6, 0, 0], spring: [0.8, 0, 16], cannon: [0.44, -10, 6], flipper: [0.62, -36, -10],
      curve: [0.33, -56, -66], jump: [0.33, -100, -66], loop: [0.22, 0, 74], seesaw: [0.33, 0, -10], bucket: [0.5, 0, -10], sling: [0.55, -4, -2], ferris: [0.22, 0, -12], glove: [0.5, 0, 14], fan: [0.5, 2, -6] }[type];
    if (type === 'ramp') { p.w = 3; p.h = 1; }
    c.width = w * k; c.height = h * k; c.style.width = w + 'px'; c.style.height = h + 'px';
    x.setTransform(k * fit[0], 0, 0, k * fit[0], w * k / 2, h * k / 2); x.translate(fit[1], fit[2]);
    var art = MR.art[type];
    if (type === 'ball') { art.behind(x, p); MR.drawMarble(x, 0, 0, 0); art.front(x, p, true); return c; }
    if (type === 'cup') { art.behind(x, p); art.front(x, p); return c; }
    if (type === 'curve') p.size = 3;
    if (type === 'ramp') x.translate(0, -6);
    if (MR.pieceTypes[type].track) { art.behind(x, p); art.front(x, p); return c; }
    if (type === 'bucket' || type === 'ferris' || type === 'fan') art.behind(x, p);
    var look = { shots: C.LAUNCHES, time: 0, hidePips: true, kick: 0 };
    if (art.over) { art.live(x, p, look); art.over(x, p, look); }
    else art.live(x, p, { shots: C.LAUNCHES, time: 0, hidePips: true });
    return c;
  };

  MR.Scene = Scene;
})(window);
