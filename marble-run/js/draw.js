// Puts the whole scene on screen. Only looks at the game; never changes it.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL, ink = MR.ink, TAU = Math.PI * 2;

  function Scene(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.back = document.createElement('canvas'); this.front = document.createElement('canvas');
    this.scale = 1; this.dirty = true;
    this.time = 0; this.live = {};    // per-piece animation: spin, recoil and so on
    this.trail = []; this.pops = []; this.sparks = [];
  }

  Scene.prototype.resize = function (scale) {
    if (scale === this.scale && this.canvas.width === Math.round(C.WIDTH * scale)) return;
    this.scale = scale;
    [this.canvas, this.back, this.front].forEach(function (c) {
      c.width = Math.round(C.WIDTH * scale); c.height = Math.round(C.HEIGHT * scale);
    });
    this.dirty = true;
  };

  Scene.prototype.towerChanged = function () { this.dirty = true; };

  // Parts that never move are painted once and reused every frame.
  Scene.prototype.paintStill = function (tower) {
    var s = this.scale, b = this.back.getContext('2d'), f = this.front.getContext('2d'), i;
    b.setTransform(s, 0, 0, s, 0, 0); f.setTransform(s, 0, 0, s, 0, 0);
    f.clearRect(0, 0, C.WIDTH, C.HEIGHT);
    ink.paper(b, C.WIDTH, C.HEIGHT);
    b.strokeStyle = 'rgba(110,92,60,0.13)'; b.lineWidth = 1; b.beginPath();
    for (i = 1; i < C.COLS; i++) { b.moveTo(i * G, 0); b.lineTo(i * G, C.HEIGHT); }
    for (i = 1; i < C.ROWS; i++) { b.moveTo(0, i * G); b.lineTo(C.WIDTH, i * G); }
    b.stroke();
    MR.art.start.behind(b); MR.art.start.front(f);
    MR.art.cup.behind(b); MR.art.cup.front(f);
    tower.pieces.forEach(function (p) {
      var art = MR.art[p.type];
      if (art.behind) art.behind(b, p);
      if (art.front) art.front(f, p);
    });
    this.dirty = false;
  };

  Scene.prototype.piece = function (id) {
    return this.live[id] || (this.live[id] = { angle: 0, rate: 0, kick: 0 });
  };

  Scene.prototype.startRun = function () { this.trail = []; this.pops = []; this.sparks = []; };

  // Called after every movement step so nothing is missed on a slow screen.
  Scene.prototype.watch = function (run) {
    var self = this, m = run.world.marble;
    if (run.world.tick % 4 === 0 && !run.world.held) {
      this.trail.push({ x: m.x, y: m.y, v: Math.hypot(m.vx, m.vy) });
      if (this.trail.length > 22) this.trail.shift();
    }
    if (run.world.held) this.trail.length = 0;
    run.world.events.forEach(function (e) {
      if (e.kind === 'knock') self.piece(e.piece.id).rate = (e.piece.flip ? -1 : 1) * 24;
      if (e.kind === 'launch') self.piece(e.piece.id).kick = 1;
      if (e.kind === 'launch' || e.kind === 'knock' || (e.kind === 'bump' && e.strength > 220)) {
        self.sparks.push({ x: e.x, y: e.y, age: 0, big: e.kind === 'launch' });
      }
      if (e.kind === 'end' && run.world.ending === 'cup') self.sparks.push({ x: C.CUP.x * G, y: C.CUP.y * G - 6, age: 0, big: true, party: true });
    });
    run.score.news.splice(0).forEach(function (n) {
      self.pops.push({ text: n.text, x: n.x, y: n.y - 26, age: 0, big: n.big });
    });
  };

  // view: { tower, run, marble, mode, path, aim, seconds }
  Scene.prototype.draw = function (view) {
    var ctx = this.ctx, s = this.scale, dt = view.seconds, self = this, run = view.run;
    this.time += dt;
    if (this.dirty) this.paintStill(view.tower);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.back, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);

    if (view.path) this.drawPath(view.path);
    if (view.mode === 'running') this.drawTrail();

    var liveBodies = {};
    if (run) run.world.bodies.forEach(function (b) { if (b.piece) liveBodies[b.piece.id] = b; });
    function drawLive(p) {
      var art = MR.art[p.type], b = liveBodies[p.id], v = self.piece(p.id);
      if (!art.live) return;
      v.angle += v.rate * dt; v.rate *= Math.exp(-dt * 1.1); v.kick = Math.max(0, v.kick - dt * 2.6);
      art.live(ctx, p, { angle: v.angle, rate: v.rate, kick: v.kick, time: self.time,
        shots: b ? b.shots : MR.pieceTypes[p.type].launches, swing: b ? b.swing : 0,
        loaded: !!(run && b && run.world.held === b) });
    }
    var hidden = run && (run.world.held || run.world.bodies.some(function (b) { return b.ignore; }));
    // While it leaves the barrel the marble is drawn first, so the cannon covers it.
    if (hidden && !run.world.held) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);
    view.tower.pieces.forEach(drawLive);
    if (!hidden) MR.drawMarble(ctx, view.marble.x, view.marble.y, view.marble.roll);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.front, 0, 0);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    if (view.aim) this.drawAim(view.aim);
    this.drawSparks(dt); this.drawPops(dt);
  };

  Scene.prototype.drawPath = function (pts) {
    var ctx = this.ctx;
    ctx.fillStyle = 'rgba(43,38,34,0.55)';
    pts.forEach(function (p, i) {
      ctx.beginPath(); ctx.arc(p.x, p.y, i === pts.length - 1 ? 0.1 : 2.3, 0, TAU); ctx.fill();
    });
    var e = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(22,131,230,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(e.x, e.y, C.MARBLE_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  };

  Scene.prototype.drawAim = function (a) {
    var ctx = this.ctx;
    ctx.strokeStyle = 'rgba(43,38,34,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([2, 6]); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.fromX, a.fromY); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(a.x, a.y, a.active ? 12 : 10, 0, TAU);
    ctx.fillStyle = a.active ? '#ffd45e' : '#f3bd45'; ctx.fill();
    ctx.strokeStyle = ink.LINE; ctx.lineWidth = 2.6; ctx.stroke();
    var left = a.x >= a.fromX;   // keep the label off the dotted path
    ink.text(ctx, a.label, a.x + (left ? -14 : 14), a.y - 19, 22, ink.LINE, { align: left ? 'right' : 'left', halo: 'rgba(249,244,230,0.9)' });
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
    this.sparks = this.sparks.filter(function (p) { return (p.age += dt) < (p.party ? 0.9 : 0.28); });
    this.sparks.forEach(function (p) {
      var life = p.party ? 0.9 : 0.28, k = p.age / life, n = p.party ? 16 : p.big ? 9 : 6;
      var reach = p.party ? 130 : p.big ? 40 : 24;
      ctx.globalAlpha = 1 - k; ctx.lineWidth = p.party ? 4 : 2; ctx.lineCap = 'round';
      for (var i = 0; i < n; i++) {
        var a = p.party ? Math.PI + (i + 0.5) / n * Math.PI : i / n * TAU + 0.3;
        ctx.strokeStyle = p.party ? MR.colors.wheel[i % 4] : ink.LINE;
        var r0 = 14 + reach * k, r1 = r0 + reach * 0.3 * (1 - k) + 2;
        ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
        ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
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

  MR.Scene = Scene;
})(window);
