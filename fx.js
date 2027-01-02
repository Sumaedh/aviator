// Things that burn, smoke, streak and splash.
import * as THREE from 'three';
import { AIR, AIR_GLSL, air } from './gfx.js';
import { terrainHeight, surface, wet } from './terrain.js';
import { muzzle, stopped } from './sim.js';
import { pieces } from './models.js';
import { weaponGeo, weaponMat, Trails } from './weapons.js';
import { createGuns } from './guns.js';
import { createTracks, loose } from './tracks.js';
import { createBillows } from './billow.js';
import { late } from './post.js';

// Every particle is a lumpy puff, not a disc: its edge is eaten away by noise, more as it ages, and each has its own turn.
// Smoke is lit like a ball by the sun and the sky. Fire cools as it ages: white-hot, yellow, orange, red, gone.
// A spark (green below zero) is a thread of light as long as its way through a fortieth of a second, never thinner than a pixel: as a ball it looked like a lantern from near by.
const SPARK = `vLine = vec4(0.0); if (aCol.g < 0.0) { vec4 back = modelViewMatrix * vec4(position - aV * 0.036, 1.0); float px = uScale / 1.2; vec2 d = (mv.xy / max(1.0, -mv.z) - back.xy / max(1.0, -back.z)) * px; float L = length(d), thin = aSA.x * 0.12 * px / max(1.0, -mv.z), W = max(thin, 1.1);
    gl_Position = projectionMatrix * mix(mv, back, 0.5); gl_PointSize = min(L + W * 4.0, 900.0); vLine = vec4(L > 0.01 ? d / L : vec2(0.0, 1.0), L / gl_PointSize, W * 1.4 / gl_PointSize); vCol.r *= min(1.0, thin / W + 0.06); } `;
const VERT = spark => `attribute vec3 aCol; attribute vec4 aSA; uniform float uScale; uniform vec3 uSunDir; varying vec3 vCol, vWp, vSun, vP;${spark ? ' attribute vec3 aV; varying vec4 vLine;' : ''}
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vWp = position; vCol = aCol; vP = aSA.yzw; vSun = mat3(viewMatrix) * uSunDir; gl_Position = projectionMatrix * mv; gl_PointSize = min(aSA.x * uScale / max(1.0, -mv.z), 900.0); ${spark ? SPARK : ''}if (aCol.r < 0.0) vP.x *= smoothstep(7.0, 24.0, -mv.z); if (aSA.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; } }`;   // a dead one is thrown out here: drawn invisibly, a burst's great puffs went on costing a screenful each, and blacked out the sea's mirror
const FRAG = lit => `varying vec3 vCol, vWp, vSun, vP;${lit ? '' : ' varying vec4 vLine;'}\n${AIR_GLSL}
  void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y; float r2 = dot(p, p); if (r2 > 1.0) discard;   // vP: opacity, a number of its own, life left (1 new, 0 gone)
    float ang = vP.y * 6.283 + (1.0 - vP.z) * (vP.y - 0.5) * 2.5, cs = cos(ang), sn = sin(ang); vec2 uv = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y) * 0.009 + vP.y * 7.3;
    float n = texture2D(uNoise, uv).r * 0.62 + texture2D(uNoise, uv * 2.6 + 0.37).r * 0.38, body = (1.0 - r2) - (1.0 - n) * mix(0.5, 1.0, 1.0 - vP.z), a = smoothstep(0.0, mix(0.7, 0.3, vP.z), body) * vP.x;
    ${lit ? `if (vCol.r < 0.0) {   // red below zero marks powder: blown snow, dust, spray. No edge, only grain, thinner than smoke and lying low
      float q = dot(p * vec2(1.0, 1.45), p * vec2(1.0, 1.45)), f = texture2D(uNoise, uv * 5.3 + 0.17).r * 0.6 + texture2D(uNoise, uv * 11.0).r * 0.4; a = pow(max(1.0 - q, 0.0), 1.6) * smoothstep(0.15, 0.85, n * 0.55 + f * 0.6) * vP.x;
      gl_FragColor = vec4(applyAir(vec3(-vCol.r, vCol.gb) * (uSunCol * (0.45 + 0.3 * p.y) * sunlit(vWp) + uZenith + uHaze * 0.55), vWp), a); return; }
    vec3 nrm = normalize(vec3(p + (vec2(n, texture2D(uNoise, uv * 1.9 + 0.61).r) - 0.5) * 1.5, sqrt(1.0 - r2) + 0.25)); float sun = max(dot(nrm, normalize(vSun)) * 0.62 + 0.38, 0.0) * (0.55 + 0.45 * n);
    float burn = vCol.b < 0.0 ? vCol.g : 0.0; vec3 c = (burn > 0.0 ? vec3(vCol.r) : vCol) * (uSunCol * sun * sunlit(vWp) + uZenith * 1.0 + uHaze * 0.3);   // blue below zero marks burning soot: red is how light the soot is, green how fiercely it burns
    if (burn > 0.0) { float h = clamp((vP.z - 0.5) * 2.1 + (0.55 - n) * 2.4 * vP.z - r2 * 0.35, 0.0, 1.0); c += burn * h * h * mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.5, 0.13), h); }   // it glows in the cracks between the lumps, and the glow dies from the outside in
    gl_FragColor = vec4(applyAir(c, vWp), a);`
    : `if (vCol.g < 0.0) { float u = dot(p, vLine.xy), w = dot(p, vec2(-vLine.y, vLine.x)) / vLine.w, e = max(abs(u) - vLine.z, 0.0) / vLine.w, k = exp(-(w * w + e * e) * 2.0) * mix(0.35, 1.0, clamp(u / max(vLine.z, 0.001) * 0.5 + 0.5, 0.0, 1.0)) * vP.x;
      gl_FragColor = vec4(vCol.r * k * mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.6, 0.24), smoothstep(0.2, 0.9, vP.z)), 1.0); return; }
    if (vCol.b < 0.0) {   // blue below zero marks a tongue of flame: a flickering blade, broad and white-hot at the foot, torn and red at the tip
      float t = p.y * 0.5 + 0.5, s = vP.y * 7.3, up = (1.0 - vP.z) * vCol.g; float n1 = texture2D(uNoise, vec2(p.x * 0.004 + s, t * 0.009 - up * 0.02 + s)).r, n2 = texture2D(uNoise, vec2(p.x * 0.013 - s, t * 0.014 - up * 0.034 + s * 1.7)).r;
      float n3 = texture2D(uNoise, vec2(p.x * 0.034 + s * 2.3 + n1 * 0.02, t * 0.024 - up * 0.055 - s)).r, foot = smoothstep(0.04, 0.34, t);   // no foot of its own: tongues grow out of one another
      float w = 0.7 * pow(1.0 - t, 0.75), x = p.x + (n1 - 0.5) * 1.6 * t + (n3 - 0.5) * 0.22, f = 1.0 - abs(x) / max(w, 0.02) - (1.0 - n2) * (0.3 + 1.0 * t) - (1.0 - n3) * (0.12 + 0.5 * t), b = smoothstep(0.0, 0.3, f) * foot * vP.x, h = clamp(f * 0.8 + 0.5 - t * 0.75 + (n3 - 0.5) * 0.35, 0.0, 1.0);
      gl_FragColor = vec4(vCol.r * b * mix(mix(vec3(1.0, 0.085, 0.006), vec3(1.0, 0.27, 0.025), smoothstep(0.0, 0.5, h)), vec3(1.0, 0.62, 0.22), smoothstep(0.5, 1.0, h)) * (0.25 + 1.15 * h), 1.0); return; }
    float heat = vP.z * (0.5 + 0.5 * n) + body * 0.35; vec3 c = mix(vec3(1.0, 0.1, 0.01), mix(vec3(1.0, 0.42, 0.05), vec3(1.0, 0.86, 0.6), smoothstep(0.5, 0.95, heat)), smoothstep(0.12, 0.55, heat));
    gl_FragColor = vec4(vCol * c * a * (0.35 + heat), 1.0);`} }`;
