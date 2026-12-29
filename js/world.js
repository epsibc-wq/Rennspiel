/* RENNSPIEL — world.js — renderer, sky, postfx, planar reflection, tracks, instancing — made by epsimc */
'use strict';

/* ---------------- track definitions ---------------- */
G.TRACKS = [
  {
    id: 'sonnenring', name: 'SONNENABFAHRT', theme: 'day', width: 18, baseLap: 30000, groundTex: 'EU43lef2.jpg', groundTint: '#a9bf8a', hills: ['#a9bfe0', '#6f8fb8', '#4c8a4a'],
    desc: 'Bergabfahrt als echte Rundstrecke: Zielgerade auf 88 m, Serpentinen talwärts, Haarnadel, Schikane, Talschikane, Gegenaufstieg.',
    pts: [[-60, -200, 88], [-60, -90, 84], [-110, -20, 74], [-170, 40, 62], [-150, 120, 52], [-80, 160, 42], [-10, 140, 32], [30, 90, 24], [10, 30, 18], [60, -30, 12], [130, -60, 6], [190, -110, 0], [150, -180, 0], [60, -210, 0], [-20, -230, 4], [-90, -240, 20], [-160, -220, 44], [-140, -160, 66], [-90, -140, 80]]
  },
  {
    id: 'neonschleife', name: 'NEON-SCHLEIFE', theme: 'night', width: 14, baseLap: 33000, groundTex: 'EU43stp2.jpg', groundTint: '#4a4a5e', hills: ['#2a2a4a', '#1a1a2e', '#0d0d16'],
    desc: 'Enger Stadt-Loop mit Neon-Haarnadel, Schikane und langem Links-Schwung — neue Topologie, neue Rhythmen.',
    pts: [[-240, 0, 0], [-240, 90, 0], [-190, 160, 0], [-110, 190, 0], [-30, 170, 0], [20, 110, 0], [90, 150, 0], [170, 130, 0], [220, 60, 0], [200, -20, 0], [140, -60, 0], [160, -140, 0], [90, -190, 0], [0, -200, 0], [-90, -180, 0], [-170, -140, 0], [-220, -80, 0]]
  },
  {
    id: 'alpenjaeger', name: 'ALPENJÄGER', theme: 'dusk', width: 13, baseLap: 36000, groundTex: 'EU43brk2.jpg', groundTint: '#8a9a6a', hills: ['#7a5aa0', '#5a3a6a', '#3a2440'],
    desc: 'Bergpass-Strecke mit echtem Höhenprofil: Aufstieg, Gratgerade, Haarnadel-Abfahrt bei Sonnenuntergang.',
    pts: [[-250, -20, 0], [-180, -90, 12], [-90, -140, 30], [0, -160, 50], [80, -130, 66], [150, -70, 72], [200, 0, 64], [230, 80, 44], [170, 140, 22], [90, 170, 6], [10, 150, 0], [-70, 170, 0], [-150, 140, 0], [-220, 80, 0]]
  }
];

const THEMES = {
  day: {
    skyTop: '#1d5fc4', skyHor: '#a9ccf2', skyLow: '#7fa3c8', fog: '#bfd5ef', fogMul: 1.0,
    ground: '#3f7d3a', sunColor: '#fff3e0', sunIntensity: 1.15, hemiSky: '#bcd8ff', hemiGround: '#3a5d33', hemiIntensity: 0.55,
    sunPos: [180, 260, 120], roadRough: 0.85, roadMetal: 0.05, reflStrength: 0.06, stars: 0,
    barrier: '#dfe4ea', barrierEmissive: '#000000', grade: { sh: [0.98, 1.0, 1.06], hi: [1.04, 1.0, 0.96], sat: 1.12, vig: 0.22 }
  },
  night: {
    skyTop: '#030210', skyHor: '#1b0f38', skyLow: '#0a0518', fog: '#0b0718', fogMul: 2.6,
    ground: '#0d0d16', sunColor: '#8fb4ff', sunIntensity: 0.25, hemiSky: '#2a2050', hemiGround: '#0a0a12', hemiIntensity: 0.5,
    sunPos: [-140, 220, -160], roadRough: 0.16, roadMetal: 0.6, reflStrength: 0.6, stars: 900,
    barrier: '#1a1a2e', barrierEmissive: '#ff2d78', grade: { sh: [0.9, 0.95, 1.18], hi: [1.1, 0.98, 1.05], sat: 1.18, vig: 0.34 }
  },
  dusk: {
    skyTop: '#2b1a4d', skyHor: '#ff8a45', skyLow: '#3a2440', fog: '#54304a', fogMul: 1.7,
    ground: '#46583a', sunColor: '#ffb070', sunIntensity: 0.95, hemiSky: '#7a5aa0', hemiGround: '#2e3a26', hemiIntensity: 0.5,
    sunPos: [-260, 90, -60], roadRough: 0.6, roadMetal: 0.15, reflStrength: 0.28, stars: 220,
    barrier: '#e8e0d0', barrierEmissive: '#000000', grade: { sh: [0.95, 0.96, 1.1], hi: [1.12, 1.0, 0.9], sat: 1.1, vig: 0.26 }
  }
};

