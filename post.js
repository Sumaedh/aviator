// What happens to a frame after the world has been drawn, cheapest route first: clouds and contact shade are worked out on a small picture and laid over the
// full one along its edges, bloom and sun shafts come from smaller pictures still, then comes the lens. The world is drawn below the screen's own size, and a hair to one side,
// another one each frame: JOIN lays every frame into a picture of the screen's size, each point moved along with whatever it belongs to, so a dozen coarse frames add up to a fine one. SHOW sharpens that and bends it as a lens does.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BLOCK, cloudBlock, LOW } from './cloud.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', V2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) });
export const MOVERS = 6;   // aircraft near the camera whose own motion the motion blur knows

// What glows, smokes or falls is drawn after the clouds have been laid over the picture (layer 2): it leaves no depth, so drawn with the rest it would be painted over wherever cloud lies behind it.
// Each such material asks the finished depth how far the solid world is, fades out softly where it meets it (`soft`, metres), and is veiled by as much cloud as lies in front.
const LATE = { lDepth: { value: null }, lCloud: { value: null }, lDist: { value: null }, lNF: { value: new THREE.Vector4() }, lD: { value: 4 } };   // lNF: near, far, cockpit on, and 1 while the late pass runs
// half: thick smoke, drawn by the screenful one puff over another, goes into a picture of their own of half the width and height (layer 3), which is then laid over the world. Flames have edges that show, and stay full size.
const PUFFS = [], MARKS = [];   // MARKS: what adds to the picture without saying so in its alpha; while the late pass runs it does, and JOIN knows from it where the last frames have nothing to say (a tracer is somewhere else each time). The larger alpha counts, never the sum: from 2 on it would read as a movement (strays() in gfx.js)
export function late(o, soft = 0.05, lead = 0, half = false) {   // lead: metres it counts as nearer than it is, for a flame that rises out of the thing that would hide its root. A material that asks for seen() is told how many metres off the world lies there and stops by itself
  const m = o.material, whole = m.blending === THREE.CustomBlending, was = m.onBeforeCompile; o.layers.set(half ? 3 : 2); if (half) PUFFS.push(o); o.userData.late = true; if (m.userData.late) return o; m.userData.late = true; if (m.blendSrcAlpha === THREE.ZeroFactor) MARKS.push(m);
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, LATE); sh.fragmentShader = sh.fragmentShader.replace(/void main\s*\(\s*\)/, 'void inner_()') + `
    uniform sampler2D lDepth, lCloud, lDist; uniform vec4 lNF; uniform float lD;
    float seen() { if (lNF.w < 0.5) return 1e9; float z = texelFetch(lDepth, ivec2(gl_FragCoord.xy)${half ? ' * 2' : ''}, 0).x; return z >= 0.9999999 ? 1e9 : z < 0.0202 && lNF.z > 0.0 ? 0.5 : lNF.x * lNF.y / (lNF.y - z * (lNF.y - lNF.x)); }
    void main() { inner_(); if (lNF.w < 0.5) return; ivec2 p = ivec2(gl_FragCoord.xy)${half ? ' * 2' : ''}; float d = 1.0 / gl_FragCoord.w, z = seen();
      vec2 g = texelFetch(lDist, min(p / int(lD), textureSize(lDist, 0) - 1), 0).rg; float k = smoothstep(0.0, min(${soft.toFixed(3)}, d * 0.1), z - d + ${lead.toFixed(3)}) * mix(1.0, texture2D(lCloud, (vec2(p) + 0.5) / vec2(textureSize(lDepth, 0))).a, smoothstep(g.y, max(g.x, g.y + 300.0), d));
      ${whole ? 'gl_FragColor *= k;' : 'gl_FragColor.a *= k;'}${whole && m.blendDst === THREE.OneFactor ? ' gl_FragColor.a = min(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 1.0);' : ''} }`; };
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
/** That smoke, for whatever shines far off and is drawn after it (lamps): uPuff is 1 while there is any. */
export const VEIL = { tPuff: blanket.material.uniforms.tPuff, uPuff: { value: 0 } };
MARKS.push(blanket.material); blanket.frustumCulled = false; blanket.renderOrder = 2.5; blanket.visible = false; blanket.layers.set(2);

