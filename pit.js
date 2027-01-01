// The cockpit and whoever sits in it: the pilot and the seat (assets/crew.glb, tools/crew.py), the propeller fighters' cockpit (assets/pit_prop.glb, tools/pitprop.mjs) and the jets' (assets/pit_jet.glb, tools/pitjet.py), whose screens are drawn by mfd.js.
// Everything hangs in one group, the cabin, with the pilot's eye at its origin (-z ahead). The arms are bent to wherever the stick and the throttle are; the instruments read what the aircraft is doing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air, AIR, BEHIND } from './gfx.js';
import { screens } from './mfd.js';

const HIP = new THREE.Vector3(0, -0.774, 0.01), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), ONE = new THREE.Quaternion(), DEG = Math.PI / 180;
const LOOK = {   // eye: [height, z] of the pilot's eye in each aircraft; seat: where his eye is as others see him, if the model's own seat and shallow canopy leave no view over the nose. grip and lever: where each hand closes, on the stick's top and on the throttle, in that part's own axes
  swift: { file: 'pit_prop', eye: [0.92, 1.15], seat: [0.84, 1.45] }, marlin: { file: 'pit_prop', eye: [0.88, 1.24] }, peregrine: { file: 'pit_jet', eye: [0.97, -4.11] }, condor: { file: 'pit_jet', eye: [1.43, -4.3], deck: 1.6, rail: 1.12 } };
