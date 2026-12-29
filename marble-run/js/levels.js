// The places you can play: the sandbox, and twenty levels that slowly get harder.
// The first twelve use the first five pieces; the rest bring in the later ones.
// Each has a start, a cup and a supply of pieces. Levels also have star targets,
// and an opening: a piece or two already placed, so there is something to DROP on right away.
//
// size makes a level's page bigger, and a cup can have a shape and a size (see MR.cupForm).
//
// To add a level, add a line here with a new id. Keep starts clear of the score in the
// top right corner and of the result strip along the top (squares 6 to 24, rows 0 to 2).
(function (root) {
  'use strict';
  var MR = root.MR, C = MR.config, MANY = Infinity;

  function ramp(id, x, y, w, h, flip) { return { id: id, type: 'ramp', x: x, y: y, w: w, h: h, flip: !!flip }; }
  function spring(id, x, y, tilt) { return { id: id, type: 'spring', x: x, y: y, tilt: tilt }; }
  function piece(id, type, x, y, more) { var p = { id: id, type: type, x: x, y: y }, k; for (k in more) p[k] = more[k]; return p; }
  function cannon(id, x, y, angle, power) { return { id: id, type: 'cannon', x: x, y: y, angle: angle, power: power }; }

  MR.levels = [
    // The sandbox: an empty page. The player places the ball and the cup too, and has as many other pieces as they like.
    { id: 'free', name: 'Sandbox', open: true, size: 3,
      supply: { ball: 1, cup: 1, ramp: MANY, straight: MANY, curve: MANY, jump: MANY, loop: MANY, pinwheel: MANY, spring: MANY, cannon: MANY, flipper: MANY,
        sling: MANY, glove: MANY, seesaw: MANY, bucket: MANY, ferris: MANY, fan: MANY } },

    { id: 'steps', name: 'Down the steps', start: { x: 3, y: 1 }, cup: { x: 22, y: 14 },
      supply: { ramp: 3, pinwheel: 1 }, targets: [1200, 2200], opening: [ramp(1, 2, 3, 6, 2)] },
    { id: 'spin', name: 'Double spin', start: { x: 4, y: 1 }, cup: { x: 17, y: 14 },
      supply: { ramp: 2, pinwheel: 2 }, targets: [1600, 2500], opening: [{ id: 1, type: 'pinwheel', x: 4, y: 6, flip: false }] },
    { id: 'bounce-up', name: 'Bounce up', start: { x: 3, y: 8 }, cup: { x: 12, y: 7 },
      supply: { ramp: 2, pinwheel: 1, spring: 2 }, targets: [1550, 2100], opening: [spring(1, 3, 11, 30)] },
    { id: 'switchback', name: 'Switchback', start: { x: 16, y: 3 }, cup: { x: 20, y: 14 },
      supply: { ramp: 4, pinwheel: 1 }, targets: [1600, 2100], opening: [ramp(1, 17, 5, 6, 1, true)] },
    { id: 'longshot', name: 'Long shot', start: { x: 22, y: 3 }, cup: { x: 5, y: 10 },
      supply: { ramp: 2, pinwheel: 1, cannon: 1, flipper: 1 }, targets: [1650, 2650], opening: [cannon(1, 22, 14, 120, 10)] },
    { id: 'round-trip', name: 'Round trip', start: { x: 4, y: 1 }, cup: { x: 8, y: 14 },
      supply: { ramp: 4, pinwheel: 2, spring: 1 }, targets: [1600, 3200], opening: [ramp(1, 3, 3, 6, 1)] },
    { id: 'big-jump', name: 'The big jump', start: { x: 3, y: 3 }, cup: { x: 24, y: 9 },
      supply: { ramp: 3, pinwheel: 1, spring: 2 }, targets: [1700, 2200], opening: [spring(1, 3, 9, 30)] },
    { id: 'flick', name: 'Flick it up', start: { x: 3, y: 3 }, cup: { x: 15, y: 7 },
      supply: { ramp: 3, pinwheel: 1, flipper: 1 }, targets: [1600, 2100],
      opening: [ramp(1, 2, 7, 6, 1), { id: 2, type: 'flipper', x: 8, y: 8, flip: false }] },
    { id: 'hop', name: 'Hop and skip', start: { x: 28, y: 6 }, cup: { x: 10, y: 11 },
      supply: { ramp: 3, pinwheel: 2, spring: 2, flipper: 1 }, targets: [2200, 4200], opening: [spring(1, 28, 11, -30)] },
    { id: 'sky', name: 'Sky high', start: { x: 22, y: 10 }, cup: { x: 12, y: 5 },
      supply: { ramp: 2, pinwheel: 1, spring: 1, cannon: 1 }, targets: [1600, 2150], opening: [cannon(1, 22, 16, 100, 12)] },
    { id: 'small', name: 'Small change', start: { x: 4, y: 3 }, cup: { x: 26, y: 6 },
      supply: { ramp: 1, spring: 1, cannon: 1 }, targets: [590, 860], opening: [spring(1, 4, 9, 30)] },
    { id: 'tour', name: 'Grand tour', start: { x: 28, y: 5 }, cup: { x: 8, y: 14 },
      supply: { ramp: 5, pinwheel: 2, spring: 2, cannon: 1, flipper: 1 }, targets: [2700, 4900], opening: [ramp(1, 29, 7, 6, 2, true)] },

    { id: 'balance', name: 'On the balance', start: { x: 12, y: 3 }, cup: { x: 5, y: 13 },
      supply: { ramp: 2, seesaw: 2, pinwheel: 1 }, targets: [1600, 2100], opening: [piece(1, 'seesaw', 11, 8, { flip: false })] },
    { id: 'tip', name: 'Tip it out', start: { x: 4, y: 2 }, cup: { x: 14, y: 13 },
      supply: { ramp: 3, bucket: 2, pinwheel: 1 }, targets: [1600, 2100], opening: [piece(1, 'bucket', 4, 6, { flip: false })] },
    { id: 'slope', name: 'Ski slope', start: { x: 3, y: 2 }, cup: { x: 21, y: 13 },
      supply: { ramp: 2, curve: 1, jump: 2, pinwheel: 1 }, targets: [1650, 2150], opening: [piece(1, 'jump', 2, 7, { flip: false })] },
    { id: 'breeze', name: 'Fresh breeze', start: { x: 8, y: 3 }, cup: { x: 22, y: 13 },
      supply: { ramp: 2, fan: 3, pinwheel: 1 }, targets: [1600, 2600], opening: [piece(1, 'fan', 5, 9, { angle: 0 })] },
    { id: 'wheel', name: 'Up and over', start: { x: 5, y: 5 }, cup: { x: 20, y: 12 },
      supply: { ramp: 3, ferris: 2, pinwheel: 2 }, targets: [1600, 3200], opening: [piece(1, 'ferris', 7, 10, { flip: false })] },
    { id: 'punch', name: 'One-two punch', start: { x: 4, y: 3 }, cup: { x: 25, y: 8 },
      supply: { ramp: 2, glove: 2, spring: 1, pinwheel: 1 }, targets: [1700, 2200], opening: [piece(1, 'glove', 4, 9, { tilt: 0, flip: false })] },
    { id: 'sling', name: 'Slingshot hill', start: { x: 5, y: 5 }, cup: { x: 24, y: 6 },
      supply: { ramp: 2, sling: 2, pinwheel: 1 }, targets: [1750, 2300], opening: [piece(1, 'sling', 5, 13, { angle: 60, power: 8 })] },
    { id: 'fair', name: 'Fun fair', start: { x: 3, y: 1 }, cup: { x: 25, y: 13 },
      supply: { curve: 2, loop: 2, glove: 1, ferris: 1, fan: 2, pinwheel: 2 }, targets: [2200, 4900],
      opening: [piece(1, 'curve', 2, 5, { size: 4, flip: false }), piece(2, 'loop', 8, 9, { size: 2 })] }
  ];
  MR.level = function (id) {
    return MR.levels.filter(function (l) { return l.id === id; })[0] || MR.levels[0];
  };

  // How big a level's page is. size 2 is twice as wide and twice as tall as an ordinary page.
  MR.pageOf = function (level) {
    var k = (level && level.size) || 1;
    return { size: k, cols: C.COLS * k, rows: C.ROWS * k, w: C.WIDTH * k, h: C.HEIGHT * k, time: k > 1 ? C.BIG_TIME : C.MAX_TIME };
  };

  // The ball's start and the cup: fixed in a level, but two more pieces on the sandbox page (or null, not placed yet).
  function placed(tower, type) { return tower.pieces.filter(function (p) { return p.type === type; })[0] || null; }
  MR.startOf = function (tower, level) { return level.open ? placed(tower, 'ball') : level.start; };
  MR.cupOf = function (tower, level) { return level.open ? placed(tower, 'cup') : level.cup; };
  MR.fixtures = function (level) { // a level's own two, in the shape of pieces
    return level.open ? [] : [{ id: 0, type: 'ball', x: level.start.x, y: level.start.y }, Object.assign({ id: 0, type: 'cup' }, level.cup)];
  };

  // Stars need the cup. The second and third also need the score.
  MR.starsFor = function (level, ending, score) {
    if (!level.targets || ending !== 'cup') return 0;
    return score >= level.targets[1] ? 3 : score >= level.targets[0] ? 2 : 1;
  };

  MR.freshTower = function (level) {
    return { pieces: JSON.parse(JSON.stringify(level.opening || [])) };
  };

  // One plain tip on how to do better. score is a finished MR.Score.
  MR.tipFor = function (level, stars, score) {
    var total = 0, type;
    if (!level.targets) return '';
    if (stars === 3) return 'All three stars!';
    if (stars === 0) return 'Reach the cup for your first star';
    if (score.multiplier === 1 && level.supply.pinwheel) return 'Hit a pinwheel to double your score';
    if (score.multiplier === 2 && level.supply.pinwheel === 2) return 'Hit the other pinwheel too, for \u00d73';
    for (type in level.supply) total += level.supply[type];
    if (score.touched.length < total) return 'Every new piece you hit adds 250';
    return level.targets[stars - 1].toLocaleString('en-US') + ' earns ' + (stars + 1) + ' stars';
  };
})(typeof window !== 'undefined' ? window : globalThis);