/* ---------------- world ---------------- */
const World = {
  renderer: null, scene: null, camera: null, sun: null, hemi: null,
  trackGroup: null, trackData: null, currentTrackId: null,
  roadMat: null, reflRT: null, reflCam: null, reflFlag: { value: 0 }, reflMat4: new THREE.Matrix4(),
  envTex: null, skyTex: null,
  post: null, w: 0, h: 0, pr: 1,
  camSpeed: 0, _lastCamPos: null,
  init(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.shadowMap.enabled = G.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(G.settings.fov, 1, 0.5, 4000);
    this.camera.position.set(0, 40, 90);
    this.trackGroup = new THREE.Group();
    this.scene.add(this.trackGroup);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.position.set(180, 260, 120);
    this.sun.shadow.camera.left = -320; this.sun.shadow.camera.right = 320;
    this.sun.shadow.camera.top = 320; this.sun.shadow.camera.bottom = -320;
    this.sun.shadow.camera.far = 900;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.castShadow = G.settings.shadows;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.post = PostFX; // Objekt-Literal, keine Klasse
    this.reflRT = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, format: THREE.RGBAFormat });
    this.reflCam = new THREE.PerspectiveCamera();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  },
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const q = G.settings.quality;
    this.pr = Math.min(window.devicePixelRatio || 1, q === 'hoch' ? 2 : q === 'mittel' ? 1.5 : 1);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.w = Math.floor(w * this.pr); this.h = Math.floor(h * this.pr);
    this.post.setSize(this.w, this.h);
    if (this.reflRT) { this.reflRT.setSize(Math.floor(this.w / 2), Math.floor(this.h / 2)); }
  },
  setFog() {
    if (!this.scene) return;
    const th = THEMES[this.themeKey || 'day'];
    const fogD = 0.0016 * th.fogMul * (G.settings.fogDensity / 100);
    this.scene.fog = G.settings.fog ? new THREE.FogExp2(new THREE.Color(th.fog), fogD) : null;
  },
  applyShadowSetting() {
    if (!this.renderer) return;
    this.renderer.shadowMap.enabled = G.settings.shadows;
    this.sun.castShadow = G.settings.shadows;
    this.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.needsUpdate = true; }); } });
  },

  /* ---------- sky / environment ---------- */
  buildSky(themeKey) {
    this.themeKey = themeKey;
    const th = THEMES[themeKey];
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, th.skyTop); g.addColorStop(0.52, th.skyHor); g.addColorStop(0.62, th.skyLow); g.addColorStop(1, th.skyLow);
    c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
    // stars
    if (th.stars > 0) {
      c.fillStyle = '#fff';
      for (let i = 0; i < th.stars; i++) {
        const x = Math.random() * 1024, y = Math.random() * 250;
        const a = Math.random() * 0.8 + 0.2;
        c.globalAlpha = a; c.fillRect(x, y, Math.random() < 0.1 ? 2 : 1, 1);
      }
      c.globalAlpha = 1;
    }
    // sun / moon glow
    const sx = 700, sy = 150;
    const rg = c.createRadialGradient(sx, sy, 4, sx, sy, 130);
    rg.addColorStop(0, th.sunColor); rg.addColorStop(0.12, th.sunColor); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rg; c.beginPath(); c.arc(sx, sy, 130, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = tex;
    this.scene.background = tex;
    // PMREM environment for PBR reflections on car paint
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const rt = pmrem.fromEquirectangular(tex);
      if (this.envTex) this.envTex.dispose();
      this.envTex = rt.texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch (e) { console.warn('pmrem failed', e); }
    // fog + lights
    this.setFog();
    this.sun.color.set(th.sunColor); this.sun.intensity = th.sunIntensity;
    this.sun.position.set(th.sunPos[0], th.sunPos[1], th.sunPos[2]);
    this.hemi.color.set(th.hemiSky); this.hemi.groundColor.set(th.hemiGround); this.hemi.intensity = th.hemiIntensity;
  },

  /* ---------- track ---------- */
  buildTrack(trackId) {
    const def = G.TRACKS.find(t => t.id === trackId) || G.TRACKS[0];
    this.currentTrackId = def.id;
    // clear old
    while (this.trackGroup.children.length) {
      const o = this.trackGroup.children.pop();
      o.traverse?.(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { const ms = Array.isArray(m.material) ? m.material : [m.material]; ms.forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); } });
    }
    this.buildSky(def.theme);
    const th = THEMES[def.theme];
    const data = this.buildTrackData(def);
    this.trackData = data;
    const grp = this.trackGroup;

    /* ground */
    const gTint = def.groundTint || th.ground;
    const gMat = new THREE.MeshStandardMaterial({ color: gTint, roughness: 1, metalness: 0 });
    if (def.groundTex) {
      const gt = new THREE.TextureLoader().load('textures/' + def.groundTex);
      gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.encoding = THREE.sRGBEncoding;
      const ext = Math.max(data.bbox.max.x - data.bbox.min.x, data.bbox.max.z - data.bbox.min.z);
      const rep = clamp(Math.round(ext / 26), 8, 160);
      gt.repeat.set(rep, rep);
      gMat.map = gt;
    }
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1800, 48),
      gMat
    );
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08;
    ground.receiveShadow = true;
    ground.name = 'ground';
    grp.add(ground);

    /* road */
    const roadTex = this.makeRoadTexture(def, th);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadTex, roughness: th.roadRough, metalness: th.roadMetal,
      envMapIntensity: th.reflStrength > 0.3 ? 1.4 : 0.7
    });
    this.injectReflection(this.roadMat);
    const road = new THREE.Mesh(this.makeRoadGeometry(data), this.roadMat);
    road.receiveShadow = true;
    road.name = 'road';
    grp.add(road);

    /* start line */
    const startTex = this.makeCheckerTexture();
    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(def.width, 6),
      new THREE.MeshStandardMaterial({ map: startTex, roughness: 0.6 })
    );
    startLine.rotation.x = -Math.PI / 2;
    const s0 = data.at(0);
    startLine.position.set(s0.x, (s0.y || 0) + 0.02, s0.z);
    startLine.rotation.order = 'YXZ';
    startLine.rotation.y = Math.atan2(s0.tx, s0.tz);
    startLine.rotation.x = -Math.atan(s0.pitch || 0);
    grp.add(startLine);

    /* barriers + curbs (instanced) */
    this.buildBarriers(grp, data, th, def);
    /* scenery by theme */
    this.buildLandscape(grp, data, def, def.theme === 'night');
    this.buildGate(grp, data);
    this.buildMountainBed(grp, data, def);
    return data;
  },

  /* Berge bilden den Weg: erhöhten Strecken bekommt einen massiven Bergkörper —
     Böschung unter der Fahrbahn + Felswände als Schlucht, damit nirgends Leere/„drin fahren" */
  buildMountainBed(grp, data, def) {
    let maxY = 0;
    for (const p of data.P) maxY = Math.max(maxY, p.y || 0);
    if (maxY < 3) return;
    const hw = data.halfW;
    const st = new THREE.TextureLoader().load('textures/' + (def.groundTex || 'EU43stp1.jpg'));
    st.wrapS = st.wrapT = THREE.RepeatWrapping; st.encoding = THREE.sRGBEncoding;
    const rockMat = new THREE.MeshStandardMaterial({ color: def.map === 'winter' ? 0xbfcce0 : 0x8d9a86, map: st, roughness: 0.95, flatShading: true, side: THREE.DoubleSide, emissive: def.map === 'winter' ? 0x39465a : 0x2c3626, emissiveIntensity: 0.55 });
    st.repeat.set(1, 1); // UVs laufen schon 0..80 entlang der Strecke
    const mk = (oBot, yBot, oTop, yTop) => {
      const pos = [], uvs = [];
      const step = 2;
      for (let i = 0; i < data.N; i += step) {
        const j = (i + step) % data.N;
        const a = data.P[i], b = data.P[j], ta = data.T[i], tb = data.T[j];
        const ax = a.x - ta.z * oBot, az = a.z + ta.x * oBot, bx = b.x - tb.z * oBot, bz = b.z + tb.x * oBot;
        const cx = a.x - ta.z * oTop, cz = a.z + ta.x * oTop, dx = b.x - tb.z * oTop, dz = b.z + tb.x * oTop;
        const ay = (a.y || 0) + yBot, by = (b.y || 0) + yBot, cy = (a.y || 0) + yTop, dy = (b.y || 0) + yTop;
        const u0 = i / data.N * 80, u1 = (i + step) / data.N * 80;
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, cx, cy, cz, bx, by, bz, dx, dy, dz);
        uvs.push(u0, 0, u1, 0, u0, 1, u0, 1, u1, 0, u1, 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, rockMat);
      m.frustumCulled = false;
      grp.add(m);
    };
    for (const s of [1, -1]) {
      mk(s * (hw + 2.4), -45, s * (hw + 2.4), 0.25);          // Böschung bis unter die Fahrbahn
      mk(s * (hw + 2.4), 0.0, s * (hw + 9.5), 6.5);            // Schlucht-Wand nach außen geneigt
      mk(s * (hw + 9.5), 6.5, s * (hw + 26), 2.0);              // Wall abfallend nach außen
    }
  },

  buildTrackData(def) {
    const pts = def.pts.map(p => new THREE.Vector3(p[0], p[2] || 0, p[1]));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    const len = curve.getLength();
    const N = clamp(Math.round(len / 2.2), 240, 2600);
    const P = [], T = [], S = [], K = [];
    for (let i = 0; i < N; i++) P.push(curve.getPointAt(i / N));
    // tangents via central difference (wrap)
    for (let i = 0; i < N; i++) {
      const a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
      const t = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
      T.push(t);
    }
    // cumulative arc length + curvature (smoothed)
    let acc = 0;
    for (let i = 0; i < N; i++) {
      S.push(acc);
      if (i > 0) acc += P[i].distanceTo(P[i - 1]);
    }
    const total = acc + P[N - 1].distanceTo(P[0]);
    const rawK = new Array(N);
    for (let i = 0; i < N; i++) {
      const t0 = T[(i - 1 + N) % N], t1 = T[(i + 1) % N];
      const ang = Math.abs(normAng(Math.atan2(t1.x, t1.z) - Math.atan2(t0.x, t0.z)));
      const ds = Math.max(0.5, P[(i + 1) % N].distanceTo(P[(i - 1 + N) % N]));
      rawK[i] = ang / ds;
    }
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = -3; j <= 3; j++) s += rawK[(i + j + N) % N];
      K.push(s / 7);
    }
    // spatial hash for distance queries
    const grid = new Map();
    const cell = 24;
    for (let i = 0; i < N; i++) {
      const k = Math.floor(P[i].x / cell) + ',' + Math.floor(P[i].z / cell);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    }
    const at = (s) => {
      s = ((s % total) + total) % total;
      // binary search in S
      let lo = 0, hi = N - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (S[mid] <= s) lo = mid; else hi = mid - 1; }
      const i = lo, j = (i + 1) % N;
      const s0 = S[i], s1 = i + 1 < N ? S[i + 1] : total;
      const f = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
      const x = lerp(P[i].x, P[j].x, f), z = lerp(P[i].z, P[j].z, f);
      const y = lerp(P[i].y, P[j].y, f);
      const d2 = Math.max(0.5, Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z));
      const pitch = (P[j].y - P[i].y) / d2;
      const t = new THREE.Vector3(lerp(T[i].x, T[j].x, f), 0, lerp(T[i].z, T[j].z, f)).normalize();
      return { x, z, y, pitch, tx: t.x, tz: t.z, i, idx: i, s };
    };
    const distToTrack = (x, z) => {
      const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      let best = 1e9;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const l = grid.get((gx + ox) + ',' + (gz + oz));
        if (!l) continue;
        for (const i of l) {
          const dx = P[i].x - x, dz = P[i].z - z;
          const d = dx * dx + dz * dz;
          if (d < best) best = d;
        }
      }
      return best > 1e8 ? 999 : Math.sqrt(best);
    };
    const bbox = new THREE.Box3();
    P.forEach(p => bbox.expandByPoint(p));
    return { def, N, P, T, S, K, total, at, distToTrack, grid, bbox, halfW: def.width / 2 };
  },

  makeRoadTexture(def, th) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    const night = th === THEMES.night;
    c.fillStyle = night ? '#15151d' : '#26262b';
    c.fillRect(0, 0, 256, 256);
    // asphalt noise
    for (let i = 0; i < 2600; i++) {
      const v = Math.random();
      c.fillStyle = 'rgba(' + (v * 40 + 20 | 0) + ',' + (v * 40 + 20 | 0) + ',' + (v * 46 + 24 | 0) + ',' + (0.25 + Math.random() * 0.3) + ')';
      c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // edge lines
    c.fillStyle = night ? 'rgba(0,224,255,0.75)' : 'rgba(240,240,240,0.85)';
    c.fillRect(6, 0, 5, 256); c.fillRect(245, 0, 5, 256);
    // center dashes
    c.fillStyle = 'rgba(255,210,60,0.8)';
    for (let y = 0; y < 256; y += 64) c.fillRect(125, y, 6, 34);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  },
  makeCheckerTexture() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32;
    const c = cv.getContext('2d');
    const n = 8;
    for (let x = 0; x < n; x++) for (let y = 0; y < 2; y++) {
      c.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
      c.fillRect(x * 128 / n, y * 16, 128 / n, 16);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  },

  makeRoadGeometry(data) {
    const { N, P, T } = data;
    const hw = data.halfW;
    const pos = new Float32Array(N * 2 * 3);
    const uv = new Float32Array(N * 2 * 2);
    const idx = [];
    for (let i = 0; i < N; i++) {
      const p = P[i], t = T[i];
      const nx = -t.z, nz = t.x; // right normal (t rotated -90°: (tz? ) ) — perp of (tx,tz) is (-tz,tx) or (tz,-tx); pick consistent
      const lx = p.x + nx * hw, lz = p.z + nz * hw;
      const rx = p.x - nx * hw, rz = p.z - nz * hw;
      pos[i * 6 + 0] = lx; pos[i * 6 + 1] = p.y; pos[i * 6 + 2] = lz;
      pos[i * 6 + 3] = rx; pos[i * 6 + 4] = p.y; pos[i * 6 + 5] = rz;
      const v = data.S[i] / 16;
      uv[i * 4 + 0] = 0; uv[i * 4 + 1] = v;
      uv[i * 4 + 2] = 1; uv[i * 4 + 3] = v;
      const a = i * 2, b = i * 2 + 1, c2 = ((i + 1) % N) * 2, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  },

  /* planar reflection injection into the road material */
  injectReflection(mat) {
    const self = this;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.tReflect = { value: null };
      shader.uniforms.textureMatrix = { value: self.reflMat4 };
      shader.uniforms.uReflectPass = self.reflFlag;
      shader.uniforms.uReflStrength = { value: THEMES[G.TRACKS.find(t => t.id === self.currentTrackId)?.theme || 'day'].reflStrength };
      shader.vertexShader = 'uniform mat4 textureMatrix;\nvarying vec4 vReflUv;\n' + shader.vertexShader
        .replace('#include <project_vertex>', '#include <project_vertex>\n vReflUv = textureMatrix * vec4( position, 1.0 );');
      shader.fragmentShader = 'uniform sampler2D tReflect;\nuniform float uReflectPass;\nuniform float uReflStrength;\nvarying vec4 vReflUv;\n' + shader.fragmentShader
        .replace('#include <output_fragment>', `
        {
          vec3 baseCol = outgoingLight;
          if (uReflectPass < 0.5 && uReflStrength > 0.001) {
            vec4 pr = vReflUv;
            vec2 ruv = pr.xy / max(pr.w, 0.0001);
            if (ruv.x >= 0.0 && ruv.x <= 1.0 && ruv.y >= 0.0 && ruv.y <= 1.0) {
              vec3 refl = texture2D(tReflect, ruv).rgb;
              vec3 vDir = normalize( vViewPosition );
              float fres = pow( 1.0 - abs( dot( normalize( vNormal ), vDir ) ), 3.0 );
              float mixf = clamp( uReflStrength * ( 0.25 + 0.75 * fres ) * 1.2, 0.0, 0.8 );
              outgoingLight = mix( baseCol, refl * ( 0.7 + 0.6 * fres ), mixf );
            }
          }
        }
        #include <output_fragment>`);
      mat.userData.shader = shader;
    };
    mat.customProgramCacheKey = () => 'rennspiel-reflect';
  },

  updateReflectionCamera() {
    if (!G.settings.reflect || !this.roadMat) return false;
    const cam = this.camera;
    const rc = this.reflCam;
    rc.fov = cam.fov; rc.aspect = cam.aspect; rc.near = cam.near; rc.far = cam.far;
    rc.updateProjectionMatrix();
    // mirror across y=0 plane
    rc.position.set(cam.position.x, -cam.position.y, cam.position.z);
    rc.up.set(0, -1, 0);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const target = cam.position.clone().addScaledVector(fwd, 30);
    target.y = -target.y;
    rc.lookAt(target);
    rc.updateMatrixWorld(true); // Camera.updateMatrixWorld refreshed matrixWorldInverse
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.reflMat4.copy(bias).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // hand RT to shader
    const sh = this.roadMat.userData.shader;
    if (sh) sh.uniforms.tReflect.value = this.reflRT.texture;
    return true;
  },

  /* ---------- instanced scenery ---------- */
  buildBarriers(grp, data, th, def) {
    const { N, P, T } = data;
    const hw = data.halfW;
    const q = G.settings.quality;
    const step = q === 'niedrig' ? 4 : q === 'mittel' ? 3 : 2;
    // barrier blocks
    const count = Math.floor(N / step) * 2;
    const geo = new THREE.BoxGeometry(0.6, 1.0, 2.6);
    const mat = new THREE.MeshStandardMaterial({
      color: th.barrier, roughness: 0.8, metalness: 0.1,
      emissive: new THREE.Color(th.barrierEmissive), emissiveIntensity: th.barrierEmissive === '#000000' ? 0 : 0.7
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let i = 0; i < N; i += step) {
      const p = P[i], t = T[i];
      const ang = Math.atan2(t.x, t.z);
      qt.setFromAxisAngle(up, ang);
      const nx = -t.z, nz = t.x;
      for (const side of [1, -1]) {
        ps.set(p.x + nx * (hw + 2.7) * side, 0.5 + p.y, p.z + nz * (hw + 2.7) * side);
        m.compose(ps, qt, sc);
        inst.setMatrixAt(n, m);
        // alternating curb color on inner edge
        inst.setColorAt(n, new THREE.Color((Math.floor(i / step) % 2) ? 0xcc2233 : 0xf2f2f2).multiplyScalar(side > 0 ? 1 : 0.92));
        n++;
      }
    }
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = false; inst.receiveShadow = true;
    grp.add(inst);
    // curbs on high-curvature sections
    const curbGeo = new THREE.BoxGeometry(1.6, 0.14, 2.4);
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const curbs = new THREE.InstancedMesh(curbGeo, curbMat, 400);
    let cn = 0;
    for (let i = 0; i < N && cn < 400; i++) {
      if (data.K[i] < 0.012) continue;
      const p = P[i], t = T[i];
      const ang = Math.atan2(t.x, t.z);
      qt.setFromAxisAngle(up, ang);
      const nx = -t.z, nz = t.x;
      for (const side of [1, -1]) {
        if (cn >= 400) break;
        ps.set(p.x + nx * (hw + 0.55) * side, 0.07 + p.y, p.z + nz * (hw + 0.55) * side);
        m.compose(ps, qt, sc);
        curbs.setMatrixAt(cn, m);
        curbs.setColorAt(cn, new THREE.Color((Math.floor(i / 2) % 2) ? 0xdd3344 : 0xf5f5f5));
        cn++;
      }
    }
    curbs.count = cn;
    curbs.instanceMatrix.needsUpdate = true;
    if (curbs.instanceColor) curbs.instanceColor.needsUpdate = true;
    grp.add(curbs);
    // W-beam guardrail outside the barriers (instanced rail + posts)
    const railGeo = new THREE.BoxGeometry(2.7, 0.34, 0.07);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.85, roughness: 0.35, envMapIntensity: 1.2 });
    const rails = new THREE.InstancedMesh(railGeo, railMat, count);
    const postGeo = new THREE.BoxGeometry(0.1, 0.95, 0.1);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6a6e76, metalness: 0.6, roughness: 0.5 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, count);
    let rn = 0, pn = 0;
    for (let i = 0; i < N; i += step) {
      const p = P[i], t = T[i];
      const rot = Math.atan2(-t.z, t.x); // rail length along the tangent
      qt.setFromAxisAngle(up, rot);
      const nx = -t.z, nz = t.x;
      for (const side of [1, -1]) {
        ps.set(p.x + nx * (hw + 4.6) * side, 0.62, p.z + nz * (hw + 4.6) * side);
        m.compose(ps, qt, sc); rails.setMatrixAt(rn++, m);
        if (((i / step) | 0) % 2 === 0) { ps.y = 0.45; m.compose(ps, qt, sc); posts.setMatrixAt(pn++, m); }
      }
    }
    rails.count = rn; posts.count = pn;
    rails.instanceMatrix.needsUpdate = true; posts.instanceMatrix.needsUpdate = true;
    grp.add(rails); grp.add(posts);
  },

  scatterPoints(data, count, minD, maxD, seedFn) {
    const out = [];
    let guard = count * 30;
    const bb = data.bbox;
    const x0 = bb.min.x - 60, x1 = bb.max.x + 60, z0 = bb.min.z - 60, z1 = bb.max.z + 60;
    while (out.length < count && guard-- > 0) {
      const x = rand(x0, x1), z = rand(z0, z1);
      const d = data.distToTrack(x, z);
      if (d < minD || d > maxD) continue;
      out.push({ x, z, d, r: seedFn ? seedFn() : Math.random() });
    }
    return out;
  },

  /* Wildblumen + Sträucher: gekreuzte Alpha-Flächen & flache Klumpen, instanced */
  addGroundCover(grp, data, kind) {
    const dry = kind === 'dry';
    const q = G.settings.quality;
    const n = q === 'niedrig' ? 90 : q === 'mittel' ? 220 : 360;
    const pts = this.scatterPoints(data, n, data.halfW + 3, 140);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), ps = new THREE.Vector3(), sc = new THREE.Vector3();
    if (!dry) {
    const flTex = TEX.flower();
    const flMat = new THREE.MeshStandardMaterial({ map: flTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
    const flGeo = new THREE.PlaneGeometry(1.0, 1.0);
    const fIM = new THREE.InstancedMesh(flGeo, flMat, Math.max(1, pts.length * 2));
    let fi = 0;
    pts.forEach(p => {
      for (let k = 0; k < 2; k++) {
        const s = 0.7 + p.r * 0.8;
        ps.set(p.x, s * 0.5, p.z);
        qt.setFromAxisAngle(up, p.r * TAU + k * Math.PI / 2);
        sc.set(s, s, s);
        m.compose(ps, qt, sc); fIM.setMatrixAt(fi++, m);
      }
    });
    fIM.count = fi; fIM.instanceMatrix.needsUpdate = true; grp.add(fIM);
    }
    const sPts = this.scatterPoints(data, Math.floor(pts.length * 0.6), data.halfW + 6, 220);
    const shGeo = new THREE.IcosahedronGeometry(0.5, 1);
    const shMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const sIM = new THREE.InstancedMesh(shGeo, shMat, Math.max(1, sPts.length));
    const col = new THREE.Color();
    sPts.forEach((p, i) => {
      const s = 0.8 + p.r * 1.6;
      ps.set(p.x, s * 0.28, p.z); sc.set(s, s * 0.62, s);
      qt.setFromAxisAngle(up, p.r * TAU);
      m.compose(ps, qt, sc); sIM.setMatrixAt(i, m);
      col.setHSL(dry ? 0.10 + p.r * 0.05 : kind === 'dusk' ? 0.24 + p.r * 0.06 : 0.28 + p.r * 0.08, dry ? 0.32 : 0.45, 0.28 + p.r * 0.12);
      sIM.setColorAt(i, col);
    });
    sIM.count = sPts.length; sIM.instanceMatrix.needsUpdate = true;
    if (sIM.instanceColor) sIM.instanceColor.needsUpdate = true;
    grp.add(sIM);
  },
  buildDayScenery(grp, data) {
    const q = G.settings.quality;
    const nTrees = q === 'niedrig' ? 120 : q === 'mittel' ? 260 : 420;
    const pts = this.scatterPoints(data, nTrees, data.halfW + 10, 320);
    this.addTrees(grp, pts, false);
    this.addGroundCover(grp, data, 'day');
    // grandstands with crowd dots on two straights
    this.buildGrandstands(grp, data);
  },
  buildGrandstands(grp, data) {
    const q = G.settings.quality;
    const nRows = q === 'niedrig' ? 2 : 4;
    const stands = [];
    // pick 2 low-curvature regions
    const cands = [];
    for (let i = 0; i < data.N; i += 7) if (data.K[i] < 0.006) cands.push(i);
    if (cands.length >= 4) {
      stands.push(cands[Math.floor(cands.length * 0.25)], cands[Math.floor(cands.length * 0.75)]);
    } else stands.push(0, Math.floor(data.N / 2));
    const standMat = new THREE.MeshStandardMaterial({ color: 0x556070, roughness: 0.9 });
    const crowdGeo = new THREE.BoxGeometry(0.55, 0.9, 0.55);
    const crowdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const crowdCount = stands.length * nRows * 40;
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdCount);
    let ci = 0;
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), ps = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
    stands.forEach(si => {
      const i = si % data.N;
      const p = data.P[i], t = data.T[i];
      const ang = Math.atan2(t.x, t.z);
      qt.setFromAxisAngle(up, ang);
      const nx = -t.z, nz = t.x;
      for (let row = 0; row < nRows; row++) {
        const off = (data.halfW + 7 + row * 3);
        // stand box
        const stand = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2 + row * 1.1, 3), standMat);
        stand.position.set(p.x + nx * off, (1.2 + row * 1.1) / 2, p.z + nz * off);
        stand.rotation.y = ang;
        grp.add(stand);
        for (let k = 0; k < 40 && ci < crowdCount; k++) {
          const along = (k - 20) * 0.62;
          ps.set(p.x + nx * off + t.x * along, 1.2 + row * 1.1 + 0.75, p.z + nz * off + t.z * along);
          m.compose(ps, qt, sc); crowd.setMatrixAt(ci, m);
          crowd.setColorAt(ci, new THREE.Color().setHSL(Math.random(), 0.65, 0.55));
          ci++;
        }
      }
    });
    crowd.count = ci;
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    grp.add(crowd);
  },

  buildNightScenery(grp, data) {
    const q = G.settings.quality;
    const nB = q === 'niedrig' ? 50 : q === 'mittel' ? 110 : 190;
    const pts = this.scatterPoints(data, nB, data.halfW + 16, 380);
    // window texture
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#0a0a14'; c.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 124; y += 10) for (let x = 4; x < 60; x += 12) {
      if (Math.random() < 0.55) {
        c.fillStyle = Math.random() < 0.75 ? 'rgba(255,214,140,' + (0.5 + Math.random() * 0.5) + ')' : 'rgba(0,224,255,' + (0.5 + Math.random() * 0.5) + ')';
        c.fillRect(x, y, 7, 6);
      }
    }
    const winTex = new THREE.CanvasTexture(cv);
    winTex.encoding = THREE.sRGBEncoding;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x11111c, roughness: 0.85, metalness: 0.2, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 1.15 });
    const bld = new THREE.InstancedMesh(bGeo, bMat, pts.length);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), ps = new THREE.Vector3(), sc = new THREE.Vector3();
    pts.forEach((p, i) => {
      const w = 8 + p.r * 14, h = 18 + ((p.r * 7919) % 1) * 70, d = 8 + ((p.r * 104729) % 1) * 14;
      ps.set(p.x, h / 2, p.z); sc.set(w, h, d); qt.setFromAxisAngle(up, ((p.r * 31) % 1) * 0.6);
      m.compose(ps, qt, sc); bld.setMatrixAt(i, m);
    });
    bld.instanceMatrix.needsUpdate = true;
    grp.add(bld);
    // street lights + volumetric cones
    const nL = q === 'niedrig' ? 14 : 30;
    const lampPts = [];
    for (let i = 0; i < data.N; i += Math.floor(data.N / nL)) lampPts.push(i);
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 7, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x22222e, roughness: 0.6, metalness: 0.6 });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPts.length);
    const headGeo = new THREE.BoxGeometry(1.4, 0.3, 0.6);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 3.2 });
    const heads = new THREE.InstancedMesh(headGeo, headMat, lampPts.length);
    const coneGeo = new THREE.ConeGeometry(2.6, 7.5, 10, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.05 * (G.settings.fogDensity / 100 + 0.4), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, lampPts.length);
    lampPts.forEach((i, k) => {
      const p = data.P[i], t = data.T[i];
      const nx = -t.z, nz = t.x;
      const side = (k % 2) ? 1 : -1;
      const lx = p.x + nx * (data.halfW + 3.2) * side, lz = p.z + nz * (data.halfW + 3.2) * side;
      ps.set(lx, 3.5, lz); sc.set(1, 1, 1); qt.setFromAxisAngle(up, 0);
      m.compose(ps, qt, sc); poles.setMatrixAt(k, m);
      ps.set(lx, 7.1, lz); m.compose(ps, qt, sc); heads.setMatrixAt(k, m);
      ps.set(lx, 3.4, lz); m.compose(ps, qt, sc); cones.setMatrixAt(k, m);
    });
    poles.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true; cones.instanceMatrix.needsUpdate = true;
    grp.add(poles); grp.add(heads); grp.add(cones);
    // neon billboards
    const words = ['RENNSPIEL', 'epsimc', 'NEON-SCHLEIFE', '250 km/h', 'SPEED', 'GT ARENA'];
    words.forEach((w, k) => {
      const i = Math.floor((k + 0.5) * data.N / words.length) % data.N;
      const p = data.P[i], t = data.T[i];
      const cv2 = document.createElement('canvas'); cv2.width = 512; cv2.height = 128;
      const c2 = cv2.getContext('2d');
      c2.fillStyle = 'rgba(0,0,0,0)'; c2.clearRect(0, 0, 512, 128);
      c2.font = '900 italic 64px Arial';
      const col = k % 2 ? '#00e0ff' : '#ff2d78';
      c2.shadowColor = col; c2.shadowBlur = 24;
      c2.fillStyle = col; c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.fillText(w, 256, 64); c2.fillText(w, 256, 64);
      const tex = new THREE.CanvasTexture(cv2); tex.encoding = THREE.sRGBEncoding;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), mat);
      const nx = -t.z, nz = t.x;
      const side = (k % 2) ? 1 : -1;
      plane.position.set(p.x + nx * (data.halfW + 9) * side, 6 + (k % 3) * 3, p.z + nz * (data.halfW + 9) * side);
      plane.rotation.y = Math.atan2(t.x, t.z) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      grp.add(plane);
    });
    // ground mist planes
    const mistTex = this.makeMistTexture();
    for (let k = 0; k < 8; k++) {
      const i = Math.floor(Math.random() * data.N);
      const p = data.P[i];
      const mat = new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.10 * (G.settings.fogDensity / 100), blending: THREE.AdditiveBlending, depthWrite: false });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat);
      pl.rotation.x = -Math.PI / 2;
      pl.position.set(p.x + rand(-30, 30), 0.4 + Math.random() * 1.5, p.z + rand(-30, 30));
      grp.add(pl);
    }
  },
  makeMistTexture() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(160,140,255,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    return t;
  },

  buildDuskScenery(grp, data) {
    const q = G.settings.quality;
    // far mountains
    const nM = q === 'niedrig' ? 14 : 30;
    const mGeo = new THREE.ConeGeometry(1, 1, 5);
    const mMat = new THREE.MeshStandardMaterial({ color: 0x3d4a5c, roughness: 1, flatShading: true });
    const mountains = new THREE.InstancedMesh(mGeo, mMat, nM);
    const snowGeo = new THREE.ConeGeometry(1, 1, 5);
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, roughness: 0.8, flatShading: true });
    const snow = new THREE.InstancedMesh(snowGeo, snowMat, nM);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), ps = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let k = 0; k < nM; k++) {
      const ang = (k / nM) * TAU + rand(-0.1, 0.1);
      const rad = rand(520, 950);
      const h = rand(90, 320), w = h * rand(0.9, 1.7);
      ps.set(Math.cos(ang) * rad, h / 2 - 12, Math.sin(ang) * rad);
      sc.set(w, h, w); qt.setFromAxisAngle(up, rand(0, TAU));
      m.compose(ps, qt, sc); mountains.setMatrixAt(k, m);
      const sh = h * 0.42;
      ps.set(Math.cos(ang) * rad, h - sh / 2 - 12 + sh * 0.02, Math.sin(ang) * rad);
      sc.set(w * 0.42, sh, w * 0.42);
      m.compose(ps, qt, sc); snow.setMatrixAt(k, m);
    }
    mountains.instanceMatrix.needsUpdate = true; snow.instanceMatrix.needsUpdate = true;
    grp.add(mountains); grp.add(snow);
    // trees near track
    const nT = q === 'niedrig' ? 90 : 220;
    const pts = this.scatterPoints(data, nT, data.halfW + 8, 260);
    this.addTrees(grp, pts, true);
    this.addGroundCover(grp, data, 'dusk');
    // rocks
    const nR = q === 'niedrig' ? 30 : 80;
    const rPts = this.scatterPoints(data, nR, data.halfW + 6, 300);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rPts.length);
    rPts.forEach((p, i) => {
      const s = 0.6 + p.r * 2.2;
      ps.set(p.x, s * 0.3, p.z); sc.set(s, s * 0.7, s); qt.setFromAxisAngle(up, p.r * TAU);
      m.compose(ps, qt, sc); rocks.setMatrixAt(i, m);
    });
    rocks.instanceMatrix.needsUpdate = true;
    grp.add(rocks);
  },

  buildGate(grp, data) {
    const s0 = data.at(0);
    const grpG = new THREE.Group();
    const ang = Math.atan2(s0.tx, s0.tz);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x22242e, metalness: 0.7, roughness: 0.4 });
    const hw = data.halfW + 2.2;
    const nx = -s0.tz, nz = s0.tx;
    for (const side of [1, -1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 9, 8), poleMat);
      pole.position.set(s0.x + nx * hw * side, 4.5, s0.z + nz * hw * side);
      grpG.add(pole);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(hw * 2 + 1, 1.6, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x0a0b12, emissive: 0x00e0ff, emissiveIntensity: 0.55 })
    );
    banner.position.set(s0.x, 8.6, s0.z);
    banner.rotation.y = ang;
    grpG.add(banner);
    // start lights (3 spheres, controlled by race)
    G.startLights = [];
    for (let k = 0; k < 3; k++) {
      const lm = new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x330000, emissiveIntensity: 1 });
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), lm);
      const off = (k - 1) * 2.2;
      light.position.set(s0.x + s0.tx * off, 7.4, s0.z + s0.tz * off);
      grpG.add(light);
      G.startLights.push(lm);
    }
    grp.add(grpG);
  },

  /* ---------- post processing ---------- */
  renderFrame(dt) {
    const camSpeedNow = this._lastCamPos ? this.camera.position.distanceTo(this._lastCamPos) / Math.max(dt, 0.001) : 0;
    this._lastCamPos = this.camera.position.clone();
    this.camSpeed = lerp(this.camSpeed, camSpeedNow, 0.2);
    const useRefl = G.settings.reflect && this.updateReflectionCamera();
    // reflection pass
    if (useRefl) {
      this.reflFlag.value = 1;
      this.renderer.setRenderTarget(this.reflRT);
      this.renderer.clear();
      const flat = ['road', 'ground'].map(n => this.trackGroup.getObjectByName(n));
      flat.forEach(o => { o.visible = false; });
      this.renderer.render(this.scene, this.reflCam);
      flat.forEach(o => { o.visible = true; });
      this.reflFlag.value = 0;
      const sh = this.roadMat.userData.shader;
      if (sh) sh.uniforms.tReflect.value = this.reflRT.texture;
    }
    this.post.render(dt, this.camSpeed);
  }
};

