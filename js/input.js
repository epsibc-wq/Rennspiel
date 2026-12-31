/* ============================================================
   RENNSPIEL — input.js
   Tastatur + Gamepad (Xbox & PlayStation via Standard-Mapping),
   Touch (mobil), Haptik (Vibration), Deadzones, Sensitivity
   made by epsimc
   ============================================================ */
'use strict';

(function () {
  const G = window.G;
  const { clamp } = window.U;

  const Input = {
    keys: {},
    gamepadIndex: -1,
    gamepadName: '',
    connected: false,
    // Ergebnis pro Frame:
    out: { steer: 0, throttle: 0, brake: 0, handbrake: 0, reset: false, view: false, pause: false, confirm: false, back: false, boost: false },
    vibro: null,
    lastGP: null,

    init() {
      window.addEventListener('keydown', e => {
        this.keys[e.code] = true;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
        // Menü-Navigation mit Tastatur
        if (e.code === 'Enter') this.out.confirm = true;
        if (e.code === 'Escape') this.out.back = true;
      });
      window.addEventListener('keyup', e => { this.keys[e.code] = false; });
      window.addEventListener('gamepadconnected', e => {
        this.gamepadIndex = e.gamepad.index;
        this.gamepadName = e.gamepad.id;
        this.connected = true;
        if (window.UI && UI.toast) UI.toast('Controller: ' + e.gamepad.id.split('(')[0].trim());
      });
      window.addEventListener('gamepaddisconnected', () => { this.connected = false; this.gamepadIndex = -1; });
      // Touch-Steering (mobil): linker Bereich = lenken, rechte = gas/bremse
      this.touch = { steer: 0, gas: false, brake: false };
      this.bindTouch();
    },

    bindTouch() {
      const el = document.getElementById('touch-controls');
      if (!el) return;
      el.addEventListener('touchstart', e => this.handleTouch(e), { passive: false });
      el.addEventListener('touchmove', e => this.handleTouch(e), { passive: false });
      el.addEventListener('touchend', e => this.handleTouch(e, true), { passive: false });
    },

    handleTouch(e, end) {
      e.preventDefault();
      this.touch.steer = 0; this.touch.gas = false; this.touch.brake = false;
      for (const t of e.touches) {
        const x = t.clientX / window.innerWidth;
        if (x < 0.4) this.touch.steer = clamp((t.clientX / (window.innerWidth * 0.4)) * 2 - 1, -1, 1);
        else if (x > 0.75) this.touch.gas = true;
        else this.touch.brake = true;
      }
    },

    /* Gamepad pollen (Standard-Mapping deckt Xbox + PS ab:
       Achsen 0/1 = Left-Stick, 2 = Trigger L, 5 = Trigger R;
       Buttons 0=cross/A, 1=circle/B, 2=quadrat/X, 3=dreieck/Y,
       12/13 = dpad, 9=start, 8=select, 14-17 = dpad arme */
    pollGamepad() {
      if (!this.connected || this.gamepadIndex < 0) return null;
      const gps = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = gps[this.gamepadIndex];
      if (!gp) return null;
      const dz = 0.12;
      const ax = gp.axes[0] || 0;
      const steerRaw = Math.abs(ax) > dz ? (ax - Math.sign(ax) * dz) / (1 - dz) : 0;
      const sens = (G.settings.sensitivity || 100) / 100;
      this.out.steer = clamp(steerRaw * sens, -1, 1);
      // Trigger: RT (Achse 5 oder Button 7) = Gas, LT (Achse 2 oder Button 6) = Bremse
      let thr = 0, brk = 0;
      if (gp.buttons[7]) thr = Math.max(thr, gp.buttons[7].value || (gp.buttons[7].pressed ? 1 : 0));
      if (gp.axes[5] != null) thr = Math.max(thr, clamp((gp.axes[5] + 1) / 2, 0, 1));
      if (gp.buttons[6]) brk = Math.max(brk, gp.buttons[6].value || (gp.buttons[6].pressed ? 1 : 0));
      if (gp.axes[2] != null) brk = Math.max(brk, clamp((gp.axes[2] + 1) / 2, 0, 1));
      this.out.throttle = thr;
      this.out.brake = brk;
      // Handbremse: A/Cross (0) oder B/Circle (1) oder LB/RB? → wir nehmen X/Quadrat (2) als Handbremse + A als Boost
      this.out.handbrake = (gp.buttons[0] && gp.buttons[0].pressed) ? 1 : 0;
      this.out.boost = (gp.buttons[2] && gp.buttons[2].pressed) ? 1 : 0;
      // View: Y/Dreieck (3), Pause: Start (9), Back: Select (8), Confirm: A (0) lang? → Confirm über Start auch
      this.out.view = !!(gp.buttons[3] && gp.buttons[3].pressed);
      this.out.pause = !!(gp.buttons[9] && gp.buttons[9].pressed);
      this.out.confirm = !!(gp.buttons[0] && gp.buttons[0].pressed);
      this.out.back = !!(gp.buttons[1] && gp.buttons[1].pressed);
      // DPad: 12=up 13=down 14=left 15=right (Menü)
      this.out.dpad = {
        up: !!(gp.buttons[12] && gp.buttons[12].pressed),
        down: !!(gp.buttons[13] && gp.buttons[13].pressed),
        left: !!(gp.buttons[14] && gp.buttons[14].pressed),
        right: !!(gp.buttons[15] && gp.buttons[15].pressed),
      };
      this.lastGP = gp;
      return gp;
    },

    rumble(intensity, ms) {
      try {
        const gp = this.lastGP || (this.connected && navigator.getGamepads && navigator.getGamepads()[this.gamepadIndex]);
        if (gp && gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms || 120, strongMagnitude: intensity, weakMagnitude: intensity * 0.6 });
      } catch (e) { }
    },

    /* Tastatur-Input in out mergen (Gamepad gewinnt wenn vorhanden) */
    poll() {
      const gp = this.pollGamepad();
      const k = this.keys;
      const kb = {
        steer: (k['ArrowLeft'] || k['KeyA'] ? -1 : 0) + (k['ArrowRight'] || k['KeyD'] ? 1 : 0),
        throttle: (k['ArrowUp'] || k['KeyW']) ? 1 : 0,
        brake: (k['ArrowDown'] || k['KeyS']) ? 1 : 0,
        handbrake: k['Space'] ? 1 : 0,
        boost: k['ShiftLeft'] || k['ShiftRight'] ? 1 : 0,
      };
      if (!gp || Math.abs(this.out.steer) < 0.01) this.out.steer = kb.steer;
      if (!gp || this.out.throttle < 0.01) this.out.throttle = kb.throttle;
      if (!gp || this.out.brake < 0.01) this.out.brake = kb.brake;
      if (!gp) { this.out.handbrake = kb.handbrake; this.out.boost = kb.boost; }
      // Touch
      if (this.touch) {
        if (Math.abs(this.touch.steer) > 0.05) this.out.steer = this.touch.steer;
        if (this.touch.gas) this.out.throttle = 1;
        if (this.touch.brake) this.out.brake = 1;
      }
      // Reset-Taste R
      this.out.reset = !!k['KeyR'];
      // View-Wechsel C / Gamepad Y
      this.out.viewKey = !!k['KeyC'];
      // Lenk-Konvention Fahrer: +Rechts soll Screen-Rechts drehen. Die Physik
      // mappt +steer → heading↑ → Screen-Links (Vorzeichenkonvention forward=(sin h,cos h)),
      // daher hier VORZEICHEN UMDREHEN — ein Punkt deckt Tastatur, Gamepad und Touch.
      this.out.steer = -this.out.steer;
      return this.out;
    },

    /* Einmal-Events consumoieren (confirm/back/view/flap) */
    take(event) {
      const v = !!this.out[event];
      this.out[event] = false;
      return v;
    },
  };

  G.Input = Input;
})();
