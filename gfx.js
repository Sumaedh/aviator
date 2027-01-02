// The stage: renderer, sky lit by an atmosphere model, sun and haze, raymarched clouds, and the lens.
// The six things that carry the look live here and in world.js: erosion terrain, PBR materials, wave shader,
// atmospheric scattering, volumetric clouds, motion blur + colour grading.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { createPost, cloudVolume, MOVERS } from './post.js';
import { SKY, cloudAt, veil as cloudy } from './cloud.js'; import { POCKET } from './pocket.js';
import { terrainHeight, wet, RELIEF, HOME, ENEMY_BASE, CARRIER, BRIDGE, TOWN, TOWN_GLSL, LAMP, built } from './terrain.js';
import { POSTS } from './isles.js'; import { FIRES, X as HX, Z as HZ } from './halcyon.js';
import { createWeather } from './weather.js'; import { createStorm } from './storm.js'; import { OPEN_GLSL, ACROSS, DOWN, LAYERS } from './skylight.js';

// Uniforms every material shares: where the sun is and what the air looks like.
export const BEHIND = { uBehind: { value: null }, uBehindOn: { value: 0 }, uBehindM: { value: new THREE.Matrix4() } };   // what the cockpit's mirrors show: the picture, whether there is one, and the way from the cabin's axes into it
export const AIR = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(0.6, 0.7, 0.8) }, uGlow: { value: new THREE.Color(1, 0.7, 0.4) },
  uZenith: { value: new THREE.Color(0.2, 0.4, 0.8) }, uHazeK: { value: 0.00004 }, uTime: { value: 0 }, uFine: { value: 1 }, uStray: { value: 0 }, uNoise: { value: null }, uVol: { value: null }, uBounce: { value: new THREE.Color(0, 0, 0) }, uOpen: { value: new THREE.Data3DTexture(new Uint8Array([191, 128, 128, 128]), 1, 1, 1) }, uCover: { value: 0.4 },
  uShade: { value: null }, uShadeBox: { value: new THREE.Vector4() },
  uFar: { value: null }, uFarM: { value: new THREE.Matrix4() }, uFarAt: { value: new THREE.Vector4(1e9, 1e9, 1, 1) }, uFarNear: { value: new THREE.Vector4(0, 0, 0, 1) }, uFarLift: { value: new THREE.Vector3(1, 1, 1) },   // the far shadows (shade.js): the picture, world to picture, its middle (x, z) with reach and a margin in depth; the middle of the sun's own shadow map and how far that reaches, as a share of 70 m; a texel and a half in metres, each way
  uReflect: { value: null }, uReflectM: { value: new THREE.Matrix4() }, uReflectOn: { value: 0 }, uMirrorY: { value: 0 },   // the mirror picture of land, ships and aircraft, and the height of the water it was made for: the sea, or a wet runway
  uWet: { value: 0 }, uRainOn: { value: 0 }, uFlakes: { value: 0 }, uLamps: { value: 0 }, uNight: { value: 0 }, uStrike: { value: new THREE.Vector4(0, 1500, 0, 0) }, uCap: { value: new THREE.Vector4() }, uDrift: { value: new THREE.Vector2() },   // what lies on roofs, and which stretch of the cloud pattern is overhead
  uNear: { value: null }, uNearAt: { value: new THREE.Vector4() },   // what stands round an aircraft on the ground, as its paint mirrors it: the picture, where it was taken and how much of it to show
  uSky9: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },   // the light of the whole sky and ground on a surface, by the way it faces
  uRows: { value: Array.from({ length: TOWN.nz }, (_, r) => Array.from({ length: TOWN.nx }, (_, c) => built(c, r) << c).reduce((a, b) => a | b)) }, uPosts: { value: [...POSTS.map(([x, y, z, a, b]) => new THREE.Vector3(x + a * 0.65, y + 5.9, z + b * 0.65)), ...FIRES.map(([u, v, h]) => new THREE.Vector3(HX + u, h + 2, HZ + v))] }, uPostsN: { value: POSTS.length + FIRES.length },   // the town's outline, a bit for each block of a row; the lamps on the bridge's islands and the fires on Halcyon. Handed over and not written into the shader: Direct3D's translator unrolls every loop and table it knows the length of, in every material, and that was half of a first start
  uBeamP: { value: new THREE.Vector3() }, uBeamD: { value: new THREE.Vector4(0, 0, -1, 0) },   // wet ground, rain and snow falling, lamps lit (0 to 1), stars; the landing light: where it is, where it points, how bright
  uRelief: { value: new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType) }, uReliefN: { value: new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1) }, uReliefOn: { value: 0 },
  uReliefBox: { value: new THREE.Vector4(RELIEF.x0, RELIEF.z0, 1 / (RELIEF.nx * RELIEF.cell), 1 / (RELIEF.nz * RELIEF.cell)) }
};
const BOUNCE = 4 * 0.3 * 0.3 / Math.PI;   // a third of the walls in the sun, and they send back a third of it
/** The sky's light among the buildings (skylight.js), once its picture has come from the workers. */
export const loadSkylight = come => come.then(d => { const t = new THREE.Data3DTexture(d, ACROSS, DOWN, LAYERS + 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; AIR.uOpen.value.dispose(); AIR.uOpen.value = t; });
// Mountain shadows. One picture of the whole map holds, for every spot, the height below which the land to sunward blocks the sun.
// It is worked out again whenever the sun moves: each row takes its answer from the row next to it on the sunward side, so one sweep does it.
const SH = { x0: -22000, z0: -55000, nx: 384, nz: 705, cell: 115 }; let heights, shadeTex, coming = false; const MIST = { value: null };
AIR.uRelief.value.needsUpdate = AIR.uReliefN.value.needsUpdate = true;
// The erosion bake: height change for physics and the vertex shader, normals and sky visibility for the land's shading. The game runs on the plain formula until both pictures are in.
export function loadRelief(come) { coming = true; const shades = () => { coming = false; castShadows(AIR.uSunDir.value); }; return come.then(relief).then(shades, e => { shades(); throw e; }); }   // no shadows are worked out for the land before it has its final shape
function relief({ w, h: tall, rise: D, shore, fresh, normals }) { const { nx, nz, unit } = RELIEF;
  if (w !== nx || tall !== nz) throw new Error('relief.png is not the size terrain.js expects');
  const half = new Uint16Array(nx * nz), known = Uint16Array.from({ length: 65536 }, (_, i) => THREE.DataUtils.toHalfFloat((i - 32768) * unit));
  for (let i = 0; i < half.length; i++) half[i] = known[D[i] + 32768];
  const h = new THREE.DataTexture(half, nx, nz, THREE.RedFormat, THREE.HalfFloatType); h.magFilter = h.minFilter = THREE.LinearFilter; h.needsUpdate = true;
  const t = new THREE.DataTexture(normals, nx, nz); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.onUpdate = () => { t.image.data = null; }; t.needsUpdate = true;   // its fourth number: how far fresh water is
  RELIEF.data = D; RELIEF.shore = shore; RELIEF.fresh = fresh; AIR.uRelief.value = h; AIR.uReliefN.value = t; AIR.uReliefOn.value = 1; heights = null;
}
// Where mist gathers: over ground that lies deep between hills. For every spot, the height it reaches up to there; far below ground where there is none.
export function mistTops(heights, nx, nz) {
  const pass = (A, r, f) => { for (const [n, m, s, t] of [[nx, nz, 1, nx], [nz, nx, nx, 1]]) { const B = new Float32Array(A.length); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let v = f ? -f * 1e9 : 0, c = 0; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) { const h = A[j * t + k * s]; v = f > 0 ? Math.max(v, h) : f < 0 ? Math.min(v, h) : v + h; c++; } B[j * t + i * s] = f ? v : v / c; } A = B; } return A; };   // 1 highest, -1 lowest, 0 the mean of what lies within r cells
  const low = pass(pass(heights, 5, -1), 5, 0), high = pass(pass(heights, 13, 1), 6, 0);
  const land = pass(heights.map(h => h > 1 ? 1 : 0), 6, 0);   // not over open water: at the foot of a sea cliff it read as a beach
  return low.map((h, i) => { const k = Math.min(1, Math.max(0, (high[i] - h - 170) / 330)) * Math.min(1, Math.max(0, (900 - h) / 200)) * Math.min(1, Math.max(0, (land[i] - 0.6) / 0.35)); return h - 150 + (190 + 70 * k) * Math.sqrt(k); });
}
export function shadowHeights(heights, nx, nz, cell, dir) {
  const n = nx * nz;
  const hs = new Float32Array(n).fill(-1e4), along = Math.abs(dir.z) >= Math.abs(dir.x), major = along ? dir.z : dir.x, minor = (along ? dir.x : dir.z) / Math.abs(major), N = along ? nz : nx, M = along ? nx : nz, step = major > 0 ? -1 : 1;
  const drop = cell * Math.hypot(1, minor) * dir.y / Math.hypot(dir.x, dir.z), at = (a, b) => along ? a * nx + b : b * nx + a;                       // a: index along the sun's main axis, b: across it
  for (let a = major > 0 ? N - 2 : 1; a >= 0 && a < N; a += step) for (let b = 0; b < M; b++) {
    const f = b + minor, b0 = Math.floor(f), t = f - b0; if (b0 < 0 || b0 >= M - 1) continue;
    const p = at(a - step, b0), q = at(a - step, b0 + 1); hs[at(a, b)] = Math.max(heights[p], hs[p]) * (1 - t) + Math.max(heights[q], hs[q]) * t - drop; }
  return hs;
}
function castShadows(dir) { if (coming) return;
  const { nx, nz, cell } = SH, n = nx * nz;
  if (!heights) { heights = new Float32Array(n); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) heights[j * nx + i] = Math.max(0, terrainHeight(SH.x0 + i * cell, SH.z0 + j * cell));
    shadeTex = new THREE.DataTexture(new Uint16Array(n), nx, nz, THREE.RedFormat, THREE.HalfFloatType); shadeTex.magFilter = shadeTex.minFilter = THREE.LinearFilter; AIR.uShade.value = shadeTex; AIR.uShadeBox.value.set(SH.x0 - cell / 2, SH.z0 - cell / 2, 1 / (nx * cell), 1 / (nz * cell));
    const tops = mistTops(heights, nx, nz); for (const [x, z, r] of [[HOME.x + 300, HOME.z, 2600], [ENEMY_BASE.x, ENEMY_BASE.z, 2200], [TOWN.x + 900, TOWN.z + 700, 2200]]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) tops[j * nx + i] -= 300 * Math.max(0, Math.min(1, (r - Math.hypot(SH.x0 + i * cell - x, SH.z0 + j * cell - z)) / 900));   // the airfields and the town stay clear
    const m = MIST.value = new THREE.DataTexture(Uint16Array.from(tops, h => THREE.DataUtils.toHalfFloat(h)), nx, nz, THREE.RedFormat, THREE.HalfFloatType); m.magFilter = m.minFilter = THREE.LinearFilter; m.needsUpdate = true; }
  const hs = shadowHeights(heights, nx, nz, cell, dir);
  const out = shadeTex.image.data; for (let i = 0; i < n; i++) out[i] = THREE.DataUtils.toHalfFloat(Math.max(-1e4, hs[i])); shadeTex.needsUpdate = true;
}
export const AIR_GLSL = `
uniform vec3 uSunDir, uSunCol, uHaze, uGlow, uZenith; uniform float uHazeK, uTime, uCover; uniform sampler2D uNoise, uShade, uReflect; uniform sampler3D uVol; uniform vec4 uStrike; uniform vec4 uShadeBox; uniform mat4 uReflectM; uniform float uReflectOn, uMirrorY, uWet, uRainOn, uFlakes, uLamps, uNight; uniform vec3 uBeamP; uniform vec4 uBeamD, uCap; uniform vec2 uDrift;
// 1 in sunlight, 0 where a mountain stands between this point and the sun.
float sunlit(vec3 wp) { return smoothstep(-14.0, 30.0, wp.y - textureLod(uShade, (wp.xz - uShadeBox.xy) * uShadeBox.zw, 0.0).r); }
// 1 in sunlight, 0 in the shadow of a building or a tree up to a kilometre off (shade.js). n: which way the surface faces. Near the aircraft the sun's own, finer shadow map does the work.
uniform highp sampler2DShadow uFar; uniform mat4 uFarM; uniform vec4 uFarAt; uniform vec4 uFarNear; uniform vec3 uFarLift;
float farlit(vec3 wp, vec3 n) {
  float k = (1.0 - smoothstep(0.8, 1.0, distance(wp.xz, uFarAt.xy) / uFarAt.z)) * smoothstep(45.0, 66.0, distance(wp, uFarNear.xyz) / uFarNear.w); if (k <= 0.0) return 1.0;
  vec3 q = (uFarM * vec4(wp + n * uFarLift, 1.0)).xyz;   // read a texel off the surface, so that a roof does not shade itself
  return 1.0 - k * (1.0 - texture(uFar, vec3(q.xy, q.z - uFarAt.w)));
}
float noise3(vec3 x) { vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy; vec2 rg = textureLod(uNoise, (uv + 0.5) / 256.0, 0.0).yx; return mix(rg.x, rg.y, f.z); }
float patchy(vec2 x) { vec2 i = floor(x), f = x - i; return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
// Snow the wind has left on level ground: long tongues, broken up at their edges. much: from 0 (bare) to 1 (covered). px: how much ground a pixel covers.
float blown(vec2 p, float much, float px) { vec2 w = vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34) + (patchy(p * 0.05) - 0.5) * 5.0;
  float n = patchy(w * vec2(0.05, 0.3)) * 0.46 + patchy(w * vec2(0.2, 1.1) + 31.0) * 0.32 * (1.0 - smoothstep(0.6, 2.0, px)) + patchy(w * vec2(1.6, 7.0) + 9.0) * 0.14 * (1.0 - smoothstep(0.08, 0.3, px)) + 0.04; float t = 0.86 - much * 0.8; return max(smoothstep(t - 0.05, t + 0.05 + 0.1 * smoothstep(0.3, 3.0, px), n), 0.4 * smoothstep(t - 0.2, t, n)); }   // and a thin veil round each
// What the season leaves on things (uCap): snow in clumps with a clear edge, sand as a film. up: which way the surface faces. need: how level it must be to hold. foot: how much has gathered against the thing's foot.
float lain(vec3 p, vec3 up, float need, float foot) { vec2 q = p.xz + p.y * 0.37; float soft = uCap.b > 0.5 ? 0.05 : 0.2; if (foot <= 0.0 && up.y < need - soft - 0.3) return 0.0;   // too steep for any of it: most of a street is walls
  float t = up.y + (patchy(q * 0.8) - 0.5) * 0.4 + (patchy(q * 3.7) - 0.5) * 0.14 + (patchy(q * 15.0) - 0.5) * 0.05; return uCap.w * max(smoothstep(need - soft, need + soft, t), uCap.b > 0.5 ? foot : 0.0); }
const float CLOUD_LO = 1900.0, CLOUD_HI = 3900.0;
float vol(vec3 u) { vec3 x = u * 64.0 + 0.5, i = floor(x), f = x - i; return textureLod(uVol, (i + f * f * (3.0 - 2.0 * f) - 0.5) / 64.0, 0.0).r; }   // rounded between the block's points: straight lines from one to the next gave big clouds flat, square sides
// How thick the cloud is at a point: banks a few kilometres across, heaped into towers with flat bases, their edges eaten into wisps (fine 1; 0 leaves the wisps out; -1 says how near a point of clear air is to cloud, as a number below zero). With the wisps it begins from nothing at 0.08, where the march in post.js first takes notice of a cloud: dense at once there, one ray met a wall and the next nothing, and clouds close by ended in straight, stepped lines.
float knob_ = 0.5;   // left behind by cloudAt(p, 1.0) and above: how far this spot stands out of the cloud's face (0 a crevice, 1 a knob)
float cloudAt(vec3 p, float fine) {
  float h = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO); if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 11.0 + uDrift.x, 0.0, uTime * 5.0 + uDrift.y);
  float bank = clamp((textureLod(uVol, vec3(q.xz * 0.000021, 0.31), 0.0).r - 0.42) * 4.5, 0.0, 1.0), tall = 0.3 + 0.7 * bank * bank;
  float n = vol(q * vec3(0.000085, 0.00012, 0.000085)) * 0.62 + vol(q * vec3(0.00031, 0.00036, 0.00031) + 0.5) * 0.38;                           // the heap, and the towers standing on it
  float up = h / tall, d = (n - 0.53) * 4.6 + 0.5 - (1.0 - uCover * (0.3 + 1.5 * bank)) - 0.5 * (1.0 - smoothstep(0.0, 0.06, h - 0.13 * (1.0 - n))) - 0.55 * up * up; if (fine < 0.0) return d; if (d <= 0.0) return 0.0;
  if (fine > 0.0) { float close = fine - 1.0; vec3 w = textureLod(uVol, q * 0.0011 + 0.3, 0.0).gba, x = textureLod(uVol, q * 0.0047, 0.0).gba; float y = close > 0.0 ? textureLod(uVol, q * 0.016 + 0.1, 0.0).g : 0.5, v = textureLod(uVol, q * 0.00043 + 0.7, 0.0).g, e = (0.55 - v) * 1.0 * (1.0 - smoothstep(0.2, 1.2, d)) + (0.7 - (w.x * 0.5 + w.y * 0.3 + w.z * 0.2)) * 0.5 * (1.0 - smoothstep(0.0, 0.7, d)) + ((0.5 - x.x) * (0.16 + 0.22 * close) + (0.5 - y) * 0.16 * close) * (1.0 - smoothstep(0.0, 0.4, d)); knob_ = clamp(0.5 + (w.x - 0.47) * 0.5 + (w.y - 0.47) * 0.35 + (x.x - 0.47) * (0.35 + 0.35 * close) + (y - 0.47) * 0.35 * close, 0.0, 1.0); d = (d - e) * smoothstep(0.08, 0.25, d); } else d -= 0.1;
  return clamp(d * 3.6, 0.0, 1.0);
}
// Sunlight left after the cloud deck, for a point on the ground or sea: the same clouds the sky shows, seen along the sun's ray.
float cloudShadow(vec3 wp) { return 1.0 - 0.75 * cloudAt(wp + uSunDir * ((CLOUD_LO + 480.0 - wp.y) / max(uSunDir.y, 0.12)), 0.0); }
// Standing water on paved ground: 0 only damp, 1 a puddle.
float puddle(vec2 p) { return smoothstep(0.5, 0.62, textureLod(uVol, vec3(p * 0.011, 0.2), 0.0).r * 0.7 + textureLod(uVol, vec3(p * 0.047, 0.7), 0.0).r * 0.3); }
// Rings spreading where raindrops land.
vec2 rings(vec2 p) { vec2 s = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = p * (1.7 + float(k) * 1.1) + float(k) * 7.3, c = floor(q), f = fract(q) - 0.5; vec3 r = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453);
  float t = fract(uTime * 1.3 + r.z); vec2 d = f - (r.xy - 0.5) * 0.5; float l = length(d), w = l - t * 0.42; s += d / max(l, 0.01) * sin(w * 60.0) * exp(-w * w * 900.0) * (1.0 - t); } return s; }
// Light from the lamps on the ground: worked out from where the lamps are known to stand, so a lit airfield costs a few sums and not a light each.
${TOWN_GLSL}
#define POSTS_N ${POSTS.length + FIRES.length}
uniform vec3 uPosts[POSTS_N]; uniform int uPostsN;
vec3 lamplight(vec3 wp, vec3 n) {
  vec3 L = vec3(0.0);
  { vec4 B = wp.z > ${(HOME.z + ENEMY_BASE.z) / 2}.0 ? vec4(${HOME.x}.0, ${HOME.elev}.0, ${HOME.z}.0, ${HOME.halfLen}.0) : vec4(${ENEMY_BASE.x}.0, ${ENEMY_BASE.elev}.0, ${ENEMY_BASE.z}.0, ${ENEMY_BASE.halfLen}.0); vec3 q = wp - B.xyz;
    if (abs(q.x - 180.0) < 330.0 && abs(q.z) < B.w + 60.0 && q.y < 60.0) {
    float k0 = floor((q.z - 95.0) / 150.0);
    for (int i = 0; i < 2; i++) { vec3 d = vec3(262.0, 22.0, clamp(k0 + float(i), -5.0, 4.0) * 150.0 + 95.0) - q; float r2 = dot(d, d), r = sqrt(r2); L += vec3(1.0, 0.86, 0.66) * 7000.0 * max(dot(n, d / r), 0.0) * mix(0.07, 1.0, smoothstep(-0.05, 0.75, dot(d / r, vec3(0.74, 0.67, 0.0)))) / (r2 + 60.0); }        // floodlights along the apron
    vec3 e = vec3(q.x < 0.0 ? -29.0 : 29.0, 0.5, min(floor((q.z + B.w) / 60.0 + 0.5) * 60.0 - B.w, B.w)) - q; L += vec3(1.0, 0.82, 0.55) * 3.0 * max(n.y * 0.4 + dot(n, normalize(e)), 0.0) / (dot(e, e) + 1.5); } }                                                                              // runway edge lamps
  vec2 t = wp.xz - vec2(${TOWN.x}.0, ${TOWN.z}.0); if (t.x > -20.0 && t.y > -20.0 && t.x < ${TOWN.nx * TOWN.px + 20}.0 && t.y < ${TOWN.nz * TOWN.pz + 20}.0) { vec2 k = (t - vec2(${(LAMP - 1).toFixed(1)}, 0.0)) / vec2(${TOWN.px}.0, ${TOWN.pz / 2}.0) + 0.5, id = floor(k), g = (k - id - 0.5) * vec2(${TOWN.px}.0, ${TOWN.pz / 2}.0), y = floor((id.y - vec2(1.0, 0.0)) * 0.5);
    if (built(vec2(id.x - 1.0, y.x)) || built(vec2(id.x, y.x)) || built(vec2(id.x - 1.0, y.y)) || built(vec2(id.x, y.y))) { float a = clamp(t.x * t.y / ${(TOWN.nx * TOWN.px * TOWN.nz * TOWN.pz).toFixed(1)}, 0.0, 1.0), h = max(wp.y - 34.0 - 70.0 * a * sqrt(a), 0.0); L += vec3(1.0, 0.68, 0.34) * 26.0 / (dot(g, g) + h * h + 50.0); } }   // street lamps. a: how the town's ground rises to its far corner; 14 m over it their light begins to fail, or it reached an aircraft 400 m above the roofs
  vec3 r = wp - vec3(${(BRIDGE.ax + BRIDGE.bx) / 2}.0, ${BRIDGE.deck + 7.8}, ${BRIDGE.z}.0); if (abs(r.x) < 1100.0 && abs(r.z) < 40.0 && r.y > -20.0 && r.y < 6.0) for (int i = 0; i < 4; i++) { vec3 d = vec3((floor((r.x + 20.0) / 40.0) + (i < 2 ? 0.0 : 1.0)) * 40.0 - 20.0, 0.0, i % 2 == 0 ? 7.55 : -7.55) - r; float k = max(d.y, 0.0), r2 = dot(d, d); L += vec3(1.0, 0.68, 0.34) * 30.0 * smoothstep(0.1, 0.55, k / sqrt(r2)) * max(dot(n, d) / sqrt(r2), 0.0) / (r2 + 6.0); }   // the lamps on the bridge (LIGHTS in bridge.js)
  if (max(abs(wp.x + 7010.0) - 200.0, abs(wp.z + 7350.0) - 130.0) < 0.0 || max(abs(wp.x + 2860.0) - 80.0, abs(wp.z + 8020.0) - 120.0) < 0.0 || max(abs(wp.x - ${HX + 130}.0) - 190.0, abs(wp.z - ${HZ + 20}.0) - 110.0) < 0.0) for (int i = 0; i < uPostsN; i++) { vec3 d = uPosts[i] - wp; float r2 = dot(d, d); if (r2 < 2500.0) L += vec3(1.0, 0.68, 0.34) * 26.0 * max(dot(n, d) / sqrt(r2), 0.0) / (r2 + 6.0) * smoothstep(2500.0, 1200.0, r2); }   // the village on the west island, the hamlet on the east one, the temple hill
  vec3 c = vec3(${CARRIER.x + 14}.0, ${CARRIER.deck + 24}.0, ${CARRIER.z + 92}.0) - wp; float c2 = dot(c, c); if (c2 < 40000.0) L += vec3(1.0, 0.8, 0.58) * 1500.0 * max(dot(n, c / sqrt(c2)), 0.0) / (c2 + 900.0);                                                                                        // the carrier's island
  return L * uLamps; }
// A stroke of lightning (storm.js): uStrike is where it is brightest and how bright.
vec3 flash(vec3 wp, vec3 n) { vec3 d = uStrike.xyz - wp; float r2 = dot(d, d); return vec3(0.72, 0.82, 1.0) * uStrike.w * (0.3 + 0.7 * max(dot(n, d) / sqrt(r2), 0.0)) * 3.0 / (1.0 + r2 / 2.0e7); }
// The landing light, a cone out of the nose.
vec3 beam(vec3 wp, vec3 n) { vec3 d = wp - uBeamP; float r = length(d); d /= r; return vec3(1.0, 0.95, 0.85) * uBeamD.w * smoothstep(0.955, 0.995, dot(d, uBeamD.xyz)) * max(-dot(n, d) + 0.05, 0.0) / (r * r + 40.0) * smoothstep(6.0, 12.0, r); }   // the lamp hangs inside the nose: it must not light the nose itself
// Aerial perspective: haze is thick near the sea and thins with height, and glows toward the sun.
vec3 applyAir(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v); v /= max(d, 1.0);
  float dy = v.y * d / 1700.0, k = abs(dy) < 0.01 ? 1.0 : (1.0 - exp(-dy)) / dy;
  float t = exp(-uHazeK * d * exp(-max(cameraPosition.y, 0.0) / 1700.0) * k);
  float s = max(dot(v, uSunDir), 0.0);
  float g = pow(s, 5.0) * 0.5 + pow(s, 48.0) * 0.8; if (g > 0.01) g *= 0.25 * sunlit(cameraPosition) + 0.5 * sunlit(mix(cameraPosition, wp, 0.5)) + 0.25 * sunlit(wp);   // air in a mountain's shadow does not glow
  vec3 hz = uHaze + uGlow * g; if (uStrike.w > 0.0) hz += flash(mix(cameraPosition, wp, 0.7), vec3(0.0)) * 0.22; return mix(hz, col, t);
}`;
// Land, sea and grass lie all round the camera, and two thirds of that is behind it. They are kept in order of bearing, the whole round twice over, so that what the camera faces is one unbroken run of them.
export const SECTORS = 64; const TURN = Math.PI * 2, ray = new THREE.Vector3(), slice = { from: 0, n: SECTORS };
export const sector = (x, z) => Math.floor((Math.atan2(x, -z) / TURN + 1) * SECTORS) % SECTORS;
const bearing = (camera, a, b) => { const P = camera.projectionMatrix.elements; ray.set((a + P[8]) / P[0], (b + P[9]) / P[5], -1).transformDirection(camera.matrixWorld); return Math.atan2(ray.x, -ray.z); };   // from the sideways part only: the mirror's near plane lies askew
/** The sectors a camera sees. slack: radians to spare, for what is not quite centred on it or reaches over a sector's edge. */
export function ahead(camera, slack) { const P = camera.projectionMatrix.elements, m = camera.matrixWorld.elements; slice.from = 0; slice.n = SECTORS;
  if (Math.max(Math.abs(P[0] * m[1] + P[8] * m[9]), Math.abs(P[5] * m[5] + P[9] * m[9])) < Math.abs(m[9]) * 1.1) return slice;   // straight up or straight down is in the picture: it sees all the way round
  const mid = bearing(camera, 0, 0); let lo = 0, hi = 0; for (let k = 0; k < 4; k++) { const d = bearing(camera, k & 1 ? 1 : -1, k & 2 ? 1 : -1) - mid, w = d - TURN * Math.round(d / TURN); lo = Math.min(lo, w); hi = Math.max(hi, w); }
  const from = Math.floor((mid + lo - slack) / TURN * SECTORS); slice.n = Math.min(SECTORS, Math.floor((mid + hi + slack) / TURN * SECTORS) - from + 1); slice.from = ((from % SECTORS) + SECTORS) % SECTORS; return slice; }
