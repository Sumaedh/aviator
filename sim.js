// Flight physics. Every aircraft, player or AI, is a rigid body with six degrees of freedom.
// Each wing half, tail half and fin is its own lifting surface that meets its own airflow (body velocity plus rotation),
// so roll damping, adverse yaw, wing drop at the stall, spins and tail stalls come out of the geometry instead of being scripted.
// Body axes: nose -z, up +y, right wing +x. SI units. The coefficients sit in the range of real aircraft of each class;
// the designs themselves are made up, so none of this is data for a specific real aircraft.
import { Vector3, Quaternion, Euler } from 'three';

export const G = 9.81, KT = 1.94384, FT = 3.28084;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// International Standard Atmosphere: temperature falls 6.5 K per km up to 11 km, then holds.
const ISA = { T: 288.15, p: 101325, rho: 1.225, a: 340.3 };
export function atmosphere(h, out = ISA) {
  h = clamp(h, -500, 30000);
  const T = h < 11000 ? 288.15 - 0.0065 * h : 216.65, p = h < 11000 ? 101325 * Math.pow(T / 288.15, 5.25588) : 22632.06 * Math.exp(-(h - 11000) / 6341.62);
  out.T = T; out.p = p; out.rho = p / (287.053 * T); out.a = Math.sqrt(401.874 * T); return out;
}
export const airDensity = y => atmosphere(y).rho, soundSpeed = y => atmosphere(y).a;

// Lift of a surface against its angle of attack x: a straight line while the flow is attached, a flat plate once it
// has separated, and a smooth stall between the two. `sharp` sets how suddenly it lets go.
const LC = { cl: 0, sep: 0 };
function liftCurve(x, a, a0, sharp) {
  const e1 = Math.exp(-sharp * (x - a0)), e2 = Math.exp(sharp * (x + a0)), sep = (1 + e1 + e2) / ((1 + e1) * (1 + e2)), sn = Math.sin(x);
  LC.cl = (1 - sep) * a * x + sep * 2 * Math.sign(x) * sn * sn * Math.cos(x); LC.sep = sep; return LC;
}

const machLift = (M, jet) => 1 + 0.2 * ss(0.5, 0.93, M) - (jet ? 0.48 : 0.3) * ss(1.0, 2.0, M); // lift slope rises toward Mach 1, then falls

// What hangs under the wings: weight in kg and drag area in square metres of each missile, rocket and bomb, carried until it is fired or dropped.
// An aircraft's listed weight and drag are with a full load, so every one that leaves makes it lighter and cleaner than that.
export const STORE = { aam: { m: 85, cdA: 0.008 }, rocket: { m: 12, cdA: 0.0012 }, bomb: { m: 230, cdA: 0.02 } };

// ---------------------------------------------------------------- aircraft definitions
// wing/tail/fin: a = lift slope per radian, a0 = where the flow lets go, z = distance of its lift centre behind the centre of gravity.
function design(o) {
  const s = { scale: 1, payload: 0, hp: 100, flares: 0, ...o }, k = s.scale;
  s.jet = !s.power; s.fbw = s.jet;
  s.c = s.S / s.b * (s.jet ? 1.2 : 1.05);                                    // mean aerodynamic chord
  s.K = 1 / (Math.PI * s.e * s.b * s.b / s.S);                               // induced drag factor
  s.kx2 = (s.b * (s.jet ? 0.23 : 0.25) / 2) ** 2; s.ky2 = (s.L * 0.38 / 2) ** 2; s.kz2 = ((s.b + s.L) / 2 * (s.jet ? 0.52 : 0.39) / 2) ** 2; // radii of gyration squared: roll, pitch, yaw
  const W = s.wing, T = s.tail, F = s.fin, half = s.b / 2, sw = W.sweep || 0, P = [];
  for (const side of [1, -1]) {
    P.push({ wing: 1, x: side * (0.24 * half + 0.35 * k), y: W.y, z: W.z - sw, area: s.S * 0.27, a: W.a, a0: W.a0, sharp: W.sharp, zero: W.aL0 - W.inc, dih: side * W.dih, k: s.K, flap: 0.14, ail: 0, wash: s.power ? 0.25 : 0 });
    P.push({ wing: 1, x: side * 0.7 * half, y: W.y + 0.46 * half * W.dih, z: W.z + sw * 1.17, area: s.S * 0.23, a: W.a, a0: W.a0 * (W.tip || 1), sharp: W.sharp, zero: W.aL0 - W.inc, dih: side * W.dih, k: s.K, flap: 0, ail: side * W.tauAil, wash: 0 });
    P.push({ tail: 1, x: side * T.span * 0.25, y: T.y, z: T.z, area: T.area / 2, a: T.a, a0: T.a0, sharp: T.sharp, zero: 0, dih: 0, k: 0.13, flap: 0, ail: side * (T.taileron || 0), elev: T.tau, wash: s.power ? 0.85 : 0 });
  }
  if (s.strake) P.push({ x: 0, y: 0, z: s.strake.z, area: s.strake.area, a: s.strake.a, a0: s.strake.a0, sharp: s.strake.sharp, zero: 0, dih: 0, k: 0.35, flap: 0, ail: 0, wash: 0 });
  P.push({ vert: 1, x: 0, y: F.y, z: F.z, area: F.area, a: F.a, a0: F.a0, sharp: F.sharp, rud: F.tau, k: 0.16, wash: s.power ? 0.85 : 0 });
  s.surfaces = P;
  s.ailPower = P.reduce((t, p) => t + (p.ail ? Math.abs(p.ail) * p.area * p.a * Math.abs(p.x) : 0), 0);                 // roll moment per radian of aileron, per unit dynamic pressure
  s.claTot = (s.S * W.a + (s.strake ? s.strake.area * s.strake.a : 0) + T.area * T.a * (1 - T.eps)) / s.S;                // whole-aircraft lift slope
  s.aZero = W.aL0 - W.inc;                                                                                                // body angle of attack at which the wing makes no lift
  let clMax = 0; for (let x = 0; x < 1; x += 0.005) { const cl = liftCurve(x - s.aZero, W.a, W.a0, W.sharp).cl + (s.strake ? s.strake.area / s.S * liftCurve(x, s.strake.a, s.strake.a0, s.strake.sharp).cl : 0); if (cl > clMax) { clMax = cl; s.alphaStall = x; } }
  s.clMax = clMax; s.aLimit ??= s.alphaStall * 0.82; s.mass = s.empty + s.payload + s.fuelMax * 0.8;
  s.vStall = Math.sqrt(2 * s.mass * G / (1.225 * s.S * clMax));
  s.sideArea = 0.55 * s.L * s.fus[0]; s.planArea = 0.6 * s.L * s.fus[1]; s.sideZ = 0.07 * s.L; s.planZ = 0.05 * s.L; s.couple = (s.kz2 - s.kx2) / s.ky2;
  if (s.power) { s.discArea = Math.PI * s.prop.d * s.prop.d / 4; s.rhoCrit = atmosphere(s.critAlt).rho; }
  // Landing gear: three legs on springs. Each spring is sized to sag 16 cm under its share of the weight.
  const g = s.gear, aux = g.nose || g.tail, mz = g.main[2], auxN = s.mass * G * mz / (mz - aux[1]), mainN = (s.mass * G - auxN) / 2, sag = s.jet ? 0.16 : 0.11; s.stop = sag * 2.1;
  const leg = (x, y, z, N, steer, brake) => ({ x, y, z, k: N / sag, d: 1.1 * Math.sqrt(N / sag * N / G), steer, brake });
  s.wheels = [leg(0, aux[0], aux[1], auxN, g.nose ? 1 : -1, 0), leg(g.main[0], g.main[1], mz, mainN, 0, 1), leg(-g.main[0], g.main[1], mz, mainN, 0, 1)];
  s.groundPitch = (aux[0] - g.main[1]) / (aux[1] - mz);                      // how it sits on its wheels: tail-draggers sit nose-high
  s.restY = -sag - g.main[1] * Math.cos(s.groundPitch) + mz * Math.sin(s.groundPitch); s.gearH = s.restY;
  s.contacts = [{ n: 'the nose touched first. Level off just above the ground', x: 0, y: -0.25 * k, z: -s.L / 2, hard: 1 }, { n: 'the tail touched first. Pull less hard at the end', x: 0, y: (s.jet ? -0.35 : 0.1) * k, z: s.L / 2 }, { n: 'belly', x: 0, y: -0.85 * k, z: 0 },
    { n: 'wing strike', x: half, y: W.y + half * W.dih, z: W.z + 2 * sw, hard: 1 }, { n: 'wing strike', x: -half, y: W.y + half * W.dih, z: W.z + 2 * sw, hard: 1 }];
  if (s.power) s.contacts.push({ n: 'the propeller touched the ground. Keep the nose up and come down gently', x: 0, y: -0.42 * s.prop.d, z: -s.L / 2 + 0.6 * k, hard: 1 });
  s.tailAngle = Math.atan((s.contacts[1].y - g.main[1] - sag) / (s.contacts[1].z - mz));                                    // nose-up angle at which the tail touches the runway
  // hang: where each kind of store hangs, outermost first: [x, y, z of its axis, what it hangs from (tip: a rail on the wing's end, '': the airframe's own rail), where that stands across the wing]. Written out for both wings, left before right; the last in the list goes first.
  s.hang = Object.fromEntries(Object.entries(s.hang).map(([k, l]) => [k, l.flatMap(([x, y, z, from, at = x]) => (x ? [-1, 1] : [1]).map(d => [x * d, y, z, from, at * d]))]));
  s.trimA = s.power && !s.multi ? s.power * 0.7 / s.prop.omega / (0.5 * 1.225 * 120 * 120 * s.ailPower) : 0;                // aileron rigged at the factory to cancel engine torque at cruise
  return s;
}
/** Where a store leaves the aircraft from, with `left` of its kind still aboard after it. Pods take turns, one rocket each. */
export const station = (s, kind, left) => s.hang[kind][left % s.hang[kind].length];
const JET_LIGHT = { name: 'F-71 Peregrine', role: 'Light fighter', era: 'jet', model: 'peregrine', empty: 8900, fuelMax: 3100, payload: 650, S: 28, b: 9.8, L: 15, e: 0.8, cd0: 0.0195,
  wing: { a: 3.45, a0: 0.56, sharp: 13, aL0: -0.005, inc: 0, y: 0, z: 0.15, sweep: 0.5, dih: 0.03, tauAil: 0.3, ailMax: 0.37 }, strake: { area: 6, a: 1.5, a0: 0.62, sharp: 10, z: -3.2 },
  tail: { area: 6.3, span: 5.6, a: 3.0, a0: 0.6, sharp: 10, y: 0, z: 4.7, tau: 1, max: 0.44, rate: 1.05, eps: 0.42, taileron: 0.25 }, fin: { area: 5.2, a: 2.7, a0: 0.45, sharp: 13, y: 1.5, z: 4.3, tau: 0.5, max: 0.52 },
  tAb: 128e3, gMax: 9, aLimit: 0.42, pMax: 4.7, tauRoll: 0.14, wn: 5.5, gear: { nose: [-1.9, -3.26], main: [1.2, -1.85, 0.7] }, gearLimit: 5.8, sinkLimit: 5, fus: [1.6, 1.3], radius: 7, hp: 100,
  gun: { rate: 60, speed: 1030, dmg: 7, ammo: 510, spread: 0.004, ports: [[0.9, 0.3, -3]] }, stores: { aam: 4, rocket: 14, bomb: 2 }, flares: 30,
  hang: { aam: [[4.79, 0.02, 1.15, 'tip', 4.456], [3.9, -0.325, 1.1]], bomb: [[1.95, -0.424, 0.5]], rocket: [[2.95, -0.396, 0.9]] } };
