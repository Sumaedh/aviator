// Head-up display, drawn on a 2D canvas over the 3D view: flight data, gunsight, target boxes, radar, warnings.
import * as THREE from 'three';
import { KT, FT, G, clamp } from './sim.js';
import { terrainHeight } from './terrain.js';
import { leadDirection } from './battle.js';
import { marker } from './missions.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3();
const DROP = { kind: '', pos: null, vel: new THREE.Vector3() };   // what would fall if it were let go now
const WEAPON_NAME = { aam: 'Missile', rocket: 'Rocket', bomb: 'Bomb' };

const known = ac => ac.ace || ac.bot || ac.remote;   // shown by name and not by type: aces, and whoever is met online
export function createHud(canvas, camera, lens) {
  const toCam = new THREE.Quaternion(), names = [], clear = (a, b) => { for (let i = 0; i < names.length; i += 2) if (Math.abs(names[i] - a) < 62 * S && Math.abs(names[i + 1] - b) < 16 * S) return false; return true; }; let aside = 1;
  const x = canvas.getContext('2d'); let W = 1, H = 1, S = 1; const msgs = []; let mark = 0, dead = 0, shown = 0, said0 = 0, said1 = 0, under = 0, tall = 0;   // seconds left of the crosses that say a round has struck, and that he is done for; `under`: how far down the words at the top of a phone reached a frame ago
  function resize() { const r = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; x.setTransform(r, 0, 0, r, 0, 0); S = clamp(H / 900, 0.7, 1.4); for (const m of msgs) m.rows = null; }
  new ResizeObserver(resize).observe(canvas); resize();
  // World point to screen pixels, bent the same way the lens bends the picture. Returns null when behind the camera.
  function project(p, out) {
    v.copy(p).project(camera); if (v.z > 1 || v.z < -1) return null;
    let cx = v.x * 0.5, cy = v.y * 0.5; const k = lens.uDistort.value, sx = cx * (1 + k * 0.5), sy = cy * (1 + k * 0.5);
    for (let i = 0; i < 3; i++) { const r2 = cx * cx + cy * cy; cx = sx / (1 + k * r2); cy = sy / (1 + k * r2); }
    out.x = (0.5 + cx) * W; out.y = (0.5 - cy) * H; out.on = Math.abs(cx) < 0.5 && Math.abs(cy) < 0.5; return out;
  }
  const P = { x: 0, y: 0, on: false }, P2 = { x: 0, y: 0, on: false };
  const font = (px, weight = 600) => { x.font = `${weight >= 650 ? 700 : 400} ${Math.max(11, Math.round(px * S * 0.86))}px "B612 Mono", ui-monospace, Menlo, Consolas, monospace`; };   // B612 Mono: the face drawn for cockpit screens; wider than the old condensed type, so set smaller
  // Everything is drawn twice: a wide dark pass, then the light. It reads against snow and sun, and costs far less than a blurred canvas shadow.
  const SHADE = 'rgba(0, 14, 9, 0.66)';
  const ink = () => { const c = x.strokeStyle, l = x.lineWidth; x.strokeStyle = SHADE; x.lineWidth = l + 2.4; x.stroke(); x.strokeStyle = c; x.lineWidth = l; x.stroke(); };
  const text = (t, px, py, align = 'left') => { const c = x.strokeStyle, l = x.lineWidth; x.textAlign = align; x.strokeStyle = SHADE; x.lineWidth = 2.6; x.strokeText(t, px, py); x.strokeStyle = c; x.lineWidth = l; x.fillText(t, px, py); };
  const line = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); ink(); };
  const circle = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); ink(); };
  const glass = (px, py, w, h, a = 0.55) => { const c = x.fillStyle; x.fillStyle = `rgba(4, 16, 12, ${a})`; x.fillRect(px, py, w, h); x.fillStyle = c; };
  const boxed = (t, px, py, w, h) => { glass(px, py, w, h); x.strokeRect(px, py, w, h); text(t, px + w / 2, py + h * 0.5 + h * 0.27, 'center'); };   // h is about 1.5 times the figures' height
  const gauge = (px, py, w, h, share, n) => { glass(px, py, w, h, 0.4); const g = w / n; x.beginPath(); for (let i = 0; i < n; i++) if (share * n > i) x.rect(px + i * g, py, Math.min(1, share * n - i) * (g - 2), h); x.fill(); };   // a bar of n lit segments
  // A moving scale: value at the middle, in a box with a pointer; side -1 puts the figures to the left of the line, 1 to the right.
  function tape(px, cy, half, side, value, minor, major, k, unit) {
    x.save(); x.beginPath(); x.rect(side < 0 ? px - 90 * S : px - 2, cy - half, 90 * S + 2, 2 * half); x.clip();
    x.beginPath(); x.moveTo(px, cy - half); x.lineTo(px, cy + half); const lo = Math.max(0, Math.ceil((value - half / k) / minor)), hi = Math.floor((value + half / k) / minor);
    for (let i = lo; i <= hi; i++) { const y = cy + (value - i * minor) * k; x.moveTo(px, y); x.lineTo(px + side * (i * minor % major ? 6 : 11) * S, y); } ink();
    font(14); for (let i = Math.ceil(lo * minor / major); i * major <= hi * minor; i++) { const y = cy + (value - i * major) * k; if (Math.abs(y - cy) > 24 * S) text(String(i * major), px + side * 15 * S, y + 4 * S, side < 0 ? 'right' : 'left'); }
    x.restore(); font(25, 700); const w = 80 * S, h = 30 * S, bx = side < 0 ? px - 12 * S - w : px + 12 * S; boxed(String(Math.round(value)), bx, cy - h / 2, w, h); line(px + side * 12 * S, cy - 6 * S, px + side * 3 * S, cy, px + side * 12 * S, cy + 6 * S);
    font(13); text(unit, px + side * 4 * S, cy - half - 7 * S, side < 0 ? 'right' : 'left');
  }
  const say = (t, color = '#fff', life = 5) => { msgs.unshift({ t: String(t), color, life, rows: null }); msgs.length = Math.min(msgs.length, 5); };
  /** An arrow on a ring round the middle for something outside the picture. What lies behind is to the left or the right of you, never above or below: that is the way to turn. */
  const away = (pos, camera, ring, k) => { v.copy(pos).sub(camera.position).applyQuaternion(toCam.copy(camera.quaternion).invert()); if (Math.abs(v.x) > v.length() * 0.12 || v.z < 0) aside = v.x < 0 ? -1 : 1; if (v.z > 0) v.x = aside * Math.hypot(v.x, v.z); const a = Math.atan2(v.x, v.y), r = Math.min(W, H) * ring, ax = W / 2 + Math.sin(a) * r, ay = H / 2 - Math.cos(a) * r;
    x.save(); x.translate(ax, ay); x.rotate(a); x.beginPath(); x.moveTo(0, -12 * k); x.lineTo(8 * k, 8 * k); x.lineTo(-8 * k, 8 * k); x.closePath(); x.fill(); x.restore(); return [ax, ay]; };
  const wrap = (t, wide = Math.min(W - 48, 760 * S)) => { const rows = ['']; for (const word of t.split(' ')) { const long = rows.at(-1) + (rows.at(-1) && ' ') + word; if (rows.at(-1) && x.measureText(long).width > wide) rows.push(word); else rows[rows.length - 1] = long; } return rows; };
  let asked = '', askedRows = [];
  const even = (t, wide = Math.min(W - 48, 760 * S)) => { const n = wrap(t, wide).length; while (n > 1 && wide > 120 * S && wrap(t, wide * 0.94).length === n) wide *= 0.94; return wrap(t, wide); };   // as many lines, all about as long: no single word left over on the last one

  function draw(dt, st) {
    x.clearRect(0, 0, W, H);
    const { player: p, battle, mission, aimDir, view } = st; if (!p) return;
    const jet = !p.spec.power, col = st.color || (jet ? '#7df7a6' : '#ffd98a'), red = '#ff6b58', blue = '#7cc4ff';
    x.lineWidth = 1.6 * S; x.lineJoin = 'round'; x.strokeStyle = col; x.fillStyle = col;
    p.forward(f); const speed = p.vel.length(), T0 = p.target, far = T0?.alive && T0.spec && T0.pos.distanceTo(p.pos) < 1800 ? T0.pos.distanceTo(p.pos) : 1200;   // the gunsight is drawn as far off as the mark it is laid on: the camera sits above the aircraft, and two things at two distances only seem to meet

    if (p.alive) {
      // Horizon and pitch ladder (jets), where the nose points, where the aircraft is going, where the mouse asks it to go.
      if (jet) { x.globalAlpha = 0.6; const hd = Math.atan2(f.x, -f.z);
        for (let deg = -60; deg <= 60; deg += 10) { if (deg && (p.onGround || (st.easy && deg % 20))) continue; const e = deg * Math.PI / 180, half = (deg ? 0.085 : 0.2) / Math.cos(e);
          const a = project(v.set(Math.sin(hd - half) * Math.cos(e), Math.sin(e), -Math.cos(hd - half) * Math.cos(e)).multiplyScalar(5000).add(camera.position), P), b = a && project(w.set(Math.sin(hd + half) * Math.cos(e), Math.sin(e), -Math.cos(hd + half) * Math.cos(e)).multiplyScalar(5000).add(camera.position), P2);
          if (a && b && (a.on || b.on) && Math.min(a.y, b.y) > Math.max(72 * S, under + 12 * S) && (!said1 || Math.max(a.y, b.y) < said0 || Math.min(a.y, b.y) > said1) && Math.max(a.y, b.y) < H * (view === 'cockpit' ? 0.6 : st.easy ? 0.8 : 9)) { x.setLineDash(deg < 0 ? [6 * S, 5 * S] : []); const dx = b.x - a.x, dy = b.y - a.y, q = 0.32, e2 = deg ? Math.sign(deg) * 0.07 : 0, nx = -dy * e2, ny = dx * e2;   // a bar either side of a gap; the ends turn toward the horizon
            line(a.x + nx, a.y + ny, a.x, a.y, a.x + dx * q, a.y + dy * q); line(b.x - dx * q, b.y - dy * q, b.x, b.y, b.x + nx, b.y + ny); if (deg) { x.setLineDash([]); font(13); text(String(Math.abs(deg)), b.x + 7 * S, b.y + 5 * S); text(String(Math.abs(deg)), a.x - 7 * S, a.y + 5 * S, 'right'); } } }
        x.setLineDash([]); x.globalAlpha = 1;
        if (speed > 20 && project(w.copy(p.vel).multiplyScalar(1500 / speed).add(p.pos), P)) { circle(P.x, P.y, 7 * S); line(P.x - 18 * S, P.y, P.x - 7 * S, P.y); line(P.x + 7 * S, P.y, P.x + 18 * S, P.y); line(P.x, P.y - 7 * S, P.x, P.y - 13 * S); } }
      if (project(w.copy(f).multiplyScalar(far).add(p.pos), P)) { const s = 9 * S; line(P.x - s, P.y, P.x - s * 0.35, P.y); line(P.x + s * 0.35, P.y, P.x + s, P.y); line(P.x, P.y - s, P.x, P.y - s * 0.35); line(P.x, P.y + s * 0.35, P.x, P.y + s); if (!jet) circle(P.x, P.y, 26 * S); }
      const A = p.app; if (A?.at_ && A.say && !p.onGround && !p.ez?.auto && A.left > 300) { x.strokeStyle = A.final ? '#7dffb0' : '#ffe14a'; for (let m = Math.floor(Math.min(A.left - 250, 7000) / 700) * 700 + 250, n = 0; m > 200 && n < 6; m -= 700, n++) { const g = A.at_(m), r = 32, c = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { if (!project(w.set(g.x + i * r, g.y + p.spec.restY + j * r, g.z), P)) break; c.push(P.x, P.y); } if (c.length === 8) { x.globalAlpha = 0.95 - n * 0.13; line(...c, c[0], c[1]); } } x.globalAlpha = 1; x.strokeStyle = col; }   // the way down to the runway or the ship: fly through the squares
      if (st.mouseAim && project(w.copy(aimDir).multiplyScalar(far).add(p.pos), P)) { x.globalAlpha = 0.9; x.strokeStyle = '#fff'; circle(P.x, P.y, 13 * S); x.fillStyle = '#fff'; x.fillRect(P.x - 1, P.y - 1, 2, 2); x.strokeStyle = col; x.fillStyle = col; x.globalAlpha = 1; }
      // Bomb and rocket sight: where the weapon would land if released now.
      if (p.weapon !== 'aam' && p.stores[p.weapon] > 0 && !p.onGround) { Object.assign(DROP, { kind: p.weapon, pos: p.pos }).vel.copy(p.vel); DROP.vel.addScaledVector(p.weapon === 'rocket' ? f : w.set(0, -1, 0).applyQuaternion(p.quat), p.weapon === 'rocket' ? 25 : 4);
        const secs = battle.fall(DROP, v), on = p.assist && battle.under(v, p.weapon, p.team, secs);
        if (project(v, P)) { x.strokeStyle = x.fillStyle = on ? red : col; circle(P.x, P.y, 10 * S); line(P.x - 16 * S, P.y, P.x + 16 * S, P.y); line(P.x, P.y - 16 * S, P.x, P.y + 16 * S); if (on) { font(18, 700); text(p.weapon === 'bomb' ? 'DROP' : 'SHOOT', P.x, P.y + 36 * S, 'center'); } else if (p.ez?.tell && p.ez.wait > 0) { font(14, 700); x.fillStyle = '#ffd24a'; text(p.ez.next ? 'GOES ON THE NEXT PASS' : 'GOES BY ITSELF WHEN IT WILL HIT', P.x, P.y + 36 * S, 'center'); } x.strokeStyle = x.fillStyle = col; } }
    }
    // Your rounds are striking: four short strokes round the middle of the gunsight. Red and wide when it was the last one he needed.
    if ((mark > 0 || dead > 0) && p.alive && project(w.copy(f).multiplyScalar(far).add(p.pos), P)) { const k = dead > 0, t = k ? 1 - dead / 0.55 : 1 - mark / 0.16, r = (k ? 15 + 16 * t : 9 + 4 * t) * S, l = (k ? 15 : 8) * S; x.globalAlpha = 1 - t * t; x.strokeStyle = k ? red : '#fff'; x.lineWidth = (k ? 3.4 : 2.2) * S; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line(P.x + a * r, P.y + b * r, P.x + a * (r + l), P.y + b * (r + l)); x.globalAlpha = 1; x.lineWidth = 1.6 * S; }
    mark -= dt; dead -= dt;
    // Every aircraft and target in view.
    const tgt = p.target;
    for (const ac of battle.aircraft) { if (ac === p || !ac.alive) continue; const d = ac.pos.distanceTo(p.pos); if (d > 30000 || !project(ac.pos, P) || !P.on) continue;
      const foe = ac.team !== p.team, s = clamp(1400 / d, 0.5, 1) * 12 * S; x.strokeStyle = x.fillStyle = foe ? red : blue; x.globalAlpha = ac === tgt ? 1 : 0.8;
      if (ac === tgt && p.weapon === 'aam' && p.lock >= 1) continue; if (foe) line(P.x - s, P.y - s, P.x + s, P.y - s, P.x + s, P.y + s, P.x - s, P.y + s, P.x - s, P.y - s - 0.8 * S); else line(P.x - s, P.y + s * 0.6, P.x, P.y - s * 0.6, P.x + s, P.y + s * 0.6);
      if (ac !== tgt) { font(12); text(foe ? (known(ac) ? ac.name + ' ' : '') + (d / 1852).toFixed(1) : ac.name, P.x, P.y + s + 16 * S, 'center'); } }
    names.length = 0; if (tgt && !tgt.spec && project(tgt.pos, P) && P.on) names.push(P.x, P.y);   // where a name stands already: a second one over it and neither can be read
    for (const g of battle.ground) { if (!g.alive || g.team === p.team || g.parent || g.quiet) continue; const d = g.pos.distanceTo(p.pos); if (d > 16000 || !project(g.pos, P) || !P.on) continue;
      x.strokeStyle = x.fillStyle = g.tag ? red : '#ff9a4a'; x.globalAlpha = g === tgt ? 1 : 0.75; const s = 7 * S; line(P.x, P.y - s, P.x + s, P.y, P.x, P.y + s, P.x - s, P.y, P.x, P.y - s); if (d < 9000 && g !== tgt && !st.easy && clear(P.x, P.y)) { names.push(P.x, P.y); font(11); text(g.kind.toUpperCase(), P.x, P.y + s + 12 * S, 'center'); } }
    x.globalAlpha = 1;
    // Selected target: range, closing speed, where to aim the guns, missile lock.
    if (tgt && tgt.alive && p.alive) {
      const d = tgt.pos.distanceTo(p.pos), tv = tgt.vel || u.set(0, 0, 0), closure = -(w.copy(tv).sub(p.vel).dot(v.copy(tgt.pos).sub(p.pos)) / d);
      x.strokeStyle = x.fillStyle = red;
      if (project(tgt.pos, P) && P.on) { const s = 20 * S; if (!(p.weapon === 'aam' && p.lock >= 1)) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line(P.x + a * s, P.y + b * s * 0.5, P.x + a * s, P.y + b * s, P.x + a * s * 0.5, P.y + b * s);
        font(14, 700); const t = `${tgt.spec ? (known(tgt) ? tgt.name : tgt.spec.name) : tgt.kind.toUpperCase()}  ${(d / 1852).toFixed(1)} nm${st.easy ? '' : `  ${closure >= 0 ? '+' : ''}${(closure * KT).toFixed(0)} kt`}`, apart = Math.min(W * (W < 600 ? 0.27 : 0.22), 340 * S), room = apart - x.measureText(t).width / 2 - 8 * S, over = P.y - 50 * S > under;
        text(t, st.easy && room > 0 && Math.abs(P.x - W / 2) < apart ? clamp(P.x, W / 2 - room, W / 2 + room) : P.x, over ? P.y - 38 * S : Math.max(P.y + 74 * S, under + 16 * S), 'center');   // with thumbs on the glass: between the two scales, and never behind the words at the top
        if (tgt.spec) { x.fillRect(P.x - 20 * S, P.y + 26 * S, 40 * S * clamp(tgt.hp / tgt.spec.hp, 0, 1), 3 * S); }
        if (p.ez?.mute) { font(14, 700); x.fillStyle = '#ffd24a'; text('PUSH TOWARD HIM TO SHOOT', P.x, P.y + 52 * S, 'center'); } else if (p.ez?.tell && p.ez.wait > 0 && p.weapon === 'aam') { font(14, 700); x.fillStyle = '#ffd24a'; text('GOES WHEN LOCKED', P.x, P.y + 52 * S, 'center'); } else if (p.weapon === 'aam' && p.veil > 0.6 && p.lock < 1) { font(14, 700); x.fillStyle = '#ffd24a'; text('IN CLOUD: NO LOCK', P.x, P.y + 52 * S, 'center'); }
        if (p.weapon === 'aam' && p.lock > 0) { x.strokeStyle = p.lock >= 1 ? red : '#ffd24a'; const r = 30 * S; x.beginPath(); x.arc(P.x, P.y, r, -1.57, -1.57 + 6.283 * p.lock); ink(); if (p.lock >= 1) line(P.x, P.y - r, P.x + r, P.y, P.x, P.y + r, P.x - r, P.y, P.x, P.y - r); if (p.lock >= 1 && !battle.missiles.some(m => m.owner === p && m.target === tgt)) { font(18, 700); x.fillStyle = red; text('SHOOT', P.x, P.y + 52 * S, 'center'); } }
      } else { // off screen: an arrow on a ring round the centre
        const [ax, ay] = away(tgt.pos, camera, 0.36, S); font(12); text((d / 1852).toFixed(1), ax, ay + 24 * S, 'center'); }
      if (tgt.spec && d < 1800 && project((p.aimHelp ? battle.solve(p, w) : leadDirection(p.pos, p.vel, tgt.pos, tv, p.spec.gun.speed, w)).multiplyScalar(d).add(p.pos), P) && P.on) { const on = w.sub(p.pos).angleTo(f) < (p.aimHelp || 0) + tgt.spec.radius * 0.6 / d && d < 1100; x.strokeStyle = x.fillStyle = on ? red : '#ffe14a'; x.lineWidth = (on ? 3.2 : 2.2) * S; circle(P.x, P.y, 11 * S); x.fillRect(P.x - 1.5, P.y - 1.5, 3, 3); x.lineWidth = 1.6 * S; if (on && !st.easy) { font(18, 700); text('FIRE', P.x, P.y + 32 * S, 'center'); } }   // red: rounds fired now strike
    }
    // Next gate or landing spot.
    const mk = mission && marker(mission);
    if (mk) { v.set(mk.x, mk.y, mk.z); const d = v.distanceTo(p.pos); x.strokeStyle = x.fillStyle = '#ffe14a';
      if (project(v, P) && P.on) { const s = 12 * S; line(P.x, P.y - s, P.x + s, P.y, P.x, P.y + s, P.x - s, P.y, P.x, P.y - s); font(13); text(`${mk.label}  ${(d / 1852).toFixed(1)} nm`, P.x, P.y - 18 * S, 'center'); }
      else if (!p.onGround) away(mk, camera, 0.3, S * 0.85); }

    // Speed and height, on moving scales either side of the aim, where your eyes already are.
    x.strokeStyle = x.fillStyle = col; const lift = st.lift || 0, slim = W < 600, E = lift ? 0 : Math.max(0, (W - H * 16 / 9) / 2), L = 28 * S + E, Rr = W - 28 * S - E, Bm = H - 30 * S - H * (st.easy && !slim ? 0 : lift);   // lift: the share of the screen the on-screen controls take at the bottom, so the instruments sit above them, not under the thumbs; E: on a screen wider than 16 to 9 the corners come in to where they would be on one, so nothing sits out at the edge of a very wide screen
    // With the touch buttons up there is less room: shorter scales, and only what the buttons do not already say.
    const D = Math.min(W * (lift && !slim ? 0.22 : 0.27), 340 * S), cy = H * (!lift ? 0.46 : slim ? (1 - lift) * 0.56 : 0.36), half = (slim ? 80 : lift ? 62 : 122) * S, met = st.metric, row = (px, i, t, al) => text(t, px, cy + half + (20 + i * 19) * S, al);
    tape(W / 2 - D, cy, half, -1, p.ias * (met ? 3.6 : KT), met ? 20 : 10, met ? 100 : 50, (met ? 0.62 : 1.15) * S, met ? 'km/h' : 'kt'); tape(W / 2 + D, cy, half, 1, Math.max(0, p.pos.y * (met ? 1 : FT)), met ? 20 : 100, met ? 100 : 500, (met ? 0.5 : 0.13) * S, met ? 'm' : 'ft');
    font(15); let n = 0; if (jet && !st.easy) row(W / 2 - D, n++, `M ${p.mach.toFixed(2)}`, 'right'); if (!st.easy) row(W / 2 - D, n++, `G ${p.g.toFixed(1)}`, 'right'); if (!lift) row(W / 2 - D, n++, `AoA ${(p.ias > 25 ? p.alpha * 57.3 : 0).toFixed(0)}`, 'right');
    const vs = p.vel.y * (met ? 1 : FT * 60), low = p.agl < 1500; if (!lift || !low) row(W / 2 + D, 0, `VS ${vs < 0 ? '−' : '+'}${met ? Math.abs(vs).toFixed(0) : Math.round(Math.abs(vs) / 50) * 50}`); if (low) row(W / 2 + D, lift ? 0 : 1, `R ${Math.max(0, p.agl * (met ? 1 : FT)).toFixed(0)}`);   // R: height over what is below
    // Engine, and what is hanging out in the wind, bottom left.
    if (!lift) { const w1 = (slim ? 116 : 168) * S, thr = Math.min(p.thr, 0.9) / 0.9; font(14); text(p.urged && !slim ? 'Auto throttle' : 'Throttle', L, Bm - 17 * S); font(15, 700); text(jet && p.ab > 0 ? 'A/B' : Math.round(thr * 100) + '%', L + w1, Bm - 17 * S, 'right');
      gauge(L, Bm - 10 * S, w1 * (jet ? 0.8 : 1), 10 * S, thr, jet ? 12 : 15); if (jet) { x.fillStyle = '#ffab45'; gauge(L + w1 * 0.8 + 2, Bm - 10 * S, w1 * 0.2 - 2, 10 * S, p.ab, 3); x.fillStyle = col; } }
    font(13, 700); let tx = L; for (const [t, on] of [['GEAR', p.gearDown], ['FLAPS', p.flapsDown], ['BRAKE', p.input.brake], ['WIRE', p.trapped]]) if (on && !st.easy) { const w2 = (t.length * 9.6 + 12) * S; boxed(t, tx, Bm - (lift ? 20 : 58) * S, w2, 20 * S); tx += w2 + 6 * S; }
    // Weapons and damage, bottom right: a light for each round still on its rail, the one in hand in a box.
    const arms = ['aam', 'rocket', 'bomb'].filter(k => p.spec.stores[k]), hp = p.hp / p.spec.hp, w3 = (slim ? 160 : 190) * S, base = st.easy && slim ? H - 168 : Bm, Rw = !st.easy ? Rr : slim ? L + w3 : W / 2 + w3 / 2, X = Rw - w3; let y = base - 48 * S;   // easy thumbs leave the middle of the bottom free: what is left of the aircraft stands there, or above the stick on an upright phone
    const stock = (name, left, full, lit) => { x.globalAlpha = lit || !left ? 1 : 0.85; if (lit) { glass(X - 8 * S, y - 16 * S, w3 + 16 * S, 22 * S); x.strokeRect(X - 8 * S, y - 16 * S, w3 + 16 * S, 22 * S); } font(15, lit ? 700 : 400); if (!left) x.fillStyle = red; text(name, X, y); text(String(left), Rw, y, 'right');
      if (full <= 8) { x.beginPath(); for (let i = 0; i < left; i++) x.rect(Rw - (34 + i * 9) * S, y - 11 * S, 5 * S, 12 * S); x.fill(); } x.fillStyle = col; x.globalAlpha = 1; y -= 25 * S; };
    if (p.spec.flares && !lift) stock('Flares', p.flares, 99); for (const k of arms.reverse()) if (!lift || (k === p.weapon && !st.easy)) stock(WEAPON_NAME[k], p.stores[k], p.spec.stores[k], k === p.weapon); stock('Gun', p.ammo, 999);
    x.fillStyle = hp > 0.6 ? col : hp > 0.3 ? '#ffd24a' : red; font(14); text('Airframe', X, base - 17 * S); font(15, 700); text(Math.max(0, Math.round(hp * 100)) + '%', Rw, base - 17 * S, 'right'); gauge(X, base - 10 * S, w3, 10 * S, Math.max(0, hp), 15);
    // Heading tape, top centre, with the heading itself in a box under it.
    x.strokeStyle = x.fillStyle = col; const hdg = p.heading * 57.3; font(13); x.save(); x.beginPath(); x.rect(W / 2 - (slim ? 66 : 150) * S, 0, (slim ? 132 : 300) * S, 40 * S); x.clip(); x.beginPath(); const from = Math.floor(hdg / 5) * 5 - 40;
    for (let d = from; d <= hdg + 40; d += 5) { const px = W / 2 + (d - hdg) * 4.2 * S; x.moveTo(px, (d % 10 ? 28 : 24) * S); x.lineTo(px, 33 * S); } ink();
    for (let d = from + (from % 10 ? 5 : 0); d <= hdg + 40; d += 10) { const m = ((d % 360) + 360) % 360; text(m % 90 === 0 ? 'NESW'[m / 90] : String(m / 10).padStart(2, '0'), W / 2 + (d - hdg) * 4.2 * S, 19 * S, 'center'); }
    x.restore(); font(16, 700); boxed(String(Math.round(hdg + 360) % 360).padStart(3, '0'), W / 2 - 23 * S, 37 * S, 46 * S, 21 * S);
    // Radar, top right: you at the centre, nose up.
    const rr = (slim ? 46 : 66) * S, rx = Rr + (slim ? 14 : 0) * S - rr, ry = 26 * S + rr, range = 12000, hd = p.heading;
    x.fillStyle = 'rgba(4, 16, 12, 0.5)'; x.beginPath(); x.arc(rx, ry, rr, 0, 6.2832); x.fill(); x.fillStyle = x.strokeStyle = col; circle(rx, ry, rr); x.globalAlpha = 0.5; circle(rx, ry, rr / 2); x.beginPath(); for (let i = 0; i < 12; i++) { const a = i * 0.5236 - hd, q = i % 3 ? 0.93 : 0.86; x.moveTo(rx + Math.sin(a) * rr, ry - Math.cos(a) * rr); x.lineTo(rx + Math.sin(a) * rr * q, ry - Math.cos(a) * rr * q); } ink(); x.globalAlpha = 1; font(12, 700); text('N', rx - Math.sin(hd) * rr * 0.74, ry - Math.cos(hd) * rr * 0.74 + 4 * S, 'center');
    const blip = (pos, color, big, sq) => { const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, c = Math.cos(hd), s = Math.sin(hd); let bx = (dx * c + dz * s) / range, by = (-dx * s + dz * c) / range; const m = Math.hypot(bx, by); if (m > 1) { bx /= m; by /= m; } x.fillStyle = color; const z = (big ? 3.4 : 2.4) * S; sq ? x.fillRect(rx + bx * rr - z, ry + by * rr - z, 2 * z, 2 * z) : (x.beginPath(), x.arc(rx + bx * rr, ry + by * rr, z, 0, 6.2832), x.fill()); };
    for (const g of battle.ground) if (g.alive && g.team !== p.team && !g.parent) blip(g.pos, '#ff9a4a', g === tgt, true);
    for (const ac of battle.aircraft) if (ac.alive && ac !== p) blip(ac.pos, ac.team === p.team ? blue : red, ac === tgt);
    for (const m of battle.missiles) if (m.target === p) blip(m.pos, '#fff', false);
    if (mk) blip(mk, '#ffe14a', true, true);
    x.fillStyle = col; x.beginPath(); x.moveTo(rx, ry - 5 * S); x.lineTo(rx + 4 * S, ry + 4 * S); x.lineTo(rx - 4 * S, ry + 4 * S); x.fill();
    // Objectives, top left.
    if (mission && !st.more) { x.save(); if (slim) x.translate(-12 * S, 66 * S); else if (lift) x.translate(0, st.easy ? 74 - 34 * S : 38); font(17, 700); x.fillStyle = '#fff'; text(mission.def.title, L, 34 * S); font(15);
      let rows = 0; const room = slim ? W - L * 2 - 120 * S : lift ? W / 2 - D - 74 * S - L : 1e9;   // no longer than up to the speed scale, or the radar on an upright phone
      mission.objectives.forEach((o, i) => { if (o.type === 'fate' && i > mission.current) return; /* what he chooses between is not given away before it comes */ x.fillStyle = o.done ? col : i === mission.current ? '#fff' : 'rgba(255,255,255,0.62)'; for (const t of wrap(`${o.done ? '✓' : o.missed ? '✗' : i === mission.current ? '▸' : '·'} ${o.text}`, room)) text(t, L, (56 + rows++ * 20) * S); });
      tall = rows; let foes = 0, wing = 0; for (const a of battle.aircraft) if (a.alive) { if (a.team !== p.team) foes++; else if (a.ai.leader === p) wing++; } x.fillStyle = 'rgba(255,255,255,0.75)'; text(`Kills ${p.kills + (p.groundKills || 0)}${foes ? '   Bandits ' + foes : ''}${wing && !lift ? `   Wingmen ${wing}${{ attack: ': on your target', cover: ': covering you' }[p.order] || ''}` : ''}`, L, (60 + rows * 20) * S);
      const Q = st.score; if (Q && !mission.def.story) { const at = (88 + rows * 20) * S; font(23, 700); x.fillStyle = '#fff'; const told = Math.round(shown += (Q.points - shown) * Math.min(1, dt * 7)).toLocaleString('en'); text(told, L, at);   // the figure runs up to what you have
        if (Q.left > 0 && Q.chain > 1) { const px = L + x.measureText(told).width + 12 * S; x.fillStyle = x.strokeStyle = '#ffc24a'; font(17, 700); text('×' + +Q.chain.toFixed(1), px, at); gauge(L, at + 8 * S, 150 * S, 4 * S, Q.left / Q.span, 15); x.strokeStyle = col; } }
      x.restore(); }
    // Warnings, centre.
    const warn = []; if (p.alive) { if (p.threat > 0) warn.push(['MISSILE', red]); if (st.pullUp) warn.push(['PULL UP', red]); if (st.stall) warn.push(['STALL', '#ffd24a']); if (p.ice > 0.35) warn.push([p.ice > 0.7 ? 'ICED UP' : 'ICING', p.ice > 0.7 ? red : '#ffd24a']); if (p.g > p.spec.gMax - 0.3) warn.push(['MAX G', '#ffd24a']);
      if (!p.gearDown && p.agl < 150 && p.ias < p.spec.vStall * 1.6 && !p.onGround) warn.push(['GEAR', '#ffd24a']); if (p.gearDown && p.ias > p.spec.vStall * 3.2) warn.push(['GEAR DOWN', '#ffd24a']); }
    if (st.pullUp && p.alive && st.clock * 4 % 2 > 1) { x.strokeStyle = red; x.lineWidth = 4 * S; const q = 90 * S; line(W / 2 - q, cy - q, W / 2 + q, cy + q); line(W / 2 + q, cy - q, W / 2 - q, cy + q); x.lineWidth = 1.6 * S; }   // the big cross every fighter shows when the ground is next
    font(24, 700); warn.forEach(([t, c], i) => { if (c === red && Math.floor(st.clock * 4) % 2) return; x.fillStyle = x.strokeStyle = c; boxed(t, W / 2 - 84 * S, H * 0.64 + i * 37 * S, 168 * S, 32 * S); });
    // Radio messages. On a touch screen the radio's own box stands where they go, so they wait until it is gone (`wait`).
    font(16, 600); let my = slim ? (st.score && !mission?.def.story ? 190 : 162) * S + 20 * S * tall : Math.max(H * 0.16, 74 + 12 * S);
    said0 = my - 22 * S; const strip = rows => { for (const t of rows) { const w4 = x.measureText(t).width + 24 * S; glass(W / 2 - w4 / 2, my - 16 * S, w4, 22.5 * S, 0.45); text(t, W / 2, my, 'center'); my += 22 * S; } my += 5 * S; };
    const wide = lift && !slim ? W * 0.41 : undefined;   // between the two scales
    if (!st.wait) for (const [i, m] of msgs.entries()) { if (i && st.easy) { if (m.life < 7) m.life -= dt; continue; } m.life -= dt; if (m.life <= 0) continue; x.globalAlpha = clamp(m.life, 0, 1); x.fillStyle = m.color; strip(m.rows ||= even(m.t, wide)); } x.globalAlpha = 1; said1 = my > said0 + 30 * S ? my - 10 * S : 0;   // said0, said1: where messages stand, for the next frame's pitch ladder to keep clear of
    // What you have just done, in the open sky above the gunsight and under the messages: the newest line large, what came with it smaller.
    if (st.score?.pops.length) { let py = Math.max(H * 0.27, my + 12 * S, st.wait ? st.wait + 22 * S : 0); st.score.pops.forEach((q, i) => { if (i && (lift || slim)) return; const k = i ? 0 : Math.max(0, 1 - q.age * 7); x.globalAlpha = clamp((3 - q.age) * 2, 0, 1) * (i ? 0.7 : 1); x.fillStyle = x.strokeStyle = i ? '#fff' : q.big ? '#ffe14a' : '#fff'; font((i ? 15 : q.big ? 27 : 20) + k * 9, 700); text(mission?.def.story ? q.name : `${q.name}  +${q.n.toLocaleString('en')}`, W / 2, py, 'center'); py += (i ? 20 : 25) * S;
        if (q.extra.length && !i) { font(15); x.fillStyle = '#fff'; const e = q.extra.join(' · '); text(e[0].toUpperCase() + e.slice(1), W / 2, py - 3 * S, 'center'); py += 20 * S; } }); x.globalAlpha = 1; my = py; }
    const busy = st.easy && msgs[0]?.life > 0; under = st.wait || (lift && msgs[0]?.life > 0 ? my - 20 * S : 0);
    if (st.hint && !st.wait && !busy) { x.fillStyle = '#fff'; if (!lift) { font(18); my = H * 0.8; } const key = st.hint + W + lift; if (key !== asked) { asked = key; askedRows = even(st.hint, wide); } strip(askedRows); if (lift) under = my - 20 * S; }   // what to do next: low down, or under the messages where thumbs do not cover it
    while (msgs.length && msgs[msgs.length - 1].life <= 0) msgs.pop();
  }
  return { draw, say, hit(kill) { if (kill) dead = 0.55; else mark = 0.16; }, clear() { x.clearRect(0, 0, W, H); msgs.length = 0; mark = dead = shown = 0; } };
}
