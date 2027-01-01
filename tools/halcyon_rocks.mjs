// The boulders round Halcyon's stairs: `node tools/halcyon_rocks.mjs`, after tools/halcyon_land.py and after `ONLY=4880,7160,-9208,-7096 python3 tools/shore.py` (the island's coast).
// They go into assets/shore.bin with every other rock, so shore.js draws them, thins them and makes them solid. Running it again takes the earlier ones out first: on the hill, higher than FOOT, there are no others.
import fs from 'node:fs';
import '../tests/relief.mjs';
import { terrainHeight as T, inland } from '../terrain.js';
import { X, Z, kept, floor, FLIGHTS, PADS, TEMPLES } from '../halcyon.js';
const FILE = new URL('../assets/shore.bin', import.meta.url), W = { 4: 2.4, 5: 9, 6: 2.5, 7: 1.3, 3: 21 }, H = { 4: 1.45, 5: 1.3, 6: 1.85, 7: 0.93, 3: 1.6 }, X0 = -22000, Z0 = -55000, FOOT = 6;
let seed = 61; const R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const old = fs.readFileSync(FILE), rocks = []; let gone = 0;
for (let i = 0; i < old.length; i += 16) { const x = old.readFloatLE(i), z = old.readFloatLE(i + 4), u = x - X, v = z - Z; if (u > -45 && u < 560 && v > -140 && v < 260 && T(x, z) > FOOT || kept(x, z, 2)) { gone++; continue; } rocks.push([x, z, old.subarray(i, i + 16)]); }
/** How far a place is from the nearest edge of a flight of stairs, and from the nearest floor. */
const off = (a, b, c, d, u, v) => Math.hypot(Math.max(a - u, u - b, 0), Math.max(c - v, v - d, 0));
const stairs = (u, v) => Math.min(...FLIGHTS.map(([a, b, c, w]) => off(a, b, c - w, c + w, u, v))), floors = (u, v) => Math.min(...Object.values(PADS).map(p => off(p[0], p[1], p[2], p[3], u, v)));
const laid = [], grid = new Map(), key = (u, v) => Math.floor(u / 20) * 1000 + Math.floor(v / 20), near = (u, v, f) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of grid.get(key(u + i * 20, v + j * 20)) || []) if (f(o)) return true; return false; };
/** size: metres across; cap: no higher than this (the terraces' walls stay clear above what lies before them). */
function lay(u, v, size, k, cap) {
  const x = X + u, z = Z + v, s = size / W[k], r = size * 0.48; let high = size * (0.5 + 0.3 * R()), g = T(x, z), least = g; for (let a = 0; a < 8; a++) least = Math.min(least, T(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r));
  high = Math.min(high, (cap - g) / 0.58); if (high < size * 0.28) return; const tall = high / H[k], y = Math.max(least - 0.14 * high, g - 0.5 * high), deep = 0.8 + 0.4 * R(), b = Buffer.alloc(16); b.writeFloatLE(x, 0); b.writeFloatLE(z, 4); b.writeInt16LE(Math.round(y * 100), 8); b.writeUInt16LE(Math.floor(R() * 65535), 10); b.writeUInt16LE(Math.min(65535, Math.round(s * 1000)), 12); b.writeUInt8(Math.max(1, Math.min(255, Math.round(tall / s * 50))), 14); b.writeUInt8(k + 8 * Math.round((deep - 0.5) / 0.08), 15);
  rocks.push([x, z, b]); note([u, v, size / 2]); }
/** Crags (tools/crag.py; kinds 8 and 9): the middles of their blocks with how wide and high each is, as they are made there. Every block has to miss what is built, the lowest must stand in the ground, and the tall ones are turned uphill. */
const CRAGS = { 8: [[-5.6, 2.2, 6, 8.4], [4.8, 3.4, 5.6, 10.2], [-0.4, -5.6, 4.8, 6.4], [8.4, -4.4, 4, 4.6], [-8.8, -5.4, 3.4, 4]], 9: [[-0.6, 0.8, 6.2, 8.8], [5.8, -3.8, 3, 5.2], [-4.4, -5.4, 2.7, 3.6]] }, TOP = { 8: 10.3, 9: 9 };
const note = o => { laid.push(o); const q = key(o[0], o[1]); if (grid.has(q)) grid.get(q).push(o); else grid.set(q, [o]); };
function crag(k, u, v, s, cap, close) { const gu = (T(X + u + 5, Z + v) - T(X + u - 5, Z + v)) / 10, gv = (T(X + u, Z + v + 5) - T(X + u, Z + v - 5)) / 10, steep = Math.min(Math.hypot(gu, gv), 1), turn = steep > 0.15 ? Math.atan2(-gu, -gv) + R() - 0.5 : R() * 7, c = Math.cos(turn), n = Math.sin(turn), at = CRAGS[k].map(([x, y, r, h]) => [u + (c * x - n * y) * s, v + (-n * x - c * y) * s, r * s, h]);
  if (at.some(([a, b, r]) => kept(X + a, Z + b, r * 0.92) || near(a, b, o => Math.hypot(o[0] - a, o[1] - b) < (o[2] + r) * close))) return false;
  const G = at.map(([a, b]) => T(X + a, Z + b)), foot = Math.min(...at.flatMap(([a, b, r]) => [0, 1, 2, 3, 4, 5].map(i => T(X + a + r * Math.cos(i * 1.047), Z + b + r * Math.sin(i * 1.047))))), low = Math.min(...G), mid = T(X + u, Z + v); if (low < 4) return false; const tall = Math.min(s * (0.72 + 0.25 * R() + 0.3 * steep), (cap - Math.max(mid - 1, low - 1)) / TOP[k]), y = Math.max(Math.min(mid - 0.6, foot + 2.4 * tall), low - 0.5); if (tall < 0.42 * s || at.filter(([, , , h], i) => y + h * tall > G[i] + 1.2).length < at.length * 0.6) return false;
  const b = Buffer.alloc(16); b.writeFloatLE(X + u, 0); b.writeFloatLE(Z + v, 4); b.writeInt16LE(Math.round(y * 100), 8); b.writeUInt16LE(Math.floor(((turn / (2 * Math.PI)) % 1 + 1) % 1 * 65536) % 65536, 10); b.writeUInt16LE(Math.round(s * 1000) | 32768, 12); b.writeUInt8(Math.max(1, Math.min(255, Math.round(tall / s * 50))), 14); b.writeUInt8(k - 8 + 8 * 6, 15); rocks.push([X + u, Z + v, b]); for (const [a, c_, r] of at) note([a, c_, r]); return true; }
