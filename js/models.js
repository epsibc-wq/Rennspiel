/* RENNSPIEL — models.js — echte GLB-Fahrzeuge (lazy loading, Draco, Normalisierung) — made by epsimc */
'use strict';
(function () {
  const MODELS = {
    nsx:     { file: 'models/nsx.glb',     rotY: 0,   len: 4.5 },
    rrsport: { file: 'models/rrsport.glb', rotY: Math.PI, len: 4.8 },
    r8lms:   { file: 'models/r8lms.glb',   rotY: 0,   len: 4.5 },
    c44:     { file: 'models/c44.glb',     rotY: 0,   len: 4.4 },
    gtr:     { file: 'models/gtr.glb',     rotY: 0,   len: 4.7 }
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
      const wheels = [];
      holder.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          const nm = ((o.name || '') + '|' + ((o.parent && o.parent.name) || '')).toLowerCase();
          if (/wheel|rim|reifen|felge|tire|pneu/.test(nm)) wheels.push(o);
        }
      });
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
    // GLB-Räder bewusst NICHT rotieren: deren Pivot ist unbekannt, Drehen um den falschen
    // Ursprung lässt Räder davonfliegen ("Design-Fehler") — stehende Räder sehen gut aus
    const wheels = [];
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