/* RENNSPIEL — textures.js — prozedurale Canvas-Textur-Bibliothek (keine externen Assets) — made by epsimc */
'use strict';

const TEX = (() => {
  const cache = new Map();

  function tex(key, w, h, draw, opts) {
    opts = opts || {};
    if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    draw(c, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = opts.aniso || 4;
    if (opts.linear !== true) t.encoding = THREE.sRGBEncoding;
    cache.set(key, t);
    return t;
  }

  /* pixel-grain helper: value-noise over ImageData */
  function grain(c, w, h, fn) {
    const img = c.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = fn(x, y);
      d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o.length > 3 ? o[3] : 255;
    }
    c.putImageData(img, 0, 0);
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  const T = {};

  /* ---- asphalt: grain, patches, cracks, tire wear, edge lines, center dashes ---- */
  T.asphalt = (night) => tex('asphalt' + (night ? 1 : 0), 512, 512, (c, w, h) => {
    grain(c, w, h, (x, y) => {
      const n = (night ? 14 : 26) + Math.random() * 34;
      const patch = Math.sin(x * 0.05) * Math.cos(y * 0.043) * 6;
      return [n + patch, n + patch, n + 4 + patch];
    });
    // darker/lighter patches
    for (let i = 0; i < 26; i++) {
      c.globalAlpha = rnd(0.05, 0.16);
      c.fillStyle = Math.random() < 0.5 ? '#000' : '#5a5a60';
      c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(14, 70), rnd(8, 40), rnd(0, TAU), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // tire-wear bands (along driving direction = canvas Y)
    c.globalAlpha = 0.16; c.fillStyle = '#000';
    c.fillRect(w * 0.30, 0, w * 0.10, h); c.fillRect(w * 0.60, 0, w * 0.10, h);
    c.globalAlpha = 1;
    // cracks: random walks
    c.strokeStyle = 'rgba(10,10,12,0.55)'; c.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      let x = rnd(0, w), y = rnd(0, h);
      c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 26; s++) { x += rnd(-6, 6); y += rnd(2, 9); c.lineTo(x, y); }
      c.stroke();
    }
    // edge lines + center dashes
    c.fillStyle = night ? 'rgba(0,224,255,0.8)' : 'rgba(240,240,240,0.9)';
    c.fillRect(6, 0, 6, h); c.fillRect(w - 12, 0, 6, h);
    c.fillStyle = night ? 'rgba(255,45,120,0.85)' : 'rgba(255,205,60,0.85)';
    for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 4, y, 8, 68);
  }, { aniso: 8 });

  T.asphaltBump = () => tex('asphaltBump', 256, 256, (c, w, h) => {
    grain(c, w, h, () => { const n = 110 + Math.random() * 90; return [n, n, n]; });
    c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      let x = rnd(0, w), y = rnd(0, h);
      c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 20; s++) { x += rnd(-5, 5); y += rnd(2, 8); c.lineTo(x, y); }
      c.stroke();
    }
  }, { linear: true, aniso: 8 });

  /* ---- grass / ground ---- */
  T.grass = () => tex('grass', 256, 256, (c, w, h) => {
    grain(c, w, h, () => { const n = Math.random(); return [34 + n * 30, 84 + n * 46, 34 + n * 22]; });
    for (let i = 0; i < 900; i++) {
      c.globalAlpha = rnd(0.2, 0.6);
      c.fillStyle = Math.random() < 0.5 ? '#2c5c28' : '#4d8a3c';
      c.fillRect(rnd(0, w) | 0, rnd(0, h) | 0, 1, rnd(2, 4) | 0);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 10; i++) {
      c.globalAlpha = rnd(0.04, 0.09); c.fillStyle = Math.random() < 0.5 ? '#1e3c1a' : '#69a84f';
      c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(8, 30), rnd(6, 22), 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }, { aniso: 8 });

  /* ---- bark ---- */
  T.bark = () => tex('bark', 128, 256, (c, w, h) => {
    grain(c, w, h, (x, y) => {
      const s = Math.sin(x * 0.55 + Math.sin(y * 0.05) * 2.2) * 0.5 + 0.5;
      const n = 40 + s * 46 + Math.random() * 22;
      return [n * 0.9, n * 0.66, n * 0.44];
    });
    c.strokeStyle = 'rgba(20,12,6,0.5)'; c.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const x = rnd(0, w);
      c.beginPath(); c.moveTo(x, 0);
      for (let y = 0; y < h; y += 16) c.lineTo(x + rnd(-3, 3), y);
      c.stroke();
    }
  });

  /* ---- leaf cluster (opaque speckle, no alpha holes -> solid stylized canopy) ---- */
  T.leaf = () => tex('leaf', 256, 256, (c, w, h) => {
    c.fillStyle = '#1e4020'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      const x = rnd(0, w), y = rnd(0, h);
      const g = 70 + Math.random() * 110;
      c.fillStyle = 'rgba(' + (g * 0.42 | 0) + ',' + (g | 0) + ',' + (g * 0.38 | 0) + ',' + rnd(0.5, 1).toFixed(2) + ')';
      c.beginPath(); c.ellipse(x, y, rnd(3, 8), rnd(2, 4.5), rnd(0, TAU), 0, TAU); c.fill();
    }
    // dark gaps between leaves (shading, not transparency)
    for (let i = 0; i < 220; i++) {
      c.fillStyle = 'rgba(8,20,8,' + rnd(0.25, 0.6).toFixed(2) + ')';
      c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(2, 6), rnd(1.5, 4), 0, 0, TAU); c.fill();
    }
  });

  /* ---- rock ---- */
  T.rock = () => tex('rock', 256, 256, (c, w, h) => {
    grain(c, w, h, () => { const n = 70 + Math.random() * 60; return [n, n * 1.02, n * 1.08]; });
    c.strokeStyle = 'rgba(30,32,36,0.6)'; c.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      let x = rnd(0, w), y = rnd(0, h);
      c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 12; s++) { x += rnd(-9, 9); y += rnd(-9, 9); c.lineTo(x, y); }
      c.stroke();
    }
    for (let i = 0; i < 40; i++) {
      c.globalAlpha = rnd(0.1, 0.3); c.fillStyle = Math.random() < 0.5 ? '#3a3f46' : '#8b9096';
      c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(4, 18), rnd(3, 12), 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  });

  /* ---- night facade: panel grid + lit windows (albedo) ---- */
  T.facade = () => tex('facade', 128, 256, (c, w, h) => {
    c.fillStyle = '#14141d'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { c.globalAlpha = rnd(0.05, 0.2); c.fillStyle = Math.random() < 0.5 ? '#000' : '#2a2a38'; c.fillRect(rnd(0, w) | 0, rnd(0, h) | 0, 2, 2); }
    c.globalAlpha = 1;
    // panel seams
    c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2;
    for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    // dark glass windows
    for (let y = 6; y < h - 8; y += 32) for (let x = 6; x < w - 10; x += 20) {
      c.fillStyle = Math.random() < 0.5 ? '#05060c' : '#0b1220';
      c.fillRect(x, y, 12, 18);
    }
  });

  T.facadeWin = () => tex('facadeWin', 128, 256, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 8; y += 32) for (let x = 6; x < w - 10; x += 20) {
      const r = Math.random();
      if (r < 0.5) {
        c.fillStyle = r < 0.38 ? 'rgba(255,214,140,' + rnd(0.5, 1).toFixed(2) + ')' : 'rgba(0,224,255,' + rnd(0.5, 1).toFixed(2) + ')';
        c.fillRect(x, y, 12, 18);
      }
    }
  }, { linear: true });

  /* ---- concrete (stands, gate, walls) ---- */
  T.concrete = () => tex('concrete', 128, 128, (c, w, h) => {
    grain(c, w, h, () => { const n = 96 + Math.random() * 40; return [n, n, n * 1.04]; });
    c.strokeStyle = 'rgba(40,40,44,0.5)'; c.lineWidth = 1;
    for (let i = 0; i < 8; i++) { const y = rnd(0, h); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + rnd(-4, 4)); c.stroke(); }
  });

  /* ---- Innenraum: Leder (Korn + Doppelnaht) ---- */
  T.leather = () => tex('leather', 256, 256, (c, w, h) => {
    c.fillStyle = '#191512'; c.fillRect(0, 0, w, h);
    // Zellular-Korn: zufällige Häutchen
    for (let i = 0; i < 2600; i++) {
      const x = rnd(0, w), y = rnd(0, h), r = rnd(1.5, 4);
      c.globalAlpha = rnd(0.05, 0.16);
      c.fillStyle = Math.random() < 0.5 ? '#000' : '#3a322b';
      c.beginPath(); c.ellipse(x, y, r, r * 0.7, rnd(0, 3.2), 0, TAU); c.fill();
    }
    // Doppelnaht: zwei gestrichelte Linien im Raster
    c.globalAlpha = 1; c.lineWidth = 1.4; c.setLineDash([4, 3]);
    c.strokeStyle = 'rgba(190,170,140,0.55)';
    for (const y of [40, 44, 212, 216]) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.setLineDash([]);
  });
  /* ---- Innenraum: InstrumentCluster (emissiv) ---- */
  T.dash = () => tex('dash', 256, 128, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const gauge = (cx, cy, r, col, label) => {
      c.strokeStyle = col; c.lineWidth = 3; c.globalAlpha = 0.9;
      c.beginPath(); c.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
      c.lineWidth = 1; c.globalAlpha = 0.5;
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * 0.75 + (Math.PI * 1.5) * i / 8;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
        c.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95); c.stroke();
      }
      c.globalAlpha = 1; c.fillStyle = col; c.font = 'bold 13px monospace'; c.textAlign = 'center';
      c.fillText(label, cx, cy + 4);
    };
    gauge(64, 64, 40, '#ff3355', 'km/h');
    gauge(192, 64, 40, '#33ff88', 'rpm');
    c.fillStyle = '#ffcc33'; c.globalAlpha = 0.8;
    for (let i = 0; i < 6; i++) c.fillRect(118 + (i % 3) * 8, 40 + ((i / 3) | 0) * 14, 5, 5);
    c.globalAlpha = 1;
  });
  /* ---- Wildblume (Alpha-Blätter) ---- */
  T.flower = () => tex('flower', 64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cols = ['#ffd23e', '#ff6fa5', '#ffffff', '#7fb2ff'];
    for (let f = 0; f < 4; f++) {
      const cx = 8 + f * 16, cy = 40;
      c.fillStyle = '#3f7d3a'; c.fillRect(cx - 1, cy, 2, 24);
      c.fillStyle = cols[f];
      for (let p = 0; p < 6; p++) {
        const a = p * TAU / 6;
        c.beginPath(); c.ellipse(cx + Math.cos(a) * 5, cy - 6 + Math.sin(a) * 5, 3.4, 2.2, a, 0, TAU); c.fill();
      }
      c.fillStyle = '#ffaa00'; c.beginPath(); c.arc(cx, cy - 6, 2.2, 0, TAU); c.fill();
    }
  });
  /* ---- tire tread ---- */
  T.tread = () => tex('tread', 128, 128, (c, w, h) => {
    c.fillStyle = '#101013'; c.fillRect(0, 0, w, h);
    // circumferential grooves (u = around circumference)
    c.fillStyle = 'rgba(0,0,0,0.85)';
    for (let y = 0; y < h; y += 10) c.fillRect(0, y, w, 3);
    // sidewall lettering dots + speckle
    for (let i = 0; i < 700; i++) { c.globalAlpha = rnd(0.1, 0.35); c.fillStyle = Math.random() < 0.5 ? '#000' : '#2e2e34'; c.fillRect(rnd(0, w) | 0, rnd(0, h) | 0, 1, 1); }
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(220,220,220,0.5)';
    for (let x = 4; x < w; x += 24) c.fillRect(x, 8, 10, 2);
  });

  /* ---- carbon weave ---- */
  T.carbon = () => tex('carbon', 64, 64, (c, w, h) => {
    c.fillStyle = '#0c0d10'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
      const odd = ((x + y) / 8) % 2;
      c.fillStyle = odd ? '#16181d' : '#0a0b0e';
      c.fillRect(x, y, 8, 8);
      c.fillStyle = odd ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)';
      c.fillRect(x, y, 8, 3);
    }
  });

  /* ---- car side decal sheet (number roundel + stripes + wordmark) ---- */
  T.decal = (num, accent) => tex('decal' + num + accent, 512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    // speed stripes
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.save(); c.translate(w * 0.62, h * 0.5); c.rotate(-0.18);
    c.fillRect(-140, -h, 26, h * 2); c.fillRect(-100, -h, 10, h * 2);
    c.restore();
    // roundel
    c.fillStyle = 'rgba(10,10,14,0.92)';
    c.beginPath(); c.arc(w * 0.28, h * 0.5, 74, 0, TAU); c.fill();
    c.strokeStyle = accent; c.lineWidth = 6;
    c.beginPath(); c.arc(w * 0.28, h * 0.5, 74, 0, TAU); c.stroke();
    c.fillStyle = '#f4f6ff'; c.font = '900 92px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(num), w * 0.28, h * 0.52);
    // wordmark
    c.fillStyle = accent; c.font = 'italic 900 34px Arial';
    c.textAlign = 'left';
    c.fillText('made by epsimc', w * 0.40, h * 0.86);
  });

  /* ---- sponsor banner strip ---- */
  T.banner = (i) => tex('banner' + i, 512, 64, (c, w, h) => {
    const pal = [['#0b0d16', '#00e0ff'], ['#160b10', '#ff2d78'], ['#0d140b', '#3dff8c'], ['#101010', '#ffc23d']][i % 4];
    c.fillStyle = pal[0]; c.fillRect(0, 0, w, h);
    // checker ends
    for (let x = 0; x < 5; x++) for (let y = 0; y < 2; y++) {
      c.fillStyle = (x + y) % 2 ? pal[1] : '#f2f2f2';
      c.fillRect(x * 12, y * 32, 12, 32);
      c.fillRect(w - 60 + x * 12, y * 32, 12, 32);
    }
    c.fillStyle = pal[1]; c.font = 'italic 900 40px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = pal[1]; c.shadowBlur = 10;
    const words = ['RENNSPIEL', 'EPSIMC', 'GT ARENA', '250 km/h'];
    c.fillText(words[i % 4], w / 2, h / 2 + 2);
    c.shadowBlur = 0;
  });

  /* ---- soft cloud blob (sky) ---- */
  T.cloud = () => tex('cloud', 256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = rnd(w * 0.15, w * 0.85), y = rnd(h * 0.35, h * 0.7), r = rnd(10, 34);
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  });

  /* ---- contact-shadow blob under cars ---- */
  T.shadowBlob = () => tex('shadowBlob', 128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.7, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, { linear: true });

  /* ---- paint flake roughness variation ---- */
  T.flake = () => tex('flake', 128, 128, (c, w, h) => {
    grain(c, w, h, () => { const n = 40 + Math.random() * 60; return [n, n, n]; });
  }, { linear: true });

  return T;
})();