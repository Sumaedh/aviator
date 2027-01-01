// What happens when something flies into something: which thing it is, where, and what becomes of both. The rules (battle.js) ask here after every step (touch, wall); the front end says where something has burst (blast).
// An aircraft is a few lines and three sheets, a thing is the triangles of its own light model: so a wing really has to touch the wall, and an open hangar or the gap under the bridge can be flown through.
import * as THREE from 'three';
import { SHAPES, SIZE } from './stock.js';
import { terrainHeight, CARRIER } from './terrain.js';

const V = n => Array.from({ length: n }, () => new THREE.Vector3());
const P = V(10), L = V(10), LINES = [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [0, 4], [4, 3], [0, 5], [1, 6], [2, 7], [4, 9]], SHEETS = [[0, 1, 3], [0, 2, 3], [0, 4, 3]];   // nose, wingtips, tail, top of the fin; then the same five one step further on
const [at, dir, side, move, c, lo, hi] = V(7), inv = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), rnd = (s = 1) => (Math.random() * 2 - 1) * s;

/** Triangles sorted into squares of ground, so that a wing is only tried against the few it could meet. */
function grid(tris) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const n = tris.length / 9; for (let i = 0; i < tris.length; i += 3) { x0 = Math.min(x0, tris[i]); x1 = Math.max(x1, tris[i]); z0 = Math.min(z0, tris[i + 2]); z1 = Math.max(z1, tris[i + 2]); }
  const size = Math.min(12, Math.max(1.5, (x1 - x0) / 24, (z1 - z0) / 24)), nx = Math.floor((x1 - x0) / size) + 1, nz = Math.floor((z1 - z0) / size) + 1, first = new Uint32Array(nx * nz + 1), span = (t, k, o) => { const a = tris[t * 9 + k], b = tris[t * 9 + k + 3], c = tris[t * 9 + k + 6]; return [Math.floor((Math.min(a, b, c) - o) / size), Math.floor((Math.max(a, b, c) - o) / size)]; };
  const each = f => { for (let t = 0; t < n; t++) { const [a, b] = span(t, 0, x0), [c, d] = span(t, 2, z0); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) f(j * nx + i, t); } };
  each(k => first[k + 1]++); for (let i = 0; i < nx * nz; i++) first[i + 1] += first[i]; const list = new Uint32Array(first[nx * nz]), put = first.slice(); each((k, t) => { list[put[k]++] = t; }); return { tris, x0, z0, size, nx, nz, first, list, seen: new Uint32Array(n), turn: 0 }; }
function flatten(geo, m) { const A = geo.attributes.position, I = geo.index?.array, n = I ? I.length : A.count, out = new Float32Array(n * 3), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(A, I ? I[i] : i); if (m) v.applyMatrix4(m); v.toArray(out, i * 3); } return out; }
/** Where along p to q (0 to 1) the triangle a, b, c is met; 2 if it is not. */
function pierce(px, py, pz, qx, qy, qz, ax, ay, az, bx, by, bz, cx, cy, cz) { const dx = qx - px, dy = qy - py, dz = qz - pz, ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (det > -1e-9 && det < 1e-9) return 2;
  const f = 1 / det, sx = px - ax, sy = py - ay, sz = pz - az, u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) return 2; const wx = sy * uz - sz * uy, wy = sz * ux - sx * uz, wz = sx * uy - sy * ux, v = f * (dx * wx + dy * wy + dz * wz); if (v < 0 || u + v > 1) return 2; const t = f * (vx * wx + vy * wy + vz * wz); return t >= 0 && t <= 1 ? t : 2; }