/** The clouds' block of noise (cloud.js) as a texture, blank until `made` keeps its promise: it takes a laptop two seconds, so another core does it. */
export function cloudVolume(n = 64) {
  const t = new THREE.Data3DTexture(null, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  const fill = out => { t.image.data = BLOCK.data = out; t.needsUpdate = true; };
  t.made = new Promise((ok, no) => { const src = URL.createObjectURL(new Blob([`${cloudBlock}\npostMessage(cloudBlock(${n}));`])), w = new Worker(src); w.onmessage = e => { w.terminate(); URL.revokeObjectURL(src); ok(e.data); }; w.onerror = no; }).catch(() => cloudBlock(n)).then(fill); return t;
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
  float span = max(min(t1 - t0, 26000.0), 0.0), T = 1.0, tm = 0.0, N = float(uSteps), j = fract(fract(dot(gl_FragCoord.xy * 2.0 + vec2(uOff), vec2(0.664, 0.792))) + floor(uFrame * 0.25) * 0.633), mu = dot(rd, uSunDir); vec3 acc = vec3(0.0);
  float hg = 0.35 * 0.64 / pow(1.36 - 1.2 * mu, 1.5) + 0.65 * 0.96 / pow(1.04 + 0.4 * mu, 1.5), t = t0 + span * j * j / (N * N), in_ = 0.0, seen = t0;   // light goes mostly forward through a cloud: bright rims toward the sun
  if (sky) for (int i = 0; i < 64; i++) {   // long strides through clear air, longer the further off; where one meets cloud it is taken back and walked in short steps, so the cloud's face is found where it is and not somewhere in the last kilometre
    if (i >= uSteps * 5 / 2 || T < 0.02 || t > t0 + span) break;
    vec3 p = cameraPosition + rd * t; float s = span / (N * N) + 2.0 / N * sqrt(span * (t - t0));
    if (in_ < 0.5) { float e = cloudAt(p, -1.0); if (e > 0.08) { t = max(t - s, seen); in_ = 6.0; } else t += e > -0.3 ? s * 0.4 : s; continue; }   // near cloud the strides are shorter: a small one was met by one ray and stepped over by the next, and came out as bars and dots
    float close = 1.0 - smoothstep(500.0, 4000.0, t), dt = max(s * 0.2, in_ == 4.0 ? 45.0 - 23.0 * close : 45.0), d = cloudAt(p, t < 16000.0 ? 1.0 + close : 0.0), knob = knob_; seen = t += dt;
    if (d > 0.004) { in_ = 4.0;   // the heaviest clouds reach the floor of the layer: they thin out over its last 90 m, or from close below they end in a straight, stepped line
      float h = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO); d *= smoothstep(0.0, 0.045, h); float od = cloudAt(p + uSunDir * (110.0 - 60.0 * close), t < 9000.0 ? 1.0 + close : 0.0) * 1.3 + cloudAt(p + uSunDir * 420.0, 0.0) * 3.4, low = 1.0 - 0.7 * smoothstep(0.05, 0.4, h);
      vec2 lq = p.xz + uDrift + uTime * vec2(11.0, 5.0); float lid = textureLod(uVol, vec3(lq * 0.00013, 0.62), 0.0).r * 0.55 + textureLod(uVol, vec3(lq * 0.0007, p.y * 0.0005 + 0.17), 0.0).r * 0.45 + (textureLod(uVol, vec3(lq * 0.0034, p.y * 0.003 + 0.44), 0.0).r - 0.45) * 0.4;   // how much cloud lies overhead: the underside of a big cloud is light and dark in patches, not one grey
      float light = exp(-od * 1.5) * 0.75 + exp(-od * 0.38) * 0.32, powder = 1.0 - 0.55 * exp(-d * 5.0) * (1.0 - max(mu, 0.0)), face = exp2((knob - 0.58) * 3.4 * (1.0 - smoothstep(6000.0, 16000.0, t)));   // once straight through, once after bouncing about inside. face: a crevice gets little light from anywhere, a knob much; from above, with the sun behind you, nothing else shows a cloud's shape
      vec3 c = mix(uSunCol, vec3(dot(uSunCol, vec3(0.3, 0.6, 0.1))), 0.28 + 0.52 * smoothstep(0.2, 0.6, uSunDir.y)) * light * powder * (0.35 + 0.65 * hg) * 1.1 + mix(uHaze * 0.5, uZenith * 0.95 + uHaze * 0.3, h) * (0.55 + 0.45 * h) * (0.6 + 0.6 * exp(-od * 0.6)) * mix(1.0, mix(1.75, 0.35, smoothstep(0.22, 0.66, lid)), low); c *= face;
      float a = 1.0 - exp(-d * (0.35 + d) * dt * 0.022); acc += T * a * c; tm += T * a * (t - dt); T *= 1.0 - a;
    } else in_ -= 1.0;
  }
  float w = 1.0 - T; if (w > 0.001) { tm /= w; float f = 1.0 - smoothstep(38000.0, 57000.0, tm); acc = applyAir(acc / w, cameraPosition + rd * tm) * w * f; w *= f; T = 1.0 - w; } else tm = sky ? t0 + span * 0.3 : min(far, 60000.0);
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
const GATHER = `layout(location = 1) out vec4 oFar; varying vec2 vUv; uniform sampler2D tNow, tDist, tOld, tWas; uniform mat4 uBack; uniform float uKeep; uniform ivec2 uOff;\n${DEPTH}
void main() {
  ivec2 P = ivec2(gl_FragCoord.xy), top = textureSize(tNow, 0) - 1, p = min(P >> 1, top); vec2 at = spot(P); float z = zAt(ivec2(at)), kind = z > 1e8 ? 0.0 : z >= 400.0 ? 1.0 : texelFetch(tDist, p, 0).g >= z ? 0.0 : 2.0, W = 0.0, t = 0.0, tt = 0.0; vec4 lo = vec4(1e9), hi = vec4(-1e9), sum = vec4(0.0);
  for (int i = 0; i < 9; i++) { ivec2 o = clamp(p + ivec2(i % 3, i / 3) - 1, ivec2(0), top); vec2 e = max(2.3 - abs(vec2(P - o * 2 - uOff)), 0.0); float k = (e.x * e.y + 1e-3) * (1.02 - texelFetch(tNow, o, 0).a); float a = texelFetch(tDist, o, 0).r * 1e-3; t += a * k; tt += a * a * k; W += k; } t /= W; float torn = sqrt(max(tt / W - t * t, 0.0)) / max(t, 0.05); t *= 1e3; W = 0.0;   // how far off the cloud is, from the round of nine and mostly from where it is thick: at a thin edge one point met the cloud and the next the sea behind it, each took its history from another place, and that showed as square specks
  vec3 rv = normalize(ray(at / uSize)); vec4 q = uBack * vec4(rv * max(t, 200.0), 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5; float ok = uKeep * step(0.0, q.w) * step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5); uv = uv * uSize / (uD * 0.5) / vec2(textureSize(tOld, 0));
  bool fresh = ok < 0.5;   // nothing gathered here yet (a cut, or the view swings round): one frame alone is dots, one for each point marched. A wide round of them is a soft cloud, and the next frames sharpen it
  float many = 0.0;   // along a ridge only a few of the nine belong to the sky, and one frame in which those few missed the cloud showed as a dark dash: there the next ring is asked too
  for (int i = 0; i < 25; i++) { if (i == 9 && many > 3.5 && !fresh) break; ivec2 g = i < 9 ? ivec2(i % 3, i / 3) - 1 : i < 14 ? ivec2(i - 11, -2) : i < 19 ? ivec2(i - 16, 2) : i < 22 ? ivec2(-2, i - 20) : ivec2(2, i - 23), o = clamp(p + g, ivec2(0), top); vec4 d = texelFetch(tDist, o, 0), n = texelFetch(tNow, o, 0); if (abs(d.b - kind) > 0.5 && (n.a > 0.1 || d.r > z * 0.95)) continue;   // open sky is not mixed with the land in front of it, or a ridge wears a pale rim; a cloud that hides both is one cloud
    vec2 e = vec2(P - (p + g) * 2 - uOff), e1 = max(2.3 - abs(e), 0.0); float k = fresh ? exp(-dot(e, e) * 0.09) : e1.x * e1.y + (i < 9 ? 1e-4 : 0.3); if (i < 9) many += 1.0; lo = min(lo, n); hi = max(hi, n); sum += n * k; W += k; }
  vec4 c = kind > 1.5 ? vec4(0.0, 0.0, 0.0, 1.0) : texelFetch(tNow, p, 0); if (W == 0.0) { lo = hi = sum = c; W = 1.0; } sum /= W; bool mine = (P & 1) == uOff && abs(texelFetch(tDist, p, 0).b - kind) < 0.5;
  vec4 r = (hi - lo) * 0.25; gl_FragColor = mix(mine && !fresh ? mix(c, sum, 0.6) : sum, clamp(texture2D(tOld, uv), lo - r, hi + r), ok * (many < 3.5 ? 0.5 : mine ? 0.84 : 0.97));
  float gone = max(t, 200.0) + q.w / rv.z, n = 1e-4; vec2 had = vec2(0.0), px = 3.0 / vec2(textureSize(tOld, 0));   // gone: what the camera has flown since the last frame
  for (int i = 0; i < 5; i++) { vec2 u = uv + px * (i == 0 ? vec2(0.0) : i < 3 ? vec2(float(i * 2 - 3), 0.0) : vec2(0.0, float(i * 2 - 7))); vec2 s = texture2D(tWas, u).rg; float h = s.r + gone, k = (1.02 - texture2D(tOld, u).a) * step(abs(h - t), 0.2 * t); had += vec2(h, s.g) * k; n += k; }
  oFar = vec4(ok > 0.5 && n > 0.02 ? mix(vec2(t, torn), had / n, 0.94) : vec2(t, torn), 0.0, 1.0);   // how far off this part of the cloud lies, smoothed a little more with every frame: LAY cuts the finest shapes there, and from a distance that changes quickly they came out as the lines of a thumb. torn: how unlike one another the nine are, large where a near cloud stands before a far one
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
const LAY = `varying vec2 vUv; uniform sampler2D tDiffuse, tCloud, tFar, tShade, tDist; uniform sampler3D uVol; uniform vec3 uSunDir; uniform vec2 uDrift; uniform float uTime; uniform vec2 uJit; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform vec4 uStrike; uniform float uHazeK;\n${DEPTH}
vec2 knot_(vec3 p, vec3 sun, vec3 g) { float a = dot(textureLod(uVol, p * 0.0011, 0.0).gba - 0.48, g); return vec2(a, a - dot(textureLod(uVol, (p + sun * 30.0) * 0.0011, 0.0).gba - 0.48, g)); }   // how far a knot stands out, and how much further than the place 30 m nearer the sun
void main() {   // the clouds are worked out as if the frame were not set to one side (uJit): their own history would go soft from being moved about
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tCloud, 0) - 1, small = textureSize(tDist, 0) - 1; int D = int(uD); vec4 px = texelFetch(tDiffuse, p, 0); vec3 col = px.rgb; float z = zAt(p), W = 0.0, V = 0.0, ao = 0.0, torn = 0.0, far = 0.0; vec4 cl = vec4(0.0);
  vec3 S = vec3(-1.0); float near = z; if (px.a > 0.01 && px.a < 0.99) for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; ivec2 q = clamp(p + ivec2(round(vec2(cos(a), sin(a)) * 2.0)), ivec2(0), ivec2(uSize) - 1); float zq = zAt(q); near = min(near, zq); if (zq < 1e8 || S.r >= 0.0) continue; vec4 s = texelFetch(tDiffuse, q, 0); if (s.a <= 0.01) S = s.rgb; }
  bool edge = S.r >= 0.0; if (edge) z = 1e9;   // against the sky, part something and part sky (the sky alone writes no alpha): each part gets the cloud that lies in front of it
  bool before = z < 1.0 || z < 400.0 && texelFetch(tDist, clamp(p / D, ivec2(0), small), 0).g >= z;                         // in front of all cloud: the cockpit always, whatever it flies through
  if (!before) { vec2 f = (gl_FragCoord.xy - uJit * uSize) / (uD * 0.5) - 0.5, b = floor(f), k = f - b;
    for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(ivec2(b) + o, ivec2(0), top); vec4 n = texelFetch(tCloud, q, 0); float zq = zAt(ivec2(spot(q))), zc = zq < 400.0 && texelFetch(tDist, min(q >> 1, small), 0).g >= zq ? 1e9 : zq, v = ((o.x == 1 ? k.x : 1.0 - k.x) * (o.y == 1 ? k.y : 1.0 - k.y) + 0.001) / (0.02 + (n.a < 0.1 && (zc > 1e8) != (z > 1e8) && texelFetch(tDist, min(q >> 1, small), 0).r < z * 0.95 ? 0.0 : abs(zc - z) / min(zc, z))); cl += n * v; vec2 s = texelFetch(tFar, q, 0).rg; far += s.r * v; torn += s.g * v; V += v; }
    if (V < 0.5) for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; ivec2 q = clamp(ivec2(round(f + 3.0 * vec2(cos(a), sin(a)))), ivec2(0), top); float zq = zAt(ivec2(spot(q))), zc = zq < 400.0 && texelFetch(tDist, min(q >> 1, small), 0).g >= zq ? 1e9 : zq, v = 0.2 / (0.02 + abs(zc - z) / min(zc, z)); cl += texelFetch(tCloud, q, 0) * v; vec2 s = texelFetch(tFar, q, 0).rg; far += s.r * v; torn += s.g * v; V += v; } }   // none of the four lies at this distance: ask further round
  if (z < 1400.0) { vec2 f = (gl_FragCoord.xy - 0.5 - floor(uD * 0.5)) / uD, b = floor(f), k = f - b; for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(ivec2(b) + o, ivec2(0), small); float zq = zAt(q * D + D / 2), w = ((o.x == 1 ? k.x : 1.0 - k.x) * (o.y == 1 ? k.y : 1.0 - k.y) + 0.001) / (0.02 + abs(zq - z) / min(zq, z)); ao += texelFetch(tShade, q, 0).r * w; W += w; } } else ao = W = 1.0;
  cl = before || (z < 1e8 && V < 0.5) ? vec4(0.0, 0.0, 0.0, 1.0) : cl / V; far /= max(V, 1e-4); torn /= max(V, 1e-4);
  if (cl.a < 0.995) {   // what is smaller than a point of the small picture is cut in here, at full size: the cloud's edge breaks up into knots, and each knot has a bright and a dark side. The marched cloud alone ended in a soft blur eight points of the screen wide
    vec3 rd = mat3(uCamWorld) * normalize(ray((gl_FragCoord.xy - uJit * uSize) / uSize)); float m = far * uProj.y * 2.0 / uSize.y, k = smoothstep(${LOW - 60}.0, ${LOW + 60}.0, uCamPos.y + rd.y * far), fit = k * smoothstep(500.0, 1500.0, far) * (1.0 - smoothstep(14.0, 40.0, m)) * (1.0 - smoothstep(0.1, 0.35, torn));   // m: metres to a point. Mist (below the clouds) stays soft. fit: how much the knots count: not close by, not where they would be smaller than a point, and not where a near cloud stands before a far one (torn), or they come out as curls there. The edge is drawn together by k alone: by fit, every small cloud before thin haze wore a dark ring
    if (k > 0.01) { float knot = 0.0, lee = 0.0; if (fit > 0.01) { float L = log2(far) * 2.0, i = floor(L), v = smoothstep(0.2, 0.8, L - i); vec3 g = vec3(0.5, 0.3, 0.2) * (1.0 - smoothstep(vec3(14.0, 6.0, 4.0), vec3(40.0, 18.0, 13.0), vec3(m))), o = vec3(uDrift + uTime * vec2(11.0, 5.0), 0.0).xzy + uCamPos; vec2 n = (knot_(o + rd * exp2(i * 0.5), uSunDir, g) * (1.0 - v) + knot_(o + rd * exp2(i * 0.5 + 0.5), uSunDir, g) * v) / sqrt(1.0 - 2.0 * v * (1.0 - v)); knot = n.x; lee = n.y * mix(1.0, 0.45, smoothstep(0.0, 0.3, rd.y)); }   // read on two spheres round the camera, the nearest inside and outside the cloud, and not at the cloud's own distance: that one wavers by a stride of the march from place to place, and the knots came out as the lines of a thumbprint. Undersides are smoother
      float w = 1.0 - cl.a, e = mix(w, smoothstep(0.1, 0.9, w + knot * 7.0 * w * (1.0 - w) * fit), k); cl = vec4(cl.rgb * e / max(w, 1e-3) * max(1.0 + lee * fit * 1.7, 0.3), 1.0 - e); } }
  if (uStrike.w > 0.0 && cl.a < 0.99) {   // lightning lights a cloud from within. Here and not where the clouds are marched: those are gathered over frames, and a light that comes in one frame came out as blocks with dark rims
    vec2 g = (gl_FragCoord.xy - uJit * uSize) / uD - 0.5, b = floor(g), k = g - b; float t = 0.0; for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1); t += texelFetch(tDist, clamp(ivec2(b) + o, ivec2(0), small), 0).r * (o.x == 1 ? k.x : 1.0 - k.x) * (o.y == 1 ? k.y : 1.0 - k.y); }
    vec3 rd = mat3(uCamWorld) * normalize(ray((gl_FragCoord.xy - uJit * uSize) / uSize)), d = (uCamPos + rd * t - uStrike.xyz) * vec3(1.0, 1.6, 1.0), h = uCamPos + rd * t * 0.7 - uStrike.xyz; float dy = rd.y * t / 1700.0, tr = exp(-uHazeK * t * exp(-max(uCamPos.y, 0.0) / 1700.0) * (abs(dy) < 0.01 ? 1.0 : (1.0 - exp(-dy)) / dy));
    cl.rgb += (vec3(0.62, 0.72, 1.0) * 2.6 / (1.0 + dot(d, d) / 2.2e6) * tr + vec3(0.72, 0.82, 1.0) * 0.2 / (1.0 + dot(h, h) / 2.0e7) * (1.0 - tr)) * uStrike.w * (1.0 - cl.a); }
  ao /= W; float lum = dot(col, vec3(0.3, 0.6, 0.1)); ao = mix(ao, 1.0, 0.35 * smoothstep(0.6, 2.5, lum));                              // direct sunlight fills a corner that skylight does not reach
  if (edge) { vec3 part = max(col - (1.0 - px.a) * S, 0.0); if (near > 400.0) part = part * cl.a + px.a * cl.rgb; gl_FragColor = vec4(min(part + (1.0 - px.a) * (S * cl.a + cl.rgb), 60000.0), 0.0); return; }
  gl_FragColor = vec4(min(col * ao * cl.a + cl.rgb, 60000.0), px.a < 2.0 ? 0.0 : px.a);   // alpha: see MARKS, and strays() in gfx.js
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
// tNow: this frame in the screen's colours, its alpha how much of it is fire, smoke or tracer; tGo: how far each point has moved since the last frame. Everything in the small picture lies uJit to one side.
// tOld's alpha counts the frames a point has been seen, up to three: one that has just come out from behind a wing takes what there is and catches up.
const JOIN = `uniform sampler2D tNow, tGo, tOld; uniform vec2 uIn, uOut; uniform vec2 uJit; uniform float uCut, uT;
vec3 yc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), 0.5 * c.g - 0.25 * (c.r + c.b)); } vec3 rgb(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
void main() {
  vec2 at = gl_FragCoord.xy / uOut, s = (at + uJit) * uIn, b = floor(s), k = uOut / uIn; ivec2 p = ivec2(b), top = ivec2(uIn) - 1; vec3 dx = b.x + vec3(-0.5, 0.5, 1.5) - s.x, dy = b.y + vec3(-0.5, 0.5, 1.5) - s.y;
  vec3 fx = exp(-1.3 * k.x * k.x * dx * dx), fy = exp(-1.3 * k.y * k.y * dy * dy), m = vec3(0.0), v = m, fine = m; float N = 0.0; vec2 way = vec2(0.0);   // way: along an edge. wide: how one frame alone would be enlarged; fine: only what was drawn right here
  for (int i = 0; i < 5; i++) { int x = i == 1 ? 0 : i == 2 ? 2 : 1, y = i == 3 ? 0 : i == 4 ? 2 : 1; vec4 t = texelFetch(tNow, clamp(p + ivec2(x - 1, y - 1), ivec2(0), top), 0); vec3 c = yc(t.rgb); float f = fx[x] * fy[y]; m += c; v += c * c; fine += c * f; N += f; way += vec2(float(1 - y), float(x - 1)) * c.x; }
  m /= 5.0; v = sqrt(max(v / 5.0 - m * m, 0.0)); vec4 one = texture2D(tNow, s / uIn); vec3 wide = yc(one.rgb); float hot = min(one.a * 2.5, 1.0); vec3 c = wide;
  vec4 g = texelFetch(tGo, clamp(p, ivec2(0), top), 0); bool self = g.w > 0.5; vec2 go = g.xy; { vec2 h = texture2D(tGo, s / uIn).xy; if (distance(h, go) < 0.2 * length(go)) go = h; } vec2 uv = at - go;   // the movement runs smoothly over one surface and jumps at its edge
  float seen = 0.0;
  if (uCut < 0.5 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) { vec2 q = uv * uOut, o = floor(q - 0.5) + 0.5, f = q - o; seen = texelFetch(tOld, ivec2(q), 0).a * 3.0; if (self) seen = 3.0; else if (seen < 0.5) hot = 1.0;   // something that moves by itself stood here a frame ago: what is seen now lay behind it
   
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w3 = f * f * (-0.5 + 0.5 * f), w12 = 1.0 - w0 - w3, h0 = (o - 1.0) / uOut, h3 = (o + 2.0) / uOut, h1 = (o + 1.0 - w1 / w12) / uOut;   // a curve through four points each way, in five reads: read straight, the picture would go soft a little more with every move
    vec4 e = vec4(w12.x * w0.y, w0.x * w12.y, w3.x * w12.y, w12.x * w3.y); float mid = w12.x * w12.y;
    vec3 old = (texture2D(tOld, vec2(h1.x, h0.y)).rgb * e.x + texture2D(tOld, vec2(h0.x, h1.y)).rgb * e.y + texture2D(tOld, h1).rgb * mid + texture2D(tOld, vec2(h3.x, h1.y)).rgb * e.z + texture2D(tOld, vec2(h1.x, h3.y)).rgb * e.w) / (mid + e.x + e.y + e.z + e.w);
    float gone = length(go * uOut), slip = min(g.z * 0.25, 1.0), fast = max(min(gone * 0.25, 1.0), slip); vec3 r = v * mix(2.2, 1.1, fast) + 0.004, had = yc(old); old = clamp(had, m - r, m + r);   // nothing older may stray far from what is there now, or it drags behind whatever moves
    float bare = max(min(gone, 1.0) * smoothstep(0.008, 0.05, distance(had, old)), slip * 0.5); float rush = max(bare, smoothstep(5.0, 14.0, gone)); 
    if (max(rush, hot) > 0.05) { way = clamp(way / (min(abs(way.x), abs(way.y)) + 0.02), -6.0, 6.0) / uIn; vec2 h = s / uIn; vec3 a = texture2D(tNow, h - way * 0.17).rgb + texture2D(tNow, h + way * 0.17).rgb, e = yc(a * 0.25 + (texture2D(tNow, h - way * 0.5).rgb + texture2D(tNow, h + way * 0.5).rgb) * 0.25); wide = abs(e.x - m.x) > v.x * 1.6 + 0.002 ? yc(a * 0.5) : e; }   // where this frame stands alone no other smooths its edges: it is smoothed along them
    c = mix((fine + wide * 0.02) / (N + 0.02), wide, rush); N = mix(N, 1.0, rush); hot = max(hot, max(bare, smoothstep(8.0, 20.0, gone)));   // something else was here a frame ago: this has just come out from behind it, and only this frame knows it. What rushes past is a blur anyway
    if (hot > 0.5) seen = 0.0; N = max(1.0 / (seen + 1.0), mix(0.1, 0.16, fast)) * clamp(N, 0.06, 1.0); c = mix(old, mix(c * N, wide, hot) / mix(N, 1.0, hot), N + hot - N * hot); }
  gl_FragColor = vec4(rgb(c) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT * 61.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 1023.0, self ? 0.0 : min(seen + 1.0, 3.0) / 3.0);
}`;
// The last pass: the finished picture seen through a lens (barrel distortion, the corners stay put), each point set off a little from its four neighbours, and grain.
const SHOW = `varying vec2 vUv; uniform sampler2D tOld; uniform vec2 uOut; uniform float uDistort, uGrain, uFringe, uT;
void main() { vec2 c = vUv - 0.5, uv = 0.5 + c * (1.0 + uDistort * dot(c, c)) / (1.0 + uDistort * 0.5), d = 1.0 / uOut; vec3 e = texture2D(tOld, uv).rgb, n = texture2D(tOld, uv + vec2(0.0, d.y)).rgb, s = texture2D(tOld, uv - vec2(0.0, d.y)).rgb, l = texture2D(tOld, uv - vec2(d.x, 0.0)).rgb, r = texture2D(tOld, uv + vec2(d.x, 0.0)).rgb;
  vec3 lo = min(min(n, s), min(l, r)), hi = max(max(n, s), max(l, r)), a = min(lo, e) / (4.0 * hi + 1e-4), b = (1.0 - max(hi, e)) / (4.0 * lo - 4.0 - 1e-4), g = max(-a, b); float k = max(-0.1875, min(max(g.r, max(g.g, g.b)), 0.0)) * 0.7;   // never past black or white (AMD FidelityFX Super Resolution 1, RCAS, MIT licence)
  vec3 e0 = e; e = (e + k * (n + s + l + r)) / (1.0 + 4.0 * k); if (uFringe > 0.0) { vec2 o = c * dot(c, c) * uFringe; e.r += texture2D(tOld, uv + o).r - e0.r; e.b += texture2D(tOld, uv - o).b - e0.b; }   // red and blue part toward the corners, by a point or two; nothing in the middle
  gl_FragColor = vec4(e + (fract(sin(dot(gl_FragCoord.xy + uT * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain * (1.3 - dot(e, vec3(0.33))), 1.0); }`;

