/* ============================================================
   RENNSPIEL — ui.js
   Alle Screens: Hauptmenü (mit Live-Fahrt-Hintergrund),
   Einstellungen, Garage (Car-Builder), Streckenwahl,
   MP-Lobby + Wartebildschirm, HUD, Ergebnis, Toasts
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { $, $$, clamp, fmtTime, fmtNum, el } = window.U;

  const UI = {
    toastTimer: null,

    init() {
      this.buildSettings();
      this.buildGarage();
      this.buildTracks();
      this.buildMP();
      this.bindMenu();
      this.refreshProfileChips();
    },

    toast(msg, ms) {
      let t = $('#toast');
      if (!t) { t = el('div'); t.id = 'toast'; document.body.appendChild(t); }
      t.textContent = msg;
      t.className = 'show';
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { t.className = ''; }, ms || 2600);
    },

    /* ---------- Hauptmenü ---------- */
    bindMenu() {
      const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
      on('#btn-sp', () => { G.Audio.init(); G.Audio.resume(); this.showSP(); });
      on('#btn-mp', () => { G.Audio.init(); G.Audio.resume(); this.showMP(); });
      on('#btn-garage', () => { G.Audio.init(); G.Audio.resume(); this.showGarage(); });
      on('#btn-tracks', () => this.showTracks());
      on('#btn-settings', () => this.showSettings());
      on('#mp-host', () => G.Multi.startHost());
      on('#mp-join', () => G.Multi.startJoin());
      on('#mp-back', () => { G.Multi.leave(); this.showMain(); });
      on('#garage-done', () => { this.showMain(); });
      on('#tracks-done', () => this.showMain());
      on('#settings-done', () => { this.saveSettings(); this.showMain(); });
      on('#res-menu', () => this.showMain());
      on('#res-again', () => G.Multi.restartRace());
      on('#res-garage', () => this.showGarage());
      $$('.screen .back-x').forEach(b => b.onclick = () => this.showMain());
    },

    showMain() {
      window.U.showScreen('scr-main');
      this.refreshProfileChips();
      if (G.Demo) G.Demo.ensure();
    },

    refreshProfileChips() {
      const p = G.profile;
      const c = $('#chip-credits'), r = $('#chip-races'), w = $('#chip-wins');
      if (c) c.textContent = fmtNum(p.credits);
      if (r) r.textContent = fmtNum(p.races);
      if (w) w.textContent = fmtNum(p.wins);
      const nameEl = $('#profile-name');
      if (nameEl) nameEl.textContent = p.name;
    },

    /* ---------- Einstellungen ---------- */
    buildSettings() {
      const s = G.settings;
      const bind = (id, key, fmt) => {
        const e = $(id);
        if (!e) return;
        const apply = () => {
          if (e.type === 'checkbox') { s[key] = e.checked; }
          else if (e.type === 'range') { s[key] = +e.value; const lab = $(id + '-val'); if (lab) lab.textContent = fmt ? fmt(s[key]) : s[key]; }
          else if (e.tagName === 'SELECT') { s[key] = e.value; }
        };
        if (e.type === 'checkbox') e.checked = !!s[key];
        else if (e.type === 'range') { e.value = s[key]; }
        else if (e.tagName === 'SELECT') e.value = s[key];
        e.addEventListener('input', apply);
        e.addEventListener('change', apply);
      };
      bind('#set-quality', 'quality');
      bind('#set-reflect', 'reflect');
      bind('#set-shadows', 'shadows');
      bind('#set-bloom', 'bloom');
      bind('#set-blur', 'motionBlur');
      bind('#set-grading', 'grading');
      bind('#set-fog-density', 'fogDensity', v => v + '%');
      bind('#set-fov', 'fov', v => v + '°');
      bind('#set-volume', 'volume', v => v + '%');
      bind('#set-engine', 'engine');
      bind('#set-shake', 'shake');
      bind('#set-sensitivity', 'sensitivity', v => v + '%');
      bind('#set-minimap', 'showMinimap');
    },

    saveSettings() {
      window.U.saveSettings(G.settings);
      if (G.World && G.World.renderer) {
        G.World.renderer.shadowMap.enabled = G.settings.shadows;
        G.World.resize();
        if (G.FX) G.FX.setGrading(G.settings.grading);
      }
      if (G.Audio) G.Audio.setVolume(G.settings.volume);
      this.toast('Einstellungen gespeichert');
    },

    showSettings() { window.U.showScreen('scr-settings'); },

    /* ---------- Garage / Car-Builder ---------- */
    buildGarage() {
      const list = $('#car-list');
      if (!list) return;
      list.innerHTML = '';
      G.CARS.forEach(def => {
        const owned = G.profile.ownedCars.includes(def.id);
        const card = el('button', 'car-card' + (G.profile.selectedCar === def.id ? ' sel' : ''));
        card.innerHTML = `<div class="car-name">${def.name}</div>
          <div class="car-tier tier${def.tier}">${G.TIERS[def.tier]}</div>
          <div class="car-stats">${this.statBars(def)}</div>
          <div class="car-price">${owned ? '✓ besessen' : fmtNum(def.price) + ' CR'}</div>`;
        card.onclick = () => this.selectCar(def);
        list.appendChild(card);
      });
      this.updateGaragePreview();
    },

    statBars(def) {
      const rows = [['Tempo', def.stats.top], ['Grip', def.stats.grip], ['Brems', def.stats.brake], ['Agilität', def.stats.handling]];
      return rows.map(([n, v]) => `<div class="statrow"><span>${n}</span><div class="statbar"><i style="width:${Math.round(v * 100)}%"></i></div></div>`).join('');
    },

    selectCar(def) {
      const owned = G.profile.ownedCars.includes(def.id);
      if (!owned) {
        if (G.profile.credits >= def.price) {
          G.profile.credits -= def.price;
          G.profile.ownedCars.push(def.id);
          window.U.saveProfile(G.profile);
          this.toast(def.name + ' freigeschaltet!');
          this.buildGarage();
          this.refreshProfileChips();
        } else {
          this.toast('Zu wenig Credits — renne, um zu verdienen! (Fehlen: ' + fmtNum(def.price - G.profile.credits) + ' CR)');
        }
        return;
      }
      G.profile.selectedCar = def.id;
      window.U.saveProfile(G.profile);
      $$('#car-list .car-card').forEach(c => c.classList.remove('sel'));
      this.buildGarage();
      this.updateGaragePreview();
    },

    showGarage() {
      window.U.showScreen('scr-garage');
      this.buildGarage();
      this.updateGaragePreview();
      if (G.Garage3D) G.Garage3D.ensure();
    },

    updateGaragePreview() {
      const nameEl = $('#garage-carname');
      const descEl = $('#garage-cardesc');
      const credEl = $('#garage-credits');
      const def = G.carById(G.profile.selectedCar);
      if (nameEl) nameEl.textContent = def.name;
      if (descEl) descEl.textContent = def.desc;
      if (credEl) credEl.textContent = fmtNum(G.profile.credits) + ' CR';
    },

    /* ---------- Streckenwahl ---------- */
    buildTracks() {
      const list = $('#track-list');
      if (!list) return;
      list.innerHTML = '';
      G.TRACKS.forEach(def => {
        const card = el('button', 'track-card');
        const modeName = { circuit: 'Kurs', mountain: 'Berg', drift: 'Drift', party: 'Party' }[def.mode] || def.mode;
        card.innerHTML = `<div class="track-name">${def.name}</div>
          <div class="track-mode">${modeName}</div>
          <div class="track-desc">${def.desc}</div>`;
        card.onclick = () => { G.Multi.pendingTrack = def.id; this.showSP(); };
        list.appendChild(card);
      });
    },

    showTracks() { window.U.showScreen('scr-tracks'); },
    showSP() { window.U.showScreen('scr-sp'); this.refreshSPDefaults(); },

    refreshSPDefaults() {
      const lapsEl = $('#sp-laps');
      const botsEl = $('#sp-bots');
      const skillEl = $('#sp-skill');
      const trackEl = $('#sp-track');
      if (trackEl && !trackEl.options.length) {
        G.TRACKS.forEach(def => {
          const o = el('option'); o.value = def.id; o.textContent = def.name + ' (' + (def.laps || '∞') + ' Runden)';
          trackEl.appendChild(o);
        });
        trackEl.value = G.Multi.pendingTrack || G.TRACKS[0].id;
      }
      if (lapsEl && !lapsEl.options.length) {
        [1, 2, 3, 5, 10].forEach(n => { const o = el('option'); o.value = n; o.textContent = n + ' Runden'; lapsEl.appendChild(o); });
        lapsEl.value = 3;
      }
      if (botsEl && !botsEl.options.length) {
        [0, 1, 3, 5, 7, 9, 11].forEach(n => { const o = el('option'); o.value = n; o.textContent = n === 0 ? 'Keine Bots (Zeitfahren)' : n + ' Bots'; botsEl.appendChild(o); });
        botsEl.value = 5;
      }
      if (skillEl && !skillEl.options.length) {
        G.SKILLS.forEach(s => { const o = el('option'); o.value = s.id; o.textContent = s.name; skillEl.appendChild(o); });
        skillEl.value = 'mittel';
      }
      const startBtn = $('#sp-start');
      if (startBtn && !startBtn.dataset.bound) {
        startBtn.dataset.bound = '1';
        startBtn.onclick = () => G.Multi.startSingle();
      }
    },

    /* ---------- MP ---------- */
    buildMP() {
      const codeEl = $('#mp-code-input');
      if (codeEl) codeEl.addEventListener('input', () => { codeEl.value = codeEl.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
    },

    showMP() { window.U.showScreen('scr-mp'); },

    updateLobby(info) {
      // Wartebildschirm: Code, Spielerliste, Optionen
      const codeEl = $('#mp-code-shown');
      if (codeEl) codeEl.textContent = info.code || '----';
      const listEl = $('#mp-players');
      if (listEl) {
        listEl.innerHTML = '';
        (info.players || []).forEach(p => {
          const row = el('div', 'lobby-row');
          row.innerHTML = `<span class="lobby-dot" style="background:${p.color}"></span><span>${p.name}${p.isHost ? ' (Host)' : ''}</span><span class="lobby-car">${p.carName || ''}</span>`;
          listEl.appendChild(row);
        });
      }
      const statusEl = $('#mp-status');
      if (statusEl) statusEl.textContent = info.status || '';
      const waitEl = $('#scr-wait');
      if (waitEl) waitEl.hidden = false;
    },

    /* ---------- HUD ---------- */
    buildHUD() {
      // wird in index.html statisch mitgeliefert; nur Referenzen cachen
      this.hud = {
        speed: $('#hud-speed-val'), lap: $('#hud-lap'), pos: $('#hud-pos'),
        time: $('#hud-time'), best: $('#hud-best'), minimap: $('#minimap'),
      };
    },

    updateHUD(race, playerEntry) {
      const h = this.hud;
      if (!h || !h.speed) return;
      const st = playerEntry.state;
      const speed = Math.hypot(st.vx, st.vz);
      const kmh = G.settings.units === 'mph' ? speed * 2.237 : speed * 3.6;
      h.speed.textContent = Math.round(kmh);
      h.lap.textContent = race.laps > 0 ? (Math.min(st.lap + 1, race.laps) + '/' + race.laps) : (st.lap + 1);
      h.pos.textContent = st.position + '/' + race.entries.length;
      h.time.textContent = fmtTime(race.time * 1000);
      h.best.textContent = st.bestLap ? fmtTime(st.bestLap) : '--:--.---';
      // Minimap
      if (h.minimap && G.settings.showMinimap) this.drawMinimap(h.minimap, race, playerEntry);
    },

    drawMinimap(canvas, race, player) {
      const g = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      g.clearRect(0, 0, W, H);
      const track = race.track;
      // Bounds
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      track.samples.forEach(s => { minX = Math.min(minX, s.p.x); maxX = Math.max(maxX, s.p.x); minZ = Math.min(minZ, s.p.z); maxZ = Math.max(maxZ, s.p.z); });
      const pad = 14;
      const sx = (W - pad * 2) / Math.max(1, maxX - minX), sz = (H - pad * 2) / Math.max(1, maxZ - minZ);
      const s = Math.min(sx, sz);
      const ox = pad - minX * s + (W - pad * 2 - (maxX - minX) * s) / 2;
      const oz = pad - minZ * s + (H - pad * 2 - (maxZ - minZ) * s) / 2;
      const px = (x, z) => [x * s + ox, z * s + oz];
      // Strecke
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.lineWidth = 5;
      g.beginPath();
      for (let i = 0; i <= track.N; i += 4) {
        const p = track.samples[i % (track.N + 1)].p;
        const [x, y] = px(p.x, p.z);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
      // Autos
      race.entries.forEach(e => {
        const [x, y] = px(e.state.x, e.state.z);
        g.fillStyle = e.isPlayer ? '#ffcc33' : (e.color || '#8899aa');
        g.beginPath();
        g.arc(x, y, e.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
        g.fill();
        if (e.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
      });
    },

    /* ---------- Ergebnis ---------- */
    showResults(race) {
      const res = race.results();
      window.U.showScreen('scr-results');
      const title = $('#res-title');
      if (title) title.textContent = res.win ? 'SIEG!' : 'Ziel — Platz ' + res.playerPlace;
      const table = $('#res-table');
      if (table) {
        table.innerHTML = '';
        res.order.slice(0, 10).forEach((e, i) => {
          const row = el('div', 'res-row' + (e.isPlayer ? ' me' : ''));
          row.innerHTML = `<span class="res-place">${i + 1}</span><span class="res-name">${e.name}</span><span class="res-time">${e.finished ? fmtTime(e.finishTime) : '—'}</span><span class="res-best">${e.bestLap ? fmtTime(e.bestLap) : ''}</span>`;
          table.appendChild(row);
        });
      }
      const rewards = $('#res-rewards');
      if (rewards) {
        rewards.innerHTML = `<div class="reward">+${fmtNum(res.base)} CR Platz-Preis</div>` +
          (res.timeBonus ? `<div class="reward ${res.timeBonus < 0 ? 'neg' : ''}">${res.timeBonus >= 0 ? '+' : ''}${fmtNum(res.timeBonus)} CR Zeit-Bonus</div>` : '') +
          (res.win ? '<div class="reward win">+1 Sieg</div>' : '');
      }
      // Profil updaten
      G.profile.credits += Math.max(0, res.base + Math.max(0, res.timeBonus));
      G.profile.races++;
      if (res.win) G.profile.wins++;
      const tid = race.track.id;
      if (race.player.bestLap && (!G.profile.bestLaps[tid] || race.player.bestLap < G.profile.bestLaps[tid])) {
        G.profile.bestLaps[tid] = race.player.bestLap;
      }
      window.U.saveProfile(G.profile);
      this.refreshProfileChips();
      G.Audio.cheer();
    },
  };

  G.UI = UI;
  window.UI = UI;
})();
