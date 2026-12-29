/* RENNSPIEL — net.js — PeerJS multiplayer (host-authoritative) — made by epsimc */
'use strict';

const Net = {
  peer: null, conn: null, isHost: false, code: '', ready: false,
  guestName: '', guestTypeId: 'start', guestCfg: null,
  guestInp: { thr: 0, brk: 0, str: 0, hb: false },
  lastSnap: null, mySlot: 0,
  _joinTimer: null, _retries: 0,

  CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  genCode() {
    let s = '';
    for (let i = 0; i < 4; i++) s += this.CODE_ALPHABET[randInt(0, this.CODE_ALPHABET.length - 1)];
    return s;
  },
  r2(v) { return Math.round(v * 100) / 100; },

  host() {
    this.cleanup();
    this.isHost = true;
    this.code = this.genCode();
    this._retries = 0;
    this.spawnHostPeer();
  },
  spawnHostPeer() {
    this.peer = new Peer('rennspiel-' + this.code.toLowerCase(), { debug: 0 });
    this.peer.on('open', () => {
      this.ready = true;
      Main.showWaitHost(this.code);
    });
    this.peer.on('connection', conn => {
      if (this.conn && this.conn.open) { try { conn.close(); } catch (e) {} return; } // Raum voll
      this.conn = conn;
      this.setupConn(conn, true);
    });
    this.peer.on('error', err => {
      const type = err && err.type;
      if (type === 'unavailable-id' && this._retries < 5) { this._retries++; this.code = this.genCode(); this.spawnHostPeer(); }
      else if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
        Main.waitStatus('PeerJS-Cloud gerade nicht erreichbar — bitte kurz später erneut versuchen.');
      } else if (type === 'browser-incompat') {
        Main.waitStatus('Dieser Browser unterstützt WebRTC nicht.');
      } else {
        Main.waitStatus('Verbindungsfehler: ' + (type || 'unbekannt'));
      }
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) {} });
  },

  join(code) {
    this.cleanup();
    this.isHost = false;
    this.code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (this.code.length < 3) { toast('Bitte einen gültigen Raum-Code eingeben.'); return false; }
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => {
      Main.showWaitGuest(this.code);
      const conn = this.peer.connect('rennspiel-' + this.code.toLowerCase(), { reliable: true });
      this.conn = conn;
      this.setupConn(conn, false);
      clearTimeout(this._joinTimer);
      this._joinTimer = setTimeout(() => {
        if (!this.ready) { toast('Raum "' + this.code + '" nicht gefunden oder voll.'); this.cleanup(); Main.show('scr-mp'); }
      }, 16000);
    });
    this.peer.on('error', err => {
      const type = err && err.type;
      if (type === 'peer-unavailable') toast('Raum "' + this.code + '" existiert nicht (mehr).');
      else if (type === 'network' || type === 'socket-error' || type === 'socket-closed') toast('PeerJS-Cloud nicht erreichbar — Internet prüfen.');
      else toast('Verbindungsfehler: ' + (type || 'unbekannt'));
      this.cleanup();
      Main.show('scr-mp');
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) {} });
    return true;
  },

  setupConn(conn, asHost) {
    conn.on('open', () => {
      this.ready = true;
      if (asHost) {
        Main.waitStatus('Verbindung zum Gegner steht… warte auf Daten…');
      } else {
        this.send({ t: 'join', name: G.profile.name || 'Gast', typeId: G.profile.car, cfg: carCfgOf(G.profile.car) });
      }
    });
    conn.on('data', d => this.onData(d));
    conn.on('close', () => this.onPeerLeft());
    conn.on('error', () => this.onPeerLeft());
  },

  onData(d) {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'join': // HOST received guest hello
        this.guestName = String(d.name || 'Gast').replace(/[<>&]/g, '').slice(0, 18);
        this.guestTypeId = G.CAR_TYPES.find(t => t.id === d.typeId) ? d.typeId : G.CAR_TYPES[0].id;
        this.guestCfg = d.cfg && typeof d.cfg === 'object' ? d.cfg : defaultCarCfg();
        Main.onGuestJoined(this.guestName);
        break;
      case 'start': // GUEST received race start
        clearTimeout(this._joinTimer);
        this.mySlot = d.youSlot;
        Main.startRaceFromNet(d);
        break;
      case 'inp': // HOST received guest input
        this.guestInp = { thr: +d.thr || 0, brk: +d.brk || 0, str: +d.str || 0, hb: !!d.hb };
        break;
      case 'snap': // GUEST received authoritative state
        this.lastSnap = d;
        break;
      case 'result': // GUEST received results
        Main.mpResultReceived(d);
        break;
      case 'bye':
        this.onPeerLeft();
        break;
    }
  },

  onPeerLeft() {
    const wasHost = this.isHost;
    const inRace = Race.isActive() || Race.state === 'finished';
    this.ready = false;
    this.conn = null;
    this.lastSnap = null;
    this.guestInp = { thr: 0, brk: 0, str: 0, hb: false };
    if (inRace) {
      if (wasHost) {
        toast('Gegner hat das Rennen verlassen — du fährst weiter (Bots füllen).');
      } else {
        toast('Host hat das Rennen verlassen.');
        Race.toMenu();
      }
    } else if (wasHost) {
      Main.waitStatus('Gegner verlassen. Raum bleibt offen — warte auf neuen…');
    } else {
      this.cleanup();
      Main.show('scr-mp');
      toast('Verbindung zum Raum verloren.');
    }
  },

  send(obj) {
    if (this.conn && this.conn.open) { try { this.conn.send(obj); } catch (e) { /* peer gone */ } }
  },
  sendSnap(cars) {
    if (!this.conn || !this.conn.open) return;
    const rows = [];
    for (const c of cars) {
      rows.push({
        id: c.id, x: this.r2(c.x), z: this.r2(c.z), h: this.r2(c.heading),
        v: this.r2(Race.vLongOf(c)), l: c.lapDone, p: this.r2(c.prog), f: c.finished ? 1 : 0
      });
    }
    this.send({ t: 'snap', cars: rows });
  },
  sendInput(inp) {
    this.send({ t: 'inp', thr: inp.thr, brk: inp.brk, str: this.r2(inp.str), hb: inp.hb ? 1 : 0 });
  },
  cleanup() {
    clearTimeout(this._joinTimer);
    try { if (this.conn) this.conn.close(); } catch (e) {}
    this.conn = null;
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.peer = null;
    this.ready = false;
    this.lastSnap = null;
    this.guestInp = { thr: 0, brk: 0, str: 0, hb: false };
  }
};