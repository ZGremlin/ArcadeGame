// Points. Reads what the movement code reports and nothing else.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;

  function Score() {
    this.points = 0; this.bonus = 0; this.multiplier = 1; this.final = null;
    this.touched = [];
    this.news = [];           // things worth a pop-up: { text, x, y, big }
  }
  // Call once after every movement step.
  Score.prototype.update = function (world) {
    for (var i = 0; i < world.events.length; i++) {
      var e = world.events[i];
      if ((e.kind !== 'touch' && e.kind !== 'gust') || this.touched.indexOf(e.piece) >= 0) continue;
      this.touched.push(e.piece);
      this.bonus += C.PIECE_BONUS;
      this.news.push({ text: '+' + C.PIECE_BONUS, x: e.x, y: e.y });
      var extra = MR.pieceTypes[e.piece.type].multiplier || 0;
      if (extra) {
        this.multiplier += extra;
        this.news.push({ text: '\u00d7' + this.multiplier + '!', x: e.x, y: e.y - 30, big: true });
      }
    }
    this.points = Math.floor(world.distance / C.PX_PER_POINT) + this.bonus;
    if (world.ending && this.final === null) {
      this.final = world.ending === 'cup' ? this.points * this.multiplier : this.points;
    }
  };
  MR.Score = Score;

  // One marble run: movement plus score, always advanced together.
  function Run(tower, level) {
    this.world = new MR.World(tower, level);
    this.score = new Score();
  }
  Run.prototype.step = function (pressed) {
    this.world.events.length = 0;
    this.world.step(pressed);
    this.score.update(this.world);
  };
  MR.Run = Run;

  // Turns uneven screen updates into even movement steps, so a slow or fast
  // screen can never change a run.
  function Clock() { this.left = 0; }
  Clock.prototype.steps = function (seconds) {
    this.left += Math.min(seconds, 0.1);
    var n = Math.floor(this.left / C.DT);
    this.left -= n * C.DT;
    return n;
  };
  MR.Clock = Clock;
})(typeof window !== 'undefined' ? window : globalThis);
