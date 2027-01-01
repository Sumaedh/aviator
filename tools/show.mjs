// The flight of the cloud scene (show.js): two of the squadron's best, Sabre ahead and Pike behind, through the morning's cloud.
// It is flown here once, by the game's own physics, and written down 20 times a second; the game only plays it back.
//   node tools/show.mjs jet [assets/show/jet.bin]      (or prop)      without a file it only prints what happened, second by second
// Ways are laid in the cloud's own place (X, height, Z: where the pattern is, not where the wind has carried it), so a way stays in its cloud whenever it is flown.
// The sky is the one the scene sets: temperate, golden hour (SKY.x 0, SKY.z 0, cover 0.4), and the clock starts at 0: show.js pins SKY.late to that.
import { Vector3 } from 'three';
import { writeFileSync } from 'node:fs';
import { Battle } from '../battle.js';
import { aimAt } from '../sim.js';
import { SKY, cloudAt, veil } from '../cloud.js';

export const RATE = 20, ROW = 12;   // twenty rows a second for each of the two: place 3, attitude 4, throttle, reheat, g, aileron, elevator
const era = process.argv[2] === 'prop' ? 'prop' : 'jet', out = process.argv[3];
const FLIGHT = {
  jet: { keys: ['peregrine', 'condor'], v: 225, ahead: 650, over: 3480, lag: 5, start: [2100, 2620, -4200],
    lead: [[2350, 2700, -5000], [2950, 2800, -6000], [3250, 2900, -7000], [3000, 3000, -8000], [2000, 3100, -8650], [600, 3100, -8700], [-150, 3150, -9350], [750, 3100, -10050], [1900, 3050, -10350], [2300, 3450, -10500], [2700, 3800, -10900]],
    split: 9,                                        // from this point of her way on she is in the big cloud, and he loses her as the game's own rule says: hidden for 0.8 s
    lost: [[2600, 3000, -10900], [2800, 3050, -11600], [2300, 3050, -12200], [1200, 3050, -12100], [0, 3000, -11300], [-1500, 2900, -10000], [-4000, 2700, -7000]],
    secs: 80 },
  prop: { keys: ['swift', 'marlin'], v: 116, ahead: 380, over: 3400, lag: 8, start: [3330, 2860, -6500],   // propellers cannot climb over the tall part: they go in where the top is 200 m above them
    lead: [[3250, 2900, -7000], [3000, 3000, -8000], [2000, 3100, -8650], [600, 3120, -8700], [-150, 3160, -9350], [650, 3150, -10080], [1500, 3150, -10380], [2500, 3150, -10450], [2950, 3300, -10550], [3150, 3450, -10850], [3000, 3450, -11250]],
    split: 7, lost: [[2400, 3100, -10700], [2500, 3050, -11100], [2450, 3050, -11700], [2000, 3050, -12200], [1000, 3050, -12200], [0, 3000, -11500], [-1500, 2900, -10000], [-4000, 2700, -7000]], secs: 118 } }[era];

SKY.cover = 0.4; SKY.x = 0; SKY.z = 0; SKY.late = 0; SKY.t = 0;
let seed = 20270101; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // the same flight every time
const B = new Battle(); B.era = era;
const at = (w, t, o) => o.set(w[0] - 11 * t, w[1], w[2] - 5 * t);   // where a point of the pattern is now: the wind carries it west and north
const a = new Vector3(), b = new Vector3(), d = new Vector3();
const F = FLIGHT, head = Math.atan2(F.lead[0][0] - F.start[0], -(F.lead[0][2] - F.start[2]));
const sabre = B.addAircraft(F.keys[0], 0, { mode: 'player', name: 'Sabre' }), pike = B.addAircraft(F.keys[1], 0, { name: 'Pike' });
sabre.place(F.start[0], F.start[1], F.start[2], head, F.v); sabre.forward(d); pike.place(F.start[0] - d.x * F.v * F.lag / 4, F.start[1] - 15, F.start[2] - d.z * F.v * F.lag / 4, head, F.v);
for (const p of [sabre, pike]) { p.stores.aam = 0; p.spared = true; p.assist = true; }
const follow = (w, L, lag) => Object.assign(w.ai, { mode: 'fighter', leader: L, lag, at: 47, crumb: B.time, trail: Array.from({ length: 48 }, (_, i) => new Vector3().copy(L.pos).addScaledVector(L.vel, (i - 47) * 0.25)) });
follow(pike, sabre, F.lag);

