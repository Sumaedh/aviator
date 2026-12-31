// The two bombers, from models of their own (assets/pelican.glb, assets/albatross.glb, built by tools/bomber.py), drawn at their real size.
// Three weights of the same thing: close by there are people at the glass; to 600 m the whole aircraft, with everything that turns (turrets, guns, propellers, fans) in one shape whose points each follow a bone; beyond that one light shape.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air, gleam, AIR } from './gfx.js';
import { stopped } from './sim.js';
import { hulls, clear, blur } from './models.js';
import { figure, plain } from './pit.js';

const ready = {}, SPINNER = 0.36;
export function loadBombers(base = 'assets/') { const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return Promise.allSettled(['pelican', 'albatross'].map(n => loader.loadAsync(`${base}${n}.glb`).then(f => { ready[n] = prepare(n, f.scene); }))); }
/** Under which name, and how much enlarged, an aircraft is drawn: a bomber whose model has not arrived is the fighter it flies like, made larger. */
export const shape = spec => ready[spec.frame] ? [spec.frame, 1] : [spec.model, spec.scale || 1];

const bound = (g, of) => { const n = g.attributes.position.count, I = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { I[i * 4] = of(i); W[i * 4] = 255; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); return g; };
function prepare(name, scene) {
  scene.updateMatrixWorld(true); const K = {}; scene.traverse(o => { if (o.isMesh) K[o.name] = o; }); const { bones, crew, exhaust, tip, tail, prop } = K.near.userData, turn = bones.map(([n], i) => /^(front|top|belly|tail)$/.test(n) ? i : -1).filter(i => i > 0), spin = bones.map(([n], i) => /^(prop|fan)/.test(n) ? i : -1).filter(i => i > 0);
  // A propeller at speed is a disc: its blades (every point outside the spinner) get a bone of their own, so they can shrink into the hub, and so does the disc (two sheets of it: one alone is lost against a bright sky).
  const blade = prop.map((_, i) => bones.push([`blade${i}`, spin[i], ...bones[spin[i]].slice(2)]) - 1), disc = prop.map((_, i) => bones.push([`disc${i}`, spin[i], ...bones[spin[i]].slice(2)]) - 1);
  const parts = o => { const g = plain(o), P = g.attributes.position, J = g.attributes._part; bound(g, i => { const j = Math.round(J.getX(i)), k = blade.length ? spin.indexOf(j) : -1; return k >= 0 && Math.hypot(P.getX(i) - bones[j][2], P.getY(i) - bones[j][3]) > SPINNER ? blade[k] : j; }); g.deleteAttribute('_part'); return g; };
  const F = plain(K.far), I = F.index.array, bare = new Float32Array(I.length * 3), size = new THREE.Box3().setFromObject(K.near); for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) bare[i * 3 + k] = F.attributes.position.getComponent(I[i], k); hulls.set(name, bare);
  const glass = air(K.glass.material.clone(), clear, 'pane'); Object.assign(glass, { transparent: true, opacity: 1, depthWrite: false, metalness: 1, roughness: 0.05, envMapIntensity: 1.3, forceSinglePass: true }); glass.color.set(0x9aa5aa); glass.userData.pane = true;
  return { name, bones, crew, turn, spin, blade, disc, near: K.near, far: K.far, kit: parts(K.kit), glass: parts(K.glass), size, len: size.max.z - size.min.z, tips: [-1, 1].map(s => new THREE.Vector3(s * tip[0], tip[1], tip[2])), nozzles: exhaust.map(e => new THREE.Vector3(...e)), tail: new THREE.Vector3(...tail),
    discs: prop.length ? mergeGeometries(prop.flatMap(([x, y, z, r], i) => [0, 1].map(k => bound(new THREE.CircleGeometry(r, 32).rotateZ(k).translate(x, y, z - 0.05 - k * 0.04), () => disc[i])))) : null, skinMat: gleam(air(K.near.material.clone())), kitMat: gleam(air(K.kit.material.clone())), glassMat: gleam(glass), orange: orange(K.near, size) }; }
