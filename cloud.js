// The clouds for those who have to know where they are: guns, seekers, pilots and the glass of your canopy. The same shape as cloudAt() in gfx.js, from the same block of noise, without its finest wisps: change both together.
// No drawing and no three.js in here, so the tests in node fly through the same clouds as the picture shows.

/** The tiling block of noise all clouds are cut from (post.js has it worked out by a worker, so it may use nothing from outside itself): red is billows and rolls together, the other three are ever smaller cells. */
export function cloudBlock(n = 64) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = new Uint8Array(n * n * n * 4);
  const cells = f => { const p = new Float32Array(f * f * f * 3).map(rnd); return (x, y, z) => { x *= f; y *= f; z *= f; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9;   // distance to the nearest of a set of scattered points
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = (((k + c + f) % f * f + (j + b + f) % f) * f + (i + a + f) % f) * 3, dx = i + a + p[o] - x, dy = j + b + p[o + 1] - y, dz = k + c + p[o + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
    return Math.max(0, 1 - Math.sqrt(m)); }; };
  const lattice = f => { const p = new Float32Array(f * f * f).map(rnd), at = (i, j, k) => p[((k % f) * f + j % f) * f + i % f], s = t => t * t * (3 - 2 * t); return (x, y, z) => { x *= f; y *= f; z *= f; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s(x - i), v = s(y - j), w = s(z - k), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(at(i, j, k), at(i + 1, j, k), u), L(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), L(L(at(i, j, k + 1), at(i + 1, j, k + 1), u), L(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); }; };
  const w4 = cells(4), w8 = cells(8), w14 = cells(14), w20 = cells(20), s4 = lattice(4), s8 = lattice(8), s16 = lattice(16);
  for (let k = 0, o = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const x = i / n, y = j / n, z = k / n, a = w4(x, y, z), b = w8(x, y, z), c = w14(x, y, z), d = w20(x, y, z);
    const smooth = s4(x, y, z) * 0.55 + s8(x, y, z) * 0.3 + s16(x, y, z) * 0.15, bill = a * 0.6 + b * 0.3 + c * 0.1; out[o] = 255 * Math.min(1, Math.max(0, bill * 0.62 + smooth * 0.5)); out[o + 1] = 255 * b; out[o + 2] = 255 * c; out[o + 3] = 255 * d; }
  return out;
}
export const BLOCK = { data: null }; const N = 64;   // post.js fills it: worked out on another core, while the game loads
/** How the sky stands: cover as in the shader (0: not a cloud), what the pattern is shifted by, its clock, how far that is behind everybody else's (late: online all see the same clouds), and how fast ice grows in it (cold: 1 is a cool day). */
export const SKY = { cover: 0, x: 0, z: 0, t: 0, late: 0, cold: 1 };
export const LOW = 1900, HIGH = 3900;

// The red channel between the block's points, as a graphics chip reads it; round: eased from one to the next, as vol() does.
function red(u, v, w, round) {
  const x = u * N - 0.5, y = v * N - 0.5, z = w * N - 0.5, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; if (round) { a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c); }
  const i0 = i & 63, i1 = i + 1 & 63, j0 = (j & 63) * N, j1 = (j + 1 & 63) * N, k0 = (k & 63) * N * N, k1 = (k + 1 & 63) * N * N, B = BLOCK.data;
  const p = B[(k0 + j0 + i0) * 4] * (1 - a) + B[(k0 + j0 + i1) * 4] * a, q = B[(k0 + j1 + i0) * 4] * (1 - a) + B[(k0 + j1 + i1) * 4] * a, r = B[(k1 + j0 + i0) * 4] * (1 - a) + B[(k1 + j0 + i1) * 4] * a, s = B[(k1 + j1 + i0) * 4] * (1 - a) + B[(k1 + j1 + i1) * 4] * a;
  return ((p * (1 - b) + q * b) * (1 - c) + (r * (1 - b) + s * b) * c) / 255;
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How thick the cloud is at a point, 0 to 1. */
export function cloudAt(x, y, z) {
  const h = (y - LOW) / (HIGH - LOW); if (h <= 0 || h >= 1 || SKY.cover <= 0) return 0; if (!BLOCK.data) { if (globalThis.document) return 0; BLOCK.data = cloudBlock(); }
  const T = SKY.t + SKY.late, X = x + T * 11 + SKY.x, Z = z + T * 5 + SKY.z, bank = Math.min(1, Math.max(0, (red(X * 0.000021, Z * 0.000021, 0.31) - 0.42) * 4.5)), up = h / (0.3 + 0.7 * bank * bank);
  const n = red(X * 0.000085, y * 0.00012, Z * 0.000085, true) * 0.62 + red(X * 0.00031 + 0.5, y * 0.00036 + 0.5, Z * 0.00031 + 0.5, true) * 0.38;
  return Math.min(1, Math.max(0, ((n - 0.53) * 4.6 + 0.4 - (1 - SKY.cover * (0.3 + 1.5 * bank)) - 0.5 * (1 - step(0, 0.06, h - 0.13 * (1 - n))) - 0.55 * up * up) * 3.6));
}
/** How much of b the cloud between hides from a: 0 in plain sight, 1 not a trace. a, b: anything with x, y, z. */
export function veil(a, b) {
  if (SKY.cover <= 0 || (a.y < LOW && b.y < LOW) || (a.y > HIGH && b.y > HIGH)) return 0;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; let t0 = 0, t1 = 1;
  if (Math.abs(dy) > 1) { const p = (LOW - a.y) / dy, q = (HIGH - a.y) / dy; t0 = Math.max(0, Math.min(p, q)); t1 = Math.min(1, Math.max(p, q)); }      // only the stretch between the cloud's floor and its ceiling
  const len = Math.hypot(dx, dy, dz) * (t1 - t0); if (len < 1) return 0; const n = Math.min(24, Math.ceil(len / 90)); let od = 0;
  for (let i = 0; i < n && od < 4; i++) { const t = t0 + (t1 - t0) * (i + 0.5) / n; od += cloudAt(a.x + dx * t, a.y + dy * t, a.z + dz * t) * len / n * 0.0085; }
  return 1 - Math.exp(-od);
}
