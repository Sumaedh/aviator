// What falls from the sky, and what shines after dark. Rain and snow are drops in a box that travels with the camera: each is drawn as the streak it leaves
// while the shutter is open, so standing still it falls and at speed it comes at you. The lamps are points that never get smaller than a pixel or two, as far lights do.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './gfx.js';
import { late, VEIL } from './post.js';
import { HOME, ENEMY_BASE, CARRIER, edge, TOWN, LAMP, lampAt, terrainHeight } from './terrain.js';
import { LIGHTS, TOPS } from './bridge.js';
import { POSTS, ARM } from './isles.js'; import { FIRES, X as HX, Z as HZ } from './halcyon.js';

const BOX = 46, WIDE = 200, DROPS = 9000, NAV = 32, SEA = 96;
export function createWeather(scene) {
  const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(DROPS * 4).map(Math.random), off = new THREE.Vector3(), vel = new THREE.Vector3(), cam = new THREE.Vector3(), was = new THREE.Vector3(), ahead = new THREE.Vector3(), px = { value: 0.001 };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = DROPS; const U = { ...AIR, uOff: { value: off }, uRel: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uSnow: { value: 0 }, uAmt: { value: 0 }, uPx: px };
  const fall = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aSeed; uniform vec3 uOff, uRel, uMid; uniform float uSnow, uPx, uTime; varying vec2 vQ; varying float vA;
      void main() { vec3 p = mod(aSeed.xyz * ${BOX}.0 + uOff + uSnow * vec3(sin(uTime * 1.1 + aSeed.w * 40.0), sin(uTime * 0.7 + aSeed.w * 23.0) * 0.4, cos(uTime * 0.9 + aSeed.w * 31.0)) * 0.7 - uMid, ${BOX}.0) - ${BOX / 2}.0 + uMid;
        vec3 a = (viewMatrix * vec4(p, 1.0)).xyz, b = (viewMatrix * vec4(p - uRel, 1.0)).xyz; float z = max(-a.z, 0.01), w = mix(0.006, 0.011 + 0.012 * aSeed.w, uSnow), W = max(w, z * uPx * 1.1);
        vec2 along = a.xy / z - b.xy / max(-b.z, 0.01); along = length(along) > 1e-5 ? normalize(along) : vec2(0.0, 1.0); vec3 c = mix(a, b, position.y); c.xy += vec2(-along.y, along.x) * position.x * W + along * W * (0.5 - position.y) * 2.0 * uSnow;
        vQ = vec2(position.x, position.y * 2.0 - 1.0); vA = min(1.0, w / W * 1.4) / (1.0 + length(uRel) * mix(0.15, 0.55, uSnow)) * smoothstep(0.7, 2.5, min(-a.z, -b.z)) * smoothstep(${BOX / 2}.0, ${BOX * 0.36}, distance(p, uMid)); gl_Position = projectionMatrix * vec4(c, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vA; uniform float uSnow, uAmt;\n${AIR_GLSL}
      void main() { float a = max(1.0 - vQ.x * vQ.x, 0.0) * max(0.0, 1.0 - pow(abs(vQ.y), mix(6.0, 3.0, uSnow))) * vA * uAmt * mix(0.44, 0.95, uSnow); gl_FragColor = vec4((uHaze * 0.55 + uZenith * 0.6 + uSunCol * 0.2 + flash(cameraPosition, vec3(0.0)) * 0.5) * mix(1.25, 1.5, uSnow), a); }` }));
  fall.frustumCulled = false; fall.renderOrder = 5; fall.visible = false; scene.add(late(fall));
  // Inside a cloud: thicker and thinner billows of it that come at you and go by, or it would be one even grey in which nothing moves.
  const wg = new THREE.InstancedBufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); wg.setIndex([0, 1, 2, 0, 2, 3]); wg.setAttribute('aSeed', g.getAttribute('aSeed')); wg.instanceCount = 34;
  const wisps = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: { ...AIR, uOff: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uAmt: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aSeed; uniform vec3 uOff, uMid; varying vec2 vQ; varying vec4 vS; varying float vA;
      void main() { vec3 p = mod(aSeed.xyz * ${WIDE}.0 + uOff - uMid, ${WIDE}.0) - ${WIDE / 2}.0 + uMid; vec4 a = viewMatrix * vec4(p, 1.0); float t = aSeed.w * 6.283, r = 16.0 + 26.0 * aSeed.x; a.xy += mat2(cos(t), sin(t), -sin(t), cos(t)) * position.xy * r * vec2(1.5, 0.8);
        vQ = position.xy; vS = aSeed; vA = smoothstep(5.0, 45.0, -a.z) * smoothstep(${WIDE / 2}.0, ${(WIDE * 0.3).toFixed(1)}, distance(p, uMid)); gl_Position = projectionMatrix * a; }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vS; varying float vA; uniform float uAmt;\n${AIR_GLSL}
      void main() { float r = 1.0 - dot(vQ, vQ); if (r <= 0.0) discard; float n = textureLod(uVol, vec3(vQ * 0.16 + vS.xy, vS.z), 0.0).r * 0.65 + textureLod(uVol, vec3(vQ * 0.5 + vS.yz, vS.x), 0.0).r * 0.35;
        gl_FragColor = vec4((uSunCol * 0.13 + uZenith * 0.42 + uHaze * 0.34) * mix(0.4, 1.5, vS.w), r * r * smoothstep(0.36, 0.66, n) * vA * uAmt * 0.85); }` }));
  wisps.frustumCulled = false; wisps.renderOrder = 6; wisps.visible = false; scene.add(late(wisps, 4, 0, true));

  // Every lamp in the world: metres right, up and south; colour; how big its glow is; flashing (0 steady, else its beat). The last slots are the lights the aircraft carry.
  const P = [], C = [], S = [], lamp = (x, y, z, r, gr, b, size = 1, beat = 0) => { P.push(x, y, z); C.push(r, gr, b); S.push(size, beat); };
  for (const B of [HOME, ENEMY_BASE]) { const y = B.elev, L = B.halfLen;
    for (let z = -L; z <= L; z += 60) for (const x of [-29, 29]) lamp(B.x + x, y + 0.6, B.z + z, 1, Math.abs(z) > L - 600 ? 0.55 : 0.86, Math.abs(z) > L - 600 ? 0.16 : 0.62, 0.9);
    for (const s of [-1, 1]) { for (let x = -24; x <= 24; x += 6) { lamp(B.x + x, y + 0.4, B.z + s * (L + 2), 0.1, 1, 0.35, 0.8); lamp(B.x + x, y + 0.4, B.z + s * (L - 3), 1, 0.08, 0.04, 0.5); } for (let k = 1; k <= 7; k++) for (let x = -6; x <= 6; x += 4) { const z = B.z + s * (L + 45 * k); lamp(B.x + x, Math.max(0, terrainHeight(B.x + x, z)) + 1.5, z, 1, 0.92, 0.75, 1); } }
    for (let z = -690; z <= 690; z += 30) lamp(B.x + 58, y + 0.35, B.z + z, 0.08, 0.22, 1, 0.5);                                                               // taxiway: blue
    for (let z = -655; z <= 695; z += 150) lamp(B.x + 261, y + 21.5, B.z + z, 1, 0.9, 0.72, 3.4); for (let i = 0; i < 5; i++) for (const z of [-23, 0, 23]) lamp(B.x + 312, y + 10.6, B.z - 430 + i * 150 + z, 1, 0.8, 0.5, 1.4); lamp(B.x + 280, y + 50, B.z + 262, 1, 0.07, 0.03, 2, 1); lamp(B.x + 395, y + 21.2, B.z + 655, 1, 0.07, 0.03, 2, 1.3); }
  { const K = CARRIER, y = K.deck + 0.3, on = (x, z, h, ...c) => lamp(K.x + x, y + h, K.z + z, ...c), warm = [1, 0.75, 0.4, 0.55], white = [1, 1, 1, 0.45]; for (let z = -160; z <= 160; z += 14.5) { on(edge(K.star, z) - 0.4, z, 0, ...warm); on(edge(K.port, z) + 0.4, z, 0, ...warm); }
    for (let z = 158; z > -76; z -= 12) { on(K.strip(z), z, 0, ...white); if (z < 150) for (const s of [-1, 1]) on(K.strip(z) + 12.6 * s, z, 0, ...white); } on(20.5, 86, 20, 1, 0.8, 0.58, 3); on(23.2, 97, 20, 1, 0.8, 0.58, 3); on(30.5, 93, 44, 1, 0.07, 0.03, 2, 1); }
  for (const p of LIGHTS) lamp(...p, 1, 0.68, 0.32, 1.5); for (const p of TOPS) lamp(...p, 1, 0.07, 0.03, 3, 1.1);
  for (const [x, y, z, a, b] of POSTS) lamp(x + a * 0.65, y + 5.95, z + b * 0.65, 1, 0.66, 0.3, 1.1); lamp(ARM.head[0], ARM.y + 6.3, ARM.head[1], 0.1, 1, 0.35, 2.2); for (const [u, v, h] of FIRES) lamp(HX + u, h + 1.6, HZ + v, 1, 0.5, 0.16, 1.5);
  for (let c = 0; c <= TOWN.nx; c++) for (let r = 0; r <= TOWN.nz * 2; r++) { const x = TOWN.x + c * TOWN.px + LAMP - 1, z = TOWN.z + r * TOWN.pz / 2, y = terrainHeight(x, z); if (y > 2.5 && lampAt(c, r)) lamp(x, y + 5.95, z, 1, 0.66, 0.3, 1.1); }
  const fixed = S.length / 2; for (let i = 0; i < NAV; i++) { lamp(0, -900, 0, 1, 0.05, 0.03, 0.26); lamp(0, -900, 0, 0.05, 1, 0.3, 0.26); lamp(0, -900, 0, 1, 1, 1, 0.45, 1.6 + i * 0.07); }
  const sea = S.length / 2; for (let i = 0; i < SEA; i++) lamp(0, -900, 0, 0, 0, 0);   // what boats and buoys carry; who they are is only known once the models have come
  const lg = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(P), 3); pos.setUsage(THREE.DynamicDrawUsage); lg.setAttribute('position', pos); lg.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); lg.setAttribute('aLamp', new THREE.Float32BufferAttribute(S, 2));
  const lamps = new THREE.Points(lg, new THREE.ShaderMaterial({ uniforms: { ...AIR, uPx: px, ...VEIL }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,   // adds light, leaves the picture's alpha to the sky (see post.js)
    vertexShader: `attribute vec3 aCol; attribute vec2 aLamp; uniform float uPx, uTime, uHazeK, uLamps; varying vec3 vC;
      void main() { vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0), s = aLamp.x * 2.6 / (d * uPx), on = aLamp.y > 0.0 ? smoothstep(0.75, 0.8, fract(uTime * aLamp.y * 0.7)) * smoothstep(1.0, 0.9, fract(uTime * aLamp.y * 0.7)) : 1.0;
        gl_PointSize = clamp(s, 3.0, 120.0); vC = aCol * on * uLamps * exp(-uHazeK * d * 1.6) * mix(1.0, 0.03, smoothstep(2500.0, 14000.0, d)) * min(1.0, 0.45 + s * 0.2); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D tPuff; uniform float uPuff; varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float g = 1.0 - r; if (uPuff > 0.5) g *= 1.0 - texture2D(tPuff, gl_FragCoord.xy * 0.5 / vec2(textureSize(tPuff, 0))).a * smoothstep(250.0, 500.0, 1.0 / gl_FragCoord.w);   // shortcut: smoke counts as nearer than any lamp half a kilometre off; give it a distance of its own if that ever shows
      gl_FragColor = vec4(vC * (g * g * g * 0.5 + 3.5 * smoothstep(0.12, 0.0, r) * g), 0.0); }` }));
  lamps.frustumCulled = false; lamps.renderOrder = 11; lamps.visible = false; scene.add(late(lamps));
  const v = new THREE.Vector3(); let known = null;
  return { fall, lamps, width: px,
    px(camera, h) { px.value = 2 / (camera.projectionMatrix.elements[5] * h); },   // how wide one pixel is a metre away, for the picture about to be drawn
    get speed() { return cam.length(); },
    update(dt, camera, kind, h, mist) {   // mist: how much cloud there is where the camera is
      const snow = kind === 'snow', below = kind !== 'clear' && camera.position.y < 2100 ? 1 - Math.max(0, camera.position.y - 1700) / 400 : 0, on = below > 0 || mist > 0.05; lamps.visible = AIR.uLamps.value > 0; this.px(camera, h);
      if (dt > 0) { v.copy(camera.position).sub(was).divideScalar(dt); if (v.length() < 700) cam.lerp(v, Math.min(1, dt * 8)); } was.copy(camera.position);                          // a cut to another camera is not a speed
      wisps.visible = mist > 0.05; if (wisps.visible) { const W = wisps.material.uniforms; W.uAmt.value = Math.min(1, mist * 1.5); W.uMid.value.copy(camera.position).addScaledVector(camera.getWorldDirection(ahead), WIDE * 0.36); }
      fall.visible = on; AIR.uRainOn.value = kind === 'rain' ? 1 : 0; if (!on) return; vel.set(snow ? 2.2 : 3.5, snow ? -1.7 : -9.5, snow ? 1.2 : 1.6);
      off.addScaledVector(vel, dt); for (const k of ['x', 'y', 'z']) off[k] %= BOX; U.uRel.value.copy(vel).sub(cam).multiplyScalar(snow ? 1 / 90 : 1 / 42).clampLength(0, 4);
      U.uMid.value.copy(camera.position).addScaledVector(camera.getWorldDirection(ahead), BOX * 0.34); U.uSnow.value = snow ? 1 : 0; U.uAmt.value = Math.max(below, mist * 0.5);
    },
    // The lights aircraft carry (red on the left wing, green on the right, a white flash on the tail), and the player's landing light, which is on while the wheels are down.
    nav(crafts, player, boats) {
      if (!lamps.visible) { AIR.uBeamD.value.w = 0; return; } let i = 0;
      for (const { ac, group } of crafts) { if (i >= NAV || !ac.alive || !group.visible) continue; const T = group.userData.tips, k = group.scale.x; if (!T?.length) continue;
        for (let j = 0; j < 2; j++) { v.copy(T[j]).multiplyScalar(k).applyQuaternion(group.quaternion).add(group.position); pos.setXYZ(fixed + i * 3 + j, v.x, v.y, v.z); } (group.userData.tail ? v.copy(group.userData.tail) : v.set(0, 1.6, (group.userData.len ?? 12) * 0.42)).multiplyScalar(k).applyQuaternion(group.quaternion).add(group.position); pos.setXYZ(fixed + i * 3 + 2, v.x, v.y, v.z);
        if (ac === player) { const D = AIR.uBeamD.value; v.set(0, -0.07, -1).normalize().applyQuaternion(group.quaternion); D.set(v.x, v.y, v.z, ac.gearDown ? 2600 * AIR.uLamps.value : 0); AIR.uBeamP.value.copy(group.position).addScaledVector(v, 4 * k); } i++; }
      for (; i < NAV; i++) for (let j = 0; j < 3; j++) pos.setY(fixed + i * 3 + j, -900); if (!player?.alive) AIR.uBeamD.value.w = 0; pos.needsUpdate = true; if (!boats) return;
      if (boats !== known) { known = boats; const { aCol, aLamp } = lg.attributes; boats.forEach((l, i) => { aCol.setXYZ(sea + i, ...l.c); aLamp.setXY(sea + i, l.size, l.beat); }); aCol.needsUpdate = aLamp.needsUpdate = true; for (let i = boats.length; i < SEA; i++) pos.setY(sea + i, -900); }
      boats.forEach(({ b, at }, i) => { v.copy(at).applyMatrix4(b.u.m); pos.setXYZ(sea + i, v.x, b.u.broken ? -900 : v.y, v.z); });
    } };
}