// A target for gunnery: an old bomber that nobody sits in, flown by radio, with nose, tail and the ends of its wings in orange over the paint it had (its dirt and panel lines show through).
const orange = (near, { min, max }) => gleam(air(near.material.clone(), sh => { Object.assign(sh.uniforms, { uRest: { value: near.matrix }, uEnds: { value: new THREE.Vector3(max.x * 0.66, min.z + (max.z - min.z) * 0.13, max.z - (max.z - min.z) * 0.2) } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRest; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = (uRest * vec4(position, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 uEnds;').replace('#include <map_fragment>', '#include <map_fragment>\n { float d = max(max(abs(vRest.x) - uEnds.x, uEnds.y - vRest.z), vRest.z - uEnds.z), w = max(fwidth(d), 0.004); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.15, 0.012) * clamp(0.55 + 2.2 * dot(diffuseColor.rgb, vec3(0.333)), 0.6, 1.15), 0.96 * smoothstep(-w, w, d)); }'); }, 'target'));
// The people aboard: the light pilot, once for each seat, turned with whatever they sit in. crew: [bone, where the eyes are, which way they face].
const people = K => { if (!K.people) { const who = figure(); if (!who) return null; K.people = [mergeGeometries(K.crew.map(([bone, x, y, z, way]) => bound(who.geometry.clone().rotateY(way).translate(x, y, z), () => bone))), who.material]; } return K.people; };
const LAMPS = [[8, 0.3, 0.2], [0.2, 8, 0.6], [9, 9, 9]].map(c => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false })), BULB = new THREE.SphereGeometry(0.12, 6, 5); let discMat;

export function buildBomber(name, team, target) { const K = ready[name], g = new THREE.Group(), whole = new THREE.Group(), ball = new THREE.Sphere(K.size.getCenter(new THREE.Vector3()), K.size.getSize(new THREE.Vector3()).length() / 2);
  const bones = K.bones.map(([n, up, x, y, z]) => { const b = new THREE.Bone(), o = K.bones[up]; b.position.set(x - (o ? o[2] : 0), y - (o ? o[3] : 0), z - (o ? o[4] : 0)); return b; }); K.bones.forEach(([, up], i) => { if (up >= 0) bones[up].add(bones[i]); }); bones[0].updateMatrixWorld(true); const rig = new THREE.Skeleton(bones);
  const solid = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(rig, new THREE.Matrix4()); m.boundingSphere = ball; m.receiveShadow = true; return m; };                       // the sphere is given: three.js would work it out from every point and bone
  const skin = K.near.clone(), far = K.far.clone(); skin.material = far.material = target ? K.orange : K.skinMat; skin.castShadow = skin.receiveShadow = true; whole.add(bones[0], skin, solid(K.kit, K.kitMat), solid(K.glass, K.glassMat));
  const crew = !target && people(K) && solid(...K.people), discs = K.discs && solid(K.discs, discMat ||= new THREE.MeshBasicMaterial({ map: blur(), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); if (crew) whole.add(crew);
  const lights = [...K.tips, K.tail].map((p, i) => { const l = new THREE.Mesh(BULB, LAMPS[i]); l.position.copy(p); whole.add(l); return l; }); g.add(whole, far); if (discs) g.add(discs);
  g.userData = { key: name, team, bomber: K, rig, bones, whole, far, crew, discs, lights, rev: K.spin.map(() => 1), tips: K.tips, nozzles: K.nozzles, tail: K.tail, len: K.len, stores: { aam: [], bomb: [], rocket: [] }, tick }; return g; }

/** Every frame. d: how far off it is, squared. */
function tick(g, ac, dt, d) { const P = g.userData, { bomber: K, bones } = P, near = d < 3.6e5, blink = performance.now() % 1300;
  P.whole.visible = near; P.far.visible = !near; if (P.crew) P.crew.visible = d < 3e4; P.lights[0].visible = P.lights[1].visible = ac.alive; P.lights[2].visible = ac.alive && blink < 90; if (P.discs) P.discs.visible = d < 2.5e6; if (d > 2.5e6) return;
  if (near) K.turn.forEach((b, i) => { const S = ac.turrets[i]; bones[b].rotation.y = S.yaw; bones[b + 1].rotation.x = S.T.aft ? -S.up : S.up; });
  K.spin.forEach((b, i) => { const v = P.rev[i] += ((ac.alive && !stopped(ac, i) ? 1 : 0) - P.rev[i]) * Math.min(1, dt * 0.7), fast = v > 0.45;                                                       // an engine that has stopped runs down in a few seconds
    bones[b].rotation.z -= dt * (K.blade.length ? fast ? 2.3 : v * 26 : v * 9); if (K.blade.length) { bones[K.blade[i]].scale.setScalar(fast ? 1e-3 : 1); bones[K.disc[i]].scale.setScalar(fast ? 1 : 1e-3); } });
  if (P.discs) P.discs.material.color.copy(AIR.uHaze.value).multiplyScalar(0.6);
  if (!near && P.discs) bones[0].updateMatrixWorld(true); }   // the bones hang in the whole aircraft, which is hidden out there
