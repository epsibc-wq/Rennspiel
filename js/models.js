/* Eigene GLB-Autos: laden, ausrichten und wie die anderen Autos ansteuerbar machen */
'use strict';
(function () {
  const DEFS = {
    nsx: { type: { id: 'import_nsx', name: 'Import Coupé', price: 0, top: 63, accel: 15.5, grip: 1.35, brake: 19, cls: 'sport', desc: 'Dein eigenes 3D-Modell: flacher Mittelmotor-Sportwagen.' }, length: 4.5,
      paint: /^body$|sidemirror/i, glass: /glass$|^glassb$/i, tail: /taillight/i, head: /headlight/i, accent: /brakes/i },
    suv: { type: { id: 'import_suv', name: 'Import SUV', price: 0, top: 54, accel: 11.5, grip: 1.05, brake: 16, cls: 'muscle', desc: 'Dein eigenes 3D-Modell: schwerer, stabiler Geländewagen.' }, length: 4.9,
      paint: /car paint/i, glass: /^glass|transparent|trasnsparent/i, tail: /tail light/i, head: /head light/i, accent: /red metal/i }
  };
  const ready = {};
  for (const [key, d] of Object.entries(DEFS)) {
    d.type.model = key;
    G.CAR_TYPES.push(d.type);
    const bytes = Uint8Array.from(atob(window.MODELS[key]), c => c.charCodeAt(0));
    delete window.MODELS[key];
    new THREE.GLTFLoader().parse(bytes.buffer, '', gltf => { ready[key] = prepare(gltf.scene, d); }, err => console.error('Modell ' + key, err));
  }

  const box = o => new THREE.Box3().setFromObject(o);
  const center = o => box(o).getCenter(new THREE.Vector3());

  // einmalig: Front nach +z, richtige Länge, Räder auf dem Boden, Drehpunkte in Radmitte
  function prepare(scene, d) {
    const root = new THREE.Group(); root.add(scene); root.updateMatrixWorld(true);
    const nodes = scene.children.slice();
    const wheels = nodes.filter(n => /wheel|^[FB][LR]T$/i.test(n.name));
    const front = wheels.filter(n => /^F/i.test(n.name)), back = wheels.filter(n => /^B/i.test(n.name));
    const mid = list => list.reduce((v, n) => v.add(center(n)), new THREE.Vector3()).divideScalar(list.length);
    const dir = mid(front).sub(mid(back));
    scene.rotation.y = -Math.atan2(dir.x, dir.z);
    root.updateMatrixWorld(true);
    let b = box(scene);
    scene.scale.setScalar(d.length / (b.max.z - b.min.z));
    root.updateMatrixWorld(true);
    b = box(scene);
    const c = b.getCenter(new THREE.Vector3());
    scene.position.set(-c.x, -b.min.y, -c.z);
    root.updateMatrixWorld(true);
    const pivots = front.concat(back).map(w => {
      const p = new THREE.Group(), s = box(w).getSize(new THREE.Vector3());
      p.position.copy(center(w)); p.userData.r = s.y / 2; p.name = 'pivot';
      root.add(p); p.updateMatrixWorld(true); p.attach(w);
      return p;
    });
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { root, pivots, height: b.max.y - b.min.y, width: b.max.x - b.min.x };
  }

  const build = G.buildCarMesh;
  G.buildCarMesh = function (typeId, cfg) {
    const t = G.carType(typeId), d = t.model && DEFS[t.model], src = d && ready[t.model];
    if (!src) return build.call(this, typeId, cfg);
    cfg = cfg || defaultCarCfg();
    const group = new THREE.Group(), bodyGroup = new THREE.Group(), model = src.root.clone(true);
    const used = {}, mats = new Map();
    model.traverse(o => {
      if (!o.isMesh) return;
      const name = o.material.name.trim();
      if (!mats.has(name)) {
        const m = o.material.clone(); mats.set(name, m);
        for (const role of ['paint', 'glass', 'tail', 'head', 'accent']) if (d[role].test(name)) { (used[role] = used[role] || []).push(m); break; }
      }
      o.material = mats.get(name);
    });
    const first = (role, fallback) => (used[role] && used[role][0]) || fallback || new THREE.MeshStandardMaterial();
    const paint = first('paint'), accentMat = first('accent'), glassMat = first('glass'), tailMat = first('tail'), headMat = first('head');
    if (cfg.custom) (used.paint || []).forEach(m => m.color.copy(hslColor(cfg.hue, 0.8, 0.48)));
    if (cfg.accent && cfg.accent !== '#00e0ff') accentMat.color.set(cfg.accent);
    (used.glass || []).forEach(m => { m.transparent = true; m.opacity = 0.35 + (cfg.glass ?? 55) / 100 * 0.6; });
    tailMat.emissive.set(0xff1020); tailMat.emissiveIntensity = 1.8;

    const size = (cfg.wheel || 100) / 100, lift = (30 - (cfg.ride ?? 30)) * 0.0015;
    const pivots = model.children.filter(o => o.name === 'pivot');
    const wheelR = src.pivots[0].userData.r * size;
    for (const p of pivots) { group.add(p); p.scale.setScalar(size); p.position.y = wheelR; }
    bodyGroup.add(model); bodyGroup.position.y = lift + wheelR - src.pivots[0].userData.r;
    group.add(bodyGroup);

    if (cfg.spoiler) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(src.width * 0.8, 0.05, 0.35), new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.4 }));
      const y = src.height * (t.model === 'suv' ? 1.03 : 0.88), z = -d.length * (t.model === 'suv' ? 0.36 : 0.44);
      wing.position.set(0, y, z); bodyGroup.add(wing);
      for (const s of [1, -1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.1), wing.material); leg.position.set(s * src.width * 0.28, y - 0.12, z); bodyGroup.add(leg); }
    }
    let glowMesh = null;
    if (cfg.glow) {
      glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(src.width + 0.6, d.length + 0.6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: hslColor(cfg.glowHue, 1, 0.5), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      glowMesh.position.y = 0.035; group.add(glowMesh);
    }
    const coneMat = new THREE.MeshBasicMaterial({ visible: false });
    return { group, bodyGroup, wheels: pivots, paint, accentMat, glassMat, tailMat, glowMesh, headMat, coneMat, wheelR };
  };
})();
