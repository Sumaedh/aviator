// Grass round the camera: two carpets of tufts, each a few crossed cards of drawn blades, that stay put on the land while the carpet slides along under the camera. The graphics card places every one itself:
// on the same triangles the ground is drawn with, none on tarmac, sand, rock or in the town, short on the airfield, and leaning with gusts that run across the field.
import * as THREE from 'three';
import { air } from './gfx.js';
import { HOME, ENEMY_BASE, TOWN, DOTS_GLSL } from './terrain.js';

const N = 96, CARDS = 5, RINGS = [0.62, 2.1];   // tufts each way; metres between them, near and far
// The blades on a card: a few dozen thin curved leaves, some gone to seed, drawn once.
function blades() { const w = 512, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = (i => () => { i = i * 16807 % 2147483647; return i / 2147483647; })(11);
  for (let i = 0; i < 190; i++) { const b = r() * w, t = h * (0.35 + 0.62 * r() ** 1.4), s = (r() - 0.5) * 62, k = 1.6 + 2.2 * r(), v = 130 + 110 * r() | 0; for (const o of [-w, 0, w]) { x.fillStyle = `rgb(${v},${v},${v * 0.94 | 0})`; x.beginPath(); x.moveTo(b + o - k, h); x.quadraticCurveTo(b + o - k * 0.6 + s * 0.2, h - t * 0.6, b + o + s, h - t); x.quadraticCurveTo(b + o + k * 0.9 + s * 0.2, h - t * 0.6, b + o + k, h); x.fill(); } }
  const d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (j * w + i) * 4, o = ((h - 1 - j) * w + i) * 4; out[o] = out[o + 1] = out[o + 2] = d[a + 3] ? d[a] : 170; out[o + 3] = d[a + 3]; }   // no dark rims: what is clear is grey, not black
  const t = new THREE.DataTexture(out, w, h); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
