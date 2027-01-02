// The world's shape, as one height function written twice: in JavaScript for physics and AI, and in GLSL so the
// graphics card can draw it without the page computing a single vertex. The two must stay line-for-line the same.
// World space: metres, +x east, +y up, -z north. Heading 0 = north.

import { ISLE } from './halcyon.js';
export const BRIDGE = { ax: -6500, bx: -4300, z: -7800, deck: 78 }; // spans two headlands west of the home base
export const LANDS = [ // cx, cz, radius, shore, relief: soft discs roughened by noise; shore = how far inland the mountains start (small = cliffs from the sea); relief scales mountain height
  [0, 9000, 15000, 0.14, 1],      // home island, with a coastal plain
  [4000, -42000, 11000, 0.03, 1], // enemy island: fjords and sea cliffs
  [-17000, -21000, 3800, 0.02, 1],
  [16000, -23000, 4800, 0.02, 1],
  [BRIDGE.ax - 500, BRIDGE.z, 760, 0.02, 0.012], // bridge headlands: low and rocky
  [BRIDGE.bx + 500, BRIDGE.z, 760, 0.02, 0.012]
];
export const FLATS = [ // cx, cz, halfX, halfZ, elevation, margin: ground levelled for airfields
  [0, -3200, 900, 1900, 18, 1500],     // home base
  [4000, -33500, 800, 1700, 22, 1400]  // enemy base
];
export const HOME = { x: 0, z: -3200, elev: 18, halfLen: 1250 };            // runway along z, centred here
export const TOWN = { x: HOME.x + 1232, z: HOME.z + 476, nx: 11, nz: 20, px: 62, pz: 72 }; // the harbour town beside the home base: a grid of streets, 8 m wide, one block to a square
export const LAMP = 4.6;   // the street lamps hang this far east of the middle of the road
// The town's outline: in each row of blocks, north to south, the first with houses on it and the one after the last. Round it lie fields and woods; lanes with cottages lead out into them
// (metres from the town's corner, from x, z to x, z; the first is the road to the airfield's gate).
const FIRST = [2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3], PAST = [6, 8, 9, 10, 11, 11, 11, 10, 11, 11, 11, 11, 10, 11, 10, 10, 9, 9, 7, 6];
export const LANES = [[-592, 0, 124, 0], [248, -330, 248, 0], [-330, 864, 0, 864], [248, 1440, 248, 1760], [682, 288, 960, 288]];
export const built = (c, r) => c >= FIRST[r] && c < PAST[r];
export const lampAt = (c, r) => [(r - 1) >> 1, r >> 1].some(q => built(c - 1, q) || built(c, q));   // lamps stand at every corner and half way between, where there is a street
export const lane = (x, z) => Math.min(...LANES.map(([a, b, c, d]) => Math.hypot(x - TOWN.x - Math.min(c, Math.max(a, x - TOWN.x)), z - TOWN.z - Math.min(d, Math.max(b, z - TOWN.z)))));   // metres to the middle of the nearest
// The same for the shaders, in metres from the town's corner. streets(): how far to the middle of the street running north, and of the one running east (99: none there), and 1 on a block with houses.
export const TOWN_GLSL = `uniform highp int uRows[${TOWN.nz}]; const vec4 LANES[${LANES.length}] = vec4[](${LANES.map(l => `vec4(${l.map(v => v + '.0')})`)});
bool built(vec2 b) { return b.x > -0.5 && b.y > -0.5 && b.x < ${TOWN.nx}.0 - 0.5 && b.y < ${TOWN.nz}.0 - 0.5 && (uRows[int(b.y)] >> int(b.x) & 1) == 1; }
vec3 streets(vec2 t) { const vec2 P = vec2(${TOWN.px}.0, ${TOWN.pz}.0); vec2 b = floor(t / P), m = t - (b + 0.5) * P, s = sign(m), g = 0.5 * P - abs(m); bool own = built(b), x = own || built(b + vec2(s.x, 0.0)), z = own || built(b + vec2(0.0, s.y));
  return vec3(x ? g.x : 99.0, z ? g.y : !x && built(b + s) ? max(g.x, g.y) : 99.0, own ? 1.0 : 0.0); }
vec2 lane(vec2 t) { vec2 o = vec2(1e3, 0.0); for (int i = 0; i < ${LANES.length}; i++) { vec4 L = LANES[i]; float d = length(t - clamp(t, L.xy, L.zw)) + (i > 0 ? 1.2 : 0.0); if (d < o.x) o = vec2(d, L.x == L.z ? t.y : t.x); } return o; }   // metres to the middle (the lanes are narrower than the road, so theirs start at 1.2), and how far along
`;
// What each block is: 0 the middle of town, 1 houses and gardens, 2 workshops (the airfield side), 3 a park, 4 the church and its green. The terrain paints the ground of a block by the same list.
export function district(c, r) { if (c === 4 && r === 9) return 4; if ((c === 6 && r === 10) || (c === 8 && r === 4) || (c === 3 && r === 15)) return 3; if (c < 2) return 2; return ((c - 5) / 3.4) ** 2 + ((r - 9.5) / 4.6) ** 2 < 1 ? 0 : 1; }
export const ENEMY_BASE = { x: 4000, z: -33500, elev: 22, halfLen: 1100 };
export const CARRIER = { x: 7000, z: -15000, deck: 20, halfLen: 167, halfW: 42, cat: [18.6, -61, -0.072], wires: [118, 106, 94, 82],   // anchored, bow to the north. cat: where an aircraft waits on the starboard bow catapult, and its heading
  // the flight deck's edges, [south of the middle, east of it] from bow to stern; the landing strip runs nine degrees to port of the ship
  star: [[-166, 16.8], [-87, 24], [-66, 41.3], [152.4, 41.3], [152.5, 27.2], [163.6, 27.2], [167.5, 0.9]], port: [[-166, -8.2], [-88.3, -14.3], [-55.8, -38.9], [-30.8, -38.9], [-10.3, -33], [63, -33], [67.6, -35.7], [85.9, -35.7], [90.2, -33.5], [133.5, -33.5], [139, -29], [139.2, -13.6], [166, -11.5], [167.5, 0.9]],
  strip: z => 8.8 - (166 - z) * 0.155 };   // the middle of the landing strip at a station z
