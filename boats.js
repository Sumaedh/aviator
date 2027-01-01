// What floats: boats at the quay and at anchor, trawlers, yachts and two container ships on their way, buoys. Their shapes are in the stock (tools/boats.py, tools/stock.mjs); here is where they are, how they ride the swell, the wake they
// leave (worked out in the sea's shader from the four that matter most) and how they go down. Where each is at a moment follows from the clock alone.
import * as THREE from 'three';
import { SIZE } from './stock.js';
import { swell, terrainHeight, BRIDGE } from './terrain.js';
import { BASIN } from './isles.js';

const NAVY = 0x1d3350, BLACK = 0x16181b, GREEN = 0x1f4a3a, RED = 0x8f2a20, WHITE = 0xe9ebe8, BLUE = 0x2f6690, TEAL = 0x2b7c86, ORANGE = 0xc4561f, W = Math.PI / 2;
/** At rest: name, x, z, the way its bow points (0 south, a quarter turn east), colour. */
export const MOORED = [
  ['trawler', -7093, -7284.2, W, RED], ['trawler', -7068, -7283.6, -W, NAVY], ['tugboat', -7030, -7281.4, W], ['launch', -7118.6, -7262, 0, TEAL], ['launch', -7118.6, -7249, Math.PI, WHITE], ['dinghy', -7105, -7203, W, WHITE], ['dinghy', -7099.6, -7203, W, ORANGE], ['dinghy', -7119.6, -7233, 0, BLUE],
  ['yacht', -7062, -7246, 2.2, WHITE], ['yacht', -7032, -7236, 2.35, NAVY], ['yacht', -7000, -7232, 2.1, WHITE], ['dinghy', -7054, -7239, 2.0, WHITE],   // the harbour
  ['yacht', -2688, -8085, 2.6, WHITE], ['launch', -2722, -8020, 2.4, RED], ['dinghy', -2736, -8140, 2.9, WHITE], ['dinghy', -2733, -8060, 2.5, GREEN], ['yacht', -2960, -8352, 2.7, GREEN], ['launch', -2905, -8318, 2.9, WHITE],   // off the hamlet's beaches
  ['yacht', -560, -5745, 2.4, WHITE], ['yacht', 160, -5760, 2.5, BLUE], ['launch', -300, -5712, 2.7, WHITE], ['dinghy', -90, -5690, 2.5, ORANGE], ['trawler', -1870, -5800, 2.3, GREEN],   // north of the runway
  ['buoy_red', -7034, -7168], ['buoy_green', -6946, -7168], ['buoy_red', -7022, -7010], ['buoy_green', -6930, -7010], ['buoy_red', -5120, -8720], ['buoy_green', -4830, -8720], ['buoy_red', -5120, -6900], ['buoy_green', -4830, -6900], ['buoy_bell', -6120, -6420], ['buoy_bell', -2350, -6240], ['buoy_bell', 1290, -5960]
];
/** Under way: name, metres a second, how far round it is at the start (0 to 1), colour, the round it makes. A round is a smooth closed line through these places. */
const ring = (x, z, a, b, turn = 1) => Array.from({ length: 8 }, (_, i) => [x + a * Math.cos(i * Math.PI / 4), z + turn * b * Math.sin(i * Math.PI / 4)]);
export const UNDERWAY = [
  ['freighter', 7, 0.06, NAVY, [[-4975, -11000], [-4975, -9900], [-4975, -8800], [-4975, BRIDGE.z], [-4975, -7000], [-5500, -6280], [-6500, -6120], [-7700, -6250], [-8900, -6700], [-9700, -7900], [-9700, -9400], [-9000, -10900], [-7600, -11900], [-6100, -11900]]],
  ['freighter', 7.5, 0.3, RED, ring(6500, -8250, 2600, 2000)],
  ['trawler', 3.4, 0.1, NAVY, ring(-1350, -8000, 560, 320)], ['trawler', 3.1, 0.6, GREEN, ring(-11300, -14500, 900, 600, -1)], ['trawler', 3.3, 0.35, RED, ring(4300, -18600, 800, 500)], ['trawler', 3.2, 0.8, WHITE, ring(-2600, -28800, 700, 420, -1)],
  ['yacht_sail', 3.6, 0.2, WHITE, ring(-5680, -9330, 340, 470)], ['yacht_sail', 3.9, 0.7, NAVY, ring(-1300, -6950, 900, 330, -1)], ['yacht_sail', 3.7, 0.45, WHITE, ring(2700, -6900, 800, 350)], ['yacht_sail', 3.4, 0.9, GREEN, ring(-1900, -8900, 420, 420)],
  ['launch', 11, 0, WHITE, ring(-3700, -6470, 850, 230)], ['launch', 12.5, 0.5, BLUE, ring(700, -6560, 1050, 260, -1)]
];
/** A closed line as points a few metres apart: x, z, direction, how sharply it turns (one over the radius, to the right). */
export function round(pts) { const P = [], n = pts.length; for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => pts[(i + k + n) % n]), m = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 12); for (let j = 0; j < m; j++) { const t = j / m, f = k => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))); P.push([f(0), f(1)]); } }
  const N = P.length, out = { n: N, x: new Float32Array(N), z: new Float32Array(N), s: new Float64Array(N + 1), way: new Float32Array(N), bend: new Float32Array(N) }; P.forEach(([x, z], i) => { const q = P[(i + 1) % N], p = P[(i + N - 1) % N]; out.x[i] = x; out.z[i] = z; out.s[i + 1] = out.s[i] + Math.hypot(q[0] - x, q[1] - z); out.way[i] = Math.atan2(q[0] - p[0], q[1] - p[1]); }); out.long = out.s[N];
  const raw = out.way.map((w, i) => { const v = out.way[(i + 1) % N] - w; return -Math.atan2(Math.sin(v), Math.cos(v)) / (out.s[i + 1] - out.s[i]); }); for (let i = 0; i < N; i++) { let m = 0; for (let k = -6; k <= 6; k++) m += raw[(i + k + N) % N] / 13; out.bend[i] = m; } return out; }

