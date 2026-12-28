// Prints one flight second by second. usage: node tests/trace.mjs <aircraft> hi|turn|cat|to|land|spin|stall
import { Vector3 } from 'three';
import { SPECS, Aircraft, steer, KT } from '../sim.js';
const [key, sc] = process.argv.slice(2), s = SPECS[key], DT = 1 / 60, dir = new Vector3();
const sea = { surface: () => ({ h: 0, kind: 'water' }) }, runway = { surface: () => ({ h: 0, kind: 'runway' }) }, deck = { surface: (x, z) => Math.abs(z) < 150 && Math.abs(x) < 34 ? { h: 20, kind: 'deck' } : { h: 0, kind: 'water' } };
let a, env = sea, T = 30, every = 2, ctl = () => {};
if (sc === 'hi') { a = new Aircraft(s, 0).place(0, 11000, 0, 0, s.vStall * 3); a.input.throttle = 1; ctl = () => { dir.set(0, Math.max(-0.2, Math.min(0.2, (11000 - a.pos.y) / 600)), -1).normalize(); steer(a, dir, 1); }; T = 40; every = 3; }
if (sc === 'turn') { a = new Aircraft(s, 0).place(0, 1500, 0, 0, s.vStall * 2.6); a.input.throttle = 1; ctl = () => { const h = a.heading; dir.set(Math.sin(h + 1.3), (1500 - a.pos.y) / 500, -Math.cos(h + 1.3)).normalize(); steer(a, dir, 1); }; T = 40; every = 3; }
if (sc === 'cat') { env = deck; a = new Aircraft(s, 0).park(9, 20, 25, 0); a.cat = true; ctl = () => { a.input.throttle = 1; a.input.pitch = a.onGround ? 0 : 0.3; }; T = 12; every = 0.5; }
if (sc === 'to') { every = +process.argv[4] || 2; env = runway; a = new Aircraft(s, 0).park(0, 0, 0, 0); ctl = () => { a.input.throttle = 1; a.input.pitch = a.onGround ? (a.ias > s.vStall * 1.2 ? 0.6 : 0) : a.agl < 150 ? 0.25 : 0; }; T = 40; }
if (sc === 'land') { every = +process.argv[4] || 1; env = runway; a = new Aircraft(s, 0); a.gearDown = true; a.gear = 1; a.flapsDown = true; a.flaps = 1; const v = s.vStall * 1.25; a.place(0, s.restY + 2.5, 0, 0, v, -Math.asin(2 / v)); a.input.throttle = 0; ctl = () => { a.input.pitch = a.onGround ? 0 : Math.max(-0.4, Math.min(0.4, (-2 - a.vel.y) * 0.15)); a.input.brake = a.onGround ? 1 : 0; }; T = 30; }
if (sc === 'spin') { a = new Aircraft(s, 0).place(0, 3000, 0, 0, s.vStall * 1.15); a.realistic = true; a.assist = false; a.input.throttle = 0.2; ctl = t => { if (t < 9) { a.input.pitch = 1; a.input.yaw = 1; } else if (t < 13) { a.input.pitch = -0.3; a.input.yaw = -1; } else { a.input.pitch = 0; a.input.yaw = 0; a.input.throttle = 0.8; } }; T = 27; every = 1; }
if (sc === 'stall') { a = new Aircraft(s, 0).place(0, 3000, 0, 0, s.vStall * 1.3); a.realistic = true; a.assist = false; a.input.throttle = 0.1; ctl = t => { a.input.pitch = t < 12 ? Math.min(1, t / 8) : 0; if (t > 12) a.input.throttle = 0.8; }; T = 26; every = 1; }
const f = (v, n = 1) => v.toFixed(n).padStart(7);
console.log('    t      x   head      z      y    ias     vy  alpha   beta  pitch   bank      g     de     da     dr   wow  thr');
for (let i = 0; i <= T * 60 && a.alive; i++) { const t = i * DT; ctl(t); a.step(DT, env);
  if (i % Math.round(every * 60) === 0) { const fw = a.forward(new Vector3()), rt = new Vector3(1, 0, 0).applyQuaternion(a.quat); console.log(f(t), f(a.pos.x, 1), f(a.heading > 3.14 ? (a.heading - 6.283) * 57.3 : a.heading * 57.3), f(a.pos.z, 0), f(a.pos.y), f(a.ias * KT, 0), f(a.vel.y), f(a.alpha * 57.3), f(a.beta * 57.3), f(Math.asin(fw.y) * 57.3), f(Math.asin(rt.y) * 57.3), f(a.g), f(a.de, 2), f(a.da, 2), f(a.dr, 2), f(a.wow, 2), f(a.thr, 2), a.onGround ? 'G' : '', a.trapped ? 'W' : ''); } }
if (!a.alive) console.log('DEAD:', a.crashWhy, 'at t', 'z', a.pos.z.toFixed(0));
