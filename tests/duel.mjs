// Prints one AI duel every few seconds. usage: node tests/duel.mjs <aircraftA> <aircraftB> [seconds] [every]
import { Vector3 } from 'three';
import { Battle } from '../battle.js';
import { KT } from '../sim.js';
const [ka = 'swift', kb = 'swift', secs = 120, every = 10] = process.argv.slice(2), B = new Battle(); B.era = ka === 'swift' || ka === 'marlin' ? 'prop' : 'jet';
const sp = B.era === 'jet' ? 240 : 120, A = B.addAircraft(ka, 0, { skill: 'veteran' }).place(0, 3000, -8000, 0, sp), C = B.addAircraft(kb, 1, { skill: 'veteran' }).place(0, 3200, -16000, Math.PI, sp);
const f = new Vector3(), d = new Vector3(), ang = (x, y) => (Math.acos(Math.max(-1, Math.min(1, x.forward(f).dot(d.copy(y.pos).sub(x.pos).normalize())))) * 57.3).toFixed(0).padStart(4);
console.log('   t  range   A: kt   alt    g  aoa  off   B: kt   alt    g  aoa  off  bullets');
for (let i = 0; i < secs * 60; i++) { B.step(1 / 60); for (const e of B.events) if (e.type === 'kill') console.log('KILL', e.how, 'at', (i / 60).toFixed(0)); B.events.length = 0; if (!A.alive || !C.alive) break;
  if (i % (every * 60) === 0) console.log(String(i / 60).padStart(4), A.pos.distanceTo(C.pos).toFixed(0).padStart(6), (A.ias * KT).toFixed(0).padStart(7), A.pos.y.toFixed(0).padStart(5), A.g.toFixed(1).padStart(4), (A.alpha * 57.3).toFixed(0).padStart(4), ang(A, C), (C.ias * KT).toFixed(0).padStart(7), C.pos.y.toFixed(0).padStart(5), C.g.toFixed(1).padStart(4), (C.alpha * 57.3).toFixed(0).padStart(4), ang(C, A), String(B.nb).padStart(6)); }
