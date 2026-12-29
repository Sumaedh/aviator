// The stage: renderer, sky lit by an atmosphere model, sun and haze, raymarched clouds, and the lens.
// The six things that carry the look live here and in world.js: erosion terrain, PBR materials, wave shader,
// atmospheric scattering, volumetric clouds, motion blur + colour grading.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { terrainHeight, RELIEF } from './terrain.js';

// Uniforms every material shares: where the sun is and what the air looks like.
export const AIR = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(0.6, 0.7, 0.8) }, uGlow: { value: new THREE.Color(1, 0.7, 0.4) },
  uZenith: { value: new THREE.Color(0.2, 0.4, 0.8) }, uHazeK: { value: 0.00004 }, uTime: { value: 0 }, uNoise: { value: null }, uCover: { value: 0.4 },
  uShade: { value: null }, uShadeBox: { value: new THREE.Vector4() },
  uReflect: { value: null }, uReflectM: { value: new THREE.Matrix4() }, uReflectOn: { value: 0 },   // the sea's mirror picture of land, ships and aircraft
  uRelief: { value: new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType) }, uReliefN: { value: new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1) }, uReliefOn: { value: 0 },
  uReliefBox: { value: new THREE.Vector4(RELIEF.x0, RELIEF.z0, 1 / (RELIEF.nx * RELIEF.cell), 1 / (RELIEF.nz * RELIEF.cell)) }
};
// Mountain shadows. One picture of the whole map holds, for every spot, the height below which the land to sunward blocks the sun.
// It is worked out again whenever the sun moves: each row takes its answer from the row next to it on the sunward side, so one sweep does it.
const SH = { x0: -22000, z0: -55000, nx: 384, nz: 705, cell: 115 }; let heights, shadeTex;
AIR.uRelief.value.needsUpdate = AIR.uReliefN.value.needsUpdate = true;
// The erosion bake: height change for physics and the vertex shader, normals and sky visibility for the land's shading. The game runs on the plain formula until both pictures are in.
export async function loadRelief(base = 'assets/') {
  const get = url => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; }), [a, b] = await Promise.all([get(base + 'relief.png'), get(base + 'relief_n.webp')]), { nx, nz, unit } = RELIEF;
  if (a.width !== nx || a.height !== nz) throw new Error('relief.png is not the size terrain.js expects');
  const c = document.createElement('canvas'); c.width = nx; c.height = nz; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0); const px = x.getImageData(0, 0, nx, nz).data, n = nx * nz, D = new Int16Array(n), half = new Uint16Array(n);
  for (let i = 0; i < n; i++) { const v = (px[i * 4] << 8 | px[i * 4 + 1]) - 32768; D[i] = v; half[i] = THREE.DataUtils.toHalfFloat(v * unit); }
  const h = new THREE.DataTexture(half, nx, nz, THREE.RedFormat, THREE.HalfFloatType); h.magFilter = h.minFilter = THREE.LinearFilter; h.needsUpdate = true;
  const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  RELIEF.data = D; AIR.uRelief.value = h; AIR.uReliefN.value = t; AIR.uReliefOn.value = 1; heights = null; castShadows(AIR.uSunDir.value);
}
export function shadowHeights(heights, nx, nz, cell, dir) {
  const n = nx * nz;
  const hs = new Float32Array(n).fill(-1e4), along = Math.abs(dir.z) >= Math.abs(dir.x), major = along ? dir.z : dir.x, minor = (along ? dir.x : dir.z) / Math.abs(major), N = along ? nz : nx, M = along ? nx : nz, step = major > 0 ? -1 : 1;
  const drop = cell * Math.hypot(1, minor) * dir.y / Math.hypot(dir.x, dir.z), at = (a, b) => along ? a * nx + b : b * nx + a;                       // a: index along the sun's main axis, b: across it
  for (let a = major > 0 ? N - 2 : 1; a >= 0 && a < N; a += step) for (let b = 0; b < M; b++) {
    const f = b + minor, b0 = Math.floor(f), t = f - b0; if (b0 < 0 || b0 >= M - 1) continue;
    const p = at(a - step, b0), q = at(a - step, b0 + 1); hs[at(a, b)] = Math.max(heights[p], hs[p]) * (1 - t) + Math.max(heights[q], hs[q]) * t - drop; }
  return hs;
}
function castShadows(dir) {
  const { nx, nz, cell } = SH, n = nx * nz;
  if (!heights) { heights = new Float32Array(n); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) heights[j * nx + i] = Math.max(0, terrainHeight(SH.x0 + i * cell, SH.z0 + j * cell));
    shadeTex = new THREE.DataTexture(new Uint16Array(n), nx, nz, THREE.RedFormat, THREE.HalfFloatType); shadeTex.magFilter = shadeTex.minFilter = THREE.LinearFilter; AIR.uShade.value = shadeTex; AIR.uShadeBox.value.set(SH.x0 - cell / 2, SH.z0 - cell / 2, 1 / (nx * cell), 1 / (nz * cell)); }
  const hs = shadowHeights(heights, nx, nz, cell, dir);
  const out = shadeTex.image.data; for (let i = 0; i < n; i++) out[i] = THREE.DataUtils.toHalfFloat(Math.max(-1e4, hs[i])); shadeTex.needsUpdate = true;
}
export const AIR_GLSL = `
uniform vec3 uSunDir, uSunCol, uHaze, uGlow, uZenith; uniform float uHazeK, uTime, uCover; uniform sampler2D uNoise, uShade, uReflect; uniform vec4 uShadeBox; uniform mat4 uReflectM; uniform float uReflectOn;
// 1 in sunlight, 0 where a mountain stands between this point and the sun.
float sunlit(vec3 wp) { return smoothstep(-14.0, 30.0, wp.y - texture2D(uShade, (wp.xz - uShadeBox.xy) * uShadeBox.zw).r); }
float noise3(vec3 x) { vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy; vec2 rg = textureLod(uNoise, (uv + 0.5) / 256.0, 0.0).yx; return mix(rg.x, rg.y, f.z); }
// Sunlight left after the cloud deck, for a point on the ground or sea: the same cloud field the sky pass draws, seen along the sun's ray.
float cloudShadow(vec3 wp) {
  vec3 p = wp + uSunDir * ((2600.0 - wp.y) / max(uSunDir.y, 0.1));
  vec3 q = p * 0.00023 + vec3(uTime * 0.003, 0.0, uTime * 0.0015);
  float n = noise3(q) * 0.52 + noise3(q * 2.6 + 3.1) * 0.27 + 0.1;
  return 1.0 - 0.72 * clamp((n * 0.9 - (1.0 - uCover * (0.55 + 0.9 * noise3(q * 0.17 + 7.0)))) * 5.0, 0.0, 1.0);
}
// Aerial perspective: haze is thick near the sea and thins with height, and glows toward the sun.
vec3 applyAir(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v); v /= max(d, 1.0);
  float dy = v.y * d / 1700.0, k = abs(dy) < 0.01 ? 1.0 : (1.0 - exp(-dy)) / dy;
  float t = exp(-uHazeK * d * exp(-max(cameraPosition.y, 0.0) / 1700.0) * k);
  float s = max(dot(v, uSunDir), 0.0);
  return mix(uHaze + uGlow * (pow(s, 5.0) * 0.5 + pow(s, 48.0) * 0.8), col, t);
}`;
// Every built-in material gets the same air instead of three's plain fog.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n' + AIR_GLSL + '\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float lit_ = sunlit(vFogWorld);                                                                      // in a mountain's shadow only the blue light of the sky is left
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    lit_ = max(lit_, 1.0 - smoothstep(0.0, 0.3, dot(normal, directionalLights[0].direction)));          // a face turned from the sun had none to lose
  #endif
  gl_FragColor.rgb = applyAir(gl_FragColor.rgb * mix(vec3(0.3, 0.37, 0.5), vec3(1.0), lit_), vFogWorld);