// Largest first, then what fits between them. The round one (7) was scanned lying on the ground: its underside is a patch, which must stay out of sight, so it is only used small. The stairs and terraces are cut into crags, so close to them hardly any ground shows; on the slopes between, rocks lie in heaps.
const heap = (u, v) => { const f = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, a = u / 34, b = v / 34, i = Math.floor(a), j = Math.floor(b), x = a - i, y = b - j; return (f(i, j) * (1 - x) + f(i + 1, j) * x) * (1 - y) + (f(i, j + 1) * (1 - x) + f(i + 1, j + 1) * x) * y; };
const under = (u, v, h, r, free) => { let cap = 1e3; for (const q of Object.values(PADS)) if (off(q[0], q[1], q[2], q[3], u, v) < r && h < q[4] - 1) cap = Math.min(cap, q[4] - free); return cap; }; let big = 0;
for (const [n, k, from, to] of [[12000, 8, 1.1, 1.6], [12000, 8, 0.75, 1.1], [16000, 9, 0.75, 1.15], [12000, 9, 0.45, 0.75]]) for (let i = 0; i < n; i++) { const u = -30 + 575 * R(), v = -125 + 365 * R(), d = stairs(u, v), p = floors(u, v), h = T(X + u, Z + v);
  const belt = Math.max(1 - Math.max(0, d - 16) / 16, 1 - Math.max(0, p - 15) / 15, 0), loose = Math.max(0, heap(u, v) - 0.72) * (u > 360 ? 3 : 1); if (R() < Math.max(belt, loose)) big += crag(k, u, v, from + (to - from) * R(), under(u, v, h, 26, 1.1), belt > 0.4 ? 0.8 : 1); }
for (const [n, from, to] of [[16000, 10, 19], [20000, 5.5, 10], [26000, 2.6, 5.5], [12000, 1, 2.6]]) for (let i = 0; i < n; i++) {
  const u = -30 + 575 * R(), v = -125 + 365 * R(), x = X + u, z = Z + v, d = stairs(u, v), p = floors(u, v), size = from + (to - from) * R() ** 1.4, h = T(x, z); if (h < 4) continue;
  const belt = Math.max(1 - Math.max(0, d - 14) / 14, 1 - Math.max(0, p - 11) / 12, 0), loose = Math.max(0.02, Math.min(1, (heap(u, v) - 0.6) * 5) * (from > 9 ? 0.25 : 0.6));
  if (R() > Math.max(belt, loose) || kept(x, z, size * 0.46 + 0.4) || TEMPLES.some(t => Math.hypot(u - t[1], v - t[2]) < 20 && p < 4)) continue;
  const cap = under(u, v, h, 24, 3.6), slack = belt > 0.5 ? (from > 5 ? 0.5 : 0.62) : 0.9; if (near(u, v, o => Math.hypot(o[0] - u, o[1] - v) < (o[2] + size / 2) * slack)) continue;
  const q = R(); lay(u, v, size, size > 8 && q < 0.12 ? 5 : q < 0.5 ? 4 : q < 0.9 || size > 2.5 ? 6 : 7, cap); }
rocks.sort((a, b) => Math.floor((a[0] - X0) / 512) - Math.floor((b[0] - X0) / 512) || Math.floor((a[1] - Z0) / 512) - Math.floor((b[1] - Z0) / 512)); fs.writeFileSync(FILE, Buffer.concat(rocks.map(r => r[2])));
console.log(`${gone} taken out, ${big} crags and ${laid.length} boulders laid (each block of a crag counted); ${rocks.length} rocks in all`);
