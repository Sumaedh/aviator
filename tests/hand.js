// A player who can only do what a person can: sees with a delay, presses the game's own keys or moves the mouse, misjudges, forgets flares. Runs inside the page (container and laptop alike).
// new Hand('mouse'|'keys', 'new'|'fair'|'good'), then step(dt) before every rules step or frame.
window.Hand = class {
  constructor(by, level) {
    Object.assign(this, { by, L: { new: { see: 0.45, off: 0.03, dead: 0.10, flare: 0.45, shot: 0.6, every: 0.22, shoot: 1.7 }, fair: { see: 0.3, off: 0.015, dead: 0.05, flare: 0.8, shot: 0.4, every: 0.14, shoot: 1.3 }, good: { see: 0.22, off: 0.007, dead: 0.03, flare: 0.95, shot: 0.25, every: 0.1, shoot: 1 } }[level], t: 0, think: 0, q: [], held: new Set(), nx: 0, ny: 0, yaw: null, pitch: 0, warn: 0, spun: 0, tapT: 0, lockT: 0, n: 0 });
    const P = __player(); if (by === 'mouse') { const v = document.querySelector('canvas'); this.view = [...document.querySelectorAll('canvas')].find(c => c.id === 'view') || v; this.lockOn(); }
  }
  lockOn() { const v = this.view; if (!window.__fakeLock) { window.__fakeLock = true; let on = null; Object.defineProperty(document, 'pointerLockElement', { get: () => on, configurable: true }); Element.prototype.requestPointerLock = function () { on = this; document.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); }; document.exitPointerLock = () => { on = null; document.dispatchEvent(new Event('pointerlockchange')); }; } v.requestPointerLock(); }
  key(code, on) { if (on === this.held.has(code)) return; this.held[on ? 'add' : 'delete'](code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); }
  tap(code) { dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); }
  up() { for (const k of [...this.held]) this.key(k, false); }
  step(dt) {
    const p = __player(), B = __battle, L = this.L, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); this.t += dt; if (!p.alive) return this.up();
    // what the eyes take in now, acted on `see` seconds later
    const V = p.pos.constructor, f = p.forward(new V()), t = p.target, A = this.by === 'mouse' ? window.__aim : null; if (A && this.yaw == null) { this.yaw = A.yaw; this.pitch = A.pitch; } const s = { t: this.t, ay: A ? A.yaw - this.yaw : 0, ap: A ? A.pitch - this.pitch : 0,   // ay, ap: how far the game has carried his point (follow() in battle.js)
      yaw: Math.atan2(f.x, -f.z), pitch: Math.asin(Math.max(-1, Math.min(1, f.y))), agl: p.agl, up: p.vel.y, lock: p.lock, aam: p.stores.aam || 0, w: p.weapon, warn: p.threat > 0, ias: p.ias };
    if (t?.alive) { const r = t.pos.distanceTo(p.pos), d = r < 1800 && t.spec ? window.__lead(p.pos, p.vel, t.pos, t.vel, p.spec.gun.speed, new V()) : new V().copy(t.pos).sub(p.pos).normalize(); Object.assign(s, { r, ty: Math.atan2(d.x, -d.z), tp: Math.asin(Math.max(-1, Math.min(1, d.y))), off: Math.acos(Math.min(1, d.dot(f))) }); }
    this.q.push(s); while (this.q.length > 1 && this.q[1].t <= this.t - L.see) this.q.shift(); const e = { ...this.q[0] }, m = this.q[Math.min(this.q.length - 1, 6)];
    if (e.r != null && m.r != null && m.t > e.t && Math.abs(m.r - e.r) < 60) { const k = L.see * 0.8 / (m.t - e.t), c = x => Math.max(-0.35, Math.min(0.35, x)); e.ty += c(wrap(m.ty - m.ay - e.ty + e.ay) * k); e.tp += c((m.tp - m.ap - e.tp + e.ap) * k); }   // a person sees which way he is moving and leads him
    if ((this.think -= dt) <= 0) { this.think = L.every * (0.7 + Math.random() * 0.6); this.nx = this.nx * 0.85 + (Math.random() - 0.5) * L.off * 1.8; this.ny = this.ny * 0.85 + (Math.random() - 0.5) * L.off * 1.8; this.decide(e, p, B); if (A) { this.want.yaw -= e.ay; this.want.pitch -= e.ap; } }   // with a mouse he steers by what he sees: how far the mark is from the circle
    // hands
    const k = this.want; if (!k) return; this.key('ShiftLeft', k.thr > 0); this.key('KeyZ', k.thr < 0); this.key('Space', k.gun);
    if (this.by === 'mouse') { if (this.yaw == null) { this.yaw = s.yaw; this.pitch = 0; } const m = 2.6 * dt, dy = Math.max(-m, Math.min(m, wrap(k.yaw - this.yaw) * Math.min(1, dt * 7))), dp = Math.max(-m, Math.min(m, (k.pitch - this.pitch) * Math.min(1, dt * 7))), u = 0.0019 * (__save.sens || 1); this.yaw += dy; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dp)); const e = new MouseEvent('mousemove', {}); Object.defineProperty(e, 'movementX', { value: dy / u }); Object.defineProperty(e, 'movementY', { value: -dp / u * (__save.invert ? -1 : 1) }); dispatchEvent(e); }
    else { this.tapT = (this.tapT + dt) % 0.3; const on = v => Math.abs(v) > 0.85 || (Math.abs(v) > 0.12 && this.tapT < Math.abs(v) * 0.3); const x = on(k.x) ? Math.sign(k.x) : 0, y = on(k.y) ? Math.sign(k.y) : 0; this.key('KeyD', x > 0); this.key('KeyA', x < 0); this.key('ArrowDown', y > 0); this.key('ArrowUp', y < 0); }
  }
  decide(e, p, B) {
    const L = this.L, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), jet = p.spec.jet, low = __mission().run?.has('low') ? (jet ? 850 : 460) : 1e9;
    if (e.warn && !this.warn) { this.warn = this.t; this.react = Math.random() < L.flare ? 0.2 + Math.random() * 0.5 : 9; } if (!e.warn) this.warn = 0;
    if (this.warn && this.t - this.warn > this.react) { this.tap('KeyX'); this.react += 0.3 + Math.random() * 0.4; }
    if (e.r == null) { this.tap('KeyT'); this.want = { yaw: e.yaw, pitch: 0.05, x: 0, y: 0, thr: 1, gun: false }; return; }
    if (this.L && !p.target?.spec?.bomber && B.aircraft.some(a => a.alive && a.team !== p.team && !a.waiting && a.spec.bomber) && (this.pickT = (this.pickT || 0) + L.every) > 1) { this.pickT = 0; this.tap('KeyT'); }   // bombers first, as he is told
    let ty = e.ty + this.nx, tp = e.tp + this.ny; if (e.r > 4000) tp = Math.max(-0.3, Math.min(0.35, tp));
    if (this.warn && this.t - this.warn > 0.3) ty = e.ty + 1.2 * (this.side ??= Math.random() < 0.5 ? 1 : -1); else this.side = null;
    const floor = jet ? 260 : 130; if (e.agl < floor * 2 && e.up < 0) tp = Math.max(tp, 0); if (e.agl < floor || e.agl + e.up * 4 < 60) tp = 0.35; if (e.agl > low) tp = Math.min(tp, -0.1);
    const shut = this.wasR != null ? (this.wasR - e.r) / Math.max(0.02, e.t - this.wasT) : 0; this.wasR = e.r; this.wasT = e.t; if (shut > (jet ? 300 : 130) && e.r < shut * 1.3 && e.off < 0.4) tp += 0.3;                                                                // about to meet him: over the top
    if (e.off > 2 && (this.spun += L.every) > 6) { this.spun = 0; this.tap('KeyT'); } if (e.off < 1) this.spun = 0;   // cannot get round to him: the next one
    const dy = wrap(ty - e.yaw), dp = tp - 0;
    const gun = e.r < 900 && e.off < (0.035 * L.shoot) && p.ammo > 0;
    if (e.lock >= 1 && e.aam > 0 && e.w === 'aam' && e.r > 500) { this.lockT += L.every; if (this.lockT > L.shot && !B.missiles.some(m => m.owner === p && m.target === p.target)) { this.tap('Enter'); this.lockT = -1.5; } } else this.lockT = 0;
    const on = e.off < L.dead && !this.warn && tp < e.tp + 0.2;   // on keys: the nose is on him, so he lets go, as the game tells him to
    this.want = { yaw: ty, pitch: tp, x: on ? 0 : Math.abs(dy) < L.dead ? dy * 4 : Math.max(-1, Math.min(1, dy * 2.6)), y: on ? 0 : Math.max(-1, Math.min(1, dp / 0.95 + (Math.abs(dy) < 0.4 ? (tp - e.pitch) * 0.8 : 0))), thr: e.off < 0.7 && e.r - Math.max(0, shut) * 4 < (p.target?.spec?.bomber ? 300 : jet ? 250 : 120) ? -1 : 1, gun };
  }
};
