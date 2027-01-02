// Your flight, drawn on the map once it is over: where everybody flew, who went down where and by whom, and where you were hit. Record() listens while you fly; replay() draws it on the result card.
import { HOME, CARRIER, ENEMY_BASE, terrainHeight, wet } from './terrain.js';
const MOST = 800, COL = { me: '#86efb0', us: '#7cc4ff', them: '#ff5a48' }, WITH = { guns: ' with guns', missile: ' with a missile' }, UNIT = { aaa: 'a flak gun', sam: 'a missile site', truck: 'a truck', fuel: 'a fuel store', radar: 'a radar', hangar: 'a hangar', bunker: 'a bunker', ship: 'a ship', tunnel: 'the tunnel doors' };
// What the land looks like from above, by height: for this map and the one in the menu.
const LAND = { autumn: [122, 78, 40], winter: [150, 162, 176], spring: [78, 116, 52], desert: [142, 106, 66], tropic: [36, 98, 54] }, HIGH = { tropic: [30, 30, 20], winter: [70, 66, 60] };
export function shade(h, land) { if (h <= 0) return [10, 27, 34]; const g = LAND[land] || [58, 86, 60], r = HIGH[land] || [90, 60, 80], t = Math.min(h / 900, 1); return [g[0] + r[0] * t, g[1] + r[1] * t, g[2] + r[2] * t]; }

// What to do about it next time, from what hurt most.
const FROM = { gunner: 'You were hit by a bomber’s gunner', missile: 'You were hit by a missile', ground: 'You were hit from the ground', guns: 'You were hit by guns' };
const source = (by, how) => by?.spec?.bomber ? 'gunner' : !by?.spec ? 'ground' : how === 'missile' ? 'missile' : 'guns';
export function advice(rec, { why, battle }, touch) { const p = rec.me, key = (k, name) => touch ? `the ${name} button` : k, wing = battle.aircraft.some(a => a.alive && a.ai.leader === p) && p.order !== 'cover';
  if (/bombers/i.test(why)) return `Next time leave the fighters alone and go for the bombers.${wing ? ` Your wingmen can keep the fighters off you: press ${key('H', 'Wingmen')} twice for “cover me”.` : ''}`;
  if (p.alive || p.crashWhy) return ''; const most = Object.entries(rec.hurt).sort((a, b) => b[1] - a[1])[0]?.[0];
  return { gunner: p.spec.jet ? 'Most of it was a bomber’s gunners. They reach 650 m: fire missiles from farther away, and do not sit behind it.' : 'Most of it was a bomber’s gunners. None of them can fire downwards: come up at it from below.',
    missile: `Most of it was missiles. Drop flares (${key('X', 'Flare')}) the moment MISSILE LAUNCH shows, then turn hard. They also lose you in cloud.`, ground: 'Most of it came from the ground. Come in low, fire, and turn away at once: they need to see you for a few seconds.',
    guns: `Most of it was a fighter behind you. Turn hard and keep turning.${p.order !== 'cover' && battle.aircraft.some(a => a.ai.leader === p) ? ` Or press ${key('H', 'Wingmen')} twice: your wingmen cover you.` : ''}` }[most] || ''; }

