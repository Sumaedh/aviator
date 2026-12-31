// What happens to a frame after the world has been drawn, cheapest route first: clouds and contact shade are worked out on a small picture and laid over the
// full one along its edges, bloom and sun shafts come from smaller pictures still, and one last pass is the lens. When the world is drawn below the
// screen's own size, the finished picture is enlarged along its edges (AMD FidelityFX Super Resolution 1, EASU, MIT licence), so a slow computer sees nearly what a fast one does.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', V2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) });
export const MOVERS = 6;   // aircraft near the camera whose own motion the motion blur knows

// What glows, smokes or falls is drawn after the clouds have been laid over the picture (layer 2): it leaves no depth, so drawn with the rest it would be painted over wherever cloud lies behind it.
// Each such material asks the finished depth how far the solid world is, fades out softly where it meets it (`soft`, metres), and is veiled by as much cloud as lies in front.
const LATE = { lDepth: { value: null }, lCloud: { value: null }, lDist: { value: null }, lNF: { value: new THREE.Vector4() }, lD: { value: 4 } };   // lNF: near, far, cockpit on, and 1 while the late pass runs
// half: thick smoke, drawn by the screenful one puff over another, goes into a picture of their own of half the width and height (layer 3), which is then laid over the world. Flames have edges that show, and stay full size.
const PUFFS = [];
export function late(o, soft = 0.05, lead = 0, half = false) {   // lead: metres it counts as nearer than it is, for a flame that rises out of the thing that would hide its root
  const m = o.material, whole = m.blending === THREE.CustomBlending, was = m.onBeforeCompile; o.layers.set(half ? 3 : 2); if (half) PUFFS.push(o); o.userData.late = true; if (m.userData.late) return o; m.userData.late = true;
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, LATE); sh.fragmentShader = sh.fragmentShader.replace(/void main\s*\(\s*\)/, 'void inner_()') + `
    uniform sampler2D lDepth, lCloud, lDist; uniform vec4 lNF; uniform float lD;
    void main() { inner_(); if (lNF.w < 0.5) return; ivec2 p = ivec2(gl_FragCoord.xy)${half ? ' * 2' : ''}; float d = 1.0 / gl_FragCoord.w, z = texelFetch(lDepth, p, 0).x; z = z >= 0.9999999 ? 1e9 : z < 0.0202 && lNF.z > 0.0 ? 0.5 : lNF.x * lNF.y / (lNF.y - z * (lNF.y - lNF.x));
      vec2 g = texelFetch(lDist, min(p / int(lD), textureSize(lDist, 0) - 1), 0).rg; float k = smoothstep(0.0, min(${soft.toFixed(3)}, d * 0.1), z - d + ${lead.toFixed(3)}) * mix(1.0, texture2D(lCloud, (vec2(p) + 0.5) / vec2(textureSize(lDepth, 0))).a, smoothstep(g.y, max(g.x, g.y + 300.0), d));
      ${whole ? 'gl_FragColor *= k;' : 'gl_FragColor.a *= k;'} }`; };
  m.customProgramCacheKey = () => 'late' + soft + lead + whole + half; return o;
}
// The half-size smoke over the full-size world: each pixel takes the neighbours that stand as far away as it does, so no edge of an aircraft or a wall is eaten into.
const blanket = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tPuff: { value: null }, lDepth: LATE.lDepth, lNF: LATE.lNF }, transparent: true, depthTest: false, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tPuff, lDepth; uniform vec4 lNF; float far_(ivec2 p) { float z = texelFetch(lDepth, p, 0).x; return z >= 0.9999999 ? 1e6 : z < 0.0202 && lNF.z > 0.0 ? 0.5 : lNF.x * lNF.y / (lNF.y - z * (lNF.y - lNF.x)); }
    void main() { ivec2 P = ivec2(gl_FragCoord.xy), H = textureSize(tPuff, 0); vec4 s = texture2D(tPuff, gl_FragCoord.xy * 0.5 / vec2(H)); if (max(s.a, max(s.r, s.g)) < 0.003) discard;
      vec2 h = gl_FragCoord.xy * 0.5 - 0.5, f = fract(h); ivec2 b = ivec2(floor(h)); float z = far_(P), sum = 0.0; s = vec4(0.0);
      for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), H - 1); float y = far_(q * 2), w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) / (0.02 + abs(z - y) / max(z, y)) + 1e-5; s += texelFetch(tPuff, q, 0) * w; sum += w; }
      gl_FragColor = s / sum; }` }));
blanket.frustumCulled = false; blanket.renderOrder = 2.5; blanket.visible = false; blanket.layers.set(2);

// Two kinds of cellular noise and one smooth one in a block that repeats in every direction: r billowy cloud shape, g b a ever finer wisps. Made once, at start-up.
export function cloudVolume(n = 64) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = new Uint8Array(n * n * n * 4);
  const cells = f => { const p = new Float32Array(f * f * f * 3).map(rnd); return (x, y, z) => { x *= f; y *= f; z *= f; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9;   // distance to the nearest of a set of scattered points
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = (((k + c + f) % f * f + (j + b + f) % f) * f + (i + a + f) % f) * 3, dx = i + a + p[o] - x, dy = j + b + p[o + 1] - y, dz = k + c + p[o + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
    return Math.max(0, 1 - Math.sqrt(m)); }; };
  const lattice = f => { const p = new Float32Array(f * f * f).map(rnd), at = (i, j, k) => p[((k % f) * f + j % f) * f + i % f], s = t => t * t * (3 - 2 * t); return (x, y, z) => { x *= f; y *= f; z *= f; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s(x - i), v = s(y - j), w = s(z - k), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(at(i, j, k), at(i + 1, j, k), u), L(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), L(L(at(i, j, k + 1), at(i + 1, j, k + 1), u), L(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); }; };
  const w4 = cells(4), w8 = cells(8), w14 = cells(14), w20 = cells(20), s4 = lattice(4), s8 = lattice(8), s16 = lattice(16);
  for (let k = 0, o = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const x = i / n, y = j / n, z = k / n, a = w4(x, y, z), b = w8(x, y, z), c = w14(x, y, z), d = w20(x, y, z);
    const smooth = s4(x, y, z) * 0.55 + s8(x, y, z) * 0.3 + s16(x, y, z) * 0.15, bill = a * 0.6 + b * 0.3 + c * 0.1; out[o] = 255 * Math.min(1, Math.max(0, bill * 0.62 + smooth * 0.5)); out[o + 1] = 255 * b; out[o + 2] = 255 * c; out[o + 3] = 255 * d; }
  const t = new THREE.Data3DTexture(out, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

const DEPTH = `uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF, uSize; uniform float uD;   // uProj: how wide the view is and where its middle lies; uNF: near and far; uD: full pixels to one small one
float zAt(ivec2 p) { float z = texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).x; return z >= 0.9999999 ? 1e9 : z < 0.0202 && uPit > 0.0 ? 0.5 : uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }   // metres along the view; the cockpit, squeezed into the front of the range, counts as half a metre
vec2 spot(ivec2 P) { return (vec2(P) + 0.5) * uD * 0.5; }   // clouds are gathered on a grid twice as fine as the one they are marched on: where one of its points lies in the full picture
vec3 ray(vec2 uv) { return vec3((uv * 2.0 - 1.0 + uProj.zw) * uProj.xy, -1.0); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n`.replace('uniform float uD;', 'uniform float uD, uPit;');

const CLOUD = air => `layout(location = 1) out vec4 oDist; varying vec2 vUv; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform float uFrame, uMistK; uniform int uSteps; uniform ivec2 uOff; uniform sampler2D uMist;
#define cameraPosition uCamPos
${air}${DEPTH}const float MIST_HI = 1020.0;
void main() {
  oDist = vec4(0.0); gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  // each frame marches a different one of the four finer points
  vec2 at = spot(ivec2(gl_FragCoord.xy) * 2 + uOff); vec3 rv = ray(at / uSize); float len = length(rv), far = zAt(ivec2(at)) * len; vec3 rd = mat3(uCamWorld) * rv / len;
  float ta = (CLOUD_LO - cameraPosition.y) / rd.y, tb = (CLOUD_HI - cameraPosition.y) / rd.y, t0 = max(ta, tb) < 0.0 ? 6e4 : clamp(min(ta, tb), 0.0, 6e4);
  if (far < 400.0 && far < t0) far = 1e9;   // clouds are worked out behind an aircraft too, so its outline has cloud to stand against: LAY keeps them off it
  float t1 = min(min(max(ta, tb), far), 60000.0);
  bool sky = abs(rd.y) > 1e-5 && t1 > t0; oDist.gb = vec2(t0, far > 1e8 ? 0.0 : far < 400.0 ? 2.0 : 1.0);   // kept in range: a distance too great for a half float is stored as not-a-number on some graphics, and LAY then drew far cloud as a pale line over whatever stood near
  float span = max(min(t1 - t0, 26000.0), 0.0), T = 1.0, tm = 0.0, N = float(uSteps), j = fract(ign(gl_FragCoord.xy * 2.0 + vec2(uOff)) + uFrame * 0.61803), mu = dot(rd, uSunDir); vec3 acc = vec3(0.0);
  float hg = 0.35 * 0.64 / pow(1.36 - 1.2 * mu, 1.5) + 0.65 * 0.96 / pow(1.04 + 0.4 * mu, 1.5), t = t0 + span * j * j / (N * N), in_ = 0.0, seen = t0;   // light goes mostly forward through a cloud: bright rims toward the sun
  if (sky) for (int i = 0; i < 64; i++) {   // long strides through clear air, longer the further off; where one meets cloud it is taken back and walked in short steps, so the cloud's face is found where it is and not somewhere in the last kilometre
    if (i >= uSteps * 5 / 2 || T < 0.02 || t > t0 + span) break;
    vec3 p = cameraPosition + rd * t; float s = span / (N * N) + 2.0 / N * sqrt(span * (t - t0));
    if (in_ < 0.5) { if (cloudAt(p, 0.0) > 0.0) { t = max(t - s, seen); in_ = 6.0; } else t += s; continue; }
    float dt = max(s * 0.2, 45.0), d = cloudAt(p, t < 16000.0 ? 1.0 : 0.0); seen = t += dt;
    if (d > 0.004) { in_ = 4.0;
      float h = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO), od = cloudAt(p + uSunDir * 110.0, 0.0) * 1.3 + cloudAt(p + uSunDir * 420.0, 0.0) * 3.4, low = 1.0 - 0.7 * smoothstep(0.05, 0.4, h);
      vec2 lq = p.xz + uDrift + uTime * vec2(11.0, 5.0); float lid = textureLod(uVol, vec3(lq * 0.00013, 0.62), 0.0).r * 0.55 + textureLod(uVol, vec3(lq * 0.0007, p.y * 0.0005 + 0.17), 0.0).r * 0.45 + (textureLod(uVol, vec3(lq * 0.0034, p.y * 0.003 + 0.44), 0.0).r - 0.45) * 0.4;   // how much cloud lies overhead: the underside of a big cloud is light and dark in patches, not one grey
      float light = exp(-od * 1.5) * 0.75 + exp(-od * 0.38) * 0.32, powder = 1.0 - 0.55 * exp(-d * 5.0) * (1.0 - max(mu, 0.0));   // once straight through, once after bouncing about inside
      vec3 c = uSunCol * light * powder * (0.35 + 0.65 * hg) * 1.25 + mix(uHaze * 0.5, uZenith * 0.95 + uHaze * 0.3, h) * (0.55 + 0.45 * h) * (0.6 + 0.6 * exp(-od * 0.6)) * mix(1.0, mix(1.75, 0.35, smoothstep(0.22, 0.66, lid)), low);
      float a = 1.0 - exp(-d * dt * 0.0085); acc += T * a * c; tm += T * a * (t - dt); T *= 1.0 - a;
    } else in_ -= 1.0;
  }
  float w = 1.0 - T; if (w > 0.001) { tm /= w; acc = applyAir(acc / w, cameraPosition + rd * tm) * w; } else tm = sky ? t0 + span * 0.3 : min(far, 60000.0);
  if (uMistK > 0.0) {   // mist: cold air that has run down into the valleys and lies there, level on top, thin at its edges (uMist: how high it reaches at each place)
    float ma = (MIST_HI - cameraPosition.y) / rd.y, mb = (-5.0 - cameraPosition.y) / rd.y, m0 = max(min(ma, mb), 400.0), m1 = min(min(max(ma, mb), far), 24000.0);
    if (m1 > m0 && abs(rd.y) > 1e-5) { float ms = min(m1 - m0, 12000.0), Tm = 1.0, mt = 0.0; vec3 mc = vec3(0.0);
      bool down = rd.y < 0.0; if (down) m0 = m1 - ms;   // looked at from above it lies at the far end of the ray: the short steps go there
      for (int k = 0; k < 10; k++) { int i = down ? 9 - k : k; float fa = (float(i) + j) * 0.1, fb = fa + 0.1, t = down ? m1 - ms * fa * fa : m0 + ms * fa * fa, dt = ms * (fb * fb - fa * fa); vec3 p = cameraPosition + rd * t; float top = texture2D(uMist, (p.xz - uShadeBox.xy) * uShadeBox.zw).r; if (p.y > top + 70.0) continue;
        vec3 q = p + vec3(uTime * 2.0, 0.0, uTime); float n = vol(q * vec3(0.00021, 0.0006, 0.00021)) * 0.6 + textureLod(uVol, q * vec3(0.0011, 0.0021, 0.0011), 0.0).r * 0.4, d = uMistK * smoothstep(-40.0, 60.0, top - p.y + (n - 0.5) * 190.0);
        float a = 1.0 - exp(-d * dt * 0.0011); mc += Tm * a * (uSunCol * sunlit(p) * (0.2 + 0.32 * hg) + uZenith * 0.75 + uHaze * 0.4); mt += Tm * a * t; Tm *= 1.0 - a; if (Tm < 0.03) break; }
      float mw = 1.0 - Tm; if (mw > 0.002) { mt /= mw; mc = applyAir(mc / mw, cameraPosition + rd * mt) * mw; oDist.g = min(oDist.g, 400.0);
        if (cameraPosition.y < CLOUD_LO) acc = mc + Tm * acc; else acc += T * mc; T *= Tm; tm = (tm * w + mt * mw) / (w + mw); } } }
  gl_FragColor = vec4(acc, T); oDist = vec4(clamp(tm, 0.0, 60000.0), oDist.g, oDist.b, 0.0);
}`;
// This frame's rough clouds are laid into the ones already gathered, each moved to where it was a frame ago: a few frames together are as smooth as four times the work.
// One point in four is new each frame and counts for most of what is shown there; the other three stand where the last frames left them.
const GATHER = `varying vec2 vUv; uniform sampler2D tNow, tDist, tOld; uniform mat4 uBack; uniform float uKeep; uniform ivec2 uOff;\n${DEPTH}
void main() {
  ivec2 P = ivec2(gl_FragCoord.xy), top = textureSize(tNow, 0) - 1, p = min(P >> 1, top); vec2 at = spot(P); float z = zAt(ivec2(at)), kind = z > 1e8 ? 0.0 : z >= 400.0 ? 1.0 : texelFetch(tDist, p, 0).g >= z ? 0.0 : 2.0, W = 0.0, t = texelFetch(tDist, p, 0).r; vec4 lo = vec4(1e9), hi = vec4(-1e9), sum = vec4(0.0);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 o = clamp(p + ivec2(x, y), ivec2(0), top); vec4 d = texelFetch(tDist, o, 0), n = texelFetch(tNow, o, 0); if (abs(d.b - kind) > 0.5 && (n.a > 0.1 || d.r > z * 0.95)) continue;   // open sky is not mixed with the land in front of it, or a ridge wears a pale rim; a cloud that hides both is one cloud
    vec2 e = max(2.3 - abs(vec2(P - (p + ivec2(x, y)) * 2 - uOff)), 0.0); float k = e.x * e.y + 1e-4; lo = min(lo, n); hi = max(hi, n); sum += n * k; W += k; }
  vec4 c = kind > 1.5 ? vec4(0.0, 0.0, 0.0, 1.0) : texelFetch(tNow, p, 0); if (W == 0.0) { lo = hi = sum = c; W = 1.0; } sum /= W; bool mine = (P & 1) == uOff && abs(texelFetch(tDist, p, 0).b - kind) < 0.5;
  vec3 rv = normalize(ray(at / uSize)); vec4 q = uBack * vec4(rv * max(t, 200.0), 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5; float ok = uKeep * step(0.0, q.w) * step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5); uv = uv * uSize / (uD * 0.5) / vec2(textureSize(tOld, 0));
  vec4 r = (hi - lo) * 0.25; gl_FragColor = mix(mine ? mix(c, sum, 0.35) : sum, clamp(texture2D(tOld, uv), lo - r, hi + r), ok * (mine ? 0.72 : 0.96));
}`;
// Contact shade: how much of the sky nearby surfaces hide from each spot: under a wing, in a wheel well, where a hangar meets the ground. Never black: light bounces into every corner.
const SHADE = `varying vec2 vUv;\n${DEPTH}
vec3 at(ivec2 p) { return ray((vec2(p) + 0.5) / uSize) * zAt(p); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * int(uD) + int(uD) / 2; float z = zAt(p); gl_FragColor = vec4(1.0); if (z > 1400.0) return;
  vec3 c = ray((vec2(p) + 0.5) / uSize) * z, l = c - at(p - ivec2(2, 0)), r = at(p + ivec2(2, 0)) - c, d = c - at(p - ivec2(0, 2)), u = at(p + ivec2(0, 2)) - c;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));                                       // the surface's facing, from the side of each edge that belongs to it
  float R = z < 1.0 ? 0.12 : clamp(z * 0.05, 0.9, 14.0), px = min(R / (z * uProj.y * 2.0) * uSize.y, uSize.y * 0.12), a0 = ign(gl_FragCoord.xy) * 6.2832, s = 0.0;   // reach grows with distance, so far hangars and trees are shaded too
  if (px < 1.5) return;
  for (int i = 0; i < 9; i++) { float k = (float(i) + 0.6) / 9.0, a = a0 + float(i) * 2.4; vec3 v = at(p + ivec2(vec2(cos(a), sin(a)) * px * k)) - c; float vv = dot(v, v); s += max(dot(v, n) - 0.004 * z - 0.02 * R, 0.0) / (vv + 0.02 * R * R) * R * max(0.0, 1.0 - vv / (R * R)); }
  gl_FragColor = vec4(mix(max(0.38, 1.0 - s * 0.3), 1.0, smoothstep(700.0, 1400.0, z)));
}`;
const SOFTEN = `varying vec2 vUv; uniform sampler2D tNow;\n${DEPTH}
void main() { ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tNow, 0) - 1; int D = int(uD); float z = zAt(p * D + D / 2), s = 0.0, w = 0.0;
  if (z > 1400.0) { gl_FragColor = vec4(1.0); return; }
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { ivec2 q = clamp(p + ivec2(x, y), ivec2(0), top); float k = max(0.0, 1.0 - abs(zAt(q * D + D / 2) - z) / (0.03 * z + 0.05)) + 1e-4; s += texelFetch(tNow, q, 0).r * k; w += k; } gl_FragColor = vec4(s / w); }`;
// Lay clouds and shade over the full picture. Each full pixel listens to those of its four small neighbours that lie at its own distance, so no cloud leaks round a wing.
const LAY = `varying vec2 vUv; uniform sampler2D tDiffuse, tCloud, tShade, tDist;\n${DEPTH}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tCloud, 0) - 1, small = textureSize(tDist, 0) - 1; int D = int(uD); vec4 px = texelFetch(tDiffuse, p, 0); vec3 col = px.rgb; float z = zAt(p), W = 0.0, V = 0.0, ao = 0.0; vec4 cl = vec4(0.0);
  bool before = z < 400.0 && texelFetch(tDist, clamp(p / D, ivec2(0), small), 0).g >= z;                         // in front of all cloud
  if (!before) { vec2 f = gl_FragCoord.xy / (uD * 0.5) - 0.5, b = floor(f), k = f - b;
    for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(ivec2(b) + o, ivec2(0), top); vec4 n = texelFetch(tCloud, q, 0); float zq = zAt(ivec2(spot(q))), zc = zq < 400.0 && texelFetch(tDist, min(q >> 1, small), 0).g >= zq ? 1e9 : zq, v = ((o.x == 1 ? k.x : 1.0 - k.x) * (o.y == 1 ? k.y : 1.0 - k.y) + 0.001) / (0.02 + (n.a < 0.1 && (zc > 1e8) != (z > 1e8) && texelFetch(tDist, min(q >> 1, small), 0).r < z * 0.95 ? 0.0 : abs(zc - z) / min(zc, z))); cl += n * v; V += v; }
    if (V < 0.5) for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; ivec2 q = clamp(ivec2(round(f + 3.0 * vec2(cos(a), sin(a)))), ivec2(0), top); float zq = zAt(ivec2(spot(q))), zc = zq < 400.0 && texelFetch(tDist, min(q >> 1, small), 0).g >= zq ? 1e9 : zq, v = 0.2 / (0.02 + abs(zc - z) / min(zc, z)); cl += texelFetch(tCloud, q, 0) * v; V += v; } }   // none of the four lies at this distance: ask further round
  if (z < 1400.0) { vec2 f = (gl_FragCoord.xy - 0.5 - floor(uD * 0.5)) / uD, b = floor(f), k = f - b; for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(ivec2(b) + o, ivec2(0), small); float zq = zAt(q * D + D / 2), w = ((o.x == 1 ? k.x : 1.0 - k.x) * (o.y == 1 ? k.y : 1.0 - k.y) + 0.001) / (0.02 + abs(zq - z) / min(zq, z)); ao += texelFetch(tShade, q, 0).r * w; W += w; } } else ao = W = 1.0;
  cl = before || (z < 1e8 && V < 0.5) ? vec4(0.0, 0.0, 0.0, 1.0) : cl / V; ao /= W; float lum = dot(col, vec3(0.3, 0.6, 0.1)); ao = mix(ao, 1.0, 0.35 * smoothstep(0.6, 2.5, lum));                              // direct sunlight fills a corner that skylight does not reach
  if (px.a > 0.01 && px.a < 0.99) {   // an edge against the sky, part something and part sky (the sky alone writes no alpha): each part gets the cloud that lies in front of it
    vec3 S = vec3(-1.0); vec4 C = vec4(0.0); float n = z;
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; ivec2 q = clamp(p + ivec2(round(vec2(cos(a), sin(a)) * 2.0)), ivec2(0), ivec2(uSize) - 1); float zq = zAt(q); n = min(n, zq); if (zq < 1e8 || S.r >= 0.0) continue; vec4 s = texelFetch(tDiffuse, q, 0); if (s.a > 0.01) continue; S = s.rgb; C = texelFetch(tCloud, clamp(ivec2((vec2(q) + 0.5) / (uD * 0.5)), ivec2(0), top), 0); }
    if (S.r >= 0.0) { vec3 part = max(col - (1.0 - px.a) * S, 0.0); if (n > 400.0) part = part * C.a + px.a * C.rgb; gl_FragColor = vec4(min(part + (1.0 - px.a) * (S * C.a + C.rgb), 60000.0), 1.0); return; } }
  gl_FragColor = vec4(min(col * ao * cl.a + cl.rgb, 60000.0), 1.0);
}`;
const DOWN = `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uFirst;
vec3 s(float x, float y) { vec3 c = min(max(texture2D(tDiffuse, vUv + vec2(x, y) * uPx).rgb, 0.0), 6e4); if (uFirst > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uFirst, 0.0) / max(l, 1e-4); c /= 1.0 + 0.08 * l; } return c; }   // only what is brighter than white glows; one blinding pixel must not flicker the whole glow
void main() { gl_FragColor = vec4((s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 0.25, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tDiffuse, tSharp; uniform vec2 uPx; uniform float uMix;
vec3 s(float x, float y) { return texture2D(tDiffuse, vUv + vec2(x, y) * uPx).rgb; }
void main() { gl_FragColor = vec4(texture2D(tSharp, vUv).rgb + uMix * ((s(-1.0, 0.0) + s(1.0, 0.0) + s(0.0, -1.0) + s(0.0, 1.0)) * 2.0 + s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) / 12.0, 1.0); }`;
const SHAFT = `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uSunUv; uniform float uAspect, uExposure;
void main() { vec3 s = vec3(0.0); vec2 to = uSunUv - vUv; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));   // the bright sky round the sun smeared outward along its rays: clouds and ridges throw beams through the haze
  for (int i = 0; i < 16; i++) { float t = (float(i) + j) / 16.0; vec2 p = vUv + to * t * 0.92; vec3 c = texture2D(tDiffuse, p).rgb * uExposure; s += max(c / (c + 0.6) - 0.62, 0.0) * (1.0 - t * 0.6) * smoothstep(0.8, 0.0, length((p - uSunUv) * vec2(uAspect, 1.0))); }
  gl_FragColor = vec4(s / 16.0, 1.0); }`;
const ENLARGE = `uniform sampler2D tDiffuse; uniform vec2 uIn, uOut; uniform float uGrain, uT;
void tap(inout vec3 C, inout float W, vec2 o, vec2 d, vec2 l, float lob, float clp, vec3 c) { vec2 v = vec2(dot(o, d), dot(o, vec2(-d.y, d.x))) * l; float d2 = min(dot(v, v), clp), b = 0.4 * d2 - 1.0, a = lob * d2 - 1.0; b *= b; a *= a; b = 1.5625 * b - 0.5625; C += c * b * a; W += b * a; }
void edge(inout vec2 d, inout float n, float w, float a, float b, float c, float e, float f) { float x = e - b, y = f - a, lx = clamp(abs(x) / max(max(abs(e - c), abs(c - b)), 1e-5), 0.0, 1.0), ly = clamp(abs(y) / max(max(abs(f - c), abs(c - a)), 1e-5), 0.0, 1.0); d += vec2(x, y) * w; n += (lx * lx + ly * ly) * w; }
vec3 F(ivec2 p) { return texelFetch(tDiffuse, clamp(p, ivec2(0), ivec2(uIn) - 1), 0).rgb; } float L(vec3 c) { return c.g + 0.5 * (c.r + c.b); }
void main() {
  vec2 pp = gl_FragCoord.xy * uIn / uOut - 0.5, fp = floor(pp); pp -= fp; ivec2 q = ivec2(fp);
  vec3 f = F(q), g = F(q + ivec2(1, 0)), j = F(q + ivec2(0, 1)), k = F(q + ivec2(1, 1)), lo_ = min(min(f, g), min(j, k)), hi_ = max(max(f, g), max(j, k)), gap = hi_ - lo_; float grit = (fract(sin(dot(gl_FragCoord.xy + uT * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain;
  if (max(gap.r, max(gap.g, gap.b)) < 0.008) { gl_FragColor = vec4(mix(mix(f, g, pp.x), mix(j, k, pp.x), pp.y) + grit, 1.0); return; }   // clear sky and haze have no edge to keep
  vec3 b = F(q + ivec2(0, -1)), c = F(q + ivec2(1, -1)), e = F(q + ivec2(-1, 0)), h = F(q + ivec2(2, 0)), i = F(q + ivec2(-1, 1)), l = F(q + ivec2(2, 1)), n = F(q + ivec2(0, 2)), o = F(q + ivec2(1, 2));
  float lb = L(b), lc = L(c), le = L(e), lf = L(f), lg = L(g), lh = L(h), li = L(i), lj = L(j), lk = L(k), ll = L(l), ln = L(n), lo = L(o); vec2 d = vec2(0.0); float len = 0.0;
  edge(d, len, (1.0 - pp.x) * (1.0 - pp.y), lb, le, lf, lg, lj); edge(d, len, pp.x * (1.0 - pp.y), lc, lf, lg, lh, lk); edge(d, len, (1.0 - pp.x) * pp.y, lf, li, lj, lk, ln); edge(d, len, pp.x * pp.y, lg, lj, lk, ll, lo);
  float r = dot(d, d); d = r < 3e-5 ? vec2(1.0, 0.0) : d / sqrt(r); len *= 0.5; len *= len; float st = 1.0 / max(abs(d.x), abs(d.y)), lob = 0.5 - 0.29 * len, clp = 1.0 / lob, W = 0.0; vec2 l2 = vec2(1.0 + (st - 1.0) * len, 1.0 - 0.5 * len); vec3 C = vec3(0.0);
  tap(C, W, vec2(0.0, -1.0) - pp, d, l2, lob, clp, b); tap(C, W, vec2(1.0, -1.0) - pp, d, l2, lob, clp, c); tap(C, W, vec2(-1.0, 1.0) - pp, d, l2, lob, clp, i); tap(C, W, vec2(0.0, 1.0) - pp, d, l2, lob, clp, j); tap(C, W, -pp, d, l2, lob, clp, f); tap(C, W, vec2(-1.0, 0.0) - pp, d, l2, lob, clp, e);
  tap(C, W, vec2(1.0, 1.0) - pp, d, l2, lob, clp, k); tap(C, W, vec2(2.0, 1.0) - pp, d, l2, lob, clp, l); tap(C, W, vec2(2.0, 0.0) - pp, d, l2, lob, clp, h); tap(C, W, vec2(1.0, 0.0) - pp, d, l2, lob, clp, g); tap(C, W, vec2(1.0, 2.0) - pp, d, l2, lob, clp, o); tap(C, W, vec2(0.0, 2.0) - pp, d, l2, lob, clp, n);
  gl_FragColor = vec4(clamp(C / W, lo_, hi_) + grit, 1.0);
}`;

/** air: the shared air uniforms, airGlsl: their shader text, lensFrag and lensU: the last pass, pit: the cockpit's camera and the hooks round its draw. */
export function createPost(renderer, scene, camera, { AIR, airGlsl, lensFrag, lensU, pit }) {
  const HALF = { type: THREE.HalfFloatType, depthBuffer: false }, rt = (o = HALF) => new THREE.WebGLRenderTarget(4, 4, o), quad = new FullScreenQuad(), size = new THREE.Vector2(), sizeOut = new THREE.Vector2();
  const D = { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uNF: V2(), uSize: { value: size }, uD: { value: 2 }, uPit: { value: 0 } };
  const pass = (frag, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false });
  let world, samples = 4; const lit = rt(), now = new THREE.WebGLRenderTarget(4, 4, { ...HALF, count: 2 }), old = [rt(), rt()], shade = [rt({ depthBuffer: false }), rt({ depthBuffer: false })], down = [0, 1, 2, 3, 4].map(() => rt()), up = [0, 1, 2, 3].map(() => rt()), beam = rt(), flat = rt({ depthBuffer: false }), puff = rt(); scene.add(blanket); blanket.material.uniforms.tPuff.value = puff.texture;
  for (const t of [...now.textures, ...shade.map(t => t.texture)]) t.minFilter = t.magFilter = THREE.NearestFilter;
  const cloudU = { ...AIR, ...D, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uFrame: { value: 0 }, uSteps: { value: 24 }, uOff: { value: new THREE.Vector2() }, uMist: { value: null }, uMistK: { value: 0 } }, back = { value: new THREE.Matrix4() }, keep = { value: 0 };
  const M = { cloud: pass(CLOUD(airGlsl), cloudU), gather: pass(GATHER, { ...D, tNow: { value: now.textures[0] }, tDist: { value: now.textures[1] }, tOld: { value: null }, uBack: back, uKeep: keep, uOff: cloudU.uOff }), shade: pass(SHADE, D), soften: pass(SOFTEN, { ...D, tNow: { value: shade[0].texture } }),
    lay: pass(LAY, { ...D, tDiffuse: { value: null }, tCloud: { value: null }, tShade: { value: shade[1].texture }, tDist: { value: now.textures[1] } }), down: pass(DOWN, { tDiffuse: { value: null }, uPx: V2(), uFirst: { value: 0 } }), up: pass(UP, { tDiffuse: { value: null }, tSharp: { value: null }, uPx: V2(), uMix: { value: 1 } }),
    copy: pass(`varying vec2 vUv; uniform sampler2D tDiffuse; void main() { gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0); }`, { tDiffuse: { value: null } }), shaft: pass(SHAFT, { tDiffuse: { value: lit.texture }, uSunUv: lensU.uSunUv, uAspect: lensU.uAspect, uExposure: lensU.uExposure }), enlarge: pass(ENLARGE, { tDiffuse: { value: flat.texture }, uIn: { value: size }, uOut: { value: sizeOut }, uGrain: { value: 0 }, uT: lensU.uT }) };
  Object.assign(lensU, D, { tDiffuse: { value: lit.texture }, tBloom: { value: null }, tBeam: { value: beam.texture }, uBack: back, uMov: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uMovD: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, uMovG: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4(0, 1, 0, 1e9)) } });
  M.lens = pass(lensFrag.replace('//DEPTH', DEPTH + `uniform sampler2D tBloom, tBeam; uniform mat4 uBack; uniform vec4 uMov[${MOVERS}], uMovD[${MOVERS}], uMovG[${MOVERS}];`), lensU);
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };
  const was = new THREE.Color(), wasVP = new THREE.Matrix4(), wasPos = new THREE.Vector3(), wasDir = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), tag = new Map(), near = []; let flip = 0, frame = 0, fresh = true, shafts = false, plain = false;
  function movers(list, dt) {   // where each nearby aircraft was a frame ago: it is blurred by its own motion across the picture, and one that flies along with the camera stays sharp
    near.length = 0; for (const m of list) { const r = m.r; m.d = m.pos.distanceTo(camera.position) - r; if (m.d < 4000) near.push(m); } near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < MOVERS; i++) { const m = near[i], a = lensU.uMov.value[i]; if (!m) { a.w = -1; continue; } const b = lensU.uMovD.value[i], was = tag.get(m.key); v.copy(m.pos).applyMatrix4(camera.matrixWorldInverse); a.set(v.x, v.y, v.z, m.r);
      if (was && was.distanceToSquared(m.pos) < 1e4) b.set(was.x - m.pos.x, was.y - m.pos.y, was.z - m.pos.z, 0); else b.set(0, 0, 0, 0); b.applyMatrix4(wasVP);
      v.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); lensU.uMovG.value[i].set(v.x, v.y, v.z, camera.position.y - m.ground - 0.12); }   // the ground under it stays with the world
    if (tag.size > 64) tag.clear(); for (const m of list) (tag.get(m.key) || tag.set(m.key, new THREE.Vector3()).get(m.key)).copy(m.pos);
  }
  const square = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  let hole0 = [1, 1, 0, 0];   // through a window only the window's part of the world is drawn, with a rim for the blurs
  const only = h => { for (const t of [world, lit, now, ...old, ...shade, puff]) { t.scissorTest = !!h; if (!h) continue; const x = Math.max(0, Math.floor((h[0] - 0.02) * t.width)), y = Math.max(0, Math.floor((h[1] - 0.03) * t.height)); t.scissor.set(x, y, Math.max(1, Math.ceil((h[2] + 0.02) * t.width) - x), Math.max(1, Math.ceil((h[3] + 0.03) * t.height) - y)); } };
  return {
    /** Hands over every pass's program at once, each for the kind of picture it is drawn into. */
    warm() { const flatCam = new THREE.OrthographicCamera(), was = renderer.getRenderTarget(); for (const [k, to] of [...Object.keys(M).map(k => [k, lit]), ['lens', null], ['enlarge', null]]) { square.material = M[k]; renderer.setRenderTarget(to); renderer.compile(square, flatCam); } renderer.setRenderTarget(was); },
    cloudU, get samples() { return samples; },
    setSize(w, h, outW, outH, q, lite) {   // w, h: pixels the world is drawn at; outW, outH: pixels on the screen
      const s = [2, 2, 4, 4][q], d = lite ? 5 : [4, 4, 4, 3][q]; plain = lite;   // measured on Intel graphics: clouds at a half size cost more than everything else together, at a quarter they look the same
      if (!world || s !== samples) { world?.dispose(); samples = s; world = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); M.lay.uniforms.tDiffuse.value = world.texture; D.tDepth.value = world.depthTexture; }
      // three.js gives the depth picture its new size only when the world is next drawn; the sea's mirror reads it before that, which made it again at the old size, and then nothing of the world was drawn at all
      size.set(w, h); sizeOut.set(outW, outH); D.uD.value = d; cloudU.uSteps.value = lite ? 12 : [16, 18, 20, 32][q]; world.setSize(w, h); Object.assign(world.depthTexture.image, { width: w, height: h }); lit.setSize(w, h); puff.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); flat.setSize(w, h); const lw = Math.ceil(w / d), lh = Math.ceil(h / d); for (const t of [now, ...shade]) t.setSize(lw, lh); for (const t of old) t.setSize(lw * 2, lh * 2);
      down.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); up.forEach((t, i) => t.setSize(down[i].width, down[i].height)); beam.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); fresh = true;
    },
    render(dt, list, room, whole) {   // room: a scene of its own that stands over the finished world (home.js), which then shows only through its windows
      const inside = room?.on, hole = inside ? room.sees() : null, blind = inside && !hole; if (hole && !hole.every((x, i) => (i < 2 ? hole0[i] - x : x - hole0[i]) < 0.01)) fresh = true; only(hole); if (hole) hole0 = hole;
      const e = camera.projectionMatrix.elements; D.uProj.value.set(1 / e[0], 1 / e[5], e[8], e[9]); D.uNF.value.set(camera.near, camera.far); D.uPit.value = pit.on ? 1 : 0;
      if (blind) { fresh = true; lensU.uShutter.value = 0; } else {
      renderer.setRenderTarget(world); renderer.clear(); renderer.render(scene, camera); if (pit.on) { renderer.autoClear = false; pit.before(); renderer.render(scene, pit.camera); pit.after(); renderer.autoClear = true; }
      camera.getWorldDirection(dir); if (camera.position.distanceTo(wasPos) > 60 || dir.dot(wasDir) < 0.93) fresh = true;       // a cut to another camera: nothing of the last frame can be used
      if (fresh) wasVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); back.value.multiplyMatrices(wasVP, camera.matrixWorld);
      lensU.uShutter.value = fresh || dt <= 0 ? 0 : Math.min(1, 0.011 / dt); movers(list, dt);                                   // the shutter is open for a ninetieth of a second, whatever the frame rate
      cloudU.uCamWorld.value.copy(camera.matrixWorld); cloudU.uCamPos.value.copy(camera.position); cloudU.uFrame.value = frame = (frame + 1) % 512; cloudU.uOff.value.set([0, 1, 1, 0][frame & 3], [0, 1, 0, 1][frame & 3]); keep.value = fresh ? 0 : 1;
      draw(M.cloud, now); flip ^= 1; M.gather.uniforms.tOld.value = old[flip ^ 1].texture; draw(M.gather, old[flip]); if (!plain || whole) { draw(M.shade, shade[0]); draw(M.soften, shade[1]); } if (plain && (fresh || whole)) { renderer.getClearColor(was); const a = renderer.getClearAlpha(); renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(shade[1]); renderer.clear(); renderer.setClearColor(was, a); }   // Performance: no contact shade
      M.lay.uniforms.tCloud.value = old[flip].texture; draw(M.lay, lit);
      LATE.lDepth.value = world.depthTexture; LATE.lCloud.value = old[flip].texture; LATE.lDist.value = now.textures[1]; LATE.lD.value = D.uD.value; LATE.lNF.value.set(camera.near, camera.far, pit.on ? 1 : 0, 1);
      const mask = camera.layers.mask; renderer.autoClear = renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false;
      if (blanket.visible = PUFFS.some(o => o.visible)) { renderer.getClearColor(was); const a = renderer.getClearAlpha(); renderer.setClearColor(0, 0); camera.layers.set(3); renderer.setRenderTarget(puff); renderer.clear(); renderer.render(scene, camera); renderer.setClearColor(was, a); }
      camera.layers.set(2); renderer.setRenderTarget(lit); renderer.render(scene, camera); blanket.visible = false;
      camera.layers.mask = mask; renderer.autoClear = renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = true; LATE.lNF.value.w = 0;
      }
      only(null); if (inside) { room.scene.background = blind ? null : lit.texture; renderer.setRenderTarget(world); renderer.clear(); renderer.render(room.scene, room.camera); M.copy.uniforms.tDiffuse.value = world.texture; draw(M.copy, lit); lensU.uShutter.value = 0; }
      down.forEach((t, i) => { const u = M.down.uniforms, src = i ? down[i - 1] : lit; u.tDiffuse.value = src.texture; u.uPx.value.set(0.5 / src.width, 0.5 / src.height); u.uFirst.value = i ? 0 : 1; draw(M.down, t); });
      let low = down[4]; for (let i = 3; i >= 0; i--) { const u = M.up.uniforms; u.tDiffuse.value = low.texture; u.tSharp.value = down[i].texture; u.uPx.value.set(1 / low.width, 1 / low.height); u.uMix.value = 0.9; draw(M.up, up[i]); low = up[i]; } lensU.tBloom.value = low.texture;
      if (lensU.uSunVis.value > 0.001 && !plain || whole) { draw(M.shaft, beam); shafts = true; } else if (shafts) { renderer.setRenderTarget(beam); renderer.clear(); shafts = false; }
      const grow = sizeOut.x > size.x, g = lensU.uGrain.value; if (whole && grow) draw(M.lens, null);   /* the way it is drawn at full size: Auto may go there in mid-flight */
      if (grow) { M.enlarge.uniforms.uGrain.value = g; lensU.uGrain.value = 0; draw(M.lens, flat); lensU.uGrain.value = g; draw(M.enlarge, null); } else draw(M.lens, null);
      wasVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); wasPos.copy(camera.position); wasDir.copy(dir); fresh = false;
    }
  };
}
