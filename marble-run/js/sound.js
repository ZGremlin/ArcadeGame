// Every sound is made here from simple tones and hiss. There are no sound files.
(function (root) {
  'use strict';
  var MR = root.MR;

  function Sound(muted) {
    this.muted = muted; this.ac = null; this.lastBump = 0; this.notes = 0;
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
      // One endless soft rumble; rolling just turns it up and down.
      var src = ac.createBufferSource(); src.buffer = this.hiss; src.loop = true;
      this.rollTone = ac.createBiquadFilter(); this.rollTone.type = 'bandpass'; this.rollTone.Q.value = 0.9;
      this.rollGain = ac.createGain(); this.rollGain.gain.value = 0;
      src.connect(this.rollTone); this.rollTone.connect(this.rollGain); this.rollGain.connect(this.out); src.start();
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

  // speed 0 means not rolling
  S.roll = function (speed) {
    if (!this.ac) return;
    var t = this.ac.currentTime, k = Math.min(1, speed / 600);
    this.rollGain.gain.setTargetAtTime(speed > 12 ? 0.05 + k * 0.32 : 0, t, 0.035);
    this.rollTone.frequency.setTargetAtTime(170 + k * 780, t, 0.05);
  };

  S.start = function () { this.notes = 0; this.tone('triangle', 520, 300, 0.09, 0.25); };

  // Plays whatever the movement code reported.
  S.event = function (e) {
    var type = e.piece ? e.piece.type : 'cup', now = this.ac ? this.ac.currentTime : 0, i;
    if (e.kind === 'bump') {
      if (now - this.lastBump < 0.04) return;
      this.lastBump = now;
      var loud = Math.min(0.45, 0.08 + e.strength / 1600);
      if (type === 'cup') this.tone('sine', 1250, 1150, 0.22, loud * 0.8);              // glass on brass
      else { this.tone('triangle', 260 + e.strength * 0.12, 150, 0.07, loud); this.tone('sine', 1900, 1500, 0.03, loud * 0.4); }
    } else if (e.kind === 'knock') {
      for (i = 0; i < 7; i++) this.tone('square', 900 - i * 40, 700 - i * 40, 0.025, 0.07 * (1 - i / 8), i * (0.03 + i * 0.006));
    } else if (e.kind === 'catch') {
      this.tone('sine', 190, 90, 0.16, 0.5); this.tone('square', 120, 340, 0.34, 0.035, 0.05);
    } else if (e.kind === 'swing') {
      this.tone('square', 170, 90, 0.05, 0.14);
    } else if (e.kind === 'launch') {
      if (type === 'spring') { this.tone('triangle', 180, 720, 0.26, 0.4); this.tone('sine', 360, 1300, 0.2, 0.12, 0.02); }
      if (type === 'cannon') { this.puff(1500, 0.42, 1.3); this.tone('sine', 150, 38, 0.36, 0.95); }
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
    var self = this;
    if (ending === 'cup') [523, 659, 784, 1047, 1319].forEach(function (n, i) {
      self.tone('triangle', n, n, 0.45, 0.24, i * 0.085); self.tone('sine', n * 2, n * 2, 0.3, 0.07, i * 0.085);
    });
    else { this.tone('triangle', 330, 300, 0.22, 0.2); this.tone('triangle', 247, 208, 0.4, 0.2, 0.17); }
  };
  S.place = function () { this.tone('triangle', 340, 230, 0.06, 0.3); this.tone('sine', 1500, 1200, 0.025, 0.08); };
  S.refuse = function () { this.tone('triangle', 150, 120, 0.12, 0.25); };
  S.lift = function () { this.tone('sine', 300, 460, 0.06, 0.14); };

  MR.Sound = Sound;
})(window);
