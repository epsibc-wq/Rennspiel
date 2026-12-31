/* ============================================================
   RENNSPIEL — textures.js
   Prozedurale PBR-Texturen (Canvas) + Loader für gebundene Texturen
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { makeNoise2D, fbm, clamp } = window.U;

  const texCache = new Map();
  const loader = new THREE.TextureLoader();

  /* ---------- Canvas-Helfer ---------- */
  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  function toTexture(c, repeat, srgb) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }

  /* ---------- Prozedurale PBR-Sets: diff + normal + rough ---------- */
  /* opts: {size, base:[r,g,b], detail, scale, seed, rough, height, speckle} */
  function proceduralPBR(key, opts) {
    if (texCache.has(key)) return texCache.get(key);
    const size = opts.size || 512;
    const noise = makeNoise2D(opts.seed || 1);
    const scale = opts.scale || 6;
    const base = opts.base || [128, 128, 128];

    // Höhenfeld berechnen (für Normal + Roughness-Modulation)
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size * scale, v = y / size * scale;
        let n = fbm(noise, u, v, opts.oct || 5, 2.0, 0.55);
        // Rippen-/Körner-Anteil
        if (opts.speckle) {
          const s = noise(x * 0.9 + 31.7, y * 0.9 + 11.3);
          n = n * (1 - opts.speckle) + s * opts.speckle;
        }
        h[y * size + x] = n;
      }
    }

    // Albedo
    const cD = canvas(size), gD = cD.getContext('2d');
    const imgD = gD.createImageData(size, size);
    // Normal
    const cN = canvas(size), gN = cN.getContext('2d');
    const imgN = gN.createImageData(size, size);
    // Roughness
    const cR = canvas(size), gR = cR.getContext('2d');
    const imgR = gR.createImageData(size, size);

    const strength = opts.normalStrength != null ? opts.normalStrength : 2.0;
    const roughBase = opts.rough != null ? opts.rough : 0.8;
    const roughVar = opts.roughVar != null ? opts.roughVar : 0.25;
    const heightMix = opts.height != null ? opts.height : 0.6; // Albedo-an-Höhe binden

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const hv = h[i];
        // Nachbarn für Normal
        const xl = h[y * size + ((x - 1 + size) % size)];
        const xr = h[y * size + ((x + 1) % size)];
        const yu = h[((y - 1 + size) % size) * size + x];
        const yd = h[((y + 1) % size) * size + x];
        let nx = (xl - xr) * strength;
        let ny = (yu - yd) * strength;
        const nz = 1.0;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv; ny *= inv;
        const o = i * 4;
        // Albedo: Basisfarbe, modulariert von Höhe
        const shade = 1 - heightMix + heightMix * (0.55 + 0.45 * hv);
        imgD.data[o] = clamp(base[0] * shade, 0, 255);
        imgD.data[o + 1] = clamp(base[1] * shade, 0, 255);
        imgD.data[o + 2] = clamp(base[2] * shade, 0, 255);
        imgD.data[o + 3] = 255;
        // Normal (OpenGL-Richtung, +Y)
        imgN.data[o] = (nx * 0.5 + 0.5) * 255;
        imgN.data[o + 1] = (ny * 0.5 + 0.5) * 255;
        imgN.data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
        imgN.data[o + 3] = 255;
        // Roughness
        const r = clamp(roughBase + (hv - 0.5) * 2 * roughVar, 0.05, 1);
        const rv = r * 255;
        imgR.data[o] = imgR.data[o + 1] = imgR.data[o + 2] = rv;
        imgR.data[o + 3] = 255;
      }
    }
    gD.putImageData(imgD, 0, 0);
    gN.putImageData(imgN, 0, 0);
    gR.putImageData(imgR, 0, 0);

    const set = {
      map: toTexture(cD, null, true),
      normalMap: toTexture(cN, null, false),
      roughnessMap: toTexture(cR, null, false),
    };
    texCache.set(key, set);
    return set;
  }

  /* ---------- Gebundene Texturen aus /textures (PBR-Sets) ---------- */
  function loadedPBR(name) {
    const key = 'file:' + name;
    if (texCache.has(key)) return texCache.get(key);
    const base = 'textures/pbr/' + name;
    const set = {
      map: loader.load(base + '__diff.jpg'),
      normalMap: loader.load(base + '__nor_gl.jpg'),
      roughnessMap: loader.load(base + '__rough.jpg'),
    };
    set.map.encoding = THREE.sRGBEncoding;
    texCache.set(key, set);
    return set;
  }

  /* ---------- Strecken-Boden: Theme → Material-Set ---------- */
  const THEME_GROUND = {
    snow: () => proceduralPBR('g-snow', { size: 512, base: [225, 232, 240], scale: 8, seed: 7, rough: 0.55, roughVar: 0.3, normalStrength: 1.4, speckle: 0.15 }),
    ice: () => proceduralPBR('g-ice', { size: 512, base: [190, 215, 235], scale: 5, seed: 21, rough: 0.12, roughVar: 0.1, normalStrength: 0.6 }),
    asphalt: () => proceduralPBR('g-asphalt', { size: 512, base: [58, 58, 62], scale: 14, seed: 3, rough: 0.92, roughVar: 0.12, normalStrength: 2.4, speckle: 0.3 }),
    wet: () => proceduralPBR('g-wet', { size: 512, base: [34, 36, 42], scale: 10, seed: 5, rough: 0.18, roughVar: 0.15, normalStrength: 1.2 }),
    grass: () => proceduralPBR('g-grass', { size: 512, base: [74, 110, 52], scale: 12, seed: 11, rough: 0.95, roughVar: 0.1, normalStrength: 2.0 }),
    rock: () => proceduralPBR('g-rock', { size: 512, base: [110, 104, 98], scale: 9, seed: 13, rough: 0.9, roughVar: 0.2, normalStrength: 3.0 }),
    sand: () => proceduralPBR('g-sand', { size: 512, base: [196, 172, 128], scale: 10, seed: 17, rough: 0.95, roughVar: 0.1, normalStrength: 1.6 }),
    carbon: () => proceduralPBR('g-carbon', { size: 256, base: [26, 26, 30], scale: 24, seed: 23, rough: 0.4, roughVar: 0.2, normalStrength: 1.0 }),
  };

  function groundMaterial(theme, repeat) {
    const gen = THEME_GROUND[theme] || THEME_GROUND.asphalt;
    const set = gen();
    const mat = new THREE.MeshStandardMaterial({
      map: set.map,
      normalMap: set.normalMap,
      roughnessMap: set.roughnessMap,
      roughness: 1,
      metalness: 0.0,
      normalScale: new THREE.Vector2(1, 1),
    });
    // Repeat pro Instanz: Texturen klonen, damit repeat nicht global leakt
    if (repeat) {
      const clone = (t) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(repeat[0], repeat[1]); c.wrapS = c.wrapT = THREE.RepeatWrapping; return c; };
      mat.map = clone(set.map); mat.normalMap = clone(set.normalMap); mat.roughnessMap = clone(set.roughnessMap);
    }
    return mat;
  }

  /* ---------- Karosserie-Lack: PBR-Material mit Clearcoat ---------- */
  function paintMaterial(color, opts) {
    opts = opts || {};
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      metalness: opts.metalness != null ? opts.metalness : 0.65,
      roughness: opts.roughness != null ? opts.roughness : 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2,
    });
  }

  /* ---------- Carbon-Faser (prozedural, für Details) ---------- */
  function carbonMaterial() {
    const set = proceduralPBR('mat-carbon', { size: 256, base: [24, 24, 28], scale: 32, seed: 23, rough: 0.35, roughVar: 0.25, normalStrength: 1.2 });
    return new THREE.MeshPhysicalMaterial({
      map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
      roughness: 1, metalness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15,
    });
  }

  /* ----------reifen-Wand / Leitplanke-Textur ---------- */
  function barrierMaterial(color) {
    return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.85, metalness: 0.05 });
  }

  /* ---------- Himmel-Gradient (Vertex-Farbe, kein Texturen-Look) ---------- */
  function skyGradient(topColor, midColor, botColor) {
    const geo = new THREE.SphereGeometry(4000, 32, 24);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cTop = new THREE.Color(topColor), cMid = new THREE.Color(midColor), cBot = new THREE.Color(botColor);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 4000; // -1..1
      if (y >= 0) c.copy(cMid).lerp(cTop, Math.pow(y, 0.7));
      else c.copy(cMid).lerp(cBot, Math.pow(-y, 0.7));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    return new THREE.Mesh(geo, mat);
  }

  /* ---------- Aurora (für skandinavische Nachtstrecken) ---------- */
  function auroraMesh(seed) {
    const noise = makeNoise2D(seed || 99);
    const W = 256, H = 64;
    const c = canvas(W); c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let x = 0; x < W; x++) {
      const band = 0.5 + 0.35 * Math.sin(x / W * TAU * 2 + noise(x / W * 4, 0.3) * 3);
      for (let y = 0; y < H; y++) {
        const t = y / H;
        const a = clamp((1 - Math.abs(t - band) * 4) * (0.4 + 0.6 * noise(x / W * 8, t * 3)), 0, 1);
        const o = (y * W + x) * 4;
        img.data[o] = 40 * a; img.data[o + 1] = 255 * a; img.data[o + 2] = 170 * a;
        img.data[o + 3] = 255 * a * a;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6000, 900, 1, 1), mat);
    m.userData.tex = tex;
    return m;
  }

  G.TEX = {
    proceduralPBR, loadedPBR, groundMaterial, paintMaterial, carbonMaterial,
    barrierMaterial, skyGradient, auroraMesh, canvas, toTexture,
  };
  window.TEX = G.TEX;
})();
