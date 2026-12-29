/* Motorsound, Drehzahl/Schaltanzeige, Falschfahrer, Karosseriebewegung, Menüsteuerung */
'use strict';
(function () {
  const LIMIT = [0.22, 0.36, 0.5, 0.66, 0.82, 1.02];
  const speed01 = p => Math.max(0, Race.vLongOf(p)) / p.stats.top;
  const rpmOf = p => clamp(speed01(p) / LIMIT[(p.gear || 1) - 1], 0.14, 1);

  /* V8-artiger Klang: vier Teiltöne, Zündpuls (AM), Verzerrung, Ansauggeräusch */
  let e = null;
  const off = AudioSys.engineOff;
  AudioSys.engineOff = function () { if (e) { e.nodes.forEach(n => n.stop()); e.out.disconnect(); e = null; } off.call(this); };
  const on = AudioSys.engineOn;
  AudioSys.engineOn = function () {
    on.call(this); // liefert den Reifen-Kanal
    if (!this.engineOsc) return;
    this.engineOsc.disconnect(); this.engineOsc2.disconnect();
    const c = this.ctx, gain = v => { const g = c.createGain(); g.gain.value = v; return g; };
    const out = gain(0), pulse = gain(0.75), lp = c.createBiquadFilter(), shaper = c.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 512 - 1) * 3));
    lp.type = 'lowpass'; lp.Q.value = 2.5;
    const osc = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 1.51, 0.2], ['triangle', 2, 0.25]].map(([type, mul, vol]) => {
      const o = c.createOscillator(), g = gain(vol); o.type = type; o.connect(g); g.connect(shaper); return { o, mul };
    });
    const lfo = c.createOscillator(), depth = gain(0.25); lfo.connect(depth); depth.connect(pulse.gain);
    const noise = c.createBufferSource(), bp = c.createBiquadFilter(), ng = gain(0);
    noise.buffer = this.noiseBuf; noise.loop = true; bp.type = 'bandpass'; noise.connect(bp); bp.connect(ng); ng.connect(out);
    shaper.connect(lp); lp.connect(pulse); pulse.connect(out); out.connect(this.master);
    const nodes = osc.map(x => x.o).concat(lfo, noise);
    nodes.forEach(n => n.start());
    e = { out, lp, osc, lfo, bp, ng, nodes, gear: 1 };
  };
  AudioSys.engineUpdate = function (arg, load) {
    if (!e) return;
    const p = Race.player, t = this.ctx.currentTime;
    const rpm = p && Race.state !== 'countdown' ? rpmOf(p) : Math.max(arg, 0.14);
    const f = 34 + rpm * 165;
    e.osc.forEach(x => x.o.frequency.setTargetAtTime(f * x.mul, t, 0.035));
    e.lfo.frequency.setTargetAtTime(f / 4, t, 0.05);
    e.lp.frequency.setTargetAtTime(300 + rpm * 1800 + load * 1300, t, 0.06);
    e.bp.frequency.setTargetAtTime(500 + rpm * 2500, t, 0.05);
    e.ng.gain.setTargetAtTime(load * rpm * 0.12, t, 0.08);
    let vol = 0.07 + rpm * 0.1 + load * 0.06;
    if (p && p.gear !== e.gear) { e.gear = p.gear; e.out.gain.cancelScheduledValues(t); e.out.gain.setValueAtTime(0.01, t); } // Schaltpause
    e.out.gain.setTargetAtTime(vol, t, 0.07);
  };

  /* Karosserie nickt beim Bremsen und neigt sich in Kurven */
  const step = Race.stepCar;
  Race.stepCar = function (car, dt, inp) {
    const v0 = this.vLongOf(car), h0 = car.heading;
    step.call(this, car, dt, inp);
    const b = car.mesh.bodyGroup, v = this.vLongOf(car), k = Math.min(1, dt * 7);
    b.rotation.x += (clamp((v0 - v) / dt * 0.0024, -0.035, 0.045) - b.rotation.x) * k;
    b.rotation.z += (clamp(normAng(car.heading - h0) / dt * v * 0.0022, -0.06, 0.06) - b.rotation.z) * k;
  };

  const el = (tag, id, html) => { const n = document.createElement(tag); n.id = id; n.innerHTML = html; document.getElementById('hud').appendChild(n); return n; };
  const tacho = el('div', 'tacho', '<div>' + '<i></i>'.repeat(14) + '</div><span></span>');
  const wrong = el('div', 'wrongway', '⛔ FALSCHE RICHTUNG<small>Bitte wenden · R = Neustart</small>');
  wrong.hidden = true;
  const leds = [...tacho.querySelectorAll('i')], hint = tacho.querySelector('span');
  let wrongT = 0;
  const update = Race.update;
  Race.update = function (dt) {
    update.call(this, dt);
    const p = this.player;
    if (!p || !this.track) return;
    const rpm = rpmOf(p), lit = Math.round(rpm * leds.length);
    leds.forEach((l, i) => { l.className = i < lit ? (i > 11 ? 'r' : i > 8 ? 'y' : 'g') : ''; });
    const g = p.gear || 1, manual = !!this.manual;
    const up = g < 6 && rpm > 0.92, down = g > 2 && speed01(p) < LIMIT[g - 3];
    tacho.classList.toggle('shift', manual && up);
    hint.textContent = !manual ? 'AUTOMATIK' : up ? '▲ JETZT HOCHSCHALTEN (E)' : down ? '▼ RUNTERSCHALTEN (Q)' : 'MANUELL';
    const t = this.track.T[p.lastIdx];
    const back = this.state === 'running' && Math.hypot(p.vx, p.vz) > 3 && (p.vx * t.x + p.vz * t.z < -3 || Math.sin(p.heading) * t.x + Math.cos(p.heading) * t.z < -0.6);
    wrongT = back ? wrongT + dt : 0;
    wrong.hidden = wrongT < 0.7;
  };

  /* Fahrer und Innenraum hinter halbtransparentem Glas */
  const mesh = G.buildCarMesh;
  G.buildCarMesh = function (typeId, cfg) {
    const m = mesh.call(this, typeId, cfg), cls = G.CAR_TYPES.find(t => t.id === typeId)?.cls;
    m.glassMat.transparent = false; m.glassMat.color.set(0x222e44);
    if (cls === 'formula') return m;
    const deck = { muscle: 1.02, hyper: 0.84 }[cls] || 0.96;
    const dark = new THREE.MeshStandardMaterial({ color: 0x17171b, roughness: 0.8 });
    const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); m.bodyGroup.add(o); return o; };
    for (const x of [0.33, -0.33]) add(new THREE.SphereGeometry(0.19, 20, 14), dark, x, deck - 0.02, -0.55).scale.set(1, 1.5, 0.6);
    add(new THREE.SphereGeometry(0.135, 24, 18), m.accentMat, 0.33, deck + 0.13, -0.38);
    add(new THREE.TorusGeometry(0.13, 0.022, 10, 24), dark, 0.33, deck + 0.02, 0.02).rotation.x = -0.35;
    return m;
  };

  /* Menüs komplett per Tastatur: Pfeile wählen, Enter bestätigt */
  const CARDS = '.track-card,.car-card,.swatch';
  const mark = () => document.querySelectorAll(CARDS).forEach(n => { n.tabIndex = 0; });
  new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
  mark();
  window.addEventListener('keydown', ev => {
    const screen = [...document.querySelectorAll('.screen')].find(s => s.offsetParent !== null || getComputedStyle(s).display !== 'none');
    if (!screen) return;
    const a = document.activeElement;
    if ((ev.key === 'Enter' || ev.key === ' ') && a.matches(CARDS)) { ev.preventDefault(); a.click(); return; }
    const field = a.matches('input,select');
    const dir = ev.key === 'ArrowDown' || (!field && ev.key === 'ArrowRight') ? 1 : ev.key === 'ArrowUp' || (!field && ev.key === 'ArrowLeft') ? -1 : 0;
    if (!dir) return;
    ev.preventDefault();
    const list = [...screen.querySelectorAll('button,input,select,' + CARDS)].filter(n => !n.disabled && n.getClientRects().length);
    const i = list.indexOf(a);
    list[i < 0 ? 0 : (i + dir + list.length) % list.length]?.focus();
  });
})();

/* Sonnenuntergang hinter dem Showroom */
(function () {
  const c = document.createElement('canvas'); c.width = 800; c.height = 500;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, '#2b3350'); g.addColorStop(0.6, '#b06a63'); g.addColorStop(1, '#ffc178');
  x.fillStyle = g; x.fillRect(0, 0, 800, 500);
  const sun = x.createRadialGradient(650, 190, 4, 650, 190, 130);
  sun.addColorStop(0, '#fff6d8'); sun.addColorStop(0.12, '#ffd28a'); sun.addColorStop(1, 'rgba(255,170,90,0)');
  x.fillStyle = sun; x.fillRect(0, 0, 800, 400);
  [['#6d5670', 190, 55], ['#3d3450', 230, 35], ['#1b1a26', 270, 16]].forEach(([col, base, amp], l) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, 500);
    for (let i = 0; i <= 800; i += 5) x.lineTo(i, base - Math.abs(Math.sin(i / (90 - l * 20) + l)) * amp - Math.sin(i / 17 + l * 3) * amp * 0.12);
    x.lineTo(800, 500); x.fill();
  });
  document.getElementById('garage-canvas').style.background = `url(${c.toDataURL()}) center/cover`;
})();
