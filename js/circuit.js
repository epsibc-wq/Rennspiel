/* Rennstrecken-Ausstattung: Randlinien, Curbs, Kies, Reifen, Startboxen, Tribüne, Boxen, Startplatz */
'use strict';
(function () {
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, o));
  const furnish = data => {
    const g = new THREE.Group(), { N, P, T, K, halfW: hw } = data;
    const pos = [], col = [], c = new THREE.Color();
    const point = (i, off, y) => { const k = (i + N) % N; return [P[k].x - T[k].z * off, y, P[k].z + T[k].x * off]; };
    const quad = (a, b, d, e, color) => { c.set(color).convertSRGBToLinear(); for (const v of [a, b, d, d, b, e]) { pos.push(...v); col.push(c.r, c.g, c.b); } };
    const band = (i, side, o1, o2, y, color) => { const a = point(i, side * o1, y), b = point(i, side * o2, y), d = point(i + 1, side * o1, y), e = point(i + 1, side * o2, y); if (side > 0) quad(a, d, b, e, color); else quad(a, b, d, e, color); };
    const tires = [];
    for (let i = 0; i < N; i++) {
      const a = T[(i - 2 + N) % N], b = T[(i + 2) % N], inside = Math.sign(a.x * b.z - a.z * b.x) || 1;
      for (const s of [1, -1]) {
        band(i, s, hw - 0.55, hw - 0.25, 0.045, '#f4f4f4');
        if (K[i] > 1 / 110) band(i, s, hw, hw + 1.4, 0.06, Math.floor(i / 2) % 2 ? '#d4101e' : '#f4f4f4');
      }
      if (K[i] > 1 / 75) band(i, -inside, hw + 1.6, hw + 7.6, 0.03, i % 3 ? '#c9ab74' : '#bd9e66');
      if (K[i] > 1 / 50 && i % 2 === 0) tires.push(point(i, -inside * (hw + 8), 0));
    }
    // Startboxen passend zur Aufstellung (2 nebeneinander, 7 m Reihenabstand)
    for (let n = 0; n < 16; n++) {
      const back = 8 + Math.floor(n / 2) * 7, lat = (n % 2 ? 1 : -1) * 3.4;
      const q = data.at(-back), at = (f, l) => [q.x + q.tx * f - q.tz * (lat + l), 0.05, q.z + q.tz * f + q.tx * (lat + l)];
      const rect = (f1, f2, l1, l2) => quad(at(f1, l1), at(f2, l1), at(f1, l2), at(f2, l2), '#ffffff');
      rect(2.6, 2.85, -1.4, 1.4); rect(1.2, 2.85, -1.4, -1.2); rect(1.2, 2.85, 1.2, 1.4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const paint = new THREE.Mesh(geo, std(0xffffff, { vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    paint.receiveShadow = true; g.add(paint);
    const m4 = new THREE.Matrix4(), col2 = new THREE.Color();
    const stacks = new THREE.InstancedMesh(new THREE.TorusGeometry(0.42, 0.2, 8, 16).rotateX(Math.PI / 2), std(0xffffff), tires.length * 3);
    tires.forEach((t, i) => { for (let h = 0; h < 3; h++) { stacks.setMatrixAt(i * 3 + h, m4.makeTranslation(t[0], 0.22 + h * 0.38, t[2])); stacks.setColorAt(i * 3 + h, col2.set(h === 2 && i % 3 === 0 ? 0xc4101c : 0x141416)); } });
    stacks.frustumCulled = false; g.add(stacks);
    // Tribüne und Boxengebäude an der Start-Ziel-Geraden
    const q = data.at(-30), main = new THREE.Group();
    main.position.set(q.x, 0, q.z); main.rotation.y = Math.atan2(q.tx, q.tz); g.add(main);
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; main.add(m); return m; };
    const concrete = std(0x9aa0a8), dark = std(0x23262d, { metalness: 0.5, roughness: 0.4 }), red = std(0xc4101c);
    const base = hw + 13, rows = 6, len = 90;
    const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.45, 3, 8), std(0xffffff), rows * 110);
    for (let r = 0; r < rows; r++) {
      box(1.6, 0.7 + r * 0.8, len, concrete, base + r * 1.6, (0.7 + r * 0.8) / 2, 0);
      for (let i = 0; i < 110; i++) { crowd.setMatrixAt(r * 110 + i, m4.makeTranslation(base + r * 1.6, 1.2 + r * 0.8, -len / 2 + 0.6 + i * 0.81)); crowd.setColorAt(r * 110 + i, col2.setHSL(Math.random(), 0.7, 0.5)); }
    }
    crowd.frustumCulled = false; main.add(crowd);
    box(12, 0.3, len + 2, red, base + 4.5, 8.6, 0);
    for (let z = -len / 2; z <= len / 2; z += 15) box(0.3, 8.6, 0.3, dark, base + 10, 4.3, z);
    box(8, 5, 70, concrete, -(hw + 17), 2.5, 0); box(9, 0.4, 72, dark, -(hw + 17), 5.2, 0); box(8.2, 0.5, 70.2, red, -(hw + 17), 4.2, 0);
    for (let z = -30; z <= 30; z += 8.5) box(0.15, 3, 6, dark, -(hw + 12.95), 1.5, z);
    return g;
  };

  const build = World.buildTrack;
  World.buildTrack = function (id) {
    const data = build.call(this, id);
    this.trackGroup.add(furnish(data));
    return data;
  };

  /* Startplatz wählen */
  let slot = 'pole';
  try { slot = localStorage.getItem('rs_slot') || 'pole'; } catch (e) { /* kein Speicher */ }
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = '<label>Startplatz</label><div class="ctl"><select><option value="pole">Pole Position</option><option value="mitte">Mittelfeld</option><option value="hinten">Letzter Platz</option></select></div>';
  const sel = row.querySelector('select');
  sel.value = slot;
  sel.onchange = () => { slot = sel.value; try { localStorage.setItem('rs_slot', slot); } catch (e) { /* egal */ } };
  const go = document.getElementById('sp-start');
  go.parentNode.insertBefore(row, go);
  const start = Race.start;
  Race.start = function (o) {
    start.call(this, o);
    const p = this.player, n = this.cars.length;
    if (!p || this.mode !== 'sp') return;
    const other = this.cars[slot === 'hinten' ? n - 1 : slot === 'mitte' ? Math.floor(n / 2) : 0];
    if (other !== p) for (const k of ['x', 'z', 'heading', 'lastIdx', 'prog']) { const v = p[k]; p[k] = other[k]; other[k] = v; }
    for (const c of [p, other]) { c.mesh.group.position.set(c.x, 0, c.z); c.mesh.group.rotation.y = c.heading; }
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    World.camera.position.set(p.x - fx * 7.2, 3.1, p.z - fz * 7.2);
    this.lookTarget.set(p.x + fx * 9, 1.3, p.z + fz * 9);
  };
})();
