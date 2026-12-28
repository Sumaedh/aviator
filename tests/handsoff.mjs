// A dive with the stick released must recover to level flight, for every aircraft.
import { SPECS, Aircraft } from '../sim.js';
const flat = { surface: () => ({ h: 0, kind: 'water' }) }; let ok = true;
for (const key of ['peregrine', 'condor', 'swift', 'marlin']) { const a = new Aircraft(SPECS[key], 0); a.place(0, 1500, 0, 0, SPECS[key].vStall * 1.8, -0.3); a.input.throttle = 0.8; let min = 1e9;
  for (let i = 0; i < 60 * 40; i++) { a.step(1 / 60, flat); min = Math.min(min, a.pos.y); }
  const climb = a.vel.y; console.log(key.padEnd(10), 'lowest', min.toFixed(0), 'm, vertical speed after 40 s', climb.toFixed(1), 'm/s, alive', a.alive); if (!a.alive || Math.abs(climb) > 6 || min < 600) ok = false; }
console.log(ok ? 'all passed' : 'FAILED'); process.exit(ok ? 0 : 1);
