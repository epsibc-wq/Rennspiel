/* ============================================================
   RENNSPIEL — cars.js
   Fahrzeug-Katalog, GLB-Loader, prozeduraler Car-Builder,
   Cockpit-Interieur, Rad-/Karosserie-Dynamik
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp, lerp } = window.U;

  /* ---------- Fahrzeug-Katalog ----------
     tier: 0 = Start, 1 = Sport, 2 = Super, 3 = Legendär
     stats: power (Beschleunigung), grip (Eckschub), top (Spitzengeschw. km/h),
            brake, weight (lenk träger = mehr Drift-Potenzial), handling (Linienfestigkeit)
  */
  const CARS = [
    {
      id: 'start', name: 'Nissan 350Z', tier: 0, price: 0,
      stats: { power: 0.55, grip: 0.5, top: 0.5, brake: 0.5, weight: 0.5, handling: 0.55 },
      model: { kind: 'glb', src: 'models/350z.glb?v=18', low: 'models/350z.glb?v=18', body: '#b8bcc4', accent: '#ff6a00' },
      desc: 'Solider Hecktriebler. Ehrlich, verschiebbar, verzeiht wenig — aber alles.'
    },
    {
      id: 'halden', name: 'Halden GT', tier: 1, price: 4000,
      stats: { power: 0.68, grip: 0.6, top: 0.62, brake: 0.6, weight: 0.45, handling: 0.62 },
      model: { kind: 'glb', src: 'models-sf/car_halden_detail.glb', low: 'models-sf/car_halden.glb', body: '#1f6fb2', accent: '#7fd4ff' },
      desc: 'Nordischer GT-Motor mit langem Radstand. Stabil, wenn man es ernst meint.'
    },
    {
      id: 'tarn', name: 'Törn Rallia', tier: 1, price: 6500,
      stats: { power: 0.72, grip: 0.52, top: 0.6, brake: 0.55, weight: 0.62, handling: 0.5 },
      model: { kind: 'glb', src: 'models/rrsport.glb?v=17', low: 'models/rrsport.glb?v=17', body: '#b23a1f', accent: '#ffb36a' },
      desc: 'Schwergewicht mit Rallye-Blut. Breakt spät, driftet lange.'
    },
    {
      id: 'nsx', name: 'Type R ZÉC', tier: 2, price: 12000,
      stats: { power: 0.8, grip: 0.82, top: 0.72, brake: 0.78, weight: 0.35, handling: 0.8 },
      model: { kind: 'glb', src: 'models/nsx.glb', body: '#d42a2a', accent: '#111111' },
      desc: 'Mittelmotor-Präzision. Hohe Geschwindigkeit, hohe Anforderungen.'
    },
    {
      id: 'gtr', name: 'GT-R Nismo', tier: 2, price: 15000,
      stats: { power: 0.85, grip: 0.7, top: 0.8, brake: 0.72, weight: 0.5, handling: 0.68 },
      model: { kind: 'glb', src: 'models/gtr.glb', body: '#1a1a22', accent: '#c8a24a' },
      desc: 'Allrad-Gewalt. Läuft sich ein, sobald du es zulässt.'
    },
    {
      id: 'rrsport', name: 'RR V8 Coupé', tier: 2, price: 18000,
      stats: { power: 0.88, grip: 0.62, top: 0.85, brake: 0.7, weight: 0.55, handling: 0.6 },
      model: { kind: 'glb', src: 'models/rrsport.glb', body: '#0f5c3f', accent: '#d9c9a3' },
      desc: 'Britischer Luxus-Sturmvogel. Breit wie ein Bahnhof.'
    },
    {
      id: 'r8lms', name: 'LMS Prototyp', tier: 3, price: 30000,
      stats: { power: 0.95, grip: 0.9, top: 0.92, brake: 0.9, weight: 0.3, handling: 0.9 },
      model: { kind: 'glb', src: 'models/r8lms.glb', body: '#e8e8ec', accent: '#cc1133' },
      desc: 'Rennwagen-Homologation für die Straße. nadacompromisse.'
    },
    {
      id: 'c44', name: 'C44 Le Mans', tier: 3, price: 42000,
      stats: { power: 0.92, grip: 0.86, top: 0.95, brake: 0.88, weight: 0.32, handling: 0.88 },
      model: { kind: 'glb', src: 'models/c44.glb', body: '#101418', accent: '#00e08a' },
      desc: 'Aus der LMS-Werkshütte. Hybridwut in Heimspiel-Qualität.'
    },
    {
      id: 'z350', name: '350Z Track Edition', tier: 2, price: 14000,
      stats: { power: 0.78, grip: 0.74, top: 0.76, brake: 0.74, weight: 0.42, handling: 0.74 },
      model: { kind: 'glb', src: 'models/350z.glb?v=18', body: '#1a1a22', accent: '#ff6a00' },
      desc: 'FR-Herz der 2000er: VQ-Triebwerk, hydlicher Charakter, null Assenz.'
    },
  ];

  const TIERS = ['Start', 'Sport', 'Super', 'Legendär'];

  function carById(id) { return CARS.find(c => c.id === id) || CARS[0]; }

  /* ---------- Physische Stats aus Katalog + Tuning ---------- */
  function physicsStats(carDef, tune) {
    const s = carDef.stats;
    const t = tune || {};
    return {
      // Beschleunigung in m/s² (Skala: 8..26)
      accel: lerp(9, 26, s.power) * (t.powerMul || 1),
      // Querkraft-Maximum (g)
      gripG: lerp(0.9, 2.1, s.grip),
      // Spitzengeschwindigkeit m/s
      topSpeed: lerp(48, 92, s.top),
      brake: lerp(10, 26, s.brake),
      // Drift-Neigung: hohes weight = schlecht umfallend, aber einlenk-träge
      driftEase: lerp(0.5, 1.6, s.weight),
      // Lenk-Trappe (0 = direkt)
      steerLag: lerp(0.06, 0.22, 1 - s.handling),
      // Rollen/Picken (Karosserie-Dynamik)
      rollK: lerp(0.02, 0.09, s.weight),
      pitchK: lerp(0.015, 0.06, 1 - s.handling),
    };
  }

  /* ---------- Prozeduraler Car-Builder (Fallback + Startwagen) ---------- */
  /* Baut einen cleanen Siluwen-Körper aus Extrude + Boxen mit smoothen normals.
     groups: body (lack), glass, wheelFL/FR/RL/RR (Referenz zum Drehen), lights */
  function buildProceduralCar(def, opts) {
    opts = opts || {};
    const root = new THREE.Group();
    root.name = 'car-proc';
    const paint = window.TEX.paintMaterial(opts.color != null ? opts.color : def.model.body);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a0f14, metalness: 0, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.82,
      clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.6, metalness: 0.3 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2cc, emissiveIntensity: 2.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2211, emissiveIntensity: 1.6 });
    const accentMat = window.TEX.paintMaterial(def.model.accent, { metalness: 0.4, roughness: 0.35 });

    // --- Karosserie-Seitenprofil als Extrusion (Längsachse = Z) ---
    // Profil in (z, y): Nase → Windschutz → Dach → Heck
    const prof = [
      [-2.05, 0.18], [-2.0, 0.42], [-1.55, 0.5], [-0.6, 0.56], [-0.1, 1.02],
      [0.55, 1.06], [1.15, 0.62], [1.75, 0.55], [2.05, 0.4], [2.1, 0.16],
      [1.9, 0.06], [-1.9, 0.06],
    ];
    const shape = new THREE.Shape();
    shape.moveTo(prof[0][0], prof[0][1]);
    for (let i = 1; i < prof.length; i++) shape.lineTo(prof[i][0], prof[i][1]);
    shape.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.72, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.16, bevelSegments: 4, steps: 1, curveSegments: 6,
    });
    bodyGeo.rotateY(Math.PI / 2);      // Profil in XY → Länge auf Z
    bodyGeo.translate(0, 0, -0.86 - 0.14);
    bodyGeo.computeVertexNormals();
    const body = new THREE.Mesh(bodyGeo, paint);
    body.castShadow = true;
    root.add(body);

    // --- Front-/Heckpartie glätten: Scheinwermer + Rücklichter (Emissive) ---
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.06), lightMat);
    hl.position.set(0, 0.42, 2.12); root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.06), tailMat);
    tl.position.set(0, 0.44, -2.1); root.add(tl);

    // --- Heckflügel (optional) ---
    if (opts.spoiler !== false) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.42), accentMat);
      wing.position.set(0, 0.92, -1.85); wing.rotation.x = -0.12;
      const standL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.1), darkMat);
      standL.position.set(-0.6, 0.75, -1.85);
      const standR = standL.clone(); standR.position.x = 0.6;
      root.add(wing, standL, standR);
    }

    // --- Seitenstreifen (Accent) ---
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 3.6), accentMat);
    stripe.position.set(0, 0.3, 0); root.add(stripe);

    // ---räder: Reifen + Felge (pro Rad eine Gruppe → Drehung + Lenkung) ---
    const wheelGroups = {};
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9, metalness: 0 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.25, metalness: 0.9 });
    function makeWheel(radius, width) {
      const g = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      // Felgen-Speichen (5 Doppel-Speichen, billige Boxen)
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 1.1, 0.07), rimMat);
        spoke.rotation.x = (i / 5) * Math.PI;
        g.add(spoke);
      }
      g.add(tire, rim);
      return g;
    }
    const W = { r: 0.34, w: 0.24, x: 0.86, fz: 1.32, rz: -1.38 };
    wheelGroups.FL = makeWheel(W.r, W.w); wheelGroups.FL.position.set(-W.x, W.r, W.fz);
    wheelGroups.FR = makeWheel(W.r, W.w); wheelGroups.FR.position.set(W.x, W.r, W.fz);
    wheelGroups.RL = makeWheel(W.r + 0.02, W.w + 0.06); wheelGroups.RL.position.set(-W.x, W.r, W.rz);
    wheelGroups.RR = makeWheel(W.r + 0.02, W.w + 0.06); wheelGroups.RR.position.set(W.x, W.r, W.rz);
    for (const k in wheelGroups) { wheelGroups[k].userData.isWheel = true; wheelGroups[k].userData.front = k[0] === 'F'; root.add(wheelGroups[k]); }

    // --- Untergrund-Glow (Emissive-Fläche, additiv) ---
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.model.accent), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), glowMat);
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03;
    root.add(glow);

    root.userData = { wheels: wheelGroups, paint, glassMat, glow, glowMat, body, isProc: true, def };
    return root;
  }

  /* ---------- GLB-Car: laden, normalisieren, Lackierung, Räder finden ---------- */
  const _GLTFLoaderCtor = window.GLTFLoader || (typeof THREE !== 'undefined' && THREE.GLTFLoader) || null;
  const _DRACOLoaderCtor = window.DRACOLoader || (typeof THREE !== 'undefined' && THREE.DRACOLoader) || null;
  const gltfLoader = _GLTFLoaderCtor ? new _GLTFLoaderCtor() : null;
  const dracoLoader = _DRACOLoaderCtor ? new _DRACOLoaderCtor() : null;
  if (gltfLoader && dracoLoader) {
    dracoLoader.setDecoderPath('js/vendor/draco/');
    gltfLoader.setDRACOLoader(dracoLoader);
  }
  const glbCache = new Map(); // src -> Promise<Group-clone-factory>

  function loadGLBCar(def) {
    if (!gltfLoader) return Promise.reject(new Error('GLTFLoader fehlt'));
    const src = def.model.src;
    if (glbCache.has(src)) return glbCache.get(src);
    const pr = new Promise((resolve, reject) => {
      gltfLoader.load(src, (gltf) => {
        const root = gltf.scene;
        // Normalisieren: bounding box → Länge ~4.3m, Boden y=0, Heck nach -Z? (Modelle sind teils gedreht)
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3(); box.getSize(size);
        const center = new THREE.Vector3(); box.getCenter(center);
        const s = 4.3 / Math.max(size.x, size.z, 0.001);
        root.scale.setScalar(s);
        root.position.sub(center.multiplyScalar(s));
        root.position.y += 0; // Boden sitzt schon auf 0 nach Zentrierung? -> nachfit
        const box2 = new THREE.Box3().setFromObject(root);
        root.position.y -= box2.min.y; // auf Boden stellen
        root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
        resolve(root);
      }, undefined, (err) => reject(err));
    });
    glbCache.set(src, pr);
    return pr;
  }

  /* Lack-Override: Finde "Karosserie"-Materialien (niedrige Roughness/hohe Metalness-Standard/Matic)
     und setze Farbe; Glass-Materialien durchsichtig machen. */
  function applyPaint(root, colorHex, accentHex) {
    const painted = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m, i) => {
        if (!m) return;
        const isGlass = m.transparent && (m.opacity < 0.9) && m.roughness < 0.2;
        if (isGlass) return;
        if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
          const cloned = m.clone();
          if (!Array.isArray(o.material)) o.material = cloned; else o.material[i] = cloned;
          // nur if nicht zu dunkle Basismaterialien um färben? -> wiroverride alles was "lackiert" wirkt
          cloned.color = new THREE.Color(colorHex);
          cloned.metalness = Math.max(cloned.metalness, 0.4);
          cloned.roughness = Math.min(cloned.roughness, 0.35);
          cloned.clearcoat = 1.0;
          if (cloned.clearcoatRoughness !== undefined) cloned.clearcoatRoughness = 0.08;
          cloned.needsUpdate = true;
          painted.push(cloned);
        }
      });
    });
    root.userData.paintMats = painted;
    return painted;
  }

  /* Rad-Finder: Meshes mit Rad-Namen ODER zylindrische Geometrie an den Ecken */
  function findWheelNodes(root) {
    const wheels = { FL: null, FR: null, RL: null, RR: null };
    const cands = [];
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh) return;
      const n = (o.name || '').toLowerCase();
      if (/wheel|reifen|tire|rim|felge/.test(n)) cands.push(o);
    });
    if (!cands.length) {
      // Fallback: kleinste Meshes mit zylindrischer bounding box an den Ecken
      const meshes = [];
      root.traverse(o => { if (o.isMesh) meshes.push(o); });
      meshes.forEach(m => {
        const b = new THREE.Box3().setFromObject(m);
        const sz = new THREE.Vector3(); b.getSize(sz);
        const min = sz.clone().min;
        if (Math.max(sz.x, sz.y, sz.z) < 1.2 && Math.min(sz.x, sz.y, sz.z) > 0.1) cands.push(m);
      });
    }
    // Positionen in Weltraum, dann zu 4 Ecken zuordnen (x-Z-Ecken)
    cands.forEach(m => {
      const p = new THREE.Vector3();
      new THREE.Box3().setFromObject(m).getCenter(p);
      m.userData._wpos = p;
    });
    const corners = [
      ['FL', (p) => p.x < 0 && p.z > 0], ['FR', (p) => p.x >= 0 && p.z > 0],
      ['RL', (p) => p.x < 0 && p.z <= 0], ['RR', (p) => p.x >= 0 && p.z <= 0],
    ];
    // gruppiere nach proximity zu den 4 Ecken (x-Z)
    const xs = cands.map(m => m.userData._wpos.x), zs = cands.map(m => m.userData._wpos.z);
    if (!xs.length) return wheels;
    const xMin = Math.min(...xs), xMax = Math.max(...xs), zMin = Math.min(...zs), zMax = Math.max(...zs);
    const midX = (xMin + xMax) / 2, midZ = (zMin + zMax) / 2;
    cands.forEach(m => {
      const p = m.userData._wpos;
      const fx = p.z > midZ ? 'F' : 'R';
      const lx = p.x < midX ? 'L' : 'R';
      const key = fx + lx;
      if (!wheels[key]) wheels[key] = [];
      wheels[key].push(m);
    });
    const out = {};
    for (const k in wheels) out[k] = wheels[k];
    root.userData.wheelNodes = out;
    return out;
  }

  /* ---------- Cockpit-Builder (für Cockpit-Ansicht, alle Cars) ---------- */
  function buildCockpit(def, opts) {
    opts = opts || {};
    const g = new THREE.Group();
    g.name = 'cockpit';
    const dashMat = window.TEX.carbonMaterial();
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5, metalness:0.4 });
    const stitchMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(opts.accent || def.model.accent), roughness: 0.8 });

    // Armaturenbrett: gebogene Platte (Teilkreis)
    const dash = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 24, 1, true, Math.PI * 0.15, Math.PI * 0.7), dashMat);
    dash.rotation.z = Math.PI / 2; dash.rotation.y = Math.PI / 2;
    dash.position.set(0, 0.62, -0.55);
    g.add(dash);

    // Instruments: Tacho + display (emissive canvas)
    const tachoCanvas = document.createElement('canvas'); tachoCanvas.width = tachoCanvas.height = 256;
    const tachoTex = new THREE.CanvasTexture(tachoCanvas);
    const tachoMat = new THREE.MeshBasicMaterial({ map: tachoTex, transparent: true });
    const tacho = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), tachoMat);
    tacho.position.set(-0.28, 0.72, -0.42); tacho.rotation.x = -0.25;
    g.add(tacho);
    const dispCanvas = document.createElement('canvas'); dispCanvas.width = 256; dispCanvas.height = 96;
    const dispTex = new THREE.CanvasTexture(dispCanvas);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), new THREE.MeshBasicMaterial({ map: dispTex, transparent: true }));
    disp.position.set(0.24, 0.7, -0.42); disp.rotation.x = -0.25;
    g.add(disp);

    // Lenkrad: Quarter-Wheel (Torus-Segment) + Speichen + Buttons
    const wheelGroup = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 12, 40, Math.PI * 1.55), stitchMat);
    rim.rotation.z = Math.PI * 0.725 + Math.PI / 2; // flat-bottom look: opening nach oben
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.9 });
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 12, 40, Math.PI * 1.55), gripMat);
    rim2.rotation.copy(rim.rotation);
    wheelGroup.add(rim2);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.02), trimMat);
      const a = (i - 1) * 0.9 + Math.PI; // unten frei (flat-bottom)
      spoke.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
      spoke.rotation.z = a - Math.PI / 2;
      wheelGroup.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), trimMat);
    hub.rotation.x = Math.PI / 2; wheelGroup.add(hub);
    wheelGroup.position.set(-0.28, 0.66, -0.34);
    wheelGroup.rotation.x = -0.35;
    g.add(wheelGroup);

    // Sitze (beide) + Roll-Cage-Andeutung
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.85 });
    [[-0.34, 0], [0.34, 0]].forEach(([x]) => {
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.1), seatMat);
      back.position.set(x, 0.42, 0.28); back.rotation.x = 0.12;
      const bolsterL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.12), stitchMat);
      bolsterL.position.set(x - 0.2, 0.45, 0.26);
      const bolsterR = bolsterL.clone(); bolsterR.position.x = x + 0.2;
      g.add(back, bolsterL, bolsterR);
    });
    // Türen (innenseite)
    [[-0.72, 1], [0.72, -1]].forEach(([x, s]) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1.6), trimMat);
      door.position.set(x, 0.5, -0.1);
      g.add(door);
    });
    // Heckfenster-Latte
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.3), dashMat);
    shelf.position.set(0, 0.86, 0.42);
    g.add(shelf);

    g.userData = { wheelGroup, tachoTex, tachoCanvas, dispTex, dispCanvas };
    return g;
  }

  /* Tacho zeichnen (pro Frame, billig: 256px canvas) */
  function drawTacho(cockpit, rpm01, speedKmh, gear) {
    const ud = cockpit.userData;
    if (!ud || !ud.tachoCanvas) return;
    const c = ud.tachoCanvas, g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    // Ring
    g.lineWidth = 14;
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.beginPath(); g.arc(128, 128, 100, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    const rpmCol = rpm01 > 0.85 ? '#ff3344' : (rpm01 > 0.65 ? '#ffaa22' : '#37e0a0');
    g.strokeStyle = rpmCol;
    g.beginPath(); g.arc(128, 128, 100, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(rpm01, 0, 1))); g.stroke();
    // Nadel-Mitte
    g.fillStyle = '#e8e8ee'; g.font = 'bold 64px monospace'; g.textAlign = 'center';
    g.fillText(String(Math.round(speedKmh)), 128, 140);
    g.font = '20px monospace'; g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillText('km/h  •  G' + gear, 128, 176);
    ud.tachoTex.needsUpdate = true;

    const d = ud.dispCanvas, dg = d.getContext('2d');
    dg.clearRect(0, 0, 256, 96);
    dg.fillStyle = 'rgba(10,14,18,0.9)'; dg.fillRect(0, 0, 256, 96);
    dg.fillStyle = rpmCol; dg.font = 'bold 30px monospace'; dg.textAlign = 'left';
    dg.fillText('RUNDE ' + (ud.lap != null ? ud.lap : '-'), 10, 34);
    dg.fillStyle = 'rgba(255,255,255,0.75)'; dg.font = '22px monospace';
    dg.fillText(ud.timeStr || '--:--', 10, 70);
    ud.dispTex.needsUpdate = true;
  }

  /* ---------- Auto bauen (Dispatch) ---------- */
  function buildCar(def, opts) {
    opts = opts || {};
    if (def.model.kind === 'glb') {
      return loadGLBCar(def).then(root => {
        const clone = root.clone(true);
        applyPaint(clone, opts.color != null ? opts.color : def.model.body);
        findWheelNodes(clone);
        clone.userData.carDef = def;
        clone.userData.isGLBCar = true;
        return clone;
      });
    }
    return Promise.resolve(buildProceduralCar(def, opts));
  }

  G.CARS = CARS;
  G.TIERS = TIERS;
  G.carById = carById;
  G.physicsStats = physicsStats;
  G.buildCar = buildCar;
  G.buildProceduralCar = buildProceduralCar;
  G.buildCockpit = buildCockpit;
  G.drawTacho = drawTacho;
  G.applyPaint = applyPaint;
})();