for (const k of ['swift', 'marlin']) Object.assign(LOOK[k], { pull: 0.15, roll: 0.4, idle: 0.35, push: 0.75, grip: [0.07, 0.33, -0.01], lever: [0.07, 0.155, 0.09], feet: [0.12, -0.9, -0.62] });
for (const k of ['peregrine', 'condor']) Object.assign(LOOK[k], { jet: true, pull: 0.15, roll: 0.2, idle: 0.2, push: 0.55, grip: [0, 0.441, 0.025], lever: [0, 0.318, -0.005], feet: [0.13, -0.93, -0.7] });
const files = new Map(); let base = 'assets/';
let coming = 0; export const busy = () => coming > 0;   // are any of these files still on their way?
const load = name => files.get(name) || files.set(name, (coming++, new GLTFLoader()).setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}${name}.glb`).then(f => { const k = {}; f.scene.updateMatrixWorld(true); f.scene.traverse(o => k[o.name] = o); return ready[name] = k; }).finally(() => coming--)).get(name);
const ready = {}; export const loadCrew = b => { base = b; return load('crew'); }, loadPit = key => load(LOOK[key].file);

// The dark of the cockpit is in the vertices (how much sky each point sees): it dims the light of the sky, never the sun's, which has a shadow map of its own. After dark small red lamps light the panel.
const inside = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'float open_ = mix(0.3, 1.0, pow(max(vColor.r, 0.0), 0.5));').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= open_; reflectedLight.indirectSpecular *= open_ * open_; reflectedLight.directSpecular *= smoothstep(0.3, 0.55, open_); reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - smoothstep(0.2, 0.7, vColor.r)) * uLamps * vec3(0.24, 0.09, 0.035);'); };
// The jets' cockpit has it in a picture. After dark its white lettering glows (marked in the picture's fourth channel), and a little light lies on the consoles.
const lined = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', 'float raw_ = texture2D(aoMap, vAoMapUv).r, open_ = mix(0.16, 1.0, pow(raw_, 0.7)); reflectedLight.indirectDiffuse *= open_; reflectedLight.indirectSpecular *= open_ * open_; reflectedLight.indirectDiffuse += (diffuseColor.rgb * (1.0 - 0.75 * metalnessFactor) * vec3(0.1, 0.13, 0.11) * (1.0 - 0.7 * raw_) + (1.0 - diffuseColor.a) * vec3(0.23, 0.37, 0.27)) * uLamps;'); };
// The pilot has no such vertices: he darkens toward his boots, by height above the seat. From his own eyes his chest is cut level under the chin, and what the cut lays open is painted as cloth lying on top.
export const IN = { value: 0 };   // 1 while the picture is taken from this pilot's own eyes: what is behind them, his collar and his shoulders, is left out
const DIM = { value: new THREE.Color() };   // the panel's lamps on his suit: red in the propeller fighters, grey-green in the jets
const sat = sh => { sh.uniforms.uIn = IN; sh.uniforms.uDim = DIM; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSat, vCap;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvSat = transformed.yzx; vCap = normalMatrix * vec3(0.0, 1.0, 0.0);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSat, vCap; uniform float uIn; uniform vec3 uDim;').replace('#include <color_fragment>', '#include <color_fragment>\nif (uIn > 0.5 && (vSat.y < 0.02 && vSat.x > 0.3 || vSat.x > 0.38 && abs(vSat.z) < 0.17)) discard;\nif (!gl_FrontFacing) diffuseColor.rgb = diffuse * 0.45;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (!gl_FrontFacing) normal = normalize(vCap);').replace('#include <aomap_fragment>', 'float open_ = gl_FrontFacing ? mix(0.1, 1.0, smoothstep(-0.12, 0.5, vSat.x)) : 0.8; reflectedLight.indirectDiffuse *= open_; reflectedLight.indirectSpecular *= open_ * open_; reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - open_) * uLamps * uDim;'); };
const dressed = new Map(), wear = (m, make) => dressed.get(m) || dressed.set(m, make(m)).get(m);
const fit = m => wear(m, m => { const k = m.clone(); if (m.name === 'glass') { k.color.set(0x05070a); k.opacity = 0.08; k.depthWrite = false; k.envMapIntensity = 1.6; return air(k); } return m.name === 'jetpit' ? air(k, lined, 'jetpit') : m.vertexColors && m.name === 'pit' ? air(k, inside, 'pit') : ['suit', 'kit', 'helmet', 'seat'].includes(m.name) ? (m.name === 'suit' && (k.side = THREE.DoubleSide), air(k, sat, 'sat')) : air(k); });
export let SUIT = '#3f4a34'; export function tailor(c) { SUIT = c; for (const [m, k] of dressed) if (m.name === 'suit') k.color.set(c).multiplyScalar(1.6); }

// A mirror: what stands behind, looked up by the way it throws a glance from the pilot's eye, which is the cabin's origin. Where there is no such picture (Performance mode, seen from outside) it shows sky and ground.
const glance = new THREE.ShaderMaterial({ name: 'mirror', fog: false, uniforms: { ...BEHIND, uHaze: AIR.uHaze, uZenith: AIR.uZenith },
  vertexShader: 'varying vec3 vP, vN; varying float vUp; void main() { vP = position; vN = normal; vUp = (mat3(modelMatrix) * reflect(normalize(position), normal)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D uBehind; uniform mat4 uBehindM; uniform float uBehindOn; uniform vec3 uHaze, uZenith; varying vec3 vP, vN; varying float vUp;
    void main() { vec4 c = uBehindM * vec4(reflect(normalize(vP), normalize(vN)), 0.0);
      vec3 far = uBehindOn > 0.5 ? texture2D(uBehind, clamp(c.xy / max(c.w, 1e-3) * 0.5 + 0.5, 0.003, 0.997)).rgb : mix(uHaze * 0.3, mix(uHaze, uZenith, clamp(vUp * 1.5, 0.0, 1.0)), smoothstep(-0.02, 0.02, vUp));
      gl_FragColor = vec4(far * vec3(0.78, 0.81, 0.8), 1.0); }` });
