// The stage: renderer, sky lit by an atmosphere model, sun and haze, raymarched clouds, and the lens.
// The six things that carry the look live here and in world.js: erosion terrain, PBR materials, wave shader,
// atmospheric scattering, volumetric clouds, motion blur + colour grading.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { createPost, cloudVolume, MOVERS } from './post.js';
import { terrainHeight, RELIEF } from './terrain.js';

// Uniforms every material shares: where the sun is and what the air looks like.
export const AIR = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(0.6, 0.7, 0.8) }, uGlow: { value: new THREE.Color(1, 0.7, 0.4) },
  uZenith: { value: new THREE.Color(0.2, 0.4, 0.8) }, uHazeK: { value: 0.00004 }, uTime: { value: 0 }, uNoise: { value: null }, uVol: { value: null }, uCover: { value: 0.4 },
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
uniform vec3 uSunDir, uSunCol, uHaze, uGlow, uZenith; uniform float uHazeK, uTime, uCover; uniform sampler2D uNoise, uShade, uReflect; uniform sampler3D uVol; uniform vec4 uShadeBox; uniform mat4 uReflectM; uniform float uReflectOn;
// 1 in sunlight, 0 where a mountain stands between this point and the sun.
float sunlit(vec3 wp) { return smoothstep(-14.0, 30.0, wp.y - texture2D(uShade, (wp.xz - uShadeBox.xy) * uShadeBox.zw).r); }
float noise3(vec3 x) { vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy; vec2 rg = textureLod(uNoise, (uv + 0.5) / 256.0, 0.0).yx; return mix(rg.x, rg.y, f.z); }
const float CLOUD_LO = 1900.0, CLOUD_HI = 3900.0;
// How thick the cloud is at a point: banks a few kilometres across, heaped into towers with flat bases, their edges eaten into wisps (fine 1; 0 leaves the wisps out).
float cloudAt(vec3 p, float fine) {
  float h = (p.y - CLOUD_LO) / (CLOUD_HI - CLOUD_LO); if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 11.0, 0.0, uTime * 5.0);
  float bank = clamp((textureLod(uVol, vec3(q.xz * 0.000021, 0.31), 0.0).r - 0.42) * 4.5, 0.0, 1.0), tall = 0.3 + 0.7 * bank * bank;
  float n = textureLod(uVol, q * vec3(0.000085, 0.00012, 0.000085), 0.0).r * 0.62 + textureLod(uVol, q * vec3(0.00031, 0.00036, 0.00031) + 0.5, 0.0).r * 0.38;                           // the heap, and the towers standing on it
  float up = h / tall, d = (n - 0.53) * 4.6 + 0.5 - (1.0 - uCover * (0.3 + 1.5 * bank)) - 0.5 * (1.0 - smoothstep(0.0, 0.06, h)) - 0.55 * up * up; if (d <= 0.0) return 0.0;
  if (fine > 0.0) { vec3 w = textureLod(uVol, q * 0.0011 + 0.3, 0.0).gba, x = textureLod(uVol, q * 0.0047, 0.0).gba; d -= (0.75 - (w.x * 0.5 + w.y * 0.3 + w.z * 0.2)) * 0.62 * (1.0 - smoothstep(0.0, 0.7, d)) + (0.5 - x.x) * 0.16 * (1.0 - smoothstep(0.0, 0.4, d)); } else d -= 0.1;
  return clamp(d * 3.6, 0.0, 1.0);
}
// Sunlight left after the cloud deck, for a point on the ground or sea: the same clouds the sky shows, seen along the sun's ray.
float cloudShadow(vec3 wp) { return 1.0 - 0.75 * cloudAt(wp + uSunDir * ((CLOUD_LO + 480.0 - wp.y) / max(uSunDir.y, 0.12)), 0.0); }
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
  golden: { elev: 8, az: 318, turbidity: 8, rayleigh: 3, haze: 0.000028, cover: 0.4, exposure: 0.55, sun: 7, warm: 0.45, mie: 0.005 },
  day: { elev: 42, az: 200, turbidity: 3, rayleigh: 1.1, haze: 0.000014, cover: 0.36, exposure: 0.42, sun: 6 },
  dusk: { elev: 3, az: 300, turbidity: 10, rayleigh: 3.4, haze: 0.000034, cover: 0.46, exposure: 0.8, sun: 6, warm: 0.6, mie: 0.006 },
  storm: { elev: 24, az: 160, turbidity: 14, rayleigh: 0.7, haze: 0.00007, cover: 0.66, exposure: 0.45, sun: 2.2 }
};

