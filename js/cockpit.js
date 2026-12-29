/* Innenansicht PRO AUTO: Farbe/Design des Cockpits passt zum Modell (Leder, Lenkrad, Instrumente, Sitzposition) — made by epsimc */
'use strict';
(function () {
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6 }, o));
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tube = (parent, a, b, r, mat) => { const d = b.clone().sub(a); add(parent, new THREE.CylinderGeometry(r, r, d.length(), 16), mat, 0, 0, 0).position.copy(a).addScaledVector(d, 0.5); parent.children[parent.children.length - 1].quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); };

  /* Pro Fahrzeugtyp: Leder-/Trim-Ton, Naht-Akzent, Lenkrad-Form, Instrumentstil, Sitzposition, Wähler */
  const STYLES = {
    nsx:     { leather: 0x1b1c21, trim: 0x0b0b0e, accent: 0xd1101c, wheel: 'round', wheelMat: 'leather', dash: 'analog', eye: [0.36, 1.31, -0.52], look: [0.26, 0.78, 3], shifter: 'h' },
    rrsport: { leather: 0x4a3226, trim: 0x1a120c, accent: 0xc9a37a, wheel: 'round', wheelMat: 'wood',  dash: 'analog', eye: [0.36, 1.46, -0.5],  look: [0.26, 0.9, 3],  shifter: 'h' },
    r8lms:   { leather: 0x26262b, trim: 0x08080a, accent: 0xd1101c, wheel: 'rect',  wheelMat: 'suede', dash: 'lcd',   eye: [0.36, 1.22, -0.42], look: [0.26, 0.72, 3], shifter: 'paddle' },
    c44:     { leather: 0x101014, trim: 0x050507, accent: 0x2bff88, wheel: 'yoke',  wheelMat: 'carbon',dash: 'formula',eye: [0.3, 1.1, -0.3],   look: [0.22, 0.66, 3], shifter: 'paddle' },
    gtr:     { leather: 0x14161c, trim: 0x0a0c10, accent: 0xd1101c, wheel: 'round', wheelMat: 'leather', dash: 'analog', eye: [0.36, 1.3, -0.5], look: [0.26, 0.76, 3], shifter: 'h' }
  };
  const DEF = STYLES.nsx;
  const styleOf = id => STYLES[id] || DEF;

  const create = car => {
    const st = styleOf(car.typeId);
    const g = new THREE.Group();
    const leather = std(st.leather, { roughness: 0.75 }), trim = std(st.trim, { roughness: 0.4 }), alu = std(0xc8ced6, { metalness: 1, roughness: 0.28 }),
      red = std(st.accent, { emissive: new THREE.Color(st.accent).multiplyScalar(0.3) }), glove = std(0x26272e), paint = car.mesh.paint,
      suede = std(st.leather, { roughness: 1.0 }),
      wood = std(0x6a4a2e, { roughness: 0.35, metalness: 0.1 }),
      carbon = std(0x14141a, { roughness: 0.45, metalness: 0.6 }),
      headliner = std(st.head || 0x101014, { roughness: 0.95 }), carpet = std(0x0b0c0f, { roughness: 1.0 });
    /* Cabin-Hülle: Dachhimmel + Fußraum + Tunnel — kein "auf einer Platte"-Look */
    add(g, roundBox(1.86, 0.05, 2.6), headliner, 0, 1.56, 0.15);                   // Dachhimmel
    add(g, roundBox(1.72, 0.05, 1.2), carpet, 0, 0.14, 0.3);                       // Fußraum-Teppich
    add(g, roundBox(0.42, 0.18, 1.0), leather, -0.04, 0.44, 0.1);                  // Mittelkonsole/Tunnel
    add(g, roundBox(0.36, 0.015, 0.8), suede, -0.04, 0.535, 0.1);                  // Tunnel-Deckel
    add(g, roundBox(1.84, 0.16, 0.46), leather, 0, 0.8, 0.44);                     // Docs-Oberseite (tief, mehrschichtig)
    add(g, roundBox(1.84, 0.34, 0.14), trim, 0, 0.6, 0.64);                        // Docs-Front
    add(g, roundBox(1.8, 0.014, 0.018), red, 0, 0.888, 0.26);                      // Ziernaht
    add(g, roundBox(0.52, 0.02, 0.26), wood, -0.6, 0.89, 0.42);                    // Ziereinlage Beifahrer
    add(g, new THREE.SphereGeometry(1, 48, 24), paint, 0, 0.52, 1.5).scale.set(0.9, 0.24, 1.0); // Motorhaube durch Windschutz
    for (const s of [1, -1]) {
      add(g, roundBox(0.1, 0.66, 1.8), leather, s * 0.93, 0.6, -0.15);              // Türkarte
      add(g, roundBox(0.13, 0.06, 0.6), glove, s * 0.88, 0.76, -0.15);             // Armlehne
      add(g, roundBox(0.02, 0.06, 0.18), alu, s * 0.9, 0.64, -0.45);               // Türgriff
      add(g, new THREE.TorusGeometry(0.055, 0.01, 8, 22), trim, s * 0.885, 0.5, 0.12).rotation.y = Math.PI / 2; // Lautsprecher
      for (let i = 0; i < 3; i++) add(g, roundBox(0.05, 0.012, 0.022), alu, s * 0.87, 0.79, -0.28 + i * 0.055); // Fenster-Schalter
      add(g, roundBox(0.06, 0.02, 1.5), alu, s * 0.9, 0.28, -0.1);                 // Türschweller
      tube(g, V(s * 0.9, 0.9, 0.6), V(s * 0.62, 1.54, -0.06), 0.032, trim);        // A-Säule (angedockt)
      add(g, roundBox(0.36, 0.04, 0.12), suede, s * 0.48, 1.52, 0.66);             // Sonnenblende
      add(g, roundBox(0.16, 0.09, 0.07), paint, s * 1.04, 0.96, 0.5);              // Außenspiegel
    }
    tube(g, V(-0.62, 1.54, -0.06), V(0.62, 1.54, -0.06), 0.04, trim);             // Dachbogen
    add(g, roundBox(0.3, 0.085, 0.04), trim, 0, 1.46, 0.2);                         // Innenspiegel am Header
    add(g, new THREE.CylinderGeometry(0.05, 0.062, 0.26, 12).rotateX(Math.PI / 2 - 0.22), trim, 0.36, 0.83, 0.3); // Lenksäule
    for (let i = 0; i < (st.shifter === 'h' ? 3 : 2); i++) add(g, roundBox(0.07, 0.11, 0.018), alu, 0.22 + i * 0.12, 0.26, 0.78).rotation.x = -0.5; // Pedale
    // Lenkrad: Form pro Auto (rund / eckig-flach / Yoke)
    const column = new THREE.Group(); column.position.set(0.36, 0.84, 0.17); column.rotation.x = 0.22; g.add(column);
    const wheel = new THREE.Group(); column.add(wheel);
    const wmat = st.wheelMat === 'wood' ? wood : st.wheelMat === 'carbon' ? carbon : st.wheelMat === 'suede' ? suede : leather;
    if (st.wheel === 'rect') {
      add(wheel, roundBox(0.36, 0.26, 0.03), wmat, 0, 0, 0);
      add(wheel, roundBox(0.3, 0.2, 0.035), trim, 0, 0, 0.002);
      add(wheel, roundBox(0.1, 0.03, 0.02), red, 0, 0.12, -0.014);
    } else if (st.wheel === 'yoke') {
      for (const s of [1, -1]) add(wheel, new THREE.TorusGeometry(0.11, 0.02, 14, 28, Math.PI * 1.25), wmat, s * 0.1, 0, 0).rotation.z = s > 0 ? -0.4 : Math.PI + 0.4;
      add(wheel, roundBox(0.12, 0.08, 0.02), trim, 0, 0, 0);
      add(wheel, roundBox(0.02, 0.02, 0.012), red, 0, 0.05, -0.012);
    } else {
      add(wheel, new THREE.TorusGeometry(0.17, 0.024, 18, 56), wmat, 0, 0, 0);
      add(wheel, roundBox(0.03, 0.05, 0.02), red, 0, 0.17, -0.014);
      for (const a of [0, Math.PI, -Math.PI / 2]) add(wheel, roundBox(0.15, 0.028, 0.015), alu, Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0).rotation.z = a;
    }
    add(wheel, new THREE.CylinderGeometry(0.055, 0.055, 0.035, 32).rotateX(Math.PI / 2), trim, 0, 0, 0);
    for (const s of [1, -1]) {
      add(wheel, new THREE.SphereGeometry(0.042, 20, 14), glove, s * 0.168, 0.03, -0.012).scale.set(0.85, 1.35, 0.9);
      add(wheel, new THREE.SphereGeometry(0.012, 10, 8), s > 0 ? red : alu, s * 0.07, -0.035, -0.02);
    }
    const paddles = [1, -1].map(s => add(column, roundBox(0.085, 0.11, 0.012), alu, s * 0.14, 0.02, 0.05));
    // Mittelkonsole + Wähler je nach Stil (Tunnel kommt schon von der Cabin-Hülle)
    let lever = null;
    if (st.shifter === 'h') {
      lever = new THREE.Group(); lever.position.set(-0.04, 0.62, 0.1); g.add(lever);
      add(lever, new THREE.CylinderGeometry(0.012, 0.018, 0.2, 14), alu, 0, 0.1, 0);
      add(lever, new THREE.SphereGeometry(0.036, 24, 18), trim, 0, 0.21, 0);
      add(g, new THREE.TorusGeometry(0.045, 0.012, 8, 20), alu, 0.16, 0.545, 0.35).rotation.x = Math.PI / 2; // Cupholder
    }
    for (let i = 0; i < 6; i++) {
      add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.04, 10), alu, -0.2 + i * 0.065, 0.895, 0.285).rotation.x = -1.2 + (i % 2) * 0.5;
      add(g, new THREE.SphereGeometry(0.007, 8, 6), new THREE.MeshBasicMaterial({ color: ['#33ff77', '#ffb020', '#3fa8ff'][i % 3] }), -0.2 + i * 0.065, 0.915, 0.29);
    }
    // Instrumente und Bildschirm
    const screen = (w, h, x, y, z) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
      const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
      add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, fog: false }), x, y, z).rotation.y = Math.PI;
      return { c: c.getContext('2d'), tex };
    };
    const dash = st.dash === 'lcd' ? screen(0.42, 0.16, 0.36, 0.99, 0.33) : st.dash === 'formula' ? screen(0.3, 0.08, 0.36, 0.97, 0.3) : screen(0.36, 0.13, 0.36, 0.995, 0.33);
    const nav = st.dash === 'formula' ? null : screen(0.26, 0.15, -0.1, 0.92, 0.28);
    g.userData = { wheel, lever, paddles, flash: 0, gear: 1, dash, nav, tick: 0, style: st };
    car.mesh.group.add(g);
    return g;
  };

  const draw = (u, p) => {
    const rpm = clamp(Race.vLongOf(p) / p.stats.top / [0.22, 0.36, 0.5, 0.66, 0.82, 1.02][u.gear - 1], 0.12, 1);
    const c = u.dash.c, H = c.canvas.height;
    if (u.style.dash === 'lcd') {
      // TFT-Display wie im R8 LMS: Balken + große Gangzahl
      c.fillStyle = '#04060a'; c.fillRect(0, 0, 512, H);
      const n = 24;
      for (let i = 0; i < n; i++) {
        const on = i / n < rpm;
        c.fillStyle = on ? (i > n - 5 ? '#ff2a3d' : i > n - 9 ? '#ffd21f' : '#35d6ff') : '#131a26';
        c.fillRect(16 + i * 20, H - 44, 16, 30);
      }
      c.fillStyle = '#ffd21f'; c.font = 'italic bold 92px sans-serif'; c.textAlign = 'center'; c.fillText(u.gear, 256, 78);
      c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText(Math.round(Math.abs(Race.vLongOf(p)) * 3.6) + ' km/h', 420, 78);
      c.fillStyle = '#667'; c.font = '18px sans-serif'; c.textAlign = 'left'; c.fillText('LMS · TC ' + (Race.input.hb ? 'OFF' : 'ON'), 16, 30);
    } else if (u.style.dash === 'formula') {
      // Formel-Stil: LED-Shift-Lichtleiste + Gang
      c.fillStyle = '#020403'; c.fillRect(0, 0, 512, H);
      const n = 16;
      for (let i = 0; i < n; i++) {
        c.fillStyle = i / n < rpm ? (i > n - 4 ? '#ff2a3d' : i > n - 7 ? '#ffd21f' : '#2bff88') : '#0c120e';
        c.beginPath(); c.arc(26 + i * 30, H / 2, 9, 0, 6.29); c.fill();
      }
      c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.textAlign = 'right'; c.fillText(u.gear, 500, H / 2 + 16);
    } else {
      c.fillStyle = '#05070c'; c.fillRect(0, 0, 512, H);
      for (const [x, v, label] of [[95, rpm, 'U/MIN'], [417, Math.abs(Race.vLongOf(p)) / p.stats.top, 'KM/H']]) {
        c.lineWidth = 12; c.strokeStyle = '#263044'; c.beginPath(); c.arc(x, 100, 72, 2.4, 7); c.stroke();
        c.strokeStyle = v > 0.9 ? '#ff2a3d' : '#35d6ff'; c.beginPath(); c.arc(x, 100, 72, 2.4, 2.4 + 4.6 * clamp(v, 0, 1)); c.stroke();
        c.fillStyle = '#aab'; c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText(label, x, 140);
      }
      c.fillStyle = '#ffd21f'; c.font = 'italic bold 100px sans-serif'; c.fillText(u.gear, 256, 105);
      c.fillStyle = '#fff'; c.font = 'bold 36px sans-serif'; c.fillText(Math.round(Math.abs(Race.vLongOf(p)) * 3.6) + ' km/h', 256, 160);
    }
    u.dash.tex.needsUpdate = true;
    if (u.nav) {
      const n = u.nav.c; n.fillStyle = '#0a1a2a'; n.fillRect(0, 0, 512, n.canvas.height);
      n.fillStyle = '#35d6ff'; n.font = 'bold 44px sans-serif'; n.textAlign = 'center';
      n.fillText(Race.track.def.name, 256, 90); n.fillText('POS ' + p.pos + ' · ' + (p.gear || 1) + '. GANG', 256, 180);
      u.nav.tex.needsUpdate = true;
    }
  };

  window.COCKPIT = (on, p, dt) => {
    const cam = World.camera, near = on ? 0.05 : 0.5;
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
    const m = p.mesh;
    document.body.classList.toggle('cockpit', on);
    m.bodyGroup.visible = !on; m.wheels.forEach(w => { w.visible = !on; });
    if (!on) { if (p.cock) p.cock.visible = false; return; }
    const g = p.cock || (p.cock = create(p)), u = g.userData;
    g.visible = true;
    m.group.position.set(p.x, 0, p.z); m.group.rotation.y = p.heading;
    m.group.updateMatrixWorld();
    cam.position.copy(m.group.localToWorld(V(u.style.eye[0], u.style.eye[1], u.style.eye[2])));
    cam.lookAt(m.group.localToWorld(V(u.style.look[0], u.style.look[1], u.style.look[2])));
    const gear = p.gear || 1, k = Math.min(1, dt * 16);
    if (gear !== u.gear) { u.flash = 0.18; u.side = gear > u.gear ? 1 : 0; u.gear = gear; u.tick = 0; }
    u.flash -= dt;
    u.paddles.forEach((pad, i) => { pad.position.z = u.flash > 0 && i === u.side ? 0.02 : 0.05; });
    u.wheel.rotation.z += (-Race.input.str * 1.9 - u.wheel.rotation.z) * k;
    if (u.lever) {
      u.lever.rotation.z += (-(1 - Math.floor((gear - 1) / 2)) * 0.34 - u.lever.rotation.z) * k; // H-Schema
      u.lever.rotation.x += ((gear % 2 ? 0.36 : -0.36) - u.lever.rotation.x) * k;
    }
    if (--u.tick < 0) { u.tick = 4; draw(u, p); }
  };

  /* Schnee und Laub: feste Flocken rund um die Kamera, komplett auf der Grafikkarte bewegt */
  const n = 6000, base = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { base.set([rand(0, 60), rand(0, 24), rand(0, 60)], i * 3); seed[i] = Math.random(); }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(base, 3)).setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, scale: { value: 600 }, size: { value: 0.09 }, color: { value: new THREE.Color() } },
    vertexShader: `attribute float seed; uniform float t, scale, size; varying float vS;
      void main(){ vS=seed; vec3 box=vec3(60.0,24.0,60.0);
        vec3 p=position+vec3(sin(t*0.7+seed*30.0)*1.2+t*1.4, -t*(1.2+seed*1.8), cos(t*0.9+seed*50.0));
        p=mod(p-cameraPosition+box*0.5, box)+cameraPosition-box*0.5;
        vec4 mv=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
        gl_PointSize=min(size*(0.5+seed*seed*1.6)*scale/-mv.z, 22.0); }`,
    fragmentShader: `uniform vec3 color; uniform float t; varying float vS;
      void main(){ vec2 q=gl_PointCoord-0.5; float a=vS*6.28+t*(vS-0.5)*3.0; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
        float r=length(q), arm=0.75+0.25*cos(atan(q.y,q.x)*6.0);
        gl_FragColor=vec4(color, smoothstep(0.5*arm, 0.05, r)*0.95); }`
  });
  const flakes = new THREE.Points(geo, mat); flakes.frustumCulled = false;
  const update = Race.update;
  Race.update = function (dt) {
    update.call(this, dt);
    const map = this.track && this.track.def.map;
    flakes.visible = map === 'winter' || map === 'herbst';
    if (!flakes.visible) return;
    if (!flakes.parent) World.scene.add(flakes);
    geo.setDrawRange(0, map === 'winter' ? n : 700);
    mat.uniforms.color.value.set(map === 'winter' ? '#ffffff' : '#e07a1f');
    mat.uniforms.size.value = map === 'winter' ? 0.09 : 0.2;
    mat.uniforms.t.value += dt; mat.uniforms.scale.value = World.h * 0.8;
  };
})();