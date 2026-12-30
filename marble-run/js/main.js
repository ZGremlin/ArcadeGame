// Ties everything together: what is going on, and what happens each frame.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;
  var $ = function (id) { return document.getElementById(id); };
  function number(n) { return Math.round(n).toLocaleString('en-US'); }

  var scene = new MR.Scene($('board')), sound = new MR.Sound(MR.storage.loadMute());
  MR.levels.forEach(function (l) { l.extra = MR.storage.loadExtra(l); });
  var level = MR.storage.loadPlace(), camera = new MR.Camera(MR.pageOf(level));
  var action = MR.storage.loadAction(!camera.calm);   // follow the marble up close?
  function savedTower() { return MR.storage.loadTower(level) || MR.freshTower(level); }
  var builder = new MR.Builder(savedTower(), level);
  var best = MR.storage.loadBest(level), stars = 0, tests = MR.storage.loadTests();
  var coins = MR.storage.loadCoins(), pay = 0, shopOpen = false;   // pay: what the last run earned
  if (coins === null) MR.storage.saveCoins(coins = MR.shop.opening(MR.levels.reduce(function (n, l) { return n + (l.targets ? MR.storage.loadStars(l) : 0); }, 0)));
  var recent = level.targets ? level : null, mapOpen = false;   // the level tab, and the page for picking one
  var mode = 'ready';             // 'ready' | 'running' | 'done'
  var practice = false;           // is this run a TEST?
  var run = null, clock = new MR.Clock(), flipWaiting = false, paths = [], replanNow = true, planFor = null, MOST_LINES = 3, cardWaiting = false;
  var marble = { x: 0, y: 0, roll: 0 }, before = { x: 0, y: 0 };
  var message = '', messageUntil = 0;

  function parkMarble() {
    var s = builder.start() || { x: 1, y: 1 };
    marble.x = before.x = s.x * C.CELL; marble.y = before.y = s.y * C.CELL; marble.roll = 0;
  }
  function replan() {
    replanNow = true;                         // worked out once per frame, however much changed
  }
  // Dotted aiming lines. With more than three things to aim, only the one being used shows its line.
  function plan(view) {
    var aimed = builder.tower.pieces.filter(MR.canAim), using = view.pulled || (view.selected ? view.selected.id : null);
    if (aimed.length <= MOST_LINES) using = null;
    if (replanNow || using !== planFor) {
      if (aimed.length > MOST_LINES) aimed = aimed.filter(function (p) { return p.id === using; });
      paths = aimed.map(function (p) { return { id: p.id, line: MR.cannonPath(builder.tower, p, level) }; });
      replanNow = false; planFor = using;
    }
    return paths.filter(function (p) { return p.id !== view.skip; }).map(function (p) { return p.line; });
  }

  // ---- The view ----
  // A level opens with its whole page showing. The sandbox opens at the usual size, over what you built.
  function openView() {
    camera.page = MR.pageOf(level); seen = '';
    var b = null, ball = builder.start(), W = C.WIDTH, H = C.HEIGHT;
    if (!level.open) { camera.whole(true); return; }
    builder.tower.pieces.forEach(function (p) {
      var q = MR.pieceBox(p);
      b = b ? { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) } : q;
    });
    if (!b || (b.x1 <= W && b.y1 <= H)) camera.look(0, 0, 1, true);                  // the top left corner, where the page starts
    else if ((b.x1 - b.x0 <= W && b.y1 - b.y0 <= H) || !ball) camera.look((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 1, true);
    else camera.look(ball.x * C.CELL, ball.y * C.CELL + H / 4, 1, true);
  }
  // After a run: far enough out to see everywhere the marble went, and the cup it was heading for.
  function showRun() {
    var b = scene.lastBox(run && run.score.touched), cup = builder.cup();
    if (!b) return;
    if (cup) { b.x0 = Math.min(b.x0, cup.x * C.CELL - 70); b.x1 = Math.max(b.x1, cup.x * C.CELL + 70); b.y0 = Math.min(b.y0, cup.y * C.CELL); b.y1 = Math.max(b.y1, cup.y * C.CELL + 100); }
    camera.show(b);
  }
  function showLens() {
    var free = mode !== 'running';
    $('action').setAttribute('aria-pressed', String(action)); $('action').querySelector('b').textContent = action ? 'on' : 'off';
    $('go-shop').hidden = !level.targets; $('go-shop').disabled = !free; $('go-shop').innerHTML = 'Shop ' + MR.coin + number(coins);
    $('closer').disabled = !free || camera.goal.zoom >= C.MAX_ZOOM - 0.001;
    $('further').disabled = $('whole').disabled = !free || camera.goal.zoom <= camera.least() + 0.001;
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
      return run.world.flippers.length ? 'Press FLIPPER or Space to swing it' : '';
    }
    if (mode === 'ready' && level.opening && builder.tower.pieces.length <= level.opening.length) return 'Press DROP to see where the marble goes, then build on from there';
    if (mode === 'ready' && !builder.start()) return 'Drag the ball onto the page, or click where it should go';
    if (mode === 'ready' && !builder.cup()) return 'Now place a cup to catch it, and build a way there';
    if (mode === 'ready' && level.targets && MR.shop.kinds.every(function (t) { return builder.left(t) <= 0; })) return 'All your pieces are on the page. The shop has more';
    return mode === 'ready' ? 'Click an empty square to add a piece, or click a piece to change it' : '';
  }
  function showMode() {
    var busy = mode === 'running', i, dots = $('test').querySelectorAll('i');
    var ball = !!builder.start();
    $('drop').disabled = busy || !ball; $('test').disabled = busy || !ball || tests <= 0; $('stop').disabled = !busy; $('starter').disabled = busy;
    ['go-free', 'go-map', 'go-level'].forEach(function (id) { $(id).disabled = busy; });
    for (i = 0; i < dots.length; i++) dots[i].className = i < tests ? 'full' : '';
    $('test').title = tests > 0 ? 'Practice run without a score. ' + tests + ' left' : 'No tests left. DROP refills them';
    controls.refresh(); showSwing(); showLens();
  }
  function showSwing() { // the flipper button, for fingers: fades when every flipper is out of shots
    var on = mode === 'running' && run.world.flippers.length > 0;
    $('swing').hidden = !on; $('tray').hidden = on; if (on) $('kinds').hidden = true;
    $('swing').disabled = !on || !run.world.flippers.some(function (f) { return f.shots > 0; });
  }
  function hideCard() { cardWaiting = false; $('result').className = ''; }
  function showCard() {
    var s = run.score, won = run.world.ending === 'cup';
    cardWaiting = false;
    var next = MR.levels[MR.levels.indexOf(level) + 1];
    $('result-stars').innerHTML = level.targets && !practice ? starRow(stars) : '';
    $('result-goal').textContent = practice ? '' : MR.tipFor(level, stars, s);
    $('result-coins').innerHTML = pay ? '+' + pay + MR.coin : ''; $('result-coins').hidden = !pay;
    $('result-next').hidden = !(stars && next && !practice);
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
    if (mode === 'running' || !builder.start()) return;
    practice = asPractice;
    if (practice) { tests--; MR.storage.saveTests(tests); }
    run = new MR.Run(builder.tower, level); stars = 0; clock = new MR.Clock(); flipWaiting = false; record = false; pay = 0;
    parkMarble(); scene.startRun(); hideCard(); message = '';
    camera.whole();                           // where the view goes if the action camera is off
    mode = 'running'; showMode(); showScore(); sound.start();
  }
  function finish() {
    if (!practice) {
      record = run.score.final > best;
      if (record) { best = run.score.final; MR.storage.saveBest(level, best); }
      stars = MR.starsFor(level, run.world.ending, run.score.final);
      if (level.targets) {
        pay = MR.shop.earned(run.world.ending, run.score.final, MR.storage.loadStars(level), stars);
        coins += pay; MR.storage.saveCoins(coins);
      }
      if (stars > MR.storage.loadStars(level)) { MR.storage.saveStars(level, stars); showLevels(); }
      tests = C.TESTS; MR.storage.saveTests(tests);
    }
    mode = 'done'; cardWaiting = true; showRun();
    sound.finish(run.world.ending); showMode(); showScore();
  }
  function clear() { run = null; practice = false; parkMarble(); hideCard(); mode = 'ready'; showMode(); showScore(); }

  var game = {
    builder: builder, camera: camera, sound: sound,
    running: function () { return mode === 'running'; },
    canBuild: function () { return mode !== 'running' && !mapOpen && !shopOpen && camera.settled(); },
    canLook: function () { return mode !== 'running' && !mapOpen && !shopOpen; },
    action: function () { action = !action; MR.storage.saveAction(action); showLens(); },
    touched: function () { if (mode === 'done') clear(); },   // the player starts changing things again
    say: function (text) { message = text; messageUntil = performance.now() + (carrying() ? 1e9 : 2600); },
    drop: function () { begin(false); },
    test: function () { if (tests > 0) begin(true); },
    stop: function () {
      if (mode !== 'running') return;
      clear(); scene.clearEffects(); showRun(); game.say('Stopped. That run doesn\u2019t count.');
    },
    flip: function () { if (mode === 'running') flipWaiting = true; },
    starter: function () {
      builder.replace(MR.freshTower(level));
      game.say(level.targets ? 'Back to the beginning. Undo brings your pieces back.' : 'The page is empty. Undo brings everything back.');
    },
    mute: function () { sound.setMuted(!sound.muted); MR.storage.saveMute(sound.muted); showMute(); }
  };
  function showMute() {
    $('mute').className = sound.muted ? 'icon off' : 'icon';
    $('mute').setAttribute('aria-pressed', String(sound.muted));
    $('mute').title = sound.muted ? 'Sound is off (M)' : 'Sound is on (M)';
  }
  function carrying() { return !!(controls && controls.view().ghost); }

  // ---- Levels ----
  var cards = {};
  function star(full) {
    return '<svg class="star' + (full ? ' full' : '') + '" viewBox="0 0 32 32" aria-hidden="true"><path d="m16 3 4 9 9.5 1-7 6.5 2 9.5L16 24l-8.5 5 2-9.5-7-6.5L12 12z"/></svg>';
  }
  function starRow(n) { return star(n > 0) + star(n > 1) + star(n > 2); }
  function tab(button, name, extra, on) {
    button.innerHTML = '<span></span>' + (extra ? '<span class="stars">' + extra + '</span>' : '');
    button.firstChild.textContent = name; button.setAttribute('aria-pressed', String(on));
  }
  function nameOf(l) { return MR.levels.indexOf(l) + '. ' + l.name; }
  function showLevels() {
    var all = MR.levels.filter(function (l) { return l.targets; }), total = 0;
    all.forEach(function (l) {
      var got = MR.storage.loadStars(l), c = cards[l.id]; total += got;
      c.lastChild.innerHTML = starRow(got); c.className = l === level ? 'here' : '';
      c.setAttribute('aria-label', nameOf(l) + ', ' + got + ' of 3 stars');
    });
    tab($('go-free'), MR.levels[0].name, '', !mapOpen && !level.targets);
    tab($('go-map'), 'All levels', star(true) + '<b>' + total + ' of ' + all.length * 3 + '</b>', mapOpen);
    $('go-map').setAttribute('aria-expanded', String(mapOpen));
    $('go-level').hidden = !recent;
    if (recent) tab($('go-level'), nameOf(recent), starRow(MR.storage.loadStars(recent)), !mapOpen && level === recent);
    $('targets').innerHTML = level.targets ? [null].concat(level.targets).map(function (t, i) {
      return '<span>' + star(true).repeat(i + 1) + ' ' + (t ? number(t) : 'cup') + '</span>';
    }).join('') : '';
    $('starter').innerHTML = level.targets ? 'Start<br>over' : 'Clear<br>all';
    $('starter').title = level.targets ? 'Put this level back how it began' : 'Take everything off the page';
  }
  function openMap(on) {
    if (mode === 'running' || on === mapOpen) return;
    openShop(false);
    if (on) { controls.cancel(); paintCards(); }
    mapOpen = on; $('map').hidden = !on; $('play').inert = $('bar').inert = $('lens').inert = on; $('lens').style.visibility = on ? 'hidden' : '';
    showLevels(); controls.refresh();
    if (on) (cards[level.id] || cards[MR.levels[1].id]).focus({ preventScroll: true });
  }
  function visit(l) {
    if (mode === 'running') return;
    openMap(false); openShop(false);
    if (l === level) return;
    controls.cancel(); MR.storage.saveTower(level, builder.tower);
    level = l; if (l.targets) recent = l;
    MR.storage.savePlace(level); best = MR.storage.loadBest(level);
    builder.open(savedTower(), level); openView();
    scene.startRun(); scene.towerChanged(); message = ''; replan(); showLevels(); clear();
  }

  // ---- The shop ----
  var shop = new MR.ShopPage({
    panel: $('shop'), level: function () { return level; }, coins: function () { return coins; },
    spend: function (n) { coins -= n; MR.storage.saveCoins(coins); },
    bought: function () { MR.storage.saveExtra(level); sound.wake(); sound.place(); showMode(); }
  });
  function openShop(on) {
    if (on === shopOpen || (on && (mode === 'running' || !level.targets))) return;
    if (on) controls.cancel();
    shopOpen = on; $('play').inert = $('bar').inert = $('lens').inert = on;
    if (on) shop.open(); else { shop.close(); $('go-shop').focus({ preventScroll: true }); $('go-shop').blur(); }
    controls.refresh();
  }

  // ---- Page set-up ----
  function press(b, action) {
    b.addEventListener('click', function (e) { if (e.detail) b.blur(); sound.wake(); action(); });
  }
  press($('go-free'), function () { visit(MR.levels[0]); });
  press($('go-level'), function () { if (recent) visit(recent); });
  press($('go-shop'), function () { openShop(true); });
  press(shop.done, function () { openShop(false); });
  $('shop').addEventListener('click', function (e) { if (e.target === $('shop')) openShop(false); });
  press($('go-map'), function () { openMap(!mapOpen); });
  MR.levels.forEach(function (l) {   // one card per level; its picture is drawn when the page first opens
    if (!l.targets) return;
    var c = cards[l.id] = document.createElement('button'), name = document.createElement('span'), row = document.createElement('span');
    c.type = 'button'; name.textContent = nameOf(l); row.className = 'stars';
    c.appendChild(document.createElement('canvas')); c.appendChild(name); c.appendChild(row);
    press(c, function () { visit(l); });
    $('map').appendChild(c);
  });
  var painted = false;
  function paintCards() {
    if (painted) return;
    painted = true;
    Object.keys(cards).forEach(function (id) {
      var c = cards[id].firstChild; c.width = 424; c.height = 252; MR.levelPicture(c, MR.level(id));
    });
  }
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (shopOpen) openShop(false); else if (mapOpen) openMap(false); } });
  $('result-next').addEventListener('click', function (e) {
    e.stopPropagation(); visit(MR.levels[MR.levels.indexOf(level) + 1]);
  });
  function pieceButton(type, w, h) {
    var b = document.createElement('button'), label = document.createElement('span'), count = document.createElement('b');
    b.type = 'button'; label.appendChild(document.createTextNode('')); label.appendChild(count); b.appendChild(MR.pieceIcon(type, w, h)); b.appendChild(label);
    return { button: b, name: label.firstChild, count: count };
  }
  var rows = {};                    // the add menu's rows, one for each kind of piece
  var parts = { canvas: $('board'), pieceMenu: $('piece-menu'), addMenu: $('add-menu'), tray: {}, add: {}, kinds: $('kinds'), kind: {} };
  ['basics', 'ramps', 'launch', 'move'].forEach(function (k) {
    parts.kind[k] = $('kind-' + k); rows[k] = document.createElement('div'); $('add-menu').appendChild(rows[k]);
  });
  ['drop', 'test', 'stop', 'swing', 'starter', 'mute', 'undo', 'redo', 'move', 'turn', 'flip', 'length', 'remove', 'action', 'closer', 'further', 'whole'].forEach(function (id) { parts[id] = $(id); });
  Object.keys(MR.pieceTypes).forEach(function (t) {
    parts.tray[t] = pieceButton(t, 80, 46); $('tray').appendChild(parts.tray[t].button);
    parts.add[t] = pieceButton(t, 80, 46); rows[MR.pieceTypes[t].group].appendChild(parts.add[t].button);
  });
  var controls = new MR.Controls(game, parts);
  builder.onChange = function () {
    if (!builder.heldBack) MR.storage.saveTower(level, builder.tower);
    if (mode !== 'running') parkMarble();
    scene.towerChanged(); replan(); showMode();
  };
  $('result').addEventListener('click', game.touched);

  // Fit the screen: the 1280 x 720 play area with the level tabs above and the buttons below.
  function fit() {
    var s = Math.min(root.innerWidth / 1280, root.innerHeight / 860);
    $('stage').style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    scene.resize(Math.max(0.5, Math.min(2.5, s * (root.devicePixelRatio || 1))));
  }

  // ---- Every frame ----
  var last = 0, lastHint = null, seen = '';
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
      showScore(); showSwing();
      if (run.world.ending) finish();
    }
    m = mode === 'running' && action ? run.world.marble : null;
    camera.update(m && { x: marble.x, y: marble.y, vx: m.vx, vy: m.vy }, seconds);
    var now = [camera.x, camera.y, camera.zoom, camera.settled()].join();
    if (now !== seen) { seen = now; controls.viewMoved(); showLens(); }   // menus stay beside their piece
    if (cardWaiting && camera.settled()) showCard();
    var text = hint();
    if (text !== lastHint) { $('hint').textContent = lastHint = text; }

    var view = controls.view();
    view.tower = builder.tower; view.level = level; view.run = run; view.marble = marble; view.mode = mode; view.camera = camera; view.seconds = seconds;
    var ball = builder.start();                 // nothing to draw before there is a ball, or while it is being carried
    view.noMarble = mode === 'ready' && (!ball || (level.open && ball.id === view.skip));
    view.paths = mode !== 'running' ? plan(view) : [];
    scene.draw(view);
    root.requestAnimationFrame(frame);
  }

  root.addEventListener('resize', fit);
  openView(); parkMarble(); replan(); showMute(); showLevels(); showMode(); showScore(); fit();
  if (document.fonts && document.fonts.load) { // repaint once the lettering is ready
    document.fonts.load('20px "Marble Hand"').then(function () { scene.repaint(); }, function () {});
  }
  root.requestAnimationFrame(function (t) { last = t; frame(t); });
})(window);