export const edge = (T, z) => { for (let i = 1; i < T.length; i++) if (z <= T[i][0]) { const [a, b] = [T[i - 1], T[i]]; return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); } return T[T.length - 1][1]; };

const imul = Math.imul;
function hash(ix, iz) {
  let h = imul(ix, 0x27d4eb2d) ^ imul(iz, 0x165667b1);
  h = imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z) { // 4 octaves, 0..1
  let s = 0, a = 0.5;
  for (let i = 0; i < 4; i++) { s += a * vnoise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; a *= 0.5; }
  return s / 0.9375;
}
const ND = [0, 0, 0];
function noised(x, z) { // value and its gradient
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), du = 6 * fx * (1 - fx), dv = 6 * fz * (1 - fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1), k1 = b - a, k2 = c - a, k3 = a - b - c + d;
  ND[0] = a + k1 * u + k2 * v + k3 * u * v; ND[1] = du * (k1 + k3 * v); ND[2] = dv * (k2 + k3 * u);
}
// Erosion noise: each octave is damped where the slope built up so far is steep. That carves branching valleys
// and leaves sharp ridges, instead of the even lumps plain noise gives.
function erosion(x, z) {
  let s = 0, a = 0.5, dx = 0, dz = 0;
  for (let i = 0; i < 6; i++) {
    noised(x, z); dx += ND[1]; dz += ND[2];
    s += a * ND[0] / (1 + dx * dx + dz * dz);
    const nx = 1.6 * x - 1.2 * z; z = 1.2 * x + 1.6 * z; x = nx; a *= 0.5;
  }
  return s;
}
function ridge(x, z) { // 4 octaves of sharp ridges, 0..1
  let s = 0, a = 0.5;
  for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(2 * vnoise(x, z) - 1); s += a * n * n; x = x * 2.1 + 31.3; z = z * 2.1 + 4.9; a *= 0.5; }
  return s / 0.9375;
}
// The same kind of noise for the ground's colours and the woods, read from a square of 512 by 512 numbers that repeats: one texture read in the shader where the
// formula above needs four rounds of arithmetic. Each pixel holds a number and its three neighbours, ready to blend. The trees stand where the paint says wood, so they read it too.
const DOTS = 512, dots = new Uint8Array(DOTS * DOTS); for (let i = 0; i < dots.length; i++) dots[i] = hash(i % DOTS + 9000, Math.floor(i / DOTS)) * 256;
export function dotPixels() { const o = new Uint8Array(DOTS * DOTS * 4), at = (x, y) => dots[(y & DOTS - 1) * DOTS + (x & DOTS - 1)]; for (let y = 0, k = 0; y < DOTS; y++) for (let x = 0; x < DOTS; x++) { o[k++] = at(x, y); o[k++] = at(x + 1, y); o[k++] = at(x, y + 1); o[k++] = at(x + 1, y + 1); } return o; }
export function snoise(x, z) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), at = (a, b) => dots[(b & DOTS - 1) * DOTS + (a & DOTS - 1)] / 255, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function sfbm(x, z) { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * snoise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; a *= 0.5; } return s / 0.9375; }
export const DOTS_GLSL = `uniform sampler2D uDots;
float sNoise(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); vec4 h = texelFetch(uDots, ivec2(i) & 511, 0); return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y); }
float sFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * sNoise(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; } return s / 0.9375; }
vec3 sNoiseD(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); vec4 h = texelFetch(uDots, ivec2(i) & 511, 0); float a = h.x - h.y - h.z + h.w; return vec3(mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y), du.x * (h.y - h.x + a * u.y), du.y * (h.z - h.x + a * u.x)); }`;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Relief: an erosion simulation run offline (tools/terrain.py) carved valleys and gullies into the formula's hills. Its change in height is two bytes per
// 24 m cell (assets/relief.png), added here and, as a texture, in the shader. Until the picture has loaded both sides add nothing, so they always agree.
export const RELIEF = { x0: -22000, z0: -55000, cell: 24, nx: 1840, nz: 3380, unit: 0.05, data: null, shore: null, fresh: null, edge: 0 };   // data: Int16Array of height change in `unit` metres; shore, fresh: how far the sea's shore and the edge of a river or lake are, one byte a cell
/** The sea with the bridge's two islands is the picture alone, over a flat bed: the formula's cones have an edge under water there, and an edge inside one of the picture's cells comes out as a ditch across the land. */
export const ALONE = { x: -9088, z: -9592, w: 7008, d: 3504, bed: -40 };
/** Metres inland (below nothing at sea), up to 254; a wild guess on the plain formula. */
export function inland(x, z) { const R = RELIEF; if (!R.shore) return terrainHeight(x, z) * 12; const i = Math.floor((x - R.x0) / R.cell), j = Math.floor((z - R.z0) / R.cell); return i < 0 || j < 0 || i >= R.nx || j >= R.nz ? -254 : (R.shore[j * R.nx + i] - 128) * 2; }
/** Metres from the edge of a river or a lake, below nothing in the water; the land lies level with its surface there (tools/rivers.py). */
export function fresh(x, z) { const R = RELIEF; if (!R.fresh) return 64; const fx = (x - R.x0) / R.cell - 0.5, fz = (z - R.z0) / R.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= R.nx - 1 || j >= R.nz - 1) return 64;
  const u = fx - i, v = fz - j, k = j * R.nx + i, D = R.fresh; return (((D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + R.nx] * (1 - u) + D[k + R.nx + 1] * u) * v) - 128) * 0.5; }