export function createGrass(scene, level, half, shared) {
  const P = [], B = [], I = [], r = i => { const v = Math.sin(i * 91.7 + 1.3) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < CARDS; i++) { const b = [r(i) - 0.5, r(i + 31) - 0.5, i * 2.4, 0.75 + 0.5 * r(i + 83)], o = i * 6; for (const y of [0, 0.5, 1]) for (const x of [-1, 1]) { P.push(x, y, 0); B.push(...b); } I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4, o + 4, o + 3, o + 5); }
  const leaf = { value: blades() };
  const meshes = RINGS.map((step, k) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); g.instanceCount = N * N;
    const m = new THREE.Mesh(g, air(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), sh => { Object.assign(sh.uniforms, shared, { uLeaf: leaf, uGrid: { value: level.grid.texture }, uCentre: level.centre });
      sh.vertexShader = `attribute vec4 aB; uniform highp sampler2D uGrid; uniform vec2 uCentre; uniform vec4 uClimate; uniform float uTropic, uTime; varying vec3 vBlade; varying vec4 vTip;\n${DOTS_GLSL}\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
        const float S = ${step.toFixed(2)}, R = ${(step * N / 2).toFixed(1)}; vec2 id = vec2(float(gl_InstanceID % ${N}), float(gl_InstanceID / ${N})) - ${N / 2}.0 + floor(cameraPosition.xz / S), w = mod(id, 511.0);
        vec3 own = fract(sin(vec3(dot(w, vec2(12.99, 78.23)), dot(w, vec2(39.35, 11.13)), dot(w, vec2(73.16, 52.24)))) * 43758.55); vec2 p = (id + own.xy + aB.xy * 0.9 * (1.0 - 0.93 * step(0.5, uClimate.x + uClimate.y))) * S;
        vec2 gp = clamp((p - uCentre) / ${level.cell}.0 + ${half}.0, vec2(0.0), vec2(${half * 2 - 1}.99)); ivec2 g0 = ivec2(gp); vec2 f = fract(gp); vec3 h10 = texelFetch(uGrid, g0 + ivec2(1, 0), 0).xyz, h01 = texelFetch(uGrid, g0 + ivec2(0, 1), 0).xyz;
        bool low = f.x + f.y < 1.0; vec3 hc = texelFetch(uGrid, g0 + (low ? ivec2(0) : ivec2(1)), 0).xyz; float y = low ? hc.x + (h10.x - hc.x) * f.x + (h01.x - hc.x) * f.y : hc.x + (h01.x - hc.x) * (1.0 - f.x) + (h10.x - hc.x) * (1.0 - f.y);   // the very triangle the ground is drawn with
        float d = distance(p, cameraPosition.xz), moist = sNoise(p / 430.0 + 31.7) * 0.6 + 0.2, patchy = sNoise(p / 7.0), tall = (0.3 + 0.45 * patchy) * mix(1.0, 1.5, uTropic) * (1.0 - 0.5 * uClimate.x);
        tall *= smoothstep(7.0, 14.0, y) * (1.0 - smoothstep(700.0, 1100.0, y)) * step(length(hc.yz), 7.0) * step(uClimate.y * 0.86 + uClimate.x * 0.88, own.z);
        vec2 t = p - vec2(${TOWN.x}.0, ${TOWN.z}.0); if ((t.x > -5.0 && t.x < ${TOWN.nx * TOWN.px + 5}.0 && t.y > -5.0 && t.y < ${TOWN.nz * TOWN.pz + 5}.0) || (abs(t.y) < 4.6 && t.x < 0.0 && t.x > -800.0)) tall = 0.0;
        for (int i = 0; i < 2; i++) { vec2 q = abs(p - (i == 0 ? vec2(${HOME.x}.0, ${HOME.z}.0) : vec2(${ENEMY_BASE.x}.0, ${ENEMY_BASE.z}.0))); float L = i == 0 ? ${HOME.halfLen}.0 : ${ENEMY_BASE.halfLen}.0; if (q.x > 645.0 || q.y > L + 160.0) continue; float e = p.x - (i == 0 ? ${HOME.x}.0 : ${ENEMY_BASE.x}.0);
          if (e > -255.0) tall = min(tall, (0.13 + 0.08 * patchy) * step(uClimate.x, 0.5));                                                                       // mown
          if ((q.x < 30.6 && q.y < L + 1.0) || (e > 29.0 && e < 421.0 && q.y < 701.0 && !(e > 66.8 && e < 107.2 && q.y < 690.0 && min(min(abs(q.y - 560.0), abs(q.y - 280.0)), q.y) > 18.6)) || (abs(e - 431.0) < 4.2 && q.y < 640.0)) tall = 0.0; }
        tall *= aB.w * (1.0 - smoothstep(R * 0.72, R * 0.98, d)) ${k ? `* smoothstep(${(RINGS[0] * N * 0.34).toFixed(1)}, ${(RINGS[0] * N * 0.48).toFixed(1)}, d)` : ''};
        float gust = sNoise((p - uTime * vec2(5.5, 3.1)) / 23.0), turn = aB.z + own.z * 6.283, v = position.y, flex = v * v * tall; vec2 lean = vec2(cos(turn), sin(turn)) * (0.35 + 0.5 * own.x) + vec2(0.87, 0.49) * (gust * 1.3 + 0.22 * sin(uTime * 5.0 + own.y * 6.283 + p.x));
        float sparse = max(uClimate.x, uClimate.y), wide = S * 0.62; if (sparse > 0.5) wide = 0.16 + 0.12 * own.x; vec2 across = vec2(sin(turn), -cos(turn)) * mix(1.0, 0.35 + 0.9 * v, sparse);                       // where it stands alone, a narrow tuft that spreads from its root
        vec3 transformed = tall < 0.03 ? vec3(0.0, -1e4, 0.0) : vec3(p.x + across.x * position.x * wide + lean.x * flex, y - 0.02 + v * tall * (1.0 - 0.25 * dot(lean, lean) * v), p.y + across.y * position.x * wide + lean.y * flex);
        vec3 c = mix(vec3(0.22, 0.185, 0.075), vec3(0.085, 0.14, 0.04), smoothstep(0.36, 0.6, moist)); if (tall < 0.22 * aB.w) c = mix(c, vec3(0.088, 0.135, 0.046), 0.95);
        c = mix(c, vec3(0.36, 0.28, 0.16), max(uClimate.y * 0.92, uClimate.x * 0.7)); c = mix(c, vec3(0.24, 0.175, 0.055), uClimate.z * 0.75); c = mix(c, vec3(0.105, 0.195, 0.034), uClimate.w * 0.75); c = mix(c, vec3(0.055, 0.14, 0.026), uTropic * 0.9);
        vBlade = c * (0.75 + 0.5 * own.y) * mix(0.72, mix(1.5, 1.08, smoothstep(8.0, 70.0, d)), v) * (0.85 + 0.4 * gust); vTip = vec4(position.x * wide * clamp(0.36 / max(tall, 0.05), 0.7, 2.6) + own.x * 3.0, v, v, d);`);
      sh.fragmentShader = 'uniform sampler2D uLeaf; varying vec3 vBlade; varying vec4 vTip;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n vec4 leaf_ = texture2D(uLeaf, vTip.xy); float lod_ = log2(max(length(dFdx(vTip.xy) * vec2(512.0, 128.0)), length(dFdy(vTip.xy) * vec2(512.0, 128.0))) + 1.0); if (leaf_.a * (1.0 + lod_ * 0.3) < 0.42) discard; diffuseColor.rgb = vBlade * leaf_.r * 1.35;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')   // both faces of a blade are lit as the field is
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vBlade * uSunCol * vTip.z * 0.35 * pow(max(dot(normalize(vFogWorld - cameraPosition), uSunDir), 0.0), 5.0);'); }, 'grass' + k));   // light through the blades, looking toward the sun
    m.frustumCulled = false; m.receiveShadow = true; m.visible = false; return m; });
  const g = new THREE.Group(); g.name = 'grass'; g.add(...meshes); scene.add(g);
  return { update(agl, quality) { const n = quality < 0 ? 0 : [2, 3, 4, CARDS][quality]; meshes.forEach((m, k) => { m.visible = n > 0 && agl < (k ? 70 : 28); m.geometry.setDrawRange(0, n * 12); }); } };
}
