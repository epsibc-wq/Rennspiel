/* Lange Strecken mit Etappen + Festival-Landschaft */
'use strict';
(function () {
  const S = 2.3, sc = a => a.map(p => [p[0] * S, p[1] * S, p[2] || 0]);
  G.TRACKS.push(
    { id: 'horizontal', name: 'HORIZON-TAL', map: 'horizon', theme: 'day', width: 17, ground: '#b9d860', hills: ['#a9bfe0', '#6f8fb8', '#4c8a4a'], groundTex: 'EU43lef1.jpg', groundTint: '#a9bf8a',
      desc: 'Weites Festivaltal: lange Zielgerade, schnelle Schwünge, weite Haarnadel und Schikane — neue Topologie von Grund auf.', stages: ['Zielgerade', 'Schwungkurven', 'Seeschikanen', 'Haarnadel'],
      pts: sc([[-260, -30, 0], [-170, -110, 0], [-60, -150, 0], [60, -150, 0], [160, -110, 0], [230, -40, 0], [250, 40, 0], [190, 110, 0], [100, 150, 0], [0, 160, 0], [-100, 150, 0], [-190, 100, 0], [-250, 30, 0]]) },
    { id: 'herbstpass', name: 'HERBSTWALD-PASS', map: 'herbst', theme: 'day', width: 14, ground: '#d9b46a', hills: ['#b7a9c0', '#9a6a55', '#7a4524'], groundTex: 'EU43lef3.jpg', groundTint: '#c98a3a',
      desc: 'Serpentinen durch leuchtenden Herbstwald: Anstieg, Grat-Schikane, Haarnadel-Abfahrt — komplett neu konstruiert.', stages: ['Waldeinfahrt', 'Serpentinen', 'Schikane', 'Abfahrt'],
      pts: sc([[-250, -40, 0], [-170, -120, 10], [-70, -160, 26], [40, -160, 42], [140, -120, 52], [210, -50, 46], [230, 30, 30], [170, 90, 14], [90, 130, 2], [0, 150, 0], [-90, 140, 0], [-180, 110, 0], [-240, 50, 0]]) },
    { id: 'gletscher', name: 'GLETSCHERPASS', map: 'winter', theme: 'day', width: 14, ground: '#eef4ff', hills: ['#c6d6ea', '#8ea4c2', '#56708c'], groundTex: 'EU43stp1.jpg', groundTint: '#dfe8f2',
      desc: 'Verschneites Hochgebirge: Plateau-Gerade bei 70 m, Eisschikanen, Haarnadel-Abfahrt ins Tal — neue Linienführung.', stages: ['Talstation', 'Eisschikanen', 'Plateau', 'Gipfelkehren'],
      pts: sc([[-230, -60, 0], [-160, -140, 18], [-60, -180, 40], [50, -170, 60], [150, -120, 70], [220, -40, 70], [240, 40, 56], [180, 110, 34], [90, 150, 12], [0, 160, 0], [-80, 140, 0], [-160, 150, 0], [-230, 90, 0]]) },
    { id: 'bergpass', name: 'BERGPASS-EXPRESS', map: 'winter', theme: 'day', width: 15, ground: '#eef4ff', hills: ['#c6d6ea', '#8ea4c2', '#56708c'], groundTex: 'EU43brk1.jpg', groundTint: '#c8d4e2',
      desc: 'Klettert den Grat hoch (85 m), fällt steil ab — die Berge bilden die Strecke; Felswände säumen den Pass.', stages: ['Talaufstieg', 'Kletterkehren', 'Gipfelridge', 'Steile Abfahrt', 'Zielgeraden'],
      pts: sc([[-260, 20, 0], [-210, -60, 12], [-140, -120, 30], [-60, -150, 50], [30, -150, 68], [120, -110, 82], [200, -40, 85], [230, 40, 70], [190, 110, 44], [240, 170, 16], [160, 210, 0], [60, 200, 0], [-40, 170, 0], [-130, 140, 0], [-210, 150, 0]]) });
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