/** The lines (and sheets) of L, in the thing's own metres, against its triangles. deck: a layer of heights that does not count. Puts the place in `at`. */
function meets(G, n, lines, sheets, deck) { lo.copy(L[0]); hi.copy(L[0]); for (let i = 1; i < n; i++) { lo.min(L[i]); hi.max(L[i]); } const { tris: T, size, nx, nz, x0, z0 } = G, turn = ++G.turn;
  const i0 = Math.max(0, Math.floor((lo.x - x0) / size)), i1 = Math.min(nx - 1, Math.floor((hi.x - x0) / size)), j0 = Math.max(0, Math.floor((lo.z - z0) / size)), j1 = Math.min(nz - 1, Math.floor((hi.z - z0) / size));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = G.first[j * nx + i], end = G.first[j * nx + i + 1]; k < end; k++) { const t = G.list[k]; if (G.seen[t] === turn) continue; G.seen[t] = turn; const o = t * 9, ay = T[o + 1], by = T[o + 4], cy = T[o + 7], y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy); if (y0 > hi.y || y1 < lo.y || (deck && y0 > deck[0] && y1 < deck[1])) continue;
    const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8]; if (Math.min(ax, bx, cx) > hi.x || Math.max(ax, bx, cx) < lo.x || Math.min(az, bz, cz) > hi.z || Math.max(az, bz, cz) < lo.z) continue;
    for (const [a, b] of lines) { const p = L[a], q = L[b], f = pierce(p.x, p.y, p.z, q.x, q.y, q.z, ax, ay, az, bx, by, bz, cx, cy, cz); if (f <= 1) { at.copy(p).lerp(q, f); if (!deck || at.y < deck[0] || at.y > deck[1]) return true; } }
    for (const [a, b, c] of sheets) for (let e = 0; e < 9; e += 3) { const g = o + (e + 3) % 9, p = L[a], q = L[b], r = L[c], f = pierce(T[o + e], T[o + e + 1], T[o + e + 2], T[g], T[g + 1], T[g + 2], p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z); if (f <= 1) { at.set(T[o + e] + (T[g] - T[o + e]) * f, T[o + e + 1] + (T[g + 1] - T[o + e + 1]) * f, T[o + e + 2] + (T[g + 2] - T[o + e + 2]) * f); if (!deck || at.y < deck[0] || at.y > deck[1]) return true; } } }
  return false; }

// What a thing is, by its name in the stock.
const SOFT = /^(cone|chocks|towbar|bottle|trestle|bin|basket|bench|sandbags|hydrant)$/, THIN = /^(lamp|signal|signal_arm|stop|streetname|fence_post|lighttower|floodmast|mast_guyed|windsock|gate_arm|ladder|Industrial_Radiotower_1)$/, DRIVEN = /^(car_|army_|fueltruck|winch|tug|cart|bombcart|powercart|forklift|genset|aa_)/,
  FUEL = /^(fuel|Industrial_Tank_[1-5]$|drums)/, HOLLOW = /(angar|Tank|fuel|Silo|Watertower|Crane|QuonsetHut|shelter|sunshade|radar_|deflector)/, SHIP = /^(carrier|destroyer|ship)$/, BOAT = /^(freighter|trawler|tugboat|yacht|launch|dinghy|buoy_)/, CLOTH = /^(aerostat|pylon)$/;
const WHAT = [[/^aerostat/, 'a balloon'], [/^pylon/, 'a race pylon'], [/^winch/, 'a winch'], [/^freighter/, 'a ship'], [/^buoy_/, 'a buoy'], [BOAT, 'a boat'], [/^(car_|army_|fuel(truck)|tug|forklift)/, 'a vehicle'], [/^(lamp|signal|stop|streetname|flood|light)/, 'a lamp post'], [/^(fence|gate)/, 'the fence'], [/mast|tower|windsock|crane/i, 'a mast'], [SHIP, 'a ship'], [/hangar|shelter|sunshade/i, 'a hangar'], [/tank|fuel/i, 'a fuel tank'], [/church/, 'the church']];

