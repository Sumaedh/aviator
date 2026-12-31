// Nobody at home or in the pub may stand in, or walk through, the furniture (tools/home.py and tools/pub.py say where it stands): node tests/home.mjs
import { ACTS } from '../acts.js';
const HOME = { table: [-0.55, 1.15, -1.86, -0.98], a: [-1.08, -0.64, -1.64, -1.2], b: [1.24, 1.68, -1.64, -1.2], c: [0.08, 0.52, -0.92, -0.48], armchair: [-1.95, -1.29, 1.09, 1.75], rocker: [-2.05, -1.45, -1.02, -0.42], hearth: [-3.2, -2.5, -0.6, 1.1] }, PUB = { counter: [-0.62, 3.32, -1.7, -1.09], back: [2.05, 3.9, -3, -2.42], cabinet: [0.1, 1.8, -3, -2.5], piano: [-3.75, -2.2, -3, -2.3], left: [-2.13, -1.37, 0.37, 1.13], right: [0.62, 1.38, 0.97, 1.73], barrel: [3.25, 3.85, -1.02, -0.42], hearth: [-4.2, -3.45, -0.3, 1.4] }, WIDE = 0.2; let bad = 0, THINGS = HOME;
const inside = (x, z) => Object.keys(THINGS).find(k => { const [x0, x1, z0, z1] = THINGS[k]; return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < WIDE; }), sits = c => /^(sit|chair)/.test(c);
for (const A of ACTS) { THINGS = A.set === 'pub' ? PUB : HOME; const at = {}; for (const n in A.cast) at[n] = A.cast[n];
  const check = (n, from, to) => { for (let i = 0; i <= 20; i++) { const k = inside(from[0] + (to[0] - from[0]) * i / 20, from[1] + (to[1] - from[1]) * i / 20); if (k) { bad++; return console.log('FAIL', A.id, n, 'goes through the', k); } } };
  for (const n in at) if (at[n] && !sits(at[n][3])) check(n, at[n], at[n]);
  for (const [, , o] of A.beats) for (const [n, a] of Object.entries(o?.act || {})) { if (Array.isArray(a)) { check(n, at[n], a); at[n] = a; } else if (a.at && typeof a !== 'string') { at[n] = a.at; if (!sits(a.at[3])) check(n, a.at, a.at); } else if (a.gone) at[n] = null; }
    for (const n in at) for (const m in at) if (n < m && at[n] && at[m] && Math.hypot(at[n][0] - at[m][0], at[n][1] - at[m][1]) < 0.42) { bad++; console.log('FAIL', A.id, n, 'stands in', m); at[m] = null; } }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
