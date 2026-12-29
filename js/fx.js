/* Partikel, Nachtlicht, Autodetails, Leistung */
'use strict';
(function () {
  /* ---------- Partikel: zwei Punktwolken statt vieler Sprites ---------- */
  const system = (max, blending) => {
    const geo = new THREE.BufferGeometry(), a = {};
    for (const [k, n] of [['position', 3], ['color', 3], ['size', 1], ['alpha', 1]]) { a[k] = new THREE.BufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a[k]); }
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, vertexColors: true, uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute float alpha; uniform float uScale; varying vec3 vC; varying float vA; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*uScale/-mv.z, 300.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(vC, vA*smoothstep(1.0,0.2,d)); }'
    }));
    pts.frustumCulled = false;
    const list = Array.from({ length: max }, () => ({ t: 1, life: 0 }));
    let next = 0;
    const col = new THREE.Color();
    return {
      pts,
      emit(x, y, z, vx, vy, vz, color, size, life, grav, grow) { Object.assign(list[next++ % max], { x, y, z, vx, vy, vz, color, size, life, grav, grow, t: 0 }); },
      update(dt) {
        list.forEach((p, i) => {
          if (p.t >= p.life) { a.alpha.array[i] = 0; return; }
          p.t += dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
          col.set(p.color);
          a.position.setXYZ(i, p.x, p.y, p.z); a.color.setXYZ(i, col.r, col.g, col.b);
          a.size.array[i] = p.size + p.grow * p.t; a.alpha.array[i] = Math.min(1, (1 - p.t / p.life) * 1.5) * (p.grow > 1 ? 0.3 : 1);
        });
        for (const k in a) a[k].needsUpdate = true;
      }
    };
  };
  const soft = system(900, THREE.NormalBlending), glow = system(500, THREE.AdditiveBlending);
  const smoke = (x, z, color) => soft.emit(x + rand(-0.3, 0.3), 0.3, z + rand(-0.3, 0.3), rand(-1, 1), rand(0.4, 1.4), rand(-1, 1), color || '#c9ccd2', 0.5, rand(0.5, 1), -0.2, 1.8);
  const rear = (c, back, side) => { const fx = Math.sin(c.heading), fz = Math.cos(c.heading); return [c.x - fx * back + fz * side, c.z - fz * back - fx * side]; };
  const sparks = (x, y, z, n) => { for (let i = 0; i < n; i++) glow.emit(x, y, z, rand(-7, 7), rand(1, 7), rand(-7, 7), i % 3 ? '#ffb020' : '#fff2b0', 0.14, rand(0.25, 0.7), 16, 0); };
  window.FX = { burnout(p) { for (const s of [0.9, -0.9]) smoke(...rear(p, 1.8, s), '#dfe2e8'); } };
  const impact = AudioSys.impact;
  AudioSys.impact = function (k) { impact.call(this, k); const p = Race.player; if (p) sparks(p.x, 0.6, p.z, Math.round(12 + k * 40)); };

  let gear = 1, done = false;
  const update = Race.update;
  Race.update = function (dt) {
    update.call(this, dt);
    const p = this.player, td = this.track, cam = World.camera.position;
    if (p && td) {
      for (const c of this.cars) {
        const speed = Math.hypot(c.vx, c.vz);
        if (speed < 8 || (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 > 14000) continue;
        const off = td.distToTrack(c.x, c.z) > td.halfW + 0.5;
        if (off || Math.abs(this.latVelOf(c)) > 4.5) for (const s of [0.9, -0.9]) if (Math.random() < 0.6) smoke(...rear(c, 1.6, s), off ? (td.def.map === 'winter' ? '#ffffff' : '#a8865c') : null);
      }
      if ((p.gear || 1) > gear) for (let i = 0; i < 14; i++) { const [x, z] = rear(p, 2.35, i % 2 ? 0.45 : -0.45); glow.emit(x, 0.38, z, p.vx * 0.85 + rand(-1, 1), rand(-0.3, 0.6), p.vz * 0.85 + rand(-1, 1), i % 3 ? '#ff7a10' : '#6ab8ff', 0.35, rand(0.08, 0.2), 0, 0.5); }
      gear = p.gear || 1;
      if (p.finished && !done) for (let i = 0; i < 260; i++) soft.emit(p.x + rand(-9, 9), rand(5, 11), p.z + rand(-9, 9), rand(-2, 2), rand(0, 3), rand(-2, 2), ['#e8112d', '#ffd21f', '#00a8ff', '#ffffff'][i % 4], 0.22, rand(2, 3.5), 3, 0);
      done = p.finished;
    }
    soft.update(dt); glow.update(dt);
    soft.pts.material.uniforms.uScale.value = glow.pts.material.uniforms.uScale.value = World.h * 0.8;
    if (p) {
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      beam.position.set(p.x + fx * 2, 1.1, p.z + fz * 2); beam.target.position.set(p.x + fx * 20, 0, p.z + fz * 20);
      // enger Schattenbereich um das Auto: schärfer und schneller
      const sc = World.sun.shadow.camera;
      if (sc.right !== 90) { sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.updateProjectionMatrix(); }
    }
  };

  /* ---------- Nacht: Laternen mit Lichtkegeln, Sterne, Mond, Scheinwerfer ---------- */
  const disc = document.createElement('canvas'); disc.width = disc.height = 128;
  const x2 = disc.getContext('2d'), g2 = x2.createRadialGradient(64, 64, 2, 64, 64, 64);
  g2.addColorStop(0, 'rgba(255,255,255,.9)'); g2.addColorStop(0.5, 'rgba(255,255,255,.25)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
  x2.fillStyle = g2; x2.fillRect(0, 0, 128, 128);
  const discTex = new THREE.CanvasTexture(disc);
  const poolMat = (color, opacity) => new THREE.MeshBasicMaterial({ map: discTex, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const beam = new THREE.SpotLight(0xe8f0ff, 0, 130, 0.62, 0.6, 1);

  // InstancedMesh in Kacheln teilen, damit Unsichtbares nicht gezeichnet wird
  const chunk = grp => {
    for (const m of grp.children.filter(o => o.isInstancedMesh)) {
      const cells = new Map(), mat = new THREE.Matrix4(), v = new THREE.Vector3();
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mat); v.setFromMatrixPosition(mat); const k = Math.floor(v.x / 320) + "," + Math.floor(v.z / 320); (cells.get(k) || cells.set(k, []).get(k)).push(i); }
      for (const ids of cells.values()) {
        const geo = new THREE.BufferGeometry();
        geo.index = m.geometry.index; Object.assign(geo.attributes, m.geometry.attributes);
        const part = new THREE.InstancedMesh(geo, m.material, ids.length), box = new THREE.Box3(), c = new THREE.Color();
        ids.forEach((id, j) => { m.getMatrixAt(id, mat); part.setMatrixAt(j, mat); box.expandByPoint(v.setFromMatrixPosition(mat)); if (m.instanceColor) { m.getColorAt(id, c); part.setColorAt(j, c); } });
        geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); geo.boundingSphere.radius += 14;
        part.castShadow = m.castShadow;
        grp.add(part);
      }
      grp.remove(m);
    }
  };

  // gleiche Einzelteile (Fahnen, Masten) zu je einem InstancedMesh
  const batch = grp => {
    const by = new Map();
    for (const m of grp.children.filter(o => o.isMesh && !o.isInstancedMesh && !o.children.length)) { const k = m.geometry.uuid + m.material.uuid; (by.get(k) || by.set(k, []).get(k)).push(m); }
    for (const list of by.values()) {
      if (list.length < 4) continue;
      const out = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
      list.forEach((m, i) => { m.updateMatrix(); out.setMatrixAt(i, m.matrix); grp.remove(m); });
      grp.add(out);
    }
  };

  const build = World.buildTrack;
  World.buildTrack = function (id) {
    const data = build.call(this, id), grp = this.trackGroup, night = this.themeKey === 'night';
    for (const o of [soft.pts, glow.pts, beam, beam.target]) this.scene.add(o);
    beam.intensity = night ? 5 : 0;
    if (night) {
      const n = Math.floor(data.total / 36), o = new THREE.Object3D();
      const inst = (geo, mat, place) => { const m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { const q = data.at(i * 36), s = i % 2 ? 1 : -1, off = place.off * s; o.position.set(q.x - q.tz * off, place.y, q.z + q.tx * off); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } grp.add(m); };
      inst(new THREE.CylinderGeometry(0.09, 0.15, 7, 8), new THREE.MeshStandardMaterial({ color: 0x555b66, metalness: 0.8, roughness: 0.4 }), { off: data.halfW + 10.5, y: 3.5 });
      inst(new THREE.SphereGeometry(0.45, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), { off: data.halfW + 10.1, y: 7 });
      inst(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), poolMat(0xffc474, 0.85), { off: data.halfW - 2, y: 0.08 });
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex, color: 0xdde6ff, fog: false, depthWrite: false }));
      moon.position.set(-600, 520, 900); moon.scale.setScalar(150); grp.add(moon);
    }
    batch(grp);
    chunk(grp);
    return data;
  };

  /* ---------- Autos: Details ergänzen, dann je Material zu einem Mesh verschmelzen ---------- */
  const merge = parent => {
    const by = new Map();
    for (const m of parent.children.filter(o => o.isMesh && !o.children.length)) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m);
    for (const [mat, list] of by) {
      if (list.length < 2) continue;
      const pos = [], nor = [];
      for (const m of list) {
        m.updateMatrix();
        const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        for (const v of g.attributes.position.array) pos.push(v);
        for (const v of g.attributes.normal.array) nor.push(v);
        parent.remove(m);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const out = new THREE.Mesh(geo, mat); out.castShadow = true; parent.add(out);
    }
  };
  const mesh = G.buildCarMesh;
  G.buildCarMesh = function (typeId, cfg) {
    const car = mesh.call(this, typeId, cfg), t = G.CAR_TYPES.find(c => c.id === typeId), b = car.bodyGroup;
    car.coneMat.visible = false;
    if (t && t.k) {
      const L = t.cls === 'muscle' ? 4.8 : t.cls === 'hyper' ? 4.6 : 4.4, W = t.cls === 'hyper' ? 2.1 : t.cls === 'muscle' ? 2 : 1.9;
      const [tail, deck, , , , c1, c2, , roof] = t.k;
      const dark = new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.4, metalness: 0.5 });
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); b.add(m); return m; };
      for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.025, 0.16, 0.3), dark, i * W * 0.13, 0.27, -L / 2 + 0.05); // Diffusorfinnen
      add(new THREE.ConeGeometry(0.05, 0.22, 4), dark, 0, roof + 0.08, c1 * L / 2 + 0.05).scale.set(0.5, 1, 2.2);       // Haifischantenne
      add(new THREE.BoxGeometry(W * 0.7, 0.022, 0.03), car.tailMat, 0, tail - 0.07, -L / 2 - 0.03);                      // Leuchtband
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 20), dark, -W * 0.47, deck - 0.14, -L * 0.3).rotation.z = Math.PI / 2; // Tankdeckel
      for (const s of [1, -1]) add(new THREE.BoxGeometry(0.1, 0.035, L * 0.46), dark, s * (W / 2 - 0.02), 0.22, 0);     // Schwellerklingen
    }
    merge(b); car.wheels.forEach(merge);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 13).rotateX(-Math.PI / 2), poolMat(0xcfe0ff, 0.42));
    pool.position.set(0, 0.09, 7.5); pool.visible = World.themeKey === 'night'; car.group.add(pool);
    return car;
  };

})();
