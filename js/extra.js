/* Landschaften, Tag/Nacht, Gänge, Kameras, Bremsspuren */
'use strict';
(function () {
  const MAPS = {
    sonnenring: { map: 'alpen', name: 'ALPENRING', desc: 'Bergsee, Fichtenwald und Felsen unter schneebedeckten Gipfeln.', ground: '#8fb574', hills: ['#8ea6bd', '#56728a', '#2f4d3a'] },
    neonschleife: { map: 'kueste', name: 'KÜSTENSTRASSE', desc: 'Enge Kurven direkt am Meer.', ground: '#c9c08a', hills: ['#9db8cf', '#7794a3', '#5c7a55'] },
    alpenjaeger: { map: 'canyon', name: 'REDROCK CANYON', desc: 'Kurvenreiche Piste zwischen roten Tafelbergen.', ground: '#ff8a62', hills: ['#c99a8c', '#b0654a', '#8a4028'] }
  };
  G.TRACKS.forEach(t => Object.assign(t, MAPS[t.id]));
  const opt = { time: 'day', gearbox: 'auto' };
  try { Object.assign(opt, JSON.parse(localStorage.getItem('rs_opt'))); } catch (e) { /* kein Speicher */ }

  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9 }, o));
  const put = (grp, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); grp.add(m); return m; };
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; };

  // Panorama: drei Bergketten + Wolken, nahtlos (ganzzahlige Frequenzen)
  const panorama = (def, night) => paint(4096, 512, c => {
    if (!night) for (let i = 0; i < 260; i++) {
      const x = rand(100, 3996), y = rand(30, 170), g = c.createRadialGradient(x, y, 0, x, y, rand(25, 70));
      g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x - 90, y - 90, 180, 180);
    }
    def.hills.forEach((col, l) => {
      const base = 250 + l * 80, ph = [rand(0, 6), rand(0, 6), rand(0, 6), rand(0, 6)];
      const ridge = x => {
        const a = x / 4096 * TAU;
        let v = Math.sin(a * (3 + l) + ph[0]) * 0.5 + Math.abs(Math.sin(a * 9 + ph[1])) * 0.45 + Math.sin(a * 23 + ph[2]) * 0.14 + Math.sin(a * 71 + ph[3]) * 0.05;
        if (def.map === 'canyon') v = Math.round(v * 3) / 3 + Math.sin(a * 140) * 0.015;
        return base - v * (150 - l * 35);
      };
      const g = c.createLinearGradient(0, base - 160, 0, 512);
      g.addColorStop(0, (def.map === 'alpen' || def.map === 'winter') && l === 0 ? '#ffffff' : col); g.addColorStop(0.3, col); g.addColorStop(1, col);
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 512);
      for (let x = 0; x <= 4096; x += 4) c.lineTo(x, ridge(x));
      c.lineTo(4096, 512); c.fill();
    });
    if (opt.time === 'dusk') { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(255,110,40,.34)'; c.fillRect(0, 0, 4096, 512); }
    if (night) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(5,8,26,.82)'; c.fillRect(0, 0, 4096, 512); }
  });

  // Fels/Tafelberg: verformte Kugel bzw. Zylinder, glatt schattiert
  const rock = (r, h, mesa) => {
    const g = mesa ? new THREE.CylinderGeometry(r * 0.7, r, h, 48, 16) : new THREE.SphereGeometry(r, 32, 24);
    const p = g.attributes.position, s = rand(0, 9);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const k = 1 + Math.sin(a * 5 + s) * 0.12 + Math.sin(a * 13 + y * 0.3) * 0.06 + Math.sin(y * (mesa ? 0.7 : 2.3) + a * 3) * 0.07;
      p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
    return g;
  };

  World.buildLandscape = function (grp, data, def, night) {
    const spots = (n, min, max) => {
      const out = [];
      for (let tries = 0; out.length < n * 1.7 && tries < n * 9; tries++) {
        const b = data.bbox, x = rand(b.min.x - 110, b.max.x + 110), z = rand(b.min.z - 110, def.map === 'kueste' ? b.max.z + 30 : b.max.z + 110), d = data.distToTrack(x, z), far = data.P.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > (data.halfW + min) ** 2);
        const q = data.at(-30), paddock = Math.abs((x - q.x) * q.tx + (z - q.z) * q.tz) < 60 && Math.abs((z - q.z) * q.tx - (x - q.x) * q.tz) < data.halfW + 34;
        if (!paddock && far && (d < max || d === 999)) out.push({ x, z, r: Math.random() });
      }
      return out;
    };
    put(grp, new THREE.CylinderGeometry(1400, 1400, 420, 96, 1, true), new THREE.MeshBasicMaterial({ map: panorama(def, night), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }), 0, 130, 0);
    const stripes = paint(64, 256, c => { for (let y = 0; y < 256; y += 4) { c.fillStyle = def.map === 'canyon' ? `hsl(${rand(12, 26)},55%,${rand(32, 58)}%)` : `hsl(40,8%,${rand(40, 66)}%)`; c.fillRect(0, y, 64, 4); } });
    const stone = std({ map: stripes });
    spots(def.map === 'canyon' ? 90 : 35, 12, 120).forEach(s => { const r = 1.5 + s.r * 4; put(grp, rock(r, 0), stone, s.x, r * 0.25, s.z).scale.y = 0.7; });
    if (def.map === 'canyon') spots(16, 45, 999).forEach(s => { const h = 25 + s.r * 45; put(grp, rock(12 + s.r * 14, h, true), stone, s.x, h / 2, s.z); });
    else this.addTrees(grp, spots(def.map === 'kueste' ? 260 : 750, 9, 999), def.map === 'alpen' || def.map === 'winter');
    this.addGroundCover(grp, data, def.map === 'canyon' ? 'dry' : (def.map === 'alpen' || def.map === 'winter' ? 'day' : 'dusk'));
    if (def.map !== 'canyon') {
      const water = std({ color: night ? 0x061a2a : 0x13708a, roughness: 0.08, metalness: 0.85 });
      const sea = def.map === 'kueste';
      put(grp, sea ? new THREE.PlaneGeometry(2600, 1100) : new THREE.CircleGeometry(230, 64), water, sea ? 0 : data.bbox.max.x + 370, 0.02, sea ? data.bbox.max.z + 600 : 40).rotation.x = -Math.PI / 2;
    }
  };

  // glatte Leitplanken statt Blöcke
  World.buildBarriers = function (grp, data) {
    const steel = std({ color: 0xc4ccd4, metalness: 0.9, roughness: 0.35 });
    for (const side of [1, -1]) {
      const pts = [];
      for (let i = 0; i < data.N; i += 3) { const a = data.T[(i - 3 + data.N) % data.N], b = data.T[(i + 3) % data.N];
        const inner = (a.x * b.z - a.z * b.x) * side > 0;
        const o = side * Math.min(data.halfW + 8.6, inner ? Math.max(data.halfW + 1.8, 1 / Math.max(data.K[i], 1e-4) - 3) : 1e9); pts.push(new THREE.Vector3(data.P[i].x - data.T[i].z * o, 0, data.P[i].z + data.T[i].x * o)); }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      for (const y of [0.45, 0.8]) put(grp, new THREE.TubeGeometry(curve, pts.length * 2, 0.11, 6, true), steel, 0, y, 0);
      const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 10), steel, pts.length), m = new THREE.Matrix4();
      pts.forEach((p, i) => posts.setMatrixAt(i, m.makeTranslation(p.x, 0.45, p.z)));
      grp.add(posts);
    }
  };

  const build = World.buildTrack;
  World.buildTrack = function (id) {
    const def = G.TRACKS.find(t => t.id === id) || G.TRACKS[0];
    def.theme = opt.time;
    const data = build.call(this, id);
    this.trackGroup.getObjectByName('ground').material.color.set(def.ground).multiplyScalar(opt.time === 'night' ? 0.3 : 1);
    return data;
  };

  /* Bremsspuren: Ringpuffer aus Vierecken */
  const MAX = 3000, pos = new Float32Array(MAX * 18);
  const skidGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const skids = new THREE.Mesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
  skids.frustumCulled = false;
  let head = 0;
  const mark = (car, hard) => {
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    const now = [1, -1].map(s => ({ x: car.x - fx * 1.35 + fz * s * 0.85, z: car.z - fz * 1.35 - fx * s * 0.85 }));
    if (hard && car.skid) now.forEach((b, i) => {
      const a = car.skid[i], w = [fz * 0.15, -fx * 0.15];
      const q = [[a, 1], [a, -1], [b, 1], [b, 1], [a, -1], [b, -1]];
      q.forEach(([p, s], k) => pos.set([p.x + w[0] * s, 0.06, p.z + w[1] * s], head * 18 + k * 3));
      head = (head + 1) % MAX;
      skidGeo.attributes.position.needsUpdate = true;
    });
    car.skid = hard ? now : null;
  };

  /* Getriebe */
  const LIMIT = [0.22, 0.36, 0.5, 0.66, 0.82, 1.02];
  const step = Race.stepCar;
  Race.stepCar = function (car, dt, inp) {
    if (car === this.player) {
      const v = Math.max(0, this.vLongOf(car)) / car.stats.top;
      if (opt.gearbox === 'auto') car.gear = LIMIT.findIndex(l => v < l * 0.96) + 1 || 6;
      else {
        car.gear = car.gear || 1;
        const pull = v >= LIMIT[car.gear - 1] ? 0 : car.gear > 2 && v < LIMIT[car.gear - 3] ? 0.4 : 1;
        inp = Object.assign({}, inp, { thr: inp.thr * pull });
      }
    }
    step.call(this, car, dt, inp);
    mark(car, Math.abs(this.latVelOf(car)) > 3.5 || (inp.brk > 0 && this.vLongOf(car) > 8) || (inp.hb && this.vLongOf(car) > 5));
  };
  const shift = d => { const p = Race.player; if (p && opt.gearbox === 'manual') p.gear = clamp((p.gear || 1) + d, 1, 6); };

  const start = Race.start;
  Race.start = function (o) { this.manual = opt.gearbox === 'manual'; pos.fill(0); skidGeo.attributes.position.needsUpdate = true; start.call(this, o); World.scene.add(skids); };

  /* Kameras: C wechselt */
  const VIEWS = ['Verfolger', 'Cockpit', 'Weit', 'Motorhaube', 'Showroom'];
  let view = 0;
  const chase = Race.updateCamera;
  Race.updateCamera = function (dt, p) {
    chase.call(this, dt, p);
    const cam = World.camera, fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    COCKPIT(view === 1, p, dt);
    if (view === 1) return;
    if (view === 2) cam.position.set(p.x - fx * 15, 7, p.z - fz * 15);
    if (view === 3) { cam.position.set(p.x + fx * 0.6, 1.45, p.z + fz * 0.6); cam.lookAt(p.x + fx * 20, 1, p.z + fz * 20); return; }
    if (view === 4) { const a = performance.now() / 2600; cam.position.set(p.x + Math.sin(a) * 6.5, 2.1, p.z + Math.cos(a) * 6.5); }
    if (view) cam.lookAt(p.x, 0.8, p.z);
  };
  const camera = () => { view = (view + 1) % VIEWS.length; };
  window.cycleView = camera;
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.repeat) return;
    if (k === 'c') camera(); else if (k === 'e') shift(1); else if (k === 'q') shift(-1);
  });

  /* Oberfläche */
  const sel = (label, key, list) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label>${label}</label><div class="ctl"><select>${list.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
    const s = row.querySelector('select');
    s.value = opt[key];
    s.onchange = () => { opt[key] = s.value; try { localStorage.setItem('rs_opt', JSON.stringify(opt)); } catch (e) { /* egal */ } };
    const go = document.getElementById('sp-start');
    go.parentNode.insertBefore(row, go);
  };
  sel('Tageszeit', 'time', [['day', 'Tag'], ['dusk', 'Sonnenuntergang'], ['night', 'Nacht']]);
  sel('Getriebe', 'gearbox', [['auto', 'Automatik'], ['manual', 'Manuell (Q runter, E hoch)']]);
  const bar = document.createElement('div');
  bar.id = 'drivebar';
  bar.innerHTML = '<button>−</button><b></b><button>+</button><button>KAMERA (C)</button>';
  document.getElementById('hud').appendChild(bar);
  const [down, up, camBtn] = bar.querySelectorAll('button');
  down.onclick = () => shift(-1); up.onclick = () => shift(1); camBtn.onclick = camera;
  setInterval(() => { bar.querySelector('b').textContent = (Race.player && Race.player.gear) || 1; }, 100);
})();

