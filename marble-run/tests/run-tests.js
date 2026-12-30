// Automatic checks. You never need this to play.
// To run it: node tests/run-tests.js
// Or one part at a time, side by side: node tests/run-tests.js pieces   (or: basics, joins, building, levels)
'use strict';
const path = require('path'), fs = require('fs'), J = path.join(__dirname, '..', 'js');
['config', 'levels', 'pieces', 'machines', 'physics', 'scoring', 'shop', 'tower', 'builder', 'menu'].forEach(f => require(path.join(J, f + '.js')));
const MR = globalThis.MR, C = MR.config;
let failed = 0;
const only = process.argv[2], part = name => !only || only === name;
// A page with a fixed start and cup and endless pieces, for trying pieces out
const endless = {}; Object.keys(MR.pieceTypes).forEach(t => { if (!MR.pieceTypes[t].fixture) endless[t] = Infinity; });
const page = { id: 'page', name: 'Test page', start: { x: 2, y: 1 }, cup: { x: 29, y: 14 }, supply: endless }, from = (x, y) => Object.assign({}, page, { start: { x, y } });
function check(name, ok, detail) { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) failed++; }

function patience(w) { return !!w.gun() && w.waited % 240 === 239; }   // a player who fires a waiting revolver after a second
function play(tower, presses, screenHz, level) {
  const run = new MR.Run(tower, level || page), clock = new MR.Clock(); let f = 0;
  while (!run.world.ending) {
    let n = 1;
    if (screenHz) n = clock.steps(typeof screenHz === 'function' ? screenHz(f++) : 1 / screenHz);
    for (; n > 0 && !run.world.ending; n--) run.step((presses || []).includes(run.world.tick + 1) || patience(run.world));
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
let ft = 0; { const r = new MR.Run(MR.starterTower(), page); while (!r.world.ending) { r.step(false); r.world.events.forEach(e => { if (!ft && e.kind === 'touch' && e.piece.type === 'flipper') ft = e.tick; }); } }
let repeat = true;
for (let t = ft - 80; t < ft + 100; t += 3) if (play(MR.starterTower(), [t]).key !== play(MR.starterTower(), [t], 75).key) repeat = false;
check('same Space presses always give the same score', repeat);
{ // A flip throws the marble the way the flipper points, whenever it is pressed and however the marble arrives
  const dists = [], heights = []; let presses = 0, sides = {};
  [false, true].forEach(flip => ['roll', 'drop'].forEach(how => {
    const d = flip ? -1 : 1, big = Object.assign({}, page, { size: 2, start: { x: how === 'roll' ? 30 - 5 * d : 30 + d, y: 12 }, cup: { x: 62, y: 2 } });
    const pieces = [{ id: 1, type: 'flipper', x: 30, y: 16, flip }].concat(how === 'roll' ? [{ id: 2, type: 'ramp', x: 30 - 6 * d, y: 14, w: 6, h: 2, flip }] : []);
    let t0 = 0; { const w = new MR.World({ pieces }, big); while (!t0) { w.step(false); w.events.forEach(e => { if (!t0 && e.kind === 'touch' && e.piece.type === 'flipper') t0 = w.tick; }); } }
    for (let k = -20; k <= 60; k += 4) {
      const w = new MR.World({ pieces }, big); let from = null, top = 1e9, land = null; presses++;
      while (!w.ending && land === null) {
        w.events.length = 0; w.step(w.tick + 1 === t0 + k); const m = w.marble;
        if (from === null && w.events.some(e => e.kind === 'launch')) from = m.x;
        if (from !== null) { top = Math.min(top, m.y); if (m.vy > 0 && m.y > 640) land = (m.x - from) / 40 * d; }
      }
      if (land !== null) { dists.push(land); heights.push(16 - top / 40); (sides[how] = sides[how] || {})[flip + '|' + k] = land.toFixed(2); }
    }
  }));
  const least = Math.min(...dists), most = Math.max(...dists);
  check('a flip always throws the marble well forward, and up', dists.length === presses && least > 12 && most < 18 && Math.min(...heights) > 2.5, least.toFixed(1) + ' to ' + most.toFixed(1) + ' squares forward, ' + Math.min(...heights).toFixed(1) + ' to ' + Math.max(...heights).toFixed(1) + ' up');
  check('a flipper facing left throws just like one facing right', Object.keys(sides).every(h => Object.keys(sides[h]).every(k => sides[h][k] === sides[h][k.replace(/^false/, 'true')] || k[0] === 't')));
}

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
[0, 50, 90, 146].forEach(angle => shapes.push(['sling', [{ type: 'sling', x: 16, y: 9, angle, power: C.CANNON_MAX_POWER }]]));
[0, 45, 90, 225].forEach(angle => shapes.push(['fan', [{ type: 'fan', x: 16, y: 9, angle }]]));
[false, true].forEach(flip => {
  ['jump', 'seesaw', 'bucket', 'ferris'].forEach(type => shapes.push([type, [{ type, x: 16, y: 9, flip }]]));
  [2, 5].forEach(size => shapes.push(['curve', [{ type: 'curve', x: 16, y: 9, size, flip }]]));
  [2, 3].forEach(size => shapes.push(['loop', [{ type: 'loop', x: 16, y: flip ? 9 : 11, size }]]));
  [0, 45].forEach(tilt => shapes.push(['glove', [{ type: 'glove', x: 16, y: 9, tilt, flip }]]));
  // A see-saw closing on the marble from above and below
  shapes.push(['squeeze', [{ type: 'seesaw', x: 16, y: 9, flip }, { type: 'ramp', x: 13, y: 11, w: 6, h: 0, flip: false }]]);
  shapes.push(['squeeze', [{ type: 'seesaw', x: 16, y: 9, flip }, { type: 'ramp', x: 13, y: 7, w: 6, h: 0, flip: false }]]);
});
MR.funnelShapes.forEach(s => shapes.push(['funnel', [Object.assign({ type: 'funnel', x: 16, y: 8 }, s)]]));
[false, true].forEach(flip => shapes.push(['revolver', [{ type: 'revolver', x: 16, y: 9, flip }]]));
MR.cupShapes.forEach(shape => [1, 2, 3].forEach(size => shapes.push(['cup: ' + shape, [], { shape, size }])));
[1, 4, 8].forEach(w => shapes.push(['straight', [{ type: 'straight', x: 16 - (w >> 1), y: 9, w }]]));

const tally = {};
if (part('pieces')) shapes.forEach(([name, pieces, cup]) => {
  const place = cup ? Object.assign({}, page, { cup: Object.assign({}, page.cup, cup) }) : page;
  pieces.forEach((p, i) => { p.id = i + 1; });
  const cx = pieces.length ? 16 * 40 : page.cup.x * 40, cy = pieces.length ? 9 * 40 : page.cup.y * 40 + 40;
  const t = tally[name] = tally[name] || { shots: 0, hits: 0, deep: 0, crossed: 0, worst: 0 };
  for (let a = 0; a < 360; a += 10) for (let off = -100; off <= 100; off += 20) for (const speed of [C.MAX_SPEED, 9000]) for (const spent of [false, true]) {
    if (spent && !['spring', 'cannon', 'flipper', 'sling', 'glove', 'revolver'].includes(name)) continue;
    const w = new MR.World({ pieces }, place), r = a * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r);
    if (spent) w.bodies.forEach(b => { b.shots = 0; if (b.piece && name === 'revolver') { b.swingMode = 'spent'; b.swing = MR.gunSwing((a % 120) - 45); b.bars = b.type.bars(b.piece, b.swing); } });   // an empty revolver stays where it last pointed
    w.marble = { x: cx - dx * 200 - dy * off, y: cy - dy * 200 + dx * off, vx: dx * speed, vy: dy * speed, spin: 0 };
    if (w.bodies.some(b => b.bars.some(s => depth(w.marble, s) > 0))) continue;
    t.shots++; let hit = false;
    // Swing at a different moment for each shot so moving flippers meet fast marbles
    const swing = 1 + (a / 10 * 7 + off / 20 * 5 + 500) % 48;
    for (let i = 0; i < 480 && !w.ending; i++) {
      const x0 = w.marble.x, y0 = w.marble.y, held = w.held; w.events.length = 0;
      w.step(i === swing || i === swing + 90 || patience(w));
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
if (part('joins')) {
  const kinds = { spring: { type: 'spring', id: 1, x: 2, y: 10, tilt: 0 }, cannon: { type: 'cannon', id: 1, x: 2, y: 5, angle: 90, power: 3 } };
  Object.keys(kinds).forEach(k => { const w = new MR.World({ pieces: [kinds[k]] }, page); let n = 0;
    while (!w.ending) { w.events.length = 0; w.step(false); n += w.events.filter(e => e.kind === 'launch').length; }
    check(k + ' launches exactly 2 times', n === 2, n + ', then: ' + w.ending); });
  // Funnel: whatever drops into its mouth comes out of the end of its spout, never sticking inside or on the rim
  { let stuck = 0, wrong = 0, shotsIn = 0; const big = Object.assign({}, page, { size: 2, start: { x: 20, y: 7 }, cup: { x: 62, y: 30 } });
    MR.funnelShapes.forEach(s => { const out = s.spout === 'straight' ? 0 : (s.spout === 'bend' ? 80 : 40) * (s.flip ? -1 : 1);
      for (let off = -76; off <= 76; off += 4) for (const [vx, vy] of [[0, 0], [0, 900], [80, 0], [-80, 0]]) {
        const w = new MR.World({ pieces: [Object.assign({ id: 1, type: 'funnel', x: 20, y: 10 }, s)] }, big); w.marble.x += off; w.marble.vx = vx; w.marble.vy = vy; let done = false, went = false;
        while (!w.ending) { w.step(false); const m = w.marble; if (m.y > 400 + 30 && m.y < 400 + 60 && Math.abs(m.x - 800) < 56) went = true;
          if (went && !done && m.y > 400 + 178) { done = true; shotsIn++; if (Math.abs(m.x - 800 - out) > 30) wrong++; } }
        if (w.ending !== 'left') stuck++;
      } });
    check('a funnel always lets the marble out of the end of its spout', stuck === 0 && wrong === 0 && shotsIn > 600, shotsIn + ' marbles, ' + stuck + ' stuck, ' + wrong + ' elsewhere'); }
  check('clicking anywhere down the middle of a funnel picks it', MR.funnelShapes.every(f => { const q = Object.assign({ type: 'funnel', x: 20, y: 10 }, f), w = MR.funnelWalls(q), h = MR.pieceTypes.funnel.holds;
    return h(q, 800, 404) && h(q, 800, 440) && h(q, 800, 480) && w.left.length === w.right.length && w.left.every((l, i) => i === 0 || i === w.left.length - 1 || h(q, 800 + (l[0] + w.right[i][0]) / 2, 400 + (l[1] + w.right[i][1]) / 2)) && !h(q, 700, 440) && !h(q, 800, 390); }));
  // Revolver: catches, waits as long as it takes, shoots where it is aimed, both ways alike, twice
  { const big = Object.assign({}, page, { size: 2, start: { x: 30, y: 7 }, cup: { x: 62, y: 1 } }), big2 = Object.assign({}, page, { start: { x: 4, y: 1 } });
    const shoot = (flip, aim, wait) => { const w = new MR.World({ pieces: [{ id: 1, type: 'revolver', x: 30, y: 14, flip }] }, big);
      while (!w.gun()) w.step(false); w.aimAt(1200 + (flip ? -1 : 1) * 1000 * MR.cos(MR.rad(aim)), 560 - 1000 * MR.sin(MR.rad(aim)));
      for (let i = 0; i < wait; i++) w.step(false);
      const still = !w.ending && !!w.gun(); w.step(true); const m = w.marble;
      return { still, deg: Math.atan2(-m.vy, m.vx * (flip ? -1 : 1)) * 180 / Math.PI, x: (m.x - 1200) * (flip ? -1 : 1), y: m.y, shots: w.bodies[0].shots, free: !w.held }; };
    const aims = [-45, -20, 0, 20, 45, 75], a = aims.map(d => shoot(false, d, 300)), b = aims.map(d => shoot(true, d, 300)), long = shoot(false, 30, 240 * 150);
    check('the revolver shoots where the player points it, left and right alike', aims.every((d, i) => Math.abs(a[i].deg - d) < 0.6 && Math.abs(a[i].x - b[i].x) < 1e-6 && a[i].y === b[i].y && a[i].free && a[i].shots === 1), a.map(r => r.deg.toFixed(0)).join(', '));
    check('it waits for the player for as long as they like', long.still && long.free);
    const t = { pieces: [{ id: 1, type: 'revolver', x: 4, y: 5, flip: false }] }, once = (hz) => { const r = new MR.Run(t, big2), k = new MR.Clock(); let f = 0;
      while (!r.world.ending) { for (let n = hz ? k.steps(1 / hz) : 1; n > 0 && !r.world.ending; n--) { r.world.turn = r.world.waited < 90 ? 1 : 0; r.step(r.world.waited === 200); } } return [r.score.final, r.world.tick, r.world.marble.x].join('|'); };
    check('the same aim and shot always give the same score', once() === once() && once(30) === once() && once(144) === once()); }
  // Straight pieces: rolling on from, or onto, any other track without a hop or a jolt
  {
    const L = { id: 'j', size: 2, start: { x: 5, y: 2 }, supply: endless }, res = [], bad = [];
    const roll = (name, pieces, x, y, vx, vy, seamX, wide) => {      // set a marble rolling and watch its height above the track near the seam
      pieces.forEach((p, i) => { p.id = i + 1; });
      const w = new MR.World({ pieces }, L); w.marble = { x, y, vx, vy, spin: 0 }; let hop = 0, was = 0, now = 0, crossed = false;
      for (let i = 0; i < 1200 && !w.ending; i++) {
        const before = Math.hypot(w.marble.vx, w.marble.vy); w.events.length = 0; w.step(false);
        const m = w.marble, near = Math.abs(m.x - seamX) < (wide || 60);
        if (near) { const gap = Math.min(...w.bodies.map(b => Math.min(...b.bars.map(s => -depth(m, s))))); hop = Math.max(hop, gap); if (!was) was = before; now = Math.hypot(m.vx, m.vy); }
        if ((m.x - seamX) * Math.sign(vx) > 20) crossed = true;
      }
      res.push(hop); if (!crossed || hop > 2 || now < was * 0.9) bad.push(name + ' hop ' + hop.toFixed(1) + ' speed ' + was.toFixed(0) + '>' + now.toFixed(0) + (crossed ? '' : ' STUCK'));
    };
    const lift = 17, on = (x, y) => [x * 40, y * 40 - lift];
    MR.rampShapes.forEach(s => {                               // down a ramp onto a straight, both ways round
      const a = Math.atan2(s.h, s.w), v = 260;
      [1, -1].forEach(d => {
        const ex = 20 + d * s.w, x = (20 + d * s.w * 0.6) * 40 + Math.sin(a) * lift * d, y = (10 + s.h * 0.6) * 40 - Math.cos(a) * lift;
        roll('ramp ' + s.w + 'x' + s.h, [{ type: 'ramp', x: 20, y: 10, w: s.w, h: s.h, flip: d < 0 }, { type: 'straight', x: d > 0 ? ex : ex - 6, y: 10 + s.h, w: 6 }], x, y, d * v * Math.cos(a), v * Math.sin(a), ex * 40);
      });
    });
    [2, 3, 4, 5].forEach(size => roll('curve ' + size, [{ type: 'curve', x: 20, y: 10, size, flip: false }, { type: 'straight', x: 20 + size, y: 10 + size, w: 6 }], 20 * 40 + 18, 9 * 40, 0.01, 200, (20 + size) * 40));
    roll('straight', [{ type: 'straight', x: 16, y: 10, w: 4 }, { type: 'straight', x: 20, y: 10, w: 4 }], ...on(17, 10), 250, 0, 800);
    [2, 3].forEach(size => roll('loop ' + size, [{ type: 'straight', x: 14, y: 12, w: 8 - size - 0 }, { type: 'loop', x: 22, y: 12, size }], ...on(15, 12), 700, 0, (22 - size) * 40, 30));   // further in, the ring's opening is overhead
    roll('flipper', [{ type: 'straight', x: 14, y: 12, w: 6 }, { type: 'flipper', x: 20, y: 12, flip: false }], ...on(16, 12), 250, 0, 800);
    check('a straight joins ramps, curves, loops, flippers and other straights with no bump', !bad.length, bad.length ? bad.join('; ') : res.length + ' joins, highest hop ' + Math.max(...res).toFixed(2) + ' px');
    const far = play({ pieces: [{ id: 1, type: 'ramp', x: 4, y: 4, w: 6, h: 2, flip: false }, { id: 2, type: 'straight', x: 10, y: 6, w: 8 }, { id: 3, type: 'straight', x: 18, y: 6, w: 8 }, { id: 4, type: 'straight', x: 26, y: 6, w: 8 }] }, [], 0, L);
    check('one ramp carries the marble along three long straights', far.touched === 4 && far.ending === 'left', 'touched ' + far.touched);
  }
  // Cups: each one catches a marble dropped in, and none lets a marble rest on it for good
  {
    const worst = [], stuck = [];
    MR.cupShapes.forEach(shape => [1, 2, 3].forEach(size => {
      const l = Object.assign({}, page, { cup: { x: 16, y: 10, shape, size } }), a = MR.cupForm(l.cup).mouth; let miss = 0;
      for (let dx = -a - 40.5; dx <= a + 41; dx += 1) [0, 40, -90].forEach(vx => {
        const w = new MR.World({ pieces: [] }, l); w.marble.x = 640 + dx; w.marble.y = 250; w.marble.vx = vx; w.stillX = -99;
        while (!w.ending) w.step(false);
        if (!vx && Math.abs(dx) < a - 14 && w.ending !== 'cup') miss++;
        if (w.ending === 'stopped' || w.ending === 'time') stuck.push(shape + size + ' at ' + dx + '/' + vx);
      });
      if (miss) worst.push(shape + size + ' missed ' + miss);
    }));
    check('every cup catches a marble dropped into it', !worst.length, worst.join('; '));
    check('no marble gets stuck on a cup', !stuck.length, stuck.slice(0, 8).join('; '));
    const wide = MR.cupShapes.map(shape => [3, 2, 1].map(size => MR.cupForm({ shape, size }).mouth * 2));
    check('cups get narrower from large to small, never less than two marbles wide', wide.every(w => w[0] > w[1] && w[1] > w[2] && w[2] >= C.MARBLE_R * 4), JSON.stringify(wide));
    check('an old cup is still the large funnel', JSON.stringify(MR.cupBars({ x: 9, y: 9 })) === JSON.stringify(MR.cupBars({ x: 9, y: 9, shape: 'funnel', size: 3 })));
  }
  // The machines, each doing its one job
  const at = (pieces, x, y) => { pieces.forEach((p, i) => { p.id = i + 1; }); const r = new MR.Run({ pieces }, from(x, y)), log = {}; let top = 1e9;
    while (!r.world.ending) { r.step(false); r.world.events.forEach(e => { log[e.kind] = (log[e.kind] || 0) + 1; }); if (log.catch) top = Math.min(top, r.world.marble.y); }
    return { x: r.world.marble.x, vx: r.world.marble.vx, log, top, ending: r.world.ending, touched: r.score.touched.length }; };
  let tips = 0; [2, 4, 7].forEach(h => [1, 2].forEach(dx => [false, true].forEach(flip => { const d = flip ? -1 : 1, q = at([{ type: 'seesaw', x: 16, y: 13, flip }], 16 + dx * d, 12 - h); if (q.log.clack && (q.x - 640) * d > 100) tips++; })));
  check('a see-saw tips under a marble on its high side and rolls it off', tips === 12, tips + '/12');
  check('a bucket catches the marble and pours it out to its side', [false, true].every(flip => { const q = at([{ type: 'bucket', x: 16, y: 9, flip }], 16, 3); return q.log.catch === 1 && q.log.pour === 1 && q.vx * (flip ? -1 : 1) > 0; }));
  let rides = 0; for (let x = 14; x <= 18; x++) [false, true].forEach(flip => { const q = at([{ type: 'ferris', x: 16, y: 12, flip }], x, 4); if (q.log.catch === 1 && q.log.pour === 1 && q.vx * (flip ? -1 : 1) > 0 && q.top < 420) rides++; });
  check('a Ferris wheel carries the marble over the top and lets go once', rides === 10, rides + '/10');
  check('a glove punches the marble forward', [0, 15, 30, 45].every(tilt => [false, true].every(flip => { const q = at([{ type: 'glove', x: 16, y: 12, tilt, flip }], 16, 4); return q.log.launch >= 1 && q.log.launch <= 2 && q.vx * (flip ? -1 : 1) > 300; })));
  check('a slingshot throws the way it points', [30, 60, 120, 150].every(angle => { const q = at([{ type: 'sling', x: 16, y: 12, angle, power: 8 }], 16, 4); return q.log.launch === 1 && (q.x - 640) * (angle < 90 ? 1 : -1) > 100; }));
  // Loops: a run-up of every height, from both sides, through a curve
  [2, 3].forEach(size => { let ok = true; const got = [];
    for (let h = 0; h <= 9; h++) { const res = [false, true].map(flip => { const d = flip ? -1 : 1, r = 3;
      return at([{ type: 'curve', x: 16 - d * (size + r), y: 15 - r, size: r, flip }, { type: 'loop', x: 16, y: 15, size }], 16 - d * (size + r - 1), 13 - r - h + 1); });
      const round = res.map((q, i) => !!q.log.looped && (q.x - 640) * (i ? -1 : 1) > 0);
      if (round[0] !== round[1] || res.some(q => q.log.looped > 1)) ok = false;
      got.push(round[0]); }
    const first = got.indexOf(true);
    const slow = [false, true].map(flip => { const d = flip ? -1 : 1;
      return at([{ type: 'ramp', x: 16 - d * (size + 6), y: 14, w: 6, h: 1, flip }, { type: 'loop', x: 16, y: 15, size }], 16 - d * (size + 5), 13); });
    if (slow.some(q => q.log.looped || !q.log.catch)) ok = false;                 // went in, but never round
    check('a ' + (size === 2 ? 'small' : 'big') + ' loop needs a run-up, works both ways and never holds on to a marble', ok && first >= 0 && got.slice(first).every(Boolean), got.map(g => g ? 'round' : 'back').join(' ')); });
  // Low ground on both sides of a loop: a slow marble must come to rest, not rock until time runs out
  let slowest = 0; [2, 3].forEach(size => [1, 2, 3].forEach(h => [2, 4].forEach(up => {
    const pieces = [{ id: 1, type: 'ramp', x: 10 - size, y: 14 - h, w: 6, h, flip: false }, { id: 2, type: 'loop', x: 16, y: 14, size }, { id: 3, type: 'ramp', x: 22 + size, y: 14 - h, w: 6, h, flip: true }];
    const r = new MR.Run({ pieces }, from(11 - size, 14 - h - up)); while (!r.world.ending) r.step(false);
    slowest = Math.max(slowest, r.world.tick * C.DT); })));
  check('a marble caught in a dip with a loop settles', slowest < 25, 'longest ' + slowest.toFixed(1) + 's');
  const energy = [['curve', { size: 4, flip: false }], ['jump', { flip: false }]].every(([type, more]) => [0, 1, 2, 3, 4].every(dx => {
    const r = new MR.Run({ pieces: [Object.assign({ id: 1, type, x: 10, y: 8 }, more)] }, from(10 + dx, 4)); let high = 0;
    while (!r.world.ending) { r.step(false); const m = r.world.marble; high = Math.max(high, (m.vx * m.vx + m.vy * m.vy) / 2 - 900 * (m.y - 160)); }
    return high < 9000; }));
  check('a shaped ramp never gives the marble free speed', energy);
  const blown = at([{ type: 'fan', x: 14, y: 10, angle: 0 }], 16, 4), wall = at([{ type: 'fan', x: 14, y: 10, angle: 0 }, { type: 'ramp', x: 15, y: 8, w: 3, h: 2, flip: false }, { type: 'ramp', x: 18, y: 10, w: 3, h: 2, flip: true }], 20, 4);
  check('a fan pushes a falling marble, counts as a piece used, and is blocked by a wall', blown.x > 800 && blown.touched === 1 && !wall.log.gust && Math.abs(wall.x - 800) < 1, 'pushed ' + Math.round(blown.x - 640) + ' px');
  const w = new MR.World({ pieces: [{ type: 'flipper', id: 1, x: 1, y: 5, flip: false }] }, page); let n = 0;
  while (!w.ending) { w.events.length = 0; w.step(w.tick % 20 === 0); n += w.events.filter(e => e.kind === 'launch').length; }
  check('flipper launches at most 2 times', n <= 2 && w.bodies[0].shots === 2 - n, n + ' launches');
  const flat = play({ pieces: [{ type: 'ramp', id: 1, x: 1, y: 3, w: 3, h: 0, flip: false }] });
  check('a still marble ends the run', flat.ending === 'stopped', flat.tick * C.DT + 's');
  check('missing the cup pays no multiplier', play({ pieces: [] }).ending === 'left' && play({ pieces: [{ type: 'pinwheel', id: 1, x: 2, y: 5, flip: false }] }).score < 1000);
  let off = 0; for (let a = -7; a <= 7; a += 0.01) off = Math.max(off, Math.abs(MR.sin(a) - Math.sin(a)), Math.abs(MR.cos(a) - Math.cos(a)));
  check('our own sine and cosine are accurate', off < 1e-8, off.toExponential(1));
  const src = ['config', 'levels', 'pieces', 'machines', 'physics', 'scoring', 'shop', 'tower'].map(f => fs.readFileSync(path.join(J, f + '.js'), 'utf8')).join('');
  check('no randomness or clock in movement or scoring', !/Math\.random|Date|performance/.test(src));
}
// 6. Building
if (part('building')) {
  const copy = o => JSON.parse(JSON.stringify(o)), snap = b => JSON.stringify(b.tower);
  const s = new MR.Builder(MR.starterTower(), page);
  check('the starter tower follows the building rules', s.tower.pieces.every(p => s.fits(p)));
  check('a piece can not go on top of another', !s.fits({ id: 99, type: 'spring', x: 21, y: 10, tilt: 0 }) && !s.fits({ id: 99, type: 'ramp', x: 1, y: 3, w: 3, h: 1, flip: false }));
  check('nothing can block the start or the cup', !s.fits({ id: 99, type: 'ramp', x: 1, y: 1, w: 3, h: 0, flip: false }) && !s.fits({ id: 99, type: 'pinwheel', x: 29, y: 14, flip: false }));
  check('ramps can join end to end', s.fits({ id: 99, type: 'ramp', x: 7, y: 11, w: 3, h: 0, flip: false }) || s.fits({ id: 99, type: 'ramp', x: 4, y: 12, w: 3, h: 1, flip: true }));
  const some = { id: 'test', name: 'Test', start: page.start, cup: page.cup, supply: { ramp: 6, pinwheel: 2, spring: 2, cannon: 1, flipper: 1 } };
  const lots = new MR.Builder({ pieces: [] }); let springs = 0;
  for (let y = 4; y < 18; y += 2) for (let x = 1; x < 26; x += 2) if (lots.add({ type: 'spring', x, y, tilt: 0 })) springs++;
  check('the sandbox has every piece and never runs out, with one ball and one cup', springs > 60 && Object.keys(MR.pieceTypes).every(t => lots.left(t) === (MR.pieceTypes[t].fixture ? 1 : Infinity)), springs + ' springs placed');
  const box = MR.levels[0], mv = new MR.Builder(MR.freshTower(box), box), P = (type, x, y) => ({ id: -1, type, x, y });
  check('the sandbox opens empty: no ball, no cup, no pieces', mv.tower.pieces.length === 0 && mv.start() === null && mv.cup() === null);
  mv.add({ id: 1, type: 'ramp', x: 5, y: 5, w: 6, h: 0, flip: false });
  const cupIn = mv.add(P('cup', 29, 14)), odd = [[8, 5], [29, 15], [29, 16], [28, 15], [0, 3], [96, 3], [5, 54], [5, 0]].filter(q => mv.fits(P('ball', q[0], q[1])));
  check('the ball can not go on a piece, in the cup or off the page', cupIn && !odd.length, JSON.stringify(odd));
  const noBall = mv.start() === null, ball = mv.add(P('ball', 20, 3));
  check('the ball and cup go where the player puts them, one of each', noBall && ball && !mv.add(P('ball', 24, 3)) && !mv.add(P('cup', 10, 12)) && new MR.World(mv.tower, box).marble.x === 800 && new MR.World(mv.tower, box).cup.x === 29);
  check('nothing can go on a placed ball or cup', !mv.fits({ id: 9, type: 'pinwheel', x: 20, y: 3, flip: false }) && !mv.fits({ id: 9, type: 'pinwheel', x: 29, y: 14, flip: false }) && mv.fits({ id: 9, type: 'pinwheel', x: 2, y: 1, flip: false }));
  check('a cup stays whole on the page', !mv.change(cupIn.id, { x: 1 }) && !mv.change(cupIn.id, { y: 52 }) && mv.change(cupIn.id, { x: 20, y: 12 }));
  check('a ball dropped over a placed cup lands in it', play(mv.tower, [], 0, box).ending === 'cup');
  mv.remove(cupIn.id); check('without a cup the marble just runs off the page', play(mv.tower, [], 0, box).ending === 'left');
  mv.undo(); mv.remove(ball.id); const gone = mv.start() === null; mv.undo();
  check('taking the ball away can be undone', gone && mv.start().x === 20);
  check('a level keeps its own ball and cup', !new MR.Builder({ pieces: [] }, MR.levels[1]).add(P('ball', 9, 9)) && new MR.World({ pieces: [] }, MR.levels[1]).marble.x === MR.levels[1].start.x * 40);
  const e = new MR.Builder({ pieces: [] }, some); let added = 0;
  for (let y = 4; y < 18; y++) for (let x = 0; x < 26; x += 2) Object.keys(MR.pieceTypes).forEach(t => { const f = e.fitNear(t, x, y); if (f && e.add(f)) added++; });
  check('the supply limits hold (6, 2, 2, 1, 1)', added === 12 && Object.keys(some.supply).every(t => e.left(t) === 0), added + ' placed');

  // Random building sessions: every step can be undone and redone exactly, and every
  // tower that can be built is safe to run.
  let seed = 12345; const rnd = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); };
  const page2 = () => ({ pieces: [P('ball', 2, 1), P('cup', 29, 14)].map((p, i) => Object.assign(p, { id: i + 1 })) });   // half the sandbox sessions begin with a ball and cup
  let undoOk = true, legal = true, sameOrder = true, sameSpeed = true, deep = 0, crossed = 0, sag = 0, runs = 0, cups = 0, unready = 0; const ends = {};
  for (let g = 0; g < 400; g++) {
    const lv = g % 2 ? MR.levels[0] : MR.levels[(g / 2) % MR.levels.length], b = new MR.Builder(g % 4 === 1 ? page2() : g % 4 ? { pieces: [] } : MR.freshTower(lv), lv), states = [snap(b)], types = Object.keys(MR.pieceTypes);
    const big = g % 8 === 3, wide = big ? 96 : 32, tall = big ? 54 : 18;   // some sandbox builds sprawl over the whole big page
    for (let k = 0; k < 40; k++) {
      const was = snap(b), any = b.tower.pieces[rnd(b.tower.pieces.length || 1)], what = rnd(8);
      if (what < 4 || !any) { const f = b.fitNear(types[rnd(types.length)], rnd(wide + 1), rnd(tall + 1)); if (f) b.add(f); }
      else if (what === 4) { const t = MR.edits.turns(any); if (t.length) b.change(any.id, t[rnd(t.length)]); }
      else if (what === 5) { if (MR.edits.flip(any)) b.change(any.id, MR.edits.flip(any)); }
      else if (what === 6) b.change(any.id, { x: rnd(wide + 1), y: rnd(tall + 1) });
      else if (MR.canAim(any)) b.change(any.id, { angle: rnd(91) * 2, power: rnd(21) });
      else if (any.type === 'ramp' || any.type === 'straight') MR.edits.rampEnd(any, !!rnd(2), rnd(1280), rnd(720)).slice(0, 5).some(o => b.change(any.id, o.to));
      if (snap(b) !== was) states.push(snap(b));
    }
    if (!b.tower.pieces.every(p => b.fits(p)) || types.some(t => b.left(t) < 0)) legal = false;
    for (let i = states.length - 2; i >= 0; i--) { b.undo(); if (snap(b) !== states[i]) undoOk = false; }
    if (b.undo()) undoOk = false;
    for (let i = 1; i < states.length; i++) { b.redo(); if (snap(b) !== states[i]) undoOk = false; }
    if (b.redo()) undoOk = false;

    if (b.left('ball')) b.add(b.fitNear('ball', 2, 1));   // as in the game: a run needs a marble, and one only fits where there is room
    if (!MR.startOf(b.tower, lv)) { unready++; continue; }
    const press = [200 + rnd(900), 1200 + rnd(900), 2200 + rnd(1500)], w = new MR.World(b.tower, lv);
    if (g % 3) { w.marble.vx = rnd(3000) - 1500; w.marble.vy = rnd(1500); }   // most of them start fast
    while (!w.ending) {
      const x0 = w.marble.x, y0 = w.marble.y, held = w.held; w.events.length = 0; w.step(press.includes(w.tick + 1) || patience(w));
      if (held || w.held) continue;
      w.bodies.forEach(q => { if (q.ignore) { const a = MR.aimOf(q.piece); sag = Math.max(sag, Math.abs((w.marble.x - q.piece.x * 40) * a.y - (w.marble.y - q.piece.y * 40) * a.x)); return; }
        q.bars.forEach(z => { if (depth(w.marble, z) > 0.1) deep++; if (crosses(x0, y0, w.marble.x, w.marble.y, z)) crossed++; }); });
    }
    runs++; ends[w.ending] = (ends[w.ending] || 0) + 1;
    const one = play(b.tower, press, 0, lv), mixed = copy(b.tower); mixed.pieces.reverse(); if (play(mixed, press, 0, lv).key !== one.key) sameOrder = false;
    if (play(b.tower, press, 47, lv).key !== one.key) sameSpeed = false;
  }
  check('undo and redo are exact in 400 random building sessions', undoOk);
  check('random building never breaks the rules', legal);
  check('marbles never pass through anything in 400 random towers', deep === 0 && crossed === 0 && sag < 5.5 && unready === 0, JSON.stringify(ends) + ', barrel wander ' + sag.toFixed(2) + ' px');
  check('building in a different order gives the same score', sameOrder);
  check('random towers score the same at another screen speed', sameSpeed);

  // Pages of different sizes
  [1, 1.5, 2, 3].forEach(size => {
    const l = { id: 'p' + size, size, start: { x: 2, y: 2 }, cup: { x: 9, y: 9 }, supply: endless }, g = MR.pageOf(l), b = new MR.Builder({ pieces: [] }, l), w = g.cols, h = g.rows;
    const inn = [[w - 4, h - 1], [0, h - 1], [w - 4, 4]].every(q => b.fits(Object.assign(P('straight', q[0], q[1]), { w: 4 }))), out = [[w - 3, 5], [4, h + 1]].some(q => b.fits(Object.assign(P('straight', q[0], q[1]), { w: 4 })));
    const run = play({ pieces: [] }, [], 0, l);
    check('a page ' + size + ' times the size ends where it should', w === Math.round(w) && h === Math.round(h) && inn && !out && run.ending === 'left' && run.world.marble.y > g.h && run.world.marble.y < g.h + 30, w + ' x ' + h);
  });
  // A straight piece clicks onto the ends of other track, and stretches from either end
  {
    const b = new MR.Builder({ pieces: [] }, page), S4 = Object.assign(P('straight', 0, 0), { w: 4 });
    b.add({ type: 'ramp', x: 5, y: 5, w: 6, h: 2, flip: false }); b.add({ type: 'curve', x: 20, y: 5, size: 3, flip: true }); b.add({ type: 'flipper', x: 24, y: 12, flip: false });
    const m = (x, y) => JSON.stringify(b.magnet(S4, x, y));
    check('a straight clicks onto a ramp, a curve and a flipper', m(11.6, 7.5) === '{"x":11,"y":7}' && m(13.4, 8.3) === '{"x":13,"y":8}' && m(19.7, 12.4) === '{"x":20,"y":12}' && m(1.2, 10) === 'null', [m(11.6, 7.5), m(13.4, 8.3), m(19.7, 12.4)].join(' '));
    const s = b.add(Object.assign(P('straight', 2, 14), { w: 4 })), pull = (high, x) => b.change(s.id, MR.edits.rampEnd(copy(b.find(s.id)), high, x * 40, 0)[0].to) && [b.find(s.id).x, b.find(s.id).w].join();
    check('a straight stretches from either end, 1 to 8 squares', pull(false, 9.1) === '2,7' && pull(false, 30) === '2,8' && pull(true, 8.8) === '9,1' && pull(true, 5) === '5,5');
  }

  { // One cup in the sandbox, in three sizes
    const b = new MR.Builder({ pieces: [] }, box), cup = b.add(Object.assign(MR.freshPiece('cup', 0, 0), { x: 20, y: 9, size: 1 })), sizes = [];
    [2, 3, 1].forEach(size => { b.change(cup.id, { size }); sizes.push(MR.cupForm(b.cup()).mouth); });
    check('the sandbox cup changes between small, medium and large', sizes[2] < sizes[0] && sizes[0] < sizes[1] && b.left('cup') === 0 && b.cup().x === 20, sizes.join(', '));
    const run = new MR.Run(MR.menuPicture, box); while (!run.world.ending) run.step(false);
    check('the marble in the start menu\'s picture reaches its cup, by way of every piece', run.world.ending === 'cup' && Object.keys(run.score.touched).length === 4, run.world.ending);
  }

  // Damaged or old saves
  const store = {}; globalThis.localStorage = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
  const bad = ['{', 'null', '{"pieces":[{"type":"ramp"}]}', '{"pieces":[{"id":1,"type":"toString","x":1,"y":1}]}', '{"pieces":[{"id":1,"type":"ramp","x":1,"y":1,"w":5,"h":9}]}',
    '{"pieces":[{"id":1,"type":"ball","x":0,"y":1}]}', '{"pieces":[{"id":1,"type":"ball","x":3,"y":3},{"id":2,"type":"ball","x":9,"y":3}]}'];
  check('a damaged save is ignored', bad.every(v => { store['marble-run.tower.v2'] = v; return MR.storage.loadTower(box) === null; }));
  { // Continue Game and New Game
    const st = MR.storage, A = MR.levels[1], Z = MR.levels[7], put = (k, v) => { store['marble-run.' + k + '.v1'] = JSON.stringify(v); };
    Object.keys(store).forEach(k => delete store[k]);
    check('with nothing saved there is no game to continue', st.loadGame() === null && !MR.levels.some(l => st.played(l)));
    put('level', Z.id); const viaPlace = st.loadGame() === Z; put('level', 'free'); st.saveStars(A, 2); const viaStars = st.loadGame() === A; st.saveGame(Z);
    check('a game goes on from its last level, also after the sandbox and from older saves', viaPlace && viaStars && st.loadGame() === Z);
    put('game', 'nonsense'); const odd = st.loadGame() === A; st.saveGame(Z);
    const mineToo = { pieces: [{ id: 1, type: 'ball', x: 9, y: 3 }] }; st.saveTower(box, mineToo); st.saveBest(A, 900); st.saveCoins(777); st.saveMute(true); st.saveTests(1); put(A.id + '.extra', { ramp: 2 }); st.saveTower(A, { pieces: [{ id: 1, type: 'pinwheel', x: 9, y: 9, flip: false }] });
    store['marble-run.marble.v1'] = '"#D8402F"'; const colour = st.loadColor() === '#d8402f';
    const had = st.played(A); st.clearGame();
    check('a new game clears the levels and coins, and keeps the sandbox and the sound setting', odd && had && !MR.levels.some(l => st.played(l)) && st.loadGame() === null && st.loadCoins() === null && st.loadTests() === C.TESTS && st.loadMute() && snap({ tower: st.loadTower(box) }) === JSON.stringify(mineToo));
    MR.marbleColors = ['#1683e6']; store['marble-run.marble.v1'] = '"red;x"'; const wrong = st.loadColor() === '#1683e6'; delete store['marble-run.marble.v1'];
    check('the marble color is remembered, and a damaged one ignored', colour && wrong && st.loadColor() === '#1683e6');
    Object.keys(store).forEach(k => delete store[k]);
  }
  // Sandboxes saved before the page became empty
  delete store['marble-run.tower.v2']; const old = t => { store['marble-run.tower.v1'] = JSON.stringify(t); return MR.storage.loadTower(box); };
  const mine = MR.starterTower(); mine.pieces[0].x = 0; const kept = old(mine), moved = old(Object.assign({ start: { x: 20, y: 3 } }, mine));
  const s2 = MR.starterTower(); Object.assign(s2.pieces[5], { x: 21 }); Object.assign(s2.pieces[6], { x: 24, y: 13, angle: 76, power: 4 }); Object.assign(s2.pieces[7], { x: 22, y: 8, flip: true });
  check('an old untouched starter tower makes way for the empty page', old(MR.starterTower()) === null && old(s2) === null);
  check('a tower you built yourself is kept, with its ball and cup', kept && kept.pieces.length === 10 && new MR.Builder(kept, box).start().x === 2 && new MR.Builder(moved, box).start().x === 20 && play(kept, [], 0, Object.assign({}, box, { size: 1 })).key === play(mine).key);
  check('an odd old start is ignored', old(Object.assign({ start: { x: 99, y: 'a' } }, mine)) === null);
  MR.storage.saveTower(box, { pieces: [] }); check('a cleared page stays cleared', MR.storage.loadTower(box).pieces.length === 0);
  const all = new MR.Builder({ pieces: [] }, box); Object.keys(MR.pieceTypes).forEach((t, i) => all.add(all.fitNear(t, 4 + (i % 6) * 14, 4 + Math.floor(i / 6) * 16)));
  MR.storage.saveTower(box, all.tower); check('all seventeen pieces, the ball and the cup save and load', all.tower.pieces.length === 19 && JSON.stringify(MR.storage.loadTower(box)) === snap(all), all.tower.pieces.length);
  MR.storage.saveTower(MR.levels[0], e.tower); check('a tower saves and loads unchanged', JSON.stringify(MR.storage.loadTower(MR.levels[0])) === snap(e));
  // The shop
  const shop = MR.shop, lv = MR.levels[1], bases = shop.kinds.map(t => shop.price(t, 0));
  check('the shop sells every piece except the ball and the cup', Object.keys(MR.pieceTypes).filter(t => !MR.pieceTypes[t].fixture).every(t => shop.kinds.includes(t)) && shop.kinds.length === 17 && bases.every(n => n > 0));
  check('each extra of a kind costs more than the last', shop.kinds.every(t => Array.from({ length: shop.most - 1 }, (_, i) => shop.price(t, i + 1) > shop.price(t, i)).every(Boolean)));
  check('coins are paid for the cup and for new stars only', shop.earned('left', 9999, 0, 0) === 0 && shop.earned('stopped', 9999, 0, 0) === 0 && shop.earned('cup', 1814, 0, 3) === 168 && shop.earned('cup', 1814, 3, 3) === 18 && shop.earned('cup', 1814, 3, 1) === 18 && shop.earned('cup', 1e6, 3, 3) === 100 && shop.earned('cup', 10, 3, 3) === 5);
  { const old = { pieces: [{ id: 1, type: 'ramp', x: 2, y: 3, w: 6, h: 2, flip: false }] }, built = { pieces: old.pieces.concat({ id: 2, type: 'ramp', x: 9, y: 9, w: 6, h: 1, flip: false }) };
    MR.storage.saveTower(lv, old); const gone = MR.storage.loadTower(lv) === null; MR.storage.saveTower(lv, built);
    check('an untouched old opening is cleared, but a page the player built is kept', gone && JSON.stringify(MR.storage.loadTower(lv)) === JSON.stringify(built)); }
  { const has = MR.supply(lv, 'ramp'), t = MR.freshTower(lv), b = new MR.Builder(t, lv); while (b.left('ramp') > 0) b.add(b.fitNear('ramp', 8, 12));
    const full = b.left('ramp') === 0 && !b.fitNear('loop', 20, 5); lv.extra = { ramp: 1, loop: 1 };
    const more = b.left('ramp') === 1 && !!b.add(b.fitNear('ramp', 14, 9)) && !!b.add(b.fitNear('loop', 24, 6));
    MR.storage.saveExtra(lv); MR.storage.saveTower(lv, b.tower); lv.extra = {}; const without = MR.storage.loadTower(lv);
    lv.extra = MR.storage.loadExtra(lv); const back = MR.storage.loadTower(lv); lv.extra = {};
    check('a bought piece can be placed, and is there again next time', has === 3 && full && more && without === null && back && back.pieces.length === b.tower.pieces.length); }
}
// 7. Levels: an answer worth three stars exists for each, and always scores the same
if (part('levels')) {
  const answers = {
    'm-steps': { press: [], pieces: [{ type: 'ramp', x: 2, y: 3, w: 6, h: 2, flip: false }, { type: 'ramp', x: 10, y: 7, w: 6, h: 4, flip: false }, { type: 'pinwheel', x: 18, y: 12, flip: false }] },
    'm-longshot': { press: [], pieces: [{ type: 'cannon', x: 27, y: 13, angle: 132, power: 20 }, { type: 'straight', x: 15, y: 4, w: 5 }, { type: 'pinwheel', x: 0, y: 7, flip: false }] },
    'm-sling': { press: [], pieces: [{ type: 'sling', x: 5, y: 12, angle: 40, power: 20 }, { type: 'pinwheel', x: 20, y: 4, flip: false }, { type: 'spring', x: 9, y: 5, tilt: 45 }] },
    'm-bounce': { press: [], pieces: [{ type: 'spring', x: 3, y: 12, tilt: 30 }, { type: 'spring', x: 14, y: 10, tilt: -30 }, { type: 'pinwheel', x: 11, y: 4, flip: true }] },
    'm-gap': { press: [], pieces: [{ type: 'ramp', x: 2, y: 5, w: 6, h: 1, flip: false }, { type: 'pinwheel', x: 9, y: 6, flip: false }, { type: 'straight', x: 11, y: 7, w: 8 }] },
    'm-breeze': { press: [], pieces: [{ type: 'fan', x: 6, y: 8, angle: 0 }, { type: 'pinwheel', x: 10, y: 10, flip: false }, { type: 'fan', x: 11, y: 8, angle: 45 }] },
    'm-tip': { press: [], pieces: [{ type: 'bucket', x: 4, y: 6, flip: false }, { type: 'straight', x: 6, y: 10, w: 6 }, { type: 'straight', x: 12, y: 10, w: 8 }, { type: 'pinwheel', x: 21, y: 10, flip: false }] },
    'm-bend': { press: [], pieces: [{ type: 'curve', x: 29, y: 6, size: 5, flip: true }, { type: 'straight', x: 16, y: 11, w: 8 }, { type: 'ramp', x: 12, y: 11, w: 3, h: 1, flip: false }, { type: 'pinwheel', x: 8, y: 12, flip: true }] },
    'm-flick': { press: [496], pieces: [{ type: 'ramp', x: 2, y: 7, w: 6, h: 1, flip: false }, { type: 'flipper', x: 8, y: 8, flip: false }, { type: 'ramp', x: 20, y: 5, w: 6, h: 0, flip: false }, { type: 'pinwheel', x: 32, y: 5, flip: false }] },
    'm-slope': { press: [], pieces: [{ type: 'jump', x: 2, y: 7, flip: false }, { type: 'jump', x: 13, y: 9, flip: false }, { type: 'ramp', x: 26, y: 8, w: 6, h: 2, flip: true }, { type: 'curve', x: 26, y: 8, size: 4, flip: true }, { type: 'pinwheel', x: 27, y: 9, flip: false }] },
    'm-punch': { press: [], pieces: [{ type: 'glove', x: 4, y: 11, tilt: 0, flip: false }, { type: 'pinwheel', x: 26, y: 23, flip: false }, { type: 'glove', x: 34, y: 18, tilt: 45, flip: false }, { type: 'ramp', x: 40, y: 12, w: 3, h: 3, flip: true }] },
    'm-balance': { press: [], pieces: [{ type: 'seesaw', x: 5, y: 10, flip: true }, { type: 'ramp', x: 9, y: 12, w: 6, h: 3, flip: false }, { type: 'straight', x: 15, y: 15, w: 8 }, { type: 'straight', x: 23, y: 15, w: 8 }, { type: 'pinwheel', x: 38, y: 19, flip: false }] },
    'm-post': { press: [], pieces: [{ type: 'curve', x: 43, y: 9, size: 5, flip: true }, { type: 'spring', x: 33, y: 17, tilt: -15 }, { type: 'bucket', x: 12, y: 18, flip: true }, { type: 'pinwheel', x: 9, y: 17, flip: true }] },
    'm-loop': { press: [], pieces: [{ type: 'curve', x: 3, y: 8, size: 4, flip: false }, { type: 'loop', x: 9, y: 12, size: 2 }, { type: 'straight', x: 11, y: 12, w: 5 }, { type: 'pinwheel', x: 27, y: 19, flip: false }, { type: 'loop', x: 36, y: 17, size: 3 }] },
    'm-wheel': { press: [], pieces: [{ type: 'ferris', x: 41, y: 10, flip: true }, { type: 'pinwheel', x: 37, y: 9, flip: true }, { type: 'ramp', x: 33, y: 10, w: 6, h: 3, flip: true }, { type: 'straight', x: 21, y: 13, w: 6 }, { type: 'ramp', x: 18, y: 12, w: 6, h: 1, flip: false }, { type: 'pinwheel', x: 8, y: 18, flip: true }] },
    'm-hop': { press: [], pieces: [{ type: 'jump', x: 44, y: 11, flip: true }, { type: 'straight', x: 29, y: 13, w: 6 }, { type: 'straight', x: 21, y: 13, w: 8 }, { type: 'straight', x: 13, y: 13, w: 8 }, { type: 'pinwheel', x: 12, y: 14, flip: true }, { type: 'pinwheel', x: 8, y: 14, flip: true }] },
    'm-stairs': { press: [], pieces: [{ type: 'spring', x: 4, y: 22, tilt: 30 }, { type: 'spring', x: 15, y: 22, tilt: 30 }, { type: 'spring', x: 27, y: 22, tilt: 0 }, { type: 'spring', x: 40, y: 16, tilt: -15 }, { type: 'pinwheel', x: 43, y: 11, flip: false }] },
    'm-gale': { press: [], pieces: [{ type: 'fan', x: 46, y: 12, angle: 180 }, { type: 'straight', x: 35, y: 12, w: 8 }, { type: 'straight', x: 29, y: 12, w: 6 }, { type: 'straight', x: 20, y: 12, w: 8 }, { type: 'straight', x: 12, y: 12, w: 8 }, { type: 'pinwheel', x: 11, y: 12, flip: true }, { type: 'pinwheel', x: 7, y: 12, flip: true }] },
    'm-fair': { press: [], pieces: [{ type: 'curve', x: 3, y: 6, size: 5, flip: false }, { type: 'loop', x: 11, y: 11, size: 3 }, { type: 'seesaw', x: 20, y: 13, flip: true }, { type: 'ramp', x: 24, y: 13, w: 6, h: 0, flip: false }, { type: 'pinwheel', x: 36, y: 16, flip: false }, { type: 'pinwheel', x: 40, y: 14, flip: false }] },
    'm-road': { press: [], pieces: [{ type: 'ramp', x: 3, y: 7, w: 6, h: 3, flip: false }, { type: 'straight', x: 9, y: 10, w: 8 }, { type: 'straight', x: 17, y: 10, w: 8 }, { type: 'pinwheel', x: 28, y: 11, flip: false }, { type: 'straight', x: 30, y: 11, w: 8 }, { type: 'ramp', x: 38, y: 11, w: 6, h: 0, flip: false }, { type: 'pinwheel', x: 46, y: 13, flip: true }] },
    'm-climb': { press: [], pieces: [{ type: 'spring', x: 59, y: 32, tilt: -30 }, { type: 'spring', x: 48, y: 32, tilt: -30 }, { type: 'spring', x: 34, y: 32, tilt: 0 }, { type: 'spring', x: 24, y: 26, tilt: 30 }, { type: 'spring', x: 21, y: 18, tilt: 0 }, { type: 'pinwheel', x: 17, y: 14, flip: true }, { type: 'spring', x: 15, y: 13, tilt: -30 }, { type: 'pinwheel', x: 10, y: 9, flip: false }] },
    'm-relay': { press: [], pieces: [{ type: 'curve', x: 4, y: 13, size: 5, flip: false }, { type: 'straight', x: 15, y: 21, w: 5 }, { type: 'straight', x: 28, y: 25, w: 8 }, { type: 'pinwheel', x: 40, y: 26, flip: false }, { type: 'ramp', x: 49, y: 22, w: 6, h: 1, flip: true }, { type: 'straight', x: 49, y: 22, w: 6 }, { type: 'pinwheel', x: 56, y: 22, flip: false }] },
    'm-cross': { press: [], pieces: [{ type: 'ramp', x: 4, y: 9, w: 6, h: 3, flip: false }, { type: 'straight', x: 10, y: 12, w: 8 }, { type: 'ramp', x: 18, y: 12, w: 6, h: 0, flip: false }, { type: 'pinwheel', x: 31, y: 20, flip: false }, { type: 'straight', x: 37, y: 19, w: 8 }, { type: 'straight', x: 45, y: 19, w: 8 }, { type: 'pinwheel', x: 56, y: 20, flip: false }] },
    'm-bridge': { press: [], pieces: [{ type: 'ramp', x: 59, y: 13, w: 6, h: 2, flip: true }, { type: 'straight', x: 45, y: 15, w: 8 }, { type: 'ramp', x: 45, y: 15, w: 6, h: 2, flip: true }, { type: 'pinwheel', x: 34, y: 22, flip: true }, { type: 'straight', x: 19, y: 23, w: 8 }, { type: 'straight', x: 11, y: 23, w: 8 }, { type: 'pinwheel', x: 7, y: 24, flip: true }] },
    'm-tower': { press: [], pieces: [{ type: 'spring', x: 60, y: 34, tilt: -15 }, { type: 'spring', x: 54, y: 31, tilt: -30 }, { type: 'spring', x: 42, y: 30, tilt: -15 }, { type: 'spring', x: 34, y: 27, tilt: 0 }, { type: 'spring', x: 22, y: 21, tilt: 15 }, { type: 'spring', x: 15, y: 13, tilt: 15 }, { type: 'spring', x: 10, y: 8, tilt: -30 }, { type: 'pinwheel', x: 7, y: 6, flip: true }, { type: 'pinwheel', x: 3, y: 2, flip: false }] },
    'm-roller': { press: [], pieces: [{ type: 'curve', x: 4, y: 10, size: 4, flip: false }, { type: 'loop', x: 10, y: 14, size: 2 }, { type: 'straight', x: 15, y: 15, w: 6 }, { type: 'straight', x: 21, y: 15, w: 8 }, { type: 'straight', x: 32, y: 16, w: 8 }, { type: 'loop', x: 43, y: 16, size: 3 }, { type: 'straight', x: 47, y: 17, w: 6 }, { type: 'pinwheel', x: 56, y: 18, flip: false }, { type: 'pinwheel', x: 58, y: 16, flip: false }, { type: 'ramp', x: 56, y: 14, w: 6, h: 1, flip: false }] },
    'm-works': { press: [], pieces: [{ type: 'ferris', x: 7, y: 10, flip: false }, { type: 'ramp', x: 10, y: 9, w: 6, h: 2, flip: false }, { type: 'ramp', x: 16, y: 11, w: 6, h: 2, flip: false }, { type: 'pinwheel', x: 28, y: 18, flip: false }, { type: 'straight', x: 32, y: 16, w: 8 }, { type: 'straight', x: 40, y: 16, w: 8 }, { type: 'straight', x: 48, y: 16, w: 8 }, { type: 'pinwheel', x: 57, y: 16, flip: false }] },
    'm-express': { press: [], pieces: [{ type: 'ramp', x: 59, y: 12, w: 6, h: 2, flip: true }, { type: 'straight', x: 45, y: 14, w: 8 }, { type: 'straight', x: 37, y: 14, w: 8 }, { type: 'ramp', x: 37, y: 14, w: 6, h: 2, flip: true }, { type: 'straight', x: 23, y: 16, w: 8 }, { type: 'ramp', x: 23, y: 16, w: 6, h: 1, flip: true }, { type: 'pinwheel', x: 14, y: 19, flip: true }, { type: 'straight', x: 7, y: 18, w: 4 }, { type: 'pinwheel', x: 6, y: 18, flip: true }] },
    'm-needle': { press: [], pieces: [{ type: 'ramp', x: 60, y: 11, w: 6, h: 4, flip: true }, { type: 'straight', x: 46, y: 15, w: 8 }, { type: 'ramp', x: 43, y: 16, w: 6, h: 0, flip: true }, { type: 'straight', x: 29, y: 16, w: 8 }, { type: 'ramp', x: 29, y: 16, w: 6, h: 0, flip: true }, { type: 'straight', x: 15, y: 16, w: 8 }, { type: 'pinwheel', x: 12, y: 18, flip: true }, { type: 'straight', x: 7, y: 17, w: 5 }, { type: 'pinwheel', x: 6, y: 18, flip: true }] },
    'm-tour': { press: [], pieces: [{ type: 'ramp', x: 4, y: 8, w: 6, h: 3, flip: false }, { type: 'straight', x: 10, y: 11, w: 8 }, { type: 'pinwheel', x: 23, y: 15, flip: false }, { type: 'ramp', x: 28, y: 15, w: 6, h: 2, flip: false }, { type: 'loop', x: 37, y: 17, size: 3 }, { type: 'seesaw', x: 45, y: 18, flip: true }, { type: 'ramp', x: 54, y: 16, w: 6, h: 2, flip: true }, { type: 'straight', x: 54, y: 16, w: 2 }, { type: 'pinwheel', x: 57, y: 16, flip: false }] },
  };
  MR.levels.slice(1).forEach(l => {
    const a = answers[l.id], b = new MR.Builder({ pieces: [] }, l), legal = a.pieces.every(p => b.add(p)), one = play(b.tower, a.press, 0, l);
    let same = 0; for (let i = 0; i < 100; i++) if (play(b.tower, a.press, i % 2 ? 60 : 0, l).key === one.key) same++;
    check('level "' + l.name + '" has a three-star answer, same score 100 times', legal && same === 100 && MR.starsFor(l, one.ending, one.score) === 3, one.score + ' points');
  });
  const bare = MR.levels.slice(1).filter(l => MR.freshTower(l).pieces.length || play(MR.freshTower(l), [], 0, l).ending === 'cup');
  check('every level starts with just the marble and the cup, and a plain drop misses', !bare.length, bare.map(l => l.name).join(', '));
  const names = MR.levels.map(l => l.id);
  check('thirty levels, all different, with rising targets', names.length === 31 && new Set(names).size === 31 && MR.levels.slice(1).every(l => l.targets[0] > 0 && l.targets[0] < l.targets[1]));
  check('no start is hidden by the score or the result strip', MR.levels.slice(1).every(l => { const k = l.size || 1, x = l.start.x / k, y = l.start.y / k; return x < 6 || (x <= 24 ? y >= 3 : y >= 4.5); }));
  const mouth = l => MR.cupForm(l.cup).mouth, size = l => l.size || 1, up = f => MR.levels.slice(2).every((l, i) => f(l, MR.levels[i + 1]));
  check('pages only ever get bigger, and cups only ever get narrower', up((l, before) => size(l) >= size(before) && mouth(l) <= mouth(before)));
  { const l = MR.level('m-flick'), t = { pieces: [{ id: 1, type: 'ramp', x: 2, y: 7, w: 6, h: 1, flip: false }, { id: 2, type: 'flipper', x: 8, y: 8, flip: false }] }; let wins = 0; for (let k = 1; k < 600; k += 3) if (play(t, [k], 0, l).ending === 'cup') wins++;
    check('the flipper level is not won by a ramp and a flip alone', wins === 0, wins + ' wins'); }
  check('stars need the cup', MR.starsFor(MR.levels[1], 'left', 99999) === 0 && MR.starsFor(MR.levels[1], 'cup', 1) === 1);
}
// 8. The one-file copy matches the game
if (part('basics')) {
  const copy = path.join(__dirname, '..', '..', 'play-marble-run.html');
  if (fs.existsSync(copy)) check('play-marble-run.html is up to date', fs.readFileSync(copy, 'utf8') === require('../make-one-file.js')(), 'if not: node marble-run/make-one-file.js');
}
console.log(failed ? '\n' + failed + ' FAILED' : '\nAll passed');
process.exit(failed ? 1 : 0);
