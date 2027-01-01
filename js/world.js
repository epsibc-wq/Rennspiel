/* ============================================================
   RENNSPIEL — world.js
   Szene, Himmel/Aurora, Licht, Boden-Terrain, Strecken-Chunks
   (Road+Barrieren+Deko pro Chunk, nach Spieler Distance aktiv),
   Instanced Deko (Bäume/Felsen/Container/Laternen), Startlichter,
   planare Spiegelungen (Reflector) für nasse/Eisige Fahrbahn
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp, lerp, makeRNG, fbm, makeNoise2D } = window.U;

  const World = {
    scene: null, camera: null, renderer: null,
    chunks: [], chunkCount: 12,
    skyGroup: null, sun: null, hemi: null, ambient: null,
    treeCache: {}, swayU: { value: 0 }, treesReady: false,
    startLights: null,
    reflector: null, reflectRT: null, reflectCam: null,
    envRT: null,
    noise: null,
    time: 0,

    init(canvas) {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(G.settings.fov, 16 / 9, 0.5, 6000);
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: G.settings.quality !== 'niedrig', powerPreference: 'high-performance' });
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.renderer.shadowMap.enabled = G.settings.shadows;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setClearColor(0x000000, 1);
      this.noise = makeNoise2D(1234);
      this.resize();
      window.addEventListener('resize', () => this.resize());
    },

    resize() {
      const c = this.renderer.domElement;
      const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
      const pr = G.settings.quality === 'hoch' ? Math.min(window.devicePixelRatio, 2) : (G.settings.quality === 'mittel' ? 1.25 : 1);
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    },

    /* ---------- Himmel + Beleuchtung pro Strecken-Theme ---------- */
    buildSky(def) {
      if (this.skyGroup) { this.scene.remove(this.skyGroup); this.skyGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      this.skyGroup = new THREE.Group();
      const sky = window.TEX.skyGradient(def.sky[0], def.sky[1], def.sky[2]);
      this.skyGroup.add(sky);
      // Sterne (Nacht)
      if (def.night) {
        const starGeo = new THREE.BufferGeometry();
        const N = 1200, pos = new Float32Array(N * 3);
        const rng = makeRNG(77);
        for (let i = 0; i < N; i++) {
          const t = rng() * Math.PI * 2, p = Math.acos(rng() * 0.9);
          const r = 3500;
          pos[i * 3] = r * Math.sin(p) * Math.cos(t);
          pos[i * 3 + 1] = Math.abs(r * Math.cos(p)) * 0.8 + 200;
          pos[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcdd8ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
        this.skyGroup.add(stars);
      }
      // Aurora
      if (def.aurora) {
        const au = window.TEX.auroraMesh(42);
        au.position.set(0, 1400, -2600);
        au.rotation.x = 0.12;
        this.skyGroup.add(au);
        this.aurora = au;
        const au2 = window.TEX.auroraMesh(97);
        au2.position.set(-1800, 1100, -2200);
        au2.rotation.y = 0.5; au2.rotation.x = 0.2;
        this.skyGroup.add(au2);
        this.aurora2 = au2;
      }
      this.scene.add(this.skyGroup);

      // Fog
      const fogD = (G.settings.fogDensity / 100) * (def.fog || 0.5);
      this.scene.fog = new THREE.FogExp2(new THREE.Color(def.sky[1]).lerp(new THREE.Color(0x000000), 0.35).getHex(), fogD * 0.0016);

      // Lichter
      if (this.sun) { this.scene.remove(this.sun, this.sun.target); }
      if (this.hemi) this.scene.remove(this.hemi);
      if (this.ambient) this.scene.remove(this.ambient);
      this.ambient = new THREE.AmbientLight(def.night ? 0x223349 : 0x8899aa, def.night ? 0.5 : 0.7);
      this.hemi = new THREE.HemisphereLight(new THREE.Color(def.sky[1]), new THREE.Color(def.sky[2]), def.night ? 0.35 : 0.6);
      this.sun = new THREE.DirectionalLight(def.night ? 0x9db4ff : 0xfff2dd, def.night ? 0.5 : 1.6);
      this.sun.position.set(300, 500, 200);
      this.sun.castShadow = G.settings.shadows;
      if (this.sun.shadow) {
        this.sun.shadow.mapSize.set(G.settings.quality === 'hoch' ? 2048 : 1024, G.settings.quality === 'hoch' ? 2048 : 1024);
        const sc = this.sun.shadow.camera;
        sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 100; sc.far = 1200;
        this.sun.shadow.bias = -0.0004;
      }
      this.scene.add(this.ambient, this.hemi, this.sun, this.sun.target);

      // Environment-Map für PBR-Reflectionen (nass/Eis/Lack)
      this.buildEnvMap();
    },

    buildEnvMap() {
      // Cube-Camera-Env: einmalig aus der Himmelskugel + Boden generieren
      if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
      try {
        const cubeRT = new THREE.WebGLCubeRenderTarget(128, { encoding: THREE.sRGBEncoding });
        const cubeCam = new THREE.CubeCamera(1, 5000, cubeRT);
        // env-szene: nur Himmel (skyGroup ist schon in main scene) → temporarily hide chunks
        const hidden = this.chunks.map(c => c.visible);
        this.chunks.forEach(c => c.visible = false);
        cubeCam.position.set(0, 30, 0);
        cubeCam.update(this.renderer, this.scene);
        this.chunks.forEach((c, i) => c.visible = hidden[i]);
        this.envRT = cubeRT;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const env = pmrem.fromCubemap(cubeRT.texture).texture;
        pmrem.dispose();
        this.scene.environment = env;
        this.envTexture = env;
      } catch (e) { console.warn('envmap', e); }
    },

    /* ---------- Boden-Terrain um die Strecke ( flattened near road ) ---------- */
    buildTerrain(track) {
      if (this.terrain) { this.scene.remove(this.terrain); this.terrain.geometry.dispose(); }
      const def = track.def;
      const size = 2600, seg = G.settings.quality === 'niedrig' ? 96 : 160;
      const geo = new THREE.PlaneGeometry(size, size, seg, seg);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      // Strecken-BBox für Streuung (nie Welt-Konstanten)
      const bb = new THREE.Box3();
      track.samples.forEach(s => bb.expandByPoint(s.p));
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      // grobe Distanzfelder: für jeden Terrain-Vertex nearest-strecke? zu teuer → noise + radial flatten um die spline-Stützpunkte
      const anchors = [];
      for (let i = 0; i < track.N; i += 8) anchors.push(track.samples[i].p);
      const rng = makeRNG(def.id.length * 31 + 7);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
        // Basis-Hügelland
        let h = fbm(this.noise, x / 420 + 10, z / 420 + 10, 4, 2, 0.5) * 26 - 8;
        // Berg-Boost für mountain mode
        if (def.mode === 'mountain') h += Math.max(0, fbm(this.noise, x / 700, z / 700, 3, 2, 0.5)) * 40;
        // Flatten nahe der Strecke: min-Distanz zu Ankern
        let dMin = Infinity;
        for (let k = 0; k < anchors.length; k++) {
          const dx = anchors[k].x - x, dz = anchors[k].z - z;
          const d = dx * dx + dz * dz;
          if (d < dMin) dMin = d;
        }
        dMin = Math.sqrt(dMin);
        const flat = dMin <= 12 ? 1 : clamp(1 - (dMin - 12) / 78, 0, 1); // Harter Knies: Korridor vertices exakt auf Streckenhöhe-0.35
        // Streckenhöhe interpolate (anchor y)
        let trackY = 0;
        if (flat > 0) {
          let bestA = anchors[0], bestD = Infinity;
          for (let k = 0; k < anchors.length; k++) {
            const dx = anchors[k].x - x, dz = anchors[k].z - z;
            const d = dx * dx + dz * dz;
            if (d < bestD) { bestD = d; bestA = anchors[k]; }
          }
          trackY = bestA.y;
        }
        const y = lerp(h, trackY - 0.35, flat * flat * (3 - 2 * flat)); // smoothstep: im Korridor exakt 1 → Terrain UNTER der Fahrbahn
        pos.setY(i, y);
        pos.setX(i, x - cx); pos.setZ(i, z - cz);
      }
      geo.computeVertexNormals();
      const mat = window.TEX.groundMaterial(def.theme === 'wet' ? 'asphalt' : (def.theme === 'ice' ? 'snow' : def.theme), [60, 60]);
      mat.color = new THREE.Color(def.theme === 'snow' ? 0xdfe8f2 : (def.theme === 'ice' ? 0xb8ccdc : (def.theme === 'wet' ? 0x30343c : (def.theme === 'rock' ? 0x6e6a64 : 0x5a7a44))));
      // Terrain ist am Streckenkorridor EXAKT koplanar zur Fahrbahn → Z-Fight.
      // polygonOffset schiebt das Terrain in der Tiefe hinter die Fahrbahn.
      mat.polygonOffset = true; mat.polygonFactor = 1; mat.polygonUnits = 1;
      this.terrain = new THREE.Mesh(geo, mat);
      this.terrain.receiveShadow = true;
      this.terrain.position.set(cx, 0, cz);
      this.scene.add(this.terrain);
      this.terrainCenter = { x: cx, z: cz };
    },

    /* ---------- User-Trees (trees9-Paket): 8 GLB-Varianten laden + Wind-Sway ---------- */
    loadTrees() {
      const names = ['Oak_Leav', 'Walnut_L', 'Sonnerat', 'Mossy_Tr', 'Bark___1', 'Bark___S', 'Bark___0', 'Bottom_T'];
      const Loader = window.GLTFLoader || (window.THREE && THREE.GLTFLoader);
      if (!Loader) return Promise.resolve();
      const loader = new Loader();
      const jobs = names.map(n => new Promise(res => {
        loader.load('assets/trees/' + n + '.glb', (gltf) => {
          const root = gltf.scene || gltf;
          root.traverse(o => {
            if (o.isMesh && !this.treeCache[n]) {
              const geo = o.geometry;
              geo.computeBoundingBox();
              const bb = geo.boundingBox;
              const h = Math.max(0.5, bb.max.y - bb.min.y);
              const mat = o.material;
              mat.side = THREE.DoubleSide;
              // Wind-Sway: Biegung wächst mit Höhe²; geteilter Uniform (updateChunks tickert ihn)
              const swayU = this.swayU;
              mat.onBeforeCompile = (sh) => {
                sh.uniforms.uTime = swayU;
                sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\n' +
                  '#ifdef USE_INSTANCING\n' +
                  '  vec4 wI = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n' +
                  '  float hf = clamp(wI.y / ' + h.toFixed(2) + ', 0.0, 1.0); hf *= hf;\n' +
                  '  transformed.x += (sin(uTime * 1.5 + wI.z * 0.07) * 0.09 + sin(uTime * 2.7 + wI.x * 0.05) * 0.05) * hf;\n' +
                  '  transformed.z += (cos(uTime * 1.3 + wI.x * 0.06) * 0.07) * hf;\n' +
                  '#endif'
                );
              };
              mat.customProgramCacheKey = () => 'treesway' + h.toFixed(2);
              this.treeCache[n] = { geo, mat, h, minY: bb.min.y };
            }
          });
          res();
        }, undefined, () => res());
      }));
      return Promise.all(jobs).then(() => { this.treesReady = true; });
    },

    /* ---------- Strecken-Chunks bauen (Road + Barrieren + Deko) ---------- */
    buildTrackChunks(track) {
      // alteChunks entfernen
      this.chunks.forEach(c => { this.scene.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); });
      this.chunks = [];
      const CC = this.chunkCount;
      const roadMat = this.roadMaterialFor(track);
      for (let i = 0; i < CC; i++) {
        const grp = new THREE.Group();
        grp.name = 'chunk-' + i;
        // Road
        const geo = window.G.buildRoadGeometry(track, i, CC);
        const road = new THREE.Mesh(geo, roadMat);
        if (i === 0) this._road0 = road;
        road.receiveShadow = true;
        road.name = 'road';
        grp.add(road);
        // Barrieren (nur bei Krümmung)
        grp.add(window.G.buildBarriers(track, i, CC));
        // Deko streuen (instanced) über Strecken-BBox des Chunks
        this.scatterChunkDeco(track, grp, i, CC);
        // Startboxen-Markierung im Chunk 0
        if (i === 0) this.addStartLine(track, grp);
        this.scene.add(grp);
        this.chunks.push(grp);
      }
      if ((track.def.theme === 'wet' || track.def.theme === 'ice') && G.settings.reflect) this.setupReflector(this._road0);
      this.buildTerrain(track);
      this.buildStartLights(track);
    },

    roadMaterialFor(track) {
      const theme = track.def.theme;
      if (theme === 'wet') {
        // nasser Asphalt: niedrige roughness → env/planare Reflections
        const set = window.TEX.proceduralPBR('road-wet', { size: 512, base: [30, 32, 38], scale: 12, seed: 5, rough: 0.15, roughVar: 0.12, normalStrength: 1.0 });
        const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, metalness: 0.55, envMapIntensity: 1.6 });
        m.map.repeat.set(1, track.length / 10); m.normalMap.repeat.copy(m.map.repeat); m.roughnessMap.repeat.copy(m.map.repeat);
        [m.map, m.normalMap, m.roughnessMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
        m.side = THREE.DoubleSide;
        return m;
      }
      if (theme === 'ice') {
        const set = window.TEX.proceduralPBR('road-ice', { size: 512, base: [168, 196, 220], scale: 6, seed: 21, rough: 0.1, roughVar: 0.08, normalStrength: 0.5 });
        const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, metalness: 0.25, envMapIntensity: 1.8 });
        m.map.repeat.set(1, track.length / 10); [m.map, m.normalMap, m.roughnessMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(m.map.repeat); });
        m.side = THREE.DoubleSide;
        return m;
      }
      // Fahrbahn-EIGENER Belag pro Theme (Kontrast zum Boden!). Vorher war der
      // Belag identisch mit groundMaterial(theme) → Straße unsichtbar im Schnee.
      const roadOpts = {
        snow:  { base: [112, 134, 166], rough: 0.30, roughVar: 0.10, normalStrength: 0.6, scale: 8,  seed: 11, metal: 0.12 },
        rock:  { base: [76, 71, 64],    rough: 0.72, roughVar: 0.15, normalStrength: 0.9, scale: 10, seed: 13, metal: 0.05 },
        grass: { base: [54, 56, 62],    rough: 0.55, roughVar: 0.12, normalStrength: 0.7, scale: 10, seed: 17, metal: 0.08 },
      }[theme] || { base: [40, 42, 48], rough: 0.5, roughVar: 0.10, normalStrength: 0.8, scale: 10, seed: 3, metal: 0.1 };
      const set = window.TEX.proceduralPBR('road-' + theme, { size: 512, ...roadOpts });
      const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, metalness: roadOpts.metal, envMapIntensity: 1.3 });
      m.map.repeat.set(1, track.length / 8);
      [m.map, m.normalMap, m.roughnessMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(m.map.repeat); });
      m.side = THREE.DoubleSide;
      return m;
    },

    /* ---------- Instanced Deko pro Chunk ---------- */
    scatterChunkDeco(track, grp, chunkIdx, chunkCount) {
      const def = track.def;
      const per = Math.ceil(track.N / chunkCount);
      const i0 = chunkIdx * per, i1 = Math.min(track.N, i0 + per);
      const rng = makeRNG(track.id.length * 101 + chunkIdx * 7919);
      const up = new THREE.Vector3(0, 1, 0);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      const col = new THREE.Color();

      function instances(geo, mat, count, place) {
        if (count <= 0) return null;
        const inst = new THREE.InstancedMesh(geo, mat, count);
        let k = 0;
        for (let i = 0; i < count; i++) {
          m4.identity();
          const ok = place(i, k);
          if (ok) { inst.setMatrixAt(k, m4); k++; }
        }
        inst.count = k;
        inst.instanceMatrix.needsUpdate = true;
        inst.frustumCulled = false; // Bounding-Sphere der InstancedMesh sitzt auf Objekt-Ursprung → sonst wird das ganze Mesh gecullt
        inst.castShadow = G.settings.shadows;
        grp.add(inst);
        return inst;
      }

      // Bäume: pine/spruce/palm — gestreut seitlich der Strecke ( Korridor 12..120m )
      const treeKind = def.deco.trees;
      const THEME_TREES = {
        grass: ['Oak_Leav', 'Walnut_L', 'Sonnerat'],
        snow: ['Mossy_Tr', 'Bark___1'],
        rock: ['Bark___S', 'Bottom_T'],
        wet: ['Bark___0', 'Sonnerat'],
      };
      const wantTrees = THEME_TREES[def.theme] || THEME_TREES.grass;
      const haveGLB = this.treesReady && wantTrees.some(n => this.treeCache[n]);
      if (haveGLB) {
        for (const name of wantTrees) {
          const t = this.treeCache[name];
          if (!t) continue;
          const count = Math.max(6, Math.round((i1 - i0) * 0.10));
          const inst = instances(t.geo, t.mat, count, (i, k) => {
            const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
            const smp = track.samples[sIdx];
            const side = rng() < 0.5 ? -1 : 1;
            const dist = 12 + rng() * 80;
            const x = smp.p.x + smp.n.x * side * dist + (rng() - 0.5) * 6;
            const z = smp.p.z + smp.n.z * side * dist + (rng() - 0.5) * 6;
            const y = this.groundHeightAt(track, x, z);
            const s = (4.5 + rng() * 9) / t.h;   // Zielhöhe 4.5–13.5 m
            q.setFromAxisAngle(up, rng() * TAU);
            m4.compose(v.set(x, y - t.minY * s, z), q, sc.set(s, s, s));
            return true;
          });
          if (inst) inst.frustumCulled = false;
        }
      } else if (treeKind && treeKind !== 'none') {
        let trunkGeo, crownGeo, trunkMat, crownMat;
        if (treeKind === 'palm') {
          trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 5, 6);
          crownGeo = new THREE.ConeGeometry(2.2, 1.2, 7);
          trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 });
          crownMat = new THREE.MeshStandardMaterial({ color: 0x3f7a34, roughness: 0.85 });
        } else {
          trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.6, 6);
          crownGeo = treeKind === 'spruce' ? new THREE.ConeGeometry(1.7, 5.4, 7) : new THREE.ConeGeometry(1.5, 4.2, 7);
          trunkMat = new THREE.MeshStandardMaterial({ color: treeKind === 'spruce' ? 0x4a3626 : 0x5a4632, roughness: 0.95 });
          crownMat = new THREE.MeshStandardMaterial({ color: treeKind === 'spruce' ? 0x1e3a2a : 0x24402c, roughness: 0.9 });
          if (def.theme === 'snow') crownMat = new THREE.MeshStandardMaterial({ color: 0x2c4a38, roughness: 0.9 });
        }
        const count = Math.round((i1 - i0) * (treeKind === 'none' ? 0 : 1.1));
        instances(trunkGeo, trunkMat, count, (i, k) => {
          const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
          const smp = track.samples[sIdx];
          const side = rng() < 0.5 ? -1 : 1;
          const dist = 14 + rng() * 90;
          const x = smp.p.x + smp.n.x * side * dist + (rng() - 0.5) * 8;
          const z = smp.p.z + smp.n.z * side * dist + (rng() - 0.5) * 8;
          const y = this.groundHeightAt(track, x, z);
          const s = 0.7 + rng() * 0.9;
          q.setFromAxisAngle(up, rng() * TAU);
          m4.compose(v.set(x, y + 1.3 * s, z), q, sc.set(s, s, s));
          // trunk instanced separately would be ideal; hier: trunk+crown in einem Mesh nicht möglich → wir nutzen 2 InstancedMeshes
          return true;
        });
        // crowns als eigene InstancedMeshes (einfach: gleiche Streu-Logik, y-offset)
        const crownCount = count;
        instances(crownGeo, crownMat, crownCount, (i, k) => {
          const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
          const smp = track.samples[sIdx];
          const side = rng() < 0.5 ? -1 : 1;
          const dist = 14 + rng() * 90;
          const x = smp.p.x + smp.n.x * side * dist + (rng() - 0.5) * 8;
          const z = smp.p.z + smp.n.z * side * dist + (rng() - 0.5) * 8;
          const y = this.groundHeightAt(track, x, z);
          const s = 0.7 + rng() * 0.9;
          q.setFromAxisAngle(up, rng() * TAU);
          m4.compose(v.set(x, y + (treeKind === 'palm' ? 5 * s : (treeKind === 'spruce' ? 3.4 : 3.0) * s), z), q, sc.set(s, s, s));
          return true;
        });
      }

      // Felsen
      if (def.deco.rocks) {
        const rockGeo = new THREE.IcosahedronGeometry(1, 1);
        // verformen für organic look
        const rp = rockGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          const n = 0.7 + this.noise(rp.getX(i) * 2 + 5, rp.getZ(i) * 2 + 5) * 0.7;
          rp.setXYZ(i, rp.getX(i) * n, rp.getY(i) * n * 0.7, rp.getZ(i) * n);
        }
        rockGeo.computeVertexNormals();
        const rockMat = new THREE.MeshStandardMaterial({ color: def.theme === 'snow' ? 0x9aa4ae : 0x6e6a64, roughness: 0.95, metalness: 0.02 });
        instances(rockGeo, rockMat, Math.round((i1 - i0) * 0.5), (i, k) => {
          const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
          const smp = track.samples[sIdx];
          const side = rng() < 0.5 ? -1 : 1;
          const dist = 10 + rng() * 70;
          const x = smp.p.x + smp.n.x * side * dist;
          const z = smp.p.z + smp.n.z * side * dist;
          const y = this.groundHeightAt(track, x, z);
          const s = 0.5 + rng() * 2.2;
          q.setFromEuler(new THREE.Euler(rng() * 0.4, rng() * TAU, rng() * 0.4));
          m4.compose(v.set(x, y + s * 0.3, z), q, sc.set(s, s * (0.6 + rng() * 0.8), s));
          return true;
        });
      }

      // Container (Hafen)
      if (def.deco.containers) {
        const cGeo = new THREE.BoxGeometry(6, 2.6, 2.4);
        const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.3 });
        const count = Math.round((i1 - i0) * 0.25);
        const inst = instances(cGeo, cMat, count, (i, k) => {
          const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
          const smp = track.samples[sIdx];
          const side = rng() < 0.5 ? -1 : 1;
          const dist = 16 + rng() * 40;
          const x = smp.p.x + smp.n.x * side * dist;
          const z = smp.p.z + smp.n.z * side * dist;
          const y = this.groundHeightAt(track, x, z);
          q.setFromAxisAngle(up, rng() < 0.5 ? 0 : Math.PI / 2);
          const stack = rng() < 0.3 ? 2 : 1;
          m4.compose(v.set(x, y + 1.3 * stack, z), q, sc.set(1, stack, 1));
          return true;
        });
        if (inst) {
          // Farben pro Instanz
          const palette = [0xb23a2a, 0x1f6fb2, 0x2a7a4a, 0xc8a24a, 0x7a7a84];
          for (let i = 0; i < inst.count; i++) { inst.setColorAt(i, col.setHex(palette[(rng() * palette.length) | 0])); }
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        }
      }

      // Laternen (emissive, nachtkarten)
      if (def.deco.lanterns) {
        const lGeo = new THREE.SphereGeometry(0.22, 8, 8);
        const lMat = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffcc77, emissiveIntensity: 2.4, roughness: 0.4 });
        const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.4, 5);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6, metalness: 0.5 });
        const count = Math.round((i1 - i0) * 0.18);
        // poles
        instances(poleGeo, poleMat, count, (i, k) => this.placeLantern(track, i0, i1, rng, m4, q, v, sc, k));
        const lamps = instances(lGeo, lMat, count, (i, k) => this.placeLantern(track, i0, i1, rng, m4, q, v, sc, k, true));
      }

      // Ballons (party)
      if (def.deco.balloons) {
        const bGeo = new THREE.SphereGeometry(0.5, 10, 10);
        const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
        const count = Math.round((i1 - i0) * 0.3);
        const inst = instances(bGeo, bMat, count, (i, k) => {
          const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
          const smp = track.samples[sIdx];
          const side = rng() < 0.5 ? -1 : 1;
          const dist = 9 + rng() * 25;
          const x = smp.p.x + smp.n.x * side * dist;
          const z = smp.p.z + smp.n.z * side * dist;
          const y = this.groundHeightAt(track, x, z) + 2 + rng() * 4;
          q.identity();
          m4.compose(v.set(x, y, z), q, sc.set(1, 1.2, 1));
          return true;
        });
        if (inst) {
          const palette = [0xff5577, 0xffcc33, 0x33ccff, 0x66ee66, 0xff8833];
          for (let i = 0; i < inst.count; i++) inst.setColorAt(i, col.setHex(palette[(rng() * palette.length) | 0]));
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        }
      }
    },

    placeLantern(track, i0, i1, rng, m4, q, v, sc, k, lampOnly) {
      const sIdx = (i0 + Math.floor(rng() * (i1 - i0))) % track.N;
      const smp = track.samples[sIdx];
      const side = (sIdx % 2) ? 1 : -1;
      const dist = track.width / 2 + 2.5;
      const x = smp.p.x + smp.n.x * side * dist;
      const z = smp.p.z + smp.n.z * side * dist;
      const y = this.groundHeightAt(track, x, z);
      q.identity();
      if (lampOnly) m4.compose(v.set(x, y + 3.4, z), q, sc.set(1, 1, 1));
      else m4.compose(v.set(x, y + 1.7, z), q, sc.set(1, 1, 1));
      return true;
    },

    groundHeightAt(track, x, z) {
      // Höhe der Strecke an nächstem Punkt + kleiner Offset (terrain follows track)
      const s = track.project({ x, y: 0, z }, 0);
      return track.at(s).p.y;
    },

    addStartLine(track, grp) {
      // Start-/Ziellinie: Schachbrett-Plane über die Fahrbahn bei s=0
      const a = track.at(0);
      const geo = new THREE.PlaneGeometry(track.width, 3);
      const c = document.createElement('canvas'); c.width = 64; c.height = 8;
      const g = c.getContext('2d');
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#111' : '#eee'; g.fillRect(i * 4, 0, 4, 4); g.fillStyle = i % 2 ? '#eee' : '#111'; g.fillRect(i * 4, 4, 4, 4); }
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
      const line = new THREE.Mesh(geo, mat);
      line.rotation.x = -Math.PI / 2;
      const yaw = Math.atan2(a.t.x, a.t.z);
      line.position.set(a.p.x, a.p.y + 0.03, a.p.z);
      line.rotation.z = -yaw;
      line.rotation.order = 'YXZ';
      grp.add(line);
    },

    buildStartLights(track) {
      if (this.startLights) { this.scene.remove(this.startLights); }
      const grp = new THREE.Group();
      const a = track.at(0);
      const yaw = Math.atan2(a.t.x, a.t.z);
      grp.position.set(a.p.x, a.p.y, a.p.z);
      grp.rotation.y = yaw;
      const lights = [];
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x000000, emissiveIntensity: 3, roughness: 0.3 });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), mat);
        bulb.position.set((i - 2) * 1.6, 5.2, 0);
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5, metalness: 0.6 }));
        housing.rotation.x = Math.PI / 2;
        housing.position.copy(bulb.position); housing.position.z -= 0.3;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.5, metalness: 0.6 }));
        pole.position.set((i - 2) * 1.6, 2.6, -0.3);
        grp.add(bulb, housing, pole);
        lights.push(mat);
      }
      // Gondel-Struktur
      const beam = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.6 }));
      beam.position.y = 5.9;
      grp.add(beam);
      this.scene.add(grp);
      this.startLights = { group: grp, mats: lights };
    },

    setStartLights(n) {
      if (!this.startLights) return;
      this.startLights.mats.forEach((m, i) => {
        if (i < n) { m.emissive.setHex(0xff2211); m.emissiveIntensity = 3; }
        else { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; }
      });
    },

    /* ---------- Chunk-Visibility nach Spielerposition (FPS-Chunking) ---------- */
    updateChunks(playerPos, track) {
      this.swayU.value = performance.now() * 0.001;
      if (!this.chunks.length) return;
      const CC = this.chunks.length;
      const per = track.N / CC;
      // Spieler-Chunk bestimmen
      const s = track.project(playerPos, 0);
      const playerChunk = Math.floor(s / track.length * CC) % CC;
      const ahead = G.settings.quality === 'niedrig' ? 1 : 2;
      const behind = G.settings.quality === 'niedrig' ? 0 : 1;
      for (let i = 0; i < CC; i++) {
        let d = i - playerChunk;
        if (d > CC / 2) d -= CC;
        if (d < -CC / 2) d += CC;
        const vis = d >= -behind && d <= ahead;
        this.chunks[i].visible = vis;
      }
    },

    /* ---------- Planare Spiegelung (Reflector) für nasse Fahrbahn ---------- */
    setupReflector(roadMesh) {
      if (this.reflector) this.disposeReflector();
      if (!G.settings.reflect) return;
      const rt = new THREE.WebGLRenderTarget(
        Math.max(256, Math.floor(this.renderer.domElement.width / 2)),
        Math.max(144, Math.floor(this.renderer.domElement.height / 2)),
        { type: THREE.HalfFloatType }
      );
      rt.texture.encoding = THREE.sRGBEncoding;
      this.reflectRT = rt;
      this.reflectCam = new THREE.PerspectiveCamera();
      this.reflector = roadMesh; // marker
      // Road-Material um planare Projektion erweitern (onBeforeCompile)
      const mat = roadMesh.material;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.tReflect = { value: rt.texture };
        shader.uniforms.uReflectOn = { value: 1.0 };
        shader.vertexShader = 'uniform mat4 textureMatrix;\nvarying vec4 vUvReflect;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n vUvReflect = textureMatrix * vec4( transformed, 1.0 );'
        );
        // Reflection braucht Welt-Position → nutzen wir gl_Position-basierte Screen-UV (einfach & robust)
        shader.fragmentShader = 'uniform sampler2D tReflect;\nuniform float uReflectOn;\nvarying vec4 vUvReflect;\n' + shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
           if (uReflectOn > 0.5) {
             vec2 refUv = gl_FragCoord.xy / vec2(${this.renderer.domElement.width}.0, ${this.renderer.domElement.height}.0);
             vec4 refl = texture2D(tReflect, refUv);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, refl.rgb, 0.35 * (1.0 - gl_FragColor.r * 0.2));
           }`
        );
        shader.uniforms.textureMatrix = { value: new THREE.Matrix4() };
      };
      mat.needsUpdate = true;
      this._reflectMat = mat;
    },

    renderReflection(mainCam, scene) {
      if (!this.reflectRT || !this._reflectMat) return;
      // gespiegelte Kamera über y=0 (Fahrbahn ist flach-ish; ok für arcade)
      const rc = this.reflectCam;
      rc.fov = mainCam.fov; rc.aspect = mainCam.aspect; rc.near = mainCam.near; rc.far = mainCam.far;
      rc.position.set(mainCam.position.x, -mainCam.position.y, mainCam.position.z);
      const dir = new THREE.Vector3(); mainCam.getWorldDirection(dir);
      rc.lookAt(rc.position.x + dir.x, -(rc.position.y + dir.y), rc.position.z + dir.z);
      rc.updateProjectionMatrix();
      rc.updateMatrixWorld();
      // chunks ausblenden die reflektiert werden sollen? nein — alles reflektieren außer Himmel unten
      const oldTarget = this.renderer.getRenderTarget();
      const roadVis = this.reflector ? this.reflector.visible : true;
      if (this.reflector) this.reflector.visible = false; // nasse Fahrbahn nicht selbst spiegeln
      this.renderer.setRenderTarget(this.reflectRT);
      this.renderer.render(scene, rc);
      this.renderer.setRenderTarget(oldTarget);
      if (this.reflector) this.reflector.visible = roadVis;
      this._reflectMat.uniforms && this._reflectMat.uniforms.tReflect && (this._reflectMat.uniforms.tReflect.value = this.reflectRT.texture);
    },

    disposeReflector() {
      if (this.reflectRT) { this.reflectRT.dispose(); this.reflectRT = null; }
      this.reflector = null; this._reflectMat = null;
    },

    /* ---------- Kamera-Shake ---------- */
    shake(amount) {
      if (!G.settings.shake) return;
      this._shake = Math.min(1.5, (this._shake || 0) + amount);
    },
    applyShake(cam, dt) {
      if (this._shake > 0.001) {
        this._shake = Math.max(0, this._shake - dt * 2.2);
        const s = this._shake * this._shake;
        cam.position.x += (Math.random() - 0.5) * s * 0.5;
        cam.position.y += (Math.random() - 0.5) * s * 0.4;
        cam.position.z += (Math.random() - 0.5) * s * 0.5;
      }
    },
  };

  G.World = World;
})();
