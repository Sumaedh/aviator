// Head-up display, drawn on a 2D canvas over the 3D view: flight data, gunsight, target boxes, radar, warnings.
import * as THREE from 'three';
import { KT, FT, G, clamp } from './sim.js';
import { terrainHeight } from './terrain.js';
import { leadDirection } from './battle.js';
import { marker } from './missions.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3();
const WEAPON_NAME = { aam: 'MISSILE', rocket: 'ROCKET', bomb: 'BOMB' };

export function createHud(canvas, camera, lens) {
  const x = canvas.getContext('2d'); let W = 1, H = 1, S = 1; const msgs = [];
  function resize() { const r = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; x.setTransform(r, 0, 0, r, 0, 0); S = clamp(H / 900, 0.7, 1.4); }
  new ResizeObserver(resize).observe(canvas); resize();
  // World point to screen pixels, bent the same way the lens bends the picture. Returns null when behind the camera.
  function project(p, out) {
    v.copy(p).project(camera); if (v.z > 1 || v.z < -1) return null;
    let cx = v.x * 0.5, cy = v.y * 0.5; const k = lens.uDistort.value, sx = cx * (1 + k * 0.5), sy = cy * (1 + k * 0.5);
    for (let i = 0; i < 3; i++) { const r2 = cx * cx + cy * cy; cx = sx / (1 + k * r2); cy = sy / (1 + k * r2); }
    out.x = (0.5 + cx) * W; out.y = (0.5 - cy) * H; out.on = Math.abs(cx) < 0.5 && Math.abs(cy) < 0.5; return out;
  }
  const P = { x: 0, y: 0, on: false }, P2 = { x: 0, y: 0, on: false };
  const font = (px, weight = 600) => { x.font = `${weight >= 650 ? 700 : 400} ${Math.round(px * S * 0.82)}px "B612 Mono", ui-monospace, Menlo, Consolas, monospace`; };   // B612 Mono: the face drawn for cockpit screens; wider than the old condensed type, so set smaller
  const text = (t, px, py, align = 'left') => { x.textAlign = align; x.fillText(t, px, py); };
  const line = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  const circle = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.stroke(); };
  const say = (t, color = '#fff', life = 5) => { msgs.unshift({ t, color, life }); msgs.length = Math.min(msgs.length, 5); };

  function draw(dt, st) {
    x.clearRect(0, 0, W, H);
    const { player: p, battle, mission, aimDir, view } = st; if (!p) return;
    const jet = !p.spec.power, col = st.color || (jet ? '#6dff9a' : '#ffd98a'), red = '#ff5a4a', blue = '#7cc4ff';
    x.lineWidth = 1.6 * S; x.strokeStyle = col; x.fillStyle = col; x.shadowColor = 'rgba(0,0,0,0.75)'; x.shadowBlur = 4;
    p.forward(f); const speed = p.vel.length();

    if (p.alive) {
      // Horizon and pitch ladder (jets), where the nose points, where the aircraft is going, where the mouse asks it to go.
      if (jet) { x.globalAlpha = 0.55; const hd = Math.atan2(f.x, -f.z);
        for (let deg = -60; deg <= 60; deg += 10) { const e = deg * Math.PI / 180, half = deg ? 0.07 : 0.2;
          const a = project(v.set(Math.sin(hd - half) * Math.cos(e), Math.sin(e), -Math.cos(hd - half) * Math.cos(e)).multiplyScalar(5000).add(camera.position), P), b = a && project(w.set(Math.sin(hd + half) * Math.cos(e), Math.sin(e), -Math.cos(hd + half) * Math.cos(e)).multiplyScalar(5000).add(camera.position), P2);
          if (a && b && (a.on || b.on)) { x.setLineDash(deg < 0 ? [6 * S, 5 * S] : []); line(a.x, a.y, b.x, b.y); if (deg) { font(13); text(String(deg), b.x + 6, b.y + 4); } } }
        x.setLineDash([]); x.globalAlpha = 1;
        if (speed > 20 && project(w.copy(p.vel).multiplyScalar(1500 / speed).add(p.pos), P)) { circle(P.x, P.y, 7 * S); line(P.x - 18 * S, P.y, P.x - 7 * S, P.y); line(P.x + 7 * S, P.y, P.x + 18 * S, P.y); line(P.x, P.y - 7 * S, P.x, P.y - 13 * S); } }
      if (project(w.copy(f).multiplyScalar(1200).add(p.pos), P)) { const s = 9 * S; line(P.x - s, P.y, P.x - s * 0.35, P.y); line(P.x + s * 0.35, P.y, P.x + s, P.y); line(P.x, P.y - s, P.x, P.y - s * 0.35); line(P.x, P.y + s * 0.35, P.x, P.y + s); if (!jet) circle(P.x, P.y, 26 * S); }
      if (st.mouseAim && project(w.copy(aimDir).multiplyScalar(1200).add(p.pos), P)) { x.globalAlpha = 0.9; x.strokeStyle = '#fff'; circle(P.x, P.y, 13 * S); x.fillStyle = '#fff'; x.fillRect(P.x - 1, P.y - 1, 2, 2); x.strokeStyle = col; x.fillStyle = col; x.globalAlpha = 1; }
      // Bomb and rocket sight: where the weapon would land if released now.
      if (p.weapon !== 'aam' && p.stores[p.weapon] > 0 && !p.onGround) { v.copy(p.pos); w.copy(p.vel); if (p.weapon === 'rocket') w.addScaledVector(f, 260);
        for (let i = 0; i < 300; i++) { w.y -= G * 0.1; v.addScaledVector(w, 0.1); if (v.y < Math.max(0, terrainHeight(v.x, v.z))) break; }
        if (project(v, P)) { circle(P.x, P.y, 10 * S); line(P.x - 16 * S, P.y, P.x + 16 * S, P.y); line(P.x, P.y - 16 * S, P.x, P.y + 16 * S); } }
    }
    // Every aircraft and target in view.
    const tgt = p.target;
    for (const ac of battle.aircraft) { if (ac === p || !ac.alive) continue; const d = ac.pos.distanceTo(p.pos); if (d > 30000 || !project(ac.pos, P) || !P.on) continue;
      const foe = ac.team !== p.team, s = clamp(1400 / d, 0.5, 1) * 12 * S; x.strokeStyle = x.fillStyle = foe ? red : blue; x.globalAlpha = ac === tgt ? 1 : 0.8;
      if (foe) x.strokeRect(P.x - s, P.y - s, 2 * s, 2 * s); else line(P.x - s, P.y + s * 0.6, P.x, P.y - s * 0.6, P.x + s, P.y + s * 0.6);
      font(12); text(foe ? (d / 1852).toFixed(1) : ac.name, P.x, P.y + s + 13 * S, 'center'); }
    for (const g of battle.ground) { if (!g.alive || g.team === p.team || g.parent) continue; const d = g.pos.distanceTo(p.pos); if (d > 16000 || !project(g.pos, P) || !P.on) continue;
      x.strokeStyle = x.fillStyle = g.tag ? red : '#ff9a4a'; x.globalAlpha = g === tgt ? 1 : 0.75; const s = 7 * S; line(P.x, P.y - s, P.x + s, P.y, P.x, P.y + s, P.x - s, P.y, P.x, P.y - s); if (d < 9000) { font(11); text(g.kind.toUpperCase(), P.x, P.y + s + 12 * S, 'center'); } }
    x.globalAlpha = 1;
    // Selected target: range, closing speed, where to aim the guns, missile lock.
    if (tgt && tgt.alive && p.alive) {
      const d = tgt.pos.distanceTo(p.pos), tv = tgt.vel || u.set(0, 0, 0), closure = -(w.copy(tv).sub(p.vel).dot(v.copy(tgt.pos).sub(p.pos)) / d);
      x.strokeStyle = x.fillStyle = red;
      if (project(tgt.pos, P) && P.on) { const s = 20 * S; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line(P.x + a * s, P.y + b * s * 0.5, P.x + a * s, P.y + b * s, P.x + a * s * 0.5, P.y + b * s);
        font(14); text(`${tgt.spec ? tgt.spec.name : tgt.kind.toUpperCase()}  ${(d / 1852).toFixed(1)} NM  ${closure >= 0 ? '+' : ''}${(closure * KT).toFixed(0)} KT`, P.x, P.y - 28 * S, 'center');
        if (tgt.spec) { x.fillRect(P.x - 20 * S, P.y + 26 * S, 40 * S * clamp(tgt.hp / tgt.spec.hp, 0, 1), 3 * S); }
        if (p.weapon === 'aam' && p.lock > 0) { x.strokeStyle = p.lock >= 1 ? red : '#ffd24a'; const r = 30 * S; x.beginPath(); x.arc(P.x, P.y, r, -1.57, -1.57 + 6.283 * p.lock); x.stroke(); if (p.lock >= 1) { font(18, 700); x.fillStyle = red; text('SHOOT', P.x, P.y + 52 * S, 'center'); } }
      } else { // off screen: an arrow on a ring round the centre
        v.copy(tgt.pos).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()); const a = Math.atan2(v.x, v.y), r = Math.min(W, H) * 0.36, ax = W / 2 + Math.sin(a) * r, ay = H / 2 - Math.cos(a) * r;
        x.save(); x.translate(ax, ay); x.rotate(a); x.beginPath(); x.moveTo(0, -12 * S); x.lineTo(8 * S, 8 * S); x.lineTo(-8 * S, 8 * S); x.closePath(); x.fill(); x.restore(); font(12); text((d / 1852).toFixed(1), ax, ay + 24 * S, 'center'); }
      if (tgt.spec && d < 1800 && project(leadDirection(p.pos, p.vel, tgt.pos, tv, p.spec.gun.speed, w).multiplyScalar(d).add(p.pos), P) && P.on) { x.strokeStyle = '#ffe14a'; x.lineWidth = 2.2 * S; circle(P.x, P.y, 8 * S); x.lineWidth = 1.6 * S; }
    }
    // Next gate or landing spot.
    const mk = mission && marker(mission);
    if (mk) { v.set(mk.x, mk.y, mk.z); const d = v.distanceTo(p.pos); x.strokeStyle = x.fillStyle = '#ffe14a';
      if (project(v, P) && P.on) { const s = 12 * S; line(P.x, P.y - s, P.x + s, P.y, P.x, P.y + s, P.x - s, P.y, P.x, P.y - s); font(13); text(`${mk.label}  ${(d / 1852).toFixed(1)} NM`, P.x, P.y - 18 * S, 'center'); }
      else { v.sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()); const a = Math.atan2(v.x, v.y), r = Math.min(W, H) * 0.3; x.save(); x.translate(W / 2 + Math.sin(a) * r, H / 2 - Math.cos(a) * r); x.rotate(a); x.beginPath(); x.moveTo(0, -10 * S); x.lineTo(7 * S, 7 * S); x.lineTo(-7 * S, 7 * S); x.closePath(); x.fill(); x.restore(); } }

    // Flight data, bottom left: speed in knots and altitude in feet, large.
    x.strokeStyle = x.fillStyle = col; const L = 28 * S, Bm = H - 30 * S - H * (st.lift || 0);   // lift: the share of the screen the on-screen controls take at the bottom, so the instruments sit above them, not under the thumbs
    font(15); x.globalAlpha = 0.8; text(st.metric ? 'KM/H' : 'KTS', L, Bm - 62 * S); text(st.metric ? 'M' : 'FT', L + 150 * S, Bm - 62 * S); x.globalAlpha = 1;
    font(58, 700); text((p.ias * (st.metric ? 3.6 : KT)).toFixed(0), L, Bm - 8 * S); text((p.pos.y * (st.metric ? 1 : FT)).toFixed(0), L + 150 * S, Bm - 8 * S);
    font(15); text(`G ${p.g.toFixed(1)}    AOA ${(p.alpha * 57.3).toFixed(0)}°    ${jet ? 'M ' + p.mach.toFixed(2) : 'VS ' + (p.vel.y * FT * 60).toFixed(0)}    HDG ${String(Math.round(p.heading * 57.3) % 360).padStart(3, '0')}`, L, Bm + 14 * S);
    x.strokeRect(L, Bm - 112 * S, 150 * S, 9 * S); x.fillRect(L, Bm - 112 * S, 150 * S * Math.min(p.thr, 0.9) / 0.9 * (jet ? 0.82 : 1), 9 * S); if (jet && p.ab > 0) { x.fillStyle = '#ff9a3a'; x.fillRect(L + 150 * S * 0.82, Bm - 112 * S, 150 * S * 0.18 * p.ab, 9 * S); x.fillStyle = col; }
    font(12); text(jet && p.ab > 0 ? 'AFTERBURNER' : 'THROTTLE', L, Bm - 118 * S);
    const tags = [p.gearDown ? 'GEAR' : '', p.flapsDown ? 'FLAPS' : '', p.input.brake ? 'BRAKE' : '', p.trapped ? 'WIRE' : ''].filter(Boolean).join('  '); font(15, 700); text(tags, L + 170 * S, Bm - 104 * S);
    // Weapons and damage, bottom right.
    const Rr = W - 28 * S; font(18, 700); text(`GUN ${p.ammo}`, Rr, Bm - 54 * S, 'right');
    ['aam', 'rocket', 'bomb'].filter(k => p.spec.stores[k]).forEach((k, i) => { x.globalAlpha = k === p.weapon ? 1 : 0.45; text(`${k === p.weapon ? '▸ ' : ''}${WEAPON_NAME[k]} ${p.stores[k]}`, Rr, Bm - (30 - i * 22) * S, 'right'); }); x.globalAlpha = 1;
    if (p.spec.flares) { font(15); text(`FLARES ${p.flares}`, Rr, Bm - 78 * S, 'right'); }
    const hp = p.hp / p.spec.hp; x.fillStyle = hp > 0.6 ? col : hp > 0.3 ? '#ffd24a' : red; x.fillRect(Rr - 150 * S, Bm - 112 * S, 150 * S * hp, 9 * S); x.strokeStyle = x.fillStyle; x.strokeRect(Rr - 150 * S, Bm - 112 * S, 150 * S, 9 * S); font(12); text('AIRFRAME', Rr, Bm - 118 * S, 'right');
    // Heading tape, top centre.
    x.strokeStyle = x.fillStyle = col; const hdg = p.heading * 57.3; font(13); x.save(); x.beginPath(); x.rect(W / 2 - 170 * S, 0, 340 * S, 50 * S); x.clip();
    for (let d = Math.floor(hdg / 10) * 10 - 40; d <= hdg + 40; d += 10) { const px = W / 2 + (d - hdg) * 4.2 * S, n = ((d % 360) + 360) % 360; line(px, 30 * S, px, 38 * S); text(n % 90 === 0 ? 'NESW'[n / 90] : String(n / 10).padStart(2, '0'), px, 24 * S, 'center'); }
    x.restore(); line(W / 2, 40 * S, W / 2 - 5 * S, 48 * S, W / 2 + 5 * S, 48 * S, W / 2, 40 * S);
    // Radar, top right: you at the centre, nose up.
    const rr = 66 * S, rx = W - 28 * S - rr, ry = 26 * S + rr, range = 12000, hd = p.heading;
    x.globalAlpha = 0.35; x.fillStyle = '#04100a'; x.beginPath(); x.arc(rx, ry, rr, 0, 6.2832); x.fill(); x.globalAlpha = 0.6; x.strokeStyle = col; circle(rx, ry, rr); circle(rx, ry, rr / 2); line(rx, ry - rr, rx, ry + rr); line(rx - rr, ry, rx + rr, ry); x.globalAlpha = 1;
    const blip = (pos, color, big, sq) => { const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, c = Math.cos(hd), s = Math.sin(hd); let bx = (dx * c + dz * s) / range, by = (-dx * s + dz * c) / range; const m = Math.hypot(bx, by); if (m > 1) { bx /= m; by /= m; } x.fillStyle = color; const z = (big ? 3.4 : 2.4) * S; sq ? x.fillRect(rx + bx * rr - z, ry + by * rr - z, 2 * z, 2 * z) : (x.beginPath(), x.arc(rx + bx * rr, ry + by * rr, z, 0, 6.2832), x.fill()); };
    for (const g of battle.ground) if (g.alive && g.team !== p.team && !g.parent) blip(g.pos, '#ff9a4a', g === tgt, true);
    for (const ac of battle.aircraft) if (ac.alive && ac !== p) blip(ac.pos, ac.team === p.team ? blue : red, ac === tgt);
    for (const m of battle.missiles) if (m.target === p) blip(m.pos, '#fff', false);
    if (mk) blip(mk, '#ffe14a', true, true);
    x.fillStyle = col; x.beginPath(); x.moveTo(rx, ry - 5 * S); x.lineTo(rx + 4 * S, ry + 4 * S); x.lineTo(rx - 4 * S, ry + 4 * S); x.fill();
    // Objectives, top left.
    if (mission) { font(17, 700); x.fillStyle = '#fff'; text(mission.def.title.toUpperCase(), L, 34 * S); font(15);
      mission.objectives.forEach((o, i) => { x.fillStyle = o.done ? '#7dff9c' : i === mission.current ? '#fff' : 'rgba(255,255,255,0.5)'; text(`${o.done ? '✓' : i === mission.current ? '▸' : '·'} ${o.text}`, L, (56 + i * 20) * S); });
      const foes = battle.aircraft.filter(a => a.alive && a.team !== p.team).length; x.fillStyle = 'rgba(255,255,255,0.75)'; text(`${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}   KILLS ${p.kills + (p.groundKills || 0)}${foes ? '   BANDITS ' + foes : ''}`, L, (60 + mission.objectives.length * 20) * S); }
    // Warnings, centre.
    const warn = []; if (p.alive) { if (p.threat > 0) warn.push(['MISSILE', red]); if (st.pullUp) warn.push(['PULL UP', red]); if (st.stall) warn.push(['STALL', '#ffd24a']); if (p.g > p.spec.gMax - 0.3) warn.push(['MAX G', '#ffd24a']);
      if (!p.gearDown && p.agl < 150 && p.ias < p.spec.vStall * 1.6 && !p.onGround) warn.push(['GEAR', '#ffd24a']); if (p.gearDown && p.ias > p.spec.vStall * 3.2) warn.push(['GEAR DOWN', '#ffd24a']); }
    font(26, 700); warn.forEach(([t, c], i) => { if (Math.floor(st.clock * 4) % 2 || c !== red) { x.fillStyle = c; text(t, W / 2, H * 0.66 + i * 30 * S, 'center'); } });
    if (st.hint) { font(18, 600); x.fillStyle = '#fff'; text(st.hint, W / 2, H * 0.8, 'center'); }
    // Radio messages.
    font(16, 600); msgs.forEach((m, i) => { m.life -= dt; x.globalAlpha = clamp(m.life, 0, 1); x.fillStyle = m.color; text(m.t, W / 2, H * 0.16 + i * 22 * S, 'center'); }); x.globalAlpha = 1; while (msgs.length && msgs[msgs.length - 1].life <= 0) msgs.pop();
  }
  return { draw, say, clear() { x.clearRect(0, 0, W, H); msgs.length = 0; } };
}
