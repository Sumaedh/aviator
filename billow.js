// Fire, smoke and thrown-up water as moving pictures. Each book in assets/smoke is one real event, worked out as moving gas (tools/boom.py) and lit in Blender from six sides
// (tools/boomlight.py), so a sprite takes the sun from wherever it stands, the sky from above, the haze from the sides and its own fire from within.
// Every sprite of every book is in one list, drawn in one go from the farthest to the nearest.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './gfx.js';
import { late } from './post.js';
import { loadPictures } from './stock.js';

const MAX = 900, HELD = 160;   // sprites that live a life of their own, and those handed over afresh each frame (flames)
const LIST = ['burst', 'blast', 'billow', 'flame', 'splash'], STANDS = [false, true, false, true, true];
let books = null; const PAGES = { value: null };
/** Fetches the books. Until they are here nothing of this is drawn; the sparks and flashes of fx.js are. */
export async function loadBillows(renderer) { const j = await (await fetch(new URL('assets/smoke/books.json', document.baseURI))).json(); if (renderer.getContext().getParameter(35071) < j.frames * 2) throw new Error('too many pages for this graphics chip');
  PAGES.value = await loadPictures(renderer, 'smoke', j.frames * 2, true); books = LIST.map(k => j.books[k]); }

const VERT = `attribute vec4 iP, iA, iB, iC; varying vec2 vU; varying vec3 vWp, vR, vT, vN; varying vec4 vB, vC; varying float vGlow, vLow;   // iP: middle or foot, width; iA: height, roll, mirror, 1 it stands on its foot, -1 smoke with a fire below it, 0.25 dust on the ground, thin at its foot or the ground cuts it along a straight line; iB: two pages, how far between them, fire; iC: colour, cover (below 0: a flame)
  void main() { vec3 c = iP.xyz, to = normalize(cameraPosition - c), side = normalize(cross(vec3(0.0, 1.0, 0.0), to) + vec3(1e-5, 0.0, 0.0)), up = cross(to, side); bool foot = iA.w > 0.5; if (foot) up = normalize(mix(vec3(0.0, 1.0, 0.0), up, smoothstep(0.25, 0.8, abs(to.y))));   // what stands stays upright until it is seen from well above
    float s = sin(iA.y), k = cos(iA.y); vR = side * k + up * s; vT = up * k - side * s; vN = normalize(cross(vR, vT)); vec2 q = uv - vec2(0.5, foot ? 0.02 : 0.5); vU = vec2(iA.z > 0.0 ? uv.x : 1.0 - uv.x, 1.0 - uv.y);
    vWp = c + vR * q.x * iP.w + vT * q.y * iA.x; vR *= iA.z; vB = iB; vC = iC; vGlow = iA.w < -0.5 ? 1.0 : 0.0; vLow = abs(iA.w - 0.25) < 0.1 ? (vWp.y - iP.y) / iP.w : 1.0; gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0); }`;
