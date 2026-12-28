/* RENNSPIEL — cars.js — car types, procedural mesh builder, garage — made by epsimc */
'use strict';

G.CAR_TYPES = [
  { id: 'start', name: 'Fuchs GT', price: 0, top: 46, accel: 9.5, grip: 1.0, brake: 15, cls: 'sport', desc: 'Solider Allrounder. Verzeiht Fehler und holt auf, was verschenkt wurde.' },
  { id: 'muskel', name: 'Brüller 500', price: 2500, top: 52, accel: 11.5, grip: 0.82, brake: 13, cls: 'muscle', desc: 'Bradende Straßen-Waffe. Top-Speed-Spezialist — Grip ist eine Empfehlung.' },
  { id: 'sport', name: 'Sturmvogel RS', price: 6000, top: 56, accel: 13.5, grip: 1.18, brake: 17, cls: 'sport', desc: 'Ausgewogenes Sportwagen-Chassis mit besserem Grip und direkterer Lenkung.' },
  { id: 'formel', name: 'Gelbwaspel F1', price: 12000, top: 58, accel: 16.5, grip: 1.5, brake: 22, cls: 'formula', desc: 'Reines Formel-Chassis: bestes Handling, stärkste Bremse.' },
  { id: 'hyper', name: 'Nachtschatten X', price: 25000, top: 66, accel: 17.5, grip: 1.32, brake: 20, cls: 'hyper', desc: 'Hypercar mit 237 km/h Endlagengeschwindigkeit. Düsterer Lack, harte Pace.' }
];
G.carType = id => G.CAR_TYPES.find(t => t.id === id) || G.CAR_TYPES[0];

/* effective stats incl. tuning modifiers */
G.effectiveStats = function (typeId, cfg) {
  const t = G.carType(typeId);
  const ride = cfg ? cfg.ride : 50, wheel = cfg ? cfg.wheel : 100, spoiler = cfg ? cfg.spoiler : false;
  let top = t.top, accel = t.accel, grip = t.grip, brake = t.brake;
  top *= 1 + (ride / 100) * 0.025;              // tieflegung: weniger luftwiderstand
  grip *= 1 + (100 - ride) / 100 * 0.07;        // tieflegung: mehr grip
  accel *= 1 - (wheel - 100) * 0.004;           // größere reifen: mehr rollwiderstand
  grip *= 1 + (wheel - 100) * 0.003;
  if (spoiler) { grip *= 1.07; top *= 0.975; }
  return { top, accel, grip, brake };
};

/* ---------------- procedural car mesh ---------------- */
function hslColor(h, s, l) { return new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l); }

