/* RENNSPIEL — util.js — helpers, save, audio — made by epsimc */
'use strict';
var G = window.G = window.G || {};
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const TAU = Math.PI * 2;
const normAng = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--:--.-';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor((ms % 1000) / 100);
  return m + ':' + String(s).padStart(2, '0') + '.' + String(t).padStart(2, '0');
}
function fmtCredits(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

/* ---------------- save / profile ---------------- */
const SAVE_KEY = '***';
G.defaultSettings = {
  quality: 'hoch', reflect: true, fog: true, fogDensity: 100, bloom: true,
  blur: 55, grading: 'cinematic', shadows: true, fov: 72,
  botCount: 5, botSkill: 'fahrer', laps: 3, volume: 70, engine: true
};
G.defaultProfile = { name: '', credits: 0, owned: ['start'], car: 'start', wins: 0, races: 0, best: {}, cfg: {} };
G.settings = Object.assign({}, G.defaultSettings);
G.profile = Object.assign({}, G.defaultProfile);

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.settings) Object.assign(G.settings, d.settings);
    if (d.profile) {
      Object.assign(G.profile, d.profile);
      G.profile.owned = Array.isArray(d.profile.owned) && d.profile.owned.length ? d.profile.owned : ['start'];
      if (typeof G.CAR_TYPES !== 'undefined' && G.CAR_TYPES.length) {
        G.profile.owned = G.profile.owned.filter(id => G.CAR_TYPES.some(t => t.id === id));
        if (!G.profile.owned.length) G.profile.owned = [G.CAR_TYPES[0].id];
        if (!G.CAR_TYPES.some(t => t.id === G.profile.car)) G.profile.car = G.profile.owned[0];
      }
      G.profile.best = d.profile.best || {};
      G.profile.cfg = d.profile.cfg || {};
    }
  } catch (e) { console.warn('save load failed', e); }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ settings: G.settings, profile: G.profile })); }
  catch (e) { console.warn('save failed', e); }
}
/* Alte Fahrzeug-IDs (z.B. 'start') aus dem Profil entfernen — erst aufrufbar wenn G.CAR_TYPES existiert */
G.migrateProfile = function () {
  try {
    if (!G.CAR_TYPES || !G.CAR_TYPES.length) return;
    const have = id => G.CAR_TYPES.some(t => t.id === id);
    G.profile.owned = (Array.isArray(G.profile.owned) ? G.profile.owned : []).filter(have);
    if (!G.profile.owned.length) G.profile.owned = [G.CAR_TYPES[0].id];
    if (!have(G.profile.car)) G.profile.car = G.profile.owned[0];
    save();
  } catch (e) { console.warn('migrate failed', e); }
};
function defaultCarCfg() {
  return { hue: 195, accent: '#00e0ff', ride: 30, wheel: 100, spoiler: false, glow: false, glowHue: 300, glass: 55 };
}
function carCfgOf(typeId) {
  if (!G.profile.cfg[typeId]) G.profile.cfg[typeId] = defaultCarCfg();
  return G.profile.cfg[typeId];
}

/* ---------------- audio (WebAudio, keyless) ---------------- */
const AudioSys = {
  ctx: null, master: null, engineOsc: null, engineOsc2: null, engineGain: null, engineFilter: null,
  noiseBuf: null, squeakGain: null, started: false,
  init() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = G.settings.volume / 100 * 0.9;
      this.master.connect(this.ctx.destination);
      // noise buffer for skids / impacts
      const len = this.ctx.sampleRate * 1.0;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.started = true;
    } catch (e) { console.warn('audio init failed', e); }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setVolume() { if (this.master) this.master.gain.value = G.settings.volume / 100 * 0.9; },
  engineOn() {
    if (!this.started || !G.settings.engine) return;
    this.engineOff();
    const c = this.ctx;
    this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
    this.engineFilter = c.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 400;
    this.engineOsc = c.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 50;
    this.engineOsc2 = c.createOscillator(); this.engineOsc2.type = 'square'; this.engineOsc2.frequency.value = 25;
    const g2 = c.createGain(); g2.gain.value = 0.5;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(g2); g2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // skid noise channel
    this.squeakGain = c.createGain(); this.squeakGain.gain.value = 0;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
    src.connect(bp); bp.connect(this.squeakGain); this.squeakGain.connect(this.master); src.start();
    this._skidFilter = bp;
  },
  engineOff() {
    try { if (this.engineOsc) { this.engineOsc.stop(); this.engineOsc2.stop(); } } catch (e) {}
    this.engineOsc = this.engineOsc2 = this.engineGain = this.squeakGain = null;
  },
  engineUpdate(rpm01, load) {
    if (!this.engineOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 42 + rpm01 * 190;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 0.503, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(240 + rpm01 * 2600 + load * 500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.05 + rpm01 * 0.13, t, 0.1);
  },
  skid(level) {
    if (!this.squeakGain || !this.ctx) return;
    this.squeakGain.gain.setTargetAtTime(clamp(level, 0, 1) * 0.16, this.ctx.currentTime, 0.05);
    if (this._skidFilter) this._skidFilter.frequency.setTargetAtTime(600 + level * 1400, this.ctx.currentTime, 0.05);
  },
  beep(freq, dur, type, vol) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((vol || 0.2), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + (dur || 0.15));
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + (dur || 0.15) + 0.05);
  },
  impact(strength) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300 + strength * 500;
    const g = c.createGain();
    g.gain.setValueAtTime(clamp(strength, 0.1, 1) * 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + 0.3);
  },
  countdown(final) { this.beep(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.25); }
};

/* ---------------- toast ---------------- */
let _toastTimer = null;
function toast(msg, ms) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.hidden = true; }, ms || 2600);
}