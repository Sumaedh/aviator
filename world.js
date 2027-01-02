// The place: eroded islands drawn entirely on the graphics card, the sea, two airfields, a carrier, ground units.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR, AIR_GLSL, air, pools, pie } from './gfx.js';
import { buildCarrier } from './carrier.js';
import { createTargets } from './targets.js';
import { buildTown, buildStation, seeOff } from './town.js';
import { createStock, wash } from './stock.js';
import { createCrowd } from './crowd.js';
import { createGrass } from './grass.js';
import { FIELD, PLAN, SWARD_GLSL, ACRE_GLSL, markings } from './field.js';
import { createTrees, FRAYED } from './trees.js';
import { createShade } from './shade.js';
import { createShore } from './shore.js';
import { createBoats, WAKES, WAKE_GLSL } from './boats.js';
import { createGates } from './gates.js';
export { loadTrees } from './trees.js';
import { createSkerry, HEAD } from './skerry.js'; import { HILL_GLSL, SOIL_GLSL, X as HALX, Z as HALZ } from './halcyon.js';
import { createBridge } from './bridge.js'; import { FALLS_GLSL, BOIL_GLSL } from './falls.js'; import { createFalls } from './cataract.js';
import { ISLES, ISLES_GLSL, BASIN } from './isles.js';
export { loadStock, hands, handed } from './stock.js';
export { loadCrowd } from './crowd.js';
import { TERRAIN_GLSL, TOWN, district, HOME, ENEMY_BASE, CARRIER, terrainHeight, inland, RELIEF, EDGE, WAVES, dotPixels, DOTS_GLSL } from './terrain.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const DOTS = { value: new THREE.DataTexture(dotPixels(), 512, 512) }; DOTS.value.needsUpdate = true;

// Photographs of the ground seen from above (assets/ground.webp: 10 tiles of 1024 px, 2 across), kept as one texture array so the terrain shader reads any of them
// through a single sampler. Layers: 0 grass, 1 alpine meadow, 2 rock, 3 sand, 4 snow, 5 asphalt, 6 forest canopy, 7 crop rows, 8 apron concrete, 9 old tarmac. Each tile averages a quarter of white,
// so until the sheet has loaded a flat quarter-grey stands in and the land looks as it did without photographs. Layer 10 is the face of a mountain wall (assets/cliff.webp, `crag` below): how light, slope along and up, how far out. Layers 11 and 12 (assets/stones.webp) are the stones of a river bank and the floor of a desert.
const GROUND_N = 13, GROUND = { value: groundArray(new Uint8Array(GROUND_N * 4).fill(137), 1) };
function groundArray(data, size) { const t = new THREE.DataArrayTexture(data, size, size, GROUND_N); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.onUpdate = () => { t.image.data = null; }; t.needsUpdate = true; return t; }   // 42 MB, only weight once the chip has them
export const loadGround = come => come.then(data => { GROUND.value.dispose(); GROUND.value = groundArray(data, Math.sqrt(data.length / 4 / GROUND_N)); });

// ---------------------------------------------------------------- terrain: nested grids, heights computed in the vertex shader
const N = 128, CELLS = [12, 48, 192, 768];
function gridGeometry(gap = 0) { // gap: leave out the middle, this many cells each way, where a finer grid always lies. (N+1)^2 grid in -N/2..N/2
  const pos = [], idx = [], n = N + 1, at = (i, j) => j * n + i;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i - N / 2, 0, j - N / 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.max(Math.abs(i + 0.5 - N / 2), Math.abs(j + 0.5 - N / 2)) > gap) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  return pie(new THREE.Float32BufferAttribute(pos, 3), idx, 0.31, gap ? null : a => Math.max(Math.abs(pos[a * 3]), Math.abs(pos[a * 3 + 2])) < 12);   // a grid's middle is up to three cells from the camera
}
const BASES_GLSL = `const vec4 BASES[2] = vec4[](vec4(${HOME.x}.0, ${HOME.z}.0, ${HOME.halfLen}.0, ${HOME.elev}.0), vec4(${ENEMY_BASE.x}.0, ${ENEMY_BASE.z}.0, ${ENEMY_BASE.halfLen}.0, ${ENEMY_BASE.elev}.0));`;
// Heights and facings for each grid are worked out once, into a picture of one pixel per corner, and again only when the grid moves on with the camera. The shader that places the
// corners then reads one pixel each, where it used to run the whole landscape formula five times over, every frame, and again for the sea's mirror picture.
const HEIGHTS = `uniform float uCell; uniform vec2 uCentre;\n${TERRAIN_GLSL}
  void main() { vec2 p = (floor(gl_FragCoord.xy) - ${N / 2}.0) * uCell + uCentre; float e = uCell * 0.6; gl_FragColor = vec4(terrainH(p), terrainH(p - vec2(e, 0.0)) - terrainH(p + vec2(e, 0.0)), terrainH(p - vec2(0.0, e)) - terrainH(p + vec2(0.0, e)), 1.0); }`;
