// The place: eroded islands drawn entirely on the graphics card, the sea, two airfields, a carrier, ground units.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR, AIR_GLSL, air, pie } from './gfx.js';
import { buildCarrier } from './carrier.js';
import { createTargets } from './targets.js';
import { buildTown, buildStation, seeOff } from './town.js';
import { createStock, wash } from './stock.js';
import { createCrowd } from './crowd.js';
import { createGrass } from './grass.js';
import { FIELD, PLAN, markings } from './field.js';
import { createTrees } from './trees.js';
import { createShade } from './shade.js';
export { loadTrees } from './trees.js';
import { createSkerry, HEAD } from './skerry.js';
export { loadStock } from './stock.js';
export { loadCrowd } from './crowd.js';
import { TERRAIN_GLSL, TOWN, district, HOME, ENEMY_BASE, CARRIER, BRIDGE, terrainHeight, RELIEF, dotPixels, DOTS_GLSL } from './terrain.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const DOTS = { value: new THREE.DataTexture(dotPixels(), 512, 512) }; DOTS.value.needsUpdate = true;

// Photographs of the ground seen from above (assets/ground.webp: 10 tiles of 1024 px, 2 across), kept as one texture array so the terrain shader reads any of them
// through a single sampler. Layers: 0 grass, 1 alpine meadow, 2 rock, 3 sand, 4 snow, 5 asphalt, 6 forest canopy, 7 crop rows, 8 apron concrete, 9 old tarmac. Each tile averages a quarter of white,
// so until the sheet has loaded a flat quarter-grey stands in and the land looks as it did without photographs.
const GROUND_N = 10, GROUND = { value: groundArray(new Uint8Array(GROUND_N * 4).fill(137), 1) };
function groundArray(data, size) { const t = new THREE.DataArrayTexture(data, size, size, GROUND_N); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
export function loadGround(url, size = 1024) { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(size * size * 4 * GROUND_N);
  for (let i = 0; i < GROUND_N; i++) { x.drawImage(im, (i % 2) * 1024, (i >> 1) * 1024, 1024, 1024, 0, 0, size, size); data.set(x.getImageData(0, 0, size, size).data, i * size * size * 4); }
  GROUND.value.dispose(); GROUND.value = groundArray(data, size); }; im.src = url; }

// ---------------------------------------------------------------- terrain: nested grids, heights computed in the vertex shader
const N = 128, CELLS = [12, 48, 192, 768];
function gridGeometry(gap = 0) { // gap: leave out the middle, this many cells each way, where a finer grid always lies. (N+1)^2 grid in -N/2..N/2
  const pos = [], idx = [], n = N + 1, at = (i, j) => j * n + i;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i - N / 2, 0, j - N / 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.max(Math.abs(i + 0.5 - N / 2), Math.abs(j + 0.5 - N / 2)) > gap) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  return pie(new THREE.Float32BufferAttribute(pos, 3), idx, 0.31, gap ? null : a => Math.max(Math.abs(pos[a * 3]), Math.abs(pos[a * 3 + 2])) < 12);   // a grid's middle is up to three cells from the camera
}
const HASH_GLSL = TERRAIN_GLSL.slice(TERRAIN_GLSL.indexOf('float tHash'), TERRAIN_GLSL.indexOf('float tNoise'));   // whole numbers in, one number out: each field's own crop
const BASES_GLSL = `const vec4 BASES[2] = vec4[](vec4(${HOME.x}.0, ${HOME.z}.0, ${HOME.halfLen}.0, ${HOME.elev}.0), vec4(${ENEMY_BASE.x}.0, ${ENEMY_BASE.z}.0, ${ENEMY_BASE.halfLen}.0, ${ENEMY_BASE.elev}.0));`;
// Heights and facings for each grid are worked out once, into a picture of one pixel per corner, and again only when the grid moves on with the camera. The shader that places the
// corners then reads one pixel each, where it used to run the whole landscape formula five times over, every frame, and again for the sea's mirror picture.
const HEIGHTS = `uniform float uCell; uniform vec2 uCentre;\n${TERRAIN_GLSL}
  void main() { vec2 p = (floor(gl_FragCoord.xy) - ${N / 2}.0) * uCell + uCentre; float e = uCell * 0.6; gl_FragColor = vec4(terrainH(p), terrainH(p - vec2(e, 0.0)) - terrainH(p + vec2(e, 0.0)), terrainH(p - vec2(0.0, e)) - terrainH(p + vec2(0.0, e)), 1.0); }`;
