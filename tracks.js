// What an aircraft does to the ground: the tracks behind its wheels, and the snow, sand, dust and water it throws up when it rolls, runs up its engine or flies low.
import * as THREE from 'three';
import { AIR } from './gfx.js';
import { surface, HOME, ENEMY_BASE } from './terrain.js';
import { ground } from './field.js';

const MAX = 3200, R = s => (Math.random() * 2 - 1) * s, many = n => Math.floor(n + Math.random());
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), BARE = [1, 1, 1];
const at = { water: false, built: false, h: 0, k: 0, c: BARE, mark: null };   // the ground at one place: how much lies loose on it, its colour in the air, and what a tyre leaves (a colour the ground is multiplied by)
const SNOW = [-0.86, 0.9, 0.96], SAND = [-0.5, 0.4, 0.27], SOIL = [-0.3, 0.26, 0.19], FOAM = [-0.8, 0.86, 0.9], RUBBER = [0.42, 0.41, 0.4],
  MARKS = { snow: [0.68, 0.73, 0.82], swept: [0.36, 0.39, 0.44], sand: [0.7, 0.66, 0.6], dusty: [0.78, 0.75, 0.71], grass: [0.6, 0.54, 0.4] };
/** What lies loose at a place. */
export function loose(x, z, y) {
  const s = surface(x, z, y), cap = AIR.uCap.value, B = Math.abs(z - HOME.z) < 900 ? HOME : ENEMY_BASE, w = cap.w; at.h = s.h; at.water = s.kind === 'water';
  at.built = s.kind === 'deck' || (s.kind === 'runway' && (Math.abs(x - B.x) < 30 || ground(x - B.x, z - B.z) > 0));
  if (at.water) { at.k = 1; at.c = FOAM; at.mark = null; }
  else if (w > 0 && cap.z > 0.5) { at.k = w * (at.built ? 0.55 : 1); at.c = SNOW; at.mark = at.built ? MARKS.swept : MARKS.snow; }
  else if (w > 0) { at.k = w * (at.built ? 0.5 : 1.8); at.c = SAND; at.mark = at.built ? MARKS.dusty : MARKS.sand; }
  else { at.k = at.built ? 0 : AIR.uWet.value ? 0.1 : 0.4; at.c = SOIL; at.mark = at.built ? null : MARKS.grass; }
  return at;
}