export class Record {
  constructor(me) { this.me = me; this.t = 0; this.due = 0; this.gap = 1; this.tracks = []; this.marks = []; this.hurt = {}; this.now = new Map(); }
  side(ac) { return ac === this.me ? 'me' : ac.team === this.me.team ? 'us' : 'them'; }
  // Called once a rules step. A point a second; a long flight keeps every other one each time it has too many.
  step(battle, dt) {
    this.t += dt; if (this.t < this.due) return; this.due = this.t + this.gap;
    for (const ac of battle.aircraft) { const T = this.now.get(ac), p = ac.pos; if (!ac.alive) continue;
      const l = T && T.p.length; if (!l || Math.hypot(p.x - T.p[l - 3], p.z - T.p[l - 1]) > 1200 * this.gap) { const N = { side: this.side(ac), name: ac.name || ac.spec.name, p: [this.t, p.x, p.y, p.z] }; this.tracks.push(N); this.now.set(ac, N); }   // whoever is suddenly somewhere else is another one: the endless run uses its aircraft again
      else T.p.push(this.t, p.x, p.y, p.z); }
    if (this.t / this.gap > MOST) { this.gap *= 2; for (const T of this.tracks) T.p = T.p.filter((_, i) => (i >> 2) % 2 === 0 || i >= T.p.length - 4); }
  }
  note(e) { // what the battle tells: only what is worth a mark
    if (e.type === 'hit' || (e.type === 'kill' && e.victim === this.me && e.by)) { const k = source(e.by, e.how); this.hurt[k] = (this.hurt[k] || 0) + (e.n || 1); }
    const m = (side, pos, text) => this.marks.push({ t: this.t, side, x: pos.x, z: pos.z, text }), me = this.me, by = e.by === me ? 'You' : e.by?.name;
    if (e.type === 'kill') { const v = e.victim, T = this.now.get(v), foe = v.team !== me.team, n = v === me ? 'you' : v.name && !foe ? v.name : v.name && v.ace ? v.name : 'a ' + v.spec.name; if (T) T.p.push(this.t, v.pos.x, v.pos.y, v.pos.z);
      m(this.side(v), v.pos, by ? v === me ? `${/^(Bandit|Bomber)$/.test(by) ? 'A ' + by.toLowerCase() : by[0].toUpperCase() + by.slice(1)} shot you down${WITH[e.how] || ''}` : `${by} shot down ${n}${WITH[e.how] || ''}` : `${n[0].toUpperCase() + n.slice(1)} crashed`); }
    else if (e.type === 'groundkill' && by) m('them', e.g.pos, `${by} destroyed ${UNIT[e.g.kind] || 'a target'}`);
    else if (e.type === 'hit' && !(this.t - this.sore < 4)) { this.sore = this.t; m('hit', e.pos, FROM[source(e.by, e.how)]); }
    else if (e.type === 'served') m('me', me.pos, 'Repaired and armed');
  }
  get worth() { return this.t > 12 && this.tracks.some(T => T.side === 'me' && T.p.length > 32); }
}
// The square of land the flight took place over, in metres: yours, and whoever came within 9 km of it.
export function frame(rec, wide) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const take = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const T of rec.tracks) if (T.side === 'me') for (let i = 0; i < T.p.length; i += 4) take(T.p[i + 1], T.p[i + 3]);
  const a = [x0 - 9000, x1 + 9000, z0 - 9000, z1 + 9000]; for (const m of rec.marks) if (m.x > a[0] && m.x < a[1] && m.z > a[2] && m.z < a[3]) take(m.x, m.z);
  const w = Math.max((x1 - x0) * 1.16, (z1 - z0) * 1.16 * wide, 5000), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; return { x: cx - w / 2, z: cz - w / wide / 2, w, h: w / wide };
}
// Where somebody is at a time: [x, z, heading], or null before he came and after he went.
export function at(T, t) { const p = T.p, n = p.length / 4; if (t < p[0] || t > p[(n - 1) * 4] + 0.01) return null; let i = 0, j = n - 1; while (j - i > 1) { const k = i + j >> 1; if (p[k * 4] <= t) i = k; else j = k; }
  if (i === j) return [p[1], p[3], 0]; i *= 4; j *= 4; const k = Math.min(1, (t - p[i]) / (p[j] - p[i] || 1)), dx = p[j + 1] - p[i + 1], dz = p[j + 3] - p[i + 3]; return [p[i + 1] + dx * k, p[i + 3] + dz * k, Math.atan2(dx, -dz)]; }

