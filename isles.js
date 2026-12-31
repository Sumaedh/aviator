// The two islands the bridge stands between: their roads, village and hamlet, and where the bridge comes ashore. Their shape is in the relief picture (tools/isles.py puts it there, and
// levels the ground under everything listed here): the formula in terrain.js knows them only as two round mounds.
import * as THREE from 'three';
import { BRIDGE } from './terrain.js';

const TURN = 6.4, D = BRIDGE.deck, W = BRIDGE.ax - 40, E = BRIDGE.bx + 40, Z = BRIDGE.z;   // the deck ends on land at W and E
/** Roads: half the width of the tarmac, and points on the middle line: x, z, height. The first two are the through road: from one end of the bridge to the quay, from the other to the beach. */
export const ROADS = [
  { w: 4, p: [[W, Z, D], [-6640, -7800, 77.6], [-6780, -7835, 75.5], [-6930, -7850, 71], [-7080, -7815, 65], [-7205, -7725, 57], [-7262, -7600, 47.5], [-7225, -7478, 37.5], [-7120, -7474, 28.5], [-7010, -7476, 20], [-6905, -7440, 11.5], [-6862, -7370, 6.6], [-6885, -7318, 5.2], [-6960, -7345, 4.6], [-7060, -7372, 4.6], [-7150, -7345, 4.8], [-7205, -7280, 5.4]] },
  { w: 4, p: [[E, Z, D], [-4160, -7800, 77.6], [-4020, -7775, 74.5], [-3870, -7710, 67], [-3710, -7680, 59], [-3615, -7745, 57], [-3500, -7808, 54.5], [-3370, -7855, 46], [-3220, -7885, 34], [-3060, -7905, 20], [-2930, -7935, 10], [-2852, -7975, 6], [-2830, -8035, 4.8], [-2850, -8100, 4.6]] },
  { w: 2.6, p: [[-7080, -7815, 65], [-7200, -7870, 66], [-7340, -7880, 64], [-7480, -7830, 58], [-7620, -7760, 52], [-7760, -7690, 45], [-7880, -7590, 36], [-7960, -7470, 27]] },
  { w: 2.6, p: [[-3710, -7680, 59], [-3680, -7800, 60], [-3700, -7930, 61], [-3660, -8060, 58], [-3560, -8170, 53], [-3440, -8240, 46], [-3330, -8330, 38]] },
  { w: 2.6, p: [[-3710, -7680, 59], [-3695, -7580, 55], [-3645, -7470, 47], [-3610, -7360, 37], [-3570, -7250, 27]] },
  { w: 2.2, p: [[-3500, -7808, 54.5], [-3474, -7765, 54.6], [-3437, -7717, 52.2]] },   // to the gate of the lighthouse (SITE in skerry.js)
  { w: 2.6, p: [[-6905, -7440, 11.5], [-6985, -7404, 10.4], [-7035, -7406, 9.4], [-7075, -7410, 9.5], [-7140, -7392, 9.5]] },   // the upper street of the village
  ...[[-7209, -7275, 5.4], [-2852, -8106, 4.6]].map(([x, z, h]) => ({ w: 2.6, p: Array.from({ length: 13 }, (_, i) => [x + TURN * Math.cos(i * Math.PI / 6), z - TURN * Math.sin(i * Math.PI / 6), h]) })),   // where the through road ends, a round of grass to turn at
  { w: 3.2, p: [[-7050, -7370, 4.6], [-7050, -7352, 4.6], [-7050, -7332, 4.6]] }   // down to the quay
];
const lerp = (a, b, t) => a + (b - a) * t;
/** A road as short straight pieces of about 6 m: [x, z, height, how far along]. */
export const WAYS = ROADS.map(({ w, p }) => { const out = []; let s = 0; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 6);
  for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, q = [0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)), l = out.at(-1); if (l) s += Math.hypot(q[0] - l[0], q[1] - l[1]); out.push([q[0], q[1], lerp(b[2], c[2], t * t * (3 - 2 * t) * 0.35 + t * 0.65), s]); } }
  return Object.assign(out, { w, len: s }); });
