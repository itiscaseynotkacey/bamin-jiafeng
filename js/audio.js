/* 八闽家风录 · 程序合成声音（无外部音频文件）
 * 古筝式拨弦五声音阶 + 木鱼式轻响 + 收印、答对与集齐的提示音。
 */
(function () {
  'use strict';

  class BaminAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.delay = null;
      this.enabled = true;
      this.started = false;
      this.ambientTimer = null;
      this.noteIndex = 0;
      this.padNodes = [];
      this.noiseBuffer = null;
    }

    init() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
        // 轻柔回声
        this.delay = this.ctx.createDelay(1.0);
        this.delay.delayTime.value = 0.36;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.27;
        const wet = this.ctx.createGain();
        wet.gain.value = 0.22;
        this.delay.connect(fb);
        fb.connect(this.delay);
        this.delay.connect(wet);
        wet.connect(this.master);
        this.echoIn = this.ctx.createGain();
        this.echoIn.gain.value = 0.5;
        this.echoIn.connect(this.delay);
        // 噪声缓存
        const len = this.ctx.sampleRate * 1.2;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this._buildPad();
        return true;
      } catch (e) {
        this.ctx = null;
        return false;
      }
    }

    _buildPad() {
      const c = this.ctx;
      const padGain = c.createGain();
      padGain.gain.value = 0.035;
      padGain.connect(this.master);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 360;
      filter.Q.value = 0.4;
      filter.connect(padGain);
      [146.83, 220.0, 293.66].forEach((f, i) => {
        const osc = c.createOscillator();
        osc.type = i === 1 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = c.createGain();
        g.gain.value = i === 0 ? 0.34 : (i === 1 ? 0.2 : 0.08);
        const lfo = c.createOscillator();
        lfo.frequency.value = 0.07 + i * 0.03;
        const lg = c.createGain();
        lg.gain.value = 0.035;
        lfo.connect(lg);
        lg.connect(g.gain);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        lfo.start();
        this.padNodes.push(osc);
      });
    }

    ensure() {
      if (!this.ctx) {
        const ok = this.init();
        if (!ok) return;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this._fadeMaster();
      if (this.enabled) this.startAmbient();
    }

    _fadeMaster() {
      if (!this.master || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.enabled ? 0.42 : 0.0, now, 0.7);
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      if (this.enabled) {
        this.ensure();
        this.startAmbient();
      } else {
        this._fadeMaster();
      }
      return this.enabled;
    }

    startAmbient() {
      if (!this.ctx || this.started || !this.enabled) return;
      this.started = true;
      const pattern = [293.66, 369.99, 440.0, 493.88, 587.33, 440.0, 369.99, 329.63, 440.0, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440.0];
      const tick = () => {
        if (!this.ctx) return;
        if (this.enabled && this.ctx.state === 'running' && !document.hidden) {
          const deg = pattern[this.noteIndex % pattern.length];
          const now = this.ctx.currentTime + 0.03;
          this._pluck(deg, now, 0.07 + (this.noteIndex % 4 === 0 ? 0.025 : 0), 3.6, 0.5);
          if (this.noteIndex % 6 === 0) this._pluck(deg / 2, now + 1.2, 0.045, 4.5, 0.25);
          if (this.noteIndex % 8 === 3) this._pluck(deg * 2, now + 1.9, 0.025, 2.2, 0.6);
          this.noteIndex++;
        }
        this.ambientTimer = window.setTimeout(tick, 2100 + Math.random() * 1300);
      };
      this.ambientTimer = window.setTimeout(tick, 900);
    }

    _pluck(freq, when, vol, dur, brightness) {
      if (!this.ctx || !this.master || !this.enabled) return;
      const c = this.ctx;
      const t = when || c.currentTime;
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 2.5));
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420 + 2000 * (brightness || 0.5), t);
      filter.frequency.exponentialRampToValueAtTime(360, t + (dur || 2.5) * 0.9);
      filter.Q.value = 1.4;
      const oscA = c.createOscillator();
      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(freq, t);
      oscA.detune.setValueAtTime(0, t);
      const oscB = c.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freq * 2.005, t);
      const gb = c.createGain();
      gb.gain.value = 0.34;
      oscA.connect(filter);
      oscB.connect(gb);
      gb.connect(filter);
      filter.connect(env);
      env.connect(this.master);
      if (this.echoIn) env.connect(this.echoIn);
      // 轻微滑音，让音色更像拨弦
      oscA.frequency.exponentialRampToValueAtTime(freq * 0.992, t + 0.25);
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + (dur || 2.5) + 0.08);
      oscB.stop(t + (dur || 2.5) + 0.08);
    }

    _noise(when, dur, vol, freq, q) {
      if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q || 0.7;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(when);
      src.stop(when + dur + 0.05);
    }

    /* --- 交互音效 --- */
    ui() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._pluck(659.25, t, 0.06, 0.7, 0.72);
      this._noise(t, 0.035, 0.025, 2200, 0.8);
    }

    page() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.16, 0.07, 1650, 0.45);
      this._pluck(440 + Math.random() * 50, t + 0.05, 0.018, 0.8, 0.32);
    }

    openScroll() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.3, 0.09, 1100, 0.38);
      this._pluck(440, t + 0.04, 0.045, 1.5, 0.45);
      this._pluck(587.33, t + 0.16, 0.035, 1.7, 0.45);
    }

    closeScroll() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.24, 0.065, 760, 0.4);
    }

    wrong() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._pluck(146.83, t, 0.11, 0.65, 0.2);
      this._pluck(138.59, t + 0.08, 0.07, 0.55, 0.2);
    }

    correct() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._pluck(f, t + i * 0.105, 0.085, 2.0 + i * 0.3, 0.7));
      this._noise(t, 0.28, 0.04, 3000, 0.5);
    }

    stamp() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const c = this.ctx;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, t);
      osc.frequency.exponentialRampToValueAtTime(47, t + 0.2);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.35);
      this._noise(t, 0.17, 0.14, 370, 0.45);
      this._pluck(523.25, t + 0.14, 0.075, 2.0, 0.55);
      this._pluck(783.99, t + 0.23, 0.06, 2.3, 0.55);
    }

    complete() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66, 880.0, 1174.66];
      notes.forEach((f, i) => this._pluck(f, t + i * 0.16, 0.095, 3.2, 0.64));
      [0, 0.48, 0.96].forEach((d) => this._noise(t + d, 0.45, 0.05, 2800, 0.55));
    }

    celebrate() {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      // 集合时的上扬琶音与高音小铃：给十二年寒窗与六个春秋一个明亮的收束。
      const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1174.66];
      notes.forEach((f, i) => this._pluck(f, t + i * 0.14, 0.09, 3.4, 0.72));
      [0.06, 0.42, 0.78, 1.12].forEach((d) => this._noise(t + d, 0.36, 0.045, 2900, 0.58));
      [1318.51, 1567.98, 1760.0, 2093.0, 1567.98, 1975.53].forEach((f, i) => {
        this._pluck(f, t + 0.8 + i * 0.105, 0.032, 2.6, 0.86);
      });
      this._pluck(146.83, t, 0.12, 2.4, 0.34);
      this._pluck(220.0, t + 0.45, 0.09, 2.2, 0.4);
    }

    walk() {
      // 很轻的落地声，由主程序按步伐节奏调用
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.06, 0.021, 290, 0.5);
    }
  }

  window.BaminAudio = BaminAudio;
})();
