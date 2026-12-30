// Puts the whole scene on screen. Only looks at the game; never changes it.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, ink = MR.ink, TAU = Math.PI * 2;

  // Only what is in the window is ever painted, so a big page costs no more than a small one.
  var FRESH_MS = 7;       // time allowed per frame for sharpening pictures while the view is moving
  function sheet() { return document.createElement('canvas'); }
  function Scene(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.tile = sheet();              // one window's worth of paper, repeated across the page
    this.back = sheet(); this.front = sheet(); this.line = sheet();
    this.scale = 0; this.dirty = true; this.skip = null; this.painted = '';
    this.time = 0; this.live = {};    // per-piece animation: spin, recoil and so on
    this.still = {};                  // ready-made pictures of pieces that are at rest
    this.trail = []; this.pops = []; this.sparks = [];
    this.last = [];                   // everywhere the most recent marble went...
    this.lineDirty = false;           // ...and whether its pencil line needs sketching again
    this.lastHit = null;              // how far along that was, and where, when it last met something
    this.lineView = null; this.restless = 0;
  }

  Scene.prototype.resize = function (scale) {
    if (scale === this.scale) return;
    this.scale = scale;
    var W = Math.round(C.WIDTH * scale), H = Math.round(C.HEIGHT * scale), t = Math.min(2, Math.max(1, scale));
    [this.canvas, this.back, this.front, this.line].forEach(function (c) { c.width = W; c.height = H; });
    this.tile.width = C.WIDTH * t; this.tile.height = C.HEIGHT * t;
    var b = this.tile.getContext('2d'); b.setTransform(t, 0, 0, t, 0, 0); ink.paper(b, C.WIDTH, C.HEIGHT);
    this.dirty = this.lineDirty = true;
  };
  Scene.prototype.towerChanged = function () { this.dirty = true; };
  // Forget every picture, for when the lettering has loaded.
  Scene.prototype.repaint = function () { this.still = {}; this.dirty = true; };

  // Drawing a piece takes a while, so one that isn't moving is drawn once and reused. Its picture is
  // remade when the piece changes, and when the zoom calls for a sharper or smaller one.
  Scene.prototype.stamp = function (ctx, p, layer, v) {
    var key = p.id + p.type + layer, look = JSON.stringify(p) + (v ? v.shots + '/' + v.angle.toFixed(3) : ''), q = this.still[key], s = this.sharp;
    if (q && q.look === look && !touches(q, this.sight)) { q.used = this.time; return; }
    if (!q || q.look !== look || (q.s !== s && (this.moving ? performance.now() < this.freshUntil : true))) {
      var e = this.edgesOf(p, layer, v), c = q ? q.sheet : sheet();
      q = this.still[key] = { id: p.id, look: look, sheet: c, s: s, x: p.x * G + e.x, y: p.y * G + e.y, w: e.w, h: e.h };
      c.width = Math.ceil(q.w * s); c.height = Math.ceil(q.h * s);
      var x = c.getContext('2d'); x.setTransform(s, 0, 0, s, -q.x * s, -q.y * s);
      if (p.type === 'ball') MR.art.ball[layer](x, p, { page: this.page, word: this.word }); else MR.art[p.type][layer](x, p, v);
    }
    q.used = this.time;
    if (!touches(q, this.sight)) return;
    ctx.drawImage(q.sheet, q.x, q.y, q.sheet.width / q.s, q.sheet.height / q.s);
  };
  // How far the drawing of a piece reaches, measured from its own spot: found by drawing it small and
  // looking for ink. Pictures are trimmed to this, as painting blank borders is slow.
  Scene.prototype.edgesOf = function (p, layer, v) {
    var known = this.edges || (this.edges = {}), b = MR.pieceBox(p), m = p.type === 'ball' ? 130 : 60, k = 0.25;
    if (p.type === 'ball') return { x: b.x0 - m - p.x * G, y: b.y0 - m - p.y * G, w: b.x1 - b.x0 + m * 2, h: b.y1 - b.y0 + m * 2 };
    var key = layer + JSON.stringify(Object.assign({}, p, { id: 0, x: 0, y: 0 }));
    if (known[key]) return known[key];
    var w = Math.ceil((b.x1 - b.x0 + m * 2) * k), h = Math.ceil((b.y1 - b.y0 + m * 2) * k), c = sheet(), x, d, i, j;
    c.width = w; c.height = h; x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(k, 0, 0, k, -(b.x0 - m) * k, -(b.y0 - m) * k);
    MR.art[p.type][layer](x, p, v);
    d = x.getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 1) {
      x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); y0 = Math.min(y0, j); y1 = Math.max(y1, j + 1);
    }
    if (x1 <= x0) { x0 = y0 = 0; x1 = y1 = 1; }
    var pad = 6;
    return (known[key] = { x: b.x0 - m + x0 / k - pad - p.x * G, y: b.y0 - m + y0 / k - pad - p.y * G, w: (x1 - x0) / k + pad * 2, h: (y1 - y0) / k + pad * 2 });
  };
  // Drop pictures of pieces that are gone, or that have been out of sight for a while.
  Scene.prototype.tidy = function (pieces) {
    var here = { 0: true }, k, q;
    pieces.forEach(function (p) { here[p.id] = true; });
    for (k in this.still) { q = this.still[k]; if (!here[q.id] || this.time - q.used > 8) delete this.still[k]; }
    this.tidied = this.time;
  };

  // The paper, its squares and the darker edge of the page.
  Scene.prototype.drawPaper = function (ctx, v) {
    var g = this.page, i, j, W = C.WIDTH, H = C.HEIGHT;
    for (i = Math.floor(v.x0 / W); i * W < v.x1; i++) for (j = Math.floor(v.y0 / H); j * H < v.y1; j++) {
      if (i < 0 || j < 0 || i * W >= g.w || j * H >= g.h) continue;
      var w = Math.min(W, g.w - i * W), h = Math.min(H, g.h - j * H), t = this.tile.width / W;
      ctx.drawImage(this.tile, 0, 0, w * t, h * t, i * W, j * H, w + 0.5, h + 0.5);
    }
    ctx.strokeStyle = 'rgba(110,92,60,0.13)'; ctx.lineWidth = Math.min(2, Math.max(1, 0.7 / v.zoom)); ctx.beginPath();
    for (i = Math.max(1, Math.ceil(v.x0 / G)); i < g.cols && i * G < v.x1; i++) { ctx.moveTo(i * G, v.y0); ctx.lineTo(i * G, v.y1); }
    for (i = Math.max(1, Math.ceil(v.y0 / G)); i < g.rows && i * G < v.y1; i++) { ctx.moveTo(v.x0, i * G); ctx.lineTo(v.x1, i * G); }
    ctx.stroke();
    ink.edges(ctx, g.w, g.h);
  };
  // The parts that don't move during a run: under the marble, and over it.
  Scene.prototype.drawStill = function (ctx, layer, v, pieces, skip) {
    var self = this;
    if (layer === 'behind') this.drawPaper(ctx, v);
    pieces.forEach(function (p) { if (p.id !== skip && MR.art[p.type][layer] && inSight(p, v)) self.stamp(ctx, p, layer); });
  };
  function touches(q, v) { return q.x < v.x1 && q.x + q.w > v.x0 && q.y < v.y1 && q.y + q.h > v.y0; }
  function inSight(p, v) { // the biggest pieces reach about 8 squares
    return p.x * G > v.x0 - 400 && p.x * G < v.x1 + 400 && p.y * G > v.y0 - 400 && p.y * G < v.y1 + 400;
  }

  Scene.prototype.piece = function (id) {
    return this.live[id] || (this.live[id] = { angle: 0, rate: 0, kick: 0 });
  };
  Scene.prototype.clearEffects = function () { this.trail = []; this.pops = []; this.sparks = []; };
  Scene.prototype.startRun = function () { this.clearEffects(); this.last = []; this.lastHit = null; this.lineDirty = true; };

  // Called after every movement step so nothing is missed on a slow screen.
  Scene.prototype.watch = function (run, news) {
    var self = this, m = run.world.marble;
    var type = run.world.held && run.world.held.piece.type, hidden = type === 'cannon' || type === 'revolver';   // out of sight inside it
    if (run.world.tick % 4 === 0 && (!run.world.held || run.world.held.piece.type === 'loop')) {
      this.trail.push({ x: m.x, y: m.y, v: Math.hypot(m.vx, m.vy) });
      if (this.trail.length > 22) this.trail.shift();
    }
    if (run.world.held && run.world.held.piece.type !== 'loop') this.trail.length = 0;
    if (run.world.tick % 5 === 0 || run.world.ending) {
      this.last.push(hidden ? null : { x: m.x, y: m.y }); this.lineDirty = true;
    }
    run.world.events.forEach(function (e) {
      if (e.kind !== 'end') self.lastHit = { n: self.last.length, x: e.x, y: e.y };
      if (e.kind === 'knock') self.piece(e.piece.id).rate = (e.piece.flip ? -1 : 1) * 24;
      if (e.kind === 'launch') self.piece(e.piece.id).kick = 1;
      if (e.kind === 'launch' && e.piece.type === 'cannon') self.smoke(e.piece);
      if (e.kind === 'launch' && e.piece.type === 'revolver') self.gunSmoke(e, m);
      if (e.kind === 'launch' || e.kind === 'knock' || (e.kind === 'bump' && e.strength > 220)) {
        self.sparks.push({ x: e.x, y: e.y, age: 0, life: 0.28, look: e.kind === 'launch' && e.piece.type !== 'cannon' && e.piece.type !== 'revolver' ? 'big' : 'small' });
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

  // A flash, a small puff, and then two curls of smoke that drift up from the barrel.
  Scene.prototype.gunSmoke = function (e, m) {
    var v = Math.hypot(m.vx, m.vy), dx = m.vx / v, dy = m.vy / v, x = e.x - dx * 12, y = e.y - dy * 12, i;
    this.sparks.push({ look: 'flash', x: x, y: y, age: 0, life: 0.12, turn: Math.atan2(dy, dx) });
    for (i = 0; i < 4; i++) {
      this.sparks.push({ look: 'smoke', x: x, y: y, age: -i * 0.03, life: 0.6, vx: dx * (70 - i * 14) - dy * (i - 1.5) * 16, vy: dy * (70 - i * 14) + dx * (i - 1.5) * 16, size: 6 + (i * 3) % 5 });
    }
    for (i = 0; i < 2; i++) this.sparks.push({ look: 'curl', x: x + i * 7 * dx, y: y - 4, age: -0.18 - i * 0.22, life: 1.5, side: i ? -1 : 1 });
  };

  // view: { tower, level, run, marble, noMarble, mode, camera, path, handles, ghost, skip, selected, spot, seconds }
  Scene.prototype.draw = function (view) {
    var ctx = this.ctx, s = this.scale, dt = view.seconds, self = this, run = view.run, cam = view.camera;
    this.time += dt;
    this.page = cam.page; this.word = view.level.open ? 1 : Math.min(1.6, this.page.size);
    var skip = view.skip || null, z = s * cam.zoom, hw = C.WIDTH / 2 / cam.zoom, hh = C.HEIGHT / 2 / cam.zoom;
    var sight = { x0: cam.x - hw, y0: cam.y - hh, x1: cam.x + hw, y1: cam.y + hh, zoom: cam.zoom };
    this.zoom = cam.zoom; this.sight = sight;
    this.sharp = [0.4, 0.6, 0.85, 1.25, 1.8, 2.5].filter(function (k) { return k >= z * 0.98; })[0] || 3.2;
    var here = [cam.x, cam.y, cam.zoom, s].join();
    this.restless = here === this.lastHere ? this.restless + dt : 0; this.lastHere = here;
    this.moving = this.restless < 0.12; this.freshUntil = performance.now() + FRESH_MS;
    var pieces = MR.fixtures(view.level).concat(view.tower.pieces);
    if (this.dirty || this.time - this.tidied > 3) this.tidy(pieces);
    function aim(c) { c.setTransform(z, 0, 0, z, c.canvas.width / 2 - cam.x * z, c.canvas.height / 2 - cam.y * z); }
    function plain(c) { c.setTransform(1, 0, 0, 1, 0, 0); }
    if (!this.moving && (this.dirty || skip !== this.skip || this.painted !== here)) {   // the view is still: paint it once and keep it
      var b = this.back.getContext('2d'), f = this.front.getContext('2d');
      aim(b); this.drawStill(b, 'behind', sight, pieces, skip);
      plain(f); f.clearRect(0, 0, f.canvas.width, f.canvas.height); aim(f); this.drawStill(f, 'front', sight, pieces, skip);
      this.dirty = false; this.skip = skip; this.painted = here;
    }
    var kept = this.painted === here && !this.dirty && skip === this.skip;
    if (kept) { plain(ctx); ctx.drawImage(this.back, 0, 0); aim(ctx); } else { aim(ctx); this.drawStill(ctx, 'behind', sight, pieces, skip); }

    if (view.mode !== 'running') this.drawLast(cam);
    if (view.spot) this.drawSpot(view.spot);
    view.paths.forEach(function (p) { self.drawPath(p); });
    if (view.mode === 'running') this.drawTrail();

    var bodies = {};
    if (run) run.world.bodies.forEach(function (b) { if (b.piece) bodies[b.piece.id] = b; });
    var running = view.mode === 'running';
    function drawLayer(p, layer) {
      var art = MR.art[p.type], b = bodies[p.id], v = self.piece(p.id);
      if (layer === 'live') { v.angle += v.rate * dt; v.rate *= Math.exp(-dt * 1.1); v.kick = Math.max(0, v.kick - dt * 2.6); if (Math.abs(v.rate) < 0.1) v.rate = 0; }
      if (!art[layer] || p.id === skip || !inSight(p, sight)) return;
      var loaded = !!(run && b && run.world.held === b), look = { angle: v.angle, rate: v.rate, kick: v.kick, time: self.time,
        shots: b ? b.shots : MR.pieceTypes[p.type].launches, swing: b ? b.swing : 0, loaded: loaded, marble: view.marble,
        ready: b && b.ready, reach: b && b.reach, seat: b && b.seat, leaving: b && b.leaving, tick: run ? run.world.tick : 0 };
      var turning = p.type === 'ferris' ? look.tick : p.type === 'fan' && running;
      if (!running && p.type === 'fan') look.time = 0;
      if (turning || loaded || look.swing || look.kick || look.rate) art[layer](ctx, p, look);
      else self.stamp(ctx, p, layer, look);
    }
    view.tower.pieces.forEach(function (p) { if (MR.art[p.type].air && p.id !== skip && inSight(p, sight)) MR.art[p.type].air(ctx, p, running ? self.time : 0); });
    var held = run && run.world.held && (run.world.held.piece.type === 'cannon' || (run.world.held.piece.type === 'revolver' && run.world.held.swing > 0.04 && run.world.heldTicks > 60));
    var inBarrel = run && run.world.bodies.some(function (b) { return b.ignore && b.piece.type === 'cannon'; });
    // While it leaves the barrel the marble is drawn first, so the cannon covers it.
    if (inBarrel) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);
    view.tower.pieces.forEach(function (p) { drawLayer(p, 'live'); });
    if (!held && !inBarrel && !view.noMarble) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);
    view.tower.pieces.forEach(function (p) { drawLayer(p, 'over'); });
    if (kept) { plain(ctx); ctx.drawImage(this.front, 0, 0); aim(ctx); } else this.drawStill(ctx, 'front', sight, pieces, skip);

    if (view.shot) this.drawShot(view.shot);
    if (view.selected) this.drawFrame(view.selected, 'rgba(22,131,230,0.85)');
    if (view.ghost) this.drawGhost(view.ghost);
    (view.handles || []).forEach(function (h) { self.drawHandle(h); });
    this.drawSparks(dt); this.drawPops(dt);
  };

  // A pencil line showing where the last marble went, and a small cross where it ended. It is
  // sketched on its own sheet for the part of the page in the window, and again once the view has moved.
  Scene.prototype.drawLast = function (cam) {
    if (!this.last.length) return;
    var g = cam.goal, v = this.lineView, want = [g.x, g.y, g.zoom].join();
    if (this.lineDirty || (v.key !== want && !this.moving)) {
      v = this.lineView = { key: want, x: g.x - C.WIDTH / 2 / g.zoom, y: g.y - C.HEIGHT / 2 / g.zoom, zoom: g.zoom };
      this.paintLast(v);
    }
    this.ctx.drawImage(this.line, v.x, v.y, C.WIDTH / v.zoom, C.HEIGHT / v.zoom);
  };
  Scene.prototype.paintLast = function (v) {
    var s = this.scale * v.zoom, b = this.line.getContext('2d'), end = this.last[this.last.length - 1], parts = [[]];
    var bold = Math.min(2.2, Math.max(1, 0.9 / v.zoom)), u = Math.max(1, 1 / v.zoom);   // still easy to see on a whole big page
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, this.line.width, this.line.height);
    b.setTransform(s, 0, 0, s, -v.x * s, -v.y * s);
    this.lineDirty = false;
    this.last.forEach(function (p) { if (p) parts[parts.length - 1].push(p); else parts.push([]); });
    parts.forEach(function (path, i) { ink.pencil(b, path, 21 + i, bold); });
    if (!end) return;
    ink.pencil(b, [{ x: end.x - 7 * u, y: end.y - 6 * u }, { x: end.x + 6 * u, y: end.y + 7 * u }], 5, bold);
    ink.pencil(b, [{ x: end.x + 7 * u, y: end.y - 7 * u }, { x: end.x - 6 * u, y: end.y + 6 * u }], 6, bold);
  };
  // Everywhere the last marble went, as a box, for the camera. A long empty fall at the end is left
  // out after a little way: it would only push the view so far out that the build is hard to see.
  Scene.prototype.lastBox = function (hit) {                // hit: the pieces the marble touched
    var b = null, first = this.last[0], from = this.lastHit || (first && { n: 0, x: first.x, y: first.y });
    this.last.forEach(function (p, i) {
      if (!p || (from && i >= from.n && Math.hypot(p.x - from.x, p.y - from.y) > 260)) return;
      b = b || { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.y0 = Math.min(b.y0, p.y); b.y1 = Math.max(b.y1, p.y);
    });
    if (b) (hit || []).forEach(function (p) {
      var q = MR.pieceBox(p); b.x0 = Math.min(b.x0, q.x0); b.x1 = Math.max(b.x1, q.x1); b.y0 = Math.min(b.y0, q.y0); b.y1 = Math.max(b.y1, q.y1);
    });
    return b;
  };

  Scene.prototype.drawSpot = function (q) { // where a click would start a new piece
    var ctx = this.ctx, u = 1 / this.zoom, x = q.x * G, y = q.y * G, r = (q.open ? 10 : 7) * u;
    ctx.strokeStyle = q.open ? MR.colors.marble : 'rgba(43,38,34,0.45)'; ctx.lineWidth = (q.open ? 3 : 2) * u; ctx.lineCap = 'round';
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
    if (p.type === 'revolver') b.x1 = Math.max(b.x1, p.x * G + 26), b.x0 = Math.min(b.x0, p.x * G - 26);
    if (p.type === 'ball') { b.y0 -= 12; b.x0 -= 9; b.x1 += 9; }   // the chute around it
    if (MR.pieceTypes[p.type].launches) b.y1 += 22;   // the shot counter underneath
    return b;
  };
  Scene.prototype.drawFrame = function (p, color) {
    var b = MR.pieceBox(p), ctx = this.ctx, u = 1 / this.zoom, m = 9;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.5 * u; ctx.lineCap = 'round'; ctx.setLineDash([9 * u, 8 * u]);
    ctx.beginPath(); ctx.rect(b.x0 - m, b.y0 - m, b.x1 - b.x0 + m * 2, b.y1 - b.y0 + m * 2); ctx.stroke(); ctx.restore();
  };
  Scene.prototype.drawGhost = function (g) {
    var ctx = this.ctx;
    ctx.save(); ctx.globalAlpha = g.ok ? 0.88 : 0.4; MR.drawPiece(ctx, g.piece); ctx.restore();
    this.drawFrame(g.piece, g.ok ? 'rgba(63,143,98,0.95)' : 'rgba(200,67,47,0.95)');
    if (!g.ok) {
      var b = MR.pieceBox(g.piece);
      var u = 1 / this.zoom, v = this.sight;
      ink.text(ctx, 'no room', Math.max(v.x0 + 50 * u, Math.min(v.x1 - 50 * u, (b.x0 + b.x1) / 2)), Math.max(v.y0 + 16 * u, b.y0 - 24 * u), 24 * u, '#c8432f', { halo: '#fbf7ea' });
    }
  };

  Scene.prototype.drawPath = function (pts) {
    var ctx = this.ctx, dot = 2.3 * Math.max(1, 0.7 / this.zoom);
    ctx.fillStyle = 'rgba(43,38,34,0.55)';
    pts.forEach(function (p, i) {
      if (i === pts.length - 1) return;
      ctx.beginPath(); ctx.arc(p.x, p.y, dot, 0, TAU); ctx.fill();
    });
    var e = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(22,131,230,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(e.x, e.y, C.MARBLE_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  };

  Scene.prototype.drawShot = function (pts) {   // the first part of where the revolver would shoot, fading out
    var ctx = this.ctx, r = 2.5 * Math.max(1, 0.8 / this.zoom);
    pts.forEach(function (p, i) { ctx.fillStyle = 'rgba(43,38,34,' + (0.65 * (1 - i / pts.length)).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); });
  };

  Scene.prototype.drawHandle = function (a) {   // the yellow dots
    var ctx = this.ctx, u = 1 / this.zoom;    // the same size on screen however far out you are
    if (a.fromX !== undefined) {
      ctx.strokeStyle = 'rgba(43,38,34,0.7)'; ctx.lineWidth = 2 * u; ctx.setLineDash([2 * u, 6 * u]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.fromX, a.fromY); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(a.x, a.y, (a.active ? 12 : 10) * u, 0, TAU);
    ctx.fillStyle = a.active ? '#ffd45e' : '#f3bd45'; ctx.fill();
    ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2.6 * u; ctx.stroke();
    if (a.label) {
      var left = a.x >= a.fromX;   // keep the label off the dotted path
      if (a.x < this.sight.x0 + 130 * u) left = false;
      ink.text(ctx, a.label, a.x + (left ? -14 : 14) * u, Math.max(this.sight.y0 + 16 * u, a.y - 19 * u), 22 * u, ink.LINE, { align: left ? 'right' : 'left', halo: 'rgba(249,244,230,0.9)' });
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
      } else if (p.look === 'flash') {
        ctx.translate(p.x, p.y); ctx.rotate(p.turn);
        ink.shape(ctx, [[0, -6], [16, -14], [18, -6], [38, -7], [26, 0], [38, 8], [18, 6], [15, 14], [0, 6]], '#f3bd45', { seed: 3, w: 2, pools: 0 });
      } else if (p.look === 'curl') {
        var rise = 86 * (1 - Math.pow(1 - k, 2)), n0 = 44; ctx.globalAlpha = Math.min(1, k * 6) * (1 - k) * 0.8;
        ctx.beginPath();
        for (i = 0; i <= n0; i++) { a = i / n0; ctx.lineTo(p.x + p.side * (Math.sin(a * 17 + p.age * 2) * (3 + a * 11) + a * 10), p.y - rise * a - Math.cos(a * 17 + p.age * 2) * (2 + a * 6)); }
        ctx.strokeStyle = '#6f6a64'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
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
    var ctx = this.ctx, v = this.sight, u = Math.max(1, 0.8 / this.zoom);   // readable on a whole big page too
    this.pops = this.pops.filter(function (p) { return (p.age += dt) < 1.2; });
    this.pops.forEach(function (p) {
      var grow = Math.min(1, p.age * 9), size = (p.big ? 46 : 31) * (grow < 1 ? 0.5 + grow * 0.7 : 1 + Math.max(0, 0.2 - (p.age - 0.11) * 2));
      ctx.save(); ctx.globalAlpha = Math.min(1, (1.2 - p.age) * 3);
      ctx.translate(Math.max(v.x0 + 50 * u, Math.min(v.x1 - 50 * u, p.x)), Math.max(v.y0 + 28 * u, p.y - p.age * 34 * u)); ctx.scale(u, u); ctx.rotate(-0.07);
      ink.text(ctx, p.text, 0, 0, size, p.big ? '#c8432f' : ink.LINE, { halo: '#fbf7ea' });
      ctx.restore();
    });
  };

  // A small picture of a level for the level page: its start, its cup and the pieces already placed.
  MR.levelPicture = function (canvas, level) {
    var x = canvas.getContext('2d'), a = level.start, b = level.cup, W = canvas.width, H = canvas.height;
    var x0 = Math.min(a.x * G - 45, b.x * G - 85), x1 = Math.max(a.x * G + 45, b.x * G + 85), y0 = Math.min(a.y * G - 40, b.y * G - 30), y1 = Math.max(a.y * G + 40, b.y * G + 115);
    // On the biggest pages the ball and the cup are drawn larger than life, or you couldn't make them out.
    var big = MR.pageOf(level).size > 1 ? 1.9 : 1;
    x0 = Math.min(x0, a.x * G - 45 * big, b.x * G - 65 * big); x1 = Math.max(x1, a.x * G + 45 * big, b.x * G + 65 * big); y0 = Math.min(y0, a.y * G - 40 * big); y1 = Math.max(y1, b.y * G + 115 * big);
    function about(at, draw) { x.save(); x.translate(at.x * G, at.y * G); x.scale(big, big); x.translate(-at.x * G, -at.y * G); draw(); x.restore(); }
    var k = Math.min(W / (x1 - x0), H / (y1 - y0), W / 640);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    x.setTransform(k, 0, 0, k, W / 2 - (x0 + x1) / 2 * k, H / 2 - (y0 + y1) / 2 * k);
    about(a, function () { MR.art.ball.behind(x, a); }); about(b, function () { MR.art.cup.behind(x, b); });
    about(a, function () { MR.drawMarble(x, a.x * G, a.y * G, 0); });
    about(a, function () { MR.art.ball.front(x, a, { unnamed: true }); }); about(b, function () { MR.art.cup.front(x, b); });
  };

  // The start menu's picture: a little marble run, with the marble on its way down it.
  MR.titlePicture = function (canvas, tower) {
    var x = canvas.getContext('2d'), k = canvas.width / 1280, run = new MR.Run(tower, MR.levels[0]), m = run.world.marble, path = [], at, look = { shots: 0, time: 0, hidePips: true, kick: 0, angle: 0, rate: 0, swing: 0 };
    x.setTransform(k, 0, 0, k, 0, 0); ink.paper(x, 1280, 860);
    while (!run.world.ending) { run.step(false); path.push([m.x, m.y]); }
    tower.pieces.forEach(function (p) { if (MR.art[p.type].behind) MR.art[p.type].behind(x, p, look); });
    tower.pieces.forEach(function (p) { if (MR.art[p.type].live) MR.art[p.type].live(x, p, look); });
    at = path[Math.floor(path.length * 0.31)];
    x.beginPath(); path.forEach(function (q) { x.lineTo(q[0], q[1]); }); x.strokeStyle = 'rgba(43,38,34,0.42)'; x.lineWidth = 2.4; x.setLineDash([9, 8]); x.lineJoin = 'round'; x.stroke(); x.setLineDash([]);
    MR.drawMarble(x, at[0], at[1], 0.6);
    tower.pieces.forEach(function (p) { if (MR.art[p.type].front) MR.art[p.type].front(x, p, { unnamed: true }); });
  };

  // A small picture of a piece for a tray or menu button.
  MR.pieceIcon = function (type, w, h, as) {   // as: its settings, for the funnel's five shapes
    var c = sheet(), x = c.getContext('2d'), k = 2, p = MR.freshPiece(type, 0, 0);
    var fit = { ball: [0.9, 0, 6], cup: [0.36, 0, -45], ramp: [0.42, -60, -10], straight: [0.42, -80, 0], pinwheel: [0.6, 0, 0], spring: [0.8, 0, 16], cannon: [0.44, -10, 6], flipper: [0.62, -36, -10],
      curve: [0.33, -56, -66], jump: [0.33, -100, -66], loop: [0.22, 0, 74], seesaw: [0.33, 0, -10], bucket: [0.5, 0, -10], sling: [0.55, -4, -2], ferris: [0.22, 0, -12], glove: [0.5, 0, 14], fan: [0.5, 2, -6], funnel: [0.31, 0, -68], revolver: [0.6, -10, -6] }[type];
    if (as) Object.assign(p, as);
    if (as && as.spout) fit = [0.24, p.spout === 'straight' ? 0 : p.flip ? 18 : -18, -80];
    if (type === 'ramp') { p.w = 3; p.h = 1; }
    c.width = w * k; c.height = h * k; c.style.width = w + 'px'; c.style.height = h + 'px';
    x.setTransform(k * fit[0], 0, 0, k * fit[0], w * k / 2, h * k / 2); x.translate(fit[1], fit[2]);
    var art = MR.art[type];
    if (type === 'ball') { art.behind(x, p); MR.drawMarble(x, 0, 0, 0); art.front(x, p, { unnamed: true }); return c; }
    if (type === 'cup') { art.behind(x, p); art.front(x, p); return c; }
    if (type === 'curve') p.size = 3;
    if (type === 'ramp') x.translate(0, -6);
    if (MR.pieceTypes[type].track) { art.behind(x, p); art.front(x, p); return c; }
    if (type === 'bucket' || type === 'ferris' || type === 'fan') art.behind(x, p);
    if (type === 'funnel') { art.behind(x, p); art.front(x, p); return c; }
    var look = { shots: C.LAUNCHES, time: 0, hidePips: true, kick: 0, swing: type === 'revolver' ? MR.gunSwing(0) : 0 };
    if (art.over) { art.live(x, p, look); art.over(x, p, look); }
    else art.live(x, p, { shots: C.LAUNCHES, time: 0, hidePips: true });
    return c;
  };

  MR.Scene = Scene;
})(window);
