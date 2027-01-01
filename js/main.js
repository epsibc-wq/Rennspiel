/* ============================================================
   RENNSPIEL — main.js
   Bootstrap, Haupt-Loop (fester Physik-Tick + Render),
   Kamera-System (Verfolg/Kopfpult/Motorrad/HZN/Zoom),
   Demo-Modus (Menü-Hintergrund: KI fährt Strecke),
   MP-Verdrahtung (Host/Client), Race-Fluss, Game-Over-Loop
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { $, $$, clamp, lerp, fmtTime } = window.U;

  const Game = {
    race: null,
    track: null,
    camMode: 0,               // 0 Verfolg, 1 Kopfpult, 2 Motorhaube, 3 TV/HZN, 4 Zoom/Cincam
    camModes: ['verfolg', 'kokpit', 'haube', 'tv', 'cincam'],
    camPos: new THREE.Vector3(),
    camLook: new THREE.Vector3(),
    camShakeT: 0,
    demo: null,               // Demo-Modus Race (Menü-Hintergrund)
    demoCars: [],
    garageScene: null,
    garageCar: null,
    garageCam: null,
    garageRot: 0,
    running: false,
    lastT: 0,
    acc: 0,
    speedBlur: 0,
    flash: 0,
    mpState: null,            // {mode:'host'|'client', ...}
    snapshotBuf: [],
    remoteMeshes: new Map(),
    playerEntry: null,
    bootDone: false,

    boot() {
      const canvas = $('#gl');
      window.G.World.init(canvas);
      window.G.World.loadTrees().catch(() => {});
      window.G.FX.init(window.G.World.renderer);
      window.G.Input.init();
      window.G.UI.init();
      window.G.UI.buildHUD();
      window.G.Audio.init();
      // Start-Car-Mesh für Demo + Garage vorbereiten
      this.buildDemoTrack();
      this.running = true;
      this.lastT = performance.now();
      requestAnimationFrame(t => this.frame(t));
      // Headless-Test-Hook: Tick manuell antreiben
      window.__tick = (n, dt) => { for (let i = 0; i < (n || 1); i++) this.fixedStep(dt || 1 / 120); };
      // Boot-Screen ausblenden, sobald bereit
      setTimeout(() => {
        const boot = $('#scr-boot');
        if (boot) boot.hidden = true;
        window.G.UI.showMain();
        this.bootDone = true;
      }, 400);
      window.addEventListener('error', e => { console.error('RUNTIME', e.message); });
    },

    /* ---------- Demo-Modus: Menü-Hintergrund mit KI-Fahrt ---------- */
    buildDemoTrack() {
      const def = G.TRACKS[0]; // Fjord Ring als Default-Hintergrund
      this.track = new G.Track(def);
      window.G.World.buildSky(def);
      window.G.World.buildTrackChunks(this.track);
      // Demo-Race mit 5 Bots, endless
      const demo = new G.Race({ track: this.track, mode: def.mode, laps: 0 });
      const palette = ['#ff6a00', '#7fd4ff', '#b23a1f', '#2a7a4a', '#c8a24a', '#7a4aaa'];
      for (let i = 0; i < 5; i++) {
        const carDef = G.CARS[i % G.CARS.length];
        const e = demo.addEntry(carDef, false, true, 'mittel', 'Demo ' + (i + 1), palette[i % palette.length]);
        this.loadCarMesh(e);
      }
      demo.placeGrid();
      demo.rubberband = false;
      this.demo = demo;
      this.camMode = 4; // Cincam für Menü
      window.G.World.setupReflector ? null : null;
    },

    loadCarMesh(e) {
      const p = window.G.buildCar(e.def, { color: e.color });
      p.then(mesh => {
        e.mesh = mesh;
        if (this.demo && this.demo.entries.includes(e)) this.demo.scene_add && this.demo.scene_add(mesh);
        else if (this.race && this.race.entries.includes(e)) this.race.scene_add && this.race.scene_add(mesh);
        window.G.World.scene.add(mesh);
        this.syncMeshNow(e);
      }).catch(err => {
        console.warn('car load failed', e.def.id, err);
        // Fallback: prozedural
        const mesh = window.G.buildProceduralCar(e.def, { color: e.color });
        e.mesh = mesh;
        window.G.World.scene.add(mesh);
      });
    },

    syncMeshNow(e) {
      if (e.mesh && e.state) {
        e.mesh.position.set(e.state.x, e.state.y + 0.02, e.state.z);
        e.mesh.rotation.y = e.state.heading;
      }
    },

    /* ---------- Haupt-Loop ---------- */
    frame(now) {
      requestAnimationFrame(t => this.frame(t));
      try {
        let dt = (now - this.lastT) / 1000;
        this.lastT = now;
        if (dt > 0.25) dt = 0.25; // Clamp nach Tab-Wechsel
        this.acc += dt;
        const STEP = 1 / 120;
        let steps = 0;
        while (this.acc >= STEP && steps < 8) {
          this.fixedStep(STEP);
          this.acc -= STEP;
          steps++;
        }
        if (steps >= 8) this.acc = 0;
        if (window.G.World.reflectRT) window.G.World.renderReflection(window.G.World.camera, window.G.World.scene);
        this.renderFrame(dt);
      } catch (e) {
        console.error('frame error', e);
        // Loop lebt weiter (kein Freeze)
      }
    },

    fixedStep(dt) {
      // Demo läuft immer (Menü-Hintergrund + als Strecken-Vorschau)
      if (this.demo && !this.race) {
        this.demo.update(dt, null);
      }
      if (this.race) {
        const input = window.G.Input.poll();
        // Reset-Taste
        if (input.reset && this.playerEntry) this.resetPlayer();
        this.race.update(dt, input);
        // MP: Input senden + Snapshots empfangen
        if (this.mpState && this.mpState.mode === 'client') {
          window.G.NET.sendInput(input);
        }
        if (this.mpState && this.mpState.mode === 'host' && this.race.state === 'racing') {
          this.mpSendTimer = (this.mpSendTimer || 0) + dt;
          if (this.mpSendTimer > 1 / 15) {
            this.mpSendTimer = 0;
            this.mpBroadcast();
          }
        }
        // Ende?
        if (this.race.state === 'finished' && !this.race._resultShown) {
          this.race._resultShown = true;
          setTimeout(() => window.G.UI.showResults(this.race), 1200);
        }
      }
    },

    mpBroadcast() {
      if (!this.race) return;
      const snap = {
        t: 'snapshot',
        time: this.race.time,
        cars: this.race.entries.map(e => ({
          id: e.isPlayer ? 'me' : (e.remoteId || e.name),
          x: +e.state.x.toFixed(2), z: +e.state.z.toFixed(2), y: +e.state.y.toFixed(2),
          h: +e.state.heading.toFixed(3), vx: +e.state.vx.toFixed(2), vz: +e.state.vz.toFixed(2),
          lap: e.state.lap, prog: +e.state.progress.toFixed(4), pos: e.state.position,
          fin: e.finished ? 1 : 0,
        })),
      };
      window.G.NET.broadcastSnapshot(snap);
    },

    renderFrame(dt) {
      const W = window.G.World;
      const race = this.race || this.demo;
      if (!race) return;
      // Kamera
      this.updateCamera(race, dt);
      // Chunk-Visibility um Spieler/Demo-Kamera
      W.updateChunks(this.camPos, race.track);
      // Motion-Blur-Faktor aus Geschwindigkeit
      const player = race.player || race.entries[0];
      const speed = player ? Math.hypot(player.state.vx, player.state.vz) : 0;
      this.speedBlur = lerp(this.speedBlur, clamp(speed / 60, 0, 1), dt * 4);
      // Flash decay
      this.flash = Math.max(0, this.flash - dt * 3);
      // Rauch/Partikel
      if (this.smoke) this.smoke.update(dt);
      // Render via FX-Pipeline
      const state = {
        speedBlur: this.speedBlur * (G.settings.motionBlur ? 1 : 0),
        bloomStrength: 0.55,
        flash: this.flash,
        flashColor: [1, 0.9, 0.7],
      };
      window.G.FX.render(W.scene, W.camera, state);
      // HUD
      if (this.race && this.playerEntry && !$('#scr-results') || true) {
        if (this.race && this.playerEntry) window.G.UI.updateHUD(this.race, this.playerEntry);
      }
      // Engine-Sound
      this.updateEngineAudio(race, dt);
    },

    updateEngineAudio(race, dt) {
      if (!G.Audio.ready) return;
      const player = race.player;
      if (!player) {
        // Demo: leiser Motor-Sound des führenden Bots
        const lead = race.entries[0];
        if (lead && lead.engineStack) {
          const dist = clamp(1 - this.camPos.distanceTo(lead.mesh ? lead.mesh.position : new THREE.Vector3()) / 120, 0, 1);
          G.Audio.updateEngine(lead.engineStack, lead.state.rpm, 0.5, dist * 0.5);
        }
        return;
      }
      if (!player.engineStack) player.engineStack = G.Audio.createEngine();
      const dist = 0.9;
      G.Audio.updateEngine(player.engineStack, player.state.rpm, player.state.throttle || 0, dist);
    },

    /* ---------- Kamera ---------- */
    updateCamera(race, dt) {
      const cam = window.G.World.camera;
      const player = race.player || race.entries.find(e => e.isPlayer) || race.entries[0];
      if (!player) return;
      const st = player.state;
      const speed = Math.hypot(st.vx, st.vz);
      const heading = st.heading;
      const fx = Math.sin(heading), fz = Math.cos(heading);

      let targetPos = new THREE.Vector3(), lookAt = new THREE.Vector3();
      const mode = this.camMode;

      if (mode === 0) { // Verfolg
        const dist = 7.5 + speed * 0.06;
        const height = 3.2 + speed * 0.02;
        targetPos.set(st.x - fx * dist, st.y + height, st.z - fz * dist);
        lookAt.set(st.x + fx * 6, st.y + 1.2, st.z + fz * 6);
      } else if (mode === 1) { // Kopfpult
        targetPos.set(st.x - fx * 0.1, st.y + 1.15, st.z - fz * 0.1);
        lookAt.set(st.x + fx * 10, st.y + 1.0, st.z + fz * 10);
      } else if (mode === 2) { // Haube
        targetPos.set(st.x + fx * 1.2, st.y + 0.75, st.z + fz * 1.2);
        lookAt.set(st.x + fx * 14, st.y + 0.9, st.z + fz * 14);
      } else if (mode === 3) { // TV
        const track = race.track;
        const a = track.at(st.s + 30);
        targetPos.set(a.p.x + a.n.x * 14, a.p.y + 8, a.p.z + a.n.z * 14);
        lookAt.set(st.x, st.y + 1, st.z);
      } else { // Cincam (Menü/Demo): langsame Orbit + follows
        const t = performance.now() * 0.00006;
        const orbitR = 26;
        targetPos.set(st.x + Math.cos(t) * orbitR, st.y + 9, st.z + Math.sin(t) * orbitR);
        lookAt.set(st.x, st.y + 1, st.z);
      }

      // SMoothing: Position lerpt, Blick stricter
      const posLerp = mode === 1 || mode === 2 ? 1 : clamp(dt * (mode === 3 ? 3 : 6), 0, 1);
      this.camPos.lerp(targetPos, posLerp);
      this.camLook.lerp(lookAt, clamp(dt * 8, 0, 1));
      // Shake
      window.G.World.applyShake(cam, dt);
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      // FOV mit Speed (wenn shake an)
      const targetFov = G.settings.fov + clamp(speed * 0.12, 0, 14);
      if (Math.abs(cam.fov - targetFov) > 0.1) {
        cam.fov = lerp(cam.fov, targetFov, dt * 3);
        cam.updateProjectionMatrix();
      }
      // Kamera-Shake bei hoher Speed + offroad
      if (G.settings.shake) {
        const shakeAmt = clamp(speed / 80, 0, 1) * 0.02 + player.state.offTrack * 0.05;
        if (shakeAmt > 0.005 && Math.random() < shakeAmt * 8) window.G.World.shake(shakeAmt * 2);
      }
    },

    resetPlayer() {
      const p = this.playerEntry || (this.race && this.race.player);
      if (!p || !this.race) return;
      const track = this.race.track;
      const a = track.at(p.state.s);
      p.state.x = a.p.x; p.state.z = a.p.z; p.state.y = a.p.y;
      p.state.heading = Math.atan2(a.t.x, a.t.z);
      p.state.vx = 0; p.state.vz = 0; p.state.yawRate = 0;
      p.state.spinout = 0;
      this.toast('Zurück auf der Strecke');
    },

    toast: (msg) => window.G.UI.toast(msg),

    /* ---------- View wechseln (C / Gamepad Y) ---------- */
    cycleView() {
      this.camMode = (this.camMode + 1) % this.camModes.length;
      this.toast('Ansicht: ' + this.camModes[this.camMode]);
      window.G.Input.take('view');
    },
  };

  /* ---------- Tastenkürzel global ---------- */
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyC') Game.cycleView();
    if (e.code === 'KeyM' && Game.race) { G.settings.showMinimap = !G.settings.showMinimap; }
  });

  G.Game = Game;
  window.Game = Game;

  document.addEventListener('DOMContentLoaded', () => Game.boot());
})();