/** A flat grid drawn that way. inner(corner): true in the middle, which is always drawn, as a mesh of its own. */
export function pie(position, idx, slack, inner) { const by = Array.from({ length: SECTORS }, () => []), core = [], p = position.array, starts = [0];
  for (let k = 0; k < idx.length; k += 3) { const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]]; (inner?.(a) ? core : by[sector(p[a * 3] + p[b * 3] + p[c * 3], p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2])]).push(a, b, c); }
  for (let k = 0; k < SECTORS * 2; k++) starts.push(starts[k] + by[k % SECTORS].length);
  const shape = i => { const g = new THREE.BufferGeometry(); g.setAttribute('position', position); g.setIndex(i); return g; }, once = by.flat(), g = shape(once.concat(once));
  return { g, core: core.length ? shape(core) : null, aim(camera) { const s = ahead(camera, slack), at = starts[s.from]; g.setDrawRange(at, starts[s.from + s.n] - at); } }; }

// Every built-in material gets the same air instead of three's plain fog.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n' + AIR_GLSL + '\n#endif';
// The far shadows take the sun's light away exactly as its own shadow map does, so the two meet without a seam.
// And so does a mountain's shadow (release 68: it used to dim the finished colour to a third, so trees threw shadows and snow glittered where no sun was).
THREE.ShaderChunk.lights_fragment_begin = '#if defined(USE_FOG) && defined(STANDARD)\n float lit_ = sunlit(vFogWorld);\n#endif\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_FOG ) && UNROLLED_LOOP_INDEX == 0
		directLight.color *= farlit( vFogWorld, inverseTransformDirection( geometryNormal, viewMatrix ) );
		#ifdef STANDARD
		directLight.color *= lit_;
		#endif
		#endif`);
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifndef STANDARD
    gl_FragColor.rgb *= mix(vec3(0.3, 0.37, 0.5), vec3(1.0), sunlit(vFogWorld));                        // what knows no sun of its own: in a mountain's shadow only the blue light of the sky is left
  #endif
  #ifdef STANDARD
    vec3 up_ = inverseTransformDirection(normal, viewMatrix);
    if (uLamps + uBeamD.w > 0.0) {
      if (uNight > 0.0) { float l_ = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor.rgb = mix(gl_FragColor.rgb, l_ * vec3(0.90, 1.0, 1.18), 0.72 * uNight * (1.0 - smoothstep(0.2, 0.6, l_)) * (1.0 - smoothstep(4.0, 9.0, gl_FragColor.r / max(gl_FragColor.b, 1e-4)))); }   // the moon shows no colours: here, before any lamp is added, it is known what she alone lights (the lens pass can only go by how bright a point is, and left beaches and fields orange)
      gl_FragColor.rgb += diffuseColor.rgb * (lamplight(vFogWorld, up_) + beam(vFogWorld, up_) + flash(vFogWorld, up_)); }
    #ifdef FLOOR   // only what is a runway or a deck, or lies on one
      #ifndef POOL
        #define POOL 0.0
      #endif
      if (uWet > 0.0 && uReflectOn > 0.0 && uMirrorY > 0.5 && up_.y > 0.9 && abs(vFogWorld.y - uMirrorY) < 0.35 && roughnessFactor < 0.45 && POOL < 0.5) {   // wet tarmac or deck: what stands on it, mirrored: sharp in the puddles, drawn out toward the eye where it is only damp
        vec3 e_ = cameraPosition - vFogWorld; float far_ = length(e_), pud_ = puddle(vFogWorld.xz), f_ = 0.02 + 0.98 * pow(1.0 - max(e_.y / far_, 0.0), 5.0); vec2 rp_ = far_ < 45.0 && uRainOn > 0.0 ? rings(vFogWorld.xz) * uRainOn * (1.0 - far_ / 45.0) * mix(0.3, 1.0, pud_) : vec2(0.0);
        vec4 m_ = uReflectM * vec4(vFogWorld.x + rp_.x, uMirrorY, vFogWorld.z + rp_.y, 1.0), s_ = vec4(0.0); vec2 uv_ = m_.xy / m_.w; float j_ = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), smear_ = mix(0.09, 0.004, pud_);
        for (int i = 0; i < 6; i++) { float t_ = (float(i) + j_) / 6.0; s_ += texture2D(uReflect, uv_ + vec2((t_ - 0.5) * smear_ * 0.08, (t_ - 0.35) * smear_)); } s_ /= 6.0;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * (1.0 - min(s_.a, 1.0)) + s_.rgb, uWet * min(1.0, f_ * 1.6 + 0.06) * mix(0.55, 1.0, pud_)); }
    #endif
  #endif
  gl_FragColor.rgb = applyAir(max(gl_FragColor.rgb, 0.0), vFogWorld);   // never below nothing: a value run past a triangle's rim comes out of the film curve as a black dot