export function createSolid(world, battle, fx) { const S = world.stock, shapes = new Map(), extra = [], later = [], free = new Map(); let parked = [], hulls = () => null;
  const shape = name => { let g = shapes.get(name); if (!g) shapes.set(name, g = grid(flatten(SHAPES.get(name + '_lo')))); return g; };
  // Everything fixed that is not from the stock and could be touched from here: what was handed over with add(), and the rocks of the shore.
  const near = [], stone = (kind, geo) => shapes.get('rock' + kind) || shapes.set('rock' + kind, grid(flatten(geo))).get('rock' + kind);
  function fixed(x, y, z, r) { near.length = 0; for (const o of extra) if (o.near(x, y, z, r)) near.push(o); for (const o of world.shore.near(x, y, z, r, stone)) near.push(o); return near; }
  const shatter = (p, d, r) => { fx.debris(p, d, 46, r * 0.09, 'stone'); fx.burn(p, r * 0.7, battle.time + 40); };
  const boom = (pos, size, wait, burn = false) => later.push({ pos: pos.clone(), size, wait, burn });
  const DECK = [CARRIER.deck - 1.6, CARRIER.deck + 1.3];

  /** Breaks one thing at p, struck along d. r: how wide a hole it would make in a wall. */
  function strike(it, p, d, r, by = null) { const n = it.name, tall = SIZE[n][1]; side.set(d.z, 0, -d.x); if (side.lengthSq() < 0.01) side.set(rnd(), 0, rnd()); side.normalize();
    if (it.car) { const w = S.prop(n, it.x, it.y, it.z, it.ry, {}); w.c.copy(it.c); S.drop(it); return strike(w, p, d, r, by); }
    if (it.flat) return; const foot = c.setFromMatrixPosition(it.m).clone(), fresh = !it.broken;
    if (SOFT.test(n)) { it.flat = true; S.shove(it, side, 1.2, move.set(d.x * 7 + rnd(2), 0.1, d.z * 7 + rnd(2)), 0.7); return; }
    if (THIN.test(n)) { it.flat = true; S.shove(it, side, 1.47, move.set(0, 0.1, 0), 0.7 + tall / 16); it.c.w = 0.02; fx.debris(p, d, 5, 0.25, 'metal'); fx.spark(p); return; }
    if (DRIVEN.test(n)) { it.flat = true; S.wound(it, p, 0, { black: 1.1, fall: 0.3 }); S.shove(it, move.set(rnd(), 0, rnd()), 0.12 + Math.random() * 0.35, side.set(d.x * 4 + rnd(), 0.1, d.z * 4 + rnd()), 0.7); foot.y += 1.2; boom(foot, n === 'fueltruck' ? 30 : 10, 0.05, true); fx.debris(foot, d, 10, 0.3, 'metal'); return; }
    if (CLOTH.test(n)) { S.wound(it, p, r * 0.6, { inside: 2, black: 0.015 }); fx.debris(p, d, 30, 0.9, 'cloth'); return; }   // gates.js lets it down
    if (BOAT.test(n)) { const long = SIZE[n][2], small = long < 5 || tall < 7 && long < 8; S.wound(it, at.copy(p).addScaledVector(d, small ? 0 : r * 0.35), small ? 0 : Math.min(r, long * 0.22, tall * 0.4), { inside: 1, black: small ? 0.7 : 0.12, fall: small ? 0.25 : 0, storey: 2.7 }); fx.debris(p, d, small ? 16 : 34, small ? 0.3 : r * 0.08, /yacht|launch|dinghy/.test(n) ? 'wood' : 'metal');   // it burns while it sinks (boats.js)
      if (fresh && !/^buoy|dinghy/.test(n)) { boom(p, Math.min(34, 8 + long / 4), 0.12, long > 60); fx.burn(side.copy(p).setY(Math.max(1, Math.min(p.y, tall * 0.4))), Math.min(r, long * 0.2), battle.time + world.boats.secs(n) * 0.6); } return; }
    if (!it.unit && Math.max(...SIZE[n]) < 5) { S.drop(it); foot.y += 0.6; fx.debris(foot, d, 12, 0.35, /crate|pallet/.test(n) ? 'wood' : /drum|dump/.test(n) ? 'metal' : 'stone'); if (/drum/.test(n)) boom(foot, 9, 0.1); return; }
    const fuel = FUEL.test(n), ship = SHIP.test(n), low = !ship && Math.max(...SIZE[n]) < 19 && tall < 9.5, g = it.unit && world.targetOf(it);
    r = n === 'carrier' ? r * 0.7 : low ? Math.min(r, tall * 0.7) : r;
    S.wound(it, at.copy(p).addScaledVector(d, r * 0.35), r, { inside: ship ? 1 : HOLLOW.test(n) ? 2 : 0, black: fuel ? 0.9 : low ? 0.5 : ship ? 0.03 : 0.06, fall: fuel ? 0.6 : low ? 0.5 : 0, storey: ship ? 2.7 : /Office/.test(n) ? 3.7 : 3.3 });
    for (const q of it.on || []) if (!q.gone && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < r * 1.3 + 2) { S.drop(q); fx.debris(c.set(q.x, q.y + 0.6, q.z), d, 8, 0.3, 'metal'); }   // what stood on the roof there goes with it
    fx.debris(p, d, low ? 26 : 44, r * 0.09, ship || HOLLOW.test(n) ? 'metal' : /Brown|House|house|church|Factory|Industrial_Building/.test(n) ? 'brick' : 'stone');
    if (g && g.alive) battle.hurtGround(g, 1e9, by); else if (fuel) { it.flat = true; boom(p, 40, 0.15, true); } if (fresh) { side.copy(p).addScaledVector(d, HOLLOW.test(n) ? 5 : -0.6).setY(HOLLOW.test(n) ? foot.y + 1 : p.y - r * 0.35); fx.burn(side, r * 0.7, battle.time + 60); } }

  function sweep(ac, dt) { const [nose, tail, , right, left] = ac.spec.contacts, len = tail.z - nose.z, q = ac.quat; P[0].set(0, nose.y, nose.z); P[1].set(left.x, left.y, left.z); P[2].set(right.x, right.y, right.z); P[3].set(0, tail.y + 0.3, tail.z); P[4].set(0, len * 0.21, tail.z - len * 0.09); for (let i = 0; i < 5; i++) { P[i].applyQuaternion(q).add(ac.pos); P[i + 5].copy(P[i]).addScaledVector(ac.vel, dt); } }
  const local = m => { inv.copy(m).invert(); for (let i = 0; i < 10; i++) L[i].copy(P[i]).applyMatrix4(inv); };
  /** Has this aircraft run into anything? Then both are broken. */
  function touch(ac, dt) { const { pos, vel, spec } = ac, x = pos.x, z = pos.z, ground = Math.max(0, terrainHeight(x, z)); if (pos.y - ground > 260 && !world.gates.posts.length) return; const speed = vel.length(), R = spec.radius * 1.15 + speed * dt, slow = speed < 3; sweep(ac, dt); dir.copy(vel).divideScalar(Math.max(speed, 1)); let spare = free.get(ac), hit = null;
    // Standing still among things (chocks, a ladder, a sunshade) harms nobody: whatever is touched then does not count until it has been left behind.
    const counts = (it, met) => { if (!met) { if (spare?.has(it)) spare.delete(it); return false; } if (slow) { if (!spare) free.set(ac, spare = new Set()); spare.add(it); return false; } return !spare?.has(it); };
    const list = S.at(x, z); if (list) for (const it of list) { if (it.gone || it.flat) continue; const reach = it.big / 2 + R; if ((it.x - x) ** 2 + (it.z - z) ** 2 > reach * reach || pos.y - it.y > it.big + R) continue; local(it.m); if (!counts(it, meets(shape(it.name), 10, LINES, SHEETS))) continue;
      at.applyMatrix4(it.m); if (SOFT.test(it.name)) { strike(it, at.clone(), dir, 1); continue; } hit = it; break; }
    if (!hit) for (const u of S.units()) { const e = u.m.elements, reach = Math.max(...SIZE[u.name]) * 0.55 * Math.hypot(e[4], e[5], e[6]) + R; if (u.flat || (e[12] - x) ** 2 + (e[14] - z) ** 2 > reach * reach) continue; local(u.m); if (counts(u, meets(shape(u.name), 10, LINES, SHEETS, u.name === 'carrier' ? DECK : null))) { at.applyMatrix4(u.m); hit = u; break; } }
    if (!hit && pos.y - ground < 12) for (const u of S.live) { if (u.dead || (u.x - x) ** 2 + (u.z - z) ** 2 > (R + 3) ** 2 || u.y < -500) continue; inv.makeRotationY(u.ry).setPosition(u.x, u.y, u.z); side.setFromMatrixPosition(inv); const m = inv.clone(); local(m); if (counts(u, meets(shape(u.name), 10, LINES, SHEETS))) { at.applyMatrix4(m); hit = u; break; } }
    if (!hit) for (const o of parked) { if (o.dead || o === ac || o.pos.distanceToSquared(pos) > (R + o.spec.radius * 1.2) ** 2) continue; const h = hulls(o.spec.model); if (!h) continue; local(o.at); if (counts(o, meets(shapes.get(h) || shapes.set(h, grid(h)).get(h), 10, LINES, SHEETS))) { at.applyMatrix4(o.at); hit = o; break; } }
    if (!hit) for (const o of fixed(x, pos.y, z, R)) { local(o.m); if (counts(o, meets(o.grid, 10, LINES, SHEETS))) { at.applyMatrix4(o.m); hit = o; break; } }
    let why = null; const p = at.clone(), r = Math.min(9.5, 3.4 + spec.b * 0.27);
    if (!hit && !slow && world.gates.cable(pos, spec.b * 0.45)) { p.copy(pos); why = 'a balloon’s cable'; }
    if (hit) { why = hit.what ? hit.what : hit.spec ? 'a parked aircraft' : (WHAT.find(w => w[0].test(hit.name)) || [0, 'a building'])[1]; if (hit.rock) shatter(p, dir, r); else if (hit.strike) hit.strike(p, dir, r); else if (hit.spec) wreck(hit); else strike(hit, p, dir, r, ac); }
    else if (!why && pos.y - ground < 55 && !slow) world.trees.around(x, z, R + 6, (tx, ty, tz, h, w, fell) => { const bush = ty < terrainHeight(tx, tz) - 1, crown = Math.max(1.9, w * 0.2), top = ty + h * 0.9; for (const [a, b] of LINES) { const A = P[a], B = P[b], ux = B.x - A.x, uz = B.z - A.z, k = Math.min(1, Math.max(0, ((tx - A.x) * ux + (tz - A.z) * uz) / (ux * ux + uz * uz || 1))), y = A.y + (B.y - A.y) * k; if (y < top && y > ty && (A.x + ux * k - tx) ** 2 + (A.z + uz * k - tz) ** 2 < crown * crown) { fell(dir.x, dir.z); p.set(tx, y, tz); if (bush) { fx.debris(p, dir, 5, 0.12, 'wood'); return false; } why = 'a tree';   /* a hedge gives way; its bushes stand sunk in the ground (trees.js) */ fx.debris(p, dir, 14, 0.25, 'wood'); return true; } } return false; });
    if (!why) return; if (ac.alive) { ac.hp = 0; ac.alive = false; ac.crashWhy = 'flew into ' + why; } ac.crashed = 'wall'; ac.inside = !!hit && !hit.spec && !hit.flat; ac.fling = dir.clone().multiplyScalar(speed);   // inside: the nose is through a wall. A mast, a car or a tree stops nothing: the pieces fly on
    vel.set(0, 0, 0); }
  function wreck(o) { o.dead = true; const p = o.pos.clone(); boom(p, 22, 0.02, true); fx.shatter(o.spec.model, o.spec.scale || 1, p, o.quat, move.set(rnd(3), 5, rnd(3)), false); }

  /** A rocket, bomb or missile on its way from a to b: does a wall stop it? b is moved back to the wall. */
  function wall(a, b) { const list = S.at(b.x, b.z); L[0].copy(a); const test = m => { inv.copy(m).invert(); L[0].copy(a).applyMatrix4(inv); L[1].copy(b).applyMatrix4(inv); };
    if (list) for (const it of list) { if (it.gone || it.flat || it.big < 5 || (it.x - b.x) ** 2 + (it.z - b.z) ** 2 > (it.big / 2 + 12) ** 2 || b.y - it.y > it.big + 12) continue; test(it.m); if (meets(shape(it.name), 2, LINE, NONE)) { b.copy(at.applyMatrix4(it.m)); return true; } }
    if (b.y < 40) for (const u of S.units()) { if (!BOAT.test(u.name)) continue; const e = u.m.elements, reach = SIZE[u.name][2] * 0.55 + 12; if ((e[12] - b.x) ** 2 + (e[14] - b.z) ** 2 > reach * reach) continue; test(u.m); if (meets(shape(u.name), 2, LINE, NONE)) { b.copy(at.applyMatrix4(u.m)); return true; } }
    for (const o of fixed(b.x, b.y, b.z, 12)) { test(o.m); if (meets(o.grid, 2, LINE, NONE)) { b.copy(at.applyMatrix4(o.m)); return true; } } return false; }
  /** Something has burst: whatever stands close enough breaks. */
  function blast(pos, size) { const r = size * 0.3, away = new THREE.Vector3(), near = new THREE.Vector3(), try_ = (it, m, reach, far) => { const { min, max } = box(it.name); near.copy(pos).applyMatrix4(inv.copy(m).invert()).clamp(min, max).applyMatrix4(m); if (near.distanceToSquared(pos) > reach * reach) return; away.copy(near).sub(pos); if (away.lengthSq() < 0.5) away.setFromMatrixPosition(m).sub(pos).setY(0); strike(it, near.clone(), away.normalize(), Math.max(2.5, r * 0.9)); };
    for (const it of (S.at(pos.x, pos.z) || []).slice()) if (!it.gone && !it.flat && (it.x - pos.x) ** 2 + (it.z - pos.z) ** 2 < (it.big / 2 + r * 2) ** 2) try_(it, it.m, it.big < 12 ? r * 1.5 : r * 0.8);
    for (const u of S.units()) if (!world.targetOf(u) && u.m.elements[13] > -50) try_(u, u.m, r * 0.5);                                                    // targets are the rules' business (battle.splash)
    for (const u of S.live) if (!u.dead && u.y > -500 && (u.x - pos.x) ** 2 + (u.y - pos.y) ** 2 + (u.z - pos.z) ** 2 < (r * 1.5 + 2) ** 2) strike(u, near.set(u.x, u.y + 1, u.z).clone(), away.copy(near).sub(pos).setY(0).normalize(), r);
    for (const o of parked) if (!o.dead && o.pos.distanceToSquared(pos) < (r + o.spec.radius * 0.7) ** 2) wreck(o);
    for (const o of extra) if (size > 12 && o.near(pos.x, pos.y, pos.z, r * 0.6)) { inv.copy(o.m).invert(); for (let i = 0; i < 6; i++) { L[i].copy(pos); L[i].setComponent(i >> 1, L[i].getComponent(i >> 1) + (i & 1 ? r : -r) * 0.6); } if (meets(o.grid, 6, CROSS, NONE)) o.strike(at.clone(), away.set(0, -0.3, 0), r * 0.8); }
    if (pos.y - terrainHeight(pos.x, pos.z) < 30) world.trees.around(pos.x, pos.z, r * 1.3, (x, y, z, h, w, fell) => { if (pos.y < y + h) fell(x - pos.x || 0.1, z - pos.z); }); }
  const box = name => { const g = SHAPES.get(name + '_lo'); if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox; };

  return { touch, wall, blast,
    /** A thing that is not from the stock (the bridge, a house of its own model): its triangles, and what to do when it is struck. */
    add(object, what, onStrike) { object.updateWorldMatrix(true, true); object.traverse(o => { if (!o.isMesh || o.userData.ghost) return; const b = new THREE.Box3().setFromObject(o), g = grid(flatten(o.geometry, o.matrixWorld)); extra.push({ grid: g, m: new THREE.Matrix4(), what, strike: onStrike, near: (x, y, z, r) => x > b.min.x - r && x < b.max.x + r && y > b.min.y - r && y < b.max.y + r && z > b.min.z - r && z < b.max.z + r }); }); },
    /** A new mission: which aircraft stand parked, and where the outline of a type is to be had. */
    set(list, hull) { parked = list; hulls = hull; later.length = 0; free.clear(); },
    update(dt) { for (let i = later.length; i--;) { const l = later[i]; if ((l.wait -= dt) > 0) continue; later.splice(i, 1); battle.events.push({ type: 'explosion', pos: l.pos, size: l.size, ground: l.pos.y - terrainHeight(l.pos.x, l.pos.z) < 4, burn: l.burn }); } } }; }
const LINE = [[0, 1]], CROSS = [[0, 1], [2, 3], [4, 5]], NONE = [];
