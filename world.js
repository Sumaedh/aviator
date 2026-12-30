// The place: eroded islands drawn entirely on the graphics card, the sea, two airfields, a carrier, ground units.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR, AIR_GLSL, air } from './gfx.js';
import { TERRAIN_GLSL, TOWN, HOME, ENEMY_BASE, CARRIER, BRIDGE, FLATS, terrainHeight, RELIEF, dotPixels, DOTS_GLSL, sfbm } from './terrain.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const DOTS = { value: new THREE.DataTexture(dotPixels(), 512, 512) }; DOTS.value.needsUpdate = true;

// Photographs of the ground seen from above (assets/ground.webp: 8 tiles of 1024 px, 2 across), kept as one texture array so the terrain shader reads any of them
// through a single sampler. Layers: 0 grass, 1 alpine meadow, 2 rock, 3 sand, 4 snow, 5 asphalt, 6 forest canopy, 7 crop rows. Each tile averages a quarter of white,
// so until the sheet has loaded a flat quarter-grey stands in and the land looks as it did without photographs.
const GROUND_N = 8, GROUND = { value: groundArray(new Uint8Array(GROUND_N * 4).fill(137), 1) };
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
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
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
    Object.assign(sh.uniforms, { uCell: { value: cell }, uCentre: centre, uHole: { value: hole }, uGround: GROUND, uClimate: CLIMATE, uTropic: TROPIC, uDepth: DEPTH, uDots: DOTS, uGrid: { value: grid?.texture ?? null } });
    sh.vertexShader = `uniform float uCell; uniform vec2 uCentre; varying vec3 vWp; varying vec3 vWn;\n${grid ? 'uniform highp sampler2D uGrid;' : TERRAIN_GLSL}\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec2 wxz = position.xz * uCell + uCentre; float e = uCell * 0.6;
        vec3 ht = ${grid ? `texelFetch(uGrid, ivec2(position.xz + ${N / 2}.5), 0).xyz` : 'vec3(terrainH(wxz), terrainH(wxz - vec2(e, 0.0)) - terrainH(wxz + vec2(e, 0.0)), terrainH(wxz - vec2(0.0, e)) - terrainH(wxz + vec2(0.0, e)))'}; float hC = ht.x;
        if (max(abs(position.x), abs(position.z)) > ${N / 2}.0 - 0.5) { bool sideways = abs(position.x) > ${N / 2}.0 - 0.5; float c = sideways ? position.z : position.x, c0 = floor(c / 4.0) * 4.0, k = (c - c0) / 4.0;   // the rim follows the straight edges of the next, four times coarser grid, or daylight shows between the two
          if (k > 0.0) { vec2 a = sideways ? vec2(position.x, c0) : vec2(c0, position.z), b = sideways ? vec2(position.x, c0 + 4.0) : vec2(c0 + 4.0, position.z); hC = mix(${grid ? `texelFetch(uGrid, ivec2(a + ${N / 2}.5), 0).x, texelFetch(uGrid, ivec2(b + ${N / 2}.5), 0).x` : 'terrainH(a * uCell + uCentre), terrainH(b * uCell + uCentre)'}, k); } }
        vec3 objectNormal = normalize(vec3(ht.y, 2.0 * e, ht.z)); vWn = objectNormal;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(wxz.x, (hC < 0.0 ? hC * 2.0 - 1.0 : hC), wxz.y); vWp = vec3(wxz.x, hC, wxz.y);`);
    sh.fragmentShader = `uniform vec4 uHole; uniform vec4 uClimate; uniform float uTropic; uniform sampler2D uDepth; uniform highp sampler2DArray uGround; varying vec3 vWp; varying vec3 vWn;\nuniform sampler2D uReliefN; uniform vec4 uReliefBox; uniform float uReliefOn;\n${HASH_GLSL}\n${DOTS_GLSL}\n${BASES_GLSL}
      // A photograph of the ground (layer L of the sheet) at three sizes, each far larger than life: this land is seen from a cockpit, and true-size grain would blur away.
      // One tile every 60 m close to the ground, every 420 m from a few hundred metres up, every 2.6 km from high up.
      // The result is a detail layer around 1 that multiplies the terrain's own colours. Explicit gradients, because it is called inside branches.
      vec3 gnd(vec2 p, vec2 dx, vec2 dy, float L, float kN, float kF) {
        vec3 c = textureGrad(uGround, vec3(p / 420.0, L), dx / 420.0, dy / 420.0).rgb;
        if (kN > 0.01) c = mix(c, textureGrad(uGround, vec3(p / 60.0, L), dx / 60.0, dy / 60.0).rgb, kN);
        if (kF > 0.01) { const mat2 R = mat2(0.8, -0.6, 0.6, 0.8); c = mix(c, textureGrad(uGround, vec3(R * p / 2600.0, L), R * dx / 2600.0, R * dy / 2600.0).rgb, kF); }
        return c * 4.0; }\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vWp.x - uHole.x) < uHole.z && abs(vWp.z - uHole.y) < uHole.z) discard;         // a finer grid draws this part
        if (vWp.y < -4.0) discard;                                                                                         // sea bed: the sea lies over it
        if (vWp.y < 9.0 && distance(vWp, cameraPosition) > 500.0 && textureLod(uDepth, (vWp.xz - uReliefBox.xy) * uReliefBox.zw, 0.0).r < -0.1) discard;     // far off the mesh is too coarse to follow the coast: what is really water is left to the sea
        vec4 rl = texture2D(uReliefN, (vWp.xz - uReliefBox.xy) * uReliefBox.zw); vec3 nMap = vec3(rl.r * 2.0 - 1.0, 0.0, rl.g * 2.0 - 1.0); nMap.y = sqrt(max(1.0 - dot(nMap.xz, nMap.xz), 0.01));   // the baked normal carries gullies the far mesh is too coarse to hold
        float skyVis = mix(1.0, rl.b, uReliefOn);
        vec3 nGeo = normalize(mix(normalize(vWn), nMap, uReliefOn)); float slope = 1.0 - nGeo.y, h = vWp.y, dCam = distance(vWp, cameraPosition), nearK = 1.0 - smoothstep(350.0, 2200.0, dCam); // fine grain is dropped with distance, before it turns to shimmer
        vec3 dpx = dFdx(vWp), dpy = dFdy(vWp); float kN = 1.0 - smoothstep(300.0, 1500.0, dCam), kF = smoothstep(4000.0, 14000.0, dCam);                  // which sizes of the ground photographs show at this distance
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
        float trees = smoothstep(0.42 - 0.18 * uTropic, 0.58 - 0.18 * uTropic, nMid * 0.6 + nBig * 0.5) * (1.0 - smoothstep(1000.0, 1500.0, h)) * smoothstep(8.0, 30.0, h) * (1.0 - 0.82 * uClimate.y);
        float lush = smoothstep(0.36, 0.6, moist) * (1.0 - smoothstep(420.0, 1150.0, h + dA.x * 220.0)); vec3 turf = vec3(1.0);                             // photographs: grass where it is lush, alpine meadow where it is dry or high
        if (trees < 0.99) { if (lush > 0.01) turf = gnd(vWp.xz, dpx.xz, dpy.xz, 0.0, kN, kF); if (lush < 0.99) turf = mix(gnd(vWp.xz, dpx.xz, dpy.xz, 1.0, kN, kF), turf, lush); if (uClimate.y > 0.5) turf = gnd(vWp.xz, dpx.xz, dpy.xz, 3.0, kN, kF); grass *= turf; }
        if (trees > 0.01) forest *= gnd(vWp.xz, dpx.xz, dpy.xz, 6.0, kN, kF);                                                             // tree crowns from above
        if (h < 12.0 + 12.0 * uTropic) sand *= gnd(vWp.xz, dpx.xz, dpy.xz, 3.0, kN, kF);
        vec3 col = mix(grass, forest, trees);
        // Farmland on the low, level ground: fields of pasture, stubble, plough and crop, with hedges between them.
        float farm = (1.0 - smoothstep(0.012, 0.035, slope)) * smoothstep(9.0, 16.0, h) * (1.0 - smoothstep(140.0, 220.0, h)) * (1.0 - trees) * (1.0 - uClimate.y) * (1.0 - uTropic);
        if (farm > 0.01) { vec2 fp = vec2(0.8 * vWp.x - 0.6 * vWp.z, 0.6 * vWp.x + 0.8 * vWp.z) / vec2(150.0, 95.0) + vec2(nBig, moist) * 3.0, fi = floor(fp), ff = fract(fp);
          float fr = tHash(int(fi.x), int(fi.y)), edge = min(min(ff.x, 1.0 - ff.x) * 150.0, min(ff.y, 1.0 - ff.y) * 95.0);
          vec3 crop = fr < 0.3 ? vec3(0.08, 0.135, 0.04) : fr < 0.55 ? vec3(0.23, 0.2, 0.085) : fr < 0.75 ? vec3(0.125, 0.092, 0.058) : vec3(0.055, 0.105, 0.042);
          crop = mix(crop, fr < 0.45 ? vec3(0.36, 0.25, 0.085) : fr < 0.85 ? vec3(0.105, 0.07, 0.042) : vec3(0.1, 0.12, 0.04), uClimate.z);                 // autumn: stubble and plough
          crop = mix(crop, fr < 0.3 ? vec3(0.09, 0.19, 0.035) : fr < 0.55 ? vec3(0.5, 0.4, 0.015) : fr < 0.75 ? vec3(0.11, 0.17, 0.05) : vec3(0.07, 0.16, 0.035), uClimate.w);   // spring: rape in flower between young corn
          vec2 fm = vec2(0.8 * vWp.x - 0.6 * vWp.z, 0.6 * vWp.x + 0.8 * vWp.z), fdx = vec2(0.8 * dpx.x - 0.6 * dpx.z, 0.6 * dpx.x + 0.8 * dpx.z), fdy = vec2(0.8 * dpy.x - 0.6 * dpy.z, 0.6 * dpy.x + 0.8 * dpy.z);
          bool along = fr > 0.5; vec3 rowsT = textureGrad(uGround, vec3((along ? fm : fm.yx) / 90.0, 7.0), (along ? fdx : fdx.yx) / 90.0, (along ? fdy : fdy.yx) / 90.0).rgb * 4.0;     // crop rows, lying along each field
          crop *= (fr < 0.3 ? rowsT : fr < 0.55 || fr >= 0.75 ? turf : vec3(dot(rowsT, vec3(0.333)))) * (0.9 + 0.2 * nFine);                              // crop, stubble or pasture, and bare furrows
          col = mix(col, mix(vec3(0.028, 0.055, 0.024), crop, smoothstep(2.0, 5.5, edge)), farm); }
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
        if (snow > 0.01) col = mix(col, vec3(0.86, 0.89, 0.95) * mix(1.0, 0.8 + 0.1 * nFine, uClimate.x) * mix(vec3(1.0), gnd(vWp.xz, dpx.xz, dpy.xz, 4.0, kN, kF), 0.55), snow);
        col = mix(vec3(0.2, 0.3, 0.26), col, smoothstep(-5.0, 0.5, h));                                    // seabed
        float paved = 0.0, rough = mix(mix(0.95, 0.86, cliff), 0.55, snow), wet = 1.0 - smoothstep(0.0, 2.5, h);
        vec2 tq = vWp.xz - vec2(${TOWN.x}.0, ${TOWN.z}.0);                                                   // the town: streets on a grid, trodden ground in the blocks
        if (h > 2.5 && tq.x > -6.0 && tq.x < ${TOWN.nx * TOWN.px + 6}.0 && tq.y > -6.0 && tq.y < ${TOWN.nz * TOWN.pz + 6}.0) { vec2 gs = abs(fract(tq / vec2(${TOWN.px}.0, ${TOWN.pz}.0) + 0.5) - 0.5) * vec2(${TOWN.px}.0, ${TOWN.pz}.0);
          col = mix(mix(col, vec3(0.15, 0.14, 0.12), 0.75), vec3(0.075, 0.074, 0.073) * (0.8 + 0.4 * nFine), paved = 1.0 - smoothstep(3.6, 4.6, min(gs.x, gs.y))); trees = 0.0; }
        if (abs(tq.y) < 4.2 && tq.x < 0.0 && tq.x > -${TOWN.x - HOME.x - 420}.0) { paved = 1.0; col = vec3(0.075, 0.074, 0.073) * (0.8 + 0.4 * nFine); }  // the road to the airfield
        // Airfields: asphalt runway with painted markings, concrete apron with joints.
        for (int b = 0; b < 2; b++) {
          vec2 q = vWp.xz - BASES[b].xy; float L = BASES[b].z;
          if (abs(q.x) < 30.0 && abs(q.y) < L) {
            float ax = abs(q.x), end = L - abs(q.y);
            vec3 tar = gnd(vWp.xz * 2.0, dpx.xz * 2.0, dpy.xz * 2.0, 5.0, kN, kF);                              // worn asphalt
            col = vec3(0.082, 0.08, 0.077) * tar + vec3(0.025) * sNoise(vWp.xz * vec2(1.5, 0.02));
            float paint = step(ax, 0.45) * step(fract(q.y / 60.0), 0.5) * step(90.0, end) + step(abs(ax - 27.5), 0.45)
              + step(6.0, end) * step(end, 36.0) * step(3.0, ax) * step(ax, 24.0) * step(fract(ax / 3.6), 0.5)
              + step(150.0, end) * step(end, 172.0) * step(8.0, ax) * step(ax, 14.0) + step(300.0, end) * step(end, 345.0) * step(7.0, ax) * step(ax, 15.0);
            col = mix(col, vec3(0.62), clamp(paint, 0.0, 1.0) * (0.55 + 0.45 * nFine));
            col *= 1.0 - 0.45 * smoothstep(12.0, 0.0, ax) * smoothstep(60.0, 320.0, end) * (1.0 - smoothstep(320.0, 700.0, end)) * sNoise(vWp.xz * vec2(0.9, 0.03)); // tyre rubber
            rough = 0.8; trees = 0.0; paved = 1.0;
          } else if (q.x > 30.0 && q.x < 420.0 && abs(q.y) < 700.0) {
            vec2 j = abs(fract(q / 7.5) - 0.5);
            col = vec3(0.21, 0.205, 0.195) * gnd(vWp.xz * 2.0, dpx.xz * 2.0, dpy.xz * 2.0, 5.0, kN, kF) * (1.0 - 0.35 * step(0.485, max(j.x, j.y)));
            if (q.x < 58.0 || (q.x < 260.0 && abs(abs(q.y) - 560.0) < 14.0)) col = mix(col, vec3(0.6, 0.5, 0.08), step(abs(q.x - 44.0), 0.3) + step(abs(abs(q.y) - 560.0), 0.3) * step(58.0, q.x));
            rough = 0.85; trees = 0.0; paved = 1.0;
          }
        }
        if (uFlakes > 0.0 && paved > 0.0) { float drift = smoothstep(0.42, 0.75, sNoise(vWp.xz * vec2(0.05, 0.012) + nMid) * 0.65 + dB.x * 0.35); col = mix(col, vec3(0.8, 0.83, 0.88), paved * uFlakes * (0.12 + 0.75 * drift)); }   // snow blown across the tarmac in long drifts
        if (uWet > 0.0) { col *= 1.0 - uWet * mix(0.22, 0.5, paved) * (1.0 - snow); rough = mix(rough, mix(0.6, mix(0.34, 0.05, puddle(vWp.xz)), paved), uWet * (1.0 - snow)); }                            // wet ground is darker, and wet tarmac shines
        diffuseColor.rgb = col * (0.42 + 0.58 * cloudShadow(vWp)) * (0.4 + 0.6 * skyVis);                                         // cloud shadows drift over the land`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(rough, 0.25, wet * 0.8);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float near = clamp(1.0 - dCam / 9000.0, 0.0, 1.0);
        vec2 bump = dA.yz * (0.25 * cliff + 0.12 + 0.3 * trees) * (1.0 - smoothstep(2500.0, 11000.0, dCam)) + dB.yz * 0.4 * near * nearK * (cliff + trees + 0.2);
        normal = normalize(mat3(viewMatrix) * normalize(nGeo - vec3(bump.x, 0.0, bump.y) * (1.0 - snow * 0.7) * (1.0 - 0.94 * paved * uWet)));`);
  }, grid ? 'terrain' : 'terrain-formula');
}
export function createTerrain(scene, renderer) {
  const exact = renderer?.extensions.has('EXT_color_buffer_float'), quad = exact && new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { ...AIR, uCell: { value: 1 }, uCentre: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HEIGHTS, depthTest: false, depthWrite: false }));
  const geo = [gridGeometry(), gridGeometry(N / 8 - 4)], levels = CELLS.map((cell, i) => {
    const centre = { value: new THREE.Vector2(1e9, 0) }, hole = new THREE.Vector4(0, 0, -1, 0), grid = exact ? new THREE.WebGLRenderTarget(N + 1, N + 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }) : null;
    const mesh = new THREE.Mesh(geo[i ? 1 : 0], terrainMaterial(cell, centre, hole, grid)); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1 + i; scene.add(mesh);   // after everything that stands on it, nearest ring first: what is hidden is then never coloured in
    return { cell, centre, hole, grid };
  }); let relief = -1;
  return { update(p) {
    const all = relief !== AIR.uReliefOn.value; relief = AIR.uReliefOn.value;
    levels.forEach(l => { const snap = l.cell * 4, x = Math.round(p.x / snap) * snap, z = Math.round(p.z / snap) * snap, c = l.centre.value; if (!all && c.x === x && c.y === z) return; c.set(x, z);
      if (exact) { const was = renderer.getRenderTarget(), u = quad.material.uniforms; u.uCell.value = l.cell; u.uCentre.value = c; renderer.setRenderTarget(l.grid); quad.render(renderer); renderer.setRenderTarget(was); } });
    levels.forEach((l, i) => { if (i) { const f = levels[i - 1]; l.hole.set(f.centre.value.x, f.centre.value.y, N / 2 * f.cell - f.cell * 0.15, 0); } });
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
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  const coarse = new THREE.BufferGeometry(), few = []; coarse.setAttribute('position', geo.attributes.position); for (let j = 0; j < 2 * R; j += 2) for (let i = 0; i < 2 * R; i += 2) { const a = j * n + i; few.push(a, a + 2 * n, a + 2, a + 2, a + 2 * n, a + 2 * n + 2); } coarse.setIndex(few);   // every second line of the grid, for Performance mode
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
        float f1 = 1.0 - smoothstep(50.0, 240.0, dist), f2 = 1.0 - smoothstep(250.0, 1300.0, dist), f3 = 1.0 - smoothstep(2000.0, 9000.0, dist), farK = smoothstep(300.0, 6000.0, dist);
        vec3 r1 = sNoiseD(vWp.xz * 0.9 + uTime * vec2(0.5, 0.3)), r2 = sNoiseD(vWp.xz * 0.21 - uTime * vec2(0.22, 0.4)), r3 = sNoiseD(vWp.xz * 0.035 + uTime * 0.05), r4 = sNoiseD(vWp.xz * 0.004 + uTime * 0.01), r5 = sNoiseD(vWp.xz * 0.09 + uTime * vec2(-0.1, 0.16));
        g += r1.yz * 0.09 * f1 + (r2.yz * 0.16 + r5.yz * 0.12) * f2 + r3.yz * 0.1 * f3 + r4.yz * 0.03;               // wind ripples and gusts
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 skyc = mix(uHaze, uZenith, pow(r.y, 0.55));
        float sd = max(dot(r, uSunDir), 0.0);
        skyc += sunlit(vWp) * uSunCol * (pow(sd, mix(900.0, 70.0, farK)) * mix(40.0, 3.5, farK) + pow(sd, 90.0) * 0.9 * (1.0 - farK) + pow(sd, 12.0) * 0.14); // the sun's glitter path: sharp sparkles close by, a broad sheen far off
        float shallow = 1.0 - smoothstep(0.0, uShoal.w, vDepth);
        float cs = cloudShadow(vWp), sl = sunlit(vWp); skyc *= 0.55 + 0.45 * cs;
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
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'sea'; mesh.renderOrder = 6; scene.add(mesh);
  return { tone(c) { const u = mat.uniforms; u.uShoal.value.fromArray(c.shoal); u.uDeep.value.setRGB(...c.deep); u.uSand.value.setRGB(...(c.ice ? [0.72, 0.76, 0.82] : c.hot ? [0.8, 0.74, 0.6] : c.mix[1] ? [0.55, 0.4, 0.24] : [0.48, 0.43, 0.32])); u.uIce.value = c.ice || 0; }, update(p, lite) { mesh.geometry = lite ? coarse : geo; if (relief !== AIR.uReliefOn.value) { relief = AIR.uReliefOn.value; sound(renderer); } mat.uniforms.uOrigin.value.set(p.x, p.z); } };
}

// ---------------------------------------------------------------- built things
// What the season leaves on level surfaces: snow in winter, dust in the desert (uCap: its colour, and how much of it).
const CAP = `#include <normal_fragment_maps>
  if (uCap.w > 0.0) { vec3 up_c = inverseTransformDirection(normal, viewMatrix); float lie = uCap.w * smoothstep(0.35, 0.75, up_c.y + 0.25 * (texture2D(uNoise, vFogWorld.xz / 700.0).r - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, uCap.rgb, lie); roughnessFactor = mix(roughnessFactor, 0.9, lie); metalnessFactor *= 1.0 - lie; }`;
const capped = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', CAP); };
const M = (color, o = {}) => air(new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...o }), color === 0x202326 || o.emissive ? null : capped, 'capped');   // not the carrier's deck: its crew sweeps it
const MATS = { concrete: M(0x8d8c86), steel: M(0x565b62, { metalness: 0.6, roughness: 0.5 }), dark: M(0x1c1e21), roof: M(0x3d4a52, { metalness: 0.5, roughness: 0.55 }), white: M(0xd8d8d2), red: M(0x9c2b20), olive: M(0x3a4028), sandc: M(0x8a7a58),
  glass: M(0x16323c, { metalness: 0.9, roughness: 0.1 }), navy: M(0x4a5058, { metalness: 0.4, roughness: 0.6 }), deck: M(0x202326, { roughness: 0.85 }), rust: M(0x5a3a28), lamp: M(0xfff0c0, { emissive: 0xffd890, emissiveIntensity: 3 }), fire: M(0x110a06, { emissive: 0xff5a10, emissiveIntensity: 3 }) };
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
const cyl = (r, h, mat, x = 0, y = 0, z = 0, seg = 16, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };

// Painted surfaces for buildings, drawn once: rows of windows (some lit after dark), and ribbed sheet metal. Tiles repeat, so a box says how many metres one tile covers (tbox).
function sheet(draw, size = 256) { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const rnd = (i => () => { i = (i * 16807) % 2147483647; return i / 2147483647; })(7);
const wallTex = lit => sheet((x, n) => { x.fillStyle = lit ? '#000' : '#b9b6ad'; x.fillRect(0, 0, n, n); if (!lit) { for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},0.035)`; x.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 22, 1 + rnd() * 3); } x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, n - 5, n, 5); }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const px = 10 + i * 64, py = 30 + j * 128, on = ((i * 7 + j * 3) % 5) < 2; if (lit) { x.fillStyle = on ? '#ffd9a0' : '#000'; x.fillRect(px, py, 44, 62); } else { x.fillStyle = '#5b6168'; x.fillRect(px - 3, py - 3, 50, 68); x.fillStyle = '#1b2a33'; x.fillRect(px, py, 44, 62); x.fillStyle = 'rgba(150,190,210,0.35)'; x.fillRect(px, py, 44, 20); x.fillStyle = '#5b6168'; x.fillRect(px + 21, py, 2, 62); } } });
const ribTex = () => sheet((x, n) => { for (let i = 0; i < n; i++) { const v = 150 + 55 * Math.sin(i / n * Math.PI * 2 * 16); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, n); } for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(70,40,20,0.10)'; x.fillRect(rnd() * n, rnd() * n, 3 + rnd() * 5, 30 + rnd() * 120); } });
const W1 = wallTex(false), W2 = wallTex(true), RIB = ribTex();
Object.assign(MATS, { wall: M(0xffffff, { map: W1, emissiveMap: W2, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.9 }), sheet: M(0x9aa3a8, { map: RIB, metalness: 0.55, roughness: 0.5 }), sheetG: M(0x4d5a48, { map: RIB, metalness: 0.4, roughness: 0.6 }), yellow: M(0xc9a21a), orange: M(0xd0601c), tyre: M(0x101113, { roughness: 0.95 }), flood: M(0xffffff, { emissive: 0xfff2d8, emissiveIntensity: 6 }), beacon: M(0x300000, { emissive: 0xff2010, emissiveIntensity: 5 }) });
// A box whose painted tile covers `tile` metres on the walls, whatever the box's size.
function tbox(w, h, d, mat, x = 0, y = 0, z = 0, tile = 12) { const m = box(w, h, d, mat, x, y, z), uv = m.geometry.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 2, su = f < 2 ? d : w, sv = f === 2 || f === 3 ? d : h; uv.setXY(i, uv.getX(i) * su / tile, uv.getY(i) * sv / tile); } return m; }
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
function arch(r, len, mat, flat = 0.6, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1, false, 0, Math.PI), mat); m.rotation.set(Math.PI / 2, Math.PI / 2, 0); m.scale.set(1, 1, flat); m.castShadow = m.receiveShadow = true; const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len / 8, uv.getX(i) * 4); const g = new THREE.Group(); g.add(m); return g; }   // a barrel roof along z; the ribs run over the curve
// One big hangar, doors toward -x (the runway): ribbed walls, barrel roof with ribs, doors half open on a dark bay, a number over the door, lamps under the eaves.
function hangar(w = 62, d = 54, h = 12) { const g = new THREE.Group();
  g.add(tbox(w, h, 1, MATS.sheet, 0, 0, -d / 2, 8), tbox(w, h, 1, MATS.sheet, 0, 0, d / 2, 8), tbox(1, h, d, MATS.sheet, w / 2, 0, 0, 8), box(w - 1, 0.3, d - 1, MATS.dark, 0, 0.02, 0));
  const roof = arch(d / 2 + 1.2, w + 2, MATS.roof, 0.42); roof.rotation.y = Math.PI / 2; roof.position.y = h; g.add(roof);
  for (let i = 0; i <= 6; i++) { const rib = arch(d / 2 + 1.5, 0.7, MATS.steel, 0.43, 16); rib.rotation.y = Math.PI / 2; rib.position.set(-w / 2 - 1 + i * (w + 2) / 6, h, 0); g.add(rib); }
  g.add(box(1, h, d * 0.27, MATS.sheetG, -w / 2, 0, -d * 0.365), box(1, h, d * 0.27, MATS.sheetG, -w / 2, 0, d * 0.365), box(1.4, 1.2, d + 1, MATS.steel, -w / 2, h - 0.6, 0), box(0.6, 3, d * 0.5, MATS.yellow, -w / 2 - 0.5, h + 0.4, 0));
  for (const z of [-d / 2 + 4, 0, d / 2 - 4]) g.add(box(0.5, 0.4, 1.6, MATS.flood, -w / 2 - 0.9, h - 1.6, z));
  for (let i = -1; i <= 1; i++) g.add(box(0.5, 0.3, 0.5, MATS.flood, i * 16, h + 3.5, 0), at(cyl(1.1, 2.2, MATS.steel, 0, 0, 0, 8), i * 18, h + d * 0.2 - 0.4, 8));
  g.add(tbox(10, 4.5, 14, MATS.wall, w / 2 + 5, 0, d / 2 - 9, 9));                                                                         // the workshop lean-to
  return g; }
