// The waterfall in the fjord: a stream leaves a hanging valley, comes down in steps and falls the last 460 m into a cove of the sea. tools/falls.py cuts the land by what stands here; cataract.js draws the water.
// s: metres from the middle of the cove's mouth up the way the water comes, t: metres to its right (seen from the sea).
export const FALL = { x: -2400, z: -42100, way: [0.7259, -0.6878], cove: [-200, 236, 104],                     // the cove: a slot this long with a round end, half as wide as the third number
  bed: [[368, 452], [400, 458], [470, 470], [500, 545], [560, 560], [590, 612], [640, 624], [675, 690], [730, 705], [770, 772], [830, 790], [862, 880], [940, 900], [975, 1010], [1060, 1052]] };   // the stream's bed: s, height; the first is the edge of the long drop
const [A, B] = FALL.way, step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const at = (s, t) => [FALL.x + A * s - B * t, FALL.z + B * s + A * t];
/** Where the middle of the stream runs, metres right of the line. Written again in falls.py and below. */
export const bend = s => -9 * Math.sin(s / 61) * step(400, 470, s);
export const FOOT = at(322, 0), NIGHT = 2.2;   // NIGHT: by moonlight white water is what an eye sees first; that much more of the moon's light is given to it (cataract.js, and its mirror picture in the sea)
/** No tree grows in the water, in its spray or on the cove's edge. */
export function spray(x, z) { const dx = x - FALL.x, dz = z - FALL.z, s = dx * A + dz * B, t = dz * A - dx * B; return s > -60 && s < 1090 && Math.abs(t - bend(s)) < (s < 420 ? 128 : 24); }
// For the land: how wet the rock is, and how much of it is under ice in winter. For the sea: the water that boils where it lands. px: metres to a point of the picture
const f = n => n.toFixed(4);
export const FALLS_GLSL = `vec2 fall_(vec2 p) { p -= vec2(${f(FALL.x)}, ${f(FALL.z)}); return vec2(dot(p, vec2(${f(A)}, ${f(B)})), dot(p, vec2(${f(-B)}, ${f(A)}))); }
  float wetted(vec3 p) { vec2 q = fall_(p.xz); if (q.x < 180.0 || q.x > 1100.0 || abs(q.y) > 130.0) return 0.0; float n = sNoise(vec2(q.y * 0.07, p.y * 0.012)) * 0.6 + sNoise(vec2(q.y * 0.31, p.y * 0.05) + 3.0) * 0.4;
    return q.x < 400.0 ? smoothstep(104.0, 22.0, abs(q.y) + 70.0 * (n - 0.5)) : smoothstep(19.0, 9.0, abs(q.y + 9.0 * sin(q.x / 61.0) * smoothstep(400.0, 470.0, q.x)) + 9.0 * (n - 0.5)); }`;
export const BOIL_GLSL = `float boil(vec2 p, float px, inout vec2 g, out float milk) { p -= vec2(${f(FOOT[0])}, ${f(FOOT[1])}); float r = length(p); milk = smoothstep(420.0, 90.0, r); if (r > 240.0) return 0.0; float n = sNoise(p * 0.045 - p / max(r, 1.0) * uTime * 0.22), m = sNoise(p * 0.17 - p / max(r, 1.0) * uTime * 0.7 + 9.0);
    g += p / max(r, 1.0) * sin(r * 0.42 - uTime * 3.1 + 3.0 * n) * 0.3 * exp(-r / 70.0) * (1.0 - smoothstep(1.5, 6.0, px)); return smoothstep(165.0, 30.0, r + 90.0 * (n - 0.45) + 26.0 * (m - 0.5)); }
  vec4 mirrored(vec2 p, vec3 r) { p -= vec2(${f(FOOT[0])}, ${f(FOOT[1])}); vec2 way = vec2(${f(A)}, ${f(B)}); float far = dot(p, p), dn = dot(r.xz, way), back = -dot(p, way); if (far > 2.6e6 || dn < 0.03 || back < 0.0) return vec4(0.0);   // the falling water as the sea mirrors it: a pale streak from its foot toward whoever looks. r: the mirrored ray of a point of the sea, bent by its waves
    float t = back / dn, h = r.y * t, x = dot(p + r.xz * t, vec2(-way.y, way.x)), w = mix(40.0, 14.0, clamp(h / 455.0, 0.0, 1.0)) + t * 0.03, k = exp(-x * x / (w * w)) * smoothstep(0.0, 40.0, h) * (1.0 - smoothstep(400.0, 470.0, h)) * (1.0 - smoothstep(1.2e6, 2.6e6, far));
    return vec4((uSunCol * sunlit(vec3(${f(FOOT[0])}, 230.0, ${f(FOOT[1])})) * 0.36 + mix(uHaze, uZenith, 0.6) * 0.5) * (1.0 + ${NIGHT.toFixed(1)} * uNight), k * 0.62); }`;
