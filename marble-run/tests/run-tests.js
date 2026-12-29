// Automatic checks. You never need this to play.
// To run it: node tests/run-tests.js
'use strict';
const path = require('path'), fs = require('fs'), J = path.join(__dirname, '..', 'js');
['config', 'levels', 'pieces', 'physics', 'scoring', 'tower'].forEach(f => require(path.join(J, f + '.js')));
const MR = globalThis.MR, C = MR.config;
let failed = 0;
function check(name, ok, detail) { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) failed++; }

function play(tower, presses, screenHz, level) {
  const run = new MR.Run(tower, level), clock = new MR.Clock(); let f = 0;
  while (!run.world.ending) {
    let n = 1;
    if (screenHz) n = clock.steps(typeof screenHz === 'function' ? screenHz(f++) : 1 / screenHz);
    for (; n > 0 && !run.world.ending; n--) run.step((presses || []).includes(run.world.tick + 1));
  }
  const w = run.world;
  return { ending: w.ending, score: run.score.final, mult: run.score.multiplier, tick: w.tick, world: w, touched: run.score.touched.length,
    key: [w.ending, run.score.final, w.tick, w.marble.x, w.marble.y, w.distance].join('|') };
}

// 1. The starter tower
const first = play(MR.starterTower());
let same = 0;
for (let i = 0; i < 100; i++) { const r = play(MR.starterTower()); if (r.key === first.key && r.ending === 'cup') same++; }
check('starter tower reaches the cup with one identical score, 100 runs', same === 100, same + '/100, score ' + first.score + ', ' + (first.tick * C.DT).toFixed(1) + 's');
check('flipper never fired in the starter run', first.world.flippers.every(f => f.shots === C.LAUNCHES));

// 2. Screen speed
const speeds = [24, 30, 59.94, 60, 75, 144, 165, 240, 360, f => [0.004, 0.031, 0.017, 0.09, 0.4][f % 5]];
check('same result at every screen speed', speeds.every(h => play(MR.starterTower(), [], h).key === first.key));

// 3. Space presses
let ft = 0; { const r = new MR.Run(MR.starterTower()); while (!r.world.ending) { r.step(false); r.world.events.forEach(e => { if (!ft && e.kind === 'touch' && e.piece.type === 'flipper') ft = e.tick; }); } }
let bonus = 0, bonusCup = 0, repeat = true, top = 0;
let safe = 0, tried = 0;
for (let t = ft - 80; t < ft + 100; t += 3) {
  const a = play(MR.starterTower(), [t]), b = play(MR.starterTower(), [t], 75);
  if (a.key !== b.key) repeat = false;
  tried++; if (a.ending === 'cup') safe++;
  if (a.mult >= 3) { bonus++; if (a.ending === 'cup') bonusCup++; } top = Math.max(top, a.score);
}
check('no Space press near the flipper loses the marble', safe === tried, safe + '/' + tried);
check('same Space presses always give the same score', repeat);
check('a good flip can earn x3 and still reach the cup', bonusCup > 0, 'about ' + Math.round(bonusCup * 3 / 240 * 1000) + ' ms of good timing, best ' + top);

