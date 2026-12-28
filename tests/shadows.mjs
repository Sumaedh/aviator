// Mountain shadows: the one-sweep method in gfx.js must agree with marching a ray toward the sun from each point.
import { terrainHeight } from '../terrain.js';
import { shadowHeights } from '../gfx.js';
const x0 = -22000, z0 = -55000, nx = 384, nz = 705, cell = 115, heights = new Float32Array(nx * nz); let ok = true;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) heights[j * nx + i] = Math.max(0, terrainHeight(x0 + i * cell, z0 + j * cell));
const H = (x, z) => { const fi = (x - x0) / cell, fj = (z - z0) / cell, i = Math.floor(fi), j = Math.floor(fj); if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return -1e4; const u = fi - i, v = fj - j, k = j * nx + i; return heights[k] * (1 - u) * (1 - v) + heights[k + 1] * u * (1 - v) + heights[k + nx] * (1 - u) * v + heights[k + nx + 1] * u * v; };
for (const [name, elev, az] of [['golden', 8, 318], ['day', 42, 200], ['dusk', 3, 300], ['storm', 24, 160], ['east', 15, 90], ['south', 30, 180]]) {
  const el = elev * Math.PI / 180, a = az * Math.PI / 180, dir = { x: Math.sin(a) * Math.cos(el), y: Math.sin(el), z: -Math.cos(a) * Math.cos(el) }, hs = shadowHeights(heights, nx, nz, cell, dir), flat = Math.hypot(dir.x, dir.z), tan = dir.y / flat;
  let agree = 0, tot = 0, dark = 0;
  for (let k = 0; k < 6000; k++) { const i = 5 + (k * 7919) % (nx - 10), j = 5 + (k * 104729) % (nz - 10), h0 = heights[j * nx + i]; if (h0 <= 0 && k % 5) continue;
    let block = -1e4; for (let d = cell; d < 45000; d += cell * 0.5) block = Math.max(block, H(x0 + i * cell + dir.x / flat * d, z0 + j * cell + dir.z / flat * d) - d * tan);
    const shade = h0 < block - 25, sun = h0 > block + 25; if (!shade && !sun) continue;                          // leave out points on the shadow's edge
    tot++; if (shade) dark++; if (shade === h0 < hs[j * nx + i] - 25 && sun === h0 > hs[j * nx + i] + 25) agree++; }
  const pct = agree / tot * 100; console.log(name.padEnd(7), 'agreement', pct.toFixed(1) + '%', 'of', tot, 'points;', (dark / tot * 100).toFixed(0) + '% in shadow'); if (pct < 97) ok = false; }
console.log(ok ? 'all passed' : 'FAILED'); process.exit(ok ? 0 : 1);