const FRAG = `precision highp sampler2DArray; uniform sampler2DArray uPages; varying vec2 vU; varying vec3 vWp, vR, vT, vN; varying vec4 vB, vC; varying float vGlow, vLow;\n${AIR_GLSL}
  void main() { vec4 a = mix(texture(uPages, vec3(vU, vB.x)), texture(uPages, vec3(vU, vB.y)), vB.z), b = mix(texture(uPages, vec3(vU, vB.x + 1.0)), texture(uPages, vec3(vU, vB.y + 1.0)), vB.z); if (a.a < 0.004 && b.a < 0.02) discard;   // a: lit from the right, from above, from behind, cover; b: from the left, from below, from the front, fire
    vec3 A = a.rgb * a.rgb * 0.4545, B = b.rgb * b.rgb * 0.4545, s = vec3(dot(uSunDir, vR), dot(uSunDir, vT), dot(uSunDir, vN)), w = s * s;
    float sun = w.x * (s.x > 0.0 ? A.x : B.x) + w.y * (s.y > 0.0 ? A.y : B.y) + w.z * (s.z > 0.0 ? B.z : A.z);
    vec3 round_ = uHaze * (A.x + B.x + A.z + B.z) * 0.6 + mix(uHaze, uZenith, 0.65) * A.y + (uSunCol * max(uSunDir.y, 0.0) * 0.3 + uZenith) * 0.2 * B.y, c = vC.rgb * (uSunCol * sun * 2.0 * sunlit(vWp) + round_);
    float e = pow(b.a * b.a, vC.a < 0.0 ? 1.5 : 2.8) * 1.35 * vB.w * (1.0 - vGlow); if (vC.a > 0.0) e *= smoothstep(0.02, 0.5, e); vec3 fire = e * mix(mix(vec3(1.0, 0.16, 0.014), vec3(1.0, 0.31, 0.036), smoothstep(0.0, 0.7, e)), vec3(1.0, 0.62, 0.24), smoothstep(0.7, 5.0, e)) + vGlow * vB.w * B.y * vec3(1.0, 0.27, 0.04);
    float k = abs(vC.a) * smoothstep(-0.13, 0.08, vLow); if (vC.a < 0.0) { k *= smoothstep(0.0, 0.2, min(vU.x, 1.0 - vU.x)) * smoothstep(0.0, 0.14, vU.y); a.a *= 0.4; c *= 0.4; }   // a flame: its own soot reaches the edge of the page and showed it as a box
    c = applyAir(c / max(a.a, 0.004), vWp) * a.a; gl_FragColor = vec4(min((c + fire) * k, vec3(60.0)), a.a * k); }`;

