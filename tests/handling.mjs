// Mouse aim as a control loop: the aim point jumps away from the nose, and we time how the nose gets there and whether it stays.
// usage: node tests/handling.mjs [old]   ("old" flies with steer(), the stick-pusher the instructor replaced, for comparison)
import { Vector3 } from 'three';
import { SPECS, Aircraft, steer, aimAt, KT } from '../sim.js';
import { Battle } from '../battle.js';
const fly = process.argv[2] === 'old' ? (a, d) => steer(a, d, 1) : (a, d) => aimAt(a, d, DT), quiet = process.argv.includes('quiet');
const DT = 1 / 60, sea = { surface: () => ({ h: 0, kind: 'water' }) }, dir = new Vector3(), fw = new Vector3(), rt = new Vector3(), D = 180 / Math.PI;
export function run(key, kt, yawDeg, pitchDeg, T = 16) {
  const s = SPECS[key], a = new Aircraft(s, 0).place(0, 1500, 0, 0, kt / KT); a.input.throttle = 0.9;
  for (let i = 0; i < 180; i++) { dir.set(0, 0, -1); fly(a, dir); a.step(DT, sea); }
  const y = yawDeg / D, p = pitchDeg / D; dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  const e0 = Math.hypot(yawDeg, pitchDeg); let arrive = null, settle = 0, low = 1e9, turned = null, rebound = 0, gMax = 0, bank = 0, prev = 1e9; const tail = [];
  for (let i = 0; i < T * 60 && a.alive; i++) {
    fly(a, dir); a.step(DT, sea); a.forward(fw); const t = (i + 1) * DT, err = Math.acos(Math.min(1, fw.dot(dir))) * D;
    gMax = Math.max(gMax, a.g); bank = Math.max(bank, Math.abs(Math.asin(Math.max(-1, Math.min(1, rt.set(1, 0, 0).applyQuaternion(a.quat).y)))) * D);
    if (arrive == null && err < 1) arrive = t;                       // first time the nose is within a degree
    if (err > 0.5) settle = t;                                       // last time it was more than half a degree off
    if (turned == null && err < 0.5 * e0 && err > prev + 1e-7) turned = t; else if (turned != null) rebound = Math.max(rebound, err);   // how far it swings back out after first closing in
    if (t > T - 4) tail.push(err); prev = err; low = Math.min(low, err);
  }
  const mean = tail.reduce((x, v) => x + v, 0) / tail.length, wob = Math.sqrt(tail.reduce((x, v) => x + (v - mean) ** 2, 0) / tail.length);
  return { key, kt, yawDeg, pitchDeg, arrive, settle, rebound, mean, wob, gMax, bank, alive: a.alive };
}
if (process.argv[1].endsWith('handling.mjs')) {
const cases = [[3, 0], [10, 0], [0, 8], [0, -6], [30, 0], [20, 15], [90, 0], [170, 0]], rows = [];
for (const [k, kt] of [['peregrine', 420], ['condor', 420], ['swift', 220], ['marlin', 240]]) for (const [y, p] of cases) { const r = run(k, kt, y, p); rows.push(r);
  if (!quiet) console.log(`${k.padEnd(10)} ${String(kt).padStart(4)} kt  aim ${String(y).padStart(4)}°/${String(p).padStart(3)}°  within 1° at ${r.arrive == null ? ' never' : r.arrive.toFixed(2).padStart(5) + ' s'}  settled ${r.settle.toFixed(2).padStart(5)} s  swings back ${r.rebound.toFixed(1).padStart(4)}°  rests ${r.mean.toFixed(2)}° ±${r.wob.toFixed(2)}  peak ${r.gMax.toFixed(1)} g  bank ${r.bank.toFixed(0).padStart(2)}°${r.alive ? '' : '  CRASHED'}`); }
// What mouse aim has to do. Small moves: on the point inside a second, no swing back worth the name. Any move: it comes to rest on the point and stays alive.
const bad = rows.filter(r => !r.alive || r.mean > 0.15 || r.wob > 0.1 || (Math.hypot(r.yawDeg, r.pitchDeg) <= 10 && (r.settle > 3.0 || r.rebound > 1.0)) || (Math.hypot(r.yawDeg, r.pitchDeg) <= 30 && r.rebound > 2.5) || r.rebound > 5);
// A point below the nose, a degree or two to the side: the nose is pushed there with the wings near level, not by rolling onto a wing or its back.
for (const [k, kt] of [['peregrine', 600], ['condor', 600], ['swift', 220], ['marlin', 240]]) for (const [y, p] of [[1, -12], [2, -20], [-1, -26]]) { const r = run(k, kt, y, p); if (!quiet) console.log(`${k.padEnd(10)} pushed to a point ${-p} degrees down and ${y} to the side: banks ${r.bank.toFixed(0)} degrees`); if (r.bank > 45) bad.push(r); }
// Wind and rough air (the game's 'day' and 'storm' skies): the nose must stay on a point held dead ahead, and every aircraft must get off the runway across the wind.
const AIRS = { day: { x: 4.2, z: 1.8, gust: 0.28 }, storm: { x: 9, z: 4, gust: 1 } };
for (const [sky, limit] of [['day', 0.25], ['storm', 0.8]]) for (const [k, kt] of [['peregrine', 420], ['swift', 200]]) {
  const B = new Battle(); Object.assign(B.air, AIRS[sky]); const env = { surface: sea.surface, wind: B.env.wind }, a = new Aircraft(SPECS[k], 0).place(0, 300, 0, 0, kt / KT); a.input.throttle = 0.9; let sq = 0, n = 0;
  for (let i = 0; i < 30 * 60 && a.alive; i++) { B.time += DT; dir.set(0, 0, -1); fly(a, dir); a.step(DT, env); if (i > 300) { a.forward(fw); sq += Math.acos(Math.min(1, fw.dot(dir))) ** 2; n++; } }
  const rms = Math.sqrt(sq / n) * D; if (!quiet) console.log(`${k.padEnd(10)} holding a point in ${sky} air at 300 m: nose wanders ${rms.toFixed(2)}° rms`); if (!a.alive || rms > limit) bad.push({ key: k, yawDeg: sky, pitchDeg: 'air' }); }
for (const sky of ['day', 'storm']) for (const k of ['peregrine', 'condor', 'swift', 'marlin']) {
  const B = new Battle(); Object.assign(B.air, AIRS[sky]); const s = SPECS[k], env = { surface: () => ({ h: 0, kind: 'runway' }), wind: B.env.wind }, a = new Aircraft(s, 0).park(0, 0, 0, 0); let drift = 0, off = null;
  for (let i = 0; i < 45 * 60 && a.alive; i++) { B.time += DT; a.input.throttle = 1; a.input.pitch = a.onGround ? (a.ias > s.vStall * 1.2 ? 0.6 : 0) : a.agl < 150 ? 0.25 : 0; a.step(DT, env); if (a.onGround) drift = Math.max(drift, Math.abs(a.pos.x)); else off ??= i * DT; }
  if (!quiet) console.log(`${k.padEnd(10)} takeoff across the ${sky} wind: ${a.alive ? `airborne at ${off?.toFixed(1)} s, ${drift.toFixed(1)} m off the centreline` : 'WRECKED, ' + a.crashWhy}`); if (!a.alive || off == null || drift > 12) bad.push({ key: k, yawDeg: sky, pitchDeg: 'takeoff' }); }
if (process.argv[2] !== 'old') { if (bad.length) { console.log('FAILED:', bad.map(r => `${r.key} ${r.yawDeg}/${r.pitchDeg}`).join(', ')); process.exit(1); } console.log('all passed'); }
}
