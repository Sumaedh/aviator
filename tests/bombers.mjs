// The bombers: their models and their physics agree on where guns and engines are, a round strikes metal and not the air beside it, an engine that has had enough stops once, and gunners fire only where their guns can turn.
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { Battle } from '../battle.js';
import { SPECS, stopped } from '../sim.js';
let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log('BAD', what); } };
for (const key of ['jetBomber', 'propBomber']) { const S = SPECS[key], prop = !!S.power, f = readFileSync(new URL(`../assets/${S.frame}.glb`, import.meta.url)), K = JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))).nodes.find(n => n.name === 'near').extras;
  const close = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 0.4) < r, bone = K.bones.filter(b => /^(front|top|belly|tail)$/.test(b[0])), spin = K.bones.filter(b => /^(prop|fan)/.test(b[0]));
  S.turrets.forEach((T, i) => ok(close(T.base, bone[i].slice(2), 0.05), `${key}: turret ${i} is not where the model has it`)); S.engines.forEach((e, i) => ok(close(e, spin[i].slice(2), 1.2), `${key}: engine ${i} is not where the model has it`));
  const ready = () => { const B = new Battle(); B.era = prop ? 'prop' : 'jet'; const b = B.addAircraft(key, 1, { mode: 'cruise' }).place(0, 3000, -14000, 0, prop ? 110 : 200); b.ai.waypoint = { x: 0, y: 3000, z: -9e5 }; B.step(1 / 60); B.events.length = 0; return [B, b]; };
  const shot = (x, z, rounds = 1) => { const [B, b] = ready(); b.ai.noGuns = true; const me = B.addAircraft(prop ? 'swift' : 'peregrine', 0).place(3000, 6000, -14000, 0, 200), g = { ...me.spec.gun, spread: 0, dmg: 7 }, hp = b.hp; let stops = 0;
    for (let k = 0; k < rounds; k++) { B.shoot(me, new Vector3(x, -60, z).applyQuaternion(b.quat).add(b.pos), new Vector3(0, g.speed, 0).applyQuaternion(b.quat).add(b.vel).sub(me.vel).normalize(), g, me.idx); for (let t = 0; t < 12; t++) B.step(1 / 60); stops += B.events.filter(e => e.type === 'engine').length; B.events.length = 0; } return [hp - b.hp, b, stops]; };   // fired from below, at rest against the bomber
  for (const [i, e] of S.engines.entries()) { const [hurt, b] = shot(e[0], e[2]); ok(hurt > 0 && b.engines[i] > 0, `${key}: a round through engine ${i} does nothing`); }
  ok(shot(0, 2)[0] > 0, `${key}: a round through the fuselage misses`); for (const [x, z] of prop ? [[8, 7], [-10, -6]] : [[8, 12], [-10, -9]]) ok(shot(x, z)[0] === 0, `${key}: a round through the air at ${x}, ${z} hits`);
  { const [, b, stops] = shot(S.engines[2][0], S.engines[2][2], 20); ok(stopped(b, 2) && stops === 1 && b.dead === 1, `${key}: twenty rounds stop an engine ${stops} times`); }
  const fire = (x, y, z) => { const [B, b] = ready(), me = B.addAircraft(prop ? 'swift' : 'peregrine', 0, { mode: 'player' }); let n = 0; for (let t = 0; t < 180; t++) { me.place(0, 3000, 0, 0, 1); me.pos.set(x, y, z).applyQuaternion(b.quat).add(b.pos); me.quat.copy(b.quat); me.vel.copy(b.vel); B.step(1 / 60); n += B.events.filter(e => e.turret).length; B.events.length = 0; } return n; };
  ok(fire(0, 60, 300) > 10, `${key}: nobody fires at a fighter behind`); ok(fire(0, 0, 2000) === 0, `${key}: they fire at one 2 km off`); if (prop) ok(fire(0, -200, 0) === 0, `${key}: they fire at one straight below, where no gun can turn`); }
console.log(bad ? bad + ' wrong' : 'all passed'); process.exit(bad ? 1 : 0);