const JET_HEAVY = { name: 'F-77 Condor', role: 'Heavy fighter', era: 'jet', model: 'condor', empty: 14300, fuelMax: 6100, payload: 900, S: 54, b: 13.2, L: 19.3, e: 0.8, cd0: 0.0205,
  wing: { a: 3.35, a0: 0.6, sharp: 12, aL0: -0.005, inc: 0, y: 0, z: 0.25, sweep: 0.7, dih: 0.02, tauAil: 0.28, ailMax: 0.37 }, strake: { area: 11, a: 1.5, a0: 0.64, sharp: 10, z: -4.2 },
  tail: { area: 11, span: 8.6, a: 3.0, a0: 0.6, sharp: 10, y: 0, z: 6.0, tau: 1, max: 0.44, rate: 1.05, eps: 0.42, taileron: 0.25 }, fin: { area: 10, a: 2.6, a0: 0.45, sharp: 13, y: 1.7, z: 5.0, tau: 0.5, max: 0.52 },
  tAb: 250e3, gMax: 8.5, aLimit: 0.44, pMax: 3.7, tauRoll: 0.18, wn: 4.6, gear: { nose: [-2.35, -4.9], main: [1.6, -2.3, 0.8] }, gearLimit: 5.8, sinkLimit: 5, fus: [1.9, 3.2], radius: 9.5, hp: 140,
  gun: { rate: 28, speed: 880, dmg: 15, ammo: 300, spread: 0.004, ports: [[1.3, 0.5, -4]] }, stores: { aam: 6, rocket: 28, bomb: 4 }, flares: 48,
  hang: { aam: [[7.095, 0.04, 2.45, ''], [5.55, -0.261, 2.25], [4.15, -0.216, 2.0]], bomb: [[3.3, -0.256, 1.6], [2.5, -0.22, 1.4]], rocket: [[5.02, -0.319, 1.9, 'twin', 4.85], [4.68, -0.319, 1.9, '']] } };
const PROP_LIGHT = { name: 'P-9 Swift', role: 'Turn fighter', era: 'prop', model: 'swift', empty: 2350, fuelMax: 300, payload: 460, S: 22.5, b: 11.2, L: 9.4, e: 0.85, cd0: 0.0215,
  wing: { a: 4.45, a0: 0.45, sharp: 15, tip: 1.14, aL0: -0.035, inc: 0.03, y: -0.45, z: -0.17, dih: 0.09, tauAil: 0.3, ailMax: 0.31 },
  tail: { area: 3.1, span: 3.3, a: 3.6, a0: 0.42, sharp: 30, y: 0.3, z: 5.0, tau: 0.55, max: 0.44, rate: 2.2, eps: 0.38 }, fin: { area: 1.9, a: 2.8, a0: 0.4, sharp: 30, y: 0.75, z: 5.3, tau: 0.6, max: 0.5 },
  power: 1150e3, prop: { d: 3.27, omega: 131, inertia: 28 }, critAlt: 5500, eta: 0.82, gMax: 7.5, pMax: 2.3, tauRoll: 0.22, wn: 4.2, qStick: 9000,
  gear: { tail: [-0.6, 4.9], main: [1.3, -1.75, -0.75] }, gearLimit: 4.6, sinkLimit: 4, fus: [1.3, 0.95], radius: 5.5, hp: 100,
  gun: { rate: 70, speed: 760, dmg: 3.2, ammo: 2400, spread: 0.006, ports: [[2.1, -0.33, -1.1], [-2.1, -0.33, -1.1], [2.6, -0.28, -1.1], [-2.6, -0.28, -1.1]] }, stores: { aam: 0, rocket: 6, bomb: 1 }, flares: 0,
  hang: { aam: [], bomb: [[0, -1.109, -0.2]], rocket: [[4.0, -0.397, 0], [3.3, -0.495, 0], [2.6, -0.592, 0]] } };