G.buildCarMesh = function (typeId, cfg) {
  const t = G.carType(typeId);
  cfg = cfg || defaultCarCfg();
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const paint = new THREE.MeshPhysicalMaterial({
    color: hslColor(cfg.hue, 0.72, 0.5), metalness: 0.78, roughness: 0.28,
    roughnessMap: TEX.flake(), clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.35
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.accent || '#00e0ff'), metalness: 0.6, roughness: 0.35, emissive: new THREE.Color(cfg.accent || '#00e0ff'), emissiveIntensity: 0.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a0f18, metalness: 0.9, roughness: 0.12, transparent: true, opacity: 0.55 + (cfg.glass ?? 55) / 100 * 0.4, envMapIntensity: 1.6, clearcoat: 1 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.tread(), bumpMap: TEX.tread(), bumpScale: 0.03, roughness: 0.95 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.carbon(), roughness: 0.5, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 1, roughness: 0.22, envMapIntensity: 1.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff6e0, emissiveIntensity: 2.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff2233, emissiveIntensity: 1.8 });

  const wheels = [];
  const wheelR = 0.36 * (cfg.wheel / 100);
  const rideOff = 0.10 - (cfg.ride / 100) * 0.16;
  bodyGroup.position.y = rideOff;

  const L = t.cls === 'muscle' ? 4.8 : t.cls === 'hyper' ? 4.6 : 4.4;
  const W = t.cls === 'hyper' ? 2.1 : t.cls === 'muscle' ? 2.0 : 1.9;

  if (t.cls === 'formula') {
    /* open-wheel: narrow tub + nose cone + wings */
    const tub = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 2.6), paint);
    tub.position.set(0, 0.55, -0.1); tub.castShadow = true; bodyGroup.add(tub);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.6, 8), paint);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.5, 1.9); nose.castShadow = true; bodyGroup.add(nose);
    const fw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.75), accentMat);
    fw.position.set(0, 0.28, 2.35); bodyGroup.add(fw);
    const rw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.55), accentMat);
    rw.position.set(0, 1.05, -1.75); bodyGroup.add(rw);
    for (const side of [1, -1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.55, 0.3), accentMat);
      strut.position.set(side * 0.5, 0.78, -1.75); bodyGroup.add(strut);
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 1.1), paint);
      pod.position.set(side * 0.55, 0.5, -0.5); bodyGroup.add(pod);
    }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), accentMat);
    helmet.position.set(0, 0.86, 0.15); bodyGroup.add(helmet);
    // wheels outside body
    const wpos = [[1.0, 1.45], [-1.0, 1.45], [1.0, -1.5], [-1.0, -1.5]];
    wpos.forEach(([x, z]) => { const w = makeWheel(wheelR * 0.92, 0.34, tireMat, accentMat); w.position.set(x, wheelR * 0.92, z); group.add(w); wheels.push(w); });
  } else {
    /* closed body: extruded side profile */
    const prof = {
      sport: [[-2.2, 0.30], [-2.2, 0.80], [-1.7, 0.88], [-0.9, 1.30], [0.1, 1.32], [0.9, 0.78], [2.2, 0.72], [2.2, 0.30]],
      muscle: [[-2.4, 0.32], [-2.4, 0.95], [-1.0, 1.02], [-0.55, 1.36], [0.55, 1.36], [1.0, 0.95], [2.4, 0.85], [2.4, 0.32]],
      hyper: [[-2.3, 0.22], [-2.3, 0.62], [-1.1, 0.74], [-0.3, 1.06], [0.5, 1.06], [1.2, 0.66], [2.35, 0.55], [2.35, 0.22]]
    }[t.cls] || [[-2.2, 0.3], [-2.2, 0.8], [-0.9, 1.3], [0.9, 0.8], [2.2, 0.7], [2.2, 0.3]];
    const shape = new THREE.Shape();
    shape.moveTo(prof[0][0], prof[0][1]);
    for (let i = 1; i < prof.length; i++) shape.lineTo(prof[i][0], prof[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2, steps: 1 });
    geo.translate(0, 0, -W / 2);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, paint);
    body.castShadow = true;
    bodyGroup.add(body);
    /* window band */
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.34, t.cls === 'muscle' ? 1.5 : 1.7), glassMat);
    band.position.set(0, t.cls === 'hyper' ? 0.92 : 1.08, t.cls === 'muscle' ? -0.1 : 0.0);
    bodyGroup.add(band);
    /* side accent stripe */
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.1, L * 0.8), accentMat);
    stripe.position.set(0, 0.52, 0); bodyGroup.add(stripe);
    /* wheels */
    const wx = W / 2 + 0.06;
    const wb = t.cls === 'muscle' ? 1.55 : 1.45;
    [[wx, wb], [-wx, wb], [wx, -wb], [-wx, -wb]].forEach(([x, z]) => {
      const w = makeWheel(wheelR, 0.3, tireMat, accentMat);
      w.position.set(x, wheelR, z);
      group.add(w); wheels.push(w);
    });
    /* spoiler */
    if (cfg.spoiler) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.08, 0.5), accentMat);
      wing.position.set(0, 1.18, -L / 2 + 0.35); bodyGroup.add(wing);
      for (const side of [1, -1]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.12), accentMat);
        st.position.set(side * W * 0.35, 0.98, -L / 2 + 0.35); bodyGroup.add(st);
      }
    }
    /* lights */
    for (const side of [1, -1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.1), headMat);
      hl.position.set(side * W * 0.3, t.cls === 'hyper' ? 0.5 : 0.62, L / 2 - 0.02);
      bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.08), tailMat);
      tl.position.set(side * W * 0.28, t.cls === 'hyper' ? 0.48 : 0.66, -L / 2 + 0.02);
      bodyGroup.add(tl);
    }
  }
  /* detail package: mirrors, splitter, diffuser, exhaust, antenna, decals, contact shadow */
  const halfWBody = t.cls === 'formula' ? 0.42 : W / 2;
  const num = (typeId.charCodeAt(0) * 7 + typeId.length * 13) % 89 + 1;
  for (const side of [1, -1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), carbonMat);
    stalk.position.set(side * (halfWBody + 0.12), 0.98, 0.72); bodyGroup.add(stalk);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.24), paint);
    mirror.position.set(side * (halfWBody + 0.22), 1.02, 0.72); bodyGroup.add(mirror);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshStandardMaterial({
      map: TEX.decal(num, cfg.accent || '#00e0ff'), transparent: true, roughness: 0.4, metalness: 0.2,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
    }));
    decal.position.set(side * (halfWBody + 0.015), 0.7, -0.1);
    decal.rotation.y = side * Math.PI / 2;
    bodyGroup.add(decal);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.34, 8), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.26, 0.4, -L / 2 - 0.06); bodyGroup.add(pipe);
  }
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(t.cls === 'formula' ? 1.7 : W * 0.94, 0.06, 0.55), carbonMat);
  splitter.position.set(0, 0.24, L / 2 - 0.02); bodyGroup.add(splitter);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(t.cls === 'formula' ? 1.3 : W * 0.8, 0.18, 0.5), carbonMat);
  diffuser.position.set(0, 0.28, -L / 2 + 0.08); bodyGroup.add(diffuser);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 5), chromeMat);
  antenna.position.set(halfWBody * 0.5, 1.35, -L * 0.18); bodyGroup.add(antenna);
  /* contact shadow (grounded even without shadow maps) */
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.8, L * 1.25), new THREE.MeshBasicMaterial({
    map: TEX.shadowBlob(), transparent: true, opacity: 0.45, depthWrite: false
  }));
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.02;
  ao.renderOrder = 1;
  group.add(ao);
  /* underglow */
  let glowMesh = null;
  if (cfg.glow) {
    const gcv = document.createElement('canvas'); gcv.width = 128; gcv.height = 128;
    const gc = gcv.getContext('2d');
    const gr = gc.createRadialGradient(64, 64, 6, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    gc.fillStyle = gr; gc.fillRect(0, 0, 128, 128);
    const gtex = new THREE.CanvasTexture(gcv);
    const gm = new THREE.MeshBasicMaterial({ color: hslColor(cfg.glowHue, 1, 0.55), map: gtex, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.2, L * 1.9), gm);
    glowMesh.rotation.x = -Math.PI / 2;
    glowMesh.position.y = 0.035;
    group.add(glowMesh);
  }
  /* headlight glow cones (fake volumetric) */
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 5, 8, 1, true), coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(side * 0.55, 0.55 + rideOff, L / 2 + 2.4);
    group.add(cone);
  }
  return { group, bodyGroup, wheels, paint, accentMat, glassMat, tailMat, glowMesh, headMat, coneMat, wheelR };
};

