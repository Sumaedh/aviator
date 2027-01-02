// For the tests that need the land as it is played: reads assets/relief.png and fresh.png (8 bits a channel, not interlaced) into RELIEF as loadRelief() in gfx.js does.
import fs from 'fs';
import { inflateSync } from 'zlib';
import { RELIEF } from '../terrain.js';

function png(name, deep) { const f = fs.readFileSync(new URL('../assets/' + name, import.meta.url)), idat = []; let w, h, at = 8;
  while (at < f.length) { const n = f.readUInt32BE(at), kind = f.toString('latin1', at + 4, at + 8), d = f.subarray(at + 8, at + 8 + n); if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== (deep === 3 ? 2 : 0) || d[12]) throw new Error(name + ': not a plain picture of 8 bits a channel'); } if (kind === 'IDAT') idat.push(d); at += n + 12; }
  const raw = inflateSync(Buffer.concat(idat)), row = w * deep, p = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) { const t = raw[y * (row + 1)]; for (let x = 0, i = y * row; x < row; x++, i++) { const a = x >= deep ? p[i - deep] : 0, b = y ? p[i - row] : 0, c = x >= deep && y ? p[i - row - deep] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p[i] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][t]; } }
  return { w, h, p }; }
const { w, h, p } = png('relief.png', 3);
RELIEF.data = Int16Array.from({ length: w * h }, (_, i) => p[i * 3] * 256 + p[i * 3 + 1] - 32768);
RELIEF.shore = Uint8Array.from({ length: w * h }, (_, i) => p[i * 3 + 2]);
RELIEF.fresh = new Uint8Array(png('fresh.png', 1).p);
