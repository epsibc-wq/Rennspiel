/* RENNSPIEL — props.js — echte Assets aus User-Upgrades: Kastanien-Bäume (Fotos-Texturen), Laternen, Snow-Mountain, Leuchtturm — made by epsimc */
'use strict';
(function () {
  const P = { trees: null, lanterns: null, mountain: null, lighthouse: null, leafTex: null, barkTex: null };
  G.PROPS = P;
  const loader = () => {
    const l = new GLTFLoader();
    if (window.DRACOLoader) {
      const d = new DRACOLoader(); d.setDecoderPath('js/vendor/draco/'); d.setDecoderConfig({ type: 'js' }); l.setDRACOLoader(d);
    }
    return l;
  };
  const tl = new THREE.TextureLoader();
  const loadTex = (url, srgb) => new Promise(res => tl.load(url, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));

  /* ASCII-STL parser (Leuchtturm) */
  function parseSTL(text) {
    const pos = [], nor = [];
    const lines = text.split(/\r?\n/);
    let nx = 0, ny = 0, nz = 0;
    for (const ln of lines) {
      const t = ln.trim();
      if (t.startsWith('facet normal')) { const p = t.split(/\s+/); nx = +p[2]; ny = +p[3]; nz = +p[4]; }
      else if (t.startsWith('vertex')) { const p = t.split(/\s+/); pos.push(+p[1], +p[2], +p[3]); nor.push(nx, ny, nz); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.computeBoundingBox();
    return g;
  }

  /* Kastanien-Baum: Stamm (Fototapete Rinde) + Krone aus echten Blatt-Atlanten */
  G.buildChestnutTree = function (leafTex, barkTex) {
    const g = new THREE.Group();
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 3.6, 8, 1);
    trunkGeo.translate(0, 1.8, 0);
    const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 0.06, roughness: 0.9 });
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    g.add(trunk);
    const leafGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
    const canopy = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(leafGeo, leafMat);
      m.position.set(0, 4.1 + (i % 2) * 0.5, 0);
      m.rotation.y = i * Math.PI / 5;
      m.rotation.z = (i % 2 ? 0.35 : -0.2);
      canopy.add(m);
    }
    g.add(canopy);
    return g;
  };

  G.loadProps = function () {
    const jobs = [];
    jobs.push(loadTex('textures/EU43lef1.png', true).then(t => { P.leafTex = t; }));
    jobs.push(loadTex('textures/EU43brk1.png', true).then(t => { P.barkTex = t; }));
    jobs.push(fetch('models/lanterns.glb').then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => loader().parse(b, '', res, rej))).then(g => { P.lanterns = g.scene; }).catch(() => {}));
    jobs.push(fetch('models/snowmountain.glb').then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => loader().parse(b, '', res, rej))).then(g => { P.mountain = g.scene; }).catch(() => {}));
    jobs.push(fetch('models/lighthouse.stl').then(r => r.text()).then(t => { P.lighthouse = parseSTL(t); }).catch(() => {}));
    return Promise.all(jobs);
  };

  /* Instanced Streuung: Bäume im Ring um die Strecke + Hintergrundwald */
  G.scatterTrees = function (grp, data, count, tint) {
    if (!P.leafTex || !P.barkTex || count <= 0) return;
    const tree = G.buildChestnutTree(P.leafTex, P.barkTex);
    const trunks = [], leaves = [];
    tree.traverse(o => { if (o.isMesh) (o.geometry.type === 'CylinderGeometry' ? trunks : leaves).push(o); });
    const trunkGeo = trunks[0].geometry, leafGeo = leaves[0].geometry;
    const trunkMat = trunks[0].material, leafMat = leaves[0].material;
    const N = count;
    const ti = new THREE.InstancedMesh(trunkGeo, trunkMat, N);
    const li = new THREE.InstancedMesh(leafGeo, leafMat, N * 5);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3();
    const b = data.bbox;
    let k = 0;
    for (let i = 0; i < N; i++) {
      const s = data.P[randInt(0, data.P.length - 1)];
      const side = i % 2 ? 1 : -1;
      const off = data.halfW + 6 + Math.random() * 46;
      const x = s.x - s.tz * off * side + rand(-8, 8), z = s.z + s.tx * off * side + rand(-8, 8);
      const sc = rand(0.7, 1.5);
      Q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, 0));
      S.set(sc, sc * rand(0.85, 1.25), sc);
      Pv.set(x, 0, z);
      M.compose(Pv, Q, S);
      ti.setMatrixAt(i, M);
      const col = tint ? new THREE.Color(tint).multiplyScalar(rand(0.85, 1.15)) : new THREE.Color(1, 1, 1);
      for (let c = 0; c < 5; c++) { li.setMatrixAt(k, M); li.setColorAt(k, col); k++; }
    }
    ti.instanceMatrix.needsUpdate = true; li.instanceMatrix.needsUpdate = true;
    if (li.instanceColor) li.instanceColor.needsUpdate = true;
    ti.castShadow = true; li.castShadow = false;
    grp.add(ti); grp.add(li);
  };

  /* Laternen entlang der Strecke (Nacht/Dämmerung) */
  G.scatterLanterns = function (grp, data, count) {
    if (!P.lanterns) return;
    const tpl = P.lanterns;
    const box = new THREE.Box3().setFromObject(tpl);
    const size = new THREE.Vector3(); box.getSize(size);
    const sc = 6 / Math.max(size.x, size.z, 0.001);
    const N = count;
    const Q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const s = data.P[Math.floor(i * data.P.length / N) % data.P.length];
      const side = i % 2 ? 1 : -1;
      const off = data.halfW + 2.6;
      const clone = tpl.clone(true);
      clone.position.set(s.x - s.tz * off * side, 0, s.z + s.tx * off * side);
      clone.rotation.y = Math.atan2(s.tx, s.tz);
      clone.scale.setScalar(sc);
      grp.add(clone);
    }
  };

  /* Snow-Mountain als Background-Kette + Leuchtturm */
  G.placeScenery = function (grp, data, def, night) {
    const map = def.map || def.theme;
    if (P.mountain && (map === 'winter' || map === 'alpen')) {
      for (let i = 0; i < 4; i++) {
        const c = P.mountain.clone(true);
        const a = i * Math.PI / 2 + 0.4;
        const d = Math.max(data.bbox.max.x - data.bbox.min.x, data.bbox.max.z - data.bbox.min.z) * 0.9 + 420;
        c.position.set(Math.sin(a) * d, -8, Math.cos(a) * d);
        c.rotation.y = a + Math.PI;
        c.scale.setScalar(rand(0.9, 1.3));
        grp.add(c);
      }
    }
    if (def.id === 'bergpass') {
      // Die Berge bilden die Strecke: Grat-Wände + Tunnelbohrung als billige prozedurale Felsen
      // (keine 188k-Dreieck-Klone — das sprengt den Speicher), mit Nutzer-Stein-Textur
      const st = new THREE.TextureLoader().load('textures/EU43stp1.jpg');
      st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(3, 2); st.encoding = THREE.sRGBEncoding;
      const rockMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, map: st, roughness: 0.95, flatShading: true });
      const mkRock = (r, h, seed) => {
        const g = new THREE.CylinderGeometry(r * 0.5, r, h, 9, 3);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const a = Math.atan2(z, x);
          const k = 1 + Math.sin(a * 5 + seed) * 0.18 + Math.sin(y * 0.35 + a * 3) * 0.1;
          p.setXYZ(i, x * k, y, z * k);
        }
        g.computeVertexNormals();
        return g;
      };
      for (let s = 0; s < data.total; s += 240) {
        const q = data.at(s);
        if ((q.y || 0) < 14) continue;
        for (const side of [1, -1]) {
          const h = rand(50, 85);
          const m = new THREE.Mesh(mkRock(h * 0.85, h, rand(0, 9)), rockMat);
          const off = data.halfW + 10 + h * 0.5;
          m.position.set(q.x - q.tz * off * side, (q.y || 0) - 8, q.z + q.tx * off * side);
          m.rotation.y = rand(0, TAU);
          grp.add(m);
        }
      }
      const t0 = data.total * 0.72, t1 = data.total * 0.84;
      for (let s = t0; s < t1; s += 16) {
        const q = data.at(s);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(data.halfW + 5, 4.5, 10, 28, Math.PI), rockMat);
        arch.position.set(q.x, (q.y || 0) - 1, q.z);
        arch.rotation.y = Math.atan2(q.tx, q.tz);
        grp.add(arch);
        for (const side of [1, -1]) {
          const m = new THREE.Mesh(mkRock(14, 34, rand(0, 9)), rockMat);
          const off = data.halfW + 6 + 7;
          m.position.set(q.x - q.tz * off * side, (q.y || 0) - 6, q.z + q.tx * off * side);
          m.rotation.y = rand(0, TAU);
          grp.add(m);
        }
      }
    }
    if (P.lighthouse && (map === 'kueste' || map === 'canyon')) {
      const m = new THREE.Mesh(P.lighthouse, new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.8 }));
      const box = P.lighthouse.boundingBox; const size = new THREE.Vector3(); box.getSize(size);
      const sc = 26 / Math.max(size.y, 0.001);
      m.scale.setScalar(sc);
      const q = data.at(data.total * 0.25);
      const off = data.halfW + 60;
      m.position.set(q.x - q.tz * off, 0, q.z + q.tx * off);
      grp.add(m);
    }
    if (P.lanterns && (night || def.theme === 'dusk')) G.scatterLanterns(grp, data, 14);
    if (map === 'herbst') G.scatterTrees(grp, data, 220, '#c96a1e');
    else if (map === 'winter') G.scatterTrees(grp, data, 160, '#dfe8f2');
    else if (map === 'horizon' || map === 'alpen') G.scatterTrees(grp, data, 180, null);
    else if (map === 'canyon') G.scatterTrees(grp, data, 60, '#8a6a3a');
  };

  /* in die Landschaft einhängen (nach extra.js-Wrapper) */
  const prev = World.buildLandscape;
  World.buildLandscape = function (grp, data, def, night) {
    prev.call(this, grp, data, def, night);
    try { G.placeScenery(grp, data, def, night); } catch (e) { console.warn('props', e); }
  };

  /* Load sofort beim Parsen starten; Demo bei späterem Mountain-Nachladen neu bauen */
  const ready = {};
  G.loadProps().then(() => {
    if (P.mountain && !ready.m && typeof Race !== 'undefined' && Race.state === 'demo') {
      ready.m = true;
      try { Main.startDemo(); } catch (e) { /* egal */ }
    }
  });
})();