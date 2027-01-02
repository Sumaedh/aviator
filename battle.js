// Everything that fights: aircraft with AI pilots, guns, missiles, rockets, bombs, flares and ground units.
// No drawing here. Things worth seeing or hearing are pushed to battle.events for the front end.
import { Vector3, Quaternion } from 'three';
import { SPECS, Aircraft, steer, muzzle, stopped, G, clamp, airDensity, station } from './sim.js';
import { surface, terrainHeight, tilt, fresh, wet } from './terrain.js';
import { SKY, cloudAt, veil } from './cloud.js';

const MAXB = 3000;
export const GROUND = { // hp, hit radius (or half width, height and half depth of what stands there), and what it does
  truck: { hp: 25, r: 7 }, aaa: { hp: 45, r: 8, range: 2700 }, sam: { hp: 50, r: 9, range: 9000 }, bunker: { hp: 110, r: 13, box: [11, 7, 11] },
  fuel: { hp: 40, r: 11, box: [12, 17, 12] }, radar: { hp: 40, r: 9, box: [10, 20, 10] }, hangar: { hp: 140, r: 20, box: [46, 19, 32] }, tunnel: { hp: 300, r: 15, box: [15, 15, 9], armour: true }, ship: { hp: 520, r: 42, box: [12, 18, 78] }
};
const WILD = 2.5;   // how much wider flak scatters around a player in Assisted, whatever he flies with: he comes in straight
const LOOSE = 2;   // the same for a bomber's gunners: two turrets took a whole aircraft in five seconds from whoever sat close behind
const PLAIN = {};   // nobody in particular
export const SKILL = { rookie: { pull: 0.6, aim: 0.035, react: 1.4, burst: 0.5 }, veteran: { pull: 0.82, aim: 0.02, react: 0.7, burst: 0.8 }, ace: { pull: 1, aim: 0.011, react: 0.3, burst: 1.2 } };
const WEAPON = {
  aam: { accel: 290, burn: 2.6, life: 15, gLimit: 32, dmg: 150, fuse: 11 }, sam: { accel: 210, burn: 4.5, life: 20, gLimit: 22, dmg: 125, fuse: 13 },
  rocket: { accel: 190, burn: 1.5, life: 9, dmg: 95, splash: 24 }, bomb: { accel: 0, burn: 0, life: 40, dmg: 280, splash: 75 }
};

const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), e = new Vector3(), f = new Vector3(), qi = new Quaternion();
// How far a point is from a ground target: from its walls where it has any, otherwise from the middle of it.
const gap = (g, x, y, z) => g.box ? Math.hypot(Math.max(0, Math.abs(x - g.pos.x) - g.box[0]), Math.max(0, y - g.base - g.box[1]), Math.max(0, Math.abs(z - g.pos.z) - g.box[2])) : Math.max(0, Math.hypot(x - g.pos.x, y - g.pos.y, z - g.pos.z) - g.r);
/** Whether land stands between a gun or missile site and an aircraft. */
const hidden = (g, p) => { const n = Math.ceil(Math.hypot(p.x - g.x, p.z - g.z) / 100); for (let i = 1; i < n; i++) { const t = i / n; if (terrainHeight(g.x + (p.x - g.x) * t, g.z + (p.z - g.z) * t) > g.y + 8 + (p.y - g.y - 8) * t) return true; } return false; };
const rnd = (s = 1) => (Math.random() * 2 - 1) * s, ZERO = new Vector3();

// Where to point so that rounds fired now meet the target: bullets keep the shooter's velocity and drop with gravity.
const PAY = [110, 20], LATE = [{ n: 0.6, g: 0.52, wait: 0.9 }, { n: 0.7, g: 0.62, wait: 0.5 }, { n: 0.65, g: 0.57, wait: 0.7 }], OUT = [[null, 0.06], [null, 0.3], [0, 0.6], [0.4, 0.1], [-0.4, 0.1], [0.8, 0.15], [-0.8, 0.15], [0.5, 0.6], [-0.5, 0.6], [0, 1.1], [1.5, 0.3], [-1.5, 0.3]], upA = new Vector3();   // late(): the pull it counts on (share of what the wing can do, share of the limit), seconds until it bites; the ways out: how far round (null: the way he asks to go), how steeply
const REACH_M = 1500, CONE = 0.2, CARRY = 1.6, DRAW = 5, LAG = 0.1, NEAR = { rocket: 50, bomb: 90 }, HELP = 0.9;   // follow(): metres; radians round the solution where it takes hold; radians a second it is carried at most; how fast it is drawn in, a second
const REARM = 20, PAIR = 2, MORE = 0.4, ONE = 0.55;   // after his last missile a player waits this many seconds for two more, and after his last rocket and bomb for this share (MORE) of what he started with; ONE: the most a single missile takes from him (it used to be all of it, often from somebody he never saw)
const CALM = 20;   // seconds: after one missile at a player nobody sends the next for so long, from the air or the ground. Two aces used to keep one in the air all the time
const CLOSE = 1.3;   // seconds: a jet moves 30 m aside in this time
const RELOAD = 12, CATCH = 0.13, HOLD = 0.2, REACH = 0.35, FAR = 9000;   // seconds; radians off the nose where sight() takes hold and lets go; radians a second it follows
export function leadDirection(from, fromVel, to, toVel, muzzle, out) {
  let t = from.distanceTo(to) / muzzle;
  for (let i = 0; i < 3; i++) { out.copy(to).sub(from).addScaledVector(toVel, t).addScaledVector(fromVel, -t); out.y += 0.5 * G * t * t; t = out.length() / muzzle; }
  return out.normalize();
}

// When, within dt, does something at (x, y, z) from an aircraft's middle, moving at (vx, vy, vz) against it, meet one of the boxes the aircraft is made of (`boxes` in sim.js), each made larger by `grow`? -1: not at all. at_ is then where it strikes, in the aircraft's axes.
const WAYS = [[0, 1], [0.8, 1], [-0.8, 1], [1.6, 1], [-1.6, 1], [0, -0.3]], at_ = new Vector3(), way_ = new Vector3(), mine_ = new Vector3(), bend = (ac, out) => { out.set(0, ac.g * 9.81, 0).applyQuaternion(ac.quat); out.y -= 9.81; return out; };   // bend: how his path is bending now, m/s2
function strikes(ac, x, y, z, vx, vy, vz, dt, grow) {
  qi.copy(ac.quat).invert(); at_.set(x, y, z).applyQuaternion(qi); way_.set(vx, vy, vz).applyQuaternion(qi); let first = Infinity;
  for (const [mid, half] of ac.spec.boxes) { let t0 = 0, t1 = dt;
    for (let i = 0; i < 3 && t0 <= t1; i++) { const p = at_.getComponent(i) - mid[i], v = way_.getComponent(i) || 1e-9, r = half[i] + grow, m = -p / v, w = Math.abs(r / v); t0 = Math.max(t0, m - w); t1 = Math.min(t1, m + w); }
    if (t0 <= t1 && t0 < first) first = t0; }
  if (first === Infinity) return -1; at_.addScaledVector(way_, first); return first;
}

const FLAK = 0.6;   // Assisted: what guns and missiles on the ground do to the player. He has to come slowly and in a straight line to hit anything down there
export class Battle {
  constructor() { this.air = { x: 0, z: 0, gust: 0 }; this.env = { surface, wind: (pos, out, agl, fog) => this.wind(pos, out, agl, fog) }; this.b = { p: new Float32Array(MAXB * 3), v: new Float32Array(MAXB * 3), life: new Float32Array(MAXB), dmg: new Float32Array(MAXB), team: new Uint8Array(MAXB), owner: new Int16Array(MAXB), born: new Float32Array(MAXB), glow: new Uint8Array(MAXB) }; this.reset(); }
  reset() { this.air.x = this.air.z = this.air.gust = 0; this.aircraft = []; this.bench = []; this.ground = []; this.missiles = []; this.flares = []; this.events = []; this.nb = 0; this.time = 0; this.harm = 1; this.era = 'jet'; this.kills = [0, 0]; }

