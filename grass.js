// Grass round the camera: two carpets of tufts, each a few crossed cards of drawn blades, that stay put on the land while the carpet slides along under the camera. The graphics card places every one itself:
// on the same triangles the ground is drawn with, none on tarmac, sand, rock or in the town, short on the airfield, and leaning with gusts that run across the field.
import * as THREE from 'three';
import { air, ahead, sector, SECTORS, AIR } from './gfx.js';
import { HOME, ENEMY_BASE, TOWN, TOWN_GLSL, DOTS_GLSL, terrainHeight } from './terrain.js'; import { cloudAt, LOW } from './cloud.js';
import { SITE, HEAD } from './skerry.js'; import { HILL_GLSL, SOIL_GLSL, X as HALX, Z as HALZ } from './halcyon.js';
import { FIELD, PLAN, SWARD_GLSL, ACRE_GLSL } from './field.js';
import { ISLES, ISLES_GLSL } from './isles.js';

const N = 96, CARDS = 5, RINGS = [0.62, 2.1];   // tufts each way; metres between them, near and far
// What is on a card: two strips of scanned grass seen from the side (assets/grass.webp, made by tools/grass.cjs), long above and mown below, each 5.33 times as wide as it is high and joining at its ends.
const LEAF = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }; LEAF.value.needsUpdate = true;   // nothing grows until it is here
function loadLeaf() { new THREE.TextureLoader().load('assets/grass.webp', t => { t.wrapS = THREE.RepeatWrapping; t.premultiplyAlpha = true; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; LEAF.value = t; }); }
// How much sun the clouds leave here and how fast that changes eastward and southward: cloudShadow() in gfx.js, asked three times a frame instead of once for every point of every blade.
const SHADE = { value: new THREE.Vector3(1, 0, 0) };
function shade(c) { const d = AIR.uSunDir.value, k = (LOW + 480 - terrainHeight(c.x, c.z)) / Math.max(d.y, 0.12), at = (x, z) => 1 - 0.75 * cloudAt(c.x + x + d.x * k, LOW + 480, c.z + z + d.z * k), o = at(0, 0); SHADE.value.set(o, (at(40, 0) - o) / 40, (at(0, 40) - o) / 40); }
export function createGrass(scene, level, half, shared) {
  const P = [], B = [], I = [], r = i => { const v = Math.sin(i * 91.7 + 1.3) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < CARDS; i++) { const b = [r(i) - 0.5, r(i + 31) - 0.5, i * 2.4, 0.75 + 0.5 * r(i + 83)], o = i * 6; for (const y of [0, 0.5, 1]) for (const x of [-1, 1]) { P.push(x, y, 0); B.push(...b); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4, o + 4, o + 3, o + 5); }
  loadLeaf();
  // The tufts of a carpet in order of bearing, twice round, after those close by, which are always drawn (see ahead() in gfx.js).
  const close = [], by = Array.from({ length: SECTORS }, () => []), starts = [0]; for (let b = -N / 2; b < N / 2; b++) for (let a = -N / 2; a < N / 2; a++) { const d = Math.hypot(a, b); if (d < N / 2 + 2) (d < 12 ? close : by[sector(a, b)]).push([a, b]); }
  for (let k = 0; k < SECTORS * 2; k++) starts.push(starts[k] + by[k % SECTORS].length);
  const high = Math.ceil((close.length + starts[SECTORS * 2]) / 128), order = new THREE.DataTexture(new Float32Array(128 * high * 2), 128, high, THREE.RGFormat, THREE.FloatType); [...close, ...by.flat(), ...by.flat()].forEach((t, i) => order.image.data.set(t, i * 2)); order.needsUpdate = true;
  const meshes = RINGS.map((step, k) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); const from = { value: 0 };
    const m = new THREE.Mesh(g, air(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), sh => { Object.assign(sh.uniforms, shared, { uFrom: from, uOrder: { value: order }, uLeaf: LEAF, uGrid: { value: level.grid.texture }, uCentre: level.centre, uField: FIELD, uIsles: ISLES, uUnder: SHADE });
      sh.vertexShader = `attribute vec4 aB; uniform highp sampler2D uGrid, uOrder; uniform int uFrom; uniform sampler2D uField; uniform vec2 uCentre; uniform vec4 uClimate; uniform float uTropic, uTime; varying vec3 vBlade; varying vec4 vTip; flat varying float vMown; uniform vec3 uUnder; varying float vUnder;\n${DOTS_GLSL}\n${TOWN_GLSL}\n${ISLES_GLSL}\n${HEAD}\n${HILL_GLSL}\n${SOIL_GLSL}\n${SWARD_GLSL}\n${ACRE_GLSL}\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
        const float S = ${step.toFixed(2)}, R = ${(step * N / 2).toFixed(1)}; int nth = gl_InstanceID < ${close.length} ? gl_InstanceID : gl_InstanceID + uFrom; vec2 id = texelFetch(uOrder, ivec2(nth & 127, nth >> 7), 0).xy + floor(cameraPosition.xz / S), w = mod(id, 511.0);
        vec3 own = fract(sin(vec3(dot(w, vec2(12.99, 78.23)), dot(w, vec2(39.35, 11.13)), dot(w, vec2(73.16, 52.24)))) * 43758.55); vec2 p = (id + own.xy + aB.xy * 0.9 * (1.0 - 0.93 * step(0.5, uClimate.x + uClimate.y))) * S;
        vec2 gp = clamp((p - uCentre) / ${level.cell}.0 + ${half}.0, vec2(0.0), vec2(${half * 2 - 1}.99)); ivec2 g0 = ivec2(gp); vec2 f = fract(gp); vec3 h10 = texelFetch(uGrid, g0 + ivec2(1, 0), 0).xyz, h01 = texelFetch(uGrid, g0 + ivec2(0, 1), 0).xyz;
        bool low = f.x + f.y < 1.0; vec3 hc = texelFetch(uGrid, g0 + (low ? ivec2(0) : ivec2(1)), 0).xyz; float y = low ? hc.x + (h10.x - hc.x) * f.x + (h01.x - hc.x) * f.y : hc.x + (h01.x - hc.x) * (1.0 - f.x) + (h10.x - hc.x) * (1.0 - f.y);   // the very triangle the ground is drawn with
        float d = distance(p, cameraPosition.xz), big = sFbm(p / 1100.0), damp = sNoise(p / 430.0 + 31.7) * 0.6 + big * 0.4, moist = damp + (sFbm(p / 95.0) - 0.5) * 0.55 + 0.2 * openHead(p) - 0.1 * bareHill(p), patchy = sNoise(p / 7.0), tall = (0.3 + 0.45 * patchy) * mix(1.0, 1.5, uTropic) * (1.0 - 0.1 * uClimate.x);
        tall *= smoothstep(7.0, 14.0, y) * (1.0 - smoothstep(700.0, 1100.0, y)) * step(length(hc.yz), 7.0) * step(uClimate.y * 0.86 + uClimate.x * (1.15 - 0.4 * patchy), own.z);
        vec2 t = p - vec2(${TOWN.x}.0, ${TOWN.z}.0); if (t.x > -640.0 && t.x < 1000.0 && t.y > -420.0 && t.y < 1840.0) { vec3 st = streets(t); float l = lane(t).x; if (st.z > 0.5 || min(st.x, st.y) < 6.5 || l < 4.6) tall = 0.0; else if (l < 27.0 + 8.0 * patchy) tall = min(tall, (0.14 + 0.07 * patchy) * step(uClimate.x, 0.5)); }   // the cottages' gardens are mown
        float l = isle(p).x; if (l < 4.6) tall = 0.0; else if (l < 27.0 + 8.0 * patchy) tall = min(tall, (0.14 + 0.07 * patchy) * step(uClimate.x, 0.5));
        if (distance(p, vec2(${SITE.x}.0, ${SITE.z}.0)) < 45.0 || paved(p) < 0.8) tall = 0.0;
        float hill = bareHill(p); if (hill > 0.0) tall *= 1.0 - smoothstep(0.35, 0.65, soil(p) + (own.z - 0.5) * 0.3);
        float wet = moist + 0.14;   // gardens are watered
        for (int i = 0; i < 2; i++) { vec2 q = abs(p - (i == 0 ? vec2(${HOME.x}.0, ${HOME.z}.0) : vec2(${ENEMY_BASE.x}.0, ${ENEMY_BASE.z}.0))); float L = i == 0 ? ${HOME.halfLen}.0 : ${ENEMY_BASE.halfLen}.0; if (q.x > 645.0 || q.y > L + 160.0) continue; float e = p.x - (i == 0 ? ${HOME.x}.0 : ${ENEMY_BASE.x}.0);
          if (lea(vec2(e, q.y), L) < -8.0) { wet = moist + 0.03; tall = min(tall, (0.13 + 0.08 * patchy) * step(uClimate.x, 0.5)); }                                                                     // mown
          if (q.x < 30.6 && q.y < L + 1.0) tall = 0.0;
          vec2 at = (vec2(e, p.y - (i == 0 ? ${HOME.z}.0 : ${ENEMY_BASE.z}.0)) - vec2(${PLAN.x}.0, ${PLAN.z}.0)) / vec2(${PLAN.w}.0, ${PLAN.d}.0); if (min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) { vec3 plan = textureLod(uField, at, 0.0).rgb; if (max(plan.r, plan.g) > 0.3) tall = 0.0; } }
        float field = -1.0; if (tall > 0.22 && max(uClimate.y, uTropic) < 0.5 && y > 13.0 && y < 170.0 && length(hc.yz) < ${(level.cell * 0.26).toFixed(2)} && hill + openHead(p) < 0.1 && distance(p, vec2(${(HALX + 540).toFixed(1)}, ${(HALZ + 20).toFixed(1)})) > 1000.0) {   // on a farm: corn and hay as high as their kind, nothing on ploughed earth, rough under the hedges
          vec2 a = acre(p, big, damp), b = min(fract(a), 1.0 - fract(a)) * vec2(150.0, 95.0); if (min(b.x, b.y) > 3.5) { field = tHash(int(floor(a.x)), int(floor(a.y))); bool autumn = uClimate.z > 0.5; tall = field > (autumn ? 0.45 : 0.55) && field < (autumn ? 0.85 : 0.75) ? uClimate.w > 0.5 ? 0.24 : 0.0 : uClimate.x > 0.5 ? tall : field < 0.3 ? 0.5 + 0.12 * patchy : 0.24 + 0.14 * patchy; } else field = 2.0; }
        float kept = step(tall, 0.22);   // mown or not: asked before the carpets thin out where they meet, or the seam is drawn in lawn green
        float over = cameraPosition.y - y; tall *= 1.0 - smoothstep(0.3 - 0.15 * kept, 0.6 - 0.25 * kept, over / length(vec2(over, d))) * smoothstep(5.0 - 2.0 * kept, 14.0 - 7.0 * kept, over);   // from the air one looks down between the cards, and each shows as a bright stick
        tall *= aB.w * (1.0 - smoothstep(R * 0.72, R * 0.98, d)) ${k ? `* smoothstep(${(RINGS[0] * N * 0.34).toFixed(1)}, ${(RINGS[0] * N * 0.48).toFixed(1)}, d)` : ''};
        if (kept > 0.5 && S > 1.0) tall = 0.0;   // from twenty metres on a lawn is a surface: cards this wide and a hand high are planks
        float gust = sNoise((p - uTime * vec2(5.5, 3.1)) / 23.0), turn = aB.z + own.z * 6.283, v = position.y, flex = v * v * tall; vec2 lean = vec2(cos(turn), sin(turn)) * (0.1 + 0.3 * own.x) + vec2(0.87, 0.49) * (gust * 0.7 + 0.12 * sin(uTime * 5.0 + own.y * 6.283 + p.x));
        float sparse = max(uClimate.x, uClimate.y), wide = S * 0.62; if (sparse > 0.5) wide = (0.16 + 0.12 * own.x) * (1.0 + step(0.5, uClimate.x)); vec2 across = vec2(sin(turn), -cos(turn)) * mix(1.0, 0.35 + 0.9 * v, sparse);                       // where it stands alone, a narrow tuft that spreads from its root; in snow (deep) only the loose upper half of the picture shows
        vec3 transformed = tall < 0.03 ? vec3(0.0, -1e4, 0.0) : vec3(p.x + across.x * position.x * wide + lean.x * flex, y - 0.02 + v * tall * (1.0 - 0.25 * dot(lean, lean) * v), p.y + across.y * position.x * wide + lean.y * flex);
        vec3 c = mix(vec3(0.22, 0.185, 0.075), vec3(0.085, 0.14, 0.04), smoothstep(0.36, 0.6, moist + (own.z - 0.5) * 0.3)); if (kept > 0.5) c = mix(c, sward(wet + (own.z - 0.5) * 0.2), 0.95);
        float lush = 1.0 - 0.6 * kept;   // a lawn takes the season as weakly as the ground under it, or it lies there like a carpet with an edge
        c = mix(c, vec3(0.36, 0.28, 0.16), max(uClimate.y * 0.92, uClimate.x * 0.7)); c = mix(c, vec3(0.24, 0.175, 0.055), uClimate.z * 0.75 * lush); c = mix(c, vec3(0.105, 0.195, 0.034), uClimate.w * 0.75 * lush); c = mix(c, vec3(0.055, 0.14, 0.026), uTropic * 0.9 * lush); c = mix(c, mix(vec3(0.22, 0.185, 0.07), vec3(0.12, 0.135, 0.038), smoothstep(0.44, 0.72, moist)), 0.8 * hill * (1.0 - max(uClimate.x, uClimate.y)));
        if (field >= 0.0 && uClimate.x < 0.5) c = mix(c, field > 1.5 ? vec3(0.05, 0.088, 0.03) : crop(field) * 0.8, 0.85);
        vBlade = c * (0.75 + 0.5 * own.y) * mix(kept > 0.5 ? 1.05 : 0.8, mix(1.5, 1.08, smoothstep(8.0, 70.0, d)), v) * (0.85 + 0.4 * gust); vMown = kept; vUnder = clamp(uUnder.x + dot(uUnder.yz, p - cameraPosition.xz), 0.25, 1.0); float deep = 0.5 * step(0.5, uClimate.x); vTip = vec4(position.x * wide * (1.0 - deep) / (5.33 * max(tall, 0.1)) + own.x * 3.0 + aB.x, mix(deep, 1.0, v) * 0.49 + 0.5 * (1.0 - vMown), v, d);`);
      sh.fragmentShader = 'uniform sampler2D uLeaf; varying vec3 vBlade; varying vec4 vTip; flat varying float vMown; varying float vUnder;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec4 leaf_ = texture2D(uLeaf, vTip.xy); float lod_ = log2(max(length(dFdx(vTip.xy) * vec2(2048.0, 768.0)), length(dFdy(vTip.xy) * vec2(2048.0, 768.0))) + 1.0); if (leaf_.a * (1.0 + lod_ * 0.3) < 0.42) discard;
        diffuseColor.rgb = (0.42 + 0.58 * vUnder) * vBlade * mix(vec3(0.75), pow(leaf_.rgb / leaf_.a, vec3(2.2)) / (vMown > 0.5 ? vec3(0.044, 0.056, 0.016) : vec3(0.064, 0.064, 0.030)), vMown > 0.5 ? 0.5 : 0.8);`)   // the picture's own light and shade, on the colour of this field
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')   // both faces of a blade are lit as the field is
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= vMown > 0.5 ? 0.0 : 0.3; material.specularF90 = vMown > 0.5 ? 0.0 : 0.1;')   // no glossier than the ground it stands on (dull in world.js), and as dark under a cloud: else every card is a pale chip
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vBlade * uSunCol * sunlit(vFogWorld) * vUnder * vTip.z * (vMown > 0.5 ? 0.0 : 0.35) * pow(max(dot(normalize(vFogWorld - cameraPosition), uSunDir), 0.0), 5.0);'); }, 'grass' + k));   // light through the blades, looking toward the sun
    m.onBeforeRender = (r, s, camera) => { shade(camera.position); const v = ahead(camera, 0.3); from.value = starts[v.from]; g.instanceCount = close.length + starts[v.from + v.n] - starts[v.from]; };
    m.frustumCulled = false; m.receiveShadow = true; m.visible = false; return m; });
  const g = new THREE.Group(); g.name = 'grass'; g.add(...meshes); scene.add(g);
  return { update(agl, quality) { const n = quality < 0 ? 0 : [2, 3, 4, CARDS][quality]; meshes.forEach((m, k) => { m.visible = n > 0 && agl < (k ? 70 : 28); m.geometry.setDrawRange(0, n * 12); }); } };
}
