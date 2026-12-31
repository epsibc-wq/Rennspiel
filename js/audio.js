/* ============================================================
   RENNSPIEL — audio.js
   WebAudio: Motoren-Synthese (RPM→Oszillatoren + Filter),
   Reifen-Quieken, Crash, Wind, ambient+crowd Samples, Beeps.
   Master-Volume + Motor-Schalter aus Settings.
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp } = window.U;

  const Audio = {
    ctx: null, master: null, engineGain: null,
    engines: [],           // pro Auto: {osc1, osc2, filter, gain, noise}
    samples: {},
    ready: false,
    started: false,

    init() {
      if (this.ctx) return;
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { console.warn('WebAudio nicht verfügbar'); return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = (G.settings.volume / 100) * 0.9;
      this.master.connect(this.ctx.destination);
      this.ready = true;
      this.loadSamples();
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },

    setVolume(v) {
      if (this.master) this.master.gain.value = (v / 100) * 0.9;
    },

    loadSamples() {
      const names = ['skid', 'crash_small', 'crash_big', 'beep_lo', 'beep_hi', 'gear', 'handbrake', 'ambient_alpine', 'ambient_crowd', 'ambient_forest', 'cheer'];
      names.forEach(n => {
        const url = 'audio/' + n + '.ogg';
        fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(ab => {
          return new Promise((res, rej) => {
            const src = this.ctx.createBufferSource();
            this.ctx.decodeAudioData(ab, buf => res(buf), rej);
          });
        }).then(buf => { this.samples[n] = buf; }).catch(() => { });
      });
    },

    playSample(name, vol, rate) {
      if (!this.ready) return;
      const buf = this.samples[name];
      if (!buf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate || 1;
      const g = this.ctx.createGain();
      g.gain.value = vol != null ? vol : 0.8;
      src.connect(g); g.connect(this.master);
      src.start();
      return src;
    },

    /* ---------- Motor: 1 Stimmungs-Stack pro Auto ---------- */
    createEngine(voice) {
      if (!this.ready) return null;
      const ctx = this.ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 800;
      filter.Q.value = 2;
      // 2 Oszillatoren (Sägezahn + Rechteck, versetzt) → Motorbrummen
      const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth';
      const osc2 = ctx.createOscillator(); osc2.type = 'square';
      const oscGain2 = ctx.createGain(); oscGain2.gain.value = 0.35;
      osc1.connect(filter); osc2.connect(oscGain2); oscGain2.connect(filter);
      filter.connect(gain); gain.connect(this.master);
      // Rauschen (Lager/Ansauggeräusch)
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf; noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass'; noiseFilter.frequency.value = 300; noiseFilter.Q.value = 0.7;
      const noiseGain = ctx.createGain(); noiseGain.gain.value = 0.06;
      noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(gain);
      osc1.start(); osc2.start(); noise.start();
      const stack = { osc1, osc2, filter, gain, noiseGain, noiseFilter, voice: voice || 0 };
      this.engines.push(stack);
      return stack;
    },

    /* rpm01: 0..1, load: 0..1 (Last), dist: 0..1 (Lautstärke nach Distanz) */
    updateEngine(stack, rpm01, load, dist) {
      if (!stack || !this.ready) return;
      const t = this.ctx.currentTime;
      const base = 42 + rpm01 * 210;  // 42..252 Hz Grundfrequenz
      stack.osc1.frequency.setTargetAtTime(base, t, 0.03);
      stack.osc2.frequency.setTargetAtTime(base * 1.005 + 1.5, t, 0.03);
      stack.filter.frequency.setTargetAtTime(300 + rpm01 * 2600 + load * 900, t, 0.05);
      const vol = G.settings.engine ? clamp(dist, 0, 1) * (0.16 + load * 0.2) : 0;
      stack.gain.gain.setTargetAtTime(vol, t, 0.06);
      stack.noiseGain.gain.setTargetAtTime(G.settings.engine ? clamp(dist, 0, 1) * (0.02 + rpm01 * 0.05) : 0, t, 0.08);
    },

    stopEngine(stack) {
      if (!stack) return;
      try { stack.osc1.stop(); stack.osc2.stop(); stack.noise.stop(); } catch (e) { }
      this.engines = this.engines.filter(s => s !== stack);
    },

    /* ---------- Einmal-SFX (synthetisiert, falls Sample fehlt) ---------- */
    sfx(name, vol) {
      if (!this.ready) return;
      if (this.samples[name]) { this.playSample(name, vol); return; }
      // Fallback-Synth
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      if (name === 'boost') { o.type = 'sawtooth'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.3); g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.4); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.45); }
      else if (name === 'crash') { this.playSample('crash_big', vol != null ? vol : 0.9); }
      else if (name === 'skid') { this.playSample('skid', vol != null ? vol : 0.5); }
    },

    beep(hi) { this.playSample(hi ? 'beep_hi' : 'beep_lo', 0.7); },
    crash(big) { this.playSample(big ? 'crash_big' : 'crash_small', big ? 1 : 0.6); },
    cheer() { this.playSample('cheer', 0.8); },
    ambient(name) {
      if (!this.ready) return;
      const buf = this.samples[name];
      if (!buf) return;
      if (this._amb) { try { this._amb.stop(); } catch (e) { } }
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0.25;
      src.connect(g); g.connect(this.master);
      src.start();
      this._amb = src;
    },
    stopAmbient() { if (this._amb) { try { this._amb.stop(); } catch (e) { } this._amb = null; } },
  };

  G.Audio = Audio;
})();