const PROP_HEAVY = { name: 'P-14 Marlin', role: 'Heavy fighter-bomber', era: 'prop', model: 'marlin', empty: 3900, fuelMax: 700, payload: 640, S: 27.5, b: 12.4, L: 10.4, e: 0.82, cd0: 0.0205,
  wing: { a: 4.4, a0: 0.44, sharp: 15, tip: 1.14, aL0: -0.035, inc: 0.03, y: -0.5, z: -0.2, dih: 0.08, tauAil: 0.33, ailMax: 0.31 },
  tail: { area: 4.4, span: 4.0, a: 3.6, a0: 0.42, sharp: 30, y: 0.3, z: 5.5, tau: 0.55, max: 0.44, rate: 2.2, eps: 0.38 }, fin: { area: 2.5, a: 2.8, a0: 0.4, sharp: 30, y: 0.8, z: 5.8, tau: 0.6, max: 0.5 },
  power: 1750e3, prop: { d: 3.7, omega: 126, inertia: 45 }, critAlt: 6500, eta: 0.82, gMax: 7.5, pMax: 2.8, tauRoll: 0.2, wn: 3.8, qStick: 10500,
  gear: { tail: [-0.86, 5.4], main: [1.9, -2.05, -0.8] }, gearLimit: 4.6, sinkLimit: 4, fus: [1.5, 1.35], radius: 6, hp: 135,
  gun: { rate: 40, speed: 850, dmg: 8.5, ammo: 720, spread: 0.005, ports: [[2.35, -0.72, -1.5], [-2.35, -0.72, -1.5], [2.62, -0.67, -1.5], [-2.62, -0.67, -1.5]] }, stores: { aam: 0, rocket: 10, bomb: 2 }, flares: 0,
  hang: { aam: [], bomb: [[1.05, -1.168, 0.1]], rocket: [[5.2, -0.538, 0], [4.7, -0.623, 0], [4.1, -0.728, 0], [3.5, -0.854, 0], [2.9, -1.002, 0]] } };
// Bombers reuse a fighter's layout at a larger size, with gentler handling.
function enlarge(base, k, o) {
  const A = o.S / base.S, part = (p, extra = {}) => ({ ...p, ...(p.area ? { area: p.area * A } : {}), ...(p.span ? { span: p.span * k } : {}), y: (p.y || 0) * k, z: p.z * k, ...extra });
  const g = base.gear, aux = g.nose ? 'nose' : 'tail';
  return { ...base, ...o, scale: k, b: base.b * k, L: base.L * k, wing: part(base.wing, { sweep: (base.wing.sweep || 0) * k }), tail: part(base.tail), fin: part(base.fin), strake: base.strake ? part(base.strake) : undefined,
    gear: { [aux]: g[aux].map(v => v * k), main: g.main.map(v => v * k) }, fus: base.fus.map(v => v * k), prop: base.prop ? { ...base.prop, d: base.prop.d * 2, inertia: 0 } : undefined, bomber: true, multi: true, stores: { aam: 0, rocket: 0, bomb: 0 } };
}
// What a bomber's model adds to its physics, in metres in the aircraft's own axes: the boxes a round can strike ([middle], [half size]), its engines, and its gun turrets.
// A turret turns at `base`; its guns tip `arm` ([up, back]) from there and end `barrel` ([half the distance between the two, length]) further on. At rest they point ahead, or backwards where `aft` is set. `field`: how far to either side they swing, and between which heights, in radians.
const both = (x, y, z, a, b, c) => [[[x, y, z], [a, b, c]], [[-x, y, z], [a, b, c]]];
const ALBATROSS = { frame: 'albatross', boxes: [[[0, 0, 1], [1.65, 2.2, 18.8]], [[0, 5, 15.5], [0.35, 2.7, 3.7]], ...both(4, 1.2, -0.9, 2.5, 0.5, 3.8), ...both(9.2, 0.9, 2.4, 2.8, 0.5, 2.9), ...both(14.6, 0.8, 6, 2.8, 0.4, 2.7), ...both(6.3, -0.35, -1.8, 0.8, 0.85, 2.5), ...both(11.3, -0.5, 1.9, 0.8, 0.85, 2.5), ...both(3.6, 7.3, 18.3, 3.6, 0.3, 1.7)],
  engines: [[-11.3, -0.49, 1.1], [-6.3, -0.35, -2.66], [6.3, -0.35, -2.66], [11.3, -0.49, 1.1]],
  turrets: [{ aft: true, base: [0, 1.98, 3.2], arm: [0.26, 0.1], barrel: [0.17, 2.3], field: [Math.PI, -0.04, 1.35] }, { aft: true, base: [0, -1.8, -7.2], arm: [-0.26, 0.1], barrel: [0.17, 2.3], field: [Math.PI, -1.35, 0.04] }, { aft: true, base: [0, 0.44, 18.72], arm: [0, 0.03], barrel: [0.13, 1.5], field: [1.2, -0.8, 0.8] }] };
const PELICAN = { frame: 'pelican', boxes: [[[0, 0.1, 3.3], [1.2, 1.45, 10.4]], ...both(4.8, 0, -0.4, 3.6, 0.45, 3.2), ...both(11.8, 0.75, 0.9, 3.6, 0.35, 1.7), ...both(3.62, -0.3, -1.6, 0.6, 0.8, 2.6), ...both(7.65, -0.05, -1, 0.6, 0.8, 2.6), ...both(2.6, 0.1, 11.3, 2.4, 0.2, 1.1), ...both(4.9, 1, 11.2, 0.25, 1.9, 0.9)],
  engines: [[-7.65, 0.09, -1.8], [-3.62, -0.08, -2.5], [3.62, -0.08, -2.5], [7.65, 0.09, -1.8]],
  turrets: [{ base: [0, 0.3, -6.38], arm: [0.06, -0.07], barrel: [0.12, 0.85], field: [1.5, -0.7, 1.1] }, { aft: true, base: [0, 1.2, 6.44], arm: [0.17, 0.16], barrel: [0.2, 0.95], field: [Math.PI, -0.03, 1.3] }, { aft: true, base: [0, 0.45, 13.05], arm: [0, 0.2], barrel: [0.3, 0.8], field: [1.5, -0.75, 1.1] }] };   // nothing covers it from below
/** Where barrel `side` (1 or -1) of turret T ends (p) and which way it points (d), in the aircraft's own axes. S: how the turret stands, { yaw, up }. */
export function muzzle(T, S, side, p, d) { const w = T.aft ? 1 : -1, c = Math.cos(S.yaw), s = Math.sin(S.yaw), l = Math.cos(S.up), [b, a] = [T.base, T.arm], z = a[1] + w * l * T.barrel[1], x = side * T.barrel[0]; d.set(s * l * w, Math.sin(S.up), c * l * w); p.set(b[0] + c * x + s * z, b[1] + a[0] + d.y * T.barrel[1], b[2] - s * x + c * z); }
/** Has engine i of a bomber had enough? */
export const stopped = (ac, i) => ac.engines[i] >= ac.spec.hp * 0.16;
export const SPECS = {
  peregrine: design(JET_LIGHT), condor: design(JET_HEAVY), swift: design(PROP_LIGHT), marlin: design(PROP_HEAVY),
  jetBomber: design(enlarge(JET_HEAVY, 1.9, { name: 'B-90 Albatross', role: 'Bomber', S: 165, empty: 40000, fuelMax: 20000, payload: 6000, tAb: 500e3, noAb: true, gMax: 3, aLimit: 0.3, pMax: 0.8, tauRoll: 0.5, wn: 2, radius: 17, hp: 260, ...ALBATROSS,
    gun: { rate: 14, reach: 650, speed: 850, dmg: 1.4, ammo: 9999, spread: 0.02, ports: [] }, flares: 20 })),
  propBomber: design(enlarge(PROP_HEAVY, 2.1, { name: 'B-74 Pelican', role: 'Bomber', S: 125, empty: 15000, fuelMax: 4000, payload: 3000, power: 5200e3, gMax: 3, aLimit: 0.2, pMax: 0.6, tauRoll: 0.6, wn: 1.8, radius: 13, hp: 210, ...PELICAN,
    gun: { rate: 12, reach: 500, speed: 760, dmg: 0.9, ammo: 9999, spread: 0.022, ports: [] } }))
};

const A = { T: 0, p: 0, rho: 0, a: 0 };
const vb = new Vector3(), Fb = new Vector3(), Tb = new Vector3(), Fw = new Vector3(), Tw = new Vector3(), wind = new Vector3(), r = new Vector3(), ow = new Vector3(), tmp = new Vector3(), acc = new Vector3(), fwd = new Vector3(), right = new Vector3(), d = new Vector3();
const dq = new Quaternion(), qi = new Quaternion(), eul = new Euler();

