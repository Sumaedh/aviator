// heights of the formula terrain on the relief grid, and the cells the bake must leave alone (sea and shore, airfields, the town, the bridge ends)
import { terrainHeight, FLATS, HOME, BRIDGE, RELIEF } from '../terrain.js'; import { writeFileSync } from 'fs';
const { x0, z0, cell, nx, nz } = RELIEF, H = new Float32Array(nx * nz), L = new Uint8Array(nx * nz);
const boxes = [...FLATS.map(F => [F[0], F[1], F[2] + F[5] + 250, F[3] + F[5] + 250]), [HOME.x + 1600, HOME.z + 1200, 900, 1300], [BRIDGE.ax - 500, BRIDGE.z, 1300, 1000], [BRIDGE.bx + 500, BRIDGE.z, 1300, 1000]];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, h = terrainHeight(x, z); H[j * nx + i] = h; L[j * nx + i] = h < 3 || boxes.some(b => Math.abs(x - b[0]) < b[2] && Math.abs(z - b[1]) < b[3]) ? 1 : 0; }
writeFileSync('/tmp/bake/h.f32', Buffer.from(H.buffer)); writeFileSync('/tmp/bake/lock.u8', L); console.log(nx, nz, cell);