// A hardened shelter: a thick concrete arch, open at the front, earth-coloured, with a blast wall.
function shelter() { const g = new THREE.Group(), a = arch(13, 30, MATS.concrete, 0.62, 14), b = arch(11.6, 30.4, MATS.dark, 0.6, 14); a.rotation.y = b.rotation.y = Math.PI / 2; g.add(a, b, box(1, 8, 26, MATS.concrete, 15.4, 0, 0), box(0.8, 5, 30, MATS.concrete, -24, 0, 0));
  for (const z of [-12.2, 12.2]) g.add(box(30, 1.4, 1.6, MATS.concrete, 0, 0, z)); g.add(box(0.4, 0.3, 3, MATS.flood, -14.6, 6.9, 0)); return g; }
function tower() { const g = new THREE.Group(); g.add(tbox(20, 8, 16, MATS.wall, 0, 0, 0, 8), box(21, 0.6, 17, MATS.roof, 0, 8), cyl(4.2, 24, MATS.concrete, 0, 8, 0, 10, 3.4), cyl(6.2, 1, MATS.concrete, 0, 31.5, 0, 10, 7.4), cyl(6.4, 4.2, MATS.glass, 0, 32.5, 0, 10, 7.8), cyl(8.4, 0.7, MATS.roof, 0, 36.7, 0, 10), cyl(2.2, 1.6, MATS.steel, 0, 37.4, 0, 8), cyl(0.12, 9, MATS.steel, 1, 39, 0, 5), cyl(0.1, 6, MATS.steel, -1.2, 39, 0.8, 5), box(0.6, 0.6, 0.6, MATS.beacon, 0, 39, 0));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(cyl(0.07, 1.2, MATS.steel, Math.cos(a) * 7.3, 32.5, Math.sin(a) * 7.3, 4)); }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(7.3, 0.07, 4, 20), MATS.steel); rail.rotation.x = Math.PI / 2; rail.position.y = 33.7; g.add(rail);
  for (let y = 12; y < 30; y += 5) g.add(box(1.4, 1.8, 0.3, MATS.glass, 0, y, 3.75 - (y - 8) * 0.033)); return g; }
