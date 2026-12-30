// People: rigged figures with motion-captured movements (assets/people, packed by tools/people.py and tools/people.mjs from Microsoft Rocketbox, MIT). One set of clips fits every figure.
// person(name) resolves to an actor { root, play, talk, look, hand, tick }: feet at the root's origin, facing +z. Near, about 7,000 triangles; beyond FAR metres, about 2,000.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const CAST = { pilot: 'm', nell: 'f', rook: 'm', hale: 'm', sabre: 'f', pike: 'm', ines: 'f', tully: 'm', corrie: 'm', irena: 'f' }, FAR = 30, JAW = 0.15, LID = 1.1, files = new Map();   // the clips a figure uses: men's or women's
const file = (n, base) => { let f = files.get(n); if (!f) files.set(n, f = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}people/${n}.glb`)); return f; };
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), Z = new THREE.Vector3(0, 0, 1);
const plain = m => { m.fog = false; };
export async function person(name, { base = 'assets/', dress = plain } = {}) { // dress(material) once per material: outdoors pass gfx.js's air
  const [g, moves] = await Promise.all([file(name, base), file('moves_' + CAST[name], base)]);
  const wear = m => { const all = m.userData.worn ||= new Map(); let c = all.get(dress); if (!c) { all.set(dress, c = m.clone()); c.userData = {}; c.envMapIntensity = 0.7; if (c.alphaTest) c.alphaToCoverage = true; dress(c); } return c; };   // one copy of a material for each way it is lit: indoors and outdoors are not the same
  const root = new THREE.Group(), fig = clone(g.scene), mixer = new THREE.AnimationMixer(fig), bone = n => fig.getObjectByName(n), B = { head: bone('Bip01_Head'), neck: bone('Bip01_Neck'), jaw: bone('Bip01_MJaw'), eyes: ['REye', 'LEye'].map(n => bone('Bip01_' + n)), lids: ['REyeBlinkTop', 'LEyeBlinkTop'].map(n => bone('Bip01_' + n)), shins: ['L', 'R'].flatMap(s => [bone(`Bip01_${s}_Calf`), bone(`Bip01_${s}_Foot`)]), L: bone('Bip01_L_Hand'), R: bone('Bip01_R_Hand') }, jaw0 = B.jaw.quaternion.clone(), eye0 = B.eyes.map(b => b.quaternion.clone()), lid0 = B.lids.map(b => b.position.clone()), down = B.lids.map(b => new THREE.Vector3(-LID, 0, 0).applyQuaternion(b.quaternion));   // a lid is a point that slides down over the eye, in the figure's own centimetres
  root.add(fig); const hi = [], lo = []; fig.traverse(o => { if (o.isMesh) { o.material = wear(o.material); o.castShadow = o.receiveShadow = !o.material.alphaTest; o.frustumCulled = false; } if (o.isSkinnedMesh) (o.name.startsWith('lo') || o.parent.name === 'lo' ? lo : hi).push(o); }); for (const o of lo) o.visible = false;
  let now = null, base0 = null, target = null, speak = 0, open = 0, t = Math.random() * 9, blink = 2, yaw = 0, pitch = 0, held = 0; fig.updateMatrixWorld(true); const rest = B.head.getWorldQuaternion(new THREE.Quaternion()).invert();   // the head's own turn when it looks straight ahead
  const posed = [B.neck, B.head, ...B.shins], as = posed.map(b => b.quaternion.clone());   // turned by hand after the movement: the mixer only writes what has changed, so each goes back to the movement's own turn first
  const act = n => { const c = THREE.AnimationClip.findByName(moves.animations, n); if (!c) throw new Error('no movement ' + n); return mixer.clipAction(c); };
  mixer.addEventListener('finished', () => base0 && P.play(base0, 0.6));
  const P = { name, root, bone, tuck: 0,   // tuck: feet drawn back under a chair, radians
    play(n, fade = 0.5, { once = false, from = 0 } = {}) { const a = act(n); if (a === now) return P; a.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.time = from; a.play(); if (now && fade) now.crossFadeTo(a, fade, false); else now?.stop(); now = a; if (!once) base0 = n; return P; },   // a movement played once hands back to the one before it
    talk(on) { speak = on ? 1 : 0; }, look(at) { target = at; }, hand: s => B[s],
    tick(dt, dist = 0) { const far = dist > FAR; for (const o of hi) o.visible = !far; for (const o of lo) o.visible = far; posed.forEach((b, i) => b.quaternion.copy(as[i])); mixer.update(dt); posed.forEach((b, i) => as[i].copy(b.quaternion)); if (P.tuck) B.shins.forEach((b, i) => b.rotateZ(i % 2 ? P.tuck : -P.tuck)); if (far) return; t += dt;
      root.updateWorldMatrix(true, true); root.getWorldQuaternion(q2).invert(); B.head.getWorldQuaternion(q).premultiply(q2).multiply(rest); w.set(0, 0, 1).applyQuaternion(q); const y0 = Math.atan2(w.x, w.z), p0 = -Math.atan2(w.y, Math.hypot(w.x, w.z));   // where the movement alone has the head pointing: what it adds is mostly taken back while looking at something
      if (target) { B.head.getWorldPosition(v); w.copy(target).sub(v).applyQuaternion(q2); }
      const k = 1 - Math.exp(-dt * 3.2); if (target) { yaw += (THREE.MathUtils.clamp(Math.atan2(w.x, w.z), -1.05, 1.05) - yaw) * k; pitch += (THREE.MathUtils.clamp(-Math.atan2(w.y, Math.hypot(w.x, w.z)), -0.45, 0.5) - pitch) * k; } held += ((target ? 1 : 0) - held) * k;
      if (held > 0.01) for (const [b, s] of [[B.neck, 0.4], [B.head, 0.6]]) { b.parent.getWorldQuaternion(q); root.getWorldQuaternion(q2); q.invert().multiply(q2); e.set((pitch - p0 * 0.8) * s * held, (yaw * 0.7 - y0 * 0.8) * s * held, 0, 'YXZ'); q2.setFromEuler(e); q2.premultiply(q).multiply(q.invert()); b.quaternion.premultiply(q2); b.updateWorldMatrix(false, false); }
      for (let i = 0; i < 2; i++) { const b = B.eyes[i]; b.quaternion.copy(eye0[i]); b.parent.getWorldQuaternion(q); root.getWorldQuaternion(q2); q.invert().multiply(q2); e.set(0, yaw * 0.3 * held, 0); q2.setFromEuler(e); q2.premultiply(q).multiply(q.invert()); b.quaternion.premultiply(q2); }   // the eyes go the last third of the way
      open += ((speak ? Math.max(0, 0.35 + 0.4 * Math.sin(t * 17) * Math.sin(t * 6.3 + 1) + 0.25 * Math.sin(t * 27)) : 0) - open) * (1 - Math.exp(-dt * 22)); B.jaw.quaternion.copy(jaw0).multiply(q.setFromAxisAngle(Z, open * JAW));
      if ((blink -= dt) < -0.14) blink = 1.8 + Math.random() * 3.6; const shut = blink < 0 ? Math.sin(-blink / 0.14 * Math.PI) : 0; B.lids.forEach((b, i) => b.position.copy(lid0[i]).addScaledVector(down[i], 0.12 + 0.88 * shut)); } };
  return P;
}