function terrainMaterial(cell, centre, hole, grid) {   // grid: that picture, or nothing where the graphics cannot draw into one so exact
  const m = pools(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }));
  return air(m, sh => {
    Object.assign(sh.uniforms, { uCell: { value: cell }, uCentre: centre, uHole: { value: hole }, uGround: GROUND, uClimate: CLIMATE, uTropic: TROPIC, uDepth: DEPTH, uDots: DOTS, uIsles: ISLES, uGrid: { value: grid?.texture ?? null }, uField: FIELD });
    sh.vertexShader = `uniform float uCell; uniform vec2 uCentre; varying vec3 vWp; varying vec3 vWn;\n${grid ? 'uniform highp sampler2D uGrid;' : TERRAIN_GLSL}\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec2 wxz = position.xz * uCell + uCentre; float e = uCell * 0.6;
        vec3 ht = ${grid ? `texelFetch(uGrid, ivec2(position.xz + ${N / 2}.5), 0).xyz` : 'vec3(terrainH(wxz), terrainH(wxz - vec2(e, 0.0)) - terrainH(wxz + vec2(e, 0.0)), terrainH(wxz - vec2(0.0, e)) - terrainH(wxz + vec2(0.0, e)))'}; float hC = ht.x;
        if (max(abs(position.x), abs(position.z)) > ${N / 2}.0 - 0.5) { bool sideways = abs(position.x) > ${N / 2}.0 - 0.5; float c = sideways ? position.z : position.x, c0 = floor(c / 4.0) * 4.0, k = (c - c0) / 4.0;   // the rim follows the straight edges of the next, four times coarser grid, or daylight shows between the two
          if (k > 0.0) { vec2 a = sideways ? vec2(position.x, c0) : vec2(c0, position.z), b = sideways ? vec2(position.x, c0 + 4.0) : vec2(c0 + 4.0, position.z); hC = mix(${grid ? `texelFetch(uGrid, ivec2(a + ${N / 2}.5), 0).x, texelFetch(uGrid, ivec2(b + ${N / 2}.5), 0).x` : 'terrainH(a * uCell + uCentre), terrainH(b * uCell + uCentre)'}, k); } }
        vec3 objectNormal = normalize(vec3(ht.y, 2.0 * e, ht.z)); vWn = objectNormal;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(wxz.x, (hC < 0.0 ? hC * 2.0 - 1.0 : hC), wxz.y); vWp = vec3(wxz.x, hC, wxz.y);`);
    sh.fragmentShader = `uniform vec4 uHole; uniform vec4 uClimate; uniform float uTropic; uniform sampler2D uDepth; uniform highp sampler2DArray uGround; uniform sampler2D uField; varying vec3 vWp; varying vec3 vWn;\nuniform sampler2D uReliefN; uniform vec4 uReliefBox; uniform float uReliefOn;\n#define POOL flood\n${ACRE_GLSL}\n${DOTS_GLSL}\n${BASES_GLSL}\n${FALLS_GLSL}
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
      // The face of a mountain wall (tools/cliff.py, layer 10): how light it is, its slope along and up the wall, how far it stands out. Two sizes at a time: 230 m with what lies on it close to, 230 m with its gullies further off, those alone from afar.
      void crag(vec2 p, vec2 dx, vec2 dy, float w, float dCam, inout vec4 c) { if (w < 0.03) return; float n = 1.0 - smoothstep(500.0, 1100.0, dCam), f = smoothstep(5000.0, 11000.0, dCam);
        vec4 b = vec4(0.25, 0.5, 0.5, 0.5); if (n < 1.0) b = mix(textureGrad(uGround, vec3(p.x / 941.0 + 0.37, p.y / 941.0, 10.0), dx / 941.0, dy / 941.0), b, n); if (n > 0.0) b += (textureGrad(uGround, vec3(p / 41.0, 10.0), dx / 41.0, dy / 41.0) - vec4(0.25, 0.5, 0.5, 0.5)) * n * 0.7;
        vec4 a = f < 1.0 ? textureGrad(uGround, vec3(p / 230.0, 10.0), dx / 230.0, dy / 230.0) : vec4(0.25, 0.5, 0.5, 0.5); a = mix(a, vec4(0.25, 0.5, 0.5, 0.5), f);
        c += w * vec4(a.r * b.r * 16.0, (a.gb + b.gb - 1.0) * 4.0, a.a - 0.5 + (b.a - 0.5) * mix(4.0, 0.2, n)); }
      ${HEAD}
      ${HILL_GLSL}
      ${SOIL_GLSL}
      ${FRAYED}
      ${ISLES_GLSL}
      ${SWARD_GLSL}
      vec3 mown(vec3 land, vec3 photo, float moist) { return mix(mix(sward(moist), vec3(0.2, 0.15, 0.05), 0.4 * uClimate.z) * mix(vec3(dot(photo, vec3(0.333))), photo, 0.5), land, clamp(uClimate.x + uClimate.y + 0.5 * uTropic, 0.0, 0.9)); }   // kept grass: gardens, which are watered, and the airfield
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vWp.x - uHole.x) < uHole.z && abs(vWp.z - uHole.y) < uHole.z) discard;         // a finer grid draws this part
        if (vWp.y < -12.0) discard;                                                                                        // sea bed: the sea lies over it
        vec2 coast = textureLod(uDepth, (vWp.xz - uReliefBox.xy) * uReliefBox.zw, 0.0).rg;
        if (vWp.y < 9.0 && distance(vWp, cameraPosition) > 500.0 && coast.x < -0.1) discard;     // far off the mesh is too coarse to follow the coast: what is really water is left to the sea
        vec4 rl = texture2D(uReliefN, (vWp.xz - uReliefBox.xy) * uReliefBox.zw); vec3 nMap = vec3(rl.r * 2.0 - 1.0, 0.0, rl.g * 2.0 - 1.0); nMap.y = sqrt(max(1.0 - dot(nMap.xz, nMap.xz), 0.01));   // the baked normal carries gullies the far mesh is too coarse to hold
        float skyVis = mix(1.0, rl.b, uReliefOn);
        vec3 nGeo = normalize(mix(normalize(vWn), nMap, uReliefOn)); float slope = 1.0 - nGeo.y, h = vWp.y, dCam = distance(vWp, cameraPosition), nearK = 1.0 - smoothstep(350.0, 2200.0, dCam); // fine grain is dropped with distance, before it turns to shimmer
        vec3 dpx = dFdx(vWp), dpy = dFdy(vWp); kC = 1.0 - smoothstep(12.0, 75.0, dCam); float kN = 1.0 - smoothstep(300.0, 1500.0, dCam), kF = smoothstep(4000.0, 14000.0, dCam);                  // which sizes of the ground photographs show at this distance
        float nBig = sFbm(vWp.xz / 1100.0), nMid = sFbm(vWp.xz / 95.0), nFine = mix(0.5, sNoise(vWp.xz / 6.0), nearK), damp = sNoise(vWp.xz / 430.0 + 31.7) * 0.6 + nBig * 0.4, moist = damp + (nMid - 0.5) * 0.55, head_ = openHead(frayed(vWp.xz)), hill_ = bareHill(vWp.xz), open_ = max(head_, hill_), soil_ = soil(vWp.xz); moist += 0.2 * head_ - 0.1 * hill_;   // greener in the hollows and by the woods: no field is one colour (grass.js has the same)
        vec3 dA = sNoiseD(vWp.xz / 46.0), dB = sNoiseD(vWp.xz / 9.0); dB.x = mix(0.5, dB.x, nearK);
        float w0 = uReliefOn > 0.5 ? rl.a * 127.5 - 64.0 : 64.0, brink = w0 - nMid * 3.4 - nFine * 1.6, lake_ = 0.0, flood = 0.0; vec4 mirror_ = vec4(0.0); moist += 0.22 * (1.0 - smoothstep(12.0, 90.0, w0 + 30.0 * (nMid - 0.5)));   // metres to the edge of a river or a lake, less than nothing in the water (tools/rivers.py); greener beside it
        // Ground cover: lush where it is wet and low, dry and brown toward the heights, never one flat green.
        vec3 grass = mix(vec3(0.2, 0.17, 0.07), vec3(0.07, 0.12, 0.034), smoothstep(0.36, 0.6, moist));
        grass = mix(grass, vec3(0.135, 0.112, 0.066), smoothstep(420.0, 1150.0, h + dA.x * 220.0)) * (0.86 + 0.28 * nFine);
        grass = mix(grass, vec3(0.3, 0.235, 0.14) * (0.8 + 0.4 * nFine), uClimate.y * 0.92);                                                               // uClimate: x winter, y desert, z autumn, w spring; uTropic: a hot, wet coast. The land keeps its shape; its cover changes
        vec2 q = vWp.xz - (abs(vWp.x - BASES[0].x) + abs(vWp.z - BASES[0].y) < abs(vWp.x - BASES[1].x) + abs(vWp.z - BASES[1].y) ? BASES[0].xy : BASES[1].xy), crest_ = vec2(0.0); float gravel_ = 0.0;   // from the nearer airfield
        if (uClimate.y > 0.5) { vec3 bend = sNoiseD(vWp.xz / 330.0 + 2.7);   // the desert: plains of dark stones, sheets of pale sand between them, and where the sand lies deep and level, dunes across the wind
          gravel_ = smoothstep(0.42, 0.56, 0.62 * sNoise(vWp.xz / 1900.0 + 9.2) + 0.38 * nBig + 0.3 * (nMid - 0.5) + 2.5 * slope); grass = mix(vec3(0.38, 0.28, 0.155), vec3(0.205, 0.148, 0.1), gravel_) * (0.84 + 0.32 * nFine) * (0.9 + 0.2 * nMid);
          float deep = (1.0 - smoothstep(0.0, 0.5, gravel_)) * (1.0 - smoothstep(0.012, 0.04, slope)) * smoothstep(26.0, 60.0, w0) * smoothstep(120.0, 360.0, coast.y) * max(smoothstep(800.0, 1100.0, abs(q.x)), smoothstep(1500.0, 1900.0, abs(q.y))) * (1.0 - head_) * smoothstep(900.0, 1200.0, distance(vWp.xz, vec2(${TOWN.x + 300}.0, ${TOWN.z + 720}.0)));
          if (deep > 0.0) { const vec2 wind = vec2(0.86, 0.51); vec3 kink = sNoiseD(vWp.xz / 105.0 + 1.3); float tall = deep * (0.3 + 0.7 * smoothstep(0.25, 0.65, sNoise(vWp.xz / 540.0 + 5.5)));
            for (int i = 0; i < 2; i++) { float W = i == 0 ? 190.0 : 31.0, f = fract(dot(vWp.xz, wind) / W + bend.x * (i == 0 ? 1.5 : 5.0) + kink.x * (i == 0 ? 0.34 : 1.1)), up = f / 0.76, down = (f - 0.76) / 0.24, seen = tall * (1.0 - smoothstep(0.12, 0.45, max(length(dpx.xz), length(dpy.xz)) / W)), lee = step(0.76, f);   // a long back, a short steep lee
              crest_ += mix(6.0 * up * (1.0 - up) / 0.76, -6.0 * down * (1.0 - down) / 0.24, lee) * seen * (i == 0 ? 19.0 : 0.6) * (wind / W + bend.yz * (i == 0 ? 1.5 : 5.0) / 330.0 + kink.yz * (i == 0 ? 0.34 : 1.1) / 105.0);
              if (i == 0) grass *= 1.0 + seen * (mix(up * up * (3.0 - 2.0 * up), 1.0 - down * down * (3.0 - 2.0 * down), lee) * 0.32 - 0.17 - 0.9 * lee * down * (1.0 - down)); } } }
        vec3 forest = mix(vec3(0.022, 0.052, 0.022), vec3(0.075, 0.08, 0.04), uClimate.y);
        if (uClimate.z + uClimate.w + uTropic > 0.0) {
          float leafy = 1.0 - smoothstep(420.0, 950.0, h + dA.x * 240.0), tone = sNoise(vWp.xz / 38.0 + 7.3) * 0.6 + dB.x * 0.4;                                       // broadleaf woods low down, spruce above: only the leaves turn with the year
          grass = mix(grass, mix(vec3(0.27, 0.185, 0.06), vec3(0.17, 0.135, 0.042), smoothstep(0.36, 0.6, moist)) * (0.86 + 0.28 * nFine), uClimate.z * 0.85);
          grass = mix(grass, vec3(0.105, 0.195, 0.034) * (0.86 + 0.28 * nFine), uClimate.w * 0.75 * (1.0 - smoothstep(650.0, 1200.0, h)));
          grass = mix(grass, vec3(0.055, 0.13, 0.026) * (0.86 + 0.28 * nFine), uTropic * 0.9);
          forest = mix(forest, mix(mix(vec3(0.2, 0.04, 0.012), vec3(0.33, 0.16, 0.018), smoothstep(0.3, 0.62, tone)), vec3(0.06, 0.075, 0.02), smoothstep(0.72, 0.85, nMid)), uClimate.z * leafy);
          forest = mix(forest, mix(vec3(0.075, 0.135, 0.022), vec3(0.6, 0.36, 0.42), smoothstep(0.6, 0.72, tone) * 0.8), uClimate.w * leafy);                         // spring: new leaves, and wild cherry in flower
          forest = mix(forest, vec3(0.02, 0.066, 0.014), uTropic); }
        if (hill_ > 0.0) grass = mix(mix(grass, mix(vec3(0.2, 0.17, 0.065), vec3(0.105, 0.12, 0.034), smoothstep(0.44, 0.72, moist)) * (0.86 + 0.28 * nFine), 0.8 * hill_ * (1.0 - uClimate.y)), mix(vec3(0.3, 0.205, 0.13), vec3(0.2, 0.135, 0.085), dB.x) * (0.86 + 0.28 * nFine), soil_);   // halcyon.js
        forest *= 0.6 + 0.8 * dB.x;
        vec3 rock = mix(vec3(0.1, 0.095, 0.09), vec3(0.3, 0.27, 0.235), nMid * 0.4 + nBig * 0.6) * mix(vec3(1.0), vec3(1.5, 1.05, 0.7), uClimate.y) * mix(vec3(1.0), vec3(0.5, 0.53, 0.46), uTropic) * (0.9 + 0.2 * dB.x); // bare rock
        vec3 sand = mix(mix(vec3(0.55, 0.49, 0.36), vec3(0.6, 0.43, 0.25), uClimate.y), vec3(0.86, 0.8, 0.66), uTropic) * (0.85 + 0.3 * nFine);
        vec2 onIsle = isle(vWp.xz);   // the islands by the bridge: how far to the road (isles.js)
        float bluff = smoothstep(0.13, 0.36, abs(coast.x) / max(abs(coast.y), 5.0)) * (1.0 - smoothstep(90.0, 190.0, coast.y));   // near the sea and high above it: rock, not beach
        float trees = smoothstep(44.0, 104.0, coast.y + (nMid - 0.5) * 60.0) * smoothstep(0.42 - 0.18 * uTropic, 0.58 - 0.18 * uTropic, nMid * 0.6 + nBig * 0.5) * (1.0 - smoothstep(1000.0, 1500.0, h)) * smoothstep(8.0 - 5.0 * uTropic, 30.0 - 22.0 * uTropic, h) * (1.0 - 0.82 * uClimate.y) * (1.0 - open_) * (1.0 - onIsle.y);   // none on the lighthouse headland
        float lush = smoothstep(0.42, 0.55, moist) * (1.0 - smoothstep(420.0, 1150.0, h + dA.x * 220.0)); vec3 turf = vec3(1.0);                             // photographs: grass where it is lush, alpine meadow where it is dry or high
        float wood = trees; trees *= smoothstep(5.0, 15.0, brink + (dB.x - 0.5) * 8.0);
        if (trees < 0.99) { float two = uClimate.y > 0.5 ? gravel_ : lush; vec2 Ls = uClimate.y > 0.5 ? vec2(12.0, 3.0) : vec2(0.0, 1.0); turf = gnd(vWp.xz, dpx.xz, dpy.xz, soil_ > 0.5 ? 9.0 : two > 0.5 ? Ls.x : Ls.y, kN, kF); if (soil_ > 0.5) turf = max(turf, vec3(0.8)); if (soil_ < 0.5 && abs(two - 0.5) < 0.49) turf = mix(turf, gnd(vWp.xz, dpx.xz, dpy.xz, two > 0.5 ? Ls.y : Ls.x, kN, kF), min(two, 1.0 - two)); grass *= turf; }
        if (trees > 0.01) forest *= gnd(vWp.xz, dpx.xz, dpy.xz, 6.0, kN, kF);                                                             // tree crowns from above
        if (h < 12.0 + 12.0 * uTropic || brink < 20.0) sand *= gnd(vWp.xz, dpx.xz, dpy.xz, 3.0, kN, kF);
        vec3 col = mix(grass, forest, trees);
        // Farmland on the low, level ground: fields of pasture, stubble, plough and crop, with hedges between them.
        vec4 B = BASES[abs(vWp.x - BASES[0].x) + abs(vWp.z - BASES[0].y) < abs(vWp.x - BASES[1].x) + abs(vWp.z - BASES[1].y) ? 0 : 1]; float L = B.z;                                         // the nearer airfield
        float hedge_ = 0.0, farm = (abs(q.x) > 645.0 || abs(q.y) > L + 160.0 ? 1.0 : smoothstep(0.0, 2.0, lea(q, L))) * (1.0 - smoothstep(0.012, 0.035, slope)) * smoothstep(9.0, 16.0, h) * (1.0 - smoothstep(140.0, 220.0, h)) * (1.0 - trees) * (1.0 - uClimate.y) * (1.0 - uTropic) * (1.0 - open_) * smoothstep(12.0, 20.0, w0) * smoothstep(900.0, 1000.0, distance(vWp.xz, vec2(${(HALX + 540).toFixed(1)}, ${(HALZ + 20).toFixed(1)})));   // none on Halcyon: a crest is level too, and a hedge ran along it
        if (farm > 0.01) { vec2 fp = acre(vWp.xz, nBig, damp), fi = floor(fp), ff = fract(fp);
          float fr = tHash(int(fi.x), int(fi.y)), edge = min(min(ff.x, 1.0 - ff.x) * 150.0, min(ff.y, 1.0 - ff.y) * 95.0); vec3 crop_ = crop(fr);
          vec2 fm = vec2(0.8 * vWp.x - 0.6 * vWp.z, 0.6 * vWp.x + 0.8 * vWp.z), fdx = vec2(0.8 * dpx.x - 0.6 * dpx.z, 0.6 * dpx.x + 0.8 * dpx.z), fdy = vec2(0.8 * dpy.x - 0.6 * dpy.z, 0.6 * dpy.x + 0.8 * dpy.z);
          bool along = fr > 0.5; vec3 rowsT = textureGrad(uGround, vec3((along ? fm : fm.yx) / 90.0, 7.0), (along ? fdx : fdx.yx) / 90.0, (along ? fdy : fdy.yx) / 90.0).rgb * 4.0;     // crop rows, lying along each field
          rowsT = mix(vec3(dot(rowsT, vec3(0.333))), rowsT, 0.6 - 0.35 * (uClimate.z + uClimate.w)); vec3 sod_ = mix(vec3(dot(turf, vec3(0.333))), turf, 0.4) * (fr < 0.55 || fr >= 0.75 ? 1.0 - 0.3 * kC : 1.0);   // the photographs give light and dark and little of their own green and red, which on a field in season came out acid and salmon; near by what stands shades its ground
          hedge_ = 1.0 - smoothstep(2.0, 4.5, edge - (nFine - 0.5) * 5.0); crop_ *= (fr < 0.3 ? rowsT * mix(vec3(1.0), sod_, kC) : fr < 0.55 || fr >= 0.75 ? sod_ : vec3(dot(rowsT, vec3(0.333))) * mix(vec3(1.0), sod_, kC)) * (0.9 + 0.2 * nFine);                              // crop, stubble or pasture, and bare furrows
          col = mix(col, mix(vec3(0.028, 0.055, 0.024) * mix(vec3(1.0), turf * 1.6, kC), crop_, 1.0 - hedge_), farm); hedge_ *= farm; }
        if (bluff > 0.01 && h < 18.0) sand = mix(sand, rock * textureGrad(uGround, vec3(vWp.xz / 37.0, 2.0), dpx.xz / 37.0, dpy.xz / 37.0).rgb * 4.0, bluff);
        col = mix(sand, col, max(smoothstep(1.5, 8.0 + 9.0 * uTropic, h + nFine * 3.0), uTropic * smoothstep(1.2, 3.0, h) * smoothstep(30.0, 62.0, coast.y + (nMid - 0.5) * 60.0 + (nFine - 0.5) * 14.0)));   // in the tropics the beach is wide, but behind it everything is overgrown
        vec3 rough_ = vec3(0.0); float tone = 1.0, stand = 0.0, hew = smoothstep(0.07, 0.16, slope), sheer = slope;   // on a slope the rock itself is laid, from the side it is seen from; what of it looks up carries grass or snow
        if (hew > 0.0) { vec3 w = pow(abs(nGeo), vec3(6.0)); w /= w.x + w.y + w.z; vec2 bend = vec2(nBig * 210.0, nMid * 14.0); vec4 c = vec4(0.0), t = vec4(0.0);
          crag(vWp.xy + bend, dpx.xy, dpy.xy, w.z, dCam, t); rough_ += vec3(t.y, t.z, 0.0); c += t; t = vec4(0.0); crag(vWp.zy + bend, dpx.zy, dpy.zy, w.x, dCam, t); rough_ += vec3(0.0, t.z, t.y); c += t; t = vec4(0.0); crag(vWp.xz + bend, dpx.xz, dpy.xz, w.y, dCam, t); rough_ += vec3(t.y, 0.0, t.z); c += t;
          tone = mix(1.0, c.x / max(w.x * step(0.03, w.x) + w.y * step(0.03, w.y) + w.z * step(0.03, w.z), 0.01), hew * (0.82 - 0.22 * smoothstep(500.0, 3000.0, dCam))); stand = c.w * hew; rough_ *= (0.5 - 0.12 * smoothstep(500.0, 3000.0, dCam)) * hew; sheer = 1.0 - normalize(nGeo - rough_).y; }
        float bare = mix(slope, sheer, 0.55) + stand * 0.25, cliff = smoothstep(0.2 + 0.2 * uTropic, 0.3 + 0.24 * uTropic, bare + (nMid - 0.5) * 0.14 + 0.2 * (1.0 + uTropic) * bluff * smoothstep(0.05, 0.14, slope));
        rock *= tone;
        col = mix(col, mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), rock, 0.25), 0.4 * hew * (1.0 - cliff));   // what grows on a ledge is dry and has stones in it
        col = mix(col, rock, cliff);
        float snowLine = mix(1650.0 + nBig * 500.0, -260.0, uClimate.x) + (uClimate.y + uTropic) * 5000.0 - uClimate.w * 700.0 - uClimate.z * 250.0, snow = smoothstep(snowLine, snowLine + 260.0, h + dA.x * 120.0) * smoothstep(0.6 - 0.12 * uClimate.x, 0.36 - 0.1 * uClimate.x, mix(slope, sheer, 0.7) + (nMid - 0.5) * 0.16 * uClimate.x) * (1.0 - 0.55 * trees * uClimate.x) * mix(1.0, smoothstep(1.0, 5.0, h), uClimate.x);   // winter: snow down to the shore, thinner under the trees
        snow *= mix(1.0, 0.8 + 0.2 * smoothstep(0.25, 0.7, nMid + dB.x * 0.3), uClimate.x) * (1.0 - 0.75 * hedge_ * uClimate.x * smoothstep(200.0, 700.0, dCam));                                                              // winter: wind-blown ground shows through the thin places
        if (snow > 0.01) col = mix(col, vec3(0.86, 0.89, 0.95) * mix(1.0, 0.88 + 0.1 * nFine, uClimate.x) * mix(vec3(1.0), gnd(vWp.xz, dpx.xz, dpy.xz, 4.0, kN, kF), 0.4), snow);
        col = mix(vec3(0.2, 0.3, 0.26), col, smoothstep(-5.0, 0.5, h));                                    // seabed
        float paved = 0.0, rough = mix(mix(0.95, 0.86, cliff), 0.55, snow), wet = 1.0 - smoothstep(0.35, 1.3, h + (nMid - 0.5) * 0.6), glint_ = 1.0; vec2 ripple = vec2(0.0);
        vec3 lie_ = cross(dFdx(vWp), dFdy(vWp)); float e_ = max(fwidth(w0) * 0.7, 0.35), fall_ = min(slope, 1.0 - abs(lie_.y) / max(length(lie_), 1e-6));
        if (brink < 24.0) { float dry = uClimate.y, ice = uClimate.x, wide_ = smoothstep(0.3, 0.75, sNoise(vWp.xz / 190.0 + 5.1)), bar = (1.0 - smoothstep(0.5 + 6.0 * wide_, 3.0 + 7.0 * nMid + 12.0 * wide_ * (1.0 - 0.7 * uTropic), brink + (dB.x - 0.5) * 7.0)) * (1.0 - cliff) * (1.0 - snow), deep = smoothstep(0.0, -5.0, brink), run;   // stones and mud along the edge
          lake_ = smoothstep(30.0, 12.0, textureLod(uReliefN, (vWp.xz - uReliefBox.xy) * uReliefBox.zw, 3.0).a * 127.5 - 64.0);   // much water round about: a lake
          run = smoothstep(0.0025, 0.02, fall_) * (1.0 - lake_);
          vec3 stones = mix(textureGrad(uGround, vec3(vWp.zx / 19.0, 11.0), dpx.zx / 19.0, dpy.zx / 19.0).rgb * 4.0, textureGrad(uGround, vec3(vWp.xz / 3.8, 11.0), dpx.xz / 3.8, dpy.xz / 3.8).rgb * 4.0, 0.3 + 0.55 * kC); stones = mix(vec3(0.8 + 0.4 * nMid), stones, max(kN, 0.3) * (1.0 - 0.6 * uTropic)) * mix(mix(vec3(0.205, 0.192, 0.172), vec3(0.42, 0.33, 0.225), dry), vec3(0.15, 0.092, 0.05), uTropic);
          col = mix(col, stones, smoothstep(0.3, 0.7, bar + 0.5 * bar * (dot(stones, vec3(1.7)) - 1.0)));
          flood = smoothstep(e_, -e_, brink); wet = max(wet, (1.0 - smoothstep(0.0, 2.5, brink)) * 0.55 * (1.0 - dry) * (1.0 - snow));
          if (flood > 0.0 && dry > 0.5) {                                                                     // the desert: beds of pale stones with the lines of the last flood in them, and lakes that have dried to a crust of salt
            float line_ = sNoise(vWp.xz / vec2(3.1, 3.7) + 7.0 * sNoise(vWp.xz / 41.0)), crust = sNoise(vWp.xz / 2.3 + 3.0 * dB.yz) * kN + 0.5 * (1.0 - kN), salt = smoothstep(-16.0, -34.0, w0 + 14.0 * (nMid - 0.5) + 5.0 * (dB.x - 0.5));
            col = mix(col, mix(vec3(0.43, 0.335, 0.215) * (0.88 + 0.24 * nFine), stones * mix(0.8, 1.3, nMid), smoothstep(0.44, 0.6, line_ + 0.25 * (nMid - 0.5))), flood * deep * 0.85); col = mix(col, vec3(0.66, 0.62, 0.54) * (0.86 + 0.16 * nMid) * (1.0 - 0.28 * smoothstep(0.12, 0.0, abs(crust - 0.5)) * kN), flood * salt); rough = mix(rough, 0.75, salt);
            brink = w0 + ${-EDGE.desert}.0 - 5.0 * nMid - 2.0 * nFine; deep = smoothstep(0.0, -14.0, brink); flood = brink < 1.0 ? smoothstep(e_, -e_, brink) : 0.0; run = 0.0; }   // and in the middle what is left of the lake
          if (flood > 0.0 && ice > 0.5) {                                                                // winter: ice blown clear in places, snow on the rest; where it falls fast it stays open
            float clear_ = smoothstep(0.42, 0.62, sNoise(vWp.xz / 31.0 + 3.0) * 0.6 + sNoise(vWp.xz / vec2(90.0, 17.0)) * 0.4 + 0.1 * (dB.x - 0.5)), crack = smoothstep(0.045, 0.0, abs(sNoise(vWp.xz / 19.0) - 0.5)) * kN, open = smoothstep(0.35, 0.8, run + 0.5 * (dB.x - 0.5)) * deep;
            col = mix(col, mix(vec3(0.72, 0.77, 0.84) * (0.92 + 0.12 * nFine), mix(vec3(0.13, 0.2, 0.235), vec3(0.34, 0.43, 0.47), 0.6 * nFine + 0.7 * crack), clear_), flood); col = mix(col, vec3(0.012, 0.02, 0.022), open * flood); snow *= 1.0 - flood * max(clear_, open); rough = mix(rough, mix(0.6, mix(0.22, 0.1, open), max(clear_, open)), flood); wet *= 1.0 - flood; flood *= max(clear_, open); }
          else if (flood > 0.0) {
            vec3 body = mix(mix(vec3(0.016, 0.026, 0.017), mix(vec3(0.022, 0.085, 0.074), vec3(0.006, 0.036, 0.042), smoothstep(-3.0, -48.0, w0 + 16.0 * (nMid - 0.5))), smoothstep(260.0, 620.0, h)), vec3(0.075, 0.062, 0.03), uTropic * (1.0 - 0.6 * smoothstep(260.0, 620.0, h))); body = mix(body, vec3(0.02, 0.13, 0.125), dry);   // brown-green below, the colour of melted ice high up, mud in the tropics
            float white = 0.0, froth = 0.0; vec2 toss = vec2(0.0);
            if (run * deep > 0.01) { vec2 dn = normalize(nMap.xz + 1e-5);   // where it falls it breaks over stones: foam drawn out downhill, carried along in two turns that fade into one another
              for (int i = 0; i < 2; i++) { float ph = fract(uTime * 0.5 + 0.5 * float(i)), part = 1.0 - abs(2.0 * ph - 1.0); vec2 q2 = vWp.xz + vec2(37.0 * float(i)) - dn * (ph - 0.5) * 5.0; vec3 a = sNoiseD(q2 * 0.62), b = sNoiseD((q2 + dn * 1.1) * 0.62); froth += part * (0.3 * (a.x + b.x + sNoise((q2 + dn * 2.2) * 0.62)) + 0.34 * (sNoise(q2 * 2.3) - 0.35) + 0.2 * (sNoise(q2 * 6.1) - 0.5) * kC); toss += part * (a.yz + b.yz); }
              white = run * deep * mix(smoothstep(0.62 - 0.24 * run, 0.78 - 0.2 * run, froth), 0.55, smoothstep(500.0, 2500.0, dCam)); }
            col = mix(col, mix(mix(mix(stones * 0.5, col * 0.6, dry) + body, body, deep), mix(vec3(0.27, 0.33, 0.32), vec3(0.7, 0.735, 0.74), smoothstep(0.32, 0.9, froth)), white), flood); wet = mix(wet, 0.0, flood); snow *= 1.0 - flood;
            float live = mix(0.5, 1.6, max(run, 0.25 * (1.0 - lake_))), t_ = uTime; vec3 r1 = sNoiseD(vWp.xz / 7.0 + vec2(t_ * 0.33, t_ * 0.21)), r2 = sNoiseD(vWp.xz / 1.9 - vec2(t_ * 0.62, -t_ * 0.35)); ripple = (r1.yz * 0.05 * kN + r2.yz * 0.045 * kC) * live + vec2(r1.x - 0.5, r2.x - 0.5) * 0.03 * live + toss * 0.16 * run * kN;
            float vis = sqrt(max(1.0 - skyVis, 0.0)), up = normalize(cameraPosition - vWp).y; vis = max(vis, wood * 11.0 / length(vec2(11.0, max(8.0, -2.0 * brink)))); glint_ = smoothstep(vis - 0.16, vis + 0.16, up + 0.1); float fres = 0.02 + 0.9 * pow(1.0 - clamp(up, 0.0, 1.0), 5.0), same = uReflectOn * (1.0 - smoothstep(0.004, 0.015, abs(h - uMirrorY) / dCam)) * step(1.0, uMirrorY);
            if (same > 0.0) { vec4 rc = uReflectM * vec4(vWp.x - ripple.x * 22.0, uMirrorY, vWp.z - ripple.y * 22.0, 1.0); mirror_ = textureLod(uReflect, rc.xy / max(rc.w, 0.001), 0.0); mirror_ = vec4(mirror_.rgb, min(mirror_.a, 1.0)) * same; }   // the lake or the river near by has the mirror picture (reflect() in gfx.js)
            col = mix(col, mix(vec3(0.05, 0.062, 0.034), vec3(0.085, 0.082, 0.072), smoothstep(700.0, 1300.0, h)), flood * (1.0 - white) * (1.0 - glint_) * (1.0 - same) * fres); glint_ = mix(mix(0.15, 1.0, glint_), 1.0 - mirror_.a, same) * (1.0 - 0.7 * white); mirror_.rgb *= fres * flood * (1.0 - white);   // further off: low down it mirrors the hill or the wood behind it and not the sky
            rough = mix(rough, mix(mix(0.05, 0.16, smoothstep(300.0, 6000.0, dCam)), 0.7, white), flood); } }
        if (wet > 0.0 && flood < 0.5) { col *= 1.0 - 0.42 * wet;                                                                             // the beach is dark where the last waves have been, and the sheet of water that runs up it now has a rim of foam (the sea's shader has the same beat)
          float lag = sNoise(vWp.xz * 0.013), up = 0.1 + 0.34 * (0.5 + 0.5 * sin(6.2832 * (uTime * 0.085 + lag * 0.47))) * (1.0 - snow), lace = 0.6 * sNoise(vWp.xz * 1.3) + 0.4 * sNoise(vWp.xz * 4.1);
          if (h < up && w0 > 12.0) col = mix(col * 0.85, vec3(0.8), smoothstep(0.62, 0.36, lace + 2.6 * (up - h)) * (1.0 - smoothstep(300.0, 900.0, dCam)) * (1.0 - bluff)); }
        float spray_ = wetted(vWp) * (1.0 - smoothstep(0.4, 0.8, snow) * (1.0 - uClimate.x));                          // the waterfall (falls.js): black wet rock beside it, moss where there is a hold, ice in winter
        if (spray_ > 0.0) { float hold = smoothstep(0.42, 0.68, nMid * 0.5 + dB.x * 0.5) * (1.0 - smoothstep(0.55, 0.85, sheer)) * (1.0 - uClimate.x); col = mix(col, col * mix(0.24, 0.42, uClimate.x), spray_); col = mix(col, vec3(0.022, 0.05, 0.012) * (0.6 + 0.8 * nFine), hold * spray_ * 0.75);
          float ice = uClimate.x * smoothstep(0.45, 0.62, spray_ * 0.6 + sNoise(vec2(vWp.x + vWp.z, vWp.y * 0.16) * 0.11) * 0.55); col = mix(col, mix(vec3(0.34, 0.5, 0.56), vec3(0.74, 0.82, 0.86), sNoise(vec2(vWp.x + vWp.z, vWp.y * 0.1) * 0.35)), ice); trees *= 1.0 - spray_; snow *= 1.0 - spray_ * (1.0 - ice); wet = max(wet, spray_ * (0.3 + 0.25 * dB.x)); }
        vec2 tq = vWp.xz - vec2(${TOWN.x}.0, ${TOWN.z}.0);                                                   // the town: streets on a grid, trodden ground in the blocks
        bool land_ = h > 2.5 && tq.x > -640.0 && tq.x < 1000.0 && tq.y > -420.0 && tq.y < 1840.0; vec3 st = land_ ? streets(tq) : vec3(99.0, 99.0, 0.0); vec2 ln = land_ ? lane(tq) : vec2(h > 1.5 ? onIsle.x : 1e3, 0.0);
        bool town = st.z > 0.5 || min(st.x, st.y) < 6.6, strip = abs(q.x) < 30.0 && abs(q.y) < L, field = !strip && q.x > -260.0 && q.x < 640.0 && abs(q.y) < L + 160.0;
        float px = 1.0, ay = abs(q.y); vec3 plan = vec3(0.0); vec2 gs = st.xy; vec3 photo = vec3(1.0); bool way = ln.x < 4.2, garden = !town && !field && ln.x < 48.0;   // way: the road from town to the gate, and the lanes; garden: the plots of the cottages along them
        vec2 bl = floor(tq / vec2(${TOWN.px}.0, ${TOWN.pz}.0)), mid = tq - (bl + 0.5) * vec2(${TOWN.px}.0, ${TOWN.pz}.0); float road = min(gs.x, gs.y), walk = 99.0, kind = bl.x == 4.0 && bl.y == 9.0 ? 4.0 : (bl.x == 6.0 && bl.y == 10.0) || (bl.x == 8.0 && bl.y == 4.0) || (bl.x == 3.0 && bl.y == 15.0) ? 3.0 : bl.x < 2.0 ? 2.0 : dot((bl - vec2(5.0, 9.5)) / vec2(3.4, 4.6), (bl - vec2(5.0, 9.5)) / vec2(3.4, 4.6)) < 1.0 ? 0.0 : 1.0;   // the same list as district() in terrain.js
        if (town && kind > 2.5) walk = min(min(abs(length(mid) - 14.0), length(mid) - 3.4), min(abs(mid.x - mid.y), abs(mid.x + mid.y)) * 0.707) - 1.4;   // a park's walks: how far from their edge
        if (town || strip || field || way || garden) { px = max(abs(dpx.x) + abs(dpy.x), abs(dpx.z) + abs(dpy.z));
          if (field) { const vec2 size = vec2(${PLAN.w}.0, ${PLAN.d}.0); vec2 at = (q - vec2(${PLAN.x}.0, ${PLAN.z}.0)) / size; if (min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) plan = textureGrad(uField, at, dpx.xz / size, dpy.xz / size).rgb; }   // field.js: concrete, tarmac, dirt
          float S = strip ? 2.0 : 3.0;                                                                                                     // one read for all of it: every further call of gnd() is copied into the shader whole, and a slow chip pays for its length everywhere
          photo = gnd(vWp.xz * S, dpx.xz * S, dpy.xz * S, plan.r > 0.5 ? 8.0 : plan.g > 0.5 ? 9.0 : strip || (town && road < 4.1) ? 5.0 : town && (road < 6.35 || kind < 0.5 || kind == 2.0) ? 8.0 : way || walk < 0.0 ? 9.0 : 0.0, kN, kF); }
        if (garden) { float g = 1.0 - smoothstep(22.0, 42.0, ln.x + (nMid - 0.5) * 30.0); trees *= 1.0 - g; col = mix(col, mown(col, photo, moist + 0.14), g * 0.85); }
        if (town) {
          float grain = 0.75 + 0.5 * nFine;
          float fine = 1.0 - smoothstep(0.15, 0.6, px), slab = 1.0 - 0.3 * fine * (1.0 - smoothstep(0.03, 0.03 + px, min(abs(fract(vWp.x / 0.9 + 0.5) - 0.5), abs(fract(vWp.z / 0.9 + 0.5) - 0.5)) * 0.9));
          vec3 lawn = mown(col, photo, moist + 0.14), stone = vec3(0.26, 0.25, 0.235) * grain * slab * (road > 4.1 && (road < 6.35 || kind < 0.5) ? photo : vec3(1.0)), yard = kind < 0.5 ? stone * 0.85 : kind == 2.0 ? vec3(0.2, 0.195, 0.185) * grain * photo : lawn;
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
            float rim = lea(q, L), e_ = max(px, 0.4), dry = moist + 0.03 - 0.25 * (1.0 - smoothstep(30.0, 44.0 + 30.0 * nMid, abs(q.x))) * smoothstep(0.3, 0.6, nMid + 0.3 * (nFine - 0.5));   // blown dry and driven on beside the runway
            vec3 lot = mown(col, photo, dry) * (1.0 - 0.3 * kC) * (0.84 + 0.32 * nMid) * (1.0 + 0.05 * sin(q.x * 0.35) * (1.0 - smoothstep(1.0, 6.0, px)));   // mown in strips
            col = mix(mix(lot, mix(vec3(0.17, 0.155, 0.125), vec3(0.32, 0.25, 0.16), uClimate.y) * photo * (0.8 + 0.4 * nFine), smoothstep(-8.0 - e_, -8.0, rim) * (1.0 - smoothstep(-4.0, -4.0 + e_, rim)) * step(q.x, 30.0) * 0.8), mix(col, vec3(0.028, 0.05, 0.022) * mix(vec3(1.0), photo * 1.6, kC), (1.0 - smoothstep(3.0, 4.5, rim - (nFine - 0.5) * 3.0)) * (1.0 - max(max(uClimate.x, uClimate.y), uTropic))), smoothstep(-0.5 * e_, 0.5 * e_, rim));   // the track all round, a hedge, and what the farmers have beyond it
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
        if (uWet > 0.0) { float u_ = uWet * (1.0 - snow) * (1.0 - flood); col *= 1.0 - u_ * mix(0.22, 0.5, paved); rough = mix(rough, mix(0.6, mix(0.34, 0.05, puddle(vWp.xz)), paved), u_); }                            // wet ground is darker, and wet tarmac shines
        diffuseColor.rgb = col * (0.42 + 0.58 * cloudShadow(vWp)) * (0.4 + 0.6 * skyVis);                                         // cloud shadows drift over the land`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(rough, 0.25, wet * 0.8 * (1.0 - flood));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 float dull = (1.0 - paved) * (1.0 - snow) * (1.0 - uWet) * (1.0 - wet) * (1.0 - flood); material.specularColor *= 1.0 - 0.7 * dull; material.specularF90 = mix(1.0, 0.1, dull); if (flood > 0.0) { material.specularColor *= mix(1.0, 0.5 * glint_, flood); material.specularF90 *= mix(1.0, glint_, flood); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight += mirror_.rgb;\n#include <opaque_fragment>')   // grass and soil trap light between them: without this a field looked at against a low sun shone like water
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float near = clamp(1.0 - dCam / 9000.0, 0.0, 1.0);
        vec2 bump = dA.yz * ((0.12 + 0.3 * trees) * (1.0 - smoothstep(300.0, 2600.0, dCam))) + dB.yz * 0.4 * near * nearK * (trees + 0.2); bump = bump * (1.0 - hew) + crest_;
        if (snow + film > 0.0 && uClimate.x + uFlakes > 0.0 && kN > 0.0) { vec2 wd = vec2(0.94, 0.34); vec3 rp = sNoiseD(vec2(dot(vWp.xz, wd) * 1.1, dot(vWp.xz, vec2(-wd.y, wd.x)) * 0.35)), lp = sNoiseD(vWp.xz * 0.31 + 5.0);                 // ripples across the wind, and soft hummocks
          bump = mix(bump, (vec2(wd.x * rp.y - wd.y * rp.z * 0.3, wd.y * rp.y + wd.x * rp.z * 0.3) * 0.16 * kC + lp.yz * 0.13) * kN * max(1.0 - paved * 0.6, 0.0) + bump * 0.3, max(snow * (1.0 - paved), film)); }
        if (flood > 0.0) { nGeo = normalize(mix(nGeo, normalize(vec3(nGeo.x * 0.3 - ripple.x, 1.0, nGeo.z * 0.3 - ripple.y)), flood)); bump *= 1.0 - flood; rough_ *= 1.0 - flood; }   // water lies level, whatever the land's own picture says
        normal = normalize(mat3(viewMatrix) * normalize(nGeo - (vec3(bump.x, 0.0, bump.y) * (1.0 - snow * 0.35) + rough_ * (1.0 - snow * 0.6)) * (1.0 - 0.94 * paved * uWet)));`);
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
      if (exact) { const was = renderer.getRenderTarget(), u = quad.material.uniforms; u.uCell.value = l.cell; u.uCentre.value = c; renderer.setRenderTarget(l.grid); const n = renderer.missed; quad.render(renderer); if (renderer.missed !== n) relief = -1; renderer.setRenderTarget(was); } });
    levels.forEach((l, i) => { if (i) { const f = levels[i - 1]; l.hole.set(f.centre.value.x, f.centre.value.y, N / 2 * f.cell - f.cell * 2.5, 0); } });   // they overlap a little: with only their edges touching, a dotted line of daylight showed between the two
  } };
}

// ---------------------------------------------------------------- sea: Gerstner swell near the camera, wave normals, sky reflection, foam
const WATER_COMMON = `const vec4 WV[6] = vec4[](${WAVES.map(w => `vec4(${w.map(v => v.toFixed(5))})`)});
  float calm(vec2 p) { vec2 d = abs(p - vec2(${(BASIN[0] + BASIN[1]) / 2}.0, ${(BASIN[2] + BASIN[3]) / 2}.0)) - vec2(${(BASIN[1] - BASIN[0]) / 2}.0, ${(BASIN[3] - BASIN[2]) / 2}.0); return smoothstep(0.0, 26.0, max(d.x, d.y)); }   // 0 in the harbour, behind its breakwater\n`;
const DEPTH = { value: null }; let plumb = null;   // over the whole map, one pixel to 24 m, drawn once: the land's height (how deep the water is) and how far the shore is, in metres, below nothing at sea
function sound(renderer) { const S = RELIEF.shore, far = S && new THREE.DataTexture(S, RELIEF.nx, RELIEF.nz, THREE.RedFormat); if (far) { far.unpackAlignment = 1; far.needsUpdate = true; } const half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'), t = new THREE.WebGLRenderTarget(RELIEF.nx, RELIEF.nz, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false }), was = renderer.getRenderTarget();
  const n = renderer.missed, quad = plumb ||= new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { ...AIR, uFar: { value: null }, uHas: { value: false } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `${TERRAIN_GLSL}\nuniform sampler2D uFar; uniform bool uHas; void main() { float h = max(terrainH(uReliefBox.xy + gl_FragCoord.xy * ${RELIEF.cell}.0), -400.0); gl_FragColor = vec4(h, uHas ? (texelFetch(uFar, ivec2(gl_FragCoord.xy), 0).r * 255.0 - 128.0) * 2.0 : clamp(h * 12.0, -254.0, 254.0), 0.0, 1.0); }`, depthTest: false, depthWrite: false }));
  quad.material.uniforms.uFar.value = far; quad.material.uniforms.uHas.value = !!far; renderer.setRenderTarget(t); quad.render(renderer); renderer.setRenderTarget(was); far?.dispose(); DEPTH.value?.dispose(); DEPTH.value = t.texture; if (renderer.missed !== n) return false; quad.material.dispose(); plumb = null; return true; }