export class Aircraft {
  constructor(spec, team) {
    this.spec = spec; this.team = team;
    this.pos = new Vector3(); this.vel = new Vector3(); this.quat = new Quaternion(); this.omega = new Vector3(); this.omegaDot = new Vector3();
    this.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0.8, brake: 0 }; this.stick = { pitch: 0, roll: 0, yaw: 0 };
    this.assist = true;      // hands-off levelling, a stall limiter on propeller aircraft, help keeping straight on the runway
    this.realistic = false;  // direct controls on propeller aircraft, fuel burns, the airframe breaks when over-stressed
    this.reset();
  }
  reset() {
    const s = this.spec;
    Object.assign(this, { thr: 0.8, ab: 0, thrust: 0, shaft: 0, washQ: 0, swirl: 0, gearDown: false, gear: 0, flaps: 0, flapsDown: false, hp: s.hp, alive: true, onGround: false, wow: 0, alpha: 0, beta: 0, alphaDot: 0, betaDot: 0, sep: 0,
      g: 1, ias: 0, mach: 0, agl: 1000, ammo: s.gun.ammo, stores: { ...s.stores }, flares: s.flares, gunHeat: 0, airTime: 9, trapped: false, cat: false, fog: 0, ice: 0, rime: 0, torn: 0, airUp: 0, airRoll: 0, buffet: 0, crashed: null, crashWhy: null, touchdown: null,
      de: 0, da: 0, dr: 0, trimE: 0, aBias: 0, aimA: null, aimT: 0, cdStores: 0, holdPsi: 0, psiI: 0, steerAngle: 0, fuel: s.fuelMax * 0.8, mass: s.mass });
    this.omega.set(0, 0, 0); this.omegaDot.set(0, 0, 0);
  }
  // In the air: position, heading, speed along the flight path (pitch = climb angle). The nose is raised to the angle of attack that carries the weight.
  place(x, y, z, heading, speed, pitch = 0) {
    const s = this.spec; this.pos.set(x, y, z); this.quat.setFromEuler(eul.set(pitch, -heading, 0, 'YXZ')); this.vel.set(0, 0, -speed).applyQuaternion(this.quat);
    this.omega.set(0, 0, 0); this.omegaDot.set(0, 0, 0); this.de = this.da = this.dr = this.trimE = 0; this.onGround = false; this.wow = 0; this.alpha = 0;
    if (speed > 30) { atmosphere(y, A); this.alpha = clamp(this.mass * G / (0.5 * A.rho * speed * speed * s.S * s.claTot) + s.aZero, -0.05, s.alphaStall * 0.8); this.quat.setFromEuler(eul.set(pitch + this.alpha, -heading, 0, 'YXZ')); }
    return this;
  }
  // On its wheels at rest, engine idling.
  park(x, groundY, z, heading) {
    const s = this.spec; this.pos.set(x, groundY + s.restY, z); this.quat.setFromEuler(eul.set(s.groundPitch, -heading, 0, 'YXZ')); this.vel.set(0, 0, 0); this.omega.set(0, 0, 0); this.omegaDot.set(0, 0, 0);
    this.de = this.da = this.dr = 0; this.gearDown = true; this.gear = 1; this.thr = 0; this.input.throttle = 0; this.onGround = true; this.wow = 1; this.agl = s.restY; this.airTime = 0; return this;
  }
  get heading() { fwd.set(0, 0, -1).applyQuaternion(this.quat); return (Math.atan2(fwd.x, -fwd.z) + Math.PI * 2) % (Math.PI * 2); }
  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.quat); }

  // env.surface(x, z) -> { h, kind } with kind runway | deck | ground | water; env.wind(pos, out) is optional.
  step(dt, env) {
    if (!this.alive) { // wreck: falls and tumbles until it hits
      if (this.crashed) return;
      const v = this.vel; v.y -= G * dt; v.multiplyScalar(1 - 0.15 * dt); this.pos.addScaledVector(v, dt);
      this.quat.multiply(dq.setFromAxisAngle(d.set(0.3, 0.1, 0.94).normalize(), 2.2 * dt));
      const sf = env.surface(this.pos.x, this.pos.z, this.pos.y);
      if (this.pos.y < sf.h + 1) { this.crashed = sf.kind; this.pos.y = sf.h + 1; v.set(0, 0, 0); }
      return;
    }
    for (let i = 0; i < 2 && this.alive; i++) this.sub(dt / 2, env); // two physics steps per rules step keep the gear springs and fast rotations stable
  }
  sub(dt, env) {
    const s = this.spec, q = this.quat, v = this.vel, o = this.omega, inp = this.input, st = this.stick;
    atmosphere(this.pos.y, A);
    qi.copy(q).invert();
    if (env.wind) env.wind(this.pos, wind, this.agl, this.fog); else wind.set(0, 0, 0);
    vb.copy(v).sub(wind).applyQuaternion(qi); vb.y -= this.airUp;                               // velocity through the air, in body axes
    const V = vb.length(), qbar = 0.5 * A.rho * V * V;
    this.ias = V * Math.sqrt(A.rho / 1.225);
    const k = Math.min(1, 8 * dt);                                           // hands and levers take time to move
    st.pitch += (clamp(inp.pitch, -1, 1) - st.pitch) * k; st.roll += (clamp(inp.roll, -1, 1) - st.roll) * k; st.yaw += (clamp(inp.yaw, -1, 1) - st.yaw) * k;
    this.gear = clamp(this.gear + (this.gearDown ? dt : -dt) / 2.5, 0, 1); this.flaps = clamp(this.flaps + (this.flapsDown ? dt : -dt) / 2, 0, 1);
    this.engine(dt, V);
    this.controls(dt, V, qbar);
    this.aero(dt, V, qbar);
    Fw.set(0, 0, 0); Tw.set(0, 0, 0);
    this.ground(dt, env, V);
    if (!this.alive) return;
    // Rigid-body dynamics: Euler's equations for rotation (with the inertial coupling between axes), Newton's for the rest.
    const m = this.mass, Ix = m * s.ky2, Iy = m * s.kz2, Iz = m * s.kx2, od = this.omegaDot;
    tmp.copy(Tw).applyQuaternion(qi).add(Tb);
    od.set((tmp.x - (Iz - Iy) * o.y * o.z) / Ix, (tmp.y - (Ix - Iz) * o.z * o.x) / Iy, (tmp.z - (Iy - Ix) * o.x * o.y) / Iz);
    this.g = (Fb.y + tmp.copy(Fw).applyQuaternion(qi).y) / (m * G);
    acc.copy(Fb).applyQuaternion(q).add(Fw).divideScalar(m); acc.y -= G;
    o.addScaledVector(od, dt);
    const om = o.length(); if (om > 1e-7) q.multiply(dq.setFromAxisAngle(d.copy(o).divideScalar(om), om * dt)).normalize();
    v.addScaledVector(acc, dt); this.pos.addScaledVector(v, dt);
    if (this.realistic && !this.wow && Math.abs(this.g) > s.gMax * 1.5) { this.hp = 0; this.alive = false; this.crashWhy = 'airframe overstressed'; } // past the ultimate load the wings come off
  }

  engine(dt, V) {
    const s = this.spec, dmg = (this.hp < s.hp * 0.3 ? 0.6 : this.hp < s.hp * 0.6 ? 0.85 : 1) * (1 - 0.2 * this.rime), dry = this.realistic && this.fuel <= 0, want = dry || this.idle ? 0 : clamp(this.input.throttle, 0, 1);
    if (s.power) { // piston engine and constant-speed propeller
      this.thr += clamp(want - this.thr, -dt * 1.3, dt * 1.3); this.ab = 0;
      const P = dry ? 1 : s.power * (0.05 + 0.95 * this.thr) * Math.min(1, A.rho / s.rhoCrit) * dmg;                                      // supercharged: full power up to the critical altitude, thinning above it
      const Ts = 0.55 * Math.cbrt(2 * A.rho * s.discArea) * Math.pow(P, 2 / 3);                                                           // static thrust from momentum theory
      this.thrust = 1 / Math.hypot(1 / Ts, Math.max(V, 0) / (s.eta * P)); this.shaft = P;                                                // at speed: power x efficiency / speed
      this.washQ = this.thrust / s.discArea; this.swirl = 0.07 * this.washQ / (0.5 * A.rho * V * V + this.washQ + 1);
      if (this.realistic) this.fuel -= P * 7.8e-8 * dt;
    } else { // afterburning turbofan: thrust follows ram pressure and inlet temperature (Mattingly's low-bypass model)
      const rate = this.thr < 0.4 ? 0.35 : 0.6; this.thr += clamp(want - this.thr, -dt * rate, dt * rate);
      this.ab += clamp((this.thr > 0.9 && !s.noAb ? (this.thr - 0.9) / 0.1 : 0) - this.ab, -dt * 3, dt * 2);
      const M = V / A.a, ram = 1 + 0.2 * M * M, th = A.T / 288.15 * ram, de = A.p / 101325 * Math.pow(ram, 3.5), hot = th > 1.05 ? (th - 1.05) / th : 0;
      const Tmil = s.tAb * 0.6 * de * Math.max(0, 1 - 3.8 * hot), Tab = s.tAb * de * Math.max(0, 1 - 3.5 * hot);
      this.thrust = (Tmil * (0.05 + 0.95 * Math.min(this.thr / 0.9, 1)) + (Tab - Tmil) * this.ab) * dmg;
      if (this.realistic) this.fuel -= this.thrust * (2.25e-5 + 3.3e-5 * this.ab) * dt;
    }
    const L = s.stores, N = this.stores, na = L.aam - N.aam, nr = L.rocket - N.rocket, nb = L.bomb - N.bomb;                // missiles, rockets and bombs gone
    if (this.realistic) this.fuel = Math.max(0, this.fuel);
    this.mass = (this.realistic ? s.empty + s.payload + this.fuel : s.mass) - na * STORE.aam.m - nr * STORE.rocket.m - nb * STORE.bomb.m;
    this.cdStores = -(na * STORE.aam.cdA + nr * STORE.rocket.cdA + nb * STORE.bomb.cdA) / s.S;
  }

  // Flight controls. Jets, AI pilots and Assisted mode fly by wire: the stick asks for angle of attack (g at speed), roll rate and
  // sideslip, and the surfaces are moved by whatever it takes to get them, within their travel and speed. Propeller aircraft in
  // Realistic mode are direct: stick to surface, with the airflow stiffening the stick at speed.
  controls(dt, V, qbar) {
    const s = this.spec, o = this.omega, st = this.stick, m = this.mass, T = s.tail, od = this.omegaDot;
    const limE = T.max, limA = s.wing.ailMax, limR = s.fin.max, qT = qbar + (s.power ? this.washQ * 0.85 : 0);
    const Ge = Math.max(qT * T.area * T.a * T.tau * T.z / (m * s.ky2), 0.02), Ga = Math.max(qbar * s.ailPower / (m * s.kx2), 0.02), Gr = Math.max(qT * s.fin.area * s.fin.a * s.fin.tau * s.fin.z / (m * s.kz2), 0.02); // angular acceleration each surface can make, per radian
    const upY = 1 - 2 * (this.quat.x * this.quat.x + this.quat.z * this.quat.z), gPerRad = Math.max(qbar * s.S * s.claTot * machLift(this.mach, s.jet) / (m * G), 0.01), as = s.alphaStall;
    const ease = this.assist && V > 20 ? clamp(-this.vel.y / V * 2.5, -0.5, 0.6) * clamp(upY, 0, 1) * (1 - Math.min(1, Math.abs(st.pitch) * 3)) : 0;
    const a1g = clamp((upY + ease) / gPerRad + s.aZero - this.flaps * 0.07 + this.aBias, -0.05, as * 0.75);                               // angle of attack that holds 1 g: where a neutral stick sits
    const stiff = s.power ? Math.min(1, s.qStick / Math.max(qbar, 1)) : 1;
    if (this.aimT > 0) this.aimT--; else this.aimA = null;                                                               // the instructor's request lasts one rules step: no call, no request
    let eT, aT, rT; const onWheels = this.onGround, direct = this.realistic && !!s.power, up = fwd.set(0, 0, -1).applyQuaternion(this.quat).y;
    if (onWheels && !this.assist) eT = st.pitch * limE;                                                                    // on the wheels: stick straight to the tail
    else if (onWheels && s.jet) eT = st.pitch > 0 ? limE * clamp(6 * (Math.min(st.pitch * 1.6, 1) * 0.88 * s.tailAngle - up) - 1.5 * o.x, -1, 1) : st.pitch * limE; // Assisted jets: the stick asks for a nose-up angle that keeps the tail off the runway; a firm pull asks for nearly all of it
    else if (direct) {
      if (Math.abs(st.pitch) < 0.06 && upY > 0.8 && Math.abs(this.vel.y) < 0.15 * V) this.trimE = clamp(this.trimE + clamp((a1g - this.alpha) * 0.7 - this.alphaDot * 0.25, -0.1, 0.1) * dt, -limE * 0.7, limE * 0.7); // near level with the stick centred, the pilot retrims; otherwise the trim stays where it was
      eT = this.trimE + st.pitch * limE * stiff;
    } else { // also Assisted propeller aircraft on the runway: the tail is held down, comes up as speed builds, and a landing does not balloon
      if (!onWheels && this.aimA == null && Math.abs(st.pitch) < 0.05) this.aBias = clamp(this.aBias + (upY + ease - this.g) / gPerRad * 1.5 * dt, -0.04, 0.04);                 // stick centred: it holds the g it should, whatever the trim
      const a0 = onWheels ? Math.max(s.aZero + (this.input.throttle > 0.5 ? 1.08 : 0.5) * (a1g - s.aZero), (s.groundPitch + 0.01) * clamp((1 - this.ias / s.vStall) / 0.4, 0, 1)) : a1g;
      const aTop = s.jet && this.gear > 0.5 ? Math.min(s.aLimit, s.tailAngle * 0.95) : s.aLimit * (1 - 0.4 * this.rime), aMax = Math.min(aTop, s.gMax / gPerRad + s.aZero), aMin = -Math.min(as * 0.45, 3 / gPerRad) + s.aZero;
      const aCmd = this.aimA != null && !onWheels ? clamp(this.aimA, aMin, Math.max(aMax, a0)) : st.pitch >= 0 ? a0 + st.pitch * (Math.max(aMax, a0) - a0) : a0 + st.pitch * (a0 - aMin);   // aimA: the instructor asks for an angle of attack outright
      const wn = Math.min(s.wn, Math.sqrt(2.3 * Ge * limE));                                                               // no quicker than the tail has the strength for (thin air, low speed)
      eT = this.de + 0.55 * ((wn * wn * (aCmd - this.alpha) - 1.5 * wn * this.alphaDot) - od.x) / Ge;                       // pitch: track the commanded angle of attack
      this.trimE += (this.de - this.trimE) * Math.min(1, dt);
    }
    if (onWheels) { // rudder and steering together
      aT = st.roll * limA * 0.5 + (this.assist ? clamp(4 * right.set(1, 0, 0).applyQuaternion(this.quat).y + o.z, -1, 1) * limA : 0); // Assisted: wings held level against the engine's torque
      const psi = this.heading, free = Math.abs(st.yaw) > 0.05 || V < 3; if (free) this.holdPsi = psi;                        // Assisted: feet that keep it straight down the runway
      const off = ((this.holdPsi - psi + 9.4248) % 6.2832) - 3.1416, yawRate = -o.y; this.psiI = free ? 0 : clamp(this.psiI + off * 3 * dt, -0.3, 0.3);
      const want = st.yaw * clamp(V / 15, 0.25, 1) * 0.5 + (free ? 0 : clamp(off * 4 + this.psiI, -0.5, 0.5)), help = this.assist ? want - yawRate : 0;
      rT = limR * clamp(st.yaw + 4 * help, -1, 1);
      this.steerAngle = clamp(st.yaw + 2 * help, -1, 1) * (0.6 - 0.54 * ss(4, 40, V));
    } else if (direct) { aT = st.roll * limA * stiff + s.trimA; rT = st.yaw * limR * stiff; }
    else {
      const pLim = Math.min(s.pMax, Math.sqrt(0.36 * Ge * limE / (s.couple * Math.max(Math.tan(Math.abs(this.alpha)), 0.02))));      // rolling while pulling pitches the nose up (inertia coupling): roll no faster than the tail can hold
      aT = this.da + 0.55 * ((st.roll * pLim + o.z) / s.tauRoll + od.z) / Ga;                                              // roll: track the commanded roll rate
      rT = this.dr + 0.55 * ((YAW.w * YAW.w * (this.beta + st.yaw * 0.14) + 1.5 * YAW.w * this.betaDot) + od.y) / Gr;      // yaw: keep the slip at what the pedals ask, normally zero
      if (this.alpha > as + 0.12 || this.alpha < -0.3 || Math.abs(this.beta) > 0.45) { aT = 0; rT = limR * clamp(o.y * 1.5, -1, 1); } // out of control: ailerons neutral, rudder against the spin, nose down
    }
    const slow = 1 - 0.65 * this.rime, rate = T.rate * dt * slow, rateA = 2.2 * dt * slow;
    this.de = clamp(this.de + clamp(eT - this.de, -rate, rate), -limE, limE); this.da = clamp(this.da + clamp(aT - this.da, -rateA, rateA), -limA, limA); this.dr = clamp(this.dr + clamp(rT - this.dr, -rateA, rateA), -limR, limR);
    if (!onWheels) { this.steerAngle *= 0.9; this.holdPsi = this.heading; }
  }

  // Air loads: one pass over the lifting surfaces, then body drag, crossflow, thrust and propeller effects. Fills Fb and Tb (body axes).
  aero(dt, V, qbar) {
    const s = this.spec, o = this.omega, rho = A.rho, M = V / A.a, u = -vb.z;
    const alpha = V > 2 ? Math.atan2(-vb.y, u) : 0, beta = V > 2 ? Math.asin(clamp(vb.x / V, -1, 1)) : 0;
    this.alphaDot = (alpha - this.alpha) / dt; this.betaDot = (beta - this.beta) / dt; this.alpha = alpha; this.beta = beta; this.mach = M;
    const fM = machLift(M, s.jet);
    const aft = s.c * 0.2 * ss(0.86, 1.25, M);                                           // the wing's lift centre moves aft through Mach 1
    const ctlM = s.jet ? 1 : 1 - 0.75 * ss(0.66, 0.84, M);                               // hinged controls lose their bite in compressible flow
    const kM = 1 + 1.6 * ss(0.95, 1.5, M), hb = this.agl / s.b, ge = hb < 1 ? (16 * hb) ** 2 / (1 + (16 * hb) ** 2) : 1; // ground effect trims induced drag
    const dw = s.tail.eps * (alpha - s.aZero) * (1 - this.sep), flap = this.flaps, slip = 2 * this.washQ / rho;
    const roll = o.z - this.airRoll, lost = this.torn * (1 - this.hp / s.hp) * 0.35;                       // somebody's wake turns the air under the wings (battle.js, wash()); and how much of a wing is shot away, right above zero
    Fb.set(0, 0, 0); Tb.set(0, 0, 0); let sep = 0;
    for (const p of s.surfaces) {
      const rz = p.wing ? p.z + aft : p.z;
      const lx = vb.x + o.y * rz - o.z * p.y, ly = vb.y + roll * p.x - o.x * rz; let lz = vb.z + o.x * p.y - o.y * p.x;       // this surface's own velocity through the air
      if (p.wash && lz < 1) lz = -Math.sqrt(lz * lz + slip * p.wash);                                                         // plus the propeller's slipstream
      const ul = -lz; let fx = 0, fy = 0, fz = 0;
      if (p.vert) {
        const q = 0.5 * rho * (ul * ul + lx * lx), x = Math.atan2(lx, ul) + p.rud * this.dr * ctlM - (p.wash ? this.swirl : 0), c = liftCurve(x, p.a * fM, p.a0, p.sharp), sn = Math.sin(x);
        const side = -q * p.area * c.cl, D = q * p.area * (p.k * c.cl * c.cl * (1 - c.sep) + 1.8 * sn * sn * c.sep), n = Math.hypot(lx, lz) || 1;
        fx = side * -lz / n - D * lx / n; fz = side * lx / n - D * lz / n;
      } else {
        const q = 0.5 * rho * (ul * ul + ly * ly); let x = Math.atan2(-ly, ul) - p.zero + p.dih * Math.atan2(lx, Math.abs(ul) + 1) + p.flap * flap - p.ail * this.da * ctlM;
        if (p.tail) x -= dw + p.elev * this.de * (p.elev < 1 ? ctlM : 1);
        const c = liftCurve(x, p.a * fM, p.a0, p.sharp), sn = Math.sin(x), kk = p.wing ? p.k * kM * ge : p.k;
        const whole = p.wing && lost * p.x > 0 ? 1 - Math.abs(lost) : 1, lift = q * p.area * whole * c.cl, D = q * p.area * (kk * c.cl * c.cl * (1 - c.sep) + 1.8 * sn * sn * c.sep), n = Math.hypot(ly, lz) || 1;
        fy = lift * -lz / n - D * ly / n; fz = lift * ly / n - D * lz / n;
        if (p.wing) sep += c.sep * 0.25;
      }
      Fb.x += fx; Fb.y += fy; Fb.z += fz;
      Tb.x += p.y * fz - rz * fy; Tb.y += rz * fx - p.x * fz; Tb.z += p.x * fy - p.y * fx;
    }
    this.sep = sep; this.buffet = ss(0.68, 1, alpha / s.alphaStall) * clamp(this.ias / s.vStall - 0.8, 0, 1);      // the flow over the wing begins to shake before it lets go: what a pilot feels near the limit
    const dmg = 1 - this.hp / s.hp, wave = (s.jet ? 1.35 : 7) * ss(s.jet ? 0.88 : 0.68, s.jet ? 1.08 : 0.9, M) * (1 - 0.22 * ss(1.2, 2.2, M));
    const cd0 = s.cd0 * (1 + wave) + this.cdStores + this.gear * 0.022 + flap * 0.035 + (s.jet && this.wow < 0.25 ? this.input.brake * 0.06 : 0) + (this.slow || 0) * 0.08 + dmg * 0.02 + this.rime * 0.025;
    if (V > 0.5) { const kd = qbar * s.S * cd0 / V; Fb.x -= kd * vb.x; Fb.y -= kd * vb.y; Fb.z -= kd * vb.z; }
    const cy = 0.45 * rho * s.sideArea * vb.x * Math.abs(vb.x), cz = 0.45 * rho * s.planArea * vb.y * Math.abs(vb.y);      // fuselage broadside to the air
    Fb.x -= cy; Fb.y -= cz; Tb.y -= s.sideZ * cy; Tb.x += s.planZ * cz;
    Fb.z -= this.thrust;
    if (s.power && !s.multi) { // one big propeller: torque rolls the aircraft the other way, the down-going blade pulls harder, and it is a gyroscope
      const H = s.prop.inertia * s.prop.omega;
      Tb.z += this.shaft / s.prop.omega; Tb.y += this.thrust * s.prop.d * 0.11 * Math.sin(alpha); Tb.x += o.y * H; Tb.y -= o.x * H;
    }
  }

  // Wheels, deck and dirt. Each leg is a spring and damper with tyre friction; anything else that touches is a strike.
  ground(dt, env, V) {
    const s = this.spec, q = this.quat, v = this.vel, m = this.mass, sf = env.surface(this.pos.x, this.pos.z, this.pos.y), speed = v.length();
    this.agl = this.pos.y - sf.h;
    if (this.trapped) { if (speed < 1.5 || this.agl > 12) this.trapped = false; else Fw.addScaledVector(v, -m * (this.soft ? 42 : 31) / speed); } // arrestor wire: about three g until it stops, four in Assisted, for whoever came down late
    if (this.soft && v.y < 0 && this.gear > 0.9 && sf.kind !== 'water') { const h = this.agl - s.restY, lim = s.sinkLimit * (sf.kind === 'deck' ? 0.85 : 0.5); if (h < 14 && -v.y > lim) Fw.y += m * Math.min((v.y * v.y - lim * lim) / (2 * Math.max(h, 0.6)), 40); }   // Assisted: the air under the wings takes most of a hard arrival. Less of it over a ship, or the wires are missed
    if (this.agl > 5 * s.scale + 3) { if (this.onGround) { this.onGround = false; this.cat = false; } this.wow = 0; this.airTime += dt; return; }
    ow.copy(this.omega).applyQuaternion(q); fwd.set(0, 0, -1).applyQuaternion(q);
    const psi = Math.atan2(fwd.x, -fwd.z); let Ntot = 0, touching = 0;
    const hold = (this.input.throttle < 0.03 && speed < 2) || (this.cat && (this.thr <= 0.9 || this.held));                                 // parking brake, or the catapult's holdback (held: until the shooter has given the sign)
    if (this.gear > 0.9) for (const w of s.wheels) {
      r.set(w.x, w.y, w.z).applyQuaternion(q); const c = sf.h - (this.pos.y + r.y); if (c <= 0) continue;
      const px = v.x + ow.y * r.z - ow.z * r.y, py = v.y + ow.z * r.x - ow.x * r.z, pz = v.z + ow.x * r.y - ow.y * r.x;      // velocity of the tyre's contact patch
      const N = w.k * c * (c > s.stop ? 1 + (c - s.stop) * 20 : 1) - w.d * py * (py > 0 ? 2.5 : 1);                  // oleo legs resist the rebound hardest
      if (N <= 0) continue;   // a tyre pushes, it never holds the aircraft down
      const a = psi + w.steer * this.steerAngle, fx = Math.sin(a), fz = -Math.cos(a), vl = px * fx + pz * fz, vs = px * -fz + pz * fx, mw = N / G; // rolling direction and sideways slip
      const grip = sf.kind === 'ground' ? 0.55 : 0.8, roll = hold ? 0.9 : (sf.kind === 'ground' ? 0.07 : 0.02) + (w.brake ? this.input.brake * (s.power ? 0.3 : 0.5) : 0);
      const Fl = -clamp(mw * vl / dt * 0.5, -roll * N, roll * N), lim = Math.min(grip * N * Math.abs(vs) / (0.14 * Math.max(Math.abs(vl), 2)), grip * N), Fs = -clamp(mw * vs / dt * 0.5, -lim, lim); // tyres grip in proportion to their slip angle, up to a limit
      tmp.set(Fl * fx - Fs * fz, N, Fl * fz + Fs * fx); Fw.add(tmp); if (hold) r.y = 0;                                      // held by chocks or the holdback, not by tyres alone: no nosing over
      Tw.add(d.crossVectors(r, tmp)); Ntot += N; touching++;
    }
    for (const p of s.contacts) { // nose, tail, belly, wingtips, propeller
      r.set(p.x, p.y, p.z).applyQuaternion(q); const c = sf.h - (this.pos.y + r.y); if (c <= 0.02) continue;
      const py = v.y + ow.z * r.x - ow.x * r.z;
      if (sf.kind === 'water' || -py > 3.5 || (speed > 14 && ((p.hard && !(this.soft && sf.kind !== 'ground')) || this.gear < 0.9))) { this.crash(sf.kind === 'water' ? 'water' : 'ground', sf.kind === 'water' ? 'water' : this.gear < 0.9 ? (sf.kind === 'ground' ? 'flew into the ground' : 'gear up') : p.n); return; }
      const N = Math.max(0, 220 * m * c - 22 * m * py), mw = N / G, px = v.x + ow.y * r.z - ow.z * r.y, pz = v.z + ow.x * r.y - ow.y * r.x, sl = Math.hypot(px, pz) || 1, F = Math.min(0.45 * N, mw * sl / dt * 0.5); // scraping along
      tmp.set(-F * px / sl, N, -F * pz / sl); Fw.add(tmp); Tw.add(d.crossVectors(r, tmp)); Ntot += N; touching++;
      if (speed > 6) this.hp = Math.max(1, this.hp - 12 * dt);
    }
    if (!touching) { if (this.onGround) { this.onGround = false; this.cat = false; } this.wow = 0; this.airTime += dt; return; }
    if (!this.onGround) { // touchdown
      if (sf.kind === 'water') { this.crash('water', 'water'); return; }
      if (sf.kind === 'ground' && V > (this.soft ? 110 : 75)) { this.crash('ground', `you touched rough ground beside the runway at ${Math.round(V * 1.94384)} knots`); return; }
      this.touchdown = { sink: -v.y, kind: sf.kind, speed, x: this.pos.x, z: this.pos.z };
      if (sf.kind === 'deck' && this.airTime > 3 && speed > 25) this.trapped = true;                                         // the hook takes a wire
      this.onGround = true; this.airTime = 0;
    }
    if (Ntot > s.gearLimit * (this.soft ? 1.7 : 1) * m * G) { this.crash('ground', `you came down too hard, ${Math.round(Math.max(this.touchdown?.sink || 0, -v.y) * 196.85 / 10) * 10} feet a minute. Under ${Math.round(s.sinkLimit * 196.85 / 10) * 10} is safe`); return; }
    this.wow = Math.min(1, Ntot / (m * G));
    if (this.cat && this.held) { Fw.x = -m * v.x / dt; Fw.z = -m * v.z / dt; }                                              // the holdback bar takes all the engine has
    if (this.cat && this.thr > 0.9 && !this.held && speed < s.vStall * 1.3 && sf.kind === 'deck') Fw.addScaledVector(tmp.set(Math.sin(psi), 0, -Math.cos(psi)), m * 30); // catapult stroke, along the deck
  }
  crash(kind, why) { this.hp = 0; this.alive = false; this.crashed = kind; this.crashWhy = why; this.vel.multiplyScalar(0.2); }
  damage(n) { if (!this.alive) return false; this.hp -= n; if (this.hp <= 0) { this.hp = 0; this.alive = false; return true; } return false; }
}

