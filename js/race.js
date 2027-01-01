/* ============================================================
   RENNSPIEL — race.js
   Renn-Zustandsmaschine: Start countdown, Runden/Zählung,
   Positionen, Bot-KI (Skill-Stufen, Race-Line, Überholen,
   Handbremse-Flick in Haarnadeln), Item-Boxen (Party),
   Drift-Score (Flick), Ergebnisse + Belohnungen
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp, lerp, fmtTime, angDiff } = window.U;

  const SKILLS = [
    { id: 'leicht', name: 'Leicht', speed: 0.82, line: 0.9, error: 0.16, brake: 0.8, rubber: 0.10 },
    { id: 'mittel', name: 'Mittel', speed: 0.92, line: 0.95, error: 0.08, brake: 0.92, rubber: 0.05 },
    { id: 'schwer', name: 'Schwer', speed: 1.0, line: 1.0, error: 0.03, brake: 1.0, rubber: 0.0 },
    { id: 'pro', name: 'Pro', speed: 1.06, line: 1.05, error: 0.012, brake: 1.05, rubber: 0.0 },
  ];

  function skillById(id) { return SKILLS.find(s => s.id === id) || SKILLS[1]; }

  class Race {
    constructor(opts) {
      this.track = opts.track;                 // G.Track
      this.mode = opts.mode || 'circuit';      // circuit | mountain | drift | party
      this.laps = opts.laps || this.track.def.laps || 3;
      this.entries = [];                       // {car(def), state, mesh, isPlayer, isBot, skill, name, color, finished, finishTime, place}
      this.state = 'countdown';                 // countdown | racing | finished | drift
      this.countdown = 3.999;
      this.time = 0;
      this.player = null;
      this.onLap = null; this.onFinish = null; this.onCountdown = null;
      this.items = [];                          // aktive Item-Boxen (party)
      this.itemMeshes = [];
      this.driftCombo = 0; this.driftBank = 0; this.driftTimer = 0;
      this.finishedCount = 0;
      this.finishOrder = [];
      this.rubberband = true;
    }

    addEntry(def, isPlayer, isBot, skillId, name, color) {
      const e = {
        def, isPlayer: !!isPlayer, isBot: !!isBot,
        skill: skillById(skillId || 'mittel'),
        name: name || (isPlayer ? G.profile.name : 'Bot ' + (this.entries.length + 1)),
        color: color || def.model.body,
        state: G.createCarState(),
        mesh: null, cockpit: null,
        finished: false, finishTime: null, place: 0,
        lapTimes: [], bestLap: null,
        botPhase: Math.random() * 10,
        botSeed: Math.random() * 10,
        botLine: 0,          // aktueller Seitenversatz der Bot-Linie
        botTargetLine: 0,
        botMistake: 0,
        boostT: 0, shieldT: 0, spinT: 0,
        driftScore: 0,
        remote: false,
      };
      this.entries.push(e);
      if (isPlayer) this.player = e;
      return e;
    }

    /* Aufstellung: versetztes Boxergitter (2 pro Reihe) */
    placeGrid() {
      const slots = this.track.gridSlots;
      this.entries.forEach((e, i) => {
        const slot = slots[i % slots.length];
        const a = this.track.at(slot.s);
        const st = e.state;
        st.x = a.p.x + a.n.x * slot.off;
        st.z = a.p.z + a.n.z * slot.off;
        st.y = a.p.y;
        st.heading = Math.atan2(a.t.x, a.t.z);
        st.s = slot.s; st.lastS = slot.s; st.lap = 0;
        st.vx = 0; st.vz = 0; st.yawRate = 0; st.steer = 0;
        st.progress = slot.s / this.track.length;
        this.syncMesh(e);
      });
      this.updatePlaces();
    }

    /* Car-vs-Car: simpler Push-Apart, damit Autos nicht ineinander tunnaeln */
    collideCars() {
      const es = this.entries;
      const R = 3.4;
      for (let i = 0; i < es.length; i++) {
        for (let j = i + 1; j < es.length; j++) {
          const a = es[i].state, b = es[j].state;
          const dx = b.x - a.x, dz = b.z - a.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 1e-6 && d2 < R * R) {
            const d = Math.sqrt(d2);
            const push = (R - d) * 0.5;
            const nx = dx / d, nz = dz / d;
            a.x -= nx * push; a.z -= nz * push;
            b.x += nx * push; b.z += nz * push;
            a.vx *= 0.985; a.vz *= 0.985; b.vx *= 0.985; b.vz *= 0.985;
          }
        }
      }
    }

    syncMesh(e) {
      if (!e.mesh) return;
      const st = e.state;
      e.mesh.position.set(st.x, st.y + 0.02, st.z);
      e.mesh.rotation.y = st.heading;
      // Karosserie-Dynamik: Roll/Pitch aus Quer-/Längsbeschleunigung (visuell)
      const speed = Math.hypot(st.vx, st.vz);
      const stats = G.physicsStats(e.def);
      // Roll: seitliche G-Kraft → mesh.rotation.z (lokal)
      const latG = clamp(st.yawRate * speed / 9.81, -1.2, 1.2);
      e.mesh.rotation.z = lerp(e.mesh.rotation.z || 0, -latG * stats.rollK * 8, 0.15);
      // Pitch: Beschleunigung → rotation.x
      e.mesh.rotation.x = lerp(e.mesh.rotation.x || 0, clamp((st.throttleAcc || 0) * stats.pitchK * 4, -0.06, 0.06), 0.1);
      // Räder drehen + lenken (proc cars)
      const ud = e.mesh.userData || {};
      if (ud.wheels) {
        const wheelR = 0.34;
        const rot = speed / wheelR * (1 / 60);
        for (const k in ud.wheels) {
          const w = ud.wheels[k];
          w.rotation.x -= rot;
          if (w.userData.front) w.rotation.y = st.steer * 0.5;
        }
      }
      // GLB-Räder: nur Drehung um lokale X-Achse (falls gefunden)
      if (ud.wheelNodes) {
        for (const k in ud.wheelNodes) {
          const list = ud.wheelNodes[k];
          if (!list) continue;
          list.forEach(m => { m.rotation.x -= speed / 0.34 * (1 / 60); });
        }
      }
    }

    updatePlaces() {
      // Sortierung: finished zuerst (nach finishTime), dann nach progress (lap*1+progress)
      const arr = this.entries.slice();
      arr.sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return (b.state.lap + b.state.progress) - (a.state.lap + a.state.progress);
      });
      arr.forEach((e, i) => { e.place = i + 1; e.state.position = i + 1; });
      this.sorted = arr;
    }

    /* ---------- Bot-Eingabe ---------- */
    botInput(e, dt) {
      const st = e.state;
      const track = this.track;
      const skill = e.skill;
      const L = track.length;
      // Speed für Lookahead
      const speed = Math.hypot(st.vx, st.vz);
      const lookS = clamp(12 + speed * 0.55, 12, 60);
      // Zielpunkt auf der Linie (mit bot-seitenversatz für Überhollinien)
      e.botPhase += dt;
      // Ziel-Line: sanftes, bounded Slalom (fester Seed pro Bot — kein Chirp!)
      const wander = Math.sin(e.botPhase * 0.35 + e.botSeed) * 0.5 + 0.5;
      const wanderOffset = (wander - 0.5) * track.width * 0.3 * skill.line;
      const aHead = track.at(st.s + lookS);
      const tx = aHead.p.x + aHead.n.x * e.botTargetLine;
      const tz = aHead.p.z + aHead.n.z * e.botTargetLine;
      // Lenken: Winkel zum Ziel relativ Heading (PD + Error-Rauschen nach Skill)
      const desired = Math.atan2(tx - st.x, tz - st.z);
      let err = angDiff(st.heading, desired);
      // zufälliger Fehler (Skill)
      e.botMistake -= dt;
      if (e.botMistake <= 0) {
        e.botMistake = 1.5 + Math.random() * 4;
        e.botErr = (Math.random() - 0.5) * skill.error * 2;
      }
      err += (e.botErr || 0) * 0.3;
      const steer = clamp(err * 2.2 * skill.line, -1, 1);
      // Tempo: Krümmung voraus → Ziel-speed
      const curvAhead = this.curvatureAt(st.s + 20) * 0.6 + this.curvatureAt(st.s + 45) * 0.4;
      const stats = G.physicsStats(e.def);
      const cornerG = stats.gripG * 9.81;
      // Kurven-Tempo: v = sqrt(a_lat / Krümmung), dann auf [4, topSpeed] begrenzen.
      // (Clamp NACH der sqrt — sonst deckelt der Bruch vorher auf einen konstanten Wert!)
      const vCorner = clamp(Math.sqrt(cornerG / Math.max(0.002, curvAhead * 1.4)), 4, stats.topSpeed);
      const target = Math.min(stats.topSpeed * skill.speed, vCorner * skill.brake);
      const throttle = speed < target - 1 ? 1 : (speed < target ? 0.4 : 0);
      const brake = speed > target + 3 ? clamp((speed - target) / 12, 0, 1) : 0;
      // Handbremse-Flick: enge Haarnadel bei zu hohem Speed
      const curvNow = this.curvatureAt(st.s);
      const handbrake = (curvNow > 0.14 && speed > 22 && skill.id !== 'leicht') ? 1 : 0;
      // Rubber-Banding (nur leve/stufe)
      let rubberMul = 1;
      if (this.rubberband && e.isBot && this.player) {
        const gap = this.player.state.lap + this.player.state.progress - (st.lap + st.progress);
        rubberMul = 1 + clamp(gap * 0.02, -0.08, 0.12) * skill.rubber * 10;
      }
      // Vermeidung: nearer Vordermann → Linie wechseln (frischer Offset pro Tick, kein Ratchet)
      let avoidOffset = 0;
      const nNow = track.at(st.s).n;
      for (const o of this.entries) {
        if (o === e || o.finished) continue;
        const ost = o.state;
        const ds = ((ost.s - st.s) % L + L) % L;
        if (ds > 0.5 && ds < 16) {
          const lat = (ost.x - st.x) * nNow.x + (ost.z - st.z) * nNow.z;
          if (Math.abs(lat) < 3.4) avoidOffset = (lat > 0 ? -1 : 1) * track.width * 0.32;
        }
      }
      const lineTarget = clamp(wanderOffset + avoidOffset, -track.width * 0.42, track.width * 0.42);
      e.botTargetLine = lerp(e.botTargetLine, lineTarget, clamp(dt * 1.5, 0, 1));
      return {
        steer: clamp(steer, -1, 1),
        throttle: throttle * rubberMul,
        brake,
        handbrake,
        boost: 0,
      };
    }

    curvatureAt(s) {
      const track = this.track;
      const L = track.length;
      s = ((s % L) + L) % L;
      const i = Math.floor(s / L * track.N) % track.N;
      // gemittelte Krümmung über 10 Samples
      let sum = 0;
      for (let k = 0; k < 10; k++) sum += track.curv[(i + k) % track.N];
      return sum / 10;
    }

    /* ---------- Haupt-Update ---------- */
    update(dt, playerInput) {
      if (this.state === 'countdown') {
        this.countdown -= dt;
        const n = Math.ceil(this.countdown);
        if (this.onCountdown) this.onCountdown(this.countdown);
        if (this.countdown <= 0) {
          this.state = 'racing';
          this.time = 0;
          this.entries.forEach(e => { e.state.lapStart = 0; });
          if (this.onCountdown) this.onCountdown(0);
        }
        return;
      }
      if (this.state === 'finished') { this.time += dt; return; }

      this.time += dt;
      const L = this.track.length;
      const statsDt = dt;

      for (const e of this.entries) {
        if (e.finished) continue;
        let input;
        if (e.isPlayer) input = playerInput;
        else if (e.isBot) input = this.botInput(e, dt);
        else input = e.remoteInput || { steer: 0, throttle: 0, brake: 0, handbrake: 0 }; // MP-Remote
        const stats = G.physicsStats(e.def);
        // Substeps für Stabilität
        const sub = dt > 1 / 50 ? 2 : 1;
        const sdt = statsDt / sub;
        const sBefore = e.state.s; // VOR dem Step — stepCar überschreibt lastS, daher hier snapshoten
        for (let i = 0; i < sub; i++) {
          G.stepCar(e.state, input, stats, this.track, sdt);
        }
        // Stenzler: GeschwindigkeitObergrenze (Boost)
        const speed = Math.hypot(e.state.vx, e.state.vz);
        const maxS = stats.topSpeed * 1.5;
        if (speed > maxS) { const f = maxS / speed; e.state.vx *= f; e.state.vz *= f; }
        // Runden-Logik: wrap bei s (sBefore = Wert VOR diesem Tick)
        const st = e.state;
        if (sBefore > L * 0.75 && st.s < L * 0.25) {
          // Startlinie überquert (vorwärts)
          st.lap++;
          const lapTime = this.time * 1000 - (st.lapTimes.reduce((a, b) => a + b, 0));
          st.lapTimes.push(lapTime);
          if (!st.bestLap || lapTime < st.bestLap) st.bestLap = lapTime;
          if (e.isPlayer && this.onLap) this.onLap(e, st.lap, lapTime);
          if (st.lap >= this.laps && this.laps > 0) {
            e.finished = true;
            e.finishTime = this.time * 1000;
            this.finishedCount++;
            this.finishOrder.push(e);
            e.state.finished = true;
            if (e.isPlayer && this.onFinish) this.onFinish(this);
            if (this.finishedCount >= this.entries.filter(x => !x.isRemoteOrDead).length || this.allDone()) this.state = 'finished';
          }
        } else if (sBefore < L * 0.25 && st.s > L * 0.75) {
          // rückwärts über die Linie → lap zurück (selten, aber korrekt)
          st.lap = Math.max(0, st.lap - 1);
        }
        st.lastS = st.s;
        this.syncMesh(e);
      }
      this.collideCars();
      this.updatePlaces();

      // Items (party)
      if (this.track.def.items) this.updateItems(dt);
      // Drift-Score (flick mode)
      if (this.track.def.scoreMode) this.updateDrift(dt);
    }

    allDone() {
      return this.entries.every(e => e.finished || (e.isBot && false));
    }

    updateItems(dt) {
      // Item-Boxen einsammeln → zufälliger Effekt (Boost/Shield/Spin)
      const spots = this.track.itemSpots;
      for (const e of this.entries) {
        if (e.finished) continue;
        const st = e.state;
        for (const spot of spots) {
          if (spot.cooldown > 0) continue;
          const a = this.track.at(spot.s);
          const x = a.p.x + a.n.x * spot.off, z = a.p.z + a.n.z * spot.off;
          const dx = st.x - x, dz = st.z - z;
          if (dx * dx + dz * dz < 9) {
            // eingesammelt → Effkt
            const roll = Math.random();
            if (roll < 0.5) { st.boost = 1.6; if (e.isPlayer) G.Audio && G.Audio.sfx('boost'); }
            else if (roll < 0.8) { e.shieldT = 6; }
            else {
              // Spin-Falle: zufälliger Gegner next in line spinnt
              const victims = this.entries.filter(o => o !== e && !o.finished);
              if (victims.length) {
                const v = victims[(Math.random() * victims.length) | 0];
                v.spinT = 1.2; v.state.spinout = 1.2;
              }
            }
            spot.cooldown = 3;
            break;
          }
        }
      }
      // Cooldowns abklingen lassen (eigener Loop, nicht pro Entry)
      for (const spot of spots) if (spot.cooldown > 0) spot.cooldown -= dt;
    }

    updateDrift(dt) {
      const st = this.player && this.player.state;
      if (!st) return;
      const speed = Math.hypot(st.vx, st.vz);
      const drifting = st.slip > 0.25 && speed > 8;
      if (drifting) {
        this.driftTimer += dt;
        this.driftCombo = Math.min(10, this.driftCombo + dt * (0.5 + st.slip));
        const pts = speed * st.slip * dt * 10;
        this.driftBank += pts;
        this.player.driftScore = Math.round(this.driftBank);
      } else if (this.driftTimer > 0) {
        // Combo einfahren
        this.driftTimer = 0;
        this.driftCombo = Math.max(0, this.driftCombo - dt * 4);
        if (this.driftCombo <= 0.05) { this.driftCombo = 0; }
      }
    }

    /* ---------- Ergebnis + Belohnung ---------- */
    results() {
      const order = this.entries.slice().sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return (b.state.lap + b.state.progress) - (a.state.lap + a.state.progress);
      });
      const playerPlace = order.indexOf(this.player) + 1;
      // Credits: Platz-Preis + Bestzeit-Bonus + Distanz
      const placePrize = [0, 1200, 800, 500, 350, 250, 200, 150, 100, 100, 80];
      const base = placePrize[playerPlace] || 60;
      const best = this.player ? this.player.state.bestLap : null;
      const par = this.track.length / 22 * 1000; //Parzeit in ms (grob)
      const timeBonus = best ? Math.round(clamp((par - best) / par, -0.5, 1) * 400) : 0;
      const win = playerPlace === 1;
      return { order, playerPlace, base, timeBonus, win, best };
    }
  }

  G.Race = Race;
  G.SKILLS = SKILLS;
  G.skillById = skillById;
})();
