// What hangs under the wings and what flies off them: one merged, vertex-coloured shape per weapon, used for the stores on an aircraft (models.js)
// and for the rounds in flight (fx.js). Sizes follow real classes of weapon (docs/RESEARCH.md); the designs are our own. Nose toward -z, metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air, gleam } from './gfx.js';
import { late } from './post.js';

// k: which finish a part has. 0 paint, 1 bare metal, 2 glass. It travels in the texture coordinate, which nothing else here uses, so a whole weapon is one draw.
const tint = (g, hex, k = 0) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(k), 2)); const o = g.index ? g.toNonIndexed() : g; o.userData.k = k; return o; };
// a body of revolution from [radius, station] pairs along the weapon's axis
const turn = (pts, hex, seg = 14, k = 0) => tint(new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), seg).rotateX(Math.PI / 2), hex, k);
// n fins from [station, radius] corners, set evenly round the body, with chamfered edges; `at` turns the set (45 degrees = an X when seen from behind)
const fins = (pts, n, hex, at = 0, t = 0.012, k = 0) => Array.from({ length: n }, (_, i) => tint(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, r]) => new THREE.Vector2(a, r))), { depth: t * 0.3, bevelEnabled: true, bevelThickness: t * 0.35, bevelSize: 0.008, bevelSegments: 1 }).translate(0, 0, -t * 0.15).rotateY(-Math.PI / 2).rotateZ(at + i * 2 * Math.PI / n), hex, k));
const box = (w, h, d, x, y, z, hex, k = 0) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, k);
const nose = (R, z0, z1, n = 8, p = 0.6) => Array.from({ length: n + 1 }, (_, i) => [R * (i / n) ** p, z0 + (z1 - z0) * i / n]);   // an ogive: blunt at the tip, running out tangent to the body
const band = (r, z, w, hex, k = 0) => turn([[r, z], [r, z + w]], hex, 24, k), lug = (R, z) => box(0.022, 0.034, 0.06, 0, R + 0.012, z, STEEL, 1);
const around = (g, n, at = 0) => Array.from({ length: n }, (_, i) => { const c = g.clone().rotateZ(at + i * 2 * Math.PI / n); c.userData.k = g.userData.k; return c; });
const GREY = 0xc9cdd0, WHITE = 0xd9dcdc, STEEL = 0x8d9399, OLIVE = 0x4b5036, GLASS = 0x0c1016, YELLOW = 0xc7a12a, BROWN = 0x6a4a2c, POD = 0xaeb3b1, DARK = 0x1e2022, Q = Math.PI / 4;

