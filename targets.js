// What a mission sends you to destroy, as models from the stock, and what is left of each once it is hit. The rules (battle.js) know a target only as a place, a size and a number of hits; here it gets a body.
import * as THREE from 'three';
import { terrainHeight } from './terrain.js';

// On an airbase the target is the building that already stands there; anywhere else it brings its own.
const AT_BASE = { hangar: ['hangar_old'], fuel: ['Industrial_Tank_2'], radar: ['radar_house'], sam: ['army_sam'] };
const CONVOY = ['army_truck', 'army_van', 'army_truck', 'army_radar', 'army_truck'];
// black: how much of the wreck is burnt; fall: how far it caves in; roll: how crooked it is left standing
const WRECK = { truck: { black: 1.1, fall: 0.3, roll: 0.09 }, aaa: { black: 1.1, fall: 0.12, roll: 0.07 }, sam: { black: 1, fall: 0.35, roll: 0.04 }, bunker: { black: 0.62, fall: 0.3, roll: 0 }, fuel: { black: 0.95, fall: 0.75, roll: 0.02 }, radar: { black: 0.55, fall: 0.1, roll: 0.02 }, tunnel: { black: 0.7, fall: 0.16, roll: 0 }, hangar: { black: 0.8, fall: 0.6, roll: 0 }, ship: { black: 0.6, fall: 0.06, roll: 0 } };
const p = new THREE.Vector3(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), m = new THREE.Matrix4();
const land = (x, z) => Math.max(0, terrainHeight(x, z)), bit = n => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

// The doors' lamps: over them, on their masts, and a red one on the aerial. They go out when the doors do.
const LIT = [...[-22.2, -10.5, 0, 10.5, 22.2].map(x => [x, 19.6, 3.3]), [-16.6, 6.5, 1], [16.6, 6.5, 1], [-44, 21.5, 50], [44, 21.5, 50], [-6, 33.2, -6]].map((at, i) => ({ at: new THREE.Vector3(...at), c: i > 8 ? [1, 0.06, 0.03] : [1, 0.8, 0.52], size: i > 8 ? 1.4 : i > 6 ? 2.6 : i > 4 ? 0.8 : 1.9, beat: i > 8 ? 0.6 : 0 }));

