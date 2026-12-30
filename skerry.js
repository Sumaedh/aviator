// Skerry Point: the lighthouse and the keeper's cottage, the pilot's home, as they stand outside (assets/skerry.glb, built by tools/skerry.py). What is inside is home.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { air } from './gfx.js';
import { late } from './post.js';

export const SITE = { x: -3420, z: -7700, y: 51.5, heading: 143, sun: { az: 171, elev: 11 } };   // y: the floor. heading: the way the big window looks, over the bay to Kestrel Field. sun: where it must stand to fall in as the baked light has it
const TONE = { limewash: [1.7, 1.66, 1.56], stone: [1.35, 1.4, 1.5], slate: [0.42, 0.46, 0.53] };   // the photographs, taken to the colour of this coast
const ADD = { transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };   // light only: covers nothing, in the picture or in its mirror
const LAMP = [-13.2, 18.6, -0.4], REACH = 1500, FAR = 9000;   // the lens in the cottage's own metres; how far its beam shows; how far off the house does
// Bare turf round the house and down to the sea in front of the window, 0 to 1: no trees there. The same shape is written for the terrain shader below; change both.
const WEDGE = [Math.sin(143 * Math.PI / 180), -Math.cos(143 * Math.PI / 180)], step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function clearing(x, z) { x -= SITE.x; z -= SITE.z; const d = Math.hypot(x, z); return d > 460 ? 0 : Math.max(1 - step(48, 66, d), step(0.68, 0.8, (x * WEDGE[0] + z * WEDGE[1]) / (d + 1)) * (1 - step(400, 460, d))); }
export const HEAD = `float openHead(vec2 p) { p -= vec2(${SITE.x}.0, ${SITE.z}.0); float d = length(p); return d > 460.0 ? 0.0 : max(1.0 - smoothstep(48.0, 66.0, d), smoothstep(0.68, 0.8, dot(p, vec2(${WEDGE[0].toFixed(5)}, ${WEDGE[1].toFixed(5)})) / (d + 1.0)) * (1.0 - smoothstep(400.0, 460.0, d))); }`;

export function createSkerry(holes) {
  const root = new THREE.Group(), house = new THREE.Group(), turn = new THREE.Group(), glow = { value: 0 }; root.position.set(SITE.x, SITE.y, SITE.z); root.rotation.y = -SITE.heading * Math.PI / 180; root.add(house, turn); turn.position.set(...LAMP);
  let lit = null, lens = null; const S = { lit: false, indoors: false, down: false };   // lit: the light is burning again (from the eighth chapter on). down: the tower has been knocked over in this flight
  S.house = house; S.ready = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/skerry.glb').then(g => { house.add(g.scene); g.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; m.vertexColors = !!o.geometry.attributes.color; if (m.map) m.map.anisotropy = 4; o.castShadow = o.receiveShadow = true; m.side = THREE.DoubleSide;   // the walls can be broken open
    if (m.name === 'lit') lit = m; if (m.name === 'lens') lens = m; if (TONE[m.name]) m.color.setRGB(...TONE[m.name]); air(m, holes, 'holed'); }); }).catch(e => console.warn('the lighthouse did not load:', e));
  // The beam: two cones of lit air turning once in twelve seconds. Seen from the side they are faint; looking up the beam the lens itself flares.
  const cone = new THREE.CylinderGeometry(46, 0.6, REACH, 24, 12, true).translate(0, REACH / 2, 0).rotateX(-Math.PI / 2), beam = new THREE.ShaderMaterial({ uniforms: { uOn: glow }, ...ADD, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vE; varying float vL; void main() { vL = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uOn; varying vec3 vN, vE; varying float vL; void main() { float k = pow(abs(dot(normalize(vN), normalize(vE))), 2.5), far = (1.0 - vL) * (1.0 - vL) / (1.0 + vL * 14.0); gl_FragColor = vec4(vec3(1.0, 0.93, 0.76) * uOn * k * far * 0.16, 0.0); }' });
  for (const a of [0, Math.PI]) { const m = new THREE.Mesh(cone, beam); m.rotation.y = a; m.frustumCulled = false; m.renderOrder = 4; turn.add(late(m, 6)); }
  const star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 } }, ...ADD, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uOn; varying vec2 vUv; void main() { float r = length(vUv), c = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.94, 0.8) * uOn * (c * c * c * 0.5 + 12.0 * exp(-r * r * 260.0)), 0.0); }' })); star.renderOrder = 5; root.updateMatrixWorld(true); star.position.set(...LAMP).applyMatrix4(root.matrixWorld);
  const over = new THREE.Group(); over.add(late(star, 0, 4)); S.root = new THREE.Group(); S.root.add(root, over); S.root.name = 'skerry'; const v = new THREE.Vector3(), d = new THREE.Vector3();
  S.fell = p => { const tower = Math.hypot(p.x - star.position.x, p.z - star.position.z) < 6; S.down ||= tower; return tower; };   // struck at p: was that the tower?
  /** dark: 0 by day to 1 at night. */
  S.update = (camera, clock, dark) => { const r = v.copy(star.position).sub(camera.position).length(), on = S.lit && !S.down ? dark : 0; house.visible = r < FAR && !S.indoors; if (lit) lit.emissive.setRGB(1, 0.62, 0.28).multiplyScalar(2.2 * dark); if (lens) lens.emissive.setRGB(1, 0.92, 0.74).multiplyScalar(9 * on);
    turn.visible = star.visible = on > 0; if (!on) return; glow.value = on; turn.rotation.y = -clock * Math.PI / 6; d.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn.rotation.y + root.rotation.y); const face = Math.abs(d.dot(v) / r); star.quaternion.copy(camera.quaternion); star.scale.setScalar(6 + r * 0.05); star.material.uniforms.uOn.value = on * (0.12 + 3 * face ** 60); };
  return S; }
