// The places you can play: free build, and the levels.
// Each has a start, a cup and a supply of pieces. Levels also have star targets,
// and an opening: one piece already placed, so there is something to DROP on right away.
(function (root) {
  'use strict';
  var MR = root.MR;

  MR.levels = [
    { id: 'free', name: 'Free build', start: { x: 2, y: 1 }, cup: { x: 29, y: 14 },
      supply: { ramp: 6, pinwheel: 2, spring: 2, cannon: 1, flipper: 1 } },
    { id: 'steps', name: 'Down the steps', start: { x: 3, y: 1 }, cup: { x: 22, y: 14 },
      supply: { ramp: 3, pinwheel: 1 }, targets: [1200, 2200],
      opening: [{ id: 1, type: 'ramp', x: 2, y: 3, w: 6, h: 2, flip: false }] },
    { id: 'longshot', name: 'Long shot', start: { x: 22, y: 3 }, cup: { x: 5, y: 10 },
      supply: { ramp: 2, pinwheel: 1, cannon: 1, flipper: 1 }, targets: [1650, 2650],
      opening: [{ id: 1, type: 'cannon', x: 22, y: 14, angle: 120, power: 10 }] },
    { id: 'bounce-up', name: 'Bounce up', start: { x: 3, y: 8 }, cup: { x: 12, y: 7 },
      supply: { ramp: 2, pinwheel: 1, spring: 2 }, targets: [1550, 2100],
      opening: [{ id: 1, type: 'spring', x: 3, y: 11, tilt: 30 }] }
  ];
  MR.level = function (id) {
    return MR.levels.filter(function (l) { return l.id === id; })[0] || MR.levels[0];
  };

  // Stars need the cup. The second and third also need the score.
  MR.starsFor = function (level, ending, score) {
    if (!level.targets || ending !== 'cup') return 0;
    return score >= level.targets[1] ? 3 : score >= level.targets[0] ? 2 : 1;
  };

  MR.freshTower = function (level) {
    return level.opening ? { pieces: JSON.parse(JSON.stringify(level.opening)) } : MR.starterTower();
  };

  // One plain tip on how to do better. score is a finished MR.Score.
  MR.tipFor = function (level, stars, score) {
    var total = 0, type;
    if (!level.targets) return '';
    if (stars === 3) return 'All three stars!';
    if (stars === 0) return 'Reach the cup for your first star';
    if (score.multiplier === 1 && level.supply.pinwheel) return 'Hit a pinwheel to double your score';
    for (type in level.supply) total += level.supply[type];
    if (score.touched.length < total) return 'Every new piece you hit adds 250';
    return level.targets[stars - 1].toLocaleString('en-US') + ' earns ' + (stars + 1) + ' stars';
  };
})(typeof window !== 'undefined' ? window : globalThis);