function terrainMaterial(cell, centre, hole, grid) {   // grid: that picture, or nothing where the graphics cannot draw into one so exact
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  return air(m, sh => {
    Object.assign(sh.uniforms, { uCell: { value: cell }, uCentre: centre, uHole: { value: hole }, uGround: GROUND, uClimate: CLIMATE, uTropic: TROPIC, uDepth: DEPTH, uDots: DOTS, uGrid: { value: grid?.texture ?? null }, uField: FIELD });
    sh.vertexShader = `uniform float uCell; uniform vec2 uCentre; varying vec3 vWp; varying vec3 vWn;\n${grid ? 'uniform highp sampler2D uGrid;' : TERRAIN_GLSL}\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec2 wxz = position.xz * uCell + uCentre; float e = uCell * 0.6;
        vec3 ht = ${grid ? `texelFetch(uGrid, ivec2(position.xz + ${N / 2}.5), 0).xyz` : 'vec3(terrainH(wxz), terrainH(wxz - vec2(e, 0.0)) - terrainH(wxz + vec2(e, 0.0)), terrainH(wxz - vec2(0.0, e)) - terrainH(wxz + vec2(0.0, e)))'}; float hC = ht.x;
        if (max(abs(position.x), abs(position.z)) > ${N / 2}.0 - 0.5) { bool sideways = abs(position.x) > ${N / 2}.0 - 0.5; float c = sideways ? position.z : position.x, c0 = floor(c / 4.0) * 4.0, k = (c - c0) / 4.0;   // the rim follows the straight edges of the next, four times coarser grid, or daylight shows between the two
          if (k > 0.0) { vec2 a = sideways ? vec2(position.x, c0) : vec2(c0, position.z), b = sideways ? vec2(position.x, c0 + 4.0) : vec2(c0 + 4.0, position.z); hC = mix(${grid ? `texelFetch(uGrid, ivec2(a + ${N / 2}.5), 0).x, texelFetch(uGrid, ivec2(b + ${N / 2}.5), 0).x` : 'terrainH(a * uCell + uCentre), terrainH(b * uCell + uCentre)'}, k); } }
        vec3 objectNormal = normalize(vec3(ht.y, 2.0 * e, ht.z)); vWn = objectNormal;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(wxz.x, (hC < 0.0 ? hC * 2.0 - 1.0 : hC), wxz.y); vWp = vec3(wxz.x, hC, wxz.y);`);
    sh.fragmentShader = `uniform vec4 uHole; uniform vec4 uClimate; uniform float uTropic; uniform sampler2D uDepth; uniform highp sampler2DArray uGround; uniform sampler2D uField; varying vec3 vWp; varying vec3 vWn;\nuniform sampler2D uReliefN; uniform vec4 uReliefBox; uniform float uReliefOn;\n${HASH_GLSL}\n${DOTS_GLSL}\n${BASES_GLSL}
      // A photograph of the ground (layer L of the sheet) at three sizes, each far larger than life: this land is seen from a cockpit, and true-size grain would blur away.
      // One tile every 60 m close to the ground, every 420 m from a few hundred metres up, every 2.6 km from high up.
      // The result is a detail layer around 1 that multiplies the terrain's own colours. Explicit gradients, because it is called inside branches.
      float kC = 0.0;   // within a few dozen metres, the same photographs once more at hand size: straw, gravel, cracks
      vec3 gnd(vec2 p, vec2 dx, vec2 dy, float L, float kN, float kF) {
        vec3 c = textureGrad(uGround, vec3(p / 420.0, L), dx / 420.0, dy / 420.0).rgb;
        if (kN > 0.01) c = mix(c, textureGrad(uGround, vec3(p / 60.0, L), dx / 60.0, dy / 60.0).rgb, kN);
        if (kF > 0.01) { const mat2 R = mat2(0.8, -0.6, 0.6, 0.8); c = mix(c, textureGrad(uGround, vec3(R * p / 2600.0, L), R * dx / 2600.0, R * dy / 2600.0).rgb, kF); }
        c *= 4.0; if (kC > 0.01) { const mat2 R = mat2(0.6, -0.8, 0.8, 0.6); c *= mix(vec3(1.0), textureGrad(uGround, vec3(R * p / 7.3, L), R * dx / 7.3, R * dy / 7.3).rgb * 4.0, kC * 0.75); }
        return c; }
      ${HEAD}
      vec3 mown(vec3 land, vec3 photo) { return mix(vec3(0.088, 0.135, 0.046) * photo, land, clamp(uClimate.x + uClimate.y + uTropic, 0.0, 0.9)); }   // kept grass: gardens and the airfield
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vWp.x - uHole.x) < uHole.z && abs(vWp.z - uHole.y) < uHole.z) discard;         // a finer grid draws this part
        if (vWp.y < -4.0) discard;                                                                                         // sea bed: the sea lies over it
        if (vWp.y < 9.0 && distance(vWp, cameraPosition) > 500.0 && textureLod(uDepth, (vWp.xz - uReliefBox.xy) * uReliefBox.zw, 0.0).r < -0.1) discard;     // far off the mesh is too coarse to follow the coast: what is really water is left to the sea
        vec4 rl = texture2D(uReliefN, (vWp.xz - uReliefBox.xy) * uReliefBox.zw); vec3 nMap = vec3(rl.r * 2.0 - 1.0, 0.0, rl.g * 2.0 - 1.0); nMap.y = sqrt(max(1.0 - dot(nMap.xz, nMap.xz), 0.01));   // the baked normal carries gullies the far mesh is too coarse to hold
        float skyVis = mix(1.0, rl.b, uReliefOn);
        vec3 nGeo = normalize(mix(normalize(vWn), nMap, uReliefOn)); float slope = 1.0 - nGeo.y, h = vWp.y, dCam = distance(vWp, cameraPosition), nearK = 1.0 - smoothstep(350.0, 2200.0, dCam); // fine grain is dropped with distance, before it turns to shimmer
        vec3 dpx = dFdx(vWp), dpy = dFdy(vWp); kC = 1.0 - smoothstep(12.0, 75.0, dCam); float kN = 1.0 - smoothstep(300.0, 1500.0, dCam), kF = smoothstep(4000.0, 14000.0, dCam);                  // which sizes of the ground photographs show at this distance
        float nBig = sFbm(vWp.xz / 1100.0), nMid = sFbm(vWp.xz / 95.0), nFine = mix(0.5, sNoise(vWp.xz / 6.0), nearK), moist = sNoise(vWp.xz / 430.0 + 31.7) * 0.6 + nBig * 0.4;
        vec3 dA = sNoiseD(vWp.xz / 46.0), dB = sNoiseD(vWp.xz / 9.0); dB.x = mix(0.5, dB.x, nearK);
        // Ground cover: lush where it is wet and low, dry and brown toward the heights, never one flat green.
        vec3 grass = mix(vec3(0.2, 0.17, 0.07), vec3(0.07, 0.12, 0.034), smoothstep(0.36, 0.6, moist));
        grass = mix(grass, vec3(0.135, 0.112, 0.066), smoothstep(420.0, 1150.0, h + dA.x * 220.0)) * (0.86 + 0.28 * nFine);
        grass = mix(grass, vec3(0.3, 0.235, 0.14) * (0.8 + 0.4 * nFine), uClimate.y * 0.92);                                                               // uClimate: x winter, y desert, z autumn, w spring; uTropic: a hot, wet coast. The land keeps its shape; its cover changes
        vec3 forest = mix(vec3(0.022, 0.052, 0.022), vec3(0.075, 0.08, 0.04), uClimate.y);
        if (uClimate.z + uClimate.w + uTropic > 0.0) {
          float leafy = 1.0 - smoothstep(420.0, 950.0, h + dA.x * 240.0), tone = sNoise(vWp.xz / 38.0 + 7.3) * 0.6 + dB.x * 0.4;                                       // broadleaf woods low down, spruce above: only the leaves turn with the year
          grass = mix(grass, mix(vec3(0.27, 0.185, 0.06), vec3(0.17, 0.135, 0.042), smoothstep(0.36, 0.6, moist)) * (0.86 + 0.28 * nFine), uClimate.z * 0.85);
          grass = mix(grass, vec3(0.105, 0.195, 0.034) * (0.86 + 0.28 * nFine), uClimate.w * 0.75 * (1.0 - smoothstep(650.0, 1200.0, h)));
          grass = mix(grass, vec3(0.055, 0.13, 0.026) * (0.86 + 0.28 * nFine), uTropic * 0.9);
          forest = mix(forest, mix(mix(vec3(0.2, 0.04, 0.012), vec3(0.33, 0.16, 0.018), smoothstep(0.3, 0.62, tone)), vec3(0.06, 0.075, 0.02), smoothstep(0.72, 0.85, nMid)), uClimate.z * leafy);
          forest = mix(forest, mix(vec3(0.075, 0.135, 0.022), vec3(0.6, 0.36, 0.42), smoothstep(0.6, 0.72, tone) * 0.8), uClimate.w * leafy);                         // spring: new leaves, and wild cherry in flower
          forest = mix(forest, vec3(0.02, 0.066, 0.014), uTropic); }
        forest *= 0.6 + 0.8 * dB.x;
        vec3 rock = mix(vec3(0.1, 0.095, 0.09), vec3(0.3, 0.27, 0.235), nMid) * mix(vec3(1.0), vec3(1.5, 1.05, 0.7), uClimate.y) * mix(vec3(1.0), vec3(0.5, 0.53, 0.46), uTropic) * (0.7 + 0.6 * dB.x) * (0.84 + 0.16 * sin(h * 0.09 + nMid * 9.0) * (1.0 - smoothstep(900.0, 3200.0, dCam))); // bare rock, in strata (near only: far off, bands drawn across the coarse ground mesh turn into hatching)
        vec3 sand = mix(mix(vec3(0.55, 0.49, 0.36), vec3(0.6, 0.43, 0.25), uClimate.y), vec3(0.86, 0.8, 0.66), uTropic) * (0.85 + 0.3 * nFine);
        float trees = smoothstep(0.42 - 0.18 * uTropic, 0.58 - 0.18 * uTropic, nMid * 0.6 + nBig * 0.5) * (1.0 - smoothstep(1000.0, 1500.0, h)) * smoothstep(8.0, 30.0, h) * (1.0 - 0.82 * uClimate.y) * (1.0 - openHead(vWp.xz));   // none on the lighthouse headland (skerry.js)
        float lush = smoothstep(0.36, 0.6, moist) * (1.0 - smoothstep(420.0, 1150.0, h + dA.x * 220.0)); vec3 turf = vec3(1.0);                             // photographs: grass where it is lush, alpine meadow where it is dry or high
        if (trees < 0.99) { turf = gnd(vWp.xz, dpx.xz, dpy.xz, uClimate.y > 0.5 ? 3.0 : lush > 0.5 ? 0.0 : 1.0, kN, kF); if (uClimate.y < 0.5 && abs(lush - 0.5) < 0.49) turf = mix(turf, gnd(vWp.xz, dpx.xz, dpy.xz, lush > 0.5 ? 1.0 : 0.0, kN, kF), min(lush, 1.0 - lush)); grass *= turf; }
        if (trees > 0.01) forest *= gnd(vWp.xz, dpx.xz, dpy.xz, 6.0, kN, kF);                                                             // tree crowns from above
        if (h < 12.0 + 12.0 * uTropic) sand *= gnd(vWp.xz, dpx.xz, dpy.xz, 3.0, kN, kF);
        vec3 col = mix(grass, forest, trees);
        // Farmland on the low, level ground: fields of pasture, stubble, plough and crop, with hedges between them.
        float farm = (1.0 - smoothstep(0.012, 0.035, slope)) * smoothstep(9.0, 16.0, h) * (1.0 - smoothstep(140.0, 220.0, h)) * (1.0 - trees) * (1.0 - uClimate.y) * (1.0 - uTropic) * (1.0 - openHead(vWp.xz));
        if (farm > 0.01) { vec2 fp = vec2(0.8 * vWp.x - 0.6 * vWp.z, 0.6 * vWp.x + 0.8 * vWp.z) / vec2(150.0, 95.0) + vec2(nBig, moist) * 3.0, fi = floor(fp), ff = fract(fp);
          float fr = tHash(int(fi.x), int(fi.y)), edge = min(min(ff.x, 1.0 - ff.x) * 150.0, min(ff.y, 1.0 - ff.y) * 95.0);
          vec3 crop = fr < 0.3 ? vec3(0.08, 0.135, 0.04) : fr < 0.55 ? vec3(0.23, 0.2, 0.085) : fr < 0.75 ? vec3(0.125, 0.092, 0.058) : vec3(0.055, 0.105, 0.042);
          crop = mix(crop, fr < 0.45 ? vec3(0.36, 0.25, 0.085) : fr < 0.85 ? vec3(0.105, 0.07, 0.042) : vec3(0.1, 0.12, 0.04), uClimate.z);                 // autumn: stubble and plough
          crop = mix(crop, fr < 0.3 ? vec3(0.09, 0.19, 0.035) : fr < 0.55 ? vec3(0.5, 0.4, 0.015) : fr < 0.75 ? vec3(0.11, 0.17, 0.05) : vec3(0.07, 0.16, 0.035), uClimate.w);   // spring: rape in flower between young corn
          vec2 fm = vec2(0.8 * vWp.x - 0.6 * vWp.z, 0.6 * vWp.x + 0.8 * vWp.z), fdx = vec2(0.8 * dpx.x - 0.6 * dpx.z, 0.6 * dpx.x + 0.8 * dpx.z), fdy = vec2(0.8 * dpy.x - 0.6 * dpy.z, 0.6 * dpy.x + 0.8 * dpy.z);
          bool along = fr > 0.5; vec3 rowsT = textureGrad(uGround, vec3((along ? fm : fm.yx) / 90.0, 7.0), (along ? fdx : fdx.yx) / 90.0, (along ? fdy : fdy.yx) / 90.0).rgb * 4.0;     // crop rows, lying along each field
          crop *= (fr < 0.3 ? rowsT * mix(vec3(1.0), turf, kC) : fr < 0.55 || fr >= 0.75 ? turf : vec3(dot(rowsT, vec3(0.333))) * mix(vec3(1.0), turf, kC)) * (0.9 + 0.2 * nFine);                              // crop, stubble or pasture, and bare furrows
          col = mix(col, mix(vec3(0.028, 0.055, 0.024) * mix(vec3(1.0), turf * 1.6, kC), crop, smoothstep(2.0, 5.5, edge)), farm); }
        col = mix(sand, col, smoothstep(1.5, 8.0 + 9.0 * uTropic, h + nFine * 3.0));
        float cliff = smoothstep(0.2 + 0.2 * uTropic, 0.38 + 0.24 * uTropic, slope + (nMid - 0.5) * 0.14);
        if (cliff > 0.01) rock *= 0.8 + 0.4 * mix(0.5, sNoise(vec2((vWp.x + vWp.z) * 0.045, h * 0.006)), 1.0 - smoothstep(900.0, 3200.0, dCam)); // streaks running down the face
        if (cliff > 0.01) { vec3 an = abs(nGeo); float wall = smoothstep(0.3, 0.55, slope);                                                               // rock faces are seen from the side: the photograph goes on the wall, so its layers lie level
          vec3 rt = gnd(vWp.xz * 1.6, dpx.xz * 1.6, dpy.xz * 1.6, 2.0, kN, kF);
          if (wall > 0.01) rt = mix(rt, mix(gnd(vWp.xy * 1.6, dpx.xy * 1.6, dpy.xy * 1.6, 2.0, kN, kF), gnd(vWp.zy * 1.6, dpx.zy * 1.6, dpy.zy * 1.6, 2.0, kN, kF), an.x / (an.x + an.z + 0.001)), wall);
          rock *= rt; }
        col = mix(col, rock, cliff);
        float snowLine = mix(1650.0 + nBig * 500.0, -260.0, uClimate.x) + (uClimate.y + uTropic) * 5000.0 - uClimate.w * 700.0 - uClimate.z * 250.0, snow = smoothstep(snowLine, snowLine + 260.0, h + dA.x * 120.0) * smoothstep(0.6, 0.36, slope) * (1.0 - 0.55 * trees * uClimate.x) * mix(1.0, smoothstep(1.0, 5.0, h), uClimate.x);   // winter: snow down to the shore, thinner under the trees
        snow *= mix(1.0, 0.8 + 0.2 * smoothstep(0.25, 0.7, nMid + dB.x * 0.3), uClimate.x);                                                              // winter: wind-blown ground shows through the thin places
        if (snow > 0.01) col = mix(col, vec3(0.86, 0.89, 0.95) * mix(1.0, 0.88 + 0.1 * nFine, uClimate.x) * mix(vec3(1.0), gnd(vWp.xz, dpx.xz, dpy.xz, 4.0, kN, kF), 0.4), snow);
        col = mix(vec3(0.2, 0.3, 0.26), col, smoothstep(-5.0, 0.5, h));                                    // seabed
        float paved = 0.0, rough = mix(mix(0.95, 0.86, cliff), 0.55, snow), wet = 1.0 - smoothstep(0.0, 2.5, h);
        vec2 tq = vWp.xz - vec2(${TOWN.x}.0, ${TOWN.z}.0);                                                   // the town: streets on a grid, trodden ground in the blocks
        vec4 B = BASES[abs(vWp.x - BASES[0].x) + abs(vWp.z - BASES[0].y) < abs(vWp.x - BASES[1].x) + abs(vWp.z - BASES[1].y) ? 0 : 1]; vec2 q = vWp.xz - B.xy; float L = B.z;                                         // the nearer airfield
        bool land_ = h > 2.5 && tq.x > -640.0 && tq.x < 1000.0 && tq.y > -420.0 && tq.y < 1840.0; vec3 st = land_ ? streets(tq) : vec3(99.0, 99.0, 0.0); vec2 ln = land_ ? lane(tq) : vec2(1e3, 0.0);
        bool town = st.z > 0.5 || min(st.x, st.y) < 6.6, strip = abs(q.x) < 30.0 && abs(q.y) < L, field = !strip && q.x > -260.0 && q.x < 640.0 && abs(q.y) < L + 160.0;
        float px = 1.0, ay = abs(q.y); vec3 plan = vec3(0.0); vec2 gs = st.xy; vec3 photo = vec3(1.0); bool way = ln.x < 4.2, garden = !town && !field && ln.x < 48.0;   // way: the road from town to the gate, and the lanes; garden: the plots of the cottages along them
        vec2 bl = floor(tq / vec2(${TOWN.px}.0, ${TOWN.pz}.0)), mid = tq - (bl + 0.5) * vec2(${TOWN.px}.0, ${TOWN.pz}.0); float road = min(gs.x, gs.y), walk = 99.0, kind = bl.x == 4.0 && bl.y == 9.0 ? 4.0 : (bl.x == 6.0 && bl.y == 10.0) || (bl.x == 8.0 && bl.y == 4.0) || (bl.x == 3.0 && bl.y == 15.0) ? 3.0 : bl.x < 2.0 ? 2.0 : dot((bl - vec2(5.0, 9.5)) / vec2(3.4, 4.6), (bl - vec2(5.0, 9.5)) / vec2(3.4, 4.6)) < 1.0 ? 0.0 : 1.0;   // the same list as district() in terrain.js
        if (town && kind > 2.5) walk = min(min(abs(length(mid) - 14.0), length(mid) - 3.4), min(abs(mid.x - mid.y), abs(mid.x + mid.y)) * 0.707) - 1.4;   // a park's walks: how far from their edge
        if (town || strip || field || way || garden) { px = max(abs(dpx.x) + abs(dpy.x), abs(dpx.z) + abs(dpy.z));
          if (field) { const vec2 size = vec2(${PLAN.w}.0, ${PLAN.d}.0); vec2 at = (q - vec2(${PLAN.x}.0, ${PLAN.z}.0)) / size; if (min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) plan = textureGrad(uField, at, dpx.xz / size, dpy.xz / size).rgb; }   // field.js: concrete, tarmac, dirt
          float S = strip ? 2.0 : 3.0;                                                                                                     // one read for all of it: every further call of gnd() is copied into the shader whole, and a slow chip pays for its length everywhere
          photo = gnd(vWp.xz * S, dpx.xz * S, dpy.xz * S, plan.r > 0.5 ? 8.0 : plan.g > 0.5 ? 9.0 : strip || (town && road < 4.1) ? 5.0 : town && (road < 6.35 || kind < 0.5 || kind == 2.0) ? 8.0 : way || walk < 0.0 ? 9.0 : 0.0, kN, kF); }
        if (garden) { float g = 1.0 - smoothstep(22.0, 42.0, ln.x + (nMid - 0.5) * 30.0); trees *= 1.0 - g; col = mix(col, mown(col, photo), g * 0.85); }
        if (town) {
          float grain = 0.75 + 0.5 * nFine;
          float fine = 1.0 - smoothstep(0.15, 0.6, px), slab = 1.0 - 0.3 * fine * (1.0 - smoothstep(0.03, 0.03 + px, min(abs(fract(vWp.x / 0.9 + 0.5) - 0.5), abs(fract(vWp.z / 0.9 + 0.5) - 0.5)) * 0.9));
          vec3 lawn = mown(col, photo), stone = vec3(0.26, 0.25, 0.235) * grain * slab * (road > 4.1 && (road < 6.35 || kind < 0.5) ? photo : vec3(1.0)), yard = kind < 0.5 ? stone * 0.85 : kind == 2.0 ? vec3(0.2, 0.195, 0.185) * grain * photo : lawn;
          if (kind == 1.0 && abs(mid.x) > 14.0) { float lot = fract(mid.y / 14.6) - 0.5, hedge = 1.0 - smoothstep(0.02, 0.05, abs(abs(lot) - 0.5)); yard = mix(mix(yard, stone, 1.0 - smoothstep(0.05, 0.06, abs(lot + 0.02))), vec3(0.03, 0.05, 0.018) * grain, hedge * 0.8); }   // paths to the doors, hedges between the plots
          if (kind > 2.5) { float e = max(px, 0.02), far_ = smoothstep(0.1, 0.45, px);                                                      // a park: gravel walks trodden pale down the middle, a stone edging, worn grass beside it
            yard = mix(yard, vec3(0.13, 0.105, 0.065) * grain * photo, 0.55 * (1.0 - smoothstep(0.1, 0.9, walk + (nMid - 0.4) * 1.1)));
            yard = mix(yard, mix(vec3(0.2, 0.165, 0.12), vec3(0.33, 0.285, 0.215), smoothstep(0.0, -0.8, walk + (nFine - 0.5) * 0.7)) * max(photo, vec3(0.74)) * (0.8 + 0.4 * nMid), 1.0 - smoothstep(-0.02, e, walk));
            yard = mix(yard, vec3(0.27, 0.26, 0.24) * grain, smoothstep(-0.02, e, walk) * (1.0 - smoothstep(0.14, 0.14 + e, walk)) * (1.0 - far_)); }
          if (st.z < 0.5) yard = col;
          vec3 tarmac = vec3(0.088, 0.087, 0.086) * grain * photo; float along = gs.x < gs.y ? vWp.z : vWp.x, cross_ = max(gs.x, gs.y), line = 0.0;
          line = (1.0 - smoothstep(0.07, 0.07 + px, road)) * step(fract(along / 6.0), 0.5) * step(9.0, cross_); line = max(line, step(5.2, cross_) * step(cross_, 8.0) * step(road, 3.6) * step(fract(road / 1.1 + 0.25), 0.5));   // the middle of the road, and crossings at every corner
          tarmac = mix(tarmac, vec3(0.5), line * 0.75 * (1.0 - smoothstep(0.4, 1.6, px)));
          paved = 1.0 - smoothstep(4.0, 4.0 + max(px, 0.05), road); col = mix(mix(yard, stone, 1.0 - smoothstep(6.3, 6.4 + px, road)), tarmac, paved); col = mix(col, vec3(0.4), (1.0 - smoothstep(0.1, 0.12 + px, abs(road - 4.1))) * 0.6 * fine); trees = 0.0; }
        if (way) { paved = 1.0; col = mix(vec3(0.105, 0.104, 0.102) * photo * (0.8 + 0.4 * nMid), vec3(0.42), (1.0 - smoothstep(0.07, 0.07 + px, ln.x)) * step(fract(ln.y / 6.0), 0.5) * 0.7 * (1.0 - smoothstep(0.4, 1.6, px))); }
        // Airfields: asphalt runway with painted markings, concrete apron with joints.
        {
          if (strip) {
            float ax = abs(q.x), end = L - abs(q.y);
            col = vec3(0.082, 0.08, 0.077) * photo + vec3(0.025) * sNoise(vWp.xz * vec2(1.5, 0.02));
            float paint = step(ax, 0.45) * step(fract(q.y / 60.0), 0.5) * step(90.0, end) + step(abs(ax - 27.5), 0.45)
              + step(6.0, end) * step(end, 36.0) * step(3.0, ax) * step(ax, 24.0) * step(fract(ax / 3.6), 0.5)
              + step(150.0, end) * step(end, 172.0) * step(8.0, ax) * step(ax, 14.0) + step(300.0, end) * step(end, 345.0) * step(7.0, ax) * step(ax, 15.0);
            col = mix(col, vec3(0.62), clamp(paint, 0.0, 1.0) * (0.55 + 0.45 * nFine));
            col *= 1.0 - 0.45 * smoothstep(12.0, 0.0, ax) * smoothstep(60.0, 320.0, end) * (1.0 - smoothstep(320.0, 700.0, end)) * sNoise(vWp.xz * vec2(0.9, 0.03)); // tyre rubber
            rough = 0.8; trees = 0.0; paved = 1.0;
          } else if (field) { trees = 0.0;
            col = mix(mown(col, photo) * (1.0 - 0.3 * kC) * (1.0 + 0.09 * sin(q.x * 0.35) * (1.0 - smoothstep(1.0, 6.0, px))), col, max(smoothstep(L + 60.0, L + 160.0, ay), max(smoothstep(-200.0, -260.0, q.x), smoothstep(605.0, 640.0, q.x))));   // mown grass, in strips
            float edge = clamp(px * 0.6, 0.1, 0.5), ragged = (nFine - 0.5) * 0.35, con = smoothstep(0.5 - edge, 0.5 + edge, plan.r + ragged), tar = smoothstep(0.5 - edge, 0.5 + edge, plan.g + ragged);
            col *= 1.0 - 0.3 * smoothstep(0.02, 0.4, plan.r + plan.g);                                                                    // the verge is worn
            if (con > 0.0) {                                                                                                                 // concrete, slab by slab: each batch dried its own shade, a few have been laid again
              vec2 j = 3.75 - abs(fract(q / 7.5) - 0.5) * 7.5, id = floor(q / 7.5); vec3 own = fract(sin(vec3(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.13)), id.x * 7.31)) * 43758.55); float near_ = 1.0 - smoothstep(2.0, 9.0, px);
              vec3 c = mix(vec3(0.315, 0.295, 0.255), vec3(0.27, 0.265, 0.25), own.y) * mix(vec3(1.0), photo, 0.9) * (1.0 + near_ * ((own.x - 0.5) * 0.24 + step(0.94, own.x) * 0.14 - step(own.x, 0.07) * 0.14)) * (0.95 + 0.1 * own.z) * (0.88 + 0.24 * nMid);
              float seam = 1.0 - smoothstep(0.025, 0.025 + max(px, 0.03), min(j.x, j.y)), stain = plan.b * (0.55 + 0.9 * sNoise(q / vec2(3.1, 5.7)));
              c *= 1.0 - seam * 0.6 * (1.0 - smoothstep(0.15, 1.3, px)) - 0.12 * near_ * (1.0 - smoothstep(0.0, 0.9, min(j.x, j.y)));             // tarred joints, and the dirt that gathers beside them
              col = mix(col, mix(c, c * vec3(0.33, 0.29, 0.245), clamp(stain, 0.0, 1.0)), con); }
            if (tar > 0.0) col = mix(col, vec3(0.105, 0.104, 0.102) * photo * (0.8 + 0.4 * nMid) * (1.0 - 0.5 * plan.b), tar);
            paved = max(con, tar);
            if (paved > 0.5) rough = 0.85;
          }
        }
        float cold = max(uClimate.x, uFlakes), film = 0.0;                                                                              // snow on what people keep clear: pushed to the sides, blown back over in tongues, worn away where wheels run
        if (cold > 0.0 && (paved > 0.0 || town)) { float run = 0.0, heap = 0.0, step_ = 0.0, foot = town ? 1.0 - smoothstep(-0.6, 0.1, walk + (nFine + dB.x - 1.0) * 0.6) : 0.0, r_ = (nFine - 0.5) + (dB.x - 0.5);
          if (strip) { run = 1.0 - 0.6 * smoothstep(10.0, 26.0, abs(q.x)); heap = smoothstep(27.6, 29.0, abs(q.x) + r_ * 2.4); }
          else if (town || way) { float road = town ? min(gs.x, gs.y) : ln.x; run = 1.0 - smoothstep(0.25, 0.6, abs(abs(road - 1.95) - 0.8) + r_ * 0.25); run = mix(run, 0.45, smoothstep(0.5, 1.5, px)); heap = smoothstep(3.1, 3.7, road + r_ * 0.9);
            if (town && road > 4.1) { float tread = 1.0 - smoothstep(6.0, 6.5, road); run = tread * 0.35; heap = 0.0;   // pavements and the walks of a park: trodden, with the prints of whoever came last
              if (tread > 0.0 && px < 0.05) { float al = gs.x < gs.y ? vWp.z : vWp.x, ac = road - 5.2; for (int i = 0; i < 3; i++) { float s_ = al / 0.72 + float(i) * 0.37, n_ = floor(s_); vec2 d_ = vec2(ac - (float(i) - 1.0) * 0.52 - (patchy(vec2(al * 0.2, float(i) * 9.0)) - 0.5) * 0.7 - (mod(n_, 2.0) - 0.5) * 0.24, (fract(s_) - 0.5) * 0.72); step_ = max(step_, 1.0 - smoothstep(0.75, 1.1, length(d_ / vec2(0.06, 0.15)))); } } } }
          else { vec3 wide = textureLod(uField, (q - vec2(${PLAN.x}.0, ${PLAN.z}.0)) / vec2(${PLAN.w}.0, ${PLAN.d}.0), 2.5).rgb; run = min(plan.b * 3.5, 1.0); heap = smoothstep(0.9, 0.62, wide.r + wide.g + r_ * 0.3); }
          film = max(blown(vWp.xz, (town && paved < 0.5 ? 1.0 : 0.62) - 0.45 * run - 0.62 * foot + 0.3 * uFlakes, px), heap) * cold * (town ? 1.0 : smoothstep(0.05, 0.5, paved));
          col = mix(col, mix(vec3(0.8, 0.83, 0.88), vec3(0.4, 0.39, 0.38), min(run * (1.0 - run) * 2.4 * step(0.5, paved) + step_ * 0.55 + foot * 0.3, 1.0)) * (0.92 + 0.16 * nFine), film * 0.94); rough = mix(rough, 0.75, film); }
        if (uWet > 0.0) { col *= 1.0 - uWet * mix(0.22, 0.5, paved) * (1.0 - snow); rough = mix(rough, mix(0.6, mix(0.34, 0.05, puddle(vWp.xz)), paved), uWet * (1.0 - snow)); }                            // wet ground is darker, and wet tarmac shines
        diffuseColor.rgb = col * (0.42 + 0.58 * cloudShadow(vWp)) * (0.4 + 0.6 * skyVis);                                         // cloud shadows drift over the land`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(rough, 0.25, wet * 0.8);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 float dull = (1.0 - paved) * (1.0 - snow) * (1.0 - uWet) * (1.0 - wet); material.specularColor *= 1.0 - 0.7 * dull; material.specularF90 = mix(1.0, 0.1, dull);`)   // grass and soil trap light between them: without this a field looked at against a low sun shone like water
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float near = clamp(1.0 - dCam / 9000.0, 0.0, 1.0);
        vec2 bump = dA.yz * ((0.12 + 0.3 * trees) * (1.0 - smoothstep(300.0, 2600.0, dCam)) + 0.2 * cliff * (1.0 - smoothstep(2500.0, 11000.0, dCam))) + dB.yz * 0.4 * near * nearK * (cliff + trees + 0.2);
        if (snow + film > 0.0 && uClimate.x + uFlakes > 0.0 && kN > 0.0) { vec2 wd = vec2(0.94, 0.34); vec3 rp = sNoiseD(vec2(dot(vWp.xz, wd) * 1.1, dot(vWp.xz, vec2(-wd.y, wd.x)) * 0.35)), lp = sNoiseD(vWp.xz * 0.31 + 5.0);                 // ripples across the wind, and soft hummocks
          bump = mix(bump, (vec2(wd.x * rp.y - wd.y * rp.z * 0.3, wd.y * rp.y + wd.x * rp.z * 0.3) * 0.16 * kC + lp.yz * 0.13) * kN * max(1.0 - paved * 0.6, 0.0) + bump * 0.3, max(snow * (1.0 - paved), film)); }
        normal = normalize(mat3(viewMatrix) * normalize(nGeo - vec3(bump.x, 0.0, bump.y) * (1.0 - snow * 0.35) * (1.0 - 0.94 * paved * uWet)));`);
  }, grid ? 'terrain' : 'terrain-formula');
}
export function createTerrain(scene, renderer) {
  const exact = renderer?.extensions.has('EXT_color_buffer_float'), quad = exact && new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { ...AIR, uCell: { value: 1 }, uCentre: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HEIGHTS, depthTest: false, depthWrite: false }));
  const geo = [gridGeometry(), gridGeometry(N / 8 - 4)], levels = CELLS.map((cell, i) => {
    const centre = { value: new THREE.Vector2(1e9, 0) }, hole = new THREE.Vector4(0, 0, -1, 0), grid = exact ? new THREE.WebGLRenderTarget(N + 1, N + 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }) : null;
    const { g, core, aim } = geo[i ? 1 : 0], mat = terrainMaterial(cell, centre, hole, grid); for (const part of core ? [g, core] : [g]) { const mesh = new THREE.Mesh(part, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1 + i; if (part === g) mesh.onBeforeRender = (r, s, camera) => aim(camera); scene.add(mesh); }   // after everything that stands on it, nearest ring first: what is hidden is then never coloured in
    return { cell, centre, hole, grid };
  }); let relief = -1;
  return { near: exact ? levels[0] : null, update(p) {
    const all = relief !== AIR.uReliefOn.value; relief = AIR.uReliefOn.value;
    levels.forEach(l => { const snap = l.cell * 4, x = Math.round(p.x / snap) * snap, z = Math.round(p.z / snap) * snap, c = l.centre.value; if (!all && c.x === x && c.y === z) return; c.set(x, z);
      if (exact) { const was = renderer.getRenderTarget(), u = quad.material.uniforms; u.uCell.value = l.cell; u.uCentre.value = c; renderer.setRenderTarget(l.grid); quad.render(renderer); renderer.setRenderTarget(was); } });
    levels.forEach((l, i) => { if (i) { const f = levels[i - 1]; l.hole.set(f.centre.value.x, f.centre.value.y, N / 2 * f.cell - f.cell * 2.5, 0); } });   // they overlap a little: with only their edges touching, a dotted line of daylight showed between the two
  } };
}