  // The air itself moves: a steady wind that slackens toward the ground, and rough air that is worst low down among the hills.
  // Four sizes of gust (from 2 km down to 85 m across) drift past, so a jet feels a quick chop and a propeller fighter a slow heave. main.js sets `air` for the weather.
  wind(pos, out, agl = 1000, fog = 0) {
    const W = this.air; if (!W.gust && !W.x && !W.z && !fog) return out.set(0, 0, 0);
    const t = this.time, x = pos.x, y = pos.y, z = pos.z, k = 0.45 + 0.55 * clamp(agl / 400, 0, 1), g = (W.gust * (1 + 1.6 * Math.exp(-Math.max(agl, 0) / 250)) + fog * 1.6) * 0.77;   // the air in a cloud is what heaped it up: it is never still
    return out.set(W.x * k + g * (Math.sin(0.0031 * x + 0.0017 * z + 0.37 * t) + 0.7 * Math.sin(0.0093 * z - 0.0051 * y + 0.91 * t + 1.3) + 0.6 * Math.sin(0.021 * x + 0.017 * y + 1.7 * t + 4.1) + 0.5 * Math.sin(0.071 * z + 0.043 * x + 2.9 * t + 0.7)),
      g * (0.8 * Math.sin(0.0027 * z - 0.0021 * x + 0.43 * t + 2.2) + 0.7 * Math.sin(0.0101 * x + 0.0047 * z + 1.03 * t + 0.4) + 0.7 * Math.sin(0.023 * z - 0.019 * x + 1.9 * t + 5.3) + 0.8 * Math.sin(0.067 * x - 0.052 * z + 3.3 * t + 3.6)),
      W.z * k + g * (Math.sin(0.0029 * x - 0.0023 * z + 0.31 * t + 4.0) + 0.7 * Math.sin(0.0087 * x + 0.0061 * y + 0.83 * t + 2.9) + 0.6 * Math.sin(0.019 * z + 0.022 * y + 1.5 * t + 1.1) + 0.5 * Math.sin(0.075 * x - 0.039 * z + 2.7 * t + 5.9)));
  }
  addAircraft(key, team, { skill = 'veteran', mode = 'fighter', name = '', player = false } = {}) {
    const ac = new Aircraft(SPECS[key], team);
    Object.assign(ac, { key, name, player, ai: { mode: player ? 'player' : mode, skill: SKILL[skill], target: null, think: Math.random(), avoid: 0, breakT: 0, breakDir: new Vector3(), lost: 0, mark: new Vector3(), markV: new Vector3(), lockT: 0, aamT: 3 + Math.random() * 6, flareT: 0, burstT: 0, run: 0, waypoint: null, leader: null, slot: 0, patrol: null },
      trigger: { gun: false, fire: false, flare: false }, weapon: SPECS[key].stores.aam ? 'aam' : 'rocket', gunAcc: 0, port: 0, fireT: 0, flareT: 0, target: null, lock: 0, threat: 0, kills: 0, smokeT: 0, veil: 0, veilTo: 0, fogTo: 0, peek: 0, ice: 0 });
    if (ac.spec.turrets) { ac.turrets = ac.spec.turrets.map((T, i) => ({ yaw: 0, up: 0, t: -i * 0.4, acc: 0, side: 1, T })); ac.engines = new Float32Array(ac.spec.engines.length); }   // engines: how much each has been hurt
    ac.idx = this.aircraft.push(ac) - 1;
    return ac;
  }
  /** Somebody who comes later: built (and drawn, out of sight) from the start, but in nobody's way until join(). */
  reserve(key, team, o) { const ac = this.addAircraft(key, team, o); this.aircraft.pop(); ac.idx = -1; ac.waiting = true; ac.pos.set(0, -9000, 0); this.bench.push(ac); return ac; }
  join(ac) { ac.waiting = false; ac.idx = this.aircraft.push(ac) - 1; }
  addGround(kind, team, x, z, opts = {}) {
    if (kind !== 'ship' && !opts.parent && !opts.set) { const size = kind === 'truck' || kind === 'aaa' ? 5 : 12, free = (px, pz) => terrainHeight(px, pz) > 3.5 && fresh(px, pz) > 20 && !this.ground.some(g => (g.pos.x - px) ** 2 + (g.pos.z - pz) ** 2 < size * size * 5); let least = free(x, z) ? tilt(x, z, size) : 1e9, bx = x, bz = z; for (let r = 15; r <= 150 && least > size * 0.16; r += 15) for (let a = 0; a < 6.28; a += 0.52) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, t = tilt(px, pz, size) + r / 60; if (t < least && free(px, pz)) { least = t; bx = px; bz = pz; } } x = bx; z = bz; }   // nobody builds on a slope: the most level spot close by
    const g = { kind, team, ...GROUND[kind], pos: new Vector3(x, 0, z), alive: true, t: Math.random() * 3, burst: 0, heading: 0, ...opts };
    g.maxHp = g.hp; g.base = Math.max(0, terrainHeight(x, z)); g.pos.y = g.base + (g.parent ? 12 : g.box ? g.box[1] * 0.4 : 2);
    this.ground.push(g); return g;
  }
  enemiesOf(team) { return this.aircraft.filter(x => x.alive && x.team !== team); }

  step(dt) {
    this.time += dt;
    for (const ac of this.aircraft) {
      if (ac.alive) { this.pilot(ac, dt); this.weapons(ac, dt); if (ac.turrets) this.gunners(ac, dt); }
      if (SKY.cover > 0) this.soak(ac, dt);
      const was = ac.alive; this.wash(ac); ac.step(dt, this.env);
      if (this.solid && !ac.crashed && !ac.remote) this.solid.touch(ac, dt);                                // buildings, trees, masts, ships, vehicles (solid.js)
      if (was && !ac.alive) this.killed(ac, null, ac.crashWhy || 'crashed');
      if (!ac.alive && ac.crashed && !ac.wreckDone) { ac.wreckDone = true; this.events.push({ type: 'explosion', wreck: ac, pos: ac.pos.clone(), size: 26 * Math.sqrt(ac.spec.scale || 1), water: ac.crashed === 'water', ground: ac.crashed !== 'water' && ac.pos.y - Math.max(0, terrainHeight(ac.pos.x, ac.pos.z)) < 9 }); }
    }
    this.midair(dt);
    this.stepBullets(dt); this.stepMissiles(dt); this.stepGround(dt);
    for (let i = this.flares.length - 1; i >= 0; i--) { const fl = this.flares[i]; fl.life -= dt; fl.age += dt; fl.vel.y -= 6 * dt; fl.vel.multiplyScalar(1 - 1.5 * dt); fl.pos.addScaledVector(fl.vel, dt); if (fl.life <= 0) this.flares.splice(i, 1); }
  }

  /** The wake of whoever flew here: two whirls of air a little less than his span apart, sinking behind him, as strong as the lift he made. Inside them the air goes down, outside it comes up, and one wing in each rolls an aircraft over. */
  wash(ac) {
    ac.airUp = ac.airRoll = 0; if (!ac.alive || ac.remote || ac.onGround) return; let L = 0, R = 0; const half = ac.spec.b * 0.35;
    for (const o of this.aircraft) {
      if (o === ac || !o.alive || o.onGround || o.waiting || (o.pos.x - ac.pos.x) ** 2 + (o.pos.z - ac.pos.z) ** 2 > 1.4e6) continue; const V = o.vel.length(), b0 = o.spec.b * 0.785; if (V < 40) continue;
      const back = a.copy(ac.pos).sub(o.pos).dot(o.vel) / -V; if (back < o.spec.b || back > 1200) continue; const t = back / V, S = o.mass * G * clamp(o.g, -3, 9) / (airDensity(o.pos.y) * V * b0) / 6.2832;   // S: circulation over two pi
      a.addScaledVector(o.vel, t).addScaledVector(b.copy(o.omega).applyQuaternion(o.quat).cross(o.vel), -0.5 * t * t);                                                // from where he was then, his turn counted in
      const x = a.dot(c.set(1, 0, 0).applyQuaternion(o.quat)), y = a.dot(d.set(0, 1, 0).applyQuaternion(o.quat)) + S / b0 * t; if (x * x + y * y > 9 * b0 * b0) continue;
      e.set(1, 0, 0).applyQuaternion(ac.quat); f.set(0, 1, 0).applyQuaternion(ac.quat); const ex = e.dot(c), ey = e.dot(d), ux = f.dot(c), uy = f.dot(d), core = (0.05 * b0 + 0.01 * back) ** 2;
      for (const w of [-half, half]) { let u = 0; for (const k of [-1, 1]) { const px = x + ex * w - k * b0 / 2, py = y + ey * w, r = k * S / (px * px + py * py + core); u += r * (px * uy - py * ux); } if (w < 0) L += u; else R += u; }
    }
    const k = ac.realistic ? 0.5 : 0.25; if (L || R) { ac.airUp = clamp((L + R) * k, -12, 12); ac.airRoll = clamp((R - L) / half * k, -1.5, 1.5); }   // half of it for whoever does not fly Realistic
  }
  /** A round or a splinter struck `ac` at v (from his middle, world axes): which wing it tears (torn: -1 left to 1 right; sim.js takes the lift away, as far as he is damaged). */
  tear(ac, v, n) { ac.torn = clamp(ac.torn + clamp(v.dot(way_.set(1, 0, 0).applyQuaternion(ac.quat)) / ac.spec.radius * 2, -1, 1) * n / ac.spec.hp * 1.5, -1, 1); }
  /** What cloud does to an aircraft. fog: how thick it is where it flies. veil: how much of its target is hidden. ice: grows in cloud and goes again outside in a third of the time; past half it robs the wings (rime, sim.js), so nobody can stay in there. */
  soak(ac, dt) {
    if ((ac.peek -= dt) <= 0) { ac.peek = 0.1 + Math.random() * 0.05; ac.fogTo = cloudAt(ac.pos.x, ac.pos.y, ac.pos.z); ac.veilTo = ac.target && ac.target.alive ? veil(ac.pos, ac.target.pos) : 0; }
    const k = Math.min(1, dt * 7); ac.fog += (ac.fogTo - ac.fog) * k; ac.veil += (ac.veilTo - ac.veil) * k; if (ac.spec.bomber) return;   // a bomber's wings are heated
    ac.ice = clamp(ac.ice + (ac.fog > 0.25 ? SKY.cold * dt / 15 : -dt / 5), 0, 1); const r = clamp((ac.ice - 0.5) / 0.5, 0, 1); ac.rime = r * r * (3 - 2 * r);
  }
  /** The nearest cloud ahead that someone could turn into, or the nearest clear air, as a direction in `out`. */
  shelter(ac, out, clear) { ac.forward(e); for (const far of [600, 1200]) for (const [side, up] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.4], [0, -0.4], [0.5, 0.35], [-0.5, 0.35]]) { out.set(e.x - e.z * side, e.y + up, e.z + e.x * side).normalize(); const t = cloudAt(ac.pos.x + out.x * far, ac.pos.y + out.y * far, ac.pos.z + out.z * far); if (clear ? t < 0.05 : t > 0.45) return true; } return false; }

  // Two aircraft in the same place destroy each other. Pilots of one side who are not the player keep clear of each other by themselves.
  midair(dt) { const A = this.aircraft; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const p = A[i], q = A[j]; if (!p.alive || !q.alive || (p.remote && q.remote) || (p.team === q.team && !p.player && !q.player)) continue;
    a.copy(q.pos).sub(p.pos); if (a.lengthSq() > 4e4) continue; b.copy(q.vel).sub(p.vel); const t = clamp(-a.dot(b) / Math.max(b.lengthSq(), 1), -dt, 0), R = (p.spec.radius + q.spec.radius) * 0.42; if (p.spec.boxes || q.spec.boxes) { const k = p.spec.boxes ? 1 : -1, big = k > 0 ? p : q; a.addScaledVector(b, -dt).multiplyScalar(k); b.multiplyScalar(k); if (strikes(big, a.x, a.y, a.z, b.x, b.y, b.z, dt, (k > 0 ? q : p).spec.radius * 0.35) < 0) continue; }
    else if (a.addScaledVector(b, t).lengthSq() > R * R) continue;
    for (const x of [p, q]) if (!x.remote) { x.hp = 0; x.alive = false; x.crashWhy = 'mid-air collision'; this.killed(x, null, x.crashWhy); } } }
  killed(ac, by, how) {
    this.kills[ac.team ? 0 : 1]++; ac.downedBy = by;
    if (by) by.kills++;
    this.events.push({ type: 'kill', victim: ac, by, how });
    this.events.push({ type: 'explosion', pos: ac.pos.clone(), vel: ac.vel.clone(), size: 14 * Math.sqrt(ac.spec.scale || 1) });
  }
  // Online, each player's own machine decides what their weapons hit: a remote player's shots only draw sparks here, and hits on a remote player are sent to them.
  hurt(ac, n, by, how) { n *= this.harm * (ac.tough || 1); if (!by && ac.player && ac.assist && !this.net && (how === 'guns' || how === 'missile')) n *= FLAK; if (by && by.player && ac.alive) this.events.push({ type: 'mark' });   // the player's own rounds and missiles tell
    if (ac.ace && by?.player && ac.alive && !ac.told) { ac.told = true; this.events.push({ type: 'taunt', ac, what: 'hurt' }); } if (ac.player && by?.ace && !by.gloat) { by.gloat = true; this.events.push({ type: 'taunt', ac: by, what: 'hit' }); }
    if (ac.spared && !(ac.yields && by?.player)) n = Math.min(n, Math.max(0, ac.hp - ac.spec.hp * 0.25));   /* `yields`: he has given up, and only the player can finish him (chapter 10) */ if (this.net) { if (by && by.remote) return; if (ac.remote) { if (by && (by.player || by.bot)) this.net.hit(ac, n, how, by); return; } }
    const was = ac.alive; if (ac.damage(n) && was) this.killed(ac, by, how); else if (ac.player) this.events.push({ type: 'hit', pos: ac.pos, by, how, n }); }

  /** An engine of a bomber is hurt: the one within `reach` of at_. One that has had enough stops and burns. */
  engine(ac, n, reach) { let best = -1; ac.spec.engines.forEach(([x, y, z], i) => { const r = Math.hypot(at_.x - x, (at_.y - y) * 0.8, (at_.z - z) * 0.5); if (r < reach) { reach = r; best = i; } }); if (best < 0) return;
    if (stopped(ac, best)) return; ac.engines[best] += n; if (stopped(ac, best)) { ac.dead = (ac.dead || 0) + 1; this.events.push({ type: 'engine', ac, i: best }); } }

  // ------------------------------------------------------------------ weapons
  // A bomber's turrets. Each has a gunner, who takes the nearest enemy the guns can be turned on, swings them onto where it is going to be (never quite steadily) and fires in bursts.
  gunners(ac, dt) {
    const g = ac.spec.gun;
    for (let k = 0; k < ac.turrets.length; k++) { const S = ac.turrets[k], T = S.T, F = T.field; let yaw = 0, up = 0, near = g.reach, who = null;
      muzzle(T, S, S.side, a, d); a.applyQuaternion(ac.quat).add(ac.pos); qi.copy(ac.quat).invert();
      if (!ac.ai.noGuns) for (const o of this.aircraft) { if (!o.alive || o.team === ac.team) continue; const r = o.pos.distanceTo(a); if (r > near || (r > 180 && ac.fog + o.fog > 0.9)) continue;
        leadDirection(a, ac.vel, o.pos, o.vel, g.speed, b).applyQuaternion(qi); const y = T.aft ? Math.atan2(b.x, b.z) : Math.atan2(-b.x, -b.z), u = Math.asin(clamp(b.y, -1, 1)); if (Math.abs(y) > F[0] || u < F[1] || u > F[2]) continue; near = r; yaw = y; up = u; who = o; }
      const seen = near < g.reach, w = this.time + k * 2.1 + ac.idx; if (seen) { yaw += 0.024 * Math.sin(w * 1.7); up += 0.02 * Math.sin(w * 2.3); }
      let dy = yaw - S.yaw; if (F[0] > 3) dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const du = up - S.up, turn = 1.6 * dt; S.yaw += clamp(dy, -turn, turn); S.up += clamp(du, -turn, turn);
      S.t -= dt; if (!seen) continue; if (S.t < -0.9) S.t = 1.3; if (S.t <= 0 || Math.abs(dy) + Math.abs(du) > 0.06 || (S.acc += g.rate * dt) < 1) continue;
      S.acc -= 1; S.side = -S.side; muzzle(T, S, S.side, a, d); this.shoot(ac, a.applyQuaternion(ac.quat).add(ac.pos), d.applyQuaternion(ac.quat), who.player && who.assist && !this.net ? g.loose ||= { ...g, spread: g.spread * LOOSE } : g, ac.idx); this.events.push({ type: 'gun', ac, n: 1, turret: S }); }
  }
  weapons(ac, dt) {
    const s = ac.spec, tr = ac.trigger;
    ac.fireT -= dt; ac.flareT -= dt; if (ac.chaff > 0 && (ac.chaff -= dt) <= 0 && !ac.flares) { ac.flares = Math.min(8, s.flares); this.events.push({ type: 'armed', what: 'flares' }); } if (ac.reload > 0 && (ac.reload -= dt) <= 0 && !ac.ammo) { ac.ammo = Math.round(s.gun.ammo * 0.35); this.events.push({ type: 'loaded' }); } if (ac.rearm > 0 && (ac.rearm -= dt) <= 0 && !ac.stores.aam) { ac.stores.aam = PAIR; this.events.push({ type: 'armed', what: 'aam' }); }
    if (ac.rack > 0 && (ac.rack -= dt) <= 0) { const S = s.stores; ac.stores.rocket = Math.ceil(S.rocket * MORE); ac.stores.bomb = Math.ceil(S.bomb * MORE); this.events.push({ type: 'armed', what: 'rocket' }); }   // the player's guns come back: without this a long fight could be neither won nor lost
    if (tr.gun && ac.ammo > 0) {
      ac.gunAcc += s.gun.rate * dt; let n = 0;
      while (ac.gunAcc >= 1 && ac.ammo > 0) { ac.gunAcc -= 1; ac.ammo--; n++; const p = s.gun.ports[ac.port++ % s.gun.ports.length]; this.gunLine(ac, b); a.set(p[0], p[1], p[2]).multiplyScalar(s.scale || 1).applyQuaternion(ac.quat); if (ac.player) b.multiplyScalar(clamp(ac.target?.alive && ac.target.spec ? ac.target.pos.distanceTo(ac.pos) : 350, 200, 800)).sub(a).normalize(); this.shoot(ac, a.add(ac.pos), b, s.gun, ac.idx); }   // the player's guns cross where the target is: side by side they passed it left and right
      if (n) this.events.push({ type: 'gun', ac, n }); if (!ac.ammo && ac.player && !ac.realistic) { ac.reload = RELOAD; this.events.push({ type: 'empty', secs: RELOAD }); }
    } else ac.gunAcc = Math.min(ac.gunAcc, 1);
    // Missile lock: hold the target inside the seeker cone.
    const t = ac.target;
    if (ac.weapon === 'aam' && ac.stores.aam > 0 && t && t.alive && t.spec) {
      c.copy(t.pos).sub(ac.pos); const range = c.length(), off = Math.acos(clamp(c.dot(ac.forward(b)) / range, -1, 1));
      const heat = clamp(0.45 + 0.55 * c.dot(t.forward(d)) / range + 0.4 * (t.ab || 0), 0.35, 1.3);                       // a heat seeker sees a tailpipe from far off, a nose from close in, an afterburner from anywhere
      const help = ac.player && ac.assist, past = help && range < 1.4 * b.copy(ac.vel).sub(t.vel).dot(c) / range;   // head-on and close: he is past before the missile can turn (23 of 27 such shots missed)
      const clear = 1 - ac.veil;                                                                                            // and none of it through cloud: a thin one makes it slow, a thick one blind
      ac.heat = heat; ac.past = past; ac.lock = off < 0.36 && clear > 0.3 && range < 7500 * heat * (0.3 + 0.7 * clear) && range > 300 ? Math.min(past ? 0.9 : 1, ac.lock + dt * heat * clear / (help ? 0.9 : 1.4) * (ac.seek || 1)) : Math.max(0, ac.lock - dt * (clear > 0.3 ? 2 : 1.2));
    } else { ac.lock = 0; ac.past = false; }
    if (tr.fire && ac.fireT <= 0 && ac.player && ac.assist && ac.weapon === 'aam' && ac.stores.aam > 0 && ac.lock < 1 && !ac.onGround && !this.net) { ac.fireT = 0.3; this.events.push({ type: 'nolock', past: ac.past, veil: ac.veil > 0.6, ground: !!ac.target && !ac.target.spec }); }   // a missile without a lock is a missile thrown away
    else if (tr.fire && ac.fireT <= 0 && ac.stores[ac.weapon] > 0 && !ac.onGround) {
      const w = ac.weapon; ac.stores[w]--; if (w === 'aam' && !ac.stores.aam && ac.player && !ac.realistic) { ac.rearm = REARM; this.events.push({ type: 'spent', secs: REARM }); } if (w !== 'aam' && ac.player && !ac.realistic && !this.net && !(ac.stores.rocket > 0) && !(ac.stores.bomb > 0)) { ac.rack = REARM; this.events.push({ type: 'spent', what: w, secs: REARM }); } ac.fireT = w === 'aam' ? 0.9 : w === 'rocket' ? 0.14 : 0.45;
      const at = station(s, w, ac.stores[w]), m = { kind: w, team: ac.team, owner: ac, pos: a.set(at[0], at[1], at[2] - (w === 'rocket' && s.jet ? 0.8 : 0)).applyQuaternion(ac.quat).add(ac.pos).clone(), vel: ac.vel.clone(), target: w === 'aam' && ac.lock >= 1 ? t : null, life: WEAPON[w].life, burn: WEAPON[w].burn, alive: true, age: 0, quat: ac.quat.clone() };
      if (w === 'rocket') m.vel.addScaledVector(ac.forward(b), 25);                                         // rockets leave their tubes and missiles their rails under power; a bomb is pushed off its rack
      else if (w === 'bomb') m.vel.addScaledVector(a.set(0, -1, 0).applyQuaternion(ac.quat), 4);
      if (ac.player && ac.assist && w !== 'aam') { let secs = this.fall(m, e); const g = this.under(e, w, ac.team, secs), k = w === 'rocket' ? 0.45 : 1;   // Assisted: what would have struck the ground beside a target goes the rest of the way. k: a rocket's motor multiplies whatever it leaves with
        if (g) for (let i = 0, x = g.pos.x + d.x, z = g.pos.z + d.z; i < 3; i++) { m.vel.x += (x - e.x) / secs * k; m.vel.z += (z - e.z) / secs * k; secs = this.fall(m, e); } }
      this.missiles.push(m); this.events.push({ type: 'launch', kind: w, ac, pos: m.pos, to: m.target });
      if (m.target && m.target.player) this.events.push({ type: 'warn' });
    }
    if (tr.flare && ac.flareT <= 0 && ac.flares > 0) {
      ac.flareT = 0.2; let fl;                                                                              // a dispenser on each side fires at once: the pair goes out and down from the aircraft, then drag takes them back along its wake
      for (const side of [-1, 1]) { if (ac.flares <= 0) break; ac.flares--; fl = { pos: a.set(side * 1.2, -0.6, 2).applyQuaternion(ac.quat).add(ac.pos).clone(), vel: a.set(side * (20 + rnd(5)), -15 + rnd(4), 4 + rnd(4)).applyQuaternion(ac.quat).add(ac.vel).clone(), life: 4.4 + rnd(0.5), age: 0, owner: ac }; this.flares.push(fl); }
      this.events.push({ type: 'flare', ac }); if (!ac.flares && ac.player && !ac.realistic && !this.net) { ac.chaff = REARM; this.events.push({ type: 'spent', what: 'flare', secs: REARM }); }   // like missiles: a few more after a while
      for (const m of this.missiles) if (m.alive && m.target === ac && Math.random() < (ac.ez && !this.net ? 0.6 : ac.ab > 0.5 ? 0.22 : 0.4) * (m.owner.player && m.owner.assist ? 0.3 : 1)) m.target = fl;   // decoyed. Yours in Assisted less often: a pilot let go three pairs for each missile, and three in four of yours went after a flare
    }
  }
  /** Online: a missile somebody else's machine has fired (`ac`: their aircraft here). It flies, can be seen and shaken off, and does no harm: whether it hits is theirs to say. */
  incoming(ac, t) { this.missiles.push({ kind: 'aam', team: ac.team, owner: ac, pos: ac.pos.clone().addScaledVector(ac.forward(a), 4), vel: ac.vel.clone(), target: t, life: WEAPON.aam.life, burn: WEAPON.aam.burn, alive: true, age: 0, quat: ac.quat.clone() }); this.events.push({ type: 'launch', kind: 'aam', ac, pos: this.missiles.at(-1).pos }); }
  /** Where a rocket or a bomb (`m`: kind, pos, vel, burn) comes down if nothing guides it: the same steps as stepMissiles(), ten a second. Seconds until then. */
  fall(m, out) { const W = WEAPON[m.kind], v = a.copy(m.vel), q = 0.1; out.copy(m.pos); let t = 0, burn = m.burn ?? W.burn;
    for (; t < 30; t += q) { const sp = Math.max(1, v.length()), on = Math.min(q, Math.max(0, burn)); burn -= q; v.multiplyScalar(1 + (on * W.accel / sp) - (m.kind === 'bomb' ? 0.00002 : 0.00007) * sp * airDensity(out.y) / 1.225 * q); v.y -= G * q; out.addScaledVector(v, q); const in_ = Math.max(0, terrainHeight(out.x, out.z)) - out.y; if (in_ > 0) { const back = Math.min(q, in_ / Math.max(1, -v.y)); out.addScaledVector(v, -back); return Math.max(0.2, t + q - back); } } return t; }
  /** The enemy a round that comes down at `q` in `secs` seconds is meant for (NEAR: metres); `d` is how far he will have driven by then. */
  under(q, kind, team, secs) { let best = null, near = NEAR[kind]; for (const g of this.ground) { if (!g.alive || g.team === team || g.quiet || g.parent) continue; const to = g.kind === 'truck' && g.path?.[g.leg || 0]; c.set(0, 0, 0); if (to) { c.set(to[0] - g.pos.x, 0, to[1] - g.pos.z); const l = c.length(); c.multiplyScalar(Math.min(1, 11 * secs / Math.max(1, l))); } const r = Math.hypot(g.pos.x + c.x - q.x, g.pos.z + c.z - q.z); if (r < near) { near = r; best = g; d.copy(c); } } return best; }
  /** Where to point the guns to hit the chosen aircraft, its turn counted in: half a second of 2 g is a wingspan. `out`: a direction from `ac`. */
  solve(ac, out) { const t = ac.target, r = t.pos.distanceTo(ac.pos), s = r / ac.spec.gun.speed; leadDirection(ac.pos, ac.vel, t.pos, t.vel, ac.spec.gun.speed, out); if (!t.omega || !t.alive) return out; way_.copy(t.omega).applyQuaternion(t.quat).cross(t.vel).clampLength(0, 60); return out.multiplyScalar(r).addScaledVector(way_, 0.5 * s * s).normalize(); }
  /** Assisted: wheels left down after takeoff come up by themselves, a quarter of a minute into a climb or at any speed nobody lands at: with them down there is no help, neither with aiming nor near the ground. */
  forgot(p, landing) { return p.assist && p.gearDown && !landing && p.airTime > 15 && p.agl > 60 && (p.ias > p.spec.vStall * 2.2 || (p.airTime < 16 && p.vel.y > 0 && p.input.throttle > 0.7)); }
  // Where the player's rounds go. Assisted: if the nose is within `aimHelp` radians of the firing solution on the chosen target, the guns are
  // laid on the solution (as a gunsight that moves the barrels would). Otherwise, and for everyone else, straight down the nose.
  gunLine(ac, out) {
    ac.forward(out); const t = ac.target; let help = ac.aimHelp || (t && t.spec && t.spec.boxes && !ac.player ? 0.02 : 0);   // other pilots spread their fire over the whole of a bomber
    if (!help || !t || !t.alive || !t.spec || ac.veil > 0.8) return out;
    const range = t.pos.distanceTo(ac.pos); if (range > 1500) return out;
    this.solve(ac, e); const off = Math.acos(clamp(e.dot(out), -1, 1)); if (ac.aimHelp) help += t.spec.radius * HELP / range;   // the cone is as wide as he looks: close by a few degrees are less than his wing
    return off < help ? out.lerp(e, off < help * 0.6 ? 1 : (help - off) / (help * 0.4)).normalize() : out;
  }
  /** Assisted, mouse: a hand cannot keep a point on something that crosses the sky, it is always a third of a second late. Once the point (`aim`: yaw, pitch) is near the firing solution on the chosen aircraft it is carried along with it,
   *  and drawn the last bit onto it unless the hand is leading it away; what is left to the hand is the difference. Near the edge of the cone it takes hold softly, and a push breaks it. */
  follow(ac, aim, dt) {
    const t = ac.target, C = ac.carry ??= { t: null, yaw: 0, pitch: 0, ay: 0, ap: 0, ly: 0, lp: 0, vy: 0, vp: 0 }, y0 = aim.yaw, p0 = aim.pitch, r = t?.alive && t.spec && t.team !== ac.team && !ac.onGround && !ac.gearDown && !(ac.veil > 0.8) ? t.pos.distanceTo(ac.pos) : 1e9; if (r > REACH_M) { C.t = null; C.ly = C.lp = C.vy = C.vp = 0; return 0; }
    this.solve(ac, e); const yaw = Math.atan2(e.x, -e.z), pitch = Math.asin(clamp(e.y, -1, 1)), turn = x => Math.atan2(Math.sin(x), Math.cos(x)), flat = Math.cos(pitch);
    const oy = turn(yaw - aim.yaw) * flat, op = pitch - aim.pitch, off = Math.hypot(oy, op), wide = t.spec.radius / r, k = clamp((CONE + wide * 2 - off) / CONE * 1.6, 0, 1) * clamp((REACH_M - r) / 200, 0, 1) * clamp((r / Math.max(1, way_.copy(ac.vel).sub(t.vel).dot(e)) - 0.7) * 2, 0, 1);   // the last: nobody is carried into him
    if (C.t === t && k > 0) { const m = CARRY * dt, my = turn(aim.yaw - C.ay) * flat, mp = aim.pitch - C.ap, hand = Math.hypot(my, mp) / dt, away = (my * oy + mp * op) < 0 ? hand : 0, pull = k * DRAW * dt * clamp(1 - away / 0.25, 0, 1);
      aim.yaw += (clamp(turn(yaw - C.yaw), -m, m) * k) + turn(yaw - aim.yaw) * pull; aim.pitch = clamp(aim.pitch + clamp(pitch - C.pitch, -m, m) * k + op * pull, -1.5, 1.5); }
    const soft = C.t === t && k > 0 ? Math.min(1, 4 * dt) : 1, L = LAG * k / dt; C.ly += ((C.t === t ? clamp(turn(yaw - C.yaw) * L, -0.06, 0.06) : 0) - C.ly) * soft; C.lp += ((C.t === t ? clamp((pitch - C.pitch) * L, -0.06, 0.06) : 0) - C.lp) * soft;
    C.t = t; C.yaw = yaw; C.pitch = pitch; C.ay = aim.yaw; C.ap = aim.pitch; C.vy = (aim.yaw - y0) / dt; C.vp = (aim.pitch - p0) / dt; return k;   // vy, vp: how fast it is carried, for the frames drawn between two steps
  }
  /** Where the nose is sent for the point `aim` to be met: as far ahead of it as the nose trails behind something that moves evenly (LAG seconds of its own turning). */
  led(ac, aim, out) { const C = ac.carry, p = aim.pitch + (C?.lp || 0); let y = aim.yaw + (C?.ly || 0);
    if (ac.assist) {   // far round to the side and not far above or below: turned onto level, a quarter turn ahead at a time. The shortest way there leads upside down through the bottom (and costs up to 2000 m)
      const v = ac.vel, h = Math.atan2(v.x, -v.z); let d = Math.atan2(Math.sin(y - h), Math.cos(y - h)); const steep = Math.max(Math.abs(p), Math.abs(Math.asin(clamp(v.y / Math.max(1, v.length()), -1, 1)))), most = Math.PI * (0.45 + 0.55 * clamp((steep - 0.6) / 0.4, 0, 1));
      if (Math.abs(d) < 2.6) ac.round = Math.sign(d); else if (ac.round) d = ac.round * Math.abs(d); if (Math.abs(d) > most) y = h + Math.sign(d) * most; }   // almost straight behind he goes on the way he has begun
    return out.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)); }
  /** Assisted: whoever is in front of the guns is the one being fought. The chosen enemy more than 25 degrees off the nose and another within gun range close to it: that one is chosen, after a third of a second. */
  front(ac, dt) {
    const t = ac.target; ac.forward(f); if (t?.alive && (!t.spec || e.copy(t.pos).sub(ac.pos).normalize().dot(f) > 0.9)) { ac.frontT = 0; return; }
    let best = null, near = 0.17; for (const o of this.aircraft) { if (!o.alive || o.team === ac.team || o.waiting || o.pos.distanceTo(ac.pos) > REACH_M) continue; const off = e.copy(o.pos).sub(ac.pos).angleTo(f); if (off < near) { near = off; best = o; } }
    if (!best) { ac.frontT = 0; return; } if ((ac.frontT = (ac.frontT || 0) + dt) > 0.3) { ac.frontT = 0; ac.target = best; ac.lock = 0; }
  }
  /** Assisted on keys, a gamepad, a thumb or a free pointer: once the nose is within seven degrees of the firing solution on the chosen aircraft, `out` is where to point to keep it there, and the guns can be brought on
   *  without a mouse. sx, climb: what the stick asks for (right, up). Pushed on past the solution for half a second it lets go; so it does when the target turns faster than it follows (REACH) and near the ground. Beyond gun range it holds only with the stick let go. */
  sight(ac, sx, climb, dt, out) {
    const t = ac.target, S = ac.sightD ??= new Vector3(); ac.forward(f);
    if (!t?.alive || !t.spec || t.team === ac.team || ac.onGround || ac.gearDown || ac.veil > 0.8 || ac.agl < 150) return ac.sighted = false;
    const r = t.pos.distanceTo(ac.pos);
    if (r > 1300) {   // on the way to him: with the stick let go the nose stays on him, where it used to go level and fell below him; any touch of the stick has it back at once
      if (r > FAR || Math.abs(sx) + Math.abs(climb) > 0.05 || ac.agl < 300 || ac.ias < ac.spec.vStall * 1.5) return ac.sighted = false; leadDirection(ac.pos, ac.vel, t.pos, t.vel, ac.spec.gun.speed, e); if (e.angleTo(f) > (ac.sighted ? HOLD : CATCH) || Math.abs(e.y) > 0.35) return ac.sighted = false;
      S.copy(e); ac.pastT = 0; ac.sighted = true; return out.copy(e) && true; }
    const wide = (t.spec.radius || 8) / r;   // close behind something big a few degrees are less than its wing
    this.solve(ac, e); if (e.angleTo(f) > (ac.sighted ? HOLD + wide * 2 : CATCH + wide) || (!t.spec.bomber && t.forward(d).dot(e) < -0.35)) return ac.sighted = false;   // not head-on at a fighter: that pass would be a gift. A bomber met from ahead is the best pass there is
    const dy = Math.atan2(e.x, -e.z) - Math.atan2(f.x, -f.z), side = Math.atan2(Math.sin(dy), Math.cos(dy)), up = Math.asin(e.y) - Math.asin(f.y), past = (Math.abs(sx) > 0.3 && side * Math.sign(sx) < 0.02) || (Math.abs(climb) > 0.3 && up * Math.sign(climb) < 0.02);
    ac.pastT = past ? (ac.pastT || 0) + dt : 0; if (ac.pastT > 0.5) return ac.sighted = false; if (!ac.sighted) S.copy(e);   // straight onto him: led there at a steady rate the nose arrived still turning and went 15 degrees past
    const off = Math.acos(clamp(S.dot(e), -1, 1)), k = off < 1e-4 ? 1 : Math.min(1, REACH * dt / off); S.lerp(e, k).normalize(); ac.sighted = true; return out.copy(S) && true;
  }
  /** Assisted: a hard turn after an enemy near by is flown with the throttle closed while the aircraft is faster than it turns best (at 370 m/s a jet turns 11 degrees a second, at 240 m/s 16). `ask`: how far to the side he wants to go, radians. His throttle setting is left alone. */
  tight(ac, ask) { const t = ac.target, k = 1.05; if (ask < 0.6 || ac.onGround || !t?.alive || ac.ias < ac.spec.vStall * Math.sqrt(ac.spec.gMax) * k) return; a.copy(t.pos).sub(ac.pos); const r = a.length(); if (r < 6000 && a.dot(ac.forward(b)) < r * 0.85) ac.idle = true; }
  /** Assisted: about to fly into somebody (CLOSE seconds, as the two are going now)? Then `out` is where to point to pass beside him, on the side he is already passing. Over as soon as the two will miss. */
  swerve(ac, out) {
    if (ac.onGround || ac.gearDown || !ac.alive) return false; let soon = CLOSE, who = null;
    for (const o of this.aircraft) { if (o === ac || !o.alive || o.waiting) continue; a.copy(o.pos).sub(ac.pos); if (a.lengthSq() > 1.5e6) continue; b.copy(o.vel).sub(ac.vel); const v2 = b.lengthSq(), t = -a.dot(b) / Math.max(v2, 1); if (v2 < 150 || t <= 0 || t > soon) continue;
      const R = (ac.spec.radius + o.spec.radius) * 0.6 + (ac.swerving ? 20 : 14); bend(ac, mine_); if (a.addScaledVector(b, t).addScaledVector(bend(o, f).sub(mine_), t * t / 2).lengthSq() < R * R) { soon = t; who = o; } }   // as both are turning now
    if (!who) return ac.swerving = false; if (!ac.swerving) this.around(ac, who, soon, ac.away ??= new Vector3()); ac.swerving = who; out.copy(ac.away); return true;
  }
  /** Of the ways to pull (straight on, a roll to either side first, or a push), the one that passes `who` at the greatest distance: rolling takes time, so the best is mostly more of what he is already doing. */
  around(ac, who, soon, out) {
    const w = ac.spec.pMax * 0.75, n = Math.min(ac.spec.gMax, (ac.ias / ac.spec.vStall) ** 2) * 9; let best = -1; c.set(1, 0, 0).applyQuaternion(ac.quat); d.set(0, 1, 0).applyQuaternion(ac.quat); bend(who, f); f.y += 9.81;
    for (const [roll, k] of WAYS) { let x = ac.pos.x - who.pos.x, y = ac.pos.y - who.pos.y, z = ac.pos.z - who.pos.z, vx = ac.vel.x - who.vel.x, vy = ac.vel.y - who.vel.y, vz = ac.vel.z - who.vel.z, g = ac.g * 9.81, near = 1e12;
      for (let t = 0; t < soon + 0.4; t += 0.05) { const at = Math.sign(roll) * Math.min(Math.abs(roll), w * Math.max(0, t - 0.12)), s = Math.sin(at), q = Math.cos(at); g += (n * k - g) * 0.2; vx += ((d.x * q + c.x * s) * g - f.x) * 0.05; vy += ((d.y * q + c.y * s) * g - f.y) * 0.05; vz += ((d.z * q + c.z * s) * g - f.z) * 0.05; x += vx * 0.05; y += vy * 0.05; z += vz * 0.05; near = Math.min(near, x * x + y * y + z * z); }
      if (near > best) { best = near; out.copy(ac.vel).normalize().addScaledVector(d, Math.cos(roll) * k * 0.7).addScaledVector(c, Math.sin(roll) * k * 0.7).normalize(); } }
  }
  /** Flies on in thought: after `delay` seconds the flight path swings toward heading h1 and climb angle g1, pulling n g. Seconds until it is less than `room` metres over the ground, 99 when it stays clear for T seconds and until it has come round. */
  trace(ac, h1, g1, n, delay, T, room) {
    const v = ac.vel, pay = ac.spec.power ? PAY[1] : PAY[0], slow = ac.spec.vStall * 1.3; let V = Math.max(30, v.length()); const V0 = V, swing = (n - 1) * G / V, fall = Math.min(0, ac.g * a.set(0, 1, 0).applyQuaternion(ac.quat).y - 1) * G / V, q = 0.25; let h = Math.atan2(v.x, -v.z), g = Math.asin(clamp(v.y / V, -1, 1)), { x, y, z } = ac.pos;
    for (let t = q; t <= 14; t += q) {
      const on = clamp(t - delay, 0, q), c = Math.max(0.15, Math.cos(g)), dh = Math.atan2(Math.sin(h1 - h), Math.cos(h1 - h)), dg = g1 - g, k = Math.min(1, swing * on / Math.max(1e-6, Math.hypot(dh * c, dg))); if (t > T && Math.abs(dh) < 0.05 && dg < 0.05 && (V === V0 || t > 12)) return 99;
      h += dh * k; g += dg * k + fall * c * (q - on); const up = Math.sin(g), loss = up - pay / V; if (up > 0.05 && loss > 0) { V -= G * loss * q; if (V < slow) return t; } const s = V * q; y += up * s; x += Math.sin(h) * Math.cos(g) * s; z -= Math.cos(h) * Math.cos(g) * s; if (y < surface(x, z, y).h + room) return t;
    } return 99; }
  /** Assisted, wheels up: has he run out of ways to miss the ground? `want` is where he asks to point the nose (the path lies below it by the angle of attack). If that meets the ground within eight seconds, the ways out are tried one after another: the same way a little higher, straight up, a turn to either side.
   *  While one of them is still open nothing happens, however low or close to a wall he is: in a fjord there is always a wall ahead. The way he is already turning counts at once, the others only after the roll into them.
   *  When the last one closes, haul() flies the one that comes off best. `meets`: seconds to the ground the way he is going, for the warning; `helped`: when it last had hold of him (missile sites do not count what it makes him show). */
  late(ac, want) {
    ac.idle = false; ac.meets = 99; if (ac.onGround || ac.gearDown || !ac.alive) { ac.saving = 0; return false; }
    const s = ac.spec, v = ac.vel, V = Math.max(1, v.length()), nA = ((ac.ias || V) / s.vStall) ** 2, hard = clamp(0.9 * nA, 1.5, s.gMax * 0.85), h0 = Math.atan2(v.x, -v.z), g0 = Math.asin(clamp(v.y / V, -1, 1)), bank = Math.atan2(-a.set(1, 0, 0).applyQuaternion(ac.quat).y, upA.set(0, 1, 0).applyQuaternion(ac.quat).y), still = (ac.spun = Math.abs(ac.omega.z) > s.pMax * 0.6 ? (ac.spun || 0) + 1 : 0) < 42, calm = still && g0 > -0.35, L = LATE[calm ? 1 : still && Math.abs(bank) < 0.8 ? 2 : 0], easy = clamp(L.n * nA, 1.5, s.gMax * L.g), h = want ? Math.atan2(want.x, -want.z) : h0, g = want ? Math.asin(clamp(want.y, -1, 1)) - clamp(ac.alpha / Math.max(1, ac.g), 0, 0.15) : g0, room = clamp(ac.agl * 0.5, 3, 15);
    const turn = Math.atan2(Math.sin(h - h0), Math.cos(h - h0)); ac.meets = this.trace(ac, h, g, hard * 0.8, 0.35, 8, clamp(ac.agl * 0.4, 2, 12)); if (ac.meets > (ac.saving && g > -0.1 ? 7 : 8) && (!ac.saving || v.y > -1)) { ac.saving = 0; return false; }
    const his = Math.abs(turn) > 0.05 && calm && (Math.abs(bank) > 0.3 || Math.abs(ac.omega.z) > 0.5) ? Math.sign(turn) : 0, W = ac.way ??= [0, 0];
    const gain = up => s.power && up > 0.5 ? -0.5 : up / 2;   // what a climb is worth beside a turn: a propeller fighter pays for it with the speed it needs for the next wall
    const fast = 0.6 * clamp((V - 310) / 40, 0, 1), roll = side => L.wait + fast + Math.abs(bank - Math.sign(side || 0) * 1.3) / s.pMax * 1.2;   // fast: at full speed a loaded jet needs a second until the pull is there, and covers 350 m in it. Not in the fjord (up to 310 m/s), where there is always a wall ahead
    if (!ac.saving && Math.abs(bank) > 0.8 && ac.meets > (s.power && Math.abs(bank) < 1.6 && g0 > 0 ? 1.3 : 0.8) * (L.wait + Math.abs(bank) / s.pMax * 1.2 + clamp(0.5 - g0, 0.1, 2) * V / (easy - 1) / G)) return false;   // not soon enough to matter. Turned, not diving, into a wall at 75 degrees of bank a propeller fighter needs longer than the sum says: the roll back costs the turn as well
    if (!ac.saving || (ac.meets > (V < s.vStall * 2.6 ? 7 : 4) && g > -0.25 && ac.held++ > 30)) for (let i = -1; i < OUT.length; i++) { const k = i < 0 ? ac.open || 0 : i, [side, climb] = OUT[k], mine = his && (side == null || Math.sign(side) === his); if (this.trace(ac, side == null ? h : h0 + side, Math.max(climb, side == null ? g : 0), mine ? clamp(0.7 * nA, 1.5, s.gMax * 0.65) : easy, (mine ? 0.3 + Math.abs(bank - his * 1.3) / s.pMax + fast : roll(side)) + (ac.saving ? 0.3 : 0), Math.abs(bank) > 0.3 && Math.abs(bank) < 2 && !s.power ? 4 : 7, mine ? 10 : room) === 99) { ac.open = k; ac.saving = 0; return false; } }
    if (!ac.saving || (ac.saving += 1) > 15) { ac.helped = this.time; if (!ac.saving) ac.held = 0; let best = ac.saving ? this.trace(ac, W[0], W[1], hard, 0.2, 6, 3) + 0.5 + gain(W[1]) : -1; ac.saving = 1;   // looked at again four times a second; a way once taken is kept unless another is clearly better
      for (const [side, climb] of OUT) { const to = side == null ? h : h0 + side, up = Math.max(climb, 0.3), t = this.trace(ac, to, up, hard, roll(side), 6, 3) + gain(up); if (t > best) { best = t; W[0] = to; W[1] = up; } } }
    return true;
  }
  /** The same look ahead for who flies without the help: on round the bend he is in, for the warning. */
  ahead(ac) { const v = ac.vel, bank = Math.atan2(-a.set(1, 0, 0).applyQuaternion(ac.quat).y, upA.set(0, 1, 0).applyQuaternion(ac.quat).y), on = Math.abs(bank) > 0.3 && ac.g > 1.3; return ac.meets = ac.onGround ? 99 : this.trace(ac, Math.atan2(v.x, -v.z) + (on ? Math.sign(bank) * 1.5 : 0), Math.asin(clamp(v.y / Math.max(1, v.length()), -1, 1)), on ? ac.g : 1.05, 0, 4, 10); }
  /** Where the nose goes while late() holds. Out of a dive it is led further up than the way needs, or the pull would ease off before the ground is missed. */
  haul(ac, out) { const v = ac.vel, g = Math.asin(clamp(v.y / Math.max(1, v.length()), -1, 1)), [h, climb] = ac.way, e = clamp(climb + Math.max(0, climb - g) * 1.5, climb, 1.2); if (g < -0.35 && ac.ias > ac.spec.vStall * Math.sqrt(ac.spec.gMax) * 1.1) { ac.idle = true; ac.input.brake = 1; }   // steep and too fast to turn: throttle closed and brakes out, as in any dive recovery (his own setting comes back with the nose)
    return out.set(Math.sin(h) * Math.cos(e), Math.sin(e), -Math.cos(h) * Math.cos(e)); }
  shoot(owner, pos, dir, gun, ownerIdx) {
    if (this.nb >= MAXB) return;
    const i = this.nb++, B = this.b, vel = owner.vel || ZERO;
    B.p[i * 3] = pos.x; B.p[i * 3 + 1] = pos.y; B.p[i * 3 + 2] = pos.z;
    B.v[i * 3] = vel.x + (dir.x + rnd(gun.spread)) * gun.speed; B.v[i * 3 + 1] = vel.y + (dir.y + rnd(gun.spread)) * gun.speed; B.v[i * 3 + 2] = vel.z + (dir.z + rnd(gun.spread)) * gun.speed;
    B.life[i] = gun.life || 2.4; B.dmg[i] = gun.dmg * (owner.hot || 1); B.team[i] = owner.team; B.owner[i] = ownerIdx; B.born[i] = this.time; B.glow[i] = (owner.shots = (owner.shots || 0) + 1) % 3 === 0 ? 1 : 0;   // every third round is a tracer
  }
  stepBullets(dt) {
    const B = this.b, P = B.p, V = B.v;
    for (let i = this.nb - 1; i >= 0; i--) {
      const o = i * 3; let dead = (B.life[i] -= dt) <= 0;
      V[o + 1] -= G * dt;
      const team = B.team[i];
      if (!dead) for (const ac of this.aircraft) { // closest approach to each enemy aircraft during this step
        if (ac.team === team || (!ac.alive && ac.crashed)) continue;
        const rx = P[o] - ac.pos.x + ac.vel.x * dt, ry = P[o + 1] - ac.pos.y + ac.vel.y * dt, rz = P[o + 2] - ac.pos.z + ac.vel.z * dt;   // from where the aircraft was when the step began: it has moved already, the round has not
        if (Math.abs(rx) > 400 || Math.abs(ry) > 400 || Math.abs(rz) > 400) continue;
        const vx = V[o] - ac.vel.x, vy = V[o + 1] - ac.vel.y, vz = V[o + 2] - ac.vel.z;
        if (ac.spec.boxes) { if (rx * rx + ry * ry + rz * rz > 1600) continue; const t = strikes(ac, rx, ry, rz, vx, vy, vz, dt, 0.7); if (t < 0) continue; dead = true; this.events.push({ type: 'spark', pos: a.set(P[o] + V[o] * t, P[o + 1] + V[o + 1] * t, P[o + 2] + V[o + 2] * t).clone(), on: ac });
          if (ac.alive) { this.engine(ac, B.dmg[i], 1.9); this.hurt(ac, B.dmg[i], this.aircraft[B.owner[i]] || null, 'guns'); } break; }
        const tt = clamp(-(rx * vx + ry * vy + rz * vz) / (vx * vx + vy * vy + vz * vz), 0, dt), R = ac.spec.radius * 0.62;
        if ((rx + vx * tt) ** 2 + (ry + vy * tt) ** 2 + (rz + vz * tt) ** 2 < R * R) {
          dead = true; this.events.push({ type: 'spark', pos: a.set(P[o], P[o + 1], P[o + 2]).clone(), on: ac });
          if (ac.alive) { this.tear(ac, a.set(rx + vx * tt, ry + vy * tt, rz + vz * tt), B.dmg[i]); this.hurt(ac, B.dmg[i], this.aircraft[B.owner[i]] || null, 'guns'); } break;
        }
      }
      if (!dead && P[o + 1] < 3000) {
        for (const g of this.ground) if (g.alive && g.team !== team && Math.abs(P[o] - g.pos.x) < 90 && Math.abs(P[o + 2] - g.pos.z) < 90 && gap(g, P[o], P[o + 1], P[o + 2]) === 0) { dead = true; this.hurtGround(g, B.dmg[i] * 0.6, this.aircraft[B.owner[i]]); this.events.push({ type: 'spark', pos: a.set(P[o], P[o + 1], P[o + 2]).clone() }); break; }
        if (!dead && (i + (this.time * 60 | 0)) % 3 === 0) { const h = Math.max(0, terrainHeight(P[o], P[o + 2])); if (P[o + 1] < h) { dead = true; this.events.push({ type: 'puff', pos: a.set(P[o], h, P[o + 2]).clone(), water: h === 0 || wet(P[o], P[o + 2]) }); } }
      }
      if (dead) { const l = --this.nb, lo = l * 3; P[o] = P[lo]; P[o + 1] = P[lo + 1]; P[o + 2] = P[lo + 2]; V[o] = V[lo]; V[o + 1] = V[lo + 1]; V[o + 2] = V[lo + 2]; B.life[i] = B.life[l]; B.dmg[i] = B.dmg[l]; B.team[i] = B.team[l]; B.owner[i] = B.owner[l]; B.born[i] = B.born[l]; B.glow[i] = B.glow[l]; }
      else { P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt; }
    }
  }
  stepMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], W = WEAPON[m.kind], speed = m.vel.length();
      m.life -= dt; m.age += dt; m.burn -= dt;
      const dir = a.copy(m.vel).divideScalar(Math.max(speed, 1)), t = m.target;
      if (t && (t.alive !== false) && (t.life === undefined || t.life > 0)) {
        // Guided the way real ones are (proportional navigation): the missile does not chase the target, it turns at a few times the rate
        // the line of sight to it is swinging. Held to that, the line of sight stops swinging, and two things on a steady bearing collide.
        b.copy(t.pos).sub(m.pos); const dist = b.length(), tv = t.vel || ZERO; b.divideScalar(dist);
        if (m.kind === 'aam' && t.spec && SKY.cover > 0) { if (!(m.peek > this.time)) { m.peek = this.time + 0.1; m.veil = dist > 150 ? veil(m.pos, t.pos) : 0; } m.blind = m.veil > 0.7 ? (m.blind || 0) + dt : 0; }   // the seeker flies straight on for a moment after a cloud has come between; then it has nothing left to follow
        if (m.blind > 0.8) { m.target = null; this.events.push({ type: 'shaken', ac: t, by: m.owner }); }
        else if (b.dot(dir) < 0.5 && m.age > 0.6) m.target = null; // target left the seeker's view
        else {
          c.copy(tv).sub(m.vel); const closing = Math.max(-c.dot(b), 120);
          d.crossVectors(b, c).divideScalar(dist); e.crossVectors(d, b).multiplyScalar(3.5 * closing);        // d: how the line of sight is turning. e: the sideways acceleration that answers it
          e.y += G * 0.9; e.addScaledVector(dir, -e.dot(dir));                                                 // hold itself up, and steer only across its own flight, as fins do
          const lim = W.gLimit * G * (m.age < 0.2 ? 0 : m.age < 0.5 ? 0.15 : 1) * Math.min(1, airDensity(m.pos.y) / 0.5 * (speed / 500) ** 2) * (1 - 0.6 * (m.veil || 0)), acc = e.length();   // fins bite less in thin air and at low speed
          if (acc > lim) e.multiplyScalar(lim / Math.max(acc, 1e-6));
          const turn = Math.min(acc, lim) * dt / Math.max(speed, 100);
          m.vel.addScaledVector(e, dt).setLength(speed * (1 - turn * 0.35)); dir.copy(m.vel).normalize();     // turning costs speed
          const rr = t.spec ? t.spec.radius * 0.5 : 2;
          if (dist < W.fuse + rr || (dist < 60 && dist > m.lastDist)) { if (t.engines) { at_.copy(m.pos).sub(t.pos).applyQuaternion(qi.copy(t.quat).invert()); this.engine(t, W.dmg, 1e3); } m.struck = t; if (t.spec) { if (!t.spec.boxes) this.tear(t, a.copy(m.pos).sub(t.pos), W.dmg); this.hurt(t, Math.min(W.dmg * clamp(1.6 - dist / 25, 0.3, 1), t.player && t.assist && !this.net ? t.spec.hp * ONE : 1e9), m.owner.spec ? m.owner : null, 'missile'); } this.explode(m, 12); continue; }
          m.lastDist = dist;
        }
      } else if (t) m.target = null;
      if (m.burn > 0) m.vel.addScaledVector(dir, W.accel * dt);
      const rho = airDensity(m.pos.y) / 1.225;
      m.vel.multiplyScalar(1 - (m.kind === 'bomb' ? 0.00002 : 0.00007) * speed * rho * dt); m.vel.y -= G * dt * ((m.kind === 'aam' || m.kind === 'sam') && m.target ? 0.1 : m.kind === 'aam' || m.kind === 'sam' ? 0.5 : 1);   // a guided missile holds itself up (above); one that has lost its target flies on, sinking
      f.copy(m.pos); m.pos.addScaledVector(m.vel, dt); const land = Math.max(0, terrainHeight(m.pos.x, m.pos.z));
      let hit = m.life <= 0 || m.pos.y < land; if (!hit && this.solid && m.age > 0.3 && m.pos.y - land < 130) hit = this.solid.wall(f, m.pos);
      if (!hit && W.splash) { // unguided: direct hits
        for (const g of this.ground) if (g.alive && g.team !== m.team && gap(g, m.pos.x, m.pos.y, m.pos.z) < 3) hit = true;
        for (const ac of this.aircraft) if (ac.alive && ac.team !== m.team && m.pos.distanceToSquared(ac.pos) < (ac.spec.boxes ? 40 : ac.spec.radius) ** 2 && (!ac.spec.boxes || strikes(ac, f.x - ac.pos.x + ac.vel.x * dt, f.y - ac.pos.y + ac.vel.y * dt, f.z - ac.pos.z + ac.vel.z * dt, m.vel.x - ac.vel.x, m.vel.y - ac.vel.y, m.vel.z - ac.vel.z, dt, 2.5) >= 0)) { hit = true; this.hurt(ac, W.dmg, m.owner, m.kind); }
      }
      if (hit) { if (W.splash && m.life > 0) this.splash(m, W); this.explode(m, W.splash ? W.splash * 0.6 : 9); }
    }
  }
  explode(m, size) { m.alive = false; this.missiles.splice(this.missiles.indexOf(m), 1); const h = terrainHeight(m.pos.x, m.pos.z), low = m.pos.y - Math.max(0, h) < 4, sea = h <= 0 ? m.pos.y < 1.5 : low && wet(m.pos.x, m.pos.z); this.events.push({ type: 'explosion', pos: m.pos.clone(), size, water: sea, ground: low && h > 0 && !sea }); }
  splash(m, W) {
    for (const g of this.ground) { if (!g.alive || g.team === m.team) continue; const dd = gap(g, m.pos.x, m.pos.y, m.pos.z); if (dd < W.splash) this.hurtGround(g, W.dmg * (1 - dd / W.splash), m.owner); }
    for (const ac of this.aircraft) if (ac.alive && ac.team !== m.team && ac.pos.distanceTo(m.pos) < W.splash * 0.6) this.hurt(ac, W.dmg * 0.5, m.owner, m.kind);
  }
  hurtGround(g, n, by) {
    if (!g.alive || (g.armour && n < 120)) return; g.hp -= n;   // steel doors a hand thick: a bomb close by or nothing
    if (by && by.player) this.events.push({ type: 'mark' });
    if (g.hp <= 0) { g.alive = false; this.kills[g.team ? 0 : 1]++; if (by && by.spec) by.groundKills = (by.groundKills || 0) + 1; this.events.push({ type: 'groundkill', g, by }); if (g.kind === 'radar' && !this.ground.some(o => o.alive && o.kind === 'radar' && o.team === g.team)) { let n = 0; for (const o of this.ground) if (o.alive && o.kind === 'sam' && o.team === g.team && !o.ridge) { o.blind = true; n++; } if (n) this.events.push({ type: 'blind' }); } this.events.push({ type: 'explosion', pos: g.pos.clone(), size: g.kind === 'fuel' ? 45 : g.kind === 'ship' ? 60 : g.kind === 'tunnel' ? 90 : 18, burn: true, ground: g.kind !== 'ship' });
      for (const o of this.ground) if (o.parent === g) o.alive = false; }
  }

  // ------------------------------------------------------------------ ground units
  stepGround(dt) {
    for (const g of this.ground) {
      if (!g.alive) continue;
      if (g.kind === 'truck' && g.path) { // drive back and forth along a road
        const to = g.path[g.leg || 0]; a.set(to[0] - g.pos.x, 0, to[1] - g.pos.z); const dist = a.length();
        if (dist < 15) g.leg = ((g.leg || 0) + 1) % g.path.length; else { a.divideScalar(dist); g.pos.addScaledVector(a, 11 * dt); g.heading = Math.atan2(a.x, -a.z); g.pos.y = (g.base = Math.max(0, terrainHeight(g.pos.x, g.pos.z))) + 2; }
      }
      if (g.kind !== 'aaa' && (g.kind !== 'sam' || g.blind)) continue;   // blind: its radar is gone
      g.t -= dt;
      let best = null, bd = g.range;
      if (g.ridge && (g.peek = (g.peek || 0) - dt) > 0) { best = g.aim?.alive ? g.aim : null; if (best) bd = best.pos.distanceTo(g.pos); }   // (looking is a walk over the land: four times a second is enough)
      else for (const ac of this.aircraft) { if (!ac.alive || ac.team === g.team || ac.agl < (g.kind === 'sam' && !g.ridge ? 160 : 15) || (g.ridge && this.time - ac.helped < 4) || (g.kind === 'aaa' && ac.fog > 0.5)) continue; const dist = ac.pos.distanceTo(g.pos); if (dist < bd && !(g.ridge && hidden(g.pos, ac.pos))) { bd = dist; best = ac; } }
      if (g.ridge) { if (g.peek <= 0) g.peek = 0.25; if (best && best !== g.who) { g.who = best; g.seen = 0; } const was = g.seen || 0; g.seen = best ? was + dt : Math.max(0, was - dt); if (best?.player && was < 0.4 && g.seen >= 0.4) this.events.push({ type: 'seen', g }); }   // `ridge`: it sees whatever no hill hides from it, and needs a moment to make sure, for each one anew
      g.aim = best;
      if (!best || (g.ridge && g.seen < g.ridge)) continue;
      if (g.kind === 'aaa') { // bursts of flak with imperfect lead
        if (g.t <= 0) { g.burst = g.burst > 0 ? 0 : 2.2; g.t = g.burst ? 2.2 : 2.6; }
        if (g.burst && (g.acc = (g.acc || 0) + 9 * dt) >= 1) { g.acc -= 1; leadDirection(g.pos, ZERO, best.pos, best.vel, 900, b); this.shoot({ team: g.team }, a.copy(g.pos).setY(g.pos.y + 3), b, { speed: 900, dmg: 6, spread: (g.spread || 0.022) * (best.player && best.assist && !this.net ? WILD : 1), life: 3.2 }, -1); this.events.push({ type: 'flak', pos: g.pos }); }
      } else if (g.t <= 0 && bd > 1400 && this.era === 'jet' && (g.ridge || !(best.player && best.assist && this.time < best.calm))) {
        g.t = 15; if (best.player) best.calm = this.time + CALM;
        const m = { kind: 'sam', team: g.team, owner: g, pos: g.pos.clone().setY(g.pos.y + 4), vel: b.copy(best.pos).sub(g.pos).normalize().multiplyScalar(60).setY(90).clone(), target: best, life: WEAPON.sam.life, burn: WEAPON.sam.burn, alive: true, age: 0 };
        this.missiles.push(m); this.events.push({ type: 'launch', kind: 'sam', pos: m.pos }); if (best.player) this.events.push({ type: 'warn' });
      }
    }
  }

  /** Fired on from the ground at a place where nothing stands: a missile in the jet age, a few rounds of flak before it. */
  fromBelow(t, x, y, z) {
    const by = { team: t.team ? 0 : 1, name: 'a battery on the ground', kills: 0 }; a.set(x, y, z);
    if (this.era === 'prop') { leadDirection(a, ZERO, t.pos, t.vel, 900, b); this.shoot(by, a, b, { speed: 900, dmg: 6, spread: 0.02, life: 4.5 }, -1); this.events.push({ type: 'flak', pos: a.clone() }); return; }
    const m = { kind: 'sam', team: by.team, owner: by, pos: a.clone(), vel: b.copy(t.pos).sub(a).normalize().multiplyScalar(60).setY(90).clone(), target: t, life: WEAPON.sam.life, burn: WEAPON.sam.burn, alive: true, age: 0 };
    this.missiles.push(m); this.events.push({ type: 'launch', kind: 'sam', pos: m.pos }); if (t.player) this.events.push({ type: 'warn' });
  }

  /** An AI pilot about to meet somebody turns out of the way. True: he is doing so. */
  giveWay(ac, fwdv) {
    for (const o of this.aircraft) if (o.swerving === ac && o.alive) { d.copy(o.vel).normalize().sub(o.away).add(fwdv); steer(ac, d.normalize(), 1); return true; }   // a player is getting out of his way: he goes the other way, or both pull up and meet again
    for (const o of this.aircraft) if (o !== ac && o.alive) { const foe = o.team !== ac.team;                  // about to meet a friend, or to ram a foe: get out of the way
      a.copy(o.pos).sub(ac.pos); if (a.lengthSq() > (foe ? 160000 : 1e6)) continue; b.copy(o.vel).sub(ac.vel); const v2 = b.lengthSq(), t = -a.dot(b) / Math.max(v2, 1); if (v2 < 225 || t <= 0 || t > (foe ? 1.1 : 3.5)) continue; if (a.addScaledVector(b, t).lengthSq() > (foe ? 900 : 2000)) continue;
      if (a.lengthSq() < 1) a.set(0, -1, 0); d.copy(fwdv).addScaledVector(a.normalize(), -0.9); steer(ac, d.normalize(), 1); return true; }
    return false;
  }
  // ------------------------------------------------------------------ AI pilots
  // The aces (aces.js) each have a way of flying: `high` dives, shoots and climbs away; `close` holds fire until close and never lets go; `low` stays just above the ground; `flee` slips off once when hurt and comes back; `far` shoots from far off.
  pilot(ac, dt) {
    const ai = ac.ai, sk = ai.skill, s = ac.spec, tr = ac.trigger, way = ai.way || PLAIN;
    ac.threat = 0;
    for (const m of this.missiles) if (m.target === ac) ac.threat = Math.max(ac.threat, 1 - m.pos.distanceTo(ac.pos) / 6000);
    if (ai.mode === 'player' || ai.mode === 'remote') return;
    tr.gun = false; tr.fire = false; tr.flare = false;
    const inp = ac.input; inp.throttle = 1; inp.brake = 0;
    const fwdv = ac.forward(f), speed = ac.vel.length();
    ai.think -= dt; ai.avoid -= dt; ai.breakT -= dt; ai.aamT -= dt; ai.burstT -= dt;
    if (ai.think <= 0) { ai.think = 0.6 + Math.random() * 0.4; if (ai.mode === 'fighter') this.chooseTarget(ac); }

    // Down a valley: through the same air as the leader, a few seconds behind him (trail: where he was, every quarter of a second).
    if (ai.trail && ai.leader?.alive) { const L = ai.leader, T = ai.trail, n = T.length; while (ai.crumb < this.time) { ai.crumb += 0.25; const p = T[ai.at = (ai.at + 1) % n]; p.copy(L.pos); }
      d.copy(T[(ai.at + n - ai.lag + 5) % n]).sub(ac.pos); a.copy(T[(ai.at + n - ai.lag) % n]).lerp(T[(ai.at + n - ai.lag + 1) % n], 1 - (ai.crumb - this.time) * 4).sub(ac.pos); const late = a.dot(fwdv); d.y += 6; steer(ac, d.normalize(), 1);
      ac.pos.addScaledVector(a, dt * Math.min(2, 150 / (1 + a.length()))); if (ac.agl < 40) ac.pos.y += (40 - ac.agl) * dt * 4;                                             // the rest is a gentle hand: the leader's own air has no rock in it
      inp.throttle = clamp(0.62 + (L.vel.length() + clamp(late * 0.3, -40, 60) - speed) * 0.03, 0.05, 1); inp.brake = late < -80 ? 1 : 0; if (ac.threat > 0.5 && Math.random() < dt) tr.flare = true; return; }
    if (ac.agl > 250 && this.giveWay(ac, fwdv)) return;                                                         // somebody two seconds off comes before the ground eight seconds off
    // 1. Do not hit the ground: look a few seconds ahead along the flight path.
    let floor = -1e9;
    for (const tt of [0, 1.5, 3.5, 6, 8.5]) floor = Math.max(floor, Math.max(0, terrainHeight(ac.pos.x + ac.vel.x * tt, ac.pos.z + ac.vel.z * tt)) - Math.min(0, ac.vel.y * tt));
    const margin = 170 + speed * 0.5; b.set(0, 1, 0).applyQuaternion(ac.quat).multiplyScalar(ac.g * 4.9); b.y -= 4.9; // in a turn the path bends: look along the bend as well
    for (let tt = 1.5; tt < 5; tt += 1.5) floor = Math.max(floor, Math.max(0, terrainHeight(ac.pos.x + ac.vel.x * tt + b.x * tt * tt, ac.pos.z + ac.vel.z * tt + b.z * tt * tt)) - Math.min(0, ac.vel.y * tt + b.y * tt * tt));
    if (ac.pos.y - floor < margin) ai.avoid = 1.2;
    if (ai.avoid > 0) {                                                                                          // up, and to the side where the land is lowest
      const up = clamp((ac.ias / s.vStall - 1.15) * (s.power ? 0.6 : 0.9), 0.04, 0.7), h = Math.atan2(fwdv.x, fwdv.z); let low = 1e9;
      for (const k of [0, -0.6, 0.6, -1.2, 1.2, -2.2, 2.2]) { let top = -1e9; for (const r of [500, 1100, 1900]) top = Math.max(top, terrainHeight(ac.pos.x + Math.sin(h + k) * r, ac.pos.z + Math.cos(h + k) * r) - ac.pos.y - r * up * 0.8); top = Math.max(top, -200) + Math.abs(k) * 150; if (top < low) { low = top; d.set(Math.sin(h + k), 0, Math.cos(h + k)); } }
      d.multiplyScalar(0.75); d.y = up; steer(ac, d.normalize(), 1); return; }
    if (ac.agl <= 250 && this.giveWay(ac, fwdv)) return;
    // 2. Do not stall.
    if (ac.ias < s.vStall * 1.22) { d.copy(ac.vel).normalize(); d.y -= 0.25; steer(ac, d.normalize(), 0.5); return; }

    if (ac.ice > 0.4 && ai.mode === 'fighter' && ac.fog > 0.1) { if (!this.shelter(ac, d, true)) d.set(fwdv.x, -0.5 * Math.hypot(fwdv.x, fwdv.z), fwdv.z).normalize(); steer(ac, d, 0.7); return; }   // icing up: out by the shortest way, or down

    let pull = sk.pull * (0.86 + 0.14 * Math.sin(this.time * 0.23 + ac.idx * 2.4)); // nobody flies a perfect turn; it also stops two equal pilots circling forever
    // 3. A missile is coming: flares, and turn to put it on the beam.
    if (ac.threat > 0) {
      let near = null, nd = 1e9; for (const m of this.missiles) if (m.target === ac) { const dd = m.pos.distanceToSquared(ac.pos); if (dd < nd) { nd = dd; near = m; } }
      if (near && Math.random() < dt / (0.25 + sk.react * 0.2)) tr.flare = true;
      if (near) { c.copy(near.pos).sub(ac.pos).normalize(); d.crossVectors(c, e.set(0, 1, 0)).normalize(); if (d.dot(fwdv) < 0) d.negate(); d.y = ac.agl > 900 ? -0.2 : 0.15; steer(ac, d.normalize(), 1); return; }
    }
    // Slipping away, or climbing out after a pass: straight, fast, for a few seconds.
    if (way.flee && !ai.fled && ac.hp < s.hp * 0.6) { ai.fled = true; ai.run = 13; tr.flare = true; this.events.push({ type: 'taunt', ac, what: 'flee' }); }
    if ((ai.run -= dt) > 0) { const from = ac.target?.alive ? ac.target.pos : ac.pos; d.set(ac.pos.x - from.x, 0, ac.pos.z - from.z).normalize(); if (way.high) d.set(fwdv.x, 0, fwdv.z).normalize(); else d.addScaledVector(fwdv, 0.3); d.y = way.high ? clamp((ac.ias / s.vStall - 1.6) * 0.5, 0.05, 0.6) : ac.agl > 900 ? -0.12 : 0.05; steer(ac, d.normalize(), 0.8); if (ac.threat === 0 && way.flee && Math.random() < dt * 0.4) tr.flare = true; return; }
    // 4. Someone is on my tail: break into them, reversing now and then.
    if (ai.mode === 'fighter') {
      let chaser = null, cd = 1300;
      for (const o of this.aircraft) { if (!o.alive || o.team === ac.team || o.spec.bomber) continue; c.copy(ac.pos).sub(o.pos); const dist = c.length(); if (dist < cd && c.dot(o.forward(e)) / dist > 0.88 && c.dot(fwdv) > 0) { cd = dist; chaser = o; } }
      if (chaser) {
        if (ai.breakT <= 0) { ai.turn = 0; ai.breakT = 2.5 + Math.random() * 2.5; c.copy(chaser.pos).sub(ac.pos); ai.breakDir.crossVectors(fwdv, e.set(0, 1, 0)).normalize(); if (ai.breakDir.dot(c) < 0 !== Math.random() < 0.25) ai.breakDir.negate(); ai.breakDir.y = way.low ? (ac.agl > 260 ? -0.3 : 0.02) : ac.agl > 1400 ? -0.35 : 0.25; if (sk.react < 1 && ac.ice < 0.3 && SKY.cover > 0 && Math.random() < 0.6 && this.shelter(ac, c)) ai.breakDir.copy(c); else ai.turn = Math.sign(fwdv.x * ai.breakDir.z - fwdv.z * ai.breakDir.x) || 1; }   // whoever knows his trade runs for the nearest cloud
        d.copy(ai.breakDir); if (ai.turn) { const r = Math.hypot(fwdv.x, fwdv.z) || 1; d.x = -fwdv.z / r * ai.turn; d.z = fwdv.x / r * ai.turn; const top = s.vStall * Math.sqrt(s.gMax); if (ac.ias > top * 1.1) { inp.throttle = 0.35; inp.brake = ac.ias > top * 1.35 ? 1 : 0; } }   // he keeps turning, no faster than he turns best: at full speed, straight on between two turns, nobody ever caught him
        d.addScaledVector(fwdv, 0.15); steer(ac, d.normalize(), Math.min(1, pull + 0.12)); if (ac.threat === 0 && Math.random() < dt * 0.1) tr.flare = true; return;
      }
    }
    // 5. Bombers and transports: hold course to the waypoint. An engine that has stopped costs speed.
    if (ai.mode === 'cruise') {
      const wp = ai.waypoint;
      if (wp) { d.set(wp.x - ac.pos.x, 0, wp.z - ac.pos.z); ai.wpDist = d.length(); d.normalize(); d.y = clamp((wp.y - ac.pos.y) / 1500, -0.2, 0.2); steer(ac, d.normalize(), 0.6); }
      inp.throttle = (ai.pace ? clamp(0.3 + (ai.pace - speed) * 0.02, 0.05, 0.8) : 0.8) - 0.1 * (ac.dead || 0);   // pace: the speed he holds, m/s
      return;
    }
    // 6. Attack.
    const t = ac.target;
    if (t && t.alive) {
      const hid = ac.veil > 0.8; if (!hid || (ai.lost += dt) > 6) { ai.lost = 0; ai.mark.copy(t.pos); ai.markV.copy(t.vel); } else ai.mark.addScaledVector(ai.markV, dt);   // behind a cloud he is where he was going when last seen; every six seconds a radar somewhere says where he has got to
      c.copy(ai.mark).sub(ac.pos); const range = Math.max(c.length(), 1), gunRange = (s.power ? 480 : 850) * (way.close ? 0.5 : way.far ? 1.45 : 1);
      const closure = -(e.copy(ai.markV).sub(ac.vel).dot(c) / range);
      if (range < gunRange * 2.2) leadDirection(ac.pos, ac.vel, ai.mark, ai.markV, s.gun.speed, d);
      else d.copy(c).addScaledVector(ai.markV, Math.min(range / Math.max(speed, 80), 4) * 0.6).normalize();
      if (range < 110 + closure * 1.2) { d.copy(c).normalize().negate(); d.y += 0.8; d.normalize(); if (way.high && ai.run < -6) ai.run = 7; } // too close: break off high
      else if (range < 3200 && closure > (range - 280) * 0.1 + 15) { inp.throttle = 0.12; inp.brake = closure > (range - 280) * 0.1 + 45 ? 1 : 0; } // closing too fast to shoot: match speed instead of flying past
      if (ac.ias < s.vStall * 1.5) pull *= 0.65;
      else if (inp.throttle === 1 && (range < 2500 || fwdv.dot(c) < range * 0.3) && fwdv.dot(c) < range * 0.94 && ac.ias > s.vStall * Math.sqrt(s.gMax) * 1.1) { inp.throttle = 0.35; inp.brake = ac.ias > s.vStall * Math.sqrt(s.gMax) * 1.35 ? 1 : 0; } // too fast to turn tightly: come back to corner speed (not when he is straight ahead: whoever slowed down there never caught anyone)
      if (way.low && range > 700 && ac.agl > 220) { d.y -= Math.min(0.35, (ac.agl - 220) / 1500); d.normalize(); }
      if (way.high && range > 1800 && ac.pos.y < t.pos.y + 900) { d.y += 0.3; d.normalize(); }
      if (ac.pos.y > 6000) { d.y -= (ac.pos.y - 6000) / 3000; d.normalize(); } // keep the fight down where the air is thick
      const cap = clamp((ac.ias / s.vStall - 1.25) * (s.power ? 0.45 : 0.9), 0.06, 1); if (d.y > cap) { d.y = cap; d.normalize(); } // do not hang on the propeller climbing after a high target
      if (fwdv.dot(d) < 0.2 && ac.agl < 2500) { const r = Math.hypot(fwdv.x, fwdv.z) || 1, hx = fwdv.x / r, hz = fwdv.z / r, side = d.x * -hz + d.z * hx < 0 ? -1 : 1; d.set(hx * 0.25 - hz * side, ac.agl < 900 ? 0.12 : clamp((t.pos.y - ac.pos.y) / range, -0.2, 0.3), hz * 0.25 + hx * side).normalize(); }   // he is behind: round to him level. The shortest way there is through the bottom of a loop, the ground ahead then sent him up and straight on, and so he flew away from a fight for minutes
      const off = steer(ac, d, pull);
      if (off < sk.aim * 1.6 + 7 / range && range < gunRange) ai.burstT = sk.burst * (way.close ? 1.6 : 1);
      tr.gun = ai.burstT > 0 && range < gunRange * 1.3 && !hid;
      if (ac.weapon === 'aam') { if (ac.lock >= 1 && range > (way.far ? 2200 : 900) && ai.aamT <= 0 && !((t.player && t.assist || t.remote) && this.time < t.calm) && !this.missiles.some(m => m.target === t && m.team === ac.team)) { tr.fire = true; if (t.player || t.remote) t.calm = this.time + CALM; ai.aamT = (12 + sk.react * 8) * (way.far ? 0.6 : 1); } }
      return;
    }
    // 7. Nothing to shoot: fly formation on the leader, or circle the patrol point.
    const L = ai.leader;
    if (L && L.alive) {
      const k = ai.slot, side = k % 2 ? 1 : -1, row = Math.ceil(k / 2);
      a.set(side * 28 * row, -4 * row, 34 * row).applyQuaternion(L.quat).add(L.pos).addScaledVector(L.vel, 1.5);
      d.copy(a).sub(ac.pos); const dist = d.length(); d.normalize().addScaledVector(L.forward(e), clamp(1.5 - dist / 300, 0, 1.5));
      steer(ac, d.normalize(), 0.8);
      const want = L.vel.length() + clamp((dist - 40) * 0.25, -25, 90); inp.throttle = clamp(0.6 + (want - speed) * 0.03, 0.05, 1); inp.brake = speed > want + 15 ? 1 : 0;
    } else {
      const p = ai.patrol || ac.pos; d.set(p.x - ac.pos.x, 0, p.z - ac.pos.z); const dist = d.length();
      if (dist < 2500) d.crossVectors(d, e.set(0, 1, 0)); d.normalize(); d.y = clamp(((p.y || 2500) - ac.pos.y) / 1200, -0.3, 0.3);
      steer(ac, d.normalize(), 0.5); inp.throttle = 0.7;
    }
  }
  chooseTarget(ac) {
    if (ac.ai.prey?.alive) { ac.target = ac.ai.prey; return; }
    // What the leader has ordered his wingmen: 'attack' whatever he has chosen, 'cover' him (whoever is after him first, nobody who is far from him; with nobody near they fly beside him), or nothing: each for himself.
    const L = ac.ai.leader?.alive ? ac.ai.leader : null, order = L?.order; if (order === 'attack' && L.target?.alive && L.target.spec) { ac.target = L.target; return; }
    let best = null, score = 1e12;
    for (const o of this.aircraft) {
      if (!o.alive || o.team === ac.team || o.quit) continue;   /* `quit`: he has given up and is running home (chapter 10) */
      let sc = o.pos.distanceTo(order === 'cover' ? L.pos : ac.pos); if (order === 'cover') { if (o.target === L) sc *= 0.3; if (sc > (ac.spec.jet ? 4500 : 2200)) continue; }
      for (const w of this.aircraft) if (w !== ac && w.alive && w.team === ac.team && w.target === o) sc += 2500; // spread out over targets
      if (o.spec.bomber) sc *= ac.ai.huntBombers ? 0.3 : 1.2;
      if (o === ac.target) sc *= 0.7;
      if (veil(ac.pos, o.pos) > 0.8) sc += 2500;                                                           // one he can see is worth more than one he can not
      if (ac.ai.rate) sc = ac.ai.rate(o, sc);                                                                // a mind of his own (bots.js)
      if (sc < score && sc < 30000) { score = sc; best = o; }
    }
    ac.target = best;
  }
  // Player's target key: the enemy nearest to the nose, and pressed again within four seconds the nearest of those not shown yet. Whoever the orders name comes before the rest.
  cycleTarget(ac, next) {
    const fwdv = ac.forward(f), list = [];
    for (const o of this.aircraft) if (o.alive && o.team !== ac.team) list.push(o);
    for (const g of this.ground) if (g.alive && g.team !== ac.team && !g.parent && !g.quiet) list.push(g);
    const key = o => { c.copy(o.pos).sub(ac.pos); const dist = c.length(); return Math.acos(clamp(c.dot(fwdv) / dist, -1, 1)) + dist / 20000 + (o.tag ? 0 : 0.5); };
    list.sort((x, y) => key(x) - key(y));
    if (!list.length) return ac.target = null;
    if (!next) return ac.target = list[0]; const seen = ac.shown ??= []; if (!(this.time - ac.shownAt < 4)) seen.length = 0; ac.shownAt = this.time; seen.push(ac.target); let t = list.find(o => !seen.includes(o));
    if (!t) { seen.length = 0; seen.push(ac.target); t = list.find(o => o !== ac.target) || list[0]; } return ac.target = t;
  }
}
