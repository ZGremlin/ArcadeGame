// The places you can play: the sandbox, and thirty levels that steadily get harder:
// further to go, more pieces needed and a smaller cup.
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

    // 1 to 5: an ordinary page, a wide cup, one or two pieces to find
    { id: 'm-steps', name: 'Down the steps', start: { x: 3, y: 1 }, cup: { x: 22, y: 14, shape: 'funnel', size: 3 },
      supply: { ramp: 3, pinwheel: 1 }, targets: [1000, 1650],
      opening: [ramp(1, 2, 3, 6, 2)] },
    { id: 'm-longshot', name: 'Long shot', start: { x: 27, y: 5 }, cup: { x: 5, y: 9, shape: 'funnel', size: 3 },
      supply: { cannon: 1, ramp: 2, straight: 1, pinwheel: 1 }, targets: [1050, 1700],
      opening: [cannon(1, 27, 13, 100, 8)] },
    { id: 'm-sling', name: 'Slingshot hill', start: { x: 5, y: 5 }, cup: { x: 25, y: 6, shape: 'goblet', size: 3 },
      supply: { sling: 1, ramp: 2, spring: 1, pinwheel: 1 }, targets: [1050, 1750],
      opening: [piece(1, 'sling', 5, 12, { angle: 60, power: 8 })] },
    { id: 'm-bounce', name: 'Bounce up', start: { x: 3, y: 8 }, cup: { x: 15, y: 6, shape: 'goblet', size: 3 },
      supply: { spring: 2, ramp: 1, straight: 1, pinwheel: 1 }, targets: [1050, 1750],
      opening: [spring(1, 3, 12, 30)] },
    { id: 'm-gap', name: 'Mind the gap', start: { x: 3, y: 3 }, cup: { x: 21, y: 10, shape: 'mug', size: 3 },
      supply: { ramp: 2, straight: 2, pinwheel: 1 }, targets: [950, 1550],
      opening: [ramp(1, 2, 5, 6, 1)] },

    // 6 to 10: narrower cups, and new pieces to meet
    { id: 'm-breeze', name: 'Fresh breeze', start: { x: 8, y: 3 }, cup: { x: 28, y: 13, shape: 'funnel', size: 2 },
      supply: { fan: 3, ramp: 1, straight: 1, pinwheel: 1 }, targets: [950, 1600],
      opening: [piece(1, 'fan', 6, 8, { angle: 0 })] },
    { id: 'm-tip', name: 'Tip it out', start: { x: 4, y: 2 }, cup: { x: 28, y: 13, shape: 'funnel', size: 2 },
      supply: { bucket: 2, ramp: 1, straight: 2, pinwheel: 1 }, targets: [1300, 2100],
      opening: [piece(1, 'bucket', 4, 6, { flip: false })] },
    { id: 'm-bend', name: 'Round the bend', start: { x: 28, y: 6 }, cup: { x: 4, y: 13, shape: 'goblet', size: 2 },
      supply: { curve: 2, ramp: 1, straight: 2, pinwheel: 1 }, targets: [1250, 2050],
      opening: [piece(1, 'curve', 29, 6, { size: 5, flip: true })] },
    { id: 'm-flick', name: 'Flick it up', start: { x: 3, y: 3 }, cup: { x: 28, y: 5, shape: 'goblet', size: 2 },
      supply: { flipper: 1, ramp: 2, straight: 2, pinwheel: 1 }, targets: [1300, 2100],
      opening: [ramp(1, 2, 7, 6, 1), piece(2, 'flipper', 8, 8, { flip: false })] },
    { id: 'm-slope', name: 'Ski slope', start: { x: 3, y: 2 }, cup: { x: 29, y: 8, shape: 'mug', size: 2 },
      supply: { jump: 2, curve: 1, ramp: 1, pinwheel: 1 }, targets: [1550, 2550],
      opening: [piece(1, 'jump', 2, 7, { flip: false })] },

    // 11 to 15: a page one and a half times as big
    { id: 'm-punch', name: 'One-two punch', size: 1.5, start: { x: 4, y: 5 }, cup: { x: 44, y: 12, shape: 'mug', size: 2 },
      supply: { glove: 2, ramp: 2, straight: 2, pinwheel: 1 }, targets: [1350, 2250],
      opening: [piece(1, 'glove', 4, 11, { tilt: 0, flip: false })] },
    { id: 'm-balance', name: 'On the balance', size: 1.5, start: { x: 6, y: 5 }, cup: { x: 41, y: 19, shape: 'mug', size: 2 },
      supply: { seesaw: 2, ramp: 2, straight: 3, pinwheel: 1 }, targets: [1600, 2650],
      opening: [piece(1, 'seesaw', 5, 10, { flip: true })] },
    { id: 'm-post', name: 'Special delivery', size: 1.5, start: { x: 42, y: 9 }, cup: { x: 5, y: 14, shape: 'bottle', size: 3 },
      supply: { curve: 1, ramp: 2, straight: 3, spring: 1, bucket: 1, pinwheel: 1 }, targets: [1300, 2150],
      opening: [piece(1, 'curve', 43, 9, { size: 5, flip: true })] },
    { id: 'm-loop', name: 'Loop the loop', size: 1.5, start: { x: 4, y: 4 }, cup: { x: 43, y: 18, shape: 'bottle', size: 3 },
      supply: { loop: 2, curve: 2, ramp: 1, straight: 3, pinwheel: 1 }, targets: [1750, 2850],
      opening: [piece(1, 'curve', 3, 8, { size: 4, flip: false }), piece(2, 'loop', 9, 12, { size: 2 })] },
    { id: 'm-wheel', name: 'Up and over', size: 1.5, start: { x: 43, y: 8 }, cup: { x: 5, y: 17, shape: 'funnel', size: 1 },
      supply: { ferris: 2, ramp: 2, straight: 3, pinwheel: 2 }, targets: [2900, 4700],
      opening: [piece(1, 'ferris', 41, 10, { flip: true })] },

    // 16 to 20: small cups
    { id: 'm-hop', name: 'Hop and skip', size: 1.5, start: { x: 43, y: 8 }, cup: { x: 4, y: 14, shape: 'funnel', size: 1 },
      supply: { jump: 1, ramp: 3, straight: 4, pinwheel: 2 }, targets: [2800, 4600],
      opening: [piece(1, 'jump', 44, 11, { flip: true })] },
    { id: 'm-stairs', name: 'Upstairs', size: 1.5, start: { x: 4, y: 20 }, cup: { x: 44, y: 7, shape: 'goblet', size: 1 },
      supply: { spring: 5, ramp: 2, straight: 2, pinwheel: 1 }, targets: [1650, 2700],
      opening: [spring(1, 4, 22, 30)] },
    { id: 'm-gale', name: 'Head wind', size: 1.5, start: { x: 43, y: 9 }, cup: { x: 4, y: 13, shape: 'goblet', size: 1 },
      supply: { fan: 1, ramp: 2, straight: 5, bucket: 1, pinwheel: 2 }, targets: [3200, 5300],
      opening: [piece(1, 'fan', 46, 12, { angle: 180 })] },
    { id: 'm-fair', name: 'Fun fair', size: 1.5, start: { x: 4, y: 6 }, cup: { x: 44, y: 14, shape: 'goblet', size: 1 },
      supply: { curve: 1, loop: 1, seesaw: 1, straight: 5, ramp: 2, pinwheel: 2 }, targets: [2900, 4800],
      opening: [piece(1, 'curve', 3, 6, { size: 5, flip: false }), piece(2, 'loop', 11, 11, { size: 3 })] },
    { id: 'm-road', name: 'The long road', size: 1.5, start: { x: 4, y: 5 }, cup: { x: 44, y: 12, shape: 'mug', size: 1 },
      supply: { ramp: 2, straight: 5, pinwheel: 2 }, targets: [3300, 5400],
      opening: [ramp(1, 3, 7, 6, 3)] },

    // 21 to 25: a page twice as big
    { id: 'm-climb', name: 'Sky high', size: 2, start: { x: 59, y: 30 }, cup: { x: 8, y: 9, shape: 'mug', size: 1 },
      supply: { spring: 7, ramp: 2, straight: 2, pinwheel: 2 }, targets: [3900, 6400],
      opening: [spring(1, 59, 32, -30), spring(2, 48, 32, -30)] },
    { id: 'm-relay', name: 'Relay race', size: 2, start: { x: 5, y: 9 }, cup: { x: 59, y: 21, shape: 'mug', size: 1 },
      supply: { bucket: 1, ramp: 4, straight: 5, curve: 1, pinwheel: 2 }, targets: [3400, 5500],
      opening: [piece(1, 'curve', 4, 13, { size: 5, flip: false })] },
    { id: 'm-cross', name: 'Cross country', size: 2, start: { x: 5, y: 7 }, cup: { x: 59, y: 20, shape: 'bottle', size: 2 },
      supply: { ramp: 3, straight: 6, curve: 1, pinwheel: 2 }, targets: [3400, 5600],
      opening: [ramp(1, 4, 9, 6, 3), piece(2, 'straight', 10, 12, { w: 8 })] },
    { id: 'm-bridge', name: 'Bridge builder', size: 2, start: { x: 58, y: 11 }, cup: { x: 5, y: 22, shape: 'bottle', size: 2 },
      supply: { ramp: 2, straight: 7, seesaw: 1, pinwheel: 2 }, targets: [3400, 5500],
      opening: [ramp(1, 59, 13, 6, 2, true), piece(2, 'straight', 45, 15, { w: 8 })] },
    { id: 'm-tower', name: 'Spring tower', size: 2, start: { x: 60, y: 32 }, cup: { x: 4, y: 3, shape: 'bottle', size: 2 },
      supply: { spring: 10, ramp: 2, straight: 3, pinwheel: 2 }, targets: [4400, 7200],
      opening: [spring(1, 60, 34, -15), spring(2, 54, 31, -30)] },

    // 26 to 30: the smallest cup, a long way off
    { id: 'm-roller', name: 'Roller coaster', size: 2, start: { x: 5, y: 6 }, cup: { x: 60, y: 16, shape: 'bottle', size: 1 },
      supply: { curve: 2, loop: 2, straight: 4, ramp: 6, pinwheel: 2 }, targets: [4800, 7900],
      opening: [piece(1, 'curve', 4, 10, { size: 4, flip: false }), piece(2, 'loop', 10, 14, { size: 2 })] },
    { id: 'm-works', name: 'The works', size: 2, start: { x: 5, y: 7 }, cup: { x: 60, y: 15, shape: 'bottle', size: 1 },
      supply: { ramp: 7, straight: 3, bucket: 1, seesaw: 1, ferris: 1, pinwheel: 2 }, targets: [3800, 6200],
      opening: [piece(1, 'ferris', 7, 10, { flip: false }), ramp(2, 10, 9, 6, 2)] },
    { id: 'm-express', name: 'Night express', size: 2, start: { x: 58, y: 10 }, cup: { x: 4, y: 18, shape: 'bottle', size: 1 },
      supply: { ramp: 7, straight: 4, curve: 1, pinwheel: 2 }, targets: [4200, 6900],
      opening: [ramp(1, 59, 12, 6, 2, true), piece(2, 'straight', 45, 14, { w: 8 })] },
    { id: 'm-needle', name: 'Needle eye', size: 2, start: { x: 59, y: 9 }, cup: { x: 4, y: 17, shape: 'bottle', size: 1 },
      supply: { ramp: 7, straight: 4, seesaw: 1, pinwheel: 2 }, targets: [4200, 6900],
      opening: [ramp(1, 60, 11, 6, 4, true), piece(2, 'straight', 46, 15, { w: 8 })] },
    { id: 'm-tour', name: 'Grand tour', size: 2, start: { x: 5, y: 7 }, cup: { x: 60, y: 15, shape: 'bottle', size: 1 },
      supply: { ramp: 10, straight: 2, loop: 1, bucket: 1, seesaw: 1, pinwheel: 2 }, targets: [4300, 7000],
      opening: [ramp(1, 4, 8, 6, 3), piece(2, 'straight', 10, 11, { w: 8 })] }
  ];
  MR.level = function (id) {
    return MR.levels.filter(function (l) { return l.id === id; })[0] || MR.levels[0];
  };

  // How many of a piece a level has: its own, and extras from the shop (level.extra, see shop.js).
  MR.supply = function (level, type) { return (level.supply[type] || 0) + ((level.extra && level.extra[type]) || 0); };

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
