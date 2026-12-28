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
  const paint = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08, color: hslColor(cfg.hue, 0.72, 0.5), metalness: 0.78, roughness: 0.28, envMapIntensity: 1.3 });
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.accent || '#00e0ff'), metalness: 0.6, roughness: 0.35, emissive: new THREE.Color(cfg.accent || '#00e0ff'), emissiveIntensity: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a0f18, metalness: 0.9, roughness: 0.12, transparent: true, opacity: 0.55 + (cfg.glass ?? 55) / 100 * 0.4, envMapIntensity: 1.6 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.95, side: THREE.DoubleSide });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff6e0, emissiveIntensity: 2.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xff2233, emissiveIntensity: 1.8 });

  const wheels = [];
  const wheelR = 0.36 * (cfg.wheel / 100);
  const rideOff = 0.10 - (cfg.ride / 100) * 0.16;
  bodyGroup.position.y = rideOff;

  const L = t.cls === 'muscle' ? 4.8 : t.cls === 'hyper' ? 4.6 : 4.4;
  const W = t.cls === 'hyper' ? 2.1 : t.cls === 'muscle' ? 2.0 : 1.9;

  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; (parent || bodyGroup).add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const trim = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.55, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.18, metalness: 1 });
  const putWheels = (wx, zf, zr, r, w) => [[wx, zf], [-wx, zf], [wx, zr], [-wx, zr]].forEach(([x, z]) => {
    const wh = makeWheel(r, w, Math.sign(x), tireMat, chrome, accentMat);
    wh.position.set(x, r, z); group.add(wh); wheels.push(wh);
  });

  if (t.cls === 'formula') {
    add(loft([[-1.7, 0.3, 0.3, 0.75], [-0.6, 0.45, 0.25, 0.86], [0.3, 0.38, 0.26, 0.74], [1.6, 0.18, 0.34, 0.6], [2.45, 0.08, 0.4, 0.5]]), paint, 0, 0, 0);
    for (const s of [1, -1]) {
      add(loft([[-1.3, 0.16, 0.26, 0.5], [-0.4, 0.26, 0.22, 0.66], [0.35, 0.22, 0.26, 0.6]]), paint, s * 0.6, 0, 0);
      box(0.07, 0.55, 0.3, trim, s * 0.5, 0.78, -1.75);
      box(0.05, 0.34, 0.8, paint, s * 1.05, 0.36, 2.35);
      box(0.05, 0.45, 0.62, paint, s * 0.77, 1.03, -1.78);
      for (const z of [1.45, -1.5]) box(0.7, 0.05, 0.07, trim, s * 0.62, 0.42, z);
    }
    box(2.1, 0.06, 0.6, accentMat, 0, 0.26, 2.38); box(1.9, 0.05, 0.3, trim, 0, 0.37, 2.2);
    box(1.5, 0.07, 0.45, accentMat, 0, 1.12, -1.8); box(1.5, 0.05, 0.25, trim, 0, 0.95, -1.65);
    add(new THREE.SphereGeometry(0.22, 20, 14), accentMat, 0, 0.92, 0.05);
    add(new THREE.TorusGeometry(0.34, 0.035, 8, 24, Math.PI), trim, 0, 0.86, 0.22);
    box(0.3, 0.14, 0.06, tailMat, 0, 0.45, -1.73);
    putWheels(1.0, 1.45, -1.5, wheelR * 0.95, 0.36);
  } else {
    const h = L / 2, wb = t.cls === 'muscle' ? 1.55 : 1.45;
    const k = { sport: [0.78, 0.96, 0.9, 0.62, -0.68, -0.3, 0.02, 0.42, 1.38], muscle: [0.98, 1.02, 0.98, 0.74, -0.56, -0.38, 0, 0.24, 1.46], hyper: [0.72, 0.84, 0.72, 0.48, -0.62, -0.2, 0.08, 0.52, 1.16] }[t.cls];
    const [tail, deck, hood, nose, c0, c1, c2, c3, roof] = k;
    const hw = W / 2;
    const body = [[-h, hw * 0.82, 0.34, tail - 0.1], [-h * 0.94, hw * 0.95, 0.26, deck], [-h * 0.62, hw * 1.03, 0.22, deck + 0.03], [-h * 0.15, hw * 0.93, 0.22, deck - 0.05],
      [h * 0.3, hw * 0.93, 0.22, deck - 0.08], [h * 0.64, hw * 1.02, 0.22, hood], [h * 0.9, hw * 0.94, 0.24, nose + 0.08], [h, hw * 0.74, 0.3, nose - 0.04]];
    // Radkästen: Unterkante über den Rädern anheben
    add(loft(body, z => Math.max(...[wb, -wb].map(w => { const d = (wheelR + 0.09) ** 2 - (z - w) ** 2; return d > 0 ? wheelR - rideOff + Math.sqrt(d) : 0; }))), paint, 0, 0, 0);
    const y0 = deck - 0.14;
    add(loft([[c0 * h, hw * 0.7, y0, y0 + 0.1], [c1 * h, hw * 0.8, y0, roof], [c2 * h, hw * 0.8, y0, roof - 0.01], [c3 * h, hw * 0.78, y0, y0 + 0.1]], null, 0.3), glassMat, 0, 0, 0);
    add(loft([[c1 * h - 0.08, hw * 0.48, roof - 0.09, roof], [(c1 + c2) * h / 2, hw * 0.52, roof - 0.09, roof + 0.035], [c2 * h + 0.08, hw * 0.48, roof - 0.09, roof - 0.01]]), paint, 0, 0, 0);
    box(W * 0.82, 0.07, 0.3, trim, 0, 0.26, h - 0.08);              // Frontsplitter
    box(W * 0.8, 0.14, 0.24, trim, 0, 0.32, -h + 0.08);             // Diffusor
    box(W * 0.42, 0.13, 0.06, trim, 0, nose - 0.2, h + 0.005);      // Kühlergrill
    box(0.5, 0.13, 0.03, chrome, 0, tail - 0.34, -h - 0.015);       // Kennzeichen
    for (const s of [1, -1]) {
      box(0.06, 0.12, wb * 2 - wheelR * 2.4, trim, s * hw * 0.93, 0.27, 0);
      box(0.2, 0.12, 0.14, paint, s * (hw + 0.08), deck + 0.04, c3 * h - 0.35);
      add(loft([[-0.05, 0.17, -0.05, 0.05], [0.05, 0.14, -0.04, 0.04]]), headMat, s * hw * 0.48, nose - 0.08, h - 0.01);
      box(0.46, 0.09, 0.05, tailMat, s * hw * 0.48, tail - 0.18, -h - 0.01);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 14, 1, true), chrome, s * hw * 0.5, 0.34, -h - 0.02).rotation.x = Math.PI / 2;
    }
    if (cfg.spoiler) {
      box(W * 0.92, 0.06, 0.4, accentMat, 0, deck + 0.3, -h + 0.3);
      for (const s of [1, -1]) box(0.07, 0.34, 0.14, trim, s * W * 0.32, deck + 0.12, -h + 0.32);
    }
    putWheels(hw - 0.1, wb, -wb, wheelR, 0.3);
  }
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
    cone.visible = World.themeKey !== 'day';
    group.add(cone);
  }
  return { group, bodyGroup, wheels, paint, accentMat, glassMat, tailMat, glowMesh, headMat, coneMat, wheelR };
};

