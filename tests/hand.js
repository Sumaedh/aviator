// A player who can only do what a person can: sees with a delay, presses the game's own keys or moves the mouse, misjudges, forgets flares. Runs inside the page (container and laptop alike).
// 'touch' is a phone: the left thumb holds the stick and is never quite where it should be, the right thumb can be on one button at a time and needs a moment to get to the next (longest to the throttle on the far side).
// new Hand('mouse'|'keys'|'touch', 'new'|'fair'|'good'), then step(dt) before every rules step or frame.
const S_ = () => { const S = window.__mission?.(); return S?.objectives?.[S.current]; };
window.Hand = class {
  constructor(by, level) {
    Object.assign(this, { by, L: { new: { see: 0.45, off: 0.03, dead: 0.10, flare: 0.45, shot: 0.6, every: 0.22, shoot: 1.7 }, fair: { see: 0.3, off: 0.015, dead: 0.05, flare: 0.8, shot: 0.4, every: 0.14, shoot: 1.3 }, good: { see: 0.22, off: 0.007, dead: 0.03, flare: 0.95, shot: 0.25, every: 0.1, shoot: 1 } }[level], t: 0, think: 0, q: [], held: new Set(), nx: 0, ny: 0, yaw: null, pitch: 0, warn: 0, spun: 0, tapT: 0, lockT: 0, n: 0, todo: [], at: '', away: 0, x: 0, y: 0, off: [0, 0] });
    const P = __player(); if (by === 'mouse') { const v = document.querySelector('canvas'); this.view = [...document.querySelectorAll('canvas')].find(c => c.id === 'view') || v; this.lockOn(); }
  }
  lockOn() { const v = this.view; if (!window.__fakeLock) { window.__fakeLock = true; let on = null; Object.defineProperty(document, 'pointerLockElement', { get: () => on, configurable: true }); Element.prototype.requestPointerLock = function () { on = this; document.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); }; document.exitPointerLock = () => { on = null; document.dispatchEvent(new Event('pointerlockchange')); }; } v.requestPointerLock(); }
  key(code, on) { if (on === this.held.has(code)) return; this.held[on ? 'add' : 'delete'](code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); }
  tap(code) { if (this.by === 'touch') { if (!this.todo.includes(code)) this.todo.push(code); return; } this.hit(code); }
  hit(code) { dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); }
  up() { for (const k of [...this.held]) this.key(k, false); }
  step(dt) {
    const p = __player(), B = __battle, L = this.L, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); this.t += dt; if (!p.alive) return this.up();
    // what the eyes take in now, acted on `see` seconds later
    const V = p.pos.constructor, f = p.forward(new V()), t = p.target, A = this.by === 'mouse' ? window.__aim : null; if (A && this.yaw == null) { this.yaw = A.yaw; this.pitch = A.pitch; } const s = { t: this.t, ay: A ? A.yaw - this.yaw : 0, ap: A ? A.pitch - this.pitch : 0,   // ay, ap: how far the game has carried his point (follow() in battle.js)
      yaw: Math.atan2(f.x, -f.z), pitch: Math.asin(Math.max(-1, Math.min(1, f.y))), agl: p.agl, up: p.vel.y, lock: p.lock, aam: p.stores.aam || 0, w: p.weapon, warn: p.threat > 0, ias: p.ias };
    if (t?.alive) { const r = t.pos.distanceTo(p.pos), d = r < 1800 && t.spec ? window.__lead(p.pos, p.vel, t.pos, t.vel, p.spec.gun.speed, new V()) : new V().copy(t.pos).sub(p.pos).normalize(); Object.assign(s, { r, ty: Math.atan2(d.x, -d.z), tp: Math.asin(Math.max(-1, Math.min(1, d.y))), off: Math.acos(Math.min(1, d.dot(f))) }); }
    const o = S_(), N = o?.type === 'land' && window.__strip?.(p, o.arg === 'deck'); if (N) s.land = { ...N, v: p.ias, path: Math.atan2(p.vel.y, Math.hypot(p.vel.x, p.vel.z)), down: p.gearDown, flaps: p.flapsDown, on: p.onGround, thr: p.input.throttle };
    const G = window.__easy && p.ez; if (G && G.at && G.kind && G.kind !== 'air') { const d = new V().copy(G.at).sub(p.pos), r = d.length(); Object.assign(s, { go: G.kind, r: null, gy: Math.atan2(d.x, -d.z), gp: Math.asin(Math.max(-1, Math.min(1, d.y / r))), gr: r, goff: Math.acos(Math.max(-1, Math.min(1, d.dot(f) / r))) }); } if (G) s.ready = G.ready;
    else if (!N) { const M = window.__mission(), g = (o?.type === 'gates' || M.race) && M.gates[M.gate], h = !g && t?.alive && !t.spec && t, to = g || h?.pos; if (to) { const d = new V(to.x, to.y, to.z).sub(p.pos), r = d.length(); Object.assign(s, { r: null, mark: { gate: !!g, r, flat: Math.hypot(d.x, d.z), y: Math.atan2(d.x, -d.z), p: Math.asin(Math.max(-1, Math.min(1, d.y / r))), off: Math.acos(Math.max(-1, Math.min(1, d.dot(f) / r))) } });   // a gate or something on the ground
      if (h && p.weapon !== 'aam' && p.stores[p.weapon] > 0) { const k = p.weapon === 'rocket', vel = p.vel.clone().addScaledVector(k ? f : new V(0, -1, 0).applyQuaternion(p.quat), k ? 25 : 4), q = new V(), secs = B.fall({ kind: p.weapon, pos: p.pos, vel }, q); s.mark.red = !!B.under(q, p.weapon, p.team, secs); q.sub(p.pos); s.mark.cy = Math.atan2(q.x, -q.z); s.mark.cp = Math.asin(q.y / q.length()); } } }   // the cross where it would strike, and whether it is red
    this.q.push(s); while (this.q.length > 1 && this.q[1].t <= this.t - L.see) this.q.shift(); const e = { ...this.q[0] }, m = this.q[Math.min(this.q.length - 1, 6)];
    if (e.r != null && m.r != null && m.t > e.t && Math.abs(m.r - e.r) < 60) { const k = L.see * 0.8 / (m.t - e.t), c = x => Math.max(-0.35, Math.min(0.35, x)); e.ty += c(wrap(m.ty - m.ay - e.ty + e.ay) * k); e.tp += c((m.tp - m.ap - e.tp + e.ap) * k); }   // a person sees which way he is moving and leads him
    if ((this.think -= dt) <= 0) { this.think = L.every * (0.7 + Math.random() * 0.6); this.nx = this.nx * 0.85 + (Math.random() - 0.5) * L.off * 1.8; this.ny = this.ny * 0.85 + (Math.random() - 0.5) * L.off * 1.8; this.decide(e, p, B); if (A) { this.want.yaw -= e.ay; this.want.pitch -= e.ap; } }   // with a mouse he steers by what he sees: how far the mark is from the circle
    // hands
    const k = this.want; if (!k) return; if (this.by === 'touch') return this.thumbs(k, dt, L); this.key('ShiftLeft', k.thr > 0); this.key('KeyZ', k.thr < 0); this.key('Space', k.gun);
    if (this.by === 'mouse') { if (this.yaw == null) { this.yaw = s.yaw; this.pitch = 0; } const m = 2.6 * dt, dy = Math.max(-m, Math.min(m, wrap(k.yaw - this.yaw) * Math.min(1, dt * 7))), dp = Math.max(-m, Math.min(m, (k.pitch - this.pitch) * Math.min(1, dt * 7))), u = 0.0019 * (__save.sens || 1); this.yaw += dy; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dp)); const e = new MouseEvent('mousemove', {}); Object.defineProperty(e, 'movementX', { value: dy / u }); Object.defineProperty(e, 'movementY', { value: -dp / u * (__save.invert ? -1 : 1) }); dispatchEvent(e); }
    else { this.tapT = (this.tapT + dt) % 0.3; const on = v => Math.abs(v) > 0.85 || (Math.abs(v) > 0.12 && this.tapT < Math.abs(v) * 0.3); const x = on(k.x) ? Math.sign(k.x) : 0, y = on(k.y) ? Math.sign(k.y) : 0; this.key('KeyD', x > 0); this.key('KeyA', x < 0); this.key('ArrowDown', y > 0); this.key('ArrowUp', y < 0); }
  }
  // the two thumbs: window.__thumb is { x, y (down is plus), thr (null: nobody touches the slider) }, buttons are key codes
  thumbs(k, dt, L) {
    const T = window.__thumb, m = 6 * dt, held = Math.abs(k.x) + Math.abs(k.y) > 0.06; if (Math.random() < dt / 0.25) this.off = [(Math.random() - 0.5) * L.off * 22, (Math.random() - 0.5) * L.off * 22];
    const go = (v, w) => v + Math.max(-m, Math.min(m, w - v)); this.x = go(this.x, held ? k.x + this.off[0] : 0); this.y = go(this.y, held ? -k.y + this.off[1] : 0); const l = Math.max(1, Math.hypot(this.x, this.y)); T.x = this.x / l; T.y = this.y / l;
    const auto = window.__easy, slow = !auto && (k.thr > 0 ? T.set < 0.9 : T.set > 0.1), need = this.todo.find(c => c === 'KeyX') || (k.gun && !auto ? 'Space' : this.todo[0] || (slow ? 'thr' : 'Enter'));
    if (need !== this.at) { this.key('Space', false); this.at = need; this.away = (need === 'thr' ? 0.8 : 0.3) + L.every; } if ((this.away -= dt) > 0) return;
    this.key('Space', need === 'Space' && k.gun); const i = this.todo.indexOf(need); if (i >= 0) { this.todo.splice(i, 1); this.hit(need); this.away = 0.15; } if (need === 'thr') { T.set = T.thr = k.thr > 0 ? 1 : 0; this.away = 0.3; }
  }
  // Down to a runway or a deck by eye (window.__strip says where it lies): a person judges the slope a degree wrong, looks at the speed every second and a half, does what the line at the bottom tells him, and flares too early or too late.
  land(e, p) {
    const L = this.L, n = e.land, A = this.app ??= { slope: 0.061 + (Math.random() - 0.5) * 0.036, flare: 7 + Math.random() * 10, off: 0, look: 0, told: 0, thr: 0, in: false, away: 0 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sp = p.spec, want = sp.vStall * 1.3; const S = this.want = { yaw: e.yaw, pitch: 0, x: 0, y: 0, thr: 0, gun: false };
    this.key('KeyB', n.on); if (n.on) { S.thr = -1; S.yaw = n.way; const d = wrap(n.way - e.yaw) - Math.max(-0.1, Math.min(0.1, n.side / 300)); S.x = Math.abs(d) > 0.05 ? Math.max(-1, Math.min(1, d * 3)) : 0; return; }
    if (!A.auto && window.__landkey && (A.press = (A.press || 0) + L.every) > 3) { A.auto = true; this.tap('KeyL'); } if (A.auto) return;
    if (A.away > 0) A.away -= L.every; else if (A.in && n.left < -60 - (n.deck ? 0 : 900)) { A.away = 22; A.in = false; } const far = sp.power ? 4200 : 6500;
    if (!A.in && n.left > 1500 && Math.abs(n.side) < 120 + n.left * 0.25 && n.along > 0.5) A.in = true; let yaw, path, v = want;
    if (A.away > 0) { yaw = n.way; path = 0.12; v = want * 1.5; }
    else if (!A.in) { const g = n.at(far), d = Math.hypot(g.x - p.pos.x, g.z - p.pos.z); yaw = Math.atan2(g.x - p.pos.x, p.pos.z - g.z); path = Math.max(-0.12, Math.min(0.15, (g.y - p.pos.y) / Math.max(400, d))); v = want * 1.6; if (d < 900) A.in = true; }
    else { const g = n.at(n.left - Math.max(150, n.left * 0.4)); yaw = Math.atan2(g.x - p.pos.x, p.pos.z - g.z) + this.nx; const see = Math.atan2(n.h, Math.max(60, n.left)); path = n.h < A.flare && !n.deck ? -0.008 : see < A.slope * 0.8 ? Math.min(0, -see * 0.5) : -see * (1 + Math.max(0, see - A.slope)); path = Math.max(-0.2, path) + this.ny * 0.3; if (n.h < A.flare && !n.deck) v = 0; }
    if ((A.look -= L.every) <= 0) { A.look = 1.5 * (0.7 + Math.random() * 0.6); A.thr = n.v > v * 1.07 ? -1 : n.v < v * 0.97 ? 1 : 0; A.stop = 0.25 + Math.min(1.2, Math.abs(n.v / Math.max(v, 1) - 1) * 4); } if ((A.stop -= L.every) > 0 || (A.thr < 0 && n.v > v * 1.25)) S.thr = A.thr;
    if (e.agl < 600 || n.hint) { A.told += L.every; if (A.in && A.told > 1.5 && !n.down && (A.g = (A.g || 0) + L.every) > 0.6) { A.g = -3; this.tap('KeyG'); } if (A.in && A.told > 3 && !n.flaps && (A.f = (A.f || 0) + L.every) > 0.6) { A.f = -3; this.tap('KeyF'); } if (n.hint) this.key('KeyB', n.v > v * 1.15); }   // what the line says, and B only if it says so
    const dy = wrap(yaw - e.yaw), de = path - n.path; A.off = Math.max(-0.15, Math.min(0.2, A.off + de * L.every * 0.9)); S.yaw = yaw; S.pitch = path + (window.__glide ? 0 : A.off);   // the mouse: the little circle of the flight path is put where it should go
    S.x = Math.abs(dy) < 0.015 ? 0 : Math.max(-1, Math.min(1, dy * 2.6)); S.y = Math.abs(de) < 0.012 ? 0 : Math.max(-0.5, Math.min(0.5, de * 4 + path));
  }
  // Through a gate, or at a target on the ground: he puts the cross on it, lets go when it turns red, pulls out past it and comes round again.
  mark(e, p) {
    const L = this.L, m = e.mark, jet = p.spec.jet, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), A = this.run_ ??= { out: 0, t: 0 }; let yaw = m.y + this.nx, pitch = m.p + this.ny, thr = 1, gun = false;
    if (m.gate) { if (A.out > 0) { A.out -= L.every; yaw = e.yaw; pitch = 0.05; } else if (m.off > 1.2 && m.r < (jet ? 1800 : 700)) A.out = jet ? 5 : 4; if (m.off > 0.5 && m.r < (jet ? 3500 : 1400) && e.ias > p.spec.vStall * 1.8) thr = -1; }   // too close to get round to it: on a little, then back
    else { const up = jet ? 700 : 400, far = jet ? 4200 : 2200;
      if (A.out > 0) { A.out -= L.every; if (m.r > far * 1.15) A.out = 0; yaw = e.yaw; pitch = Math.max(-0.05, Math.min(0.3, (up - e.agl) / 900)); }
      else if (m.off > 1 && m.r < far * 0.6 || e.agl + e.up * 2.6 < 60) { A.out = 14; this.key('Space', false); yaw = e.yaw; pitch = 0.35; }
      else if (m.r > far) pitch = Math.max(-0.1, Math.min(0.2, (up - e.agl) / 900));
      else { const has = p.stores[p.weapon] > 0 && p.weapon !== 'aam'; if (has && m.cy != null && m.off < 0.5) { yaw = e.yaw + wrap(m.y - m.cy) + this.nx; if (p.weapon === 'rocket') pitch = e.pitch + m.p - m.cp + this.ny; else pitch = Math.max(-0.25, Math.min(0, (up * 0.6 - e.agl) / 900)); } gun = m.off < 0.03 * L.shoot && m.r < 1100 && p.ammo > 0;
        if (m.red && (A.t += L.every) > L.shot * 0.5) { this.tap('Enter'); A.t = -0.5; } else if (!m.red) A.t = Math.min(A.t, 0); } 
      if ((A.pick = (A.pick || 0) + L.every) > 1.2 && (p.weapon === 'aam' || !p.stores[p.weapon]) && (p.stores.rocket > 0 || p.stores.bomb > 0)) { A.pick = 0; this.tap('KeyR'); } }
    if (!m.gate && (A.out > 0 || m.r > (jet ? 2600 : 1500))) { const W = this.hills(e, p, yaw); if (W) { yaw = W; pitch = Math.max(pitch, 0.15); } }
    if (this.warn && this.t - this.warn > 0.3 && !m.gate) yaw = m.y + 1.2;
    if (e.agl < (jet ? 200 : 90) && e.up < 0 && (!m.gate || m.p > -0.02)) pitch = Math.max(pitch, 0.1);
    const dy = wrap(yaw - e.yaw), on = Math.abs(dy) < 0.02; this.want = { yaw, pitch, x: on ? 0 : Math.max(-1, Math.min(1, dy * 2.6)), y: Math.abs(pitch) < 0.02 ? 0 : Math.max(-1, Math.min(1, pitch / 0.95 + (Math.abs(dy) < 0.4 ? (pitch - e.pitch) * 0.8 : 0))), thr, gun };
  }
  // He sees a mountain eight seconds ahead of where he means to go, and goes round it on the lower side: the way, or 0.
  hills(e, p, yaw) {
    if (!window.__land) return 0; const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = Math.max(60, p.vel.length()), top = a => { let h = -1e9; for (let s = 1; s <= 8; s++) h = Math.max(h, window.__land(p.pos.x + Math.sin(a) * V * s, p.pos.z - Math.cos(a) * V * s) - V * s * 0.25); return h; };
    if (top(e.yaw + Math.max(-0.4, Math.min(0.4, wrap(yaw - e.yaw)))) <= p.pos.y - 60) return this.hill = 0; const l = top(e.yaw - 1), r = top(e.yaw + 1); this.hill = this.hill && Math.abs(l - r) < 150 ? this.hill : l < r ? -1 : 1; return e.yaw + this.hill * 1.1;
  }
  decide(e, p, B) {
    const L = this.L, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), jet = p.spec.jet, low = __mission().run?.has('low') ? (jet ? 850 : 460) : 1e9;
    if (e.warn && !this.warn) { this.warn = this.t; this.react = Math.random() < L.flare ? 0.2 + Math.random() * 0.5 : 9; } if (!e.warn) this.warn = 0;
    if (this.warn && this.t - this.warn > this.react) { this.tap('KeyX'); this.react += 0.3 + Math.random() * 0.4; }
    if (e.land && !window.__easy) return this.land(e, p);
    if (e.go) {   // a gate, a target on the ground or the runway: he pushes toward it until it is ahead and lets go
      const dy = wrap(e.gy + this.nx - e.yaw), dp = e.gp + this.ny, on = e.goff < (e.go === 'gate' ? 0.06 : 0.12); this.want = { yaw: e.gy, pitch: e.gp, x: on ? 0 : Math.max(-1, Math.min(1, dy * 2.6)), y: on || e.go !== 'gate' ? 0 : Math.max(-1, Math.min(1, dp / 0.95)), thr: 1, gun: false };
      if (e.ready && e.w !== 'aam' && (this.fireT = (this.fireT || 0) + L.every) > L.shot * 0.5) { this.tap('Enter'); this.fireT = -0.6; } return; }
    if (p.onGround || (e.agl < 60 && p.gearDown)) { const go = e.ias > p.spec.vStall * 1.2; this.want = { yaw: e.yaw, pitch: go ? 0.2 : 0, x: 0, y: go ? 0.25 : 0, thr: 1, gun: false }; return; }
    if (p.gearDown && (this.gearT = (this.gearT || 0) + L.every) > 1.5) { this.gearT = 0; this.tap('KeyG'); }
    if (e.mark) return this.mark(e, p);
    if (e.r == null) { this.tap('KeyT'); this.want = { yaw: e.yaw, pitch: 0.05, x: 0, y: 0, thr: 1, gun: false }; return; }
    if (this.L && !p.target?.spec?.bomber && B.aircraft.some(a => a.alive && a.team !== p.team && !a.waiting && a.spec.bomber) && (this.pickT = (this.pickT || 0) + L.every) > 1) { this.pickT = 0; this.tap('KeyT'); }   // bombers first, as he is told
    let ty = e.ty + this.nx, tp = e.tp + this.ny; if (e.r > 4000) tp = Math.max(-0.3, Math.min(0.35, tp));
    if (this.warn && this.t - this.warn > 0.3) ty = e.ty + 1.2 * (this.side ??= Math.random() < 0.5 ? 1 : -1); else this.side = null;
    const W = e.r > (jet ? 2600 : 1500) && this.hills(e, p, ty); if (W) { ty = W; tp = Math.max(tp, 0.15); }
    const floor = jet ? 260 : 130; if (e.agl < floor * 2 && e.up < 0) tp = Math.max(tp, 0); if (e.agl < floor || e.agl + e.up * 4 < 60) tp = 0.35; if (e.agl > low) tp = Math.min(tp, -0.1);
    const shut = this.wasR != null ? (this.wasR - e.r) / Math.max(0.02, e.t - this.wasT) : 0; this.wasR = e.r; this.wasT = e.t; if (shut > (jet ? 300 : 130) && e.r < shut * 1.3 && e.off < 0.4) tp += 0.3;                                                                // about to meet him: over the top
    if (e.off > 2 && (this.spun += L.every) > 6) { this.spun = 0; this.tap('KeyT'); } if (e.off < 1) this.spun = 0;   // cannot get round to him: the next one
    const dy = wrap(ty - e.yaw), dp = tp - 0;
    const gun = e.r < 900 && e.off < (0.035 * L.shoot) && p.ammo > 0;
    if (e.lock >= 1 && e.aam > 0 && e.w === 'aam' && e.r > 500) { this.lockT += L.every; if (this.lockT > L.shot && !B.missiles.some(m => m.owner === p && m.target === p.target)) { this.tap('Enter'); this.lockT = -1.5; } } else this.lockT = 0;
    const on = e.off < L.dead && !W && !this.warn && tp < e.tp + 0.2;   // on keys: the nose is on him, so he lets go, as the game tells him to
    this.want = { yaw: ty, pitch: tp, x: on ? 0 : Math.abs(dy) < L.dead ? dy * 4 : Math.max(-1, Math.min(1, dy * 2.6)), y: on ? 0 : Math.max(-1, Math.min(1, dp / 0.95 + (Math.abs(dy) < 0.4 ? (tp - e.pitch) * 0.8 : 0))), thr: e.off < 0.7 && e.r - Math.max(0, shut) * 4 < (p.target?.spec?.bomber ? 300 : jet ? 250 : 120) ? -1 : 1, gun };
  }
};
