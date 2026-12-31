// Gunfire as you would see it: every round in the air with its streak, the shells themselves close by, the flame at the muzzle, and the spent cases falling away.
// Also the flame behind a rocket motor, which is the same tongue of fire on a larger scale. fx.js owns one of these and feeds it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './gfx.js';
import { muzzle } from './sim.js';
import { late } from './post.js';

const MAX = 3000, SHELLS = 200, CASES = 220, FLAMES = 96, G = 9.81;
const v = new THREE.Vector3(), w = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), m = new THREE.Matrix4(), NOSE = new THREE.Vector3(0, 0, -1);
const lathe = (pts, hex) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 10).rotateX(Math.PI / 2).toNonIndexed(), c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const brass = () => air(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }));

export function createGuns(scene) {
  // ---- streaks: a ribbon per round, turned to the camera and never thinner than a pixel or so
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
  const head = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), tail = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), hue = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  for (const [k, a] of [['aHead', head], ['aTail', tail], ['aHue', hue]]) quad.setAttribute(k, a.setUsage(THREE.DynamicDrawUsage));
  const uPix = { value: 0.001 }, streaks = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { uPix }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // glows, and also covers: light alone vanishes against a bright cloud
     side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec3 aHead, aTail; attribute vec4 aHue; uniform float uPix; varying vec2 vUv; varying vec4 vHue;
      void main() { vec3 p = mix(aTail, aHead, position.x), d = aHead - aTail; float r = distance(cameraPosition, p), wide = aHue.a > 0.5 ? max(clamp(r * 0.02, 0.05, 0.42), r * 0.0095) : max(0.05, r * uPix);
        vec3 side = normalize(cross(d, cameraPosition - p) + 1e-6); vUv = position.xy; vHue = aHue;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * wide + normalize(d) * (position.x * 2.0 - 1.0) * wide * 0.7, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vHue;
      void main() { float across = vUv.y * vUv.y, ends = smoothstep(0.0, 0.75, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x + across * 0.12)), core = exp(-across * 22.0), halo = exp(-across * 3.0) * (1.0 - across);   // a white-hot thread in a coloured glow, brightest at the shell
        gl_FragColor = vec4((vHue.rgb * halo + (vHue.rgb + vec3(0.5, 0.4, 0.25) * vHue.a) * 3.0 * core) * ends, vHue.a * min(1.0, core + halo * 1.2) * ends); }` }));
  streaks.frustumCulled = false; streaks.renderOrder = 4; scene.add(late(streaks));
  // ---- the shells: copper band, steel body, drawn three times life size and only near the camera
  const shellGeo = mergeGeometries([lathe([[0, -0.055], [0.0045, -0.046], [0.0085, -0.02], [0.01, 0.005], [0.01, 0.022]], 0x8f9296), lathe([[0.0106, 0.022], [0.0106, 0.032]], 0xc9743a), lathe([[0.01, 0.032], [0.009, 0.045], [0, 0.045]], 0x3a3530)]);
  const shells = new THREE.InstancedMesh(shellGeo, brass(), SHELLS);
  // ---- the cases: brass tubes, tumbling
  const caseGeo = mergeGeometries([lathe([[0, 0.05], [0.0145, 0.05], [0.0145, 0.043], [0.0125, 0.041], [0.0145, 0.038], [0.014, -0.028], [0.0105, -0.036], [0.0105, -0.052]], 0xd8a448), lathe([[0, -0.03], [0.0095, -0.052]], 0x1a140c)]);
  const cases = new THREE.InstancedMesh(caseGeo, brass(), CASES), C = { p: new Float32Array(CASES * 3), v: new Float32Array(CASES * 3), a: new Float32Array(CASES * 4), life: new Float32Array(CASES), i: 0 };
  // ---- flames: three blades crossed along the barrel and a star across it. Instance colour: seed, brightness, 0 gun or 1 rocket motor
  const blade = a => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5).rotateZ(a), star = new THREE.PlaneGeometry(1.5, 1.5).translate(0, 0, -0.12); star.attributes.uv.array.forEach((u, i, a) => a[i] = u + 2);
  const flames = new THREE.InstancedMesh(mergeGeometries([blade(0), blade(Math.PI / 3), blade(-Math.PI / 3), star]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vK; void main() { vUv = uv; vK = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vK; float h(float n) { return fract(sin(n * 91.7 + vK.x * 311.3) * 4371.5); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() { vec3 c;
        if (vUv.x > 1.5) { if (vK.z > 0.5) discard; vec2 p = (vUv - 2.5) * 2.0 + 1e-4; float r = length(p), a = atan(p.y, p.x) / 6.2832 + 0.5, ray = mix(n1(a * 7.0), n1(0.0), smoothstep(0.93, 1.0, a)); c = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.92, 0.75), exp(-r * 6.0)) * (exp(-r * r * 26.0) * 1.6 + max(0.0, 1.0 - r / (0.25 + 0.75 * ray * ray)) * 0.55); }
        else { float z = clamp(vUv.y, 0.0, 1.0), x = abs(vUv.x * 2.0 - 1.0);   // z runs from the muzzle to the tip of the flame
          float body = vK.z > 0.5 ? (0.5 - 0.34 * z) * smoothstep(-0.12, 0.1, z) : (0.16 + 0.62 * sqrt(z) * (1.0 - z)) * (0.65 + 0.7 * n1(z * 5.0 + vUv.x));
          float f = max(0.0, 1.0 - x / max(body, 0.01)), hot = f * f * (1.0 - z); c = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.9, 0.72), min(1.0, hot * 1.8)) * f * (vK.z > 0.5 ? 1.2 * (1.0 - z) * (0.8 + 0.4 * n1(z * 9.0)) : (1.0 - z) * 1.2); }
        gl_FragColor = vec4(c * vK.y, 1.0); }` }), FLAMES);
  flames.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLAMES * 3), 3); let lit = 0; flames.renderOrder = 4;
  for (const o of [shells, cases, flames]) { o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); } late(flames);
  const fired = []; for (let i = 0; i < 40; i++) fired.push({ way: new THREE.Vector3(), ac: null, x: 0, y: 0, z: 0, t: 0, k: 1 }); let fi = 0;                                  // muzzles that are still burning
  const eye = new THREE.Vector3(), eyeV = new THREE.Vector3(); let seen = false;

  return {
    /** A tongue of flame at p, pointing along dir. */
    flame(p, dir, len, wide, bright, motor) { if (lit >= FLAMES) return; q.setFromUnitVectors(NOSE, dir); flames.setMatrixAt(lit, m.compose(p, q, s.set(wide, wide, len))); const c = flames.instanceColor.array; c[lit * 3] = Math.random(); c[lit * 3 + 1] = bright; c[lit * 3 + 2] = motor ? 1 : 0; lit++; },
    /** The guns of ac fired n rounds this step. `near`: close enough to see the cases. */
    fire(ac, n, near, turret) { const S = ac.spec, sc = S.scale || 1, big = S.power ? 0.8 : 1.25;
      if (turret) { const f = fired[fi++ % fired.length]; muzzle(turret.T, turret, turret.side, v, f.way); f.ac = ac; f.x = v.x; f.y = v.y; f.z = v.z; f.t = 0.045; f.k = big; return; }
      for (const [x, y, z] of S.gun.ports) { const f = fired[fi++ % fired.length]; f.ac = ac; f.x = x * sc; f.y = y * sc; f.z = (z - 1) * sc; f.t = 0.045; f.k = big; f.way.set(0, 0, -1); }
      if (near) for (let k = 0; k < n; k++) { const i = C.i++ % CASES, o = i * 3, [x, y, z] = S.gun.ports[(ac.port + k) % S.gun.ports.length];
        v.set(S.power ? x : x * 0.45, y - (S.power ? 0.25 : 0.9), z + (S.power ? 1.2 : 2.4)).multiplyScalar(sc).applyQuaternion(ac.quat).add(ac.pos); w.set((Math.random() - 0.5) * 5, -7 - Math.random() * 4, (Math.random() - 0.5) * 6).applyQuaternion(ac.quat).add(ac.vel);
        C.p[o] = v.x; C.p[o + 1] = v.y; C.p[o + 2] = v.z; C.v[o] = w.x; C.v[o + 1] = w.y; C.v[o + 2] = w.z; C.a.set([Math.random() * 6, Math.random() * 6, 12 + Math.random() * 22, 9 + Math.random() * 20], i * 4); C.life[i] = 1.6; } },
    update(dt, battle, camera, ahead, pixel) {
      uPix.value = pixel; if (dt > 0) { if (seen) eyeV.copy(camera.position).sub(eye).divideScalar(dt); if (!seen || eyeV.lengthSq() > 1.2e6) eyeV.set(0, 0, 0); seen = true; eye.copy(camera.position); }
      // Each round is drawn as the smear it leaves on the eye: along its flight as seen from the camera, never reaching back behind the muzzle.
      const B = battle.b, n = Math.min(battle.nb, MAX), H = head.array, T = tail.array, U = hue.array; let ns = 0;
      for (let i = 0; i < n; i++) { const o = i * 3, u = i * 4, age = battle.time - B.born[i], t = Math.min(0.026, Math.max(0.001, age)), x = B.p[o] + B.v[o] * ahead, y = B.p[o + 1] + B.v[o + 1] * ahead, z = B.p[o + 2] + B.v[o + 2] * ahead;
        H[o] = x; H[o + 1] = y; H[o + 2] = z; T[o] = x - (B.v[o] - eyeV.x) * t; T[o + 1] = y - (B.v[o + 1] - eyeV.y) * t; T[o + 2] = z - (B.v[o + 2] - eyeV.z) * t;
        if (B.glow[i]) { const k = Math.min(1, Math.max(0.12, (2.1 - age) / 0.8), 0.1 + age * 55); U[u] = (B.team[i] ? 0.35 : 3.2) * k; U[u + 1] = (B.team[i] ? 2.6 : 0.75) * k; U[u + 2] = (B.team[i] ? 0.5 : 0.06) * k; U[u + 3] = 1; } else { U[u] = 0.2; U[u + 1] = 0.16; U[u + 2] = 0.12; U[u + 3] = 0; }
        if (ns < SHELLS) { v.set(x, y, z); if (v.distanceToSquared(camera.position) < 90000) { w.set(B.v[o], B.v[o + 1], B.v[o + 2]).normalize(); shells.setMatrixAt(ns++, m.compose(v, q.setFromUnitVectors(NOSE, w), s.setScalar(3.2))); } } }
      quad.instanceCount = n; streaks.visible = n > 0; if (n) head.needsUpdate = tail.needsUpdate = hue.needsUpdate = true;
      shells.count = ns; shells.visible = ns > 0; shells.instanceMatrix.needsUpdate = true;
      // Cases: thrown clear, then the air takes hold of them and they fall back past the tail.
      let nc = 0; for (let i = 0; i < CASES; i++) { if (C.life[i] <= 0) continue; C.life[i] -= dt; const o = i * 3, V = C.v, sp = Math.hypot(V[o], V[o + 1], V[o + 2]), k = Math.max(0, 1 - 0.0035 * sp * dt); V[o] *= k; V[o + 1] = V[o + 1] * k - G * dt; V[o + 2] *= k; for (let c = 0; c < 3; c++) C.p[o + c] += V[o + c] * dt;
        const a = C.a, j = i * 4; a[j] += a[j + 2] * dt; a[j + 1] += a[j + 3] * dt; cases.setMatrixAt(nc++, m.compose(v.set(C.p[o], C.p[o + 1], C.p[o + 2]), q.setFromAxisAngle(s.set(1, 0, 0), a[j]).multiply(dq.setFromAxisAngle(s.set(0, 1, 0), a[j + 1])), s.setScalar(2.2))); }
      cases.count = nc; cases.visible = nc > 0; cases.instanceMatrix.needsUpdate = true;
      let gun = null; for (const f of fired) { if (f.t <= 0) continue; f.t -= dt; const ac = f.ac; v.set(f.x, f.y, f.z).applyQuaternion(ac.quat).add(ac.pos); if (ac.player && ac.alive) gun = v.clone(); this.flame(v, w.copy(f.way).applyQuaternion(ac.quat), f.k * (1.5 + Math.random() * 1.1), f.k * (0.6 + Math.random() * 0.35), 7 + Math.random() * 6); }
      flames.count = lit; flames.visible = lit > 0; if (lit) flames.instanceMatrix.needsUpdate = flames.instanceColor.needsUpdate = true; lit = 0;
      return gun;                                                                                       // where the player's own guns are flashing, for the light they throw
    },
    clear() { C.life.fill(0); for (const f of fired) f.t = 0; seen = false; lit = 0; } };
}