// Two bones bent so that the third stands where it is wanted, the elbow (or knee) staying on the side it was on. Everything in the skeleton's own axes.
export function limb(rig, a, b, c) { const at = o => o.getWorldPosition(new THREE.Vector3()), turn = o => o.getWorldQuaternion(new THREE.Quaternion()), S = at(a), E = at(b), W = at(c), up = E.clone().sub(S), low = W.clone().sub(E), l1 = up.length(), l2 = low.length(), qp = turn(a.parent).invert(), qa = turn(a), qb = turn(b), qc = turn(c), A = new THREE.Quaternion(), B = new THREE.Quaternion();
  return { W, to(t, twist = ONE) { const n = v0.copy(t).sub(S), d = Math.min(n.length(), (l1 + l2) * 0.999), k = (l1 * l1 + d * d - l2 * l2) / (2 * d); n.normalize(); const side = v1.copy(up).addScaledVector(n, -up.dot(n)).normalize(), e = v2.copy(n).multiplyScalar(k).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - k * k)));
      A.setFromUnitVectors(v1.copy(up).normalize(), v3.copy(e).normalize()).multiply(qa); B.setFromUnitVectors(v1.copy(low).normalize(), v3.copy(n).multiplyScalar(d).sub(e).normalize()).multiply(qb);
      a.quaternion.copy(qp).multiply(A); b.quaternion.copy(q1.copy(A).invert()).multiply(B); c.quaternion.copy(q1.copy(B).invert()).multiply(q0.copy(twist).multiply(qc)); } }; }
// Dials: reading -> degrees clockwise from the top, as printed on each face.
export const read = (x, X, Y) => { if (x <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (x < X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]); return Y.at(-1); };
export const MPH = [[0, 60, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 360, 400, 440, 480], [180, 201, 233, 263, 286, 318, 355, 393, 426, 462, 490, 523, 549, 577, 623, 672, 723, 765]], FPM = [[-4, -3, -2, -1, 0, 1, 2, 3, 4], [127, 160, 198, 230, 270, 310, 342, 380, 413]], RPM = [[0, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40], [180, 198, 228, 260, 292, 322, 352, 378, 407, 432, 455, 476, 499, 520]];
const point = (n, deg) => { if (n) n.rotation.z = n.userData.rest - deg * DEG; };
const rest = m => { const A = m.geometry.attributes.position; let far = 0, a = 0; m.updateMatrix(); for (let i = 0; i < A.count; i++) { v0.fromBufferAttribute(A, i).applyMatrix4(m.matrix); const d = Math.hypot(v0.x, v0.y); if (d > far) { far = d; a = Math.atan2(v0.x, v0.y); } } return a; };   // which way a needle points as it was modelled: its farthest point

export const NEEDLES = ['airspeed', 'alt100', 'alt1000', 'alt10000', 'climb', 'slip', 'turn', 'rpm', 'boost'], PARTS = ['pit', 'hood', 'glass', 'mirror', 'stick', 'grip', 'lever', 'horizon', 'heading', 'compass', 'screens', 'deck', 'rail', 'lining', 'aft', 'wheels', 'pedalL', 'pedalR', ...NEEDLES];

// A mesh as it lies in its file, in plain numbers and in metres from the hip.
export function plain(o) { const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(o.geometry.attributes)) { const f = new Float32Array(a.count * Math.min(3, a.itemSize)), w = f.length / a.count; for (let i = 0; i < a.count; i++) for (let k = 0; k < w; k++) f[i * w + k] = a.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(f, w)); } g.setIndex(new THREE.BufferAttribute(new Uint32Array(o.geometry.index.array), 1)); return g.applyMatrix4(o.matrixWorld); }
// Pilot and seat as others see them, one draw: the dark of the cockpit is in their colours.
let seatGeo, shell; const light = new Map(); function light_(who) { if (light.has(who)) return light.get(who); const L = who.split(' ').map(n => { let m; ready.crew[n].traverse(o => { if (o.isMesh) m = o; }); return m; }), g = mergeGeometries(L.map(plain)), P = g.attributes.position, C = g.attributes.color; for (let i = 0; i < P.count; i++) { const t = Math.min(1, Math.max(0, (P.getY(i) + 0.12) / 0.62)), k = 0.12 + 0.88 * t * t * (3 - 2 * t); C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); }
  const m = new THREE.Mesh(g, wear(L[0].material, m => air(m.clone()))); light.set(who, m); return m; }
