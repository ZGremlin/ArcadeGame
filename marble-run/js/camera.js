// The camera: close behind the marble during a run, the whole page otherwise.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;

  function Camera() {
    this.x = C.WIDTH / 2; this.y = C.HEIGHT / 2; this.zoom = 1;
    // Some people ask their computer for less movement; then it stays still.
    this.still = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  Camera.prototype.home = function () { return this.zoom < 1.005; };

  // target: the marble to follow (with vx, vy), or null to go back to the whole page
  Camera.prototype.update = function (target, seconds) {
    if (this.still) return;
    var want = target ? C.FOLLOW_ZOOM : 1, k = 1 - Math.exp(-seconds * (target ? 2.4 : 6));
    this.zoom += (want - this.zoom) * k;
    if (!target && this.zoom < 1.005) this.zoom = 1;
    var tx = target ? target.x + target.vx * 0.16 : C.WIDTH / 2, ty = target ? target.y + target.vy * 0.1 : C.HEIGHT / 2;
    var m = 1 - Math.exp(-seconds * 5.5);
    this.x += (tx - this.x) * m; this.y += (ty - this.y) * m;
    var hw = C.WIDTH / 2 / this.zoom, hh = C.HEIGHT / 2 / this.zoom;
    if (target) { // never let a fast marble out of sight
      this.x = Math.max(target.x - hw + 70, Math.min(target.x + hw - 70, this.x));
      this.y = Math.max(target.y - hh + 60, Math.min(target.y + hh - 60, this.y));
    }
    this.x = Math.max(hw, Math.min(C.WIDTH - hw, this.x));   // and never show past the paper
    this.y = Math.max(hh, Math.min(C.HEIGHT - hh, this.y));
  };
  MR.Camera = Camera;
})(window);