// ---------------------------------------------------------------- sea: Gerstner swell near the camera, wave normals, sky reflection, foam
const WAVES = [[1, 0.3, 64, 0.55], [0.6, 0.8, 37, 0.32], [-0.5, 1, 21, 0.17], [1, -0.4, 12, 0.09], [0.2, 1, 6.5, 0.045], [-0.9, 0.5, 3.4, 0.022]] // direction x, z, wavelength, amplitude
  .map(([x, z, L, A]) => { const l = Math.hypot(x, z), k = 2 * Math.PI / L; return `vec4(${(x / l * k).toFixed(5)}, ${(z / l * k).toFixed(5)}, ${Math.sqrt(9.81 * k).toFixed(4)}, ${A.toFixed(3)})`; });
const WATER_COMMON = `const vec4 WV[6] = vec4[](${WAVES.join(', ')});\n`;
const DEPTH = { value: null };   // the land's height over the whole map, one pixel to 24 m, drawn once: how deep the water is, for shallows and surf
function sound(renderer) { const half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'), t = new THREE.WebGLRenderTarget(RELIEF.nx, RELIEF.nz, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false }), was = renderer.getRenderTarget();
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { ...AIR }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `${TERRAIN_GLSL}\nvoid main() { gl_FragColor = vec4(max(terrainH(uReliefBox.xy + gl_FragCoord.xy * ${RELIEF.cell}.0), -400.0)); }`, depthTest: false, depthWrite: false }));
  renderer.setRenderTarget(t); quad.render(renderer); renderer.setRenderTarget(was); quad.material.dispose(); DEPTH.value?.dispose(); DEPTH.value = t.texture; }