const NEAR = [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250]];
export function createSea(scene, renderer) { let relief = -1;
  const R = 128, pos = [], idx = [], n = 2 * R + 1, warp = i => Math.sign(i) * Math.pow(Math.abs(i) / R, 2.7) * 150000;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) pos.push(warp(i), 0, warp(j));
  for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const few = []; for (let j = 0; j < 2 * R; j += 2) for (let i = 0; i < 2 * R; i += 2) { const a = j * n + i; few.push(a, a + 2 * n, a + 2, a + 2, a + 2 * n, a + 2 * n + 2); }   // every second line of the grid, for Performance mode
  const at = new THREE.Float32BufferAttribute(pos, 3), near = a => Math.max(Math.abs(a % n - R), Math.abs(Math.floor(a / n) - R)) < 16, fine = pie(at, idx, 0.2, near), coarse = pie(at, few, 0.35, near); let now = fine;
  const mat = new THREE.ShaderMaterial({ uniforms: { ...AIR, uDots: DOTS, uDepth: DEPTH, uOrigin: { value: new THREE.Vector2() }, uShoal: { value: new THREE.Vector4(0.03, 0.2, 0.19, 30) }, uDeep: { value: new THREE.Color(0.006, 0.028, 0.045) }, uSand: { value: new THREE.Color(0.5, 0.45, 0.33) }, uIce: { value: 0 }, uSheer: { value: 0 }, ...WAKES },
    vertexShader: `uniform vec2 uOrigin; uniform float uTime; uniform sampler2D uDepth; uniform vec4 uReliefBox; varying vec3 vWp;\n${WATER_COMMON}
      void main() {
        vec2 p = position.xz + uOrigin; float d = length(position.xz), fade = (1.0 - smoothstep(600.0, 2600.0, d)) * mix(0.2, 1.0, smoothstep(0.0, 9.0, -textureLod(uDepth, (p - uReliefBox.xy) * uReliefBox.zw, 0.0).r)) * mix(0.35, 1.0, calm(p)); vec3 w = vec3(p.x, 0.0, p.y);   // the swell lies down where it is shallow
        for (int i = 0; i < 4; i++) { float ph = dot(WV[i].xy, p) - WV[i].z * uTime, A = WV[i].w * fade; w.y += A * sin(ph); w.xz -= normalize(WV[i].xy) * A * 0.7 * cos(ph); }
        vWp = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 vWp; uniform sampler2D uDepth; uniform vec4 uReliefBox; uniform vec4 uShoal; uniform vec3 uDeep, uSand; uniform float uIce, uSheer;\n${AIR_GLSL}\n${DOTS_GLSL}\n${WATER_COMMON}${WAKE_GLSL}
${BOIL_GLSL}
      // A sheet broken into plates: how far to the nearest side of this one (in cells), its own number, and which way that side lies.
      vec4 floes(vec2 q) { vec2 c0 = floor(q), a = vec2(9.0), b = vec2(9.0); float d1 = 99.0, d2 = 99.0, id = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = c0 + vec2(float(i), float(j)); vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453); vec2 r = c + 0.08 + 0.84 * h.xy - q; float d = dot(r, r); if (d < d1) { d2 = d1; b = a; d1 = d; a = r; id = h.z; } else if (d < d2) { d2 = d; b = r; } }
        vec2 n = normalize(b - a); return vec4(dot(0.5 * (a + b), n), id, n); }
      void main() {
        vec3 v = cameraPosition - vWp; float dist = length(v); v /= dist; vec2 at = (vWp.xz - uReliefBox.xy) * uReliefBox.zw, coast = -textureLod(uDepth, at, 0.0).rg; float vDepth = coast.x, off = coast.y;   // off: metres from the shore
        vec2 g = vec2(0.0); float crest = 0.0;
        for (int i = 0; i < 6; i++) { float L = 6.2832 / length(WV[i].xy), amp = WV[i].w * (1.0 - smoothstep(L * 10.0, L * 45.0, dist)), ph = dot(WV[i].xy, vWp.xz) - WV[i].z * uTime + 2.5 * sNoise(vWp.xz * 0.011 + float(i)); g += WV[i].xy * cos(ph) * amp * 0.75; crest += sin(ph) * amp; } // each wave fades out before it gets smaller than a pixel, or the sea turns to moire
        float f1 = 1.0 - smoothstep(50.0, 240.0, dist), f2 = 1.0 - smoothstep(160.0, 800.0, dist), f3 = 1.0 - smoothstep(2000.0, 9000.0, dist), farK = smoothstep(300.0, 6000.0, dist);
        vec3 r1 = sNoiseD(vWp.xz * 0.9 + uTime * vec2(0.5, 0.3)), r2 = sNoiseD(vWp.xz * 0.21 - uTime * vec2(0.22, 0.4)), r3 = sNoiseD(vWp.xz * 0.035 + uTime * 0.05), r4 = sNoiseD(vWp.xz * 0.004 + uTime * 0.01), r5 = sNoiseD(vWp.xz * 0.09 + uTime * vec2(-0.1, 0.16));
        g += r1.yz * 0.09 * f1 + (r2.yz * 0.16 + r5.yz * 0.12) * f2 + r3.yz * 0.1 * f3 + r4.yz * 0.03;               // wind ripples and gusts
        // Close to a shore: waves that rise and break in lines along it, a sheet of foam that runs up the beach and back, water churned white round rocks
        float surf = 0.0, px = dist * 0.0011 / max(v.y, 0.06);
        if (off < 170.0 && off > -40.0) { vec2 s = uReliefBox.zw * 30.0; vec2 to = vec2(textureLod(uDepth, at + vec2(s.x, 0.0), 0.0).g - textureLod(uDepth, at - vec2(s.x, 0.0), 0.0).g, textureLod(uDepth, at + vec2(0.0, s.y), 0.0).g - textureLod(uDepth, at - vec2(0.0, s.y), 0.0).g); to /= max(length(to), 1.0);
          float rocky = smoothstep(0.1, 0.22, vDepth / max(off, 7.0)), open = calm(vWp.xz), lag = sNoise(vWp.xz * 0.013), q = (off + 14.0 * lag) / 30.0 + uTime * 0.085, k = floor(q), f = q - k, back = exp(-5.0 * f), face = smoothstep(0.92, 1.0, f);
          float run = open * smoothstep(112.0, 50.0, off + 70.0 * (sNoise(vWp.xz * 0.0045 + 3.0) - 0.5)) * (1.0 - 0.85 * rocky) * smoothstep(0.32, 0.56, sNoise(vWp.xz * 0.015 + k * vec2(7.31, 3.17))) * smoothstep(0.0, 0.5, vDepth);
          g += to * run * (0.1 * back - 0.26 * face * (1.0 - face) * 4.0) * (1.0 - smoothstep(2.0, 12.0, px));
          surf = run * mix(max(back, face), 0.24, smoothstep(3.0, 14.0, px));
          surf = max(surf, 0.85 * smoothstep(0.55 + 0.35 * sin(6.2832 * (uTime * 0.085 + lag * 0.47)), 0.0, vDepth) * (1.0 - rocky));
          surf = max(surf, rocky * smoothstep(20.0, 1.0, off + 16.0 * (sNoise(vWp.xz * 0.06 + uTime * vec2(0.11, -0.07)) - 0.5) + 4.0 * sin(uTime * 0.53 + 9.0 * lag))); surf *= open; }
        vec2 push = vec2(0.0), wake = wake_(vWp.xz, px, push); float milk, churn = boil(vWp.xz, px, push, milk); surf = max(max(surf, wake.x), churn); g = g * (1.0 - 0.55 * wake.y) + push;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 skyc = mix(uHaze, uZenith, pow(r.y, 0.55));
        float sd = max(dot(r, uSunDir), 0.0), sl = sunlit(vWp) * farlit(vWp, vec3(0.0, 1.0, 0.0));   // a ship's, a bridge's shadow lies on the water too
        float keen = 1.0 / (0.0011 + 0.0045 * (1.0 - f1) + 0.012 * (1.0 - f2) + 0.0025 * (1.0 - f3));   // ripples too small to see from here still scatter the sun: each kind that fades out widens the glint and dims it, or a few white pebbles are left lying on the water
        float fq = exp2(floor(r3.x - log2(dist * 0.003))), wink = mix(1.0, 0.5 + 2.4 * smoothstep(0.5, 0.72, 0.5 * (sNoise(mat2(0.8, 0.6, -0.6, 0.8) * (vWp.xz + uTime * vec2(0.8, 0.5)) * fq) + sNoise(mat2(0.42, -0.91, 0.91, 0.42) * (vWp.xz - uTime * vec2(0.3, 0.7)) * fq * 1.7))), smoothstep(60.0, 400.0, dist));   // and they catch it one by one (two patterns turned against each other: one alone lies along the grid and shows as squares from high up)
        skyc += sl * uSunCol * (pow(sd, keen) * keen * 0.044 * wink + pow(sd, 90.0) * 0.9 * (1.0 - farK) + pow(sd, 12.0) * 0.14); // the sun's glitter path: sharp sparkles close by, a broad sheen far off
        float shallow = 1.0 - smoothstep(0.0, uShoal.w, vDepth);
        if (vDepth < 290.0) shallow = max(shallow, (1.0 - smoothstep(70.0, 290.0, vDepth)) * smoothstep(0.42, 0.72, 0.62 * sNoise(vWp.xz * 0.0006 + 4.7) + 0.24 * sNoise(vWp.xz * 0.0024) + 0.14 * sNoise(vWp.xz * 0.011)) * 0.5);   // banks off the coast: from high up the sea is not one blue but mottled with turquoise
        float cs = cloudShadow(vWp); skyc *= 0.55 + 0.45 * cs;
        vec4 rc = uReflectM * vec4(vWp.x + n.x * 16.0, uMirrorY, vWp.z + n.z * 16.0, 1.0); vec4 rs = texture2D(uReflect, rc.xy / max(rc.w, 0.001)); skyc = mix(skyc, skyc * (1.0 - min(rs.a, 1.0)) + rs.rgb, uReflectOn * step(0.0, rc.w) * (1.0 - smoothstep(0.004, 0.015, uMirrorY / dist)));   // land, ships and aircraft mirrored in the water, bent by the waves
        if (vWp.z < -40700.0) { vec4 fell = mirrored(vWp.xz, r); skyc = mix(skyc, fell.rgb, fell.a); }   // only the fjord's own water asks (falls.js)
        vec3 light = uSunCol * max(uSunDir.y, 0.05) * cs * sl + uZenith * 0.9;
        vec3 body = mix(uDeep, uShoal.rgb, shallow * (1.0 - milk)) * light;   // milk: the cove under the waterfall is no clear shallow
        body = mix(body, vec3(0.05, 0.13, 0.15) * light, max(0.5 * wake.y, 0.6 * milk));   // a propeller fills the water behind it with air: milky green long after the foam has gone
        body += vec3(0.0, 0.09, 0.07) * uSunCol * 0.3 * smoothstep(0.3, 1.0, crest + 0.5) * pow(max(dot(-v, uSunDir), 0.0), 3.0); // light through wave tops
        float murk = max(1.0 - exp(-10.0 / uShoal.w * max(vDepth, 0.0)), smoothstep(6.0, 11.5, vDepth)), sheer = uSheer * (1.0 - smoothstep(370.0, 470.0, dist)), bare = (1.0 - murk) * (1.0 - fres), edge = smoothstep(-0.03, 0.12, vDepth);   // how much of the bottom is hidden; sheer: near the camera it shows through, further off it is painted
        vec3 col = body * murk * (1.0 - fres) + skyc * fres + bare * uSand * light * 0.55;
        float foam = 0.0; if (surf > 0.01) { vec2 q = vWp.xz + (r2.yz + r5.yz) * 1.6 + uTime * vec2(0.09, 0.05); float a1 = 1.0 - abs(2.0 * sNoise(q * 0.42) - 1.0), a2 = 1.0 - abs(2.0 * sNoise(q * 1.25 + 7.0) - 1.0), a3 = 1.0 - abs(2.0 * sNoise(q * 3.6 + 3.0) - 1.0);   // foam on the water is a net: threads round holes that the water has torn, large ones and small
          float lace = 0.42 * a1 * a1 + 0.36 * mix(0.45, a2 * a2, 1.0 - smoothstep(0.25, 0.8, px)) + 0.22 * mix(0.45, a3 * a3, 1.0 - smoothstep(0.08, 0.28, px)), t = mix(0.86, 0.12, surf); foam = mix(smoothstep(t, t + 0.16, lace), surf * 0.8, smoothstep(1.0, 3.5, px)); }
        col = mix(col, vec3(0.9) * light * 0.6, foam); float solid = mix(1.0, 1.0 - bare * (1.0 - foam), sheer); if (sheer > 0.0) col -= sheer * bare * uSand * light * 0.55 * (1.0 - foam);
        if (uIce > 0.0) { // winter: the shallows are frozen over, and beyond them the ice has broken into floes that thin out to sea
          float pack = clamp(1.5 - vDepth / 26.0, 0.0, 1.0), D = clamp(pack + smoothstep(0.34, 0.62, sNoise(vWp.xz * 0.0004 + 4.7) * 0.65 + sNoise(vWp.xz * 0.0017) * 0.35) * 0.9, 0.0, 1.0);
          vec2 P = vWp.xz, L = uSunDir.xz * 1.8, torn = vec2(sNoise(P * 0.045), sNoise(P * 0.045 + 31.0)) - 0.5; float n6 = sNoise(P * 0.17) - 0.5, n2 = sNoise(P * 0.6 + 9.0) - 0.5, near = 1.0 - smoothstep(900.0, 2400.0, dist), fine = 1.0 - smoothstep(250.0, 900.0, dist);
          // Plates as large as a field, straight where they cracked and ragged where they ground together; between them what broke off, in pieces as large as a house; some are young and grey, with hardly any snow on them.
          vec4 A = dist < 7000.0 ? floes(P / 95.0 + torn * 0.3) : vec4(0.0), B = near > 0.0 ? floes(P / 21.0 + torn * 0.5) : vec4(0.0); float a = A.x - mix(0.3, 0.012, D) - 0.1 * max(0.0, torn.x) - n6 * 0.045 - n2 * 0.02 * near, b = B.x - mix(0.34, 0.07, D) - n6 * 0.16 - n2 * 0.1, pa = dist / 95000.0, pb = dist / 21000.0;
          float plate = smoothstep(-pa, pa + 0.006, a) * step(A.y, D * 1.1), bit = smoothstep(-pb, pb + 0.03, b) * step(B.y, D * 0.95) * near, rim = plate > bit ? a * 95.0 : b * 21.0, young = plate > bit ? step(0.7, fract(A.y * 7.3)) : step(0.5, fract(B.y * 5.7)), ice = mix(max(plate, bit), D * D * 0.85, smoothstep(2500.0, 7000.0, dist)) * uIce * smoothstep(0.55, 0.1, churn);
          float h0 = sNoise(P * 0.052) * 0.7 + n6 * 0.4 * fine, h1 = sNoise((P + L) * 0.052) * 0.7 + (sNoise((P + L) * 0.17) - 0.5) * 0.4 * fine, drift = sNoise(vec2(dot(P, vec2(0.8, 0.6)) * 0.018, dot(P, vec2(-0.6, 0.8)) * 0.11)), ridge = smoothstep(0.035, 0.0, abs(sNoise(P * 0.0136 + torn * 0.12) - 0.5)) * smoothstep(0.35, 0.6, sNoise(P * 0.05 + 3.0)) * near * step(bit, plate);   // drifts, and ridges where two plates pushed one another up
          float slope = clamp((h0 - h1) * 5.0 * near + exp(-max(rim, 0.0) * 0.9) * dot(plate > bit ? A.zw : B.zw, normalize(uSunDir.xz + 1e-4)) * 0.9 * near + ridge * (n6 + n2) * 2.0, -0.75, 0.9);
          vec3 snowy = mix(vec3(0.8, 0.84, 0.88) * (0.84 + 0.2 * drift + 0.12 * n2 * fine), mix(vec3(0.2, 0.3, 0.35), vec3(0.62, 0.69, 0.74), smoothstep(0.42, 0.68, drift + n6 * 0.3)), young * near * (1.0 - ridge)); snowy = mix(vec3(0.3, 0.5, 0.57), snowy, max(smoothstep(0.0, 1.6, rim + n2 * 1.5), smoothstep(1500.0, 4000.0, dist)));   // wet and blue at the edge, where the sea washes it
          col = mix(col, vec3(0.06, 0.2, 0.22) * light, 0.7 * near * (1.0 - ice) * smoothstep(-4.5, 0.0, a * 95.0) * step(A.y, D * 1.1) * uIce); solid = mix(solid, 1.0, ice);   // its foot under water
          col = mix(col, snowy * (uSunCol * max(uSunDir.y, 0.05) * cs * sl * 0.95 * (1.0 + slope) + uZenith * 0.75 * (1.0 + 0.25 * slope) + uHaze * 0.12), ice); }
        col = mix(mix(uSand * light * 0.9, vec3(0.0), sheer), col, edge); solid = mix(1.0 - sheer, solid, edge);   // and what is really beach, though the coarse far mesh dips under the water there, is painted as beach
        gl_FragColor = solid > 0.003 ? vec4(applyAir(col / solid, vWp) * solid, solid) : vec4(0.0);
      }` });
  const clear = new THREE.ShaderMaterial({ uniforms: { ...mat.uniforms, uSheer: { value: 1 } }, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });   // the water round the camera, where a shore is near: laid over the bottom, not in place of it
  const mesh = new THREE.Mesh(fine.g, mat), core = new THREE.Mesh(fine.core, mat); mesh.name = 'sea'; mesh.add(core); for (const m of [mesh, core]) { m.frustumCulled = false; m.renderOrder = 6; } mesh.onBeforeRender = (r, s, camera) => now.aim(camera); scene.add(mesh);
  return { tone(c) { const u = mat.uniforms; u.uShoal.value.fromArray(c.shoal); u.uDeep.value.setRGB(...c.deep); u.uSand.value.setRGB(...(c.ice ? [0.72, 0.76, 0.82] : c.hot ? [0.8, 0.74, 0.6] : c.mix[1] ? [0.55, 0.4, 0.24] : [0.48, 0.43, 0.32])); u.uIce.value = c.ice || 0; }, update(p, lite) { now = lite ? coarse : fine; mesh.geometry = now.g; core.geometry = now.core; if (relief !== AIR.uReliefOn.value) { relief = sound(renderer) ? AIR.uReliefOn.value : -1; } mat.uniforms.uOrigin.value.set(p.x, p.z); core.material = p.y < 460 && NEAR.some(([a, b]) => Math.abs(inland(p.x + a, p.z + b)) < 254) ? clear : mat; } };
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
// The seasons and places the same islands are seen in. mix: winter, desert, autumn, spring; hot: the tropics; shoal: colour of shallow water and the depth it reaches to; deep; town: a wash over its walls.
const CLIMATE = { value: new THREE.Vector4() }, TROPIC = { value: 0 };
export const CLIMATES = {
  temperate: { mix: [0, 0, 0, 0], shoal: [0.03, 0.2, 0.19, 30], deep: [0.006, 0.028, 0.045] }, autumn: { mix: [0, 0, 1, 0], shoal: [0.035, 0.12, 0.1, 24], deep: [0.008, 0.022, 0.03] },
  winter: { mix: [1, 0, 0, 0], shoal: [0.03, 0.11, 0.14, 20], deep: [0.006, 0.016, 0.026], ice: 1 }, spring: { mix: [0, 0, 0, 1], shoal: [0.03, 0.24, 0.2, 30], deep: [0.006, 0.034, 0.05] },
  desert: { mix: [0, 1, 0, 0], shoal: [0.05, 0.34, 0.3, 45], deep: [0.005, 0.045, 0.07], town: [1.05, 0.8, 0.55] }, tropic: { mix: [0, 0, 0, 0], hot: 1, shoal: [0.07, 0.52, 0.46, 75], deep: [0.003, 0.055, 0.09], town: [1.15, 1.12, 1.05] } };