class Particles {
  constructor(scene, max, additive, uScale) {
    this.max = max; this.i = 0; this.warm = 3;   // drawn once at the start, so the shader is ready before the first explosion
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.sa = new Float32Array(max * 4);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.grow = new Float32Array(max); this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pa = new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aCol', this.ca = new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aSA', this.sat = new THREE.BufferAttribute(this.sa, 4));
    if (additive) g.setAttribute('aV', this.va = new THREE.BufferAttribute(this.v, 3));
    const m = new THREE.ShaderMaterial({ uniforms: { ...AIR, uScale }, vertexShader: VERT(additive), fragmentShader: FRAG(!additive), transparent: true, depthWrite: false, ...(additive ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : {}) });   // fire adds light and covers nothing, in the sea's mirror too
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = additive ? 3 : 2; scene.add(late(this.points, additive ? 1.5 : 4, 0, !additive));
    this.points.onBeforeRender = (r, s, cam) => { uScale.value = (r.getRenderTarget()?.height || 1) * cam.projectionMatrix.elements[5] * 0.6; m.uniformsNeedUpdate = true; };   // a puff's size in pixels of whatever is being drawn: the world, its half-size smoke or the sea's mirror
  }
  emit(x, y, z, vx, vy, vz, size, life, r, g, b, grow = 2, drag = 1, grav = 0, alpha = 1) {
    const i = this.i++ % this.max, o = i * 3;
    this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; this.v[o] = vx; this.v[o + 1] = vy; this.v[o + 2] = vz; this.col[o] = r; this.col[o + 1] = g; this.col[o + 2] = b;
    this.life[i] = this.span[i] = life; this.sa[i * 4 + 2] = Math.random(); this.size[i] = size; this.grow[i] = grow; this.drag[i] = drag; this.grav[i] = grav; this.alpha[i] = alpha;
  }
  update(dt) {
    const { p, v, sa, life, span } = this; let any = false;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { sa[i * 4 + 1] = 0; continue; }
      any = true; life[i] -= dt; const o = i * 3, a = Math.max(0, life[i] / span[i]), k = Math.max(0, 1 - this.drag[i] * dt);
      v[o] *= k; v[o + 1] = v[o + 1] * k - this.grav[i] * dt; v[o + 2] *= k;
      p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt;
      sa[i * 4] = this.size[i] * (1 + this.grow[i] * (1 - a)); sa[i * 4 + 1] = Math.min(1, a * 2.5) * Math.min(1, (1 - a) * 12) * this.alpha[i]; sa[i * 4 + 3] = a;
    }
    if (any || this.points.visible) { this.pa.needsUpdate = this.sat.needsUpdate = this.ca.needsUpdate = true; if (this.va) this.va.needsUpdate = true; } this.points.visible = any || this.warm-- > 0;
  }
  clear() { this.life.fill(0); }
}

const R = (s = 1) => (Math.random() * 2 - 1) * s;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), col = new THREE.Color();

