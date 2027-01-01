// Halcyon, the temple hill: the land lies under every floor and every step and never below the foot of a wall, stairs meet their terraces, temples and fires stand on something. Reads the relief picture.
import './relief.mjs';
import { Vector3 } from 'three';
import { terrainHeight as H } from '../terrain.js';
import { Battle } from '../battle.js';
import { SANDBOX, startMission, updateMission } from '../missions.js';
import { aimAt } from '../sim.js';
import { X, Z, PADS, FLIGHTS, TEMPLES, ROUND, FIRES, REST, LANDING, PIER, floor, kept, bare } from '../halcyon.js';

let bad = 0; const ok = (name, good, what) => { console.log(good ? 'ok  ' : 'BAD ', name, what); if (!good) bad++; };
let gap = [1e9], drop = [-1e9];
const see = (u, v, wall) => { const d = floor(u, v) - H(X + u, Z + v); if (d < gap[0]) gap = [d, u, v]; if (wall && d - wall > drop[0]) drop = [d - wall, u, v]; };
const DEEP = { quay: 9, first: 12, market: 14, upper: 15, summit: 17 }, STAIR = [11, 13, 13, 15];   // how far down the walls go: the same numbers are in tools/halcyon.py
for (const [k, [a, b, c, d]] of Object.entries(PADS)) for (let u = a; u < b - 1; u++) for (let v = c; v <= d; v++) see(u, v, (u === a || v === c || v === d) && DEEP[k]);   // the uphill metre is a wall with the hill behind it
FLIGHTS.forEach(([a, b, c, w], i) => { for (let u = a; u <= b; u += 0.5) for (let v = c - w; v <= c + w; v++) see(u, v, Math.abs(v - c) === w && STAIR[i]); });
ok('the land is under the floors and the stairs', gap[0] > 0.05, `nearest ${gap[0].toFixed(2)} m at ${gap[1]}, ${gap[2]}`);
ok('no wall ends above the ground', drop[0] < 0, `least depth left ${(-drop[0]).toFixed(1)} m at ${drop[1]}, ${drop[2]}`);
const level = Object.values(PADS).map(p => p[4]); ok('stairs meet their terraces', FLIGHTS.every(([, , , , lo, hi], i) => lo === level[i] && hi === level[i + 1]) && FLIGHTS.every(([a, b, c, w], i) => Object.values(PADS)[i][1] === a && Object.values(PADS)[i + 1][0] === b && Math.abs(floor(b - 0.01, c) - level[i + 1]) < 0.05), '');
ok('nobody meets a step taller than a stair', FLIGHTS.every(([a, b, c]) => { for (let u = a; u < b - 0.25; u += 0.25) if (floor(u + 0.25, c) - floor(u, c) > 0.25) return false; return true; }), REST.join(' ') + ` landings of ${LANDING} m`);
ok('temples stand on their terraces', TEMPLES.every(([name, u, v, h]) => { const [w, d] = name === 'hal_great' ? [28, 15.5] : [12, 7]; return [-1, 1].every(i => [-1, 1].every(j => floor(u + i * w, v + j * d) === h)); }), '');
ok('fires burn on the piers', FIRES.length === 16 && FIRES.every(([u, v, h]) => Math.abs(floor(u, FLIGHTS.find(f => Math.abs(v - f[2]) < f[3] + 1)[2]) + PIER + 0.28 - h) < 0.05), FIRES.length + ' of them');
ok('the round wall stands at the corner', Math.hypot(Math.max(PADS.summit[0] - ROUND[0], 0), Math.max(PADS.summit[2] - ROUND[1], 0)) < ROUND[2], '');
ok('what is kept clear is where the hill is', kept(X + 20, Z) && !kept(X + 20, Z + 60, 5) && bare(X + 200, Z) === 1 && bare(X + 200, Z + 400) === 0, '');
// The race past it: a pilot who aims at the next gate and keeps 45 m over what lies ahead, no faster than the bends allow, gets round in every aircraft, over the temples and not into them.
const d = new Vector3(), h = new Vector3(), top = (x, z) => Math.max(0, H(x, z), floor(x - X, z - Z) || 0) + (kept(x, z, 4) ? 18 : 0);
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) { const B = new Battle(), m = startMission(SANDBOX.halcyon, B, key, {}), p = m.player; let t = 0, low = 1e9, at = '';
  for (; t < 400 && m.status === 'running'; t += 1 / 60) { const g = m.gates[m.gate]; if (g) { d.set(g.x - p.pos.x, 0, g.z - p.pos.z); const far = d.length(), V = p.vel.length(); d.normalize(); let need = -1; for (let s = 0; s < Math.min(far, V * 7); s += 40) need = Math.max(need, (top(p.pos.x + d.x * s, p.pos.z + d.z * s) + 45 - p.pos.y) / Math.max(s, V * 1.2)); d.y = Math.max(need, (g.y - p.pos.y) / Math.max(far, V)); d.y = Math.max(-0.4, Math.min(0.7, d.y)); d.normalize(); }
    p.input.throttle = p.vel.length() > (p.spec.jet ? 210 : 130) ? 0.3 : 1;
    aimAt(p, B.late(p, d) ? B.haul(p, h, d) : d, 1 / 60); B.step(1 / 60); updateMission(m, 1 / 60); B.events.length = 0; const over = p.pos.y - top(p.pos.x, p.pos.z); if (over < low) { low = over; at = `${(p.pos.x - X) | 0}, ${(p.pos.z - Z) | 0}`; } }
  ok(`${key} flies the race`, m.status === 'won' && low > 8, `${m.status} at gate ${m.gate} of ${m.gates.length} after ${t.toFixed(0)} s, never nearer than ${low.toFixed(0)} m to ground or stone (at ${at})`); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
