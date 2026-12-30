// Flight model checks: every aircraft must trim, turn, take off, land, launch from and trap on the carrier.
// Prints a table; exits 1 if a hard requirement fails. Run: node tests/flight.mjs
import { Vector3 } from 'three';
import { SPECS, Aircraft, steer, KT, G } from '../sim.js';
import { CARRIER as C, surface } from '../terrain.js';
const runway = { surface: () => ({ h: 0, kind: 'runway' }) }, sea = { surface: () => ({ h: 0, kind: 'water' }) };
const deck = { surface };   // the ship as the game has it: her deck's outline, her catapult, the lie of her landing strip
const DT = 1 / 60, keys = ['peregrine', 'condor', 'swift', 'marlin'], fail = [], dir = new Vector3();
const run = (a, env, secs, each) => { for (let i = 0; i < secs * 60 && a.alive; i++) { each && each(i * DT); a.step(DT, env); } };
const need = (ok, what) => { if (!ok) fail.push(what); return ok ? '' : '  <-- FAIL'; };
const bank = a => Math.asin(Math.max(-1, Math.min(1, new Vector3(1, 0, 0).applyQuaternion(a.quat).y)));
console.log('aircraft   mass kg  stall kt  CLmax  stall AoA  sits at');
for (const k of [...keys, 'jetBomber', 'propBomber']) { const s = SPECS[k]; console.log(k.padEnd(10), String(s.mass).padStart(6), (s.vStall * KT).toFixed(0).padStart(8), s.clMax.toFixed(2).padStart(7), (s.alphaStall * 57.3).toFixed(1).padStart(8) + '°', (s.groundPitch * 57.3).toFixed(1).padStart(7) + '°'); }

console.log('\nhands off, 60 s at cruise: must hold height, heading and wings level');
for (const k of [...keys, 'jetBomber', 'propBomber']) { const s = SPECS[k], a = new Aircraft(s, 0).place(0, 3000, 0, 0, s.vStall * 2.2); a.input.throttle = 0.7; run(a, sea, 60);
  console.log(k.padEnd(10), 'height', a.pos.y.toFixed(0), 'speed', (a.ias * KT).toFixed(0), 'kt  heading', (a.heading * 57.3).toFixed(1), 'bank', (bank(a) * 57.3).toFixed(1), 'slip', (a.beta * 57.3).toFixed(2), 'climb', a.vel.y.toFixed(1), need(a.alive && Math.abs(a.pos.y - 3000) < 400 && Math.abs(bank(a)) < 0.1 && Math.abs(a.vel.y) < 5, k + ' cruise')); }

console.log('\ntop speed, full power, level');
for (const [k, alt] of [['peregrine', 100], ['peregrine', 11000], ['condor', 100], ['condor', 11000], ['swift', 100], ['swift', 6000], ['marlin', 100], ['marlin', 6500]]) { const s = SPECS[k], a = new Aircraft(s, 0).place(0, alt, 0, 0, s.vStall * 3); a.input.throttle = 1;
  run(a, sea, 240, () => { dir.set(0, Math.max(-0.2, Math.min(0.2, (alt - a.pos.y) / 600)), -1).normalize(); steer(a, dir, 1); });
  console.log(k.padEnd(10), String(alt).padStart(6), 'm ', (a.vel.length() * KT).toFixed(0).padStart(5), 'kt true  Mach', a.mach.toFixed(2), need(a.alive, k + ' top speed')); }

console.log('\nhardest sustained turn at 1500 m, full power (after 25 s)   and   full-stick roll rate at 2.5 x stall speed');
for (const k of keys) { const s = SPECS[k], a = new Aircraft(s, 0).place(0, 1500, 0, 0, s.vStall * 2.6); a.input.throttle = 1; let h0 = 0, t0 = 0, turned = 0, last = 0;
  run(a, sea, 40, t => { const h = a.heading; dir.set(Math.sin(h + 1.3), (1500 - a.pos.y) / 500, -Math.cos(h + 1.3)).normalize(); steer(a, dir, 1); if (t > 25) { if (!t0) { t0 = t; last = h; } let dh = h - last; if (dh < -3) dh += 6.283; if (dh > 3) dh -= 6.283; turned += dh; last = h; } });
  const b = new Aircraft(s, 0).place(0, 3000, 0, 0, s.vStall * 2.5); b.input.throttle = 0.8; let peak = 0; run(b, sea, 2.5, () => { b.input.roll = 1; peak = Math.max(peak, -b.omega.z); });
  console.log(k.padEnd(10), (turned / 15 * 57.3).toFixed(1).padStart(5), '°/s at', (a.ias * KT).toFixed(0), 'kt', a.g.toFixed(1), 'g   roll', (peak * 57.3).toFixed(0), '°/s', need(a.alive && turned / 15 > 0.15 && peak > 1, k + ' turn/roll')); }