// 4. Fast marbles against every piece. Two independent checks each step:
//    the marble never sinks in, and its path never crosses the middle of a bar.
function side(ax, ay, bx, by, px, py) { return (bx - ax) * (py - ay) - (by - ay) * (px - ax); }
function crosses(x0, y0, x1, y1, s) {
  if (s.ax === s.bx && s.ay === s.by) return false;
  return side(x0, y0, x1, y1, s.ax, s.ay) * side(x0, y0, x1, y1, s.bx, s.by) < 0 && side(s.ax, s.ay, s.bx, s.by, x0, y0) * side(s.ax, s.ay, s.bx, s.by, x1, y1) < 0;
}
function depth(m, s) {
  const ex = s.bx - s.ax, ey = s.by - s.ay, l = ex * ex + ey * ey;
  const t = l ? Math.max(0, Math.min(1, ((m.x - s.ax) * ex + (m.y - s.ay) * ey) / l)) : 0;
  return C.MARBLE_R + s.r - Math.hypot(m.x - s.ax - ex * t, m.y - s.ay - ey * t);
}
const shapes = [];
[false, true].forEach(flip => {
  MR.rampShapes.forEach(s => shapes.push(['ramp', [{ type: 'ramp', x: 16, y: 9, w: s.w, h: s.h, flip }]]));
  shapes.push(['pinwheel', [{ type: 'pinwheel', x: 16, y: 9, flip }]]);
  shapes.push(['flipper', [{ type: 'flipper', x: 16, y: 9, flip }]]);
  // Tight spots, where the flipper or wheel could squash the marble against something
  shapes.push(['squeeze', [{ type: 'flipper', x: 16, y: 9, flip }, { type: 'ramp', x: flip ? 13 : 16, y: 8, w: 3, h: 0, flip: false }]]);
  shapes.push(['squeeze', [{ type: 'flipper', x: 16, y: 9, flip }, { type: 'ramp', x: flip ? 13 : 16, y: 10, w: 3, h: 1, flip: false }]]);
  shapes.push(['squeeze', [{ type: 'pinwheel', x: 16, y: 9, flip }, { type: 'ramp', x: 14, y: 10, w: 3, h: 1, flip: false }, { type: 'ramp', x: 14, y: 7, w: 3, h: 1, flip: false }]]);
});
MR.springAngles.forEach(tilt => shapes.push(['spring', [{ type: 'spring', x: 16, y: 9, tilt }]]));
[0, 30, 72, 90, 134, 180].forEach(angle => shapes.push(['cannon', [{ type: 'cannon', x: 16, y: 9, angle, power: C.CANNON_MAX_POWER }]]));
shapes.push(['cup', []]);

const tally = {};
shapes.forEach(([name, pieces]) => {
  pieces.forEach((p, i) => { p.id = i + 1; });
  const cx = pieces.length ? 16 * 40 : MR.levels[0].cup.x * 40, cy = pieces.length ? 9 * 40 : MR.levels[0].cup.y * 40 + 40;
  const t = tally[name] = tally[name] || { shots: 0, hits: 0, deep: 0, crossed: 0, worst: 0 };
  for (let a = 0; a < 360; a += 10) for (let off = -100; off <= 100; off += 20) for (const speed of [C.MAX_SPEED, 9000]) for (const spent of [false, true]) {
    if (spent && !['spring', 'cannon', 'flipper'].includes(name)) continue;
    const w = new MR.World({ pieces }), r = a * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r);
    if (spent) w.bodies.forEach(b => { b.shots = 0; });
    w.marble = { x: cx - dx * 200 - dy * off, y: cy - dy * 200 + dx * off, vx: dx * speed, vy: dy * speed, spin: 0 };
    if (w.bodies.some(b => b.bars.some(s => depth(w.marble, s) > 0))) continue;
    t.shots++; let hit = false;
    // Swing at a different moment for each shot so moving flippers meet fast marbles
    const swing = 1 + (a / 10 * 7 + off / 20 * 5 + 500) % 48;
    for (let i = 0; i < 480 && !w.ending; i++) {
      const x0 = w.marble.x, y0 = w.marble.y, held = w.held; w.events.length = 0;
      w.step(i === swing || i === swing + 90);
      if (w.events.length && w.events.some(e => e.kind !== 'swing' && e.kind !== 'end')) hit = true;
      if (held || w.held) continue;             // resting inside the cannon on purpose
      w.bodies.forEach(b => { if (b.ignore) return; b.bars.forEach(s => {
        const d = depth(w.marble, s); t.worst = Math.max(t.worst, d);
        if (d > 0.1) t.deep++;
        if (crosses(x0, y0, w.marble.x, w.marble.y, s)) t.crossed++;
      }); });
    }
    if (hit) t.hits++;
  }
});
Object.keys(tally).forEach(n => { const t = tally[n];
  check('fast marbles never pass through: ' + n, t.deep === 0 && t.crossed === 0 && t.hits > 0, t.hits + ' hits, deepest overlap ' + t.worst.toFixed(3) + ' px, crossings ' + t.crossed); });