const GROUND = { temperate: [0.1, 0.13, 0.1], winter: [0.62, 0.66, 0.72], desert: [0.36, 0.27, 0.16] };   // how much light the land sends back up, by climate
const LENS_FRAG = `
uniform sampler2D tDiffuse; uniform float uT, uDistort, uCA, uGrain, uVig, uBlur, uShutter, uG, uRed, uFlash, uWarm, uSunVis, uAspect, uRain, uBolt, uHeat, uHeatR, uExposure; uniform vec2 uSunUv, uHeatA, uHeatB; varying vec2 vUv;
//DEPTH
#include <tonemapping_pars_fragment>
vec2 bend(vec2 uv, float k) { vec2 c = uv - 0.5; return 0.5 + c * (1.0 + k * dot(c, c)) / (1.0 + k * 0.5); } // barrel distortion, corners stay put
vec3 film(vec3 c) { c = clamp(AgXToneMapping(c * 1.35), 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 c = vUv - 0.5; float r2 = dot(c, c);
  if (uHeat > 0.0) { // hot air behind your own engine bends what is seen through it: the picture shimmers along the line from the nozzle (A) to the end of the wake (B)
    // shortcut: done on the finished picture, so it also wobbles anything in front of the wake; give it the depth buffer if that ever shows
    vec2 pa = (vUv - uHeatA) * vec2(uAspect, 1.0), ba = (uHeatB - uHeatA) * vec2(uAspect, 1.0); float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float w = uHeat * (1.0 - smoothstep(0.0, uHeatR * (0.7 + h), length(pa - ba * h))) * (1.0 - 0.55 * h);
    c += w * 0.0042 * vec2(sin(vUv.y * 210.0 + uT * 37.0) + sin(vUv.y * 83.0 - uT * 23.0), cos(vUv.x * 170.0 - uT * 29.0)); }
  vec2 uv = bend(0.5 + c, uDistort); float z = zAt(ivec2(uv * uSize)); vec3 col = texture2D(tDiffuse, uv).rgb;
  col.r += texture2D(tDiffuse, bend(0.5 + c, uDistort * (1.0 + uCA))).r - col.r; col.b += texture2D(tDiffuse, bend(0.5 + c, uDistort * (1.0 - uCA))).b - col.b;
  if (uBlur * uShutter > 0.0 && !(uPit > 0.0 && z < 1.0)) { // motion blur: how far this point has moved across the picture since the last frame, and the light it left on the way while the shutter was open
    vec3 v = ray(uv) * min(z, 1e6); vec4 was = uBack * vec4(v, 1.0);
    for (int i = 0; i < ${MOVERS}; i++) if (distance(v, uMov[i].xyz) < uMov[i].w && dot(uMovG[i].xyz, v) + uMovG[i].w > 0.0) { was += uMovD[i]; break; }
    vec2 go = (uv - (was.xy / max(was.w, 1e-3) * 0.5 + 0.5)) * uShutter * uBlur * step(1e-3, was.w); float far = length(go * vec2(uAspect, 1.0)); go *= min(1.0, 0.045 / max(far, 1e-5));
    if (far * uSize.y > 1.0) { float j = ign(gl_FragCoord.xy), W = 1.0;
      for (int i = 0; i < 7; i++) { vec2 p = uv + go * ((float(i) + j) / 7.0 - 0.5); float zp = zAt(ivec2(p * uSize)), w = zp < z * 0.8 ? 0.0 : 1.0; col += texture2D(tDiffuse, p).rgb * w; W += w; }   // something nearer than this point does not smear over it
      col /= W; } }
  col = film(col + texture2D(tBloom, uv).rgb * 0.05);
  // The sun in the lens: a glow, a streak across the frame and faint reflections inside the glass. It dims when something covers the sun.
  if (uSunVis > 0.0) {
    float seen = uSunVis * smoothstep(0.55, 0.95, dot(film(texture2D(tDiffuse, clamp(uSunUv, 0.0, 1.0)).rgb), vec3(0.3333)));
    vec2 sd = (vUv - uSunUv) * vec2(uAspect, 1.0); float d = length(sd);
    vec3 glare = vec3(1.0, 0.82, 0.58) * 0.022 / (d * d * 9.0 + 0.012) + vec3(1.0, 0.66, 0.36) * pow(max(1.0 - abs(sd.y) * 26.0, 0.0), 3.0) * 0.06 / (abs(sd.x) * 2.5 + 0.25);
    for (int i = 0; i < 3; i++) { float k = 0.45 + float(i) * 0.42; vec2 g = (vUv - (0.5 + (0.5 - uSunUv) * k)) * vec2(uAspect, 1.0); float rr = 0.035 + float(i) * 0.03; glare += vec3(0.5, 0.8, 1.0 - float(i) * 0.3) * 0.045 * smoothstep(rr, rr * 0.82, length(g)) * smoothstep(rr * 0.45, rr * 0.8, length(g)); }
    col += texture2D(tBeam, vUv).rgb * vec3(1.0, 0.86, 0.66) * 1.9 * uSunVis * smoothstep(1.1, 0.15, d);   // sun shafts: see SHAFT in post.js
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
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.6);   // the film curve rolls off softly toward white; this gives the middle its punch back
  col = mix(vec3(l), col, 1.4) * mix(vec3(0.95, 1.0, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.1, 0.8, l));
  col *= mix(vec3(1.0), vec3(1.13, 1.0, 0.8), uWarm * (0.35 + 0.65 * smoothstep(0.05, 0.6, l)));   // golden hour: the light itself is orange
  col *= 1.0 - uVig * r2 * 1.7;
  // High g: vision greys and tunnels; negative g: red. Hits flash.
  float tunnel = smoothstep(0.75 - uG * 0.7, 0.95 - uG * 0.5, sqrt(r2) * 1.6) * step(0.001, uG);
  col = mix(col, vec3(dot(col, vec3(0.33))) * 0.75, uG * 0.6) * (1.0 - tunnel * 0.7);
  col = mix(col, vec3(0.5, 0.02, 0.0), uRed * 0.6) + vec3(1.0, 0.35, 0.1) * uFlash * (0.25 + r2);
  col += (fract(sin(dot(gl_FragCoord.xy + uT * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const ms = new THREE.Vector2(), scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 1e-5); // only switches the shared air on
  const camera = new THREE.PerspectiveCamera(60, 1, 2, 160000);

  const sky = new Sky(); sky.scale.setScalar(150000); sky.renderOrder = 9; sky.material.fragmentShader = sky.material.fragmentShader.replace(/}\s*$/, ' gl_FragColor.a = 0.0; }'); scene.add(sky);   // last of the solid things: only where nothing covers it
  const sun = new THREE.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 700 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer), probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), probeCam = new THREE.PerspectiveCamera(20, 1, 1, 400000), px = new Float32Array(64);
  const skyScene = new THREE.Scene(), floor = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 12, 0, 6.2832, 1.63, 1.52), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })), veil = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, transparent: true }));   // veil: the clouds' share of the skylight, which is white, not blue; floor: the land and sea as the sky's lower half, so light comes up off the ground onto bellies and under wings
  let envRT = null, time = TIMES.golden;

  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) noise[i * 4] = Math.random() * 256;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) noise[(y * 256 + x) * 4 + 1] = noise[(((y - 17) & 255) * 256 + ((x - 37) & 255)) * 4]; // lets one fetch give two layers of 3D noise
  const noiseTex = new THREE.DataTexture(noise, 256, 256); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.needsUpdate = true; AIR.uNoise.value = noiseTex; AIR.uVol.value = cloudVolume();

  // The player's own aircraft seen from its cockpit is drawn in a second pass (layer 1): its own depth range, so parts a hand's width from the eye
  // are not cut off, squeezed into the front of the depth buffer so it always lies in front of the world; and a shadow map tight enough for canopy frames.
  const pitCam = new THREE.PerspectiveCamera(); pitCam.layers.set(1); sun.layers.enable(1); const sc = sun.shadow.camera, sh = sun.shadow;
  const pit = { enabled: false, get on() { return this.enabled; }, camera: pitCam, before() { const e = pitCam.projectionMatrix.elements;
    pitCam.position.copy(camera.position); pitCam.quaternion.copy(camera.quaternion); pitCam.fov = camera.fov; pitCam.aspect = camera.aspect; pitCam.near = 0.05; pitCam.far = 80; pitCam.updateProjectionMatrix();
    for (const i of [2, 6, 10, 14]) e[i] = e[i] * 0.02 - e[i + 1] * 0.98; pitCam.projectionMatrixInverse.copy(pitCam.projectionMatrix).invert();
    sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.updateProjectionMatrix(); sh.normalBias = 0.012; }, after() { sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.updateProjectionMatrix(); sh.normalBias = 0.08; } };
  const lensU = { uT: { value: 0 }, uDistort: { value: 0.16 }, uCA: { value: 0.035 }, uGrain: { value: 0.018 }, uVig: { value: 0.2 }, uBlur: { value: 1 }, uShutter: { value: 0 }, uExposure: { value: 1 }, uG: { value: 0 }, uRed: { value: 0 }, uFlash: { value: 0 }, uWarm: { value: 0 }, uSunVis: { value: 0 }, uAspect: { value: 1.6 }, uRain: { value: 0 }, uBolt: { value: 0 }, uHeat: { value: 0 }, uHeatR: { value: 0.05 }, uHeatA: { value: new THREE.Vector2() }, uHeatB: { value: new THREE.Vector2() }, uSunUv: { value: new THREE.Vector2(0.5, 0.5) } };
  lensU.toneMappingExposure = lensU.uExposure;
  const post = createPost(renderer, scene, camera, { AIR, airGlsl: AIR_GLSL, lensFrag: LENS_FRAG, lensU, pit });

  let quality = 2, scale = 1; const sunScreen = new THREE.Vector3();
  function resize() {   // the canvas always has the screen's own pixels; the world is drawn at a share of them and enlarged (Ultra: at more of them, and averaged down by the browser)
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, dpr = devicePixelRatio || 1, out = quality > 2 ? Math.min(Math.max(dpr, 1.5), 2) : Math.min(dpr, 1.25), k = [0.55, 0.75, 1, 1][quality] * scale;
    renderer.setPixelRatio(out); renderer.setSize(w, h, false); renderer.getDrawingBufferSize(ms); post.setSize(Math.max(8, Math.round(ms.x * k)), Math.max(8, Math.round(ms.y * k)), ms.x, ms.y, quality);
    camera.aspect = w / h; camera.updateProjectionMatrix(); const px = quality ? 2048 : 1024; if (sun.shadow.mapSize.x !== px) { sun.shadow.mapSize.set(px, px); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function setTime(name, land = 'temperate') {
    time = TIMES[name] || TIMES.golden;
    const el = time.elev * Math.PI / 180, az = time.az * Math.PI / 180, dir = AIR.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); castShadows(dir);
    const u = sky.material.uniforms; u.turbidity.value = time.turbidity; u.rayleigh.value = time.rayleigh; u.mieCoefficient.value = time.mie || 0.005; lensU.uWarm.value = time.warm || 0; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(dir);
    lensU.uExposure.value = time.exposure;
    // Light the world with the sky itself, and read the haze colours off its horizon.
    skyScene.add(sky);
    const look = (x, y, z, out) => { probeCam.position.set(0, 0, 0); probeCam.lookAt(x, y, z); renderer.setRenderTarget(probe); renderer.render(skyScene, probeCam); renderer.readRenderTargetPixels(probe, 0, 0, 4, 4, px); renderer.setRenderTarget(null);
      let r = 0, g = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; } return out.setRGB(r / 16, g / 16, b / 16); };
    const away = new THREE.Color(), toward = new THREE.Color();
    look(-dir.z, 0.03, dir.x, away); look(dir.x, 0.05, dir.z, toward); look(-dir.x * 0.3, 1, -dir.z * 0.3, AIR.uZenith.value);
    scene.add(sky);
    AIR.uHaze.value.copy(away); AIR.uGlow.value.copy(toward).sub(away).multiplyScalar(0.9); AIR.uGlow.value.r = Math.max(0, AIR.uGlow.value.r); AIR.uGlow.value.g = Math.max(0, AIR.uGlow.value.g); AIR.uGlow.value.b = Math.max(0, AIR.uGlow.value.b);
    AIR.uHazeK.value = time.haze; AIR.uCover.value = time.cover;
    // Sunlight reddens and dims as it sinks: longer path through the air.
    const low = Math.exp(-0.22 / Math.max(Math.sin(el), 0.03));
    sun.color.setRGB(1, 0.55 + 0.45 * low, 0.25 + 0.75 * low * low); sun.intensity = time.sun * (0.35 + 0.65 * low);
    AIR.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32);
    scene.environmentIntensity = 0.9;
    floor.material.color.setRGB(...(GROUND[land] || GROUND.temperate)).multiply(new THREE.Color().copy(sun.color).multiplyScalar(sun.intensity * Math.sin(el) / Math.PI).add(AIR.uZenith.value));
    { const Z = AIR.uZenith.value, w = (Z.r * 0.3 + Z.g * 0.6 + Z.b * 0.1) * 1.5; veil.material.color.setRGB(w * 1.04, w, w * 0.96); veil.material.opacity = Math.min(0.85, time.cover * 1.2); }
    skyScene.add(sky, veil, floor); envRT?.dispose(); envRT = pmrem.fromScene(skyScene, 0, 1, 400000); scene.environment = envRT.texture; skyScene.remove(floor, veil); scene.add(sky);
  }

  const lens = lensU;
  // Planar reflection for the sea: the scene drawn once more from the camera's mirror image below the water, at a third of the size, cut off at the waterline.
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), vcam = new THREE.PerspectiveCamera(), cut = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4)], mv = new THREE.Vector3(), mu = new THREE.Vector3(); let seaMesh;
  AIR.uReflect.value = mirror.texture;
  function reflect() {
    const on = quality >= 1 && camera.position.y > 3 && camera.position.y < 1500; AIR.uReflectOn.value = on ? 1 : 0; if (!on) return;
    seaMesh ??= scene.getObjectByName('sea'); { const k = [0, 0.22, 0.33, 0.4][quality] * Math.max(scale, 0.7); mirror.setSize(Math.max(4, ms.x * k | 0), Math.max(4, ms.y * k | 0)); }
    vcam.copy(camera); if (camera.view?.enabled) { vcam.projectionMatrix.elements[8] *= -1; vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert(); } vcam.position.y *= -1;   // the mirror's picture is the other way round, so the menu's sideways shift of the view is too
    camera.getWorldDirection(mv).add(camera.position); mv.y *= -1; mu.set(0, 1, 0).applyQuaternion(camera.quaternion); mu.y *= -1; vcam.up.copy(mu); vcam.lookAt(mv); vcam.updateMatrixWorld();
    AIR.uReflectM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    const alpha = renderer.getClearAlpha(); if (seaMesh) seaMesh.visible = false; sky.visible = false; renderer.clippingPlanes = cut; renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0);
    renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha); renderer.shadowMap.autoUpdate = true; renderer.clippingPlanes = []; sky.visible = true; if (seaMesh) seaMesh.visible = true;
  }
  function render(dt, focus, movers = []) {
    AIR.uTime.value += dt; lens.uT.value = (lens.uT.value + dt) % 100;
    sky.position.copy(camera.position);
    camera.updateMatrixWorld(); sunScreen.copy(camera.position).addScaledVector(AIR.uSunDir.value, 1e5).project(camera); lens.uAspect.value = camera.aspect; // matrices first: the camera has just been moved
    const inFront = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.4 && Math.abs(sunScreen.y) < 1.4;
    lens.uSunVis.value += ((inFront ? Math.min(1, time.sun / 5) * (1 - 0.6 * Math.max(0, time.cover - 0.45) / 0.25) : 0) - lens.uSunVis.value) * (dt ? Math.min(1, dt * 6) : 1); if (inFront) lens.uSunUv.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5); // a still frame (dt 0) shows the glare a moving one would have settled to
    // Storm: rain below the cloud base, and lightning now and then.
    const storm = time === TIMES.storm; lens.uRain.value += ((storm && camera.position.y < 1900 ? 1 : 0) - lens.uRain.value) * Math.min(1, dt * 2);
    lens.uBolt.value = Math.max(0, lens.uBolt.value - dt * 3); if (storm && dt > 0 && Math.random() < dt / 11) { lens.uBolt.value = 0.5 + Math.random() * 0.4; stage.onThunder?.(); }
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(AIR.uSunDir.value, 300);
    timed(() => { reflect(); post.render(dt, movers); }); pace(dt);
  }
  // Auto quality: the size of the picture the world is drawn at follows how long frames take, down when they run late and back up when the graphics have time to spare.
  // Where the browser can time the graphics chip, a slow processor is not mistaken for slow graphics.
  const gl = renderer.getContext(), clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let q = null, asked = false, gpu = 0, avg = 1 / 60, wait = 0, calm = 0, patience = 6;
  function timed(draw) { const run = clock && !q; if (run) { q = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, q); } draw(); if (run) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked = true; }
    else if (asked && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) { const s = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e9; gpu = gpu ? gpu + (s - gpu) * 0.2 : s; } gl.deleteQuery(q); q = null; asked = false; } }
  function pace(dt) {
    if (stage.lockQuality || dt <= 0) return; avg += (dt - avg) * 0.06; wait += dt; if (wait < 1.5) return;                    // a new size gets a moment to settle before it is judged
    const late = avg > 1 / 52 && (!gpu || gpu > avg * 0.55), spare = avg < 1 / 50 && (gpu ? gpu < 0.0105 : true); calm = spare ? calm + dt : 0; let s = scale, k = quality;
    if (late) { s *= Math.max(0.78, 0.94 / 60 / avg); if (s < 0.5) { if (k > 0) { k--; s = 0.75; } else s = 0.5; } if (calm === 0 && wait < 8) patience = Math.min(60, patience * 2); }
    else if (calm > (gpu ? 2 : patience)) { s *= 1.1; if (s > 1) { if (k < 2) { k++; s = 0.7; } else s = 1; } calm = 0; }
    if (Math.abs(s - scale) > 0.01 || k !== quality) { scale = s; quality = k; wait = 0; avg = 1 / 58; gpu = 0; resize(); stage.onPace?.(k, s); }
  }
  const stage = { renderer, scene, camera, sun, lens, pit, render, setTime, resize, get time() { return time; }, get quality() { return quality; }, set quality(q) { quality = q; scale = 1; resize(); }, get scale() { return scale; }, set scale(s) { scale = s; resize(); }, get gpu() { return gpu; }, lockQuality: false };
  setTime('golden');
  return stage;
}
