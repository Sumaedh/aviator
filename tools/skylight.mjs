// How high the ground lies under the town and the airbase, for tools/skylight.py: node tools/skylight.mjs <out.f32>
import fs from 'fs'; import './../tests/relief.mjs'; import { terrainHeight } from '../terrain.js'; import { BOXES, CELL } from '../skylight.js';
const M = 60, out = []; for (const [x, z, w, d] of BOXES) for (let j = -M; j < d + M; j++) for (let i = -M; i < w + M; i++) out.push(terrainHeight(x + (i + 0.5) * CELL, z + (j + 0.5) * CELL));
fs.writeFileSync(process.argv[2], new Float32Array(out)); console.log(out.length);