#endif`;
/** Call on every material: hands it the shared air uniforms, then runs any extra shader edits. */
export function air(material, extra, key) {
  material.onBeforeCompile = sh => { Object.assign(sh.uniforms, AIR); extra?.(sh); };
  if (extra) material.customProgramCacheKey = () => key;
  return material;
}

export const TIMES = { // sun elevation and azimuth in degrees, haze, cloud cover
  golden: { elev: 8, az: 318, turbidity: 8, rayleigh: 3, haze: 0.000028, cover: 0.4, exposure: 0.55, sun: 7, warm: 0.75, mie: 0.012 },
  day: { elev: 42, az: 200, turbidity: 3, rayleigh: 1.1, haze: 0.000014, cover: 0.36, exposure: 0.42, sun: 6 },
  dusk: { elev: 3, az: 300, turbidity: 10, rayleigh: 3.4, haze: 0.000034, cover: 0.46, exposure: 0.8, sun: 6, warm: 1, mie: 0.016 },
  storm: { elev: 24, az: 160, turbidity: 14, rayleigh: 0.7, haze: 0.00007, cover: 0.66, exposure: 0.45, sun: 2.2 }
};

const CLOUD_FRAG = `
uniform sampler2D tDiffuse, tDepth; uniform mat4 uInvProj, uCamWorld; uniform float uNear, uFar, uFrame; uniform int uSteps;
varying vec2 vUv;
uniform vec3 uCamPos;
#define cameraPosition uCamPos
${AIR_GLSL}
const float BASE = 1900.0, TOP = 3700.0;
float density(vec3 p, bool fine) {
  float h = (p.y - BASE) / (TOP - BASE); if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p * 0.00023 + vec3(uTime * 0.003, 0.0, uTime * 0.0015);
  float weather = noise3(q * 0.17 + 7.0);                                   // where the cloud banks are
  float n = noise3(q) * 0.52 + noise3(q * 2.6 + 3.1) * 0.27;
  if (fine) n += noise3(q * 6.3 + uTime * 0.01) * 0.14 + noise3(q * 15.7) * 0.07; else n += 0.1;
  float shape = smoothstep(0.0, 0.1, h) * smoothstep(1.0, 0.35, h);         // flat bases, domed tops
  return clamp((n * shape - (1.0 - uCover * (0.55 + 0.9 * weather))) * 5.0, 0.0, 1.0);
}
void main() {
  vec4 scene = texture2D(tDiffuse, vUv);
  float z = texture2D(tDepth, vUv).x * 2.0 - 1.0;
  vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 rdv = normalize(vp.xyz / vp.w), rd = normalize(mat3(uCamWorld) * rdv);
  float viewZ = 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)), far = z >= 0.9999999 ? 1e9 : viewZ / max(-rdv.z, 1e-3);
  float ta = (BASE - cameraPosition.y) / rd.y, tb = (TOP - cameraPosition.y) / rd.y;
  float t0 = max(min(ta, tb), 0.0), t1 = min(min(max(ta, tb), far), 70000.0);
  if (abs(rd.y) < 1e-5 || t1 <= t0 || uSteps == 0) { gl_FragColor = scene; return; }
  float jitter = fract(sin(dot(gl_FragCoord.xy + uFrame * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
  float span = min(t1 - t0, 30000.0), T = 1.0, tMean = 0.0, N = float(uSteps); vec3 acc = vec3(0.0);
  float sunward = max(dot(rd, uSunDir), 0.0), phase = 0.75 + 1.9 * pow(sunward, 5.0);
  for (int i = 0; i < 40; i++) {
    if (i >= uSteps || T < 0.03) break;
    float fa = (float(i) + jitter) / N, fb = (float(i) + 1.0 + jitter) / N, t = t0 + span * fa * fa, dt = span * (fb * fb - fa * fa); // short steps near the camera, long ones far away
    vec3 p = cameraPosition + rd * t; float d = density(p, true);
    if (d > 0.005) {
      float shade = exp(-2.6 * (density(p + uSunDir * 260.0, false) + 0.6 * density(p + uSunDir * 700.0, false)));   // how much cloud the sunlight crossed
      float h = (p.y - BASE) / (TOP - BASE);
      vec3 c = uZenith * (0.45 + 0.75 * h) + uHaze * 0.35 + uSunCol * shade * phase * 0.75;
      float a = 1.0 - exp(-d * min(dt, 900.0) * 0.0042);
      acc += T * a * c; tMean += T * a * t; T *= 1.0 - a;
    }
  }
  float w = 1.0 - T; if (w > 0.001) acc = applyAir(acc / w, cameraPosition + rd * (tMean / w)) * w;
  gl_FragColor = vec4(scene.rgb * T + acc, 1.0);
}`;
const LENS_FRAG = `
uniform sampler2D tDiffuse; uniform float uT, uDistort, uCA, uGrain, uVig, uBlur, uG, uRed, uFlash, uWarm, uSunVis, uAspect, uRain, uBolt, uHeat, uHeatR; uniform vec2 uSunUv, uHeatA, uHeatB; varying vec2 vUv;
vec2 bend(vec2 uv, float k) { vec2 c = uv - 0.5; return 0.5 + c * (1.0 + k * dot(c, c)) / (1.0 + k * 0.5); } // barrel distortion, corners stay put
void main() {
  vec2 c = vUv - 0.5; float r2 = dot(c, c); vec3 col = vec3(0.0);
  if (uHeat > 0.0) { // hot air behind your own engine bends what is seen through it: the picture shimmers along the line from the nozzle (A) to the end of the wake (B)
    // shortcut: done on the finished picture, so it also wobbles anything in front of the wake; give it the depth buffer if that ever shows
    vec2 pa = (vUv - uHeatA) * vec2(uAspect, 1.0), ba = (uHeatB - uHeatA) * vec2(uAspect, 1.0); float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float w = uHeat * (1.0 - smoothstep(0.0, uHeatR * (0.7 + h), length(pa - ba * h))) * (1.0 - 0.55 * h);
    c += w * 0.0042 * vec2(sin(vUv.y * 210.0 + uT * 37.0) + sin(vUv.y * 83.0 - uT * 23.0), cos(vUv.x * 170.0 - uT * 29.0)); }
  for (int i = 0; i < 5; i++) { // motion blur: the picture streaks outward from the centre, more at the edges and at speed
    float s = 1.0 - uBlur * r2 * float(i) * 0.035;
    col.r += texture2D(tDiffuse, bend(0.5 + c * s, uDistort * (1.0 + uCA))).r;
    col.g += texture2D(tDiffuse, bend(0.5 + c * s, uDistort)).g;
    col.b += texture2D(tDiffuse, bend(0.5 + c * s, uDistort * (1.0 - uCA))).b;
  }
  col *= 0.2;
  // The sun in the lens: a glow, a streak across the frame and faint reflections inside the glass. It dims when something covers the sun.
  if (uSunVis > 0.0) {
    float seen = uSunVis * smoothstep(0.55, 0.95, dot(texture2D(tDiffuse, clamp(uSunUv, 0.0, 1.0)).rgb, vec3(0.3333)));
    vec2 sd = (vUv - uSunUv) * vec2(uAspect, 1.0); float d = length(sd);
    vec3 glare = vec3(1.0, 0.82, 0.58) * 0.022 / (d * d * 9.0 + 0.012) + vec3(1.0, 0.66, 0.36) * pow(max(1.0 - abs(sd.y) * 26.0, 0.0), 3.0) * 0.06 / (abs(sd.x) * 2.5 + 0.25);
    for (int i = 0; i < 3; i++) { float k = 0.45 + float(i) * 0.42; vec2 g = (vUv - (0.5 + (0.5 - uSunUv) * k)) * vec2(uAspect, 1.0); float rr = 0.035 + float(i) * 0.03; glare += vec3(0.5, 0.8, 1.0 - float(i) * 0.3) * 0.045 * smoothstep(rr, rr * 0.82, length(g)) * smoothstep(rr * 0.45, rr * 0.8, length(g)); }
    vec3 shaft = vec3(0.0); vec2 toSun = uSunUv - vUv;                       // sun shafts: the bright sky round the sun smeared outward along its rays, so clouds and ridges throw beams through the haze
    for (int i = 1; i <= 24; i++) { float t = float(i) / 24.0; vec2 p = vUv + toSun * t * 0.92; shaft += max(texture2D(tDiffuse, p).rgb - 0.72, 0.0) * (1.0 - t * 0.6) * smoothstep(0.8, 0.0, length((p - uSunUv) * vec2(uAspect, 1.0))); }
    col += shaft / 24.0 * vec3(1.0, 0.86, 0.66) * 1.3 * uSunVis * smoothstep(1.1, 0.15, d);
    col += glare * seen;
  }
  if (uRain > 0.0) { // rain streaking across the canopy
    vec2 ruv = vec2(vUv.x * 46.0 + vUv.y * 9.0, vUv.y * 2.2 + uT * 5.0); float cell = fract(sin(floor(ruv.x) * 91.7) * 43758.5);
    float streak = smoothstep(0.92, 1.0, fract(ruv.y + cell * 7.0)) * smoothstep(0.5, 0.42, abs(fract(ruv.x) - 0.5)) * step(0.55, cell);
    col = mix(col, vec3(0.75, 0.8, 0.86), streak * 0.22 * uRain);
  }
  col = clamp(col + vec3(0.75, 0.82, 1.0) * uBolt, 0.0, 1.0);   // the contrast curve below turns anything brighter than white black: the sun's glare must stop at white
  // Grade: a little more contrast, warm highlights, cool shadows.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = clamp((col - 0.018) / 0.982, 0.0, 1.0); col = mix(col, col * col * (3.0 - 2.0 * col), 0.58);   // firm blacks and a real S-curve: the picture was milky
  col = mix(vec3(l), col, 1.2) * mix(vec3(0.95, 1.0, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.1, 0.8, l));
  col *= mix(vec3(1.0), vec3(1.13, 1.0, 0.8), uWarm * (0.35 + 0.65 * smoothstep(0.05, 0.6, l)));   // golden hour: the light itself is orange
  col *= 1.0 - uVig * r2 * 1.7;
  // High g: vision greys and tunnels; negative g: red. Hits flash.
  float tunnel = smoothstep(0.75 - uG * 0.7, 0.95 - uG * 0.5, sqrt(r2) * 1.6) * step(0.001, uG);
  col = mix(col, vec3(dot(col, vec3(0.33))) * 0.75, uG * 0.6) * (1.0 - tunnel * 0.7);
  col = mix(col, vec3(0.5, 0.02, 0.0), uRed * 0.6) + vec3(1.0, 0.35, 0.1) * uFlash * (0.25 + r2);
  col += (fract(sin(dot(gl_FragCoord.xy + uT * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;
const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
class QuadPass extends Pass {
  constructor(frag, uniforms, before) { super(); this.uniforms = uniforms; this.before = before; this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader: frag, depthTest: false, depthWrite: false })); }
  render(renderer, write, read) { this.uniforms.tDiffuse.value = read.texture; this.before?.(read); renderer.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(renderer); }
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 1e-5); // only switches the shared air on
  const camera = new THREE.PerspectiveCamera(60, 1, 2, 160000);

  const sky = new Sky(); sky.scale.setScalar(150000); scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 700 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer), probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), probeCam = new THREE.PerspectiveCamera(20, 1, 1, 400000), px = new Float32Array(64);
  const skyScene = new THREE.Scene();
  let envRT = null, time = TIMES.golden;

  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) noise[i * 4] = Math.random() * 256;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) noise[(y * 256 + x) * 4 + 1] = noise[(((y - 17) & 255) * 256 + ((x - 37) & 255)) * 4]; // lets one fetch give two layers of 3D noise
  const noiseTex = new THREE.DataTexture(noise, 256, 256); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.needsUpdate = true; AIR.uNoise.value = noiseTex;

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // The player's own aircraft seen from its cockpit is drawn in a second pass (layer 1): its own depth range, so parts a hand's width from the eye
  // are not cut off, squeezed into the front of the depth buffer so it always lies in front of the world; and a shadow map tight enough for canopy frames.
  const pitCam = new THREE.PerspectiveCamera(), pit = new RenderPass(scene, pitCam), pitDraw = pit.render.bind(pit); pitCam.layers.set(1); sun.layers.enable(1); pit.clear = false; pit.enabled = false; composer.addPass(pit);
  pit.render = (...a) => { const sc = sun.shadow.camera, sh = sun.shadow, e = pitCam.projectionMatrix.elements;
    pitCam.position.copy(camera.position); pitCam.quaternion.copy(camera.quaternion); pitCam.fov = camera.fov; pitCam.aspect = camera.aspect; pitCam.near = 0.05; pitCam.far = 80; pitCam.updateProjectionMatrix();
    for (const i of [2, 6, 10, 14]) e[i] = e[i] * 0.02 - e[i + 1] * 0.98; pitCam.projectionMatrixInverse.copy(pitCam.projectionMatrix).invert();
    sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.updateProjectionMatrix(); sh.normalBias = 0.012; pitDraw(...a); sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.updateProjectionMatrix(); sh.normalBias = 0.08; };
  const cloudU = { ...AIR, tDiffuse: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uNear: { value: 2 }, uFar: { value: 1 }, uFrame: { value: 0 }, uSteps: { value: 28 }, uCamPos: { value: new THREE.Vector3() } };
  const clouds = new QuadPass(CLOUD_FRAG, cloudU, read => { cloudU.tDepth.value = read.depthTexture; cloudU.uInvProj.value.copy(camera.projectionMatrixInverse); cloudU.uCamWorld.value.copy(camera.matrixWorld); cloudU.uCamPos.value.copy(camera.position); cloudU.uNear.value = camera.near; cloudU.uFar.value = camera.far; cloudU.uFrame.value = (cloudU.uFrame.value + 1) % 64; });
  composer.addPass(clouds);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.6, 1.0); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const lensU = { tDiffuse: { value: null }, uT: { value: 0 }, uDistort: { value: 0.16 }, uCA: { value: 0.035 }, uGrain: { value: 0.024 }, uVig: { value: 0.34 }, uBlur: { value: 0 }, uG: { value: 0 }, uRed: { value: 0 }, uFlash: { value: 0 }, uWarm: { value: 0 }, uSunVis: { value: 0 }, uAspect: { value: 1.6 }, uRain: { value: 0 }, uBolt: { value: 0 }, uHeat: { value: 0 }, uHeatR: { value: 0.05 }, uHeatA: { value: new THREE.Vector2() }, uHeatB: { value: new THREE.Vector2() }, uSunUv: { value: new THREE.Vector2(0.5, 0.5) } };
  composer.addPass(new QuadPass(LENS_FRAG, lensU));

  let quality = 2, slow = 0, scale = 1; const sunScreen = new THREE.Vector3();
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, ratio = [0.6, 0.8, Math.min(devicePixelRatio || 1, 1.25), Math.min(Math.max(devicePixelRatio || 1, 1.5), 2)][quality] * scale;   // Ultra draws more pixels than the screen shows and lets the browser average them
    renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    cloudU.uSteps.value = [14, 20, 28, 40][quality]; bloom.enabled = quality > 0; sun.castShadow = quality > 0;
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function setTime(name) {
    time = TIMES[name] || TIMES.golden;
    const el = time.elev * Math.PI / 180, az = time.az * Math.PI / 180, dir = AIR.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); castShadows(dir);
    const u = sky.material.uniforms; u.turbidity.value = time.turbidity; u.rayleigh.value = time.rayleigh; u.mieCoefficient.value = time.mie || 0.005; lensU.uWarm.value = time.warm || 0; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(dir);
    renderer.toneMappingExposure = time.exposure;
    // Light the world with the sky itself, and read the haze colours off its horizon.
    skyScene.add(sky); envRT?.dispose(); envRT = pmrem.fromScene(skyScene, 0, 1, 400000); scene.environment = envRT.texture;
    const look = (x, y, z, out) => { probeCam.position.set(0, 0, 0); probeCam.lookAt(x, y, z); renderer.setRenderTarget(probe); renderer.render(skyScene, probeCam); renderer.readRenderTargetPixels(probe, 0, 0, 4, 4, px); renderer.setRenderTarget(null);
      let r = 0, g = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; } return out.setRGB(r / 16, g / 16, b / 16); };
    const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    const away = new THREE.Color(), toward = new THREE.Color();
    look(-dir.z, 0.03, dir.x, away); look(dir.x, 0.05, dir.z, toward); look(-dir.x * 0.3, 1, -dir.z * 0.3, AIR.uZenith.value);
    renderer.toneMapping = tm; scene.add(sky);
    AIR.uHaze.value.copy(away); AIR.uGlow.value.copy(toward).sub(away).multiplyScalar(0.9); AIR.uGlow.value.r = Math.max(0, AIR.uGlow.value.r); AIR.uGlow.value.g = Math.max(0, AIR.uGlow.value.g); AIR.uGlow.value.b = Math.max(0, AIR.uGlow.value.b);
    AIR.uHazeK.value = time.haze; AIR.uCover.value = time.cover;
    // Sunlight reddens and dims as it sinks: longer path through the air.
    const low = Math.exp(-0.22 / Math.max(Math.sin(el), 0.03));
    sun.color.setRGB(1, 0.55 + 0.45 * low, 0.25 + 0.75 * low * low); sun.intensity = time.sun * (0.35 + 0.65 * low);
    AIR.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32);
    scene.environmentIntensity = 0.9;
  }

  const lens = lensU;
  // Planar reflection for the sea: the scene drawn once more from the camera's mirror image below the water, at a third of the size, cut off at the waterline.
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), vcam = new THREE.PerspectiveCamera(), cut = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4)], mv = new THREE.Vector3(), mu = new THREE.Vector3(), ms = new THREE.Vector2(); let seaMesh;
  AIR.uReflect.value = mirror.texture;
  function reflect() {
    const on = quality >= 2 && camera.position.y > 3 && camera.position.y < 1500; AIR.uReflectOn.value = on ? 1 : 0; if (!on) return;
    seaMesh ??= scene.getObjectByName('sea'); renderer.getDrawingBufferSize(ms); mirror.setSize(Math.max(4, ms.x / 3 | 0), Math.max(4, ms.y / 3 | 0));
    vcam.copy(camera); vcam.position.y *= -1; camera.getWorldDirection(mv).add(camera.position); mv.y *= -1; mu.set(0, 1, 0).applyQuaternion(camera.quaternion); mu.y *= -1; vcam.up.copy(mu); vcam.lookAt(mv); vcam.updateMatrixWorld();
    AIR.uReflectM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    const alpha = renderer.getClearAlpha(); if (seaMesh) seaMesh.visible = false; sky.visible = false; renderer.clippingPlanes = cut; renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0);
    renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha); renderer.shadowMap.autoUpdate = true; renderer.clippingPlanes = []; sky.visible = true; if (seaMesh) seaMesh.visible = true;
  }
  function render(dt, focus) {
    AIR.uTime.value += dt; lens.uT.value = (lens.uT.value + dt) % 100;
    sky.position.copy(camera.position);
    camera.updateMatrixWorld(); sunScreen.copy(camera.position).addScaledVector(AIR.uSunDir.value, 1e5).project(camera); lens.uAspect.value = camera.aspect; // matrices first: the camera has just been moved
    const inFront = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.4 && Math.abs(sunScreen.y) < 1.4;
    lens.uSunVis.value += ((inFront ? Math.min(1, time.sun / 5) * (1 - 0.6 * Math.max(0, time.cover - 0.45) / 0.25) : 0) - lens.uSunVis.value) * (dt ? Math.min(1, dt * 6) : 1); if (inFront) lens.uSunUv.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5); // a still frame (dt 0) shows the glare a moving one would have settled to
    // Storm: rain below the cloud base, and lightning now and then.
    const storm = time === TIMES.storm; lens.uRain.value += ((storm && camera.position.y < 1900 ? 1 : 0) - lens.uRain.value) * Math.min(1, dt * 2);
    lens.uBolt.value = Math.max(0, lens.uBolt.value - dt * 3); if (storm && dt > 0 && Math.random() < dt / 11) { lens.uBolt.value = 0.5 + Math.random() * 0.4; stage.onThunder?.(); }
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(AIR.uSunDir.value, 300);
    reflect(); composer.render();
    if (dt > 0.021) slow += dt; else slow = Math.max(0, slow - dt * 0.5);   // Auto quality steps down while frames run under about 48 a second: a flight at 30 feels heavy whatever the physics does
    if (slow > 3 && !stage.lockQuality && (scale > 0.6 || quality > 0)) { if (scale > 0.6) scale -= 0.15; else quality--; slow = 0; resize(); }   // a slow computer first gets a softer picture with every effect still on (the same look everywhere), and only then fewer effects
  }
  const stage = { renderer, scene, camera, sun, lens, cloudU, pit, render, setTime, resize, get time() { return time; }, get quality() { return quality; }, set quality(q) { quality = q; scale = 1; resize(); }, get scale() { return scale; }, lockQuality: false };
  setTime('golden');
  return stage;
}