#endif`;
// Rain makes every painted, metal and concrete surface glossier.
// A rough surface takes its light from half the sky at once: nine numbers say how much for every direction, where three.js reads a picture twice (a tenth of a frame on built-in graphics).
{ const C = THREE.ShaderChunk, was = C.envmap_physical_pars_fragment; C.envmap_physical_pars_fragment = `#if defined(USE_ENVMAP) && defined(USE_FOG)
${OPEN_GLSL}uniform vec3 uSky9[9]; vec3 sky9(vec3 n) { return max(uSky9[0] + uSky9[1] * n.x + uSky9[2] * n.y + uSky9[3] * n.z + uSky9[4] * (n.x * n.y) + uSky9[5] * (n.y * n.z) + uSky9[6] * (n.x * n.z) + uSky9[7] * (3.0 * n.y * n.y - 1.0) + uSky9[8] * (n.x * n.x - n.z * n.z), 0.0); }
#endif
#ifdef NEARBY
uniform samplerCube uNear; uniform vec4 uNearAt; float near_(vec3 v) { return uNearAt.w > 0.0 ? uNearAt.w * (1.0 - smoothstep(20.0, 45.0, distance((vec4(-v, 0.0) * viewMatrix).xyz + cameraPosition, uNearAt.xyz))) : 0.0; }
#endif\n` + was.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', `#ifdef USE_FOG
 among(vViewPosition, worldNormal); vec3 sky_ = open9(worldNormal, sky9(worldNormal));
 #ifdef NEARBY   // what looks down is lit by the ground it stands on: grey over concrete, not the green of the land
  float down_ = near_(vViewPosition) * (1.0 - smoothstep(-0.6, 0.15, worldNormal.y)); if (down_ > 0.0) sky_ = mix(sky_, textureLod(uNear, worldNormal, 6.0).rgb, down_);
 #endif
 return PI * sky_ * envMapIntensity;
#endif\n$&`)
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `#ifdef USE_FOG
 float dull_ = smoothstep(0.65, 0.85, roughness); vec3 wide_ = dull_ > 0.0 ? open9(reflectVec, sky9(reflectVec)) : vec3(0.0); if (dull_ == 1.0) return wide_ * envMapIntensity; vec3 sharp_ = open9(reflectVec, textureCubeUV(envMap, reflectVec, roughness).rgb);
 #ifdef NEARBY
  if (uNearAt.w > 0.0) sharp_ = mix(sharp_, textureLod(uNear, reflectVec, 6.0 * roughness * (1.7 - 0.7 * roughness)).rgb, near_(vViewPosition));
 #endif
 return mix(sharp_, wide_, dull_) * envMapIntensity;
#endif\n$&`); if (C.envmap_physical_pars_fragment.split('sky9(').length !== 4) throw new Error('three.js has changed its sky light'); }
THREE.ShaderChunk.roughnessmap_fragment += '\n#ifdef USE_FOG\n roughnessFactor *= 1.0 - 0.55 * uWet;\n#endif';
// The world is drawn below the screen's size, a hair to one side each frame, and put together at full size (post.js): pictures on surfaces are therefore read as finely as the screen shows them, not as the small picture would. uFine is the one size over the other, 1 in the mirror and wherever else nothing is put together.
const FINE = `uniform float uFine;
#undef texture2D
#define texture2D(s, p) texture(s, p, log2(uFine))
#define textureGrad(s, p, x, y) textureGrad(s, p, (x) * uFine, (y) * uFine)
`;
export const pools = m => { m.defines.FLOOR = ''; return m; };   // for ground that mirrors what stands on it when it is wet
/** Call on every material: hands it the shared air uniforms, then runs any extra shader edits. */
export function air(material, extra, key) {
  material.onBeforeCompile = sh => { Object.assign(sh.uniforms, AIR); extra?.(sh); sh.fragmentShader = FINE + sh.fragmentShader; };
  if (extra) material.customProgramCacheKey = () => key;
  return material;
}
/** For what moves by itself (people, cars, boats): JOIN knows only how the camera and the aircraft move, so this writes into the picture's alpha how far a point has gone across the screen since the last frame, as one number from 2 up (own() in LENS_FRAG reads it).
 *  then: in GLSL, where the point was then as a place on the screen (clip space); WENT makes that out of a way in metres. */
