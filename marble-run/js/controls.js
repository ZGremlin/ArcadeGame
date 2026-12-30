// Mouse, keyboard and buttons. Turns what the player does into requests to the
// builder (changing the tower) and the game (dropping, stopping and so on).
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL;
  var TYPES = Object.keys(MR.pieceTypes);
  var KINDS = ['basics', 'ramps', 'launch', 'move'];   // the tray's tabs, used when there are too many pieces for one row
  var ONE_ROW = 6;

  // ---- The yellow dots ----
  // The cannon's dot sits further out for more power.
  var NEAR = 84, STEP = 6;
  function aimHandle(p) {
    var a = MR.rad(p.angle), r = NEAR + p.power * STEP, X = p.x * G, Y = p.y * G;
    return { kind: 'aim', id: p.id, fromX: X + Math.cos(a) * 66, fromY: Y - Math.sin(a) * 66,
      x: X + Math.cos(a) * r, y: Y - Math.sin(a) * r, label: p.angle + '\u00b0  power ' + p.power };
  }
  function aimFrom(p, x, y) {
    var dx = x - p.x * G, dy = p.y * G - y, deg = Math.atan2(dy, dx) * 180 / Math.PI, s = C.CANNON_ANGLE_STEP;
    if (deg < -90) deg += 360;
    return { angle: Math.max(0, Math.min(180, Math.round(deg / s) * s)),
      power: Math.max(0, Math.min(C.CANNON_MAX_POWER, Math.round((Math.hypot(dx, dy) - NEAR) / STEP))) };
  }
  function rampHandles(p) {
    var s = MR.pieceTypes[p.type].bars(p)[0];
    return [{ kind: 'end', id: p.id, high: true, x: s.ax, y: s.ay }, { kind: 'end', id: p.id, high: false, x: s.bx, y: s.by }];
  }

  // game: { builder, camera, sound, canBuild, touched, say, drop, test, stop, flip, turn, aimAt, starter, mute, running }
  MR.Controls = function (game, el) {
    var builder = game.builder, sound = game.sound, camera = game.camera;
    var mouse = { x: -99, y: -99, sx: -99, sy: -99, inside: false };   // on the page, and in the window (sx, sy)
    var fingers = {}, pinch = null; // two fingers zoom and move the page
    var slide = null;      // the empty page being dragged along: { sx, sy }
    var selected = null;   // id of the clicked piece
    var carry = null;      // { piece, from (id or null), grab, click (stuck to the mouse until clicked), ok }
    var press = null;      // a mouse press that may turn into a click or a drag
    var pull = null;       // a yellow dot being dragged: { handle, was }
    var aiming = false;    // a finger or the mouse is pointing the revolver
    var spot = null;       // grid point the add menu is open for
    var kind = KINDS[0];   // the tray tab that is showing
    var both = false;      // are the ball and the cup on the page?

    // ---- Helpers ----
    function place(e) {   // where in the window
      var r = el.canvas.getBoundingClientRect();
      return { sx: (e.clientX - r.left) * C.WIDTH / r.width, sy: (e.clientY - r.top) * C.HEIGHT / r.height };
    }
    function point(e) { var q = place(e); return Object.assign(q, camera.toPage(q.sx, q.sy)); }
    function reach(px) { return px / camera.zoom; }     // a distance on screen, measured on the page
    function inWindow(q) { return q.sx >= 0 && q.sx <= C.WIDTH && q.sy >= 0 && q.sy <= C.HEIGHT; }
    function nearest(q) { return { x: Math.round(q.x / G), y: Math.round(q.y / G) }; }
    function handles() {
      var list = [];
      if (!game.canBuild() || carry) return list;
      builder.tower.pieces.forEach(function (p) {
        if (MR.canAim(p)) list.push(aimHandle(p));
        if ((p.type === 'ramp' || p.type === 'straight') && p.id === selected) list = list.concat(rampHandles(p));
      });
      list.forEach(function (h) { h.active = !!pull && pull.handle.id === h.id && pull.handle.kind === h.kind; });
      return list;
    }
    function handleAt(q) {
      return handles().filter(function (h) {
        return Math.hypot(h.x - q.x, h.y - q.y) < reach(17);
      }).pop() || null;
    }
    function pieceAt(q) {
      var best = null, near = reach(13), f;
      builder.tower.pieces.forEach(function (p) {
        if (MR.pieceTypes[p.type].holds && MR.pieceTypes[p.type].holds(p, q.x, q.y)) { near = 0; best = p; }
        if (Math.abs(q.x - p.x * G) > 420 || Math.abs(q.y - p.y * G) > 420) return;
        if (p.type === 'cup' && (f = MR.cupForm(p)) && Math.abs(q.x - p.x * G) < f.mouth - 4 && q.y > p.y * G && q.y < p.y * G + f.low) { near = 0; best = p; }   // it is hollow
        MR.pieceTypes[p.type].bars(p, 0).forEach(function (s) {
          var d = MR.pointToBar(q.x, q.y, s) - s.r;
          if (d < near) { near = d; best = p; }
        });
      });
      return best;
    }

    // ---- Menus ----
    function put(menu, x, y) { // centred on x, and kept in the window
      menu.hidden = false;
      var w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(C.WIDTH - w - 8, x - w / 2)) + 'px';
      menu.style.top = Math.max(8, Math.min(C.HEIGHT - h - 8, y)) + 'px';
    }
    function refresh() {
      var p = selected !== null ? builder.find(selected) : null, free = game.canBuild();
      if (!p) selected = null;
      el.pieceMenu.hidden = true;
      if (p && free && !carry && !pull) {
        el.flip.hidden = !MR.edits.flip(p);
        el.turn.hidden = !MR.edits.turns(p).length;
        el.length.hidden = !MR.edits.length(p);
        var shapes = MR.pieceTypes[p.type].shapes;   // a funnel shows its five shapes to pick from instead
        el.shapes.hidden = !shapes;
        if (shapes) { el.flip.hidden = el.turn.hidden = true; el.shape.forEach(function (s) { s.button.setAttribute('aria-pressed', String(s.to.spout === p.spout && (s.to.flip === p.flip || p.spout === 'straight'))); }); }
        el.turn.textContent = p.type === 'cup' ? 'Shape' : 'Rotate';
        el.sizes.hidden = p.type !== 'cup';          // a cup shows its three sizes to pick from
        if (p.type === 'cup') el.length.hidden = true;
        var to = MR.edits.length(p), sizes = MR.pieceTypes[p.type].sizes;
        if (to) el.length.textContent = sizes ? (to.size > (p.size || sizes[0]) ? 'Bigger' : 'Smaller') : to.w > p.w ? 'Longer' : 'Shorter';
        var b = MR.pieceBox(p), from = camera.toWindow(b.x0, b.y0), end = camera.toWindow(b.x1, b.y1), below = end.y + 20;
        el.pieceMenu.hidden = false;
        put(el.pieceMenu, (from.x + end.x) / 2, below + el.pieceMenu.offsetHeight < C.HEIGHT - 6 ? below : from.y - 20 - el.pieceMenu.offsetHeight);
      }
      if (!spot || !free) { spot = null; el.addMenu.hidden = true; } else if (!el.addMenu.hidden) placeAdd();
      var many = TYPES.filter(function (t) { return MR.supply(builder.level, t); }).length > ONE_ROW;
      var set = !builder.left('ball') && !builder.left('cup'), cup = builder.cup(), size = cup ? cup.size || 3 : 0;
      if (set && !both && kind === 'basics') kind = 'ramps';     // both on the page: on to the ramps. The tab still changes the cup's size
      both = set;
      el.size.concat(el.cup).forEach(function (s) { s.button.setAttribute('aria-pressed', String(s.size === size)); });
      el.kinds.hidden = !many || game.barTaken(); el.addMenu.className = 'menu pieces' + (many ? ' many' : '');
      function stocked(k) { return TYPES.some(function (t) { return MR.pieceTypes[t].group === k && MR.supply(builder.level, t); }); }
      if (many && !stocked(kind)) kind = KINDS.filter(function (k) { return stocked(k) && !el.kind[k].disabled; })[0] || kind;
      KINDS.forEach(function (k) { el.kind[k].setAttribute('aria-pressed', String(k === kind)); el.kind[k].disabled = !stocked(k); });
      el.cup.forEach(function (s) { s.button.hidden = !many || kind !== 'basics' || !MR.supply(builder.level, 'cup'); s.button.disabled = game.running(); });
      TYPES.forEach(function (t) {
        el.add[t].button.hidden = !MR.supply(builder.level, t) || (MR.pieceTypes[t].fixture && !builder.left(t));
        el.tray[t].button.hidden = !MR.supply(builder.level, t) || (many && MR.pieceTypes[t].group !== kind) || (many && t === 'cup');   // the tray has a cup of each size instead
        var left = builder.left(t) - (carry && carry.from === null && carry.piece.type === t ? 1 : 0);
        showLeft(el.tray[t], t, left);
        el.tray[t].button.disabled = left <= 0 || game.running();
      });
      el.undo.disabled = !builder.past.length || game.running();
      el.redo.disabled = !builder.future.length || game.running();
    }
    function showLeft(b, t, n) {   // endless pieces show no number; a long name shortens to make room for one
      var type = MR.pieceTypes[t], endless = n === Infinity;
      b.name.textContent = (endless ? type.label : type.short || type.label) + ' ';
      b.count.textContent = endless ? '' : '\u00d7' + n;
    }
    function select(id) { selected = id; spot = null; refresh(); }
    function closeAll() { selected = null; spot = null; refresh(); }

    function openAdd(q) {
      spot = nearest(q);
      TYPES.forEach(function (t) {
        var a = el.add[t];
        a.fit = builder.fitNear(t, spot.x, spot.y);
        a.button.disabled = !a.fit;
        showLeft(a, t, builder.left(t));
      });
      el.addMenu.hidden = false;
      placeAdd();
    }
    function placeAdd() {
      var h = el.addMenu.offsetHeight, at = camera.toWindow(spot.x * G, spot.y * G);
      put(el.addMenu, at.x, at.y + 18 + h < C.HEIGHT ? at.y + 18 : at.y - 18 - h);
    }

    // ---- Carrying a piece ----
    function middle(p) {
      if (p.type === 'curve') return { x: (p.flip ? -1 : 1) * p.size * G / 3, y: p.size * G * 2 / 3 };
      if (p.type === 'cup') return { x: 0, y: 50 };
      if (p.type === 'funnel') return { x: 0, y: 60 };
      if (p.type === 'loop') return { x: 0, y: -p.size * G };
      if (p.type === 'jump') return { x: (p.flip ? -1 : 1) * 100, y: 70 };
      if (p.type === 'straight') return { x: p.w * G / 2, y: 0 };
      return p.type === 'ramp' ? { x: (p.flip ? -1 : 1) * p.w * G / 2, y: p.h * G / 2 } : { x: 0, y: 0 };
    }
    function follow() {
      var p = carry.piece, x = (mouse.x - carry.grab.x) / G, y = (mouse.y - carry.grab.y) / G, page = camera.page;
      var to = p.type === 'straight' && builder.magnet(p, x, y);   // it clicks onto the end of other track
      p.x = to ? to.x : Math.max(0, Math.min(page.cols, Math.round(x)));
      p.y = to ? to.y : Math.max(0, Math.min(page.rows, Math.round(y)));
      carry.ok = builder.fits(p);
    }
    function pickUp(piece, from, grab, click) {
      carry = { piece: Object.assign({}, piece), from: from, grab: grab || middle(piece), click: click, ok: false };
      selected = null; spot = null; press = null;
      follow(); refresh(); sound.lift();
      game.say(MR.pieceTypes[piece.type].fixture ? 'Put it anywhere there is room' : 'R turns it, F flips it, Esc puts it back');
    }
    function pickCup(size, click) {   // a cup of this size from the tray. There is only ever one, so it takes the old one's place
      var old = builder.cup();
      pickUp(old ? Object.assign({}, old, { size: size }) : Object.assign(MR.freshPiece('cup', 0, 0), { size: size }), old ? old.id : null, null, click);
      carry.swap = !!old;
    }
    function resizeCup(size) {
      var cup = builder.cup(), at;
      if (carry || !cup) return;
      at = camera.toWindow(cup.x * G, cup.y * G);
      if (at.x < 80 || at.x > C.WIDTH - 80 || at.y < 40 || at.y > C.HEIGHT - 120) camera.look(cup.x * G, cup.y * G, camera.goal.zoom);
      select(cup.id); attempt([{ size: size }]);
    }
    function letGo() { carry = null; game.say(''); refresh(); }
    function putDown() {
      var c = carry, p = c.piece, placed;
      if (!inWindow(mouse)) {                     // dropped back on the tray
        letGo();
        if (c.from !== null && !c.swap) { builder.remove(c.from); sound.lift(); }
        return;
      }
      if (!c.ok) {
        sound.refuse();
        if (!c.click) { letGo(); if (c.from !== null) select(c.from); }
        game.say('No room there');
        return;
      }
      letGo();
      if (c.from === null) placed = builder.add(p).id;
      else { var to = Object.assign({}, p); delete to.id; delete to.type; builder.change(c.from, to); placed = c.from; }
      sound.place(); select(placed);
    }

    // ---- Changing the clicked or carried piece ----
    function attempt(list) {
      if (carry) {
        if (!list.length) return;
        Object.assign(carry.piece, list[0]); carry.grab = middle(carry.piece); follow(); return;
      }
      if (selected === null) return;
      for (var i = 0; i < list.length; i++) if (builder.change(selected, list[i])) { sound.place(); refresh(); return; }
      if (list.length) { sound.refuse(); game.say('No room for that here. Try moving it first.'); }
    }
    function current() { return carry ? carry.piece : selected !== null ? builder.find(selected) : null; }
    var act = {
      move: function () { var p = current(); if (p && !carry) pickUp(p, p.id, null, true); },
      turn: function () { var p = current(); if (p) attempt(MR.edits.turns(p)); },
      flip: function () { var p = current(); if (p && MR.edits.flip(p)) attempt([MR.edits.flip(p)]); },
      length: function () { var p = current(); if (p && MR.edits.length(p)) attempt([MR.edits.length(p)]); },
      remove: function () {
        if (carry) { var from = carry.from; letGo(); if (from !== null) builder.remove(from); sound.lift(); return; }
        if (selected !== null) { builder.remove(selected); sound.lift(); closeAll(); }
      },
      undo: function () { if (carry) letGo(); else if (builder.undo()) sound.place(); refresh(); },
      redo: function () { if (carry) letGo(); else if (builder.redo()) sound.place(); refresh(); }
    };

    // ---- Mouse ----
    el.canvas.addEventListener('pointerdown', function (e) {
      sound.wake();
      if (e.pointerType === 'touch') {
        fingers[e.pointerId] = place(e);
        if (Object.keys(fingers).length === 2) { startPinch(); return; }
      }
      if (e.button !== 0 || pinch || !e.isPrimary) return;
      Object.assign(mouse, point(e));
      if (game.aimAt(mouse.x, mouse.y)) { e.preventDefault(); aiming = true; return; }
      if (!game.canBuild()) return;
      e.preventDefault(); game.touched();
      if (carry) { putDown(); return; }
      var h = handleAt(mouse), p;
      if (h) {
        pull = { handle: h, was: Object.assign({}, builder.find(h.id)) };
        spot = null; builder.begin(); refresh(); return;
      }
      p = pieceAt(mouse);
      press = { x: mouse.x, y: mouse.y, sx: mouse.sx, sy: mouse.sy, piece: p, wasOpen: spot !== null || selected !== null };
    });
    root.addEventListener('pointermove', function (e) {
      if (fingers[e.pointerId]) fingers[e.pointerId] = place(e);
      if (pinch) { movePinch(); return; }
      if (!e.isPrimary) return;
      Object.assign(mouse, point(e)); mouse.inside = e.target === el.canvas;
      if (aiming) { aiming = game.aimAt(mouse.x, mouse.y); return; }
      if (slide) {
        camera.pan(mouse.sx - slide.sx, mouse.sy - slide.sy); slide = { sx: mouse.sx, sy: mouse.sy };
        Object.assign(mouse, camera.toPage(mouse.sx, mouse.sy));
      } else if (pull) {
        if (pull.handle.kind === 'aim') builder.change(pull.handle.id, aimFrom(builder.find(pull.handle.id), mouse.x, mouse.y));
        else MR.edits.rampEnd(pull.was, pull.handle.high, mouse.x, mouse.y).slice(0, 5).some(function (o) { return builder.change(pull.handle.id, o.to); });
      } else if (carry) follow();
      else if (press && Math.hypot(mouse.sx - press.sx, mouse.sy - press.sy) > 6) {
        if (press.size) pickCup(press.size, false);
        else if (press.type) pickUp(MR.freshPiece(press.type, 0, 0), null, null, false);
        else if (press.piece) pickUp(press.piece, press.piece.id, { x: press.x - press.piece.x * G, y: press.y - press.piece.y * G }, false);
        else { slide = { sx: press.sx, sy: press.sy }; press = null; closeAll(); }
      }
      el.canvas.style.cursor = !game.canBuild() ? 'default' : slide || pull || carry ? 'grabbing' : handleAt(mouse) || pieceAt(mouse) ? 'grab' : 'pointer';
    });
    root.addEventListener('pointerup', function (e) {
      if (lift(e)) return;
      Object.assign(mouse, point(e));
      if (aiming) { aiming = false; return; }
      if (slide) { slide = null; return; }
      if (pull) { pull = null; builder.end(); refresh(); return; }
      if (carry && !carry.click) { putDown(); return; }
      if (!press || press.type || press.size) return;           // a click on the tray is handled by the button itself
      var was = press; press = null;
      if (was.piece) select(was.piece.id);
      else if (was.wasOpen) closeAll();
      else openAdd(mouse);
    });
    root.addEventListener('pointercancel', function (e) {
      aiming = false;
      if (lift(e)) return;
      press = slide = null; if (pull) { pull = null; builder.end(); } if (carry) letGo(); refresh();
    });

    // ---- Zooming ----
    // Two fingers: whatever one finger had begun is put back, and nothing else happens until both have lifted.
    function lift(e) {
      if (e.pointerType !== 'touch') return false;
      delete fingers[e.pointerId];
      if (!pinch) return !e.isPrimary;
      if (!Object.keys(fingers).length) pinch = null;
      return true;
    }
    function startPinch() {
      press = slide = null; aiming = false;
      if (pull) { builder.change(pull.handle.id, pull.was); pull = null; builder.end(); }
      if (carry) letGo();
      pinch = span() || {}; closeAll();
    }
    function span() {
      var f = Object.keys(fingers).map(function (k) { return fingers[k]; });
      if (f.length < 2) return null;
      return { sx: (f[0].sx + f[1].sx) / 2, sy: (f[0].sy + f[1].sy) / 2, wide: Math.max(20, Math.hypot(f[0].sx - f[1].sx, f[0].sy - f[1].sy)) };
    }
    function movePinch() {
      var now = span();
      if (now && pinch.wide && game.canLook()) { camera.pan(now.sx - pinch.sx, now.sy - pinch.sy); camera.zoomAt(now.wide / pinch.wide, now.sx, now.sy, true); }
      if (now) pinch = now;
    }
    el.canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (!game.canLook()) return;
      var q = place(e), by = e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1);
      camera.zoomAt(Math.exp(-Math.max(-240, Math.min(240, by)) * (e.ctrlKey ? 0.01 : 0.0016)), q.sx, q.sy, true);
    }, { passive: false });
    function zoomBy(times) { if (game.canLook()) camera.zoomAt(times, C.WIDTH / 2, C.HEIGHT / 2); }
    button(el.closer, function () { zoomBy(1.5); });
    button(el.further, function () { zoomBy(1 / 1.5); });
    button(el.whole, function () { if (game.canLook()) camera.whole(); });
    button(el.action, game.action);

    // ---- Buttons ----
    KINDS.forEach(function (k) { button(el.kind[k], function () { kind = k; refresh(); }); });
    function button(b, action) {
      b.addEventListener('click', function (e) { if (e.detail) b.blur(); sound.wake(); action(); });
    }
    button(el.drop, function () { cancel(); game.drop(); });
    button(el.test, function () { cancel(); game.test(); });
    button(el.stop, game.stop);
    el.swing.addEventListener('pointerdown', function (e) { if (e.button === 0) game.flip(); });   // at once, not when the finger lifts
    el.swing.addEventListener('click', function (e) { if (e.detail) el.swing.blur(); else game.flip(); });   // Enter on the keyboard
    el.fire.addEventListener('pointerdown', function (e) { if (e.button === 0) game.flip(); });
    el.fire.addEventListener('click', function (e) { if (e.detail) el.fire.blur(); else game.flip(); });
    [['gun-up', 1], ['gun-down', -1]].forEach(function (g) {   // turns for as long as it is held
      el[g[0]].addEventListener('pointerdown', function (e) { if (e.button === 0) { sound.wake(); game.turn(g[1]); } });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (k) { el[g[0]].addEventListener(k, function () { game.turn(0); el[g[0]].blur(); }); });
    });
    el.shape.forEach(function (s) { button(s.button, function () { if (current()) attempt([s.to]); }); });
    el.size.forEach(function (s) { button(s.button, function () { if (carry && carry.piece.type === 'cup') attempt([{ size: s.size }]); else resizeCup(s.size); }); });
    el.cup.forEach(function (s) {
      s.button.addEventListener('pointerdown', function (e) {
        sound.wake();
        if (e.button !== 0 || !e.isPrimary || !game.canBuild()) return;
        e.preventDefault(); game.touched(); if (carry) letGo();
        Object.assign(mouse, point(e)); press = { x: mouse.x, y: mouse.y, sx: mouse.sx, sy: mouse.sy, size: s.size };
      });
      button(s.button, function () {            // a plain click: changes the cup on the page, or the first one sticks to the mouse
        press = null;
        if (!game.canBuild() || carry) return;
        game.touched();
        if (builder.cup()) resizeCup(s.size); else pickCup(s.size, true);
      });
    });
    button(el.starter, function () { cancel(); game.touched(); game.starter(); kind = KINDS[0]; refresh(); });
    button(el.mute, game.mute);
    button(el.undo, function () { game.touched(); act.undo(); });
    button(el.redo, function () { game.touched(); act.redo(); });
    ['move', 'turn', 'flip', 'length', 'remove'].forEach(function (k) { button(el[k], act[k]); });
    TYPES.forEach(function (t) {
      el.tray[t].button.addEventListener('pointerdown', function (e) {
        sound.wake();
        if (e.button !== 0 || !e.isPrimary || !game.canBuild()) return;
        e.preventDefault();                       // no text or image dragging
        game.touched(); if (carry) letGo();
        Object.assign(mouse, point(e)); press = { x: mouse.x, y: mouse.y, sx: mouse.sx, sy: mouse.sy, type: t };
      });
      button(el.tray[t].button, function () {     // a plain click: the piece sticks to the mouse
        press = null;
        if (!game.canBuild() || carry || builder.left(t) <= 0) return;
        game.touched(); pickUp(MR.freshPiece(t, 0, 0), null, null, true);
      });
      button(el.add[t].button, function () {
        var made = el.add[t].fit && builder.add(el.add[t].fit);
        if (made) { sound.place(); select(made.id); }
      });
    });
    function cancel() { press = slide = null; if (pull) { pull = null; builder.end(); } if (carry) letGo(); closeAll(); }

    // ---- Keyboard ----
    root.addEventListener('keydown', function (e) {
      sound.wake();
      if (e.code === 'Space' && (game.running() || e.target === document.body)) {
        e.preventDefault();                       // Space never scrolls the page or presses STOP
        if (!e.repeat && game.running()) game.flip();
        return;
      }
      var k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (game.running() && (k === 'arrowup' || k === 'arrowdown')) { e.preventDefault(); game.turn(k === 'arrowup' ? 1 : -1); return; }
      if (k === 'm' && !ctrl) { game.mute(); return; }
      if (!ctrl && (k === '+' || k === '=')) { zoomBy(1.5); return; }
      if (!ctrl && k === '-') { zoomBy(1 / 1.5); return; }
      if (!ctrl && k === '0') { if (game.canLook()) camera.whole(); return; }
      if (!game.canBuild()) return;
      if (ctrl && (k === 'z' || k === 'y')) {
        e.preventDefault(); game.touched();
        if (k === 'y' || e.shiftKey) act.redo(); else act.undo();
      } else if (ctrl || e.altKey) return;
      else if (k === 'escape') { if (carry) letGo(); else closeAll(); }
      else if (k === 'r') act.turn();
      else if (k === 'f') act.flip();
      else if ((k === 'delete' || k === 'backspace') && current()) { e.preventDefault(); act.remove(); }
    });
    root.addEventListener('keyup', function (e) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') game.turn(0);
      if (e.code === 'Space' && game.running()) e.preventDefault(); });

    this.refresh = refresh;
    this.cancel = cancel;
    this.viewMoved = function () { // the page slid under a mouse that may be standing still
      Object.assign(mouse, camera.toPage(mouse.sx, mouse.sy)); if (carry) follow(); refresh();
    };
    this.view = function () { // what the drawing code needs to know
      var free = game.canBuild(), p = selected !== null ? builder.find(selected) : null, hover = null;
      if (spot) hover = { x: spot.x, y: spot.y, open: true };
      else if (free && mouse.inside && !carry && !pull && !slide && !pinch && !p && !pieceAt(mouse) && !handleAt(mouse)) hover = nearest(mouse);
      return { handles: handles(), ghost: carry, skip: carry ? carry.from : null, pulled: pull ? pull.handle.id : null, selected: free && !carry ? p : null, spot: hover };
    };
  };
})(window);
