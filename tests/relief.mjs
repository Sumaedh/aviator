// For the tests that need the land as it is played: reads assets/relief.png (8-bit RGB, not interlaced) into RELIEF as loadRelief() in gfx.js does.
import fs from 'fs';
import { inflateSync } from 'zlib';
import { RELIEF } from '../terrain.js';

const f = fs.readFileSync(new URL('../assets/relief.png', import.meta.url)), idat = []; let w, h, at = 8;
while (at < f.length) { const n = f.readUInt32BE(at), kind = f.toString('latin1', at + 4, at + 8), d = f.subarray(at + 8, at + 8 + n); if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== 2 || d[12]) throw new Error('relief.png: not plain 8-bit RGB'); } if (kind === 'IDAT') idat.push(d); at += n + 12; }
const raw = inflateSync(Buffer.concat(idat)), row = w * 3, p = Buffer.alloc(row * h);
for (let y = 0; y < h; y++) { const t = raw[y * (row + 1)]; for (let x = 0, i = y * row; x < row; x++, i++) { const a = x > 2 ? p[i - 3] : 0, b = y ? p[i - row] : 0, c = x > 2 && y ? p[i - row - 3] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p[i] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][t]; } }
RELIEF.data = Int16Array.from({ length: w * h }, (_, i) => p[i * 3] * 256 + p[i * 3 + 1] - 32768);
RELIEF.shore = Uint8Array.from({ length: w * h }, (_, i) => p[i * 3 + 2]);