console.log('\ntakeoff from the runway by the book: full power, ease back at 1.2 x stall speed');
for (const k of keys) { const s = SPECS[k], a = new Aircraft(s, 0).park(0, 0, 0, 0); let off = 0, dist = 0, maxDrift = 0;
  run(a, runway, 70, t => { a.input.throttle = 1; a.input.pitch = a.onGround ? (a.ias > s.vStall * 1.2 ? 0.6 : 0) : a.agl < 150 ? 0.25 : 0; if (!off && !a.onGround && a.agl > 3 + s.restY) { off = t; dist = -a.pos.z; } if (a.onGround) maxDrift = Math.max(maxDrift, Math.abs(a.pos.x)); if (a.pos.y > 60) a.gearDown = false; });
  console.log(k.padEnd(10), 'airborne at', off.toFixed(1), 's after', dist.toFixed(0), 'm, drift on the runway', maxDrift.toFixed(1), 'm, at 70 s height', a.pos.y.toFixed(0), 'm', a.alive ? '' : a.crashWhy, need(a.alive && off > 0 && dist < 1900 && maxDrift < 15 && a.pos.y > 100, k + ' takeoff')); }

console.log('\nlanding: over the threshold at 1.25 x stall, gear and flaps down, then brakes. Largest sink rate the gear takes.');
for (const k of keys) { const s = SPECS[k]; let worst = 0, roll = 0, why = '';
  for (let sink = 1; sink <= 9; sink += 0.5) { const a = new Aircraft(s, 0); a.gearDown = true; a.gear = 1; a.flapsDown = true; a.flaps = 1; const v = s.vStall * 1.25; a.place(0, s.restY + 2.5, 0, 0, v, -Math.asin(sink / v)); a.input.throttle = 0;
    run(a, runway, 60, () => { a.input.pitch = a.onGround ? 0 : Math.max(-0.4, Math.min(0.4, (-sink - a.vel.y) * 0.15)); a.input.brake = a.onGround ? 1 : 0; });
    if (a.alive && a.vel.length() < 1) { worst = sink; if (sink === 2) roll = -a.pos.z; } else { why = a.crashWhy || 'still rolling'; break; } }
  console.log(k.padEnd(10), 'takes up to', worst.toFixed(1), 'm/s (then:', why + '), stops in', roll.toFixed(0), 'm from a 2 m/s touchdown', need(worst >= s.sinkLimit - 0.6 && roll > 0 && roll < 1500, k + ' landing')); }

console.log('\ncarrier: catapult launch, then a trap at 1.2 x stall with 3.5 m/s sink');
for (const k of keys) { const s = SPECS[k], a = new Aircraft(s, 0).park(C.x + C.cat[0], C.deck, C.z + C.cat[1], C.cat[2]); a.cat = true; let low = 99;
  run(a, deck, 25, t => { a.input.throttle = 1; a.input.pitch = a.onGround ? 0 : 0.3; if (!a.onGround) low = Math.min(low, a.pos.y); });
  const b = new Aircraft(s, 0); b.gearDown = true; b.gear = 1; b.flapsDown = true; b.flaps = 1; const v = s.vStall * 1.2; b.place(C.x + C.strip(130), C.deck + s.restY + 2, C.z + 130, -Math.atan(0.155), v, -Math.asin(3.5 / v)); b.input.throttle = 0.3; let wire = false;
  run(b, deck, 12, () => { wire = wire || b.trapped; b.input.pitch = b.onGround ? 0 : Math.max(-0.4, Math.min(0.4, (-3.5 - b.vel.y) * 0.15)); if (b.onGround) b.input.throttle = 0; });
  console.log(k.padEnd(10), 'launch: lowest', low.toFixed(1), 'm, height after 25 s', a.pos.y.toFixed(0), 'm', a.alive ? '' : a.crashWhy, '| trap: wire', wire, 'stopped', (b.vel.length() < 1), 'at z', (b.pos.z - C.z).toFixed(0), b.alive ? '' : b.crashWhy, need(a.alive && a.pos.y > 60 && b.alive && wire && b.vel.length() < 1 && b.pos.z - C.z > -80, k + ' carrier')); }

console.log('\nRealistic mode, Swift: stick hard back with full rudder at low speed must spin; centring and opposite rudder must recover');
{ const s = SPECS.swift, a = new Aircraft(s, 0).place(0, 3000, 0, 0, s.vStall * 1.15); a.realistic = true; a.assist = false; a.input.throttle = 0.2; let maxA = 0, turns = 0;
  run(a, sea, 9, () => { a.input.pitch = 1; a.input.yaw = 1; maxA = Math.max(maxA, a.alpha); turns += Math.abs(a.omega.y) * DT; });
  const lost = 3000 - a.pos.y; run(a, sea, 4, () => { a.input.pitch = -0.3; a.input.yaw = -1; }); run(a, sea, 14, () => { a.input.pitch = 0; a.input.yaw = 0; a.input.throttle = 0.8; });
  console.log('peak AoA', (maxA * 57.3).toFixed(0) + '°, yawed', (turns / 6.283).toFixed(1), 'turns, lost', lost.toFixed(0), 'm; after recovery: AoA', (a.alpha * 57.3).toFixed(1) + '°, vertical speed', a.vel.y.toFixed(0), 'm/s, height', a.pos.y.toFixed(0), need(a.alive && maxA > s.alphaStall && turns > 3 && a.alpha < s.alphaStall && a.vel.y > -40 && a.pos.y > 1500, 'spin and recovery')); }
console.log(fail.length ? '\nFAILED: ' + fail.join(', ') : '\nall passed'); process.exit(fail.length ? 1 : 0);