/* Karosserie: Superellipsen-Querschnitte entlang z, Stationen [z, halbeBreite, unten, oben] */
function loft(st, floor, tumble) {
  const R = 48, N = 40, pos = [], idx = [], z0 = st[0][0], z1 = st[st.length - 1][0];
  const pw = v => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
  for (let i = 0; i <= R; i++) {
    const z = z0 + (z1 - z0) * i / R;
    let j = 0; while (j < st.length - 2 && z > st[j + 1][0]) j++;
    const a = st[j], b = st[j + 1], f = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    const hw = lerp(a[1], b[1], f), top = lerp(a[3], b[3], f), bot = Math.min(top - 0.05, Math.max(lerp(a[2], b[2], f), floor ? floor(z) : 0 - 9));
    for (let n = 0; n < N; n++) {
      const u = n / N * TAU, c = pw(Math.cos(u)), s = pw(Math.sin(u));
      pos.push(c * hw * (1 - (tumble || 0.08) * Math.max(0, s)), (top + bot) / 2 + s * (top - bot) / 2, z);
    }
  }
  for (let i = 0; i < R; i++) for (let n = 0; n < N; n++) {
    const a = i * N + n, b = i * N + (n + 1) % N;
    idx.push(a, b, b + N, a, b + N, a + N);
  }
  // Enden schließen (eigene Punkte, damit die Kante scharf bleibt)
  for (const [ring, flip] of [[0, true], [R, false]]) {
    const base = pos.length / 3;
    for (let n = 0; n < N; n++) pos.push(...pos.slice((ring * N + n) * 3, (ring * N + n) * 3 + 3));
    for (let n = 1; n < N - 1; n++) idx.push(base, base + (flip ? n + 1 : n), base + (flip ? n : n + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const wheelGeo = {};
function makeWheel(r, width, side, tireMat, rimMat, accentMat) {
  const key = r.toFixed(3) + width;
  if (!wheelGeo[key]) {
    const w = width / 2;
    const tire = new THREE.LatheGeometry([[0.66, -w * 0.85], [0.86, -w], [0.97, -w * 0.82], [1, -w * 0.5], [1, w * 0.5], [0.97, w * 0.82], [0.86, w], [0.66, w * 0.85]].map(p => new THREE.Vector2(p[0] * r, p[1])), 32).rotateZ(Math.PI / 2);
    // Felge: Scheibe mit fünf Speichen-Ausschnitten
    const face = new THREE.Shape().absarc(0, 0, r * 0.66, 0, TAU);
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5, hole = new THREE.Path();
      hole.absarc(0, 0, r * 0.55, a + 0.2, a + 1.05, false);
      hole.absarc(0, 0, r * 0.2, a + 0.85, a + 0.4, true);
      face.holes.push(hole);
    }
    const rim = new THREE.ExtrudeGeometry(face, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }).rotateY(Math.PI / 2);
    wheelGeo[key] = { tire, rim, disc: new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.03, 24).rotateZ(Math.PI / 2), hub: new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.08, 12).rotateZ(Math.PI / 2) };
  }
  const G3 = wheelGeo[key], g = new THREE.Group();
  const put = (geo, mat, x) => { const m = new THREE.Mesh(geo, mat); m.position.x = x * side; g.add(m); return m; };
  put(G3.tire, tireMat, 0).castShadow = true;
  put(G3.disc, rimMat, 0);
  put(G3.rim, rimMat, width * 0.34).position.x -= 0.02;
  put(G3.hub, accentMat, width * 0.42);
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
      this.scene.environment = World.skyTex; // PMREM-Ziel gehört zum anderen WebGL-Kontext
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