// Fly toward a world direction: roll until it is over the canopy, then pull. Used by AI pilots and by mouse aim.
export function steer(ac, dir, pull = 1, out = ac.input) {
  d.copy(dir).applyQuaternion(qi.copy(ac.quat).invert()); // body frame: x right, y up, z back
  const off = Math.acos(clamp(-d.z, -1, 1));
  right.set(1, 0, 0).applyQuaternion(ac.quat);
  const fine = 1 - clamp((off - 0.12) / 0.2, 0, 1); // 1 = nearly on: small corrections with wings near level
  const rollErr = Math.atan2(d.x, d.y);
  const coarseRoll = clamp(rollErr * 2.4, -1, 1), coarsePitch = Math.abs(rollErr) < 1.1 ? clamp(off * 3.5, 0, 1) : 0.12;
  const fineRoll = clamp(d.x * 9 + right.y * 1.2, -1, 1), finePitch = clamp(d.y * 9, -1, 1);
  out.roll = coarseRoll + (fineRoll - coarseRoll) * fine;
  out.pitch = (coarsePitch + (finePitch - coarsePitch) * fine) * pull;
  out.yaw = clamp(d.x * 5, -1, 1) * fine;
  return off;
}

// Assisted flying on keys, a thumb stick or a free pointer: sideways asks for a bank, up and down for a climb or dive angle, centred is straight and level.
// The bank is the one a level turn needs at a sensible share of the lift in hand; it is rolled on and off at a rate that settles without overshoot, and the angle of
// attack asked of the fly-by-wire is the one that carries the weight in that bank and bends the flight path to the asked angle. The fly-by-wire keeps the ball centred.
// (Steering at a point 50 degrees off the nose, as this used to do, rolled past the bank it needed, came back, and never settled: tests/feel.mjs.)
const FLY = { bank: 2.6, roll: 2.0, path: 1.1, share: 0.75, lead: 1.6 };
export function flyBank(ac, sx, climb, dt = 1 / 60, out = ac.input) {
  const s = ac.spec; upB.set(0, 1, 0).applyQuaternion(qi.copy(ac.quat).invert());                         // which way is up, in body axes: x toward the right wing, y through the canopy
  atmosphere(ac.pos.y, A); const V = Math.max(ac.vel.length(), 30), gpr = Math.max(0.5 * A.rho * V * V * s.S * s.claTot * machLift(ac.mach, s.jet) / (ac.mass * G), 0.01);
  const nAv = (ac.ias / s.vStall) ** 2, nT = clamp(FLY.share * nAv, 1, s.gMax * 0.9), bank = Math.atan2(-upB.x, upB.y), ahead = bank - ac.omega.z * (s.tauRoll * FLY.lead + 0.08), cb = Math.cos(clamp(ahead, -1.45, 1.45)) * (Math.abs(bank) > 1.571 ? -1 : 1);   // ahead: the bank it will have once the roll in hand has stopped. The roll is steered and the pull is sized to that, so neither arrives late   // nAv: the g the wing can make at this speed. nT: the g of a full-deflection turn
  const gam = Math.asin(clamp(ac.vel.y / V, -1, 1)), err = climb - gam, over = Math.abs(sx) > 0.2 ? Math.sign(sx) * clamp(-err * 1.2, -0.25, 0.6) : 0;   // over: in a turn the path is brought down by banking past the level-turn angle, and up by banking less, as a pilot would
  const cap = Math.min(1, FLY.roll / s.pMax); out.roll = clamp(FLY.bank * (clamp(sx, -1, 1) * Math.min(Math.acos(1 / nT), 1.4) + over - ahead) / s.pMax, -cap, cap);
  ac.flyI = clamp((ac.flyI || 0) + (Math.abs(err) < 0.06 ? err * 4 * dt : 0), -0.2, 0.2);   // flyI: the small standing error (flaps, stores, trim) is taken out slowly
  const n = cb > 0.17 ? clamp((Math.cos(gam) + clamp(V * FLY.path * err / G, -0.85, nT - 1)) / cb + ac.flyI, Math.max(0.15, Math.abs(sx) * 0.6 * nT * (1 - cb)), Math.max(1, Math.min(s.gMax, 0.92 * nAv))) : Math.abs(sx) > 0.2 ? nT * Math.abs(sx) : cb > 0 ? nT : 0.3;   // never pushed to negative g to come down, and a turn asked for is still a turn while the path is brought down. Past 80 degrees of bank no pull holds the height: roll back first. The whole pull is used there too: a fast aircraft's full turn sits right at 80 degrees, and with 60% of it a jet on keys took twice as long to come round as the one it chased
  const zero = s.aZero - ac.flaps * 0.07, hold = zero + upB.y / gpr, aim = zero + n / gpr;   // zero: where the wing carries nothing, with flaps down that much lower
  ac.aimA = aim; ac.aimT = 2; out.pitch = clamp((aim - hold) * gpr / s.gMax, -1, 1); out.yaw = 0;       // pitch: for the stick in the cockpit, what a hand would be doing
}