/* ---------------- PostFX: motion blur + bloom + color grading ---------------- */
const PostFX = {
  r: null, w: 1, h: 1,
  quadScene: null, quadCam: null, quadMesh: null,
  rtScene: null, rtMB: [null, null], mbIdx: 0, rtBright: null, rtBlurA: null, rtBlurB: null,
  matMotion: null, matBright: null, matBlur: null, matFinal: null,
  init(renderer) {
    this.r = renderer;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({
      uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag, depthTest: false, depthWrite: false
    });
    this.matMotion = mk(`
      uniform sampler2D tCurr; uniform float uAmount; varying vec2 vUv;
      void main(){
        vec2 d = vUv - vec2(0.5, 0.45);
        vec2 st = d * uAmount * smoothstep(0.12, 0.6, length(d)) * 0.012;
        vec4 c = vec4(0.0);
        for (int i = 0; i < 10; i++) c += texture2D(tCurr, vUv - st * float(i));
        gl_FragColor = c / 10.0;
      }`, { tCurr: { value: null }, uAmount: { value: 0 } });
    this.matBright = mk(`
      uniform sampler2D tDiff; uniform float uThresh; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tDiff, vUv).rgb;
        float l = dot(c, vec3(0.2126,0.7152,0.0722));
        float f = max(0.0, l - uThresh) / max(l, 0.0001);
        gl_FragColor = vec4(c * f, 1.0);
      }`, { tDiff: { value: null }, uThresh: { value: 0.85 } });
    this.matBlur = mk(`
      uniform sampler2D tDiff; uniform vec2 uDir; varying vec2 vUv;
      void main(){
        vec4 s = vec4(0.0);
        s += texture2D(tDiff, vUv) * 0.2270;
        s += texture2D(tDiff, vUv + uDir * 1.3846) * 0.3162;
        s += texture2D(tDiff, vUv - uDir * 1.3846) * 0.3162;
        s += texture2D(tDiff, vUv + uDir * 3.2307) * 0.0702;
        s += texture2D(tDiff, vUv - uDir * 3.2307) * 0.0702;
        gl_FragColor = s;
      }`, { tDiff: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.matFinal = mk(`
      uniform sampler2D tDiff; uniform sampler2D tBloom;
      uniform float uBloom; uniform float uExposure; uniform float uSat; uniform float uContrast; uniform float uVig;
      uniform vec3 uTintSh; uniform vec3 uTintHi;
      varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
      void main(){
        vec3 c = texture2D(tDiff, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
        c *= uExposure;
        float l = dot(c, vec3(0.2126,0.7152,0.0722));
        c *= mix(uTintSh, uTintHi, smoothstep(0.0, 0.65, l));
        c = mix(vec3(l), c, uSat);
        c = (c - 0.5) * uContrast + 0.5;
        vec2 d = vUv - 0.5;
        c *= clamp(1.0 - uVig * dot(d, d) * 2.4, 0.0, 1.0);
        c = aces(c);
        c = pow(max(c, 0.0), vec3(1.0/2.2));
        gl_FragColor = vec4(c, 1.0);
      }`, {
      tDiff: { value: null }, tBloom: { value: null }, uBloom: { value: 0.6 }, uExposure: { value: 1.0 },
      uSat: { value: 1.0 }, uContrast: { value: 1.0 }, uVig: { value: 0.2 },
      uTintSh: { value: new THREE.Vector3(1, 1, 1) }, uTintHi: { value: new THREE.Vector3(1, 1, 1) }
    });
    this.quadMesh = new THREE.Mesh(geo, this.matFinal);
    this.quadScene.add(this.quadMesh);
  },
  setSize(w, h) {
    this.w = Math.max(2, w); this.h = Math.max(2, h);
    const mkRT = (ww, hh, samples) => {
      const rt = new THREE.WebGLRenderTarget(ww, hh, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: samples || 0
      });
      return rt;
    };
    const q = G.settings.quality;
    const samples = q === 'hoch' ? 4 : 0;
    [this.rtScene, this.rtMB[0], this.rtMB[1], this.rtBright, this.rtBlurA, this.rtBlurB].forEach(rt => rt && rt.dispose());
    this.rtScene = mkRT(this.w, this.h, samples);
    this.rtMB[0] = mkRT(this.w, this.h, 0);
    this.rtMB[1] = mkRT(this.w, this.h, 0);
    this.rtBright = mkRT(Math.floor(this.w / 2), Math.floor(this.h / 2), 0);
    this.rtBlurA = mkRT(Math.floor(this.w / 2), Math.floor(this.h / 2), 0);
    this.rtBlurB = mkRT(Math.floor(this.w / 2), Math.floor(this.h / 2), 0);
    this.mbIdx = 0;
  },
  blit(mat, target) {
    this.quadMesh.material = mat;
    this.r.setRenderTarget(target || null);
    if (!target) this.r.clear();
    this.r.render(this.quadScene, this.quadCam);
  },
  render(dt, camSpeed) {
    const r = this.r;
    const W = World;
    // grading presets
    const th = THEMES[G.TRACKS.find(t => t.id === W.currentTrackId)?.theme || 'day'];
    const base = th.grade;
    const grading = G.settings.grading;
    let sh = base.sh, hi = base.hi, sat = base.sat, vig = base.vig, contrast = 1.0;
    if (grading === 'warm') { sh = [1.06, 0.98, 0.9]; hi = [1.1, 1.02, 0.92]; sat *= 1.06; }
    else if (grading === 'kalt') { sh = [0.9, 0.98, 1.14]; hi = [0.96, 1.02, 1.12]; contrast = 1.06; }
    else if (grading === 'cinematic') { sh = [0.92, 1.0, 1.1]; hi = [1.1, 1.0, 0.92]; sat *= 1.06; vig = Math.max(vig, 0.3); }
    else if (grading === 'neon') { sat *= 1.2; vig = Math.max(vig, 0.3); }
    else if (grading === 'neutral') { sh = [1, 1, 1]; hi = [1, 1, 1]; sat = 1.0; vig = 0.1; }
    const fu = this.matFinal.uniforms;
    fu.uTintSh.value.set(sh[0], sh[1], sh[2]);
    fu.uTintHi.value.set(hi[0], hi[1], hi[2]);
    fu.uSat.value = sat; fu.uContrast.value = contrast; fu.uVig.value = vig;
    fu.uExposure.value = 1.0;
    const bloomOn = G.settings.bloom;
    fu.uBloom.value = bloomOn ? 0.65 : 0.0;
    // 1) scene -> rtScene
    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(W.scene, W.camera);
    // 2) motion blur
    this.matMotion.uniforms.tCurr.value = this.rtScene.texture;
    this.matMotion.uniforms.uAmount.value = G.settings.blur / 100 * clamp(camSpeed / 55, 0, 1);
    this.blit(this.matMotion, this.rtMB[0]);
    const mbTex = this.rtMB[0].texture;
    // 3) bloom
    if (bloomOn) {
      this.matBright.uniforms.tDiff.value = mbTex;
      this.blit(this.matBright, this.rtBright);
      const bw = this.rtBright.width, bh = this.rtBright.height;
      this.matBlur.uniforms.tDiff.value = this.rtBright.texture;
      this.matBlur.uniforms.uDir.value.set(1 / bw, 0);
      this.blit(this.matBlur, this.rtBlurA);
      this.matBlur.uniforms.tDiff.value = this.rtBlurA.texture;
      this.matBlur.uniforms.uDir.value.set(0, 1 / bh);
      this.blit(this.matBlur, this.rtBlurB);
      // second, wider pass
      this.matBlur.uniforms.tDiff.value = this.rtBlurB.texture;
      this.matBlur.uniforms.uDir.value.set(2 / bw, 0);
      this.blit(this.matBlur, this.rtBlurA);
      this.matBlur.uniforms.tDiff.value = this.rtBlurA.texture;
      this.matBlur.uniforms.uDir.value.set(0, 2 / bh);
      this.blit(this.matBlur, this.rtBlurB);
      fu.tBloom.value = this.rtBlurB.texture;
    } else {
      fu.tBloom.value = this.rtBright.texture; // empty-ish; uBloom=0 anyway
    }
    fu.tDiff.value = mbTex;
    // 4) final -> screen
    this.blit(this.matFinal, null);
  }
};