function radome() { const g = new THREE.Group(); g.add(tbox(12, 5, 12, MATS.wall, 0, 0, 0, 9)); for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) g.add(cyl(0.25, 14, MATS.steel, x, 5, z, 5)); for (let y = 8; y < 19; y += 4) g.add(box(8.4, 0.2, 0.2, MATS.steel, 0, y, -4), box(8.4, 0.2, 0.2, MATS.steel, 0, y, 4), box(0.2, 0.2, 8.4, MATS.steel, -4, y, 0), box(0.2, 0.2, 8.4, MATS.steel, 4, y, 0));
  g.add(box(11, 0.5, 11, MATS.steel, 0, 19)); const d = new THREE.Mesh(new THREE.IcosahedronGeometry(6.5, 1), M(0xe4e4de, { flatShading: true, roughness: 0.6 })); d.position.y = 24.5; d.castShadow = true; g.add(d, box(0.5, 0.5, 0.5, MATS.beacon, 0, 31, 0)); return g; }
function tank() { const g = new THREE.Group(); g.add(cyl(8, 10, MATS.white, 0, 0, 0, 20), cyl(8.15, 0.5, MATS.red, 0, 7.5, 0, 20), cyl(8, 1.3, MATS.white, 0, 10, 0, 20, 2), box(0.9, 10.6, 0.2, MATS.steel, 0, 0, 8.2), box(1.2, 0.2, 2, MATS.steel, 0, 10.5, 7.4), cyl(0.3, 12, MATS.steel, 8.6, 0.6, 0, 6)); g.children[5].rotation.x = Math.PI / 2; return g; }
function mast(h = 22) { const g = new THREE.Group(); g.add(cyl(0.28, h, MATS.steel, 0, 0, 0, 6, 0.14), box(4.4, 0.25, 0.4, MATS.steel, 0, h)); for (const x of [-1.6, -0.55, 0.55, 1.6]) g.add(box(0.8, 0.6, 0.3, MATS.flood, x, h - 0.75, -0.25)); return g; }
const wheels = (g, w, zs, r = 0.5) => { for (const z of zs) for (const x of [-w / 2, w / 2]) { const t = cyl(r, 0.4, MATS.tyre, 0, 0, 0, 10); t.rotation.z = Math.PI / 2; t.position.set(x, r, z); g.add(t); } return g; };
function bowser() { const g = new THREE.Group(), t = cyl(1.25, 7, MATS.white, 0, 0, 0, 12); t.rotation.x = Math.PI / 2; t.position.set(0, 2.2, 1.2); g.add(t, box(2.5, 0.5, 9.6, MATS.dark, 0, 0.7), box(2.5, 2.1, 2.2, MATS.yellow, 0, 1.2, -3.7), box(2.3, 0.9, 0.2, MATS.glass, 0, 2.2, -4.82), box(2.52, 0.4, 7, MATS.red, 0, 2, 1.2)); return wheels(g, 2.4, [-3.6, 1.6, 3.2]); }
function tug() { const g = new THREE.Group(); g.add(box(1.9, 0.8, 3.4, MATS.yellow, 0, 0.45), box(1.7, 0.9, 1.2, MATS.yellow, 0, 1.25, 0.6), box(1.5, 0.5, 0.1, MATS.glass, 0, 1.6, -0.02), box(0.15, 0.15, 3.2, MATS.steel, 0, 0.5, -3.2)); return wheels(g, 1.9, [-1.1, 1.1], 0.42); }
function jeep(m = MATS.olive) { const g = new THREE.Group(); g.add(box(1.9, 0.8, 4.2, m, 0, 0.55), box(1.8, 0.85, 2.1, m, 0, 1.35, 0.5), box(1.7, 0.6, 0.1, MATS.glass, 0, 1.5, -0.58)); return wheels(g, 1.9, [-1.3, 1.3], 0.45); }
function crates(n = 5) { const g = new THREE.Group(), C = [MATS.rust, MATS.navy, MATS.olive, MATS.red, MATS.sandc]; for (let i = 0; i < n; i++) g.add(tbox(2.5, 2.6, 6.1, C[i % 5], (i % 3) * 2.8, i >= 3 ? 2.6 : 0, (i % 2) * 0.4, 3)); return g; }
function windsock() { const g = new THREE.Group(), s = cyl(0.45, 3.2, MATS.orange, 0, 0, 0, 8, 0.2); s.rotation.z = Math.PI / 2 + 0.25; s.position.set(1.7, 6.6, 0); g.add(cyl(0.08, 7, MATS.steel, 0, 0, 0, 5), s); return g; }
// Every mesh that shares a material becomes one mesh: a base is a few hundred boxes, and a slow graphics chip pays per mesh, not per triangle.
function fuse(g) { g.updateMatrixWorld(true); const by = new Map(); g.traverse(o => { if (!o.isMesh) return; const k = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); k.applyMatrix4(o.matrixWorld); for (const n of Object.keys(k.attributes)) if (!['position', 'normal', 'uv'].includes(n)) k.deleteAttribute(n); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(k); });
  const out = new THREE.Group(); for (const [m, list] of by) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); } return out; }
