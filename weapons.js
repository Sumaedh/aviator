// What hangs under the wings and what flies off them: models from assets/weapons.glb (tools/weapons.py), used for the stores on an aircraft (models.js) and for the rounds in flight (fx.js).
// Where each hangs is written in sim.js (`hang`). Nose toward -z, metres; a weapon's origin is its axis, a rack's the wing's underside.
import * as THREE from 'three';
import { air, gleam } from './gfx.js';
import { late } from './post.js';

const shapes = {}, none = new THREE.BufferGeometry(), mat = gleam(air(new THREE.MeshStandardMaterial({ vertexColors: true }), null, 'weapon'));
/** A weapon or rack by name and weight: `hi` for your own aircraft and rounds in flight, `lo` for everyone else's, `far` beyond 300 m. An empty shape until the file has come. */
export const weaponGeo = (name, weight = 'hi') => shapes[`${name}_${weight}`] || none;
export const weaponMat = () => mat;
/** Takes the weapons out of the loaded file: plain metres, and white in every corner, for a rack to be tinted. */
export function armed(scene) { scene.updateMatrixWorld(true); scene.traverse(o => { if (!o.isMesh) return; const A = o.geometry.attributes, n = A.position.count, g = new THREE.BufferGeometry(), v = new THREE.Vector3();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) { const f = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) f[i * size + c] = A[name].getComponent(i, c); if (name === 'position') for (let i = 0; i < n; i++) v.fromArray(f, i * 3).applyMatrix4(o.matrixWorld).toArray(f, i * 3); g.setAttribute(name, new THREE.BufferAttribute(f, size)); }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(o.geometry.index.array), 1)); shapes[o.userData.name || o.name] = g;
  if (!mat.map) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) mat[k] = o.material[k]; mat.metalness = mat.roughness = 1; mat.map.anisotropy = 8; mat.needsUpdate = true; } }); }
// which shape a kind of store takes on a jet or a propeller aircraft, what it hangs from, and how far below the wing its axis then is
export const STORE_SHAPE = (kind, jet) => kind === 'aam' ? 'aam' : kind === 'bomb' ? (jet ? 'bomb' : 'bomb0') : jet ? 'pod' : 'rocket0';
export const RACK = { aam: 'rail', bomb: 'rack', pod: 'rack', bomb0: 'rack0', rocket0: 'stub0' }, HANG = { aam: 0.334, bomb: 0.4115, pod: 0.404, bomb0: 0.265, rocket0: 0.158 };
/** A rack's shape at its place on the aircraft. */
export const rack = (name, weight, turn, x, y, z) => weaponGeo(name, weight).clone().rotateZ(turn).translate(x, y, z);
export const PER_TUBE = 372 * 3;   // corners of one rocket in `tips`: a pod shows seven, and those that have gone are left out (tools/weapons.py keeps them equal)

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
        void main() { float edge = clamp(1.0 - vSide * vSide, 0.0, 1.0), rough = vK > 1.0 ? 0.07 : 0.25, lump = 1.0 - rough + rough * sin(vSeed * 37.0 + vSide * 2.0) * sin(vSeed * 11.0);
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