/** The pilot alone, as light as that, his eyes at the origin. */
export function figure() { if (!ready.crew) return null; const m = light_('pilot_lo'); return { geometry: m.geometry.clone().translate(HIP.x, HIP.y, HIP.z), material: m.material }; }
/** The pilot as others see him: `empty` leaves only the seat, for an aircraft that stands parked (a propeller fighter's seat is part of its model). Null while the figure has not loaded. */
export function seated(key, empty) { const L = LOOK[key]; if (!L || !ready.crew || (empty && !L.jet)) return null; const m = light_(!L.jet ? 'pilot_lo' : empty ? 'seat_lo' : 'seat_lo pilot_lo').clone(); m.position.set(0, ...(L.seat || L.eye)).add(HIP); m.receiveShadow = true;
  if (key === 'peregrine') { if (!shell) { let o; ready.crew.pit_lo.traverse(c => { if (c.isMesh) o = c; }); shell = new THREE.Mesh(plain(o), air(o.material.clone())); } const s = shell.clone(); s.position.copy(HIP).negate(); s.receiveShadow = true; m.add(s); }   // the heavy jet's own model has an interior
  return m; }

/** Seat the pilot in your own aircraft. Returns at once; the parts appear when their files have arrived, and `done` is called. */
export function board(g, key, done) { const P = g.userData, L = LOOK[key]; if (!L || P.cabin || !P.own) return; const C = P.cabin = new THREE.Group(); C.position.set(0, L.eye[0], L.eye[1]); g.add(C);
  Promise.all([load('crew'), load(L.file)]).then(([crew, pit]) => { const K = {}, put = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = m.material.name !== 'glass'; m.receiveShadow = true; m.material = fit(m.material); m.frustumCulled = false; } }); C.add(o); return o; };
    for (const n of PARTS) if (pit[n]) { const o = K[n] = put(pit[n].clone()); if (NEEDLES.includes(n)) o.userData.rest = rest(o.children[0]); o.userData.y = o.position.y; }
    if (L.jet) { const s = K.live = screens(); K.screens.traverse(m => { if (m.isMesh) { m.material = air(s.mat); m.castShadow = false; m.onBeforeRender = r => s.before(r); } }); let m; crew.seat.traverse(o => { if (o.isMesh) m = o; }); K.seat = put(new THREE.Mesh(seatGeo ||= plain(m), m.material)); K.seat.position.copy(HIP);
      if (L.deck) K.deck.position.z = -0.88 * (1 - L.deck), K.deck.scale.z = L.deck; if (L.rail) { K.rail.scale.x = L.rail; K.aft.visible = K.lining.visible = false; } }
    if (K.mirror) { let o; pit.mirror.traverse(c => { if (c.isMesh) o = c; }); K.mirrors = C.add(new THREE.Mesh(plain(o), glance)).children.at(-1); K.mirrors.frustumCulled = false; C.remove(K.mirror); delete K.mirror; }
    DIM.value.setRGB(...(L.jet ? [0.05, 0.065, 0.055] : [0.12, 0.045, 0.018])); if (K.grip) { K.grip.position.sub(K.stick.position); K.stick.add(K.grip); }
    const rig = cloneSkinned(crew.rig), bone = n => rig.getObjectByName(n); rig.position.copy(HIP).add(v0.set(...(L.sit || [0, 0, 0]))); rig.updateMatrixWorld(true);
    K.right = limb(rig, bone('armR'), bone('foreR'), bone('handR')); K.left = limb(rig, bone('armL'), bone('foreL'), bone('handL')); K.feet = ['L', 'R'].map(s => limb(rig, bone('thigh' + s), bone('shin' + s), bone('foot' + s)));
    K.rig = put(rig); K.helmet = bone('helmet'); tailor(SUIT); K.L = L; P.kit = K; P.seat = L.seat || L.eye; P.eye.set(0, ...L.eye); done?.(); }).catch(e => console.warn('the cockpit did not load:', e)); }

