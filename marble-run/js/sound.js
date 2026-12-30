// Every sound is made here from simple tones and hiss. There are no sound files.
(function (root) {
  'use strict';
  var MR = root.MR;

  var CUP_QUIET = 1.1;   // after the cup's bounce, seconds before it can sound again

  function Sound(muted) {
    this.muted = muted; this.ac = null; this.lastBump = 0; this.lastCup = -9; this.lastClack = -9; this.notes = 0;
  }
  var S = Sound.prototype;

  // Browsers only allow sound after a click or key press, so this is called from those.
  S.wake = function () {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!this.ac) {
      try { this.ac = new AC(); } catch (e) { return; }
      var ac = this.ac, i, rnd = MR.ink.noise(99);
      this.out = ac.createGain(); this.out.gain.value = this.muted ? 0 : 0.55;
      var limit = ac.createDynamicsCompressor(); this.out.connect(limit); limit.connect(ac.destination);
      this.hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      var d = this.hiss.getChannelData(0), low = 0;
      for (i = 0; i < d.length; i++) { low += ((rnd() * 2 - 1) - low) * 0.35; d[i] = low * 1.6; }
    }
    if (this.ac.state === 'suspended') this.ac.resume().catch(function () {});
  };
  S.setMuted = function (on) {
    this.muted = on;
    if (this.ac) this.out.gain.setTargetAtTime(on ? 0 : 0.55, this.ac.currentTime, 0.015);
  };
  S.ready = function () { return this.ac && this.ac.state === 'running' && !this.muted; };

  // A single note. from/to are pitches; it slides between them and fades out.
  S.tone = function (wave, from, to, length, loud, wait) {
    if (!this.ready()) return;
    var ac = this.ac, t = ac.currentTime + (wait || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = wave; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + length + 0.02);
  };
  S.puff = function (pitch, length, loud, wait) {
    if (!this.ready()) return;
    var ac = this.ac, t = ac.currentTime + (wait || 0), b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    b.buffer = this.hiss; f.type = 'lowpass'; f.frequency.setValueAtTime(pitch, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, pitch * 0.25), t + length);
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    b.connect(f); f.connect(g); g.connect(this.out); b.start(t, 0.3); b.stop(t + length + 0.02);
  };

  // The marble meeting the cup: one bounce, a glass tap with a warm knock under it.
  // Later knocks on the way in stay silent, so going in is always a single sound.
  S.cup = function () {
    var now = this.ac ? this.ac.currentTime : 0;
    if (now - this.lastCup < CUP_QUIET) return;
    this.lastCup = now;
    this.tone('sine', 430, 250, 0.2, 0.3);
    this.tone('triangle', 860, 520, 0.07, 0.09);
    this.tone('sine', 1480, 1440, 0.06, 0.09);
  };

  S.start = function () { this.notes = 0; this.lastCup = -9; this.tone('triangle', 520, 300, 0.09, 0.25); };

  // Plays whatever the movement code reported.
  S.event = function (e) {
    var type = e.piece ? e.piece.type : 'cup', now = this.ac ? this.ac.currentTime : 0, i;
    if (e.kind === 'bump' && type === 'cup') this.cup();
    else if (e.kind === 'bump') {
      if (now - this.lastBump < 0.04) return;
      this.lastBump = now;
      var loud = Math.min(0.45, 0.08 + e.strength / 1600);
      this.tone('triangle', 260 + e.strength * 0.12, 150, 0.07, loud); this.tone('sine', 1900, 1500, 0.03, loud * 0.4);
    } else if (e.kind === 'knock') {
      for (i = 0; i < 7; i++) this.tone('square', 900 - i * 40, 700 - i * 40, 0.025, 0.07 * (1 - i / 8), i * (0.03 + i * 0.006));
    } else if (e.kind === 'load') {              // the marble drops into the cylinder
      this.tone('triangle', 520, 330, 0.06, 0.32); this.tone('sine', 2300, 2100, 0.04, 0.1);
    } else if (e.kind === 'cock') {              // click-clack: ready to fire
      this.tone('square', 1500, 900, 0.018, 0.12); this.puff(4200, 0.03, 0.3); this.tone('square', 980, 620, 0.025, 0.14, 0.09); this.puff(3000, 0.04, 0.35, 0.09);
    } else if (e.kind === 'catch' && type !== 'cannon') {
      if (type === 'bucket') { this.tone('triangle', 300, 170, 0.12, 0.4); this.tone('sine', 1150, 1080, 0.09, 0.07); }
      if (type === 'ferris') { this.tone('triangle', 460, 380, 0.07, 0.25); this.tone('sine', 920, 900, 0.1, 0.07, 0.05); }
      if (type === 'sling') { this.tone('triangle', 150, 90, 0.08, 0.3); this.tone('sawtooth', 130, 260, 0.36, 0.05, 0.08); }
      if (type === 'glove') { this.tone('triangle', 240, 150, 0.08, 0.35); this.tone('sine', 700, 1050, 0.09, 0.08, 0.1); }
    } else if (e.kind === 'looped') {            // a quick double chirp for making it round
      this.tone('sine', 660, 880, 0.09, 0.16); this.tone('sine', 880, 1320, 0.12, 0.16, 0.08);
    } else if (e.kind === 'pour') {
      if (type === 'bucket') { this.tone('triangle', 230, 340, 0.12, 0.22); this.tone('triangle', 200, 150, 0.08, 0.25, 0.1); }
      else { this.tone('sine', 1319, 1319, 0.26, 0.13); this.tone('triangle', 380, 260, 0.07, 0.22); }
    } else if (e.kind === 'clack') {
      if (now - this.lastClack < 0.15) return;
      this.lastClack = now;
      this.tone('triangle', 210, 120, 0.09, Math.min(0.42, 0.12 + e.strength / 900)); this.tone('square', 640, 420, 0.02, 0.05);
    } else if (e.kind === 'gust') {              // one soft breath, not a steady blow
      this.puff(750, 0.3, 0.32);
    } else if (e.kind === 'catch') {
      this.tone('sine', 190, 90, 0.16, 0.5); this.tone('square', 120, 340, 0.34, 0.035, 0.05);
    } else if (e.kind === 'swing') {
      this.tone('square', 170, 90, 0.05, 0.14);
    } else if (e.kind === 'launch') {
      if (type === 'spring') { this.tone('triangle', 180, 720, 0.26, 0.4); this.tone('sine', 360, 1300, 0.2, 0.12, 0.02); }
      if (type === 'revolver') {                 // a sharp crack, a thump, and the bang dying away
        this.puff(9000, 0.07, 2); this.puff(2600, 0.3, 1.5); this.tone('square', 900, 90, 0.05, 0.3); this.tone('sine', 170, 42, 0.24, 0.95);
        this.puff(1100, 0.55, 0.34, 0.1);
      }
      if (type === 'cannon') { this.puff(1500, 0.42, 1.3); this.tone('sine', 150, 38, 0.36, 0.95); }
      if (type === 'sling') { this.tone('sawtooth', 330, 120, 0.16, 0.14); this.tone('triangle', 520, 190, 0.2, 0.42); this.puff(1800, 0.08, 0.35); }
      if (type === 'glove') { this.tone('triangle', 170, 60, 0.16, 0.8); this.tone('sine', 420, 880, 0.18, 0.12, 0.05); this.puff(1100, 0.07, 0.6); }
      if (type === 'flipper') { this.tone('triangle', 420, 170, 0.09, 0.45); this.puff(2200, 0.05, 0.4); }
    }
  };
  // Each new piece plays the next note up, so a long run climbs a tune.
  S.bonus = function (big) {
    var scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637], n = scale[Math.min(this.notes++, scale.length - 1)];
    this.tone('sine', n, n, 0.3, 0.2); this.tone('triangle', n * 2, n * 2, 0.16, 0.06);
    if (big) { this.tone('sine', n * 1.5, n * 1.5, 0.34, 0.17, 0.08); this.tone('sine', n * 2, n * 2, 0.4, 0.15, 0.16); }
  };
  S.finish = function (ending) {
    if (ending === 'cup') this.cup();
    else { this.tone('triangle', 330, 300, 0.22, 0.2); this.tone('triangle', 247, 208, 0.4, 0.2, 0.17); }
  };
  S.place = function () { this.tone('triangle', 340, 230, 0.06, 0.3); this.tone('sine', 1500, 1200, 0.025, 0.08); };
  S.refuse = function () { this.tone('triangle', 150, 120, 0.12, 0.25); };
  S.lift = function () { this.tone('sine', 300, 460, 0.06, 0.14); };

  MR.Sound = Sound;
})(window);
