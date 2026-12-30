// All the numbers that shape how the game feels, in one place.
(function (root) {
  'use strict';
  var MR = root.MR = root.MR || {};
  MR.NAME = '';   // the game's name, shown on the start menu. Not decided yet, so it shows none

  MR.config = {
    // The window you look through, which is also the size of an ordinary page. Bigger pages: see MR.pageOf.
    WIDTH: 1280, HEIGHT: 720, CELL: 40, COLS: 32, ROWS: 18,

    // Marble movement. Distances are pixels, times are seconds.
    DT: 1 / 240,            // one fixed time step
    MAX_TRAVEL: 2.5,        // furthest the marble may move before checking for hits again
    MARBLE_R: 12,
    GRAVITY: 900,
    MAX_SPEED: 1500,
    ROLL_DRAG: 14,          // steady slowing while touching something
    ROLL_DAMP: 0.12,        // extra slowing at higher speeds
    QUIET_HIT: 90,          // hits softer than this do not bounce

    // Pieces
    LAUNCHES: 2,            // shots per run for springs, cannons and flippers
    RAMP_R: 5, RAMP_BOUNCE: 0.12,
    WHEEL_R: 30, WHEEL_KNOCK: 330,
    SPRING_SPEED: 640,
    CANNON_PAUSE: 0.4,
    CANNON_MIN_SPEED: 350, CANNON_SPEED_STEP: 45, CANNON_MAX_POWER: 20, CANNON_ANGLE_STEP: 2,
    FLIPPER_LEN: 84, FLIPPER_R: 8,
    FLIPPER_REST: 14, FLIPPER_SWING: 50,          // degrees: resting droop, total swing
    FLIPPER_UP_SPEED: 7, FLIPPER_DOWN_SPEED: 5,   // radians per second
    FLIPPER_LAUNCH: 760,                          // same strength wherever the marble is on the arm, always forward...
    FLIPPER_AIM_HINGE: 62, FLIPPER_AIM_TIP: 42,   // ...but its spot decides the angle: high near the hinge, far near the tip
    FLIPPER_HOLD: 0.25,       // stays up this long, so a slightly early press still works

    SEESAW_LEN: 110, SEESAW_TILT: 14,             // half its length, and degrees either way
    SEESAW_HEFT: 2600, SEESAW_REST: 14000,        // how heavy the plank is, and the weight that keeps one end down
    SEESAW_FASTEST: 8,
    LOOP_PULL: 0.65, LOOP_DRAG: 1.5,              // gravity inside a loop is gentler, so it needs less of a run-up
    BUCKET_TIP: 115, BUCKET_POUR: 190,
    SLING_MIN_SPEED: 320, SLING_SPEED_STEP: 45,
    FERRIS_R: 92, FERRIS_RING: 70, FERRIS_SEATS: 8,
    FERRIS_SPEED: 75, FERRIS_EXIT: 55, FERRIS_TOSS: 200,  // degrees a second, where it lets go (from the top), how hard
    GLOVE_SPEED: 760, GLOVE_LIFT: 10, GLOVE_REACH: 1100,
    GUN_SPEED: 800, GUN_LOW: -45, GUN_HIGH: 75, GUN_START: 20,   // how hard the revolver shoots, and how far down and up it aims (degrees)
    GUN_TURN: 45, GUN_SWING: 240,                         // degrees a second: with the buttons, and at most
    FAN_LENGTH: 260, FAN_WIDTH: 46, FAN_SPEED: 1250, FAN_FADE: 320, FAN_GRIP: 5,

    // Run endings
    TESTS: 3,               // practice runs, refilled by each DROP
    MAX_TIME: 60, BIG_TIME: 120,      // seconds, on an ordinary page and on a bigger one
    STILL_TIME: 1, STILL_DISTANCE: 5,

    // Scoring
    PX_PER_POINT: 10, PIECE_BONUS: 250,

    // Camera
    FOLLOW_ZOOM: 1.8, FAST_ZOOM: 1.35,  // close behind the marble, and a little further back when it is fast
    MAX_ZOOM: 3
  };

  // Our own sine and cosine. Browsers are allowed to round these slightly
  // differently, which could change a score. Plain + and * never differ.
  var PI = 3.141592653589793;
  function sin(a) {
    a = a - 2 * PI * Math.floor((a + PI) / (2 * PI));
    if (a > PI / 2) a = PI - a; else if (a < -PI / 2) a = -PI - a;
    var q = a * a;
    return a * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 *
      (1 - q / 156 * (1 - q / 210 * (1 - q / 272))))))));
  }
  MR.sin = sin;
  MR.cos = function (a) { return sin(a + PI / 2); };
  MR.rad = function (deg) { return deg * PI / 180; };
})(typeof window !== 'undefined' ? window : globalThis);
