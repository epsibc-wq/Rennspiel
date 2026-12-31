/* ============================================================
   RENNSPIEL — physics.js
   Arcade-Drift-Physik (bicycle model + Slip), shared von
   Spieler/Bots/MP. Deterministisch pro Tick, kein NaN-Pfad.
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp } = window.U;

  /* Ein Auto-Zustand:
     { x, z, y, heading (rad, 0 = +Z?), vx, vz (Welt), yawRate,
       steer, throttle, brake, handbrake, gear, rpm, slip, offTrack,
       s (Strecken-Fortschritt), lap, lastS, progress, finished, ... }
     heading-Konvention: 0 = +X? -> wir nutzen: forward = (sin(h), 0, cos(h))
     also h=0 → +Z. Links = +x-Drehung? yaw positive = gegen den Uhrzeiger (Blick von oben).
  */

  function createCarState() {
    return {
      x: 0, y: 0, z: 0,
      heading: 0,
      vx: 0, vz: 0,        // Welt-Geschwindigkeit
      vy: 0,               // Sprung (vertikal)
      yawRate: 0,
      steer: 0,             // -1..1 aktuell
      throttle: 0, brake: 0, handbrake: 0,
      gear: 1, rpm: 0,
      slip: 0,              // 0..1 Drift-Anteil
      offTrack: 0,          // 0..1 wie stark abseits
      s: 0, lastS: 0, lap: 0, lapStart: 0, bestLap: null, lapTimes: [],
      progress: 0,          // 0..1 Runde
      position: 1,
      finished: false, finishTime: null,
      driftScore: 0, combo: 0,
      wrongWay: 0,
      airTime: 0,
      grounded: true,
      boost: 0,            // Boost-Restzeit
      shield: 0,
      spinout: 0,          // Dreher-Timer
    };
  }

  /* Physik-Step. stats aus G.physicsStats(carDef). track: G.Track|null (offTrack-Logik)
     input: {steer:-1..1, // throttle:0..1, brake:0..1, handbrake:0..1}
     dt in Sekunden (fest, z.B. 1/120 Substeps) */
  function stepCar(car, input, stats, track, dt, opts) {
    opts = opts || {};
    // --- Lenkung mit Trappe (speed-sensitive) ---
    const speed = Math.hypot(car.vx, car.vz);
    const speed01 = clamp(speed / 40, 0, 1.4);
    const maxSteerAtSpeed = 1 / (1 + speed01 * 1.6);
    const targetSteer = clamp(input.steer, -1, 1) * maxSteerAtSpeed;
    const lag = stats.steerLag;
    car.steer += (targetSteer - car.steer) * clamp(dt / lag, 0, 1);

    // --- Forward-Vektor aus Heading ---
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    // Lokale Geschwindigkeit
    let vLong = car.vx * fx + car.vz * fz;          // vorwärts+
    let vLat = car.vx * fz - car.vz * fx;           // rechts+ (quer)

    // --- Motor/Bremsen ---
    const top = stats.topSpeed * (1 + car.boost * 0.35);
    const accelCurve = 1 - clamp(vLong / top, 0, 1); // drehmoment-abfall
    let aLong = 0;
    if (car.spinout <= 0) {
      aLong += input.throttle * stats.accel * accelCurve;
      if (input.brake > 0) {
        if (vLong > 0.5) aLong -= input.brake * stats.brake;         // bremsen
        else aLong -= input.brake * stats.accel * 0.4;               // rückwärts
      }
      if (input.handbrake > 0.5) aLong -= Math.sign(vLong) * stats.brake * 0.35;
    }
    // Rollwiderstand + Luft
    aLong -= vLong * 0.02 + Math.sign(vLong) * vLong * vLong * 0.0009;
    // Boost
    if (car.boost > 0) { aLong += stats.accel * 1.2 * clamp(car.boost, 0, 1); car.boost = Math.max(0, car.boost - dt * 0.8); }
    vLong += aLong * dt;
    if (Math.abs(vLong) < 0.05 && input.throttle < 0.05 && input.brake < 0.05) vLong = 0;

    // --- Quer-Dynamik: Grip vs. Drift ---
    // Slip-Winkel ≈ atan2(vLat, |vLong|); Grip begrenzt vLat
    const gripMax = stats.gripG * 9.81 * (1 - car.offTrack * 0.55) * (car.handbrake > 0.5 ? 0.45 : 1);
    // Understeer bei zu hohem Speed + Lenkeinschlag
    const latAccNeeded = Math.abs(vLong * car.yawRate);
    const gripUse = clamp(latAccNeeded / Math.max(0.1, gripMax), 0, 1.4);
    car.slip = clamp((gripUse - 0.85) / 0.55, 0, 1); // ab 0.85 rutscht es an
    // Quer-Geschwindigkeit wird durch Grip abgebremst; bei Handbremse weniger → Drift
    const latFriction = gripMax * (1 - car.slip * 0.75) * (1 + car.offTrack * -0.4);
    if (Math.abs(vLat) > 0.01) vLat -= Math.sign(vLat) * Math.min(Math.abs(vLat), latFriction * dt);

    // --- Gieren: bicycle model ---
    // yawRate_target = vLong * tan(steerAngle) / wheelbase; hier vereinfacht:
    const wheelbase = 2.7;
    const steerAngle = car.steer * 0.62; // max ~35°
    let targetYaw = vLong * Math.tan(steerAngle) / wheelbase;
    // Spinout-Drehung
    if (car.spinout > 0) { targetYaw += Math.sign(car.yawRate || 1) * 3.2 * clamp(car.spinout, 0, 1); car.spinout -= dt; }
    // Drift: quer Movement verstärkt den Einschlag (Gegengierung feels gut)
    targetYaw += vLat * 0.012 * stats.driftEase;
    // Glatten (Trägheit)
    const yawLerp = clamp(dt / (0.08 + stats.steerLag), 0, 1);
    car.yawRate += (targetYaw - car.yawRate) * yawLerp;
    car.heading += car.yawRate * dt;
    car.heading = ((car.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    // --- Welt-Geschwindigkeit zusammensetzen ---
    const nfx = Math.sin(car.heading), nfz = Math.cos(car.heading);
    car.vx = nfx * vLong + nfz * vLat;
    car.vz = nfz * vLong - nfx * vLat;
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    // --- RPM/Gang (nur für Sound/HUD) ---
    const topNow = Math.max(1, top);
    const speed01n = clamp(Math.abs(vLong) / topNow, 0, 1);
    car.gear = clamp(1 + Math.floor(speed01n * 5.99), 1, 6);
    const gearLo = (car.gear - 1) / 6, gearHi = car.gear / 6;
    car.rpm = clamp(0.15 + ((speed01n - gearLo) / (gearHi - gearLo)) * 0.85, 0, 1);

    // --- Strecke: Fortschritt, offTrack, Runden ---
    if (track) {
      const sNow = track.project({ x: car.x, y: car.y, z: car.z }, car.s);
      // Wrapping-Delta
      let ds = sNow - car.lastS;
      const L = track.length;
      if (ds > L / 2) ds -= L;
      if (ds < -L / 2) ds += L;
      car.s = sNow; car.lastS = sNow;
      car.progress = sNow / L;
      // Abseits?
      const a = track.at(sNow);
      const dx = car.x - a.p.x, dz = car.z - a.p.z;
      const lateral = dx * a.n.x + dz * a.n.z;
      const off = clamp((Math.abs(lateral) - track.width / 2) / 6, 0, 1);
      car.offTrack = off;
      if (off > 0.05) {
        // Gras/Schnee: Grip weg, Speed limit
        const slow = 1 - off * 0.7;
        car.vx *= (1 - dt * (1.2 + off * 2)); car.vz *= (1 - dt * (1.2 + off * 2));
      }
      // Falsche Richtung
      const fwdDot = car.vx * a.t.x + car.vz * a.t.z;
      if (fwdDot < -2 && Math.abs(vLong) > 4) car.wrongWay += dt; else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
      // Runde zählen (Überschreitung s=0 vorwärts) — Logik lives in race.js
    }
    // NaN-Rescue (hartnäckig): Zustand finite halten
    if (!isFinite(car.x) || !isFinite(car.z) || !isFinite(car.vx) || !isFinite(car.vz)) {
      car.x = car.x || 0; car.z = car.z || 0; car.vx = car.vx || 0; car.vz = car.vz || 0;
      car.heading = isFinite(car.heading) ? car.heading : 0;
      car.yawRate = isFinite(car.yawRate) ? car.yawRate : 0;
    }
    return car;
  }

  G.createCarState = createCarState;
  G.stepCar = stepCar;
})();