export function createBillows(scene) {
  const S = Array.from({ length: MAX }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, span: 1, book: 0, scale: 1, grow: 0, drag: 0, lift: 0, r: 1, g: 1, b: 1, cover: 1, roll: 0, spin: 0, side: 1, fire: 1, from: 0, to: 1, wait: 0, low: false, ease: 1 })), held = Array.from({ length: HELD }, () => ({ x: 0, y: 0, z: 0, w: 0, frame: 0, fire: 1, side: 1, cover: 1 }));
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), keys = new Float64Array(MAX + HELD), face = new THREE.Vector3(); let next = 0, flames = 0, high = 0; g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const attrs = ['iP', 'iA', 'iB', 'iC'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array((MAX + HELD) * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }), [P, A, B, C] = attrs.map(a => a.array);
  const m = new THREE.ShaderMaterial({ uniforms: { ...AIR, uPages: PAGES }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2.2; g.instanceCount = 0; scene.add(late(mesh, 5, 0, true));
  /** One sprite: size is how many metres it is across when its book ends. o: secs, grow, drag, lift, tint, cover, roll, spin, fire, from and to (which part of the book), wait, ease (seconds until smoke is all there). */
  function puff(book, x, y, z, vx, vy, vz, size, o = {}) { if (!books) return; const s = S[next], b = LIST.indexOf(book), K = books[b]; high = Math.max(high, ++next); next %= MAX; const T = o.tint || WHITE;
    Object.assign(s, { on: true, x, y, z, vx, vy, vz, age: 0, span: (o.secs || K.secs) * (0.9 + 0.2 * Math.random()), book: b, scale: size / K.wide[K.n - 1], grow: o.grow || 0, drag: o.drag || 0, lift: o.lift || 0, r: T[0], g: T[1], b: T[2], cover: o.cover ?? 1, roll: o.roll ?? (STANDS[b] ? 0 : (Math.random() - 0.5) * (book === 'billow' ? 6.28 : 1.6)), spin: o.spin || 0, side: Math.random() < 0.5 ? -1 : 1, fire: o.fire ?? 1, from: o.from || 0, to: o.to || 1, wait: o.wait || 0, low: !!o.low, ease: o.ease ?? (o.secs || K.secs) / 9 }); }
  /** A flame that burns on: call it every frame. w metres wide at the foot, seed: a number of its own. */
  function flame(x, y, z, w, seed, time, k = 1) { if (!books || flames >= HELD) return; const f = held[flames++], n = books[3].n; Object.assign(f, { x, y, z, w: w * 1.7, fire: k, cover: Math.min(1, k), side: seed * 7.3 % 1 < 0.5 ? -1 : 1, frame: (time * 15 / Math.sqrt(Math.max(0.3, w / 5)) + seed * 37) % n }); }
  function write(o, i, book, x, y, z, w, frame, roll, side, fire, cover, r, g, b, glow, low) { const K = books[book], f0 = Math.floor(frame), f1 = book === 3 ? (f0 + 1) % K.n : Math.min(K.n - 1, f0 + 1), t = frame - f0; o *= 4; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = w; A[o] = w * K.tall * (book === 3 ? 1.35 : 1); A[o + 1] = roll; A[o + 2] = side; A[o + 3] = low ? 0.25 : glow ? -1 : STANDS[book] ? 1 : 0; B[o] = (K.at + f0) * 2; B[o + 1] = (K.at + f1) * 2; B[o + 2] = t; B[o + 3] = glow ? fire : fire * (K.peak[f0] * (1 - t) + K.peak[f1] * t); C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = cover; }
  const frameOf = (s, K) => Math.min(K.n - 1, Math.max(0, K.n * (s.from + (s.to - s.from) * s.age / s.span) ** (1 / K.early) - 0.35)), widthOf = (s, K) => { const f = frameOf(s, K), i = Math.floor(f); return (K.wide[i] + ((K.wide[i + 1] ?? K.wide[i]) - K.wide[i]) * (f - i)) * s.scale * (1 + s.grow * s.age / s.span); };
  function update(dt, camera) { let n = 0; camera.getWorldDirection(face); const c = camera.position, near = (x, y, z, w, i) => { const d = (x - c.x) * face.x + (y - c.y) * face.y + (z - c.z) * face.z; if (d > -w * 0.6) keys[n++] = -Math.round(Math.max(0, d) * 16) * 2048 + i; };   // farthest first; its number rides in the last digits
    if (books) { for (let i = 0; i < high; i++) { const s = S[i]; if (!s.on) continue; if (s.wait > 0) { s.wait -= dt; continue; } if ((s.age += dt) >= s.span) { s.on = false; continue; } const k = Math.max(0, 1 - s.drag * dt); s.vx *= k; s.vy = s.vy * k + s.lift * dt; s.vz *= k; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.roll += s.spin * dt; near(s.x, s.y, s.z, widthOf(s, books[s.book]), i); }
      for (let i = 0; i < flames; i++) near(held[i].x, held[i].y, held[i].z, held[i].w, MAX + i); }
    keys.subarray(0, n).sort(); for (let o = 0; o < n; o++) { const i = ((keys[o] % 2048) + 2048) % 2048; if (i >= MAX) { const f = held[i - MAX]; write(o, i, 3, f.x, f.y, f.z, f.w, f.frame, 0, f.side, f.fire, -f.cover, 0.05, 0.05, 0.05, false); continue; }
      const s = S[i], K = books[s.book], u = s.age / s.span, w = widthOf(s, K), d = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z), out = Math.min(1, (1 - u) / 0.42), soft = s.book === 2 ? Math.min(1, s.age / s.ease) : 1; write(o, i, s.book, s.x, s.y, s.z, w, frameOf(s, K), s.roll, s.side, s.fire * (s.book === 2 ? (1 - u) ** 7 : 1), s.cover * soft * out * out * (3 - 2 * out) * Math.min(1, Math.max(0, d / (w * 0.35) - 0.25)), s.r, s.g, s.b, s.book === 2, s.low); }   // one you fly into thins out before it fills the picture
    g.instanceCount = n; mesh.visible = n > 0; flames = 0; for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = n > 0; } }
  return { puff, flame, update, clear() { for (const s of S) s.on = false; high = next = flames = 0; }, get count() { return g.instanceCount; } };
}
const WHITE = [1, 1, 1];