const NONE = new THREE.Vector3();
export function createFx(scene, camera, stage) {
  const uScale = { value: 1 };
  const smoke = new Particles(scene, 7000, false, uScale), fire = new Particles(scene, 3500, true, uScale);
  const guns = createGuns(scene), big = createBillows(scene), BLACK = [0.045, 0.043, 0.04], SOOT = [0.1, 0.095, 0.09], GREY = [0.145, 0.138, 0.13], PALE = [0.3, 0.295, 0.29], FOAM = [0.95, 0.98, 1], SMUT = [0, 0, 0]; let ticks = 0;   // big: fire and smoke as moving pictures (billow.js)
  const rounds = {}, counts = {}; for (const k of ['aam', 'rocket', 'bomb', 'rocket0', 'bomb0']) { const r = rounds[k] = new THREE.InstancedMesh(weaponGeo(k), weaponMat(), 64); r.frustumCulled = false; r.count = 0; scene.add(r); } // each weapon flies as the same model that hung under the wing
  const trails = new Trails(scene, 72), tracks = createTracks(scene, smoke, camera);
  // the star a very bright point makes in a lens: one small picture, drawn on a few sprites that are handed to the flares in the air each frame
  const glintTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.globalCompositeOperation = 'lighter';
    const ray = (w, h, a) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(128, 128); x.scale(w, h); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 6.283); x.fill(); x.restore(); };
    ray(22, 22, 1); ray(60, 60, 0.35); ray(128, 5, 0.9); ray(5, 70, 0.6); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glints = Array.from({ length: 16 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.visible = false; s.renderOrder = 4; scene.add(late(s, 1)); return s; });
  const glow = new THREE.PointLight(0xfff0d0, 0, 160, 1.6); glow.name = 'glow'; /* your own flares light your aircraft from below */ const flame = new THREE.PointLight(0xffa066, 0, 40, 2); flame.name = 'flame'; for (const l of [glow, flame]) { l.layers.enableAll(); scene.add(l); }   // flame: the afterburner on the tail of your own aircraft, lent to whichever jet you fly (parts.lamp says where and how bright). Both are always there: with another number of lights every lit material is translated again
  const bits = []; const blast = { t: 0, k: 0, span: 1, pos: new THREE.Vector3() };                                          // burning pieces thrown out of a burst, each drawing its own thread of smoke; the light of the latest burst nearby
  const fires = []; // long-burning wrecks: { pos, until, size }

  // Something burning on, a patch w metres across: tongues of flame, and above them smoke that rolls up and away with the wind. Called every frame; seed is a number of its own.
  function blaze(x, y, z, w, dt, seed, k = 1) { const n = w > 9 ? 4 : w > 3 ? 3 : 1, dx = camera.position.x - x, dz = camera.position.z - z, d = Math.hypot(dx, dz), e = Math.min(w * 0.35, d * 0.2) / Math.max(1, d);   // e: the flames stand on the near side of what burns, or it would hide them
    if (d < 9000) for (let i = 0; i < n; i++) { const a = seed * 9 + i * 2.1, r = i ? w * 0.34 : 0; big.flame(x + dx * e + Math.cos(a) * r, y - 0.2, z + dz * e + Math.sin(a) * r, w * (i ? 0.85 : 1.25), seed + i * 0.31, ticks, k); }
    const beat = d > 5000 ? 0.9 : 2.2, at = ticks * beat + seed * 31; if (Math.floor(at) > Math.floor(at - dt * beat)) big.puff('billow', x + R(w * 0.2), y + w * 0.55, z + R(w * 0.2), 1.2 + R(0.6), 6 + w * 0.22 + R(1), R(0.8), 9 + w * 2.6, { secs: w < 3 ? 6 : 11 + Math.random() * 5, drag: 0.06, lift: 0.1, tint: Math.random() < 0.7 ? BLACK : SOOT, fire: 0.45 * k, spin: R(0.12), grow: 0.9, cover: 0.96, ease: 0.5 }); }
  /** size: roughly how many metres the fireball is across after a tenth of a second. v: how fast the thing was going that blew up. */
  function explosion(pos, size, water, ground, v) { // a flash; a ball of burning fuel that boils, cools and goes black; and what it leaves standing in the air
    const { x, y, z } = pos, slow = Math.sqrt(Math.max(0.6, size / 14)), far = pos.distanceToSquared(camera.position), vx = v ? v.x * 0.5 : 0, vy = v ? v.y * 0.5 : 0, vz = v ? v.z * 0.5 : 0; fire.emit(x, y + size * 0.2, z, vx, vy, vz, size * 1.1, 0.045, 40, 34, 24, 0.6, 0);
    const L_ = ground ? loose(x, z, y) : null, dust = L_ && !L_.built ? L_.c.map(Math.abs) : GREY;
    if (ground) { big.puff('blast', x, y, z, 0, 0, 0, size * 3.8, { secs: 6 * slow, tint: SOOT, fire: 1.1 }); if (size > 12) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283; big.puff('blast', x + Math.cos(a) * size * 0.45, y, z + Math.sin(a) * size * 0.45, 0, 0, 0, size * (i ? 1.3 : 2.5), { secs: (i ? 2.4 : 3.2) * slow, tint: SOOT, wait: 0.05 + i * 0.09 }); }   // small and large, and gone early: two alike stood side by side as a dark wall
      { const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1, b = size > 12 ? size * 0.9 : 0; big.puff('splash', x + dx / d * b, y, z + dz / d * b, 0, 0, 0, size * (b ? 2.6 : 2.1), { secs: 2.8 * slow, tint: dust, fire: 0 }); }                                                              // the earth it throws up, which falls back
      for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + R(0.2), sp = size * (0.9 + Math.random() * 0.6); big.puff('billow', x + Math.cos(a) * size * 0.4, y + size * 0.12, z + Math.sin(a) * size * 0.4, Math.cos(a) * sp, 0.5, Math.sin(a) * sp, size * (1.1 + Math.random() * 0.5), { secs: 3.5 + Math.random() * 3, drag: 1.5, lift: 0.25, tint: dust, cover: 0.62, fire: 0, low: true }); }      // a ring of dust that runs out along the ground
      if (size > 12) for (let i = 0; i < 6; i++) big.puff('billow', x + R(size * 0.25), y + size * (0.4 + i * 0.22), z + R(size * 0.25), 1 + R(0.5), size * (0.1 + i * 0.05), R(0.5), size * (1.7 + Math.random() * 0.6), { secs: 9 + Math.random() * 6, drag: 0.25, lift: 0.25, tint: SOOT, cover: 0.7, fire: 0, ease: 2, wait: 0.8 * slow, spin: R(0.1), grow: 0.4 }); }
    else if (water) { const ship = size > 12, top = Math.max(0, terrainHeight(x, z)); if (ship) big.puff('blast', x, top, z, 0, 0, 0, size * 3.2, { secs: 5 * slow, tint: SOOT, fire: 1.1 });                                    // white water thrown up in columns, some before and some behind the fire, and the spray they leave hanging
      for (let i = 0; i < (ship ? 6 : 4); i++) { const a = i * 2.4 + R(0.3), one = i || ship, r = one ? size * (ship ? 0.95 : 0.4) : 0; big.puff('splash', x + Math.cos(a) * r, top - 0.5, z + Math.sin(a) * r, 0, 0, 0, size * (one ? 1.7 + Math.random() * 1.3 : 4.4), { secs: (one ? 3.4 : 4.6) * slow, tint: FOAM, fire: 0, wait: i * 0.05 }); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + R(0.2), sp = size * (0.7 + Math.random() * 0.5); big.puff('billow', x + Math.cos(a) * size * 0.3, top + size * 0.1, z + Math.sin(a) * size * 0.3, Math.cos(a) * sp, 0.8, Math.sin(a) * sp, size * (1.3 + Math.random() * 0.6), { secs: 3.5 + Math.random() * 2.5, drag: 1.3, lift: -0.1, tint: FOAM, cover: 0.6, fire: 0, low: true }); }
      for (let i = 0; i < 5; i++) big.puff('billow', x + R(size * 0.4), top + size * (0.5 + i * 0.35), z + R(size * 0.4), 1 + R(0.6), ship ? size * (0.06 + i * 0.06) : 0.2, R(0.6), size * (2.2 + Math.random() * 0.8), { secs: 7 + Math.random() * 5, drag: 0.3, lift: ship ? 0.2 : -0.1, tint: ship ? (i % 2 ? SOOT : GREY) : FOAM, cover: ship ? 0.85 : 0.35, fire: 0, wait: (ship ? 0.8 : 1.4) * slow, spin: R(0.1), grow: 0.4 }); }
    else { big.puff('burst', x, y, z, vx, vy, vz, size * 4.8, { secs: 4.4 * slow, from: 0.03, drag: 0.9, tint: SOOT, fire: 1.1 }); for (let i = 0; i < (size > 11 ? 3 : 1); i++) { const s = size * (0.35 + Math.random() * 0.4); big.puff('burst', x + R(s), y + R(s), z + R(s), vx * (1 + R(0.35)) + R(s), vy + R(s), vz * (1 + R(0.35)) + R(s), size * (1.7 + Math.random() * 1.1), { secs: 3.4 * slow, drag: 0.8, tint: SOOT, wait: 0.03 + i * 0.07 }); }
      for (let i = 0; i < 4; i++) big.puff('billow', x + R(size * 0.5) + vx * 0.7, y + R(size * 0.5) + vy * 0.7, z + R(size * 0.5) + vz * 0.7, vx * 0.12 + R(2), 1.5 + R(1), vz * 0.12 + R(2), size * (1.6 + Math.random() * 0.8), { secs: 7 + Math.random() * 5, drag: 0.4, tint: SOOT, cover: 0.7, fire: 0, ease: 2, wait: 1.1 * slow, spin: R(0.1), grow: 0.4 }); }
    if (far < 9e6) for (let i = 0; i < Math.min(9, 3 + size * 0.3) && bits.length < 40; i++) { const s = 14 + size * 1.6; bits.push({ p: pos.clone(), v: new THREE.Vector3(R(s) + vx * 0.6, Math.abs(R(s)) * (ground || water ? 1.3 : 0.8) + 5 + vy * 0.6, R(s) + vz * 0.6), t: i < 4 && size > 9 && !water ? 6 + Math.random() * 5 : 1.4 + Math.random() * 1.8, k: 0.5 + Math.random() * 0.5, long: i < 4 && size > 9 && !water }); }
    if (far < 2e6 && size > 6 && !water) debris(pos, NONE, Math.min(26, 8 + size) | 0, 0.25 + size * 0.03, 'metal', 2.5);      // dark pieces of whatever it was, thrown clear of the fire
    if (far < 4e5) { blast.pos.copy(pos).y += size * 1.6; blast.t = blast.span = Math.min(2.4, 1.7 * slow); blast.k = size; }
    for (let i = 0; i < 26; i++) fire.emit(x, y, z, R(size * 5.5) + vx, Math.abs(R(size * 5.5)) + vy, R(size * 5.5) + vz, 0.5 + Math.random() * 0.9, 0.7 + Math.random() * 1.3, 14, -1, 0, 0, 0.5, 15);
  }
  // ---- what is knocked loose: rubble, splinters and plates as small solid lumps, and an aircraft in five pieces. They fly, bounce, come to rest and stay until the next mission (or until newer ones need the place).
  const LUMPS = 420, PAL = { brick: [[0.27, 0.11, 0.075], [0.2, 0.09, 0.06], [0.2, 0.18, 0.155]], stone: [[0.17, 0.16, 0.145], [0.115, 0.11, 0.1], [0.22, 0.205, 0.18]], metal: [[0.16, 0.17, 0.18], [0.07, 0.07, 0.075], [0.28, 0.29, 0.3]], wood: [[0.13, 0.085, 0.05], [0.2, 0.14, 0.085], [0.05, 0.075, 0.025]], cloth: [[0.8, 0.8, 0.78], [0.78, 0.17, 0.02], [0.7, 0.7, 0.68]] };
  const lump = new THREE.IcosahedronGeometry(0.5, 0); { const A = lump.attributes.position; for (let i = 0; i < A.count; i++) { const k = 0.72 + 0.5 * Math.abs(Math.sin(A.getX(i) * 91 + A.getY(i) * 57 + A.getZ(i) * 33)); A.setXYZ(i, A.getX(i) * k, A.getY(i) * k, A.getZ(i) * k); } lump.computeVertexNormals(); }
  const lumps = new THREE.InstancedMesh(lump, air(new THREE.MeshStandardMaterial({ roughness: 0.9 })), LUMPS), L = Array.from({ length: LUMPS }, () => ({ on: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3() })); let nl = 0, high = 0;
  lumps.frustumCulled = false; lumps.castShadow = lumps.receiveShadow = true; lumps.count = 0; lumps.setColorAt(0, col.set(0xffffff)); scene.add(lumps);
  const wrecks = [], spin = new THREE.Quaternion(), flat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), floor = p => { const s = surface(p.x, p.z); return s.kind === 'deck' && p.y < s.h - 2 ? 0 : s.h; };
  function debris(pos, d, n, size, what, fast = 1) { const P = PAL[what] || PAL.stone, wood = what === 'wood', plate = what === 'metal' || what === 'cloth';                  // out of a wall most of it falls back the way the aircraft came, and down
    for (let i = 0; i < n; i++) { const o = L[nl], s = size * (0.35 + 1.5 * Math.random() ** 2.5), c = P[Math.floor(Math.random() * 3)], k = 0.7 + Math.random() * 0.5; o.on = 1; o.p.set(pos.x + R(size * 5), pos.y + R(size * 5), pos.z + R(size * 5)); o.v.set(R(9) - d.x * 9 * Math.random(), 3 + R(7), R(9) - d.z * 9 * Math.random()); if (wood) o.v.addScaledVector(d, 26 * Math.random()); o.v.multiplyScalar(fast);
      o.w.set(R(9), R(9), R(9)); o.q.random(); o.s.set(s * (wood ? 0.35 : 1), s * (plate ? 0.12 : wood ? 0.35 : 0.65), s * (wood ? 3.5 : plate ? 1.5 : 1)); lumps.setColorAt(nl, col.setRGB(c[0] * k, c[1] * k, c[2] * k)); nl = (nl + 1) % LUMPS; high = Math.max(high, nl || LUMPS); } lumps.instanceColor.needsUpdate = true;
    if (!plate) for (let i = 0; i < Math.min(7, n / 6); i++) { const g = wood ? 0.12 : 0.34 + Math.random() * 0.12; big.puff('billow', pos.x + R(size * 5), pos.y + R(size * 4), pos.z + R(size * 5), R(5) - d.x * 7, R(3) + 1, R(5) - d.z * 7, size * 20 + 5, { secs: 3.5 + Math.random() * 4, drag: 1.1, lift: -0.3, tint: [g, g * 0.95, g * 0.86], cover: 0.75, fire: 0 }); } }
  /** Has everything that shows only later made and in the scene, unseen, while the loading screen is up: the shapes of missiles, bombs and rockets (their file loads after this scene is made), and the pieces of these aircraft, which took their time at the moment of the first kill. */
  const spare = new Map(); function ready(keys) { for (const k in rounds) rounds[k].geometry = weaponGeo(k); for (const key of keys) if (!spare.has(key)) { const set = pieces(key); if (!set) continue; spare.set(key, set.map(pc => { const m = new THREE.Mesh(pc.geo, pc.mat); m.visible = false; m.castShadow = m.receiveShadow = true; scene.add(m); return m; })); } }
  /** An aircraft comes apart. wall: it flew into something, and its nose and middle are inside it. */
  function shatter(key, scale, pos, quat, vel, wall) { const set = pieces(key); if (!set) return; set.forEach((pc, i) => { if (wall && i < 2) return; const m = new THREE.Mesh(pc.geo, pc.mat); m.scale.setScalar(scale); m.quaternion.copy(quat); m.position.copy(pc.at).multiplyScalar(scale).applyQuaternion(quat).add(pos); m.castShadow = m.receiveShadow = true; scene.add(m); const sp = vel.length(), k = wall ? -0.04 - 0.05 * Math.random() : 0.25 + Math.random() * 0.3;
      wrecks.push({ m, half: pc.half, sc: scale, v: vel.clone().multiplyScalar(k).add(v1.set(R(9), wall ? R(4) : 4 + Math.random() * 9, R(9))), w: new THREE.Vector3(R(4), R(3), R(4)), t: 0, still: false, fire: 1.5 + Math.random() * 5 }); if (wall && sp > 0) wrecks.at(-1).v.y -= 2; }); while (wrecks.length > 40) scene.remove(wrecks.shift().m); }
  function tumble(dt, time) { const near = camera.position;
    for (let i = 0; i < high; i++) { const o = L[i]; if (o.on !== 1) continue; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); const h = floor(o.p) + o.s.y * 0.35; if (o.p.y < h) { if (h < 0.4 && terrainHeight(o.p.x, o.p.z) <= 0 || wet(o.p.x, o.p.z)) { o.on = 0; o.s.setScalar(0); } else { o.p.y = h; o.v.y *= -0.28; o.v.x *= 0.55; o.v.z *= 0.55; o.w.multiplyScalar(0.5); if (o.v.lengthSq() < 1.2) { o.on = 2; o.q.setFromAxisAngle(UP, o.w.y * 9); } } }
      if (o.on === 1) o.q.multiply(spin.set(o.w.x * dt * 0.5, o.w.y * dt * 0.5, o.w.z * dt * 0.5, 1).normalize()); lumps.setMatrixAt(i, m4.compose(o.p, o.q, o.s)); lumps.instanceMatrix.needsUpdate = true; } lumps.count = high;
    for (const w of wrecks) { const m = w.m, p = m.position; w.t += dt; if (!w.still) { w.v.y -= 9.8 * dt; w.v.multiplyScalar(1 - 0.1 * dt); p.addScaledVector(w.v, dt); const h = floor(p) + Math.min(w.half.x, w.half.y, w.half.z) * w.sc * 0.75; m.quaternion.multiply(spin.set(w.w.x * dt * 0.5, w.w.y * dt * 0.5, w.w.z * dt * 0.5, 1).normalize());
        if (p.y < h) { if ((h < 3 && terrainHeight(p.x, p.z) <= 0 || h > 3) && surface(p.x, p.z).kind === 'water') { m.visible = false; w.still = true; w.fire = 0; } else { if (w.v.y < -6) for (let i = 0; i < 6; i++) smoke.emit(p.x + R(2), h, p.z + R(2), R(5), 2 + R(2), R(5), 2.5, 2 + Math.random() * 2, 0.14, 0.12, 0.09, 2.4, 1.6, 0, 0.7);
            p.y = h; w.v.y *= -0.3; w.v.x *= 1 - 2.2 * dt; w.v.z *= 1 - 2.2 * dt; w.w.multiplyScalar(1 - 3 * dt); v1.copy(UP).applyQuaternion(m.quaternion); if (v1.y < 0) v1.negate(); m.quaternion.premultiply(flat.setFromUnitVectors(v1, UP).slerp(spin.identity(), Math.max(0, 1 - 4 * dt))); if (w.v.lengthSq() < 1.5 && w.t > 1) w.still = true; } } }                // it slides, slows, and settles on its flat side
      w.fire -= dt * (w.still ? 0.06 : 0.3); if (w.fire > 0 && p.distanceToSquared(near) < 9e6) blaze(p.x, p.y, p.z, 2.6 * w.sc, dt, w.half.x + w.half.z * 3, Math.min(1, w.fire)); if (w.fire > 0 && !w.still) trails.add(w, p, 1.6 + 0.35 * Math.min(1, w.fire), 11, 7); } }   // a long thin thread down the sky behind every piece that burns
  // Smoke behind an aircraft on fire: one cloud for every so many metres it has flown, so there are no gaps however fast it goes and however few frames are drawn.
  function wake(P, ac, at, dt, gap, size, o) { const v = ac.vel, go = v.length(), g = Math.max(gap, at.distanceTo(camera.position) * 0.004); for (P.way = (P.way || 0) + go * dt; P.way >= g; P.way -= g) { const u = (P.way - g) / Math.max(1, go) + 0.05, k = 0.9 + Math.random() * 0.25, q = 0.048 + Math.random() * 0.02; SMUT[0] = q; SMUT[1] = q * 0.96; SMUT[2] = q * 0.9;
    big.puff('billow', at.x - v.x * u + R(size * 0.06), at.y - v.y * u + R(size * 0.06), at.z - v.z * u + R(size * 0.06), v.x * 0.06 + R(1.6), v.y * 0.06 + 0.8 + R(1), v.z * 0.06 + R(1.6), size * k * Math.max(1, g / 14), { ...o, secs: o.secs * k, drag: 0.7, tint: o.tint ? SMUT : PALE, spin: R(0.2), from: 0.12, ease: 0.12 }); } }
  function update(dt, battle, crafts, ahead = 0) {   // ahead: how far the picture runs before the last rules step, in seconds (lead() in main.js)
    ticks += dt; tumble(dt, battle.time);
    // Missiles, rockets and bombs, with their smoke.
    for (const k in rounds) counts[k] = 0;
    for (const m of battle.missiles) {
      const old = m.old ??= !!m.owner?.spec?.power, k = m.kind === 'bomb' ? (old ? 'bomb0' : 'bomb') : m.kind === 'rocket' ? (old ? 'rocket0' : 'rocket') : 'aam', r = rounds[k]; if (counts[k] >= 64) continue; if (r.geometry !== weaponGeo(k)) r.geometry = weaponGeo(k);
      if (!m.quat) m.quat = new THREE.Quaternion().setFromUnitVectors(Z, v1.copy(m.vel).normalize().negate()); v1.copy(m.vel).normalize(); v2.set(0, 0, -1).applyQuaternion(m.quat);
      if (dt > 0) m.quat.premultiply(q.setFromUnitVectors(v2, v1).slerp(spin.identity(), Math.exp(-dt * (m.kind === 'bomb' ? 2.2 : 9)))).normalize(); v1.set(0, 0, -1).applyQuaternion(m.quat);        // it leaves the way it hung, and its fins bring the nose round to where it is going
      const far = Math.max(1, m.pos.distanceTo(camera.position) / 420) * (m.kind === 'sam' ? 1.7 : 1), small = m.kind === 'rocket'; r.setMatrixAt(counts[k]++, m4.compose(m.pos, m.quat, v3.set(far, far, far)));   // kept a few pixels long at range, so a shot can be followed
      if (m.kind === 'bomb') { if (!m.lit && !old) for (let i = 0; i < 7; i++) { const b = 0.3 + Math.random() * 0.2; smoke.emit(m.pos.x + R(0.3), m.pos.y + 0.35, m.pos.z + R(0.3), m.vel.x * 0.93 + R(2.5), m.vel.y * 0.93 + R(1.5), m.vel.z * 0.93 + R(2.5), 0.35, 0.35 + Math.random() * 0.3, b, b, b, 3.5, 2.2, 0, 0.5); } m.lit = true; continue; }   // a jet's rack throws the bomb clear with a cartridge
      if (m.burn > 0) { v2.copy(m.pos).addScaledVector(v1, -(small ? old ? 0.88 : 0.7 : 1.5) * far);
        guns.flame(v2, v3.copy(v1).negate(), (small ? 2.2 : 3.8) * far * (0.85 + Math.random() * 0.3), (small ? 0.42 : 0.8) * far, 16, true);          // the motor: a white-hot tongue behind the nozzle
        if (!m.lit) { m.lit = true; for (let i = 0; i < (small ? 12 : 26); i++) { const b = 0.7 + Math.random() * 0.2, back = Math.random() * (small ? 3 : 5), sp = back * 12; smoke.emit(v2.x - v1.x * back + R(0.2), v2.y - v1.y * back + R(0.2), v2.z - v1.z * back + R(0.2), m.vel.x * 0.75 - v1.x * sp + R(3), m.vel.y * 0.75 - v1.y * sp + R(3), m.vel.z * 0.75 - v1.z * sp + R(3), (small ? 0.5 : 0.8) + back * 0.22, 0.4 + Math.random() * 0.8, b, b, b, 5, 1.8, -0.2, 0.3); } }   // it lights in a burst of white smoke
        trails.add(m, v2.addScaledVector(v1, -1), small ? 0.55 : 1, small ? 5 : m.kind === 'sam' ? 18 : 13); }
      else trails.add(m, m.pos, 0.22, 6, 14);                                                                           // burnt out: a thin haze
    }
    for (const k in rounds) { rounds[k].visible = (rounds[k].count = counts[k]) > 0; rounds[k].instanceMatrix.needsUpdate = true; }
    const gun = guns.update(dt, battle, camera, ahead, 2 * Math.tan(camera.fov * Math.PI / 360) / stage.drawn);
    trails.update(battle.time, battle.air, col.copy(AIR.uSunCol.value).multiplyScalar(0.22).addScalar(0.25 * AIR.uHaze.value.g + 0.35 * AIR.uZenith.value.g));   // smoke is as bright as the sun and the sky of the hour: a fixed share for the sky glowed in the dark
    for (let i = bits.length - 1; i >= 0; i--) { const f = bits[i]; f.t -= dt; if (f.t <= 0 || f.p.y < 0) { bits.splice(i, 1); continue; } f.v.y -= 9.8 * dt; f.v.multiplyScalar(1 - (f.long ? 0.13 : 0.35) * dt); f.p.addScaledVector(f.v, dt); trails.add(f, f.p, f.long ? 2 + 0.6 * f.k : 1 + 0.45 * f.k, f.long ? 12 : 2.2, f.long ? 5 : 2.5); if (f.t > 0.5) fire.emit(f.p.x, f.p.y, f.p.z, f.v.x, f.v.y, f.v.z, 1.1 * f.k, 0.05, 7, 4.5, 2, 0, 0); }
    let gi = 0, lit = 0;                                                                                  // flares: each a white-hot point with a lens star, sparks, lit smoke and a rope of white smoke; it flares up, flickers and gutters out
    for (const f of battle.flares) { const on = Math.min(1, f.age / 0.12) * Math.min(1, f.life / 0.8), k = on * (0.72 + Math.random() * 0.45), x = f.pos.x, y = f.pos.y, z = f.pos.z;
      fire.emit(x, y, z, f.vel.x, f.vel.y, f.vel.z, 2.6 * k, 0.05, 22, 20, 16, 0, 0);
      if (gi < glints.length) { const g = glints[gi++], d = Math.max(30, f.pos.distanceTo(camera.position)), s = (0.03 + 0.055 * k) * d; g.visible = true; g.position.copy(f.pos); g.scale.set(s * 2.6, s, 1); g.material.color.setRGB(7 * k, 6.4 * k, 5 * k); g.material.rotation = 0; }
      if (f.owner && f.owner.player && k > lit && f.age < 2.5) { lit = k; glow.position.copy(f.pos); }
      if (dt > 0) { fire.emit(x, y, z, f.vel.x * 0.5 + R(10), f.vel.y * 0.5 + R(10), f.vel.z * 0.5 + R(10), 0.4, 0.3 + Math.random() * 0.45, 14, -1, 0, 0, 1.5, 12);
        const b = 0.55 + 0.9 * on; smoke.emit(x + R(0.6), y + R(0.6), z + R(0.6), f.vel.x * 0.12 + R(1.5), f.vel.y * 0.12 + 1 + R(1.5), f.vel.z * 0.12 + R(1.5), 1.6, 2.2 + Math.random() * 1.6, b, b * 0.97, b * 0.9, 3.2, 0.8, -0.4, 0.42); trails.add(f, f.pos, 1.7, 7, 5); } }
    for (; gi < glints.length; gi++) glints[gi].visible = false; glow.intensity = lit * 900; glow.color.setRGB(1, 0.87, 0.63); if (gun && !lit) { glow.position.copy(gun); glow.intensity = 50 + Math.random() * 110; } else if (blast.t > 0 && !lit) { blast.t -= dt; glow.position.copy(blast.pos); const h = Math.max(0, blast.t / blast.span); glow.color.setRGB(1, 0.2 + 0.4 * h ** 8, 0.03 + 0.22 * h ** 8); glow.intensity = blast.k * 480 * h * h * Math.min(1, 0.3 + (1 - h) * 7) * (0.85 + 0.15 * Math.sin(ticks * 37) * Math.sin(ticks * 23)); }   // the muzzle flash lights the nose
    { const own = crafts.find(c => c.group.userData.lamp)?.group, L = own?.userData.lamp; flame.intensity = own?.visible ? L.power : 0; if (flame.intensity) L.getWorldPosition(flame.position); }
    tracks.update(dt, crafts);
    // Aircraft: battle damage smoke, fire on the way down, vapour off the wingtips, contrails.
    for (const { ac, group } of crafts) {
      const p = ac.pos, s = ac.spec, sc = s.scale || 1, P = group.userData, k = group.scale.x;   // sc: how big its fires are. k: how much its shape is enlarged
      if (!ac.alive) { if (!ac.crashed) { v1.copy(p); if (s.engines) { const [x, y, z] = s.engines[Math.random() * 4 | 0], u = Math.random(); v1.set(x * u, y, z * u + 2).applyQuaternion(ac.quat).add(p); }   // a bomber burns along the wing
        if (Math.random() < 16 * dt) big.puff('burst', v1.x + R(1.5), v1.y + R(1.5), v1.z + R(1.5), ac.vel.x * 0.85, ac.vel.y * 0.85, ac.vel.z * 0.85, s.engines ? 15 : 12, { secs: 0.8, from: 0.04, to: 0.4, drag: 0.8, tint: BLACK, fire: 1.5, ease: 0.02 }); if (Math.random() < 11 * dt) big.puff('burst', v1.x, v1.y, v1.z, ac.vel.x * 0.55, ac.vel.y * 0.55, ac.vel.z * 0.55, s.engines ? 22 : 17, { secs: 1.7, to: 0.55, drag: 1.4, tint: BLACK, fire: 1.2 });
        wake(P, ac, v1, dt, s.engines ? 9 : 7, s.engines ? 26 : 20, { secs: 9, tint: 1, fire: 0.22, grow: 0.5, cover: 1 }); } continue; }
      if (ac.engines && dt > 0) s.engines.forEach(([x, y, z], i) => { const dead = stopped(ac, i), g = 0.05 + Math.random() * 0.08; if (!dead && (s.power || !P.whole?.visible)) return;   // old jet engines leave a thin dark line; an engine that has been shot out burns
        v1.set(x, y + (dead ? 0.3 : 0), z + 2.2).applyQuaternion(ac.quat).add(p); trails.add((P.soot ??= s.engines.map(() => ({})))[i], v1, dead ? 2.5 : 1.3, dead ? 6 : 2.2); if (!dead) return;
        for (let j = 0; j < 2; j++) { const u = j * dt * 0.5; smoke.emit(v1.x - ac.vel.x * u + R(0.8), v1.y - ac.vel.y * u + R(0.8), v1.z - ac.vel.z * u + R(0.8), ac.vel.x * 0.12 + R(3), ac.vel.y * 0.12 + R(3), ac.vel.z * 0.12 + R(3), 1.6, 1.5 + Math.random() * 2, g, g, g, 3.8, 0.9, -0.6, 0.6);
          fire.emit(v1.x + R(0.8), v1.y + R(0.6), v1.z + R(0.8), ac.vel.x * 0.9 + R(3), ac.vel.y * 0.9 + R(3), ac.vel.z * 0.9 + R(3), 1 + Math.random() * 0.8, 0.16 + Math.random() * 0.14, 5, 2.4, 0.6, 1.5, 1); } });
      const hurt = ac.engines ? 0 : 1 - ac.hp / s.hp;
      if (hurt > 0.35 && dt > 0) { const bad = hurt > 0.65; v1.set((P.side ??= Math.random() < 0.5 ? -0.7 : 0.7), 0.35, s.power ? 2.4 : -0.6).applyQuaternion(ac.quat).add(p); trails.add(P.hurt ??= {}, v1, bad ? 1.95 : 1.4, bad ? 5 : 3, 6); wake(P, ac, v1, dt, 4.5, (bad ? 13 : 9) * sc, { secs: bad ? 3.4 : 2.2, tint: bad ? 1 : 0, fire: bad ? 0.1 : 0, grow: 0.6, cover: bad ? 0.7 : 0.35 });
        if (bad) for (let j = 0; j < 2; j++) fire.emit(v1.x + R(0.5), v1.y + R(0.4), v1.z + R(0.5), ac.vel.x * 0.9 + R(3), ac.vel.y * 0.9 + R(3), ac.vel.z * 0.9 + R(3), (1 + Math.random() * 0.8) * sc, 0.16 + Math.random() * 0.14, 5, 2.4, 0.6, 1.5, 1); }
      const speed = ac.vel.length();
      const wisp = speed > 110 ? Math.min(0.8, Math.max(0, ac.g - 4.6) * 0.3) : 0, W = P.wisps ??= [...P.tips, ...P.nozzles].map(() => ({}));   // threads of vapour wound off the wingtips in a hard turn, drawn as ribbons: single puffs stood apart like beads at speed
      if (dt > 0 && (wisp || P.wet)) { P.wet = wisp > 0; P.tips.forEach((t, i) => trails.add(W[i], v1.copy(t).multiplyScalar(k).applyQuaternion(ac.quat).add(p), -wisp - 1e-4, 1.1, 2.5)); }
      if (dt > 0 && p.y > 7000 && !s.power) P.nozzles.forEach((t, i) => trails.add(W[P.tips.length + i], v1.copy(t).multiplyScalar(k).applyQuaternion(ac.quat).add(p), 0.85, 14, 26));
      if (ac.onGround && speed > 20 && ac.input.brake) smoke.emit(p.x, p.y - s.gearH, p.z, R(2), 1, R(2), 2, 1, 0.6, 0.6, 0.6, 3, 1, 0, 0.3);
    }
    for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i], left = f.until - battle.time; if (left < 0) { fires.splice(i, 1); continue; } blaze(f.pos.x, f.pos.y, f.pos.z, 1.5 + f.size * 0.5, dt, f.seed, Math.min(1, left / 8, 0.2 + (f.age += dt))); }
    smoke.update(dt); fire.update(dt); big.update(dt, camera);
  }
  return { film: (...a) => big.puff(...a), update, explosion, debris, shatter, ready, clear() { for (const w of wrecks) scene.remove(w.m); wrecks.length = 0; for (const o of L) o.on = 0; nl = high = lumps.count = 0; smoke.clear(); fire.clear(); big.clear(); trails.clear(); tracks.clear(); guns.clear(); bits.length = 0; blast.t = 0; fires.length = 0; },
    burn(pos, size, until) { fires.push({ pos: pos.clone(), size, until, age: 0, seed: Math.random() }); },
    guns(ac, n, d, turret) { guns.fire(ac, n, d < 350, turret); if (turret) { if (d < 900 && Math.random() < 0.5) { muzzle(turret.T, turret, turret.side, v1, v2); v1.applyQuaternion(ac.quat).add(ac.pos); smoke.emit(v1.x, v1.y, v1.z, ac.vel.x * 0.93 + R(2), ac.vel.y * 0.93 + R(2), ac.vel.z * 0.93 + R(2), 0.5, 0.5 + Math.random() * 0.3, 0.6, 0.6, 0.6, 4, 1.2, 0, 0.3); } return; } const s = ac.spec.scale || 1;
      if (d < 900) for (const [x, y, z] of ac.spec.gun.ports) if (Math.random() < 0.5) { v1.set(x, y, z - 1.2).multiplyScalar(s).applyQuaternion(ac.quat).add(ac.pos); smoke.emit(v1.x, v1.y, v1.z, ac.vel.x * 0.93 + R(2), ac.vel.y * 0.93 + R(2), ac.vel.z * 0.93 + R(2), 0.5, 0.5 + Math.random() * 0.3, 0.6, 0.6, 0.6, 4, 1.2, 0, 0.3); } },   // powder smoke, left behind in the wake
    /** Engine i of a bomber has been shot out. */
    engine(ac, i) { const [x, y, z] = ac.spec.engines[i], V = ac.vel; v1.set(x, y, z).applyQuaternion(ac.quat).add(ac.pos); for (let j = 0; j < 16; j++) fire.emit(v1.x + R(1.5), v1.y + R(1.5), v1.z + R(1.5), V.x * 0.92 + R(16), V.y * 0.92 + R(16), V.z * 0.92 + R(16), 2 + Math.random() * 2, 0.25 + Math.random() * 0.4, 9, 5, 1.6, 4, 1.4); this.spark(v1, ac); },
    puff(pos, water) { const c = water ? 0.9 : 0.2 + Math.random() * 0.1;                               // a shell striking: a spurt of earth and a blink of fire, or a thin white column of water
      for (let i = 0; i < 6; i++) { const u = i / 5; smoke.emit(pos.x + R(0.3), pos.y + 0.3, pos.z + R(0.3), R(1.6), (water ? 5 + 13 * u : 3 + 9 * u) * (0.8 + Math.random() * 0.4), R(1.6), water ? 0.9 : 0.8, 0.7 + u * 0.7, c * (water ? 1 : 1.3), c, c * (water ? 1.04 : 0.72), water ? 1.4 : 2.4, 0.9, water ? 13 : 9, water ? 0.75 : 0.9); }
      if (!water) { fire.emit(pos.x, pos.y + 0.4, pos.z, 0, 0, 0, 1.7, 0.05, 9, 7, 4, 0.3, 0); for (let i = 0; i < 3; i++) fire.emit(pos.x, pos.y + 0.3, pos.z, R(14), 4 + Math.random() * 12, R(14), 0.22, 0.3 + Math.random() * 0.3, 14, -1, 0, 0, 0.6, 14); } },
    spark(pos, on) { const V = on?.vel, x = V ? V.x : 0, y = V ? V.y : 0, z = V ? V.z : 0;                 // a shell bursting on metal: a white blink, sparks, a grey puff and flakes of skin torn away
      fire.emit(pos.x, pos.y, pos.z, x, y, z, 3.4, 0.06, 13, 11, 8, 0.5, 0); for (let i = 0; i < 9; i++) fire.emit(pos.x, pos.y, pos.z, x * 0.9 + R(38), y * 0.9 + R(38), z * 0.9 + R(38), 0.35, 0.2 + Math.random() * 0.35, 16, -1, 0, 0, 1.2, 8);
      for (let i = 0; i < 3; i++) { const g = 0.12 + Math.random() * 0.25; smoke.emit(pos.x + R(0.4), pos.y + R(0.4), pos.z + R(0.4), x * 0.8 + R(6), y * 0.8 + R(6), z * 0.8 + R(6), 0.9, 0.5 + Math.random() * 0.6, g, g, g, 3.2, 1.6, 0, 0.7); }
      for (let i = 0; i < 2; i++) smoke.emit(pos.x, pos.y, pos.z, x * 0.85 + R(16), y * 0.85 + R(16), z * 0.85 + R(16), 0.16 + Math.random() * 0.2, 0.8 + Math.random() * 0.7, 0.25, 0.26, 0.28, 0, 0.8, 9, 1); } };
}
