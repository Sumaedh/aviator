// The boulders round Halcyon's stairs: `node tools/halcyon_rocks.mjs`, after tools/halcyon_land.py and after `ONLY=4880,7160,-9208,-7096 python3 tools/shore.py` (the island's coast).
// They go into assets/shore.bin with every other rock, so shore.js draws them, thins them and makes them solid. Running it again takes the earlier ones out first: on the hill, higher than FOOT, there are no others.
import fs from 'node:fs';
import '../tests/relief.mjs';
import { terrainHeight as T, inland } from '../terrain.js';
import { X, Z, kept, floor, FLIGHTS, PADS, TEMPLES } from '../halcyon.js';
const FILE = new URL('../assets/shore.bin', import.meta.url), W = { 4: 2.4, 5: 9, 6: 2.5, 7: 1.3, 3: 21 }, H = { 4: 1.45, 5: 1.3, 6: 1.85, 7: 0.93, 3: 1.6 }, X0 = -22000, Z0 = -55000, FOOT = 6;
let seed = 61; const R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const old = fs.readFileSync(FILE), rocks = []; let gone = 0;
for (let i = 0; i < old.length; i += 16) { const x = old.readFloatLE(i), z = old.readFloatLE(i + 4), u = x - X, v = z - Z; if (u > -45 && u < 560 && v > -140 && v < 175 && T(x, z) > FOOT || kept(x, z, 2)) { gone++; continue; } rocks.push([x, z, old.subarray(i, i + 16)]); }
/** How far a place is from the nearest edge of a flight of stairs, and from the nearest floor. */
const off = (a, b, c, d, u, v) => Math.hypot(Math.max(a - u, u - b, 0), Math.max(c - v, v - d, 0));
const stairs = (u, v) => Math.min(...FLIGHTS.map(([a, b, c, w]) => off(a, b, c - w, c + w, u, v))), floors = (u, v) => Math.min(...Object.values(PADS).map(p => off(...p, u, v)));
const laid = [], grid = new Map(), key = (u, v) => Math.floor(u / 20) * 1000 + Math.floor(v / 20), near = (u, v, f) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of grid.get(key(u + i * 20, v + j * 20)) || []) if (f(o)) return true; return false; };
/** size: metres across; cap: no higher than this (the terraces' walls stay clear above what lies before them). */
function lay(u, v, size, k, cap) {
  const x = X + u, z = Z + v, s = size / W[k], r = size * 0.42; let high = size * (0.5 + 0.3 * R()), g = T(x, z), least = g; for (let a = 0; a < 8; a++) least = Math.min(least, T(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r));
  high = Math.min(high, (cap - g) / 0.58); if (high < size * 0.28) return; const tall = high / H[k], y = Math.max(least - 0.08 * high, g - 0.42 * high), deep = 0.8 + 0.4 * R(), b = Buffer.alloc(16); b.writeFloatLE(x, 0); b.writeFloatLE(z, 4); b.writeInt16LE(Math.round(y * 100), 8); b.writeUInt16LE(Math.floor(R() * 65535), 10); b.writeUInt16LE(Math.min(65535, Math.round(s * 1000)), 12); b.writeUInt8(Math.max(1, Math.min(255, Math.round(tall / s * 50))), 14); b.writeUInt8(k + 8 * Math.round((deep - 0.5) / 0.08), 15);
  rocks.push([x, z, b]); const o = [u, v, size / 2]; laid.push(o); const q = key(u, v); if (grid.has(q)) grid.get(q).push(o); else grid.set(q, [o]); }
// Largest first, then what fits between them. The stairs and terraces are cut into crags, so close to them hardly any ground shows; on the slopes between, rocks lie in heaps.
const heap = (u, v) => { const f = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, a = u / 34, b = v / 34, i = Math.floor(a), j = Math.floor(b), x = a - i, y = b - j; return (f(i, j) * (1 - x) + f(i + 1, j) * x) * (1 - y) + (f(i, j + 1) * (1 - x) + f(i + 1, j + 1) * x) * y; };
for (const [n, from, to] of [[16000, 10, 19], [20000, 5.5, 10], [26000, 2.6, 5.5], [12000, 1, 2.6]]) for (let i = 0; i < n; i++) {
  const u = -30 + 575 * R(), v = -125 + 285 * R(), x = X + u, z = Z + v, d = stairs(u, v), p = floors(u, v), size = from + (to - from) * R() ** 1.4, h = T(x, z); if (h < 4) continue;
  const belt = Math.max(1 - Math.max(0, d - 14) / 14, 1 - Math.max(0, p - 11) / 12, 0), loose = Math.max(0.02, Math.min(1, (heap(u, v) - 0.6) * 5) * (from > 9 ? 0.25 : 0.6));
  if (R() > Math.max(belt, loose) || kept(x, z, size * 0.46 + 0.4) || TEMPLES.some(t => Math.hypot(u - t[1], v - t[2]) < 20 && p < 4)) continue;
  let cap = 1e3; for (const q of Object.values(PADS)) if (off(...q, u, v) < 24 && h < q[4] - 1) cap = Math.min(cap, q[4] - 3.6);
  const slack = belt > 0.5 ? (from > 5 ? 0.5 : 0.62) : 0.9; if (near(u, v, o => Math.hypot(o[0] - u, o[1] - v) < (o[2] + size / 2) * slack)) continue;
  const q = R(); lay(u, v, size, size > 8 && q < 0.12 ? 5 : q < 0.5 ? 4 : q < 0.9 ? 6 : 7, cap); }
rocks.sort((a, b) => Math.floor((a[0] - X0) / 512) - Math.floor((b[0] - X0) / 512) || Math.floor((a[1] - Z0) / 512) - Math.floor((b[1] - Z0) / 512)); fs.writeFileSync(FILE, Buffer.concat(rocks.map(r => r[2])));
console.log(`${gone} taken out, ${laid.length} boulders laid, ${laid.filter(o => o[2] > 4).length} of them over 8 m; ${rocks.length} rocks in all`);
