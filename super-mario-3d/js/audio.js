/* ==========================================================================
   程序化音频引擎 — WebAudio 合成音效 + 原创 8-bit 循环配乐（无外部音频文件）
   ========================================================================== */
(function () {
  'use strict';
  const MG = (window.MarioGame = window.MarioGame || {});
  const STORAGE_KEY = 'mario3d_muted_v1';

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  /* ---------- 原创配乐谱面（8 分音符为一步，每 8 步一小节，共 4 小节） ---------- */
  const TRACKS = {
    meadow: {
      bpm: 126,
      leadWave: 'square',
      leadVol: 0.048,
      leadTri: 0.085,
      bars: [
        { bass: 48, chord: [60, 64, 67] },  // C
        { bass: 45, chord: [57, 60, 64] },  // Am
        { bass: 41, chord: [57, 60, 65] },  // F
        { bass: 43, chord: [59, 62, 67] }   // G
      ],
      melody: [
        76, 79, 84, 79, 76, 79, 0, 76,
        72, 76, 81, 76, 72, 76, 0, 79,
        77, 81, 84, 81, 77, 81, 79, 0,
        79, 83, 86, 83, 79, 81, 83, 0
      ],
      perc: 'full'
    },
    desert: {
      bpm: 110,
      leadWave: 'triangle',
      leadVol: 0.125,
      leadTri: 0.05,
      bars: [
        { bass: 45, chord: [57, 60, 64] },  // Am
        { bass: 41, chord: [53, 57, 60] },  // F
        { bass: 48, chord: [60, 64, 67] },  // C
        { bass: 43, chord: [55, 59, 62] }   // G
      ],
      melody: [
        69, 0, 72, 76, 74, 72, 76, 0,
        77, 76, 74, 72, 69, 0, 67, 69,
        72, 0, 76, 79, 77, 76, 72, 0,
        74, 76, 79, 74, 71, 74, 79, 0
      ],
      perc: 'soft'
    },
    citadel: {
      bpm: 122,
      leadWave: 'square',
      leadVol: 0.042,
      leadTri: 0.09,
      bars: [
        { bass: 40, chord: [52, 55, 59] },  // Em
        { bass: 36, chord: [48, 52, 55] },  // C
        { bass: 43, chord: [55, 59, 62] },  // G
        { bass: 38, chord: [50, 54, 57] }   // D
      ],
      melody: [
        76, 79, 83, 79, 76, 74, 71, 67,
        72, 76, 79, 76, 72, 71, 67, 64,
        74, 79, 83, 79, 74, 71, 67, 71,
        78, 81, 86, 81, 78, 76, 74, 0
      ],
      perc: 'full'
    }
  };

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicBus = null;
      this.sfxBus = null;
      this.noiseBuffer = null;
      this.unlocked = false;
      this.muted = false;
      try { this.muted = localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { /* ignore */ }
      this.currentTheme = null;
      this.pendingTheme = null;
      this.timer = null;
      this.step = 0;
      this.nextNoteTime = 0;
      this.onMuteChange = null;
      this.stepDur = 0.24;
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
        return;
      }
      const ctx = this.ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 22;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      this.master.connect(comp);
      comp.connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.9;
      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = 5200;
      musicFilter.Q.value = 0.4;
      this.musicBus.connect(musicFilter);
      musicFilter.connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.95;
      this.sfxBus.connect(this.master);

      // 噪声缓冲
      const len = Math.floor(ctx.sampleRate * 1.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // 音频上下文恢复后自动启动之前挂起的配乐
      ctx.onstatechange = () => {
        if (ctx.state === 'running' && this.unlocked) this.startPending();
      };
    }

    startPending() {
      if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
      if (!this.pendingTheme) return;
      const t = this.pendingTheme;
      this.pendingTheme = null;
      this.playMusic(t);
    }

    unlock() {
      this.init();
      if (!this.ctx) return;
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        try {
          const pr = this.ctx.resume();
          if (pr && typeof pr.then === 'function') pr.then(() => this.startPending()).catch(() => {});
        } catch (e) { /* ignore */ }
      }
      if (this.ctx.state === 'running') this.startPending();
    }

    setMuted(m) {
      this.muted = !!m;
      try { localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0'); } catch (e) { /* ignore */ }
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, now, 0.02);
      }
      if (typeof this.onMuteChange === 'function') this.onMuteChange(this.muted);
    }

    toggleMute() {
      this.unlock();
      this.setMuted(!this.muted);
      if (!this.muted) this.click();
      return this.muted;
    }

    /* ------------------------- 基础发声工具 ------------------------- */
    tone(freq, dur, opts) {
      if (!this.ctx || this.muted) return;
      opts = opts || {};
      const ctx = this.ctx;
      const when = (opts.when || ctx.currentTime) + (opts.delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = opts.type || 'square';
      osc.frequency.setValueAtTime(freq, when);
      if (opts.toFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toFreq), when + dur);
      }
      if (opts.detune) osc.detune.value = opts.detune;
      const vol = opts.vol == null ? 0.15 : opts.vol;
      const attack = opts.attack == null ? 0.006 : opts.attack;
      const release = opts.release == null ? Math.min(0.09, dur * 0.5) : opts.release;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + attack);
      if (opts.hold) g.gain.setValueAtTime(Math.max(0.0002, vol), when + attack + opts.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(opts.bus || this.sfxBus);
      osc.start(when);
      osc.stop(when + dur + 0.03);
    }

    noise(dur, opts) {
      if (!this.ctx || this.muted || !this.noiseBuffer) return;
      opts = opts || {};
      const ctx = this.ctx;
      const when = (opts.when || ctx.currentTime) + (opts.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = opts.filter || 'bandpass';
      filt.frequency.setValueAtTime(opts.freq || 1200, when);
      if (opts.toFreq) filt.frequency.exponentialRampToValueAtTime(opts.toFreq, when + dur);
      filt.Q.value = opts.q == null ? 0.8 : opts.q;
      const g = ctx.createGain();
      const vol = opts.vol == null ? 0.15 : opts.vol;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(filt); filt.connect(g); g.connect(opts.bus || this.sfxBus);
      src.start(when, Math.random() * 0.4, dur + 0.03);
    }

    seq(notes, stepTime, opts) {
      if (!this.ctx || this.muted) return;
      opts = opts || {};
      const now = this.ctx.currentTime;
      notes.forEach((n, i) => {
        if (!n) return;
        const f = typeof n === 'number' ? midi(n) : n[0];
        const d = typeof n === 'number' ? stepTime * 0.9 : n[1];
        this.tone(f, d, Object.assign({}, opts, { when: now, delay: (opts.offset || 0) + i * stepTime }));
      });
    }

    /* ------------------------------ 音效 ------------------------------ */
    click() { this.tone(660, 0.055, { type: 'triangle', vol: 0.14, toFreq: 880 }); }

    jump(big) {
      const base = big ? 250 : 320;
      this.tone(base, 0.17, { type: 'square', vol: 0.11, toFreq: base * 2.1 });
      this.tone(base * 2, 0.13, { type: 'triangle', vol: 0.14, toFreq: base * 3.6 });
    }

    coin() {
      const now = this.ctx ? this.ctx.currentTime : 0;
      this.tone(988, 0.075, { type: 'square', vol: 0.1, when: now });
      this.tone(1319, 0.24, { type: 'square', vol: 0.1, when: now, delay: 0.07 });
      this.tone(1319 * 2, 0.2, { type: 'triangle', vol: 0.09, when: now, delay: 0.07 });
    }

    stomp() {
      this.tone(240, 0.11, { type: 'square', vol: 0.16, toFreq: 70 });
      this.noise(0.1, { filter: 'lowpass', freq: 900, toFreq: 180, vol: 0.25 });
    }

    blockBump() {
      this.tone(190, 0.09, { type: 'square', vol: 0.17, toFreq: 105 });
      this.tone(95, 0.11, { type: 'triangle', vol: 0.2, toFreq: 60 });
    }

    brickBreak() {
      this.noise(0.28, { filter: 'bandpass', freq: 900, toFreq: 320, q: 0.7, vol: 0.3 });
      this.tone(260, 0.12, { type: 'square', vol: 0.12, toFreq: 90 });
      this.tone(190, 0.15, { type: 'square', vol: 0.1, toFreq: 60, delay: 0.06 });
    }

    powerupAppear() {
      this.seq([60, 64, 67, 72], 0.055, { type: 'square', vol: 0.085 });
    }

    powerup() {
      const notes = [60, 67, 64, 72, 67, 76, 72, 79, 84];
      notes.forEach((n, i) => {
        this.tone(midi(n), 0.11, { type: 'square', vol: 0.1, delay: i * 0.065 });
        this.tone(midi(n + 12), 0.12, { type: 'triangle', vol: 0.09, delay: i * 0.065 });
      });
    }

    powerdown() {
      this.seq([76, 72, 67, 64, 60, 55], 0.07, { type: 'square', vol: 0.11 });
    }

    hurt() {
      this.tone(460, 0.32, { type: 'sawtooth', vol: 0.11, toFreq: 140 });
      this.tone(300, 0.28, { type: 'square', vol: 0.07, toFreq: 90, delay: 0.04 });
    }

    die() {
      const melody = [72, 71, 69, 64, 67, 62, 60, 55, 48];
      const times = [0, 0.11, 0.22, 0.36, 0.52, 0.66, 0.82, 1.0, 1.24];
      melody.forEach((n, i) => {
        this.tone(midi(n), i === melody.length - 1 ? 0.55 : 0.16, {
          type: i < 3 ? 'square' : 'triangle', vol: 0.13, delay: times[i]
        });
      });
    }

    checkpoint() {
      this.seq([79, 84, 88, 91], 0.075, { type: 'triangle', vol: 0.14 });
      this.seq([67, 72, 76, 79], 0.075, { type: 'square', vol: 0.055 });
    }

    star() {
      const fast = [76, 79, 84, 88, 84, 91, 96, 91];
      fast.forEach((n, i) => this.tone(midi(n), 0.07, { type: 'square', vol: 0.075, delay: i * 0.045 }));
    }

    kick() {
      this.tone(420, 0.08, { type: 'square', vol: 0.11, toFreq: 760 });
      this.noise(0.1, { filter: 'bandpass', freq: 1600, vol: 0.14 });
    }

    oneUp() {
      this.seq([76, 79, 88, 84, 86, 91], 0.085, { type: 'triangle', vol: 0.15 });
    }

    pause() {
      this.tone(660, 0.08, { type: 'triangle', vol: 0.12 });
      this.tone(440, 0.12, { type: 'triangle', vol: 0.12, delay: 0.08 });
    }

    start() {
      const notes = [72, 76, 79, 84];
      notes.forEach((n, i) => {
        this.tone(midi(n), 0.16, { type: 'square', vol: 0.09, delay: i * 0.085 });
        this.tone(midi(n - 12), 0.18, { type: 'triangle', vol: 0.13, delay: i * 0.085 });
      });
    }

    complete() {
      if (!this.ctx || this.muted) return;
      const seqn = [
        [72, 0.12], [76, 0.12], [79, 0.12], [84, 0.24],
        [79, 0.12], [84, 0.12], [88, 0.28],
        [86, 0.12], [88, 0.12], [91, 0.16], [96, 0.7]
      ];
      let t = 0;
      seqn.forEach(([n, d]) => {
        this.tone(midi(n), d * 0.96, { type: 'square', vol: 0.095, delay: t, hold: d * 0.45 });
        this.tone(midi(n - 12), d * 0.96, { type: 'triangle', vol: 0.14, delay: t, hold: d * 0.45 });
        t += d * 0.82;
      });
      [60, 64, 67].forEach((n) => this.tone(midi(n), 1.0, { type: 'triangle', vol: 0.08, delay: t - 0.28 }));
      [72, 76, 79, 84].forEach((n) => this.tone(midi(n), 0.9, { type: 'triangle', vol: 0.07, delay: t + 0.02 }));
      this.noise(0.5, { filter: 'highpass', freq: 5000, vol: 0.06, delay: t });
    }

    gameover() {
      const seqn = [[72, 0.22], [69, 0.22], [65, 0.22], [62, 0.34], [60, 0.22], [55, 0.2], [48, 0.9]];
      let t = 0;
      seqn.forEach(([n, d]) => {
        this.tone(midi(n), d * 0.95, { type: 'triangle', vol: 0.16, delay: t });
        this.tone(midi(n - 12), d * 0.95, { type: 'square', vol: 0.05, delay: t });
        t += d;
      });
    }

    /* ------------------------------ 配乐 ------------------------------ */
    playMusic(theme) {
      this.currentTheme = theme;
      if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') {
        this.pendingTheme = theme;
        return;
      }
      this.pendingTheme = null;
      this.stopScheduler();
      const track = TRACKS[theme] || TRACKS.meadow;
      this.track = track;
      this.stepDur = 60 / track.bpm / 2; // 八分音符
      this.step = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.1;
      this.schedule();
      this.timer = setInterval(() => this.schedule(), 28);
    }

    stopMusic() {
      this.pendingTheme = null;
      this.currentTheme = null;
      this.stopScheduler();
    }

    stopScheduler() {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
    }

    schedule() {
      const ctx = this.ctx;
      if (!ctx || !this.track) return;
      if (ctx.state === 'suspended') return;
      while (this.nextNoteTime < ctx.currentTime + 0.14) {
        this.scheduleStep(this.step, this.nextNoteTime);
        this.nextNoteTime += this.stepDur;
        this.step = (this.step + 1) % 32;
      }
    }

    scheduleStep(step, time) {
      if (!ctx_ok(this) || this.muted) return;
      const tr = this.track;
      const bar = Math.floor(step / 8);
      const s = step % 8;
      const chord = tr.bars[bar];
      const bus = this.musicBus;

      // 主旋律
      const note = tr.melody[step];
      if (note) {
        const nextNote = tr.melody[(step + 1) % 32];
        const len = nextNote ? this.stepDur * 0.82 : this.stepDur * 1.7;
        this.tone(midi(note), len, {
          type: tr.leadWave, vol: tr.leadVol, when: time, bus: bus, attack: 0.008, release: 0.06
        });
        this.tone(midi(note + 12), len, {
          type: 'triangle', vol: tr.leadTri * 0.55, when: time, bus: bus, attack: 0.01, release: 0.07
        });
        // 轻微回声
        this.tone(midi(note), len * 0.6, {
          type: 'triangle', vol: tr.leadTri * 0.28, when: time + this.stepDur * 0.5, bus: bus
        });
      }

      // 低音
      const bassPlan = { 0: 0, 2: 0, 3: 7, 4: 0, 6: 7, 7: 12 };
      if (s in bassPlan) {
        this.tone(midi(chord.bass + bassPlan[s]), this.stepDur * 0.92, {
          type: 'triangle', vol: 0.19, when: time, bus: bus, attack: 0.008, release: 0.08
        });
        this.tone(midi(chord.bass + bassPlan[s]), this.stepDur * 0.6, {
          type: 'square', vol: 0.022, when: time, bus: bus
        });
      }

      // 和弦铺底（每小节开始）
      if (s === 0) {
        const barLen = this.stepDur * 8 * 0.92;
        chord.chord.forEach((n, i) => {
          this.tone(midi(n), barLen, {
            type: 'triangle', vol: 0.048, when: time, bus: bus, attack: 0.06, release: 0.3, hold: barLen * 0.5, detune: i * 3
          });
          this.tone(midi(n), barLen, {
            type: 'sine', vol: 0.04, when: time, bus: bus, attack: 0.08, release: 0.35, hold: barLen * 0.45, detune: -4
          });
        });
      }

      // 节奏
      const perc = tr.perc;
      if (s === 0 || s === 4) this.kickDrum(time, s === 0 ? 0.42 : 0.32);
      if (s === 7 && perc === 'full') this.kickDrum(time, 0.2);
      if (perc === 'full') {
        if (s === 2 || s === 6) this.snareDrum(time, 0.13);
        if (s % 2 === 1) this.hat(time, 0.055);
      } else {
        if (s === 2 || s === 6) this.hat(time, 0.06);
        if (s % 2 === 1) this.hat(time, 0.03);
      }
    }

    kickDrum(when, vol) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, when);
      osc.frequency.exponentialRampToValueAtTime(46, when + 0.11);
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
      osc.connect(g); g.connect(this.musicBus);
      osc.start(when); osc.stop(when + 0.17);
    }

    snareDrum(when, vol) {
      if (!this.noiseBuffer) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
      src.connect(f); f.connect(g); g.connect(this.musicBus);
      src.start(when, Math.random() * 0.5, 0.14);
    }

    hat(when, vol) {
      if (!this.noiseBuffer) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 7200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.035);
      src.connect(f); f.connect(g); g.connect(this.musicBus);
      src.start(when, Math.random() * 0.5, 0.05);
    }
  }

  function ctx_ok(engine) {
    return !!(engine.ctx && engine.musicBus);
  }

  MG.AudioEngine = AudioEngine;
  MG.audio = new AudioEngine();
})();
