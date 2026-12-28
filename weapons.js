// What hangs under the wings and what flies off them: one merged, vertex-coloured shape per weapon, used for the stores on an aircraft (models.js)
// and for the rounds in flight (fx.js). Sizes follow real classes of weapon (docs/RESEARCH.md); the designs are our own. Nose toward -z, metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './gfx.js';

const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
// a body of revolution from [radius, station] pairs along the weapon's axis
const turn = (pts, hex, seg = 14) => tint(new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), seg).rotateX(Math.PI / 2), hex);
// n flat fins from [station, radius] corners, set evenly round the body; `at` turns the set (45 degrees = an X when seen from behind)
const fins = (pts, n, hex, at = 0, t = 0.012) => Array.from({ length: n }, (_, i) => tint(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, r]) => new THREE.Vector2(a, r))), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2).rotateY(-Math.PI / 2).rotateZ(at + i * 2 * Math.PI / n), hex));
const box = (w, h, d, x, y, z, hex) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const GREY = 0xc9cdd0, STEEL = 0x8d9399, OLIVE = 0x4b5036, GLASS = 0x141a22, YELLOW = 0xc7a12a, BROWN = 0x6a4a2c, POD = 0xaeb3b1, DARK = 0x2a2c2e;

const SHAPES = {
  // short-range heat-seeker: 2.9 m long, 127 mm body, glass seeker dome, four nose fins, four tail fins
  aam: () => [turn([[0, -1.45], [0.034, -1.435], [0.054, -1.39], [0.0635, -1.31]], GLASS), turn([[0.0635, -1.31], [0.0635, 1.42], [0.05, 1.45], [0, 1.45]], GREY), turn([[0.0655, -0.78], [0.0655, -0.72]], YELLOW), turn([[0.0655, -0.2], [0.0655, -0.14]], BROWN),
    ...fins([[-1.14, 0.06], [-0.98, 0.19], [-0.9, 0.19], [-0.87, 0.06]], 4, STEEL, Math.PI / 4), ...fins([[0.94, 0.06], [1.2, 0.29], [1.41, 0.29], [1.41, 0.06]], 4, STEEL, Math.PI / 4)],
  // 70 mm folding-fin rocket, 1.4 m
  rocket: () => [turn([[0, -0.7], [0.022, -0.66], [0.035, -0.55], [0.035, -0.3]], OLIVE, 8), turn([[0.035, -0.3], [0.035, 0.68], [0.025, 0.7], [0, 0.7]], GREY, 8), ...fins([[0.5, 0.03], [0.62, 0.1], [0.7, 0.1], [0.7, 0.03]], 4, STEEL, 0, 0.008)],
  // 19-tube launcher with its nose fairing, 1.5 m by 0.4 m
  pod: () => [turn([[0, -0.86], [0.09, -0.83], [0.17, -0.7], [0.203, -0.52]], 0x8f9492), turn([[0.203, -0.52], [0.203, 0.56], [0.17, 0.66]], POD), turn([[0.17, 0.66], [0, 0.66]], DARK), turn([[0.205, -0.52], [0.205, -0.47]], DARK), box(0.05, 0.05, 0.12, 0, 0.21, -0.18, STEEL), box(0.05, 0.05, 0.12, 0, 0.21, 0.18, STEEL)],
  // 500 lb low-drag bomb: 2.2 m, 273 mm, four tail fins, yellow nose band
  bomb: () => [turn([[0, -1.1], [0.03, -1.09], [0.03, -1.03], [0.075, -0.98], [0.115, -0.8], [0.1365, -0.5], [0.1365, 0.2], [0.11, 0.62], [0.07, 1.1], [0, 1.1]], OLIVE), turn([[0.119, -0.8], [0.1285, -0.68]], YELLOW),
    ...fins([[0.66, 0.1], [0.92, 0.19], [1.1, 0.19], [1.1, 0.06]], 4, OLIVE, Math.PI / 4, 0.014), box(0.03, 0.04, 0.06, 0, 0.145, -0.18, STEEL), box(0.03, 0.04, 0.06, 0, 0.145, 0.18, STEEL)],
  // propeller era: a 5 inch rocket, 1.7 m, on its two stubs; a fat 500 lb bomb with a box tail
  rocket0: () => [turn([[0, -0.86], [0.03, -0.83], [0.0635, -0.68], [0.0635, -0.3]], OLIVE, 10), turn([[0.045, -0.3], [0.045, 0.84], [0, 0.86]], STEEL, 10), ...fins([[0.58, 0.04], [0.68, 0.19], [0.86, 0.19], [0.86, 0.04]], 4, STEEL, Math.PI / 4)],
  bomb0: () => [turn([[0, -0.75], [0.035, -0.74], [0.035, -0.69], [0.11, -0.6], [0.17, -0.38], [0.18, -0.1], [0.165, 0.2], [0.09, 0.56], [0.06, 0.6]], OLIVE), turn([[0.176, -0.36], [0.181, -0.28]], YELLOW),
    ...fins([[0.3, 0.12], [0.45, 0.2], [0.75, 0.2], [0.75, 0.05]], 4, OLIVE, 0, 0.014), turn([[0.2, 0.55], [0.2, 0.75]], OLIVE, 4).rotateZ(Math.PI / 4)],
};
const made = {};
export const weaponGeo = name => made[name] ??= mergeGeometries(SHAPES[name]().map(g => { g.deleteAttribute('uv'); return g; }));
let mat;
export const weaponMat = () => mat ??= air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.15, side: THREE.DoubleSide }));
// which shape a kind of store takes on a jet or a propeller aircraft, how far under the wing its axis hangs, and its radius
export const STORE_SHAPE = (kind, jet) => kind === 'aam' ? 'aam' : kind === 'bomb' ? (jet ? 'bomb' : 'bomb0') : jet ? 'pod' : 'rocket0';
export const HANG = { aam: 0.2, bomb: 0.26, bomb0: 0.25, pod: 0.3, rocket0: 0.13 };
// the fixed hardware a store hangs from: pylon and launch rail, ejector rack, or two stubs. Top face at y = 0 (the wing's underside).
export function hardware(shape, tip) {
  const parts = shape === 'aam' ? [box(0.085, 0.07, 2.15, 0, -0.1, 0.05, STEEL), ...(tip ? [] : [tint(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.8, 0.02], [0.55, 0.02], [0.45, -0.07], [-0.55, -0.07]].map(p => new THREE.Vector2(...p))), { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03).rotateY(-Math.PI / 2), GREY)])]
    : shape === 'rocket0' ? [box(0.03, 0.08, 0.05, 0, -0.03, -0.3, STEEL), box(0.03, 0.08, 0.05, 0, -0.03, 0.4, STEEL)]
    : [tint(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.85, 0.02], [0.6, 0.02], [0.5, -0.1], [-0.6, -0.1]].map(p => new THREE.Vector2(...p))), { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035).rotateY(-Math.PI / 2), GREY)];
  const m = new THREE.Mesh(mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; })), weaponMat()); m.castShadow = true; return m;
}