export function strays(sh, then) {
  sh.uniforms.uStray = AIR.uStray;
  sh.vertexShader = 'varying vec3 vNow_, vThen_;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n { vec4 then_ = ${then}; vNow_ = gl_Position.xyw; vThen_ = then_.xyw; }`);
  sh.fragmentShader = 'uniform float uStray; varying vec3 vNow_, vThen_;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
#if defined(OPAQUE) || defined(ALPHA_TO_COVERAGE)
#ifdef OPAQUE
 if (uStray > 0.0 && vThen_.z > 0.0)
#else
 if (uStray > 1.0 && vThen_.z > 0.0)   // hair: with several samples a pixel its alpha is still needed
#endif
 { vec2 g_ = clamp((vNow_.xy / vNow_.z - vThen_.xy / vThen_.z) * 0.5 / ${SPAN}, -1.0, 1.0); ivec2 q_ = ivec2(round(sign(g_) * sqrt(abs(g_)) * vec2(85.0, 44.0))); q_ = abs(q_) * 2 - ivec2(lessThan(q_, ivec2(0))); gl_FragColor.a = unpackHalf2x16(uint(16384 + q_.x * 89 + q_.y)).x; }
#endif`);
}
export const SPAN = 'vec2(0.03, 0.02)', WENT = v => `gl_Position - projectionMatrix * viewMatrix * vec4(${v}, 0.0)`;
/** One way in metres for each of n things in a batch, for WENT: to(i, thing, x, y, z) notes where it stands now and keeps how far that is from where it stood. */
export function ways(n) { const map = new THREE.DataTexture(new Float32Array(n * 4), n, 1, THREE.RGBAFormat, THREE.FloatType), a = map.image.data; return { map, to(i, it, x, y, z) { const w = it.stood ||= [x, y, z]; i *= 4; a[i] = x - w[0]; a[i + 1] = y - w[1]; a[i + 2] = z - w[2]; w[0] = x; w[1] = y; w[2] = z; map.needsUpdate = true; } }; }
/** For what gleams on an aircraft (paint, glass, metal), after air(): near the ground it mirrors what stands around it, not the bare sky. */
export function gleam(m) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = sh => { was(sh); sh.fragmentShader = '#define NEARBY\n' + sh.fragmentShader; }; m.customProgramCacheKey = () => 'gleam' + key; return m; }

export const TIMES = { // sun elevation and azimuth in degrees, haze, cloud cover
  golden: { elev: 8, az: 318, turbidity: 8, rayleigh: 3, haze: 0.000028, cover: 0.4, exposure: 0.52, sun: 12, warm: 0.42, mie: 0.005 },
  day: { elev: 42, az: 200, turbidity: 3, rayleigh: 1.1, haze: 0.000014, cover: 0.36, exposure: 0.31, sun: 12 },
  dusk: { elev: 3, az: 300, turbidity: 10, rayleigh: 3.4, haze: 0.000034, cover: 0.46, exposure: 0.74, sun: 12, warm: 0.38, mie: 0.006, lamps: 0.6 },
  storm: { elev: 24, az: 160, turbidity: 14, rayleigh: 0.7, haze: 0.00007, cover: 0.8, exposure: 0.56, sun: 1.3, lamps: 0.7, bolts: 1, grey: 0.92 },
  night: { elev: 34, az: 215, turbidity: 3, rayleigh: 1, haze: 0.000016, cover: 0.34, exposure: 1.7, sun: 0.42, moon: true, lamps: 1 }
};
// Weather on top of the hour: cloud closes in, the sun goes, the air thickens. A storm brings its own rain, or snow where the land is winter.
const WEATHER = { rain: { cover: 0.72, sun: 0.11, haze: 2.6, warm: 0.3, lamps: 0.7, grey: 0.85 }, snow: { cover: 0.68, sun: 0.14, haze: 4.2, warm: 0.3, lamps: 0.6, grey: 0.75 },
  haze: { cover: 0.16, sun: 0.72, haze: 7, least: 0.00019, warm: 1.3, lamps: 0.2, grey: 0.45, bright: 1.25, thick: 6 } };   // dust over the desert, mist over the rest: every ridge behind another stands paler (thick: added to the sky's turbidity)

const GROUND = { temperate: [0.1, 0.13, 0.1], autumn: [0.18, 0.12, 0.06], winter: [0.62, 0.66, 0.72], spring: [0.12, 0.18, 0.08], desert: [0.36, 0.27, 0.16], tropic: [0.08, 0.15, 0.09] };   // how much light the land sends back up, by climate
// The air of each season and place, laid over the hour: how high the sun climbs, haze and its tint, cloud, warmth, and what lies on roofs and boughs.
const COLD = new THREE.Color(1.06, 1.12, 1.24), PLACE = { autumn: { sun: 0.7, haze: 2.4, tint: [1.08, 1, 0.88], cover: 0.05, warm: 0.22 }, winter: { sun: 0.42, haze: 1.6, tint: [0.94, 0.99, 1.06], cover: 0.02, cap: [0.8, 0.84, 0.9, 0.95] }, spring: { sun: 0.95, haze: 0.8, tint: [0.97, 1, 1.02], cover: 0.03 },
  desert: { sun: 1.3, haze: 2.6, tint: [1.2, 1, 0.76], cover: -0.2, warm: 0.12, cap: [0.42, 0.3, 0.17, 0.45] }, tropic: { sun: 1.4, haze: 1.5, tint: [0.96, 1.02, 1.03], cover: 0.06 } };
