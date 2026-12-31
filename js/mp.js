/* ============================================================
   RENNSPIEL — mp.js
   Multiplayer-Fluss: Singlestart, Host (Lobby+Auto-Start bei
   2. Spieler), Join, Bots-Option im MP, Client-Snapshot-Annäherung
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { $, clamp, lerp } = window.U;

  const Multi = {
    pendingTrack: null,
    mode: null,          // 'single' | 'host' | 'client'
    mpBots: 3,
    mpSkill: 'mittel',
    mpLaps: 3,
    lobbyTimer: null,
    autoStartArmed: false,

    /* ---------- Singleplayer starten ---------- */
    startSingle() {
      const trackId = ($('#sp-track') && $('#sp-track').value) || G.TRACKS[0].id;
      const laps = +(($('#sp-laps') && $('#sp-laps').value) || 3);
      const bots = +(($('#sp-bots') && $('#sp-bots').value) || 5);
      const skill = ($('#sp-skill') && $('#sp-skill').value) || 'mittel';
      this.beginRace({ trackId, laps, bots, skill, mode: 'single' });
    },

    /* ---------- Host ---------- */
    startHost() {
      const trackId = ($('#mp-track') && $('#mp-track').value) || G.TRACKS[0].id;
      this.mpLaps = +(($('#mp-laps') && $('#mp-laps').value) || 3);
      this.mpBots = +(($('#mp-bots') && $('#mp-bots').value) || 0);
      this.mpSkill = ($('#mp-skill') && $('#mp-skill').value) || 'mittel';
      G.NET.host((res) => {
        if (res.error) { G.UI.toast(res.error); return; }
        this.mode = 'host';
        Game.mpState = { mode: 'host' };
        G.NET.onPlayerJoin = (pid, p) => {
          G.UI.toast(p.name + ' ist beigetreten!');
          G.Audio.beep(true);
          this.updateLobbyUI();
          // Auto-Start: sobald 2. Spieler da → countdown in 3s
          this.armAutoStart();
        };
        G.NET.onPlayerLeave = (pid) => { G.UI.toast('Spieler verlassen'); this.updateLobbyUI(); };
        G.NET.onLobby = () => this.updateLobbyUI();
        this.updateLobbyUI();
        // Host-Gespräche: Track-Build mit Bot-Option
        G.UI.toast('Raum erstellt: ' + res.code + ' — warte auf Spieler…');
      });
      // MP-Screen Options fillen
      this.fillMPOptions();
    },

    armAutoStart() {
      if (this.autoStartArmed) return;
      this.autoStartArmed = true;
      // 3-Sekunden-Countdown im Wartebildschirm, dann Start
      let n = 3;
      const statusEl = $('#mp-status');
      const tick = () => {
        if (this.mode !== 'host') return;
        if (statusEl) statusEl.textContent = 'Start in ' + n + '…';
        G.Audio.beep(n === 1);
        if (n <= 0) {
          this.autoStartArmed = false;
          this.hostStartRace();
          return;
        }
        n--;
        this._autoT = setTimeout(tick, 1000);
      };
      setTimeout(tick, 800);
    },

    hostStartRace() {
      const trackId = ($('#mp-track') && $('#mp-track').value) || G.TRACKS[0].id;
      // broadcast start
      G.NET.broadcastStart({ trackId, laps: this.mpLaps, bots: this.mpBots, skill: this.mpSkill, hostName: G.profile.name });
      this.beginRace({ trackId, laps: this.mpLaps, bots: this.mpBots, skill: this.mpSkill, mode: 'host' });
    },

    /* ---------- Join ---------- */
    startJoin() {
      const code = ($('#mp-code-input') && $('#mp-code-input').value) || '';
      if (code.length < 4) { G.UI.toast('Bitte 4-stelligen Raum-Code eingeben'); return; }
      G.NET.join(code, (res) => {
        if (res.error) { G.UI.toast(res.error); return; }
        this.mode = 'client';
        Game.mpState = { mode: 'client' };
        G.NET.onSnapshot = (snap) => this.applySnapshot(snap);
        G.NET.onLobby = (msg) => { if (msg) this.updateClientLobby(msg); };
        G.UI.toast('Verbunden mit Raum ' + code.toUpperCase());
        const statusEl = $('#mp-status');
        if (statusEl) statusEl.textContent = 'Warte auf Host — Rennen startet automatisch…';
        window.U.showScreen('scr-wait');
      });
    },

    updateLobbyUI() {
      const players = [{ name: G.profile.name + ' (Du)', color: G.profile.helmet, isHost: true, carName: G.carById(G.profile.selectedCar).name }];
      G.NET.players.forEach((p, pid) => {
        players.push({ name: p.name, color: p.color, isHost: false, carName: p.carId ? G.carById(p.carId).name : '' });
      });
      G.UI.updateLobby({ code: G.NET.roomCode, players, status: 'Warte… — Rennen startet automatisch mit 2 Spielern' });
      // auch an Clients spiegeln
      G.NET.broadcastLobby({ code: G.NET.roomCode, players: players.map(p => ({ name: p.name, color: p.color, carName: p.carName })) });
    },

    updateClientLobby(msg) {
      G.UI.updateLobby({ code: G.NET.roomCode, players: msg.players || [], status: 'Lobby' });
    },

    applySnapshot(snap) {
      // Client: fremde Autos interpolieren, eigenes aus Input-Simulation? → host-authoritativ:
      // Wir nehmen die Snapshot-Positionen für alle außer "me" und lassen das eigene Auto
      // lokal simulieren (dünn) + weiche Korrektur zum Snapshot.
      if (!Game.race) return;
      const race = Game.race;
      snap.cars.forEach(c => {
        let e = race.entries.find(x => (x.remoteId === c.id) || (x.isPlayer && c.id === 'me'));
        if (!e) {
          // neues Remote-Fahrzeug anlegen (anonym)
          const def = G.CARS[0];
          e = race.addEntry(def, false, false, 'mittel', 'Gegner', '#8899aa');
          e.remoteId = c.id;
          e.remote = true;
          Game.loadCarMesh(e);
        }
        if (e.isPlayer) {
          // weiche Korrektur des lokalen Spielerautos zum Host-State
          const st = e.state;
          st.x = lerp(st.x, c.x, 0.25);
          st.z = lerp(st.z, c.z, 0.25);
          st.lap = c.lap; st.progress = c.prog; st.position = c.pos;
        } else {
          e.state.x = c.x; e.state.z = c.z; e.state.y = c.y;
          e.state.heading = c.h; e.state.vx = c.vx; e.state.vz = c.vz;
          e.state.lap = c.lap; e.state.progress = c.prog;
          Game.syncMeshNow(e);
        }
      });
      race.time = snap.time;
    },

    /* ---------- Race beginnen (gemeinsam für SP/Host) ---------- */
    beginRace(opts) {
      const trackDef = G.TRACKS.find(t => t.id === opts.trackId) || G.TRACKS[0];
      const track = new G.Track(trackDef);
      // Welt umbauen
      window.G.World.buildSky(trackDef);
      window.G.World.buildTrackChunks(track);
      // alte Race-Meshes entfernen
      if (Game.race) Game.race.entries.forEach(e => { if (e.mesh) window.G.World.scene.remove(e.mesh); });
      const race = new G.Race({ track, mode: trackDef.mode, laps: opts.laps });
      race.rubberband = opts.mode === 'single';
      // Spieler-Auto
      const playerDef = G.carById(G.profile.selectedCar);
      const player = race.addEntry(playerDef, true, false, opts.skill, G.profile.name, G.profile.helmet);
      Game.loadCarMesh(player);
      // Bots
      const botPalette = ['#ff6a00', '#7fd4ff', '#b23a1f', '#2a7a4a', '#c8a24a', '#7a4aaa', '#ff5577', '#33ccaa', '#ccaa33', '#5588ff', '#aa55ff', '#88cc44'];
      for (let i = 0; i < opts.bots; i++) {
        const botDef = G.CARS[(i + 1) % G.CARS.length];
        const e = race.addEntry(botDef, false, true, opts.skill, 'Bot ' + (i + 1), botPalette[i % botPalette.length]);
        Game.loadCarMesh(e);
      }
      // MP-Remote-Spieler (host-seitig: wenn Clients verbunden sind)
      if (opts.mode === 'host') {
        let ri = 0;
        G.NET.players.forEach((p, pid) => {
          const def = G.carById(p.carId || 'start');
          const e = race.addEntry(def, false, false, opts.skill, p.name, p.color);
          e.remoteId = pid;
          e.remote = true;
          Game.loadCarMesh(e);
          ri++;
        });
      }
      race.placeGrid();
      race.onCountdown = (t) => {
        const el = $('#countdown');
        if (!el) return;
        el.hidden = false;
        const n = Math.ceil(t);
        $('#countdown-text').textContent = n > 0 ? n : 'GO!';
        if (n > 0) G.Audio.beep(false);
        window.G.World.setStartLights(clamp(5 - n, 0, 5));
      };
      race.onLap = (e, lap, lapTime) => {
        if (e.isPlayer) { G.Audio.beep(true); G.UI.toast('Runde ' + lap + ' — ' + fmtTimeLocal(lapTime)); }
      };
      race.onFinish = (r) => { /* Results werden im Frame-Loop gezeigt */ };
      Game.race = race;
      Game.playerEntry = player;
      Game.camMode = 0;
      Game.speedBlur = 0;
      // Screens schließen
      window.U.showScreen(null);
      $$('.screen').forEach(s => s.hidden = true);
      const hud = $('#hud');
      if (hud) hud.hidden = false;
      G.Audio.init();
      G.Audio.resume();
      const amb = { fjord: 'ambient_alpine', bergpass: 'ambient_forest',hamn: 'ambient_crowd', flick: 'ambient_alpine', party: 'ambient_crowd' };
      G.Audio.ambient(amb[trackDef.id] || 'ambient_alpine');
    },

    fillMPOptions() {
      const trackEl = $('#mp-track');
      if (trackEl && !trackEl.options.length) {
        G.TRACKS.forEach(def => {
          const o = document.createElement('option');
          o.value = def.id; o.textContent = def.name;
          trackEl.appendChild(o);
        });
      }
      const lapsEl = $('#mp-laps');
      if (lapsEl && !lapsEl.options.length) {
        [1, 2, 3, 5].forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n + ' Runden'; lapsEl.appendChild(o); });
      }
      const botsEl = $('#mp-bots');
      if (botsEl && !botsEl.options.length) {
        [0, 1, 3, 5, 7].forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n === 0 ? 'Nur zu zweit' : n + ' Bots'; botsEl.appendChild(o); });
      }
      const skillEl = $('#mp-skill');
      if (skillEl && !skillEl.options.length) {
        G.SKILLS.forEach(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; skillEl.appendChild(o); });
      }
    },

    leave() {
      G.NET.close();
      this.mode = null;
      Game.mpState = null;
      clearTimeout(this._autoT);
      this.autoStartArmed = false;
    },

    restartRace() {
      if (Game.race) this.beginRace({ trackId: Game.race.track.id, laps: Game.race.laps, bots: Game.race.entries.filter(e => e.isBot).length, skill: 'mittel', mode: this.mode === 'client' ? 'client' : (this.mode || 'single') });
    },
  };

  function fmtTimeLocal(ms) { return window.U.fmtTime(ms); }

  G.Multi = Multi;
})();