// Smoke trails as ribbons: each trail is a strip of points laid down every few metres, widened toward the camera in the vertex shader, fading with age.
export class Trails {
  constructor(scene, n = 48, len = 120) {
    this.n = n; this.len = len; this.count = new Int32Array(n); this.owner = new Array(n).fill(null); this.last = new Float32Array(n).fill(-1e9); this.map = new Map(); this.time = 0;
    const V = n * len * 2; this.pos = new Float32Array(V * 3); this.tan = new Float32Array(V * 3); this.info = new Float32Array(V * 4).fill(-1e9);
    const idx = []; for (let t = 0; t < n; t++) for (let i = 0; i < len - 1; i++) { const a = (t * len + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aTan', new THREE.BufferAttribute(this.tan, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aInfo', new THREE.BufferAttribute(this.info, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.u = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color(1, 1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `attribute vec3 aTan; attribute vec4 aInfo; uniform float uTime; uniform vec3 uWind; varying float vSide, vAge, vK, vSeed;
        void main() { float age = uTime - aInfo.x, life = aInfo.w; vAge = age / life; vSide = aInfo.y; vK = aInfo.z; vSeed = aInfo.x;
          vec3 p = position + uWind * age + vec3(sin(aInfo.x * 3.1), cos(aInfo.x * 2.3), sin(aInfo.x * 1.7 + 1.0)) * min(age, 8.0) * 0.35;   // drifts with the wind and wanders a little
          vec3 side = normalize(cross(normalize(cameraPosition - p), aTan) + 1e-5); float w = (0.45 + age * 1.1) * (0.6 + 0.4 * aInfo.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aInfo.y * w, 1.0); if (age < 0.0 || age > life) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec3 uSun; varying float vSide, vAge, vK, vSeed;
        void main() { float edge = clamp(1.0 - vSide * vSide, 0.0, 1.0), lump = 0.75 + 0.25 * sin(vSeed * 37.0 + vSide * 2.0) * sin(vSeed * 11.0);
          float a = edge * sqrt(edge) * lump * vK * smoothstep(0.0, 0.015, vAge) * pow(clamp(1.0 - vAge, 0.0, 1.0), 1.6) * 0.6;
          gl_FragColor = vec4(uSun * (0.62 + 0.3 * edge), a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }
  // one point of trail for `key` (any object) at p, at most every `gap` metres; k = thickness 0..1, life in seconds
  add(key, p, k, life, gap = 9) {
    let t = this.map.get(key);
    if (t === undefined) { t = 0; let best = Infinity; for (let i = 0; i < this.n; i++) { const s = this.owner[i] ? 1e9 + this.last[i] : this.last[i]; if (s < best) { best = s; t = i; } } if (this.owner[t]) this.map.delete(this.owner[t]); this.owner[t] = key; this.map.set(key, t); this.count[t] = 0; this.info.fill(-1e9, t * this.len * 8, (t + 1) * this.len * 8); }
    const L = this.len, c = this.count[t], b = t * L * 2, P = this.pos;
    if (c) { const o = (b + (c - 1) * 2) * 3, dx = p.x - P[o], dy = p.y - P[o + 1], dz = p.z - P[o + 2], d = Math.hypot(dx, dy, dz); if (d < gap) return; this._t = [dx / d, dy / d, dz / d]; } else this._t = [0, 0, 1];
    let i = c; if (c === L) { this.pos.copyWithin(b * 3, (b + 2) * 3, (b + L * 2) * 3); this.tan.copyWithin(b * 3, (b + 2) * 3, (b + L * 2) * 3); this.info.copyWithin(b * 4, (b + 2) * 4, (b + L * 2) * 4); i = L - 1; } else this.count[t]++;
    for (let s = 0; s < 2; s++) { const v = b + i * 2 + s; P[v * 3] = p.x; P[v * 3 + 1] = p.y; P[v * 3 + 2] = p.z; this.tan.set(this._t, v * 3); this.info[v * 4] = this.time; this.info[v * 4 + 1] = s ? 1 : -1; this.info[v * 4 + 2] = k; this.info[v * 4 + 3] = life; }
    if (i === 1) for (let s = 0; s < 2; s++) this.tan.set(this._t, (b + s) * 3);
    this.last[t] = this.time; this.dirty = true;
  }
  update(time, wind, sun) { this.time = time; this.u.uTime.value = time; this.u.uWind.value.set(wind.x, 0, wind.z); if (sun) this.u.uSun.value.copy(sun);
    for (const [key, t] of this.map) if (time - this.last[t] > 0.5) { this.map.delete(key); this.owner[t] = null; }                                     // its owner stopped smoking: the strip fades on its own and can be reused
    if (this.dirty) { const a = this.mesh.geometry.attributes; a.position.needsUpdate = a.aTan.needsUpdate = a.aInfo.needsUpdate = true; this.dirty = false; } }
  clear() { this.info.fill(-1e9); this.count.fill(0); this.owner.fill(null); this.last.fill(-1e9); this.map.clear(); this.dirty = true; }
}
