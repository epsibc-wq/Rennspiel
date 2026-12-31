/* ============================================================
   RENNSPIEL — fx.js
   Post-Processing-Pipeline (hand-rolled, ohne examples/):
   Bloom (bright+blur), Speed-Motion-Blur (radial), Color-Grading
   (lift/gamma/gain + saturation + vignette), Film-Grain.
   Volumetric-Feeling: FogExp2 + Lichtkegel-Billboards + Nebel-Fade.
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp } = window.U;

  const FS_QUAD_VERT = `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const FX = {
    ready: false,
    sceneRT: null, brightRT: null, blurA: null, blurB: null,
    quadScene: null, quadCam: null, quadMesh: null,
    matBright: null, matBlur: null, matComposite: null,
    speed: 0,           // 0..1 für Motion Blur
    grading: 'kalt',

    init(renderer) {
      this.renderer = renderer;
      const size = new THREE.Vector2();
      renderer.getSize(size);
      this.W = Math.max(2, size.x); this.H = Math.max(2, size.y);
      this.quadScene = new THREE.Scene();
      this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const geo = new THREE.PlaneGeometry(2, 2);
      this.quadMesh = new THREE.Mesh(geo, null);
      this.quadMesh.frustumCulled = false;
      this.quadScene.add(this.quadMesh);

      this.matBright = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, threshold: { value: 1.0 }, knee: { value: 0.5 } },
        vertexShader: FS_QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform float threshold; uniform float knee;
          varying vec2 vUv;
          void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            float br = max(c.r, max(c.g, c.b));
            float soft = clamp(br - threshold + knee, 0.0, 2.0*knee);
            soft = soft*soft/(4.0*knee+0.0001);
            float contrib = max(soft, br - threshold) / max(br, 0.0001);
            gl_FragColor = vec4(c.rgb * contrib, 1.0);
          }`,
        depthTest: false, depthWrite: false,
      });

      this.matBlur = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, texel: { value: new THREE.Vector2() } },
        vertexShader: FS_QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 texel;
          varying vec2 vUv;
          void main(){
            vec4 sum = vec4(0.0);
            // 9-Tap Gaussian
            float w[5]; w[0]=0.2270; w[1]=0.1945; w[2]=0.1216; w[3]=0.0540; w[4]=0.0162;
            sum += texture2D(tDiffuse, vUv) * w[0];
            for(int i=1;i<5;i++){
              vec2 off = dir * texel * float(i) * 1.6;
              sum += texture2D(tDiffuse, vUv + off) * w[i];
              sum += texture2D(tDiffuse, vUv - off) * w[i];
            }
            gl_FragColor = sum;
          }`,
        depthTest: false, depthWrite: false,
      });

      this.matComposite = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null }, tBloom: { value: null },
          bloomStrength: { value: 0.6 },
          speedBlur: { value: 0.0 },        // 0..1
          blurSamples: { value: 8 },
          saturation: { value: 1.0 },
          lift: { value: new THREE.Vector3(0, 0, 0) },
          gamma: { value: new THREE.Vector3(1, 1, 1) },
          gain: { value: new THREE.Vector3(1, 1, 1) },
          vignette: { value: 0.35 },
          grain: { value: 0.03 },
          time: { value: 0 },
          flash: { value: 0.0 },            // weiß/blitz bei Kollision/Boost
          flashColor: { value: new THREE.Vector3(1, 1, 1) },
          underwater: { value: 0.0 },
        },
        vertexShader: FS_QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform sampler2D tBloom;
          uniform float bloomStrength; uniform float speedBlur; uniform float blurSamples;
          uniform float saturation; uniform vec3 lift; uniform vec3 gamma; uniform vec3 gain;
          uniform float vignette; uniform float grain; uniform float time;
          uniform float flash; uniform vec3 flashColor; uniform float underwater;
          varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){
            vec2 uv = vUv;
            vec3 col;
            if (speedBlur > 0.01) {
              // radialer Motion Blur vom Screen-Zentrum (Geschwindigkeitsempfinden)
              vec2 dir = uv - 0.5;
              float dist = length(dir);
              float amt = speedBlur * dist * 0.06;
              col = vec3(0.0);
              float tot = 0.0;
              for(int i=0;i<10;i++){
                if(float(i) >= blurSamples) break;
                float t = float(i)/max(1.0, blurSamples-1.0);
                float w = 1.0 - t*0.6;
                col += texture2D(tDiffuse, uv - dir*amt*t).rgb * w;
                tot += w;
              }
              col /= tot;
            } else {
              col = texture2D(tDiffuse, uv).rgb;
            }
            // Bloom dazu
            col += texture2D(tBloom, uv).rgb * bloomStrength;
            // Flash (Kollision/Boost)
            col += flashColor * flash;
            // Grading: lift/gamma/gain
            col = col * gain;
            col = pow(max(col, 0.0), 1.0/gamma);
            col = col + lift * (1.0 - col);
            // Sättigung
            float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = mix(vec3(lum), col, saturation);
            // Vignette (smoothstep-Edges in RICHTiger Reihenfolge — reversed ist undefined!)
            vec2 sc = (uv - 0.5) * 2.0;
            float v = 1.0 - smoothstep(0.35, 0.85, length(sc));
            col *= mix(1.0, v, vignette);
            // Grain
            col += (hash(uv * (1.0 + fract(time))) - 0.5) * grain;
            gl_FragColor = vec4(col, 1.0);
          }`,
        depthTest: false, depthWrite: false,
      });

      this.allocate(this.W, this.H);
      this.ready = true;
      this.setGrading(this.grading);
    },

    allocate(w, h) {
      const disposeRT = (rt) => { if (rt) rt.dispose(); };
      disposeRT(this.sceneRT); disposeRT(this.brightRT); disposeRT(this.blurA); disposeRT(this.blurB);
      const opts = { type: THREE.HalfFloatType, depthBuffer: true };
      this.sceneRT = new THREE.WebGLRenderTarget(w, h, opts);
      this.sceneRT.texture.encoding = THREE.sRGBEncoding;
      const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
      this.brightRT = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType });
      this.blurA = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType });
      this.blurB = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType });
      this.W = w; this.H = h;
      this.matBlur.uniforms.texel.value.set(1 / hw, 1 / hh);
    },

    resize(w, h) {
      if (Math.abs(w - this.W) > 2 || Math.abs(h - this.H) > 2) this.allocate(w, h);
    },

    setGrading(name) {
      this.grading = name;
      const u = this.matComposite.uniforms;
      const set = (lift, gamma, sat, vig) => {
        u.lift.value.set(lift[0], lift[1], lift[2]);
        u.gamma.value.set(gamma[0], gamma[1], gamma[2]);
        u.saturation.value = sat;
        u.vignette.value = vig;
      };
      if (name === 'kalt') set([0.0, 0.01, 0.045], [0.96, 0.98, 1.04], 1.06, 0.38);
      else if (name === 'warm') set([0.05, 0.015, 0.0], [1.05, 1.0, 0.92], 1.1, 0.34);
      else if (name === 'neon') set([0.02, 0.0, 0.05], [1.1, 0.94, 1.12], 1.3, 0.45);
      else set([0, 0, 0], [1, 1, 1], 1.0, 0.25); // neutral
    },

    /* render(scene, camera) mit aktiven FXuniforms */
    render(scene, camera, state) {
      state = state || {};
      const r = this.renderer;
      if (!this.ready) { r.render(scene, camera); return; }
      this.resize(r.domElement.width, r.domElement.height);
      // 1) scene → RT (linear, tone mapping aus)
      const oldTM = r.toneMapping;
      r.toneMapping = THREE.NoToneMapping;
      r.setRenderTarget(this.sceneRT);
      r.clear();
      r.render(scene, camera);
      // 2) bright pass
      this.matBright.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.matBright.uniforms.threshold.value = state.bloomThreshold != null ? state.bloomThreshold : 1.0;
      this.quadMesh.material = this.matBright;
      r.setRenderTarget(this.brightRT);
      r.render(this.quadScene, this.quadCam);
      // 3) blur H + V (2 Iterationen für weicheren Glow)
      const iters = state.bloomIterations != null ? state.bloomIterations : 2;
      let src = this.brightRT;
      for (let i = 0; i < iters; i++) {
        this.matBlur.uniforms.tDiffuse.value = src.texture;
        this.matBlur.uniforms.dir.value.set(1, 0);
        this.quadMesh.material = this.matBlur;
        r.setRenderTarget(this.blurA); r.render(this.quadScene, this.quadCam);
        this.matBlur.uniforms.tDiffuse.value = this.blurA.texture;
        this.matBlur.uniforms.dir.value.set(0, 1);
        r.setRenderTarget(this.blurB); r.render(this.quadScene, this.quadCam);
        src = this.blurB;
      }
      // 4) composite → screen
      const u = this.matComposite.uniforms;
      u.tDiffuse.value = this.sceneRT.texture;
      u.tBloom.value = src.texture;
      u.bloomStrength.value = G.settings.bloom ? (state.bloomStrength != null ? state.bloomStrength : 0.55) : 0.0;
      u.speedBlur.value = G.settings.motionBlur ? (state.speedBlur || 0) : 0.0;
      u.blurSamples.value = G.settings.quality === 'hoch' ? 8 : (G.settings.quality === 'mittel' ? 5 : 3);
      u.time.value = performance.now() * 0.001;
      u.flash.value = state.flash || 0;
      if (state.flashColor) u.flashColor.value.set(state.flashColor[0], state.flashColor[1], state.flashColor[2]);
      u.underwater.value = state.underwater || 0;
      r.toneMapping = oldTM;
      r.setRenderTarget(null);
      this.quadMesh.material = this.matComposite;
      r.render(this.quadScene, this.quadCam);
    },

    dispose() {
      [this.sceneRT, this.brightRT, this.blurA, this.blurB].forEach(rt => rt && rt.dispose());
      this.ready = false;
    },
  };

  /* ---------- Lichtkegel / Volumetric-Feeling: additive Billboards ---------- */
  function makeLightCone(color, height, radius) {
    const geo = new THREE.CylinderGeometry(radius * 0.12, radius, height, 12, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color), transparent: true, opacity: 0.055,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = Math.PI; // spitze nach oben = Lampe oben? wir drehen pro placement
    return m;
  }

  /* ---------- Reifenspur/Rauch Partikel (billig: Points mit Alter) ---------- */
  function makeSmokeSystem(max) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3);
    const alpha = new Float32Array(max);
    const size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(0xcccccc) } },
      vertexShader: `
        attribute float aAlpha; attribute float aSize;
        varying float vA;
        void main(){
          vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (240.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 color; varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(d)) * vA;
          gl_FragColor = vec4(color, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    const parts = [];
    return {
      points,
      emit(x, y, z, vx, vy, vz, s, life) {
        if (parts.length >= max) parts.shift();
        parts.push({ x, y, z, vx, vy, vz, s, life, age: 0 });
      },
      update(dt) {
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.age += dt;
          if (p.age >= p.life) { parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          p.vy += dt * 0.6; p.vx *= 0.98; p.vz *= 0.98;
        }
        const pa = geo.attributes.position, aa = geo.attributes.aAlpha, as = geo.attributes.aSize;
        for (let i = 0; i < max; i++) {
          if (i < parts.length) {
            const p = parts[i];
            pa.setXYZ(i, p.x, p.y, p.z);
            aa.setX(i, (1 - p.age / p.life) * 0.5);
            as.setX(i, p.s * (1 + p.age * 2));
          } else { aa.setX(i, 0); as.setX(i, 0); }
        }
        pa.needsUpdate = true; aa.needsUpdate = true; as.needsUpdate = true;
      },
      setColor(hex) { mat.uniforms.color.value.setHex(hex); },
    };
  }

  G.FX = FX;
  G.makeLightCone = makeLightCone;
  G.makeSmokeSystem = makeSmokeSystem;
})();