/* Startaufstellung, Ampel, Burnout */
(function () {
  const start = Race.start;
  Race.start = function (o) {
    start.call(this, o);
    const td = this.track;
    for (const c of this.cars) {
      let best = 1e9;
      td.P.forEach((p, i) => { const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < best) { best = d; c.lastIdx = i; } });
      c.prog = c.lastIdx / td.N;
      c.heading = Math.atan2(td.T[c.lastIdx].x, td.T[c.lastIdx].z);
      c.mesh.group.rotation.y = c.heading;
    }
    const p = this.player; // Kamera sofort hinter das Auto, kein Schwenk
    if (p) {
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      World.camera.position.set(p.x - fx * 7.2, 3.1, p.z - fz * 7.2);
      this.lookTarget.set(p.x + fx * 9, 1.3, p.z + fz * 9);
    }
    lamps.forEach(l => { l.className = ''; });
  };

  const gantry = document.createElement('div');
  gantry.id = 'ampel';
  gantry.innerHTML = '<i></i><i></i><i></i><span>GAS halten: Motor hochdrehen</span>';
  document.getElementById('hud').appendChild(gantry);
  const lamps = [...gantry.querySelectorAll('i')];
  const setLights = Race.setStartLights;
  Race.setStartLights = function (n) {
    setLights.call(this, n);
    lamps.forEach((l, i) => { l.className = n === 0 ? 'go' : i <= 3 - n ? 'red' : ''; });
  };

  let launch = 0;
  const update = Race.update;
  Race.update = function (dt) {
    update.call(this, dt);
    const p = this.player;
    gantry.hidden = !(this.state === 'countdown' || (this.state === 'running' && this.raceTime < 1200));
    if (!p) return;
    const gas = this.input.thr > 0.5, rev = this.state === 'countdown' && gas;
    if (rev) { launch = 0.9; AudioSys.engineUpdate(0.75 + Math.random() * 0.15, 1); p.mesh.wheels.slice(2).forEach(w => { w.rotation.x += dt * 45; }); }
    else if (this.state === 'running') launch = gas ? launch - dt : 0;
    if (rev || (this.state === 'running' && launch > 0)) {
      FX.burnout(p);
    }
  };
})();
