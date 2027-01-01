// Halcyon: an island of its own in the open sea north-east of home, and the old temple hill on its western side. Stairs climb from a quay over four terraces to the great temple.
// What is laid out where is written once, here: the land under it (tools/halcyon_land.py), the models (tools/halcyon.py), what stands on it, its visitors and the test all read this.
// Everything stands square to the land's 24 m cells. u: metres east of the quay, which is uphill; v: metres south, which is to the right of whoever climbs; h: metres above the sea.
export const ISLE = { x: 4880, z: -9208, w: 2280, d: 2112, bed: -40 };   // the sea round it: in this box the land is a flat bed and the relief picture, nothing else (see ALONE in terrain.js)
export const X = 5470, Z = -8150;
/** Level floors: u from, to, v from, to, height. */
export const PADS = { quay: [-14, 10, -20, 20, 3], first: [40, 56, -20, 20, 20], market: [98, 142, -62, 82, 44], upper: [184, 212, -8, 114, 68], summit: [260, 360, -78, 62, 98] };
/** Stairs: u from, to, the middle line, half the width, height at the foot and at the top. */
export const FLIGHTS = [[10, 40, 0, 14, 3, 20], [56, 98, 0, 10, 20, 44], [142, 184, 51, 11, 44, 68], [212, 260, 10, 11, 68, 98]];
/** Temples: which model, u and v of its middle, height of its floor, which way its front looks (turn about the upright). The round wall at the corner of the summit: u, v, radius. */
export const TEMPLES = [['hal_temple', 122, -40, 44, -Math.PI / 2], ['hal_temple', 198, 97, 68, -Math.PI / 2], ['hal_great', 318, -2, 98, -Math.PI / 2]], ROUND = [266, -60, 19];
/** How many landings each flight has, how long one is, and how high the piers at both ends of a flight stand. */
export const REST = [1, 2, 1, 1], LANDING = 3.2, PIER = 2.1;
/** A bowl of fire burns on every pier: u, v, height of its foot. */
export const FIRES = FLIGHTS.flatMap(([a, b, c, w, lo, hi]) => [[a, lo], [b, hi]].flatMap(([u, h]) => [-1, 1].map(s => [u, c + s * (w + 0.65), h + PIER + 0.28])));
/** Height of the floor or the step at u, v; NaN where there is neither. */
export function floor(u, v) {
  for (const [a, b, c, d, h] of Object.values(PADS)) if (u >= a && u <= b && v >= c && v <= d) return h;
  for (const [i, [a, b, c, w, lo, hi]] of FLIGHTS.entries()) { if (u < a || u > b || Math.abs(v - c) > w) continue; const n = REST[i] + 1, run = (b - a - LANDING * REST[i]) / n, k = Math.min(n - 1, Math.floor((u - a) / (run + LANDING))); return lo + (hi - lo) / n * (k + Math.min(1, (u - a - k * (run + LANDING)) / run)); }
  return NaN; }
const in_ = ([a, b, c, d], u, v, m) => Math.hypot(Math.max(a - u, u - b, 0), Math.max(c - v, v - d, 0)) <= m;
/** Whether anything of the hill stands within m metres of here (world metres). */
export function kept(x, z, m = 0) { const u = x - X, v = z - Z; return u > -60 && u < 420 && v > -140 && v < 170 && (Math.hypot(u - ROUND[0], v - ROUND[1]) < ROUND[2] + m || Object.values(PADS).some(p => in_(p, u, v, m)) || FLIGHTS.some(([a, b, c, w]) => in_([a, b, c - w, c + w], u, v, m))); }
/** The bare hill round the stairs, where nothing grows but what town.js plants: 1 on it, 0 from 50 m outside (trees). The ground's own colour and the grass take 110 m, or the spring's green began along a line. */
const HILL = [-30, 560, -100, 330], ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const bare = (x, z) => 1 - ease(Math.hypot(Math.max(HILL[0] - x + X, x - X - HILL[1], 0), Math.max(HILL[2] - z + Z, z - Z - HILL[3], 0)) / 50);
const f1 = n => n.toFixed(1), box = (a, b, c, d) => `box_(p, vec4(${f1(a)}, ${f1(b)}, ${f1(c)}, ${f1(d)}))`, least = l => l.reduce((a, b) => `min(${a}, ${b})`);
export const HILL_GLSL = `float box_(vec2 p, vec4 b) { return length(max(max(b.xz - p, p - b.yw), 0.0)); }
 float bareHill(vec2 p) { p -= vec2(${f1(X)}, ${f1(Z)}); return 1.0 - smoothstep(0.0, 110.0, ${box(...HILL)}); }
 float paved(vec2 p) { p -= vec2(${f1(X)}, ${f1(Z)}); return ${box(-60, 420, -140, 170)} > 0.0 ? 99.0 : ${least([...Object.values(PADS).map(([a, b, c, d]) => box(a, b, c, d)), ...FLIGHTS.map(([a, b, c, w]) => box(a, b, c - w - 1.5, c + w + 1.5)), `distance(p, vec2(${f1(ROUND[0])}, ${f1(ROUND[1])})) - ${f1(ROUND[2])}`])}; }`;
/** On the hill the ground is half bare earth, washed out where it is steep below the great terrace, half dry grass: 1 is earth. Needs the noise of DOTS_GLSL. */
export const SOIL_GLSL = `float soil(vec2 p) { float b = bareHill(p); if (b <= 0.0) return 0.0; vec2 q = p - vec2(${f1(X)}, ${f1(Z)}); return b * smoothstep(0.43, 0.6, sFbm(p / 70.0) * 0.65 + sNoise(p / 19.0) * 0.35 + 0.22 * (1.0 - smoothstep(0.0, 22.0, length(max(abs(q - vec2(79.0, 53.0)) - vec2(13.0, 31.0), 0.0))))); }`;
