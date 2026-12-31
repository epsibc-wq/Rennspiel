/* ============================================================
   RENNSPIEL — util.js
   Mathe, RNG, Noise, Save/Profile, DOM-Helpers
   made by epsimc
   ============================================================ */
'use strict';

/* Globaler Fehler-Recorder (muss Frühestes sein) */
window.__errs = [];
window.addEventListener('error', e => { window.__errs.push((e.message || '?') + ' @ ' + (e.filename || '?').split('/').slice(-1)[0] + ':' + e.lineno); });
window.addEventListener('unhandledrejection', e => { window.__errs.push('promise: ' + (e.reason && e.reason.message || e.reason)); });

/* ---------- kleine Helfer ---------- */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

/* Winkeldifferenz auf (-PI, PI] */
function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/* ---------- Seeded RNG (mulberry32) ---------- */
function makeRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Value/Perlin-noise 2D (für prozedurale Texturen) ---------- */
function makeNoise2D(seed) {
  const rng = makeRNG(seed);
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y) => {
    switch (h & 7) {
      case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
      case 4: return x; case 5: return -x; case 6: return y; default: return -y;
    }
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return function (x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1];
    const ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return (lerp(x1, x2, v) + 1) * 0.5; // 0..1
  };
}

function fbm(noise, x, y, oct, lac, gain) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < (oct || 4); i++) {
    sum += amp * noise(x * freq, y * freq);
    norm += amp;
    amp *= (gain || 0.5);
    freq *= (lac || 2.0);
  }
  return sum / norm;
}

/* ---------- Formatierung ---------- */
function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(t).padStart(3, '0');
}
function fmtNum(n) { return (n || 0).toLocaleString('de-DE'); }

/* ---------- Profile / Save (localStorage) ---------- */
const SAVE_KEY = 'rennspiel.profile.v1';
const SET_KEY = 'rennspiel.settings.v1';

const DEFAULT_SETTINGS = {
  quality: 'hoch',        // niedrig | mittel | hoch
  reflect: true,           // planare Spiegelungen (nass/Eis)
  shadows: true,
  bloom: true,
  motionBlur: true,        // Geschwindigkeits Blur
  grading: 'kalt',         // kalt | warm | neutral | neon
  fogDensity: 55,          // 0..100
  fov: 68,
  volume: 70,              // Master 0..100
  engine: true,            // Motorsound
  shake: true,             // Kamera-Shake
  invertY: false,
  sensitivity: 100,
  showMinimap: true,
  units: 'kmh',
};

const DEFAULT_PROFILE = {
  name: 'Gast',
  credits: 0,
  wins: 0,
  races: 0,
  bestLaps: {},            // trackId -> ms
  ownedCars: ['start'],    // car ids
  selectedCar: 'start',
  helmet: '#ff6a00',
  suit: '#1b2awip'.replace('wip', '1e2'),
  totalDistance: 0,
  achievements: [],
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(SET_KEY);
    if (raw) return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
  } catch (e) { console.warn('settings load', e); }
  return Object.assign({}, DEFAULT_SETTINGS);
}
function saveSettings(s) {
  try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (e) { }
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = Object.assign({}, DEFAULT_PROFILE, JSON.parse(raw));
      if (!Array.isArray(p.ownedCars) || !p.ownedCars.length) p.ownedCars = ['start'];
      if (!p.bestLaps || typeof p.bestLaps !== 'object') p.bestLaps = {};
      return p;
    }
  } catch (e) { console.warn('profile load', e); }
  return Object.assign({}, DEFAULT_PROFILE, { ownedCars: ['start'] });
}
function saveProfile(p) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(p)); } catch (e) { }
}

/* ---------- DOM ---------- */
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function showScreen(id) {
  $$('.screen').forEach(s => { s.hidden = true; });
  const t = document.getElementById(id);
  if (t) t.hidden = false;
}
function anyScreenOpen(exceptId) {
  return $$('.screen').some(s => !s.hidden && s.id !== exceptId && s.id !== 'scr-boot');
}

/* ---------- Input-Geräte ---------- */
function isTouch() {
  return (navigator.maxTouchPoints || 0) > 0 && matchMedia('(pointer:coarse)').matches;
}

/* ---------- Globale Namespaces exportieren (Cross-Script sicher) ---------- */
window.U = {
  $, $$, clamp, lerp, smoothstep, TAU, angDiff,
  makeRNG, makeNoise2D, fbm,
  fmtTime, fmtNum, el, showScreen, anyScreenOpen, isTouch,
  loadSettings, saveSettings, loadProfile, saveProfile,
  DEFAULT_SETTINGS, DEFAULT_PROFILE,
};
window.G = window.G || {};
window.G.settings = loadSettings();
window.G.profile = loadProfile();
