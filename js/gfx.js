/* prozedurale PBR-Texturen, detaillierte Bäume, Gras, Höhennebel */
'use strict';
(function () {
  // Höhennebel: unten dichter, oben dünner
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying float vFogY;\n#endif';
  C.fog_vertex += '\n#ifdef USE_FOG\nvFogY = cameraPosition.y + dot(viewMatrix[1].xyz, mvPosition.xyz);\n#endif';
  C.fog_pars_fragment += '\n#ifdef USE_FOG\nvarying float vFogY;\n#endif';
  C.fog_fragment = C.fog_fragment.replace(/fogDensity \* fogDensity/, 'fogDensity * fogDensity * pow(mix(1.7, 0.6, smoothstep(0.0, 30.0, vFogY)), 2.0)');

  const canvas = (s, draw) => { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); return c; };
  const tex = (cv, color) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.encoding = THREE.sRGBEncoding; return t; };
  // Körnung: n Striche in zufälligen HSL-Tönen, am Rand umlaufend (kachelbar)
  const speckle = (base, n, h, s, l, w, len) => canvas(512, (c, S) => {
    c.fillStyle = base; c.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      c.fillStyle = `hsl(${h + rand(-12, 12)},${s}%,${l + rand(-12, 14)}%)`;
      const x = rand(0, S), y = rand(0, S), a = rand(w * 0.5, w), b = rand(len * 0.5, len);
      for (const dx of [0, -S]) for (const dy of [0, -S]) c.fillRect(x + dx, y + dy, a, b);
    }
  });
  const normalFrom = (cv, k) => {
    const S = cv.width, src = cv.getContext('2d').getImageData(0, 0, S, S).data;
    return tex(canvas(S, c => {
      const img = c.createImageData(S, S), h = (x, y) => src[(((y + S) % S) * S + (x + S) % S) * 4 + 1] / 255;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const nx = (h(x - 1, y) - h(x + 1, y)) * k, ny = (h(x, y + 1) - h(x, y - 1)) * k, l = Math.hypot(nx, ny, 1), o = (y * S + x) * 4;
        img.data[o] = 127 + nx / l * 127; img.data[o + 1] = 127 + ny / l * 127; img.data[o + 2] = 127 + 127 / l; img.data[o + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }));
  };

  let T;
  const textures = () => {
    if (T) return T;
    const grass = speckle('#8a9a78', 14000, 90, 30, 55, 3, 9), asphalt = speckle('#808080', 16000, 220, 4, 50, 3, 3),
      bark = speckle('#776055', 3000, 25, 25, 36, 5, 40);
    const leaf = canvas(256, c => {
      for (let i = 0; i < 260; i++) {
        const r = Math.sqrt(Math.random()) * 108, a = rand(0, TAU);
        c.save(); c.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); c.rotate(rand(0, TAU));
        c.fillStyle = `hsl(${rand(80, 125)},${rand(40, 60)}%,${rand(22, 48)}%)`;
        c.beginPath(); c.ellipse(0, 0, 15, 6, 0, 0, TAU); c.fill(); c.restore();
      }
    });
    return (T = { grass: tex(grass, true), grassN: normalFrom(grass, 2), asphaltN: normalFrom(asphalt, 2.5), rough: tex(asphalt), bark: tex(bark, true), barkN: normalFrom(bark, 3), leaf: tex(leaf, true) });
  };

  // Büschel aus Blattkarten; beide Windungen, Normalen nach außen (weiches Licht)
  const cards = (n, place) => {
    const pos = [], nor = [], uv = [], idx = [], v = new THREE.Vector3(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const { p, size, out } = place(i, n);
      e.set(rand(-1, 1), rand(0, TAU), rand(-1, 1));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => {
        v.set(x * size, y * size, 0).applyEuler(e).add(p);
        pos.push(v.x, v.y, v.z); nor.push(out.x, out.y, out.z); uv.push((x + 1) / 2, (y + 1) / 2);
      });
      const b = i * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const instance = (grp, geo, mat, pts, scale) => {
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length), o = new THREE.Object3D();
    pts.forEach((p, i) => {
      const s = scale(p);
      o.position.set(p.x, 0, p.z); o.rotation.y = p.r * TAU; o.scale.setScalar(s); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, new THREE.Color().setHSL(0.22 + p.r * 0.1, 0.3, 0.72 + p.r * 0.2));
    });
    grp.add(mesh);
    return mesh;
  };

  World.addTrees = function (grp, pts, pine) {
    const t = textures();
    const crown = pine
      ? cards(90, (i, n) => { const f = i / n, a = i * 2.4, r = (1 - f) * 2.1; return { p: V(Math.cos(a) * r, 1.8 + f * 6, Math.sin(a) * r), size: 1.1 - f * 0.6, out: V(Math.cos(a), 0.7, Math.sin(a)).normalize() }; })
      : cards(70, () => { const d = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), r = rand(0.5, 1); return { p: V(d.x * 2.4 * r, 4.8 + d.y * 2 * r, d.z * 2.4 * r), size: rand(0.7, 1.1), out: d }; });
    const trunk = new THREE.CylinderGeometry(0.14, 0.38, 4.6, 9).translate(0, 2.3, 0);
    const scale = p => 0.75 + p.r * 0.9;
    const trunks = instance(grp, trunk, new THREE.MeshStandardMaterial({ map: t.bark, normalMap: t.barkN, roughness: 1 }), pts, scale);
    const leaves = instance(grp, crown, new THREE.MeshStandardMaterial({ map: t.leaf, alphaTest: 0.45, roughness: 0.85, color: pine ? 0x8fb8a0 : 0xffffff }), pts, scale);
    trunks.castShadow = leaves.castShadow = true;
  };

  const build = World.buildTrack;
  World.buildTrack = function (id) {
    const data = build.call(this, id), t = textures(), def = data.def;
    const ground = this.trackGroup.getObjectByName('ground').material, road = this.roadMat;
    t.grass.repeat.set(360, 360); t.grassN.repeat.set(360, 360);
    ground.map = t.grass; ground.normalMap = t.grassN;
    if (def.theme === 'night') ground.color.set('#3a3a4c');
    else ground.color.set('#a5c890');
    road.normalMap = t.asphaltN; road.roughnessMap = t.rough;
    road.roughness = Math.min(1, road.roughness * 1.8);
    t.asphaltN.repeat.set(3, 3); t.rough.repeat.set(3, 3);
    if (def.map !== 'canyon' && def.map !== 'winter') {
      const blade = cards(5, () => ({ p: V(rand(-0.3, 0.3), 0.25, rand(-0.3, 0.3)), size: 0.35, out: V(0, 1, 0) }));
      const n = { niedrig: 600, mittel: 2000, hoch: 4500 }[G.settings.quality] || 2000;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const k = randInt(0, data.N - 1), off = rand(data.halfW + 3.5, data.halfW + 22) * (Math.random() < 0.5 ? -1 : 1);
        const x = data.P[k].x - data.T[k].z * off, z = data.P[k].z + data.T[k].x * off;
        if (data.distToTrack(x, z) > data.halfW + 3.2) pts.push({ x, z, r: Math.random() });
      }
      instance(this.trackGroup, blade, new THREE.MeshStandardMaterial({ map: t.leaf, alphaTest: 0.45, roughness: 1 }), pts, p => 0.7 + p.r);
    }
    return data;
  };
})();
