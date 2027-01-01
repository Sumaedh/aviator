// Lightning. A stroke runs down a branched channel from the cloud to the highest ground near by; or, as often, it stays inside the cloud, which only glows. Two or three strokes follow one another down the same way,
// which is why it flickers. Its light is one number and one place (uStrike in AIR): the clouds, the land, the haze and the rain all read it there. Thunder comes when sound would have come.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './gfx.js';
import { terrainHeight } from './terrain.js';
import { late } from './post.js';

const MOST = 420, BASE = 2080, R = Math.random;
/** The points of a channel from a to b, each half again as crooked as the last: [[x, y, z], ...], 2 to the power of `deep` pieces. */
function crooked(a, b, deep, bend) {
  let P = [a, b], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * bend;
  for (let i = 0; i < deep; i++, len *= 0.52) P = P.flatMap((p, j) => j ? [[(p[0] + P[j - 1][0]) / 2 + (R() - 0.5) * len, (p[1] + P[j - 1][1]) / 2 + (R() - 0.5) * len * 0.5, (p[2] + P[j - 1][2]) / 2 + (R() - 0.5) * len], p] : [p]);
  return P;
}
/** One bolt: pieces [from, to, light]. The branches leave it on the way down, point outward and never arrive. */
export function bolt(x, y, z, top = BASE) {
  const out = [], run = (P, k) => { for (let i = 1; i < P.length; i++) out.push([P[i - 1], P[i], k]); }, h = top - y, trunk = crooked([x + (R() - 0.5) * h * 0.7, top, z + (R() - 0.5) * h * 0.7], [x, y, z], 6, 0.2); run(trunk, 1);
  for (let n = 3 + Math.floor(R() * 5); n--;) { const i = 4 + Math.floor(R() * 46), p = trunk[i], a = R() * 6.283, l = (p[1] - y) * (0.25 + 0.5 * R()), P = crooked(p, [p[0] + Math.cos(a) * l * 0.8, p[1] - l * 0.7, p[2] + Math.sin(a) * l * 0.8], 5, 0.2); run(P, 0.3); if (R() < 0.6) { const q = P[12], m = l * 0.3; run(crooked(q, [q[0] + Math.cos(a + 1) * m, q[1] - m, q[2] + Math.sin(a + 1) * m], 3, 0.22), 0.13); } }
  return out.slice(0, MOST);
}

export function createStorm(scene, px) {
  const g = new THREE.BufferGeometry(), from = new Float32Array(MOST * 12), to = new Float32Array(MOST * 12), how = new Float32Array(MOST * 12), I = []; for (let i = 0; i < MOST; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  g.setAttribute('position', new THREE.BufferAttribute(from, 3)); g.setAttribute('aTo', new THREE.BufferAttribute(to, 3)); g.setAttribute('aHow', new THREE.BufferAttribute(how, 3)); g.setIndex(I); g.setDrawRange(0, 0);   // aHow: which side, which end, how bright
  const mesh = late(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...AIR, uPx: px, uOn: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec3 aTo, aHow; uniform float uPx, uHazeK; varying float vR, vK; void main() { vec3 a = (viewMatrix * vec4(position, 1.0)).xyz, b = (viewMatrix * vec4(aTo, 1.0)).xyz; float z = max(-mix(a.z, b.z, aHow.y), 1.0), w = max(9.0, z * uPx * 7.0) * (0.55 + 0.45 * aHow.z); vec2 d = a.xy / max(-a.z, 1.0) - b.xy / max(-b.z, 1.0); d = length(d) > 1e-6 ? normalize(d) : vec2(0.0, 1.0);
      vec3 c = mix(a, b, aHow.y); c.xy += vec2(-d.y, d.x) * aHow.x * w + d * (0.5 - aHow.y) * w * 0.3; vR = aHow.x; vK = aHow.z * exp(-uHazeK * z * 0.8); gl_Position = projectionMatrix * vec4(c, 1.0); }`,
    fragmentShader: `uniform float uOn; varying float vR, vK; void main() { float r = abs(vR), c = 1.0 - r; gl_FragColor = vec4((vec3(0.92, 0.95, 1.0) * 26.0 * smoothstep(0.26, 0.04, r) + vec3(0.36, 0.44, 1.0) * 1.6 * c * c * c) * vK * uOn, 0.0); }` })));
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; mesh.name = 'bolt'; scene.add(mesh);
  const ahead = new THREE.Vector3(), rolls = []; let age = 9, beats = [], near = 0, shown = false;
  /** A stroke now, or at a place: { x, z, inside }. */
  function strike(cam, at = {}) {
    cam.getWorldDirection(ahead); const way = Math.atan2(ahead.x, ahead.z) + (R() < 0.7 ? (R() - 0.5) * 1.5 : R() * 6.283), d = 1400 + 9500 * R() ** 1.4; let x = at.x ?? cam.position.x + Math.sin(way) * d, z = at.z ?? cam.position.z + Math.cos(way) * d, y = Math.max(0, terrainHeight(x, z)); shown = !(at.inside ?? R() < 0.45);
    if (shown) { for (let i = 0; i < 8; i++) { const a = x + (R() - 0.5) * 1100, b = z + (R() - 0.5) * 1100, h = terrainHeight(a, b); if (h > y) { x = a; y = h; z = b; } }   // it looks for a summit
      const S = bolt(x, y, z); S.forEach(([a, b, k], i) => { for (let j = 0; j < 4; j++) { const o = (i * 4 + j) * 3; from.set(a, o); to.set(b, o); how[o] = j === 0 || j === 3 ? -1 : 1; how[o + 1] = j < 2 ? 0 : 1; how[o + 2] = k; } }); g.setDrawRange(0, S.length * 6); for (const k of ['position', 'aTo', 'aHow']) g.attributes[k].needsUpdate = true; }
    age = 0; beats = [[0, 0.75 + 0.35 * R()]]; for (let t = 0, n = Math.floor(R() * 3); n--;) beats.push([t += 0.09 + 0.12 * R(), 0.45 + 0.5 * R()]);   // three in all at most: more than that in a second is hard on some eyes
    const far = Math.hypot(x - cam.position.x, z - cam.position.z, shown ? 0 : 1500); near = Math.max(0, 1 - far / 5000); AIR.uStrike.value.set(x, shown ? 1500 : 2500, z, 0); if (far < 9000) rolls.push([far / 340, Math.min(1, 2600 / (far + 900)) * (shown ? 1 : 0.6), far]);
  }
  /** rate: strokes in ten seconds or so, 0 for none. heard(loud, metres). Returns how much the whole picture lights up. */
  return { strike, tick(dt, cam, rate, exposure, heard) {
    if (rate && dt > 0 && R() < dt * rate / 9) strike(cam); age += dt; let k = 0; for (const [t, a] of beats) if (age >= t) k += a * Math.exp(-(age - t) * 15); if (age > 1.2) k = 0;
    for (let i = rolls.length; i--;) if ((rolls[i][0] -= dt) < 0) { const [, loud, far] = rolls.splice(i, 1)[0]; if (rate) heard?.(loud, far); }
    AIR.uStrike.value.w = k / exposure; mesh.visible = shown && k > 0.02; mesh.material.uniforms.uOn.value = Math.min(1.2, k) / exposure; return k * near * 0.16; } };
}
