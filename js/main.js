/* RENNSPIEL — main.js — boot, screens, wiring, menu demo camera, main loop — made by epsimc */
'use strict';

const Main = {
  selectedTrack: 'sonnenring',
  menuCam: { t: 0, mode: 'orbit', chaseCar: null, swapT: 0 },
  lastT: 0, errCount: 0, audioStarted: false,
  _resultsApplied: false,

  boot() {
    loadSave();
    if (!G.profile.name) { G.profile.name = 'Fahrer_' + randInt(1000, 9999); save(); }
    $('#inp-name').value = G.profile.name;
    this.updateChips();
    this.wireUI();
    Race.bindInput();
    // audio needs a user gesture
    const gesture = () => { if (!this.audioStarted) { this.audioStarted = true; AudioSys.init(); AudioSys.resume(); } };
    document.addEventListener('pointerdown', gesture);
    document.addEventListener('keydown', gesture);
    try {
      World.init($('#gl'));
      PostFX.init(World.renderer);
    } catch (e) {
      this.fatal('WebGL ist in diesem Browser nicht verfügbar: ' + e.message);
      return;
    }
    World.resize();
    /* Handy: Qualität automatisch drosseln, damit Instancing/Texturen das Gerät nicht ausbremsen */
    const MOBILE = (navigator.maxTouchPoints || 0) > 1 && window.matchMedia && matchMedia('(pointer:coarse)').matches;
    if (MOBILE) {
      if (G.settings.quality === 'hoch') G.settings.quality = 'mittel';
      G.settings.reflect = false; G.settings.blur = 0; G.settings.shadows = false;
      if (G.settings.fogDensity > 80) G.settings.fogDensity = 80;
    }
    this.bootStep('Strecke werden procedural instanziert…', 35);
    setTimeout(() => {
      try {
        this.startDemo();
      } catch (e) {
        console.error('track build failed', e);
        G.settings.quality = 'niedrig'; G.settings.reflect = false; World.resize();
        try { this.startDemo(); }
        catch (e2) {
          console.error('track build retry failed', e2);
          this.fatal('Streckenaufbau fehlgeschlagen: ' + e2.message + ' — bitte Seite neu laden.');
          return;
        }
      }
      this.bootStep('PBR + planare Spiegelungen kalibriert…', 75);
      setTimeout(() => {
        this.bootStep('Fertig. Viel Spaß beim Rennen!', 100);
        // Boot darf keinen bereits offenen Screen überschreiben (langsame Geräte)
        setTimeout(() => {
          const open = [...document.querySelectorAll('.screen')].filter(s => !s.hidden && s.id !== 'scr-boot');
          if (!open.length) this.show('scr-main');
          G.preloadCarModels();
        }, 350);
      }, 300);
    }, 120);
    this.lastT = performance.now();
    requestAnimationFrame(t => this.frame(t));
    window.__tick = (n, dt) => { for (let i = 0; i < (n || 1); i++) this.frameBody(dt || 1 / 60); };
  },
  bootStep(msg, pct) {
    $('#boot-msg').textContent = msg;
    $('#boot-fill').style.width = pct + '%';
  },
  fatal(msg) {
    $('#boot-msg').innerHTML = '<span style="color:#ff5577">' + msg + '</span>';
  },

  /* ---------- main loop ---------- */
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    this.frameBody(Math.min(0.05, (now - this.lastT) / 1000));
    this.lastT = now;
  },
  frameBody(dt) {
    try {
      Race.update(dt);
      this.updateMenuCamera(dt);
      World.renderFrame(dt);
      this.errCount = 0;
    } catch (e) {
      this.errCount++;
      console.error('frame error', e);
      if (this.errCount > 300) { toast('Schwerwiegender Fehler — bitte Seite neu laden.'); throw e; }
    }
  },

  /* ---------- menu demo (Hintergrund-Simulation) ---------- */
  startDemo() {
    Race.start({ mode: 'demo', trackId: this.selectedTrack, laps: 999, skillKey: 'fahrer', bots: 7 });
  },
  updateMenuCamera(dt) {
    const td = Race.track;
    if (!td || Race.state === 'idle') return;
    if (Race.mode !== 'demo' && Race.mode !== 'menu') return;
    const cam = World.camera;
    const c = this.menuCam;
    c.t += dt;
    const bb = td.bbox;
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    const R = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.62 + 55;
    if (c.mode === 'orbit') {
      const a = c.t * 0.09;
      cam.position.set(cx + Math.cos(a) * R, 46 + Math.sin(c.t * 0.23) * 10, cz + Math.sin(a) * R);
      cam.lookAt(cx, 2, cz);
      if (Math.abs(cam.fov - G.settings.fov) > 0.1) { cam.fov = G.settings.fov; cam.updateProjectionMatrix(); }
      c.swapT += dt;
      if (c.swapT > 9 && Race.cars.length) {
        c.swapT = 0;
        c.mode = 'chase';
        c.chaseCar = Race.cars[randInt(0, Race.cars.length - 1)];
        c.chaseT = 0;
      }
    } else {
      const car = c.chaseCar;
      if (!car || !Race.cars.includes(car)) { c.mode = 'orbit'; return; }
      const spd = Math.hypot(car.vx, car.vz);
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      const desired = new THREE.Vector3(car.x - fx * (9 + spd * 0.08), 4.5 + spd * 0.03, car.z - fz * (9 + spd * 0.08));
      cam.position.lerp(desired, 1 - Math.exp(-3.5 * dt));
      const look = new THREE.Vector3(car.x + fx * 12, 1.5, car.z + fz * 12);
      Race.lookTarget.lerp(look, 1 - Math.exp(-5 * dt));
      cam.lookAt(Race.lookTarget);
      c.chaseT = (c.chaseT || 0) + dt;
      if (c.chaseT > 6.5) { c.mode = 'orbit'; c.swapT = 0; c.t = 0; }
    }
  },

  /* ---------- screens ---------- */
  hideScreens() { $$('.screen').forEach(s => { s.hidden = true; }); },
  show(id) {
    $$('.screen').forEach(s => { s.hidden = true; });
    const el = $('#' + id);
    if (el) el.hidden = false;
    if (id === 'scr-main') this.updateChips();
    if (id === 'scr-garage') Garage.open();
  },
  toMainMenu() {
    this.show('scr-main');
    this.startDemo();
    this.updateChips();
  },
  updateChips() {
    $('#chip-credits').textContent = fmtCredits(G.profile.credits);
    $('#chip-wins').textContent = G.profile.wins;
    $('#chip-races').textContent = G.profile.races;
    const gc = $('#garage-credits');
    if (gc) gc.textContent = fmtCredits(G.profile.credits);
  },

  /* ---------- track lists ---------- */
  trackLen(id) {
    const def = G.TRACKS.find(t => t.id === id);
    if (!def) return 0;
    if (def._len == null) {
      const pts = def.pts.map(p => new THREE.Vector3(p[0], 0, p[1]));
      def._len = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5).getLength();
    }
    return def._len;
  },
  renderTrackLists() {
    const mk = (id) => {
      const def = G.TRACKS.find(t => t.id === id);
      const best = G.profile.best['best_' + id];
      return '<div class="track-card' + (this.selectedTrack === id ? ' sel' : '') + '" data-track="' + id + '">' +
        '<div class="tname">' + def.name + '</div>' +
        '<div class="tdesc">' + def.desc + '</div>' +
        '<div class="tmeta">Länge: <b>' + (this.trackLen(id) / 1000).toFixed(2) + ' km</b><br>Breite: <b>' + def.width + ' m</b><br>Beste Runde: <b>' + (best ? fmtTime(best) : '—') + '</b></div>' +
        '</div>';
    };
    const html = G.TRACKS.map(t => mk(t.id)).join('');
    $('#track-list').innerHTML = html;
    $('#sp-track-list').innerHTML = html;
    $$('.track-card').forEach(card => {
      card.addEventListener('click', () => this.selectTrack(card.dataset.track));
    });
    // MP track selects
    for (const selId of ['#mp-track', '#wait-track']) {
      const sel = $(selId);
      if (!sel) continue;
      const cur = sel.value;
      sel.innerHTML = G.TRACKS.map(t => '<option value="' + t.id + '">' + t.name + '</option>').join('');
      if (cur) sel.value = cur;
    }
  },
  selectTrack(id) {
    this.selectedTrack = id;
    this.renderTrackLists();
    save();
    // live-preview im Menü-Hintergrund
    if (Race.state === 'demo' || Race.state === 'idle') this.startDemo();
  },

  /* ---------- UI wiring ---------- */
  wireUI() {
    /* Tab-Wechsel/Handy-Lock: Tasten freigeben, Motor stumm schalten */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { Race.keys = {}; if (Race.state === 'running') AudioSys.engineOff(); }
      else if (Race.state === 'running') AudioSys.engineOn();
    });
    this.renderTrackLists();
    $('#btn-sp').onclick = () => { this.renderTrackLists(); this.show('scr-sp'); };
    $('#btn-mp').onclick = () => this.show('scr-mp');
    $('#btn-garage').onclick = () => this.show('scr-garage');
    $('#btn-tracks').onclick = () => { this.renderTrackLists(); this.show('scr-tracks'); };
    $('#btn-settings').onclick = () => { this.syncSettingsUI(); this.show('scr-settings'); };
    $$('.back').forEach(b => { b.onclick = () => this.show('scr-' + b.dataset.back); });
    $('#inp-name').addEventListener('change', e => {
      G.profile.name = e.target.value.trim().slice(0, 18) || ('Fahrer_' + randInt(1000, 9999));
      e.target.value = G.profile.name;
      save();
    });
    // SP options
    const lapsSp = $('#sp-laps'), botsSp = $('#sp-bots');
    lapsSp.value = G.settings.laps; botsSp.value = G.settings.botCount;
    $('#sp-skill').value = G.settings.botSkill;
    const updSp = () => {
      $('#sp-laps-val').textContent = lapsSp.value + ' Runden';
      $('#sp-bots-val').textContent = botsSp.value + ' Bots';
      G.settings.laps = +lapsSp.value; G.settings.botCount = +botsSp.value; G.settings.botSkill = $('#sp-skill').value;
      save();
    };
    lapsSp.addEventListener('input', updSp); botsSp.addEventListener('input', updSp); $('#sp-skill').addEventListener('change', updSp);
    updSp();
    $('#sp-start').onclick = () => {
      this.hideScreens();
      G.loadCarModel(G.profile.car).catch(() => null).then(() => Race.start({ mode: 'sp', trackId: this.selectedTrack, laps: G.settings.laps, skillKey: G.settings.botSkill, bots: G.settings.botCount }));
      $('#hud').hidden = false;
      $('#touch-controls').hidden = !('ontouchstart' in window);
    };
    // MP host options (wait screen)
    const lapsW = $('#wait-laps'), botsW = $('#wait-bots');
    lapsW.value = G.settings.laps; botsW.value = G.settings.botCount;
    $('#wait-skill').value = G.settings.botSkill;
    const updW = () => {
      $('#wait-laps-val').textContent = lapsW.value + ' Runden';
      $('#wait-bots-val').textContent = botsW.value + ' Bots';
    };
    lapsW.addEventListener('input', updW); botsW.addEventListener('input', updW);
    updW();
    $('#mp-host').onclick = () => { Net.host(); };
    $('#mp-join').onclick = () => {
      const code = $('#mp-code').value.trim().toUpperCase();
      if (Net.join(code)) { /* wait screen shown by peer open */ }
    };
    $('#mp-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    $('#wait-cancel').onclick = () => {
      Net.cleanup();
      this.show('scr-mp');
    };
    $('#wait-copy').onclick = () => {
      const code = $('#wait-code').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => toast('Code kopiert!')).catch(() => toast('Code: ' + code));
      else toast('Code: ' + code);
    };
    // results
    $('#res-again').onclick = () => {
      const o = Race.opts;
      if (!o) { this.toMainMenu(); return; }
      this.hideScreens();
      if (o.mode === 'mp-host') { this.hostStartRace(); }
      else Race.start(Object.assign({}, o, { mode: o.mode === 'mp-guest' ? 'mp-guest' : 'sp' }));
    };
    $('#res-garage').onclick = () => { this.show('scr-garage'); };
    $('#res-menu').onclick = () => this.toMainMenu();
    // settings
    this.wireSettings();
    // garage done
    $('#garage-done').onclick = () => { Garage.close(); this.show('scr-main'); this.updateChips(); };
  },

  waitStatus(msg) { const el = $('#wait-status'); if (el) el.innerHTML = '<span class="pulse"></span> ' + msg; },
  showWaitHost(code) {
    this.show('scr-wait');
    $('#wait-title').textContent = 'DU BIST HOST — WARTE auf Gegner…';
    $('#wait-code').textContent = code;
    $('#wait-code-box').hidden = false;
    $('#wait-opts').hidden = false;
    this.waitStatus('Raum erstellt. Code deinem Gegner geben — oder wartet hier…');
  },
  showWaitGuest(code) {
    this.show('scr-wait');
    $('#wait-title').textContent = 'VERBINDE mit Raum ' + code + '…';
    $('#wait-code').textContent = code;
    $('#wait-code-box').hidden = false;
    $('#wait-opts').hidden = true;
    this.waitStatus('Verbinde…');
  },
  onGuestJoined(guestName) {
    this.waitStatus('⚡ Gegner verbunden: <b>' + guestName + '</b> — Start in 3…');
    AudioSys.beep(660, 0.15, 'square', 0.2);
    setTimeout(() => AudioSys.beep(880, 0.3, 'square', 0.25), 700);
    setTimeout(() => this.hostStartRace(), 2200);
  },
  hostStartRace() {
    this.hideScreens();
    const trackId = $('#wait-track').value || this.selectedTrack;
    const laps = +$('#wait-laps').value || 3;
    const bots = +$('#wait-bots').value || 0;
    const skillKey = $('#wait-skill').value || 'fahrer';
    const roster = [
      { name: G.profile.name || 'HOST', typeId: G.profile.car, cfg: carCfgOf(G.profile.car), slot: 0 },
      { name: Net.guestName || 'GAST', typeId: Net.guestTypeId, cfg: Net.guestCfg || defaultCarCfg(), slot: 1 }
    ];
    this.selectedTrack = trackId;
    G.loadCarModel(G.profile.car).catch(() => null).then(() => {
      Race.start({ mode: 'mp-host', trackId, laps, skillKey, bots, roster, youSlot: 0 });
      Net.send({ t: 'start', trackId, laps, skillKey, youSlot: 1, cars: Race.cars.map(c => ({ name: c.name, typeId: c.typeId, cfg: c.cfg, slot: c.id })) });
    });
    $('#hud').hidden = false;
    $('#touch-controls').hidden = !('ontouchstart' in window);
    toast('Rennen gestartet!');
  },
  startRaceFromNet(d) {
    this.hideScreens();
    this.selectedTrack = d.trackId;
    G.preloadCarModels([...new Set((d.cars || []).map(c => c.typeId))]).then(() => {
      Race.start({ mode: 'mp-guest', trackId: d.trackId, laps: d.laps, skillKey: d.skillKey, bots: 0, roster: d.cars, youSlot: d.youSlot });
    });
    $('#hud').hidden = false;
    $('#touch-controls').hidden = !('ontouchstart' in window);
    toast('Verbunden — Rennstart!');
  },
  mpResultReceived(d) {
    // Gast: Credits + Siege aus Host-Resultat übernehmen (einmalig pro Rennen)
    if (!this._resultsApplied) {
      this._resultsApplied = true;
      G.profile.credits += d.credits || 0;
      const mine = (d.rows || []).find(r => r.slot === Net.mySlot);
      if (mine && mine.pos === 1) G.profile.wins++;
      G.profile.races++;
      if (mine && mine.best != null) {
        const key = 'best_' + Race.track.def.id;
        if (G.profile.best[key] == null || mine.best < G.profile.best[key]) G.profile.best[key] = mine.best;
      }
      save();
    }
    this.showResults(d.rows, d.credits, Net.mySlot);
  },

  showResults(rows, credits, mySlot) {
    mySlot = mySlot == null ? 0 : mySlot;
    this._resultsApplied = false;
    const tbl = $('#res-table');
    tbl.innerHTML = rows.map(r => {
      const me = r.slot === mySlot;
      return '<tr' + (me ? ' class="me"' : '') + '><td class="pos' + (r.pos === 1 ? ' first' : '') + '">P' + r.pos + '</td><td>' + (me ? 'DU' : String(r.name).replace(/[<>&]/g, '')) + '</td><td>' + (r.time != null ? fmtTime(r.time) : '—') + '</td><td class="dim">' + (r.best != null ? fmtTime(r.best) : '—') + '</td></tr>';
    }).join('');
    const pos = rows.find(r => r.slot === mySlot);
    $('#res-title').textContent = pos && pos.pos === 1 ? 'SIEG!' : 'ERGEBNIS — P' + (pos ? pos.pos : '?');
    $('#res-rewards').innerHTML = credits ? '+' + fmtCredits(credits) + ' Credits' : '';
    this.updateChips();
    const again = $('#res-again');
    again.disabled = Race.mode === 'mp-guest';
    again.textContent = Race.mode === 'mp-guest' ? 'WARTE AUF HOST…' : 'NOCHMAL';
    this.show('scr-results');
    AudioSys.beep(pos && pos.pos === 1 ? 1046 : 330, 0.4, 'square', 0.22);
  },

  /* ---------- settings ---------- */
  wireSettings() {
    const s = G.settings;
    const bindChk = (id, key, fn) => { const el = $(id); el.checked = !!s[key]; el.addEventListener('change', () => { s[key] = el.checked; save(); if (fn) fn(); }); };
    const bindRange = (id, valId, key, scale, fn) => {
      const el = $(id);
      el.value = s[key] * (scale || 1);
      const upd = () => { s[key] = +el.value / (scale || 1); if (valId) $(valId).textContent = el.value + (key === 'fov' ? '°' : '%'); save(); if (fn) fn(); };
      el.addEventListener('input', upd); upd();
    };
    bindChk('#set-reflect', 'reflect');
    bindChk('#set-tilt', 'tilt', () => G.enableTilt(!!G.settings.tilt));
    const codeBtn = $('#btn-code');
    const codeIn = $('#set-code');
    const solve = () => {
      const r = G.unlockByCode(codeIn.value);
      if (r === 'all') toast('GEHEIMCODE angenommen — alle Autos freigeschaltet!');
      else if (r) { toast('Freigeschaltet: ' + G.carType(r).name); if (!$('#scr-garage').hidden) Garage.renderList(); }
      else toast('Code ungültig.');
      codeIn.value = '';
    };
    codeBtn.onclick = solve;
    codeIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') solve(); });
    bindChk('#set-fog', 'fog', () => World.setFog());
    bindChk('#set-bloom', 'bloom');
    bindChk('#set-shadows', 'shadows', () => World.applyShadowSetting());
    bindChk('#set-engine', 'engine', () => { if (Race.isActive()) { G.settings.engine ? AudioSys.engineOn() : AudioSys.engineOff(); } });
    bindRange('#set-fog-density', '#set-fog-val', 'fogDensity', 1, () => World.setFog());
    bindRange('#set-blur', '#set-blur-val', 'blur');
    bindRange('#set-fov', '#set-fov-val', 'fov', 1, () => { if (World.camera) { World.camera.fov = G.settings.fov; World.camera.updateProjectionMatrix(); } });
    bindRange('#set-volume', '#set-volume-val', 'volume', 1, () => AudioSys.setVolume());
    $('#set-quality').value = s.quality;
    $('#set-quality').addEventListener('change', e => { s.quality = e.target.value; save(); World.resize(); toast('Grafik-Preset: ' + s.quality); });
    $('#set-grading').value = s.grading;
    $('#set-grading').addEventListener('change', e => { s.grading = e.target.value; save(); });
  },
  syncSettingsUI() {
    $('#set-quality').value = G.settings.quality;
    $('#set-grading').value = G.settings.grading;
    $('#set-reflect').checked = !!G.settings.reflect;
    $('#set-fog').checked = !!G.settings.fog;
    $('#set-fog-density').value = G.settings.fogDensity;
    $('#set-fog-val').textContent = G.settings.fogDensity + '%';
    $('#set-bloom').checked = !!G.settings.bloom;
    $('#set-blur').value = G.settings.blur;
    $('#set-blur-val').textContent = G.settings.blur + '%';
    $('#set-shadows').checked = !!G.settings.shadows;
    $('#set-fov').value = G.settings.fov;
    $('#set-fov-val').textContent = G.settings.fov + '°';
    $('#set-volume').value = G.settings.volume;
    $('#set-volume-val').textContent = G.settings.volume + '%';
    $('#set-engine').checked = !!G.settings.engine;
  }
};

window.addEventListener('DOMContentLoaded', () => Main.boot());