function carve(x, z) { const R = RELIEF, fx = (x - R.x0) / R.cell - 0.5, fz = (z - R.z0) / R.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= R.nx - 1 || j >= R.nz - 1) return 0;
  const u = fx - i, v = fz - j, k = j * R.nx + i, D = R.data; return ((D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + R.nx] * (1 - u) + D[k + R.nx + 1] * u) * v) * R.unit; }
/** Whether there is open water on a river or a lake: in winter they are frozen and bear, in the desert only the middle of the salt lakes is left (EDGE: how far in from the shore it begins). by widens it, for maps. */
export const EDGE = { desert: -45, winter: -99 }, wet = (x, z, by = 0, edge = RELIEF.edge) => fresh(x, z) < edge + by;
/** The height of the land. Where fresh water lies it is level from cell to cell of the relief: the formula has folds finer than those, and a lake came out in hills. */
export function terrainHeight(x, z) { const w = fresh(x, z); if (w >= 14) return hills(x, z);
  const R = RELIEF, fx = (x - R.x0) / R.cell - 0.5, fz = (z - R.z0) / R.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = smooth(2, 14, w), a = R.x0 + (i + 0.5) * R.cell, b = R.z0 + (j + 0.5) * R.cell, c = a + R.cell, d = b + R.cell;
  return (k && hills(x, z) * k) + (1 - k) * ((hills(a, b) * (1 - u) + hills(c, b) * u) * (1 - v) + (hills(a, d) * (1 - u) + hills(c, d) * u) * v); }
