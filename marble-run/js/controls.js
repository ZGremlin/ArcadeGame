// Mouse, keyboard and buttons. Turns what the player does into requests to the
// builder (changing the tower) and the game (dropping, stopping and so on).
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL;
  var TYPES = Object.keys(MR.pieceTypes);
  var KINDS = ['ramps', 'launch', 'move'];   // the tray's tabs, used when there are too many pieces for one row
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
  function startHandle(s) { // beside the start, on whichever side has room
    var side = s.x >= 2 ? -1 : 1;
    return { kind: 'start', id: 0, x: s.x * G + side * 44, y: s.y * G + (side > 0 ? 18 : 0) };
  }
  function rampHandles(p) {
    var s = MR.pieceTypes.ramp.bars(p)[0];
    return [{ kind: 'end', id: p.id, high: true, x: s.ax, y: s.ay }, { kind: 'end', id: p.id, high: false, x: s.bx, y: s.by }];
  }

  // game: { builder, sound, canBuild, touched, say, drop, test, stop, flip, starter, mute, running }
  MR.Controls = function (game, el) {
    var builder = game.builder, sound = game.sound;
    var mouse = { x: -99, y: -99, inside: false };
    var selected = null;   // id of the clicked piece
    var carry = null;      // { piece, from (id or null), grab, click (stuck to the mouse until clicked), ok }
    var press = null;      // a mouse press that may turn into a click or a drag
    var pull = null;       // a yellow dot being dragged: { handle, was }
    var spot = null;       // grid point the add menu is open for
    var kind = KINDS[0];   // the tray tab that is showing

    // ---- Helpers ----
    function point(e) {
      var r = el.canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * C.WIDTH / r.width, y: (e.clientY - r.top) * C.HEIGHT / r.height };
    }
    function onPage(q) { return q.x >= 0 && q.x <= C.WIDTH && q.y >= 0 && q.y <= C.HEIGHT; }
    function nearest(q) { return { x: Math.round(q.x / G), y: Math.round(q.y / G) }; }
    function handles() {
      var list = [];
      if (!game.canBuild() || carry) return list;
      builder.tower.pieces.forEach(function (p) {
        if (MR.canAim(p)) list.push(aimHandle(p));
        if (p.type === 'ramp' && p.id === selected) list = list.concat(rampHandles(p));
      });
      if (builder.level.moveStart) list.push(startHandle(builder.start()));
      list.forEach(function (h) { h.active = !!pull && pull.handle.id === h.id && pull.handle.kind === h.kind; });
      return list;
    }
    function handleAt(q) {
      return handles().filter(function (h) {
        if (Math.hypot(h.x - q.x, h.y - q.y) < 17) return true;
        var s = h.kind === 'start' && builder.start();    // the start itself can be dragged too
        return s && Math.abs(q.x - s.x * G) < 27 && q.y > s.y * G - 30 && q.y < s.y * G + 18;
      }).pop() || null;
    }
    function pieceAt(q) {
      var best = null, near = 13;
      builder.tower.pieces.forEach(function (p) {
        MR.pieceTypes[p.type].bars(p, 0).forEach(function (s) {
          var d = MR.pointToBar(q.x, q.y, s) - s.r;
          if (d < near) { near = d; best = p; }
        });
      });
      return best;
    }

    // ---- Menus ----
    function put(menu, x, y) { // centred on x, and kept on the page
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
        var sizes = MR.pieceTypes[p.type].sizes;
        el.length.textContent = sizes ? (p.size === sizes[sizes.length - 1] ? 'Smaller' : 'Bigger') : p.w === 6 ? 'Shorter' : 'Longer';
        var b = MR.pieceBox(p), below = b.y1 + 20;
        el.pieceMenu.hidden = false;
        put(el.pieceMenu, (b.x0 + b.x1) / 2, below + el.pieceMenu.offsetHeight < C.HEIGHT - 6 ? below : b.y0 - 20 - el.pieceMenu.offsetHeight);
      }
      if (!spot || !free) { spot = null; el.addMenu.hidden = true; }
      var many = TYPES.filter(function (t) { return builder.level.supply[t]; }).length > ONE_ROW;
      el.kinds.hidden = !many; el.addMenu.className = 'menu pieces' + (many ? ' many' : '');
      KINDS.forEach(function (k) { el.kind[k].setAttribute('aria-pressed', String(k === kind)); });
      TYPES.forEach(function (t) {
        el.add[t].button.hidden = !builder.level.supply[t];
        el.tray[t].button.hidden = !builder.level.supply[t] || (many && MR.pieceTypes[t].group !== kind);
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
      var h = el.addMenu.offsetHeight, y = spot.y * G;
      put(el.addMenu, spot.x * G, y + 18 + h < C.HEIGHT ? y + 18 : y - 18 - h);
    }

    // ---- Carrying a piece ----
    function middle(p) {
      if (p.type === 'curve') return { x: (p.flip ? -1 : 1) * p.size * G / 3, y: p.size * G * 2 / 3 };
      if (p.type === 'loop') return { x: 0, y: -p.size * G };
      if (p.type === 'jump') return { x: (p.flip ? -1 : 1) * 100, y: 70 };
      return p.type === 'ramp' ? { x: (p.flip ? -1 : 1) * p.w * G / 2, y: p.h * G / 2 } : { x: 0, y: 0 };
    }
    function follow() {
      var p = carry.piece;
      p.x = Math.max(0, Math.min(C.COLS, Math.round((mouse.x - carry.grab.x) / G)));
      p.y = Math.max(0, Math.min(C.ROWS, Math.round((mouse.y - carry.grab.y) / G)));
      carry.ok = builder.fits(p);
    }
    function pickUp(piece, from, grab, click) {
      carry = { piece: Object.assign({}, piece), from: from, grab: grab || middle(piece), click: click, ok: false };
      selected = null; spot = null; press = null;
      follow(); refresh(); sound.lift();
      game.say('R turns it, F flips it, Esc puts it back');
    }
    function letGo() { carry = null; game.say(''); refresh(); }
    function putDown() {
      var c = carry, p = c.piece, placed;
      if (!onPage(mouse)) {                       // dropped back on the tray
        letGo();
        if (c.from !== null) { builder.remove(c.from); sound.lift(); }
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
      if (e.button !== 0) return;
      Object.assign(mouse, point(e));
      if (!game.canBuild()) return;
      e.preventDefault(); game.touched();
      if (carry) { putDown(); return; }
      var h = handleAt(mouse), p;
      if (h) {
        pull = { handle: h, was: Object.assign({}, builder.find(h.id)) };
        if (h.kind === 'start') { selected = null; pull.dx = mouse.x - builder.start().x * G; pull.dy = mouse.y - builder.start().y * G; }
        spot = null; builder.begin(); refresh(); return;
      }
      p = pieceAt(mouse);
      press = { x: mouse.x, y: mouse.y, piece: p, wasOpen: spot !== null || selected !== null };
    });
    root.addEventListener('pointermove', function (e) {
      Object.assign(mouse, point(e)); mouse.inside = e.target === el.canvas;
      if (pull) {
        if (pull.handle.kind === 'start') builder.moveStart(Math.round((mouse.x - pull.dx) / G), Math.round((mouse.y - pull.dy) / G));
        else if (pull.handle.kind === 'aim') builder.change(pull.handle.id, aimFrom(builder.find(pull.handle.id), mouse.x, mouse.y));
        else MR.edits.rampEnd(pull.was, pull.handle.high, mouse.x, mouse.y).slice(0, 5).some(function (o) { return builder.change(pull.handle.id, o.to); });
      } else if (carry) follow();
      else if (press && Math.hypot(mouse.x - press.x, mouse.y - press.y) > 6) {
        if (press.type) pickUp(MR.freshPiece(press.type, 0, 0), null, null, false);
        else if (press.piece) pickUp(press.piece, press.piece.id, { x: press.x - press.piece.x * G, y: press.y - press.piece.y * G }, false);
        else press = null;
      }
      el.canvas.style.cursor = !game.canBuild() ? 'default' : pull || carry ? 'grabbing' : handleAt(mouse) || pieceAt(mouse) ? 'grab' : 'pointer';
    });
    root.addEventListener('pointerup', function (e) {
      Object.assign(mouse, point(e));
      if (pull) { pull = null; builder.end(); refresh(); return; }
      if (carry && !carry.click) { putDown(); return; }
      if (!press || press.type) return;           // a click on the tray is handled by the button itself
      var was = press; press = null;
      if (was.piece) select(was.piece.id);
      else if (was.wasOpen) closeAll();
      else openAdd(mouse);
    });
    root.addEventListener('pointercancel', function () {
      press = null; if (pull) { pull = null; builder.end(); } if (carry) letGo(); refresh();
    });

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
    button(el.starter, function () { cancel(); game.touched(); game.starter(); });
    button(el.mute, game.mute);
    button(el.undo, function () { game.touched(); act.undo(); });
    button(el.redo, function () { game.touched(); act.redo(); });
    ['move', 'turn', 'flip', 'length', 'remove'].forEach(function (k) { button(el[k], act[k]); });
    TYPES.forEach(function (t) {
      el.tray[t].button.addEventListener('pointerdown', function (e) {
        sound.wake();
        if (e.button !== 0 || !game.canBuild()) return;
        e.preventDefault();                       // no text or image dragging
        game.touched(); if (carry) letGo();
        Object.assign(mouse, point(e)); press = { x: mouse.x, y: mouse.y, type: t };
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
    function cancel() { press = null; if (pull) { pull = null; builder.end(); } if (carry) letGo(); closeAll(); }

    // ---- Keyboard ----
    root.addEventListener('keydown', function (e) {
      sound.wake();
      if (e.code === 'Space' && (game.running() || e.target === document.body)) {
        e.preventDefault();                       // Space never scrolls the page or presses STOP
        if (!e.repeat && game.running()) game.flip();
        return;
      }
      var k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (k === 'm' && !ctrl) { game.mute(); return; }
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
    root.addEventListener('keyup', function (e) { if (e.code === 'Space' && game.running()) e.preventDefault(); });

    this.refresh = refresh;
    this.cancel = cancel;
    this.view = function () { // what the drawing code needs to know
      var free = game.canBuild(), p = selected !== null ? builder.find(selected) : null, hover = null;
      if (spot) hover = { x: spot.x, y: spot.y, open: true };
      else if (free && mouse.inside && !carry && !pull && !p && !pieceAt(mouse) && !handleAt(mouse)) hover = nearest(mouse);
      return { handles: handles(), ghost: carry, skip: carry ? carry.from : null, pulled: pull ? pull.handle.id : null, selected: free && !carry ? p : null, spot: hover };
    };
  };
})(window);