function buildBase(B) {
  const g = new THREE.Group(), put = (o, x, z, ry = 0) => { const w = new THREE.Group(); w.add(o); g.add(at(w, x, 0, z, ry)); };
  for (let i = 0; i < 5; i++) put(hangar(), 345, -430 + i * 150);                                          // the hangar line along the back of the apron
  for (let i = 0; i < 4; i++) put(shelter(), 190, 395 + i * 46);                                           // hardened shelters by the south taxiway, where a sortie starts
  put(tower(), 215, 250); put(radome(), 395, 655); put(tbox(64, 9, 18, MATS.wall, 0, 0, 0, 9), 385, 330); put(tbox(40, 6, 14, MATS.wall, 0, 0, 0, 9), 385, 420); put(tbox(26, 5, 12, MATS.wall, 0, 0, 0, 9), 300, 330, Math.PI / 2);
  g.add(box(65, 0.5, 19, MATS.roof, 385, 9, 330), box(41, 0.5, 15, MATS.roof, 385, 6, 420), box(3, 1.6, 3, MATS.steel, 370, 9.5, 330), box(3, 1.6, 3, MATS.steel, 398, 9.5, 332));
  for (let i = 0; i < 6; i++) put(tank(), 350 + (i % 3) * 22, -600 - (i / 3 | 0) * 22); g.add(box(74, 1.2, 0.6, MATS.concrete, 372, 0, -586), box(74, 1.2, 0.6, MATS.concrete, 372, 0, -636), box(0.6, 1.2, 50, MATS.concrete, 335, 0, -611), box(0.6, 1.2, 50, MATS.concrete, 409, 0, -611));
  for (let z = -650; z <= 650; z += 130) put(mast(), 262, z, Math.PI / 2);                                 // floodlights over the flight line
  put(bowser(), 150, 330, 0.3); put(bowser(), 300, -150, 1.6); put(tug(), 128, 372, -0.4); put(tug(), 240, 60, 2); put(jeep(), 196, 268, 1.2); put(jeep(MATS.sandc), 206, 274, 1.3); put(jeep(), 330, 300, 0); put(jeep(), 140, -200, 0.2);
  put(crates(6), 300, 480, 0.2); put(crates(5), 310, 505, 1.4); put(crates(4), 250, -480, 0.5); put(windsock(), 46, 560); put(windsock(), 46, -560);
  for (const z of [372, 418, 464, 510, 556]) g.add(box(0.5, 3.2, 18, MATS.sheetG, 150, 0, z));                                  // blast fences in front of the shelters would block them: these stand between the spots, end on to the runway
  for (const z of [640, 380, 0, -380, -640]) for (const x of [52, 110]) g.add(box(1.6, 0.9, 0.25, MATS.yellow, x, 0.3, z));       // taxiway signs
  const lights = [], lamp = new THREE.SphereGeometry(0.22, 6, 4); // runway edge lights
  for (let z = -B.halfLen; z <= B.halfLen; z += 60) for (const x of [-29, 29]) lights.push(lamp.clone().translate(x, 0.5, z));
  g.add(new THREE.Mesh(mergeGeometries(lights), MATS.lamp));
  const out = fuse(g); out.position.set(B.x, B.elev, B.z); return out;
}
function buildCarrier() {
  const g = new THREE.Group(), C = CARRIER; g.position.set(C.x, 0, C.z);
  const hull = new THREE.Shape(); hull.moveTo(-17, -150); hull.lineTo(17, -150); hull.lineTo(19, 60); hull.quadraticCurveTo(15, 130, 0, 162); hull.quadraticCurveTo(-15, 130, -19, 60); hull.closePath();
  const hm = new THREE.Mesh(new THREE.ExtrudeGeometry(hull, { depth: 17, bevelEnabled: false }), MATS.navy); hm.rotation.x = -Math.PI / 2; g.add(hm);
  const deckShape = new THREE.Shape(); [[-30, -150], [26, -150], [34, -60], [34, 70], [22, 150], [-14, 150], [-34, 60], [-34, -90]].forEach(([x, z], i) => i ? deckShape.lineTo(x, z) : deckShape.moveTo(x, z));
  const c = document.createElement('canvas'); c.width = 512; c.height = 2048; const x = c.getContext('2d'), sx = v => (v + 34) / 68 * 512, sz = v => (150 - v) / 300 * 2048;
  x.fillStyle = '#26292c'; x.fillRect(0, 0, 512, 2048);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '90,90,90'},${Math.random() * 0.1})`; x.fillRect(Math.random() * 512, Math.random() * 2048, 2 + Math.random() * 30, 1 + Math.random() * 3); }
  x.strokeStyle = '#d8d8d0'; x.lineWidth = 5; x.beginPath(); x.moveTo(sx(-22), sz(-150)); x.lineTo(sx(-22), sz(60)); x.moveTo(sx(4), sz(-150)); x.lineTo(sx(4), sz(60)); x.stroke();       // landing area
  x.strokeStyle = '#d9b62a'; x.setLineDash([40, 26]); x.beginPath(); x.moveTo(sx(-9), sz(-150)); x.lineTo(sx(-9), sz(60)); x.stroke(); x.setLineDash([]);
  x.strokeStyle = '#d8d8d0'; x.lineWidth = 4; x.beginPath(); x.moveTo(sx(12), sz(-20)); x.lineTo(sx(6), sz(148)); x.moveTo(sx(-4), sz(20)); x.lineTo(sx(-6), sz(148)); x.stroke();     // catapult tracks
  x.strokeStyle = '#111'; x.lineWidth = 3; for (const z of [-110, -98, -86, -74]) { x.beginPath(); x.moveTo(sx(-24), sz(z)); x.lineTo(sx(6), sz(z)); x.stroke(); }                    // arrestor wires
  x.fillStyle = '#d8d8d0'; x.font = 'bold 150px Arial'; x.textAlign = 'center'; x.fillText('71', sx(2), sz(110));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const dg = new THREE.ExtrudeGeometry(deckShape, { depth: 3, bevelEnabled: false }); const uv = dg.attributes.uv, p = dg.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 34) / 68, (p.getY(i) + 150) / 300);
  const dm = new THREE.Mesh(dg, air(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.1 }))); dm.rotation.x = -Math.PI / 2; dm.position.y = C.deck - 3; dm.receiveShadow = true; g.add(dm);
  const isl = new THREE.Group(); isl.position.set(26, C.deck, -20);
  isl.add(box(9, 12, 34, MATS.navy), box(7, 5, 20, MATS.navy, 0, 12, 2), box(7.4, 1.6, 20.4, MATS.glass, 0, 13.4, 2), cyl(1.2, 16, MATS.steel, 0, 17, -4, 8), box(6, 1, 1, MATS.steel, 0, 28, -4), cyl(3.5, 1, MATS.steel, 0, 22, 8, 12)); g.add(isl);
  return g;
}
// One mesh group per ground unit kind; destroyed units swap to a burnt shell.
export function buildGroundUnit(kind, team) {
  const g = new THREE.Group(), body = team ? MATS.sandc : MATS.olive;
  if (kind === 'truck') g.add(box(2.6, 1.3, 7, body, 0, 0.9), box(2.5, 1.6, 2.2, body, 0, 2.2, -2.2), box(2.6, 1.9, 4.2, MATS.dark, 0, 2.2, 1.2), box(2.8, 0.9, 1, MATS.dark, 0, 0, -2.3), box(2.8, 0.9, 1, MATS.dark, 0, 0, 2));
  else if (kind === 'aaa') { g.add(cyl(3.2, 1.2, MATS.concrete, 0, 0, 0, 10), box(2.2, 1.6, 2.6, body, 0, 1.2)); const guns = new THREE.Group(); guns.name = 'guns'; guns.position.y = 2.4; for (const x of [-0.5, 0.5]) { const b = cyl(0.11, 4.2, MATS.dark, 0, 0, 0, 6); b.rotation.x = Math.PI / 2 - 0.9; b.position.set(x, 1.2, -1.6); guns.add(b); } g.add(guns); }
  else if (kind === 'sam') { g.add(box(3, 1.4, 6.5, body, 0, 0.6)); for (const x of [-0.8, 0.8]) { const t = cyl(0.35, 6, MATS.white, 0, 0, 0, 8); t.rotation.x = Math.PI / 2 - 0.7; t.position.set(x, 3.4, -0.5); g.add(t); } }
  else if (kind === 'bunker') g.add(box(22, 5, 16, MATS.concrete), box(24, 1.2, 18, MATS.concrete, 0, 5), box(6, 3, 0.6, MATS.dark, 0, 0, 8.1));
  else if (kind === 'fuel') g.add(cyl(9, 9, MATS.white, 0, 0, 0, 20), cyl(9.2, 0.5, MATS.rust, 0, 6, 0, 20), cyl(9.2, 0.5, MATS.red, 0, 3, 0, 20));
  else if (kind === 'radar') { g.add(box(7, 3, 7, MATS.concrete), cyl(0.5, 7, MATS.steel, 0, 3, 0, 8)); const d = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8, 0, Math.PI * 2, 0, 0.9), MATS.white); d.rotation.x = Math.PI / 2; d.position.set(0, 11, 0); d.name = 'dish'; g.add(d); }
  else if (kind === 'hangar') { g.add(box(34, 10, 40, MATS.concrete)); const roof = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 40, 16, 1, false, 0, Math.PI), MATS.roof); roof.rotation.set(Math.PI / 2, Math.PI / 2, 0); roof.scale.set(1, 1, 0.4); roof.position.y = 10; g.add(roof); }
  else if (kind === 'ship') {
    const s = new THREE.Shape(); s.moveTo(-7, -62); s.lineTo(7, -62); s.lineTo(7.5, 20); s.quadraticCurveTo(5, 52, 0, 68); s.quadraticCurveTo(-5, 52, -7.5, 20); s.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 7, bevelEnabled: false }), MATS.navy); hull.rotation.x = -Math.PI / 2; hull.position.y = -5; hull.castShadow = true;
    g.add(hull, box(10, 6, 34, MATS.navy, 0, 2, -6), box(8, 5, 12, MATS.navy, 0, 8, 2), box(8.3, 1.3, 12.3, MATS.glass, 0, 10.6, 2), cyl(0.6, 12, MATS.steel, 0, 13, 0, 6), cyl(2.4, 5, MATS.dark, 0, 8, -14, 10, 2), cyl(2.2, 1.6, MATS.navy, 0, 2, 40, 10), cyl(2.2, 1.6, MATS.navy, 0, 2, -40, 10));
    for (const z of [40, -40]) { const b = cyl(0.25, 7, MATS.dark, 0, 0, 0, 6); b.rotation.x = Math.PI / 2 * Math.sign(z); b.position.set(0, 3.2, z + Math.sign(z) * 3.5); g.add(b); }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
export function burnOut(group) { group.traverse(o => { if (o.isMesh) o.material = MATS.fire; }); group.scale.y = 0.6; }

// A suspension bridge between the two headlands: tall enough to fly under, wide enough to dare.
function buildBridge() {
  const g = new THREE.Group(), B = BRIDGE, x0 = B.ax - 150, x1 = B.bx + 150, L = x1 - x0, tA = B.ax + 330, tB = B.bx - 330, top = 215, paint = M(0x9c3a22, { roughness: 0.6, metalness: 0.3 });
  g.add(box(L, 5, 28, paint, (x0 + x1) / 2, B.deck - 5, B.z), box(L, 0.4, 24, MATS.deck, (x0 + x1) / 2, B.deck, B.z));
  for (const tx of [tA, tB]) { for (const dz of [-15, 15]) g.add(box(9, top + 20, 7, paint, tx, -20, B.z + dz)); for (const y of [B.deck - 14, 130, 175, top - 8]) g.add(box(7, 8, 30, paint, tx, y, B.z)); g.add(box(26, 24, 52, MATS.concrete, tx, -18, B.z)); }
  const cableY = x => { if (x < tA) return B.deck + 4 + (top - B.deck - 4) * ((x - x0) / (tA - x0)) ** 1.6; if (x > tB) return B.deck + 4 + (top - B.deck - 4) * ((x1 - x) / (x1 - tB)) ** 1.6; const u = (x - tA) / (tB - tA) * 2 - 1; return B.deck + 10 + (top - B.deck - 10) * u * u; };
  const hangers = [];
  for (const dz of [-15, 15]) { const pts = []; for (let x = x0; x <= x1 + 1; x += 40) pts.push(new THREE.Vector3(x, cableY(x), B.z + dz)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.9, 6), paint));
    for (let x = x0 + 40; x < x1; x += 40) { const h = cableY(x) - B.deck; if (h > 3) hangers.push(new THREE.BoxGeometry(0.35, h, 0.35).translate(x, B.deck + h / 2, B.z + dz)); } }
  g.add(new THREE.Mesh(mergeGeometries(hangers), paint)); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
let TOWNMAT;
function buildTown() { // a harbour town beside the home base, and a lighthouse on the bridge headland
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); }, walls = [0xd9d2c2, 0xc9b9a0, 0xe6e1d6, 0xb9a48c, 0xa9b2b8, 0xd2c0a8];
  const paint = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set(c).toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.computeVertexNormals(); return geo; };
  const roof = new THREE.BufferGeometry(), A = [-0.56, 1, -0.56], B = [0.56, 1, -0.56], C = [0, 1.5, -0.56], D = [-0.56, 1, 0.56], E = [0.56, 1, 0.56], F = [0, 1.5, 0.56]; roof.setAttribute('position', new THREE.Float32BufferAttribute([A, C, B, D, E, F, A, D, F, A, F, C, B, C, F, B, F, E].flat(), 3)); // two slopes and two gables
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = TOWNMAT = air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), sh => { capped(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    vec3 wn = inverseTransformDirection(normal, viewMatrix);                                                   // windows, set out in world measure so every building has them the same size
    if (abs(wn.y) < 0.4) { float u = dot(vFogWorld.xz, vec2(-wn.z, wn.x)) / 3.3, v = vFogWorld.y / 3.0, win = step(0.24, fract(u)) * step(fract(u), 0.76) * step(0.34, fract(v)) * step(fract(v), 0.82);
      float lamp = step(0.78, fract(sin(dot(floor(vec2(u, v)), vec2(12.9898, 78.233))) * 43758.5453)) * clamp(1.4 - uSunCol.g * 1.1, 0.0, 1.0);     // some windows are lit once the sun is low
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.05, 0.065), win * 0.9); roughnessFactor = mix(roughnessFactor, 0.15, win); totalEmissiveRadiance += vec3(1.0, 0.72, 0.36) * win * lamp * 1.6; }`); }, 'town');
  const kinds = [new THREE.InstancedMesh(mergeGeometries([paint(cube, 0xffffff), paint(roof, 0x7a4a3a)]), mat, TOWN.nx * TOWN.nz), new THREE.InstancedMesh(paint(cube, 0xffffff), mat, TOWN.nx * TOWN.nz)], count = [0, 0];
  for (let c = 0; c < TOWN.nx; c++) for (let r = 0; r < TOWN.nz; r++) { const i = c * TOWN.nz + r, x = TOWN.x + (c + 0.5) * TOWN.px + (rnd(i) - 0.5) * 16, z = TOWN.z + (r + 0.5) * TOWN.pz + (rnd(i + 9) - 0.5) * 20, y = terrainHeight(x, z); if (y < 2.5) continue;
    const tall = rnd(i + 3) > 0.82, k = tall ? 1 : 0, h = tall ? 14 + rnd(i + 4) * 18 : 5.5 + rnd(i + 4) * 5;
    m.compose(new THREE.Vector3(x, y - 1, z), q.setFromAxisAngle(up, rnd(i + 5) < 0.5 ? 0 : Math.PI / 2), new THREE.Vector3(10 + rnd(i + 1) * 13, h + 1, 10 + rnd(i + 2) * 13)); kinds[k].setMatrixAt(count[k], m); kinds[k].setColorAt(count[k]++, col.setHex(walls[i % walls.length]).multiplyScalar(0.75 + rnd(i + 7) * 0.3)); }
  kinds.forEach((inst, k) => { inst.count = count[k]; inst.castShadow = inst.receiveShadow = true; g.add(inst); });
  const lx = BRIDGE.bx + 950, lz = BRIDGE.z + 250, ly = terrainHeight(lx, lz), lh = new THREE.Group(); lh.position.set(lx, ly, lz);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 5), fog: false })); lamp.position.y = 39; lamp.name = 'lamp';
  lh.add(cyl(4.2, 36, MATS.white, 0, 0, 0, 14, 2.6), cyl(4.3, 5, MATS.red, 0, 12, 0, 14, 3.9), cyl(3.4, 4, MATS.glass, 0, 36, 0, 10), cyl(3.8, 1.6, MATS.red, 0, 40, 0, 10, 0.3), box(9, 6, 12, MATS.white, 9, 0, 0), lamp); g.add(lh);
  return g;
}
// Trees near the camera: placed by the same forest pattern the terrain shader paints, a few map cells per frame.
function createTrees(scene) {
  const CELL = 160, R = 9, STEP = 15, MAX = 24000, parts = [], green = new THREE.Color(), tint = (geo, a, b) => { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) green.set(a).lerp(new THREE.Color(b), p.getY(i) / 11).toArray(c, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo.index ? geo.toNonIndexed() : geo; };
  const rr = n => { const h = Math.sin(n * 91.7) * 43758.5453; return h - Math.floor(h); };
  // every vertex's normal leans out from the middle of the crown, so a tree shades as one soft mass instead of a stack of facets
  const crown = (geo, cy) => { const p = geo.attributes.position, nrm = geo.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - cy) * 0.6 + 1.5, p.getZ(i)).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); } return geo; };
  // a spruce: six ragged tiers that droop at the edge and get lighter toward the tips
  const fir = [tint(new THREE.CylinderGeometry(0.16, 0.34, 4, 5).translate(0, 2, 0), 0x2a1e14, 0x2a1e14)];
  for (let t = 0; t < 6; t++) { const r = 3.3 - t * 0.5, y = 2.2 + t * 1.85, g = new THREE.ConeGeometry(r, 3.4 - t * 0.2, 9, 1, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const k = 0.72 + 0.55 * rr(t * 31 + Math.round(Math.atan2(p.getZ(i), p.getX(i)) * 10)); p.setXYZ(i, p.getX(i) * k, p.getY(i) - 0.5 * k, p.getZ(i) * k); }
    fir.push(crown(tint(g.rotateY(t * 0.7).translate(0, y, 0), 0x071407, 0x1f4424), 6)); }
  // a broadleaf: a short trunk under a clump of lumpy balls
  const oak = [tint(new THREE.CylinderGeometry(0.22, 0.42, 4.5, 5).translate(0, 2.25, 0), 0x2e2218, 0x2e2218)];
  for (const [x, y, z, r] of [[0, 7.2, 0, 3.4], [2.1, 6.2, 0.6, 2.5], [-1.8, 6.5, 1.3, 2.6], [0.4, 6.0, -2.2, 2.4], [-0.9, 8.8, -0.5, 2.3], [1.2, 8.4, 1.2, 2.0]]) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * rr(Math.round(p.getX(i) * 7) + Math.round(p.getY(i) * 13) * 3 + Math.round(p.getZ(i) * 5) * 7 + r * 100); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); }
    oak.push(crown(tint(g.translate(x, y, z), 0x0a1a07, 0x2b4517), 7)); }
  // a palm: a leaning trunk and a crown of fronds, each folded along its rib and hanging at the tip
  const frond = (n, seg, wide) => Array.from({ length: n }, (_, f) => { const g = new THREE.PlaneGeometry(2, 1, 2, seg), p = g.attributes.position, up = 0.55 + 0.5 * rr(f * 17 + n), L = 4.3 + 1.2 * rr(f * 5 + 3);
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, s = p.getX(i) * wide * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI * 0.92); p.setXYZ(i, s, 9.1 + up * 2.2 * t - 3.6 * t * t - Math.abs(s) * 0.55, t * L); }
    return crown(tint(g.rotateY(f / n * 6.283 + 0.4 * rr(f)).translate(1.5, 0, 0), 0x1a3a0c, 0x3f6a1c), 7); });
  const bole = (r, seg) => { const g = new THREE.CylinderGeometry(0.17, 0.3, 9.4, r, seg, true).translate(0, 4.7, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (p.getY(i) / 9.4) ** 2 * 1.5); return tint(g, 0x4a3a28, 0x6a5840); };
  const palm = [bole(6, 4), ...frond(11, 5, 0.62)], palm2 = [bole(3, 1), ...frond(6, 2, 0.85)];
  const mat = (leaf, close) => air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: leaf === 2 ? THREE.DoubleSide : THREE.FrontSide }), sh => { sh.uniforms.uClimate = CLIMATE; sh.uniforms.uTropic = TROPIC;
    if (close) sh.fragmentShader = 'varying vec4 vTree;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 float leaves = 0.5; if (vTree.w > 0.5) { vec4 L = texture(uVol, vTree.xyz * ${leaf ? '0.17' : '0.21'}), K = texture(uVol, vTree.zxy * 0.47 + 0.3); leaves = L.g * 0.45 + K.b * 0.55;                  // close by, a crown is made of leaves: light and dark sprays, holes in its rim where the sky shows
  float face = abs(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).z), much = smoothstep(420.0, 120.0, vViewPosition.z); if (leaves < (0.62 - face * 1.1) * much + 0.16) discard; diffuseColor.rgb *= mix(1.0, 0.25 + 1.5 * leaves, 0.4 + 0.6 * much); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 ${close ? 'normal = normalize(normal + (leaves - 0.5) * 0.9 * vec3(0.3, 1.0, 0.3));' : ''}
 if (uCap.w > 0.0 && uCap.b > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, uCap.rgb, uCap.w * 0.9 * ${close ? 'smoothstep(0.3, 0.6, leaves) *' : '0.8 *'} smoothstep(0.3, 0.8, inverseTransformDirection(normal, viewMatrix).y));   // snow on the boughs`);
    sh.vertexShader = 'uniform float uTime, uTropic; uniform vec4 uClimate; varying vec4 vTree;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vTree = vec4(position + instanceMatrix[3].xyz * 0.37, step(vColor.r, vColor.g));
 transformed *= 1.0 - smoothstep(${(CELL * R * 0.7).toFixed(1)}, ${(CELL * R * 0.98).toFixed(1)}, distance(instanceMatrix[3].xyz, cameraPosition)); // shrink into the distance instead of popping
 float own = fract(sin(dot(instanceMatrix[3].xz, vec2(39.35, 11.13))) * 24634.63);
 ${leaf === 1 ? `if (vColor.g > vColor.r) { float lum = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)) / 0.042;                                                                 // the crown, not the trunk: leaves take the colour of the season, each tree its own
  vColor.rgb = mix(vColor.rgb, lum * (own < 0.22 ? vec3(0.34, 0.045, 0.012) : own < 0.62 ? vec3(0.44, 0.15, 0.014) : own < 0.9 ? vec3(0.5, 0.3, 0.025) : vec3(0.07, 0.1, 0.02)), uClimate.z);
  vColor.rgb = mix(vColor.rgb, lum * (own < 0.24 ? vec3(0.78, 0.5, 0.56) : own < 0.32 ? vec3(0.8, 0.76, 0.7) : vec3(0.1, 0.19, 0.03)), uClimate.w);
  vColor.rgb = mix(vColor.rgb, lum * vec3(0.03, 0.095, 0.014), uTropic); }` : ''}
 vColor.rgb *= 0.65 + 0.6 * fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
 transformed.xz += (transformed.y * transformed.y) * 0.0025 * vec2(sin(uTime * 1.3 + instanceMatrix[3].x * 0.05), cos(uTime * 1.1 + instanceMatrix[3].z * 0.05)); // the tops sway                     // no two trees the same green`); }, 'trees' + leaf + !!close);
  const mats = [mat(0, true), mat(1, true), mat(2, true), mat(0), mat(1), mat(2)];
  // the same two trees for the distance, a tenth of the work: two plain cones, and two rough balls
  const lump = (x, y, z, r, d) => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.3 * rr(Math.round(p.getX(i) * 7) + Math.round(p.getY(i) * 13) * 3 + Math.round(p.getZ(i) * 5) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } return crown(tint(g.translate(x, y, z), 0x0a1a07, 0x2b4517), 7); };
  const fir2 = [[2.9, 6.5, 4.6], [1.9, 6.5, 9.4]].map(([r, h, y]) => crown(tint(new THREE.ConeGeometry(r, h, 6, 1, true).translate(0, y, 0), 0x071407, 0x1f4424), 6)), oak2 = [lump(0.4, 6.6, 0, 3.9, 0), lump(-0.6, 8.2, 0.6, 2.8, 0)];
  const meshes = [fir, oak, palm, fir2, oak2, palm2].map((parts, k) => { const mesh = new THREE.InstancedMesh(mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; })), mats[k], MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = k < 3; scene.add(mesh); return mesh; });
  const cells = new Map(), queue = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
  let land = 'temperate';
  function build(cx, cz) {
    const out = [[], [], []], hot = land === 'tropic', dry = land === 'desert', low = hot ? 0.24 : 0.42;
    for (let i = 0; i < CELL / STEP; i++) for (let j = 0; j < CELL / STEP; j++) {
      const x = cx * CELL + (i + hash(cx * 31 + i, cz * 17 + j)) * STEP, z = cz * CELL + (j + hash(cz * 13 + j, cx * 7 + i)) * STEP, h = terrainHeight(x, z);
      if (h < (hot || dry ? 5 : 9) || h > (dry ? 40 : 1450) || FLATS.some(F => Math.abs(x - F[0]) < F[2] + 500 && Math.abs(z - F[1]) < F[3] + 300) || (x > TOWN.x - 40 && x < TOWN.x + TOWN.nx * TOWN.px + 40 && z > TOWN.z - 40 && z < TOWN.z + TOWN.nz * TOWN.pz + 40)) continue;
      const forest = sm(low, low + 0.16, sfbm(x / 95, z / 95) * 0.6 + sfbm(x / 1100, z / 1100) * 0.5); if (forest < 0.35 + 0.5 * hash(i + cx, j + cz) || (dry && hash(x, z) > 0.3)) continue;
      if (Math.abs(terrainHeight(x + 6, z) - h) + Math.abs(terrainHeight(x, z + 6) - h) > (hot ? 10 : 5)) continue; // too steep: rock
      const s = 0.7 + hash(x, z) * 1.1; m.compose(v.set(x, h - 0.4, z), q.setFromAxisAngle(yAxis, hash(z, x) * 6.28), sc.set(s, s * (0.9 + hash(x + 1, z) * 0.5), s)); out[dry || (hot && hash(x * 3, z * 7) < (h < 60 ? 0.75 : 0.12)) ? 2 : hot || (land !== 'winter' && h < 520 + 300 * hash(cx, cz) && hash(x * 3, z * 7) < (h < 200 ? 0.75 : 0.4)) ? 1 : 0].push(...m.elements);   // broadleaf woods low down, spruce higher up; all spruce in winter; palms on a hot shore
    }
    return out.map(o => new Float32Array(o));
  }
  const look = new THREE.Vector3(); let centre = '', dirty = false, facing = 9;
  return { grow(name) { if (name !== land) { land = name; cells.clear(); centre = ''; } }, update(p, agl, camera, lite) {
    const NEAR = lite ? 1 : 2; if (agl > 3200) { for (const m of meshes) m.count = 0; centre = ''; return; }
    camera.getWorldDirection(look); const yaw = Math.atan2(look.x, look.z), wide = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(camera.aspect, 1)) + 0.5, all = Math.abs(look.y) > 0.6; if (all !== (facing === 7) || (!all && Math.abs(Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing))) > 0.35)) { facing = all ? 7 : yaw; dirty = true; }   // only woods in front of the camera are handed over, chosen again when it has turned twenty degrees
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL), key = cx + ',' + cz;
    if (key !== centre) { centre = key; queue.length = 0; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i * i + j * j <= R * R && !cells.has((cx + i) + ',' + (cz + j))) queue.push([cx + i, cz + j, i * i + j * j]); queue.sort((a, b) => b[2] - a[2]); dirty = true;
      if (cells.size > 700) for (const k of cells.keys()) { const [a, b] = k.split(',').map(Number); if ((a - cx) ** 2 + (b - cz) ** 2 > (R + 3) ** 2) cells.delete(k); } }
    for (let n = 0; n < 5 && queue.length; n++) { const [a, b] = queue.pop(); cells.set(a + ',' + b, build(a, b)); dirty = true; }
    if (!dirty) return; dirty = false;
    meshes.forEach((mesh, s) => { let n = 0; const arr = mesh.instanceMatrix.array, close = s < 3;
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const d = i * i + j * j; if (d > R * R || (d <= NEAR * NEAR) !== close) continue; const c = cells.get((cx + i) + ',' + (cz + j))?.[s % 3]; if (!c?.length || n + c.length > MAX * 16) continue;
        if (!all && d > 4 && Math.abs(Math.atan2(Math.sin(Math.atan2(i, j) - facing), Math.cos(Math.atan2(i, j) - facing))) > wide + 0.9 / Math.sqrt(d)) continue; arr.set(c, n); n += c.length; }
      mesh.count = n / 16; mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n); mesh.instanceMatrix.needsUpdate = true; });
  } };
}

