// The camera: how much of the page is in the window. The player zooms and moves it while
// building; during a run it can follow the marble (the action camera) or show the whole page.
// zoom 1 is an ordinary page filling the window. x, y is the spot on the page in the middle of it.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;

  function Camera(page) {
    this.page = page;
    this.x = this.y = 0; this.zoom = 1;
    this.goal = { x: 0, y: 0, zoom: 1 };   // where the view is heading
    this.following = false;
    // Some people ask their computer for less movement; then it jumps instead of gliding.
    this.calm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.look(0, 0, 1, true);
  }
  var P = Camera.prototype;

  P.least = function () { return 1 / this.page.size; };        // the whole page
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // Never show past the paper.
  P.inside = function (v) {
    v.zoom = clamp(v.zoom, this.least(), C.MAX_ZOOM);
    var hw = C.WIDTH / 2 / v.zoom, hh = C.HEIGHT / 2 / v.zoom;
    v.x = clamp(v.x, hw, this.page.w - hw); v.y = clamp(v.y, hh, this.page.h - hh);
    return v;
  };
  P.look = function (x, y, zoom, now) {
    this.goal = this.inside({ x: x, y: y, zoom: zoom });
    if (now || this.calm) this.arrive();
  };
  P.arrive = function () { this.x = this.goal.x; this.y = this.goal.y; this.zoom = this.goal.zoom; };
  P.whole = function (now) { this.look(this.page.w / 2, this.page.h / 2, this.least(), now); };
  // Show a box on the page: as close as it allows, but no closer than the usual size.
  // The top is kept a little clear, because the result strip sits there.
  P.show = function (b, now) {
    var z = clamp(Math.min((C.WIDTH - 120) / (b.x1 - b.x0 + 1), (C.HEIGHT - 170) / (b.y1 - b.y0 + 1)), this.least(), Math.max(1, this.least()));
    this.look((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2 - 25 / z, z, now);
  };
  // Zoom while keeping the spot under a finger or the mouse where it is. sx, sy: place in the window.
  P.zoomAt = function (times, sx, sy, now) {
    var g = this.goal, px = g.x + (sx - C.WIDTH / 2) / g.zoom, py = g.y + (sy - C.HEIGHT / 2) / g.zoom;
    var z = clamp(g.zoom * times, this.least(), C.MAX_ZOOM);
    if (Math.abs(z - 1) < 0.03) z = 1;                          // settle on the usual size, which is the sharpest
    this.look(px - (sx - C.WIDTH / 2) / z, py - (sy - C.HEIGHT / 2) / z, z, now);
  };
  P.pan = function (dx, dy) { this.look(this.goal.x - dx / this.zoom, this.goal.y - dy / this.zoom, this.goal.zoom, true); };

  P.settled = function () {
    var g = this.goal;
    return !this.following && this.x === g.x && this.y === g.y && this.zoom === g.zoom;
  };
  P.toPage = function (sx, sy) { return { x: this.x + (sx - C.WIDTH / 2) / this.zoom, y: this.y + (sy - C.HEIGHT / 2) / this.zoom }; };
  P.toWindow = function (x, y) { return { x: (x - this.x) * this.zoom + C.WIDTH / 2, y: (y - this.y) * this.zoom + C.HEIGHT / 2 }; };

  // marble: the one to follow (with vx, vy), or null to glide to the goal
  P.update = function (marble, seconds) {
    var g = this.goal, k;
    this.following = !!marble;
    if (marble) {
      var fast = Math.min(1, Math.hypot(marble.vx, marble.vy) / 1100);
      var close = Math.max(this.least(), C.FOLLOW_ZOOM + (C.FAST_ZOOM - C.FOLLOW_ZOOM) * fast);
      this.zoom += (close - this.zoom) * (1 - Math.exp(-seconds * 2.2));
      k = 1 - Math.exp(-seconds * 5.5);
      this.x += (marble.x + marble.vx * 0.16 - this.x) * k; this.y += (marble.y + marble.vy * 0.1 - this.y) * k;
      var hw = C.WIDTH / 2 / this.zoom, hh = C.HEIGHT / 2 / this.zoom, mx = 80 / this.zoom, my = 80 / this.zoom;
      this.x = clamp(this.x, marble.x - hw + mx, marble.x + hw - mx);   // never let a fast marble out of sight
      this.y = clamp(this.y, marble.y - hh + my, marble.y + hh - my);
      this.inside(this);
      return;
    }
    if (this.settled()) return;
    k = 1 - Math.exp(-seconds * 7);
    this.x += (g.x - this.x) * k; this.y += (g.y - this.y) * k; this.zoom += (g.zoom - this.zoom) * k;
    if (Math.abs(g.x - this.x) + Math.abs(g.y - this.y) < 1.2 && Math.abs(g.zoom / this.zoom - 1) < 0.004) this.arrive();
  };
  MR.Camera = Camera;
})(window);
