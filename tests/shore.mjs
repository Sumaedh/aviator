// The coast: every rock stands in the ground or on the sea bed and none on a runway, a road or a ship's way; every boat has water under it wherever it goes, and keeps off the carrier, the targets at sea and the race gates.
import './relief.mjs';
import fs from 'fs';
import { terrainHeight as H, inland, HOME, CARRIER } from '../terrain.js';
import { WAYS, QUAY } from '../isles.js';
import { MOORED, UNDERWAY, round } from '../boats.js';
import { read } from '../shore.js';
import { EVENTS, SANDBOX, startMission } from '../missions.js';
import { Battle } from '../battle.js';
import { poles } from '../gates.js';
let bad = 0; const ok = (yes, what) => { console.log(yes ? 'ok  ' : 'BAD ', what); if (!yes) bad++; };

const f = fs.readFileSync(new URL('../assets/shore.bin', import.meta.url)), R = read(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)), N = R.n;
const TALL = [9.5, 9.6, 9.6, 1.6, 1.45, 1.3, 1.85, 0.93], WIDE = [92, 40, 86, 21, 2.4, 9, 2.5, 1.3];
let hang = 0, drown = 0, runway = 0, road = 0, quay = 0; for (let i = 0; i < N; i++) { const x = R.x[i], z = R.z[i], h = H(x, z), top = R.y[i] + TALL[R.kind[i]] * R.tall[i], r = WIDE[R.kind[i]] * R.s[i] / 2; let low = h, high = h; for (let a = 0; a < 8; a++) { const v = H(x + r * 0.84 * Math.cos(a * Math.PI / 4), z + r * 0.84 * Math.sin(a * Math.PI / 4)); low = Math.min(low, v); high = Math.max(high, v); }
  if (R.kind[i] > 2 && R.y[i] - (top - R.y[i]) * 0.5 > Math.max(high, -1.6) + 0.5) hang++; if (top < low && R.kind[i] > 2) drown++;   // below 1.6 m of water nobody sees what a boulder stands on
  if (Math.abs(x - HOME.x) < 60 + r && Math.abs(z - HOME.z) < HOME.halfLen + 200) runway++; if (x > QUAY.x - 200 && x < QUAY.x + 200 && Math.hypot(x + 7042, z + 7311) < 80) quay++; if (R.kind[i] > 3) for (const w of WAYS) if (Math.hypot(x - w.x, z - w.z) < (w.w || 6) / 2 + r * 0.6) { road++; break; } }
ok(N > 40000, `${N} rocks`); ok(hang < 20, `${hang} rocks hang in the air`); ok(drown < 200, `${drown} lie wholly under the ground`); ok(!runway, `${runway} on the runway`); ok(!road, `${road} on a road`); ok(!quay, `${quay} at the quay`);

const DEEP = { freighter: 13, trawler: 2.1, yacht: 2.8, yacht_sail: 2.8, launch: 1.4, dinghy: 0.7, tugboat: 1.5, buoy_red: 2.5, buoy_green: 2.5, buoy_bell: 2.5 }, HALF = { freighter: [99, 15], trawler: [9.3, 3], yacht: [6.1, 1.9], yacht_sail: [6.1, 1.9], launch: [3.5, 1.3], dinghy: [1.7, 0.7], tugboat: [15.5, 5] };
const under = (name, x, z, way) => { const [l, w] = HALF[name] || [1.5, 1.5]; let d = 1e9; for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-0.4, 0, 0.4]) d = Math.min(d, -H(x + Math.sin(way) * a * l + Math.cos(way) * b * w, z + Math.cos(way) * a * l - Math.sin(way) * b * w)); return d; };
const rocks = (name, x, z, more) => { const r = (HALF[name] || [1.5])[0] + more; for (let i = 0; i < N; i++) { const d = Math.hypot(R.x[i] - x, R.z[i] - z); if (d < r + WIDE[R.kind[i]] * R.s[i] * 0.4 && R.y[i] + TALL[R.kind[i]] * R.tall[i] > -DEEP[name]) return true; } return false; };
for (const [name, x, z, way = 0] of MOORED) { const d = under(name, x, z, way); if (d < DEEP[name] || rocks(name, x, z, 0)) ok(false, `${name} at ${x}, ${z}: ${d.toFixed(1)} m of water${rocks(name, x, z, 0) ? ', a rock beside it' : ''}`); }
ok(!bad, `${MOORED.length} at their moorings have the water they need`);
const sea = []; sea.push(['the carrier', CARRIER.x, CARRIER.z, 1500], ['the ship targets', 10000, -24000, 400], ['the ship targets', 3400, -28900, 400]);
const rounds = UNDERWAY.map(([name, speed, , , pts]) => [name, speed, round(pts)]);
for (const [name, speed, P] of rounds) { let least = 1e9, at = 0, close = '', bend = 0, stone = 0; for (let i = 0; i < P.n; i++) { const d = under(name, P.x[i], P.z[i], P.way[i]); if (d < least) { least = d; at = i; } bend = Math.max(bend, Math.abs(P.bend[i])); for (const [what, x, z, r] of sea) if (Math.hypot(P.x[i] - x, P.z[i] - z) < r + (HALF[name][1])) close = what; if (i % 4 === 0 && least < 25 && rocks(name, P.x[i], P.z[i], 0)) stone++; }
  ok(least > DEEP[name] && !close && !stone && bend * speed * speed < 3, `${name}, ${(P.long / 1000).toFixed(1)} km round: ${least.toFixed(0)} m of water at least (${P.x[at].toFixed(0)}, ${P.z[at].toFixed(0)}), tightest turn ${(1 / bend).toFixed(0)} m${close ? ', runs into ' + close : ''}${stone ? ', ' + stone + ' times onto a rock' : ''}`); }
