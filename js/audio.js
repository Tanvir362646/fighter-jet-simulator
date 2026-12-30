'use strict';
// All sound is synthesised: engine, guns, missiles, warnings and a small adaptive score.
const Snd = {
  ctx: null, sfx: true, music: true, level: 0, step: 0, nextT: 0, lastGun: 0,
  init() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume().catch(() => {}); return; }
    try {
      const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(C.destination);
      const gain = (v, to) => { const g = C.createGain(); g.gain.value = v; g.connect(to); return g; };
      this.master = gain(.85, comp); this.fx = gain(this.sfx ? 1 : 0, this.master); this.mus = gain(this.music ? .34 : 0, this.master);
      const b = this.noise = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = () => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; }, filt = (type, f, q, to) => { const n = C.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
      this.eng = gain(0, this.fx); this.rum = filt('lowpass', 220, .7, gain(1.5, this.eng)); loop().connect(this.rum); this.hiss = filt('bandpass', 1500, .8, gain(.32, this.eng)); loop().connect(this.hiss);
      this.whG = gain(.045, this.eng); this.wh = C.createOscillator(); this.wh.type = 'triangle'; this.wh.frequency.value = 900; this.wh.connect(this.whG); this.wh.start();
      this.timer = setInterval(() => this.tick(), 60);
    } catch (e) { this.ctx = null; }
  },
  set(sfx, music) { this.sfx = sfx; this.music = music; if (!this.ctx) return; const t = this.ctx.currentTime; this.fx.gain.setTargetAtTime(sfx ? 1 : 0, t, .05); this.mus.gain.setTargetAtTime(music ? .34 : 0, t, .1); },
  engine(on, power, boost) { if (!this.ctx) return; const t = this.ctx.currentTime, s = (p, v) => p.setTargetAtTime(v, t, .12); s(this.eng.gain, on ? .16 + boost * .17 : 0); s(this.rum.frequency, 170 + power * 260 + boost * 420); s(this.hiss.frequency, 1100 + power * 1500 + boost * 500); s(this.wh.frequency, 620 + power * 900); s(this.whG.gain, .035 * (1 - boost * .5)); },
  tone(type, f0, f1, dur, vol, at = 0, to) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime + at, o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(to || this.fx); o.start(t); o.stop(t + dur + .02); },
  hush(type, f0, f1, q, dur, vol, at = 0, to) { if (!this.ctx) return; const C = this.ctx, t = C.currentTime + at, s = C.createBufferSource(), n = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.noise; s.loop = true; n.type = type; n.Q.value = q; n.frequency.setValueAtTime(f0, t); n.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(n); n.connect(g); g.connect(to || this.fx); s.start(t, Math.random()); s.stop(t + dur + .02); },
  near(d) { return clamp(1 - d / 2600, 0, 1) ** 1.6; },
  gun(d = 0) { if (!this.ctx) return; const t = this.ctx.currentTime; if (t - this.lastGun < .045) return; this.lastGun = t; const v = this.near(d); this.hush('bandpass', 1500, 500, .7, .075, .5 * v); this.tone('square', 150, 55, .06, .15 * v); },
  missile(d = 0) { const v = this.near(d); this.hush('bandpass', 500, 2600, .9, .35, .5 * v); this.hush('lowpass', 1800, 180, .5, 1.5, .55 * v, .08); },
  boom(d = 0, big = 1) { const v = this.near(d) * big; this.hush('lowpass', 1500, 60, .4, 1.5 * big, 1.0 * v); this.hush('highpass', 1800, 700, .4, .14, .4 * v); this.tone('sine', 110, 26, .9, .8 * v); },
  hurt() { this.hush('bandpass', 700, 200, 1.4, .16, .7); this.tone('triangle', 240, 70, .16, .4); },
  tick2() { this.tone('square', 1500, 1200, .03, .05); }, lockBeep(f) { this.tone('square', f, f, .055, .045); },
  locked() { this.tone('square', 1320, 1320, .16, .06); this.tone('square', 1760, 1760, .16, .05, .08); }, warn(hi) { this.tone('sawtooth', hi ? 1050 : 780, hi ? 1050 : 780, .09, .085); },
  pull(near) { this.tone('square', near ? 520 : 400, near ? 980 : 640, .24, near ? .11 : .06); },
  coin() { this.tone('triangle', 1180, 1180, .07, .10); this.tone('triangle', 1760, 1760, .16, .09, .06); },
  gem() { [1320, 1760, 2210, 2640].forEach((f, i) => this.tone('sine', f, f, .24, .08, i * .06)); },
  alarm() { for (let i = 0; i < 3; i++) this.tone('square', 640, 470, .13, .075, i * .17); },
  gate(n) { const f = 660 * 2 ** (Math.min(n, 14) / 12); this.tone('triangle', f, f, .1, .13); this.tone('triangle', f * 1.5, f * 1.5, .22, .1, .07); },
  shieldUp() { this.tone('sine', 260, 1040, .4, .2); this.tone('triangle', 520, 1560, .5, .07, .08); }, shieldHit() { this.tone('sine', 1500, 620, .14, .16); this.hush('bandpass', 3200, 1400, 2, .1, .25); }, shieldDown() { this.tone('sawtooth', 900, 120, .4, .09); this.hush('highpass', 4000, 900, .5, .3, .3); },
  mend() { [523, 659, 784, 1046].forEach((f, i) => this.tone('sine', f, f, .22, .11, i * .08)); },
  thunder(d) { const at = Math.min(4, d / 900), v = clamp(1.15 - d / 4200, .25, 1); this.hush('lowpass', 420, 60, .6, 2.8, .7 * v, at); this.hush('lowpass', 900, 120, .5, .7, .35 * v, at + .05); },
  marked(held) { if (held) { this.tone('square', 990, 990, .07, .075); this.tone('square', 1240, 1240, .07, .075, .08); } else this.tone('triangle', 700, 700, .09, .16); },
  flare(d = 0) { const v = this.near(d); this.tone('sine', 210, 62, .11, .42 * v); this.hush('bandpass', 1300, 500, .8, .09, .4 * v); this.hush('highpass', 3200, 1500, .6, .55, .17 * v, .02); }, deny() { this.tone('square', 190, 150, .12, .08); }, click() { this.tone('triangle', 620, 420, .06, .13); },
  splash() { this.hush('lowpass', 1300, 300, .5, .5, .5); }, radio() { this.hush('bandpass', 2300, 1900, 3, .07, .13); this.tone('square', 1900, 1900, .03, .02, .05); },
  fanfare(win) { (win ? [62, 65, 69, 74] : [57, 53, 50, 45]).forEach((n, i) => { const f = 440 * 2 ** ((n - 69) / 12); this.tone('sawtooth', f, f, .7, .07, i * .14, this.mus); this.tone('triangle', f * 2, f * 2, .8, .1, i * .14, this.mus); }); },
  tick() {                                // sixteen-step sequencer; layers come in with the fighting
    const C = this.ctx; if (!C || !this.music || C.state !== 'running') return; const s = 60 / 124 / 4; if (this.nextT < C.currentTime) this.nextT = C.currentTime + .05;
    while (this.nextT < C.currentTime + .22) {
      const at = this.nextT - C.currentTime, i = this.step % 16, bar = Math.floor(this.step / 16), ch = [[38, 3], [34, 4], [41, 4], [36, 4]][Math.floor(bar / 2) % 4], hz = n => 440 * 2 ** ((n - 69) / 12), L = this.level, m = this.mus;
      if (i === 0 && bar % 2 === 0) for (const n of [12, 12 + ch[1], 19, 24]) { const f = hz(ch[0] + n + 12), o = C.createOscillator(), g = C.createGain(), q = C.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = rand(-8, 8); q.type = 'lowpass'; q.frequency.setValueAtTime(420, C.currentTime + at); q.frequency.linearRampToValueAtTime(L ? 1500 : 800, C.currentTime + at + s * 18); g.gain.setValueAtTime(.0001, C.currentTime + at); g.gain.linearRampToValueAtTime(.06, C.currentTime + at + s * 6); g.gain.linearRampToValueAtTime(.0001, C.currentTime + at + s * 33); o.connect(q); q.connect(g); g.connect(m); o.start(C.currentTime + at); o.stop(C.currentTime + at + s * 34); }
      const arp = [0, 7, 12, 12 + ch[1], 19, 12, 7, 12][i % 8]; if (L > 0 || i % 4 === 0) this.tone('triangle', hz(ch[0] + 24 + arp), hz(ch[0] + 24 + arp), .22, L ? .08 : .11, at, m);
      if (L > 0) { if (i % 2 === 0) { const f = hz(ch[0] + (i === 14 ? 7 : 0)); this.tone('sawtooth', f, f, .15, .17, at, m); } if (i % 4 === 0) this.tone('sine', 150, 42, .17, .75, at, m); if (i % 4 === 2) this.hush('highpass', 7500, 6500, .5, .045, .14, at, m); }
      if (L > 1) { if (i === 4 || i === 12) { this.hush('bandpass', 1900, 1300, .6, .15, .42, at, m); } if (i % 2) this.hush('highpass', 9000, 8000, .5, .025, .08, at, m); if (bar % 4 === 3 && i > 11) this.tone('triangle', 230 - (i - 12) * 30, 90, .13, .3, at, m); }
      this.nextT += s; this.step++;
    }
  }
};