function hills(x, z) {
  if (RELIEF.data && x >= ALONE.x && x < ALONE.x + ALONE.w && z >= ALONE.z && z < ALONE.z + ALONE.d) return ALONE.bed + carve(x, z);
  if (RELIEF.data && x >= ISLE.x && x < ISLE.x + ISLE.w && z >= ISLE.z && z < ISLE.z + ISLE.d) return ISLE.bed + carve(x, z);
  let c = -9, shore = 0.1, relief = 1;
  for (const L of LANDS) { const v = 1 - Math.hypot(x - L[0], z - L[1]) / L[2]; if (v > c) { c = v; shore = L[3]; relief = L[4]; } }
  c += (fbm(x / 6000, z / 6000) - 0.5) * 0.5;
  let h;
  if (c > 0) {
    const m = smooth(shore, shore + 0.42, c);
    h = 70 * c + (1500 * ridge(x / 4200, z / 4200) + 2600 * erosion(x / 5200, z / 5200)) * m * (0.25 + 0.75 * m) * relief;
  } else h = Math.max(-300, c * 900);
  for (const F of FLATS) {
    const dx = Math.max(Math.abs(x - F[0]) - F[2], 0), dz = Math.max(Math.abs(z - F[1]) - F[3], 0);
    const t = smooth(0, F[5], Math.hypot(dx, dz));
    h = F[4] + (h - F[4]) * t;
  }
  return RELIEF.data ? h + carve(x, z) : h;
}

// The swell: direction (times waves in a metre), speed of its phase, height. The sea's shaders are written from this list, and what floats rides on the same waves.
export const WAVES = [[1, 0.3, 64, 0.55], [0.6, 0.8, 37, 0.32], [-0.5, 1, 21, 0.17], [1, -0.4, 12, 0.09], [0.2, 1, 6.5, 0.045], [-0.9, 0.5, 3.4, 0.022]] // direction x, z, wavelength, amplitude
  .map(([x, z, L, A]) => { const l = Math.hypot(x, z), k = 2 * Math.PI / L; return [x / l * k, z / l * k, Math.sqrt(9.81 * k), A]; });
/** How high the water stands at a place, in metres, for a swell of full height. The first four waves are drawn as real height; the rest are only ripples. */
export function swell(x, z, t) { let y = 0; for (let i = 0; i < 4; i++) { const w = WAVES[i]; y += w[3] * Math.sin(w[0] * x + w[1] * z - w[2] * t); } return y; }

// How far the land rises and falls round a place, in metres.
export function tilt(x, z, r) { let lo = 1e9, hi = -1e9; for (let i = 0; i < 9; i++) { const a = i * 0.7854, k = i < 8 ? r : 0, h = Math.max(0, terrainHeight(x + Math.cos(a) * k, z + Math.sin(a) * k)); if (h < lo) lo = h; if (h > hi) hi = h; } return hi - lo; }

// What an aircraft's wheels or belly would meet at (x, z): height and kind. y is where the aircraft is: beside the hull, under the deck's edge, it is the sea.
export function surface(x, z, y = Infinity) {
  const C = CARRIER;
  if (y > C.deck - 4 && Math.abs(x - C.x) < C.halfW && Math.abs(z - C.z) < C.halfLen && x - C.x < edge(C.star, z - C.z) && x - C.x > edge(C.port, z - C.z)) return { h: C.deck, kind: 'deck' };
  for (const B of [HOME, ENEMY_BASE]) {
    if (Math.abs(x - B.x) < 30 && Math.abs(z - B.z) < B.halfLen) return { h: B.elev, kind: 'runway' };
    if (x - B.x > 30 && x - B.x < 420 && Math.abs(z - B.z) < 700) return { h: B.elev, kind: 'runway' }; // taxiway and apron
  }
  const h = terrainHeight(x, z);
  return h <= 0 ? { h: 0, kind: 'water' } : { h, kind: wet(x, z) ? 'water' : 'ground' };
}

