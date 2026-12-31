// The bridge and its two islands: every road lies on its ground, lamps stand beside it, the farms' yards are level, the bridge comes ashore at the road's height, ships and aircraft fit under it,
// and its lamps hang where lamplight() in gfx.js thinks they do. Unlike the other tests this one reads the relief picture: without it the islands are the formula's round mounds.
import fs from 'fs';
import { inflateSync } from 'zlib';
import { RELIEF, terrainHeight as H, BRIDGE } from '../terrain.js';
import { WAYS, POSTS, QUAY, ARM, track } from '../isles.js';
import { LIGHTS, cable } from '../bridge.js';

{ // 8-bit RGB, not interlaced
  const f = fs.readFileSync(new URL('../assets/relief.png', import.meta.url)), idat = []; let w, h, at = 8;
  while (at < f.length) { const n = f.readUInt32BE(at), kind = f.toString('latin1', at + 4, at + 8), d = f.subarray(at + 8, at + 8 + n); if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== 2 || d[12]) throw new Error('relief.png: not plain 8-bit RGB'); } if (kind === 'IDAT') idat.push(d); at += n + 12; }
  const raw = inflateSync(Buffer.concat(idat)), row = w * 3, p = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) { const t = raw[y * (row + 1)]; for (let x = 0, i = y * row; x < row; x++, i++) { const a = x > 2 ? p[i - 3] : 0, b = y ? p[i - row] : 0, c = x > 2 && y ? p[i - row - 3] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p[i] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][t]; } }
  RELIEF.data = Int16Array.from({ length: w * h }, (_, i) => p[i * 3] * 256 + p[i * 3 + 1] - 32768);
}
let bad = 0; const ok = (name, good, what) => { console.log(good ? 'ok  ' : 'BAD ', name, what); if (!good) bad++; };
const X = (BRIDGE.ax + BRIDGE.bx) / 2, Z = BRIDGE.z;

let worst = [0]; WAYS.forEach((way, i) => way.forEach(([x, z, y]) => { const d = Math.abs(H(x, z) - y); if (d > worst[0]) worst = [d, i, x | 0, z | 0]; }));
ok('roads lie on the ground', worst[0] < 1.2, `at most ${worst[0].toFixed(2)} m off (road ${worst[1]} at ${worst[2]}, ${worst[3]})`);
let steep = 0; for (const way of WAYS) for (let k = 1; k < way.length; k++) steep = Math.max(steep, Math.abs(way[k][2] - way[k - 1][2]) / (way[k][3] - way[k - 1][3]));
ok('no road is steeper than one in five', steep < 0.2, (steep * 100).toFixed(0) + ' %');
const foot = Math.max(...POSTS.map(([x, y, z]) => z > QUAY.z0 && z < QUAY.z1 && x > QUAY.x0 && x < QUAY.x1 ? 0 : Math.abs(H(x, z) - y))), near = Math.min(...POSTS.map(([x, , z]) => Math.min(...WAYS.flatMap(w => w.map(p => Math.hypot(p[0] - x, p[1] - z) - w.w)))));
ok('street lamps stand on land beside the road', foot < 1 && near > 0.4, `feet at most ${foot.toFixed(1)} m off, nearest to the tarmac ${near.toFixed(1)} m`);
for (const s of [-1, 1]) { const x = X + s * (BRIDGE.bx - X + 40), d = H(x + s * 6, Z) - BRIDGE.deck; ok('the bridge comes ashore level', Math.abs(d) < 1.2, d.toFixed(2) + ' m'); }
let bed = -1e9; for (let u = -640; u <= 640; u += 10) bed = Math.max(bed, H(X + u, Z)); ok('deep water between the towers', bed < -8, bed.toFixed(0) + ' m');
let over = 1e9; for (let u = -770; u <= 770; u += 5) over = Math.min(over, cable(u) - BRIDGE.deck); ok('the cable stays above the road', over > 4, over.toFixed(1) + ' m');
ok('bridge lamps where the light is', LIGHTS.every(([x, y, z]) => ((x - X + 20) % 40 + 40) % 40 < 0.01 && Math.abs(y - BRIDGE.deck - 7.8) < 0.01 && Math.abs(Math.abs(z - Z) - 7.55) < 0.01), LIGHTS.length + ' lamps');
for (const [x, z] of [[-7960, -7455], [-7485, -7850], [-3560, -8190], [-3335, -8345], [-3572, -7236], [-3120, -7968]]) { let a = 1e9, b = -1e9; for (let i = 0; i < 16; i++) for (const r of [12, 26]) { const h = H(x + r * Math.cos(i * Math.PI / 8), z + r * Math.sin(i * Math.PI / 8)); a = Math.min(a, h); b = Math.max(b, h); } ok('a level farmyard', b - a < 2.5, `${x}, ${z}: ${(b - a).toFixed(1)} m`); }
const quay = Math.max(H((QUAY.x0 + QUAY.x1) / 2, QUAY.z1 + 25), H(QUAY.x0 + 30, QUAY.z1 + 25)), mouth = H(ARM.head[0] + 60, ARM.head[1]); ok('a boat can lie at the quay', quay < -1.5 && mouth < -1.5, `${quay.toFixed(1)} m and ${mouth.toFixed(1)} m in the mouth`);
ok('no tree on a road', WAYS.every(w => w.every(p => track(p[0], p[1]) < 4.5)), '');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