function makeWheel(r, width, tireMat, rimMat) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 18), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, width + 0.04, 10), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  return g;
}

/* ---------------- garage UI ---------------- */
const Garage = {
  renderer: null, scene: null, camera: null, preview: null, sel: 'start', running: false,
  open() {
    this.sel = G.profile.car && G.profile.owned.includes(G.profile.car) ? G.profile.car : 'start';
    $('#scr-garage').hidden = false;
    this.renderList();
    this.renderCfg();
    this.startPreview();
  },
  close() {
    $('#scr-garage').hidden = true;
    this.stopPreview();
    save();
  },
  renderList() {
    const box = $('#car-list');
    box.innerHTML = '';
    $('#garage-credits').textContent = fmtCredits(G.profile.credits);
    G.CAR_TYPES.forEach(t => {
      const owned = G.profile.owned.includes(t.id);
      const active = G.profile.car === t.id;
      const card = document.createElement('div');
      card.className = 'car-card' + (this.sel === t.id ? ' sel' : '');
      const st = G.effectiveStats(t.id, carCfgOf(t.id));
      card.innerHTML =
        '<div class="cname">' + t.name + (active ? ' <span class="dim small">(AKTIV)</span>' : '') + '</div>' +
        '<div class="cdesc">' + t.desc + '</div>' +
        this.statBars(st) +
        '<div></div>';
      const btn = document.createElement('button');
      btn.className = 'btn small' + (active ? '' : ' primary');
      if (active) { btn.textContent = 'GEWÄHLT'; btn.disabled = true; }
      else if (owned) { btn.textContent = 'FAHREN'; btn.onclick = () => { G.profile.car = t.id; this.sel = t.id; save(); this.renderList(); this.renderCfg(); this.rebuildPreview(); toast(t.name + ' ausgewählt'); }; }
      else {
        btn.textContent = 'KAUFEN — ' + fmtCredits(t.price) + ' CR';
        btn.disabled = G.profile.credits < t.price;
        btn.onclick = () => {
          if (G.profile.credits < t.price) { toast('Zu wenig Credits!'); return; }
          G.profile.credits -= t.price;
          G.profile.owned.push(t.id);
          G.profile.car = t.id; this.sel = t.id;
          save(); this.renderList(); this.renderCfg(); this.rebuildPreview();
          AudioSys.beep(880, 0.2, 'square', 0.2);
          toast(t.name + ' gekauft! ' + fmtCredits(G.profile.credits) + ' CR übrig');
        };
      }
      card.querySelector('div:last-child')?.appendChild(btn);
      card.addEventListener('click', e => { if (e.target === btn) return; this.sel = t.id; this.renderList(); this.renderCfg(); this.rebuildPreview(); });
      box.appendChild(card);
    });
  },
  statBars(st) {
    const rows = [
      ['TOPSPEED', st.top * 3.6, 245],
      ['BESCHLEUNI', st.accel, 18],
      ['HANDLING', st.grip, 1.65],
      ['BREMSEN', st.brake, 24]
    ];
    return rows.map(([lab, v, max]) =>
      '<div class="stat-row"><span>' + lab + '</span><span class="stat-bar"><i style="width:' + clamp(v / max * 100, 4, 100) + '%"></i></span><span class="dim">' + Math.round(v) + '</span></div>'
    ).join('');
  },
  renderCfg() {
    const cfg = carCfgOf(this.sel);
    $('#cfg-hue').value = cfg.hue;
    $('#cfg-hue-chip').style.background = 'hsl(' + cfg.hue + ',72%,50%)';
    $('#cfg-accent').value = cfg.accent;
    $('#cfg-ride').value = cfg.ride;
    $('#cfg-ride-val').textContent = cfg.ride + '%';
    $('#cfg-wheel').value = cfg.wheel;
    $('#cfg-wheel-val').textContent = cfg.wheel + '%';
    $('#cfg-spoiler').checked = !!cfg.spoiler;
    $('#cfg-glow').checked = !!cfg.glow;
    $('#cfg-glow-hue').value = cfg.glowHue;
    $('#cfg-glow-chip').style.background = 'hsl(' + cfg.glowHue + ',100%,55%)';
    $('#cfg-glass').value = cfg.glass;
    const t = G.carType(this.sel);
    $('#garage-carname').textContent = t.name;
    $('#stat-bars').innerHTML = this.statBars(G.effectiveStats(this.sel, cfg));
  },
  rebuildPreview() {
    if (this.previewMesh) this.scene.remove(this.previewMesh.group);
    this.previewMesh = G.buildCarMesh(this.sel, carCfgOf(this.sel));
    this.scene.add(this.previewMesh.group);
    this.renderCfg();
    save();
  },
  startPreview() {
    if (this.running) return;
    this.running = true;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: $('#garage-canvas'), antialias: true, alpha: true });
      this.renderer.setClearColor(0x000000, 0);
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(38, 1.4, 0.1, 100);
      this.camera.position.set(6.5, 3.2, 7.5);
      this.camera.lookAt(0, 0.7, 0);
      const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x30281e, 0.9);
      this.scene.add(hemi);
      const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(5, 8, 4); this.scene.add(key);
      const rim = new THREE.DirectionalLight(0x00e0ff, 0.8); rim.position.set(-6, 3, -5); this.scene.add(rim);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshStandardMaterial({ color: 0x0a0b12, roughness: 0.4, metalness: 0.6 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; this.scene.add(floor);
      if (World.envTex) this.scene.environment = World.envTex;
      this.previewMesh = null;
    }
    this.rebuildPreview();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      if ($('#scr-garage').hidden) return;
      const cv = this.renderer.domElement;
      const w = cv.clientWidth || 400, h = cv.clientHeight || 340;
      if (cv.width !== Math.floor(w * Math.min(devicePixelRatio, 2))) {
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      }
      if (this.previewMesh) this.previewMesh.group.rotation.y += 0.008;
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  },
  stopPreview() { this.running = false; }
};