const SHAPES = {
  // short-range heat-seeker: 2.9 m long, 127 mm body. Dark seeker dome, bare-metal guidance section with double-delta canards, painted warhead and motor with their colour bands,
  // tail fins with a rolleron at each tip, three hangers on top, a cable cover underneath, a nozzle you can see into
  aam: () => [turn(nose(0.0635, -1.45, -1.33, 8, 0.5), GLASS, 20, 2), turn([[0.0635, -1.33], [0.0635, -0.86]], 0x9aa0a5, 20, 1), band(0.0646, -1.33, 0.012, DARK), band(0.0646, -0.868, 0.008, DARK),
    turn([[0.0635, -0.86], [0.0635, 1.4]], WHITE, 20), band(0.0648, -0.8, 0.05, YELLOW), band(0.0648, -0.6, 0.035, 0x7d8388, 1), band(0.0648, -0.2, 0.05, BROWN), band(0.0646, -0.52, 0.006, DARK), band(0.0646, 0.9, 0.006, DARK),
    turn([[0.0635, 1.4], [0.058, 1.45]], STEEL, 20, 1), turn([[0.058, 1.45], [0.046, 1.37], [0, 1.37]], DARK, 20),
    ...fins([[-1.16, 0.06], [-1.06, 0.15], [-0.99, 0.2], [-0.93, 0.2], [-0.9, 0.06]], 4, STEEL, Q, 0.01, 1), ...fins([[0.9, 0.06], [1.18, 0.3], [1.4, 0.3], [1.4, 0.06]], 4, WHITE, Q),
    ...around(box(0.016, 0.05, 0.075, 0, 0.3, 1.355, STEEL, 1), 4, Q), box(0.03, 0.03, 0.06, 0, 0.075, -0.55, STEEL, 1), box(0.03, 0.03, 0.06, 0, 0.075, 0.2, STEEL, 1), box(0.03, 0.03, 0.06, 0, 0.075, 0.95, STEEL, 1), box(0.022, 0.012, 1.1, 0, -0.067, 0.3, GREY)],
  // 70 mm folding-fin rocket, 1.4 m: olive warhead with its yellow band, pale motor tube, nozzle
  rocket: () => [turn([...nose(0.035, -0.7, -0.52, 6), [0.035, -0.3]], OLIVE, 12), band(0.0358, -0.46, 0.03, YELLOW), turn([[0.035, -0.3], [0.035, 0.66]], WHITE, 12), turn([[0.035, 0.66], [0.028, 0.7], [0.018, 0.65], [0, 0.65]], DARK, 12), ...fins([[0.52, 0.03], [0.6, 0.11], [0.7, 0.11], [0.7, 0.03]], 4, STEEL, 0, 0.006, 1)],
  // 19-tube launcher, 1.4 m by 0.4 m, flown without its nose fairing: you see the tubes and the tips of the rockets in them
  pod: () => { const at = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [0.076 * Math.cos(i * Math.PI / 3), 0.076 * Math.sin(i * Math.PI / 3)]), ...Array.from({ length: 12 }, (_, i) => [0.15 * Math.cos(i * Math.PI / 6), 0.15 * Math.sin(i * Math.PI / 6)])];
    return [turn([[0.203, -0.7], [0.203, 0.5], [0.185, 0.6], [0.17, 0.66]], POD, 24), turn([[0, -0.699], [0.203, -0.699]], 0x6f7473, 24), turn([[0.17, 0.66], [0, 0.66]], DARK, 24), band(0.2046, -0.7, 0.03, STEEL, 1), band(0.2042, -0.25, 0.01, DARK), band(0.2042, 0.3, 0.01, DARK), lug(0.203, -0.18), lug(0.203, 0.18),
      ...at.flatMap(([x, y]) => [tint(new THREE.CircleGeometry(0.031, 10).rotateY(Math.PI).translate(x, y, -0.7005), DARK), tint(new THREE.ConeGeometry(0.024, 0.07, 8).rotateX(-Math.PI / 2).translate(x, y, -0.69), OLIVE)])]; },
  // 500 lb low-drag bomb: 2.2 m, 273 mm. Ogive body and boat tail, nose fuze with its arming vane, yellow nose band, four fins on a tail cone, two suspension lugs
  bomb: () => [turn([...nose(0.1365, -1.03, -0.38, 10, 0.55), [0.1365, 0.25], [0.118, 0.6], [0.085, 0.82], [0.06, 1.08], [0, 1.08]], OLIVE, 24), turn([[0, -1.11], [0.024, -1.1], [0.03, -1.06], [0.03, -0.99]], STEEL, 12, 1), turn([[0.0795, -0.8], [0.09, -0.74]], YELLOW, 24),
    box(0.075, 0.008, 0.012, 0, 0, -1.116, STEEL, 1), box(0.008, 0.075, 0.012, 0, 0, -1.116, STEEL, 1), ...fins([[0.6, 0.1], [0.86, 0.19], [1.08, 0.19], [1.08, 0.055]], 4, OLIVE, Q, 0.012), lug(0.1365, -0.18), lug(0.1365, 0.18), band(0.1372, 0.24, 0.008, DARK)],
  // propeller era: a 5 inch rocket, 1.7 m, bare steel motor with two lug bands; a fat 500 lb bomb with a box tail
  rocket0: () => [turn([...nose(0.0635, -0.86, -0.62, 7), [0.0635, -0.3]], OLIVE, 14), band(0.0645, -0.5, 0.03, YELLOW), turn([[0.0635, -0.3], [0.045, -0.27], [0.045, 0.84], [0.03, 0.86], [0, 0.84]], 0x9a9fa3, 14, 1), band(0.047, -0.2, 0.03, STEEL, 1), band(0.047, 0.45, 0.03, STEEL, 1),
    ...fins([[0.56, 0.045], [0.66, 0.2], [0.86, 0.2], [0.86, 0.045]], 4, STEEL, Q, 0.008, 1)],
  bomb0: () => [turn([...nose(0.18, -0.69, -0.2, 9, 0.5), [0.18, 0.05], [0.15, 0.3], [0.09, 0.56], [0.06, 0.6]], OLIVE, 22), turn([[0, -0.76], [0.03, -0.75], [0.035, -0.69], [0.035, -0.65]], STEEL, 10, 1), turn([[0.128, -0.45], [0.143, -0.39]], YELLOW, 22),
    ...fins([[0.3, 0.1], [0.45, 0.2], [0.75, 0.2], [0.75, 0.05]], 4, OLIVE, 0, 0.01), turn([[0.2, 0.55], [0.2, 0.75]], OLIVE, 4).rotateZ(Q), lug(0.18, -0.12), lug(0.18, 0.12)],
};
const made = {};
export const weaponGeo = name => made[name] ??= mergeGeometries(SHAPES[name]());
let mat;
export const weaponMat = () => mat ??= gleam(air(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), sh => { const put = (s, a, b) => s.replace(a, a + b);   // paint, bare metal, glass
  sh.vertexShader = put(put(sh.vertexShader, '#include <common>', '\nvarying float vFin;'), '#include <begin_vertex>', '\nvFin = uv.x;');
  sh.fragmentShader = put(sh.fragmentShader, '#include <common>', '\nvarying float vFin;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vFin < 0.5 ? 0.58 : vFin < 1.5 ? 0.34 : 0.06;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin > 0.5 && vFin < 1.5 ? 0.85 : 0.0;'); }, 'weapon'));