export function createSea(scene, renderer) { let relief = -1;
  const R = 128, pos = [], idx = [], n = 2 * R + 1, warp = i => Math.sign(i) * Math.pow(Math.abs(i) / R, 2.7) * 150000;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) pos.push(warp(i), 0, warp(j));
  for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const few = []; for (let j = 0; j < 2 * R; j += 2) for (let i = 0; i < 2 * R; i += 2) { const a = j * n + i; few.push(a, a + 2 * n, a + 2, a + 2, a + 2 * n, a + 2 * n + 2); }   // every second line of the grid, for Performance mode
  const at = new THREE.Float32BufferAttribute(pos, 3), near = a => Math.max(Math.abs(a % n - R), Math.abs(Math.floor(a / n) - R)) < 16, fine = pie(at, idx, 0.2, near), coarse = pie(at, few, 0.35, near); let now = fine;
  const mat = new THREE.ShaderMaterial({ uniforms: { ...AIR, uDots: DOTS, uDepth: DEPTH, uOrigin: { value: new THREE.Vector2() }, uShoal: { value: new THREE.Vector4(0.03, 0.2, 0.19, 30) }, uDeep: { value: new THREE.Color(0.006, 0.028, 0.045) }, uSand: { value: new THREE.Color(0.5, 0.45, 0.33) }, uIce: { value: 0 } },
    vertexShader: `uniform vec2 uOrigin; uniform float uTime; varying vec3 vWp;\n${WATER_COMMON}
      void main() {
        vec2 p = position.xz + uOrigin; float d = length(position.xz), fade = 1.0 - smoothstep(600.0, 2600.0, d); vec3 w = vec3(p.x, 0.0, p.y);
        for (int i = 0; i < 4; i++) { float ph = dot(WV[i].xy, p) - WV[i].z * uTime, A = WV[i].w * fade; w.y += A * sin(ph); w.xz -= normalize(WV[i].xy) * A * 0.7 * cos(ph); }
        vWp = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vWp; uniform sampler2D uDepth; uniform vec4 uReliefBox; uniform vec4 uShoal; uniform vec3 uDeep, uSand; uniform float uIce;\n${AIR_GLSL}\n${DOTS_GLSL}\n${WATER_COMMON}
      void main() {
        vec3 v = cameraPosition - vWp; float dist = length(v); v /= dist; float vDepth = -textureLod(uDepth, (vWp.xz - uReliefBox.xy) * uReliefBox.zw, 0.0).r;
        vec2 g = vec2(0.0); float crest = 0.0;
        for (int i = 0; i < 6; i++) { float L = 6.2832 / length(WV[i].xy), amp = WV[i].w * (1.0 - smoothstep(L * 10.0, L * 45.0, dist)), ph = dot(WV[i].xy, vWp.xz) - WV[i].z * uTime + 2.5 * sNoise(vWp.xz * 0.011 + float(i)); g += WV[i].xy * cos(ph) * amp * 0.75; crest += sin(ph) * amp; } // each wave fades out before it gets smaller than a pixel, or the sea turns to moire
        float f1 = 1.0 - smoothstep(50.0, 240.0, dist), f2 = 1.0 - smoothstep(160.0, 800.0, dist), f3 = 1.0 - smoothstep(2000.0, 9000.0, dist), farK = smoothstep(300.0, 6000.0, dist);
        vec3 r1 = sNoiseD(vWp.xz * 0.9 + uTime * vec2(0.5, 0.3)), r2 = sNoiseD(vWp.xz * 0.21 - uTime * vec2(0.22, 0.4)), r3 = sNoiseD(vWp.xz * 0.035 + uTime * 0.05), r4 = sNoiseD(vWp.xz * 0.004 + uTime * 0.01), r5 = sNoiseD(vWp.xz * 0.09 + uTime * vec2(-0.1, 0.16));
        g += r1.yz * 0.09 * f1 + (r2.yz * 0.16 + r5.yz * 0.12) * f2 + r3.yz * 0.1 * f3 + r4.yz * 0.03;               // wind ripples and gusts
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 skyc = mix(uHaze, uZenith, pow(r.y, 0.55));
        float sd = max(dot(r, uSunDir), 0.0), sl = sunlit(vWp) * farlit(vWp, vec3(0.0, 1.0, 0.0));   // a ship's, a bridge's shadow lies on the water too
        float keen = 1.0 / (0.0011 + 0.0045 * (1.0 - f1) + 0.012 * (1.0 - f2) + 0.0025 * (1.0 - f3));   // ripples too small to see from here still scatter the sun: each kind that fades out widens the glint and dims it, or a few white pebbles are left lying on the water
        float fq = exp2(floor(r3.x - log2(dist * 0.003))), wink = mix(1.0, 0.5 + 2.4 * smoothstep(0.5, 0.72, 0.5 * (sNoise(mat2(0.8, 0.6, -0.6, 0.8) * (vWp.xz + uTime * vec2(0.8, 0.5)) * fq) + sNoise(mat2(0.42, -0.91, 0.91, 0.42) * (vWp.xz - uTime * vec2(0.3, 0.7)) * fq * 1.7))), smoothstep(60.0, 400.0, dist));   // and they catch it one by one (two patterns turned against each other: one alone lies along the grid and shows as squares from high up)
        skyc += sl * uSunCol * (pow(sd, keen) * keen * 0.044 * wink + pow(sd, 90.0) * 0.9 * (1.0 - farK) + pow(sd, 12.0) * 0.14); // the sun's glitter path: sharp sparkles close by, a broad sheen far off
        float shallow = 1.0 - smoothstep(0.0, uShoal.w, vDepth);
        float cs = cloudShadow(vWp); skyc *= 0.55 + 0.45 * cs;
        vec4 rc = uReflectM * vec4(vWp.x + n.x * 16.0, 0.0, vWp.z + n.z * 16.0, 1.0); vec4 rs = texture2D(uReflect, rc.xy / max(rc.w, 0.001)); skyc = mix(skyc, skyc * (1.0 - min(rs.a, 1.0)) + rs.rgb, uReflectOn * step(0.0, rc.w) * step(abs(uMirrorY), 0.5));   // land, ships and aircraft mirrored in the water, bent by the waves
        vec3 light = uSunCol * max(uSunDir.y, 0.05) * cs * sl + uZenith * 0.9;
        vec3 body = mix(uDeep, uShoal.rgb, shallow) * light;
        body += vec3(0.0, 0.09, 0.07) * uSunCol * 0.3 * smoothstep(0.3, 1.0, crest + 0.5) * pow(max(dot(-v, uSunDir), 0.0), 3.0); // light through wave tops
        vec3 col = mix(body, skyc, fres);
        float fn = sNoise(vWp.xz * 0.35 + uTime * vec2(0.3, 0.1)) * sNoise(vWp.xz * 1.7 - uTime * 0.2);
        float shore = smoothstep(3.5, 0.0, vDepth + sin(uTime * 0.8 + vWp.x * 0.05 + vWp.z * 0.04) * 0.8) * smoothstep(-1.5, 0.3, vDepth);
        float foam = clamp(shore * (0.5 + 1.6 * fn), 0.0, 1.0);
        col = mix(col, vec3(0.9) * light * 0.6, foam);
        if (uIce > 0.0) { // winter: the shallows are frozen over, and beyond them the ice has broken into floes that thin out to sea
          float pack = clamp(1.5 - vDepth / 26.0, 0.0, 1.0), D = clamp(pack + smoothstep(0.34, 0.62, sNoise(vWp.xz * 0.0004 + 4.7) * 0.65 + sNoise(vWp.xz * 0.0017) * 0.35) * 0.9, 0.0, 1.0);
          vec2 q = vWp.xz / 52.0 + (r3.yz + r4.yz) * 0.35, c0 = floor(q); float d1 = 9.0, d2 = 9.0, id = 0.0;
          if (dist < 7000.0) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = c0 + vec2(float(i), float(j)); vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453); float d = length(c + 0.15 + 0.7 * h.xy - q); if (d < d1) { d2 = d1; d1 = d; id = h.z; } else d2 = min(d2, d); }
          float px = dist / 52000.0, gap = mix(0.42, 0.03, D), rim = d2 - d1 - gap, floe = smoothstep(-px, px + 0.015, rim) * step(id, D * 1.15), ice = mix(floe, D * D * 0.85, smoothstep(2500.0, 7000.0, dist)) * uIce;
          vec3 snowy = mix(vec3(0.3, 0.52, 0.6), vec3(0.78, 0.83, 0.88) * (0.86 + 0.28 * sNoise(vWp.xz * 0.13)), max(smoothstep(0.0, 0.09, rim), smoothstep(1500.0, 4000.0, dist)));   // blue at the edge where the sea washes it, snow on top
          col = mix(col, snowy * (uSunCol * max(uSunDir.y, 0.05) * cs * sl * 0.95 + uZenith * 0.75 + uHaze * 0.12), ice); }
        if (vDepth < 0.0) col = mix(col, uSand * (uSunCol * max(uSunDir.y, 0.05) * cs * sl + uZenith * 0.9) * 0.9, smoothstep(0.0, 1.5, -vDepth) * smoothstep(300.0, 700.0, dist));   // and what is really beach, though the coarse far mesh dips under the water there, is painted as beach
        gl_FragColor = vec4(applyAir(col, vWp), 1.0);
      }` });
  const mesh = new THREE.Mesh(fine.g, mat), core = new THREE.Mesh(fine.core, mat); mesh.name = 'sea'; mesh.add(core); for (const m of [mesh, core]) { m.frustumCulled = false; m.renderOrder = 6; } mesh.onBeforeRender = (r, s, camera) => now.aim(camera); scene.add(mesh);
  return { tone(c) { const u = mat.uniforms; u.uShoal.value.fromArray(c.shoal); u.uDeep.value.setRGB(...c.deep); u.uSand.value.setRGB(...(c.ice ? [0.72, 0.76, 0.82] : c.hot ? [0.8, 0.74, 0.6] : c.mix[1] ? [0.55, 0.4, 0.24] : [0.48, 0.43, 0.32])); u.uIce.value = c.ice || 0; }, update(p, lite) { now = lite ? coarse : fine; mesh.geometry = now.g; core.geometry = now.core; if (relief !== AIR.uReliefOn.value) { relief = AIR.uReliefOn.value; sound(renderer); } mat.uniforms.uOrigin.value.set(p.x, p.z); } };
}

