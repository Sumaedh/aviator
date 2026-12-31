// What hangs under the wings: every weapon has a place of its own, both sides alike, and each one fired leaves from a place that still holds one.
import { SPECS, station } from '../sim.js';
import { Battle } from '../battle.js';
import * as THREE from 'three';
let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log('FAIL', what); } };
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) { const s = SPECS[key];
  for (const kind of ['aam', 'rocket', 'bomb']) { const list = s.hang[kind], n = s.stores[kind], per = kind === 'rocket' && s.jet ? 7 : 1;
    ok(list.length * per === n, `${key}: ${list.length} places for ${n} ${kind}`);
    for (const [x, y, z] of list) ok(x === 0 || list.some(p => p[0] === -x && p[1] === y && p[2] === z), `${key}: ${kind} at ${x} has no fellow on the other side`);
    const held = list.map(() => per); for (let left = n; left--;) { const i = list.indexOf(station(s, kind, left)); ok(i >= 0 && held[i]-- > 0, `${key}: ${kind} ${left} leaves an empty place`); for (let k = 0; k < list.length; k++) ok(held[k] === Math.max(0, Math.ceil((left - k) / list.length)), `${key}: ${kind}, ${left} left, place ${k} holds ${held[k]}`); } }
  // fired in the air: it starts where it hung, goes ahead of the aircraft (a bomb: below it) and does not touch its own side
  const b = new Battle(), ac = b.addAircraft(key, 0, { mode: 'cruise' }).place(0, 3000, -14000, 0, s.jet ? 200 : 110), q = new THREE.Quaternion(), p = new THREE.Vector3(); ac.ai.waypoint = { x: 0, y: 3000, z: -9e5 }; b.era = s.jet ? 'jet' : 'prop'; b.step(1 / 60);
  for (const kind of ['aam', 'rocket', 'bomb']) { if (!s.stores[kind]) continue; ac.weapon = kind; ac.fireT = 0; ac.trigger.fire = true; const left = ac.stores[kind]; b.weapons(ac, 1 / 60); ac.trigger.fire = false; const m = b.missiles.at(-1); ok(m && ac.stores[kind] === left - 1, `${key}: ${kind} does not fire`); if (!m) continue;
    const at = station(s, kind, left - 1), off = () => p.copy(m.pos).sub(ac.pos).applyQuaternion(q.copy(ac.quat).invert()); off(); ok(Math.hypot(p.x - at[0], p.y - at[1]) < 0.3, `${key}: ${kind} starts at ${p.toArray().map(v => v.toFixed(2))}, hung at ${at.slice(0, 3)}`);
    for (let i = 0; i < 30; i++) b.step(1 / 60); off(); ok(kind === 'bomb' ? p.y < at[1] - 2 : p.z < -10, `${key}: ${kind} half a second on: ${p.toArray().map(v => v.toFixed(1))}`); ok(ac.hp === s.hp, `${key} is hurt by its own ${kind}`); } }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
