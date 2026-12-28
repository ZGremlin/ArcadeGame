// Ties everything together: what is going on, and what happens each frame.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;
  var $ = function (id) { return document.getElementById(id); };
  function number(n) { return Math.round(n).toLocaleString('en-US'); }

  var scene = new MR.Scene($('board')), camera = new MR.Camera(), sound = new MR.Sound(MR.storage.loadMute());
  var builder = new MR.Builder(MR.storage.loadTower() || MR.starterTower());
  var best = MR.storage.loadBest(), tests = MR.storage.loadTests();
  var mode = 'ready';             // 'ready' | 'running' | 'done'
  var practice = false;           // is this run a TEST?
  var run = null, clock = new MR.Clock(), flipWaiting = false, path = null, cardWaiting = false;
  var marble = { x: 0, y: 0, roll: 0 }, before = { x: 0, y: 0 };
  var message = '', messageUntil = 0;

  function parkMarble() { marble.x = before.x = C.START.x * C.CELL; marble.y = before.y = C.START.y * C.CELL; marble.roll = 0; }
  function replan() {
    var c = builder.tower.pieces.filter(function (p) { return p.type === 'cannon'; })[0];
    path = c ? MR.cannonPath(builder.tower, c) : null;
  }

  // ---- Words and numbers on screen ----
  var ENDINGS = { cup: 'In the cup!', left: 'Off the page!', stopped: 'The marble stopped', time: 'Out of time' };

  function showScore() {
    var s = run && !practice ? run.score : null, testing = practice && run;
    $('points').textContent = testing ? 'practice' : number(s ? s.points : 0);
    $('times').textContent = testing ? '' : '\u00d7' + (s ? s.multiplier : 1);
    $('best').textContent = number(best);
  }
  function hint() {
    if (message && performance.now() < messageUntil) return message;
    if (mode === 'running') {
      return builder.tower.pieces.some(function (p) { return p.type === 'flipper'; }) ? 'Press Space to swing the flipper' : '';
    }
    return mode === 'ready' ? 'Click an empty square to add a piece, or click a piece to change it' : '';
  }
  function showMode() {
    var busy = mode === 'running', i, dots = $('test').querySelectorAll('i');
    $('drop').disabled = busy; $('test').disabled = busy || tests <= 0; $('stop').disabled = !busy; $('starter').disabled = busy;
    for (i = 0; i < dots.length; i++) dots[i].className = i < tests ? 'full' : '';
    $('test').title = tests > 0 ? 'Practice run without a score. ' + tests + ' left' : 'No tests left. DROP refills them';
    controls.refresh();
  }
  function hideCard() { cardWaiting = false; $('result').className = ''; }
  function showCard() {
    var s = run.score, won = run.world.ending === 'cup';
    cardWaiting = false;
    $('result-title').textContent = (practice ? 'Practice: ' : '') + ENDINGS[run.world.ending];
    if (practice) {
      $('result-sum').textContent = ''; $('result-score').textContent = '';
      $('result-note').textContent = tests ? tests + (tests === 1 ? ' test left' : ' tests left') : 'No tests left. DROP refills them.';
    } else {
      $('result-sum').textContent = won ? number(s.points) + ' \u00d7 ' + s.multiplier + ' =' : 'No multiplier this time';
      $('result-score').textContent = number(s.final);
      $('result-note').textContent = record ? 'New best!' : 'Best: ' + number(best);
    }
    $('result').className = 'show' + (won ? ' won' : '') + (practice ? ' practice' : '');
  }

  // ---- Runs ----
  var record = false;
  function begin(asPractice) {
    if (mode === 'running') return;
    practice = asPractice;
    if (practice) { tests--; MR.storage.saveTests(tests); }
    run = new MR.Run(builder.tower); clock = new MR.Clock(); flipWaiting = false; record = false;
    parkMarble(); scene.startRun(); hideCard(); message = '';
    mode = 'running'; showMode(); showScore(); sound.start();
  }
  function finish() {
    if (!practice) {
      record = run.score.final > best;
      if (record) { best = run.score.final; MR.storage.saveBest(best); }
      tests = C.TESTS; MR.storage.saveTests(tests);
    }
    mode = 'done'; cardWaiting = true;
    sound.roll(0); sound.finish(run.world.ending); showMode(); showScore();
  }
  function clear() { run = null; practice = false; parkMarble(); hideCard(); mode = 'ready'; showMode(); showScore(); }

  var game = {
    builder: builder, sound: sound,
    running: function () { return mode === 'running'; },
    canBuild: function () { return mode !== 'running' && camera.home(); },
    touched: function () { if (mode === 'done') clear(); },   // the player starts changing things again
    say: function (text) { message = text; messageUntil = performance.now() + (carrying() ? 1e9 : 2600); },
    drop: function () { begin(false); },
    test: function () { if (tests > 0) begin(true); },
    stop: function () {
      if (mode !== 'running') return;
      sound.roll(0); clear(); scene.startRun(); game.say('Stopped. That run doesn\u2019t count.');
    },
    flip: function () { if (mode === 'running') flipWaiting = true; },
    starter: function () { builder.replace(MR.starterTower()); game.say('Starter tower is back. Undo brings yours back.'); },
    mute: function () { sound.setMuted(!sound.muted); MR.storage.saveMute(sound.muted); showMute(); }
  };
  function showMute() {
    $('mute').className = sound.muted ? 'icon off' : 'icon';
    $('mute').setAttribute('aria-pressed', String(sound.muted));
    $('mute').title = sound.muted ? 'Sound is off (M)' : 'Sound is on (M)';
  }
  function carrying() { return !!(controls && controls.view().ghost); }

  // ---- Page set-up ----
  function pieceButton(type, w, h) {
    var b = document.createElement('button'), label = document.createElement('span'), count = document.createElement('b');
    b.type = 'button'; label.textContent = MR.pieceTypes[type].label + ' ';
    label.appendChild(count); b.appendChild(MR.pieceIcon(type, w, h)); b.appendChild(label);
    return { button: b, count: count };
  }
  var parts = { canvas: $('board'), pieceMenu: $('piece-menu'), addMenu: $('add-menu'), tray: {}, add: {} };
  ['drop', 'test', 'stop', 'starter', 'mute', 'undo', 'redo', 'move', 'turn', 'flip', 'length', 'remove'].forEach(function (id) { parts[id] = $(id); });
  Object.keys(MR.pieceTypes).forEach(function (t) {
    parts.tray[t] = pieceButton(t, 80, 46); $('tray').appendChild(parts.tray[t].button);
    parts.add[t] = pieceButton(t, 80, 46); $('add-menu').appendChild(parts.add[t].button);
  });
  var controls = new MR.Controls(game, parts);
  builder.onChange = function () {
    if (!builder.heldBack) MR.storage.saveTower(builder.tower);
    scene.towerChanged(); replan(); controls.refresh();
  };
  $('result').addEventListener('click', game.touched);

  // Fit the page: the 1280 x 720 play area plus the strip of buttons below it.
  function fit() {
    var s = Math.min(root.innerWidth / 1280, root.innerHeight / 812);
    $('stage').style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    scene.resize(Math.max(0.5, Math.min(2.5, s * (root.devicePixelRatio || 1))));
  }

  // ---- Every frame ----
  var last = 0, lastHint = null;
  function frame(now) {
    var seconds = Math.max(0, Math.min(0.1, (now - last) / 1000)), m; last = now;
    if (mode === 'running') {
      var n = clock.steps(seconds);
      for (var i = 0; i < n && !run.world.ending; i++) {
        before.x = run.world.marble.x; before.y = run.world.marble.y;
        run.step(flipWaiting); flipWaiting = false;
        var news = run.score.news.splice(0);
        if (practice) news = [];                 // no points in practice
        scene.watch(run, news);
        run.world.events.forEach(function (e) { sound.event(e); });
        if (news.length) sound.bonus(news.some(function (x) { return x.big; }));
        marble.roll += run.world.marble.spin * C.DT;
      }
      var k = clock.left / C.DT; m = run.world.marble; // blend between two steps for smooth motion
      marble.x = before.x + (m.x - before.x) * k; marble.y = before.y + (m.y - before.y) * k;
      sound.roll(run.world.touching && !run.world.held ? Math.hypot(m.vx, m.vy) : 0);
      showScore();
      if (run.world.ending) finish();
    }
    var wasHome = camera.home();
    m = mode === 'running' ? run.world.marble : null;
    camera.update(m && { x: marble.x, y: marble.y, vx: m.vx, vy: m.vy }, seconds);
    if (camera.home() !== wasHome) controls.refresh();
    if (cardWaiting && camera.home()) showCard();
    var text = hint();
    if (text !== lastHint) { $('hint').textContent = lastHint = text; }

    var view = controls.view();
    view.tower = builder.tower; view.run = run; view.marble = marble; view.mode = mode; view.camera = camera; view.seconds = seconds;
    view.path = mode !== 'running' && !(view.ghost && view.ghost.piece.type === 'cannon') ? path : null;
    scene.draw(view);
    root.requestAnimationFrame(frame);
  }

  root.addEventListener('resize', fit);
  document.addEventListener('visibilitychange', function () { if (document.hidden) sound.roll(0); });
  parkMarble(); replan(); showMute(); showMode(); showScore(); fit();
  if (document.fonts && document.fonts.load) { // repaint once the lettering is ready
    document.fonts.load('20px "Marble Hand"').then(function () { scene.towerChanged(); }, function () {});
  }
  root.requestAnimationFrame(function (t) { last = t; frame(t); });
})(window);