// 5. Rules
{
  const kinds = { spring: { type: 'spring', id: 1, x: 2, y: 10, tilt: 0 }, cannon: { type: 'cannon', id: 1, x: 2, y: 5, angle: 90, power: 3 } };
  Object.keys(kinds).forEach(k => { const w = new MR.World({ pieces: [kinds[k]] }); let n = 0;
    while (!w.ending) { w.events.length = 0; w.step(false); n += w.events.filter(e => e.kind === 'launch').length; }
    check(k + ' launches exactly 2 times', n === 2, n + ', then: ' + w.ending); });
  const w = new MR.World({ pieces: [{ type: 'flipper', id: 1, x: 1, y: 5, flip: false }] }); let n = 0;
  while (!w.ending) { w.events.length = 0; w.step(w.tick % 20 === 0); n += w.events.filter(e => e.kind === 'launch').length; }
  check('flipper launches at most 2 times', n <= 2 && w.bodies[0].shots === 2 - n, n + ' launches');
  const flat = play({ pieces: [{ type: 'ramp', id: 1, x: 1, y: 3, w: 3, h: 0, flip: false }] });
  check('a still marble ends the run', flat.ending === 'stopped', flat.tick * C.DT + 's');
  check('missing the cup pays no multiplier', play({ pieces: [] }).ending === 'left' && play({ pieces: [{ type: 'pinwheel', id: 1, x: 2, y: 5, flip: false }] }).score < 1000);
  let off = 0; for (let a = -7; a <= 7; a += 0.01) off = Math.max(off, Math.abs(MR.sin(a) - Math.sin(a)), Math.abs(MR.cos(a) - Math.cos(a)));
  check('our own sine and cosine are accurate', off < 1e-8, off.toExponential(1));
  const src = ['config', 'levels', 'pieces', 'physics', 'scoring', 'tower'].map(f => fs.readFileSync(path.join(J, f + '.js'), 'utf8')).join('');
  check('no randomness or clock in movement or scoring', !/Math\.random|Date|performance/.test(src));
}
// 6. Building
{
  require(path.join(J, 'builder.js'));
  const copy = o => JSON.parse(JSON.stringify(o)), snap = b => JSON.stringify(b.tower);
  const s = new MR.Builder(MR.starterTower());
  check('the starter tower follows the building rules', s.tower.pieces.every(p => s.fits(p)));
  check('a piece can not go on top of another', !s.fits({ id: 99, type: 'spring', x: 21, y: 10, tilt: 0 }) && !s.fits({ id: 99, type: 'ramp', x: 1, y: 3, w: 3, h: 1, flip: false }));
  check('nothing can block the start or the cup', !s.fits({ id: 99, type: 'ramp', x: 1, y: 1, w: 3, h: 0, flip: false }) && !s.fits({ id: 99, type: 'pinwheel', x: 29, y: 14, flip: false }));
  check('ramps can join end to end', s.fits({ id: 99, type: 'ramp', x: 7, y: 11, w: 3, h: 0, flip: false }) || s.fits({ id: 99, type: 'ramp', x: 4, y: 12, w: 3, h: 1, flip: true }));
  const e = new MR.Builder({ pieces: [] }); let added = 0;
  for (let y = 4; y < 18; y++) for (let x = 0; x < 26; x += 2) Object.keys(MR.pieceTypes).forEach(t => { const f = e.fitNear(t, x, y); if (f && e.add(f)) added++; });
  check('the supply limits hold (6, 2, 2, 1, 1)', added === 12 && Object.keys(MR.pieceTypes).every(t => e.left(t) === 0), added + ' placed');

  // Random building sessions: every step can be undone and redone exactly, and every
  // tower that can be built is safe to run.
  let seed = 12345; const rnd = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); };
  let undoOk = true, legal = true, sameOrder = true, sameSpeed = true, deep = 0, crossed = 0, sag = 0, runs = 0, cups = 0; const ends = {};
  for (let g = 0; g < 250; g++) {
    const lv = MR.levels[g % MR.levels.length], b = new MR.Builder(g % 4 ? { pieces: [] } : MR.freshTower(lv), lv), states = [snap(b)], types = Object.keys(MR.pieceTypes);
    for (let k = 0; k < 40; k++) {
      const was = snap(b), any = b.tower.pieces[rnd(b.tower.pieces.length || 1)], what = rnd(8);
      if (what < 4 || !any) { const f = b.fitNear(types[rnd(5)], rnd(33), rnd(19)); if (f) b.add(f); }
      else if (what === 4) { const t = MR.edits.turns(any); if (t.length) b.change(any.id, t[rnd(t.length)]); }
      else if (what === 5) b.change(any.id, MR.edits.flip(any));
      else if (what === 6) b.change(any.id, { x: rnd(33), y: rnd(19) });
      else if (any.type === 'cannon') b.change(any.id, { angle: rnd(91) * 2, power: rnd(21) });
      else if (any.type === 'ramp') MR.edits.rampEnd(any, !!rnd(2), rnd(1280), rnd(720)).slice(0, 5).some(o => b.change(any.id, o.to));
      if (snap(b) !== was) states.push(snap(b));
    }
    if (!b.tower.pieces.every(p => b.fits(p)) || types.some(t => b.left(t) < 0)) legal = false;
    for (let i = states.length - 2; i >= 0; i--) { b.undo(); if (snap(b) !== states[i]) undoOk = false; }
    if (b.undo()) undoOk = false;
    for (let i = 1; i < states.length; i++) { b.redo(); if (snap(b) !== states[i]) undoOk = false; }
    if (b.redo()) undoOk = false;

    const press = [200 + rnd(900), 1200 + rnd(900), 2200 + rnd(1500)], w = new MR.World(b.tower, lv);
    if (g % 3) { w.marble.vx = rnd(3000) - 1500; w.marble.vy = rnd(1500); }   // most of them start fast
    while (!w.ending) {
      const x0 = w.marble.x, y0 = w.marble.y, held = w.held; w.events.length = 0; w.step(press.includes(w.tick + 1));
      if (held || w.held) continue;
      w.bodies.forEach(q => { if (q.ignore) { const a = MR.cannonAim(q.piece); sag = Math.max(sag, Math.abs((w.marble.x - q.piece.x * 40) * a.y - (w.marble.y - q.piece.y * 40) * a.x)); return; }
        q.bars.forEach(z => { if (depth(w.marble, z) > 0.1) deep++; if (crosses(x0, y0, w.marble.x, w.marble.y, z)) crossed++; }); });
    }
    runs++; ends[w.ending] = (ends[w.ending] || 0) + 1;
    const one = play(b.tower, press, 0, lv), mixed = copy(b.tower); mixed.pieces.reverse(); if (play(mixed, press, 0, lv).key !== one.key) sameOrder = false;
    if (play(b.tower, press, 47, lv).key !== one.key) sameSpeed = false;
  }
  check('undo and redo are exact in 250 random building sessions', undoOk);
  check('random building never breaks the rules', legal);
  check('marbles never pass through anything in 250 random towers', deep === 0 && crossed === 0 && sag < 5.5, JSON.stringify(ends) + ', barrel wander ' + sag.toFixed(2) + ' px');
  check('building in a different order gives the same score', sameOrder);
  check('random towers score the same at another screen speed', sameSpeed);

  // Damaged or old saves
  const store = {}; globalThis.localStorage = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = v; } };
  const bad = ['{', 'null', '{"pieces":[{"type":"ramp"}]}', '{"pieces":[{"id":1,"type":"toString","x":1,"y":1}]}', '{"pieces":[{"id":1,"type":"ramp","x":1,"y":1,"w":5,"h":9}]}'];
  check('a damaged save is ignored', bad.every(v => { store['marble-run.tower.v1'] = v; return MR.storage.loadTower(MR.levels[0]) === null; }));
  MR.storage.saveTower(MR.levels[0], e.tower); check('a tower saves and loads unchanged', JSON.stringify(MR.storage.loadTower(MR.levels[0])) === snap(e));
}
// 7. Levels: an answer worth three stars exists for each, and always scores the same
{
  const R = (x, y, w, h, flip) => ({ type: 'ramp', x, y, w, h, flip: !!flip }), W = (x, y, flip) => ({ type: 'pinwheel', x, y, flip: !!flip }), S = (x, y, tilt) => ({ type: 'spring', x, y, tilt }),
    N = (x, y, angle, power) => ({ type: 'cannon', x, y, angle, power }), F = (x, y, flip) => ({ type: 'flipper', x, y, flip: !!flip });
  const answers = {
    steps: { press: [], pieces: [W(4, 5), R(10, 4, 6, 0, true), R(12, 8, 6, 0), R(22, 9, 6, 0, true)] },
    longshot: { press: [155], pieces: [{ type: 'cannon', x: 22, y: 13, angle: 136, power: 14 }, W(2, 9, true), R(14, 10, 6, 3), { type: 'flipper', x: 22, y: 6, flip: true }, R(7, 4, 3, 2, true)] },
    'bounce-up': { press: [], pieces: [S(2, 9, 30), W(8, 4, true), S(8, 10, 15), R(7, 4, 3, 2, true), R(18, 2, 6, 4, true)] },
    'spin': { press: [], pieces: [W(4, 5), R(5, 3, 6, 0), W(14, 17)] },
    'switchback': { press: [], pieces: [W(25, 13, true), R(19, 10, 3, 0), R(24, 10, 3, 3), R(14, 7, 6, 1)] },
    'round-trip': { press: [], pieces: [R(8, 2, 3, 2, true), R(8, 12, 3, 0), W(5, 2), W(13, 7)] },
    'big-jump': { press: [], pieces: [S(3, 6, 30), W(18, 9), R(19, 6, 6, 1), R(32, 7, 6, 1, true)] },
    'flick': { press: [712], pieces: [W(4, 4), R(7, 4, 6, 3), R(17, 1, 6, 2, true), F(15, 6, true)] },
    'hop': { press: [621], pieces: [S(28, 11, -30), R(16, 7, 3, 2), F(16, 7, true), W(29, 8), W(10, 9)] },
    'sky': { press: [], pieces: [N(21, 10, 102, 4), S(17, 9, -15), W(10, 3), R(20, 7, 6, 4)] },
    'small': { press: [], pieces: [N(3, 7, 24, 13), R(30, 3, 3, 2, true), S(6, 7, 45)] },
    'tour': { press: [1384], pieces: [N(15, 14, 156, 0), S(31, 14, -30), S(28, 14, -45), F(9, 15), W(11, 12), W(23, 14)] }
  };
  MR.levels.slice(1).forEach(l => {
    const a = answers[l.id], b = new MR.Builder({ pieces: [] }, l), legal = a.pieces.every(p => b.add(p)), one = play(b.tower, a.press, 0, l);
    let same = 0; for (let i = 0; i < 100; i++) if (play(b.tower, a.press, i % 2 ? 60 : 0, l).key === one.key) same++;
    check('level "' + l.name + '" has a three-star answer, same score 100 times', legal && same === 100 && MR.starsFor(l, one.ending, one.score) === 3, one.score + ' points');
  });
  MR.levels.slice(1).forEach(l => {
    const b = new MR.Builder(MR.freshTower(l), l), r = play(b.tower, [], 0, l);
    check('level "' + l.name + '" opens with legal pieces the marble hits, but not solved', b.tower.pieces.length > 0 && b.tower.pieces.every(p => b.fits(p) && b.left(p.type) >= 0) && r.touched === b.tower.pieces.length && r.ending !== 'cup');
  });
  const names = MR.levels.map(l => l.id);
  check('twelve levels, all different, with rising targets', names.length === 13 && new Set(names).size === 13 && MR.levels.slice(1).every(l => l.targets[0] > 0 && l.targets[0] < l.targets[1]));
  check('no start is hidden by the score or the result strip', MR.levels.slice(1).every(l => l.start.x < 6 || (l.start.x <= 24 ? l.start.y >= 3 : l.start.y >= 5)));
  check('stars need the cup', MR.starsFor(MR.levels[1], 'left', 99999) === 0 && MR.starsFor(MR.levels[1], 'cup', 1) === 1);
  const s2 = MR.starterTower(); Object.assign(s2.pieces[5], { x: 21 }); Object.assign(s2.pieces[6], { x: 24, y: 13, angle: 76, power: 4 }); Object.assign(s2.pieces[7], { x: 22, y: 8, flip: true });
  MR.storage.saveTower(MR.levels[0], s2); const swapped = MR.storage.loadTower(MR.levels[0]) === null;
  s2.pieces[0].x = 0; MR.storage.saveTower(MR.levels[0], s2);
  check('an old untouched starter is updated, but your own tower is kept', swapped && MR.storage.loadTower(MR.levels[0]) !== null);
}
console.log(failed ? '\n' + failed + ' FAILED' : '\nAll passed');
process.exit(failed ? 1 : 0);
