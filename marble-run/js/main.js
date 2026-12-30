// Ties everything together: what is going on, and what happens each frame.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config;
  var $ = function (id) { return document.getElementById(id); };
  function number(n) { return Math.round(n).toLocaleString('en-US'); }

  var scene = new MR.Scene($('board')), sound = new MR.Sound(MR.storage.loadMute());
  MR.levels.forEach(function (l) { l.extra = MR.storage.loadExtra(l); });
  MR.setMarbleColor(MR.storage.loadColor());
  var level = MR.storage.loadPlace(), camera = new MR.Camera(MR.pageOf(level));
  var action = MR.storage.loadAction(!camera.calm);   // follow the marble up close?
  function savedTower() { return MR.storage.loadTower(level) || MR.freshTower(level); }
  var builder = new MR.Builder(savedTower(), level);
  var best = MR.storage.loadBest(level), stars = 0, tests = MR.storage.loadTests();
  var coins = MR.storage.loadCoins(), pay = 0, shopOpen = false;   // pay: what the last run earned
  if (coins === null) MR.storage.saveCoins(coins = MR.shop.opening(MR.levels.reduce(function (n, l) { return n + (l.targets ? MR.storage.loadStars(l) : 0); }, 0)));
  var recent = MR.storage.loadGame(), mapOpen = false, homeOpen = false;   // recent: the level tab, and where Continue Game goes
  if (recent) MR.storage.saveGame(recent);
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
      if (run.world.gun()) return 'Aim up or down, or point where to shoot. Then FIRE';
      return run.world.flippers.length ? 'Press FLIPPER or Space to swing it' : '';
    }
    if (mode === 'ready' && level.targets && !builder.tower.pieces.length) return 'Which pieces will get the marble into the cup? Drag them up from below';
    if (mode === 'ready' && !builder.start()) return 'Drag the ball onto the page, or click where it should go';
    if (mode === 'ready' && !builder.cup()) return 'Now place a cup to catch it, and build a way there';
    if (mode === 'ready' && level.targets && MR.shop.kinds.every(function (t) { return builder.left(t) <= 0; })) return 'All your pieces are on the page. The shop has more';
    return mode === 'ready' ? 'Click an empty square to add a piece, or click a piece to change it' : '';
  }
  function showMode() {
    var busy = mode === 'running', i, dots = $('test').querySelectorAll('i');
    var ball = !!builder.start();
    $('drop').disabled = busy || !ball; $('test').disabled = busy || !ball || tests <= 0; $('stop').disabled = !busy; $('starter').disabled = busy;
    ['go-home', 'go-free', 'go-map', 'go-level'].forEach(function (id) { $(id).disabled = busy; });
    for (i = 0; i < dots.length; i++) dots[i].className = i < tests ? 'full' : '';
    $('test').title = tests > 0 ? 'Practice run without a score. ' + tests + ' left' : 'No tests left. DROP refills them';
    controls.refresh(); showSwing(); showLens();
  }
  // During a run the flipper button or the revolver's buttons take the tray's place. They fade when there is nothing to press them for.
  function showSwing() {
    var running = mode === 'running', guns = running && run.world.bodies.some(function (b) { return b.piece && b.piece.type === 'revolver'; });
    var holding = guns && run.world.held && run.world.held.piece.type === 'revolver', on = running && run.world.flippers.length > 0 && !holding, gun = guns && !on;
    $('swing').hidden = !on; $('gun').hidden = !gun; $('tray').hidden = on || gun;
    ['fire', 'gun-up', 'gun-down'].forEach(function (id) { $(id).disabled = !gun || !run.world.gun(); });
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
  var turning = 0;                            // 1 or -1 while the player holds a button to turn the revolver
  var record = false;
  function begin(asPractice) {
    if (mode === 'running' || !builder.start()) return;
    practice = asPractice;
    if (practice) { tests--; MR.storage.saveTests(tests); }
    run = new MR.Run(builder.tower, level); stars = 0; clock = new MR.Clock(); flipWaiting = false; record = false; pay = 0;
    parkMarble(); scene.startRun(); hideCard(); message = '';
    turning = 0;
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
    canBuild: function () { return mode !== 'running' && !homeOpen && !mapOpen && !shopOpen && camera.settled(); },
    canLook: function () { return mode !== 'running' && !homeOpen && !mapOpen && !shopOpen; },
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
    barTaken: function () {                   // the flipper's or the revolver's buttons are where the pieces usually are
      return mode === 'running' && run.world.bodies.some(function (b) { return b.piece && (b.piece.type === 'flipper' || b.piece.type === 'revolver'); });
    },
    turn: function (way) { turning = way; },
    aimAt: function (x, y) {                  // point a waiting revolver at a spot on the page; false if none is waiting
      if (mode !== 'running' || !run.world.gun()) return false;
      run.world.aimAt(x, y); return true;
    },
    starter: function () {
      builder.replace(MR.freshTower(level));
      game.say(level.targets ? 'All your pieces are back in the tray. Undo puts them back on the page.' : 'The page is empty. Undo brings everything back.');
    },
    mute: function () { sound.setMuted(!sound.muted); MR.storage.saveMute(sound.muted); showMute(); }
  };
  function showMute() {
    $('mute').className = sound.muted ? 'icon off' : 'icon';
    $('mute').setAttribute('aria-pressed', String(sound.muted));
    $('mute').title = sound.muted ? 'Sound is off (M)' : 'Sound is on (M)';
    menu.refresh();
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
    var all = MR.levels.filter(function (l) { return l.targets; }), total = 0, done = 0;
    all.forEach(function (l) {
      var got = MR.storage.loadStars(l), c = cards[l.id]; total += got; if (got) done++;
      c.lastChild.innerHTML = starRow(got); c.className = l === level ? 'here' : '';
      c.setAttribute('aria-label', nameOf(l) + ', ' + got + ' of 3 stars');
    });
    tab($('go-free'), MR.levels[0].name, '', !mapOpen && !level.targets);
    tab($('go-map'), 'All levels', '<b>' + done + ' of ' + all.length + ' done</b>', mapOpen);   // levels, not stars: "0 of 90" read as 90 levels
    $('page-stars').innerHTML = star(true) + ' ' + total + ' of ' + all.length * 3 + ' stars';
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
    if (on) { controls.cancel(); showPage(Math.floor((MR.levels.indexOf(recent || MR.levels[1]) - 1) / PER_PAGE)); }
    mapOpen = on; $('map').hidden = !on; $('play').inert = $('bar').inert = $('lens').inert = on; $('lens').style.visibility = on ? 'hidden' : '';
    showLevels(); controls.refresh();
    if (on) cards[(recent || MR.levels[1]).id].focus({ preventScroll: true });
  }
  function visit(l) {
    if (mode === 'running') return;
    openMap(false); openShop(false); openHome(false);
    if (l.targets) { recent = l; MR.storage.saveGame(l); }
    if (l === level) { showLevels(); return; }
    controls.cancel(); MR.storage.saveTower(level, builder.tower);
    enter(l);
  }
  function enter(l) {
    level = l;
    MR.storage.savePlace(level); best = MR.storage.loadBest(level);
    builder.open(savedTower(), level); openView();
    scene.startRun(); scene.towerChanged(); message = ''; replan(); showLevels(); clear();
  }

  // ---- The start menu ----
  function openHome(on) {
    if (mode === 'running' || on === homeOpen) return;
    if (on) { openMap(false); openShop(false); controls.cancel(); }
    homeOpen = on; $('levels').inert = $('play').inert = $('bar').inert = on;
    if (on) menu.open(); else menu.close();
    controls.refresh();
  }
  function newGame() {
    if (level.open) MR.storage.saveTower(level, builder.tower);
    MR.storage.clearGame();
    MR.levels.forEach(function (l) { l.extra = {}; });
    MR.storage.saveCoins(coins = MR.shop.opening(0)); tests = C.TESTS;
    recent = MR.levels[1]; MR.storage.saveGame(recent);
    openHome(false); controls.cancel(); enter(recent);
  }
  var menu = new MR.Menu({
    panel: $('home'), press: press,
    saved: function () { return recent ? nameOf(recent) : null; },
    progress: function () { return MR.levels.some(function (l) { return MR.storage.played(l); }); },
    newGame: newGame, resume: function () { if (recent) visit(recent); }, sandbox: function () { visit(MR.levels[0]); },
    muted: function () { return sound.muted; },
    mute: function (off) { if (off !== sound.muted) game.mute(); if (!off) { sound.wake(); sound.place(); } },
    color: function (c) {                       // everything with the marble in it is drawn again
      MR.setMarbleColor(c); MR.storage.saveColor(c); scene.repaint(); painted = {};
      var was = parts.tray.ball.button.firstChild; was.parentNode.replaceChild(MR.pieceIcon('ball', 80, 46), was);
      was = parts.add.ball.button.firstChild; was.parentNode.replaceChild(MR.pieceIcon('ball', 80, 46), was);
    }
  });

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
  press($('go-home'), function () { openHome(true); });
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
    $('cards').appendChild(c);
  });
  // The level page shows twelve at a time: the buttons, a swipe, the mouse wheel or the arrow keys turn to the next ones.
  var PER_PAGE = 12, pageNow = 0, painted = {}, PAGES = Math.ceil((MR.levels.length - 1) / PER_PAGE), swipe = null, turned = 0;
  function showPage(n) {
    pageNow = Math.max(0, Math.min(PAGES - 1, n));
    var from = pageNow * PER_PAGE;
    MR.levels.slice(1).forEach(function (l, i) {
      var b = cards[l.id], here = i >= from && i < from + PER_PAGE, c = b.firstChild;
      b.hidden = !here;
      if (here && !painted[l.id]) { painted[l.id] = true; c.width = 552; c.height = 328; MR.levelPicture(c, l); }
    });
    $('page-name').textContent = 'Levels ' + (from + 1) + ' to ' + Math.min(MR.levels.length - 1, from + PER_PAGE) + ' of ' + (MR.levels.length - 1);
    $('page-back').disabled = pageNow === 0; $('page-next').disabled = pageNow === PAGES - 1;
  }
  press($('page-back'), function () { showPage(pageNow - 1); });
  press($('page-next'), function () { showPage(pageNow + 1); });
  $('map').addEventListener('pointerdown', function (e) { swipe = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
  root.addEventListener('pointerup', function (e) {
    var dx = swipe ? e.clientX - swipe.x : 0, far = 0.05 * $('stage').getBoundingClientRect().width;
    if (swipe && Math.abs(dx) > far && Math.abs(dx) > Math.abs(e.clientY - swipe.y)) { turned = performance.now(); showPage(pageNow + (dx < 0 ? 1 : -1)); }
    swipe = null;
  });
  $('map').addEventListener('click', function (e) { if (performance.now() - turned < 350) { e.stopPropagation(); e.preventDefault(); } }, true);   // a swipe is not a tap on a level
  // Straight after a swipe, browsers swallow the next tap. So a finger works the buttons here itself, the moment it lifts.
  var finger = null;
  $('map').addEventListener('touchstart', function (e) { finger = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  $('map').addEventListener('touchend', function (e) {
    var t = e.changedTouches[0], b = e.target.closest('button'), still = finger && Math.hypot(t.clientX - finger.x, t.clientY - finger.y) < 0.02 * $('stage').getBoundingClientRect().width;
    if (e.cancelable) e.preventDefault();
    finger = null;
    if (still && b && !b.disabled) { turned = 0; b.click(); }
  });
  var wheelled = 0;
  $('map').addEventListener('wheel', function (e) {
    e.preventDefault();
    var by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, now = performance.now();
    if (Math.abs(by) > 8 && now - wheelled > 450) { wheelled = now; showPage(pageNow + (by > 0 ? 1 : -1)); }
  }, { passive: false });
  root.addEventListener('keydown', function (e) {
    if (mapOpen && (e.key === 'ArrowRight' || e.key === 'PageDown')) showPage(pageNow + 1);
    if (mapOpen && (e.key === 'ArrowLeft' || e.key === 'PageUp')) showPage(pageNow - 1);
  });
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (homeOpen) menu.back(); else if (shopOpen) openShop(false); else if (mapOpen) openMap(false); } });
  $('result-next').addEventListener('click', function (e) {
    e.stopPropagation(); visit(MR.levels[MR.levels.indexOf(level) + 1]);
  });
  function pieceButton(type, w, h) {
    var b = document.createElement('button'), label = document.createElement('span'), count = document.createElement('b');
    b.type = 'button'; label.appendChild(document.createTextNode('')); label.appendChild(count); b.appendChild(MR.pieceIcon(type, w, h)); b.appendChild(label);
    return { button: b, name: label.firstChild, count: count };
  }
  var rows = {};                    // the add menu's rows, one for each kind of piece
  var parts = { canvas: $('board'), pieceMenu: $('piece-menu'), addMenu: $('add-menu'), tray: {}, add: {}, shape: [], size: [], cup: [], kinds: $('kinds'), kind: {} };
  ['basics', 'ramps', 'launch', 'move'].forEach(function (k) {
    parts.kind[k] = $('kind-' + k); rows[k] = document.createElement('div'); $('add-menu').appendChild(rows[k]);
  });
  ['drop', 'test', 'stop', 'swing', 'fire', 'gun-up', 'gun-down', 'shapes', 'sizes', 'starter', 'mute', 'undo', 'redo', 'move', 'turn', 'flip', 'length', 'remove', 'action', 'closer', 'further', 'whole'].forEach(function (id) { parts[id] = $(id); });
  MR.funnelShapes.forEach(function (s, i) {   // the funnel's five shapes, as little pictures
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', ['Straight spout', 'Bent, to the right', 'Slanted, to the left', 'Slanted, to the right', 'Bent, to the left'][i]);
    b.appendChild(MR.pieceIcon('funnel', 50, 54, s)); $('shapes').appendChild(b); parts.shape.push({ button: b, to: s });
  });
  [['Small', 1], ['Medium', 2], ['Large', 3]].forEach(function (s) {   // cup sizes: in the cup's own menu, and in the tray
    var b = document.createElement('button'), t = document.createElement('button'), name = document.createElement('span');
    b.type = t.type = 'button'; b.textContent = s[0]; name.textContent = s[0] + ' cup';
    t.appendChild(MR.pieceIcon('cup', 80, 46, { size: s[1] })); t.appendChild(name);
    $('sizes').appendChild(b); parts.size.push({ button: b, size: s[1] }); parts.cup.push({ button: t, size: s[1] });
  });
  Object.keys(MR.pieceTypes).forEach(function (t) {
    parts.tray[t] = pieceButton(t, 80, 46); $('tray').appendChild(parts.tray[t].button);
    parts.add[t] = pieceButton(t, 80, 46); rows[MR.pieceTypes[t].group].appendChild(parts.add[t].button);
  });
  parts.cup.forEach(function (s) { $('tray').insertBefore(s.button, parts.tray.cup.button); });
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

  // While the player aims, the view holds the revolver and the cup, or the space in front of it if there is no cup.
  var taking = false;
  function showShot(p) {
    var x = p.x * C.CELL, y = p.y * C.CELL, d = p.flip ? -1 : 1, cup = builder.cup(), to = cup ? { x: cup.x * C.CELL, y: cup.y * C.CELL + 100 } : { x: x + d * 900, y: y };
    camera.show({ x0: Math.min(x - 160, to.x - 100), x1: Math.max(x + 160, to.x + 100), y0: Math.min(y - 260, to.y - 200), y1: Math.max(y + 140, to.y) });
  }
  // The revolver's yellow dot, and a few dots showing where the shot starts off.
  function aimMarks(view, gun) {
    var p = gun.piece, d = p.flip ? -1 : 1, deg = MR.gunAngle(gun.swing), a = deg * Math.PI / 180, from = MR.gunAt(p, gun.swing, 84, -6), out = MR.gunAt(p, gun.swing, 150, -6), i, t;
    view.handles = [{ kind: 'gun', id: p.id, fromX: from.x, fromY: from.y, x: out.x, y: out.y, label: Math.round(deg) + '\u00b0' }];
    view.shot = [];
    for (i = 4; i < 18; i++) { t = i * 0.024; view.shot.push({ x: from.x + Math.cos(a) * C.GUN_SPEED * d * t, y: from.y - Math.sin(a) * C.GUN_SPEED * t + C.GRAVITY * t * t / 2 }); }
  }

  // ---- Every frame ----
  var last = 0, lastHint = null, seen = '';
  function frame(now) {
    var seconds = Math.max(0, Math.min(0.1, (now - last) / 1000)), m; last = now;
    if (mode === 'running') {
      var n = clock.steps(seconds);
      for (var i = 0; i < n && !run.world.ending; i++) {
        before.x = run.world.marble.x; before.y = run.world.marble.y;
        run.world.turn = turning; run.step(flipWaiting); flipWaiting = false;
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
    var gun = mode === 'running' ? run.world.gun() : null;
    if (!!gun !== taking) { taking = !!gun; if (gun) showShot(gun.piece); else if (mode === 'running') camera.whole(); }
    m = mode === 'running' && action && !gun ? run.world.marble : null;   // back out to aim the revolver, so you can see the target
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
    if (gun) aimMarks(view, gun);
    scene.draw(view);
    root.requestAnimationFrame(frame);
  }

  root.addEventListener('resize', fit);
  openView(); parkMarble(); replan(); showMute(); showLevels(); showMode(); showScore(); fit();
  openHome(true);
  if (document.fonts && document.fonts.load) { // repaint once the lettering is ready
    document.fonts.load('20px "Marble Hand"').then(function () { scene.repaint(); }, function () {});
  }
  root.requestAnimationFrame(function (t) { last = t; frame(t); });
})(window);