/* wire garage controls once */
document.addEventListener('DOMContentLoaded', () => {
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('input', fn); };
  bind('#cfg-hue', e => { const c = carCfgOf(Garage.sel); c.hue = +e.target.value; $('#cfg-hue-chip').style.background = 'hsl(' + c.hue + ',72%,50%)'; Garage.rebuildPreview(); });
  bind('#cfg-accent', e => { carCfgOf(Garage.sel).accent = e.target.value; Garage.rebuildPreview(); });
  bind('#cfg-ride', e => { carCfgOf(Garage.sel).ride = +e.target.value; $('#cfg-ride-val').textContent = e.target.value + '%'; Garage.rebuildPreview(); });
  bind('#cfg-wheel', e => { carCfgOf(Garage.sel).wheel = +e.target.value; $('#cfg-wheel-val').textContent = e.target.value + '%'; Garage.rebuildPreview(); });
  bind('#cfg-spoiler', e => { carCfgOf(Garage.sel).spoiler = e.target.checked; Garage.rebuildPreview(); });
  bind('#cfg-glow', e => { carCfgOf(Garage.sel).glow = e.target.checked; $('#cfg-glow-hue').disabled = !e.target.checked; Garage.rebuildPreview(); });
  bind('#cfg-glow-hue', e => { carCfgOf(Garage.sel).glowHue = +e.target.value; $('#cfg-glow-chip').style.background = 'hsl(' + e.target.value + ',100%,55%)'; Garage.rebuildPreview(); });
  bind('#cfg-glass', e => { carCfgOf(Garage.sel).glass = +e.target.value; Garage.rebuildPreview(); });
});