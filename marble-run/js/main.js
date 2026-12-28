// Ties everything together: what mode we are in, and what happens each frame.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('board'), scene = new MR.Scene(canvas);
  var tower = MR.storage.loadTower() || MR.starterTower();
  var best = MR.storage.loadBest();
  var mode = 'ready';             // 'ready' | 'running' | 'done'
  var run = null, clock = new MR.Clock(), flipWaiting = false, aiming = null, path = null;
  var marble = { x: 0, y: 0, roll: 0 }, before = { x: 0, y: 0 };

  function cannons() { return tower.pieces.filter(function (p) { return p.type === 'cannon'; }); }
  function parkMarble() { marble.x = before.x = C.START.x * C.CELL; marble.y = before.y = C.START.y * C.CELL; }
  function replan() { var c = cannons()[0]; path = c ? MR.cannonPath(tower, c) : null; }
  function number(n) { return Math.round(n).toLocaleString('en-US'); }

  var ENDINGS = {
    cup: 'In the cup!', left: 'Off the page!', stopped: 'The marble stopped', time: 'Out of time'
  };

  function showScore() {
    var s = run ? run.score : null;
    $('points').textContent = number(s ? s.points : 0);
    $('times').textContent = '\u00d7' + (s ? s.multiplier : 1);
    $('best').textContent = number(best);
  }

  function setMode(next) {
    mode = next;
    $('drop').disabled = mode === 'running';
    $('stop').disabled = mode !== 'running';
    $('reset').disabled = mode === 'running';
    document.body.className = mode;
  }

  function finish() {
    var s = run.score, won = run.world.ending === 'cup', record = s.final > best;
    if (record) { best = s.final; MR.storage.saveBest(best); }
    $('result-title').textContent = ENDINGS[run.world.ending];
    $('result-sum').textContent = won ? number(s.points) + ' \u00d7 ' + s.multiplier + ' =' : 'No multiplier this time';
    $('result-score').textContent = number(s.final);
    $('result-note').textContent = record ? 'New best!' : 'Best: ' + number(best);
    $('result').className = won ? 'show won' : 'show';
    setMode('done'); showScore();
  }

  var game = {
    canBuild: function () { return mode !== 'running'; },
    cannons: cannons,
    drop: function () {
      if (mode === 'running') return;
      run = new MR.Run(tower); clock = new MR.Clock(); flipWaiting = false;
      marble.roll = 0; parkMarble(); scene.startRun();
      $('result').className = ''; setMode('running'); showScore();
    },
    stop: function () {           // a stopped run is thrown away
      if (mode !== 'running') return;
      run = null; parkMarble(); scene.startRun(); setMode('ready'); showScore();
    },
    reset: function () {
      if (mode === 'running') return;
      tower = MR.starterTower(); run = null; parkMarble();
      $('result').className = '';
      MR.storage.saveTower(tower); scene.towerChanged(); replan(); setMode('ready'); showScore();
    },
    flip: function () { if (mode === 'running') flipWaiting = true; },
    aim: function (p, to) {
      aiming = p;
      if (mode === 'done') { run = null; parkMarble(); $('result').className = ''; setMode('ready'); showScore(); }
      if (to && (to.angle !== p.angle || to.power !== p.power)) {
        p.angle = to.angle; p.power = to.power; replan();
      }
    },
    aimDone: function () { aiming = null; MR.storage.saveTower(tower); }
  };

  // Fit the page: the 1280 x 720 play area plus the strip of buttons below it.
  function fit() {
    var s = Math.min(root.innerWidth / 1280, root.innerHeight / 812);
    $('stage').style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    scene.resize(Math.max(0.5, Math.min(3, s * (root.devicePixelRatio || 1))));
  }

  var last = 0;
  function frame(now) {
    var seconds = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    if (mode === 'running') {
      var n = clock.steps(seconds);
      for (var i = 0; i < n && !run.world.ending; i++) {
        before.x = run.world.marble.x; before.y = run.world.marble.y;
        run.step(flipWaiting); flipWaiting = false;
        scene.watch(run);
        marble.roll += run.world.marble.spin * C.DT;
      }
      var k = clock.left / C.DT, m = run.world.marble; // blend between two steps for smooth motion
      marble.x = before.x + (m.x - before.x) * k; marble.y = before.y + (m.y - before.y) * k;
      showScore();
      if (run.world.ending) finish();
    }
    var c = cannons()[0], aim = null;
    if (mode !== 'running' && c) { aim = MR.aimHandle(c); aim.active = aiming === c; }
    scene.draw({ tower: tower, run: run, marble: marble, mode: mode,
      path: mode === 'running' ? null : path, aim: aim, seconds: seconds });
    root.requestAnimationFrame(frame);
  }

  MR.connectControls(game, canvas, { drop: $('drop'), stop: $('stop'), reset: $('reset') });
  root.addEventListener('resize', fit);
  parkMarble(); replan(); setMode('ready'); showScore(); fit();
  if (document.fonts && document.fonts.load) { // repaint once the lettering is ready
    document.fonts.load('20px "Marble Hand"').then(function () { scene.towerChanged(); }, function () {});
  }
  root.requestAnimationFrame(function (t) { last = t; frame(t); });
})(window);
