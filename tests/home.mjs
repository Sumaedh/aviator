// Nobody at home may stand in, or walk through, the furniture (tools/home.py says where it stands): node tests/home.mjs
import { ACTS } from '../acts.js';
const THINGS = { table: [-0.55, 1.15, -1.86, -0.98], a: [-1.08, -0.64, -1.64, -1.2], b: [1.24, 1.68, -1.64, -1.2], c: [0.08, 0.52, -0.92, -0.48], armchair: [-1.95, -1.29, 1.09, 1.75], rocker: [-2.05, -1.45, -1.02, -0.42], hearth: [-3.2, -2.5, -0.6, 1.1] }, WIDE = 0.2; let bad = 0;
const inside = (x, z) => Object.keys(THINGS).find(k => { const [x0, x1, z0, z1] = THINGS[k]; return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < WIDE; }), sits = c => /^(sit|chair)/.test(c);
for (const A of ACTS) { const at = {}; for (const n in A.cast) at[n] = A.cast[n];
  const check = (n, from, to) => { for (let i = 0; i <= 20; i++) { const k = inside(from[0] + (to[0] - from[0]) * i / 20, from[1] + (to[1] - from[1]) * i / 20); if (k) { bad++; return console.log('FAIL', A.id, n, 'goes through the', k); } } };
  for (const n in at) if (at[n] && !sits(at[n][3])) check(n, at[n], at[n]);
  for (const [, , o] of A.beats) for (const [n, a] of Object.entries(o?.act || {})) { if (Array.isArray(a)) { check(n, at[n], a); at[n] = a; } else if (a.at && typeof a !== 'string') { at[n] = a.at; if (!sits(a.at[3])) check(n, a.at, a.at); } } }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
