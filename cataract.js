// The water of the waterfall (falls.js says where it runs). One sheet, from the hanging valley down the steps and over the edge. Its pattern is laid out by the time the water has been on its way, not by metres:
// so each clump speeds up, is drawn out as it falls, and breaks into plumes, because the water does.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './gfx.js';
import { DOTS_GLSL, terrainHeight } from './terrain.js';
import { late } from './post.js';
import { FALL, FOOT, NIGHT, at, bend } from './falls.js';

const VT = 31, G = 9.81, COLS = 14, TOP = 1050, LIP = 388;   // m/s: what the air lets clumps of water reach
const VERT = `attribute vec4 aF; varying vec3 vWp; varying vec4 vF; void main() { vWp = position; vF = aF; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;   // aF: metres from the middle, seconds on the way, metres below the edge, half the water's width
const FRAG = `varying vec3 vWp; varying vec4 vF; uniform float uThin;\n#define NIGHT ${NIGHT.toFixed(1)}\n${AIR_GLSL}\n${DOTS_GLSL}
  void main() { float d = distance(cameraPosition, vWp), px = d * 0.0011, tau = vF.y - uTime, w = vF.w * (1.0 - 0.5 * uThin), u = vF.x / w, free = smoothstep(4.0, 70.0, vF.z), deep = smoothstep(90.0, 430.0, vF.z), x = u * 13.0;
    float v = mix(6.0, ${VT.toFixed(1)}, smoothstep(0.0, 60.0, vF.z)), a = sNoise(vec2(x * 0.19, tau * 0.5)), lead = abs(2.0 * sNoise(vec2(x * 0.3 + 5.0, tau * 0.31)) - 1.0);   // lead: the middle of a plume runs ahead of its sides
    float q = tau + lead * 0.55 * free, b = sNoise(vec2(x * 0.5 + 3.0, q * 1.35)), k3 = 1.0 - smoothstep(0.35, 1.6, px), k4 = 1.0 - smoothstep(0.08, 0.4, px); vec3 c = sNoiseD(vec2(x * 1.35 + 7.0, q * 3.6)), e = sNoiseD(vec2(x * 4.1, q * 10.0)); c.x = mix(0.5, c.x, k3); e.x = mix(0.5, e.x, k4);
    float clump = a * 0.34 + b * 0.34 + c.x * 0.2 + e.x * 0.12, side = 1.0 - smoothstep(0.5, 1.0, abs(u) + (b - 0.5) * 0.5 + (c.x - 0.5) * 0.35), thick = side * mix(1.0, smoothstep(0.3, 0.66, clump), mix(0.35, 0.9, free));
    float veil = free * exp(-u * u * 0.55) * (0.1 + 0.3 * deep) * (0.5 + sNoise(vec2(vF.x * 0.05, tau * 0.45 + 4.0))) * (1.0 - smoothstep(0.5, 0.97, abs(vF.x) / (vF.w * 1.3 + 30.0 * min(1.0, vF.z / 455.0)))), cover = clamp(thick * mix(1.0, 0.93, deep) + veil, 0.0, 1.0) * smoothstep(0.0, 7.0, vF.x + 1e3);
    vec2 P = vec2(${FALL.way[0].toFixed(4)}, ${FALL.way[1].toFixed(4)}); float across = (c.y * k3 * 0.5 + e.y * k4 * 0.35) + u * 0.45, down = (c.z * k3 + e.z * k4) * 0.3; vec3 n = normalize(vec3(-P.x, mix(1.3, 0.25, free), -P.y) + vec3(-P.y, 0.0, P.x) * across + vec3(0.0, down, 0.0));
    float sun = max(0.0, 0.3 + 0.7 * dot(n, uSunDir)), through = pow(max(dot(normalize(vWp - cameraPosition), uSunDir), 0.0), 6.0), sl = sunlit(vWp);
    vec3 light = (uSunCol * sl * (sun * 0.42 + through * 0.5) + mix(uHaze, uZenith, 0.6) * (0.42 + 0.3 * n.y)) * (1.0 + NIGHT * uNight) + flash(vWp, n) * 0.6, col = light * mix(vec3(0.94, 0.97, 1.0), vec3(0.26, 0.47, 0.47), (1.0 - free) * smoothstep(0.62, 0.4, clump) * 0.8) * mix(0.72, 1.06, clump);   // where it is thick and smooth, at the edge, it is green glass
    float bow = degrees(acos(clamp(dot(normalize(vWp - cameraPosition), -uSunDir), -1.0, 1.0))); vec3 o = (bow - vec3(42.2, 41.3, 40.4)) / 0.62; col += uSunCol * sl * exp(-o * o) * 0.07 * deep * (1.0 - thick) * (1.0 - uNight) / max(cover, 0.15);   // the rainbow stands 42 degrees round the point opposite the sun
    if (cover < 0.004) discard; gl_FragColor = vec4(min(applyAir(col, vWp), vec3(60.0)) * cover, cover); }`;

/** Once the land's relief has loaded. climate: its x is winter, which has half the water in ice. */
export function createFalls(scene, dots, climate) {
  const rows = []; let T = 0, was = null;
  const row = (s, y, w, z, v, line) => { if (was) T += Math.hypot(s - was[0], y - was[1]) / v; was = [s, y]; rows.push({ s, y, w, z, T, line }); };
  for (let s = TOP; s > LIP; s -= 8) { const y = terrainHeight(...at(s, bend(s))), slope = Math.max(0, terrainHeight(...at(s + 12, bend(s + 12))) - terrainHeight(...at(s - 12, bend(s - 12)))) / 24; row(s, y, 6 + 3 * Math.min(1.5, slope) + 6 * Math.max(0, 1 - (s - LIP) / 50), Math.min(60, 40 * Math.max(0, slope - 0.7)), 3.5 + 9 * Math.min(1.5, slope)); }
  const top = terrainHeight(...at(LIP, 0)), wall = (y, w) => { let m = LIP; for (const t of [-1, -0.5, 0, 0.5, 1]) { let s = 290; while (s < LIP && terrainHeight(...at(s, t * w)) < y) s += 2; m = Math.min(m, s); } return m; };
  let s = LIP; for (let d = 0; top - d > -2; d += 6) { const w = 12 + 22 * (d / top) ** 1.4; s = Math.min(s, LIP - 1.2 - 2.1 * Math.sqrt(d), wall(top - d, w) - 2 - 9 * d / top); row(s, top - d, w, d, Math.max(3.5, VT * Math.sqrt(1 - Math.exp(-2 * G * d / VT / VT))), true); }
  const P = [], F = [], I = []; rows.forEach((r, i) => { const far = r.w * 1.3 + 30 * Math.min(1, r.z / top) * (r.line ? 1 : 0); for (let c = 0; c <= COLS; c++) { const x = (c / COLS * 2 - 1) * far, [X, Z] = at(r.s + (r.line ? 0.006 * x * x * Math.min(1, r.z / 80) : 0), (r.line ? 0 : bend(r.s)) + x); P.push(X, r.line ? r.y : Math.max(r.y, terrainHeight(X, Z)) + 1.1, Z); F.push(x, r.T, r.z, r.w); if (i && c) { const k = i * (COLS + 1) + c; I.push(k, k - 1, k - COLS - 1, k - 1, k - COLS - 2, k - COLS - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(I); g.computeBoundingSphere();
  const thin = { value: 0 }, m = new THREE.ShaderMaterial({ uniforms: { ...AIR, uDots: dots, uThin: thin }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = late(new THREE.Mesh(g, m), 3, 40); mesh.renderOrder = 2.1; mesh.name = 'falls'; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; scene.add(mesh);   // the land's mesh is coarse from afar: water up to 40 m inside it still shows. After late() and not before: its water is not one of the things that JOIN takes from this frame alone
  let due = 0; const PALE = [0.97, 0.99, 1], R = Math.random;
  /** puff: billow.js. Returns how much of its spray hangs where the camera is, 0 to 1. */
  return { mesh, tick(dt, cam, puff, lite) { const d = Math.hypot(cam.x - FOOT[0], cam.z - FOOT[1]); thin.value = climate.value.x; mesh.visible = d < 16000;
    if (d < 4200 && dt > 0 && (due -= dt) < 0) { due = lite ? 0.5 : 0.26; const a = R() * 6.28, r = 52 * Math.sqrt(R()), out = 3 + 7 * R(); puff('billow', FOOT[0] + Math.cos(a) * r, 6 + 16 * R(), FOOT[1] + Math.sin(a) * r, -FALL.way[0] * out + Math.cos(a) * 3, 1.5 + 4 * R(), -FALL.way[1] * out + Math.sin(a) * 3, 160 + 130 * R(), { secs: 12 + 8 * R(), drag: 0.08, tint: PALE, cover: 0.07 + 0.08 * R(), fire: 0, spin: 0.05 * (R() - 0.5), ease: 2, from: 0.5, mist: true }); }   // the second half of the book and thin: many that lie in one another are mist, a few that are thick are cauliflower
    return Math.max(0, 1 - Math.hypot(d, Math.max(0, cam.y - 120)) / 130); } };
}
