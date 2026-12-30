/* RENNSPIEL — pbrtex.js — echte CC0-PBR-Texturen (Poly Haven, 1K, diff+normal+rough) — made by epsimc
   Quelle wie bei "Scandinavian Flick": Poly Haven / ambientCG (CC0). Materialien werden sofort mit
   Fallback-Werten angelegt; Texturen hängen sich asynchron dran — kein Boot-Blocking. */
'use strict';

window.PBR = (function () {
  const BASE = 'textures/pbr/';
  const cacheTex = {};            // key -> THREE.Texture
  const variants = {};           // key -> [Texture-Clones mit eigenem repeat]
  const cacheMat = {};           // matKey -> THREE.MeshStandardMaterial

  function loadTex(key, file, srgb) {
    if (cacheTex[key]) return cacheTex[key];
    const t = new THREE.TextureLoader().load(BASE + file, function () {
      // Original hat Bild: alle Clone-Varianten versorgen + hochladen
      const vs = variants[key];
      if (vs) vs.forEach(function (v) { v.image = t.image; v.needsUpdate = true; });
    }, undefined, function () { t.userData.broken = true; });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) { if (THREE.SRGBColorSpace !== undefined && ('colorSpace' in t)) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding; }
    cacheTex[key] = t;
    variants[key] = variants[key] || [];
    return t;
  }

  /* Textur-Variante mit eigenem repeat (geteiltes Image, eigener Upload) */
  function texR(key, file, srgb, rx, ry) {
    const ck = key + '@' + rx + 'x' + ry;
    if (cacheTex[ck]) return cacheTex[ck];
    const src = loadTex(key, file, srgb);
    const t = new THREE.Texture();
    t.image = src.image;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = src.anisotropy;
    if (srgb) { if (THREE.SRGBColorSpace !== undefined && ('colorSpace' in t)) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding; }
    t.repeat.set(rx, ry);
    cacheTex[ck] = t;
    variants[key].push(t);
    return t;
  }

  /* PBR-Material pro Oberfläche; opts: {rx, ry, color, rough, metal, ns} */
  function mat(name, opts) {
    opts = opts || {};
    const key = name + '|' + (opts.rx || 1) + 'x' + (opts.ry || 1) + '|' + (opts.color == null ? '' : opts.color) + '|' + (opts.rough == null ? '' : opts.rough) + '|' + (opts.metal == null ? '' : opts.metal) + '|' + (opts.ns == null ? '' : opts.ns);
    if (cacheMat[key]) return cacheMat[key];
    const useR = !!opts.rx;
    const map = useR ? texR(name, name + '__diff.jpg', true, opts.rx, opts.ry || 1) : loadTex(name, name + '__diff.jpg', true);
    const nor = useR ? texR(name + '_n', name + '__nor_gl.jpg', false, opts.rx, opts.ry || 1) : loadTex(name + '_n', name + '__nor_gl.jpg', false);
    const rough = useR ? texR(name + '_r', name + '__rough.jpg', false, opts.rx, opts.ry || 1) : loadTex(name + '_r', name + '__rough.jpg', false);
    const m = new THREE.MeshStandardMaterial({
      color: opts.color != null ? opts.color : 0xffffff,
      roughness: opts.rough != null ? opts.rough : 1.0,
      metalness: opts.metal != null ? opts.metal : 0.0,
      map: map, normalMap: nor, roughnessMap: rough
    });
    if (opts.ns != null) m.normalScale = new THREE.Vector2(opts.ns, opts.ns);
    cacheMat[key] = m;
    return m;
  }

  return { mat: mat, tex: loadTex, texR: texR };
})();