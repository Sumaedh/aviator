// Chapter 9, the bombing run up the fjord: node tests/strike.mjs [aircraft]. An autopilot flies it in all four aircraft: nobody sees whoever stays low, the doors break, there is a way out, Rook comes through,
// and every word said on the way has its cue and its recording. "all passed"
import './relief.mjs';
import { readFileSync } from 'fs';
import { Vector3 } from 'three';
import { Battle } from '../battle.js';
import { STORY, startMission, updateMission } from '../missions.js';
import { WAY, NOTCH, DOOR } from '../fjord.js';
import { terrainHeight } from '../terrain.js';
import { aimAt } from '../sim.js';
let bad = 0; const say = (ok, what) => { if (!ok) { bad++; console.log('FAILED', what); } }, def = STORY.find(c => c.id === 'n9'), H = (x, z) => Math.max(0, terrainHeight(x, z)), d = new Vector3(), v = new Vector3(), w = new Vector3(), h = new Vector3();
const spots = JSON.parse(readFileSync(new URL('../assets/home/radio.json', import.meta.url))); for (const [, who, text] of def.story.radio) say(spots[text], `not recorded: ${who}: ${text}`);
for (const [x, z, y] of WAY) say(Math.abs(H(x, z) - Math.max(0, y)) < 50, `the ground at ${x}, ${z} is ${H(x, z).toFixed(0)} m, planned ${y}`);
/** Flies the way at `high` metres over its floor; with `drop` the bombs go by the same sum as the sight, otherwise they are thrown away on the way in. */
function fly(key, high, { from = 0, drop = true, most = 260 } = {}) {
  const battle = new Battle(), s = startMission(def, battle, key, { from }), p = s.player, rook = battle.aircraft[1], P = [[p.pos.x, p.pos.z], ...WAY.slice(from ? from + 1 : 0), ...NOTCH, [4350, -33000]], path = [], keys = new Set(), jet = p.spec.jet; let at = 0, seen = 0, t = 0, held = 0, warned = 0; const took = [];
  for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], e = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 20; k++) { const u = k / 20, f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * u ** 3); path.push([f(0), f(1)]); } }
  const gap = i => Math.hypot(path[i][0] - p.pos.x, path[i][1] - p.pos.z);
  for (; t < most && s.status === 'running' && !s.objectives[2].done; t += 1 / 60) {
    while (at < path.length - 1 && gap(at + 1) < gap(at)) at++;
    const V = p.vel.length(); let j = at, l = 0, floor = 0; while (j < path.length - 1 && l < V * 1.5) { l += Math.hypot(path[j + 1][0] - path[j][0], path[j + 1][1] - path[j][1]); j++; } for (let k = 0; k <= 8; k++) { const q = path[Math.min(path.length - 1, at + Math.round((j - at) * k / 5))]; floor = Math.max(floor, H(q[0], q[1])); }
    const near = p.pos.x > 3800 && p.pos.z > DOOR[1] - 1500, out = p.pos.x > 3800 && p.pos.z > DOOR[1] - 900 && (p.trigger.fire || !p.stores.bomb); if (out) floor = Math.max(floor, 960);
    d.set(path[j][0] - p.pos.x, 0, path[j][1] - p.pos.z).normalize(); d.y = out && p.pos.y < 1010 ? 0.95 : Math.max(-0.25, Math.min(0.55, (floor + high - p.pos.y) / (V * 2.2))); d.normalize(); if (battle.late(p, d)) { if (drop || !p.trigger.fire) { held++; if (!took.length || t - took.at(-1)[0] > 1) took.push([t, p.pos.x | 0, p.pos.z | 0, p.agl | 0]); } aimAt(p, battle.haul(p, h, d), 1 / 60); } else aimAt(p, d, 1 / 60); if (p.meets < 3) warned++; p.input.throttle = out || !jet ? 1 : 0.6;
    p.trigger.fire = !drop && p.pos.x < 1500; if (drop && near && p.stores.bomb) { v.copy(p.pos); w.copy(p.vel); w.y -= 4; for (let i = 0; i < 300 && v.y > H(v.x, v.z) + 4; i++) { w.y -= 9.81 * 0.05; v.addScaledVector(w, 0.05); } p.trigger.fire = v.z > DOOR[1] - 25; }
    battle.step(1 / 60); updateMission(s, 1 / 60); for (const e of battle.events) { if (e.type === 'cue') keys.add(e.key); if (e.type === 'seen' && p.pos.x < 3300) seen++; } battle.events.length = 0;
  }
  return { s, p, rook, t, seen, keys, held, warned, took, broken: s.objectives[1].done, out: s.objectives[2].done };
}
for (const key of process.argv[2] ? [process.argv[2]] : ['peregrine', 'condor', 'swift', 'marlin']) {
  const r = fly(key, 110); say(r.broken && r.out, `${key}: doors ${r.broken ? 'broken' : 'standing'}, ${r.out ? 'out' : 'not out'}: ${r.s.status} ${r.s.why} after ${r.t.toFixed(0)} s`); say(!r.seen, `${key}: seen ${r.seen} times before the saddle although low`); say(!r.held, `${key}: the nose was taken from the pilot ${r.took.length} times, ${(r.held / 60).toFixed(1)} s in all, at ${r.took.slice(0, 6).map(q => `${q[0].toFixed(0)} s (${q[1]}, ${q[2]}, ${q[3]} m up)`).join(', ')}`); say(r.rook.alive, `${key}: Rook did not come through`);
  for (const k of ['w4', 'w13', 'w16', 'gone']) say(r.keys.has(k), `${key}: nobody says '${k}'`); say(r.s.from === def.from, `${key}: no way back to the half`); console.log(key, 'out after', r.t.toFixed(0), 's, armour', r.p.hp.toFixed(0), 'of', r.p.spec.hp);
}
{ const r = fly('peregrine', 900, { most: 60 }); say(r.seen, 'nobody sees an aircraft high over the fjord'); }
{ const r = fly('peregrine', 110, { from: def.from }); say(r.broken && r.out && r.t < 90, `from the half: ${r.s.status} after ${r.t.toFixed(0)} s`); }
{ const r = fly('peregrine', 110, { drop: false }); say(r.keys.has('dry') && r.broken && r.out, 'bombs gone: Rook has to finish it'); }
{ const b = new Battle(), p = b.addAircraft('swift', 0, { player: true, mode: 'player' }), q = b.addAircraft('swift', 0, {}), g = b.addGround('sam', 1, 0, 20000, { ridge: 2.5, set: true }); b.pilot = () => {}; let t = 0, first = 0;   // he has watched a friend for ten seconds; now you come into view, nearer: he needs his time again
  for (let i = 0; i < 900; i++) { q.pos.set(4000, 1500, 20000); p.pos.set(0, 1500, i < 600 ? 90000 : 22500); b.step(1 / 60); if (i > 600 && g.aim === p) { t += 1 / 60; if (!first && g.seen >= g.ridge) first = t; } } say(first > 2.2, `a site that was watching a friend fires at you ${first.toFixed(1)} s after it sees you`); }
console.log(bad ? bad + ' failed' : 'all passed');