export function createTracks(scene, smoke, camera) {
  const P = new Float32Array(MAX * 12), C = new Float32Array(MAX * 16), U = new Float32Array(MAX * 8), idx = new Uint16Array(MAX * 6);   // each step of a wheel is one flat quad; the oldest is written over
  for (let i = 0; i < MAX; i++) idx.set([0, 1, 2, 1, 3, 2].map(k => i * 4 + k), i * 6);
  const g = new THREE.BufferGeometry(), a = (n, arr, k) => { const b = new THREE.BufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }, pa = a('position', P, 3), ca = a('aC', C, 4), ua = a('aU', U, 2); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uNoise: AIR.uNoise }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,   // a track multiplies what lies under it, so it takes the ground's own light and shade
    vertexShader: 'attribute vec4 aC; attribute vec2 aU; varying vec4 vC; varying vec2 vU, vW; void main() { vC = aC; vU = aU; vW = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uNoise; varying vec4 vC; varying vec2 vU, vW;
      void main() { float d = 1.0 / gl_FragCoord.w, near = smoothstep(60.0, 15.0, d), n = texture2D(uNoise, vW * 0.021).r, s = abs(vU.y + (texture2D(uNoise, vW * 0.05 + 0.3).r - 0.5) * 0.3);
        float deep = smoothstep(0.86, 0.6, s), rib = 1.0 - 0.3 * near * step(0.55, fract(vU.x * 7.0 + s * 1.6)) * step(vC.a, 0.95), rim = smoothstep(0.7, 0.85, s) * smoothstep(1.0, 0.88, s) * near;   // the tread's print close by, and the ridge pushed up on each side
        gl_FragColor = vec4(mix(vec3(1.0 + 0.12 * rim), mix(vec3(1.0), vC.rgb, rib), deep * min(vC.a, 1.0) * (0.55 + 0.75 * n) * smoothstep(900.0, 300.0, d)), 1.0); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.name = 'tracks'; scene.add(mesh);
  let n = 0, full = false; const last = new WeakMap();
  function mark(o, x, z, h, w, c, k) {   // from where this wheel left off to where it is
    const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz), i = n, p = i * 12, sx = -dz / l * w, sz = dx / l * w, y = h + 0.035;
    if (!o.on) { o.sx = sx; o.sz = sz; o.y = y; }
    P.set([o.x - o.sx, o.y, o.z - o.sz, o.x + o.sx, o.y, o.z + o.sz, x - sx, y, z - sz, x + sx, y, z + sz], p); for (let j = 0; j < 4; j++) { C.set(c, i * 16 + j * 4); C[i * 16 + j * 4 + 3] = k; U[i * 8 + j * 2] = o.u + (j > 1 ? l : 0); U[i * 8 + j * 2 + 1] = j & 1 ? 1 : -1; }
    for (const [b, m] of [[pa, 12], [ca, 16], [ua, 8]]) { b.addUpdateRange(i * m, m); b.needsUpdate = true; }
    o.sx = sx; o.sz = sz; o.y = y; o.u = (o.u + l) % 1000; o.on = true; n = (n + 1) % MAX; full ||= n === 0; g.setDrawRange(0, (full ? MAX : n) * 6);
  }
  function wheels(ac, speed, dt) {
    const s = ac.spec; let L = last.get(ac); if (!L) last.set(ac, L = { w: s.wheels.map(() => ({ x: 0, z: 0, y: 0, sx: 0, sz: 0, u: 0, on: false })), up: false, rub: 0, bare: 0 });
    if (L.up && ac.onGround && speed > 30) L.rub = 0.6; else L.rub = Math.max(0, L.rub - dt); L.up = !ac.onGround;
    s.wheels.forEach((w, i) => { const o = L.w[i]; v1.set(w.x, w.y, w.z).applyQuaternion(ac.quat).add(ac.pos); if (!ac.onGround || ac.gear < 0.9) { o.on = false; o.x = v1.x; o.z = v1.z; return; }
      const f = loose(v1.x, v1.z, v1.y + 1); if (v1.y > f.h + 0.12) { o.on = false; o.x = v1.x; o.z = v1.z; return; }                                            // this leg is off the ground
      const rub = f.built && !AIR.uWet.value && i > 0 ? Math.max(L.rub * 1.6, ac.input.brake > 0.5 && speed > 25 ? 0.22 : 0) : 0, l = Math.hypot(v1.x - o.x, v1.z - o.z);
      if (l > 30) { o.on = false; o.x = v1.x; o.z = v1.z; } else if (l > Math.max(0.5, speed * 0.05)) { if (rub > 0.05 && !(AIR.uCap.value.z > 0.5)) mark(o, v1.x, v1.z, f.h, s.power ? 0.15 : 0.2, RUBBER, Math.min(0.9, rub)); else if (f.mark) mark(o, v1.x, v1.z, f.h, s.power ? 0.17 : 0.23, f.mark, f.built ? 0.6 : 0.9); else o.on = false; o.x = v1.x; o.z = v1.z; }
      if (L.rub > 0.3 && f.built && i > 0) for (let j = many(110 * dt); j > 0; j--) smoke.emit(v1.x + R(0.3), f.h + 0.3, v1.z + R(0.3), ac.vel.x * 0.3 + R(2), 0.8 + Math.random(), ac.vel.z * 0.3 + R(2), 1, 0.8 + Math.random() * 0.9, -0.55, 0.55, 0.57, 4.5, 1.6, -0.2, 0.5);   // rubber smoke as they spin up
      const wet = f.built && AIR.uWet.value > 0, k = (wet ? 0.8 : f.k) * Math.min(1, speed / 45), c = wet ? FOAM : f.c; if (k < 0.04 || speed < 5) return;
      for (let j = many(120 * k * dt); j > 0; j--) { const u = Math.random(); smoke.emit(v1.x + R(0.2), f.h + 0.15, v1.z + R(0.2), ac.vel.x * (0.25 + 0.25 * u) + R(1 + 2 * k), 0.6 + (1 + 4.5 * k) * u, ac.vel.z * (0.25 + 0.25 * u) + R(1 + 2 * k), 0.7 + 1.3 * k, 0.6 + 1.1 * u, c[0], c[1], c[2], 3.6, 1.5, 2.6, wet ? 0.34 : 0.5); }   // a rooster tail
      if (!wet && k > 0.1) for (let j = many(50 * k * dt); j > 0; j--) smoke.emit(v1.x, f.h + 0.1, v1.z, ac.vel.x * 0.4 + R(2.5), 1.5 + 4 * Math.random(), ac.vel.z * 0.4 + R(2.5), 0.1 + 0.12 * Math.random(), 0.7, Math.abs(c[0]) * 0.95, c[1] * 0.95, c[2] * 0.95, 0.2, 0.7, 9.8, 0.9); }); }   // clods in it
  function blast(ac, P, dt) {   // the engine's breath along the ground: a jet's strikes it some way behind, a propeller's lifts it from under the wing; held at full power it sweeps its place bare in a few seconds (L.bare)
    const s = ac.spec, sc = s.scale || 1, jet = P.nozzles.length, t = ac.thr + 0.5 * (ac.ab || 0), power = jet ? 0.03 + 0.97 * t * t : 0.05 + 0.7 * t * t, L = last.get(ac); L.bare = Math.max(0, L.bare + (power * 0.8 - ac.vel.length() * 0.08) * dt); const left = Math.exp(-L.bare); v2.set(0, 0, 1).applyQuaternion(ac.quat); v2.y = 0; v2.normalize();
    for (let j = many((40 + 300 * power) * dt); j > 0; j--) { const e = jet ? P.nozzles[j % jet] : null, u = Math.random(), back = jet ? 5 + (8 + 34 * power) * u * u : 0.5 + 9 * u; if (e) v1.copy(e).multiplyScalar(sc); else v1.set(R(1.6), 0, -1); v1.applyQuaternion(ac.quat).add(ac.pos).addScaledVector(v2, back);
      const wide = (jet ? 0.12 : 0.3) * back, x = v1.x - v2.z * R(wide), z = v1.z + v2.x * R(wide), f = loose(x, z, ac.pos.y), wet = f.built && AIR.uWet.value > 0, k = wet ? 0.6 : f.k, c = wet ? FOAM : f.c; if (f.water || Math.random() > k * 1.4 * (wet ? 1 : left)) continue;
      const v = (jet ? 10 + 42 * power : 5 + 14 * power) * (0.6 + 0.6 * Math.random()), out = R(0.22) * v; smoke.emit(x, f.h + 0.25, z, v2.x * v - v2.z * out, 0.4 + v * 0.09 * Math.random(), v2.z * v + v2.x * out, 1.5 + 2.4 * power * Math.random(), 0.9 + 1.5 * Math.random(), c[0], c[1], c[2], 3.4, 0.9, -0.1, (0.04 + 0.36 * power) * Math.min(1, 0.4 + k)); } }
  function low(ac, speed, dt) {   // flying a few metres up: what the wings' wash and the jet tear off the surface, in two rolls that spread behind
    const f = loose(ac.pos.x - ac.vel.x * 0.06, ac.pos.z - ac.vel.z * 0.06, ac.pos.y), up = ac.pos.y - f.h; if (up > 32 || f.k < 0.05) return; const near = 1 - up / 32, k = near * near * f.k * Math.min(1, speed / 110), c = f.c, sx = -ac.vel.z / speed, sz = ac.vel.x / speed, half = ac.spec.b * 0.42;
    for (let j = many(900 * k * dt); j > 0; j--) { const side = j & 1 ? 1 : -1, u = Math.random(), b = 0.02 + 0.1 * Math.random() + up * 0.003, w = half * (0.35 + 0.9 * u), o = 5 + 9 * Math.random();
      smoke.emit(ac.pos.x - ac.vel.x * b + sx * side * w + R(2), f.h + 0.5, ac.pos.z - ac.vel.z * b + sz * side * w + R(2), ac.vel.x * 0.14 + sx * side * o, (f.water ? 5 : 3) + 8 * near * Math.random(), ac.vel.z * 0.14 + sz * side * o, 2 + 3 * u, 1.2 + 2 * Math.random(), c[0], c[1], c[2], 4, 1.1, f.water ? 4 : 1.2, 0.2 + 0.35 * near); } }
  return {
    update(dt, crafts) { if (dt <= 0) return; for (const { ac, group } of crafts) { if (!ac.alive) continue; const d = ac.pos.distanceToSquared(camera.position); if (d > 2.2e6) continue; const speed = ac.vel.length(); wheels(ac, speed, dt); if (ac.onGround) { if (d < 6e5) blast(ac, group.userData, dt); } else if (speed > 60 && ac.agl < 34) low(ac, speed, dt); } },
    clear() { n = 0; full = false; g.setDrawRange(0, 0); },
  };
}