// which shape a kind of store takes on a jet or a propeller aircraft, how far under the wing its axis hangs, and its radius
export const STORE_SHAPE = (kind, jet) => kind === 'aam' ? 'aam' : kind === 'bomb' ? (jet ? 'bomb' : 'bomb0') : jet ? 'pod' : 'rocket0';
export const HANG = { aam: 0.2, bomb: 0.26, bomb0: 0.25, pod: 0.3, rocket0: 0.13 };
// the fixed hardware a store hangs from, as a shape: pylon and launch rail, ejector rack, or two stubs. Top face at y = 0 (the wing's underside).
export function hardware(shape, tip) {
  const parts = shape === 'aam' ? [box(0.085, 0.07, 2.15, 0, -0.1, 0.05, STEEL), ...(tip ? [] : [tint(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.8, 0.02], [0.55, 0.02], [0.45, -0.07], [-0.55, -0.07]].map(p => new THREE.Vector2(...p))), { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03).rotateY(-Math.PI / 2), GREY)])]
    : shape === 'rocket0' ? [box(0.03, 0.08, 0.05, 0, -0.03, -0.3, STEEL), box(0.03, 0.08, 0.05, 0, -0.03, 0.4, STEEL)]
    : [tint(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.85, 0.02], [0.6, 0.02], [0.5, -0.1], [-0.6, -0.1]].map(p => new THREE.Vector2(...p))), { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035).rotateY(-Math.PI / 2), GREY)];
  return mergeGeometries(parts);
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
      vertexShader: `attribute vec3 aTan; attribute vec4 aInfo; uniform float uTime; uniform vec3 uWind; varying float vSide, vAge, vK, vSeed, vNear;
        void main() { float age = uTime - aInfo.x, life = aInfo.w; vAge = age / life; vSide = aInfo.y; vK = aInfo.z; vSeed = aInfo.x;
          vec3 p = position + uWind * age + vec3(sin(aInfo.x * 3.1), cos(aInfo.x * 2.3), sin(aInfo.x * 1.7 + 1.0)) * min(age, 8.0) * 0.35;   // drifts with the wind and wanders a little
          vec3 side = normalize(cross(normalize(cameraPosition - p), aTan) + 1e-5); float w = aInfo.z < 0.0 ? 0.07 + age * 0.5 : (0.45 + age * 1.1) * (0.6 + 0.4 * (aInfo.z > 1.0 ? aInfo.z - 1.0 : aInfo.z));   // below 0: a thread of vapour, not smoke
          vNear = smoothstep(5.0, aInfo.z < 0.0 ? 9.0 : 45.0, distance(cameraPosition, p));   // smoke that passes right by the lens thins out instead of filling the frame with a flat white band
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aInfo.y * w, 1.0); if (age < 0.0 || age > life) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec3 uSun; varying float vSide, vAge, vK, vSeed, vNear;
        void main() { float edge = clamp(1.0 - vSide * vSide, 0.0, 1.0), lump = 0.75 + 0.25 * sin(vSeed * 37.0 + vSide * 2.0) * sin(vSeed * 11.0);
          float a = edge * sqrt(edge) * lump * (vK > 1.0 ? vK - 1.0 : abs(vK)) * smoothstep(0.0, 0.015, vAge) * pow(clamp(1.0 - vAge, 0.0, 1.0), 1.6) * 0.6 * vNear;
          gl_FragColor = vec4(uSun * (0.62 + 0.3 * edge) * (vK > 1.0 ? 0.13 : 1.0), a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(late(this.mesh, 2));
  }
  // one point of trail for `key` (any object) at p, at most every `gap` metres; k = thickness 0..1 (1..2: the same in soot), life in seconds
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