/** `s` metres along a road: [x, z, height, and the way it leads there (x, z)]. */
export function mark(way, s) { let k = 1; while (k < way.length - 1 && way[k][3] < s) k++; const a = way[k - 1], b = way[k], l = b[3] - a[3], t = (s - a[3]) / l; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
/** The harbour in the western cove: the quay (x and z from, to; the height of its top) and the arm that keeps the sea out: [x from, to, z from, to], its top and the wall along its outside. */
export const QUAY = { x0: -7122, x1: -6962, z0: -7335, z1: -7288, y: 4.6 }, ARM = { boxes: [[-7130, -7122, -7312, -7192], [-7122, -7068, -7200, -7192]], y: 3.6, wall: 5.1, head: [-7065, -7196] };
export const BASIN = [-7124, -6976, -7300, -7190];   // the water inside the breakwater, where no swell comes: x from, x to, z from, z to
/** Street lamps in the village, on the quay and in the hamlet: where each stands, x, y, z, and which way its arm leans (x, z). Weather.js draws them, lamplight() in gfx.js lights the ground. */
export const POSTS = [...[1345, 1380, 1415, 1450, 1484, 1518, 1552, 1586, 1620, 1654, 1688, 1722, 1756, 1790].map(s => [0, s, 1, 5.2]), ...[40, 85, 130, 175, 220].map(s => [6, s, 1, 3.6]), ...[1452, 1492, 1532, 1572, 1610].map(s => [1, s, 1, 5.2])].map(([w, s, side, off]) => { const [x, z, h, a, b] = mark(WAYS[w], s); return [x + b * off * side, h, z - a * off * side, -b * side, a * side]; })
  .concat([-7105, -7070, -7035, -7000].map(x => [x, QUAY.y, QUAY.z1 - 1.6, 0, -1]));

// The same roads as a picture over both islands, one point every 4 m, for the terrain shader, the grass and the trees: red and green lead to the middle of the nearest road (12 m either way), blue is how far off it is (quarter
// metres, a narrow road counts as so much further, and it grows twice as fast past the verge), alpha how much narrower the road is than the widest; 255: nothing but rock and turf grows here.
const C = 4, X0 = -9088, Z0 = -9592, NX = 1752, NZ = 876, data = new Uint8Array(NX * NZ * 4).fill(255);
/** Kept grass round the houses: x, z, how far. */
export const GREENS = [[-7010, -7410, 150], [-2850, -8060, 90], [-3425, -7705, 34], [-7960, -7455, 58], [-7485, -7850, 54], [-3560, -8190, 54], [-3335, -8345, 54], [-3572, -7236, 54], [-3120, -7968, 50], [W + 42, Z, 58], [E - 42, Z, 58]];
/** Skerries and islets off the coast: x, z, how far. */
export const ROCKS = [[-7695, -9000, 90], [-7300, -9045, 80], [-8255, -8630, 80], [-8330, -8435, 110], [-8395, -8300, 70], [-7178, -6760, 90], [-4023, -8683, 80], [-3250, -8915, 100]];
{ const near = new Float32Array(NX * NZ).fill(1e9), each = (x, z, r, f) => { for (let j = Math.max(0, Math.floor((z - r - Z0) / C)); j <= Math.min(NZ - 1, (z + r - Z0) / C); j++) for (let i = Math.max(0, Math.floor((x - r - X0) / C)); i <= Math.min(NX - 1, (x + r - X0) / C); i++) f(j * NX + i, X0 + (i + 0.5) * C, Z0 + (j + 0.5) * C); };
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  const code = v => Math.min(255, Math.max(0, Math.round((v / 12 + 1) * 127.5))), far = d => d < 10 ? d : 10 + (d - 10) * 2.2;
  for (const way of WAYS) for (let k = 1; k < way.length; k++) { const [ax, az] = way[k - 1], [bx, bz] = way[k], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz, f = way.w < 4 ? 1 : 4 / (4 + 5.2 * (1 - Math.min(1, Math.max(0, (way[k][3] - 8) / 80))));   // where it leaves the bridge the through road is still four lanes wide
    each((ax + bx) / 2, (az + bz) / 2, 40, (n, x, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / l2)), dx = ax + ux * t - x, dz = az + uz * t - z, d = Math.hypot(dx, dz) * f + 4 - way.w; if (d >= near[n]) return; near[n] = d; data.set([code(dx * f), code(dz * f), Math.min(255, Math.round(far(d) * 4)), Math.round((4 - way.w) * 63)], n * 4); }); }
  for (const [x0, z0, r] of GREENS) each(x0, z0, r + 30, (n, x, z) => { data[n * 4 + 2] = Math.min(data[n * 4 + 2], Math.max(56, (14 + (Math.hypot(x - x0, z - z0) - r + 8) * 1.3) * 4)); });
  for (const [x0, z0, r] of ROCKS) each(x0, z0, r, (n, x, z) => { if (Math.hypot(x - x0, z - z0) < r) data[n * 4 + 3] = 255; }); }
export const ISLES = { value: Object.assign(new THREE.DataTexture(data, NX, NZ), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true }) };
/** Metres to the middle of the nearest road here, as the picture has it (its verge and gardens drawn in), and -1 on bare rock. */
export function track(x, z) { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); if (i < 0 || j < 0 || i >= NX || j >= NZ) return 99; const n = (j * NX + i) * 4; return data[n + 3] === 255 ? -1 : data[n + 2] / 4; }
export const ISLES_GLSL = `uniform sampler2D uIsles;
 vec2 isle(vec2 p) { vec2 at = (p - vec2(${X0}.0, ${Z0}.0)) / vec2(${NX * C}.0, ${NZ * C}.0); if (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) return vec2(1e3, 0.0);   // metres to the middle of the road, and whether this is bare rock
  vec4 t = textureLod(uIsles, at, 0.0); return vec2(max(length(t.xy * 2.0 - 1.0) * 12.0 + min(t.a, 0.4) * 4.048, t.b * 63.75 - 2.5), step(0.75, t.a)); }`;
