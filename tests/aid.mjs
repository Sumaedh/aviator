// What Assisted flying does for its pilot: pulls up at the last moment, holds the nose on somebody lined up, and lets empty guns come back.
// node tests/aid.mjs [aircraft]   must print "all passed" (about 40 s; four aircraft side by side are quicker)
import './relief.mjs'; import { Vector3 } from 'three'; import { Battle } from '../battle.js'; import { aimAt, flyBank } from '../sim.js';
const list = process.argv[2] ? [process.argv[2]] : ['peregrine', 'condor', 'swift', 'marlin'], bad = [], DT = 1 / 60, D = new Vector3(), U = new Vector3();
const fly = (key, x, y, z, turn, v, set = {}) => { const b = new Battle(), a = b.addAircraft(key, 0, { player: true, mode: 'player' }); a.place(x, y, z, turn, v); a.assist = true; a.gearDown = false; a.input.throttle = 1; return [b, a, Object.assign(a, set)]; };
for (const key of list) {
  const jet = key === 'peregrine' || key === 'condor', V = jet ? 230 : 110, lows = [];
  // every dive ends in the air: over sea, coast and mountains (the cliff at 715, -32000 is only for jets: see haul()), shallow to eighty degrees, wings level or rolling, from slow to fast
  for (const [x, z] of [[-15000, 9000], [3000, -6000], [-4000, -9000], [9000, 3000], [715, -32000]]) for (const dive of x === 715 && !jet ? [] : [-0.15, -0.5, -1.1, -1.4]) for (const roll of [0, 1]) for (const k of [0.8, 1.3]) {
    const [b, a] = fly(key, x, dive < -1 ? 3000 : 1600, z, roll * 2.6, V * k); let m = 1e9, saved = false; const c = Math.cos(dive); D.set(Math.sin(roll * 2.6) * c, Math.sin(dive), -Math.cos(roll * 2.6) * c);
    for (let i = 0; i < 40 * 60 && a.alive; i++) { if (b.late(a)) { saved = true; aimAt(a, b.haul(a, U), DT); } else { aimAt(a, D, DT); if (roll && !saved) a.input.roll = 1; } b.step(DT); b.events.length = 0; if (i > 60) m = Math.min(m, a.agl); }
    if (!a.alive) bad.push(`${key} at ${x} ${z}, dive ${dive}, roll ${roll}, speed ${k}: ${a.crashWhy}`); lows.push(Math.round(m));
  }
  // once it has saved somebody it lets go for good: back up high, pointing down again is his own business
  { const [b, a] = fly(key, -15000, 1600, 9000, 0, V); let was = false; for (let i = 0; i < 90 * 60 && !(was && a.agl > 1500 && !a.saving); i++) { if (b.late(a)) { was = true; aimAt(a, b.haul(a, U), DT); } else aimAt(a, D.set(0, was ? 0.5 : -0.5, -0.85).normalize(), DT); b.step(DT); b.events.length = 0; }
    let n = 0; D.set(0, Math.sin(-0.15), -Math.cos(0.15)); for (let i = 0; i < 5 * 60; i++) { if (b.late(a)) { n++; aimAt(a, b.haul(a, U), DT); } else aimAt(a, D, DT); b.step(DT); b.events.length = 0; } if (!was || n) bad.push(`${key}: saved once, and ${n} of 300 steps were taken from the pilot high up afterwards`); }
  // and does not come in the way of somebody who pulls up in time: a run at a ground target, eighteen degrees down, pulled at 300 m
  { const [b, a] = fly(key, -15000, 1200, 9000, 0, V); let n = 0; D.set(0, Math.sin(-0.32), -Math.cos(0.32)); let up = false; for (let i = 0; i < 30 * 60; i++) { up ||= a.agl < 300; if (b.late(a) && !up) n++; aimAt(a, up ? U.set(0, 0.3, -0.95) : D, DT); b.step(DT); b.events.length = 0; } if (n > 15) bad.push(`${key}: pulled up ${n} steps too early in a ground attack`); }
  // on keys: somebody flies ahead in a gentle turn, the pilot only holds the stick roughly his way; the nose must come on and stay
  { const [b, a] = fly(key, 0, 3000, 30000, 0, V), t = b.addAircraft(key, 1, { mode: 'player' }); t.place(40, 3010, 29500, 0, V); t.gearDown = false; t.input.throttle = 0.8; a.target = t; let on = 0; const N = 12 * 60;
    for (let i = 0; i < N; i++) { flyBank(t, 0.25, 0, DT); a.input.throttle = 0.8; if (b.sight(a, 0, 0, DT, U)) { aimAt(a, U, DT); on++; } else flyBank(a, 0.25, 0, DT); b.step(DT); b.events.length = 0; } if (on < N * 0.5) bad.push(`${key}: the nose was held for ${(on / 60).toFixed(1)} of 12 s`);
    const [b2, a2] = fly(key, 0, 3000, 30000, 0, V), t2 = b2.addAircraft(key, 1, { mode: 'player' }); t2.place(0, 3000, 29500, 0, V); a2.target = t2; let held = 0; for (let i = 0; i < 90; i++) held = b2.sight(a2, 1, 0, DT, U) ? held + 1 : 0; if (held) bad.push(`${key}: pushed away for 1.5 s and still held`); }
  // empty guns come back after 12 s, and not in Realistic
  for (const real of [false, true]) { const [b, a] = fly(key, 0, 3000, 30000, 0, V, { realistic: real }); a.ammo = 1; a.trigger.gun = true; let t = 0, back = 0; for (; t < 20 && !back; t += DT) { flyBank(a, 0, 0, DT); b.step(DT); if (b.events.some(e => e.type === 'loaded')) back = t; b.events.length = 0; } if (real ? back : back < 11 || back > 14) bad.push(`${key}: guns back after ${back.toFixed(1)} s${real ? ' in Realistic' : ''}`); }
  console.log(key, 'lowest', Math.min(...lows), 'm, middle', lows.sort((p, q) => p - q)[lows.length >> 1], 'm');
}
for (const x of bad) console.log('FAIL', x); console.log(bad.length ? `${bad.length} failed` : 'all passed'); process.exit(bad.length ? 1 : 0);
