/* RENNSPIEL — race.js — physics, bot AI, race manager, HUD, minimap — made by epsimc */
'use strict';

G.SKILLS = {
  anfaenger: { label: 'Anfänger', top: 0.72, noise: 0.55, latG: 8.5, look: 0.85, line: 0.5 },
  fahrer: { label: 'Fahrer', top: 0.86, noise: 0.3, latG: 11.5, look: 1.0, line: 0.75 },
  profi: { label: 'Profi', top: 0.95, noise: 0.12, latG: 14.5, look: 1.15, line: 0.9 },
  legende: { label: 'Legende', top: 1.03, noise: 0.04, latG: 17.5, look: 1.35, line: 1.0 }
};
const BOT_NAMES = ['VIPER', 'GEO', 'NITRO', 'BLITZ', 'KOMET', 'RADON', 'PIXEL', 'TURBO', 'EKO', 'FLINT', 'NOVA', 'ZENIT', 'ORBIT', 'STURM', 'FALK', 'JET'];

const Race = {
  cars: [], player: null, state: 'idle', // idle|demo|countdown|running|finished
  track: null, laps: 3, skillKey: 'fahrer',
  mode: 'menu', // menu|sp|mp-host|mp-guest
  raceStart: 0, raceTime: 0, cdT: 0, lastCdShown: -1,
  opts: null,
  input: { thr: 0, brk: 0, str: 0, strTarget: 0, hb: false },
  keys: {},
  shake: 0,
  lookTarget: new THREE.Vector3(),
  camFov: 72,
  mmPath: null, mmScale: 1, mmOx: 0, mmOy: 0,

  /* ---------- lifecycle ---------- */
  start(opts) {
    this.opts = opts; // {trackId, laps, skillKey, mode}
    this.mode = opts.mode;
    this.laps = opts.laps;
    this.skillKey = opts.skillKey;
    this.track = World.buildTrack(opts.trackId);
    this.prepareMinimap();
    this.cars.forEach(c => World.scene.remove(c.mesh.group));
    this.cars = [];
    this.player = null;
    this.state = 'countdown';
    this.cdT = 3.6; this.lastCdShown = -1;
    this.raceTime = 0; this.raceStart = 0;
    this.shake = 0;
    this._finishHandled = false;
    const isDemo = this.mode === 'demo';
    $('#hud').hidden = isDemo;
    $('#countdown').hidden = isDemo;
    $('#scr-results').hidden = true;
    if (isDemo) this.state = 'demo';
    if (!isDemo) AudioSys.engineOn();
    this.spawnGrid(opts);
    World.camera.position.set(this.track.at(0).x, 30, this.track.at(0).z + 40);
    this.lookTarget.set(this.track.at(0).x, 1, this.track.at(0).z);
  },
  spawnGrid(opts) {
    const roster = opts.roster || null; // MP: [{name,typeId,cfg,slot}]
    let nBots = opts.bots != null ? opts.bots : G.settings.botCount;
    if (this.mode === 'demo') nBots = 7;
    const total = (roster ? roster.length : 1) + nBots;
    // build list of cars to spawn: roster first (slots), then bots
    const entries = [];
    if (roster) roster.forEach(r => entries.push({ name: r.name, typeId: r.typeId, cfg: r.cfg, slot: r.slot, isPlayer: r.slot === opts.youSlot }));
    else if (this.mode !== 'demo') entries.push({ name: G.profile.name || 'DU', typeId: G.profile.car, cfg: carCfgOf(G.profile.car), slot: 0, isPlayer: true });
    for (let i = 0; i < nBots; i++) {
      const type = G.CAR_TYPES[randInt(0, Math.min(G.CAR_TYPES.length - 1, 1 + Math.floor(i / 3)))];
      entries.push({ name: BOT_NAMES[i % BOT_NAMES.length], typeId: type.id, cfg: Object.assign(defaultCarCfg(), { hue: (i * 47 + 5) % 360, accent: ['#ffffff', '#ffc23d', '#ff2d78', '#00e0ff'][i % 4], spoiler: i % 3 === 0 }), slot: 100 + i, isBot: true });
    }
    // grid: player/roster at front rows, alternating left/right; bots behind
    entries.sort((a, b) => (a.isPlayer ? -1 : 0) - (b.isPlayer ? -1 : 0) || a.slot - b.slot);
    const spacing = Math.max(4, 220 / this.track.N); // sample spacing ~2.2m → rows behind start
    entries.forEach((e, i) => {
      const row = Math.floor(i / 2), col = i % 2;
      const back = 10 + row * 8.5 + (col ? 1.6 : 0); // versetztes Boxergitter: 2 pro Reihe, Reihen versetzt
      const s = this.track.at(-back);
      const nx = -s.tz, nz = s.tx;
      const lat = (col ? 1 : -1) * 4.2;
      const car = this.makeCar(e, s.x + nx * lat, s.z + nz * lat);
      car.y = s.y || 0;
      car.mesh.group.position.y = s.y || 0; // Startauf der Höhe: kein 87-m-Sprung beim GO
      this.cars.push(car);
      if (e.isPlayer) this.player = car;
    });
    if (this.mode === 'mp-guest') {
      // remote cars are driven by host snapshots; own car local
      this.cars.forEach(c => { if (!c.isPlayer) c.remote = true; });
    }
  },
  makeCar(entry, x, z) {
    const typeId = entry.typeId;
    const cfg = entry.cfg || defaultCarCfg();
    const mesh = G.buildCarMesh(typeId, cfg);
    mesh.group.position.set(x, 0, z);
    World.scene.add(mesh.group);
    const base = G.effectiveStats(typeId, cfg);
    const skill = entry.isBot ? G.SKILLS[this.skillKey] : null;
    return {
      id: entry.slot >= 0 ? entry.slot : 'bot' + Math.random().toString(36).slice(2, 6),
      name: entry.name, isPlayer: !!entry.isPlayer, isBot: !!entry.isBot, remote: false,
      typeId, cfg, mesh,
      x, z, heading: Math.atan2(this.track.at(0).tx, this.track.at(0).tz), vx: 0, vz: 0,
      lastIdx: 0, prog: 0, lapDone: 0, lapStart: 0, bestLap: null, gridCrossed: false, isGuestCar: !!(entry.slot === 1 && this.mode === 'mp-host'),
      finished: false, finishTime: null, pos: 1,
      stats: { top: base.top, accel: base.accel, grip: base.grip, brake: base.brake },
      foot: { L: G.carType(typeId).cls === 'formula' ? 5.6 : (G.carType(typeId).cls === 'hyper' ? 4.7 : (G.carType(typeId).cls === 'muscle' ? 5.0 : 4.5)), W: G.carType(typeId).cls === 'formula' ? 1.8 : 2.0 },
      ai: { phase: Math.random() * TAU, offset: 0, pace: rand(0.96, 1.03) },
      snap: null // for remote interpolation
    };
  },

  /* ---------- input ---------- */
  bindInput() {
    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) && this.isActive()) e.preventDefault();
      if (k === 'r' && (this.mode === 'sp') && this.isActive()) { toast('Neustart…'); this.start(Object.assign({}, this.opts, { mode: 'sp' })); }
      if (k === 'escape' && this.isActive()) {
        if (confirm('Rennen wirklich verlassen?')) this.toMenu();
      }
    });
    window.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
    // touch
    const bindTouch = (id, prop) => {
      const el = $(id);
      if (!el) return;
      const on = e => { e.preventDefault(); this.keys['touch_' + prop] = true; el.classList.add('on'); };
      const off = e => { e.preventDefault(); this.keys['touch_' + prop] = false; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    };
    bindTouch('#tc-gas', 'gas'); bindTouch('#tc-brake', 'brake');
    bindTouch('#tc-left', 'left'); bindTouch('#tc-right', 'right');
    const tcCam = document.getElementById('tc-cam');
    if (tcCam) tcCam.addEventListener('pointerdown', e => { e.preventDefault(); if (window.cycleView) window.cycleView(); });
    if ('ontouchstart' in window) document.body.classList.add('touch');
  },
  isActive() { return this.state === 'countdown' || this.state === 'running'; },
  readInput(dt) {
    const k = this.keys;
    const inp = this.input;
    const up = k['w'] || k['arrowup'] || k['touch_gas'];
    const down = k['s'] || k['arrowdown'] || k['touch_brake'];
    const left = k['a'] || k['arrowleft'] || k['touch_left'];
    const right = k['d'] || k['arrowright'] || k['touch_right'];
    inp.strTarget = (left ? 1 : 0) - (right ? 1 : 0); // +1 dreht nach links
    inp.str += (inp.strTarget - inp.str) * Math.min(1, dt * 9);
    inp.thr = up ? 1 : 0;
    inp.brk = down ? 1 : 0;
    inp.hb = !!k[' '];
  },

  /* ---------- per-frame ---------- */
  update(dt) {
    if (this.state === 'idle') return;
    if (this.state === 'countdown') {
      this.cdT -= dt;
      const n = Math.ceil(this.cdT);
      if (n !== this.lastCdShown) {
        this.lastCdShown = n;
        const el = $('#countdown-text');
        if (n > 0) { el.textContent = n; AudioSys.countdown(false); this.setStartLights(n); }
        else { el.textContent = 'GO!'; AudioSys.countdown(true); this.setStartLights(0); setTimeout(() => { if (this.state === 'running' || this.state === 'finished') $('#countdown').hidden = true; }, 700); }
      }
      if (this.cdT <= 0) {
        this.state = 'running';
        this.raceStart = performance.now();
        this.cars.forEach(c => { c.lapStart = this.raceStart; c.lapDone = 0; });
        setTimeout(() => { $('#countdown').hidden = true; }, 800);
      }
    }
    if (this.state === 'running') this.raceTime = performance.now() - this.raceStart;

    this.readInput(dt);
    const running = this.state === 'running' || this.state === 'demo';
    const frozen = this.state === 'countdown';

    // guest: apply host snapshots for remote cars
    if (this.mode === 'mp-guest') this.applyRemoteInputs();

    // physics
    for (const car of this.cars) {
      if (car.remote) { this.interpolateRemote(car, dt); continue; }
      if (frozen) { car.vx = 0; car.vz = 0; continue; }
      if (!running) continue;
      let inp;
      if (car.isPlayer) inp = this.input;
      else if (car.isGuestCar) inp = { thr: Net.guestInp.thr, brk: Net.guestInp.brk, str: Net.guestInp.str, hb: Net.guestInp.hb };
      else inp = this.botInput(car, dt);
      this.stepCar(car, dt, inp);
    }
    if (this.state === 'demo') { /* no HUD/camera logic here; Main drives menu camera */ }
    else this.collisions(dt);
    if (running) this.trackProgress();

    // audio + camera + HUD
    if (this.player) {
      const p = this.player;
      const spd = Math.abs(this.vLongOf(p));
      AudioSys.engineUpdate(clamp(spd / p.stats.top, 0, 1), this.input.thr);
      AudioSys.skid(this.state === 'running' ? clamp((Math.abs(this.latVelOf(p)) - 3.5) / 9, 0, 1) : 0);
      this.updateCamera(dt, p);
      this.updateHUD();
    }
    // MP host: send snapshots at 20Hz
    if (this.mode === 'mp-host' && this.state !== 'idle') {
      const now = performance.now();
      if (now - (this._lastSnap || 0) > 50) { this._lastSnap = now; Net.sendSnap(this.cars); }
    }
    // MP guest: send input at 20Hz
    if (this.mode === 'mp-guest' && this.state !== 'idle') {
      const now = performance.now();
      if (now - (this._lastInp || 0) > 50) { this._lastInp = now; Net.sendInput(this.input); }
    }
    // finish detection
    if (this.state === 'running' && this.player && this.player.finished && !this._finishHandled) {
      this._finishHandled = true;
      const me = this.player;
      setTimeout(() => { if (this.player === me) this.endRace(); }, 1400);
    }
  },
  vLongOf(car) { return car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading); },
  latVelOf(car) { return car.vx * Math.cos(car.heading) - car.vz * Math.sin(car.heading); },

  stepCar(car, dt, inp) {
    dt = Math.min(dt, 0.033);
    const s = car.stats;
    // --- steering ---
    const spd = Math.hypot(car.vx, car.vz);
    const fwdSpd = this.vLongOf(car);
    const steerAuth = clamp(spd / 7, 0, 1) / (1 + spd * 0.012);
    let dHead = inp.str * 2.7 * steerAuth * dt;
    if (fwdSpd < -0.5) dHead = -dHead;
    car.heading += dHead;
    // --- forces in new heading frame ---
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    const rx = fz, rz = -fx;
    let vLong = car.vx * fx + car.vz * fz;
    let vLat = car.vx * rx + car.vz * rz;
    // engine / brake
    let acc = 0;
    if (inp.thr > 0) acc += s.accel * inp.thr * (1 - clamp(Math.max(vLong, 0) / s.top, 0, 1) ** 2 * 0.985);
    if (inp.brk > 0) {
      if (vLong > 0.6) acc -= s.brake * inp.brk;
      else acc -= s.accel * 0.45 * inp.brk; // rückwärts
    }
    // drag + rolling: so abgestimmt, dass das Auto die stats.top tatsächlich erreicht
    acc -= vLong * Math.abs(vLong) * 0.00012 + vLong * 0.004;
    // Steigungs-Gravitation: bergab zieht es, bergauf bremst es
    acc += -9.81 * (this.track.at(car.prog * this.track.total).pitch || 0) * 0.9;
    // offroad
    const td = this.track;
    const near = td.nearest ? td.nearest(car.x, car.z) : null;
    const d = near ? near.d : td.distToTrack(car.x, car.z);
    let offroad = 0;
    if (d > td.halfW) {
      offroad = clamp((d - td.halfW) / 6, 0, 1);
      acc -= vLong * (0.25 + offroad * 1.4);
      if (Math.abs(vLong) > s.top * 0.6) acc -= Math.sign(vLong) * 2;
    }
    vLong += acc * dt;
    vLong = clamp(vLong, -13, s.top * 1.06);
    // lateral grip (handbremse driftet)
    const gripRate = s.grip * (inp.hb ? 0.16 : 1) * (offroad > 0.5 ? 0.6 : 1) * 6.5;
    vLat *= Math.exp(-gripRate * dt);
    // wall clamp
    if (near && d > td.halfW + 2.2) {
      const nx = (near.px - car.x) / (d || 1), nz = (near.pz - car.z) / (d || 1);
      car.x = near.px - nx * (td.halfW + 2.15);
      car.z = near.pz - nz * (td.halfW + 2.15);
      const vn = car.vx * nx + car.vz * nz; // outward comp (n points to track center? near is closest sample; n from car to sample)
      // reflect outward velocity component
      const dot = car.vx * (-nx) + car.vz * (-nz);
      if (dot > 0) {
        car.vx -= (-nx) * dot * 1.5; car.vz -= (-nz) * dot * 1.5;
        car.vx *= 0.82; car.vz *= 0.82;
        if (car.isPlayer && dot > 7) { AudioSys.impact(clamp(dot / 25, 0.1, 1)); this.shake = Math.min(1, this.shake + dot / 30); }
      }
    }
    // recompose + integrate
    car.vx = fx * vLong + rx * vLat;
    car.vz = fz * vLong + rz * vLat;
    car.x += car.vx * dt;
    car.z += car.vz * dt;
    if (!isFinite(car.x) || !isFinite(car.z) || !isFinite(car.heading)) { car.x = td.at(0).x; car.z = td.at(0).z; car.vx = car.vz = 0; car.heading = 0; }
    // mesh sync
    const mg = car.mesh.group;
    const tq = td.at(car.prog * td.total);
    car.y = tq.y || 0; car.pitch = tq.pitch || 0;
    mg.position.set(car.x, car.y, car.z);
    mg.rotation.order = 'YXZ';
    mg.rotation.y = car.heading;
    mg.rotation.x = -Math.atan(car.pitch || 0) * 0.9;
    // wheel spin + steer visual
    const spin = vLong * dt / Math.max(0.15, car.mesh.wheelR);
    for (const w of car.mesh.wheels) { w.rotation.x += spin; }
    // brake light
    car.mesh.tailMat.emissiveIntensity = inp.brk > 0 && vLong > 1 ? 4.5 : 1.8;
    // glow pulse
    if (car.mesh.glowMesh) {
      const t = performance.now() / 1000;
      car.mesh.glowMesh.material.opacity = 0.35 + Math.sin(t * 3 + car.ai.phase) * 0.12;
    }
  },

  botInput(car, dt) {
    const td = this.track, N = td.N, spacing = td.total / N;
    const skill = G.SKILLS[this.skillKey];
    const ai = car.ai;
    const now = performance.now() / 1000;
    // Festgefahren-Erkennung: wenn das Auto länger als ~2s kaum vorwärts kommt,
    // kurz rückwärts aus der Patsche, danach neue Linie (Bots "fahren manchmal" fest)
    ai.lowT = clamp((ai.lowT || 0) + (Math.abs(this.vLongOf(car)) < 2 ? dt : -dt * 2), 0, 6);
    ai.revT = ai.revT || 0;
    if (ai.lowT > 2.2) { ai.revT = 0.9; ai.lowT = 0; ai.offset = (Math.random() - 0.5) * (td.halfW - 3); ai.phase = Math.random() * 6.28; }
    if (ai.revT > 0) { ai.revT -= dt; return { thr: 0, brk: 1, str: 0, hb: true }; }
    let best = 1e9, bi = car.lastIdx;
    for (let o = -30; o <= 45; o++) {
      const i = ((car.lastIdx + o) % N + N) % N;
      const dx = td.P[i].x - car.x, dz = td.P[i].z - car.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bi = i; }
    }
    car.lastIdx = bi;
    const vLong = this.vLongOf(car);
    // Kurvenrichtung: +1 heißt, die Innenseite liegt bei positivem Versatz
    const turn = i => { const a = td.T[(i - 2 + N) % N], b = td.T[(i + 2) % N]; return (Math.sign(a.x * b.z - a.z * b.x) || 1) * clamp(td.K[i % N] * 45, 0, 1); };
    // Ideallinie: außen anfahren, innen durch den Scheitel
    const here = turn((bi + Math.round(14 / spacing)) % N), later = turn((bi + Math.round(45 / spacing)) % N);
    let line = (here - later * (1 - Math.abs(here)) * 0.8) * (td.halfW - 2.4) * skill.line + Math.sin(now * 0.7 + ai.phase) * skill.noise * 1.8;

    // Bremspunkt: für jede Kurve voraus prüfen, ob man noch rechtzeitig verzögern kann
    const top = car.stats.top * skill.top * ai.pace;
    let vTarget = top;
    for (let o = 0; o < 70; o++) {
      const k = Math.max(td.K[(bi + o) % N], 0.002);
      const corner = Math.min(skill.latG * 1.25 / k, (2 / k) ** 2);
      vTarget = Math.min(vTarget, Math.sqrt(corner + 2 * car.stats.brake * 0.6 * Math.max(0, o * spacing - 5)));
    }

    // Überholen: an langsameren Autos direkt voraus seitlich vorbeiziehen
    const t = td.T[bi], p = td.P[bi];
    const lat = c => (c.x - p.x) * -t.z + (c.z - p.z) * t.x;
    for (const other of this.cars) {
      if (other === car) continue;
      const dx = other.x - car.x, dz = other.z - car.z;
      const ahead = dx * t.x + dz * t.z, side = lat(other) - lat(car);
      if (ahead < 0 || ahead > 8 + Math.max(0, vLong) * 0.5 || Math.abs(line - lat(other)) > 3.6) continue;
      const dir = lat(other) > 0 ? -1 : 1;
      line = lat(other) + dir * 4;
      // noch direkt dahinter und zu nah: kurz anpassen statt auffahren
      if (ahead < 6 && Math.abs(side) < 2.4) vTarget = Math.min(vTarget, Math.max(8, this.vLongOf(other) + 1));
    }
    line = clamp(line, -(td.halfW - 1.8), td.halfW - 1.8);
    ai.offset += (line - ai.offset) * Math.min(1, dt * 3);

    const lookM = clamp(6 + Math.max(0, vLong) * 0.42, 9, 34) * skill.look;
    const ti = (bi + Math.round(lookM / spacing)) % N;
    const tp = td.P[ti], tT = td.T[ti];
    const diff = normAng(Math.atan2(tp.x - tT.z * ai.offset - car.x, tp.z + tT.x * ai.offset - car.z) - car.heading);
    const str = clamp(diff * (2 + skill.look), -1, 1);
    return { thr: vLong < vTarget ? 1 : 0, brk: vLong > vTarget * 1.05 ? 1 : 0, str, hb: false };
  },

  collisions(dt) {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (a.remote && b.remote) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      const Rmax = 12; // broad-phase: längster Karosseriekörper
      if (d2 > Rmax * Rmax || d2 < 1e-6) continue;
      const hit = this.obbHit(a, b);
      if (!hit) continue;
      const nx = hit.nx, nz = hit.nz, depth = hit.depth;
      // Positionskorrektur (gleichmverteilt, damit keine Karte durch die andere rutscht)
      a.x -= nx * depth * 0.5; a.z -= nz * depth * 0.5;
      b.x += nx * depth * 0.5; b.z += nz * depth * 0.5;
      // Impuls entlang der Minimaltrenn-Achse (OBB-SAT), inkl. Tangential-Reibung
      const avn = a.vx * nx + a.vz * nz, bvn = b.vx * nx + b.vz * nz;
      const rel = avn - bvn;
      if (rel > 0) {
        const e = 0.3;
        const imp = rel * (1 + e) / 2;
        a.vx -= nx * imp; a.vz -= nz * imp;
        b.vx += nx * imp; b.vz += nz * imp;
        const tx = -nz, tz = nx;
        const at = a.vx * tx + a.vz * tz, bt = b.vx * tx + b.vz * tz;
        const scr = (at - bt) * 0.1;
        a.vx -= tx * scr; a.vz -= tz * scr;
        b.vx += tx * scr; b.vz += tz * scr;
        if ((a.isPlayer || b.isPlayer) && imp > 5) { AudioSys.impact(clamp(imp / 22, 0.1, 1)); this.shake = Math.min(1, this.shake + imp / 26); }
        // Bots nach Zusammenstoß auseinanderführen: Linie neu wählen, damit sie sich nicht
        // gegenseitig blockieren ("Bots fahren manchmal")
        for (const c of [a, b]) if (!c.isPlayer && c.ai) { c.ai.offset += (Math.random() - 0.5) * 1.6; c.ai.lowT = 0; }
      }
    }
  },

  /* Orientierte Boxen (SAT, 4 Achsen): echte Karosserie-Form statt Kugel */
  obbHit(a, b) {
    const fa = a.foot || { L: 4.5, W: 2.0 }, fb = b.foot || { L: 4.5, W: 2.0 };
    const axes = [
      [Math.sin(a.heading), Math.cos(a.heading)], [Math.cos(a.heading), -Math.sin(a.heading)],
      [Math.sin(b.heading), Math.cos(b.heading)], [Math.cos(b.heading), -Math.sin(b.heading)]
    ];
    const dx = b.x - a.x, dz = b.z - a.z;
    let best = Infinity, bnx = 0, bnz = 0;
    for (let k = 0; k < 4; k++) {
      const ax = axes[k][0], az = axes[k][1];
      const ra = Math.abs(ax * Math.sin(a.heading) + az * Math.cos(a.heading)) * fa.L / 2 + Math.abs(ax * Math.cos(a.heading) - az * Math.sin(a.heading)) * fa.W / 2;
      const rb = Math.abs(ax * Math.sin(b.heading) + az * Math.cos(b.heading)) * fb.L / 2 + Math.abs(ax * Math.cos(b.heading) - az * Math.sin(b.heading)) * fb.W / 2;
      const proj = dx * ax + dz * az;
      const ov = ra + rb - Math.abs(proj);
      if (ov <= 0) return null;
      if (ov < best) { best = ov; const s = proj >= 0 ? 1 : -1; bnx = ax * s; bnz = az * s; }
    }
    return { nx: bnx, nz: bnz, depth: best };
  },

  trackProgress() {
    const td = this.track;
    for (const car of this.cars) {
      if (car.remote) continue;
      const N = td.N;
      let best = 1e9, bi = car.lastIdx;
      for (let o = -25; o <= 40; o++) {
        const i = ((car.lastIdx + o) % N + N) % N;
        const dx = td.P[i].x - car.x, dz = td.P[i].z - car.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; }
      }
      car.lastIdx = bi;
      const prev = car.prog;
      car.prog = td.S[bi] / td.total;
      // lap crossing (forward)
      if (prev > 0.85 && car.prog < 0.15) {
        if (!car.gridCrossed) {
          car.gridCrossed = true; // Startline-Dash zählt nicht als Runde
          car.lapStart = this.raceTime;
        } else {
          car.lapDone++;
          if (car.lapDone >= this.laps && !car.finished) {
            car.finished = true;
            car.finishTime = this.raceTime;
          } else {
            const lapMs = this.raceTime - car.lapStart;
            car.lapStart = this.raceTime;
            if (car.isPlayer) {
              if (car.bestLap == null || lapMs < car.bestLap) { car.bestLap = lapMs; }
              const bestKey = 'best_' + td.def.id;
              if (car.bestLap != null && (G.profile.best[bestKey] == null || car.bestLap < G.profile.best[bestKey])) {
                G.profile.best[bestKey] = car.bestLap; save();
                toast('Neue Rekordrunde: ' + fmtTime(car.bestLap));
                AudioSys.beep(1046, 0.25, 'square', 0.2);
              }
            }
          }
        }
      } else if (prev < 0.15 && car.prog > 0.85 && car.lapDone > 0) {
        car.lapDone--; // rückwärts über die Linie
      }
    }
    // positions
    const sorted = this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const dist = c => c.lapDone + c.prog - (c.gridCrossed || c.prog < 0.5 ? 0 : 1);
      return dist(b) - dist(a);
    });
    sorted.forEach((c, i) => { c.pos = i + 1; });
  },

  /* ---------- remote (MP guest) ---------- */
  applyRemoteInputs() {
    const snap = Net.lastSnap;
    if (!snap) return;
    for (const row of snap.cars) {
      const car = this.cars.find(c => String(c.id) === String(row.id));
      if (!car) continue;
      car.remote = !car.isPlayer;
      if (car.isPlayer) {
        // soft-correct own car toward host state
        const k = 0.12;
        car.x += (row.x - car.x) * k;
        car.z += (row.z - car.z) * k;
        car.heading += normAng(row.h - car.heading) * k;
        const v = row.v;
        car.vx = Math.sin(car.heading) * v; car.vz = Math.cos(car.heading) * v;
      } else {
        car.snap = { x: row.x, z: row.z, h: row.h, t: performance.now() };
        car.lapDone = row.l || 0;
        car.prog = row.p || 0;
        car.finished = !!row.f;
      }
    }
  },
  interpolateRemote(car, dt) {
    if (!car.snap) return;
    const k = Math.min(1, dt * 10);
    car.x += (car.snap.x - car.x) * k;
    car.z += (car.snap.z - car.z) * k;
    car.heading += normAng(car.snap.h - car.heading) * k;
    const gq = this.track.at(car.prog * this.track.total);
    car.y = gq.y || 0; car.pitch = gq.pitch || 0;
    car.mesh.group.position.set(car.x, car.y, car.z);
    car.mesh.group.rotation.order = 'YXZ';
    car.mesh.group.rotation.x = -Math.atan(car.pitch || 0) * 0.9;
    car.mesh.group.rotation.y = car.heading;
  },

  /* ---------- camera ---------- */
  updateCamera(dt, p) {
    const cam = World.camera;
    const spd = Math.hypot(p.vx, p.vz);
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const back = 7.2 + spd * 0.075;
    const height = 3.1 + spd * 0.028;
    const desired = new THREE.Vector3(p.x - fx * back, (p.y || 0) + height, p.z - fz * back);
    const k = 1 - Math.exp(-6.5 * dt);
    cam.position.lerp(desired, k);
    // shake
    if (this.shake > 0.001) {
      this.shake *= Math.exp(-4 * dt);
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.7;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.5;
      cam.position.z += (Math.random() - 0.5) * this.shake * 0.7;
    }
    const look = new THREE.Vector3(p.x + fx * 9, (p.y || 0) + 1.3, p.z + fz * 9);
    this.lookTarget.lerp(look, 1 - Math.exp(-8 * dt));
    cam.lookAt(this.lookTarget);
    // speed FOV
    const targetFov = G.settings.fov + clamp(spd * 0.22, 0, 16);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
  },

  /* ---------- HUD ---------- */
  setStartLights(n) {
    if (!G.startLights) return;
    G.startLights.forEach((m, i) => {
      // 3 lights: red during countdown (n..1), green on GO
      if (n === 0) { m.emissive.setHex(0x00ff44); m.emissiveIntensity = 3; }
      else { m.emissive.setHex(i < (4 - n) ? 0xff2233 : 0x220000); m.emissiveIntensity = i < (4 - n) ? 2.5 : 0.4; }
    });
  },
  updateHUD() {
    const p = this.player;
    if (!p) return;
    const kmh = Math.round(Math.abs(this.vLongOf(p)) * 3.6);
    $('#hud-speed-val').textContent = kmh;
    const total = this.cars.length;
    $('#hud-pos').innerHTML = 'P' + p.pos + '<span class="dim small">/' + total + '</span>';
    $('#hud-lap').textContent = 'RUNDE ' + clamp(p.lapDone + 1, 1, this.laps) + '/' + this.laps;
    $('#hud-time').textContent = fmtTime(this.state === 'running' ? this.raceTime : 0);
    $('#hud-best').textContent = 'Beste Runde: ' + fmtTime(p.bestLap);
    this.drawMinimap();
  },
  prepareMinimap() {
    const td = this.track;
    const cv = $('#minimap');
    const W = cv.width, H = cv.height, pad = 14;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    td.P.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    const sc = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxZ - minZ || 1));
    this.mmScale = sc;
    this.mmOx = W / 2 - (minX + maxX) / 2 * sc;
    this.mmOy = H / 2 - (minZ + maxZ) / 2 * sc;
    this.mmCanvas = cv;
  },
  mmXY(x, z) { return [x * this.mmScale + this.mmOx, z * this.mmScale + this.mmOy]; },
  drawMinimap() {
    const cv = this.mmCanvas;
    if (!cv) return;
    const c = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const td = this.track;
    c.beginPath();
    for (let i = 0; i <= td.N; i += 3) {
      const p = td.P[i % td.N];
      const [x, y] = this.mmXY(p.x, p.z);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = 'rgba(0,224,255,0.5)';
    c.lineWidth = 1.5;
    c.stroke();
    // start line
    const s0 = td.at(0);
    const [sx, sy] = this.mmXY(s0.x, s0.z);
    c.fillStyle = '#fff';
    c.fillRect(sx - 2.5, sy - 2.5, 5, 5);
    // cars
    for (const car of this.cars) {
      const [x, y] = this.mmXY(car.x, car.z);
      c.beginPath();
      c.arc(x, y, car.isPlayer ? 4.5 : 3, 0, TAU);
      c.fillStyle = car.isPlayer ? '#ffffff' : (car.remote ? '#ff2d78' : '#ffc23d');
      c.fill();
      if (car.isPlayer) { c.strokeStyle = '#00e0ff'; c.lineWidth = 1.5; c.stroke(); }
    }
  },

  /* ---------- end / results ---------- */
  endRace() {
    if (this.state === 'finished') return;
    this.state = 'finished';
    AudioSys.engineOff();
    AudioSys.skid(0);
    const rows = this.cars.slice().sort((a, b) => a.pos - b.pos).map(c => ({
      name: c.name, isPlayer: c.isPlayer, slot: c.id, pos: c.pos,
      time: c.finished ? c.finishTime : null, best: c.bestLap
    }));
    const p = this.player;
    let credits = 0;
    if (p && this.mode !== 'mp-guest') {
      G.profile.races++;
      const posTable = [1000, 650, 450, 300, 220, 180, 150, 120];
      credits = posTable[Math.min(p.pos - 1, posTable.length - 1)] || 100;
      const par = this.track.def.baseLap * this.laps;
      if (p.finished) credits += Math.max(0, Math.round((par - p.finishTime) / 1000) * 8);
      G.profile.credits += credits;
      if (p.pos === 1) G.profile.wins++;
      save();
    }
    if (this.mode === 'mp-host') Net.send({ t: 'result', rows, credits });
    Main.showResults(rows, this.mode === 'mp-guest' ? 0 : credits, this.mode === 'mp-guest' ? Net.mySlot : 0);
  },
  toMenu() {
    this.state = 'idle';
    this.cars.forEach(c => World.scene.remove(c.mesh.group));
    this.cars = [];
    this.player = null;
    $('#hud').hidden = true;
    $('#countdown').hidden = true;
    AudioSys.engineOff();
    AudioSys.skid(0);
    Main.toMainMenu();
  }
};

/* nearest-point helper for physics wall clamp */
(function () {
  const origBuild = World.buildTrackData;
  World.buildTrackData = function (def) {
    const data = origBuild.call(World, def);
    data.nearest = (x, z) => {
      const cell = 24;
      const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      let best = 1e9, bi = 0;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const l = data.grid.get((gx + ox) + ',' + (gz + oz));
        if (!l) continue;
        for (const i of l) {
          const dx = data.P[i].x - x, dz = data.P[i].z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
      if (best > 1e8) return { d: 999, px: x, pz: z };
      return { d: Math.sqrt(best), px: data.P[bi].x, pz: data.P[bi].z };
    };
    return data;
  };
})();