// The wakes, for the sea's shader: where, which way (x, z); then half the length, half the beam, speed, bend.
export const WAKES = { uWakeA: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 1)) }, uWakeB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } };
export const WAKE_GLSL = `uniform vec4 uWakeA[4], uWakeB[4];
  // What boats have done to the water here: white water behind the stern, the two arms of waves from the bow, a wash along the hull. x: how white; y: how far the ripples are pressed flat. Bends the slope g.
  vec2 wake_(vec2 p, float px, inout vec2 g) { vec2 w = vec2(0.0); for (int i = 0; i < 4; i++) { vec4 A = uWakeA[i], B = uWakeB[i]; if (B.z <= 0.0) continue; vec2 d = p - A.xy; float a = -dot(d, A.zw), lng = B.x, wide = B.y, far = B.z * 22.0 + lng * 5.0; if (a < -lng * 1.25 || a > far + lng) continue;
      float b = d.x * -A.w + d.y * A.z; b -= B.w * 0.5 * a * a; float side = abs(b), bow = a + lng, aft = a - lng; if (side > wide * 1.6 + bow * 0.42 + 2.0) continue;
      float n = sNoise(p * 0.35), m = sNoise(p * 0.09 + 5.0), quick = clamp(B.z / sqrt(9.81 * lng * 2.0) * 2.6, 0.0, 1.0); quick = max(quick, smoothstep(5.0, 14.0, wide) * 0.8);
      if (aft > -lng * 0.12) { float t = wide * (0.62 + 0.25 * smoothstep(0.0, lng * 2.0, aft)) + aft * 0.018, fade = exp(-max(aft, 0.0) / (B.z * 9.0)); w.x = max(w.x, smoothstep(t * (1.15 + 0.5 * n), t * 0.35, side) * fade * (0.45 + 0.75 * m) * (0.45 + 0.55 * quick)); w.y = max(w.y, smoothstep(t * 1.9, t * 0.1, side + t * (0.9 * m + 0.5 * n - 0.5)) * smoothstep(far, 0.0, aft)); }
      float off = side - wide * 0.7 - max(bow, 0.0) * 0.3, broad = 0.45 + wide * 0.1 + max(bow, 0.0) * 0.035, arm = exp(-off * off / (broad * broad)) * exp(-max(bow, 0.0) / (B.z * 11.0 + lng)) * quick * step(0.0, bow);
      g += normalize(A.zw * 0.4 + vec2(-A.w, A.z) * sign(b)) * arm * -0.55 * sin(off / broad * 2.6 - 0.6) * (1.0 - smoothstep(broad * 0.4, broad * 1.6, px)); w.x = max(w.x, arm * (0.55 * smoothstep(0.42, 0.7, n * 0.6 + m * 0.4) + 0.5 * exp(-bow / (lng * 0.5 + 2.0))));
      if (a > -lng * 1.05 && a < lng) w.x = max(w.x, smoothstep(wide * 0.22 + 0.5, 0.0, side - wide * (0.35 + 0.65 * smoothstep(-lng, -lng * 0.55, a))) * (0.35 + 0.5 * quick) * n * 1.3); }
    return w; }\n`;