/** What lies on the front glass of a camera that has been out in the field: specks, a few fibres, and where a thumb has wiped it. Out of focus, so a small picture is enough. */
function dust() { const c = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), x = c.getContext('2d'); let n = 7; const r = () => (n = n * 16807 % 2147483647) / 2147483647; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 256); x.globalCompositeOperation = 'lighter';
  const spot = (px, py, rad, k, edge) => { const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(255,255,255,${k * (1 - edge)})`); g.addColorStop(0.75, `rgba(255,255,255,${k})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill(); };
  for (let i = 0; i < 260; i++) spot(r() * 512, r() * 256, 0.7 + 3.2 * r() ** 4, 0.1 + 0.5 * r() ** 2, 0); for (let i = 0; i < 34; i++) spot(r() * 512, r() * 256, 4 + 11 * r() ** 2, 0.03 + 0.07 * r(), 0.45);
  for (let i = 0; i < 7; i++) { const px = r() * 512, py = r() * 256, a = r() * 6.3, l = 8 + 22 * r(); x.strokeStyle = `rgba(255,255,255,${0.12 + 0.16 * r()})`; x.lineWidth = 0.7; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + l * Math.cos(a), py + l * Math.sin(a), px + l * 1.5 * Math.cos(a + 0.9), py + l * 1.5 * Math.sin(a + 0.9)); x.stroke(); }
  for (let k = 0; k < 3; k++) { const px = 70 + 370 * r(), py = 40 + 170 * r(), R = 40 + 50 * r(), a = r() * 6.3; for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(255,255,255,${0.012 + 0.03 * r()})`; x.lineWidth = 1 + 2 * r(); x.beginPath(); x.arc(px, py, R + (i - 13) * 1.7, a + 0.3 * r(), a + 1.1 + 0.5 * r()); x.stroke(); } }
  return new THREE.CanvasTexture(c); }
const LENS_FRAG = `
layout(location = 1) out vec4 oGo; uniform sampler2D tDiffuse; uniform float uT, uVig, uBlur, uShutter, uG, uRed, uFlash, uWarm, uSunVis, uAspect, uDrops, uFlow, uIce, uBolt, uOwn, uHeat, uHeatR, uExposure, uEye; uniform vec2 uSunUv, uHeatA, uHeatB; uniform vec4 uDim; uniform vec2 uFocus; uniform sampler2D uFrost, uDust; varying vec2 vUv;
//DEPTH
#include <tonemapping_pars_fragment>
vec3 film(vec3 c) { c = clamp(AgXToneMapping(c * 1.35), 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float raw(ivec2 p) { return texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).x; }
vec2 gone(vec2 uv, ivec2 p) {   // how far what is seen at p has moved across the picture since the last frame, whichever way the frame was set aside
  float d = raw(p), z = uPit > 0.0 && d < 0.0202 ? 4.0 / (80.0 - d * 50.0 * 79.95) : min(zAt(p), 1e6); vec3 v = ray(uv); if (z > 400.0) { float far = texelFetch(tDist, min(p / int(uD), textureSize(tDist, 0) - 1), 0).r; if (far < z * length(v) && texture2D(tCloud, uv).a < 0.7) z = far / length(v); } v *= z;   // a cloud moves as far as it is away, not as what lies behind it
  vec4 was = uBack * vec4(v, 1.0);   // d < 0.0202: the cockpit, squeezed into the front of the range by pit.before()
  for (int i = 0; i < ${MOVERS}; i++) if (distance(v, uMov[i].xyz) < uMov[i].w && dot(uMovG[i].xyz, v) + uMovG[i].w > 0.0) { was = uMovM[i] * vec4(v, 1.0); break; }
  return was.w > 1e-3 ? uv - uJit - (was.xy / was.w * 0.5 + 0.5) : vec2(0.0); }
vec2 own(float a) { int k = int(packHalf2x16(vec2(a, 0.0)) & 65535u) - 16384; ivec2 q = ivec2(k / 89, k % 89); vec2 n = vec2((q + 1) / 2) / vec2(85.0, 44.0); return (1.0 - 2.0 * vec2(q & 1)) * n * n * ${SPAN}; }   // see strays()
float soft(float z) { return uFocus.y * abs(z - uFocus.x) / max(z, 0.1); }   // how wide a point that far away is smeared by a lens set to uFocus.x metres, in shares of the picture's height
vec2 went(vec2 uv, ivec2 p) { float a = texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).a; return gone(uv, p) + (uOwn > 0.0 && a >= 2.0 ? own(a) : vec2(0.0)); }
void main() {
  vec2 c = vUv - 0.5; float r2 = dot(c, c);
  if (uHeat > 0.0) { // hot air behind your own engine bends what is seen through it: the picture shimmers along the line from the nozzle (A) to the end of the wake (B)
    // shortcut: done on the finished picture, so it also wobbles anything in front of the wake; give it the depth buffer if that ever shows
    vec2 pa = (vUv - uHeatA) * vec2(uAspect, 1.0), ba = (uHeatB - uHeatA) * vec2(uAspect, 1.0); float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float w = uHeat * (1.0 - smoothstep(0.0, uHeatR * (0.7 + h), length(pa - ba * h))) * (1.0 - 0.55 * h);
    float l = length(ba); w *= max(smoothstep(0.0, uHeatR, dot(pa, ba) / max(l, 1e-3)), 1.0 - smoothstep(uHeatR, 2.0 * uHeatR, l));   // it begins at the nozzle: seen from the side the tail ahead of it stands still (it came out torn), seen from behind the nozzle lies in it
    c += w * 0.0024 * vec2(sin(vUv.y * 210.0 + uT * 37.0) + sin(vUv.y * 83.0 - uT * 23.0), cos(vUv.x * 170.0 - uT * 29.0)); }
  float ice = 0.0, crys = 0.0, rim = 0.0, glint = 0.0;
  if (uDrops + uIce > 0.0 && zAt(ivec2(vUv * uSize)) > 1.0) { vec2 c0 = c, q = (vUv - 0.5) * vec2(uAspect, 1.0); float R = length(q) + 1e-4;
    if (uDrops > 0.0) {   // water on the canopy, or on the glass of the camera: beads that sit, shrink and are blown away, and thin threads of it that run back from where the nose points. Each holds a small upside-down picture: dark above, bright below
      for (int k = 0; k < 2; k++) { float N = k == 0 ? 7.0 : 17.0; vec2 g = q * N + 40.0, id = floor(g), f = fract(g) - 0.5; vec3 h = fract(sin(vec3(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.13)), dot(id, vec2(73.16, 52.24)))) * 43758.5453);
        float life = fract(uT * 0.2 + uFlow * 0.12 + h.y * 7.0), r = (0.05 + 0.1 * h.z) * (1.0 - 0.5 * life); vec2 d = f - (h.xy - 0.5) * 0.6; d *= 1.0 + 0.18 * vec2(sin(atan(d.y, d.x) * 2.0 + h.x * 6.0), 0.0); float L = length(d), a = smoothstep(r, r * 0.7, L) * step(1.0 - 0.42 * uDrops, h.x) * smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.8, life);
        c -= d / N * a * 4.0; rim += a * d.y / r; glint += a * smoothstep(0.42, 0.1, length(d / r - vec2(-0.3, 0.38))); }
      vec2 g = vec2(atan(q.y, q.x) / 6.2831853 * 64.0 + 64.0, log(R) * 2.2); float lane = mod(floor(g.x), 64.0), own = fract(sin(lane * 91.7) * 4375.85); g.y += own * 17.0 - uFlow * (0.4 + 0.35 * own); vec2 id = vec2(lane, floor(g.y)), f = fract(g) - 0.5, h = fract(sin(vec2(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.13)))) * 43758.5453);
      vec2 e = q / R, d = vec2((f.x - (h.x - 0.5) * 0.5 - 0.022 * sin(f.y * 17.0 + h.x * 20.0)) * 0.098, (f.y - 0.22) * 0.45); float r = 0.0022 + 0.004 * h.x * h.x, L = length(d), tail = r * (0.75 + 0.35 * sin(f.y * 31.0 + h.y * 50.0)) * smoothstep(-0.48, -0.3, f.y) + 1e-5, a = max(smoothstep(r * 1.2, r * 0.6, L), f.y < 0.22 ? smoothstep(tail, tail * 0.3, abs(d.x)) * smoothstep(-0.48, -0.1, f.y) : 0.0) * step(1.0 - 0.5 * uDrops, h.y) * smoothstep(0.05, 0.2, R) * min(1.0, uFlow);
      vec2 o = (vec2(-e.y, e.x) * d.x + e * clamp(d.y, -r, r)) * R; c -= o * a * 4.0; rim += a * o.y / (r * R) * mix(0.25, 1.0, smoothstep(r * 1.2, r * 0.6, L)); glint += a * smoothstep(0.42, 0.1, length(o / (r * R) - vec2(-0.3, 0.38))); }   // what trails behind a bead is a film too thin to darken anything: at full strength it read as a hair on the glass
    if (uIce > 0.0) {   // frost that grew on the glass (tools/frost.py): red is when a point froze, green how thick it stands there. It starts at the frame and leaves a hole to look through
      vec2 g = uAspect < 1.0 ? vUv.yx : vUv, e = vec2(0.0009, 0.0016); vec4 f = textureLod(uFrost, g, 0.0); float at = uIce * 0.55, dx = textureLod(uFrost, g + vec2(e.x, 0.0), 0.0).g - textureLod(uFrost, g - vec2(e.x, 0.0), 0.0).g, dy = textureLod(uFrost, g + vec2(0.0, e.y), 0.0).g - textureLod(uFrost, g - vec2(0.0, e.y), 0.0).g;
      float rime = smoothstep(0.0, 0.3, at - textureLod(uFrost, g, 5.0).r) * 0.45; ice = smoothstep(0.05, 0.75, f.g) * smoothstep(0.0, 0.05, at - f.r); crys = ice * clamp(0.45 + 0.9 * (dy - dx), 0.0, 1.2); c += vec2(dx, dy) * 0.02 * ice; ice = max(ice, rime); }
    if (zAt(ivec2((0.5 + c) * uSize)) < 1.0) c = c0; }   // never a picture of the cockpit's own frame
  vec2 uv = 0.5 + c; ivec2 P = ivec2(gl_FragCoord.xy), B = P; float z = zAt(ivec2(uv * uSize)), nearest = raw(P); vec4 all_ = texture2D(tDiffuse, uv); vec3 col = all_.rgb; vec2 move = went(vUv, P);
  for (int i = 0; i < 8; i++) { ivec2 o = ivec2(i & 1, i >> 1 & 1) * 2 - 1, q = P + (i < 4 ? o : o.x == o.y ? o * ivec2(2, 1) : o * ivec2(1, 2)); float d = raw(q); if (d < nearest) { nearest = d; B = q; } } vec2 with = move; if (B != P) with = went(vUv + vec2(B - P) / uSize, B); float self = texelFetch(tDiffuse, clamp(B, ivec2(0), ivec2(uSize) - 1), 0).a; oGo = vec4(with, length((with - move) * uSize), uOwn > 0.0 && self >= 2.0 ? step(0.4, length(own(self) * uSize)) : 0.0);   // along an outline the nearer thing's movement counts, or its smoothed edge is left behind; third: how fast what lies behind it slips past
  float wide = uFocus.y > 0.0 ? min(soft(z), 0.012) : 0.0;
  if (wide * uSize.y > 0.5) { // out of focus: each point gathers what its own disc of light overlaps. Whatever is sharp keeps to itself, so nothing bleeds off the one who is looked at
    float a = ign(gl_FragCoord.xy) * 6.2832 + uT * 37.0, W = 1.0; vec2 go = move * uShutter * uBlur; go *= min(1.0, 0.045 / max(length(go * vec2(uAspect, 1.0)), 1e-5)); col = min(col, 8.0);
    for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + 0.5) / 12.0) * wide; a += 2.39996; vec2 p = uv + vec2(cos(a) / uAspect, sin(a)) * r + go * (fract(a * 1.7) - 0.5); float zp = zAt(ivec2(p * uSize)), w = zp > z * 0.9 || soft(zp) > r ? 1.0 : 0.0; col += min(texture2D(tDiffuse, p).rgb, 8.0) * w; W += w; }
    col /= W; }
  else if (uBlur * uShutter > 0.0 && !(uPit > 0.0 && z < 1.0)) { // motion blur: the light a point left on its way while the shutter was open
    vec2 go = move * uShutter * uBlur; float far = length(go * vec2(uAspect, 1.0)); go *= min(1.0, 0.045 / max(far, 1e-5));
    if (far * uSize.y > 1.0) { float j = fract(ign(gl_FragCoord.xy) + uT * 37.0), W = 1.0;
      for (int i = 0; i < 7; i++) { vec2 p = uv + go * ((float(i) + j) / 7.0 - 0.5); float zp = zAt(ivec2(p * uSize)), w = zp < z * 0.8 ? 0.0 : 1.0; col += texture2D(tDiffuse, p).rgb * w; W += w; }   // something nearer than this point does not smear over it
      col /= W; } }
  col *= 1.0 - 0.45 * clamp(rim, -1.0, 1.0) + 0.7 * min(glint, 1.0);
  if (ice > 0.0) { vec3 b = vec3(0.0); for (int i = 0; i < 6; i++) { float w = float(i) * 1.047 + crys * 3.0; b += min(texture2D(tDiffuse, clamp(uv + vec2(cos(w), sin(w)) * vec2(1.0 / uAspect, 1.0) * 0.03, 0.0, 1.0)).rgb, 4.0); } b /= 6.0; col = mix(col, mix(b, vec3(dot(b, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.96, 1.0, 1.05), 0.6) * (1.05 + 0.9 * crys) + dot(b, vec3(0.1)), ice * clamp(0.3 + 0.8 * crys, 0.0, 1.0)); }   // ice scatters: what is behind it is a glow
  float dust = texture2D(uDust, vUv).r; col += texture2D(tBloom, uv).rgb * (0.05 + 0.1 * dust); if (uDim.x > 0.0) { float L = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(col, L * uDim.w * vec3(0.9, 1.0, 1.22), uDim.x * (1.0 - smoothstep(uDim.y, uDim.z, col.r))); }   // dust and finger marks on the front glass show where light falls on them. After dark an eye sees shapes and no colour: what only the moon lights turns grey and blue, what a lamp lights keeps its own
  col = film(col * uEye);
  // The sun in the lens: a glow, a streak across the frame and faint reflections inside the glass. It dims when something covers the sun.
  if (uSunVis > 0.0) {
    float seen = uSunVis * smoothstep(0.55, 0.95, dot(film(texture2D(tDiffuse, clamp(uSunUv, 0.0, 1.0)).rgb), vec3(0.3333)));
    vec2 sd = (vUv - uSunUv) * vec2(uAspect, 1.0); float d = length(sd);
    vec3 glare = vec3(1.0, 0.82, 0.58) * 0.022 / (d * d * 9.0 + 0.012) + vec3(1.0, 0.66, 0.36) * pow(max(1.0 - abs(sd.y) * 26.0, 0.0), 3.0) * 0.06 / (abs(sd.x) * 2.5 + 0.25);
    for (int i = 0; i < 3; i++) { float k = 0.45 + float(i) * 0.42; vec2 g = (vUv - (0.5 + (0.5 - uSunUv) * k)) * vec2(uAspect, 1.0); float rr = 0.035 + float(i) * 0.03; glare += vec3(0.5, 0.8, 1.0 - float(i) * 0.3) * 0.045 * smoothstep(rr, rr * 0.82, length(g)) * smoothstep(rr * 0.45, rr * 0.8, length(g)); }
    col += texture2D(tBeam, vUv).rgb * vec3(1.0, 0.86, 0.66) * 1.9 * uSunVis * uEye * smoothstep(1.1, 0.15, d);   // sun shafts: see SHAFT in post.js
    col += (glare + vec3(1.0, 0.84, 0.62) * dust * 0.16 / (d * d * 5.0 + 0.3)) * seen * uEye;
  }
  col = clamp(col + vec3(0.75, 0.82, 1.0) * uBolt, 0.0, 1.0);   // the contrast curve below turns anything brighter than white black: the sun's glare must stop at white
  // Grade: a little more contrast, warm highlights, cool shadows.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.6);   // the film curve rolls off softly toward white; this gives the middle its punch back
  col = mix(vec3(l), col, 1.4) * mix(vec3(0.95, 1.0, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.1, 0.8, l));
  float lean = col.r - col.b + 0.02; lean /= 1.0 + 1.8 * max(lean, 0.0); col = max(col + lean * (lean < 0.0 ? 0.5 : 1.0) * uWarm * vec3(0.55, 0.05, -0.55), 0.0);   // golden hour: what the low sun lights leans further to orange, what only the sky lights leans further to blue; what is deep orange by itself (desert rock, clouds over a low sun) is hardly pushed any further
  col *= 1.0 - uVig * r2 * 1.7;
  // High g: vision greys and tunnels; negative g: red. Hits flash.
  float tunnel = smoothstep(0.75 - uG * 0.7, 0.95 - uG * 0.5, sqrt(r2) * 1.6) * step(0.001, uG);
  col = mix(col, vec3(dot(col, vec3(0.33))) * 0.75, uG * 0.6) * (1.0 - tunnel * min(1.0, uG * 2.0) * 0.7);
  col = mix(col, vec3(0.5, 0.02, 0.0), uRed * 0.6) + vec3(1.0, 0.35, 0.1) * uFlash * (0.25 + r2);
  float hot = texelFetch(tDiffuse, ivec2(uv * uSize), 0).a; if (uOwn < 1.0) hot = max(hot, self);   // with several samples a pixel two of those numbers may have been averaged into a third: then it says only that something moves
  gl_FragColor = vec4(col, hot < 2.0 ? min(hot * 1.6, 0.85) : uOwn > 0.0 ? 0.0 : smoothstep(0.3, 1.5, length(own(hot) * uSize)));
}`;
// Glass and mist seen from both sides are drawn once, not back and front one after the other: that took two programs each, and three.js worked out which ones again every frame.
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { get: () => true, set() {} });
/** Auto's judgement, a frame at a time: `judge(dt, gpu, was)` returns the share of the screen's width the world should be drawn at, `was` for no change. `gpu` is the graphics chip's own time in seconds, 0 where the browser cannot say.
 *  Every change of size makes all the pictures anew and costs a frame or two, so it goes down at once to what fits, up only when there is a lot to gain, and more and more slowly the more often going up has not lasted.
 *  Where the chip's time is not known and a picture of a third of the points comes no sooner, something else sets the pace (a phone saving its battery draws 30 a second whatever is asked): the size goes back to where it was and that pace is the one to keep.
 *  Not where frames take so long that they are counted short (0.1 s at most, in `frame()`): there nothing shows whether smaller helps, and smaller it stays. */
export function pacer(least = 0.3) { let avg = 1 / 60, wait = 0, calm = 0, patience = 4, rose = false, from = 0, slow = 0, pace = 0;
  return (dt, gpu, was) => { avg += (dt - avg) * 0.06; wait += dt; if (wait < (gpu > 0.025 ? 0.7 : 1.5)) return was;                    // a new size gets a moment to settle before it is judged
    if (avg < pace * 0.8) pace = 0; const late = avg > Math.max(1 / 52, pace * 1.2) && (!gpu || gpu > avg * 0.55), spare = avg < 1 / 50 && (!gpu || gpu < 0.0095); calm = spare ? calm + dt : 0; let want = was; if (!late) from = 0; else if (!from) { from = was; slow = avg; }
    if (late && !gpu && (was < from * 0.58 || was <= least) && avg > slow * 0.9 && avg < 0.06) { want = from; pace = avg; from = 0; }
    else if (late) { want *= gpu ? Math.min(0.94, Math.max(0.55, Math.sqrt(0.0125 / gpu))) : Math.max(0.78, 0.94 / 60 / avg); if (rose && wait < 25) patience = Math.min(60, patience * 2); }   // timed graphics: straight to the size that fits, not a step at a time
    else if (calm > (gpu ? patience : patience * 1.5)) want *= gpu ? Math.min(1.4, Math.sqrt(0.0125 / gpu)) : 1.1;
    want = Math.min(1, Math.max(least, want)); if (Math.abs(want - was) < 0.01) return was; rose = want > was; wait = calm = 0; avg = 1 / 58; return want; }; }
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = /[?&]test/.test(location.search);   // asking after errors waits for the driver, once for every program
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // three.js blurs the sky's picture in half precision (PMREMGenerator), with sums and bit shifts that need the whole. Chips that take it at its word (phones, Safari, OpenGL) got the sky's light from the wrong side, and under a high sun not a number: black aircraft by day in the desert and the tropics.
  { const gl = renderer.getContext(), hand = gl.shaderSource; gl.shaderSource = (s, text) => hand.call(gl, s, text.replace(/precision mediump (float|int);/g, 'precision highp $1;')); }
  { const g = renderer.getContext().getExtension('WEBGL_provoking_vertex'); g?.provokingVertexWEBGL(g.FIRST_VERTEX_CONVENTION_WEBGL); }   // a flat varying takes its value from a triangle's first corner, as Direct3D does it. WebGL's rule is the last one, and for that the browser puts a geometry shader in front of every such material: a second of waiting each at the first draw, and slower ever after
  // Shaders are translated by the graphics driver, a third of a second each on Intel graphics under Windows. three.js waits for each one where it is first used: on a first visit the page stood still for half a minute.
  // Handed over together the driver does them side by side in the background. So while `stage.eager` is on, whatever needs a program that is not done yet is left out of the picture until it is.
  const WAIT = {}, programs = renderer.info.programs, direct = renderer.renderBufferDirect; let open = false; renderer.missed = 0;   // missed: how often something was left out. Whoever draws a picture once and keeps it looks whether the number moved
  programs.push = function (p) { const get = p.getUniforms; p.getUniforms = () => { if (open && !p.isReady()) throw WAIT; p.getUniforms = get; return get.call(p); }; return Array.prototype.push.call(this, p); };   // the first thing three.js asks of a program it is about to use, before it has changed anything
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => { try { direct(camera, scene, geometry, material, object, group); } catch (e) { if (e !== WAIT) throw e; renderer.missed++; } };
  /** Hands over every program the given things will need, seen or not, without waiting for any. */
  function warm(root, eye = camera, all = scene) { const seen = new Set(), list = []; root.traverse(o => { const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) { const k = [x.id, o.isInstancedMesh, !!o.instanceColor, o.isBatchedMesh, o.isSkinnedMesh, o.geometry?.attributes.color?.itemSize].join(); if (!seen.has(k)) { seen.add(k); list.push(o); } } });
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(mirror); renderer.compile({ traverse: f => list.forEach(f), traverseVisible() {} }, eye, all); renderer.setRenderTarget(was); for (const o of list) for (const m of [o.material].flat()) stuff.add(m); }
  // The pictures of everything handed over go to the graphics chip in the same wait, a few milliseconds' worth at a time: sent at the first draw they were another three seconds.
  const stuff = new Set(), sent = new Set(); let bag = [], look = 0;
  function feed(ms) { const now = performance.now(), end = now + ms; if (!bag.length && now > look) { look = now + 400; for (const m of stuff) for (const v of [...Object.values(m), ...Object.values(renderer.properties.get(m).uniforms || {}).map(u => u?.value)].flat()) if (v?.isTexture && !sent.has(v) && v.version && v.image && v.image.complete !== false && !v.isRenderTargetTexture && !v.isDepthTexture && !v.isVideoTexture) { sent.add(v); bag.push(v); } }
    while (bag.length && performance.now() < end) { const t = bag.pop(); if (t.version && renderer.properties.get(t).__version !== t.version) renderer.initTexture(t); } return bag.length; }
  const ms = new THREE.Vector2(), scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 1e-5); // only switches the shared air on
  const camera = new THREE.PerspectiveCamera(60, 1, 2, 160000);

  const sky = new Sky(); sky.scale.setScalar(150000); sky.renderOrder = 9; sky.geometry = new THREE.SphereGeometry(0.5, 32, 16);
  sky.material.fragmentShader = sky.material.fragmentShader.replace('void main() {', 'uniform float uNight, uGrey, uVeil; uniform vec3 uHaze, uGlow;\nvoid main() {').replace(/}\s*$/, `
    if (uGrey > 0.0) { gl_FragColor.rgb = min(gl_FragColor.rgb, 1.5); float l = dot(gl_FragColor.rgb, vec3(0.25, 0.6, 0.15)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.92, 0.98, 1.06) * 0.3 * (1.0 - exp(-l / 0.45)), uGrey); }   // bad weather: what shows between the clouds is more cloud, higher up, too thick for the sun's disc
    if (uNight > 0.0) {   // after dark: deep blue over a paler horizon, stars, the band of the galaxy, and the moon with its halo
      vec3 d = direction; float y = max(d.y, 0.0), m = dot(d, vSunDirection); vec3 c = mix(vec3(0.021, 0.03, 0.046), vec3(0.0036, 0.0062, 0.0145), pow(y, 0.45)), q = d * 170.0, id = floor(q), h = fract(sin(vec3(dot(id, vec3(12.99, 78.23, 37.7)), dot(id, vec3(39.35, 11.13, 83.15)), dot(id, vec3(73.16, 52.24, 9.15)))) * 43758.5453);
      float band = exp(-pow(dot(d, normalize(vec3(0.62, 0.35, 0.7))) * 3.6, 2.0)), px = max(length(fwidth(q)), 0.001), r = max(0.13, px), star = step(0.982 - 0.02 * band, h.x) * smoothstep(r, 0.0, length(fract(q) - 0.5 - (h - 0.5) * 0.4)) * h.y * h.y * min(1.0, 0.02 / (px * px)) * smoothstep(0.0, 0.18, d.y);
      c += vec3(0.007, 0.0075, 0.0105) * band * smoothstep(0.0, 0.4, d.y) + mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.65), h.z) * star * 0.9;
      float disc = smoothstep(0.99990, 0.99993, m); vec2 s = vec2(dot(d, normalize(cross(vec3(0.0, 1.0, 0.0), vSunDirection))), d.y - vSunDirection.y) * 90.0; c += vec3(0.35, 0.42, 0.55) * (pow(max(m, 0.0), 900.0) * 0.16 + pow(max(m, 0.0), 40.0) * 0.02) + disc * vec3(1.0, 0.97, 0.9) * (1.15 - 0.45 * smoothstep(0.2, 0.7, sin(s.x * 5.0 + 1.0) * sin(s.y * 6.0 + s.x * 2.0) * 0.5 + 0.5));
      c = mix(c, vec3(0.022, 0.028, 0.040), min(1.0, uGrey * 1.25)); gl_FragColor.rgb = mix(gl_FragColor.rgb, c, uNight); }
    if (uVeil > 0.0) { vec3 d = direction; float s = max(dot(d, vSunDirection), 0.0); gl_FragColor.rgb = mix(uHaze + uGlow * (pow(s, 5.0) * 0.5 + pow(s, 48.0) * 0.8), min(gl_FragColor.rgb, 40.0), exp(-uVeil * exp(-max(cameraPosition.y, 0.0) / 1700.0) / max(d.y, 0.005))); }   // thick haze lies over the sky as it does over the land (applyAir), or far hills stand out pale against a darker sky
    gl_FragColor.a = 0.0; }`); const veiled = { value: 0 }; Object.assign(sky.material.uniforms, { uVeil: veiled, uHaze: AIR.uHaze, uGlow: AIR.uGlow }); sky.material.uniforms.uNight = AIR.uNight; const grey = sky.material.uniforms.uGrey = { value: 0 }; scene.add(sky);   // last of the solid things: only where nothing covers it
  let lift = 0.08, span = 70; const sun = new THREE.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 700 }); sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer), probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), probeCam = new THREE.PerspectiveCamera(20, 1, 1, 400000), px = new Float32Array(64);
  const skyScene = new THREE.Scene(), floor = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 12, 0, 6.2832, 1.63, 1.52), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })), veil = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, transparent: true }));   // veil: the clouds' share of the skylight, which is white, not blue; floor: the land and sea as the sky's lower half, so light comes up off the ground onto bellies and under wings
  let envRT = null, time = TIMES.golden, falling = 'clear'; const weather = createWeather(scene), storm = createStorm(scene, weather.width);

  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) noise[i * 4] = Math.random() * 256;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) noise[(y * 256 + x) * 4 + 1] = noise[(((y - 17) & 255) * 256 + ((x - 37) & 255)) * 4]; // lets one fetch give two layers of 3D noise
  const noiseTex = new THREE.DataTexture(noise, 256, 256); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.needsUpdate = true; AIR.uNoise.value = noiseTex; AIR.uVol.value = cloudVolume();

  // The player's own aircraft seen from its cockpit is drawn in a second pass (layer 1): its own depth range, so parts a hand's width from the eye
  // are not cut off, squeezed into the front of the depth buffer so it always lies in front of the world; and a shadow map tight enough for canopy frames.
  // Every light is on every layer: if two passes of a frame see a different number of lights, three.js looks up every material in the world again (4 ms a frame on the owner's laptop).
  const pitCam = new THREE.PerspectiveCamera(); pitCam.layers.set(1); sun.layers.enableAll(); const sc = sun.shadow.camera, sh = sun.shadow;
  let glow, flame, lit = 0, lit2 = 0;   // the light of guns and flares throws no shadow, so the cockpit walls have to be put between it and the panel by hand; nothing of the afterburner comes in at all (it turned the whole panel orange)
  const pit = { enabled: false, cabin: null, get on() { return this.enabled; }, camera: pitCam, before() { const e = pitCam.projectionMatrix.elements;
    pitCam.position.copy(camera.position); pitCam.quaternion.copy(camera.quaternion); pitCam.fov = camera.fov; pitCam.aspect = camera.aspect; pitCam.near = 0.05; pitCam.far = 80; pitCam.updateProjectionMatrix();
    for (const i of [2, 6, 10, 14]) e[i] = e[i] * 0.02 - e[i + 1] * 0.98; pitCam.projectionMatrixInverse.copy(pitCam.projectionMatrix).invert();
    sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.updateProjectionMatrix(); sh.normalBias = 0.012; if (glow ??= scene.getObjectByName('glow')) { lit = glow.intensity; glow.intensity *= 0.03; flame ??= scene.getObjectByName('flame'); lit2 = flame.intensity; flame.intensity = 0; } }, after() { if (glow) { glow.intensity = lit; flame.intensity = lit2; } cast(span); } };
  const lensU = { uT: { value: 0 }, uDim: { value: new THREE.Vector4(0, 0, 0.045, 1.7) }, uDistort: { value: 0.16 }, uGrain: { value: 0.018 }, uFringe: { value: 0.0016 }, uVig: { value: 0.2 }, uBlur: { value: 1 }, uOwn: { value: 1 }, uShutter: { value: 0 }, uExposure: { value: 1 }, uEye: { value: 1 }, uG: { value: 0 }, uRed: { value: 0 }, uFlash: { value: 0 }, uWarm: { value: 0 }, uSunVis: { value: 0 }, uAspect: { value: 1.6 }, uDrops: { value: 0 }, uFlow: { value: 0 }, uIce: { value: 0 }, uFrost: { value: new THREE.TextureLoader().load('./assets/frost.webp') }, uDust: { value: dust() }, uFocus: { value: new THREE.Vector2() }, uBolt: { value: 0 }, uHeat: { value: 0 }, uHeatR: { value: 0.05 }, uHeatA: { value: new THREE.Vector2() }, uHeatB: { value: new THREE.Vector2() }, uSunUv: { value: new THREE.Vector2(0.5, 0.5) } };
  lensU.toneMappingExposure = lensU.uExposure;
  const post = createPost(renderer, scene, camera, { AIR, airGlsl: AIR_GLSL, lensFrag: LENS_FRAG, lensU, pit }); post.cloudU.uMist = MIST;

  // The sun's own shadow map, so many metres round your aircraft. Low down it has to reach the ground about you; high up there is only you and whoever flies beside you, and the same picture drawn smaller shows a fin's shadow three times as sharp.
  function cast(r) { span = r; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.updateProjectionMatrix(); sh.normalBias = lift * r / 70; sh.bias = -0.0005 * r / 70; AIR.uFarNear.value.w = r / 70; }
  const reach = (focus, movers) => { let r = 24; for (const m of movers) { const d = m.pos.distanceTo(focus) + m.r; if (d < 70) r = Math.max(r, d); } return Math.max(r, 70 - Math.max(0, (stage.near?.high ?? 0) - 50)); };
  const maps = {};   // the sun's shadow map in both sizes, kept
  let quality = 2, scale = 1, drawnH = 1, lite = false, fine = true; const sunScreen = new THREE.Vector3();
  function resize() {   // the canvas always has the screen's own pixels; the world is drawn at a share of them and enlarged (Ultra: at more of them, and averaged down by the browser)
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = devicePixelRatio || 1, full = Math.min(dpr, POCKET ? 2 : 1.25), share = [0.55, 0.75, 1, 1][quality] * scale; fine = share > (fine ? 0.3 : 0.36);   // a phone's points are a third the size of a monitor's and it is held closer: it gets a canvas of two to a CSS pixel, unless its chip is so slow that enlarging to that would be most of the work
    const out = quality > 2 ? Math.min(Math.max(dpr, 1.5), 2) : fine ? full : Math.min(full, 1.25), k = quality > 2 ? share : Math.min(1, share * full / out);
    if (w !== ms.w || h !== ms.h || out !== ms.out) { Object.assign(ms, { w, h, out }); renderer.setPixelRatio(out); renderer.setSize(w, h, false); }   /* the canvas is made anew each time it is given a size, the same one too */ renderer.getDrawingBufferSize(ms); drawnH = ms.y * k; post.setSize(Math.max(8, Math.round(ms.x * k)), Math.max(8, Math.round(ms.y * k)), ms.x, ms.y, quality, lite);
    lensU.uFringe.value = quality && !POCKET ? 0.0016 : 0; camera.aspect = w / h; camera.updateProjectionMatrix(); const px = quality ? 2048 : 1024; if (sun.shadow.mapSize.x !== px) { maps[sun.shadow.mapSize.x] = sun.shadow.map; sun.shadow.mapSize.set(px, px); sun.shadow.map = maps[px] || null; } lift = quality ? 0.08 : 0.2; cast(span);   // the coarser the map, the further off the ground it is read, or level ground shades itself in ripples
  }
  new ResizeObserver(resize).observe(canvas); resize();

  // The sky's picture at its most blurred, looked at in 512 directions spread evenly, and the nine numbers that come nearest to it.
  const rose = new THREE.WebGLRenderTarget(32, 16, { type: THREE.FloatType }), petals = new Float32Array(2048); let asks;
  function nine() { const h = envRT.texture.image.height, mip = Math.log2(h) - 2;
    asks ??= new FullScreenQuad(new THREE.ShaderMaterial({ defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(2 ** mip, 112)), CUBEUV_TEXEL_HEIGHT: 1 / h, CUBEUV_MAX_MIP: mip.toFixed(1) }, uniforms: { envMap: { value: null } }, depthTest: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: '#include <common>\n#include <cube_uv_reflection_fragment>\nuniform sampler2D envMap; void main() { float y = gl_FragCoord.y / 8.0 - 1.0, a = gl_FragCoord.x * PI / 16.0, r = sqrt(1.0 - y * y); gl_FragColor = textureCubeUV(envMap, vec3(r * cos(a), y, r * sin(a)), 1.0); }' }));
    asks.material.uniforms.envMap.value = envRT.texture; renderer.setRenderTarget(rose); asks.render(renderer); renderer.readRenderTargetPixels(rose, 0, 0, 32, 16, petals); renderer.setRenderTarget(null);
    for (const c of AIR.uSky9.value) c.set(0, 0, 0);
    for (let i = 0; i < 512; i++) { const y = ((i >> 5) + 0.5) / 8 - 1, a = ((i & 31) + 0.5) * Math.PI / 16, q = Math.sqrt(1 - y * y), x = q * Math.cos(a), z = q * Math.sin(a), k = [1, 3 * x, 3 * y, 3 * z, 15 * x * y, 15 * y * z, 15 * x * z, 1.25 * (3 * y * y - 1), 3.75 * (x * x - z * z)];
      AIR.uSky9.value.forEach((c, j) => { c.x += petals[i * 4] * k[j] / 512; c.y += petals[i * 4 + 1] * k[j] / 512; c.z += petals[i * 4 + 2] * k[j] / 512; }); } }
  function setTime(name, land = 'temperate', weather = 'clear', sunAt) {   // sunAt { az, elev }: the sun somewhere else than the hour puts it
    time = { ...(TIMES[name] || TIMES.golden), ...sunAt }; if (time.bolts) weather = land === 'winter' ? 'snow' : 'rain'; else if (WEATHER[weather]) { const W = WEATHER[weather]; time.cover = W.cover; time.sun *= time.moon ? 0.26 : W.sun;   /* a moon behind rain cloud still lights the night, far more evenly than a sun does the day */ time.haze = Math.max(time.haze * W.haze, W.least || 0); time.warm = (time.warm || 0) * W.warm; time.lamps = Math.max(time.lamps || 0, W.lamps); time.turbidity += W.thick || 0; time.exposure *= W.bright || (time.elev > 12 && !time.moon ? 1.5 : 1.15);   /* the hour's own exposure counts on the sun */ time.grey = weather === 'haze' && time.elev < 12 ? 0 : W.grey;   /* a low sun turns the dust to gold; a high one leaves it cold and grey */ } if (weather === 'rain' && time.moon) time.bolts = 0.7; grey.value = time.grey || 0;
    const P = PLACE[land] || {}, cap = P.cap || (weather === 'snow' ? [0.8, 0.84, 0.9, 0.6] : [0, 0, 0, 0]); if (weather !== 'haze') time.haze *= P.haze || 1; if (time.elev > 12) time.elev *= P.sun || 1; if (weather === 'clear') { time.cover += P.cover || 0; time.warm = (time.warm || 0) + (P.warm || 0) * (time.moon ? 0 : 1); } AIR.uCap.value.fromArray(cap); { const k = Object.keys(GROUND).indexOf(land) * 5 + Object.keys(TIMES).indexOf(name); SKY.x = (k * 17300) % 47000; SKY.z = (k * 29900) % 53000; SKY.cold = { winter: 1.6, desert: 0.7, tropic: 0.6 }[land] || 1; }   // no two skies the same
    falling = weather === 'haze' ? 'clear' : weather; AIR.uWet.value = weather === 'rain' ? 1 : 0; AIR.uFlakes.value = weather === 'snow' ? 1 : 0; AIR.uLamps.value = time.lamps || 0; AIR.uNight.value = time.moon ? 1 : 0;
    const el = time.elev * Math.PI / 180, az = time.az * Math.PI / 180, dir = AIR.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); castShadows(dir);
    const u = sky.material.uniforms; u.turbidity.value = time.turbidity; u.rayleigh.value = time.rayleigh; u.mieCoefficient.value = time.mie || 0.005; lensU.uWarm.value = time.warm || 0; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(dir);
    lensU.uExposure.value = time.exposure;
    // Light the world with the sky itself, and read the haze colours off its horizon.
    veiled.value = 0; skyScene.add(sky);
    const look = (x, y, z, out) => { probeCam.position.set(0, 0, 0); probeCam.lookAt(x, y, z); renderer.setRenderTarget(probe); renderer.render(skyScene, probeCam); renderer.readRenderTargetPixels(probe, 0, 0, 4, 4, px); renderer.setRenderTarget(null);
      let r = 0, g = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; } return out.setRGB(r / 16, g / 16, b / 16); };
    const away = new THREE.Color(), toward = new THREE.Color();
    look(-dir.z, 0.03, dir.x, away); look(dir.x, 0.05, dir.z, toward); look(-dir.x * 0.3, 1, -dir.z * 0.3, AIR.uZenith.value);
    scene.add(sky);
    if (weather === 'haze' && time.grey) { away.multiply(COLD); toward.multiply(COLD); } if (P.tint && !time.moon) { const t = new THREE.Color(...P.tint); away.multiply(t); toward.multiply(t); } AIR.uHaze.value.copy(away); AIR.uGlow.value.copy(toward).sub(away).multiplyScalar(0.9); AIR.uGlow.value.r = Math.max(0, AIR.uGlow.value.r); AIR.uGlow.value.g = Math.max(0, AIR.uGlow.value.g); AIR.uGlow.value.b = Math.max(0, AIR.uGlow.value.b);
    AIR.uHazeK.value = time.haze; veiled.value = weather === 'haze' ? time.haze * 1700 : 0; AIR.uCover.value = SKY.cover = time.cover; post.cloudU.uMistK.value = ({ golden: 1, day: 0.45, dusk: 0.8, night: 0.6 }[name] ?? 1) * ({ autumn: 1.5, spring: 1.2, desert: 0, tropic: 1.3 }[land] ?? 1) * (weather === 'rain' ? 1.6 : 1);
    // Sunlight reddens and dims as it sinks: it comes through more air (so many times the thickness overhead), and the air takes blue first, then green.
    // On a clear day a face turned to the sun gets three to five times the light of the whole sky (tests: light.js numbers in CLAUDE.md): that is what makes a shadow read as one.
    const deep = 1 / (Math.sin(el) + 0.03);
    if (time.moon) sun.color.setRGB(0.62, 0.76, 1); else sun.color.setRGB(1, Math.exp(-0.055 * deep), Math.exp(-0.18 * deep)); sun.intensity = time.sun * Math.exp(-0.05 * deep);
    AIR.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32); AIR.uBounce.value.copy(sun.color).multiplyScalar(sun.intensity * BOUNCE);
    scene.environmentIntensity = 0.9;
    floor.material.color.setRGB(...(GROUND[land] || GROUND.temperate)).multiply(new THREE.Color().copy(sun.color).multiplyScalar(sun.intensity * Math.sin(el) / Math.PI).add(AIR.uZenith.value));
    { const Z = AIR.uZenith.value, w = (Z.r * 0.3 + Z.g * 0.6 + Z.b * 0.1) * 1.5; veil.material.color.setRGB(w * 1.04, w, w * 0.96); veil.material.opacity = Math.min(0.85, time.cover * 0.8); }
    skyScene.add(sky, veil, floor); envRT?.dispose(); envRT = pmrem.fromScene(skyScene, 0, 1, 400000); scene.environment = envRT.texture; nine(); skyScene.remove(floor, veil); scene.add(sky);
  }

  const lens = lensU;
  // Planar reflection for the sea: the scene drawn once more from the camera's mirror image below the water, at a third of the size, cut off at the waterline.
  const FIELDS = [[HOME.x + 180, HOME.z, 520, HOME.halfLen + 500, HOME.elev], [ENEMY_BASE.x + 180, ENEMY_BASE.z, 520, ENEMY_BASE.halfLen + 500, ENEMY_BASE.elev], [CARRIER.x, CARRIER.z, 200, 400, CARRIER.deck]], blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), vcam = new THREE.PerspectiveCamera(), cut = new THREE.Plane(), cv = new THREE.Vector4(), mv = new THREE.Vector3(), mu = new THREE.Vector3(); let seaMesh;
  AIR.uReflect.value = mirror.texture;
  // Which water the picture is made for: the first the camera meets looking ahead, a lake or a river at its own height or else the sea. From one to the other the old picture fades before the new one comes.
  let pool = 0, shown = 1; const from = new THREE.Vector3(1e9, 0, 0), way = new THREE.Vector3();
  function water(P, dt) { let to = 0; camera.getWorldDirection(way); const a = Math.atan2(way.x, way.z); find: for (let i = 0, d = 0; i < 12; i++, d = d * 1.45 + 30) for (const o of [0, -0.25, 0.25]) { const x = P.x + Math.sin(a + o) * d, z = P.z + Math.cos(a + o) * d, f = wet(x, z, -3), h = f || i < 4 ? terrainHeight(x, z) : 1; if (h < 0) break find; if (f && h > 1 && h < P.y - 0.5) { to = h; break find; } if (!d) break; }
    if (from.distanceToSquared(P) > 3600) { pool = to; shown = 1; } else if (Math.abs(to - pool) < 6) { pool = to; shown = Math.min(1, shown + dt * 4); } else if ((shown -= dt * 4) <= 0) { pool = to; shown = 0.01; } from.copy(P); return pool; }
  function reflect(whole, dt) {
    const P = camera.position, damp = AIR.uWet.value > 0 && FIELDS.find(f => Math.abs(P.x - f[0]) < f[2] && Math.abs(P.z - f[1]) < f[3] && P.y > f[4] + 0.3 && P.y < f[4] + 130), Y = damp ? damp[4] : water(P, dt);   // in the rain near a runway or deck, the mirror is that wet surface
    const on = whole || !lite && (damp || (quality >= 1 && P.y - Y > (Y ? 0.5 : 3) && P.y - Y < 1500)); AIR.uReflectOn.value = 0; if (!on) return; AIR.uMirrorY.value = Y;
    seaMesh ??= scene.getObjectByName('sea'); { const k = [0.18, 0.22, 0.33, 0.4][quality] * Math.max(scale, 0.7); mirror.setSize(Math.max(4, ms.x * k | 0), Math.max(4, ms.y * k | 0)); }
    vcam.copy(camera); vcam.layers.enable(2); vcam.layers.enable(3); if (camera.view?.enabled) { vcam.projectionMatrix.elements[8] *= -1; vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert(); } vcam.position.y = 2 * Y - vcam.position.y;   // the mirror's picture is the other way round, so the menu's sideways shift of the view is too
    camera.getWorldDirection(mv).add(camera.position); mv.y = 2 * Y - mv.y; mu.set(0, 1, 0).applyQuaternion(camera.quaternion); mu.y *= -1; vcam.up.copy(mu); vcam.lookAt(mv); vcam.updateMatrixWorld();
    AIR.uReflectM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    { const e = vcam.projectionMatrix.elements; cut.normal.set(0, 1, 0); cut.constant = -Y - (damp ? 0.06 : 0.4); cut.applyMatrix4(vcam.matrixWorldInverse); const n = cut.normal; cv.set(n.x, n.y, n.z, cut.constant); cv.multiplyScalar(2 / (cv.x * (Math.sign(n.x) + e[8]) / e[0] + cv.y * (Math.sign(n.y) + e[9]) / e[5] - cv.z + cv.w * (1 + e[10]) / e[14])); e[2] = cv.x; e[6] = cv.y; e[10] = cv.z + 1; e[14] = cv.w; vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert(); }   // the near plane is laid along the water (Lengyel), so nothing under it is drawn. A clipping plane would do the same with a second set of every program
    const alpha = renderer.getClearAlpha(), drops = weather.fall.visible; const lawn = scene.getObjectByName('grass'); if (lawn) lawn.visible = !!whole; if (seaMesh) seaMesh.visible = false; sky.visible = weather.fall.visible = false; AIR.uReflect.value = blank; renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0);
    weather.px(vcam, mirror.height); renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha); renderer.shadowMap.autoUpdate = true; sky.visible = true; weather.fall.visible = drops; AIR.uReflect.value = mirror.texture; AIR.uReflectOn.value = damp ? 1 : shown; if (seaMesh) seaMesh.visible = true; if (lawn) lawn.visible = true; weather.px(camera, drawnH);
  }
  // What stands round the player's aircraft while it is on or near the ground, for its paint and glass to mirror: a cube of small pictures taken from where it stands, without it. One side is drawn at a time, every
  // fourth frame while it rolls and every eighth while it stands; the blurred copies three.js makes of a picture do for the duller paint.
  const cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eyes = new THREE.CubeCamera(0.5, 160000, cube); eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem(); let side = 0, rest = 0, hour;
  function around(whole) { const N = stage.near, at = AIR.uNearAt.value, k = N && whole ? 1 : N && !lite && !pit.enabled && !stage.room?.on ? 1 - THREE.MathUtils.smoothstep(N.high, 12, 35) : 0; at.w = k; if (!k) { hour = null; return; }
    const fresh = hour !== envRT || eyes.position.distanceToSquared(N.at) > 1600, rolls = eyes.position.distanceToSquared(N.at) > 0.25; if (!fresh && --rest > 0) return; rest = rolls ? 4 : 8; hour = envRT;   // another place or another hour: all six at once
    eyes.position.copy(N.at); eyes.updateMatrixWorld(); at.set(N.at.x, N.at.y, N.at.z, k); seaMesh ??= scene.getObjectByName('sea');
    const lawn = scene.getObjectByName('grass'), hide = [lawn, N.group, weather.fall].filter(o => o?.visible), mirrored = AIR.uReflectOn.value; for (const o of hide) o.visible = false; AIR.uReflect.value = blank; AIR.uReflectOn.value = 0; AIR.uNear.value = null; renderer.shadowMap.autoUpdate = false; sky.position.copy(N.at); veil.position.copy(N.at); veil.scale.setScalar(40); scene.add(veil);
    for (let n = fresh ? 6 : 1; n--; side = (side + 1) % 6) { cube.texture.generateMipmaps = !n; renderer.setRenderTarget(cube, side); renderer.clear(); renderer.render(scene, eyes.children[side]); }
    renderer.setRenderTarget(null); scene.remove(veil); veil.position.set(0, 0, 0); veil.scale.setScalar(1); sky.position.copy(camera.position); renderer.shadowMap.autoUpdate = true; AIR.uReflect.value = mirror.texture; AIR.uReflectOn.value = mirrored; AIR.uNear.value = cube.texture; for (const o of hide) o.visible = true; }
  // What the cockpit's mirrors show: the world behind the pilot and his own tail, drawn small from his eye about 20 times a second, without the cockpit. Each mirror looks its picture up by where it throws his glance (pit.js), so it may be bent and hang anywhere.
  const astern = new THREE.WebGLRenderTarget(320, 224, { type: THREE.HalfFloatType }), rear = new THREE.PerspectiveCamera(56, 320 / 224, 0.5, 160000), about = new THREE.Quaternion(0, 1, 0, 0), behindAt = new THREE.Vector3(); for (const l of [1, 2, 3]) rear.layers.enable(l); let seen = 0;
  BEHIND.uBehind.value = astern.texture; BEHIND.uBehindM.value.makeRotationFromQuaternion(about).premultiply(rear.projectionMatrix);
  // A mirror is a hand wide, so whatever would come out smaller than about three of its points is left out of it: the town and the parked aircraft from two kilometres up cost more than the rest of the picture. Of what is many things in one (a block of houses, a row of aircraft) the single thing counts.
  const inView = THREE.Frustum.prototype.intersectsObject, ball = new THREE.Sphere(); let glance = false;
  THREE.Frustum.prototype.intersectsObject = function (o) { if (glance && o.isMesh) { const many = o.isInstancedMesh && o.boundingSphere, g = o.geometry.boundingSphere, block = o.name.startsWith('far '); if (g) { ball.copy(many || g).applyMatrix4(o.matrixWorld); const one = block ? 10 : many ? g.radius : ball.radius; if (one < 0.006 * (ball.center.distanceTo(rear.position) - (many || block ? ball.radius : 0))) return false; } } return inView.call(this, o); };
  function behind(whole) { const C = pit.cabin, on = BEHIND.uBehindOn; if (!C || !(whole || pit.enabled && !lite && !stage.room?.on)) { on.value = 0; return; } if (!whole && on.value && Math.abs(AIR.uTime.value - seen) < 0.04) return; seen = AIR.uTime.value;
    C.updateWorldMatrix(true, false); C.matrixWorld.decompose(rear.position, rear.quaternion, behindAt); behindAt.copy(rear.position); rear.quaternion.multiply(about); rear.updateMatrixWorld();
    const hide = [scene.getObjectByName('grass'), weather.fall, C].filter(o => o?.visible), mirrored = AIR.uReflectOn.value; for (const o of hide) o.visible = false; AIR.uReflect.value = blank; AIR.uReflectOn.value = 0; renderer.shadowMap.autoUpdate = false; veil.position.copy(behindAt); veil.scale.setScalar(40); scene.add(veil); weather.px(rear, astern.height);
    glance = !whole; renderer.setRenderTarget(astern); renderer.clear(); renderer.render(scene, rear); renderer.setRenderTarget(null); glance = false; weather.px(camera, drawnH);
    scene.remove(veil); veil.position.set(0, 0, 0); veil.scale.setScalar(1); renderer.shadowMap.autoUpdate = true; AIR.uReflect.value = mirror.texture; AIR.uReflectOn.value = mirrored; for (const o of hide) o.visible = true; on.value = 1; }
  // Everything there is, for one frame behind the loading screen: what is out of the picture, switched off (the afterburner's flame, a missile's smoke, the cockpit) or has nothing to show yet. Left out, it cost its half second the first time it was seen in flight.
  function bare(root) { const undo = [], set = (o, k, v) => { const was = o[k]; if (was === v) return; o[k] = v; undo.push(() => { o[k] = was; }); }; camera.layers.enable(1); undo.push(() => camera.layers.disable(1));
    root.traverse(o => { if (o.isLight) return; set(o, 'visible', true); if (!o.material) return; set(o, 'frustumCulled', false); if (o.isInstancedMesh && !o.count) set(o, 'count', 1); const g = o.geometry; if (g.drawRange.count === 0) set(g.drawRange, 'count', 3); if (g.instanceCount === 0) set(g, 'instanceCount', 1); });
    return undo; }
  let glareT = 0, sunward = 0; const farSun = new THREE.Vector3();
  function render(dt, focus, movers = []) {
    SKY.t = AIR.uTime.value += dt; AIR.uDrift.value.set(SKY.x + SKY.late * 11, SKY.z + SKY.late * 5); lens.uT.value = (lens.uT.value + dt) % 100;
    sky.position.copy(camera.position);
    camera.updateMatrixWorld(); sunScreen.copy(camera.position).addScaledVector(AIR.uSunDir.value, 1e5).project(camera); lens.uAspect.value = camera.aspect; // matrices first: the camera has just been moved
    const inFront = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.4 && Math.abs(sunScreen.y) < 1.4;
    lens.uSunVis.value += ((inFront ? Math.min(1, time.sun / 5) * (1 - 0.6 * Math.max(0, time.cover - 0.45) / 0.25) : 0) - lens.uSunVis.value) * (dt ? Math.min(1, dt * 6) : 1); if (inFront) lens.uSunUv.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5); // a still frame (dt 0) shows the glare a moving one would have settled to
    // Looking into the sun the eye stops down: the sun is a disc again, ridges and aircraft before it are dark shapes, and the sky keeps its colour. Whether the sun is hidden is looked up four times a second.
    if (!time.moon && (dt === 0 || (glareT -= dt) < 0)) { glareT = 0.25; sunward = 0; if (inFront && !stage.room) { const c = camera.position, d = AIR.uSunDir.value; let clear = time.elev > 0 ? 1 : 0; for (let t = 60; clear && t < 16000; t *= 1.18) if (terrainHeight(c.x + d.x * t, c.z + d.z * t) > c.y + d.y * t) clear = 0; sunward = clear * (1 - cloudy(c, farSun.copy(c).addScaledVector(d, 9000))) * (1 - 0.8 * (time.grey || 0)); } }
    const stop = 1 - (time.elev < 20 ? 0.56 : 0.34) * (pit.on ? 0.6 : 1) * (inFront && !time.moon && !stage.room ? sunward * (1 - THREE.MathUtils.smoothstep(Math.hypot(sunScreen.x, sunScreen.y), 0.45, 1.3)) : 0); lens.uEye.value += (stop - lens.uEye.value) * (dt ? Math.min(1, dt * (stop < lens.uEye.value ? 3 : 1.6)) : 1);
    const mist = cloudAt(camera.position.x, camera.position.y, camera.position.z), damp = Math.max(falling === 'rain' && camera.position.y < 1900 ? 1 : 0, Math.min(1, mist * 1.6), stage.spray || 0) * (pit.on ? 1 : 0.6), was = lens.uDrops.value; lens.uDrops.value = Math.max(0, was + Math.min(Math.max(damp - was, dt ? -dt * 0.4 : -1), dt ? dt * 1.6 : 1));
    weather.update(dt, camera, falling, drawnH, mist); lens.uFlow.value = (lens.uFlow.value + dt * Math.min(1.8, weather.speed / 130)) % 4096; lens.uIce.value = stage.ice;
    lens.uBolt.value = storm.tick(dt, camera, time.bolts || 0, time.exposure, stage.onThunder);
    cast(reach(focus, movers)); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(AIR.uSunDir.value, 300); AIR.uFarNear.value.x = focus.x; AIR.uFarNear.value.y = focus.y; AIR.uFarNear.value.z = focus.z;
    const room = stage.room; if (room?.on) lens.uSunVis.value = lens.uDrops.value = lens.uIce.value = 0; lens.uDim.value.x = room?.on ? 0 : AIR.uNight.value * 0.7; const shut = !open; open = stage.eager; const undo = stage.whole ? bare(room?.on ? room.scene : scene) : []; stage.whole = false; timed(() => { if (!room?.on || room.sees()) { const all = undo.length > 0; reflect(all, dt); around(all); behind(all); } post.render(dt, movers, room, undo.length > 0); }); if (shut) open = false; for (const f of undo) f(); pace(dt);
  }
  // Auto quality: the size of the picture the world is drawn at follows how long frames take, down when they run late and back up when the graphics have time to spare.
  // Where the browser can time the graphics chip, a slow processor is not mistaken for slow graphics.
  const gl = renderer.getContext(), clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let q = null, asked = false, gpu = 0;
  function timed(draw) {   // the last answer is read before this frame's work is handed over: asking the chip anything waits until it has taken in all that was sent
    if (asked && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { const s = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e9; gpu = gpu ? gpu + (s - gpu) * 0.2 : s; } gl.deleteQuery(q); q = null; asked = false; }
    const run = clock && !q; if (run) { q = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, q); } draw(); if (run) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked = true; } }
  const SHARE = [0.55, 0.75, 1], judge = pacer(POCKET ? 0.19 : 0.3);
  function pace(dt) {
    if (stage.lockQuality || dt <= 0) return; const was = SHARE[quality] * scale, want = judge(dt, gpu, was); if (want === was) return;
    quality = want > 0.87 ? 2 : want > 0.62 ? 1 : 0; scale = want / SHARE[quality]; lite = want < (lite ? 0.48 : 0.38); gpu = 0; resize(); stage.onPace?.(quality, scale, lite);
  }
  const stage = { ice: 0, weather, storm, renderer, scene, camera, sun, lens, pit, render, setTime, resize, eager: false, whole: false, feed, /** Draws without waiting for programs: whatever has none yet is left out. */ draft(draw) { open = true; try { draw(); } finally { open = false; } }, warm(...what) { post.warm(); warm(...(what.length ? what : [scene])); }, /** How many programs the driver is still working on. */ get pending() { let n = 0; for (const p of programs) if (!p.isReady()) n++; return n; }, get time() { return time; }, get drawn() { return drawnH; }, get quality() { return quality; }, set quality(q) { quality = q; scale = 1; resize(); }, get scale() { return scale; }, set scale(s) { scale = s; resize(); }, get lite() { return lite; }, set lite(v) { lite = v; resize(); }, get gpu() { return gpu; }, lockQuality: false };
  return stage;
}