const right = new THREE.Vector3(), up = new THREE.Vector3(), nose = new THREE.Vector3(), vel = new THREE.Vector3(), hold = new THREE.Vector3(), eul = new THREE.Euler(), bend = new THREE.Quaternion(), GRIP = new THREE.Vector3(0, 0.23, -0.27).add(HIP), LEVER = new THREE.Vector3(-0.31, 0.17, -0.2).add(HIP);   // where the hands closed when the figure was posed
/** Every frame, for the aircraft whose cockpit can be seen. */
export function fly(K, ac) { const L = K.L, thr = ac.alive ? ac.thr : 0; right.set(1, 0, 0).applyQuaternion(ac.quat); up.set(0, 1, 0).applyQuaternion(ac.quat); nose.set(0, 0, -1).applyQuaternion(ac.quat);
  const bank = Math.atan2(-right.y, up.y), pitch = Math.asin(Math.max(-1, Math.min(1, nose.y))), speed = ac.vel.length(), feet = ac.pos.y * 3.2808, way = Math.atan2(nose.x, -nose.z); vel.copy(ac.vel).applyQuaternion(q0.copy(ac.quat).invert());
  K.stick.rotation.x = ac.stick.pitch * L.pull; (K.grip || K.stick).rotation.z = -ac.stick.roll * L.roll; K.lever.rotation.x = L.idle - L.push * thr;
  if (K.airspeed) { point(K.airspeed, read(speed * 2.23694, ...MPH)); point(K.alt100, feet * 0.36); point(K.alt1000, feet * 0.036); point(K.alt10000, feet * 0.0036); point(K.climb, read(ac.vel.y * 0.19685, ...FPM)); point(K.slip, Math.max(-60, Math.min(60, Math.atan2(vel.x, Math.max(20, -vel.z)) / DEG * 2.5)));
    point(K.turn, 180 + Math.max(-60, Math.min(60, ac.omega.dot(v0.set(0, 1, 0).applyQuaternion(q0)) / DEG * 3.7))); point(K.rpm, read(ac.alive ? 8 + thr * 22 : 0, ...RPM)); point(K.boost, 15 * (-4 + 16 * thr));
    K.horizon.rotation.z = bank; const drop = Math.max(-0.024, Math.min(0.024, pitch * 0.05)); K.horizon.position.set(Math.sin(bank) * drop, K.horizon.userData.y - Math.cos(bank) * drop, K.horizon.position.z); K.heading.rotation.y = way; K.compass.rotation.y = way; }
  if (K.live) { const h = AIR.uHaze.value; K.live.draw(ac, Math.min(1, (h.r * 0.3 + h.g * 0.59 + h.b * 0.11) / 1.2)); K.wheels.rotation.x += ((ac.gearDown ? 0.42 : -0.42) - K.wheels.rotation.x) * 0.2; const kick = Math.max(-1, Math.min(1, ac.dr || 0)) * 0.12; K.pedalL.rotation.x = kick; K.pedalR.rotation.x = -kick; }
  // the hands go where the stick and the throttle are
  K.stick.updateMatrix(); hold.set(...L.grip); if (K.grip) { K.grip.updateMatrix(); hold.applyMatrix4(K.grip.matrix); } hold.applyMatrix4(K.stick.matrix); bend.setFromEuler(eul.set(K.stick.rotation.x + (L.wrist?.[0] || 0), L.wrist?.[1] || 0, (K.grip || K.stick).rotation.z + (L.wrist?.[2] || 0))); reach(K.right, GRIP, bend);
  K.lever.updateMatrix(); hold.set(...L.lever).applyMatrix4(K.lever.matrix); bend.setFromEuler(eul.set(K.lever.rotation.x + (L.palm?.[0] || 0), L.palm?.[1] || 0, L.palm?.[2] || 0)); reach(K.left, LEVER, bend);
  if (L.feet) K.feet.forEach((f, i) => f.to(hold.set((i ? 1 : -1) * L.feet[0], L.feet[1], L.feet[2]), ONE)); }
const reach = (arm, from, turn) => arm.to(hold.add(v2b.copy(arm.W).sub(from).applyQuaternion(turn)), turn), v2b = new THREE.Vector3();