export function createTargets(S) { let list = [], lights = [];
  /** Sets a unit down on the land. lean: a vehicle stands square to the slope; a building stands upright, on its lowest corner. */
  function seat(u, x, z, ry, span, lean, size = 1, low = 0) { const a = land(x + span, z), b = land(x - span, z), c = land(x, z + span), d = land(x, z - span); q.setFromAxisAngle(Y, ry);
    if (lean) { up.set(b - a, 2 * span, d - c).normalize(); q.premultiply(r.setFromUnitVectors(Y, up)); } u.m.compose(p.set(x, (lean ? (a + b + c + d) / 4 : Math.min(a, b, c, d)) - low, z), q, s.setScalar(size)); }
  function dress(g, i) { const { x, z } = g.pos, seed = bit(x + z * 3), turn = seed * 6.28, taken = AT_BASE[g.kind] && S.take(x, z, AT_BASE[g.kind]), it = { g, u: null, parts: [], ry: turn, yaw: turn, pitch: 0.5, t: 0 }; list.push(it);
    const near = (name, a, away, ry, o) => { const px = x + Math.sin(a) * away, pz = z + Math.cos(a) * away; S.prop(name, px, land(px, pz) - 0.04, pz, ry, o); };
    if (taken) { it.u = S.unit(taken.name); it.u.m.copy(taken.m); it.u.c.copy(taken.c); return; }
    if (g.kind === 'truck') { it.u = S.unit(CONVOY[i % CONVOY.length]); it.drive = true; if (!g.path) g.heading = turn; seat(it.u, x, z, Math.PI - g.heading, 2.5, true); }
    else if (g.kind === 'aaa') { it.u = S.unit('aa_base'); it.parts = [S.unit('aa_top'), S.unit('aa_barrel')]; seat(it.u, x, z, turn, 1.6, true); it.gun = true; for (let k = 0; k < 7; k++) if (k !== 3) near('sandbags', turn + k * 0.9, 5.4, turn + k * 0.9); near('crates', turn + 1.2, 3.9, turn + 1); near('drums', turn + 2.75, 7.4, 1); near('army_jeep', turn + 2.6, 13, turn + 0.4); }
    else if (g.kind === 'sam') { seat(it.u = S.unit('army_sam'), x, z, turn, 5, true); near('army_van', turn + 1.8, 24, turn + 1); near('genset', turn + 2.2, 21, turn); near('army_radar', turn - 1.9, 30, turn - 1); for (let k = 0; k < 9; k++) near('hesco', turn + 3.0 + k * 0.095, 15, turn + 3.0 + k * 0.095); }
    else if (g.kind === 'bunker') { seat(it.u = S.unit('bunker'), x, z, turn, 7, false, 1, 0.1); near('sandbags', turn + 0.25, 12, turn + 0.25); near('sandbags', turn - 0.25, 12, turn - 0.25); near('crates', turn + 0.7, 12.5, turn); near('army_jeep', turn + 1.4, 17, turn + 0.6); }
    else if (g.kind === 'fuel') { seat(it.u = S.unit(i & 1 ? 'fuel_round' : 'fuel_big'), x, z, turn, 7, false, 1, 0.1); near('drums', turn + 0.9, 13.5, 0.3); near('drums2', turn + 1.02, 13.8, 1.1); near('drums', turn + 0.98, 15.2, 2); near('fuel_bund', turn + 2.4, 17, turn); near('fueltruck', turn - 1.2, 18, turn + 0.3); }
    else if (g.kind === 'radar') { seat(it.u = S.unit('radar_house'), x, z, turn, 6, false, 1.4, 0.2); near('genset', turn + 1.3, 14, turn); near('army_van', turn + 2, 17, turn + 0.7); near('mast_guyed', turn - 2, 34, 0); }
    else if (g.kind === 'tunnel') { const ry = Math.PI - g.heading; seat(it.u = S.unit('tunnel'), x, z, ry, 0, false, 1, -0.45); it.on = { u: { m: it.u.m.clone(), broken: false } }; lights = LIT.map(l => ({ ...l, b: it.on }));          // concrete doors in the foot of a cliff (tools/tunnel.py), and what they were loading when you came
      const yard = (name, px, pf, turn, o) => { const X = x + Math.cos(ry) * px + Math.sin(ry) * pf, Z = z - Math.sin(ry) * px + Math.cos(ry) * pf; S.prop(name, X, Math.abs(px) < 40 && pf < 54 ? g.base + 0.64 : land(X, Z) - 0.04, Z, ry + turn, o); };
      yard('bombcart', -6.6, 16, 0); yard('bombcart', -6.6, 23, 0.02); yard('army_truck', 24, 21, 1.9); yard('army_truck', 31, 24, 1.75); yard('army_van', -31, 20, -1.2); yard('genset', -34.5, 7, 0); yard('crates', 20, 7, 0.4); yard('crates', 23.6, 6.2, 1.9); yard('drums', -21, 6, 0.7); yard('drums2', -23, 7.6, 2.2); yard('floodmast', -44, 50, 0.6); yard('floodmast', 44, 50, -0.6); yard('army_jeep', 12, 58, 0.3); for (let k = 0; k < 6; k++) yard('hesco', (k < 3 ? -1 : 1) * (52 + (k % 3) * 2.2), 40, 0); }
    else if (g.kind === 'ship') { it.u = S.unit('destroyer'); it.ry = Math.PI - g.heading; it.u.m.makeRotationY(it.ry).setPosition(x, 0, z); }
    else seat(it.u = S.unit('hangar_old'), x, z, turn, 30, false); }
  function aim(it, dt) { const { g, u, parts: [top, barrel] } = it; if (g.aim && g.alive) { const dx = g.aim.pos.x - g.pos.x, dz = g.aim.pos.z - g.pos.z, to = Math.atan2(dx, dz) - it.yaw, k = 1 - Math.exp(-dt * 4); it.yaw += Math.atan2(Math.sin(to), Math.cos(to)) * k; it.pitch += (Math.min(1.4, Math.atan2(g.aim.pos.y - g.pos.y, Math.hypot(dx, dz))) - it.pitch) * k; }
    top.m.copy(u.m).multiply(m.makeRotationY(it.yaw - it.ry)); barrel.m.copy(top.m).multiply(m.makeTranslation(0, 1.5, 0.35)).multiply(m.makeRotationX(-it.pitch)).multiply(m.makeTranslation(0, -1.5, -0.35)); }   // the barrel swings about its trunnions
  function burn(it) { const { g, u } = it, w = WRECK[g.kind], a = (bit(g.pos.x) - 0.5) * 2 * w.roll, b = (bit(g.pos.z) - 0.5) * 2 * w.roll; if (u.name === 'radar_house') u.name = 'radar_ruin'; if (it.on) it.on.u.broken = true; for (const k of [u, ...it.parts]) k.c.set(-w.black, Math.max(w.fall, k.c.x < 0 ? k.c.y : 0), 1, k.c.w >= 1 && k.c.x < 0 ? k.c.w : 0.5); u.m.multiply(m.makeRotationX(a)).multiply(m.makeRotationZ(b)); if (it.gun) { it.pitch = -0.12; it.yaw += 0.5; } it.dead = true; }
  return { of: u => list.find(it => it.u === u || it.parts.includes(u))?.g, get lights() { return lights; }, set(ground) { list = []; lights = []; S.clear(); const nth = {}; for (const g of ground) if (!g.parent) { dress(g, nth[g.kind] = (nth[g.kind] ?? -1) + 1); if (!g.alive) burn(list.at(-1)); } },
    update(dt) { for (const it of list) { const { g, u } = it; if (!g.alive && !it.dead) burn(it);
      if (it.dead) { it.t += dt; for (const k of [u, ...it.parts]) k.c.z = Math.exp(-it.t / 45); if (g.kind === 'ship') { const k = 1 - Math.exp(-it.t / 35); u.m.makeRotationY(it.ry).multiply(m.makeRotationZ(0.24 * k)).multiply(m.makeRotationX(0.035 * k)).setPosition(g.pos.x, -5.5 * k, g.pos.z); } }   // she lies over and settles by the stern
      else if (it.drive && g.path) seat(u, g.pos.x, g.pos.z, Math.PI - g.heading, 2.5, true);
      if (it.gun) aim(it, dt); } } }; }