export function createWorld(scene, renderer) {
  const terrain = createTerrain(scene, renderer), sea = createSea(scene, renderer), trees = createTrees(scene, renderer, CLIMATE), stock = createStock(capped), crowd = createCrowd(), hit = createTargets(stock), skerry = createSkerry(holes), bridge = createBridge(holes, GROUND, HITS), shore = createShore(renderer, capped, CLIMATE, TROPIC, GROUND), gates = createGates(stock), shade = createShade(renderer, stock, trees, [bridge.body, shore.root]);
  const bases = [buildBase(HOME), buildBase(ENEMY_BASE)], carrier = buildCarrier({ box, cyl, M, MATS, fuse, rnd }); scene.add(...bases, markings(HOME), markings(ENEMY_BASE), carrier, bridge.root, stock.root, crowd.root, skerry.root, shore.root, gates.root);
  let falls = null, land, way = [[], null, { x: 0, z: 0 }], boats = null, traffic = null, ground = [], was = 0, folkT = 0, farewell = null, chill = 0, lamps = null;
  const grass = terrain.near && createGrass(scene, terrain.near, N / 2, { uDots: DOTS, uClimate: CLIMATE, uTropic: TROPIC });
  /** The mission's ground targets and ships, and its gates: [gates, where you come from, the wind]. */
  const targets = (list, course = []) => { ground = list; way = course; if (traffic) { hit.set(list); gates.set(...course); lamps = hit.lights.length && boats ? [...hit.lights, ...boats.lights].slice(0, 96) : null; } };
  return { get chill() { return chill; }, get boats() { return boats; }, get lamps() { return lamps || boats?.lights; }, shore, stock, gates, crowd, trees, bridge, skerry, shade, targetOf: hit.of, targets, strike: dt => hit.update(dt), deflect: on => carrier.deflect(on),
    /** Everyone outdoors, moved on by dt (0 while the game is paused). me: the player's aircraft; the launch crew waits on it when it stands on the catapult. */
    people(cam, dt, aircraft, me, flying, lite, quality) { folkT += dt; carrier.launch(me, folkT, flying); farewell?.(me); crowd.tick(cam, folkT, dt, aircraft, lite ? 0.45 : [0.6, 1, 1.4, 1.8][quality]); }, update(camera, agl, clock, lite, quality = 2) { const camPos = camera.position; terrain.update(camPos); for (const b of bases) b.visible = b.position.distanceToSquared(camPos) < 2e8;   /* beyond 14 km a hangar is a pixel or two */ sea.update(camPos, lite); trees.update(camPos, agl, camera, lite ? 45 : [65, 80, 110, 160][quality], Math.min(0.1, Math.max(0, clock - was))); const dt = clock - was; was = clock; grass?.update(agl, lite ? -1 : quality); skerry.update(camera, clock, AIR.uLamps.value); bridge.tick(camera); shore.update(camPos, lite ? 0.6 : [0.8, 1, 1.3, 1.6][quality]); if (traffic) { traffic(clock); boats.tick(AIR.uTime.value, camPos, chill && CLIMATE.value.x); stock.tick(camPos, lite ? 0.45 : [0.6, 1, 1.4, 1.8][quality], clock); for (const m of stock.root.children) if (m.userData.strip === 'home' || m.userData.strip === 'enemy') m.visible = bases[+(m.userData.strip === 'enemy')].visible; } shade.update(camPos, dt);   /* after the stock has put its ships and targets where they are this frame */ },
    /** Once the land's relief has loaded: the waterfall in the gully it has cut. */
    get falls() { return falls; }, pour() { falls = createFalls(scene, DOTS, CLIMATE); },
    /** Once the stock has loaded: the town, the airbases and their vehicles are put up. */
    furnish() { traffic = buildTown(stock, crowd); buildStation(stock, HOME, 'home', crowd); buildStation(stock, ENEMY_BASE, 'enemy', crowd); farewell = seeOff(crowd); carrier.furnish(stock, crowd); boats = createBoats(stock); stock.weld(); targets(ground, way); trees.grow(land, true); }, forest: () => trees.ready(),
    climate(name) { const c = CLIMATES[name] || CLIMATES.temperate; RELIEF.edge = EDGE[name] || 0; CLIMATE.value.fromArray(c.mix); TROPIC.value = c.hot || 0; chill = c.mix[0] || c.mix[2] || c.mix[3] * 0.6; sea.tone(c); wash(c.town || [1, 1, 1]); trees.grow(land = name); } };
}
export { MATS, box, cyl, fuse };
