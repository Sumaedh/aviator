// The cockpit: a hand sent somewhere arrives there, or as near as the arm reaches, however the body is turned; dials read true and never backwards; the model files have the parts the code moves.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { limb, read, MPH, FPM, RPM, NEEDLES } from '../pit.js';
let ok = true; const check = (what, good) => { if (!good) { ok = false; console.log('FAILED', what); } };
const root = new THREE.Object3D(), [a, b, c] = [0, 1, 2].map(() => new THREE.Object3D()); root.rotation.set(0.3, 1.1, -0.4); root.add(a); a.add(b); b.add(c); a.position.set(0.2, 0.5, 0); b.position.set(0.05, -0.3, 0.04); b.rotation.x = -0.5; c.position.set(0, -0.27, 0); root.updateMatrixWorld(true);
const arm = limb(root, a, b, c), from = a.getWorldPosition(new THREE.Vector3()), at = new THREE.Vector3(), sent = o => { arm.to(o); root.updateMatrixWorld(true); return c.getWorldPosition(at).distanceTo(o); };
for (const d of [[0.3, 0.1, -0.3], [-0.2, -0.3, 0.2], [0, -0.45, -0.1], [0.4, 0.2, 0.1]]) { const o = from.clone().add(new THREE.Vector3(...d)), off = sent(o); check(`the hand arrives (${(off * 1000).toFixed(1)} mm off)`, off < 0.001); }
{ const o = from.clone().add(new THREE.Vector3(0, 0, -3)); sent(o); check('out of reach: stretched toward it', at.clone().sub(from).normalize().dot(new THREE.Vector3(0, 0, -1)) > 0.999); }
for (const [name, [X, Y]] of Object.entries({ MPH, FPM, RPM })) { check(name + ' has a mark for every reading', X.length === Y.length); let was = -1e9; for (let i = 0; i <= 200; i++) { const x = X[0] + (X.at(-1) - X[0]) * i / 200, y = read(x, X, Y); if (y < was) check(name + ' runs backwards at ' + x, false); was = y; }
  check(name + ' stops at its ends', read(X[0] - 50, X, Y) === Y[0] && read(X.at(-1) + 500, X, Y) === Y.at(-1)); }
const parts = f => { const d = readFileSync(new URL('../assets/' + f, import.meta.url)); return new Set(JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12))).nodes.map(n => (n.name || '').replaceAll('.', ''))); }, has = (f, names) => { const P = parts(f), gone = names.filter(n => !P.has(n)); check(`${f} lacks ${gone}`, !gone.length); };
has('crew.glb', ['rig', 'helmet', 'seat', 'seat_lo', 'pilot_lo', 'pit_lo', ...['L', 'R'].flatMap(s => ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map(n => n + s))]); has('pit_prop.glb', ['pit', 'stick', 'lever', ...NEEDLES]); has('pit_jet.glb', ['pit', 'stick', 'lever', 'screens', 'deck', 'rail', 'lining', 'aft']);
console.log(ok ? 'all passed' : 'FAILED');
