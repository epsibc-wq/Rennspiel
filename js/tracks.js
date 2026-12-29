/* Lange Strecken mit Etappen + Festival-Landschaft */
'use strict';
(function () {
  const S = 2.3, sc = a => a.map(p => [p[0] * S, p[1] * S, p[2] || 0]);
  G.TRACKS.push(
    { id: 'horizontal', name: 'HORIZON-TAL', map: 'horizon', theme: 'day', width: 17, ground: '#b9d860', hills: ['#a9bfe0', '#6f8fb8', '#4c8a4a'],
      desc: 'Weites Festivaltal mit Ballons, Windrädern und Blumenfeldern.', stages: ['Festivalgerade', 'Weite Bögen', 'Seeschikanen', 'Hügel-Haarnadel'],
      pts: sc([[-220, -150], [-80, -160], [60, -155], [160, -170], [230, -110], [190, -50], [240, 10], [225, 100], [150, 150], [80, 110], [40, 40], [-20, 50], [-30, 130], [-90, 170], [-170, 140], [-130, 70], [-190, 40], [-250, -40]]) },
    { id: 'herbstpass', name: 'HERBSTWALD-PASS', map: 'herbst', theme: 'day', width: 14, ground: '#d9b46a', hills: ['#b7a9c0', '#9a6a55', '#7a4524'],
      desc: 'Lange Passfahrt durch leuchtenden Herbstwald mit Serpentinen.', stages: ['Waldeinfahrt', 'Serpentinen', 'Kammstraße', 'Abfahrt'],
      pts: sc([[-230, -130], [-120, -170], [-60, -90], [0, -165], [60, -90], [125, -170], [220, -140], [240, -40], [160, -10], [230, 60], [200, 150], [100, 160], [70, 70], [0, 40], [-40, 150], [-150, 165], [-240, 100], [-160, 20], [-245, -40]]) },
    { id: 'gletscher', name: 'GLETSCHERPASS', map: 'winter', theme: 'day', width: 14, ground: '#eef4ff', hills: ['#c6d6ea', '#8ea4c2', '#56708c'],
      desc: 'Verschneite Hochgebirgsrunde mit Haarnadeln und Eisschikanen.', stages: ['Talstation', 'Eisschikanen', 'Gipfelkehren', 'Schneefeld'],
      pts: sc([[-200, -160], [-60, -130], [20, -175], [100, -130], [210, -160], [250, -60], [150, -40], [120, 20], [240, 50], [230, 150], [120, 175], [40, 100], [-30, 160], [-130, 170], [-160, 80], [-60, 30], [-90, -40], [-200, -10], [-250, -90]]) },
    { id: 'bergpass', name: 'BERGPASS-EXPRESS', map: 'winter', theme: 'day', width: 15, ground: '#eef4ff', hills: ['#c6d6ea', '#8ea4c2', '#56708c'],
      desc: 'Klettert den Grat hoch, fällt steil ab und fährt mitten durch den Berg — die Berge bilden die Strecke.', stages: ['Talaufstieg', 'Kletterkehren', 'Gipfelridge', 'Steile Abfahrt', 'Bergstunnel', 'Zielgeraden'],
      pts: sc([[-250, -30, 0], [-190, -110, 8], [-110, -165, 22], [-30, -175, 40], [50, -150, 58], [130, -110, 70], [190, -50, 78], [235, 10, 66], [205, 70, 34], [245, 130, 8], [175, 175, 0], [70, 165, 0], [-10, 120, 0], [-60, 60, 0], [-140, 90, 0], [-215, 40, 0]]) });
  G.TRACKS.slice(-4).forEach(t => { t.baseLap = 110000; });

  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.6 }, o));
  const COL = [0xe8112d, 0xffd21f, 0x00a8ff, 0xff5fa2, 0x7d3cff, 0xff7a18];
  let rotors = [];

  const landscape = World.buildLandscape;
  World.buildLandscape = function (grp, data, def, night) {
    const before = grp.children.length;
    landscape.call(this, grp, data, def, night);
    rotors = [];
    // Laubfarben
    const tint = { herbst: [2.6, 0.75, 0.2], winter: [1.7, 1.7, 2.4] }[def.map];
    if (tint) grp.children.slice(before).forEach(m => { if (m.isInstancedMesh && m.material.alphaTest) m.material.color.setRGB(...tint); });
    const b = data.bbox;
    const free = (min) => {
      for (let i = 0; i < 40; i++) {
        const x = rand(b.min.x - 130, b.max.x + 130), z = rand(b.min.z - 130, b.max.z + 130);
        if (data.P.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > min * min)) return { x, z };
      }
      return null;
    };
    const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    // Festivalbögen an den Etappengrenzen + Fahnen am Rand
    const flag = new THREE.PlaneGeometry(1.1, 3.2), pole = new THREE.CylinderGeometry(0.07, 0.07, 5, 8), white = std({ color: 0xeeeeee });
    const mats = COL.map(c => std({ color: c, side: THREE.DoubleSide, emissive: c, emissiveIntensity: night ? 0.7 : 0.08 }));
    for (let k = 1; k < 4; k++) {
      const q = data.at(data.total * k / 4);
      const arch = add(grp, new THREE.TorusGeometry(data.halfW + 3.5, 0.55, 14, 48, Math.PI), mats[k], q.x, 0, q.z);
      arch.rotation.y = Math.atan2(q.tx, q.tz);
    }
    if (def.map !== 'horizon') return;
    for (let s = 0, i = 0; s < data.total; s += 28, i++) {
      const q = data.at(s), o = (i % 2 ? 1 : -1) * (data.halfW + 4.5), x = q.x - q.tz * o, z = q.z + q.tx * o;
      if (data.distToTrack(x, z) < data.halfW + 3) continue;
      add(grp, pole, white, x, 2.5, z);
      add(grp, flag, mats[i % 6], x, 3.3, z).rotation.y = Math.atan2(q.tx, q.tz) + Math.PI / 2;
    }
    // Heißluftballons
    const bulb = new THREE.LatheGeometry([[0.1, -1.3], [0.45, -0.95], [0.95, -0.2], [1, 0.25], [0.8, 0.75], [0.45, 0.98], [0.01, 1.05]].map(p => new THREE.Vector2(p[0] * 9, p[1] * 9)), 24);
    for (let i = 0; i < 9; i++) {
      const x = rand(b.min.x, b.max.x), z = rand(b.min.z, b.max.z), y = rand(45, 100);
      add(grp, bulb, mats[i % 6], x, y, z);
      add(grp, new THREE.BoxGeometry(2.4, 2, 2.4), std({ color: 0x6b4a2b }), x, y - 15, z);
    }
    // Windräder
    for (let i = 0; i < 10; i++) {
      const p = free(45); if (!p) continue;
      add(grp, new THREE.CylinderGeometry(0.6, 1.3, 38, 16), white, p.x, 19, p.z);
      const rotor = new THREE.Group(); rotor.position.set(p.x, 38, p.z + 1.2); rotor.rotation.z = rand(0, TAU); grp.add(rotor); rotors.push(rotor);
      for (let j = 0; j < 3; j++) {
        const arm = new THREE.Group(); arm.rotation.z = j * TAU / 3; rotor.add(arm);
        add(arm, new THREE.SphereGeometry(1, 12, 10), white, 0, 9, 0).scale.set(0.8, 9, 0.18);
      }
    }
    // sanfte Hügel und dichte Baumgruppen
    const turf = std({ color: 0x6fa83c, roughness: 1 }), ball = new THREE.SphereGeometry(1, 40, 20), grove = [];
    for (let i = 0; i < 22; i++) { const p = free(95); if (p) add(grp, ball, turf, p.x, -2, p.z).scale.set(rand(45, 75), rand(10, 24), rand(45, 75)); }
    for (let i = 0; i < 26; i++) {
      const p = free(48); if (!p) continue;
      for (let j = 0; j < 28; j++) grove.push({ x: p.x + rand(-22, 22), z: p.z + rand(-22, 22), r: Math.random() });
    }
    this.addTrees(grp, grove, false);
    // Blumenfelder, instanziert
    const bloom = new THREE.OctahedronGeometry(0.3), o = new THREE.Object3D();
    for (let f = 0; f < 45; f++) {
      const p = free(data.halfW + 28); if (!p) continue;
      const field = new THREE.InstancedMesh(bloom, mats[f % 6], 500);
      for (let i = 0; i < 500; i++) { o.position.set(p.x + (i % 25 - 12) * 1.5 + rand(-0.4, 0.4), 0.3, p.z + (Math.floor(i / 25) - 10) * 1.6); o.updateMatrix(); field.setMatrixAt(i, o.matrix); }
      grp.add(field);
    }
  };

  const build = World.buildTrack;
  World.buildTrack = function (id) {
    const data = build.call(this, id);
    if (data.def.map === 'winter') { const m = this.trackGroup.getObjectByName('ground').material; m.map = null; m.needsUpdate = true; }
    if (data.total > 2000 && this.scene.fog) this.scene.fog.density *= 0.35;
    return data;
  };

  // Windräder drehen, Schatten folgt dem Auto, Etappen ansagen
  let stage = -1;
  const update = Race.update;
  Race.update = function (dt) {
    update.call(this, dt);
    rotors.forEach(r => { r.rotation.z += dt * 0.9; });
    const p = this.player;
    if (!p) return;
    World.sun.target.position.set(p.x, 0, p.z);
    World.sun.position.set(p.x + 180, 260, p.z + 120);
    const names = this.track.def.stages;
    if (!names || this.state !== 'running') { stage = -1; return; }
    const n = Math.floor(p.prog * names.length) % names.length;
    if (n !== stage) { stage = n; toast(`ETAPPE ${n + 1}/${names.length} · ${names[n]}`); }
  };
})();
