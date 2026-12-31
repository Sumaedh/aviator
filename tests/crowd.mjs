// The people outdoors: a round is a closed line with a point to the metre at the ground's height, a beat is orders in the right form, and facing() turns someone toward a point.
import { round, beat, facing } from '../crowd.js';
let ok = true; const check = (what, good) => { if (!good) { ok = false; console.log('FAILED', what); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
check('facing north', near(facing(0, 0, 0, -10), 0)); check('facing east', near(facing(0, 0, 10, 0), -Math.PI / 2)); check('facing west', near(facing(0, 0, -10, 0), Math.PI / 2));
const R = round([[0, 0], [40, 0], [40, 20], [0, 20]], (x, z) => 5 + x * 0.01), step = i => Math.hypot(R.x[(i + 1) % R.n] - R.x[i], R.z[(i + 1) % R.n] - R.z[i]);
check('a point to the metre', R.n === 120 && R.len === 120); let longest = 0, shortest = 9; for (let i = 0; i < R.n; i++) { longest = Math.max(longest, step(i)); shortest = Math.min(shortest, step(i)); }
check(`steps between 0.4 and 1.1 m (${shortest.toFixed(2)} to ${longest.toFixed(2)})`, shortest > 0.4 && longest < 1.1);
let worst = 0; for (let i = 0; i < R.n; i++) worst = Math.max(worst, Math.abs(R.y[i] - (5 + R.x[i] * 0.01))); check(`on the ground (${worst.toFixed(3)} m off)`, worst < 0.05);
const pushed = round([[0, 0], [40, 0], [40, 20], [0, 20]], () => 0, (x, z) => Math.hypot(x - 20, z) < 2 ? [x, z + 2] : [x, z]); let hit = false; for (let i = 0; i < pushed.n; i++) if (Math.hypot(pushed.x[i] - 20, pushed.z[i]) < 0.9) hit = true; check('steps aside for a lamp post', !hit);
const B = beat(100, 200, [1, 2, 0.5, 'talk', 5], [3, 4, 1, 'wait', 2, 1.6]);
check('a beat', B.length === 6 && B[0][0] === 'to' && B[0][1] === 101 && B[0][2] === 202 && B[0][3] === 1.3 && B[1][1] === 0.5 && B[2][1] === 'talk' && B[2][2] === 5 && B[3][3] === 1.6);
console.log(ok ? 'all passed' : 'FAILED');