/** air: the shared air uniforms, airGlsl: their shader text, lensFrag and lensU: the last pass, pit: the cockpit's camera and the hooks round its draw. */
export function createPost(renderer, scene, camera, { AIR, airGlsl, lensFrag, lensU, pit }) {
  const HALF = { type: THREE.HalfFloatType, depthBuffer: false }, rt = (o = HALF) => new THREE.WebGLRenderTarget(4, 4, o), quad = new FullScreenQuad(), size = new THREE.Vector2(), sizeOut = new THREE.Vector2();
  const D = { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uNF: V2(), uSize: { value: size }, uD: { value: 2 }, uPit: { value: 0 } };
  const pass = (frag, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false });
  let world, samples = 4; const lit = rt(), now = new THREE.WebGLRenderTarget(4, 4, { ...HALF, count: 2 }), old = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...HALF, count: 2 })), shade = [rt({ depthBuffer: false }), rt({ depthBuffer: false })], down = [0, 1, 2, 3, 4].map(() => rt()), up = [0, 1, 2, 3].map(() => rt()), beam = rt(), flat = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, count: 2 }), whole = [0, 1].map(() => rt({ depthBuffer: false, type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' })), puff = rt(); scene.add(blanket); blanket.material.uniforms.tPuff.value = puff.texture;
  Object.assign(flat.textures[1], { type: THREE.HalfFloatType, format: THREE.RGBAFormat }); for (const t of [...now.textures, ...shade.map(t => t.texture)]) t.minFilter = t.magFilter = THREE.NearestFilter;
  const cloudU = { ...AIR, ...D, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uFrame: { value: 0 }, uSteps: { value: 24 }, uOff: { value: new THREE.Vector2() }, uMist: { value: null }, uMistK: { value: 0 } }, back = { value: new THREE.Matrix4() }, keep = { value: 0 }, jit = { value: new THREE.Vector2() };   // jit: how far to one side this frame is drawn, in shares of the picture
  const still = { value: new THREE.Vector4() }; cloudU.uProj = still; cloudU.uStrike = { value: new THREE.Vector4() };   /* the marched clouds never see a stroke: LAY lights them */ const M = { cloud: pass(CLOUD(airGlsl), cloudU), gather: pass(GATHER, { ...D, uProj: still, tNow: { value: now.textures[0] }, tDist: { value: now.textures[1] }, tOld: { value: null }, tWas: { value: null }, uBack: back, uKeep: keep, uOff: cloudU.uOff }), shade: pass(SHADE, D), soften: pass(SOFTEN, { ...D, tNow: { value: shade[0].texture } }),
    lay: pass(LAY, { ...D, uJit: jit, uCamWorld: cloudU.uCamWorld, uCamPos: cloudU.uCamPos, uStrike: AIR.uStrike, uHazeK: AIR.uHazeK, uVol: AIR.uVol, uSunDir: AIR.uSunDir, uDrift: AIR.uDrift, uTime: AIR.uTime, tDiffuse: { value: null }, tCloud: { value: null }, tFar: { value: null }, tShade: { value: shade[1].texture }, tDist: { value: now.textures[1] } }), down: pass(DOWN, { tDiffuse: { value: null }, uPx: V2(), uFirst: { value: 0 } }), up: pass(UP, { tDiffuse: { value: null }, tSharp: { value: null }, uPx: V2(), uMix: { value: 1 } }),
    copy: pass(`varying vec2 vUv; uniform sampler2D tDiffuse; void main() { vec4 t = texelFetch(tDiffuse, ivec2(gl_FragCoord.xy), 0); gl_FragColor = vec4(t.rgb, t.a < 2.0 ? 0.0 : t.a); }`, { tDiffuse: { value: null } }), shaft: pass(SHAFT, { tDiffuse: { value: lit.texture }, uSunUv: lensU.uSunUv, uAspect: lensU.uAspect, uExposure: lensU.uExposure }),
    join: pass(JOIN, { tNow: { value: flat.textures[0] }, tGo: { value: flat.textures[1] }, tOld: { value: null }, uIn: { value: size }, uOut: { value: sizeOut }, uJit: jit, uCut: { value: 1 }, uT: lensU.uT }), show: pass(SHOW, { tOld: { value: null }, uOut: { value: sizeOut }, uDistort: lensU.uDistort, uGrain: lensU.uGrain, uFringe: lensU.uFringe, uT: lensU.uT }) };
  Object.assign(lensU, D, { tDiffuse: { value: lit.texture }, tBloom: { value: null }, tBeam: { value: beam.texture }, tCloud: { value: null }, tDist: { value: now.textures[1] }, uBack: { value: new THREE.Matrix4() }, uJit: jit, uMov: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uMovM: { value: Array.from({ length: MOVERS }, () => new THREE.Matrix4()) }, uMovG: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4(0, 1, 0, 1e9)) } });
  M.lens = pass(lensFrag.replace('//DEPTH', DEPTH + `uniform sampler2D tBloom, tBeam, tCloud, tDist; uniform mat4 uBack, uMovM[${MOVERS}]; uniform vec2 uJit; uniform vec4 uMov[${MOVERS}], uMovG[${MOVERS}];`), lensU);

  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };
  const was = new THREE.Color(), wasVP = new THREE.Matrix4(), wasPos = new THREE.Vector3(), wasDir = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), tag = new Map(), near = []; const roomVP = new THREE.Matrix4(), roomPos = new THREE.Vector3(), roomDir = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), W = new THREE.Matrix4(); let frames = 0, turn = 0, cut = true, indoors = false, flip = 0, frame = 0, fresh = true, shafts = false, plain = false;
  function movers(list, dt) {   // where each nearby aircraft was a frame ago: it is blurred by its own motion across the picture, and one that flies along with the camera stays sharp
    near.length = 0; for (const m of list) { const r = m.r; m.d = m.pos.distanceTo(camera.position) - r; if (m.d < 4000) near.push(m); } near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < MOVERS; i++) { const m = near[i], a = lensU.uMov.value[i]; if (!m) { a.w = -1; continue; } const was = tag.get(m.key), M = lensU.uMovM.value[i]; v.copy(m.pos).applyMatrix4(camera.matrixWorldInverse); a.set(v.x, v.y, v.z, m.r);
      if (was && was.pos.distanceToSquared(m.pos) < 1e4) M.compose(was.pos, was.quat, one).multiply(W.compose(m.pos, m.quat, one).invert()).multiply(camera.matrixWorld).premultiply(wasVP); else M.copy(lensU.uBack.value);
      v.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); lensU.uMovG.value[i].set(v.x, v.y, v.z, camera.position.y - m.ground - 0.12); }   // the ground under it stays with the world
    if (tag.size > 64) tag.clear(); for (const m of list) { let t = tag.get(m.key); if (!t) tag.set(m.key, t = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }); t.pos.copy(m.pos); t.quat.copy(m.quat); }
  }
  const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
  const square = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  let hole0 = [1, 1, 0, 0];   // through a window only the window's part of the world is drawn, with a rim for the blurs
  const only = h => { for (const t of [world, lit, now, ...old, ...shade, puff]) { t.scissorTest = !!h; if (!h) continue; const x = Math.max(0, Math.floor((h[0] - 0.02) * t.width)), y = Math.max(0, Math.floor((h[1] - 0.03) * t.height)); t.scissor.set(x, y, Math.max(1, Math.ceil((h[2] + 0.02) * t.width) - x), Math.max(1, Math.ceil((h[3] + 0.03) * t.height) - y)); } };
  const sampled = (w, h, s) => { if (world && s === samples) return; world?.dispose(); samples = s; world = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); M.lay.uniforms.tDiffuse.value = world.texture; D.tDepth.value = world.depthTexture; };
  return {
    /** Hands over every pass's program at once, each for the kind of picture it is drawn into. */
    warm() { const flatCam = new THREE.OrthographicCamera(), was = renderer.getRenderTarget(); for (const k in M) { const to = { lens: flat, join: whole[0], show: null }[k]; square.material = M[k]; renderer.setRenderTarget(to === undefined ? lit : to); renderer.compile(square, flatCam); } renderer.setRenderTarget(was); },
    cloudU, get samples() { return samples; },
    setSize(w, h, outW, outH, q, lite) {   // w, h: pixels the world is drawn at; outW, outH: pixels on the screen
      const s = [0, 2, 4, 4][q], d = lite ? 5 : [4, 4, 4, 3][q]; plain = lite;   // measured on Intel graphics: clouds at a half size cost more than everything else together, at a quarter they look the same
      sampled(w, h, s);
      // three.js gives the depth picture its new size only when the world is next drawn; the sea's mirror reads it before that, which made it again at the old size, and then nothing of the world was drawn at all
      if (sizeOut.x !== outW || sizeOut.y !== outH) { for (const t of whole) t.setSize(outW, outH); cut = true; } size.set(w, h); sizeOut.set(outW, outH); D.uD.value = d; cloudU.uSteps.value = lite ? 12 : [16, 18, 20, 32][q]; world.setSize(w, h); Object.assign(world.depthTexture.image, { width: w, height: h }); lit.setSize(w, h); puff.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); flat.setSize(w, h); const lw = Math.ceil(w / d), lh = Math.ceil(h / d); for (const t of [now, ...shade]) t.setSize(lw, lh); for (const t of old) t.setSize(lw * 2, lh * 2);
      down.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); up.forEach((t, i) => t.setSize(down[i].width, down[i].height)); beam.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); fresh = true;
    },
    render(dt, list, room, all) {   // all: the one frame behind the loading screen that draws every pass once. room: a scene of its own that stands over the finished world (home.js), which then shows only through its windows
      const inside = !!room?.on, hole = inside ? room.sees() : null, blind = inside && !hole; if (hole && !hole.every((x, i) => (i < 2 ? hole0[i] - x : x - hole0[i]) < 0.01)) fresh = true; only(hole); if (hole) hole0 = hole;
      const steps = Math.min(64, Math.ceil(8 * (sizeOut.x / size.x) ** 2)), J = jit.value; turn = turn % steps + 1; J.set((halton(turn, 2) - 0.5) / size.x, (halton(turn, 3) - 0.5) / size.y); const aside = (c, k) => { const e = c.projectionMatrix.elements; e[8] -= 2 * J.x * k; e[9] -= 2 * J.y * k; };
      { const e = camera.projectionMatrix.elements; still.value.set(1 / e[0], 1 / e[5], e[8], e[9]); } aside(camera, 1); if (inside) aside(room.camera, 1); if (inside !== indoors) { indoors = inside; cut = true; }
      const e = camera.projectionMatrix.elements; D.uProj.value.set(1 / e[0], 1 / e[5], e[8], e[9]); D.uNF.value.set(camera.near, camera.far); D.uPit.value = pit.on ? 1 : 0;
      if (blind) { fresh = true; for (const a of lensU.uMov.value) a.w = -1; lensU.uShutter.value = 0; } else {
      AIR.uFine.value = Math.min(1, size.x / sizeOut.x); AIR.uStray.value = samples ? 1 : 2; lensU.uOwn.value = samples ? 0 : 1; renderer.setRenderTarget(world); renderer.clear(); renderer.render(scene, camera); if (pit.on) { renderer.autoClear = false; pit.before(); aside(pit.camera, 1); renderer.render(scene, pit.camera); pit.after(); renderer.autoClear = true; } AIR.uFine.value = 1; AIR.uStray.value = 0;
      camera.getWorldDirection(dir); if (camera.position.distanceTo(wasPos) > 60 || dir.dot(wasDir) < 0.93) fresh = cut = true;       // a cut to another camera: nothing of the last frame can be used
      if (cut) { aside(camera, -1); wasVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); aside(camera, 1); } lensU.uBack.value.copy(back.value.multiplyMatrices(wasVP, camera.matrixWorld));
      lensU.uShutter.value = fresh || dt <= 0 ? 0 : Math.min(1, 0.011 / dt); movers(list, dt);                                   // the shutter is open for a ninetieth of a second, whatever the frame rate
      cloudU.uCamWorld.value.copy(camera.matrixWorld); cloudU.uCamPos.value.copy(camera.position); cloudU.uFrame.value = frame = (frame + 1) % 512; cloudU.uOff.value.set([0, 1, 1, 0][frame & 3], [0, 1, 0, 1][frame & 3]); keep.value = fresh ? 0 : 1;
      draw(M.cloud, now); flip ^= 1; M.gather.uniforms.tOld.value = old[flip ^ 1].textures[0]; M.gather.uniforms.tWas.value = old[flip ^ 1].textures[1]; draw(M.gather, old[flip]); if (!plain || all) { draw(M.shade, shade[0]); draw(M.soften, shade[1]); } if (plain && (fresh || all)) { renderer.getClearColor(was); const a = renderer.getClearAlpha(); renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(shade[1]); renderer.clear(); renderer.setClearColor(was, a); }   // Performance: no contact shade
      M.lay.uniforms.tCloud.value = lensU.tCloud.value = old[flip].textures[0]; M.lay.uniforms.tFar.value = old[flip].textures[1]; draw(M.lay, lit);
      LATE.lDepth.value = world.depthTexture; LATE.lCloud.value = old[flip].texture; LATE.lDist.value = now.textures[1]; LATE.lD.value = D.uD.value; LATE.lNF.value.set(camera.near, camera.far, pit.on ? 1 : 0, 1);
      const mask = camera.layers.mask; renderer.autoClear = renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false;
      if (blanket.visible = PUFFS.some(o => o.visible)) { renderer.getClearColor(was); const a = renderer.getClearAlpha(); renderer.setClearColor(0, 0); camera.layers.set(3); renderer.setRenderTarget(puff); renderer.clear(); renderer.render(scene, camera); renderer.setClearColor(was, a); }
      VEIL.uPuff.value = +blanket.visible; for (const m of MARKS) m.blendEquationAlpha = THREE.MaxEquation; camera.layers.set(2); renderer.setRenderTarget(lit); renderer.render(scene, camera); blanket.visible = false; VEIL.uPuff.value = 0; for (const m of MARKS) m.blendEquationAlpha = null;
      camera.layers.mask = mask; renderer.autoClear = renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = true; LATE.lNF.value.w = 0;
      }
      only(null); if (inside) { room.scene.background = blind ? null : lit.texture; renderer.setRenderTarget(world); renderer.clear(); AIR.uStray.value = samples ? 1 : 2; lensU.uOwn.value = samples ? 0 : 1; renderer.render(room.scene, room.camera); AIR.uStray.value = 0; M.copy.uniforms.tDiffuse.value = world.texture; draw(M.copy, lit); lensU.uShutter.value = 0; for (const a of lensU.uMov.value) a.w = -1;
        const c = room.camera, r = c.projectionMatrix.elements; D.uProj.value.set(1 / r[0], 1 / r[5], r[8], r[9]); D.uNF.value.set(c.near, c.far); D.uPit.value = 0; c.getWorldDirection(v); if (c.position.distanceTo(roomPos) > 0.4 || v.dot(roomDir) < 0.93) cut = true; roomPos.copy(c.position); roomDir.copy(v);
        aside(c, -1); if (cut) roomVP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); lensU.uBack.value.multiplyMatrices(roomVP, c.matrixWorld); roomVP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
      down.forEach((t, i) => { const u = M.down.uniforms, src = i ? down[i - 1] : lit; u.tDiffuse.value = src.texture; u.uPx.value.set(0.5 / src.width, 0.5 / src.height); u.uFirst.value = i ? 0 : 1; draw(M.down, t); });
      let low = down[4]; for (let i = 3; i >= 0; i--) { const u = M.up.uniforms; u.tDiffuse.value = low.texture; u.tSharp.value = down[i].texture; u.uPx.value.set(1 / low.width, 1 / low.height); u.uMix.value = 0.9; draw(M.up, up[i]); low = up[i]; } lensU.tBloom.value = low.texture;
      if (lensU.uSunVis.value > 0.001 && !plain || all) { draw(M.shaft, beam); shafts = true; } else if (shafts) { renderer.setRenderTarget(beam); renderer.clear(); shafts = false; }
      draw(M.lens, flat); const last = whole[frames & 1], next = whole[++frames & 1]; M.join.uniforms.tOld.value = last.texture; M.join.uniforms.uCut.value = cut ? 1 : 0; draw(M.join, next); M.show.uniforms.tOld.value = next.texture; draw(M.show, null); cut = false;
      aside(camera, -1);
      wasVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); wasPos.copy(camera.position); wasDir.copy(dir); fresh = false;
    }
  };
}