const hold = (p, v) => { p.input.throttle = Math.min(1, Math.max(0.2, 0.62 + (v - p.vel.length()) * 0.03)); p.input.brake = 0; };
// Somebody flown along a way (its first point is where they start).
const way = (p, W, S, t, v) => { let u = 0, len = 0; for (;; S.i++) { at(W[S.i - 1], t, b); at(W[S.i], t, a).sub(b); len = a.length(); u = d.copy(p.pos).sub(b).dot(a) / len; if (u < len || S.i >= W.length - 1) break; }   // how far along this piece of the way
  let i = S.i, rest = Math.max(0, u) + F.ahead; for (; rest > len && i < W.length - 1; ) { rest -= len; i++; at(W[i - 1], t, b); len = at(W[i], t, a).sub(b).length(); }                                     // and the point that far ahead of there, round the corners: the nose goes to that, so corners are flown as curves
  aimAt(p, b.addScaledVector(a, rest / len).sub(p.pos).normalize(), 1 / 60); hold(p, v); return S.i >= W.length - 1 && u > len; };
// Somebody who has the other in front of them: nose a little ahead of where he is, speed by how far.
const chase = (p, q, far, k) => { d.copy(q.pos).sub(p.pos); const r = d.length(), lead = Math.min(1, r / 600) * 0.6; d.addScaledVector(q.vel, lead).addScaledVector(p.vel, -lead); aimAt(p, d.normalize(), 1 / 60); p.input.throttle = Math.min(1, Math.max(0.1, 0.62 + (q.vel.length() + Math.max(-40, Math.min(70, (r - far) * k)) - p.vel.length()) * 0.03)); p.input.brake = r < far * 0.7 ? 1 : 0; };

F.lead.unshift(F.start); const rows = [], S = { i: 1 }, P = { i: 1 }, log = []; let lost = -1, found = -1, blind = 0;
for (let n = 0; n < F.secs * 60; n++) { const t = n / 60; SKY.t = t;
  if (found < 0) { if (way(sabre, F.lead, S, t, F.v) || (lost >= 0 && sabre.pos.y > F.over)) found = t; } else chase(sabre, pike, era === 'jet' ? 300 : 150, era === 'jet' ? 0.25 : 0.12);
  if (lost < 0) { blind = S.i >= F.split && veil(sabre.pos, pike.pos) > 0.8 ? blind + 1 / 60 : 0; if (blind > 0.8) { lost = t; pike.ai.trail = null; pike.ai.mode = 'player'; F.lost.unshift([pike.pos.x + 11 * t, pike.pos.y, pike.pos.z + 5 * t]); } } else way(pike, F.lost, P, t, F.v * (era === 'jet' ? 0.96 : found >= 0 && t > found + 18 ? 1.14 : 0.86));   // a propeller fighter cannot shed the speed of her dive: once he knows she is there he opens the throttle, or she would slide past him
  B.step(1 / 60); B.events.length = 0;
  if (n % (60 / RATE) === 0) for (const p of [sabre, pike]) rows.push(p.pos.x, p.pos.y, p.pos.z, p.quat.x, p.quat.y, p.quat.z, p.quat.w, p.thr, p.ab, p.g, p.da || 0, p.de || 0);
  if (n % 60 === 0) { const c = p => cloudAt(p.pos.x, p.pos.y, p.pos.z), f = sabre.forward(a), off = b.copy(pike.pos).sub(sabre.pos), r = off.length(), bank = p => Math.round(Math.asin(Math.max(-1, Math.min(1, d.set(1, 0, 0).applyQuaternion(p.quat).y))) * -57.3);
    log.push(`${String(t).padStart(3)} S ${[sabre.pos.x + 11 * t, sabre.pos.y, sabre.pos.z + 5 * t].map(v => String(Math.round(v)).padStart(6)).join('')} ${Math.round(sabre.vel.length())} m/s ${sabre.g.toFixed(1).padStart(4)} g bank ${String(bank(sabre)).padStart(4)} ab ${sabre.ab.toFixed(1)} cloud ${c(sabre).toFixed(1)} way ${S.i} | P ${[pike.pos.x + 11 * t, pike.pos.y, pike.pos.z + 5 * t].map(v => String(Math.round(v)).padStart(6)).join('')} ${Math.round(pike.vel.length())} m/s ${pike.g.toFixed(1).padStart(4)} g bank ${String(bank(pike)).padStart(4)} cloud ${c(pike).toFixed(1)} way ${P.i} | apart ${String(Math.round(r)).padStart(4)} m, he is ${String(Math.round(Math.acos(Math.max(-1, Math.min(1, off.normalize().dot(f)))) * 57.3)).padStart(3)} deg off her nose, veil ${veil(sabre.pos, pike.pos).toFixed(1)}${!sabre.alive || !pike.alive ? ' DOWN' : ''}`); } }
console.log(era, 'lost at', lost.toFixed(1), 'found at', found.toFixed(1)); if (!process.env.QUIET) console.log(log.join('\n'));
if (out) { writeFileSync(out, Buffer.from(new Float32Array(rows).buffer)); console.log('wrote', out, rows.length * 4, 'bytes,', rows.length / ROW / 2 / RATE, 's'); }