const shallow = v => { v = Math.min(1, Math.max(0, v)); return 0.2 + 0.8 * v * v * (3 - 2 * v); };   // as in the sea's shader
const SMALL = /^buoy|dinghy/, SINK = { buoy_red: 5, buoy_green: 5, buoy_bell: 5, dinghy: 5, launch: 10, yacht: 20, yacht_sail: 20, trawler: 34, tugboat: 50, freighter: 260 }, DRAUGHT = { tugboat: -0.45 };
// After dark: a white light at the masthead (two on a ship), red to port and green to starboard under way, and the buoys flash. Metres right of the keel as you look from ahead, up, forward; colour; how big it glows; its beat.
const WHITE_ = [1, 0.93, 0.78], RED_ = [1, 0.06, 0.03], GREEN_ = [0.05, 1, 0.3], HIGH = { freighter: [[0, 23.6, -68.6], [0, 25.4, 84]], trawler: [[0, 9.3, 1.35]], tugboat: [[0, 13, 1]], launch: [[-0.5, 3.5, 0.3]], yacht: [[0, 16.8, 1]], yacht_sail: [[0, 16.8, 1]], buoy_red: [[0, 4.2, 0]], buoy_green: [[0, 4.2, 0]], buoy_bell: [[0, 4.2, 0]] }, BEAM = { freighter: [14, 14.5, -70], trawler: [1.05, 5.6, 1.6], launch: [1, 1.2, 1.9], yacht_sail: [1.2, 1.6, 4] };
/** Puts everything that floats into the stock (before it is welded, so that it stays from one mission to the next). */
export function createBoats(S) { const e = new THREE.Euler(0, 0, 0, 'YXZ'), fleet = [], best = [];
  const add = (name, c, o) => { const u = S.unit(name); if (c != null) { const k = new THREE.Color(c); u.c.set(k.r, k.g, k.b, 0.5); } const [w, h, l] = SIZE[name]; fleet.push({ u, name, w, h, l, x: 0, z: 0, way: 0, bend: 0, speed: 0, still: 1, down: 0, lean: 0, at: 0, k: 0, ...o }); };
  for (const [name, x, z, way = 0, c] of MOORED) add(name, c, { x, z, way, still: shallow(-terrainHeight(x, z) / 9) * (x > BASIN[0] && x < BASIN[1] && z > BASIN[2] && z < BASIN[3] ? 0.35 : 1) });   // the breakwater keeps the swell out of the harbour
  for (const [name, speed, start, c, pts] of UNDERWAY) { const path = round(pts); add(name, c, { path, speed, start: start * path.long }); }
  const lights = fleet.flatMap((b, n) => [...(HIGH[b.name] || []).map(p => { const buoy = SMALL.test(b.name), big = b.name === 'freighter'; return { b, at: new THREE.Vector3(...p), c: b.name === 'buoy_red' ? RED_ : b.name === 'buoy_green' ? GREEN_ : WHITE_, size: buoy ? 0.9 : big ? 2 : 0.7, beat: buoy ? 0.55 + (n % 5) * 0.06 : 0 }; }), ...(b.path && BEAM[b.name] ? [1, -1].map(s => ({ b, at: new THREE.Vector3(s * BEAM[b.name][0], BEAM[b.name][1], BEAM[b.name][2]), c: s > 0 ? RED_ : GREEN_, size: b.name === 'freighter' ? 1.3 : 0.4, beat: 0 })) : [])]);
  for (const l of lights) if (/^buoy|tugboat/.test(l.b.name)) l.at.y = l.b.h * (l.b.name === 'tugboat' ? 0.86 : 0.8);
  let was = 0;
  /** Moves everything on. frozen: how far winter has the coast in its ice; sails stay at home then. */
  function tick(t, cam, frozen) { const dt = Math.min(2, Math.max(0, t - was)); was = t; best.length = 0;
    for (const b of fleet) { const { u, path: P, l } = b, m = u.m.elements; if (b.name === 'yacht_sail' && frozen > 0.5) { m[13] = -900; continue; }
      if (u.broken) { b.down += dt; b.lean ||= Math.random() < 0.5 ? -1 : 1; } else b.down = b.lean = 0;
      const lost = b.down / SINK[b.name], go = P ? b.speed * Math.exp(-b.down / 5) : 0;
      if (P) { b.start += u.broken ? -b.speed * dt + go * dt : 0; const s = ((b.start + t * b.speed) % P.long + P.long) % P.long; let k = b.k; if (P.s[k] > s) k = 0; while (P.s[k + 1] < s) k++; b.k = k; const f = (s - P.s[k]) / (P.s[k + 1] - P.s[k]), j = (k + 1) % P.n, turn = P.way[j] - P.way[k]; b.x = P.x[k] + (P.x[j] - P.x[k]) * f; b.z = P.z[k] + (P.z[j] - P.z[k]) * f; b.way = P.way[k] + Math.atan2(Math.sin(turn), Math.cos(turn)) * f; b.bend = P.bend[k]; }
      if (lost >= 1) { m[13] = -900; continue; }
      const dx = Math.sin(b.way), dz = Math.cos(b.way), far = Math.hypot(b.x - cam.x, b.z - cam.z), fade = b.still * (1 - Math.min(1, Math.max(0, (far - 600) / 2000)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (far - 600) / 2000)))); let y = 0, pitch = 0, roll = 0;
      if (fade > 0) { const r = l * 0.36, q = Math.max(b.w * 0.4, 0.8), fore = swell(b.x + dx * r, b.z + dz * r, t), aft = swell(b.x - dx * r, b.z - dz * r, t), port = swell(b.x + dz * q, b.z - dx * q, t), star = swell(b.x - dz * q, b.z + dx * q, t); y = fade * (fore + aft + port + star) / 4; pitch = Math.atan((aft - fore) * fade / (2 * r)); roll = Math.atan((port - star) * fade / (2 * q)) * (b.w > 4 ? 0.6 : 0.85); }
      if (go > 8 && l < 12) pitch -= 0.055; if (b.name === 'yacht_sail') roll += 0.2; roll += 0.02 * Math.sin(t * 0.9 + b.x) * Math.min(1, 6 / b.w);   // a fast boat lifts its bow; a yacht under sail leans
      const k = lost * lost * (3 - 2 * lost); y += (DRAUGHT[b.name] || 0) - (b.h * 0.75 + 5) * lost ** 2.6; pitch += 0.42 * k * (l > 60 ? 0.35 : 1) * (b.lean > 0 ? 1 : -1); roll += b.lean * 1.05 * k * (l > 60 ? 0.5 : 1);
      u.m.makeRotationFromEuler(e.set(pitch, b.way, roll)).setPosition(b.x, y, b.z); if (u.sound) u.sound.m.copy(u.m);
      if (go > 0.6) { const d = far / (l * 6 + b.speed * 25); if (d < 6) { b.d = d; b.go = go; best.push(b); } } }
    best.sort((a, b) => a.d - b.d); for (let i = 0; i < 4; i++) { const b = best[i], A = WAKES.uWakeA.value[i], B = WAKES.uWakeB.value[i]; if (!b) { B.z = 0; continue; } A.set(b.x, b.z, Math.sin(b.way), Math.cos(b.way)); B.set(b.l / 2, b.w / 2, b.go, b.bend); } }
  return { tick, fleet, lights, small: n => SMALL.test(n), secs: n => SINK[n] }; }