const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// box: the element it is put into. Runs by itself until the box is hidden or emptied.
export function replay(box, rec, land) {
  box.innerHTML = '<canvas width="960" height="720" role="img" aria-label="Your flight from above"></canvas><div class="reel"><button class="chip" aria-label="Play the flight again">Play</button><input type="range" min="0" max="1000" value="0" aria-label="Moment of the flight"></div><p class="label"></p>';
  const cv = box.querySelector('canvas'), x = cv.getContext('2d'), [play, bar, say] = box.querySelectorAll('button, input, p'), W = cv.width, H = cv.height, F = frame(rec, W / H), X = a => (a - F.x) / F.w * W, Y = a => (a - F.z) / F.h * H, end = rec.t, pace = end / Math.min(24, Math.max(9, end / 10));
  const gw = 240, gh = 180, bg = document.createElement('canvas'); bg.width = gw; bg.height = gh; const B = bg.getContext('2d'), row = B.createImageData(gw, 1); let j = 0, t = 0, last = 0, on = true;
  const ground = n => { for (; n-- && j < gh; j++) { for (let i = 0; i < gw; i++) { const x = F.x + (i + 0.5) / gw * F.w, z = F.z + (j + 0.5) / gh * F.h; row.data.set([...shade(wet(x, z, F.w / gw / 2) ? 0 : terrainHeight(x, z), land), 255], i * 4); } B.putImageData(row, 0, j); } };   // a few lines a picture: the heights of the whole map at once would hold the page for 0.2 s
  const text = (s, a, b, col) => { x.font = '700 20px "B612 Mono", monospace'; x.lineWidth = 5; x.strokeStyle = 'rgba(4, 12, 12, .8)'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };
  const draw = () => {
    x.imageSmoothingEnabled = true; x.fillStyle = '#0a1b22'; x.fillRect(0, 0, W, H); x.globalAlpha = 0.72; x.drawImage(bg, 0, 0, W, H); x.globalAlpha = 1;
    const km = F.w > 30000 ? 10000 : F.w > 12000 ? 5000 : 1000; x.strokeStyle = 'rgba(134, 239, 176, .14)'; x.lineWidth = 1.5; x.beginPath(); for (let a = Math.ceil(F.x / km) * km; a < F.x + F.w; a += km) { x.moveTo(X(a), 0); x.lineTo(X(a), H); } for (let a = Math.ceil(F.z / km) * km; a < F.z + F.h; a += km) { x.moveTo(0, Y(a)); x.lineTo(W, Y(a)); } x.stroke();
    text(`N ↑   ${km / 1000} km a square`, 16, H - 16, 'rgba(134, 239, 176, .8)');
    for (const [p, n] of [[HOME, 'Home'], [CARRIER, 'Carrier'], [ENEMY_BASE, 'Their base']]) { const a = X(p.x), b = Y(p.z); if (a > 0 && a < W - 60 && b > 20 && b < H) { x.fillStyle = '#fff'; x.fillRect(a - 5, b - 5, 10, 10); text(n, a + 12, b + 7, '#e9f2ee'); } }
    x.lineJoin = 'round'; for (const side of ['them', 'us', 'me']) for (const T of rec.tracks) if (T.side === side && T.p[0] <= t) { const p = T.p, h = at(T, t); x.strokeStyle = COL[side];
      for (const [since, alpha, width] of [[0, side === 'me' ? 0.75 : 0.3, side === 'me' ? 3.5 : 2], [t - 15, 1, side === 'me' ? 5 : 3]]) { x.globalAlpha = alpha; x.lineWidth = width; x.beginPath(); let pen = false; for (let i = 0; i < p.length && p[i] <= t; i += 4) if (p[i] >= since) { pen ? x.lineTo(X(p[i + 1]), Y(p[i + 3])) : x.moveTo(X(p[i + 1]), Y(p[i + 3])); pen = true; } if (h && pen) x.lineTo(X(h[0]), Y(h[1])); x.stroke(); }
      x.globalAlpha = 1; if (h) { const s = side === 'me' ? 1.5 : 1; x.save(); x.translate(X(h[0]), Y(h[1])); x.rotate(h[2]); x.scale(s, s); x.fillStyle = COL[side]; x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.fill(); x.restore(); } }
    for (const m of rec.marks) if (m.t <= t) { const a = X(m.x), b = Y(m.z), r = m.side === 'hit' ? 6 : 10; x.lineWidth = 7; x.strokeStyle = 'rgba(4, 12, 12, .75)'; for (let k = 0; k < 2; k++) { x.beginPath(); if (m.text === 'Repaired and armed') { x.moveTo(a - r, b); x.lineTo(a + r, b); x.moveTo(a, b - r); x.lineTo(a, b + r); } else { x.moveTo(a - r, b - r); x.lineTo(a + r, b + r); x.moveTo(a + r, b - r); x.lineTo(a - r, b + r); } x.stroke(); x.lineWidth = 3.5; x.strokeStyle = m.side === 'hit' ? '#ffb238' : COL[m.side]; } }
    const m = rec.marks.findLast(m => m.t <= t && (t - m.t < 2.2 * pace || t >= end)); say.textContent = m ? `${clock(m.t)}  ${m.text}` : clock(t); bar.value = t / end * 1000; play.textContent = on ? 'Pause' : 'Play';
  };
  const tick = now => { if (!cv.isConnected || !box.offsetParent) { on = false; return; } const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; const building = j < gh; ground(12); if (on) { t += dt * pace; if (t >= end) { t = end; on = false; } } draw(); if (on || building) requestAnimationFrame(tick); else last = 0; };
  const go = () => { if (!last) requestAnimationFrame(tick); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { t = end; on = false; }
  play.onclick = () => { if (on) on = false; else { if (t >= end) t = 0; on = true; go(); } draw(); }; bar.oninput = () => { on = false; t = bar.value / 1000 * end; draw(); go(); }; requestAnimationFrame(tick);
}
