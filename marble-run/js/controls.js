// Buttons, keyboard and mouse. Turns what the player does into simple requests.
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, G = C.CELL;

  // Cannon aiming: the yellow dot sits further out for more power.
  var NEAR = 84, STEP = 6;
  MR.aimHandle = function (p) {
    var a = MR.rad(p.angle), r = NEAR + p.power * STEP, X = p.x * G, Y = p.y * G;
    return { fromX: X + Math.cos(a) * 66, fromY: Y - Math.sin(a) * 66,
      x: X + Math.cos(a) * r, y: Y - Math.sin(a) * r, label: p.angle + '\u00b0  power ' + p.power };
  };
  MR.aimFromPoint = function (p, x, y) {
    var dx = x - p.x * G, dy = p.y * G - y, deg = Math.atan2(dy, dx) * 180 / Math.PI;
    if (deg < -90) deg += 360;
    var s = C.CANNON_ANGLE_STEP;
    return {
      angle: Math.max(0, Math.min(180, Math.round(deg / s) * s)),
      power: Math.max(0, Math.min(C.CANNON_MAX_POWER, Math.round((Math.hypot(dx, dy) - NEAR) / STEP)))
    };
  };

  // game: { drop, stop, reset, flip, canBuild, cannons, aim, aimDone }
  MR.connectControls = function (game, canvas, buttons) {
    var dragging = null;

    function press(button, action) {
      button.addEventListener('click', function () { button.blur(); action(); });
    }
    press(buttons.drop, game.drop); press(buttons.stop, game.stop); press(buttons.reset, game.reset);

    root.addEventListener('keydown', function (e) {
      if (e.code !== 'Space') return;
      e.preventDefault();               // Space never scrolls or presses a button
      if (!e.repeat) game.flip();
    });
    root.addEventListener('keyup', function (e) { if (e.code === 'Space') e.preventDefault(); });

    function point(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * C.WIDTH / r.width, y: (e.clientY - r.top) * C.HEIGHT / r.height };
    }
    function handleAt(q) {
      return game.cannons().filter(function (p) {
        var h = MR.aimHandle(p);
        return Math.hypot(h.x - q.x, h.y - q.y) < 24;
      })[0] || null;
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !game.canBuild()) return;
      dragging = handleAt(point(e));
      if (dragging) { canvas.setPointerCapture(e.pointerId); game.aim(dragging, null); }
    });
    canvas.addEventListener('pointermove', function (e) {
      var q = point(e);
      if (dragging) game.aim(dragging, MR.aimFromPoint(dragging, q.x, q.y));
      canvas.style.cursor = dragging ? 'grabbing' : game.canBuild() && handleAt(q) ? 'grab' : 'default';
    });
    function drop() { if (dragging) { dragging = null; game.aimDone(); } }
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', drop);
  };
})(window);
