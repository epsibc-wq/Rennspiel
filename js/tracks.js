/* ============================================================
   RENNSPIEL — tracks.js
   Streckendaten (Kontrollpunkte → Centripetal-Spline),
   Fahrbahn-Bau mit Chunking, Checkpoints, Deko-Streuung
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp, lerp, makeRNG } = window.U;

  /* ---------- Strecken-Katalog ----------
     points: [x, z, y] Kontrollpunkte (geschlossen)
     width: Fahrbahnbreite (m), theme: Boden, sky, deco, fog
     mode: 'circuit' | 'mountain' | 'drift'
     items: Mario-K-artige Item-Boxen (nur im Party-Modus relevant)
  */
  const TRACKS = [
    {
      id: 'fjord', name: 'Fjord Ring', mode: 'circuit',
      desc: 'Skandinavische Rundstrecke: Schnee, Kieferngläuse, nasse Asphalt-Passagen.',
      theme: 'snow', sky: ['#0b1626', '#27436b', '#0a0f18'], night: true, aurora: true,
      laps: 3, width: 13, fog: 0.55,
      points: [
        [0, 0, 0], [90, -10, 2], [170, -60, 4], [210, -150, 6], [170, -240, 5],
        [80, -280, 3], [-20, -300, 2], [-120, -260, 4], [-180, -180, 6],
        [-160, -90, 3], [-200, -20, 1], [-140, 40, 0], [-60, 30, 0],
      ],
      deco: { trees: 'pine', rocks: true, lanterns: true, driftZone: true },
    },
    {
      id: 'bergpass', name: 'Bergpass Šuma', mode: 'mountain',
      desc: 'Monotoner Aufstieg, dann fulminante Abfahrt. Leitplanken gegen den Abgrund.',
      theme: 'rock', sky: ['#1a2333', '#5a7396', '#10141c'], night: false,
      laps: 2, width: 11, fog: 0.35,
      points: [
        [0, 0, 0], [60, -40, 8], [140, -60, 22], [200, -120, 40], [180, -220, 58],
        [100, -300, 74], [0, -330, 84], [-100, -300, 70], [-160, -220, 50],
        [-200, -120, 28], [-160, -40, 10], [-80, 10, 2],
      ],
      deco: { trees: 'spruce', rocks: true, cliffs: true, lanterns: false },
    },
    {
      id: 'hamn', name: 'Hafen-Loop', mode: 'circuit',
      desc: 'Nächtlicher Hafenring: Neon, planare Spiegelungen auf nassem Asphalt, Container.',
      theme: 'wet', sky: ['#05070d', '#0d1b33', '#04050a'], night: true,
      laps: 3, width: 14, fog: 0.7,
      points: [
        [0, 0, 0], [110, 0, 0], [180, -50, 0], [200, -140, 0], [140, -210, 0],
        [40, -230, 0], [-60, -210, 0], [-140, -230, 0], [-200, -160, 0],
        [-180, -70, 0], [-100, -20, 0],
      ],
      deco: { trees: 'none', rocks: false, containers: true, neon: true, lanterns: false },
    },
    {
      id: 'flick', name: 'Flick-Bowl', mode: 'drift',
      desc: 'Schwangere Schüsseln für den skandinavischen Flick. Eis-Checkpoints, Punkte-Modus.',
      theme: 'ice', sky: ['#101c2c', '#31507a', '#0c1220'], night: true, aurora: true,
      laps: 0, width: 22, fog: 0.4,
      points: [
        [0, 0, -2], [70, -20, 0], [120, -80, 2], [100, -160, 4], [30, -200, 4],
        [-50, -180, 2], [-110, -120, 0], [-120, -40, -2], [-60, 10, -4],
      ],
      deco: { trees: 'pine', rocks: true, lanterns: true, driftZone: true },
      scoreMode: true,
    },
    {
      id: 'party', name: 'Item-Bowl Party', mode: 'party',
      desc: 'Mario-K-artige Party-Bowl: weite Schikanes, Item-Boxen, Boost-Pads — mit Freunden.',
      theme: 'grass', sky: ['#2a1a3a', '#7a4a8a', '#1a1026'], night: false,
      laps: 3, width: 18, fog: 0.2,
      points: [
        [0, 0, 0], [80, 10, 0], [140, -40, 1], [160, -120, 2], [100, -180, 2],
        [20, -160, 1], [-40, -200, 2], [-120, -180, 3], [-170, -110, 2],
        [-150, -30, 1], [-80, 10, 0],
      ],
      deco: { trees: 'palm', rocks: false, balloons: true, lanterns: false },
      items: true,
    },
  ];

  /* ---------- Spline & Abfrage ---------- */
  function buildSpline(points, tension) {
    // Centripetal Catmull-Rom (drei Punkt-Typen mischen sich nicht → kein Overshoot)
    const pts = points.map(p => new THREE.Vector3(p[0], p[2], p[1])); // (x, y=höhe, z)
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', tension != null ? tension : 0.5);
    return curve;
  }

  class Track {
    constructor(def) {
      this.def = def;
      this.id = def.id;
      this.curve = buildSpline(def.points);
      this.length = this.curve.getLength();
      this.width = def.width;
      // Dichte Sample-Tabelle für schnelle at(s)-Abfragen
      this.N = Math.max(256, Math.round(this.length * 2));
      this.samples = []; // {p:Vector3, t:Vector3(tangent), n:Vector3(normal lateral), s}
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= this.N; i++) {
        const u = i / this.N;
        const p = this.curve.getPointAt(u % 1);
        const t = this.curve.getTangentAt(u % 1).normalize();
        const n = new THREE.Vector3().crossVectors(up, t).normalize(); // lateral rechts? (up × tangent)
        this.samples.push({ p, t, n, s: u * this.length });
      }
      this.samples[this.N] = Object.assign({}, this.samples[0], { s: this.length });
      // Krümmung (für AI + Curb-Placement)
      this.curv = new Float32Array(this.N + 1);
      for (let i = 1; i < this.N; i++) {
        const t0 = this.samples[i - 1].t, t1 = this.samples[i + 1].t;
        const ang = Math.acos(clamp(t0.dot(t1), -1, 1));
        const dl = Math.max(0.01, this.samples[i + 1].s - this.samples[i - 1].s);
        this.curv[i] = ang / dl;
      }
      this.curv[0] = this.curv[this.N] = this.curv[1];
      // Startgrid: versetzte Boxer-Anordnung (2 pro Reihe, Reihen versetzt)
      this.gridSlots = this.makeGrid(12);
      // Item-Boxen (party)
      this.itemSpots = def.items ? this.makeItemSpots(8) : [];
      // Drift-Zonen (flick)
      this.driftZones = def.deco.driftZone ? this.findDriftZones() : [];
    }

    /* Position/Tangente an s (Wrap) */
    at(s) {
      const L = this.length;
      s = ((s % L) + L) % L;
      const f = s / L * this.N;
      const i = Math.floor(f) % this.N;
      const j = (i + 1) % (this.N + 1);
      const a = this.samples[i], b = this.samples[j];
      const t = f - Math.floor(f);
      return {
        p: new THREE.Vector3().lerpVectors(a.p, b.p, t),
        t: new THREE.Vector3().lerpVectors(a.t, b.t, t).normalize(),
        n: new THREE.Vector3().lerpVectors(a.n, b.n, t).normalize(),
      };
    }

    /* nächster s-Wert zu einer Weltposition (grob + verfeinert) */
    project(pos, hintS) {
      let best = 0, bestD = Infinity;
      const step = Math.max(1, Math.floor(this.N / 256));
      for (let i = 0; i <= this.N; i += step) {
        const p = this.samples[i].p;
        const d = (p.x - pos.x) * (p.x - pos.x) + (p.z - pos.z) * (p.z - pos.z) + (p.y - pos.y) * (p.y - pos.y) * 0.25;
        if (d < bestD) { bestD = d; best = i; }
      }
      // verfeinern (Klammern Pflicht: + bindet stärker als >>)
      let lo = Math.max(0, best - step), hi = Math.min(this.N, best + step);
      for (let k = 0; k < 24; k++) {
        const m1 = lo + ((hi - lo) >> 3), m2 = hi - ((hi - lo) >> 3);
        const d1 = this.samples[m1].p.distanceToSquared(pos), d2 = this.samples[m2].p.distanceToSquared(pos);
        if (d1 < d2) hi = m2; else lo = m1;
      }
      const i = clamp(Math.round((lo + hi) / 2), 0, this.N);
      return this.samples[i].s;
    }

    makeGrid(rows) {
      const slots = [];
      const perRow = 2;
      let s = this.length - 18; // hinter der Startlinie
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < perRow; c++) {
          const side = c === 0 ? -1 : 1;
          const off = side * this.width * 0.22 + (r % 2 ? side * this.width * 0.11 : 0);
          const a = this.at(s - r * 9);
          slots.push({ s: ((s - r * 9) % this.length + this.length) % this.length, off, row: r });
        }
      }
      return slots;
    }

    makeItemSpots(count) {
      const spots = [];
      for (let i = 0; i < count; i++) {
        const s = (i + 0.5) / count * this.length;
        const a = this.at(s);
        spots.push({ s, off: (i % 2 ? 1 : -1) * this.width * 0.18 });
      }
      return spots;
    }

    findDriftZones() {
      // Zonen mit hoher gekritterter Krümmung über längere Strecke
      const zones = [];
      const win = 40;
      let acc = 0, start = -1;
      for (let i = 0; i < this.N; i++) {
        acc += this.curv[i];
        if (acc / win > 0.09 && start < 0) start = i;
        if (acc / win <= 0.05 && start >= 0) {
          if (i - start > win * 0.6) zones.push([this.samples[start].s, this.samples[i].s]);
          start = -1; acc = 0;
        }
      }
      return zones;
    }
  }

  /* ---------- Fahrbahn-Geometrie (gerendert in Chunks) ---------- */
  /* Chunks: Route in KAD-Blöcke zerlegen; jeder Block = eigene Mesh-Geometrie +
     eigene Instanced-Deko → Chunk-Loading nahe am Spieler (FPS-Chunking). */
  function buildRoadGeometry(track, chunkIdx, chunkCount, opts) {
    opts = opts || {};
    const per = Math.ceil(track.N / chunkCount);
    const i0 = chunkIdx * per;
    const i1 = Math.min(track.N, i0 + per);
    const hw = track.width / 2;
    const positions = [], normals = [], uvs = [], indices = [];
    let vi = 0;
    for (let i = i0; i <= i1; i++) {
      const smp = track.samples[i % (track.N + 1)];
      const prev = track.samples[(i - 1 + track.N) % (track.N + 1)];
      const next = track.samples[(i + 1) % (track.N + 1)];
      // Tangente aus Nachbarn (an Chunk-Grenzen glatt)
      const t = new THREE.Vector3().subVectors(next.p, prev.p).normalize();
      const n = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), t).normalize();
      const u = i / track.N;
      // leichteseitige Höhe: Bootsrand + 2 cm Anhebung in Kurven (Curb)
      const curb = Math.min(1, track.curv[i % track.N] * 30);
      const lift = curb * 0.06;
      positions.push(
        smp.p.x - n.x * hw, smp.p.y + lift, smp.p.z - n.z * hw,
        smp.p.x + n.x * hw, smp.p.y + lift, smp.p.z + n.z * hw
      );
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, u * track.length / 12, 1, u * track.length / 12);
      if (i < i1) {
        indices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
        vi += 2;
      } else vi += 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* Leitplanken entlang der Fahrbahn (Instanced, folgt Streckenhöhe) */
  function buildBarriers(track, chunkIdx, chunkCount) {
    const per = Math.ceil(track.N / chunkCount);
    const i0 = chunkIdx * per, i1 = Math.min(track.N, i0 + per);
    const group = new THREE.Group();
    const hw = track.width / 2 + 0.6;
    // Leitplanken nur an高风险-Stellen (Krümmung > Schwelle) + außen am Berg
    const segs = [];
    for (let i = i0; i < i1; i += 3) {
      const c = track.curv[i % track.N];
      if (c > 0.035) segs.push(i);
    }
    if (!segs.length) return group;
    const geo = new THREE.BoxGeometry(0.25, 0.5, 3.2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.5, metalness: 0.4 });
    const inst = new THREE.InstancedMesh(geo, mat, segs.length * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    let k = 0;
    for (const i of segs) {
      const smp = track.samples[i % (track.N + 1)];
      const prev = track.samples[(i - 3 + track.N) % (track.N + 1)];
      const t = new THREE.Vector3().subVectors(smp.p, prev.p).normalize();
      const n = new THREE.Vector3().crossVectors(up, t).normalize();
      const yaw = Math.atan2(t.x, t.z);
      q.setFromAxisAngle(up, yaw);
      [-1, 1].forEach(side => {
        m4.compose(new THREE.Vector3(smp.p.x + n.x * hw * side, smp.p.y + 0.45, smp.p.z + n.z * hw * side), q, sc);
        inst.setMatrixAt(k++, m4);
      });
    }
    inst.count = k;
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    group.add(inst);
    return group;
  }

  G.TRACKS = TRACKS;
  G.Track = Track;
  G.buildRoadGeometry = buildRoadGeometry;
  G.buildBarriers = buildBarriers;
})();