let near = 0; for (let a = 0; a < rounds.length; a++) for (let b = 0; b < MOORED.length; b++) { const [n, , P] = rounds[a], [m, x, z] = MOORED[b]; for (let i = 0; i < P.n; i++) if (Math.hypot(P.x[i] - x, P.z[i] - z) < HALF[n][1] + (HALF[m] || [2])[0] + 4) { near++; console.log('    ', n, 'passes over', m, x, z); break; } } ok(!near, 'nobody under way runs over what lies at a mooring');
let hit = 0; for (let a = 0; a < UNDERWAY.length; a++) for (let b = a + 1; b < UNDERWAY.length; b++) { const [n, v, P] = rounds[a], [m, w, Q] = rounds[b], at = (p, s) => { s %= p.long; let lo = 0, hi = p.n; while (hi - lo > 1) { const q = (lo + hi) >> 1; if (p.s[q] <= s) lo = q; else hi = q; } return lo; }; for (let t = 0; t < 7200; t += 2) { const i = at(P, UNDERWAY[a][2] * P.long + t * v), j = at(Q, UNDERWAY[b][2] * Q.long + t * w); if (Math.hypot(P.x[i] - Q.x[j], P.z[i] - Q.z[j]) < HALF[n][0] + HALF[m][0]) { hit++; console.log('    ', n, a, 'meets', m, b, 'after', t, 's'); break; } } } ok(!hit, 'nobody meets anybody in the first two hours');

// Race gates: nothing stands on the runway or half in the surf, the way through is as wide as the gate says, and no boat's round goes through a winch or a cone.
let gates = 0, wet = 0, narrow = 0, onway = 0, inway = ''; for (const l of [...EVENTS.flatMap(e => e.levels), SANDBOX.circuit, SANDBOX.halcyon]) { const m = startMission(l, new Battle(), 'peregrine', {}); if (!m.gates.length) continue; const P = poles(m.gates, m.player.pos); gates += m.gates.length;
  for (const p of P) { const h = H(p.x, p.z); if (Math.abs(h) < 1.4) wet++; if (Math.abs(p.x - HOME.x) < 60 && Math.abs(p.z - HOME.z) < HOME.halfLen + 100) onway++; if (p.sea) for (const [name, , R] of rounds) for (let i = 0; i < R.n; i++) if (Math.hypot(R.x[i] - p.x, R.z[i] - p.z) < (name === 'freighter' ? 90 : 40)) { inway += ` ${name} at ${l.id}`; break; } }
  m.gates.forEach((g, i) => { if (g.r < 100) for (const [name, , R] of rounds) for (let k = 0; k < R.n; k++) if (Math.hypot(R.x[k] - g.x, R.z[k] - g.z) < 200) { inway += ` ${name} through ${l.id}`; break; } if (Math.hypot(P[i * 2].x - P[i * 2 + 1].x, P[i * 2].z - P[i * 2 + 1].z) < g.r * 1.35) narrow++; }); }
ok(gates > 40 && !wet, `${gates} race gates, ${wet} posts in the surf`); ok(!onway, `${onway} on the runway`); ok(!narrow, `${narrow} too narrow`); ok(!inway, `boats through them:${inway || ' none'}`);
console.log(bad ? bad + ' wrong' : 'all passed'); process.exit(bad ? 1 : 0);
