/* RENNSPIEL — models.js — echte GLB-Fahrzeuge (lazy loading, Draco, Normalisierung) — made by epsimc */
'use strict';
(function () {
  const MODELS = {
    nsx:     { file: 'models/nsx.glb',     rotY: 0,   len: 4.5 },
    rrsport: { file: 'models/rrsport.glb', rotY: Math.PI, len: 4.8 },
    r8lms:   { file: 'models/r8lms.glb',   rotY: 0,   len: 4.5 },
    c44:     { file: 'models/c44.glb',     rotY: 0,   len: 4.4 },
    gtr:     { file: 'models/gtr.glb',     rotY: Math.PI, len: 4.7, fix: 'gtr', wheels: { R: 0.36, w: 0.32, track: 0.88, fz: 1.45, rz: -1.45 } }
  };
  G.MODELS = MODELS;
  G.carModels = {};

  let dracoLoader = null;
  function getLoader() {
    const loader = new GLTFLoader();
    if (window.DRACOLoader) {
      if (!dracoLoader) {
        dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('js/vendor/draco/');
        dracoLoader.setDecoderConfig({ type: 'js' });
      }
      loader.setDRACOLoader(dracoLoader);
    }
    return loader;
  }

  G.loadCarModel = function (id) {
    if (G.carModels[id]) return Promise.resolve(G.carModels[id]);
    const m = MODELS[id];
    if (!m) return Promise.resolve(null);
    return fetch(m.file).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(buf => new Promise((res, rej) => getLoader().parse(buf, '', res, rej))).then(gltf => {
      const root = gltf.scene;
      // "Platte"-Meshes entfernen: einige Modelle (z.B. GT-R) enthalten eine riesige flache
      // Grundplatte, die im Spiel als Weisser-Taler sichtbar ist und die Scale-Normalisierung ruiniert
      const kill = [];
      root.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        const b = new THREE.Box3().setFromObject(o); const s = new THREE.Vector3(); b.getSize(s);
        if (s.y < 0.25 && s.x * s.z > 4) kill.push(o);
      });
      kill.forEach(o => { if (o.parent) o.parent.remove(o); if (o.geometry) o.geometry.dispose(); });
      // Normalisieren: Länge = m.len, Fahrzeugforward +Z, Boden y=0, mittig
      let box = new THREE.Box3().setFromObject(root);
      let size = new THREE.Vector3(); box.getSize(size);
      const longAxis = size.x > size.z ? 'x' : 'z';
      let rotY = m.rotY || 0;
      if (longAxis === 'x') rotY += Math.PI / 2;
      const scale = m.len / Math.max(size.x, size.z);
      root.scale.setScalar(scale);
      root.rotation.y = rotY;
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const c = new THREE.Vector3(); box.getCenter(c);
      root.position.set(-c.x, -box.min.y, -c.z);
      const holder = new THREE.Group();
      holder.add(root);
      if (m.fix === 'gtr') {
        // GT-R-Modell reparieren: 'plate'-Material unsichtbar, kaputte Wheel/Disc-Objekte ausblenden,
        // Platten-Flächen aus body_4 herausschneiden (Index-Surgery), saubere prozedurale Räder ansetzen
        root.traverse(o => {
          if (!o.isMesh) return;
          const nm = (o.name || '').toLowerCase();
          if (/wheel|brake|nismo|disc/.test(nm)) { o.visible = false; return; }
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(mm => { if (mm && /plate|grid/i.test(mm.name || '')) mm.visible = false; });
          if (nm === 'body_4' && o.geometry.index) {
            const g = o.geometry, pos = g.attributes.position, idx = g.index.array;
            const b = new THREE.Box3().setFromBufferAttribute(pos); const s = new THREE.Vector3(); b.getSize(s);
            const tx = 0.26 * s.x, tz = 0.53 * s.z;
            const keep = [];
            for (let i = 0; i < idx.length; i += 3) {
              const a = idx[i], b2 = idx[i + 1], c = idx[i + 2];
              const ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b2), bz = pos.getZ(b2), cx = pos.getX(c), cz = pos.getZ(c);
              if (Math.abs(ax) > tx || Math.abs(bx) > tx || Math.abs(cx) > tx ||
                  Math.abs(az) > tz || Math.abs(bz) > tz || Math.abs(cz) > tz) continue;
              keep.push(a, b2, c);
            }
            g.setIndex(keep);
            g.attributes.position.needsUpdate = true;
          }
        });
      }
      /* Drehende Räder für ALLE Modelle: Achs-Positionen aus der Geometrie erkennen (seitliche
         Extrempunkte unten) und dort synthetische Räder aufsetzen — die Modell-Räder drehen
         nämlich nie (Pivot unbekannt bzw. in der Karosserie eingebaut) */
      const wheelGroups = [];
      if (m.wheels) {
        // explizite Rad-Konfiguration pro Auto (Reifen passend zum Fahrzeug)
        const W = m.wheels;
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.9 });
        const rimMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 1, roughness: 0.3 });
        for (const sx of [1, -1]) for (const zz of [W.fz, W.rz]) {
          const wg = new THREE.Group(); wg.name = 'wheelSyn'; wg.position.set(sx * W.track, W.R, zz); holder.add(wg);
          const t = new THREE.Mesh(new THREE.CylinderGeometry(W.R, W.R, W.w, 26), tireMat); t.rotation.z = Math.PI / 2; wg.add(t);
          const r = new THREE.Mesh(new THREE.CylinderGeometry(W.R * 0.62, W.R * 0.62, W.w + 0.02, 18), rimMat); r.rotation.z = Math.PI / 2; wg.add(r);
          wheelGroups.push(wg);
        }
      } else {
        root.updateMatrixWorld(true);
        const box2 = new THREE.Box3().setFromObject(root);
        const s2 = new THREE.Vector3(); box2.getSize(s2);
        const halfX = s2.x / 2, sY = s2.y;
        const latZ = [], latY = [];
        const vv = new THREE.Vector3();
        root.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.visible === false) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i += 5) {
            vv.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
            if (Math.abs(vv.x) > halfX * 0.8 && vv.y > 0.02 && vv.y < sY * 0.6) { latZ.push(vv.z); latY.push(vv.y); }
          }
        });
        const mean = a => a.length ? a.reduce((p, c) => p + c, 0) / a.length : 0;
        const frontZ = latZ.filter(z => z > 0.2), rearZ = latZ.filter(z => z < -0.2);
        const fz = frontZ.length > 40 ? mean(frontZ) : s2.z * 0.31;
        const rz = rearZ.length > 40 ? mean(rearZ) : -s2.z * 0.31;
        const R = Math.max(0.24, Math.min(0.5, mean(latY) || 0.34));
        const xPos = Math.max(0.5, halfX - 0.13);
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.9 });
        const rimMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 1, roughness: 0.3 });
        for (const sx of [1, -1]) for (const zz of [fz, rz]) {
          const wg = new THREE.Group(); wg.name = 'wheelSyn'; wg.position.set(sx * xPos, R, zz); holder.add(wg);
          const t = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.26, 26), tireMat); t.rotation.z = Math.PI / 2; wg.add(t);
          const r = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.28, 18), rimMat); r.rotation.z = Math.PI / 2; wg.add(r);
          wheelGroups.push(wg);
        }
      }
      const wheels = wheelGroups;
      root.traverse(o => { if (o.isMesh) o.castShadow = true; });
      const entry = { root: holder, wheels, template: holder };
      G.carModels[id] = entry;
      return entry;
    });
  };

  G.preloadCarModels = function (ids) {
    // Dev-/Schwachgerät-Filter: ?only=nsx lädt genau EIN Modell (Tests + langsame Geräte)
    let only = null;
    try { only = new URLSearchParams(location.search).get('only'); } catch (e) {}
    let list = ids || Object.keys(MODELS);
    if (only && MODELS[only]) list = [only];
    return list.reduce((p, id) => p.then(() => G.loadCarModel(id).catch(() => null)), Promise.resolve());
  };

  /* Model-Instanz im Format des prozeduralen Builders: {group, bodyGroup, wheels, paint, tailMat, ...} */
  G.instantiateModel = function (typeId, cfg) {
    cfg = cfg || {};
    const e = G.carModels[typeId];
    if (!e) return null;
    const group = new THREE.Group();
    const root = e.template.clone(true);
    const paintMats = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const conv = mat => {
        const c = mat.clone();
        if (/palette|body|paint|lack|karosser|carrosserie|cover/i.test(c.name || '') || (/map/.test('' + (c.map ? 'map' : '')) && !c.transmission && (c.roughness || 0) < 0.6)) paintMats.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    // Lack-Färbung NUR wenn der Nutzer sie selbst gewählt hat (Garage-Slider setzt cfg.custom) —
    // Serien-Farbeitation der GLB-Modelle bleibt sonst erhalten ("Design-Fehler" vermieden)
    if (paintMats.length && cfg.custom && cfg.hue != null) {
      const col = hslColor(cfg.hue, 0.62, 0.52);
      paintMats.forEach(mm => { mm.color = col.clone(); mm.needsUpdate = true; });
    }
    const bodyGroup = new THREE.Group();
    bodyGroup.add(root);
    group.add(bodyGroup);
    // Synthetische Räder (drehend): in loadCarModel an erkannten Achs-Positionen angehängt
    const wheels = [];
    root.traverse(o => { if (o.name === 'wheelSyn') wheels.push(o); });
    const stubMat = () => ({ transparent: true, opacity: 1, color: new THREE.Color(0x111111), emissive: new THREE.Color(0x000000), emissiveIntensity: 1, metalness: 0, roughness: 0.4, depthWrite: true, needsUpdate: false });
    return {
      group, bodyGroup, wheels,
      paint: paintMats[0] || stubMat(),
      accentMat: paintMats[0] || stubMat(),
      glassMat: stubMat(), headMat: stubMat(),
      tailMat: stubMat(),
      glowMesh: null, coneMat: stubMat(),
      wheelR: 0.36
    };
  };

  /* Neigungs-Lenkung am Handy: gamma -> Achse; optional in Einstellungen */
  G.tiltAxis = 0;
  window.addEventListener('deviceorientation', ev => {
    if (!G.settings || !G.settings.tilt) { G.tiltAxis = 0; return; }
    const g = ev.gamma || 0;
    G.tiltAxis = Math.max(-1, Math.min(1, g / 22));
  });
  G.enableTilt = function (on) {
    if (!on) { G.settings.tilt = false; return Promise.resolve(); }
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      return DeviceOrientationEvent.requestPermission().then(st => { G.settings.tilt = st === 'granted'; return G.settings.tilt; }).catch(() => { G.settings.tilt = false; return false; });
    }
    G.settings.tilt = true;
    return Promise.resolve(true);
  };

  /* Tilt in die Rennen einweben: Race.update einmal wrappen */
  const _upd = Race.update;
  Race.update = function (dt) {
    if (G.settings && G.settings.tilt) {
      const a = G.tiltAxis;
      const l = a < -0.12, r = a > 0.12;
      if (l || r) { this.keys.a = !!this.keys.a || l; this.keys.d = !!this.keys.d || r; }
    }
    return _upd.call(this, dt);
  };
})();