// The seasons and places the same islands are seen in. mix: winter, desert, autumn, spring; hot: the tropics; shoal: colour of shallow water and the depth it reaches to; deep; town: a wash over its walls.
const CLIMATE = { value: new THREE.Vector4() }, TROPIC = { value: 0 };
export const CLIMATES = {
  temperate: { mix: [0, 0, 0, 0], shoal: [0.03, 0.2, 0.19, 30], deep: [0.006, 0.028, 0.045] }, autumn: { mix: [0, 0, 1, 0], shoal: [0.035, 0.12, 0.1, 24], deep: [0.008, 0.022, 0.03] },
  winter: { mix: [1, 0, 0, 0], shoal: [0.03, 0.11, 0.14, 20], deep: [0.006, 0.016, 0.026], ice: 1 }, spring: { mix: [0, 0, 0, 1], shoal: [0.03, 0.24, 0.2, 30], deep: [0.006, 0.034, 0.05] },
  desert: { mix: [0, 1, 0, 0], shoal: [0.05, 0.34, 0.3, 45], deep: [0.005, 0.045, 0.07], town: [1.05, 0.8, 0.55] }, tropic: { mix: [0, 0, 0, 0], hot: 1, shoal: [0.07, 0.52, 0.46, 75], deep: [0.003, 0.055, 0.09], town: [1.15, 1.12, 1.05] } };
export function createWorld(scene, renderer) {
  const terrain = createTerrain(scene, renderer), sea = createSea(scene, renderer), trees = createTrees(scene), town = buildTown();
  const bases = [buildBase(HOME), buildBase(ENEMY_BASE)]; scene.add(...bases, buildCarrier(), buildBridge(), town);
  const lamp = town.getObjectByName('lamp');
  return { update(camera, agl, clock, lite) { const camPos = camera.position; terrain.update(camPos); for (const b of bases) b.visible = b.position.distanceToSquared(camPos) < 2e8;   /* beyond 14 km a hangar is a pixel or two */ sea.update(camPos, lite); trees.update(camPos, agl, camera, lite); lamp.visible = Math.sin(clock * 1.6) > 0.55; const on = AIR.uLamps.value; MATS.flood.emissiveIntensity = 0.2 + 5.8 * on; MATS.wall.emissiveIntensity = 1.6 * on; },
    climate(name) { const c = CLIMATES[name] || CLIMATES.temperate; CLIMATE.value.fromArray(c.mix); TROPIC.value = c.hot || 0; sea.tone(c); TOWNMAT.color.setRGB(...(c.town || [1, 1, 1])); trees.grow(name); } };
}
export { MATS, box, cyl, fuse };