const vec = (a, n) => a.map(v => `vec${n}(${v.map(x => x.toFixed(1)).join(', ')})`).join(', ');
export const TERRAIN_GLSL = `
uniform sampler2D uRelief, uReliefN; uniform vec4 uReliefBox; uniform float uReliefOn;   // height change, and normal + sky visibility, from the erosion bake (grey and flat until loaded)
const vec4 LANDS[${LANDS.length}] = vec4[](${vec(LANDS.map(l => l.slice(0, 3).concat(l[3] * 1000)), 4)}); // shore x1000
const float RELIEF[${LANDS.length}] = float[](${LANDS.map(l => l[4].toFixed(3)).join(', ')});
const vec4 FLAT_A[${FLATS.length}] = vec4[](${vec(FLATS.map(f => f.slice(0, 4)), 4)});
const vec2 FLAT_B[${FLATS.length}] = vec2[](${vec(FLATS.map(f => f.slice(4)), 2)});
float tHash(int ix, int iz) {
  uint h = (uint(ix) * 0x27d4eb2dU) ^ (uint(iz) * 0x165667b1U);
  h = (h ^ (h >> 15)) * 0x2c1b3c6dU;
  h = (h ^ (h >> 12)) * 0x297a2d39U;
  return float(h ^ (h >> 15)) / 4294967296.0;
}
float tNoise(vec2 p) {
  vec2 i = floor(p), f = p - i; ivec2 q = ivec2(i);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = tHash(q.x, q.y), b = tHash(q.x + 1, q.y), c = tHash(q.x, q.y + 1), d = tHash(q.x + 1, q.y + 1);
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float tFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * tNoise(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; } return s / 0.9375; }
vec3 tNoiseD(vec2 p) {
  vec2 i = floor(p), f = p - i; ivec2 q = ivec2(i);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = tHash(q.x, q.y), b = tHash(q.x + 1, q.y), c = tHash(q.x, q.y + 1), d = tHash(q.x + 1, q.y + 1), k1 = b - a, k2 = c - a, k3 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k3 * u.x * u.y, du.x * (k1 + k3 * u.y), du.y * (k2 + k3 * u.x));
}
float tErosion(vec2 p) {
  float s = 0.0, a = 0.5; vec2 d = vec2(0.0);
  for (int i = 0; i < 6; i++) { vec3 n = tNoiseD(p); d += n.yz; s += a * n.x / (1.0 + dot(d, d)); p = vec2(1.6 * p.x - 1.2 * p.y, 1.2 * p.x + 1.6 * p.y); a *= 0.5; }
  return s;
}
float tRidge(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(2.0 * tNoise(p) - 1.0); s += a * n * n; p = p * 2.1 + vec2(31.3, 4.9); a *= 0.5; } return s / 0.9375; }
float hills(vec2 p) {
  vec2 al = p - vec2(${ALONE.x}.0, ${ALONE.z}.0); if (uReliefOn > 0.5 && min(al.x, al.y) >= 0.0 && al.x < ${ALONE.w}.0 && al.y < ${ALONE.d}.0) return ${ALONE.bed}.0 + textureLod(uRelief, (p - uReliefBox.xy) * uReliefBox.zw, 0.0).r;
  al = p - vec2(${ISLE.x}.0, ${ISLE.z}.0); if (uReliefOn > 0.5 && min(al.x, al.y) >= 0.0 && al.x < ${ISLE.w}.0 && al.y < ${ISLE.d}.0) return ${ISLE.bed}.0 + textureLod(uRelief, (p - uReliefBox.xy) * uReliefBox.zw, 0.0).r;
  float c = -9.0, shore = 0.1, relief = 1.0;
  for (int i = 0; i < ${LANDS.length}; i++) { float v = 1.0 - distance(p, LANDS[i].xy) / LANDS[i].z; if (v > c) { c = v; shore = LANDS[i].w * 0.001; relief = RELIEF[i]; } }
  c += (tFbm(p / 6000.0) - 0.5) * 0.5;
  float h;
  if (c > 0.0) {
    float m = smoothstep(shore, shore + 0.42, c);
    h = 70.0 * c + (1500.0 * tRidge(p / 4200.0) + 2600.0 * tErosion(p / 5200.0)) * m * (0.25 + 0.75 * m) * relief;
  } else h = max(-300.0, c * 900.0);
  for (int i = 0; i < ${FLATS.length}; i++) {
    vec2 d = max(abs(p - FLAT_A[i].xy) - FLAT_A[i].zw, 0.0);
    h = mix(FLAT_B[i].x, h, smoothstep(0.0, FLAT_B[i].y, length(d)));
  }
  return h + textureLod(uRelief, (p - uReliefBox.xy) * uReliefBox.zw, 0.0).r;
}
float terrainH(vec2 p) {   // level where fresh water lies, as in terrainHeight(); one place that asks for hills(), or the chip gets the whole formula five times over
  float w = uReliefOn > 0.5 ? textureLod(uReliefN, (p - uReliefBox.xy) * uReliefBox.zw, 0.0).a * 127.5 - 64.0 : 64.0, k = smoothstep(2.0, 14.0, w), s = 0.0; vec2 c = (p - uReliefBox.xy) / ${RELIEF.cell}.0 - 0.5, f = fract(c); int n = k < 1.0 ? 5 : 1;
  for (int i = 0; i < n; i++) { bool own = i == 4 || n == 1; vec2 b = vec2(i & 1, i >> 1 & 1), g = mix(1.0 - f, f, b); s += (own ? k : (1.0 - k) * g.x * g.y) * hills(own ? p : uReliefBox.xy + (floor(c) + 0.5 + b) * ${RELIEF.cell}.0); }
  return s;
}`;
