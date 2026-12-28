// The places you can play: free build, and the levels.
// Each has a start, a cup, a supply of pieces and (for levels) star targets.
(function (root) {
  'use strict';
  var MR = root.MR;

  MR.levels = [
    { id: 'free', name: 'Free build', start: { x: 2, y: 1 }, cup: { x: 29, y: 14 },
      supply: { ramp: 6, pinwheel: 2, spring: 2, cannon: 1, flipper: 1 } },
    { id: 'steps', name: 'Down the steps', start: { x: 3, y: 1 }, cup: { x: 22, y: 14 },
      supply: { ramp: 3, pinwheel: 1 }, targets: [1200, 2200] },
    { id: 'longshot', name: 'Long shot', start: { x: 22, y: 3 }, cup: { x: 5, y: 10 },
      supply: { ramp: 2, pinwheel: 1, cannon: 1, flipper: 1 }, targets: [1650, 2650] },
    { id: 'bounce', name: 'Bounce up', start: { x: 3, y: 8 }, cup: { x: 16, y: 5 },
      supply: { ramp: 2, pinwheel: 1, spring: 2 }, targets: [1650, 2200] }
  ];
  MR.level = function (id) {
    return MR.levels.filter(function (l) { return l.id === id; })[0] || MR.levels[0];
  };

  // Stars need the cup. The second and third also need the score.
  MR.starsFor = function (level, ending, score) {
    if (!level.targets || ending !== 'cup') return 0;
    return score >= level.targets[1] ? 3 : score >= level.targets[0] ? 2 : 1;
  };

  MR.freshTower = function (level) { return level.id === 'free' ? MR.starterTower() : { pieces: [] }; };
})(typeof window !== 'undefined' ? window : globalThis);