// The instructor behind mouse aim: puts the nose on a world direction and holds it there. Where steer() works the stick, this asks the
// fly-by-wire for the angle of attack and the sideslip that put the nose on the point now, and banks only as far as bringing the flight
// path round behind the nose needs. Small corrections are made with pitch and rudder; a point far off the nose is rolled toward, then pulled to.
const upB = new Vector3(), aimV = new Vector3();
export function aimAt(ac, dir, dt = 1 / 60, out = ac.input) {
  const s = ac.spec, o = ac.omega, R = ac.aimR ??= { prev: new Vector3().copy(dir), v: new Vector3() };
  aimV.copy(dir).sub(R.prev).divideScalar(dt); R.prev.copy(dir);                                         // how fast the point itself is being moved across the sky
  if (aimV.length() * dt > 0.012) aimV.set(0, 0, 0);                                                      // a flick to somewhere new is a new place to go, not a speed to keep up with
  R.v.lerp(aimV, Math.min(1, dt / AIM.tf));
  if (ac.onGround || (ac.realistic && s.power) || ac.ias < s.vStall * 0.7) { ac.aimA = null; return steer(ac, dir, 1, out); }   // on the wheels, with direct controls, or too slow to fly: plain stick
  d.copy(dir).applyQuaternion(qi.copy(ac.quat).invert());                                                 // the point in body axes: x right, y up, z back
  const off = Math.acos(clamp(-d.z, -1, 1)), lat = Math.hypot(d.x, d.y) || 1e-6, ex = off * d.x / lat, ey = off * d.y / lat;
  atmosphere(ac.pos.y, A); const V = Math.max(ac.vel.length(), 30), gpr = Math.max(0.5 * A.rho * V * V * s.S * s.claTot * machLift(ac.mach, s.jet) / (ac.mass * G), 0.01);
  upB.set(0, 1, 0).applyQuaternion(qi);                                                                   // which way is up, in body axes
  aimV.copy(R.v).applyQuaternion(qi); const wLim = s.gMax * G / V, ax = clamp(aimV.x, -wLim, wLim), ay = clamp(aimV.y, -wLim, wLim);   // the point's own motion: toward the right wing, and up over the canopy
  const hold = s.aZero + upB.y / gpr;                                                                     // the angle of attack that just carries the weight
  const qp = G * (ac.g - upB.y) / V, rp = -G * upB.x / V;                                                 // how fast the flight path is swinging: up over the canopy, and toward the right wing
  // Roll: the force that swings the flight path round behind the nose and keeps up with the point, plus what holds the aircraft up, should lie along the lift.
  // The sideways path error is taken where it will be once a roll-out is done, so the bank comes off before the path arrives, not after.
  const k = AIM.k * V, wMax = s.gMax * G;
  let Fx = clamp(k * (ex - ac.beta + AIM.tr * (ax - rp)) + V * ax, -wMax, wMax) + G * upB.x, Fy = clamp(k * (ey + ac.alpha - hold) + V * ay, -wMax, wMax) + G * upB.y;
  const PUSH = s.jet ? 0.45 : 0.75; if (off < PUSH && dir.y * V >= ac.vel.y) Fy = Math.max(Fy, 0.35 * G);                                     // a little below the nose: push, do not roll onto its back
  else if (off < PUSH) { const n = Math.hypot(upB.x, upB.y), u = (Fx * upB.x + Fy * upB.y) / n; if (u < 0.25 * G && n > 0.2 && upB.y > 0) {   // and below the flight path as well: push, whichever way the wings lie. Lift that points down pulls the other way in a bank, so a little to the side is a little bank away from it; only well to the side is worth rolling toward and pulling
    const r = (Fx * upB.y - Fy * upB.x) / n, w = clamp(2 * Math.abs(r) / Math.max(-u, 0.5 * G) - 1, 0, 1), R_ = r * (w + (1 - w) * clamp(4 * u / G, -1, 1)), U_ = Math.max(w * 0.25 * G + (1 - w) * Math.abs(u), 0.25 * G); Fx = (R_ * upB.y + U_ * upB.x) / n; Fy = (U_ * upB.y - R_ * upB.x) / n; } }
  out.roll = clamp(AIM.kr / s.tauRoll * Math.atan2(Fx, Fy) / s.pMax, -1, 1);
  // Pitch: the angle of attack that puts the nose on the point. While the path is still swinging up behind the nose that angle is shrinking,
  // and the fly-by-wire follows a moving target late, so it is asked for where the angle will be, not where it is.
  let aim = ac.alpha + ey - AIM.tg * (1.5 / s.wn) * (qp - ay) - AIM.tq * o.x;
  if (aim < hold && off > 0.5) aim = hold + (aim - hold) * 0.15;                                          // far below the nose: roll over and pull, do not bunt
  ac.aimA = aim; ac.aimT = 2; out.pitch = clamp((aim - hold) * gpr / s.gMax, -1, 1);                                   // pitch: for the stick in the cockpit, what a hand would be doing
  // Rudder: skid the nose the last few degrees, straight away; the bank brings the flight path round after it.
  const R0 = s.jet ? 0.15 : 0.1;
  out.yaw = (1 - ss(R0, R0 + 0.1, off)) * clamp((ex - ac.beta + (s.jet ? 1 : 1.3) * 1.5 / YAW.w * (ax - rp) + AIM.ty * o.y) / 0.14, -1, 1);
  return off;
}
export const YAW = { w: 4.5 };
export const AIM = { k: 0.6, tr: 0.6, kr: 0.35, tg: 1.3, tq: 0.04, ty: 0.25, tf: 0.25 };
