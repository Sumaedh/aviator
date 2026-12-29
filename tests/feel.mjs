// How the aircraft feels under the hand, as numbers. Assisted (fly): a held turn must settle into a steady, level, coordinated turn and roll out cleanly when let go.
// Hands-on (stick straight to the fly-by-wire): a roll must stop where the stick is centred, a pull must not skid. usage: node tests/feel.mjs [aircraft] (one aircraft prints its trace)
import { Vector3, Quaternion } from 'three';
import { SPECS, Aircraft, flyBank as fly, KT } from '../sim.js';
const DT = 1 / 60, D = 180 / Math.PI, sea = { surface: () => ({ h: 0, kind: 'water' }) }, up = new Vector3(), qi = new Quaternion(), only = process.argv[2], bad = [];
const bank = a => { up.set(0, 1, 0).applyQuaternion(qi.copy(a.quat).invert()); return Math.atan2(-up.x, up.y) * D; }, path = a => Math.asin(a.vel.y / a.vel.length()) * D;
function held(key, k) { // hold right for 6 s, let go for 5, then ask for a 15 degree climb for 6
  const s = SPECS[key], a = new Aircraft(s, 0).place(0, 2000, 0, 0, s.vStall * k); a.input.throttle = 0.85; let kb = 0, flips = 0, slip = 0, prevP = 0, y0 = 0, yLo = 1e9, yHi = -1e9; const B = [], rows = [];
  for (let i = 0; i < 20 * 60 && a.alive; i++) { const t = i * DT, on = t > 1 && t < 7 ? 1 : 0; kb += (on - kb) * Math.min(1, DT * (on ? 6 : 12)); fly(a, kb, t > 12 ? 15 / D : 0, DT); a.step(DT, sea);
    const b = bank(a), p = a.omega.z * D; if (t > 1.2 && t < 12 && Math.sign(p) !== Math.sign(prevP) && Math.abs(p - prevP) > 0.5 && Math.abs(p) > 3) flips++; prevP = p; if (t < 12) slip = Math.max(slip, Math.abs(a.beta) * D);
    if (t < 1) y0 = a.pos.y; if (t > 1 && t < 12) { yLo = Math.min(yLo, a.pos.y); yHi = Math.max(yHi, a.pos.y); } B.push(b); if (only && i % 15 === 0) rows.push(`${t.toFixed(2).padStart(6)} bank ${b.toFixed(1).padStart(6)}  roll rate ${(-p).toFixed(0).padStart(5)}  g ${a.g.toFixed(2)}  slip ${(a.beta * D).toFixed(1).padStart(5)}  path ${path(a).toFixed(1).padStart(5)}  alt ${a.pos.y.toFixed(0)}  ${(a.ias * KT).toFixed(0)} kt`); }
  const at = t => B[Math.round(t * 60)], steady = B.slice(4 * 60, 7 * 60), mean = steady.reduce((x, v) => x + v, 0) / steady.length, wob = Math.max(...steady.slice(30, -30).map((v, i) => Math.abs(v - (steady[i] + steady[i + 60]) / 2))),   // wob: how far the bank strays from its own half-second trend (a slow change with speed is not a wobble)
    top = Math.max(...B.slice(60, 3.5 * 60)), back = Math.min(...B.slice(7 * 60, 12 * 60));
  const r = { key, k, alive: a.alive, flips, slip, mean, wob, over: top - at(3.5),   // how far the bank goes past where it is a moment after the roll-in (the turn's own bank drifts slowly with speed)
    back, level: Math.abs(at(10)), drop: y0 - yLo, rise: yHi - y0, climb: path(a) };
  if (only) console.log(rows.join('\n'));
  console.log(`${key.padEnd(10)} at ${k} x stall: turn settles at ${mean.toFixed(0)}° of bank (wanders ${wob.toFixed(1)}°, overshoot ${r.over.toFixed(1)}°), slip up to ${slip.toFixed(1)}°, ${flips} roll reversals, height ${(-r.drop).toFixed(0)}/+${r.rise.toFixed(0)} m, rolls out to ${r.level.toFixed(1)}° (swings ${(-back).toFixed(1)}° past), then climbs at ${r.climb.toFixed(1)}°`);
  if (!a.alive || flips > 2 || slip > 4 || wob > 1.5 || r.over > 4 || mean < 20 || back < -4 || r.level > 2 || r.drop > 60 || r.rise > 60 || Math.abs(r.climb - 15) > 2.5) bad.push(`${key} held turn at ${k}`);
}
function stick(key) { // hands-on: full roll for 0.6 s then centred; later half a pull held
  const s = SPECS[key], a = new Aircraft(s, 0).place(0, 2000, 0, 0, s.vStall * 2.4); a.input.throttle = 0.85; let slip = 0, b1 = 0, b2 = 0, g = 0;
  for (let i = 0; i < 9 * 60 && a.alive; i++) { const t = i * DT; a.input.roll = t > 1 && t < 1.6 ? 1 : 0; a.input.pitch = t > 4 ? 0.5 : 0; a.input.yaw = 0; a.step(DT, sea); slip = Math.max(slip, Math.abs(a.beta) * D); if (i === 150) b1 = bank(a); if (i === 239) b2 = bank(a); if (t > 6) g = Math.max(g, a.g); }
  console.log(`${key.padEnd(10)} hands-on: 0.6 s of full stick rolls to ${b1.toFixed(0)}°, which drifts ${(b2 - b1).toFixed(1)}° in the next 1.5 s; half a pull gives ${g.toFixed(1)} g; slip up to ${slip.toFixed(1)}°`);
  if (!a.alive || Math.abs(b1) < 15 || Math.abs(b2 - b1) > 4 || slip > 4 || g < 2) bad.push(`${key} hands-on`);
}
function over(key) { // climb at 35 degrees, then centre and ask for a full turn at once: it must not push to negative g to come down, and the turn must still be a turn
  const s = SPECS[key], a = new Aircraft(s, 0).place(0, 2000, 0, 0, s.vStall * 3); a.input.throttle = 1; let g = 9, h0 = 0;
  for (let i = 0; i < 8 * 60 && a.alive; i++) { const t = i * DT; fly(a, t > 4 ? 1 : 0, t > 4 ? 0 : 0.6, DT); a.step(DT, sea); if (i === 240) h0 = a.heading; if (t > 4) g = Math.min(g, a.g); }
  const turned = ((a.heading - h0 + 9.4248) % 6.2832 - 3.1416) * D; console.log(`${key.padEnd(10)} from a 35° climb, stick over: lowest g ${g.toFixed(2)}, turned ${turned.toFixed(0)}° in 4 s, path now ${path(a).toFixed(0)}°`);
  if (!a.alive || g < 0 || turned < 25) bad.push(`${key} turn out of a climb`);
}
for (const key of only ? [only] : ['peregrine', 'condor', 'swift', 'marlin']) { for (const k of [1.5, 2.6, 4]) held(key, k); stick(key); over(key); }
if (bad.length) { console.log('FAILED:', bad.join(', ')); process.exit(1); } console.log('all passed');
