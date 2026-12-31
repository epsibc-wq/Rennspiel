/* ============================================================
   RENNSPIEL — net.js
   PeerJS Multiplayer: Host-authoritativ.
   Host simuliert alles, broadcastet Snapshots ~15 Hz.
   Clients senden nur Input. Lobby + Wartebildschirm + Auto-Start,
   sobald 2. Spieler da ist. Bot-Option im MP.
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;

  const NET = {
    peer: null,
    conn: null,               // Host: einzige Client-Conn (Zweitmodus) oder Array
    conns: [],
    isHost: false,
    myId: '',
    roomCode: '',
    connected: false,
    players: new Map(),       // peerId -> {name, carId, color, ready, lastSeen, input}
    onPlayerJoin: null, onPlayerLeave: null, onSnapshot: null, onInput: null, onChat: null, onLobby: null,
    sendTimer: 0,

    /* Room-Code: 4 Zeichen, Peer-ID = rennspiel-<code> */
    makeCode() {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let s = '';
      for (let i = 0; i < 4; i++) s += abc[(Math.random() * abc.length) | 0];
      return s;
    },

    host(onJoin) {
      return this._start(true, null, onJoin);
    },

    join(code, onOpen) {
      return this._start(false, code, onOpen);
    },

    _start(asHost, code, cb) {
      if (typeof Peer === 'undefined') { cb && cb({ error: 'PeerJS nicht geladen' }); return; }
      this.isHost = asHost;
      this.roomCode = asHost ? this.makeCode() : (code || '').toUpperCase().trim();
      const id = asHost ? ('rennspiel-' + this.roomCode) : ('rennspiel-' + this.roomCode + '-' + Math.random().toString(36).slice(2, 6));
      try {
        this.peer = new Peer(id, { debug: 0 });
      } catch (e) { cb && cb({ error: 'Peer-Fehler: ' + e.message }); return; }
      this.peer.on('open', (pid) => {
        this.myId = pid;
        if (asHost) {
          this.connected = true;
          cb && cb({ ok: true, code: this.roomCode });
        } else {
          // Client verbindet zum Host
          const conn = this.peer.connect('rennspiel-' + this.roomCode, { reliable: true });
          this.conn = conn;
          this._wireClient(conn, cb);
        }
      });
      this.peer.on('error', (err) => {
        console.warn('peer error', err);
        if (cb) cb({ error: this._errText(err) });
        else if (G.UI && G.UI.toast) G.UI.toast('Netzwerk: ' + this._errText(err));
      });
      if (asHost) this.peer.on('connection', (conn) => this._wireHost(conn));
    },

    _errText(err) {
      const t = err && err.type;
      if (t === 'peer-unavailable') return 'Raum nicht gefunden — Code prüfen.';
      if (t === 'unavailable-id') return 'Raum-Code schon belegt — neu erstellen.';
      if (t === 'network') return 'Netzwerk-Fehler — Internet prüfen.';
  return (err && err.message) || 'Unbekannter Netzwerkfehler.';
    },

    _wireHost(conn) {
      conn.on('open', () => {
        this.conns.push(conn);
        const pid = conn.peer;
        this.players.set(pid, { name: 'Spieler', carId: null, color: '#7fd4ff', ready: false, lastSeen: performance.now(), input: null });
        if (this.onPlayerJoin) this.onPlayerJoin(pid, this.players.get(pid));
      });
      conn.on('data', (msg) => this._hostRecv(conn, msg));
      conn.on('close', () => this._hostDrop(conn));
      conn.on('error', () => this._hostDrop(conn));
    },

    _hostRecv(conn, msg) {
      const pid = conn.peer;
      const p = this.players.get(pid);
      if (!p) return;
      p.lastSeen = performance.now();
      if (msg.t === 'hello') { p.name = (msg.name || 'Spieler').slice(0, 16); p.carId = msg.carId; p.color = msg.color; if (this.onLobby) this.onLobby(); }
      else if (msg.t === 'input') { p.input = msg; }
      else if (msg.t === 'ready') { p.ready = true; if (this.onLobby) this.onLobby(); }
      else if (msg.t === 'chat') { if (this.onChat) this.onChat(p.name, msg.m); }
    },

    _hostDrop(conn) {
      const pid = conn.peer;
      this.conns = this.conns.filter(c => c !== conn);
      if (this.players.has(pid)) {
        this.players.delete(pid);
        if (this.onPlayerLeave) this.onPlayerLeave(pid);
        if (this.onLobby) this.onLobby();
      }
    },

    _wireClient(conn, cb) {
      conn.on('open', () => {
        this.connected = true;
        // Hallo senden
        conn.send({ t: 'hello', name: G.profile.name, carId: G.profile.selectedCar, color: G.profile.helmet });
        if (cb) cb({ ok: true });
      });
      conn.on('data', (msg) => this._clientRecv(msg));
      conn.on('close', () => { this.connected = false; if (G.UI) G.UI.toast('Verbindung getrennt'); });
      conn.on('error', () => { this.connected = false; });
    },

    _clientRecv(msg) {
      if (msg.t === 'snapshot') { if (this.onSnapshot) this.onSnapshot(msg); }
      else if (msg.t === 'lobby') { if (this.onLobby) this.onLobby(msg); }
      else if (msg.t === 'start') { if (G.RaceStart) G.RaceStart(msg); }
      else if (msg.t === 'chat') { if (this.onChat) this.onChat(msg.from, msg.m); }
      else if (msg.t === 'finish') { if (G.RaceFinishRemote) G.RaceFinishRemote(msg); }
    },

    sendInput(input) {
      if (this.isHost || !this.conn || !this.connected) return;
      this.conn.send({ t: 'input', s: input.steer, th: input.throttle, br: input.brake, hb: input.handbrake, b: input.boost || 0 });
    },

    /* Host: Snapshot an alle */
    broadcastSnapshot(obj) {
      if (!this.isHost) return;
      for (const c of this.conns) { try { c.send(obj); } catch (e) { } }
    },
    broadcastLobby(obj) {
      if (!this.isHost) return;
      for (const c of this.conns) { try { c.send(Object.assign({ t: 'lobby' }, obj)); } catch (e) { } }
    },
    broadcastStart(obj) {
      if (!this.isHost) return;
      for (const c of this.conns) { try { c.send(Object.assign({ t: 'start' }, obj)); } catch (e) { } }
    },

    sendChat(m) {
      if (this.isHost) return; // host chatet über onChat direkt
      if (this.conn) this.conn.send({ t: 'chat', m: m.slice(0, 120) });
    },

    close() {
      try { if (this.peer) this.peer.destroy(); } catch (e) { }
      this.peer = null; this.conn = null; this.conns = [];
      this.players.clear(); this.connected = false; this.isHost = false;
    },

    playerCount() { return this.isHost ? (1 + this.players.size) : (this.connected ? 2 : 1); }
  };

  G.NET = NET;
})();