// ---------------------------------------------------------------- built things
// What the season leaves on level surfaces: snow in winter, dust in the desert (uCap: its colour, and how much of it).
const CAP = need => `#include <normal_fragment_maps>
  if (uCap.w > 0.0) { vec3 up_c = inverseTransformDirection(normal, viewMatrix); float lie = lain(vFogWorld, up_c, ${need}, 0.0); diffuseColor.rgb = mix(diffuseColor.rgb, uCap.rgb, lie); roughnessFactor = mix(roughnessFactor, 0.9, lie); metalnessFactor *= 1.0 - lie;
    float deep_ = 0.05 * (1.0 - smoothstep(25.0, 60.0, vViewPosition.z)); if (uCap.b > 0.5 && deep_ > 0.0) { vec3 px_c = dFdx(-vViewPosition), py_c = dFdy(-vViewPosition), a_c = cross(py_c, normal), b_c = cross(normal, px_c); float d_c = dot(px_c, a_c); normal = normalize(abs(d_c) * normal - sign(d_c) * deep_ * (dFdx(lie) * a_c + dFdy(lie) * b_c)); } }`;   // snow is a hand deep: its edge catches the light and throws shade
/** need: how level a surface must be to hold what falls (above 0.9 only patches stay, as on an aircraft that is swept now and then). */
export const capped = (sh, need) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', CAP(typeof need === 'number' ? need : '0.74')); };
const M = (color, o = {}) => air(new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...o }), color === 0x202326 || o.emissive ? null : capped, 'capped');   // not the carrier's deck: its crew sweeps it
/** Holes in what is not in stock.glb (the bridge, the lighthouse and its cottage): where, and how wide (below 0: a tower cut through, so all that stood above is gone too). A new one takes the place of the oldest. */
export const HITS = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }; let nth = 0;
export const holed = (p, r) => { if (p) HITS.value[nth++ % 4].set(p.x, p.y, p.z, r); else for (const v of HITS.value) v.set(0, 0, 0, 0); };
const holes = sh => { capped(sh); sh.uniforms.uHits = HITS; sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform vec4 uHits[4];').replace('#include <color_fragment>', `#include <color_fragment>
  for (int i = 0; i < 4; i++) if (uHits[i].w != 0.0) { float j_ = 0.75 + 0.5 * noise3(vFogWorld * 0.7); vec3 o_ = vFogWorld - uHits[i].xyz; if (uHits[i].w < 0.0 && length(o_.xz) < -uHits[i].w) o_ = vec3(0.0, min(o_.y, 0.0), 0.0); float d_ = length(o_) / (abs(uHits[i].w) * j_); if (d_ < 1.0) discard; diffuseColor.rgb *= mix(0.07, 1.0, smoothstep(1.0, 2.6, d_)); }`); };
const H = (color, o = {}) => air(new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide, ...o }), holes, 'holed');
const MATS = { concrete: M(0x8d8c86), steel: M(0x565b62, { metalness: 0.6, roughness: 0.5 }), dark: M(0x1c1e21), roof: M(0x3d4a52, { metalness: 0.5, roughness: 0.55 }), white: M(0xd8d8d2), red: M(0x9c2b20),
  glass: M(0x16323c, { metalness: 0.9, roughness: 0.1 }), deck: M(0x202326, { roughness: 0.85 }), lamp: M(0xfff0c0, { emissive: 0xffd890, emissiveIntensity: 3 }) };
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (r, h, mat, x = 0, y = 0, z = 0, seg = 16, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };

const rnd = (i => () => { i = (i * 16807) % 2147483647; return i / 2147483647; })(7);
MATS.yellow = M(0xc9a21a);
// Every mesh that shares a material becomes one mesh: a base is a few hundred boxes, and a slow graphics chip pays per mesh, not per triangle.
function fuse(g, skip = []) { g.updateMatrixWorld(true); const by = new Map(); g.traverse(o => { if (!o.isMesh || skip.some(s => s === o || s === o.parent)) return; const k = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); k.applyMatrix4(o.matrixWorld); for (const n of Object.keys(k.attributes)) if (!['position', 'normal', 'uv'].includes(n)) k.deleteAttribute(n); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(k); });
  const out = new THREE.Group(); for (const [m, list] of by) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); } return out; }
function buildBase(B) {
  const g = new THREE.Group();
  g.add(box(74, 1.2, 0.6, MATS.concrete, 372, 0, -586), box(74, 1.2, 0.6, MATS.concrete, 372, 0, -636), box(0.6, 1.2, 50, MATS.concrete, 335, 0, -611), box(0.6, 1.2, 50, MATS.concrete, 409, 0, -611));
  for (const z of [640, 380, 0, -380, -640]) for (const x of [52, 110]) g.add(box(1.6, 0.9, 0.25, MATS.yellow, x, 0.3, z));       // taxiway signs
  const lights = [], lamp = new THREE.SphereGeometry(0.22, 6, 4); // runway edge lights
  for (let z = -B.halfLen; z <= B.halfLen; z += 60) for (const x of [-29, 29]) lights.push(lamp.clone().translate(x, 0.5, z));
  g.add(new THREE.Mesh(mergeGeometries(lights), MATS.lamp));
  const out = fuse(g); out.position.set(B.x, B.elev, B.z); return out;
}
// A suspension bridge between the two headlands: tall enough to fly under, wide enough to dare.
function buildBridge() {
  const g = new THREE.Group(), B = BRIDGE, x0 = B.ax - 150, x1 = B.bx + 150, L = x1 - x0, tA = B.ax + 330, tB = B.bx - 330, top = 215, paint = H(0x9c3a22, { roughness: 0.6, metalness: 0.3 }), deck = H(0x202326, { roughness: 0.85 }), concrete = H(0x8d8c86);
  g.add(box(L, 5, 28, paint, (x0 + x1) / 2, B.deck - 5, B.z), box(L, 0.4, 24, deck, (x0 + x1) / 2, B.deck, B.z));
  for (const tx of [tA, tB]) { for (const dz of [-15, 15]) g.add(box(9, top + 20, 7, paint, tx, -20, B.z + dz)); for (const y of [B.deck - 14, 130, 175, top - 8]) g.add(box(7, 8, 30, paint, tx, y, B.z)); g.add(box(26, 24, 52, concrete, tx, -18, B.z)); }
  const cableY = x => { if (x < tA) return B.deck + 4 + (top - B.deck - 4) * ((x - x0) / (tA - x0)) ** 1.6; if (x > tB) return B.deck + 4 + (top - B.deck - 4) * ((x1 - x) / (x1 - tB)) ** 1.6; const u = (x - tA) / (tB - tA) * 2 - 1; return B.deck + 10 + (top - B.deck - 10) * u * u; };
  const hangers = [];
  for (const dz of [-15, 15]) { const pts = []; for (let x = x0; x <= x1 + 1; x += 40) pts.push(new THREE.Vector3(x, cableY(x), B.z + dz)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.9, 6), paint));
    for (let x = x0 + 40; x < x1; x += 40) { const h = cableY(x) - B.deck; if (h > 3) hangers.push(new THREE.BoxGeometry(0.35, h, 0.35).translate(x, B.deck + h / 2, B.z + dz)); } }
  g.add(new THREE.Mesh(mergeGeometries(hangers), paint)); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// The seasons and places the same islands are seen in. mix: winter, desert, autumn, spring; hot: the tropics; shoal: colour of shallow water and the depth it reaches to; deep; town: a wash over its walls.
const CLIMATE = { value: new THREE.Vector4() }, TROPIC = { value: 0 };
export const CLIMATES = {
  temperate: { mix: [0, 0, 0, 0], shoal: [0.03, 0.2, 0.19, 30], deep: [0.006, 0.028, 0.045] }, autumn: { mix: [0, 0, 1, 0], shoal: [0.035, 0.12, 0.1, 24], deep: [0.008, 0.022, 0.03] },
  winter: { mix: [1, 0, 0, 0], shoal: [0.03, 0.11, 0.14, 20], deep: [0.006, 0.016, 0.026], ice: 1 }, spring: { mix: [0, 0, 0, 1], shoal: [0.03, 0.24, 0.2, 30], deep: [0.006, 0.034, 0.05] },
  desert: { mix: [0, 1, 0, 0], shoal: [0.05, 0.34, 0.3, 45], deep: [0.005, 0.045, 0.07], town: [1.05, 0.8, 0.55] }, tropic: { mix: [0, 0, 0, 0], hot: 1, shoal: [0.07, 0.52, 0.46, 75], deep: [0.003, 0.055, 0.09], town: [1.15, 1.12, 1.05] } };
export function createWorld(scene, renderer) {
  const terrain = createTerrain(scene, renderer), sea = createSea(scene, renderer), trees = createTrees(scene, renderer, CLIMATE), stock = createStock(capped), crowd = createCrowd(), hit = createTargets(stock), skerry = createSkerry(holes), bridge = buildBridge(), shade = createShade(renderer, stock, trees, [bridge]);
  const bases = [buildBase(HOME), buildBase(ENEMY_BASE)], carrier = buildCarrier({ box, cyl, M, MATS, fuse, rnd }); scene.add(...bases, markings(HOME), markings(ENEMY_BASE), carrier, bridge, stock.root, crowd.root, skerry.root);
  let land, traffic = null, ground = [], was = 0, folkT = 0, farewell = null, chill = 0;
  const grass = terrain.near && createGrass(scene, terrain.near, N / 2, { uDots: DOTS, uClimate: CLIMATE, uTropic: TROPIC });
  /** The mission's ground targets and ships. */
  const targets = list => { ground = list; if (traffic) hit.set(list); };
  return { get chill() { return chill; }, stock, crowd, trees, bridge, skerry, shade, targetOf: hit.of, targets, strike: dt => hit.update(dt), deflect: on => carrier.deflect(on),
    /** Everyone outdoors, moved on by dt (0 while the game is paused). me: the player's aircraft; the launch crew waits on it when it stands on the catapult. */
    people(cam, dt, aircraft, me, flying, lite, quality) { folkT += dt; carrier.launch(me, folkT, flying); farewell?.(me); crowd.tick(cam, folkT, dt, aircraft, lite ? 0.45 : [0.6, 1, 1.4, 1.8][quality]); }, update(camera, agl, clock, lite, quality = 2) { const camPos = camera.position; terrain.update(camPos); for (const b of bases) b.visible = b.position.distanceToSquared(camPos) < 2e8;   /* beyond 14 km a hangar is a pixel or two */ sea.update(camPos, lite); trees.update(camPos, agl, camera, lite ? 45 : [65, 80, 110, 160][quality], Math.min(0.1, Math.max(0, clock - was))); const dt = clock - was; was = clock; grass?.update(agl, lite ? -1 : quality); skerry.update(camera, clock, AIR.uLamps.value); if (traffic) { traffic(clock); stock.tick(camPos, lite ? 0.45 : [0.6, 1, 1.4, 1.8][quality], clock); for (const m of stock.root.children) if (m.userData.strip === 'home' || m.userData.strip === 'enemy') m.visible = bases[+(m.userData.strip === 'enemy')].visible; } shade.update(camPos, dt);   /* after the stock has put its ships and targets where they are this frame */ },
    /** Once the stock has loaded: the town, the airbases and their vehicles are put up. */
    furnish() { traffic = buildTown(stock, crowd); buildStation(stock, HOME, 'home', crowd); buildStation(stock, ENEMY_BASE, 'enemy', crowd); farewell = seeOff(crowd); carrier.furnish(stock, crowd); stock.weld(); targets(ground); trees.grow(land, true); }, forest: () => trees.ready(),
    climate(name) { const c = CLIMATES[name] || CLIMATES.temperate; CLIMATE.value.fromArray(c.mix); TROPIC.value = c.hot || 0; chill = c.mix[0] || c.mix[2] || c.mix[3] * 0.6; sea.tone(c); wash(c.town || [1, 1, 1]); trees.grow(land = name); } };
}
export { MATS, box, cyl, fuse };
